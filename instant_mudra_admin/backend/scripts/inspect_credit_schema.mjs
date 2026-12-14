import { pool } from '../src/config/db.js';

async function main() {
  try {
    const [cols] = await pool.query("SHOW COLUMNS FROM leads LIKE 'status'");
    console.log('STATUS COLUMN:', JSON.stringify(cols[0], null, 2));

    const [stages] = await pool.query("SHOW COLUMNS FROM leads LIKE 'current_stage'");
    console.log('CURRENT_STAGE COLUMN:', JSON.stringify(stages[0], null, 2));

    const [leadStatuses] = await pool.query("SELECT status, current_stage, COUNT(id) as count FROM leads GROUP BY status, current_stage");
    console.log('DISTINCT STATUSES IN DB:', JSON.stringify(leadStatuses, null, 2));

    const [allCols] = await pool.query("SHOW COLUMNS FROM leads");
    console.log('ALL COLUMNS:', allCols.map(c => `${c.Field} (${c.Type})`));

    const [creditStaff] = await pool.query("SELECT id, name, email, role, status FROM panel_users WHERE role = 'CREDIT'");
    console.log('CREDIT STAFF:', creditStaff);

    const [creditCases] = await pool.query(`
      SELECT id, lead_number, name, status, current_stage, credit_manager_id, created_at, updated_at 
      FROM leads 
      WHERE current_stage = 'CREDIT' 
         OR status LIKE '%CREDIT%' 
         OR status LIKE '%CAM%' 
         OR status LIKE '%SANCTION%' 
         OR status LIKE '%AGREEMENT%' 
         OR status LIKE '%ENACH%'
    `);
    console.log('ALL CREDIT-LIKE LEADS:', JSON.stringify(creditCases, null, 2));

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
