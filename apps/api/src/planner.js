// Planejamento mensal (funções puras, sem banco).
// Na 1ª geração do mês o motor reserva as higienizações do mês inteiro,
// espalhadas pelos dias úteis dentro da capacidade diária de cada equipe.
// Máquina reservada não recebe limpeza de filtro naquele mês (anti-duplicação);
// a execução diária consome a fatia do dia, com rolagem natural dos não feitos.
const {
  SERVICE_DURATION_MINUTES,
  WORKDAY_MINUTES,
  addDays,
  endOfMonthKey,
  isWorkingDay,
  monthKey,
  periodicityDays,
  normalizeCriticality,
  toDateKey,
} = require('../../../packages/shared/src/domain');

const CRITICALITY_RANK = { ALTA: 0, MEDIA: 1, BAIXA: 2 };
const CONDENSER_CYCLE_DAYS = 365;

// Dias úteis de uma data (inclusive) até o fim do mês.
// `excludedKeys` (opcional): Set de datas adicionais não úteis (feriados
// nacionais + bloqueios da empresa) que também devem ser pulados.
function workingDaysFrom(dateKey, excludedKeys) {
  const monthEnd = endOfMonthKey(dateKey);
  const excluded = excludedKeys instanceof Set ? excludedKeys : new Set();
  const days = [];
  let current = dateKey;
  while (current <= monthEnd) {
    if (isWorkingDay(current) && !excluded.has(current)) days.push(current);
    current = addDays(current, 1);
  }
  return days;
}

// Prioridade: atraso → criticidade → setor → tag. Sem criticidade = BAIXA.
function comparePriority(a, b) {
  if ((a.overdueDays || 0) !== (b.overdueDays || 0)) return (b.overdueDays || 0) - (a.overdueDays || 0);
  const rankDiff = (CRITICALITY_RANK[normalizeCriticality(a.criticality)] ?? 2) - (CRITICALITY_RANK[normalizeCriticality(b.criticality)] ?? 2);
  if (rankDiff !== 0) return rankDiff;
  const sectorDiff = String(a.sector || '').localeCompare(String(b.sector || ''), 'pt-BR');
  if (sectorDiff !== 0) return sectorDiff;
  return String(a.tag || '').localeCompare(String(b.tag || ''), 'pt-BR');
}

function toDayKey(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  return toDateKey(value);
}

function addDaysToKey(dateKey, days) { return addDays(dateKey, days); }

function daysBetween(a, b) {
  return Math.floor((new Date(`${toDayKey(b)}T00:00:00Z`) - new Date(`${toDayKey(a)}T00:00:00Z`)) / 86400000);
}

// Atraso em dias de um serviço na data alvo (9999 quando nunca executado).
function overdueDays(lastCompletedAt, serviceType, criticality, targetDate) {
  if (!lastCompletedAt) return 9999;
  const next = addDaysToKey(toDayKey(lastCompletedAt), periodicityDays(serviceType, criticality));
  return Math.max(0, daysBetween(next, targetDate));
}

// Máquinas com higienização devida no mês da referência (nunca feitas ou com
// próxima data ≤ fim do mês), na ordem de prioridade.
// `ignoredIds`: máquinas que já possuem serviço aberto/concluído no mês ou
// higienização aberta — não podem ser reservadas novamente.
function monthHygieneCandidates(equipmentList, lastCompletedMap, referenceDate, ignoredIds) {
  const monthEnd = endOfMonthKey(referenceDate);
  const ignored = new Set([...(ignoredIds || [])].map(String));
  const candidates = [];
  for (const equipment of equipmentList) {
    if (ignored.has(String(equipment.id))) continue;
    const last = lastCompletedMap.get(`hygienization:${equipment.id}`) || null;
    if (last && addDaysToKey(toDayKey(last), periodicityDays('hygienization', equipment.criticality)) > monthEnd) continue;
    candidates.push({
      equipmentId: equipment.id,
      establishmentId: equipment.establishmentId,
      sector: equipment.sector,
      criticality: equipment.criticality,
      tag: equipment.tag,
      location: equipment.location,
      serviceType: 'hygienization',
      minutes: SERVICE_DURATION_MINUTES.hygienization,
      overdueDays: overdueDays(last, 'hygienization', equipment.criticality, monthEnd),
    });
  }
  return candidates.sort(comparePriority);
}

// Rota de filtros: a criticidade não muda a ordem deste ciclo mensal. O
// técnico deve terminar um andar e um setor antes de mudar de área.
function routeArea(value) {
  const text = String(value || '').toLowerCase();
  if (/t[eé]rreo|subsolo|s[oó]t[aã]o/.test(text)) return 0;
  const match = text.match(/(\d+)\s*(?:º|°|o)?\s*(?:andar|pavimento)/);
  return match ? Number(match[1]) : null;
}

function compareFilterRoute(a, b) {
  const floorA = routeArea(`${a.location || ''} ${a.sector || ''}`);
  const floorB = routeArea(`${b.location || ''} ${b.sector || ''}`);
  if (floorA !== floorB) {
    if (floorA === null) return 1;
    if (floorB === null) return -1;
    return floorB - floorA;
  }
  const sectorDiff = String(a.sector || '').localeCompare(String(b.sector || ''), 'pt-BR');
  if (sectorDiff !== 0) return sectorDiff;
  const locationDiff = String(a.location || '').localeCompare(String(b.location || ''), 'pt-BR');
  if (locationDiff !== 0) return locationDiff;
  return String(a.tag || '').localeCompare(String(b.tag || ''), 'pt-BR');
}

// Condensadora: serviÃ§o anual independente, em visita separada.
function condenserCandidates(equipmentList, lastCompletedMap, referenceDate, ignoredIds, { firstImplementation = false } = {}) {
  const ignored = new Set([...(ignoredIds || [])].map(String));
  return equipmentList.filter((equipment) => !ignored.has(String(equipment.id)))
    .map((equipment) => {
      const last = lastCompletedMap.get(`condenser_cleaning:${equipment.id}`) || null;
      const due = firstImplementation || !last || addDaysToKey(toDayKey(last), CONDENSER_CYCLE_DAYS) <= referenceDate;
      return { equipmentId: equipment.id, establishmentId: equipment.establishmentId, sector: equipment.sector, criticality: null, tag: equipment.tag, location: equipment.location, serviceType: 'condenser_cleaning', minutes: SERVICE_DURATION_MINUTES.condenser_cleaning, overdueDays: due ? (last ? daysBetween(addDaysToKey(toDayKey(last), CONDENSER_CYCLE_DAYS), referenceDate) : 9999) : -1 };
    })
    .filter((candidate) => candidate.overdueDays >= 0)
    .sort(comparePriority);
}

// Filtros devidos em um dia: máquina sem filtro aberto, sem serviço já feito no
// mês (filtro ou higienização) e com o filtro vencido na data alvo.
// `skipMachineIds`: máquinas reservadas para higienização ou já servidas no mês.
function dayFilterCandidates(equipmentList, lastCompletedMap, targetDate, openFilterIds, skipMachineIds) {
  const skipped = new Set([...(skipMachineIds || [])].map(String));
  const openFilters = new Set([...(openFilterIds || [])].map(String));
  const out = [];
  for (const equipment of equipmentList) {
    if (skipped.has(String(equipment.id)) || openFilters.has(String(equipment.id))) continue;
    const last = lastCompletedMap.get(`filter_cleaning:${equipment.id}`) || null;
    const next = last ? addDaysToKey(toDayKey(last), periodicityDays('filter_cleaning', equipment.criticality)) : null;
    if (next === null) {
      // Nunca filtrada: entra se ainda não tiver serviço no mês (checked acima).
      out.push(toFilterItem(equipment, 9999));
      continue;
    }
    if (next <= targetDate) out.push(toFilterItem(equipment, daysBetween(next, targetDate)));
  }
  return out.sort(compareFilterRoute);
}

function toFilterItem(equipment, overdue) {
  return {
    equipmentId: equipment.id,
    establishmentId: equipment.establishmentId,
    sector: equipment.sector,
    criticality: equipment.criticality,
    tag: equipment.tag,
    location: equipment.location,
    serviceType: 'filter_cleaning',
    minutes: SERVICE_DURATION_MINUTES.filter_cleaning,
    overdueDays: overdue,
  };
}

// Atribui serviços de um dia às equipes respeitando a capacidade restante.
// teams: [{ id, capacityMinutes, usedMinutes }].
function assignDayServices(services, teams, comparator = comparePriority) {
  const sorted = [...services].sort(comparator);
  const assigned = [];
  const unassigned = [];
  const load = new Map(teams.map((team) => [team.id, team.usedMinutes || 0]));
  for (const service of sorted) {
    let best = null;
    for (const team of teams) {
      const current = load.get(team.id) || 0;
      // Tolerância de ponto flutuante: 9.6 min × 50 = 480.00000000000006
      // (duração fracionária do filtro) não pode reprovar o 50º serviço.
      if (current + service.minutes <= team.capacityMinutes + 1e-6 && (!best || current < (load.get(best.id) || 0))) best = team;
    }
    if (!best) { unassigned.push(service); continue; }
    load.set(best.id, (load.get(best.id) || 0) + service.minutes);
    assigned.push({ ...service, teamId: best.id });
  }
  return { assigned, unassigned, load };
}

// Capacidade diária (número de serviços) de uma equipe por tipo de serviço.
function dailyServiceCapacity(team, serviceType) {
  const minutes = SERVICE_DURATION_MINUTES[serviceType];
  if (!minutes) return 0;
  return Math.max(1, Math.floor((team.capacityMinutes || WORKDAY_MINUTES) / minutes));
}

// Tipos de serviço que a equipe executa em uma data, conforme o override do
// admin (modos da seção 9 das regras). 'auto' segue o papel; 'filter' e
// 'hygienization' restringem o dia; 'disabled' não executa nada no dia.
// `correctiveBusyEstIds`: com corretiva aberta, Equipes 3 e 4 aguardam antes
// de assumir preventivas ou demais serviços da fila automática.
function dayServiceTypes(team, override, correctiveBusyEstIds) {
  const operation = override && typeof override === 'object' ? override : null;
  const mode = operation?.mode || override || 'auto';
  const establishmentId = String(team.operatingEstablishmentId || team.establishmentId);
  const correctiveBusy = correctiveBusyEstIds instanceof Set && correctiveBusyEstIds.has(establishmentId);
  const byRole = { filter: ['filter_cleaning'], hygienization: ['hygienization', 'condenser_cleaning'], corrective: ['hygienization', 'condenser_cleaning'], general: ['filter_cleaning', 'hygienization', 'condenser_cleaning'] };
  let allowed = team.manualOverride
    ? ['filter_cleaning', 'hygienization', 'condenser_cleaning']
    : team.monthlyServiceTypes || byRole[team.role] || [];
  // Automatic: teams 3 and 4 stop preventive work while their base has open corrective orders.
  if (!team.manualOverride && correctiveBusy && ['corrective', 'general'].includes(team.role)) allowed = [];
  if (mode === 'disabled' || mode === 'corrective') return [];
  let requested = allowed;
  if (operation?.serviceTypes?.length) requested = operation.serviceTypes;
  else if (mode === 'filter') requested = ['filter_cleaning'];
  else if (mode === 'hygienization') requested = ['hygienization', 'condenser_cleaning'];
  return requested.filter((type) => allowed.includes(type));
}

// Próximo dia útil depois de uma data (rolagem natural de ordens), pulando
// também os dias adicionais bloqueados (feriados + bloqueios da empresa).
function nextWorkingDayKey(dateKey, excludedKeys) {
  const excluded = excludedKeys instanceof Set ? excludedKeys : new Set();
  let next = addDaysToKey(dateKey, 1);
  while (!isWorkingDay(next) || excluded.has(next)) next = addDaysToKey(next, 1);
  return next;
}

// Reserva as higienizações do mês espalhando pelos dias úteis, por
// estabelecimento. `teamsByEstablishment`: Map(estId → { primary: [...], backup: [...] })
// (ou um array simples, tratado como primary). primary = equipes de
// higienização do mês, espalhadas pelos dias úteis; backup = equipes de filtro
// (seção 3 das regras): recebem apenas o excedente, nos ÚLTIMOS dias úteis do
// mês, quando a fase de filtro já terminou. `existingByEstablishment`:
// Map(estId → Map(`${dia}|${teamId}` → count)) com reservas já feitas
// (idempotência). Devolve o que não coube por estabelecimento (overflow) —
// base do alerta de apoio ao HE.
function buildMonthReservations({ candidatesByEstablishment, workingDays, teamsByEstablishment, existingByEstablishment }) {
  const assigned = [];
  const overflowByEstablishment = new Map();
  const existing = existingByEstablishment || new Map();
  for (const [establishmentId, candidates] of candidatesByEstablishment) {
    const raw = teamsByEstablishment.get(establishmentId) || [];
    const spec = Array.isArray(raw) ? { primary: raw, backup: [] } : raw;
    const primary = spec.primary || [];
    const backup = spec.backup || [];
    const overflow = [];
    if (!primary.length && !backup.length) { overflowByEstablishment.set(establishmentId, candidates); continue; }
    const used = new Map(existing.get(establishmentId) || []);
    const place = (candidate, teams, days) => {
      for (const day of days) {
        for (const team of teams) {
          // Equipe bloqueada no dia (ex.: desativada pelo admin) não recebe
          // reserva naquela data; os demais dias seguem normais.
          if (team.blockedDays && team.blockedDays.has(day)) continue;
          const key = `${day}|${team.id}`;
          const count = used.get(key) || 0;
          if (count < team.perDay) {
            used.set(key, count + 1);
            assigned.push({ ...candidate, scheduledFor: day, teamId: team.id });
            return true;
          }
        }
      }
      return false;
    };
    for (const candidate of candidates) {
      if (!place(candidate, primary, workingDays)) overflow.push(candidate);
    }
    const rest = [];
    if (overflow.length && backup.length) {
      // Excedente vai para as equipes de filtro apenas nos ÚLTIMOS dias úteis
      // do mês (a fase de filtro do mês já terminou). Janela limitada: mesmo
      // com passivo enorme, o backup não invade o início do mês — o que não
      // couber na janela vira overflow e espera o próximo mês.
      const BACKUP_WINDOW_WORKING_DAYS = 10;
      const backupPerDayTotal = backup.reduce((sum, team) => sum + team.perDay, 0);
      const neededDays = Math.min(BACKUP_WINDOW_WORKING_DAYS, Math.max(1, Math.ceil(overflow.length / backupPerDayTotal)));
      const lastDays = workingDays.slice(-neededDays);
      for (const candidate of overflow) {
        if (!place(candidate, backup, lastDays)) rest.push(candidate);
      }
    } else {
      rest.push(...overflow);
    }
    existing.set(establishmentId, used);
    overflowByEstablishment.set(establishmentId, rest);
  }
  return { assigned, overflowByEstablishment };
}

module.exports = {
  comparePriority,
  compareFilterRoute,
  workingDaysFrom,
  monthHygieneCandidates,
  dayFilterCandidates,
  buildMonthReservations,
  assignDayServices,
  dailyServiceCapacity,
  dayServiceTypes,
  nextWorkingDayKey,
  condenserCandidates,
  overdueDays,
  toDayKey,
  addDaysToKey,
  daysBetween,
  monthKey,
};
