"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = __importDefault(require("../config/db"));
async function createTable() {
    const sql = `
    CREATE TABLE IF NOT EXISTS leads (
      id INT(11) NOT NULL AUTO_INCREMENT,
      user_id INT(11) NOT NULL,
      lead_id VARCHAR(100) NULL UNIQUE DEFAULT NULL,
      loan_id VARCHAR(100) NULL UNIQUE DEFAULT NULL,
      application_id VARCHAR(100) NULL UNIQUE DEFAULT NULL,
      loan_applied DECIMAL(12,2) NULL DEFAULT NULL,
      loan_purpose VARCHAR(255) NULL DEFAULT NULL,
      existing_loan VARCHAR(100) NULL DEFAULT NULL,
      field_assigned_to VARCHAR(100) NULL DEFAULT NULL,
      credit_manager_id INT(11) NULL DEFAULT NULL,
      decision_locked TINYINT(1) DEFAULT 0,
      cam_locked TINYINT(1) DEFAULT 0,
      reviewed_by VARCHAR(100) NULL DEFAULT NULL,
      status ENUM(
        'PENDING',
        'NEW',
        'NEW_LEAD',
        'ONBOARDING_PENDING',
        'ONBOARDING_COMPLETED',
        'TELECALLER_PENDING',
        'TELECALLER_IN_PROGRESS',
        'TELECALLER_COMPLETED',
        'FOLLOW_UP',
        'CALL_BACK',
        'NOT_INTERESTED',
        'WRONG_NUMBER',
        'BUSY',
        'NUMBER_NOT_REACHABLE',
        'SENT_TO_FCU',
        'FCU_PENDING',
        'FCU_IN_PROGRESS',
        'FCU_APPROVED',
        'FCU_REJECTED',
        'FCU_FIELD_VERIFICATION',
        'FCU_FIELD_WAIVE',
        'Sent_to_fieldverification',
        'Waive_fieldverification',
        'Waive_fieldverificationl',
        'Fi_complete',
        'SENT_TO_CREDIT_BY_FCU',
        'SENT_TO_CREDIT',
        'SENT_TO_FCU_BY_CREDIT',
        'CREDIT_REVIEW',
        'CREDIT_PENDING',
        'CREDIT_IN_PROGRESS',
        'CREDIT_APPROVED',
        'CREDIT_REJECTED',
        'CREDIT_HOLD',
        'HOLD',
        'PROCEED_TO_CAM',
        'CAM_PENDING',
        'CAM_SAVED',
        'CAM_APPROVED',
        'SANCTION_PENDING',
        'SANCTION_SENT',
        'SANCTION_ACCEPTED',
        'SANCTION_REJECTED',
        'AGREEMENT_PENDING',
        'AGREEMENT_SENT',
        'AGREEMENT_ACCEPTED',
        'LOAN_AGREEMENT_SENT',
        'LOAN_AGREEMENT_ACCEPTED',
        'VIDEO_KYC_PENDING',
        'VIDEO_KYC_SENT',
        'VIDEO_KYC_ACCEPTED',
        'VIDEO_KYC_APPROVED',
        'VIDEO_KYC_REJECTED',
        'ENACH_PENDING',
        'ENACH_SENT',
        'ENACH_ACCEPTED',
        'ENACH_ACTIVE',
        'ENACH_FAILED',
        'SENT_TO_ACCOUNTS',
        'SENT_TO_ACCOUNT',
        'DISBURSEMENT_PENDING',
        'DISBURSEMENT_INITIATED',
        'DISBURSED',
        'FUNDS_TRANSFERRED',
        'ACTIVE',
        'REPAID',
        'CLOSED',
        'REJECTED',
        'CANCELLED',
        'EXPIRED',
        'DROPPED',
        'DUPLICATE',
        'FRAUD',
        'PERMANENT_BAN'
      ) NOT NULL DEFAULT 'NEW_LEAD',
      source VARCHAR(100) DEFAULT 'Website',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_user_id (user_id),
      KEY idx_lead_id (lead_id),
      KEY idx_loan_id (loan_id),
      KEY idx_application_id (application_id),
      KEY idx_credit_manager_id (credit_manager_id),
      KEY idx_status (status),
      KEY idx_source (source)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `;
    try {
        await db_1.default.query(sql);
        console.log('`leads` table verified/created successfully!');
    }
    catch (err) {
        console.error('Error creating `leads` table:', err);
    }
    finally {
        process.exit(0);
    }
}
createTable();
