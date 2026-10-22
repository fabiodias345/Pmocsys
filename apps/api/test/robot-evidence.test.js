const test = require('node:test');
const assert = require('node:assert/strict');

const {
  robotWasUsed,
  ROBOT_EVIDENCE_STATUS,
  createSessionCode,
  uploadPageUrl,
  requiredEvidenceReason,
  validateUploadFile,
  robotEvidenceValidationReason,
} = require('../src/robot-evidence');

test('resposta sim para servico sem robo dispensa link; nao exige arquivos', () => {
  const question = 'O serviço foi realizado sem utilização do robô?';
  const answers = (value) => [{ label: question, value }];
  assert.equal(robotWasUsed(answers(true)), false);
  assert.equal(robotWasUsed(answers(false)), true);
  assert.equal(robotEvidenceValidationReason({ serviceType: 'duct', checklistAnswers: answers(true) }), null);
  assert.equal(robotEvidenceValidationReason({ serviceType: 'duct', checklistAnswers: answers(false) }), 'robot_evidence_session_required');
  assert.equal(robotEvidenceValidationReason({ serviceType: 'duct', checklistAnswers: answers(false), sessionCode: 'ABCD2345', session: { status: ROBOT_EVIDENCE_STATUS.WAITING, fileCount: 0 } }), 'robot_evidence_files_required');
  assert.equal(robotEvidenceValidationReason({ serviceType: 'duct', checklistAnswers: answers(false), sessionCode: 'ABCD2345', session: { status: ROBOT_EVIDENCE_STATUS.RECEIVED, fileCount: 1 } }), null);
});

test('gera código curto não vazio para uma sessão de evidências', () => {
  const code = createSessionCode();

  assert.match(code, /^[A-Z2-9]{8}$/);
});

test('monta link recuperavel para envio das evidencias do robo', () => {
  assert.equal(
    uploadPageUrl('ABCD2345'),
    'http://localhost:4173/evidencias-robo.html?code=ABCD2345',
  );
});

test('link do robo usa endereco publico do web quando nao ha configuracao especifica', () => {
  const previousWeb = process.env.WEB_BASE_URL;
  const previousRobotWeb = process.env.PMOC_WEB_PUBLIC_URL;
  try {
    delete process.env.PMOC_WEB_PUBLIC_URL;
    process.env.WEB_BASE_URL = 'https://example.test/';
    assert.equal(uploadPageUrl('ABCD2345'), 'https://example.test/evidencias-robo.html?code=ABCD2345');
    process.env.PMOC_WEB_PUBLIC_URL = 'https://robot.example.test';
    assert.equal(uploadPageUrl('ABCD2345'), 'https://robot.example.test/evidencias-robo.html?code=ABCD2345');
  } finally {
    if (previousWeb === undefined) delete process.env.WEB_BASE_URL;
    else process.env.WEB_BASE_URL = previousWeb;
    if (previousRobotWeb === undefined) delete process.env.PMOC_WEB_PUBLIC_URL;
    else process.env.PMOC_WEB_PUBLIC_URL = previousRobotWeb;
  }
});

test('identifica assinatura ausente antes de avaliar as evidencias do robo', () => {
  assert.equal(
    requiredEvidenceReason({
      checklistAnswers: [{ fieldId: 1, value: true }],
      photos: [{ data: 'foto' }],
      signature: null,
      responsible: null,
    }),
    'signature_required',
  );
});

test('permite limpeza de filtro sem assinatura e mantém assinatura nos demais serviços', () => {
  const evidence = {
    checklistAnswers: [{ fieldId: 1, value: true }],
    photos: [{ data: 'foto' }],
    signature: null,
    responsible: null,
  };
  assert.equal(requiredEvidenceReason({ ...evidence, requireSignature: false }), null);
  assert.equal(requiredEvidenceReason(evidence), 'signature_required');
  assert.equal(requiredEvidenceReason({ ...evidence, responsible: { status: 'absent', reason: 'Sem responsável' } }), 'signature_required');
  assert.equal(requiredEvidenceReason({ ...evidence, responsible: { status: 'refused', reason: 'Recusou' } }), 'signature_required');
});

test('impede concluir duto com robo usado enquanto a sessao nao recebeu arquivos', () => {
  const answers = [{ label: 'Limpeza mecanica com robo realizada?', value: true }];

  assert.equal(
    robotEvidenceValidationReason({
      serviceType: 'duct',
      checklistAnswers: answers,
      sessionCode: 'ABCD2345',
      session: { status: ROBOT_EVIDENCE_STATUS.WAITING, fileCount: 0 },
    }),
    'robot_evidence_files_required',
  );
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
