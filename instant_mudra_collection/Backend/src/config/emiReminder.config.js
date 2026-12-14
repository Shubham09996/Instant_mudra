/**
 * Centralized Configuration for Upcoming EMI Reminders
 * 
 * Rules:
 * - 7 days remaining -> 3 reminders/day
 * - 6 days remaining -> 4 reminders/day
 * - 5 days remaining -> 5 reminders/day
 * - 4 days remaining -> 6 reminders/day
 * - 3 days remaining -> 7 reminders/day
 * - 2 days remaining -> 8 reminders/day
 * - 1 day remaining -> 9 reminders/day
 * - 0 days remaining (due today) -> Configurable separate rule
 */

module.exports = {
  // Mapping of daysRemaining (1 to 7) to number of reminders required per day
  frequencyMap: {
    7: 3,
    6: 4,
    5: 5,
    4: 6,
    3: 7,
    2: 8,
    1: 9,
  },

  // Separate rule for EMI due today (0 days remaining)
  dueDayConfig: {
    enabled: true,
    remindersPerDay: 10,
  },

  // Active daytime business window in configured timezone
  // Reminders for a day are evenly distributed within this time window
  windowConfig: {
    startHour: 9,    // 09:00 AM
    startMinute: 0,
    endHour: 20,     // 08:00 PM (20:00)
    endMinute: 0,
  },

  // Cron schedule expression (runs every 10 minutes by default)
  cronSchedule: process.env.EMI_REMINDER_CRON || '*/10 * * * *',

  // Application Timezone
  timezone: process.env.APP_TIMEZONE || 'Asia/Kolkata',

  // Active notification channels
  defaultChannels: ['sms', 'whatsapp', 'email'],

  // Advisory lock name in MySQL to prevent overlapping executions
  lockKey: 'friendly_salary_emi_reminder_cron_lock',
};
