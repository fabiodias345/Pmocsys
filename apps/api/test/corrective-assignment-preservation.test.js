const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { routeOperationalOrder } = require('../src/service-order-routing');

test('roteamento nao sobrescreve uma equipe atribuida enquanto distribuia a OS', async () => {
  const queryable = { query: async (sql) => {
    if (sql.startsWith('SELECT code')) return { rows: [{ code: 'HU' }] };
    if (sql.includes('FROM teams t')) return { rows: [{ id: 3, name: 'Equipe 3', role: 'corrective', capacity: 480, order_load: 0, agenda_load: 0 }] };
    assert.match(sql, /team_id IS NULL/);
    return { rowCount: 0 };
  } };
  const result = await routeOperationalOrder({ companyId: 1, serviceOrderId: 4, establishmentId: 1, serviceType: 'corrective', priority: 'normal', queryable });
  assert.equal(result.assigned, false);
});

test('geracao manual encaminha apenas OS sem equipe e preserva as anteriores', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/scheduler.js'), 'utf8');
  const fn = source.slice(source.indexOf('async function assignManualCorrectiveOrders('), source.indexOf('// Conjuntos derivados'));
  const assign = new Function('HU_CORRECTIVE_TYPES', `${fn}; return assignManualCorrectiveOrders;`)(['corrective']);
  const orders = [{ id: 1, teamId: 1, establishmentId: 1 }, { id: 2, teamId: null, establishmentId: 1 }];
  const client = { query: async (sql, params) => {
    if (sql.startsWith('SELECT o.id')) {
      assert.match(sql, /o.team_id IS NULL/);
      return { rows: orders.filter((o) => o.teamId == null) };
    }
    assert.match(sql, /team_id IS NULL/);
    const order = orders.find((o) => o.id === params[0]);
    if (order.teamId == null) order.teamId = params[1];
    return { rowCount: 1 };
  } };
  await assign(client, { companyId: 1, teams: [{ id: 3, active: true, establishmentId: 1 }] }, '2026-10-22', [{ teamId: 3, mode: 'corrective' }]);
  assert.equal(orders[0].teamId, 1);
  assert.equal(orders[1].teamId, 3);
  assert.doesNotMatch(source, /await rebalanceAutomaticallyRoutedCorrectives/);
});
