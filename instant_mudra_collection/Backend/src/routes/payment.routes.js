const express = require('express');
const PaymentController = require('../controllers/payment.controller');

const router = express.Router();

// Generate dynamic payment closure / settlement link
router.post('/razorpay/create-link', PaymentController.createRazorpayPaymentLink);
router.post('/create-link', PaymentController.createPaymentLink);
router.post('/cashfree/create-link', PaymentController.createPaymentLink);

// Active Razorpay Webhook endpoints (/RZHOOK/)
router.post('/razorpay/webhook', PaymentController.handleRazorpayWebhook);
router.post('/rzhook', PaymentController.handleRazorpayWebhook);

// Cashfree & Unified Webhook endpoints (/CFHOOK/)
router.post('/cashfree/webhook', PaymentController.handleCashfreeWebhook);
router.post('/cfhook', PaymentController.handleCashfreeWebhook);
router.post('/webhook', PaymentController.handleUnifiedWebhook);
router.post('/unified-webhook', PaymentController.handleUnifiedWebhook);

// Serve Hosted Payment Gateway Page
router.get('/pay/:linkId', PaymentController.renderPaymentGatewayPage);

// Time-Limited Loan Waiver & One-Time Settlement (OTS) Endpoints
router.post('/waiver/apply-link', PaymentController.applyWaiverAndCreateLink);
router.get('/waiver/status/:loanId', PaymentController.getWaiverStatus);
router.post('/waiver/cleanup-expired', PaymentController.cleanupExpiredWaivers);

// Process checkout payment
router.post('/process-checkout', PaymentController.processCheckout);

module.exports = router;

