import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config({ path: './backend/.env' });

async function checkBranches() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  const [branches] = await conn.query('SELECT * FROM branches');
  console.log('=== BRANCHES IN DB ===');
  console.table(branches);

  const [leadBranches] = await conn.query(`
    SELECT l.id, l.lead_number, l.name, l.branch_id, b.name as branch_name, b.code as branch_code, b.status as branch_status
    FROM leads l
    LEFT JOIN branches b ON b.id = l.branch_id
    ORDER BY l.id DESC
  `);
  console.log('=== LEADS BRANCH MAPPING ===');
  console.table(leadBranches);

  await conn.end();
}

checkBranches().catch(console.error);
