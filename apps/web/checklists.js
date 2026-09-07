// Aba Checklists: CRUD do dicionário de campos que o APK usa offline.
const SERVICE_LABELS = { filter_cleaning: 'Limpeza de filtro', hygienization: 'Higienização / preventiva', corrective: 'Corretiva', duct: 'Duto', exhaust: 'Exaustão', pressure: 'Pressão', air_quality: 'Qualidade do ar', movement: 'Movimentação' };
const FIELD_TYPE_LABELS = { yes_no: 'Sim/Não', text: 'Texto', number: 'Número', photo: 'Foto', signature: 'Assinatura' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

const token = localStorage.getItem('token');
if (!token) location.href = './index.html';

async function api(path, method = 'GET', body = null) {
  const response = await fetch(`${window.API_BASE || 'http://localhost:3003'}${path}`, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) { location.href = './index.html'; return {}; }
  return { status: response.status, ...data };
}

let checklists = [];

function fieldRowHtml(field = {}, index) {
  return `<div class="field-row" data-index="${index}">
    <span class="order">${index + 1}</span>
    <input class="f-label" placeholder="Pergunta ou instrução" value="${esc(field.label || '')}">
    <select class="f-type">${Object.entries(FIELD_TYPE_LABELS).map(([value, label]) => `<option value="${value}" ${field.field_type === value ? 'selected' : ''}>${label}</option>`).join('')}</select>
    <input class="f-min" type="number" step="any" placeholder="mín" value="${field.min_value ?? ''}" title="Valor mínimo">
    <input class="f-max" type="number" step="any" placeholder="máx" value="${field.max_value ?? ''}" title="Valor máximo">
    <input class="f-unit" placeholder="un" value="${esc(field.unit || '')}" title="Unidade (A, bar, °C...)">
    <input class="f-help" placeholder="Texto de ajuda (lido offline)" value="${esc(field.help_text || '')}">
    <button class="remove" type="button" title="Remover campo">&times;</button>
  </div>`;
}

function renderList() {
  const container = document.querySelector('#checklist-list');
  if (!checklists.length) { container.innerHTML = '<p>Nenhum checklist cadastrado ainda.</p>'; return; }
  container.innerHTML = checklists.map((checklist) => `
    <article class="checklist-card ${checklist.active ? '' : 'inactive'}">
      <h2>${esc(SERVICE_LABELS[checklist.service_type] || checklist.service_type)}</h2>
      <span class="meta">Equipamento: ${esc(checklist.equipment_type)} · v${checklist.version} · ${checklist.fields?.length || 0} campos ${checklist.active ? '' : '· inativo'}</span>
      <ul>${(checklist.fields || []).slice(0, 6).map((field) => `<li>${esc(field.label)}${Number(field.required) ? ' <span class="req">*</span>' : ''}</li>`).join('')}${(checklist.fields?.length || 0) > 6 ? `<li>... e mais ${checklist.fields.length - 6}</li>` : ''}</ul>
      <div class="card-actions">
        <button class="edit" data-edit="${checklist.id}">Editar</button>
        ${checklist.active ? `<button class="deactivate" data-deactivate="${checklist.id}">Inativar</button>` : ''}
      </div>
    </article>`).join('');
}

function readFieldsFromForm() {
  return [...document.querySelectorAll('#field-list .field-row')].map((row) => ({
    label: row.querySelector('.f-label').value.trim(),
    fieldType: row.querySelector('.f-type').value,
    required: true,
    minValue: row.querySelector('.f-min').value === '' ? null : Number(row.querySelector('.f-min').value),
    maxValue: row.querySelector('.f-max').value === '' ? null : Number(row.querySelector('.f-max').value),
    unit: row.querySelector('.f-unit').value.trim() || null,
    helpText: row.querySelector('.f-help').value.trim() || null,
  }));
}

function openModal(checklist = null) {
  const form = document.querySelector('#checklist-form');
  form.reset();
  document.querySelector('#checklist-message').textContent = '';
  form.dataset.id = checklist?.id || '';
  document.querySelector('#checklist-title').textContent = checklist ? `Editar: ${SERVICE_LABELS[checklist.service_type] || checklist.service_type}` : 'Novo checklist';
  form.querySelector('[name=serviceType]').value = checklist?.service_type || 'filter_cleaning';
  form.querySelector('[name=equipmentType]').value = checklist?.equipment_type || '*';
  form.querySelector('[name=serviceType]').disabled = Boolean(checklist);
  form.querySelector('[name=equipmentType]').disabled = Boolean(checklist);
  document.querySelector('#field-list').innerHTML = (checklist?.fields?.length ? checklist.fields : [{ label: '', field_type: 'yes_no' }]).map((field, index) => fieldRowHtml({ label: field.label, field_type: field.field_type, min_value: field.min_value, max_value: field.max_value, unit: field.unit, help_text: field.help_text }, index)).join('');
  document.querySelector('#checklist-modal').hidden = false;
}

document.addEventListener('DOMContentLoaded', async () => {
  const loaded = await api('/checklists');
  checklists = loaded.checklists || [];
  renderList();

  document.querySelector('#new-checklist').addEventListener('click', () => openModal());

  document.querySelector('#add-field').addEventListener('click', () => {
    const list = document.querySelector('#field-list');
    list.insertAdjacentHTML('beforeend', fieldRowHtml({}, list.children.length));
  });

  document.querySelector('#field-list').addEventListener('click', (event) => {
    if (event.target.matches('.remove')) event.target.closest('.field-row').remove();
  });

  document.querySelector('#checklist-list').addEventListener('click', async (event) => {
    const editId = event.target.dataset.edit;
    const deactivateId = event.target.dataset.deactivate;
    if (editId) openModal(checklists.find((entry) => String(entry.id) === String(editId)));
    if (deactivateId) {
      await api(`/checklists/${deactivateId}`, 'DELETE');
      const refreshed = await api('/checklists');
      checklists = refreshed.checklists || [];
      renderList();
    }
  });

  document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => { document.querySelector('#checklist-modal').hidden = true; }));

  document.querySelector('#checklist-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const fields = readFieldsFromForm().filter((field) => field.label);
    if (!fields.length) { document.querySelector('#checklist-message').textContent = 'Adicione pelo menos um campo com rótulo.'; return; }
    const payload = { serviceType: form.querySelector('[name=serviceType]').value, equipmentType: form.querySelector('[name=equipmentType]').value.trim() || '*', fields };
    const id = form.dataset.id;
    const result = id ? await api(`/checklists/${id}`, 'PUT', { fields }) : await api('/checklists', 'POST', payload);
    if ([200, 201].includes(result.status)) {
      const refreshed = await api('/checklists');
      checklists = refreshed.checklists || [];
      renderList();
      document.querySelector('#checklist-modal').hidden = true;
    } else {
      const messages = { checklist_version_exists: 'Já existe checklist com essa combinação serviço/equipamento/versão.', fields_required: 'Defina os campos do checklist.', invalid_service_type: 'Tipo de serviço inválido.' };
      document.querySelector('#checklist-message').textContent = messages[result.error] || 'Erro ao salvar. Verifique os campos.';
    }
  });
});
