import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function checkRecentStaffActivity() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  // 1. Check panel_logs in last 4 hours
  const [panelLogs] = await connection.query(`
    SELECT panel_user_id, user_name, panel_name, action, created_at
    FROM panel_logs
    WHERE created_at >= NOW() - INTERVAL 4 HOUR
    ORDER BY created_at DESC
    LIMIT 20
  `);
  console.log(`panel_logs in last 4 hours: ${panelLogs.length} rows`);
  console.table(panelLogs.slice(0, 5));

  // 2. Check telecaller_panel_logs in last 4 hours
  const [tcLogs] = await connection.query(`
    SELECT id, telecaller_id, telecaller_name, action, created_at
    FROM telecaller_panel_logs
    WHERE created_at >= NOW() - INTERVAL 4 HOUR
    ORDER BY created_at DESC
    LIMIT 20
  `);
  console.log(`telecaller_panel_logs in last 4 hours: ${tcLogs.length} rows`);
  console.table(tcLogs.slice(0, 5));

  // 3. Check api_logs in last 4 hours
  const [apiLogs] = await connection.query(`
    SELECT id, endpoint, method, user_id, ip_address, created_at
    FROM api_logs
    WHERE created_at >= NOW() - INTERVAL 4 HOUR
    ORDER BY created_at DESC
    LIMIT 10
  `);
  console.log(`api_logs in last 4 hours: ${apiLogs.length} rows`);
  console.table(apiLogs);

  // 4. Check telecaller_sessions
  const [tcSessions] = await connection.query(`
    SELECT id, telecaller_id, is_active, created_at, updated_at
    FROM telecaller_sessions
    ORDER BY updated_at DESC
    LIMIT 10
  `);
  console.log(`telecaller_sessions recent:`);
  console.table(tcSessions);

  // 5. Check panel_users last_seen_at or status
  const [activeUsers] = await connection.query(`
    SELECT id, name, role, branch_id, last_seen_at, updated_at
    FROM panel_users
    WHERE last_seen_at >= NOW() - INTERVAL 4 HOUR OR updated_at >= NOW() - INTERVAL 4 HOUR
    ORDER BY COALESCE(last_seen_at, updated_at) DESC
    LIMIT 20
  `);
  console.log(`panel_users active in last 4 hours: ${activeUsers.length} users`);
  console.table(activeUsers);

  await connection.end();
}

checkRecentStaffActivity().catch(console.error);
