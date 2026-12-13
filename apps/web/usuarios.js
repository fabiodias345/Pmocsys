const token = localStorage.getItem('pmocsys_token');
let currentUser = null;
try { currentUser = JSON.parse(localStorage.getItem('pmocsys_user') || 'null'); } catch { currentUser = null; }
const apiUrl = window.PMOC_API_BASE_URL || 'http://localhost:3003';
const emailInput = document.querySelector('[name="email"]');
const institutionalEmail = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@uel\.br$/;
const emailMessage = 'Use seu e-mail institucional da UEL (@uel.br).';
let editingUser = null;
const errors = { institutional_email_required: emailMessage, email_already_exists: 'Este e-mail já está cadastrado. Use outro e-mail ou consulte o cadastro existente.', verification_email_failed: 'O e-mail de confirmação não foi enviado. Verifique a configuração do serviço de e-mail.', verification_email_not_configured: 'O envio de confirmação ainda não está configurado no servidor.', verification_email_unavailable: 'O serviço de e-mail está indisponível. Tente novamente mais tarde.', email_already_verified: 'Este administrador já confirmou o e-mail.', gmail_not_configured: 'Informe as credenciais OAuth do Gmail no arquivo .env do servidor.', gmail_invalid_encryption_key: 'A chave de proteção dos tokens do Gmail é inválida.', gmail_not_connected: 'Conecte o Gmail institucional antes de enviar confirmações.', valid_administrative_user_required: 'Preencha os campos obrigatórios e informe uma senha com pelo menos 8 caracteres.', cannot_delete_current_user: 'Não é possível apagar o usuário atualmente logado.', administrative_user_not_found: 'Administrador não encontrado.' };
function validateEmail() { emailInput.value = emailInput.value.trim().toLowerCase(); emailInput.setCustomValidity(institutionalEmail.test(emailInput.value) ? '' : emailMessage); }
emailInput.addEventListener('input', () => emailInput.setCustomValidity(''));
emailInput.addEventListener('change', validateEmail);
const labels = { admin: 'Administrador HU', admin_technical: 'Perfil antigo do HU', admin_financial: 'Administrador AEHU' };
document.querySelectorAll('[name="role"] option').forEach((option) => { if (labels[option.value]) option.textContent = labels[option.value]; });
async function api(path, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`${apiUrl}${path}`, { ...options, signal: controller.signal, headers: { authorization: `Bearer ${token || ''}`, ...(options.body ? { 'content-type': 'application/json' } : {}) } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(response.status === 401 ? 'Sessão expirada. Faça login novamente.' : errors[data.error] || 'Não foi possível concluir. Tente novamente.');
    return data;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('A API não respondeu. Verifique se o servidor está em execução.');
    throw error;
  } finally { clearTimeout(timeout); }
}
function escapeHtml(value) { return String(value ?? '').replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]); }
function clearEditing() { editingUser = null; const form = document.querySelector('#user-form'); form.reset(); emailInput.setCustomValidity(''); form.elements.password.required = true; form.elements.password.placeholder = ''; form.elements.role.disabled = false; document.querySelector('#user-submit').textContent = 'Adicionar administrador'; document.querySelector('#user-cancel').hidden = true; }
function beginEdit(user) { editingUser = user; const form = document.querySelector('#user-form'); form.elements.fullName.value = user.full_name; form.elements.email.value = user.email; form.elements.phone.value = user.phone || ''; form.elements.role.value = user.role; form.elements.role.disabled = Number(user.id) === Number(currentUser?.id); form.elements.password.value = ''; form.elements.password.required = false; form.elements.password.placeholder = 'Deixe em branco para manter'; document.querySelector('#user-submit').textContent = 'Salvar alterações'; document.querySelector('#user-cancel').hidden = false; document.querySelector('#message').textContent = ''; form.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
async function load() { try { if (!token) throw new Error('Sessão não encontrada. Faça login novamente.'); const result = await api('/admin-users'); document.querySelector('#users').innerHTML = result.users.map((user) => { const isCurrent = Number(user.id) === Number(currentUser?.id); const resend = !user.active ? `<button type="button" class="row-action" data-resend-admin="${user.id}">Reenviar confirmação</button>` : ''; const edit = `<button type="button" class="row-action" data-edit-admin="${user.id}">Editar</button>`; const remove = isCurrent ? '<span>Atual</span>' : `<button type="button" class="row-action danger" data-delete-admin="${user.id}" data-admin-name="${escapeHtml(user.full_name)}">Apagar</button>`; return `<tr><td>${escapeHtml(user.full_name)}</td><td>${escapeHtml(user.email)}</td><td>${escapeHtml(user.phone || '-')}</td><td>${labels[user.role] || escapeHtml(user.role)}</td><td>${user.active ? 'Ativo' : 'Inativo'}</td><td>${resend}${edit}${remove}</td></tr>`; }).join(''); } catch (error) { document.querySelector('#users').innerHTML = `<tr><td colspan="6">${escapeHtml(error.message)}</td></tr>`; } }
document.querySelector('#users').addEventListener('click', async (event) => { const resend = event.target.closest('[data-resend-admin]'); if (resend) { try { await api(`/admin-users/${resend.dataset.resendAdmin}/resend-verification`, { method: 'POST' }); alert('E-mail de confirmação reenviado.'); } catch (error) { alert(error.message); } return; } const edit = event.target.closest('[data-edit-admin]'); if (edit) { try { const { users } = await api('/admin-users'); const user = users.find((item) => Number(item.id) === Number(edit.dataset.editAdmin)); if (user) beginEdit(user); } catch (error) { alert(error.message); } return; } const button = event.target.closest('[data-delete-admin]'); if (!button) return; if (!confirm(`Apagar o administrador ${button.dataset.adminName}? Essa ação não pode ser desfeita.`)) return; try { await api(`/admin-users/${button.dataset.deleteAdmin}`, { method: 'DELETE' }); await load(); } catch (error) { alert(error.message); } });
document.querySelector('#user-form').addEventListener('submit', async (event) => { event.preventDefault(); validateEmail(); if (!emailInput.reportValidity()) return; const form = event.currentTarget; const message = document.querySelector('#message'); try { const values = Object.fromEntries(new FormData(form)); if (editingUser) { const result = await api(`/admin-users/${editingUser.id}`, { method: 'PATCH', body: JSON.stringify(values) }); clearEditing(); message.textContent = result.verification_required ? (result.email_delivery_error ? `Dados atualizados. ${errors[result.email_delivery_error] || 'Não foi possível enviar a confirmação.'}` : 'E-mail alterado. Um link de confirmação foi enviado; o acesso ficará inativo até a confirmação.') : 'Acesso atualizado.'; } else { const result = await api('/admin-users', { method: 'POST', body: JSON.stringify(values) }); form.reset(); message.textContent = result.email_delivery_error ? `Administrador criado, mas ${errors[result.email_delivery_error] || 'o e-mail de confirmação não pôde ser enviado.'}` : 'Administrador criado. Um link de confirmação foi enviado para o e-mail institucional.'; } await load(); } catch (error) { message.textContent = error.message; } });
document.querySelector('#user-cancel').addEventListener('click', () => { clearEditing(); document.querySelector('#message').textContent = ''; });
function gmailPanel(status) {
  const panel = document.querySelector('#gmail-panel') || document.querySelector('#user-form').closest('.card').appendChild(Object.assign(document.createElement('section'), { id: 'gmail-panel', className: 'gmail-panel' }));
  panel.innerHTML = status.connected
    ? `<strong>Gmail institucional conectado</strong><span>${escapeHtml(status.senderEmail)}</span>`
    : '<strong>Envio institucional</strong><span>Conecte a conta refrihu@uel.br para enviar confirmações e PDFs.</span><button type="button" class="primary" id="connect-gmail">Conectar Gmail institucional</button>';
  const button = panel.querySelector('#connect-gmail');
  if (button) button.onclick = async () => { try { button.disabled = true; const result = await api('/email/gmail/connect', { method: 'POST' }); window.location.href = result.authorizationUrl; } catch (error) { alert(errors[error.message] || error.message); button.disabled = false; } };
}
async function loadGmail() { try { gmailPanel(await api('/email/gmail/status')); } catch (error) { gmailPanel({ connected: false }); } }
const gmailResult = new URLSearchParams(window.location.search).get('gmail');
if (gmailResult === 'connected') alert('Gmail institucional conectado com sucesso.');
if (gmailResult === 'error') alert('Não foi possível concluir a conexão com o Gmail.');
load();
loadGmail();
const confirmationMessage = document.querySelector('#message');
if (confirmationMessage) confirmationMessage.addEventListener('click', () => { confirmationMessage.textContent = ''; });
