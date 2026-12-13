const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('./db');
const { hashPassword } = require('./security');
const { technicalAdmin, fullAdmin, sameEstablishment } = require('./access');

const roomClassifications = ['critical', 'semicritical', 'non_critical'];
const json = (response, status, value, request) => {
  const origin = request?.headers?.origin || '';
  const allowed = ['http://localhost:4173', 'http://127.0.0.1:4173', 'http://localhost:5173', 'http://127.0.0.1:5173', ...(process.env.WEB_BASE_URL ? [process.env.WEB_BASE_URL] : [])];
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...(allowed.includes(origin) ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {}), 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS' });
  response.end(JSON.stringify(value));
};
const nullable = (value) => String(value ?? '').trim() || null;
async function body(request) { let raw = ''; for await (const chunk of request) raw += chunk; return raw ? JSON.parse(raw) : {}; }
const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));

async function closeCampaignIfReady(client, campaignId) {
  const campaign = (await client.query('SELECT id, team_id, technician_id, status FROM room_evaluation_campaigns WHERE id=$1 FOR UPDATE', [campaignId])).rows[0];
  if (!campaign || campaign.status === 'completed' || campaign.status === 'cancelled') return;
  const counts = (await client.query(`SELECT
      (SELECT COUNT(*) FROM room_evaluation_tasks WHERE campaign_id=$1) AS task_count,
      (SELECT COUNT(*) FROM room_evaluation_tasks WHERE campaign_id=$1 AND status='completed') AS completed_tasks,
      (SELECT COUNT(*) FROM air_quality_lab_links WHERE room_campaign_id=$1) AS link_count,
      (SELECT COUNT(*) FROM air_quality_lab_links WHERE room_campaign_id=$1 AND status='report_received') AS received_links`, [campaignId])).rows[0];
  if (Number(counts.completed_tasks) > 0 && Number(counts.completed_tasks) < Number(counts.task_count)) {
    await client.query("UPDATE room_evaluation_campaigns SET status='in_progress' WHERE id=$1", [campaignId]);
    return;
  }
  if (Number(counts.task_count) && Number(counts.completed_tasks) === Number(counts.task_count)) {
    if (Number(counts.link_count) && Number(counts.received_links) === Number(counts.link_count)) {
      await client.query("UPDATE room_evaluation_campaigns SET status='completed' WHERE id=$1", [campaignId]);
      await client.query('UPDATE teams SET active=false WHERE id=$1', [campaign.team_id]);
      if (campaign.technician_id) await client.query('UPDATE technicians SET active=false, updated_at=now() WHERE id=$1', [campaign.technician_id]);
    } else {
      await client.query("UPDATE room_evaluation_campaigns SET status='awaiting_lab' WHERE id=$1", [campaignId]);
    }
  }
}

async function handleRoomEvaluations(request, response, user, url) {
  if (request.method === 'OPTIONS') return json(response, 204, {}, request);
  if (!user) return json(response, 401, { error: 'unauthorized' }, request);
  if (!technicalAdmin(user) || (!fullAdmin(user) && !user.establishmentId)) return json(response, 403, { error: 'forbidden' }, request);
  const scope = fullAdmin(user) ? null : user.establishmentId;
  try {
    const roomMatch = url.pathname.match(/^\/room-evaluations\/rooms\/(\d+)$/);
    const taskMatch = url.pathname.match(/^\/room-evaluations\/tasks\/(\d+)\/(start|reschedule)$/);
    const campaignMatch = url.pathname.match(/^\/room-evaluations\/campaigns\/(\d+)$/);
    const reportMatch = url.pathname.match(/^\/room-evaluations\/lab-reports\/(\d+)$/);

    if (request.method === 'GET' && url.pathname === '/room-evaluations/establishments') {
      if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
      const result = await pool.query("SELECT id, code, name FROM establishments WHERE company_id=$1 AND active=true AND ($2::bigint IS NULL OR id=$2) ORDER BY code", [user.companyId, scope]);
      return json(response, 200, { establishments: result.rows.map((row) => ({ ...row, displayCode: row.code === 'HE' ? 'AEHU' : row.code })) }, request);
    }

    if (request.method === 'GET' && url.pathname === '/room-evaluations/laboratory') {
      if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
      const result = await pool.query("SELECT COALESCE(NULLIF(lab_trade_name,''), NULLIF(lab_legal_name,'')) AS name FROM companies WHERE id=$1", [user.companyId]);
      return json(response, 200, { name: result.rows[0]?.name || null }, request);
    }

    if (request.method === 'GET' && url.pathname === '/room-evaluations/rooms') {
      const params = [user.companyId];
      const filters = ['r.company_id=$1'];
      if (scope) { params.push(scope); filters.push(`r.establishment_id=$${params.length}`); }
      if (url.searchParams.get('includeInactive') !== 'true') filters.push('r.active=true');
      if (url.searchParams.get('establishmentId')) { params.push(Number(url.searchParams.get('establishmentId'))); filters.push(`r.establishment_id=$${params.length}`); }
      const result = await pool.query(`SELECT r.*, e.code AS establishment_code, e.name AS establishment_name,
          EXISTS(SELECT 1 FROM room_evaluation_tasks t WHERE t.room_id=r.id) AS "hasHistory"
        FROM room_evaluation_rooms r JOIN establishments e ON e.id=r.establishment_id
        WHERE ${filters.join(' AND ')} ORDER BY e.code, r.sector, r.name`, params);
      return json(response, 200, { rooms: result.rows.map((room) => ({ ...room, establishment_code: room.establishment_code === 'HE' ? 'AEHU' : room.establishment_code })) }, request);
    }

    if (request.method === 'GET' && url.pathname === '/room-evaluations/tasks') {
      const params = [user.companyId];
      const filters = ['t.company_id=$1'];
      if (scope) { params.push(scope); filters.push(`c.establishment_id=$${params.length} AND r.establishment_id=$${params.length}`); }
      const type = url.searchParams.get('type');
      if (['pressure', 'air_quality'].includes(type)) { params.push(type); filters.push(`t.evaluation_type=$${params.length}`); }
      for (const [key, clause] of [['status', 't.status='], ['from', 't.scheduled_for>='], ['to', 't.scheduled_for<=']]) {
        const value = url.searchParams.get(key);
        if (value) { params.push(value); filters.push(`${clause}$${params.length}${key === 'from' || key === 'to' ? '::date' : ''}`); }
      }
      const result = await pool.query(`SELECT t.*,r.code AS room_code,r.name AS room_name,r.sector,r.classification,c.planned_for,c.status AS campaign_status,tm.name AS team_name
        FROM room_evaluation_tasks t JOIN room_evaluation_rooms r ON r.id=t.room_id JOIN room_evaluation_campaigns c ON c.id=t.campaign_id
        LEFT JOIN teams tm ON tm.id=t.team_id WHERE ${filters.join(' AND ')} ORDER BY t.scheduled_for,r.sector,r.name`, params);
      return json(response, 200, { tasks: result.rows }, request);
    }

    if (request.method === 'POST' && url.pathname === '/room-evaluations/rooms') {
      if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
      const item = await body(request);
      if (!item.establishmentId || !nullable(item.code) || !nullable(item.name || item.sector) || !roomClassifications.includes(item.classification)) return json(response, 400, { error: 'room_fields_required' }, request);
      if (!sameEstablishment(user, item.establishmentId)) return json(response, 404, { error: 'establishment_not_found' }, request);
      const qrCode = nullable(item.qrCode);
      if (qrCode?.length > 256) return json(response, 400, { error: 'room_qr_code_invalid' }, request);
      const establishment = await pool.query('SELECT id FROM establishments WHERE id=$1 AND company_id=$2 AND active=true', [Number(item.establishmentId), user.companyId]);
      if (!establishment.rows[0]) return json(response, 400, { error: 'establishment_not_found' }, request);
      const result = await pool.query(`INSERT INTO room_evaluation_rooms (company_id,establishment_id,code,name,sector,classification,pressure_enabled,air_quality_enabled,air_quality_frequency,frequency_justification,qr_code)
        VALUES ($1,$2,$3,$4,$5,$6,false,true,$7,$8,$9) RETURNING *`, [user.companyId, Number(item.establishmentId), nullable(item.code), nullable(item.name || item.sector), nullable(item.sector || item.name), item.classification, nullable(item.airQualityFrequency), nullable(item.frequencyJustification), qrCode]);
      return json(response, 201, { room: result.rows[0] }, request);
    }

    if (request.method === 'PUT' && roomMatch) {
      if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
      const item = await body(request);
      if (!item.establishmentId || !nullable(item.code) || !nullable(item.name || item.sector) || !roomClassifications.includes(item.classification)) return json(response, 400, { error: 'room_fields_required' }, request);
      if (!sameEstablishment(user, item.establishmentId)) return json(response, 404, { error: 'establishment_not_found' }, request);
      const qrCode = nullable(item.qrCode);
      if (qrCode?.length > 256) return json(response, 400, { error: 'room_qr_code_invalid' }, request);
      const result = await pool.query(`UPDATE room_evaluation_rooms SET establishment_id=$1,code=$2,name=$3,sector=$4,classification=$5,air_quality_frequency=$6,frequency_justification=$7,qr_code=$8,updated_at=now()
        WHERE id=$9 AND company_id=$10 AND ($11::bigint IS NULL OR establishment_id=$11)
          AND EXISTS (SELECT 1 FROM establishments e WHERE e.id=$1 AND e.company_id=$10 AND e.active=true) RETURNING *`, [Number(item.establishmentId), nullable(item.code), nullable(item.name || item.sector), nullable(item.sector || item.name), item.classification, nullable(item.airQualityFrequency), nullable(item.frequencyJustification), qrCode, Number(roomMatch[1]), user.companyId, scope]);
      return result.rows[0] ? json(response, 200, { room: result.rows[0] }, request) : json(response, 404, { error: 'room_not_found' }, request);
    }

    if (request.method === 'PATCH' && roomMatch) {
      if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
      const result = await pool.query('UPDATE room_evaluation_rooms SET active=$1,updated_at=now() WHERE id=$2 AND company_id=$3 AND ($4::bigint IS NULL OR establishment_id=$4) RETURNING id,active', [Boolean((await body(request)).active), Number(roomMatch[1]), user.companyId, scope]);
      return result.rows[0] ? json(response, 200, { room: result.rows[0] }, request) : json(response, 404, { error: 'room_not_found' }, request);
    }

    if (request.method === 'DELETE' && roomMatch) {
      if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const room = await client.query('SELECT id FROM room_evaluation_rooms WHERE id=$1 AND company_id=$2 AND ($3::bigint IS NULL OR establishment_id=$3) FOR UPDATE', [Number(roomMatch[1]), user.companyId, scope]);
        if (!room.rows[0]) { await client.query('ROLLBACK'); return json(response, 404, { error: 'room_not_found' }, request); }
        const deleted = await client.query(`DELETE FROM room_evaluation_rooms r
          WHERE r.id=$1 AND r.company_id=$2
            AND NOT EXISTS (SELECT 1 FROM room_evaluation_tasks t WHERE t.room_id=r.id)
          RETURNING r.id`, [Number(roomMatch[1]), user.companyId]);
        if (!deleted.rows[0]) { await client.query('ROLLBACK'); return json(response, 409, { error: 'room_has_history' }, request); }
        await client.query('COMMIT');
        return json(response, 200, { deleted: true }, request);
      } catch (error) {
        await client.query('ROLLBACK');
        if (error.code === '23503') return json(response, 409, { error: 'room_has_history' }, request);
        throw error;
      } finally { client.release(); }
    }

    if (request.method === 'GET' && url.pathname === '/room-evaluations/campaigns') {
      if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
      const result = await pool.query(`SELECT c.id,c.establishment_id,c.planned_for,c.status,c.notes,c.technician_name,c.technician_login,c.laboratory_name,c.created_at,
          tm.name AS team_name,tm.active AS team_active,
          e.code AS establishment_code,e.name AS establishment_name,
          COUNT(DISTINCT t.id)::int AS task_count,
          COUNT(DISTINCT t.id) FILTER (WHERE t.status='completed')::int AS completed_tasks,
          COUNT(DISTINCT l.id)::int AS sample_count,
          COUNT(DISTINCT l.id) FILTER (WHERE l.status='report_received')::int AS received_reports,
          json_agg(DISTINCT jsonb_build_object('id',r.id,'name',r.name,'code',r.code,'taskStatus',t.status,'taskId',t.id)) FILTER (WHERE r.id IS NOT NULL) AS rooms,
          json_agg(DISTINCT jsonb_build_object('id',l.id,'status',l.status,'sampleId',l.sample_id,'reportName',l.report_original_name,
            'roomName',(SELECT rr.name FROM room_evaluation_tasks lt JOIN room_evaluation_rooms rr ON rr.id=lt.room_id WHERE lt.id=l.source_id AND l.source_type='room_evaluation'))) FILTER (WHERE l.id IS NOT NULL) AS reports
        FROM room_evaluation_campaigns c JOIN establishments e ON e.id=c.establishment_id LEFT JOIN teams tm ON tm.id=c.team_id
        LEFT JOIN room_evaluation_tasks t ON t.campaign_id=c.id
        LEFT JOIN room_evaluation_rooms r ON r.id=t.room_id AND ($2::bigint IS NULL OR r.establishment_id=$2)
        LEFT JOIN air_quality_lab_links l ON l.room_campaign_id=c.id
        WHERE c.company_id=$1 AND c.evaluation_type='air_quality' AND ($2::bigint IS NULL OR c.establishment_id=$2)
        GROUP BY c.id,e.code,e.name,tm.name,tm.active ORDER BY c.created_at DESC`, [user.companyId, scope]);
      return json(response, 200, { campaigns: result.rows.map((row) => ({ ...row, establishment_code: row.establishment_code === 'HE' ? 'AEHU' : row.establishment_code })) }, request);
    }

    if (request.method === 'DELETE' && campaignMatch) {
      if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const campaign = (await client.query(`SELECT c.id,c.team_id,c.technician_id,
            EXISTS(SELECT 1 FROM room_evaluation_tasks t WHERE t.campaign_id=c.id AND t.status='completed') AS has_completed,
            EXISTS(SELECT 1 FROM air_quality_lab_links l WHERE l.room_campaign_id=c.id AND l.status='report_received') AS has_reports
          FROM room_evaluation_campaigns c WHERE c.id=$1 AND c.company_id=$2 AND ($3::bigint IS NULL OR c.establishment_id=$3) FOR UPDATE`, [Number(campaignMatch[1]), user.companyId, scope])).rows[0];
        if (!campaign) { await client.query('ROLLBACK'); return json(response, 404, { error: 'campaign_not_found' }, request); }
        if (campaign.has_completed || campaign.has_reports) { await client.query('ROLLBACK'); return json(response, 409, { error: 'campaign_has_results' }, request); }
        await client.query('DELETE FROM air_quality_lab_links WHERE room_campaign_id=$1', [campaign.id]);
        await client.query('DELETE FROM room_evaluation_tasks WHERE campaign_id=$1', [campaign.id]);
        await client.query('DELETE FROM room_evaluation_campaigns WHERE id=$1 AND company_id=$2', [campaign.id, user.companyId]);
        await client.query("UPDATE teams SET active=false WHERE id=$1 AND company_id=$2 AND role='qai_temporary'", [campaign.team_id, user.companyId]);
        if (campaign.technician_id) {
          await client.query('DELETE FROM team_compositions WHERE team_id=$1 AND technician_id=$2', [campaign.team_id, campaign.technician_id]);
          await client.query('UPDATE technicians SET active=false,updated_at=now() WHERE id=$1 AND company_id=$2', [campaign.technician_id, user.companyId]);
        }
        await client.query('COMMIT');
        return json(response, 200, { deleted: true }, request);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally { client.release(); }
    }

    if (request.method === 'POST' && url.pathname === '/room-evaluations/campaigns') {
      if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
      const item = await body(request);
      const roomIds = [...new Set((Array.isArray(item.roomIds) ? item.roomIds : []).map(Number).filter(Number.isInteger))];
      const technicianName = nullable(item.technicianName);
      const password = String(item.password || '');
      if (!validDate(item.plannedFor) || !roomIds.length || !technicianName || password.length < 8) return json(response, 400, { error: 'campaign_fields_required' }, request);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock($1::bigint)', [user.companyId]);
        const active = await client.query("SELECT id FROM room_evaluation_campaigns WHERE company_id=$1 AND team_id IN (SELECT id FROM teams WHERE company_id=$1 AND role='qai_temporary') AND status IN ('planned','sent','in_progress','awaiting_lab') FOR UPDATE", [user.companyId]);
        if (active.rows.length) { await client.query('ROLLBACK'); return json(response, 409, { error: 'active_campaign_exists' }, request); }
        const rooms = (await client.query('SELECT id,establishment_id FROM room_evaluation_rooms WHERE company_id=$1 AND active=true AND air_quality_enabled=true AND id=ANY($2::bigint[]) AND ($3::bigint IS NULL OR establishment_id=$3) FOR UPDATE', [user.companyId, roomIds, scope])).rows;
        if (rooms.length !== roomIds.length) { await client.query('ROLLBACK'); return json(response, 400, { error: 'invalid_campaign_rooms' }, request); }
        const establishmentId = rooms[0].establishment_id;
        if (rooms.some((room) => room.establishment_id !== establishmentId)) { await client.query('ROLLBACK'); return json(response, 400, { error: 'campaign_single_establishment_only' }, request); }
        const profile = (await client.query("SELECT COALESCE(NULLIF(lab_trade_name,''),NULLIF(lab_legal_name,'')) AS laboratory_name FROM companies WHERE id=$1", [user.companyId])).rows[0];
        if (!profile?.laboratory_name) { await client.query('ROLLBACK'); return json(response, 400, { error: 'laboratory_not_configured' }, request); }

        let team = (await client.query("SELECT id FROM teams WHERE company_id=$1 AND role='qai_temporary' FOR UPDATE", [user.companyId])).rows[0];
        if (!team) {
          team = (await client.query("INSERT INTO teams (company_id,establishment_id,name,capacity_minutes,active,sort,role,nr_required,is_fixed) VALUES ($1,$2,'Equipe 5',480,true,5,'qai_temporary',false,true) RETURNING id", [user.companyId, establishmentId])).rows[0];
        } else {
          await client.query("UPDATE teams SET establishment_id=$2,name='Equipe 5',active=true,nr_required=false WHERE id=$1", [team.id, establishmentId]);
        }
        const campaignResult = await client.query(`INSERT INTO room_evaluation_campaigns (company_id,evaluation_type,team_id,establishment_id,planned_for,status,notes,created_by,laboratory_name)
          VALUES ($1,'air_quality',$2,$3,$4,'planned',$5,$6,$7) RETURNING id,planned_for,status,team_id`, [user.companyId, team.id, establishmentId, item.plannedFor, nullable(item.notes), user.userId, profile.laboratory_name]);
        const campaign = campaignResult.rows[0];
        const login = `qai5_${campaign.id}_${require('node:crypto').randomBytes(3).toString('hex')}`;
        const tech = (await client.query('INSERT INTO technicians (company_id,full_name,login,password_hash,active) VALUES ($1,$2,$3,$4,true) RETURNING id,full_name,login', [user.companyId, technicianName, login, hashPassword(password)])).rows[0];
        await client.query('DELETE FROM team_compositions WHERE team_id=$1', [team.id]);
        await client.query('INSERT INTO team_compositions (team_id,technician_id,assistant_id) VALUES ($1,$2,NULL)', [team.id, tech.id]);
        await client.query('UPDATE room_evaluation_campaigns SET technician_id=$2,technician_name=$3,technician_login=$4 WHERE id=$1', [campaign.id, tech.id, tech.full_name, tech.login]);
        for (const room of rooms) await client.query(`INSERT INTO room_evaluation_tasks (company_id,campaign_id,room_id,team_id,evaluation_type,scheduled_for,status) VALUES ($1,$2,$3,$4,'air_quality',$5,'scheduled')`, [user.companyId, campaign.id, room.id, team.id, item.plannedFor]);
        await client.query('COMMIT');
        return json(response, 201, { campaign, technician: { name: tech.full_name, login: tech.login, password }, laboratoryName: profile.laboratory_name, taskCount: rooms.length }, request);
      } catch (error) {
        await client.query('ROLLBACK');
        if (error.code === '23505') return json(response, 409, { error: 'campaign_or_login_conflict' }, request);
        throw error;
      } finally { client.release(); }
    }

    if (request.method === 'POST' && taskMatch) {
      if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
      const item = await body(request);
      if (taskMatch[2] === 'reschedule' && (!validDate(item.scheduledFor) || !nullable(item.reason))) return json(response, 400, { error: 'reschedule_fields_required' }, request);
      const action = taskMatch[2];
      const taskScope = (parameter) => `AND (${parameter}::bigint IS NULL OR EXISTS (SELECT 1 FROM room_evaluation_campaigns c JOIN room_evaluation_rooms r ON r.id=room_evaluation_tasks.room_id WHERE c.id=room_evaluation_tasks.campaign_id AND c.establishment_id=${parameter} AND r.establishment_id=${parameter}))`;
      const result = action === 'start'
        ? await pool.query(`UPDATE room_evaluation_tasks SET status='in_progress',started_at=COALESCE(started_at,now()) WHERE id=$1 AND company_id=$2 ${taskScope('$3')} RETURNING *`, [Number(taskMatch[1]), user.companyId, scope])
        : await pool.query(`UPDATE room_evaluation_tasks SET status='scheduled',reschedule_reason=$1,scheduled_for=$2 WHERE id=$3 AND company_id=$4 ${taskScope('$5')} RETURNING *`, [nullable(item.reason), item.scheduledFor, Number(taskMatch[1]), user.companyId, scope]);
      return result.rows[0] ? json(response, 200, { task: result.rows[0] }, request) : json(response, 404, { error: 'task_not_found' }, request);
    }

    if (request.method === 'GET' && reportMatch) {
      if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
      const file = (await pool.query('SELECT l.report_path,l.report_original_name FROM air_quality_lab_links l LEFT JOIN room_evaluation_campaigns c ON c.id=l.room_campaign_id WHERE l.id=$1 AND l.company_id=$2 AND l.report_path IS NOT NULL AND ($3::bigint IS NULL OR c.establishment_id=$3)', [Number(reportMatch[1]), user.companyId, scope])).rows[0];
      if (!file || !fs.existsSync(file.report_path)) return json(response, 404, { error: 'lab_report_not_found' }, request);
      const origin = request?.headers?.origin || '';
      const allowed = ['http://localhost:4173', 'http://127.0.0.1:4173', 'http://localhost:5173', 'http://127.0.0.1:5173', ...(process.env.WEB_BASE_URL ? [process.env.WEB_BASE_URL] : [])];
      response.writeHead(200, { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${String(file.report_original_name || 'laudo.pdf').replace(/["\r\n]/g, '_')}"`, 'x-content-type-options': 'nosniff', ...(allowed.includes(origin) ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {}) });
      return fs.createReadStream(file.report_path).pipe(response);
    }

    return false;
  } catch (error) {
    if (error.code === '23505' && error.constraint === 'room_evaluation_rooms_qr_company_unique') return json(response, 409, { error: 'room_qr_code_duplicate' }, request);
    console.error('ROOM_EVALUATIONS_ERROR', error);
    return json(response, 500, { error: 'room_evaluation_operation_failed' }, request);
  }
}

module.exports = { handleRoomEvaluations, closeCampaignIfReady };
