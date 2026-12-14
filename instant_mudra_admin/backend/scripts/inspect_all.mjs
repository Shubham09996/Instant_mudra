import pool from '../src/config/db.js';

async function checkAll() {
  console.log('=== 1. FCU CHECK ===');
  const [fcuUsers] = await pool.query('SELECT * FROM fcu_users');
  console.log('FCU Users:', fcuUsers);
  const [fcuWorkflows] = await pool.query('SELECT reviewed_by, stage, case_status, COUNT(*) as cnt FROM fcu_case_workflows GROUP BY reviewed_by, stage, case_status');
  console.log('FCU Workflows:', fcuWorkflows);

  console.log('=== 2. TELECALLER CHECK ===');
  const [tcStats] = await pool.query(`
    SELECT telecaller_id, telecaller_stage, COUNT(*) as cnt 
    FROM users 
    GROUP BY telecaller_id, telecaller_stage
  `);
  console.log('Telecaller Leads in users:', tcStats);

  console.log('=== 3. CREDIT CHECK ===');
  const [cmCols] = await pool.query('DESCRIBE credit_manager_lead_workflows');
  console.log('CM cols:', cmCols.map(c => c.Field));
  const [cmStats] = await pool.query(`
    SELECT credit_manager_id, stage, COUNT(*) as cnt 
    FROM credit_manager_lead_workflows 
    GROUP BY credit_manager_id, stage
  `);
  console.log('CM Workflows:', cmStats);

  console.log('=== 4. FIELD CHECK ===');
  const [fieldCols] = await pool.query('DESCRIBE field_verification_reports');
  console.log('Field cols:', fieldCols.map(c => c.Field));
  const [fieldStats] = await pool.query(`
    SELECT field_user_id, outcome, COUNT(*) as cnt 
    FROM field_verification_reports 
    GROUP BY field_user_id, outcome
  `);
  console.log('Field Reports:', fieldStats);

  console.log('=== 5. APPLICATION STATUSES ===');
  const [appStats] = await pool.query('SELECT status, COUNT(*) as cnt FROM applications GROUP BY status');
  console.log('Applications:', appStats);

  process.exit(0);
}

checkAll().catch(e => {
  console.error(e);
  process.exit(1);
});
