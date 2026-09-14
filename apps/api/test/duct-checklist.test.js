const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');

test('checklist de dutos contém cinco verificações Sim/Não e temperatura obrigatória', () => {
  const migration = fs.readFileSync(
    'database/migrations/041_checklist_dutos.sql',
    'utf8',
  );
  assert.equal((migration.match(/'yes_no'/g) || []).length, 5);
  assert.match(migration, /Temperatura de saída do duto/);
  assert.match(migration, /'number', true/);
});
