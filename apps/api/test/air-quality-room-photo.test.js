const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');

test('QAI exige foto da sala e usa o nome Qrcode/Sala', () => {
  const page = fs.readFileSync(
    'apps/pmoc_app/lib/features/checklist/checklist_page.dart',
    'utf8',
  );
  const migration = fs.readFileSync(
    'database/migrations/054_checklist_qualidade_ar_sala.sql',
    'utf8',
  );
  const samplesMigration = fs.readFileSync(
    'database/migrations/055_air_quality_multiple_samples.sql',
    'utf8',
  );
  const routes = fs.readFileSync('apps/api/src/app-routes.js', 'utf8');

  assert.match(page, /_airQualityRoomPhoto/);
  assert.match(page, /air_quality_room/);
  assert.match(page, /Adicionar amostra/);
  assert.match(page, /sampleKey: sample\.clientKey/);
  assert.match(migration, /Qrcode\/Sala/);
  assert.match(samplesMigration, /source_type, source_id, sample_key/);
  assert.match(routes, /body\.sampleKey/);
});
