// Feriados nacionais brasileiros (fixos + móveis calculados via Páscoa).
// Funções puras, sem banco. Feriados municipais e bloqueios pontuais do admin
// ficam na tabela `non_working_days` (por empresa) — o motor combina os dois.
const pad = (value) => String(value).padStart(2, '0');
const toKey = (year, month, day) => `${year}-${pad(month)}-${pad(day)}`;

function addDaysToKey(dateKey, days) {
  const value = new Date(`${dateKey}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return toKey(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
}

// Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, válido 1900–2099).
function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return toKey(year, month, day);
}

// Feriados nacionais FIXOS (dia/mês).
const FIXED_HOLIDAYS = [
  [1, 1],    // Confraternização Universal
  [4, 21],   // Tiradentes
  [5, 1],    // Dia do Trabalho
  [9, 7],    // Independência do Brasil
  [10, 12],  // Nossa Senhora Aparecida
  [11, 2],   // Finados
  [11, 15],  // Proclamação da República
  [11, 20],  // Consciência Negra (nacional)
  [12, 25],  // Natal
];

// Dias de deslocamento a partir da Páscoa (feriados móveis).
const MOVABLE_FROM_EASTER = [
  -47, // Carnaval (terça-feira)
  -2,  // Sexta-feira Santa
  60,  // Corpus Christi
];

// Chaves (YYYY-MM-DD) de todos os feriados nacionais de um ano.
function nationalHolidayKeys(year) {
  const keys = FIXED_HOLIDAYS.map(([month, day]) => toKey(year, month, day));
  const easter = easterSunday(year);
  for (const offset of MOVABLE_FROM_EASTER) keys.push(addDaysToKey(easter, offset));
  return keys;
}

// Um Set com os feriados nacionais dos anos informados (para lookup rápido).
function nationalHolidaySet(years) {
  const set = new Set();
  for (const year of years) for (const key of nationalHolidayKeys(year)) set.add(key);
  return set;
}

module.exports = { nationalHolidayKeys, nationalHolidaySet, easterSunday, addDaysToKey };
