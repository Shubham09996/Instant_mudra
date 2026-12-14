const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function findTelecallerMeta() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  // Check tables
  const [tables] = await conn.query("SHOW TABLES");
  console.log('All tables:', tables.map(t => Object.values(t)[0]).filter(n => n.includes('tele') || n.includes('admin') || n.includes('staff') || n.includes('user') || n.includes('branch') || n.includes('team') || n.includes('rm')));

  // Check structure of telecaller or admin tables
  for (const t of ['telecallers', 'admin_users', 'staff_users', 'users', 'telecaller_leads']) {
    try {
      const [cols] = await conn.query(`DESCRIBE ${t}`);
      console.log(`\nColumns of ${t}:`, cols.map(c => c.Field));
    } catch (_) {}
  }

  await conn.end();
}

findTelecallerMeta().catch(console.error);
