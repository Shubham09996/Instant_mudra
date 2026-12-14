import { pool } from '../src/config/db.js';

async function main() {
  try {
    const [tcLogs] = await pool.query(
      `SELECT * FROM telecaller_panel_logs WHERE lead_id = 736 OR lead_id = 'LEAD-278104' OR lead_id = 0`
    );
    console.log('telecaller_panel_logs count:', tcLogs.length);
    console.log('Sample telecaller_panel_logs:', tcLogs.slice(0, 10));

    // Also check what lead_id values are in telecaller_panel_logs
    const [distinctLeads] = await pool.query(`SELECT DISTINCT lead_id FROM telecaller_panel_logs LIMIT 10`);
    console.log('distinct lead_id in telecaller_panel_logs:', distinctLeads);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
