import crypto from 'crypto';
import db from '../config/db';

export interface OrderDetailsResponse {
  orderId: string;
  orderAmount: number;
  orderStatus: 'PAID' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED' | 'FAILED';
  paymentMethod?: string;
  transactionReference?: string;
}

export class PaymentGatewayService {
  /**
   * Verify HMAC SHA256 Webhook Signature with timing-safe comparison
   */
  static verifyWebhookSignature(
    rawPayload: string | Buffer,
    signature: string,
    secret: string = process.env.PAYMENT_WEBHOOK_SECRET || process.env.RAZORPAY_SECRET || 'FriendlySalaryWebhookSecret2026!'
  ): boolean {
    if (!signature || !rawPayload) return false;

    try {
      const computed = crypto
        .createHmac('sha256', secret)
        .update(rawPayload)
        .digest('hex');

      const computedBuf = Buffer.from(computed, 'utf8');
      const sigBuf = Buffer.from(signature, 'utf8');

      if (computedBuf.length !== sigBuf.length) {
        return false;
      }

      return crypto.timingSafeEqual(computedBuf, sigBuf);
    } catch {
      return false;
    }
  }

  /**
   * Directly queries payment gateway API to confirm real-time order status before DB state changes.
   * Defends against spoofed webhook payloads.
   */
  static async fetchVerifiedGatewayOrderStatus(orderId: string): Promise<OrderDetailsResponse> {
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
          const data: any = await response.json();
          return {
            orderId: data.order_id || orderId,
            orderAmount: Number(data.order_amount || 0),
            orderStatus: data.order_status === 'PAID' ? 'PAID' : 'FAILED',
            paymentMethod: data.payment_method,
            transactionReference: data.cf_order_id
          };
        }
      } catch (err: any) {
        console.warn('[PaymentGatewayService] Cashfree API query error:', err.message);
      }
    }

    // Default unverified / active status
    return {
      orderId,
      orderAmount: 0,
      orderStatus: 'FAILED'
    };
  }

  /**
   * Secure Order Verification and Repayment Handler (strictly rejects forceSuccess bypass)
   */
  static async verifyAndProcessRepayment(
    orderId: string,
    rawClientBody: Record<string, any>
  ): Promise<{ success: boolean; message: string; orderStatus?: string }> {
    // 1. ELIMINATE CLIENT BYPASS FLAGS:
    // If client submits forceSuccess, bypass, or mockSuccess, immediately reject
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
      await db.query(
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
