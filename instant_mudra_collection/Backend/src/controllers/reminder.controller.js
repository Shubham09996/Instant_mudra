const EmiReminderService = require('../services/emiReminder.service');
const EmiReminderLogModel = require('../models/emiReminderLog.model');

const ReminderController = {
  /**
   * POST /api/reminders/trigger
   * Manually trigger the EMI reminder processing job (for testing or manual execution)
   */
  async triggerReminders(req, res) {
    try {
      const forceRun = req.body && Boolean(req.body.forceRun);
      const result = await EmiReminderService.processUpcomingReminders({ forceRun });

      return res.status(200).json({
        success: true,
        message: 'Upcoming EMI reminder engine executed successfully.',
        data: result,
      });
    } catch (error) {
      console.error('Error triggering EMI reminders:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to process upcoming EMI reminders.',
        error: error.message,
      });
    }
  },

  /**
   * GET /api/reminders/preview
   * Previews upcoming loans, calculated days remaining, and reminder schedule for today
   */
  async previewSchedule(req, res) {
    try {
      const preview = await EmiReminderService.previewSchedule();
      return res.status(200).json({
        success: true,
        data: preview,
      });
    } catch (error) {
      console.error('Error previewing EMI reminder schedule:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to generate reminder schedule preview.',
        error: error.message,
      });
    }
  },

  /**
   * GET /api/reminders/logs
   * Retrieve historical EMI reminder dispatch logs
   */
  async getReminderLogs(req, res) {
    try {
      const { loanId, dateStr, status, limit, offset } = req.query;
      const result = await EmiReminderLogModel.getLogs({
        loanId,
        dateStr,
        status,
        limit: limit ? parseInt(limit, 10) : 50,
        offset: offset ? parseInt(offset, 10) : 0,
      });

      return res.status(200).json({
        success: true,
        data: result.logs,
        pagination: {
          total: result.total,
          limit: limit ? parseInt(limit, 10) : 50,
          offset: offset ? parseInt(offset, 10) : 0,
        },
      });
    } catch (error) {
      console.error('Error retrieving EMI reminder logs:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve reminder logs.',
        error: error.message,
      });
    }
  },
};

module.exports = ReminderController;
