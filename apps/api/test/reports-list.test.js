const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { reportListRow } = require('../src/reports');

test('lista omite detalhes pesados de todas as etapas sem alterar a ficha', () => {
  const stage = { source_id: 1, has_photos: true, temperature_summary: '21 C', details: { photos: ['photo-data'], signature: 'signature-data' } };
  const row = { ...stage, preventive: { evaporator: stage, condenser: null } };
  const result = reportListRow(row);
  assert.equal(result.detailsLoaded, false);
  assert.equal(result.details, undefined);
  assert.equal(result.preventive.evaporator.details, undefined);
  assert.equal(result.preventive.condenser, null);
  assert.equal(result.has_photos, true);
  assert.equal(result.temperature_summary, '21 C');
  assert.deepEqual(stage.details.photos, ['photo-data']);
});

const source = fs.readFileSync(path.join(__dirname, '../../web/relatorios.js'), 'utf8');
const lazyLoad = source.slice(source.indexOf('async function loadAudit('), source.indexOf('function closeAudit()'));

test('ficha carrega detalhes sob demanda e reutiliza os dados ao reabrir', async () => {
  const row = { equipment_id: '7', source_id: '42', source_type: 'app', detailsLoaded: false };
  const detail = { ...row, details: { photos: ['photo-data'] } };
  const data = { rows: [row] };
  let calls = 0;
  let opened = 0;
  const request = async (url) => {
    calls++;
    const params = new URL(url, 'https://example.test').searchParams;
    assert.equal(params.get('view'), null);
    assert.equal(params.get('equipmentId'), '7');
    assert.equal(params.get('from'), '2026-10-01');
    return { rows: [detail] };
  };
  const load = new Function('request', 'currentData', 'loadedReportQuery', 'URLSearchParams', 'openAudit', `${lazyLoad}; return loadAudit;`)(request, data, 'view=summary&from=2026-10-01', URLSearchParams, () => { opened++; assert.deepEqual(data.rows[0].details.photos, ['photo-data']); });
  const button = { disabled: false };
  await load(0, button);
  await load(0, button);
  assert.equal(calls, 1);
  assert.equal(opened, 2);
  assert.equal(button.disabled, false);
});
