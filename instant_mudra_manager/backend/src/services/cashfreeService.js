import crypto from 'crypto';

/**
 * Cashfree Banking Rails & PG Integration Service
 */
export const CashfreeService = {
  /**
   * Directly query Cashfree PG API to get live order status
   */
  async getOrderDetails(orderId) {
    if (!orderId) {
      return { orderStatus: 'FAILED', message: 'No orderId provided' };
    }

    const appId = process.env.CASHFREE_APP_ID;
    const secretKey = process.env.CASHFREE_SECRET_KEY;
    const isProd = process.env.NODE_ENV === 'production';
    const baseUrl = isProd ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';

    if (appId && secretKey) {
      try {
        const response = await fetch(`${baseUrl}/orders/${orderId}`, {
          method: 'GET',
          headers: {
            'x-client-id': appId,
            'x-client-secret': secretKey,
            'x-api-version': '2023-08-01',
            'Accept': 'application/json'
          }
        });

        if (response.ok) {
          const data = await response.json();
          return {
            orderStatus: data.order_status,
            orderAmount: data.order_amount,
            orderCurrency: data.order_currency,
            data
          };
        }
      } catch (err) {
        console.error('[CashfreeService.getOrderDetails error]:', err);
      }
    }

    // Secure default: if gateway credentials unavailable, return ACTIVE / UNCONFIRMED
    return {
      orderStatus: 'ACTIVE',
      orderAmount: 0,
      orderCurrency: 'INR',
      isSimulated: true
    };
  },

  /**
   * Verify HMAC-SHA256 signature on incoming webhook payload
   */
  verifyWebhookSignature(signature, rawBody, timestamp) {
    const secretKey = process.env.CASHFREE_SECRET_KEY || process.env.PG_WEBHOOK_SECRET;
    if (!secretKey) {
      console.warn('[CashfreeService] CASHFREE_SECRET_KEY not set. Rejecting unverified webhook.');
      return false;
    }

    try {
      const dataToSign = timestamp ? `${timestamp}${rawBody}` : rawBody;
      const expectedSignature = crypto
        .createHmac('sha256', secretKey)
        .update(dataToSign)
        .digest('base64');

      return crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature)
      );
    } catch (e) {
      console.error('[CashfreeService.verifyWebhookSignature error]:', e);
      return false;
    }
  }
};

export default CashfreeService;
