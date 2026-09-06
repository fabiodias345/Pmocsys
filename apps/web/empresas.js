const apiUrl = 'http://localhost:3003';
const form = document.querySelector('#company-form');
const message = document.querySelector('#form-message');
const token = localStorage.getItem('pmocsys_token');

function setMessage(text, success = false) {
  message.textContent = text;
  message.classList.toggle('success', success);
}

function setUser() {
  try {
    const user = JSON.parse(localStorage.getItem('pmocsys_user') || '{}');
    const name = user.name || user.email || 'Usuário';
    document.querySelector('#user-name').textContent = name;
    document.querySelector('#user-initial').textContent = name[0].toUpperCase();
  } catch (_) {}
}

function camel(values = {}) {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase()), value]));
}

function putValues(values = {}) {
  Object.entries(values).forEach(([name, value]) => {
    const field = form.elements[name];
    if (field) field.value = value == null ? '' : (field.type === 'date' ? String(value).slice(0, 10) : String(value));
  });
}

async function request(path, options = {}) {
  const response = await fetch(`${apiUrl}${path}`, { ...options, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(options.headers || {}) } });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'request_failed');
  return body;
}

async function loadProfile() {
  if (!token) return setMessage('Faça login para consultar o cadastro.');
  try {
    const profile = await request('/company-profile');
    putValues(camel(profile.company));
    putValues(camel(profile.contract || {}));
  } catch (_) { setMessage('Não foi possível carregar o cadastro da empresa.'); }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!token) return setMessage('Faça login para salvar o cadastro.');
  const values = Object.fromEntries(new FormData(form));
  const company = Object.fromEntries(Object.entries(values).filter(([key]) => !['processNumber', 'contractNumber', 'contractingBody', 'startsOn', 'endsOn', 'contractValue', 'objectSummary', 'inspectorName', 'inspectorEmail', 'inspectorPhone', 'documentName', 'siteName', 'siteDocument', 'siteEmail', 'sitePhone', 'siteAddressLine', 'siteAddressNumber', 'siteNeighborhood', 'siteCity', 'siteState', 'sitePostalCode', 'contractManagerName', 'contractManagerEmail', 'contractManagerPhone', 'inspector1Name', 'inspector1Email', 'inspector1Phone', 'inspector2Name', 'inspector2Email', 'inspector2Phone'].includes(key)));
  const contract = Object.fromEntries(Object.entries(values).filter(([key]) => !(key in company)));
  try {
    setMessage('Salvando...');
    const profile = await request('/company-profile', { method: 'PUT', body: JSON.stringify({ company, contract }) });
    putValues(camel(profile.company)); putValues(camel(profile.contract || {})); setMessage('Cadastro salvo.', true);
  } catch (error) {
    setMessage(error.message === 'admin_required' ? 'Somente administradores podem alterar este cadastro.' : 'Não foi possível salvar. Revise os campos obrigatórios.');
  }
});

setUser();
loadProfile();
