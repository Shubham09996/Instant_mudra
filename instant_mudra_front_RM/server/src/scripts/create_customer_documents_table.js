"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = __importDefault(require("../config/db"));
async function migrate() {
    try {
        console.log('Ensuring customer_documents table exists with all required columns...');
        const query = `
      CREATE TABLE IF NOT EXISTS customer_documents (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        lead_id VARCHAR(50) NULL,
        doc_type VARCHAR(100) NOT NULL,
        file_name VARCHAR(255) NOT NULL,
        file_path VARCHAR(500) NOT NULL,
        file_password VARCHAR(100) NULL,
        uploaded_by VARCHAR(100) DEFAULT 'Customer',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        verified_by VARCHAR(100) NULL,
        field_verified_by VARCHAR(100) NULL,
        panel_verified_by VARCHAR(100) NULL,
        panel_verification_status VARCHAR(50) DEFAULT 'PENDING',
        rejection_reason TEXT NULL,
        meta_creator VARCHAR(255) NULL,
        meta_producer VARCHAR(255) NULL,
        meta_creation_date VARCHAR(100) NULL,
        meta_mod_date VARCHAR(100) NULL,
        meta_software VARCHAR(255) NULL,
        is_modified_or_edited TINYINT(1) DEFAULT 0,
        tamper_status VARCHAR(50) DEFAULT 'CLEAN',
        tamper_analysis TEXT NULL,
        INDEX idx_user_id (user_id),
        INDEX idx_doc_type (doc_type),
        INDEX idx_lead_id (lead_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `;
        await db_1.default.query(query);
        // Ensure all optional columns exist in case table was created with fewer columns
        const columnsToAdd = [
            { name: 'lead_id', def: 'VARCHAR(50) NULL' },
            { name: 'file_password', def: 'VARCHAR(100) NULL' },
            { name: 'meta_creator', def: 'VARCHAR(255) NULL' },
            { name: 'meta_producer', def: 'VARCHAR(255) NULL' },
            { name: 'meta_creation_date', def: 'VARCHAR(100) NULL' },
            { name: 'meta_mod_date', def: 'VARCHAR(100) NULL' },
            { name: 'meta_software', def: 'VARCHAR(255) NULL' },
            { name: 'is_modified_or_edited', def: 'TINYINT(1) DEFAULT 0' },
            { name: 'tamper_status', def: "VARCHAR(50) DEFAULT 'CLEAN'" },
            { name: 'tamper_analysis', def: 'TEXT NULL' },
            { name: 'verified_by', def: 'VARCHAR(100) NULL' },
            { name: 'field_verified_by', def: 'VARCHAR(100) NULL' },
            { name: 'panel_verified_by', def: 'VARCHAR(100) NULL' },
            { name: 'panel_verification_status', def: "VARCHAR(50) DEFAULT 'PENDING'" },
            { name: 'rejection_reason', def: 'TEXT NULL' }
        ];
        const [existingCols] = await db_1.default.query('SHOW COLUMNS FROM customer_documents');
        const existingColNames = new Set(existingCols.map((c) => c.Field.toLowerCase()));
        for (const col of columnsToAdd) {
            if (!existingColNames.has(col.name.toLowerCase())) {
                try {
                    await db_1.default.query(`ALTER TABLE customer_documents ADD COLUMN ${col.name} ${col.def}`);
                    console.log(`Added column ${col.name} to customer_documents`);
                }
                catch (e) {
                    console.warn(`Could not add column ${col.name}:`, e.message);
                }
            }
        }
        console.log('Table customer_documents is ready and verified.');
        const [cols] = await db_1.default.query('SHOW COLUMNS FROM customer_documents');
        console.log('customer_documents columns:', cols.map((c) => c.Field));
    }
    catch (err) {
        console.error('Error with customer_documents table:', err);
    }
    finally {
        await db_1.default.end();
    }
}
migrate();
