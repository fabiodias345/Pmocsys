const test = require('node:test');
const assert = require('node:assert/strict');
const { parseServiceOrder } = require('../src/service-order-ai');

test('leitor de IA exige resposta estruturada completa e reserva saída para os campos', async (t) => {
  for (const scenario of [
    { name: 'campos válidos', content: '{"requestNumber":"029501","requestYear":"2026"}', finish: 'stop', status: 200 },
    { name: 'cabeçalho UEL solicita JSON explicitamente', mode: 'verify-uel-identity', content: '{"requestNumber":"029501","requestYear":"2026","requestDateText":"10/11/2026"}', finish: 'stop', status: 200 },
    { name: 'resposta cortada mesmo com JSON válido', content: '{"requestNumber":"029501"}', finish: 'length', status: 502 },
    { name: 'metadados sem os campos', content: '{"type":"json_object"}', finish: 'stop', status: 502 },
    { name: 'JSON incompleto', content: '{"requestNumber":', finish: 'stop', status: 502 },
    { name: 'array em vez de objeto', content: '[]', finish: 'stop', status: 502 },
  ]) await t.test(scenario.name, async (t) => {
    const oldKey = process.env.DEEPSEEK_API_KEY;
    process.env.DEEPSEEK_API_KEY = 'test-key';
    t.after(() => { if (oldKey === undefined) delete process.env.DEEPSEEK_API_KEY; else process.env.DEEPSEEK_API_KEY = oldKey; });
    t.mock.method(console, 'error', () => {});
    t.mock.method(global, 'fetch', async (_url, options) => {
      const payload = JSON.parse(options.body);
      assert.deepEqual(payload.thinking, { type: 'disabled' });
      assert.equal(payload.max_tokens, 8192);
      if (payload.response_format.type === 'json_object' && !/\bjson\b/i.test(payload.messages[0].content[0].text)) {
        return { ok: false, status: 400, json: async () => ({}) };
      }
      return { ok: true, json: async () => ({ choices: [{ finish_reason: scenario.finish, message: { content: scenario.content } }] }) };
    });
    const raw = JSON.stringify({ mediaType: 'image/png', imageData: 'data:image/png;base64,aGVsbG8=', mode: scenario.mode });
    const request = { method: 'POST', headers: {}, async *[Symbol.asyncIterator]() { yield raw; } };
    const response = { writeHead(status) { this.status = status; }, end(body) { this.body = JSON.parse(body); } };
    await parseServiceOrder(request, response, {});
    assert.equal(response.status, scenario.status);
    if (scenario.status === 502) assert.equal(response.body.error, 'ai_invalid_result');
  });
});
