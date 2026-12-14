"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const paymentController_1 = require("../controllers/paymentController");
const authMiddleware_1 = require("../../telecaller/authMiddleware");
const router = (0, express_1.Router)();

router.get('/config', paymentController_1.getGatewayConfig);
router.get('/get-key', paymentController_1.getGatewayConfig);
router.get('/gateway-config', paymentController_1.getGatewayConfig);

router.post('/lookup', paymentController_1.lookupLoan);
router.post('/find-loan', paymentController_1.lookupLoan);
router.post('/create-order', paymentController_1.createRepaymentOrder);
router.post('/create-payment-link', paymentController_1.createPaymentLinkHandler);
router.post('/verify-order', paymentController_1.verifyRepaymentOrder);
router.post('/webhook', paymentController_1.cashfreeWebhookHandler);
router.post('/cashfree-webhook', paymentController_1.cashfreeWebhookHandler);
router.post('/razorpay-webhook', paymentController_1.razorpayWebhookHandler);
router.post('/set-waiver', authMiddleware_1.requireTelecallerAuth, paymentController_1.setWaiverHandler);
router.post('/waiver', authMiddleware_1.requireTelecallerAuth, paymentController_1.setWaiverHandler);

exports.default = router;

