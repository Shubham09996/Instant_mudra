const express = require('express');
const router = express.Router();
const repaymentController = require('../controllers/repaymentController');

router.get('/', repaymentController.getRepayments);
router.get('/schedule', repaymentController.getSchedule);
router.post('/make-payment', repaymentController.makePayment);
router.post('/create-link', repaymentController.createPaymentLink);
router.post('/webhook', repaymentController.handleCashfreeWebhook);

module.exports = router;
