const apiUrl = window.PMOC_API_BASE_URL || 'http://localhost:3003';
const agendaMessage = () => document.querySelector('#agenda-message');
function announce(message) { const node = agendaMessage(); if (node) { node.textContent = message; node.classList.add('success'); } }
const token = localStorage.getItem('pmocsys_token');
const user = JSON.parse(localStorage.getItem('pmocsys_user') || 'null');
const canConfigureOperations = ['admin', 'admin_technical', 'admin_financial'].includes(user?.role);

const dateSelect = document.querySelector('#agenda-date');
const datePicker = document.querySelector('#agenda-date-picker');
const specialWindowButton = document.querySelector('#add-special-window');

if (!token || !user) window.location.replace('./');
else {
  const name = user.full_name || 'Usuário';
  document.querySelector('#user-name').textContent = name;
  document.querySelector('#user-initial').textContent = name.trim().charAt(0).toUpperCase();
  if (['admin', 'admin_technical', 'admin_financial'].includes(user.role)) {
    document.querySelector('#clear-day').hidden = false;
    document.querySelector('#clear-all-days').hidden = false;
    document.querySelector('#manage-blocked').hidden = false;
  } else {
    document.querySelector('#classification-panel').hidden = true;
  }
  if (canConfigureOperations && specialWindowButton) specialWindowButton.hidden = false;
  (async () => { await loadNonWorkingDays(); loadAgenda(); })();
}
const serviceLabels = { filter_cleaning: 'Limpeza de filtro', hygienization: 'Higienização — Evaporadora' };
const serviceDurationMinutes = { filter_cleaning: 9.6, hygienization: 90, condenser_cleaning: 60, corrective: 0 };
serviceLabels.condenser_cleaning = 'Higienização — Condensadora';
serviceLabels.corrective = 'Manutenção corretiva';
serviceLabels.duct = 'Limpeza de dutos';
const roleLabels = { general: 'Limpeza + higienização', filter: 'Só limpeza de filtro', hygienization: 'Só higienização', corrective: 'Equipe principal de corretivas' };
const isExecutableOrder = (order) => !['completed', 'pending_weather', 'pending_capacity'].includes(order.status);

async function request(path, options = {}) {
  const response = await fetch(`${apiUrl}${path}`, { ...options, headers: { authorization: `Bearer ${token}`, ...(options.body ? { 'content-type': 'application/json' } : {}) } });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    localStorage.removeItem('pmocsys_token');
    localStorage.removeItem('pmocsys_user');
    window.location.replace('./');
    throw new Error('Sessão expirada. Faça login novamente.');
  }
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a operação.');
  return data;
}

function escapeHtml(value) { return String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]); }
function dateKey(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
function addDays(date, days) { const copy = new Date(date); copy.setDate(copy.getDate() + days); return copy; }
// Dias não úteis (feriados nacionais + bloqueios manuais da empresa) com motivo.
// Carregados do servidor — o servidor é a fonte da verdade do calendário.
let nonWorkingDays = new Map();
async function loadNonWorkingDays() {
  const from = dateKey(new Date());
  const to = dateKey(addDays(new Date(), 92));
  const data = await request(`/agenda/non-working?from=${from}&to=${to}`).catch(() => ({ days: [] }));
  nonWorkingDays = new Map((data.days || []).map((day) => [day.date, day]));
}
function nextWorkingDay(from) {
  let date = new Date(from);
  while (date.getDay() === 0 || date.getDay() === 6 || nonWorkingDays.has(dateKey(date))) date = addDays(date, 1);
  return date;
}
function selectedDate() {
  if (datePicker.value) return datePicker.value;
  const base = new Date();
  return dateKey(nextWorkingDay(addDays(base, dateSelect.value === 'tomorrow' ? 1 : 0)));
}
function blockedDayFor(date) { return nonWorkingDays.get(date) || null; }
function criticalityClass(value) { const level = String(value || '').toLocaleLowerCase('pt-BR'); return level === 'alta' ? 'high' : level === 'media' || level === 'média' ? 'medium' : 'low'; }

let allTeams = [];
let dailyOperations = [];
let agendaEquipment = [];
let specialSelections = new Map();
let agendaStandards = [];
let scheduleMode = 'automatic';
let pairedPreventiveCycles = new Set();
let currentOrders = [];

function specialWindowEstablishments() {
  return [...new Map(allTeams.map((team) => [String(team.establishmentId), { id: team.establishmentId, code: team.establishmentCode === 'HE' ? 'AEHU' : team.establishmentCode }])).values()];
}

function specialTeams() {
  const establishmentId = Number(document.querySelector('#special-establishment').value);
  return allTeams.filter((team) => Number(team.establishmentId) === establishmentId);
}

function renderSpecialSectors() {
  const establishmentId = Number(document.querySelector('#special-establishment').value);
  const sectors = [...new Set(agendaEquipment.filter((item) => Number(item.establishmentId) === establishmentId).map((item) => item.sector || 'Sem setor'))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  document.querySelector('#special-sector').innerHTML = sectors.map((sector) => `<option value="${escapeHtml(sector)}">${escapeHtml(sector)}</option>`).join('');
  document.querySelector('#special-bulk-team').innerHTML = specialTeams().map((team) => `<option value="${team.id}">${escapeHtml(team.name)}</option>`).join('');
  renderSpecialMachines();
}

function renderSpecialMachines() {
  const establishmentId = Number(document.querySelector('#special-establishment').value);
  const sector = document.querySelector('#special-sector').value;
  const search = document.querySelector('#special-search').value.trim().toLocaleLowerCase('pt-BR');
  const machines = agendaEquipment.filter((item) => Number(item.establishmentId) === establishmentId && (item.sector || 'Sem setor') === sector && `${item.fuel || ''} ${item.location || ''}`.toLocaleLowerCase('pt-BR').includes(search));
  const teamOptions = specialTeams().map((team) => `<option value="${team.id}">${escapeHtml(team.name)}</option>`).join('');
  document.querySelector('#special-items-body').innerHTML = machines.length ? machines.map((item) => `<tr data-special-equipment="${item.id}"><td><input type="checkbox" aria-label="Selecionar m\u00e1quina ${escapeHtml(item.fuel || `#${item.id}`)}" data-special-selected ${specialSelections.has(Number(item.id)) ? 'checked' : ''}></td><td><strong>${escapeHtml(item.fuel || `#${item.id}`)}</strong></td><td>${escapeHtml(item.location || '\u2014')}</td><td><select data-special-service aria-label="Servi\u00e7o da m\u00e1quina ${escapeHtml(item.fuel || `#${item.id}`)}"><option value="hygienization">Higieniza\u00e7\u00e3o</option><option value="filter_cleaning">Limpeza de filtros</option></select></td><td><select data-special-team aria-label="Equipe da m\u00e1quina ${escapeHtml(item.fuel || `#${item.id}`)}">${teamOptions}</select></td></tr>`).join('') : '<tr><td colspan="5">Nenhuma m\u00e1quina encontrada neste setor.</td></tr>';
  document.querySelectorAll('#special-items-body tr[data-special-equipment]').forEach((row) => {
    const selected = specialSelections.get(Number(row.dataset.specialEquipment));
    if (selected) { row.querySelector('[data-special-service]').value = selected.serviceType; row.querySelector('[data-special-team]').value = selected.teamId; }
  });
  document.querySelector('#special-select-all').checked = machines.length > 0 && machines.every((item) => specialSelections.has(Number(item.id)));
  updateSpecialSelectedCount();
}

function updateSpecialSelectedCount() {
  const selected = specialSelections.size;
  document.querySelector('#special-selected-count').textContent = `${selected} m\u00e1quina${selected === 1 ? '' : 's'} selecionada${selected === 1 ? '' : 's'}`;
}

async function openSpecialWindowPanel() {
  const panel = document.querySelector('#special-window-panel');
  if (!panel) return;
  panel.hidden = !panel.hidden;
  if (panel.hidden) return;
  specialSelections = new Map();
  if (!agendaEquipment.length) agendaEquipment = (await request('/agenda/equipment')).equipment || [];
  const establishments = specialWindowEstablishments();
  document.querySelector('#special-establishment').innerHTML = establishments.map((item) => `<option value="${item.id}">${escapeHtml(item.code)}</option>`).join('');
  renderSpecialSectors();
  const data = await request(`/agenda/special-windows?date=${selectedDate()}`).catch(() => ({ windows: [] }));
  document.querySelector('#special-window-list').innerHTML = (data.windows || []).map((window) => `<li><b>${escapeHtml(window.establishmentCode)} \u00b7 ${window.startTime === '00:00' && window.endTime === '23:59' ? 'Dia inteiro' : `${escapeHtml(window.startTime)}\u2013${escapeHtml(window.endTime)}`}</b><span>${window.items.length} m\u00e1quina(s) \u00b7 ${escapeHtml(window.reason)}</span></li>`).join('');
}

async function saveSpecialWindow(event) {
  event.preventDefault();
  const items = [...specialSelections.values()];
  if (!items.length) throw new Error('Selecione pelo menos uma m\u00e1quina.');
  if (items.some((item) => !item.teamId)) throw new Error('Selecione uma equipe para cada m\u00e1quina.');
  await request('/agenda/special-windows', { method: 'POST', body: JSON.stringify({ date: selectedDate(), establishmentId: Number(document.querySelector('#special-establishment').value), reason: document.querySelector('#special-reason').value.trim(), items }) });
 announce('Atendimento especial reservado. As máquinas foram retiradas da agenda normal.');
  await loadAgenda();
  await openSpecialWindowPanel();
}

async function loadAgenda() {
  const date = selectedDate();
  try {
    const [agenda, alerts, classification, weather, standards] = await Promise.all([
      request(`/agenda?date=${date}`),
      user.role === 'admin' ? request('/agenda/alerts').catch(() => ({ alerts: [] })) : Promise.resolve({ alerts: [] }),
      user.role === 'admin' ? request('/agenda/classification').catch(() => ({ equipment: [] })) : Promise.resolve({ equipment: [] }),
      request(`/agenda/weather?date=${date}`).catch(() => ({ weather: null })),
      canConfigureOperations ? request('/agenda/standards').catch(() => ({ standards: [] })) : Promise.resolve({ standards: [] }),
    ]);
    agendaStandards = standards.standards || [];
    const globalStandard = agendaStandards[0] || {};
    const standardValues = { filterCleaning: globalStandard.filterCleaning, hygienization: globalStandard.hygienization };
    allTeams = (agenda.teams || []).map((team) => ({ ...team, ...standardValues }));
    dailyOperations = agenda.operations || [];
    const orders = agenda.orders || [];
    currentOrders = orders;
    renderWeather(weather.weather || null);
    const blocked = agenda.blocked || blockedDayFor(date);
    document.querySelector('#summary-pending').textContent = orders.filter(isExecutableOrder).length;
    document.querySelector('#summary-done').textContent = orders.filter((order) => order.status === 'completed').length;
    if (blocked) {
      const reason = blocked.reason || (blocked.source === 'holiday' ? 'Feriado nacional' : 'Bloqueio manual');
      const label = blocked.source === 'manual' && blocked.id ? ' (bloqueio manual — pode remover em "Dias não úteis")' : '';
      document.querySelector('#teams-section').innerHTML = `<div class="agenda-note"><strong>${escapeHtml(date)} é dia não útil.</strong><span> ${escapeHtml(reason)}${label}. Nenhuma agenda é gerada para esta data — o sistema pula automaticamente para o próximo dia útil.</span></div>`;
    } else {
      renderRouteTable(orders);
      renderAlerts(alerts.alerts);
      renderClassification(classification.equipment);
      renderAutomaticPlan();
    }
  } catch (error) {
    document.querySelector('#teams-section').innerHTML = `<div class="agenda-note"><strong>${escapeHtml(error.message)}</strong><span> Verifique se a API está em execução.</span></div>`;
  }
}

function renderTeams(orders) {
  const section = document.querySelector('#teams-section');
  if (!allTeams.length) {
    section.innerHTML = `<div class="agenda-note"><strong>Nenhuma equipe cadastrada.</strong><span> O administrador precisa cadastrar as equipes primeiro.</span></div>`;
    return;
  }
  const stagesByCycle = new Map();
  orders.forEach((order) => {
    if (!order.preventiveCycleId || !order.preventiveStage) return;
    const stages = stagesByCycle.get(String(order.preventiveCycleId)) || new Set();
    stages.add(order.preventiveStage);
    stagesByCycle.set(String(order.preventiveCycleId), stages);
  });
  pairedPreventiveCycles = new Set([...stagesByCycle]
    .filter(([, stages]) => stages.has('evaporator') && stages.has('condenser'))
    .map(([id]) => id));
  const pairedCycles = pairedPreventiveCycles;
  const legend = '<div class="agenda-legend" aria-label="Legenda da higienização"><span><i class="agenda-legend-swatch preventive-paired"></i>Higienização com evaporadora + condensadora</span><span><i class="agenda-legend-swatch"></i>Somente evaporadora</span></div>';
  section.innerHTML = legend + allTeams.map((team) => {
    const teamOrders = orders.filter((order) => String(order.teamId) === String(team.id));
    const open = teamOrders.filter((order) => order.status !== 'completed');
    const pending = open.filter((order) => order.scheduledFor < selectedDate());
    const today = open.filter((order) => order.scheduledFor === selectedDate());
    const loadMinutes = today.reduce((sum, order) => sum + (serviceDurationMinutes[order.serviceType] || 20), 0);
    const pct = Math.min(100, Math.round((loadMinutes / (team.capacityMinutes || 480)) * 100));
    return `<article class="team-card"><div class="team-head"><div><h3>${escapeHtml(team.name)}</h3><small>${escapeHtml(team.establishmentCode)} · ${escapeHtml(roleLabels[team.role] || team.role || 'Limpeza + higienização')} · ${open.length} em aberto · ${pending.length} pendente(s)</small></div><div class="team-load"><progress value="${pct}" max="100"></progress><span>${pct}% da jornada hoje (${Math.round(loadMinutes / 6) / 10}h de ${Math.round((team.capacityMinutes || 480) / 60)}h)</span></div></div><ul class="order-list">${[...pending, ...today].length ? [...pending, ...today].map((order) => renderOrder(order)).join('') : '<li class="order-item"><div class="order-main"><b>Nenhum serviço</b><small>Agenda livre para esta equipe.</small></div></li>'}</ul></article>`;
  }).join('');
  const operationsByTeam = new Map(dailyOperations.map((operation) => [String(operation.teamId), operation]));
  section.querySelectorAll('.team-card').forEach((card, index) => {
    const team = allTeams[index];
    const operation = operationsByTeam.get(String(team.id));
    const label = operation ? `Modo de hoje: ${operation.mode} · ${operation.targetEstablishmentCode === 'HE' ? 'AEHU' : operation.targetEstablishmentCode || team.establishmentCode}` : 'Modo de hoje: padrão';
    const note = document.createElement('small');
    note.className = operation ? 'team-operation-special' : 'team-operation-normal';
    note.textContent = label;
    card.querySelector('.team-head > div')?.append(note);
  });
}

function renderRouteTableLegacy(orders) {
  const section = document.querySelector('#teams-section');
  if (!allTeams.length) {
    section.innerHTML = `<div class="agenda-note"><strong>Nenhuma equipe cadastrada.</strong><span> O administrador precisa cadastrar as equipes primeiro.</span></div>`;
    return;
  }
  const stagesByCycle = new Map();
  orders.forEach((order) => {
    if (!order.preventiveCycleId || !order.preventiveStage) return;
    const stages = stagesByCycle.get(String(order.preventiveCycleId)) || new Set();
    stages.add(order.preventiveStage);
    stagesByCycle.set(String(order.preventiveCycleId), stages);
  });
  pairedPreventiveCycles = new Set([...stagesByCycle]
    .filter(([, stages]) => stages.has('evaporator') && stages.has('condenser'))
    .map(([id]) => id));
  const taskOptions = (team) => {
    const selected = scheduleMode === 'manual' ? defaultManualMode(team) : team.role === 'filter' ? 'filter' : team.role === 'corrective' ? 'corrective' : 'hygienization';
    return `<select class="route-select" data-manual-team="${team.id}" ${scheduleMode === 'automatic' ? 'disabled' : ''}><option value="filter" ${selected === 'filter' ? 'selected' : ''}>Filtros</option><option value="hygienization" ${selected === 'hygienization' ? 'selected' : ''}>Higienização</option><option value="corrective" ${selected === 'corrective' ? 'selected' : ''}>Corretiva</option><option value="disabled" ${selected === 'disabled' ? 'selected' : ''}>Desabilitada</option></select>`;
  };
  const stageControl = (team) => {
    const isPreventive = team.role !== 'filter' && team.role !== 'corrective';
    if (!isPreventive) return '<span class="route-stage-empty">—</span>';
    return `<select class="route-select route-stage-select" data-manual-stage="${team.id}" ${scheduleMode === 'automatic' ? 'disabled' : ''}><option value="both" selected>Ambas</option><option value="evaporator">Evaporadora</option><option value="condenser">Condensadora</option></select>`;
  };
  const rows = allTeams.map((team) => {
    const teamOrders = orders.filter((order) => String(order.teamId) === String(team.id));
    const open = teamOrders.filter((order) => order.status !== 'completed');
    const pending = open.filter((order) => order.scheduledFor < selectedDate());
    const today = open.filter((order) => order.scheduledFor === selectedDate());
    const operation = dailyOperations.find((item) => String(item.teamId) === String(team.id));
    const route = [...pending, ...today].length ? [...pending, ...today].map((order) => renderOrder(order)).join('') : '<span class="route-empty">Nenhum serviço<br><small>Agenda livre para esta equipe.</small></span>';
    const icon = team.establishmentCode === 'AEHU' ? '▦' : team.role === 'filter' ? '▽' : team.role === 'corrective' ? '⚒' : '✣';
    return `<tr class="route-row"><td><div class="route-team"><span class="route-icon" aria-hidden="true">${icon}</span><strong>${escapeHtml(team.name)}</strong></div></td><td><span class="route-location">${escapeHtml(team.establishmentCode === 'HE' ? 'AEHU' : team.establishmentCode)}</span></td><td><span class="route-allocation">${Math.round(loadMinutes / 60 * 10) / 10} · ${escapeHtml(roleLabels[team.role] || team.role || 'Serviços')} · ${open.length} em aberto · ${pending.length} pendente(s)</span><div class="route-progress"><progress value="${pct}" max="100"></progress><small>${pct}% da jornada</small></div></td><td>${taskOptions(team)}</td><td>${stageControl(team)}</td><td><div class="route-situation">${route}</div>${operation ? `<small class="team-operation-special">Modo: ${escapeHtml(operation.mode)}</small>` : ''}</td></tr>`;
  }).join('');
  section.innerHTML = `<div class="route-panel"><div class="route-header"><div><h2>Roteiro das equipes</h2><span>Acompanhamento da carga de trabalho e serviços do dia.</span></div></div><div class="route-table-wrap"><table class="route-table"><thead><tr><th>Equipe</th><th>Local</th><th>Alocação de hoje</th><th>Tarefa da higienização</th><th>Etapa da higienização</th><th>Situação</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}

function renderRouteTable(orders) {
  const section = document.querySelector('#teams-section');
  const showManualControls = scheduleMode === 'manual';
  if (!allTeams.length) {
    section.innerHTML = '<div class="agenda-note"><strong>Nenhuma equipe cadastrada.</strong><span> O administrador precisa cadastrar as equipes primeiro.</span></div>';
    return;
  }
  const stagesByCycle = new Map();
  orders.forEach((order) => {
    if (order.status === 'pending_weather') return;
    if (!order.preventiveCycleId || !order.preventiveStage) return;
    const stages = stagesByCycle.get(String(order.preventiveCycleId)) || new Set();
    stages.add(order.preventiveStage);
    stagesByCycle.set(String(order.preventiveCycleId), stages);
  });
  pairedPreventiveCycles = new Set([...stagesByCycle]
    .filter(([, stages]) => stages.has('evaporator') && stages.has('condenser'))
    .map(([id]) => id));
  const taskOptions = (team) => {
    const selected = scheduleMode === 'manual' ? defaultManualMode(team) : team.role === 'filter' ? 'filter' : team.role === 'corrective' ? 'corrective' : 'hygienization';
    return `<select class="route-select" data-manual-team="${team.id}" ${scheduleMode === 'automatic' ? 'disabled' : ''}><option value="filter" ${selected === 'filter' ? 'selected' : ''}>Filtros</option><option value="hygienization" ${selected === 'hygienization' ? 'selected' : ''}>Higieniza&ccedil;&atilde;o</option><option value="corrective" ${selected === 'corrective' ? 'selected' : ''}>Corretiva</option><option value="disabled" ${selected === 'disabled' ? 'selected' : ''}>Desabilitada</option></select>`;
  };
  const stageControl = (team) => {
    const selectedTask = scheduleMode === 'manual' ? defaultManualMode(team) : team.role === 'filter' ? 'filter' : team.role === 'corrective' ? 'corrective' : 'hygienization';
    const isPreventive = selectedTask === 'hygienization';
    if (!isPreventive && scheduleMode === 'automatic') return '<span class="route-stage-empty">&mdash;</span>';
    const hidden = selectedTask !== 'hygienization' ? 'hidden' : '';
    return `<select class="route-select route-stage-select" data-manual-stage="${team.id}" ${scheduleMode === 'automatic' ? 'disabled' : ''} ${hidden}><option value="both" selected>Ambas</option><option value="evaporator">Evaporadora</option><option value="condenser">Condensadora</option></select>`;
  };
  const rows = allTeams.map((team) => {
    const teamOrders = orders.filter((order) => String(order.teamId) === String(team.id));
    const weatherPending = teamOrders.filter((order) => order.status === 'pending_weather' && order.serviceType === 'condenser_cleaning' && order.scheduledFor === selectedDate());
    const open = teamOrders.filter(isExecutableOrder);
    const pending = open.filter((order) => order.scheduledFor < selectedDate());
    const today = open.filter((order) => order.scheduledFor === selectedDate());
    const routeOrders = [...pending, ...today];
    const loadMinutes = today.reduce((sum, order) => sum + (serviceDurationMinutes[order.serviceType] || 20), 0);
    const pct = Math.min(100, Math.round((loadMinutes / (team.capacityMinutes || 480)) * 100));
    const operation = dailyOperations.find((item) => String(item.teamId) === String(team.id));
    const selectedTask = scheduleMode === 'manual' ? defaultManualMode(team) : team.role === 'filter' ? 'filter' : team.role === 'corrective' ? 'corrective' : 'hygienization';
    const countFor = (types, source = today) => new Set(source.filter((order) => types.includes(order.serviceType)).map((order) => String(order.fuel || order.equipmentId || order.id))).size;
    const correctiveTypes = ['corrective', 'duct', 'exhaust', 'pressure', 'air_quality', 'air_curtain', 'movement'];
    const automaticAllocation = [[countFor(['filter_cleaning']), 'limpezas de filtros'], [countFor(['hygienization', 'condenser_cleaning']), 'higieniza&ccedil;&otilde;es'], [countFor(correctiveTypes), 'corretivas']].filter(([count]) => count > 0).map(([count, label]) => `${count} ${label}`).join(' + ') || 'Sem servi&ccedil;os';
    const allocationLabel = showManualControls ? (selectedTask === 'filter' ? `${countFor(['filter_cleaning'])} limpezas de filtros` : selectedTask === 'corrective' ? `${countFor(correctiveTypes)} corretivas` : selectedTask === 'hygienization' ? `${countFor(['hygienization', 'condenser_cleaning'])} higieniza&ccedil;&otilde;es` : 'Equipe sem tarefa') : automaticAllocation;
    const routeFuelCount = countFor(['filter_cleaning', 'hygienization', 'condenser_cleaning', ...correctiveTypes], routeOrders);
    const route = routeOrders.length
      ? `<button class="route-expand" type="button" data-toggle-team="${team.id}" aria-expanded="false">Ver servi&ccedil;os <span>${routeFuelCount}</span></button>`
      : '<span class="route-empty">Nenhum servi&ccedil;o<br><small>Agenda livre para esta equipe.</small></span>';
    const icon = team.establishmentCode === 'AEHU' ? '&#9632;' : team.role === 'filter' ? '&#9661;' : team.role === 'corrective' ? '&#128736;' : '&#10022;';
    const details = routeOrders.length ? `<tr class="route-details-row" data-team-details="${team.id}" hidden><td colspan="${showManualControls ? 6 : 4}"><div class="route-details"><div class="route-details-head"><strong>${escapeHtml(team.name)} &middot; ${routeOrders.length} servi&ccedil;o(s)</strong><input type="search" data-team-search="${team.id}" placeholder="Pesquisar equipamento ou local" aria-label="Pesquisar servi&ccedil;os da equipe"></div><ul class="route-order-list">${routeOrders.map((order) => renderOrder(order)).join('')}</ul></div></td></tr>` : '';
    return `<tr class="route-row"><td><div class="route-team"><span class="route-icon" aria-hidden="true">${icon}</span><strong>${escapeHtml(team.name)}</strong></div></td><td><span class="route-location">${escapeHtml(team.establishmentCode === 'HE' ? 'AEHU' : team.establishmentCode)}</span></td><td><span class="route-allocation">${allocationLabel}</span></td>${showManualControls ? `<td>${taskOptions(team)}</td><td>${stageControl(team)}</td>` : ''}<td><div class="route-situation">${route}</div>${weatherPending.length ? `<small class="team-operation-special">${weatherPending.length} condensadora(s) adiada(s) por chuva</small>` : ''}${operation ? `<small class="team-operation-special">Modo: ${escapeHtml(operation.mode)}</small>` : ''}</td></tr>${details}`;
  }).join('');
  section.innerHTML = `<div class="route-panel"><div class="route-table-wrap"><table class="route-table"><thead><tr><th>Equipe</th><th>Local</th><th>Aloca&ccedil;&atilde;o de hoje</th>${showManualControls ? '<th>Tarefa da higieniza&ccedil;&atilde;o</th><th>Etapa da higieniza&ccedil;&atilde;o</th>' : ''}<th>Situa&ccedil;&atilde;o</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}

function renderOrderLegacy(order) {
  const label = `${serviceLabels[order.serviceType] || order.serviceType} · ${serviceDurationMinutes[order.serviceType] || ''} min`;
  const overdue = order.status !== 'completed' && order.scheduledFor < selectedDate();
  const statusLabel = { released: 'Liberado', in_progress: 'Em andamento', partially_completed: 'Parcialmente executado', pending_weather: 'Pendente por chuva', pending_capacity: 'Pendente por capacidade' }[order.status] || order.status;
  const removeButton = user.role === 'admin' ? `<button class="remove" type="button" aria-label="Remover serviço da agenda" data-remove="${order.id}" title="Remover deste dia">✕</button>` : '';
  const actions = !['completed', 'pending_weather', 'pending_capacity'].includes(order.status) && order.serviceType !== 'corrective' ? `<button class="conclude" type="button" data-complete="${order.id}">Concluir</button>${removeButton}` : removeButton;
  return `<li class="order-item ${order.status === 'completed' ? 'done' : ''}${overdue ? ' overdue' : ''}"><div class="order-main"><b>${escapeHtml(order.fuel || '—')} · ${escapeHtml(label)}</b><small>${escapeHtml(order.location || order.sector || '')}${overdue ? ' · <em>atrasado</em>' : ''} · ${escapeHtml(statusLabel)}${order.weatherReason ? ` · ${escapeHtml(order.weatherReason)}` : ''}</small></div><span class="badge ${criticalityClass(order.criticality)}">${escapeHtml(order.criticality || '—')}</span>${actions}</li>`;
}

function renderOrder(order) {
  const label = serviceLabels[order.serviceType] || order.serviceType;
  const overdue = order.status !== 'completed' && order.scheduledFor < selectedDate();
  const statusLabel = { released: 'Liberado', in_progress: 'Em andamento', partially_completed: 'Parcialmente executado', pending_weather: 'Pendente por chuva', pending_capacity: 'Pendente por capacidade' }[order.status] || order.status;
  const removeButton = canConfigureOperations ? `<button class="remove" type="button" aria-label="Remover servi&ccedil;o da agenda" data-remove="${order.id}" title="Remover deste dia">&times;</button>` : '';
  const actions = !['completed', 'pending_weather', 'pending_capacity'].includes(order.status) && order.serviceType !== 'corrective' ? `<button class="conclude" type="button" data-complete="${order.id}">Concluir</button>${removeButton}` : removeButton;
  const place = [order.location, order.sector].filter(Boolean).join(' &middot; ') || 'Local n&atilde;o informado';
  return `<li class="order-item ${order.status === 'completed' ? 'done' : ''}${overdue ? ' overdue' : ''}"><div class="order-main"><b>${escapeHtml(order.fuel || '&mdash;')} &middot; ${escapeHtml(label)}</b><small>Local: ${escapeHtml(place)} &middot; ${escapeHtml(statusLabel)}${overdue ? ' &middot; atrasado' : ''}${order.weatherReason ? ` &middot; ${escapeHtml(order.weatherReason)}` : ''}</small></div><span class="badge ${criticalityClass(order.criticality)}">${escapeHtml(order.criticality || '&mdash;')}</span>${actions}</li>`;
}

const renderOrderBase = renderOrder;
renderOrder = (order) => {
  const html = renderOrderBase(order);
  return pairedPreventiveCycles.has(String(order.preventiveCycleId))
    ? html.replace('class="order-item ', 'class="order-item preventive-paired ')
    : html;
};

function renderAlerts(alerts) {
  const banner = document.querySelector('#alert-banner');
  if (!alerts.length) { banner.hidden = true; return; }
  const alert = alerts[0];
  const payload = alert.payload || {};
  const surplus = (payload.surplus || []).length;
  const huTeams = allTeams.filter((team) => team.establishmentCode === 'HU');
  banner.hidden = false;
  banner.innerHTML = `<div><strong>Alerta: apoio ao AEHU necessário</strong><span> A demanda do dia ${escapeHtml(payload.date || '')} (${Math.round((payload.demandMinutes || 0) / 60 * 10) / 10}h) passa do limite de ${payload.thresholdPct || 60}% da capacidade da Equipe 4 (${Math.round((payload.capacityMinutes || 0) / 60)}h). ${surplus ? `Foram sugeridos ${surplus} serviço(s) para transferência.` : ''}</span></div><div class="alert-actions"><select id="alert-team-select"><option value="">Selecionar equipe do HU</option>${huTeams.map((team) => `<option value="${team.id}">${escapeHtml(team.name)}</option>`).join('')}</select><button class="primary" type="button" id="approve-alert" data-alert="${alert.id}">Aprovar transferência</button><button class="secondary" type="button" id="dismiss-alert" data-alert="${alert.id}">Dispensar</button></div>`;
  if (payload.suggestedTeamId) {
    const select = document.querySelector('#alert-team-select');
    if (select) select.value = String(payload.suggestedTeamId);
  }
}

function renderClassification(list) {
  const panel = document.querySelector('#classification-panel');
  const tbody = document.querySelector('#classification-list');
  if (!list.length) {
    tbody.innerHTML = `<tr class="empty-row"><td colspan="6"><div class="empty-state"><strong>Nenhuma pendência</strong><span>Todas as máquinas já possuem criticidade definida.</span></div></td></tr>`;
    return;
  }
  panel.hidden = false;
  tbody.innerHTML = list.map((item) => `<tr><td><strong>${escapeHtml(item.fuel || '')}</strong></td><td>${escapeHtml(item.establishment_code || '')}</td><td>${escapeHtml(item.sector || '')}</td><td>${escapeHtml(item.location || '')}</td><td><select class="classify-select" data-id="${item.id}"><option value="">Selecionar</option><option value="ALTA">ALTA</option><option value="MEDIA">MEDIA</option><option value="BAIXA">BAIXA</option></select></td><td><button class="classify-save" type="button" data-id="${item.id}">Salvar</button></td></tr>`).join('');
}

function teamModeOptions() {
  return [['auto', 'Automático'], ['filter', 'Filtro'], ['hygienization', 'Higienização'], ['disabled', 'Desativada']]
    .map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
}

// 1 controle por equipe (seção 9 das regras): Automático é o padrão e os modos
// valem apenas para a data selecionada, no momento da geração (não persistidos).
function renderTeamModes(teams) {
  const container = document.querySelector('#team-modes');
  if (!container || !teams.length) return;
  if (container.dataset.ready) return;
  container.innerHTML = `<span class="team-modes-title">Modo das equipes em ${escapeHtml(selectedDate())} (vale só nesta geração)</span>` + teams.map((team) =>
    `<label class="team-mode" title="${escapeHtml(team.name)}: Automático segue o papel; Filtro/Higienização forçam o tipo do dia; Desativada tira a equipe do dia"><span>${escapeHtml(team.name)}</span><select data-team="${team.id}">${teamModeOptions()}</select></label>`).join('');
  container.hidden = false;
  container.dataset.ready = '1';
  container.addEventListener('change', (event) => {
    const select = event.target.closest('select[data-team]');
    if (!select) return;
    select.classList.toggle('mode-non-auto', select.value !== 'auto');
    select.classList.toggle('mode-disabled', select.value === 'disabled');
  });
}

function resetTeamModes() {
  const container = document.querySelector('#team-modes');
  if (!container) return;
  container.querySelectorAll('select').forEach((select) => { select.value = 'auto'; select.className = ''; });
  const title = container.querySelector('.team-modes-title');
  if (title) title.textContent = `Modo das equipes em ${selectedDate()} (vale só nesta geração)`;
}

function operationModeOptions() {
  return [['auto', 'Automático'], ['filter', 'Filtros'], ['hygienization', 'Higienização'], ['corrective', 'Corretivas'], ['support_hu', 'Apoio ao HU'], ['support_aehu', 'Apoio ao AEHU'], ['disabled', 'Desativada']]
    .map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
}

function renderDailyOperations(teams) {
  const container = document.querySelector('#team-modes');
  const button = document.querySelector('#configure-operations');
  if (!container || !button || !canConfigureOperations) return;
  button.hidden = false;
  container.hidden = true;
  const operationsByTeam = new Map(dailyOperations.map((operation) => [String(operation.teamId), operation]));
  const establishments = [...new Map(teams.map((team) => [String(team.establishmentId), { id: team.establishmentId, code: team.establishmentCode === 'HE' ? 'AEHU' : team.establishmentCode }])).values()];
  container.innerHTML = `<div class="team-modes-title">Escala excepcional de ${escapeHtml(formatDateBR(selectedDate()))}<small>Altera somente este dia. A função oficial permanece intacta.</small></div><div class="daily-operation-grid">${teams.map((team) => {
    const operation = operationsByTeam.get(String(team.id));
    const types = operation?.serviceTypes || [];
    return `<article class="daily-operation" data-operation-team="${team.id}"><div class="daily-operation-head"><div><strong>${escapeHtml(team.name)}</strong><small>Base: ${escapeHtml(team.establishmentCode === 'HE' ? 'AEHU' : team.establishmentCode)} · Função oficial: ${escapeHtml(roleLabels[team.role] || team.role || 'Automático')}</small></div><span class="operation-badge ${operation ? '' : 'normal'}">${operation ? 'Escala especial' : 'Padrão'}</span></div><div class="daily-operation-fields"><label>Modo<select data-operation-mode="${team.id}">${operationModeOptions()}</select></label><label>Unidade<select data-operation-establishment="${team.id}">${establishments.map((item) => `<option value="${item.id}">${escapeHtml(item.code)}</option>`).join('')}</select></label><label>Serviços permitidos<select multiple data-operation-services="${team.id}"><option value="filter_cleaning">Filtros</option><option value="hygienization">Higienização</option></select></label><label>Prioridade<select data-operation-priority="${team.id}"><option value="0">Normal</option><option value="1">Alta</option></select></label><label>Início<input type="time" data-operation-start="${team.id}"></label><label>Fim<input type="time" data-operation-end="${team.id}"></label><label>Motivo<input data-operation-reason="${team.id}" maxlength="240" placeholder="Ex.: apoio à corretiva"></label></div><div class="daily-operation-actions"><button class="primary" type="button" data-save-operation="${team.id}">Salvar escala</button>${operation ? `<button class="secondary" type="button" data-restore-operation="${team.id}">Voltar ao padrão</button>` : ''}</div></article>`;
  }).join('')}</div>`;
  container.querySelectorAll('select[data-operation-services]').forEach((select) => {
    if (!select.querySelector('option[value="condenser_cleaning"]')) select.insertAdjacentHTML('beforeend', '<option value="condenser_cleaning">Condensadora</option>');
  });
  teams.forEach((team) => {
    const operation = operationsByTeam.get(String(team.id));
    const types = operation?.serviceTypes || [];
    const mode = container.querySelector(`[data-operation-mode="${team.id}"]`);
    const establishment = container.querySelector(`[data-operation-establishment="${team.id}"]`);
    const services = container.querySelector(`[data-operation-services="${team.id}"]`);
    const priority = container.querySelector(`[data-operation-priority="${team.id}"]`);
    const start = container.querySelector(`[data-operation-start="${team.id}"]`);
    const end = container.querySelector(`[data-operation-end="${team.id}"]`);
    const reason = container.querySelector(`[data-operation-reason="${team.id}"]`);
    if (mode) mode.value = operation?.mode || 'auto';
    if (establishment) establishment.value = String(operation?.targetEstablishmentId || team.establishmentId);
    if (services) [...services.options].forEach((option) => { option.selected = types.includes(option.value); });
    if (priority) priority.value = String(operation?.priority || 0);
    if (start) start.value = operation?.startTime || '';
    if (end) end.value = operation?.endTime || '';
    if (reason) reason.value = operation?.reason || '';
  });
}

async function saveDailyOperation(teamId) {
  const operation = {
    teamId: Number(teamId),
    mode: document.querySelector(`[data-operation-mode="${teamId}"]`).value,
    targetEstablishmentId: Number(document.querySelector(`[data-operation-establishment="${teamId}"]`).value),
    serviceTypes: [...document.querySelector(`[data-operation-services="${teamId}"]`).selectedOptions].map((option) => option.value),
    priority: Number(document.querySelector(`[data-operation-priority="${teamId}"]`).value),
    startTime: document.querySelector(`[data-operation-start="${teamId}"]`).value || null,
    endTime: document.querySelector(`[data-operation-end="${teamId}"]`).value || null,
    reason: document.querySelector(`[data-operation-reason="${teamId}"]`).value.trim(),
  };
  await request('/agenda/operations', { method: 'PUT', body: JSON.stringify({ date: selectedDate(), operations: [operation] }) });
  await loadAgenda();
  document.querySelector('#team-modes').hidden = false;
}

async function restoreDailyOperation(teamId) {
  await request(`/agenda/operations/team/${teamId}?date=${selectedDate()}`, { method: 'DELETE' });
  await loadAgenda();
  document.querySelector('#team-modes').hidden = false;
}

function defaultManualMode(team) {
  if (team.role === 'filter') return 'filter';
  if (team.role === 'hygienization') return 'hygienization';
  if (team.role === 'corrective') return 'corrective';
  if (team.role === 'general') return 'hygienization';
  return 'disabled';
}

function renderAutomaticPlan() {
  const panel = document.querySelector('#automatic-plan');
  if (!panel) return;
  panel.innerHTML = `<span class="automatic-summary"><b>${allTeams.length} equipes distribuídas</b><small>pelos padrões vigentes</small></span>`;
}

function renderAgendaStandardsLegacy() {
  const panel = document.querySelector('#agenda-standards-panel');
  const list = document.querySelector('#agenda-standards-list');
  if (!panel || !list) return;
  list.innerHTML = agendaStandards.map((standard) => `<article class="agenda-standard" data-standard-team="${standard.teamId}">
    <div><strong>${escapeHtml(standard.teamName)}</strong><small>${escapeHtml(standard.establishmentCode)}</small></div>
    <label>Filtros/dia<input data-standard-filter="${standard.teamId}" type="number" min="0" step="1" value="${standard.filterCleaning}"></label>
    <label>HigienizaÃ§Ã£o/dia<input data-standard-hygiene="${standard.teamId}" type="number" min="0" step="1" value="${standard.hygienization}"></label>
    <button class="primary" type="button" data-save-standard="${standard.teamId}">Salvar padrão</button>
  </article>`).join('') || '<p class="agenda-note">Nenhuma equipe disponível para este administrador.</p>';
}

async function saveAgendaStandardLegacy(teamId) {
  const filterCleaning = Number(document.querySelector(`[data-standard-filter="${teamId}"]`)?.value);
  const hygienization = Number(document.querySelector(`[data-standard-hygiene="${teamId}"]`)?.value);
  const result = await request(`/agenda/standards/${teamId}`, { method: 'PUT', body: JSON.stringify({ filterCleaning, hygienization }) });
  agendaStandards = agendaStandards.map((standard) => String(standard.teamId) === String(teamId) ? result.standard : standard);
  const standard = result.standard;
  allTeams = allTeams.map((team) => String(team.id) === String(teamId) ? { ...team, ...standard } : team);
  renderAutomaticPlan();
  renderAgendaStandards();
  announce('Novo padrão salvo. O modo automático já usará este valor nas próximas gerações.');
}

function renderAgendaStandards() {
  const panel = document.querySelector('#agenda-standards-panel');
  const list = document.querySelector('#agenda-standards-list');
  if (!panel || !list) return;
  const standard = agendaStandards[0] || { filterCleaning: 30, hygienization: 5 };
  list.innerHTML = `<article class="agenda-standard agenda-standard-global"><div><strong>PadrÃ£o geral da agenda</strong><small>Aplicado a todas as equipes visÃ­veis para este administrador.</small></div><label>Filtros/dia<input data-global-standard-filter type="number" min="0" step="1" value="${standard.filterCleaning}"></label><label>HigienizaÃ§Ã£o/dia<input data-global-standard-hygiene type="number" min="0" step="1" value="${standard.hygienization}"></label><button class="primary" type="button" data-save-standard>Salvar padrÃ£o</button></article>`;
}

async function saveAgendaStandard() {
  const filterCleaning = Number(document.querySelector('[data-global-standard-filter]')?.value);
  const hygienization = Number(document.querySelector('[data-global-standard-hygiene]')?.value);
  const result = await request('/agenda/standards', { method: 'PUT', body: JSON.stringify({ filterCleaning, hygienization }) });
  agendaStandards = agendaStandards.map((standard) => ({ ...standard, ...result.standard }));
  allTeams = allTeams.map((team) => ({ ...team, ...result.standard }));
  renderAgendaStandards();
  const status = document.createElement('p');
  status.className = 'agenda-standard-status';
  status.textContent = `Salvo: ${hygienization} higienizacoes e ${filterCleaning} filtros por dia.`;
  document.querySelector('#agenda-standards-list')?.prepend(status);
  announce('Novo padrÃ£o salvo. O modo automÃ¡tico jÃ¡ usarÃ¡ este valor nas prÃ³ximas geraÃ§Ãµes.');
}

function renderAgendaStandards() {
  const panel = document.querySelector('#agenda-standards-panel');
  const list = document.querySelector('#agenda-standards-list');
  if (!panel || !list) return;
  const standard = agendaStandards[0] || { filterCleaning: 30, hygienization: 5 };
  list.innerHTML = `<article class="agenda-standard agenda-standard-global"><div><strong>Padr&atilde;o geral da agenda</strong><small>Aplicado a todas as equipes vis&iacute;veis para este administrador.</small></div><label>Filtros/dia<input data-global-standard-filter type="number" min="0" step="1" value="${standard.filterCleaning}"></label><label>Higieniza&ccedil;&atilde;o/dia<input data-global-standard-hygiene type="number" min="0" step="1" value="${standard.hygienization}"></label><button class="primary" type="button" data-save-standard>Salvar padr&atilde;o</button></article>`;
}

function renderManualPlan() {
  const panel = document.querySelector('#manual-plan');
  if (!panel || scheduleMode !== 'manual') return;
  panel.innerHTML = allTeams.map((team) => `<label class="manual-team"><span><b>${escapeHtml(team.name)}</b><small>${escapeHtml(team.establishmentCode === 'HE' ? 'AEHU' : team.establishmentCode)}</small></span><select data-manual-team="${team.id}"><option value="filter">Filtros</option><option value="hygienization">Higienização</option><option value="corrective">Corretiva</option><option value="disabled">Desabilitada</option></select></label>`).join('');
  allTeams.forEach((team) => { const select = panel.querySelector(`[data-manual-team="${team.id}"]`); if (select) select.value = defaultManualMode(team); });
}

function renderManualStageSelectors() {
  const panel = document.querySelector('#manual-plan');
  if (!panel || scheduleMode !== 'manual') return;
  panel.querySelectorAll('[data-manual-team]').forEach((select) => {
    const stage = document.createElement('select');
    stage.className = 'manual-stage-select';
    stage.dataset.manualStage = select.dataset.manualTeam;
    stage.innerHTML = '<option value="both">Ambas</option><option value="evaporator">Evaporadora</option><option value="condenser">Condensadora</option>';
    const toggle = () => { stage.hidden = select.value !== 'hygienization'; };
    select.insertAdjacentElement('afterend', stage);
    select.addEventListener('change', toggle);
    toggle();
  });
}

function setScheduleMode(mode) {
  scheduleMode = mode;
  document.querySelector('#automatic-mode').className = mode === 'automatic' ? 'primary' : 'secondary';
  document.querySelector('#manual-mode').className = mode === 'manual' ? 'primary' : 'secondary';
  const automaticPlan = document.querySelector('#automatic-plan');
  if (automaticPlan) automaticPlan.hidden = mode !== 'automatic';
  document.querySelector('#manual-plan').hidden = mode !== 'manual';
  renderRouteTable(currentOrders);
}

async function generateAgenda() {
  const button = document.querySelector('#generate-agenda');
  const blocked = blockedDayFor(selectedDate());
  if (blocked) {
 announce(`${selectedDate()} é dia não útil (${blocked.reason || (blocked.source === 'holiday' ? 'Feriado nacional' : 'Bloqueio manual')}). Nenhuma agenda é gerada para esta data.`);
    return;
  }
  try {
    button.disabled = true;
    button.textContent = 'GERANDO...';
    const body = { date: selectedDate(), scheduleMode };
    if (scheduleMode === 'manual') body.manualAssignments = allTeams.map((team) => {
      const mode = document.querySelector(`[data-manual-team="${team.id}"]`)?.value || 'disabled';
      const preventiveStage = document.querySelector(`[data-manual-stage="${team.id}"]`)?.value;
      return { teamId: team.id, mode, ...(mode === 'hygienization' ? { preventiveStage } : {}) };
    });
    const result = await request('/agenda/generate', { method: 'POST', body: JSON.stringify(body) });
    const createdForDay = Number(result.created ?? 0);
    const unassigned = (result.orders || []).filter((order) => order.scheduledFor === selectedDate() && !order.teamId).length;
 announce(`Agenda do dia gerada: ${createdForDay} serviço(s) criado(s).${unassigned ? ` ${unassigned} ficou(aram) sem equipe por falta de capacidade.` : ''}`);
    await loadAgenda();
  } catch (error) {
    document.querySelector('#teams-section').innerHTML = `<div class="agenda-note"><strong>${escapeHtml(error.message)}</strong></div>`;
  } finally {
    button.disabled = false;
    button.textContent = 'Gerar agenda do dia';
  }
}

async function completeOrder(orderId) {
  try {
    await request(`/agenda/services/${orderId}/complete`, { method: 'POST' });
    await loadAgenda();
  } catch (error) { alert(error.message); }
}

async function removeOrder(orderId) {
  if (!confirm('Remover este serviço da agenda? A máquina voltará a ficar pendente e poderá ser agendada novamente.')) return;
  try {
    await request(`/agenda/services/${orderId}`, { method: 'DELETE' });
    await loadAgenda();
  } catch (error) { alert(error.message); }
}

async function clearAgendaDay() {
  const date = selectedDate();
  if (!confirm(`Limpar TODOS os serviços abertos do dia ${date}? Esta ação não pode ser desfeita.`)) return;
  try {
    const result = await request(`/agenda?date=${date}`, { method: 'DELETE' });
    alert(`${result.removed} serviço(s) removido(s) do dia ${date}.`);
    await loadAgenda();
  } catch (error) { alert(error.message); }
}

async function clearAgendaAllDays() {
  if (!confirm('Limpar TODOS os serviços abertos de todas as datas? Serviços em andamento e parcialmente concluídos também serão removidos. Os serviços concluídos serão preservados. Esta ação não pode ser desfeita.')) return;
  try {
    const result = await request('/agenda', { method: 'DELETE' });
    alert(`${result.removed} serviço(s) aberto(s) removido(s) de todas as datas.`);
    await loadAgenda();
  } catch (error) { alert(error.message); }
}

async function approveAlert(alertId) {
  const select = document.querySelector('#alert-team-select');
  if (!select?.value) { alert('Selecione a equipe do HU que irá apoiar.'); return; }
  try {
    await request(`/agenda/alerts/${alertId}/approve`, { method: 'POST', body: JSON.stringify({ teamId: select.value }) });
    await loadAgenda();
  } catch (error) { alert(error.message); }
}

async function dismissAlert(alertId) {
  try {
    await request(`/agenda/alerts/${alertId}/dismiss`, { method: 'POST' });
    await loadAgenda();
  } catch (error) { alert(error.message); }
}

async function classifyEquipment(equipmentId, criticality) {
  if (!criticality) { alert('Selecione a criticidade antes de salvar.'); return; }
  try {
    await request(`/agenda/classification/${equipmentId}`, { method: 'POST', body: JSON.stringify({ criticality }) });
    await loadAgenda();
  } catch (error) { alert(error.message); }
}

function formatDateBR(date) {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

// Widget básico de previsão do tempo no cabeçalho (previsão da data aberta).
function renderWeather(weather) {
  const widget = document.querySelector('#weather-mini');
  const icon = document.querySelector('#weather-icon');
  const text = document.querySelector('#weather-text');
  if (!widget || !weather || !weather.label) { if (widget) widget.hidden = true; return; }
  const code = Number.isFinite(Number(weather.code)) ? Number(weather.code) : null;
  const rainByCode = code != null && ((code >= 51 && code <= 67) || (code >= 80 && code <= 99));
  const cloudByCode = code != null && [3, 45, 48].includes(code);
  const isRain = Boolean(weather.rain || rainByCode);
  const isCloud = cloudByCode || isRain;
  const isNight = (() => {
    const hour = new Date().getHours();
    return hour >= 18 || hour < 6;
  })();
  const visualState = isNight && isRain ? 'night-rain' : isNight ? 'night' : isRain ? 'rain' : isCloud ? 'cloud' : 'sun';
  icon.innerHTML = `<span class="weather-art weather-art--${visualState}" aria-hidden="true">
    <span class="weather-sun"></span><span class="weather-moon"></span>
    <span class="weather-cloud weather-cloud--back"></span><span class="weather-cloud weather-cloud--front"></span>
    <span class="weather-drops"><i></i><i></i><i></i></span>
  </span>`;
  const rainParts = [];
  if (weather.rain) {
    if (weather.precipitationMm != null) rainParts.push(`${weather.precipitationMm} mm previstos`);
    if (weather.precipitationProbability != null) rainParts.push(`${weather.precipitationProbability}% de chuva`);
  } else if (weather.precipitationProbability != null && weather.precipitationProbability > 0) {
    rainParts.push(`${weather.precipitationProbability}% de chuva`);
  }
  const temps = [weather.tempMin, weather.tempMax].filter((value) => value != null).join('° a ') + (weather.tempMax != null || weather.tempMin != null ? '°' : '');
  const rainLine = rainParts.length ? `<small class="rain">${escapeHtml(rainParts.join(' · '))}</small>` : '';
  text.innerHTML = `<b>${escapeHtml(weather.label)} · ${escapeHtml(weather.city || '')}</b>${temps ? `<small>${escapeHtml(temps)}</small>` : ''}${rainLine}`;
  widget.hidden = false;
}

// Painel "Dias não úteis": feriados nacionais (apenas exibição) + bloqueios
// manuais da empresa (adicionar/remover).
async function renderBlockedPanel() {
  const panel = document.querySelector('#non-working-panel');
  const list = document.querySelector('#block-list');
  if (panel.hidden) return;
  const from = new Date();
  const to = addDays(from, 92);
  const data = await request(`/agenda/non-working?from=${dateKey(from)}&to=${dateKey(to)}`).catch(() => ({ days: [] }));
  const days = (data.days || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  if (!days.length) {
    list.innerHTML = `<li><span>Nenhum dia bloqueado nos próximos 3 meses.</span></li>`;
  } else {
    list.innerHTML = days.map((day) => {
      const isManual = day.source === 'manual';
      const reason = day.reason || (isManual ? 'Bloqueio manual' : 'Feriado nacional');
      const remove = isManual && day.id ? `<button class="remove" type="button" aria-label="Remover bloqueio da data" data-unblock="${day.id}" title="Remover bloqueio">✕</button>` : '';
      return `<li class="${isManual ? '' : 'holiday'}"><b>${escapeHtml(formatDateBR(day.date))}</b><span>${escapeHtml(reason)}</span><small>${isManual ? 'Bloqueio manual' : 'Feriado nacional'}</small>${remove}</li>`;
    }).join('');
  }
  nonWorkingDays = new Map(days.map((day) => [day.date, day]));
}

specialWindowButton?.addEventListener('click', openSpecialWindowPanel);
document.querySelector('#special-establishment')?.addEventListener('change', () => { specialSelections.clear(); renderSpecialSectors(); });
document.querySelector('#special-sector')?.addEventListener('change', () => { specialSelections.clear(); renderSpecialMachines(); });
document.querySelector('#special-search')?.addEventListener('input', renderSpecialMachines);
document.querySelector('#special-select-all')?.addEventListener('change', (event) => {
  document.querySelectorAll('#special-items-body tr[data-special-equipment]').forEach((row) => {
    const checkbox = row.querySelector('[data-special-selected]');
    checkbox.checked = event.target.checked;
    const equipmentId = Number(row.dataset.specialEquipment);
    if (checkbox.checked) specialSelections.set(equipmentId, { equipmentId, teamId: Number(row.querySelector('[data-special-team]').value), serviceType: row.querySelector('[data-special-service]').value });
    else specialSelections.delete(equipmentId);
  });
  updateSpecialSelectedCount();
});
document.querySelector('#special-items-body')?.addEventListener('change', (event) => {
  const row = event.target.closest('tr[data-special-equipment]');
  if (!row) return;
  const equipmentId = Number(row.dataset.specialEquipment);
  if (row.querySelector('[data-special-selected]').checked) specialSelections.set(equipmentId, { equipmentId, teamId: Number(row.querySelector('[data-special-team]').value), serviceType: row.querySelector('[data-special-service]').value });
  else specialSelections.delete(equipmentId);
  updateSpecialSelectedCount();
});
document.querySelector('#special-apply-bulk')?.addEventListener('click', () => {
  document.querySelectorAll('#special-items-body [data-special-selected]:checked').forEach((checkbox) => {
    const row = checkbox.closest('tr');
    row.querySelector('[data-special-service]').value = document.querySelector('#special-bulk-service').value;
    row.querySelector('[data-special-team]').value = document.querySelector('#special-bulk-team').value;
    const equipmentId = Number(row.dataset.specialEquipment);
    specialSelections.set(equipmentId, { equipmentId, teamId: Number(row.querySelector('[data-special-team]').value), serviceType: row.querySelector('[data-special-service]').value });
  });
});
document.querySelector('#special-window-form')?.addEventListener('submit', async (event) => {
  try { await saveSpecialWindow(event); } catch (error) { alert(error.message); }
});
dateSelect.addEventListener('change', () => { datePicker.value = ''; resetTeamModes(); loadAgenda(); });
datePicker.addEventListener('change', () => { resetTeamModes(); loadAgenda(); });
document.querySelector('#automatic-mode').addEventListener('click', () => setScheduleMode('automatic'));
document.querySelector('#manual-mode').addEventListener('click', () => setScheduleMode('manual'));
document.querySelector('#adjust-standards')?.addEventListener('click', () => {
  const panel = document.querySelector('#agenda-standards-panel');
  if (!panel) return;
  panel.hidden = !panel.hidden;
  if (!panel.hidden) renderAgendaStandards();
});
document.querySelector('#agenda-standards-list')?.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-save-standard]');
  if (!button) return;
  try { await saveAgendaStandard(button.dataset.saveStandard); } catch (error) { alert(error.message); }
});
document.querySelector('#generate-agenda').addEventListener('click', generateAgenda);
document.querySelector('#clear-day').addEventListener('click', clearAgendaDay);
document.querySelector('#clear-all-days').addEventListener('click', clearAgendaAllDays);
document.querySelector('#manage-blocked').addEventListener('click', async () => {
  const panel = document.querySelector('#non-working-panel');
  panel.hidden = !panel.hidden;
  if (!panel.hidden) await renderBlockedPanel();
});
document.querySelector('#block-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const date = document.querySelector('#block-date').value;
  const reason = document.querySelector('#block-reason').value.trim() || 'Bloqueio manual';
  if (!date) return;
  try {
    await request('/agenda/non-working', { method: 'POST', body: JSON.stringify({ date, reason }) });
    document.querySelector('#block-date').value = '';
    document.querySelector('#block-reason').value = '';
    await renderBlockedPanel();
    await loadAgenda();
  } catch (error) { alert(error.message); }
});
document.querySelector('#block-list').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-unblock]');
  if (!button) return;
  if (!confirm('Remover este bloqueio? A data voltará a ser considerada dia útil.')) return;
  try {
    await request(`/agenda/non-working/${button.dataset.unblock}`, { method: 'DELETE' });
    await renderBlockedPanel();
    await loadAgenda();
  } catch (error) { alert(error.message); }
});
document.querySelector('#teams-section').addEventListener('click', (event) => {
  const toggle = event.target.closest('[data-toggle-team]');
  const complete = event.target.closest('[data-complete]');
  const remove = event.target.closest('[data-remove]');
  if (toggle) {
    const teamId = toggle.dataset.toggleTeam;
    const details = document.querySelector(`[data-team-details="${teamId}"]`);
    if (details) {
      details.hidden = !details.hidden;
      toggle.setAttribute('aria-expanded', String(!details.hidden));
      if (!details.hidden) details.querySelector('[data-team-search]')?.focus();
    }
  }
  if (complete) completeOrder(complete.dataset.complete);
  if (remove) removeOrder(remove.dataset.remove);
});
document.querySelector('#teams-section').addEventListener('input', (event) => {
  const search = event.target.closest('[data-team-search]');
  if (!search) return;
  const query = search.value.trim().toLocaleLowerCase();
  const details = search.closest('[data-team-details]');
  details?.querySelectorAll('.route-order-list .order-item').forEach((item) => {
    item.hidden = query && !item.textContent.toLocaleLowerCase().includes(query);
  });
});
document.querySelector('#teams-section').addEventListener('change', (event) => {
  const task = event.target.closest('[data-manual-team]');
  if (!task) return;
  const stage = task.closest('tr')?.querySelector('[data-manual-stage]');
  if (stage) stage.hidden = task.value !== 'hygienization';
});
document.querySelector('#alert-banner').addEventListener('click', (event) => {
  const approve = event.target.closest('#approve-alert');
  const dismiss = event.target.closest('#dismiss-alert');
  if (approve) approveAlert(approve.dataset.alert);
  if (dismiss) dismissAlert(dismiss.dataset.alert);
});
document.querySelector('#classification-list').addEventListener('click', (event) => {
  const button = event.target.closest('.classify-save');
  if (button) {
    const select = document.querySelector(`.classify-select[data-id="${button.dataset.id}"]`);
    classifyEquipment(button.dataset.id, select?.value);
  }
});
