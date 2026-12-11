/* ==========================================================================
   GLOBAL SHELL CONTROLLER (View Switching, Theme Toggle, Responsive Tables)
   ========================================================================== */
new MutationObserver(() => {
  for (const c of document.querySelectorAll('.stack td:not([data-l])')) {
    let i = 0, p = c;
    while (p = p.previousElementSibling) i += p.colSpan;
    c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || '';
  }
}).observe(document, { childList: true, subtree: true });

const APP = {
  activeView: 'cpu',
  stopCpu: () => {},
  stopProc: () => {},
  redrawProcTree: () => {}
};

(function initShell() {
  const root = document.documentElement;
  const sun = document.getElementById('icon-sun');
  const moon = document.getElementById('icon-moon');

  function applyTheme(t) {
    root.setAttribute('data-theme', t);
    sun.hidden = t === 'light';
    moon.hidden = t === 'dark';
    try { localStorage.setItem('os_sim_theme_v2', t); } catch (_) {}
    if (APP.activeView === 'proc') APP.redrawProcTree();
  }

  let saved = 'light';
  try { saved = localStorage.getItem('os_sim_theme_v2') || 'light'; } catch (_) {}
  applyTheme(saved === 'dark' ? 'dark' : 'light');

  document.getElementById('theme-toggle').addEventListener('click', () => {
    applyTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });

  function switchView(view) {
    if (view !== 'cpu' && view !== 'proc') view = 'cpu';
    APP.stopCpu();
    APP.stopProc();
    APP.activeView = view;
    document.getElementById('view-cpu').hidden = view !== 'cpu';
    document.getElementById('view-proc').hidden = view !== 'proc';
    document.getElementById('nav-cpu').setAttribute('aria-selected', String(view === 'cpu'));
    document.getElementById('nav-proc').setAttribute('aria-selected', String(view === 'proc'));
    if (view === 'proc') requestAnimationFrame(() => APP.redrawProcTree());
  }

  document.getElementById('app-switcher').addEventListener('click', e => {
    const btn = e.target.closest('[data-view]');
    if (btn) switchView(btn.dataset.view);
  });
})();
