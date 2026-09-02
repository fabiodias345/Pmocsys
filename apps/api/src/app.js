const { pool } = require('./db');
const { hashPassword, verifyPassword, signToken, verifyToken } = require('./security');

function json(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': 'http://localhost:4173', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS' });
  response.end(JSON.stringify(body));
}

async function readBody(request) {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

function authUser(request) {
  const header = request.headers.authorization || '';
  return verifyToken(header.startsWith('Bearer ') ? header.slice(7) : null);
}

async function handle(request, response) {
  if (request.method === 'OPTIONS') return json(response, 204, {});
  const url = new URL(request.url, 'http://localhost');
  try {
    if (request.method === 'GET' && url.pathname === '/health') {
      await pool.query('SELECT 1');
      return json(response, 200, { service: 'pmocsys-api', status: 'ok' });
    }
    if (request.method === 'POST' && url.pathname === '/auth/register') {
      const body = await readBody(request);
      if (!body.companyName || !body.name || !body.email || !body.password || body.password.length < 8) return json(response, 400, { error: 'invalid_registration' });
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const company = await client.query('INSERT INTO companies (legal_name, document) VALUES ($1, $2) RETURNING id', [body.companyName, body.document || `pending-${Date.now()}`]);
        const user = await client.query('INSERT INTO users (company_id, full_name, email, role, password_hash) VALUES ($1, $2, $3, $4, $5) RETURNING id, company_id, full_name, email, role', [company.rows[0].id, body.name, body.email.toLowerCase(), 'admin', hashPassword(body.password)]);
        await client.query('COMMIT');
        const account = user.rows[0];
        return json(response, 201, { user: account, token: signToken({ userId: account.id, companyId: account.company_id, role: account.role }) });
      } catch (error) {
        await client.query('ROLLBACK');
        if (error.code === '23505') return json(response, 409, { error: 'account_already_exists' });
        throw error;
      } finally { client.release(); }
    }
    if (request.method === 'POST' && url.pathname === '/auth/login') {
      const body = await readBody(request);
      const result = await pool.query('SELECT id, company_id, full_name, email, role, password_hash FROM users WHERE email = $1 AND active = true', [String(body.email || '').toLowerCase()]);
      const user = result.rows[0];
      if (!user || !verifyPassword(String(body.password || ''), user.password_hash)) return json(response, 401, { error: 'invalid_credentials' });
      const account = { id: user.id, company_id: user.company_id, full_name: user.full_name, email: user.email, role: user.role };
      return json(response, 200, { user: account, token: signToken({ userId: user.id, companyId: user.company_id, role: user.role }) });
    }
    if (url.pathname === '/clients' && ['GET', 'POST'].includes(request.method)) {
      const user = authUser(request);
      if (!user) return json(response, 401, { error: 'unauthorized' });
      if (request.method === 'GET') {
        const result = await pool.query('SELECT id, name, document, email, phone, active, created_at FROM clients WHERE company_id = $1 ORDER BY id', [user.companyId]);
        return json(response, 200, { clients: result.rows });
      }
      const body = await readBody(request);
      if (!body.name) return json(response, 400, { error: 'name_required' });
      const result = await pool.query('INSERT INTO clients (company_id, name, document, email, phone) VALUES ($1, $2, $3, $4, $5) RETURNING *', [user.companyId, body.name, body.document || null, body.email || null, body.phone || null]);
      return json(response, 201, { client: result.rows[0] });
    }
    return json(response, 404, { error: 'not_found' });
  } catch (error) {
    console.error(error.message);
    return json(response, 500, { error: 'internal_error' });
  }
}

module.exports = { handle };
