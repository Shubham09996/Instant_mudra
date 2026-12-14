import { pool } from '../src/config/db.js';

async function main() {
  const [rows] = await pool.query(`
    SELECT l.id, l.lead_number, l.status, l.current_stage, l.sanction_assigned_to, pu.name as sanction_officer_name, pu.role 
    FROM leads l 
    LEFT JOIN panel_users pu ON l.sanction_assigned_to = pu.id 
    WHERE l.sanction_assigned_to IS NOT NULL
  `);
  console.log('Sanction assigned leads:', rows);
  process.exit(0);
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
