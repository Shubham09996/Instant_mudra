const { pool } = require('../config/db');
const bcrypt = require('bcryptjs');

async function setupCollectionTables() {
  console.log('🚀 Starting setup of `collection_manager` & `collection_team` tables in friendly_salary_db...');

  try {
    const connection = await pool.getConnection();

    // 1. Create `collection_manager` table
    console.log('1. Creating `collection_manager` table...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS collection_manager (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        phone VARCHAR(50) NULL,
        role VARCHAR(100) NOT NULL DEFAULT 'Collection Manager',
        status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
        avatar_initials VARCHAR(10) NULL,
        last_login TIMESTAMP NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('✅ Table `collection_manager` ready.');

    // 2. Create `collection_team` table
    console.log('2. Creating `collection_team` table...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS collection_team (
        id INT AUTO_INCREMENT PRIMARY KEY,
        team_member_id VARCHAR(100) UNIQUE NULL,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        phone VARCHAR(50) NULL,
        role VARCHAR(100) NOT NULL DEFAULT 'Collection Executive',
        assigned_bucket VARCHAR(100) NOT NULL DEFAULT 'All Buckets',
        daily_calling_target INT NOT NULL DEFAULT 50,
        monthly_target_amount DECIMAL(15, 2) NOT NULL DEFAULT 500000.00,
        status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
        avatar_initials VARCHAR(10) NULL,
        last_login TIMESTAMP NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('✅ Table `collection_team` ready.');

    // 3. Seed `collection_manager` accounts
    const managerAccounts = [
      {
        name: 'Collection Manager',
        email: 'manager@friendlysalary.com',
        plainPassword: 'Manager@123',
        phone: '+91 98765 43210',
        role: 'Collection Manager',
        initials: 'CM',
      },
      {
        name: 'Collection Officer (Admin)',
        email: 'collection@friendlysalary.com',
        plainPassword: 'Collection@123',
        phone: '+91 98765 43210',
        role: 'Collection Manager',
        initials: 'CO',
      },
    ];

    for (const m of managerAccounts) {
      const hashedPassword = await bcrypt.hash(m.plainPassword, 10);
      const [existing] = await connection.query('SELECT id FROM collection_manager WHERE email = ?', [m.email]);
      if (existing.length === 0) {
        await connection.query(
          `INSERT INTO collection_manager (name, email, password, phone, role, status, avatar_initials)
           VALUES (?, ?, ?, ?, ?, 'active', ?)`,
          [m.name, m.email, hashedPassword, m.phone, m.role, m.initials]
        );
        console.log(`👤 Seeded manager account: ${m.name} (${m.email})`);
      } else {
        await connection.query(
          `UPDATE collection_manager SET name = ?, password = ?, phone = ?, role = ?, status = 'active', avatar_initials = ? WHERE email = ?`,
          [m.name, hashedPassword, m.phone, m.role, m.initials, m.email]
        );
        console.log(`👤 Updated manager account: ${m.name} (${m.email})`);
      }
    }

    // 4. Seed `collection_team` accounts
    const teamAccounts = [
      {
        team_member_id: 'OFF-102',
        name: 'Collection Officer',
        email: 'team@friendlysalary.com',
        plainPassword: 'Team@123',
        phone: '+91 99712 22197',
        role: 'Collection Executive',
        assigned_bucket: 'SMA-0, SMA-1 & Delinquent Queues',
        daily_calling_target: 60,
        monthly_target_amount: 750000.00,
        initials: 'PP',
      },
      {
        team_member_id: 'OFF-103',
        name: 'Collection Officer',
        email: 'officer@friendlysalary.com',
        plainPassword: 'Officer@123',
        phone: '+91 99712 22197',
        role: 'Collection Executive',
        assigned_bucket: 'All Delinquent Queues',
        daily_calling_target: 50,
        monthly_target_amount: 500000.00,
        initials: 'PP',
      },
    ];

    for (const t of teamAccounts) {
      const hashedPassword = await bcrypt.hash(t.plainPassword, 10);
      const [existing] = await connection.query('SELECT id FROM collection_team WHERE email = ?', [t.email]);
      if (existing.length === 0) {
        await connection.query(
          `INSERT INTO collection_team (team_member_id, name, email, password, phone, role, assigned_bucket, daily_calling_target, monthly_target_amount, status, avatar_initials)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
          [t.team_member_id, t.name, t.email, hashedPassword, t.phone, t.role, t.assigned_bucket, t.daily_calling_target, t.monthly_target_amount, t.initials]
        );
        console.log(`👤 Seeded team member: ${t.name} (${t.email})`);
      } else {
        await connection.query(
          `UPDATE collection_team SET name = ?, password = ?, phone = ?, role = ?, assigned_bucket = ?, daily_calling_target = ?, monthly_target_amount = ?, status = 'active', avatar_initials = ? WHERE email = ?`,
          [t.name, hashedPassword, t.phone, t.role, t.assigned_bucket, t.daily_calling_target, t.monthly_target_amount, t.initials, t.email]
        );
        console.log(`👤 Updated team member: ${t.name} (${t.email})`);
      }
    }

    // 5. Verification Print
    const [mgrRows] = await connection.query('SELECT id, name, email, role, status FROM collection_manager');
    console.log('\n📋 `collection_manager` records in DB:', mgrRows);

    const [teamRows] = await connection.query('SELECT id, team_member_id, name, email, role, assigned_bucket, status FROM collection_team');
    console.log('\n📋 `collection_team` records in DB:', teamRows);

    connection.release();
    console.log('\n🎉 Setup completed successfully with 0 impact on other tables!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Setup error:', error.message);
    process.exit(1);
  }
}

setupCollectionTables();
