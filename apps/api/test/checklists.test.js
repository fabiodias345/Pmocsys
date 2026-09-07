const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../src/server');
const { pool } = require('../src/db');
const { hashPassword } = require('../src/security');

async function seed() {
  const suffix = Date.now() + Math.floor(Math.random() * 10000);
  const company = await pool.query(`INSERT INTO companies (legal_name, document) VALUES ($1, $2) RETURNING id`, [`Empresa Checklist ${suffix}`, `CHK-${suffix}`]);
  const companyId = company.rows[0].id;
  const admin = await pool.query(`INSERT INTO users (company_id, full_name, email, role, password_hash, email_verified_at) VALUES ($1, 'Admin', $2, 'admin', $3, now()) RETURNING id`, [companyId, `admin-${suffix}@test.local`, hashPassword('SenhaTeste123')]);
  const tech = await pool.query(`INSERT INTO users (company_id, full_name, email, role, password_hash, email_verified_at) VALUES ($1, 'Tecnico', $2, 'technician', $3, now()) RETURNING id`, [companyId, `tech-${suffix}@test.local`, hashPassword('SenhaTeste123')]);
  return { companyId, adminId: admin.rows[0].id, techId: tech.rows[0].id, adminEmail: `admin-${suffix}@test.local`, techEmail: `tech-${suffix}@test.local`, suffix };
}

async function cleanup(fixture) {
  await pool.query(`DELETE FROM service_checklist_fields WHERE checklist_id IN (SELECT id FROM service_checklist_defs WHERE company_id = $1)`, [fixture.companyId]);
  await pool.query(`DELETE FROM service_checklist_defs WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM users WHERE company_id = $1`, [fixture.companyId]);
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
  const login = async (email) => (await (await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'SenhaTeste123' }) })).json()).token;
  return { base, adminToken: await login(fixture.adminEmail), techToken: await login(fixture.techEmail) };
}

const headers = (token) => ({ 'content-type': 'application/json', authorization: `Bearer ${token}` });

async function api(base, token, path, method = 'GET', body = null) {
  const response = await fetch(`${base}${path}`, { method, headers: headers(token), body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, ...data };
}

test('checklists: admin cria, técnico lê só ativas, duplicata rejeitada, edição e inativação', async (t) => {
  const fixture = await seed();
  const { base, adminToken, techToken } = await start(t, fixture);

  // 1. Seed global não existe para a empresa nova: lista começa vazia.
  const initial = await api(base, adminToken, '/checklists');
  assert.equal(initial.status, 200);
  assert.equal(initial.checklists.length, 0, 'empresa nova começa sem checklists');

  // 2. Admin cria um checklist com campos variados (faixa numérica, foto, assinatura).
  const created = await api(base, adminToken, '/checklists', 'POST', {
    serviceType: 'hygienization',
    equipmentType: 'Split',
    fields: [
      { label: 'Foto antes', fieldType: 'photo' },
      { label: 'Amperagem', fieldType: 'number', minValue: 0, maxValue: 60, unit: 'A' },
      { label: 'Assinatura do setor', fieldType: 'signature' },
    ],
  });
  assert.equal(created.status, 201);

  // 3. Duplicata (mesmo serviço/equipamento/versão) é rejeitada.
  const duplicate = await api(base, adminToken, '/checklists', 'POST', { serviceType: 'hygienization', equipmentType: 'Split', fields: [{ label: 'x', fieldType: 'yes_no' }] });
  assert.equal(duplicate.status, 409);

  // 4. Técnico lê a lista com campos (payload do app) — e sem ver inativas.
  const techView = await api(base, techToken, '/checklists');
  assert.equal(techView.status, 200);
  assert.equal(techView.checklists.length, 1);
  assert.equal(techView.checklists[0].fields.length, 3);
  const amperagem = techView.checklists[0].fields.find((field) => field.label === 'Amperagem');
  assert.equal(Number(amperagem.min_value), 0);
  assert.equal(Number(amperagem.max_value), 60);
  assert.equal(amperagem.unit, 'A');

  // 5. Campo inválido (tipo desconhecido) é rejeitado.
  const invalid = await api(base, adminToken, '/checklists', 'POST', { serviceType: 'corrective', fields: [{ label: 'x', fieldType: 'quiz' }] });
  assert.equal(invalid.status, 400);

  // 6. Admin edita os campos (substituição completa) e inativa o checklist.
  const defId = techView.checklists[0].id;
  const updated = await api(base, adminToken, `/checklists/${defId}`, 'PUT', { fields: [{ label: 'Campo novo', fieldType: 'yes_no' }] });
  assert.equal(updated.status, 200);
  const afterEdit = await api(base, adminToken, '/checklists');
  assert.equal(afterEdit.checklists[0].fields.length, 1);

  const deactivated = await api(base, adminToken, `/checklists/${defId}`, 'DELETE');
  assert.equal(deactivated.status, 200);
  const techAfter = await api(base, techToken, '/checklists');
  assert.equal(techAfter.checklists.length, 0, 'técnico não vê checklist inativo');
  const adminAfter = await api(base, adminToken, '/checklists');
  assert.equal(adminAfter.checklists.length, 1, 'admin ainda vê o inativo');
});

test('checklists: sem token retorna 401', async (t) => {
  const fixture = await seed();
  const { base } = await start(t, fixture);
  const response = await fetch(`${base}/checklists`);
  assert.equal(response.status, 401);
});
