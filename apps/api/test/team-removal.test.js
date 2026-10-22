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
    await handleTeamManagement({ method: 'DELETE', headers: {} }, response, { role: 'admin_technical', companyId: 1 }, new URL('http://localhost/teams/4'));
    assert.equal(response.status, scenario.status);
    assert.ok(statements[1].includes("e.code = 'HU'"));
    assert.equal(statements.some((sql) => sql.startsWith('DELETE FROM teams ')), false);
    assert.equal(statements.some((sql) => sql.startsWith('UPDATE agenda_services')), false);
    assert.equal(statements.some((sql) => sql.startsWith('UPDATE teams SET active=false')), scenario.status === 200);
    assert.ok(statements.includes(scenario.status === 200 ? 'COMMIT' : 'ROLLBACK'));
  });
}

test('equipes fixas exibem apagar sem liberar edicao do nome', () => {
  const source = fs.readFileSync(path.join(__dirname, '../../web/equipes.js'), 'utf8');
  const render = source.slice(source.indexOf('function renderTeamActions()'), source.indexOf('function renderPeople()'));
  const cards = [{ append(node) { this.html = node.innerHTML; } }];
  const document = { querySelectorAll: () => cards, createElement: () => ({}) };
  new Function('document', 'teams', `${render}; renderTeamActions();`)(document, [{ id: 4, is_fixed: true, role: 'filter' }]);
  assert.match(cards[0].html, /data-delete-team="4"/);
  assert.doesNotMatch(cards[0].html, /data-edit-team/);
});
