const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');

const script = fs.readFileSync('apps/web/agenda.js', 'utf8');

test('agenda abre no modo automático e busca os padrões persistidos', () => {
  assert.match(script, /let scheduleMode = 'automatic';/);
  assert.match(script, /request\('\/agenda\/standards'\)/);
});

test('manual mostra a etapa da preventiva somente para higienização', () => {
  assert.match(script, /<option value="both">Ambas<\/option>/);
  assert.match(script, /stage\.hidden = select\.value !== 'hygienization';/);
});

test('agenda usa o roteiro compacto em tabela com tarefa e etapa da preventiva', () => {
  assert.match(script, /function renderRouteTable\(orders\)/);
  assert.match(script, /class="route-table"/);
  assert.match(script, /Tarefa da preventiva/);
  assert.match(script, /Etapa da preventiva/);
});

test('agenda resume cada equipe e deixa os serviÃ§os em uma Ã¡rea expansÃ­vel', () => {
  assert.match(script, /data-toggle-team/);
  assert.match(script, /data-team-details/);
  assert.match(script, /data-team-search/);
  assert.match(script, /route-order-list/);
});
