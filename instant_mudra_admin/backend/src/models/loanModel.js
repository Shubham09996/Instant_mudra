import pool from '../config/db.js';
import { safeFormatDate, formatToIST } from '../utils/dateHelper.js';
import { computeLoanAmounts } from '../utils/loanMathHelper.js';
import { TC_ROLE_SQL } from '../utils/officerRoleHelper.js';

export function formatLoanRate(rawRate) {
  if (!rawRate && rawRate !== 0) return '—';
  const str = String(rawRate).trim();
  if (!str || str === '0' || str === '—') return '—';
  if (str.includes('/')) return str;
  const num = parseFloat(str.replace(/[^0-9.]/g, ''));
  if (isNaN(num) || num <= 0) return '—';
  if (num >= 300) {
    const daily = (num / 365).toFixed(1);
    return `${Number(daily)}% / Day`;
  }
  if (num <= 2.0) {
    return `${Number(num.toFixed(2))}% / Day`;
  }
  return `${Number(num.toFixed(2))}% / Month`;
}

export function toTitleCase(str) {
  if (!str || str === '—' || str === 'N/A' || str === 'null' || str === 'undefined') return 'N/A';
  return String(str)
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export const loanModel = {
  /**
   * Fetch all active payday loans directly from leads and joined loans/disbursements tables
   * Strictly filters for only active loans (excludes closed, completed, and rejected applications)
   */
  async getLoans({ page = 1, limit = 500, status = 'all', search = '', timeframe = 'all', startDate = '', endDate = '' } = {}) {
    const offset = (page - 1) * limit;
    const LOAN_DATE_SQL = `DATE(COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, l.created_at))`;

    let baseQuery = `
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN loans ln ON ln.lead_id = l.id
      LEFT JOIN branches b ON l.branch_id = b.id
      LEFT JOIN (
        SELECT user_id, MAX(amount) as amount, MAX(disbursed_at) as disbursed_at FROM disbursements GROUP BY user_id
      ) d ON d.user_id = l.user_id
      LEFT JOIN (
        SELECT * FROM cam_details WHERE id IN (SELECT MIN(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))
      ) cam ON (cam.lead_id = l.id OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
      WHERE (
        (ln.status IN ('ACTIVE', 'DISBURSED') OR l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active') OR l.current_stage = 'DISBURSED')
        AND COALESCE(ln.status, '') NOT IN ('PENDING', 'COMPLETED', 'CLOSED', 'REJECTED', 'CANCELLED', 'Closed', 'Completed', 'Rejected', 'Cancelled')
        AND COALESCE(l.status, '') NOT IN ('COMPLETED', 'CLOSED', 'REJECTED', 'CANCELLED', 'Closed', 'Completed', 'Rejected', 'Cancelled', 'SANCTION_REJECTED', 'FCU_REJECTED', 'TELECALLER_REJECTED', 'Fraud Blacklisted')
      )
    `;

    const params = [];
    const conditions = [];

    if (search) {
      conditions.push('(l.name LIKE ? OR l.mobile LIKE ? OR l.lead_number LIKE ? OR ln.loan_account_number LIKE ? OR u.name LIKE ? OR u.mobile_number LIKE ?)');
      const s = `%${search}%`;
      params.push(s, s, s, s, s, s);
    }

    // Timeframe & Date Range Filters (IST-aligned)
    if (timeframe && timeframe !== 'all' && timeframe !== 'total' && timeframe !== 'custom') {
      if (timeframe === 'today') {
        conditions.push(`${LOAN_DATE_SQL} = CURDATE()`);
      } else if (timeframe === 'yesterday') {
        conditions.push(`${LOAN_DATE_SQL} = DATE_SUB(CURDATE(), INTERVAL 1 DAY)`);
      } else if (timeframe === 'this_week') {
        conditions.push(`${LOAN_DATE_SQL} >= DATE_SUB(CURDATE(), INTERVAL (WEEKDAY(CURDATE())) DAY) AND ${LOAN_DATE_SQL} <= CURDATE()`);
      } else if (timeframe === 'this_month') {
        conditions.push(`DATE_FORMAT(${LOAN_DATE_SQL}, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')`);
      } else if (timeframe === 'previous_month') {
        conditions.push(`DATE_FORMAT(${LOAN_DATE_SQL}, '%Y-%m') = DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m')`);
      } else if (timeframe === 'this_year') {
        conditions.push(`YEAR(${LOAN_DATE_SQL}) = YEAR(CURDATE())`);
      }
    } else if (startDate || endDate) {
      if (startDate) {
        conditions.push(`${LOAN_DATE_SQL} >= ?`);
        params.push(startDate);
      }
      if (endDate) {
        conditions.push(`${LOAN_DATE_SQL} <= ?`);
        params.push(endDate);
      }
    }

    const whereClause = conditions.length > 0 ? ` AND ${conditions.join(' AND ')}` : '';

    const selectQuery = `
      SELECT 
        l.id as lead_db_id,
        COALESCE(ln.loan_account_number, l.lead_number) as loan_id,
        l.lead_number,
        l.user_id,
        COALESCE(l.name, u.name, 'Customer') as borrower,
        COALESCE(l.mobile, u.mobile_number, '—') as phone,
        COALESCE(l.email, u.email, '—') as email,
        COALESCE(l.loan_purpose, 'Personal Loan') as purpose,
        CAST(COALESCE(NULLIF(ln.principal_amount, 0), NULLIF(l.approved_amount, 0), NULLIF(cam.loan_recommended, 0), NULLIF(cam.loan_approved, 0), NULLIF(cam.loan_amount, 0), NULLIF(l.requested_amount, 0), 0) AS DECIMAL(15,2)) as principal,
        CAST(COALESCE(CASE WHEN ln.principal_amount > 0 AND ln.fees_amount > 0 THEN (ln.principal_amount - ln.fees_amount) ELSE NULL END, NULLIF(d.amount, 0), NULLIF(cam.net_disbursed_amount, 0), NULLIF(l.disbursed_amount, 0), NULLIF(l.approved_amount, 0), NULLIF(ln.principal_amount, 0), 0) AS DECIMAL(15,2)) as bank_disbursed_amount,
        COALESCE(NULLIF(ln.fees_amount, 0), NULLIF(COALESCE(cam.processing_fee, 0) + COALESCE(cam.gst_on_processing_fee, 0), 0), NULLIF(l.processing_fee, 0), 0) as fees_amount,
        COALESCE(NULLIF(ln.interest_amount, 0), NULLIF(cam.interest_amount, 0), 0) as interest_amount,
        COALESCE(NULLIF(ln.interest_rate, 0), NULLIF(cam.roi_daily_percent, 0), NULLIF(cam.roi_percent, 0), NULLIF(l.roi, 0), 0) as interest_rate,
        COALESCE(NULLIF(ln.tenure_days, 0), NULLIF(cam.tenure_days, 0), NULLIF(l.tenure_days, 0), 0) as tenure,
        COALESCE(d.disbursed_at, ln.disbursement_date, l.disbursement_date, l.updated_at, l.created_at) as disbursed_on,
        COALESCE(
          ln.maturity_date,
          STR_TO_DATE(cam.repay_date, '%d-%m-%Y'),
          l.repayment_date,
          CASE
            WHEN COALESCE(NULLIF(ln.tenure_days, 0), NULLIF(cam.tenure_days, 0), NULLIF(l.tenure_days, 0), 0) > 0
            THEN DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, l.disbursement_date, l.updated_at, l.created_at), INTERVAL COALESCE(NULLIF(ln.tenure_days, 0), NULLIF(cam.tenure_days, 0), NULLIF(l.tenure_days, 0)) DAY)
            ELSE NULL
          END
        ) as due_date,
        'Active' as status,
        CAST(COALESCE(NULLIF(ln.total_payable, 0), NULLIF(cam.total_amount_payable, 0), NULLIF(l.repayment_amount, 0), 0) AS DECIMAL(15,2)) as total_payable,
        COALESCE(ln.waiver_amount, 0) + COALESCE(ln.discount_amount, 0) as total_waiver,
        COALESCE((SELECT SUM(amount) FROM loan_repayments lr WHERE (lr.loan_id = ln.id OR lr.loan_id = ln.loan_account_number OR lr.loan_id = l.lead_number OR lr.loan_id = CONCAT('LEAD-', l.id) OR lr.loan_id = l.id OR (lr.user_id = l.user_id AND l.user_id IS NOT NULL)) AND lr.status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')), 0) as total_paid,
        l.created_at,
        l.updated_at,
        l.branch_id,
        b.name as branch_name,
        b.code as branch_code,
        COALESCE(l.is_reloan, 0) as is_reloan,
        l.reloan_cycle,
        COALESCE(l.reviewed_by, 'Operations Desk') as officer_name,
        ${LOAN_DATE_SQL} as ist_loan_date,
        DATE_FORMAT(${LOAN_DATE_SQL}, '%Y-%m-%d') as ist_date_key
      ${baseQuery}
      ${whereClause}
      ORDER BY COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, l.created_at) DESC
      LIMIT ? OFFSET ?
    `;

    const countQuery = `
      SELECT COUNT(DISTINCT l.id) as total
      ${baseQuery}
      ${whereClause}
    `;

    const queryParams = [...params, parseInt(limit, 10), parseInt(offset, 10)];
    const [rows] = await pool.query(selectQuery, queryParams);
    const [countResult] = await pool.query(countQuery, params);

    // Also fetch active/disbursed Reloans from `reloans` table (e.g. R1/R2 reloans whose prior initial loan row in `loans` is CLOSED)
    const RELOAN_DATE_SQL = `DATE(COALESCE(
      (SELECT MAX(d2.disbursed_at) FROM disbursements d2 WHERE d2.user_id = r.user_id AND d2.disbursed_at >= DATE_SUB(r.created_at, INTERVAL 1 DAY)),
      r.updated_at,
      r.created_at
    ))`;
    const reloanConditions = [];
    const reloanParams = [];

    if (search) {
      reloanConditions.push('(u.name LIKE ? OR u.mobile_number LIKE ? OR r.reloan_number LIKE ? OR l.lead_number LIKE ? OR l.name LIKE ? OR l.mobile LIKE ?)');
      const s = `%${search}%`;
      reloanParams.push(s, s, s, s, s, s);
    }

    if (timeframe && timeframe !== 'all' && timeframe !== 'total' && timeframe !== 'custom') {
      if (timeframe === 'today') {
        reloanConditions.push(`${RELOAN_DATE_SQL} = CURDATE()`);
      } else if (timeframe === 'yesterday') {
        reloanConditions.push(`${RELOAN_DATE_SQL} = DATE_SUB(CURDATE(), INTERVAL 1 DAY)`);
      } else if (timeframe === 'this_week') {
        reloanConditions.push(`${RELOAN_DATE_SQL} >= DATE_SUB(CURDATE(), INTERVAL (WEEKDAY(CURDATE())) DAY) AND ${RELOAN_DATE_SQL} <= CURDATE()`);
      } else if (timeframe === 'this_month') {
        reloanConditions.push(`DATE_FORMAT(${RELOAN_DATE_SQL}, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')`);
      } else if (timeframe === 'previous_month') {
        reloanConditions.push(`DATE_FORMAT(${RELOAN_DATE_SQL}, '%Y-%m') = DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m')`);
      } else if (timeframe === 'this_year') {
        reloanConditions.push(`YEAR(${RELOAN_DATE_SQL}) = YEAR(CURDATE())`);
      }
    } else if (startDate || endDate) {
      if (startDate) {
        reloanConditions.push(`${RELOAN_DATE_SQL} >= ?`);
        reloanParams.push(startDate);
      }
      if (endDate) {
        reloanConditions.push(`${RELOAN_DATE_SQL} <= ?`);
        reloanParams.push(endDate);
      }
    }

    const reloanWhereExtra = reloanConditions.length > 0 ? ` AND ${reloanConditions.join(' AND ')}` : '';
    const reloanSelectQuery = `
      SELECT
        COALESCE(l.id, r.lead_id, r.id) as lead_db_id,
        COALESCE(NULLIF(r.reloan_number, ''), CONCAT('RLN-', r.id)) as loan_id,
        l.lead_number,
        r.user_id,
        COALESCE(l.name, u.name, 'Customer') as borrower,
        COALESCE(l.mobile, u.mobile_number, '—') as phone,
        COALESCE(l.email, u.email, '—') as email,
        COALESCE(l.loan_purpose, 'Personal Loan') as purpose,
        CAST(COALESCE(NULLIF(r.approved_amount, 0), NULLIF(cam.loan_approved, 0), NULLIF(cam.loan_amount, 0), NULLIF(r.requested_amount, 0), 0) AS DECIMAL(15,2)) as principal,
        CAST(COALESCE(
          (SELECT d2.amount FROM disbursements d2 WHERE d2.user_id = r.user_id AND d2.disbursed_at >= DATE_SUB(r.created_at, INTERVAL 1 DAY) ORDER BY d2.disbursed_at DESC LIMIT 1),
          NULLIF(cam.net_disbursed_amount, 0),
          0
        ) AS DECIMAL(15,2)) as bank_disbursed_amount,
        COALESCE(NULLIF(COALESCE(cam.processing_fee, 0) + COALESCE(cam.gst_on_processing_fee, 0), 0), 0) as fees_amount,
        COALESCE(NULLIF(cam.interest_amount, 0), 0) as interest_amount,
        COALESCE(NULLIF(r.interest_rate, 0), NULLIF(cam.roi_daily_percent, 0), NULLIF(cam.roi_percent, 0), 0) as interest_rate,
        COALESCE(NULLIF(r.tenure_days, 0), NULLIF(cam.tenure_days, 0), 0) as tenure,
        COALESCE(
          (SELECT MAX(d2.disbursed_at) FROM disbursements d2 WHERE d2.user_id = r.user_id AND d2.disbursed_at >= DATE_SUB(r.created_at, INTERVAL 1 DAY)),
          r.updated_at,
          r.created_at
        ) as disbursed_on,
        COALESCE(
          CASE
            WHEN STR_TO_DATE(cam.repay_date, '%d-%m-%Y') >= DATE(COALESCE(
              (SELECT MAX(d2.disbursed_at) FROM disbursements d2 WHERE d2.user_id = r.user_id AND d2.disbursed_at >= DATE_SUB(r.created_at, INTERVAL 1 DAY)),
              r.updated_at,
              r.created_at
            )) THEN STR_TO_DATE(cam.repay_date, '%d-%m-%Y')
            ELSE NULL
          END,
          CASE
            WHEN COALESCE(NULLIF(r.tenure_days, 0), NULLIF(cam.tenure_days, 0), 0) > 0
            THEN DATE_ADD(
              COALESCE(
                (SELECT MAX(d2.disbursed_at) FROM disbursements d2 WHERE d2.user_id = r.user_id AND d2.disbursed_at >= DATE_SUB(r.created_at, INTERVAL 1 DAY)),
                r.updated_at,
                r.created_at
              ),
              INTERVAL COALESCE(NULLIF(r.tenure_days, 0), NULLIF(cam.tenure_days, 0)) DAY
            )
            ELSE NULL
          END
        ) as due_date,
        'Active' as status,
        CAST(COALESCE(NULLIF(cam.total_amount_payable, 0), 0) AS DECIMAL(15,2)) as total_payable,
        0 as total_waiver,
        COALESCE((
          SELECT SUM(lr.amount)
          FROM loan_repayments lr
          WHERE lr.status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')
            AND (
              lr.loan_id = r.reloan_number
              OR lr.loan_id = CONCAT('RLN-', r.id)
              OR (
                lr.user_id = r.user_id
                AND r.user_id IS NOT NULL
                AND COALESCE(lr.loan_id, '') != COALESCE(prev_ln.loan_account_number, '')
                AND COALESCE(lr.payment_time, lr.created_at) >= COALESCE(r.created_at, '1970-01-01')
              )
            )
        ), 0) as total_paid,
        r.created_at,
        r.updated_at,
        COALESCE(l.branch_id, b.id) as branch_id,
        b.name as branch_name,
        b.code as branch_code,
        1 as is_reloan,
        COALESCE(NULLIF(r.reloan_cycle, ''), 'R1') as reloan_cycle,
        COALESCE(l.reviewed_by, 'Operations Desk') as officer_name,
        ${RELOAN_DATE_SQL} as ist_loan_date,
        DATE_FORMAT(${RELOAN_DATE_SQL}, '%Y-%m-%d') as ist_date_key
      FROM reloans r
      LEFT JOIN users u ON r.user_id = u.id
      LEFT JOIN leads l ON r.lead_id = l.id
      LEFT JOIN loans prev_ln ON prev_ln.id = r.previous_loan_id
      LEFT JOIN (
        SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))
      ) cam ON (cam.lead_id = l.id OR (cam.user_id = r.user_id AND r.user_id IS NOT NULL)) AND cam.created_at >= DATE_SUB(r.created_at, INTERVAL 1 HOUR)
      LEFT JOIN branches b ON l.branch_id = b.id
      WHERE (
        (r.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active') OR r.current_stage = 'DISBURSED')
        AND COALESCE(r.status, '') NOT IN ('COMPLETED', 'CLOSED', 'REJECTED', 'CANCELLED', 'Closed', 'Completed', 'Rejected', 'Cancelled')
      )
      ${reloanWhereExtra}
      ORDER BY disbursed_on DESC
      LIMIT ?
    `;
    const [reloanRows] = await pool.query(reloanSelectQuery, [...reloanParams, parseInt(limit, 10)]).catch(() => [[]]);
    const combinedRows = [...(rows || []), ...(reloanRows || [])];

    const activeList = combinedRows.map(r => {
      const m = computeLoanAmounts({
        principal: r.principal,
        netDisbursed: r.bank_disbursed_amount,
        feesAmount: r.fees_amount,
        storedTotalPayable: r.total_payable,
        storedInterestAmount: r.interest_amount,
        rawDailyRate: r.interest_rate,
        tenureDays: r.tenure,
        disbursedOn: r.disbursed_on || r.created_at,
        dueDate: r.due_date,
        totalPaid: r.total_paid,
        totalWaiver: r.total_waiver,
        isClosed: false
      });

      const dpd = m.dpd;

      let dynamicStatus = 'Active';
      if (dpd > 60) {
        dynamicStatus = 'NPA';
      } else if (dpd > 0) {
        dynamicStatus = 'Overdue';
      } else {
        dynamicStatus = 'Active';
      }

      const rawCycle = r.reloan_cycle !== null && r.reloan_cycle !== undefined ? String(r.reloan_cycle).trim() : '';
      const hasValidCycle = Boolean(rawCycle && rawCycle !== '0' && !/^r?0$/i.test(rawCycle));
      const resolvedReloanCycle = hasValidCycle
        ? (/^r\d+$/i.test(rawCycle) ? rawCycle.toUpperCase() : `R${rawCycle}`)
        : null;
      const isReloanPurpose = /re-?loan/i.test(String(r.purpose || ''));
      const isReloanFlag = Boolean(Number(r.is_reloan) === 1 || resolvedReloanCycle || isReloanPurpose);

      return {
        id: r.loan_id,
        dbId: r.lead_db_id,
        cid: `CUST-${String(r.user_id || r.lead_db_id).padStart(3, '0')}`,
        customer: r.borrower || 'Borrower Account',
        phone: r.phone,
        email: r.email,
        product: r.purpose ? String(r.purpose).replace(/_/g, ' ').toUpperCase() : 'Personal Loan',
        applied: m.principal,
        approved: m.principal,
        disbursed: m.netDisbursed,
        netDisbursed: m.netDisbursed,
        totalPayable: m.totalPayable,
        accruedDue: m.accruedDue,
        accruedInterest: m.accruedInterest,
        daysElapsed: m.daysElapsed,
        totalPaid: m.totalPaid,
        totalWaiver: m.totalWaiver,
        outstanding: m.outstandingToday,
        outstandingToday: m.outstandingToday,
        outstandingTotal: m.outstandingTotal,
        tenure: m.tenureDays > 0 ? `${m.tenureDays}d` : '—',
        rate: m.dailyRatePercent > 0 ? formatLoanRate(m.dailyRatePercent) : '—',
        dpd,
        status: dynamicStatus,
        isReloan: isReloanFlag,
        reloanCycle: resolvedReloanCycle,
        branchId: r.branch_id || null,
        branchName: r.branch_name || null,
        branchCode: r.branch_code || null,
        assigned: r.officer_name || 'Operations Desk',
        disburseDate: safeFormatDate(r.disbursed_on || r.ist_loan_date, r.created_at),
        dueDate: r.due_date ? safeFormatDate(r.due_date, r.disbursed_on || r.created_at) : '—',
        createdAt: r.ist_date_key ? `${r.ist_date_key}T10:00:00.000Z` : (r.created_at ? new Date(r.created_at).toISOString() : null),
        _sortTs: r.disbursed_on ? new Date(r.disbursed_on).getTime() : (r.created_at ? new Date(r.created_at).getTime() : 0)
      };
    });

    const seenActiveIds = new Set();
    const uniqueActiveList = [];
    for (const item of activeList) {
      const key = String(item.id || item.dbId).toLowerCase();
      if (key && seenActiveIds.has(key)) continue;
      if (key) seenActiveIds.add(key);
      uniqueActiveList.push(item);
    }
    uniqueActiveList.sort((a, b) => (b._sortTs || 0) - (a._sortTs || 0));
    uniqueActiveList.forEach(item => { delete item._sortTs; });

    // Apply status filter if specified (e.g. 'Active', 'Overdue', 'NPA')
    let filteredList = uniqueActiveList;
    if (status && status !== 'all') {
      const st = status.toLowerCase();
      filteredList = uniqueActiveList.filter(l => l.status.toLowerCase() === st);
    }

    return {
      data: filteredList,
      total: filteredList.length,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10)
    };
  },

  /**
   * Fetch all closed / completed / settled payday loans
   */
  async getClosedLoans({ page = 1, limit = 500, closureType = 'all', search = '', timeframe = 'all', startDate = '', endDate = '' } = {}) {
    const offset = (page - 1) * limit;
    const CLOSED_DATE_SQL = `DATE(COALESCE(ln.updated_at, l.updated_at, ln.created_at, l.created_at))`;

    let baseQuery = `
      FROM loans ln
      LEFT JOIN leads l ON ln.lead_id = l.id
      LEFT JOIN users u ON (ln.user_id = u.id OR l.user_id = u.id)
      LEFT JOIN branches b ON l.branch_id = b.id
      LEFT JOIN (
        SELECT user_id, MAX(amount) as amount, MAX(disbursed_at) as disbursed_at FROM disbursements GROUP BY user_id
      ) d ON (d.user_id = COALESCE(ln.user_id, l.user_id))
      LEFT JOIN (
        SELECT * FROM cam_details WHERE id IN (SELECT MIN(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))
      ) cam ON (cam.lead_id = ln.lead_id OR cam.lead_id = l.id OR (cam.user_id = COALESCE(ln.user_id, l.user_id) AND COALESCE(ln.user_id, l.user_id) IS NOT NULL))
      WHERE (
        ln.status IN ('CLOSED', 'Closed', 'COMPLETED', 'Completed', 'SETTLED', 'PRE_CLOSED', 'PAID')
        OR (
          l.status IN ('CLOSED', 'Closed', 'COMPLETED', 'Completed', 'SETTLED', 'PRE_CLOSED', 'PAID')
          AND COALESCE(ln.status, '') NOT IN ('ACTIVE', 'DISBURSED')
        )
      )
    `;

    const params = [];
    const conditions = [];

    if (search) {
      conditions.push('(l.name LIKE ? OR l.mobile LIKE ? OR l.lead_number LIKE ? OR ln.loan_account_number LIKE ? OR u.name LIKE ? OR u.mobile_number LIKE ?)');
      const s = `%${search}%`;
      params.push(s, s, s, s, s, s);
    }

    if (closureType && closureType !== 'all') {
      if (closureType.toLowerCase() === 'settled') {
        conditions.push("(l.status = 'SETTLED' OR ln.status = 'SETTLED' OR l.notes LIKE '%settled%' OR ln.discount_amount > 0 OR ln.waiver_amount > 0)");
      } else if (closureType.toLowerCase() === 'pre_closed') {
        conditions.push("(l.status = 'PRE_CLOSED' OR ln.status = 'PRE_CLOSED' OR l.notes LIKE '%pre_closed%' OR ln.discount_amount > 0)");
      } else if (closureType.toLowerCase() === 'fully_paid') {
        conditions.push("(l.status IN ('CLOSED', 'COMPLETED', 'Closed', 'Completed') OR ln.status IN ('CLOSED', 'COMPLETED', 'Closed', 'Completed'))");
      }
    }

    // Timeframe & Date Range Filters (IST-aligned)
    if (timeframe && timeframe !== 'all' && timeframe !== 'total' && timeframe !== 'custom') {
      if (timeframe === 'today') {
        conditions.push(`${CLOSED_DATE_SQL} = CURDATE()`);
      } else if (timeframe === 'yesterday') {
        conditions.push(`${CLOSED_DATE_SQL} = DATE_SUB(CURDATE(), INTERVAL 1 DAY)`);
      } else if (timeframe === 'this_week') {
        conditions.push(`${CLOSED_DATE_SQL} >= DATE_SUB(CURDATE(), INTERVAL (WEEKDAY(CURDATE())) DAY) AND ${CLOSED_DATE_SQL} <= CURDATE()`);
      } else if (timeframe === 'this_month') {
        conditions.push(`DATE_FORMAT(${CLOSED_DATE_SQL}, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')`);
      } else if (timeframe === 'previous_month') {
        conditions.push(`DATE_FORMAT(${CLOSED_DATE_SQL}, '%Y-%m') = DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m')`);
      } else if (timeframe === 'this_year') {
        conditions.push(`YEAR(${CLOSED_DATE_SQL}) = YEAR(CURDATE())`);
      }
    } else if (startDate || endDate) {
      if (startDate) {
        conditions.push(`${CLOSED_DATE_SQL} >= ?`);
        params.push(startDate);
      }
      if (endDate) {
        conditions.push(`${CLOSED_DATE_SQL} <= ?`);
        params.push(endDate);
      }
    }

    const whereClause = conditions.length > 0 ? ` AND ${conditions.join(' AND ')}` : '';

    const selectQuery = `
      SELECT 
        ln.id as loan_db_id,
        COALESCE(ln.loan_account_number, l.lead_number, CONCAT('FL-LN-', ln.id)) as loan_id,
        l.id as lead_db_id,
        l.lead_number,
        COALESCE(ln.user_id, l.user_id) as user_id,
        COALESCE(u.name, l.name, 'Customer') as borrower,
        COALESCE(u.mobile_number, l.mobile, '—') as phone,
        COALESCE(u.email, l.email, '—') as email,
        CASE 
          WHEN ln.status IN ('CLOSED', 'Closed', 'COMPLETED') AND (l.is_reloan = 1 OR l.previous_loan_id = ln.id) THEN 'Personal Loan'
          WHEN l.loan_purpose = 'Re-Loan' AND (ln.lead_id = l.id) THEN 'Personal Loan'
          ELSE COALESCE(l.loan_purpose, 'Personal Loan')
        END as purpose,
        CAST(COALESCE(NULLIF(ln.principal_amount, 0), NULLIF(l.approved_amount, 0), NULLIF(cam.loan_recommended, 0), NULLIF(cam.loan_approved, 0), NULLIF(cam.loan_amount, 0), NULLIF(l.requested_amount, 0), 0) AS DECIMAL(15,2)) as principal,
        CAST(COALESCE(CASE WHEN ln.principal_amount > 0 AND ln.fees_amount > 0 THEN (ln.principal_amount - ln.fees_amount) ELSE NULL END, NULLIF(d.amount, 0), NULLIF(cam.net_disbursed_amount, 0), NULLIF(l.disbursed_amount, 0), NULLIF(l.approved_amount, 0), NULLIF(ln.principal_amount, 0), 0) AS DECIMAL(15,2)) as bank_disbursed_amount,
        COALESCE(CASE WHEN ln.fees_amount > 0 THEN ROUND(ln.fees_amount / 1.18, 2) ELSE NULL END, NULLIF(cam.processing_fee, 0), NULLIF(l.processing_fee, 0), 0) as processing_fee,
        COALESCE(CASE WHEN ln.fees_amount > 0 THEN ROUND(ln.fees_amount - (ln.fees_amount / 1.18), 2) ELSE NULL END, NULLIF(cam.gst_on_processing_fee, 0), 0) as gst,
        COALESCE(NULLIF(ln.interest_rate, 0), NULLIF(cam.roi_daily_percent, 0), NULLIF(cam.roi_percent, 0), NULLIF(l.roi, 0), 0) as interest_rate,
        COALESCE(NULLIF(ln.tenure_days, 0), NULLIF(cam.tenure_days, 0), NULLIF(l.tenure_days, 0), 0) as tenure,
        COALESCE(d.disbursed_at, ln.disbursement_date, l.disbursement_date, ln.created_at, l.created_at) as disbursed_on,
        COALESCE(ln.maturity_date, STR_TO_DATE(cam.repay_date, '%d-%m-%Y'), l.repayment_date, CASE WHEN COALESCE(NULLIF(ln.tenure_days, 0), NULLIF(cam.tenure_days, 0), NULLIF(l.tenure_days, 0), 0) > 0 THEN DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, ln.created_at), INTERVAL COALESCE(NULLIF(ln.tenure_days, 0), NULLIF(cam.tenure_days, 0), NULLIF(l.tenure_days, 0)) DAY) ELSE NULL END) as due_date,
        COALESCE(ln.updated_at, l.updated_at, ln.created_at) as closed_on,
        CAST(COALESCE(NULLIF(ln.total_payable, 0), NULLIF(cam.total_amount_payable, 0), NULLIF(l.repayment_amount, 0), 0) AS DECIMAL(15,2)) as total_payable,
        COALESCE(ln.discount_amount, 0) as loan_discount,
        COALESCE(ln.waiver_amount, 0) as loan_waiver,
        CASE WHEN ln.status IN ('CLOSED', 'Closed', 'COMPLETED') AND (l.is_reloan = 1 OR l.previous_loan_id = ln.id) THEN 0 ELSE COALESCE(l.is_reloan, 0) END as is_reloan,
        CASE WHEN ln.status IN ('CLOSED', 'Closed', 'COMPLETED') AND (l.is_reloan = 1 OR l.previous_loan_id = ln.id) THEN NULL ELSE l.reloan_cycle END as reloan_cycle,
        COALESCE(u.state, 'N/A') as state,
        COALESCE(u.city, 'N/A') as city,
        COALESCE(u.pan_number, l.pan_number, '—') as pan_number,
        COALESCE(u.bank_name, 'IDFC FIRST BANK') as company_account_name,
        l.branch_id,
        b.name as branch_name,
        b.code as branch_code,
        l.collection_agent,
        COALESCE(l.reviewed_by, 'Operations Desk') as officer_name,
        ln.created_at,
        ln.updated_at,
        ${CLOSED_DATE_SQL} as ist_closed_date,
        DATE_FORMAT(${CLOSED_DATE_SQL}, '%Y-%m-%d') as ist_date_key
      ${baseQuery}
      ${whereClause}
      ORDER BY COALESCE(ln.updated_at, l.updated_at, ln.created_at) DESC
      LIMIT ? OFFSET ?
    `;

    const countQuery = `
      SELECT COUNT(DISTINCT COALESCE(ln.loan_account_number, ln.id, l.lead_number, l.id)) as total
      ${baseQuery}
      ${whereClause}
    `;

    const queryParams = [...params, parseInt(limit, 10), parseInt(offset, 10)];
    const [rows] = await pool.query(selectQuery, queryParams).catch(() => [[]]);
    const [countResult] = await pool.query(countQuery, params).catch(() => [[{ total: 0 }]]);

    const seenLoanIds = new Set();
    const closedList = [];
    const nonNullRows = rows || [];

    // Pre-batch fetch related payments, repayments, and panel_logs to eliminate N+1 database queries
    const allLeadDbIds = [...new Set(nonNullRows.map(r => r.lead_db_id).filter(Boolean))];
    const allLoanDbIds = [...new Set(nonNullRows.map(r => r.loan_db_id).filter(Boolean))];
    const allLoanAccountNumbers = [...new Set(nonNullRows.map(r => r.loan_id).filter(Boolean))];
    const allUserIds = [...new Set(nonNullRows.map(r => r.user_id).filter(Boolean))];

    // 1. Batch fetch payments in parallel
    const paymentsPromise = (allLoanDbIds.length > 0 || allLeadDbIds.length > 0)
      ? pool.query(`
          SELECT * FROM payments 
          WHERE (loan_id IN (?) OR lead_id IN (?)) AND status = 'SUCCESS' 
          ORDER BY id DESC
        `, [
          allLoanDbIds.length > 0 ? allLoanDbIds : [-1],
          allLeadDbIds.length > 0 ? allLeadDbIds : [-1]
        ]).catch(() => [[]])
      : Promise.resolve([[]]);

    // 2. Batch fetch repayments in parallel
    const repaymentsPromise = (allLoanAccountNumbers.length > 0 || allLoanDbIds.length > 0 || allUserIds.length > 0)
      ? pool.query(`
          SELECT * FROM loan_repayments 
          WHERE (loan_id IN (?) OR loan_id IN (?) OR user_id IN (?)) 
            AND status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED') 
          ORDER BY id DESC
        `, [
          allLoanAccountNumbers.length > 0 ? allLoanAccountNumbers : [-1],
          allLoanDbIds.length > 0 ? allLoanDbIds : [-1],
          allUserIds.length > 0 ? allUserIds : [-1]
        ]).catch(() => [[]])
      : Promise.resolve([[]]);

    // 3. Batch fetch panel logs in parallel
    const panelLogsPromise = (allLeadDbIds.length > 0)
      ? pool.query(`
          SELECT lead_id, user_name, remarks, action, panel_name 
          FROM panel_logs 
          WHERE lead_id IN (?) 
            AND (action LIKE '%CLOSE%' OR action LIKE '%VERIF%' OR panel_name = 'COLLECTION' OR action LIKE '%COLLECT%')
          ORDER BY id DESC
        `, [allLeadDbIds]).catch(() => [[]])
      : Promise.resolve([[]]);

    const [[allPayments], [allRepayments], [allLogs]] = await Promise.all([paymentsPromise, repaymentsPromise, panelLogsPromise]);

    const paymentsByLoanLead = new Map();
    for (const p of (allPayments || [])) {
      if (p.loan_id) {
        const k = `loan_${p.loan_id}`;
        if (!paymentsByLoanLead.has(k)) paymentsByLoanLead.set(k, []);
        paymentsByLoanLead.get(k).push(p);
      }
      if (p.lead_id) {
        const k = `lead_${p.lead_id}`;
        if (!paymentsByLoanLead.has(k)) paymentsByLoanLead.set(k, []);
        paymentsByLoanLead.get(k).push(p);
      }
    }

    const repaymentsByLoanUser = new Map();
    for (const lr of (allRepayments || [])) {
      if (lr.loan_id) {
        const k = `loan_${lr.loan_id}`;
        if (!repaymentsByLoanUser.has(k)) repaymentsByLoanUser.set(k, []);
        repaymentsByLoanUser.get(k).push(lr);
      }
      if (lr.user_id) {
        const k = `user_${lr.user_id}`;
        if (!repaymentsByLoanUser.has(k)) repaymentsByLoanUser.set(k, []);
        repaymentsByLoanUser.get(k).push(lr);
      }
    }

    const verifLogsMap = new Map();
    const recovLogsMap = new Map();
    for (const lg of (allLogs || [])) {
      const lid = lg.lead_id;
      if (!verifLogsMap.has(lid) && (lg.action?.includes('CLOSE') || lg.action?.includes('VERIF'))) {
        verifLogsMap.set(lid, lg);
      }
      if (!recovLogsMap.has(lid) && (lg.panel_name === 'COLLECTION' || lg.action?.includes('COLLECT'))) {
        recovLogsMap.set(lid, lg);
      }
    }

    for (const r of nonNullRows) {
      const loanKey = String(r.loan_id || r.lead_db_id || r.loan_db_id);
      if (seenLoanIds.has(loanKey)) continue;
      seenLoanIds.add(loanKey);

      // Fast O(1) lookup of payments and repayments
      const rawPayments = [
        ...(r.loan_db_id ? paymentsByLoanLead.get(`loan_${r.loan_db_id}`) || [] : []),
        ...(r.lead_db_id ? paymentsByLoanLead.get(`lead_${r.lead_db_id}`) || [] : [])
      ];
      const seenPayIds = new Set();
      const payments = [];
      for (const p of rawPayments) {
        if (!seenPayIds.has(p.id)) {
          seenPayIds.add(p.id);
          payments.push(p);
        }
      }

      const rawRepayments = [
        ...(r.loan_id ? repaymentsByLoanUser.get(`loan_${r.loan_id}`) || [] : []),
        ...(r.loan_db_id ? repaymentsByLoanUser.get(`loan_${r.loan_db_id}`) || [] : []),
        ...(r.user_id ? repaymentsByLoanUser.get(`user_${r.user_id}`) || [] : [])
      ];
      const seenRepayIds = new Set();
      const repayments = [];
      for (const lr of rawRepayments) {
        if (!seenRepayIds.has(lr.id)) {
          seenRepayIds.add(lr.id);
          repayments.push(lr);
        }
      }

      const mClosed = computeLoanAmounts({
        principal: r.principal,
        netDisbursed: r.bank_disbursed_amount,
        feesAmount: Number(r.processing_fee || 0) + Number(r.gst || 0),
        storedTotalPayable: r.total_payable,
        rawDailyRate: r.interest_rate,
        tenureDays: r.tenure,
        disbursedOn: r.disbursed_on || r.created_at,
        dueDate: r.due_date,
        closedOn: r.closed_on || r.updated_at,
        isClosed: true
      });
      const approvedAmt = mClosed.principal;
      const processingFee = Number(r.processing_fee || 0);
      const gst = Number(r.gst || 0);
      const netDisbursedAmt = mClosed.netDisbursed;
      const dailyRatePercent = mClosed.dailyRatePercent;
      const tenureDays = mClosed.tenureDays;
      const maturityPayableAmt = mClosed.totalPayable;

      const daysElapsed = mClosed.daysElapsed;
      const dynamicAccruedInterest = mClosed.accruedInterest;
      const dynamicAccruedDue = mClosed.accruedDue;

      // Combine payment records and deduplicate
      const allTxns = [];
      let paidFromTxns = 0;
      let waiverFromTxns = 0;
      let discountFromTxns = 0;

      for (const p of payments) {
        const amt = Number(p.amount || 0);
        paidFromTxns += amt;
        discountFromTxns += Number(p.discount_amount || 0);
        waiverFromTxns += Number(p.waiver_amount || 0);
        allTxns.push({
          id: `PAY-${p.id}`,
          dbId: p.id,
          amount: amt,
          paymentMethod: p.payment_method || 'Online Bank Transfer',
          transactionRef: p.transaction_reference || `TXN-${p.id}`,
          paymentDate: safeFormatDate(p.payment_date || p.created_at),
          paymentTime: formatToIST(p.payment_date || p.created_at),
          remarks: p.remarks || 'Direct Repayment Reconciled',
          proofUrl: p.proof_url || null,
          discountAmount: Number(p.discount_amount || 0),
          waiverAmount: Number(p.waiver_amount || 0),
          status: p.status || 'SUCCESS'
        });
      }

      for (const lr of repayments) {
        const isAlreadyIn = allTxns.some(t => 
          (lr.bank_reference && t.transactionRef === lr.bank_reference) || 
          (lr.razorpay_payment_id && t.transactionRef === lr.razorpay_payment_id) ||
          (lr.order_id && t.transactionRef === lr.order_id) ||
          (t.amount === Number(lr.amount) && t.paymentDate === safeFormatDate(lr.payment_time))
        );
        if (!isAlreadyIn) {
          const amt = Number(lr.amount || 0);
          paidFromTxns += amt;
          waiverFromTxns += Number(lr.waiver_amount || 0);
          allTxns.push({
            id: `LR-${lr.id}`,
            dbId: lr.id,
            amount: amt,
            paymentMethod: lr.payment_method || 'Online Payment Gateway',
            transactionRef: lr.bank_reference || lr.razorpay_payment_id || `LR-${lr.id}`,
            paymentDate: safeFormatDate(lr.payment_time || lr.created_at),
            paymentTime: formatToIST(lr.payment_time || lr.created_at),
            remarks: lr.payment_message || 'Online Gateway Payment',
            proofUrl: null,
            discountAmount: 0,
            waiverAmount: Number(lr.waiver_amount || 0),
            status: lr.status || 'SUCCESS'
          });
        }
      }

      const totalPaid = paidFromTxns > 0 ? paidFromTxns : dynamicAccruedDue;
      const discountGiven = discountFromTxns > 0 ? discountFromTxns : Number(r.loan_discount || 0);
      const waiverGiven = waiverFromTxns > 0 ? waiverFromTxns : Number(r.loan_waiver || 0);
      const totalBenefitGiven = discountGiven + waiverGiven;
      const interestSaved = Math.max(0, maturityPayableAmt - totalPaid);
      const interestEarned = Math.max(0, totalPaid - approvedAmt);

      let closureType = 'Fully Repaid';
      let closureTypeBadge = 'Fully Repaid';
      if (totalBenefitGiven > 0 || interestSaved > 0) {
        if (daysElapsed === 0) {
          closureType = `Day 0 Early Pre-Closure (Full Settlement - ₹${discountGiven || interestSaved} Discount)`;
          closureTypeBadge = 'Day 0 Early Settlement';
        } else if (daysElapsed < tenureDays) {
          closureType = `Early Pre-Closure (Day ${daysElapsed} of ${tenureDays}d - ₹${discountGiven || interestSaved} Discount)`;
          closureTypeBadge = 'Early Pre-Closed';
        } else {
          closureType = `Settled with Waiver (₹${totalBenefitGiven} Discount)`;
          closureTypeBadge = 'Settled (Waiver)';
        }
      } else if (daysElapsed === 0) {
        closureType = 'Same-Day Full Repayment (Day 0)';
        closureTypeBadge = 'Same-Day Repaid';
      } else if (daysElapsed < tenureDays) {
        closureType = `Early Full Repayment (Day ${daysElapsed} of ${tenureDays}d)`;
        closureTypeBadge = 'Early Repaid';
      } else {
        closureType = `Full Maturity Repayment (${tenureDays}d On-Time)`;
        closureTypeBadge = 'Fully Repaid';
      }

      const latestTxn = allTxns[0] || {};
      const yr = new Date(r.closed_on || r.created_at || new Date()).getFullYear();
      const numCode = String(r.lead_db_id || r.user_id || '').padStart(5, '0');
      const nocNumber = `NOC-FS-${yr}-${numCode}`;

      // Fetch recovery agent and verifying officer from pre-batched panel_logs map
      const verif = r.lead_db_id ? verifLogsMap.get(r.lead_db_id) : null;
      const verifiedOfficer = verif?.user_name || r.officer_name || '';

      const recov = r.lead_db_id ? recovLogsMap.get(r.lead_db_id) : null;
      const recoveryOfficer = r.collection_agent || recov?.user_name || '';

      closedList.push({
        id: r.loan_id,
        dbId: r.lead_db_id || r.loan_db_id,
        loanDbId: r.loan_db_id,
        leadDbId: r.lead_db_id,
        leadNumber: r.lead_number,
        cid: r.user_id ? String(r.user_id) : (r.lead_db_id ? String(r.lead_db_id) : ''),
        userId: r.user_id,
        customer: r.borrower || 'Borrower Account',
        phone: r.phone,
        email: r.email,
        product: r.purpose ? String(r.purpose).replace(/_/g, ' ').toUpperCase() : 'PERSONAL LOAN',
        cycleTag: r.is_reloan ? (r.reloan_cycle ? `Cycle ${parseInt(String(r.reloan_cycle).replace(/\D/g, '') || '1') + 1} (Reloan ${r.reloan_cycle})` : 'Reloan Cycle') : 'Cycle 1 (Fresh Loan)',
        isReloan: Boolean(r.is_reloan),
        reloanCycle: r.reloan_cycle || null,
        principal: approvedAmt,
        processingFee,
        gst,
        disbursed: netDisbursedAmt,
        rate: formatLoanRate(dailyRatePercent),
        dailyRatePercent,
        tenure: `${tenureDays}d`,
        tenureDays,
        disburseDate: safeFormatDate(r.disbursed_on, r.created_at),
        disburseTime: formatToIST(r.disbursed_on || r.created_at),
        dueDate: safeFormatDate(r.due_date, r.created_at),
        dueDateTime: formatToIST(r.due_date || r.created_at),
        closedDate: safeFormatDate(r.closed_on, r.created_at),
        closedTime: formatToIST(r.closed_on || r.created_at),
        daysElapsed,
        maturityPayable: maturityPayableAmt,
        accruedInterest: dynamicAccruedInterest,
        accruedDue: dynamicAccruedDue,
        totalPaid,
        outstanding: 0,
        interestEarned,
        interestSaved,
        discountGiven,
        waiverGiven,
        totalBenefitGiven,
        closureType,
        closureTypeBadge,
        status: 'Closed',
        branchId: r.branch_id || null,
        branchName: r.branch_name || null,
        branchCode: r.branch_code || null,
        closedOfficer: r.officer_name || 'Accounts Desk',
        repaymentTrack: '100% Settled (0 DPD)',
        dpd: 0,
        nocStatus: 'Issued',
        nocNumber,
        nocIssuedAt: safeFormatDate(r.closed_on, r.created_at),
        bankReference: latestTxn.transactionRef || '—',
        paymentMethod: latestTxn.paymentMethod || 'Bank Transfer',
        paymentRemarks: latestTxn.remarks || 'Loan fully settled and closed.',
        proofUrl: latestTxn.proofUrl || null,
        repayments: allTxns,
        createdAt: r.ist_date_key ? `${r.ist_date_key}T10:00:00.000Z` : (r.created_at ? new Date(r.created_at).toISOString() : null),
        branchId: r.branch_id || null,
        branchName: r.branch_name || null,
        branchCode: r.branch_code || null,

        // Exact 28 Canonical Institutional Closed Loan Ledger Fields
        leadId: r.lead_db_id || r.id,
        stateName: toTitleCase(r.state),
        cityName: toTitleCase(r.city),
        loanNo: r.loan_id,
        customerName: (r.borrower || 'Customer').toUpperCase(),
        pancard: (r.pan_number || '—').toUpperCase(),
        userType: r.is_reloan || r.reloan_cycle ? 'REPEAT' : 'NEW',
        loanAmount: approvedAmt,
        loanRepayAmount: maturityPayableAmt,
        roi: dailyRatePercent,
        loanDisburseDate: safeFormatDate(r.disbursed_on, r.created_at),
        loanRepayDate: safeFormatDate(r.due_date, r.created_at),
        dateOfReceive: safeFormatDate(latestTxn.paymentDate || r.closed_on, r.created_at),
        loanStatus: 'CLOSED',
        paymentMode: (latestTxn.paymentMethod || 'Bank Transfer').toUpperCase(),
        discount: totalBenefitGiven,
        totalReceivedAmount: totalPaid,
        recoveryBy: String(recoveryOfficer).toUpperCase(),
        recoveryDate: latestTxn.paymentTime || formatToIST(r.closed_on),
        verifiedBy: String(verifiedOfficer).toUpperCase(),
        verifiedDate: formatToIST(r.updated_at || r.closed_on),
        companyAccount: r.company_account_name || '',
        refrenceNumber: latestTxn.transactionRef || '—',
        remark: (latestTxn.remarks || 'LOAN CLOSED').toUpperCase(),
        branchId: r.branch_id || null,
        branchName: r.branch_name || null,
        branchCode: r.branch_code || null,
        noc: 'NO',
        nocSentBy: '',
        nocSentDateTime: ''
      });
    }

    return {
      data: closedList,
      total: closedList.length || countResult[0]?.total || 0,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10)
    };
  },

  /**
   * Close a loan account and issue completion entry
   */
  async closeLoanAccount(loanId, { closureType = 'Fully Repaid', settleAmount, remarks, adminName = 'Master Admin' } = {}) {
    const numericId = String(loanId).replace(/[^0-9]/g, '');

    await pool.query(
      `UPDATE leads SET status = 'CLOSED', current_stage = 'CLOSED', updated_at = NOW() WHERE id = ? OR lead_number = ?`,
      [numericId, loanId]
    ).catch(() => {});

    await pool.query(
      `UPDATE loans SET status = 'CLOSED', updated_at = NOW() WHERE lead_id = ? OR id = ? OR loan_account_number = ?`,
      [numericId, numericId, loanId]
    ).catch(() => {});

    // Insert into panel_logs for audit
    try {
      await pool.query(`
        INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at)
        VALUES (?, 1, 'ACCOUNTS', ?, 'LOAN_ACCOUNT_CLOSED', ?, NOW())
      `, [numericId, adminName, `Loan account marked CLOSED (${closureType}). Settled Amount: ₹${settleAmount || 'N/A'}. Remarks: ${remarks || 'Full repayment cleared'}`]);
    } catch {}

    const yr = new Date().getFullYear();
    const nocNumber = `NOC-FS-${yr}-${String(numericId).padStart(5, '0')}`;

    return {
      success: true,
      message: `Loan ${loanId} marked as CLOSED successfully. NOC Reference: ${nocNumber}`,
      nocNumber,
      closedAt: new Date().toISOString()
    };
  },

  /**
   * Audit-controlled edit of loan account
   */
  async updateLoanAudit(loanId, field, newVal, reason, adminName = 'Master Admin') {
    const numericId = String(loanId).replace(/[^0-9]/g, '');
    
    // Map field to DB column
    const fieldMap = {
      approved: 'approved_amount',
      tenure: 'loan_purpose',
      rate: 'notes'
    };

    const col = fieldMap[field] || field;
    await pool.query(`UPDATE leads SET \`${col}\` = ?, updated_at = NOW() WHERE id = ?`, [newVal, numericId]).catch(() => {});
    await pool.query(`UPDATE loans SET principal_amount = ? WHERE lead_id = ? OR id = ?`, [newVal, numericId, numericId]).catch(() => {});

    // Insert into panel_logs as immutable audit trail
    try {
      await pool.query(`
        INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at)
        VALUES (?, 1, 'ADMIN', ?, 'LOAN_AUDIT_EDIT', ?, NOW())
      `, [numericId, adminName, `Modified ${field} to ${newVal}. Reason: ${reason} (Loan Ref: ${loanId})`]);
    } catch {}

    return { success: true, loanId, field, newVal, reason };
  },

  /**
   * Fetch all Reloans (Repeat Loans: R1, R2, R3, etc.)
   * Includes complete prior loan history chain and repayment track
   */
  async getReloans({ page = 1, limit = 500, cycle = 'all', status = 'all', search = '', timeframe = 'all', startDate = '', endDate = '' } = {}) {
    const offset = (page - 1) * limit;

    let dbReloans = [];
    try {
      // 1. Fetch from reloans table
      const [reloansRows] = await pool.query(`
        SELECT 
          r.*,
          u.name as user_name,
          u.mobile_number,
          u.email as user_email,
          u.pan_number,
          u.city,
          u.state,
          u.employer_name as user_employer,
          u.monthly_income as user_income,
          l.lead_number,
          l.loan_purpose,
          l.approved_amount as lead_approved_amount,
          l.requested_amount as lead_requested_amount,
          l.disbursed_amount as lead_disbursed_amount,
          l.repayment_amount as lead_repayment_amount,
          l.repayment_date as lead_repayment_date,
          l.tenure_days as lead_tenure_days,
          l.roi as lead_roi,
          l.source as lead_source,
          cam.net_disbursed_amount as cam_net_disbursed,
          cam.total_amount_payable as cam_total_payable,
          cam.roi_daily_percent as cam_roi,
          cam.tenure_days as cam_tenure,
          cam.processing_fee as cam_fee,
          cam.gst_on_processing_fee as cam_gst,
          cam.repay_date as cam_repay_date,
          (SELECT d2.amount FROM disbursements d2 WHERE d2.user_id = r.user_id AND d2.disbursed_at >= DATE_SUB(r.created_at, INTERVAL 1 DAY) ORDER BY d2.disbursed_at DESC LIMIT 1) as disb_amount,
          (SELECT MAX(d2.disbursed_at) FROM disbursements d2 WHERE d2.user_id = r.user_id AND d2.disbursed_at >= DATE_SUB(r.created_at, INTERVAL 1 DAY)) as disb_date,
          COALESCE((
            SELECT SUM(lr.amount)
            FROM loan_repayments lr
            WHERE lr.status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')
              AND (
                lr.loan_id = r.reloan_number
                OR lr.loan_id = CONCAT('RLN-', r.id)
                OR (
                  lr.user_id = r.user_id
                  AND r.user_id IS NOT NULL
                  AND COALESCE(lr.loan_id, '') != COALESCE(prev_ln.loan_account_number, '')
                  AND COALESCE(lr.payment_time, lr.created_at) >= COALESCE(r.created_at, '1970-01-01')
                )
              )
          ), 0) as current_reloan_paid,
          COALESCE(l.branch_id, pu_tc.branch_id, pu_cm.branch_id) as branch_id,
          b.name as branch_name,
          b.code as branch_code,
          COALESCE(
            pu_tc.name,
            (SELECT tpl.user_name FROM telecaller_panel_logs tpl LEFT JOIN panel_users pu_t2 ON tpl.panel_user_id = pu_t2.id WHERE tpl.lead_id = l.id AND (pu_t2.id IS NULL OR UPPER(pu_t2.role) IN ${TC_ROLE_SQL}) ORDER BY tpl.id DESC LIMIT 1)
          ) as telecaller_name,
          pu_cm.name as credit_name
        FROM reloans r
        JOIN users u ON r.user_id = u.id
        LEFT JOIN leads l ON (r.lead_id = l.id)
        LEFT JOIN loans prev_ln ON prev_ln.id = r.previous_loan_id
        LEFT JOIN (SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))) cam ON (cam.lead_id = l.id OR (cam.user_id = r.user_id AND r.user_id IS NOT NULL)) AND cam.created_at >= DATE_SUB(r.created_at, INTERVAL 1 HOUR)
        LEFT JOIN panel_users pu_tc ON (l.assigned_to = pu_tc.id AND UPPER(pu_tc.role) IN ${TC_ROLE_SQL})
        LEFT JOIN panel_users pu_cm ON (pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), l.credit_manager_id))
        LEFT JOIN branches b ON (COALESCE(l.branch_id, pu_tc.branch_id, pu_cm.branch_id) = b.id)
        ORDER BY r.id DESC
      `).catch(() => [[]]);

      const processedUserIds = new Set();

      // Pre-batch fetch prior closed leads for all reloan users
      const allReloanUids = [...new Set((reloansRows || []).map(r => r.user_id).filter(Boolean))];
      const allReloanMobiles = [...new Set((reloansRows || []).map(r => r.mobile_number).filter(Boolean))];

      const priorLeadsByUserMobile = new Map();
      if (allReloanUids.length > 0 || allReloanMobiles.length > 0) {
        const [allPriorLeads] = await pool.query(`
          SELECT 
            l.id as lead_id,
            l.user_id,
            l.mobile,
            l.lead_number,
            l.approved_amount,
            l.requested_amount,
            l.status as lead_status,
            l.created_at as lead_created_at,
            l.updated_at as lead_updated_at,
            ln.id as loan_id,
            ln.loan_account_number,
            ln.principal_amount,
            ln.interest_rate,
            ln.tenure_days,
            ln.status as loan_status,
            ln.disbursement_date,
            cam.roi_daily_percent,
            cam.net_disbursed_amount,
            cam.total_amount_payable,
            COALESCE((
              SELECT SUM(CAST(lr.amount AS DECIMAL(15,2)))
              FROM loan_repayments lr
              WHERE lr.status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')
                AND (
                  (lr.user_id IS NOT NULL AND lr.user_id = l.user_id)
                  OR lr.loan_id = l.lead_number
                  OR lr.loan_id = CONCAT('LEAD-', l.id)
                  OR lr.loan_id = ln.loan_account_number
                  OR lr.loan_id = CAST(ln.id AS CHAR)
                  OR lr.loan_id = CAST(l.id AS CHAR)
                )
            ), 0) as actual_total_repaid
          FROM leads l
          LEFT JOIN loans ln ON (ln.lead_id = l.id OR (ln.user_id = l.user_id AND l.user_id IS NOT NULL))
          LEFT JOIN cam_details cam ON cam.id = (SELECT MAX(id) FROM cam_details WHERE lead_id = l.id OR user_id = l.user_id)
          WHERE (l.user_id IN (?) OR l.mobile IN (?))
          ORDER BY l.id ASC
        `, [
          allReloanUids.length > 0 ? allReloanUids : [-1],
          allReloanMobiles.length > 0 ? allReloanMobiles : ['__NONE__']
        ]).catch(() => [[]]);

        for (const pl of (allPriorLeads || [])) {
          if (pl.user_id) {
            const k = `uid_${pl.user_id}`;
            if (!priorLeadsByUserMobile.has(k)) priorLeadsByUserMobile.set(k, []);
            priorLeadsByUserMobile.get(k).push(pl);
          }
          if (pl.mobile) {
            const k = `mob_${pl.mobile}`;
            if (!priorLeadsByUserMobile.has(k)) priorLeadsByUserMobile.set(k, []);
            priorLeadsByUserMobile.get(k).push(pl);
          }
        }
      }

      for (const rln of (reloansRows || [])) {
        const uid = rln.user_id;
        processedUserIds.add(uid);

        // Only show Disbursed/Active or Completed Reloans in the Loans/Reloans register
        const isDisbursedReloan = ['DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'CLOSED', 'Closed', 'COMPLETED'].includes(rln.status) || rln.current_stage === 'DISBURSED';
        if (!isDisbursedReloan) {
          continue;
        }

        // Fast O(1) retrieval of prior closed loans from batch map
        const priorLeadsRaw = [
          ...(uid ? priorLeadsByUserMobile.get(`uid_${uid}`) || [] : []),
          ...(rln.mobile_number ? priorLeadsByUserMobile.get(`mob_${rln.mobile_number}`) || [] : [])
        ];
        const seenLeadDbIds = new Set();
        const priorLeads = [];
        for (const pl of priorLeadsRaw) {
          if (!seenLeadDbIds.has(pl.lead_id)) {
            seenLeadDbIds.add(pl.lead_id);
            priorLeads.push(pl);
          }
        }

        const previousLoans = [];
        (priorLeads || []).forEach((prev, pIdx) => {
          const isClosed = prev.lead_status === 'CLOSED' || prev.loan_status === 'CLOSED' || prev.lead_status === 'COMPLETED';
          const mPrev = computeLoanAmounts({
            principal: prev.principal_amount || prev.approved_amount || prev.requested_amount,
            netDisbursed: prev.net_disbursed_amount,
            storedTotalPayable: prev.total_amount_payable,
            rawDailyRate: prev.roi_daily_percent || prev.interest_rate,
            tenureDays: prev.tenure_days || prev.cam_tenure,
            disbursedOn: prev.disbursement_date || prev.lead_created_at,
            closedOn: prev.lead_updated_at,
            totalPaid: prev.actual_total_repaid,
            isClosed
          });
          const principalAmt = mPrev.principal;
          const prevDisbursed = mPrev.netDisbursed;
          const actualPaid = Number(prev.actual_total_repaid || 0);
          const dailyRatePercent = mPrev.dailyRatePercent;
          const tenureDays = mPrev.tenureDays;
          const daysElapsed = mPrev.daysElapsed;
          const dynamicAccruedInterest = mPrev.accruedInterest;
          const dynamicAccruedDue = mPrev.accruedDue;
          const fullTenurePayable = mPrev.totalPayable;
          const prevTotalPaid = actualPaid > 0 ? actualPaid : (isClosed ? dynamicAccruedDue : 0);
          const yr = new Date(prev.lead_created_at || new Date()).getFullYear();
          const nocNumber = `NOC-FS-${yr}-${String(prev.lead_id || uid).padStart(5, '0')}`;

          previousLoans.push({
            loanId: prev.loan_account_number || prev.lead_number || (prev.lead_id ? 'LEAD-' + prev.lead_id : '—'),
            leadNumber: prev.lead_number || `LEAD-${prev.lead_id}`,
            cycleLabel: pIdx === 0 ? 'Initial Loan (Fresh)' : `Reloan R${pIdx}`,
            cycleTag: pIdx === 0 ? 'Initial' : `R${pIdx}`,
            cycleIndex: pIdx,
            principal: principalAmt,
            sanctionAmount: principalAmt,
            disbursedAmount: prevDisbursed,
            totalPaid: prevTotalPaid,
            tenurePayable: fullTenurePayable,
            accruedDue: dynamicAccruedDue,
            daysElapsed,
            accruedInterest: dynamicAccruedInterest,
            tenure: tenureDays > 0 ? `${tenureDays}d` : '—',
            roi: dailyRatePercent > 0 ? formatLoanRate(dailyRatePercent) : '—',
            roiDaily: dailyRatePercent,
            disbursedDate: safeFormatDate(prev.disbursement_date, prev.lead_created_at),
            closedDate: safeFormatDate(prev.lead_updated_at, prev.lead_created_at),
            repaymentStatus: 'Paid On-Time (0 DPD)',
            repaymentScore: '100% On-Time',
            dpd: 0,
            nocNumber,
            officer: 'Credit Desk'
          });
        });

        const cycleTag = rln.reloan_cycle || 'R1';
        const cycleNum = parseInt(cycleTag.replace(/[^0-9]/g, '') || '1', 10);
        const reqAmt = Number(rln.requested_amount || rln.lead_requested_amount || 0);
        const apprAmt = Number(rln.approved_amount || rln.lead_approved_amount || reqAmt || 0);
        const isCurrentClosed = ['CLOSED', 'Closed', 'COMPLETED'].includes(rln.status);
        const disbDateCurr = rln.disb_date || rln.updated_at || rln.created_at;
        const tDaysCurr = Number(rln.tenure_days || rln.cam_tenure || 0);
        // Reloan due date is strictly derived from the reloan's own disbursement date + tenure (or reloan-era CAM repay_date); never inherit Cycle 0's leads.repayment_date
        const camRepayParsed = (() => {
          if (!rln.cam_repay_date) return null;
          const m = String(rln.cam_repay_date).match(/^(\d{2})-(\d{2})-(\d{4})$/);
          const dt = m ? new Date(`${m[3]}-${m[2]}-${m[1]}T00:00:00+05:30`) : new Date(rln.cam_repay_date);
          if (isNaN(dt.getTime())) return null;
          if (disbDateCurr && dt.getTime() < new Date(disbDateCurr).setHours(0, 0, 0, 0)) return null;
          return dt;
        })();
        const dueDateCurr = camRepayParsed || (tDaysCurr > 0 && disbDateCurr ? new Date(new Date(disbDateCurr).getTime() + tDaysCurr * 24 * 60 * 60 * 1000) : null);

        const mCurr = computeLoanAmounts({
          principal: apprAmt,
          netDisbursed: Number(rln.disb_amount || rln.cam_net_disbursed || 0),
          feesAmount: Number(rln.cam_fee || 0) + Number(rln.cam_gst || 0),
          storedTotalPayable: Number(rln.cam_total_payable || 0),
          rawDailyRate: Number(rln.interest_rate || rln.cam_roi || 0),
          tenureDays: tDaysCurr,
          disbursedOn: disbDateCurr,
          dueDate: dueDateCurr,
          closedOn: isCurrentClosed ? rln.updated_at : null,
          totalPaid: Number(rln.current_reloan_paid || 0),
          isClosed: isCurrentClosed
        });

        const disbAmt = (rln.status === 'DISBURSED' || rln.status === 'ACTIVE' || rln.status === 'CLOSED' || rln.current_stage === 'DISBURSED')
          ? mCurr.netDisbursed
          : 0;

        let displayStatus = 'In Review (Credit)';
        if (rln.status === 'DISBURSED' || rln.status === 'ACTIVE') displayStatus = mCurr.isOverdue ? 'Overdue' : 'Active';
        else if (rln.status === 'CLOSED') displayStatus = 'Closed';
        else if (rln.status === 'REJECTED') displayStatus = 'Rejected';
        else if (rln.status?.includes('SANCTION_ACCEPTED') || rln.status?.includes('SANCTION_APPROVED')) displayStatus = 'Sanction Accepted';
        else if (rln.status?.includes('AGREEMENT_ACCEPTED') || rln.status?.includes('AGREEMENT_SIGNED')) displayStatus = 'Agreement Accepted';
        else if (rln.status?.includes('SANCTION')) displayStatus = 'Sanction Pending';
        else if (rln.status?.includes('AGREEMENT')) displayStatus = 'Agreement Pending';
        else if (rln.status?.includes('ENACH')) displayStatus = 'eNACH Active';

        const prevDisb = previousLoans[previousLoans.length - 1]?.principal || previousLoans[previousLoans.length - 1]?.disbursedAmount || 0;
        const diffBoost = prevDisb > 0 ? Math.max(0, apprAmt - prevDisb) : 0;

        dbReloans.push({
          id: rln.reloan_number || `RLN-${rln.id}`,
          dbId: rln.lead_id || rln.id,
          reloanDbId: rln.id,
          leadNumber: rln.lead_number || `LEAD-${rln.lead_id}`,
          userId: rln.user_id,
          cid: `CUST-${String(rln.user_id).padStart(3, '0')}`,
          borrower: rln.user_name || 'Borrower Account',
          phone: rln.mobile_number || '—',
          email: rln.user_email || '—',
          pan: rln.pan_number || '—',
          city: rln.city || '—',
          state: rln.state || '—',
          employer: rln.employer_name || rln.user_employer || '—',
          salary: Number(rln.monthly_income || rln.user_income || 0),
          cycleTag,
          cycleNumber: cycleNum,
          branchId: rln.branch_id || null,
          branchName: rln.branch_name || null,
          branchCode: rln.branch_code || null,
          isReloan: true,
          totalCompletedCycles: previousLoans.length,
          requestedAmount: reqAmt,
          approvedAmount: apprAmt,
          disbursedAmount: disbAmt,
          totalPayable: mCurr.totalPayable,
          accruedDue: mCurr.accruedDue,
          accruedInterest: mCurr.accruedInterest,
          daysElapsed: mCurr.daysElapsed,
          totalPaid: mCurr.totalPaid,
          outstanding: mCurr.outstandingToday,
          outstandingToday: mCurr.outstandingToday,
          outstandingTotal: mCurr.outstandingTotal,
          dpd: mCurr.dpd,
          tenure: mCurr.tenureDays > 0 ? `${mCurr.tenureDays}d` : '—',
          rate: mCurr.dailyRatePercent > 0 ? formatLoanRate(mCurr.dailyRatePercent) : '—',
          status: displayStatus,
          lifecycleStage: rln.current_stage || 'SENT_TO_CREDIT',
          repaymentTrack: isCurrentClosed ? 'Fully Repaid (0 DPD)' : (mCurr.isOverdue ? `Overdue (${mCurr.dpd} DPD)` : `On-Time (${mCurr.daysRemaining}d Left)`),
          assignedTelecaller: rln.telecaller_name || 'Telecalling Desk',
          assignedCredit: rln.credit_name || 'Credit Underwriting Desk',
          sourcingChannel: rln.lead_source || 'Website (Reloan Portal)',
          disburseDate: disbAmt > 0 ? safeFormatDate(disbDateCurr, rln.created_at) : '—',
          dueDate: dueDateCurr ? safeFormatDate(dueDateCurr, rln.created_at) : (rln.cam_repay_date || '—'),
          createdAt: rln.created_at ? new Date(rln.created_at).toISOString() : new Date().toISOString(),
          previousLoans,
          creditLimitBoost: diffBoost > 0 ? `+ ₹${diffBoost.toLocaleString('en-IN')}` : 'Same Limit'
        });
      }

      // 2. Also check for multi-lead repeat users not already in reloans table
      const [multiLeadsRows] = await pool.query(`
        SELECT 
          u.id as user_id,
          u.name as user_name,
          u.mobile_number,
          u.email as user_email,
          u.pan_number,
          u.city,
          u.state,
          u.employer_name,
          u.monthly_income,
          l.id as lead_id,
          l.lead_number,
          l.requested_amount,
          l.approved_amount,
          l.status as lead_status,
          l.current_stage,
          l.loan_purpose,
          l.source as lead_source,
          l.created_at as lead_created_at,
          l.updated_at as lead_updated_at,
          ln.id as loan_id,
          ln.loan_account_number,
          ln.principal_amount,
          ln.interest_rate,
          ln.tenure_days,
          ln.status as loan_status,
          ln.disbursement_date,
          ln.maturity_date,
          cam.roi_daily_percent,
          cam.net_disbursed_amount,
          cam.tenure_days as cam_tenure,
          cam.total_amount_payable,
          COALESCE(
            pu_tc.name,
            (SELECT tpl.user_name FROM telecaller_panel_logs tpl LEFT JOIN panel_users pu_t2 ON tpl.panel_user_id = pu_t2.id WHERE tpl.lead_id = l.id AND (pu_t2.id IS NULL OR UPPER(pu_t2.role) IN ${TC_ROLE_SQL}) ORDER BY tpl.id DESC LIMIT 1)
          ) as telecaller_name,
          pu_cm.name as credit_name,
          l.branch_id,
          b.name as branch_name,
          b.code as branch_code,
          COALESCE((
            SELECT SUM(CAST(lr.amount AS DECIMAL(15,2)))
            FROM loan_repayments lr
            WHERE lr.status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')
              AND (
                (lr.user_id IS NOT NULL AND lr.user_id = u.id)
                OR lr.loan_id COLLATE utf8mb4_0900_ai_ci = l.lead_number COLLATE utf8mb4_0900_ai_ci
                OR lr.loan_id COLLATE utf8mb4_0900_ai_ci = CONCAT('LEAD-', l.id) COLLATE utf8mb4_0900_ai_ci
                OR lr.loan_id COLLATE utf8mb4_0900_ai_ci = ln.loan_account_number COLLATE utf8mb4_0900_ai_ci
                OR lr.loan_id COLLATE utf8mb4_0900_ai_ci = CAST(ln.id AS CHAR) COLLATE utf8mb4_0900_ai_ci
                OR lr.loan_id COLLATE utf8mb4_0900_ai_ci = CAST(l.id AS CHAR) COLLATE utf8mb4_0900_ai_ci
              )
          ), 0) as actual_total_repaid
        FROM users u
        JOIN leads l ON l.user_id = u.id
        LEFT JOIN loans ln ON ln.lead_id = l.id
        LEFT JOIN (SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))) cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = u.id AND u.id IS NOT NULL))
        LEFT JOIN panel_users pu_tc ON (l.assigned_to = pu_tc.id AND UPPER(pu_tc.role) IN ${TC_ROLE_SQL})
        LEFT JOIN panel_users pu_cm ON pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), l.credit_manager_id)
        LEFT JOIN branches b ON l.branch_id = b.id
        ORDER BY u.id ASC, l.created_at ASC, l.id ASC
      `).catch(() => [[]]);

      const userLeadsMap = new Map();
      (multiLeadsRows || []).forEach(row => {
        const uid = row.user_id;
        if (!processedUserIds.has(uid)) {
          if (!userLeadsMap.has(uid)) userLeadsMap.set(uid, []);
          userLeadsMap.get(uid).push(row);
        }
      });

      userLeadsMap.forEach((userLeads, uid) => {
        if (userLeads.length > 1) {
          userLeads.sort((a, b) => new Date(a.lead_created_at).getTime() - new Date(b.lead_created_at).getTime());
          userLeads.forEach((currentLead, idx) => {
            if (idx > 0) {
              const cycleNumber = idx;
              const cycleTag = `R${cycleNumber}`;
              const previousLoans = [];
              for (let pIdx = 0; pIdx < idx; pIdx++) {
                const prev = userLeads[pIdx];
                const isClosed = prev.lead_status === 'CLOSED' || prev.loan_status === 'CLOSED' || prev.lead_status === 'COMPLETED';
                const mPrev = computeLoanAmounts({
                  principal: prev.principal_amount || prev.approved_amount || prev.requested_amount,
                  netDisbursed: prev.net_disbursed_amount,
                  storedTotalPayable: prev.total_amount_payable,
                  rawDailyRate: prev.roi_daily_percent || prev.interest_rate,
                  tenureDays: prev.tenure_days || prev.cam_tenure,
                  disbursedOn: prev.disbursement_date || prev.lead_created_at,
                  closedOn: prev.lead_updated_at,
                  totalPaid: prev.actual_total_repaid,
                  isClosed
                });
                const principalAmt = mPrev.principal;
                const prevDisbursed = mPrev.netDisbursed;
                const actualPaid = Number(prev.actual_total_repaid || 0);
                const dailyRatePercent = mPrev.dailyRatePercent;
                const tenureDays = mPrev.tenureDays;
                const daysElapsed = mPrev.daysElapsed;
                const dynamicAccruedInterest = mPrev.accruedInterest;
                const dynamicAccruedDue = mPrev.accruedDue;
                const fullTenurePayable = mPrev.totalPayable;
                const prevTotalPaid = actualPaid > 0 ? actualPaid : (isClosed ? dynamicAccruedDue : 0);
                const yr = new Date(prev.lead_created_at || new Date()).getFullYear();
                const nocNumber = `NOC-FS-${yr}-${String(prev.lead_id || prev.user_id).padStart(5, '0')}`;

                previousLoans.push({
                  loanId: prev.loan_account_number || prev.lead_number || (prev.lead_id ? 'LEAD-' + prev.lead_id : '—'),
                  leadNumber: prev.lead_number || (prev.lead_id ? 'LEAD-' + prev.lead_id : '—'),
                  cycleLabel: pIdx === 0 ? 'Initial Loan (Fresh)' : `Reloan R${pIdx}`,
                  cycleTag: pIdx === 0 ? 'Initial' : `R${pIdx}`,
                  cycleIndex: pIdx,
                  principal: principalAmt,
                  sanctionAmount: principalAmt,
                  disbursedAmount: prevDisbursed,
                  totalPaid: prevTotalPaid,
                  tenurePayable: fullTenurePayable,
                  accruedDue: dynamicAccruedDue,
                  daysElapsed,
                  accruedInterest: dynamicAccruedInterest,
                  tenure: tenureDays > 0 ? `${tenureDays}d` : '—',
                  roi: dailyRatePercent > 0 ? formatLoanRate(dailyRatePercent) : '—',
                  roiDaily: dailyRatePercent,
                  disbursedDate: safeFormatDate(prev.disbursement_date, prev.lead_created_at),
                  closedDate: safeFormatDate(prev.lead_updated_at, prev.lead_created_at),
                  repaymentStatus: 'Paid On-Time (0 DPD)',
                  repaymentScore: '100% On-Time',
                  dpd: 0,
                  nocNumber,
                  officer: prev.credit_name || prev.telecaller_name || 'Credit Desk'
                });
              }

              const isLeadDisbursed = ['DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'CLOSED', 'Closed', 'COMPLETED'].includes(currentLead.loan_status || currentLead.lead_status) || currentLead.current_stage === 'DISBURSED';
              if (!isLeadDisbursed) {
                return;
              }

              const isCurrClosed = ['CLOSED', 'Closed', 'COMPLETED'].includes(currentLead.loan_status || currentLead.lead_status);
              const mCurr = computeLoanAmounts({
                principal: currentLead.principal_amount || currentLead.approved_amount || currentLead.requested_amount,
                netDisbursed: currentLead.net_disbursed_amount,
                storedTotalPayable: currentLead.total_amount_payable,
                rawDailyRate: currentLead.roi_daily_percent || currentLead.interest_rate,
                tenureDays: currentLead.tenure_days || currentLead.cam_tenure,
                disbursedOn: currentLead.disbursement_date || currentLead.lead_created_at,
                dueDate: currentLead.maturity_date,
                closedOn: isCurrClosed ? currentLead.lead_updated_at : null,
                totalPaid: currentLead.actual_total_repaid,
                isClosed: isCurrClosed
              });
              const approvedAmt = mCurr.principal;
              const disbursedAmt = mCurr.netDisbursed;

              let currentStatus = currentLead.loan_status || currentLead.lead_status || 'Active';
              if (['DISBURSED', 'ACTIVE', 'Disbursed', 'Active'].includes(currentStatus)) {
                currentStatus = mCurr.isOverdue ? 'Overdue' : 'Active';
              } else if (['CLOSED', 'Closed', 'COMPLETED'].includes(currentStatus)) {
                currentStatus = 'Closed';
              }

              const prevPrincipal = previousLoans[previousLoans.length - 1]?.principal || previousLoans[previousLoans.length - 1]?.disbursedAmount || 0;
              const boostAmt = prevPrincipal > 0 ? Math.max(0, approvedAmt - prevPrincipal) : 0;

              dbReloans.push({
                id: currentLead.loan_account_number || currentLead.lead_number || (currentLead.lead_id ? 'LEAD-' + currentLead.lead_id : '—'),
                dbId: currentLead.lead_id,
                leadNumber: currentLead.lead_number || `LEAD-${currentLead.lead_id}`,
                userId: currentLead.user_id,
                cid: `CUST-${String(currentLead.user_id).padStart(3, '0')}`,
                borrower: currentLead.user_name || 'Borrower Account',
                phone: currentLead.mobile_number || '—',
                email: currentLead.user_email || '—',
                pan: currentLead.pan_number || '—',
                city: currentLead.city || '—',
                state: currentLead.state || '—',
                employer: currentLead.employer_name || '—',
                salary: Number(currentLead.monthly_income || 0),
                cycleTag,
                cycleNumber,
                branchId: currentLead.branch_id || null,
                branchName: currentLead.branch_name || null,
                branchCode: currentLead.branch_code || null,
                isReloan: true,
                totalCompletedCycles: previousLoans.length,
                requestedAmount: Number(currentLead.requested_amount || approvedAmt),
                approvedAmount: approvedAmt,
                disbursedAmount: disbursedAmt,
                totalPayable: mCurr.totalPayable,
                accruedDue: mCurr.accruedDue,
                accruedInterest: mCurr.accruedInterest,
                daysElapsed: mCurr.daysElapsed,
                totalPaid: mCurr.totalPaid,
                outstanding: mCurr.outstandingToday,
                outstandingToday: mCurr.outstandingToday,
                outstandingTotal: mCurr.outstandingTotal,
                dpd: mCurr.dpd,
                tenure: mCurr.tenureDays > 0 ? `${mCurr.tenureDays}d` : '—',
                rate: mCurr.dailyRatePercent > 0 ? formatLoanRate(mCurr.dailyRatePercent) : '—',
                status: currentStatus,
                lifecycleStage: currentLead.current_stage || 'DISBURSED',
                repaymentTrack: isCurrentClosed ? 'Fully Repaid (0 DPD)' : (mCurr.isOverdue ? `Overdue (${mCurr.dpd} DPD)` : `On-Time (${mCurr.daysRemaining}d Left)`),
                assignedTelecaller: currentLead.telecaller_name || 'Telecalling Desk',
                assignedCredit: currentLead.credit_name || 'Credit Underwriting Desk',
                sourcingChannel: currentLead.lead_source || 'Direct App',
                disburseDate: safeFormatDate(currentLead.disbursement_date, currentLead.lead_created_at),
                dueDate: currentLead.maturity_date ? safeFormatDate(currentLead.maturity_date, currentLead.lead_created_at) : '—',
                createdAt: currentLead.lead_created_at ? new Date(currentLead.lead_created_at).toISOString() : new Date().toISOString(),
                previousLoans,
                creditLimitBoost: boostAmt > 0 ? `+ ₹${boostAmt.toLocaleString('en-IN')}` : 'Same Limit'
              });
            }
          });
        }
      });
    } catch (err) {
      console.warn('[getReloans DB query error]:', err.message);
    }

    const allBaseReloans = dbReloans;

    // Compute Metrics & KPI Stats
    const totalCount = allBaseReloans.length;
    const r1List = allBaseReloans.filter(r => r.cycleTag === 'R1');
    const r2List = allBaseReloans.filter(r => r.cycleTag === 'R2');
    const r3PlusList = allBaseReloans.filter(r => r.cycleNumber >= 3 || r.cycleTag === 'R3' || r.cycleTag === 'R4' || r.cycleTag === 'R5');
    const activeList = allBaseReloans.filter(r => ['Active', 'Disbursed', 'eNACH Active', 'CAM Approved'].includes(r.status));
    const closedList = allBaseReloans.filter(r => r.status === 'Closed');

    const totalVolume = allBaseReloans.reduce((sum, r) => sum + (r.approvedAmount || r.requestedAmount || r.disbursedAmount || 0), 0);
    const r1Volume = r1List.reduce((sum, r) => sum + (r.approvedAmount || r.requestedAmount || r.disbursedAmount || 0), 0);
    const r2Volume = r2List.reduce((sum, r) => sum + (r.approvedAmount || r.requestedAmount || r.disbursedAmount || 0), 0);
    const r3PlusVolume = r3PlusList.reduce((sum, r) => sum + (r.approvedAmount || r.requestedAmount || r.disbursedAmount || 0), 0);

    const stats = {
      totalReloans: totalCount,
      totalReloanAmount: totalVolume,
      r1Count: r1List.length,
      r1Amount: r1Volume,
      r2Count: r2List.length,
      r2Amount: r2Volume,
      r3PlusCount: r3PlusList.length,
      r3PlusAmount: r3PlusVolume,
      activeCount: activeList.length,
      closedCount: closedList.length,
      onTimeRepaymentRate: 100,
      avgTicketSize: totalCount > 0 ? Math.round(totalVolume / totalCount) : 0,
      avgTenure: '30 Days'
    };

    // Filter rows for Table view
    let filteredReloans = [...allBaseReloans];

    if (cycle && cycle !== 'all') {
      const cy = cycle.toUpperCase();
      if (cy === 'R1') {
        filteredReloans = filteredReloans.filter(r => r.cycleTag === 'R1');
      } else if (cy === 'R2') {
        filteredReloans = filteredReloans.filter(r => r.cycleTag === 'R2');
      } else if (cy === 'R3' || cy === 'R3+' || cy === 'R3_PLUS') {
        filteredReloans = filteredReloans.filter(r => r.cycleNumber >= 3 || r.cycleTag === 'R3' || r.cycleTag === 'R4' || r.cycleTag === 'R5');
      }
    }

    if (status && status !== 'all') {
      const st = status.toLowerCase();
      filteredReloans = filteredReloans.filter(r => String(r.status || '').toLowerCase().includes(st) || String(r.lifecycleStage || '').toLowerCase().includes(st));
    }

    if (search) {
      const q = search.toLowerCase();
      filteredReloans = filteredReloans.filter(r =>
        (r.borrower && r.borrower.toLowerCase().includes(q)) ||
        (r.phone && r.phone.includes(q)) ||
        (r.email && r.email.toLowerCase().includes(q)) ||
        (r.leadNumber && r.leadNumber.toLowerCase().includes(q)) ||
        (r.id && r.id.toLowerCase().includes(q)) ||
        (r.pan && r.pan.toLowerCase().includes(q)) ||
        (r.cid && r.cid.toLowerCase().includes(q)) ||
        (r.cycleTag && r.cycleTag.toLowerCase().includes(q))
      );
    }

    filteredReloans.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

    const paginated = filteredReloans.slice(offset, offset + limit);

    return {
      data: paginated,
      total: filteredReloans.length,
      stats,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10)
    };
  }
};

export default loanModel;
