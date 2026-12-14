import { pool } from '../src/config/db.js';

async function main() {
  try {
    const [lah] = await pool.query(
      `SELECT * FROM lead_assignment_history WHERE lead_id = 'LEAD-278104' OR lead_pk = 736 ORDER BY id ASC`
    );
    console.log('lead_assignment_history for LEAD-278104:', lah);

    // Let's also check all logs for lead 736 across all tables!
    const [pLogs] = await pool.query(
      `SELECT id, panel_user_id, panel_name, user_name, action, old_status, new_status, remarks, created_at 
       FROM panel_logs WHERE lead_id = 736 OR lead_id = 'LEAD-278104' ORDER BY id ASC`
    );
    console.log('panel_logs for 736:', pLogs);

    const [crLogs] = await pool.query(
      `SELECT id, panel_user_id, user_name, action, old_status, new_status, remarks, created_at 
       FROM credit_panel_logs WHERE lead_id = 736 OR lead_id = 'LEAD-278104' ORDER BY id ASC`
    );
    console.log('credit_panel_logs for 736:', crLogs);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
