import pool from '../src/config/db.js';

async function run() {
  const [cols] = await pool.query("DESCRIBE lead_assignment_history");
  console.log("LEAD ASSIGNMENT HISTORY COLUMNS:", cols.map(c => ({ Field: c.Field, Type: c.Type })));
  
  const [recentLogs] = await pool.query("SELECT * FROM lead_assignment_history ORDER BY id DESC LIMIT 3");
  console.log("RECENT ASSIGNMENT HISTORY:", recentLogs);

  process.exit(0);
}

run().catch(console.error);
