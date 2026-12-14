const { pool } = require('../config/db');

(async () => {
  try {
    // 1. Ensure repayment_schedules table exists
    await pool.query(`
      CREATE TABLE IF NOT EXISTS repayment_schedules (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        loan_id VARCHAR(100) NOT NULL,
        installment_no INT DEFAULT 1,
        due_date VARCHAR(50) DEFAULT NULL,
        amount DECIMAL(15,2) DEFAULT 0.00,
        balance DECIMAL(15,2) DEFAULT 0.00,
        status VARCHAR(50) DEFAULT 'Pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_rs_loan (loan_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('✅ repayment_schedules table ready');

    // 2. Ensure account_statements table exists
    await pool.query(`
      CREATE TABLE IF NOT EXISTS account_statements (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        loan_id VARCHAR(100) NOT NULL,
        borrower_name VARCHAR(255) DEFAULT NULL,
        principal DECIMAL(15,2) DEFAULT 0.00,
        month VARCHAR(50) DEFAULT NULL,
        closing_balance VARCHAR(100) DEFAULT '0.00',
        due_date VARCHAR(50) DEFAULT NULL,
        is_ready TINYINT(1) DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_as_loan (loan_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('✅ account_statements table ready');

    // 3. Ensure cf_payment_id and cf_order_id exist on loan_repayments
    const [cols] = await pool.query("SHOW COLUMNS FROM loan_repayments LIKE 'cf_payment_id'");
    if (!cols || cols.length === 0) {
      await pool.query("ALTER TABLE loan_repayments ADD COLUMN cf_payment_id VARCHAR(100) NULL AFTER order_id");
      console.log('✅ Added cf_payment_id column to loan_repayments');
    }

    const [cols2] = await pool.query("SHOW COLUMNS FROM loan_repayments LIKE 'cf_order_id'");
    if (!cols2 || cols2.length === 0) {
      await pool.query("ALTER TABLE loan_repayments ADD COLUMN cf_order_id VARCHAR(100) NULL AFTER cf_payment_id");
      console.log('✅ Added cf_order_id column to loan_repayments');
    }

    process.exit(0);
  } catch(e) {
    console.error('Error:', e.message);
    process.exit(1);
  }
})();
