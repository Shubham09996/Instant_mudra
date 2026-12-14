import pool from '../src/config/db.js';

async function inspectKalam() {
  console.log('=== 1. KALAM USER DETAILS ===');
  const [kalamUser] = await pool.query('SELECT * FROM fcu_users WHERE email = "kalam@friendlysalary.com" OR id = 4');
  console.log(kalamUser);

  console.log('=== 2. FCU CASE WORKFLOWS WHERE reviewed_by = 4 (OR previously 4) ===');
  const [kalamCases] = await pool.query(`
    SELECT 
      fc.id as workflow_id,
      fc.application_id,
      fc.stage,
      fc.case_status,
      fc.reviewed_by,
      fc.field_assigned_to,
      fc.created_at,
      a.status as app_status,
      a.loan_amount,
      u.lead_number,
      u.mobile_number,
      p.full_name as customer_name
    FROM fcu_case_workflows fc
    LEFT JOIN applications a ON fc.application_id = a.id
    LEFT JOIN users u ON a.user_id = u.id
    LEFT JOIN user_profiles p ON a.user_id = p.user_id
    ORDER BY fc.id ASC
  `);
  console.log('Total FCU cases in fcu_case_workflows:', kalamCases.length);

  const byStageStatus = {};
  kalamCases.forEach(c => {
    const key = `stage: [${c.stage}] | case_status: [${c.case_status}] | app_status: [${c.app_status}]`;
    byStageStatus[key] = (byStageStatus[key] || 0) + 1;
  });
  console.log('All 56 FCU Cases Breakdown:');
  console.log(JSON.stringify(byStageStatus, null, 2));

  console.log('=== 3. FCU CASE HISTORY FOR KALAM ===');
  try {
    const [history] = await pool.query('SELECT * FROM fcu_case_history LIMIT 10');
    console.log('fcu_case_history sample:', history);
  } catch (e) { console.log('fcu_case_history:', e.message); }

  console.log('=== 4. APPLICATION LOGS PERFORMED BY KALAM OR FCU ===');
  const [fcuLogs] = await pool.query(`
    SELECT 
      action, status, COUNT(*) as count 
    FROM application_logs 
    WHERE action LIKE '%FCU%' OR details LIKE '%Kalam%' OR details LIKE '%kalam%' OR performed_by_name LIKE '%kalam%'
    GROUP BY action, status
  `);
  console.log('FCU Logs:', fcuLogs);

  console.log('=== 5. WHAT EXACT METRICS EXIST FOR KALAM ===');
  const total = kalamCases.length;
  const sentToCredit = kalamCases.filter(c => c.case_status === 'SENT_TO_CREDIT').length;
  const fcuApproved = kalamCases.filter(c => c.stage === 'FCU_APPROVED' || c.case_status === 'APPROVED').length;
  const fieldVerification = kalamCases.filter(c => c.stage === 'FIELD_ASSIGNED' || c.case_status === 'FIELD_VERIFICATION').length;
  const rejected = kalamCases.filter(c => c.case_status === 'REJECTED' || c.case_status === 'FORWARDED_REJECT' || c.stage === 'REJECTED').length;
  const hold = kalamCases.filter(c => c.case_status === 'HOLD' || c.stage === 'HOLD').length;
  const pending = kalamCases.filter(c => c.case_status === 'IN_QUEUE' || c.stage === 'FCU_PENDING' || c.stage === 'DOCUMENT_REVIEW').length;

  console.log({
    officer: 'Kalam (kalam@friendlysalary.com)',
    totalCasesAssigned: total,
    sentToCreditCases: sentToCredit,
    fcuApprovedCases: fcuApproved,
    totalCleared: sentToCredit + fcuApproved,
    fieldCases: fieldVerification,
    rejectedCases: rejected,
    holdCases: hold,
    pendingInReview: pending
  });

  process.exit(0);
}

inspectKalam().catch(e => {
  console.error(e);
  process.exit(1);
});
