import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config({ path: './backend/.env' });

async function checkLeadCities() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  const [leads] = await conn.query(`
    SELECT 
      l.id, l.lead_number, l.name, u.city as user_city, u.state as user_state,
      l.branch_id, b.name as branch_name, b.city as branch_city
    FROM leads l
    LEFT JOIN users u ON u.id = l.user_id
    LEFT JOIN branches b ON b.id = l.branch_id
    ORDER BY l.id DESC
  `);

  console.table(leads);

  await conn.end();
}

checkLeadCities().catch(console.error);
