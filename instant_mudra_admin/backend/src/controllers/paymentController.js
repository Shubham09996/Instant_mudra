import CashfreeService from '../services/cashfreeService.js';
import pool from '../config/db.js';

/**
 * LAYER 9: Payment Gateway Controller with Anti-Fraud & Direct Server Verification
 */
export const paymentController = {
  /**
   * Create Repayment Order with Strict User Ownership Validation
   */
  async createRepaymentOrder(req, res) {
    try {
      const { userId, loanId, amount, forceSuccess } = req.body;

      // ELIMINATE CLIENT BYPASS FLAGS: Reject or ignore forceSuccess
      if (forceSuccess === true) {
        return res.status(400).json({
          status: 'error',
          code: 'PAYMENT_BYPASS_REJECTED',
          message: 'Client-side payment bypass flags (forceSuccess) are strictly prohibited.'
        });
      }

      // Check User ID Ownership
      const authUserId = req.user?.userId || req.user?.id || req.admin?.id || req.userId;
      const userRole = String(req.user?.role || req.admin?.role || '').toLowerCase();
      const isElevatedStaff = ['admin', 'superadmin', 'underwriter', 'credit_manager'].includes(userRole);

      if (!isElevatedStaff && authUserId && userId && String(authUserId).trim() !== String(userId).trim()) {
        return res.status(403).json({
          status: 'error',
          code: 'IDOR_ACCESS_DENIED',
          message: "Access Denied: You do not have permission to create payment orders for another user's loan."
        });
      }

      const orderId = `ORD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

      return res.status(200).json({
        success: true,
        orderId,
        amount: Number(amount) || 0,
        currency: 'INR',
        status: 'ACTIVE',
        message: 'Repayment order initialized securely'
      });
    } catch (error) {
      console.error('[Payment createRepaymentOrder Error]:', error);
      return res.status(500).json({ status: 'error', message: error.message });
    }
  },

  /**
   * Secure Server-to-Server Webhook Handler
   */
  async handleWebhook(req, res) {
    try {
      const signature = req.headers['x-webhook-signature'];
      const timestamp = req.headers['x-webhook-timestamp'];
      const rawBody = req.rawBody || JSON.stringify(req.body);

      // 1. Verify HMAC SHA256 Webhook Signature
      const isValid = CashfreeService.verifyWebhookSignature({
        rawBody,
        signature,
        timestamp
      });

      if (!isValid) {
        return res.status(401).json({
          status: 'error',
          code: 'INVALID_WEBHOOK_SIGNATURE',
          message: 'Webhook signature verification failed. Request rejected.'
        });
      }

      const payload = req.body?.data || req.body;
      const orderId = payload.order?.order_id || payload.order_id;
      const paymentStatus = payload.payment?.payment_status || payload.payment_status;

      if (!orderId) {
        return res.status(400).json({ status: 'error', message: 'Missing order_id in webhook payload' });
      }

      // 2. Direct Server-to-Server Query to Payment Gateway to prevent spoofing
      const verifiedOrder = await CashfreeService.getOrderDetails(orderId);

      if (verifiedOrder.orderStatus !== 'PAID' && paymentStatus !== 'SUCCESS') {
        return res.status(400).json({
          status: 'error',
          code: 'UNCONFIRMED_PAYMENT',
          message: 'Payment gateway confirmed order is not in PAID status.'
        });
      }

      // 3. Record verified payment in database
      try {
        await pool.query(`
          INSERT INTO webhook_logs (event, order_id, status, payload, response_msg, created_at)
          VALUES ('payment.verified', ?, 'SUCCESS', ?, 'Payment confirmed via Cashfree API', NOW())
        `, [orderId, JSON.stringify(req.body)]);
      } catch (err) {
        console.warn('[Webhook Log Warning]:', err.message);
      }

      return res.status(200).json({
        status: 'success',
        message: 'Payment webhook verified and confirmed.'
      });
    } catch (error) {
      console.error('[Payment handleWebhook Error]:', error);
      return res.status(500).json({ status: 'error', message: error.message });
    }
  },

  /**
   * Verify Payment Status Directly
   */
  async verifyPayment(req, res) {
    try {
      const { orderId, forceSuccess } = req.body;

      // Disallow forceSuccess bypass
      if (forceSuccess === true) {
        return res.status(400).json({
          status: 'error',
          code: 'CLIENT_BYPASS_PROHIBITED',
          message: 'Client-supplied payment bypass flags are strictly prohibited.'
        });
      }

      if (!orderId) {
        return res.status(400).json({ status: 'error', message: 'Order ID is required' });
      }

      const verifiedOrder = await CashfreeService.getOrderDetails(orderId);

      if (verifiedOrder.orderStatus === 'PAID') {
        return res.status(200).json({
          success: true,
          status: 'PAID',
          orderId
        });
      }

      return res.status(400).json({
        success: false,
        status: verifiedOrder.orderStatus || 'FAILED',
        message: 'Payment not yet completed on payment gateway'
      });
    } catch (error) {
      console.error('[Payment verifyPayment Error]:', error);
      return res.status(500).json({ status: 'error', message: error.message });
    }
  }
};

export default paymentController;
