const express = require('express');
const router = express.Router();
const DocumentController = require('../controllers/document.controller');
const { authenticateToken } = require('../middlewares/auth.middleware');
const { enforceUserIdOwnership } = require('../middlewares/idor.middleware');
const { documentDownloadLimiter } = require('../middlewares/rateLimiters');

// GET /api/documents/customer/:userId
router.get(
  '/customer/:userId',
  authenticateToken,
  enforceUserIdOwnership,
  documentDownloadLimiter,
  DocumentController.getByUserId
);

// GET /api/documents/stream (Secure In-Memory Binary Stream)
router.get(
  '/stream',
  authenticateToken,
  documentDownloadLimiter,
  DocumentController.streamDocument
);

module.exports = router;
