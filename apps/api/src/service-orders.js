const { pool } = require('./db');
const { technicalAdmin } = require('./access');
const { TYPES } = require('./payments');
const { onCorrectiveOrderCreated, onCorrectiveOrderClosed } = require('./corrective-trigger');

function json(response, status, body, request) { response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': (['http://localhost:4173','http://127.0.0.1:4173'].includes(request?.headers?.origin) ? request?.headers?.origin : 'http://localhost:4173'), 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' }); response.end(JSON.stringify(body)); }
const nullable = (value) => String(value ?? '').trim() || null;
const numberOrNull = (value) => value === '' || value == null ? null : Number(value);
const admin = (user) => technicalAdmin(user);
const readBody = async (request) => { let raw = ''; for await (const chunk of request) raw += chunk; return raw ? JSON.parse(raw) : {}; };

function input(body) {
  return { requestNumber: nullable(body.requestNumber), requestDate: nullable(body.requestDate), priority: nullable(body.priority) || 'normal', requestingOrg: nullable(body.requestingOrg), requesterName: nullable(body.requesterName), requesterContact: nullable(body.requesterContact), requesterEmail: nullable(body.requesterEmail), executionLocation: nullable(body.executionLocation), serviceCode: nullable(body.serviceCode), serviceDescription: nullable(body.serviceDescription), situation: nullable(body.situation), paymentMode: nullable(body.paymentMode), budgetClassification: nullable(body.budgetClassification), standardUnit: nullable(body.standardUnit), quantity: numberOrNull(body.quantity), estimatedValue: numberOrNull(body.estimatedValue), sourceDocumentName: nullable(body.sourceDocumentName), establishmentId: numberOrNull(body.establishmentId), unitId: numberOrNull(body.unitId), teamName: nullable(body.teamName), technicianName: nullable(body.technicianName), technicianPhone: nullable(body.technicianPhone), assignedTo: numberOrNull(body.assignedTo), dispatchStatus: nullable(body.dispatchStatus) || 'pending', status: nullable(body.status) || 'planned', serviceType: nullable(body.serviceType), quantity: numberOrNull(body.quantity) || 1 };
}

async function scope(user, establishmentId) {
  const params = [user.companyId]; const clauses = ['(c.company_id = $1 OR oe.company_id = $1)'];
  if (!admin(user)) { params.push(user.establishmentId); clauses.push(`COALESCE(o.establishment_id, u.establishment_id) = $${params.length}`); }
  if (establishmentId) { params.push(establishmentId); clauses.push(`COALESCE(o.establishment_id, u.establishment_id) = $${params.length}`); }
  return { where: clauses.join(' AND '), params };
}

const select = `SELECT o.id, o.team_id, o.request_number, o.request_date, o.priority, o.status, o.requesting_org, o.requester_name, o.requester_contact, o.requester_email, o.execution_location, o.service_code, o.service_description, o.situation, o.payment_mode, o.budget_classification, o.standard_unit, o.quantity, o.estimated_value, o.source_document_name, o.team_name, o.technician_name, o.technician_phone, o.dispatch_status, o.scheduled_for, o.started_at, o.completed_at, o.notes, o.unit_id, o.establishment_id, COALESCE(e.code, ue.code) AS establishment_code, u.name AS unit_name, assigned.full_name AS assigned_name FROM service_orders o LEFT JOIN units u ON u.id = o.unit_id LEFT JOIN clients c ON c.id = u.client_id LEFT JOIN establishments e ON e.id = o.establishment_id LEFT JOIN establishments ue ON ue.id = u.establishment_id LEFT JOIN establishments oe ON oe.id = o.establishment_id LEFT JOIN users assigned ON assigned.id = o.assigned_to`;

async function handleServiceOrders(request, response, user, url) {
  if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
  if (request.method === 'GET' && url.pathname === '/service-orders') { const scoped = await scope(user, url.searchParams.get('establishmentId') ? Number(url.searchParams.get('establishmentId')) : null); const result = await pool.query(`${select} WHERE ${scoped.where} ORDER BY o.request_date DESC, o.id DESC`, scoped.params); return json(response, 200, { serviceOrders: result.rows }, request); }
  if (request.method === 'POST' && url.pathname === '/service-orders') {
    const item = input(await readBody(request));
    if (!item.requestNumber || !item.serviceDescription || !item.executionLocation) return json(response, 400, { error: 'request_number_description_location_required' }, request);
    if (!['low', 'normal', 'high', 'urgent'].includes(item.priority)) return json(response, 400, { error: 'invalid_priority' }, request);
    if (!TYPES.includes(item.serviceType)) return json(response, 400, { error: 'billable_service_type_required' }, request);
    const price = await pool.query('SELECT id, unit_price FROM service_prices WHERE company_id=$1 AND service_type=$2 AND active=true', [user.companyId, item.serviceType]);
    if (!price.rows[0]) return json(response, 400, { error: 'active_service_price_required' }, request);
    if (!['planned', 'scheduled'].includes(item.status)) return json(response, 400, { error: 'invalid_initial_status' }, request);
    if (!['pending', 'ready', 'sent'].includes(item.dispatchStatus)) return json(response, 400, { error: 'invalid_dispatch_status' }, request);
    const unit = item.unitId ? await pool.query('SELECT u.id, u.establishment_id FROM units u JOIN clients c ON c.id = u.client_id WHERE u.id = $1 AND c.company_id = $2 AND u.active = true', [item.unitId, user.companyId]) : { rows: [] };
    if (item.unitId && (!unit.rows[0] || (!admin(user) && unit.rows[0].establishment_id !== user.establishmentId))) return json(response, 404, { error: 'unit_not_found' }, request);
    if (item.establishmentId && !admin(user) && item.establishmentId !== user.establishmentId) return json(response, 404, { error: 'establishment_not_found' }, request);
    const establishmentId = item.establishmentId || unit.rows[0]?.establishment_id || (admin(user) ? (await pool.query('SELECT id FROM establishments WHERE company_id = $1 AND active = true ORDER BY code LIMIT 1', [user.companyId])).rows[0]?.id : user.establishmentId);
    if (!establishmentId) return json(response, 400, { error: 'establishment_required' }, request);
    const values = [item.unitId, establishmentId, item.requestNumber, item.requestDate, item.priority, item.status, item.requestingOrg, item.requesterName, item.requesterContact, item.requesterEmail, item.executionLocation, item.serviceCode, item.serviceDescription, item.situation, item.paymentMode, item.budgetClassification, item.standardUnit, item.quantity, Number(price.rows[0].unit_price) * item.quantity, item.sourceDocumentName, item.teamName, item.technicianName, item.technicianPhone, item.assignedTo, item.dispatchStatus, item.serviceType, price.rows[0].unit_price, price.rows[0].id];
    const result = await pool.query(`INSERT INTO service_orders (unit_id, establishment_id, request_number, request_date, priority, status, requesting_org, requester_name, requester_contact, requester_email, execution_location, service_code, service_description, situation, payment_mode, budget_classification, standard_unit, quantity, estimated_value, source_document_name, team_name, technician_name, technician_phone, assigned_to, dispatch_status, service_type, unit_price, price_id) VALUES (${values.map((_, index) => `$${index + 1}`).join(', ')}) RETURNING id, request_number`, values);
    // Gatilho de prioridade corretiva: O.S. corretiva nova vai para a equipe
    // corrective do estabelecimento e cancela as higienizações abertas dela na
    // hora (sem esperar regenerar a agenda).
    let correctiveTrigger = null;
    if (item.serviceType === 'corrective') {
      try { correctiveTrigger = await onCorrectiveOrderCreated({ companyId: user.companyId, serviceOrderId: result.rows[0].id, establishmentId }); } catch (error) { console.error('corrective_assignment_failed', error); correctiveTrigger = { assigned: false, error: 'corrective_assignment_failed' }; }
    }
    return json(response, 201, { serviceOrder: result.rows[0], correctiveTrigger }, request);
  }
  return false;
}

module.exports = { handleServiceOrders };
