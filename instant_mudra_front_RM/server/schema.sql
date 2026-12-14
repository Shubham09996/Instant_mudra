-- Friendly Salary Supreme Database Schema

SET FOREIGN_KEY_CHECKS=0;

-- Drop all old/legacy and unused tables
DROP TABLE IF EXISTS audit_logs,
  collection_activities,
  collection_cases,
  payments,
  repayment_schedule,
  loans,
  credit_notes,
  credit_decisions,
  credit_cases,
  bank_statement_analysis,
  bank_statement_transactions,
  bank_statements,
  document_verifications,
  documents,
  customer_documents,
  followups,
  panel_logs,
  credit_panel_logs,
  sanction_panel_logs,
  telecaller_panel_logs,
  panel_notes,
  panel_users,
  telecallers,
  telecaller_sessions,
  telecaller_activity_logs,
  telecaller_attendance,
  telecaller_target_settings,
  customer_addresses,
  customer_contacts,
  customers,
  user_profiles,
  pan_card_details,
  aadhaar_card_details,
  employment_details,
  bank_details,
  references_details,
  kyc_documents,
  otp_requests,
  browser_info,
  uan_details,
  loan_repayments,
  role_permissions,
  permissions,
  leads,
  users,
  roles;

SET FOREIGN_KEY_CHECKS=1;

-- ==========================================================
-- 1. PANEL USERS (All Panel Staff & Agents with Role ENUM)
-- ==========================================================
CREATE TABLE panel_users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  phone VARCHAR(30),
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('ADMIN', 'TELECALLER', 'CREDIT', 'SANCTION', 'ACCOUNTS', 'ACCOUNTANT', 'BRANCH_MANAGER', 'TEAM_LEADER', 'FIELD', 'COLLECTION', 'COLLECTION_MANAGER', 'COLLECTION_TEAM', 'OPERATIONS', 'MIS') NOT NULL DEFAULT 'TELECALLER',
  status ENUM('ACTIVE', 'INACTIVE', 'SUSPENDED') DEFAULT 'ACTIVE',
  last_login_at DATETIME,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_panel_user_role (role),
  KEY idx_panel_user_status (status)
) ENGINE=InnoDB;

-- ==========================================================
-- 2. CUSTOMER USERS (Borrower / Applicant Accounts - No UUID)
-- ==========================================================
CREATE TABLE users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150),
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  gender VARCHAR(20),
  date_of_birth DATE,
  mobile_number VARCHAR(30) UNIQUE,
  email VARCHAR(191) UNIQUE,
  phone VARCHAR(30),
  password_hash VARCHAR(255),
  pan_number VARCHAR(20),
  aadhaar_number VARCHAR(20),
  aadhaar_name VARCHAR(191),
  care_of VARCHAR(191),
  pan_data LONGTEXT,
  aadhaar_data LONGTEXT,
  uan VARCHAR(30),
  uan_data LONGTEXT,
  city VARCHAR(100),
  state VARCHAR(100),
  pincode VARCHAR(20),
  current_address TEXT,
  employment_type VARCHAR(50),
  monthly_income DECIMAL(15,2),
  employer_name VARCHAR(191),
  company_type VARCHAR(100),
  industry VARCHAR(100),
  designation VARCHAR(100),
  official_email VARCHAR(191),
  salary_date VARCHAR(20),
  salary_mode VARCHAR(50),
  bank_name VARCHAR(150),
  account_number VARCHAR(50),
  ifsc_code VARCHAR(30),
  account_holder_name VARCHAR(150),
  branch_name VARCHAR(150),
  father_name VARCHAR(150),
  mother_name VARCHAR(150),
  marital_status VARCHAR(50),
  religion VARCHAR(50),
  education VARCHAR(100),
  residence_type VARCHAR(50),
  selfie_url TEXT,
  latitude VARCHAR(50),
  longitude VARCHAR(50),
  reference1_name VARCHAR(150),
  reference1_phone VARCHAR(30),
  reference1_relation VARCHAR(50),
  reference2_name VARCHAR(150),
  reference2_phone VARCHAR(30),
  reference2_relation VARCHAR(50),
  face_match_score DECIMAL(5,2),
  face_match_status VARCHAR(50),
  face_match_confidence VARCHAR(50),
  face_match_details LONGTEXT,
  device_model VARCHAR(150),
  device_type VARCHAR(100),
  browser VARCHAR(150),
  ip_address VARCHAR(50),
  user_agent TEXT,
  status ENUM('ACTIVE', 'INACTIVE', 'BLOCKED') DEFAULT 'ACTIVE',
  last_login_at DATETIME,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_user_mobile (mobile_number),
  KEY idx_user_email (email),
  KEY idx_user_pan (pan_number)
) ENGINE=InnoDB;

-- ==========================================================
-- 3. LEADS TABLE (SUPREME MASTER TABLE FOR ALL PIPELINE FLOW)
-- All statuses change here first.
-- Rejected_by stores panel name + user name.
-- ==========================================================
CREATE TABLE leads (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_number VARCHAR(50) NOT NULL UNIQUE,
  application_no VARCHAR(100),
  lead_reference_no VARCHAR(100),
  user_id BIGINT UNSIGNED,
  name VARCHAR(150),
  mobile VARCHAR(30),
  email VARCHAR(191),
  pan_number VARCHAR(20),
  monthly_income DECIMAL(15,2),
  source VARCHAR(100) DEFAULT 'Website',
  campaign VARCHAR(150),
  source_reference VARCHAR(191),
  requested_amount DECIMAL(15,2),
  approved_amount DECIMAL(15,2),
  loan_purpose VARCHAR(255),
  existing_loan VARCHAR(50),
  cibil_score INT,
  face_match_score DECIMAL(5,2),
  face_match_status VARCHAR(50),
  face_match_confidence VARCHAR(50),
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
    'SENT_TO_CREDIT',
    'CREDIT_REVIEW',
    'CREDIT_PENDING',
    'CREDIT_IN_PROGRESS',
    'CREDIT_APPROVED',
    'CREDIT_REJECTED',
    'CREDIT_HOLD',
    'PROCEED_TO_CAM',
    'CAM_PENDING',
    'CAM_SAVED',
    'CAM_APPROVED',
    'SENT_TO_SANCTION',
    'SANCTION_PENDING',
    'SANCTION_APPROVED',
    'SANCTION_HOLD',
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
    'DISBURSAL_APPROVED',
    'DISBURSAL_HOLD',
    'DISBURSAL_REJECTED',
    'DISBURSED_AND_CLOSED',
    'FUNDS_TRANSFERRED',
    'ACTIVE',
    'REPAID',
    'CLOSED',
    'SETTLED',
    'REJECTED',
    'CANCELLED',
    'EXPIRED',
    'DROPPED',
    'DUPLICATE',
    'FRAUD',
    'DEFAULTED',
    'LEGAL_NOTICE_SENT',
    'HOLD',
    'PERMANENT_BAN'
  ) NOT NULL DEFAULT 'NEW_LEAD',
  assigned_to BIGINT UNSIGNED,
  branch_id INT UNSIGNED,
  branch_manager_id BIGINT UNSIGNED,
  current_stage VARCHAR(50) DEFAULT 'TELECALLER',
  credit_assigned_to VARCHAR(100),
  credit_manager_id VARCHAR(100),
  credit_assigned_at TIMESTAMP NULL,
  credit_status VARCHAR(50),
  sanction_assigned_to VARCHAR(100),
  sanction_manager_id VARCHAR(100),
  sanction_assigned_at TIMESTAMP NULL,
  sanction_status VARCHAR(50),
  reviewed_by VARCHAR(150),
  priority ENUM('LOW', 'MEDIUM', 'HIGH', 'URGENT') DEFAULT 'MEDIUM',
  rejected_by VARCHAR(255),
  rejection_reason TEXT,
  rejected_at DATETIME,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (assigned_to) REFERENCES panel_users(id) ON DELETE SET NULL,
  KEY idx_lead_status (status),
  KEY idx_lead_assigned (assigned_to, status),
  UNIQUE KEY uq_lead_mobile (mobile),
  UNIQUE KEY uq_lead_user_id (user_id)
) ENGINE=InnoDB;

-- ==========================================================
-- 3B. DELETED LEADS ARCHIVE (Historical audit backup for merged/deleted duplicate leads)
-- ==========================================================
CREATE TABLE IF NOT EXISTS deleted_leads_archive LIKE leads;

-- ==========================================================
-- 4. PANEL NOTES (Remarks & Notes with Panel Name + User Name)
-- ==========================================================
CREATE TABLE panel_notes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_id BIGINT UNSIGNED NOT NULL,
  panel_user_id BIGINT UNSIGNED,
  panel_name ENUM('ADMIN', 'TELECALLER', 'CREDIT', 'SANCTION', 'ACCOUNTS', 'ACCOUNTANT', 'COLLECTION', 'OPERATIONS', 'TEAM_LEADER', 'DISBURSAL', 'MIS') NOT NULL,
  user_name VARCHAR(150) NOT NULL,
  note TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
  FOREIGN KEY (panel_user_id) REFERENCES panel_users(id) ON DELETE SET NULL,
  KEY idx_panel_notes_lead (lead_id),
  KEY idx_panel_notes_panel (panel_name)
) ENGINE=InnoDB;

-- ==========================================================
-- 5. TELECALLER PANEL LOGS
-- ==========================================================
CREATE TABLE telecaller_panel_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_id BIGINT UNSIGNED NOT NULL,
  panel_user_id BIGINT UNSIGNED,
  user_name VARCHAR(150),
  action VARCHAR(100) NOT NULL,
  call_disposition VARCHAR(100),
  call_duration_seconds INT UNSIGNED DEFAULT 0,
  old_status VARCHAR(50),
  new_status VARCHAR(50),
  remarks TEXT,
  ip_address VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
  FOREIGN KEY (panel_user_id) REFERENCES panel_users(id) ON DELETE SET NULL,
  KEY idx_tc_logs_lead (lead_id),
  KEY idx_tc_logs_user (panel_user_id)
) ENGINE=InnoDB;

-- ==========================================================
-- 6. SANCTION PANEL LOGS (Sanction Team Desk)
-- ==========================================================
CREATE TABLE sanction_panel_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_id BIGINT UNSIGNED NOT NULL,
  panel_user_id BIGINT UNSIGNED,
  user_name VARCHAR(150),
  action VARCHAR(100) NOT NULL,
  sanctioned_amount DECIMAL(15,2),
  roi DECIMAL(5,2),
  tenure_days INT,
  old_status VARCHAR(50),
  new_status VARCHAR(50),
  remarks TEXT,
  ip_address VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
  FOREIGN KEY (panel_user_id) REFERENCES panel_users(id) ON DELETE SET NULL,
  KEY idx_sanction_logs_lead (lead_id),
  KEY idx_sanction_logs_user (panel_user_id)
) ENGINE=InnoDB;

-- ==========================================================
-- 7. CREDIT PANEL LOGS
-- ==========================================================
CREATE TABLE credit_panel_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_id BIGINT UNSIGNED NOT NULL,
  panel_user_id BIGINT UNSIGNED,
  user_name VARCHAR(150),
  action VARCHAR(100) NOT NULL,
  approved_amount DECIMAL(15,2),
  risk_grade VARCHAR(20),
  old_status VARCHAR(50),
  new_status VARCHAR(50),
  remarks TEXT,
  ip_address VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
  FOREIGN KEY (panel_user_id) REFERENCES panel_users(id) ON DELETE SET NULL,
  KEY idx_credit_logs_lead (lead_id),
  KEY idx_credit_logs_user (panel_user_id)
) ENGINE=InnoDB;

-- ==========================================================
-- 8. UNIFIED PANEL LOGS (Cross-Panel Activity Tracker)
-- ==========================================================
CREATE TABLE panel_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lead_id BIGINT UNSIGNED NOT NULL,
  panel_user_id BIGINT UNSIGNED,
  panel_name ENUM('ADMIN', 'TELECALLER', 'CREDIT', 'SANCTION', 'ACCOUNTS', 'ACCOUNTANT', 'COLLECTION', 'OPERATIONS', 'TEAM_LEADER', 'DISBURSAL', 'MIS') NOT NULL,
  user_name VARCHAR(150),
  action VARCHAR(100) NOT NULL,
  old_status VARCHAR(50),
  new_status VARCHAR(50),
  remarks TEXT,
  details JSON,
  ip_address VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
  FOREIGN KEY (panel_user_id) REFERENCES panel_users(id) ON DELETE SET NULL,
  KEY idx_panel_logs_lead (lead_id),
  KEY idx_panel_logs_panel (panel_name)
) ENGINE=InnoDB;

-- ==========================================================
-- 9. LOANS TABLE (Active / Disbursed Loans - No UUID)
-- ==========================================================
CREATE TABLE loans (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_account_number VARCHAR(50) NOT NULL UNIQUE,
  lead_id BIGINT UNSIGNED UNIQUE,
  user_id BIGINT UNSIGNED NOT NULL,
  principal_amount DECIMAL(15,2) NOT NULL,
  interest_amount DECIMAL(15,2) DEFAULT 0,
  fees_amount DECIMAL(15,2) DEFAULT 0,
  total_payable DECIMAL(15,2) NOT NULL,
  tenure_days INT UNSIGNED NOT NULL,
  interest_rate DECIMAL(8,4),
  disbursement_date DATE,
  maturity_date DATE,
  status ENUM('PENDING', 'ACTIVE', 'OVERDUE', 'CLOSED', 'WRITTEN_OFF', 'CANCELLED') DEFAULT 'PENDING',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  KEY idx_loan_status (status),
  KEY idx_loan_user (user_id)
) ENGINE=InnoDB;

-- ==========================================================
-- 10. PAYMENTS TABLE (Loan Repayments / Collections)
-- ==========================================================
CREATE TABLE payments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  loan_id BIGINT UNSIGNED NOT NULL,
  lead_id BIGINT UNSIGNED,
  amount DECIMAL(15,2) NOT NULL,
  payment_method ENUM('UPI', 'BANK_TRANSFER', 'CASH', 'CARD', 'NACH', 'OTHER') NOT NULL,
  transaction_reference VARCHAR(191),
  payment_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status ENUM('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED') DEFAULT 'PENDING',
  remarks VARCHAR(500),
  created_by BIGINT UNSIGNED,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (loan_id) REFERENCES loans(id) ON DELETE CASCADE,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES panel_users(id) ON DELETE SET NULL,
  KEY idx_payment_loan (loan_id, payment_date)
) ENGINE=InnoDB;



-- ==========================================================
-- 13. AUDIT LOGS
-- ==========================================================
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50),
  entity_id BIGINT UNSIGNED,
  details LONGTEXT,
  ip_address VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ==========================================================
-- 14. API RATE CARD (Per-call billing rates & GST)
-- ==========================================================
CREATE TABLE IF NOT EXISTS api_rate_card (
  id INT AUTO_INCREMENT PRIMARY KEY,
  api_name VARCHAR(150) NOT NULL UNIQUE,
  api_category VARCHAR(100) NOT NULL,
  module_stage VARCHAR(50) NOT NULL,
  service_provider VARCHAR(100) NOT NULL,
  base_cost_inr DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  gst_pct DECIMAL(5,2) NOT NULL DEFAULT 18.00,
  default_cost_inr DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  is_active TINYINT(1) DEFAULT 1,
  description VARCHAR(255),
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ==========================================================
-- 15. API LOGS (Centralized External API Call Ledger)
-- ==========================================================
CREATE TABLE IF NOT EXISTS api_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  request_id VARCHAR(150) NOT NULL UNIQUE,
  module_stage ENUM('ONBOARDING','TELECALLER','CREDIT','SANCTION','ACCOUNTANT','SYSTEM') NOT NULL DEFAULT 'ONBOARDING',
  api_category VARCHAR(100) NOT NULL,
  api_name VARCHAR(150) NOT NULL,
  service_provider VARCHAR(100) NOT NULL DEFAULT 'Bharat API Cloud',
  user_id INT,
  lead_id VARCHAR(100),
  application_id INT,
  caller_name VARCHAR(150) NOT NULL DEFAULT 'System',
  caller_role VARCHAR(50) NOT NULL DEFAULT 'SYSTEM',
  caller_ip VARCHAR(50) DEFAULT '127.0.0.1',
  http_method VARCHAR(10) DEFAULT 'POST',
  endpoint_url VARCHAR(255),
  request_payload LONGTEXT,
  response_payload LONGTEXT,
  response_status_code INT DEFAULT 200,
  status ENUM('SUCCESS','FAILED','TIMEOUT','ERROR') NOT NULL DEFAULT 'SUCCESS',
  error_message TEXT,
  base_cost DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  unit_cost DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  execution_time_ms INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_apilogs_stage (module_stage),
  KEY idx_apilogs_name (api_name),
  KEY idx_apilogs_user (user_id),
  KEY idx_apilogs_status (status),
  KEY idx_apilogs_created (created_at)
) ENGINE=InnoDB;

-- ==========================================================
-- 16. BUREAU CONTACTS (Extracted & Sanitized Contact Numbers)
-- ==========================================================
CREATE TABLE IF NOT EXISTS bureau_contacts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  lead_id BIGINT UNSIGNED NULL,
  bureau ENUM('CIBIL', 'CRIF', 'EXPERIAN') NOT NULL,
  phone_number VARCHAR(30) NOT NULL,
  raw_phone VARCHAR(50) NULL,
  phone_type VARCHAR(50) NULL DEFAULT 'MOBILE',
  source_institution VARCHAR(255) NULL,
  reported_date VARCHAR(50) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_bc_user_id (user_id),
  KEY idx_bc_lead_id (lead_id),
  KEY idx_bc_phone (phone_number),
  KEY idx_bc_bureau (bureau),
  KEY idx_bc_user_phone (user_id, phone_number),
  KEY idx_bc_lead_phone (lead_id, phone_number)
) ENGINE=InnoDB;

-- ==========================================================
-- 17. BUREAU ADDRESSES (Extracted & Sanitized Past Addresses)
-- ==========================================================
CREATE TABLE IF NOT EXISTS bureau_addresses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  lead_id BIGINT UNSIGNED NULL,
  bureau ENUM('CIBIL', 'CRIF', 'EXPERIAN') NOT NULL,
  address_line TEXT NOT NULL,
  normalized_address TEXT NULL,
  address_hash VARCHAR(64) NULL,
  category VARCHAR(100) NULL DEFAULT 'RESIDENCE',
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  pincode VARCHAR(20) NULL,
  source_institution VARCHAR(255) NULL,
  reported_date VARCHAR(50) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ba_user_id (user_id),
  KEY idx_ba_lead_id (lead_id),
  KEY idx_ba_pincode (pincode),
  KEY idx_ba_hash (address_hash),
  KEY idx_ba_bureau (bureau),
  KEY idx_ba_user_hash (user_id, address_hash),
  KEY idx_ba_lead_hash (lead_id, address_hash)
) ENGINE=InnoDB;

-- ==========================================================
-- SEED INITIAL PANEL USERS
-- ==========================================================
-- Default password: Admin@123 (bcrypt hash)
INSERT INTO panel_users (id, name, email, phone, password_hash, role, status) VALUES
(1, 'Super Admin', 'admin@friendlysalary.com', '9876543210', '$2a$10$XptmGgH7rX1w2b3c4d5e6.abcdefghijklmnopqrstuvwxyz123456', 'ADMIN', 'ACTIVE'),
(2, 'Primary Telecaller', 'telecaller@friendlysalary.com', '9876543211', '$2a$10$XptmGgH7rX1w2b3c4d5e6.abcdefghijklmnopqrstuvwxyz123456', 'TELECALLER', 'ACTIVE'),
(3, 'Credit Officer', 'credit@friendlysalary.com', '9876543212', '$2a$10$XptmGgH7rX1w2b3c4d5e6.abcdefghijklmnopqrstuvwxyz123456', 'CREDIT', 'ACTIVE'),
(4, 'Sanction Officer', 'sanction@friendlysalary.com', '9876543213', '$2a$10$XptmGgH7rX1w2b3c4d5e6.abcdefghijklmnopqrstuvwxyz123456', 'SANCTION', 'ACTIVE'),
(5, 'Accounts Officer', 'accounts@friendlysalary.com', '9876543214', '$2a$10$XptmGgH7rX1w2b3c4d5e6.abcdefghijklmnopqrstuvwxyz123456', 'ACCOUNTS', 'ACTIVE')
ON DUPLICATE KEY UPDATE name=VALUES(name);


