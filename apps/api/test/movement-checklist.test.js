const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

const migrationPath = 'database/migrations/050_checklist_movimentacao.sql';

test('migration defines the approved movement checklist fields', () => {
  const migration = fs.readFileSync(migrationPath, 'utf8');

  assert.match(migration, /'movement'/);
  assert.match(migration, /'Tipo de movimentação', 'status', true/);
  assert.match(migration, /'Estado do equipamento', 'status', true/);
  assert.match(migration, /'Proteção para transporte realizada\?', 'yes_no', true/);
  assert.match(migration, /'O equipamento pode ser instalado no destino sem realizar isolamento da área\?', 'yes_no', true/);
  assert.match(migration, /'Metros estimados de isolamento', 'number', false, 'm'/);
  assert.match(migration, /'Foto destino', 'photo', true/);
});
