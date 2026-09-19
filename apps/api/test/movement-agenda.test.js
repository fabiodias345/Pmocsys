const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

test('agenda inclui movimentacoes de ordens e preserva o tipo da OS', () => {
  const scheduler = fs.readFileSync('apps/api/src/scheduler.js', 'utf8');
  const serviceOrders = fs.readFileSync('apps/api/src/service-orders.js', 'utf8');

  assert.equal((scheduler.match(/o\.service_type = 'movement'/g) || []).length, 2);
  assert.equal((scheduler.match(/o\.service_type AS "serviceType"/g) || []).length, 4);
  assert.match(scheduler, /o\.service_type IN \('corrective', 'exhaust', 'air_quality', 'air_curtain', 'movement'\)/);
  assert.match(scheduler, /UPDATE service_orders o[\s\S]+SET status = 'completed'/);
  assert.match(serviceOrders, /o\.service_type/);
});
