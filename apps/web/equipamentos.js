const apiUrl = 'http://localhost:3003';
const token = localStorage.getItem('pmocsys_token');
const user = JSON.parse(localStorage.getItem('pmocsys_user') || 'null');
const pageSize = 25;
let page = 1;
let equipment = [];
let units = [];
const list = document.querySelector('#equipment-list');
const search = document.querySelector('#equipment-search');
const modal = document.querySelector('#equipment-modal');
const form = document.querySelector('#equipment-form');
const modalTitle = document.querySelector('#equipment-modal-title');
const formMessage = document.querySelector('#equipment-form-message');
const saveButton = document.querySelector('#save-equipment');
search.value = '';

if (!token || !user) window.location.replace('./');
else {
  const name = user.full_name || 'Usu\u00e1rio';
  document.querySelector('#user-name').textContent = name;
  document.querySelector('#user-initial').textContent = name.trim().charAt(0).toUpperCase();
  loadEquipment();
}

async function request(path, options = {}) {
  const response = await fetch(`${apiUrl}${path}`, { ...options, headers: { authorization: `Bearer ${token}`, ...(options.body ? { 'content-type': 'application/json' } : {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'N\u00e3o foi poss\u00edvel concluir a opera\u00e7\u00e3o.');
  return data;
}

async function loadEquipment() {
  try {
    const [equipmentData, unitData] = await Promise.all([request('/equipment'), request('/units')]);
    equipment = equipmentData.equipment;
    units = unitData.units;
    render();
  } catch (error) {
    list.innerHTML = `<tr class="empty-row"><td colspan="8"><div class="empty-state"><strong>${escapeHtml(error.message)}</strong><span>Verifique se a API est\u00e1 em execu\u00e7\u00e3o.</span></div></td></tr>`;
  }
}

function filteredEquipment() {
  const term = search.value.trim().toLocaleLowerCase('pt-BR');
  return term ? equipment.filter((item) => Object.values(item).some((value) => String(value ?? '').toLocaleLowerCase('pt-BR').includes(term))) : equipment;
}

function render() {
  const filtered = filteredEquipment();
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  page = Math.min(page, totalPages);
  const rows = filtered.slice((page - 1) * pageSize, page * pageSize);
  document.querySelector('#equipment-total').textContent = `${filtered.length} equipamentos em ordem alfab\u00e9tica por FUEL`;
  document.querySelector('#pagination-summary').textContent = filtered.length ? `Mostrando ${(page - 1) * pageSize + 1} a ${Math.min(page * pageSize, filtered.length)} de ${filtered.length} equipamentos` : '0 equipamentos cadastrados';
  list.innerHTML = rows.length ? rows.map(renderRow).join('') : '<tr class="empty-row"><td colspan="8"><div class="empty-state"><strong>Nenhum equipamento encontrado</strong><span>Ajuste a busca para consultar a frota.</span></div></td></tr>';
  renderPagination(totalPages);
}

function renderPagination(totalPages) {
  const start = Math.max(1, Math.min(page - 1, totalPages - 2));
  const end = Math.min(totalPages, start + 2);
  document.querySelector('#page-buttons').innerHTML = Array.from({ length: end - start + 1 }, (_, index) => {
    const number = start + index;
    return `<button type="button" class="${number === page ? 'current' : ''}" data-page="${number}">${number}</button>`;
  }).join('');
  document.querySelector('#previous-page').disabled = page === 1;
  document.querySelector('#next-page').disabled = page === totalPages;
}

function renderRow(item) {
  return `<tr><td><strong>${escapeHtml(item.fuel || '')}</strong></td><td>${escapeHtml(item.qr_code || '')}</td><td><b>${escapeHtml(item.model || 'N\u00e3o informado')}</b><small>${escapeHtml(item.manufacturer || 'Marca n\u00e3o informada')}</small></td><td>${escapeHtml(item.serial_number || '')}</td><td>${escapeHtml(item.capacity_label || '')}</td><td>${escapeHtml(item.location || '')}</td><td><span class="badge ${criticalityClass(item.criticality)}">${escapeHtml(item.criticality || '')}</span></td><td><button class="row-action" type="button" data-action="view" data-id="${item.id}">Ver</button><button class="row-action" type="button" data-action="edit" data-id="${item.id}">Editar</button></td></tr>`;
}

function criticalityClass(value) {
  const level = String(value || '').toLocaleLowerCase('pt-BR');
  return level === 'alta' ? 'high' : level === 'media' || level === 'm\u00e9dia' ? 'medium' : 'low';
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]);
}

function fillUnits(selectedId) {
  const select = form.elements.unitId;
  select.innerHTML = units.map((unit) => `<option value="${unit.id}">${escapeHtml(unit.client_name)} - ${escapeHtml(unit.name)}</option>`).join('');
  if (selectedId) select.value = String(selectedId);
}

function setViewMode(viewMode) {
  [...form.querySelectorAll('input, select')].forEach((field) => { if (field.name !== 'id') { field.readOnly = viewMode; field.disabled = viewMode && field.tagName === 'SELECT'; } });
  saveButton.hidden = viewMode;
}

function openModal(mode, item = null) {
  form.reset();
  formMessage.textContent = '';
  fillUnits(item?.unit_id || units[0]?.id);
  form.elements.id.value = item?.id || '';
  form.elements.fuel.value = item?.fuel || '';
  form.elements.qrCode.value = item?.qr_code || '';
  form.elements.model.value = item?.model || '';
  form.elements.manufacturer.value = item?.manufacturer || '';
  form.elements.serialNumber.value = item?.serial_number || '';
  form.elements.capacityLabel.value = item?.capacity_label || '';
  form.elements.location.value = item?.location || '';
  form.elements.criticality.value = item?.criticality || '';
  const viewMode = mode === 'view';
  modalTitle.textContent = viewMode ? 'Dados do equipamento' : item ? 'Editar equipamento' : 'Novo equipamento';
  setViewMode(viewMode);
  modal.hidden = false;
}

function closeModal() { modal.hidden = true; }

search.addEventListener('input', () => { page = 1; render(); });

document.querySelector('#clear-search').addEventListener('click', () => { search.value = ''; page = 1; render(); });
document.querySelector('#previous-page').addEventListener('click', () => { page -= 1; render(); });
document.querySelector('#next-page').addEventListener('click', () => { page += 1; render(); });
document.querySelector('#page-buttons').addEventListener('click', (event) => { const target = event.target.closest('[data-page]'); if (target) { page = Number(target.dataset.page); render(); } });
document.querySelector('#new-equipment').addEventListener('click', () => { if (!units.length) return; openModal('new'); });
document.querySelector('#close-equipment-modal').addEventListener('click', closeModal);
document.querySelector('#cancel-equipment').addEventListener('click', closeModal);
modal.addEventListener('click', (event) => { if (event.target === modal) closeModal(); });
list.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const item = equipment.find((entry) => String(entry.id) === String(button.dataset.id));
  if (item) openModal(button.dataset.action, item);
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = form.elements.id.value;
  const payload = Object.fromEntries(new FormData(form).entries());
  try {
    saveButton.disabled = true;
    formMessage.textContent = '';
    await request(id ? `/equipment/${id}` : '/equipment', { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) });
    closeModal();
    await loadEquipment();
  } catch (error) {
    formMessage.textContent = error.message === 'duplicate_equipment_identifier' ? 'FUEL ou QR Code j\u00e1 est\u00e1 em uso.' : error.message;
  } finally { saveButton.disabled = false; }
});