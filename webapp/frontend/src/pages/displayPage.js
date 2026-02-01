// Display page module: helpers for the full-screen display overlay
export function initDisplayPage(opts = {}) {
  try {
    console.log('displayPage: init', opts);
  } catch (e) {}
}

export function showPendingHeader(number, user) {
  try {
    const el = document.getElementById('display-selected-number');
    if (!el) return;
    let label = `Selected: ${number}`;
    if (user && (user.first_name || user.last_name || user.username)) {
      const userLabel = `${user.first_name || ''} ${user.last_name || ''}`.trim() || (user.username ? `@${user.username}` : '');
      label = `${label} — ${userLabel}`;
    }
    el.textContent = label;
  } catch (e) {}
}
