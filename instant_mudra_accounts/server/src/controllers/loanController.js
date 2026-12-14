const { pool } = require('../config/db');

/**
 * Robust date parser for multi-format dates (DD-MM-YYYY, DD/MM/YYYY, YYYY-MM-DD, textual dates)
 */
function parseDateRobust(dateVal, endOfDay = false) {
  if (!dateVal) return null;
  if (dateVal instanceof Date) return isNaN(dateVal.getTime()) ? null : dateVal;
  const s = String(dateVal).trim();
  if (!s || s === '—' || s === '-' || s.toLowerCase() === 'on maturity' || s.toLowerCase() === 'calculated upon disbursal') return null;

  const h = endOfDay ? 23 : 10;
  const m = endOfDay ? 59 : 0;
  const sec = endOfDay ? 59 : 0;
  const ms = endOfDay ? 999 : 0;

  const dmyMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    const d = new Date(year, month, day, h, m, sec, ms);
    if (!isNaN(d.getTime())) return d;
  }

  const ymdMatch = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10) - 1;
    const day = parseInt(ymdMatch[3], 10);
    const d = new Date(year, month, day, h, m, sec, ms);
    if (!isNaN(d.getTime())) return d;
  }

  const cleanStr = s.replace(/Sept/i, 'Sep');
  const d = new Date(cleanStr);
  if (!isNaN(d.getTime())) {
    d.setHours(h, m, sec, ms);
    return d;
  }

  return null;
}

/**
 * GET /api/loans/overview
 * Fetches all leads that have status 'sent to accounts' in Credit Manager lead workflow,
 * along with summary metrics across the queue and selected lead details.
 */
/**
 * GET /api/loans/overview
 * Fetches all leads that have status 'sent to accounts' or approved in Credit Manager workflow,
 * along with summary metrics across the queue and selected lead details.
 * Ensures penny verification UTR is separated and NEVER mistaken for loan disbursal UTR.
 */
async function getLoanOverview(req, res, next) {
  try {
    const { userId, leadNumber, from_date, to_date, fromDate, toDate } = req.query;
    const effectiveFrom = from_date || fromDate || null;
    const effectiveTo = to_date || toDate || null;

    const sqlParams = [];
let dateCond = '';
    if (effectiveFrom) {
      dateCond += ` AND DATE(COALESCE(r.created_at, l.created_at)) >= '${effectiveFrom}'`;
    }
    if (effectiveTo) {
      dateCond += ` AND DATE(COALESCE(r.created_at, l.created_at)) <= '${effectiveTo}'`;
    }

    const sql = [
      "SELECT",
      "  l.id AS lead_record_id,",
      "  l.lead_number,",
      "  COALESCE(l.user_id, u.id) AS user_id,",
      "  COALESCE(l.loan_id, la.loan_account_number, '') AS centralized_loan_id,",
      "  l.cibil_score,",
      "  COALESCE(l.mobile, u.mobile_number, u.phone, '') AS mobile_number,",
      "  COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Borrower') AS borrower,",
      "  COALESCE(l.email, u.email, '') AS email,",
      "  COALESCE(lss.application_id, l.application_no, l.id) AS application_id,",
      "  COALESCE(l.loan_id, r.reloan_number, la.loan_account_number, '') AS centralized_loan_id,",
      "  COALESCE(cam.loan_amount, l.approved_amount, l.requested_amount, 0) AS requested_amount,",
      "  COALESCE(r.approved_amount, l.approved_amount, cam.loan_approved, 0) AS lead_approved_amount,",
      "  COALESCE(r.interest_rate, cam.roi_daily_percent, 1.0) AS lead_approved_roi,",
      "  COALESCE(r.tenure_days, cam.tenure_days, 7) AS lead_approved_tenure,",
      "  COALESCE(l.loan_purpose, 'Personal Loan') AS purpose,",
      "  COALESCE(r.status, l.status, '') AS workflow_status,",
      "  COALESCE(r.current_stage, l.current_stage, '') AS current_stage,",
      "  COALESCE(cm.name, l.reviewed_by, '') AS credit_manager,",
      "  COALESCE(cm.email, '') AS credit_manager_email,",
      "  l.created_at AS workflow_created_at,",
      "  l.updated_at AS workflow_updated_at,",
      "  COALESCE(b.bank_name, u.bank_name, 'Bank') AS bank_name,",
      "  COALESCE(b.account_number, u.account_number, '') AS bank_account_no,",
      "  COALESCE(b.account_holder_name, u.account_holder_name, l.name, '') AS bank_account_holder,",
      "  COALESCE(b.ifsc_code, u.ifsc_code, '') AS bank_ifsc,",
      "  COALESCE(fcu.utr, '') AS penny_verification_utr,",
      "  COALESCE(b.penny_drop_status, IF(fcu.is_verified = 1, 'VERIFIED', 'NOT_VERIFIED')) AS penny_drop_status,",
      "  COALESCE(u.employer_name, '') AS company_name,",
      "  COALESCE(u.monthly_income, l.monthly_income, 0) AS monthly_income,",
      "  COALESCE(r.created_at, l.created_at) AS application_date,",
      "  d.id AS disbursement_id,",
      "  d.amount AS disbursed_amount,",
      "  d.disbursed_at,",
      "  la.id AS loan_id_pk,",
      "  la.status AS loan_status,",
      "  la.disbursement_date AS loan_disbursed_date,",
      "  cam.id AS cam_id,",
      "  cam.loan_amount AS cam_loan_amount,",
      "  cam.roi_daily_percent AS cam_roi,",
      "  cam.tenure_days AS cam_tenure,",
      "  cam.processing_fee AS cam_processing_fee,",
      "  cam.gst_on_processing_fee AS cam_gst,",
      "  cam.net_disbursed_amount AS cam_net_amount,",
      "  cam.disbursal_date AS cam_disbursal_date,",
      "  cam.repay_date AS cam_repay_date,",
      "  cam.repayment_frequency AS cam_repay_frequency,",
      "  cam.total_amount_payable AS cam_total_payable,",
      "  cam.created_at AS cam_created_at,",
      "  cam.updated_at AS cam_updated_at,",
      "  COALESCE(b.enach_status, 'NOT_INITIATED') AS enach_status,",
      "  COALESCE(b.enach_mandate_id, '') AS enach_mandate_id,",
      "  COALESCE(b.enach_urn, '') AS enach_urn,",
      "  COALESCE(b.enach_auth_mode, 'ENACH') AS enach_auth_mode,",
      "  COALESCE(b.enach_max_amount, 0) AS enach_max_amount,",
      "  '' AS enach_start_date,",
      "  '' AS enach_end_date,",
      "  IF(r.id IS NOT NULL OR l.is_reloan = 1, 1, 0) AS is_reloan,",
      "  IF(r.id IS NOT NULL OR l.is_reloan = 1, COALESCE(r.reloan_cycle, l.reloan_cycle, 'R1'), '') AS reloan_cycle,",
      "  IF(r.id IS NOT NULL OR l.is_reloan = 1, COALESCE(r.previous_loan_id, l.previous_loan_id, ''), '') AS previous_loan_id,",
      "  IF(r.id IS NOT NULL OR l.is_reloan = 1, COALESCE(r.approved_amount, l.reloan_amount, 0), 0) AS reloan_amount,",
      "  r.id AS reloan_id,",
      "  r.created_at AS reloan_created_at,",
      "  r.status AS reloan_db_status",
      "FROM leads l",
      "LEFT JOIN users u ON (l.user_id = u.id OR l.id = u.id)",
      "LEFT JOIN reloans r ON (",
      "  r.id = (",
      "    SELECT id FROM reloans ",
      "    WHERE (lead_id = l.id OR user_id = l.user_id) ",
      "      AND status NOT IN ('REJECTED', 'CANCELLED') ",
      "    ORDER BY (status IN ('SENT_TO_ACCOUNT', 'SENT_TO_ACCOUNTS', 'DISBURSAL_PENDING')) DESC, id DESC ",
      "    LIMIT 1",
      "  )",
      ")",
      "LEFT JOIN cam_details cam ON (",
      "  cam.id = (",
      "    SELECT id FROM cam_details ",
      "    WHERE (lead_id = l.id OR lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci OR user_id = l.user_id)",
      "    ORDER BY (lead_id = l.id OR lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci) DESC, id DESC",
      "    LIMIT 1",
      "  )",
      ")",
      "LEFT JOIN customer_bank_accounts b ON (b.lead_id = l.id OR b.user_id = l.user_id)",
      "LEFT JOIN loans la ON (la.lead_id = l.id AND la.status = 'ACTIVE')",
      "LEFT JOIN panel_users cm ON (l.credit_assigned_to = cm.id OR l.credit_manager_id = cm.id)",
      "LEFT JOIN disbursements d ON (d.user_id = l.user_id)",
      ")",
      "WHERE (la.status IS NULL OR la.status != 'ACTIVE') " + dateCond + " AND (",
      "  LOWER(TRIM(REPLACE(COALESCE(r.status, l.status, ''), '_', ' '))) IN ('sent to account', 'sent to accounts', 'sent to account panel', 'sent to accounts panel', 'sanction accepted', 'disbursement pending', 'funds transferred') OR",
      "  UPPER(TRIM(REPLACE(COALESCE(r.status, l.status, ''), ' ', '_'))) IN ('SENT_TO_ACCOUNT', 'SENT_TO_ACCOUNTS', 'SANCTION_ACCEPTED', 'DISBURSEMENT_PENDING', 'FUNDS_TRANSFERRED') OR",
      "  LOWER(COALESCE(r.status, l.status, '')) LIKE '%sent%to%account%' OR",
      "  LOWER(COALESCE(r.status, l.status, '')) LIKE '%disburs%' OR",
      "  LOWER(COALESCE(r.current_stage, l.current_stage, '')) IN ('accounts', 'account', 'disbursal', 'disbursement')",
      ")",
      "AND (",
      "  (r.id IS NOT NULL AND LOWER(COALESCE(r.status, '')) NOT IN ('disbursed', 'completed', 'closed', 'rejected', 'cancelled')) OR",
      "  (r.id IS NULL AND LOWER(COALESCE(l.status, '')) NOT IN ('disbursed', 'completed', 'closed', 'rejected', 'cancelled'))",
      ")",
      ...(leadNumber ? ["AND (l.lead_number = ? OR l.id = ? OR l.loan_id = ?)"] : []),
      ...(userId ? ["AND (l.user_id = ? OR u.id = ?)"] : []),
      "ORDER BY l.id DESC;"
    ].join('\n');

    if (leadNumber) sqlParams.push(leadNumber, leadNumber, leadNumber);
    if (userId) sqlParams.push(userId, userId);

    let rows = [];
    try {
      const [dbRows] = await pool.query(sql, sqlParams);
      rows = dbRows;
    } catch (queryErr) {
      console.error('getLoanOverview query error:', queryErr.message);
      rows = [];
    }

    const dateOptions = { month: 'short', day: '2-digit', year: 'numeric' };
    const dateTimeOptions = { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true };

    const seenLeadMap = new Map();
    for (const row of rows) {
      const isReloan = Boolean(row.is_reloan || row.reloan_id);
      let isDisbursed = false;

      if (isReloan) {
        // For reloan: old disbursement from prior loan does not mark reloan as disbursed!
        const reloanDate = row.reloan_created_at ? new Date(row.reloan_created_at).getTime() : 0;
        const disbDate = row.disbursed_at ? new Date(row.disbursed_at).getTime() : 0;
        const hasRecentDisb = Boolean(row.disbursement_id && disbDate > reloanDate);
        const isReloanDbDisbursed = String(row.reloan_db_status || '').toUpperCase() === 'DISBURSED';
        const isLeadDbDisbursed = String(row.workflow_status || '').toUpperCase() === 'DISBURSED';
        isDisbursed = isReloanDbDisbursed || isLeadDbDisbursed || hasRecentDisb || row.loan_status === 'ACTIVE';
      } else {
        isDisbursed = (String(row.workflow_status || '').toUpperCase() === 'DISBURSED') || row.loan_status === 'ACTIVE';
      }

      // Rule: Once disbursed, lead belongs in Completed tab, NOT in active Overview queue!
      if (isDisbursed) {
        continue;
      }

      const rawUserId = row.user_id || row.lead_record_id;
      const leadId = row.lead_number || String(rawUserId);
      const dedupeKey = String(row.lead_record_id || leadId);

      // Rule: Prevent multiple rows of same lead appearing in UI
      if (seenLeadMap.has(dedupeKey)) {
        continue;
      }

      const requestedAmount = Number(row.requested_amount || 0);
      const sanctionedAmount = Number(row.lead_approved_amount) || Number(row.cam_loan_amount) || requestedAmount || 5000;

      const isCamApproved = Boolean(row.cam_id);
      const isWorkflowApproved = Boolean(
        (row.workflow_status && row.workflow_status.toLowerCase().includes('approve')) ||
        (row.workflow_status && row.workflow_status.toLowerCase().includes('sanction')) ||
        (row.workflow_status && row.workflow_status.toLowerCase().includes('account')) ||
        Number(row.lead_approved_amount) > 0
      );
      const isSanctioned = isCamApproved || isWorkflowApproved;

      const isEnachDone = Boolean(
        row.enach_mandate_id ||
        (row.enach_status && ['SUCCESS', 'ACTIVE', 'REGISTERED', 'COMPLETED', 'APPROVED'].includes(String(row.enach_status).toUpperCase()))
      );

      let disbursalStatus = "Pending";
      if (isEnachDone) {
        disbursalStatus = "Transferred";
      } else {
        disbursalStatus = "Pending";
      }

      const tenureDays = Number(row.lead_approved_tenure) || Number(row.cam_tenure) || 7;
      const dailyInterestRate = Number(row.lead_approved_roi) || Number(row.cam_roi) || 1.0;
      const processingFee = (!isReloan && Number(row.cam_processing_fee) > 0) ? Number(row.cam_processing_fee) : Number((sanctionedAmount * 0.10).toFixed(2));
      const gstAmount = (!isReloan && Number(row.cam_gst) > 0) ? Number(row.cam_gst) : Number((processingFee * 0.18).toFixed(2));
      const netAmount = (!isReloan && Number(row.cam_net_amount) > 0) ? Number(row.cam_net_amount) : Number((sanctionedAmount - processingFee - gstAmount).toFixed(2));

      const totalInterest = Number((sanctionedAmount * (dailyInterestRate / 100) * tenureDays).toFixed(2));
      const totalRepayable = (!isReloan && Number(row.cam_total_payable) > 0) ? Number(row.cam_total_payable) : Number((sanctionedAmount + totalInterest).toFixed(2));

      let dueDateStr = "Calculated Upon Disbursal";
      if (row.cam_repay_date) {
        const parsedRepay = parseDateRobust(row.cam_repay_date, false);
        dueDateStr = parsedRepay && !isNaN(parsedRepay.getTime()) 
          ? parsedRepay.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
          : String(row.cam_repay_date);
      }
      let daysRemaining = tenureDays;

      const sentToAccountsDate = row.workflow_updated_at || row.workflow_created_at || row.cam_created_at || row.application_date;
      let sentToAccountsAt = '—';
      if (sentToAccountsDate) {
        const d = new Date(sentToAccountsDate);
        if (!isNaN(d.getTime())) {
          sentToAccountsAt = d.toLocaleString('en-IN', dateTimeOptions);
        }
      }

      let disbursalDateStr = '';
      if (row.disbursed_at) {
        disbursalDateStr = new Date(row.disbursed_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      } else if (row.cam_disbursal_date) {
        const rawCam = String(row.cam_disbursal_date).trim();
        disbursalDateStr = rawCam;
      }

      const maskedAccount = row.bank_account_no && row.bank_account_no.length > 4 
        ? `****${row.bank_account_no.slice(-4)}` 
        : (row.bank_account_no || '—');

      const loanId = row.centralized_loan_id ? String(row.centralized_loan_id).trim() : '';

      seenLeadMap.set(dedupeKey, {
        id: leadId,
        leadId,
        loanId,
        rawUserId,
        applicationId: (row.application_no && !String(row.application_no).startsWith('APP-') ? row.application_no : '') || (row.application_id && !String(row.application_id).startsWith('APP-') ? row.application_id : '') || '',
        borrower: row.borrower,
        phone: row.mobile_number || '—',
        email: row.email || '—',
        purpose: row.purpose,
        stage: isDisbursed ? "Active Loan" : (isSanctioned ? "Sent to Accounts - Disbursal Queue" : "Credit Review"),
        isSanctioned,
        isDisbursed,
        isReloan: Boolean(row.is_reloan),
        reloanCycle: row.reloan_cycle || '',
        previousLoanId: row.previous_loan_id || '',
        reloanAmount: Number(row.reloan_amount || 0),
        requestedAmount,
        principal: sanctionedAmount,
        sanctionedAmount,
        processingFee,
        gstAmount,
        netAmount,
        interestRate: dailyInterestRate,
        tenure: tenureDays,
        tenureUnit: "days",
        disbursalDate: disbursalDateStr || undefined,
        disbursedOn: disbursalDateStr || "Awaiting Disbursal",
        dueDate: dueDateStr,
        repayDate: row.cam_repay_date || dueDateStr,
        repaymentFrequency: row.cam_repay_frequency || 'One Time Only',
        workflowStatus: row.workflow_status || 'SENT_TO_ACCOUNTS',
        disbursalStatus,
        status: disbursalStatus,
        outstanding: totalRepayable,
        totalRepayable,
        totalPaid: 0,
        nextDue: dueDateStr,
        nextAmount: totalRepayable,
        daysRemaining,
        company: row.company_name || '—',
        monthlyIncome: Number(row.monthly_income || 0),
        creditManager: row.credit_manager || 'Credit Manager',
        sentToAccountsAt,
        enachDone: isEnachDone,
        enachStatus: row.enach_status || (isEnachDone ? 'Active' : 'Pending'),
        enachMandateId: row.enach_mandate_id || '',
        enachUrn: row.enach_urn || '',
        enachAuthMode: row.enach_auth_mode || 'ENACH',
        // UTR submitted only when loan disbursal UTR exists - NOT penny drop UTR!
        utr: '',
        pennyVerificationUtr: row.penny_verification_utr || '',
        pennyDropStatus: row.penny_drop_status || 'NOT_VERIFIED',
        bank: {
          name: row.bank_name || 'Bank',
          accountNo: maskedAccount,
          rawAccountNo: row.bank_account_no || '',
          accountHolderName: row.bank_account_holder || row.borrower,
          ifsc: row.bank_ifsc || '—',
          utr: '',
          pennyDropUtr: row.penny_verification_utr || '—',
          pennyDropStatus: row.penny_drop_status || 'NOT_VERIFIED',
          disbursedAmount: 0,
          disbursedOn: 'Awaiting Disbursal',
        },
      });
    }

    const leads = Array.from(seenLeadMap.values());

    // Fetch authoritative historical totals from loans and leads tables in fundlelo_db
    let historyStats = {
      totalDisbursedCount: 0,
      totalSanctioned: 0,
      totalNetDisbursed: 0,
      totalProcessingFee: 0,
      totalGstEarned: 0,
      totalInterestAccrued: 0,
    };
    try {
      const [laRows] = await pool.query(`
        SELECT 
          COUNT(*) AS total_disbursed_count,
          COALESCE(SUM(principal_amount), 0) AS total_sanctioned,
          COALESCE(SUM(principal_amount - fees_amount), 0) AS total_net_disbursed,
          COALESCE(SUM(fees_amount), 0) AS total_deductions,
          COALESCE(SUM(interest_amount), 0) AS total_interest
        FROM loans
        WHERE status IN ('ACTIVE', 'CLOSED', 'OVERDUE') OR disbursement_date IS NOT NULL;
      `);

      const [disbursedLeads] = await pool.query(`
        SELECT 
          l.id,
          COALESCE(cam.loan_amount, l.approved_amount, l.requested_amount, 5000) AS sanctioned,
          COALESCE(cam.net_disbursed_amount, (COALESCE(cam.loan_amount, l.approved_amount, l.requested_amount, 5000) - COALESCE(cam.processing_fee, 500) - COALESCE(cam.gst_on_processing_fee, 90))) AS net_disbursed,
          COALESCE(cam.processing_fee, 500) AS fee,
          COALESCE(cam.gst_on_processing_fee, 90) AS gst,
          COALESCE(cam.interest_amount, (COALESCE(cam.loan_amount, l.approved_amount, l.requested_amount, 5000) * 0.07)) AS interest
        FROM leads l
        LEFT JOIN loans ex_ln ON (ex_ln.lead_id = l.id AND (ex_ln.status IN ('ACTIVE', 'CLOSED', 'OVERDUE') OR ex_ln.disbursement_date IS NOT NULL))
        LEFT JOIN cam_details cam ON (cam.lead_id = l.lead_number OR cam.lead_id = l.id)
        WHERE l.status = 'DISBURSED' AND ex_ln.id IS NULL;
      `);

      let totalCount = Number(laRows[0]?.total_disbursed_count || 0);
      let totalSanctioned = Number(laRows[0]?.total_sanctioned || 0);
      let totalNetDisbursed = Number(laRows[0]?.total_net_disbursed || 0);
      let totalDeductions = Number(laRows[0]?.total_deductions || 0);
      let totalFee = Number((totalDeductions / 1.18).toFixed(2));
      let totalGst = Number((totalDeductions - totalFee).toFixed(2));
      let totalInterest = Number(laRows[0]?.total_interest || 0);

      for (const dl of disbursedLeads) {
        totalCount += 1;
        totalSanctioned += Number(dl.sanctioned || 0);
        totalNetDisbursed += Number(dl.net_disbursed || 0);
        totalFee += Number(dl.fee || 0);
        totalGst += Number(dl.gst || 0);
        totalInterest += Number(dl.interest || 0);
      }

      historyStats = {
        totalDisbursedCount: totalCount,
        totalSanctioned: Number(totalSanctioned.toFixed(2)),
        totalNetDisbursed: Number(totalNetDisbursed.toFixed(2)),
        totalProcessingFee: Number(totalFee.toFixed(2)),
        totalGstEarned: Number(totalGst.toFixed(2)),
        totalInterestAccrued: Number(totalInterest.toFixed(2)),
      };
    } catch (err) {
      console.warn('[historyStats Notice]', err.message);
    }

    const now = new Date();
    const currentDateStr = now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

    // Summary statistics across all leads in queue
    const totalSanctionedAmount = leads.reduce((sum, l) => sum + (l.sanctionedAmount || l.requestedAmount || 0), 0);
    const totalNetDisbursable = leads.reduce((sum, l) => sum + (l.netAmount || 0), 0);
    const totalProcessingFees = leads.reduce((sum, l) => sum + (l.processingFee || 0), 0);
    const pendingDisbursals = leads.filter((l) => l.disbursalStatus === 'Pending' || l.disbursalStatus === 'Transferred' || l.disbursalStatus === 'UTR Submitted').length;
    const transferredCount = leads.filter((l) => l.disbursalStatus === 'Transferred').length;
    const utrSubmittedCount = leads.filter((l) => l.disbursalStatus === 'UTR Submitted').length;
    const disbursedCount = leads.filter((l) => l.disbursalStatus === 'Disbursed').length;
    const enachActiveCount = leads.filter((l) => l.enachDone).length;

    const summary = {
      totalLeads: leads.length,
      totalSanctionedAmount,
      totalNetDisbursable,
      totalProcessingFees,
      pendingDisbursals,
      transferredCount,
      utrSubmittedCount,
      disbursedCount,
      enachActiveCount,
      currentDate: currentDateStr,
      history: historyStats,
      totalDisbursedPrincipal: historyStats.totalSanctioned,
      totalNetFundsTransferred: historyStats.totalNetDisbursed,
      totalGstEarned: historyStats.totalGstEarned,
      totalFeeEarned: historyStats.totalProcessingFee,
      totalInterestEarned: historyStats.totalInterestAccrued,
      totalWorkCount: historyStats.totalDisbursedCount,
    };

    let selectedLead = leads[0] || null;
    if (leadNumber) {
      selectedLead = leads.find((l) => l.id.toLowerCase() === String(leadNumber).toLowerCase()) || selectedLead;
    } else if (userId) {
      selectedLead = leads.find((l) => String(l.rawUserId) === String(userId)) || selectedLead;
    }

    res.json({
      success: true,
      summary,
      leads,
      loan: selectedLead,
    });

      } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/loans/:id
 */
async function updateLoan(req, res, next) {
  try {
    const { id } = req.params;
    const { outstanding, totalPaid, status } = req.body;

    await pool.query(
      'UPDATE `loans` SET total_payable = COALESCE(?, total_payable), status = COALESCE(?, status), updated_at = NOW() WHERE id = ? OR loan_account_number = ?;',
      [outstanding, status, id, id]
    );

    res.json({ success: true, message: 'Loan updated successfully' });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getLoanOverview,
  updateLoan,
};

