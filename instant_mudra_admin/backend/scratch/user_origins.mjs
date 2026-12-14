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

  const [ips] = await conn.query(`
    SELECT ip_address, COUNT(*) as c 
    FROM users 
    GROUP BY ip_address 
    ORDER BY c DESC 
    LIMIT 10
  `);
  console.log('--- USERS BY IP ---');
  console.table(ips);

  const [devices] = await conn.query(`
    SELECT device_model, COUNT(*) as c 
    FROM users 
    GROUP BY device_model 
    ORDER BY c DESC 
    LIMIT 10
  `);
  console.log('--- USERS BY DEVICE MODEL ---');
  console.table(devices);

  // Check how many users without leads have KYC / OTP / etc.
  const [usersSample] = await conn.query(`
    SELECT id, name, mobile_number, email, ip_address, device_model, created_at 
    FROM users 
    WHERE id NOT IN (SELECT user_id FROM leads WHERE user_id IS NOT NULL)
    ORDER BY id ASC
    LIMIT 25
  `);
  console.log('--- SAMPLE OF USERS WITHOUT LEADS ---');
  console.table(usersSample);

  await conn.end();
}

main().catch(console.error);
