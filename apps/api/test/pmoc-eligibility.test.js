const test = require('node:test');
const assert = require('node:assert/strict');

const { hasCompleteEvidence, isCompletedReportRow, completedPmocRecords } = require('../src/pmoc-eligibility');

test('PMOC aceita apenas execução concluída com evidências completas', () => {
  const complete = { status: 'completed', execution_completed: true, has_checklist: true, has_photos: true, has_signature: true, has_gps: true };
  assert.equal(isCompletedReportRow(complete), true);
  assert.equal(isCompletedReportRow({ ...complete, status: 'in_progress' }), false);
  assert.equal(isCompletedReportRow({ ...complete, execution_completed: false }), false);
  assert.equal(isCompletedReportRow({ ...complete, has_signature: false }), false);
  assert.equal(isCompletedReportRow({ ...complete, record_type: 'filter_cleaning', has_signature: false }), true);
  assert.equal(isCompletedReportRow({ ...complete, service_type: 'filter_cleaning', has_signature: false }), true);
  assert.equal(isCompletedReportRow({ ...complete, service_type: 'corrective', has_signature: false }), false);
  assert.equal(isCompletedReportRow({ ...complete, service_type: 'filter_cleaning', has_signature: false, has_photos: false }), false);
});

test('não associa registros incompletos ao dossiê do PMOC', () => {
  const complete = { id: 1, has_checklist: true, has_photos: true, has_signature: true, has_gps: true };
  const incomplete = { id: 2, has_checklist: false, has_photos: true, has_signature: true, has_gps: true };
  assert.deepEqual(completedPmocRecords([complete, incomplete]), [complete]);
  assert.equal(hasCompleteEvidence(incomplete), false);
});
