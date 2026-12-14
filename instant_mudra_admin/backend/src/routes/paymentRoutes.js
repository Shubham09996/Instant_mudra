import express from 'express';
import paymentController from '../controllers/paymentController.js';
import { enforceUserIdOwnership } from '../middlewares/idorGuard.js';

const router = express.Router();

// Repayment Order creation (guarded by IDOR ownership check)
router.post('/repayment-order', enforceUserIdOwnership, paymentController.createRepaymentOrder);
router.post('/create-order', enforceUserIdOwnership, paymentController.createRepaymentOrder);

// Server-to-Server Payment Webhook (HMAC verified)
router.post('/webhook', paymentController.handleWebhook);

// Direct Payment Status Verification
router.post('/verify', paymentController.verifyPayment);

export default router;
