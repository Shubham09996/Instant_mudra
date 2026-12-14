import pool from '../src/config/db.js';

async function testDynamicMetrics() {
  // 1. Leads
  const [leads] = await pool.query(`
    SELECT id, lead_id, user_id, loan_id, status, FC_agent, reviewed_by, field_assigned_to, created_at, updated_at
    FROM leads
    WHERE created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')
    ORDER BY id DESC
  `);

  const isPendingApp = (s) => ['Sent to FCU', 'sent_to_fcu', 'NEW_LEAD', 'FCU_PENDING'].includes(s);
  const isHold = (s) => ['FCU_HOLD', 'hold', 'ON HOLD', 'credit_hold'].includes(s) || String(s).toLowerCase().includes('hold');
  const isDocApproved = (s) => ['sent_to_credit', 'SENT_TO_CREDIT', 'SENT_TO_ACCOUNTS', 'VIDEO_KYC_APPROVED', 'VIDEO_KYC_SENT', 'approved', 'FCU_APPROVED', 'AGREEMENT_SIGNED', 'AGREEMENT_SENT', 'DISBURSED'].includes(s);
  const isDisbursed = (s) => s === 'DISBURSED' || s === 'SENT_TO_ACCOUNTS' || String(s).toLowerCase().includes('disburs');
  const isRejected = (s) => String(s).toLowerCase().includes('reject') || s === 'Fraud Blacklisted';
  const isCredit = (s) => ['sent_to_credit', 'credit_hold', 'ON HOLD', 'AGREEMENT_SIGNED', 'AGREEMENT_SENT', 'VIDEO_KYC_APPROVED', 'VIDEO_KYC_SENT'].includes(s);
  const isFraud = (s) => s === 'Fraud Blacklisted' || String(s).toLowerCase().includes('fraud');

  const applications = leads.filter(l => isPendingApp(l.status)).length;
  const fcuHold = leads.filter(l => isHold(l.status)).length;
  const fcuApproved = leads.filter(l => isDocApproved(l.status)).length;
  const disbursed = leads.filter(l => isDisbursed(l.status)).length;
  const rejectedClosed = leads.filter(l => isRejected(l.status)).length;
  const creditTeam = leads.filter(l => isCredit(l.status)).length;
  const fraudDetected = leads.filter(l => isFraud(l.status)).length;

  const totalDecided = fcuApproved + rejectedClosed;
  const approvalRate = totalDecided > 0 ? ((fcuApproved / totalDecided) * 100).toFixed(1) + '%' : '0.0%';
  const rejectionRate = totalDecided > 0 ? ((rejectedClosed / totalDecided) * 100).toFixed(1) + '%' : '0.0%';

  console.log('Summary metrics:');
  console.log({
    totalReceived: leads.length,
    applications,
    fcuHold,
    fcuApproved,
    disbursed,
    rejectedClosed,
    creditTeam,
    fraudDetected,
    approvalRate,
    rejectionRate
  });

  // Daily throughput for the current week (Mon-Sun)
  const daysOfWeek = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const dailyBreakdown = daysOfWeek.map(d => ({ day: d, assigned: 0, completed: 0, pct: 0 }));

  // Populate from recent 7 days leads:
  const now = new Date();
  const last7DaysLeads = leads.filter(l => (now - new Date(l.created_at)) <= 7 * 24 * 60 * 60 * 1000);
  console.log('Last 7 Days Assigned Total:', last7DaysLeads.length);

  last7DaysLeads.forEach(l => {
    const dayIndex = (new Date(l.created_at).getDay() + 6) % 7; // 0=Mon, 6=Sun
    dailyBreakdown[dayIndex].assigned += 1;
    if (isDocApproved(l.status) || isRejected(l.status)) {
      dailyBreakdown[dayIndex].completed += 1;
    }
  });

  dailyBreakdown.forEach(d => {
    d.pct = d.assigned > 0 ? Math.min(100, Math.round((d.completed / d.assigned) * 100)) : 0;
  });
  console.log('Daily Breakdown:', dailyBreakdown);

  // 8 Weeks TAT trend
  const [weeklyTat] = await pool.query(`
    SELECT 
      CONCAT('W', wk) as week_label,
      avg_tat
    FROM (
      SELECT 
        WEEK(created_at) as wk,
        ROUND(AVG(TIMESTAMPDIFF(HOUR, created_at, COALESCE(updated_at, NOW()))) / 24, 1) as avg_tat
      FROM leads
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 8 WEEK)
      GROUP BY wk
      ORDER BY wk ASC
      LIMIT 8
    ) t
  `);
  console.log('Weekly TAT:', weeklyTat);

  process.exit(0);
}

testDynamicMetrics().catch(console.error);
