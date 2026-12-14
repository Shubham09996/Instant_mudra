const express = require('express');
const router = express.Router();
const settlementController = require('../controllers/settlement.controller');

router.post('/send-email', settlementController.sendSettlementEmail);
router.get('/download-pdf/:loanId', settlementController.downloadSettlementPdf);
router.post('/apply-waiver', settlementController.applyWaiver);
router.get('/waiver-status/:loanId', settlementController.getWaiverStatus);

module.exports = router;
