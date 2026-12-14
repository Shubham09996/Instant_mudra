import express from 'express';
import telecallerTrackingController from '../controllers/telecallerTrackingController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';
import { telecallerLeadLimiter } from '../middlewares/rateLimiters.js';

const router = express.Router();

router.use(telecallerLeadLimiter);
router.use(authenticateToken);

router.get('/', telecallerTrackingController.getDashboard);
router.get('/dashboard', telecallerTrackingController.getDashboard);
router.get('/live', telecallerTrackingController.getLiveMonitor);
router.get('/attendance', telecallerTrackingController.getAttendance);
router.get('/activity', telecallerTrackingController.getActivityTrail);
router.get('/summary', telecallerTrackingController.getSummary);
router.get('/active-today', telecallerTrackingController.getActiveOnDate);
router.post('/force-offline/:id', telecallerTrackingController.forceOffline);
router.post('/reconcile', telecallerTrackingController.reconcileSessions);
router.post('/heartbeat', telecallerTrackingController.heartbeat);

export default router;
