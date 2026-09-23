const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

test('migration restores the filter checklist and creates the exhaust checklist', () => {
  const migration = fs.readFileSync(
    'database/migrations/058_restaurar_filtros_criar_exaustao.sql',
    'utf8',
  ).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  for (const label of [
    'Equipamento desligado antes da limpeza?',
    'Filtro lavado com agua corrente?',
    'Limpeza com escova realizada?',
    'Secagem completa antes da recolocacao?',
    'Integridade fisica do filtro verificada?',
    'Limpeza externa do gabinete realizada?',
    'Filtro recolocado corretamente?',
    'Dreno desobstruido?',
    'Temperatura de entrada',
    'Temperatura de saida',
    'Foto do filtro limpo e reinstalado',
    'Status geral',
    'Assinatura do responsavel do setor',
  ]) {
    assert.match(migration, new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }

  assert.match(migration, /'exhaust'/);
  assert.match(migration, /field_order = 113/);
  for (const label of [
    'Limpeza do rotor realizada?',
    'Correias em bom estado?',
    'Lubrificacao realizada?',
    'Equipamento sem vibracao ou ruido anormal?',
    'Sensor de acionamento verificado?',
    'Filtros e telas limpos?',
    'Tensao \(V\)',
    'Corrente \(A\)',
    'Velocidade do ar \(m\/s\)',
  ]) {
    assert.match(migration, new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});
