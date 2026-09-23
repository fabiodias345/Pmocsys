const test = require('node:test');
const assert = require('node:assert/strict');

const {
  previousPeriod,
  buildConformanceSummary,
  dossierFilename,
  shouldCreateDossier,
} = require('../src/pmoc-closing');

test('calcula a competência do mês anterior no dia 1', () => {
  assert.equal(previousPeriod('2026-09-01'), '2026-08');
  assert.equal(previousPeriod('2026-01-01'), '2025-12');
});

test('resume executadas, pendentes e evidências incompletas', () => {
  const result = buildConformanceSummary({
    expected: [{ equipmentId: 1 }, { equipmentId: 2 }, { equipmentId: 3 }],
    records: [
      { equipment_id: 1, has_checklist: true, has_photos: true, has_signature: true, has_gps: true },
      { equipment_id: 2, has_checklist: false, has_photos: true, has_signature: true, has_gps: true },
    ],
  });
  assert.deepEqual(result.totals, { expected: 3, executed: 2, pending: 1, incomplete: 1 });
  assert.deepEqual(result.pendingEquipmentIds, [3]);
  assert.deepEqual(result.incompleteEquipmentIds, [2]);
});

test('gera nomes distintos para relatório técnico e conformidades', () => {
  assert.equal(dossierFilename('HU', '2026-08', 'technical'), 'PMOC_HU_2026-08_tecnico.pdf');
  assert.equal(dossierFilename('HU', '2026-08', 'conformance'), 'PMOC_HU_2026-08_conformidades.pdf');
});

test('não cria novo envio para dossiê já enviado ou assinado', () => {
  assert.equal(shouldCreateDossier(null), true);
  assert.equal(shouldCreateDossier({ status: 'draft' }), true);
  assert.equal(shouldCreateDossier({ status: 'sent' }), false);
  assert.equal(shouldCreateDossier({ status: 'signed' }), false);
  assert.equal(shouldCreateDossier({ status: 'failed' }), true);
});
