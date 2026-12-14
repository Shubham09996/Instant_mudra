import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config({ path: './backend/.env' });

async function checkPhoneMatches() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  const phones = [
    '9810145291', '9871234908', '9830561284', '9815092147', 
    '9876543109', '9820194825', '9878129043', '9811234567'
  ];

  const [matches] = await conn.query('SELECT id, name, mobile_number FROM users WHERE mobile_number IN (?)', [phones]);
  console.log('Matches in users by phone:', matches);

  await conn.end();
}

checkPhoneMatches().catch(console.error);
