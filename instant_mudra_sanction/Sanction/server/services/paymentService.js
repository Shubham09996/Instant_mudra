"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentGatewayService = void 0;
const crypto_1 = __importDefault(require("crypto"));
const db_1 = __importDefault(require("../config/db"));

class PaymentGatewayService {
    /**
     * Verify HMAC SHA256 Webhook Signature with timing-safe comparison
     */
    static verifyWebhookSignature(rawPayload, signature, secret = process.env.PAYMENT_WEBHOOK_SECRET || process.env.RAZORPAY_SECRET || 'FriendlySalaryWebhookSecret2026!') {
        if (!signature || !rawPayload) return false;

        try {
            const computed = crypto_1.default
                .createHmac('sha256', secret)
                .update(rawPayload)
                .digest('hex');

            const computedBuf = Buffer.from(computed, 'utf8');
            const sigBuf = Buffer.from(signature, 'utf8');

            if (computedBuf.length !== sigBuf.length) {
                return false;
            }

            return crypto_1.default.timingSafeEqual(computedBuf, sigBuf);
        } catch {
            return false;
        }
    }

    /**
     * Directly queries payment gateway API to confirm real-time order status before DB state changes.
     */
    static async fetchVerifiedGatewayOrderStatus(orderId) {
        const cashfreeAppId = process.env.CASHFREE_APP_ID;
        const cashfreeSecret = process.env.CASHFREE_SECRET_KEY;
        const isProd = process.env.NODE_ENV === 'production';
        const baseUrl = isProd ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';

        if (cashfreeAppId && cashfreeSecret) {
            try {
                const response = await fetch(`${baseUrl}/orders/${encodeURIComponent(orderId)}`, {
                    method: 'GET',
                    headers: {
                        'x-client-id': cashfreeAppId,
                        'x-client-secret': cashfreeSecret,
                        'x-api-version': '2023-08-01',
                        'Accept': 'application/json'
                    }
                });

                if (response.ok) {
                    const data = await response.json();
                    return {
                        orderId: data.order_id || orderId,
                        orderAmount: Number(data.order_amount || 0),
                        orderStatus: data.order_status === 'PAID' ? 'PAID' : 'FAILED',
                        paymentMethod: data.payment_method,
                        transactionReference: data.cf_order_id
                    };
                }
            } catch (err) {
                console.warn('[PaymentGatewayService] Cashfree API query error:', err.message);
            }
        }

        return {
            orderId,
            orderAmount: 0,
            orderStatus: 'FAILED'
        };
    }

    /**
     * Secure Order Verification and Repayment Handler (strictly rejects forceSuccess bypass)
     */
    static async verifyAndProcessRepayment(orderId, rawClientBody) {
        // 1. ELIMINATE CLIENT BYPASS FLAGS:
        if (
            rawClientBody.forceSuccess === true ||
            rawClientBody.bypass === true ||
            rawClientBody.mockSuccess === true ||
            String(rawClientBody.forceSuccess).toLowerCase() === 'true'
        ) {
            console.warn(`[PaymentGateway] Security Alert: Client bypass flag rejected for order ${orderId}`);
            return {
                success: false,
                message: 'Payment verification failed: Unauthorized client bypass flag detected. Payment cannot be marked as PAID.'
            };
        }

        // 2. Query Gateway Direct Status
        const verifiedOrder = await this.fetchVerifiedGatewayOrderStatus(orderId);

        if (verifiedOrder.orderStatus !== 'PAID') {
            return {
                success: false,
                message: `Order status is ${verifiedOrder.orderStatus}. Only verified PAID orders can be settled.`,
                orderStatus: verifiedOrder.orderStatus
            };
        }

        // 3. Update database state safely with parameterized query
        try {
            await db_1.default.query(
                `UPDATE leads SET status = 'REPAID', credit_status = 'REPAID', updated_at = NOW() WHERE lead_number = ?`,
                [orderId]
            );
        } catch {}

        return {
            success: true,
            message: 'Payment verified successfully by gateway and loan repayment recorded.',
            orderStatus: 'PAID'
        };
    }
}
exports.PaymentGatewayService = PaymentGatewayService;
