import { pool } from '../src/config/db.js';

async function main() {
  try {
    const [rows] = await pool.query(`
      SELECT l.id, l.lead_number, l.status, l.assigned_to, l.credit_manager_id, l.credit_assigned_to, l.reviewed_by, l.team_leader_id,
             pu_a.name as assigned_to_name, pu_a.role as assigned_to_role,
             pu_cm.name as cm_name, pu_cm.role as cm_role,
             pu_ca.name as ca_name, pu_ca.role as ca_role,
             pu_tl.name as tl_name, pu_tl.role as tl_role
      FROM leads l
      LEFT JOIN panel_users pu_a ON pu_a.id = l.assigned_to
      LEFT JOIN panel_users pu_cm ON pu_cm.id = l.credit_manager_id
      LEFT JOIN panel_users pu_ca ON pu_ca.id = l.credit_assigned_to
      LEFT JOIN panel_users pu_tl ON pu_tl.id = l.team_leader_id
      WHERE l.status = 'SENT_TO_CREDIT'
      ORDER BY l.id DESC
      LIMIT 10
    `);
    console.table(rows);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
