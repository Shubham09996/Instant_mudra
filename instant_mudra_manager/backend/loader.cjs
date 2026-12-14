/**
 * Friendly Salary Branch Manager API - Phusion Passenger CommonJS Loader
 * 
 * Why this file exists:
 * cPanel's Phusion Passenger application server uses CommonJS `require()` to boot Node.js apps.
 * Because our codebase uses ES Modules ("type": "module" in package.json), loading `app.js` directly
 * causes `ERR_REQUIRE_ESM`. This `.cjs` loader acts as a bridge by dynamically importing the ES module.
 */

(async () => {
  try {
    console.log('[Passenger Loader] Initializing Friendly Salary Branch Manager API backend...');
    await import('./src/server.js');
    console.log('[Passenger Loader] Friendly Salary Branch Manager API backend started successfully.');
  } catch (error) {
    console.error('[Passenger Loader] FATAL STARTUP ERROR:', error);
    process.exit(1);
  }
})();
