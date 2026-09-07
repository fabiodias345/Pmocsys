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
  document.querySelectorAll('.topnav a, .nav a').forEach((link) => {
    const href = link.getAttribute('href') || '';
    const hiddenForFinancial = ['equipamentos', 'ordens-servico', 'agenda', 'empresas', 'equipes'].some((name) => href.includes(name));
    const finance = href.includes('#financeiro');
    if (link.dataset.adminOnly && role !== 'admin') link.hidden = true;
    if (role === 'admin_financial' && hiddenForFinancial) link.hidden = true;
    if (role === 'admin_technical' && finance) link.hidden = true;
  });
});
