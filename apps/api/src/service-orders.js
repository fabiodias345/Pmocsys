const { pool } = require('./db');
const { technicalAdmin, fullAdmin, sameEstablishment } = require('./access');
const { TYPES } = require('./payments');
const { routeOperationalOrder, routeUnassignedOperationalOrders, HU_CORRECTIVE_TYPES } = require('./service-order-routing');
const { rebalanceCorrectiveDayTasks, correctiveSupportTeamIds } = require('./scheduler');
const { classifyUelServiceType, uelEstablishmentCode, matchesUelTeamName, isValidUelDate } = require('./uel-service-orders');

function json(response, status, body, request) { response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': (['http://localhost:4173','http://127.0.0.1:4173'].includes(request?.headers?.origin) ? request?.headers?.origin : 'http://localhost:4173'), 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' }); response.end(JSON.stringify(body)); }
const nullable = (value) => String(value ?? '').trim() || null;
const numberOrNull = (value) => value === '' || value == null ? null : Number(value);
const admin = (user) => fullAdmin(user);
const readBody = async (request) => { let raw = ''; for await (const chunk of request) raw += chunk; return raw ? JSON.parse(raw) : {}; };
function establishmentHint(body) {
  const text = `${body.uelRequestingOrg || ''} ${body.requestingOrg || ''} ${body.executionLocation || ''}`.toUpperCase();
  if (/\bAEHU\b|\bHE\b/.test(text)) return 'AEHU';
  if (/\bHU\b/.test(text)) return 'HU';
  return null;
}

function input(body) {
  const requestedServiceType = nullable(body.serviceType);
  const serviceType = requestedServiceType === 'pressure' ? 'corrective' : requestedServiceType;
  const checklistType = serviceType === 'corrective' && (body.checklistType === 'pressure' || requestedServiceType === 'pressure') ? 'pressure' : null;
  return { requestNumber: nullable(body.requestNumber), equipmentIdentifier: nullable(body.equipmentIdentifier), requestDate: nullable(body.requestDate), priority: nullable(body.priority) || 'normal', requestingOrg: nullable(body.requestingOrg), uelRequestingOrg: nullable(body.uelRequestingOrg), requesterName: nullable(body.requesterName), requesterContact: nullable(body.requesterContact), requesterEmail: nullable(body.requesterEmail), executionLocation: nullable(body.executionLocation), serviceCode: nullable(body.serviceCode), serviceTypeName: nullable(body.serviceTypeName), serviceDescription: nullable(body.serviceDescription), situation: nullable(body.situation), paymentMode: nullable(body.paymentMode), budgetClassification: nullable(body.budgetClassification), standardUnit: nullable(body.standardUnit), quantity: numberOrNull(body.quantity), estimatedValue: numberOrNull(body.estimatedValue), sourceDocumentName: nullable(body.sourceDocumentName), establishmentId: numberOrNull(body.establishmentId), unitId: numberOrNull(body.unitId), teamId: numberOrNull(body.teamId), teamName: nullable(body.teamName), technicianName: nullable(body.technicianName), technicianPhone: nullable(body.technicianPhone), assignedTo: numberOrNull(body.assignedTo), dispatchStatus: nullable(body.dispatchStatus) || 'pending', status: nullable(body.status) || 'planned', serviceType, checklistType, quantity: numberOrNull(body.quantity) || 1 };
}

async function scope(user, establishmentId) {
  const params = [user.companyId]; const clauses = ['(c.company_id = $1 OR oe.company_id = $1)'];
  if (!admin(user)) {
    const visible = user.establishmentId;
    params.push(visible); clauses.push(`COALESCE(o.establishment_id, u.establishment_id) = $${params.length}`);
  }
  if (establishmentId) { params.push(establishmentId); clauses.push(`COALESCE(o.establishment_id, u.establishment_id) = $${params.length}`); }
  return { where: clauses.join(' AND '), params };
}

const select = `SELECT o.id, o.request_number, o.request_date, o.priority, o.status, o.requesting_org, o.requester_name, o.requester_contact, o.requester_email, o.execution_location, o.service_code, o.service_description, o.situation, o.payment_mode, o.budget_classification, o.standard_unit, o.quantity, o.estimated_value, o.source_document_name, o.team_id, o.team_assignment_source, eq.tag AS equipment_identifier, o.team_name, o.technician_name, o.technician_phone, o.dispatch_status, o.service_type, o.checklist_type, o.scheduled_for, o.started_at, o.completed_at, o.notes, o.unit_id, o.establishment_id, COALESCE(e.code, ue.code) AS establishment_code, u.name AS unit_name, assigned.full_name AS assigned_name FROM service_orders o LEFT JOIN equipment eq ON eq.id = o.equipment_id LEFT JOIN units u ON u.id = o.unit_id LEFT JOIN clients c ON c.id = u.client_id LEFT JOIN establishments e ON e.id = o.establishment_id LEFT JOIN establishments ue ON ue.id = u.establishment_id LEFT JOIN establishments oe ON oe.id = o.establishment_id LEFT JOIN users assigned ON assigned.id = o.assigned_to`;

async function handleServiceOrders(request, response, user, url) {
  if (!technicalAdmin(user) || (!admin(user) && !user.establishmentId)) return json(response, 403, { error: 'forbidden' }, request);
  if (request.method === 'GET' && url.pathname === '/service-orders') { const date = new Date().toISOString().slice(0, 10); await routeUnassignedOperationalOrders(user.companyId, date, (establishmentId, targetDate) => correctiveSupportTeamIds({ companyId: user.companyId, establishmentId, date: targetDate }), user.establishmentId || null); const scoped = await scope(user, url.searchParams.get('establishmentId') ? Number(url.searchParams.get('establishmentId')) : null); const result = await pool.query(`${select} WHERE ${scoped.where} AND o.status NOT IN ('completed', 'cancelled') ORDER BY o.request_date DESC, o.id DESC`, scoped.params); const completed = await pool.query(`SELECT COUNT(*)::int AS total FROM service_orders o LEFT JOIN units u ON u.id = o.unit_id LEFT JOIN clients c ON c.id = u.client_id LEFT JOIN establishments oe ON oe.id = o.establishment_id WHERE ${scoped.where} AND o.status = 'completed' AND o.completed_at >= date_trunc('month', CURRENT_DATE)`, scoped.params); return json(response, 200, { serviceOrders: result.rows, completedThisMonth: completed.rows[0].total }, request); }
  if (request.method === 'PUT' && (url.pathname === '/service-orders' || /^\/service-orders\/\d+$/.test(url.pathname))) {
    const body = await readBody(request);
    const orderId = Number(url.pathname === '/service-orders' ? body.id : url.pathname.split('/').pop());
    const item = input(body);
    if (!Number.isInteger(orderId) || orderId < 1) return json(response, 400, { error: 'service_order_id_required' }, request);
    if (!item.requestNumber || !item.serviceDescription || !item.executionLocation) return json(response, 400, { error: 'request_number_description_location_required' }, request);
    if (!['low', 'normal', 'high', 'urgent'].includes(item.priority)) return json(response, 400, { error: 'invalid_priority' }, request);
    if (!TYPES.includes(item.serviceType)) return json(response, 400, { error: 'billable_service_type_required' }, request);
    if (!['planned', 'scheduled', 'in_progress', 'completed', 'cancelled'].includes(item.status)) return json(response, 400, { error: 'invalid_status' }, request);
    if (!['pending', 'ready', 'sent'].includes(item.dispatchStatus)) return json(response, 400, { error: 'invalid_dispatch_status' }, request);
    const price = await pool.query('SELECT id, unit_price FROM service_prices WHERE company_id=$1 AND service_type=$2 AND active=true', [user.companyId, item.serviceType]);
    if (!price.rows[0]) return json(response, 400, { error: 'active_service_price_required' }, request);
    const accessParams = [orderId, user.companyId];
    let accessWhere = `(c.company_id = $2 OR oe.company_id = $2)`;
    if (!admin(user)) { accessParams.push(user.establishmentId); accessWhere += ` AND COALESCE(o.establishment_id, u.establishment_id) = $${accessParams.length}`; }
    const accessible = await pool.query(`SELECT o.id, COALESCE(o.establishment_id, u.establishment_id) AS establishment_id FROM service_orders o LEFT JOIN units u ON u.id = o.unit_id LEFT JOIN clients c ON c.id = u.client_id LEFT JOIN establishments oe ON oe.id = o.establishment_id WHERE o.id = $1 AND ${accessWhere}`, accessParams);
    if (!accessible.rows[0]) return json(response, 404, { error: 'service_order_not_found' }, request);
    const team = item.teamId ? (await pool.query('SELECT id, name, role FROM teams WHERE id=$1 AND company_id=$2 AND establishment_id=$3 AND active=true', [item.teamId, user.companyId, accessible.rows[0].establishment_id])).rows[0] : null;
    if (item.teamId && !team) return json(response, 404, { error: 'team_not_found' }, request);
    if (team?.role === 'qai_temporary') return json(response, 400, { error: 'qai_team_air_quality_only' }, request);
    const params = [item.requestNumber, item.requestDate, item.priority, item.status, item.requestingOrg, item.requesterName, item.requesterContact, item.requesterEmail, item.executionLocation, item.serviceCode, item.serviceDescription, item.situation, item.paymentMode, item.budgetClassification, item.standardUnit, item.quantity, Number(price.rows[0].unit_price) * item.quantity, item.sourceDocumentName, team?.name || null, item.technicianName, item.technicianPhone, item.assignedTo, item.dispatchStatus, item.serviceType, price.rows[0].unit_price, price.rows[0].id, team?.id || null, team ? 'manual' : 'automatic', orderId];
    const date = (await pool.query('SELECT CURRENT_DATE::text AS date')).rows[0].date;
    const additionalTeamIds = !team && HU_CORRECTIVE_TYPES.includes(item.serviceType)
      ? await correctiveSupportTeamIds({ companyId: user.companyId, establishmentId: accessible.rows[0].establishment_id, date })
      : [];
    const client = await pool.connect();
    let result;
    let routing = null;
    try {
      await client.query('BEGIN');
      result = await client.query(`UPDATE service_orders o SET request_number=$1, request_date=$2, priority=$3, status=$4, requesting_org=$5, requester_name=$6, requester_contact=$7, requester_email=$8, execution_location=$9, service_code=$10, service_description=$11, situation=$12, payment_mode=$13, budget_classification=$14, standard_unit=$15, quantity=$16, estimated_value=$17, source_document_name=$18, team_name=$19, technician_name=$20, technician_phone=$21, assigned_to=$22, dispatch_status=$23, service_type=$24, unit_price=$25, price_id=$26, team_id=$27, team_assignment_source=$28, checklist_type=$29 WHERE o.id=$30 AND (EXISTS (SELECT 1 FROM establishments e WHERE e.id=o.establishment_id AND e.company_id=$31)
      OR EXISTS (SELECT 1 FROM units u JOIN clients c ON c.id=u.client_id WHERE u.id=o.unit_id AND c.company_id=$31))
      AND ($32::bigint IS NULL OR COALESCE(o.establishment_id,(SELECT establishment_id FROM units WHERE id=o.unit_id))=$32)
      RETURNING o.id, o.request_number`, [...params.slice(0, 28), item.checklistType, orderId, user.companyId, user.establishmentId || null]);
      if (!result.rows[0]) {
        await client.query('ROLLBACK');
        return json(response, 404, { error: 'service_order_not_found' }, request);
      }
      if (!team) {
        routing = ['planned', 'scheduled'].includes(item.status)
          ? await routeOperationalOrder({ companyId: user.companyId, serviceOrderId: orderId, establishmentId: accessible.rows[0].establishment_id, serviceType: item.serviceType, priority: item.priority, additionalTeamIds, assignmentSource: additionalTeamIds.length ? 'automatic_support' : 'automatic', queryable: client })
          : { assigned: false };
        if (!routing.assigned) {
          await client.query('ROLLBACK');
          return json(response, 409, { error: 'team_assignment_required', message: 'A solicitação não foi salva: não foi possível atribuir uma equipe.' }, request);
        }
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    if (HU_CORRECTIVE_TYPES.includes(item.serviceType)) await rebalanceCorrectiveDayTasks({ companyId: user.companyId, date, establishmentId: accessible.rows[0].establishment_id });
    return json(response, 200, { serviceOrder: result.rows[0] }, request);
  }
  if (request.method === 'DELETE' && /^\/service-orders\/\d+$/.test(url.pathname)) {
    const orderId = Number(url.pathname.split('/').pop());
    const params = [orderId, user.companyId];
    const clauses = [`o.id = $1`, `(EXISTS (SELECT 1 FROM establishments e WHERE e.id = o.establishment_id AND e.company_id = $2) OR EXISTS (SELECT 1 FROM units u JOIN clients c ON c.id = u.client_id WHERE u.id = o.unit_id AND c.company_id = $2))`];
    if (!admin(user)) { params.push(user.establishmentId); clauses.push(`COALESCE(o.establishment_id, (SELECT u.establishment_id FROM units u WHERE u.id = o.unit_id)) = $${params.length}`); }
    const result = await pool.query(`DELETE FROM service_orders o WHERE ${clauses.join(' AND ')} RETURNING o.id, o.request_number`, params);
    if (!result.rows[0]) return json(response, 404, { error: 'service_order_not_found' }, request);
    return json(response, 200, { deleted: result.rows[0] }, request);
  }
  if (request.method === 'POST' && ['/service-orders', '/service-orders/uel-import'].includes(url.pathname)) {
    const uelImport = url.pathname === '/service-orders/uel-import';
    const item = input(await readBody(request));
    let uelDecision = null;
    if (uelImport) {
      uelDecision = classifyUelServiceType(item.serviceCode, item.serviceTypeName);
      if (uelDecision.action !== 'import') return json(response, 422, { error: uelDecision.action === 'exception' ? 'uel_service_type_not_supported' : uelDecision.reason, serviceCode: uelDecision.serviceCode || null }, request);
      item.serviceType = uelDecision.serviceType;
      item.status = 'planned';
      item.sourceDocumentName = 'UEL';
      if (!isValidUelDate(item.requestDate)) return json(response, 422, { error: 'uel_request_date_required' }, request);
    }
    if (!item.requestNumber || !item.serviceDescription || !item.executionLocation) return json(response, 400, { error: 'request_number_description_location_required' }, request);
    const requiresEquipment = !uelImport || uelDecision.requiresEquipment;
    let equipment = { rows: [] };
    if (requiresEquipment) {
      if (!item.equipmentIdentifier) return json(response, 400, { error: 'equipment_identifier_required' }, request);
      equipment = await pool.query(`SELECT eq.id, eq.unit_id, COALESCE(eq.establishment_id, u.establishment_id) AS establishment_id FROM equipment eq JOIN units u ON u.id = eq.unit_id JOIN clients c ON c.id = u.client_id WHERE c.company_id = $1 AND ((eq.tag = $2 OR eq.qr_code = $2) OR (eq.tag ~ '^[0-9]+$' AND $2 ~ '^[0-9]+$' AND ltrim(eq.tag, '0') = ltrim($2, '0'))) AND eq.active = true AND ($3::bigint IS NULL OR COALESCE(eq.establishment_id,u.establishment_id)=$3) LIMIT 1`, [user.companyId, item.equipmentIdentifier, user.establishmentId || null]);
      if (!equipment.rows[0]) return json(response, 404, { error: 'equipment_not_found' }, request);
      if (uelImport) item.unitId = equipment.rows[0].unit_id;
      if (!sameEstablishment(user, equipment.rows[0].establishment_id)) return json(response, 404, { error: 'equipment_not_found' }, request);
    } else if (uelImport) {
      item.unitId = null;
    }
    if (!['low', 'normal', 'high', 'urgent'].includes(item.priority)) return json(response, 400, { error: 'invalid_priority' }, request);
    if (!TYPES.includes(item.serviceType)) return json(response, 400, { error: 'billable_service_type_required' }, request);
    const price = await pool.query('SELECT id, unit_price FROM service_prices WHERE company_id=$1 AND service_type=$2 AND active=true', [user.companyId, item.serviceType]);
    if (!price.rows[0]) return json(response, 400, { error: 'active_service_price_required' }, request);
    if (!['planned', 'scheduled'].includes(item.status)) return json(response, 400, { error: 'invalid_initial_status' }, request);
    if (!['pending', 'ready', 'sent'].includes(item.dispatchStatus)) return json(response, 400, { error: 'invalid_dispatch_status' }, request);
    const unit = item.unitId ? await pool.query('SELECT u.id, u.establishment_id FROM units u JOIN clients c ON c.id = u.client_id WHERE u.id = $1 AND c.company_id = $2 AND u.active = true', [item.unitId, user.companyId]) : { rows: [] };
    if (item.unitId && (!unit.rows[0] || !sameEstablishment(user, unit.rows[0].establishment_id))) return json(response, 404, { error: 'unit_not_found' }, request);
    if (item.establishmentId && !sameEstablishment(user, item.establishmentId)) return json(response, 404, { error: 'establishment_not_found' }, request);
    const hintedCode = uelImport ? uelEstablishmentCode(item.uelRequestingOrg || item.requestingOrg) : establishmentHint(item);
    const hinted = hintedCode ? await pool.query('SELECT id FROM establishments WHERE company_id=$1 AND code=$2 AND active=true LIMIT 1', [user.companyId, hintedCode]) : { rows: [] };
    const uelEstablishment = uelImport && hintedCode ? await pool.query('SELECT id, code FROM establishments WHERE company_id=$1 AND code=ANY($2::text[]) AND active=true ORDER BY CASE WHEN code=$3 THEN 0 ELSE 1 END LIMIT 1', [user.companyId, hintedCode === 'AEHU' ? ['AEHU', 'HE'] : ['HU'], hintedCode]) : { rows: [] };
    const establishmentId = uelImport ? uelEstablishment.rows[0]?.id : equipment.rows[0]?.establishment_id || item.establishmentId || unit.rows[0]?.establishment_id || hinted.rows[0]?.id || (admin(user) ? (await pool.query("SELECT id FROM establishments WHERE company_id = $1 AND active = true ORDER BY CASE WHEN code = 'HU' THEN 0 ELSE 1 END, code LIMIT 1", [user.companyId])).rows[0]?.id : user.establishmentId);
    if (!establishmentId) return json(response, 400, { error: 'establishment_required' }, request);
    if (uelImport && equipment.rows[0]?.establishment_id && equipment.rows[0].establishment_id !== establishmentId) return json(response, 422, { error: 'uel_equipment_establishment_mismatch' }, request);
    if (!sameEstablishment(user, establishmentId)) return json(response, 404, { error: 'establishment_not_found' }, request);
    let team = null;
    if (uelImport) {
      if (!hintedCode) return json(response, 422, { error: 'uel_requesting_org_required' }, request);
      const targetNumber = hintedCode === 'HU' ? 3 : 4;
      const candidates = (await pool.query('SELECT id, name, role FROM teams WHERE company_id=$1 AND establishment_id=$2 AND active=true', [user.companyId, establishmentId])).rows.filter((candidate) => matchesUelTeamName(candidate.name, targetNumber));
      if (candidates.length !== 1) return json(response, 409, { error: 'uel_target_team_not_unique', teamNumber: targetNumber }, request);
      team = candidates[0];
      if (team.role === 'qai_temporary') return json(response, 409, { error: 'uel_target_team_invalid' }, request);
    } else if (item.teamId) {
      team = (await pool.query('SELECT id, name, role FROM teams WHERE id = $1 AND company_id = $2 AND establishment_id = $3 AND active = true', [item.teamId, user.companyId, establishmentId])).rows[0];
      if (!team) return json(response, 404, { error: 'team_not_found' }, request);
      if (team.role === 'qai_temporary') return json(response, 400, { error: 'qai_team_air_quality_only' }, request);
    }
    const values = [item.unitId, establishmentId, equipment.rows[0]?.id || null, team?.id || null, item.requestNumber, item.requestDate, item.priority, item.status, item.requestingOrg, item.requesterName, item.requesterContact, item.requesterEmail, item.executionLocation, item.serviceCode, item.serviceDescription, item.situation, item.paymentMode, item.budgetClassification, item.standardUnit, item.quantity, Number(price.rows[0].unit_price) * item.quantity, item.sourceDocumentName, team?.name || null, item.technicianName, item.technicianPhone, item.assignedTo, item.dispatchStatus, item.serviceType, price.rows[0].unit_price, price.rows[0].id, uelImport ? 'automatic' : team ? 'manual' : 'automatic', item.checklistType];
    const date = (await pool.query('SELECT CURRENT_DATE::text AS date')).rows[0].date;
    const additionalTeamIds = HU_CORRECTIVE_TYPES.includes(item.serviceType)
      ? await correctiveSupportTeamIds({ companyId: user.companyId, establishmentId, date })
      : [];
    const client = await pool.connect();
    let result;
    let routing = null;
    try {
      await client.query('BEGIN');
      if (uelImport) {
        const year = item.requestDate.slice(0, 4);
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [`uel:${user.companyId}:${establishmentId}`, `${item.requestNumber}:${year}`]);
        const duplicate = await client.query("SELECT id, request_number FROM service_orders WHERE establishment_id=$1 AND request_number=$2 AND EXTRACT(YEAR FROM request_date)=EXTRACT(YEAR FROM $3::date) LIMIT 1", [establishmentId, item.requestNumber, item.requestDate]);
        if (duplicate.rows[0]) {
          await client.query('ROLLBACK');
          return json(response, 200, { duplicate: true, existing: duplicate.rows[0] }, request);
        }
      }
      result = await client.query(`INSERT INTO service_orders (unit_id, establishment_id, equipment_id, team_id, request_number, request_date, priority, status, requesting_org, requester_name, requester_contact, requester_email, execution_location, service_code, service_description, situation, payment_mode, budget_classification, standard_unit, quantity, estimated_value, source_document_name, team_name, technician_name, technician_phone, assigned_to, dispatch_status, service_type, unit_price, price_id, team_assignment_source, checklist_type) VALUES (${values.map((_, index) => `$${index + 1}`).join(', ')}) RETURNING id, request_number`, values);
      if (!team) {
        routing = await routeOperationalOrder({ companyId: user.companyId, serviceOrderId: result.rows[0].id, establishmentId, serviceType: item.serviceType, priority: item.priority, additionalTeamIds, assignmentSource: additionalTeamIds.length ? 'automatic_support' : 'automatic', queryable: client });
        if (!routing.assigned) {
          await client.query('ROLLBACK');
          return json(response, 409, { error: 'team_assignment_required', message: 'A solicitação não foi salva: não foi possível atribuir uma equipe.' }, request);
        }
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    if (HU_CORRECTIVE_TYPES.includes(item.serviceType)) await rebalanceCorrectiveDayTasks({ companyId: user.companyId, date, establishmentId });
    const assignedTeam = team ? { id: team.id, name: team.name } : { id: routing.teamId, name: routing.teamName };
    return json(response, 201, { serviceOrder: result.rows[0], assignedTeam }, request);
  }
  return false;
}

module.exports = { handleServiceOrders };
