const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

test('migration defines the pressure checklist fields', () => {
  const migration = fs.readFileSync('database/migrations/051_checklist_pressao.sql', 'utf8');

  assert.match(migration, /'pressure'/);
  assert.match(migration, /'Foto do manômetro', 'photo', true/);
  assert.match(migration, /'Foto da vedação', 'photo', true/);
  assert.match(migration, /'Pressão aferida \(Pa\)', 'number', true, 'Pa'/);
  assert.match(migration, /'Tipo de sala', 'status', true/);
  assert.match(migration, /'Conformidade com padrão\?', 'yes_no', true/);
  assert.match(migration, /'Status do filtro HEPA', 'status', true/);
  assert.match(migration, /'Status da sala', 'status', true/);
});
