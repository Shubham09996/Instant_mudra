import { pool, testConnection } from '../src/config/db.js';

async function run() {
  await testConnection();
  const [cols] = await pool.query("SHOW COLUMNS FROM leads LIKE '%tenure%'");
  console.log("Leads tenure columns:", cols);
  const [camCols] = await pool.query("SHOW COLUMNS FROM cam_details LIKE '%tenure%'");
  console.log("cam_details tenure columns:", camCols);
  const [allLeadsCols] = await pool.query("SHOW COLUMNS FROM leads");
  console.log("All leads columns:", allLeadsCols.map(c => c.Field));
  process.exit(0);
}
run();
