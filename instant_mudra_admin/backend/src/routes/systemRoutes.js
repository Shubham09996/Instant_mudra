import express from 'express';
import systemController from '../controllers/systemController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(authenticateToken);

router.get('/products', systemController.getProducts);
router.get('/workflow', systemController.getWorkflow);
router.get('/integrations', systemController.getIntegrations);
router.post('/integrations/test/:id', systemController.testIntegration);
router.get('/security', systemController.getSecurity);
router.get('/settings', systemController.getSettings);
router.get('/reports/catalog', systemController.getReportsCatalog);
router.get('/reports/preview/:reportType', systemController.getReportPreview);
router.get('/reports/export/:reportType', systemController.exportReport);

export default router;

