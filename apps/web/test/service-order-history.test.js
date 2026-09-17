const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('nova solicitação oferece consulta da última corretiva do equipamento', () => {
  const html = read('ordens-servico-mockup.html');
  const script = read('service-order-history.js');
  const reports = read('relatorios.js');

  assert.match(html, /service-order-history\.js/);
  assert.match(script, /Ficha da última corretiva/);
  assert.match(script, /reportType:\s*'corrective'/);
  assert.match(script, /Usar descrição anterior/);
  assert.match(script, /Abrir ficha completa/);
  assert.match(reports, /URLSearchParams\(location\.search\)/);
  assert.match(reports, /applyUrlFilters/);
  assert.match(reports, /equipmentId/);
});
