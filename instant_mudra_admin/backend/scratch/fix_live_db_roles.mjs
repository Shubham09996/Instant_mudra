import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function fixLiveRoles() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  await connection.query("UPDATE staff_login_activities SET role_display = 'Telecaller / RM' WHERE role = 'TELECALLER'");
  await connection.query("UPDATE staff_login_activities SET role_display = 'Credit Underwriting' WHERE role = 'CREDIT'");
  await connection.query("UPDATE staff_login_activities SET role_display = 'Sanction Authority' WHERE role = 'SANCTION'");
  await connection.query("UPDATE staff_login_activities SET role_display = 'Team Leader (TL)' WHERE role = 'TEAM_LEADER'");
  await connection.query("UPDATE staff_login_activities SET role_display = 'Branch Manager' WHERE role = 'BRANCH_MANAGER'");
  await connection.query("UPDATE staff_login_activities SET role_display = 'Super Administrator' WHERE role IN ('SUPERADMIN', 'ADMIN')");
  await connection.query("UPDATE staff_login_activities SET branch_id = NULL, branch_name = 'Head Office (All Branches)' WHERE role IN ('SUPERADMIN', 'ADMIN') OR user_id = 1");

  console.log('Database role_display and SuperAdmin branch successfully updated.');
  await connection.end();
}

fixLiveRoles().catch(console.error);
