const cron = require('node-cron');
const { pool } = require('../config/db');
const config = require('../config/emiReminder.config');
const EmiReminderService = require('../services/emiReminder.service');

let cronTask = null;
let isExecuting = false;

/**
 * Acquire MySQL advisory lock to prevent concurrent executions across clustered instances
 */
async function acquireAdvisoryLock(connection) {
  try {
    const [rows] = await connection.query('SELECT GET_LOCK(?, 0) AS lockAcquired', [config.lockKey]);
    return rows && rows.length > 0 && rows[0].lockAcquired === 1;
  } catch (err) {
    console.warn('Advisory lock acquisition error:', err.message);
    return false;
  }
}

/**
 * Release MySQL advisory lock
 */
async function releaseAdvisoryLock(connection) {
  try {
    await connection.query('SELECT RELEASE_LOCK(?)', [config.lockKey]);
  } catch (err) {
    console.warn('Advisory lock release error:', err.message);
  }
}

/**
 * Main cron task runner with concurrency and error protection
 */
async function runReminderTask() {
  if (isExecuting) {
    console.log('⏳ EMI Reminder cron already executing in current process. Skipping overlap.');
    return;
  }

  isExecuting = true;
  let connection = null;

  try {
    connection = await pool.getConnection();
    const hasLock = await acquireAdvisoryLock(connection);

    if (!hasLock) {
      console.log('🔒 Advisory lock active on another instance. Skipping this scheduled execution.');
      return;
    }

    const summary = await EmiReminderService.processUpcomingReminders();
    if (summary.remindersSent > 0) {
      console.log(`📨 [EMI Reminder Cron] Sent ${summary.remindersSent} reminder(s) out of ${summary.loansEvaluated} active loan(s).`);
    } else {
      console.log(`ℹ️ [EMI Reminder Cron] Run finished. Reminders sent: 0 (Evaluated: ${summary.loansEvaluated}, Reason/Status: ${summary.skippedReason || 'All up to date'})`);
    }
  } catch (err) {
    console.error('❌ Error executing EMI reminder cron job:', err);
  } finally {
    if (connection) {
      await releaseAdvisoryLock(connection);
      connection.release();
    }
    isExecuting = false;
  }
}

/**
 * Start the background cron job scheduler
 */
function startEmiReminderCron() {
  if (cronTask) {
    console.log('ℹ️ EMI Reminder cron is already running.');
    return cronTask;
  }

  console.log(`⏱️ Initializing Automated EMI Reminder Cron Scheduler [${config.cronSchedule}] (Timezone: ${config.timezone})...`);

  cronTask = cron.schedule(
    config.cronSchedule,
    async () => {
      await runReminderTask();
    },
    {
      scheduled: true,
      timezone: config.timezone,
    }
  );

  console.log('✅ Automated EMI Reminder Cron Job scheduled successfully.');
  return cronTask;
}

/**
 * Stop the background cron job scheduler
 */
function stopEmiReminderCron() {
  if (cronTask) {
    cronTask.stop();
    cronTask = null;
    console.log('🛑 Automated EMI Reminder Cron Job stopped.');
  }
}

module.exports = {
  startEmiReminderCron,
  stopEmiReminderCron,
  runReminderTask,
};
