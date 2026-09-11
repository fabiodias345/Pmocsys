const token = localStorage.getItem('pmocsys_token');
let currentUser = null;
try { currentUser = JSON.parse(localStorage.getItem('pmocsys_user') || 'null'); } catch { currentUser = null; }
const apiUrl = 'http://localhost:3003';
const emailInput = document.querySelector('[name="email"]');
const institutionalEmail = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@uel\.br$/;
const emailMessage = 'Use seu e-mail institucional da UEL (@uel.br).';
const errors = { institutional_email_required: emailMessage, email_already_exists: 'Este e-mail já está cadastrado.', valid_administrative_user_required: 'Preencha os campos obrigatórios e informe uma senha com pelo menos 8 caracteres.', cannot_delete_current_user: 'Não é possível apagar o usuário atualmente logado.', administrative_user_not_found: 'Administrador não encontrado.' };
function validateEmail() { emailInput.value = emailInput.value.trim().toLowerCase(); emailInput.setCustomValidity(institutionalEmail.test(emailInput.value) ? '' : emailMessage); }
emailInput.addEventListener('input', () => emailInput.setCustomValidity(''));
emailInput.addEventListener('change', validateEmail);
const labels = { admin: 'Admin', admin_technical: 'Admin HU', admin_financial: 'Admin AEHU' };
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
async function load() { try { if (!token) throw new Error('Sessão não encontrada. Faça login novamente.'); const result = await api('/admin-users'); document.querySelector('#users').innerHTML = result.users.map((user) => { const isCurrent = Number(user.id) === Number(currentUser?.id); const action = isCurrent ? '<span>Atual</span>' : `<button type="button" class="row-action danger" data-delete-admin="${user.id}" data-admin-name="${escapeHtml(user.full_name)}">Apagar</button>`; return `<tr><td>${escapeHtml(user.full_name)}</td><td>${escapeHtml(user.email)}</td><td>${escapeHtml(user.phone || '-')}</td><td>${labels[user.role] || escapeHtml(user.role)}</td><td>${user.active ? 'Ativo' : 'Inativo'}</td><td>${action}</td></tr>`; }).join(''); } catch (error) { document.querySelector('#users').innerHTML = `<tr><td colspan="6">${escapeHtml(error.message)}</td></tr>`; } }
document.querySelector('#users').addEventListener('click', async (event) => { const button = event.target.closest('[data-delete-admin]'); if (!button) return; if (!confirm(`Apagar o administrador ${button.dataset.adminName}? Essa ação não pode ser desfeita.`)) return; try { await api(`/admin-users/${button.dataset.deleteAdmin}`, { method: 'DELETE' }); await load(); } catch (error) { alert(error.message); } });
document.querySelector('#user-form').addEventListener('submit', async (event) => { event.preventDefault(); validateEmail(); if (!emailInput.reportValidity()) return; const form = event.currentTarget; const message = document.querySelector('#message'); try { const result = await api('/admin-users', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) }); form.reset(); message.textContent = result.verification_url ? `Administrador criado. Abra o link de confirmação: ${result.verification_url}` : 'Administrador criado. Um link de confirmação foi enviado para o e-mail institucional.'; load(); } catch (error) { message.textContent = error.message; } });
load();
const confirmationMessage = document.querySelector('#message');
if (confirmationMessage) confirmationMessage.addEventListener('click', () => { confirmationMessage.textContent = ''; });
