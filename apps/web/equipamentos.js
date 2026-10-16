if (window.location.hash === '#ordens') window.location.replace('./ordens-servico-mockup.html');
const apiUrl = window.PMOC_API_BASE_URL || 'http://localhost:3003';
const token = localStorage.getItem('pmocsys_token');
const user = JSON.parse(localStorage.getItem('pmocsys_user') || 'null');
const pageSize = 25;
let page = 1;
let equipment = [];
let units = [];
let establishments = [];
const list = document.querySelector('#equipment-list');
const search = document.querySelector('#equipment-search');
const establishmentFilter = document.querySelector('#establishment-filter');
const sectorFilter = document.querySelector('#sector-filter');
const modal = document.querySelector('#equipment-modal');
const form = document.querySelector('#equipment-form');
const modalTitle = document.querySelector('#equipment-modal-title');
const formMessage = document.querySelector('#equipment-form-message');
const saveButton = document.querySelector('#save-equipment');
let modalSnapshot = '';

if (!token || !user) window.location.replace('./');
else {
  const name = user.full_name || 'Usuário';
  document.querySelector('#user-name').textContent = name;
  document.querySelector('#user-initial').textContent = name.trim().charAt(0).toUpperCase();
  const admin = user.role === 'admin';
  if (!admin) document.querySelector('#establishment-control').hidden = true;
  loadEquipment();
}

async function request(path, options = {}) {
  const response = await fetch(`${apiUrl}${path}`, { ...options, headers: { authorization: `Bearer ${token}`, ...(options.body ? { 'content-type': 'application/json' } : {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a operação.');
  return data;
}

async function loadEquipment() {
  try {
    const selectedEstablishment = establishmentFilter.value;
    const selectedSector = sectorFilter.value;
    const params = new URLSearchParams();
    if (selectedEstablishment) params.set('establishmentId', selectedEstablishment);
    if (selectedSector) params.set('sector', selectedSector);
    const [equipmentData, unitData, establishmentData] = await Promise.all([request(`/equipment?${params}`), request('/units'), request('/establishments')]);
    equipment = equipmentData.equipment;
    units = unitData.units;
    establishments = establishmentData.establishments;
    renderEstablishments();
    renderSectors(selectedSector);
    render();
  } catch (error) {
    list.innerHTML = `<tr class="empty-row"><td colspan="11"><div class="empty-state"><strong>${escapeHtml(error.message)}</strong><span>Verifique se a API está em execução.</span></div></td></tr>`;
  }
}

function renderEstablishments() {
  if (user.role !== 'admin') return;
  const selected = establishmentFilter.value;
  establishmentFilter.innerHTML = '<option value="">Todos</option>' + establishments.map((item) => `<option value="${item.id}">${escapeHtml(establishmentLabel(item.code))}</option>`).join('');
  establishmentFilter.value = selected;
}

function renderSectors(selected = '') {
  const sectors = [...new Set(equipment.map((item) => item.sector).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  sectorFilter.innerHTML = '<option value="">Todos os setores</option>' + sectors.map((sector) => `<option value="${escapeHtml(sector)}">${escapeHtml(sector)}</option>`).join('');
  sectorFilter.value = sectors.includes(selected) ? selected : '';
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
  document.querySelector('#equipment-total').textContent = `${filtered.length} equipamentos em ordem alfabética por FUEL`;
  document.querySelector('#pagination-summary').textContent = filtered.length ? `Mostrando ${(page - 1) * pageSize + 1} a ${Math.min(page * pageSize, filtered.length)} de ${filtered.length} equipamentos` : '0 equipamentos cadastrados';
  list.innerHTML = rows.length ? rows.map(renderRow).join('') : '<tr class="empty-row"><td colspan="11"><div class="empty-state"><strong>Nenhum equipamento encontrado</strong><span>Ajuste os filtros para consultar a frota.</span></div></td></tr>';
  renderPagination(totalPages);
}

function renderPagination(totalPages) {
  const start = Math.max(1, Math.min(page - 1, totalPages - 2));
  const end = Math.min(totalPages, start + 2);
  document.querySelector('#page-buttons').innerHTML = Array.from({ length: end - start + 1 }, (_, index) => { const number = start + index; return `<button type="button" class="${number === page ? 'current' : ''}" data-page="${number}">${number}</button>`; }).join('');
  document.querySelector('#previous-page').disabled = page === 1;
  document.querySelector('#next-page').disabled = page === totalPages;
}

function renderRow(item) {
  const establishment = item.unit_location_code || (item.establishment_code ? establishmentLabel(item.establishment_code) : 'N\u00e3o informado');
  return `<tr><td data-label="FUEL"><strong>${escapeHtml(item.fuel || '')}</strong></td><td data-label="QR Code">${escapeHtml(item.qr_code || '')}</td><td data-label="Equipamento">${escapeHtml(item.model || 'N\u00e3o informado')}</td><td data-label="Marca / modelo"><b>${escapeHtml(item.manufacturer || 'Marca n\u00e3o informada')}</b></td><td data-label="N\u00ba de s\u00e9rie">${escapeHtml(item.serial_number || '')}</td><td data-label="Capacidade">${escapeHtml(item.capacity_label || '')}</td><td data-label="Estabelecimento">${escapeHtml(establishment)}</td><td data-label="Local">${escapeHtml(item.location || 'Local n\u00e3o informado')}</td><td data-label="Setor">${escapeHtml(item.sector || 'Setor n\u00e3o informado')}</td><td data-label="Criticidade"><span class="badge ${criticalityClass(item.criticality)}">${escapeHtml(item.criticality || 'N\u00e3o informada')}</span></td><td data-label="A\u00e7\u00f5es"><button class="row-action" type="button" data-action="view" data-id="${item.id}">Ver</button><button class="row-action" type="button" data-action="edit" data-id="${item.id}">Editar</button></td></tr>`;
}

function escapeHtml(value) { return String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]); }
function establishmentLabel(code) { return String(code || '').toUpperCase() === 'HE' ? 'AEHU' : String(code || '').toUpperCase() === 'HU' ? 'HU' : code; }
function criticalityClass(value) { const level = String(value || '').toLocaleLowerCase('pt-BR'); return level === 'alta' ? 'high' : level === 'media' || level === 'média' ? 'medium' : 'low'; }
function fillUnits(selectedId) { const select = form.elements.unitId; select.innerHTML = units.map((unit) => `<option value="${unit.id}">${escapeHtml(unit.location_code || establishmentLabel(unit.establishment_code))} - ${escapeHtml(unit.name)}</option>`).join(''); if (selectedId) select.value = String(selectedId); }
function setViewMode(viewMode) { [...form.querySelectorAll('input, select')].forEach((field) => { if (field.name !== 'id') { field.readOnly = viewMode; field.disabled = viewMode && field.tagName === 'SELECT'; } }); saveButton.hidden = viewMode; }
function formState() { return JSON.stringify([...new FormData(form).entries()]); }
function openModal(mode, item = null) { form.reset(); formMessage.textContent = ''; fillUnits(item?.unit_id || units[0]?.id); form.elements.id.value = item?.id || ''; form.elements.fuel.value = item?.fuel || ''; form.elements.qrCode.value = item?.qr_code || ''; form.elements.model.value = item?.model || ''; form.elements.manufacturer.value = item?.manufacturer || ''; form.elements.serialNumber.value = item?.serial_number || ''; form.elements.capacityLabel.value = item?.capacity_label || ''; form.elements.location.value = item?.location || ''; form.elements.criticality.value = item?.criticality || 'BAIXA'; form.elements.sector.value = item?.sector || ''; const viewMode = mode === 'view'; modalTitle.textContent = viewMode ? 'Dados do equipamento' : item ? 'Editar equipamento' : 'Novo equipamento'; setViewMode(viewMode); modal.dataset.viewMode = String(viewMode); modalSnapshot = formState(); modal.hidden = false; }
function closeModal(force = false) { if (!force && modal.dataset.viewMode !== 'true' && formState() !== modalSnapshot && !window.confirm('Descartar as alterações deste equipamento?')) return; modal.hidden = true; }

search.addEventListener('input', () => { page = 1; render(); });
establishmentFilter.addEventListener('change', () => { page = 1; sectorFilter.value = ''; loadEquipment(); });
sectorFilter.addEventListener('change', () => { page = 1; loadEquipment(); });
document.querySelector('#clear-search').addEventListener('click', () => { search.value = ''; establishmentFilter.value = ''; sectorFilter.value = ''; page = 1; loadEquipment(); });
document.querySelector('#previous-page').addEventListener('click', () => { page -= 1; render(); });
document.querySelector('#next-page').addEventListener('click', () => { page += 1; render(); });
document.querySelector('#page-buttons').addEventListener('click', (event) => { const target = event.target.closest('[data-page]'); if (target) { page = Number(target.dataset.page); render(); } });
document.querySelector('#new-equipment').addEventListener('click', () => { if (!units.length) return; openModal('new'); });
document.querySelector('#close-equipment-modal').addEventListener('click', closeModal);
document.querySelector('#cancel-equipment').addEventListener('click', closeModal);
modal.addEventListener('click', (event) => { if (event.target === modal) event.preventDefault(); });
list.addEventListener('click', (event) => { const button = event.target.closest('[data-action]'); if (!button) return; const item = equipment.find((entry) => String(entry.id) === String(button.dataset.id)); if (item) openModal(button.dataset.action, item); });
form.addEventListener('submit', async (event) => { event.preventDefault(); const id = form.elements.id.value; const payload = Object.fromEntries(new FormData(form).entries()); try { saveButton.disabled = true; formMessage.textContent = ''; await request(id ? `/equipment/${id}` : '/equipment', { method: id ? 'PUT' : 'POST', body: JSON.stringify(payload) }); modalSnapshot = formState(); closeModal(true); await loadEquipment(); } catch (error) { formMessage.textContent = error.message === 'duplicate_equipment_identifier' ? 'FUEL ou QR Code já está em uso.' : error.message; } finally { saveButton.disabled = false; } });
