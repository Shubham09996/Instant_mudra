const db = require('../dist/config/db').default;

async function createBureauContactTables() {
  try {
    console.log('[DB Migration] Starting creation of bureau_contacts and bureau_addresses tables...');

    // 1. bureau_contacts table
    await db.query(`
      CREATE TABLE IF NOT EXISTS bureau_contacts (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NULL,
        lead_id BIGINT UNSIGNED NULL,
        bureau ENUM('CIBIL', 'CRIF', 'EXPERIAN') NOT NULL,
        phone_number VARCHAR(30) NOT NULL,
        raw_phone VARCHAR(50) NULL,
        phone_type VARCHAR(50) NULL DEFAULT 'MOBILE',
        source_institution VARCHAR(255) NULL,
        reported_date VARCHAR(50) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_bc_user_id (user_id),
        KEY idx_bc_lead_id (lead_id),
        KEY idx_bc_phone (phone_number),
        KEY idx_bc_bureau (bureau),
        KEY idx_bc_user_phone (user_id, phone_number),
        KEY idx_bc_lead_phone (lead_id, phone_number)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ bureau_contacts table created / verified.');

    // 2. bureau_addresses table
    await db.query(`
      CREATE TABLE IF NOT EXISTS bureau_addresses (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id BIGINT UNSIGNED NULL,
        lead_id BIGINT UNSIGNED NULL,
        bureau ENUM('CIBIL', 'CRIF', 'EXPERIAN') NOT NULL,
        address_line TEXT NOT NULL,
        normalized_address TEXT NULL,
        address_hash VARCHAR(64) NULL,
        category VARCHAR(100) NULL DEFAULT 'RESIDENCE',
        city VARCHAR(100) NULL,
        state VARCHAR(100) NULL,
        pincode VARCHAR(20) NULL,
        source_institution VARCHAR(255) NULL,
        reported_date VARCHAR(50) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_ba_user_id (user_id),
        KEY idx_ba_lead_id (lead_id),
        KEY idx_ba_pincode (pincode),
        KEY idx_ba_hash (address_hash),
        KEY idx_ba_bureau (bureau),
        KEY idx_ba_user_hash (user_id, address_hash),
        KEY idx_ba_lead_hash (lead_id, address_hash)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ bureau_addresses table created / verified.');

    const [bcCols] = await db.query('DESCRIBE bureau_contacts');
    console.log('bureau_contacts columns:', bcCols.map(c => c.Field));

    const [baCols] = await db.query('DESCRIBE bureau_addresses');
    console.log('bureau_addresses columns:', baCols.map(c => c.Field));

    console.log('🎉 All Bureau Contact & Address tables successfully initialized!');
  } catch (err) {
    console.error('❌ Error creating bureau tables:', err);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

createBureauContactTables();
