const express = require('express');
const router = express.Router();
const disbursalController = require('../controllers/disbursalController');

// List disbursals & summary
router.get('/', disbursalController.getDisbursals);

// Completed disbursals
router.get('/completed', disbursalController.getCompletedDisbursals);

// Juspay Gateway Configuration & Connectivity status
router.get('/juspay/config', disbursalController.getJuspayConfig);

// Juspay Order Status Check
router.get('/juspay/status/:orderId', disbursalController.checkJuspayOrderStatus);

// Juspay Webhook receiver
router.post('/juspay/webhook', disbursalController.handleJuspayWebhook);

// Export CSV report
router.get('/export', disbursalController.exportDisbursalReport);

// Credit & FCU Approved CAM Details and Bank Account Preview
router.get('/:id/cam-preview', disbursalController.getCamAndBankPreview);

// Automated loan disbursal payout via Juspay API
router.post('/:id/juspay-pay', disbursalController.payViaJuspay);

// Update status to Transferred
router.patch('/:id/mark-transferred', disbursalController.markTransferred);

// Submit manual UTR
router.post('/:id/submit-utr', disbursalController.submitUTR);

// Finalise batch
router.post('/batch-finalise', disbursalController.finaliseBatch);

module.exports = router;
