const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function check() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME, port: process.env.DB_PORT || 3306
  });
  const [logs] = await conn.query("SELECT id, endpoint_url, request_payload FROM api_logs WHERE api_name LIKE '%CRIF%' ORDER BY id DESC LIMIT 3");
  for (const l of logs) {
    console.log(`Log #${l.id} (${l.endpoint_url}):`, l.request_payload);
  }
  await conn.end();
}
check().catch(console.error);
