import { pool } from '../src/config/db.js';

async function checkDetails() {
  try {
    for (const t of ['telecaller_sessions', 'agent_audit_logs', 'audit_logs', 'hr_users']) {
      try {
        const [cols] = await pool.query(`DESCRIBE ${t}`);
        console.log(`\nTable ${t} columns:`);
        console.table(cols.map(c => ({ Field: c.Field, Type: c.Type })));
        const [rows] = await pool.query(`SELECT * FROM ${t} ORDER BY id DESC LIMIT 3`);
        console.log(`Sample rows from ${t}:`, rows);
      } catch (err) {
        console.log(`Could not describe ${t}:`, err.message);
      }
    }
    process.exit(0);
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
}

checkDetails();
