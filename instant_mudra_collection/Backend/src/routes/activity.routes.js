const express = require('express');
const ActivityController = require('../controllers/activity.controller');

const router = express.Router();

// GET /api/activities - Retrieve all interaction records
router.get('/', ActivityController.getActivities);

// GET /api/activities/logs & /collection-logs - Structured collection panel audit logs
router.get('/logs', ActivityController.getCollectionLogs);
router.get('/collection-logs', ActivityController.getCollectionLogs);

// GET /api/activities/stats - Collection panel activity statistics
router.get('/stats', ActivityController.getCollectionLogStats);
router.get('/collection-stats', ActivityController.getCollectionLogStats);

// POST /api/activities - Log new interaction note into MySQL database
router.post('/', ActivityController.logActivity);
router.post('/log', ActivityController.logActivity);

// POST /api/activities/reassign-leads - Reassign leads between collection officers
router.post('/reassign-leads', ActivityController.reassignLeads);

module.exports = router;
