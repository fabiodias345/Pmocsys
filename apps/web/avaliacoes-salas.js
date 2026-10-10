const API = window.PMOC_API_BASE_URL || 'http://localhost:3003';
const token = localStorage.getItem('pmocsys_token');
const esc = (value) => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const classificationLabels = { critical: 'Crítica', semicritical: 'Semicrítica', non_critical: 'Não crítica' };
const statusLabels = { planned: 'Programada', sent: 'Enviada', in_progress: 'Coleta em andamento', awaiting_lab: 'Aguardando laudos', completed: 'Concluída', cancelled: 'Cancelada', scheduled: 'Programada', completed_tasks: 'Concluída' };
const dateLabel = (value) => value ? new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString('pt-BR') : '-';

async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, { ...options, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, ...(options.headers || {}) } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a operação.');
  return data;
}
function message(text, error = false) {
  const target = document.querySelector('#message');
  target.textContent = text;
  target.className = `form-message ${error ? 'error' : 'success'}`;
}
function open(id) { document.querySelector(id).hidden = false; }
function closeAll() { document.querySelectorAll('.modal').forEach((item) => { item.hidden = true; }); }
function establishmentName(item) { return item.displayCode || (item.code === 'HE' ? 'AEHU' : item.code); }

let establishments = [];
let rooms = [];
let campaigns = [];
let laboratoryName = '';
let editingRoomId = null;

function renderRooms() {
  const selected = document.querySelector('#location-filter').value;
  const visible = rooms.filter((room) => !selected || String(room.establishment_id) === selected);
  document.querySelector('#rooms').innerHTML = visible.length ? visible.map((room) => `<tr>
    <td>${esc(room.establishment_code)}</td><td><strong>${esc(room.code)}</strong></td><td>${esc(room.name)}</td><td>${room.beds_count ?? '—'}</td>
    <td>${esc(classificationLabels[room.classification] || room.classification)}${room.active ? '' : ' · Inativo'}</td><td><div class="row-actions"><button class="link-button" data-edit-room="${room.id}">Editar</button><button class="link-button ${room.active ? 'danger' : ''}" data-toggle-room="${room.id}">${room.active ? 'Desativar' : 'Reativar'}</button></div></td></tr>`).join('') : '<tr><td colspan="6">Nenhum local cadastrado nesta unidade.</td></tr>';
}

function roomOptions(establishmentId) {
  const options = rooms.filter((room) => room.active && String(room.establishment_id) === String(establishmentId));
  document.querySelector('#campaign-rooms').innerHTML = options.map((room) => `<option value="${room.id}">${esc(room.code)} · ${esc(room.name)} · ${room.beds_count ?? 0} leitos</option>`).join('');
}

function reportRows(campaign) {
  return (campaign.reports || []).map((report) => `<li><span>${esc(report.roomName || 'Amostra')} · ${esc(report.sampleId || 'sem identificação')}</span>${report.status === 'report_received'
    ? `<a href="${API}/room-evaluations/lab-reports/${report.id}" target="_blank" rel="noopener" data-api-link="${report.id}">${esc(report.reportName || 'Abrir laudo PDF')}</a>`
    : '<span class="room-status awaiting_lab">Aguardando PDF</span>'}</li>`).join('');
}

function campaignCard(campaign, historical = false) {
  const roomsMarkup = (campaign.rooms || []).map((room) => `<li><span><strong>${esc(room.code)}</strong> · ${esc(room.name)}</span><span class="room-status ${esc(room.taskStatus)}">${esc(statusLabels[room.taskStatus] || room.taskStatus)}</span>${!historical && room.taskStatus !== 'completed' ? `<button class="link-button" data-reschedule="${room.taskId}">Reagendar</button>` : ''}</li>`).join('');
  const reportMarkup = reportRows(campaign);
  const status = statusLabels[campaign.status] || campaign.status;
  const progress = campaign.sample_count ? `${campaign.received_reports || 0}/${campaign.sample_count} laudos` : `${campaign.completed_tasks || 0}/${campaign.task_count || 0} coletas`;
  return `<article class="campaign-card"><header><div><p>${esc(campaign.establishment_code)} · início ${dateLabel(campaign.planned_for)}</p><h3>${esc(status)}</h3></div><strong class="campaign-progress">${progress}</strong></header>
    <div class="campaign-meta"><span>Técnico: ${esc(campaign.technician_name || '—')}</span><span>Laboratório: ${esc(campaign.laboratory_name || '—')}</span><span>Equipe 5</span></div>
    <details><summary>${historical ? 'Locais e laudos' : 'Locais e coletas'}</summary><ul class="campaign-rooms">${roomsMarkup || '<li>Sem locais vinculados.</li>'}</ul>${reportMarkup ? `<h4>Laudos por amostra</h4><ul class="campaign-reports">${reportMarkup}</ul>` : ''}</details></article>`;
}

function renderCampaigns() {
  const openCampaigns = campaigns.filter((item) => !['completed', 'cancelled'].includes(item.status));
  const history = campaigns.filter((item) => ['completed', 'cancelled'].includes(item.status));
  document.querySelector('#campaigns').innerHTML = openCampaigns.length ? openCampaigns.map((item) => campaignCard(item)).join('') : '<div class="empty-state">Nenhuma campanha em andamento.</div>';
  document.querySelector('#history').innerHTML = history.length ? history.map((item) => campaignCard(item, true)).join('') : '<div class="empty-state">O histórico de campanhas aparecerá aqui.</div>';
}

async function load() {
  const [roomData, establishmentData, campaignData, labData] = await Promise.all([
    api('/room-evaluations/rooms?includeInactive=true'),
    api('/room-evaluations/establishments'),
    api('/room-evaluations/campaigns'),
    api('/room-evaluations/laboratory'),
  ]);
  rooms = roomData.rooms;
  establishments = establishmentData.establishments;
  campaigns = campaignData.campaigns;
  laboratoryName = labData.name || '';
  const unitOptions = '<option value="">Todas as unidades</option>' + establishments.map((item) => `<option value="${item.id}">${esc(establishmentName(item))}</option>`).join('');
  document.querySelector('#location-filter').innerHTML = unitOptions;
  document.querySelector('#establishments').innerHTML = establishments.map((item) => `<option value="${item.id}">${esc(establishmentName(item))}</option>`).join('');
  document.querySelector('#campaign-establishment').innerHTML = establishments.map((item) => `<option value="${item.id}">${esc(establishmentName(item))}</option>`).join('');
  renderRooms();
  renderCampaigns();
  document.querySelector('#new-campaign').disabled = !laboratoryName || campaigns.some((item) => !['completed', 'cancelled'].includes(item.status));
  document.querySelector('#new-campaign').title = !laboratoryName ? 'Cadastre o laboratório em Documentos para criar uma campanha.' : 'Uma campanha pode ficar ativa por vez.';
}

document.querySelectorAll('[data-tab]').forEach((button) => button.addEventListener('click', () => {
  document.querySelectorAll('[data-tab]').forEach((item) => item.classList.toggle('active', item === button));
  for (const panel of ['locations', 'campaigns', 'history']) document.querySelector(`#${panel}-panel`).hidden = panel !== button.dataset.tab;
}));
document.querySelector('#location-filter').addEventListener('change', renderRooms);
document.querySelector('#campaign-establishment').addEventListener('change', (event) => roomOptions(event.target.value));
document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', closeAll));

document.querySelector('#new-room').addEventListener('click', () => {
  editingRoomId = null;
  document.querySelector('#room-modal-title').textContent = 'Cadastrar local';
  const form = document.querySelector('#room-form');
  form.reset();
  form.establishmentId.value = establishments[0]?.id || '';
  open('#room-modal');
});

document.querySelector('#rooms').addEventListener('click', async (event) => {
  const editButton = event.target.closest('[data-edit-room]');
  const toggleButton = event.target.closest('[data-toggle-room]');
  if (editButton) {
    const room = rooms.find((item) => Number(item.id) === Number(editButton.dataset.editRoom));
    if (!room) return;
    editingRoomId = room.id;
    document.querySelector('#room-modal-title').textContent = 'Editar local';
    const form = document.querySelector('#room-form');
    form.roomId.value = room.id;
    form.establishmentId.value = room.establishment_id;
    form.code.value = room.code;
    form.name.value = room.name;
    form.bedsCount.value = room.beds_count ?? '';
    form.classification.value = room.classification;
    form.frequencyJustification.value = room.frequency_justification || '';
    open('#room-modal');
  }
  if (toggleButton) {
    const room = rooms.find((item) => Number(item.id) === Number(toggleButton.dataset.toggleRoom));
    const action = room?.active ? 'Desativar' : 'Reativar';
    if (!room || !confirm(`${action} este local?`)) return;
    try { await api(`/room-evaluations/rooms/${room.id}`, { method: 'PATCH', body: JSON.stringify({ active: !room.active }) }); await load(); }
    catch (error) { message(error.message, true); }
  }
});

document.querySelector('#room-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  data.bedsCount = data.bedsCount === '' ? null : Number(data.bedsCount);
  try {
    await api(editingRoomId ? `/room-evaluations/rooms/${editingRoomId}` : '/room-evaluations/rooms', { method: editingRoomId ? 'PUT' : 'POST', body: JSON.stringify(data) });
    closeAll(); await load(); message(editingRoomId ? 'Local atualizado.' : 'Local cadastrado.');
  } catch (error) { message(error.message, true); }
});

document.querySelector('#new-campaign').addEventListener('click', () => {
  if (!laboratoryName) { message('Cadastre o laboratório em Documentos antes de criar uma campanha.', true); return; }
  const form = document.querySelector('#campaign-form');
  form.reset();
  document.querySelector('#campaign-laboratory').value = laboratoryName;
  const now = new Date();
  form.plannedFor.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const unitId = establishments[0]?.id || '';
  document.querySelector('#campaign-establishment').value = unitId;
  roomOptions(unitId);
  open('#campaign-modal');
});

document.querySelector('#campaign-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  data.roomIds = [...form.roomIds.selectedOptions].map((option) => Number(option.value));
  data.establishmentId = Number(form.establishmentId.value);
  try {
    const result = await api('/room-evaluations/campaigns', { method: 'POST', body: JSON.stringify(data) });
    closeAll();
    document.querySelector('#credentials').innerHTML = `<p><strong>Técnico:</strong> ${esc(result.technician.name)}</p><p><strong>Login do APK:</strong> <code>${esc(result.technician.login)}</code></p><p><strong>Senha:</strong> <code>${esc(result.technician.password)}</code></p><p><strong>Laboratório:</strong> ${esc(result.laboratoryName)}</p>`;
    open('#credentials-modal');
    await load();
  } catch (error) { message(error.message === 'active_campaign_exists' ? 'Já existe uma campanha ativa.' : error.message === 'campaign_single_establishment_only' ? 'Selecione locais de uma única unidade.' : error.message === 'laboratory_not_configured' ? 'Cadastre o laboratório em Documentos antes de criar uma campanha.' : error.message, true); }
});

document.querySelector('#campaigns').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-reschedule]');
  if (!button) return;
  const scheduledFor = prompt('Nova data de coleta (AAAA-MM-DD):');
  if (!scheduledFor) return;
  const reason = prompt('Motivo do reagendamento:');
  if (!reason) return;
  try { await api(`/room-evaluations/tasks/${button.dataset.reschedule}/reschedule`, { method: 'POST', body: JSON.stringify({ scheduledFor, reason }) }); await load(); message('Coleta reagendada.'); }
  catch (error) { message(error.message, true); }
});

document.querySelectorAll('.campaign-list').forEach((list) => list.addEventListener('click', async (event) => {
  const link = event.target.closest('[data-api-link]');
  if (!link) return;
  event.preventDefault();
  try {
    const response = await fetch(`${API}/room-evaluations/lab-reports/${link.dataset.apiLink}`, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error('Não foi possível abrir o laudo.');
    const file = await response.blob();
    const objectUrl = URL.createObjectURL(file);
    const download = document.createElement('a');
    download.href = objectUrl;
    download.target = '_blank';
    download.rel = 'noopener';
    download.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  } catch (error) { message(error.message, true); }
}));

if (!token) message('Faça login para acessar a qualidade do ar.', true);
else load().catch((error) => message(error.message, true));
