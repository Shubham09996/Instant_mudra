const { pool } = require('../config/db');
const { sendDisbursalWhatsAppNotification } = require('../services/whatsappService');
const juspayService = require('../services/juspayService');
const { getSanitizedConfig } = require('../config/juspay');

// In-memory status tracking for active manual transfer stage before UTR is persisted
const transferState = new Map();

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
 * Helper to generate today's batch ID
 */
function getTodayBatchId(count = 0) {
  const d = new Date();
  const year = d.getFullYear();
  const month = d.toLocaleString('en-US', { month: 'short' }).toUpperCase();
  const day = String(d.getDate()).padStart(2, '0');
  return `BATCH-${month}${day}-${year}-${String(count || 1).padStart(4, '0')}`;
}

/**
 * GET /api/disbursals
 * Fetches only Credit Manager Approved / Sanctioned leads that are pending disbursal
 * (Excludes already disbursed loans so they automatically leave the disbursal queue)
 * Ensures penny verification UTR is separated and NEVER mistaken for loan disbursal UTR.
 */
async function getDisbursals(req, res, next) {
  try {
    const { from_date, to_date, fromDate, toDate } = req.query;
    const effectiveFrom = from_date || fromDate || null;
    const effectiveTo = to_date || toDate || null;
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
      "  COALESCE(r.reloan_number, l.loan_id, la.loan_account_number, '') AS centralized_loan_id,",
      "  COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,''))) AS name,",
      "  COALESCE(l.mobile, u.mobile_number, u.phone, '') AS mobile,",
      "  COALESCE(l.email, u.email, '') AS email,",
      "  COALESCE(l.application_no, l.id) AS application_id,",
      "  COALESCE(r.approved_amount, cam.loan_amount, l.approved_amount, l.requested_amount, 0) AS sanctioned,",
      "  COALESCE(r.approved_amount, l.approved_amount, 0) AS approved_amount,",
      "  COALESCE(cam.processing_fee, 0) AS cam_processing_fee,",
      "  COALESCE(cam.gst_on_processing_fee, 0) AS cam_gst,",
      "  COALESCE(cam.documentation_charges, 0) AS cam_doc_charges,",
      "  COALESCE(cam.other_charges, 0) AS cam_other_charges,",
      "  COALESCE(cam.total_charges, 0) AS cam_total_charges,",
      "  COALESCE(cam.net_disbursed_amount, 0) AS cam_net_amount,",
      "  COALESCE(r.interest_rate, cam.roi_daily_percent) AS cam_roi,",
      "  COALESCE(r.tenure_days, cam.tenure_days) AS cam_tenure,",
      "  COALESCE(cam.repay_date, '') AS cam_repay_date,",
      "  COALESCE(cam.total_amount_payable, 0) AS cam_total_payable,",
      "  l.loan_purpose AS purpose,",
      "  COALESCE(r.status, l.status, '') AS workflow_status,",
      "  COALESCE(r.current_stage, l.current_stage, '') AS current_stage,",
      "  COALESCE(cm.name, l.reviewed_by, '') AS reviewed_by,",
      "  COALESCE(b.bank_name, u.bank_name, '') AS bank,",
      "  COALESCE(b.account_number, u.account_number, '') AS account_no,",
      "  COALESCE(b.account_holder_name, u.account_holder_name, l.name, '') AS account_holder_name,",
      "  COALESCE(b.ifsc_code, u.ifsc_code, '') AS ifsc,",
      "  '' AS penny_verification_utr,",
      "  0 AS is_penny_verified,",
      "  d.id AS disbursement_id,",
      "  la.status AS loan_status,",
      "  d.amount AS disbursed_amount,",
      "  d.disbursed_at,",
      "  cam.disbursal_date AS cam_disbursal_date,",
      "  COALESCE(r.created_at, l.created_at) AS application_created_at,",
      "  COALESCE(b.enach_status, 'NOT_INITIATED') AS enach_status,",
      "  COALESCE(b.enach_mandate_id, '') AS enach_mandate_id,",
      "  COALESCE(b.enach_urn, '') AS enach_urn,",
      "  COALESCE(b.enach_auth_mode, 'ENACH') AS enach_auth_mode,",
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
      "WHERE (la.status IS NULL OR la.status != 'ACTIVE' OR l.status IN ('SENT_TO_ACCOUNT', 'SENT_TO_ACCOUNTS') OR l.current_stage IN ('ACCOUNTS', 'ACCOUNT')) " + dateCond + " AND (",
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
      "ORDER BY l.id DESC;"
    ].join('\n');

    let rows = [];
    try {
      const [dbRows] = await pool.query(sql);
      rows = dbRows;
    } catch (qErr) {
      console.error('getDisbursals query error:', qErr.message);
      rows = [];
    }

    const seenUserMap = new Map();
    for (const r of rows) {
      const isReloan = Boolean(r.is_reloan || r.reloan_id);
      let isDisbursed = false;

      if (isReloan) {
        // For reloan: old disbursement from prior loan does not mark reloan as disbursed!
        const reloanDate = r.reloan_created_at ? new Date(r.reloan_created_at).getTime() : 0;
        const disbDate = r.disbursed_at ? new Date(r.disbursed_at).getTime() : 0;
        const hasRecentDisb = Boolean(r.disbursement_id && disbDate > reloanDate);
        const isReloanDbDisbursed = String(r.reloan_db_status || '').toUpperCase() === 'DISBURSED';
        const isLeadDbDisbursed = String(r.workflow_status || '').toUpperCase() === 'DISBURSED';
        isDisbursed = isReloanDbDisbursed || isLeadDbDisbursed || hasRecentDisb;
      } else {
        const hasExistingDisb = Boolean(r.disbursement_id);
        const isDbDisbursed = String(r.workflow_status || '').toUpperCase() === 'DISBURSED';
        const isExplicitlyInAccounts = ['SENT_TO_ACCOUNT', 'SENT_TO_ACCOUNTS'].includes(String(r.workflow_status || '').toUpperCase()) ||
          ['ACCOUNTS', 'ACCOUNT'].includes(String(r.current_stage || '').toUpperCase());

        if (isExplicitlyInAccounts && !hasExistingDisb && !isDbDisbursed) {
          isDisbursed = false;
        } else if (hasExistingDisb || isDbDisbursed) {
          isDisbursed = true;
        } else {
          const isLoanActive = String(r.loan_status || '').toUpperCase() === 'ACTIVE';
          isDisbursed = isLoanActive;
        }
      }

      if (isDisbursed) {
        continue;
      }

      const rawUserId = r.user_id || r.lead_record_id;
      const dedupeKey = String(r.lead_record_id || r.lead_number);
      if (seenUserMap.has(dedupeKey)) {
        continue;
      }

      const sanctioned = Number(r.sanctioned) || Number(r.approved_amount) || 0;
      const processingFee = (!isReloan && Number(r.cam_processing_fee) > 0) 
        ? Number(r.cam_processing_fee) 
        : Number((sanctioned * 0.10).toFixed(2));
      const gstAmount = (!isReloan && Number(r.cam_gst) > 0) 
        ? Number(r.cam_gst) 
        : Number((processingFee * 0.18).toFixed(2));
      const docCharges = (!isReloan && Number(r.cam_doc_charges) > 0)
        ? Number(r.cam_doc_charges)
        : (isReloan ? 0 : 295); // Rs 250 + 18% GST (Rs 45) = Rs 295
      const cfCharges = (!isReloan && Number(r.cam_other_charges) > 0)
        ? Number(r.cam_other_charges)
        : (isReloan ? 0 : 118); // Rs 100 + 18% GST (Rs 18) = Rs 118
      const totalCharges = (!isReloan && Number(r.cam_total_charges) > 0)
        ? Number(r.cam_total_charges)
        : Number((processingFee + gstAmount + docCharges + cfCharges).toFixed(2));
      const netAmount = (!isReloan && Number(r.cam_net_amount) > 0) 
        ? Number(r.cam_net_amount) 
        : Number((sanctioned - totalCharges).toFixed(2));

      const roiDaily = Number(r.cam_roi) || 1.0;
      const tenureDays = Number(r.cam_tenure) || 7;
      const totalInterest = Number((sanctioned * (roiDaily / 100) * tenureDays).toFixed(2));
      const totalPayable = (!isReloan && Number(r.cam_total_payable) > 0)
        ? Number(r.cam_total_payable)
        : Number((sanctioned + totalInterest).toFixed(2));

      const id = `U${String(rawUserId).padStart(3, '0')}`;
      const leadId = r.lead_number || String(rawUserId);
      const loanId = r.centralized_loan_id ? String(r.centralized_loan_id).trim() : '';

      const isEnachDone = Boolean(
        r.enach_mandate_id ||
        (r.enach_status && ['SUCCESS', 'ACTIVE', 'REGISTERED', 'COMPLETED', 'APPROVED'].includes(String(r.enach_status).toUpperCase()))
      );

      // Automated state resolution for active disbursal queue - all approved leads open for UTR entry
      let status = "Transferred";
      const cachedState = transferState.get(rawUserId) || transferState.get(id) || transferState.get(r.lead_record_id);
      if (cachedState) {
        status = cachedState;
      }

      const fullAccountNo = r.account_no ? String(r.account_no).trim() : '—';

      const dateOptions = { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true };
      let submittedAt = '';
      if (r.disbursed_at) {
        submittedAt = new Date(r.disbursed_at).toLocaleDateString('en-IN', dateOptions);
      } else if (r.cam_disbursal_date) {
        submittedAt = String(r.cam_disbursal_date).trim();
      } else if (r.application_created_at) {
        submittedAt = new Date(r.application_created_at).toLocaleDateString('en-IN', dateOptions);
      }

      seenUserMap.set(dedupeKey, {
        id,
        rawUserId,
        leadRecordId: r.lead_record_id,
        name: r.name,
        mobile: r.mobile || '',
        email: r.email || '',
        leadId,
        loanId,
        applicationId: (r.application_id && !String(r.application_id).startsWith('APP-') ? r.application_id : '') || '',
        sanctioned,
        processingFee,
        gstAmount,
        docCharges,
        cfCharges,
        totalCharges,
        totalDeductions: totalCharges,
        netAmount,
        bank: r.bank,
        accountNo: fullAccountNo,
        rawAccountNo: r.account_no || '',
        accountHolderName: r.account_holder_name,
        ifsc: r.ifsc || '—',
        status,
        workflowStatus: r.workflow_status,
        currentStage: r.current_stage || '',
        reviewedBy: r.reviewed_by || 'Credit Manager',
        utr: status === 'UTR Submitted' ? (transferState.get(`${id}_utr`) || '') : '',
        pennyVerificationUtr: r.penny_verification_utr || '',
        isPennyVerified: Boolean(r.penny_verification_utr || r.is_penny_verified),
        camRoi: roiDaily,
        camTenure: tenureDays,
        repayDate: r.cam_repay_date || '',
        totalPayable: totalPayable,
        submittedAt,
        batchId: getTodayBatchId(rows.length),
        enachDone: isEnachDone,
        enachStatus: r.enach_status || (isEnachDone ? 'Active' : 'Pending'),
        enachMandateId: r.enach_mandate_id || '',
        enachUrn: r.enach_urn || '',
        isReloan: isReloan,
        reloanCycle: r.reloan_cycle || '',
        previousLoanId: r.previous_loan_id || '',
        reloanAmount: Number(r.reloan_amount || sanctioned),
      });
    }

    const users = Array.from(seenUserMap.values());

    const counts = {
      total: users.length,
      pending: users.filter((u) => u.status === 'Pending').length,
      transferred: users.filter((u) => u.status === 'Transferred').length,
      utrSubmitted: users.filter((u) => u.status === 'UTR Submitted').length,
      disbursed: 0,
    };

    const totalSanctioned = users.reduce((s, u) => s + u.sanctioned, 0);
    const totalFees = users.reduce((s, u) => s + u.processingFee, 0);
    const totalGst = users.reduce((s, u) => s + u.gstAmount, 0);
    const totalNet = users.reduce((s, u) => s + u.netAmount, 0);

    const isFinalised = users.length === 0;
    const readyToFinalise = users.length > 0 && 
      users.some((u) => u.status === 'UTR Submitted') && 
      users.every((u) => u.status === 'UTR Submitted');

    res.json({
      success: true,
      batchId: getTodayBatchId(users.length),
      counts,
      totals: {
        sanctioned: totalSanctioned,
        processingFees: totalFees,
        gst: totalGst,
        netDisbursable: totalNet,
        disbursed: 0,
      },
      readyToFinalise,
      isFinalised,
      users,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PATCH /api/disbursals/:id/mark-transferred
 */
async function markTransferred(req, res, next) {
  try {
    const { id } = req.params;
    let cleanId = null;
    if (typeof id === 'string' && id.startsWith('U') && !isNaN(parseInt(id.slice(1), 10))) {
      cleanId = parseInt(id.slice(1), 10);
    } else if (!isNaN(parseInt(id, 10))) {
      cleanId = parseInt(id, 10);
    }

    if (cleanId) {
      transferState.set(cleanId, 'Transferred');
    }
    transferState.set(id, 'Transferred');

    res.json({
      success: true,
      message: `Borrower ${id} marked as Transferred. Please enter bank UTR reference number.`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/disbursals/:id/submit-utr
 * 1. Saves full loan record in `loans` table
 * 2. Records disbursement in `disbursements` table
 * 3. Updates `leads` table to 'DISBURSED'
 * 4. Records action in `panel_logs` and `panel_notes`
 * 5. Does NOT overwrite or confuse with penny verification UTR
 */
async function submitUTR(req, res, next) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const { id } = req.params;
    const { utr, phone, mobile, mobileNumber, name, borrower, sanctioned, loanId: clientLoanId, bankName, accountNo } = req.body;

    if (!utr || !utr.trim()) {
      return res.status(400).json({ success: false, message: 'UTR reference number is required' });
    }

    const formattedUtr = utr.trim().toUpperCase();

    let rawUserId = null;
    let leadNumberParam = id ? String(id).trim() : '';

    if (typeof id === 'string' && id.startsWith('U') && !isNaN(parseInt(id.slice(1), 10))) {
      rawUserId = parseInt(id.slice(1), 10);
    } else if (!isNaN(parseInt(id, 10)) && String(parseInt(id, 10)).length <= 6) {
      rawUserId = parseInt(id, 10);
    }

    // 1. Fetch borrower and lead details from fundlelo_db
    let rows = [];
    try {
      const [resRows] = await connection.query(`
        SELECT
          l.id AS lead_record_id,
          l.lead_number,
          COALESCE(l.user_id, u.id) AS user_id,
          COALESCE(r.reloan_number, l.loan_id, la.loan_account_number, '') AS centralized_loan_id,
          COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Borrower') AS borrower,
          COALESCE(l.mobile, u.mobile_number, u.phone, '') AS mobile_number,
          COALESCE(l.email, u.email, '') AS email,
          COALESCE(r.approved_amount, cam.loan_amount, l.approved_amount, l.requested_amount, 5000) AS cam_loan_amount,
          COALESCE(r.approved_amount, l.approved_amount, 0) AS approved_amount,
          COALESCE(cam.processing_fee, 0) AS cam_processing_fee,
          COALESCE(cam.gst_on_processing_fee, 0) AS cam_gst,
          COALESCE(cam.documentation_charges, 0) AS cam_doc_charges,
          COALESCE(cam.other_charges, 0) AS cam_other_charges,
          COALESCE(cam.total_charges, 0) AS cam_total_charges,
          COALESCE(cam.net_disbursed_amount, 0) AS cam_net_amount,
          COALESCE(r.interest_rate, cam.roi_daily_percent, 1.0) AS cam_roi,
          COALESCE(r.tenure_days, cam.tenure_days, 7) AS cam_tenure,
          cam.disbursal_date AS cam_disbursal_date,
          cam.repay_date AS cam_repay_date,
          cam.total_amount_payable AS cam_total_payable,
          COALESCE(b.bank_name, u.bank_name, 'Registered Bank') AS bank_name,
          COALESCE(b.account_number, u.account_number, '') AS bank_account_no,
          COALESCE(b.ifsc_code, u.ifsc_code, '') AS bank_ifsc,
          COALESCE(b.account_holder_name, u.account_holder_name, l.name, 'Account Holder') AS bank_account_holder,
          COALESCE(r.status, l.status) AS workflow_status,
          IF(r.id IS NOT NULL OR l.is_reloan = 1, 1, 0) AS is_reloan,
          r.id AS reloan_id,
          r.reloan_cycle,
          r.previous_loan_id,
          r.id AS current_reloan_id
        FROM leads l
        LEFT JOIN users u ON (l.user_id = u.id OR l.id = u.id)
        LEFT JOIN reloans r ON (
          r.id = (
            SELECT id FROM reloans 
            WHERE (lead_id = l.id OR user_id = l.user_id) 
              AND status NOT IN ('REJECTED', 'CANCELLED') 
            ORDER BY (status IN ('SENT_TO_ACCOUNT', 'SENT_TO_ACCOUNTS', 'DISBURSAL_PENDING')) DESC, id DESC 
            LIMIT 1
          )
        )
        LEFT JOIN cam_details cam ON (
          cam.id = (
            SELECT id FROM cam_details 
            WHERE (lead_id = l.id OR lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci OR user_id = l.user_id)
            ORDER BY (lead_id = l.id OR lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci) DESC, id DESC
            LIMIT 1
          )
        )
        LEFT JOIN customer_bank_accounts b ON (b.lead_id = l.id OR b.user_id = l.user_id)
        LEFT JOIN loans la ON (la.lead_id = l.id OR la.user_id = l.user_id)
        WHERE (u.id = ? AND ? > 0)
           OR l.id = ?
           OR l.lead_number = ?
           OR l.loan_id = ?
           OR l.lead_number LIKE CONCAT('%', ?, '%')
        ORDER BY l.id DESC
        LIMIT 1;
      `, [
        rawUserId || 0,
        rawUserId || 0,
        rawUserId || 0,
        leadNumberParam,
        leadNumberParam,
        leadNumberParam
      ]);
      rows = resRows;
    } catch (e) {
      console.warn('submitUTR query error:', e.message);
    }

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: `Borrower / Lead record "${id}" not found in database` });
    }

    const row = rows[0];
    const isReloan = Boolean(row.is_reloan || row.current_reloan_id);
    const targetUserId = row.user_id;
    const targetLeadId = row.lead_record_id;
    const leadId = row.lead_number || String(targetLeadId);
    
    // Reloan safety check: prior loan cannot be active
    if (isReloan) {
      const [activePrior] = await connection.query(`
        SELECT id, loan_account_number, principal_amount, status 
        FROM loans 
        WHERE user_id = ? AND status = 'ACTIVE' AND lead_id != ?
        LIMIT 1;
      `, [targetUserId, targetLeadId]);
      if (activePrior.length > 0) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `Cannot disburse reloan: Previous loan "${activePrior[0].loan_account_number}" is still ACTIVE. Please ensure the borrower's previous loan is settled/closed before disbursing a reloan.`
        });
      }
    }

    let loanId = (row.centralized_loan_id || clientLoanId || row.lead_number || '').trim();

    const sanctionedAmount = Number(row.cam_loan_amount) || Number(row.approved_amount) || 5000;
    const processingFee = (!isReloan && Number(row.cam_processing_fee) > 0) 
      ? Number(row.cam_processing_fee) 
      : Number((sanctionedAmount * 0.10).toFixed(2));
    const gstAmount = (!isReloan && Number(row.cam_gst) > 0) 
      ? Number(row.cam_gst) 
      : Number((processingFee * 0.18).toFixed(2));
    const docCharges = (!isReloan && Number(row.cam_doc_charges) > 0)
      ? Number(row.cam_doc_charges)
      : (isReloan ? 0 : 295); // Rs 250 + 18% GST (Rs 45) = Rs 295
    const cfCharges = (!isReloan && Number(row.cam_other_charges) > 0)
      ? Number(row.cam_other_charges)
      : (isReloan ? 0 : 118); // Rs 100 + 18% GST (Rs 18) = Rs 118
    const totalCharges = (!isReloan && Number(row.cam_total_charges) > 0)
      ? Number(row.cam_total_charges)
      : Number((processingFee + gstAmount + docCharges + cfCharges).toFixed(2));
    const netAmount = (!isReloan && Number(row.cam_net_amount) > 0) 
      ? Number(row.cam_net_amount) 
      : Number((sanctionedAmount - totalCharges).toFixed(2));
    const roiDaily = Number(row.cam_roi) || 1.0;
    const tenureDays = Number(row.cam_tenure) || 7;
    const totalInterest = Number((sanctionedAmount * (roiDaily / 100) * tenureDays).toFixed(2));
    const totalRepayable = (!isReloan && Number(row.cam_total_payable) > 0) 
      ? Number(row.cam_total_payable) 
      : Number((sanctionedAmount + totalInterest).toFixed(2));

    const now = new Date();
    const dueDateObj = new Date(now.getTime() + tenureDays * 24 * 60 * 60 * 1000);
    const dueDateFormatted = dueDateObj.toISOString().split('T')[0];

    

    // 2. Record in disbursements table
    await connection.query(`
      INSERT INTO disbursements (user_id, amount, disbursed_at, created_at)
      VALUES (?, ?, NOW(), NOW());
    `, [targetUserId, netAmount]);

    // 3. Save / Update into loans table (prevent duplicate loan creation for the same lead)
    const [existingLoans] = await connection.query(`
      SELECT id, loan_account_number, status 
      FROM loans 
      WHERE loan_account_number = ? OR (lead_id = ? AND status NOT IN ('CLOSED', 'SETTLED', 'REJECTED'))
      ORDER BY (loan_account_number = ?) DESC, id DESC 
      LIMIT 1;
    `, [loanId, targetLeadId, loanId]);

    if (existingLoans.length > 0) {
      await connection.query(`
        UPDATE loans 
        SET loan_account_number = ?, principal_amount = ?, interest_amount = ?,
            fees_amount = ?, total_payable = ?, tenure_days = ?, interest_rate = ?,
            disbursement_date = CURDATE(), maturity_date = ?, status = 'ACTIVE',
            updated_at = NOW()
        WHERE id = ?;
      `, [
        loanId, sanctionedAmount, totalInterest,
        processingFee + gstAmount, totalRepayable, tenureDays, roiDaily,
        dueDateFormatted, existingLoans[0].id
      ]);
    } else {
      await connection.query(`
        INSERT INTO loans (
          loan_account_number, lead_id, user_id, principal_amount, interest_amount,
          fees_amount, total_payable, tenure_days, interest_rate, disbursement_date,
          maturity_date, status, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, CURDATE(),
          ?, 'ACTIVE', NOW(), NOW()
        ) ON DUPLICATE KEY UPDATE
          status = 'ACTIVE',
          disbursement_date = CURDATE(),
          maturity_date = VALUES(maturity_date),
          total_payable = VALUES(total_payable),
          updated_at = NOW();
      `, [
        loanId, targetLeadId, targetUserId, sanctionedAmount, totalInterest,
        processingFee + gstAmount, totalRepayable, tenureDays, roiDaily,
        dueDateFormatted
      ]);
    }

    // 4. Update centralized leads table
    await connection.query(`
      UPDATE leads
      SET loan_id = ?, status = 'DISBURSED', current_stage = 'DISBURSED', updated_at = NOW()
      WHERE id = ? OR lead_number = ?;
    `, [loanId, targetLeadId, row.lead_number || '']);

    // 4.1. If this is a reloan, update reloans table
    if (Boolean(row.is_reloan) || row.reloan_cycle) {
      try {
        await connection.query(`
          UPDATE reloans 
          SET status = 'DISBURSED', current_stage = 'DISBURSED', updated_at = NOW() 
          WHERE lead_id = ? AND (reloan_number = ? OR id = ? OR lead_id = ?);
        `, [targetLeadId, loanId, row.current_reloan_id || 0, targetLeadId]);
      } catch (rlnErr) {
        console.warn('reloans update notice:', rlnErr.message);
      }
    }

    // 4.2. Sync into loan_accounts table
    try {
      await connection.query(`
        INSERT INTO loan_accounts (
          id, borrower, phone, email, purpose, principal, interest_rate, tenure,
          disbursed_on, due_date, status, outstanding, total_repayable, total_paid,
          bank_name, bank_account_no, bank_ifsc, bank_utr, bank_disbursed_amount,
          bank_disbursed_on, disbursement_date, maturity_date, application_id,
          created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, 'Personal Loan', ?, ?, ?,
          CURDATE(), ?, 'Active', ?, ?, 0.00,
          ?, ?, ?, ?, ?,
          CURDATE(), CURDATE(), ?, ?,
          NOW(), NOW()
        ) ON DUPLICATE KEY UPDATE
          status = 'Active',
          outstanding = VALUES(outstanding),
          total_repayable = VALUES(total_repayable),
          disbursed_on = CURDATE(),
          bank_utr = VALUES(bank_utr),
          bank_disbursed_amount = VALUES(bank_disbursed_amount),
          bank_disbursed_on = CURDATE(),
          application_id = COALESCE(NULLIF(VALUES(application_id), ''), application_id),
                              updated_at = NOW();
      `, [
        loanId,
        row.borrower || borrower || 'Borrower',
        row.mobile_number || phone || '',
        row.email || '',
        sanctionedAmount,
        roiDaily,
        tenureDays,
        dueDateFormatted,
        totalRepayable,
        totalRepayable,
        row.bank_name || bankName || 'Bank',
        row.bank_account_no || accountNo || '',
        row.bank_ifsc || '',
        formattedUtr,
        netAmount,
        dueDateFormatted,
        row.application_id || '',
                      ]);
    } catch (laErr) {
      console.warn('loan_accounts sync notice:', laErr.message);
    }

    // 5. Log in panel_logs with real Disbursal UTR
    const officerName = (req.user && (req.user.name || req.user.email)) || 'Account Manager';
    try {
      await connection.query(`
        INSERT INTO panel_logs (lead_id, panel_name, user_name, action, old_status, new_status, remarks, details, created_at)
        VALUES (?, 'OPERATIONS', ?, 'DISBURSAL_UTR_SUBMITTED', ?, 'DISBURSED', ?, ?, NOW());
      `, [
        targetLeadId,
        officerName,
        row.workflow_status || 'SENT_TO_ACCOUNTS',
        `Disbursed via Bank Transfer. UTR: ${formattedUtr}. Net Amount: ₹${netAmount.toLocaleString('en-IN')}.`,
        JSON.stringify({
          utr: formattedUtr,
          amount: netAmount,
          sanctioned: sanctionedAmount,
          loan_id: loanId,
                              disbursed_at: now.toISOString()
        })
      ]);
    } catch (logErr) {
      console.warn('[submitUTR panel_logs notice]', logErr.message);
    }

    // 6. Insert in panel_notes
    try {
      await connection.query(`
        INSERT INTO panel_notes (lead_id, panel_name, user_name, note, created_at, updated_at)
        VALUES (?, 'OPERATIONS', ?, ?, NOW(), NOW());
      `, [
        targetLeadId,
        officerName,
        `Disbursed with Bank Transfer UTR: ${formattedUtr} (Net: ₹${netAmount.toLocaleString('en-IN')}). Loan marked as Disbursed`
      ]);
    } catch (noteErr) {
      console.warn('[submitUTR panel_notes notice]', noteErr.message);
    }

    // Clean in-memory transfer state
    transferState.delete(targetUserId);
    transferState.delete(`U${String(targetUserId).padStart(3, '0')}`);
    transferState.delete(targetLeadId);
    transferState.delete(id);

    await connection.commit();

    // 7. Trigger WhatsApp loan disbursement confirmation message asynchronously
    let waResult = { success: false };
    try {
      const finalMobile = row.mobile_number || phone || mobile || mobileNumber;
      const finalBorrower = row.borrower || borrower || name || 'Customer';
      const finalBankName = row.bank_name || bankName || 'Registered Bank';
      const finalBankAccountNo = row.bank_account_no || accountNo || '—';

      waResult = await sendDisbursalWhatsAppNotification({
        mobileNumber: finalMobile,
        borrowerName: finalBorrower,
        sanctionedAmount: sanctionedAmount,
        loanId: loanId,
        bankName: finalBankName,
        bankAccountNo: finalBankAccountNo
      });
    } catch (waErr) {
      console.warn(`[Disbursal] WhatsApp notification notice:`, waErr.message);
    }

    const dateTimeOptions = { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true };
    const submittedAt = now.toLocaleDateString('en-IN', dateTimeOptions);

    res.json({
      success: true,
      message: `UTR ${formattedUtr} submitted! Lead ${leadId} activated as Loan ${loanId} (Disbursed).`,
      leadId,
      loanId,
      utr: formattedUtr,
      submittedAt,
      sanctioned: sanctionedAmount,
      netAmount,
      status: 'Disbursed',
      whatsappSent: Boolean(waResult && waResult.success),
    });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
}

/**
 * POST /api/disbursals/batch-finalise
 */
async function finaliseBatch(req, res, next) {
  try {
    res.json({
      success: true,
      message: 'Batch finalised successfully.',
      count: 0,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/disbursals/completed
 * Fetches exclusively completed disbursements from fundlelo_db
 */
async function getCompletedDisbursals(req, res, next) {
  try {
    const { from_date, to_date, fromDate, toDate } = req.query;
    const effectiveFrom = from_date || fromDate || null;
    const effectiveTo = to_date || toDate || null;

    const whereClauses = [
      "(" + [
        "(la.id IS NOT NULL AND (la.status IN ('ACTIVE', 'CLOSED', 'OVERDUE', 'SETTLED', 'WRITTEN_OFF') OR la.disbursement_date IS NOT NULL))",
        "UPPER(TRIM(COALESCE(l.status, ''))) = 'DISBURSED'",
        "LOWER(COALESCE(l.status, '')) LIKE '%disburs%'",
        "LOWER(COALESCE(l.current_stage, '')) = 'disbursed'",
        "UPPER(TRIM(COALESCE(r.status, ''))) = 'DISBURSED'",
        "LOWER(COALESCE(r.status, '')) LIKE '%disburs%'",
        "LOWER(COALESCE(r.current_stage, '')) = 'disbursed'",
        "d.id IS NOT NULL",
        "EXISTS (SELECT 1 FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%DISBURS%' OR pl.action = 'DISBURSAL_UTR_SUBMITTED' OR pl.new_status = 'DISBURSED'))"
      ].join(" OR ") + ")",
      "(UPPER(TRIM(COALESCE(l.status, ''))) NOT IN ('SENT_TO_ACCOUNT', 'SENT_TO_ACCOUNTS') OR d.id IS NOT NULL OR UPPER(TRIM(COALESCE(l.status, ''))) = 'DISBURSED')",
      "(LOWER(TRIM(COALESCE(l.current_stage, ''))) NOT IN ('accounts', 'account') OR d.id IS NOT NULL OR LOWER(TRIM(COALESCE(l.current_stage, ''))) = 'disbursed')"
    ];

    const queryParams = [];

    if (effectiveFrom) {
      whereClauses.push("DATE(COALESCE(d.disbursed_at, la.disbursement_date, la.created_at, l.updated_at)) >= ?");
      queryParams.push(effectiveFrom);
    }

    if (effectiveTo) {
      whereClauses.push("DATE(COALESCE(d.disbursed_at, la.disbursement_date, la.created_at, l.updated_at)) <= ?");
      queryParams.push(effectiveTo);
    }

    const sql = [
      "SELECT DISTINCT",
      "  COALESCE(d.id, la.id, l.id) AS disbursement_id,",
      "  COALESCE(la.user_id, l.user_id, u.id) AS user_id,",
      "  COALESCE(la.lead_id, l.id, 0) AS lead_record_id,",
      "  COALESCE(l.lead_number, CONCAT('LEAD-', COALESCE(la.lead_id, l.id))) AS lead_number,",
      "  COALESCE(l.loan_id, '') AS lead_loan_id,",
      "  la.id AS la_id,",
      "  la.loan_account_number AS la_loan_id,",
      "  la.principal_amount AS la_sanctioned,",
      "  la.fees_amount AS la_fees,",
      "  la.interest_amount AS la_interest,",
      "  la.total_payable AS la_total_payable,",
      "  la.tenure_days AS la_tenure,",
      "  la.interest_rate AS la_roi,",
      "  la.disbursement_date AS la_disbursed_on,",
      "  la.maturity_date AS la_due_date,",
      "  la.status AS la_status,",
      "  r.id AS reloan_id,",
      "  r.reloan_number AS r_loan_id,",
      "  r.reloan_cycle AS r_cycle,",
      "  r.approved_amount AS r_sanctioned,",
      "  r.tenure_days AS r_tenure,",
      "  r.interest_rate AS r_roi,",
      "  r.status AS r_status,",
      "  r.created_at AS r_created_at,",
      "  r.updated_at AS r_updated_at,",
      "  d.id AS d_id,",
      "  d.amount AS d_amount,",
      "  d.disbursed_at AS d_disbursed_at,",
      "  COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Borrower') AS name,",
      "  COALESCE(l.mobile, u.mobile_number, u.phone, '') AS phone,",
      "  COALESCE(l.email, u.email, '') AS email,",
      "  COALESCE(cam.loan_amount, l.approved_amount, l.requested_amount, 0) AS cam_sanctioned,",
      "  COALESCE(cam.processing_fee, 0) AS cam_processing_fee,",
      "  COALESCE(cam.gst_on_processing_fee, 0) AS cam_gst,",
      "  COALESCE(cam.documentation_charges, 0) AS cam_doc_charges,",
      "  COALESCE(cam.other_charges, 0) AS cam_other_charges,",
      "  COALESCE(cam.total_charges, 0) AS cam_total_charges,",
      "  COALESCE(cam.net_disbursed_amount, 0) AS cam_net_amount,",
      "  COALESCE(cam.total_amount_payable, 0) AS cam_total_payable,",
      "  COALESCE(cam.repay_date, '') AS cam_repay_date,",
      "  COALESCE(cam.disbursal_date, '') AS cam_disbursal_date,",
      "  COALESCE(cam.tenure_days, 7) AS cam_tenure,",
      "  COALESCE(cam.roi_daily_percent, 1.0) AS cam_roi,",
      "  COALESCE(b.bank_name, u.bank_name, 'Bank') AS bank,",
      "  COALESCE(b.account_number, u.account_number, '') AS account_no,",
      "  COALESCE(b.ifsc_code, u.ifsc_code, '') AS ifsc,",
      "  COALESCE(b.account_holder_name, u.account_holder_name, l.name, '') AS account_holder_name,",
      "  COALESCE((",
      "    SELECT COALESCE(",
      "      NULLIF(IF(JSON_VALID(pl.details), JSON_UNQUOTE(JSON_EXTRACT(pl.details, '$.utr')), ''), ''),",
      "      NULLIF(IF(JSON_VALID(pl.details), JSON_UNQUOTE(JSON_EXTRACT(pl.details, '$.bank_utr')), ''), ''),",
      "      IF(pl.remarks LIKE '%UTR%', REGEXP_SUBSTR(SUBSTRING_INDEX(pl.remarks, 'UTR', -1), '[0-9A-Za-z]{6,25}'), ''),",
      "      ''",
      "    )",
      "    FROM panel_logs pl",
      "    WHERE pl.lead_id = l.id",
      "      AND (pl.action IN ('DISBURSAL_UTR_SUBMITTED', 'MANUAL_DISBURSAL', 'JUSPAY_PAYOUT_SUCCESS', 'JUSPAY_DISBURSAL_COMPLETED', 'DISBURSED')",
      "           OR (JSON_VALID(pl.details) AND JSON_EXTRACT(pl.details, '$.utr') IS NOT NULL)",
      "           OR (JSON_VALID(pl.details) AND JSON_EXTRACT(pl.details, '$.bank_utr') IS NOT NULL))",
      "    ORDER BY ABS(TIMESTAMPDIFF(SECOND, pl.created_at, COALESCE(d.disbursed_at, la.disbursement_date, r.updated_at, NOW()))) ASC, pl.id DESC",
      "    LIMIT 1",
      "  ), lac.bank_utr, '') AS utr,",
      "  COALESCE(d.disbursed_at, la.created_at, r.updated_at, l.updated_at) AS disbursed_at,",
      "  COALESCE(la.disbursement_date, d.disbursed_at, r.updated_at, la.created_at, l.updated_at) AS disbursed_on,",
      "  COALESCE(l.is_reloan, 0) AS l_is_reloan,",
      "  COALESCE(lac.application_id, l.application_no, '') AS application_id,",
      "  COALESCE((SELECT proof_url FROM payments WHERE (loan_id = la.id OR lead_id = l.id) AND proof_url IS NOT NULL AND proof_url != '' ORDER BY id DESC LIMIT 1), '') AS payment_proof_url",
      "FROM leads l",
      "LEFT JOIN users u ON (l.user_id = u.id OR l.id = u.id)",
      "LEFT JOIN loans la ON (la.lead_id = l.id OR la.user_id = l.user_id)",
      "LEFT JOIN reloans r ON (",
      "  r.id = (",
      "    SELECT id FROM reloans ",
      "    WHERE (lead_id = l.id OR user_id = l.user_id) ",
      "      AND status NOT IN ('REJECTED', 'CANCELLED') ",
      "    ORDER BY (status = 'DISBURSED') DESC, id DESC ",
      "    LIMIT 1",
      "  )",
      ")",
      "LEFT JOIN disbursements d ON (d.user_id = l.user_id)",
      "LEFT JOIN customer_bank_accounts b ON (b.lead_id = l.id OR b.user_id = l.user_id)",
      "LEFT JOIN cam_details cam ON (",
      "  cam.id = (",
      "    SELECT id FROM cam_details ",
      "    WHERE (lead_id = l.id OR lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci OR user_id = l.user_id)",
      "    ORDER BY (lead_id = l.id OR lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci) DESC, id DESC",
      "    LIMIT 1",
      "  )",
      ")",
      "LEFT JOIN loan_accounts lac ON (",
      "  lac.id COLLATE utf8mb4_unicode_ci = COALESCE(r.reloan_number, la.loan_account_number, l.loan_id) COLLATE utf8mb4_unicode_ci",
      ")",
      "WHERE " + whereClauses.join(" AND "),
      "ORDER BY disbursed_at DESC, disbursed_on DESC;"
    ].join('\n');

    let rows = [];
    try {
      const [dbRows] = await pool.query(sql, queryParams);
      rows = dbRows;
    } catch (e) {
      console.warn('getCompletedDisbursals query notice:', e.message);
      rows = [];
    }

    const dateOptions = { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true };

    const disbIdsByLead = new Map();
    for (const r of rows) {
      if (r.d_id && r.lead_record_id) {
        if (!disbIdsByLead.has(r.lead_record_id)) disbIdsByLead.set(r.lead_record_id, new Set());
        disbIdsByLead.get(r.lead_record_id).add(Number(r.d_id));
      }
    }

    const seenDisbursalKey = new Set();
    const users = [];

    for (const r of rows) {
      const rawUserId = r.user_id || r.lead_record_id;
      const id = `U${String(rawUserId).padStart(3, '0')}`;
      const leadId = r.lead_number || String(rawUserId);

      const hasReloan = Boolean(
        r.reloan_id &&
        (['DISBURSED', 'ACTIVE', 'CLOSED', 'SETTLED', 'OVERDUE'].includes(String(r.r_status || '').toUpperCase()) || Number(r.l_is_reloan) === 1)
      );
      const rCreatedTs = r.r_created_at ? new Date(r.r_created_at).getTime() : 0;
      const dDisbTs = r.d_disbursed_at ? new Date(r.d_disbursed_at).getTime() : 0;
      const leadDIds = disbIdsByLead.get(r.lead_record_id);
      const hasMultipleDisb = Boolean(leadDIds && leadDIds.size > 1);
      const maxDId = leadDIds ? Math.max(...leadDIds) : 0;

      // Determine whether this disbursement row belongs to Reloan (R1+) or First Loan (la)
      const isReloan = Boolean(
        hasReloan && (
          !r.la_id ||
          (hasMultipleDisb ? (Number(r.d_id) === maxDId) : (dDisbTs > 0 && rCreatedTs > 0 ? dDisbTs >= rCreatedTs : Number(r.r_sanctioned) > 0))
        )
      );

      let loanId = '';
      let sanctioned = 0;
      let processingFee = 0;
      let gstAmount = 0;
      let docCharges = 0;
      let cfCharges = 0;
      let totalDeductions = 0;
      let netAmount = 0;
      let tenure = 7;
      let interestRate = 1.0;
      let totalRepayable = 0;
      let rawDueDate = '';

      if (isReloan) {
        loanId = r.r_loan_id || (r.lead_loan_id && String(r.lead_loan_id).includes('-R') ? r.lead_loan_id : `${r.la_loan_id || leadId}-R${r.r_cycle || 1}`);
        sanctioned = Number(r.r_sanctioned || r.cam_sanctioned || 0);
        processingFee = Number(r.cam_processing_fee) > 0 ? Number(r.cam_processing_fee) : Number((sanctioned * 0.10).toFixed(2));
        gstAmount = Number(r.cam_gst) > 0 ? Number(r.cam_gst) : Number((processingFee * 0.18).toFixed(2));
        docCharges = 0;
        cfCharges = 0;
        totalDeductions = Number(r.cam_total_charges) > 0 ? Number(r.cam_total_charges) : Number((processingFee + gstAmount).toFixed(2));
        netAmount = Number(r.d_amount) > 0 ? Number(r.d_amount) : (Number(r.cam_net_amount) > 0 ? Number(r.cam_net_amount) : Number((sanctioned - totalDeductions).toFixed(2)));
        if (netAmount <= 0 || netAmount > sanctioned) {
          netAmount = Number((sanctioned - totalDeductions).toFixed(2));
        }
        tenure = Number(r.r_tenure || r.cam_tenure || 7);
        interestRate = Number(r.r_roi || r.cam_roi || 1.0);
        const totalInterest = Number((sanctioned * (interestRate / 100) * tenure).toFixed(2));
        totalRepayable = Number(r.cam_total_payable) > sanctioned ? Number(r.cam_total_payable) : Number((sanctioned + totalInterest).toFixed(2));
        rawDueDate = r.cam_repay_date || '';
      } else {
        loanId = r.la_loan_id || r.lead_loan_id || leadId;
        sanctioned = Number(r.la_sanctioned || r.cam_sanctioned || 0);
        const laFees = Number(r.la_fees || 0);
        if (laFees > 0) {
          processingFee = Number((laFees / 1.18).toFixed(2));
          gstAmount = Number((laFees - processingFee).toFixed(2));
          totalDeductions = laFees;
        } else {
          processingFee = Number(r.cam_processing_fee) > 0 ? Number(r.cam_processing_fee) : Number((sanctioned * 0.10).toFixed(2));
          gstAmount = Number(r.cam_gst) > 0 ? Number(r.cam_gst) : Number((processingFee * 0.18).toFixed(2));
          docCharges = Number(r.cam_doc_charges) || 0;
          cfCharges = Number(r.cam_other_charges) || 0;
          totalDeductions = Number(r.cam_total_charges) > 0 ? Number(r.cam_total_charges) : Number((processingFee + gstAmount + docCharges + cfCharges).toFixed(2));
        }
        netAmount = Number(r.d_amount) > 0 ? Number(r.d_amount) : (laFees > 0 ? Number((sanctioned - laFees).toFixed(2)) : Number(r.cam_net_amount || (sanctioned - totalDeductions)));
        if (sanctioned > 0 && (netAmount <= 0 || netAmount > sanctioned)) {
          netAmount = Number((sanctioned - totalDeductions).toFixed(2));
        }
        tenure = Number(r.la_tenure || r.cam_tenure || 7);
        interestRate = Number(r.la_roi || r.cam_roi || 1.0);
        const totalInterest = Number((sanctioned * (interestRate / 100) * tenure).toFixed(2));
        totalRepayable = Number(r.la_total_payable) > sanctioned ? Number(r.la_total_payable) : (Number(r.cam_total_payable) > sanctioned ? Number(r.cam_total_payable) : Number((sanctioned + totalInterest).toFixed(2)));
        const rCreatedDay = r.r_created_at ? new Date(r.r_created_at).setHours(0, 0, 0, 0) : 0;
        const laDueTime = r.la_due_date ? new Date(r.la_due_date).getTime() : 0;
        const dueOverwritten = Boolean(hasReloan && rCreatedDay && laDueTime >= rCreatedDay);
        if (!dueOverwritten && r.la_due_date) {
          rawDueDate = r.la_due_date;
        } else if (!hasReloan && r.cam_repay_date) {
          rawDueDate = r.cam_repay_date;
        } else if (r.d_disbursed_at || r.la_disbursed_on) {
          const baseDt = new Date(r.d_disbursed_at || r.la_disbursed_on);
          if (!isNaN(baseDt.getTime())) {
            rawDueDate = new Date(baseDt.getTime() + tenure * 86400000);
          }
        }
      }

      const dedupeKey = `${r.lead_record_id}_${loanId}_${r.d_id || r.disbursement_id}`;
      if (seenDisbursalKey.has(dedupeKey)) continue;
      seenDisbursalKey.add(dedupeKey);

      let submittedAt = '';
      const effDisbAt = isReloan ? (r.d_disbursed_at || r.r_updated_at || r.disbursed_at) : r.disbursed_at;
      const effDisbOn = isReloan ? (r.d_disbursed_at || r.cam_disbursal_date || r.r_updated_at || r.disbursed_on) : (r.la_disbursed_on || r.disbursed_on);
      if (effDisbAt) {
        submittedAt = new Date(effDisbAt).toLocaleDateString('en-IN', dateOptions);
      } else if (effDisbOn) {
        submittedAt = new Date(effDisbOn).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      }

      let dueDateStr = '';
      if (rawDueDate) {
        const parsedDue = parseDateRobust(rawDueDate, false);
        dueDateStr = parsedDue && !isNaN(parsedDue.getTime()) 
          ? parsedDue.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
          : String(rawDueDate);
      }

      const rawAppId = (r.application_id && !String(r.application_id).startsWith('APP-') ? r.application_id : null);

      users.push({
        id,
        rawUserId,
        name: r.name || 'Borrower',
        phone: r.phone || '—',
        email: r.email || '—',
        leadId,
        loanId,
        isReloan,
        applicationId: rawAppId,
        sanctioned,
        processingFee,
        gstAmount,
        docCharges,
        cfCharges,
        totalDeductions,
        netAmount,
        totalRepayable,
        bank: r.bank || 'Bank',
        accountNo: r.account_no ? String(r.account_no).trim() : '—',
        rawAccountNo: r.account_no || '',
        accountHolderName: r.account_holder_name || r.name,
        ifsc: r.ifsc || '—',
        status: 'Disbursed',
        utr: r.utr || '—',
        submittedAt: submittedAt || '—',
        dueDate: dueDateStr || '—',
        tenure,
        interestRate,
        paymentProofUrl: r.payment_proof_url || '',
        hasPaymentProof: Boolean(r.payment_proof_url),
      });
    }

    const totalAmount = users.reduce((sum, u) => sum + u.netAmount, 0);
    const totalSanctioned = users.reduce((sum, u) => sum + u.sanctioned, 0);
    const totalProcessingFees = users.reduce((sum, u) => sum + u.processingFee, 0);
    const totalGstAmount = users.reduce((sum, u) => sum + u.gstAmount, 0);
    const totalInterest = users.reduce((sum, u) => sum + (u.totalRepayable - u.sanctioned), 0);

    const now = new Date();
    const currentDateStr = now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

    res.json({
      success: true,
      count: users.length,
      currentDate: currentDateStr,
      totalSanctioned,
      totalAmount,
      totalProcessingFees,
      totalGstAmount,
      totalInterest,
      users,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/disbursals/export
 */
async function exportDisbursalReport(req, res, next) {
  try {
    const { from_date, to_date, fromDate, toDate } = req.query;
    const effectiveFrom = from_date || fromDate || null;
    const effectiveTo = to_date || toDate || null;

    const whereClauses = [
      "(" + [
        "(la.id IS NOT NULL AND (la.status IN ('ACTIVE', 'CLOSED', 'OVERDUE', 'SETTLED', 'WRITTEN_OFF') OR la.disbursement_date IS NOT NULL))",
        "UPPER(TRIM(COALESCE(l.status, ''))) = 'DISBURSED'",
        "LOWER(COALESCE(l.status, '')) LIKE '%disburs%'",
        "LOWER(COALESCE(l.current_stage, '')) = 'disbursed'",
        "UPPER(TRIM(COALESCE(r.status, ''))) = 'DISBURSED'",
        "LOWER(COALESCE(r.status, '')) LIKE '%disburs%'",
        "LOWER(COALESCE(r.current_stage, '')) = 'disbursed'",
        "d.id IS NOT NULL",
        "EXISTS (SELECT 1 FROM panel_logs pl WHERE pl.lead_id = l.id AND (pl.action LIKE '%DISBURS%' OR pl.action = 'DISBURSAL_UTR_SUBMITTED' OR pl.new_status = 'DISBURSED'))"
      ].join(" OR ") + ")",
      "UPPER(TRIM(COALESCE(l.status, ''))) NOT IN ('SENT_TO_ACCOUNT', 'SENT_TO_ACCOUNTS')",
      "LOWER(TRIM(COALESCE(l.current_stage, ''))) NOT IN ('accounts', 'account')"
    ];

    const queryParams = [];

    if (effectiveFrom) {
      whereClauses.push("DATE(COALESCE(d.disbursed_at, la.disbursement_date, la.created_at, l.updated_at)) >= ?");
      queryParams.push(effectiveFrom);
    }

    if (effectiveTo) {
      whereClauses.push("DATE(COALESCE(d.disbursed_at, la.disbursement_date, la.created_at, l.updated_at)) <= ?");
      queryParams.push(effectiveTo);
    }

    const sql = [
      "SELECT DISTINCT",
      "  l.id AS lead_record_id,",
      "  l.lead_number,",
      "  COALESCE(l.loan_id, '') AS lead_loan_id,",
      "  COALESCE(la.user_id, l.user_id, u.id) AS user_id,",
      "  la.id AS la_id,",
      "  la.loan_account_number AS la_loan_id,",
      "  la.principal_amount AS la_sanctioned,",
      "  la.fees_amount AS la_fees,",
      "  r.id AS reloan_id,",
      "  r.reloan_number AS r_loan_id,",
      "  r.reloan_cycle AS r_cycle,",
      "  r.approved_amount AS r_sanctioned,",
      "  r.status AS r_status,",
      "  r.created_at AS r_created_at,",
      "  r.updated_at AS r_updated_at,",
      "  d.id AS d_id,",
      "  d.amount AS d_amount,",
      "  d.disbursed_at AS d_disbursed_at,",
      "  COALESCE(l.is_reloan, 0) AS l_is_reloan,",
      "  COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Borrower') AS name,",
      "  COALESCE(cam.loan_amount, l.approved_amount, l.requested_amount, 0) AS cam_sanctioned,",
      "  COALESCE(cam.processing_fee, 0) AS cam_processing_fee,",
      "  COALESCE(cam.gst_on_processing_fee, 0) AS cam_gst,",
      "  COALESCE(cam.total_charges, 0) AS cam_total_charges,",
      "  COALESCE(cam.net_disbursed_amount, 0) AS cam_net_amount,",
      "  COALESCE(b.bank_name, u.bank_name, 'Bank') AS bank,",
      "  COALESCE(b.account_number, u.account_number, '') AS account_no,",
      "  COALESCE(b.ifsc_code, u.ifsc_code, '') AS ifsc,",
      "  COALESCE((",
      "    SELECT COALESCE(",
      "      NULLIF(IF(JSON_VALID(pl.details), JSON_UNQUOTE(JSON_EXTRACT(pl.details, '$.utr')), ''), ''),",
      "      NULLIF(IF(JSON_VALID(pl.details), JSON_UNQUOTE(JSON_EXTRACT(pl.details, '$.bank_utr')), ''), ''),",
      "      IF(pl.remarks LIKE '%UTR%', REGEXP_SUBSTR(SUBSTRING_INDEX(pl.remarks, 'UTR', -1), '[0-9A-Za-z]{6,25}'), ''),",
      "      ''",
      "    )",
      "    FROM panel_logs pl",
      "    WHERE pl.lead_id = l.id",
      "      AND (pl.action IN ('DISBURSAL_UTR_SUBMITTED', 'MANUAL_DISBURSAL', 'JUSPAY_PAYOUT_SUCCESS', 'JUSPAY_DISBURSAL_COMPLETED', 'DISBURSED')",
      "           OR (JSON_VALID(pl.details) AND JSON_EXTRACT(pl.details, '$.utr') IS NOT NULL)",
      "           OR (JSON_VALID(pl.details) AND JSON_EXTRACT(pl.details, '$.bank_utr') IS NOT NULL))",
      "    ORDER BY ABS(TIMESTAMPDIFF(SECOND, pl.created_at, COALESCE(d.disbursed_at, la.disbursement_date, r.updated_at, NOW()))) ASC, pl.id DESC",
      "    LIMIT 1",
      "  ), lac.bank_utr, '') AS utr,",
      "  'Disbursed' AS status,",
      "  COALESCE(d.disbursed_at, la.created_at, r.updated_at, l.updated_at) AS disbursed_at,",
      "  COALESCE(la.disbursement_date, d.disbursed_at, r.updated_at, la.created_at, l.updated_at) AS disbursed_on",
      "FROM leads l",
      "LEFT JOIN users u ON (l.user_id = u.id OR l.id = u.id)",
      "LEFT JOIN loans la ON (la.lead_id = l.id OR la.user_id = l.user_id)",
      "LEFT JOIN reloans r ON (",
      "  r.id = (",
      "    SELECT id FROM reloans ",
      "    WHERE (lead_id = l.id OR user_id = l.user_id) ",
      "      AND status NOT IN ('REJECTED', 'CANCELLED') ",
      "    ORDER BY (status = 'DISBURSED') DESC, id DESC ",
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
      "LEFT JOIN disbursements d ON (d.user_id = l.user_id)",
      "LEFT JOIN loan_accounts lac ON (",
      "  lac.id COLLATE utf8mb4_unicode_ci = COALESCE(r.reloan_number, la.loan_account_number, l.loan_id) COLLATE utf8mb4_unicode_ci",
      ")",
      "WHERE " + whereClauses.join(" AND "),
      "ORDER BY disbursed_at DESC, disbursed_on DESC;"
    ].join('\n');

    const [rows] = await pool.query(sql, queryParams);

    const disbIdsByLeadExport = new Map();
    for (const u of rows) {
      if (u.d_id && u.lead_record_id) {
        if (!disbIdsByLeadExport.has(u.lead_record_id)) disbIdsByLeadExport.set(u.lead_record_id, new Set());
        disbIdsByLeadExport.get(u.lead_record_id).add(Number(u.d_id));
      }
    }

    const csvHeader = 'ID,Name,Lead Number,Loan ID,Sanctioned,Fee,GST,Net Amount,Bank,Account No,IFSC,Status,UTR\n';
    const seenExportKey = new Set();
    const csvRows = [];
    for (const u of rows) {
      const hasReloan = Boolean(
        u.reloan_id &&
        (['DISBURSED', 'ACTIVE', 'CLOSED', 'SETTLED', 'OVERDUE'].includes(String(u.r_status || '').toUpperCase()) || Number(u.l_is_reloan) === 1)
      );
      const rCreatedTs = u.r_created_at ? new Date(u.r_created_at).getTime() : 0;
      const dDisbTs = u.d_disbursed_at ? new Date(u.d_disbursed_at).getTime() : 0;
      const leadDIds = disbIdsByLeadExport.get(u.lead_record_id);
      const hasMultipleDisb = Boolean(leadDIds && leadDIds.size > 1);
      const maxDId = leadDIds ? Math.max(...leadDIds) : 0;
      const isReloan = Boolean(hasReloan && (!u.la_id || (hasMultipleDisb ? (Number(u.d_id) === maxDId) : (dDisbTs > 0 && rCreatedTs > 0 ? dDisbTs >= rCreatedTs : Number(u.r_sanctioned) > 0))));

      const loanId = (isReloan
        ? (u.r_loan_id || (u.lead_loan_id && String(u.lead_loan_id).includes('-R') ? u.lead_loan_id : `${u.la_loan_id || u.lead_number}-R${u.r_cycle || 1}`))
        : (u.la_loan_id || u.lead_loan_id || u.lead_number || '')).trim();
      const dedupeKey = `${u.lead_record_id}_${loanId}_${u.d_id || 0}`;
      if (seenExportKey.has(dedupeKey)) continue;
      seenExportKey.add(dedupeKey);

      const sanctioned = isReloan ? Number(u.r_sanctioned || u.cam_sanctioned || 0) : Number(u.la_sanctioned || u.cam_sanctioned || 0);
      let fee = 0;
      let gst = 0;
      if (isReloan) {
        fee = Number(u.cam_processing_fee) || Number((sanctioned * 0.10).toFixed(2));
        gst = Number(u.cam_gst) || Number((fee * 0.18).toFixed(2));
      } else {
        const laFees = Number(u.la_fees || 0);
        fee = laFees > 0 ? Number((laFees / 1.18).toFixed(2)) : (Number(u.cam_processing_fee) || Number((sanctioned * 0.10).toFixed(2)));
        gst = laFees > 0 ? Number((laFees - fee).toFixed(2)) : (Number(u.cam_gst) || Number((fee * 0.18).toFixed(2)));
      }
      const net = Number(u.d_amount) > 0 && Number(u.d_amount) <= sanctioned ? Number(u.d_amount) : Number((sanctioned - fee - gst).toFixed(2));
      const utr = (u.utr || '').trim();
      csvRows.push(`"U${String(u.user_id).padStart(3, '0')}","${u.name}","${u.lead_number}","${loanId}",${sanctioned},${fee},${gst},${net},"${u.bank}","${u.account_no}","${u.ifsc}","${u.status}","${utr}"`);
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="friendly_salary_disbursal_report.csv"');
    res.send(csvHeader + csvRows.join('\n'));
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/disbursals/:id/cam-preview
 * Fetches full Credit Appraisal Memo (CAM) details approved by Credit & FCU,
 * alongside beneficiary bank account details and Juspay gateway status.
 */
async function getCamAndBankPreview(req, res, next) {
  try {
    const { id } = req.params;
    let rawUserId = null;
    let leadNumberParam = id ? String(id).trim() : '';

    if (typeof id === 'string' && id.startsWith('U') && !isNaN(parseInt(id.slice(1), 10))) {
      rawUserId = parseInt(id.slice(1), 10);
    } else if (!isNaN(parseInt(id, 10)) && String(parseInt(id, 10)).length <= 6) {
      rawUserId = parseInt(id, 10);
    }

    const [rows] = await pool.query(`
      SELECT
        l.id AS lead_record_id,
        l.lead_number,
        COALESCE(l.user_id, u.id) AS user_id,
        COALESCE(r.reloan_number, l.loan_id, la.loan_account_number, '') AS centralized_loan_id,
        COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Borrower') AS borrower,
        COALESCE(l.mobile, u.mobile_number, u.phone, '') AS mobile_number,
        COALESCE(l.email, u.email, '') AS email,
        COALESCE(r.approved_amount, cam.loan_amount, l.approved_amount, l.requested_amount, 5000) AS cam_loan_amount,
        COALESCE(r.approved_amount, l.approved_amount, 0) AS approved_amount,
        COALESCE(cam.processing_fee, 0) AS cam_processing_fee,
        COALESCE(cam.gst_on_processing_fee, 0) AS cam_gst,
        COALESCE(cam.documentation_charges, 0) AS cam_doc_charges,
        COALESCE(cam.other_charges, 0) AS cam_other_charges,
        COALESCE(cam.total_charges, 0) AS cam_total_charges,
        COALESCE(cam.net_disbursed_amount, 0) AS cam_net_amount,
        COALESCE(r.interest_rate, cam.roi_daily_percent, 1.0) AS cam_roi,
        COALESCE(r.tenure_days, cam.tenure_days, 7) AS cam_tenure,
        cam.disbursal_date AS cam_disbursal_date,
        cam.repay_date AS cam_repay_date,
        cam.total_amount_payable AS cam_total_payable,
        COALESCE(b.bank_name, u.bank_name, 'Bank') AS bank_name,
        COALESCE(b.account_number, u.account_number, '') AS bank_account_no,
        COALESCE(b.ifsc_code, u.ifsc_code, '') AS bank_ifsc,
        COALESCE(b.account_holder_name, u.account_holder_name, l.name, 'Account Holder') AS bank_account_holder,
        '' AS penny_verification_utr,
        0 AS is_penny_verified,
        COALESCE(l.credit_status, 'APPROVED') AS credit_status,
        COALESCE(cm.name, l.reviewed_by, 'Credit Underwriter') AS credit_reviewer,
        COALESCE(r.status, l.status) AS workflow_status,
        COALESCE(r.current_stage, l.current_stage) AS current_stage,
        IF(r.id IS NOT NULL OR l.is_reloan = 1, 1, 0) AS is_reloan,
        IF(r.id IS NOT NULL OR l.is_reloan = 1, COALESCE(r.reloan_cycle, l.reloan_cycle, 'R1'), '') AS reloan_cycle,
        IF(r.id IS NOT NULL OR l.is_reloan = 1, COALESCE(r.previous_loan_id, l.previous_loan_id, ''), '') AS previous_loan_id,
        IF(r.id IS NOT NULL OR l.is_reloan = 1, COALESCE(r.approved_amount, l.reloan_amount, 0), 0) AS reloan_amount,
        r.id AS current_reloan_id
      FROM leads l
      LEFT JOIN users u ON (l.user_id = u.id OR l.id = u.id)
      LEFT JOIN reloans r ON (
        r.id = (
          SELECT id FROM reloans 
          WHERE (lead_id = l.id OR user_id = l.user_id) 
            AND status NOT IN ('REJECTED', 'CANCELLED') 
          ORDER BY (status IN ('SENT_TO_ACCOUNT', 'SENT_TO_ACCOUNTS', 'DISBURSAL_PENDING')) DESC, id DESC 
          LIMIT 1
        )
      )
      LEFT JOIN cam_details cam ON (
        cam.id = (
          SELECT id FROM cam_details 
          WHERE (lead_id = l.id OR lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci OR user_id = l.user_id)
          ORDER BY (lead_id = l.id OR lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci) DESC, id DESC
          LIMIT 1
        )
      )
      LEFT JOIN customer_bank_accounts b ON (b.lead_id = l.id OR b.user_id = l.user_id)
      LEFT JOIN loans la ON (la.lead_id = l.id)
      LEFT JOIN panel_users cm ON (l.credit_assigned_to = cm.id OR l.credit_manager_id = cm.id)
      WHERE l.id = ?
         OR l.lead_number = ?
         OR l.loan_id = ?
         OR (u.id = ? AND ? > 0)
         OR (? != '' AND LENGTH(?) >= 6 AND l.lead_number LIKE CONCAT('%', ?, '%'))
      ORDER BY (l.id = ?) DESC, (l.lead_number = ?) DESC, l.id DESC
      LIMIT 1;
    `, [
      rawUserId || 0,
      leadNumberParam,
      leadNumberParam,
      rawUserId || 0,
      rawUserId || 0,
      leadNumberParam,
      leadNumberParam,
      leadNumberParam,
      rawUserId || 0,
      leadNumberParam,
    ]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: `Lead "${id}" not found in database.` });
    }

    const row = rows[0];
    const isReloan = Boolean(row.is_reloan || row.current_reloan_id);
    const sanctionedAmount = Number(row.cam_loan_amount) || Number(row.approved_amount) || 5000;
    const processingFee = (!isReloan && Number(row.cam_processing_fee) > 0) 
      ? Number(row.cam_processing_fee) 
      : Number((sanctionedAmount * 0.10).toFixed(2));
    const gstAmount = (!isReloan && Number(row.cam_gst) > 0) 
      ? Number(row.cam_gst) 
      : Number((processingFee * 0.18).toFixed(2));
    const docCharges = (!isReloan && Number(row.cam_doc_charges) > 0)
      ? Number(row.cam_doc_charges)
      : (isReloan ? 0 : 295); // Rs 250 + 18% GST (Rs 45) = Rs 295
    const cfCharges = (!isReloan && Number(row.cam_other_charges) > 0)
      ? Number(row.cam_other_charges)
      : (isReloan ? 0 : 118); // Rs 100 + 18% GST (Rs 18) = Rs 118
    const totalCharges = (!isReloan && Number(row.cam_total_charges) > 0)
      ? Number(row.cam_total_charges)
      : Number((processingFee + gstAmount + docCharges + cfCharges).toFixed(2));
    const netAmount = (!isReloan && Number(row.cam_net_amount) > 0) 
      ? Number(row.cam_net_amount) 
      : Number((sanctionedAmount - totalCharges).toFixed(2));
    const roiDaily = Number(row.cam_roi) || 1.0;
    const tenureDays = Number(row.cam_tenure) || 7;
    const totalInterest = Number((sanctionedAmount * (roiDaily / 100) * tenureDays).toFixed(2));
    const totalRepayable = (!isReloan && Number(row.cam_total_payable) > 0) 
      ? Number(row.cam_total_payable) 
      : Number((sanctionedAmount + totalInterest).toFixed(2));

    // Check previous loan history for reloans
    let previousLoan = null;
    let hasUnsettledPreviousLoan = false;
    if (Boolean(row.is_reloan) || row.previous_loan_id) {
      try {
        const [prevRows] = await pool.query(`
          SELECT 
            la.id, la.loan_account_number, la.principal_amount, la.disbursement_date,
            la.maturity_date, la.status, la.total_payable
          FROM loans la
          WHERE (la.loan_account_number = ? OR la.lead_id = ? OR (la.user_id = ? AND la.lead_id != ?))
          ORDER BY la.id DESC
          LIMIT 1;
        `, [row.previous_loan_id || '', row.previous_loan_id || 0, row.user_id || 0, row.lead_record_id]);
        if (prevRows.length > 0) {
          previousLoan = prevRows[0];
          hasUnsettledPreviousLoan = previousLoan.status === 'ACTIVE';
        }
      } catch (err) {
        console.warn('Error fetching previous loan:', err.message);
      }
    }

    const preview = {
      leadRecordId: row.lead_record_id,
      leadNumber: row.lead_number || `LEAD-${row.lead_record_id}`,
      userId: row.user_id,
      borrowerName: row.borrower,
      mobileNumber: row.mobile_number,
      email: row.email,
      centralizedLoanId: row.centralized_loan_id || row.lead_number || '',
      workflowStatus: row.workflow_status,
      currentStage: row.current_stage,
      creditStatus: row.credit_status,
      creditReviewer: row.credit_reviewer,
      // Reloan metadata
      isReloan: Boolean(row.is_reloan),
      reloanCycle: row.reloan_cycle || '',
      previousLoanId: row.previous_loan_id || '',
      reloanAmount: Number(row.reloan_amount || 0),
      previousLoan,
      hasUnsettledPreviousLoan,
      // CAM financial terms
      sanctionedAmount,
      processingFee,
      gstAmount,
      docCharges,
      cfCharges,
      totalDeductions: totalCharges,
      netDisbursedAmount: netAmount, // Exact payout amount approved by Credit & FCU
      roiDaily,
      tenureDays,
      totalInterest,
      totalRepayable,
      repayDate: row.cam_repay_date || '',
      // FCU verification terms
      pennyVerificationUtr: row.penny_verification_utr,
      isPennyVerified: Boolean(row.penny_verification_utr || row.is_penny_verified),
      // Bank account details
      bankName: row.bank_name,
      accountNumber: row.bank_account_no,
      ifscCode: row.bank_ifsc,
      accountHolderName: row.bank_account_holder,
    };

    return res.json({
      success: true,
      preview,
      juspayConfig: getSanitizedConfig(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/disbursals/:id/juspay-pay
 * Automated loan disbursal payout via Juspay API:
 * 1. Validates CAM approved loan amount and beneficiary bank account details.
 * 2. Initiates transfer via Juspay Payout Orders API (IMPS/NEFT/RTGS).
 * 3. On success, records transaction in disbursements, loans (ACTIVE), leads (DISBURSED), and panel_logs.
 * 4. Triggers customer WhatsApp confirmation notification with bank UTR and loan details.
 */
async function payViaJuspay(req, res, next) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const { id } = req.params;
    const {
      accountNumber,
      ifsc,
      accountHolderName,
      bankName,
      transferMode = 'IMPS',
      remarks,
    } = req.body;

    let rawUserId = null;
    let leadNumberParam = id ? String(id).trim() : '';

    if (typeof id === 'string' && id.startsWith('U') && !isNaN(parseInt(id.slice(1), 10))) {
      rawUserId = parseInt(id.slice(1), 10);
    } else if (!isNaN(parseInt(id, 10)) && String(parseInt(id, 10)).length <= 6) {
      rawUserId = parseInt(id, 10);
    }

    // 1. Fetch live lead, user, CAM, and bank details with FOR UPDATE lock
    const [rows] = await connection.query(`
      SELECT
        l.id AS lead_record_id,
        l.lead_number,
        COALESCE(l.user_id, u.id) AS user_id,
        COALESCE(r.reloan_number, l.loan_id, la.loan_account_number, '') AS centralized_loan_id,
        COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,''))) AS borrower,
        COALESCE(l.mobile, u.mobile_number, u.phone, '') AS mobile_number,
        COALESCE(l.email, u.email, '') AS email,
        COALESCE(r.approved_amount, cam.loan_amount, l.approved_amount, l.requested_amount) AS cam_loan_amount,
        COALESCE(r.approved_amount, l.approved_amount, 0) AS approved_amount,
        COALESCE(cam.processing_fee, 0) AS cam_processing_fee,
        COALESCE(cam.gst_on_processing_fee, 0) AS cam_gst,
        COALESCE(cam.documentation_charges, 0) AS cam_doc_charges,
        COALESCE(cam.other_charges, 0) AS cam_other_charges,
        COALESCE(cam.total_charges, 0) AS cam_total_charges,
        COALESCE(cam.net_disbursed_amount, 0) AS cam_net_amount,
        COALESCE(r.interest_rate, cam.roi_daily_percent) AS cam_roi,
        COALESCE(r.tenure_days, cam.tenure_days) AS cam_tenure,
        cam.disbursal_date AS cam_disbursal_date,
        cam.repay_date AS cam_repay_date,
        cam.total_amount_payable AS cam_total_payable,
        COALESCE(b.bank_name, u.bank_name, '') AS bank_name,
        COALESCE(b.account_number, u.account_number, '') AS bank_account_no,
        COALESCE(b.ifsc_code, u.ifsc_code, '') AS bank_ifsc,
        COALESCE(b.account_holder_name, u.account_holder_name, l.name, '') AS bank_account_holder,
        '' AS penny_verification_utr,
        COALESCE(r.status, l.status) AS workflow_status,
        la.id AS existing_loan_pk,
        la.status AS existing_loan_status,
        IF(r.id IS NOT NULL OR l.is_reloan = 1, 1, 0) AS is_reloan,
        IF(r.id IS NOT NULL OR l.is_reloan = 1, COALESCE(r.reloan_cycle, l.reloan_cycle, 'R1'), '') AS reloan_cycle,
        IF(r.id IS NOT NULL OR l.is_reloan = 1, COALESCE(r.previous_loan_id, l.previous_loan_id, ''), '') AS previous_loan_id,
        r.id AS current_reloan_id
      FROM leads l
      LEFT JOIN users u ON (l.user_id = u.id OR l.id = u.id)
      LEFT JOIN reloans r ON (
        r.id = (
          SELECT id FROM reloans 
          WHERE (lead_id = l.id OR user_id = l.user_id) 
            AND status NOT IN ('REJECTED', 'CANCELLED') 
          ORDER BY (status IN ('SENT_TO_ACCOUNT', 'SENT_TO_ACCOUNTS', 'DISBURSAL_PENDING')) DESC, id DESC 
          LIMIT 1
        )
      )
      LEFT JOIN cam_details cam ON (
        cam.id = (
          SELECT id FROM cam_details 
          WHERE (lead_id = l.id OR lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci OR user_id = l.user_id)
          ORDER BY (lead_id = l.id OR lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci) DESC, id DESC
          LIMIT 1
        )
      )
      LEFT JOIN customer_bank_accounts b ON (b.lead_id = l.id OR b.user_id = l.user_id)
      LEFT JOIN loans la ON (la.lead_id = l.id AND la.status = 'ACTIVE')
      WHERE (u.id = ? AND ? > 0)
         OR l.id = ?
         OR l.lead_number = ?
         OR l.loan_id = ?
         OR l.lead_number LIKE CONCAT('%', ?, '%')
      ORDER BY l.id DESC
      LIMIT 1;
    `, [
      rawUserId || 0,
      rawUserId || 0,
      rawUserId || 0,
      leadNumberParam,
      leadNumberParam,
      leadNumberParam,
    ]);

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: `Borrower / Lead record "${id}" not found in database.` });
    }

    const row = rows[0];
    const isReloan = Boolean(row.is_reloan || row.current_reloan_id);
    const targetUserId = row.user_id;
    const targetLeadId = row.lead_record_id;
    const leadNumber = row.lead_number || `LEAD-${targetLeadId}`;
    let loanId = (row.centralized_loan_id || row.lead_number || '').trim();

    // Prevent double disbursal
    if (String(row.workflow_status).toUpperCase() === 'DISBURSED' || row.existing_loan_status === 'ACTIVE') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Lead ${leadNumber} has already been disbursed. Loan is active.`,
      });
    }

    // Reloan safety check: verify borrower's prior loan is not still ACTIVE
    if (isReloan) {
      const [activePrior] = await connection.query(`
        SELECT id, loan_account_number, principal_amount, status 
        FROM loans 
        WHERE user_id = ? AND status = 'ACTIVE' AND lead_id != ?
        LIMIT 1;
      `, [targetUserId, targetLeadId]);
      if (activePrior.length > 0) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `Cannot disburse reloan: Previous loan "${activePrior[0].loan_account_number}" is still ACTIVE. Please ensure the borrower's previous loan is settled/closed before disbursing a reloan.`
        });
      }
    }

    const effectiveAppId = '';

    // 2. Resolve CAM loan amounts approved by Credit & FCU (Real data required, NO fallbacks)
    const sanctionedAmount = Number(row.cam_loan_amount) || Number(row.approved_amount);
    if (!sanctionedAmount || isNaN(sanctionedAmount) || sanctionedAmount <= 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Approved loan amount is missing or invalid for lead ${leadNumber}.`,
      });
    }

    const roiDaily = Number(row.cam_roi);
    if (isNaN(roiDaily) || roiDaily <= 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Real daily ROI interest rate is missing in CAM for lead ${leadNumber}.`,
      });
    }

    const tenureDays = Number(row.cam_tenure);
    if (!tenureDays || isNaN(tenureDays) || tenureDays <= 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Real loan tenure in days is missing in CAM for lead ${leadNumber}.`,
      });
    }

    const processingFee = (!isReloan && Number(row.cam_processing_fee) > 0) 
      ? Number(row.cam_processing_fee) 
      : Number((sanctionedAmount * 0.10).toFixed(2));
    const gstAmount = (!isReloan && Number(row.cam_gst) > 0) 
      ? Number(row.cam_gst) 
      : Number((processingFee * 0.18).toFixed(2));
    const docCharges = (!isReloan && Number(row.cam_doc_charges) > 0)
      ? Number(row.cam_doc_charges)
      : (isReloan ? 0 : 295); // Rs 250 + 18% GST (Rs 45) = Rs 295
    const cfCharges = (!isReloan && Number(row.cam_other_charges) > 0)
      ? Number(row.cam_other_charges)
      : (isReloan ? 0 : 118); // Rs 100 + 18% GST (Rs 18) = Rs 118
    const totalCharges = (!isReloan && Number(row.cam_total_charges) > 0)
      ? Number(row.cam_total_charges)
      : Number((processingFee + gstAmount + docCharges + cfCharges).toFixed(2));
    const netDisbursedAmount = (!isReloan && Number(row.cam_net_amount) > 0) 
      ? Number(row.cam_net_amount) 
      : Number((sanctionedAmount - totalCharges).toFixed(2));
    const totalInterest = Number((sanctionedAmount * (roiDaily / 100) * tenureDays).toFixed(2));
    const totalRepayable = (!isReloan && Number(row.cam_total_payable) > 0) 
      ? Number(row.cam_total_payable) 
      : Number((sanctionedAmount + totalInterest).toFixed(2));

    if (netDisbursedAmount <= 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Invalid net disbursal amount: ₹${netDisbursedAmount}. CAM net amount must be positive.`,
      });
    }

    // 3. Resolve Beneficiary Bank Details (Use confirmed request values or fallback to DB records)
    const targetAccountNumber = String(accountNumber || row.bank_account_no || '').replace(/\s|-/g, '').trim();
    const targetIfsc = String(ifsc || row.bank_ifsc || '').trim().toUpperCase();
    const targetHolderName = String(accountHolderName || row.bank_account_holder || row.borrower || '').trim();
    const targetBankName = String(bankName || row.bank_name || '').trim();

    if (!targetAccountNumber || !targetIfsc || !targetHolderName) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Complete beneficiary bank account details (Account Number, IFSC, Account Holder Name) are required for payout.',
      });
    }

    // 4. Synchronize/Update bank details in customer_bank_accounts if provided/overridden
    try {
      await connection.query(`
        INSERT INTO customer_bank_accounts (
          user_id, lead_id, bank_name, account_number, ifsc_code, account_holder_name, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())
        ON DUPLICATE KEY UPDATE
          bank_name = VALUES(bank_name),
          account_number = VALUES(account_number),
          ifsc_code = VALUES(ifsc_code),
          account_holder_name = VALUES(account_holder_name),
          updated_at = NOW();
      `, [targetUserId, targetLeadId, targetBankName, targetAccountNumber, targetIfsc, targetHolderName]);
    } catch (bankSyncErr) {
      console.warn('[payViaJuspay] customer_bank_accounts sync notice:', bankSyncErr.message);
    }

    // 5. Use existing Loan ID or Lead Number (do NOT generate custom loan ID)
    loanId = (row.centralized_loan_id || row.lead_number || '').trim();
    const juspayOrderId = `FL_DISB_${targetLeadId}_${Date.now()}`;

    // 6. Invoke Payout Gateway Service (NO simulation, NO gateway fallback)
    const targetGateway = String(req.body.gateway || 'JUSPAY').toUpperCase();
    let payoutResult = null;
    let gatewayUsed = 'JUSPAY';

    try {
      if (gatewayUsed === 'JUSPAY') {
        payoutResult = await juspayService.createPayoutOrder({
          orderId: juspayOrderId,
          amount: netDisbursedAmount,
          customerId: targetUserId || targetLeadId,
          customerPhone: row.mobile_number,
          customerEmail: row.email,
          accountNumber: targetAccountNumber,
          ifsc: targetIfsc,
          beneficiaryName: targetHolderName,
          transferMode,
          remarks: remarks || `Disbursal for ${leadNumber}`,
          purpose: 'LOAN_DISBURSAL',
        });
      }
    } catch (payoutErr) {
      await connection.rollback();
      return res.status(502).json({
        success: false,
        message: `Payout Gateway Error (${gatewayUsed}): ${payoutErr.message}`,
        details: payoutErr.message,
        gateway: gatewayUsed,
      });
    }

    if (!payoutResult || !payoutResult.success) {
      await connection.rollback();
      return res.status(502).json({
        success: false,
        message: payoutResult?.message || `Payout failed via ${gatewayUsed}.`,
        details: payoutResult?.rawResponse || payoutResult?.message,
        gateway: gatewayUsed,
      });
    }

    const finalUtr = payoutResult.utr ? String(payoutResult.utr).toUpperCase() : (payoutResult.orderId || null);
    const now = new Date();
    const dueDateObj = new Date(now.getTime() + tenureDays * 24 * 60 * 60 * 1000);
    const dueDateFormatted = dueDateObj.toISOString().split('T')[0];

    // 7. Record in disbursements table
    await connection.query(`
      INSERT INTO disbursements (user_id, amount, disbursed_at, created_at)
      VALUES (?, ?, NOW(), NOW());
    `, [targetUserId, netDisbursedAmount]);

    // 8. Create or Update active loan in loans table (prevent duplicate loan creation for the same lead)
    const [existingLoans] = await connection.query(`
      SELECT id, loan_account_number, status 
      FROM loans 
      WHERE loan_account_number = ? OR (lead_id = ? AND status NOT IN ('CLOSED', 'SETTLED', 'REJECTED'))
      ORDER BY (loan_account_number = ?) DESC, id DESC 
      LIMIT 1;
    `, [loanId, targetLeadId, loanId]);

    if (existingLoans.length > 0) {
      await connection.query(`
        UPDATE loans 
        SET loan_account_number = ?, principal_amount = ?, interest_amount = ?,
            fees_amount = ?, total_payable = ?, tenure_days = ?, interest_rate = ?,
            disbursement_date = CURDATE(), maturity_date = ?, status = 'ACTIVE',
            updated_at = NOW()
        WHERE id = ?;
      `, [
        loanId, sanctionedAmount, totalInterest,
        processingFee + gstAmount, totalRepayable, tenureDays, roiDaily,
        dueDateFormatted, existingLoans[0].id
      ]);
    } else {
      await connection.query(`
        INSERT INTO loans (
          loan_account_number, lead_id, user_id, principal_amount, interest_amount,
          fees_amount, total_payable, tenure_days, interest_rate, disbursement_date,
          maturity_date, status, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, CURDATE(),
          ?, 'ACTIVE', NOW(), NOW()
        ) ON DUPLICATE KEY UPDATE
          status = 'ACTIVE',
          disbursement_date = CURDATE(),
          maturity_date = VALUES(maturity_date),
          total_payable = VALUES(total_payable),
          fees_amount = VALUES(fees_amount),
          updated_at = NOW();
      `, [
        loanId, targetLeadId, targetUserId, sanctionedAmount, totalInterest,
        processingFee + gstAmount, totalRepayable, tenureDays, roiDaily,
        dueDateFormatted,
      ]);
    }

    // 9. Update leads table to DISBURSED
    await connection.query(`
      UPDATE leads
      SET loan_id = ?, status = 'DISBURSED', current_stage = 'DISBURSED', updated_at = NOW()
      WHERE id = ? OR lead_number = ?;
    `, [loanId, targetLeadId, leadNumber]);

    // 9.1. If this is a reloan, update reloans table
    if (Boolean(row.is_reloan) || row.reloan_cycle || row.current_reloan_id) {
      try {
        await connection.query(`
          UPDATE reloans 
          SET status = 'DISBURSED', current_stage = 'DISBURSED', updated_at = NOW() 
          WHERE lead_id = ? AND (reloan_number = ? OR id = ? OR lead_id = ?);
        `, [targetLeadId, loanId, row.current_reloan_id || 0, targetLeadId]);
      } catch (rlnErr) {
        console.warn('reloans update notice:', rlnErr.message);
      }
    }

    // 9.2. Sync into loan_accounts table
    try {
      await connection.query(`
        INSERT INTO loan_accounts (
          id, borrower, phone, email, purpose, principal, interest_rate, tenure,
          disbursed_on, due_date, status, outstanding, total_repayable, total_paid,
          bank_name, bank_account_no, bank_ifsc, bank_utr, bank_disbursed_amount,
          bank_disbursed_on, disbursement_date, maturity_date, application_id,
          created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, 'Personal Loan', ?, ?, ?,
          CURDATE(), ?, 'Active', ?, ?, 0.00,
          ?, ?, ?, ?, ?,
          CURDATE(), CURDATE(), ?, ?,
          NOW(), NOW()
        ) ON DUPLICATE KEY UPDATE
          status = 'Active',
          outstanding = VALUES(outstanding),
          total_repayable = VALUES(total_repayable),
          disbursed_on = CURDATE(),
          bank_utr = VALUES(bank_utr),
          bank_disbursed_amount = VALUES(bank_disbursed_amount),
          bank_disbursed_on = CURDATE(),
          updated_at = NOW();
      `, [
        loanId,
        row.borrower || 'Borrower',
        row.mobile_number || '',
        row.email || '',
        sanctionedAmount,
        roiDaily,
        tenureDays,
        dueDateFormatted,
        totalRepayable,
        totalRepayable,
        targetBankName,
        targetAccountNumber,
        targetIfsc,
        finalUtr,
        netDisbursedAmount,
        dueDateFormatted,
        row.application_id || ''
      ]);
    } catch (laErr) {
      console.warn('loan_accounts sync notice:', laErr.message);
    }

    // 10. Record detailed action in panel_logs
    const officerName = (req.user && (req.user.name || req.user.email)) || 'Account Manager';
    try {
      await connection.query(`
        INSERT INTO panel_logs (lead_id, panel_name, user_name, action, old_status, new_status, remarks, details, created_at)
        VALUES (?, 'OPERATIONS', ?, 'JUSPAY_DISBURSAL_COMPLETED', ?, 'DISBURSED', ?, ?, NOW());
      `, [
        targetLeadId,
        officerName,
        row.workflow_status || 'SENT_TO_ACCOUNTS',
        `Disbursed ₹${netDisbursedAmount.toLocaleString('en-IN')} via ${gatewayUsed} (${transferMode}). Order ID: ${payoutResult.orderId || payoutResult.merchantRequestId || juspayOrderId}. Bank UTR: ${finalUtr}`,
        JSON.stringify({
          gateway: gatewayUsed,
          orderId: payoutResult.orderId || payoutResult.merchantRequestId || juspayOrderId,
          fulfillmentId: payoutResult.fulfillmentId || null,
          utr: finalUtr,
          amount: netDisbursedAmount,
          sanctioned: sanctionedAmount,
          deductions: Number((processingFee + gstAmount).toFixed(2)),
          loan_id: loanId,
          transferMode,
          beneficiary: {
            name: targetHolderName,
            account: `****${targetAccountNumber.slice(-4)}`,
            ifsc: targetIfsc,
            bank: targetBankName,
            vpa: payoutResult.customerVpa || null,
          },
          isSimulated: payoutResult.isSimulated || false,
          disbursedAt: now.toISOString(),
        }),
      ]);

      // Also record as DISBURSAL_UTR_SUBMITTED so all legacy queries and statement generators find the UTR automatically
      await connection.query(`
        INSERT INTO panel_logs (lead_id, panel_name, user_name, action, old_status, new_status, remarks, details, created_at)
        VALUES (?, 'OPERATIONS', ?, 'DISBURSAL_UTR_SUBMITTED', ?, 'DISBURSED', ?, ?, NOW());
      `, [
        targetLeadId,
        officerName,
        row.workflow_status || 'SENT_TO_ACCOUNTS',
        `Disbursed via Bank Transfer. Bank UTR: ${finalUtr}. Net Amount: ₹${netDisbursedAmount.toLocaleString('en-IN')}`,
        JSON.stringify({
          utr: finalUtr,
          bank_utr: finalUtr,
          amount: netDisbursedAmount,
          sanctioned: sanctionedAmount,
          loan_id: loanId,
          order_id: payoutResult.orderId || payoutResult.merchantRequestId || juspayOrderId,
          gateway: gatewayUsed,
          disbursed_at: now.toISOString(),
        }),
      ]);

      // Clear in-memory transfer state
      transferState.delete(targetUserId);
      transferState.delete(`U${String(targetUserId).padStart(3, '0')}`);
      transferState.delete(targetLeadId);
    } catch (logErr) {
      console.warn('[payViaJuspay panel_logs notice]', logErr.message);
    }

    // 11. Add note in panel_notes
    try {
      await connection.query(`
        INSERT INTO panel_notes (lead_id, panel_name, user_name, note, created_at)
        VALUES (?, 'OPERATIONS', ?, ?, NOW());
      `, [
        targetLeadId,
        officerName,
        `[${gatewayUsed} PAYOUT] Loan amount ₹${netDisbursedAmount.toLocaleString('en-IN')} successfully paid into ${targetBankName} A/C ****${targetAccountNumber.slice(-4)} (${targetIfsc}). UTR: ${finalUtr}. Loan ID: ${loanId}.`,
      ]);
    } catch (noteErr) {
      console.warn('[payViaJuspay panel_notes notice]', noteErr.message);
    }

    await connection.commit();

    // 12. Trigger WhatsApp disbursal notification (non-blocking)
    let whatsappResult = null;
    try {
      whatsappResult = await sendDisbursalWhatsAppNotification({
        phone: row.mobile_number,
        name: row.borrower,
        sanctioned: sanctionedAmount,
        netAmount: netDisbursedAmount,
        loanId,
        utr: finalUtr,
        bankName: targetBankName,
        accountNo: `****${targetAccountNumber.slice(-4)}`,
        tenureDays,
        repayDate: dueDateFormatted,
        totalRepayable,
      });
    } catch (waErr) {
      console.warn('[payViaJuspay WhatsApp notification notice]:', waErr.message);
    }

    return res.status(200).json({
      success: true,
      message: `Disbursal of ₹${netDisbursedAmount.toLocaleString('en-IN')} successfully completed via Juspay to ${targetHolderName}!`,
      orderId: juspayResult.orderId,
      utr: finalUtr,
      fulfillmentId: juspayResult.fulfillmentId,
      amount: netDisbursedAmount,
      sanctionedAmount,
      loanId,
      leadId: leadNumber,
      leadRecordId: targetLeadId,
      borrower: row.borrower,
      transferMode,
      bank: targetBankName,
      accountNo: targetAccountNumber,
      ifsc: targetIfsc,
      isSimulated: Boolean(juspayResult.isSimulated),
      whatsappSent: Boolean(whatsappResult?.success),
      disbursedAt: now.toISOString(),
    });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
}

/**
 * GET /api/disbursals/juspay/status/:orderId
 * Check real-time payout order status directly from Juspay
 */
async function checkJuspayOrderStatus(req, res, next) {
  try {
    const { orderId } = req.params;
    const result = await juspayService.getPayoutOrderStatus(orderId);
    return res.json(result);
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/disbursals/juspay/webhook
 * Receives webhook callbacks from Juspay for asynchronous fulfillment status updates
 */
async function handleJuspayWebhook(req, res, next) {
  try {
    const event = req.body;
    console.log('[Juspay Webhook Received]:', JSON.stringify(event).slice(0, 300));

    const orderId = event.orderId || event.data?.orderId;
    const status = event.status || event.data?.status || event.event_name;
    const utr = event.utr || event.data?.utr || event.fulfillment?.utr;

    if (orderId && utr) {
      // Find lead associated with order ID and update panel log / loans if pending
      try {
        await pool.query(`
          INSERT INTO panel_logs (panel_name, user_name, action, remarks, details, created_at)
          VALUES ('OPERATIONS', 'Juspay Webhook', 'JUSPAY_WEBHOOK_EVENT', ?, ?, NOW());
        `, [
          `Webhook received for Order ${orderId}: ${status}. UTR: ${utr}`,
          JSON.stringify(event),
        ]);
      } catch (logErr) {
        console.warn('[Juspay Webhook log notice]:', logErr.message);
      }
    }

    return res.status(200).json({ success: true, message: 'Webhook processed' });
  } catch (error) {
    console.error('[Juspay Webhook Error]:', error);
    return res.status(200).json({ success: false, message: error.message });
  }
}

/**
 * GET /api/disbursals/juspay/config
 * Exposes sanitized gateway configuration and live connectivity status
 */
async function getJuspayConfig(req, res, next) {
  try {
    const configData = getSanitizedConfig();
    return res.json({
      success: true,
      config: configData,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getDisbursals,
  markTransferred,
  submitUTR,
  finaliseBatch,
  getCompletedDisbursals,
  exportDisbursalReport,
  getCamAndBankPreview,
  payViaJuspay,
  checkJuspayOrderStatus,
  handleJuspayWebhook,
  getJuspayConfig,
};

