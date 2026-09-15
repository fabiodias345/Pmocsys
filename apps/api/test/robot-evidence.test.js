const test = require('node:test');
const assert = require('node:assert/strict');

const {
  ROBOT_EVIDENCE_STATUS,
  createSessionCode,
  validateUploadFile,
} = require('../src/robot-evidence');

test('gera código curto não vazio para uma sessão de evidências', () => {
  const code = createSessionCode();

  assert.match(code, /^[A-Z2-9]{8}$/);
});

test('aceita fotos e vídeo dentro dos limites', () => {
  assert.deepEqual(
    validateUploadFile({ name: 'interno-01.jpg', type: 'image/jpeg', size: 1024 }),
    { ok: true },
  );
  assert.deepEqual(
    validateUploadFile({ name: 'limpeza.mp4', type: 'video/mp4', size: 1024, durationSeconds: 45 }),
    { ok: true },
  );
});

test('rejeita arquivo vazio, arquivo grande e vídeo acima de 45 segundos', () => {
  assert.equal(validateUploadFile({ name: 'vazio.jpg', type: 'image/jpeg', size: 0 }).code, 'empty_file');
  assert.equal(validateUploadFile({ name: 'grande.jpg', type: 'image/jpeg', size: 51 * 1024 * 1024 }).code, 'file_too_large');
  assert.equal(validateUploadFile({ name: 'longo.mp4', type: 'video/mp4', size: 1024, durationSeconds: 46 }).code, 'video_too_long');
});

test('expõe o status inicial aguardando arquivos', () => {
  assert.equal(ROBOT_EVIDENCE_STATUS.WAITING, 'AGUARDANDO ARQUIVOS');
  assert.equal(ROBOT_EVIDENCE_STATUS.RECEIVED, 'ARQUIVOS RECEBIDOS');
});
