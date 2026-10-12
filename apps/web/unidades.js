const apiUrl = window.PMOC_API_BASE_URL || 'http://localhost:3003';
const token = localStorage.getItem('pmocsys_token');
const user = JSON.parse(localStorage.getItem('pmocsys_user') || 'null');
const form = document.querySelector('#unit-form');
const table = document.querySelector('#units-table');
const message = document.querySelector('#unit-message');
const saveButton = document.querySelector('#save-unit');
const cancelButton = document.querySelector('#cancel-unit-edit');
let units = [];
let clients = [];

if (!token || !user) window.location.replace('./');
else {
  const name = user.full_name || 'Usuário';
  document.querySelector('#user-name').textContent = name;
  document.querySelector('#user-initial').textContent = name.trim().charAt(0).toUpperCase();
  load();
}

async function request(path, options = {}) {
  const response = await fetch(`${apiUrl}${path}`, { ...options, headers: { authorization: `Bearer ${token}`, ...(options.body ? { 'content-type': 'application/json' } : {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a operação.');
  return data;
}

async function load() {
  try {
    const [unitData, clientData, establishmentData] = await Promise.all([request('/units'), request('/clients'), request('/establishments')]);
    units = unitData.units;
    clients = clientData.clients.filter((item) => item.active);
    renderOptions(establishmentData.establishments);
    render();
  } catch (error) {
    table.innerHTML = `<tr><td colspan="5">${escapeHtml(error.message)}</td></tr>`;
    document.querySelector('#units-count').textContent = 'Não foi possível carregar as unidades';
  }
}

function renderOptions(establishments) {
  const codes = user.role === 'admin' ? ['HU', 'AEHU'] : establishments.map((item) => item.code === 'HE' ? 'AEHU' : item.code);
  const locations = [...new Set(codes.flatMap((code) => code === 'HU' ? ['HU', 'UCC'] : [code]))];
  form.elements.locationCode.innerHTML = locations.map((code) => `<option value="${code}">${code}</option>`).join('');
  form.elements.clientId.innerHTML = clients.map((client) => `<option value="${client.id}">${escapeHtml(client.name)}</option>`).join('');
}

function render() {
  document.querySelector('#units-count').textContent = `${units.length} unidades`;
  table.innerHTML = units.length ? units.map((unit) => `<tr><td><strong>${escapeHtml(unit.location_code || label(unit.establishment_code))}</strong></td><td>${escapeHtml(unit.name)}</td><td>${escapeHtml(unit.client_name)}</td><td>${escapeHtml(unit.city)} - ${escapeHtml(unit.state)}</td><td><button class="row-action" type="button" data-edit-unit="${unit.id}">Editar</button></td></tr>`).join('') : '<tr><td colspan="5">Nenhuma unidade cadastrada.</td></tr>';
}

function label(code) { return code === 'HE' ? 'AEHU' : code || 'HU'; }
function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]); }
function resetForm() { form.reset(); form.elements.id.value = ''; message.textContent = ''; document.querySelector('#unit-form-title').textContent = 'Cadastrar unidade'; saveButton.textContent = 'Cadastrar unidade'; cancelButton.hidden = true; }

table.addEventListener('click', (event) => {
  const button = event.target.closest('[data-edit-unit]');
  if (!button) return;
  const unit = units.find((item) => String(item.id) === button.dataset.editUnit);
  if (!unit) return;
  form.elements.id.value = unit.id;
  form.elements.locationCode.value = unit.location_code || label(unit.establishment_code);
  form.elements.name.value = unit.name;
  form.elements.clientId.value = unit.client_id;
  form.elements.addressLine.value = unit.address_line;
  form.elements.city.value = unit.city;
  form.elements.state.value = String(unit.state || '').trim();
  message.textContent = '';
  document.querySelector('#unit-form-title').textContent = 'Editar unidade';
  saveButton.textContent = 'Salvar alterações';
  cancelButton.hidden = false;
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
});

cancelButton.addEventListener('click', resetForm);
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = form.elements.id.value;
  const payload = Object.fromEntries(new FormData(form).entries());
  try {
    saveButton.disabled = true;
    message.textContent = '';
    await request(id ? `/units/${id}` : '/units', { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) });
    resetForm();
    await load();
  } catch (error) {
    message.textContent = error.message;
  } finally {
    saveButton.disabled = false;
  }
});
