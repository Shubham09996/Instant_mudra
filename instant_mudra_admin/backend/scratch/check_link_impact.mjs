import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function checkLinkImpact() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const [leads] = await connection.query(`
    SELECT l.id as lead_id, l.user_id as old_user_id, l.name, l.mobile
    FROM leads l
    LEFT JOIN users u ON l.user_id = u.id
    WHERE u.id IS NULL AND l.mobile IS NOT NULL
  `);

  console.log(`Found ${leads.length} leads whose user_id can be re-linked to matching user in users table.`);
  for (const l of leads) {
    const [u] = await connection.query('SELECT id, name FROM users WHERE mobile_number = ?', [l.mobile]);
    if (u.length > 0) {
      console.log(`Lead #${l.lead_id} (${l.name}) -> re-link from user_id ${l.old_user_id} to ${u[0].id} (${u[0].name})`);
    }
  }

  await connection.end();
}

checkLinkImpact().catch(console.error);
