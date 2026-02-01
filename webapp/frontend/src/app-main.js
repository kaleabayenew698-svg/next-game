import { publishPending } from './services/displayService.js';
import { setText, formatWallet } from './components/ui.js';
import { initAppPage } from './pages/appPage.js';
import { initDisplayPage, showPendingHeader } from './pages/displayPage.js';

export async function init() {
  // minimal bootstrap: expose a simple API that app.js expects to have run
  try {
    window.myApp = window.myApp || {};
    window.myApp.publishPending = publishPending;
    window.myApp.setText = setText;
    window.myApp.formatWallet = formatWallet;
    // register pages
    window.myApp.pages = window.myApp.pages || {};
    window.myApp.pages.app = initAppPage;
    window.myApp.pages.display = initDisplayPage;
    window.myApp.pages.showPendingHeader = showPendingHeader;
  } catch (e) {}
}

// Auto-init when imported
init().catch(()=>{});
