const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');

test('rota do app inclui ordens corretivas e identifica a origem da ordem', () => {
  const source = fs.readFileSync('apps/api/src/app-routes.js', 'utf8');
  const serviceOrdersSource = fs.readFileSync('apps/api/src/service-orders.js', 'utf8');
  assert.match(source, /FROM service_orders o/);
  assert.match(source, /serviceTypes\.includes\('air_curtain'\).*checklistTypes\.includes\('exhaust'\)/s);
  assert.doesNotMatch(source, /service_type IN \('corrective', 'duct', 'pressure', 'air_quality', 'exhaust', 'air_curtain', 'movement'\)/);
  assert.match(source, /room_evaluation_tasks/);
  assert.match(source, /order_source/);
  assert.match(serviceOrdersSource, /service_orders o/);
  assert.match(serviceOrdersSource, /status NOT IN \('completed', 'cancelled'\)/);
  assert.match(serviceOrdersSource, /completedThisMonth/);
  const ordersPage = fs.readFileSync('apps/web/ordens-servico-mockup.html', 'utf8');
  assert.match(ordersPage, /completedThisMonth/);
  const aiSource = fs.readFileSync('apps/api/src/service-order-ai.js', 'utf8');
  assert.match(aiSource, /equipmentIdentifier/);
  const aiImportSource = fs.readFileSync('apps/web/ai-import.js', 'utf8');
  assert.match(aiImportSource, /fields = \['equipmentIdentifier'/);
  assert.match(serviceOrdersSource, /team_id/);
  assert.match(serviceOrdersSource, /team_required/);
  assert.match(ordersPage, /name=\\"teamId\\"|name='teamId'/);
});
