const test = require('node:test');
const assert = require('node:assert/strict');
const { wmoInfo, dateKey, addDays, todayKey } = require('../src/weather');

test('wmoInfo: códigos comuns têm descrição e ícone', () => {
  assert.equal(wmoInfo(0).label, 'Céu limpo');
  assert.equal(wmoInfo(63).label, 'Chuva');
  assert.equal(wmoInfo(95).label, 'Tempestade');
  assert.ok(wmoInfo(63).icon.length > 0);
});

test('wmoInfo: código desconhecido cai no fallback', () => {
  const info = wmoInfo(999);
  assert.equal(info.label, 'Sem dados');
});

test('dateKey e addDays funcionam em chaves YYYY-MM-DD', () => {
  assert.equal(dateKey('2026-09-07T12:00:00Z'), '2026-09-07');
  assert.equal(addDays('2026-09-30', 1), '2026-10-01');
  assert.equal(addDays('2026-09-07', -1), '2026-09-06');
});

test('todayKey devolve a data atual no formato YYYY-MM-DD', () => {
  assert.match(todayKey(), /^\d{4}-\d{2}-\d{2}$/);
});
