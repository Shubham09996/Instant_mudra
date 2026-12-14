import express from 'express';
import { staffLoginActivityController } from '../controllers/staffLoginActivityController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

// All staff login activity routes require authenticated admin/staff access
router.use(authenticateToken);

// 1. Fetch filtered staff login activities with stats
router.get('/', staffLoginActivityController.getLoginActivities);
router.get('/activities', staffLoginActivityController.getLoginActivities);

// 2. Fetch distinct staff list for dropdown filtering
router.get('/staff-list', staffLoginActivityController.getStaffDropdown);

// 3. Export CSV audit log
router.get('/export-csv', staffLoginActivityController.exportCsv);

// 4. Heartbeat ping
router.post('/heartbeat', staffLoginActivityController.heartbeat);

export default router;
