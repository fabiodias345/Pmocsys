const { pool } = require('./db');
const { generateAgenda, listAgenda, completeOrder } = require('./scheduler');
const { nextWorkingDay } = require('../../../packages/shared/src/domain');

function json(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': 'http://localhost:4173', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' });
  response.end(JSON.stringify(body));
}

async function readBody(request) {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

const nullable = (value) => String(value ?? '').trim() || null;
const admin = (user) => user.role === 'admin';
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
  return pool.query(`SELECT t.id, t.name, t.capacity_minutes, t.active, t.establishment_id, e.code AS establishment_code FROM teams t JOIN establishments e ON e.id = t.establishment_id WHERE t.company_id = $1${scope} ORDER BY e.code, t.sort, t.id`, params);
}

async function handleAgenda(request, response, user, url) {
  try {
    // --- Equipes ---
    if (request.method === 'GET' && url.pathname === '/teams') {
      const result = await listTeams(user);
      return json(response, 200, { teams: result.rows });
    }
    if (request.method === 'POST' && url.pathname === '/teams') {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const body = await readBody(request);
      const name = nullable(body.name);
      const establishmentId = Number(body.establishmentId);
      const capacityMinutes = Number(body.capacityMinutes) || 480;
      if (!name || !establishmentId) return invalid(response, 'name_and_establishment_required');
      const establishment = await pool.query('SELECT id FROM establishments WHERE id = $1 AND company_id = $2', [establishmentId, user.companyId]);
      if (!establishment.rows[0]) return invalid(response, 'establishment_not_found');
      const result = await pool.query('INSERT INTO teams (company_id, establishment_id, name, capacity_minutes) VALUES ($1, $2, $3, $4) RETURNING id, name, capacity_minutes', [user.companyId, establishmentId, name, capacityMinutes]);
      return json(response, 201, { team: result.rows[0] });
    }
    const teamMatch = url.pathname.match(/^\/teams\/(\d+)$/);
    if (request.method === 'PATCH' && teamMatch) {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const body = await readBody(request);
      const result = await pool.query(`UPDATE teams SET name = COALESCE($2, name), capacity_minutes = COALESCE($3, capacity_minutes), active = COALESCE($4, active) WHERE id = $1 AND company_id = $5 RETURNING id, name, capacity_minutes, active`, [Number(teamMatch[1]), nullable(body.name), body.capacityMinutes ? Number(body.capacityMinutes) : null, body.active === undefined ? null : Boolean(body.active), user.companyId]);
      if (!result.rows[0]) return invalid(response, 'team_not_found', 404);
      return json(response, 200, { team: result.rows[0] });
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
      return json(response, 200, { user: result.rows[0] });
    }

    // --- Geração e consulta da agenda ---
    if (request.method === 'POST' && url.pathname === '/agenda/generate') {
      if (user.role === 'viewer') return invalid(response, 'forbidden', 403);
      const body = await readBody(request);
      const date = nullable(body.date) || nextWorkingDay();
      if (!datePattern.test(date)) return invalid(response, 'invalid_date');
      const thresholdPct = body.thresholdPct ? Number(body.thresholdPct) : 60;
      const result = await generateAgenda({ companyId: user.companyId, date, thresholdPct });
      return json(response, 200, result);
    }
    if (request.method === 'GET' && url.pathname === '/agenda') {
      const date = nullable(url.searchParams.get('date')) || nextWorkingDay();
      if (!datePattern.test(date)) return invalid(response, 'invalid_date');
      const scope = admin(user) ? { teamId: null, establishmentId: null } : user.role === 'technician' ? { teamId: await userTeam(user), establishmentId: null } : { teamId: null, establishmentId: user.establishmentId };
      const rows = await listAgenda({ companyId: user.companyId, date, ...scope });
      const teams = await listTeams(user);
      return json(response, 200, { date, teams: teams.rows, orders: rows });
    }

    // --- Conclusão de serviço da agenda ---
    const completeMatch = url.pathname.match(/^\/agenda\/services\/(\d+)\/complete$/);
    if (request.method === 'POST' && completeMatch) {
      const teamId = admin(user) ? null : await userTeam(user);
      const completed = await completeOrder({ companyId: user.companyId, orderId: Number(completeMatch[1]), teamId });
      if (!completed) return invalid(response, 'order_not_found_or_not_yours', 404);
      return json(response, 200, { completed: true, orderId: completed.id });
    }

    // --- Alertas de apoio HE ---
    if (request.method === 'GET' && url.pathname === '/agenda/alerts') {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const result = await pool.query(`SELECT id, target_date AS "targetDate", kind, status, payload, created_at AS "createdAt" FROM agenda_alerts WHERE company_id = $1 AND status = 'open' ORDER BY target_date`, [user.companyId]);
      return json(response, 200, { alerts: result.rows });
    }
    const approveMatch = url.pathname.match(/^\/agenda\/alerts\/(\d+)\/approve$/);
    if (request.method === 'POST' && approveMatch) {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const body = await readBody(request);
      const teamId = Number(body.teamId);
      const alert = await pool.query(`SELECT id, target_date, payload FROM agenda_alerts WHERE id = $1 AND company_id = $2 AND status = 'open'`, [Number(approveMatch[1]), user.companyId]);
      if (!alert.rows[0]) return invalid(response, 'alert_not_found', 404);
      const team = await pool.query('SELECT id FROM teams WHERE id = $1 AND company_id = $2 AND active = true', [teamId, user.companyId]);
      if (!team.rows[0]) return invalid(response, 'team_not_found', 404);
      const payload = alert.rows[0].payload;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        for (const item of payload.surplus || []) {
          await client.query(`INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for) VALUES ($1, $2, $3, 'scheduled', $4) ON CONFLICT DO NOTHING`, [item.equipmentId, teamId, item.serviceType, dateKey(alert.rows[0].target_date)]);
        }
        await client.query(`UPDATE agenda_alerts SET status = 'approved', resolved_at = now(), payload = payload || jsonb_build_object('approvedTeamId', $2::bigint) WHERE id = $1`, [alert.rows[0].id, teamId]);
        await client.query('COMMIT');
        return json(response, 200, { approved: true, alertId: alert.rows[0].id, teamId });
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
      return json(response, 200, { dismissed: true, alertId: result.rows[0].id });
    }

    // --- Fila de classificação (máquinas sem criticidade) ---
    if (request.method === 'GET' && url.pathname === '/agenda/classification') {
      const params = [user.companyId];
      const scope = admin(user) ? '' : ' AND COALESCE(eq.establishment_id, u.establishment_id) = $2';
      if (!admin(user)) params.push(user.establishmentId);
      const result = await pool.query(`SELECT eq.id, eq.tag AS fuel, eq.sector, eq.location, eq.model, eq.criticality, est.code AS establishment_code FROM equipment eq JOIN units u ON u.id = eq.unit_id JOIN clients c ON c.id = u.client_id LEFT JOIN establishments est ON est.id = COALESCE(eq.establishment_id, u.establishment_id) WHERE c.company_id = $1 AND (eq.criticality IS NULL OR trim(upper(eq.criticality)) NOT IN ('ALTA', 'MEDIA', 'BAIXA'))${scope} ORDER BY est.code, eq.sector, eq.tag`, params);
      return json(response, 200, { equipment: result.rows });
    }
    const classifyMatch = url.pathname.match(/^\/agenda\/classification\/(\d+)$/);
    if (request.method === 'POST' && classifyMatch) {
      if (!admin(user)) return invalid(response, 'forbidden', 403);
      const body = await readBody(request);
      const criticality = nullable(body.criticality)?.toUpperCase();
      if (!['ALTA', 'MEDIA', 'BAIXA'].includes(criticality)) return invalid(response, 'invalid_criticality');
      const result = await pool.query(`UPDATE equipment eq SET criticality = $2 FROM units u, clients c WHERE eq.id = $1 AND u.id = eq.unit_id AND c.id = u.client_id AND c.company_id = $3 RETURNING eq.id, eq.tag, eq.criticality`, [Number(classifyMatch[1]), criticality, user.companyId]);
      if (!result.rows[0]) return invalid(response, 'equipment_not_found', 404);
      return json(response, 200, { equipment: result.rows[0] });
    }

    return false;
  } catch (error) {
    console.error(error.message);
    if (error.status === 400) return invalid(response, error.message);
    if (error.code === '23505') return invalid(response, 'duplicate_order', 409);
    return json(response, 500, { error: 'internal_error' });
  }
}

module.exports = { handleAgenda };