const test = require('node:test');
const assert = require('node:assert/strict');

const { reportRows } = require('../src/reports');

test('relatório mensal exibe somente serviços concluídos e com evidências completas', () => {
  const complete = { id: 1, status: 'completed', execution_completed: true, has_checklist: true, has_photos: true, has_signature: true, has_gps: true };
  const openOrder = { ...complete, id: 2, status: 'in_progress' };
  const missingCompletion = { ...complete, id: 3, execution_completed: false };
  const missingEvidence = { ...complete, id: 4, has_gps: false };
  assert.deepEqual(reportRows('monthly', [complete, openOrder, missingCompletion, missingEvidence]), [complete]);
  assert.equal(reportRows('audit', [openOrder]).length, 1);
});
