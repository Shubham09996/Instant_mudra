import { Router } from 'express';
import { authenticateToken } from '../middleware/authMiddleware.js';
import { PaymentGatewayService } from '../services/paymentService.js';
const router = Router();
/**
 * POST /api/payments/create-order
 * Initiates repayment order with strict ownership validation (Layer 7 & Layer 9)
 */
router.post('/create-order', authenticateToken, async (req, res) => {
    try {
        const { userId, loanId, amount } = req.body;
        const authUser = req.user || req.staffUser;
        if (!userId || !amount) {
            return res.status(400).json({
                status: 'error',
                message: 'userId and amount are required.',
            });
        }
        // LAYER 7 & 9: Authenticated caller ownership check
        const userRole = String(authUser?.role || authUser?.dbRole || '').toLowerCase();
        const isElevated = ['admin', 'superadmin', 'underwriter', 'credit_manager'].some((r) => userRole.includes(r));
        if (String(authUser?.id) !== String(userId) && !isElevated) {
            return res.status(403).json({
                status: 'error',
                code: 'IDOR_ACCESS_DENIED',
                message: 'Access Denied: You do not have permission to create an order for another applicant.',
            });
        }
        // Generate secure order ID
        const orderId = `ORD_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
        return res.status(200).json({
            status: 'success',
            orderId,
            amount: Number(amount),
            currency: 'INR',
            userId,
            loanId: loanId || null,
        });
    }
    catch (err) {
        return res.status(500).json({
            status: 'error',
            message: err.message || 'Error creating order.',
        });
    }
});
/**
 * POST /api/payments/verify
 * Confirms payment with elimination of client bypass flags (Layer 9)
 */
router.post('/verify', async (req, res) => {
    try {
        const { orderId, forceSuccess, bypass } = req.body;
        if (!orderId) {
            return res.status(400).json({
                status: 'error',
                message: 'orderId is required.',
            });
        }
        // If client attempts to inject forceSuccess or bypass without gateway verification
        if (forceSuccess === true || bypass === true) {
            return res.status(400).json({
                status: 'error',
                code: 'CLIENT_BYPASS_PROHIBITED',
                message: 'Client bypass flags (forceSuccess) are strictly prohibited. Payment status must be verified by the gateway.',
                paid: false,
            });
        }
        // Directly query gateway for ground truth
        const verifiedOrder = await PaymentGatewayService.fetchVerifiedGatewayOrderStatus(orderId);
        const settlement = await PaymentGatewayService.processPaymentConfirmation({
            orderId,
            gatewayStatus: verifiedOrder.orderStatus,
            amount: verifiedOrder.orderAmount,
            transactionReference: verifiedOrder.transactionReference,
            rawBody: req.body,
        });
        if (!settlement.paid) {
            return res.status(400).json({
                status: 'error',
                code: 'PAYMENT_UNVERIFIED',
                message: 'Payment could not be verified with gateway.',
                paid: false,
            });
        }
        return res.status(200).json({
            status: 'success',
            message: 'Payment successfully verified.',
            paid: true,
            orderId,
        });
    }
    catch (err) {
        return res.status(500).json({
            status: 'error',
            message: err.message || 'Error verifying payment.',
        });
    }
});
/**
 * POST /api/payments/webhook
 * Server-to-server webhook verification with HMAC SHA256 and gateway cross-check
 */
router.post('/webhook', async (req, res) => {
    try {
        const signature = req.headers['x-webhook-signature'] ||
            req.headers['x-cashfree-signature'] ||
            '';
        const rawPayload = JSON.stringify(req.body);
        const isValid = PaymentGatewayService.verifyWebhookSignature(rawPayload, signature);
        if (!isValid) {
            return res.status(401).json({
                status: 'error',
                code: 'INVALID_WEBHOOK_SIGNATURE',
                message: 'Webhook HMAC SHA256 signature verification failed.',
            });
        }
        const { data } = req.body;
        const orderId = data?.order?.order_id || req.body?.orderId;
        const paymentStatus = data?.payment?.payment_status || req.body?.paymentStatus;
        if (!orderId) {
            return res.status(400).json({ status: 'error', message: 'Missing orderId in webhook payload' });
        }
        // Cross-check directly with gateway before committing DB updates
        const verifiedStatus = await PaymentGatewayService.fetchVerifiedGatewayOrderStatus(orderId);
        if (verifiedStatus.orderStatus !== 'PAID') {
            return res.status(400).json({
                status: 'error',
                code: 'GATEWAY_STATUS_MISMATCH',
                message: 'Gateway order status does not match PAID state.',
            });
        }
        await PaymentGatewayService.processPaymentConfirmation({
            orderId,
            gatewayStatus: 'PAID',
            amount: verifiedStatus.orderAmount,
            transactionReference: verifiedStatus.transactionReference,
            rawBody: req.body,
        });
        return res.status(200).json({ status: 'success', message: 'Webhook processed' });
    }
    catch (err) {
        return res.status(500).json({ status: 'error', message: err.message || 'Webhook processing error' });
    }
});
export default router;
