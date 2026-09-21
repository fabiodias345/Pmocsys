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

  assert.match(page, /_airQualityRoomPhoto/);
  assert.match(page, /air_quality_room/);
  assert.match(migration, /Qrcode\/Sala/);
});
