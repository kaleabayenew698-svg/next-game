// Lightweight bootstrap loader — import the full app module under src/app/
(async function bootstrap() {
  try {
    await import('./src/app/fullApp.js');
  } catch (e) {
    console.error('Failed to load app module:', e);
  }
})();
