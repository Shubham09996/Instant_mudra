import express from 'express';
import dashboardController from '../controllers/dashboardController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

// Enforce Zero-Trust Authentication Gate for all dashboard routes
router.use(authenticateToken);

// Get Dynamic Dashboard Data (Strictly Authenticated)
router.get('/', dashboardController.getDashboard);
router.get('/stats', dashboardController.getDashboard);
router.get('/drilldown', dashboardController.getDrilldown);

export default router;
