const { pool } = require('../config/db');

const NotificationService = {
  /**
   * Format message content for upcoming EMI reminders
   */
  formatReminderMessage({ borrowerName, amount, dueDate, daysRemaining, loanId, sequence, totalToday }) {
    const cleanName = borrowerName || 'Valued Customer';
    const formattedAmount = `₹${Number(amount).toLocaleString('en-IN')}`;
    const publicBase = (process.env.PUBLIC_SITE_URL || process.env.FRONTEND_URL || 'https://instant-mudra.onrender.com').replace(/\/+$/, '');
    const quickPayUrl = `${publicBase}/pay/${loanId}`;

    let urgencyText = `is due in ${daysRemaining} day(s) on ${dueDate}`;
    if (daysRemaining === 0) {
      urgencyText = `is DUE TODAY (${dueDate})`;
    } else if (daysRemaining === 1) {
      urgencyText = `is due TOMORROW (${dueDate})`;
    }

    const title = `EMI Reminder [${sequence}/${totalToday}]: Loan ${loanId}`;
    const text = `Dear ${cleanName}, gentle reminder (${sequence}/${totalToday}) that your Instant Mudra EMI of ${formattedAmount} for Loan Account ${loanId} ${urgencyText}. Please ensure timely payment to avoid 2% late penalty charges and maintain a healthy credit score. Pay now: ${quickPayUrl}`;

    return {
      title,
      text,
      quickPayUrl,
    };
  },

  /**
   * Dispatch EMI reminder through configured channels (SMS, WhatsApp, Email)
   */
  async sendEmiReminder({ borrowerName, borrowerPhone, borrowerEmail, amount, dueDate, daysRemaining, loanId, sequence, totalToday, channels = ['sms', 'whatsapp', 'email'] }) {
    const message = this.formatReminderMessage({
      borrowerName,
      amount,
      dueDate,
      daysRemaining,
      loanId,
      sequence,
      totalToday,
    });

    const results = {
      loanId,
      borrowerName,
      channelsDispatched: [],
      timestamp: new Date().toISOString(),
      message,
    };

    // 1. SMS Dispatch (Provider simulation / integration point)
    if (channels.includes('sms') && borrowerPhone) {
      // In production, invoke SMS gateway API here (e.g. Fast2SMS, Twilio, MSG91)
      results.channelsDispatched.push({
        channel: 'sms',
        recipient: borrowerPhone,
        status: 'DELIVERED',
      });
    }

    // 2. WhatsApp Dispatch (Provider simulation / integration point)
    if (channels.includes('whatsapp') && borrowerPhone) {
      // In production, invoke WhatsApp Business API here (e.g. Gupshup, Wati, Aisensy)
      results.channelsDispatched.push({
        channel: 'whatsapp',
        recipient: borrowerPhone,
        status: 'DELIVERED',
      });
    }

    // 3. Email Dispatch (Provider simulation / integration point)
    if (channels.includes('email') && borrowerEmail) {
      // In production, invoke Email SMTP / SendGrid here
      results.channelsDispatched.push({
        channel: 'email',
        recipient: borrowerEmail,
        status: 'DELIVERED',
      });
    }

    // 4. Record interaction in collection_interaction_logs for CRM visibility
    try {
      await pool.query(
        `INSERT INTO collection_interaction_logs (
          loan_id, borrower_name, channel, outcome, notes, officer_name, created_at
        ) VALUES (?, ?, 'bot', 'sent', ?, 'Automated EMI Reminder Bot', NOW())`,
        [
          loanId,
          borrowerName || 'Borrower',
          `Automated EMI Reminder (${sequence}/${totalToday}) sent: EMI ${amount} due in ${daysRemaining} day(s) [${dueDate}]`,
        ]
      );
    } catch (logErr) {
      // Non-blocking for collection interaction logs
      console.warn('Notice logging EMI reminder to collection_interaction_logs:', logErr.message);
    }

    return results;
  },
};

module.exports = NotificationService;
