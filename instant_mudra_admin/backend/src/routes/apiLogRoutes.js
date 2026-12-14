import express from 'express';
import apiLogController from '../controllers/apiLogController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(authenticateToken);

// 1. KPI Stats Summary & Module Cost Breakdown
router.get('/stats', apiLogController.getStats);
router.get('/rejected-accounts', apiLogController.getRejectedAccounts);

// 2. Service Provider Matrix
router.get('/services', apiLogController.getServiceBreakdown);

// 3. API Rate Card Catalog & Updates
router.get('/rate-card', apiLogController.getRateCard);
router.put('/rate-card', apiLogController.updateRateCard);

// 4. Record new API hit
router.post('/record', apiLogController.recordHit);

// 5. Paginated Detailed Logs List
router.get('/', apiLogController.getLogs);

// 6. Single Log Detailed Payload Inspection
router.get('/:id', apiLogController.getLogDetails);

export default router;

