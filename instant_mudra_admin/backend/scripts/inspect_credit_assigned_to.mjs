import pool from '../src/config/db.js';

async function main() {
  const [leadCols] = await pool.query(`
    SELECT id, user_id, lead_id, status, credit_manager_id, credit_assigned_to, credit_status, reviewed_by, updated_at
    FROM leads
    WHERE credit_manager_id IS NOT NULL 
       OR credit_assigned_to IS NOT NULL 
       OR reviewed_by LIKE '%Ritik%' 
       OR reviewed_by LIKE '%Sanjana%'
       OR status IN ('sent_to_credit', 'credit_hold', 'CAM_SAVED')
  `);
  console.log(`=== LEADS WITH CREDIT FIELDS (Total: ${leadCols.length}) ===`);
  console.table(leadCols);

  const [usersWithCm] = await pool.query(`
    SELECT id, lead_number, application_number, mobile_number, telecaller_id, credit_manager_id, updated_at
    FROM users
    WHERE credit_manager_id IS NOT NULL
  `);
  console.log(`=== USERS WITH CREDIT_MANAGER_ID (Total: ${usersWithCm.length}) ===`);
  console.table(usersWithCm);

  process.exit(0);
}

main();
