const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const valid = (requestNumber, fields = {}) => ({ requestNumber, requestYear: '2026', requestDate: '2026-11-04',
  serviceCode: '223', serviceTypeName: 'CONSERTO DE CONDICIONADOR DE AR', equipmentIdentifier: '0158407',
  priority: 'normal', requestingOrg: 'SETOR DE MANUTENCAO', executionLocation: 'S ELETRO',
  serviceDescription: 'APARELHO NAO ESTA REFRIGELANDO', requesterName: 'Solicitante', requesterContact: '5743', ...fields });

function load(searches, options = {}) {
  const controls = new Map();
  const stored = new Map();
  const starts = []; const imports = [];
  let term; let index;
  const element = () => ({ dataset: {}, addEventListener(name, action) { this[name] = action; },
    setAttribute() {}, after() {}, focus() {}, replaceChildren() {}, append() {} });
  const control = name => { if (!controls.has(name)) controls.set(name, element()); return controls.get(name); };
  const image = { imageData: 'AA==', mediaType: 'image/png' };
  const ok = body => ({ ok: true, json: async () => body });
  const context = { AbortSignal, File: class {}, Uint8Array, atob: text => Buffer.from(text, 'base64').toString('binary'),
    window: { confirm: () => true, prepareServiceOrderImage: async () => image },
    localStorage: { getItem: () => 'login-token' }, sessionStorage: { getItem: key => stored.get(key) || null, setItem: (key, value) => stored.set(key, value) },
    document: { querySelector: control, head: { append() {} }, body: { append() {} }, addEventListener() {},
      createElement: () => ({ ...element(), querySelector: control }) },
    fetch: async (url, init = {}) => {
      const payload = init.body ? JSON.parse(init.body) : {};
      if (url.endsWith('/health')) return ok({ version: '20261105.1' });
      if (url.endsWith('/session')) return ok({ token: 'agent-session' });
      if (url.endsWith('/start')) { term = payload.serviceFilter; starts.push(payload); index = 0; return ok(image); }
      if (url.endsWith('/open-first')) return ok(image);
      if (url.endsWith('/next')) { index += 1; return ok(image); }
      if (url.endsWith('/stop')) return ok({ stopped: true });
      if (url.endsWith('/finish')) { if (options.stopAfterFirst && starts.length === 1) control('#uel-stop').click(); return ok({ finished: true }); }
      if (url.endsWith('/parse')) {
        if (payload.mode === 'verify-uel-filter') return ok({ fields: { situation: 'DIR. AO SETOR', executionOrgCode: '80',
          executionOrgNumber: '040700', serviceFilter: options.wrongFilter || term, requestFilter: '', requestYear: '2026', totalResults: searches[term].length } });
        return ok({ fields: searches[term][index] });
      }
      if (url.endsWith('/uel-import')) {
        imports.push(payload);
        return options.importError ? { ok: false, json: async () => ({ error: options.importError }) } : ok({ duplicate: false });
      }
      throw Error(`Unexpected fetch: ${url}`);
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../web/uel-auto-import.js'), 'utf8'), context);
  return { run: () => control('#uel-batch').click(), starts, imports, stored, state: control('#uel-state') };
}

test('duas buscas deduplicam numero/ano, ignoram outros tipos e mantem excecoes do Tipo 223', async () => {
  const app = load({ REFRIGE: [valid('029901'), valid('030087', { serviceCode: '110' }), valid('030088', { equipmentIdentifier: '' })],
    CONDICIONADO: [valid('29901'), valid('030052')] });
  await app.run();
  assert.deepEqual(app.starts.map(item => item.serviceFilter), ['REFRIGE', 'CONDICIONADO']);
  assert.deepEqual(app.imports.map(item => item.requestNumber), ['029901/2026', '030052/2026']);
  const exceptions = JSON.parse(app.stored.get('uel-auto-import-exceptions'));
  assert.equal(exceptions.length, 1);
  assert.equal(exceptions[0].requestNumber, '030088');
  assert.match(exceptions[0].reason, /equipmentIdentifier/);
  assert.match(app.state.textContent, /duplicadas: 1; fora do Tipo 223: 1; exceções: 1/);
});

test('busca vazia segue para o segundo termo e duas buscas vazias concluem', async () => {
  for (const second of [[], [valid('029901')]]) {
    const app = load({ REFRIGE: [], CONDICIONADO: second });
    await app.run();
    assert.equal(app.starts.length, 2);
    assert.equal(app.imports.length, second.length);
    assert.match(app.state.textContent, /Duas buscas concluídas/);
  }
});

test('filtro incorreto impede importacao e segunda busca', async () => {
  const app = load({ REFRIGE: [valid('029901')], CONDICIONADO: [] }, { wrongFilter: 'AR CONDICIONADO' });
  await app.run();
  assert.equal(app.starts.length, 1);
  assert.equal(app.imports.length, 0);
  assert.match(app.state.textContent, /não foram confirmados/);
});

test('repeticao na mesma busca ainda interrompe navegacao', async () => {
  const app = load({ REFRIGE: [valid('029901'), valid('29901')], CONDICIONADO: [] });
  await app.run();
  assert.equal(app.imports.length, 1);
  assert.equal(app.starts.length, 1);
  assert.match(app.state.textContent, /se repetiu na busca/);
});

test('parada entre buscas impede iniciar o segundo termo', async () => {
  const app = load({ REFRIGE: [valid('029901')], CONDICIONADO: [valid('030052')] }, { stopAfterFirst: true });
  await app.run();
  assert.equal(app.starts.length, 1);
  assert.equal(app.imports.length, 1);
  assert.match(app.state.textContent, /interrompido/);
});

test('Tipo 223 sem nome confirmado pausa sem salvar ou ignorar', async () => {
  const app = load({ REFRIGE: [valid('029901', { serviceTypeName: '' })], CONDICIONADO: [] });
  await app.run();
  assert.equal(app.imports.length, 0);
  assert.match(app.state.textContent, /Tipo 223 foi lido sem confirmar/);
});

test('erro de cadastro do Tipo 223 vira excecao e permite a segunda busca', async () => {
  const app = load({ REFRIGE: [valid('029901')], CONDICIONADO: [] }, { importError: 'equipment_not_found' });
  await app.run();
  assert.equal(app.starts.length, 2);
  const exceptions = JSON.parse(app.stored.get('uel-auto-import-exceptions'));
  assert.equal(exceptions.length, 1);
  assert.match(exceptions[0].reason, /patrimônio/);
});

test('ano divergente e erro inesperado impedem seguir o lote', async () => {
  for (const scenario of [{ fields: { requestYear: '2025' } }, { importError: 'server_error' }]) {
    const app = load({ REFRIGE: [valid('029901', scenario.fields)], CONDICIONADO: [] }, scenario);
    await app.run();
    assert.equal(app.starts.length, 1);
    assert.equal(app.state.dataset.error, 'true');
  }
});
