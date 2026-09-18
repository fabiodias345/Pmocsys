const test = require('node:test');
const assert = require('node:assert/strict');
const {
  condenserDue,
  preventiveStatus,
  condenserPriority,
} = require('../src/preventive-cycle');
const { consolidatePreventiveRows } = require('../src/reports');

test('primeiro ciclo inclui a condensadora mesmo sem histórico', () => {
  assert.equal(condenserDue({ firstImplementation: true, lastCompletedAt: null, date: '2026-09-17' }), true);
});

test('ciclo posterior vence 365 dias após conclusão real', () => {
  assert.equal(condenserDue({ lastCompletedAt: '2026-09-17', date: '2027-09-16' }), false);
  assert.equal(condenserDue({ lastCompletedAt: '2026-09-17', date: '2027-09-17' }), true);
});

test('evaporadora concluída com condensadora devida mantém ciclo pendente', () => {
  assert.equal(preventiveStatus({ evaporatorCompleted: true, condenserDue: true, condenserCompleted: false }), 'partially_completed');
});

test('evaporadora conclui ciclo quando condensadora não está devida', () => {
  assert.equal(preventiveStatus({ evaporatorCompleted: true, condenserDue: false, condenserCompleted: false }), 'completed');
});

test('chuva deixa somente a condensadora pendente', () => {
  assert.equal(preventiveStatus({ evaporatorCompleted: true, condenserDue: true, condenserBlockedByWeather: true, condenserCompleted: false }), 'pending_weather');
});

test('prioridade da condensadora não depende de criticidade', () => {
  const alta = { scheduledFor: '2026-09-20', criticality: 'ALTA', tag: 'B' };
  const baixa = { scheduledFor: '2026-09-20', criticality: 'BAIXA', tag: 'A' };
  assert.ok(condenserPriority(baixa) < condenserPriority(alta));
});

test('relatorio consolida as duas etapas em uma linha', () => {
  const base = { equipment_id: 7, has_checklist: true, has_photos: true, has_signature: false, has_gps: true, status: 'completed' };
  const rows = consolidatePreventiveRows([
    { ...base, service_type: 'hygienization', performed_at: '2026-09-17T10:00:00Z', details: { preventiveStage: 'evaporator' } },
    { ...base, service_type: 'condenser_cleaning', performed_at: '2026-09-18T10:00:00Z', details: { preventiveStage: 'condenser' }, has_signature: true },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].service_type, 'hygienization');
  assert.ok(rows[0].preventive.evaporator);
  assert.ok(rows[0].preventive.condenser);
  assert.equal(rows[0].has_signature, true);
});

test('relatorio usa o ciclo para consolidar etapas que atravessam o ano', () => {
  const rows = consolidatePreventiveRows([
    {
      equipment_id: 8,
      service_type: 'hygienization',
      performed_at: '2026-12-30T10:00:00Z',
      status: 'completed',
      details: { preventiveCycleId: 42, preventiveStage: 'evaporator' },
    },
    {
      equipment_id: 8,
      service_type: 'condenser_cleaning',
      performed_at: '2027-01-04T10:00:00Z',
      status: 'completed',
      details: { preventiveCycleId: 42, preventiveStage: 'condenser' },
    },
  ]);

  assert.equal(rows.length, 1);
  assert.ok(rows[0].preventive.evaporator);
  assert.ok(rows[0].preventive.condenser);
});

test('relatorio preserva pendencia quando a condensadora ainda nao foi concluida', () => {
  const rows = consolidatePreventiveRows([
    {
      equipment_id: 9,
      service_type: 'hygienization',
      performed_at: '2026-09-17T10:00:00Z',
      status: 'completed',
      details: { preventiveCycleId: 43, preventiveStage: 'evaporator', condenserDue: true },
    },
    {
      equipment_id: 9,
      service_type: 'condenser_cleaning',
      performed_at: '2026-09-18T10:00:00Z',
      status: 'pending_weather',
      details: { preventiveCycleId: 43, preventiveStage: 'condenser', condenserDue: true },
    },
  ]);

  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'pending_weather');
});

test('relatorio consolida EPIs das duas etapas sem duplicar confirmacoes', () => {
  assert.equal(typeof consolidatePreventiveRows, 'function');
  const rows = consolidatePreventiveRows([
    {
      equipment_id: 9,
      service_type: 'hygienization',
      performed_at: '2026-09-17T10:00:00Z',
      status: 'completed',
      details: {
        preventiveCycleId: 99,
        preventiveStage: 'evaporator',
        ppe: { workAtHeight: false, confirmed: ['Luvas de protecao'], confirmedAt: '2026-09-17T10:00:00Z' },
      },
    },
    {
      equipment_id: 9,
      service_type: 'condenser_cleaning',
      performed_at: '2026-09-17T11:00:00Z',
      status: 'completed',
      details: {
        preventiveCycleId: 99,
        preventiveStage: 'condenser',
        ppe: { workAtHeight: true, confirmed: ['Luvas de protecao', 'Oculos de protecao'], confirmedAt: '2026-09-17T11:00:00Z' },
      },
    },
  ]);
  assert.deepEqual(rows[0].details.ppe.confirmed, ['Luvas de protecao', 'Oculos de protecao']);
  assert.equal(rows[0].details.ppe.workAtHeight, true);
});
