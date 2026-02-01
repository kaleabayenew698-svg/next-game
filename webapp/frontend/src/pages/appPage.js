// App page module: contains app-specific UI helpers and lifecycle
export function initAppPage(opts = {}) {
  try {
    console.log('appPage: init', opts);
  } catch (e) {}
}

export function renderAppSnapshot(state) {
  try {
    // lightweight snapshot renderer for the main app page
    // state: { selected, wallet, username }
    const infoEl = document.getElementById('info');
    if (infoEl && state) infoEl.textContent = `User: ${state.username || '—'} — Selected: ${state.selected || '—'}`;
  } catch (e) {}
}
