(() => {
  const currentVersion = window.PMOC_WEB_VERSION;
  if (currentVersion) {
    const checkVersion = async () => {
      if (document.hidden) return;
      try {
        const response = await fetch('./version', { cache: 'no-store' });
        if (!response.ok || (await response.text()) === currentVersion) return;
        const editing = [...document.forms].some((form) => [...form.elements].some((field) => {
          if (field.disabled || !field.matches?.('input:not([type="hidden"]), textarea, select')) return false;
          if (field instanceof HTMLSelectElement) {
            const original = [...field.options].findIndex((option) => option.defaultSelected);
            return field.selectedIndex !== Math.max(0, original);
          }
          if (field instanceof HTMLInputElement && ['checkbox', 'radio'].includes(field.type)) return field.checked !== field.defaultChecked;
          return field.value !== field.defaultValue;
        }));
        if (!editing) window.location.reload();
      } catch {}
    };
    setInterval(checkVersion, 60_000);
    document.addEventListener('visibilitychange', checkVersion);
  }
  const header = document.querySelector('header.topbar, header.top');
  if (!header) return;

  const links = [
    ['Opera\u00e7\u00e3o', './dashboard.html', 'Vis\u00e3o geral'],
    ['Opera\u00e7\u00e3o', './ordens-servico-mockup.html', 'Ordens de servi\u00e7o'],
    ['Opera\u00e7\u00e3o', './agenda.html', 'Agenda operacional'],
    ['Opera\u00e7\u00e3o', './avaliacoes-salas.html', 'Avalia\u00e7\u00f5es de salas'],
    ['Gest\u00e3o', './relatorios.html', 'Relat\u00f3rios'],
    ['Gest\u00e3o', './pmoc.html', 'PMOC'],
    ['Gest\u00e3o', './pagamentos.html', 'Financeiro'],
    ['Configura\u00e7\u00e3o', './empresas.html', 'Documentos'],
    ['Configura\u00e7\u00e3o', './equipamentos.html', 'Equipamentos'],
    ['Configura\u00e7\u00e3o', './unidades.html', 'Unidades'],
    ['Configura\u00e7\u00e3o', './equipes.html', 'Equipes'],
    ['Configura\u00e7\u00e3o', './usuarios.html', 'Administrativo', true]
  ];
  const icons = {
    'dashboard.html': '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
    'equipamentos.html': '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h6M9 11h6M9 15h6"/>',
    'unidades.html': '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 9v2m6-2v2m-6 4v2m6-2v2"/>',
    'ordens-servico-mockup.html': '<path d="M8 4H6a2 2 0 0 0-2 2v14h16V6a2 2 0 0 0-2-2h-2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M8 11h8M8 15h5"/>',
    'agenda.html': '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    'equipes.html': '<circle cx="9" cy="8" r="3"/><path d="M3 20c.4-3.2 2.4-5 6-5s5.6 1.8 6 5M16 5a3 3 0 0 1 0 6M17 15c2.4.5 3.7 2.1 4 5"/>',
    'avaliacoes-salas.html': '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m7 12 3 3 7-7"/>',
    'empresas.html': '<path d="M4 21V5l8-3v19M12 8h8v13M8 7v1m0 4v1m0 4v1m8-5v1m0 4v1M2 21h20"/>',
    'pmoc.html': '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/><path d="m9 12 2 2 4-4"/>',
    'relatorios.html': '<path d="M4 19V9m6 10V5m6 14v-7m5 7V3"/>',
    'pagamentos.html': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18m-14 5h4"/>',
    'usuarios.html': '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.2-7 8-7s8 3 8 7"/>'
  };
  const activePage = location.pathname.split('/').pop() || 'dashboard.html';
  let sessionUser = null;
  try { sessionUser = JSON.parse(localStorage.getItem('pmocsys_user') || 'null'); } catch {}
  const permittedPages = {
    admin: links.map((link) => link[1].slice(2)),
    admin_technical: links.map((link) => link[1].slice(2)).filter((page) => !['empresas.html', 'usuarios.html', 'pagamentos.html'].includes(page)),
    admin_financial: links.map((link) => link[1].slice(2)).filter((page) => !['empresas.html', 'usuarios.html', 'pagamentos.html', 'pmoc.html'].includes(page))
  }[sessionUser?.role] || [];
  const nav = header.querySelector('nav');
  const user = header.querySelector('.user');
  if (!nav) return;

  nav.className = header.classList.contains('top') ? 'nav' : 'topnav';
  nav.setAttribute('aria-label', 'Navegação principal');
  nav.replaceChildren();
  let group;
  links.filter((link) => permittedPages.includes(link[1].slice(2))).forEach(([section, href, label, adminOnly]) => {
    if (section !== group) {
      group = section;
      const heading = document.createElement('span');
      heading.className = 'nav-group';
      heading.dataset.group = { 'Opera\u00e7\u00e3o': 'operation', 'Gest\u00e3o': 'management', 'Configura\u00e7\u00e3o': 'configuration' }[section];
      heading.textContent = section;
      nav.append(heading);
    }
    const link = document.createElement('a');
    link.href = href;
    link.textContent = label;
    link.classList.toggle('active', activePage === href.slice(2));
    if (activePage === href.slice(2)) link.setAttribute('aria-current', 'page');
    if (adminOnly) link.dataset.adminOnly = '';
    const icon = document.createElement('span');
    icon.className = 'nav-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = `<svg viewBox="0 0 24 24">${icons[href.slice(2)]}</svg>`;
    link.prepend(icon);
    nav.append(link);
  });

  const toggle = header.querySelector('.menu-toggle') || document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'menu-toggle';
  toggle.setAttribute('aria-label', 'Abrir menu');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.innerHTML = '<span></span><span></span><span></span>';
  // access.js já controla o botão compartilhado quando ele existe.
  if (!toggle.dataset.menuToggle) {
    toggle.dataset.menuToggle = 'true';
    toggle.addEventListener('click', () => {
      const open = header.classList.toggle('menu-open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    });
  }
  if (!toggle.isConnected) header.insertBefore(toggle, nav);
  header.classList.add('app-sidebar');
  if (user) {
    user.classList.add('sidebar-user');
    if (!user.querySelector('.user-icon')) {
      const icon = document.createElement('span');
      icon.className = 'user-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 20c.7-3.5 3.2-5.5 7.5-5.5s6.8 2 7.5 5.5"/></svg>';
      user.prepend(icon);
    }
  }
})();
