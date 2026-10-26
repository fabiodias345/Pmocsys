const test = require('node:test');
const assert = require('node:assert/strict');
const { completePdf } = require('../src/pmoc-closing');

const summary = {
  totals: { expected: 2, executed: 2, pending: 0, incomplete: 0 },
  pendingEquipmentIds: [],
};

function machine(id) {
  return {
    equipment_id: id,
    tag: `HU-${String(id).padStart(3, '0')}`,
    qr_code: `QR-${id}`,
    location: `Sala ${id}`,
    sector: 'Manutenção',
    model: 'Split teste',
    manufacturer: 'Marca teste',
    serial_number: `SN-${id}`,
    capacity_label: '12.000 BTU/h',
    criticality: 'MÉDIA',
    records: [{
      equipment_id: id,
      record_type: 'filter_cleaning',
      performed_at: '2026-10-08T21:44:10.000Z',
      performed_by: 'Técnico de teste',
      details: {
        startedAt: '2026-10-08T21:30:45.000Z',
        completedAt: '2026-10-08T21:44:10.000Z',
        technician_name: 'Técnico de teste',
        team_name: 'Equipe sintética',
        responsible: { name: 'Responsável de teste', badge: 'TESTE-01', status: 'signed' },
        gps: { latitude: -23.32, longitude: -51.11, accuracyMeters: 12 },
        checklistAnswers: Array.from({ length: 12 }, (_, index) => ({
          fieldId: index + 1,
          label: `Verificação sintética ${index + 1}`,
          value: true,
        })),
        photos: [
          { kind: 'antes', data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/X0sAAAAASUVORK5CYII=' },
          { kind: 'depois', data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/X0sAAAAASUVORK5CYII=' },
        ],
        signature: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/X0sAAAAASUVORK5CYII=',
      },
    }],
  };
}

function pageCount(pdf) {
  const pageTree = pdf.toString('latin1').slice(pdf.toString('latin1').lastIndexOf('/Type /Pages'));
  return Number(pageTree.match(/\/Count\s+(\d+)/)?.[1] || 0);
}

function assertA4Pages(pdf) {
  const boxes = [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)];
  assert.equal(boxes.length, pageCount(pdf));
  for (const [, width, height] of boxes) {
    assert.equal(Number(width), 595.28);
    assert.equal(Number(height), 841.89);
  }
}

test('PDF do PMOC reserva uma página individual para cada máquina', async () => {
  const machines = [machine(1), machine(2)];
  const records = machines.flatMap((item) => item.records);
  const pdf = await completePdf('HU', '2026-10', machines, records, summary);

  // Capa e conformidades permanecem, além de uma página por máquina.
  assert.equal(pageCount(pdf), 4);
  assertA4Pages(pdf);
  const encodedPdf = pdf.toString('latin1');
  assert.match(encodedPdf, /\/FontFile2\b/);
  assert.match(encodedPdf, /\/ToUnicode\b/);
});

test('PDF do PMOC mantém capa, ficha e conformidades com uma máquina', async () => {
  const item = machine(1);
  const pdf = await completePdf('HU', '2026-10', [item], item.records, {
    totals: { expected: 1, executed: 1, pending: 0, incomplete: 0 },
    pendingEquipmentIds: [],
  });

  assert.equal(pageCount(pdf), 3);
});

test('PDF pagina a lista extensa de unidades sem criar páginas vazias', async () => {
  const machines = Array.from({ length: 30 }, (_, index) => ({ ...machine(index + 1), location: `Local ${index + 1}` }));
  const totals = { expected: 30, executed: 30, pending: 0, incomplete: 0 };
  const pdf = await completePdf('HU', '2026-10', machines, machines.flatMap((item) => item.records), { totals, pendingEquipmentIds: [] });
  assert.equal(pageCount(pdf), 33);
  assertA4Pages(pdf);
});

test('PDF mantém checklist extenso, fotos e assinatura em uma página A4', async () => {
  const item = machine(1);
  item.records[0].details.checklistAnswers = Array.from({ length: 60 }, (_, index) => ({ label: `Item ${index}`, value: true }));
  const pdf = await completePdf('HU', '2026-10', [item], item.records, summary);
  assert.equal(pageCount(pdf), 3);
  assertA4Pages(pdf);
});

test('PDF reserva uma página para cada serviço da mesma máquina', async () => {
  const item = machine(1);
  item.records.push({ ...item.records[0], record_type: 'corrective' });
  const pdf = await completePdf('HU', '2026-10', [item], item.records, summary);
  assert.equal(pageCount(pdf), 4);
  assertA4Pages(pdf);
});
