const test = require('node:test');
const assert = require('node:assert/strict');

const {
  previousPeriod,
  buildConformanceSummary,
  dossierFilename,
  shouldCreateDossier,
  equipmentSections,
  handlePmocClosing,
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
  assert.deepEqual(result.totals, { expected: 3, executed: 1, pending: 2, incomplete: 1 });
  assert.deepEqual(result.pendingEquipmentIds, [2, 3]);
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

test('agrupa as máquinas por local e setor e mantém registros na máquina correta', () => {
  const groups = equipmentSections([
    { equipment_id: 2, tag: 'B', location: 'CME', sector: 'Esterilização' },
    { equipment_id: 1, tag: 'A', location: 'CME', sector: 'Recepção' },
  ], [
    { equipment_id: 2, record_type: 'hygienization' },
    { equipment_id: 3, tag: 'C', location: 'PS', sector: 'Triagem', record_type: 'corrective' },
  ]);

  assert.deepEqual(groups.map(({ location, sector }) => `${location}/${sector}`), ['CME/Esterilização', 'CME/Recepção', 'PS/Triagem']);
  assert.deepEqual(groups.map((group) => group.machines[0].records.length), [1, 0, 1]);
});

test('responde ao preflight CORS da prévia PMOC antes de exigir autenticação', async () => {
  let status;
  let headers;
  let ended = false;
  const response = {
    writeHead(code, values) { status = code; headers = values; },
    end() { ended = true; },
  };
  const handled = await handlePmocClosing(
    { method: 'OPTIONS', headers: { origin: 'http://127.0.0.1:4173' } },
    response,
    null,
    new URL('http://localhost/pmoc/preview'),
  );

  assert.equal(handled, true);
  assert.equal(status, 204);
  assert.equal(ended, true);
  assert.equal(headers['access-control-allow-origin'], 'http://127.0.0.1:4173');
  assert.match(headers['access-control-allow-headers'], /authorization/i);
  assert.match(headers['access-control-allow-methods'], /GET/i);
});
