import pool from '../src/config/db.js';

async function verify() {
  const [leads] = await pool.query(
    "SELECT id, lead_number, credit_assigned_to, credit_manager_id, reviewed_by, assigned_to FROM leads WHERE credit_assigned_to = 178 OR credit_manager_id = 178 OR reviewed_by LIKE '%Palak%'"
  );
  console.log(`Leads matching Palak now (${leads.length}):`, leads);
  process.exit(0);
}

verify().catch(console.error);
