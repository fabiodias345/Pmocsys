const API = window.PMOC_API_BASE_URL || 'http://localhost:3003';
const token = localStorage.getItem('pmocsys_token');
const labels = { pressure: 'Pressão', air_quality: 'Qualidade do ar' };
const classificationLabels = { critical: 'Crítica', semicritical: 'Semicrítica', non_critical: 'Não crítica' };
const esc = (value) => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, ...(options.headers || {}) },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a operação.');
  return data;
}

function showMessage(text, error = false) {
  const element = document.querySelector('#message');
  element.textContent = text;
  element.className = `form-message ${error ? 'error' : 'success'}`;
}

let rooms = [];

function frequency(room, type) {
  const value = room[type === 'pressure' ? 'pressure_frequency' : 'air_quality_frequency'];
  if (value) return value;
  if (room.classification === 'non_critical') return 'Não aplicável';
  if (type === 'pressure') return room.classification === 'critical' ? 'Semanal' : 'Mensal';
  return room.classification === 'critical' ? 'Quadrimestral' : 'Semestral';
}

function programs(room) {
  return [room.pressure_enabled && 'Pressão', room.air_quality_enabled && 'QAI'].filter(Boolean).join(' · ');
}

function renderRooms() {
  const target = document.querySelector('#rooms');
  target.innerHTML = rooms.length
    ? rooms.map((room) => `<tr><td><strong>${esc(room.code)}</strong></td><td>${esc(room.sector || '-')}</td><td>${esc(classificationLabels[room.classification] || room.classification)}</td><td>${programs(room)}</td><td>${room.pressure_enabled ? `P: ${frequency(room, 'pressure')}` : ''}${room.air_quality_enabled ? ` QAI: ${frequency(room, 'air_quality')}` : ''}</td></tr>`).join('')
    : '<tr><td colspan="5">Nenhum setor cadastrado.</td></tr>';
}

function roomOption(room) {
  return `${esc(room.code)} (${programs(room)})`;
}

async function loadRooms() {
  rooms = (await api('/room-evaluations/rooms')).rooms;
  renderRooms();
  const select = document.querySelector('#campaign-rooms');
  const sectorSelect = document.querySelector('#campaign-sector');
  const groups = [...new Set(rooms.map((room) => room.sector || 'Sem setor'))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  sectorSelect.innerHTML = '<option value="">Todos os setores</option>' + groups.map((sector) => `<option value="${esc(sector)}">${esc(sector)}</option>`).join('');
  select.innerHTML = groups.map((sector) => {
    const options = rooms
      .filter((room) => (room.sector || 'Sem setor') === sector)
      .map((room) => `<option value="${room.id}" data-sector="${esc(sector)}">${roomOption(room)}</option>`)
      .join('');
    return `<optgroup label="${esc(sector)}">${options}</optgroup>`;
  }).join('');
}

function setupCampaignRoomPicker() {
  const select = document.querySelector('#campaign-rooms');
  const label = select.closest('label');
  const controls = document.createElement('div');
  controls.className = 'room-picker-controls';
  controls.innerHTML = '<select id="campaign-sector"><option value="">Todos os setores</option></select><button class="secondary" id="select-sector-rooms" type="button">Selecionar setores</button>';
  label.insertBefore(controls, select);
  document.querySelector('#select-sector-rooms').onclick = () => {
    const sector = document.querySelector('#campaign-sector').value;
    [...select.options].forEach((option) => { option.selected = !sector || option.dataset.sector === sector; });
  };
}

function setupCampaignTeamPicker() {
  const input = document.querySelector('#campaign-form input[name="teamId"]');
  const select = document.createElement('select');
  select.name = 'teamId';
  select.id = 'campaign-team';
  select.required = true;
  select.innerHTML = '<option value="">Selecione a equipe/laboratório</option>';
  input.replaceWith(select);
}

async function loadTeams() {
  const data = await api('/teams');
  const type = document.querySelector('#campaign-form [name="evaluationType"]').value;
  const roles = type === 'pressure' ? ['room_pressure', 'room_evaluations'] : ['room_air_quality', 'room_evaluations'];
  const teams = data.teams.filter((team) => roles.includes(team.role));
  const select = document.querySelector('#campaign-team');
  select.innerHTML = '<option value="">Selecione o laboratório responsável</option>' + teams.map((team) => `<option value="${team.id}">${esc(team.name)} — ${esc(establishmentLabel(team.establishmentCode))}</option>`).join('');
}

async function loadEstablishments() {
  let data;
  try {
    data = await api('/room-evaluations/establishments');
  } catch (error) {
    data = await api('/establishments');
  }
  const establishments = data.establishments
    .map((item) => ({ ...item, displayCode: establishmentLabel(item.code) }))
    .sort((a, b) => a.displayCode.localeCompare(b.displayCode, 'pt-BR'));
  document.querySelector('#establishments').innerHTML = establishments.map((item) => `<option value="${item.id}">${esc(item.displayCode)}</option>`).join('');
  if (!establishments.length) throw new Error('Nenhum estabelecimento ativo encontrado.');
}

function establishmentLabel(code) { return String(code || '').toUpperCase() === 'HE' ? 'AEHU' : String(code || '').toUpperCase() === 'HU' ? 'HU' : code; }

function renderTasks(tasks) {
  document.querySelector('#tasks').innerHTML = tasks.length
    ? tasks.map((task) => `<tr><td>${esc(new Date(`${task.scheduled_for}T00:00:00`).toLocaleDateString('pt-BR'))}</td><td>${esc(labels[task.evaluation_type])}</td><td><strong>${esc(task.room_code)}</strong></td><td>${esc(task.sector || '-')}</td><td>${esc(task.team_name || 'Sem equipe')}</td><td><span class="room-status ${esc(task.status)}">${esc(task.status)}</span></td><td>${task.status === 'scheduled' ? `<button class="secondary" data-start="${task.id}" type="button">Iniciar</button>` : ''}</td></tr>`).join('')
    : '<tr><td colspan="7">Nenhuma avaliação encontrada.</td></tr>';
}

async function loadTasks() {
  const query = new URLSearchParams();
  if (document.querySelector('#type-filter').value) query.set('type', document.querySelector('#type-filter').value);
  if (document.querySelector('#status-filter').value) query.set('status', document.querySelector('#status-filter').value);
  renderTasks((await api(`/room-evaluations/tasks?${query}`)).tasks);
}

function openModal(id) { document.querySelector(id).hidden = false; }
function closeModals() { document.querySelectorAll('.modal').forEach((modal) => { modal.hidden = true; }); }

setupCampaignRoomPicker();
setupCampaignTeamPicker();

document.querySelectorAll('[data-tab]').forEach((button) => button.addEventListener('click', async () => {
  document.querySelectorAll('[data-tab]').forEach((item) => item.classList.toggle('active', item === button));
  document.querySelector('#rooms-panel').hidden = button.dataset.tab !== 'rooms';
  document.querySelector('#tasks-panel').hidden = button.dataset.tab === 'rooms';
  if (button.dataset.tab !== 'rooms') {
    document.querySelector('#type-filter').value = button.dataset.tab === 'history' ? '' : button.dataset.tab;
    document.querySelector('#status-filter').value = button.dataset.tab === 'history' ? 'completed' : '';
    await loadTasks();
  }
}));

document.querySelector('#new-room').onclick = () => openModal('#room-modal');
document.querySelector('#new-campaign').onclick = async () => {
  try {
    await loadTeams();
    openModal('#campaign-modal');
  } catch (error) {
    showMessage(error.message, true);
  }
};
document.querySelectorAll('[data-close]').forEach((button) => { button.onclick = closeModals; });
document.querySelector('#type-filter').onchange = loadTasks;
document.querySelector('#status-filter').onchange = loadTasks;
document.querySelector('#campaign-form [name="evaluationType"]').onchange = loadTeams;

document.querySelector('#room-form').onsubmit = async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  data.pressureEnabled = form.pressureEnabled.checked;
  data.airQualityEnabled = form.airQualityEnabled.checked;
  try {
    await api('/room-evaluations/rooms', { method: 'POST', body: JSON.stringify(data) });
    closeModals();
    form.reset();
    await loadRooms();
    showMessage('Setor cadastrado.');
  } catch (error) {
    showMessage(error.message, true);
  }
};

document.querySelector('#campaign-form').onsubmit = async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  data.roomIds = [...form.roomIds.selectedOptions].map((option) => Number(option.value));
  try {
    const result = await api('/room-evaluations/campaigns', { method: 'POST', body: JSON.stringify(data) });
    closeModals();
    form.reset();
    await loadTasks();
    showMessage(`Campanha criada com ${result.taskCount} setor(es).`);
  } catch (error) {
    showMessage(error.message, true);
  }
};

document.querySelector('#tasks').onclick = async (event) => {
  const button = event.target.closest('[data-start]');
  if (!button) return;
  try {
    await api(`/room-evaluations/tasks/${button.dataset.start}/start`, { method: 'POST', body: '{}' });
    await loadTasks();
  } catch (error) {
    showMessage(error.message, true);
  }
};

if (!token) {
  showMessage('Faça login para acessar as avaliações de salas.', true);
} else {
  Promise.all([loadRooms(), loadEstablishments()]).catch((error) => showMessage(error.message, true));
}