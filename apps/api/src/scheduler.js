// Orquestração da agenda com banco. O planejamento mensal (docs/regras-agenda-
// operacional.md, seção 4) reserva, na primeira geração do mês, todas as
// higienizações que cabem na capacidade mensal, espalhadas pelos dias úteis.
// Máquina reservada para higienização no mês não recebe limpeza de filtro nele
// (anti-duplicação); o dia a dia executa a fatia agendada com rolagem natural.
// Exceção operacional: no AEHU, a equipe fixa começa o mês com um mutirão de
// filtros nos dois primeiros dias úteis. Equipamentos reservados para
// higienização continuam fora desse mutirão.
const { pool } = require('./db');
const { TEAM_READY_SQL } = require('./team-availability');
const { isWorkingDay, SERVICE_DURATION_MINUTES, WORKDAY_MINUTES, addDays } = require('../../../packages/shared/src/domain');
const { nationalHolidaySet } = require('../../../packages/shared/src/holidays');
const {
  workingDaysFrom,
  monthHygieneCandidates,
  condenserCandidates,
  dayFilterCandidates,
  buildMonthReservations,
  assignDayServices,
  compareFilterRoute,
  dailyServiceCapacity,
  dayServiceTypes,
  nextWorkingDayKey,
  toDayKey,
} = require('./planner');
const { weatherForCompany } = require('./weather');
const { routeUnassignedOperationalOrders, HU_CORRECTIVE_TYPES } = require('./service-order-routing');

const TEAM_ROLE_LABELS = {
  general: 'Limpeza + higienização',
  filter: 'Limpeza de filtro',
  hygienization: 'Higienização',
  corrective: 'Corretiva',
};

const DAILY_OPERATION_MODES = new Set(['auto', 'filter', 'hygienization', 'corrective', 'support_hu', 'support_aehu', 'disabled']);
const MANUAL_AGENDA_NOTE = '[Plano manual da agenda]';

function allowedServiceTypes(role) {
  if (role === 'filter') return ['filter_cleaning'];
  if (role === 'hygienization') return ['hygienization', 'condenser_cleaning'];
  if (role === 'corrective') return [];
  return ['filter_cleaning', 'hygienization', 'condenser_cleaning'];
}

const monthOfDate = (date) => date.slice(0, 7);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const DAILY_QUANTITY_TYPES = ['filter_cleaning', 'hygienization', 'condenser_cleaning'];
const teamEstablishmentId = (team) => team.operatingEstablishmentId || team.establishmentId;
const isAehu = (state, establishmentId) => ['HE', 'AEHU'].includes(String(state.estCode.get(String(establishmentId)) || '').toUpperCase());

async function ensurePreventiveCycle(client, { companyId, equipmentId, cycleYear, condenserDue = true, firstImplementation = false }) {
  const result = await client.query(`INSERT INTO preventive_cycles (company_id, equipment_id, cycle_year, first_implementation, condenser_due)
    VALUES ($1, $2, $3, $4, $5)
    ON CONFLICT (equipment_id, cycle_year) DO UPDATE SET condenser_due = preventive_cycles.condenser_due OR EXCLUDED.condenser_due, updated_at = now()
    RETURNING id`, [companyId, equipmentId, cycleYear, firstImplementation, condenserDue]);
  return result.rows[0].id;
}

function condenserSchedulingContext(openOrders) {
  const pending = new Map();
  const ignored = new Set();
  for (const order of openOrders) {
    if (order.serviceType !== 'condenser_cleaning') continue;
    if (order.status === 'pending_weather') pending.set(String(order.equipmentId), order);
    else ignored.add(String(order.equipmentId));
  }
  return { pending, ignored };
}

function preventivePairEquipmentIds(orders) {
  return new Set((orders || [])
    .filter((order) => order.serviceType === 'hygienization' && order.preventiveStage !== 'evaporator')
    .map((order) => String(order.equipmentId)));
}

function manualPreventiveServices(stage) {
  if (stage === 'condenser') return ['condenser_cleaning'];
  if (stage === 'both') return ['hygienization', 'condenser_cleaning'];
  return ['hygienization'];
}

function condenserIgnoredEquipmentIds(openOrders, date, pairedEquipmentIds = new Set()) {
  return new Set((openOrders || [])
    .filter((order) => order.scheduledFor === date && !pairedEquipmentIds.has(String(order.equipmentId)))
    .map((order) => String(order.equipmentId)));
}

function condenserTeamForPair(evaporatorOrder, selectedTeamId) {
  return selectedTeamId || evaporatorOrder?.teamId || null;
}

function automaticDailyAssignments(teams, correctiveBusyEstablishments, huEstablishmentId) {
  const correctiveBusy = correctiveBusyEstablishments instanceof Set ? correctiveBusyEstablishments : new Set();
  const huTeams = teams.filter((team) => team.active !== false && String(teamEstablishmentId(team)) === String(huEstablishmentId));
  const filter = huTeams.find((team) => team.role === 'filter');
  const hygiene = huTeams.find((team) => team.role === 'hygienization');
  const assignments = [];
  if (filter) assignments.push({ teamId: filter.id, serviceType: 'filter_cleaning', quantity: filter.filterCleaning });
  if (filter?.monthlyServiceTypes?.includes('hygienization')) assignments.push({ teamId: filter.id, serviceType: 'hygienization', quantity: filter.hygienization });
  if (hygiene) assignments.push({ teamId: hygiene.id, serviceType: 'hygienization', quantity: hygiene.hygienization });
  huTeams
    .filter((team) => team.role === 'corrective' && !correctiveBusy.has(String(teamEstablishmentId(team))))
    .forEach((team) => assignments.push({ teamId: team.id, serviceType: 'hygienization', quantity: team.hygienization }));
  teams
    .filter((team) => team.active !== false && team.role === 'general' && String(teamEstablishmentId(team)) !== String(huEstablishmentId))
    .forEach((team) => {
      if (correctiveBusy.has(String(teamEstablishmentId(team)))) return;
      const serviceTypes = team.monthlyServiceTypes || ['hygienization'];
      if (serviceTypes.includes('filter_cleaning')) assignments.push({ teamId: team.id, serviceType: 'filter_cleaning', quantity: team.filterCleaning });
      if (serviceTypes.includes('hygienization')) assignments.push({ teamId: team.id, serviceType: 'hygienization', quantity: team.hygienization });
    });
  return assignments;
}

function manualDailyAssignments(teams, entries, correctiveBusyEstablishments = new Set()) {
  const modes = new Map((Array.isArray(entries) ? entries : []).map((entry) => [String(entry.teamId), entry]));
  return teams.flatMap((team) => {
    const entry = modes.get(String(team.id)) || {};
    const mode = entry.mode;
    if (!team.active || mode === 'disabled') return [];
    if (mode === 'corrective') return [];
    if (mode === 'filter') return [{ teamId: team.id, serviceType: 'filter_cleaning', quantity: team.filterCleaning ?? 30 }];
    if (mode === 'hygienization') {
      const preventiveStage = ['evaporator', 'condenser', 'both'].includes(entry.preventiveStage) ? entry.preventiveStage : null;
      const serviceTypes = preventiveStage === 'both' ? ['hygienization'] : manualPreventiveServices(preventiveStage);
      return serviceTypes.map((serviceType) => ({ teamId: team.id, serviceType, quantity: team.hygienization ?? 5, ...(preventiveStage ? { preventiveStage } : {}) }));
    }
    return [];
  });
}

function aehuOpeningSweep(date, excludedKeys) {
  const firstTwoWorkingDays = workingDaysFrom(`${date.slice(0, 7)}-01`, excludedKeys).slice(0, 2);
  return { active: firstTwoWorkingDays.includes(date), dayNumber: firstTwoWorkingDays.indexOf(date) + 1, targetDays: firstTwoWorkingDays.length };
}

async function loadDailyOperations(client, companyId, date, establishmentId = null) {
  const result = await client.query(`SELECT o.id, o.team_id AS "teamId", o.target_date AS "targetDate", o.mode,
      o.target_establishment_id AS "targetEstablishmentId", e.code AS "targetEstablishmentCode",
      o.service_types AS "serviceTypes", o.priority, o.reason, o.start_time AS "startTime",
      o.end_time AS "endTime", o.created_by AS "createdBy", u.full_name AS "createdByName",
      o.updated_at AS "updatedAt"
    FROM team_daily_operations o
    JOIN teams t ON t.id = o.team_id AND t.company_id = o.company_id
    LEFT JOIN establishments e ON e.id = o.target_establishment_id
    LEFT JOIN users u ON u.id = o.created_by
    WHERE o.company_id = $1 AND o.target_date = $2
      AND ($3::bigint IS NULL OR (t.establishment_id=$3 AND COALESCE(o.target_establishment_id,t.establishment_id)=$3))
    ORDER BY t.sort, t.id`, [companyId, date, establishmentId]);
  return result.rows;
}

async function listDailyOperations({ companyId, date, establishmentId = null }) {
  return loadDailyOperations(pool, companyId, date, establishmentId);
}

function applyDailyOperations(state, operations) {
  const byTeam = new Map(operations.map((operation) => [String(operation.teamId), operation]));
  for (const team of state.teams) {
    const operation = byTeam.get(String(team.id)) || null;
    team.dailyOperation = operation;
    team.operatingEstablishmentId = operation?.targetEstablishmentId || team.establishmentId;
  }
  return state;
}

async function openCorrectiveEstablishments(companyId) {
  const result = await pool.query(`SELECT DISTINCT COALESCE(o.establishment_id, u.establishment_id) AS establishment_id
    FROM service_orders o
    LEFT JOIN units u ON u.id = o.unit_id
    LEFT JOIN clients c ON c.id = u.client_id
    WHERE o.service_type = ANY($2::text[]) AND o.status IN ('planned', 'scheduled', 'in_progress')
      AND (c.company_id = $1 OR o.establishment_id IN (SELECT id FROM establishments WHERE company_id = $1))`, [companyId, HU_CORRECTIVE_TYPES]);
  return new Set(result.rows.map((row) => String(row.establishment_id)));
}

// Carrega o estado da empresa dentro da transação: equipes, máquinas, últimas
// conclusões e ordens abertas (com data e equipe).
async function loadState(client, companyId, referenceDate, establishmentId = null) {
  const scope = establishmentId ? ' AND COALESCE(eq.establishment_id, u.establishment_id) = $2' : '';
  const teamScope = establishmentId ? ' AND t.establishment_id = $2' : '';
  const params = establishmentId ? [companyId, establishmentId] : [companyId];
  const establishments = (await client.query('SELECT id, code FROM establishments WHERE company_id = $1', [companyId])).rows;
  const estCode = new Map(establishments.map((row) => [String(row.id), row.code]));
  const teams = (await client.query(`SELECT t.id, t.establishment_id AS "establishmentId", t.name,
      t.capacity_minutes AS "capacityMinutes", (t.active AND ${TEAM_READY_SQL}) AS active, t.role,
      COALESCE(s.filter_cleaning, 30) AS "filterCleaning",
      COALESCE(s.hygienization, 5) AS hygienization
    FROM teams t
    LEFT JOIN team_agenda_standards s ON s.company_id = t.company_id AND s.team_id = t.id
    WHERE t.company_id = $1 AND t.role <> 'qai_temporary'${teamScope} ORDER BY t.sort, t.id`, params)).rows;
  const equipment = (await client.query(`SELECT eq.id, eq.unit_id AS "unitId", eq.tag, eq.location, eq.sector, eq.criticality, COALESCE(eq.establishment_id, u.establishment_id) AS "establishmentId" FROM equipment eq JOIN units u ON u.id = eq.unit_id JOIN clients c ON c.id = u.client_id WHERE c.company_id = $1 AND eq.active = true${scope}`, params)).rows;
  const lastCompleted = new Map();
  const completed = (await client.query(`SELECT DISTINCT ON (equipment_id, service_type) equipment_id, service_type, completed_at
    FROM (
      SELECT ag.equipment_id, ag.service_type, ag.completed_at
      FROM agenda_services ag
      JOIN equipment eq ON eq.id = ag.equipment_id
      JOIN units u ON u.id = eq.unit_id
      JOIN clients c ON c.id = u.client_id
      WHERE c.company_id = $1 AND ag.status = 'completed' AND ag.completed_at::date <= $2
      UNION ALL
      SELECT r.equipment_id, r.record_type AS service_type, r.performed_at AS completed_at
      FROM pmoc_records r
      WHERE r.company_id = $1 AND r.performed_at::date <= $2
        AND r.record_type IN ('filter_cleaning', 'hygienization', 'condenser_cleaning')
    ) history
    ORDER BY equipment_id, service_type, completed_at DESC`, [companyId, referenceDate])).rows;
  for (const row of completed) lastCompleted.set(`${row.service_type}:${row.equipment_id}`, toDayKey(row.completed_at));
  const manualNoteParam = scope ? '$3' : '$2';
  const open = (await client.query(`SELECT ag.id, ag.equipment_id AS "equipmentId", ag.service_type AS "serviceType", ag.team_id AS "teamId", ag.status, ag.notes LIKE '%' || ${manualNoteParam} || '%' AS manual, COALESCE(eq.establishment_id, u.establishment_id) AS "establishmentId", to_char(ag.scheduled_for, 'YYYY-MM-DD') AS "scheduledFor" FROM agenda_services ag JOIN equipment eq ON eq.id = ag.equipment_id JOIN units u ON u.id = eq.unit_id JOIN clients c ON c.id = u.client_id WHERE c.company_id = $1 AND ag.status IN ('planned', 'released', 'scheduled', 'in_progress', 'partially_completed', 'pending_weather', 'pending_capacity')${scope}`, [...params, MANUAL_AGENDA_NOTE])).rows;
  const firstImplementation = !(await client.query('SELECT 1 FROM preventive_cycles WHERE company_id = $1 LIMIT 1', [companyId])).rows.length;
  const state = { companyId, estCode, teams, equipment, lastCompleted, open, firstImplementation };
  applyMonthlyTeamCapabilities(state, referenceDate);
  return state;
}

function applyMonthlyTeamCapabilities(state, date) {
  const huId = [...state.estCode.entries()].find(([, code]) => String(code).toUpperCase() === 'HU')?.[0];
  const aehuId = [...state.estCode.entries()].find(([, code]) => ['HE', 'AEHU'].includes(String(code).toUpperCase()))?.[0];
  const huEquipment = state.equipment.filter((item) => String(item.establishmentId) === String(huId));
  const aehuEquipment = state.equipment.filter((item) => String(item.establishmentId) === String(aehuId));
  const month = monthOfDate(date);
  const [year, monthNumber] = month.split('-').map(Number);
  const monthEnd = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
  const completedThisMonth = (type) => new Set([...state.lastCompleted]
    .filter(([key, completedAt]) => key.startsWith(`${type}:`) && monthOfDate(completedAt) === month)
    .map(([key]) => key.slice(type.length + 1)));
  const completedFilters = completedThisMonth('filter_cleaning');
  const completedHygiene = completedThisMonth('hygienization');
  const completedCondenser = completedThisMonth('condenser_cleaning');
  const openFor = (type, establishmentId) => state.open.filter((row) => row.serviceType === type && String(row.establishmentId) === String(establishmentId));
  const openHygiene = openFor('hygienization', huId);
  const openCondenser = openFor('condenser_cleaning', huId);
  const openInMonth = (type, establishmentId) => openFor(type, establishmentId).filter((row) => monthOfDate(row.scheduledFor) === month);
  const hygieneCovered = new Set([...completedHygiene, ...openInMonth('hygienization', huId).map((row) => String(row.equipmentId))]);
  const pendingFilters = dayFilterCandidates(huEquipment, state.lastCompleted, monthEnd, new Set(), hygieneCovered)
    .filter((item) => !completedFilters.has(String(item.equipmentId)));
  const pendingHygiene = monthHygieneCandidates(huEquipment, state.lastCompleted, monthEnd, hygieneCovered);
  const pendingCondenser = condenserCandidates(huEquipment, state.lastCompleted, monthEnd, new Set(), { firstImplementation: state.firstImplementation })
    .filter((item) => !completedCondenser.has(String(item.equipmentId)));
  const openPreventivesDue = [...openHygiene, ...openCondenser].some((row) => row.scheduledFor <= monthEnd);
  const filtersComplete = pendingFilters.length === 0 && openInMonth('filter_cleaning', huId).length === 0;
  const preventivesComplete = pendingHygiene.length === 0 && pendingCondenser.length === 0 && !openPreventivesDue;

  const aehuHygieneCovered = new Set([...completedHygiene, ...openInMonth('hygienization', aehuId).map((row) => String(row.equipmentId))]);
  const aehuPendingFilters = dayFilterCandidates(aehuEquipment, state.lastCompleted, monthEnd, new Set(), aehuHygieneCovered)
    .filter((item) => !completedFilters.has(String(item.equipmentId)));
  const aehuFiltersComplete = aehuPendingFilters.length === 0 && openInMonth('filter_cleaning', aehuId).length === 0;
  for (const team of state.teams) {
    const teamEstablishmentId = String(team.establishmentId);
    if (teamEstablishmentId === String(huId) && team.role === 'filter') {
      team.monthlyServiceTypes = ['filter_cleaning'];
      if (filtersComplete) team.monthlyServiceTypes.push('hygienization', 'condenser_cleaning');
      team.canSupportCorrectives = filtersComplete && preventivesComplete;
    } else if (teamEstablishmentId === String(huId) && team.role === 'hygienization') {
      team.canSupportCorrectives = preventivesComplete;
    } else if (teamEstablishmentId === String(aehuId) && team.role === 'general') {
      team.monthlyServiceTypes = aehuFiltersComplete ? ['hygienization', 'condenser_cleaning'] : ['filter_cleaning'];
    }
  }
}

async function correctiveSupportTeamIds({ companyId, establishmentId, date }) {
  const client = await pool.connect();
  try {
    const state = await loadState(client, companyId, date, establishmentId);
    applyDailyOperations(state, await loadDailyOperations(client, companyId, date, establishmentId));
    return state.teams.filter((team) => ['filter', 'hygienization'].includes(team.role) && String(team.establishmentId) === String(establishmentId) &&
      (!team.dailyOperation || team.dailyOperation.mode === 'auto') && team.canSupportCorrectives).map((team) => Number(team.id));
  } finally {
    client.release();
  }
}

async function assignManualCorrectiveOrders(client, state, date, entries) {
  const requested = new Map((entries || []).filter((entry) => entry.mode === 'corrective').map((entry) => [String(entry.teamId), true]));
  const teamsByEstablishment = new Map();
  for (const team of state.teams) {
    if (!team.active || !requested.has(String(team.id))) continue;
    const key = String(team.establishmentId);
    if (!teamsByEstablishment.has(key)) teamsByEstablishment.set(key, []);
    teamsByEstablishment.get(key).push({ ...team, manualLoad: 0 });
  }
  const orders = (await client.query(`SELECT o.id, o.quantity, COALESCE(o.establishment_id, u.establishment_id) AS "establishmentId"
    FROM service_orders o LEFT JOIN units u ON u.id = o.unit_id LEFT JOIN clients c ON c.id = u.client_id
    WHERE (c.company_id = $1 OR o.establishment_id IN (SELECT id FROM establishments WHERE company_id = $1))
      AND o.service_type = ANY($2::text[]) AND COALESCE(o.scheduled_for, o.request_date) <= $3
      AND o.team_id IS NULL AND o.status IN ('planned', 'scheduled') ORDER BY CASE o.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 ELSE 2 END, o.id`, [state.companyId, HU_CORRECTIVE_TYPES, date])).rows;
  for (const order of orders) {
    const teams = teamsByEstablishment.get(String(order.establishmentId));
    if (!teams?.length) continue;
    teams.sort((a, b) => a.manualLoad - b.manualLoad || Number(a.id) - Number(b.id));
    const team = teams[0];
    await client.query('UPDATE service_orders SET team_id=$2, team_name=$3, scheduled_for=$4, team_assignment_source=\'manual\' WHERE id=$1 AND team_id IS NULL AND status IN (\'planned\',\'scheduled\')', [order.id, team.id, team.name, date]);
    team.manualLoad += Math.max(1, Number(order.quantity) || 1) * 60;
  }
}

// Conjuntos derivados do estado aberto/concluído usados pelas regras do mês.
function buildContext(state, date) {
  const month = monthOfDate(date);
  const openHygieneIds = new Set();
  const openFilterIds = new Set();
  const openCondenserIds = new Set();
  const hygieneCoveredThisMonth = new Set();
  const filterCoveredThisMonth = new Set();
  for (const row of state.open) {
    if (row.serviceType === 'hygienization') openHygieneIds.add(String(row.equipmentId));
    else if (row.serviceType === 'condenser_cleaning') openCondenserIds.add(String(row.equipmentId));
    else openFilterIds.add(String(row.equipmentId));
    if (monthOfDate(row.scheduledFor) === month && row.serviceType === 'hygienization') hygieneCoveredThisMonth.add(String(row.equipmentId));
    if (monthOfDate(row.scheduledFor) === month && row.serviceType === 'filter_cleaning') filterCoveredThisMonth.add(String(row.equipmentId));
  }
  for (const [key, value] of state.lastCompleted) {
    if (monthOfDate(value) !== month) continue;
    if (key.startsWith('hygienization:')) hygieneCoveredThisMonth.add(String(key.split(':')[1]));
    if (key.startsWith('filter_cleaning:')) filterCoveredThisMonth.add(String(key.split(':')[1]));
  }
  return { month, openHygieneIds, openFilterIds, openCondenserIds, hygieneCoveredThisMonth, filterCoveredThisMonth };
}

// Equipes de um estabelecimento elegíveis para a reserva de higienização.
function hygieneEligibleTeams(state, establishmentId, correctiveBusy) {
  return state.teams.filter((team) => String(teamEstablishmentId(team)) === String(establishmentId) && team.active &&
    dayServiceTypes(team, team.dailyOperation, correctiveBusy).includes('hygienization'));
}

// Minutos já reservados no dia por equipe (ordens abertas da data). O dia de
// filtro desconta isso da capacidade para não estourar quem já tem higienização.
function reservedMinutesByTeam(state, date) {
  const minutes = new Map();
  for (const row of state.open) {
    if (row.scheduledFor !== date || row.teamId == null) continue;
    const m = SERVICE_DURATION_MINUTES[row.serviceType] || 20;
    minutes.set(String(row.teamId), (minutes.get(String(row.teamId)) || 0) + m);
  }
  return minutes;
}

// Dias não úteis aplicáveis a uma empresa em torno de uma data de referência:
// feriados nacionais (anos de referência e seguinte, para rolagem de virada de
// ano) + bloqueios manuais cadastrados na tabela non_working_days.
async function blockedDayKeys(client, companyId, referenceDate) {
  const year = Number(referenceDate.slice(0, 4));
  const keys = nationalHolidaySet([year, year + 1]);
  const result = await client.query(`SELECT to_char(date, 'YYYY-MM-DD') AS d FROM non_working_days WHERE company_id = $1`, [companyId]);
  for (const row of result.rows) keys.add(row.d);
  return keys;
}

// Próximo dia útil a partir de `fromKey` (inclusive), pulando fim de semana,
// feriados nacionais e bloqueios da empresa. Usado pelas rotas quando o
// frontend não informa uma data (default de Hoje/Amanhã).
async function nextAvailableWorkingDay(companyId, fromKey = toDayKey(new Date())) {
  const client = await pool.connect();
  try {
    const keys = await blockedDayKeys(client, companyId, fromKey);
    let day = fromKey;
    while (!isWorkingDay(day) || keys.has(day)) day = addDays(day, 1);
    return day;
  } finally {
    client.release();
  }
}

// Feriados/bloqueios no intervalo informado (para a tela e relatórios).
async function listNonWorkingDays({ companyId, from, to }) {
  const client = await pool.connect();
  try {
    const keys = await blockedDayKeys(client, companyId, from);
    const days = [];
    let current = from;
    while (current <= to) {
      if (keys.has(current)) days.push(current);
      current = addDays(current, 1);
    }
    const manual = await client.query(`SELECT id, to_char(date, 'YYYY-MM-DD') AS date, reason FROM non_working_days WHERE company_id = $1 AND date BETWEEN $2 AND $3 ORDER BY date`, [companyId, from, to]);
    const manualByDate = new Map(manual.rows.map((row) => [row.date, row]));
    return days.map((date) => {
      const row = manualByDate.get(date);
      return row ? { id: row.id, date, reason: row.reason || 'Bloqueio manual', source: 'manual' } : { date, reason: null, source: 'holiday' };
    });
  } finally {
    client.release();
  }
}

// Reequilibra as ordens do dia quando o admin muda o modo de uma equipe
// (desativada ou redirecionada): ordens cuja equipe não pode executar o tipo na
// data são absorvidas por equipes ativas capazes (capacidade restante) ou
// roladas para o próximo dia útil — sem duplicar e sem perder serviço.
// Em automático, cada equipe mantém somente os serviços do seu papel.
function canKeepOrder(team, order, modes, correctiveBusy) {
  const operation = team.dailyOperation || (modes[String(team.id)] ? { mode: modes[String(team.id)] } : null);
  const mode = operation?.mode || 'auto';
  if (mode === 'disabled') return false;
  if (order.establishmentId && String(teamEstablishmentId(team)) !== String(order.establishmentId)) return false;
  if (order.manual && !team.manualOverride) return true;
  return dayServiceTypes(team, operation, correctiveBusy).includes(order.serviceType);
}

async function rebalanceDayOrders(client, state, date, modes, correctiveBusy, excludedKeys) {
  const teamById = new Map(state.teams.map((team) => [String(team.id), team]));
  const dayOrders = state.open.filter((row) => row.scheduledFor === date).sort((a, b) => {
    const isKept = (row) => {
      const team = teamById.get(String(row.teamId));
      return ['in_progress', 'partially_completed'].includes(row.status) || Boolean(team && canKeepOrder(team, row, modes, correctiveBusy));
    };
    return Number(isKept(b)) - Number(isKept(a)) || a.id - b.id;
  });
  if (!dayOrders.length) return;
  const activeByEst = new Map();
  for (const team of state.teams) {
    if (!team.active) continue;
    const key = String(teamEstablishmentId(team));
    if (!activeByEst.has(key)) activeByEst.set(key, []);
    activeByEst.get(key).push(team);
  }
  const usedMinutes = new Map();
  const orderMinutes = (order) => SERVICE_DURATION_MINUTES[order.serviceType] || 20;
  const fits = (team, minutes) => (usedMinutes.get(String(team.id)) || 0) + minutes <= (team.capacityMinutes || 480);
  for (const order of dayOrders) {
    const current = teamById.get(String(order.teamId));
    const minutes = orderMinutes(order);
    if (['in_progress', 'partially_completed'].includes(order.status)) {
      usedMinutes.set(String(order.teamId), (usedMinutes.get(String(order.teamId)) || 0) + minutes);
      continue;
    }
    if (current && current.active && canKeepOrder(current, order, modes, correctiveBusy)) {
      usedMinutes.set(String(order.teamId), (usedMinutes.get(String(order.teamId)) || 0) + minutes);
      continue;
    }
    const peers = (activeByEst.get(String(order.establishmentId || (current && teamEstablishmentId(current)))) || [])
      .filter((team) => String(team.id) !== String(order.teamId) && fits(team, minutes) &&
        dayServiceTypes(team, team.dailyOperation || modes[String(team.id)], correctiveBusy).includes(order.serviceType))
      .sort((a, b) => (usedMinutes.get(String(a.id)) || 0) - (usedMinutes.get(String(b.id)) || 0));
    const best = peers[0];
    if (best) {
      await client.query('UPDATE agenda_services SET team_id = $1 WHERE id = $2', [best.id, order.id]);
      order.teamId = best.id;
      usedMinutes.set(String(best.id), (usedMinutes.get(String(best.id)) || 0) + minutes);
    } else if (!current?.active) {
      await client.query("UPDATE agenda_services SET team_id = NULL, status = 'pending_capacity' WHERE id = $1", [order.id]);
      order.teamId = null;
      order.status = 'pending_capacity';
    } else {
      // Equipe volta a automático no próximo dia útil (pulando feriados/bloqueios).
      const nextDay = nextWorkingDayKey(date, excludedKeys);
      await client.query('UPDATE agenda_services SET scheduled_for = $1 WHERE id = $2', [nextDay, order.id]);
      order.scheduledFor = nextDay;
    }
  }
}

async function rebalanceCorrectiveDayTasks({ companyId, date, establishmentId = null }) {
  const correctiveBusy = await openCorrectiveEstablishments(companyId);
  if (!correctiveBusy.size) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const state = await loadState(client, companyId, date, establishmentId);
    applyDailyOperations(state, await loadDailyOperations(client, companyId, date, establishmentId));
    const excludedKeys = await blockedDayKeys(client, companyId, date);
    await rebalanceDayOrders(client, state, date, {}, correctiveBusy, excludedKeys);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// Reserva as higienizações do mês (idempotente): apenas máquinas sem higienização
// aberta e sem outro serviço já aberto/concluído no mês. Devolve as ordens
// criadas (para atualizar o contexto) e o overflow por estabelecimento.
// `excludedKeys`: feriados/bloqueios da empresa — a reserva pula esses dias.
async function scheduleDailyHygiene(client, { state, context, date, correctiveBusy, modes, limit }) {
  if (!limit) return { created: [], unassigned: [], overflowByEstablishment: new Map() };
  const ignored = new Set([...context.openHygieneIds, ...context.hygieneCoveredThisMonth]);
  const candidates = [];
  for (const establishmentId of new Set(state.equipment.map((item) => String(item.establishmentId)))) {
    const equipment = state.equipment.filter((item) => String(item.establishmentId) === establishmentId);
    candidates.push(...monthHygieneCandidates(equipment, state.lastCompleted, date, ignored));
  }
  candidates.sort((a, b) => Number(b.overdueDays || 0) - Number(a.overdueDays || 0) || String(a.sector || '').localeCompare(String(b.sector || '')) || String(a.tag || '').localeCompare(String(b.tag || '')));
  const selected = candidates.slice(0, limit);
  const reserved = reservedMinutesByTeam(state, date);
  const assigned = [];
  const unassigned = [];
  for (const establishmentId of new Set(selected.map((item) => String(item.establishmentId)))) {
    const items = selected.filter((item) => String(item.establishmentId) === establishmentId);
    const teams = state.teams
      .filter((team) => String(teamEstablishmentId(team)) === establishmentId && team.active && dayServiceTypes(team, team.dailyOperation || modes[String(team.id)], correctiveBusy).includes('hygienization'))
      .map((team) => ({ id: team.id, capacityMinutes: Math.max(0, (team.capacityMinutes || WORKDAY_MINUTES) - (reserved.get(String(team.id)) || 0)), usedMinutes: 0 }));
    const allocation = assignDayServices(items, teams);
    for (const item of allocation.assigned) {
      const cycleId = await ensurePreventiveCycle(client, { companyId: state.companyId, equipmentId: item.equipmentId, cycleYear: Number(date.slice(0, 4)), condenserDue: state.firstImplementation });
      await client.query(`INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for, billing_cycle, preventive_cycle_id, preventive_stage)
        VALUES ($1, $2, 'hygienization', 'scheduled', $3, $4, $5, 'evaporator') ON CONFLICT DO NOTHING`, [item.equipmentId, item.teamId, date, date.slice(0, 7), cycleId]);
      assigned.push({ ...item, serviceType: 'hygienization', scheduledFor: date });
    }
    unassigned.push(...allocation.unassigned);
  }
  return { created: assigned, unassigned, overflowByEstablishment: new Map() };
}

async function scheduleTeamAssignments(client, { state, date, assignments, manual = false }) {
  const created = [];
  const unassigned = [];
  const condenserWeather = assignments.some((assignment) => assignment.serviceType === 'condenser_cleaning')
    ? await weatherForCompany(state.companyId, date) : null;
  const condenserBlocked = !condenserWeather || condenserWeather.rain || condenserWeather.precipitationProbability >= 50;
  let context = buildContext(state, date);
  const ordered = [...assignments].sort((a, b) => (a.serviceType === 'hygienization' ? -1 : 1) - (b.serviceType === 'hygienization' ? -1 : 1));
  for (const assignment of ordered) {
    const team = state.teams.find((item) => String(item.id) === String(assignment.teamId) && item.active);
    if (!team || !['filter_cleaning', 'hygienization', 'condenser_cleaning'].includes(assignment.serviceType) || !assignment.quantity) continue;
    const equipment = state.equipment.filter((item) => String(item.establishmentId) === String(teamEstablishmentId(team)));
    const candidates = assignment.serviceType === 'hygienization'
      ? monthHygieneCandidates(equipment, state.lastCompleted, date, new Set([...context.openHygieneIds, ...context.hygieneCoveredThisMonth]))
      : assignment.serviceType === 'condenser_cleaning'
        ? condenserCandidates(equipment, state.lastCompleted, date, context.openCondenserIds, { firstImplementation: state.firstImplementation })
        : dayFilterCandidates(equipment, state.lastCompleted, date, context.openFilterIds, new Set([...context.openHygieneIds, ...context.hygieneCoveredThisMonth]));
    const capacityMinutes = Number.MAX_SAFE_INTEGER;
    const allocation = assignDayServices(candidates.slice(0, assignment.quantity), [{ id: team.id, capacityMinutes, usedMinutes: 0 }], assignment.serviceType === 'filter_cleaning' ? compareFilterRoute : undefined);
    for (const item of allocation.assigned) {
      const cycleId = ['hygienization', 'condenser_cleaning'].includes(assignment.serviceType)
        ? await ensurePreventiveCycle(client, { companyId: state.companyId, equipmentId: item.equipmentId, cycleYear: Number(date.slice(0, 4)), condenserDue: assignment.serviceType === 'condenser_cleaning' || state.firstImplementation })
        : null;
      const preventiveStage = assignment.serviceType === 'hygienization' ? 'evaporator' : assignment.serviceType === 'condenser_cleaning' ? 'condenser' : null;
      const pendingWeather = assignment.serviceType === 'condenser_cleaning' && condenserBlocked;
      const status = pendingWeather ? 'pending_weather' : 'scheduled';
      const weatherReason = pendingWeather ? (!condenserWeather ? 'Clima não verificado; reagendar a condensadora.' : `Chuva prevista (${condenserWeather.precipitationProbability ?? 0}%)`) : null;
      await client.query(`INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for, billing_cycle, preventive_cycle_id, preventive_stage, notes, weather_reason, weather_checked_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CASE WHEN $3 = 'condenser_cleaning' THEN now() ELSE NULL END) ON CONFLICT DO NOTHING`, [item.equipmentId, team.id, assignment.serviceType, status, date, date.slice(0, 7), cycleId, preventiveStage, manual ? MANUAL_AGENDA_NOTE : null, weatherReason]);
      const order = { equipmentId: item.equipmentId, teamId: team.id, serviceType: assignment.serviceType, status, scheduledFor: date, preventiveStage: assignment.preventiveStage, manual };
      created.push(order);
      state.open.push(order);
    }
    unassigned.push(...allocation.unassigned.map((item) => ({ ...item, teamId: team.id })));
    context = buildContext(state, date);
  }
  return { created, unassigned };
}

async function reserveMonthHygiene(client, { state, context, equipment, date, correctiveBusy, modes = {}, excludedKeys }) {
  const workingDays = workingDaysFrom(date, excludedKeys);
  const estIds = [...new Set(state.teams.filter((team) => team.active).map((team) => String(teamEstablishmentId(team))))];
  const candidatesByEstablishment = new Map();
  const teamsByEstablishment = new Map();
  const existingByEstablishment = new Map();
  const ignored = new Set([...context.openHygieneIds, ...context.hygieneCoveredThisMonth]);
  for (const estId of estIds) {
    const estEquipment = equipment.filter((row) => String(row.establishmentId) === estId);
    const eligible = hygieneEligibleTeams(state, estId, correctiveBusy);
    const mapTeam = (team) => {
      // Equipe que não pode higienizar na data (desativada/redirecionada no dia)
      // fica bloqueada só naquela data; os demais dias do mês seguem normais.
      const allowed = dayServiceTypes(team, team.dailyOperation || modes[String(team.id)], correctiveBusy);
      return { id: team.id, perDay: dailyServiceCapacity(team, 'hygienization'), blockedDays: allowed.includes('hygienization') ? null : new Set([date]) };
    };
    candidatesByEstablishment.set(estId, monthHygieneCandidates(estEquipment, state.lastCompleted, date, ignored));
    teamsByEstablishment.set(estId, {
      primary: eligible.map(mapTeam),
      backup: [],
    });
    const existing = new Map();
    for (const row of state.open) {
      if (row.serviceType === 'hygienization' && row.teamId && monthOfDate(row.scheduledFor) === monthOfDate(date)) {
        const key = `${row.scheduledFor}|${row.teamId}`;
        existing.set(key, (existing.get(key) || 0) + 1);
      }
    }
    existingByEstablishment.set(estId, existing);
  }
  const { assigned, overflowByEstablishment } = buildMonthReservations({ candidatesByEstablishment, workingDays, teamsByEstablishment, existingByEstablishment });
  const created = [];
  for (const order of assigned) {
    const cycleId = await ensurePreventiveCycle(client, { companyId: state.companyId, equipmentId: order.equipmentId, cycleYear: Number(order.scheduledFor.slice(0, 4)), condenserDue: state.firstImplementation });
    await client.query(`INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for, billing_cycle, preventive_cycle_id, preventive_stage) VALUES ($1, $2, 'hygienization', 'scheduled', $3, $4, $5, 'evaporator') ON CONFLICT DO NOTHING`, [order.equipmentId, order.teamId, order.scheduledFor, order.scheduledFor.slice(0, 7), cycleId]);
    created.push({ equipmentId: order.equipmentId, teamId: order.teamId, serviceType: 'hygienization', scheduledFor: order.scheduledFor });
  }
  return { created, overflowByEstablishment };
}

async function scheduleCondenserVisit(client, { state, context, date, correctiveBusy, modes, excludedKeys, companyId, limit = Number.MAX_SAFE_INTEGER, equipmentIds = null, respectCapacity = true }) {
  const equipmentPool = equipmentIds && equipmentIds.size
    ? state.equipment.filter((item) => equipmentIds.has(String(item.id)))
    : state.equipment;
  const pairedOrders = new Map(state.open
    .filter((row) => row.serviceType === 'hygienization' && row.scheduledFor === date && row.teamId && (!equipmentIds || equipmentIds.has(String(row.equipmentId))))
    .map((row) => [String(row.equipmentId), row]));
  for (const [equipmentId, evaporatorOrder] of pairedOrders) {
    await client.query(`UPDATE agenda_services SET team_id = $1 WHERE equipment_id = $2 AND service_type = 'condenser_cleaning' AND status = 'pending_capacity' AND scheduled_for = $3`, [condenserTeamForPair(evaporatorOrder, null), equipmentId, date]);
  }
  const weather = await weatherForCompany(companyId, date);
  const rainy = weather && (weather.rain || (weather.precipitationProbability != null && weather.precipitationProbability >= 50));
  if (!weather || rainy) {
    const weatherEquipmentIds = state.equipment.map((item) => Number(item.id)).filter(Number.isFinite);
    if (weatherEquipmentIds.length) {
      const reason = !weather ? 'Clima não verificado; reagendar a condensadora.' : `Chuva prevista (${weather.precipitationProbability ?? 0}%)`;
      await client.query(`UPDATE agenda_services SET status = 'pending_weather', weather_reason = $2, weather_checked_at = now() WHERE scheduled_for = $1 AND equipment_id = ANY($3::bigint[]) AND service_type = 'condenser_cleaning' AND status IN ('planned', 'released', 'scheduled')`, [date, reason, weatherEquipmentIds]);
      await client.query(`UPDATE preventive_cycles SET status = 'pending_weather', updated_at = now() WHERE id IN (SELECT preventive_cycle_id FROM agenda_services WHERE service_type = 'condenser_cleaning' AND scheduled_for = $1 AND equipment_id=ANY($2::bigint[]) AND preventive_cycle_id IS NOT NULL) AND status <> 'completed'`, [date, weatherEquipmentIds]);
      for (const item of limit ? condenserCandidates(equipmentPool, state.lastCompleted, date, context.openCondenserIds, { firstImplementation: state.firstImplementation }).slice(0, limit) : []) {
        const cycleId = await ensurePreventiveCycle(client, { companyId, equipmentId: item.equipmentId, cycleYear: Number(date.slice(0, 4)), condenserDue: true, firstImplementation: state.firstImplementation });
        await client.query(`INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for, billing_cycle, notes, weather_reason, weather_checked_at, preventive_cycle_id, preventive_stage)
          VALUES ($1, $6, 'condenser_cleaning', 'pending_weather', $2, $3, $4, $4, now(), $5, 'condenser') ON CONFLICT DO NOTHING`, [item.equipmentId, date, date.slice(0, 4), reason, cycleId, condenserTeamForPair(pairedOrders.get(String(item.equipmentId)), null)]);
      }
    }
    return { weather, created: [] };
  }
  if (!limit) return { weather, created: [] };
  const occupied = condenserIgnoredEquipmentIds(state.open, date, equipmentIds || new Set());
  const pendingContext = condenserSchedulingContext(state.open);
  const ignored = new Set([...pendingContext.ignored, ...occupied]);
  const candidates = condenserCandidates(equipmentPool, state.lastCompleted, date, ignored, { firstImplementation: state.firstImplementation }).slice(0, limit);
  const byEstablishment = new Map();
  for (const candidate of candidates) {
    const key = String(candidate.establishmentId);
    if (!byEstablishment.has(key)) byEstablishment.set(key, []);
    byEstablishment.get(key).push(candidate);
  }
  const reserved = reservedMinutesByTeam(state, date);
  const created = [];
  for (const [establishmentId, items] of byEstablishment) {
    const available = state.teams.filter((team) => String(teamEstablishmentId(team)) === establishmentId && team.active && dayServiceTypes(team, team.dailyOperation || modes[String(team.id)], correctiveBusy).includes('condenser_cleaning'));
    const pairedTeamIds = new Set(items.map((item) => pairedOrders.get(String(item.equipmentId))?.teamId).filter(Boolean).map(String));
    const assignmentTeams = pairedTeamIds.size === 1 ? available.filter((team) => pairedTeamIds.has(String(team.id))) : available;
    const teams = assignmentTeams.map((team) => ({ id: team.id, capacityMinutes: respectCapacity ? Math.max(0, (team.capacityMinutes || WORKDAY_MINUTES) - (reserved.get(String(team.id)) || 0)) : Number.MAX_SAFE_INTEGER, usedMinutes: 0 }));
    const allocation = assignDayServices(items, teams);
    const assigned = allocation.assigned;
    for (const item of assigned) {
      const cycleId = await ensurePreventiveCycle(client, { companyId, equipmentId: item.equipmentId, cycleYear: Number(date.slice(0, 4)), condenserDue: true, firstImplementation: state.firstImplementation });
      const pending = pendingContext.pending.get(String(item.equipmentId));
      if (pending) {
        await client.query(`UPDATE agenda_services SET team_id = $1, status = 'released', scheduled_for = $2, billing_cycle = $3, weather_reason = NULL, weather_checked_at = now(), notes = NULL, preventive_cycle_id = $4, preventive_stage = 'condenser' WHERE id = $5`, [item.teamId, date, date.slice(0, 4), cycleId, pending.id]);
        await client.query(`UPDATE preventive_cycles SET status = CASE WHEN evaporator_completed_at IS NULL THEN 'in_progress' ELSE 'partially_completed' END, updated_at = now() WHERE id = $1 AND status = 'pending_weather'`, [cycleId]);
      } else {
        await client.query(`INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for, billing_cycle, weather_checked_at, preventive_cycle_id, preventive_stage) VALUES ($1, $2, 'condenser_cleaning', 'released', $3, $4, now(), $5, 'condenser') ON CONFLICT DO NOTHING`, [item.equipmentId, item.teamId, date, date.slice(0, 4), cycleId]);
      }
      created.push({ ...item, scheduledFor: date });
    }
    for (const item of allocation.unassigned || []) {
      const pending = pendingContext.pending.get(String(item.equipmentId));
      if (pending) {
        await client.query(`UPDATE agenda_services SET status = 'pending_capacity', scheduled_for = $1, weather_reason = NULL, notes = 'Capacidade da equipe esgotada; reagendar no próximo dia útil.', weather_checked_at = now() WHERE id = $2`, [date, pending.id]);
      } else {
        const cycleId = await ensurePreventiveCycle(client, { companyId, equipmentId: item.equipmentId, cycleYear: Number(date.slice(0, 4)), condenserDue: true, firstImplementation: state.firstImplementation });
        await client.query(`UPDATE agenda_services SET preventive_cycle_id = $1, preventive_stage = 'condenser' WHERE equipment_id = $2 AND service_type = 'condenser_cleaning' AND status = 'pending_capacity' AND scheduled_for = $3`, [cycleId, item.equipmentId, date]);
      }
        const pairedTeamId = condenserTeamForPair(pairedOrders.get(String(item.equipmentId)), null);
        await client.query(`INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for, billing_cycle, notes, weather_checked_at) VALUES ($1, $5, 'condenser_cleaning', 'pending_capacity', $2, $3, $4, now()) ON CONFLICT DO NOTHING`, [item.equipmentId, date, date.slice(0, 4), 'Capacidade da equipe esgotada; reagendar no próximo dia útil.', pairedTeamId]);
      if (!pending) {
        const cycleId = await ensurePreventiveCycle(client, { companyId, equipmentId: item.equipmentId, cycleYear: Number(date.slice(0, 4)), condenserDue: true, firstImplementation: state.firstImplementation });
        await client.query(`UPDATE agenda_services SET preventive_cycle_id = $1, preventive_stage = 'condenser' WHERE equipment_id = $2 AND service_type = 'condenser_cleaning' AND status = 'pending_capacity' AND scheduled_for = $3`, [cycleId, item.equipmentId, date]);
      }
      created.push({ ...item, teamId: condenserTeamForPair(pairedOrders.get(String(item.equipmentId)), null), status: 'pending_capacity', scheduledFor: date });
    }
  }
  return { weather, created };
}

// Gera (ou regenera) a agenda para uma data: garante o plano mensal de
// higienização e agenda os filtros vencidos do dia.
async function generateAgenda({ companyId, date, thresholdPct = 60, modes = {}, quantities = null, scheduleMode = null, manualAssignments = [], establishmentId = null }) {
  if (!datePattern.test(date)) throw Object.assign(new Error('invalid_date'), { status: 400 });
  if (!isWorkingDay(date)) throw Object.assign(new Error('weekend_not_allowed'), { status: 400 });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const excludedKeys = await blockedDayKeys(client, companyId, date);
    if (excludedKeys.has(date)) throw Object.assign(new Error('date_not_available'), { status: 400 });
    if (scheduleMode === 'automatic') {
      await client.query(`UPDATE agenda_services SET notes = NULLIF(BTRIM(REPLACE(notes, $2, '')), '')
        WHERE scheduled_for = $1 AND notes LIKE '%' || $2 || '%' AND status NOT IN ('in_progress', 'partially_completed')`, [date, MANUAL_AGENDA_NOTE]);
    }
    const state = await loadState(client, companyId, date, establishmentId);
    const correctiveBusy = await openCorrectiveEstablishments(companyId);
    if (scheduleMode === 'automatic' || scheduleMode === 'manual') {
      applyDailyOperations(state, await loadDailyOperations(client, companyId, date, establishmentId));
      if (scheduleMode === 'manual') {
        const manualByTeam = new Map(manualAssignments.map((entry) => [String(entry.teamId), entry]));
        for (const team of state.teams) {
          const entry = manualByTeam.get(String(team.id));
          team.manualOverride = true;
          team.dailyOperation = { mode: entry?.mode || 'disabled', serviceTypes: [] };
          team.operatingEstablishmentId = team.establishmentId;
        }
      }
      await rebalanceDayOrders(client, state, date, modes, correctiveBusy, excludedKeys);
      const huEstablishmentId = [...state.estCode.entries()].find(([, code]) => String(code).toUpperCase() === 'HU')?.[0];
      const assignments = scheduleMode === 'automatic'
        ? automaticDailyAssignments(state.teams, correctiveBusy, huEstablishmentId)
        : manualDailyAssignments(state.teams, manualAssignments, correctiveBusy);
      const scheduled = await scheduleTeamAssignments(client, { state, date, assignments, manual: scheduleMode === 'manual' });
      if (scheduleMode === 'manual') await assignManualCorrectiveOrders(client, state, date, manualAssignments);
      const pairedEquipmentIds = preventivePairEquipmentIds([...state.open, ...scheduled.created]);
      const context = buildContext(state, date);
      await scheduleCondenserVisit(client, {
        state,
        context,
        date,
        correctiveBusy,
        modes,
        excludedKeys,
        companyId,
        limit: pairedEquipmentIds.size,
        equipmentIds: pairedEquipmentIds,
        respectCapacity: scheduleMode !== 'automatic',
      });
      if (scheduleMode === 'manual') {
        const selectedTeamIds = state.teams.filter((team) => team.active).map((team) => Number(team.id));
        if (selectedTeamIds.length) await client.query(`UPDATE agenda_services SET notes = CASE WHEN notes LIKE '%' || $3 || '%' THEN notes ELSE concat_ws(' ', NULLIF(notes, ''), $3) END
          WHERE scheduled_for = $1 AND team_id = ANY($2::bigint[]) AND status IN ('planned', 'released', 'scheduled', 'pending_weather', 'pending_capacity')`, [date, selectedTeamIds, MANUAL_AGENDA_NOTE]);
      }
      await client.query('COMMIT');
      const rows = await listAgendaRows(client, companyId, date, establishmentId);
      return {
        date,
        scheduleMode,
        assignments,
        created: scheduled.created.length,
        teams: state.teams.filter((team) => team.active).map((team) => ({ id: team.id, name: team.name, role: team.role, establishmentCode: state.estCode.get(String(teamEstablishmentId(team))), establishmentId: teamEstablishmentId(team), baseEstablishmentId: team.establishmentId, capacityMinutes: team.capacityMinutes })),
        orders: rows,
        alert: null,
        unassigned: scheduled.unassigned,
        aehuOpeningSweep: { active: false },
      };
    }
    const dailyOperations = await loadDailyOperations(client, companyId, date, establishmentId);
    applyDailyOperations(state, dailyOperations);
    for (const [teamId, mode] of Object.entries(modes)) {
      if (!DAILY_OPERATION_MODES.has(mode) || dailyOperations.some((operation) => String(operation.teamId) === String(teamId))) continue;
      const team = state.teams.find((item) => String(item.id) === String(teamId));
      if (team) team.dailyOperation = { mode };
    }
    const dailyMode = quantities && typeof quantities === 'object' && !Array.isArray(quantities);
    const requested = Object.fromEntries(DAILY_QUANTITY_TYPES.map((type) => {
      const value = dailyMode ? Number(quantities[type] ?? 0) : 0;
      return [type, Number.isInteger(value) && value >= 0 ? value : 0];
    }));
    // Modos do dia aplicados antes de reservar: redistribui/rola ordens da data
    // cuja equipe ficou desativada ou redirecionada (seção 9 das regras).
    await rebalanceDayOrders(client, state, date, modes, correctiveBusy, excludedKeys);
    let context = buildContext(state, date);
    const reservation = dailyMode
      ? await scheduleDailyHygiene(client, { state, context, date, correctiveBusy, modes, limit: requested.hygienization })
      : await reserveMonthHygiene(client, { state, context, equipment: state.equipment, date, correctiveBusy, modes, excludedKeys });
    // Contexto pós-reserva: as recém-reservadas contam como "servidas no mês"
    // para os filtros do dia e para a fase do HE.
    state.open.push(...reservation.created);
    context = buildContext(state, date);
    const pairedEquipmentIds = preventivePairEquipmentIds([...state.open, ...reservation.created]);
    const condenserLimit = pairedEquipmentIds.size
      ? Math.max(requested.condenser_cleaning, pairedEquipmentIds.size)
      : (dailyMode ? requested.condenser_cleaning : Number.MAX_SAFE_INTEGER);
    const condenser = await scheduleCondenserVisit(client, { state, context, date, correctiveBusy, modes, excludedKeys, companyId, limit: condenserLimit, equipmentIds: pairedEquipmentIds.size ? pairedEquipmentIds : null });
    state.open.push(...condenser.created);
    context = buildContext(state, date);

    // Filtros do dia: máquinas sem higienização no mês (reservada ou feita),
    // sem filtro aberto e com filtro vencido até a data.
    const skip = new Set([...context.openHygieneIds, ...context.hygieneCoveredThisMonth]);
    const generalEstIds = new Set(state.teams.filter((team) => team.role === 'general' && team.active).map((team) => String(teamEstablishmentId(team))));
    const monthHygieneOpenByGeneralEst = new Set();
    for (const row of state.open) {
      if (row.serviceType !== 'hygienization' || monthOfDate(row.scheduledFor) !== context.month) continue;
      const estId = state.equipment.find((eq) => String(eq.id) === String(row.equipmentId))?.establishmentId;
      if (estId && generalEstIds.has(String(estId))) monthHygieneOpenByGeneralEst.add(String(estId));
    }
    const filterCandidates = dayFilterCandidates(state.equipment, state.lastCompleted, date, context.openFilterIds, skip)
      .filter((candidate) => !monthHygieneOpenByGeneralEst.has(String(candidate.establishmentId)));
    const aehuSweep = aehuOpeningSweep(date, excludedKeys);
    if (aehuSweep.active && !dailyMode) {
      const aehuEquipment = state.equipment.filter((item) => isAehu(state, item.establishmentId));
      const aehuSkip = new Set([...skip, ...context.filterCoveredThisMonth]);
      const aehuFilters = dayFilterCandidates(aehuEquipment, new Map(), date, context.openFilterIds, aehuSkip)
        .map((candidate) => ({ ...candidate, overdueDays: Math.max(candidate.overdueDays || 0, 10000) }));
      const aehuIds = new Set(aehuEquipment.map((item) => String(item.id)));
      filterCandidates.splice(0, filterCandidates.length, ...filterCandidates.filter((candidate) => !aehuIds.has(String(candidate.equipmentId))), ...aehuFilters);
    }
    const selectedFilterCandidates = dailyMode ? filterCandidates.slice(0, requested.filter_cleaning) : filterCandidates;
    const byEstablishment = new Map();
    for (const candidate of selectedFilterCandidates) {
      const estId = String(candidate.establishmentId);
      if (!byEstablishment.has(estId)) byEstablishment.set(estId, []);
      byEstablishment.get(estId).push(candidate);
    }
    const unassigned = [...(reservation.unassigned || [])];
    const reservedMinutes = reservedMinutesByTeam(state, date);
    for (const [estId, candidates] of byEstablishment) {
      const estTeams = state.teams.filter((team) => String(teamEstablishmentId(team)) === estId && team.active && dayServiceTypes(team, team.dailyOperation || modes[String(team.id)], correctiveBusy).includes('filter_cleaning'));
      if (!estTeams.length) { unassigned.push(...candidates); continue; }
      const teams = estTeams.map((team) => ({ id: team.id, capacityMinutes: Math.max(0, (team.capacityMinutes || 480) - (reservedMinutes.get(String(team.id)) || 0)), usedMinutes: 0 }));
      const { assigned, unassigned: left } = assignDayServices(candidates, teams, compareFilterRoute);
      for (const order of assigned) {
        await client.query(`INSERT INTO agenda_services (equipment_id, team_id, service_type, status, scheduled_for, billing_cycle) VALUES ($1, $2, 'filter_cleaning', 'scheduled', $3, $4) ON CONFLICT DO NOTHING`, [order.equipmentId, order.teamId, date, date.slice(0, 7)]);
      }
      unassigned.push(...left);
    }

    const alert = await maybeCreateHeAlert(client, { state, context, date, companyId, overflowByEstablishment: reservation.overflowByEstablishment });
    await client.query('COMMIT');
    const rows = await listAgendaRows(client, companyId, date, establishmentId);
    return { date, thresholdPct, quantities: dailyMode ? requested : null, teams: state.teams.filter((team) => team.active).map((team) => ({ id: team.id, name: team.name, role: team.role, establishmentCode: state.estCode.get(String(teamEstablishmentId(team))), establishmentId: teamEstablishmentId(team), baseEstablishmentId: team.establishmentId, capacityMinutes: team.capacityMinutes, dailyOperation: team.dailyOperation || null })), orders: rows, alert: dailyMode ? null : alert, unassigned, aehuOpeningSweep: dailyMode ? { active: false } : (establishmentId ? { active: false } : aehuOpeningSweep(date, excludedKeys)) };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function listAgendaRows(client, companyId, date, establishmentId = null) {
  const resolveSupport = (teamEstablishmentId, targetDate) => correctiveSupportTeamIds({ companyId, establishmentId: teamEstablishmentId, date: targetDate });
  await routeUnassignedOperationalOrders(companyId, date, resolveSupport, establishmentId);
  await rebalanceCorrectiveDayTasks({ companyId, date, establishmentId });
  const params = establishmentId ? [companyId, date, establishmentId] : [companyId, date];
  const scope = establishmentId ? ' AND COALESCE(eq.establishment_id, u.establishment_id) = $3' : '';
  const correctiveScope = establishmentId ? ' AND COALESCE(o.establishment_id, u.establishment_id) = $3' : '';
  const result = await client.query(`SELECT ag.id, ag.equipment_id AS "equipmentId", ag.team_id AS "teamId", ag.service_type AS "serviceType", ag.status, ag.weather_reason AS "weatherReason", to_char(ag.scheduled_for, 'YYYY-MM-DD') AS "scheduledFor", ag.completed_at AS "completedAt", eq.tag AS fuel, eq.sector, eq.location, eq.criticality, t.name AS "teamName", est.code AS "establishmentCode" FROM agenda_services ag JOIN equipment eq ON eq.id = ag.equipment_id JOIN units u ON u.id = eq.unit_id JOIN clients c ON c.id = u.client_id LEFT JOIN teams t ON t.id = ag.team_id LEFT JOIN establishments est ON est.id = COALESCE(eq.establishment_id, u.establishment_id) WHERE c.company_id = $1 AND ((ag.scheduled_for <= $2 AND ag.status IN ('planned', 'released', 'scheduled', 'in_progress', 'partially_completed', 'pending_weather', 'pending_capacity')) OR (ag.status = 'completed' AND (ag.completed_at AT TIME ZONE 'America/Sao_Paulo')::date = $2::date))${scope} ORDER BY ag.scheduled_for, ag.team_id, eq.sector, eq.tag`, params);
  const preventiveIds = result.rows.map((row) => row.id).filter(Boolean);
  if (preventiveIds.length) {
    const meta = await client.query(`SELECT ag.id, ag.preventive_cycle_id AS "preventiveCycleId", ag.preventive_stage AS "preventiveStage" FROM agenda_services ag WHERE ag.id = ANY($1::bigint[])`, [preventiveIds]);
    const byId = new Map(meta.rows.map((row) => [String(row.id), row]));
    result.rows.forEach((row) => Object.assign(row, byId.get(String(row.id)) || {}));
  }
  const corrective = await client.query(`SELECT o.id, NULL::bigint AS "equipmentId", o.team_id AS "teamId", o.service_type AS "serviceType", o.status, NULL::text AS "weatherReason", to_char(COALESCE(o.scheduled_for, o.request_date), 'YYYY-MM-DD') AS "scheduledFor", o.completed_at AS "completedAt", o.request_number AS fuel, NULL::text AS sector, o.execution_location AS location, CASE o.priority WHEN 'urgent' THEN 'ALTA' WHEN 'high' THEN 'MEDIA' ELSE 'BAIXA' END AS criticality, t.name AS "teamName", COALESCE(e.code, ue.code) AS "establishmentCode" FROM service_orders o LEFT JOIN teams t ON t.id = o.team_id LEFT JOIN establishments e ON e.id = o.establishment_id LEFT JOIN units u ON u.id = o.unit_id LEFT JOIN establishments ue ON ue.id = u.establishment_id LEFT JOIN clients c ON c.id = u.client_id WHERE COALESCE(e.company_id, c.company_id) = $1 AND o.service_type IN ('corrective', 'duct', 'exhaust', 'pressure', 'air_quality', 'air_curtain') AND ((COALESCE(o.scheduled_for, o.request_date) <= $2 AND o.status IN ('planned', 'scheduled', 'in_progress')) OR (o.status = 'completed' AND (o.completed_at AT TIME ZONE 'America/Sao_Paulo')::date = $2::date))${correctiveScope}`, params);
  const movement = await client.query(`SELECT o.id, NULL::bigint AS "equipmentId", o.team_id AS "teamId", o.service_type AS "serviceType", o.status, NULL::text AS "weatherReason", to_char(COALESCE(o.scheduled_for, o.request_date), 'YYYY-MM-DD') AS "scheduledFor", o.completed_at AS "completedAt", o.request_number AS fuel, NULL::text AS sector, o.execution_location AS location, CASE o.priority WHEN 'urgent' THEN 'ALTA' WHEN 'high' THEN 'MEDIA' ELSE 'BAIXA' END AS criticality, t.name AS "teamName", COALESCE(e.code, ue.code) AS "establishmentCode" FROM service_orders o LEFT JOIN teams t ON t.id = o.team_id LEFT JOIN establishments e ON e.id = o.establishment_id LEFT JOIN units u ON u.id = o.unit_id LEFT JOIN establishments ue ON ue.id = u.establishment_id LEFT JOIN clients c ON c.id = u.client_id WHERE COALESCE(e.company_id, c.company_id) = $1 AND o.service_type = 'movement' AND ((COALESCE(o.scheduled_for, o.request_date) <= $2 AND o.status IN ('planned', 'scheduled', 'in_progress')) OR (o.status = 'completed' AND (o.completed_at AT TIME ZONE 'America/Sao_Paulo')::date = $2::date))${correctiveScope}`, params);
  return [...result.rows, ...corrective.rows, ...movement.rows].sort((a, b) => String(a.scheduledFor).localeCompare(String(b.scheduledFor)) || Number(a.teamId || 0) - Number(b.teamId || 0));
}

async function listAgenda({ companyId, date, teamId = null, establishmentId = null }) {
  const resolveSupport = (teamEstablishmentId, targetDate) => correctiveSupportTeamIds({ companyId, establishmentId: teamEstablishmentId, date: targetDate });
  await routeUnassignedOperationalOrders(companyId, date, resolveSupport, establishmentId);
  await rebalanceCorrectiveDayTasks({ companyId, date, establishmentId });
  const params = [companyId, date];
  const clauses = [`c.company_id = $1`, `((ag.scheduled_for <= $2 AND ag.status IN ('planned', 'released', 'scheduled', 'in_progress', 'partially_completed', 'pending_weather', 'pending_capacity')) OR (ag.status = 'completed' AND (ag.completed_at AT TIME ZONE 'America/Sao_Paulo')::date = $2::date))`];
  if (teamId) { params.push(teamId); clauses.push(`ag.team_id = $${params.length}`); }
  else if (establishmentId) { params.push(establishmentId); clauses.push(`COALESCE(eq.establishment_id, u.establishment_id) = $${params.length}`); }
  const result = await pool.query(`SELECT ag.id, ag.equipment_id AS "equipmentId", ag.team_id AS "teamId", ag.service_type AS "serviceType", ag.status, ag.weather_reason AS "weatherReason", to_char(ag.scheduled_for, 'YYYY-MM-DD') AS "scheduledFor", ag.completed_at AS "completedAt", eq.tag AS fuel, eq.sector, eq.location, eq.criticality, t.name AS "teamName", est.code AS "establishmentCode" FROM agenda_services ag JOIN equipment eq ON eq.id = ag.equipment_id JOIN units u ON u.id = eq.unit_id JOIN clients c ON c.id = u.client_id LEFT JOIN teams t ON t.id = ag.team_id LEFT JOIN establishments est ON est.id = COALESCE(eq.establishment_id, u.establishment_id) WHERE ${clauses.join(' AND ')} ORDER BY ag.scheduled_for, ag.team_id, eq.sector, eq.tag`, params);
  const preventiveIds = result.rows.map((row) => row.id).filter(Boolean);
  if (preventiveIds.length) {
    const meta = await pool.query(`SELECT ag.id, ag.preventive_cycle_id AS "preventiveCycleId", ag.preventive_stage AS "preventiveStage" FROM agenda_services ag WHERE ag.id = ANY($1::bigint[])`, [preventiveIds]);
    const byId = new Map(meta.rows.map((row) => [String(row.id), row]));
    result.rows.forEach((row) => Object.assign(row, byId.get(String(row.id)) || {}));
  }
  const correctiveParams = [companyId, date];
  const correctiveClauses = [`COALESCE(e.company_id, c.company_id) = $1`, `o.service_type IN ('corrective', 'duct', 'exhaust', 'pressure', 'air_quality', 'air_curtain')`, `((COALESCE(o.scheduled_for, o.request_date) <= $2 AND o.status IN ('planned', 'scheduled', 'in_progress')) OR (o.status = 'completed' AND (o.completed_at AT TIME ZONE 'America/Sao_Paulo')::date = $2::date))`];
  if (teamId) { correctiveParams.push(teamId); correctiveClauses.push(`o.team_id = $${correctiveParams.length}`); }
  else if (establishmentId) { correctiveParams.push(establishmentId); correctiveClauses.push(`COALESCE(o.establishment_id, u.establishment_id) = $${correctiveParams.length}`); }
  const corrective = await pool.query(`SELECT o.id, NULL::bigint AS "equipmentId", o.team_id AS "teamId", o.service_type AS "serviceType", o.status, NULL::text AS "weatherReason", to_char(COALESCE(o.scheduled_for, o.request_date), 'YYYY-MM-DD') AS "scheduledFor", o.completed_at AS "completedAt", o.request_number AS fuel, NULL::text AS sector, o.execution_location AS location, CASE o.priority WHEN 'urgent' THEN 'ALTA' WHEN 'high' THEN 'MEDIA' ELSE 'BAIXA' END AS criticality, t.name AS "teamName", COALESCE(e.code, ue.code) AS "establishmentCode" FROM service_orders o LEFT JOIN teams t ON t.id = o.team_id LEFT JOIN establishments e ON e.id = o.establishment_id LEFT JOIN units u ON u.id = o.unit_id LEFT JOIN establishments ue ON ue.id = u.establishment_id LEFT JOIN clients c ON c.id = u.client_id WHERE ${correctiveClauses.join(' AND ')}`, correctiveParams);
  const movement = await pool.query(`SELECT o.id, NULL::bigint AS "equipmentId", o.team_id AS "teamId", o.service_type AS "serviceType", o.status, NULL::text AS "weatherReason", to_char(COALESCE(o.scheduled_for, o.request_date), 'YYYY-MM-DD') AS "scheduledFor", o.completed_at AS "completedAt", o.request_number AS fuel, NULL::text AS sector, o.execution_location AS location, CASE o.priority WHEN 'urgent' THEN 'ALTA' WHEN 'high' THEN 'MEDIA' ELSE 'BAIXA' END AS criticality, t.name AS "teamName", COALESCE(e.code, ue.code) AS "establishmentCode" FROM service_orders o LEFT JOIN teams t ON t.id = o.team_id LEFT JOIN establishments e ON e.id = o.establishment_id LEFT JOIN units u ON u.id = o.unit_id LEFT JOIN establishments ue ON ue.id = u.establishment_id LEFT JOIN clients c ON c.id = u.client_id WHERE ${correctiveClauses.filter((clause) => !clause.includes('o.service_type IN')).join(' AND ')} AND o.service_type = 'movement'`, correctiveParams);
  return [...result.rows, ...corrective.rows, ...movement.rows].sort((a, b) => String(a.scheduledFor).localeCompare(String(b.scheduledFor)) || Number(a.teamId || 0) - Number(b.teamId || 0));
}

async function completeOrder({ companyId, orderId, teamId, source, establishmentId }) {
  if (source === 'service_order') {
    const serviceOrder = await pool.query(`UPDATE service_orders o
      SET status = 'completed', started_at = COALESCE(o.started_at, now()), completed_at = now()
      WHERE o.id = $1 AND o.service_type IN ('corrective', 'duct', 'exhaust', 'pressure', 'air_quality', 'air_curtain', 'movement')
        AND o.status IN ('planned', 'scheduled', 'in_progress')
        AND (EXISTS (SELECT 1 FROM establishments e WHERE e.id = o.establishment_id AND e.company_id = $2)
          OR EXISTS (SELECT 1 FROM units u JOIN clients c ON c.id = u.client_id WHERE u.id = o.unit_id AND c.company_id = $2))
        AND ($3::bigint IS NULL OR o.team_id = $3)
        AND ($4::bigint IS NULL OR COALESCE(o.establishment_id, (SELECT establishment_id FROM units WHERE id=o.unit_id))=$4)
      RETURNING o.id`, [orderId, companyId, teamId, establishmentId]);
    return serviceOrder.rows[0] || null;
  }

  const result = await pool.query(`UPDATE agenda_services ag SET status = 'completed', started_at = COALESCE(ag.started_at, now()), completed_at = now() FROM equipment eq, units u, clients c WHERE ag.id = $1 AND ag.status IN ('released', 'planned', 'scheduled', 'in_progress', 'partially_completed', 'pending_capacity') AND eq.id = ag.equipment_id AND u.id = eq.unit_id AND c.id = u.client_id AND c.company_id = $2 AND ($3::bigint IS NULL OR ag.team_id = $3) AND ($4::bigint IS NULL OR COALESCE(eq.establishment_id,u.establishment_id)=$4) RETURNING ag.id`, [orderId, companyId, teamId, establishmentId]);
  return result.rows[0] || null;
}

// Remove uma ordem de agenda ainda não executada (admin ou a própria equipe).
async function removeAgendaService({ companyId, orderId, teamId, source, establishmentId }) {
  if (source === 'service_order') {
    const corrective = await pool.query(`DELETE FROM service_orders o
        WHERE o.id=$1 AND o.service_type IN ('corrective', 'duct', 'exhaust', 'pressure', 'air_quality', 'air_curtain', 'movement') AND o.status IN ('planned','scheduled','in_progress')
        AND (EXISTS (SELECT 1 FROM establishments e WHERE e.id=o.establishment_id AND e.company_id=$2)
          OR EXISTS (SELECT 1 FROM units u JOIN clients c ON c.id=u.client_id WHERE u.id=o.unit_id AND c.company_id=$2))
        AND ($3::bigint IS NULL OR o.team_id=$3)
        AND ($4::bigint IS NULL OR COALESCE(o.establishment_id, (SELECT establishment_id FROM units WHERE id=o.unit_id))=$4) RETURNING o.id`, [orderId, companyId, teamId, establishmentId]);
    return corrective.rows[0] || null;
  }
  const result = await pool.query(`DELETE FROM agenda_services ag USING equipment eq, units u, clients c WHERE ag.id = $1 AND ag.status IN ('released', 'planned', 'scheduled', 'in_progress', 'partially_completed', 'pending_weather', 'pending_capacity') AND eq.id = ag.equipment_id AND u.id = eq.unit_id AND c.id = u.client_id AND c.company_id = $2 AND ($3::bigint IS NULL OR ag.team_id = $3) AND ($4::bigint IS NULL OR COALESCE(eq.establishment_id,u.establishment_id)=$4) RETURNING ag.id`, [orderId, companyId, teamId, establishmentId]);
  return result.rows[0] || null;
}

// Limpa ordens abertas da agenda — de um dia específico ou de todos os dias.
async function clearAgenda({ companyId, date, establishmentId = null }) {
  const params = [companyId];
  let dateClause = '';
  let establishmentClause = '';
  if (date) {
    params.push(date);
    dateClause = ` AND ag.scheduled_for = $2`;
  }
  if (establishmentId) {
    params.push(establishmentId);
    establishmentClause = ` AND COALESCE(eq.establishment_id, u.establishment_id) = $${params.length}`;
  }
  const result = await pool.query(`DELETE FROM agenda_services ag USING equipment eq, units u, clients c WHERE ag.status IN ('released', 'planned', 'scheduled', 'in_progress', 'partially_completed', 'pending_weather', 'pending_capacity') AND eq.id = ag.equipment_id AND u.id = eq.unit_id AND c.id = u.client_id AND c.company_id = $1${dateClause}${establishmentClause} RETURNING ag.id`, params);
  return { removed: result.rowCount };
}

// Alerta de apoio: dispara quando a reserva mensal do HE (equipe general) não
// comporta as higienizações devidas do mês — sobra trabalho para o HU.
async function maybeCreateHeAlert(client, { state, date, companyId, overflowByEstablishment }) {
  const generalEstIds = state.teams.filter((team) => team.role === 'general' && team.active).map((team) => String(teamEstablishmentId(team)));
  if (!generalEstIds.length) return null;
  const overflow = [];
  for (const estId of generalEstIds) {
    overflow.push(...(overflowByEstablishment.get(estId) || []));
  }
  if (!overflow.length) return null;
  const surplus = overflow.map((item) => ({ equipmentId: item.equipmentId, serviceType: 'hygienization' }));
  const capacityMinutes = state.teams.filter((team) => generalEstIds.includes(String(teamEstablishmentId(team))) && team.active).reduce((sum, team) => sum + team.capacityMinutes, 0);
  const demandMinutes = overflow.reduce((sum, item) => sum + item.minutes, 0);
  const huTeams = state.teams.filter((team) => team.active && !generalEstIds.includes(String(teamEstablishmentId(team))));
  const candidates = huTeams
    .map((team) => ({ team, coverage: surplus.filter((item) => allowedServiceTypes(team.role || 'general').includes(item.serviceType)).length }))
    .filter((entry) => entry.coverage > 0);
  const best = candidates.sort((a, b) => b.coverage - a.coverage)[0]?.team || null;
  const suggestedTeamId = best?.id || null;
  const payload = JSON.stringify({ date, demandMinutes, capacityMinutes, thresholdPct: 60, surplus, suggestedTeamId });
  const existing = await client.query(`SELECT id FROM agenda_alerts WHERE company_id = $1 AND target_date = $2 AND kind = 'he_support' AND status = 'open'`, [companyId, date]);
  if (existing.rows[0]) {
    await client.query(`UPDATE agenda_alerts SET payload = $1 WHERE id = $2`, [payload, existing.rows[0].id]);
    return { id: existing.rows[0].id, ...JSON.parse(payload), status: 'open' };
  }
  const created = await client.query(`INSERT INTO agenda_alerts (company_id, target_date, kind, payload) VALUES ($1, $2, 'he_support', $3) RETURNING id`, [companyId, date, payload]);
  return { id: created.rows[0].id, ...JSON.parse(payload), status: 'open' };
}

module.exports = { generateAgenda, listAgenda, completeOrder, removeAgendaService, clearAgenda, openCorrectiveEstablishments, correctiveSupportTeamIds, allowedServiceTypes, TEAM_ROLE_LABELS, blockedDayKeys, nextAvailableWorkingDay, listNonWorkingDays, listDailyOperations, DAILY_OPERATION_MODES, automaticDailyAssignments, manualDailyAssignments, preventivePairEquipmentIds, condenserIgnoredEquipmentIds, manualPreventiveServices, condenserTeamForPair, rebalanceCorrectiveDayTasks };
