const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

function load(fetch) {
  const links = [];
  const context = { window: {}, AbortSignal, fetch, setTimeout: callback => callback(), document: {
    createElement() { const link = { click() { links.push(this.href); }, remove() {} }; return link; },
    body: { append() {} }
  } };
  vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname, '../web/uel-agent-launcher.js'), 'utf8'), context);
  return { launcher: context.window.UelAgentLauncher, links };
}

test('health exige versão compatível e agente pronto', async () => {
  const { launcher } = load(async () => ({ ok: true, json: async () => ({ ready: true, version: 'old' }) }));
  await assert.rejects(launcher.probe(), /desatualizado/);
  const previous = load(async () => ({ ok: true, json: async () => ({ ready: true, version: '20261105.1' }) }));
  await assert.rejects(previous.launcher.probe(), /desatualizado/);
  const current = load(async () => ({ ok: true, json: async () => ({ ready: true, version: '20261105.2' }) }));
  assert.equal((await current.launcher.probe()).ready, true);
});

test('iniciar só abre o protocolo fixo e verifica health; não chama importação', async () => {
  const urls = [];
  const { launcher, links } = load(async url => {
    urls.push(url);
    return { ok: true, json: async () => ({ ready: true, version: '20261105.2' }) };
  });
  await launcher.start();
  assert.deepEqual(links, ['pmocsys-robot://start']);
  assert.deepEqual(urls, ['http://127.0.0.1:8765/health']);
});

test('sem instalação ou autorização para abrir, encerra espera e orienta instalação', async () => {
  const { launcher } = load(async () => { throw Error('Failed to fetch'); });
  await assert.rejects(launcher.start(), /instalador/);
});

test('a tela exige confirmação da consulta UEL antes de abrir o robô', () => {
  const controls = new Map();
  const element = () => ({ dataset: {}, addEventListener(name, action) { this[name] = action; }, setAttribute() {}, after() {}, focus() {}, replaceChildren() {}, append() {} });
  const control = name => { if (!controls.has(name)) controls.set(name, element()); return controls.get(name); };
  let starts = 0;
  const context = { window: { confirm: () => false, UelAgentLauncher: { start() { starts += 1; return Promise.resolve({ version: '20261105.2' }); } } },
    localStorage: { getItem: () => null }, sessionStorage: { getItem: () => null, setItem() {} },
    document: { querySelector: control, head: { append() {} }, body: { append() {} }, addEventListener() {}, createElement() { return { ...element(), querySelector: control }; } }
  };
  vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname, '../web/uel-auto-import.js'), 'utf8'), context);
  control('#uel-start-robot').click();
  assert.equal(starts, 0);
  context.window.confirm = text => { assert.match(text, /Consulta de Solicitação de Serviço/); return true; };
  control('#uel-start-robot').click();
  assert.equal(starts, 1);
});
