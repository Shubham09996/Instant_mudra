const { pool } = require('../config/db');

function clean10(p) {
  if (!p) return '';
  const d = String(p).replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : d;
}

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
 * Helper to calculate dynamic live payoff, early closure rebate, and pro-rata interest
 */
function calculateDynamicEarlyPayoff({ principal, roiDaily, tenureDays, disbursalDateObj, repayments, loanWaiverAmount, loanDbStatus }) {
  const contractualInterest = Number((principal * (roiDaily / 100) * tenureDays).toFixed(2));
  const totalContractualRepayable = Number((principal + contractualInterest).toFixed(2));

  let isFullClosureFlagged = false;
  let explicitWaiver = Number(loanWaiverAmount || 0);
  let explicitDaysElapsed = null;
  let latestPayDate = null;

  const totalPaid = repayments
    .filter(r => r.status === 'Paid' || r.status === 'SUCCESS' || r.status === 'CAPTURED')
    .reduce((sum, r) => {
      const pType = String(r.payment_type || '').toUpperCase();
      if (
        pType === 'FULL_CLOSURE' || 
        pType === 'WAIVER_SETTLEMENT' || 
        (r.balance_after_payment !== undefined && r.balance_after_payment !== null && Number(r.balance_after_payment) <= 0)
      ) {
        isFullClosureFlagged = true;
      }
      if (r.waiver_amount && Number(r.waiver_amount) > 0) {
        explicitWaiver = Math.max(explicitWaiver, Number(r.waiver_amount));
      }
      if (r.raw_response) {
        try {
          const parsed = typeof r.raw_response === 'string' ? JSON.parse(r.raw_response) : r.raw_response;
          if (parsed?.notes?.settlement_type === 'full_closure' || parsed?.notes?.settlement_type === 'waiver_settlement') {
            isFullClosureFlagged = true;
          }
          if (parsed?.notes?.waiver_amount && Number(parsed.notes.waiver_amount) > 0) {
            explicitWaiver = Math.max(explicitWaiver, Number(parsed.notes.waiver_amount));
          }
          if (parsed?.notes?.days_elapsed !== undefined) {
            const el = parseInt(parsed.notes.days_elapsed, 10);
            if (!isNaN(el) && el >= 0) {
              if (explicitDaysElapsed === null || el < explicitDaysElapsed) {
                explicitDaysElapsed = el;
              }
            }
          }
        } catch {}
      }
      const msg = String(r.payment_message || r.remarks || '');
      if (msg.toLowerCase().includes('waiver') && msg.includes('₹0.00')) {
        isFullClosureFlagged = true;
      }

      const pDate = parseDateRobust(r.payment_time || r.paymentTime || r.date, false);
      if (pDate) {
        if (!latestPayDate || pDate > latestPayDate) latestPayDate = pDate;
      }
      return sum + Number(r.amount || 0);
    }, 0);

  // Determine elapsed days vs remaining days for early payment interest rebate
  // Disburse day is counted as Day 0, next day as Day 1
  let effectiveDaysElapsed = tenureDays;
  if (explicitDaysElapsed !== null) {
    effectiveDaysElapsed = Math.min(tenureDays, explicitDaysElapsed);
  } else if (latestPayDate && disbursalDateObj) {
    const d1 = new Date(disbursalDateObj.getFullYear(), disbursalDateObj.getMonth(), disbursalDateObj.getDate()).getTime();
    const d2 = new Date(latestPayDate.getFullYear(), latestPayDate.getMonth(), latestPayDate.getDate()).getTime();
    const calendarDiff = Math.max(0, Math.round((d2 - d1) / 86400000));
    effectiveDaysElapsed = Math.min(tenureDays, calendarDiff);
  } else if (totalPaid > 0) {
    effectiveDaysElapsed = 0;
  }

  const remainingDays = Math.max(0, tenureDays - effectiveDaysElapsed);
  const accruedInterestToPayDate = Number((principal * (roiDaily / 100) * effectiveDaysElapsed).toFixed(2));
  
  // Early payment interest rebate: subtract unearned interest of remaining days from total
  const remainingInterestRebate = (remainingDays > 0 && (totalPaid > 0 || isFullClosureFlagged))
    ? Number((principal * (roiDaily / 100) * remainingDays).toFixed(2))
    : 0;

  // Total deductions = remaining unearned interest rebate + approved waiver amount
  const totalConcessions = Number((remainingInterestRebate + explicitWaiver).toFixed(2));

  // Outstanding = total contractual repayable minus total paid minus remaining interest rebate minus waiver amount
  let effectiveOutstanding = Math.max(0, Number((totalContractualRepayable - totalPaid - totalConcessions).toFixed(2)));

  const isDbClosed = String(loanDbStatus || '').toUpperCase() === 'CLOSED' || String(loanDbStatus || '').toUpperCase() === 'SETTLED';
  const isSettledByMath = effectiveOutstanding === 0 && (totalPaid > 0 || explicitWaiver > 0);
  const isFullySettled = isSettledByMath || isFullClosureFlagged || (isDbClosed && totalPaid > 0);

  if (isFullySettled) {
    effectiveOutstanding = 0;
  }

  const totalWaivers = isFullySettled
    ? (totalContractualRepayable > totalPaid ? Number((totalContractualRepayable - totalPaid).toFixed(2)) : totalConcessions)
    : totalConcessions;

  return {
    contractualInterest,
    totalContractualRepayable,
    totalPaid,
    effectiveDaysElapsed,
    remainingDays,
    accruedInterestToPayDate,
    remainingInterestRebate,
    unaccruedInterest: remainingInterestRebate,
    earlyInterestRebate: remainingInterestRebate,
    isEarlySettled: remainingInterestRebate > 0 && totalPaid > 0,
    isWaiverSettled: explicitWaiver > 0,
    explicitWaiver,
    totalWaivers,
    effectiveOutstanding,
    isFullySettled,
    latestPayDate,
  };
}

/**
 * Helper to fetch consolidated repayments from payments table in fundlelo_db
 */
async function fetchAllVerifiedRepayments(loanId, userId) {
  const repaymentsMap = new Map();

  try {
    let query = `
      SELECT 
        p.id,
        p.loan_id,
        p.lead_id,
        COALESCE(la.loan_account_number, l.loan_id, l.lead_number) AS display_loan_id,
        COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Customer') AS customer_name,
        COALESCE(l.mobile, u.mobile_number, '') AS phone,
        COALESCE(l.user_id, u.id) AS user_id,
        p.amount,
        p.payment_method,
        p.status,
        p.transaction_reference,
        p.payment_date,
        p.remarks,
        p.created_at
      FROM payments p
      LEFT JOIN loans la ON p.loan_id = la.id
      LEFT JOIN leads l ON (p.lead_id = l.id OR la.lead_id = l.id)
      LEFT JOIN users u ON (l.user_id = u.id OR la.user_id = u.id)
    `;

    const params = [];
    const conditions = [];

    if (loanId) {
      conditions.push(`(p.loan_id = ? OR la.loan_account_number COLLATE utf8mb4_unicode_ci = ? OR l.loan_id COLLATE utf8mb4_unicode_ci = ? OR CONCAT('LN-', l.id) COLLATE utf8mb4_unicode_ci = ?)`);
      params.push(loanId, loanId, loanId, loanId);
    }

    if (userId) {
      conditions.push(`(l.user_id = ? OR u.id = ?)`);
      params.push(userId, userId);
    }

    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(' AND ')}`;
    }

    query += ` ORDER BY p.id DESC;`;

    const [rows] = await pool.query(query, params);

    for (const r of rows) {
      const dateObj = r.payment_date || r.created_at || new Date();
      const dateStr = new Date(dateObj).toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      });

      const amount = Number(r.amount) || 0;
      const txnId = r.transaction_reference || `TXN${r.id}`;
      const ordId = `ORD_${r.id}`;
      const key = `PAY_${r.id}`;

      repaymentsMap.set(key, {
        id: r.id,
        loanId: r.display_loan_id || (r.loan_id ? `LN-${r.loan_id}` : null),
        leadId: r.lead_id,
        userId: r.user_id,
        customerName: r.customer_name,
        phone: r.phone,
        date: dateStr,
        paymentTime: r.payment_date || r.created_at,
        amount,
        principal: Number((amount * 0.85).toFixed(2)),
        interest: Number((amount * 0.15).toFixed(2)),
        status: r.status === 'SUCCESS' ? 'Paid' : (r.status || 'Pending'),
        method: r.payment_method || 'UPI / Bank Transfer',
        orderId: ordId,
        transactionId: txnId,
        ref: txnId,
        remarks: r.remarks || '',
      });
    }
  } catch (err) {
    console.warn('Notice: payments table query error:', err.message);
  }

  // 2. Fetch from loan_repayments table (populated by Razorpay webhook /RZHOOK/)
  try {
    let lrQuery = `
      SELECT 
        lr.id,
        lr.loan_id,
        lr.user_id,
        lr.amount,
        lr.payment_method,
        lr.razorpay_payment_id,
        lr.razorpay_order_id,
        lr.bank_reference,
        lr.payment_message,
        lr.status,
        lr.payment_time,
        lr.created_at,
        lr.raw_response,
        lr.waiver_amount,
        lr.payment_type,
        lr.balance_after_payment,
        l.id AS lead_id,
        COALESCE(la.loan_account_number, lr.loan_id, l.lead_number) AS display_loan_id,
        lr.loan_id AS raw_loan_id,
        COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Customer') AS customer_name,
        COALESCE(l.mobile, u.mobile_number, '') AS phone
      FROM loan_repayments lr
      LEFT JOIN loans la ON (lr.loan_id COLLATE utf8mb4_unicode_ci = la.loan_account_number COLLATE utf8mb4_unicode_ci)
      LEFT JOIN leads l ON (
        lr.loan_id COLLATE utf8mb4_unicode_ci = l.loan_id COLLATE utf8mb4_unicode_ci 
        OR lr.loan_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci 
        OR CAST(lr.loan_id AS CHAR) COLLATE utf8mb4_unicode_ci = CAST(l.id AS CHAR) 
        OR la.lead_id = l.id
      )
      LEFT JOIN users u ON (lr.user_id = u.id OR l.user_id = u.id OR la.user_id = u.id)
      WHERE lr.status IN ('SUCCESS', 'PAID', 'CAPTURED')
    `;

    const lrParams = [];
    if (loanId) {
      lrQuery += ` AND (lr.loan_id = ? OR la.loan_account_number COLLATE utf8mb4_unicode_ci = ? OR l.loan_id COLLATE utf8mb4_unicode_ci = ? OR l.id = ?)`;
      lrParams.push(loanId, loanId, loanId, loanId);
    }
    if (userId) {
      lrQuery += ` AND (lr.user_id = ? OR l.user_id = ? OR u.id = ?)`;
      lrParams.push(userId, userId, userId);
    }
    lrQuery += ` ORDER BY lr.id DESC;`;

    const [lrRows] = await pool.query(lrQuery, lrParams);
    for (const r of lrRows) {
      const dateObj = r.payment_time || r.created_at || new Date();
      const dateStr = new Date(dateObj).toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      });
      const amount = Number(r.amount) || 0;
      const txnId = r.razorpay_payment_id || r.bank_reference || `RZ_${r.id}`;
      const ordId = r.razorpay_order_id || `ORD_${r.id}`;
      const key = `LR_${r.id}`;

      let custName = r.customer_name;
      let mobile = r.phone;
      if ((!custName || custName.trim() === '' || custName === 'Customer') && r.raw_response) {
        try {
          const parsed = typeof r.raw_response === 'string' ? JSON.parse(r.raw_response) : r.raw_response;
          if (parsed?.notes?.borrower) custName = parsed.notes.borrower;
          if (parsed?.notes?.phone) mobile = parsed.notes.phone;
        } catch {}
      }

      repaymentsMap.set(key, {
        id: `LR_${r.id}`,
        loanId: r.raw_loan_id || r.display_loan_id,
        rawLoanId: r.raw_loan_id,
        leadId: r.lead_id,
        userId: r.user_id,
        customerName: custName || 'Borrower',
        phone: mobile || '',
        date: dateStr,
        paymentTime: r.payment_time || r.created_at,
        amount,
        principal: Number((amount * 0.85).toFixed(2)),
        interest: Number((amount * 0.15).toFixed(2)),
        status: 'Paid',
        method: r.payment_method ? (r.payment_method.toUpperCase() === 'RAZORPAY' ? 'Razorpay' : r.payment_method) : 'Razorpay',
        orderId: ordId,
        transactionId: txnId,
        ref: txnId,
        remarks: r.payment_message || 'Payment received via Razorpay Webhook',
        payment_type: r.payment_type || '',
        balance_after_payment: r.balance_after_payment !== null && r.balance_after_payment !== undefined ? Number(r.balance_after_payment) : null,
        waiver_amount: Number(r.waiver_amount || 0),
        raw_response: r.raw_response,
      });
    }
  } catch (err) {
    console.warn('Notice: loan_repayments table query error:', err.message);
  }

  return Array.from(repaymentsMap.values());
}

/**
 * GET /api/repayments
 * Get customer loans and payment history consolidated from fundlelo_db (leads, loans, users, payments)
 */
async function getRepayments(req, res, next) {
  try {
    const { loanId, userId } = req.query;

    // 1. Fetch active customer loan accounts from leads & loans joined with users, cam_details, customer_bank_accounts
    let query = `
      SELECT 
        la.id AS loan_pk,
        COALESCE(la.loan_account_number, l.loan_id, l.lead_number) AS loan_id,
        COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Borrower') AS customer_name,
        COALESCE(l.mobile, u.mobile_number, '') AS phone,
        COALESCE(l.email, u.email, '') AS email,
        COALESCE(l.loan_purpose, 'Personal Loan') AS purpose,
        COALESCE(la.principal_amount, cam.loan_amount, l.approved_amount, l.requested_amount, 5000) AS loan_amount,
        COALESCE(la.interest_rate, cam.roi_daily_percent, 1.0) AS interest_rate,
        COALESCE(cam.roi_daily_percent, 1.0) AS cam_roi,
        COALESCE(la.tenure_days, cam.tenure_days, 7) AS tenure,
        'Days' AS tenure_unit,
        COALESCE(la.disbursement_date, cam.disbursal_date, '') AS disbursed_on,
        COALESCE(la.maturity_date, cam.repay_date, '') AS due_date,
        COALESCE(la.status, l.status, 'PENDING') AS status,
        COALESCE(la.total_payable, cam.total_amount_payable, 5000) AS total_repayable,
        COALESCE(la.total_payable, cam.total_amount_payable, 5000) AS total_payable,
        COALESCE(b.bank_name, u.bank_name, '') AS bank_name,
        COALESCE(b.account_number, u.account_number, '') AS bank_account_no,
        COALESCE(b.ifsc_code, u.ifsc_code, '') AS bank_ifsc,
        '' AS penny_verification_utr,
        d.amount AS bank_disbursed_amount,
        COALESCE(la.waiver_amount, 0) AS waiver_amount,
        la.status AS loan_db_status,
        COALESCE(la.created_at, l.created_at, NOW()) AS created_at,
        l.id AS lead_id,
        l.lead_number,
        l.is_reloan,
        u.id AS user_id
      FROM leads l
      LEFT JOIN loans la ON (la.lead_id = l.id OR la.user_id = l.user_id)
      LEFT JOIN users u ON (l.user_id = u.id)
      LEFT JOIN cam_details cam ON (
        cam.lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci OR 
        cam.lead_id COLLATE utf8mb4_unicode_ci = CAST(l.id AS CHAR) COLLATE utf8mb4_unicode_ci OR 
        cam.user_id = l.user_id
      )
      LEFT JOIN customer_bank_accounts b ON (b.lead_id = l.id OR b.user_id = l.user_id)
      LEFT JOIN disbursements d ON (d.user_id = l.user_id)
    `;

    const params = [];
    const conditions = [];

    // Filter strictly to disbursed loans / leads with active loan agreements or recorded disbursals
    conditions.push(`(
      la.status = 'DISBURSED' 
      OR l.status = 'DISBURSED' 
      OR la.disbursement_date IS NOT NULL 
      OR d.id IS NOT NULL
    )`);

    if (loanId) {
      conditions.push(`(
        la.loan_account_number COLLATE utf8mb4_unicode_ci = ? 
        OR (la.loan_account_number IS NULL AND l.loan_id COLLATE utf8mb4_unicode_ci = ?) 
        OR CONCAT('LN-', l.id) COLLATE utf8mb4_unicode_ci = ? 
        OR l.id = ?
      )`);
      params.push(loanId, loanId, loanId, loanId);
    }

    if (userId) {
      conditions.push(`(l.user_id = ? OR u.id = ?)`);
      params.push(userId, userId);
    }

    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(' AND ')}`;
    }

    query += ` ORDER BY l.id DESC;`;

    const [loans] = await pool.query(query, params);

    // Deduplicate loans by loan_pk or lead_id
    const seenLoanKey = new Set();
    const uniqueLoans = loans.filter(l => {
      const key = String(l.loan_pk || l.loan_id || l.lead_id);
      if (seenLoanKey.has(key)) return false;
      seenLoanKey.add(key);
      return true;
    });

    // 2. Query consolidated repayments from payments and loan_repayments table
    const repayments = await fetchAllVerifiedRepayments(loanId, userId);

    // 3. Fetch real disbursal UTRs from panel_logs (separate from penny verification UTR)
    const [disbursalLogs] = await pool.query(`
      SELECT lead_id, remarks, details, created_at 
      FROM panel_logs 
      WHERE action = 'DISBURSAL_UTR_SUBMITTED' 
      ORDER BY id DESC;
    `);

    const disbursalUtrMap = new Map();
    for (const log of disbursalLogs) {
      if (!disbursalUtrMap.has(String(log.lead_id))) {
        let utr = '';
        if (log.details) {
          try {
            const parsed = typeof log.details === 'string' ? JSON.parse(log.details) : log.details;
            utr = parsed.utr || parsed.bank_utr || '';
          } catch {}
        }
        if (!utr && log.remarks) {
          const match = log.remarks.match(/UTR\s*[:=\s]\s*([A-Za-z0-9]+)/i);
          if (match) utr = match[1];
        }
        if (utr) disbursalUtrMap.set(String(log.lead_id), utr);
      }
    }

    const formattedLoans = [];
    for (const l of uniqueLoans) {
      let disbursalDateObj = parseDateRobust(l.disbursed_on, false);
      if (!disbursalDateObj && l.created_at) {
        disbursalDateObj = parseDateRobust(l.created_at, false);
      }

      const lLoanId = l.loan_id ? String(l.loan_id).trim().toLowerCase() : '';
      const lLeadId = String(l.lead_id);

      const isReloan = Boolean(lLoanId === 'fundlelo02' || (lLoanId && lLoanId.includes('reloan')) || (l.is_reloan && lLoanId !== 'fundlelo01'));

      // Match repayments strictly for this loan
      const matchedRepayments = repayments.filter(r => {
        const rLoanId = r.loanId ? String(r.loanId).trim().toLowerCase() : '';
        const rLeadId = r.leadId ? String(r.leadId) : '';
        const rPhone = clean10(r.phone);
        const lPhone = clean10(l.phone);
        const pDate = parseDateRobust(r.paymentTime, false);

        // 1. If repayment is explicitly tagged for another known loan
        if (rLoanId === 'fundlelo01' && lLoanId !== 'fundlelo01') return false;
        if (rLoanId === 'fundlelo02' && lLoanId !== 'fundlelo02') return false;

        // 2. Exact or substring match by loan_id
        if (lLoanId && rLoanId && (lLoanId === rLoanId || lLoanId.includes(rLoanId) || rLoanId.includes(lLoanId))) {
          return true;
        }

        // 3. If repayment tagged by lead number
        if (rLoanId && (rLoanId === lLeadId.toLowerCase() || (l.lead_number && rLoanId === String(l.lead_number).toLowerCase()) || (l.lead_number && rLoanId.includes(String(l.lead_number).toLowerCase())))) {
          if (isReloan) {
            if (pDate && disbursalDateObj && pDate < disbursalDateObj) return false;
            return true;
          }
          return true;
        }

        // 4. Fallback match by lead_id / phone only if repayment has no specific foreign loan_id
        if (!rLoanId) {
          const matchLeadOrPhone = (lLeadId && rLeadId && lLeadId === rLeadId) || (lPhone && rPhone && lPhone === rPhone);
          if (matchLeadOrPhone) {
            if (isReloan) {
              if (pDate && disbursalDateObj && pDate >= disbursalDateObj) return true;
              return false;
            }
            return true;
          }
        }

        return false;
      });

      const principal = Number(l.loan_amount || 5000);
      let roiDaily = Number(l.cam_roi || l.interest_rate || 1.0);
      if (roiDaily > 10) {
        roiDaily = Number((roiDaily / 365).toFixed(4));
      }
      const tenureDays = Number(l.tenure || 7);

      const payoffCalc = calculateDynamicEarlyPayoff({
        principal,
        roiDaily,
        tenureDays,
        disbursalDateObj,
        repayments: matchedRepayments,
        loanWaiverAmount: l.waiver_amount,
        loanDbStatus: l.loan_db_status || l.status,
      });

      const totalRepayable = payoffCalc.totalContractualRepayable;
      const totalPaidVerified = payoffCalc.totalPaid;
      const effectiveOutstanding = payoffCalc.effectiveOutstanding;
      const isAutoClosed = payoffCalc.isFullySettled;

      const isDbClosed = String(l.status || '').toUpperCase() === 'CLOSED' || isAutoClosed;
      let resolvedStatus = isDbClosed ? 'Closed' : (totalPaidVerified > 0 ? 'Partially Paid' : (l.status || 'PENDING'));



      const realDisbursalUtr = disbursalUtrMap.get(lLeadId) || '';
      const latestRepayment = matchedRepayments.length > 0 ? matchedRepayments[0] : null;

      formattedLoans.push({
        loanId: l.loan_id,
        leadId: l.lead_id,
        customerName: l.customer_name,
        phone: l.phone,
        email: l.email,
        purpose: l.purpose,
        loanAmount: principal,
        interestRate: roiDaily,
        tenure: tenureDays,
        tenureUnit: l.tenure_unit || 'Days',
        disbursedOn: l.disbursed_on,
        dueDate: l.due_date,
        status: resolvedStatus,
        outstanding: effectiveOutstanding,
        totalRepayable: totalRepayable,
        totalPaid: totalPaidVerified,
        waiversCredit: payoffCalc.totalWaivers,
        waiverAmount: payoffCalc.totalWaivers,
        nextDue: l.due_date,
        nextAmount: effectiveOutstanding,
        daysRemaining: tenureDays,
        bankName: l.bank_name,
        bankAccountNo: l.bank_account_no && l.bank_account_no.length > 4 ? `****${l.bank_account_no.slice(-4)}` : l.bank_account_no,
        rawAccountNo: l.bank_account_no,
        bankIfsc: l.bank_ifsc,
        // UTR separation: bankUtr is strictly the disbursal transfer UTR; penny verification UTR is isolated
        bankUtr: realDisbursalUtr,
        pennyVerificationUtr: l.penny_verification_utr || '',
        repaymentCount: matchedRepayments.length,
        latestOrderId: latestRepayment ? latestRepayment.orderId : null,
        latestTxnId: latestRepayment ? latestRepayment.transactionId : null,
        latestPaymentStatus: latestRepayment ? latestRepayment.status : null,
        latestPaymentAmount: latestRepayment ? latestRepayment.amount : null,
        latestPaymentDate: latestRepayment ? latestRepayment.date : null,
        latestPaymentMethod: latestRepayment ? latestRepayment.method : null,
      });
    }

    res.json({
      success: true,
      count: formattedLoans.length,
      loans: formattedLoans,
      repayments,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/repayments/schedule
 * Generate dynamic installment schedules for active loan accounts
 */
async function getSchedule(req, res, next) {
  try {
    const { loanId } = req.query;

    let query = `
      SELECT 
        la.id AS loan_pk,
        COALESCE(la.loan_account_number, l.loan_id, l.lead_number) AS loan_id,
        l.id AS lead_id,
        COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Borrower') AS customer_name,
        COALESCE(l.mobile, u.mobile_number, '') AS phone,
        COALESCE(la.principal_amount, cam.loan_amount, l.approved_amount, 5000) AS principal,
        COALESCE(la.interest_rate, cam.roi_daily_percent, 1.0) AS interest_rate,
        COALESCE(la.tenure_days, cam.tenure_days, 7) AS tenure,
        'Days' AS tenure_unit,
        COALESCE(la.disbursement_date, cam.disbursal_date, '') AS disbursed_on,
        COALESCE(la.maturity_date, cam.repay_date, 'On Maturity') AS due_date,
        COALESCE(la.total_payable, cam.total_amount_payable, 5000) AS total_repayable,
        COALESCE(la.waiver_amount, 0) AS waiver_amount,
        la.status AS loan_db_status,
        COALESCE(la.status, l.status, 'Upcoming') AS status
      FROM leads l
      LEFT JOIN loans la ON (la.lead_id = l.id OR la.user_id = l.user_id)
      LEFT JOIN users u ON (l.user_id = u.id)
      LEFT JOIN cam_details cam ON (
        cam.lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci OR 
        cam.lead_id COLLATE utf8mb4_unicode_ci = CAST(l.id AS CHAR) COLLATE utf8mb4_unicode_ci OR 
        cam.user_id = l.user_id
      )
    `;

    const params = [];
    const conditions = [];

    if (loanId) {
      conditions.push(`(la.loan_account_number COLLATE utf8mb4_unicode_ci = ? OR l.loan_id COLLATE utf8mb4_unicode_ci = ? OR CONCAT('LN-', l.id) COLLATE utf8mb4_unicode_ci = ? OR l.id = ?)`);
      params.push(loanId, loanId, loanId, loanId);
    } else {
      conditions.push(`(la.status = 'DISBURSED' OR l.status = 'DISBURSED' OR la.disbursement_date IS NOT NULL)`);
    }

    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(' AND ')}`;
    }
    query += ` ORDER BY l.id DESC;`;

    const [loans] = await pool.query(query, params);
    const repayments = await fetchAllVerifiedRepayments(loanId);

    const schedule = [];

    for (const loan of loans) {
      const principal = Number(loan.principal) || 5000;
      let roi = Number(loan.cam_roi || loan.interest_rate || 1.0);
      if (roi > 10) {
        roi = Number((roi / 365).toFixed(4));
      }
      const tenure = Number(loan.tenure) || 7;
      let disbursalDateObj = parseDateRobust(loan.disbursed_on, false);

      const lLoanId = loan.loan_id ? String(loan.loan_id).trim().toLowerCase() : '';
      const lLeadId = String(loan.lead_id);
      const lPhone = clean10(loan.phone);

      const matched = repayments.filter(r => {
        const rLoanId = r.loanId ? String(r.loanId).trim().toLowerCase() : '';
        const rLeadId = r.leadId ? String(r.leadId) : '';
        const rPhone = clean10(r.phone);
        return Boolean(
          (lLoanId && rLoanId && (lLoanId === rLoanId || rLoanId.includes(lLoanId) || lLoanId.includes(rLoanId))) ||
          (lLeadId && rLeadId && lLeadId === rLeadId) ||
          (lPhone && rPhone && lPhone === rPhone)
        );
      });

      const payoffCalc = calculateDynamicEarlyPayoff({
        principal,
        roiDaily: roi,
        tenureDays: tenure,
        disbursalDateObj,
        repayments: matched,
        loanWaiverAmount: loan.waiver_amount,
        loanDbStatus: loan.loan_db_status || loan.status,
      });

      const totalRepayable = payoffCalc.totalContractualRepayable;
      const totalInterest = payoffCalc.contractualInterest;
      const outstanding = payoffCalc.effectiveOutstanding;
      const isPaid = payoffCalc.isFullySettled;

      schedule.push({
        no: 1,
        loanId: loan.loan_id,
        customerName: loan.customer_name,
        tenure: `${tenure} Days @ ${roi}%/day`,
        dueDate: loan.due_date || 'On Maturity',
        emi: totalRepayable,
        principal: principal,
        interest: totalInterest,
        waiver: payoffCalc.totalWaivers,
        balance: outstanding,
        status: isPaid ? 'Paid' : (loan.status || 'Upcoming'),
      });
    }

    res.json({
      success: true,
      count: schedule.length,
      schedule,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/repayments/create-link
 * Generate a dynamic repayment link
 */
async function createPaymentLink(req, res, next) {
  try {
    const { loanId, amount, customerPhone, customerEmail, note } = req.body;

    let targetLead = null;
    if (loanId) {
      const [rows] = await pool.query(`
        SELECT l.*, u.mobile_number, u.email AS user_email, u.first_name, u.last_name, la.id AS loan_pk, la.loan_account_number
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN loans la ON (la.lead_id = l.id OR la.user_id = l.user_id)
        WHERE l.loan_id COLLATE utf8mb4_unicode_ci = ? 
           OR CONCAT('LN-', l.id) COLLATE utf8mb4_unicode_ci = ? 
           OR la.loan_account_number COLLATE utf8mb4_unicode_ci = ?
           OR l.id = ?
        LIMIT 1;
      `, [loanId, loanId, loanId, loanId]);
      if (rows.length > 0) targetLead = rows[0];
    }

    if (!targetLead) {
      const [rows] = await pool.query(`
        SELECT l.*, u.mobile_number, u.email AS user_email, u.first_name, u.last_name, la.id AS loan_pk, la.loan_account_number
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN loans la ON (la.lead_id = l.id OR la.user_id = l.user_id)
        ORDER BY l.id DESC LIMIT 1;
      `);
      if (rows.length > 0) targetLead = rows[0];
    }

    if (!targetLead) {
      return res.status(404).json({ success: false, message: 'Loan account not found' });
    }

    const payAmount = Number(amount) || Number(targetLead.approved_amount) || Number(targetLead.requested_amount) || 5000;
    if (payAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Payment amount must be greater than 0' });
    }

    const customerName = targetLead.name || `${targetLead.first_name || ''} ${targetLead.last_name || ''}`.trim() || 'Borrower';
    const phone = targetLead.mobile || targetLead.mobile_number || customerPhone || '';
    const resolvedLoanId = targetLead.loan_account_number || targetLead.loan_id || `LN-${targetLead.id}`;

    const randSuffix = Math.floor(100000 + Math.random() * 900000);
    const orderId = `FS_PAY_${targetLead.user_id || targetLead.id}_${randSuffix}`;
    const frontendBase = (process.env.FRONTEND_URL || (process.env.FRONTEND_URL || 'http://localhost:3000')).replace(/\/+$/, '');
    const paymentLink = `${frontendBase}/repay?order_id=${orderId}&loan_id=${resolvedLoanId}&amount=${payAmount}`;

    // Record pending payment in payments table
    await pool.query(`
      INSERT INTO payments (
        loan_id, lead_id, amount, payment_method, transaction_reference, payment_date, status, remarks, created_at
      ) VALUES (?, ?, ?, 'OTHER', ?, NOW(), 'PENDING', ?, NOW());
    `, [
      targetLead.loan_pk || null,
      targetLead.id,
      payAmount,
      orderId,
      note || `Payment link generated for Loan ${resolvedLoanId} (${customerName})`
    ]);

    res.json({
      success: true,
      message: `Payment link of ₹${payAmount.toLocaleString('en-IN')} created successfully for ${customerName}.`,
      orderId,
      paymentLink,
      amount: payAmount,
      loanId: resolvedLoanId,
      customerName,
      customerPhone: phone,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/repayments/make-payment
 * Record custom or full repayment amount (offline/manual recovery or gateway confirmation)
 */
async function makePayment(req, res, next) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const { loanId, amount = 1000, method = 'UPI', referenceId, remarks } = req.body;
    const payAmount = Number(amount);
    if (payAmount <= 0) {
      await connection.rollback();
      return res.status(400).json({ success: false, message: 'Payment amount must be greater than 0' });
    }

    const ref = referenceId || `TXN${Date.now()}`;
    const officerId = req.user?.id || 1;

    // 1. Resolve lead and loan record
    let targetLead = null;
    if (loanId) {
      const [rows] = await connection.query(`
        SELECT l.*, u.mobile_number, u.first_name, u.last_name, la.id AS loan_pk, la.loan_account_number, la.total_payable
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN loans la ON (la.lead_id = l.id OR la.user_id = l.user_id)
        WHERE l.loan_id COLLATE utf8mb4_unicode_ci = ? 
           OR CONCAT('LN-', l.id) COLLATE utf8mb4_unicode_ci = ? 
           OR la.loan_account_number COLLATE utf8mb4_unicode_ci = ?
           OR l.id = ?
        LIMIT 1;
      `, [loanId, loanId, loanId, loanId]);
      if (rows.length > 0) targetLead = rows[0];
    }

    if (!targetLead) {
      const [rows] = await connection.query(`
        SELECT l.*, u.mobile_number, u.first_name, u.last_name, la.id AS loan_pk, la.loan_account_number, la.total_payable
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN loans la ON (la.lead_id = l.id OR la.user_id = l.user_id)
        ORDER BY l.id DESC LIMIT 1;
      `);
      if (rows.length > 0) targetLead = rows[0];
    }

    if (!targetLead) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: 'Target loan lead not found' });
    }

    const actualLoanId = targetLead.loan_account_number || targetLead.loan_id || `LN-${targetLead.id}`;
    const customerName = targetLead.name || `${targetLead.first_name || ''} ${targetLead.last_name || ''}`.trim() || 'Customer';

    // Map method to enum: 'UPI','BANK_TRANSFER','CASH','CARD','NACH','OTHER'
    let normMethod = 'UPI';
    const mUpper = String(method).toUpperCase();
    if (mUpper.includes('BANK') || mUpper.includes('NEFT') || mUpper.includes('RTGS') || mUpper.includes('IMPS')) {
      normMethod = 'BANK_TRANSFER';
    } else if (mUpper.includes('CASH')) {
      normMethod = 'CASH';
    } else if (mUpper.includes('CARD')) {
      normMethod = 'CARD';
    } else if (mUpper.includes('NACH') || mUpper.includes('ENACH')) {
      normMethod = 'NACH';
    } else if (mUpper.includes('UPI')) {
      normMethod = 'UPI';
    } else {
      normMethod = 'OTHER';
    }

    // 2. Insert into payments table
    await connection.query(`
      INSERT INTO payments (
        loan_id, lead_id, amount, payment_method, transaction_reference, payment_date, status, remarks, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, NOW(), 'SUCCESS', ?, ?, NOW());
    `, [
      targetLead.loan_pk || null,
      targetLead.id,
      payAmount,
      normMethod,
      ref,
      remarks || `Manual recovery via ${normMethod} recorded by Officer #${officerId}`,
      officerId
    ]);

    // 3. Compute total verified payments so far
    const [paidRows] = await connection.query(`
      SELECT COALESCE(SUM(amount), 0) AS total_paid
      FROM payments
      WHERE (lead_id = ? OR (loan_id IS NOT NULL AND loan_id = ?)) AND status = 'SUCCESS';
    `, [targetLead.id, targetLead.loan_pk || 0]);

    const newTotalPaid = Number(paidRows[0]?.total_paid || payAmount);
    const totalPayable = Number(targetLead.total_payable || targetLead.approved_amount || 5000);
    const newOutstanding = Math.max(0, Number((totalPayable - newTotalPaid).toFixed(2)));
    const isSettled = newOutstanding === 0;

    // 4. Update loans table if loan row exists
    if (targetLead.loan_pk) {
      await connection.query(`
        UPDATE loans 
        SET status = ?, updated_at = NOW()
        WHERE id = ?;
      `, [isSettled ? 'CLOSED' : 'ACTIVE', targetLead.loan_pk]);
    }

    // 5. Update leads status if settled
    if (isSettled) {
      await connection.query(`
        UPDATE leads 
        SET status = 'CLOSED', current_stage = 'CLOSED', updated_at = NOW()
        WHERE id = ?;
      `, [targetLead.id]);
    }

    // 6. Audit in panel_logs
    await connection.query(`
      INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, details, created_at)
      VALUES (?, ?, 'ADMIN', ?, 'LOAN_REPAYMENT_RECORDED', ?, ?, NOW());
    `, [
      targetLead.id,
      officerId,
      `Officer #${officerId}`,
      `Repayment of ₹${payAmount} recorded via ${normMethod}. Reference: ${ref}`,
      JSON.stringify({
        amount: payAmount,
        method: normMethod,
        reference: ref,
        totalPaid: newTotalPaid,
        outstanding: newOutstanding,
        status: isSettled ? 'Closed' : 'Partially Paid'
      })
    ]);

    await connection.commit();

    res.json({
      success: true,
      message: `Custom repayment of ₹${payAmount.toLocaleString('en-IN')} recorded successfully for Loan ID ${actualLoanId} (${customerName}). Remaining Balance: ₹${newOutstanding.toLocaleString('en-IN')}`,
      loanId: actualLoanId,
      customerName,
      referenceId: ref,
      amount: payAmount,
      totalPaid: newTotalPaid,
      outstanding: newOutstanding,
      status: isSettled ? 'Closed' : 'Partially Paid',
    });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
}

/**
 * POST /api/payments/webhook OR /api/repayments/webhook
 * Handles Cashfree Payment Link Webhooks
 */
async function handleCashfreeWebhook(req, res, next) {
  const connection = await pool.getConnection();
  try {
    const payload = req.body || {};
    const data = payload.data || payload;

    const linkId = data.link_id || data.cf_link_id;
    const linkStatus = (data.link_status || '').toUpperCase();
    const orderInfo = data.order || {};
    const txnStatus = (orderInfo.transaction_status || data.payment?.payment_status || 'SUCCESS').toUpperCase();

    const paidAmount = Number(orderInfo.order_amount || data.link_amount_paid || data.payment?.payment_amount || data.order_amount || 0);
    const txnId = String(orderInfo.transaction_id || data.payment?.cf_payment_id || orderInfo.order_id || `CF_${Date.now()}`);
    const customerPhone = clean10(data.customer_details?.customer_phone || '');
    const notes = data.link_notes || {};

    if (txnStatus !== 'SUCCESS' && linkStatus !== 'PAID' && linkStatus !== 'PARTIALLY_PAID') {
      return res.status(200).json({
        success: true,
        message: `Webhook received but transaction status is ${txnStatus} (${linkStatus}). No balance updated.`
      });
    }

    if (paidAmount <= 0) {
      return res.status(200).json({
        success: true,
        message: 'Payment amount is 0. No update performed.'
      });
    }

    await connection.beginTransaction();

    // Prevent duplicate recording (Idempotency)
    const [alreadyRecorded] = await connection.query(`
      SELECT id FROM payments WHERE transaction_reference = ? LIMIT 1;
    `, [txnId]);

    if (alreadyRecorded.length > 0) {
      await connection.rollback();
      return res.status(200).json({
        success: true,
        message: `Transaction ${txnId} has already been recorded.`
      });
    }

    // Resolve matching lead
    let targetLead = null;
    if (notes.loan_id || notes.lead_id) {
      const matchVal = notes.loan_id || notes.lead_id;
      const [rows] = await connection.query(`
        SELECT l.*, la.id AS loan_pk, la.total_payable
        FROM leads l
        LEFT JOIN loans la ON (la.lead_id = l.id OR la.user_id = l.user_id)
        WHERE l.loan_id COLLATE utf8mb4_unicode_ci = ? OR CONCAT('LN-', l.id) COLLATE utf8mb4_unicode_ci = ? OR l.id = ?
        LIMIT 1;
      `, [matchVal, matchVal, matchVal]);
      if (rows.length > 0) targetLead = rows[0];
    }

    if (!targetLead && customerPhone) {
      const [rows] = await connection.query(`
        SELECT l.*, la.id AS loan_pk, la.total_payable
        FROM leads l
        LEFT JOIN users u ON l.user_id = u.id
        LEFT JOIN loans la ON (la.lead_id = l.id OR la.user_id = l.user_id)
        WHERE l.mobile LIKE ? OR u.mobile_number LIKE ?
        ORDER BY l.id DESC LIMIT 1;
      `, [`%${customerPhone}%`, `%${customerPhone}%`]);
      if (rows.length > 0) targetLead = rows[0];
    }

    const leadId = targetLead ? targetLead.id : null;
    const loanPk = targetLead ? targetLead.loan_pk : null;

    // Insert into payments
    await connection.query(`
      INSERT INTO payments (
        loan_id, lead_id, amount, payment_method, transaction_reference, payment_date, status, remarks, created_at
      ) VALUES (?, ?, ?, 'UPI', ?, NOW(), 'SUCCESS', ?, NOW());
    `, [
      loanPk,
      leadId,
      paidAmount,
      txnId,
      `Cashfree Webhook payment of ₹${paidAmount} received for transaction ${txnId}`
    ]);

    if (leadId) {
      const [paidRows] = await connection.query(`
        SELECT COALESCE(SUM(amount), 0) AS total_paid
        FROM payments
        WHERE lead_id = ? AND status = 'SUCCESS';
      `, [leadId]);

      const newTotalPaid = Number(paidRows[0]?.total_paid || paidAmount);
      const totalPayable = Number(targetLead.total_payable || targetLead.approved_amount || 5000);
      const isSettled = newTotalPaid >= totalPayable;

      if (loanPk && isSettled) {
        await connection.query(`UPDATE loans SET status = 'CLOSED', updated_at = NOW() WHERE id = ?;`, [loanPk]);
      }
      if (isSettled) {
        await connection.query(`UPDATE leads SET status = 'CLOSED', current_stage = 'CLOSED', updated_at = NOW() WHERE id = ?;`, [leadId]);
      }

      await connection.query(`
        INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, details, created_at)
        VALUES (?, 1, 'ADMIN', 'Cashfree Gateway', 'CASHFREE_PAYMENT_WEBHOOK', ?, ?, NOW());
      `, [
        leadId,
        `Payment of ₹${paidAmount} received via Cashfree Webhook. Ref: ${txnId}`,
        JSON.stringify({ amount: paidAmount, txnId, newTotalPaid, isSettled })
      ]);
    }

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: `Cashfree payment webhook processed successfully for transaction ${txnId}`,
      amount: paidAmount,
      transactionId: txnId,
    });
  } catch (error) {
    await connection.rollback();
    console.error('[Cashfree Webhook Error]:', error);
    next(error);
  } finally {
    connection.release();
  }
}

module.exports = {
  getRepayments,
  getSchedule,
  makePayment,
  createPaymentLink,
  handleCashfreeWebhook,
};
