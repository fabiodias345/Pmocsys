function classifyUelServiceType(value, label = null) {
  const text = String(value ?? '').trim();
  if (!text) return { action: 'review', reason: 'service_type_unreadable' };
  const match = text.match(/^(\d+)\b/);
  const serviceCode = match ? match[1] : text;
  if (serviceCode !== '223') return { action: 'exception', serviceCode };
  const normalizedLabel = String(label ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^223/, '');
  if (!normalizedLabel.startsWith('CONSERTODECONDICIONADORDEAR')) return { action: 'review', reason: 'service_type_label_unreadable' };
  return { action: 'import', serviceType: 'corrective' };
}

function uelEstablishmentCode(requestingOrg) {
  const text = String(requestingOrg ?? '').toUpperCase();
  if (/\bAEHU\b|\bHE\b/.test(text)) return 'AEHU';
  if (/\bHU\b/.test(text)) return 'HU';
  return null;
}

function matchesUelTeamName(name, number) {
  return new RegExp(`\\bEQUIPE\\s*(?:(?:HU|HE|AEHU)\\s*)?0?${number}\\b`, 'i').test(String(name ?? ''));
}

function isValidUelDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''))) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

module.exports = { classifyUelServiceType, uelEstablishmentCode, matchesUelTeamName, isValidUelDate };
