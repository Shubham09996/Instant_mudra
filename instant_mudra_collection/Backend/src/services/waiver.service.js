/**
 * Time-Limited Loan Waiver and One-Time Settlement (OTS) Service
 * Implements financial calculations, 1-hour automatic expiration,
 * supervisor authorization audit, and payment gateway link orchestration.
 */

const { pool } = require('../config/db');
const CashfreeService = require('./cashfree.service');
const CollectionAuditService = require('./collectionAudit.service');
const { calculateLoanInterest } = require('../utils/interestCalculator');
const { invalidateDashboardCache } = require('./cache.service');

class WaiverService {
  /**
   * Endpoint 2 Helper: Expiry Cleanup Helper
   * Purges past expired waivers from loan_accounts (resets waiver_amount and waiver_expires_at to NULL).
   * Runs before payment link creation, loan fetch, or webhook processing.
   */
  async cleanupExpiredWaivers(connection = null) {
    const db = connection || pool;
    try {
      const [result] = await db.query(`
        UPDATE loan_accounts 
        SET waiver_amount = NULL, 
            waiver_expires_at = NULL, 
            updated_at = NOW() 
        WHERE waiver_expires_at IS NOT NULL 
          AND waiver_expires_at < NOW()
      `);

      if (result && result.affectedRows > 0) {
        console.log(`⏰ [Waiver Cleanup] Automatically purged ${result.affectedRows} expired waiver(s). Outstanding restored.`);
      }
      return result.affectedRows || 0;
    } catch (err) {
      console.warn('⚠️ [Waiver Cleanup Notice]:', err.message);
      return 0;
    }
  }

  /**
   * Financial Calculation Engine for Loan Waivers & Outstanding Balance
   * Outstanding = (Principal + Accrued Daily ROI + Accrued Penalty Fee) - Total Recovered Amount
   */
  calculateFinancials(loanRecord, options = {}) {
    const calc = calculateLoanInterest(loanRecord);
    const principal = calc.principal;
    const dailyRoiAccrued = calc.regularInterest;
    const penaltyFeeAccrued = calc.overdueInterest;
    const totalRecovered = calc.totalPaid;

    // Base Outstanding Balance
    const baseOutstanding = Math.max(0, (principal + dailyRoiAccrued + penaltyFeeAccrued) - totalRecovered);
    const currentOutstanding = baseOutstanding > 0 ? baseOutstanding : Number(loanRecord.outstanding || loanRecord.total_repayable || 0);

    const waivableInterestPenalty = calc.totalAccruedInterest; // Daily ROI + Penalty fee

    let calculatedDiscount = 0;
    const { preset, customPercent, customAmount, targetPayable } = options;

    if (preset === '20') {
      calculatedDiscount = Math.round(waivableInterestPenalty * 0.20);
    } else if (preset === '35') {
      calculatedDiscount = Math.round(waivableInterestPenalty * 0.35);
    } else if (preset === '50') {
      calculatedDiscount = Math.round(waivableInterestPenalty * 0.50);
    } else if (preset === 'principal_only' || preset === '100') {
      calculatedDiscount = waivableInterestPenalty; // 100% interest waiver (Principal Only)
    } else if (customPercent !== undefined && customPercent !== null && customPercent !== '') {
      const pct = Math.min(100, Math.max(0, Number(customPercent) || 0));
      calculatedDiscount = Math.round(currentOutstanding * (pct / 100));
    } else if (customAmount !== undefined && customAmount !== null && customAmount !== '') {
      calculatedDiscount = Number(customAmount) || 0;
    } else if (targetPayable !== undefined && targetPayable !== null && targetPayable !== '') {
      const payable = Math.max(1, Number(targetPayable) || 1);
      calculatedDiscount = Math.max(0, currentOutstanding - payable);
    }

    // Discount Bounds: waiverDiscount = Math.min(currentOutstanding, Math.max(0, waiverDiscountInput))
    const waiverDiscount = Math.min(currentOutstanding, Math.max(0, calculatedDiscount));

    // Minimum Payable Rule: finalPayable = Math.max(1, currentOutstanding - waiverDiscount)
    const finalPayable = Math.max(1, currentOutstanding - waiverDiscount);

    return {
      loanId: loanRecord.id,
      principal,
      disbursementDate: loanRecord.disbursed_on || loanRecord.disbursedDate,
      dueDate: loanRecord.due_date || loanRecord.dueDate,
      tenure: loanRecord.tenure || calc.tenureDays,
      dailyRoiRate: `${calc.dailyRatePercent}%`,
      dailyRoiAccrued,
      penaltyRate: `${calc.penalRatePercent}%`,
      penaltyFeeAccrued,
      totalAccruedInterest: waivableInterestPenalty,
      totalRecovered,
      currentOutstanding,
      waiverDiscount,
      finalPayable,
      isOverdue: calc.isOverdue,
      overdueDays: calc.overdueDays,
      tenurePeriodText: calc.tenurePeriodText,
    };
  }

  /**
   * Endpoint 1: Apply Waiver & Generate Payment Link
   * POST /api/payments/waiver/apply-link
   */
  async applyWaiverAndCreateLink({
    loan_id,
    payable_amount,
    waiver_amount,
    reason,
    supervisor_code,
    authUser = null,
  }) {
    if (!loan_id) {
      throw new Error('loan_id is required');
    }

    // 1. Mandatory Supervisor Approval & Reason Validation
    const cleanSupervisorCode = String(supervisor_code || '').trim();
    if (!cleanSupervisorCode) {
      throw new Error('Supervisor Authorization Code is required (e.g., SUP-CREDIT-9901).');
    }

    const cleanReason = String(reason || '').trim();
    if (!cleanReason) {
      throw new Error('Mandatory concession reason is required to approve a waiver.');
    }

    // 2. Purge past expired waivers across portfolio
    await this.cleanupExpiredWaivers();

    // 3. Fetch target loan record
    const [loans] = await pool.query(
      'SELECT * FROM loan_accounts WHERE id = ? OR id = ? LIMIT 1',
      [loan_id, String(loan_id).replace(/^LN-/i, '')]
    );

    if (!loans || loans.length === 0) {
      throw new Error(`Loan account ${loan_id} not found in database.`);
    }

    const targetLoan = loans[0];
    const calc = calculateLoanInterest(targetLoan);
    const dbOutstanding = calc.outstanding > 0 ? calc.outstanding : Number(targetLoan.outstanding || targetLoan.total_repayable || 0);

    // Verify loan is not already closed
    const loanStatus = String(targetLoan.status || '').trim().toLowerCase();
    if (loanStatus === 'closed' || loanStatus === 'paid' || loanStatus === 'settled' || calc.isPaid || dbOutstanding <= 0) {
      throw new Error(`Loan account ${loan_id} is already settled and closed. Waiver and payment links are disabled.`);
    }

    // 4. Validate Amount Bounds
    // finalPayable = Math.max(1, payable_amount) and finalWaiver = Math.max(0, waiver_amount)
    let finalPayable;
    let finalWaiver;

    if (waiver_amount !== undefined && waiver_amount !== null && !isNaN(Number(waiver_amount))) {
      finalWaiver = Math.max(0, Math.round(Number(waiver_amount)));
      finalPayable = payable_amount !== undefined && payable_amount !== null && !isNaN(Number(payable_amount))
        ? Math.max(1, Math.round(Number(payable_amount)))
        : Math.max(1, Math.round(dbOutstanding - finalWaiver));
    } else if (payable_amount !== undefined && payable_amount !== null && !isNaN(Number(payable_amount))) {
      finalPayable = Math.max(1, Math.round(Number(payable_amount)));
      finalWaiver = Math.max(0, Math.round(dbOutstanding - finalPayable));
    } else {
      finalPayable = Math.max(1, Math.round(dbOutstanding));
      finalWaiver = 0;
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      // 5. Update loan_accounts with 1-hour time-limited waiver
      await connection.query(
        `UPDATE loan_accounts 
         SET waiver_amount = ?, 
             waiver_expires_at = DATE_ADD(NOW(), INTERVAL 1 HOUR), 
             updated_at = NOW() 
         WHERE id = ?`,
        [finalWaiver, targetLoan.id]
      );

      // 6. Call Cashfree / PG API to create dynamic Payment Link
      const borrowerName = (targetLoan.borrower || 'Borrower').trim();
      const borrowerPhone = String(targetLoan.phone || '').replace(/\D/g, '').slice(-10);
      const borrowerEmail = (targetLoan.email || '').trim();
      const linkPurpose = `One-Time Settlement (Waiver: INR ${finalWaiver}) - ${targetLoan.id}`;

      const cfBase = (process.env.PUBLIC_SITE_URL || process.env.BACKEND_URL || 'https://instant-mudra-7.onrender.com').replace(/\/+$/, '');
      const cfNotify = process.env.CASHFREE_WEBHOOK_URL || `${(process.env.BACKEND_URL || 'https://instant-mudra-7.onrender.com').replace(/\/+$/, '')}/CFHOOK/api/payments/cashfree/webhook`;
      const pgResult = await CashfreeService.createPaymentLink({
        loanId: targetLoan.id,
        amount: finalPayable,
        customerPhone: borrowerPhone,
        customerName: borrowerName,
        customerEmail: borrowerEmail,
        purpose: linkPurpose,
        allowPartial: false,
        returnUrl: `${cfBase}/CFHOOK?loan_id=${targetLoan.id}`,
        notifyUrl: cfNotify,
      });

      const uniqueCplId = `cpl_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
      const linkId = pgResult.linkId || `pl_${targetLoan.id}_${Date.now()}`;
      const cfLinkId = pgResult.cfLinkId ? String(pgResult.cfLinkId) : null;
      const linkUrl = pgResult.linkUrl || `${cfBase}/CFHOOK?loan_id=${targetLoan.id}`;
      const cfDirectUrl = pgResult.cfDirectUrl || linkUrl;

      // 7. Insert record into cashfree_payment_links
      await connection.query(
        `INSERT INTO cashfree_payment_links 
         (link_id, cf_link_id, loan_id, customer_id, amount, link_currency, link_purpose, link_status, link_url, link_expiry_time, raw_response, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'INR', ?, 'ACTIVE', ?, DATE_ADD(NOW(), INTERVAL 1 HOUR), ?, NOW(), NOW())`,
        [
          linkId,
          cfLinkId,
          targetLoan.id,
          targetLoan.phone || borrowerPhone,
          finalPayable,
          linkPurpose,
          linkUrl,
          JSON.stringify(pgResult.raw || pgResult),
        ]
      );

      // 8. Insert audit entry into webhook_logs
      await connection.query(
        `INSERT INTO webhook_logs 
         (event, event_type, link_id, cf_link_id, order_id, signature_verified, status, raw_payload, received_at)
         VALUES ('WAIVER_PAYMENT_LINK_CREATED', 'WAIVER_PAYMENT_LINK_CREATED', ?, ?, ?, 1, 'GENERATED', ?, NOW())`,
        [
          linkId,
          cfLinkId,
          linkId,
          JSON.stringify({
            loan_id: targetLoan.id,
            payable_amount: finalPayable,
            waiver_amount: finalWaiver,
            reason: cleanReason,
            supervisor_code: cleanSupervisorCode,
            link_url: linkUrl,
            cf_direct_url: cfDirectUrl,
            officer: authUser?.name || 'Collection Officer',
          }),
        ]
      );

      await connection.commit();

      // 9. Invalidate Dashboard Cache
      invalidateDashboardCache(targetLoan.id);

      // Log collection audit action
      try {
        CollectionAuditService.logCollectionAction({ user: authUser }, {
          actionType: 'APPLY_WAIVER',
          loanId: targetLoan.id,
          borrowerName,
          description: `Applied ₹${finalWaiver.toLocaleString('en-IN')} waiver with PG link for ₹${finalPayable.toLocaleString('en-IN')} (Expires in 1 Hour, Auth: ${cleanSupervisorCode})`,
          details: {
            payableAmount: finalPayable,
            waiverAmount: finalWaiver,
            supervisorCode: cleanSupervisorCode,
            reason: cleanReason,
            linkId,
            linkUrl,
          },
        });
      } catch (e) {
        console.warn('Notice logging collection audit:', e.message);
      }

      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      return {
        success: true,
        message: `Waiver of ₹${finalWaiver.toLocaleString('en-IN')} approved by ${cleanSupervisorCode}. Payment link generated successfully (Valid for 1 Hour).`,
        data: {
          linkUrl,
          cfDirectUrl,
          expiresAt: expiresAt.toISOString(),
          validityMinutes: 60,
          payableAmount: finalPayable,
          waiverAmount: finalWaiver,
          linkId,
          loanId: targetLoan.id,
          borrowerName,
          supervisorCode: cleanSupervisorCode,
          reason: cleanReason,
        },
      };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  /**
   * Check active waiver status for a loan account
   */
  async getWaiverStatus(loanId) {
    await this.cleanupExpiredWaivers();

    const [loans] = await pool.query(
      'SELECT id, borrower, principal, disbursed_on, due_date, interest_rate, tenure, status, outstanding, total_repayable, total_paid, waiver_amount, waiver_expires_at FROM loan_accounts WHERE id = ? OR id = ? LIMIT 1',
      [loanId, String(loanId).replace(/^LN-/i, '')]
    );

    if (!loans || loans.length === 0) {
      throw new Error(`Loan account ${loanId} not found.`);
    }

    const row = loans[0];
    const waiverAmount = Number(row.waiver_amount || 0);
    const expiresAt = row.waiver_expires_at ? new Date(row.waiver_expires_at) : null;
    const isExpired = !expiresAt || expiresAt.getTime() <= Date.now();
    const remainingSeconds = !isExpired && expiresAt ? Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000)) : 0;

    const calc = calculateLoanInterest(row);
    const currentOutstanding = calc.outstanding > 0 ? calc.outstanding : Number(row.outstanding || row.total_repayable || 0);

    return {
      loanId: row.id,
      borrower: row.borrower,
      status: row.status,
      currentOutstanding,
      waiverAmount: isExpired ? 0 : waiverAmount,
      waiverExpiresAt: isExpired ? null : (expiresAt ? expiresAt.toISOString() : null),
      isExpired,
      remainingSeconds,
      totalAccruedInterest: calc.totalAccruedInterest,
      principal: calc.principal,
      penalFee: calc.penalFee,
    };
  }
}

module.exports = new WaiverService();
