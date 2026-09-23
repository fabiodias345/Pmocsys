const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('migration promotes AEHU to the internal establishment code', () => {
  const migration = fs.readFileSync('database/migrations/065_codigo_aehu.sql', 'utf8');

  assert.match(migration, /DROP CONSTRAINT IF EXISTS establishments_code_check/);
  assert.match(migration, /CHECK \(code IN \('HU', 'AEHU', 'HE'\)\)/);
  assert.match(migration, /SET code = 'AEHU'/);
  assert.match(migration, /WHERE code = 'HE'/);
});
