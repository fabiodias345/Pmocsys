const fs = require('node:fs');
const test = require('node:test');
const assert = require('node:assert/strict');

const script = fs.readFileSync('apps/web/agenda.js', 'utf8');

test('agenda abre no modo automático e busca os padrões persistidos', () => {
  assert.match(script, /let scheduleMode = 'automatic';/);
  assert.match(script, /request\('\/agenda\/standards'\)/);
});

test('manual mostra a etapa da preventiva somente para higienização', () => {
  assert.match(script, /<option value="both">Ambas<\/option>/);
  assert.match(script, /stage\.hidden = select\.value !== 'hygienization';/);
});
