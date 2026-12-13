const apiUrl = window.PMOC_API_BASE_URL || 'http://localhost:3003';
const token = localStorage.getItem('pmocsys_token');
const form = document.querySelector('#pmoc-form');
const message = document.querySelector('#pmoc-message');
const preview = document.querySelector('#pmoc-preview');
const summary = document.querySelector('#pmoc-summary');
const establishmentSelector = document.querySelector('#recipient-establishment');
if (JSON.parse(localStorage.getItem('pmocsys_user') || 'null')?.role === 'admin_financial') {
  document.querySelectorAll('select[name=establishment], #recipient-establishment').forEach((select) => {
    select.querySelector('option[value=HU]')?.remove();
    select.value = 'AEHU';
  });
}
const recipientList = document.querySelector('#signed-recipient-list');
const recipientMessage = document.querySelector('#recipient-message');
const deliveriesList = document.querySelector('#signed-deliveries');
let currentUrl = null;

const suggestedSectors = ['Qualidade', 'Hemocentro', 'Manutenção', 'Refrigeração', 'CCIH'];
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
async function pmocApi(path, options = {}) {
  const response = await fetch(`${apiUrl}${path}`, { ...options, headers: { authorization: `Bearer ${token || ''}`, ...(options.body ? { 'content-type': 'application/json' } : {}), ...options.headers } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'Não foi possível concluir a operação.');
  return body;
}

function renderRecipientRows(recipients) {
  recipientList.innerHTML = recipients.map((item) => `<div class="signed-recipient-row"><label>Setor<input data-field="label" value="${escapeHtml(item.label)}" maxlength="100" required></label><label>E-mail<input data-field="email" type="email" value="${escapeHtml(item.email)}" required></label><label class="recipient-active"><input data-field="active" type="checkbox" ${item.active !== false ? 'checked' : ''}> Ativo</label><button class="secondary remove-recipient" type="button">Remover</button></div>`).join('');
  recipientList.querySelectorAll('.remove-recipient').forEach((button) => button.addEventListener('click', () => button.closest('.signed-recipient-row').remove()));
}

async function loadSignedRecipients() {
  try {
    const code = establishmentSelector.value;
    const { recipients } = await pmocApi(`/pmoc/signed-recipients?establishment=${encodeURIComponent(code)}`);
    renderRecipientRows(recipients.length ? recipients : suggestedSectors.map((label) => ({ label, email: '', active: true })));
    recipientMessage.textContent = recipients.length ? `${recipients.length} setor(es) cadastrado(s).` : 'Informe os e-mails dos setores desejados e salve.';
    await loadSignedDeliveries();
  } catch (error) { recipientMessage.textContent = error.message; }
}

async function loadSignedDeliveries() {
  try {
    const { deliveries } = await pmocApi(`/pmoc/signed-deliveries?establishment=${encodeURIComponent(establishmentSelector.value)}`);
    deliveriesList.innerHTML = deliveries.length ? `<table><thead><tr><th>Competência</th><th>Documento</th><th>Setor</th><th>E-mail</th><th>Status</th><th>Detalhe</th><th></th></tr></thead><tbody>${deliveries.map((item) => `<tr><td>${escapeHtml(item.period)}</td><td>${escapeHtml(item.kind === 'partial' ? `Parcial - ${item.sector || 'Todos'}` : 'Mensal')}</td><td>${escapeHtml(item.label)}</td><td>${escapeHtml(item.email)}</td><td>${escapeHtml(item.status === 'sent' ? 'Enviado' : item.status === 'failed' ? 'Falhou' : 'Enviando')}</td><td>${escapeHtml(item.last_error || (item.sent_at ? new Date(item.sent_at).toLocaleString('pt-BR') : ''))}</td><td>${item.status !== 'sent' ? `<button class="secondary resend-delivery" data-id="${Number(item.id)}" type="button">Reenviar</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p>Nenhuma entrega registrada para este estabelecimento.</p>';
    deliveriesList.querySelectorAll('.resend-delivery').forEach((button) => button.addEventListener('click', async () => {
      button.disabled = true;
      try { await pmocApi(`/pmoc/signed-deliveries/${button.dataset.id}/resend`, { method: 'POST' }); await loadSignedDeliveries(); }
      catch (error) { recipientMessage.textContent = `Falha no reenvio: ${error.message}`; button.disabled = false; }
    }));
  } catch (error) { deliveriesList.textContent = error.message; }
}

document.querySelector('#add-recipient').addEventListener('click', () => {
  const row = document.createElement('div'); row.className = 'signed-recipient-row';
  row.innerHTML = '<label>Setor<input data-field="label" maxlength="100" required></label><label>E-mail<input data-field="email" type="email" required></label><label class="recipient-active"><input data-field="active" type="checkbox" checked> Ativo</label><button class="secondary remove-recipient" type="button">Remover</button>';
  row.querySelector('.remove-recipient').addEventListener('click', () => row.remove()); recipientList.append(row);
});

document.querySelector('#save-recipients').addEventListener('click', async () => {
  const button = document.querySelector('#save-recipients'); button.disabled = true;
  const recipients = [...recipientList.querySelectorAll('.signed-recipient-row')].map((row) => ({ label: row.querySelector('[data-field="label"]').value.trim(), email: row.querySelector('[data-field="email"]').value.trim(), active: row.querySelector('[data-field="active"]').checked }));
  try {
    const result = await pmocApi(`/pmoc/signed-recipients?establishment=${encodeURIComponent(establishmentSelector.value)}`, { method: 'PUT', body: JSON.stringify({ recipients }) });
    renderRecipientRows(result.recipients); recipientMessage.textContent = 'Destinatários salvos.';
  } catch (error) { recipientMessage.textContent = error.message; }
  finally { button.disabled = false; }
});

establishmentSelector.addEventListener('change', loadSignedRecipients);
document.querySelector('#refresh-deliveries').addEventListener('click', loadSignedDeliveries);
loadSignedRecipients();

const now = new Date();
const previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
document.querySelector('#pmoc-period').value = `${previousMonth.getFullYear()}-${String(previousMonth.getMonth() + 1).padStart(2, '0')}`;

function setMessage(text, error = false) {
  message.textContent = text;
  message.classList.toggle('error', error);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.querySelector('#generate-pmoc');
  button.disabled = true;
  setMessage('Gerando o documento. Isso pode levar alguns instantes...');
  preview.hidden = true;
  summary.hidden = true;
  try {
    const params = new URLSearchParams(new FormData(form));
    const response = await fetch(`${apiUrl}/pmoc/preview?${params}`, { headers: { authorization: `Bearer ${token || ''}` } });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error === 'forbidden' ? 'Seu perfil não tem acesso à geração do PMOC.' : 'Não foi possível gerar o PDF. Verifique o estabelecimento e tente novamente.');
    }
    const file = await response.blob();
    if (currentUrl) URL.revokeObjectURL(currentUrl);
    currentUrl = URL.createObjectURL(file);
    const code = form.elements.establishment.value;
    const period = form.elements.period.value;
    const filename = `PMOC_${code}_${period}_completo.pdf`;
    document.querySelector('#pmoc-pdf').src = currentUrl;
    const download = document.querySelector('#download-pmoc');
    download.href = currentUrl;
    download.download = filename;
    const totals = ['expected', 'executed', 'pending', 'incomplete'];
    const labels = ['Concluídas', 'Com execução', 'Pendentes', 'Com evidência incompleta'];
    summary.innerHTML = totals.map((key, index) => `<span>${labels[index]}<strong>${Number(response.headers.get(`x-pmoc-${key}`) || 0)}</strong></span>`).join('');
    summary.hidden = false;
    preview.hidden = false;
    setMessage(`${filename} pronto. Máquinas agrupadas por local e setor, com página própria para cada uma.`);
  } catch (error) {
    setMessage(error.message || 'Não foi possível gerar o PDF.', true);
  } finally {
    button.disabled = false;
  }
});

const partialForm = document.querySelector('#partial-form');
const partialMessage = document.querySelector('#partial-message');
const partialPreview = document.querySelector('#partial-preview');
const partialDossiers = document.querySelector('#partial-dossiers');
const partialSend = document.querySelector('#send-partial');
let partialDraftId = null;
let partialUrl = null;
document.querySelector('#partial-period').value = document.querySelector('#pmoc-period').value;

const partialErrors = {
  no_completed_records_for_scope: 'Não há execuções concluídas nessa seleção.',
  sector_recipient_required: 'Cadastre e ative o destinatário com o mesmo nome do setor.',
  active_recipients_required: 'Cadastre ao menos um destinatário ativo para esse estabelecimento.',
  pmoc_signer_required: 'Configure o nome e o e-mail do responsável técnico.',
  partial_dossier_already_sent: 'Este documento já foi enviado para assinatura.',
  partial_pdf_changed: 'O arquivo preparado foi alterado. Prepare um novo documento.',
};
function setPartialMessage(value, error = false) {
  partialMessage.textContent = partialErrors[value] || value;
  partialMessage.classList.toggle('error', error);
}
function resetPartialPreview() {
  partialDraftId = null;
  partialPreview.hidden = true;
  if (partialUrl) URL.revokeObjectURL(partialUrl);
  partialUrl = null;
  document.querySelector('#partial-pdf').removeAttribute('src');
}
async function loadPartialSectors() {
  resetPartialPreview();
  const sectorSelect = document.querySelector('#partial-sector');
  sectorSelect.innerHTML = '<option value="">Todos os setores</option>';
  const params = new URLSearchParams({ establishment: partialForm.elements.establishment.value, period: partialForm.elements.period.value });
  try {
    const { sectors } = await pmocApi(`/pmoc/partial-sectors?${params}`);
    sectorSelect.innerHTML += sectors.map((sector) => `<option value="${escapeHtml(sector)}">${escapeHtml(sector)}</option>`).join('');
  } catch (error) { setPartialMessage(error.message, true); }
}
async function loadPartialDossiers() {
  try {
    const code = encodeURIComponent(partialForm.elements.establishment.value);
    const { dossiers } = await pmocApi(`/pmoc/partial-dossiers?establishment=${code}`);
    const statusNames = { draft: 'Aguardando revisão', sending: 'Enviando', sent: 'Aguardando assinatura', signed: 'Assinado', rejected: 'Recusado', failed: 'Falhou' };
    partialDossiers.innerHTML = dossiers.length ? `<table><thead><tr><th>Competência</th><th>Setor</th><th>Registros</th><th>Status</th><th></th></tr></thead><tbody>${dossiers.map((item) =>
      `<tr><td>${escapeHtml(item.period)}</td><td>${escapeHtml(item.sector || 'Todos')}</td><td>${Number(item.record_count)}</td><td>${escapeHtml(statusNames[item.status] || item.status)}</td><td><button class="secondary" type="button" data-partial-id="${Number(item.id)}">Ver PDF</button>${item.has_signed_pdf ? ` <button class="secondary" type="button" data-partial-id="${Number(item.id)}" data-signed="true">Ver assinado</button>` : ''}${item.status === 'failed' ? ` <button class="secondary" type="button" data-partial-delete="${Number(item.id)}">Apagar falha</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p>Nenhum documento parcial preparado.</p>';
    partialDossiers.querySelectorAll('[data-partial-id]').forEach((button) => button.addEventListener('click', async () => {
      try { await openPartialDocument(button.dataset.partialId, button.dataset.signed === 'true', dossiers.find((item) => String(item.id) === button.dataset.partialId)?.status); }
      catch (error) { setPartialMessage(error.message, true); }
    }));
    partialDossiers.querySelectorAll('[data-partial-delete]').forEach((button) => button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        await pmocApi(`/pmoc/partial-dossiers/${button.dataset.partialDelete}`, { method: 'DELETE' });
        setPartialMessage('Falha apagada.');
        await loadPartialDossiers();
      } catch (error) { setPartialMessage(error.message, true); button.disabled = false; }
    }));
  } catch (error) { partialDossiers.textContent = error.message; }
}
async function openPartialDocument(id, signed = false, status = 'draft') {
  const response = await fetch(`${apiUrl}/pmoc/partial-dossiers/${encodeURIComponent(id)}/pdf${signed ? '?signed=true' : ''}`, { headers: { authorization: `Bearer ${token || ''}` } });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Não foi possível abrir o PDF.');
  const file = await response.blob();
  if (partialUrl) URL.revokeObjectURL(partialUrl);
  partialUrl = URL.createObjectURL(file);
  document.querySelector('#partial-pdf').src = partialUrl;
  const download = document.querySelector('#download-partial');
  download.href = partialUrl;
  download.download = `PMOC_parcial_${id}${signed ? '_assinado' : ''}.pdf`;
  partialDraftId = !signed && status === 'draft' ? id : null;
  partialSend.hidden = !partialDraftId;
  partialPreview.hidden = false;
  setPartialMessage(signed ? 'Documento assinado disponível.' : 'Confira o PDF antes de enviar para assinatura.');
}
partialForm.elements.establishment.addEventListener('change', () => { loadPartialSectors(); loadPartialDossiers(); });
partialForm.elements.period.addEventListener('change', loadPartialSectors);
partialForm.elements.sector.addEventListener('change', resetPartialPreview);
partialForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.querySelector('#prepare-partial');
  button.disabled = true;
  resetPartialPreview();
  setPartialMessage('Preparando o documento parcial...');
  try {
    const body = Object.fromEntries(new FormData(partialForm));
    const { dossier } = await pmocApi('/pmoc/partial-dossiers', { method: 'POST', body: JSON.stringify(body) });
    await openPartialDocument(dossier.id);
    await loadPartialDossiers();
  } catch (error) { setPartialMessage(error.message, true); }
  finally { button.disabled = false; }
});
partialSend.addEventListener('click', async () => {
  if (!partialDraftId) return;
  partialSend.disabled = true;
  try {
    await pmocApi(`/pmoc/partial-dossiers/${partialDraftId}/send`, { method: 'POST' });
    partialDraftId = null;
    partialSend.hidden = true;
    setPartialMessage('Enviado ao responsável técnico para assinatura.');
    await loadPartialDossiers();
  } catch (error) {
    partialDraftId = null;
    partialSend.hidden = true;
    setPartialMessage(error.message, true);
    await loadPartialDossiers();
  }
  finally { partialSend.disabled = false; }
});
loadPartialSectors();
loadPartialDossiers();
window.addEventListener('beforeunload', () => { if (currentUrl) URL.revokeObjectURL(currentUrl); if (partialUrl) URL.revokeObjectURL(partialUrl); });
