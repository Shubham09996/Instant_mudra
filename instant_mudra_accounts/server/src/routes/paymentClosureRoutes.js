const express = require('express');
const router = express.Router();
const paymentClosureController = require('../controllers/paymentClosureController');

// API 1: Process Payment (proxied to core LMS or recorded)
router.post('/process', paymentClosureController.processPayment);

// API 2: Compute closing amount required today (read-only quote)
router.get('/closing-amount', paymentClosureController.getClosingAmount);

// API 3: Foreclose & Settle (fees waived)
router.post('/foreclose/settle', paymentClosureController.forecloseSettle);

// API 4: Foreclose-Fee & Settle (fees collected)
router.post('/foreclose-fee/settle', paymentClosureController.forecloseFeeSettle);

// API 5: Waive off fees and/or interest (loan remains open)
router.post('/writeoff', paymentClosureController.waiveOff);

// API 6: Settlement break-up by transaction
router.get('/settlement', paymentClosureController.getSettlement);

// API 7: Payment history (and /history alias)
router.get('/payment_history', paymentClosureController.getPaymentHistory);
router.get('/history', paymentClosureController.getPaymentHistory);

// Status and Schedule aliases
router.get('/loan-status', paymentClosureController.getLoanStatus);
router.get('/repaymentschedule', paymentClosureController.getRepaymentSchedule);

module.exports = router;
