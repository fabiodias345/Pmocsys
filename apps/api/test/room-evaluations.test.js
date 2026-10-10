const test = require('node:test');
const assert = require('node:assert/strict');

const {
  evaluationTypes,
  roomClassifications,
  periodicityFor,
  isValidRoom,
  validateOverride,
  nextEvaluationDate,
} = require('../src/room-evaluations');

test('calcula as periodicidades padrão de Pressão e QAI', () => {
  assert.deepEqual(periodicityFor('pressure', 'critical'), { frequency: 'weekly', days: 7 });
  assert.deepEqual(periodicityFor('pressure', 'semicritical'), { frequency: 'monthly', days: 30 });
  assert.deepEqual(periodicityFor('air_quality', 'critical'), { frequency: 'four_monthly', days: 120 });
  assert.deepEqual(periodicityFor('air_quality', 'semicritical'), { frequency: 'semiannual', days: 180 });
  assert.equal(periodicityFor('pressure', 'non_critical'), null);
});

test('permite programar somente qualidade do ar e mantém classificações conhecidas', () => {
  assert.deepEqual(evaluationTypes, ['air_quality']);
  assert.deepEqual(roomClassifications, ['critical', 'semicritical', 'non_critical']);
});

test('exige o programa de qualidade do ar para cadastrar um setor', () => {
  assert.equal(isValidRoom({ establishmentId: 1, code: 'UTI-001', sector: 'UTI', classification: 'critical', pressureEnabled: false, airQualityEnabled: true }), true);
  assert.equal(isValidRoom({ establishmentId: 1, code: 'UTI-001', sector: 'UTI', classification: 'critical', pressureEnabled: true, airQualityEnabled: false }), false);
  assert.equal(isValidRoom({ establishmentId: 1, code: 'UTI-001', classification: 'critical' }), false);
});

test('override exige justificativa', () => {
  assert.throws(() => validateOverride({ frequency: 'monthly', justification: '' }), /justification_required/);
  assert.doesNotThrow(() => validateOverride({ frequency: 'monthly', justification: 'Orientação da CCIH' }));
});

test('calcula a próxima avaliação a partir da data-base', () => {
  assert.equal(nextEvaluationDate('2026-09-21', 'monthly'), '2026-10-21');
  assert.equal(nextEvaluationDate('2026-09-21', 'four_monthly'), '2027-01-21');
});
