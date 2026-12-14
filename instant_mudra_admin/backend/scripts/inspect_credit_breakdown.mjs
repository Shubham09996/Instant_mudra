import pool from '../src/config/db.js';

async function main() {
  console.log('=== CREDIT_MANAGER_LEAD_WORKFLOWS BY CREDIT_MANAGER_ID ===');
  const [cmwRows] = await pool.query(`
    SELECT credit_manager_id, workflow_status, case_status, reviewed_by, COUNT(*) as cnt
    FROM credit_manager_lead_workflows
    GROUP BY credit_manager_id, workflow_status, case_status, reviewed_by
  `);
  console.table(cmwRows);

  console.log('=== ALL ROWS IN CREDIT_MANAGER_LEAD_WORKFLOWS ===');
  const [allCmw] = await pool.query(`
    SELECT id, user_id, application_id, credit_manager_id, workflow_status, case_status, reviewed_by, created_at, updated_at
    FROM credit_manager_lead_workflows
    ORDER BY id ASC
  `);
  console.table(allCmw);

  console.log('=== USERS TABLE WITH credit_manager_id ===');
  const [cmUsers] = await pool.query(`
    SELECT id, mobile_number, credit_manager_id, telecaller_id, status, created_at, updated_at
    FROM users
    WHERE credit_manager_id IS NOT NULL
  `);
  console.table(cmUsers);

  console.log('=== LEADS TABLE BY credit_manager_id ===');
  const [leadsByCm] = await pool.query(`
    SELECT credit_manager_id, status, COUNT(*) as cnt
    FROM leads
    GROUP BY credit_manager_id, status
  `);
  console.table(leadsByCm);

  process.exit(0);
}

main();
