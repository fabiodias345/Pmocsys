const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');

test('relatorio não repete a ordem que já tem execução no ledger PMOC', () => {
  const source = fs.readFileSync('apps/api/src/reports.js', 'utf8');
  assert.match(source, /NOT EXISTS[\s\S]*pmoc_records/);
  assert.match(source, /source_type = 'app'/);
  assert.match(source, /p\.source_id = o\.id/);
});
