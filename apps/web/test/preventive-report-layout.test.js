const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

test('checklist preventivo gera somente Item e Resposta', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../relatorios.js'), 'utf8');
  const functionSource = source.match(/function renderStageChecklist\(details\) \{.*?\n/)[0];

  assert.match(functionSource, /<th>Item<\/th><th>Resposta<\/th>/);
  assert.doesNotMatch(functionSource, /<th>Observação/);
});
