/* Bootstrap & global event wiring for the ZhKas Liquid demo preview. */

function initApp() {
  applyTheme();
  renderApp();
  initLiquidGlass();

  // Global action delegation (works for phone UI and the desktop brief)
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    if (action === 'replay-intro') {
      const screen = $('#screen');
      if (screen) screen.scrollTop = 0;
      renderApp();
      showToast('Animasi masuk diputar ulang');
      return;
    }
    handleAction(action, el);
  });

  // Live search in activity screen
  document.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'txSearch') {
      state.search = e.target.value;
      updateActivityList();
    }
  });

  // Esc = back
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') goBack();
  });

  // Foldable device switch
  $$('.dev-btn').forEach((btn) => {
    btn.addEventListener('click', () => setDevice(btn.dataset.device));
  });

  // Keep dock/layout in sync when the window or phone frame resizes
  const onResize = () => { syncFoldLayout(); positionDockLiquid(); };
  window.addEventListener('resize', onResize);
  if (typeof ResizeObserver !== 'undefined') {
    const screen = $('#phoneScreen');
    if (screen) new ResizeObserver(onResize).observe(screen);
  }

  // Initial fold layout (phone frame is standard by default)
  const phone = $('#phone');
  if (phone && !phone.dataset.device) phone.dataset.device = 'phone';
  syncFoldLayout();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
