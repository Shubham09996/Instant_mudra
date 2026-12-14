import express from 'express';
import documentController from '../controllers/documentController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';
import { documentDownloadLimiter } from '../middlewares/rateLimiters.js';

const router = express.Router();

router.use(authenticateToken);
router.use(documentDownloadLimiter);

router.get('/', documentController.getDocuments);
router.get('/file/:filename', documentController.streamFile);
router.get('/stream/:filename', documentController.streamFile);
router.get('/file/:subfolder/:filename', documentController.streamFile);
router.get('/stream/:subfolder/:filename', documentController.streamFile);
router.get('/stream', (req, res) => {
  if (req.query.filename || req.query.file || req.query.url) {
    return documentController.streamFile(req, res);
  }
  return documentController.streamDocument(req, res);
});
router.patch('/:id/status', documentController.updateStatus);
router.put('/:id/verify', documentController.updateStatus);
router.patch('/:id/password', documentController.updatePassword);
router.put('/:id/password', documentController.updatePassword);
router.post('/:id/password', documentController.updatePassword);

export default router;
