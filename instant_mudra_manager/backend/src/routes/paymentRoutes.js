import express from 'express';
import paymentController from '../controllers/paymentController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.post('/create-order', authenticateToken, paymentController.createRepaymentOrder);
router.post('/create-repayment-order', authenticateToken, paymentController.createRepaymentOrder);
router.post('/verify', authenticateToken, paymentController.verifyRepaymentOrder);
router.post('/verify-order', authenticateToken, paymentController.verifyRepaymentOrder);
router.post('/webhook', paymentController.handleWebhook);

export default router;
