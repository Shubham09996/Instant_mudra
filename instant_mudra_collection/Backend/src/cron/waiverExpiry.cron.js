const cron = require('node-cron');
const WaiverService = require('../services/waiver.service');

let waiverCronTask = null;
let isExecuting = false;

/**
 * Checks for expired waivers in loan_accounts and clears them
 */
async function clearExpiredWaivers() {
  if (isExecuting) return;
  isExecuting = true;

  try {
    const affected = await WaiverService.cleanupExpiredWaivers();
    if (affected > 0) {
      console.log(`⏰ [Waiver Expiry Cron] Auto-expired and cleared ${affected} waiver(s) after 1 hour.`);
    }
  } catch (err) {
    console.warn('⚠️ [Waiver Expiry Cron] Error checking waiver expiries:', err.message);
  } finally {
    isExecuting = false;
  }
}

/**
 * Start the background cron job to check expired waivers every minute
 */
function startWaiverExpiryCron() {
  if (waiverCronTask) return waiverCronTask;

  // Run every minute
  waiverCronTask = cron.schedule('* * * * *', async () => {
    await clearExpiredWaivers();
  });

  console.log('✅ 1-Hour Waiver Expiration Cron Job started (checks every minute).');
  // Also run an immediate check on startup
  clearExpiredWaivers().catch(() => {});
  return waiverCronTask;
}

function stopWaiverExpiryCron() {
  if (waiverCronTask) {
    waiverCronTask.stop();
    waiverCronTask = null;
    console.log('🛑 Waiver Expiration Cron Job stopped.');
  }
}

module.exports = {
  startWaiverExpiryCron,
  stopWaiverExpiryCron,
  clearExpiredWaivers,
};
