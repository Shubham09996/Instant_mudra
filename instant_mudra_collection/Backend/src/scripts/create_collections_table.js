const { pool } = require('../config/db');

async function createCollectionsTable() {
  const createSql = `
    CREATE TABLE IF NOT EXISTS collections (
      id INT AUTO_INCREMENT PRIMARY KEY,
      collection_id VARCHAR(100) UNIQUE NOT NULL,
      customer_name VARCHAR(255) NOT NULL,
      invoice_no VARCHAR(100) NULL,
      invoice_date DATE NULL,
      invoice_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
      amount_received DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
      balance_due DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
      due_date DATE NULL,
      days_overdue INT NOT NULL DEFAULT 0,
      payment_status VARCHAR(50) NOT NULL DEFAULT 'Pending',
      last_payment_date DATE NULL,
      payment_method VARCHAR(100) NULL,
      assigned_to VARCHAR(255) NULL,
      last_follow_up DATE NULL,
      next_follow_up DATE NULL,
      follow_up_status VARCHAR(50) NOT NULL DEFAULT 'Not Contacted',
      promise_date DATE NULL,
      remarks TEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `;

  try {
    await pool.query(createSql);
    console.log('✅ Table `collections` created successfully in MySQL database.');

    const [columns] = await pool.query('DESCRIBE collections');
    console.log('Table structure:');
    columns.forEach((col) => {
      console.log(`- ${col.Field} (${col.Type})`);
    });

    process.exit(0);
  } catch (err) {
    console.error('❌ Error creating collections table:', err);
    process.exit(1);
  }
}

createCollectionsTable();
