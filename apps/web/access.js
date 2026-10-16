let sessionUser = null;
try { sessionUser = JSON.parse(localStorage.getItem('pmocsys_user') || 'null'); } catch { localStorage.removeItem('pmocsys_user'); localStorage.removeItem('pmocsys_token'); }
const idleLimitMs = 15 * 60 * 1000;
const activityKey = 'pmocsys_last_activity';
function endSession() {
  localStorage.removeItem('pmocsys_token');
  localStorage.removeItem('pmocsys_user');
  localStorage.removeItem(activityKey);
  window.location.replace('./');
  return true;
}
function checkInactivity() {
  if (!localStorage.getItem('pmocsys_token')) return endSession();
  const lastActivity = Number(localStorage.getItem(activityKey));
  if (lastActivity && Date.now() - lastActivity >= idleLimitMs) return endSession();
  if (!lastActivity || lastActivity > Date.now()) localStorage.setItem(activityKey, String(Date.now()));
}
if (sessionUser) {
  checkInactivity();
  let lastSavedActivity = Number(localStorage.getItem(activityKey)) || 0;
  const recordActivity = () => {
    if (checkInactivity()) return;
    const now = Date.now();
    if (now - lastSavedActivity < 30_000) return;
    lastSavedActivity = now;
    localStorage.setItem(activityKey, String(now));
  };
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((event) => document.addEventListener(event, recordActivity, { passive: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkInactivity(); });
  window.addEventListener('focus', checkInactivity);
  window.addEventListener('storage', (event) => { if (event.key === 'pmocsys_token' && !event.newValue) endSession(); });
  setInterval(checkInactivity, 60_000);
}
const role = sessionUser?.role;
const isGeneralAdmin = role === 'admin' && !sessionUser?.establishment_id && !sessionUser?.establishmentId;
const allowed = {
  admin: ['dashboard.html', 'equipamentos.html', 'unidades.html', 'ordens-servico-mockup.html', 'agenda.html', 'avaliacoes-salas.html', 'empresas.html', 'equipes.html', 'usuarios.html', 'pagamentos.html', 'relatorios.html', 'pmoc.html'],
  admin_technical: ['dashboard.html', 'equipamentos.html', 'unidades.html', 'ordens-servico-mockup.html', 'agenda.html', 'avaliacoes-salas.html', 'equipes.html', 'relatorios.html', 'pmoc.html'],
  admin_financial: ['dashboard.html', 'equipamentos.html', 'unidades.html', 'ordens-servico-mockup.html', 'agenda.html', 'avaliacoes-salas.html', 'equipes.html', 'relatorios.html'],
};
const accessPage = location.pathname.split('/').pop() || 'index.html';
if (!sessionUser || !allowed[role]?.includes(accessPage)) location.replace('./dashboard.html');
function applyAccess() {
  const displayName = String(sessionUser?.full_name || sessionUser?.fullName || sessionUser?.email || 'Usuário');
  const initial = displayName.trim().charAt(0).toUpperCase() || 'U';
  document.querySelectorAll('.topbar').forEach((header) => {
    let user = header.querySelector('.user');
    if (!user) {
      user = document.createElement('div');
      user.className = 'user';
      header.appendChild(user);
    }
    if (!user.querySelector('[data-logout]')) {
      const logout = document.createElement('button');
      logout.type = 'button';
      logout.className = 'logout';
      logout.dataset.logout = 'true';
      logout.textContent = 'Sair';
      user.appendChild(logout);
    }
    if (!user.querySelector('#user-initial')) {
      const badge = document.createElement('span');
      badge.id = 'user-initial';
      user.prepend(badge);
    }
    if (!user.querySelector('#user-name')) {
      const name = document.createElement('span');
      name.id = 'user-name';
      user.insertBefore(name, user.querySelector('[data-logout]'));
    }
  });
  document.querySelectorAll('#user-name').forEach((node) => { node.textContent = displayName; });
  document.querySelectorAll('#user-initial').forEach((node) => { node.textContent = initial; });
  document.querySelectorAll('[data-logout]').forEach((button) => {
    button.addEventListener('click', () => {
      endSession();
    });
  });
  document.querySelectorAll('.topnav, .nav').forEach((nav) => {
    if (!nav.querySelector('a[href*="avaliacoes-salas.html"]')) {
      const evaluationsLink = document.createElement('a');
      evaluationsLink.href = './avaliacoes-salas.html';
      evaluationsLink.textContent = 'Avaliações de salas';
      nav.insertBefore(evaluationsLink, nav.querySelector('a[href*="empresas.html"]') || null);
    }
  });
  document.querySelectorAll('.topnav, .nav').forEach((nav) => {
    if (!isGeneralAdmin || nav.querySelector('a[href*="usuarios.html"]')) return;
    const adminLink = document.createElement('a');
    adminLink.href = './usuarios.html';
    adminLink.dataset.adminOnly = 'true';
    adminLink.textContent = 'Administradores';
    const reportsLink = nav.querySelector('a[href*="relatorios.html"], a[href="#relatorios"]');
    nav.insertBefore(adminLink, reportsLink || null);
  });
  document.querySelectorAll('.topnav, .nav').forEach((nav) => {
    const header = nav.closest('header');
    if (!header || header.querySelector('[data-menu-toggle]')) return;
    if (!nav.id) nav.id = 'main-navigation';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'menu-toggle';
    toggle.dataset.menuToggle = 'true';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', nav.id);
    toggle.setAttribute('aria-label', 'Abrir menu de navegação');
    toggle.innerHTML = '<span></span><span></span><span></span>';
    header.insertBefore(toggle, nav);
    toggle.addEventListener('click', () => {
      const open = header.classList.toggle('menu-open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Fechar menu de navegação' : 'Abrir menu de navegação');
    });
    nav.addEventListener('click', (event) => {
      if (!event.target.closest('a')) return;
      header.classList.remove('menu-open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Abrir menu de navegação');
    });
  });
  document.querySelectorAll('.topnav a, .nav a').forEach((link) => {
    const href = link.getAttribute('href') || '';
    if (href === '#relatorios') link.setAttribute('href', './relatorios.html');
    if (href === '#documentacao') link.setAttribute('href', './pmoc.html');
    if (link.pathname.endsWith(accessPage)) link.setAttribute('aria-current', 'page');
    const restrictedToGeneralAdmin = href.includes('empresas.html') || href.includes('usuarios.html') || href.includes('pagamentos.html');
    const restrictedToPmoc = href.includes('pmoc.html') && role === 'admin_financial';
    if ((link.dataset.adminOnly && !isGeneralAdmin) || (!isGeneralAdmin && restrictedToGeneralAdmin) || restrictedToPmoc) link.remove();
  });
  const pdfButton = document.querySelector('#pdf');
  if (pdfButton) pdfButton.onclick = async () => {
    try {
      const type = document.querySelector('.report-card.active')?.dataset.type || 'monthly';
      const params = new URLSearchParams(new FormData(document.querySelector('#filters'))); params.set('reportType', type);
      const response = await fetch(`${window.PMOC_API_BASE_URL || 'http://localhost:3003'}/reports/${type}/pdf?${params}`, { headers: { authorization: `Bearer ${localStorage.getItem('pmocsys_token') || ''}` } });
      if (!response.ok) throw new Error('Não foi possível gerar o PDF.');
      const link = document.createElement('a'); link.href = URL.createObjectURL(await response.blob()); link.download = `PMOCSYS_relatorio_${type}.pdf`; link.click();
    } catch (error) { alert(error.message); }
  };
}

applyAccess();
