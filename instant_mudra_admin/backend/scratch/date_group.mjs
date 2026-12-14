import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config({ path: './backend/.env' });

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  const [dateGroup] = await conn.query(`
    SELECT DATE(created_at) as dt, 
           COUNT(*) as total_users,
           SUM(CASE WHEN name = 'Applicant' THEN 1 ELSE 0 END) as applicants,
           SUM(CASE WHEN pan_number IS NOT NULL THEN 1 ELSE 0 END) as with_pan
    FROM users 
    GROUP BY DATE(created_at) 
    ORDER BY dt ASC
  `);
  console.log('--- USERS BY DATE ---');
  console.table(dateGroup);

  const [leadDateGroup] = await conn.query(`
    SELECT DATE(created_at) as dt,
           COUNT(*) as total_leads,
           SUM(CASE WHEN name = 'Applicant' THEN 1 ELSE 0 END) as applicant_leads
    FROM leads
    GROUP BY DATE(created_at)
    ORDER BY dt ASC
  `);
  console.log('--- LEADS BY DATE ---');
  console.table(leadDateGroup);

  await conn.end();
}

main().catch(console.error);
