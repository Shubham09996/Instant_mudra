import express from 'express';
import dashboardController from '../controllers/dashboardController.js';
import { authenticateToken, requireAdmin, requireAdminOrMis } from '../middlewares/authMiddleware.js';
import { customerOnboardingLimiter } from '../middlewares/rateLimiters.js';

const router = express.Router();

router.use(customerOnboardingLimiter);

// Get Dynamic Dashboard Data
router.get('/', authenticateToken, requireAdminOrMis, dashboardController.getDashboard);
router.get('/public', authenticateToken, requireAdminOrMis, dashboardController.getDashboard);
router.get('/drilldown', authenticateToken, requireAdmin, dashboardController.getDrilldown);

// Live Real-Time Action Tracker (Panel Holds, Due Follow-ups & Customer Document Requests)
router.get('/live-tracker', authenticateToken, requireAdmin, dashboardController.getLiveTracker);
router.post('/live-tracker/followup', authenticateToken, requireAdmin, dashboardController.updateFollowup);
router.post('/live-tracker/hold', authenticateToken, requireAdmin, dashboardController.updateHold);

export default router;
