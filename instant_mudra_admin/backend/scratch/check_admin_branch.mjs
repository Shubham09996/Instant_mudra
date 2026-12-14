import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function checkAdminBranch() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const [admins] = await connection.query('SELECT * FROM admin_users');
  console.log('admin_users:');
  console.table(admins);

  const [pus] = await connection.query(`
    SELECT id, name, email, role, branch_id 
    FROM panel_users 
    WHERE role IN ('SUPERADMIN', 'ADMIN') OR name LIKE '%Admin%' OR id = 1
  `);
  console.log('panel_users (admins):');
  console.table(pus);

  const [activities] = await connection.query(`
    SELECT id, user_id, staff_name, role, branch_id, branch_name 
    FROM staff_login_activities 
    WHERE role IN ('SUPERADMIN', 'ADMIN') OR staff_name LIKE '%Admin%'
  `);
  console.log('staff_login_activities (admins):');
  console.table(activities);

  await connection.end();
}

checkAdminBranch().catch(console.error);
