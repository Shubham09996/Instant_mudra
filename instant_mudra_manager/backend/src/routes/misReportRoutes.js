import express from 'express';
import misReportController from '../controllers/misReportController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(authenticateToken);
router.get('/catalog', misReportController.getCatalog);
router.get('/preview', misReportController.previewReport);
router.get('/download', misReportController.downloadReport);
router.get('/daily-mis', misReportController.getDailyMIS);
router.get('/export', misReportController.downloadReport);

export default router;
