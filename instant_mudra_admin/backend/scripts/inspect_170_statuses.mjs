import pool from '../src/config/db.js';

async function check() {
  const [rows] = await pool.query(`
    SELECT id, lead_id, user_id, status, FC_agent, created_at 
    FROM leads 
    WHERE created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')
    ORDER BY id DESC
  `);
  console.log('Total leads in MTD:', rows.length);

  const statusCounts = {};
  for (const r of rows) {
    statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
  }
  console.log('Exact Status Breakdown in 170 MTD:');
  console.log(statusCounts);

  process.exit(0);
}

check().catch(console.error);
