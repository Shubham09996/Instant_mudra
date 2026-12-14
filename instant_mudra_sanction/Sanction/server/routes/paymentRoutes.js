"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const paymentService_1 = require("../services/paymentService");
const authMiddleware_1 = require("../middleware/authMiddleware");

const router = (0, express_1.Router)();

/**
 * POST /api/payments/create-order
 * Order Creation Ownership Check (Layer 7 & Layer 9)
 */
router.post('/create-order', authMiddleware_1.authMiddleware, async (req, res) => {
    try {
        const { userId, loanId, amount } = req.body;
        const authUser = req.user;

        if (!userId || !amount) {
            return res.status(400).json({
                status: 'error',
                message: 'userId and amount are required.'
            });
        }

        const userRole = String(authUser?.role || '').toLowerCase();
        const isElevated = ['admin', 'superadmin', 'underwriter', 'credit_manager', 'credit', 'sanction', 'sanction_manager', 'sanction_head', 'sanction_officer', 'sanction_underwriter'].includes(userRole) || userRole.includes('sanction') || userRole.includes('credit') || userRole.includes('admin');

        if (String(authUser?.userId || authUser?.id) !== String(userId) && !isElevated) {
            return res.status(403).json({
                status: 'error',
                code: 'IDOR_ACCESS_DENIED',
                message: 'Access Denied: You do not have permission to create an order for another applicant.'
            });
        }

        const orderId = `ORD_${Date.now()}_${Math.floor(10000 + Math.random() * 90000)}`;

        return res.status(200).json({
            status: 'success',
            orderId,
            amount: Number(amount),
            currency: 'INR',
            userId,
            loanId: loanId || null
        });
    } catch (err) {
        return res.status(500).json({
            status: 'error',
            message: err.message || 'Error creating order.'
        });
    }
});

/**
 * POST /api/payments/verify
 * Eliminates client bypass flags (forceSuccess: true) (Layer 9)
 */
router.post('/verify', async (req, res) => {
    try {
        const { orderId, forceSuccess, bypass } = req.body;

        if (!orderId) {
            return res.status(400).json({
                status: 'error',
                message: 'orderId is required.'
            });
        }

        // LAYER 9: Reject forceSuccess manipulation
        if (forceSuccess === true || bypass === true || String(forceSuccess).toLowerCase() === 'true') {
            return res.status(400).json({
                status: 'error',
                code: 'PAYMENT_BYPASS_REJECTED',
                message: 'Client bypass flags (forceSuccess) are strictly rejected. Payment remains UNPAID.'
            });
        }

        const result = await paymentService_1.PaymentGatewayService.verifyAndProcessRepayment(orderId, req.body);

        if (!result.success) {
            return res.status(400).json({
                status: 'error',
                code: 'PAYMENT_NOT_CONFIRMED',
                message: result.message
            });
        }

        return res.status(200).json({
            status: 'success',
            message: result.message,
            orderStatus: result.orderStatus
        });
    } catch (err) {
        return res.status(500).json({
            status: 'error',
            message: err.message || 'Error verifying payment.'
        });
    }
});

/**
 * POST /api/payments/webhook
 * Server-to-Server HMAC SHA256 Webhook Verification
 */
router.post('/webhook', async (req, res) => {
    try {
        const signature = req.headers['x-webhook-signature'] || req.headers['x-razorpay-signature'] || '';
        const rawPayload = JSON.stringify(req.body);

        const isValid = paymentService_1.PaymentGatewayService.verifyWebhookSignature(rawPayload, signature);

        if (!isValid) {
            return res.status(401).json({
                status: 'error',
                code: 'WEBHOOK_SIGNATURE_INVALID',
                message: 'Webhook signature verification failed.'
            });
        }

        const { data } = req.body;
        const orderId = data?.order?.order_id || data?.orderId;

        if (orderId) {
            const verified = await paymentService_1.PaymentGatewayService.fetchVerifiedGatewayOrderStatus(orderId);
            if (verified.orderStatus === 'PAID') {
                return res.status(200).json({ status: 'success', message: 'Webhook processed.' });
            }
        }

        return res.status(200).json({ status: 'success', message: 'Webhook received.' });
    } catch (err) {
        return res.status(500).json({
            status: 'error',
            message: err.message || 'Error processing webhook.'
        });
    }
});

exports.default = router;
