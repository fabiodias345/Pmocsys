const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const Busboy = require('busboy');
const { pool } = require('./db');
const { webAdmin } = require('./access');
const { sendRobotEvidenceEmail } = require('./gmail-email');

const ROBOT_EVIDENCE_STATUS = Object.freeze({
  WAITING: 'AGUARDANDO ARQUIVOS',
  RECEIVED: 'ARQUIVOS RECEBIDOS',
});
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const MAX_SESSION_BYTES = 500 * 1024 * 1024;
const MAX_TOTAL_BYTES = Number(process.env.PMOC_EVIDENCE_MAX_BYTES || 100 * 1024 * 1024 * 1024);
const MAX_VIDEO_SECONDS = 45;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function createSessionCode() {
  return Array.from({ length: 8 }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join('');
}

function validateUploadFile(file) {
  if (!file || !file.size) return { ok: false, code: 'empty_file' };
  if (file.size > MAX_FILE_BYTES) return { ok: false, code: 'file_too_large' };
  if (!['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'].includes(String(file.type || '').toLowerCase())) return { ok: false, code: 'unsupported_file_type' };
  if (String(file.type || '').startsWith('video/') && Number(file.durationSeconds) > MAX_VIDEO_SECONDS) {
    return { ok: false, code: 'video_too_long' };
  }
  return { ok: true };
}

function requiredEvidenceReason({ checklistAnswers, photos, signature, requireSignature = true }) {
  if (!Array.isArray(checklistAnswers) || !checklistAnswers.length) return 'checklist_required';
  if (!Array.isArray(photos) || !photos.length) return 'photos_required';
  if (requireSignature && !signature) return 'signature_required';
  return null;
}

function robotWasUsed(checklistAnswers) {
  return (checklistAnswers || []).some((answer) => {
    const label = String(answer?.label || '').toLowerCase();
    if (label.includes('sem utiliza') && label.includes('rob')) return answer?.value === false;
    return answer?.value === true && label.includes('limpeza') && label.includes('rob');
  });
}

function robotEvidenceValidationReason({ serviceType, checklistAnswers, sessionCode, session }) {
  if (serviceType !== 'duct' || !robotWasUsed(checklistAnswers)) return null;
  if (!sessionCode || !session) return 'robot_evidence_session_required';
  if (session.status !== ROBOT_EVIDENCE_STATUS.RECEIVED || Number(session.fileCount) < 1) {
    return 'robot_evidence_files_required';
  }
  return null;
}

function uploadPageUrl(code) {
  const configured = process.env.PMOC_WEB_PUBLIC_URL || process.env.WEB_BASE_URL || 'http://localhost:4173';
  return `${configured.replace(/\/$/, '')}/evidencias-robo.html?code=${encodeURIComponent(code)}`;
}

function storageRoot() {
  return path.resolve(process.env.PMOC_EVIDENCE_DIR || path.join(process.cwd(), 'var', 'robot-evidence'));
}

function json(response, status, body, request) {
  const origin = request?.headers?.origin || '';
  const allowed = ['http://localhost:4173', 'http://127.0.0.1:4173', 'http://localhost:5173', 'http://127.0.0.1:5173', ...(process.env.WEB_BASE_URL ? [process.env.WEB_BASE_URL] : [])];
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...(allowed.includes(origin) ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {}), 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS' });
  response.end(JSON.stringify(body));
}

async function createSession(request, response, user, body) {
  const orderId = Number(body.orderId);
  if (!Number.isInteger(orderId) || !Number.isInteger(Number(body.equipmentId))) return json(response, 400, { error: 'invalid_robot_evidence_context' }, request);
  const order = (await pool.query(`SELECT id, equipment_id, service_type, team_id FROM agenda_services WHERE id=$1 AND team_id=$2 AND service_type='duct' AND status IN ('released','planned','scheduled','in_progress','partially_completed') UNION ALL SELECT id, equipment_id, service_type, team_id FROM service_orders WHERE id=$1 AND team_id=$2 AND service_type='duct' AND status IN ('planned','scheduled','in_progress','partially_completed') LIMIT 1`, [orderId, user.teamId])).rows[0];
  if (!order || Number(order.equipment_id) !== Number(body.equipmentId)) return json(response, 404, { error: 'order_not_found_or_not_yours' }, request);
  const executionId = String(body.clientExecutionId || '').trim() || null;
  if (executionId && !/^[A-Za-z0-9_-]{1,160}$/.test(executionId)) return json(response, 400, { error: 'invalid_client_execution_id' }, request);
  const existingCode = String(body.sessionCode || '').trim().toUpperCase();
  if (existingCode && !/^[A-Z2-9]{8}$/.test(existingCode)) return json(response, 400, { error: 'invalid_robot_evidence_code' }, request);
  const session = existingCode
    ? (await pool.query(`SELECT id, session_code AS code, status, source_id, equipment_id, team_id, technician_id
        FROM robot_evidence_sessions WHERE session_code=$1 AND company_id=$2`, [existingCode, user.companyId])).rows[0]
    : (await pool.query(`INSERT INTO robot_evidence_sessions
        (company_id, source_id, source_type, equipment_id, technician_id, team_id, duct_section, robot_id, session_code, status, client_execution_id)
        VALUES ($1,$2,'app_order',$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT (company_id, client_execution_id) WHERE client_execution_id IS NOT NULL
        DO UPDATE SET client_execution_id=EXCLUDED.client_execution_id
        RETURNING id, session_code AS code, status, source_id, equipment_id, team_id, technician_id`,
        [user.companyId, order.id, order.equipment_id, user.technicianId, user.teamId, String(body.ductSection || '').trim() || null, String(body.robotId || '').trim() || null, createSessionCode(), ROBOT_EVIDENCE_STATUS.WAITING, executionId])).rows[0];
  if (!session || Number(session.source_id) !== orderId || Number(session.equipment_id) !== Number(body.equipmentId) || Number(session.team_id) !== Number(user.teamId) || Number(session.technician_id) !== Number(user.technicianId)) return json(response, 404, { error: 'robot_evidence_session_not_found' }, request);
  const emailStatus = await deliverSessionEmail(session, user.companyId, orderId);
  return json(response, 201, { code: session.code, status: session.status, uploadUrl: uploadPageUrl(session.code), emailStatus }, request);
}

async function deliverSessionEmail(session, companyId, orderId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = (await client.query('SELECT email_sent_at FROM robot_evidence_sessions WHERE id=$1 FOR UPDATE', [session.id])).rows[0];
    let sent = Boolean(current.email_sent_at);
    if (!sent) {
      try {
        await sendRobotEvidenceEmail(companyId, { orderId, code: session.code, uploadUrl: uploadPageUrl(session.code) });
        await client.query('UPDATE robot_evidence_sessions SET email_sent_at=now(), email_last_error=NULL WHERE id=$1', [session.id]);
        sent = true;
      } catch (error) {
        const reason = error.message === 'gmail_not_connected' ? 'gmail_not_connected' : 'gmail_delivery_failed';
        await client.query('UPDATE robot_evidence_sessions SET email_last_error=$2 WHERE id=$1', [session.id, reason]);
      }
    }
    await client.query('COMMIT');
    return sent ? 'sent' : 'pending';
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function findSession(code) {
  return (await pool.query('SELECT * FROM robot_evidence_sessions WHERE session_code=$1', [String(code || '').toUpperCase()])).rows[0];
}

function safeName(name) {
  return path.basename(String(name || 'arquivo')).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'arquivo';
}

async function uploadFiles(request, response, code) {
  const session = await findSession(code);
  if (!session) return json(response, 404, { error: 'robot_evidence_session_not_found' }, request);
  if (request.method === 'OPTIONS') return json(response, 204, {}, request);
  const stored = Number((await pool.query('SELECT COALESCE(SUM(size_bytes),0)::bigint AS total FROM robot_evidence_files WHERE session_id=$1', [session.id])).rows[0].total);
  if (stored >= MAX_SESSION_BYTES) { request.resume(); return json(response, 413, { error: 'session_storage_limit_reached' }, request); }
  const totalStored = Number((await pool.query('SELECT COALESCE(SUM(f.size_bytes),0)::bigint AS total FROM robot_evidence_files f')).rows[0].total);
  if (totalStored >= MAX_TOTAL_BYTES) { request.resume(); return json(response, 507, { error: 'evidence_storage_limit_reached' }, request); }
  const uploadLimit = Math.min(MAX_UPLOAD_BYTES, MAX_SESSION_BYTES - stored, MAX_TOTAL_BYTES - totalStored);
  const contentType = String(request.headers['content-type'] || '');
  if (!contentType.startsWith('multipart/form-data')) return json(response, 415, { error: 'multipart_required' }, request);
  try {
    await fsp.mkdir(path.join(storageRoot(), session.session_code), { recursive: true });
  } catch (error) {
    return json(response, 500, { error: 'robot_evidence_storage_unavailable' }, request);
  }
  const files = [];
  const rejected = [];
  let uploadedBytes = 0;
  const busboy = Busboy({ headers: request.headers, limits: { files: 100, fileSize: MAX_FILE_BYTES } });
  busboy.on('file', (field, stream, info) => {
    const storedName = `${crypto.randomUUID()}-${safeName(info.filename)}`;
    const target = path.join(storageRoot(), session.session_code, storedName);
    const hash = crypto.createHash('sha256');
    let size = 0;
    const output = fs.createWriteStream(target);
    stream.on('data', (chunk) => { size += chunk.length; uploadedBytes += chunk.length; hash.update(chunk); if (uploadedBytes > uploadLimit) { stream.destroy(); rejected.push({ name: info.filename, code: 'upload_too_large' }); } });
    stream.on('limit', () => rejected.push({ name: info.filename, code: 'file_too_large' }));
    stream.pipe(output);
    stream.on('end', () => files.push({ field, name: info.filename, storedName, mimeType: info.mimeType, size, hash: hash.digest('hex'), target }));
  });
  busboy.on('finish', async () => {
    try {
      for (const file of files) {
        const validation = validateUploadFile({ name: file.name, type: file.mimeType, size: file.size });
        if (!validation.ok) { rejected.push({ name: file.name, code: validation.code }); await fsp.rm(file.target, { force: true }); continue; }
        await pool.query('INSERT INTO robot_evidence_files (session_id, original_name, storage_name, mime_type, size_bytes, sha256, created_at) VALUES ($1,$2,$3,$4,$5,$6,now())', [session.id, file.name, file.storedName, file.mimeType, file.size, file.hash]);
      }
      const count = Number((await pool.query('SELECT COUNT(*)::int AS count FROM robot_evidence_files WHERE session_id=$1', [session.id])).rows[0].count);
      if (count) await pool.query('UPDATE robot_evidence_sessions SET status=$2, received_at=now() WHERE id=$1', [session.id, ROBOT_EVIDENCE_STATUS.RECEIVED]);
      if (count) await require('./robot-completion').completeRobotExecution(session);
      return json(response, 200, { status: count ? ROBOT_EVIDENCE_STATUS.RECEIVED : ROBOT_EVIDENCE_STATUS.WAITING, received: count, rejected }, request);
    } catch (error) { return json(response, 500, { error: 'robot_evidence_upload_failed' }, request); }
  });
  request.pipe(busboy);
}

async function getSession(request, response, code, user) {
  const session = await findSession(code);
  if (!session) return json(response, 404, { error: 'robot_evidence_session_not_found' }, request);
  if (!user) return json(response, 200, { code: session.session_code, status: session.status }, request);
  if (String(session.company_id) !== String(user.companyId) || String(session.team_id) !== String(user.teamId) || String(session.technician_id) !== String(user.technicianId)) {
    return json(response, 404, { error: 'robot_evidence_session_not_found' }, request);
  }
  const files = (await pool.query('SELECT id, original_name AS name, mime_type AS "mimeType", size_bytes AS size, sha256, created_at AS "createdAt" FROM robot_evidence_files WHERE session_id=$1 ORDER BY id', [session.id])).rows;
  return json(response, 200, { code: session.session_code, status: session.status, uploadUrl: uploadPageUrl(session.session_code), emailStatus: session.email_sent_at ? 'sent' : 'pending', files, count: files.length }, request);
}

async function serveFile(request, response, code, fileId, user) {
  if (request.method === 'OPTIONS') return json(response, 204, {}, request);
  if (!webAdmin(user)) return json(response, 401, { error: 'unauthorized' }, request);
  if (request.method !== 'GET') return json(response, 405, { error: 'method_not_allowed' }, request);
  const file = (await pool.query(`SELECT f.storage_name AS "storageName", f.original_name AS "originalName", f.mime_type AS "mimeType"
    FROM robot_evidence_files f JOIN robot_evidence_sessions s ON s.id=f.session_id
    JOIN equipment eq ON eq.id=s.equipment_id JOIN units u ON u.id=eq.unit_id
    WHERE s.session_code=$1 AND f.id=$2 AND s.company_id=$3
      AND ($4::bigint IS NULL OR COALESCE(eq.establishment_id,u.establishment_id)=$4)`,
    [String(code || '').toUpperCase(), Number(fileId), user.companyId, user.establishmentId || null])).rows[0];
  if (!file) return json(response, 404, { error: 'robot_evidence_file_not_found' }, request);
  const target = path.join(storageRoot(), String(code).toUpperCase(), file.storageName);
  if (!fs.existsSync(target)) return json(response, 404, { error: 'robot_evidence_file_not_found' }, request);
  const origins = ['http://localhost:4173', 'http://127.0.0.1:4173', process.env.WEB_BASE_URL].filter(Boolean);
  if (origins.includes(request.headers.origin)) {
    response.setHeader('access-control-allow-origin', request.headers.origin);
    response.setHeader('access-control-expose-headers', 'content-disposition');
    response.setHeader('vary', 'Origin');
  }
  response.writeHead(200, { 'content-type': ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'].includes(file.mimeType) ? file.mimeType : 'application/octet-stream', 'content-disposition': `attachment; filename="${safeName(file.originalName)}"`, 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=300' });
  return fs.createReadStream(target).pipe(response);
}

module.exports = { robotWasUsed, ROBOT_EVIDENCE_STATUS, MAX_FILE_BYTES, MAX_VIDEO_SECONDS, createSessionCode, uploadPageUrl, validateUploadFile, requiredEvidenceReason, robotEvidenceValidationReason, createSession, uploadFiles, getSession, serveFile };
