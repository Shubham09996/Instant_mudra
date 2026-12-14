"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = __importDefault(require("../config/db"));
async function migrate() {
    try {
        console.log('Creating rejected_loans table...');
        const query = `
      CREATE TABLE IF NOT EXISTS rejected_loans (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        application_id INT NULL,
        lead_id VARCHAR(50) NULL,
        rejection_reasons JSON NOT NULL,
        remarks TEXT NULL,
        fraud_status ENUM('NOT_FRAUD', 'REPORT_FRAUD') DEFAULT 'NOT_FRAUD',
        is_permanent_ban TINYINT(1) DEFAULT 0,
        can_reapply_after DATETIME NULL,
        rejected_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_by VARCHAR(100) DEFAULT 'SYSTEM',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_user_id (user_id),
        INDEX idx_app_id (application_id),
        INDEX idx_fraud (fraud_status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `;
        await db_1.default.query(query);
        console.log('Table rejected_loans created successfully or already exists.');
    }
    catch (err) {
        console.error('Error creating rejected_loans table:', err);
    }
    finally {
        await db_1.default.end();
    }
}
migrate();
