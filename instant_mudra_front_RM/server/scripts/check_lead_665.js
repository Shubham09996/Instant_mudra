const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

async function checkLead665() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME, port: process.env.DB_PORT || 3306
  });
  const [rows] = await conn.query('SELECT * FROM telecaller_panel_logs WHERE lead_id = 665');
  console.log('Lead 665 logs:', rows);
  const [lead] = await conn.query(`
    SELECT l.id, l.lead_number, l.name, l.mobile, l.assigned_to, pu.name as rm_name, l.status, l.created_at, l.updated_at 
    FROM leads l 
    LEFT JOIN panel_users pu ON l.assigned_to = pu.id 
    WHERE l.id = 665
  `);
  console.log('Lead 665 info:', lead);
  await conn.end();
}

checkLead665().catch(console.error);
