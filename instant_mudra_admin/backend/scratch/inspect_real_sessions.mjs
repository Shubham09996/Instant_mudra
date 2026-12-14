import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function inspectRealSessions() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  // Check columns of telecaller_sessions
  const [cols] = await connection.query('DESCRIBE telecaller_sessions');
  console.log('telecaller_sessions cols:', cols.map(c => c.Field).join(', '));

  // Check today's telecaller_sessions
  const [todayTc] = await connection.query(`
    SELECT * FROM telecaller_sessions 
    ORDER BY id DESC 
    LIMIT 10
  `);
  console.log('Recent telecaller_sessions:');
  console.table(todayTc);

  // Check panel_users with status = 'ACTIVE'
  const [activeUsers] = await connection.query(`
    SELECT id, name, role, status, branch_id, last_seen_at
    FROM panel_users
    WHERE status = 'ACTIVE' OR status = '1'
    ORDER BY last_seen_at DESC
    LIMIT 20
  `);
  console.log('Active panel_users with recent last_seen_at:');
  console.table(activeUsers);

  // Check total staff in staff_login_activities
  const [statusCounts] = await connection.query(`
    SELECT status, COUNT(*) as c 
    FROM staff_login_activities 
    WHERE DATE(login_at) = CURDATE() 
    GROUP BY status
  `);
  console.log('Today staff_login_activities status counts:');
  console.table(statusCounts);

  await connection.end();
}

inspectRealSessions().catch(console.error);
