"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = __importDefault(require("../config/db"));
async function createTable() {
    const sql = `
    CREATE TABLE IF NOT EXISTS loan_repayments (
      id INT(11) NOT NULL AUTO_INCREMENT,
      user_id INT(11) NOT NULL,
      application_id INT(11) NULL,
      loan_id VARCHAR(100) NULL,
      order_id VARCHAR(100) NOT NULL UNIQUE,
      payment_session_id VARCHAR(255) NULL,
      cf_order_id VARCHAR(100) NULL,
      cf_payment_id VARCHAR(100) NULL,
      amount DECIMAL(10,2) NOT NULL,
      currency VARCHAR(10) DEFAULT 'INR',
      payment_method VARCHAR(100) NULL,
      payment_group VARCHAR(50) NULL,
      bank_reference VARCHAR(100) NULL,
      payment_message VARCHAR(255) NULL,
      status ENUM('PENDING', 'SUCCESS', 'FAILED', 'USER_DROPPED') DEFAULT 'PENDING',
      payment_time TIMESTAMP NULL,
      raw_response LONGTEXT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_user_id (user_id),
      KEY idx_loan_id (loan_id),
      KEY idx_order_id (order_id),
      KEY idx_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `;
    try {
        await db_1.default.query(sql);
        console.log('loan_repayments table created successfully!');
    }
    catch (err) {
        console.error('Error creating table:', err);
    }
    finally {
        process.exit(0);
    }
}
createTable();
