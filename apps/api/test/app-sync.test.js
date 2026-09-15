const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createServer } = require('../src/server');
const { pool } = require('../src/db');
const { hashPassword } = require('../src/security');

test.before(async () => {
  await pool.query(fs.readFileSync('database/migrations/044_app_sync_executions.sql', 'utf8'));
});

async function seed() {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 10000)}`;
  const company = await pool.query(
    'INSERT INTO companies (legal_name, document) VALUES ($1, $2) RETURNING id',
    [`Empresa sync ${suffix}`, `SYNC-${suffix}`],
  );
  const companyId = company.rows[0].id;
  const client = await pool.query(
    'INSERT INTO clients (company_id, name, document) VALUES ($1, $2, $3) RETURNING id',
    [companyId, 'Cliente sync', `CLIENT-${suffix}`],
  );
  const establishment = await pool.query(
    "INSERT INTO establishments (company_id, code, name) VALUES ($1, 'HU', 'Hospital') RETURNING id",
    [companyId],
  );
  const unit = await pool.query(
    "INSERT INTO units (client_id, establishment_id, name, address_line, city, state) VALUES ($1, $2, 'Unidade sync', 'Rua A', 'Londrina', 'PR') RETURNING id",
    [client.rows[0].id, establishment.rows[0].id],
  );
  const equipment = await pool.query(
    "INSERT INTO equipment (unit_id, establishment_id, tag, model, criticality, sector) VALUES ($1, $2, 'SYNC-01', 'Split', 'ALTA', 'UTI') RETURNING id",
    [unit.rows[0].id, establishment.rows[0].id],
  );
  const team = await pool.query(
    "INSERT INTO teams (company_id, establishment_id, name, capacity_minutes, role) VALUES ($1, $2, 'Equipe sync', 480, 'filter') RETURNING id",
    [companyId, establishment.rows[0].id],
  );
  const technician = await pool.query(
    'INSERT INTO technicians (company_id, full_name, login, password_hash, email, phone) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
    [companyId, 'Tecnico sync', `sync-${suffix}`, hashPassword('Senha123'), `sync-${suffix}@test.local`, '(43) 99999-0000'],
  );
  const assistant = await pool.query(
    'INSERT INTO assistants (company_id, full_name, phone) VALUES ($1, $2, $3) RETURNING id',
    [companyId, 'Auxiliar sync', '(43) 98888-0000'],
  );
  await pool.query('INSERT INTO team_compositions (team_id, technician_id, assistant_id) VALUES ($1, $2, $3)', [team.rows[0].id, technician.rows[0].id, assistant.rows[0].id]);
  const orders = await pool.query(
    "INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for) VALUES ($1, $2, 'filter_cleaning', 'scheduled', '2026-09-15'), ($1, $2, 'filter_cleaning', 'scheduled', '2026-09-15') RETURNING id",
    [equipment.rows[0].id, team.rows[0].id],
  );
  return { companyId, clientId: client.rows[0].id, establishmentId: establishment.rows[0].id, unitId: unit.rows[0].id, equipmentId: equipment.rows[0].id, teamId: team.rows[0].id, technicianId: technician.rows[0].id, assistantId: assistant.rows[0].id, login: `sync-${suffix}`, orderId: orders.rows[0].id, secondOrderId: orders.rows[1].id };
}

async function cleanup(fixture) {
  await pool.query('DELETE FROM app_sync_executions WHERE company_id = $1', [fixture.companyId]);
  await pool.query('DELETE FROM pmoc_records WHERE company_id = $1', [fixture.companyId]);
  await pool.query('DELETE FROM agenda_services WHERE id IN ($1, $2)', [fixture.orderId, fixture.secondOrderId]);
  await pool.query('DELETE FROM team_compositions WHERE team_id = $1', [fixture.teamId]);
  await pool.query('DELETE FROM technicians WHERE id = $1', [fixture.technicianId]);
  await pool.query('DELETE FROM assistants WHERE id = $1', [fixture.assistantId]);
  await pool.query('DELETE FROM teams WHERE id = $1', [fixture.teamId]);
  await pool.query('DELETE FROM equipment WHERE id = $1', [fixture.equipmentId]);
  await pool.query('DELETE FROM units WHERE id = $1', [fixture.unitId]);
  await pool.query('DELETE FROM clients WHERE id = $1', [fixture.clientId]);
  await pool.query('DELETE FROM establishments WHERE id = $1', [fixture.establishmentId]);
  await pool.query('DELETE FROM companies WHERE id = $1', [fixture.companyId]);
}

async function appApi(base, token, body) {
  const response = await fetch(`${base}/app/sync`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  return { status: response.status, ...(await response.json()) };
}

test('reenvio do mesmo executionId retorna sucesso sem duplicar PMOC', async (t) => {
  const fixture = await seed();
  const server = createServer();
  t.after(async () => {
    await cleanup(fixture);
    await new Promise((resolve) => server.close(resolve));
  });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const loginResponse = await fetch(`${base}/app/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ login: fixture.login, password: 'Senha123' }),
  });
  const { token } = await loginResponse.json();
  const executionId = `exec-${fixture.companyId}`;
  const record = {
    executionId,
    orderId: fixture.orderId,
    equipmentId: fixture.equipmentId,
    serviceType: 'filter_cleaning',
    startedAt: '2026-09-15T08:00:00Z',
    completedAt: '2026-09-15T08:20:00Z',
    checklistAnswers: [{ fieldId: 1, value: true }],
    photos: [{ data: 'foto' }],
    signature: 'assinatura',
  };

  const first = await appApi(base, token, { records: [record] });
  const second = await appApi(base, token, { records: [record] });
  const reusedForAnotherOrder = await appApi(base, token, {
    records: [{ ...record, orderId: fixture.secondOrderId }],
  });
  const newExecutionForCompletedOrder = await appApi(base, token, {
    records: [{ ...record, executionId: `${executionId}-new` }],
  });

  assert.equal(first.synced, 1);
  assert.equal(second.synced, 1);
  assert.equal(reusedForAnotherOrder.synced, 0);
  assert.equal(reusedForAnotherOrder.rejected, 1);
  assert.equal(reusedForAnotherOrder.results[0].reason, 'execution_order_mismatch');
  assert.equal(newExecutionForCompletedOrder.synced, 0);
  assert.equal(newExecutionForCompletedOrder.rejected, 1);
  assert.equal(newExecutionForCompletedOrder.results[0].reason, 'order_not_found_or_not_yours');
  const records = await pool.query(
    "SELECT id FROM pmoc_records WHERE source_type = 'app' AND source_id = $1",
    [fixture.orderId],
  );
  assert.equal(records.rows.length, 1);
  const executions = await pool.query(
    'SELECT execution_id FROM app_sync_executions WHERE execution_id = $1',
    [executionId],
  );
  assert.equal(executions.rows.length, 1);
});
