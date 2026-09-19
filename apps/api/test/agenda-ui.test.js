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
  assert.match(script, /Tarefa da higieniza(?:Ã§Ã£o|&ccedil;&atilde;o)/);
  assert.match(script, /Etapa da higieniza(?:Ã§Ã£o|&ccedil;&atilde;o)/);
});

test('agenda resume cada equipe e deixa os serviÃ§os em uma Ã¡rea expansÃ­vel', () => {
  assert.match(script, /data-toggle-team/);
  assert.match(script, /data-team-details/);
  assert.match(script, /data-team-search/);
  assert.match(script, /route-order-list/);
});

test('modo manual libera os controles e padrÃµes usam um valor global', () => {
  assert.match(script, /const automaticPlan = document\.querySelector\('#automatic-plan'\)/);
  assert.match(script, /request\('\/agenda\/standards',\s*\{ method: 'PUT'/);
  assert.match(script, /data-global-standard-filter/);
  assert.match(script, /data-global-standard-hygiene/);
});

test('roteiro mostra somente a quantidade da tarefa da equipe', () => {
  assert.match(script, /allocationLabel/);
  assert.match(script, /limpezas de filtros/);
  assert.match(script, /higieniza(?:Ã§Ãµes|&ccedil;&otilde;es)/);
  assert.match(script, /corretivas/);
});

test('etapa da preventiva aparece quando a tarefa manual Ã© higienizaÃ§Ã£o', () => {
  assert.match(script, /const isPreventive = selectedTask === 'hygienization';/);
  assert.match(script, /data-manual-stage/);
});

test('serviÃ§os da higienizaÃ§Ã£o identificam evaporadora e condensadora separadamente', () => {
  assert.match(script, /hygienization:\s*['"]Higieniza[^'"]*Evaporadora/);
  assert.match(script, /serviceLabels\.condenser_cleaning\s*=\s*['"]Higieniza[^'"]*Condensadora/);
  assert.doesNotMatch(script, /serviceLabels\.condenser_cleaning\s*=\s*['"]Higieniza[^'"]*evaporadora e condensadora/);
});

test('linha do serviÃ§o exibe QR, local e status sem duraÃ§Ã£o', () => {
  assert.match(script, /Local:/);
  assert.match(script, /data-remove/);
  assert.match(script, /order\.location/);
  assert.match(script, /const label = serviceLabels\[order\.serviceType\]/);
});

test('modo automÃ¡tico esconde tarefa e etapa e mostra a alocaÃ§Ã£o real', () => {
  assert.match(script, /const showManualControls = scheduleMode === 'manual';/);
  assert.match(script, /showManualControls \? '<th>Tarefa da higieniza&ccedil;&atilde;o<\/th><th>Etapa da higieniza&ccedil;&atilde;o<\/th>' : ''/);
  assert.match(script, /automaticAllocation/);
  assert.match(script, /const countFor = \(types, source = today\) => new Set\(source\.filter\(/);
  assert.match(script, /const correctiveTypes = \['corrective', 'exhaust', 'air_quality', 'air_curtain', 'movement'\]/);
  assert.match(script, /String\(order\.fuel \|\| order\.equipmentId \|\| order\.id\)/);
  assert.match(script, /const standardValues = \{ filterCleaning: globalStandard\.filterCleaning, hygienization: globalStandard\.hygienization \}/);
  assert.match(script, /node\.classList\.add\('success'\)/);
});

test('agenda trata sessao expirada sem culpar a API', () => {
  assert.match(script, /if \(response\.status === 401\)/);
  assert.match(script, /localStorage\.removeItem\('pmocsys_token'\)/);
  assert.match(script, /Sessão expirada/);
});
