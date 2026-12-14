import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config({ path: './backend/.env' });

async function verifyScreenshotCustomers() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  const [rows] = await conn.query(`
    SELECT 
      l.id, l.name, u.city as user_city, 
      b.name as branch_name, b.code as branch_code
    FROM leads l
    LEFT JOIN users u ON u.id = l.user_id
    LEFT JOIN branches b ON b.id = l.branch_id
    WHERE l.id IN (412, 411, 410, 407, 114)
    ORDER BY l.id DESC
  `);

  console.table(rows);
  await conn.end();
}

verifyScreenshotCustomers().catch(console.error);
