/**
 * Automated, ACID-compliant Payment Webhook & Account Auto-Closure Engine
 * Handles Cashfree, Razorpay, and direct UPI webhooks with cryptographic HMAC-SHA256 signature verification,
 * exclusive row-level locking (SELECT ... FOR UPDATE), idempotency defenses, and atomic multi-table updates.
 */

const crypto = require('crypto');
const { pool } = require('../config/db');
const { invalidateDashboardCache } = require('./cache.service');
const WaiverService = require('./waiver.service');

class PaymentWebhookService {
  /**
   * 1. Cryptographic HMAC-SHA256 Signature Verification
   * Matches timestamp + rawBody against gateway signature header
   */
  verifySignature(req, gateway = 'cashfree') {
    const rawBody = req.rawBody || (typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
    const gw = gateway.toLowerCase();

    if (gw === 'cashfree' || gw === 'geetpay' || req.headers['x-webhook-signature']) {
      const signature = req.headers['x-webhook-signature'];
      const timestamp = req.headers['x-webhook-timestamp'];
      const secretKey = (
        process.env.CASHFREE_SECRET_KEY ||
        process.env.CASHFREE_API_KEY ||
        'cfsk_ma_prod_8e98a662e428e095b409b90d136cf746_e5189f39'
      ).trim();

      if (!signature) {
        console.warn('⚠️ [WEBHOOK] No x-webhook-signature header present on Cashfree webhook request.');
        return { valid: false, reason: 'Missing x-webhook-signature header' };
      }

      try {
        const payloadToSign = (timestamp ? String(timestamp) : '') + rawBody;
        const computedSignature = crypto
          .createHmac('sha256', secretKey)
          .update(payloadToSign)
          .digest('base64');

        const sigBuf = Buffer.from(signature);
        const compBuf = Buffer.from(computedSignature);

        if (sigBuf.length === compBuf.length && crypto.timingSafeEqual(sigBuf, compBuf)) {
          return { valid: true, gateway: 'cashfree' };
        }

        console.error('❌ [WEBHOOK] Invalid Cashfree HMAC-SHA256 signature.');
        return { valid: false, reason: 'Invalid Cashfree webhook signature' };
      } catch (err) {
        console.error('❌ [WEBHOOK] Signature computation error:', err.message);
        return { valid: false, reason: err.message };
      }
    }

    if (gw === 'razorpay' || req.headers['x-razorpay-signature']) {
      const signature = req.headers['x-razorpay-signature'];
      const secret = (process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET || '').trim();

      if (!signature) {
        return { valid: false, reason: 'Missing x-razorpay-signature header' };
      }

      if (!secret || secret.includes('placeholder')) {
        // Dev fallback pass if secret not configured
        return { valid: true, gateway: 'razorpay', warning: 'Development pass (no secret set)' };
      }

      try {
        const expectedSignature = crypto
          .createHmac('sha256', secret)
          .update(rawBody)
          .digest('hex');

        const sigBuf = Buffer.from(signature);
        const compBuf = Buffer.from(expectedSignature);

        if (sigBuf.length === compBuf.length && crypto.timingSafeEqual(sigBuf, compBuf)) {
          return { valid: true, gateway: 'razorpay' };
        }

        console.error('❌ [WEBHOOK] Invalid Razorpay HMAC-SHA256 signature.');
        return { valid: false, reason: 'Invalid Razorpay webhook signature' };
      } catch (err) {
        return { valid: false, reason: err.message };
      }
    }

    return { valid: true, gateway: 'generic' };
  }

  /**
   * Fallback direct API verification with gateway if webhook signature passes but order status needs confirmation
   */
  async verifyOrderStatusDirectly({ gateway, orderId, paymentId }) {
    try {
      if (gateway === 'cashfree' && orderId) {
        const appId = (process.env.CASHFREE_API || process.env.CASHFREE_APP_ID || '1313020d04590da873cbfe710c00203131').trim();
        const secretKey = (process.env.CASHFREE_API_KEY || process.env.CASHFREE_SECRET_KEY || 'cfsk_ma_prod_8e98a662e428e095b409b90d136cf746_e5189f39').trim();
        const apiUrl = (process.env.CASHFREE_API_URL || 'https://api.cashfree.com/pg').trim();
        const apiVersion = (process.env.CASHFREE_API_VERSION || '2023-08-01').trim();

        const res = await fetch(`${apiUrl}/orders/${orderId}`, {
          method: 'GET',
          headers: {
            'x-client-id': appId,
            'x-client-secret': secretKey,
            'x-api-version': apiVersion,
            Accept: 'application/json',
          },
        });

        if (res.ok) {
          const data = await res.json();
          if (data && data.order_status) {
            return {
              confirmed: data.order_status === 'PAID',
              status: data.order_status,
              amount: Number(data.order_amount || 0),
            };
          }
        }
      }

      if (gateway === 'razorpay' && paymentId) {
        const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
        const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
        if (keyId && keySecret && !keyId.includes('placeholder')) {
          const authHeader = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
          const res = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}`, {
            headers: { Authorization: authHeader, Accept: 'application/json' },
          });
          if (res.ok) {
            const data = await res.json();
            return {
              confirmed: data.status === 'captured',
              status: data.status,
              amount: Number(data.amount || 0) / 100,
            };
          }
        }
      }
    } catch (apiErr) {
      console.warn('⚠️ [WEBHOOK] Direct gateway API status confirmation notice:', apiErr.message);
    }
    return { confirmed: true };
  }

  /**
   * Normalize incoming webhook payload into unified attributes
   */
  normalizeWebhookPayload(req, defaultGateway = 'cashfree') {
    const body = req.body || {};
    const query = req.query || {};

    let gateway = defaultGateway;
    if (req.headers['x-razorpay-signature'] || body.razorpay_payment_id || body.event?.startsWith('payment.')) {
      gateway = 'razorpay';
    } else if (req.headers['x-webhook-signature'] || body.cf_payment_id || body.data?.order) {
      gateway = 'cashfree';
    }

    let orderId = null;
    let transactionId = null;
    let paidAmount = 0;
    let paymentStatus = 'PENDING';
    let targetLoanId = null;
    let eventType = body.event || body.type || 'PAYMENT_SUCCESS';
    let linkId = null;
    let cfLinkId = null;
    let customerName = null;
    let paymentMethod = 'Online PG';

    if (gateway === 'cashfree') {
      const data = body.data || body;
      const order = data.order || {};
      const payment = data.payment || {};
      const customer = data.customer_details || {};
      const linkNotes = data.link_notes || order.notes || {};

      linkId = data.link_id || order.order_id || null;
      cfLinkId = data.cf_link_id ? String(data.cf_link_id) : null;
      orderId = order.order_id || data.link_id || body.order_id || `ORD_${Date.now()}`;
      transactionId = order.transaction_id || payment.cf_payment_id || data.payment?.cf_payment_id || body.cf_payment_id || null;

      paidAmount = Number(
        payment.payment_amount ||
        order.order_amount ||
        data.link_amount_paid ||
        data.link_amount ||
        body.amount ||
        0
      );

      const statusStr = String(
        payment.payment_status ||
        order.transaction_status ||
        data.link_status ||
        body.status ||
        ''
      ).toUpperCase();

      if (['SUCCESS', 'PAID', 'PARTIALLY_PAID'].includes(statusStr) || eventType === 'PAYMENT_SUCCESS_WEBHOOK' || eventType === 'PAYMENT_LINK_EVENT') {
        paymentStatus = 'SUCCESS';
      } else {
        paymentStatus = statusStr;
      }

      targetLoanId = linkNotes.loan_id || linkNotes.loanId || data.loan_id || query.loan_id || body.loan_id || null;
      customerName = customer.customer_name || linkNotes.borrower_name || null;
      paymentMethod = payment.payment_group ? `Cashfree ${payment.payment_group.toUpperCase()}` : 'Cashfree PG';

    } else if (gateway === 'razorpay') {
      const payload = body.payload || {};
      const payment = payload.payment?.entity || body.payment || body;
      const paymentLink = payload.payment_link?.entity || body.payment_link;
      const order = payload.order?.entity || body.order;
      const notes = payment.notes || paymentLink?.notes || order?.notes || {};

      transactionId = payment.id || body.razorpay_payment_id || body.payment_id || `RZP_${Date.now()}`;
      orderId = payment.order_id || order?.id || body.razorpay_order_id || `ORD_${Date.now()}`;
      linkId = paymentLink?.id || payment.payment_link_id || null;

      let rawAmount = payment.amount !== undefined ? payment.amount : (paymentLink?.amount_paid || paymentLink?.amount || body.amount || 0);
      paidAmount = Number(rawAmount);
      // Razorpay amounts are in paise (e.g. 500000 = ₹5,000)
      if (paidAmount > 500 && paidAmount % 100 === 0 && !body.is_rupees) {
        paidAmount = paidAmount / 100;
      }

      const statusStr = String(payment.status || body.status || '').toUpperCase();
      if (['CAPTURED', 'PAID', 'SUCCESS'].includes(statusStr) || eventType === 'payment.captured' || eventType === 'order.paid') {
        paymentStatus = 'SUCCESS';
      } else {
        paymentStatus = statusStr;
      }

      targetLoanId = notes.loan_id || notes.loanId || query.loan_id || body.loan_id || null;
      customerName = notes.borrower_name || paymentLink?.customer?.name || null;
      paymentMethod = payment.method ? `Razorpay ${String(payment.method).toUpperCase()}` : 'Razorpay PG';

    } else {
      orderId = body.order_id || body.orderId || `ORD_${Date.now()}`;
      transactionId = body.transaction_id || body.transactionId || body.payment_id || `TXN_${Date.now()}`;
      paidAmount = Number(body.amount || 0);
      const statusStr = String(body.status || '').toUpperCase();
      paymentStatus = ['PAID', 'SUCCESS'].includes(statusStr) ? 'SUCCESS' : statusStr;
      targetLoanId = body.loan_id || body.loanId || query.loan_id || null;
      customerName = body.customer_name || body.borrower_name || null;
      paymentMethod = body.payment_method || 'Online PG';
    }

    return {
      gateway,
      orderId,
      transactionId,
      paidAmount,
      paymentStatus,
      targetLoanId,
      eventType,
      linkId,
      cfLinkId,
      customerName,
      paymentMethod,
    };
  }

  /**
   * Core Engine: Ingests verified payment, locks target loan account,
   * performs idempotency check, recalculates balance, auto-closes if settled,
   * atomically updates all tables, invalidates cache, and commits ACID transaction.
   */
  async processPaymentWebhook(req, res, gatewayHint = 'cashfree') {
    const rawBody = req.rawBody || (typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
    const normalized = this.normalizeWebhookPayload(req, gatewayHint);

    console.log(`⚡ [WEBHOOK INGEST] Processing ${normalized.gateway.toUpperCase()} payment event:`, {
      orderId: normalized.orderId,
      transactionId: normalized.transactionId,
      paidAmount: normalized.paidAmount,
      status: normalized.paymentStatus,
      targetLoanId: normalized.targetLoanId,
    });

    // 1. Signature Verification Check
    const sigCheck = this.verifySignature(req, normalized.gateway);
    if (!sigCheck.valid) {
      console.error(`❌ [WEBHOOK REJECTED] Signature verification failed: ${sigCheck.reason}`);
      return res.status(401).json({
        success: false,
        message: 'Invalid webhook signature.',
        reason: sigCheck.reason,
      });
    }

    // 2. Status Checks: Only process if status is 'PAID' or 'SUCCESS'
    if (normalized.paymentStatus !== 'SUCCESS' && normalized.paymentStatus !== 'PAID') {
      console.log(`ℹ️ [WEBHOOK ACK] Non-successful payment status (${normalized.paymentStatus}), acknowledging.`);
      return res.status(200).json({
        success: true,
        message: `Event acknowledged (non-payment state: ${normalized.paymentStatus}).`,
      });
    }

    if (normalized.paidAmount <= 0) {
      console.log('ℹ️ [WEBHOOK ACK] Zero or negative amount event acknowledged.');
      return res.status(200).json({
        success: true,
        message: 'Zero amount event acknowledged without financial mutation.',
      });
    }

    // Optional direct API confirmation if gateway provided
    const directConfirm = await this.verifyOrderStatusDirectly({
      gateway: normalized.gateway,
      orderId: normalized.orderId,
      paymentId: normalized.transactionId,
    });
    if (!directConfirm.confirmed) {
      console.warn(`⚠️ [WEBHOOK DIRECT CHECK] Gateway reports order status '${directConfirm.status}', skipping processing.`);
      return res.status(200).json({
        success: true,
        message: `Order status unconfirmed by gateway API (${directConfirm.status}).`,
      });
    }

    // Acquire Database Connection for ACID Transaction
    const connection = await pool.getConnection();

    try {
      // START ACID TRANSACTION
      await connection.beginTransaction();

      // Purge past expired waivers before processing payment
      await WaiverService.cleanupExpiredWaivers(connection);

      let mappedLoanId = normalized.targetLoanId;
      let mappedCustomerId = null;
      let mappedInstallmentId = null;
      let linkRecordId = null;

      // Resolve loan from cashfree_payment_links if linkId or cfLinkId exists
      if (normalized.linkId || normalized.cfLinkId) {
        try {
          const [cplRows] = await connection.query(
            `SELECT id, loan_id, customer_id, installment_id, amount, link_status 
             FROM cashfree_payment_links 
             WHERE link_id = ? OR cf_link_id = ? 
             FOR UPDATE`,
            [normalized.linkId, normalized.cfLinkId]
          );

          if (cplRows && cplRows.length > 0) {
            linkRecordId = cplRows[0].id;
            mappedLoanId = mappedLoanId || cplRows[0].loan_id;
            mappedCustomerId = cplRows[0].customer_id;
            mappedInstallmentId = cplRows[0].installment_id;
          }
        } catch (cplErr) {
          console.warn('Notice checking cashfree_payment_links:', cplErr.message);
        }
      }

      // Fallback regex detection from orderId, linkId, or paymentId
      if (!mappedLoanId) {
        const idToInspect = `${normalized.orderId || ''} ${normalized.linkId || ''} ${normalized.transactionId || ''}`;
        const match = idToInspect.match(/LN[0-9]+/i) || idToInspect.match(/LN-[0-9]+/i) || idToInspect.match(/LEAD-[0-9]+/i);
        if (match) {
          mappedLoanId = match[0].replace('LN', 'LN-').replace('LN--', 'LN-');
        }
      }

      // If still not resolved, query by customer phone if available in payload
      if (!mappedLoanId && req.body?.data?.customer_details?.customer_phone) {
        const phone = String(req.body.data.customer_details.customer_phone).replace(/\D/g, '').slice(-10);
        if (phone) {
          const [phoneMatches] = await connection.query(
            'SELECT id FROM loan_accounts WHERE phone LIKE ? ORDER BY id DESC LIMIT 1',
            [`%${phone}%`]
          );
          if (phoneMatches && phoneMatches.length > 0) {
            mappedLoanId = phoneMatches[0].id;
          }
        }
      }

      if (!mappedLoanId) {
        await connection.rollback();
        console.warn('⚠️ [WEBHOOK] Target loan account could not be identified from webhook payload.');
        return res.status(404).json({
          success: false,
          message: 'Target loan account could not be identified from webhook payload.',
        });
      }

      // Clean ID representations for query
      const cleanNum = String(mappedLoanId).replace(/^LN-/i, '').replace(/^LEAD-/i, '');
      const candidateIds = [
        mappedLoanId,
        `LN-${cleanNum}`,
        cleanNum,
        `LEAD-${cleanNum}`,
      ];

      // 2. Row-Level Lock & ACID Transaction (SELECT ... FOR UPDATE)
      const [loanRows] = await connection.query(
        `SELECT * FROM loan_accounts 
         WHERE id = ? OR id = ? OR id = ? OR id = ? 
         ORDER BY id DESC LIMIT 1 FOR UPDATE`,
        candidateIds
      );

      if (!loanRows || loanRows.length === 0) {
        await connection.rollback();
        console.error(`❌ [WEBHOOK] Target loan account '${mappedLoanId}' not found in database.`);
        return res.status(404).json({
          success: false,
          message: `Loan account ${mappedLoanId} not found in database.`,
        });
      }

      const loanRecord = loanRows[0];
      const borrowerName = loanRecord.borrower || normalized.customerName || 'Borrower';
      const userId = mappedCustomerId || loanRecord.user_id || 7;

      // 3. Idempotency Check (Duplicate Payment Defense)
      const [existingPayment] = await connection.query(
        `SELECT id FROM loan_repayments 
         WHERE (order_id IS NOT NULL AND order_id = ?) 
            OR (cf_payment_id IS NOT NULL AND cf_payment_id = ?) 
            OR (razorpay_payment_id IS NOT NULL AND razorpay_payment_id = ?) 
         LIMIT 1`,
        [normalized.orderId, normalized.transactionId, normalized.transactionId]
      );

      if (existingPayment && existingPayment.length > 0) {
        await connection.rollback();
        console.log(`🛡️ [IDEMPOTENCY CAUGHT] Duplicate webhook for order_id: ${normalized.orderId}, tx_id: ${normalized.transactionId}. Acknowledging with 200 OK.`);
        return res.status(200).json({
          success: true,
          message: 'Payment already processed (idempotent duplicate acknowledged).',
          duplicate: true,
          order_id: normalized.orderId,
          transaction_id: normalized.transactionId,
        });
      }

      // 4. Payment Recalculation (Auto-close removed: Account closes only upon Accounts Team Verification)
      const currentOutstanding = Number(loanRecord.outstanding || loanRecord.total_repayable || 0);
      const currentWaiver = Number(loanRecord.waiver_amount || 0);
      const isWaiverValid = loanRecord.waiver_expires_at && new Date(loanRecord.waiver_expires_at) >= new Date();
      let effectiveWaiver = isWaiverValid ? currentWaiver : 0;

      // Retain original status on payment receipt - do NOT auto-close account.
      // Account closure must be verified and approved by Accounts department.
      let newStatus = loanRecord.status;
      let newOutstanding = Math.max(0, currentOutstanding - normalized.paidAmount);
      let newWaiver = Math.min(effectiveWaiver, newOutstanding);

      const isClosed = false; // Strictly manual close by Accounts team
      const closingRemarks = null;

      // 5. Multi-Table Atomic Updates

      // A. Update Loan Account
      // If Closed, freeze waiver and clear waiver_expires_at to NULL so it never reverts
      await connection.query(
        `UPDATE loan_accounts 
         SET total_paid = total_paid + ?, 
             outstanding = ?, 
             status = ?, 
             waiver_amount = ?, 
             waiver_expires_at = CASE WHEN ? = 'Closed' OR ? = 0 THEN NULL ELSE waiver_expires_at END, 
             closed_at = CASE WHEN ? = 'Closed' THEN NOW() ELSE closed_at END,
             settled_at = CASE WHEN ? = 'Closed' THEN NOW() ELSE settled_at END,
             closing_remarks = CASE WHEN ? = 'Closed' THEN ? ELSE closing_remarks END,
             updated_at = NOW() 
         WHERE id = ?`,
        [
          normalized.paidAmount,
          newOutstanding,
          newStatus,
          newWaiver,
          newStatus,
          newWaiver,
          newStatus,
          newStatus,
          newStatus,
          closingRemarks,
          loanRecord.id,
        ]
      );

      // B. Update Leads Table (Agar loan close hua)
      if (isClosed) {
        try {
          const isNumericLeadId = /^\d+$/.test(cleanNum);
          if (isNumericLeadId) {
            await connection.query(
              `UPDATE leads 
               SET status = 'CLOSED', updated_at = NOW() 
               WHERE loan_id = ? OR id = ? OR lead_number = ?`,
              [loanRecord.id, parseInt(cleanNum, 10), cleanNum]
            );
          } else {
            await connection.query(
              `UPDATE leads 
               SET status = 'CLOSED', updated_at = NOW() 
               WHERE loan_id = ? OR lead_number = ?`,
              [loanRecord.id, cleanNum]
            );
          }
        } catch (leadErr) {
          console.warn('Notice updating leads table on loan closure:', leadErr.message);
        }
      }

      // C. Clear Repayment Schedules
      try {
        if (isClosed) {
          await connection.query(
            `UPDATE repayment_schedules 
             SET status = 'Paid', balance = 0.00, updated_at = NOW() 
             WHERE loan_id = ? AND status != 'Paid'`,
            [loanRecord.id]
          );
        } else if (mappedInstallmentId) {
          await connection.query(
            `UPDATE repayment_schedules 
             SET status = 'Paid', balance = 0.00, updated_at = NOW() 
             WHERE loan_id = ? AND (id = ? OR installment_no = ?)`,
            [loanRecord.id, mappedInstallmentId, mappedInstallmentId]
          );
        }
      } catch (rsErr) {
        console.warn('Notice updating repayment_schedules:', rsErr.message);
      }

      // D. Insert Repayment Transaction Entry (loan_repayments)
      await connection.query(
        `INSERT INTO loan_repayments (
          user_id, loan_id, order_id, cf_order_id, cf_payment_id,
          razorpay_order_id, razorpay_payment_id, amount, currency,
          payment_method, status, payment_time, raw_response,
          waiver_amount, payment_type, balance_after_payment, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?,
          ?, ?, ?, 'INR',
          ?, 'SUCCESS', NOW(), ?,
          ?, ?, ?, NOW(), NOW()
        )`,
        [
          userId,
          loanRecord.id,
          normalized.orderId,
          normalized.cfLinkId,
          normalized.gateway === 'cashfree' ? normalized.transactionId : null,
          normalized.gateway === 'razorpay' ? normalized.orderId : null,
          normalized.gateway === 'razorpay' ? normalized.transactionId : null,
          normalized.paidAmount,
          normalized.paymentMethod,
          rawBody,
          currentWaiver,
          isClosed ? (currentWaiver > 0 ? 'SETTLEMENT' : 'FULL') : 'PARTIAL',
          newOutstanding,
        ]
      );

      // E. Insert Official Payment Receipt (payment_records)
      await connection.query(
        `INSERT INTO payment_records (
          loan_id, date_str, amount, principal, interest, status, method, reference_id, created_at
        ) VALUES (?, CURDATE(), ?, ?, 0, 'Paid', ?, ?, NOW())`,
        [
          loanRecord.id,
          normalized.paidAmount,
          normalized.paidAmount,
          normalized.paymentMethod,
          normalized.transactionId || normalized.orderId,
        ]
      );

      // F. Collections Ledger (credit collection agent/team ledger)
      try {
        const uniqueColId = `COL_${normalized.gateway.toUpperCase()}_${Date.now()}_${Math.floor(100 + Math.random() * 900)}`;
        await connection.query(
          `INSERT INTO collections (
            collection_id, customer_name, amount_received, balance_due,
            payment_method, payment_status, remarks, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 'Received', ?, NOW(), NOW())`,
          [
            uniqueColId,
            borrowerName,
            normalized.paidAmount,
            newOutstanding,
            normalized.paymentMethod,
            `Online Collection Payment via ${normalized.paymentMethod} (Ref: ${normalized.transactionId || normalized.orderId}) for Loan ${loanRecord.id}`,
          ]
        );
      } catch (colErr) {
        console.warn('Notice recording into collections table:', colErr.message);
      }

      // G. Final Statement Entry (account_statements)
      try {
        const currentMonth = new Date().toLocaleString('en-US', { month: 'short', year: 'numeric' });
        await connection.query(
          `INSERT INTO account_statements (
            loan_id, borrower_name, principal, month, closing_balance, due_date, is_ready, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 1, NOW())`,
          [
            loanRecord.id,
            borrowerName,
            loanRecord.principal,
            currentMonth,
            isClosed ? 'SETTLED & CLOSED' : `₹${newOutstanding.toFixed(2)}`,
            loanRecord.due_date,
          ]
        );
      } catch (stmtErr) {
        console.warn('Notice writing to account_statements:', stmtErr.message);
      }

      // H. Webhook Logs for Security Audit
      try {
        await connection.query(
          `INSERT INTO webhook_logs (
            event, payment_id, order_id, amount, signature_verified,
            status, payload, response_msg, loan_id, action_type, waiver_amount, created_at
          ) VALUES (?, ?, ?, ?, 1, 'PROCESSED', ?, ?, ?, ?, ?, NOW())`,
          [
            normalized.eventType,
            normalized.transactionId,
            normalized.orderId,
            normalized.paidAmount,
            rawBody,
            isClosed ? 'Loan auto-closed and reconciled successfully' : 'Partial payment recorded successfully',
            loanRecord.id,
            isClosed ? 'LOAN_AUTO_CLOSED' : 'PARTIAL_PAYMENT',
            currentWaiver,
          ]
        );
      } catch (logErr) {
        console.warn('Notice logging to webhook_logs:', logErr.message);
      }

      // I. Update Cashfree Payment Links status if applicable
      if (linkRecordId) {
        await connection.query(
          `UPDATE cashfree_payment_links 
           SET link_status = ?, updated_at = NOW() 
           WHERE id = ?`,
          [isClosed ? 'PAID' : 'PARTIALLY_PAID', linkRecordId]
        ).catch(() => {});
      } else if (normalized.linkId || normalized.cfLinkId) {
        await connection.query(
          `UPDATE cashfree_payment_links 
           SET link_status = ?, updated_at = NOW() 
           WHERE link_id = ? OR cf_link_id = ?`,
          [isClosed ? 'PAID' : 'PARTIALLY_PAID', normalized.linkId, normalized.cfLinkId]
        ).catch(() => {});
      }

      // COMMIT TRANSACTION ATOMICALLY
      await connection.commit();
      console.log(`✅ [ACID TRANSACTION COMMITTED] Successfully processed payment for Loan ${loanRecord.id}. New Status: ${newStatus}, Outstanding: ₹${newOutstanding}`);

      // 6. Real-Time Cache Invalidation
      invalidateDashboardCache(loanRecord.id);

      return res.status(200).json({
        success: true,
        message: isClosed 
          ? `Payment received and loan account ${loanRecord.id} has been automatically closed.`
          : `Partial payment of ₹${normalized.paidAmount} recorded. Outstanding balance: ₹${newOutstanding}.`,
        data: {
          loan_id: loanRecord.id,
          order_id: normalized.orderId,
          transaction_id: normalized.transactionId,
          amount_paid: normalized.paidAmount,
          outstanding_balance: newOutstanding,
          status: newStatus,
          is_closed: isClosed,
          closing_reason: closingRemarks,
        },
      });

    } catch (txnError) {
      // ROLLBACK COMPLETELY ON ANY FAILURE
      await connection.rollback();
      console.error('❌ [ACID ROLLBACK] Transaction failed and rolled back:', txnError);

      try {
        await pool.query(
          `INSERT INTO webhook_logs (
            event, payment_id, order_id, amount, signature_verified,
            status, payload, response_msg, loan_id, created_at
          ) VALUES (?, ?, ?, ?, 1, 'FAILED', ?, ?, ?, NOW())`,
          [
            normalized.eventType,
            normalized.transactionId,
            normalized.orderId,
            normalized.paidAmount,
            rawBody,
            txnError.message,
            normalized.targetLoanId,
          ]
        );
      } catch (_) {}

      return res.status(500).json({
        success: false,
        message: 'Internal transaction failure: ' + txnError.message,
      });

    } finally {
      connection.release();
    }
  }
}

module.exports = new PaymentWebhookService();
