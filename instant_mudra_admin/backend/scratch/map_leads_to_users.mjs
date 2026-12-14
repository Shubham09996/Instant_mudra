import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function mapLeadsToUsers() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const [leads] = await connection.query(`
    SELECT l.id as lead_id, l.lead_number, l.user_id as lead_user_id, l.name as lead_name, l.mobile
    FROM leads l
    LEFT JOIN users u ON l.user_id = u.id
    WHERE u.id IS NULL
  `);

  console.log(`Checking ${leads.length} leads against users table by mobile:`);
  for (const l of leads) {
    if (!l.mobile) {
      console.log(`Lead #${l.lead_id} (${l.lead_number}): No mobile number`);
      continue;
    }
    const [u] = await connection.query(
      'SELECT id, name, mobile_number FROM users WHERE mobile_number = ? OR phone = ?',
      [l.mobile, l.mobile]
    );
    if (u.length > 0) {
      console.log(`Lead #${l.lead_id} (Lead user_id: ${l.lead_user_id}) -> Found User in DB: ID #${u[0].id} (${u[0].name})`);
    } else {
      console.log(`Lead #${l.lead_id} (Mobile: ${l.mobile}) -> NO USER IN USERS TABLE!`);
    }
  }

  await connection.end();
}

mapLeadsToUsers().catch(console.error);
