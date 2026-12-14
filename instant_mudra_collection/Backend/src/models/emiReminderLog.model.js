const { pool } = require('../config/db');

const EmiReminderLogModel = {
  /**
   * Count how many reminders have already been sent for a specific loan on a given date (YYYY-MM-DD)
   */
  async getTodaySentCount(loanId, dateStr) {
    try {
      const [rows] = await pool.query(
        `SELECT COUNT(*) AS count 
         FROM emi_reminder_logs 
         WHERE loan_id = ? AND reminder_date = ? AND status = 'SENT'`,
        [loanId, dateStr]
      );
      return rows && rows.length > 0 ? Number(rows[0].count) || 0 : 0;
    } catch (err) {
      console.warn('EmiReminderLogModel.getTodaySentCount warning:', err.message);
      return 0;
    }
  },

  /**
   * Retrieve all reminder logs for a specific loan on a given date
   */
  async getTodayLogs(loanId, dateStr) {
    try {
      const [rows] = await pool.query(
        `SELECT * 
         FROM emi_reminder_logs 
         WHERE loan_id = ? AND reminder_date = ? 
         ORDER BY reminder_sequence ASC`,
        [loanId, dateStr]
      );
      return rows || [];
    } catch (err) {
      console.warn('EmiReminderLogModel.getTodayLogs warning:', err.message);
      return [];
    }
  },

  /**
   * Check if a specific sequence has already been recorded for this loan and date
   */
  async hasReminderSequence(loanId, dateStr, sequence) {
    try {
      const [rows] = await pool.query(
        `SELECT id FROM emi_reminder_logs 
         WHERE loan_id = ? AND reminder_date = ? AND reminder_sequence = ? 
         LIMIT 1`,
        [loanId, dateStr, sequence]
      );
      return rows && rows.length > 0;
    } catch (err) {
      console.warn('EmiReminderLogModel.hasReminderSequence warning:', err.message);
      return false;
    }
  },

  /**
   * High-Performance Batch: Fetch all reminder logs for a given date in one query
   * Eliminates N+1 loop queries across all loans
   */
  async getAllLogsForDate(dateStr) {
    try {
      const [rows] = await pool.query(
        `SELECT loan_id, reminder_sequence, status 
         FROM emi_reminder_logs 
         WHERE reminder_date = ?`,
        [dateStr]
      );
      return rows || [];
    } catch (err) {
      console.warn('EmiReminderLogModel.getAllLogsForDate warning:', err.message);
      return [];
    }
  },

  /**
   * Insert a new reminder log atomically with idempotency protection
   */
  async createLog(data) {
    const {
      loanId,
      installmentId,
      borrowerName,
      borrowerPhone,
      borrowerEmail,
      emiAmount,
      dueDate,
      daysRemaining,
      reminderDate,
      reminderSequence,
      channel = 'sms',
      status = 'SENT',
      messagePayload = null,
      responsePayload = null,
    } = data;

    try {
      const [result] = await pool.query(
        `INSERT INTO emi_reminder_logs (
          loan_id, installment_id, borrower_name, borrower_phone, borrower_email,
          emi_amount, due_date, days_remaining, reminder_date, reminder_sequence,
          channel, status, message_payload, response_payload, sent_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
        ON DUPLICATE KEY UPDATE 
          status = VALUES(status), 
          updated_at = NOW()`,
        [
          loanId,
          installmentId || null,
          borrowerName || null,
          borrowerPhone || null,
          borrowerEmail || null,
          Number(emiAmount) || 0.0,
          dueDate,
          daysRemaining,
          reminderDate,
          reminderSequence,
          channel,
          status,
          messagePayload ? JSON.stringify(messagePayload) : null,
          responsePayload ? JSON.stringify(responsePayload) : null,
        ]
      );
      return result.insertId || null;
    } catch (err) {
      console.error('EmiReminderLogModel.createLog error:', err.message);
      throw err;
    }
  },

  /**
   * Query recent reminder logs with optional filters
   */
  async getLogs({ loanId, dateStr, status, limit = 50, offset = 0 } = {}) {
    try {
      const conditions = [];
      const params = [];

      if (loanId) {
        conditions.push('loan_id = ?');
        params.push(loanId);
      }
      if (dateStr) {
        conditions.push('reminder_date = ?');
        params.push(dateStr);
      }
      if (status) {
        conditions.push('status = ?');
        params.push(status);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      const [rows] = await pool.query(
        `SELECT * 
         FROM emi_reminder_logs 
         ${whereClause} 
         ORDER BY sent_at DESC 
         LIMIT ? OFFSET ?`,
        [...params, Number(limit), Number(offset)]
      );

      const [countResult] = await pool.query(
        `SELECT COUNT(*) AS total FROM emi_reminder_logs ${whereClause}`,
        params
      );

      return {
        total: countResult && countResult[0] ? Number(countResult[0].total) : 0,
        logs: rows || [],
      };
    } catch (err) {
      console.warn('EmiReminderLogModel.getLogs warning:', err.message);
      return { total: 0, logs: [] };
    }
  },
};

module.exports = EmiReminderLogModel;
