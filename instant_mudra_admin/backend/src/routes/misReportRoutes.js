import express from 'express';
import misReportController from '../controllers/misReportController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';
import { documentDownloadLimiter, telecallerLeadLimiter } from '../middlewares/rateLimiters.js';

const router = express.Router();

router.use(authenticateToken);

router.get('/catalog', telecallerLeadLimiter, misReportController.getCatalog);
router.get('/preview', telecallerLeadLimiter, misReportController.previewReport);
router.get('/daily-mis', telecallerLeadLimiter, misReportController.getDailyMIS);
router.get('/universal-search', telecallerLeadLimiter, misReportController.universalSearch);
router.get('/lead-profile/:id', telecallerLeadLimiter, misReportController.getLeadProfile360);
router.get('/download', documentDownloadLimiter, misReportController.downloadReport);
router.get('/export', documentDownloadLimiter, misReportController.downloadReport);

export default router;

