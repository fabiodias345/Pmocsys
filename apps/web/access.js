let sessionUser = null;
try { sessionUser = JSON.parse(localStorage.getItem('pmocsys_user') || 'null'); } catch { localStorage.removeItem('pmocsys_user'); localStorage.removeItem('pmocsys_token'); }
const role = sessionUser?.role;
const allowed = {
  admin: ['dashboard.html', 'equipamentos.html', 'ordens-servico-mockup.html', 'agenda.html', 'empresas.html', 'equipes.html', 'usuarios.html', 'pagamentos.html', 'relatorios.html'],
  admin_technical: ['dashboard.html', 'equipamentos.html', 'ordens-servico-mockup.html', 'agenda.html', 'equipes.html', 'relatorios.html'],
  admin_financial: ['dashboard.html', 'equipamentos.html', 'ordens-servico-mockup.html', 'agenda.html', 'equipes.html', 'relatorios.html'],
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
    if (href === '#relatorios') link.setAttribute('href', './relatorios.html');
    const restrictedToGeneralAdmin = href.includes('empresas.html') || href.includes('pagamentos.html') || href.includes('#documentacao');
    if (link.dataset.adminOnly && role !== 'admin') link.hidden = true;
    if (role !== 'admin' && restrictedToGeneralAdmin) link.hidden = true;
  });
  const pdfButton = document.querySelector('#pdf');
  if (pdfButton) pdfButton.onclick = async () => {
    try {
      const type = document.querySelector('.report-card.active')?.dataset.type || 'monthly';
      const params = new URLSearchParams(new FormData(document.querySelector('#filters'))); params.set('reportType', type);
      const response = await fetch(`http://localhost:3003/reports/${type}/pdf?${params}`, { headers: { authorization: `Bearer ${localStorage.getItem('pmocsys_token') || ''}` } });
      if (!response.ok) throw new Error('Não foi possível gerar o PDF.');
      const link = document.createElement('a'); link.href = URL.createObjectURL(await response.blob()); link.download = `PMOCSYS_relatorio_${type}.pdf`; link.click();
    } catch (error) { alert(error.message); }
  };
});
