const db = require('../dist/config/db').default;

async function createTable() {
  try {
    console.log('Creating lead_references table if not exists...');
    await db.query(`
      CREATE TABLE IF NOT EXISTS lead_references (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        lead_id BIGINT UNSIGNED NULL,
        user_id BIGINT UNSIGNED NULL,
        slot_index INT DEFAULT 1,
        name VARCHAR(150),
        relationship VARCHAR(50),
        mobile VARCHAR(30),
        email VARCHAR(191),
        dob VARCHAR(50),
        age VARCHAR(20),
        gender VARCHAR(20),
        pan VARCHAR(20),
        address TEXT,
        selected_address TEXT,
        loan_id VARCHAR(100),
        score VARCHAR(50),
        api_response LONGTEXT,
        status VARCHAR(50) DEFAULT 'PENDING',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY idx_lead_ref_lead (lead_id),
        KEY idx_lead_ref_user (user_id),
        KEY idx_lead_ref_mobile (mobile)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ lead_references table created / confirmed.');

    const [rows] = await db.query('DESCRIBE lead_references');
    console.log('lead_references columns:', rows.map(r => r.Field));
  } catch (err) {
    console.error('Error creating lead_references table:', err);
  } finally {
    process.exit(0);
  }
}

createTable();
