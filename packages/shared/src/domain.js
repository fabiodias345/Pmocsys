const USER_ROLES = Object.freeze(['admin', 'manager', 'technician', 'viewer']);
const SERVICE_ORDER_STATUSES = Object.freeze([
  'planned',
  'scheduled',
  'in_progress',
  'completed',
  'cancelled',
]);

const SERVICE_TYPES = Object.freeze(['filter_cleaning', 'hygienization', 'condenser_cleaning']);
const SERVICE_LABELS = Object.freeze({
  filter_cleaning: 'Limpeza de filtro',
  condenser_cleaning: 'Limpeza de condensadora',
  hygienization: 'Higienização',
});
// Duração média por serviço (min). Filtro: 9.6 min → 50/dia por equipe de
// filtro com jornada de 480 min → 100 filtros/dia com as duas equipes do HU
// (regra operacional aprovada). Higienização: 90 min → 5/dia por equipe.
const SERVICE_DURATION_MINUTES = Object.freeze({ filter_cleaning: 9.6, hygienization: 90, condenser_cleaning: 60 });
const WORKDAY_MINUTES = 480;
const CRITICALITIES = Object.freeze(['ALTA', 'MEDIA', 'BAIXA']);
const PERIODICITY_DAYS = Object.freeze({
  filter_cleaning: 30,
  condenser_cleaning: 365,
  hygienization: Object.freeze({ ALTA: 90, MEDIA: 180, BAIXA: 365 }),
});

function assertEnum(value, allowed, field) {
  if (!allowed.includes(value)) throw new TypeError(`${field} invalido`);
}

function normalizeCriticality(value) {
  const normalized = String(value ?? '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  return normalized || null;
}

function periodicityDays(serviceType, criticality) {
  if (serviceType === 'filter_cleaning') return PERIODICITY_DAYS.filter_cleaning;
  if (serviceType === 'condenser_cleaning') return PERIODICITY_DAYS.condenser_cleaning;
  // Máquina sem criticidade é tratada como BAIXA (higienização anual).
  const level = normalizeCriticality(criticality) || 'BAIXA';
  return PERIODICITY_DAYS.hygienization[level] ?? PERIODICITY_DAYS.hygienization.BAIXA;
}

function toDateKey(date) {
  const value = date instanceof Date ? date : new Date(date);
  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, '0');
  const day = String(value.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(dateKey, days) {
  const value = new Date(`${dateKey}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return toDateKey(value);
}

function isWorkingDay(dateKey) {
  const weekday = new Date(`${dateKey}T00:00:00Z`).getUTCDay();
  return weekday !== 0 && weekday !== 6;
}

// Próximo dia útil a partir de hoje (ou da data informada).
function nextWorkingDay(fromDate = new Date()) {
  let key = toDateKey(fromDate);
  if (isWorkingDay(key)) return key;
  do { key = addDays(key, 1); } while (!isWorkingDay(key));
  return key;
}

// Data da próxima execução devida; null quando nunca executado (vencido).
function computeNextDue(lastCompletedAt, serviceType, criticality) {
  const days = periodicityDays(serviceType, criticality);
  if (!lastCompletedAt) return null;
  return addDays(toDateKey(lastCompletedAt), days);
}

function isDue(lastCompletedAt, serviceType, criticality, targetDate) {
  const next = computeNextDue(lastCompletedAt, serviceType, criticality);
  if (next === null) return true; // nunca executado → vencido
  return next <= targetDate;
}

function daysOverdue(lastCompletedAt, serviceType, criticality, targetDate) {
  const next = computeNextDue(lastCompletedAt, serviceType, criticality);
  if (next === null) return 9999; // nunca executado → prioridade máxima
  const diff = Math.floor((new Date(`${targetDate}T00:00:00Z`) - new Date(`${next}T00:00:00Z`)) / 86400000);
  return Math.max(0, diff);
}

// Chave do mês (YYYY-MM) a partir de uma data ou chave de data.
function monthKey(value) {
  return toDateKey(value).slice(0, 7);
}

// Último dia do mês da chave de data (YYYY-MM-DD).
function endOfMonthKey(dateKey) {
  const value = new Date(`${dateKey}T00:00:00Z`);
  const year = value.getUTCFullYear();
  const month = value.getUTCMonth() + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

// Regra anti-duplicação: no mês em que a máquina tem higienização (vence no
// mês, já venceu ou foi higienizada no próprio mês), a limpeza de filtro é
// dispensada — evita limpar 2x a mesma máquina no mesmo mês e pagar 2x.
function filterCleaningSuppressed(lastHygieneAt, criticality, targetDate) {
  const target = monthKey(targetDate);
  if (lastHygieneAt && monthKey(lastHygieneAt) === target) return true; // já higienizada neste mês
  const nextHygiene = computeNextDue(lastHygieneAt, 'hygienization', criticality); // null = nunca higienizada
  if (nextHygiene === null) return true; // primeira higienização pendente → filtro aguarda
  return monthKey(nextHygiene) <= target; // higienização vence neste mês (ou venceu e segue pendente)
}

function createServiceOrder(input) {
  if (!input || !Number.isInteger(input.unitId) || input.unitId <= 0) {
    throw new TypeError('unitId invalido');
  }
  const status = input.status || 'planned';
  assertEnum(status, SERVICE_ORDER_STATUSES, 'status');
  return Object.freeze({
    unitId: input.unitId,
    planId: input.planId ?? null,
    assignedTo: input.assignedTo ?? null,
    status,
    scheduledFor: input.scheduledFor ?? null,
    notes: input.notes ?? null,
  });
}

module.exports = {
  USER_ROLES,
  SERVICE_ORDER_STATUSES,
  SERVICE_TYPES,
  SERVICE_LABELS,
  SERVICE_DURATION_MINUTES,
  WORKDAY_MINUTES,
  CRITICALITIES,
  PERIODICITY_DAYS,
  normalizeCriticality,
  periodicityDays,
  toDateKey,
  addDays,
  isWorkingDay,
  nextWorkingDay,
  computeNextDue,
  isDue,
  daysOverdue,
  monthKey,
  endOfMonthKey,
  filterCleaningSuppressed,
  createServiceOrder,
};
