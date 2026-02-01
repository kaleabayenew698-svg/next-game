// Page wrapper for display page — import the component to register global `window.__display` API
import '../../components/display.js';

export function showDisplay() {
  if (window.__display && typeof window.__display.show === 'function') window.__display.show();
}
