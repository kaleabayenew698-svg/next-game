Project frontend modules

Structure:
- src/components: UI helper functions
- src/services: small services (displayService)
- src/app-main.js: small bootstrap that wires services to window

Pages:
- src/pages/appPage.js: helpers for the main app page UI
- src/pages/displayPage.js: helpers for the display overlay

How it works:
- The original `app.js` now dynamically imports `src/app-main.js` during initialization.
- `displayService.publishPending(pending)` centralizes writing `display_pending_selected_v1` and dispatching the custom event.
