const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('migration renames only establishment display names and preserves internal codes', () => {
  const migration = fs.readFileSync('database/migrations/064_nomes_exibicao_estabelecimentos.sql', 'utf8');

  assert.match(migration, /UPDATE establishments/);
  assert.match(migration, /SET name = 'HU'/);
  assert.match(migration, /SET name = 'AEHU'/);
  assert.match(migration, /WHERE code = 'HU'/);
  assert.match(migration, /WHERE code = 'HE'/);
  assert.doesNotMatch(migration, /SET code\s*=/);
});
