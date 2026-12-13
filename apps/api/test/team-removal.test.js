const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('../src/db');
const { handleTeamManagement } = require('../src/team-management');

for (const scenario of [{ name: 'remove sem apagar o historico', pending: false, found: true, status: 200 }, { name: 'bloqueia servicos pendentes', pending: true, found: true, status: 409 }, { name: 'recusa equipe fora do escopo', found: false, status: 404 }]) {
  test(`apagar equipe: ${scenario.name}`, async (t) => {
    const statements = [];
    const client = {
      query: async (sql) => {
        statements.push(sql);
        if (sql.startsWith('SELECT t.id')) return { rows: scenario.found ? [{ id: 4, role: 'filter' }] : [] };
        if (sql.startsWith('SELECT 1 FROM agenda_services')) return { rowCount: scenario.pending ? 1 : 0 };
        return { rows: [{ id: 4 }] };
      },
      release() {},
    };
    t.mock.method(pool, 'connect', async () => client);
    const response = { writeHead(status) { this.status = status; }, end(body) { this.body = JSON.parse(body); } };
    await handleTeamManagement({ method: 'DELETE', headers: {} }, response, { role: 'admin_financial', companyId: 1, establishmentId: 22 }, new URL('http://localhost/teams/4'));
    assert.equal(response.status, scenario.status);
    assert.ok(statements[1].includes('t.establishment_id=$3'));
    assert.equal(statements.some((sql) => sql.startsWith('DELETE FROM teams ')), false);
    assert.equal(statements.some((sql) => sql.startsWith('UPDATE agenda_services')), false);
    assert.equal(statements.some((sql) => sql.startsWith('UPDATE teams SET active=false')), scenario.status === 200);
    assert.ok(statements.includes(scenario.status === 200 ? 'COMMIT' : 'ROLLBACK'));
  });
}

test('equipes fixas exibem remover integrantes sem liberar edicao do nome', () => {
  const source = fs.readFileSync(path.join(__dirname, '../../web/equipes.js'), 'utf8');
  const render = source.slice(source.indexOf('function renderTeamActions()'), source.indexOf('function renderPeople()'));
  const cards = [{ append(node) { this.html = node.innerHTML; } }];
  const document = { querySelectorAll: () => cards, createElement: () => ({}) };
  new Function('document', 'teams', `${render}; renderTeamActions();`)(document, [{ id: 4, is_fixed: true, role: 'filter' }]);
  assert.match(cards[0].html, /data-delete-team="4"/);
  assert.match(cards[0].html, /Remover integrantes/);
  assert.doesNotMatch(cards[0].html, /Apagar equipe|data-edit-team/);
});

test('DELETE de equipe fixa limpa apenas integrantes mesmo com servicos pendentes', async (t) => {
  const statements = [];
  const client = { query: async (sql) => { statements.push(sql); return { rows: sql.startsWith('SELECT t.id') ? [{ id: 4, role: 'corrective', is_fixed: true }] : [] }; }, release() {} };
  t.mock.method(pool, 'connect', async () => client);
  const response = { writeHead(status) { this.status = status; }, end(body) { this.body = JSON.parse(body); } };
  await handleTeamManagement({ method: 'DELETE', headers: {} }, response, { role: 'admin', companyId: 1 }, new URL('http://localhost/teams/4'));
  assert.equal(response.status, 200);
  assert.equal(response.body.teamPreserved, true);
  assert.ok(statements.some(sql => sql.startsWith('DELETE FROM team_compositions')));
  assert.ok(statements.includes('COMMIT'));
  assert.equal(statements.some(sql => /UPDATE teams|DELETE FROM technicians|DELETE FROM assistants|DELETE FROM technician_certifications|SELECT 1 FROM agenda_services/.test(sql)), false);
});

test('recuperacao reativa apenas equipes principais fixas da empresa do admin', async (t) => {
  t.mock.method(pool, 'query', async (sql, params) => {
    assert.match(sql, /t.is_fixed=true AND t.active=false/);
    assert.match(sql, /t.company_id=\$1/);
    assert.deepEqual(params, [7]);
    return {rows:[{id:10,name:'Equipe HU 1 - Alfa'},{id:12,name:'Equipe HU 3 - Charlie'}]};
  });
  const response = {writeHead(status){this.status=status;},end(body){this.body=JSON.parse(body);}};
  await handleTeamManagement({method:'POST',headers:{}},response,{role:'admin',companyId:7},new URL('http://localhost/team-management/restore-fixed'));
  assert.equal(response.status,200);
  assert.equal(response.body.restored.length,2);
});
