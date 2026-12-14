import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function q() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });
  const [rows] = await connection.query("SELECT id, name, mobile_number, email FROM users WHERE mobile_number = '8882746176' OR phone = '8882746176'");
  console.log(rows);
  await connection.end();
}
q();
