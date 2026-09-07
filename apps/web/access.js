const currentUser = JSON.parse(localStorage.getItem('pmocsys_user') || 'null');
const role = currentUser?.role;
const allowed = {
  admin: ['dashboard.html', 'equipamentos.html', 'ordens-servico-mockup.html', 'agenda.html', 'empresas.html', 'equipes.html', 'checklists.html', 'usuarios.html', 'pagamentos.html'],
  admin_technical: ['dashboard.html', 'equipamentos.html', 'ordens-servico-mockup.html', 'agenda.html', 'empresas.html', 'equipes.html', 'checklists.html'],
  admin_financial: ['dashboard.html', 'pagamentos.html'],
};
const page = location.pathname.split('/').pop() || 'index.html';
if (!currentUser || !allowed[role]?.includes(page)) location.replace('./dashboard.html');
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
