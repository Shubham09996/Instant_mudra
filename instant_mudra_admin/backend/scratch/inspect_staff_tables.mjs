import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function inspectAllStaffTables() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  // 1. Describe telecaller_sessions
  console.log('--- telecaller_sessions columns ---');
  const [tcCols] = await connection.query('DESCRIBE telecaller_sessions');
  console.log(tcCols.map(c => c.Field).join(', '));

  // Sample telecaller_sessions
  const [tcSamples] = await connection.query('SELECT * FROM telecaller_sessions ORDER BY id DESC LIMIT 5');
  console.log('Latest telecaller_sessions:');
  console.table(tcSamples.map(s => ({
    id: s.id,
    telecaller_id: s.telecaller_id,
    status: s.status,
    login_time: s.login_time,
    last_active: s.last_active,
    created_at: s.created_at,
    updated_at: s.updated_at
  })));

  // 2. Describe panel_users columns
  console.log('\n--- panel_users columns ---');
  const [puCols] = await connection.query('DESCRIBE panel_users');
  console.log(puCols.map(c => c.Field).join(', '));

  // Check panel_users status / online columns
  const [activeStaff] = await connection.query(`
    SELECT id, name, role, status, branch_id, last_seen_at, updated_at
    FROM panel_users
    WHERE status = 'ACTIVE' OR status = '1'
    ORDER BY id ASC
    LIMIT 10
  `);
  console.log('\nSample active panel_users:');
  console.table(activeStaff);

  // 3. Check panel_logs for actions today
  const [logsToday] = await connection.query(`
    SELECT panel_user_id, user_name, panel_name, role, MAX(created_at) as last_action, COUNT(*) as action_count
    FROM panel_logs
    WHERE DATE(created_at) = CURDATE()
    GROUP BY panel_user_id, user_name, panel_name, role
    ORDER BY last_action DESC
    LIMIT 20
  `);
  console.log('\nStaff who performed actions in panel_logs TODAY:');
  console.table(logsToday);

  // 4. Check telecaller_panel_logs today
  const [tcLogsToday] = await connection.query(`
    SELECT telecaller_id, telecaller_name, MAX(created_at) as last_action, COUNT(*) as action_count
    FROM telecaller_panel_logs
    WHERE DATE(created_at) = CURDATE()
    GROUP BY telecaller_id, telecaller_name
    ORDER BY last_action DESC
    LIMIT 20
  `);
  console.log('\nTelecallers who performed actions in telecaller_panel_logs TODAY:');
  console.table(tcLogsToday);

  await connection.end();
}

inspectAllStaffTables().catch(console.error);
