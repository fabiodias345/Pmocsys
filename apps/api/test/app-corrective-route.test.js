const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');

test('rota do app inclui ordens corretivas e identifica a origem da ordem', () => {
  const source = fs.readFileSync('apps/api/src/app-routes.js', 'utf8');
  assert.match(source, /FROM service_orders o/);
  assert.match(source, /order_source/);
});
