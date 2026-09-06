const { pool } = require('./db');
const { hashPassword } = require('./security');
const { fullAdmin } = require('./access');

const ROLES = ['admin', 'admin_financial', 'admin_technical'];
const json = (response, status, body) => { response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': 'http://localhost:4173', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS' }); response.end(JSON.stringify(body)); };
async function body(request) { let raw = ''; for await (const chunk of request) raw += chunk; return raw ? JSON.parse(raw) : {}; }

async function handleAdminUsers(request, response, user, url) {
  if (url.pathname !== '/admin-users') return false;
  if (!fullAdmin(user)) return json(response, 403, { error: 'admin_required' });
  if (request.method === 'GET') {
    const result = await pool.query("SELECT id, full_name, email, phone, role, active, created_at FROM users WHERE company_id=$1 AND role IN ('admin','admin_financial','admin_technical') ORDER BY lower(full_name)", [user.companyId]);
    return json(response, 200, { users: result.rows });
  }
  if (request.method !== 'POST') return false;
  try {
    const item = await body(request); const fullName = String(item.fullName || '').trim(); const email = String(item.email || '').trim().toLowerCase(); const phone = String(item.phone || '').trim(); const password = String(item.password || ''); const role = String(item.role || '');
    if (!fullName || !email.includes('@') || !phone || password.length < 8 || !ROLES.includes(role)) return json(response, 400, { error: 'valid_administrative_user_required' });
    const result = await pool.query('INSERT INTO users (company_id, full_name, email, phone, role, password_hash) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, full_name, email, phone, role, active', [user.companyId, fullName, email, phone, role, hashPassword(password)]);
    return json(response, 201, { user: result.rows[0] });
  } catch (error) { return json(response, error.code === '23505' ? 409 : 500, { error: error.code === '23505' ? 'email_already_exists' : 'internal_error' }); }
}
module.exports = { handleAdminUsers };
