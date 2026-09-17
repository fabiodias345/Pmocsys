const DAY_MS = 24 * 60 * 60 * 1000;

function dateOnly(value) {
  return new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
}

function addDays(date, days) {
  const result = new Date(date.getTime() + days * DAY_MS);
  return result.toISOString().slice(0, 10);
}

function condenserDue({ firstImplementation = false, lastCompletedAt, date }) {
  if (firstImplementation || !lastCompletedAt) return true;
  return dateOnly(date) >= dateOnly(addDays(dateOnly(lastCompletedAt), 365));
}

function preventiveStatus({ evaporatorCompleted, condenserDue: due, condenserCompleted, condenserBlockedByWeather = false }) {
  if (!evaporatorCompleted) return 'in_progress';
  if (!due || condenserCompleted) return 'completed';
  if (condenserBlockedByWeather) return 'pending_weather';
  return 'partially_completed';
}

// Menor valor = maior prioridade. A condensadora usa somente data e cadastro;
// criticidade nunca participa da ordenação.
function condenserPriority(item) {
  const day = dateOnly(item.scheduledFor).getTime();
  return `${String(day).padStart(16, '0')}:${String(item.tag || '').toLocaleLowerCase('pt-BR')}`;
}

module.exports = { condenserDue, preventiveStatus, condenserPriority };
