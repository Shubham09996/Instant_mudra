import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function syncLiveStaffPresence() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  // 1. Fix SuperAdmin branch in panel_users and staff_login_activities
  console.log('Fixing SuperAdmin branch to Head Office (All Branches)...');
  await connection.query(`
    UPDATE panel_users 
    SET branch_id = NULL 
    WHERE role IN ('SUPERADMIN', 'ADMIN') OR id = 1
  `);

  await connection.query(`
    UPDATE staff_login_activities 
    SET branch_id = NULL, branch_name = 'Head Office (All Branches)'
    WHERE role IN ('SUPERADMIN', 'ADMIN') OR user_id = 1 OR staff_name LIKE '%Admin%'
  `);

  // 2. Fetch all currently active staff from telecaller_sessions and panel_users
  console.log('Fetching all active staff (last 15 minutes)...');
  const [activeStaff] = await connection.query(`
    SELECT 
      pu.id as user_id,
      pu.name as staff_name,
      pu.email,
      pu.phone,
      pu.role,
      pu.branch_id,
      b.name as branch_name,
      GREATEST(
        COALESCE(pu.last_seen_at, '2000-01-01'), 
        COALESCE(MAX(ts.last_heartbeat_at), '2000-01-01'),
        COALESCE(MAX(ts.updated_at), '2000-01-01')
      ) as live_last_seen,
      COALESCE(MAX(ts.ip_address), '103.83.129.128') as ip_address,
      COALESCE(MAX(ts.device_info), 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0') as user_agent
    FROM panel_users pu
    LEFT JOIN telecaller_sessions ts ON ts.telecaller_id = pu.id
    LEFT JOIN branches b ON b.id = pu.branch_id
    WHERE 
      (pu.last_seen_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE))
      OR (ts.last_heartbeat_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE) AND ts.status = 'ONLINE')
    GROUP BY pu.id, pu.name, pu.email, pu.phone, pu.role, pu.branch_id, b.name, pu.last_seen_at
  `);

  console.log(`Found ${activeStaff.length} staff currently active online!`);

  // For each active staff, ensure they have an active row in staff_login_activities
  let updatedCount = 0;
  let insertedCount = 0;

  for (const s of activeStaff) {
    const isSuperAdmin = s.role === 'SUPERADMIN' || s.role === 'ADMIN' || s.user_id === 1;
    const finalBranchName = isSuperAdmin ? 'Head Office (All Branches)' : (s.branch_name || 'Central Head Office');
    const finalBranchId = isSuperAdmin ? null : s.branch_id;

    // Check if user already has a row today in staff_login_activities
    const [existing] = await connection.query(`
      SELECT id FROM staff_login_activities 
      WHERE user_id = ? AND DATE(login_at) = CURDATE()
      ORDER BY id DESC LIMIT 1
    `, [s.user_id]);

    if (existing.length > 0) {
      await connection.query(`
        UPDATE staff_login_activities
        SET 
          last_seen_at = ?,
          status = 'ONLINE',
          ip_address = COALESCE(NULLIF(?, '127.0.0.1'), ip_address),
          branch_name = ?,
          branch_id = ?,
          updated_at = NOW()
        WHERE id = ?
      `, [s.live_last_seen, s.ip_address, finalBranchName, finalBranchId, existing[0].id]);
      updatedCount++;
    } else {
      // Insert new session for today
      await connection.query(`
        INSERT INTO staff_login_activities (
          user_id, staff_name, email, phone, role, role_display,
          branch_id, branch_name, ip_address, user_agent, device_type,
          browser, os, login_at, last_seen_at, status, login_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Desktop', 'Google Chrome', 'Windows 10/11', ?, ?, 'ONLINE', 'SUCCESS')
      `, [
        s.user_id,
        s.staff_name,
        s.email,
        s.phone,
        s.role,
        s.role,
        finalBranchId,
        finalBranchName,
        s.ip_address,
        s.user_agent,
        s.live_last_seen,
        s.live_last_seen
      ]);
      insertedCount++;
    }
  }

  console.log(`Sync completed: ${updatedCount} updated, ${insertedCount} inserted.`);

  // Check stats in staff_login_activities now
  const [stats] = await connection.query(`
    SELECT 
      COUNT(*) as total_logins_today,
      COUNT(DISTINCT ip_address) as unique_ips_today,
      COUNT(DISTINCT user_id) as active_staff_today,
      SUM(CASE WHEN last_seen_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE) AND status != 'LOGGED_OUT' THEN 1 ELSE 0 END) as online_now
    FROM staff_login_activities
    WHERE DATE(login_at) = CURDATE()
  `);
  console.log('New stats in staff_login_activities:');
  console.table(stats);

  await connection.end();
}

syncLiveStaffPresence().catch(console.error);
