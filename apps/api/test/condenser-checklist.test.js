const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('migração da condensadora registra normalidade e medições elétricas', () => {
  const migration = fs.readFileSync(
    'database/migrations/046_checklist_condensadora_medicoes.sql',
    'utf8',
  ).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  assert.match(migration, /Equipamento sem ruido ou vibracao anormal\?/);
  assert.match(migration, /Equipamento sem vazamento\?/);
  assert.match(migration, /\(10, 'Tensao da condensadora', 'V'/);
  assert.match(migration, /\(11, 'Corrente da condensadora', 'A'/);
  assert.match(migration, /label = 'Pressao da linha frigorigena'/);
  assert.match(migration, /unit = 'PSI'/);
});

test('migração da evaporadora transforma ruido em pergunta de normalidade', () => {
  const migration = fs.readFileSync(
    'database/migrations/047_checklist_evaporadora_normalidade.sql',
    'utf8',
  ).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  assert.match(migration, /Equipamento sem ruido ou vibracao anormal\?/);
  assert.match(migration, /Responda Sim quando o equipamento estiver normal/);
});
