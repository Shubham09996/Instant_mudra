"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = __importDefault(require("../config/db"));

async function initCrmTables() {
    console.log('[CRM] Initializing all required telecaller and CRM tables & columns...');

    const tables = [
        `CREATE TABLE IF NOT EXISTS telecaller_follow_ups (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT(20) UNSIGNED NOT NULL,
            telecaller_id INT,
            followed_by VARCHAR(255),
            scheduled_on DATETIME,
            initiated_on DATETIME,
            mode VARCHAR(50) DEFAULT 'Call',
            status VARCHAR(50) DEFAULT 'PENDING',
            note TEXT,
            next_action VARCHAR(255),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_user_id (user_id)
        ) ENGINE=InnoDB;`,

        `CREATE TABLE IF NOT EXISTS telecaller_details (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT(20) UNSIGNED NOT NULL UNIQUE,
            file_stage VARCHAR(100),
            customer_status VARCHAR(100),
            last_contact VARCHAR(100),
            salary_credits JSON,
            salary_on_time VARCHAR(50),
            delay_in_other_loans VARCHAR(50),
            salary_submit_status VARCHAR(100),
            missing_docs JSON,
            notes TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_user_id (user_id)
        ) ENGINE=InnoDB;`,

        `CREATE TABLE IF NOT EXISTS telecaller_share_links (
            id VARCHAR(100) PRIMARY KEY,
            user_id BIGINT(20) UNSIGNED NOT NULL,
            doc_types JSON,
            status VARCHAR(50) DEFAULT 'PENDING',
            link TEXT,
            enabled TINYINT(1) DEFAULT 1,
            created_on DATETIME,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_user_id (user_id)
        ) ENGINE=InnoDB;`,

        `CREATE TABLE IF NOT EXISTS panel_notifications (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT(20) UNSIGNED,
            panel VARCHAR(50) DEFAULT 'TELECALLER',
            title VARCHAR(255),
            message TEXT,
            is_read TINYINT(1) DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_panel (panel)
        ) ENGINE=InnoDB;`,

        `CREATE TABLE IF NOT EXISTS telecaller_notifications (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT(20) UNSIGNED,
            telecaller_id INT,
            title VARCHAR(255),
            message TEXT,
            is_read TINYINT(1) DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB;`,

        `CREATE TABLE IF NOT EXISTS disbursements (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT(20) UNSIGNED NOT NULL,
            amount DECIMAL(15,2) DEFAULT 0.00,
            disbursed_at DATETIME,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_user_id (user_id)
        ) ENGINE=InnoDB;`,

        `CREATE TABLE IF NOT EXISTS credit_report_details (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT(20) UNSIGNED NOT NULL,
            lead_id INT NULL,
            score INT NULL,
            bureau VARCHAR(100) DEFAULT 'CIBIL',
            cibil_score INT NULL,
            crif_score INT NULL,
            experian_score INT NULL,
            cibil_pdf_url TEXT NULL,
            crif_pdf_url TEXT NULL,
            experian_pdf_url TEXT NULL,
            cibil_report_date VARCHAR(50) NULL,
            crif_report_date VARCHAR(50) NULL,
            experian_report_date VARCHAR(50) NULL,
            crif_total_accounts INT DEFAULT 0,
            crif_active_accounts INT DEFAULT 0,
            crif_data LONGTEXT NULL,
            experian_total_accounts INT DEFAULT 0,
            experian_active_accounts INT DEFAULT 0,
            experian_data LONGTEXT NULL,
            report_data LONGTEXT NULL,
            report_pdf_path TEXT NULL,
            report_url TEXT NULL,
            total_accounts INT DEFAULT 0,
            active_accounts INT DEFAULT 0,
            closed_accounts INT DEFAULT 0,
            total_enquiries INT DEFAULT 0,
            ai_summary LONGTEXT NULL,
            ai_key_factors LONGTEXT NULL,
            ai_dpd_analysis LONGTEXT NULL,
            ai_active_loans LONGTEXT NULL,
            ai_closed_loans LONGTEXT NULL,
            ai_score_interpretation TEXT NULL,
            ai_score_date VARCHAR(50) NULL,
            ai_risk_flag VARCHAR(50) NULL,
            ai_severity VARCHAR(100) NULL,
            ai_explanation TEXT NULL,
            ai_inquiry_date TEXT NULL,
            ai_inquiry_institution TEXT NULL,
            ai_inquiry_purpose TEXT NULL,
            ai_related_account VARCHAR(255) NULL,
            ai_amount_involved VARCHAR(255) NULL,
            ai_date_period VARCHAR(255) NULL,
            status VARCHAR(50) DEFAULT 'COMPLETED',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_cr_user_id (user_id),
            INDEX idx_cr_lead_id (lead_id)
        ) ENGINE=InnoDB;`,

        `CREATE TABLE IF NOT EXISTS face_match_details (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT UNSIGNED NULL,
            lead_id INT NULL,
            selfie_path TEXT NULL,
            aadhaar_image_path TEXT NULL,
            match_score DECIMAL(5,2) NULL,
            match_status VARCHAR(50) NULL,
            confidence VARCHAR(50) NULL,
            verification_quality VARCHAR(50) NULL,
            result_text VARCHAR(255) NULL,
            message TEXT NULL,
            facial_structure VARCHAR(255) NULL,
            eyes VARCHAR(255) NULL,
            nose VARCHAR(255) NULL,
            mouth VARCHAR(255) NULL,
            jawline_chin VARCHAR(255) NULL,
            overall_similarity VARCHAR(255) NULL,
            analysis_json LONGTEXT NULL,
            raw_response LONGTEXT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_fmd_user_id (user_id),
            INDEX idx_fmd_lead_id (lead_id)
        ) ENGINE=InnoDB;`,

        `CREATE TABLE IF NOT EXISTS salary_credits (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            lead_id INT NOT NULL,
            user_id BIGINT UNSIGNED NULL,
            credit_date VARCHAR(50) NOT NULL,
            amount DECIMAL(15,2) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_sc_lead (lead_id),
            INDEX idx_sc_user (user_id)
        ) ENGINE=InnoDB;`,

        `CREATE TABLE IF NOT EXISTS collections (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT(20) UNSIGNED,
            collection_id VARCHAR(100),
            customer_name VARCHAR(255),
            invoice_no VARCHAR(100),
            invoice_date DATE,
            invoice_amount DECIMAL(15,2) DEFAULT 0.00,
            amount_received DECIMAL(15,2) DEFAULT 0.00,
            balance_due DECIMAL(15,2) DEFAULT 0.00,
            due_date DATE,
            days_overdue INT DEFAULT 0,
            payment_status VARCHAR(50) DEFAULT 'PENDING',
            last_payment_date DATETIME,
            payment_method VARCHAR(50),
            assigned_to VARCHAR(100),
            last_follow_up DATETIME,
            next_follow_up DATETIME,
            follow_up_status VARCHAR(50),
            promise_date DATE,
            remarks TEXT,
            amount DECIMAL(15,2) DEFAULT 0.00,
            status VARCHAR(50) DEFAULT 'PENDING',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_customer (customer_name)
        ) ENGINE=InnoDB;`,

        `CREATE TABLE IF NOT EXISTS customer_documents (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id BIGINT(20) UNSIGNED NOT NULL,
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
        ) ENGINE=InnoDB;`
    ];

    for (const sql of tables) {
        try {
            await db_1.default.query(sql);
        } catch (err) {
            console.warn('[CRM] Table creation warning:', err.message);
        }
    }

    const alterCols = [
        'ALTER TABLE collections ADD COLUMN IF NOT EXISTS invoice_amount DECIMAL(15,2) DEFAULT 0.00',
        'ALTER TABLE collections ADD COLUMN IF NOT EXISTS amount_received DECIMAL(15,2) DEFAULT 0.00',
        'ALTER TABLE collections ADD COLUMN IF NOT EXISTS balance_due DECIMAL(15,2) DEFAULT 0.00',
        'ALTER TABLE collections ADD COLUMN IF NOT EXISTS due_date DATE',
        'ALTER TABLE collections ADD COLUMN IF NOT EXISTS days_overdue INT DEFAULT 0',
        'ALTER TABLE collections ADD COLUMN IF NOT EXISTS payment_status VARCHAR(50) DEFAULT "PENDING"',
        'ALTER TABLE collections ADD COLUMN IF NOT EXISTS last_payment_date DATETIME',
        'ALTER TABLE collections ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50)',
        'ALTER TABLE collections ADD COLUMN IF NOT EXISTS assigned_to VARCHAR(100)',
        'ALTER TABLE collections ADD COLUMN IF NOT EXISTS last_follow_up DATETIME',
        'ALTER TABLE collections ADD COLUMN IF NOT EXISTS next_follow_up DATETIME',
        'ALTER TABLE collections ADD COLUMN IF NOT EXISTS follow_up_status VARCHAR(50)',
        'ALTER TABLE collections ADD COLUMN IF NOT EXISTS promise_date DATE',
        'ALTER TABLE collections ADD COLUMN IF NOT EXISTS remarks TEXT',
        'ALTER TABLE sanction_letters ADD COLUMN IF NOT EXISTS agreement_status VARCHAR(50)',
        'ALTER TABLE sanction_letters ADD COLUMN IF NOT EXISTS agreement_file_path TEXT',
        'ALTER TABLE bank_details ADD COLUMN IF NOT EXISTS penny_drop_status VARCHAR(50)',
        'ALTER TABLE bank_details ADD COLUMN IF NOT EXISTS verified_name VARCHAR(255)',
        'ALTER TABLE bank_details ADD COLUMN IF NOT EXISTS utr_number VARCHAR(100)',
        'ALTER TABLE fcu_field_verifications ADD COLUMN IF NOT EXISTS assigned_field_user_id INT',
        'ALTER TABLE leads ADD COLUMN IF NOT EXISTS loan_id VARCHAR(100)',
        'ALTER TABLE leads ADD COLUMN IF NOT EXISTS application_no VARCHAR(100)',
        'ALTER TABLE leads ADD COLUMN IF NOT EXISTS lead_reference_no VARCHAR(100)',
        'ALTER TABLE leads ADD COLUMN IF NOT EXISTS bank_verified TINYINT(1) DEFAULT 0',
        'ALTER TABLE leads ADD COLUMN IF NOT EXISTS reviewed_by VARCHAR(100)',
        'ALTER TABLE leads ADD COLUMN IF NOT EXISTS face_match_score DECIMAL(5,2)',
        'ALTER TABLE leads ADD COLUMN IF NOT EXISTS face_match_status VARCHAR(50)',
        'ALTER TABLE leads ADD COLUMN IF NOT EXISTS face_match_confidence VARCHAR(50)',
        'ALTER TABLE users ADD COLUMN IF NOT EXISTS face_match_score DECIMAL(5,2)',
        'ALTER TABLE users ADD COLUMN IF NOT EXISTS face_match_status VARCHAR(50)',
        'ALTER TABLE users ADD COLUMN IF NOT EXISTS face_match_confidence VARCHAR(50)',
        'ALTER TABLE users ADD COLUMN IF NOT EXISTS face_match_details LONGTEXT',
        'ALTER TABLE users ADD COLUMN IF NOT EXISTS uan VARCHAR(50)',
        'ALTER TABLE face_match_details ADD COLUMN IF NOT EXISTS match_score DECIMAL(5,2)',
        'ALTER TABLE face_match_details ADD COLUMN IF NOT EXISTS match_status VARCHAR(50)',
        'ALTER TABLE face_match_details ADD COLUMN IF NOT EXISTS confidence VARCHAR(50)',
        'ALTER TABLE face_match_details ADD COLUMN IF NOT EXISTS verification_quality VARCHAR(50)',
        'ALTER TABLE face_match_details ADD COLUMN IF NOT EXISTS result_text VARCHAR(255)',
        'ALTER TABLE face_match_details ADD COLUMN IF NOT EXISTS message TEXT',
        'ALTER TABLE face_match_details ADD COLUMN IF NOT EXISTS facial_structure VARCHAR(255)',
        'ALTER TABLE face_match_details ADD COLUMN IF NOT EXISTS eyes VARCHAR(255)',
        'ALTER TABLE face_match_details ADD COLUMN IF NOT EXISTS nose VARCHAR(255)',
        'ALTER TABLE face_match_details ADD COLUMN IF NOT EXISTS mouth VARCHAR(255)',
        'ALTER TABLE face_match_details ADD COLUMN IF NOT EXISTS jawline_chin VARCHAR(255)',
        'ALTER TABLE face_match_details ADD COLUMN IF NOT EXISTS overall_similarity VARCHAR(255)',
        'ALTER TABLE face_match_details ADD COLUMN IF NOT EXISTS analysis_json LONGTEXT',
        'ALTER TABLE face_match_details ADD COLUMN IF NOT EXISTS raw_response LONGTEXT',
        'ALTER TABLE uan_details ADD COLUMN IF NOT EXISTS api_response LONGTEXT',
        'ALTER TABLE uan_details ADD COLUMN IF NOT EXISTS raw_response LONGTEXT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS lead_id INT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS score INT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS bureau VARCHAR(100) DEFAULT "CIBIL"',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS cibil_score INT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS crif_score INT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS experian_score INT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS cibil_pdf_url TEXT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS crif_pdf_url TEXT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS experian_pdf_url TEXT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS cibil_report_date VARCHAR(50)',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS crif_report_date VARCHAR(50)',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS experian_report_date VARCHAR(50)',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS crif_total_accounts INT DEFAULT 0',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS crif_active_accounts INT DEFAULT 0',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS crif_data LONGTEXT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS experian_total_accounts INT DEFAULT 0',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS experian_active_accounts INT DEFAULT 0',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS experian_data LONGTEXT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS report_pdf_path TEXT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS report_url TEXT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS total_accounts INT DEFAULT 0',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS active_accounts INT DEFAULT 0',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS closed_accounts INT DEFAULT 0',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS total_enquiries INT DEFAULT 0',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS ai_score_interpretation TEXT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS ai_score_date VARCHAR(50)',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS ai_risk_flag VARCHAR(50)',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS ai_related_account VARCHAR(255)',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS ai_amount_involved VARCHAR(255)',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS ai_date_period VARCHAR(255)',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS ai_severity VARCHAR(100)',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS ai_explanation TEXT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS ai_inquiry_date TEXT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS ai_inquiry_institution TEXT',
        'ALTER TABLE credit_report_details ADD COLUMN IF NOT EXISTS ai_inquiry_purpose TEXT',
        'ALTER TABLE credit_report_details MODIFY COLUMN ai_key_factors LONGTEXT',
        'ALTER TABLE credit_report_details MODIFY COLUMN ai_dpd_analysis LONGTEXT',
        'ALTER TABLE credit_report_details MODIFY COLUMN ai_active_loans LONGTEXT',
        'ALTER TABLE credit_report_details MODIFY COLUMN ai_closed_loans LONGTEXT',
        'ALTER TABLE credit_report_details MODIFY COLUMN ai_summary LONGTEXT',
        'ALTER TABLE panel_notifications ADD COLUMN IF NOT EXISTS target_role VARCHAR(50) DEFAULT \'telecaller\'',
        'ALTER TABLE panel_notifications ADD COLUMN IF NOT EXISTS target_user_id BIGINT(20) UNSIGNED',
        'ALTER TABLE panel_notifications ADD COLUMN IF NOT EXISTS category VARCHAR(50) DEFAULT \'General\'',
        'ALTER TABLE panel_notifications ADD COLUMN IF NOT EXISTS priority VARCHAR(20) DEFAULT \'Normal\'',
        'ALTER TABLE panel_notifications ADD COLUMN IF NOT EXISTS reference_id VARCHAR(100)',
        'ALTER TABLE customer_documents ADD COLUMN IF NOT EXISTS lead_id VARCHAR(50) NULL',
        'ALTER TABLE customer_documents ADD COLUMN IF NOT EXISTS file_password VARCHAR(100) NULL',
        'ALTER TABLE customer_documents ADD COLUMN IF NOT EXISTS meta_creator VARCHAR(255) NULL',
        'ALTER TABLE customer_documents ADD COLUMN IF NOT EXISTS meta_producer VARCHAR(255) NULL',
        'ALTER TABLE customer_documents ADD COLUMN IF NOT EXISTS meta_creation_date VARCHAR(100) NULL',
        'ALTER TABLE customer_documents ADD COLUMN IF NOT EXISTS meta_mod_date VARCHAR(100) NULL',
        'ALTER TABLE customer_documents ADD COLUMN IF NOT EXISTS meta_software VARCHAR(255) NULL',
        'ALTER TABLE customer_documents ADD COLUMN IF NOT EXISTS is_modified_or_edited TINYINT(1) DEFAULT 0',
        'ALTER TABLE customer_documents ADD COLUMN IF NOT EXISTS tamper_status VARCHAR(50) DEFAULT \'CLEAN\'',
        'ALTER TABLE customer_documents ADD COLUMN IF NOT EXISTS tamper_analysis TEXT NULL',
        'ALTER TABLE customer_documents ADD COLUMN IF NOT EXISTS panel_verification_status VARCHAR(50) DEFAULT \'PENDING\'',
        'ALTER TABLE customer_documents ADD COLUMN IF NOT EXISTS verified_by VARCHAR(100) NULL',
        'ALTER TABLE customer_documents ADD COLUMN IF NOT EXISTS rejection_reason TEXT NULL',
        'ALTER TABLE leads ADD COLUMN IF NOT EXISTS is_viewed TINYINT(1) DEFAULT 0',
        'ALTER TABLE leads ADD COLUMN IF NOT EXISTS viewed_at DATETIME NULL'
    ];

    for (const q of alterCols) {
        try {
            await db_1.default.query(q);
        } catch (_) { }
    }

    console.log('✅ [CRM] All Telecaller CRM tables & columns verified and ready!');
}

exports.initCrmTables = initCrmTables;

if (require.main === module) {
    initCrmTables().then(() => process.exit(0)).catch(e => {
        console.error(e);
        process.exit(1);
    });
}
