let sessionUser = null;
try { sessionUser = JSON.parse(localStorage.getItem('pmocsys_user') || 'null'); } catch { localStorage.removeItem('pmocsys_user'); localStorage.removeItem('pmocsys_token'); }
const role = sessionUser?.role;
const allowed = {
  admin: ['dashboard.html', 'equipamentos.html', 'ordens-servico-mockup.html', 'agenda.html', 'empresas.html', 'equipes.html', 'usuarios.html', 'pagamentos.html'],
  admin_technical: ['dashboard.html', 'equipamentos.html', 'ordens-servico-mockup.html', 'agenda.html', 'empresas.html', 'equipes.html'],
  admin_financial: ['dashboard.html', 'pagamentos.html'],
};
const page = location.pathname.split('/').pop() || 'index.html';
if (!sessionUser || !allowed[role]?.includes(page)) location.replace('./dashboard.html');
document.addEventListener('DOMContentLoaded', () => {
  const displayName = String(sessionUser?.full_name || sessionUser?.fullName || sessionUser?.email || 'Usuário');
  const initial = displayName.trim().charAt(0).toUpperCase() || 'U';
  document.querySelectorAll('.topbar').forEach((header) => {
    if (header.querySelector('.user')) return;
    const user = document.createElement('div');
    user.className = 'user';
    user.innerHTML = '<span id="user-initial"></span><span id="user-name"></span>';
    header.appendChild(user);
  });
  document.querySelectorAll('#user-name').forEach((node) => { node.textContent = displayName; });
  document.querySelectorAll('#user-initial').forEach((node) => { node.textContent = initial; });
  document.querySelectorAll('.topnav a, .nav a').forEach((link) => {
    const href = link.getAttribute('href') || '';
    const hiddenForFinancial = ['equipamentos', 'ordens-servico', 'agenda', 'empresas', 'equipes'].some((name) => href.includes(name));
    const finance = href.includes('#financeiro');
    if (link.dataset.adminOnly && role !== 'admin') link.hidden = true;
    if (role === 'admin_financial' && hiddenForFinancial) link.hidden = true;
    if (role === 'admin_technical' && finance) link.hidden = true;
  });
});
