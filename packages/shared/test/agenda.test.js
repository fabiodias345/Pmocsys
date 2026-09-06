const test = require('node:test');
const assert = require('node:assert/strict');
const {
  PERIODICITY_DAYS,
  normalizeCriticality,
  periodicityDays,
  computeNextDue,
  isDue,
  daysOverdue,
  isWorkingDay,
  nextWorkingDay,
  monthKey,
  endOfMonthKey,
  filterCleaningSuppressed,
} = require('../src/domain');

test('periodicidade do filtro é mensal para todas as máquinas', () => {
  assert.equal(periodicityDays('filter_cleaning', 'ALTA'), 30);
  assert.equal(periodicityDays('filter_cleaning', null), 30);
});

test('higienização depende da criticidade: ALTA 90, MEDIA 180, BAIXA 365; sem criticidade = BAIXA', () => {
  assert.equal(periodicityDays('hygienization', 'ALTA'), 90);
  assert.equal(periodicityDays('hygienization', 'MEDIA'), 180);
  assert.equal(periodicityDays('hygienization', 'BAIXA'), 365);
  assert.equal(periodicityDays('hygienization', null), 365);
  assert.equal(periodicityDays('hygienization', ''), 365);
});

test('normaliza criticidade com acento e caixa mista', () => {
  assert.equal(normalizeCriticality('Média'), 'MEDIA');
  assert.equal(normalizeCriticality(' alta '), 'ALTA');
  assert.equal(normalizeCriticality(''), null);
  assert.equal(normalizeCriticality(null), null);
  assert.equal(periodicityDays('hygienization', 'Média'), 180);
});

test('computeNextDue soma os dias de periodicidade à última conclusão', () => {
  assert.equal(computeNextDue('2026-09-01', 'filter_cleaning', 'ALTA'), '2026-10-01');
  assert.equal(computeNextDue('2026-09-01', 'hygienization', 'ALTA'), '2026-11-30');
  assert.equal(computeNextDue('2026-09-01', 'hygienization', 'MEDIA'), '2027-02-28');
  assert.equal(computeNextDue('2026-01-01', 'hygienization', 'BAIXA'), '2027-01-01');
});

test('máquina nunca executada está vencida', () => {
  assert.equal(isDue(null, 'filter_cleaning', 'ALTA', '2026-09-01'), true);
  assert.equal(isDue(null, 'hygienization', 'BAIXA', '2026-09-01'), true);
  assert.equal(daysOverdue(null, 'filter_cleaning', 'ALTA', '2026-09-01'), 9999);
});

test('máquina sem criticidade é tratada como BAIXA na agenda', () => {
  assert.equal(periodicityDays('hygienization', null), 365);
  assert.equal(isDue(null, 'hygienization', null, '2026-09-01'), true); // nunca executada → vencida
  assert.equal(isDue('2026-08-01', 'hygienization', null, '2026-09-01'), false); // ainda dentro do ciclo BAIXA
  assert.equal(daysOverdue(null, 'hygienization', null, '2026-09-01'), 9999);
});

test('isDue respeita a data alvo (vence 30 dias após a conclusão)', () => {
  assert.equal(isDue('2026-08-20', 'filter_cleaning', 'ALTA', '2026-09-18'), false);
  assert.equal(isDue('2026-08-20', 'filter_cleaning', 'ALTA', '2026-09-19'), true);
  assert.equal(isDue('2026-08-20', 'hygienization', 'ALTA', '2026-11-17'), false);
  assert.equal(isDue('2026-08-20', 'hygienization', 'ALTA', '2026-11-18'), true);
});

test('daysOverdue conta atraso em dias', () => {
  assert.equal(daysOverdue('2026-08-01', 'filter_cleaning', 'ALTA', '2026-09-05'), 5);
  assert.equal(daysOverdue('2026-08-01', 'filter_cleaning', 'ALTA', '2026-08-25'), 0);
});

test('dias úteis ignoram fim de semana', () => {
  assert.equal(isWorkingDay('2026-09-04'), true); // sexta
  assert.equal(isWorkingDay('2026-09-05'), false); // sábado
  assert.equal(isWorkingDay('2026-09-06'), false); // domingo
  assert.equal(nextWorkingDay(new Date('2026-09-04T10:00:00')), '2026-09-04');
  assert.equal(nextWorkingDay(new Date('2026-09-05T10:00:00')), '2026-09-07');
  assert.equal(nextWorkingDay(new Date('2026-09-06T10:00:00')), '2026-09-07');
});

test('PERIODICITY_DAYS espelha as regras de negócio', () => {
  assert.deepEqual(PERIODICITY_DAYS.hygienization, { ALTA: 90, MEDIA: 180, BAIXA: 365 });
});

test('monthKey e endOfMonthKey delimitam o mês da data alvo', () => {
  assert.equal(monthKey('2026-09-04'), '2026-09');
  assert.equal(endOfMonthKey('2026-09-04'), '2026-09-30');
  assert.equal(endOfMonthKey('2026-02-10'), '2026-02-28');
});

test('filtro é suprimido no mês da higienização (anti-duplicação)', () => {
  // Nunca higienizada: 1ª higienização pendente → filtro aguarda.
  assert.equal(filterCleaningSuppressed(null, 'ALTA', '2026-09-04'), true);
  // Higienizada no próprio mês → sem filtro no mês.
  assert.equal(filterCleaningSuppressed('2026-09-10', 'ALTA', '2026-09-04'), true);
  // ALTA higienizada em 15/08 → próxima 13/11: setembro fica livre para o filtro.
  assert.equal(filterCleaningSuppressed('2026-08-15', 'ALTA', '2026-09-04'), false);
  // Em novembro (mês da próxima higienização) o filtro volta a ser suprimido.
  assert.equal(filterCleaningSuppressed('2026-08-15', 'ALTA', '2026-11-06'), true);
  // BAIXA (anual): filtro liberado nos meses entre higienizações.
  assert.equal(filterCleaningSuppressed('2026-08-15', 'BAIXA', '2027-06-03'), false);
});