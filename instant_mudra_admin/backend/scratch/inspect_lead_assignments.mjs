import { pool } from '../src/config/db.js';

async function main() {
  try {
    const [recentLeads] = await pool.query(`
      SELECT id, lead_number, name, mobile, status, 
             assigned_to, team_leader_id, credit_manager_id, credit_assigned_to, 
             sanction_manager_id, sanction_assigned_to, fi_assigned_to, 
             collection_agent, branch_id
      FROM leads 
      ORDER BY id DESC LIMIT 5
    `);
    console.log('Recent 5 leads in DB:', JSON.stringify(recentLeads, null, 2));

    const [lahCols] = await pool.query(`DESCRIBE lead_assignment_history`).catch(e => [[{ Field: e.message }]]);
    console.log('lead_assignment_history cols:', lahCols.map(c => c.Field));

    const [recentLAH] = await pool.query(`SELECT * FROM lead_assignment_history ORDER BY id DESC LIMIT 5`).catch(() => [[]]);
    console.log('Recent lead_assignment_history:', JSON.stringify(recentLAH, null, 2));

    const [panelLogs] = await pool.query(`SELECT * FROM panel_logs ORDER BY id DESC LIMIT 5`).catch(() => [[]]);
    console.log('Recent panel_logs:', JSON.stringify(panelLogs, null, 2));

    // Also check the specific lead shown in user's screenshot!
    // In user screenshot:
    // Team Leader: Irfan Ali, Ranchi Central Branch [RNC-01]
    // RM / Telecaller: Raja Kumar
    // Credit Underwriting: Palak Kumari
    // Sanction: Pending Sanction / Unassigned
    // Field: Pending Trigger / Unassigned
    const [matchLeads] = await pool.query(`
      SELECT l.id, l.lead_number, l.name, l.mobile, l.status, l.assigned_to, l.team_leader_id, 
             l.credit_manager_id, l.credit_assigned_to, l.reviewed_by, l.sanction_assigned_to, l.branch_id,
             pu_tl.name as tl_name, pu_rm.name as rm_name, pu_cr.name as cr_name
      FROM leads l
      LEFT JOIN panel_users pu_tl ON pu_tl.id = l.team_leader_id
      LEFT JOIN panel_users pu_rm ON pu_rm.id = l.assigned_to
      LEFT JOIN panel_users pu_cr ON (pu_cr.id = l.credit_manager_id OR pu_cr.id = l.credit_assigned_to)
      WHERE pu_tl.name LIKE '%Irfan%' OR pu_rm.name LIKE '%Raja%' OR pu_cr.name LIKE '%Palak%'
      ORDER BY l.id DESC LIMIT 5
    `);
    console.log('Matched leads matching screenshot officers:', JSON.stringify(matchLeads, null, 2));

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
