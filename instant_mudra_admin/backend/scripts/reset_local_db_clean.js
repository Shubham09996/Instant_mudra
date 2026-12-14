import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';

async function resetCleanDb() {
  console.log('Connecting to local MySQL (127.0.0.1:3306)...');
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'srv1871.hstgr.io',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'u368199755_instantdemo',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'u368199755_instantdemo'
  });

  console.log('Connected! Disabling foreign key checks...');
  await conn.query('SET FOREIGN_KEY_CHECKS = 0;');

  // Get all tables in database
  const [tables] = await conn.query('SHOW FULL TABLES WHERE Table_type = "BASE TABLE";');
  const tableNames = tables.map(t => Object.values(t)[0]);
  console.log(`Found ${tableNames.length} base tables in ${process.env.DB_NAME || 'u368199755_instantdemo'}.`);

  // Tables to keep configuration intact (e.g., api_rate_card)
  const preserveTables = ['api_rate_card'];

  for (const table of tableNames) {
    if (preserveTables.includes(table)) {
      console.log(`Preserving config table: ${table}`);
      continue;
    }
    try {
      await conn.query(`TRUNCATE TABLE \`${table}\`;`);
      console.log(`Truncated table: ${table}`);
    } catch (err) {
      try {
        await conn.query(`DELETE FROM \`${table}\`;`);
        console.log(`Deleted rows from table: ${table}`);
      } catch (e2) {
        console.warn(`Could not clear table ${table}: ${e2.message}`);
      }
    }
  }

  console.log('\n--- Creating Admin & Telecaller Accounts ---');
  const adminHash = bcrypt.hashSync('Admin@123', 10);

  // 1. admin_users table (for admin portal login)
  try {
    await conn.query(`
      INSERT INTO admin_users (id, name, email, phone, username, password, role, status, created_at, updated_at)
      VALUES (1, 'Super Admin', 'admin@friendlysalary.com', '9876543210', 'admin', ?, 'superadmin', 'Active', NOW(), NOW())
      ON DUPLICATE KEY UPDATE 
        name = VALUES(name),
        email = VALUES(email),
        username = VALUES(username),
        password = VALUES(password),
        role = VALUES(role),
        status = VALUES(status);
    `, [adminHash]);
    console.log('Created Admin in admin_users: username=admin, email=admin@friendlysalary.com, password=Admin@123');
  } catch (err) {
    console.error('Error inserting into admin_users:', err.message);
  }

  // 2. panel_users table (for Admin & Telecaller panel authentication)
  try {
    // Admin in panel_users
    await conn.query(`
      INSERT INTO panel_users (id, name, email, phone, password_hash, role, status, created_at, updated_at)
      VALUES (1, 'Super Admin', 'admin@friendlysalary.com', '9876543210', ?, 'ADMIN', 'ACTIVE', NOW(), NOW())
      ON DUPLICATE KEY UPDATE 
        name = VALUES(name),
        password_hash = VALUES(password_hash),
        role = 'ADMIN',
        status = 'ACTIVE';
    `, [adminHash]);

    // Primary Telecaller
    await conn.query(`
      INSERT INTO panel_users (id, name, email, phone, password_hash, role, status, referral_code, created_at, updated_at)
      VALUES (2, 'Telecaller Support', 'telecaller@friendlysalary.com', '9876543211', ?, 'TELECALLER', 'ACTIVE', 'TC-MAIN', NOW(), NOW())
      ON DUPLICATE KEY UPDATE 
        name = VALUES(name),
        password_hash = VALUES(password_hash),
        role = 'TELECALLER',
        status = 'ACTIVE';
    `, [adminHash]);

    // Personal Telecaller for Shubham
    await conn.query(`
      INSERT INTO panel_users (id, name, email, phone, password_hash, role, status, referral_code, created_at, updated_at)
      VALUES (3, 'Shubham Gupta', 'shubham@friendlysalary.com', '9650843194', ?, 'TELECALLER', 'ACTIVE', 'TC-SHUBH', NOW(), NOW())
      ON DUPLICATE KEY UPDATE 
        name = VALUES(name),
        password_hash = VALUES(password_hash),
        role = 'TELECALLER',
        status = 'ACTIVE';
    `, [adminHash]);

    console.log('Created in panel_users:');
    console.log('1. Admin: admin@friendlysalary.com (Password: Admin@123)');
    console.log('2. Telecaller: telecaller@friendlysalary.com (Password: Admin@123)');
    console.log('3. Shubham (Telecaller): shubham@friendlysalary.com (Password: Admin@123)');
  } catch (err) {
    console.error('Error inserting into panel_users:', err.message);
  }

  await conn.query('SET FOREIGN_KEY_CHECKS = 1;');
  console.log('\nForeign key checks re-enabled.');

  // Verification
  console.log('\n--- VERIFYING CLEAN STATE ---');
  const [leadsCount] = await conn.query('SELECT COUNT(*) as c FROM leads;');
  const [usersCount] = await conn.query('SELECT COUNT(*) as c FROM users;');
  const [loansCount] = await conn.query('SELECT COUNT(*) as c FROM loans;');
  const [panelUsers] = await conn.query('SELECT id, name, email, phone, role, status FROM panel_users;');
  const [adminUsers] = await conn.query('SELECT id, name, email, username, role, status FROM admin_users;');

  console.log(`Leads count: ${leadsCount[0].c} (Must be 0)`);
  console.log(`Users count: ${usersCount[0].c} (Must be 0)`);
  console.log(`Loans count: ${loansCount[0].c} (Must be 0)`);
  console.log('Panel users:', panelUsers);
  console.log('Admin users:', adminUsers);

  await conn.end();
  console.log('\nDB Reset and Clean completed successfully!');
}

resetCleanDb().catch(console.error);

