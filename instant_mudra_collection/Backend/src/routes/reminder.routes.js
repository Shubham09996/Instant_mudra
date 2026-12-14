const express = require('express');
const router = express.Router();
const ReminderController = require('../controllers/reminder.controller');
const { authenticateToken } = require('../middlewares/auth.middleware');

// POST /api/reminders/trigger - Trigger processing on-demand
router.post('/trigger', authenticateToken, ReminderController.triggerReminders);

// GET /api/reminders/preview - Preview reminder schedule
router.get('/preview', authenticateToken, ReminderController.previewSchedule);

// GET /api/reminders/logs - Fetch reminder history logs
router.get('/logs', authenticateToken, ReminderController.getReminderLogs);

module.exports = router;
