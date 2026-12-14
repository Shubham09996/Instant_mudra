import crypto from 'crypto';
import { pool } from '../config/db.js';
export class PaymentGatewayService {
    /**
     * Verify Cashfree / Payment Gateway HMAC SHA256 Webhook Signature
     */
    static verifyWebhookSignature(rawPayload, signature, secret = process.env.PAYMENT_WEBHOOK_SECRET || process.env.CASHFREE_SECRET_KEY || 'default_sec') {
        if (!signature || !rawPayload)
            return false;
        try {
            const computed = crypto
                .createHmac('sha256', secret)
                .update(rawPayload)
                .digest('hex');
            // Use timingSafeEqual to prevent timing attacks
            const computedBuf = Buffer.from(computed, 'utf8');
            const sigBuf = Buffer.from(signature, 'utf8');
            if (computedBuf.length !== sigBuf.length) {
                return false;
            }
            return crypto.timingSafeEqual(computedBuf, sigBuf);
        }
        catch {
            return false;
        }
    }
    /**
     * Directly queries payment gateway API to confirm real-time order status before DB state changes.
     * Defends against spoofed webhook payloads.
     */
    static async fetchVerifiedGatewayOrderStatus(orderId) {
        const cashfreeAppId = process.env.CASHFREE_APP_ID;
        const cashfreeSecret = process.env.CASHFREE_SECRET_KEY;
        const isProd = process.env.NODE_ENV === 'production';
        const baseUrl = isProd
            ? 'https://api.cashfree.com/pg'
            : 'https://sandbox.cashfree.com/pg';
        if (cashfreeAppId && cashfreeSecret) {
            try {
                const response = await fetch(`${baseUrl}/orders/${encodeURIComponent(orderId)}`, {
                    method: 'GET',
                    headers: {
                        'x-client-id': cashfreeAppId,
                        'x-client-secret': cashfreeSecret,
                        'x-api-version': '2023-08-01',
                        Accept: 'application/json',
                    },
                });
                if (response.ok) {
                    const data = await response.json();
                    return {
                        orderId: data.order_id || orderId,
                        orderAmount: Number(data.order_amount || 0),
                        orderStatus: String(data.order_status || '').toUpperCase() === 'PAID' ? 'PAID' : 'ACTIVE',
                        paymentMethod: data.order_meta?.payment_methods || 'UPI',
                        transactionReference: data.cf_order_id ? String(data.cf_order_id) : undefined,
                    };
                }
            }
            catch (err) {
                console.error('Error fetching order status from gateway:', err);
            }
        }
        // Default safe fallback: do not mark paid if external gateway verification fails or is unreachable
        return {
            orderId,
            orderAmount: 0,
            orderStatus: 'FAILED',
        };
    }
    /**
     * Process Verified Payment.
     * CRITICAL: Client-supplied flags (like forceSuccess, forcePaid, bypass) are completely ignored.
     */
    static async processPaymentConfirmation(params) {
        const { orderId, gatewayStatus, amount, transactionReference, rawBody } = params;
        // Eliminate client bypass flags: check for any attempted injection
        if (rawBody?.forceSuccess || rawBody?.bypass || rawBody?.isMock) {
            console.warn(`[SECURITY ALERT] Rejected client bypass attempt on orderId: ${orderId}`);
        }
        // A payment is marked as PAID ONLY if verified directly via payment gateway response
        const isPaid = gatewayStatus.toUpperCase() === 'PAID' || gatewayStatus.toUpperCase() === 'SUCCESS';
        if (!isPaid) {
            return {
                success: false,
                paid: false,
                message: 'Payment verification failed: Gateway reported status other than PAID.',
            };
        }
        // Record verified payment in database
        try {
            const [orderRows] = await pool.query('SELECT id, loan_id, lead_id, amount FROM payments WHERE transaction_reference = ? LIMIT 1', [orderId]);
            if (orderRows && orderRows.length > 0) {
                const paymentRecord = orderRows[0];
                await pool.query("UPDATE payments SET status = 'SUCCESS', payment_date = NOW(), remarks = 'Gateway Verified Settlement' WHERE id = ?", [paymentRecord.id]);
                if (paymentRecord.loan_id) {
                    await pool.query("UPDATE loans SET payment_status = 'PAID', last_payment_date = NOW() WHERE id = ?", [paymentRecord.loan_id]);
                }
            }
            return {
                success: true,
                paid: true,
                message: 'Payment verified and settled successfully.',
            };
        }
        catch (dbErr) {
            console.error('Database error settling payment:', dbErr);
            return {
                success: false,
                paid: false,
                message: 'Database error during payment settlement.',
            };
        }
    }
}
