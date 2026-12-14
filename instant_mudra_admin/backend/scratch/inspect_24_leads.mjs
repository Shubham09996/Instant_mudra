import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function inspect24Leads() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const [rows] = await connection.query(`
    SELECT l.id, l.lead_number, l.user_id, l.name, l.mobile, l.status, l.created_at
    FROM leads l
    LEFT JOIN users u ON l.user_id = u.id
    WHERE u.id IS NULL
    LIMIT 30
  `);

  console.log(`Found ${rows.length} leads without a matching user in 'users' table:`);
  console.table(rows);

  await connection.end();
}

inspect24Leads().catch(console.error);
