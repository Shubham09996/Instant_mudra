import { pool } from '../src/config/db.js';

async function main() {
  const [rows] = await pool.query(`
    SELECT 
      l.id, l.lead_number,
      pu_bm.id as bm_id, pu_bm.name as bm_name,
      pu_cm.id as cm_id, pu_cm.name as cm_name,
      pu_sn.id as sn_id, pu_sn.name as sn_name,
      b.manager_id, l.branch_manager_id,
      l.credit_manager_id, l.credit_assigned_to,
      l.sanction_manager_id, l.sanction_assigned_to
    FROM leads l
    LEFT JOIN branches b ON l.branch_id = b.id
    LEFT JOIN panel_users pu_bm ON (b.manager_id = pu_bm.id OR l.branch_manager_id = pu_bm.id)
    LEFT JOIN panel_users pu_cm ON (l.credit_manager_id = pu_cm.id OR l.credit_assigned_to = pu_cm.id)
    LEFT JOIN panel_users pu_sn ON (l.sanction_manager_id = pu_sn.id OR l.sanction_assigned_to = pu_sn.id)
    WHERE l.id = 696
  `);
  console.log('Results for lead 696:', rows);

  // Check branch 2
  const [branches] = await pool.query('SELECT * FROM branches WHERE id = 2');
  console.log('Branch 2:', branches);

  // Check who user 44 is
  const [user44] = await pool.query('SELECT id, name, email, role FROM panel_users WHERE id = 44');
  console.log('User 44:', user44);

  // Check user 25
  const [user25] = await pool.query('SELECT id, name, email, role FROM panel_users WHERE id = 25');
  console.log('User 25:', user25);

  process.exit(0);
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
