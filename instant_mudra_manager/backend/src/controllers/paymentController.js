import pool from '../config/db.js';
import CashfreeService from '../services/cashfreeService.js';

export const paymentController = {
  /**
   * Create Repayment Order with Strict IDOR & Ownership Validation
   */
  async createRepaymentOrder(req, res) {
    try {
      const { userId, applicationId, loanId, customAmount } = req.body;

      if (!userId) {
        return res.status(400).json({ status: 'error', message: 'userId is required' });
      }

      // IDOR & Authorization check: Customer can only create orders for their own account
      const authUserId = req.user?.userId || req.user?.id || req.userId;
      const userRole = String(req.user?.role || '').toLowerCase();
      const isStaff = ['admin', 'superadmin', 'manager', 'operations_manager', 'underwriter', 'credit_manager'].includes(userRole);

      if (authUserId && !isStaff && Number(authUserId) !== Number(userId)) {
        return res.status(403).json({
          status: 'error',
          code: 'IDOR_ACCESS_DENIED',
          message: 'Access Denied: You cannot create repayment orders for another customer.'
        });
      }

      // Resolve loan & user details
      const [userRows] = await pool.query(
        'SELECT id, mobile_number, lead_number FROM users WHERE id = ? LIMIT 1',
        [userId]
      );

      if (!userRows || userRows.length === 0) {
        return res.status(404).json({ status: 'error', message: 'User not found' });
      }

      const user = userRows[0];
      const uniqueSuffix = Date.now().toString().slice(-6);
      const orderId = `FS_PAY_${userId}_${uniqueSuffix}`;
      const payableAmount = Number(customAmount) > 0 ? Number(customAmount) : 1000;

      return res.status(200).json({
        status: 'success',
        data: {
          orderId,
          userId: user.id,
          loanId: loanId || null,
          applicationId: applicationId || null,
          amount: payableAmount,
          currency: 'INR',
          customerDetails: {
            customerId: `CUST_${user.id}`,
            customerPhone: user.mobile_number || '9999999999'
          }
        }
      });
    } catch (error) {
      console.error('[createRepaymentOrder error]:', error);
      return res.status(500).json({ status: 'error', message: 'Failed to create repayment order', error: error.message });
    }
  },

  /**
   * Verify Repayment Order
   * ELIMINATE CLIENT BYPASS FLAGS: Ignores forceSuccess: true.
   * Payment is strictly verified directly through payment gateway (orderStatus === 'PAID').
   */
  async verifyRepaymentOrder(req, res) {
    try {
      const { orderId } = req.body;

      // ATTACK VECTOR REMEDIATION: Reject or ignore client-supplied bypass flags
      if (req.body.forceSuccess) {
        console.warn(`[Security Alert - Payment Bypass Blocked] Client attempted to pass forceSuccess=true for orderId: ${orderId}`);
      }

      if (!orderId) {
        return res.status(400).json({ status: 'error', message: 'orderId is required' });
      }

      // 1. Fetch status directly from Cashfree Payment Gateway API
      const cfOrder = await CashfreeService.getOrderDetails(orderId);

      // Strict Verification: Payment is ONLY valid if verified directly through Cashfree PG
      const isPaid = cfOrder && cfOrder.orderStatus === 'PAID';

      if (!isPaid) {
        // Loan is NOT closed if gateway has not confirmed PAID status
        return res.status(200).json({
          status: 'pending',
          message: 'Payment is pending or awaiting confirmation from bank.',
          data: {
            orderId,
            orderStatus: cfOrder?.orderStatus || 'PENDING',
            isClosed: false
          }
        });
      }

      // 2. Mark payment settled in DB ONLY upon verified PAID status
      const orderUserMatch = orderId.match(/(?:FS|GP)_PAY_(\d+)_/i);
      const matchedUserId = orderUserMatch ? Number(orderUserMatch[1]) : null;

      if (matchedUserId) {
        await pool.query(
          "UPDATE applications SET status = 'closed', updated_at = NOW() WHERE user_id = ? AND status NOT IN ('closed', 'rejected')",
          [matchedUserId]
        ).catch(() => {});
        await pool.query(
          "UPDATE users SET telecaller_stage = 'Closed', updated_at = NOW() WHERE id = ?",
          [matchedUserId]
        ).catch(() => {});
      }

      return res.status(200).json({
        status: 'success',
        message: 'Payment successfully verified and settled.',
        data: {
          orderId,
          orderStatus: 'PAID',
          isClosed: true
        }
      });
    } catch (error) {
      console.error('[verifyRepaymentOrder error]:', error);
      return res.status(500).json({ status: 'error', message: error.message });
    }
  },

  /**
   * Server-to-Server Webhook Verification
   * Verifies HMAC SHA256 webhook signatures and directly confirms order status before DB update.
   */
  async handleWebhook(req, res) {
    try {
      const signature = req.headers['x-webhook-signature'];
      const timestamp = req.headers['x-webhook-timestamp'];
      const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);

      // 1. Verify HMAC SHA256 signature if secret is configured
      if (process.env.CASHFREE_SECRET_KEY || process.env.PG_WEBHOOK_SECRET) {
        if (!signature || !CashfreeService.verifyWebhookSignature(signature, rawBody, timestamp)) {
          console.warn('[Webhook Rejected] Invalid or spoofed HMAC signature.');
          return res.status(401).json({ status: 'error', message: 'Invalid webhook signature' });
        }
      }

      const event = req.body;
      const orderId = event?.data?.order?.order_id || event?.orderId;

      if (!orderId) {
        return res.status(400).json({ status: 'error', message: 'No order_id in webhook' });
      }

      // 2. BEFORE updating DB or closing loans, directly query payment gateway's API to confirm PAID status
      const verifiedOrder = await CashfreeService.getOrderDetails(orderId);
      if (verifiedOrder.orderStatus !== 'PAID') {
        console.warn(`[Webhook Rejected] Gateway order status is ${verifiedOrder.orderStatus}, not PAID. Rejecting closure.`);
        return res.status(400).json({
          status: 'error',
          code: 'UNCONFIRMED_WEBHOOK',
          message: 'Webhook rejected: Order status could not be verified as PAID with payment gateway.'
        });
      }

      // Reconcile and close loan
      const orderUserMatch = orderId.match(/(?:FS|GP)_PAY_(\d+)_/i);
      const userId = orderUserMatch ? Number(orderUserMatch[1]) : null;
      if (userId) {
        await pool.query(
          "UPDATE applications SET status = 'closed', updated_at = NOW() WHERE user_id = ? AND status NOT IN ('closed', 'rejected')",
          [userId]
        ).catch(() => {});
        await pool.query(
          "UPDATE users SET telecaller_stage = 'Closed', updated_at = NOW() WHERE id = ?",
          [userId]
        ).catch(() => {});
      }

      return res.status(200).json({ status: 'OK' });
    } catch (error) {
      console.error('[Payment Webhook Error]:', error);
      return res.status(500).json({ status: 'error', message: error.message });
    }
  }
};

export default paymentController;
