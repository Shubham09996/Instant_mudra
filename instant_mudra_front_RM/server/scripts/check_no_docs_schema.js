const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function checkNoDocsCases() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  // Check leads columns
  const [cols] = await conn.query('DESCRIBE leads');
  const colNames = cols.map(c => c.Field);
  console.log('Relevant leads columns:', colNames.filter(c => c.includes('rm') || c.includes('assign') || c.includes('status') || c.includes('doc') || c.includes('telecaller') || c.includes('credit')));

  // Check customer_documents or documents table
  const [docTables] = await conn.query("SHOW TABLES LIKE '%doc%'");
  console.log('Doc tables:', docTables);

  // Check distinct statuses in leads
  const [statuses] = await conn.query("SELECT status, count(*) as count FROM leads GROUP BY status");
  console.log('Statuses in leads:', statuses);

  await conn.end();
}

checkNoDocsCases().catch(console.error);
