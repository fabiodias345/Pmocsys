const { pool } = require('./db');
const { hashPassword, verifyPassword, signToken, verifyToken } = require('./security');

function json(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': 'http://localhost:4173', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' });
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

function nullable(value) {
  const normalized = String(value ?? '').trim();
  return normalized || null;
}

function equipmentInput(body) {
  return { unitId: Number(body.unitId), tag: nullable(body.fuel), qrCode: nullable(body.qrCode), model: nullable(body.model), manufacturer: nullable(body.manufacturer), serialNumber: nullable(body.serialNumber), capacityLabel: nullable(body.capacityLabel), location: nullable(body.location), criticality: nullable(body.criticality) };
}

async function companyUnit(unitId, companyId) {
  const result = await pool.query('SELECT u.id FROM units u JOIN clients c ON c.id = u.client_id WHERE u.id = $1 AND c.company_id = $2 AND u.active = true', [unitId, companyId]);
  return result.rows[0];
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
    if (request.method === 'GET' && url.pathname === '/units') {
      const user = authUser(request);
      if (!user) return json(response, 401, { error: 'unauthorized' });
      const result = await pool.query('SELECT u.id, u.name, c.name AS client_name FROM units u JOIN clients c ON c.id = u.client_id WHERE c.company_id = $1 AND u.active = true ORDER BY c.name, u.name', [user.companyId]);
      return json(response, 200, { units: result.rows });
    }
    if (request.method === 'GET' && url.pathname === '/equipment') {
      const user = authUser(request);
      if (!user) return json(response, 401, { error: 'unauthorized' });
      const result = await pool.query(
        `SELECT e.id, e.unit_id, e.tag AS fuel, e.qr_code, e.location, e.model, e.manufacturer, e.serial_number, e.capacity_label, e.criticality, u.name AS unit_name
         FROM equipment e JOIN units u ON u.id = e.unit_id JOIN clients c ON c.id = u.client_id
         WHERE c.company_id = $1
         ORDER BY CASE WHEN e.tag IS NULL THEN 1 ELSE 0 END, lower(e.tag), e.tag, e.serial_number`,
        [user.companyId],
      );
      return json(response, 200, { equipment: result.rows });
    }
    if (request.method === 'POST' && url.pathname === '/equipment') {
      const user = authUser(request);
      if (!user) return json(response, 401, { error: 'unauthorized' });
      const item = equipmentInput(await readBody(request));
      if (!Number.isInteger(item.unitId) || !item.model) return json(response, 400, { error: 'unit_and_equipment_required' });
      if (!await companyUnit(item.unitId, user.companyId)) return json(response, 404, { error: 'unit_not_found' });
      const result = await pool.query(
        'INSERT INTO equipment (unit_id, tag, qr_code, manufacturer, model, serial_number, capacity_label, location, criticality) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id',
        [item.unitId, item.tag, item.qrCode, item.manufacturer, item.model, item.serialNumber, item.capacityLabel, item.location, item.criticality],
      );
      return json(response, 201, { equipment: result.rows[0] });
    }
    const equipmentMatch = url.pathname.match(/^\/equipment\/(\d+)$/);
    if (request.method === 'PUT' && equipmentMatch) {
      const user = authUser(request);
      if (!user) return json(response, 401, { error: 'unauthorized' });
      const id = Number(equipmentMatch[1]);
      const item = equipmentInput(await readBody(request));
      if (!Number.isInteger(item.unitId) || !item.model) return json(response, 400, { error: 'unit_and_equipment_required' });
      const ownership = await pool.query('SELECT e.id FROM equipment e JOIN units u ON u.id = e.unit_id JOIN clients c ON c.id = u.client_id WHERE e.id = $1 AND c.company_id = $2', [id, user.companyId]);
      if (!ownership.rows[0] || !await companyUnit(item.unitId, user.companyId)) return json(response, 404, { error: 'equipment_or_unit_not_found' });
      await pool.query(
        'UPDATE equipment SET unit_id = $1, tag = $2, qr_code = $3, manufacturer = $4, model = $5, serial_number = $6, capacity_label = $7, location = $8, criticality = $9 WHERE id = $10',
        [item.unitId, item.tag, item.qrCode, item.manufacturer, item.model, item.serialNumber, item.capacityLabel, item.location, item.criticality, id],
      );
      return json(response, 200, { updated: true });
    }
    return json(response, 404, { error: 'not_found' });
  } catch (error) {
    console.error(error.message);
    if (error.code === '23505') return json(response, 409, { error: 'duplicate_equipment_identifier' });
    return json(response, 500, { error: 'internal_error' });
  }
}

module.exports = { handle };