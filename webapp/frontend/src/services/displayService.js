// Service to publish/read pending selection for display overlay
export function publishPending(pending) {
  try {
    if (!pending) return;
    const raw = JSON.stringify(pending);
    try { localStorage.setItem('display_pending_selected_v1', raw); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('display:pendingLocal', { detail: pending })); } catch (e) {}
  } catch (e) {}
}

export function readPending() {
  try {
    const raw = localStorage.getItem('display_pending_selected_v1');
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return { number: Number(raw) }; }
  } catch (e) { return null; }
}

export function clearPending() {
  try { localStorage.removeItem('display_pending_selected_v1'); } catch (e) {}
}
