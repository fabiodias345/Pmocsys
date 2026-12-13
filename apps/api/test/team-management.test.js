const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../src/server');
const { pool } = require('../src/db');
const { hashPassword } = require('../src/security');

async function seed() {
  const suffix = Date.now() + Math.floor(Math.random() * 10000);
  const company = await pool.query(`INSERT INTO companies (legal_name, document) VALUES ($1, $2) RETURNING id`, [`Empresa Equipes ${suffix}`, `EQ-${suffix}`]);
  const companyId = company.rows[0].id;
  const client = await pool.query(`INSERT INTO clients (company_id, name, document) VALUES ($1, 'Cliente Equipes', $2) RETURNING id`, [companyId, `EQ-CLIENT-${suffix}`]);
  const clientId = client.rows[0].id;
  const hu = await pool.query(`INSERT INTO establishments (company_id, code, name) VALUES ($1, 'HU', 'Hospital Universitário') RETURNING id`, [companyId]);
  const huId = hu.rows[0].id;
  const unit = await pool.query(`INSERT INTO units (client_id, establishment_id, name, address_line, city, state) VALUES ($1, $2, 'HU Equipes', 'Rua A', 'Londrina', 'PR') RETURNING id`, [clientId, huId]);
  const unitId = unit.rows[0].id;
  const team = await pool.query(`INSERT INTO teams (company_id, establishment_id, name, capacity_minutes, role) VALUES ($1, $2, 'Equipe 1', 480, 'filter') RETURNING id`, [companyId, huId]);
  const teamId = team.rows[0].id;
  const tech = await pool.query(`INSERT INTO technicians (company_id, full_name, login, password_hash, email, phone) VALUES ($1, 'Técnico Original', $2, $3, $4, $5) RETURNING id`, [companyId, `tech-eq-${suffix}`, hashPassword('Senha123'), `tech-${suffix}@test.local`, '(43) 99999-0000']);
  const techId = Number(tech.rows[0].id);
  const assistant = await pool.query(`INSERT INTO assistants (company_id, full_name, phone) VALUES ($1, 'Auxiliar Original', '(43) 88888-0000') RETURNING id`, [companyId]);
  const assistantId = Number(assistant.rows[0].id);
  await pool.query(`INSERT INTO team_compositions (team_id, technician_id, assistant_id) VALUES ($1, $2, $3)`, [teamId, techId, assistantId]);
  await pool.query(`INSERT INTO users (company_id, full_name, email, role, password_hash, email_verified_at) VALUES ($1, 'Admin', $2, 'admin', $3, now())`, [companyId, `admin-eq-${suffix}@test.local`, hashPassword('SenhaTeste123')]);
  const aehu = await pool.query("INSERT INTO establishments (company_id,code,name) VALUES ($1,'AEHU','AEHU') RETURNING id", [companyId]);
  await pool.query(`INSERT INTO users (company_id, full_name, email, role, password_hash, email_verified_at, establishment_id) VALUES ($1, 'Administrador AEHU', $2, 'admin_financial', $3, now(), $4)`, [companyId, `fin-eq-${suffix}@test.local`, hashPassword('SenhaTeste123'), aehu.rows[0].id]);
  return { companyId, suffix, unitId, teamId, techId, assistantId, huId, adminEmail: `admin-eq-${suffix}@test.local`, financialEmail: `fin-eq-${suffix}@test.local` };
}

async function cleanup(fixture) {
  await pool.query(`DELETE FROM team_compositions WHERE team_id = $1`, [fixture.teamId]);
  await pool.query(`DELETE FROM users WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM technicians WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM assistants WHERE company_id = $1`, [fixture.companyId]);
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

async function start(t, fixture) {
  const server = createServer();
  t.after(async () => {
    await cleanup(fixture);
    await new Promise((resolve) => server.close(resolve));
  });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const adminToken = await login(base, fixture.adminEmail, 'SenhaTeste123');
  const financialToken = await login(base, fixture.financialEmail, 'SenhaTeste123');
  return { base, adminToken, financialToken };
}

async function api(base, token, path, method = 'GET', body = null) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, ...data };
}

test('PATCH /technicians/:id edita dados e anexa foto de identificação', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const result = await api(base, adminToken, `/technicians/${fixture.techId}`, 'PATCH', {
    fullName: 'Técnico Editado',
    login: `tech-eq-${fixture.suffix}`,
    email: `tech-editado-${fixture.suffix}@test.local`,
    phone: '(43) 91111-2222',
    photoData: `data:image/png;base64,${png}`,
  });
  assert.equal(result.status, 200);
  assert.equal(result.technician.full_name, 'Técnico Editado');
  assert.equal(result.technician.photo_data, png);
  assert.ok(result.technician.photo_sha256);
  // A tela de equipes lista a foto do técnico.
  const management = await api(base, adminToken, '/team-management');
  const team = management.teams.find((item) => Number(item.technician_id) === fixture.techId);
  assert.equal(team.technician_name, 'Técnico Editado');
  assert.equal(team.technician_photo_data, png);
});

test('DELETE /technicians/:id remove o técnico e o vínculo de equipe', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);
  const result = await api(base, adminToken, `/technicians/${fixture.techId}`, 'DELETE');
  assert.equal(result.status, 200);
  assert.equal(result.deleted, true);
  const again = await api(base, adminToken, `/technicians/${fixture.techId}`, 'DELETE');
  assert.equal(again.status, 404);
  const technicians = await api(base, adminToken, '/technicians');
  assert.ok(!technicians.technicians.some((item) => item.id === fixture.techId));
});

test('POST /technicians/:id/certifications registra NR10 com validade calculada', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);
  const result = await api(base, adminToken, `/technicians/${fixture.techId}/certifications`, 'POST', {
    type: 'NR10',
    completedOn: '2026-09-01',
  });
  assert.equal(result.status, 200);
  assert.equal(result.certification.certification_type, 'NR10');
  assert.equal(result.certification.expires_on.slice(0, 10), '2028-09-01'); // NR10/NR35: +2 anos
  const management = await api(base, adminToken, '/team-management');
  const team = management.teams.find((item) => Number(item.technician_id) === fixture.techId);
  assert.equal(team.certifications.NR10.state, 'valid');
});

test('DELETE /assistants/:id remove o auxiliar e o vínculo de equipe', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);
  const result = await api(base, adminToken, `/assistants/${fixture.assistantId}`, 'DELETE');
  assert.equal(result.status, 200);
  assert.equal(result.deleted, true);
  const again = await api(base, adminToken, `/assistants/${fixture.assistantId}`, 'DELETE');
  assert.equal(again.status, 404);
  const assistants = await api(base, adminToken, '/assistants');
  assert.ok(!assistants.assistants.some((item) => Number(item.id) === fixture.assistantId));
});

test('POST /assistants/:id/certifications registra certificação do auxiliar', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);
  const result = await api(base, adminToken, `/assistants/${fixture.assistantId}/certifications`, 'POST', {
    type: 'NR35',
    completedOn: '2026-09-01',
  });
  assert.equal(result.status, 200);
  const management = await api(base, adminToken, '/team-management');
  const team = management.teams.find((item) => Number(item.assistant_id) === fixture.assistantId);
  assert.equal(team.assistant_certifications.NR35.state, 'valid');
});

test('Administrador AEHU não pode alterar o cadastro compartilhado de técnicos', async (t) => {
  const fixture = await seed();
  const { base, financialToken } = await start(t, fixture);
  const patch = await api(base, financialToken, `/technicians/${fixture.techId}`, 'PATCH', { fullName: 'Inválido', login: `tech-eq-${fixture.suffix}` });
  assert.equal(patch.status, 403);
  const cert = await api(base, financialToken, `/technicians/${fixture.techId}/certifications`, 'POST', { type: 'NR10', completedOn: '2026-09-01' });
  assert.equal(cert.status, 403);
  const remove = await api(base, financialToken, `/technicians/${fixture.techId}`, 'DELETE');
  assert.equal(remove.status, 403);
});
test('DELETE /teams/:id preserva equipe fixa e remove apenas integrantes', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);
  await pool.query('UPDATE teams SET is_fixed=true WHERE id=$1', [fixture.teamId]);
  const fixed = await api(base, adminToken, `/teams/${fixture.teamId}`, 'DELETE');
  assert.equal(fixed.status, 200);
  assert.equal(fixed.teamPreserved, true);
  const saved = (await pool.query('SELECT active FROM teams WHERE id=$1', [fixture.teamId])).rows[0];
  assert.equal(saved.active, true);
  assert.equal((await pool.query('SELECT 1 FROM team_compositions WHERE team_id=$1', [fixture.teamId])).rowCount, 0);

});
test('POST /teams cria laboratório para avaliações de salas', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);
  const result = await api(base, adminToken, '/teams', 'POST', {
    establishmentId: fixture.huId,
    name: 'Laboratório de Avaliações',
    role: 'room_evaluations',
    capacityMinutes: 480,
    responsibleName: 'Maria da Coleta',
    responsibleRg: '1234567',
    responsiblePhone: '(43) 99999-0000',
    responsibleEmail: 'maria.coleta@laboratorio.test',
    nrRequired: false,
  });
  assert.equal(result.status, 201);
  assert.equal(result.team.role, 'room_evaluations');
  assert.equal(result.team.nr_required, false);
  const incomplete = await api(base, adminToken, '/teams', 'POST', { establishmentId: fixture.huId, name: 'Laboratório incompleto', role: 'room_pressure', capacityMinutes: 480 });
  assert.equal(incomplete.status, 400);
  assert.equal(incomplete.error, 'laboratory_responsible_required');
});
