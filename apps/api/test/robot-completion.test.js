const test = require('node:test');
const assert = require('node:assert/strict');
const { completeRobotExecution } = require('../src/robot-completion');
const session = { id: 31, company_id: 1, source_id: 23, equipment_id: 1954, team_id: 12, technician_id: 11, session_code: '4QPKZ27M', client_execution_id: 'original-execution' };

test('upload reprocessa execução salva pelo mesmo fluxo do APK', async () => {
  const details = { photos: [{ data: 'photo' }], signature: 'signature', checklistAnswers: [{ value: true }], completedAt: '2026-10-21T13:12:23Z' };
  const db = { query: async (sql, params) => {
    assert.deepEqual(params, [1, 23, 1954, 12, 11, '4QPKZ27M']);
    return { rows: [{ source_id: 23, source_type: 'service_order', equipment_id: 1954, details }] };
  } };
  const result = await completeRobotExecution(session, db, async (req, res, user, body) => {
    assert.equal(user.technicianId, 11);
    const record = body.records[0];
    assert.equal(record.orderSource, 'service_order');
    assert.equal(record.clientExecutionId, 'original-execution');
    assert.equal(record.completedAt, details.completedAt);
    assert.deepEqual(record.photos, details.photos);
    res.writeHead(200); res.end(JSON.stringify({ synced: 1 }));
  });
  assert.equal(result.status, 'completed');
});

test('não conclui sem execução salva nem ignora rejeição de evidências', async () => {
  const empty = await completeRobotExecution(session, { query: async () => ({ rows: [] }) }, () => assert.fail('sync indevido'));
  assert.equal(empty.status, 'not_pending');
  await assert.rejects(completeRobotExecution(session, { query: async () => ({ rows: [{ details: {} }] }) }, async (req, res) => {
    res.writeHead(200); res.end(JSON.stringify({ synced: 0, rejected: 1 }));
  }), /completion_failed/);
});
