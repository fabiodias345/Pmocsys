const { pool } = require('./db');
const { technicalAdmin } = require('./access');

const evaluationTypes = ['pressure', 'air_quality'];
const roomClassifications = ['critical', 'semicritical', 'non_critical'];
const frequencies = ['weekly', 'fortnightly', 'monthly', 'four_monthly', 'semiannual'];

function periodicityFor(type, classification) {
  if (classification === 'non_critical') return null;
  if (type === 'pressure' && classification === 'critical') return { frequency: 'weekly', days: 7 };
  if (type === 'pressure' && classification === 'semicritical') return { frequency: 'monthly', days: 30 };
  if (type === 'air_quality' && classification === 'critical') return { frequency: 'four_monthly', days: 120 };
  if (type === 'air_quality' && classification === 'semicritical') return { frequency: 'semiannual', days: 180 };
  return null;
}

function validateOverride(value) {
  if (!value || !frequencies.includes(value.frequency)) throw new Error('invalid_frequency');
  if (!String(value.justification || '').trim()) throw new Error('justification_required');
}

function nextEvaluationDate(date, frequency) {
  const result = new Date(`${date}T00:00:00Z`);
  const months = { monthly: 1, four_monthly: 4, semiannual: 6 };
  if (months[frequency]) result.setUTCMonth(result.getUTCMonth() + months[frequency]);
  else result.setUTCDate(result.getUTCDate() + (frequency === 'fortnightly' ? 14 : 7));
  return result.toISOString().slice(0, 10);
}

function json(response, status, body, request) {
  const origin = request?.headers?.origin || '';
  const allowed = ['http://localhost:4173', 'http://127.0.0.1:4173', 'http://localhost:5173', 'http://127.0.0.1:5173', ...(process.env.WEB_BASE_URL ? [process.env.WEB_BASE_URL] : [])];
  response.writeHead(status, { 'content-type': 'application/json', ...(allowed.includes(origin) ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {}), 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' });
  response.end(JSON.stringify(body));
}

async function body(request) { let raw = ''; for await (const chunk of request) raw += chunk; return raw ? JSON.parse(raw) : {}; }
function nullable(value) { const text = String(value ?? '').trim(); return text || null; }
function isType(value) { return evaluationTypes.includes(value); }
function isClassification(value) { return roomClassifications.includes(value); }
function isValidRoom(item) { return Boolean(item.establishmentId && item.code && item.sector && isClassification(item.classification)); }
function scope(user, alias = 'r') {
  return { clause: ` AND ${alias}.company_id = $1`, params: [user.companyId] };
}

async function handleRoomEvaluations(request, response, user, url) {
  if (request.method === 'OPTIONS') return json(response, 204, {}, request);
  if (!user) return json(response, 401, { error: 'unauthorized' }, request);
  const roomMatch = url.pathname.match(/^\/room-evaluations\/rooms\/(\d+)$/);
  const taskMatch = url.pathname.match(/^\/room-evaluations\/tasks\/(\d+)\/(start|reschedule|complete)$/);

  if (request.method === 'GET' && url.pathname === '/room-evaluations/establishments') {
    if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
    const result = await pool.query('SELECT id, code, name FROM establishments WHERE company_id=$1 AND active=true ORDER BY code', [user.companyId]);
    return json(response, 200, { establishments: result.rows }, request);
  }

  if (request.method === 'GET' && url.pathname === '/room-evaluations/rooms') {
    const params = [user.companyId];
    const filters = ['r.company_id = $1', 'r.active = true'];
    if (url.searchParams.get('establishmentId')) { params.push(Number(url.searchParams.get('establishmentId'))); filters.push(`r.establishment_id = $${params.length}`); }
    const result = await pool.query(`SELECT r.*, e.code AS establishment_code, e.name AS establishment_name FROM room_evaluation_rooms r JOIN establishments e ON e.id = r.establishment_id WHERE ${filters.join(' AND ')} ORDER BY e.code, r.sector, r.name`, params);
    const rooms = result.rows.map((room) => ({
      ...room,
      pressure_periodicity: room.pressure_enabled ? periodicityFor('pressure', room.classification) : null,
      air_quality_periodicity: room.air_quality_enabled ? periodicityFor('air_quality', room.classification) : null,
    }));
    return json(response, 200, { rooms }, request);
  }

  if (request.method === 'POST' && url.pathname === '/room-evaluations/rooms') {
    if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
    const item = await body(request);
    if (!isValidRoom(item)) return json(response, 400, { error: 'room_fields_required' }, request);
    if (item.pressureFrequency || item.airQualityFrequency) validateOverride({ frequency: item.pressureFrequency || item.airQualityFrequency, justification: item.frequencyJustification });
    const sector = nullable(item.sector);
    const result = await pool.query(`INSERT INTO room_evaluation_rooms (company_id, establishment_id, unit_id, code, name, sector, classification, pressure_enabled, air_quality_enabled, pressure_frequency, air_quality_frequency, frequency_justification) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`, [user.companyId, Number(item.establishmentId), item.unitId ? Number(item.unitId) : null, nullable(item.code), nullable(item.name) || sector, sector, item.classification, Boolean(item.pressureEnabled), Boolean(item.airQualityEnabled), nullable(item.pressureFrequency), nullable(item.airQualityFrequency), nullable(item.frequencyJustification)]);
    return json(response, 201, { room: result.rows[0] }, request);
  }

  if (request.method === 'PUT' && roomMatch) {
    if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
    const item = await body(request);
    if (!isValidRoom(item)) return json(response, 400, { error: 'room_fields_required' }, request);
    if (item.pressureFrequency || item.airQualityFrequency) validateOverride({ frequency: item.pressureFrequency || item.airQualityFrequency, justification: item.frequencyJustification });
    const sector = nullable(item.sector);
    const result = await pool.query(`UPDATE room_evaluation_rooms SET establishment_id=$1, unit_id=$2, code=$3, name=$4, sector=$5, classification=$6, pressure_enabled=$7, air_quality_enabled=$8, pressure_frequency=$9, air_quality_frequency=$10, frequency_justification=$11, updated_at=now() WHERE id=$12 AND company_id=$13 RETURNING *`, [Number(item.establishmentId), item.unitId ? Number(item.unitId) : null, nullable(item.code), nullable(item.name) || sector, sector, item.classification, Boolean(item.pressureEnabled), Boolean(item.airQualityEnabled), nullable(item.pressureFrequency), nullable(item.airQualityFrequency), nullable(item.frequencyJustification), Number(roomMatch[1]), user.companyId]);
    return result.rows[0] ? json(response, 200, { room: result.rows[0] }, request) : json(response, 404, { error: 'room_not_found' }, request);
  }

  if (request.method === 'GET' && url.pathname === '/room-evaluations/tasks') {
    const params = [user.companyId];
    const filters = ['t.company_id = $1'];
    if (url.searchParams.get('type') && isType(url.searchParams.get('type'))) { params.push(url.searchParams.get('type')); filters.push(`t.evaluation_type = $${params.length}`); }
    if (url.searchParams.get('status')) { params.push(url.searchParams.get('status')); filters.push(`t.status = $${params.length}`); }
    if (url.searchParams.get('from')) { params.push(url.searchParams.get('from')); filters.push(`t.scheduled_for >= $${params.length}`); }
    if (url.searchParams.get('to')) { params.push(url.searchParams.get('to')); filters.push(`t.scheduled_for <= $${params.length}`); }
    const result = await pool.query(`SELECT t.*, r.code AS room_code, r.name AS room_name, r.sector, r.classification, c.planned_for, tm.name AS team_name FROM room_evaluation_tasks t JOIN room_evaluation_rooms r ON r.id=t.room_id JOIN room_evaluation_campaigns c ON c.id=t.campaign_id LEFT JOIN teams tm ON tm.id=t.team_id WHERE ${filters.join(' AND ')} ORDER BY t.scheduled_for, r.sector, r.name`, params);
    return json(response, 200, { tasks: result.rows }, request);
  }

  if (request.method === 'POST' && url.pathname === '/room-evaluations/campaigns') {
    if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
    const item = await body(request);
    if (!isType(item.evaluationType) || !item.plannedFor || !Array.isArray(item.roomIds) || !item.roomIds.length) return json(response, 400, { error: 'campaign_fields_required' }, request);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const campaign = (await client.query(`INSERT INTO room_evaluation_campaigns (company_id, evaluation_type, team_id, planned_for, notes, created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [user.companyId, item.evaluationType, item.teamId ? Number(item.teamId) : null, item.plannedFor, nullable(item.notes), user.userId])).rows[0];
      const rooms = (await client.query(`SELECT id FROM room_evaluation_rooms WHERE company_id=$1 AND active=true AND id=ANY($2::bigint[]) AND ${item.evaluationType === 'pressure' ? 'pressure_enabled' : 'air_quality_enabled'}`, [user.companyId, item.roomIds.map(Number)])).rows;
      for (const room of rooms) await client.query(`INSERT INTO room_evaluation_tasks (company_id,campaign_id,room_id,team_id,evaluation_type,scheduled_for,status) VALUES ($1,$2,$3,$4,$5,$6,'scheduled')`, [user.companyId, campaign.id, room.id, item.teamId ? Number(item.teamId) : null, item.evaluationType, item.plannedFor]);
      await client.query('COMMIT');
      return json(response, 201, { campaign, taskCount: rooms.length }, request);
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  }

  if (request.method === 'POST' && taskMatch) {
    const id = Number(taskMatch[1]);
    const action = taskMatch[2];
    const item = await body(request);
    if (action === 'reschedule' && !String(item.reason || '').trim()) return json(response, 400, { error: 'reschedule_reason_required' }, request);
    const values = action === 'start' ? ['in_progress', null, null] : action === 'reschedule' ? ['rescheduled', String(item.reason).trim(), item.scheduledFor || null] : ['completed', null, null];
    const result = await pool.query(`UPDATE room_evaluation_tasks SET status=$1, reschedule_reason=COALESCE($2,reschedule_reason), scheduled_for=COALESCE($3::date,scheduled_for), started_at=CASE WHEN $1='in_progress' THEN COALESCE(started_at,now()) ELSE started_at END, completed_at=CASE WHEN $1='completed' THEN now() ELSE completed_at END, result=CASE WHEN $1='completed' THEN $4::jsonb ELSE result END WHERE id=$5 AND company_id=$6 RETURNING *`, [values[0], values[1], values[2], JSON.stringify(item.result || {}), id, user.companyId]);
    return result.rows[0] ? json(response, 200, { task: result.rows[0] }, request) : json(response, 404, { error: 'task_not_found' }, request);
  }

  return false;
}

module.exports = { handleRoomEvaluations, evaluationTypes, roomClassifications, periodicityFor, isValidRoom, validateOverride, nextEvaluationDate };
