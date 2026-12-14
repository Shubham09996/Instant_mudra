import pool from '../config/db.js';
import { formatToIST, safeFormatDate } from '../utils/dateHelper.js';
import { rejectedLoanModel } from './rejectedLoanModel.js';
import { resolveCustomerReferral } from './userModel.js';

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

async function computeTimeframeMetrics(period, branchId = null) {
  let totalLeads = 0;
  const branchFilter = branchId ? `AND branch_id = ${Number(branchId)}` : '';
  const lBranchFilter = branchId ? `AND l.branch_id = ${Number(branchId)}` : '';
  try {
    const [leadsRows] = await pool.query(`SELECT COUNT(*) as c FROM leads WHERE ${getTimeframeFilter('created_at', period)} ${branchFilter}`);
    totalLeads = Number(leadsRows[0]?.c || 0);
  } catch { }

  let totalDisbursed = 0;
  let totalPrincipal = 0;
  let activeLoansCount = 0;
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
          OR ln.status IN ('ACTIVE', 'DISBURSED', 'COMPLETED', 'CLOSED')
        )
        ${lBranchFilter}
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

  let totalRepayable = 0;
  let totalOutstanding = 0;
  try {
    const dueExpr = `COALESCE(cam.repay_date, ln.maturity_date, DATE_ADD(COALESCE(d.disbursed_at, ln.disbursement_date, l.updated_at, l.created_at), INTERVAL COALESCE(cam.tenure_days, ln.tenure_days, 30) DAY))`;

    const [dueRows] = await pool.query(`
      SELECT 
        l.id as lead_id,
        CAST(COALESCE(MAX(ln.total_payable), MAX(cam.total_amount_payable), MAX(l.approved_amount) * 1.08, 0) AS DECIMAL(15,2)) as repayable,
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
        OR ln.status = 'ACTIVE'
      )
      ${lBranchFilter}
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
  async getDashboardData(timeframe = 'today', branchId = null) {
    try {
      const isCustom = typeof timeframe === 'string' && timeframe.startsWith('custom:');
      const validTimeframes = ['today', 'yesterday', 'this_week', 'this_month', 'previous_month', 'this_year', 'total'];
      const activePeriod = isCustom ? timeframe : (validTimeframes.includes(timeframe.toLowerCase()) ? timeframe.toLowerCase() : 'today');

      const cacheKey = `${String(timeframe || 'today')}_${branchId || 'all'}`;
      const cached = dashboardCache.get(cacheKey);
      if (cached && (Date.now() - cached.ts < DASHBOARD_CACHE_TTL)) {
        return cached.data;
      }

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
        computeTimeframeMetrics('today', branchId),
        computeTimeframeMetrics('yesterday', branchId),
        computeTimeframeMetrics('this_week', branchId),
        computeTimeframeMetrics('this_month', branchId),
        computeTimeframeMetrics('previous_month', branchId),
        computeTimeframeMetrics('this_year', branchId),
        computeTimeframeMetrics('total', branchId),
        isCustom ? computeTimeframeMetrics(timeframe, branchId) : Promise.resolve(null)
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

      const branchLeadWhere = branchId ? `WHERE branch_id = ${Number(branchId)}` : '';
      let usersCountVal = 0;
      if (branchId) {
        const [uRes] = await pool.query('SELECT COUNT(DISTINCT user_id) as total FROM leads WHERE branch_id = ? AND user_id IS NOT NULL', [branchId]);
        usersCountVal = Number(uRes[0]?.total || 0);
      } else {
        const [uRes] = await pool.query('SELECT COUNT(*) as total FROM users');
        usersCountVal = Number(uRes[0]?.total || 0);
      }
      const [leadsCount] = await pool.query(`SELECT COUNT(*) as total FROM leads ${branchLeadWhere}`);
      const totalCustomersAllTime = usersCountVal || leadsCount[0]?.total || 0;
      const totalApplications = leadsCount[0]?.total || 0;

      // 2. Queue metrics
      const [pendingCounts] = await pool.query(`
        SELECT 
          SUM(CASE WHEN status IN ('SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'SANCTION_PENDING') THEN 1 ELSE 0 END) as credit_pending,
          SUM(CASE WHEN status IN ('SANCTION_APPROVED', 'SANCTION_CONFIRMED', 'ENACH_ACTIVE', 'DISBURSED') THEN 1 ELSE 0 END) as credit_approved,
          SUM(CASE WHEN status IN ('Approved', 'SANCTION_APPROVED', 'ENACH_ACTIVE') AND status != 'DISBURSED' THEN 1 ELSE 0 END) as ready_disbursal,
          COALESCE(SUM(CASE WHEN status IN ('Approved', 'SANCTION_APPROVED', 'ENACH_ACTIVE') AND status != 'DISBURSED' THEN approved_amount ELSE 0 END), 0) as ready_amount,
          COALESCE(SUM(approved_amount), 0) as total_sanctioned,
          SUM(CASE WHEN status IN ('SENT_TO_FCU', 'FCU_HOLD') OR current_stage = 'FCU' THEN 1 ELSE 0 END) as fcu_pending,
          SUM(CASE WHEN dsa_id IS NOT NULL OR dsa_code IS NOT NULL THEN 1 ELSE 0 END) as dsa_leads
        FROM leads
        ${branchLeadWhere}
      `);

      const creditPending = Number(pendingCounts[0]?.credit_pending || 0);
      const creditApprovedCount = Number(pendingCounts[0]?.credit_approved || 0);
      const readyDisbursalCount = Number(pendingCounts[0]?.ready_disbursal || 0);
      const readyDisbursalAmount = Number(pendingCounts[0]?.ready_amount || 0);
      const totalSanctionedAmount = Number(pendingCounts[0]?.total_sanctioned || 0);
      const fcuPending = Number(pendingCounts[0]?.fcu_pending || 0);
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
          ${branchId ? `AND user_id IN (SELECT user_id FROM leads WHERE branch_id = ${Number(branchId)} AND user_id IS NOT NULL)` : ''}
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
        ${branchId ? `AND branch_id = ${Number(branchId)}` : ''}
      `);

      const slabMicroCount = Number(slabs[0]?.micro_cnt || 0);
      const slabMicroAmt = Number(slabs[0]?.micro_amt || 0);
      const slabMidCount = Number(slabs[0]?.mid_cnt || 0);
      const slabMidAmt = Number(slabs[0]?.mid_amt || 0);
      const slabHighCount = Number(slabs[0]?.high_cnt || 0);
      const slabHighAmt = Number(slabs[0]?.high_amt || 0);

      const [cmCount] = await pool.query(`SELECT COUNT(*) as total FROM panel_users WHERE role = "CREDIT" AND status = "ACTIVE" ${branchId ? `AND branch_id = ${Number(branchId)}` : ''}`);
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
          ${branchId ? `WHERE lead_id IN (SELECT id FROM leads WHERE branch_id = ${Number(branchId)})` : ''}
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

      // Funnel Breakdown
      const [funnelCounts] = await pool.query(`
        SELECT 
          COUNT(*) as total_entry,
          SUM(CASE WHEN assigned_to IS NOT NULL AND assigned_to != '' THEN 1 ELSE 0 END) as tc_assigned,
          SUM(CASE WHEN status IN ('SENT_TO_CREDIT_BY_FCU', 'FCU_APPROVED', 'SANCTION_APPROVED', 'ENACH_ACTIVE', 'DISBURSED') THEN 1 ELSE 0 END) as fcu_cleared,
          SUM(CASE WHEN status IN ('SANCTION_APPROVED', 'ENACH_ACTIVE', 'DISBURSED') THEN 1 ELSE 0 END) as cr_approved,
          SUM(CASE WHEN status = 'DISBURSED' THEN 1 ELSE 0 END) as disbursed_cnt
        FROM leads
        ${branchLeadWhere}
      `);

      const funnel = [
        { name: 'LOS Entry', v: Number(funnelCounts[0]?.total_entry || totalCustomersAllTime) },
        { name: 'Telecaller', v: Number(funnelCounts[0]?.tc_assigned || 0) },
        { name: 'FCU Checked', v: Number(funnelCounts[0]?.fcu_cleared || 0) },
        { name: 'Credit Approved', v: Number(funnelCounts[0]?.cr_approved || 0) },
        { name: 'Disbursed', v: Number(funnelCounts[0]?.disbursed_cnt || totalLoans) }
      ];

      // Staff counts per team panel from panel_users
      const [staffCounts] = await pool.query(`
        SELECT 
          SUM(CASE WHEN role = 'TELECALLER' THEN 1 ELSE 0 END) as tc_cnt,
          SUM(CASE WHEN role = 'FCU' THEN 1 ELSE 0 END) as fcu_cnt,
          SUM(CASE WHEN role = 'CREDIT' THEN 1 ELSE 0 END) as cr_cnt,
          SUM(CASE WHEN role = 'OPERATIONS' THEN 1 ELSE 0 END) as acct_cnt,
          SUM(CASE WHEN role LIKE '%COLLECTION%' THEN 1 ELSE 0 END) as col_cnt,
          SUM(CASE WHEN role = 'DSA' THEN 1 ELSE 0 END) as dsa_cnt
        FROM panel_users
        ${branchId ? `WHERE branch_id = ${Number(branchId)}` : ''}
      `);

      const teamPanels = {
        telecaller: { label: 'Telecaller', icon: '📞', count: Number(staffCounts[0]?.tc_cnt || 0), stat: `${Number(staffCounts[0]?.tc_cnt || 0)} Active Agents`, color: '#0EA5E9' },
        fcu: { label: 'FCU', icon: '🔎', count: Number(staffCounts[0]?.fcu_cnt || 0), stat: `${fcuPending} in review`, color: '#7C3AED' },
        field: { label: 'Field', icon: '🗺️', count: 0, stat: '0 reports', color: '#F59E0B' },
        credit: { label: 'Credit', icon: '🏦', count: Number(staffCounts[0]?.cr_cnt || 0), stat: `${creditPending} in review`, color: '#1B4FD8' },
        accountant: { label: 'Accountant', icon: '🧾', count: Number(staffCounts[0]?.acct_cnt || 0), stat: `${readyDisbursalCount > 0 ? readyDisbursalCount + ' ready to disburse' : 'Reconciled'}`, color: '#475569' },
        collection: { label: 'Collection', icon: '📥', count: Number(staffCounts[0]?.col_cnt || 0), stat: `${overdueAccountsCount} overdue`, color: '#EF4444' }
      };

      // CIBIL Distribution
      const [cDist] = await pool.query(`
        SELECT 
          SUM(CASE WHEN cibil_score < 650 THEN 1 ELSE 0 END) as poor,
          SUM(CASE WHEN cibil_score >= 650 AND cibil_score < 700 THEN 1 ELSE 0 END) as fair,
          SUM(CASE WHEN cibil_score >= 700 AND cibil_score < 750 THEN 1 ELSE 0 END) as good,
          SUM(CASE WHEN cibil_score >= 750 THEN 1 ELSE 0 END) as excellent
        FROM leads
        WHERE cibil_score IS NOT NULL AND cibil_score > 0
        ${branchId ? `AND branch_id = ${Number(branchId)}` : ''}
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

      const currentMonth = monthNames[now.getMonth()];
      const efficiency = totalDisbursed > 0 ? Math.min(Math.round(((totalDisbursed - totalOverdue) / totalDisbursed) * 100), 100) : 100;

      let branchDistribution = null;
      if (branchId) {
        try {
          const [bRows] = await pool.query('SELECT * FROM branches WHERE id = ? LIMIT 1', [branchId]);
          if (bRows && bRows.length > 0) {
            const b = bRows[0];
            const [todayBranchLeads] = await pool.query(`
              SELECT COUNT(*) as c FROM leads 
              WHERE branch_id = ? 
                AND DATE(created_at) = CURDATE()
            `, [branchId]);
            const [todayTotalLeads] = await pool.query(`
              SELECT COUNT(*) as c FROM leads 
              WHERE DATE(created_at) = CURDATE()
            `);
            const bCount = Number(todayBranchLeads[0]?.c || 0);
            const totCount = Number(todayTotalLeads[0]?.c || 0);
            const achievedPct = totCount > 0 ? Number(((bCount / totCount) * 100).toFixed(1)) : 0;

            const [tlRows] = await pool.query('SELECT COUNT(*) as c FROM panel_users WHERE branch_id = ? AND role = "TEAM_LEADER" AND status = "ACTIVE"', [branchId]);
            const [staffRows] = await pool.query('SELECT COUNT(*) as c FROM panel_users WHERE branch_id = ? AND status = "ACTIVE"', [branchId]);

            const activeTls = Number(tlRows[0]?.c || 0);
            const activeStaff = Number(staffRows[0]?.c || 0);

            branchDistribution = {
              branchId: b.id,
              branch_id: b.id,
              branchName: b.name,
              branch_name: b.name,
              branchCode: b.code,
              branch_code: b.code,
              city: b.city,
              state: b.state,
              targetPercentage: Number(b.lead_percentage || 0),
              target_allocation_pct: Number(b.lead_percentage || 0),
              todayBranchLeads: bCount,
              leads_today_count: bCount,
              todayTotalLeads: totCount,
              leads_total_today_all_branches: totCount,
              todayAchievedPercentage: achievedPct,
              achieved_allocation_pct: achievedPct,
              active_tls_count: activeTls,
              active_staff_count: activeStaff,
              isAutoEnabled: Boolean(b.auto_distribution_enabled)
            };
          }
        } catch (e) {
          console.warn('[Dashboard] branchDistribution warning:', e.message);
        }
      }

      const result = {
        currentMonth,
        efficiency: `${efficiency}% Efficiency`,
        selectedTimeframe: activePeriod,
        timeframeBreakdown,
        branchDistribution,
        branch_distribution: branchDistribution,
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
          fcuPending,
          fieldCases: 0,
          telecallerCallsToday: 0,
          dsaLeads
        },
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
  async getDrilldownData(metric, timeframe = 'today', branchId = null) {
    try {
      const isCustom = typeof timeframe === 'string' && timeframe.startsWith('custom:');
      const validTimeframes = ['today', 'yesterday', 'this_week', 'this_month', 'previous_month', 'this_year', 'total'];
      const activePeriod = isCustom ? timeframe : (validTimeframes.includes(String(timeframe).toLowerCase()) ? String(timeframe).toLowerCase() : 'today');
      const normalizedMetric = String(metric || '').toLowerCase().trim();
      const branchDrillFilter = branchId ? `AND l.branch_id = ${Number(branchId)}` : '';

      const [staff] = await pool.query('SELECT id, name, email, phone, role FROM panel_users WHERE status = "ACTIVE" OR status = "1"').catch(() => [[]]);
      const rejResult = await rejectedLoanModel.getRejectedLoans({ limit: 2000, branchId }).catch(() => null);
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

      const resolveLeadStaff = (r, rej = null) => {
        const sUpper = String(r.status || r.loan_status || '').toUpperCase().trim();
        const stageUpper = String(r.lifecycleStage || r.current_stage || '').toUpperCase().trim();
        const numLeadId = Number(r.lead_db_id || r.id);
        const leadLogs = numLeadId ? (panelLogsByLead.get(numLeadId) || []) : [];

        const isTelecallerStage = ['NEW_LEAD', 'NEW', 'TELECALLER_PENDING', 'CALLING_IN_PROGRESS', 'DOCS_PENDING', 'DOCS_RECEIVED', 'FOLLOW_UP', 'NOT_INTERESTED', 'NOT_REACHABLE', 'CALL_BACK', 'TELECALLER_COMPLETED', 'ONBOARDING'].includes(sUpper);
        const isTelecallerRejected = sUpper.includes('REJECT') && (stageUpper === 'TELECALLER' || stageUpper === 'TELECALLING' || (r.rejected_by && !r.rejected_by.toLowerCase().includes('credit') && !r.rejected_by.toLowerCase().includes('fcu')));

        // 1. Resolve Telecaller & Status on Lead
        let telecallerStaff = null;
        const tcLog = leadLogs.find(l => 
          String(l.panel_name || '').toUpperCase() === 'TELECALLER' && 
          l.user_name && 
          !['system', 'admin', 'credit manager'].includes(l.user_name.toLowerCase())
        );

        const rawAssigned = r.assigned_to || r.telecaller_id || r.telecaller_name;
        const tcUser = staff.find(s => 
          (s.role === 'TELECALLER' || s.role === 'CALLER') &&
          (String(s.id) === String(rawAssigned) || s.name.toLowerCase() === String(rawAssigned).toLowerCase())
        );

        const tcName = tcUser?.name || tcLog?.user_name || (r.telecaller_name ? r.telecaller_name : null);
        const tcId = tcUser?.id || (tcLog?.panel_user_id ? tcLog.panel_user_id : '01');

        if (tcName) {
          const tcCode = `TC-${String(tcName.replace(/[^A-Za-z]/g, '').slice(0, 4)).toUpperCase()}${tcId}`;
          let tcLeadStatus = 'NEW';
          if (isTelecallerRejected) {
            tcLeadStatus = 'REJECTED';
          } else if (['CALLING_IN_PROGRESS', 'DOCS_PENDING', 'FOLLOW_UP', 'DOCS_RECEIVED', 'NOT_INTERESTED', 'NOT_REACHABLE', 'CALL_BACK', 'ONBOARDING'].includes(sUpper)) {
            tcLeadStatus = 'IN_PROGRESS';
          } else if (
            tcLog?.action === 'STATUS_UPDATE' || 
            tcLog?.new_status === 'SENT_TO_CREDIT' || 
            ['SENT_TO_CREDIT', 'SENT_TO_FCU', 'CAM_APPROVED', 'SANCTION_APPROVED', 'DISBURSED', 'ACTIVE', 'CLOSED', 'COMPLETED'].includes(sUpper)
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

        // 2. Resolve FCU Staff & Outcome (Only when lead was actually handled by or sent to FCU)
        let fcuStaff = null;
        const fcuLog = numLeadId ? (fcuLogMap.get(numLeadId) || leadLogs.find(l => String(l.panel_name || '').toUpperCase() === 'FCU' && l.user_name && l.user_name.toLowerCase() !== 'system')) : null;
        const rawReviewer = (r.reviewed_by || '').replace(/^Credit Manager:\s*/i, '').trim();
        const fcuUserByReviewer = staff.find(s => s.role === 'FCU' && (s.name.toLowerCase() === rawReviewer.toLowerCase() || String(s.id) === rawReviewer));
        const fcuUserByLog = fcuLog ? staff.find(s => s.role === 'FCU' && (String(s.id) === String(fcuLog.panel_user_id) || s.name.toLowerCase() === String(fcuLog.user_name).toLowerCase())) : null;
        const fcuUser = fcuUserByLog || fcuUserByReviewer || (fcuLog?.user_name ? { name: fcuLog.user_name, id: fcuLog.panel_user_id || '01' } : null);

        const isFcuExplicitStage = stageUpper === 'FCU' || stageUpper.includes('FCU');
        const isFcuExplicitStatus = [
          'SENT_TO_FCU',
          'FCU_PENDING',
          'FCU_IN_PROGRESS',
          'FCU_FIELD_VERIFICATION',
          'FCU_FIELD_WAIVE',
          'SENT_TO_FCU_BY_CREDIT',
          'FCU_HOLD',
          'FCU_REJECTED',
          'FCU_APPROVED',
          'SENT_TO_CREDIT_BY_FCU'
        ].includes(sUpper);

        const hadFcuInvolvement = Boolean(fcuLog || isFcuExplicitStage || isFcuExplicitStatus || fcuUserByReviewer);
        const isFcuReview = hadFcuInvolvement && (['SENT_TO_FCU', 'FCU_PENDING', 'FCU_IN_PROGRESS', 'FCU_FIELD_VERIFICATION', 'SENT_TO_FCU_BY_CREDIT'].includes(sUpper) || stageUpper === 'FCU');
        const isFcuHold = hadFcuInvolvement && sUpper === 'FCU_HOLD';
        const isFcuRejected = hadFcuInvolvement && (sUpper === 'FCU_REJECTED' || (rej && rej.panelName && rej.panelName.toUpperCase().includes('FCU')));

        if (hadFcuInvolvement) {
          const fcuName = fcuUser?.name || fcuLog?.user_name || 'FCU Officer';
          const fcuEmpId = fcuUser ? `FCU-0${fcuUser.id}` : 'FCU-01';

          const isFcuApproved = ['SENT_TO_CREDIT_BY_FCU', 'FCU_APPROVED', 'FCU_FIELD_WAIVE'].includes(sUpper) || 
            (fcuLog && (fcuLog.action === 'FCU_APPROVE' || fcuLog.action === 'SENT_TO_CREDIT_BY_FCU' || fcuLog.new_status === 'FCU_APPROVED' || fcuLog.new_status === 'SENT_TO_CREDIT_BY_FCU')) ||
            (!isFcuReview && !isFcuHold && !isFcuRejected && ['CAM_APPROVED', 'SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'AGREEMENT_SIGNED', 'ENACH_ACTIVE', 'DISBURSED', 'COMPLETED', 'ACTIVE', 'CLOSED'].includes(sUpper));

          if (isFcuRejected) {
            fcuStaff = {
              name: r.rejected_by || (rej && rej.employeeName) || fcuName,
              empId: fcuEmpId,
              status: 'REJECTED'
            };
          } else if (isFcuHold) {
            fcuStaff = {
              name: fcuName,
              empId: fcuEmpId,
              status: 'HOLD'
            };
          } else if (isFcuApproved) {
            fcuStaff = {
              name: fcuName,
              empId: fcuEmpId,
              status: 'APPROVED'
            };
          } else if (isFcuReview) {
            fcuStaff = {
              name: fcuName,
              empId: fcuEmpId,
              status: 'IN_REVIEW'
            };
          }
        }

        // 3. Resolve Credit Staff & Outcome
        let creditStaff = null;
        const rawCreditMgr = r.credit_manager_id || r.credit_assigned_to;
        const crUser = staff.find(s => (s.role === 'CREDIT' || s.role === 'ADMIN') && (String(s.id) === String(rawCreditMgr) || s.name.toLowerCase() === String(rawCreditMgr).toLowerCase()));
        const crName = crUser ? crUser.name : (r.reviewed_by ? r.reviewed_by.replace(/^Credit Manager:\s*/i, '').trim() : 'Credit Manager');
        const crEmpId = crUser ? `CR-0${crUser.id}` : 'CR-011';

        const isCreditApproved = ['CAM_APPROVED', 'SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'AGREEMENT_SIGNED', 'ENACH_ACTIVE', 'ENACH_PENDING', 'ENACH_INITIATED', 'READY_TO_DISBURSE', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'COMPLETED', 'ACTIVE', 'CLOSED'].includes(sUpper);
        const isCreditRejected = sUpper.includes('CREDIT_REJECT') || (rej && rej.panelName && rej.panelName.toUpperCase().includes('CREDIT'));
        const isCreditInReview = ['SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'CREDIT_REVIEW', 'CREDIT_PENDING', 'CAM_PENDING', 'CAM_SAVED', 'SANCTION_PENDING'].includes(sUpper) || stageUpper === 'CREDIT';
        const isCreditHold = sUpper === 'CREDIT_HOLD';

        if (!isTelecallerStage && !isTelecallerRejected) {
          if (isCreditRejected) {
            creditStaff = {
              name: r.rejected_by || (rej && rej.employeeName) || crName,
              empId: crEmpId,
              status: 'REJECTED'
            };
          } else if (isCreditHold) {
            creditStaff = {
              name: crName,
              empId: crEmpId,
              status: 'HOLD'
            };
          } else if (isCreditInReview) {
            creditStaff = {
              name: crName,
              empId: crEmpId,
              status: 'IN_REVIEW'
            };
          } else if (isCreditApproved) {
            creditStaff = {
              name: crName,
              empId: crEmpId,
              status: 'APPROVED'
            };
          }
        }

        return { telecallerStaff, creditStaff, sanctionStaff: creditStaff, fcuStaff: creditStaff };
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
            COALESCE(crd.cibil_score, crd.score, l.cibil_score, NULL) as cibil_score,
            COALESCE(pu.name, 'Operations Officer') as assigned_officer,
            l.source,
            l.campaign,
            l.dsa_id,
            l.dsa_code,
            l.assigned_to,
            l.credit_manager_id,
            l.credit_assigned_to,
            l.reviewed_by,
            l.rejected_by,
            l.rejection_reason,
            l.rejected_at,
            l.created_at
          FROM leads l
          LEFT JOIN users u ON l.user_id = u.id
          LEFT JOIN (
            SELECT user_id, lead_id, cibil_score, score,
                   ROW_NUMBER() OVER (PARTITION BY COALESCE(lead_id, user_id) ORDER BY id DESC) as rn
            FROM credit_report_details
          ) crd ON (crd.rn = 1 AND (crd.lead_id = l.id OR (crd.user_id = l.user_id AND l.user_id IS NOT NULL)))
          LEFT JOIN panel_users pu ON l.assigned_to = pu.id
          WHERE ${getTimeframeFilter('l.created_at', activePeriod)} ${branchDrillFilter}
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
          const { telecallerStaff, fcuStaff, creditStaff } = resolveLeadStaff(r, rej);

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
              if (stageUpper.includes('FCU')) resolvedStatus = 'Rejected (FCU)';
              else if (stageUpper.includes('TELECALL')) resolvedStatus = 'Rejected (Telecaller)';
              else if (stageUpper.includes('CREDIT')) resolvedStatus = 'Rejected (Credit)';
              else if (stageUpper.includes('ADMIN')) resolvedStatus = 'Rejected (Admin)';
              else if (stageUpper.includes('FIELD')) resolvedStatus = 'Rejected (Field)';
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
            cibilScore: r.cibil_score ? Number(r.cibil_score) : 'Not Generated',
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
              CAST(COALESCE(MAX(ln.total_payable), MAX(cam.total_amount_payable), MAX(l.approved_amount) * 1.08, 0) AS DECIMAL(15,2)) as outstanding,
              CASE WHEN MAX(l.status) IN ('CLOSED', 'COMPLETED') OR MAX(ln.status) IN ('CLOSED', 'COMPLETED') THEN 'CLOSED' ELSE 'DISBURSED' END as loan_status,
              COALESCE(MAX(d.disbursed_at), MAX(ln.disbursement_date), MAX(l.updated_at), MAX(l.created_at)) as disbursed_date,
              MAX(l.assigned_to) as assigned_to,
              MAX(l.reviewed_by) as reviewed_by,
              MAX(l.credit_manager_id) as credit_manager_id,
              MAX(l.credit_assigned_to) as credit_assigned_to,
              MAX(l.status) as raw_lead_status,
              MAX(l.current_stage) as current_stage,
              MAX(l.created_at) as created_at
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

          const { telecallerStaff, fcuStaff, creditStaff } = resolveLeadStaff({
            assigned_to: la.assigned_to,
            reviewed_by: la.reviewed_by,
            credit_manager_id: la.credit_manager_id,
            credit_assigned_to: la.credit_assigned_to,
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
              CAST(COALESCE(MAX(ln.total_payable), MAX(cam.total_amount_payable), MAX(l.approved_amount) * 1.08, 0) AS DECIMAL(15,2)) as total_repayable,
              COALESCE((SELECT SUM(amount) FROM loan_repayments lr WHERE lr.loan_id = MAX(ln.id) AND lr.status IN ('SUCCESS', 'PAID', 'Success', 'COMPLETED')), 0) as paid_amount,
              COALESCE(MAX(cam.repay_date), MAX(ln.maturity_date), DATE_ADD(COALESCE(MAX(d.disbursed_at), MAX(ln.disbursement_date), MAX(l.updated_at), MAX(l.created_at)), INTERVAL COALESCE(MAX(cam.tenure_days), MAX(ln.tenure_days), 30) DAY)) as due_date,
              COALESCE(MAX(d.disbursed_at), MAX(ln.disbursement_date), MAX(l.updated_at), MAX(l.created_at)) as disbursed_on,
              CASE WHEN MAX(l.status) IN ('CLOSED', 'COMPLETED') THEN 'Closed' ELSE 'Active' END as status,
              MAX(l.created_at) as created_at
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

          outResults.push({
            id: String(la.loan_id),
            loanId: String(la.loan_id),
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

          const { telecallerStaff, fcuStaff, creditStaff } = resolveLeadStaff({
            assigned_to: r.assigned_to,
            reviewed_by: r.reviewed_by,
            credit_manager_id: r.credit_manager_id,
            credit_assigned_to: r.credit_assigned_to,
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

      return [];
    } catch (error) {
      console.error('[Dashboard Model Drilldown Error]:', error);
      throw error;
    }
  }
};

export default dashboardModel;
