// UI helper functions (extracted from app.js)
export function setText(el, txt) {
  try { if (!el) return; el.textContent = txt; } catch (e) {}
}

export function formatWallet(w) {
  if (w === null || w === undefined || w === '') return '—';
  const n = Number(w);
  if (!Number.isFinite(n)) return String(w);
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2);
}
