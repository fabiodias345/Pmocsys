const test = require('node:test');
const assert = require('node:assert/strict');
const { enrichChecklistAnswers } = require('../src/reports');

test('relatorio recupera o nome da pergunta pelo fieldId', () => {
  const result = enrichChecklistAnswers(
    [{ fieldId: 540, value: true }, { fieldId: 7, value: 'foto-base64' }],
    new Map([
      [540, { label: 'Equipamento desligado antes da limpeza?', fieldType: 'yes_no' }],
      [7, { label: 'Foto do filtro limpo e reinstalado', fieldType: 'photo' }],
    ]),
  );

  assert.equal(result[0].label, 'Equipamento desligado antes da limpeza?');
  assert.equal(result[0].fieldType, 'yes_no');
  assert.equal(result[1].label, 'Foto do filtro limpo e reinstalado');
  assert.equal(result[1].value, 'Foto ou evidência anexada');
});
