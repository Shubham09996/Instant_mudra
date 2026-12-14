import pool from '../src/config/db.js';

async function inspectTeams() {
  console.log('=== TELECALLER LEADS IN USERS TABLE ===');
  const [tcCounts] = await pool.query(`
    SELECT telecaller_id, COUNT(*) as cnt 
    FROM users 
    GROUP BY telecaller_id
  `);
  console.log(tcCounts);

  console.log('=== USERS TOTAL ===');
  const [totalUsers] = await pool.query('SELECT COUNT(*) as total FROM users');
  console.log('Total users:', totalUsers[0].total);

  console.log('=== CREDIT MANAGERS & WORKFLOWS ===');
  const [cmRoster] = await pool.query('SELECT id, name, email, status FROM credit_managers');
  console.log('Credit Managers:', cmRoster);
  const [cmw] = await pool.query('SELECT credit_manager_id, workflow_status, case_status, COUNT(*) as cnt FROM credit_manager_lead_workflows GROUP BY credit_manager_id, workflow_status, case_status');
  console.log('Credit Workflows:', cmw);

  console.log('=== FIELD USERS & REPORTS ===');
  const [fuRoster] = await pool.query('SELECT id, name, employee_id, status FROM field_users');
  console.log('Field Users:', fuRoster);
  const [fvr] = await pool.query('SELECT field_user_id, outcome, COUNT(*) as cnt FROM field_verification_reports GROUP BY field_user_id, outcome');
  console.log('Field Reports:', fvr);

  console.log('=== APPLICATION LOGS (TELECALLER / FCU / CREDIT) ===');
  const [logCounts] = await pool.query(`
    SELECT 
      CASE 
        WHEN action LIKE '%TELECALLER%' OR action LIKE '%CALL%' THEN 'TELECALLER'
        WHEN action LIKE '%FCU%' THEN 'FCU'
        WHEN action LIKE '%CREDIT%' THEN 'CREDIT'
        WHEN action LIKE '%FIELD%' THEN 'FIELD'
        ELSE 'OTHER'
      END as category,
      COUNT(*) as count
    FROM application_logs
    GROUP BY category
  `);
  console.log(logCounts);

  process.exit(0);
}

inspectTeams().catch(e => {
  console.error(e);
  process.exit(1);
});
