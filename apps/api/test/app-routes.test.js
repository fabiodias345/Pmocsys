const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../src/server');
const { pool } = require('../src/db');
const { hashPassword } = require('../src/security');

const DATE = '2026-09-14';

async function seed() {
  const suffix = Date.now() + Math.floor(Math.random() * 10000);
  const company = await pool.query(`INSERT INTO companies (legal_name, document) VALUES ($1, $2) RETURNING id`, [`Empresa APK ${suffix}`, `APK-${suffix}`]);
  const companyId = company.rows[0].id;
  const client = await pool.query(`INSERT INTO clients (company_id, name, document) VALUES ($1, 'Cliente APK', $2) RETURNING id`, [companyId, `APK-CLIENT-${suffix}`]);
  const clientId = client.rows[0].id;
  const hu = await pool.query(`INSERT INTO establishments (company_id, code, name) VALUES ($1, 'HU', 'Hospital Universitário') RETURNING id`, [companyId]);
  const huId = hu.rows[0].id;
  const unitHu = await pool.query(`INSERT INTO units (client_id, establishment_id, name, address_line, city, state) VALUES ($1, $2, 'HU APK', 'Rua A', 'Londrina', 'PR') RETURNING id`, [clientId, huId]);
  const unitHuId = unitHu.rows[0].id;
  const eq = [];
  for (let i = 1; i <= 3; i++) {
    const result = await pool.query(`INSERT INTO equipment (unit_id, establishment_id, tag, model, criticality, sector) VALUES ($1, $2, $3, 'Split', $4, 'UTI') RETURNING id`, [unitHuId, huId, `APK-${suffix}-${i}`, i === 1 ? 'ALTA' : 'BAIXA']);
    eq.push({ id: result.rows[0].id });
  }
  // Equipe de filtro + equipe de higienização
  const teamFilter = await pool.query(`INSERT INTO teams (company_id, establishment_id, name, capacity_minutes, role) VALUES ($1, $2, 'Equipe Filtro', 480, 'filter') RETURNING id`, [companyId, huId]);
  const teamHygiene = await pool.query(`INSERT INTO teams (company_id, establishment_id, name, capacity_minutes, role) VALUES ($1, $2, 'Equipe Hig', 480, 'hygienization') RETURNING id`, [companyId, huId]);
  const teamFilterId = teamFilter.rows[0].id;
  const teamHygieneId = teamHygiene.rows[0].id;
  // Técnico vinculado à equipe de filtro
  const tech = await pool.query(`INSERT INTO technicians (company_id, full_name, login, password_hash, email, phone) VALUES ($1, 'Técnico APK', $2, $3, $4, $5) RETURNING id`, [companyId, `tech-apk-${suffix}`, hashPassword('Senha123'), `tech-${suffix}@test.local`, '(43) 99999-0000']);
  const techId = tech.rows[0].id;
  // Auxiliar vinculado à equipe de filtro
  const assistant = await pool.query(`INSERT INTO assistants (company_id, full_name, phone) VALUES ($1, 'Auxiliar APK', '(43) 88888-0000') RETURNING id`, [companyId]);
  const assistantId = assistant.rows[0].id;
  await pool.query(`INSERT INTO team_compositions (team_id, technician_id, assistant_id) VALUES ($1, $2, $3)`, [teamFilterId, techId, assistantId]);
  // Seed checklist de filtro
  const def = await pool.query(`INSERT INTO service_checklist_defs (company_id, service_type, equipment_type, version) VALUES ($1, 'filter_cleaning', '*', 1) RETURNING id`, [companyId]);
  await pool.query(`INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required) VALUES ($1, 1, 'Filtro OK?', 'yes_no', true)`, [def.rows[0].id]);
  await pool.query(`INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required) VALUES ($1, 2, 'Foto', 'photo', true)`, [def.rows[0].id]);
  // Admin
  await pool.query(`INSERT INTO users (company_id, full_name, email, role, password_hash, email_verified_at) VALUES ($1, 'Admin', $2, 'admin', $3, now())`, [companyId, `admin-apk-${suffix}@test.local`, hashPassword('Senha123')]);
  return { companyId, suffix, unitHuId, eq, teamFilterId, teamHygieneId, techId, adminEmail: `admin-apk-${suffix}@test.local`, techLogin: `tech-apk-${suffix}`, huId };
}

async function cleanup(fixture) {
  await pool.query(`DELETE FROM service_orders WHERE unit_id = $1`, [fixture.unitHuId]);
  await pool.query(`DELETE FROM pmoc_records WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM agenda_services WHERE equipment_id IN (SELECT id FROM equipment WHERE unit_id = $1)`, [fixture.unitHuId]);
  await pool.query(`DELETE FROM service_checklist_fields WHERE checklist_id IN (SELECT id FROM service_checklist_defs WHERE company_id = $1)`, [fixture.companyId]);
  await pool.query(`DELETE FROM service_checklist_defs WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM team_compositions WHERE team_id IN (SELECT id FROM teams WHERE company_id = $1)`, [fixture.companyId]);
  await pool.query(`DELETE FROM users WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM technicians WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM assistants WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM teams WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM equipment WHERE unit_id = $1`, [fixture.unitHuId]);
  await pool.query(`DELETE FROM units WHERE id = $1`, [fixture.unitHuId]);
  await pool.query(`DELETE FROM clients WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM establishments WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM companies WHERE id = $1`, [fixture.companyId]);
}

async function start(t, fixture) {
  const server = createServer();
  t.after(async () => {
    await cleanup(fixture);
    await new Promise((resolve) => server.close(resolve));
  });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, port: server.address().port };
}

async function appLogin(base, login, password) {
  const res = await fetch(`${base}/app/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ login, password }),
  });
  return { status: res.status, ...(await res.json()) };
}

async function appApi(base, token, path, method = 'GET', body = null) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, ...(await res.json()) };
}

test('app login: técnico loga e recebe token com team_id', async (t) => {
  const fixture = await seed();
  const { base } = await start(t, fixture);
  const result = await appLogin(base, fixture.techLogin, 'Senha123');
  assert.equal(result.status, 200);
  assert.ok(result.token);
  assert.equal(result.team.id, fixture.teamFilterId);
  assert.equal(result.technician.name, 'Técnico APK');
});

test('app login: credenciais inválidas retornam 401', async (t) => {
  const fixture = await seed();
  const { base } = await start(t, fixture);
  const result = await appLogin(base, fixture.techLogin, 'errada');
  assert.equal(result.status, 401);
  assert.equal(result.error, 'invalid_credentials');
});

test('app equipment: técnico recebe a frota do estabelecimento da equipe', async (t) => {
  const fixture = await seed();
  const { base } = await start(t, fixture);
  const login = await appLogin(base, fixture.techLogin, 'Senha123');
  const equipment = await appApi(base, login.token, '/app/equipment');

  assert.equal(equipment.status, 200);
  assert.equal(equipment.equipment.length, 3);
  assert.equal(equipment.equipment[0].model, 'Split');
  assert.equal(equipment.equipment[0].establishment_code, 'HU');
});

test('app route: retorna rota do dia com ordens e checklists', async (t) => {
  const fixture = await seed();
  const { base } = await start(t, fixture);
  // Cria 2 ordens de agenda para a equipe de filtro
  await pool.query(`INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for) VALUES ($1, $2, 'filter_cleaning', 'scheduled', $3), ($4, $2, 'filter_cleaning', 'scheduled', $3)`, [fixture.eq[0].id, fixture.teamFilterId, DATE, fixture.eq[1].id]);
  const login = await appLogin(base, fixture.techLogin, 'Senha123');
  const route = await appApi(base, login.token, `/app/route?date=${DATE}`);
  assert.equal(route.status, 200);
  assert.equal(route.date, DATE);
  assert.equal(route.orders.length, 2);
  assert.equal(route.checklists.length, 1);
  assert.equal(route.checklists[0].service_type, 'filter_cleaning');
  assert.equal(route.checklists[0].fields.length, 2);
  assert.equal(route.team.id, fixture.teamFilterId);
  assert.ok(route.technician.id);
});

test('app route: inclui a descriÃ§Ã£o da ordem corretiva', async (t) => {
  const fixture = await seed();
  const { base } = await start(t, fixture);
  await pool.query(`INSERT INTO service_orders (unit_id, equipment_id, team_id, request_number, service_type, service_description, execution_location, status, scheduled_for) VALUES ($1, $2, $3, $4, 'corrective', 'Equipamento sem refrigeraÃ§Ã£o', 'CME', 'scheduled', $5)`, [fixture.unitHuId, fixture.eq[0].id, fixture.teamFilterId, `OS-${fixture.suffix}`, DATE]);
  const login = await appLogin(base, fixture.techLogin, 'Senha123');
  const route = await appApi(base, login.token, `/app/route?date=${DATE}`);

  assert.equal(route.status, 200);
  assert.equal(route.orders[0].serviceDescription, 'Equipamento sem refrigeraÃ§Ã£o');
});

test('app sync: sincroniza registros concluídos e cria pmoc_records', async (t) => {
  const fixture = await seed();
  const { base } = await start(t, fixture);
  await pool.query(`INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for) VALUES ($1, $2, 'filter_cleaning', 'scheduled', $3)`, [fixture.eq[0].id, fixture.teamFilterId, DATE]);
  const login = await appLogin(base, fixture.techLogin, 'Senha123');
  const route = await appApi(base, login.token, `/app/route?date=${DATE}`);
  const orderId = route.orders[0].id;
  const sync = await appApi(base, login.token, '/app/sync', 'POST', {
    records: [{
      orderId,
      equipmentId: fixture.eq[0].id,
      serviceType: 'filter_cleaning',
      startedAt: `${DATE}T08:00:00Z`,
      completedAt: `${DATE}T08:20:00Z`,
      gps: { lat: -23.3, lng: -51.2, accuracy: 10 },
      checklistAnswers: [{ fieldId: 1, value: true }, { fieldId: 2, value: 'base64...' }],
      photos: [{ data: 'foto1', hash: 'abc' }],
      signature: 'assinatura-base64',
    }],
  });
  assert.equal(sync.status, 200);
  assert.equal(sync.synced, 1);
  assert.equal(sync.rejected, 0);
  // Verifica pmoc_records criado
  const records = await pool.query(`SELECT * FROM pmoc_records WHERE source_type = 'app' AND source_id = $1`, [orderId]);
  assert.equal(records.rows.length, 1);
  assert.ok(records.rows[0].record_hash);
  assert.ok(records.rows[0].details);
  assert.equal(records.rows[0].details.team_id, String(fixture.teamFilterId));
  assert.equal(records.rows[0].details.technician_id, String(login.technician.id));
});

test('app profile-status: retorna campos faltantes e necessidade de rechecagem', async (t) => {
  const fixture = await seed();
  const { base } = await start(t, fixture);
  const login = await appLogin(base, fixture.techLogin, 'Senha123');
  const status = await appApi(base, login.token, '/app/profile-status');
  assert.equal(status.status, 200);
  assert.equal(status.complete, false);
  assert.ok(status.missing.includes('photo') || status.missing.includes('phone'));
  assert.equal(status.needsRecheck, true);
});

test('app profile-photo: envia foto de identificação e completa o cadastro', async (t) => {
  const fixture = await seed();
  const { base } = await start(t, fixture);
  const login = await appLogin(base, fixture.techLogin, 'Senha123');
  // Foto 1x1 PNG (68 bytes) em data URL
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const result = await appApi(base, login.token, '/app/profile-photo', 'POST', { photoData: `data:image/png;base64,${png}` });
  assert.equal(result.status, 200);
  assert.equal(result.updated, true);
  const status = await appApi(base, login.token, '/app/profile-status');
  assert.equal(status.status, 200);
  assert.ok(!status.missing.includes('photo'));
});

test('app profile-photo: rejeita payload inválido', async (t) => {
  const fixture = await seed();
  const { base } = await start(t, fixture);
  const login = await appLogin(base, fixture.techLogin, 'Senha123');
  const result = await appApi(base, login.token, '/app/profile-photo', 'POST', { photoData: 'nao-e-uma-foto' });
  assert.equal(result.status, 400);
  assert.equal(result.error, 'invalid_photo');
});

test('app routes: sem token retorna 401 (exceto login)', async (t) => {
  const fixture = await seed();
  const { base } = await start(t, fixture);
  const res = await fetch(`${base}/app/route?date=${DATE}`);
  assert.equal(res.status, 401);
});
