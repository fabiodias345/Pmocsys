const { pool } = require('./db');
const { hashPassword, verifyPassword, signToken } = require('./security');
const { technicalAdmin, webAdmin, fullAdmin, aehuAdmin, authenticateRequest } = require('./access');
const crypto = require('node:crypto');
const { sendVerificationEmail } = require('./verification-email');

function corsOrigin(request) {
  const origin = request?.headers?.origin || '';
  const allowed = ['http://localhost:4173', 'http://127.0.0.1:4173', 'http://localhost:5173', 'http://127.0.0.1:5173', ...(process.env.WEB_BASE_URL ? [process.env.WEB_BASE_URL] : [])];
  return allowed.includes(origin) ? origin : 'http://localhost:4173';
}
function json(response, status, body, request) {
  response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': corsOrigin(request), 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS' });
  response.end(JSON.stringify(body));
}

async function readBody(request) {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

function nullable(value) {
  const normalized = String(value ?? '').trim();
  return normalized || null;
}

function isAdmin(user) { return technicalAdmin(user); }
function isGeneralAdmin(user) { return fullAdmin(user); }

function equipmentInput(body) {
  return {
    unitId: Number(body.unitId), tag: nullable(body.fuel), qrCode: nullable(body.qrCode), model: nullable(body.model),
    manufacturer: nullable(body.manufacturer), serialNumber: nullable(body.serialNumber), capacityLabel: nullable(body.capacityLabel),
    location: nullable(body.location), criticality: nullable(body.criticality) || 'BAIXA', sector: nullable(body.sector),
  };
}

async function allowedUnit(unitId, user) {
  const scope = isGeneralAdmin(user) ? '' : ' AND u.establishment_id = $3';
  const params = isGeneralAdmin(user) ? [unitId, user.companyId] : [unitId, user.companyId, user.establishmentId];
  const result = await pool.query(`SELECT u.id, u.establishment_id FROM units u JOIN clients c ON c.id = u.client_id WHERE u.id = $1 AND c.company_id = $2 AND u.active = true${scope}`, params);
  return result.rows[0];
}

function accountFromUser(user) {
  return { id: user.id, company_id: user.company_id, full_name: user.full_name, email: user.email, role: user.role, establishment_id: user.establishment_id, establishment_code: user.establishment_code, establishment_name: user.establishment_name };
}

async function handle(request, response, authenticatedUser) {
  if (request.method === 'OPTIONS') return json(response, 204, {}, request);
  const url = new URL(request.url, 'http://localhost');
  try {
    if (request.method === 'GET' && url.pathname === '/health') {
      await pool.query('SELECT 1');
      return json(response, 200, { service: 'pmocsys-api', status: 'ok' }, request);
    }
    if (request.method === 'GET' && url.pathname === '/auth/verify-email') {
      const tokenHash = crypto.createHash('sha256').update(url.searchParams.get('token') || '').digest('hex');
      const result = await pool.query('UPDATE users SET active = true, email_verified_at = now(), email_verification_token_hash = NULL, email_verification_expires_at = NULL WHERE email_verification_token_hash = $1 AND email_verification_expires_at > now() RETURNING id, email', [tokenHash]);
      if (!result.rows[0]) return json(response, 400, { error: 'invalid_or_expired_verification' }, request);
      return json(response, 200, { verified: true, email: result.rows[0].email }, request);
    }
    if (request.method === 'POST' && url.pathname === '/auth/register') {
      const body = await readBody(request);
      const registrationEmail = String(body.email || '').trim().toLowerCase();
      if (!body.companyName || !body.name || !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@uel\.br$/.test(registrationEmail) || !body.password || body.password.length < 8) return json(response, 400, { error: 'institutional_email_required' }, request);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const company = await client.query('INSERT INTO companies (legal_name, document) VALUES ($1, $2) RETURNING id', [body.companyName, body.document || `pending-${Date.now()}`]);
        const token = crypto.randomBytes(32).toString('hex');
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        const user = await client.query("INSERT INTO users (company_id, full_name, email, role, password_hash, active, email_verification_token_hash, email_verification_expires_at) VALUES ($1, $2, $3, $4, $5, false, $6, now() + interval '24 hours') RETURNING id, company_id, full_name, email, role", [company.rows[0].id, body.name, registrationEmail, 'admin', hashPassword(body.password), tokenHash]);
        await client.query('COMMIT');
        await sendVerificationEmail(user.rows[0].company_id, user.rows[0].email, user.rows[0].full_name, token);
        return json(response, 201, { user: user.rows[0], verification_required: true }, request);
      } catch (error) {
        await client.query('ROLLBACK');
        if (error.code === '23505') return json(response, 409, { error: 'account_already_exists' }, request);
        throw error;
      } finally { client.release(); }
    }
    if (request.method === 'POST' && (url.pathname === '/auth/login' || url.pathname === '/auth/web-login')) {
      const body = await readBody(request);
      const result = await pool.query('SELECT u.id, u.company_id, u.full_name, u.email, u.role, u.password_hash, u.email_verified_at, u.establishment_id, e.code AS establishment_code, e.name AS establishment_name FROM users u LEFT JOIN establishments e ON e.id = u.establishment_id AND e.company_id=u.company_id AND e.active=true WHERE u.email = $1 AND u.active = true', [String(body.email || '').toLowerCase()]);
      const user = result.rows[0];
      if (!user || !await verifyPassword(String(body.password || ''), user.password_hash)) return json(response, 401, { error: 'invalid_credentials' }, request);
      if (!user.email_verified_at) return json(response, 403, { error: 'email_not_verified' }, request);
      if (!webAdmin(user) || (aehuAdmin(user) && !['AEHU', 'HE'].includes(user.establishment_code))) return json(response, 403, { error: 'web_access_not_allowed' }, request);
      const account = accountFromUser(user);
      return json(response, 200, { user: account, token: signToken({ channel: 'web', userId: user.id, companyId: user.company_id, role: user.role, establishmentId: user.establishment_id }, request) });
    }
    const user = authenticatedUser === undefined ? await authenticateRequest(request) : authenticatedUser;
    if (!user && (url.pathname === '/clients' || url.pathname === '/units' || url.pathname.startsWith('/units/') || url.pathname === '/establishments' || url.pathname === '/equipment' || url.pathname.startsWith('/equipment/'))) return json(response, 401, { error: 'unauthorized' }, request);
    if (user && !technicalAdmin(user) && (url.pathname === '/clients' || url.pathname === '/units' || url.pathname.startsWith('/units/') || url.pathname === '/establishments' || url.pathname === '/equipment' || url.pathname.startsWith('/equipment/'))) return json(response, 403, { error: 'forbidden' }, request);
    if (url.pathname === '/clients' && ['GET', 'POST'].includes(request.method)) {
      if (!fullAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
      if (request.method === 'GET') {
        const result = await pool.query('SELECT id, name, document, email, phone, active, created_at FROM clients WHERE company_id = $1 ORDER BY id', [user.companyId]);
        return json(response, 200, { clients: result.rows }, request);
      }
      const body = await readBody(request);
      if (!body.name) return json(response, 400, { error: 'name_required' }, request);
      const result = await pool.query('INSERT INTO clients (company_id, name, document, email, phone) VALUES ($1, $2, $3, $4, $5) RETURNING *', [user.companyId, body.name, body.document || null, body.email || null, body.phone || null]);
      return json(response, 201, { client: result.rows[0] }, request);
    }
    if (request.method === 'GET' && url.pathname === '/establishments') {
      const scope = isGeneralAdmin(user) ? '' : ' AND e.id = $2';
      const params = isGeneralAdmin(user) ? [user.companyId] : [user.companyId, user.establishmentId];
      const result = await pool.query(`SELECT e.id, e.code, e.name FROM establishments e WHERE e.company_id = $1 AND e.active = true${scope} ORDER BY e.code`, params);
      return json(response, 200, { establishments: result.rows }, request);
    }
    if (request.method === 'GET' && url.pathname === '/units') {
      const scope = isGeneralAdmin(user) ? '' : ' AND u.establishment_id = $2';
      const params = isGeneralAdmin(user) ? [user.companyId] : [user.companyId, user.establishmentId];
      const result = await pool.query(`SELECT u.id, u.name, u.client_id, u.address_line, u.city, u.state, u.location_code, c.name AS client_name, e.id AS establishment_id, e.code AS establishment_code, e.name AS establishment_name FROM units u JOIN clients c ON c.id = u.client_id LEFT JOIN establishments e ON e.id = u.establishment_id WHERE c.company_id = $1 AND u.active = true${scope} ORDER BY e.code, c.name, u.name`, params);
      return json(response, 200, { units: result.rows }, request);
    }
    if (request.method === 'POST' && url.pathname === '/units') {
      const body = await readBody(request);
      const name = nullable(body.name);
      const locationCode = String(body.locationCode || '').trim().toUpperCase();
      if (!name || !['HU', 'AEHU', 'UCC'].includes(locationCode)) return json(response, 400, { error: 'invalid_unit_data' }, request);
      const establishmentCode = locationCode === 'UCC' ? 'HU' : locationCode;
      const [client, establishment] = await Promise.all([
        pool.query(`SELECT c.id FROM clients c WHERE c.company_id=$1 AND c.active=true
          ORDER BY EXISTS(SELECT 1 FROM units u WHERE u.client_id=c.id AND u.location_code=$2) DESC,
          (c.name ILIKE '%' || $3 || '%') DESC, c.id LIMIT 1`, [user.companyId, establishmentCode, establishmentCode]),
        pool.query("SELECT id FROM establishments WHERE company_id=$1 AND code=ANY($2::text[]) AND active=true LIMIT 1", [user.companyId, establishmentCode === 'AEHU' ? ['AEHU', 'HE'] : ['HU']]),
      ]);
      if (!client.rows[0] || !establishment.rows[0]) return json(response, 404, { error: 'client_or_establishment_not_found' }, request);
      if (!isGeneralAdmin(user) && String(establishment.rows[0].id) !== String(user.establishmentId)) return json(response, 403, { error: 'forbidden' }, request);
      const result = await pool.query(`INSERT INTO units(client_id,name,establishment_id,location_code)
        VALUES($1,$2,$3,$4) RETURNING id`, [client.rows[0].id, name, establishment.rows[0].id, locationCode]);
      return json(response, 201, { unit: { id: result.rows[0].id } }, request);
    }
    const unitMatch = url.pathname.match(/^\/units\/(\d+)$/);
    if (request.method === 'PUT' && unitMatch) {
      const id = Number(unitMatch[1]);
      const body = await readBody(request);
      const name = nullable(body.name);
      const locationCode = String(body.locationCode || '').trim().toUpperCase();
      if (!name || !['HU', 'AEHU', 'UCC'].includes(locationCode)) return json(response, 400, { error: 'invalid_unit_data' }, request);
      const establishmentCode = locationCode === 'UCC' ? 'HU' : locationCode;
      const [ownedUnit, client, establishment] = await Promise.all([
        pool.query('SELECT u.id FROM units u JOIN clients c ON c.id=u.client_id WHERE u.id=$1 AND c.company_id=$4 AND ($2 OR u.establishment_id=$3)', [id, isGeneralAdmin(user), user.establishmentId, user.companyId]),
        pool.query(`SELECT c.id FROM clients c WHERE c.company_id=$1 AND c.active=true
          ORDER BY EXISTS(SELECT 1 FROM units u WHERE u.client_id=c.id AND u.location_code=$2 AND u.id<>$4) DESC,
          (c.name ILIKE '%' || $3 || '%') DESC, c.id LIMIT 1`, [user.companyId, establishmentCode, establishmentCode, id]),
        pool.query("SELECT id FROM establishments WHERE company_id=$1 AND code=ANY($2::text[]) AND active=true LIMIT 1", [user.companyId, establishmentCode === 'AEHU' ? ['AEHU', 'HE'] : ['HU']]),
      ]);
      if (!ownedUnit.rows[0] || !client.rows[0] || !establishment.rows[0]) return json(response, 404, { error: 'unit_client_or_establishment_not_found' }, request);
      if (!isGeneralAdmin(user) && String(establishment.rows[0].id) !== String(user.establishmentId)) return json(response, 403, { error: 'forbidden' }, request);
      const db = await pool.connect();
      try {
        await db.query('BEGIN');
        await db.query(`UPDATE units SET client_id=$1,name=$2,establishment_id=$3,location_code=$4 WHERE id=$5`,
          [client.rows[0].id, name, establishment.rows[0].id, locationCode, id]);
        await db.query('UPDATE equipment SET establishment_id=$1 WHERE unit_id=$2', [establishment.rows[0].id, id]);
        await db.query('COMMIT');
      } catch (error) { await db.query('ROLLBACK'); throw error; }
      finally { db.release(); }
      return json(response, 200, { updated: true }, request);
    }
    if (request.method === 'GET' && url.pathname === '/equipment') {
      const filters = ['c.company_id = $1', 'e.active = true'];
      const params = [user.companyId];
      const establishmentId = url.searchParams.get('establishmentId');
      const sector = nullable(url.searchParams.get('sector'));
      if (!isGeneralAdmin(user)) { filters.push(`COALESCE(e.establishment_id, u.establishment_id) = $${params.length + 1}`); params.push(user.establishmentId); }
      if (isGeneralAdmin(user) && establishmentId) { filters.push(`COALESCE(e.establishment_id, u.establishment_id) = $${params.length + 1}`); params.push(Number(establishmentId)); }
      if (sector) { filters.push(`e.sector = $${params.length + 1}`); params.push(sector); }
      const result = await pool.query(`SELECT e.id, e.unit_id, e.tag AS fuel, e.qr_code, e.location, e.model, e.manufacturer, e.serial_number, e.capacity_label, e.criticality, e.sector, u.name AS unit_name, u.location_code AS unit_location_code, COALESCE(e.establishment_id, u.establishment_id) AS establishment_id, est.code AS establishment_code, est.name AS establishment_name FROM equipment e JOIN units u ON u.id = e.unit_id JOIN clients c ON c.id = u.client_id LEFT JOIN establishments est ON est.id = COALESCE(e.establishment_id, u.establishment_id) WHERE ${filters.join(' AND ')} ORDER BY CASE WHEN e.tag IS NULL THEN 1 ELSE 0 END, lower(e.tag), e.tag, e.serial_number`, params);
      return json(response, 200, { equipment: result.rows }, request);
    }
    if (request.method === 'POST' && url.pathname === '/equipment') {
      const item = equipmentInput(await readBody(request));
      if (!Number.isInteger(item.unitId) || !item.model) return json(response, 400, { error: 'unit_and_equipment_required' }, request);
      const unit = await allowedUnit(item.unitId, user);
      if (!unit) return json(response, 404, { error: 'unit_not_found' }, request);
      const result = await pool.query('INSERT INTO equipment (unit_id, establishment_id, tag, qr_code, manufacturer, model, serial_number, capacity_label, location, criticality, sector) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id', [item.unitId, unit.establishment_id, item.tag, item.qrCode, item.manufacturer, item.model, item.serialNumber, item.capacityLabel, item.location, item.criticality, item.sector]);
      return json(response, 201, { equipment: result.rows[0] }, request);
    }
    const equipmentMatch = url.pathname.match(/^\/equipment\/(\d+)$/);
    if (request.method === 'PUT' && equipmentMatch) {
      const id = Number(equipmentMatch[1]);
      const item = equipmentInput(await readBody(request));
      if (!Number.isInteger(item.unitId) || !item.model) return json(response, 400, { error: 'unit_and_equipment_required' }, request);
      const ownership = await pool.query('SELECT e.id FROM equipment e JOIN units u ON u.id = e.unit_id JOIN clients c ON c.id = u.client_id WHERE e.id = $1 AND c.company_id = $2 AND ($3 OR COALESCE(e.establishment_id, u.establishment_id) = $4)', [id, user.companyId, isGeneralAdmin(user), user.establishmentId]);
      const unit = await allowedUnit(item.unitId, user);
      if (!ownership.rows[0] || !unit) return json(response, 404, { error: 'equipment_or_unit_not_found' }, request);
      const updated = await pool.query('UPDATE equipment SET unit_id = $1, establishment_id = $2, tag = $3, qr_code = $4, manufacturer = $5, model = $6, serial_number = $7, capacity_label = $8, location = $9, criticality = $10, sector = $11 WHERE id = $12 AND EXISTS (SELECT 1 FROM units u JOIN clients c ON c.id=u.client_id WHERE u.id=equipment.unit_id AND c.company_id=$13 AND ($14::bigint IS NULL OR COALESCE(equipment.establishment_id,u.establishment_id)=$14)) RETURNING id', [item.unitId, unit.establishment_id, item.tag, item.qrCode, item.manufacturer, item.model, item.serialNumber, item.capacityLabel, item.location, item.criticality, item.sector, id, user.companyId, user.establishmentId || null]);
      if (!updated.rows[0]) return json(response, 404, { error: 'equipment_or_unit_not_found' }, request);
      return json(response, 200, { updated: true }, request);
    }
    return json(response, 404, { error: 'not_found' }, request);
  } catch (error) {
    console.error(error.message);
    if (error.code === '23505') return json(response, 409, { error: 'duplicate_equipment_identifier' }, request);
    return json(response, 500, { error: 'internal_error' }, request);
  }
}

module.exports = { handle };
