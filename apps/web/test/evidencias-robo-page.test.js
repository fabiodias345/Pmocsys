const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('a página orienta e permite revisar fotos e vídeo antes do envio', () => {
  const html = read('evidencias-robo.html');
  const script = read('evidencias-robo.js');

  assert.match(html, /id="file-summary"/);
  assert.match(html, /id="file-help"/);
  assert.match(html, /id="clear-files"/);
  assert.match(script, /describeFileIssue/);
  assert.match(script, /removeFile/);
});

test('a página diferencia o limite de tamanho e duração do vídeo', () => {
  const script = read('evidencias-robo.js');

  assert.match(script, /50 MB/);
  assert.match(script, /45 segundos/);
  assert.match(script, /video_too_large/);
  assert.match(script, /video_too_long/);
});
