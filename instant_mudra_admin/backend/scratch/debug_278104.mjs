import { pool } from '../src/config/db.js';

async function main() {
  try {
    const [leads] = await pool.query('SELECT * FROM leads WHERE lead_number = ?', ['LEAD-278104']);
    const lead = leads[0];
    console.log('Lead 278104 DB row:');
    console.log('id:', lead.id);
    console.log('user_id:', lead.user_id);
    console.log('assigned_to:', lead.assigned_to);
    console.log('team_leader_id:', lead.team_leader_id);
    console.log('credit_manager_id:', lead.credit_manager_id);
    console.log('credit_assigned_to:', lead.credit_assigned_to);
    console.log('reviewed_by:', lead.reviewed_by);

    const [assignedStaff] = await pool.query('SELECT id, name, role, status FROM panel_users WHERE id = ?', [lead.assigned_to]);
    console.log('Staff with id lead.assigned_to (176):', assignedStaff);

    // Also check what leads exist for this user_id!
    const [userLeads] = await pool.query('SELECT id, lead_number, assigned_to, team_leader_id, status FROM leads WHERE user_id = ?', [lead.user_id]);
    console.log('All leads for this user_id:', userLeads);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
