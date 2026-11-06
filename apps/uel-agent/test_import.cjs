const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const valid = (requestNumber, fields = {}) => ({ requestNumber, requestYear: '2026', requestDate: '2026-11-04',
  serviceCode: '223', serviceTypeName: 'CONSERTO DE CONDICIONADOR DE AR', airConditioningStatus: 'yes', equipmentIdentifier: '0158407',
  priority: 'normal', requestingOrg: 'SETOR DE MANUTENCAO', uelRequestingOrg: '80 HU', executionLocation: 'S ELETRO',
  serviceDescription: 'APARELHO NAO ESTA REFRIGELANDO', requesterName: 'Solicitante', requesterContact: '5743', requesterEmail: 'solicitante@uel.br', ...fields });

function load(searches, options = {}) {
  const controls = new Map();
  const starts = []; const imports = []; const storedExceptions = [];
  let index = 0;
  const element = () => ({ dataset: {}, children: [], hidden: false, disabled: false, value: '', textContent: '',
    addEventListener(name, action) { this[`on${name}`] = action; }, click() { return this.onclick?.(); },
    setAttribute() {}, after() {}, focus() {}, replaceChildren() { this.children = []; }, append(...items) { this.children.push(...items); } });
  const control = name => { if (!controls.has(name)) controls.set(name, element()); return controls.get(name); };
  control('#uel-date-start').value = options.dateStart || '2026-11-01';
  control('#uel-date-end').value = options.dateEnd || '2026-11-05';
  const image = { imageData: 'AA==', mediaType: 'image/png' };
  const ok = body => ({ ok: true, json: async () => body });
  const context = { AbortSignal, File: class {}, Uint8Array, atob: text => Buffer.from(text, 'base64').toString('binary'),
    window: { confirm: () => true, prepareServiceOrderImage: async () => image },
    localStorage: { getItem: () => 'login-token' },
    document: { querySelector: control, head: { append() {} }, body: { append() {} }, addEventListener() {}, createTextNode: text => ({ textContent: text }),
      createElement: () => ({ ...element(), querySelector: control }) },
    fetch: async (url, init = {}) => {
      const payload = init.body ? JSON.parse(init.body) : {};
      if (url.endsWith('/health')) return ok({ version: '20261105.2' });
      if (url.endsWith('/session')) return ok({ token: 'agent-session' });
      if (url.endsWith('/start')) { starts.push(payload); index = 0; return ok(image); }
      if (url.endsWith('/open-first')) return ok(image);
      if (url.endsWith('/next')) { index += 1; return ok(image); }
      if (url.endsWith('/stop')) return ok({ stopped: true });
      if (url.endsWith('/finish')) { if (options.stopAfterFirst && starts.length === 1) control('#uel-stop').click(); return ok({ finished: true }); }
      if (url.endsWith('/parse')) {
        if (payload.mode === 'verify-uel-filter') return ok({ fields: { situation: 'DIR. AO SETOR', executionOrgCode: '80',
          executionOrgNumber: '040700', serviceFilter: options.nonemptyServiceFilter || '', requestFilter: '', requestYear: '2026',
          dateStart: '01/11/2026', dateEnd: '05/11/2026', totalResults: searches.length } });
        return ok({ fields: searches[index] });
      }
      if (url.endsWith('/uel-import/exceptions') && init.method === 'GET') return ok({ exceptions: storedExceptions });
      if (url.endsWith('/uel-import/exceptions') && init.method === 'POST') {
        const exception = { ...payload, id: storedExceptions.length + 1, status: 'pending', emailStatus: 'not_sent' };
        storedExceptions.push(exception); return ok({ exception });
      }
      if (url.endsWith('/uel-import')) {
        imports.push(payload);
        return options.importError ? { ok: false, json: async () => ({ error: options.importError }) } : ok({ duplicate: false });
      }
      throw Error(`Unexpected fetch: ${url}`);
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../web/uel-auto-import.js'), 'utf8'), context);
  return { run: () => control('#uel-batch').click(), starts, imports, exceptions: storedExceptions, state: control('#uel-state') };
}

test('busca sem ServiÃ§o Sol. importa instalaÃ§Ã£o sem FUEL, exige FUEL na corretiva e sÃ³ excepciona ar-condicionado', async () => {
  const app = load([
    valid('030001', { serviceCode: '22', serviceTypeName: '22 - INSTALACAO DE CONDICIONADORES DE AR', equipmentIdentifier: '' }),
    valid('030002', { equipmentIdentifier: '' }),
    valid('030003'),
    valid('030004', { serviceCode: '231', serviceTypeName: 'CONSERTO DE EQUIPAMENTO DE REFRIGERAÃ‡ÃƒO' }),
    valid('030005', { serviceCode: '230', serviceTypeName: 'CONSERTO DE ELETRODOMÃ‰STICO', airConditioningStatus: 'no' }),
    valid('030006', { airConditioningStatus: 'uncertain' }),
  ]);
  await app.run();
  assert.deepEqual(app.starts, [{ dateStart: '2026-11-01', dateEnd: '2026-11-05' }]);
  assert.deepEqual(app.imports.map(item => [item.requestNumber, item.serviceType]), [['030001/2026', 'movement'], ['030003/2026', 'corrective']], `${app.state.textContent} ${JSON.stringify(app.exceptions.map(x => x.reason))}`);
  assert.equal(app.exceptions.length, 3);
  assert.match(app.exceptions[0].reason, /FUEL\/QR Code/);
  assert.match(app.exceptions[1].reason, /cÃ³digo UEL 231/);
  assert.match(app.exceptions[2].reason, /nÃ£o conseguiu confirmar/);
  assert.match(app.state.textContent, /salvas: 2; duplicadas: 0; fora do escopo: 1; exceÃ§Ãµes: 3/);
});

test('nenhum resultado no perÃ­odo conclui sem abrir solicitaÃ§Ãµes', async () => {
  const app = load([]);
  await app.run();
  assert.equal(app.starts.length, 1);
  assert.equal(app.imports.length, 0);
  assert.match(app.state.textContent, /nenhuma solicitaÃ§Ã£o no perÃ­odo/);
});

test('datas invÃ¡lidas impedem iniciar o agente', async () => {
  const app = load([valid('030001')], { dateStart: '2026-11-05', dateEnd: '2026-11-01' });
  await app.run();
  assert.equal(app.starts.length, 0);
  assert.match(app.state.textContent, /duas datas vÃ¡lidas/);
});

test('filtro diferente das datas ou com ServiÃ§o Sol. preenchido impede a leitura', async () => {
  for (const option of [{ dateStart: '2026-10-31' }, { nonemptyServiceFilter: '223' }]) {
    const app = load([valid('030001')], option);
    await app.run();
    assert.equal(app.imports.length, 0);
    assert.match(app.state.textContent, /nÃ£o foram confirmados/);
  }
});

test('erro de cadastro vira exceÃ§Ã£o persistente e o lote continua', async () => {
  const app = load([valid('030001'), valid('030002')], { importError: 'equipment_not_found' });
  await app.run();
  assert.equal(app.imports.length, 2);
  assert.equal(app.exceptions.length, 2);
  assert.match(app.exceptions[0].reason, /nÃ£o foi encontrado/);
  assert.match(app.state.textContent, /exceÃ§Ãµes: 2/);
});
