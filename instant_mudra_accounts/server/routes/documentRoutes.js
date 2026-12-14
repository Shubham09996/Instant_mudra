const express = require('express');
const router = express.Router();
const documentController = require('../controllers/documentController');

router.get('/', documentController.getDocuments);
router.get('/proxy', documentController.proxyDocument);
router.get('/:id/view', documentController.viewDocument);
router.get('/:id/download', documentController.downloadDocument);

module.exports = router;
