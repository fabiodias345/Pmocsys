const { pool } = require('./db');
const { generateAgenda, listAgenda, completeOrder, removeAgendaService, clearAgenda, allowedServiceTypes, openCorrectiveEstablishments, nextAvailableWorkingDay, listNonWorkingDays, listDailyOperations, DAILY_OPERATION_MODES } = require('./scheduler');
const { weatherForCompany } = require('./weather');
const { technicalAdmin, fullAdmin } = require('./access');

const TEAM_ROLES = ['general', 'filter', 'hygienization', 'corrective', 'room_pressure', 'room_air_quality', 'room_evaluations'];
const ROOM_EVALUATION_ROLES = ['room_pressure', 'room_air_quality', 'room_evaluations'];
const DEFAULT_AGENDA_STANDARD = { filterCleaning: 30, hygienization: 5 };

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
const laboratoryRole = (role) => ROOM_EVALUATION_ROLES.includes(role);
const validLaboratoryResponsible = (body) => laboratoryRole(nullable(body.role)) && nullable(body.responsibleName) && nullable(body.responsibleRg) && nullable(body.responsiblePhone) && nullable(body.responsibleEmail);
const admin = (user) => technicalAdmin(user);
const generalAdmin = (user) => fullAdmin(user);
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

async function visibilityEstablishmentId(user) {
  if (generalAdmin(user) || !['admin_technical', 'admin_financial'].includes(user.role)) return user.establishmentId || null;
  const code = user.role === 'admin_financial' ? 'AEHU' : 'HU';
  return (await pool.query('SELECT id FROM establishments WHERE company_id=$1 AND code=$2 AND active=true LIMIT 1', [user.companyId, code])).rows[0]?.id || null;
}

async function listTeams(user) {
  const params = [user.companyId];
  let scope = '';
  if (!generalAdmin(user)) {
    params.push(await visibilityEstablishmentId(user));
    scope = ' AND t.establishment_id = $2';
  }
  return pool.query(`SELECT t.id, t.name, t.role, t.capacity_minutes AS "capacityMinutes", t.active,
      t.establishment_id AS "establishmentId", e.code AS "establishmentCode",
      COALESCE(s.filter_cleaning, 30) AS "filterCleaning",
      COALESCE(s.hygienization, 5) AS hygienization
    FROM teams t
    JOIN establishments e ON e.id = t.establishment_id
    LEFT JOIN team_agenda_standards s ON s.company_id = t.company_id AND s.team_id = t.id
    WHERE t.company_id = $1 AND t.active = true AND t.role <> 'qai_temporary'${scope} ORDER BY e.code, t.sort, t.id`, params);
}

function agendaStandard(row) {
  return {
    teamId: row.id,
    teamName: row.name,
    establishmentId: row.establishmentId,
    establishmentCode: row.establishmentCode === 'HE' ? 'AEHU' : row.establishmentCode,
    filterCleaning: Number(row.filterCleaning ?? DEFAULT_AGENDA_STANDARD.filterCleaning),
    hygienization: Number(row.hygienization ?? DEFAULT_AGENDA_STANDARD.hygienization),
  };
}

async function listAgendaStandards(user) {
  const teams = await listTeams(user);
  return teams.rows.map(agendaStandard);
}

async function saveAgendaStandard(user, teamId, body) {
  if (!admin(user)) throw Object.assign(new Error('forbidden'), { status: 403 });
  const team = (await pool.query(`SELECT t.id, t.name, t.establishment_id AS "establishmentId", e.code AS "establishmentCode",
      COALESCE(s.filter_cleaning, 30) AS "filterCleaning", COALESCE(s.hygienization, 5) AS hygienization
    FROM teams t JOIN establishments e ON e.id = t.establishment_id
    LEFT JOIN team_agenda_standards s ON s.company_id = t.company_id AND s.team_id = t.id
    WHERE t.id = $1 AND t.company_id = $2 AND t.active = true`, [teamId, user.companyId])).rows[0];
  if (!team) throw Object.assign(new Error('team_not_found'), { status: 404 });
  if (!generalAdmin(user) && String(team.establishmentId) !== String(await visibilityEstablishmentId(user))) {
    throw Object.assign(new Error('forbidden'), { status: 403 });
  }
  const filterCleaning = body.filterCleaning === undefined ? Number(team.filterCleaning) : Number(body.filterCleaning);
  const hygienization = body.hygienization === undefined ? Number(team.hygienization) : Number(body.hygienization);
  if (!Number.isInteger(filterCleaning) || filterCleaning < 0 || !Number.isInteger(hygienization) || hygienization < 0) {
    throw Object.assign(new Error('invalid_agenda_standard'), { status: 400 });
  }
  const previousValues = { filterCleaning: Number(team.filterCleaning), hygienization: Number(team.hygienization) };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(`INSERT INTO team_agenda_standards (company_id, team_id, filter_cleaning, hygienization, updated_by)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (company_id, team_id) DO UPDATE SET filter_cleaning = EXCLUDED.filter_cleaning,
          hygienization = EXCLUDED.hygienization, updated_by = EXCLUDED.updated_by, updated_at = now()
        RETURNING filter_cleaning AS "filterCleaning", hygienization`, [user.companyId, teamId, filterCleaning, hygienization, user.userId]);
    const newValues = result.rows[0];
    await client.query(`INSERT INTO team_agenda_standards_history (company_id, team_id, previous_values, new_values, changed_by)
      VALUES ($1, $2, $3::jsonb, $4::jsonb, $5)`, [user.companyId, teamId, JSON.stringify(previousValues), JSON.stringify(newValues), user.userId]);
    await client.query('COMMIT');
    return { ...agendaStandard(team), ...newValues };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function saveAgendaStandards(user, body) {
  if (!admin(user)) throw Object.assign(new Error('forbidden'), { status: 403 });
  const teams = (await listTeams(user)).rows;
  const current = teams[0] || {};
  const filterCleaning = body.filterCleaning === undefined ? Number(current.filterCleaning ?? DEFAULT_AGENDA_STANDARD.filterCleaning) : Number(body.filterCleaning);
  const hygienization = body.hygienization === undefined ? Number(current.hygienization ?? DEFAULT_AGENDA_STANDARD.hygienization) : Number(body.hygienization);
  if (!Number.isInteger(filterCleaning) || filterCleaning < 0 || !Number.isInteger(hygienization) || hygienization < 0) {
    throw Object.assign(new Error('invalid_agenda_standard'), { status: 400 });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const team of teams) {
      const previousValues = { filterCleaning: Number(team.filterCleaning), hygienization: Number(team.hygienization) };
      await client.query(`INSERT INTO team_agenda_standards (company_id, team_id, filter_cleaning, hygienization, updated_by)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (company_id, team_id) DO UPDATE SET filter_cleaning = EXCLUDED.filter_cleaning,
          hygienization = EXCLUDED.hygienization, updated_by = EXCLUDED.updated_by, updated_at = now()`, [user.companyId, team.id, filterCleaning, hygienization, user.userId]);
      await client.query(`INSERT INTO team_agenda_standards_history (company_id, team_id, previous_values, new_values, changed_by)
        VALUES ($1, $2, $3::jsonb, $4::jsonb, $5)`, [user.companyId, team.id, JSON.stringify(previousValues), JSON.stringify({ filterCleaning, hygienization }), user.userId]);
    }
    await client.query('COMMIT');
    return { filterCleaning, hygienization, updatedTeams: teams.length };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function listSpecialWindows(user, date) {
  const scope = generalAdmin(user) ? '' : ' AND w.establishment_id = $3';
  const params = [user.companyId, date];
  if (!generalAdmin(user)) params.push(await visibilityEstablishmentId(user));
  const result = await pool.query(`SELECT w.id, to_char(w.target_date, 'YYYY-MM-DD') AS date,
      w.establishment_id AS "establishmentId", e.code AS "establishmentCode",
      w.service_type AS "serviceType", to_char(w.start_time, 'HH24:MI') AS "startTime",
      to_char(w.end_time, 'HH24:MI') AS "endTime", w.reason, w.priority, w.status,
      json_agg(json_build_object('equipmentId', i.equipment_id, 'teamId', i.team_id,
        'serviceType', i.service_type, 'status', i.status) ORDER BY i.team_id, i.equipment_id) AS items
    FROM special_service_windows w
    JOIN establishments e ON e.id = w.establishment_id
    JOIN special_service_window_items i ON i.window_id = w.id
    WHERE w.company_id = $1 AND w.target_date = $2${scope}
    GROUP BY w.id, e.code ORDER BY w.start_time, w.id`, params);
  return result.rows;
}

async function listAgendaEquipment(user) {
  const scope = generalAdmin(user) ? '' : ' AND COALESCE(eq.establishment_id, u.establishment_id) = $2';
  const params = [user.companyId];
  if (!generalAdmin(user)) params.push(await visibilityEstablishmentId(user));
  return (await pool.query(`SELECT eq.id, eq.tag AS fuel, eq.sector, eq.location,
      COALESCE(eq.establishment_id, u.establishment_id) AS "establishmentId"
    FROM equipment eq JOIN units u ON u.id = eq.unit_id JOIN clients c ON c.id = u.client_id
    WHERE c.company_id = $1 AND eq.active = true${scope} ORDER BY eq.sector, eq.tag`, params)).rows;
}

async function createSpecialWindow(user, body) {
  if (!admin(user)) throw Object.assign(new Error('forbidden'), { status: 403 });
  const date = nullable(body.date);
  const establishmentId = Number(body.establishmentId);
  const startTime = '00:00:00';
  const endTime = '23:59:59';
  const items = Array.isArray(body.items) ? body.items : [];
  if (!datePattern.test(date || '') || !establishmentId || !items.length || !nullable(body.reason)) {
    throw Object.assign(new Error('special_window_required'), { status: 400 });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const establishment = (await client.query('SELECT id FROM establishments WHERE id = $1 AND company_id = $2 AND active = true', [establishmentId, user.companyId])).rows[0];
    if (!establishment) throw Object.assign(new Error('establishment_not_found'), { status: 404 });
    const validTypes = new Set(['filter_cleaning', 'hygienization']);
    const normalizedItems = items.map((item) => ({ equipmentId: Number(item.equipmentId), teamId: Number(item.teamId), serviceType: nullable(item.serviceType) || 'hygienization' }));
    if (normalizedItems.some((item) => !validTypes.has(item.serviceType))) throw Object.assign(new Error('special_window_service_invalid'), { status: 400 });
    const windowType = new Set(normalizedItems.map((item) => item.serviceType)).size === 1 ? normalizedItems[0].serviceType : 'mixed';
    const window = (await client.query(`INSERT INTO special_service_windows
      (company_id, target_date, establishment_id, service_type, start_time, end_time, reason, priority, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [user.companyId, date, establishmentId, windowType, startTime, endTime, nullable(body.reason), Number(body.priority) || 1, user.userId])).rows[0];
    for (const item of normalizedItems) {
      const equipmentId = Number(item.equipmentId);
      const teamId = Number(item.teamId);
      const valid = (await client.query(`SELECT eq.id FROM equipment eq JOIN units u ON u.id = eq.unit_id JOIN clients c ON c.id = u.client_id
        JOIN teams t ON t.id = $3 WHERE eq.id = $1 AND c.company_id = $2 AND t.company_id = $2 AND t.active = true
          AND COALESCE(eq.establishment_id, u.establishment_id) = $4 AND t.establishment_id = $4`, [equipmentId, user.companyId, teamId, establishmentId])).rows[0];
      if (!valid) throw Object.assign(new Error('special_window_item_invalid'), { status: 400 });
      await client.query('INSERT INTO special_service_window_items (window_id, equipment_id, team_id, service_type, status) VALUES ($1, $2, $3, $4, \'released\')', [window.id, equipmentId, teamId, item.serviceType]);
      const conflict = (await client.query(`SELECT id FROM agenda_services
        WHERE equipment_id = $1 AND service_type = $2
          AND repeat_authorized = false
          AND status IN ('planned', 'released', 'scheduled', 'in_progress', 'partially_completed', 'pending_weather', 'pending_capacity')`, [equipmentId, item.serviceType])).rows[0];
      if (conflict) throw Object.assign(new Error('equipment_already_scheduled'), { status: 409 });
      await client.query(`INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for, billing_cycle, notes)
        VALUES ($1, $2, $3, 'released', $4, $5, $6)`, [equipmentId, teamId, item.serviceType, date, date.slice(0, 7), `Atendimento especial (dia inteiro): ${nullable(body.reason)}`]);
    }
    await client.query('COMMIT');
    return window;
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

const DAILY_SERVICE_TYPES = new Set(['filter_cleaning', 'hygienization', 'condenser_cleaning']);

async function saveDailyOperations(user, body) {
  const date = nullable(body.date);
  if (!datePattern.test(date || '')) throw Object.assign(new Error('invalid_date'), { status: 400 });
  if (!Array.isArray(body.operations)) throw Object.assign(new Error('operations_required'), { status: 400 });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const saved = [];
    for (const item of body.operations) {
      const teamId = Number(item.teamId);
      const mode = nullable(item.mode) || 'auto';
      if (!Number.isInteger(teamId) || !DAILY_OPERATION_MODES.has(mode)) throw Object.assign(new Error('invalid_daily_operation'), { status: 400 });
      if (mode === 'disabled' && !nullable(item.reason)) throw Object.assign(new Error('disabled_operation_reason_required'), { status: 400 });
      const team = await client.query('SELECT id, establishment_id FROM teams WHERE id = $1 AND company_id = $2 AND active = true', [teamId, user.companyId]);
      if (!team.rows[0]) throw Object.assign(new Error('team_not_found'), { status: 404 });
      const targetEstablishmentId = item.targetEstablishmentId ? Number(item.targetEstablishmentId) : team.rows[0].establishment_id;
      const establishment = await client.query('SELECT id FROM establishments WHERE id = $1 AND company_id = $2 AND active = true', [targetEstablishmentId, user.companyId]);
      if (!establishment.rows[0]) throw Object.assign(new Error('establishment_not_found'), { status: 404 });
      const serviceTypes = Array.isArray(item.serviceTypes) ? [...new Set(item.serviceTypes.filter((type) => DAILY_SERVICE_TYPES.has(type)))] : [];
      const existing = await client.query('SELECT id FROM team_daily_operations WHERE company_id = $1 AND team_id = $2 AND target_date = $3', [user.companyId, teamId, date]);
      const result = await client.query(`INSERT INTO team_daily_operations
          (company_id, team_id, target_date, mode, target_establishment_id, service_types, priority, reason, start_time, end_time, created_by)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (company_id, team_id, target_date) DO UPDATE SET
          mode = EXCLUDED.mode, target_establishment_id = EXCLUDED.target_establishment_id,
          service_types = EXCLUDED.service_types, priority = EXCLUDED.priority,
          reason = EXCLUDED.reason, start_time = EXCLUDED.start_time, end_time = EXCLUDED.end_time,
          created_by = EXCLUDED.created_by, updated_at = now()
        RETURNING id, team_id AS "teamId", target_date AS "targetDate", mode,
          target_establishment_id AS "targetEstablishmentId", service_types AS "serviceTypes",
          priority, reason, start_time AS "startTime", end_time AS "endTime", created_by AS "createdBy", updated_at AS "updatedAt"`,
      [user.companyId, teamId, date, mode, targetEstablishmentId, serviceTypes, Number(item.priority) || 0, nullable(item.reason), nullable(item.startTime), nullable(item.endTime), user.userId]);
      const operation = result.rows[0];
      await client.query(`INSERT INTO team_daily_operations_history (operation_id, company_id, team_id, target_date, action, snapshot, changed_by)
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`, [operation.id, user.companyId, teamId, date, existing.rows[0] ? 'updated' : 'created', JSON.stringify(operation), user.userId]);
      saved.push(operation);
    }
    await client.query('COMMIT');
    return saved;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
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
      if (laboratoryRole(role) && !validLaboratoryResponsible(body)) return invalid(response, 'laboratory_responsible_required');
      const establishment = await pool.query('SELECT id FROM establishments WHERE id = $1 AND company_id = $2', [establishmentId, user.companyId]);
      if (!establishment.rows[0]) return invalid(response, 'establishment_not_found');
      const nrRequired = body.nrRequired === undefined ? !laboratoryRole(role) : Boolean(body.nrRequired);
      const result = await pool.query('INSERT INTO teams (company_id, establishment_id, name, capacity_minutes, role, nr_required, lab_responsible_name, lab_responsible_rg, lab_responsible_phone, lab_responsible_email) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id, name, role, capacity_minutes, nr_required', [user.companyId, establishmentId, name, capacityMinutes, role, nrRequired, nullable(body.responsibleName), nullable(body.responsibleRg), nullable(body.responsiblePhone), nullable(body.responsibleEmail)]);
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
    if (request.method === 'GET' && url.pathname === '/agenda/standards') {
      return json(response, 200, { standards: await listAgendaStandards(user) }, request);
    }
    if (request.method === 'PUT' && url.pathname === '/agenda/standards') {
      const body = await readBody(request);
      const standard = await saveAgendaStandards(user, body);
      return json(response, 200, { standard }, request);
    }
    const agendaStandardMatch = url.pathname.match(/^\/agenda\/standards\/(\d+)$/);
    if (request.method === 'PUT' && agendaStandardMatch) {
      const body = await readBody(request);
      const standard = await saveAgendaStandard(user, Number(agendaStandardMatch[1]), body);
      return json(response, 200, { standard }, request);
    }
    if (request.method === 'GET' && url.pathname === '/agenda/operations') {
      const date = nullable(url.searchParams.get('date'));
      if (!datePattern.test(date || '')) return invalid(response, 'invalid_date');
      const operations = await listDailyOperations({ companyId: user.companyId, date });
      return json(response, 200, { date, operations }, request);
    }
    if (request.method === 'GET' && url.pathname === '/agenda/special-windows') {
      const date = nullable(url.searchParams.get('date'));
      if (!datePattern.test(date || '')) return invalid(response, 'invalid_date');
      return json(response, 200, { date, windows: await listSpecialWindows(user, date) }, request);
    }
    if (request.method === 'GET' && url.pathname === '/agenda/equipment') {
      return json(response, 200, { equipment: await listAgendaEquipment(user) }, request);
    }
    if (request.method === 'POST' && url.pathname === '/agenda/special-windows') {
      const body = await readBody(request);
      const window = await createSpecialWindow(user, body);
      return json(response, 201, { window }, request);
    }
    if (request.method === 'PUT' && url.pathname === '/agenda/operations') {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const body = await readBody(request);
      const operations = await saveDailyOperations(user, body);
      return json(response, 200, { date: body.date, operations }, request);
    }
    const operationMatch = url.pathname.match(/^\/agenda\/operations\/team\/(\d+)$/);
    if (request.method === 'DELETE' && operationMatch) {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const date = nullable(url.searchParams.get('date'));
      if (!datePattern.test(date || '')) return invalid(response, 'invalid_date');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await client.query(`DELETE FROM team_daily_operations
          WHERE company_id = $1 AND team_id = $2 AND target_date = $3
          RETURNING id, team_id AS "teamId", target_date AS "targetDate", mode,
            target_establishment_id AS "targetEstablishmentId", service_types AS "serviceTypes",
            priority, reason`, [user.companyId, Number(operationMatch[1]), date]);
        if (!result.rows[0]) {
          await client.query('ROLLBACK');
          return invalid(response, 'operation_not_found', 404);
        }
        await client.query(`INSERT INTO team_daily_operations_history (operation_id, company_id, team_id, target_date, action, snapshot, changed_by)
          VALUES ($1, $2, $3, $4, 'restored_default', $5::jsonb, $6)`, [result.rows[0].id, user.companyId, Number(operationMatch[1]), date, JSON.stringify(result.rows[0]), user.userId]);
        await client.query('COMMIT');
        return json(response, 200, { restoredDefault: true, date, teamId: Number(operationMatch[1]) }, request);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }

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
        const validModes = DAILY_OPERATION_MODES;
        for (const [teamId, mode] of Object.entries(body.modes)) {
          if (validModes.has(mode)) modes[String(teamId)] = mode;
        }
      }
      const quantities = body.quantities && typeof body.quantities === 'object' && !Array.isArray(body.quantities) ? body.quantities : null;
      if (quantities) {
        for (const type of ['filter_cleaning', 'hygienization', 'condenser_cleaning']) {
          if (!Number.isInteger(Number(quantities[type] ?? 0)) || Number(quantities[type] ?? 0) < 0) return invalid(response, 'invalid_daily_quantity');
        }
      }
      const scheduleMode = ['automatic', 'manual'].includes(body.scheduleMode) ? body.scheduleMode : null;
      const manualAssignments = Array.isArray(body.manualAssignments) ? body.manualAssignments : [];
      if (scheduleMode === 'manual' && manualAssignments.some((item) => !Number.isInteger(Number(item?.teamId)) || !['filter', 'hygienization', 'corrective', 'disabled'].includes(item?.mode) || (item?.preventiveStage != null && !['evaporator', 'condenser', 'both'].includes(item.preventiveStage)))) return invalid(response, 'invalid_manual_assignment');
      const result = await generateAgenda({ companyId: user.companyId, date, thresholdPct, modes, quantities, scheduleMode, manualAssignments, establishmentId: generalAdmin(user) ? null : await visibilityEstablishmentId(user) });
      return json(response, 200, result, request);
    }
    if (request.method === 'GET' && url.pathname === '/agenda') {
      const date = nullable(url.searchParams.get('date')) || await nextAvailableWorkingDay(user.companyId);
      if (!datePattern.test(date)) return invalid(response, 'invalid_date');
      const scope = generalAdmin(user) ? { teamId: null, establishmentId: null } : user.role === 'technician' ? { teamId: await userTeam(user), establishmentId: null } : { teamId: null, establishmentId: await visibilityEstablishmentId(user) };
      const rows = await listAgenda({ companyId: user.companyId, date, ...scope });
      const teams = await listTeams(user);
      const operations = await listDailyOperations({ companyId: user.companyId, date });
      // Quando a data consultada é feriado nacional ou bloqueio manual da
      // empresa, a tela mostra um aviso em vez de uma agenda vazia confusa.
      const blockedDays = await listNonWorkingDays({ companyId: user.companyId, from: date, to: date });
      return json(response, 200, { date, teams: teams.rows, operations, orders: rows, blocked: blockedDays[0] || null }, request);
    }

    // --- Conclusão / remoção de serviço da agenda ---
    const completeMatch = url.pathname.match(/^\/agenda\/services\/(\d+)\/complete$/);
    const authorizeRepeatMatch = url.pathname.match(/^\/agenda\/services\/(\d+)\/authorize-repeat$/);
    if (request.method === 'POST' && authorizeRepeatMatch) {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const body = await readBody(request);
      const reason = nullable(body.reason);
      if (!reason) return invalid(response, 'repeat_authorization_reason_required');
      const result = await pool.query(`UPDATE agenda_services SET repeat_authorized = true,
          repeat_authorized_by = $2, repeat_authorized_at = now(), repeat_authorization_reason = $3
        WHERE id = $1 AND repeat_authorized = false RETURNING id`, [Number(authorizeRepeatMatch[1]), user.userId, reason]);
      if (!result.rows[0]) return invalid(response, 'service_not_found_or_already_authorized', 404);
      return json(response, 200, { authorized: true, orderId: result.rows[0].id }, request);
    }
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
      const result = await clearAgenda({ companyId: user.companyId, date, establishmentId: generalAdmin(user) ? null : await visibilityEstablishmentId(user) });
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
          const transferDate = dateKey(alert.rows[0].target_date);
          await client.query(`INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for, billing_cycle) VALUES ($1, $2, $3, 'scheduled', $4, $5) ON CONFLICT DO NOTHING`, [item.equipmentId, teamId, item.serviceType, transferDate, transferDate.slice(0, 7)]);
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
      const scope = generalAdmin(user) ? '' : ' AND COALESCE(eq.establishment_id, u.establishment_id) = $2';
      if (!generalAdmin(user)) params.push(await visibilityEstablishmentId(user));
      const result = await pool.query(`SELECT eq.id, eq.tag AS fuel, eq.sector, eq.location, eq.model, eq.criticality, est.code AS establishment_code FROM equipment eq JOIN units u ON u.id = eq.unit_id JOIN clients c ON c.id = u.client_id LEFT JOIN establishments est ON est.id = COALESCE(eq.establishment_id, u.establishment_id) WHERE c.company_id = $1 AND (eq.criticality IS NULL OR trim(upper(eq.criticality)) NOT IN ('ALTA', 'MEDIA', 'MÉDIA', 'BAIXA'))${scope} ORDER BY est.code, eq.sector, eq.tag`, params);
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
    if (error.status) return invalid(response, error.message, error.status);
    if (error.code === '23505') return invalid(response, 'duplicate_order', 409);
    return json(response, 500, { error: 'internal_error' }, request);
  }
}

module.exports = { handleAgenda };
