const apiUrl = 'http://localhost:3003';
const token = localStorage.getItem('pmocsys_token');
const user = JSON.parse(localStorage.getItem('pmocsys_user') || 'null');

const dateSelect = document.querySelector('#agenda-date');
const datePicker = document.querySelector('#agenda-date-picker');

if (!token || !user) window.location.replace('./');
else {
  const name = user.full_name || 'Usuário';
  document.querySelector('#user-name').textContent = name;
  document.querySelector('#user-initial').textContent = name.trim().charAt(0).toUpperCase();
  if (user.role === 'admin') {
    document.querySelector('#clear-day').hidden = false;
    document.querySelector('#clear-all').hidden = false;
    document.querySelector('#manage-blocked').hidden = false;
  } else {
    document.querySelector('#classification-panel').hidden = true;
  }
  (async () => { await loadNonWorkingDays(); loadAgenda(); })();
}
const serviceLabels = { filter_cleaning: 'Limpeza de filtro', hygienization: 'Higienização' };
const serviceDurationMinutes = { filter_cleaning: 9.6, hygienization: 90 };
const roleLabels = { general: 'Limpeza + higienização', filter: 'Só limpeza de filtro', hygienization: 'Só higienização', corrective: 'Corretiva (higienização se livre)' };

async function request(path, options = {}) {
  const response = await fetch(`${apiUrl}${path}`, { ...options, headers: { authorization: `Bearer ${token}`, ...(options.body ? { 'content-type': 'application/json' } : {}) } });
  const data = await response.json().catch(() => ({}));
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

async function loadAgenda() {
  const date = selectedDate();
  try {
    const [agenda, alerts, classification, weather] = await Promise.all([
      request(`/agenda?date=${date}`),
      user.role === 'admin' ? request('/agenda/alerts').catch(() => ({ alerts: [] })) : Promise.resolve({ alerts: [] }),
      user.role === 'admin' ? request('/agenda/classification').catch(() => ({ equipment: [] })) : Promise.resolve({ equipment: [] }),
      request(`/agenda/weather?date=${date}`).catch(() => ({ weather: null })),
    ]);
    allTeams = agenda.teams || [];
    const orders = agenda.orders || [];
    renderWeather(weather.weather || null);
    const blocked = agenda.blocked || blockedDayFor(date);
    document.querySelector('#summary-pending').textContent = orders.filter((order) => order.status !== 'completed').length;
    document.querySelector('#summary-done').textContent = orders.filter((order) => order.status === 'completed').length;
    document.querySelector('#summary-unassigned').textContent = orders.filter((order) => !order.teamId && order.status !== 'completed').length;
    if (blocked) {
      const reason = blocked.reason || (blocked.source === 'holiday' ? 'Feriado nacional' : 'Bloqueio manual');
      const label = blocked.source === 'manual' && blocked.id ? ' (bloqueio manual — pode remover em "Dias não úteis")' : '';
      document.querySelector('#teams-section').innerHTML = `<div class="agenda-note"><strong>${escapeHtml(date)} é dia não útil.</strong><span> ${escapeHtml(reason)}${label}. Nenhuma agenda é gerada para esta data — o sistema pula automaticamente para o próximo dia útil.</span></div>`;
      const modes = document.querySelector('#team-modes');
      if (modes) modes.hidden = true;
    } else {
      renderTeams(orders);
      renderAlerts(alerts.alerts);
      renderClassification(classification.equipment);
      if (user.role === 'admin') renderTeamModes(allTeams);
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
  section.innerHTML = allTeams.map((team) => {
    const teamOrders = orders.filter((order) => String(order.teamId) === String(team.id));
    const open = teamOrders.filter((order) => order.status !== 'completed');
    const pending = open.filter((order) => order.scheduledFor < selectedDate());
    const today = open.filter((order) => order.scheduledFor === selectedDate());
    const loadMinutes = today.reduce((sum, order) => sum + (serviceDurationMinutes[order.serviceType] || 20), 0);
    const pct = Math.min(100, Math.round((loadMinutes / (team.capacityMinutes || 480)) * 100));
    return `<article class="team-card"><div class="team-head"><div><h3>${escapeHtml(team.name)}</h3><small>${escapeHtml(team.establishmentCode)} · ${escapeHtml(roleLabels[team.role] || team.role || 'Limpeza + higienização')} · ${open.length} em aberto · ${pending.length} pendente(s)</small></div><div class="team-load"><progress value="${pct}" max="100"></progress><span>${pct}% da jornada hoje (${Math.round(loadMinutes / 6) / 10}h de ${Math.round((team.capacityMinutes || 480) / 60)}h)</span></div></div><ul class="order-list">${[...pending, ...today].length ? [...pending, ...today].map((order) => renderOrder(order)).join('') : '<li class="order-item"><div class="order-main"><b>Nenhum serviço</b><small>Agenda livre para esta equipe.</small></div></li>'}</ul></article>`;
  }).join('');
}

function renderOrder(order) {
  const label = `${serviceLabels[order.serviceType] || order.serviceType} · ${serviceDurationMinutes[order.serviceType] || ''} min`;
  const overdue = order.status !== 'completed' && order.scheduledFor < selectedDate();
  const removeButton = user.role === 'admin' ? `<button class="remove" type="button" data-remove="${order.id}" title="Remover deste dia">✕</button>` : '';
  const actions = order.status !== 'completed' ? `<button class="conclude" type="button" data-complete="${order.id}">Concluir</button>${removeButton}` : '';
  return `<li class="order-item ${order.status === 'completed' ? 'done' : ''}${overdue ? ' overdue' : ''}"><div class="order-main"><b>${escapeHtml(order.fuel || '—')} · ${escapeHtml(label)}</b><small>${escapeHtml(order.location || order.sector || '')}${overdue ? ' · <em>atrasado</em>' : ''}</small></div><span class="badge ${criticalityClass(order.criticality)}">${escapeHtml(order.criticality || '—')}</span>${actions}</li>`;
}

function renderAlerts(alerts) {
  const banner = document.querySelector('#alert-banner');
  if (!alerts.length) { banner.hidden = true; return; }
  const alert = alerts[0];
  const payload = alert.payload || {};
  const surplus = (payload.surplus || []).length;
  const huTeams = allTeams.filter((team) => team.establishmentCode === 'HU');
  banner.hidden = false;
  banner.innerHTML = `<div><strong>Alerta: apoio ao AEHU necessário</strong><span> A demanda do dia ${escapeHtml(payload.date || '')} (${Math.round((payload.demandMinutes || 0) / 60 * 10) / 10}h) passa do limite de ${payload.thresholdPct || 60}% da capacidade da Equipe 5 (${Math.round((payload.capacityMinutes || 0) / 60)}h). ${surplus ? `Foram sugeridos ${surplus} serviço(s) para transferência.` : ''}</span></div><div class="alert-actions"><select id="alert-team-select"><option value="">Selecionar equipe do HU</option>${huTeams.map((team) => `<option value="${team.id}">${escapeHtml(team.name)}</option>`).join('')}</select><button class="primary" type="button" id="approve-alert" data-alert="${alert.id}">Aprovar transferência</button><button class="secondary" type="button" id="dismiss-alert" data-alert="${alert.id}">Dispensar</button></div>`;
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

async function generateAgenda() {
  const button = document.querySelector('#generate-agenda');
  const blocked = blockedDayFor(selectedDate());
  if (blocked) {
    alert(`${selectedDate()} é dia não útil (${blocked.reason || (blocked.source === 'holiday' ? 'Feriado nacional' : 'Bloqueio manual')}). Nenhuma agenda é gerada para esta data.`);
    return;
  }
  try {
    button.disabled = true;
    button.textContent = 'GERANDO...';
    const modes = {};
    const modesContainer = document.querySelector('#team-modes');
    if (modesContainer && !modesContainer.hidden) {
      modesContainer.querySelectorAll('select').forEach((select) => { modes[select.dataset.team] = select.value; });
    }
    const result = await request('/agenda/generate', { method: 'POST', body: JSON.stringify({ date: selectedDate(), modes }) });
    if (result.alert) {
      document.querySelector('#alert-banner').hidden = false;
      document.querySelector('#alert-banner').innerHTML = `<div><strong>Agenda gerada com alerta de apoio ao AEHU.</strong><span> ${result.alert.surplus.length} serviço(s) sugeridos para transferência à equipe do HU.</span></div>`;
    }
    await loadAgenda();
  } catch (error) {
    document.querySelector('#teams-section').innerHTML = `<div class="agenda-note"><strong>${escapeHtml(error.message)}</strong></div>`;
  } finally {
    button.disabled = false;
    button.textContent = 'Gerar agenda';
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

async function clearAgendaAll() {
  if (!confirm('Limpar a agenda INTEIRA (todos os serviços abertos de todas as equipes e datas)? Esta ação não pode ser desfeita.')) return;
  try {
    const result = await request('/agenda', { method: 'DELETE' });
    alert(`${result.removed} serviço(s) removido(s) da agenda.`);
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
  const rainParts = [];
  if (weather.rain) {
    if (weather.precipitationMm != null) rainParts.push(`${weather.precipitationMm} mm previstos`);
    if (weather.precipitationProbability != null) rainParts.push(`${weather.precipitationProbability}% de chuva`);
  } else if (weather.precipitationProbability != null && weather.precipitationProbability > 0) {
    rainParts.push(`${weather.precipitationProbability}% de chuva`);
  }
  const temps = [weather.tempMin, weather.tempMax].filter((value) => value != null).join('° a ') + (weather.tempMax != null || weather.tempMin != null ? '°' : '');
  const rainLine = rainParts.length ? `<small class="rain">${escapeHtml(rainParts.join(' · '))}</small>` : '';
  icon.textContent = weather.icon || '—';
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
      const remove = isManual && day.id ? `<button class="remove" type="button" data-unblock="${day.id}" title="Remover bloqueio">✕</button>` : '';
      return `<li class="${isManual ? '' : 'holiday'}"><b>${escapeHtml(formatDateBR(day.date))}</b><span>${escapeHtml(reason)}</span><small>${isManual ? 'Bloqueio manual' : 'Feriado nacional'}</small>${remove}</li>`;
    }).join('');
  }
  nonWorkingDays = new Map(days.map((day) => [day.date, day]));
}

dateSelect.addEventListener('change', () => { datePicker.value = ''; resetTeamModes(); loadAgenda(); });
datePicker.addEventListener('change', () => { resetTeamModes(); loadAgenda(); });
document.querySelector('#generate-agenda').addEventListener('click', generateAgenda);
document.querySelector('#clear-day').addEventListener('click', clearAgendaDay);
document.querySelector('#clear-all').addEventListener('click', clearAgendaAll);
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
  const complete = event.target.closest('[data-complete]');
  const remove = event.target.closest('[data-remove]');
  if (complete) completeOrder(complete.dataset.complete);
  if (remove) removeOrder(remove.dataset.remove);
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