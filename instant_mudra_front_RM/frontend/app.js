// Friendly Salary Frontend Entry Point (cPanel / Phusion Passenger & Standalone Mode)
import server from './server.mjs';

// When running in Phusion Passenger or standalone mode, server.mjs manages the listener binding.
// In standalone mode where server wasn't started yet:
const isPassenger = 
  typeof PhusionPassenger !== 'undefined' || 
  (typeof global !== 'undefined' && typeof global.PhusionPassenger !== 'undefined') ||
  Boolean(process.env.PASSENGER_APP_ENV) || 
  Boolean(process.env.PASSENGER_BASE_URI) || 
  process.env.PORT === 'passenger' ||
  Boolean(process.env.NODE_PATH && process.env.NODE_PATH.includes('passenger')) ||
  (typeof __dirname !== 'undefined' && (__dirname.includes('/home/') || __dirname.includes('public_html'))) ||
  process.cwd().includes('public_html') ||
  process.env.USER === 'friendlysalary';

if (typeof PhusionPassenger !== 'undefined') {
  try { PhusionPassenger.configure({ autoInstall: false }); } catch (_) {}
}

if (!server.listening && process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  const target = isPassenger ? 'passenger' : (process.env.PORT || 3000);
  try {
    server.listen(target, () => {
      console.log(`🚀 Friendly Salary Frontend running in ${isPassenger ? 'Phusion Passenger' : 'standalone'} mode`);
    });
  } catch (err) {
    console.warn('[Frontend Listen Note]', err.message);
  }
}

export default server;
