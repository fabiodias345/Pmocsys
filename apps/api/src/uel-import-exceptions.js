const { pool } = require('./db');
const { technicalAdmin } = require('./access');
const { sendUelCancellationEmail } = require('./gmail-email');

function json(response, status, body, request) {
  const origin = ['http://localhost:4173', 'http://127.0.0.1:4173'].includes(request?.headers?.origin) ? request.headers.origin : 'http://localhost:4173';
  response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS' });
  response.end(JSON.stringify(body));
}

async function readBody(request) { let raw = ''; for await (const chunk of request) raw += chunk; return raw ? JSON.parse(raw) : {}; }
const text = (value, max = 3000) => String(value ?? '').trim().slice(0, max) || null;
const emailIsValid = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || ''));

async function saveException(request, response, user) {
  const body = await readBody(request);
  const requestNumber = text(body.requestNumber, 16)?.replace(/\D/g, '') || null;
  const requestYear = /^\d{4}$/.test(String(body.year || '')) ? String(body.year) : null;
  const reason = text(body.reason, 1000);
  if (!reason) return json(response, 400, { error: 'exception_reason_required' }, request);
  const values = [user.companyId, requestNumber, requestYear, text(body.serviceCode, 16), text(body.serviceTypeName, 180), text(body.requesterName, 180), text(body.requesterContact, 80), text(body.requesterEmail, 254), text(body.executionLocation, 240), text(body.serviceDescription, 3000), reason];
  const result = await pool.query(`INSERT INTO uel_import_exceptions (company_id, request_number, request_year, service_code, service_type_name, requester_name, requester_contact, requester_email, execution_location, service_description, reason)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    ON CONFLICT (company_id, request_number, request_year) WHERE request_number IS NOT NULL AND request_year IS NOT NULL
    DO UPDATE SET service_code=EXCLUDED.service_code, service_type_name=EXCLUDED.service_type_name, requester_name=EXCLUDED.requester_name, requester_contact=EXCLUDED.requester_contact, requester_email=EXCLUDED.requester_email, execution_location=EXCLUDED.execution_location, service_description=EXCLUDED.service_description, reason=EXCLUDED.reason, updated_at=now()
    RETURNING id, request_number AS "requestNumber", request_year AS year, service_code AS "serviceCode", service_type_name AS "serviceTypeName", requester_name AS "requesterName", requester_contact AS "requesterContact", requester_email AS "requesterEmail", execution_location AS "executionLocation", service_description AS "serviceDescription", reason, status, email_status AS "emailStatus", email_error AS "emailError"`, values);
  return json(response, 200, { exception: result.rows[0] }, request);
}

async function markCancelled(request, response, user, exceptionId) {
  const reserved = await pool.query(`UPDATE uel_import_exceptions SET status='cancelled', cancellation_marked_at=now(), email_status=CASE WHEN requester_email ~* '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' THEN 'sending' ELSE 'no_recipient' END, email_error=NULL, updated_at=now()
    WHERE id=$1 AND company_id=$2 AND status='pending' AND email_status='not_sent'
    RETURNING id, request_number AS "requestNumber", request_year AS year, requester_name AS "requesterName", requester_email AS "requesterEmail"`, [exceptionId, user.companyId]);
  const item = reserved.rows[0];
  if (!item) {
    const existing = (await pool.query(`SELECT id, status, email_status AS "emailStatus", email_error AS "emailError" FROM uel_import_exceptions WHERE id=$1 AND company_id=$2`, [exceptionId, user.companyId])).rows[0];
    return existing ? json(response, 200, { exception: existing, alreadyHandled: true }, request) : json(response, 404, { error: 'uel_exception_not_found' }, request);
  }
  if (!emailIsValid(item.requesterEmail)) {
    const exception = (await pool.query(`SELECT id, status, email_status AS "emailStatus", email_error AS "emailError" FROM uel_import_exceptions WHERE id=$1`, [item.id])).rows[0];
    return json(response, 200, { exception, message: 'requester_email_unavailable' }, request);
  }
  try {
    await sendUelCancellationEmail(user.companyId, item);
    const result = await pool.query(`UPDATE uel_import_exceptions SET email_status='sent', email_sent_at=now(), updated_at=now() WHERE id=$1 AND company_id=$2 RETURNING id, status, email_status AS "emailStatus", email_sent_at AS "emailSentAt"`, [item.id, user.companyId]);
    return json(response, 200, { exception: result.rows[0] }, request);
  } catch (error) {
    const code = ['gmail_not_connected', 'gmail_not_configured', 'gmail_invalid_encryption_key'].includes(error.message) ? error.message : 'email_delivery_failed';
    const result = await pool.query(`UPDATE uel_import_exceptions SET email_status='failed', email_error=$3, updated_at=now() WHERE id=$1 AND company_id=$2 RETURNING id, status, email_status AS "emailStatus", email_error AS "emailError"`, [item.id, user.companyId, code]);
    return json(response, 200, { exception: result.rows[0], message: code }, request);
  }
}

async function handleUelImportExceptions(request, response, user, url) {
  if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
  if (request.method === 'DELETE' && url.pathname === '/uel-import/exceptions') {
    const result = await pool.query("DELETE FROM uel_import_exceptions WHERE company_id=$1 AND email_status <> 'sending' RETURNING id", [user.companyId]);
    return json(response, 200, { deleted: result.rowCount }, request);
  }
  if (request.method === 'GET' && url.pathname === '/uel-import/exceptions') {
    const result = await pool.query(`SELECT id, request_number AS "requestNumber", request_year AS year, service_code AS "serviceCode", service_type_name AS "serviceTypeName", requester_name AS "requesterName", requester_contact AS "requesterContact", requester_email AS "requesterEmail", execution_location AS "executionLocation", service_description AS "serviceDescription", reason, status, email_status AS "emailStatus", email_error AS "emailError", created_at AS "createdAt"
      FROM uel_import_exceptions WHERE company_id=$1 ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC LIMIT 1000`, [user.companyId]);
    return json(response, 200, { exceptions: result.rows }, request);
  }
  if (request.method === 'POST' && url.pathname === '/uel-import/exceptions') return saveException(request, response, user);
  const match = url.pathname.match(/^\/uel-import\/exceptions\/(\d+)\/cancelled$/);
  if (request.method === 'POST' && match) return markCancelled(request, response, user, Number(match[1]));
  return false;
}

module.exports = { handleUelImportExceptions };
