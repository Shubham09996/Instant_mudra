import pool from '../src/config/db.js';

async function checkMismatch() {
  const [rows] = await pool.query(`
    SELECT id, lead_number, assigned_to, credit_assigned_to, credit_manager_id, reviewed_by, status, current_stage 
    FROM leads 
    WHERE credit_assigned_to IS NOT NULL 
      AND credit_manager_id IS NOT NULL 
      AND credit_assigned_to != credit_manager_id
  `);
  console.log(`Found ${rows.length} rows where credit_assigned_to != credit_manager_id:`);
  console.log(rows);

  const [palakLeads] = await pool.query(`
    SELECT id, lead_number, assigned_to, credit_assigned_to, credit_manager_id, reviewed_by, status, current_stage 
    FROM leads 
    WHERE credit_assigned_to = '178' OR credit_manager_id = '178' OR reviewed_by LIKE '%Palak%'
  `);
  console.log(`\nAll leads touching Palak (ID 178): ${palakLeads.length}`);
  console.log(palakLeads);

  process.exit(0);
}

checkMismatch().catch(console.error);
