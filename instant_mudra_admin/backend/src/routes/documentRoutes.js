import express from 'express';
import documentController from '../controllers/documentController.js';
import { protectStaticDocs } from '../middlewares/documentGuard.js';
import { documentDownloadLimiter } from '../middlewares/rateLimiters.js';
import { authenticateToken, requireAdmin } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/', authenticateToken, requireAdmin, documentController.getDocuments);
router.get('/file/:filename', documentDownloadLimiter, protectStaticDocs, documentController.streamFile);
router.get('/stream/:filename', documentDownloadLimiter, protectStaticDocs, documentController.streamFile);
router.get('/file/:subfolder/:filename', documentDownloadLimiter, protectStaticDocs, documentController.streamFile);
router.get('/stream/:subfolder/:filename', documentDownloadLimiter, protectStaticDocs, documentController.streamFile);
router.patch('/:id/status', authenticateToken, requireAdmin, documentController.updateStatus);
router.put('/:id/verify', authenticateToken, requireAdmin, documentController.updateStatus);
router.patch('/:id/password', authenticateToken, requireAdmin, documentController.updatePassword);
router.put('/:id/password', authenticateToken, requireAdmin, documentController.updatePassword);
router.post('/:id/password', authenticateToken, requireAdmin, documentController.updatePassword);

export default router;
