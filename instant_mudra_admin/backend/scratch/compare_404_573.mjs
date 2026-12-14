import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function compare404and573() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const [u573] = await connection.query('SELECT * FROM users WHERE id = 573');
  console.log('User 573 in DB:', u573[0] ? {
    id: u573[0].id,
    name: u573[0].name,
    mobile: u573[0].mobile_number,
    created_at: u573[0].created_at,
    status: u573[0].status
  } : 'Not found');

  const [l404] = await connection.query('SELECT * FROM leads WHERE id = 404');
  console.log('Lead 404 in DB:', l404[0] ? {
    id: l404[0].id,
    user_id: l404[0].user_id,
    name: l404[0].name,
    mobile: l404[0].mobile,
    created_at: l404[0].created_at
  } : 'Not found');

  await connection.end();
}

compare404and573().catch(console.error);
