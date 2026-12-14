import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function checkLeadsVsCustomers() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const [leadCount] = await connection.query('SELECT COUNT(*) as c FROM leads');
  const [userCount] = await connection.query('SELECT COUNT(*) as c FROM users');

  console.log(`Live DB rows: leads = ${leadCount[0].c}, users = ${userCount[0].c}`);

  const [leadCols] = await connection.query('DESCRIBE leads');
  console.log('Leads columns:', leadCols.map(x => x.Field).join(', '));

  // Check how many unique user_ids exist in leads
  const [uniqueUsersInLeads] = await connection.query(`
    SELECT COUNT(DISTINCT user_id) as unique_users
    FROM leads
  `);
  console.log('Unique users in leads:', uniqueUsersInLeads[0]);

  // Check how many users have more than 1 lead
  const [repeatUsers] = await connection.query(`
    SELECT user_id, COUNT(*) as lead_count
    FROM leads
    WHERE user_id IS NOT NULL AND user_id != ''
    GROUP BY user_id
    HAVING COUNT(*) > 1
    ORDER BY lead_count DESC
    LIMIT 10
  `);
  console.log(`Users with multiple leads: found ${repeatUsers.length} repeat users.`);
  for (const r of repeatUsers) {
    const [u] = await connection.query('SELECT name, mobile_number FROM users WHERE id = ?', [r.user_id]);
    console.log(`  User ID ${r.user_id} (${u[0] ? u[0].name : 'N/A'}): ${r.lead_count} leads`);
  }

  // Check if there are leads without a user_id or where user_id not in users table
  const [leadsWithoutUser] = await connection.query(`
    SELECT COUNT(*) as c
    FROM leads l
    LEFT JOIN users u ON l.user_id = u.id
    WHERE u.id IS NULL
  `);
  console.log('Leads without valid user in users table:', leadsWithoutUser[0].c);

  await connection.end();
}

checkLeadsVsCustomers().catch(console.error);
