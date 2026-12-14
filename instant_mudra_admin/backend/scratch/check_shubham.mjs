import pool from '../src/config/db.js';

async function check() {
  const [pu] = await pool.query("SELECT id, name, email, role FROM panel_users WHERE email LIKE '%shubham%'");
  console.log("panel_users matches:", pu);
  const [au] = await pool.query("SELECT id, name, email, role FROM admin_users WHERE email LIKE '%shubham%'").catch(() => [[]]);
  console.log("admin_users matches:", au);
  process.exit(0);
}
check();
