const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { Readable } = require('node:stream');
const { pool } = require('../src/db');
const { createServer } = require('../src/server');
const { hashPassword, signToken, verifyToken } = require('../src/security');

const companyId = 1;
const hu = { id: '21', code: 'HU' };
const aehu = { id: '22', code: 'AEHU' };
const local = { userId: '5', companyId, role: 'admin_financial', channel: 'web' };
const general = { userId: '6', companyId, role: 'admin', channel: 'web' };
const technician = { userId: '7', companyId, role: 'technician', technicianId: '7', teamId: '8', channel: 'apk' };
const password = 'Senha-teste-123';
const passwordHash = hashPassword(password);

test.before(() => { process.env.API_JWT_SECRET = randomBytes(32).toString('hex'); });

function setup(t) {
  const server = createServer();
  const handle = server.listeners('request')[0];
  const query = t.mock.method(pool, 'query', async (sql, params = []) => {
    if (sql.includes('WHERE u.email')) {
      if (params[0] === 'tecnico@test.local') return { rows: [] };
      const account = params[0] === 'aehu@test.local' ? local : general;
      return { rows: [{ id: account.userId, role: account.role, company_id: companyId, email: params[0],
        email_verified_at: true, password_hash: passwordHash, establishment_code: account === local ? 'AEHU' : null,
        establishment_id: account === local ? aehu.id : null }] };
    }
    if (sql.includes('WHERE lower(t.login)')) {
      return { rows: params[0] === 'tecnico' ? [{ id: '7', company_id: companyId, password_hash: passwordHash, team_id: '8' }] : [] };
    }
    if (sql.includes('WHERE u.id=$1')) {
      const account = params[0] === local.userId ? local : general;
      return { rows: [{ id: account.userId, role: account.role, establishment_id: account === local ? aehu.id : null,
        establishment_code: account === local ? 'AEHU' : null }] };
    }
    if (sql.includes('SELECT tm.role, tm.establishment_id')) return { rows: [{ role: 'general', establishment_id: aehu.id }] };
    if (sql.includes('ORDER BY e.code') && sql.includes('FROM establishments e WHERE')) {
      return { rows: params.length === 1 ? [hu, aehu] : [hu, aehu].filter((item) => item.id === params[1]) };
    }
    if (sql.includes('AS "storageName"')) return { rows: [] };
    if (sql.includes('UPDATE equipment eq SET criticality')) {
      const establishment = params[0] === 41 ? hu : aehu;
      return { rows: params[3] == null || params[3] === establishment.id ? [{ id: params[0] }] : [] };
    }
    if (sql.includes('UPDATE service_orders o') || sql.includes('UPDATE agenda_services ag')) {
      const establishment = params[0] === 41 ? hu : aehu;
      return { rows: params[3] == null || params[3] === establishment.id ? [{ id: params[0] }] : [] };
    }
    if (sql.includes('FROM equipment eq') && sql.includes('eq.qr_code')) return { rows: [{ establishment_code: 'AEHU' }] };
    throw new Error('Consulta fora do cenário de teste');
  });
  let client = 0;
  async function request(url, { method = 'GET', identity, body } = {}) {
    const req = Readable.from(body ? [JSON.stringify(body)] : []);
    Object.assign(req, { url, method, socket: { remoteAddress: String(++client) },
      headers: identity ? { authorization: `Bearer ${signToken(identity)}` } : {} });
    const res = {
      setHeader() {},
      writeHead(status) { this.status = status; },
      end(value) { this.body = value ? JSON.parse(value) : null; },
    };
    await handle(req, res);
    return res;
  }
  return { request, query };
}

test('login web é reservado aos dois administradores e login do APK ao técnico', async (t) => {
  const { request } = setup(t);
  const post = (url, body) => request(url, { method: 'POST', body: { ...body, password } });
  for (const email of ['hu@test.local', 'aehu@test.local']) {
    const web = await post('/auth/web-login', { email });
    assert.equal(web.status, 200);
    assert.equal(verifyToken(web.body.token).channel, 'web');
    assert.equal((await post('/app/login', { login: email })).status, 401);
  }
  const apk = await post('/app/login', { login: 'tecnico' });
  assert.equal(apk.status, 200);
  assert.equal(verifyToken(apk.body.token).channel, 'apk');
  assert.equal((await post('/auth/login', { email: 'tecnico@test.local' })).status, 401);
});

test('API bloqueia tokens cruzados e tokens administrativos antigos', async (t) => {
  const { request } = setup(t);
  assert.equal((await request('/app/equipment', { identity: general })).status, 401);
  assert.equal((await request('/app/equipment', { identity: local })).status, 401);
  assert.equal((await request('/equipment', { identity: technician })).status, 401);
  assert.equal((await request('/equipment', { identity: { ...general, channel: undefined } })).status, 401);
  assert.equal((await request('/app/equipment', { identity: technician })).status, 200);
});

test('Administrador HU vê as duas unidades e Administrador AEHU só opera no AEHU', async (t) => {
  const { request, query } = setup(t);
  assert.deepEqual((await request('/establishments', { identity: general })).body.establishments, [hu, aehu]);
  assert.deepEqual((await request('/establishments', { identity: local })).body.establishments, [aehu]);
  const classify = (id, identity) => request(`/agenda/classification/${id}`, { method: 'POST', identity, body: { criticality: 'ALTA' } });
  assert.equal((await classify(41, local)).status, 404);
  assert.equal((await classify(42, local)).status, 200);
  assert.equal((await classify(41, general)).status, 200);
  const complete = (id, source) => request(`/agenda/services/${id}/complete?source=${source}`, { method: 'POST', identity: local });
  assert.equal((await complete(41, 'agenda')).status, 404);
  assert.equal((await complete(42, 'service_order')).status, 200);
  assert.ok(query.mock.calls.some(({ arguments: [sql, params] }) => sql.includes('COALESCE(o.establishment_id') && params?.[3] === aehu.id));
  assert.equal((await request('/pmoc/preview?establishment=HU', { identity: local })).status, 403);
  assert.equal((await request('/evidence-files/ABCD2345/42')).status, 401);
  assert.equal((await request('/evidence-files/ABCD2345/42', { identity: local })).status, 404);
});
