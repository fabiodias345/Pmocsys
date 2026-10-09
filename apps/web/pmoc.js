const apiUrl = window.PMOC_API_BASE_URL || 'http://localhost:3003';
const token = localStorage.getItem('pmocsys_token');
const form = document.querySelector('#pmoc-form');
const message = document.querySelector('#pmoc-message');
const preview = document.querySelector('#pmoc-preview');
const summary = document.querySelector('#pmoc-summary');
const establishmentSelector = document.querySelector('#recipient-establishment');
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
    deliveriesList.innerHTML = deliveries.length ? `<table><thead><tr><th>Competência</th><th>Setor</th><th>E-mail</th><th>Status</th><th>Detalhe</th><th></th></tr></thead><tbody>${deliveries.map((item) => `<tr><td>${escapeHtml(item.period)}</td><td>${escapeHtml(item.label)}</td><td>${escapeHtml(item.email)}</td><td>${escapeHtml(item.status === 'sent' ? 'Enviado' : item.status === 'failed' ? 'Falhou' : 'Enviando')}</td><td>${escapeHtml(item.last_error || (item.sent_at ? new Date(item.sent_at).toLocaleString('pt-BR') : ''))}</td><td>${item.status !== 'sent' ? `<button class="secondary resend-delivery" data-id="${Number(item.id)}" type="button">Reenviar</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p>Nenhuma entrega registrada para este estabelecimento.</p>';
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

window.addEventListener('beforeunload', () => { if (currentUrl) URL.revokeObjectURL(currentUrl); });
