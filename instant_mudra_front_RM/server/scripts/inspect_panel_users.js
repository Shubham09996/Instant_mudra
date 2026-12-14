const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function inspectTables() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  for (const t of ['branches', 'panel_users', 'telecaller_details']) {
    try {
      const [cols] = await conn.query(`DESCRIBE ${t}`);
      console.log(`\nColumns of ${t}:`, cols.map(c => c.Field));
      const [rows] = await conn.query(`SELECT * FROM ${t} LIMIT 5`);
      console.log(`Sample data of ${t}:`, rows);
    } catch (e) {
      console.log(`Error on ${t}:`, e.message);
    }
  }

  await conn.end();
}

inspectTables().catch(console.error);
