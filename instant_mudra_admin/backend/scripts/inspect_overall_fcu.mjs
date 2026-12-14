import pool from '../src/config/db.js';

async function check() {
  console.log('=== 1. FCU Case Workflows Columns ===');
  const [cols] = await pool.query('DESCRIBE fcu_case_workflows');
  console.table(cols.map(c => ({ Field: c.Field, Type: c.Type })));

  console.log('=== 2. Overall Totals in fcu_case_workflows ===');
  const [totalWorkflows] = await pool.query(`
    SELECT 
      COUNT(*) as total_cases,
      COUNT(DISTINCT application_id) as distinct_apps,
      SUM(CASE WHEN case_status = 'SENT_TO_CREDIT' THEN 1 ELSE 0 END) as sent_to_credit,
      SUM(CASE WHEN stage = 'FCU_APPROVED' OR case_status = 'APPROVED' THEN 1 ELSE 0 END) as fcu_approved,
      SUM(CASE WHEN case_status IN ('REJECTED', 'FORWARDED_REJECT') THEN 1 ELSE 0 END) as rejected,
      SUM(CASE WHEN case_status = 'HOLD' THEN 1 ELSE 0 END) as on_hold,
      SUM(CASE WHEN stage IN ('FIELD_ASSIGNED', 'FIELD_VERIFICATION') THEN 1 ELSE 0 END) as field_verification
    FROM fcu_case_workflows
  `);
  console.table(totalWorkflows);

  console.log('=== 3. Officer wise in fcu_case_workflows ===');
  const [officerStats] = await pool.query(`
    SELECT 
      w.reviewed_by as officer_id,
      COALESCE(u.name, 'Unassigned') as officer_name,
      COALESCE(u.email, '—') as officer_email,
      COUNT(*) as total_assigned,
      SUM(CASE WHEN w.case_status = 'SENT_TO_CREDIT' THEN 1 ELSE 0 END) as sent_to_credit,
      SUM(CASE WHEN w.stage = 'FCU_APPROVED' OR w.case_status = 'APPROVED' THEN 1 ELSE 0 END) as fcu_approved,
      SUM(CASE WHEN w.case_status IN ('REJECTED', 'FORWARDED_REJECT') THEN 1 ELSE 0 END) as rejected,
      SUM(CASE WHEN w.case_status = 'HOLD' THEN 1 ELSE 0 END) as on_hold,
      SUM(CASE WHEN w.stage IN ('FIELD_ASSIGNED', 'FIELD_VERIFICATION') THEN 1 ELSE 0 END) as field_cases
    FROM fcu_case_workflows w
    LEFT JOIN fcu_users u ON u.id = w.reviewed_by
    GROUP BY w.reviewed_by, u.name, u.email
  `);
  console.table(officerStats);

  console.log('=== 4. Total fcu_users in DB ===');
  const [fcuUsers] = await pool.query('SELECT * FROM fcu_users');
  console.table(fcuUsers);

  console.log('=== 5. Total loan_applications statuses ===');
  const [loanApps] = await pool.query('SELECT status, COUNT(*) as count FROM loan_applications GROUP BY status');
  console.table(loanApps);

  console.log('=== 6. Total leads stages ===');
  const [leads] = await pool.query('SELECT stage, COUNT(*) as count FROM leads GROUP BY stage');
  console.table(leads);

  console.log('=== 7. Total fcu_document_checks ===');
  const [docChecks] = await pool.query(`
    SELECT verification_status, COUNT(*) as count 
    FROM fcu_document_checks 
    GROUP BY verification_status
  `);
  console.table(docChecks);

  process.exit(0);
}

check().catch(err => {
  console.error(err);
  process.exit(1);
});
