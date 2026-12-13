const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { mock } = require('node:test');
const { handleUelImportExceptions } = require('../src/uel-import-exceptions');
const { pool } = require('../src/db');

function request(method = 'DELETE') {
  const value = Readable.from([]);
  value.method = method;
  value.headers = {};
  return value;
}

function response() {
  return { writeHead(status) { this.status = status; }, end(body) { this.body = JSON.parse(body); } };
}

test('Administrador HU pode limpar exceções da própria empresa, sem apagar avisos em envio', async (t) => {
  const query = mock.method(pool, 'query', async () => ({ rows: [{ id: 1 }, { id: 2 }], rowCount: 2 }));
  t.after(() => mock.restoreAll());
  const res = response();
  await handleUelImportExceptions(request(), res, { companyId: 12, role: 'admin' }, new URL('http://localhost/uel-import/exceptions'));
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { deleted: 2 });
  assert.match(query.mock.calls[0].arguments[0], /company_id=\$1 AND email_status <> 'sending'/);
  assert.deepEqual(query.mock.calls[0].arguments[1], [12]);
});

test('Administrador AEHU não pode limpar as exceções gerais', async (t) => {
  const query = mock.method(pool, 'query', async () => ({ rows: [], rowCount: 0 }));
  t.after(() => mock.restoreAll());
  const res = response();
  await handleUelImportExceptions(request(), res, { companyId: 12, role: 'admin_financial', establishmentId: 22 }, new URL('http://localhost/uel-import/exceptions'));
  assert.equal(res.status, 403);
  assert.equal(query.mock.callCount(), 0);
});
