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
  assert.equal(result.files[0].url, 'http://localhost:3003/evidence-files/ABCD2345/7');
});
