const test = require('node:test');
const assert = require('node:assert/strict');
const { createServiceOrder } = require('../src/domain');

test('cria ordem de serviço com status planejado por padrão', () => {
  assert.deepEqual(createServiceOrder({ unitId: 12 }), {
    unitId: 12,
    planId: null,
    assignedTo: null,
    status: 'planned',
    scheduledFor: null,
    notes: null,
  });
});

test('rejeita unidade ou status inválidos', () => {
  assert.throws(() => createServiceOrder({ unitId: 0 }), /unitId invalido/);
  assert.throws(() => createServiceOrder({ unitId: 1, status: 'open' }), /status invalido/);
});
