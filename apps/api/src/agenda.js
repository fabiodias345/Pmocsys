const { pool } = require('./db');
const { generateAgenda, listAgenda, completeOrder, removeAgendaService, clearAgenda, allowedServiceTypes, openCorrectiveEstablishments, nextAvailableWorkingDay, listNonWorkingDays } = require('./scheduler');
const { weatherForCompany } = require('./weather');
const { technicalAdmin } = require('./access');

const TEAM_ROLES = ['general', 'filter', 'hygienization', 'corrective'];

function json(response, status, body, request) {
  const origin = request?.headers?.origin;
  response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': (['http://localhost:4173','http://127.0.0.1:4173'].includes(origin) ? origin : 'http://localhost:4173'), 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' });
  response.end(JSON.stringify(body));
}

async function readBody(request) {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

const nullable = (value) => String(value ?? '').trim() || null;
const admin = (user) => technicalAdmin(user);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const dateKey = (value) => {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

async function userTeam(user) {
  const result = await pool.query('SELECT team_id FROM users WHERE id = $1', [user.userId]);
  return result.rows[0]?.team_id || null;
}

function invalid(response, error, status = 400) {
  return json(response, status, { error });
}

async function listTeams(user) {
  const params = [user.companyId];
  let scope = '';
  if (!admin(user)) {
    params.push(user.establishmentId);
    scope = ' AND t.establishment_id = $2';
  }
  return pool.query(`SELECT t.id, t.name, t.role, t.capacity_minutes, t.active, t.establishment_id, e.code AS establishment_code FROM teams t JOIN establishments e ON e.id = t.establishment_id WHERE t.company_id = $1${scope} ORDER BY e.code, t.sort, t.id`, params);
}

async function handleAgenda(request, response, user, url) {
  try {
    // --- Equipes ---
    if (request.method === 'GET' && url.pathname === '/teams') {
      const result = await listTeams(user);
      return json(response, 200, { teams: result.rows }, request);
    }
    if (request.method === 'POST' && url.pathname === '/teams') {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const body = await readBody(request);
      const name = nullable(body.name);
      const establishmentId = Number(body.establishmentId);
      const capacityMinutes = Number(body.capacityMinutes) || 480;
      const role = nullable(body.role) || 'general';
      if (!name || !establishmentId) return invalid(response, 'name_and_establishment_required');
      if (!TEAM_ROLES.includes(role)) return invalid(response, 'invalid_team_role');
      const establishment = await pool.query('SELECT id FROM establishments WHERE id = $1 AND company_id = $2', [establishmentId, user.companyId]);
      if (!establishment.rows[0]) return invalid(response, 'establishment_not_found');
      const result = await pool.query('INSERT INTO teams (company_id, establishment_id, name, capacity_minutes, role) VALUES ($1, $2, $3, $4, $5) RETURNING id, name, role, capacity_minutes', [user.companyId, establishmentId, name, capacityMinutes, role]);
      return json(response, 201, { team: result.rows[0] }, request);
    }
    const teamMatch = url.pathname.match(/^\/teams\/(\d+)$/);
    if (request.method === 'PATCH' && teamMatch) {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const fixed = await pool.query(
        'SELECT is_fixed FROM teams WHERE id = $1 AND company_id = $2',
        [Number(teamMatch[1]), user.companyId],
      );
      if (!fixed.rows[0]) return invalid(response, 'team_not_found', 404);
      if (fixed.rows[0].is_fixed) return invalid(response, 'fixed_team_cannot_be_changed', 409);
      const body = await readBody(request);
      const role = nullable(body.role);
      if (role && !TEAM_ROLES.includes(role)) return invalid(response, 'invalid_team_role');
      const result = await pool.query(`UPDATE teams SET name = COALESCE($2, name), role = COALESCE($3, role), capacity_minutes = COALESCE($4, capacity_minutes), active = COALESCE($5, active) WHERE id = $1 AND company_id = $6 RETURNING id, name, role, capacity_minutes, active`, [Number(teamMatch[1]), nullable(body.name), role, body.capacityMinutes ? Number(body.capacityMinutes) : null, body.active === undefined ? null : Boolean(body.active), user.companyId]);
      return json(response, 200, { team: result.rows[0] }, request);
    }
    const userTeamMatch = url.pathname.match(/^\/users\/(\d+)\/team$/);
    if (request.method === 'PATCH' && userTeamMatch) {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const body = await readBody(request);
      const teamId = body.teamId ? Number(body.teamId) : null;
      if (teamId) {
        const team = await pool.query('SELECT id FROM teams WHERE id = $1 AND company_id = $2', [teamId, user.companyId]);
        if (!team.rows[0]) return invalid(response, 'team_not_found', 404);
      }
      const result = await pool.query('UPDATE users SET team_id = $2 WHERE id = $1 AND company_id = $3 RETURNING id, full_name, team_id', [Number(userTeamMatch[1]), teamId, user.companyId]);
      if (!result.rows[0]) return invalid(response, 'user_not_found', 404);
      return json(response, 200, { user: result.rows[0] }, request);
    }

    // --- Previsão do tempo para a data (widget básico na aba Agenda) ---
    if (request.method === 'GET' && url.pathname === '/agenda/weather') {
      const date = nullable(url.searchParams.get('date')) || dateKey(new Date());
      if (!datePattern.test(date)) return invalid(response, 'invalid_date');
      const weather = await weatherForCompany(user.companyId, date);
      return json(response, 200, { weather }, request);
    }

    // --- Dias não úteis (feriados + bloqueios manuais do admin) ---
    if (request.method === 'GET' && url.pathname === '/agenda/non-working') {
      const from = nullable(url.searchParams.get('from')) || nullable(url.searchParams.get('date')) || dateKey(new Date());
      const to = nullable(url.searchParams.get('to'));
      if (!datePattern.test(from)) return invalid(response, 'invalid_date');
      if (to && !datePattern.test(to)) return invalid(response, 'invalid_date');
      // Sem `to`, cobre até o fim do mês de `from` (para a tela de bloqueios).
      const end = to || new Date(Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)), 0)).toISOString().slice(0, 10);
      const days = await listNonWorkingDays({ companyId: user.companyId, from, to: end });
      return json(response, 200, { days }, request);
    }
    const blockedMatch = url.pathname.match(/^\/agenda\/non-working\/(\d+)$/);
    if (request.method === 'DELETE' && blockedMatch) {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const result = await pool.query(`DELETE FROM non_working_days WHERE id = $1 AND company_id = $2 RETURNING id`, [Number(blockedMatch[1]), user.companyId]);
      if (!result.rows[0]) return invalid(response, 'blocked_day_not_found', 404);
      return json(response, 200, { removed: true, id: result.rows[0].id }, request);
    }
    if (request.method === 'POST' && url.pathname === '/agenda/non-working') {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const body = await readBody(request);
      const date = nullable(body.date);
      if (!datePattern.test(date || '')) return invalid(response, 'invalid_date');
      const reason = nullable(body.reason) || 'Bloqueio manual';
      const result = await pool.query(`INSERT INTO non_working_days (company_id, date, reason) VALUES ($1, $2, $3) ON CONFLICT (company_id, date) DO UPDATE SET reason = EXCLUDED.reason RETURNING id, to_char(date, 'YYYY-MM-DD') AS date, reason`, [user.companyId, date, reason]);
      return json(response, 201, { day: result.rows[0] }, request);
    }

    // --- Geração e consulta da agenda ---
    if (request.method === 'POST' && url.pathname === '/agenda/generate') {
      if (user.role === 'viewer') return invalid(response, 'forbidden', 403);
      const body = await readBody(request);
      const date = nullable(body.date) || await nextAvailableWorkingDay(user.companyId);
      if (!datePattern.test(date)) return invalid(response, 'invalid_date');
      const thresholdPct = body.thresholdPct ? Number(body.thresholdPct) : 60;
      // Modos do dia por equipe (auto/filter/hygienization/disabled) — valem só
      // para esta geração e para a data informada; não são persistidos.
      const modes = {};
      if (body.modes && typeof body.modes === 'object' && !Array.isArray(body.modes)) {
        const validModes = new Set(['auto', 'filter', 'hygienization', 'disabled']);
        for (const [teamId, mode] of Object.entries(body.modes)) {
          if (validModes.has(mode)) modes[String(teamId)] = mode;
        }
      }
      const result = await generateAgenda({ companyId: user.companyId, date, thresholdPct, modes });
      return json(response, 200, result, request);
    }
    if (request.method === 'GET' && url.pathname === '/agenda') {
      const date = nullable(url.searchParams.get('date')) || await nextAvailableWorkingDay(user.companyId);
      if (!datePattern.test(date)) return invalid(response, 'invalid_date');
      const scope = admin(user) ? { teamId: null, establishmentId: null } : user.role === 'technician' ? { teamId: await userTeam(user), establishmentId: null } : { teamId: null, establishmentId: user.establishmentId };
      const rows = await listAgenda({ companyId: user.companyId, date, ...scope });
      const teams = await listTeams(user);
      // Quando a data consultada é feriado nacional ou bloqueio manual da
      // empresa, a tela mostra um aviso em vez de uma agenda vazia confusa.
      const blockedDays = await listNonWorkingDays({ companyId: user.companyId, from: date, to: date });
      return json(response, 200, { date, teams: teams.rows, orders: rows, blocked: blockedDays[0] || null }, request);
    }

    // --- Conclusão / remoção de serviço da agenda ---
    const completeMatch = url.pathname.match(/^\/agenda\/services\/(\d+)\/complete$/);
    if (request.method === 'POST' && completeMatch) {
      if (user.role === 'viewer') return invalid(response, 'forbidden', 403);
      const teamId = admin(user) ? null : await userTeam(user);
      const completed = await completeOrder({ companyId: user.companyId, orderId: Number(completeMatch[1]), teamId });
      if (!completed) return invalid(response, 'order_not_found_or_not_yours', 404);
      return json(response, 200, { completed: true, orderId: completed.id }, request);
    }
    const removeMatch = url.pathname.match(/^\/agenda\/services\/(\d+)$/);
    if (request.method === 'DELETE' && removeMatch) {
      if (user.role === 'viewer') return invalid(response, 'forbidden', 403);
      const teamId = admin(user) ? null : await userTeam(user);
      const removed = await removeAgendaService({ companyId: user.companyId, orderId: Number(removeMatch[1]), teamId });
      if (!removed) return invalid(response, 'order_not_found_or_not_yours', 404);
      return json(response, 200, { removed: true, orderId: removed.id }, request);
    }

    // --- Limpeza da agenda (admin) ---
    if (request.method === 'DELETE' && url.pathname === '/agenda') {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const date = nullable(url.searchParams.get('date'));
      if (date && !datePattern.test(date)) return invalid(response, 'invalid_date');
      const result = await clearAgenda({ companyId: user.companyId, date });
      return json(response, 200, { removed: result.removed, date }, request);
    }

    // --- Alertas de apoio HE ---
    if (request.method === 'GET' && url.pathname === '/agenda/alerts') {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const result = await pool.query(`SELECT id, target_date AS "targetDate", kind, status, payload, created_at AS "createdAt" FROM agenda_alerts WHERE company_id = $1 AND status = 'open' ORDER BY target_date`, [user.companyId]);
      return json(response, 200, { alerts: result.rows }, request);
    }
    const approveMatch = url.pathname.match(/^\/agenda\/alerts\/(\d+)\/approve$/);
    if (request.method === 'POST' && approveMatch) {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const body = await readBody(request);
      const teamId = Number(body.teamId);
      const alert = await pool.query(`SELECT id, target_date, payload FROM agenda_alerts WHERE id = $1 AND company_id = $2 AND status = 'open'`, [Number(approveMatch[1]), user.companyId]);
      if (!alert.rows[0]) return invalid(response, 'alert_not_found', 404);
      const team = await pool.query('SELECT id, role, establishment_id AS "establishmentId" FROM teams WHERE id = $1 AND company_id = $2 AND active = true', [teamId, user.companyId]);
      if (!team.rows[0]) return invalid(response, 'team_not_found', 404);
      const { role, establishmentId } = team.rows[0];
      const payload = alert.rows[0].payload;
      // Respeita o papel da equipe: transfere apenas os serviços que ela executa.
      const compatible = (payload.surplus || []).filter((item) => allowedServiceTypes(role).includes(item.serviceType));
      if (!compatible.length) return invalid(response, 'no_compatible_services_for_team_role');
      // Equipe corretiva só apoia se não houver corretiva aberta no estabelecimento.
      if (role === 'corrective' && (await openCorrectiveEstablishments(user.companyId)).has(Number(establishmentId))) {
        return invalid(response, 'team_busy_with_corrective');
      }
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        for (const item of compatible) {
          await client.query(`INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for) VALUES ($1, $2, $3, 'scheduled', $4) ON CONFLICT DO NOTHING`, [item.equipmentId, teamId, item.serviceType, dateKey(alert.rows[0].target_date)]);
        }
        await client.query(`UPDATE agenda_alerts SET status = 'approved', resolved_at = now(), payload = payload || jsonb_build_object('approvedTeamId', $2::bigint) WHERE id = $1`, [alert.rows[0].id, teamId]);
        await client.query('COMMIT');
        return json(response, 200, { approved: true, alertId: alert.rows[0].id, teamId }, request);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }
    const dismissMatch = url.pathname.match(/^\/agenda\/alerts\/(\d+)\/dismiss$/);
    if (request.method === 'POST' && dismissMatch) {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const result = await pool.query(`UPDATE agenda_alerts SET status = 'dismissed', resolved_at = now() WHERE id = $1 AND company_id = $2 AND status = 'open' RETURNING id`, [Number(dismissMatch[1]), user.companyId]);
      if (!result.rows[0]) return invalid(response, 'alert_not_found', 404);
      return json(response, 200, { dismissed: true, alertId: result.rows[0].id }, request);
    }

    // --- Fila de classificação (máquinas sem criticidade) ---
    if (request.method === 'GET' && url.pathname === '/agenda/classification') {
      const params = [user.companyId];
      const scope = admin(user) ? '' : ' AND COALESCE(eq.establishment_id, u.establishment_id) = $2';
      if (!admin(user)) params.push(user.establishmentId);
      const result = await pool.query(`SELECT eq.id, eq.tag AS fuel, eq.sector, eq.location, eq.model, eq.criticality, est.code AS establishment_code FROM equipment eq JOIN units u ON u.id = eq.unit_id JOIN clients c ON c.id = u.client_id LEFT JOIN establishments est ON est.id = COALESCE(eq.establishment_id, u.establishment_id) WHERE c.company_id = $1 AND (eq.criticality IS NULL OR trim(upper(eq.criticality)) NOT IN ('ALTA', 'MEDIA', 'BAIXA'))${scope} ORDER BY est.code, eq.sector, eq.tag`, params);
      return json(response, 200, { equipment: result.rows }, request);
    }
    const classifyMatch = url.pathname.match(/^\/agenda\/classification\/(\d+)$/);
    if (request.method === 'POST' && classifyMatch) {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const body = await readBody(request);
      const criticality = nullable(body.criticality)?.toUpperCase();
      if (!['ALTA', 'MEDIA', 'BAIXA'].includes(criticality)) return invalid(response, 'invalid_criticality');
      const result = await pool.query(`UPDATE equipment eq SET criticality = $2 FROM units u, clients c WHERE eq.id = $1 AND u.id = eq.unit_id AND c.id = u.client_id AND c.company_id = $3 RETURNING eq.id, eq.tag, eq.criticality`, [Number(classifyMatch[1]), criticality, user.companyId]);
      if (!result.rows[0]) return invalid(response, 'equipment_not_found', 404);
      return json(response, 200, { equipment: result.rows[0] }, request);
    }

    return false;
  } catch (error) {
    console.error(error.message);
    if (error.status === 400) return invalid(response, error.message);
    if (error.code === '23505') return invalid(response, 'duplicate_order', 409);
    return json(response, 500, { error: 'internal_error' }, request);
  }
}

module.exports = { handleAgenda };
