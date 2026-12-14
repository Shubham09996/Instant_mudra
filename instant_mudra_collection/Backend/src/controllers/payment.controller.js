const crypto = require('crypto');
const { pool } = require('../config/db');
const CashfreeService = require('../services/cashfree.service');
const RazorpayService = require('../services/razorpay.service');
const LoanModel = require('../models/loan.model');
const CollectionAuditService = require('../services/collectionAudit.service');
const { calculateLoanInterest } = require('../utils/interestCalculator');
const PaymentWebhookService = require('../services/paymentWebhook.service');
const { invalidateDashboardCache } = require('../services/cache.service');
const WaiverService = require('../services/waiver.service');

const PaymentController = {
  /**
   * POST /api/payments/razorpay/create-link or POST /RZHOOK/api/payments/razorpay/create-link
   * Generate Razorpay Payment Link for Loan Payoff / Collection Repayment
   */
  async createRazorpayPaymentLink(req, res) {
    try {
      const loanId = req.body.loan_id || req.body.loanId;
      const requestedAmount = req.body.amount !== undefined && req.body.amount !== null ? Number(req.body.amount) : null;
      const installmentId = req.body.installment_id || req.body.installmentId || null;
      const linkPurpose = req.body.link_purpose || req.body.purpose;

      if (!loanId) {
        return res.status(400).json({ success: false, message: 'loan_id is required to generate payment link.' });
      }

      let targetLoan = await LoanModel.getLoanById(loanId);
      if (!targetLoan && loanId.includes('-')) {
        targetLoan = await LoanModel.getLoanById(loanId.replace('-', ''));
      }

      if (!targetLoan) {
        return res.status(404).json({ success: false, message: `Loan account ${loanId} not found in database.` });
      }

      // Check caller ownership if authenticated customer
      const authUser = req.user;
      if (authUser) {
        const userRole = String(authUser.role || authUser.rawRole || '').toLowerCase();
        const elevatedRoles = ['admin', 'superadmin', 'manager', 'collection manager', 'collection_management', 'telecaller', 'collection_team', 'clnteam', 'clnmanagement', 'credit', 'fcu'];
        if (!elevatedRoles.includes(userRole)) {
          const authId = String(authUser.id || authUser.userId || '').trim();
          const borrowerUserId = String(targetLoan.user_id || targetLoan.borrower_id || '').trim();
          if (authId && borrowerUserId && authId !== borrowerUserId) {
            return res.status(403).json({
              status: 'error',
              code: 'IDOR_ACCESS_DENIED',
              message: "Access Denied: You do not have permission to generate payment links for another borrower's loan.",
            });
          }
        }
      }

      const calc = calculateLoanInterest(targetLoan);
      const dbOutstanding = calc.outstanding > 0 ? calc.outstanding : Number(targetLoan.outstanding || targetLoan.total_repayable || 0);

      // Verify Loan Status
      const loanStatus = String(targetLoan.status || '').trim().toLowerCase();
      if (loanStatus === 'closed' || loanStatus === 'paid' || loanStatus === 'settled' || calc.isPaid || dbOutstanding <= 0) {
        return res.status(400).json({
          success: false,
          message: `Loan account ${loanId} is already closed and fully paid. Payment link creation is disabled. Please issue/send NOC certificate.`,
        });
      }

      const finalAmount = requestedAmount && requestedAmount > 0 ? requestedAmount : dbOutstanding;

      const borrowerName = (targetLoan.borrower || 'Borrower').trim();
      const borrowerPhone = String(targetLoan.phone || '').replace(/\D/g, '').slice(-10);
      const borrowerEmail = (targetLoan.email || '').trim();

      const rzpWebhookBase = (process.env.RAZORPAY_WEBHOOK_URL || `${(process.env.BACKEND_URL || 'https://instant-mudra-7.onrender.com').replace(/\/+$/, '')}/RZHOOK/`).replace(/\/+$/, '') + '/';
      const result = await RazorpayService.createPaymentLink({
        loanId,
        amount: finalAmount,
        installmentId,
        customerPhone: borrowerPhone,
        customerName: borrowerName,
        customerEmail: borrowerEmail,
        purpose: linkPurpose || `Loan EMI Repayment - ${loanId}`,
        notifyUrl: rzpWebhookBase,
        returnUrl: `${rzpWebhookBase}?loan_id=${loanId}`,
      });

      CollectionAuditService.logCollectionAction(req, {
        actionType: 'CREATE_PAYMENT_LINK',
        loanId,
        borrowerName,
        description: `Generated Razorpay repayment link for ₹${Number(result.amount || finalAmount).toLocaleString('en-IN')}`,
        details: {
          gateway: 'Razorpay',
          linkId: result.linkId,
          amount: Number(result.amount || finalAmount),
          purpose: linkPurpose || null,
        },
      });

      return res.status(200).json({
        success: true,
        message: 'Razorpay payment link generated successfully',
        data: {
          link_id: result.linkId,
          rz_link_id: result.rzLinkId,
          link_url: result.linkUrl,
          amount: Number(result.amount || finalAmount),
          currency: 'INR',
          loan_id: loanId,
          webhook_url: rzpWebhookBase,
        },
      });
    } catch (error) {
      console.error('Error in createRazorpayPaymentLink:', error);
      return res.status(500).json({ success: false, message: error.message || 'Failed to generate Razorpay payment link.' });
    }
  },

  /**
   * POST /api/payments/create-link or POST /RZHOOK/create-link
   */
  async createPaymentLink(req, res) {
    try {
      const loanId = req.body.loan_id || req.body.loanId;
      const requestedAmount = req.body.amount !== undefined && req.body.amount !== null ? Number(req.body.amount) : null;
      const installmentId = req.body.installment_id || req.body.installmentId || null;
      const linkPurpose = req.body.link_purpose || req.body.purpose;
      const allowPartial = req.body.allow_partial !== undefined ? req.body.allow_partial : (req.body.allowPartial !== undefined ? req.body.allowPartial : true);
      const minPartialAmount = req.body.min_partial_amount || req.body.minPartialAmount || 100.00;

      if (!loanId) {
        return res.status(400).json({
          success: false,
          message: 'loan_id is required to generate payment link.',
        });
      }

      // 1. Mandatory Step: Fetch and verify loan record from MySQL database
      let targetLoan = null;
      try {
        targetLoan = await LoanModel.getLoanById(loanId);
        if (!targetLoan && loanId.includes('-')) {
          targetLoan = await LoanModel.getLoanById(loanId.replace('-', ''));
        }
      } catch (e) {
        console.warn('Notice fetching loan by ID:', e.message);
      }

      if (!targetLoan) {
        return res.status(404).json({
          success: false,
          message: `Loan account ${loanId} not found in database.`,
        });
      }

      const calc = calculateLoanInterest(targetLoan);
      const dbOutstanding = calc.outstanding > 0 ? calc.outstanding : Number(targetLoan.outstanding || targetLoan.total_repayable || 0);

      // 2. Verify Loan Status
      const loanStatus = String(targetLoan.status || '').trim().toLowerCase();
      if (loanStatus === 'closed' || loanStatus === 'paid' || loanStatus === 'settled' || calc.isPaid || dbOutstanding <= 0) {
        return res.status(400).json({
          success: false,
          message: `Loan account ${loanId} is already closed and fully paid. Payment link creation is disabled. Please issue/send NOC certificate.`,
        });
      }

      // 3. Strict Amount Validation: No clamping or silent alterations
      let finalAmount = dbOutstanding;
      if (requestedAmount !== null) {
        if (isNaN(requestedAmount) || requestedAmount <= 0) {
          return res.status(400).json({
            success: false,
            message: `Invalid payment amount: Requested amount must be greater than 0.`,
          });
        }
        if (requestedAmount > dbOutstanding) {
          return res.status(400).json({
            success: false,
            message: `Invalid payment amount: Requested amount (₹${requestedAmount.toFixed(2)}) exceeds current loan outstanding balance (₹${dbOutstanding.toFixed(2)}).`,
          });
        }
        finalAmount = requestedAmount;
      }

      // 4. Resolve Database Verified Contact & Customer Identity
      const borrowerName = (targetLoan.borrower || 'Borrower').trim();
      const borrowerPhone = String(targetLoan.phone || '').replace(/\D/g, '').slice(-10);
      const borrowerEmail = (targetLoan.email || '').trim();

      let customerId = String(targetLoan.user_id || targetLoan.borrower_id || '');
      try {
        if (borrowerPhone) {
          const [uRows] = await pool.query('SELECT id FROM users WHERE mobile_number LIKE ? LIMIT 1', [`%${borrowerPhone}%`]);
          if (uRows && uRows.length > 0) {
            customerId = String(uRows[0].id);
          }
        }
      } catch (uErr) {
        console.warn('Notice resolving customer ID from users table:', uErr.message);
      }
      if (!customerId) {
        customerId = borrowerPhone ? `CUST-${borrowerPhone}` : `CUST-${loanId}`;
      }

      const finalPurpose = linkPurpose || `Loan EMI Repayment - ${loanId}`;

      // 5. Call Razorpay Create Payment Link Service (RZHOOK)
      const rzpWebhookBase = (process.env.RAZORPAY_WEBHOOK_URL || `${(process.env.BACKEND_URL || 'https://instant-mudra-7.onrender.com').replace(/\/+$/, '')}/RZHOOK/`).replace(/\/+$/, '') + '/';
      const result = await RazorpayService.createPaymentLink({
        loanId,
        amount: finalAmount,
        installmentId,
        customerPhone: borrowerPhone,
        customerName: borrowerName,
        customerEmail: borrowerEmail,
        purpose: finalPurpose,
        notifyUrl: rzpWebhookBase,
        returnUrl: `${rzpWebhookBase}?loan_id=${loanId}`,
      });

      CollectionAuditService.logCollectionAction(req, {
        actionType: 'CREATE_PAYMENT_LINK',
        loanId,
        borrowerName,
        description: `Generated dynamic payment link for ₹${Number(result.amount || finalAmount).toLocaleString('en-IN')}`,
        details: {
          gateway: 'PaymentLink',
          linkId: result.linkId,
          amount: Number(result.amount || finalAmount),
          purpose: linkPurpose || null,
        },
      });

      return res.status(200).json({
        success: true,
        message: 'Payment link generated successfully',
        data: {
          link_id: result.linkId,
          link_url: result.linkUrl,
          amount: Number(result.amount || finalAmount),
          currency: 'INR',
          loan_id: loanId,
          customer_id: customerId,
          installment_id: installmentId || null,
          webhook_url: rzpWebhookBase,
        },
      });
    } catch (error) {
      console.error('Error in createPaymentLink:', error);
      return res.status(500).json({
        success: false,
        message: error.message || 'Failed to generate payment link.',
        error: error.message,
      });
    }
  },

  /**
   * POST /RZHOOK or POST /RZHOOK/webhook or POST /api/payments/razorpay/webhook
   * Ingest Razorpay Webhook, verify HMAC-SHA256 signature, acquire row-level lock,
   * check idempotency, recalculate balances, and auto-close loan inside ACID transaction.
   */
  async handleRazorpayWebhook(req, res) {
    try {
      return await PaymentWebhookService.processPaymentWebhook(req, res, 'razorpay');
    } catch (error) {
      console.error('Error in handleRazorpayWebhook:', error);
      return res.status(500).json({
        success: false,
        message: 'Internal error processing Razorpay payment webhook.',
        error: error.message,
      });
    }
  },

  /**
   * POST /CFHOOK or POST /CFHOOK/webhook or POST /api/payments/cashfree/webhook
   * Ingest Cashfree Webhook, verify HMAC-SHA256 signature, acquire row-level lock,
   * check idempotency, recalculate balances, and auto-close loan inside ACID transaction.
   */
  async handleCashfreeWebhook(req, res) {
    try {
      return await PaymentWebhookService.processPaymentWebhook(req, res, 'cashfree');
    } catch (error) {
      console.error('Error in handleCashfreeWebhook:', error);
      return res.status(500).json({
        success: false,
        message: 'Internal error processing Cashfree payment webhook.',
        error: error.message,
      });
    }
  },

  /**
   * POST /api/payments/webhook
   * Unified Webhook endpoint automatically handling Cashfree, Razorpay, or generic gateways
   */
  async handleUnifiedWebhook(req, res) {
    try {
      return await PaymentWebhookService.processPaymentWebhook(req, res, 'cashfree');
    } catch (error) {
      console.error('Error in handleUnifiedWebhook:', error);
      return res.status(500).json({
        success: false,
        message: 'Internal error processing payment webhook.',
        error: error.message,
      });
    }
  },

  /**
   * GET /pay/:linkId or GET /CFHOOK or GET /CFHOOK/pay/:linkId
   * Serve dynamic, responsive Payment Gateway Checkout Page for Custom Payment Generation
   */
  async renderPaymentGatewayPage(req, res) {
    try {
      const queryLoanId = req.query?.loan_id || req.query?.loanId || req.query?.loan;
      if (process.env.PAYMENT_GATEWAY_REDIRECT_URL) {
        const redirBase = process.env.PAYMENT_GATEWAY_REDIRECT_URL.replace(/\/+$/, '');
        if (queryLoanId) {
          return res.redirect(`${redirBase}/?loan_id=${encodeURIComponent(queryLoanId)}`);
        }
        if (req.originalUrl && req.originalUrl.includes('RZHOOK')) {
          const queryStr = req.originalUrl.includes('?') ? req.originalUrl.substring(req.originalUrl.indexOf('?')) : '';
          return res.redirect(`${redirBase}/${queryStr}`);
        }
      }

      const linkId = req.params?.linkId || req.query?.link_id || req.query?.linkId;
      let loanId = queryLoanId ? String(queryLoanId).trim() : null;
      let paymentLinkRecord = null;

      if (linkId) {
        try {
          const [plRows] = await pool.query('SELECT * FROM cashfree_payment_links WHERE link_id = ? OR cf_link_id = ? LIMIT 1', [linkId, linkId]);
          if (plRows && plRows.length > 0) {
            paymentLinkRecord = plRows[0];
            if (paymentLinkRecord.loan_id && !loanId) {
              loanId = paymentLinkRecord.loan_id;
            }
          }
        } catch (plErr) {
          console.warn('Notice querying payment link record:', plErr.message);
        }

        if (!loanId) {
          const match = String(linkId).match(/LN[0-9]+/i) || String(linkId).match(/LN-[0-9]+/i);
          if (match) {
            loanId = match[0].replace('LN', 'LN-').replace('LN--', 'LN-');
          }
        }
      }

      let loan = null;
      if (loanId) {
        try {
          const cleanId = String(loanId).replace(/^LN-/i, '');
          const [rows] = await pool.query(
            'SELECT * FROM loan_accounts WHERE id = ? OR id = ? OR id LIKE ? LIMIT 1',
            [loanId, `LN-${cleanId}`, `%${cleanId}%`]
          );
          if (rows && rows.length > 0) {
            loan = rows[0];
            loanId = loan.id;
          }
        } catch (e) {
          console.warn('Notice querying loan for pay page:', e.message);
        }
      }

      const borrowerName = loan ? loan.borrower : 'Borrower Account';
      const dbOutstanding = loan ? Number(loan.outstanding || loan.total_repayable || loan.principal || 0) : 0;
      const queryAmount = req.query?.amount ? Number(req.query.amount) : null;
      const initialAmount = (queryAmount && !isNaN(queryAmount) && queryAmount > 0)
        ? queryAmount
        : (paymentLinkRecord && Number(paymentLinkRecord.amount) > 0
          ? Number(paymentLinkRecord.amount)
          : (dbOutstanding > 0 ? dbOutstanding : 1000));
      const loanRef = loan ? loan.id : (loanId || 'LN-8152');

      const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Friendly Salary Secured Payment Gateway | Loan ${loanRef}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; font-family: 'Outfit', -apple-system, sans-serif; }
    body { background: #0f172a; color: #f8fafc; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 24px; max-width: 460px; width: 100%; overflow: hidden; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5); }
    .header { background: linear-gradient(135deg, #042f2e 0%, #064e3b 100%); padding: 24px; text-align: center; border-bottom: 1px solid #0d9488; position: relative; }
    .badge { display: inline-flex; align-items: center; gap: 6px; background: rgba(13, 148, 136, 0.2); border: 1px solid #0d9488; color: #5eead4; font-size: 11px; font-weight: 700; padding: 4px 12px; border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 12px; }
    .logo { font-size: 22px; font-weight: 800; color: #ffffff; letter-spacing: -0.02em; }
    .logo span { color: #10b981; }
    .body { padding: 24px; }
    .amount-box { background: #0f172a; border: 1px solid #334155; border-radius: 16px; padding: 18px; text-align: center; margin-bottom: 18px; }
    .amount-label { font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 6px; }
    .amount-val { font-size: 32px; font-weight: 800; font-family: 'Space Mono', monospace; color: #38bdf8; }
    .custom-input-wrap { margin-top: 12px; position: relative; }
    .custom-input { width: 100%; background: #1e293b; border: 1.5px solid #475569; border-radius: 10px; padding: 10px 14px 10px 32px; color: #ffffff; font-size: 16px; font-weight: 700; font-family: 'Space Mono', monospace; outline: none; transition: border-color 0.2s; }
    .custom-input:focus { border-color: #6366f1; box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.2); }
    .currency-symbol { position: absolute; left: 14px; top: 50%; transform: translateY(-50%); color: #94a3b8; font-weight: 700; font-size: 15px; }
    .preset-chips { display: flex; gap: 6px; margin-top: 10px; flex-wrap: wrap; justify-content: center; }
    .chip { background: #334155; border: 1px solid #475569; border-radius: 6px; padding: 4px 10px; font-size: 11px; font-weight: 600; color: #cbd5e1; cursor: pointer; transition: all 0.15s; }
    .chip:hover, .chip.active { background: #0d9488; border-color: #10b981; color: #ffffff; }
    .meta-row { display: flex; justify-content: space-between; font-size: 12px; padding: 8px 0; border-bottom: 1px solid #334155; }
    .meta-row:last-child { border-bottom: none; }
    .meta-label { color: #94a3b8; }
    .meta-val { font-weight: 600; color: #f1f5f9; }
    .qr-container { background: #ffffff; border-radius: 16px; padding: 16px; text-align: center; margin: 18px 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
    .qr-img { width: 170px; height: 170px; border-radius: 8px; }
    .qr-caption { font-size: 11px; font-weight: 700; color: #1e293b; margin-top: 8px; }
    .upi-apps { display: flex; justify-content: center; gap: 8px; margin-bottom: 18px; }
    .app-pill { background: #334155; color: #cbd5e1; font-size: 11px; font-weight: 600; padding: 6px 12px; border-radius: 8px; border: 1px solid #475569; }
    .pay-btn { width: 100%; background: linear-gradient(135deg, #0d9488 0%, #047857 100%); color: #ffffff; border: none; padding: 14px; border-radius: 14px; font-size: 14px; font-weight: 700; cursor: pointer; transition: all 0.2s; box-shadow: 0 6px 18px rgba(13, 148, 136, 0.35); display: flex; align-items: center; justify-content: center; gap: 8px; }
    .pay-btn:hover { background: linear-gradient(135deg, #0f766e 0%, #065f46 100%); transform: translateY(-1px); }
    .footer { text-align: center; font-size: 11px; color: #64748b; margin-top: 16px; display: flex; align-items: center; justify-content: center; gap: 6px; }
    .success-card { display: none; text-align: center; padding: 24px 12px; }
    .success-icon { width: 64px; height: 64px; background: #065f46; color: #34d399; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 32px; margin: 0 auto 16px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div class="badge">🔒 Verified 256-Bit SSL Gateway</div>
      <div class="logo">Friendly<span>Salary</span></div>
      <p style="font-size: 11px; color: #a5b4fc; margin-top: 4px;">Loan Repayment & Custom Settlement Portal</p>
    </div>

    <div class="body" id="paymentContent">
      <div class="amount-box">
        <div class="amount-label">Payment Amount</div>
        <div class="amount-val" id="amountDisplay">₹${initialAmount.toFixed(2)}</div>
        
        <div class="custom-input-wrap">
          <span class="currency-symbol">₹</span>
          <input 
            type="number" 
            id="customAmountInput" 
            class="custom-input" 
            value="${initialAmount}" 
            min="1" 
            step="1"
            placeholder="Enter custom amount"
            oninput="handleAmountChange(this.value)"
          />
        </div>

        <div class="preset-chips">
          ${dbOutstanding > 0 ? `<button class="chip" onclick="setPresetAmount(${dbOutstanding})">Full Balance (₹${dbOutstanding})</button>` : ''}
          <button class="chip" onclick="setPresetAmount(1000)">₹1,000</button>
          <button class="chip" onclick="setPresetAmount(2000)">₹2,000</button>
          <button class="chip" onclick="setPresetAmount(5000)">₹5,000</button>
        </div>
      </div>

      <div style="background: #0f172a; border: 1px solid #334155; border-radius: 14px; padding: 12px 16px; margin-bottom: 18px;">
        <div class="meta-row">
          <span class="meta-label">Borrower Name</span>
          <span class="meta-val">${borrowerName}</span>
        </div>
        <div class="meta-row">
          <span class="meta-label">Loan Account Ref</span>
          <span class="meta-val" style="font-family: 'Space Mono', monospace; color: #818cf8;">${loanRef}</span>
        </div>
        <div class="meta-row">
          <span class="meta-label">Total Outstanding Balance</span>
          <span class="meta-val" style="font-family: 'Space Mono', monospace; color: #f59e0b;">₹${dbOutstanding.toFixed(2)}</span>
        </div>
        <div class="meta-row">
          <span class="meta-label">Payment Status</span>
          <span class="meta-val" style="color: #34d399;">Ready for Instant Processing</span>
        </div>
      </div>

      <div class="qr-container">
        <img id="upiQrImg" class="qr-img" src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=upi://pay?pa=${encodeURIComponent(process.env.UPI_VPA || 'instantmudra@icici')}%26pn=${encodeURIComponent(process.env.BRAND_NAME || 'Instant Mudra')}%26am=${initialAmount}%26tn=${loanRef}" alt="UPI QR Code" />
        <div class="qr-caption">Scan with Google Pay, PhonePe, Paytm, BHIM</div>
      </div>

      <div class="upi-apps">
        <span class="app-pill">GPay</span>
        <span class="app-pill">PhonePe</span>
        <span class="app-pill">Paytm</span>
        <span class="app-pill">BHIM / UPI</span>
      </div>

      <div style="display: flex; flex-direction: column; gap: 12px;">
        <button class="pay-btn" id="upiAppBtn" onclick="openUpiApp()" style="background: linear-gradient(135deg, #059669 0%, #10b981 100%); font-size: 13px; padding: 12px;">
          <span>⚡ Instant Pay via UPI App (GPay / PhonePe / Paytm)</span>
        </button>

        <button class="pay-btn" id="razorpayCheckoutBtn" onclick="launchRazorpayOfficialGateway()" style="background: linear-gradient(135deg, #0284c7 0%, #2563eb 100%); font-size: 13px; padding: 12px;">
          <span>💳 Pay via Razorpay Official Gateway (RZHOOK)</span>
        </button>
      </div>

      <div class="footer">
        <span>🔒 100% Secured 256-Bit SSL Friendly Salary RZHOOK Gateway</span>
      </div>
    </div>

    <div class="body success-card" id="successContent">
      <div class="success-icon">✓</div>
      <h2 style="font-size: 20px; font-weight: 800; color: #34d399;">Payment Successful!</h2>
      <p style="font-size: 13px; color: #94a3b8; margin-top: 6px;">Loan Account <strong style="color: #ffffff;">${loanRef}</strong> received payment.</p>
      
      <div style="background: #0f172a; border: 1px solid #065f46; border-radius: 14px; padding: 16px; margin: 20px 0; text-align: left; font-size: 12px;">
        <div class="meta-row"><span class="meta-label">Amount Paid</span><span class="meta-val" style="color: #34d399;" id="successPaidAmount">₹${initialAmount.toFixed(2)}</span></div>
        <div class="meta-row"><span class="meta-label">Transaction Ref</span><span class="meta-val" style="font-family: 'Space Mono', monospace;" id="txnRefDisplay">-</span></div>
        <div class="meta-row"><span class="meta-label">Status</span><span class="meta-val" style="color: #34d399;">RECONCILED & RECORDED</span></div>
      </div>

      <button class="pay-btn" style="background: #059669;" onclick="window.print()">
        📄 Print Official Clearance Receipt
      </button>
    </div>
  </div>

  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  <script>
    let currentAmount = ${initialAmount};
    const loanRef = "${loanRef}";

    function updatePaymentElements() {
      const safeAmount = Math.max(1, Number(currentAmount) || 1);
      document.getElementById('amountDisplay').innerText = '₹' + safeAmount.toFixed(2);
      
      const upiUrl = 'upi://pay?pa=' + encodeURIComponent('${process.env.UPI_VPA || 'instantmudra@icici'}') + '&pn=' + encodeURIComponent('${process.env.BRAND_NAME || 'Instant Mudra'}') + '&am=' + safeAmount + '&tn=' + encodeURIComponent(loanRef);
      const qrUrl = 'https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=' + encodeURIComponent(upiUrl);
      document.getElementById('upiQrImg').src = qrUrl;
    }

    function handleAmountChange(val) {
      const num = parseFloat(val);
      if (!isNaN(num) && num > 0) {
        currentAmount = num;
        updatePaymentElements();
      }
    }

    function setPresetAmount(amt) {
      currentAmount = amt;
      document.getElementById('customAmountInput').value = amt;
      updatePaymentElements();
    }

    function openUpiApp() {
      const safeAmount = Math.max(1, Number(currentAmount) || 1);
      const upiUrl = 'upi://pay?pa=' + encodeURIComponent('${process.env.UPI_VPA || 'instantmudra@icici'}') + '&pn=' + encodeURIComponent('${process.env.BRAND_NAME || 'Instant Mudra'}') + '&am=' + safeAmount + '&tn=' + encodeURIComponent(loanRef);
      window.location.href = upiUrl;
    }

    async function launchRazorpayOfficialGateway() {
      const btn = document.getElementById('razorpayCheckoutBtn');
      const safeAmount = Math.max(1, Number(currentAmount) || 1);
      if (btn) btn.innerHTML = '<span>Creating Razorpay Session...</span>';

      try {
        const res = await fetch('/api/payments/razorpay/create-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            loan_id: loanRef,
            amount: safeAmount,
            purpose: 'Collection Repayment for ' + loanRef
          })
        });

        const data = await res.json();
        if (data && data.success && data.data && data.data.rz_direct_url) {
          if (btn) btn.innerHTML = '<span>Redirecting to Gateway...</span>';
          window.location.href = data.data.rz_direct_url;
        } else if (data && data.success && data.data && data.data.link_url) {
          if (btn) btn.innerHTML = '<span>Redirecting...</span>';
          window.location.href = data.data.link_url;
        } else {
          openUpiApp();
          if (btn) btn.innerHTML = '<span>💳 Pay via Razorpay Official Gateway (RZHOOK)</span>';
        }
      } catch (err) {
        console.warn('Gateway error, fallback to direct UPI:', err);
        openUpiApp();
        if (btn) btn.innerHTML = '<span>💳 Pay via Razorpay Official Gateway (RZHOOK)</span>';
      }
    }
  </script>
</body>
</html>`;

      res.setHeader('Content-Type', 'text/html');
      return res.status(200).send(html);
    } catch (err) {
      console.error('Error rendering payment page:', err);
      return res.status(500).send('<h1>Error loading payment gateway</h1>');
    }
  },

  /**
   * POST /api/payments/process-checkout
   * Process and reconcile payment made from the checkout portal
   */
  async processCheckout(req, res) {
    // 1. Eliminate Client Bypass Flags
    if (req.body && (req.body.forceSuccess || req.body.force_success || req.body.bypass || req.body.bypassPayment)) {
      return res.status(403).json({
        status: 'error',
        code: 'PAYMENT_BYPASS_ATTEMPT_BLOCKED',
        message: 'Payment bypass flags are prohibited. All payments must be verified via official gateway response.',
        success: false,
      });
    }

    // 2. Enforce Strict Collection Policy: Collection Team cannot close loans directly
    const requesterRole = String(req.user?.role || req.user?.rawRole || '').toUpperCase();
    const panelType = String(req.headers['x-panel-type'] || '').toLowerCase();
    const isCollection = requesterRole.includes('COLLECTION') || ['manager', 'tl', 'tm', 'agent'].includes(panelType);

    if (isCollection) {
      return res.status(403).json({
        success: false,
        code: 'COLLECTION_LOAN_CLOSURE_RESTRICTED',
        message: 'Collection team members cannot close loans directly. All loan closures must be verified and approved by the Accounts Department upon reviewing uploaded payment proofs.',
      });
    }

    // 3. Prohibit mock/hardcoded checkout transactions. All payments must come through official gateway webhooks or Accounts approval.
    return res.status(403).json({
      success: false,
      code: 'DIRECT_MOCK_CHECKOUT_DISABLED',
      message: 'Direct payment recording without gateway verification is disabled. Collection team must upload payment proof via /api/dashboard/repayments/upload-screenshot for Accounts verification and official closure.',
    });
  },

  /**
   * Endpoint 1: Apply Waiver & Generate Payment Link
   * POST /api/payments/waiver/apply-link
   */
  async applyWaiverAndCreateLink(req, res) {
    try {
      const loan_id = req.body.loan_id || req.body.loanId;
      const payable_amount = req.body.payable_amount !== undefined ? req.body.payable_amount : req.body.payableAmount;
      const waiver_amount = req.body.waiver_amount !== undefined ? req.body.waiver_amount : req.body.waiverAmount;
      const reason = req.body.reason || req.body.waiver_reason || 'Financial Hardship / One-Time Settlement Concession';
      const supervisor_code = req.body.supervisor_code || req.body.supervisorCode || req.body.auth_code;

      const result = await WaiverService.applyWaiverAndCreateLink({
        loan_id,
        payable_amount,
        waiver_amount,
        reason,
        supervisor_code,
        authUser: req.user,
      });

      return res.status(200).json(result);
    } catch (error) {
      console.error('Error in applyWaiverAndCreateLink:', error);
      return res.status(400).json({
        success: false,
        message: error.message || 'Failed to apply waiver and generate payment link.',
      });
    }
  },

  /**
   * Endpoint 2: Expiry Cleanup Helper
   * POST /api/payments/waiver/cleanup-expired
   */
  async cleanupExpiredWaivers(req, res) {
    try {
      const purged = await WaiverService.cleanupExpiredWaivers();
      return res.status(200).json({
        success: true,
        message: `Successfully cleaned up ${purged} expired waiver(s).`,
        data: { purgedCount: purged },
      });
    } catch (error) {
      console.error('Error in cleanupExpiredWaivers:', error);
      return res.status(500).json({
        success: false,
        message: error.message || 'Failed to cleanup expired waivers.',
      });
    }
  },

  /**
   * Get Active Waiver Status for a Loan
   * GET /api/payments/waiver/status/:loanId
   */
  async getWaiverStatus(req, res) {
    try {
      const loanId = req.params.loanId || req.query.loanId;
      if (!loanId) {
        return res.status(400).json({ success: false, message: 'loanId is required' });
      }

      const statusData = await WaiverService.getWaiverStatus(loanId);
      return res.status(200).json({
        success: true,
        data: statusData,
      });
    } catch (error) {
      console.error('Error in getWaiverStatus:', error);
      return res.status(404).json({
        success: false,
        message: error.message || 'Failed to retrieve waiver status.',
      });
    }
  },
};

module.exports = PaymentController;
