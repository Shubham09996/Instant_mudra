import pool from '../src/config/db.js';

async function inspectFcuDeep() {
  console.log('=== FCU CASE WORKFLOWS (ALL 56) ===');
  const [fcuWf] = await pool.query(`
    SELECT stage, case_status, reviewed_by, COUNT(*) as cnt 
    FROM fcu_case_workflows 
    GROUP BY stage, case_status, reviewed_by
  `);
  console.log(fcuWf);

  console.log('=== APPLICATIONS STATUSES (ALL 244) ===');
  const [apps] = await pool.query(`
    SELECT status, COUNT(*) as cnt 
    FROM applications 
    GROUP BY status
  `);
  console.log(apps);

  console.log('=== USERS TELECALLER STAGES ===');
  const [tcStages] = await pool.query(`
    SELECT telecaller_stage, COUNT(*) as cnt 
    FROM users 
    GROUP BY telecaller_stage
  `);
  console.log(tcStages);

  console.log('=== FCU USERS ===');
  const [fcuUsers] = await pool.query('SELECT * FROM fcu_users');
  console.log(fcuUsers);

  console.log('=== FCU SPECIFIC TABLES COUNTS ===');
  const tables = [
    'fcu_document_reviews',
    'fcu_aadhaar_fetches',
    'fcu_ekyc_reviews',
    'fcu_corporate_email_verifications',
    'fcu_bank_penny_verifications',
    'fcu_field_verifications',
    'fcu_case_history',
    'fcu_case_locks',
    'fcu_click_logs',
    'fcu_requested_documents'
  ];
  for (const t of tables) {
    try {
      const [r] = await pool.query(`SELECT COUNT(*) as total FROM ${t}`);
      console.log(`${t}:`, r[0].total);
    } catch (e) {
      console.log(`${t}:`, e.message);
    }
  }

  process.exit(0);
}

inspectFcuDeep().catch(e => {
  console.error(e);
  process.exit(1);
});
