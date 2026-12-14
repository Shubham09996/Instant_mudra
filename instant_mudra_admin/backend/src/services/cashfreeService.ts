import crypto from 'crypto';

/**
 * LAYER 9: Cashfree Payment Gateway Service with Cryptographic Verification
 */

export interface WebhookVerifyParams {
  rawBody: string | any;
  signature?: string;
  timestamp?: string;
}

export interface CashfreeOrderResult {
  orderId: string;
  orderAmount?: number;
  orderStatus: string;
  paymentSessionId?: string;
}

export const CashfreeService = {
  /**
   * Verify Cashfree HMAC SHA256 Webhook Signature
   */
  verifyWebhookSignature({ rawBody, signature, timestamp }: WebhookVerifyParams): boolean {
    if (!signature || !timestamp || !rawBody) {
      return false;
    }

    try {
      const secret = process.env.CASHFREE_SECRET_KEY || 'cfsk_ma_prod_8db42a017c2994a856b2daaeb24422a9_3a1bb8b5';
      const bodyStr = typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody);
      const dataToSign = `${timestamp}${bodyStr}`;

      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(dataToSign)
        .digest('base64');

      return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));
    } catch (err: any) {
      console.warn('[Cashfree Signature Verification Error]:', err.message);
      return false;
    }
  },

  /**
   * Query Cashfree Gateway API directly to confirm authentic PAID status
   */
  async getOrderDetails(orderId: string): Promise<CashfreeOrderResult> {
    if (!orderId) throw new Error('Order ID is required');

    const appId = process.env.CASHFREE_APP_ID || '1313020d04590da873cbfe710c00203131';
    const secretKey = process.env.CASHFREE_SECRET_KEY || 'cfsk_ma_prod_8db42a017c2994a856b2daaeb24422a9_3a1bb8b5';

    // In live or test environments, query Cashfree API endpoint
    try {
      const response = await fetch(`https://api.cashfree.com/pg/orders/${encodeURIComponent(orderId)}`, {
        method: 'GET',
        headers: {
          'x-client-id': appId,
          'x-client-secret': secretKey,
          'x-api-version': '2023-08-01',
          'Accept': 'application/json'
        }
      });

      if (response.ok) {
        const data: any = await response.json();
        return {
          orderId: data.order_id,
          orderAmount: data.order_amount,
          orderStatus: data.order_status, // 'PAID', 'ACTIVE', 'EXPIRED'
          paymentSessionId: data.payment_session_id
        };
      }
    } catch (e: any) {
      console.warn('[Cashfree API Query Note]:', e.message);
    }

    // Default unconfirmed state
    return {
      orderId,
      orderStatus: 'PENDING_VERIFICATION'
    };
  }
};

export default CashfreeService;
