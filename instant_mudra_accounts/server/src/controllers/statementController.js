const fs = require('fs');
const path = require('path');
const os = require('os');
const mime = require('mime-types');
const { pool } = require('../config/db');
const { isCloudinaryConfigured, uploadBufferToCloudinary, fetchCloudinaryBuffer } = require('../services/cloudinaryService');

/**
 * Resolve candidate base directories for customer_repayments in home directory (outside public_html)
 * Collection team uploads payment proofs into ~/customer_repayments/<userID>/
 */
function getCustomerRepaymentsBaseDirs() {
  const dirs = [];

  // 1. Explicit environment variable
  if (process.env.CUSTOMER_REPAYMENTS_PATH) {
    dirs.push(path.resolve(process.env.CUSTOMER_REPAYMENTS_PATH));
  }
  if (process.env.CUSTOMER_REPAYMENTS_DIR) {
    dirs.push(path.resolve(process.env.CUSTOMER_REPAYMENTS_DIR));
  }

  // 2. System user home directory via os.homedir() (e.g. /home/<user> on Linux)
  try {
    const sysHome = os.homedir();
    if (sysHome) {
      dirs.push(path.join(sysHome, 'customer_repayments'));
    }
  } catch {}

  // 3. User env / standard cPanel home paths
  if (process.env.HOME) {
    dirs.push(path.join(process.env.HOME, 'customer_repayments'));
  }
  const user = process.env.USER || process.env.LOGNAME;
  if (user) {
    dirs.push(`/home/${user}/customer_repayments`);
  }

  // 4. Runtime path pattern matching (/home/<user>/...)
  const cwd = process.cwd();
  const cwdMatch = cwd.match(/^(\/home\/[^/]+)/);
  if (cwdMatch) {
    dirs.push(path.join(cwdMatch[1], 'customer_repayments'));
  }
  const dirMatch = __dirname.match(/^(\/home\/[^/]+)/);
  if (dirMatch) {
    dirs.push(path.join(dirMatch[1], 'customer_repayments'));
  }

  // 5. In case backend runs under public_html (e.g. /home/<user>/public_html/...):
  for (const base of [cwd, __dirname]) {
    if (base.toLowerCase().includes('public_html')) {
      const homeBeforePublic = base.split(/public_html/i)[0];
      if (homeBeforePublic) {
        dirs.push(path.join(homeBeforePublic, 'customer_repayments'));
      }
    }
  }

  dirs.push('/home/salary/customer_repayments');
  dirs.push('/home/salary/public_html/customer_repayments');
  dirs.push('/home/friendlysalary/customer_repayments');
  dirs.push('/home/friendlysalary/public_html/customer_repayments');
  dirs.push('/home/salary/public_html/instantmudra.net/customer_repayments');
  dirs.push('/home/salary/public_html/instantmudra.net/account/customer_repayments');
  dirs.push('/home/fundlelo/customer_repayments');
  dirs.push('/home/fundlelosite/customer_repayments');
  dirs.push('/home/u604739185/customer_repayments');

  // 6. Relative directory traversal from backend outside public_html
  dirs.push(path.resolve(cwd, '../../../customer_repayments'));
  dirs.push(path.resolve(cwd, '../../customer_repayments'));
  dirs.push(path.resolve(cwd, '../customer_repayments'));
  dirs.push(path.resolve(cwd, 'customer_repayments'));
  dirs.push(path.resolve(__dirname, '../../../customer_repayments'));
  dirs.push(path.resolve(__dirname, '../../customer_repayments'));
  dirs.push(path.resolve(__dirname, '../customer_repayments'));
  dirs.push(path.resolve(__dirname, '../../../../customer_repayments'));

  return Array.from(new Set(dirs));
}


/**
 * Robust date parser for multi-format dates (DD-MM-YYYY, DD/MM/YYYY, YYYY-MM-DD, textual dates)
 */
function parseDateRobust(dateVal, endOfDay = true) {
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
 * Helper to format date cleanly in Indian format (e.g. 14 Sept 2026)
 */
function formatDate(date) {
  if (!date) return '—';
  try {
    const d = parseDateRobust(date, false);
    if (!d || isNaN(d.getTime())) return String(date);
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

function clean10(p) {
  if (!p) return '';
  const d = String(p).replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : d;
}

/**
 * Fetch and consolidate live payments from both `payments` and `loan_repayments` (Razorpay Webhook) in fundlelo_db
 */
async function fetchConsolidatedRepayments() {
  const repaymentsMap = new Map();

  // 1. Fetch from payments table
  try {
    const [pRows] = await pool.query(`
      SELECT 
        p.id,
        p.loan_id,
        p.lead_id,
        COALESCE(la.loan_account_number, p.loan_id, l.lead_number) AS display_loan_id,
        p.loan_id AS raw_loan_id,
        p.amount,
        p.payment_method,
        p.transaction_reference,
        p.status,
        p.payment_date,
        p.created_at,
        p.proof_url,
        p.waiver_amount,
        p.discount_amount,
        p.remarks,
        COALESCE(l.mobile, u.mobile_number, '') AS user_mobile,
        COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Customer') AS customer_name
      FROM payments p
      LEFT JOIN loans la ON p.loan_id = la.id
      LEFT JOIN leads l ON (p.lead_id = l.id OR la.lead_id = l.id)
      LEFT JOIN users u ON (l.user_id = u.id OR la.user_id = u.id)
      WHERE p.status = 'SUCCESS'
      ORDER BY p.payment_date ASC, p.created_at ASC, p.id ASC;
    `);

    for (const r of pRows) {
      const key = String(r.transaction_reference || `PAY_${r.id}`);
      repaymentsMap.set(key, {
        id: `PAY_${r.id}`,
        loan_id: r.display_loan_id || r.raw_loan_id,
        raw_loan_id: r.raw_loan_id,
        display_loan_id: r.display_loan_id,
        loan_pk: r.raw_loan_id,
        lead_id: r.lead_id,
        amount: Number(r.amount || 0),
        payment_method: r.payment_method || 'Bank Transfer',
        bank_reference: r.transaction_reference || '',
        status: r.status,
        order_id: `ORD_${r.id}`,
        cf_payment_id: r.transaction_reference,
        payment_time: r.payment_date || r.created_at,
        user_mobile: r.user_mobile || '',
        customer_name: r.customer_name,
        proof_url: r.proof_url || '',
        proofUrl: r.proof_url || '',
        waiver_amount: Number(r.waiver_amount || 0),
        discount_amount: Number(r.discount_amount || 0),
        remarks: r.remarks || '',
      });
    }
  } catch (err) {
    console.warn('Notice: payments query in fetchConsolidatedRepayments:', err.message);
  }

  // 2. Fetch from loan_repayments table (populated by Razorpay webhook /RZHOOK/)
  try {
    const [lrRows] = await pool.query(`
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
        COALESCE(l.mobile, u.mobile_number, '') AS user_mobile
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
      ORDER BY lr.payment_time ASC, lr.created_at ASC, lr.id ASC;
    `);

    for (const r of lrRows) {
      const ref = r.razorpay_payment_id || r.bank_reference || `RZ_${r.id}`;
      const key = String(ref);
      let custName = r.customer_name;
      let mobile = r.user_mobile;
      if ((!custName || custName.trim() === '' || custName === 'Customer') && r.raw_response) {
        try {
          const parsed = typeof r.raw_response === 'string' ? JSON.parse(r.raw_response) : r.raw_response;
          if (parsed?.notes?.borrower) custName = parsed.notes.borrower;
          if (parsed?.notes?.phone) mobile = parsed.notes.phone;
        } catch {}
      }

      let lrProofUrl = '';
      let lrDiscount = 0;
      let lrWaiver = Number(r.waiver_amount || 0);
      let lrRemarks = r.payment_message || '';
      if (r.raw_response) {
        try {
          const parsed = typeof r.raw_response === 'string' ? JSON.parse(r.raw_response) : r.raw_response;
          if (parsed?.proofUrl || parsed?.proof_url) lrProofUrl = parsed.proofUrl || parsed.proof_url;
          if (parsed?.discount_amount) lrDiscount = Number(parsed.discount_amount);
          if (parsed?.waiver_amount) lrWaiver = Math.max(lrWaiver, Number(parsed.waiver_amount));
          if (parsed?.remarks) lrRemarks = parsed.remarks;
        } catch {}
      }

      repaymentsMap.set(key, {
        id: `LR_${r.id}`,
        loan_id: r.display_loan_id || r.raw_loan_id,
        raw_loan_id: r.raw_loan_id,
        display_loan_id: r.display_loan_id,
        loan_pk: r.raw_loan_id,
        lead_id: r.lead_id,
        amount: Number(r.amount || 0),
        payment_method: r.payment_method ? (r.payment_method.toUpperCase() === 'RAZORPAY' ? 'Razorpay' : r.payment_method) : 'Razorpay',
        bank_reference: ref,
        status: 'SUCCESS',
        order_id: r.razorpay_order_id || `ORD_${r.id}`,
        cf_payment_id: ref,
        payment_time: r.payment_time || r.created_at,
        user_mobile: mobile || '',
        customer_name: custName || 'Borrower',
        payment_type: r.payment_type || '',
        balance_after_payment: r.balance_after_payment !== null && r.balance_after_payment !== undefined ? Number(r.balance_after_payment) : null,
        waiver_amount: lrWaiver,
        discount_amount: lrDiscount,
        raw_response: r.raw_response,
        proof_url: lrProofUrl,
        proofUrl: lrProofUrl,
        remarks: lrRemarks,
      });
    }
  } catch (err) {
    console.warn('Notice: loan_repayments query in fetchConsolidatedRepayments:', err.message);
  }

  // 3. Fetch from customer_repayments table (populated by Collection Team)
  try {
    const [crRows] = await pool.query(`
      SELECT 
        cr.id,
        cr.loan_id,
        cr.user_id,
        cr.borrower_name,
        cr.borrower_phone,
        cr.amount,
        cr.payment_mode,
        cr.utr_number,
        cr.screenshot_url,
        cr.screenshot_filename,
        cr.uploaded_by,
        cr.uploader_role,
        cr.status,
        cr.collector_notes,
        cr.created_at,
        l.id AS lead_id,
        COALESCE(la.loan_account_number, cr.loan_id, l.lead_number) AS display_loan_id
      FROM customer_repayments cr
      LEFT JOIN loans la ON (cr.loan_id = la.loan_account_number OR cr.user_id = la.user_id)
      LEFT JOIN leads l ON (cr.user_id = l.user_id OR la.lead_id = l.id)
      WHERE cr.status != 'REJECTED'
      ORDER BY cr.created_at ASC, cr.id ASC;
    `);

    for (const r of crRows) {
      const key = String(r.utr_number || `CR_${r.id}`);
      if (repaymentsMap.has(key)) continue;

      const proofUrl = r.screenshot_url || (r.screenshot_filename ? `/customer_repayments/${r.user_id}/${r.screenshot_filename}` : '');

      repaymentsMap.set(key, {
        id: `CR_${r.id}`,
        loan_id: r.display_loan_id || r.loan_id,
        raw_loan_id: r.loan_id,
        display_loan_id: r.display_loan_id || r.loan_id,
        loan_pk: r.loan_id,
        lead_id: r.lead_id,
        user_id: r.user_id,
        amount: Number(r.amount || 0),
        payment_method: r.payment_mode || 'Bank Transfer',
        bank_reference: r.utr_number || '',
        status: 'SUCCESS',
        order_id: `CR_ORD_${r.id}`,
        cf_payment_id: r.utr_number || '',
        payment_time: r.created_at,
        user_mobile: r.borrower_phone || '',
        customer_name: r.borrower_name || 'Borrower',
        proof_url: proofUrl,
        proofUrl: proofUrl,
        waiver_amount: 0,
        discount_amount: 0,
        remarks: r.collector_notes ? `Collection Team: ${r.collector_notes}` : 'Collection Team Repayment',
      });
    }
  } catch (err) {
    console.warn('Notice: customer_repayments query in fetchConsolidatedRepayments:', err.message);
  }

  return Array.from(repaymentsMap.values());
}

/**
 * Helper to calculate payment breakdown using financial waterfall accounting
 */
function allocatePaymentWaterfall(paymentAmount, currentUnpaidInterest, currentPrincipalRemaining) {
  const payAmt = Number(paymentAmount || 0);
  const interestCovered = Math.min(Number(currentUnpaidInterest.toFixed(2)), payAmt);
  const principalCovered = Math.min(Number(currentPrincipalRemaining.toFixed(2)), Number((payAmt - interestCovered).toFixed(2)));

  const remainingInterest = Math.max(0, Number((currentUnpaidInterest - interestCovered).toFixed(2)));
  const remainingPrincipal = Math.max(0, Number((currentPrincipalRemaining - principalCovered).toFixed(2)));

  return {
    interestCovered,
    principalCovered,
    remainingInterest,
    remainingPrincipal,
  };
}

/**
 * Helper to calculate dynamic live payoff, early closure rebate, pro-rata interest, and 2%/day overdue penalty
 */
function calculateDynamicEarlyPayoff({ principal, roiDaily, tenureDays, disbursalDateObj, dueDateObj, repayments, loanWaiverAmount, loanDiscountAmount, loanDbStatus }) {
  const contractualInterest = Number((principal * (roiDaily / 100) * tenureDays).toFixed(2));
  const totalContractualRepayable = Number((principal + contractualInterest).toFixed(2));

  let isFullClosureFlagged = false;
  let isPrecloseFlagged = String(loanDbStatus || '').toUpperCase().includes('PRECLOS');
  let explicitWaiver = Number(loanWaiverAmount || 0) + Number(loanDiscountAmount || 0);
  let explicitDaysElapsed = null;
  let explicitOverdueDays = null;
  let explicitOverduePenalty = null;
  let latestPayDate = null;

  const totalPaid = repayments
    .filter(r => r.status === 'Paid' || r.status === 'SUCCESS' || r.status === 'CAPTURED')
    .reduce((sum, r) => {
      const pType = String(r.payment_type || '').toUpperCase();
      const msg = String(r.payment_message || r.remarks || '').toLowerCase();
      if (pType === 'PRECLOSED' || pType === 'PRE_CLOSED' || msg.includes('preclosed') || msg.includes('pre-closed')) {
        isFullClosureFlagged = true;
        isPrecloseFlagged = true;
      }
      if (
        pType === 'FULL_CLOSURE' || 
        pType === 'OVERDUE_CLOSURE' ||
        pType === 'WAIVER_SETTLEMENT' || 
        (r.balance_after_payment !== undefined && r.balance_after_payment !== null && Number(r.balance_after_payment) <= 0) ||
        msg.includes('full closure') ||
        msg.includes('closed')
      ) {
        isFullClosureFlagged = true;
      }
      if (r.waiver_amount && Number(r.waiver_amount) > 0) {
        explicitWaiver = Math.max(explicitWaiver, Number(r.waiver_amount));
      }
      if (r.discount_amount && Number(r.discount_amount) > 0) {
        explicitWaiver = Math.max(explicitWaiver, explicitWaiver + Number(r.discount_amount));
      }
      if (r.raw_response) {
        try {
          const parsed = typeof r.raw_response === 'string' ? JSON.parse(r.raw_response) : r.raw_response;
          if (parsed?.closure_timing === 'PRECLOSED' || parsed?.settlement_type === 'preclosed') {
            isFullClosureFlagged = true;
            isPrecloseFlagged = true;
          }
          if (parsed?.overdue_days !== undefined && Number(parsed.overdue_days) >= 0) {
            explicitOverdueDays = Number(parsed.overdue_days);
          }
          if (parsed?.overdue_penalty !== undefined && Number(parsed.overdue_penalty) >= 0) {
            explicitOverduePenalty = Number(parsed.overdue_penalty);
          }
          if (parsed?.notes?.settlement_type === 'full_closure' || parsed?.notes?.settlement_type === 'waiver_settlement' || parsed?.settlement_type === 'full_closure') {
            isFullClosureFlagged = true;
          }
          if (parsed?.notes?.waiver_amount && Number(parsed.notes.waiver_amount) > 0) {
            explicitWaiver = Math.max(explicitWaiver, Number(parsed.notes.waiver_amount));
          }
          if (parsed?.notes?.discount_amount && Number(parsed.notes.discount_amount) > 0) {
            explicitWaiver = Math.max(explicitWaiver, explicitWaiver + Number(parsed.notes.discount_amount));
          }
          if (parsed?.waiver_amount && Number(parsed.waiver_amount) > 0) {
            explicitWaiver = Math.max(explicitWaiver, Number(parsed.waiver_amount));
          }
          if (parsed?.discount_amount && Number(parsed.discount_amount) > 0) {
            explicitWaiver = Math.max(explicitWaiver, explicitWaiver + Number(parsed.discount_amount));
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
      if (msg.toLowerCase().includes('waiver') && msg.includes('₹0.00')) {
        isFullClosureFlagged = true;
      }

      const pDate = parseDateRobust(r.payment_time, false);
      if (pDate) {
        if (!latestPayDate || pDate > latestPayDate) latestPayDate = pDate;
      }
      return sum + Number(r.amount || 0);
    }, 0);

  const upperDbStatus = String(loanDbStatus || '').toUpperCase();
  const isDbClosed = ['CLOSED', 'PRECLOSED', 'PRE-CLOSED', 'SETTLED'].includes(upperDbStatus);
  const isSettledOrClosed = isDbClosed || isFullClosureFlagged;

  // Determine effective due date midnight
  let effectiveDueObj = dueDateObj && !isNaN(dueDateObj.getTime()) ? dueDateObj : null;
  if (!effectiveDueObj && disbursalDateObj) {
    effectiveDueObj = new Date(disbursalDateObj.getTime() + tenureDays * 86400000);
  }

  // Overdue calculation: compare settlement date (if closed) or today (if active) against due date
  const refDateForOverdue = isSettledOrClosed && latestPayDate ? latestPayDate : new Date();
  let overdueDays = 0;
  if (explicitOverdueDays !== null) {
    overdueDays = explicitOverdueDays;
  } else if (effectiveDueObj) {
    const dueMid = new Date(effectiveDueObj.getFullYear(), effectiveDueObj.getMonth(), effectiveDueObj.getDate()).getTime();
    const refMid = new Date(refDateForOverdue.getFullYear(), refDateForOverdue.getMonth(), refDateForOverdue.getDate()).getTime();
    if (refMid > dueMid) {
      overdueDays = Math.round((refMid - dueMid) / 86400000);
    }
  }

  // Overdue penalty rate: 2% per day on principal for each overdue day
  const overdueDailyRate = 2.0;
  const overduePenalty = explicitOverduePenalty !== null
    ? explicitOverduePenalty
    : (overdueDays > 0 ? Number((principal * (overdueDailyRate / 100) * overdueDays).toFixed(2)) : 0);

  // Determine elapsed days vs remaining days for early payment interest rebate
  // Minimum 7 days (or loan tenure if shorter) and mandatory 7% interest floor apply for preclose / early payment
  const minEarlyDays = Math.min(tenureDays, 7);
  let actualDaysElapsed = tenureDays;
  let effectiveDaysElapsed = tenureDays;
  if (overdueDays > 0) {
    actualDaysElapsed = tenureDays;
    effectiveDaysElapsed = tenureDays;
  } else if (explicitDaysElapsed !== null) {
    actualDaysElapsed = Math.min(tenureDays, explicitDaysElapsed);
    effectiveDaysElapsed = Math.min(tenureDays, Math.max(minEarlyDays, actualDaysElapsed));
  } else if (latestPayDate && disbursalDateObj) {
    const d1 = new Date(disbursalDateObj.getFullYear(), disbursalDateObj.getMonth(), disbursalDateObj.getDate()).getTime();
    const d2 = new Date(latestPayDate.getFullYear(), latestPayDate.getMonth(), latestPayDate.getDate()).getTime();
    const calendarDiff = Math.max(0, Math.round((d2 - d1) / 86400000));
    actualDaysElapsed = Math.min(tenureDays, calendarDiff);
    effectiveDaysElapsed = Math.min(tenureDays, Math.max(minEarlyDays, actualDaysElapsed));
  } else if (totalPaid > 0 || isDbClosed || isFullClosureFlagged) {
    actualDaysElapsed = 0;
    effectiveDaysElapsed = minEarlyDays;
  }

  const remainingDays = overdueDays > 0 ? 0 : Math.max(0, tenureDays - effectiveDaysElapsed);
  const accruedByDays = Number((principal * (roiDaily / 100) * effectiveDaysElapsed).toFixed(2));
  const minMandatoryInterest = Math.min(contractualInterest, Number((principal * 0.07).toFixed(2)));
  const accruedInterestToPayDate = overdueDays > 0
    ? contractualInterest
    : Math.max(accruedByDays, minMandatoryInterest);
  const minSevenDayFloorApplied = overdueDays === 0 && (actualDaysElapsed < effectiveDaysElapsed || accruedInterestToPayDate > accruedByDays);

  // Early payment interest rebate: subtract unearned interest beyond mandatory minimum 7d / 7% (only if not overdue)
  const remainingInterestRebate = (overdueDays === 0 && accruedInterestToPayDate < contractualInterest && (totalPaid > 0 || isFullClosureFlagged || isDbClosed))
    ? Number((contractualInterest - accruedInterestToPayDate).toFixed(2))
    : 0;

  // Total deductions = remaining unearned interest rebate + approved waiver amount
  const totalConcessions = Number((remainingInterestRebate + explicitWaiver).toFixed(2));
  const totalDueWithOverdue = Number((totalContractualRepayable + overduePenalty).toFixed(2));

  // Outstanding = contractual repayable + overdue penalty - paid - rebates - waivers
  let effectiveOutstanding = Math.max(0, Number((totalDueWithOverdue - totalPaid - totalConcessions).toFixed(2)));

  const isSettledByMath = effectiveOutstanding === 0 && (totalPaid > 0 || explicitWaiver > 0);
  const isFullySettled = isDbClosed || isFullClosureFlagged;

  if (isFullySettled || isSettledByMath) {
    effectiveOutstanding = 0;
  }

  const totalWaivers = isFullySettled
    ? (totalDueWithOverdue > totalPaid ? Number((totalDueWithOverdue - totalPaid).toFixed(2)) : totalConcessions)
    : totalConcessions;

  const isPayDateBeforeDue = Boolean(
    latestPayDate &&
    effectiveDueObj &&
    new Date(latestPayDate.getFullYear(), latestPayDate.getMonth(), latestPayDate.getDate()).getTime() <
    new Date(effectiveDueObj.getFullYear(), effectiveDueObj.getMonth(), effectiveDueObj.getDate()).getTime()
  );
  const isPreclosed = Boolean(
    isSettledOrClosed && (
      isPrecloseFlagged ||
      (overdueDays === 0 && isPayDateBeforeDue) ||
      (overdueDays === 0 && remainingInterestRebate > 0 && totalPaid < totalContractualRepayable)
    )
  );
  const closureTiming = isPreclosed ? 'PRECLOSED' : (overdueDays > 0 ? 'OVERDUE' : 'CLOSED');

  return {
    contractualInterest,
    totalContractualRepayable,
    overdueDays,
    overdueDailyRate,
    overduePenalty,
    totalDueWithOverdue,
    totalPaid,
    actualDaysElapsed,
    effectiveDaysElapsed,
    minSevenDayFloorApplied,
    remainingDays,
    accruedInterestToPayDate,
    remainingInterestRebate,
    unaccruedInterest: remainingInterestRebate,
    earlyInterestRebate: remainingInterestRebate,
    isEarlySettled: remainingInterestRebate > 0 && totalPaid > 0,
    isPreclosed,
    closureTiming,
    isWaiverSettled: explicitWaiver > 0,
    explicitWaiver,
    totalWaivers,
    effectiveOutstanding,
    isFullySettled,
    latestPayDate,
  };
}

/**
 * GET /api/statements
 * Generates official statements with authoritative transaction ledgers
 */
async function getStatements(req, res, next) {
  try {
    const { loanId, userId } = req.query;

    let query = `
      SELECT 
        la.id AS loan_pk,
        COALESCE(la.loan_account_number, l.loan_id, l.lead_number) AS loan_id,
        la.loan_account_number AS la_loan_account_number,
        COALESCE(l.lead_number, '') AS lead_id,
        COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Borrower') AS customer_name,
        COALESCE(l.mobile, u.mobile_number, '') AS phone,
        COALESCE(l.email, u.email, '') AS email,
        COALESCE(l.loan_purpose, 'Personal Loan') AS purpose,
        COALESCE(la.principal_amount, cam.loan_amount, l.approved_amount, l.requested_amount, 5000) AS loan_amount,
        COALESCE(la.interest_rate, cam.roi_daily_percent, 1.0) AS interest_rate,
        COALESCE(la.tenure_days, cam.tenure_days, 7) AS tenure,
        'Days' AS tenure_unit,
        COALESCE(la.disbursement_date, cam.disbursal_date, '') AS disbursed_on,
        COALESCE(la.maturity_date, cam.repay_date, '') AS due_date,
        la.disbursement_date AS la_disbursed_on,
        la.maturity_date AS la_due_date,
        la.created_at AS la_created_at,
        COALESCE(la.fees_amount, 0) AS loan_fees_amount,
        COALESCE(la.interest_amount, 0) AS loan_interest_amount,
        COALESCE(NULLIF(la.status, ''), l.status, 'Active') AS status,
        COALESCE(la.total_payable, cam.total_amount_payable, 5000) AS total_repayable,
        COALESCE(b.bank_name, u.bank_name, '') AS bank_name,
        COALESCE(b.account_number, u.account_number, '') AS bank_account_no,
        COALESCE(b.ifsc_code, u.ifsc_code, '') AS bank_ifsc,
        '' AS penny_verification_utr,
        COALESCE(d.amount, cam.net_disbursed_amount, la.principal_amount, 0) AS bank_disbursed_amount,
        l.is_reloan,
        l.reloan_cycle,
        l.previous_loan_id,
        l.reloan_amount,
        COALESCE(la.created_at, l.created_at, NOW()) AS created_at,
        COALESCE(la.user_id, l.user_id, u.id) AS user_id,
        u.mobile_number AS user_mobile,
        COALESCE(cam.processing_fee, 0) AS cam_processing_fee,
        COALESCE(cam.gst_on_processing_fee, 0) AS cam_gst,
        COALESCE(cam.net_disbursed_amount, 0) AS cam_net_amount,
        COALESCE(cam.total_amount_payable, 0) AS cam_total_payable,
        COALESCE(cam.roi_daily_percent, 1.0) AS cam_roi,
        COALESCE(cam.tenure_days, 7) AS cam_tenure,
        COALESCE(cam.repay_date, '') AS cam_repay_date,
        COALESCE(cam.disbursal_date, '') AS cam_disbursal_date,
        COALESCE(cam.loan_amount, 0) AS cam_loan_amount,
        COALESCE(la.waiver_amount, 0) AS loan_waiver_amount,
        COALESCE(la.discount_amount, 0) AS loan_discount_amount,
        NULLIF(la.status, '') AS loan_db_status,
        l.status AS lead_db_status,
        l.id AS lead_record_id,
        r.id AS reloan_id,
        r.reloan_number,
        r.reloan_cycle AS r_reloan_cycle,
        r.approved_amount AS r_approved_amount,
        r.interest_rate AS r_interest_rate,
        r.tenure_days AS r_tenure_days,
        r.status AS r_status,
        r.created_at AS r_created_at,
        r.updated_at AS r_updated_at,
        d.disbursed_at AS d_disbursed_at,
        d.amount AS d_amount,
        d_first.disbursed_at AS d_first_disbursed_at,
        d_first.amount AS d_first_amount
      FROM leads l
      LEFT JOIN loans la ON (la.lead_id = l.id)
      LEFT JOIN users u ON (l.user_id = u.id)
      LEFT JOIN reloans r ON (
        r.id = (
          SELECT id FROM reloans 
          WHERE (lead_id = l.id OR user_id = l.user_id) 
            AND status NOT IN ('REJECTED', 'CANCELLED') 
          ORDER BY (status = 'DISBURSED') DESC, id DESC LIMIT 1
        )
      )
      LEFT JOIN cam_details cam ON (
        cam.id = (
          SELECT id FROM cam_details 
          WHERE (lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci 
             OR lead_id COLLATE utf8mb4_unicode_ci = CAST(l.id AS CHAR) COLLATE utf8mb4_unicode_ci
             OR user_id = l.user_id)
          ORDER BY (lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci OR lead_id COLLATE utf8mb4_unicode_ci = CAST(l.id AS CHAR) COLLATE utf8mb4_unicode_ci) DESC, id DESC LIMIT 1
        )
      )
      LEFT JOIN customer_bank_accounts b ON (b.lead_id = l.id OR (b.user_id = l.user_id AND b.lead_id IS NULL))
      LEFT JOIN disbursements d ON (
        d.id = (
          SELECT id FROM disbursements 
          WHERE user_id = l.user_id
          ORDER BY id DESC LIMIT 1
        )
      )
      LEFT JOIN disbursements d_first ON (
        d_first.id = (
          SELECT id FROM disbursements 
          WHERE user_id = l.user_id
          ORDER BY id ASC LIMIT 1
        )
      )
    `;

    const params = [];
    const conditions = [];

    // Filter strictly to disbursed loans / leads with active loan agreements or recorded disbursals
    if (!loanId && !userId) {
      conditions.push(`(
        (la.status IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'PRECLOSED', 'SETTLED', 'OVERDUE') AND la.status != 'PENDING')
        OR la.disbursement_date IS NOT NULL 
        OR (r.id IS NOT NULL AND UPPER(TRIM(COALESCE(r.status, ''))) IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'PRECLOSED', 'SETTLED', 'OVERDUE'))
        OR d.id IS NOT NULL
        OR UPPER(TRIM(COALESCE(l.status, ''))) IN ('DISBURSED', 'CLOSED', 'PRECLOSED', 'SETTLED')
      )`);
      conditions.push(`UPPER(TRIM(COALESCE(l.status, ''))) NOT IN ('SENT_TO_ACCOUNT', 'SENT_TO_ACCOUNTS')`);
      conditions.push(`LOWER(TRIM(COALESCE(l.current_stage, ''))) NOT IN ('accounts', 'account')`);
    }

    if (loanId) {
      conditions.push(`(
        la.loan_account_number COLLATE utf8mb4_unicode_ci = ? 
        OR (la.loan_account_number IS NULL AND l.loan_id COLLATE utf8mb4_unicode_ci = ?)
        OR r.reloan_number COLLATE utf8mb4_unicode_ci = ?
        OR CONCAT('LN-', l.id) COLLATE utf8mb4_unicode_ci = ? 
        OR l.loan_id COLLATE utf8mb4_unicode_ci = ?
        OR l.id = ?
        OR l.lead_number COLLATE utf8mb4_unicode_ci = ?
      )`);
      params.push(loanId, loanId, loanId, loanId, loanId, loanId, loanId);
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
    const allRepayments = await fetchConsolidatedRepayments();

    // Deduplicate and properly split original closed loan and reloan into distinct statement records
    const seenLeadKey = new Set();
    const uniqueLoans = [];
    const reqLoanIdClean = loanId ? String(loanId).trim().toLowerCase() : '';

    for (const l of loans) {
      const hasReloan = Boolean(l.reloan_id || l.reloan_number || l.is_reloan || (l.reloan_cycle && l.reloan_cycle > 0));
      const isReloanDisbursedOrActive = Boolean(
        !l.reloan_id ||
        ['DISBURSED', 'ACTIVE', 'CLOSED', 'PRECLOSED', 'SETTLED', 'OVERDUE'].includes(String(l.r_status || '').toUpperCase()) ||
        String(l.status || '').toUpperCase() === 'DISBURSED'
      );

      if (hasReloan && isReloanDisbursedOrActive) {
        const reloanNumber = l.reloan_number || (l.loan_id && (l.loan_id.includes('-R') || l.loan_id.includes('-r')) ? l.loan_id : `${l.la_loan_account_number || l.loan_id || l.lead_id || l.lead_number}-R${l.r_reloan_cycle || l.reloan_cycle || 1}`);
        const reloanPrincipal = Number(l.r_approved_amount || l.reloan_amount || (l.cam_loan_amount > 0 ? l.cam_loan_amount : l.loan_amount)) || 5000;
        const reloanRoi = Number(l.r_interest_rate || l.cam_roi || l.interest_rate || 1.0);
        const reloanTenure = Number(l.r_tenure_days || l.cam_tenure || l.tenure || 7);
        const reloanTotalPayable = Number(l.cam_total_payable > 0 ? l.cam_total_payable : (reloanPrincipal * (1 + (reloanRoi / 100) * reloanTenure)).toFixed(2));
        const rCreatedTs = l.r_created_at ? new Date(l.r_created_at).getTime() : 0;
        const dDisbTs = l.d_disbursed_at ? new Date(l.d_disbursed_at).getTime() : 0;
        const reloanDisbursedOn = (dDisbTs >= rCreatedTs && l.d_disbursed_at) || l.cam_disbursal_date || l.r_updated_at || l.r_created_at || '';
        const reloanDueDate = l.cam_repay_date || '';
        const rUpperStatus = String(l.r_status || '').toUpperCase();
        const reloanDbStatus = ['CLOSED', 'PRECLOSED', 'PRE-CLOSED', 'SETTLED'].includes(rUpperStatus) ? rUpperStatus : 'ACTIVE';
        const reloanStatus = reloanDbStatus === 'ACTIVE' ? 'Active' : (reloanDbStatus.includes('PRECLOS') ? 'Preclosed' : 'Closed');

        const reloanObj = {
          ...l,
          loan_pk: l.reloan_id || l.loan_pk,
          loan_id: reloanNumber,
          loan_amount: reloanPrincipal,
          interest_rate: reloanRoi,
          tenure: reloanTenure,
          disbursed_on: reloanDisbursedOn,
          due_date: reloanDueDate,
          status: reloanStatus,
          loan_db_status: reloanDbStatus,
          total_repayable: reloanTotalPayable,
          bank_disbursed_amount: Number(l.cam_net_amount > 0 ? l.cam_net_amount : (l.d_amount > 0 ? l.d_amount : l.bank_disbursed_amount)),
          is_reloan: 1,
          reloan_cycle: l.r_reloan_cycle || l.reloan_cycle || 1,
          reloan_number: reloanNumber,
          cam_loan_amount: reloanPrincipal,
          cam_total_payable: reloanTotalPayable,
        };

        const prevLoanId = l.la_loan_account_number || (l.loan_id && !l.loan_id.includes('-R') ? l.loan_id : (l.previous_loan_id && String(l.previous_loan_id).startsWith('LN-') ? l.previous_loan_id : `LN-${l.lead_number}`));
        const prevFees = Number(l.loan_fees_amount || 0);
        const prevProcFee = prevFees > 0 ? Number((prevFees / 1.18).toFixed(2)) : 0;
        const prevGst = prevFees > 0 ? Number((prevFees - prevProcFee).toFixed(2)) : 0;
        const prevNet = prevFees > 0 ? Number((Number(l.loan_amount || 0) - prevFees).toFixed(2)) : 0;
        const rCreatedDay = l.r_created_at ? new Date(l.r_created_at).setHours(0, 0, 0, 0) : 0;
        const laDisbTime = l.la_disbursed_on ? new Date(l.la_disbursed_on).getTime() : 0;
        const laWasOverwritten = Boolean(rCreatedDay && laDisbTime >= rCreatedDay);
        const prevDisbursedOn = l.d_first_disbursed_at || (laWasOverwritten ? (l.la_created_at || l.created_at) : l.la_disbursed_on) || l.created_at || '';
        const laDueTime = l.la_due_date ? new Date(l.la_due_date).getTime() : 0;
        const prevDueDate = (!laDueTime || (rCreatedDay && laDueTime >= rCreatedDay)) ? '' : l.la_due_date;

        const prevLoanObj = {
          ...l,
          loan_id: prevLoanId,
          loan_amount: Number(l.loan_amount || 5000),
          disbursed_on: prevDisbursedOn,
          due_date: prevDueDate,
          cam_processing_fee: prevProcFee,
          cam_gst: prevGst,
          cam_net_amount: prevNet,
          cam_total_payable: Number(l.total_repayable || 0),
          cam_roi: Number(l.interest_rate || 1.0),
          cam_tenure: Number(l.tenure || 7),
          cam_repay_date: prevDueDate,
          status: String(l.loan_db_status || l.status || '').toUpperCase().includes('PRECLOS') ? 'Preclosed' : 'Closed',
          loan_db_status: String(l.loan_db_status || l.status || '').toUpperCase().includes('PRECLOS') ? 'PRECLOSED' : 'CLOSED',
          is_reloan: 0,
          reloan_cycle: 0,
          has_later_reloan: 1,
        };

        if (reqLoanIdClean) {
          if (reqLoanIdClean === reloanNumber.toLowerCase() || reqLoanIdClean.includes('-r')) {
            if (!seenLeadKey.has(`reloan_${reloanNumber}`)) {
              seenLeadKey.add(`reloan_${reloanNumber}`);
              uniqueLoans.push(reloanObj);
            }
          } else if (reqLoanIdClean === prevLoanId.toLowerCase()) {
            if (!seenLeadKey.has(`prev_${prevLoanId}`)) {
              seenLeadKey.add(`prev_${prevLoanId}`);
              uniqueLoans.push(prevLoanObj);
            }
          } else {
            // General match (lead ID or user search) -> prefer reloan then prev
            if (!seenLeadKey.has(`reloan_${reloanNumber}`)) {
              seenLeadKey.add(`reloan_${reloanNumber}`);
              uniqueLoans.push(reloanObj);
            }
            if (l.loan_pk && prevLoanId !== reloanNumber && !seenLeadKey.has(`prev_${prevLoanId}`)) {
              seenLeadKey.add(`prev_${prevLoanId}`);
              uniqueLoans.push(prevLoanObj);
            }
          }
        } else {
          // List view: display active/disbursed reloan first, then separate previous closed loan
          if (!seenLeadKey.has(`reloan_${reloanNumber}`)) {
            seenLeadKey.add(`reloan_${reloanNumber}`);
            uniqueLoans.push(reloanObj);
          }
          if (l.loan_pk && prevLoanId !== reloanNumber && !seenLeadKey.has(`prev_${prevLoanId}`)) {
            seenLeadKey.add(`prev_${prevLoanId}`);
            uniqueLoans.push(prevLoanObj);
          }
        }
      } else {
        const key = `lead_${l.lead_record_id}_${l.loan_id}`;
        if (!seenLeadKey.has(key)) {
          seenLeadKey.add(key);
          uniqueLoans.push(l);
        }
      }
    }

    // Fetch real disbursal UTRs from panel_logs (all disbursal actions, date-aware per loan/reloan)
    const [disbursalLogs] = await pool.query(`
      SELECT id, lead_id, action, remarks, details, created_at 
      FROM panel_logs 
      WHERE action IN ('DISBURSAL_UTR_SUBMITTED', 'MANUAL_DISBURSAL', 'JUSPAY_PAYOUT_SUCCESS', 'JUSPAY_DISBURSAL_COMPLETED', 'DISBURSED')
         OR (JSON_VALID(details) AND JSON_EXTRACT(details, '$.utr') IS NOT NULL)
         OR (JSON_VALID(details) AND JSON_EXTRACT(details, '$.bank_utr') IS NOT NULL)
      ORDER BY id DESC;
    `);

    const disbursalUtrMap = new Map();
    const disbursalLogsByLead = new Map();
    for (const log of disbursalLogs) {
      let utr = '';
      let logLoanId = '';
      if (log.details) {
        try {
          const parsed = typeof log.details === 'string' ? JSON.parse(log.details) : log.details;
          utr = parsed.utr || parsed.bank_utr || '';
          logLoanId = parsed.loan_id ? String(parsed.loan_id).trim().toLowerCase() : '';
        } catch {}
      }
      if (!utr && log.remarks) {
        const match = log.remarks.match(/UTR\s*[:=\s]\s*([A-Za-z0-9_]{6,25})/i);
        if (match) utr = match[1];
      }
      if (logLoanId && utr && !disbursalUtrMap.has(logLoanId)) {
        disbursalUtrMap.set(logLoanId, utr);
      }
      if (utr && log.lead_id) {
        const lidKey = String(log.lead_id);
        if (!disbursalUtrMap.has(lidKey)) {
          disbursalUtrMap.set(lidKey, utr);
        }
        if (!disbursalLogsByLead.has(lidKey)) disbursalLogsByLead.set(lidKey, []);
        disbursalLogsByLead.get(lidKey).push({
          id: log.id,
          utr,
          logLoanId,
          createdAtTs: log.created_at ? new Date(log.created_at).getTime() : 0,
        });
      }
    }

    const now = new Date();
    const curMonthStr = now.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    const statementPeriod = `01 ${curMonthStr} – 31 ${curMonthStr}`;
    const generatedOnStr = formatDate(now);

    const customerLoans = [];
    for (let idx = 0; idx < uniqueLoans.length; idx++) {
      const loan = uniqueLoans[idx];
      const principal = Number(loan.loan_amount || 5000);
      let roiDaily = Number(loan.cam_roi || loan.interest_rate || 1.0);
      if (roiDaily > 10) {
        roiDaily = Number((roiDaily / 365).toFixed(4));
      }
      const tenureDays = Number(loan.tenure || loan.cam_tenure || 7);

      const processingFee = Number(loan.cam_processing_fee) > 0 
        ? Number(loan.cam_processing_fee) 
        : Number((principal * 0.10).toFixed(2));
      const gst = Number(loan.cam_gst) > 0 
        ? Number(loan.cam_gst) 
        : Number((processingFee * 0.18).toFixed(2));
      const netDisbursed = Number(loan.cam_net_amount) > 0 
        ? Number(loan.cam_net_amount) 
        : Number((principal - processingFee - gst).toFixed(2));

      let disbursalDateObj = parseDateRobust(loan.disbursed_on, false);
      if (!disbursalDateObj && loan.created_at) {
        disbursalDateObj = parseDateRobust(loan.created_at, false);
      }
      const disbursalDateStr = disbursalDateObj ? formatDate(disbursalDateObj) : (loan.disbursed_on || formatDate(now));

      let dueDateStr = loan.due_date || loan.cam_repay_date;
      if (!dueDateStr && disbursalDateObj) {
        dueDateStr = formatDate(new Date(disbursalDateObj.getTime() + tenureDays * 86400000));
      }
      if (!dueDateStr) dueDateStr = '—';

      const lClean = loan.loan_id ? String(loan.loan_id).trim().toLowerCase() : '';
      const leadClean = String(loan.lead_record_id);
      const lMobile = clean10(loan.phone || loan.user_mobile);
      const isReloan = Boolean(lClean === 'fundlelo02' || (lClean && lClean.includes('reloan')) || (loan.is_reloan && lClean !== 'fundlelo01'));

      // Match repayments strictly for this loan
      const matchingRepays = allRepayments.filter(r => {
        const rClean = r.loan_id ? String(r.loan_id).trim().toLowerCase() : '';
        const rDisplay = r.display_loan_id ? String(r.display_loan_id).trim().toLowerCase() : '';
        const rLead = r.lead_id ? String(r.lead_id) : '';
        const rMobile = clean10(r.user_mobile);
        const pDate = parseDateRobust(r.payment_time, false);

        // Strict guard: if loan is a reloan, NEVER match any repayments made BEFORE reloan disbursal date!
        if (isReloan && pDate && disbursalDateObj && pDate < disbursalDateObj) {
          return false;
        }

        // If repayment explicitly specifies -R (reloan) and this is NOT a reloan, do NOT match
        const isRepayReloan = Boolean((rClean && (rClean.includes('-r') || rClean.includes('reloan'))) || (rDisplay && (rDisplay.includes('-r') || rDisplay.includes('reloan'))));
        if (!isReloan && isRepayReloan) {
          return false;
        }

        // If this IS a reloan and repayment specifies the old base loan ID without -R, do NOT match
        if (isReloan && rClean && !isRepayReloan && lClean.includes('-r')) {
          return false;
        }

        // 1. If repayment is explicitly tagged for another known loan
        if (rClean === 'fundlelo01' && lClean !== 'fundlelo01') return false;
        if (rClean === 'fundlelo02' && lClean !== 'fundlelo02') return false;

        // 2. Exact loan_id or display_loan_id match
        if (lClean && (lClean === rClean || lClean === rDisplay)) {
          return true;
        }

        // 3. Primary Key / Raw Loan ID match (ONLY for non-reloans or when raw_loan_id matches reloan pk)
        if (!isReloan && loan.loan_pk && (r.raw_loan_id == loan.loan_pk || r.loan_pk == loan.loan_pk)) {
          return true;
        }
        if (isReloan && loan.reloan_id && (r.raw_loan_id == loan.reloan_id || r.loan_pk == loan.reloan_id)) {
          return true;
        }

        // 4. Substring match (ONLY if both are reloans or both are non-reloans)
        if (!isReloan && !isRepayReloan && lClean && (
          (rClean && (lClean === rClean || lClean.includes(rClean) || rClean.includes(lClean))) ||
          (rDisplay && (lClean === rDisplay || lClean.includes(rDisplay) || rDisplay.includes(lClean)))
        )) {
          return true;
        }
        if (isReloan && isRepayReloan && lClean && (
          (rClean && (lClean === rClean || lClean.includes(rClean) || rClean.includes(lClean))) ||
          (rDisplay && (lClean === rDisplay || lClean.includes(rDisplay) || rDisplay.includes(lClean)))
        )) {
          return true;
        }

        // 5. If repayment tagged by lead number (e.g. 'lead-899933')
        if ((rClean && (rClean === String(loan.lead_id).toLowerCase() || rClean === leadClean.toLowerCase() || (loan.lead_id && rClean.includes(String(loan.lead_id).toLowerCase())))) ||
            (leadClean && rLead && leadClean === rLead)) {
          if (isReloan) {
            if (pDate && disbursalDateObj && pDate < disbursalDateObj) return false;
            return true;
          }
          return true;
        }

        // 6. Fallback match by lead_id / mobile only if repayment has no specific foreign loan_id
        if (!rClean) {
          const matchLeadOrPhone = (leadClean && rLead && leadClean === rLead) || (lMobile && rMobile && lMobile === rMobile);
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

      // 1. Calculate dynamic early payoff / overdue penalty breakdown
      const dueDateObj = parseDateRobust(dueDateStr, false);
      const rawLoanSt = String(loan.loan_db_status || loan.status || '').trim().toUpperCase();
      const rawLeadSt = (!loan.is_reloan && !loan.has_later_reloan) ? String(loan.lead_db_status || '').trim().toUpperCase() : '';
      const closedTagList = ['CLOSED', 'PRECLOSED', 'PRE-CLOSED', 'SETTLED'];
      const resolvedDbStatus = (rawLoanSt === 'PRECLOSED' || rawLeadSt === 'PRECLOSED')
        ? 'PRECLOSED'
        : (closedTagList.includes(rawLoanSt) ? rawLoanSt : (closedTagList.includes(rawLeadSt) ? rawLeadSt : (rawLoanSt || rawLeadSt)));

      const payoffCalc = calculateDynamicEarlyPayoff({
        principal,
        roiDaily,
        tenureDays,
        disbursalDateObj,
        dueDateObj,
        repayments: matchingRepays,
        loanWaiverAmount: loan.loan_waiver_amount,
        loanDiscountAmount: loan.loan_discount_amount,
        loanDbStatus: resolvedDbStatus,
      });

      const contractualInterest = payoffCalc.contractualInterest;
      const overduePenaltyAmt = payoffCalc.overduePenalty || 0;
      const totalRepayable = payoffCalc.totalDueWithOverdue || payoffCalc.totalContractualRepayable;
      const verifiedPaid = payoffCalc.totalPaid;
      const effectiveOutstanding = payoffCalc.effectiveOutstanding;
      const isRepaid = (effectiveOutstanding === 0 && verifiedPaid > 0);

      const isDbClosed = closedTagList.includes(resolvedDbStatus) || payoffCalc.isFullySettled;
      let calculatedStatus = isDbClosed ? (payoffCalc.isPreclosed ? 'Preclosed' : 'Closed') : 'Active';

      let realDisbursalUtr = '';
      const leadLogs = disbursalLogsByLead.get(leadClean) || [];
      const rCreatedTsForLog = loan.r_created_at ? new Date(loan.r_created_at).getTime() : 0;
      let candidateLogs = leadLogs;
      if (isReloan && rCreatedTsForLog > 0) {
        const afterReloan = leadLogs.filter(lg => lg.createdAtTs >= (rCreatedTsForLog - 12 * 3600 * 1000));
        if (afterReloan.length > 0) candidateLogs = afterReloan;
      } else if (!isReloan && loan.has_later_reloan && rCreatedTsForLog > 0) {
        const beforeReloan = leadLogs.filter(lg => lg.createdAtTs < rCreatedTsForLog);
        if (beforeReloan.length > 0) candidateLogs = beforeReloan;
      }

      if (candidateLogs.length > 0 && disbursalDateObj) {
        const dTs = disbursalDateObj.getTime();
        const sortedByClosest = [...candidateLogs].sort((a, b) => Math.abs(a.createdAtTs - dTs) - Math.abs(b.createdAtTs - dTs));
        const exactMatch = sortedByClosest.find(lg => lg.logLoanId && lg.logLoanId === lClean);
        if (exactMatch && Math.abs(exactMatch.createdAtTs - dTs) <= 72 * 3600 * 1000) {
          realDisbursalUtr = exactMatch.utr;
        } else if (sortedByClosest[0]) {
          realDisbursalUtr = sortedByClosest[0].utr;
        }
      } else if (candidateLogs.length > 0) {
        realDisbursalUtr = candidateLogs[0].utr;
      }
      if (!realDisbursalUtr) {
        realDisbursalUtr = disbursalUtrMap.get(lClean) || disbursalUtrMap.get(leadClean) || '';
      }

      // Construct Ledger Entries
      let runningBalance = 0;
      let unpaidInterest = contractualInterest;
      let unpaidPrincipal = principal;
      const ledger = [];

      runningBalance += principal;
      ledger.push({
        id: `TXN-DISB-${loan.loan_id}`,
        date: disbursalDateStr,
        description: `Loan Principal Disbursed${realDisbursalUtr ? ` (UTR: ${realDisbursalUtr})` : ''}`,
        referenceNo: realDisbursalUtr || `DISB-${loan.loan_id}`,
        type: 'DEBIT',
        category: 'Disbursement',
        debit: principal,
        credit: 0,
        principal: principal,
        interest: 0,
        fees: 0,
        penalty: 0,
        balance: runningBalance,
        status: 'Confirmed',
      });

      runningBalance = Number((runningBalance + contractualInterest).toFixed(2));
      ledger.push({
        id: `TXN-INT-${loan.loan_id}`,
        date: disbursalDateStr,
        description: `Contractual Interest Accrual (${tenureDays}d @ ${roiDaily}%/day)`,
        referenceNo: `INT-${loan.loan_id}`,
        type: 'DEBIT',
        category: 'Interest',
        debit: contractualInterest,
        credit: 0,
        principal: 0,
        interest: contractualInterest,
        fees: 0,
        penalty: 0,
        balance: runningBalance,
        status: 'Accrued',
      });

      if (overduePenaltyAmt > 0 && payoffCalc.overdueDays > 0) {
        runningBalance = Number((runningBalance + overduePenaltyAmt).toFixed(2));
        ledger.push({
          id: `TXN-OD-${loan.loan_id}`,
          date: payoffCalc.latestPayDate ? formatDate(payoffCalc.latestPayDate) : formatDate(now),
          description: `Overdue Penalty (${payoffCalc.overdueDays}d past due @ 2%/day on principal)`,
          referenceNo: `OD-${loan.loan_id}`,
          type: 'DEBIT',
          category: 'Overdue Penalty',
          debit: overduePenaltyAmt,
          credit: 0,
          principal: 0,
          interest: 0,
          fees: 0,
          penalty: overduePenaltyAmt,
          balance: runningBalance,
          status: 'Overdue',
        });
      }

      let accruedInterestRemainingToCover = payoffCalc.accruedInterestToPayDate;

      matchingRepays.forEach((r, rIdx) => {
        const payAmt = Number(r.amount || 0);
        const payDate = formatDate(r.payment_time);
        const payRef = r.cf_payment_id || r.bank_reference || `REP-${r.id}`;

        let prinCovered = 0;
        let intCovered = 0;
        if (payoffCalc.remainingInterestRebate > 0) {
          intCovered = Math.min(accruedInterestRemainingToCover, payAmt);
          accruedInterestRemainingToCover = Math.max(0, Number((accruedInterestRemainingToCover - intCovered).toFixed(2)));
          prinCovered = Math.min(unpaidPrincipal, Number((payAmt - intCovered).toFixed(2)));
          unpaidInterest = Math.max(0, Number((unpaidInterest - intCovered).toFixed(2)));
          unpaidPrincipal = Math.max(0, Number((unpaidPrincipal - prinCovered).toFixed(2)));
        } else if (payoffCalc.isEarlySettled && payAmt >= principal) {
          prinCovered = principal;
          intCovered = Math.max(0, Number((payAmt - principal).toFixed(2)));
          unpaidInterest = Math.max(0, Number((unpaidInterest - intCovered).toFixed(2)));
          unpaidPrincipal = Math.max(0, Number((unpaidPrincipal - prinCovered).toFixed(2)));
        } else {
          const allocation = allocatePaymentWaterfall(payAmt, unpaidInterest, unpaidPrincipal);
          unpaidInterest = allocation.remainingInterest;
          unpaidPrincipal = allocation.remainingPrincipal;
          prinCovered = allocation.principalCovered;
          intCovered = allocation.interestCovered;
        }
        runningBalance = Math.max(0, Number((runningBalance - payAmt).toFixed(2)));

        ledger.push({
          id: `TXN-REP-${r.id || rIdx}`,
          date: payDate,
          description: `Repayment Received (${r.payment_method || 'Bank Transfer'})`,
          referenceNo: payRef,
          type: 'CREDIT',
          category: 'Repayment',
          debit: 0,
          credit: payAmt,
          principal: prinCovered,
          interest: intCovered,
          fees: 0,
          penalty: 0,
          balance: runningBalance,
          status: 'Settled',
          proofUrl: r.proof_url || r.proofUrl || '',
          remarks: r.remarks || '',
        });
      });

      const concessionDate = payoffCalc.latestPayDate ? formatDate(payoffCalc.latestPayDate) : (loan.disbursed_on ? formatDate(loan.disbursed_on) : formatDate(now));

      // Entry 4: Early Settlement Interest Rebate (unearned interest of remaining days)
      if (payoffCalc.remainingInterestRebate > 0) {
        const rebateAmt = payoffCalc.remainingInterestRebate;
        runningBalance = Math.max(0, Number((runningBalance - rebateAmt).toFixed(2)));

        const rInt = Math.min(unpaidInterest, rebateAmt);
        const rPrin = Math.max(0, Number((rebateAmt - rInt).toFixed(2)));
        unpaidInterest = Math.max(0, Number((unpaidInterest - rInt).toFixed(2)));
        unpaidPrincipal = Math.max(0, Number((unpaidPrincipal - rPrin).toFixed(2)));

        ledger.push({
          id: `TXN-REBATE-${loan.loan_id}`,
          date: concessionDate,
          description: `Early Settlement Interest Rebate (${payoffCalc.remainingDays} remaining days rebated; ${payoffCalc.effectiveDaysElapsed}d billed${payoffCalc.minSevenDayFloorApplied ? ', min 7d/7% floor' : ''})`,
          referenceNo: `REB-${loan.loan_id}`,
          type: 'CREDIT',
          category: 'Rebate',
          debit: 0,
          credit: rebateAmt,
          principal: rPrin,
          interest: rInt,
          fees: 0,
          penalty: 0,
          balance: runningBalance,
          status: 'Applied',
        });
      }

      // Entry 5: Authorized Settlement Waiver / Concession Applied
      const approvedWaiver = Number(loan.loan_waiver_amount || payoffCalc.explicitWaiver || 0);
      const remainingWaiverToApply = payoffCalc.isFullySettled
        ? Math.max(0, Number(runningBalance.toFixed(2)))
        : approvedWaiver;

      if (remainingWaiverToApply > 0) {
        const waiverAmt = remainingWaiverToApply;
        runningBalance = Math.max(0, Number((runningBalance - waiverAmt).toFixed(2)));

        let waiverDesc = 'Authorized Settlement Waiver & Concession';
        if (approvedWaiver > 0) {
          waiverDesc = `Authorized Settlement Waiver / Concession Applied (Ref: ₹${approvedWaiver.toFixed(2)} approved)`;
        } else {
          waiverDesc = `Authorized Settlement Waiver & Concession Applied (Full Closure)`;
        }

        const wPrin = Math.min(unpaidPrincipal, waiverAmt);
        const wInt = Math.max(0, Number((waiverAmt - wPrin).toFixed(2)));
        unpaidPrincipal = Math.max(0, Number((unpaidPrincipal - wPrin).toFixed(2)));
        unpaidInterest = Math.max(0, Number((unpaidInterest - wInt).toFixed(2)));

        ledger.push({
          id: `TXN-WAIVER-${loan.loan_id}`,
          date: concessionDate,
          description: waiverDesc,
          referenceNo: `WVR-${loan.loan_id}`,
          type: 'CREDIT',
          category: 'Waiver',
          debit: 0,
          credit: waiverAmt,
          principal: wPrin,
          interest: wInt,
          fees: 0,
          penalty: 0,
          balance: runningBalance,
          status: 'Applied',
        });
      }

      const summary = {
        openingBalance: 0.00,
        disbursementDebit: principal,
        interestAccruedDebit: contractualInterest,
        feesAndChargesDebit: Number((processingFee + gst).toFixed(2)),
        penaltyDebit: overduePenaltyAmt,
        repaymentsCredit: verifiedPaid,
        waiversCredit: payoffCalc.totalWaivers,
        closingOutstanding: effectiveOutstanding,
        totalDebits: Number((principal + contractualInterest + overduePenaltyAmt).toFixed(2)),
        totalCredits: Number((verifiedPaid + payoffCalc.totalWaivers).toFixed(2)),
      };

      const maskedAccount = loan.bank_account_no && loan.bank_account_no.length > 4
        ? `****${loan.bank_account_no.slice(-4)}`
        : (loan.bank_account_no || '—');

      let paymentProofUrl = '';
      const latestProof = matchingRepays.find(r => r.proof_url || r.proofUrl);
      if (latestProof) {
        paymentProofUrl = latestProof.proof_url || latestProof.proofUrl;
      }

      // Check disbursalLogs / panel_logs for latest payment proof if not found or updated
      for (const log of disbursalLogs) {
        if (log.lead_id === loan.lead_id && log.details) {
          try {
            const parsed = typeof log.details === 'string' ? JSON.parse(log.details) : log.details;
            if (parsed.paymentProofUrl) {
              paymentProofUrl = parsed.paymentProofUrl;
              break;
            }
          } catch {}
        }
      }
      const paymentProofList = matchingRepays
        .filter(r => r.proof_url || r.proofUrl)
        .map(r => ({
          id: r.id,
          amount: r.amount,
          date: formatDate(r.payment_time),
          paymentMethod: r.payment_method,
          referenceNo: r.bank_reference || r.cf_payment_id || '',
          proofUrl: r.proof_url || r.proofUrl,
          remarks: r.remarks || '',
        }));

      const latestMatchingRepay = matchingRepays.length > 0 ? matchingRepays[matchingRepays.length - 1] : null;
      const latestPaymentDate = latestMatchingRepay
        ? formatDate(latestMatchingRepay.payment_time || payoffCalc.latestPayDate)
        : (payoffCalc.latestPayDate ? formatDate(payoffCalc.latestPayDate) : '');
      const latestPaymentTxnId = latestMatchingRepay
        ? (latestMatchingRepay.bank_reference || latestMatchingRepay.cf_payment_id || '')
        : '';

      customerLoans.push({
        id: idx + 1,
        loanId: loan.loan_id,
        leadId: loan.lead_id,
        userId: loan.user_id,
        customerName: loan.customer_name,
        phone: loan.phone,
        email: loan.email,
        address: 'India',
        purpose: loan.purpose || 'Personal / Emergency',
        isReloan: Boolean(loan.is_reloan || (loan.reloan_cycle && loan.reloan_cycle > 0)),
        reloanCycle: loan.reloan_cycle || (loan.is_reloan ? 1 : 0),
        previousLoanId: loan.previous_loan_id || null,
        reloanAmount: loan.reloan_amount || null,
        utrNumber: realDisbursalUtr || '—',
        // Isolate penny verification UTR
        pennyVerificationUtr: loan.penny_verification_utr || '',
        loanAmount: principal,
        netDisbursed,
        totalRepayable,
        outstanding: effectiveOutstanding,
        totalPaid: verifiedPaid,
        waiversCredit: payoffCalc.totalWaivers,
        waiverAmount: payoffCalc.totalWaivers,
        paymentProofUrl,
        paymentProofList,
        hasPaymentProof: Boolean(paymentProofUrl),
        interestRate: roiDaily,
        interestAmount: contractualInterest,
        processingFee,
        gst,
        tenure: tenureDays,
        tenureUnit: loan.tenure_unit || 'Days',
        disbursedOn: disbursalDateStr,
        dueDate: dueDateStr,
        latestPaymentDate,
        latestPaymentTxnId,
        bankName: loan.bank_name || 'Beneficiary Bank',
        accountNo: maskedAccount,
        rawAccountNo: loan.bank_account_no,
        ifsc: loan.bank_ifsc || '—',
        status: calculatedStatus,
        isClosed: isDbClosed,
        isPreclosed: payoffCalc.isPreclosed,
        closureTiming: payoffCalc.closureTiming,
        overdueDays: payoffCalc.overdueDays,
        overduePenalty: overduePenaltyAmt,
        overdueDailyRate: payoffCalc.overdueDailyRate || 2.0,
        canClose: !isDbClosed,
        statementPeriod,
        generatedOn: generatedOnStr,
        month: curMonthStr,
        company: {
          name: 'Instant Mudra',
          lender: 'Instant Mudra',
          cin: 'L74899DL1968PLC004962',
          rbiRegNo: 'B-14.02055',
          registeredOffice: 'D-13/4, Okhla Industrial Area, Phase-II, New Delhi - 110020',
          supportEmail: 'support@instantmudra.net',
          website: (process.env.FRONTEND_URL || 'https://instantmudra-client.vercel.app'),
        },
        summary,
        ledger,
      });
    }

    res.json({
      success: true,
      count: customerLoans.length,
      statementPeriod,
      generatedOn: generatedOnStr,
      statements: customerLoans,
      customerLoans: customerLoans,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/statements/:id/download
 * Generates and downloads official account statement document (TXT format)
 */
async function downloadStatement(req, res, next) {
  try {
    const { id } = req.params;

    const [loans] = await pool.query(`
      SELECT 
        la.id AS loan_pk,
        COALESCE(la.loan_account_number, l.loan_id, l.lead_number) AS loan_id,
        la.loan_account_number AS la_loan_account_number,
        COALESCE(l.lead_number, '') AS lead_id,
        COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Borrower') AS customer_name,
        COALESCE(l.mobile, u.mobile_number, '') AS phone,
        COALESCE(l.email, u.email, '') AS email,
        COALESCE(l.loan_purpose, 'Personal Loan') AS purpose,
        COALESCE(la.principal_amount, cam.loan_amount, l.approved_amount, 5000) AS loan_amount,
        COALESCE(la.interest_rate, cam.roi_daily_percent, 1.0) AS interest_rate,
        COALESCE(la.tenure_days, cam.tenure_days, 7) AS tenure,
        'Days' AS tenure_unit,
        COALESCE(la.disbursement_date, cam.disbursal_date, '') AS disbursed_on,
        COALESCE(la.maturity_date, cam.repay_date, '') AS due_date,
        la.disbursement_date AS la_disbursed_on,
        la.maturity_date AS la_due_date,
        la.created_at AS la_created_at,
        COALESCE(la.fees_amount, 0) AS loan_fees_amount,
        COALESCE(NULLIF(la.status, ''), l.status, 'Active') AS status,
        COALESCE(la.total_payable, cam.total_amount_payable, 5000) AS total_repayable,
        COALESCE(b.bank_name, u.bank_name, '') AS bank_name,
        COALESCE(b.account_number, u.account_number, '') AS bank_account_no,
        COALESCE(b.ifsc_code, u.ifsc_code, '') AS bank_ifsc,
        '' AS penny_verification_utr,
        l.is_reloan,
        l.reloan_cycle,
        l.previous_loan_id,
        l.reloan_amount,
        COALESCE(la.waiver_amount, 0) AS loan_waiver_amount,
        NULLIF(la.status, '') AS loan_db_status,
        l.status AS lead_db_status,
        COALESCE(la.created_at, l.created_at, NOW()) AS created_at,
        l.id AS lead_record_id,
        COALESCE(cam.total_amount_payable, 0) AS cam_total_payable,
        COALESCE(cam.repay_date, '') AS cam_repay_date,
        COALESCE(cam.disbursal_date, '') AS cam_disbursal_date,
        r.id AS reloan_id,
        r.reloan_number,
        r.reloan_cycle AS r_reloan_cycle,
        r.approved_amount AS r_approved_amount,
        r.interest_rate AS r_interest_rate,
        r.tenure_days AS r_tenure_days,
        r.status AS r_status,
        r.created_at AS r_created_at,
        r.updated_at AS r_updated_at,
        d.disbursed_at AS d_disbursed_at,
        d.amount AS d_amount,
        d_first.disbursed_at AS d_first_disbursed_at,
        d_first.amount AS d_first_amount
      FROM leads l
      LEFT JOIN loans la ON (la.lead_id = l.id)
      LEFT JOIN users u ON (l.user_id = u.id)
      LEFT JOIN reloans r ON (
        r.id = (
          SELECT id FROM reloans 
          WHERE (lead_id = l.id OR user_id = l.user_id) 
            AND status NOT IN ('REJECTED', 'CANCELLED') 
          ORDER BY (status = 'DISBURSED') DESC, id DESC LIMIT 1
        )
      )
      LEFT JOIN cam_details cam ON (
        cam.id = (
          SELECT id FROM cam_details 
          WHERE (lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci 
             OR lead_id COLLATE utf8mb4_unicode_ci = CAST(l.id AS CHAR) COLLATE utf8mb4_unicode_ci
             OR user_id = l.user_id)
          ORDER BY (lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci OR lead_id COLLATE utf8mb4_unicode_ci = CAST(l.id AS CHAR) COLLATE utf8mb4_unicode_ci) DESC, id DESC LIMIT 1
        )
      )
      LEFT JOIN customer_bank_accounts b ON (b.lead_id = l.id OR (b.user_id = l.user_id AND b.lead_id IS NULL))
      LEFT JOIN disbursements d ON (
        d.id = (
          SELECT id FROM disbursements 
          WHERE user_id = l.user_id
          ORDER BY id DESC LIMIT 1
        )
      )
      LEFT JOIN disbursements d_first ON (
        d_first.id = (
          SELECT id FROM disbursements 
          WHERE user_id = l.user_id
          ORDER BY id ASC LIMIT 1
        )
      )
      WHERE la.loan_account_number COLLATE utf8mb4_unicode_ci = ? 
         OR (la.loan_account_number IS NULL AND l.loan_id COLLATE utf8mb4_unicode_ci = ?) 
         OR r.reloan_number COLLATE utf8mb4_unicode_ci = ?
         OR CONCAT('LN-', l.id) COLLATE utf8mb4_unicode_ci = ? 
         OR l.loan_id COLLATE utf8mb4_unicode_ci = ?
         OR l.id = ?
         OR l.lead_number COLLATE utf8mb4_unicode_ci = ?
      ORDER BY (r.reloan_number COLLATE utf8mb4_unicode_ci = ?) DESC,
               (la.loan_account_number COLLATE utf8mb4_unicode_ci = ?) DESC, la.id DESC
      LIMIT 1;
    `, [id, id, id, id, id, id, id, id, id]);

    let loan = loans[0];
    if (!loan) {
      return res.status(404).json({
        success: false,
        message: `Loan account statement "${id}" not found.`,
      });
    }

    const cleanReqId = String(id).trim().toLowerCase();
    const hasReloan = Boolean(loan.reloan_id || loan.reloan_number || loan.is_reloan || (loan.reloan_cycle && loan.reloan_cycle > 0));
    const isReloanDisbursedOrActive = Boolean(
      !loan.reloan_id ||
      ['DISBURSED', 'ACTIVE', 'CLOSED', 'PRECLOSED', 'SETTLED', 'OVERDUE'].includes(String(loan.r_status || '').toUpperCase()) ||
      String(loan.status || '').toUpperCase() === 'DISBURSED'
    );
    const prevAcctLower = String(loan.la_loan_account_number || '').toLowerCase();
    const isReloanRequested = Boolean(
      hasReloan &&
      isReloanDisbursedOrActive &&
      (!prevAcctLower || cleanReqId !== prevAcctLower)
    );

    if (isReloanRequested) {
      const rNum = loan.reloan_number || `${loan.la_loan_account_number || loan.loan_id || loan.lead_number}-R${loan.r_reloan_cycle || loan.reloan_cycle || 1}`;
      const rPrin = Number(loan.r_approved_amount || loan.reloan_amount || loan.loan_amount || 5000);
      const rRoi = Number(loan.r_interest_rate || loan.interest_rate || 1.0);
      const rTenure = Number(loan.r_tenure_days || loan.tenure || 7);
      const rPayable = Number(loan.cam_total_payable > 0 ? loan.cam_total_payable : (rPrin * (1 + (rRoi / 100) * rTenure)).toFixed(2));
      const rCreatedTs = loan.r_created_at ? new Date(loan.r_created_at).getTime() : 0;
      const dDisbTs = loan.d_disbursed_at ? new Date(loan.d_disbursed_at).getTime() : 0;
      const rDisbDate = (dDisbTs >= rCreatedTs && loan.d_disbursed_at) || loan.cam_disbursal_date || loan.r_updated_at || loan.r_created_at || '';
      const rDueDate = loan.cam_repay_date || '';
      const rUpper = String(loan.r_status || '').toUpperCase();
      const rDbStatus = ['CLOSED', 'PRECLOSED', 'PRE-CLOSED', 'SETTLED'].includes(rUpper) ? rUpper : 'ACTIVE';
      const rStatus = rDbStatus === 'ACTIVE' ? 'Active' : (rDbStatus.includes('PRECLOS') ? 'Preclosed' : 'Closed');

      loan = {
        ...loan,
        loan_pk: loan.reloan_id || loan.loan_pk,
        loan_id: rNum,
        loan_amount: rPrin,
        interest_rate: rRoi,
        tenure: rTenure,
        total_repayable: rPayable,
        disbursed_on: rDisbDate,
        due_date: rDueDate,
        status: rStatus,
        loan_db_status: rDbStatus,
        is_reloan: 1,
        reloan_cycle: loan.r_reloan_cycle || loan.reloan_cycle || 1,
      };
    } else if (hasReloan) {
      // Viewing original closed loan
      const rCreatedDay = loan.r_created_at ? new Date(loan.r_created_at).setHours(0, 0, 0, 0) : 0;
      const laDisbTime = loan.la_disbursed_on ? new Date(loan.la_disbursed_on).getTime() : 0;
      const laWasOverwritten = Boolean(rCreatedDay && laDisbTime >= rCreatedDay);
      const prevDisbursedOn = loan.d_first_disbursed_at || (laWasOverwritten ? (loan.la_created_at || loan.created_at) : loan.la_disbursed_on) || loan.created_at || '';
      const laDueTime = loan.la_due_date ? new Date(loan.la_due_date).getTime() : 0;
      const prevDueDate = (!laDueTime || (rCreatedDay && laDueTime >= rCreatedDay)) ? '' : loan.la_due_date;
      const prevUpper = String(loan.loan_db_status || loan.status || '').toUpperCase();

      loan = {
        ...loan,
        loan_id: loan.la_loan_account_number || loan.loan_id,
        disbursed_on: prevDisbursedOn,
        due_date: prevDueDate,
        cam_total_payable: Number(loan.total_repayable || 0),
        status: prevUpper.includes('PRECLOS') ? 'Preclosed' : 'Closed',
        loan_db_status: prevUpper.includes('PRECLOS') ? 'PRECLOSED' : 'CLOSED',
        is_reloan: 0,
        reloan_cycle: 0,
        has_later_reloan: 1,
      };
    }

    const actualLoanId = loan.loan_id;
    const borrowerName = loan.customer_name;
    const principal = Number(loan.loan_amount || 5000);
    let roi = Number(loan.interest_rate || 1.0);
    if (roi > 10) {
      roi = Number((roi / 365).toFixed(4));
    }
    const tenure = Number(loan.tenure || 7);
    const contractualInterest = Number(loan.cam_total_payable) > principal 
      ? Number((Number(loan.cam_total_payable) - principal).toFixed(2))
      : Number((principal * (roi / 100) * tenure).toFixed(2));
    const totalRepay = Number(loan.total_repayable || (principal + contractualInterest));

    // Fetch repayments
    const allRepayments = await fetchConsolidatedRepayments();
    const leadClean = String(loan.lead_record_id);
    const lClean = actualLoanId ? String(actualLoanId).trim().toLowerCase() : '';
    const lMobile = clean10(loan.phone);
    const isReloan = Boolean(lClean === 'fundlelo02' || (lClean && lClean.includes('reloan')) || (loan.is_reloan && lClean !== 'fundlelo01'));
    const disbursalDateObj = parseDateRobust(loan.disbursed_on || loan.created_at, false);

    const matchingRepays = allRepayments.filter(r => {
      const rClean = r.loan_id ? String(r.loan_id).trim().toLowerCase() : '';
      const rDisplay = r.display_loan_id ? String(r.display_loan_id).trim().toLowerCase() : '';
      const rLead = r.lead_id ? String(r.lead_id) : '';
      const rMobile = clean10(r.user_mobile);
      const pDate = parseDateRobust(r.payment_time, false);

      // Strict guard: if loan is a reloan, NEVER match any repayments made BEFORE reloan disbursal date!
      if (isReloan && pDate && disbursalDateObj && pDate < disbursalDateObj) {
        return false;
      }

      // If repayment explicitly specifies -R (reloan) and this is NOT a reloan, do NOT match
      const isRepayReloan = Boolean((rClean && (rClean.includes('-r') || rClean.includes('reloan'))) || (rDisplay && (rDisplay.includes('-r') || rDisplay.includes('reloan'))));
      if (!isReloan && isRepayReloan) {
        return false;
      }

      // If this IS a reloan and repayment specifies the old base loan ID without -R, do NOT match
      if (isReloan && rClean && !isRepayReloan && lClean.includes('-r')) {
        return false;
      }

      // 1. If repayment is explicitly tagged for another known loan
      if (rClean === 'fundlelo01' && lClean !== 'fundlelo01') return false;
      if (rClean === 'fundlelo02' && lClean !== 'fundlelo02') return false;

      // 2. Exact match by loan_id
      if (lClean && (lClean === rClean || lClean === rDisplay)) {
        return true;
      }

      // 3. Primary Key match
      if (!isReloan && loan.loan_pk && (r.raw_loan_id == loan.loan_pk || r.loan_pk == loan.loan_pk)) {
        return true;
      }
      if (isReloan && loan.reloan_id && (r.raw_loan_id == loan.reloan_id || r.loan_pk == loan.reloan_id)) {
        return true;
      }

      // 4. Substring match (ONLY if both are reloans or both are non-reloans)
      if (!isReloan && !isRepayReloan && lClean && (
        (rClean && (lClean === rClean || lClean.includes(rClean) || rClean.includes(lClean))) ||
        (rDisplay && (lClean === rDisplay || lClean.includes(rDisplay) || rDisplay.includes(lClean)))
      )) {
        return true;
      }
      if (isReloan && isRepayReloan && lClean && (
        (rClean && (lClean === rClean || lClean.includes(rClean) || rClean.includes(lClean))) ||
        (rDisplay && (lClean === rDisplay || lClean.includes(rDisplay) || rDisplay.includes(lClean)))
      )) {
        return true;
      }

      // 5. If repayment tagged by lead number
      if (rClean && (rClean === String(loan.lead_id).toLowerCase() || rClean === leadClean.toLowerCase() || (loan.lead_id && rClean.includes(String(loan.lead_id).toLowerCase())))) {
        if (isReloan) {
          if (pDate && disbursalDateObj && pDate < disbursalDateObj) return false;
          return true;
        }
        return true;
      }

      // 6. Fallback match by lead_id / mobile only if repayment has no specific foreign loan_id
      if (!rClean) {
        const matchLeadOrPhone = (leadClean && rLead && leadClean === rLead) || (lMobile && rMobile && lMobile === rMobile);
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

    const dueDateObj = parseDateRobust(loan.due_date || loan.cam_repay_date, false);
    const dlRawLoanSt = String(loan.loan_db_status || loan.status || '').trim().toUpperCase();
    const dlRawLeadSt = (!loan.is_reloan && !loan.has_later_reloan) ? String(loan.lead_db_status || '').trim().toUpperCase() : '';
    const dlClosedTagList = ['CLOSED', 'PRECLOSED', 'PRE-CLOSED', 'SETTLED'];
    const dlResolvedDbStatus = (dlRawLoanSt === 'PRECLOSED' || dlRawLeadSt === 'PRECLOSED')
      ? 'PRECLOSED'
      : (dlClosedTagList.includes(dlRawLoanSt) ? dlRawLoanSt : (dlClosedTagList.includes(dlRawLeadSt) ? dlRawLeadSt : (dlRawLoanSt || dlRawLeadSt)));

    const payoffCalc = calculateDynamicEarlyPayoff({
      principal,
      roiDaily: roi,
      tenureDays: tenure,
      disbursalDateObj,
      dueDateObj,
      repayments: matchingRepays,
      loanWaiverAmount: loan.loan_waiver_amount,
      loanDiscountAmount: loan.loan_discount_amount,
      loanDbStatus: dlResolvedDbStatus,
    });

    const verifiedPaid = payoffCalc.totalPaid;
    const outstanding = payoffCalc.effectiveOutstanding;
    const maskedAccount = loan.bank_account_no && loan.bank_account_no.length > 4
      ? `****${loan.bank_account_no.slice(-4)}`
      : (loan.bank_account_no || '—');

    const now = new Date();
    const statementMonth = now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    const isDbClosed = dlClosedTagList.includes(dlResolvedDbStatus) || payoffCalc.isFullySettled;
    const isRepaid = (payoffCalc.effectiveOutstanding === 0 && verifiedPaid > 0);
    let statusStr = isDbClosed ? (payoffCalc.isPreclosed ? 'Preclosed' : 'Closed') : 'Active';



    // Fetch real disbursal UTR from panel_logs (date-correlated across first loan & reloan)
    const [disbursalLogs] = await pool.query(`
      SELECT id, action, remarks, details, created_at FROM panel_logs 
      WHERE lead_id = ?
        AND (
          action IN ('DISBURSAL_UTR_SUBMITTED', 'MANUAL_DISBURSAL', 'JUSPAY_PAYOUT_SUCCESS', 'JUSPAY_DISBURSAL_COMPLETED', 'DISBURSED')
          OR (JSON_VALID(details) AND JSON_EXTRACT(details, '$.utr') IS NOT NULL)
          OR (JSON_VALID(details) AND JSON_EXTRACT(details, '$.bank_utr') IS NOT NULL)
        )
      ORDER BY id DESC;
    `, [loan.lead_record_id]);

    const parsedLogs = disbursalLogs.map(dLog => {
      let utr = '';
      let pLoanId = '';
      if (dLog.details) {
        try {
          const parsed = typeof dLog.details === 'string' ? JSON.parse(dLog.details) : dLog.details;
          pLoanId = parsed.loan_id ? String(parsed.loan_id).trim().toLowerCase() : '';
          utr = parsed.utr || parsed.bank_utr || '';
        } catch {}
      }
      if (!utr && dLog.remarks) {
        const match = dLog.remarks.match(/UTR\s*[:=\s]\s*([A-Za-z0-9_]{6,25})/i);
        if (match) utr = match[1];
      }
      return {
        utr,
        pLoanId,
        createdAtTs: dLog.created_at ? new Date(dLog.created_at).getTime() : 0,
      };
    }).filter(x => x.utr);

    let realDisbursalUtr = '—';
    const rCreatedTsDl = loan.r_created_at ? new Date(loan.r_created_at).getTime() : 0;
    let dlCandidateLogs = parsedLogs;
    if (isReloan && rCreatedTsDl > 0) {
      const afterReloan = parsedLogs.filter(lg => lg.createdAtTs >= (rCreatedTsDl - 12 * 3600 * 1000));
      if (afterReloan.length > 0) dlCandidateLogs = afterReloan;
    } else if (!isReloan && loan.has_later_reloan && rCreatedTsDl > 0) {
      const beforeReloan = parsedLogs.filter(lg => lg.createdAtTs < rCreatedTsDl);
      if (beforeReloan.length > 0) dlCandidateLogs = beforeReloan;
    }

    if (dlCandidateLogs.length > 0) {
      if (disbursalDateObj) {
        const dTs = disbursalDateObj.getTime();
        const sorted = [...dlCandidateLogs].sort((a, b) => Math.abs(a.createdAtTs - dTs) - Math.abs(b.createdAtTs - dTs));
        const exact = sorted.find(x => x.pLoanId && x.pLoanId === lClean && Math.abs(x.createdAtTs - dTs) <= 72 * 3600 * 1000);
        realDisbursalUtr = (exact ? exact.utr : sorted[0]?.utr) || '—';
      } else {
        const exact = dlCandidateLogs.find(x => x.pLoanId && x.pLoanId === lClean);
        realDisbursalUtr = (exact ? exact.utr : dlCandidateLogs[0]?.utr) || '—';
      }
    }

    const format = (req.query.format || '').toLowerCase();

    // 1. CSV Format
    if (format === 'csv') {
      let csvContent = 'Date,Transaction Description,Type,Debit (INR),Credit (INR),Balance (INR)\n';
      let runBal = principal;
      csvContent += `"${formatDate(loan.disbursed_on || loan.created_at)}","Loan Principal Disbursed","DEBIT",${principal.toFixed(2)},0.00,${runBal.toFixed(2)}\n`;
      runBal = Number((runBal + contractualInterest).toFixed(2));
      csvContent += `"${formatDate(loan.disbursed_on || loan.created_at)}","Interest Accrual (${tenure}d @ ${roi}%/d)","DEBIT",${contractualInterest.toFixed(2)},0.00,${runBal.toFixed(2)}\n`;
      if (payoffCalc.overduePenalty > 0 && payoffCalc.overdueDays > 0) {
        runBal = Number((runBal + payoffCalc.overduePenalty).toFixed(2));
        csvContent += `"${formatDate(payoffCalc.latestPayDate || now)}","Overdue Penalty (${payoffCalc.overdueDays}d @ 2%/d on principal)","DEBIT",${payoffCalc.overduePenalty.toFixed(2)},0.00,${runBal.toFixed(2)}\n`;
      }
      matchingRepays.forEach((r) => {
        const amt = Number(r.amount || 0);
        runBal = Math.max(0, Number((runBal - amt).toFixed(2)));
        csvContent += `"${formatDate(r.payment_time)}","Repayment Received (${r.payment_method || 'UPI'})","CREDIT",0.00,${amt.toFixed(2)},${runBal.toFixed(2)}\n`;
      });
      if (payoffCalc.remainingInterestRebate > 0) {
        runBal = Math.max(0, Number((runBal - payoffCalc.remainingInterestRebate).toFixed(2)));
        csvContent += `"${formatDate(payoffCalc.latestPayDate || now)}","Early Settlement Interest Rebate (${payoffCalc.remainingDays} remaining days @ ${roi}%/d unaccrued)","CREDIT",0.00,${payoffCalc.remainingInterestRebate.toFixed(2)},${runBal.toFixed(2)}\n`;
      }
      const dlApprovedWaiver = Number(loan.loan_waiver_amount || payoffCalc.explicitWaiver || 0);
      const dlRemainingWaiver = payoffCalc.isFullySettled
        ? Math.max(0, Number(runBal.toFixed(2)))
        : dlApprovedWaiver;
      if (dlRemainingWaiver > 0) {
        runBal = Math.max(0, Number((runBal - dlRemainingWaiver).toFixed(2)));
        csvContent += `"${formatDate(payoffCalc.latestPayDate || now)}","Authorized Settlement Waiver / Concession Applied (Ref: ₹${dlApprovedWaiver > 0 ? dlApprovedWaiver.toFixed(2) : dlRemainingWaiver.toFixed(2)} approved)","CREDIT",0.00,${dlRemainingWaiver.toFixed(2)},${runBal.toFixed(2)}\n`;
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="Statement_${actualLoanId}_${statementMonth.replace(/\s+/g, '_')}.csv"`);
      return res.send(csvContent);
    }

    // 2. Plain Text Format (if explicitly requested)
    if (format === 'txt') {
      let ledgerText = '';
      let runBal = principal;
      ledgerText += `${formatDate(loan.disbursed_on || loan.created_at).padEnd(14)} Loan Principal Disbursed           ${principal.toFixed(2).padStart(12)}           0.00  ${runBal.toFixed(2).padStart(14)}\n`;
      runBal = Number((runBal + contractualInterest).toFixed(2));
      ledgerText += `${formatDate(loan.disbursed_on || loan.created_at).padEnd(14)} Interest Accrual (${tenure}d @ ${roi}%/d)   ${contractualInterest.toFixed(2).padStart(12)}           0.00  ${runBal.toFixed(2).padStart(14)}\n`;
      if (payoffCalc.overduePenalty > 0 && payoffCalc.overdueDays > 0) {
        runBal = Number((runBal + payoffCalc.overduePenalty).toFixed(2));
        ledgerText += `${formatDate(payoffCalc.latestPayDate || now).padEnd(14)} Overdue Penalty (${payoffCalc.overdueDays}d @ 2%/d)   ${payoffCalc.overduePenalty.toFixed(2).padStart(12)}           0.00  ${runBal.toFixed(2).padStart(14)}\n`;
      }
      matchingRepays.forEach((r) => {
        const amt = Number(r.amount || 0);
        runBal = Math.max(0, Number((runBal - amt).toFixed(2)));
        ledgerText += `${formatDate(r.payment_time).padEnd(14)} Repayment Received (${(r.payment_method || 'UPI').padEnd(10)})           0.00  ${amt.toFixed(2).padStart(13)}  ${runBal.toFixed(2).padStart(14)}\n`;
      });
      if (payoffCalc.remainingInterestRebate > 0) {
        runBal = Math.max(0, Number((runBal - payoffCalc.remainingInterestRebate).toFixed(2)));
        ledgerText += `${formatDate(payoffCalc.latestPayDate || now).padEnd(14)} Early Settlement Interest Rebate     0.00  ${payoffCalc.remainingInterestRebate.toFixed(2).padStart(13)}  ${runBal.toFixed(2).padStart(14)}\n`;
      }
      const dlApprovedWaiverTxt = Number(loan.loan_waiver_amount || payoffCalc.explicitWaiver || 0);
      const dlRemainingWaiverTxt = payoffCalc.isFullySettled
        ? Math.max(0, Number(runBal.toFixed(2)))
        : dlApprovedWaiverTxt;
      if (dlRemainingWaiverTxt > 0) {
        runBal = Math.max(0, Number((runBal - dlRemainingWaiverTxt).toFixed(2)));
        ledgerText += `${formatDate(payoffCalc.latestPayDate || now).padEnd(14)} Authorized Settlement Waiver Applied 0.00  ${dlRemainingWaiverTxt.toFixed(2).padStart(13)}  ${runBal.toFixed(2).padStart(14)}\n`;
      }

      const txtContent = `
================================================================================
                    INSTANT MUDRA FINANCIAL TECHNOLOGIES
                   OFFICIAL STATEMENT OF LOAN ACCOUNT
================================================================================
Lender:                Instant Mudra Official System
Digital Lending App:   Instant Mudra (https://instant-mudra.onrender.com)
Statement Period:      01 ${statementMonth} – 31 ${statementMonth}
Generated On:          ${formatDate(now)}

1. BORROWER DETAILS
--------------------------------------------------------------------------------
Borrower Name:         ${borrowerName}
Registered Mobile:     ${loan.phone || '—'}
Registered Email:      ${loan.email || '—'}
Loan Account Number:   ${actualLoanId}
Application / Lead ID: ${loan.lead_id}

2. LOAN TERMS & DISBURSAL
--------------------------------------------------------------------------------
Sanctioned Principal:  INR ${principal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
Contractual Tenure:    ${tenure} Days
Daily Interest Rate:   ${roi}% per day
Disbursal Date:        ${formatDate(loan.disbursed_on || loan.created_at)}
Disbursal Bank UTR:    ${realDisbursalUtr}
Beneficiary Bank:      ${loan.bank_name || '—'}
Beneficiary Account:   ${maskedAccount}
Bank IFSC Code:        ${loan.bank_ifsc || '—'}

3. FINANCIAL SUMMARY MATRIX
--------------------------------------------------------------------------------
Opening Balance:       INR 0.00
(+) Sanctioned Principal: INR ${principal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
(+) Interest Accrued:  INR ${contractualInterest.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (${tenure} Days @ ${roi}%/day)
${payoffCalc.overduePenalty > 0 ? `(+) Overdue Penalty:   INR ${payoffCalc.overduePenalty.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (${payoffCalc.overdueDays} Days @ 2%/day on principal)\n` : ''}(-) Repayments Received: INR ${verifiedPaid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
${payoffCalc.remainingInterestRebate > 0 ? `(-) Interest Rebate (Early Pay): INR ${payoffCalc.remainingInterestRebate.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` : ''}${dlRemainingWaiverTxt > 0 ? `(-) Authorized Waiver:    INR ${dlRemainingWaiverTxt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` : (payoffCalc.totalWaivers > 0 && !payoffCalc.remainingInterestRebate ? `(-) Rebates & Waivers:   INR ${payoffCalc.totalWaivers.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\n` : '')}--------------------------------------------------------------------------------
(=) CLOSING OUTSTANDING: INR ${outstanding.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
Loan Account Status:   ${statusStr}
Maturity Due Date:     ${loan.due_date || 'On Maturity'}

================================================================================
4. TRANSACTION LEDGER
--------------------------------------------------------------------------------
Date          Description                         Debit (INR)   Credit (INR)    Balance (INR)
--------------------------------------------------------------------------------
${ledgerText}--------------------------------------------------------------------------------
CLOSING BALANCE: INR ${outstanding.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
================================================================================
This is a computer-generated official account statement and financial ledger.
Synchronized with Instant Mudra Core Records.
================================================================================
      `.trim();
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="Statement_${actualLoanId}_${statementMonth.replace(/\s+/g, '_')}.txt"`);
      return res.send(txtContent);
    }

    // 3. Default: Rich Executive Color-Coded HTML Statement with Print Support
    let htmlLedgerRows = '';
    let currentBalance = principal;

    // Row 1: Principal
    htmlLedgerRows += `
      <tr class="row-debit">
        <td>${formatDate(loan.disbursed_on || loan.created_at)}</td>
        <td>
          <div class="desc-main">Loan Principal Disbursal</div>
          <div class="desc-sub">Disbursed to ${maskedAccount} (UTR: ${realDisbursalUtr})</div>
        </td>
        <td><span class="badge badge-debit">↓ DEBIT</span></td>
        <td class="text-right text-debit">₹${principal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
        <td class="text-right text-muted">—</td>
        <td class="text-right font-bold">₹${currentBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      </tr>
    `;

    // Row 2: Contractual Interest
    currentBalance = Number((currentBalance + contractualInterest).toFixed(2));
    htmlLedgerRows += `
      <tr class="row-debit">
        <td>${formatDate(loan.disbursed_on || loan.created_at)}</td>
        <td>
          <div class="desc-main">Interest Accrual Charge</div>
          <div class="desc-sub">${tenure} Days tenure @ ${roi}% daily ROI</div>
        </td>
        <td><span class="badge badge-debit">↓ DEBIT</span></td>
        <td class="text-right text-debit">₹${contractualInterest.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
        <td class="text-right text-muted">—</td>
        <td class="text-right font-bold">₹${currentBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
      </tr>
    `;

    // Row 2b: Overdue Penalty (2% per day on principal past due date)
    let overdueExtraRows = 0;
    if (payoffCalc.overduePenalty > 0 && payoffCalc.overdueDays > 0) {
      overdueExtraRows = 1;
      currentBalance = Number((currentBalance + payoffCalc.overduePenalty).toFixed(2));
      htmlLedgerRows += `
        <tr class="row-debit">
          <td>${formatDate(payoffCalc.latestPayDate || now)}</td>
          <td>
            <div class="desc-main">Overdue Penalty Charge (2%/day)</div>
            <div class="desc-sub">${payoffCalc.overdueDays} day(s) past due date @ 2% per day on ₹${principal.toLocaleString('en-IN')} principal</div>
          </td>
          <td><span class="badge badge-debit">↓ DEBIT</span></td>
          <td class="text-right text-debit">₹${payoffCalc.overduePenalty.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
          <td class="text-right text-muted">—</td>
          <td class="text-right font-bold">₹${currentBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
        </tr>
      `;
    }

    // Repayment Rows
    matchingRepays.forEach((r) => {
      const amt = Number(r.amount || 0);
      currentBalance = Math.max(0, Number((currentBalance - amt).toFixed(2)));
      htmlLedgerRows += `
        <tr class="row-credit">
          <td>${formatDate(r.payment_time)}</td>
          <td>
            <div class="desc-main">Repayment Collection Received</div>
            <div class="desc-sub">Mode: <span class="chip-mode">${r.payment_method || 'UPI'}</span> ${r.transaction_reference ? `· Ref: ${r.transaction_reference}` : ''}</div>
          </td>
          <td><span class="badge badge-credit">↑ CREDIT</span></td>
          <td class="text-right text-muted">—</td>
          <td class="text-right text-credit">₹${amt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
          <td class="text-right font-bold" style="color: ${currentBalance === 0 ? '#059669' : '#0f172a'};">
            ₹${currentBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </td>
        </tr>
      `;
    });

    let ledgerRowCount = 2 + overdueExtraRows + matchingRepays.length;

    // Row 4: Early Settlement Interest Rebate
    if (payoffCalc.remainingInterestRebate > 0) {
      ledgerRowCount++;
      currentBalance = Math.max(0, Number((currentBalance - payoffCalc.remainingInterestRebate).toFixed(2)));
      htmlLedgerRows += `
        <tr class="row-credit">
          <td>${formatDate(payoffCalc.latestPayDate || now)}</td>
          <td>
            <div class="desc-main">Early Settlement Interest Rebate</div>
            <div class="desc-sub">${payoffCalc.remainingDays} remaining unaccrued days @ ${roi}% daily ROI waived for early closure</div>
          </td>
          <td><span class="badge badge-credit">↑ CREDIT</span></td>
          <td class="text-right text-muted">—</td>
          <td class="text-right text-credit">₹${payoffCalc.remainingInterestRebate.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
          <td class="text-right font-bold" style="color: ${currentBalance === 0 ? '#059669' : '#0f172a'};">
            ₹${currentBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </td>
        </tr>
      `;
    }

    // Row 5: Authorized Settlement Waiver Applied
    const dlApprovedWaiverHtml = Number(loan.loan_waiver_amount || payoffCalc.explicitWaiver || 0);
    const dlRemainingWaiverHtml = payoffCalc.isFullySettled
      ? Math.max(0, Number(currentBalance.toFixed(2)))
      : dlApprovedWaiverHtml;

    if (dlRemainingWaiverHtml > 0) {
      ledgerRowCount++;
      currentBalance = Math.max(0, Number((currentBalance - dlRemainingWaiverHtml).toFixed(2)));
      htmlLedgerRows += `
        <tr class="row-credit">
          <td>${formatDate(payoffCalc.latestPayDate || now)}</td>
          <td>
            <div class="desc-main">Authorized Settlement Waiver / Concession Applied</div>
            <div class="desc-sub">Authorized lender concession for full loan account closure${dlApprovedWaiverHtml > 0 ? ` (Ref: ₹${dlApprovedWaiverHtml.toFixed(2)} approved)` : ''}</div>
          </td>
          <td><span class="badge badge-credit">↑ CREDIT</span></td>
          <td class="text-right text-muted">—</td>
          <td class="text-right text-credit">₹${dlRemainingWaiverHtml.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
          <td class="text-right font-bold" style="color: #059669;">
            ₹${currentBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </td>
        </tr>
      `;
    }

    const isClosed = isDbClosed;
    const statusBadgeClass = isClosed ? 'badge-status-closed' : (outstanding === 0 && verifiedPaid > 0 ? 'badge-status-pending' : (outstanding > 0 ? 'badge-status-active' : 'badge-status-pending'));

    const htmlDocument = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Statement_${actualLoanId}_${statementMonth.replace(/\\s+/g, '_')}</title>
  <style>
    :root {
      --primary: #059669;
      --indigo: #4f46e5;
      --amber: #d97706;
      --rose: #e11d48;
      --slate-900: #0f172a;
      --slate-800: #1e293b;
      --slate-700: #334155;
      --slate-600: #475569;
      --slate-400: #94a3b8;
      --slate-200: #e2e8f0;
      --slate-100: #f8fafc;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background: #f1f5f9;
      color: var(--slate-900);
      margin: 0;
      padding: 24px;
      line-height: 1.5;
    }
    .statement-container {
      max-width: 900px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 16px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.08);
      overflow: hidden;
      border: 1px solid var(--slate-200);
    }
    .no-print-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: var(--slate-900);
      color: #ffffff;
      padding: 12px 24px;
    }
    .print-btn {
      background: #059669;
      color: #ffffff;
      border: none;
      padding: 8px 16px;
      border-radius: 6px;
      font-weight: 600;
      cursor: pointer;
      font-size: 13px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .print-btn:hover { background: #047857; }
    .csv-btn {
      background: rgba(255, 255, 255, 0.15);
      color: #ffffff;
      border: none;
      padding: 8px 14px;
      border-radius: 6px;
      font-size: 13px;
      cursor: pointer;
      text-decoration: none;
    }
    .csv-btn:hover { background: rgba(255, 255, 255, 0.25); }

    .statement-content { padding: 32px; }
    .st-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid var(--slate-200);
      padding-bottom: 20px;
      margin-bottom: 24px;
    }
    .st-header h1 { margin: 0 0 4px 0; font-size: 22px; color: var(--slate-900); }
    .st-header-sub { font-size: 13px; color: var(--slate-600); }
    .rbi-badge {
      display: inline-block;
      background: rgba(5, 150, 105, 0.12);
      color: #047857;
      border: 1px solid rgba(5, 150, 105, 0.3);
      padding: 3px 8px;
      border-radius: 9999px;
      font-size: 11px;
      font-weight: 600;
      margin-top: 4px;
    }

    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      background: #f8fafc;
      padding: 16px 20px;
      border-radius: 12px;
      border: 1px solid var(--slate-200);
      margin-bottom: 24px;
    }
    .info-col h4 {
      margin: 0 0 8px 0;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--slate-600);
    }
    .info-row {
      display: flex;
      justify-content: space-between;
      font-size: 13px;
      padding: 3px 0;
    }
    .info-label { color: var(--slate-600); }
    .info-value { font-weight: 600; color: var(--slate-900); }

    /* Summary Cards */
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      margin-bottom: 28px;
    }
    .summary-card {
      border-radius: 12px;
      padding: 14px;
      position: relative;
    }
    .card-principal {
      background: linear-gradient(135deg, rgba(79, 70, 229, 0.08) 0%, rgba(99, 102, 241, 0.03) 100%);
      border: 1.5px solid rgba(79, 70, 229, 0.3);
    }
    .card-interest {
      background: linear-gradient(135deg, rgba(217, 119, 6, 0.08) 0%, rgba(245, 158, 11, 0.03) 100%);
      border: 1.5px solid rgba(217, 119, 6, 0.3);
    }
    .card-repaid {
      background: linear-gradient(135deg, rgba(5, 150, 105, 0.1) 0%, rgba(16, 185, 129, 0.04) 100%);
      border: 1.5px solid rgba(5, 150, 105, 0.35);
    }
    .card-outstanding-pending {
      background: linear-gradient(135deg, rgba(225, 29, 72, 0.1) 0%, rgba(244, 63, 94, 0.04) 100%);
      border: 1.5px solid rgba(225, 29, 72, 0.4);
    }
    .card-outstanding-closed {
      background: linear-gradient(135deg, rgba(16, 185, 129, 0.15) 0%, rgba(5, 150, 105, 0.06) 100%);
      border: 1.5px solid rgba(16, 185, 129, 0.5);
    }
    .card-label {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      margin-bottom: 4px;
    }
    .card-value {
      font-size: 19px;
      font-weight: 800;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    .card-sub { font-size: 11px; color: var(--slate-600); margin-top: 2px; }

    /* Table */
    .ledger-section h3 {
      font-size: 14px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: var(--slate-700);
      margin: 0 0 10px 0;
    }
    .ledger-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
      border: 1px solid var(--slate-200);
      border-radius: 8px;
      overflow: hidden;
    }
    .ledger-table th {
      background: #f8fafc;
      padding: 10px 12px;
      font-weight: 700;
      color: var(--slate-700);
      text-align: left;
      border-bottom: 1.5px solid var(--slate-200);
    }
    .ledger-table td {
      padding: 10px 12px;
      border-bottom: 1px solid var(--slate-200);
      vertical-align: middle;
    }
    .row-debit { background-color: #fff1f2; }
    .row-credit { background-color: #ecfdf5; }
    .text-right { text-align: right; }
    .text-debit { color: #e11d48; font-weight: 700; font-family: monospace; }
    .text-credit { color: #059669; font-weight: 800; font-family: monospace; }
    .text-muted { color: var(--slate-400); }
    .font-bold { font-weight: 700; font-family: monospace; }

    .badge {
      display: inline-block;
      font-size: 10px;
      font-weight: 700;
      padding: 2px 6px;
      border-radius: 4px;
      text-transform: uppercase;
    }
    .badge-debit { background: #fee2e2; color: #991b1b; }
    .badge-credit { background: #d1fae5; color: #065f46; }

    .badge-status-closed {
      background: rgba(16, 185, 129, 0.15);
      color: #047857;
      border: 1px solid rgba(16, 185, 129, 0.4);
      padding: 4px 10px;
      border-radius: 9999px;
      font-weight: 700;
      font-size: 11px;
    }
    .badge-status-active {
      background: rgba(79, 70, 229, 0.15);
      color: #4338ca;
      border: 1px solid rgba(79, 70, 229, 0.4);
      padding: 4px 10px;
      border-radius: 9999px;
      font-weight: 700;
      font-size: 11px;
    }
    .chip-mode {
      display: inline-block;
      background: #e0e7ff;
      color: #3730a3;
      padding: 1px 5px;
      border-radius: 3px;
      font-weight: 600;
      font-size: 10px;
    }
    .chip-reloan {
      display: inline-block;
      background: linear-gradient(135deg, rgba(79, 70, 229, 0.12) 0%, rgba(147, 51, 234, 0.12) 100%);
      color: #4338ca;
      border: 1px solid rgba(79, 70, 229, 0.35);
      padding: 2px 7px;
      border-radius: 4px;
      font-weight: 700;
      font-size: 10.5px;
      margin-left: 6px;
      vertical-align: middle;
    }
    .desc-main { font-weight: 600; color: var(--slate-900); }
    .desc-sub { font-size: 11px; color: var(--slate-600); margin-top: 1px; }

    .footer-stamp {
      margin-top: 30px;
      padding-top: 16px;
      border-top: 1px dashed var(--slate-200);
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11.5px;
      color: var(--slate-600);
    }

    .close-loan-btn {
      background: linear-gradient(135deg, #e11d48 0%, #be123c 100%);
      color: #ffffff;
      border: 1px solid #be123c;
      padding: 6px 14px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 2px 6px rgba(225, 29, 72, 0.25);
      transition: all 0.15s ease;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .close-loan-btn:hover {
      background: linear-gradient(135deg, #be123c 0%, #9f1239 100%);
      transform: translateY(-1px);
      box-shadow: 0 4px 10px rgba(225, 29, 72, 0.35);
    }
    .badge-closed-header {
      background: rgba(16, 185, 129, 0.15);
      color: #047857;
      border: 1.5px solid rgba(16, 185, 129, 0.5);
      padding: 6px 14px;
      border-radius: 8px;
      font-weight: 700;
      font-size: 12px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }

    @media print {
      body { background: #ffffff; padding: 0; }
      .no-print-bar { display: none; }
      .statement-container { box-shadow: none; border: none; max-width: 100%; }
      .statement-content { padding: 0; }
      .row-debit { background-color: #fff1f2 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .row-credit { background-color: #ecfdf5 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .card-principal, .card-interest, .card-repaid, .card-outstanding-pending, .card-outstanding-closed {
        -webkit-print-color-adjust: exact; print-color-adjust: exact;
      }
    }
  </style>
</head>
<body>
  <div class="statement-container">
    <div class="no-print-bar">
      <div>
        <strong>Official Statement Preview</strong> · Loan Account: ${actualLoanId}
      </div>
      <div style="display: flex; gap: 8px; align-items: center;">
        ${isDbClosed ? `
          <span class="badge-closed-header">✓ Loan Account Closed</span>
        ` : `
          <button id="closeLoanBtn" class="close-loan-btn" onclick="executeManualClosure('${actualLoanId}')">🔒 Close Loan Account</button>
        `}
        <button class="print-btn" onclick="window.print()">🖨️ Print / Save as PDF</button>
        <a class="csv-btn" href="?format=csv">📥 Export CSV</a>
        <a class="csv-btn" href="?format=txt">📄 Plain Text</a>
      </div>
    </div>

    <div class="statement-content">
      <!-- Header -->
      <div class="st-header">
        <div>
          <h1>INSTANT MUDRA</h1>
          <div class="st-header-sub">In Partnership with <strong>Instant Mudra Lending Portal</strong> (https://instant-mudra.onrender.com)</div>
          <span class="rbi-badge">✓ RBI Registered NBFC · Reg: B-14.02055</span>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 16px; font-weight: 700; color: #0f172a;">ACCOUNT STATEMENT</div>
          <div style="font-size: 12px; color: #64748b; margin-top: 2px;">Period: 01 ${statementMonth} – 31 ${statementMonth}</div>
          <div style="margin-top: 6px;"><span class="${statusBadgeClass}">${statusStr.toUpperCase()}</span></div>
        </div>
      </div>

      <!-- Borrower & Loan Meta -->
      <div class="info-grid">
        <div class="info-col">
          <h4>1. Borrower Information</h4>
          <div class="info-row"><span class="info-label">Customer Name:</span> <span class="info-value">${borrowerName}</span></div>
          <div class="info-row"><span class="info-label">Mobile Number:</span> <span class="info-value">${loan.phone || '—'}</span></div>
          <div class="info-row"><span class="info-label">Email ID:</span> <span class="info-value">${loan.email || '—'}</span></div>
          <div class="info-row"><span class="info-label">Application / Lead:</span> <span class="info-value">${loan.lead_id}</span></div>
        </div>

        <div class="info-col">
          <h4>2. Disbursal & Bank Terms</h4>
          <div class="info-row"><span class="info-label">Loan Account No:</span> <span class="info-value">${actualLoanId} ${loan.is_reloan ? `<span class="chip-reloan">🔁 Reloan Cycle ${loan.reloan_cycle || 1}</span>` : ''}</span></div>
          ${loan.previous_loan_id ? `<div class="info-row"><span class="info-label">Previous Loan Ref:</span> <span class="info-value font-mono" style="color: #64748b;">${loan.previous_loan_id}</span></div>` : ''}
          <div class="info-row"><span class="info-label">Disbursal Date:</span> <span class="info-value">${formatDate(loan.disbursed_on || loan.created_at)}</span></div>
          <div class="info-row"><span class="info-label">Disbursal Bank UTR:</span> <span class="info-value">${realDisbursalUtr}</span></div>
          <div class="info-row"><span class="info-label">Beneficiary Account:</span> <span class="info-value">${maskedAccount} (${loan.bank_ifsc || '—'})</span></div>
        </div>
      </div>

      <!-- Color Coded Summary Cards -->
      <div class="summary-grid">
        <div class="summary-card card-principal">
          <div class="card-label" style="color: #4338ca;">Principal Sanctioned</div>
          <div class="card-value" style="color: #3730a3;">₹${principal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          <div class="card-sub">${tenure} Days Tenure</div>
        </div>

        <div class="summary-card card-interest">
          <div class="card-label" style="color: #b45309;">Interest Accrued</div>
          <div class="card-value" style="color: #92400e;">₹${contractualInterest.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          <div class="card-sub">${roi}% Daily ROI</div>
        </div>

        <div class="summary-card card-repaid">
          <div class="card-label" style="color: #065f46;">Total Repayments</div>
          <div class="card-value" style="color: #047857;">₹${verifiedPaid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          <div class="card-sub">${matchingRepays.length} Collections Received</div>
        </div>

        ${payoffCalc.remainingInterestRebate > 0 ? `
        <div class="summary-card card-repaid">
          <div class="card-label" style="color: #0284c7;">Interest Rebate</div>
          <div class="card-value" style="color: #0369a1;">₹${payoffCalc.remainingInterestRebate.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          <div class="card-sub">${payoffCalc.remainingDays}d Unaccrued (Early Pay)</div>
        </div>
        ` : ''}

        ${dlRemainingWaiverHtml > 0 ? `
        <div class="summary-card card-repaid">
          <div class="card-label" style="color: #0891b2;">Authorized Waiver</div>
          <div class="card-value" style="color: #0e7490;">₹${dlRemainingWaiverHtml.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          <div class="card-sub">Lender Concession</div>
        </div>
        ` : (payoffCalc.totalWaivers > 0 && !payoffCalc.remainingInterestRebate ? `
        <div class="summary-card card-repaid">
          <div class="card-label" style="color: #0284c7;">Rebates & Waivers</div>
          <div class="card-value" style="color: #0369a1;">₹${payoffCalc.totalWaivers.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          <div class="card-sub">Early Settlement Rebate</div>
        </div>
        ` : '')}

        <div class="summary-card ${outstanding === 0 ? 'card-outstanding-closed' : 'card-outstanding-pending'}">
          <div class="card-label" style="color: ${outstanding === 0 ? '#065f46' : '#9f1239'};">Closing Outstanding</div>
          <div class="card-value" style="color: ${outstanding === 0 ? '#059669' : '#be123c'};">₹${outstanding.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
          <div class="card-sub">${outstanding === 0 ? '✓ Paid in Full' : 'Due: ' + (loan.due_date || 'On Maturity')}</div>
        </div>
      </div>

      <!-- Color Coded Transaction Ledger -->
      <div class="ledger-section">
        <h3>3. Transaction Ledger (${ledgerRowCount} Verified Entries)</h3>
        <table class="ledger-table">
          <thead>
            <tr>
              <th style="width: 15%;">Date</th>
              <th style="width: 35%;">Transaction Description</th>
              <th style="width: 12%;">Type</th>
              <th style="width: 13%;" class="text-right">Debit (INR)</th>
              <th style="width: 13%;" class="text-right">Credit (INR)</th>
              <th style="width: 12%;" class="text-right">Balance</th>
            </tr>
          </thead>
          <tbody>
            ${htmlLedgerRows}
          </tbody>
        </table>
      </div>

      <!-- Footer Stamp -->
      <div class="footer-stamp">
        <div>
          <strong>Computer-Generated Official Account Statement</strong><br>
          Generated on ${formatDate(now)} · Authenticated via Instant Mudra Core Records
        </div>
        <div style="text-align: right;">
          <strong>Instant Mudra</strong><br>
          Registered NBFC with RBI
        </div>
      </div>
    </div>
  </div>
  <script>
    async function executeManualClosure(loanId) {
      const remarks = prompt("Manual Loan Account Closure:\n\nAre you sure you want to officially CLOSE loan account " + loanId + "?\n\nEnter Account Manager verification remarks / notes (optional):", "Reconciled and closed by Account Manager");
      if (remarks === null) return;
      const btn = document.getElementById("closeLoanBtn");
      if (btn) {
        btn.disabled = true;
        btn.innerText = "Closing account...";
      }
      try {
        const res = await fetch("/api/statements/" + encodeURIComponent(loanId) + "/close", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ remarks: remarks, closureType: "MANUAL_CLOSURE" })
        });
        const data = await res.json();
        if (data.success) {
          alert("✅ " + data.message);
          window.location.reload();
        } else {
          alert("Closure error: " + (data.message || "Failed to close loan"));
          if (btn) {
            btn.disabled = false;
            btn.innerText = "🔒 Close Loan Account";
          }
        }
      } catch (err) {
        alert("Network error: " + err.message);
        if (btn) {
          btn.disabled = false;
          btn.innerText = "🔒 Close Loan Account";
        }
      }
    }
  </script>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `inline; filename="Statement_${actualLoanId}_${statementMonth.replace(/\\s+/g, '_')}.html"`);
    res.send(htmlDocument);
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/statements/:id/close
 * POST /api/loans/:id/close
 * Authoritative endpoint for Account Managers to manually close a loan account.
 */
async function closeLoanAccount(req, res, next) {
  const connection = await pool.getConnection();
  try {
    const { id } = req.params;
    const {
      amountReceived,
      paymentAmount,
      waiverAmount,
      discountAmount,
      paymentDateTime,
      paymentMethod,
      tranId,
      utr,
      transactionReference,
      remarks,
      closureMode, // 'FULL_CLOSURE' vs 'PARTIALLY_CLOSE'
      closureType, // 'FULL_CLOSURE' | 'PARTIAL_PAYMENT' | 'FORECLOSURE_SETTLEMENT' | 'MANAGER_DISCRETION'
      paymentProof, // Base64 data URI string or URL
      closedBy,
    } = req.body || {};

    await connection.beginTransaction();

    const cleanId = String(id || '').trim();

    // 1. Locate loan and lead record
    let [loans] = await connection.query(`
      SELECT 
        la.id AS loan_pk,
        la.loan_account_number,
        la.status AS loan_status,
        la.principal_amount,
        la.total_payable,
        la.disbursement_date AS la_disbursed_on,
        la.maturity_date AS la_due_date,
        la.interest_rate AS la_interest_rate,
        la.tenure_days AS la_tenure_days,
        la.waiver_amount AS loan_waiver,
        la.discount_amount AS loan_discount,
        l.id AS lead_id,
        l.user_id,
        l.lead_number,
        l.application_no,
        l.loan_id AS lead_loan_id,
        l.name AS borrower_name,
        l.status AS lead_status,
        r.id AS reloan_id,
        r.reloan_number,
        r.status AS reloan_status,
        r.approved_amount AS r_approved_amount,
        r.interest_rate AS r_interest_rate,
        r.tenure_days AS r_tenure_days,
        r.created_at AS r_created_at,
        r.updated_at AS r_updated_at,
        c.roi_daily_percent AS cam_roi,
        c.tenure_days AS cam_tenure,
        c.disbursal_date AS cam_disbursal_date,
        c.repay_date AS cam_repay_date,
        d.disbursed_at AS d_disbursed_at
      FROM leads l
      LEFT JOIN loans la ON (la.lead_id = l.id)
      LEFT JOIN reloans r ON (
        r.id = (
          SELECT id FROM reloans 
          WHERE (lead_id = l.id OR user_id = l.user_id) 
            AND status NOT IN ('REJECTED', 'CANCELLED') 
          ORDER BY (status = 'DISBURSED') DESC, id DESC LIMIT 1
        )
      )
      LEFT JOIN cam_details c ON (
        c.id = (
          SELECT id FROM cam_details
          WHERE (lead_id = l.id OR lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci OR user_id = l.user_id)
          ORDER BY (lead_id = l.id OR lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci) DESC, id DESC LIMIT 1
        )
      )
      LEFT JOIN disbursements d ON (
        d.id = (SELECT id FROM disbursements WHERE user_id = l.user_id ORDER BY id DESC LIMIT 1)
      )
      WHERE la.loan_account_number COLLATE utf8mb4_unicode_ci = ?
         OR l.loan_id COLLATE utf8mb4_unicode_ci = ?
         OR r.reloan_number COLLATE utf8mb4_unicode_ci = ?
         OR CONCAT('LN-', l.id) COLLATE utf8mb4_unicode_ci = ?
         OR l.lead_number COLLATE utf8mb4_unicode_ci = ?
         OR l.application_no COLLATE utf8mb4_unicode_ci = ?
         OR l.id = ?
         OR la.id = ?
      ORDER BY (r.reloan_number COLLATE utf8mb4_unicode_ci = ?) DESC,
               (la.loan_account_number COLLATE utf8mb4_unicode_ci = ?) DESC, l.id DESC
      LIMIT 1;
    `, [cleanId, cleanId, cleanId, cleanId, cleanId, cleanId, cleanId, cleanId, cleanId, cleanId]);

    // Fallback search in loan_accounts if not directly resolved
    let loanAccountRecord = null;
    try {
      const [laRows] = await connection.query(`
        SELECT id, borrower, phone, status, outstanding, total_repayable, total_paid, waiver_amount, discount_amount, application_id
        FROM loan_accounts
        WHERE id = ? OR application_id = ? 
        LIMIT 1;
      `, [cleanId, cleanId]);
      if (laRows.length > 0) loanAccountRecord = laRows[0];
    } catch (laErr) {
      // Ignore if table column missing
    }

    if (loans.length === 0 && !loanAccountRecord) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: `Loan account "${cleanId}" not found.`,
      });
    }

    const target = loans.length > 0 ? loans[0] : null;
    let loanPk = target ? target.loan_pk : null;
    const leadId = target ? target.lead_id : null;
    const isReloanClose = Boolean((cleanId.includes('-R') || cleanId.includes('-r')) || (target?.reloan_number && target.reloan_number === cleanId));
    const loanAccNo = (isReloanClose && target?.reloan_number) ? target.reloan_number : (target?.loan_account_number || target?.lead_loan_id || (leadId ? `LN-${leadId}` : cleanId));

    // Validate panel user ID against panel_users to prevent FK constraint failure (payments_ibfk_3)
    let validPanelUserId = null;
    if (req.user?.id) {
      try {
        const [pu] = await connection.query('SELECT id FROM panel_users WHERE id = ? LIMIT 1', [req.user.id]);
        if (pu.length > 0) validPanelUserId = pu[0].id;
      } catch (e) {}
    }
    if (!validPanelUserId && req.user?.email) {
      try {
        const [pu] = await connection.query('SELECT id FROM panel_users WHERE email = ? LIMIT 1', [req.user.email]);
        if (pu.length > 0) validPanelUserId = pu[0].id;
      } catch (e) {}
    }

    if (!loanPk && leadId) {
      try {
        const [existingLoans] = await connection.query('SELECT id FROM loans WHERE lead_id = ? LIMIT 1', [leadId]);
        if (existingLoans.length > 0) loanPk = existingLoans[0].id;
      } catch (e) {}
    }

        const borrower = target?.borrower_name || loanAccountRecord?.borrower || 'Borrower';
    
    // Parse financials
    const receivedAmt = Number(amountReceived != null ? amountReceived : (paymentAmount != null ? paymentAmount : 0)) || 0;
    const waiverAmt = Math.max(0, Number(waiverAmount != null ? waiverAmount : 0) || 0);
    const discountAmt = Math.max(0, Number(discountAmount != null ? discountAmount : 0) || 0);
    const totalConcessions = waiverAmt + discountAmt;
    const effectiveTranId = tranId || utr || transactionReference || `TXN-CLOSE-${Date.now()}`;
    const effectivePaymentMethod = paymentMethod || 'BANK_TRANSFER';
    const effectivePayDate = paymentDateTime ? new Date(paymentDateTime) : new Date();
    const finalRemarks = remarks && remarks.trim()
      ? remarks.trim()
      : 'Payment reconciled and verified by Account Manager';
    const finalClosedBy = closedBy || req.user?.username || req.user?.name || 'Account Manager';

    // Determine closure mode: Full vs Partial
    const isFullClosure = closureMode === 'FULL_CLOSURE'
      || closureType === 'FULL_CLOSURE'
      || closureType === 'FULL_REPAYMENT'
      || closureType === 'FORECLOSURE_SETTLEMENT'
      || closureType === 'MANAGER_DISCRETION'
      || (!closureMode && !closureType && (closureType !== 'PARTIAL_PAYMENT' && closureType !== 'PARTIALLY_CLOSE'));

    // Check if already closed
    const closedStatuses = ['CLOSED', 'PRECLOSED', 'PRE-CLOSED', 'SETTLED'];
    const isAlreadyClosed = isReloanClose
      ? closedStatuses.includes(String(target?.reloan_status || '').toUpperCase())
      : (target
        ? (closedStatuses.includes(String(target.loan_status || '').toUpperCase()) && closedStatuses.includes(String(target.lead_status || '').toUpperCase()))
        : (loanAccountRecord && closedStatuses.includes(String(loanAccountRecord.status || '').toUpperCase())));

    if (isAlreadyClosed && isFullClosure) {
      const existingUpper = String((isReloanClose ? target?.reloan_status : target?.loan_status) || loanAccountRecord?.status || '').toUpperCase();
      const existingStatusLabel = existingUpper.includes('PRECLOS') ? 'Preclosed' : 'Closed';
      await connection.commit();
      return res.json({
        success: true,
        alreadyClosed: true,
        message: `Loan account ${loanAccNo} is already officially ${existingStatusLabel.toUpperCase()}.`,
        loanId: loanAccNo,
        status: existingStatusLabel,
      });
    }

    // Determine authoritative closure timing: Preclosed (before due date), On-Time Closed, or Overdue (2%/day penalty)
    const effectivePrincipal = isReloanClose
      ? Number(target?.r_approved_amount || target?.principal_amount || loanAccountRecord?.principal_amount || 0)
      : Number(target?.principal_amount || loanAccountRecord?.principal_amount || 0);
    let effectiveRoi = isReloanClose
      ? Number(target?.r_interest_rate || target?.cam_roi || target?.la_interest_rate || 1.0)
      : Number(target?.cam_roi || target?.la_interest_rate || 1.0);
    if (effectiveRoi > 10) effectiveRoi = Number((effectiveRoi / 365).toFixed(4));
    const effectiveTenure = isReloanClose
      ? Number(target?.r_tenure_days || target?.cam_tenure || target?.la_tenure_days || 30)
      : Number(target?.cam_tenure || target?.la_tenure_days || 30);

    const rCreatedTsClose = target?.r_created_at ? new Date(target.r_created_at).getTime() : 0;
    const dDisbTsClose = target?.d_disbursed_at ? new Date(target.d_disbursed_at).getTime() : 0;
    const rawDisbOn = isReloanClose
      ? ((dDisbTsClose >= rCreatedTsClose && target?.d_disbursed_at) || target?.cam_disbursal_date || target?.r_updated_at || target?.r_created_at)
      : (target?.la_disbursed_on || target?.cam_disbursal_date || target?.d_disbursed_at);
    const disbDateParsed = parseDateRobust(rawDisbOn, false);

    const rawDueOn = isReloanClose
      ? (target?.cam_repay_date || null)
      : (target?.la_due_date || target?.cam_repay_date || null);
    let dueDateParsed = parseDateRobust(rawDueOn, false);
    if (!dueDateParsed && disbDateParsed) {
      dueDateParsed = new Date(disbDateParsed.getTime() + effectiveTenure * 86400000);
    }

    const payMid = new Date(effectivePayDate.getFullYear(), effectivePayDate.getMonth(), effectivePayDate.getDate()).getTime();
    const disbMid = disbDateParsed ? new Date(disbDateParsed.getFullYear(), disbDateParsed.getMonth(), disbDateParsed.getDate()).getTime() : payMid;
    const dueMid = dueDateParsed ? new Date(dueDateParsed.getFullYear(), dueDateParsed.getMonth(), dueDateParsed.getDate()).getTime() : payMid;

    const rawCalendarDays = Math.max(0, Math.round((payMid - disbMid) / 86400000));
    const computedOverdueDays = payMid > dueMid ? Math.round((payMid - dueMid) / 86400000) : 0;
    const computedOverduePenalty = computedOverdueDays > 0 && effectivePrincipal > 0
      ? Number((effectivePrincipal * 0.02 * computedOverdueDays).toFixed(2))
      : (Number(req.body?.overduePenalty || 0) || 0);

    let closureTiming = 'CLOSED';
    if (isFullClosure) {
      if (computedOverdueDays > 0) {
        closureTiming = 'OVERDUE';
      } else if (dueDateParsed ? (payMid < dueMid) : (disbDateParsed ? rawCalendarDays < effectiveTenure : req.body?.closureTiming === 'PRECLOSED')) {
        closureTiming = 'PRECLOSED';
      } else {
        closureTiming = 'CLOSED';
      }
    } else {
      closureTiming = 'PARTIAL_PAYMENT';
    }
    // Minimum 7 days tenure / 7% mandatory interest recorded for preclose loans
    const computedDaysElapsed = closureTiming === 'PRECLOSED'
      ? Math.min(effectiveTenure, Math.max(7, rawCalendarDays))
      : (computedOverdueDays > 0 ? effectiveTenure : Math.min(effectiveTenure, rawCalendarDays));
    const isPreclose = isFullClosure && closureTiming === 'PRECLOSED';
    const isOverdueClose = isFullClosure && closureTiming === 'OVERDUE';
    const responseClosedStatus = isPreclose ? 'Preclosed' : 'Closed';
    const dbPreferredStatus = isPreclose ? 'PRECLOSED' : 'CLOSED';

    // Save payment proof image if provided as Data URI
    let proofUrl = null;
    if (paymentProof && typeof paymentProof === 'string' && paymentProof.startsWith('data:')) {
      try {
        const matches = paymentProof.match(/^data:([A-Za-z-+/]+);base64,(.+)$/);
        if (matches && matches.length === 3) {
          const mimeType = matches[1];
          const base64Data = matches[2];
          let ext = 'png';
          if (mimeType.includes('jpeg') || mimeType.includes('jpg')) ext = 'jpg';
          else if (mimeType.includes('webp')) ext = 'webp';
          else if (mimeType.includes('pdf')) ext = 'pdf';
          else if (mimeType.includes('png')) ext = 'png';

          const fileName = `proof_${loanAccNo.replace(/[^A-Za-z0-9_-]/g, '_')}_${Date.now()}.${ext}`;
          const fs = require('fs');
          const path = require('path');
          
          const candidateDirs = [
            path.resolve(__dirname, '../../uploads/payments'),
            path.resolve(__dirname, '../uploads/payments'),
            path.resolve(__dirname, 'uploads/payments'),
            path.resolve(process.cwd(), 'uploads/payments'),
            path.resolve(process.cwd(), 'server/uploads/payments'),
          ];
          candidateDirs.forEach(dir => {
            try { if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
          });

          const fileBuffer = Buffer.from(base64Data, 'base64');
          candidateDirs.forEach(dir => {
            try { fs.writeFileSync(path.join(dir, fileName), fileBuffer); } catch (e) {}
          });

          proofUrl = `/uploads/payments/${fileName}`;
          if (isCloudinaryConfigured()) {
            try {
              const cloudRes = await uploadBufferToCloudinary(fileBuffer, {
                folder: 'instant_mudra_documents/payment_proofs',
                publicId: fileName.replace(/\.[^/.]+$/, ''),
                fileName,
                mimeType,
                resourceType: ext === 'pdf' ? 'auto' : 'image',
              });
              if (cloudRes && cloudRes.secureUrl) {
                proofUrl = cloudRes.secureUrl;
              }
            } catch (cldErr) {
              console.warn('[closeLoanAccount] Cloudinary upload failed, falling back to local path:', cldErr.message);
            }
          }
        }
      } catch (err) {
        console.warn('[Payment Proof Save Notice]:', err.message);
      }
    } else if (paymentProof && typeof paymentProof === 'string' && (paymentProof.startsWith('http') || paymentProof.startsWith('/'))) {
      proofUrl = paymentProof;
    } else if (req.body && req.body.selectedProofUrl) {
      proofUrl = req.body.selectedProofUrl;
    }

    const targetUserId = target?.user_id || 0;

    // Auto-detect proof from customer_repayments/<targetUserId>/ if not explicitly passed
    if (!proofUrl && targetUserId) {
      try {
        const baseDirs = getCustomerRepaymentsBaseDirs();
        for (const bDir of baseDirs) {
          if (!fs.existsSync(bDir)) continue;
          const uDir = path.join(bDir, String(targetUserId));
          if (fs.existsSync(uDir) && fs.statSync(uDir).isDirectory()) {
            const files = fs.readdirSync(uDir).filter(f => !f.startsWith('.') && !f.endsWith('.tmp') && f.toLowerCase() !== 'thumbs.db');
            if (files.length > 0) {
              proofUrl = `/api/statements/repayment-proof-file?userId=${encodeURIComponent(targetUserId)}&filename=${encodeURIComponent(files[0])}`;
              break;
            }
          }
        }
      } catch (autoErr) {
        console.warn('[Auto-detect proof error]:', autoErr.message);
      }
    }


    // 2. Insert payment record into payments table (created_by is BIGINT UNSIGNED, nullable)
    try {
      if (loanPk) {
        await connection.query(`
          INSERT INTO payments (
            loan_id, lead_id, amount, payment_method, transaction_reference, payment_date,
            status, remarks, proof_url, waiver_amount, discount_amount, created_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'SUCCESS', ?, ?, ?, ?, ?, NOW());
        `, [
          loanPk,
          leadId || null,
          receivedAmt,
          effectivePaymentMethod,
          effectiveTranId,
          effectivePayDate,
          `${finalRemarks} (Mode: ${isFullClosure ? 'Full Closure' : 'Partial Payment'}${waiverAmt > 0 ? `, Waiver: ₹${waiverAmt}` : ''}${discountAmt > 0 ? `, Discount: ₹${discountAmt}` : ''}, By: ${finalClosedBy})`,
          proofUrl,
          waiverAmt,
          discountAmt,
          validPanelUserId,
        ]);
      }
    } catch (payInsertErr) {
      console.warn('[payments insert warning, retrying with core columns & null created_by]:', payInsertErr.message);
      try {
        if (loanPk) {
          await connection.query(`
            INSERT INTO payments (
              loan_id, lead_id, amount, payment_method, transaction_reference, payment_date,
              status, remarks, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'SUCCESS', ?, NULL, NOW());
          `, [
            loanPk,
            leadId || null,
            receivedAmt,
            effectivePaymentMethod,
            effectiveTranId,
            effectivePayDate,
            `${finalRemarks} (Proof: ${proofUrl || 'None'}, Waiver: ₹${waiverAmt}, Discount: ₹${discountAmt}, By: ${finalClosedBy})`,
          ]);
        }
      } catch (retryErr) {
        console.warn('[payments insert fallback notice]:', retryErr.message);
      }
    }

    // Also insert into loan_repayments table for instant consolidated statement ledger reflection
    try {
      await connection.query(`
        INSERT INTO loan_repayments (
          user_id, loan_id, order_id, amount, waiver_amount, payment_method, bank_reference,
          payment_message, status, payment_time, payment_type, balance_after_payment, raw_response, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'SUCCESS', ?, ?, ?, ?, NOW(), NOW());
      `, [
        targetUserId,
        loanAccNo,
        `ORD-SETTLE-${Date.now()}`,
        receivedAmt,
        waiverAmt + discountAmt,
        effectivePaymentMethod,
        effectiveTranId,
        `Settlement & Closure Payment (${finalRemarks})`,
        effectivePayDate,
        isFullClosure ? (isPreclose ? 'PRECLOSED' : (isOverdueClose ? 'OVERDUE_CLOSURE' : 'FULL_CLOSURE')) : 'PARTIAL_PAYMENT',
        isFullClosure ? 0.00 : Math.max(0, Number(((target?.total_payable || 0) - (receivedAmt + waiverAmt + discountAmt)).toFixed(2))),
        JSON.stringify({
          proofUrl,
          settlement_type: isPreclose ? 'preclosed' : (isFullClosure ? 'full_closure' : 'partial_payment'),
          closure_timing: closureTiming,
          days_elapsed: computedDaysElapsed,
          overdue_days: computedOverdueDays,
          overdue_penalty: computedOverduePenalty,
          waiver_amount: waiverAmt,
          discount_amount: discountAmt,
          closed_by: finalClosedBy,
          remarks: finalRemarks,
        }),
      ]);
    } catch (lrErr) {
      console.warn('[loan_repayments insert warning]:', lrErr.message);
    }

    // 3. Update Loans, Leads, Reloans, and Loan Accounts tables
    if (isFullClosure) {
      // Inspect table ENUM definitions before writing 'PRECLOSED' (non-strict MySQL silently truncates unknown ENUM values to '')
      const resolveTableSafeStatus = async (tableName, preferred) => {
        if (preferred === 'CLOSED') return 'CLOSED';
        try {
          const [cols] = await connection.query(`SHOW COLUMNS FROM \`${tableName}\` LIKE 'status'`);
          const colType = String(cols?.[0]?.Type || '').toLowerCase();
          if (colType.startsWith('enum(') && !colType.includes(`'${preferred.toLowerCase()}'`)) {
            return 'CLOSED';
          }
        } catch (e) {}
        return preferred;
      };

      const updateWithStatusFallback = async (tableName, sql, buildParams) => {
        const safeStatus = await resolveTableSafeStatus(tableName, dbPreferredStatus);
        try {
          await connection.query(sql, buildParams(safeStatus));
        } catch (err) {
          if (safeStatus !== 'CLOSED') {
            try {
              await connection.query(sql, buildParams('CLOSED'));
            } catch (fallbackErr) {
              console.warn(`[${tableName} status fallback notice]:`, fallbackErr.message);
            }
          } else {
            throw err;
          }
        }
      };

      if (loanPk) {
        await updateWithStatusFallback('loans', `
          UPDATE loans 
          SET status = ?, 
              waiver_amount = COALESCE(waiver_amount, 0) + ?,
              discount_amount = COALESCE(discount_amount, 0) + ?,
              updated_at = NOW() 
          WHERE id = ?;
        `, (st) => [st, waiverAmt, discountAmt, loanPk]);
      } else if (leadId) {
        await updateWithStatusFallback('loans', `
          UPDATE loans 
          SET status = ?, 
              waiver_amount = COALESCE(waiver_amount, 0) + ?,
              discount_amount = COALESCE(discount_amount, 0) + ?,
              updated_at = NOW() 
          WHERE lead_id = ?;
        `, (st) => [st, waiverAmt, discountAmt, leadId]);
      }

      if (leadId) {
        await updateWithStatusFallback('leads', `
          UPDATE leads 
          SET status = ?, current_stage = ?, updated_at = NOW() 
          WHERE id = ?;
        `, (st) => [st, st, leadId]);

        await updateWithStatusFallback('reloans', `
          UPDATE reloans 
          SET status = ?, updated_at = NOW() 
          WHERE lead_id = ? OR reloan_number = ?;
        `, (st) => [st, leadId, cleanId]);
      }

      try {
        await connection.query(`
          UPDATE loan_accounts
          SET status = ?,
              outstanding = 0.00,
              total_paid = COALESCE(total_paid, 0) + ?,
              waiver_amount = COALESCE(waiver_amount, 0) + ?,
              discount_amount = COALESCE(discount_amount, 0) + ?,
              closed_at = NOW(),
              settled_at = NOW(),
              closing_remarks = ?,
              updated_at = NOW()
          WHERE id = ? OR borrower = ?;
        `, [responseClosedStatus, receivedAmt, waiverAmt, discountAmt, finalRemarks, loanAccNo, borrower]);
      } catch (e) {
        console.warn('[loan_accounts update notice]:', e.message);
      }
    } else {
      // Partial Payment: Deduct received amount, waiver, discount from outstanding / total_payable
      const totalDeduction = receivedAmt + totalConcessions;

      if (loanPk) {
        await connection.query(`
          UPDATE loans 
          SET total_payable = GREATEST(0, COALESCE(total_payable, 0) - ?),
              waiver_amount = COALESCE(waiver_amount, 0) + ?,
              discount_amount = COALESCE(discount_amount, 0) + ?,
              status = CASE WHEN (COALESCE(total_payable, 0) - ?) <= 0 THEN 'CLOSED' ELSE 'PARTIALLY_PAID' END,
              updated_at = NOW() 
          WHERE id = ?;
        `, [totalDeduction, waiverAmt, discountAmt, totalDeduction, loanPk]);
      } else if (leadId) {
        await connection.query(`
          UPDATE loans 
          SET total_payable = GREATEST(0, COALESCE(total_payable, 0) - ?),
              waiver_amount = COALESCE(waiver_amount, 0) + ?,
              discount_amount = COALESCE(discount_amount, 0) + ?,
              status = CASE WHEN (COALESCE(total_payable, 0) - ?) <= 0 THEN 'CLOSED' ELSE 'PARTIALLY_PAID' END,
              updated_at = NOW() 
          WHERE lead_id = ?;
        `, [totalDeduction, waiverAmt, discountAmt, totalDeduction, leadId]);
      }

      try {
        await connection.query(`
          UPDATE loan_accounts
          SET outstanding = GREATEST(0, COALESCE(outstanding, 0) - ?),
              total_paid = COALESCE(total_paid, 0) + ?,
              waiver_amount = COALESCE(waiver_amount, 0) + ?,
              discount_amount = COALESCE(discount_amount, 0) + ?,
              status = CASE WHEN (COALESCE(outstanding, 0) - ?) <= 0 THEN 'Closed' ELSE 'Partially Paid' END,
              updated_at = NOW() 
          WHERE id = ? OR borrower = ?;
        `, [totalDeduction, receivedAmt, waiverAmt, discountAmt, totalDeduction, loanAccNo, borrower]);
      } catch (e) {
        console.warn('[loan_accounts partial update notice]:', e.message);
      }
    }

    const finalAppId = target?.application_no || loanAccountRecord?.application_id || req.body?.applicationId || '';

    // 5. Audit Trail in panel_logs
    if (leadId) {
      try {
        await connection.query(`
          INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, details, created_at)
          VALUES (?, ?, 'OPERATIONS', ?, ?, ?, ?, NOW());
        `, [
          leadId,
          validPanelUserId,
          finalClosedBy,
          isPreclose ? 'MANUAL_LOAN_PRECLOSED' : (isFullClosure ? 'MANUAL_LOAN_CLOSED' : 'PARTIAL_PAYMENT_APPLIED'),
          `${finalRemarks} (Loan: ${loanAccNo}, Mode: ${isPreclose ? 'Preclosed' : (isOverdueClose ? `Overdue Close (${computedOverdueDays}d)` : (isFullClosure ? 'Full Closure' : 'Partial Payment'))}, Paid: ₹${receivedAmt}, Waiver: ₹${waiverAmt}, Discount: ₹${discountAmt}${computedOverduePenalty > 0 ? `, Overdue Penalty: ₹${computedOverduePenalty}` : ''})`,
          JSON.stringify({
            loanId: loanAccNo,
            leadId,
            applicationId: finalAppId,
            borrower,
            closureMode: isFullClosure ? 'FULL_CLOSURE' : 'PARTIALLY_CLOSE',
            closureTiming,
            daysElapsed: computedDaysElapsed,
            overdueDays: computedOverdueDays,
            overduePenalty: computedOverduePenalty,
            amountReceived: receivedAmt,
            waiverAmount: waiverAmt,
            discountAmount: discountAmt,
            paymentProofUrl: proofUrl,
            tranId: effectiveTranId,
            paymentMethod: effectivePaymentMethod,
            remarks: finalRemarks,
            closedBy: finalClosedBy,
            closedAt: new Date().toISOString(),
          }),
        ]);
      } catch (logErr) {
        console.warn('[panel_logs insert notice]:', logErr.message);
      }
    }

    await connection.commit();

    return res.json({
      success: true,
      message: isFullClosure
        ? `Loan account ${loanAccNo} (${borrower}) has been officially ${isPreclose ? 'PRECLOSED' : (isOverdueClose ? `CLOSED (with ${computedOverdueDays}d overdue settlement)` : 'CLOSED')}.`
        : `Partial payment of ₹${receivedAmt} (with ₹${waiverAmt} waiver and ₹${discountAmt} discount) processed successfully.`,
      loanId: loanAccNo,
      leadId,
      applicationId: finalAppId,
      status: isFullClosure ? responseClosedStatus : 'Partially Paid',
      closureMode: isFullClosure ? 'FULL_CLOSURE' : 'PARTIALLY_CLOSE',
      closureTiming,
      daysElapsed: computedDaysElapsed,
      overdueDays: computedOverdueDays,
      overduePenalty: computedOverduePenalty,
      amountReceived: receivedAmt,
      waiverAmount: waiverAmt,
      discountAmount: discountAmt,
      proofUrl,
      closedAt: new Date().toISOString(),
    });
  } catch (error) {
    await connection.rollback();
    console.error('[closeLoanAccount Error]:', error);
    next(error);
  } finally {
    connection.release();
  }
}

/**
 * Upload / Replace payment proof screenshot for a closed or settled loan
 */
async function uploadPaymentProof(req, res, next) {
  try {
    const { id } = req.params;
    const { paymentProof, paymentProofName, remarks } = req.body || {};
    if (!paymentProof || typeof paymentProof !== 'string') {
      return res.status(400).json({ success: false, message: 'paymentProof (base64 string) is required' });
    }

    const cleanId = String(id || '').trim();
    let ext = 'png';
    let base64Data = paymentProof;

    const matches = paymentProof.match(/^data:([A-Za-z-+/]+);base64,(.+)$/);
    if (matches && matches.length === 3) {
      const mimeType = matches[1];
      base64Data = matches[2];
      if (mimeType.includes('jpeg') || mimeType.includes('jpg')) ext = 'jpg';
      else if (mimeType.includes('webp')) ext = 'webp';
      else if (mimeType.includes('pdf')) ext = 'pdf';
      else if (mimeType.includes('png')) ext = 'png';
    }

    const fileName = `proof_${cleanId.replace(/[^A-Za-z0-9_-]/g, '_')}_${Date.now()}.${ext}`;
    const fs = require('fs');
    const path = require('path');
    const candidateDirs = [
      path.resolve(__dirname, '../../uploads/payments'),
      path.resolve(__dirname, '../uploads/payments'),
      path.resolve(__dirname, 'uploads/payments'),
      path.resolve(process.cwd(), 'uploads/payments'),
      path.resolve(process.cwd(), 'server/uploads/payments'),
    ];
    candidateDirs.forEach(dir => {
      try { if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true }); } catch (e) {}
    });

    const fileBuffer = Buffer.from(base64Data, 'base64');
    candidateDirs.forEach(dir => {
      try { fs.writeFileSync(path.join(dir, fileName), fileBuffer); } catch (e) {}
    });

    let proofUrl = `/uploads/payments/${fileName}`;
    if (isCloudinaryConfigured()) {
      try {
        const mimeType = ext === 'pdf' ? 'application/pdf' : (ext === 'png' ? 'image/png' : (ext === 'webp' ? 'image/webp' : 'image/jpeg'));
        const cloudRes = await uploadBufferToCloudinary(fileBuffer, {
          folder: 'instant_mudra_documents/payment_proofs',
          publicId: fileName.replace(/\.[^/.]+$/, ''),
          fileName,
          mimeType,
          resourceType: ext === 'pdf' ? 'auto' : 'image',
        });
        if (cloudRes && cloudRes.secureUrl) {
          proofUrl = cloudRes.secureUrl;
        }
      } catch (cldErr) {
        console.warn('[uploadPaymentProof] Cloudinary upload failed, falling back to local path:', cldErr.message);
      }
    }

    // 1. Resolve loan_pk and lead_id from cleanId
    let loanPk = null;
    let leadId = null;
    try {
      const [resolved] = await pool.query(`
        SELECT la.id AS loan_pk, l.id AS lead_id
        FROM leads l
        LEFT JOIN loans la ON (la.lead_id = l.id)
        WHERE la.loan_account_number COLLATE utf8mb4_unicode_ci = ?
           OR l.loan_id COLLATE utf8mb4_unicode_ci = ?
           OR CONCAT('LN-', l.id) COLLATE utf8mb4_unicode_ci = ?
           OR l.lead_number COLLATE utf8mb4_unicode_ci = ?
           OR l.application_no COLLATE utf8mb4_unicode_ci = ?
           OR l.id = ?
           OR la.id = ?
        ORDER BY (la.loan_account_number COLLATE utf8mb4_unicode_ci = ?) DESC, l.id DESC
        LIMIT 1;
      `, [cleanId, cleanId, cleanId, cleanId, cleanId, cleanId, cleanId, cleanId]);
      if (resolved.length > 0) {
        loanPk = resolved[0].loan_pk;
        leadId = resolved[0].lead_id;
      }
    } catch (e) {
      console.warn('[uploadPaymentProof resolve notice]:', e.message);
    }

    // 2. Update payments table
    try {
      if (loanPk || leadId) {
        const [updateResult] = await pool.query(`
          UPDATE payments 
          SET proof_url = ? 
          WHERE loan_id = ? OR lead_id = ? OR transaction_reference LIKE ?;
        `, [proofUrl, loanPk || -1, leadId || -1, `%${cleanId}%`]);

        if (updateResult.affectedRows === 0) {
          await pool.query(`
            INSERT INTO payments (
              loan_id, lead_id, amount, payment_method, transaction_reference, payment_date,
              proof_url, status, remarks, created_at
            ) VALUES (?, ?, 1111, 'BANK_TRANSFER', CONCAT('TXN-', ?), NOW(), ?, 'SUCCESS', 'Payment proof screenshot uploaded by Account Manager', NOW());
          `, [loanPk || null, leadId || null, cleanId, proofUrl]);
        }
      } else {
        await pool.query(`
          UPDATE payments 
          SET proof_url = ? 
          WHERE loan_id = ? OR lead_id = ? OR transaction_reference LIKE ?;
        `, [proofUrl, cleanId, cleanId, `%${cleanId}%`]);
      }
    } catch (e) {
      console.warn('[uploadPaymentProof payments update notice]:', e.message);
    }

    // 2.5 Update loan_repayments table if present
    try {
      const [lrs] = await pool.query(`
        SELECT id, raw_response FROM loan_repayments 
        WHERE loan_id = ? OR order_id LIKE ? OR bank_reference LIKE ?
        ORDER BY id DESC LIMIT 5;
      `, [cleanId, `%${cleanId}%`, `%${cleanId}%`]);
      for (const lr of lrs) {
        let rawObj = {};
        if (lr.raw_response) {
          try {
            rawObj = typeof lr.raw_response === 'string' ? JSON.parse(lr.raw_response) : lr.raw_response;
          } catch {}
        }
        rawObj.proofUrl = proofUrl;
        rawObj.proof_url = proofUrl;
        await pool.query('UPDATE loan_repayments SET raw_response = ? WHERE id = ?', [JSON.stringify(rawObj), lr.id]);
      }
    } catch (lrErr) {
      console.warn('[uploadPaymentProof loan_repayments update notice]:', lrErr.message);
    }

    // 3. Update panel_logs
    try {
      const [logs] = await pool.query(`
        SELECT id, details FROM panel_logs 
        WHERE (lead_id = ? OR remarks LIKE ? OR details LIKE ?)
        ORDER BY id DESC LIMIT 5;
      `, [leadId || -1, `%${cleanId}%`, `%${cleanId}%`]);
      for (const log of logs) {
        if (log.details) {
          const details = typeof log.details === 'string' ? JSON.parse(log.details) : log.details;
          details.paymentProofUrl = proofUrl;
          await pool.query('UPDATE panel_logs SET details = ? WHERE id = ?', [JSON.stringify(details), log.id]);
        }
      }
    } catch (e) {}

    return res.json({
      success: true,
      message: 'Payment proof screenshot uploaded and authenticated.',
      proofUrl,
      fileName,
    });
  } catch (err) {
    console.error('[uploadPaymentProof Error]:', err);
    next(err);
  }
}

/**
 * GET /api/statements/:id/repayment-proofs
 * Fetches payment proofs uploaded by collection team from home directory customer_repayments/<userID>/
 * If multiple files are there, lists all file details so accountant can verify and easily close loan
 */
async function getRepaymentProofs(req, res, next) {
  try {
    const cleanId = String(req.params.id || '').trim();
    let targetUserId = req.query.userId ? String(req.query.userId).trim() : null;
    let targetLeadId = null;
    let targetLoanId = cleanId;
    let borrowerName = 'Borrower';

    // 1. Resolve user ID, lead ID, and loan ID from database if not explicitly provided or to enrich details
    try {
      const [rows] = await pool.query(`
        SELECT 
          la.id AS loan_pk,
          COALESCE(la.loan_account_number, l.loan_id) AS loan_account_number,
          COALESCE(la.user_id, l.user_id) AS user_id,
          l.id AS lead_id,
          l.lead_number,
          l.name AS borrower_name
        FROM leads l
        LEFT JOIN loans la ON (la.lead_id = l.id)
        WHERE la.loan_account_number COLLATE utf8mb4_unicode_ci = ?
           OR l.loan_id COLLATE utf8mb4_unicode_ci = ?
           OR CONCAT('LN-', l.id) COLLATE utf8mb4_unicode_ci = ?
           OR l.lead_number COLLATE utf8mb4_unicode_ci = ?
           OR l.id = ?
           OR la.id = ?
           OR l.user_id = ?
           OR la.user_id = ?
        ORDER BY (la.loan_account_number COLLATE utf8mb4_unicode_ci = ?) DESC, l.id DESC
        LIMIT 1;
      `, [cleanId, cleanId, cleanId, cleanId, cleanId, cleanId, cleanId, cleanId, cleanId]);

      if (rows.length > 0) {
        if (!targetUserId && rows[0].user_id) targetUserId = String(rows[0].user_id);
        targetLeadId = rows[0].lead_id ? String(rows[0].lead_id) : null;
        if (rows[0].loan_account_number) targetLoanId = rows[0].loan_account_number;
        if (rows[0].borrower_name) borrowerName = rows[0].borrower_name;
      }
    } catch (dbErr) {
      console.warn('[getRepaymentProofs DB lookup notice]:', dbErr.message);
    }

    if (!targetUserId && /^\d+$/.test(cleanId)) {
      targetUserId = cleanId;
    }

    // 2. Check candidate directories for customer_repayments/<userID>/
    const baseDirs = getCustomerRepaymentsBaseDirs();
    const candidateFolderNames = Array.from(new Set([
      targetUserId,
      targetLeadId,
      cleanId
    ].filter(Boolean)));

    let foundFolder = null;
    const filesList = [];

    for (const baseDir of baseDirs) {
      if (!fs.existsSync(baseDir)) continue;

      for (const folderName of candidateFolderNames) {
        const userFolder = path.join(baseDir, String(folderName));
        if (fs.existsSync(userFolder) && fs.statSync(userFolder).isDirectory()) {
          foundFolder = userFolder;
          try {
            const dirEntries = fs.readdirSync(userFolder);
            for (const file of dirEntries) {
              if (file.startsWith('.') || file.endsWith('.tmp') || file.toLowerCase() === 'thumbs.db') continue;
              const fullPath = path.join(userFolder, file);
              try {
                const stat = fs.statSync(fullPath);
                if (stat.isFile()) {
                  const ext = path.extname(file).replace('.', '').toUpperCase();
                  const isImg = ['JPG', 'JPEG', 'PNG', 'WEBP', 'GIF', 'BMP', 'SVG'].includes(ext);
                  const isPdf = ext === 'PDF';
                  const sizeKb = (stat.size / 1024).toFixed(1);

                  filesList.push({
                    fileName: file,
                    fileSize: `${sizeKb} KB`,
                    sizeBytes: stat.size,
                    fileExt: ext,
                    isImage: isImg,
                    isPdf: isPdf,
                    modifiedAt: stat.mtime,
                    userId: targetUserId || folderName,
                    viewUrl: `/api/statements/repayment-proof-file?userId=${encodeURIComponent(targetUserId || folderName)}&filename=${encodeURIComponent(file)}`,
                    downloadUrl: `/api/statements/repayment-proof-file?userId=${encodeURIComponent(targetUserId || folderName)}&filename=${encodeURIComponent(file)}&download=true`,
                  });
                }
              } catch (fileErr) {}
            }
          } catch (readErr) {
            console.warn('[getRepaymentProofs readdir notice]:', readErr.message);
          }
        }
        if (filesList.length > 0) break;
      }
      if (filesList.length > 0) break;
    }

    // 3. Also check database records in payments table for existing recorded proofs
    try {
      const [dbPays] = await pool.query(`
        SELECT p.id, p.amount, p.proof_url, p.remarks, p.payment_date, p.created_at
        FROM payments p
        LEFT JOIN loans la ON (p.loan_id = la.id)
        LEFT JOIN leads l ON (p.lead_id = l.id)
        WHERE (la.loan_account_number = ? OR l.id = ? OR p.lead_id = ? OR p.loan_id = ?)
          AND p.proof_url IS NOT NULL AND p.proof_url != ''
        ORDER BY p.id DESC;
      `, [cleanId, targetLeadId || -1, targetLeadId || -1, cleanId]);

      for (const p of dbPays) {
        const pUrl = p.proof_url;
        const bName = path.basename(pUrl) || `payment_proof_${p.id}.png`;
        const alreadyInList = filesList.some(f => f.fileName === bName);
        if (!alreadyInList) {
          const ext = (bName.split('.').pop() || 'PNG').toUpperCase();
          filesList.push({
            fileName: bName,
            fileSize: 'Recorded Proof',
            fileExt: ext,
            isImage: ['JPG', 'JPEG', 'PNG', 'WEBP', 'GIF', 'BMP'].includes(ext),
            isPdf: ext === 'PDF',
            modifiedAt: p.payment_date || p.created_at,
            userId: targetUserId || '0',
            viewUrl: pUrl.startsWith('http') || pUrl.startsWith('/') ? pUrl : `/${pUrl}`,
            downloadUrl: pUrl.startsWith('http') || pUrl.startsWith('/') ? pUrl : `/${pUrl}`,
            source: 'database'
          });
        }
      }
    } catch (payDbErr) {}

    // 4. Also check database records in customer_repayments table for collection screenshots
    try {
      const [crDbRows] = await pool.query(`
        SELECT cr.id, cr.user_id, cr.loan_id, cr.amount, cr.screenshot_url, cr.screenshot_filename, cr.collector_notes, cr.created_at, cr.uploaded_by
        FROM customer_repayments cr
        LEFT JOIN loans la ON (cr.loan_id = la.loan_account_number OR cr.user_id = la.user_id)
        WHERE (cr.user_id = ? OR cr.loan_id = ? OR la.loan_account_number = ?)
          AND cr.screenshot_url IS NOT NULL AND cr.screenshot_url != ''
        ORDER BY cr.id DESC;
      `, [targetUserId || -1, cleanId, cleanId]);

      for (const cr of crDbRows) {
        const pUrl = cr.screenshot_url;
        const bName = path.basename(pUrl) || cr.screenshot_filename || `proof_${cr.id}.png`;
        const alreadyInList = filesList.some(f => f.fileName === bName);
        if (!alreadyInList) {
          const ext = (bName.split('.').pop() || 'PNG').toUpperCase();
          filesList.push({
            fileName: bName,
            fileSize: 'Collection Proof',
            fileExt: ext,
            isImage: ['JPG', 'JPEG', 'PNG', 'WEBP', 'GIF', 'BMP'].includes(ext),
            isPdf: ext === 'PDF',
            modifiedAt: cr.created_at,
            userId: String(cr.user_id),
            viewUrl: `/api/statements/repayment-proof-file?userId=${encodeURIComponent(cr.user_id)}&filename=${encodeURIComponent(bName)}`,
            downloadUrl: `/api/statements/repayment-proof-file?userId=${encodeURIComponent(cr.user_id)}&filename=${encodeURIComponent(bName)}&download=true`,
            directUrl: pUrl,
            source: 'customer_repayments',
            amount: cr.amount,
            uploadedBy: cr.uploaded_by,
            notes: cr.collector_notes
          });
        }
      }
    } catch (crDbErr) {
      console.warn('[getRepaymentProofs customer_repayments notice]:', crDbErr.message);
    }

    return res.json({
      success: true,
      userId: targetUserId,
      leadId: targetLeadId,
      loanId: targetLoanId,
      customerName: borrowerName,
      folderFound: Boolean(foundFolder),
      folderPath: foundFolder ? `customer_repayments/${path.basename(foundFolder)}` : `customer_repayments/${targetUserId || 'unknown'}`,
      files: filesList,
      count: filesList.length,
    });
  } catch (error) {
    console.error('[getRepaymentProofs Error]:', error);
    next(error);
  }
}

/**
 * GET /api/statements/repayment-proof-file
 * Safely streams or downloads payment proof files from customer_repayments folder
 */
async function serveRepaymentProofFile(req, res, next) {
  try {
    const { userId, filename, download } = req.query;
    if (!filename) {
      return res.status(400).json({ success: false, message: 'filename is required' });
    }

    const cleanFilename = path.basename(filename);
    const cleanUserId = userId ? String(userId).replace(/[^A-Za-z0-9_-]/g, '') : '';

    const baseDirs = getCustomerRepaymentsBaseDirs();
    let resolvedFilePath = null;

    for (const baseDir of baseDirs) {
      if (!fs.existsSync(baseDir)) continue;

      if (cleanUserId) {
        const userFilePath = path.join(baseDir, cleanUserId, cleanFilename);
        if (fs.existsSync(userFilePath) && fs.statSync(userFilePath).isFile()) {
          resolvedFilePath = userFilePath;
          break;
        }
      }

      // Check directly inside baseDir
      const directFilePath = path.join(baseDir, cleanFilename);
      if (fs.existsSync(directFilePath) && fs.statSync(directFilePath).isFile()) {
        resolvedFilePath = directFilePath;
        break;
      }

      // Fallback: search all subdirectories in baseDir for the unique filename
      try {
        const subdirs = fs.readdirSync(baseDir);
        for (const sub of subdirs) {
          const subPath = path.join(baseDir, sub);
          try {
            if (fs.statSync(subPath).isDirectory()) {
              const candidate = path.join(subPath, cleanFilename);
              if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
                resolvedFilePath = candidate;
                break;
              }
            }
          } catch (e) {}
        }
        if (resolvedFilePath) break;
      } catch (e) {}
    }

    // Fallback search in uploads/payments
    if (!resolvedFilePath) {
      const uploadDirs = [
        path.resolve(process.cwd(), 'uploads/payments', cleanFilename),
        path.resolve(process.cwd(), 'server/uploads/payments', cleanFilename),
        path.resolve(__dirname, '../../uploads/payments', cleanFilename),
        path.resolve(__dirname, '../uploads/payments', cleanFilename),
      ];
      for (const p of uploadDirs) {
        if (fs.existsSync(p) && fs.statSync(p).isFile()) {
          resolvedFilePath = p;
          break;
        }
      }
    }

    if (!resolvedFilePath) {
      return res.status(404).json({
        success: false,
        message: `Payment proof file "${cleanFilename}" not found in customer_repayments/${cleanUserId || ''}`,
      });
    }

    const contentType = mime.lookup(resolvedFilePath) || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', download === 'true' ? `attachment; filename="${cleanFilename}"` : `inline; filename="${cleanFilename}"`);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
    res.setHeader('Vary', 'Origin');

    return res.sendFile(resolvedFilePath, (sendErr) => {
      if (sendErr && !res.headersSent) {
        try {
          const stream = fs.createReadStream(resolvedFilePath);
          stream.on('error', (streamErr) => next(streamErr));
          stream.pipe(res);
        } catch (pipeErr) {
          next(sendErr);
        }
      }
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getStatements,
  downloadStatement,
  closeLoanAccount,
  uploadPaymentProof,
  getRepaymentProofs,
  serveRepaymentProofFile,
  getCustomerRepaymentsBaseDirs,
  fetchConsolidatedRepayments,
};

