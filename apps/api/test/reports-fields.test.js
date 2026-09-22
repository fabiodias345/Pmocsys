const test = require('node:test');
const assert = require('node:assert/strict');
const { enrichChecklistAnswers, mergeAirQualityLabLinks } = require('../src/reports');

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

test('relatorio preserva o link do laboratorio por amostra', () => {
  const details = mergeAirQualityLabLinks(
    { samples: [{ clientKey: 'sample-1', sampleId: 'LAB-001' }] },
    [{ sampleKey: 'sample-1', sampleId: 'LAB-001', token: 'token-abc' }],
  );

  assert.equal(
    details.samples[0].labUrl,
    'http://localhost:4173/qualidade-ar-laboratorio.html?token=token-abc',
  );
});
