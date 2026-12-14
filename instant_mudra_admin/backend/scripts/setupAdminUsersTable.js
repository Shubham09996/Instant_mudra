import pool from '../src/config/db.js';

async function main() {
  console.log('--- Setting up admin_users table and separating account_panel_users ---');

  // 1. Create admin_users table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      email VARCHAR(150) NOT NULL UNIQUE,
      phone VARCHAR(20) DEFAULT NULL,
      username VARCHAR(100) NOT NULL UNIQUE,
      password VARCHAR(255) NOT NULL,
      role VARCHAR(50) NOT NULL DEFAULT 'superadmin',
      status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
      last_login DATETIME DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
  console.log('✓ admin_users table created successfully.');

  // 2. Fetch Super Admin from account_panel_users if exists
  const [admins] = await pool.query("SELECT * FROM account_panel_users WHERE username = 'superadmin' OR email = 'superadmin@friendlysalary.com'");
  if (admins.length > 0) {
    const sa = admins[0];
    await pool.query(`
      INSERT INTO admin_users (name, email, phone, username, password, role, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'superadmin', 'Active', NOW(), NOW())
      ON DUPLICATE KEY UPDATE
        password = VALUES(password),
        name = VALUES(name),
        updated_at = NOW()
    `, [sa.name || 'Super Admin', sa.email, sa.phone, sa.username, sa.password]);
    console.log('✓ Super Admin migrated to admin_users table.');

    // Remove Super Admin from account_panel_users
    await pool.query("DELETE FROM account_panel_users WHERE id = ?", [sa.id]);
    console.log('✓ Removed Super Admin from account_panel_users.');
  } else {
    // If not found in account_panel_users, check if already in admin_users or insert default
    const [existing] = await pool.query("SELECT * FROM admin_users WHERE username = 'superadmin'");
    if (existing.length === 0) {
      await pool.query(`
        INSERT INTO admin_users (name, email, phone, username, password, role, status, created_at, updated_at)
        VALUES ('Super Admin', 'superadmin@friendlysalary.com', '9810012345', 'superadmin', '$2b$10$rXRoHqYQm/K9gCGSnwuN/.P5AA7n/iSO8Bz2E7ykxQU6iaTv9RNwG', 'superadmin', 'Active', NOW(), NOW())
      `);
      console.log('✓ Created Super Admin in admin_users.');
    }
  }

  // 3. Update Piyush Pandey role in account_panel_users to Accounting Officer
  await pool.query("UPDATE account_panel_users SET role = 'Accounting Officer' WHERE role = 'admin'");
  console.log('✓ Updated Piyush Pandey role to Accounting Officer in account_panel_users.');

  // 4. Verify contents
  const [adminList] = await pool.query('SELECT id, name, email, username, role, status FROM admin_users');
  console.log('\n--- ADMIN USERS TABLE ---');
  console.table(adminList);

  const [accList] = await pool.query('SELECT id, name, email, username, role FROM account_panel_users');
  console.log('\n--- ACCOUNT PANEL USERS TABLE (Pure Accountants) ---');
  console.table(accList);

  console.log('\n✓ Separation completed 100%!');
  process.exit(0);
}

main().catch(err => {
  console.error('Error running setupAdminUsersTable:', err);
  process.exit(1);
});
