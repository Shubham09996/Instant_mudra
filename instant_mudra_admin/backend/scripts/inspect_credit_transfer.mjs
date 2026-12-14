import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve('backend/.env') });
import pool from '../src/config/db.js';

async function main() {
  try {
    const [cms] = await pool.query('SELECT * FROM credit_managers');
    console.log('=== CREDIT MANAGERS ===');
    console.table(cms);

    const [leadCols] = await pool.query('DESCRIBE leads');
    console.log('=== LEADS COLUMNS ===');
    console.log(leadCols.map(c => c.Field));

    const [leads] = await pool.query(`
      SELECT id, user_id, lead_id, status, credit_manager_id, reviewed_by, updated_at
      FROM leads 
      WHERE status IN ('sent_to_credit', 'credit_hold', 'CAM_SAVED') 
         OR credit_manager_id IS NOT NULL 
         OR reviewed_by LIKE '%Ritik%' 
         OR reviewed_by LIKE '%Sanjana%'
    `);
    console.log(`=== LEADS FOR CREDIT (Total: ${leads.length}) ===`);
    console.table(leads);

    const [wfCols] = await pool.query('SHOW TABLES LIKE "%credit%"');
    console.log('=== CREDIT TABLES ===');
    console.log(wfCols);

    const [workflows] = await pool.query('SELECT * FROM credit_manager_lead_workflows');
    console.log(`=== WORKFLOWS (Total: ${workflows.length}) ===`);
    console.table(workflows);

    const [usersWithCm] = await pool.query(`
      SELECT id, mobile_number, credit_manager_id, telecaller_id, status 
      FROM users 
      WHERE credit_manager_id IS NOT NULL
    `);
    console.log(`=== USERS WITH credit_manager_id (Total: ${usersWithCm.length}) ===`);
    console.table(usersWithCm);

    const [apps] = await pool.query(`
      SELECT id, user_id, status, lead_id, created_at
      FROM applications
      ORDER BY id DESC LIMIT 20
    `);
    console.log(`=== APPLICATIONS (Total: ${apps.length}) ===`);
    console.table(apps);

  } catch (err) {
    console.error(err);
  } finally {
    process.exit(0);
  }
}

main();
