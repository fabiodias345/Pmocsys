// Dicionário de checklists dinâmicos (Fase 0 do APK): define quais campos o
// app do técnico mostra para cada tipo de serviço × tipo de equipamento.
// Leitura liberada para qualquer usuário autenticado (o app precisa baixar os
// checklists no payload da rota); escrita só para admin web.
const { pool } = require('./db');
const { webAdmin } = require('./access');

function json(response, status, body, request) {
  response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': (['http://localhost:4173','http://127.0.0.1:4173'].includes(request?.headers?.origin) ? request?.headers?.origin : 'http://localhost:4173'), 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' });
  response.end(JSON.stringify(body));
}

async function readBody(request) {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

const SERVICE_TYPES = ['filter_cleaning', 'hygienization', 'corrective', 'duct', 'exhaust', 'pressure', 'air_quality', 'movement'];
const FIELD_TYPES = ['yes_no', 'text', 'number', 'photo', 'signature'];
const num = (value) => (value === '' || value == null ? null : Number(value));
const txt = (value) => String(value ?? '').trim() || null;

const selectDefs = `SELECT d.id, d.service_type, d.equipment_type, d.version, d.active, d.created_at, d.updated_at,
  (SELECT json_agg(f.* ORDER BY f.field_order) FROM (
     SELECT id, field_order, label, field_type, required, min_value, max_value, unit, help_text
     FROM service_checklist_fields WHERE checklist_id = d.id
   ) f) AS fields
  FROM service_checklist_defs d`;

async function handleChecklists(request, response, user, url) {
  try {
    // GET: lista definições com campos (admin vê tudo; técnico vê apenas ativas).
    if (request.method === 'GET' && url.pathname === '/checklists') {
      const activeOnly = !webAdmin(user) ? ' AND d.active = true' : '';
      const result = await pool.query(`${selectDefs} WHERE d.company_id = $1${activeOnly} ORDER BY d.service_type, d.equipment_type, d.version DESC`, [user.companyId]);
      return json(response, 200, { checklists: result.rows }, request);
    }

    if (!webAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);

    // POST: cria definição (service_type + equipment_type + version) com campos.
    if (request.method === 'POST' && url.pathname === '/checklists') {
      const body = await readBody(request);
      const serviceType = txt(body.serviceType);
      const equipmentType = txt(body.equipmentType) || '*';
      const version = num(body.version) || 1;
      if (!SERVICE_TYPES.includes(serviceType)) return json(response, 400, { error: 'invalid_service_type' }, request);
      if (!Array.isArray(body.fields)) return json(response, 400, { error: 'fields_required' }, request);
      const duplicate = await pool.query('SELECT id FROM service_checklist_defs WHERE company_id = $1 AND service_type = $2 AND equipment_type = $3 AND version = $4', [user.companyId, serviceType, equipmentType, version]);
      if (duplicate.rows[0]) return json(response, 409, { error: 'checklist_version_exists' }, request);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const def = await client.query(`INSERT INTO service_checklist_defs (company_id, service_type, equipment_type, version) VALUES ($1, $2, $3, $4) RETURNING id`, [user.companyId, serviceType, equipmentType, version]);
        const defId = def.rows[0].id;
        for (const [index, field] of body.fields.entries()) {
          if (!field.label || !FIELD_TYPES.includes(field.fieldType)) { await client.query('ROLLBACK'); return json(response, 400, { error: `invalid_field_at_${index}` }, request); }
          await client.query(`INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, min_value, max_value, unit, help_text) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`, [defId, index + 1, field.label, field.fieldType, field.required !== false, num(field.minValue), num(field.maxValue), txt(field.unit), txt(field.helpText)]);
        }
        await client.query('COMMIT');
        return json(response, 201, { checklist: { id: defId } }, request);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }

    const defMatch = url.pathname.match(/^\/checklists\/(\d+)$/);
    if (defMatch) {
      const defId = Number(defMatch[1]);
      const owned = await pool.query('SELECT id FROM service_checklist_defs WHERE id = $1 AND company_id = $2', [defId, user.companyId]);
      if (!owned.rows[0]) return json(response, 404, { error: 'checklist_not_found' }, request);

      // PUT: atualiza campos da definição (substitui o conjunto; versiona manualmente
      // se quiser preservar histórico — por padrão edita a versão corrente).
      if (request.method === 'PUT') {
        const body = await readBody(request);
        if (!Array.isArray(body.fields)) return json(response, 400, { error: 'fields_required' }, request);
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          await client.query('DELETE FROM service_checklist_fields WHERE checklist_id = $1', [defId]);
          for (const [index, field] of body.fields.entries()) {
            if (!field.label || !FIELD_TYPES.includes(field.fieldType)) { await client.query('ROLLBACK'); return json(response, 400, { error: `invalid_field_at_${index}` }, request); }
            await client.query(`INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, min_value, max_value, unit, help_text) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`, [defId, index + 1, field.label, field.fieldType, field.required !== false, num(field.minValue), num(field.maxValue), txt(field.unit), txt(field.helpText)]);
          }
          await client.query('UPDATE service_checklist_defs SET updated_at = now() WHERE id = $1', [defId]);
          await client.query('COMMIT');
          return json(response, 200, { updated: true }, request);
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        } finally {
          client.release();
        }
      }

      // DELETE: inativa (soft delete) — checklists usados em serviços históricos
      // não podem sumir para o app/ledger.
      if (request.method === 'DELETE') {
        await pool.query('UPDATE service_checklist_defs SET active = false, updated_at = now() WHERE id = $1', [defId]);
        return json(response, 200, { deactivated: true }, request);
      }
    }

    return json(response, 404, { error: 'not_found' }, request);
  } catch (error) {
    return json(response, 500, { error: 'internal_error' }, request);
  }
}

module.exports = { handleChecklists };
