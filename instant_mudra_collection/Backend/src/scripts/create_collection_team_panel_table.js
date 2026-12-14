const { pool } = require('../config/db');
const bcrypt = require('bcryptjs');

async function createCollectionTeamPanelTable() {
  console.log('🚀 Creating `collection_team_panel` table in MySQL database...');

  const createTableSql = `
    CREATE TABLE IF NOT EXISTS collection_team_panel (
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
  `;

  try {
    await pool.query(createTableSql);
    console.log('✅ Table `collection_team_panel` created successfully in database.');

    // Seed default team members if not already existing
    const defaultMembers = [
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
        avatar_initials: 'PP',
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
        avatar_initials: 'PP',
      },
      {
        team_member_id: 'OFF-101',
        name: 'Collection Officer',
        email: 'collection@friendlysalary.com',
        plainPassword: 'Collection@123',
        phone: '+91 98765 43210',
        role: 'Collection Executive',
        assigned_bucket: 'All Buckets',
        daily_calling_target: 50,
        monthly_target_amount: 500000.00,
        avatar_initials: 'CO',
      },
    ];

    for (const m of defaultMembers) {
      const [existing] = await pool.query('SELECT id FROM collection_team_panel WHERE email = ?', [m.email]);
      if (existing.length === 0) {
        const hashedPassword = await bcrypt.hash(m.plainPassword, 10);
        await pool.query(
          `INSERT INTO collection_team_panel 
           (team_member_id, name, email, password, phone, role, assigned_bucket, daily_calling_target, monthly_target_amount, status, avatar_initials) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
          [
            m.team_member_id,
            m.name,
            m.email,
            hashedPassword,
            m.phone,
            m.role,
            m.assigned_bucket,
            m.daily_calling_target,
            m.monthly_target_amount,
            m.avatar_initials,
          ]
        );
        console.log(`👤 Seeded team member in collection_team_panel: ${m.name} (${m.email})`);
      }
    }

    const [cols] = await pool.query('DESCRIBE collection_team_panel');
    console.log('\n📊 Structure of `collection_team_panel`:');
    cols.forEach((c) => console.log(` - ${c.Field} (${c.Type})`));

    const [rows] = await pool.query('SELECT id, team_member_id, name, email, role, assigned_bucket, status FROM collection_team_panel');
    console.log('\n👥 Total Rows in `collection_team_panel`:', rows.length, rows);

    process.exit(0);
  } catch (err) {
    console.error('❌ Error creating collection_team_panel table:', err);
    process.exit(1);
  }
}

createCollectionTeamPanelTable();
