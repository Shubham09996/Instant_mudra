const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

async function setup() {
  console.log('Connecting to local MySQL...');
  const dbName = process.env.DB_NAME || 'u368199755_instantdemo';
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'srv1871.hstgr.io',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'u368199755_instantdemo',
    password: process.env.DB_PASSWORD ?? '',
    database: dbName,
    multipleStatements: true
  });

  console.log(`Using database ${dbName}...`);

  console.log('Reading and executing schema.sql...');
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  // Execute schema
  await conn.query(sql);
  console.log('Schema executed successfully!');

  // Check tables
  const [tables] = await conn.query('SHOW TABLES;');
  console.log('Tables created in instant_mudra_db:', tables.map(t => Object.values(t)[0]));

  // Create or update Shubham telecaller user
  const tcPassword = 'Shubham@123';
  const tcHash = bcrypt.hashSync(tcPassword, 10);
  const tcEmail = 'shubham@friendlysalary.com';

  console.log('Adding/Updating telecaller user:', tcEmail);
  await conn.query(`
    INSERT INTO panel_users (name, email, phone, password_hash, role, status)
    VALUES ('Shubham Gupta', ?, '9650843194', ?, 'TELECALLER', 'ACTIVE')
    ON DUPLICATE KEY UPDATE 
      name = 'Shubham Gupta',
      password_hash = VALUES(password_hash),
      role = 'TELECALLER',
      status = 'ACTIVE';
  `, [tcEmail, tcHash]);

  // Update admin@friendlysalary.com with valid hash for Admin@123
  const adminHash = bcrypt.hashSync('Admin@123', 10);
  await conn.query(`
    UPDATE panel_users SET password_hash = ? WHERE email = 'admin@friendlysalary.com';
  `, [adminHash]);

  // Verify users in panel_users
  const [users] = await conn.query('SELECT id, name, email, role, status, created_at FROM panel_users;');
  console.log('Panel users:', users);

  await conn.end();
  console.log('Database setup complete!');
}

setup().catch(err => {
  console.error('Database setup failed:', err);
  process.exit(1);
});

