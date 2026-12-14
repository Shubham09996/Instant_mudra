import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config({ path: './backend/.env' });

async function checkOrphanedLeads() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  const orphanIds = [34, 36, 58, 77, 79, 80, 85, 109, 117, 118, 119];
  const [rows] = await conn.query('SELECT * FROM leads WHERE id IN (?)', [orphanIds]);
  console.log('Orphan leads count:', rows.length);
  for (const r of rows) {
    console.log(r.id, r.lead_number, r.name, r.mobile, r.user_id, r.status);
  }

  // Check if any loans, repayments, etc. exist for these leads
  const [loans] = await conn.query('SELECT * FROM loans WHERE lead_id IN (?)', [orphanIds]);
  console.log('Loans for orphan leads:', loans.length);

  await conn.end();
}

checkOrphanedLeads().catch(console.error);
