const test = require('node:test');
const assert = require('node:assert/strict');

const { robotEvidencePdfData } = require('../src/reports');

test('prepara indicação e link clicável das evidências do robô para PDF', () => {
  const result = robotEvidencePdfData({
    code: 'ABCD2345',
    status: 'ARQUIVOS RECEBIDOS',
    files: [{ id: 7, name: 'limpeza.mp4' }],
  });

  assert.equal(result.label, 'Evidências internas produzidas pelo robô');
  assert.equal(result.status, 'ARQUIVOS RECEBIDOS');
  assert.match(result.files[0].url, /\/evidencias-robo\.html\?code=ABCD2345&file=7$/);
});
