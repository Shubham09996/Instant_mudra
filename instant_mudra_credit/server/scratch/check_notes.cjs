const mysql = require('mysql2/promise');
require('dotenv').config({ path: 'server/.env' });

(async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  const [rows] = await conn.query("SELECT id, lead_number, application_no, lead_reference_no, user_id, name FROM leads WHERE id = 573 OR lead_number LIKE '%620444%'");
  console.log('Query rows:', rows);

  await conn.end();
})();
