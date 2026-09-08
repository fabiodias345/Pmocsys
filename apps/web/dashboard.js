const apiUrl = 'http://localhost:3003';
const token = localStorage.getItem('pmocsys_token');
let user = null;
try { user = JSON.parse(localStorage.getItem('pmocsys_user') || 'null'); } catch { user = null; }

if (!token || !user) window.location.replace('./');
else {
  const nameEl = document.querySelector('#user-name');
  if (nameEl) nameEl.textContent = user.full_name || 'Usuário';
  loadSummary();
}

async function request(path) {
  const response = await fetch(`${apiUrl}${path}`, { headers: { authorization: `Bearer ${token}` } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'Não foi possível carregar o resumo.');
    error.status = response.status;
    throw error;
  }
  return data;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const pad = (number) => String(number).padStart(2, '0');
  return `Atualizado em ${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} às ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

async function loadSummary() {
  const period = document.querySelector('#period-select')?.value === 'Este mês' ? 'month' : 'week';
  try {
    const data = await request(`/dashboard/summary?period=${period}`);
    const updated = document.querySelector('#updated-at');
    if (updated) updated.textContent = formatDate(data.updatedAt);

    // Máquinas realizadas por equipe
    const rows = document.querySelectorAll('.team-row');
    rows.forEach((row, index) => {
      const team = data.teams[index];
      if (!team) { row.hidden = true; return; }
      row.hidden = false;
      const name = row.querySelector('.team-name');
      const pill = row.querySelector('.team-pill');
      const nums = row.querySelector('.team-nums');
      const bar = row.querySelector('.team-bar span');
      if (name) name.textContent = team.name;
      if (pill) pill.textContent = `${team.percent}%`;
      if (nums) nums.innerHTML = `<b>${team.realizadas}</b> / ${team.meta}`;
      if (bar) bar.style.width = `${Math.min(100, Math.max(0, team.percent))}%`;
    });

    // Situação das O.S.
    const setValue = (id, value) => { const element = document.querySelector(`#${id}`); if (element) element.textContent = String(value); };
    setValue('os-pendentes', data.os.pendentes);
    setValue('os-atrasadas', data.os.atrasadas);
    setValue('os-em-andamento', data.os.emAndamento);
    setValue('os-concluidas', data.os.concluidas);
  } catch (error) {
    const updated = document.querySelector('#updated-at');
    if (updated) updated.textContent = error.status === 401 ? 'Sessão expirada — faça login novamente' : 'Resumo indisponível — verifique a API';
  }
}

const periodSelect = document.querySelector('#period-select');
if (periodSelect) periodSelect.addEventListener('change', loadSummary);

const logout = document.querySelector('#logout');
if (logout) {
  logout.addEventListener('click', () => {
    localStorage.removeItem('pmocsys_token');
    localStorage.removeItem('pmocsys_user');
    window.location.replace('./');
  });
}