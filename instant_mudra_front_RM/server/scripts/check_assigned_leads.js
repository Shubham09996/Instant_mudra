const mysql = require('mysql2/promise');
require('dotenv').config({ path: 'server/.env' });

async function check() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  const [leads] = await conn.query('SELECT id, lead_number, name, status, assigned_to, source, source_reference, user_id FROM leads WHERE assigned_to = ? OR assigned_to = ? OR LOWER(assigned_to) LIKE ?', ['69', 69, '%anumati%']);
  console.log('Leads matching Anumati (id 69):', leads);

  const [allAssigned] = await conn.query('SELECT assigned_to, count(*) as count FROM leads GROUP BY assigned_to ORDER BY count DESC LIMIT 20');
  console.log('Top assigned_to values in DB:', allAssigned);

  const [statusCounts] = await conn.query('SELECT status, count(*) as count FROM leads GROUP BY status');
  console.log('Status counts:', statusCounts);

  await conn.end();
}

check().catch(console.error);
