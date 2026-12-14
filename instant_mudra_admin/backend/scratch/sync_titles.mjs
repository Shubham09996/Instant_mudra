import pool from '../src/config/db.js';

async function syncTitles() {
  await pool.query("UPDATE panel_users SET name = 'Ankit Choudhary (CEO)' WHERE id = 286");
  await pool.query("UPDATE panel_users SET name = 'Santosh (HOD)' WHERE id = 287");
  const [rows] = await pool.query("SELECT id, name, email, role FROM panel_users WHERE id IN (1, 285, 286, 287)");
  console.log('Updated panel_users admins:');
  console.table(rows);
  process.exit(0);
}

syncTitles().catch(console.error);
