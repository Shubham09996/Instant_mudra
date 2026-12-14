"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createDsaPartnersTable = createDsaPartnersTable;
const db_1 = __importDefault(require("../config/db"));
async function createDsaPartnersTable() {
    try {
        const query = `
      CREATE TABLE IF NOT EXISTS dsa_partners (
        id INT AUTO_INCREMENT PRIMARY KEY,
        full_name VARCHAR(150) NOT NULL,
        mobile VARCHAR(20) NOT NULL UNIQUE,
        email VARCHAR(150) NOT NULL UNIQUE,
        city VARCHAR(100) NOT NULL,
        account_holder VARCHAR(150) NOT NULL,
        account_number VARCHAR(50) NOT NULL,
        ifsc_code VARCHAR(20) NOT NULL,
        bank_name VARCHAR(150) DEFAULT NULL,
        bank_branch VARCHAR(150) DEFAULT NULL,
        referral_code VARCHAR(50) UNIQUE DEFAULT NULL,
        status ENUM('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'SUSPENDED') DEFAULT 'PENDING_APPROVAL',
        approved_by INT DEFAULT NULL,
        approved_at TIMESTAMP NULL DEFAULT NULL,
        admin_notes TEXT DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      );
    `;
        await db_1.default.query(query);
        console.log('[DB] dsa_partners table created or already exists.');
    }
    catch (error) {
        console.error('[DB] Error creating dsa_partners table:', error);
    }
}
if (require.main === module) {
    createDsaPartnersTable().then(() => {
        console.log('Migration completed.');
        process.exit(0);
    });
}
