const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../src/server');
const { pool } = require('../src/db');
const { hashPassword } = require('../src/security');

function fmt(date) { return date.toISOString().slice(0, 10); }

function weekStart() {
  const now = new Date();
  const mondayOffset = (now.getDay() + 6) % 7; // segunda-feira = 0
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset);
}

async function seed() {
  const suffix = Date.now() + Math.floor(Math.random() * 10000);
  const company = await pool.query(`INSERT INTO companies (legal_name, document) VALUES ($1, $2) RETURNING id`, [`Empresa Resumo ${suffix}`, `RS-${suffix}`]);
  const companyId = company.rows[0].id;
  const client = await pool.query(`INSERT INTO clients (company_id, name, document) VALUES ($1, 'Cliente Resumo', $2) RETURNING id`, [companyId, `RS-CLIENT-${suffix}`]);
  const clientId = client.rows[0].id;
  const hu = await pool.query(`INSERT INTO establishments (company_id, code, name) VALUES ($1, 'HU', 'Hospital Universitário') RETURNING id`, [companyId]);
  const huId = hu.rows[0].id;
  const unit = await pool.query(`INSERT INTO units (client_id, establishment_id, name, address_line, city, state) VALUES ($1, $2, 'HU Resumo', 'Rua A', 'Londrina', 'PR') RETURNING id`, [clientId, huId]);
  const unitId = unit.rows[0].id;
  const equipment = await pool.query(`INSERT INTO equipment (unit_id, tag) VALUES ($1, $2) RETURNING id`, [unitId, `RS-EQ-${suffix}`]);
  const equipmentId = equipment.rows[0].id;
  const team = await pool.query(`INSERT INTO teams (company_id, establishment_id, name, capacity_minutes, role, sort) VALUES ($1, $2, 'Equipe 1', 480, 'filter', 1) RETURNING id`, [companyId, huId]);
  const teamId = team.rows[0].id;
  await pool.query(`INSERT INTO users (company_id, full_name, email, role, password_hash, email_verified_at) VALUES ($1, 'Admin', $2, 'admin', $3, now())`, [companyId, `admin-rs-${suffix}@test.local`, hashPassword('SenhaTeste123')]);

  const start = weekStart();
  // 2 concluídas + 1 agendada; pendências por chuva/capacidade ficam fora da meta.
  await pool.query(`INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for, completed_at) VALUES ($1, $2, 'filter_cleaning', 'completed', $3, now()), ($1, $2, 'hygienization', 'completed', $3, now()), ($1, $2, 'filter_cleaning', 'scheduled', $3, NULL), ($1, $2, 'condenser_cleaning', 'pending_weather', $3, NULL), ($1, $2, 'condenser_cleaning', 'pending_capacity', $3, NULL)`, [equipmentId, teamId, fmt(start)]);

  const yesterday = fmt(new Date(Date.now() - 24 * 60 * 60 * 1000));
  // 1 pendente, 1 atrasada, 1 em andamento, 1 concluída, 1 cancelada (ignorada).
  await pool.query(`INSERT INTO service_orders (establishment_id, request_number, status, scheduled_for, started_at, completed_at) VALUES
    ($1, $2, 'planned', NULL, NULL, NULL),
    ($1, $3, 'planned', $4, NULL, NULL),
    ($1, $5, 'in_progress', $6, NULL, NULL),
    ($1, $7, 'completed', $8, now(), now()),
    ($1, $9, 'cancelled', NULL, NULL, NULL)`,
    [huId, `RS-OS-1-${suffix}`, `RS-OS-2-${suffix}`, yesterday, `RS-OS-3-${suffix}`, fmt(start), `RS-OS-4-${suffix}`, fmt(start), `RS-OS-5-${suffix}`]);

  return { companyId, suffix, teamId, huId, unitId, equipmentId, adminEmail: `admin-rs-${suffix}@test.local` };
}

async function cleanup(fixture) {
  await pool.query(`DELETE FROM service_orders WHERE establishment_id = $1`, [fixture.huId]);
  await pool.query(`DELETE FROM agenda_services WHERE team_id = $1`, [fixture.teamId]);
  await pool.query(`DELETE FROM equipment WHERE id = $1`, [fixture.equipmentId]);
  await pool.query(`DELETE FROM users WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM teams WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM units WHERE id = $1`, [fixture.unitId]);
  await pool.query(`DELETE FROM clients WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM establishments WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM companies WHERE id = $1`, [fixture.companyId]);
}

async function login(base, email, password) {
  const response = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const body = await response.json();
  return body.token;
}

test('GET /dashboard/summary retorna realizadas por equipe e situação das O.S.', async (t) => {
  const fixture = await seed();
  const server = createServer();
  t.after(async () => {
    await cleanup(fixture);
    await new Promise((resolve) => server.close(resolve));
  });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const token = await login(base, fixture.adminEmail, 'SenhaTeste123');

  const response = await fetch(`${base}/dashboard/summary`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.period, 'week');
  assert.ok(body.updatedAt);
  assert.equal(body.teams.length, 1);
  assert.equal(body.teams[0].name, 'Equipe 1');
  assert.equal(body.teams[0].realizadas, 2);
  assert.equal(body.teams[0].meta, 3);
  assert.equal(body.teams[0].percent, 67);
  assert.deepEqual(body.os, { pendentes: 1, atrasadas: 1, emAndamento: 1, concluidas: 1 });
});

test('GET /dashboard/summary inclui todas as atribuições, fora da semana e do mês', async (t) => {
  const fixture = await seed();
  const server = createServer();
  t.after(async () => {
    await cleanup(fixture);
    await new Promise((resolve) => server.close(resolve));
  });
  await pool.query('UPDATE agenda_services SET scheduled_for = current_date WHERE team_id = $1', [fixture.teamId]);
  await pool.query(`INSERT INTO service_orders
    (establishment_id, team_id, request_number, status, scheduled_for, completed_at) VALUES
    ($1, $2, 'ALL-OLD', 'planned', current_date - interval '2 months', NULL),
    ($1, $2, 'ALL-FUTURE', 'scheduled', current_date + interval '2 months', NULL),
    ($1, $2, 'ALL-RUN', 'in_progress', current_date - interval '2 months', NULL),
    ($1, $2, 'ALL-DONE', 'completed', current_date - interval '2 months', current_date - interval '2 months'),
    ($1, $2, 'ALL-CANCEL', 'cancelled', current_date - interval '2 months', NULL)`,
  [fixture.huId, fixture.teamId]);
  await pool.query(`INSERT INTO agenda_services
    (equipment_id, team_id, service_type, status, scheduled_for, completed_at) VALUES
    ($1, $2, 'filter_cleaning', 'completed', current_date - interval '2 months', current_date - interval '2 months'),
    ($1, $2, 'hygienization', 'scheduled', current_date + interval '2 months', NULL)`,
  [fixture.equipmentId, fixture.teamId]);
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const token = await login(base, fixture.adminEmail, 'SenhaTeste123');
  for (const period of ['week', 'month']) {
    const response = await fetch(`${base}/dashboard/summary?period=${period}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.teams[0].meta, 9);
    assert.equal(body.teams[0].realizadas, 4);
    assert.equal(body.teams[0].percent, 44);
    assert.equal(body.teams[0].emExecucao, 1);
    assert.equal(body.teams[0].atrasados, 2);
    assert.deepEqual(body.totals, { atribuidos: 9, concluidos: 4, emExecucao: 1, atrasados: 2 });
    assert.equal(body.os.concluidas, 1);
  }
});

test('GET /dashboard/summary exige autenticação', async (t) => {
  const server = createServer();
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.listen(0, resolve));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/dashboard/summary`);
  assert.equal(response.status, 401);
});

test('GET /dashboard/summary avisa admin após 3 chamados da mesma máquina em 90 dias', async (t) => {
  const fixture = await seed();
  const server = createServer();
  t.after(async () => {
    await cleanup(fixture);
    await new Promise((resolve) => server.close(resolve));
  });
  await pool.query(`INSERT INTO service_orders (establishment_id, equipment_id, request_number, request_date, status) VALUES
    ($1, $2, 'REC-1', current_date - 89, 'completed'),
    ($1, $2, 'REC-2', current_date - 20, 'planned'),
    ($1, $2, 'REC-3', current_date, 'in_progress'),
    ($1, $2, 'REC-OLD', current_date - 90, 'completed'),
    ($1, $2, 'REC-CANCEL', current_date, 'cancelled')`, [fixture.huId, fixture.equipmentId]);
  await new Promise((resolve) => server.listen(0, resolve));
  const token = await login(`http://127.0.0.1:${server.address().port}`, fixture.adminEmail, 'SenhaTeste123');
  const response = await fetch(`http://127.0.0.1:${server.address().port}/dashboard/summary`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.repeatedCalls.length, 1);
  assert.equal(body.repeatedCalls[0].equipmentId, fixture.equipmentId);
  assert.equal(body.repeatedCalls[0].callCount, 3);
});
