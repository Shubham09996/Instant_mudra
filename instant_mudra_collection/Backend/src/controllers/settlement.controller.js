const { pool } = require('../config/db');
const { generateSettlementPdf } = require('../services/settlementPdf.service');
const EmailService = require('../services/email.service');
const CollectionAuditService = require('../services/collectionAudit.service');
const { calculateLoanInterest } = require('../utils/interestCalculator');
const WaiverService = require('../services/waiver.service');

const settlementController = {
  /**
   * Generates and dispatches the 3-Page Settlement Letter via Brevo Email
   * POST /api/settlement/send-email
   */
  async sendSettlementEmail(req, res) {
    try {
      const {
        loanId,
        recipientEmail,
        settlementAmount,
        settlementDate,
        authSignatoryName,
        authSignatoryRole,
        authPlace,
        borrowerPlace,
      } = req.body;

      if (!loanId) {
        return res.status(400).json({ success: false, message: 'loanId is required' });
      }

      // 1. Fetch Loan Account Record from MySQL
      const [loans] = await pool.query(
        'SELECT * FROM loan_accounts WHERE id = ? OR id = ? LIMIT 1',
        [loanId, loanId.replace('-', '')]
      );

      const loanRecord = loans && loans[0] ? loans[0] : null;

      // 2. Fetch User Profile for Address / Email if available
      let matchedAddress = '';
      let matchedEmail = recipientEmail || (loanRecord ? loanRecord.email : '');
      let borrowerName = loanRecord ? loanRecord.borrower : 'Borrower';
      let phone = loanRecord ? loanRecord.phone : '';

      try {
        const [profiles] = await pool.query(
          'SELECT address, personal_email, full_name, phone_number FROM user_profiles WHERE phone_number LIKE ? OR full_name LIKE ? LIMIT 1',
          [`%${phone.replace(/\D/g, '').slice(-10)}%`, `%${borrowerName}%`]
        );
        if (profiles && profiles.length > 0) {
          if (profiles[0].address) matchedAddress = profiles[0].address;
          if (!matchedEmail && profiles[0].personal_email) matchedEmail = profiles[0].personal_email;
        }
      } catch (profErr) {
        console.warn('Notice querying user_profiles for settlement email:', profErr.message);
      }

      const targetEmail = (recipientEmail || matchedEmail || 'team@friendlysalary.com').trim();
      const finalSettlementAmount = Number(settlementAmount) || (loanRecord ? Math.round(Number(loanRecord.principal) * 0.7) : 3500);
      const finalSettlementDate = settlementDate || new Date(Date.now() + 5 * 86400000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

      // 3. Generate 3-Page Vector PDF Buffer
      const pdfBuffer = await generateSettlementPdf({
        loanId: loanRecord ? loanRecord.id : loanId,
        borrowerName: borrowerName,
        borrowerAddress: matchedAddress,
        borrowerPhone: phone ? `+91 ${phone.replace(/\D/g, '').slice(-10)}` : '',
        borrowerEmail: targetEmail,
        disbursedDate: loanRecord ? loanRecord.disbursed_on : '',
        dueDate: loanRecord ? loanRecord.due_date : '',
        principal: loanRecord ? Number(loanRecord.principal) : 0,
        bankDisbursedAmount: loanRecord ? Number(loanRecord.bank_disbursed_amount || loanRecord.principal) : 0,
        totalDue: loanRecord ? Number(loanRecord.total_repayable || loanRecord.outstanding) : 0,
        settlementAmount: finalSettlementAmount,
        settlementDate: finalSettlementDate,
        authSignatoryName: authSignatoryName || (loanRecord ? loanRecord.assigned_agent : 'Collection Officer'),
        authSignatoryRole: authSignatoryRole || 'Authorized Signatory',
        authPlace: authPlace || 'Jaipur, Rajasthan',
        borrowerPlace: borrowerPlace || 'Delhi, India',
      });

      // 4. Send Email via Brevo
      const emailResult = await EmailService.sendSettlementLetterEmail({
        borrowerName,
        borrowerEmail: targetEmail,
        loanId: loanRecord ? loanRecord.id : loanId,
        settlementAmount: finalSettlementAmount,
        settlementDate: finalSettlementDate,
        pdfBuffer,
      });

      // 5. Log activity record in collection activities table
      try {
        await pool.query(
          `INSERT INTO collection_activities (loan_id, user_name, type, outcome, notes, agent_name, created_at)
           VALUES (?, ?, 'email', 'reached', ?, ?, NOW())`,
          [
            loanRecord ? loanRecord.id : loanId,
            borrowerName,
            `Sent Official 3-Page Waqt Finance Settlement Letter to ${targetEmail} for amount ₹${finalSettlementAmount.toLocaleString('en-IN')}`,
            authSignatoryName || 'System',
          ]
        );
      } catch (actErr) {
        console.warn('Notice recording activity for settlement email dispatch:', actErr.message);
      }

      CollectionAuditService.logCollectionAction(req, {
        actionType: 'CREATE_OTS_OFFER',
        loanId: loanRecord ? loanRecord.id : loanId,
        borrowerName,
        description: `Dispatched 3-Page Settlement Letter to ${targetEmail} for amount ₹${finalSettlementAmount.toLocaleString('en-IN')} (Valid till: ${finalSettlementDate})`,
        details: {
          recipientEmail: targetEmail,
          settlementAmount: finalSettlementAmount,
          settlementDate: finalSettlementDate,
          signatory: authSignatoryName || null,
        },
      });

      return res.json({
        success: true,
        message: `Settlement Letter with 3-Page PDF successfully emailed to ${targetEmail}`,
        messageId: emailResult.messageId,
        recipient: targetEmail,
        settlementAmount: finalSettlementAmount,
        settlementDate: finalSettlementDate,
      });
    } catch (err) {
      console.error('❌ Error in sendSettlementEmail controller:', err);
      return res.status(500).json({
        success: false,
        message: err.message || 'Failed to dispatch settlement letter email',
      });
    }
  },

  /**
   * Generates and returns binary 3-Page PDF for direct browser download / preview
   * GET /api/settlement/download-pdf/:loanId
   */
  async downloadSettlementPdf(req, res) {
    try {
      const { loanId } = req.params;
      const { settlementAmount, settlementDate } = req.query;

      const [loans] = await pool.query(
        'SELECT * FROM loan_accounts WHERE id = ? OR id = ? LIMIT 1',
        [loanId, loanId.replace('-', '')]
      );

      const loanRecord = loans && loans[0] ? loans[0] : null;
      const borrowerName = loanRecord ? loanRecord.borrower : 'Borrower';
      const phone = loanRecord ? loanRecord.phone : '';

      let matchedAddress = '';
      let matchedEmail = loanRecord ? loanRecord.email : '';
      if (loanRecord) {
        try {
          const [profiles] = await pool.query(
            'SELECT address, personal_email FROM user_profiles WHERE phone_number LIKE ? OR full_name LIKE ? LIMIT 1',
            [`%${phone.replace(/\D/g, '').slice(-10)}%`, `%${borrowerName}%`]
          );
          if (profiles && profiles.length > 0) {
            if (profiles[0].address) matchedAddress = profiles[0].address;
            if (!matchedEmail && profiles[0].personal_email) matchedEmail = profiles[0].personal_email;
          }
        } catch (_) {}
      }

      const pdfBuffer = await generateSettlementPdf({
        loanId: loanRecord ? loanRecord.id : loanId,
        borrowerName: borrowerName,
        borrowerAddress: matchedAddress,
        borrowerPhone: phone ? `+91 ${phone.replace(/\D/g, '').slice(-10)}` : '',
        borrowerEmail: matchedEmail || '',
        disbursedDate: loanRecord ? loanRecord.disbursed_on : '',
        dueDate: loanRecord ? loanRecord.due_date : '',
        principal: loanRecord ? Number(loanRecord.principal) : 0,
        bankDisbursedAmount: loanRecord ? Number(loanRecord.bank_disbursed_amount || loanRecord.principal) : 0,
        totalDue: loanRecord ? Number(loanRecord.total_repayable || loanRecord.outstanding) : 0,
        settlementAmount: Number(settlementAmount) || (loanRecord ? Math.round(Number(loanRecord.principal) * 0.7) : 0),
        settlementDate: settlementDate || new Date(Date.now() + 5 * 86400000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename=Loan_Settlement_Letter_${loanId}.pdf`);
      return res.send(pdfBuffer);
    } catch (err) {
      console.error('❌ Error in downloadSettlementPdf controller:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  /**
   * Applies or clears a 1-hour expiring waiver on a loan account
   * POST /api/settlement/apply-waiver
   */
  async applyWaiver(req, res) {
    try {
      const { loanId, waiverAmount, durationMinutes = 60 } = req.body;

      if (!loanId) {
        return res.status(400).json({ success: false, message: 'loanId is required' });
      }

      const numWaiver = Math.max(0, Number(waiverAmount) || 0);

      // 1. Fetch Loan Account Record
      const [loans] = await pool.query(
        'SELECT * FROM loan_accounts WHERE id = ? OR id = ? LIMIT 1',
        [loanId, loanId.replace('-', '')]
      );

      if (!loans || loans.length === 0) {
        return res.status(404).json({ success: false, message: `Loan account ${loanId} not found.` });
      }

      const loanRecord = loans[0];
      const primaryId = loanRecord.id;

      if (numWaiver <= 0) {
        // Clear waiver
        await pool.query(
          `UPDATE loan_accounts SET waiver_amount = NULL, waiver_expires_at = NULL, updated_at = NOW() WHERE id = ?`,
          [primaryId]
        );

        return res.json({
          success: true,
          message: 'Waiver cleared successfully',
          data: {
            loanId: primaryId,
            waiverAmount: 0,
            waiverExpiresAt: null,
            isExpired: true,
            remainingSeconds: 0,
          },
        });
      }

      // Strict Rule: Waiver CAN ONLY be applied on accrued interest/penalties, NEVER on principal.
      // If loan was disbursed today (Day 0) or accrued interest is ₹0, waiver is strictly prohibited.
      const interestCalc = calculateLoanInterest(loanRecord);
      const totalAccruedInterest = Number(interestCalc.totalAccruedInterest || 0);

      if (interestCalc.isDisbursalDay || totalAccruedInterest <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Waiver cannot be granted because accrued interest is ₹0 (Disbursal Day / 0% interest). Waivers can only be applied on accrued interest or penalty charges, not on principal amount.',
          data: {
            loanId: primaryId,
            isDisbursalDay: Boolean(interestCalc.isDisbursalDay),
            totalAccruedInterest: 0,
            principal: interestCalc.principal,
          },
        });
      }

      if (numWaiver > totalAccruedInterest) {
        return res.status(400).json({
          success: false,
          message: `Waiver amount (₹${numWaiver.toLocaleString('en-IN')}) exceeds total accrued interest & penalties (₹${totalAccruedInterest.toLocaleString('en-IN')}). Maximum allowable waiver is ₹${totalAccruedInterest.toLocaleString('en-IN')}.`,
          data: {
            loanId: primaryId,
            maxAllowableWaiver: totalAccruedInterest,
            requestedWaiver: numWaiver,
            principal: interestCalc.principal,
          },
        });
      }

      // Calculate expiry: 1 hour from now (or specified durationMinutes)
      const expiryMinutes = Number(durationMinutes) || 60;
      await pool.query(
        `UPDATE loan_accounts 
         SET waiver_amount = ?, 
             waiver_expires_at = DATE_ADD(NOW(), INTERVAL ? MINUTE), 
             updated_at = NOW() 
         WHERE id = ?`,
        [numWaiver, expiryMinutes, primaryId]
      );

      // Fetch updated record with exact DB expiry timestamp
      const [updated] = await pool.query(
        'SELECT id, borrower, principal, total_repayable, total_paid, waiver_amount, waiver_expires_at FROM loan_accounts WHERE id = ?',
        [primaryId]
      );

      const updatedRow = updated[0];
      const expiresAt = updatedRow.waiver_expires_at ? new Date(updatedRow.waiver_expires_at) : null;
      const remainingSeconds = expiresAt ? Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000)) : 0;

      // Log collection audit action
      try {
        CollectionAuditService.logCollectionAction(req, {
          actionType: 'APPLY_WAIVER',
          loanId: primaryId,
          borrowerName: updatedRow.borrower,
          description: `Applied ₹${numWaiver.toLocaleString('en-IN')} waiver valid for ${expiryMinutes} minutes (Expires at: ${expiresAt ? expiresAt.toISOString() : 'N/A'})`,
          details: {
            waiverAmount: numWaiver,
            expiresAt: expiresAt ? expiresAt.toISOString() : null,
            durationMinutes: expiryMinutes,
          },
        });
      } catch (auditErr) {
        console.warn('Notice logging audit for waiver:', auditErr.message);
      }

      return res.json({
        success: true,
        message: `Waiver of ₹${numWaiver.toLocaleString('en-IN')} applied successfully (Valid for 1 Hour)`,
        data: {
          loanId: primaryId,
          waiverAmount: numWaiver,
          waiverExpiresAt: expiresAt ? expiresAt.toISOString() : null,
          remainingSeconds,
          isExpired: false,
        },
      });
    } catch (err) {
      console.error('❌ Error in applyWaiver controller:', err);
      return res.status(500).json({ success: false, message: err.message || 'Failed to apply waiver' });
    }
  },

  /**
   * Retrieves active waiver status for a loan account
   * GET /api/settlement/waiver-status/:loanId
   */
  async getWaiverStatus(req, res) {
    try {
      const { loanId } = req.params;
      await WaiverService.cleanupExpiredWaivers();

      const [loans] = await pool.query(
        'SELECT id, borrower, principal, disbursed_on, due_date, interest_rate, tenure, status, total_paid, waiver_amount, waiver_expires_at FROM loan_accounts WHERE id = ? OR id = ? LIMIT 1',
        [loanId, loanId.replace('-', '')]
      );

      if (!loans || loans.length === 0) {
        return res.status(404).json({ success: false, message: 'Loan account not found' });
      }

      const row = loans[0];
      let waiverAmount = Number(row.waiver_amount || 0);
      const expiresAt = row.waiver_expires_at ? new Date(row.waiver_expires_at) : null;
      const isExpired = !expiresAt || expiresAt.getTime() <= Date.now();

      if (isExpired && waiverAmount > 0) {
        // Auto-clean expired waiver
        await pool.query(
          'UPDATE loan_accounts SET waiver_amount = NULL, waiver_expires_at = NULL, updated_at = NOW() WHERE id = ?',
          [row.id]
        ).catch(() => {});
        waiverAmount = 0;
      }

      const remainingSeconds = !isExpired && expiresAt ? Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000)) : 0;
      const interestCalc = calculateLoanInterest(row);
      const totalAccruedInterest = Number(interestCalc.totalAccruedInterest || 0);

      return res.json({
        success: true,
        data: {
          loanId: row.id,
          waiverAmount: isExpired ? 0 : waiverAmount,
          waiverExpiresAt: isExpired ? null : (expiresAt ? expiresAt.toISOString() : null),
          isExpired,
          remainingSeconds,
          maxAllowableWaiver: totalAccruedInterest,
          isDisbursalDay: Boolean(interestCalc.isDisbursalDay),
          totalAccruedInterest,
        },
      });
    } catch (err) {
      console.error('❌ Error in getWaiverStatus controller:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  },
};

module.exports = settlementController;
