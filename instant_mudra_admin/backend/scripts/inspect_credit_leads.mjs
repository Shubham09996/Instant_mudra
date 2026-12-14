import { pool } from '../src/config/db.js';

async function checkAllCreditLeads() {
  const [allLeads] = await pool.query(`
    SELECT id, lead_number, name, status, current_stage, credit_manager_id, credit_assigned_to, reviewed_by, created_at, updated_at
    FROM leads
    ORDER BY id DESC
  `);
  console.log(`Total leads in DB: ${allLeads.length}`);
  console.log('All Leads:', allLeads);

  const [panelUsers] = await pool.query(`SELECT id, name, email, role, status FROM panel_users WHERE role IN ('CREDIT', 'ADMIN')`);
  console.log('Credit & Admin Staff:', panelUsers);

  process.exit(0);
}

checkAllCreditLeads();
