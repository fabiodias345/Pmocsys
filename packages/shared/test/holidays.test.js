const test = require('node:test');
const assert = require('node:assert/strict');
const { nationalHolidayKeys, nationalHolidaySet, easterSunday } = require('../src/holidays');

test('feriados nacionais fixos de 2026', () => {
  const keys = nationalHolidayKeys(2026);
  for (const expected of ['2026-01-01', '2026-04-21', '2026-05-01', '2026-09-07', '2026-10-12', '2026-11-02', '2026-11-15', '2026-12-25']) {
    assert.ok(keys.includes(expected), `${expected} deveria ser feriado`);
  }
});

test('07/09/2026 é feriado (Independência) e 14/09 não é', () => {
  const set = nationalHolidaySet([2026]);
  assert.ok(set.has('2026-09-07'));
  assert.ok(!set.has('2026-09-14'));
  assert.ok(!set.has('2026-09-15'));
});

test('feriados móveis derivam da Páscoa', () => {
  assert.equal(easterSunday(2026), '2026-04-05'); // domingo de Páscoa 2026
  const keys = nationalHolidayKeys(2026);
  assert.ok(keys.includes('2026-02-17'), 'carnaval 2026 (Páscoa − 47 dias)');
  assert.ok(keys.includes('2026-04-03'), 'sexta-feira santa 2026 (Páscoa − 2)');
  assert.ok(keys.includes('2026-06-04'), 'corpus christi 2026 (Páscoa + 60)');
});

test('dias fora do calendário não são feriados', () => {
  const set = nationalHolidaySet([2026, 2027]);
  assert.ok(!set.has('2026-08-15'));
  assert.ok(!set.has('2027-01-02'));
});
