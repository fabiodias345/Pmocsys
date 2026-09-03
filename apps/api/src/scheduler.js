const { pool } = require('./db');
const {
  SERVICE_TYPES,
  SERVICE_DURATION_MINUTES,
  isDue,
  daysOverdue,
  normalizeCriticality,
  isWorkingDay,
} = require('../../../packages/shared/src/domain');

const CRITICALITY_RANK = { ALTA: 0, MEDIA: 1, BAIXA: 2 };

function criticalityRank(value) {
  // Sem criticidade é tratado como BAIXA.
  return CRITICALITY_RANK[normalizeCriticality(value) || 'BAIXA'] ?? 3;
}

// --- Funções puras (testáveis sem banco) ---

function collectDue(equipmentList, lastCompletedMap, openKeys, targetDate) {
  const due = [];
  for (const equipment of equipmentList) {
    for (const serviceType of SERVICE_TYPES) {
      const key = `${equipment.id}:${serviceType}`;
      if (openKeys.has(key)) continue;
      const last = lastCompletedMap.get(key) || null;
      if (!isDue(last, serviceType, equipment.criticality, targetDate)) continue;
      due.push({
        equipmentId: equipment.id,
        unitId: equipment.unitId,
        establishmentId: equipment.establishmentId,
        sector: equipment.sector,
        criticality: equipment.criticality,
        tag: equipment.tag,
        location: equipment.location,
        serviceType,
        duration: SERVICE_DURATION_MINUTES[serviceType],
        overdue: daysOverdue(last, serviceType, equipment.criticality, targetDate),
      });
    }
  }
  return due;
}

function compareDue(a, b) {
  if (a.overdue !== b.overdue) return b.overdue - a.overdue;
  const rankDiff = criticalityRank(a.criticality) - criticalityRank(b.criticality);
  if (rankDiff !== 0) return rankDiff;
  const sectorDiff = String(a.sector || '').localeCompare(String(b.sector || ''), 'pt-BR');
  if (sectorDiff !== 0) return sectorDiff;
  return String(a.tag || '').localeCompare(String(b.tag || ''), 'pt-BR');
}

// Agrupa filtro + higienização da mesma máquina em uma única visita.
function buildVisits(due) {
  const byEquipment = new Map();
  for (const item of [...due].sort(compareDue)) {
    const key = item.equipmentId;
    let visit = byEquipment.get(key);
    if (!visit) {
      visit = { ...item, services: [], minutes: 0, overdue: 0 };
      byEquipment.set(key, visit);
    }
    visit.services.push(item);
    visit.minutes += item.duration;
    visit.overdue = Math.max(visit.overdue, item.overdue);
  }
  return [...byEquipment.values()].sort(compareDue);
}

function pickTeam(candidates, teamLoad, minutes) {
  let best = null;
  for (const team of candidates) {
    const load = teamLoad.get(team.id) || 0;
    if (load + minutes > team.capacityMinutes) continue;
    if (!best || load < (teamLoad.get(best.id) || 0)) best = team;
  }
  return best;
}

// Distribui visitas entre equipes respeitando a capacidade diária.
function assignVisits(visits, teams) {
  const teamLoad = new Map(teams.map((team) => [team.id, 0]));
  const assigned = [];
  const unassigned = [];
  for (const visit of visits) {
    const candidates = teams.filter((team) => team.establishmentId === visit.establishmentId && team.active);
    if (!candidates.length) {
      unassigned.push(visit);
      continue;
    }
    const team = pickTeam(candidates, teamLoad, visit.minutes);
    if (team) {
      teamLoad.set(team.id, (teamLoad.get(team.id) || 0) + visit.minutes);
      assigned.push({ teamId: team.id, visit });
      continue;
    }
    // A visita combinada não coube: tenta cada serviço individualmente.
    for (const service of visit.services) {
      const fallback = pickTeam(candidates, teamLoad, service.duration);
      const single = { ...visit, services: [service], minutes: service.duration };
      if (fallback) {
        teamLoad.set(fallback.id, (teamLoad.get(fallback.id) || 0) + service.duration);
        assigned.push({ teamId: fallback.id, visit: single });
      } else {
        unassigned.push(single);
      }
    }
  }
  return { assigned, unassigned, teamLoad };
}

// --- Orquestração com banco ---

async function generateAgenda({ companyId, date, thresholdPct = 60 }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Object.assign(new Error('invalid_date'), { status: 400 });
  if (!isWorkingDay(date)) throw Object.assign(new Error('weekend_not_allowed'), { status: 400 });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const establishments = (await client.query('SELECT id, code FROM establishments WHERE company_id = $1', [companyId])).rows;
    const estCode = new Map(establishments.map((row) => [row.id, row.code]));
    const teams = (await client.query('SELECT id, establishment_id AS "establishmentId", name, capacity_minutes AS "capacityMinutes", active FROM teams WHERE company_id = $1 ORDER BY sort, id', [companyId])).rows;
    const equipment = (await client.query(`SELECT eq.id, eq.unit_id AS "unitId", eq.tag, eq.location, eq.sector, eq.criticality, COALESCE(eq.establishment_id, u.establishment_id) AS "establishmentId" FROM equipment eq JOIN units u ON u.id = eq.unit_id JOIN clients c ON c.id = u.client_id WHERE c.company_id = $1 AND eq.active = true`, [companyId])).rows;
    const completed = (await client.query(`SELECT DISTINCT ON (equipment_id, service_type) equipment_id, service_type, completed_at FROM agenda_services WHERE status = 'completed' ORDER BY equipment_id, service_type, completed_at DESC`)).rows;
    const lastCompletedMap = new Map(completed.map((row) => [`${row.equipment_id}:${row.service_type}`, row.completed_at]));
    const open = (await client.query(`SELECT DISTINCT equipment_id, service_type FROM agenda_services WHERE status IN ('planned', 'scheduled', 'in_progress')`)).rows;
    const openKeys = new Set(open.map((row) => `${row.equipment_id}:${row.service_type}`));

    const visits = buildVisits(collectDue(equipment, lastCompletedMap, openKeys, date));
    const { assigned, unassigned, teamLoad } = assignVisits(visits, teams);

    const ordersByTeam = new Map(teams.map((team) => [team.id, []]));
    const equipmentById = new Map(equipment.map((row) => [row.id, row]));
    for (const { teamId, visit } of assigned) {
      for (const service of visit.services) {
        const result = await client.query(`INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for) VALUES ($1, $2, $3, 'scheduled', $4) RETURNING id`, [service.equipmentId, teamId, service.serviceType, date]);
        ordersByTeam.get(teamId).push({ id: result.rows[0].id, ...service });
      }
    }

    const heEstablishmentIds = new Set(teams.filter((team) => estCode.get(team.establishmentId) === 'HE').map((team) => team.establishmentId));
    const heCapacity = teams.filter((team) => heEstablishmentIds.has(team.establishmentId)).reduce((sum, team) => sum + team.capacityMinutes, 0);
    const heDemand = visits.filter((visit) => heEstablishmentIds.has(visit.establishmentId)).reduce((sum, visit) => sum + visit.minutes, 0);

    let alert = null;
    if (heDemand > (heCapacity * thresholdPct) / 100) {
      const surplus = unassigned
        .filter((visit) => heEstablishmentIds.has(visit.establishmentId))
        .flatMap((visit) => visit.services.map((service) => ({ equipmentId: service.equipmentId, serviceType: service.serviceType })));
      const huTeams = teams.filter((team) => estCode.get(team.establishmentId) === 'HU' && team.active);
      const suggestedTeamId = [...huTeams].sort((a, b) => ((teamLoad.get(a.id) || 0) / a.capacityMinutes) - ((teamLoad.get(b.id) || 0) / b.capacityMinutes))[0]?.id || null;
      const payload = JSON.stringify({ date, demandMinutes: heDemand, capacityMinutes: heCapacity, thresholdPct, surplus, suggestedTeamId });
      const existing = await client.query(`SELECT id FROM agenda_alerts WHERE company_id = $1 AND target_date = $2 AND kind = 'he_support' AND status = 'open'`, [companyId, date]);
      if (existing.rows[0]) {
        await client.query(`UPDATE agenda_alerts SET payload = $1 WHERE id = $2`, [payload, existing.rows[0].id]);
        alert = { id: existing.rows[0].id, ...JSON.parse(payload), status: 'open' };
      } else {
        const created = await client.query(`INSERT INTO agenda_alerts (company_id, target_date, kind, payload) VALUES ($1, $2, 'he_support', $3) RETURNING id`, [companyId, date, payload]);
        alert = { id: created.rows[0].id, ...JSON.parse(payload), status: 'open' };
      }
    }

    await client.query('COMMIT');
    const teamViews = teams.map((team) => ({
      id: team.id,
      name: team.name,
      establishmentCode: estCode.get(team.establishmentId),
      capacityMinutes: team.capacityMinutes,
      loadMinutes: teamLoad.get(team.id) || 0,
      orders: ordersByTeam.get(team.id) || [],
    }));
    const unassignedViews = unassigned.map((visit) => ({
      establishmentCode: estCode.get(visit.establishmentId),
      minutes: visit.minutes,
      services: visit.services.map((service) => ({ equipmentId: service.equipmentId, tag: equipmentById.get(service.equipmentId)?.tag || null, serviceType: service.serviceType })),
    }));
    return { date, thresholdPct, teams: teamViews, unassigned: unassignedViews, alert, demand: { he: { minutes: heDemand, capacityMinutes: heCapacity } } };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// Lista os serviços de agenda de um dia (inclui pendências abertas de dias anteriores).
async function listAgenda({ companyId, date, teamId = null, establishmentId = null }) {
  const params = [companyId, date];
  const clauses = [`c.company_id = $1`, `ag.scheduled_for <= $2`, `ag.status IN ('planned', 'scheduled', 'in_progress')`];
  if (teamId) { params.push(teamId); clauses.push(`ag.team_id = $${params.length}`); }
  else if (establishmentId) { params.push(establishmentId); clauses.push(`COALESCE(eq.establishment_id, u.establishment_id) = $${params.length}`); }
  const result = await pool.query(`SELECT ag.id, ag.equipment_id AS "equipmentId", ag.team_id AS "teamId", ag.service_type AS "serviceType", ag.status, to_char(ag.scheduled_for, 'YYYY-MM-DD') AS "scheduledFor", ag.completed_at AS "completedAt", eq.tag AS fuel, eq.sector, eq.location, eq.criticality, t.name AS "teamName", est.code AS "establishmentCode" FROM agenda_services ag JOIN equipment eq ON eq.id = ag.equipment_id JOIN units u ON u.id = eq.unit_id JOIN clients c ON c.id = u.client_id LEFT JOIN teams t ON t.id = ag.team_id LEFT JOIN establishments est ON est.id = COALESCE(eq.establishment_id, u.establishment_id) WHERE ${clauses.join(' AND ')} ORDER BY ag.scheduled_for, ag.team_id, eq.sector, eq.tag`, params);
  return result.rows;
}

async function completeOrder({ companyId, orderId, teamId }) {
  const result = await pool.query(`UPDATE agenda_services ag SET status = 'completed', started_at = COALESCE(ag.started_at, now()), completed_at = now() FROM equipment eq, units u, clients c WHERE ag.id = $1 AND ag.status IN ('planned', 'scheduled', 'in_progress') AND eq.id = ag.equipment_id AND u.id = eq.unit_id AND c.id = u.client_id AND c.company_id = $2 AND ($3::bigint IS NULL OR ag.team_id = $3) RETURNING ag.id`, [orderId, companyId, teamId]);
  return result.rows[0] || null;
}

module.exports = { collectDue, compareDue, buildVisits, assignVisits, pickTeam, generateAgenda, listAgenda, completeOrder };