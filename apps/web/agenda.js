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
  if (user.role !== 'admin') document.querySelector('#classification-panel').hidden = true;
  loadAgenda();
}
const serviceLabels = { filter_cleaning: 'Limpeza de filtro', hygienization: 'Higienização' };
const serviceDurationMinutes = { filter_cleaning: 20, hygienization: 90 };

async function request(path, options = {}) {
  const response = await fetch(`${apiUrl}${path}`, { ...options, headers: { authorization: `Bearer ${token}`, ...(options.body ? { 'content-type': 'application/json' } : {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a operação.');
  return data;
}

function escapeHtml(value) { return String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]); }
function dateKey(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; }
function addDays(date, days) { const copy = new Date(date); copy.setDate(copy.getDate() + days); return copy; }
function nextWorkingDay(from) { let date = new Date(from); while (date.getDay() === 0 || date.getDay() === 6) date = addDays(date, 1); return date; }
function selectedDate() {
  if (datePicker.value) return datePicker.value;
  const base = new Date();
  return dateKey(nextWorkingDay(addDays(base, dateSelect.value === 'tomorrow' ? 1 : 0)));
}
function criticalityClass(value) { const level = String(value || '').toLocaleLowerCase('pt-BR'); return level === 'alta' ? 'high' : level === 'media' || level === 'média' ? 'medium' : 'low'; }

let allTeams = [];

async function loadAgenda() {
  const date = selectedDate();
  try {
    const [agenda, alerts, classification] = await Promise.all([
      request(`/agenda?date=${date}`),
      user.role === 'admin' ? request('/agenda/alerts').catch(() => ({ alerts: [] })) : Promise.resolve({ alerts: [] }),
      user.role === 'admin' ? request('/agenda/classification').catch(() => ({ equipment: [] })) : Promise.resolve({ equipment: [] }),
    ]);
    allTeams = agenda.teams || [];
    const orders = agenda.orders || [];
    document.querySelector('#summary-pending').textContent = orders.filter((order) => order.status !== 'completed').length;
    document.querySelector('#summary-done').textContent = orders.filter((order) => order.status === 'completed').length;
    document.querySelector('#summary-unassigned').textContent = orders.filter((order) => !order.teamId && order.status !== 'completed').length;
    renderTeams(orders);
    renderAlerts(alerts.alerts);
    renderClassification(classification.equipment);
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
    return `<article class="team-card"><div class="team-head"><div><h3>${escapeHtml(team.name)}</h3><small>${escapeHtml(team.establishmentCode)} · ${open.length} em aberto · ${pending.length} pendente(s)</small></div><div class="team-load"><progress value="${pct}" max="100"></progress><span>${pct}% da jornada hoje (${Math.round(loadMinutes / 6) / 10}h de ${Math.round((team.capacityMinutes || 480) / 60)}h)</span></div></div><ul class="order-list">${[...pending, ...today].length ? [...pending, ...today].map((order) => renderOrder(order)).join('') : '<li class="order-item"><div class="order-main"><b>Nenhum serviço</b><small>Agenda livre para esta equipe.</small></div></li>'}</ul></article>`;
  }).join('');
}

function renderOrder(order) {
  const label = `${serviceLabels[order.serviceType] || order.serviceType} · ${serviceDurationMinutes[order.serviceType] || ''} min`;
  const overdue = order.status !== 'completed' && order.scheduledFor < selectedDate();
  const conclude = order.status !== 'completed' ? `<button class="conclude" type="button" data-complete="${order.id}">Concluir</button>` : '';
  return `<li class="order-item ${order.status === 'completed' ? 'done' : ''}${overdue ? ' overdue' : ''}"><div class="order-main"><b>${escapeHtml(order.fuel || '—')} · ${escapeHtml(label)}</b><small>${escapeHtml(order.location || order.sector || '')}${overdue ? ' · <em>atrasado</em>' : ''}</small></div><span class="badge ${criticalityClass(order.criticality)}">${escapeHtml(order.criticality || '—')}</span>${conclude}</li>`;
}

function renderAlerts(alerts) {
  const banner = document.querySelector('#alert-banner');
  if (!alerts.length) { banner.hidden = true; return; }
  const alert = alerts[0];
  const payload = alert.payload || {};
  const surplus = (payload.surplus || []).length;
  const huTeams = allTeams.filter((team) => team.establishmentCode === 'HU');
  banner.hidden = false;
  banner.innerHTML = `<div><strong>Alerta: apoio ao HE/HU necessário</strong><span> A demanda do dia ${escapeHtml(payload.date || '')} (${Math.round((payload.demandMinutes || 0) / 60 * 10) / 10}h) passa do limite de ${payload.thresholdPct || 60}% da capacidade da Equipe 5 (${Math.round((payload.capacityMinutes || 0) / 60)}h). ${surplus ? `Foram sugeridos ${surplus} serviço(s) para transferência.` : ''}</span></div><div class="alert-actions"><select id="alert-team-select"><option value="">Selecionar equipe do HU</option>${huTeams.map((team) => `<option value="${team.id}">${escapeHtml(team.name)}</option>`).join('')}</select><button class="primary" type="button" id="approve-alert" data-alert="${alert.id}">Aprovar transferência</button><button class="secondary" type="button" id="dismiss-alert" data-alert="${alert.id}">Dispensar</button></div>`;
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

async function generateAgenda() {
  const button = document.querySelector('#generate-agenda');
  try {
    button.disabled = true;
    button.textContent = 'GERANDO...';
    const result = await request('/agenda/generate', { method: 'POST', body: JSON.stringify({ date: selectedDate() }) });
    if (result.alert) {
      document.querySelector('#alert-banner').hidden = false;
      document.querySelector('#alert-banner').innerHTML = `<div><strong>Agenda gerada com alerta de apoio ao HE/HU.</strong><span> ${result.alert.surplus.length} serviço(s) sugeridos para transferência à equipe do HU.</span></div>`;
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

dateSelect.addEventListener('change', () => { datePicker.value = ''; loadAgenda(); });
datePicker.addEventListener('change', loadAgenda);
document.querySelector('#generate-agenda').addEventListener('click', generateAgenda);
document.querySelector('#teams-section').addEventListener('click', (event) => { const button = event.target.closest('[data-complete]'); if (button) completeOrder(button.dataset.complete); });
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