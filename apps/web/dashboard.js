const apiUrl = window.PMOC_API_BASE_URL || 'http://localhost:3003';
const token = localStorage.getItem('pmocsys_token');
let user = null;
try { user = JSON.parse(localStorage.getItem('pmocsys_user') || 'null'); } catch { user = null; }

if (!token || !user) window.location.replace('./');
else {
  const nameEl = document.querySelector('#user-name');
  if (nameEl) nameEl.textContent = user.full_name || 'Usuário';
  loadSummary();
}

// Cores das equipes, na ordem do print: petróleo, verde, azul, laranja, coral
const teamColors = [
  { color: '#0d7d8c', bg: '#e5f4f6' },
  { color: '#22a55a', bg: '#e3f6ea' },
  { color: '#2f6fed', bg: '#e6efff' },
  { color: '#e8a02c', bg: '#fff6e0' },
];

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
  if (Number.isNaN(date.getTime())) return 'Atualizado agora';
  const pad = (number) => String(number).padStart(2, '0');
  return `Atualizado em ${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} às ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function renderTeams(teams) {
  const list = document.querySelector('#team-list');
  if (!list) return;
  list.innerHTML = '';
  teams.slice(0, 4).forEach((team, index) => {
    const scheme = teamColors[index % teamColors.length];
    const row = document.createElement('div');
    row.className = 'team-row';
    row.style.setProperty('--tc', scheme.color);
    row.style.setProperty('--tbg', scheme.bg);
    row.innerHTML = `
      <span class="team-identity"><span class="team-badge" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" stroke="none"><circle cx="9" cy="8" r="3.4"/><ellipse cx="9" cy="17.5" rx="5.5" ry="3.6"/><circle cx="17.2" cy="9.2" r="2.7"/><path d="M17.2 13.6c3 0 5 1.6 5.6 4.2.1.5-.3 1-.8 1h-3.4c-.2-1.9-1.1-3.5-2.6-4.6.4-.4.8-.6 1.2-.6z"/></svg>
      </span><b class="team-name"></b></span>
      <span class="team-count meta" data-label="Atribuídos"></span>
      <span class="team-count done" data-label="Concluídos"></span>
      <span class="team-count running" data-label="Em execução"></span>
      <span class="team-count overdue" data-label="Atrasados"></span>
      <div class="team-bar" role="progressbar" aria-label="Progresso da equipe"><span></span></div>
      <span class="team-pill"></span>`;
    row.querySelector('.team-name').textContent = team.name;
    row.querySelector('.done').textContent = team.realizadas;
    row.querySelector('.meta').textContent = team.meta;
    row.querySelector('.running').textContent = team.emExecucao;
    row.querySelector('.overdue').textContent = team.atrasados;
    row.querySelectorAll('.team-count').forEach((count) => {
      count.setAttribute('aria-label', `${count.dataset.label}: ${count.textContent}`);
    });
    row.querySelector('.team-pill').textContent = `${team.percent}%`;
    row.querySelector('.team-bar span').style.width = `${Math.min(100, Math.max(0, team.percent))}%`;
    row.querySelector('.team-bar').setAttribute('aria-label', `Progresso de ${team.name}`);
    row.querySelector('.team-bar').setAttribute('aria-valuenow', String(Math.min(100, Math.max(0, team.percent))));
    row.querySelector('.team-bar').setAttribute('aria-valuemin', '0');
    row.querySelector('.team-bar').setAttribute('aria-valuemax', '100');
    list.appendChild(row);
  });
}

function renderRepeatedCalls(calls) {
  const panel = document.querySelector('#repeated-calls');
  const list = document.querySelector('#repeated-calls-list');
  if (!panel || !list) return;
  panel.hidden = !calls.length;
  list.replaceChildren();
  calls.forEach((item) => {
    const row = document.createElement('li');
    const machine = document.createElement('strong');
    machine.textContent = `FUEL ${item.tag || item.equipmentId}`;
    const detail = document.createElement('span');
    detail.textContent = [item.establishmentCode, item.location].filter(Boolean).join(' · ');
    const count = document.createElement('b');
    count.textContent = `${item.callCount} chamados em 90 dias`;
    row.append(machine, detail, count);
    list.append(row);
  });
}

async function loadSummary() {
  const period = 'month';
  try {
    const data = await request(`/dashboard/summary?period=${period}`);
    const updated = document.querySelector('#updated-at');
    if (updated) updated.textContent = formatDate(data.updatedAt);

    renderTeams(Array.isArray(data.teams) ? data.teams : []);
    renderRepeatedCalls(Array.isArray(data.repeatedCalls) ? data.repeatedCalls : []);

    const setValue = (id, value) => { const element = document.querySelector(`#${id}`); if (element) element.textContent = String(value); };
    setValue('services-assigned', data.totals.atribuidos);
    setValue('services-overdue', data.totals.atrasados);
    setValue('services-running', data.totals.emExecucao);
    setValue('services-completed', data.totals.concluidos);
  } catch (error) {
    const updated = document.querySelector('#updated-at');
    if (updated) updated.textContent = error.status === 401 ? 'Sessão expirada — faça login novamente' : 'Resumo indisponível — verifique a API';
  }
}

const refreshBtn = document.querySelector('#refresh-btn');
if (refreshBtn) {
  refreshBtn.addEventListener('click', async () => {
    refreshBtn.disabled = true;
    await loadSummary();
    refreshBtn.disabled = false;
  });
}

setInterval(() => {
  if (!document.hidden && token) loadSummary();
}, 60_000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && token) loadSummary();
});

const logout = document.querySelector('#logout');
if (logout) {
  logout.addEventListener('click', () => {
    localStorage.removeItem('pmocsys_token');
    localStorage.removeItem('pmocsys_user');
    window.location.replace('./');
  });
}
