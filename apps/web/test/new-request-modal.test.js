const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const historyScript = fs.readFileSync(
  path.join(__dirname, '..', 'service-order-history.js'),
  'utf8',
);

test('modal de nova solicitacao nao fecha ao clicar fora do formulario', () => {
  assert.match(historyScript, /requestModal\.onclick\s*=\s*null/);
});
