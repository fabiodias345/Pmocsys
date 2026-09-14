const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('checklist de corretiva contem os campos tecnicos padronizados', () => {
  const migration = fs.readFileSync(
    'database/migrations/037_checklist_corretiva.sql',
    'utf8',
  );
  const normalized = migration.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const label of [
    'Servico realizado',
    'Pecas trocadas',
    'NF / Requisicao',
    'Isolamento da linha em bom estado?',
    'Metros de isolamento trocados',
    'Higienizacao pos-servico realizada?',
    'Tensao (V)',
    'Corrente (A)',
    'Pressao (PSI)',
    'Temperatura de insuflamento (°C)',
  ]) {
    assert.ok(normalized.includes(label), `campo ausente: ${label}`);
  }
});
