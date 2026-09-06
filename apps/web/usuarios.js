const token = localStorage.getItem('pmocsys_token'); const apiUrl = 'http://localhost:3003';
const emailInput = document.querySelector('[name="email"]');
const institutionalEmail = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@uel\.br$/;
const emailMessage = 'Use seu e-mail institucional da UEL (@uel.br).';
const errors = { institutional_email_required: emailMessage, email_already_exists: 'Este e-mail j\u00e1 est\u00e1 cadastrado.', valid_administrative_user_required: 'Preencha os campos obrigat\u00f3rios e informe uma senha com pelo menos 8 caracteres.' };
function validateEmail() { emailInput.value = emailInput.value.trim().toLowerCase(); emailInput.setCustomValidity(institutionalEmail.test(emailInput.value) ? '' : emailMessage); }
emailInput.addEventListener('input', () => emailInput.setCustomValidity(''));
emailInput.addEventListener('change', validateEmail);
const labels = { admin: 'Admin', admin_technical: 'Admin tecnico', admin_financial: 'Admin financeiro' };
async function api(path, options = {}) { const response = await fetch(`${apiUrl}${path}`, { ...options, headers: { authorization: `Bearer ${token}`, ...(options.body ? { 'content-type': 'application/json' } : {}) } }); const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(errors[data.error] || 'N\u00e3o foi poss\u00edvel concluir. Tente novamente.'); return data; }
async function load() { try { const result = await api('/admin-users'); document.querySelector('#users').innerHTML = result.users.map((user) => `<tr><td>${user.full_name}</td><td>${user.email}</td><td>${user.phone || '-'}</td><td>${labels[user.role] || user.role}</td><td>${user.active ? 'Ativo' : 'Inativo'}</td></tr>`).join(''); } catch (error) { document.querySelector('#users').innerHTML = `<tr><td colspan="4">${error.message}</td></tr>`; } }
document.querySelector('#user-form').addEventListener('submit', async (event) => { event.preventDefault(); validateEmail(); if (!emailInput.reportValidity()) return; const form = event.currentTarget; const message = document.querySelector('#message'); try { const result = await api('/admin-users', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) }); form.reset(); message.textContent = result.verification_url ? `Administrador criado. Abra o link de confirma??o: ${result.verification_url}` : 'Administrador criado. Um link de confirma??o foi enviado para o e-mail institucional.'; load(); } catch (error) { message.textContent = error.message; } });
load();
