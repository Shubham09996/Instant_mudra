import pool from '../src/config/db.js';

async function check() {
  const [rows] = await pool.query(`SELECT * FROM leads LIMIT 1`);
  console.log('Columns in leads:', Object.keys(rows[0] || {}));
  const [all] = await pool.query(`SELECT id, lead_number, name, status, current_stage, created_at FROM leads ORDER BY id ASC`);
  console.log('All DB Leads:');
  all.forEach(l => {
    console.log(`ID: ${l.id}, Num: ${l.lead_number}, Name: ${l.name}, Status: ${l.status}, Stage: ${l.current_stage}`);
  });
  process.exit(0);
}

check().catch(console.error);
