const test = require('node:test');
const assert = require('node:assert/strict');
const { pool } = require('../src/db');
const { handleDashboardSummary } = require('../src/dashboard-summary');

test('resumo soma os quatro indicadores e mantém progresso e percentual por equipe', async (t) => {
  const query = t.mock.method(pool, 'query');
  query.mock.mockImplementationOnce(async () => ({ rows: [
    { id: '1', name: 'Alfa', meta: 12, realizadas: 3, em_execucao: 2, atrasados: 6 },
    { id: '2', name: 'Bravo', meta: 8, realizadas: 8, em_execucao: 0, atrasados: 0 },
    { id: '3', name: 'Charlie', meta: 0, realizadas: 0, em_execucao: 0, atrasados: 0 },
  ] }), 0);
  query.mock.mockImplementationOnce(async () => ({ rows: [] }), 1);
  let body;
  const response = {
    writeHead(status) { assert.equal(status, 200); },
    end(value) { body = JSON.parse(value); },
  };
  await handleDashboardSummary({}, response, { companyId: '7', establishmentId: '8', role: 'technician' },
    new URL('http://localhost/dashboard/summary'));
  assert.deepEqual(body.totals, { atribuidos: 20, concluidos: 11, emExecucao: 2, atrasados: 6 });
  assert.deepEqual(body.teams.map((team) => team.percent), [25, 100, 0]);
  assert.equal(body.teams[0].emExecucao, 2);
  assert.equal(body.teams[0].atrasados, 6);
  assert.deepEqual(query.mock.calls[0].arguments[1], ['7', '8']);
});
