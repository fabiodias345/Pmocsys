const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../src/server');

test('health retorna status operacional', async (t) => {
  const server = createServer();
  t.after(() => server.close());
  await new Promise((resolve) => server.listen(0, resolve));
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { service: 'pmocsys-api', status: 'ok' });
});

test('rota desconhecida retorna 404', async (t) => {
  const server = createServer();
  t.after(() => server.close());
  await new Promise((resolve) => server.listen(0, resolve));
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/unknown`);
  assert.equal(response.status, 404);
});
