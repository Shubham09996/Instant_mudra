const { pool } = require('../config/db');

async function initializeDatabase() {
  const connection = await pool.getConnection();
  try {
    console.log('🔄 Initializing database tables...');

    // 1. Disbursal Batch Users
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`disbursal_batch_users\` (
        \`id\` VARCHAR(50) PRIMARY KEY,
        \`name\` VARCHAR(150) NOT NULL,
        \`loan_id\` VARCHAR(100) NOT NULL,
        \`sanctioned\` DECIMAL(12,2) NOT NULL,
        \`processing_fee\` DECIMAL(10,2) NOT NULL,
        \`gst_amount\` DECIMAL(10,2) NOT NULL,
        \`net_amount\` DECIMAL(12,2) NOT NULL,
        \`bank\` VARCHAR(100) NOT NULL,
        \`account_no\` VARCHAR(100) NOT NULL,
        \`account_holder_name\` VARCHAR(150) NOT NULL,
        \`ifsc\` VARCHAR(50) NOT NULL,
        \`status\` ENUM('Pending', 'Transferred', 'UTR Submitted', 'Disbursed') DEFAULT 'Pending',
        \`utr\` VARCHAR(100) DEFAULT '',
        \`submitted_at\` VARCHAR(100) DEFAULT '',
        \`batch_id\` VARCHAR(100) DEFAULT 'BATCH-AUG01-2024-0092',
        \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // 2. Loan Accounts (Overview & details)
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`loan_accounts\` (
        \`id\` VARCHAR(100) PRIMARY KEY,
        \`borrower\` VARCHAR(150) NOT NULL,
        \`phone\` VARCHAR(50) NOT NULL,
        \`email\` VARCHAR(150) NOT NULL,
        \`purpose\` VARCHAR(150) NOT NULL,
        \`principal\` DECIMAL(12,2) NOT NULL,
        \`interest_rate\` DECIMAL(5,2) NOT NULL,
        \`tenure\` INT NOT NULL,
        \`tenure_unit\` VARCHAR(20) DEFAULT 'days',
        \`disbursed_on\` VARCHAR(50) NOT NULL,
        \`due_date\` VARCHAR(50) NOT NULL,
        \`status\` VARCHAR(50) DEFAULT 'Active',
        \`outstanding\` DECIMAL(12,2) NOT NULL,
        \`total_repayable\` DECIMAL(12,2) NOT NULL,
        \`total_paid\` DECIMAL(12,2) NOT NULL,
        \`next_due\` VARCHAR(50) NOT NULL,
        \`next_amount\` DECIMAL(12,2) NOT NULL,
        \`days_remaining\` INT NOT NULL,
        \`bank_name\` VARCHAR(150) NOT NULL,
        \`bank_account_no\` VARCHAR(50) NOT NULL,
        \`bank_ifsc\` VARCHAR(50) NOT NULL,
        \`bank_utr\` VARCHAR(100) DEFAULT '',
        \`bank_disbursed_amount\` DECIMAL(12,2) NOT NULL,
        \`bank_disbursed_on\` VARCHAR(100) NOT NULL,
        \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // 3. Repayment Schedules
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`repayment_schedules\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`loan_id\` VARCHAR(100) NOT NULL,
        \`installment_no\` INT NOT NULL,
        \`due_date\` VARCHAR(50) NOT NULL,
        \`emi\` DECIMAL(12,2) NOT NULL,
        \`principal\` DECIMAL(12,2) NOT NULL,
        \`interest\` DECIMAL(12,2) NOT NULL,
        \`balance\` DECIMAL(12,2) NOT NULL,
        \`status\` ENUM('Paid', 'Upcoming', 'Overdue') DEFAULT 'Upcoming',
        \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // 4. Payment Records
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`payment_records\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`loan_id\` VARCHAR(100) NOT NULL,
        \`date_str\` VARCHAR(50) NOT NULL,
        \`amount\` DECIMAL(12,2) NOT NULL,
        \`principal\` DECIMAL(12,2) NOT NULL,
        \`interest\` DECIMAL(12,2) NOT NULL,
        \`status\` ENUM('Paid', 'Upcoming', 'Pending', 'Failed') DEFAULT 'Paid',
        \`method\` VARCHAR(50) DEFAULT 'UPI',
        \`reference_id\` VARCHAR(100) DEFAULT '',
        \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // 5. Account Statements
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`account_statements\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`loan_id\` VARCHAR(100) NOT NULL,
        \`month\` VARCHAR(50) NOT NULL,
        \`transactions_count\` INT DEFAULT 0,
        \`opening_balance\` DECIMAL(12,2) DEFAULT 0,
        \`closing_balance\` VARCHAR(50) DEFAULT '—',
        \`is_ready\` TINYINT(1) DEFAULT 1,
        \`file_url\` VARCHAR(255) DEFAULT '',
        \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // 6. Loan Documents
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`loan_documents\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`loan_id\` VARCHAR(100) NOT NULL,
        \`name\` VARCHAR(150) NOT NULL,
        \`doc_type\` VARCHAR(50) DEFAULT 'PDF',
        \`date_str\` VARCHAR(50) DEFAULT '',
        \`file_size\` VARCHAR(50) DEFAULT '—',
        \`is_ready\` TINYINT(1) DEFAULT 1,
        \`file_url\` VARCHAR(255) DEFAULT '',
        \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // 7. User Preferences & Settings
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`user_preferences\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`user_id\` VARCHAR(100) NOT NULL UNIQUE,
        \`notif_sms\` TINYINT(1) DEFAULT 1,
        \`notif_email\` TINYINT(1) DEFAULT 1,
        \`notif_push\` TINYINT(1) DEFAULT 0,
        \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // 8. Account Panel Authentication Users
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`account_panel_users\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`name\` VARCHAR(150) NOT NULL,
        \`email\` VARCHAR(150) NOT NULL UNIQUE,
        \`username\` VARCHAR(100) NOT NULL UNIQUE,
        \`password\` VARCHAR(255) NOT NULL,
        \`role\` VARCHAR(50) DEFAULT 'admin',
        \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // Ensure at least one admin user exists
    const [userRows] = await connection.query('SELECT COUNT(*) as count FROM `account_panel_users`;');
    if (userRows[0].count === 0) {
      const bcrypt = require('bcryptjs');
      const defaultPassword = await bcrypt.hash('admin123', 10);
      await connection.query(
        'INSERT INTO `account_panel_users` (name, email, username, password, role) VALUES (?, ?, ?, ?, ?);',
        ['Admin User', 'admin@instantmudra.net', 'admin', defaultPassword, 'admin']
      );
      console.log('👤 Default admin user created (admin / admin123)');
    }

    console.log('✅ All database tables verified and ready!');
  } catch (error) {
    console.error('❌ Error initializing database schema:', error);
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  initializeDatabase,
};
