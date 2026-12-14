import { pool } from '../src/config/db.js';

async function main() {
  try {
    const [leads] = await pool.query(`
      SELECT l.id, l.lead_number, l.name, l.mobile, l.status, l.assigned_to, l.team_leader_id, 
             l.credit_manager_id, l.credit_assigned_to, l.reviewed_by, l.sanction_assigned_to, l.branch_id,
             pu_tl.name as tl_name, pu_rm.name as rm_name, pu_cr.name as cr_name
      FROM leads l
      LEFT JOIN panel_users pu_tl ON pu_tl.id = l.team_leader_id
      LEFT JOIN panel_users pu_rm ON pu_rm.id = l.assigned_to
      LEFT JOIN panel_users pu_cr ON (pu_cr.id = l.credit_manager_id)
      WHERE pu_rm.name LIKE '%Raja%'
      ORDER BY l.id DESC LIMIT 10
    `);
    console.log('Leads with Raja Kumar as RM:', JSON.stringify(leads, null, 2));

    // Also check panel_logs or telecaller_panel_logs for Raja Kumar
    const [puRaja] = await pool.query(`SELECT id, name, role, branch_id, team_leader_id FROM panel_users WHERE name LIKE '%Raja%'`);
    console.log('Raja user in panel_users:', puRaja);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
