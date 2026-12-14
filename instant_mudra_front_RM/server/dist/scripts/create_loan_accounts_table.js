"use strict";
const pool = require('../config/db').default || require('../config/db');
async function createMissingTables() {
    try {
        console.log('Connecting to DB to create loan_accounts and reloans...');
        await pool.query(`
      CREATE TABLE IF NOT EXISTS loan_accounts (
        id VARCHAR(100) NOT NULL PRIMARY KEY,
        loan_account_number VARCHAR(100) NULL,
        lead_id VARCHAR(50) NULL,
        user_id VARCHAR(50) NULL,
        name VARCHAR(255) NULL,
        phone VARCHAR(20) NULL,
        email VARCHAR(255) NULL,
        pan_number VARCHAR(20) NULL,
        principal_amount DECIMAL(15,2) DEFAULT 0.00,
        interest_amount DECIMAL(15,2) DEFAULT 0.00,
        fees_amount DECIMAL(15,2) DEFAULT 0.00,
        total_payable DECIMAL(15,2) DEFAULT 0.00,
        total_paid DECIMAL(15,2) DEFAULT 0.00,
        outstanding DECIMAL(15,2) DEFAULT 0.00,
        waiver_amount DECIMAL(15,2) DEFAULT 0.00,
        waiver_expires_at DATETIME NULL,
        tenure_days INT DEFAULT 30,
        roi DECIMAL(8,4) DEFAULT 1.0,
        disbursement_date DATE NULL,
        due_date DATE NULL,
        status VARCHAR(50) DEFAULT 'ACTIVE',
        closed_at DATETIME NULL,
        settled_at DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_la_phone (phone),
        INDEX idx_la_email (email),
        INDEX idx_la_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
        console.log('✅ Table loan_accounts created successfully');
        await pool.query(`
      CREATE TABLE IF NOT EXISTS reloans (
        id INT AUTO_INCREMENT PRIMARY KEY,
        reloan_id VARCHAR(100) NULL,
        user_id VARCHAR(50) NULL,
        lead_id VARCHAR(50) NULL,
        previous_loan_id VARCHAR(100) NULL,
        reloan_cycle VARCHAR(20) DEFAULT 'R1',
        requested_amount DECIMAL(15,2) DEFAULT 0.00,
        approved_amount DECIMAL(15,2) DEFAULT 0.00,
        pre_approved_limit DECIMAL(15,2) DEFAULT 0.00,
        tenure_days INT DEFAULT 30,
        status VARCHAR(50) DEFAULT 'APPLIED',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_reloans_user (user_id),
        INDEX idx_reloans_lead (lead_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
        console.log('✅ Table reloans created successfully');
        process.exit(0);
    }
    catch (err) {
        console.error('❌ Error creating tables:', err);
        process.exit(1);
    }
}
createMissingTables();
