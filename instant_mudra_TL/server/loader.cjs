/**
 * Friendly Salary Team Leader API - Phusion Passenger CommonJS Loader
 */
(async () => {
  try {
    console.log('[Passenger Loader] Initializing Friendly Salary TL API backend...');
    await import('./dist/index.js');
    console.log('[Passenger Loader] Friendly Salary TL API backend started successfully.');
  } catch (error) {
    console.error('[Passenger Loader] FATAL STARTUP ERROR:', error);
    process.exit(1);
  }
})();
