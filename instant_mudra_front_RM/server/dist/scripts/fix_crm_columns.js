"use strict";
const pool = require('../config/db').default || require('../config/db');
async function fixCrmColumns() {
    try {
        console.log('Running database patches for lead_references, panel_notifications, and cam_details...');
        // 1. Create lead_references table
        await pool.query(`
      CREATE TABLE IF NOT EXISTS lead_references (
        id INT AUTO_INCREMENT PRIMARY KEY,
        lead_id BIGINT UNSIGNED NULL,
        user_id BIGINT UNSIGNED NULL,
        slot_index INT DEFAULT 1,
        name VARCHAR(255) NULL,
        relationship VARCHAR(100) NULL,
        mobile VARCHAR(20) NULL,
        email VARCHAR(255) NULL,
        dob DATE NULL,
        age INT NULL,
        gender VARCHAR(20) NULL,
        pan VARCHAR(20) NULL,
        address TEXT NULL,
        selected_address TEXT NULL,
        loan_id VARCHAR(100) NULL,
        score VARCHAR(50) NULL,
        api_response LONGTEXT NULL,
        status VARCHAR(50) DEFAULT 'PENDING',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_ref_lead (lead_id),
        INDEX idx_ref_user (user_id),
        INDEX idx_ref_mobile (mobile)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
        console.log('✅ Table lead_references verified/created');
        // 2. Add recipient_id and role to panel_notifications
        const [pCols] = await pool.query('DESCRIBE panel_notifications');
        const pColNames = pCols.map(c => c.Field);
        if (!pColNames.includes('recipient_id')) {
            await pool.query('ALTER TABLE panel_notifications ADD COLUMN recipient_id VARCHAR(50) NULL AFTER user_id');
            console.log('✅ Column recipient_id added to panel_notifications');
        }
        if (!pColNames.includes('role')) {
            await pool.query('ALTER TABLE panel_notifications ADD COLUMN role VARCHAR(50) NULL AFTER panel');
            console.log('✅ Column role added to panel_notifications');
        }
        // 3. Add loan_recommended to cam_details
        const [cCols] = await pool.query('DESCRIBE cam_details');
        const cColNames = cCols.map(c => c.Field);
        if (!cColNames.includes('loan_recommended')) {
            await pool.query('ALTER TABLE cam_details ADD COLUMN loan_recommended DECIMAL(15,2) DEFAULT 0.00 AFTER proposed_loan_amount');
            console.log('✅ Column loan_recommended added to cam_details');
        }
        console.log('🎉 All database patches applied successfully!');
        process.exit(0);
    }
    catch (err) {
        console.error('❌ Error executing database patch:', err);
        process.exit(1);
    }
}
fixCrmColumns();
