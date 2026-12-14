import pool from '../src/config/db.js';

async function run() {
  console.log('[DB Migration] Checking/Creating user_contacts table...');

  const createTableQuery = `
    CREATE TABLE IF NOT EXISTS user_contacts (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      user_mobile VARCHAR(20) DEFAULT NULL,
      contact_name VARCHAR(255) NOT NULL,
      contact_phone VARCHAR(50) NOT NULL,
      contact_email VARCHAR(255) DEFAULT NULL,
      source VARCHAR(50) DEFAULT 'mobile_app',
      device_info VARCHAR(255) DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_user_id (user_id),
      INDEX idx_user_mobile (user_mobile),
      INDEX idx_contact_phone (contact_phone),
      UNIQUE KEY uq_user_contact (user_id, contact_phone)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `;

  await pool.query(createTableQuery);
  console.log('[DB Migration] user_contacts table created or verified successfully!');

  const [desc] = await pool.query('DESCRIBE user_contacts');
  console.log('[DB Migration] user_contacts schema:');
  console.table(desc);

  process.exit(0);
}

run().catch((err) => {
  console.error('[DB Migration Error]:', err);
  process.exit(1);
});
