/**
 * Friendly Salary Branch Manager API - Phusion Passenger CommonJS Loader (app.cjs alias)
 */
(async () => {
  try {
    console.log('[Passenger Loader: app.cjs] Initializing Friendly Salary Branch Manager API backend...');
    await import('./src/server.js');
    console.log('[Passenger Loader: app.cjs] Friendly Salary Branch Manager API backend started successfully.');
  } catch (error) {
    console.error('[Passenger Loader: app.cjs] FATAL STARTUP ERROR:', error);
    process.exit(1);
  }
})();
