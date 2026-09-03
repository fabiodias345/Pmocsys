const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../src/server');
const { pool } = require('../src/db');
const { hashPassword } = require('../src/security');

const DATE = '2026-09-07'; // segunda-feira

async function seed() {
  const suffix = Date.now();
  const company = await pool.query(`INSERT INTO companies (legal_name, document) VALUES ($1, $2) RETURNING id`, [`Empresa Teste ${suffix}`, `TEST-${suffix}`]);
  const companyId = company.rows[0].id;
  const client = await pool.query(`INSERT INTO clients (company_id, name, document) VALUES ($1, 'Cliente Teste', $2) RETURNING id`, [companyId, `TEST-CLIENT-${suffix}`]);
  const clientId = client.rows[0].id;
  const hu = await pool.query(`INSERT INTO establishments (company_id, code, name) VALUES ($1, 'HU', 'Hospital Universitário') RETURNING id`, [companyId]);
  const he = await pool.query(`INSERT INTO establishments (company_id, code, name) VALUES ($1, 'HE', 'Hospital de Especialidade') RETURNING id`, [companyId]);
  const huId = hu.rows[0].id;
  const heId = he.rows[0].id;
  const unitHu = await pool.query(`INSERT INTO units (client_id, establishment_id, name, address_line, city, state) VALUES ($1, $2, 'HU Teste', 'Rua A', 'Londrina', 'PR') RETURNING id`, [clientId, huId]);
  const unitHe = await pool.query(`INSERT INTO units (client_id, establishment_id, name, address_line, city, state) VALUES ($1, $2, 'HE Teste', 'Rua B', 'Londrina', 'PR') RETURNING id`, [clientId, heId]);
  const unitHuId = unitHu.rows[0].id;
  const unitHeId = unitHe.rows[0].id;
  const eq = [];
  for (let i = 1; i <= 4; i++) {
    const result = await pool.query(`INSERT INTO equipment (unit_id, establishment_id, tag, model, criticality, sector) VALUES ($1, $2, $3, 'Split', $4, 'UTI') RETURNING id`, [unitHuId, huId, `F-TEST-${suffix}-${i}`, i === 1 ? 'ALTA' : i === 2 ? 'MEDIA' : 'BAIXA']);
    eq.push({ id: result.rows[0].id, establishment: 'HU' });
  }
  for (let i = 1; i <= 3; i++) {
    const result = await pool.query(`INSERT INTO equipment (unit_id, establishment_id, tag, model, criticality, sector) VALUES ($1, $2, $3, 'Split', 'MEDIA', 'Enfermaria') RETURNING id`, [unitHeId, heId, `E-TEST-${suffix}-${i}`]);
    eq.push({ id: result.rows[0].id, establishment: 'HE' });
  }
  const teamHu = await pool.query(`INSERT INTO teams (company_id, establishment_id, name, capacity_minutes) VALUES ($1, $2, 'Equipe 1', 480) RETURNING id`, [companyId, huId]);
  const teamHe = await pool.query(`INSERT INTO teams (company_id, establishment_id, name, capacity_minutes) VALUES ($1, $2, 'Equipe 5', 120) RETURNING id`, [companyId, heId]);
  const teamHuId = teamHu.rows[0].id;
  const teamHeId = teamHe.rows[0].id;
  const admin = await pool.query(`INSERT INTO users (company_id, full_name, email, role, password_hash) VALUES ($1, 'Admin Teste', $2, 'admin', $3) RETURNING id`, [companyId, `admin-${suffix}@test.local`, hashPassword('SenhaTeste123')]);
  const tech = await pool.query(`INSERT INTO users (company_id, full_name, email, role, password_hash, establishment_id, team_id) VALUES ($1, 'Tecnico HE', $2, 'technician', $3, $4, $5) RETURNING id`, [companyId, `tech-${suffix}@test.local`, hashPassword('SenhaTeste123'), heId, teamHeId]);
  return { companyId, suffix, unitHuId, unitHeId, eq, teamHuId, teamHeId, adminId: admin.rows[0].id, techId: tech.rows[0].id, adminEmail: `admin-${suffix}@test.local`, techEmail: `tech-${suffix}@test.local`, huId, heId };
}

async function cleanup(fixture) {
  await pool.query(`DELETE FROM agenda_services WHERE equipment_id IN (SELECT id FROM equipment WHERE unit_id IN ($1, $2))`, [fixture.unitHuId, fixture.unitHeId]);
  await pool.query(`DELETE FROM agenda_alerts WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM users WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM teams WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM equipment WHERE unit_id IN ($1, $2)`, [fixture.unitHuId, fixture.unitHeId]);
  await pool.query(`DELETE FROM units WHERE id IN ($1, $2)`, [fixture.unitHuId, fixture.unitHeId]);
  await pool.query(`DELETE FROM clients WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM establishments WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM companies WHERE id = $1`, [fixture.companyId]);
}

async function login(server, email, password) {
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const body = await response.json();
  return body.token;
}

test('fluxo completo da agenda: gerar, concluir, alerta HE e aprovação', async (t) => {
  const fixture = await seed();
  const server = createServer();
  t.after(async () => {
    await cleanup(fixture);
    await new Promise((resolve) => server.close(resolve));
  });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const adminToken = await login(server, fixture.adminEmail, 'SenhaTeste123');
  const techToken = await login(server, fixture.techEmail, 'SenhaTeste123');
  const adminHeaders = { 'content-type': 'application/json', authorization: `Bearer ${adminToken}` };
  const techHeaders = { 'content-type': 'application/json', authorization: `Bearer ${techToken}` };

  // 1. Geração: 4 HU + 3 HE, todas nunca executadas → 7 filtros + higienizações.
  const generate = await fetch(`${base}/agenda/generate`, { method: 'POST', headers: adminHeaders, body: JSON.stringify({ date: DATE }) });
  assert.equal(generate.status, 200);
  const generated = await generate.json();
  assert.ok(generated.teams.length >= 2);
  const allOrders = generated.teams.reduce((acc, team) => acc.concat(team.orders), []);
  assert.ok(allOrders.length >= 7, `esperava ao menos 7 ordens, veio ${allOrders.length}`);
  assert.ok(generated.alert, 'esperava alerta HE (demanda 3 máquinas > 120 min × 60%)');

  // 2. Idempotência: regerar a mesma data não duplica máquina + serviço já agendado.
  const second = await (await fetch(`${base}/agenda/generate`, { method: 'POST', headers: adminHeaders, body: JSON.stringify({ date: DATE }) })).json();
  const secondOrders = second.teams.reduce((acc, team) => acc.concat(team.orders), []);
  const firstKeys = new Set(allOrders.map((order) => `${order.equipmentId}:${order.serviceType}`));
  const duplicateKeys = secondOrders.filter((order) => firstKeys.has(`${order.equipmentId}:${order.serviceType}`));
  assert.equal(duplicateKeys.length, 0, 'regerar a mesma data não pode duplicar serviços já agendados');

  // 3. Concluir uma ordem da equipe HE (técnico do HE só conclui da própria equipe).
  const heTeam = generated.teams.find((team) => team.id === fixture.teamHeId);
  assert.ok(heTeam, 'equipe HE presente na geração');
  const heOrder = heTeam.orders[0];
  assert.ok(heOrder);
  const done = await (await fetch(`${base}/agenda/services/${heOrder.id}/complete`, { method: 'POST', headers: techHeaders })).json();
  assert.deepEqual(done, { completed: true, orderId: String(heOrder.id) });
  const forbidden = await (await fetch(`${base}/agenda/services/${allOrders.find((order) => order.teamId !== fixture.teamHeId).id}/complete`, { method: 'POST', headers: techHeaders })).json();
  assert.equal(forbidden.error, 'order_not_found_or_not_yours');

  // 4. Próximo ciclo: máquina concluída não volta a vencer no dia seguinte.
  const nextDay = await (await fetch(`${base}/agenda/generate`, { method: 'POST', headers: adminHeaders, body: JSON.stringify({ date: '2026-09-08' }) })).json();
  const nextOrders = nextDay.teams.reduce((acc, team) => acc.concat(team.orders), []);
  const redone = nextOrders.filter((order) => order.serviceType === 'hygienization' && order.equipmentId === heOrder.equipmentId);
  assert.equal(redone.length, 0, 'máquina concluída não pode voltar a vencer no dia seguinte');

  // 5. Escopo: técnico do HE vê apenas a própria equipe.
  const techAgenda = await (await fetch(`${base}/agenda?date=${DATE}`, { headers: techHeaders })).json();
  const techTeamIds = [...new Set(techAgenda.orders.map((order) => order.teamId))];
  assert.ok(techTeamIds.every((id) => id === fixture.teamHeId), 'técnico só vê a equipe dele');

  // 6. Aprovação do alerta transfere para a equipe do HU.
  const alerts = await (await fetch(`${base}/agenda/alerts`, { headers: adminHeaders })).json();
  const targetAlert = alerts.alerts.find((alert) => String(alert.targetDate).slice(0, 10) === DATE);
  assert.ok(targetAlert, 'alerta do dia alvo presente');
  const approved = await (await fetch(`${base}/agenda/alerts/${targetAlert.id}/approve`, { method: 'POST', headers: adminHeaders, body: JSON.stringify({ teamId: fixture.teamHuId }) })).json();
  assert.equal(approved.approved, true);
  const afterApprove = await (await fetch(`${base}/agenda/alerts`, { headers: adminHeaders })).json();
  assert.ok(!afterApprove.alerts.some((alert) => alert.targetDate === DATE), 'alerta do dia aprovado some da lista');
});

test('gera agenda rejeita fim de semana', async (t) => {
  const fixture = await seed();
  const server = createServer();
  t.after(async () => {
    await cleanup(fixture);
    await new Promise((resolve) => server.close(resolve));
  });
  await new Promise((resolve) => server.listen(0, resolve));
  const token = await login(server, fixture.adminEmail, 'SenhaTeste123');
  const response = await fetch(`http://127.0.0.1:${server.address().port}/agenda/generate`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ date: '2026-09-06' }) });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.error, 'weekend_not_allowed');
});