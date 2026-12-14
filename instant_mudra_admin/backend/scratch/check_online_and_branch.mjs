import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function checkOnlineAndBranch() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  // 1. Check SuperAdmin record in staff_login_activities
  const [saRows] = await connection.query(`
    SELECT id, user_id, staff_name, role, branch_id, branch_name, last_seen_at, status
    FROM staff_login_activities
    WHERE role IN ('SUPERADMIN', 'ADMIN') OR staff_name LIKE '%Admin%'
    ORDER BY id DESC
    LIMIT 10
  `);
  console.log('SuperAdmin rows in staff_login_activities:');
  console.log(saRows);

  // 2. Check admin_users table
  const [adminUsers] = await connection.query('SELECT * FROM admin_users');
  console.log('\nadmin_users table:');
  console.log(adminUsers);

  // 3. Check staff_login_activities currently online
  const [onlineNow] = await connection.query(`
    SELECT id, staff_name, role, status, last_seen_at, login_at
    FROM staff_login_activities
    WHERE status = 'ONLINE' OR last_seen_at >= NOW() - INTERVAL 15 MINUTE
  `);
  console.log(`\nstaff_login_activities with ONLINE or last_seen_at >= 15 min (${onlineNow.length} rows):`);
  console.log(onlineNow);

  // 4. Check telecaller_sessions today
  const [tcSessions] = await connection.query(`
    SELECT id, telecaller_id, telecaller_name, status, is_logged_in, last_active_at, login_at
    FROM telecaller_sessions
    WHERE DATE(login_at) = CURDATE() OR DATE(last_active_at) = CURDATE()
    ORDER BY last_active_at DESC
    LIMIT 15
  `);
  console.log(`\ntelecaller_sessions active today (${tcSessions.length} sessions):`);
  console.log(tcSessions);

  // 5. Check panel_logs recent activity (within last 30 minutes / 2 hours)
  const [recentPanelLogs] = await connection.query(`
    SELECT panel_user_id, user_name, panel_name, role, MAX(created_at) as last_action, COUNT(*) as actions
    FROM panel_logs
    WHERE created_at >= NOW() - INTERVAL 2 HOUR
    GROUP BY panel_user_id, user_name, panel_name, role
    ORDER BY last_action DESC
  `);
  console.log(`\nRecent staff activity in panel_logs (last 2 hours) (${recentPanelLogs.length} active staff):`);
  console.log(recentPanelLogs);

  // 6. Check panel_users last_login_at
  const [panelUsersRecent] = await connection.query(`
    SELECT id, name, role, branch_id, is_online, last_login_at, last_active_at, updated_at
    FROM panel_users
    WHERE last_login_at >= NOW() - INTERVAL 12 HOUR OR last_active_at >= NOW() - INTERVAL 12 HOUR
    ORDER BY COALESCE(last_active_at, last_login_at) DESC
    LIMIT 20
  `);
  console.log(`\npanel_users with recent login/active (${panelUsersRecent.length} staff):`);
  console.log(panelUsersRecent);

  await connection.end();
}

checkOnlineAndBranch().catch(console.error);
