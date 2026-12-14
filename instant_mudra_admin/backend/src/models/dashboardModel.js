import pool from '../config/db.js';
import { formatToIST, safeFormatDate } from '../utils/dateHelper.js';
import { rejectedLoanModel } from './rejectedLoanModel.js';
import { resolveCustomerReferral } from './userModel.js';
import { resolveBureauScore } from '../utils/bureauHelper.js';
import { TC_ROLE_SQL, fetchLeadAssignmentHistoryRows } from '../utils/officerRoleHelper.js';
import misReportModel from './misReportModel.js';

const dashboardCache = new Map();
const DASHBOARD_CACHE_TTL = 30 * 1000; // 30 seconds

function getTimeframeFilter(col, period) {
  if (typeof period === 'string' && period.startsWith('custom:')) {
    const parts = period.split(':');
    const start = parts[1];
    const end = parts[2] || start;
    return `(${col} >= '${start} 00:00:00' AND ${col} <= '${end} 23:59:59')`;
  }

  if (period === 'today') {
    return `(${col} >= CURDATE() AND ${col} < CURDATE() + INTERVAL 1 DAY)`;
  }
  if (period === 'yesterday') {
    return `(${col} >= CURDATE() - INTERVAL 1 DAY AND ${col} < CURDATE())`;
  }
  if (period === 'this_week') {
    return `(${col} >= DATE_SUB(CURDATE(), INTERVAL (WEEKDAY(CURDATE())) DAY) AND ${col} < CURDATE() + INTERVAL 1 DAY)`;
  }
  if (period === 'this_month') {
    return `(${col} >= DATE_FORMAT(CURDATE(), '%Y-%m-01') AND ${col} < DATE_FORMAT(CURDATE() + INTERVAL 1 MONTH, '%Y-%m-01'))`;
  }
  if (period === 'previous_month') {
    return `(${col} >= DATE_FORMAT(CURDATE() - INTERVAL 1 MONTH, '%Y-%m-01') AND ${col} < DATE_FORMAT(CURDATE(), '%Y-%m-01'))`;
  }
  if (period === 'this_year') {
    return `(${col} >= DATE_FORMAT(CURDATE(), '%Y-01-01') AND ${col} < DATE_FORMAT(CURDATE() + INTERVAL 1 YEAR, '%Y-01-01'))`;
  }
  return '1=1';
}

function parseDmySlashToYmd(dateStr) {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  const ymd = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymd) return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  return null;
}

function getIstDateBounds(period) {
  if (!period || period === 'total') return null;
  if (typeof period === 'string' && period.startsWith('custom:')) {
    const parts = period.split(':');
    const start = parts[1];
    const end = parts[2] || start;
    return start ? { start, end } : null;
  }
  const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const [y, m, d] = todayIst.split('-').map(Number);
  const utcBase = new Date(Date.UTC(y, m - 1, d));
  const fmt = (dt) => dt.toISOString().slice(0, 10);

  if (period === 'today') return { start: todayIst, end: todayIst };
  if (period === 'yesterday') {
    const prev = new Date(utcBase);
    prev.setUTCDate(prev.getUTCDate() - 1);
    const yStr = fmt(prev);
    return { start: yStr, end: yStr };
  }
  if (period === 'this_week') {
    const dow = (utcBase.getUTCDay() + 6) % 7; // Mon = 0 .. Sun = 6
    const mon = new Date(utcBase);
    mon.setUTCDate(mon.getUTCDate() - dow);
    return { start: fmt(mon), end: todayIst };
  }
  if (period === 'this_month') {
    return { start: `${String(y)}-${String(m).padStart(2, '0')}-01`, end: fmt(new Date(Date.UTC(y, m, 0))) };
  }
  if (period === 'previous_month') {
    const pmStart = new Date(Date.UTC(y, m - 2, 1));
    const pmEnd = new Date(Date.UTC(y, m - 1, 0));
    return { start: fmt(pmStart), end: fmt(pmEnd) };
  }
  if (period === 'this_year') {
    return { start: `${y}-01-01`, end: `${y}-12-31` };
  }
  return null;
}

async function computeTimeframeMetrics(period, registerRows = null) {
  let totalLeads = 0;
  try {
    const [userRows] = await pool.query(`SELECT COUNT(*) as c FROM users WHERE ${getTimeframeFilter('created_at', period)}`);
    totalLeads = Number(userRows[0]?.c || 0);
  } catch { }

  let totalDisbursed = 0;
  let totalPrincipal = 0;
  let activeLoansCount = 0;
  if (Array.isArray(registerRows)) {
    const bounds = getIstDateBounds(period);
    for (const row of registerRows) {
      if (bounds) {
        const ymd = parseDmySlashToYmd(row[17]);
        if (!ymd || ymd < bounds.start || ymd > bounds.end) continue;
      }
      activeLoansCount += 1;
      totalPrincipal += Number(row[5] || 0);
      totalDisbursed += Number(row[6] || 0);
    }
  } else {
    try {
      const [disbRows] = await pool.query(`
        SELECT 
          COUNT(DISTINCT l.id) as count,
          COALESCE(SUM(l.s_net), 0) as s_net,
          COALESCE(SUM(l.s_principal), 0) as s_principal
        FROM (
          SELECT 
            l.id,
            CAST(COALESCE(MAX(d.amount), MAX(cam.net_disbursed_amount), MAX(ln.principal_amount), MAX(l.approved_amount), MAX(l.requested_amount), 0) AS DECIMAL(15,2)) as s_net,
            CAST(COALESCE(MAX(ln.principal_amount), MAX(l.approved_amount), MAX(l.requested_amount), 0) AS DECIMAL(15,2)) as s_principal,
            COALESCE(MAX(d.disbursed_at), MAX(ln.disbursement_date), MAX(l.updated_at), MAX(l.created_at)) as disbursed_date
          FROM leads l
          LEFT JOIN users u ON l.user_id = u.id
          LEFT JOIN loans ln ON ln.lead_id = l.id
          LEFT JOIN (
            SELECT user_id, MAX(amount) as amount, MAX(disbursed_at) as disbursed_at FROM disbursements GROUP BY user_id
          ) d ON (d.user_id = l.user_id OR d.user_id = u.id)
          LEFT JOIN (
            SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))
          ) cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
          WHERE (
            l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'COMPLETED', 'CLOSED')
            OR l.current_stage = 'DISBURSED'
            OR (
              ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED', 'CLOSED')
              AND COALESCE(l.status, '') NOT IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED')
            )
          )
          AND NOT (COALESCE(l.status, '') IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED') AND d.disbursed_at IS NULL)
          GROUP BY l.id
        ) l
        WHERE 1=1
        ${period !== 'total' ? `AND ${getTimeframeFilter('l.disbursed_date', period)}` : ''}
      `);
      totalDisbursed = Number(disbRows[0]?.s_net || 0);
      totalPrincipal = Number(disbRows[0]?.s_principal || 0);
      activeLoansCount = Number(disbRows[0]?.count || 0);
    } catch (e) {
      console.warn('[Dashboard] computeTimeframeMetrics disbursed note:', e.message);
    }
  }

  let totalRepayable = 0;
  let totalOutstanding = 0;
  try {
    const dueExpr = `COALESCE(cam.repay_date, ln.maturity_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, l.created_at), INTERVAL COALESCE(cam.tenure_days, ln.tenure_days, 30) DAY))`;

    const [dueRows] = await pool.query(`
      SELECT 
        l.id as lead_id,
        CAST(COALESCE(NULLIF(MAX(ln.total_payable), 0), NULLIF(MAX(cam.total_amount_payable), 0), NULLIF(MAX(l.repayment_amount), 0), NULLIF(MAX(ln.principal_amount), 0), NULLIF(MAX(l.approved_amount), 0), 0) AS DECIMAL(15,2)) as repayable,
        COALESCE((SELECT SUM(amount) FROM loan_repayments lr WHERE lr.loan_id = MAX(ln.id) AND lr.status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')), 0) as paid_amount,
        COALESCE(MAX(cam.repay_date), MAX(ln.maturity_date), DATE_ADD(COALESCE(MAX(d.disbursed_at), MAX(ln.disbursement_date), MAX(l.updated_at), MAX(l.created_at)), INTERVAL COALESCE(MAX(cam.tenure_days), MAX(ln.tenure_days), 30) DAY)) as due_date
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN loans ln ON ln.lead_id = l.id
      LEFT JOIN (
        SELECT user_id, MAX(amount) as amount, MAX(disbursed_at) as disbursed_at FROM disbursements GROUP BY user_id
      ) d ON (d.user_id = l.user_id OR d.user_id = u.id)
      LEFT JOIN (
        SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))
      ) cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
      WHERE (
        l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active')
        OR l.current_stage = 'DISBURSED'
        OR (
          ln.status = 'ACTIVE'
          AND COALESCE(l.status, '') NOT IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED')
        )
      )
      AND NOT (COALESCE(l.status, '') IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED') AND d.disbursed_at IS NULL)
      ${period !== 'total' ? `AND ${getTimeframeFilter(dueExpr, period)}` : ''}
      GROUP BY l.id
    `);

    dueRows.forEach(r => {
      const rep = Number(r.repayable || 0);
      const paid = Number(r.paid_amount || 0);
      const bal = Math.max(0, rep - paid);
      totalRepayable += rep;
      totalOutstanding += bal;
    });
  } catch (e) {
    console.warn('[Dashboard] computeTimeframeMetrics collections note:', e.message);
  }

  let totalCollected = 0;
  try {
    const [colRows] = await pool.query(`
      SELECT COALESCE(SUM(CAST(amount_received AS DECIMAL(15,2))), 0) as s 
      FROM collections 
      WHERE CAST(amount_received AS DECIMAL(15,2)) > 0
        AND ${getTimeframeFilter('COALESCE(last_payment_date, created_at)', period)}
    `);
    totalCollected = Number(colRows[0]?.s || 0);

    if (totalCollected === 0) {
      const [lrRows] = await pool.query(`
        SELECT COALESCE(SUM(CAST(amount AS DECIMAL(15,2))), 0) as s 
        FROM loan_repayments 
        WHERE status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')
          ${period !== 'total' ? `AND ${getTimeframeFilter('COALESCE(payment_time, created_at)', period)}` : ''}
      `);
      totalCollected = Number(lrRows[0]?.s || 0);
    }
  } catch (e) {
    console.warn('[Dashboard] computeTimeframeMetrics collected note:', e.message);
  }

  return {
    totalLeads,
    totalDisbursed,
    totalPrincipal,
    totalRepayable,
    totalOutstanding,
    totalCollected,
    activeLoansCount
  };
}

export const dashboardModel = {
  async getDashboardData(timeframe = 'today') {
    try {
      const isCustom = typeof timeframe === 'string' && timeframe.startsWith('custom:');
      const validTimeframes = ['today', 'yesterday', 'this_week', 'this_month', 'previous_month', 'this_year', 'total'];
      const activePeriod = isCustom ? timeframe : (validTimeframes.includes(timeframe.toLowerCase()) ? timeframe.toLowerCase() : 'today');

      const cacheKey = String(timeframe || 'today');
      const cached = dashboardCache.get(cacheKey);
      if (cached && (Date.now() - cached.ts < DASHBOARD_CACHE_TTL)) {
        return cached.data;
      }

      const disbRegister = await misReportModel
        .getReportData('DISBURSEMENT_REPORT', { limit: 50000 })
        .catch(() => null);
      const registerRows = Array.isArray(disbRegister?.rows) ? disbRegister.rows : null;

      const [
        todayStats,
        yesterdayStats,
        thisWeekStats,
        thisMonthStats,
        previousMonthStats,
        thisYearStats,
        totalStats,
        customStats
      ] = await Promise.all([
        computeTimeframeMetrics('today', registerRows),
        computeTimeframeMetrics('yesterday', registerRows),
        computeTimeframeMetrics('this_week', registerRows),
        computeTimeframeMetrics('this_month', registerRows),
        computeTimeframeMetrics('previous_month', registerRows),
        computeTimeframeMetrics('this_year', registerRows),
        computeTimeframeMetrics('total', registerRows),
        isCustom ? computeTimeframeMetrics(timeframe, registerRows) : Promise.resolve(null)
      ]);

      const timeframeBreakdown = {
        today: todayStats,
        yesterday: yesterdayStats,
        this_week: thisWeekStats,
        this_month: thisMonthStats,
        previous_month: previousMonthStats,
        this_year: thisYearStats,
        total: totalStats,
        ...(isCustom && customStats ? { [timeframe]: customStats, custom: customStats } : {})
      };

      const currentStats = isCustom && customStats ? customStats : (timeframeBreakdown[activePeriod] || todayStats);

      // 1. Total Customers / Leads strictly matching users (Unique Borrowers)
      const [usersCount] = await pool.query('SELECT COUNT(*) as total FROM users');
      const totalCustomersAllTime = Number(usersCount[0]?.total || 0);
      const totalApplications = totalCustomersAllTime;

      // 2. Queue metrics (Telecaller -> Credit -> Sanction -> Accounts -> Collection)
      const [pendingCounts] = await pool.query(`
        SELECT 
          SUM(CASE WHEN status IN ('SENT_TO_CREDIT', 'CREDIT_PENDING', 'CREDIT_IN_PROGRESS', 'CREDIT_HOLD') OR current_stage = 'CREDIT' THEN 1 ELSE 0 END) as credit_pending,
          SUM(CASE WHEN status IN ('SENT_TO_SANCTION', 'SANCTION_PENDING', 'SANCTION_HOLD', 'CAM_SAVED', 'SANCTION_SENT') OR current_stage = 'SANCTION' THEN 1 ELSE 0 END) as sanction_pending,
          SUM(CASE WHEN status IN ('SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'SANCTION_CONFIRMED', 'ENACH_ACTIVE', 'DISBURSED') THEN 1 ELSE 0 END) as credit_approved,
          SUM(CASE WHEN status IN ('Approved', 'SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'ENACH_ACTIVE') AND status != 'DISBURSED' THEN 1 ELSE 0 END) as ready_disbursal,
          COALESCE(SUM(CASE WHEN status IN ('Approved', 'SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'ENACH_ACTIVE') AND status != 'DISBURSED' THEN approved_amount ELSE 0 END), 0) as ready_amount,
          COALESCE(SUM(approved_amount), 0) as total_sanctioned,
          SUM(CASE WHEN dsa_id IS NOT NULL OR dsa_code IS NOT NULL THEN 1 ELSE 0 END) as dsa_leads
        FROM leads
      `);

      const creditPending = Number(pendingCounts[0]?.credit_pending || 0);
      const sanctionPending = Number(pendingCounts[0]?.sanction_pending || 0);
      const creditApprovedCount = Number(pendingCounts[0]?.credit_approved || 0);
      const readyDisbursalCount = Number(pendingCounts[0]?.ready_disbursal || 0);
      const readyDisbursalAmount = Number(pendingCounts[0]?.ready_amount || 0);
      const totalSanctionedAmount = Number(pendingCounts[0]?.total_sanctioned || 0);
      const fcuPending = 0;
      const dsaLeads = Number(pendingCounts[0]?.dsa_leads || 0);

      // 3. Loans & Outstanding
      const now = new Date();
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

      let totalLoans = currentStats.activeLoansCount;
      let totalPrincipal = currentStats.totalPrincipal || 0;
      let monthlyPrincipal = thisMonthStats.totalPrincipal || 0;
      let totalDisbursed = currentStats.totalDisbursed;
      let monthlyDisbursed = thisMonthStats.totalDisbursed;
      let totalOutstanding = currentStats.totalOutstanding || 0;
      let totalRepayable = currentStats.totalRepayable || 0;
      let totalCustomers = currentStats.totalLeads;
      let totalCollected = currentStats.totalCollected;
      let monthlyCollected = thisMonthStats.totalCollected;

      // Overdue & Collections
      let totalOverdue = 0;
      let overdueAccountsCount = 0;
      let npaAccountsCount = 0;
      let npaAtRiskAmount = 0;

      try {
        const [overdueRows] = await pool.query(`
          SELECT 
            COALESCE(SUM(balance_due), 0) as overdue_amt,
            COUNT(*) as overdue_count,
            SUM(CASE WHEN days_overdue > 60 THEN 1 ELSE 0 END) as npa_count,
            COALESCE(SUM(CASE WHEN days_overdue > 60 THEN balance_due ELSE 0 END), 0) as npa_amt
          FROM collections
          WHERE balance_due > 0
        `);

        if (overdueRows.length > 0) {
          totalOverdue = Number(overdueRows[0].overdue_amt || 0);
          overdueAccountsCount = Number(overdueRows[0].overdue_count || 0);
          npaAccountsCount = Number(overdueRows[0].npa_count || 0);
          npaAtRiskAmount = Number(overdueRows[0].npa_amt || 0);
        }
      } catch (e) {
        console.warn('[Dashboard Model] Overdue note:', e.message);
      }

      // Portfolio Health Mix
      const portfolioMix = [
        { name: 'Current (0 DPD)', value: Math.max(0, totalLoans - overdueAccountsCount), color: '#059669' },
        { name: 'SMA-0 (1-30 DPD)', value: Math.max(0, overdueAccountsCount - npaAccountsCount), color: '#F59E0B' },
        { name: 'SMA-1 (31-60 DPD)', value: 0, color: '#EA580C' },
        { name: 'NPA (60+ DPD)', value: npaAccountsCount, color: '#EF4444' }
      ];

      // Monthly Trailing Trend
      const months = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months.push({
          key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
          label: monthNames[d.getMonth()]
        });
      }

      const disbursementTrend = months.map(m => ({
        month: m.label,
        amount: m.key === `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}` ? monthlyDisbursed : 0,
        cases: m.key === `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}` ? totalLoans : 0
      }));

      const collectionTrend = months.map(m => ({
        month: m.label,
        target: 100000,
        collected: m.key === `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}` ? monthlyCollected : 0,
        efficiency: '100%'
      }));

      // Credit Slabs
      const [slabs] = await pool.query(`
        SELECT 
          SUM(CASE WHEN approved_amount < 20000 THEN 1 ELSE 0 END) as micro_cnt,
          COALESCE(SUM(CASE WHEN approved_amount < 20000 THEN approved_amount ELSE 0 END), 0) as micro_amt,
          SUM(CASE WHEN approved_amount >= 20000 AND approved_amount <= 50000 THEN 1 ELSE 0 END) as mid_cnt,
          COALESCE(SUM(CASE WHEN approved_amount >= 20000 AND approved_amount <= 50000 THEN approved_amount ELSE 0 END), 0) as mid_amt,
          SUM(CASE WHEN approved_amount > 50000 THEN 1 ELSE 0 END) as high_cnt,
          COALESCE(SUM(CASE WHEN approved_amount > 50000 THEN approved_amount ELSE 0 END), 0) as high_amt
        FROM leads
        WHERE approved_amount > 0
      `);

      const slabMicroCount = Number(slabs[0]?.micro_cnt || 0);
      const slabMicroAmt = Number(slabs[0]?.micro_amt || 0);
      const slabMidCount = Number(slabs[0]?.mid_cnt || 0);
      const slabMidAmt = Number(slabs[0]?.mid_amt || 0);
      const slabHighCount = Number(slabs[0]?.high_cnt || 0);
      const slabHighAmt = Number(slabs[0]?.high_amt || 0);

      const [cmCount] = await pool.query('SELECT COUNT(*) as total FROM panel_users WHERE role = "CREDIT" AND status = "ACTIVE"');
      const activeCreditManagers = Number(cmCount[0]?.total || 1);

      const creditSlabs = {
        micro: { label: 'Micro Ticket (<₹20K)', count: slabMicroCount, amount: slabMicroAmt },
        mid: { label: 'Standard Ticket (₹20K–₹50K)', count: slabMidCount, amount: slabMidAmt },
        high: { label: 'High Value (>₹50K)', count: slabHighCount, amount: slabHighAmt },
        totalSanctioned: totalSanctionedAmount,
        avgTicket: totalSanctionedAmount > 0 && creditApprovedCount > 0 ? Math.round(totalSanctionedAmount / creditApprovedCount) : 0,
        totalCams: creditApprovedCount,
        activeManagers: activeCreditManagers
      };

      // Live Activity Feed from panel_logs
      let liveActivity = [];
      try {
        const [logs] = await pool.query(`
          SELECT id, action, COALESCE(remarks, details, action) as detail, user_name as user, created_at
          FROM panel_logs 
          ORDER BY id DESC 
          LIMIT 8
        `);

        liveActivity = logs.map(l => {
          const logDate = new Date(l.created_at);
          const diffMs = Date.now() - logDate.getTime();
          const diffMins = Math.floor(diffMs / 60000);
          let relTime = 'Just now';
          if (diffMins > 0 && diffMins < 60) relTime = `${diffMins}m ago`;
          else if (diffMins >= 60 && diffMins < 1440) relTime = `${Math.floor(diffMins / 60)}h ago`;
          else if (diffMins >= 1440) relTime = `${Math.floor(diffMins / 1440)}d ago`;

          return {
            id: `LOG-${l.id}`,
            action: l.action,
            detail: l.detail,
            user: l.user || 'System',
            time: `${formatToIST(logDate)} (${relTime})`,
            rawTime: l.created_at
          };
        });
      } catch (e) {
        console.warn('[Dashboard Model] Activity logs note:', e.message);
      }

      // Funnel Breakdown (Real Friendly Salary Pipeline: Entry -> Telecaller -> Credit -> Sanction -> Disbursed)
      const [funnelCounts] = await pool.query(`
        SELECT 
          COUNT(*) as total_entry,
          SUM(CASE WHEN assigned_to IS NOT NULL AND assigned_to != '' THEN 1 ELSE 0 END) as tc_assigned,
          SUM(CASE WHEN status IN ('SENT_TO_CREDIT', 'CREDIT_APPROVED', 'CAM_SAVED', 'CAM_APPROVED', 'SENT_TO_SANCTION', 'SANCTION_PENDING', 'SANCTION_SENT', 'SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'SANCTION_CONFIRMED', 'AGREEMENT_SIGNED', 'ENACH_ACTIVE', 'DISBURSED') THEN 1 ELSE 0 END) as credit_stage,
          SUM(CASE WHEN status IN ('SENT_TO_SANCTION', 'SANCTION_PENDING', 'SANCTION_SENT', 'SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'SANCTION_CONFIRMED', 'AGREEMENT_SIGNED', 'ENACH_ACTIVE', 'DISBURSED') THEN 1 ELSE 0 END) as sanction_stage,
          SUM(CASE WHEN status = 'DISBURSED' THEN 1 ELSE 0 END) as disbursed_cnt
        FROM leads
      `);

      const funnel = [
        { name: 'LOS Entry', v: Number(funnelCounts[0]?.total_entry || totalCustomersAllTime) },
        { name: 'Telecaller', v: Number(funnelCounts[0]?.tc_assigned || 0) },
        { name: 'Credit Review', v: Number(funnelCounts[0]?.credit_stage || 0) },
        { name: 'Sanction Team', v: Number(funnelCounts[0]?.sanction_stage || 0) },
        { name: 'Disbursed', v: Number(funnelCounts[0]?.disbursed_cnt || totalLoans) }
      ];

      // Staff counts per team panel from panel_users
      const [staffCounts] = await pool.query(`
        SELECT 
          SUM(CASE WHEN role = 'TELECALLER' THEN 1 ELSE 0 END) as tc_cnt,
          SUM(CASE WHEN role LIKE 'CREDIT%' OR role = 'UNDERWRITER' THEN 1 ELSE 0 END) as cr_cnt,
          SUM(CASE WHEN role LIKE 'SANCTION%' THEN 1 ELSE 0 END) as sn_cnt,
          SUM(CASE WHEN role IN ('OPERATIONS', 'ACCOUNTANT', 'ACCOUNTS') THEN 1 ELSE 0 END) as acct_cnt,
          SUM(CASE WHEN role LIKE '%COLLECTION%' THEN 1 ELSE 0 END) as col_cnt,
          SUM(CASE WHEN role = 'DSA' THEN 1 ELSE 0 END) as dsa_cnt
        FROM panel_users
      `);

      const teamPanels = {
        telecaller: { label: 'Telecaller', icon: '📞', count: Number(staffCounts[0]?.tc_cnt || 0), stat: `${Number(staffCounts[0]?.tc_cnt || 0)} Active Agents`, color: '#0EA5E9' },
        credit: { label: 'Credit', icon: '🏦', count: Number(staffCounts[0]?.cr_cnt || 0), stat: `${creditPending} in review`, color: '#1B4FD8' },
        sanction: { label: 'Sanction', icon: '🛡️', count: Number(staffCounts[0]?.sn_cnt || 0), stat: `${sanctionPending} in review`, color: '#7C3AED' },
        accountant: { label: 'Accountant', icon: '🧾', count: Number(staffCounts[0]?.acct_cnt || 0), stat: `${readyDisbursalCount > 0 ? readyDisbursalCount + ' ready to disburse' : 'Reconciled'}`, color: '#475569' },
        collection: { label: 'Collection', icon: '📥', count: Number(staffCounts[0]?.col_cnt || 0), stat: `${overdueAccountsCount} overdue`, color: '#EF4444' }
      };

      // CIBIL Distribution (live across CIBIL, CRIF, Experian)
      const [cDist] = await pool.query(`
        SELECT 
          SUM(CASE WHEN eff_score < 650 THEN 1 ELSE 0 END) as poor,
          SUM(CASE WHEN eff_score >= 650 AND eff_score < 700 THEN 1 ELSE 0 END) as fair,
          SUM(CASE WHEN eff_score >= 700 AND eff_score < 750 THEN 1 ELSE 0 END) as good,
          SUM(CASE WHEN eff_score >= 750 THEN 1 ELSE 0 END) as excellent
        FROM (
          SELECT COALESCE(
            NULLIF(l.cibil_score, 0),
            NULLIF(l.crif_score, 0),
            NULLIF(l.experian_score, 0),
            NULLIF(crd_l.cibil_score, 0),
            NULLIF(crd_l.score, 0),
            NULLIF(crd_l.crif_score, 0),
            NULLIF(crd_u.cibil_score, 0),
            NULLIF(crd_u.score, 0),
            NULLIF(crd_u.crif_score, 0)
          ) as eff_score
          FROM leads l
          LEFT JOIN (
            SELECT c1.lead_id, c1.cibil_score, c1.score, c1.crif_score
            FROM credit_report_details c1
            INNER JOIN (SELECT lead_id, MAX(id) as max_id FROM credit_report_details WHERE lead_id IS NOT NULL GROUP BY lead_id) m ON c1.id = m.max_id
          ) crd_l ON crd_l.lead_id = l.id
          LEFT JOIN (
            SELECT c2.user_id, c2.cibil_score, c2.score, c2.crif_score
            FROM credit_report_details c2
            INNER JOIN (SELECT user_id, MAX(id) as max_id FROM credit_report_details WHERE user_id IS NOT NULL GROUP BY user_id) m ON c2.id = m.max_id
          ) crd_u ON crd_u.user_id = l.user_id AND l.user_id IS NOT NULL
        ) scores
        WHERE eff_score IS NOT NULL AND eff_score >= 300 AND eff_score <= 900
      `);

      const cibilDistribution = [
        { name: 'Prime (750+)', value: Number(cDist[0]?.excellent || 0), color: '#059669' },
        { name: 'Good (700–749)', value: Number(cDist[0]?.good || 0), color: '#3B82F6' },
        { name: 'Fair (650–699)', value: Number(cDist[0]?.fair || 0), color: '#F59E0B' },
        { name: 'Subprime (<650)', value: Number(cDist[0]?.poor || 0), color: '#EF4444' }
      ];

      const ticketSizeDistribution = [
        { name: 'Micro (<₹20K)', count: slabMicroCount, amount: slabMicroAmt, color: '#3B82F6' },
        { name: 'Mid (₹20K–₹50K)', count: slabMidCount, amount: slabMidAmt, color: '#10B981' },
        { name: 'High (>₹50K)', count: slabHighCount, amount: slabHighAmt, color: '#8B5CF6' }
      ];

      const tatMetrics = {
        avgLeadToDisbursalHours: 24,
        avgFcuVerificationHours: 6,
        avgCreditApprovalHours: 4
      };

      // Real-time Live Tracker Summary across all panels
      const [liveHoldsCnt] = await pool.query(`
        SELECT COUNT(*) as cnt FROM leads 
        WHERE status LIKE '%HOLD%' OR credit_status = 'HOLD' OR sanction_status = 'HOLD'
      `).catch(() => [[{ cnt: 0 }]]);

      const [liveFollowupsCnt] = await pool.query(`
        SELECT COUNT(*) as cnt FROM telecaller_follow_ups 
        WHERE status = 'PENDING'
      `).catch(() => [[{ cnt: 0 }]]);

      const [liveDocsReqCnt] = await pool.query(`
        SELECT (
          (SELECT COUNT(*) FROM customer_documents WHERE panel_verification_status = 'REJECTED') +
          (SELECT COUNT(*) FROM leads WHERE status IN ('ONBOARDING_PENDING', 'DOCUMENT_PENDING', 'DOCS_REQUIRED'))
        ) as cnt
      `).catch(() => [[{ cnt: 0 }]]);

      const liveTrackerSummary = {
        totalHolds: Number(liveHoldsCnt[0]?.cnt || 0),
        dueFollowups: Number(liveFollowupsCnt[0]?.cnt || 0),
        totalDocsRequired: Number(liveDocsReqCnt[0]?.cnt || 0)
      };

      const currentMonth = monthNames[now.getMonth()];
      const efficiency = totalDisbursed > 0 ? Math.min(Math.round(((totalDisbursed - totalOverdue) / totalDisbursed) * 100), 100) : 100;

      const result = {
        currentMonth,
        efficiency: `${efficiency}% Efficiency`,
        selectedTimeframe: activePeriod,
        timeframeBreakdown,
        kpis: {
          totalCustomers,
          totalCustomersAllTime,
          totalApplications,
          creditPending,
          creditApprovedCount,
          readyDisbursalCount,
          readyDisbursalAmount,
          totalSanctionedAmount,
          avgSanctionedTicket: creditSlabs.avgTicket,
          creditSlabs,
          totalLoans,
          totalPrincipal,
          monthlyPrincipal,
          totalDisbursed,
          monthlyDisbursed,
          totalOutstanding,
          totalRepayable,
          totalOverdue,
          overdueAccountsCount,
          totalCollected,
          monthlyCollected,
          npaAccountsCount,
          npaAtRiskAmount,
          sanctionPending,
          fcuPending: 0,
          fieldCases: 0,
          telecallerCallsToday: 0,
          dsaLeads,
          liveTrackerSummary,
          totalHolds: liveTrackerSummary.totalHolds,
          dueFollowups: liveTrackerSummary.dueFollowups,
          totalDocsRequired: liveTrackerSummary.totalDocsRequired
        },
        liveTrackerSummary,
        creditSlabs,
        disbursementTrend,
        collectionTrend,
        portfolioMix,
        funnel,
        cibilDistribution,
        ticketSizeDistribution,
        tatMetrics,
        teamPanels,
        liveActivity
      };
      dashboardCache.set(cacheKey, { ts: Date.now(), data: result });
      return result;
    } catch (error) {
      console.error('[Dashboard Model Error]:', error);
      throw error;
    }
  },

  /**
   * Get detailed records for metric drilldown
   */
  async getDrilldownData(metric, timeframe = 'today') {
    try {
      const isCustom = typeof timeframe === 'string' && timeframe.startsWith('custom:');
      const validTimeframes = ['today', 'yesterday', 'this_week', 'this_month', 'previous_month', 'this_year', 'total'];
      const activePeriod = isCustom ? timeframe : (validTimeframes.includes(String(timeframe).toLowerCase()) ? String(timeframe).toLowerCase() : 'today');
      const normalizedMetric = String(metric || '').toLowerCase().trim();

      const [staff] = await pool.query('SELECT id, name, email, phone, role, status FROM panel_users ORDER BY (status = "ACTIVE" OR status = "1") DESC, id ASC').catch(() => [[]]);
      const rejResult = await rejectedLoanModel.getRejectedLoans({ limit: 2000 }).catch(() => null);
      const rejMap = new Map();
      if (rejResult && Array.isArray(rejResult.data)) {
        rejResult.data.forEach(rej => {
          if (rej.dbId) rejMap.set(Number(rej.dbId), rej);
          if (rej.userId) rejMap.set(Number(rej.userId), rej);
        });
      }

      const [fcuLogs] = await pool.query(`
        SELECT lead_id, panel_user_id, user_name, action, old_status, new_status, created_at
        FROM fcu_panel_logs
        ORDER BY id DESC
      `).catch(() => [[]]);
      const fcuLogMap = new Map();
      if (Array.isArray(fcuLogs)) {
        fcuLogs.forEach(lg => {
          if (lg.lead_id && !fcuLogMap.has(Number(lg.lead_id))) {
            fcuLogMap.set(Number(lg.lead_id), lg);
          }
        });
      }

      const [panelLogs] = await pool.query(`
        SELECT lead_id, panel_user_id, panel_name, user_name, action, old_status, new_status, remarks, created_at
        FROM panel_logs
        ORDER BY id DESC
      `).catch(() => [[]]);
      const panelLogsByLead = new Map();
      if (Array.isArray(panelLogs)) {
        panelLogs.forEach(lg => {
          if (!lg.lead_id) return;
          const k = Number(lg.lead_id);
          if (!panelLogsByLead.has(k)) panelLogsByLead.set(k, []);
          panelLogsByLead.get(k).push(lg);
        });
      }

      const lahRowsAll = await fetchLeadAssignmentHistoryRows(pool, { all: true });
      const lahByLead = new Map();
      if (Array.isArray(lahRowsAll)) {
        lahRowsAll.forEach(row => {
          const keys = [row.lead_pk ? Number(row.lead_pk) : null, row.lead_id ? String(row.lead_id).trim() : null].filter(Boolean);
          for (const k of keys) {
            if (!lahByLead.has(k)) lahByLead.set(k, []);
            lahByLead.get(k).push(row);
          }
        });
      }

      const [tcPanelLogs] = await pool.query(`
        SELECT lead_id, panel_user_id, user_name, action
        FROM telecaller_panel_logs
        WHERE lead_id > 0
        ORDER BY id DESC
      `).catch(() => [[]]);
      const tcLogsByLead = new Map();
      if (Array.isArray(tcPanelLogs)) {
        tcPanelLogs.forEach(lg => {
          const k = Number(lg.lead_id);
          if (!k) return;
          if (!tcLogsByLead.has(k)) tcLogsByLead.set(k, []);
          tcLogsByLead.get(k).push(lg);
        });
      }

      const [cmlwAll] = await pool.query(`
        SELECT application_id, credit_manager_id, reviewed_by
        FROM credit_manager_lead_workflows
        ORDER BY id DESC
      `).catch(() => [[]]);
      const cmlwByLead = new Map();
      if (Array.isArray(cmlwAll)) {
        cmlwAll.forEach(row => {
          const k = Number(row.application_id);
          if (k && !cmlwByLead.has(k)) cmlwByLead.set(k, row);
        });
      }

      const [colTableRows] = await pool.query(`
        SELECT user_id, invoice_no, collection_id, assigned_to
        FROM collections
        WHERE assigned_to IS NOT NULL AND assigned_to != ''
        ORDER BY id DESC
      `).catch(() => [[]]);
      const colAssignByKey = new Map();
      if (Array.isArray(colTableRows)) {
        colTableRows.forEach(c => {
          if (c.user_id && !colAssignByKey.has(`u_${c.user_id}`)) colAssignByKey.set(`u_${c.user_id}`, c.assigned_to);
          if (c.invoice_no && !colAssignByKey.has(String(c.invoice_no).trim())) colAssignByKey.set(String(c.invoice_no).trim(), c.assigned_to);
          if (c.collection_id && !colAssignByKey.has(String(c.collection_id).trim())) colAssignByKey.set(String(c.collection_id).trim(), c.assigned_to);
        });
      }

      const GENERIC_PLACEHOLDERS = new Set([
        '', 'system', 'admin', 'super admin', 'super administrator', 'system auto-distributor',
        'system (bre engine)', 'sanction officer', 'sanction manager', 'sanction authority',
        'sanction desk', 'account manager', 'accounts desk', 'accounts & disbursal',
        'operations officer', 'operations desk', 'credit desk', 'credit manager',
        'credit underwriting', 'fcu officer', 'fcu desk', 'recovery desk',
        'standard queue', 'pending sanction', 'customer', 'applicant', 'unassigned'
      ]);
      const isRealName = (val) => {
        const s = String(val || '').trim();
        return Boolean(s && !/^\d+$/.test(s) && !GENERIC_PLACEHOLDERS.has(s.toLowerCase()));
      };
      const TC_ROLES = ['TELECALLER', 'TELLECALLER', 'RM', 'RELATIONSHIP', 'CALLER'];
      const CR_ROLES = ['CREDIT', 'CREDIT_MANAGER', 'CREDIT_OFFICER', 'UNDERWRITER', 'CREDIT_TEAM_LEADER'];
      const SN_ROLES = ['SANCTION', 'SANCTION_TEAM', 'SANCTION_MANAGER'];
      const ACC_ROLES = ['ACCOUNTANT', 'ACCOUNTS', 'OPERATIONS', 'DISBURSAL', 'DISBURSEMENT'];
      const COL_ROLES = ['COLLECTION', 'COLLECTION_TEAM', 'COLLECTION_MANAGEMENT', 'COLLECTION_TEAM_LEADER', 'RECOVERY'];
      const FCU_ROLES = ['FCU', 'FIELD', 'VERIFIER'];

      const matchesRole = (roleStr, allowedList) => {
        const upper = String(roleStr || '').toUpperCase().trim();
        if (!upper) return false;
        return allowedList.some(r => {
          if (r === 'RM') return upper === 'RM' || upper.includes('RELATIONSHIP');
          if (r === 'CREDIT') return upper === 'CREDIT' || upper.startsWith('CREDIT_');
          if (r === 'SANCTION') return upper === 'SANCTION' || upper.startsWith('SANCTION_');
          if (r === 'COLLECTION') return upper.includes('COLLECT');
          return upper === r || upper.includes(r);
        });
      };

      const findStaffByRole = (idOrName, allowedList) => {
        if (!idOrName) return null;
        const str = String(idOrName).trim().toLowerCase();
        if (!str) return null;
        const isNum = /^\d+$/.test(str);
        return staff.find(s => {
          const matchId = isNum && String(s.id) === str;
          const matchName = !isNum && String(s.name || '').trim().toLowerCase() === str;
          if (!matchId && !matchName) return false;
          return matchesRole(s.role, allowedList);
        }) || null;
      };

      const resolveLeadStaff = (r, rej = null) => {
        const sUpper = String(r.status || r.loan_status || '').toUpperCase().trim();
        const stageUpper = String(r.lifecycleStage || r.current_stage || '').toUpperCase().trim();
        const numLeadId = Number(r.lead_db_id || r.id) || null;
        const leadLogs = numLeadId ? (panelLogsByLead.get(numLeadId) || []) : [];
        const lahEntries = [
          ...(numLeadId ? (lahByLead.get(numLeadId) || []) : []),
          ...(r.lead_number ? (lahByLead.get(String(r.lead_number).trim()) || []) : [])
        ];
        const tcLogs = numLeadId ? (tcLogsByLead.get(numLeadId) || []) : [];
        const cmlw = numLeadId ? cmlwByLead.get(numLeadId) : null;

        const isTelecallerRejected = sUpper.includes('REJECT') && (stageUpper === 'TELECALLER' || stageUpper === 'TELECALLING' || (r.rejected_by && !r.rejected_by.toLowerCase().includes('credit') && !r.rejected_by.toLowerCase().includes('fcu') && !r.rejected_by.toLowerCase().includes('sanction')));

        // 1. Resolve Telecaller & Status on Lead (Strictly Telecaller/RM — never Accountant/Credit/Sanction)
        let telecallerStaff = null;
        let tcUser = findStaffByRole(r.assigned_to || r.telecaller_id || r.telecaller_name, TC_ROLES);
        if (!tcUser) {
          for (const entry of lahEntries) {
            if (['RM', 'TELECALLER'].includes(String(entry.stage || '').toUpperCase())) {
              const m = findStaffByRole(entry.user_id || entry.user_name, TC_ROLES);
              if (m) { tcUser = m; break; }
            }
          }
        }
        if (!tcUser) {
          for (const tlog of tcLogs) {
            const m = findStaffByRole(tlog.panel_user_id || tlog.user_name, TC_ROLES);
            if (m) { tcUser = m; break; }
          }
        }
        const tcLog = leadLogs.find(l => String(l.panel_name || '').toUpperCase() === 'TELECALLER' && isRealName(l.user_name));
        if (!tcUser && tcLog) {
          tcUser = findStaffByRole(tcLog.panel_user_id || tcLog.user_name, TC_ROLES);
        }

        const tcName = tcUser?.name || null;
        const tcId = tcUser?.id || '';

        if (tcName) {
          const tcCode = tcId ? `TC-${String(tcName.replace(/[^A-Za-z]/g, '').slice(0, 4)).toUpperCase()}${tcId}` : undefined;
          let tcLeadStatus = 'NEW';
          if (isTelecallerRejected) {
            tcLeadStatus = 'REJECTED';
          } else if (['CALLING_IN_PROGRESS', 'TELECALLER_IN_PROGRESS', 'DOCS_PENDING', 'DOCUMENTS_PENDING', 'FOLLOW_UP', 'DOCS_RECEIVED', 'NOT_INTERESTED', 'NOT_REACHABLE', 'CALL_BACK', 'ONBOARDING'].includes(sUpper)) {
            tcLeadStatus = 'IN_PROGRESS';
          } else if (
            tcLog?.action === 'STATUS_UPDATE' ||
            tcLog?.new_status === 'SENT_TO_CREDIT' ||
            ['SENT_TO_CREDIT', 'SENT_TO_FCU', 'CAM_APPROVED', 'SENT_TO_SANCTION', 'SANCTION_SENT', 'SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'AGREEMENT_PENDING', 'AGREEMENT_SIGNED', 'ENACH_PENDING', 'ENACH_ACTIVE', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'ACTIVE', 'CLOSED', 'COMPLETED'].includes(sUpper)
          ) {
            tcLeadStatus = 'COMPLETED';
          } else {
            tcLeadStatus = 'NEW';
          }

          telecallerStaff = {
            name: tcName,
            empId: tcCode,
            status: tcLeadStatus
          };
        }

        // 2. FCU does not exist in Friendly Salary pipeline
        const fcuStaff = null;

        // 3. Resolve Credit Staff & Outcome (Strictly Credit roles — never Telecaller/System fallback)
        let creditStaff = null;
        const rawCreditMgr = r.credit_assigned_to || r.credit_manager_id;
        const rawCreditStatus = String(r.credit_status || '').toUpperCase().trim();
        const creditLog = leadLogs.find(l => ['CREDIT', 'CREDIT_TL'].includes(String(l.panel_name || '').toUpperCase()) && isRealName(l.user_name));

        let crUser = findStaffByRole(rawCreditMgr, CR_ROLES);
        if (!crUser && cmlw) {
          crUser = findStaffByRole(cmlw.credit_manager_id || cmlw.reviewed_by, CR_ROLES);
        }
        if (!crUser) {
          for (const entry of lahEntries) {
            if (String(entry.stage || '').toUpperCase() === 'CREDIT') {
              const m = findStaffByRole(entry.user_id || entry.user_name, CR_ROLES);
              if (m) { crUser = m; break; }
            }
          }
        }
        if (!crUser && creditLog) {
          crUser = findStaffByRole(creditLog.panel_user_id || creditLog.user_name, CR_ROLES);
        }
        if (!crUser && r.reviewed_by) {
          const cleanReviewer = String(r.reviewed_by).replace(/^Credit Manager:\s*/i, '').trim();
          crUser = findStaffByRole(cleanReviewer, CR_ROLES);
        }

        const crName = crUser ? crUser.name : null;
        const crEmpId = crUser ? `CR-${crUser.id}` : undefined;

        const isSanctionOrPostStage = [
          'SANCTION_SENT', 'SENT_TO_SANCTION', 'SANCTION_PENDING', 'SANCTION_REVIEW',
          'SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'SANCTION_HOLD', 'SANCTION_REJECTED',
          'AGREEMENT_PENDING', 'AGREEMENT_SIGNED', 'ENACH_PENDING', 'ENACH_ACTIVE',
          'ENACH_INITIATED', 'READY_TO_DISBURSE', 'SENT_TO_ACCOUNTS', 'DISBURSED',
          'COMPLETED', 'ACTIVE', 'CLOSED'
        ].includes(sUpper) || ['SANCTION', 'DISBURSED', 'ACCOUNTS', 'OPERATIONS', 'CLOSED'].includes(stageUpper);

        const isCreditApproved = rawCreditStatus === 'APPROVED' ||
          ['CAM_APPROVED', 'SANCTION_SENT', 'SENT_TO_SANCTION', 'SANCTION_PENDING', 'SANCTION_REVIEW', 'SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'AGREEMENT_SIGNED', 'ENACH_ACTIVE', 'ENACH_PENDING', 'ENACH_INITIATED', 'READY_TO_DISBURSE', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'COMPLETED', 'ACTIVE', 'CLOSED'].includes(sUpper) ||
          isSanctionOrPostStage ||
          Boolean(creditLog && ['SENT_TO_SANCTION', 'APPROVE', 'CREDIT_APPROVE'].includes(creditLog.action));

        const isCreditRejected = rawCreditStatus === 'REJECTED' || sUpper.includes('CREDIT_REJECT') || (rej && rej.panelName && rej.panelName.toUpperCase().includes('CREDIT'));
        const isCreditHold = rawCreditStatus === 'HOLD' || sUpper === 'CREDIT_HOLD';
        const isCreditInReview = rawCreditStatus === 'IN_REVIEW' || rawCreditStatus === 'PENDING' || ['SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'CREDIT_REVIEW', 'CREDIT_PENDING', 'CAM_PENDING', 'CAM_SAVED'].includes(sUpper) || stageUpper === 'CREDIT';

        if (crName) {
          if (isCreditRejected) {
            const rejCrUser = findStaffByRole(r.rejected_by || (rej && rej.employeeName), CR_ROLES);
            creditStaff = { name: rejCrUser?.name || crName, empId: crEmpId, status: 'REJECTED' };
          } else if (isCreditHold) {
            creditStaff = { name: crName, empId: crEmpId, status: 'HOLD' };
          } else if (isCreditApproved) {
            creditStaff = { name: crName, empId: crEmpId, status: 'APPROVED' };
          } else if (isCreditInReview) {
            creditStaff = { name: crName, empId: crEmpId, status: 'IN_REVIEW' };
          } else {
            creditStaff = { name: crName, empId: crEmpId, status: rawCreditStatus || 'IN_REVIEW' };
          }
        }

        // 4. Resolve Authentic Sanction Staff & Status (Strictly Sanction roles — check sanction_assigned_to BEFORE sanction_manager_id, NO generic fallback)
        let sanctionStaff = null;
        const sanctionLog = leadLogs.find(l => String(l.panel_name || '').toUpperCase() === 'SANCTION' && isRealName(l.user_name));

        let snUser = findStaffByRole(r.sanction_assigned_to, SN_ROLES) || findStaffByRole(r.sanction_manager_id, SN_ROLES);
        if (!snUser) {
          for (const entry of lahEntries) {
            if (String(entry.stage || '').toUpperCase() === 'SANCTION') {
              const m = findStaffByRole(entry.user_id || entry.user_name, SN_ROLES);
              if (m) { snUser = m; break; }
            }
          }
        }
        if (!snUser && sanctionLog) {
          snUser = findStaffByRole(sanctionLog.panel_user_id || sanctionLog.user_name, SN_ROLES);
        }
        if (!snUser && r.rejected_by) {
          snUser = findStaffByRole(r.rejected_by, SN_ROLES);
        }

        const snName = snUser ? snUser.name : null;
        const snEmpId = snUser ? `SN-${snUser.id}` : undefined;
        const isSanctionApproved = ['SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'AGREEMENT_PENDING', 'AGREEMENT_SIGNED', 'ENACH_PENDING', 'ENACH_ACTIVE', 'READY_TO_DISBURSE', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'COMPLETED', 'ACTIVE', 'CLOSED'].includes(sUpper);
        const isSanctionRejected = sUpper.includes('SANCTION_REJECT') || (rej && rej.panelName && rej.panelName.toUpperCase().includes('SANCTION'));

        if (snName) {
          if (isSanctionRejected) {
            sanctionStaff = { name: snName, empId: snEmpId, status: 'REJECTED' };
          } else if (isSanctionApproved) {
            sanctionStaff = { name: snName, empId: snEmpId, status: 'APPROVED' };
          } else if (['SANCTION_PENDING', 'SENT_TO_SANCTION', 'SANCTION_SENT', 'SANCTION_REVIEW'].includes(sUpper) || stageUpper === 'SANCTION') {
            sanctionStaff = { name: snName, empId: snEmpId, status: r.sanction_status || 'PENDING' };
          } else {
            sanctionStaff = { name: snName, empId: snEmpId, status: r.sanction_status || 'IN_REVIEW' };
          }
        }

        // 5. Resolve Authentic Accounts / Disbursal Staff (NO default accountant fallback)
        let accountsStaff = null;
        let accUser = findStaffByRole(r.assigned_to, ACC_ROLES) || findStaffByRole(r.reviewed_by, ACC_ROLES);
        if (!accUser) {
          for (const entry of lahEntries) {
            if (['ACCOUNTS', 'ACCOUNTANT', 'OPERATIONS', 'DISBURSAL'].includes(String(entry.stage || '').toUpperCase())) {
              const m = findStaffByRole(entry.user_id || entry.user_name, ACC_ROLES);
              if (m) { accUser = m; break; }
            }
          }
        }
        if (!accUser) {
          for (const pl of leadLogs) {
            if (['ACCOUNTANT', 'OPERATIONS', 'ACCOUNTS', 'DISBURSAL'].includes(String(pl.panel_name || '').toUpperCase()) && isRealName(pl.user_name)) {
              const m = findStaffByRole(pl.panel_user_id || pl.user_name, ACC_ROLES);
              if (m) { accUser = m; break; }
            }
          }
        }
        if (accUser) {
          const isDisbDone = ['DISBURSED', 'ACTIVE', 'COMPLETED', 'CLOSED'].includes(sUpper) || ['DISBURSED', 'CLOSED'].includes(stageUpper);
          accountsStaff = {
            name: accUser.name,
            empId: `ACC-${accUser.id}`,
            status: isDisbDone ? 'DISBURSED' : 'IN_QUEUE'
          };
        }

        // 6. Resolve Authentic Collection Staff (NO generic fallback)
        let collectionStaff = null;
        let colRaw = r.collection_agent || (r.user_id ? colAssignByKey.get(`u_${r.user_id}`) : null) || (r.lead_number ? colAssignByKey.get(String(r.lead_number).trim()) : null) || (r.loan_id ? colAssignByKey.get(String(r.loan_id).trim()) : null);
        let colUser = findStaffByRole(colRaw, COL_ROLES);
        let colName = colUser?.name || (isRealName(colRaw) ? String(colRaw).trim() : null);

        if (!colName) {
          for (const entry of lahEntries) {
            if (String(entry.stage || '').toUpperCase().includes('COLLECT')) {
              const m = findStaffByRole(entry.user_id || entry.user_name, COL_ROLES);
              if (m) { colUser = m; colName = m.name; break; }
            }
          }
        }
        if (!colName) {
          for (const pl of leadLogs) {
            if (String(pl.panel_name || '').toUpperCase().includes('COLLECT') && isRealName(pl.user_name)) {
              const m = findStaffByRole(pl.panel_user_id || pl.user_name, COL_ROLES);
              if (m) { colUser = m; colName = m.name; break; }
            }
          }
        }
        if (colName) {
          const isClosedCol = ['CLOSED', 'COMPLETED'].includes(sUpper) || stageUpper === 'CLOSED';
          collectionStaff = {
            name: colName,
            empId: colUser ? `COL-${colUser.id}` : undefined,
            status: isClosedCol ? 'CLOSED' : 'ACTIVE'
          };
        }

        return { telecallerStaff, creditStaff, sanctionStaff, fcuStaff, accountsStaff, collectionStaff };
      };

      // 1. LEADS DRILLDOWN
      if (normalizedMetric === 'leads' || normalizedMetric === 'total_leads') {
        const [rows] = await pool.query(`
          SELECT 
            l.id as lead_db_id,
            l.user_id,
            COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) as lead_number,
            COALESCE(l.lead_number, CONCAT('LEAD-', l.id)) as application_number,
            COALESCE(NULLIF(TRIM(u.name), ''), NULLIF(TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))), ''), NULLIF(TRIM(l.name), ''), 'Customer') as customer_name,
            COALESCE(NULLIF(TRIM(u.mobile_number), ''), NULLIF(TRIM(u.phone), ''), NULLIF(TRIM(l.mobile), ''), '—') as mobile,
            COALESCE(NULLIF(TRIM(l.email), ''), NULLIF(TRIM(u.email), ''), '—') as email,
            COALESCE(u.city, '—') as city,
            COALESCE(u.state, '—') as state,
            COALESCE(l.pan_number, u.pan_number, '—') as pan,
            COALESCE(u.aadhaar_number, '—') as aadhaar,
            COALESCE(l.monthly_income, u.monthly_income, 0) as monthly_income,
            COALESCE(u.employer_name, '—') as employer,
            COALESCE(l.requested_amount, 0) as requested_amount,
            COALESCE(l.approved_amount, 0) as approved_amount,
            COALESCE(l.loan_purpose, 'Personal Loan') as loan_purpose,
            COALESCE(l.status, 'NEW_LEAD') as status,
            COALESCE(l.current_stage, 'TELECALLING') as lifecycleStage,
            l.cibil_score as l_cibil_score,
            l.crif_score as l_crif_score,
            l.experian_score as l_experian_score,
            COALESCE(crd_l.cibil_score, crd_u.cibil_score) as crd_cibil_score,
            COALESCE(crd_l.score, crd_u.score) as crd_score,
            COALESCE(crd_l.crif_score, crd_u.crif_score) as crd_crif_score,
            COALESCE(crd_l.experian_score, crd_u.experian_score) as crd_experian_score,
            COALESCE(crd_l.bureau, crd_u.bureau) as crd_bureau,
            COALESCE(pu.name, 'Operations Officer') as assigned_officer,
            l.source,
            l.campaign,
            l.dsa_id,
            l.dsa_code,
            l.assigned_to,
            l.credit_manager_id,
            l.credit_assigned_to,
            l.credit_status,
            l.sanction_manager_id,
            l.sanction_assigned_to,
            l.sanction_status,
            l.collection_agent,
            l.branch_id,
            b.name as branch_name,
            b.code as branch_code,
            b.city as branch_city,
            l.reviewed_by,
            l.rejected_by,
            l.rejection_reason,
            l.rejected_at,
            l.created_at
          FROM leads l
          LEFT JOIN users u ON l.user_id = u.id
          LEFT JOIN branches b ON l.branch_id = b.id
          LEFT JOIN (
            SELECT c1.lead_id, c1.cibil_score, c1.score, c1.crif_score, c1.experian_score, c1.bureau
            FROM credit_report_details c1
            INNER JOIN (SELECT lead_id, MAX(id) as max_id FROM credit_report_details WHERE lead_id IS NOT NULL GROUP BY lead_id) m ON c1.id = m.max_id
          ) crd_l ON crd_l.lead_id = l.id
          LEFT JOIN (
            SELECT c2.user_id, c2.cibil_score, c2.score, c2.crif_score, c2.experian_score, c2.bureau
            FROM credit_report_details c2
            INNER JOIN (SELECT user_id, MAX(id) as max_id FROM credit_report_details WHERE user_id IS NOT NULL GROUP BY user_id) m ON c2.id = m.max_id
          ) crd_u ON crd_u.user_id = l.user_id AND l.user_id IS NOT NULL
          LEFT JOIN panel_users pu ON l.assigned_to = pu.id
          WHERE ${getTimeframeFilter('l.created_at', activePeriod)}
          ORDER BY l.id DESC
          LIMIT 200
        `);

        const seenLeadIds = new Set();
        const leadResults = [];

        for (const r of rows) {
          const leadKey = String(r.lead_number || r.lead_db_id);
          if (seenLeadIds.has(leadKey)) continue;
          seenLeadIds.add(leadKey);

          const refInfo = resolveCustomerReferral(r, staff);
          const numLeadId = Number(r.lead_db_id);
          const numUserId = Number(r.user_id);
          const rej = rejMap.get(numLeadId) || (numUserId ? rejMap.get(numUserId) : null);
          const { telecallerStaff, fcuStaff, creditStaff, sanctionStaff, accountsStaff, collectionStaff } = resolveLeadStaff(r, rej);

          let resolvedStatus = r.status;
          let rejOfficer = null;
          let rejPanel = null;
          let rejCategory = null;
          let rejReasons = [];

          const isStatusRej = String(r.status || '').toUpperCase().includes('REJECT') || r.status === 'Fraud Blacklisted' || r.rejected_at !== null;

          if (rej || isStatusRej) {
            if (rej) {
              rejOfficer = rej.employeeName;
              rejPanel = rej.panelName;
              rejCategory = rej.rejectionCategory;
              rejReasons = rej.reasons || [];
              const pShort = (rej.panelName || 'LOS Desk').replace(/ Unit| Review| Verification| Channel/g, '').trim();
              if (rej.rejectionCategory === 'SYSTEM') {
                resolvedStatus = 'Rejected (System BRE)';
              } else if (rej.employeeName && !rej.employeeName.toLowerCase().includes('officer') && !rej.employeeName.toLowerCase().includes('desk') && !rej.employeeName.toLowerCase().includes('admin') && !rej.employeeName.toLowerCase().includes('system')) {
                resolvedStatus = `Rejected by ${rej.employeeName} (${pShort})`;
              } else {
                resolvedStatus = `Rejected (${pShort})`;
              }
            } else if (r.rejected_by) {
              rejOfficer = r.rejected_by;
              resolvedStatus = `Rejected by ${r.rejected_by}`;
            } else if (r.lifecycleStage) {
              const stageUpper = String(r.lifecycleStage).toUpperCase();
              if (stageUpper.includes('SANCTION')) resolvedStatus = 'Rejected (Sanction)';
              else if (stageUpper.includes('TELECALL')) resolvedStatus = 'Rejected (Telecaller)';
              else if (stageUpper.includes('CREDIT') || stageUpper.includes('FCU')) resolvedStatus = 'Rejected (Credit)';
              else if (stageUpper.includes('ADMIN')) resolvedStatus = 'Rejected (Admin)';
              else resolvedStatus = 'Rejected';
            } else {
              resolvedStatus = 'Rejected';
            }
          }

          leadResults.push({
            id: r.lead_number || `LEAD-${r.lead_db_id}`,
            userId: r.user_id,
            leadNumber: r.lead_number,
            appNumber: r.lead_number || r.application_number || `LEAD-${r.lead_db_id}`,
            customerName: r.customer_name,
            mobile: r.mobile,
            email: r.email,
            city: r.city,
            state: r.state,
            pan: r.pan,
            panVerified: true,
            aadhaar: r.aadhaar ? `XXXX-XXXX-${r.aadhaar.slice(-4)}` : '—',
            aadhaarVerified: true,
            monthlyIncome: Number(r.monthly_income || 0),
            employer: r.employer,
            amount: Number(r.requested_amount || 0),
            requestedAmount: Number(r.requested_amount || 0),
            approvedAmount: Number(r.approved_amount || 0),
            sanctionLimit: Number(r.approved_amount || 0),
            purpose: r.loan_purpose,
            status: resolvedStatus,
            rawStatus: r.status,
            rejectedBy: rejOfficer,
            rejectingPanel: rejPanel,
            rejectionCategory: rejCategory,
            rejectionReasons: rejReasons,
            lifecycleStage: r.lifecycleStage,
            cibilScore: resolveBureauScore(r).cibilScore ?? 'Not Generated',
            cibilGrade: resolveBureauScore(r).cibilGrade,
            assignedOfficer: r.assigned_officer,
            referralChannel: refInfo.referralChannel,
            referredByName: refInfo.referredByName,
            referralCode: refInfo.referralCode,
            dsaPartnerName: refInfo.dsaPartnerName,
            dsaAgencyName: refInfo.dsaAgencyName,
            telecallerName: refInfo.telecallerName,
            telecallerStaff,
            fcuStaff,
            creditStaff,
            sanctionStaff,
            accountsStaff,
            collectionStaff,
            branchId: r.branch_id || null,
            branchName: r.branch_name || null,
            branchCode: r.branch_code || null,
            branchCity: r.branch_city || null,
            leadSource: refInfo.leadSource,
            dateTimeIST: formatToIST(r.created_at),
            createdAt: formatToIST(r.created_at),
            rawCreatedAt: r.created_at
          });
        }

        return leadResults;
      }


      // 2. DISBURSEMENT / LOANS DRILLDOWN
      if (normalizedMetric === 'disbursement' || normalizedMetric === 'disbursed' || normalizedMetric === 'loans_approved' || normalizedMetric === 'loans' || normalizedMetric === 'active_loans') {
        const [rows] = await pool.query(`
          SELECT * FROM (
            SELECT 
              l.id as lead_db_id,
              COALESCE(MAX(ln.loan_account_number), MAX(l.lead_number), CONCAT('LN-', l.id)) as loan_id,
              COALESCE(MAX(l.name), MAX(u.name), 'Customer') as customer_name,
              COALESCE(MAX(l.mobile), MAX(u.mobile_number), '—') as mobile,
              COALESCE(MAX(l.email), MAX(u.email), '—') as email,
              CAST(COALESCE(MAX(ln.principal_amount), MAX(l.approved_amount), MAX(l.requested_amount), 0) AS DECIMAL(15,2)) as principal,
              CAST(COALESCE(MAX(d.amount), MAX(cam.net_disbursed_amount), MAX(ln.principal_amount), MAX(l.approved_amount), MAX(l.requested_amount), 0) AS DECIMAL(15,2)) as disbursed_amount,
              CAST(COALESCE(NULLIF(MAX(ln.total_payable), 0), NULLIF(MAX(cam.total_amount_payable), 0), NULLIF(MAX(l.repayment_amount), 0), NULLIF(MAX(ln.principal_amount), 0), NULLIF(MAX(l.approved_amount), 0), 0) AS DECIMAL(15,2)) as outstanding,
              CASE WHEN MAX(l.status) IN ('CLOSED', 'COMPLETED') OR MAX(ln.status) IN ('CLOSED', 'COMPLETED') THEN 'CLOSED' ELSE 'DISBURSED' END as loan_status,
              COALESCE(MAX(d.disbursed_at), MAX(ln.disbursement_date), MAX(l.updated_at), MAX(l.created_at)) as disbursed_date,
              MAX(l.assigned_to) as assigned_to,
              MAX(l.reviewed_by) as reviewed_by,
              MAX(l.credit_manager_id) as credit_manager_id,
              MAX(l.credit_assigned_to) as credit_assigned_to,
              MAX(l.credit_status) as credit_status,
              MAX(l.sanction_manager_id) as sanction_manager_id,
              MAX(l.sanction_assigned_to) as sanction_assigned_to,
              MAX(l.sanction_status) as sanction_status,
              MAX(l.collection_agent) as collection_agent,
              MAX(l.user_id) as user_id,
              MAX(l.lead_number) as lead_number,
              MAX(l.rejected_by) as rejected_by,
              MAX(l.branch_id) as branch_id,
              MAX(b.name) as branch_name,
              MAX(b.code) as branch_code,
              MAX(b.city) as branch_city,
              MAX(l.status) as raw_lead_status,
              MAX(l.current_stage) as current_stage,
              MAX(l.created_at) as created_at
            FROM leads l
            LEFT JOIN users u ON l.user_id = u.id
            LEFT JOIN branches b ON l.branch_id = b.id
            LEFT JOIN loans ln ON ln.lead_id = l.id
            LEFT JOIN (
              SELECT user_id, MAX(amount) as amount, MAX(disbursed_at) as disbursed_at FROM disbursements GROUP BY user_id
            ) d ON (d.user_id = l.user_id OR d.user_id = u.id)
            LEFT JOIN (
              SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))
            ) cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
            WHERE (
              l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'COMPLETED', 'CLOSED')
              OR l.current_stage = 'DISBURSED'
              OR ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED', 'CLOSED')
            )
            GROUP BY l.id
          ) t
          WHERE 1=1
          ${activePeriod !== 'total' ? `AND ${getTimeframeFilter('t.disbursed_date', activePeriod)}` : ''}
          ORDER BY t.disbursed_date DESC
        `);

        const seenLoanIds = new Set();
        const loanResults = [];

        for (const la of rows) {
          const loanKey = String(la.loan_id || la.customer_name);
          if (seenLoanIds.has(loanKey)) continue;
          seenLoanIds.add(loanKey);

          const { telecallerStaff, fcuStaff, creditStaff, sanctionStaff, accountsStaff, collectionStaff } = resolveLeadStaff({
            lead_db_id: la.lead_db_id,
            user_id: la.user_id,
            lead_number: la.lead_number,
            loan_id: la.loan_id,
            assigned_to: la.assigned_to,
            reviewed_by: la.reviewed_by,
            credit_manager_id: la.credit_manager_id,
            credit_assigned_to: la.credit_assigned_to,
            credit_status: la.credit_status,
            sanction_manager_id: la.sanction_manager_id,
            sanction_assigned_to: la.sanction_assigned_to,
            sanction_status: la.sanction_status,
            collection_agent: la.collection_agent,
            rejected_by: la.rejected_by,
            status: la.raw_lead_status || la.loan_status,
            lifecycleStage: la.current_stage || 'DISBURSED'
          });

          loanResults.push({
            id: String(la.loan_id),
            loanId: String(la.loan_id),
            customerName: la.customer_name,
            mobile: la.mobile,
            email: la.email,
            amount: Number(la.disbursed_amount || la.principal || 0),
            principal: Number(la.principal || 0),
            netDisbursed: Number(la.disbursed_amount || 0),
            outstanding: Number(la.outstanding || 0),
            status: la.loan_status,
            telecallerStaff,
            fcuStaff,
            creditStaff,
            sanctionStaff,
            accountsStaff,
            collectionStaff,
            branchId: la.branch_id || null,
            branchName: la.branch_name || null,
            branchCode: la.branch_code || null,
            branchCity: la.branch_city || null,
            disbursedAt: formatToIST(la.disbursed_date),
            rawDisbursedAt: la.disbursed_date,
            dateTimeIST: formatToIST(la.disbursed_date),
            createdAt: formatToIST(la.disbursed_date)
          });
        }

        return loanResults;
      }

      // 3. OUTSTANDING DUE COLLECTION DRILLDOWN (Strictly matching due_date)
      if (normalizedMetric === 'outstanding' || normalizedMetric === 'total_outstanding') {
        const [laRows] = await pool.query(`
          SELECT * FROM (
            SELECT 
              l.id as lead_db_id,
              COALESCE(MAX(ln.loan_account_number), CONCAT('LN-', COALESCE(MAX(l.lead_number), CONCAT('LEAD-', l.id)))) as loan_id,
              COALESCE(MAX(l.name), MAX(u.name), 'Customer') as borrower,
              COALESCE(MAX(l.mobile), MAX(u.mobile_number), '—') as phone,
              COALESCE(MAX(l.email), MAX(u.email), '—') as email,
              CAST(COALESCE(MAX(ln.principal_amount), MAX(l.approved_amount), MAX(l.requested_amount), 0) AS DECIMAL(15,2)) as principal,
              CAST(COALESCE(NULLIF(MAX(ln.total_payable), 0), NULLIF(MAX(cam.total_amount_payable), 0), NULLIF(MAX(l.repayment_amount), 0), NULLIF(MAX(ln.principal_amount), 0), NULLIF(MAX(l.approved_amount), 0), 0) AS DECIMAL(15,2)) as total_repayable,
              COALESCE((SELECT SUM(amount) FROM loan_repayments lr WHERE lr.loan_id = MAX(ln.id) AND lr.status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')), 0) as paid_amount,
              COALESCE(MAX(cam.repay_date), MAX(ln.maturity_date), DATE_ADD(COALESCE(MAX(d.disbursed_at), MAX(ln.disbursement_date), MAX(l.updated_at), MAX(l.created_at)), INTERVAL COALESCE(MAX(cam.tenure_days), MAX(ln.tenure_days), 30) DAY)) as due_date,
              COALESCE(MAX(d.disbursed_at), MAX(ln.disbursement_date), MAX(l.updated_at), MAX(l.created_at)) as disbursed_on,
              CASE WHEN MAX(l.status) IN ('CLOSED', 'COMPLETED') THEN 'Closed' ELSE 'Active' END as status,
              MAX(l.assigned_to) as assigned_to,
              MAX(l.reviewed_by) as reviewed_by,
              MAX(l.credit_manager_id) as credit_manager_id,
              MAX(l.credit_assigned_to) as credit_assigned_to,
              MAX(l.credit_status) as credit_status,
              MAX(l.sanction_manager_id) as sanction_manager_id,
              MAX(l.sanction_assigned_to) as sanction_assigned_to,
              MAX(l.sanction_status) as sanction_status,
              MAX(l.collection_agent) as collection_agent,
              MAX(l.user_id) as user_id,
              MAX(l.lead_number) as lead_number,
              MAX(l.status) as raw_lead_status,
              MAX(l.current_stage) as current_stage,
              MAX(l.branch_id) as branch_id,
              MAX(b.name) as branch_name,
              MAX(b.code) as branch_code,
              MAX(l.created_at) as created_at
            FROM leads l
            LEFT JOIN users u ON l.user_id = u.id
            LEFT JOIN branches b ON l.branch_id = b.id
            LEFT JOIN loans ln ON ln.lead_id = l.id
            LEFT JOIN (
              SELECT user_id, MAX(amount) as amount, MAX(disbursed_at) as disbursed_at FROM disbursements GROUP BY user_id
            ) d ON (d.user_id = l.user_id OR d.user_id = u.id)
            LEFT JOIN (
              SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))
            ) cam ON (cam.lead_id = l.id OR cam.lead_id = l.lead_number OR (cam.user_id = l.user_id AND l.user_id IS NOT NULL))
            WHERE (
              l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active')
              OR l.current_stage = 'DISBURSED'
              OR ln.status = 'ACTIVE'
            )
            GROUP BY l.id
          ) t
          WHERE 1=1
          ${activePeriod !== 'total' ? `AND ${getTimeframeFilter('t.due_date', activePeriod)}` : ''}
          ORDER BY t.due_date ASC, t.lead_db_id DESC
        `);

        const seenOutKeys = new Set();
        const outResults = [];

        for (const la of laRows) {
          const outKey = String(la.loan_id);
          if (seenOutKeys.has(outKey)) continue;
          seenOutKeys.add(outKey);

          const totalRep = Number(la.total_repayable || 0);
          const paid = Number(la.paid_amount || 0);
          const outstanding = Math.max(0, totalRep - paid);

          const { telecallerStaff, fcuStaff, creditStaff, sanctionStaff, accountsStaff, collectionStaff } = resolveLeadStaff({
            lead_db_id: la.lead_db_id,
            user_id: la.user_id,
            lead_number: la.lead_number,
            loan_id: la.loan_id,
            assigned_to: la.assigned_to,
            reviewed_by: la.reviewed_by,
            credit_manager_id: la.credit_manager_id,
            credit_assigned_to: la.credit_assigned_to,
            credit_status: la.credit_status,
            sanction_manager_id: la.sanction_manager_id,
            sanction_assigned_to: la.sanction_assigned_to,
            sanction_status: la.sanction_status,
            collection_agent: la.collection_agent,
            status: la.raw_lead_status || la.status,
            lifecycleStage: la.current_stage || 'DISBURSED'
          });

          outResults.push({
            id: String(la.loan_id),
            loanId: String(la.loan_id),
            leadNumber: la.lead_number || String(la.loan_id),
            customerName: la.borrower || 'Borrower',
            mobile: la.phone,
            email: la.email,
            amount: outstanding,
            principal: Number(la.principal || 0),
            outstanding: outstanding,
            balanceDue: outstanding,
            totalRepayable: totalRep,
            invoiceAmount: totalRep,
            totalPaid: paid,
            dueDate: safeFormatDate(la.due_date),
            rawDueDate: la.due_date,
            status: la.status || 'Active Due',
            branchId: la.branch_id || null,
            branchName: la.branch_name || null,
            branchCode: la.branch_code || null,
            telecallerStaff,
            fcuStaff,
            creditStaff,
            sanctionStaff,
            accountsStaff,
            collectionStaff,
            dateTimeIST: formatToIST(la.due_date || la.created_at),
            createdAt: formatToIST(la.due_date || la.created_at)
          });
        }

        return outResults;
      }

      // 4. RECEIVED COLLECTIONS / REPAYMENTS DRILLDOWN
      if (normalizedMetric === 'received_collection' || normalizedMetric === 'collections' || normalizedMetric === 'collected') {
        const [lrRows] = await pool.query(`
          SELECT 
            lr.id as repayment_db_id,
            lr.user_id,
            lr.loan_id as raw_loan_id,
            lr.razorpay_payment_id,
            lr.razorpay_order_id,
            lr.amount,
            lr.payment_method,
            lr.payment_type,
            lr.status,
            lr.raw_response,
            COALESCE(lr.payment_time, lr.created_at) as payment_date,
            lr.created_at,
            MAX(l.id) as lead_db_id,
            COALESCE(MAX(l.lead_number), CONCAT('LEAD-', MAX(l.id)), lr.loan_id) as lead_number,
            COALESCE(MAX(l.lead_number), CONCAT('LEAD-', MAX(l.id))) as application_no,
            MAX(l.assigned_to) as assigned_to,
            MAX(l.reviewed_by) as reviewed_by,
            MAX(l.credit_manager_id) as credit_manager_id,
            MAX(l.credit_assigned_to) as credit_assigned_to,
            MAX(l.credit_status) as credit_status,
            MAX(l.sanction_manager_id) as sanction_manager_id,
            MAX(l.sanction_assigned_to) as sanction_assigned_to,
            MAX(l.sanction_status) as sanction_status,
            MAX(l.collection_agent) as collection_agent,
            MAX(l.rejected_by) as rejected_by,
            MAX(l.source) as source,
            MAX(l.campaign) as campaign,
            MAX(l.dsa_id) as dsa_id,
            MAX(l.dsa_code) as dsa_code,
            MAX(l.status) as lead_status,
            MAX(l.current_stage) as current_stage,
            MAX(ln.id) as loan_db_id,
            COALESCE(MAX(ln.loan_account_number), lr.loan_id, CONCAT('LN-', MAX(l.lead_number))) as loan_account_number,
            COALESCE(MAX(ln.principal_amount), MAX(l.approved_amount), MAX(l.requested_amount)) as principal_amount,
            COALESCE(MAX(u.name), MAX(l.name), 'Customer') as customer_name,
            COALESCE(MAX(u.mobile_number), MAX(l.mobile), '—') as mobile,
            COALESCE(MAX(u.email), MAX(l.email), '—') as email
          FROM loan_repayments lr
          LEFT JOIN users u ON (lr.user_id = u.id)
          LEFT JOIN leads l ON (
            (lr.user_id IS NOT NULL AND l.user_id = lr.user_id)
            OR lr.loan_id COLLATE utf8mb4_0900_ai_ci = l.lead_number COLLATE utf8mb4_0900_ai_ci
            OR lr.loan_id COLLATE utf8mb4_0900_ai_ci = CONCAT('LEAD-', l.id) COLLATE utf8mb4_0900_ai_ci
          )
          LEFT JOIN loans ln ON (
            (lr.user_id IS NOT NULL AND ln.user_id = lr.user_id)
            OR lr.loan_id COLLATE utf8mb4_0900_ai_ci = ln.loan_account_number COLLATE utf8mb4_0900_ai_ci
            OR ln.lead_id = l.id
          )
          WHERE lr.status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')
            AND CAST(lr.amount AS DECIMAL(15,2)) > 0
            ${activePeriod !== 'total' ? `AND ${getTimeframeFilter('COALESCE(lr.payment_time, lr.created_at)', activePeriod)}` : ''}
          GROUP BY lr.id
          ORDER BY COALESCE(lr.payment_time, lr.created_at) DESC
          LIMIT 200
        `);

        // Also check if collections table has additional standalone manual receipts
        const [colRows] = await pool.query(`
          SELECT 
            c.id,
            c.collection_id,
            c.customer_name,
            c.invoice_no,
            c.invoice_amount,
            c.amount_received,
            c.balance_due,
            c.payment_status,
            c.payment_method,
            c.remarks,
            c.last_payment_date,
            c.created_at
          FROM collections c
          WHERE CAST(c.amount_received AS DECIMAL(15,2)) > 0
            ${activePeriod !== 'total' ? `AND ${getTimeframeFilter('COALESCE(c.last_payment_date, c.created_at)', activePeriod)}` : ''}
          ORDER BY c.id DESC
          LIMIT 100
        `).catch(() => [[]]);

        const mappedRepayments = lrRows.map(r => {
          let customerName = r.customer_name;
          let mobile = r.mobile;
          let email = r.email;

          if ((!customerName || customerName === 'Customer') && r.raw_response) {
            try {
              const parsed = typeof r.raw_response === 'string' ? JSON.parse(r.raw_response) : r.raw_response;
              if (parsed?.notes?.borrower) customerName = parsed.notes.borrower;
              if (parsed?.notes?.phone && mobile === '—') mobile = parsed.notes.phone;
              if (parsed?.email && email === '—') email = parsed.email;
            } catch { }
          }

          const refInfo = resolveCustomerReferral({
            source: r.source,
            campaign: r.campaign,
            dsa_id: r.dsa_id,
            dsa_code: r.dsa_code,
            assigned_to: r.assigned_to
          }, staff);

          const { telecallerStaff, fcuStaff, creditStaff, sanctionStaff, accountsStaff, collectionStaff } = resolveLeadStaff({
            lead_db_id: r.lead_db_id,
            user_id: r.user_id,
            lead_number: r.lead_number,
            loan_id: r.loan_account_number || r.raw_loan_id,
            assigned_to: r.assigned_to,
            reviewed_by: r.reviewed_by,
            credit_manager_id: r.credit_manager_id,
            credit_assigned_to: r.credit_assigned_to,
            credit_status: r.credit_status,
            sanction_manager_id: r.sanction_manager_id,
            sanction_assigned_to: r.sanction_assigned_to,
            sanction_status: r.sanction_status,
            collection_agent: r.collection_agent,
            rejected_by: r.rejected_by,
            status: r.lead_status || 'CLOSED',
            lifecycleStage: r.current_stage || 'CLOSED'
          });

          return {
            id: r.razorpay_payment_id || `PAY-${r.repayment_db_id}`,
            leadNumber: r.lead_number || r.raw_loan_id,
            leadId: r.lead_number || r.raw_loan_id,
            appNumber: r.lead_db_id ? `APP-${String(r.lead_db_id).padStart(4, '0')}` : (r.user_id ? `APP-${r.user_id}` : r.raw_loan_id),
            loanId: r.loan_account_number || r.raw_loan_id || '—',
            customerName: customerName || 'Customer',
            mobile: mobile || '—',
            email: email || '—',
            amount: Number(r.amount || 0),
            amountReceived: Number(r.amount || 0),
            balanceDue: 0,
            paymentMode: r.payment_method ? (r.payment_method.toLowerCase() === 'razorpay' ? 'Razorpay Gateway' : r.payment_method) : 'Online Transfer',
            utr: r.razorpay_payment_id || 'SETTLED',
            paymentDate: safeFormatDate(r.payment_date || r.created_at),
            paymentStatus: r.status || 'Received',
            status: 'Received',
            telecallerStaff,
            fcuStaff,
            creditStaff,
            sanctionStaff,
            accountsStaff,
            collectionStaff,
            referralChannel: refInfo.referralChannel,
            referredByName: refInfo.referredByName,
            dsaPartnerName: refInfo.dsaPartnerName,
            dsaAgencyName: refInfo.dsaAgencyName,
            dateTimeIST: formatToIST(r.payment_date || r.created_at),
            createdAt: safeFormatDate(r.payment_date || r.created_at),
            rawCreatedAt: r.payment_date || r.created_at
          };
        });

        // Add any non-duplicate collections rows
        const seenRepayIds = new Set(mappedRepayments.map(m => m.utr).filter(Boolean));
        for (const c of (colRows || [])) {
          const colRef = c.remarks || c.collection_id || `COL-${c.id}`;
          if (!seenRepayIds.has(colRef)) {
            mappedRepayments.push({
              id: c.collection_id || `COL-${c.id}`,
              leadNumber: c.invoice_no || '—',
              leadId: c.invoice_no || '—',
              appNumber: `APP-${c.id}`,
              loanId: c.invoice_no || '—',
              customerName: c.customer_name || 'Customer',
              mobile: '—',
              email: '—',
              amount: Number(c.amount_received || 0),
              amountReceived: Number(c.amount_received || 0),
              balanceDue: Number(c.balance_due || 0),
              paymentMode: c.payment_method || 'Online Transfer',
              utr: c.remarks || 'SETTLED',
              paymentDate: safeFormatDate(c.last_payment_date || c.created_at),
              paymentStatus: c.payment_status || 'Received',
              status: 'Received',
              telecallerStaff: null,
              fcuStaff: null,
              creditStaff: null,
              referralChannel: 'Direct',
              referredByName: 'Manual Collection',
              dateTimeIST: formatToIST(c.last_payment_date || c.created_at),
              createdAt: safeFormatDate(c.last_payment_date || c.created_at),
              rawCreatedAt: c.last_payment_date || c.created_at
            });
          }
        }

        return mappedRepayments;
      }

      // 6. PANEL HOLDS DRILLDOWN
      if (normalizedMetric === 'panel_holds' || normalizedMetric === 'holds' || normalizedMetric === 'hold') {
        const liveData = await this.getLiveTrackerData();
        return liveData.holds.map(h => ({
          id: h.id,
          leadNumber: h.lead_number,
          leadId: h.lead_number,
          appNumber: h.lead_number,
          loanId: h.lead_number,
          customerName: h.customer_name,
          borrower: h.customer_name,
          mobile: h.mobile,
          amount: Number(h.requested_amount || h.approved_amount || 0),
          requestedAmount: Number(h.requested_amount || 0),
          status: h.lead_status,
          officerName: h.officer_name,
          panelSource: h.panel_source,
          holdReason: h.hold_reason,
          dateTimeIST: formatToIST(h.updated_at || h.created_at),
          createdAt: safeFormatDate(h.updated_at || h.created_at)
        }));
      }

      // 7. FOLLOWUPS DRILLDOWN
      if (normalizedMetric === 'followups_due' || normalizedMetric === 'followups' || normalizedMetric === 'followup') {
        const liveData = await this.getLiveTrackerData();
        return liveData.followups.map(f => ({
          id: f.id,
          leadNumber: f.lead_number,
          leadId: f.lead_number,
          customerName: f.customer_name,
          borrower: f.customer_name,
          mobile: f.mobile,
          amount: Number(f.requested_amount || 0),
          status: f.status,
          officerName: f.officer_name,
          panelSource: f.panel,
          holdReason: f.remarks,
          followupTime: f.followup_time,
          dateTimeIST: formatToIST(f.followup_time),
          createdAt: safeFormatDate(f.followup_time)
        }));
      }

      // 8. DOCS REQUIRED DRILLDOWN
      if (normalizedMetric === 'docs_required' || normalizedMetric === 'documents_required' || normalizedMetric === 'docs_pending') {
        const liveData = await this.getLiveTrackerData();
        return liveData.docRequests.map(d => ({
          id: d.id,
          leadNumber: d.lead_number,
          leadId: d.lead_number,
          customerName: d.customer_name,
          borrower: d.customer_name,
          mobile: d.mobile,
          status: d.upload_status,
          docType: d.doc_type,
          holdReason: d.reason,
          requirementType: d.requirement_type,
          dateTimeIST: formatToIST(d.created_at),
          createdAt: safeFormatDate(d.created_at)
        }));
      }

      return [];
    } catch (error) {
      console.error('[Dashboard Model Drilldown Error]:', error);
      throw error;
    }
  },

  /**
   * Real-time Live Operations Center Data (Holds, Follow-ups & Customer Document Requests)
   */
  async getLiveTrackerData() {
    try {
      // 1. Hold Cases across all panels
      const [holds] = await pool.query(`
        SELECT 
          l.id as id,
          l.id as lead_id,
          l.lead_number,
          l.name as customer_name,
          COALESCE(l.mobile, '') as mobile,
          l.status as lead_status,
          l.credit_status,
          l.sanction_status,
          COALESCE(l.requested_amount, 0) as requested_amount,
          COALESCE(l.approved_amount, 0) as approved_amount,
          COALESCE(l.notes, l.rejection_reason, 'Case placed on hold') as hold_reason,
          l.updated_at,
          l.created_at,
          u.name as telecaller_name,
          cu.name as credit_name,
          su.name as sanction_name,
          CASE 
            WHEN l.status LIKE '%CREDIT%' OR l.credit_status = 'HOLD' THEN 'Credit Underwriting'
            WHEN l.status LIKE '%SANCTION%' OR l.sanction_status = 'HOLD' THEN 'Sanction Panel'
            WHEN l.status LIKE '%TELECALLER%' THEN 'Telecalling Team'
            WHEN l.status LIKE '%DISBURSAL%' OR l.status LIKE '%ACCOUNT%' THEN 'Accounts & Disbursal'
            ELSE 'Operations / LOS'
          END as panel_source,
          COALESCE(cu.name, su.name, u.name, 'Operational Staff') as officer_name
        FROM leads l
        LEFT JOIN panel_users u ON (l.assigned_to = u.id AND UPPER(u.role) IN ${TC_ROLE_SQL})
        LEFT JOIN panel_users cu ON l.credit_assigned_to = cu.id
        LEFT JOIN panel_users su ON l.sanction_assigned_to = su.id
        WHERE l.status LIKE '%HOLD%' 
           OR l.credit_status = 'HOLD' 
           OR l.sanction_status = 'HOLD'
           OR l.notes LIKE '%HOLD%'
        ORDER BY l.updated_at DESC
        LIMIT 200
      `);

      // 2. Scheduled Follow-ups
      const [tcFollowups] = await pool.query(`
        SELECT 
          CONCAT('TC-', tf.id) as id,
          'Telecaller' as panel,
          tf.user_id,
          l.id as lead_id,
          COALESCE(l.lead_number, CONCAT('LEAD-', l.id), CONCAT('USR-', tf.user_id)) as lead_number,
          COALESCE(l.name, u.name, 'Customer') as customer_name,
          COALESCE(l.mobile, u.mobile_number, u.phone, '') as mobile,
          l.requested_amount,
          l.status as lead_status,
          tf.followed_by as officer_name,
          'Telecaller' as officer_role,
          tf.scheduled_on as followup_time,
          tf.mode,
          tf.note as remarks,
          'Customer Callback' as purpose,
          'HIGH' as priority,
          tf.status,
          tf.created_at,
          tf.updated_at
        FROM telecaller_follow_ups tf
        LEFT JOIN users u ON tf.user_id = u.id
        LEFT JOIN leads l ON l.user_id = tf.user_id OR l.id = tf.user_id
        ORDER BY tf.scheduled_on DESC
        LIMIT 200
      `);

      const [leadFollowups] = await pool.query(`
        SELECT 
          CONCAT('CR-', f.id) as id,
          'Credit' as panel,
          f.user_id,
          f.lead_id,
          COALESCE(l.lead_number, f.lead_number, CONCAT('LEAD-', f.lead_id)) as lead_number,
          COALESCE(l.name, u.name, 'Customer') as customer_name,
          COALESCE(l.mobile, u.mobile_number, u.phone, '') as mobile,
          l.requested_amount,
          l.status as lead_status,
          f.officer_name,
          f.officer_role,
          f.followup_time,
          'CALL' as mode,
          f.remarks,
          f.purpose,
          f.priority,
          f.status,
          f.created_at,
          f.updated_at
        FROM lead_followups f
        LEFT JOIN leads l ON f.lead_id = l.id
        LEFT JOIN users u ON f.user_id = u.id
        ORDER BY f.followup_time DESC
        LIMIT 100
      `).catch(() => [[]]);

      const allFollowups = [...leadFollowups, ...tcFollowups].sort((a, b) => new Date(b.followup_time) - new Date(a.followup_time));

      // 3. Customer Document Required
      const [rejDocs] = await pool.query(`
        SELECT 
          CONCAT('REJ-', cd.id) as id,
          cd.id as doc_id,
          cd.user_id,
          cd.lead_id,
          IF(cd.lead_id LIKE 'LEAD-%', cd.lead_id, COALESCE(l.lead_number, CONCAT('LEAD-', cd.lead_id))) as lead_number,
          COALESCE(l.name, u.name, 'Applicant') as customer_name,
          COALESCE(l.mobile, u.mobile_number, u.phone, '') as mobile,
          cd.doc_type,
          cd.file_name,
          cd.panel_verification_status as upload_status,
          cd.rejection_reason as reason,
          cd.created_at,
          'REUPLOAD_REQUIRED' as requirement_type
        FROM customer_documents cd
        LEFT JOIN leads l ON cd.lead_id = l.id
        LEFT JOIN users u ON cd.user_id = u.id
        WHERE cd.panel_verification_status = 'REJECTED'
        ORDER BY cd.id DESC
        LIMIT 150
      `);

      const [onboardingPending] = await pool.query(`
        SELECT 
          CONCAT('ONB-', l.id) as id,
          NULL as doc_id,
          l.user_id,
          l.id as lead_id,
          l.lead_number,
          l.name as customer_name,
          l.mobile,
          'KYC & Income Documents' as doc_type,
          NULL as file_name,
          'PENDING_UPLOAD' as upload_status,
          'Customer registration done, onboarding documents pending upload' as reason,
          l.created_at,
          'ONBOARDING_INCOMPLETE' as requirement_type
        FROM leads l
        WHERE l.status IN ('ONBOARDING_PENDING', 'DOCUMENT_PENDING', 'DOCS_REQUIRED')
        ORDER BY l.id DESC
        LIMIT 150
      `);

      const [creditDocReqs] = await pool.query(`
        SELECT 
          CONCAT('REQ-', cdr.id) as id,
          cdr.id as request_id,
          cdr.user_id,
          cdr.lead_id,
          COALESCE(l.lead_number, CONCAT('LEAD-', cdr.lead_id)) as lead_number,
          COALESCE(cdr.customer_name, l.name, 'Customer') as customer_name,
          COALESCE(cdr.customer_phone, l.mobile, '') as mobile,
          cdr.requested_documents as doc_type,
          cdr.token,
          cdr.status as upload_status,
          'Specific Document Upload Link Sent to Customer' as reason,
          cdr.created_at,
          cdr.expires_at,
          'DIRECT_REQUEST' as requirement_type
        FROM credit_document_requests cdr
        LEFT JOIN leads l ON cdr.lead_id = l.id
        ORDER BY cdr.id DESC
        LIMIT 100
      `).catch(() => [[]]);

      const allDocRequests = [...creditDocReqs, ...rejDocs, ...onboardingPending];

      const now = new Date();
      const todayStr = now.toDateString();

      const summary = {
        totalHolds: holds.length,
        telecallerHolds: holds.filter(h => String(h.panel_source).includes('Telecall')).length,
        creditHolds: holds.filter(h => String(h.panel_source).includes('Credit')).length,
        sanctionHolds: holds.filter(h => String(h.panel_source).includes('Sanction')).length,
        operationsHolds: holds.filter(h => String(h.panel_source).includes('Operations') || String(h.panel_source).includes('Accounts')).length,
        totalFollowups: allFollowups.length,
        pendingFollowups: allFollowups.filter(f => f.status === 'PENDING').length,
        dueFollowups: allFollowups.filter(f => f.status === 'PENDING' && new Date(f.followup_time) <= now).length,
        todayFollowups: allFollowups.filter(f => f.status === 'PENDING' && new Date(f.followup_time).toDateString() === todayStr).length,
        completedFollowups: allFollowups.filter(f => f.status === 'COMPLETED').length,
        totalDocsRequired: allDocRequests.length,
        rejectedDocsCount: rejDocs.length,
        onboardingPendingCount: onboardingPending.length,
        creditDocRequestsCount: creditDocReqs.length
      };

      return {
        summary,
        holds,
        followups: allFollowups,
        docRequests: allDocRequests,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      console.error('[Dashboard Model getLiveTrackerData Error]:', error);
      throw error;
    }
  },

  async updateFollowupStatus(followupId, status = 'COMPLETED', note = '') {
    try {
      const cleanId = String(followupId).replace(/^(TC|CR)-/, '');
      const isLeadFollowup = String(followupId).startsWith('CR-');

      if (isLeadFollowup) {
        await pool.query(
          `UPDATE lead_followups SET status = ?, remarks = CONCAT(COALESCE(remarks, ''), ' [Admin note: ', ?, ']'), updated_at = NOW() WHERE id = ?`,
          [status, note, cleanId]
        );
      } else {
        await pool.query(
          `UPDATE telecaller_follow_ups SET status = ?, note = CONCAT(COALESCE(note, ''), ' [Admin: ', ?, ']'), updated_at = NOW() WHERE id = ?`,
          [status, note, cleanId]
        );
      }
      return { success: true };
    } catch (error) {
      console.error('[Dashboard Model updateFollowupStatus Error]:', error);
      throw error;
    }
  },

  async updateLeadHoldStatus(leadId, action = 'RELEASE_HOLD', remarks = '', user = null) {
    try {
      let targetStatus = 'SENT_TO_CREDIT';
      if (action === 'RELEASE_HOLD') {
        targetStatus = 'SENT_TO_CREDIT';
      } else if (action === 'SET_HOLD') {
        targetStatus = 'CREDIT_HOLD';
      } else if (action === 'TELECALLER_HOLD') {
        targetStatus = 'TELECALLER_HOLD';
      } else if (action === 'SANCTION_HOLD') {
        targetStatus = 'SANCTION_HOLD';
      }

      await pool.query(
        `UPDATE leads SET status = ?, notes = CONCAT(COALESCE(notes, ''), ' [Hold action: ', ?, ' by ', ?, ' at ', NOW(), ']'), updated_at = NOW() WHERE id = ? OR lead_number = ?`,
        [targetStatus, remarks || action, user?.name || 'Super Admin', leadId, leadId]
      );

      // Log to panel_logs
      await pool.query(
        `INSERT INTO panel_logs (lead_id, user_name, action, details, created_at) VALUES (?, ?, ?, ?, NOW())`,
        [leadId, user?.name || 'Super Admin', action, remarks || `Status changed to ${targetStatus}`]
      ).catch(() => null);

      return { success: true, newStatus: targetStatus };
    } catch (error) {
      console.error('[Dashboard Model updateLeadHoldStatus Error]:', error);
      throw error;
    }
  }
};

export default dashboardModel;
