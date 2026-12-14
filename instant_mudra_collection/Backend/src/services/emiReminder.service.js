const { pool } = require('../config/db');
const config = require('../config/emiReminder.config');
const EmiReminderLogModel = require('../models/emiReminderLog.model');
const NotificationService = require('./notification.service');

const EmiReminderService = {
  /**
   * Helper: Parse loan due_date into Date object in local midnight
   */
  parseDueDate(dateStr) {
    if (!dateStr) return null;
    const str = String(dateStr).trim();

    // DD-MM-YYYY or DD/MM/YYYY
    if (/^\d{1,2}[-\/]\d{1,2}[-\/]\d{4}$/.test(str)) {
      const parts = str.split(/[-\/]/);
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const year = parseInt(parts[2], 10);
      return new Date(Date.UTC(year, month, day));
    }

    // YYYY-MM-DD
    if (/^\d{4}[-\/]\d{1,2}[-\/]\d{1,2}$/.test(str)) {
      const parts = str.split(/[-\/]/);
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      return new Date(Date.UTC(year, month, day));
    }

    const parsed = new Date(str);
    if (isNaN(parsed.getTime())) return null;
    return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
  },

  /**
   * Helper: Get current date and time components in the configured timezone (Asia/Kolkata)
   */
  getNowInTimezone(tz = config.timezone) {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

    const parts = formatter.formatToParts(now);
    const obj = {};
    parts.forEach((p) => {
      obj[p.type] = p.value;
    });

    const year = parseInt(obj.year, 10);
    const month = parseInt(obj.month, 10);
    const day = parseInt(obj.day, 10);
    const hour = parseInt(obj.hour, 10);
    const minute = parseInt(obj.minute, 10);
    const second = parseInt(obj.second, 10);

    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const todayMidnightUTC = new Date(Date.UTC(year, month - 1, day));

    return {
      now,
      year,
      month,
      day,
      hour,
      minute,
      second,
      dateStr,
      todayMidnightUTC,
      minutesFromMidnight: hour * 60 + minute,
    };
  },

  /**
   * Helper: Calculate exact calendar days remaining between today and due date
   */
  calculateDaysRemaining(dueDateStr, tzNow = this.getNowInTimezone()) {
    const dueParsed = this.parseDueDate(dueDateStr);
    if (!dueParsed) return null;

    const diffMs = dueParsed.getTime() - tzNow.todayMidnightUTC.getTime();
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
    return diffDays;
  },

  /**
   * Calculate required reminders per day based on daysRemaining
   */
  getRequiredRemindersForDays(daysRemaining) {
    if (daysRemaining === 0) {
      return config.dueDayConfig.enabled ? config.dueDayConfig.remindersPerDay : 0;
    }
    if (daysRemaining >= 1 && daysRemaining <= 7) {
      if (config.frequencyMap[daysRemaining] !== undefined) {
        return config.frequencyMap[daysRemaining];
      }
      return 10 - daysRemaining;
    }
    return 0;
  },

  /**
   * Check if current time is within active reminder daytime window
   */
  isWithinReminderWindow(tzNow = this.getNowInTimezone()) {
    const { startHour, startMinute, endHour, endMinute } = config.windowConfig;
    const windowStart = startHour * 60 + startMinute;
    const windowEnd = endHour * 60 + endMinute;
    const currentMins = tzNow.minutesFromMidnight;

    return currentMins >= windowStart && currentMins <= windowEnd;
  },

  /**
   * Calculate how many reminders should have been sent by the current time
   * Reminders are evenly spaced throughout the daytime window.
   */
  calculateExpectedRemindersSoFar(totalRemindersToday, tzNow = this.getNowInTimezone()) {
    if (totalRemindersToday <= 0) return 0;

    const { startHour, startMinute, endHour, endMinute } = config.windowConfig;
    const windowStart = startHour * 60 + startMinute;
    const windowEnd = endHour * 60 + endMinute;
    const totalWindowMinutes = Math.max(1, windowEnd - windowStart);
    const currentMins = tzNow.minutesFromMidnight;

    if (currentMins < windowStart) return 0;
    if (currentMins >= windowEnd) return totalRemindersToday;

    const elapsedMinutes = currentMins - windowStart;
    // Each reminder slot is allocated equal time slice
    const slotDuration = totalWindowMinutes / totalRemindersToday;

    // e.g. For 6 reminders over 660 mins, slotDuration = 110 mins.
    // At t = 0 min -> slot 0 -> expected = 1
    // At t = 110 min -> slot 1 -> expected = 2
    const slotIndex = Math.floor(elapsedMinutes / slotDuration);
    const expected = Math.min(totalRemindersToday, slotIndex + 1);

    return Math.max(1, expected);
  },

  /**
   * Fetch all active, unpaid loans from database
   */
  async getActiveUnpaidLoans() {
    try {
      const [rows] = await pool.query(
        `SELECT id, borrower, phone, email, purpose, principal, total_repayable, total_paid,
                outstanding, due_date, next_due, next_amount, status
         FROM loan_accounts 
         WHERE status NOT IN ('Closed', 'Paid', 'Settled')
         ORDER BY id ASC`
      );
      return rows || [];
    } catch (err) {
      console.error('EmiReminderService.getActiveUnpaidLoans error:', err.message);
      return [];
    }
  },

  /**
   * Pre-validation to ensure loan is eligible for upcoming reminder
   */
  isLoanEligible(loan, daysRemaining) {
    if (!loan) return { eligible: false, reason: 'Loan not found' };

    const totalDue = Number(loan.total_repayable) || Number(loan.outstanding) || Number(loan.principal) || 0;
    const totalPaid = Number(loan.total_paid) || 0;
    const outstanding = Number(loan.outstanding) !== undefined && Number(loan.outstanding) !== null
      ? Number(loan.outstanding)
      : totalDue - totalPaid;

    const rawStatus = String(loan.status || 'Active').toLowerCase();

    // 1. Is loan already paid or closed?
    if (rawStatus === 'closed' || rawStatus === 'paid' || rawStatus === 'settled' || (totalPaid >= totalDue && totalDue > 0) || outstanding <= 0) {
      return { eligible: false, reason: 'Loan is already fully paid or closed' };
    }

    // 2. Is daysRemaining in upcoming reminder range (0 to 7)?
    if (daysRemaining === null || daysRemaining < 0 || daysRemaining > 7) {
      return { eligible: false, reason: `daysRemaining (${daysRemaining}) is outside upcoming window (0-7)` };
    }

    return { eligible: true, emiAmount: Number(loan.next_amount) || outstanding };
  },

  /**
   * Automatically check leads table and update status from 'DISBURSED' to 'COLLECTION'
   * when the loan due date arrives (due_date matches today or has passed).
   */
  async syncDueLeadsStatusToCollection(tzNow = this.getNowInTimezone()) {
    try {
      const todayMidnight = tzNow.todayMidnightUTC.getTime();
      const [loans] = await pool.query(
        "SELECT id, due_date, next_due FROM loan_accounts WHERE due_date IS NOT NULL AND LOWER(TRIM(COALESCE(status, ''))) NOT IN ('closed', 'settled', 'paid', 'completed')"
      );

      const dueLoanIdsSet = new Set();
      const futureLoanIdsSet = new Set();

      for (const loan of loans) {
        const dueDate = loan.due_date || loan.next_due;
        const dueParsed = this.parseDueDate(dueDate);
        if (dueParsed) {
          const rawId = String(loan.id);
          const cleanId = rawId.replace(/^LN-/i, '');
          const prefixedId = `LN-${cleanId}`;

          if (dueParsed.getTime() <= todayMidnight) {
            dueLoanIdsSet.add(rawId);
            dueLoanIdsSet.add(cleanId);
            dueLoanIdsSet.add(prefixedId);
          } else {
            futureLoanIdsSet.add(rawId);
            futureLoanIdsSet.add(cleanId);
            futureLoanIdsSet.add(prefixedId);
          }
        }
      }

      const dueLoanIds = Array.from(dueLoanIdsSet);
      const futureLoanIds = Array.from(futureLoanIdsSet);

      if (dueLoanIds.length > 0) {
        await pool.query(
          `UPDATE leads 
           SET status = 'COLLECTION', updated_at = NOW() 
           WHERE loan_id IN (?) AND (status = 'DISBURSED' OR status = 'Disbursed')`,
          [dueLoanIds]
        ).catch(() => {});
      }
      if (futureLoanIds.length > 0) {
        await pool.query(
          `UPDATE leads 
           SET status = 'DISBURSED', updated_at = NOW() 
           WHERE loan_id IN (?) AND (status = 'COLLECTION' OR status = 'Collection')`,
          [futureLoanIds]
        ).catch(() => {});
      }
    } catch (err) {
      console.warn('Notice syncing due leads status to collection:', err.message);
    }
  },

  /**
   * Core Engine: Evaluate and dispatch upcoming EMI reminders
   * Designed to be invoked by the 10-minute cron job or manual API trigger.
   */
  async processUpcomingReminders({ forceRun = false } = {}) {
    const tzNow = this.getNowInTimezone();
    const isWindowOpen = this.isWithinReminderWindow(tzNow);

    // Auto-sync leads table status (DISBURSED -> COLLECTION on due date)
    await this.syncDueLeadsStatusToCollection(tzNow);

    const summary = {
      executionTime: tzNow.now.toISOString(),
      dateStr: tzNow.dateStr,
      currentTimeIST: `${String(tzNow.hour).padStart(2, '0')}:${String(tzNow.minute).padStart(2, '0')}`,
      isWindowOpen,
      loansEvaluated: 0,
      remindersSent: 0,
      remindersSkipped: 0,
      details: [],
    };

    if (!isWindowOpen && !forceRun) {
      summary.skippedReason = 'Outside configured daytime reminder window (09:00 AM - 08:00 PM IST)';
      return summary;
    }

    const loans = await this.getActiveUnpaidLoans();
    summary.loansEvaluated = loans.length;

    // High-Speed Batch: Pre-fetch all reminder logs for today to eliminate N+1 database queries
    const todayLogs = await EmiReminderLogModel.getAllLogsForDate(tzNow.dateStr);
    const sentCountMap = new Map();
    const seqSet = new Set();
    todayLogs.forEach((row) => {
      const lid = String(row.loan_id).trim();
      if (row.status === 'SENT') {
        sentCountMap.set(lid, (sentCountMap.get(lid) || 0) + 1);
      }
      seqSet.add(`${lid}_${row.reminder_sequence}`);
    });

    for (const loan of loans) {
      try {
        const dueDate = loan.due_date || loan.next_due;
        const daysRemaining = this.calculateDaysRemaining(dueDate, tzNow);
        const eligibility = this.isLoanEligible(loan, daysRemaining);

        if (!eligibility.eligible) {
          summary.details.push({
            loanId: loan.id,
            borrower: loan.borrower,
            dueDate,
            daysRemaining,
            action: 'SKIPPED',
            reason: eligibility.reason,
          });
          summary.remindersSkipped++;
          continue;
        }

        const requiredRemindersToday = this.getRequiredRemindersForDays(daysRemaining);
        if (requiredRemindersToday <= 0) {
          summary.details.push({
            loanId: loan.id,
            borrower: loan.borrower,
            dueDate,
            daysRemaining,
            action: 'SKIPPED',
            reason: 'No reminders required for this day offset',
          });
          summary.remindersSkipped++;
          continue;
        }

        const loanIdStr = String(loan.id).trim();
        const alreadySentCount = sentCountMap.get(loanIdStr) || 0;
        const expectedRemindersSoFar = forceRun
          ? requiredRemindersToday
          : this.calculateExpectedRemindersSoFar(requiredRemindersToday, tzNow);

        // Check if a reminder should be sent now
        if (alreadySentCount >= requiredRemindersToday) {
          summary.details.push({
            loanId: loan.id,
            borrower: loan.borrower,
            dueDate,
            daysRemaining,
            requiredRemindersToday,
            alreadySentCount,
            action: 'SKIPPED',
            reason: `All daily reminders (${alreadySentCount}/${requiredRemindersToday}) already completed for today`,
          });
          summary.remindersSkipped++;
          continue;
        }

        if (alreadySentCount >= expectedRemindersSoFar) {
          summary.details.push({
            loanId: loan.id,
            borrower: loan.borrower,
            dueDate,
            daysRemaining,
            requiredRemindersToday,
            alreadySentCount,
            expectedRemindersSoFar,
            action: 'WAITING_FOR_NEXT_SLOT',
            reason: `Already sent ${alreadySentCount}/${expectedRemindersSoFar} reminders scheduled for current time. Next reminder will send in upcoming time slot.`,
          });
          summary.remindersSkipped++;
          continue;
        }

        // Determine next sequence
        const nextSequence = alreadySentCount + 1;

        // Idempotency check: has this sequence already been logged? (O(1) Set lookup)
        const alreadyHasSeq = seqSet.has(`${loanIdStr}_${nextSequence}`);
        if (alreadyHasSeq) {
          summary.details.push({
            loanId: loan.id,
            action: 'SKIPPED',
            reason: `Sequence ${nextSequence} already exists in database`,
          });
          summary.remindersSkipped++;
          continue;
        }

        // Dispatch Notification
        const dispatchResult = await NotificationService.sendEmiReminder({
          borrowerName: loan.borrower,
          borrowerPhone: loan.phone,
          borrowerEmail: loan.email,
          amount: eligibility.emiAmount,
          dueDate: dueDate,
          daysRemaining: daysRemaining,
          loanId: loan.id,
          sequence: nextSequence,
          totalToday: requiredRemindersToday,
          channels: config.defaultChannels,
        });

        // Save log in database
        await EmiReminderLogModel.createLog({
          loanId: loan.id,
          installmentId: null,
          borrowerName: loan.borrower,
          borrowerPhone: loan.phone,
          borrowerEmail: loan.email,
          emiAmount: eligibility.emiAmount,
          dueDate: dueDate,
          daysRemaining: daysRemaining,
          reminderDate: tzNow.dateStr,
          reminderSequence: nextSequence,
          channel: config.defaultChannels.join(','),
          status: 'SENT',
          messagePayload: dispatchResult.message,
          responsePayload: dispatchResult.channelsDispatched,
        });

        summary.remindersSent++;
        summary.details.push({
          loanId: loan.id,
          borrower: loan.borrower,
          dueDate,
          daysRemaining,
          sequence: `${nextSequence}/${requiredRemindersToday}`,
          action: 'SENT',
          amount: eligibility.emiAmount,
          channels: config.defaultChannels,
        });
      } catch (loanErr) {
        console.error(`Error processing reminder for loan ${loan.id}:`, loanErr);
        summary.details.push({
          loanId: loan.id,
          action: 'ERROR',
          error: loanErr.message,
        });
      }
    }

    return summary;
  },

  /**
   * Preview schedule for all active loans today (for monitoring / UI preview)
   */
  async previewSchedule() {
    const tzNow = this.getNowInTimezone();
    const isWindowOpen = this.isWithinReminderWindow(tzNow);
    const loans = await this.getActiveUnpaidLoans();

    // High-Speed Batch: Pre-fetch all reminder logs for today
    const todayLogs = await EmiReminderLogModel.getAllLogsForDate(tzNow.dateStr);
    const sentCountMap = new Map();
    todayLogs.forEach((row) => {
      if (row.status === 'SENT') {
        const lid = String(row.loan_id).trim();
        sentCountMap.set(lid, (sentCountMap.get(lid) || 0) + 1);
      }
    });

    const schedule = [];

    for (const loan of loans) {
      const dueDate = loan.due_date || loan.next_due;
      const daysRemaining = this.calculateDaysRemaining(dueDate, tzNow);
      const eligibility = this.isLoanEligible(loan, daysRemaining);
      const requiredRemindersToday = eligibility.eligible ? this.getRequiredRemindersForDays(daysRemaining) : 0;
      const alreadySentCount = sentCountMap.get(String(loan.id).trim()) || 0;
      const expectedRemindersSoFar = this.calculateExpectedRemindersSoFar(requiredRemindersToday, tzNow);

      schedule.push({
        loanId: loan.id,
        borrowerName: loan.borrower,
        phone: loan.phone,
        email: loan.email,
        dueDate,
        daysRemaining,
        isEligible: eligibility.eligible,
        ineligibilityReason: eligibility.reason || null,
        emiAmount: eligibility.emiAmount || loan.outstanding || loan.total_repayable,
        requiredRemindersToday,
        alreadySentToday: alreadySentCount,
        expectedRemindersSoFar,
        isDueNow: eligibility.eligible && isWindowOpen && alreadySentCount < expectedRemindersSoFar && alreadySentCount < requiredRemindersToday,
      });
    }

    return {
      timezone: config.timezone,
      currentTimeIST: `${String(tzNow.hour).padStart(2, '0')}:${String(tzNow.minute).padStart(2, '0')}`,
      dateStr: tzNow.dateStr,
      isWindowOpen,
      windowConfig: config.windowConfig,
      totalLoans: loans.length,
      schedule,
    };
  },
};

module.exports = EmiReminderService;
