const { pool } = require('./db');
const { financialAdmin, technicalAdmin } = require('./access');
const TYPES = ['filter_cleaning', 'hygienization', 'condenser_cleaning', 'corrective', 'duct', 'exhaust', 'pressure', 'air_quality', 'air_curtain', 'movement'];
const json = (response, status, body, request) => { response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': (['http://localhost:4173','http://127.0.0.1:4173'].includes(request?.headers?.origin) ? request?.headers?.origin : 'http://localhost:4173'), 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, PUT, OPTIONS' }); response.end(JSON.stringify(body)); };
async function body(request) { let raw = ''; for await (const chunk of request) raw += chunk; return raw ? JSON.parse(raw) : {}; }
async function handlePayments(request, response, user, url) {
  if (!url.pathname.startsWith('/service-prices')) return false;
  if (!financialAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
  if (request.method === 'GET' && url.pathname === '/service-prices') {
    const result = await pool.query('SELECT id, service_type, unit_price, provider_name, active FROM service_prices WHERE company_id=$1 ORDER BY service_type', [user.companyId]);
    return json(response, 200, { prices: result.rows }, request);
  }
  if (request.method === 'PUT' && url.pathname === '/service-prices') {
    const item = await body(request);
    const rawPrice = String(item.unitPrice ?? '').trim();
    const price = Number(rawPrice);
    if (!TYPES.includes(String(item.serviceType)) || !rawPrice || !Number.isFinite(price) || price < 0) {
      return json(response, 400, { error: 'valid_price_required' }, request);
    }
    const result = await pool.query(
      `INSERT INTO service_prices (company_id, service_type, unit_price, provider_name, active)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (company_id, service_type) DO UPDATE SET
         unit_price = EXCLUDED.unit_price,
         provider_name = EXCLUDED.provider_name,
         active = EXCLUDED.active,
         updated_at = now()
       RETURNING id, service_type, unit_price, provider_name, active`,
      [user.companyId, item.serviceType, price, String(item.providerName || '').trim() || null, item.active !== false],
    );
    return json(response, 200, { price: result.rows[0] }, request);
  }
  if (!financialAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
  const match = url.pathname.match(/^\/service-prices\/(\d+)$/);
  if (request.method !== 'PUT' || !match) return false;
  const item = await body(request); const price = Number(item.unitPrice);
  if (!TYPES.includes(String(item.serviceType)) || !Number.isFinite(price) || price < 0) return json(response, 400, { error: 'valid_price_required' }, request);
  const result = await pool.query('UPDATE service_prices SET service_type=$2, unit_price=$3, provider_name=$4, active=$5, updated_at=now() WHERE id=$1 AND company_id=$6 RETURNING id, service_type, unit_price, provider_name, active', [Number(match[1]), item.serviceType, price, String(item.providerName || '').trim() || null, item.active !== false, user.companyId]);
  if (!result.rows[0]) return json(response, 404, { error: 'price_not_found' }, request);
  return json(response, 200, { price: result.rows[0] }, request);
}
module.exports = { handlePayments, TYPES };
