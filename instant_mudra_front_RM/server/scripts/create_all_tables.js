const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config();

async function createAllTables() {
  console.log('Connecting to database:', {
    host: process.env.DB_HOST || '127.0.0.1',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    database: process.env.DB_NAME || 'instant_mudra_db'
  });

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'instant_mudra_db',
    multipleStatements: true
  });

  console.log('Connected successfully! Creating all tables...');

  const schemaStatements = `
    SET FOREIGN_KEY_CHECKS=0;

    -- 1. Roles & Permissions
    CREATE TABLE IF NOT EXISTS roles (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(50) NOT NULL UNIQUE,
      description VARCHAR(255),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS permissions (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL UNIQUE,
      description VARCHAR(255),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS role_permissions (
      role_id BIGINT UNSIGNED NOT NULL,
      permission_id BIGINT UNSIGNED NOT NULL,
      PRIMARY KEY (role_id, permission_id)
    ) ENGINE=InnoDB;

    -- 2. Users Table
    CREATE TABLE IF NOT EXISTS users (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      uuid CHAR(36) NOT NULL UNIQUE,
      role_id BIGINT UNSIGNED DEFAULT 3,
      employee_code VARCHAR(50) UNIQUE,
      name VARCHAR(150),
      mobile_number VARCHAR(30) UNIQUE,
      email VARCHAR(191) UNIQUE,
      phone VARCHAR(30),
      password_hash VARCHAR(255),
      lead_number VARCHAR(50),
      application_number VARCHAR(50),
      lead_source VARCHAR(100) DEFAULT 'Website',
      telecaller_id BIGINT UNSIGNED,
      referral_code VARCHAR(50),
      mobile_prefill_data LONGTEXT,
      telecaller_stage VARCHAR(100),
      status ENUM('ACTIVE','INACTIVE','SUSPENDED') DEFAULT 'ACTIVE',
      last_login_at DATETIME,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_user_mobile (mobile_number),
      KEY idx_user_email (email)
    ) ENGINE=InnoDB;

    -- 3. User Profiles
    CREATE TABLE IF NOT EXISTS user_profiles (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL UNIQUE,
      full_name VARCHAR(150),
      father_name VARCHAR(150),
      mother_name VARCHAR(150),
      dob VARCHAR(30),
      gender VARCHAR(20),
      marital_status VARCHAR(50),
      religion VARCHAR(50) DEFAULT 'Hindu',
      education VARCHAR(100),
      address_type VARCHAR(50) DEFAULT 'own',
      address VARCHAR(500),
      city VARCHAR(100),
      state VARCHAR(100),
      pincode VARCHAR(20),
      rent_amount DECIMAL(15,2) DEFAULT 0,
      personal_email VARCHAR(191),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    -- 4. PAN Card Details
    CREATE TABLE IF NOT EXISTS pan_card_details (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL UNIQUE,
      pan_number VARCHAR(20) NOT NULL,
      pan_name VARCHAR(150),
      is_verified TINYINT(1) DEFAULT 1,
      api_response LONGTEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      KEY idx_pan (pan_number)
    ) ENGINE=InnoDB;

    -- 5. Aadhaar Card Details
    CREATE TABLE IF NOT EXISTS aadhaar_card_details (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL UNIQUE,
      aadhaar_number VARCHAR(20) NOT NULL,
      is_verified TINYINT(1) DEFAULT 1,
      api_response LONGTEXT,
      client_id VARCHAR(100),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      KEY idx_aadhaar (aadhaar_number)
    ) ENGINE=InnoDB;

    -- 6. Employment Details
    CREATE TABLE IF NOT EXISTS employment_details (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL UNIQUE,
      company_name VARCHAR(191),
      company_type VARCHAR(100) DEFAULT 'Private company',
      industry VARCHAR(100) DEFAULT 'Information technology',
      role VARCHAR(100),
      monthly_income DECIMAL(15,2) DEFAULT 0,
      official_email VARCHAR(191),
      work_address VARCHAR(500),
      work_pincode VARCHAR(20),
      work_city VARCHAR(100),
      work_state VARCHAR(100),
      experience_years VARCHAR(50),
      salary_date VARCHAR(50) DEFAULT '1st of every month',
      employment_type VARCHAR(50) DEFAULT 'salaried',
      corporate_email_status VARCHAR(50),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    -- 7. Bank Details
    CREATE TABLE IF NOT EXISTS bank_details (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL UNIQUE,
      account_type VARCHAR(50) DEFAULT 'Savings',
      is_salary_account TINYINT(1) DEFAULT 1,
      account_holder_name VARCHAR(150),
      bank_name VARCHAR(150),
      account_number VARCHAR(50),
      ifsc_code VARCHAR(30),
      branch_name VARCHAR(150),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    -- 8. References Details
    CREATE TABLE IF NOT EXISTS references_details (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      reference_name VARCHAR(150) NOT NULL,
      mobile_number VARCHAR(30) NOT NULL,
      relationship VARCHAR(100) NOT NULL,
      dob VARCHAR(30),
      age INT,
      gender VARCHAR(20),
      pan VARCHAR(20),
      email VARCHAR(191),
      selected_address VARCHAR(500),
      api_response LONGTEXT,
      http_response_code VARCHAR(20),
      client_ref_num VARCHAR(100),
      request_id VARCHAR(100),
      result_code VARCHAR(20),
      message VARCHAR(255),
      result LONGTEXT,
      idspay_message VARCHAR(255),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      KEY idx_ref_user (user_id)
    ) ENGINE=InnoDB;

    -- 9. Customer Documents
    CREATE TABLE IF NOT EXISTS customer_documents (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED,
      customer_id BIGINT UNSIGNED,
      application_id BIGINT UNSIGNED,
      doc_type VARCHAR(100) NOT NULL,
      file_name VARCHAR(255) NOT NULL,
      file_path VARCHAR(500) NOT NULL,
      original_name VARCHAR(255),
      mime_type VARCHAR(100),
      file_size BIGINT,
      uploaded_by VARCHAR(100) DEFAULT 'Customer',
      status VARCHAR(50) DEFAULT 'PENDING',
      is_verified TINYINT(1) DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_doc_user (user_id)
    ) ENGINE=InnoDB;

    -- 10. KYC Documents (Selfie)
    CREATE TABLE IF NOT EXISTS kyc_documents (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL UNIQUE,
      selfie_path VARCHAR(500) NOT NULL,
      face_match_percentage DECIMAL(5,2),
      face_match_status VARCHAR(50),
      face_match_confidence VARCHAR(50),
      face_match_details LONGTEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    -- 11. OTP Requests
    CREATE TABLE IF NOT EXISTS otp_requests (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      mobile_number VARCHAR(30) NOT NULL UNIQUE,
      otp VARCHAR(10) NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      KEY idx_otp_mobile (mobile_number)
    ) ENGINE=InnoDB;

    -- 12. Browser Info
    CREATE TABLE IF NOT EXISTS browser_info (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL UNIQUE,
      ip_address VARCHAR(50),
      browser_info VARCHAR(255),
      device_type VARCHAR(50),
      device_model VARCHAR(100),
      latitude DECIMAL(10,7),
      longitude DECIMAL(10,7),
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    -- 13. UAN Details
    CREATE TABLE IF NOT EXISTS uan_details (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL UNIQUE,
      uan VARCHAR(50),
      employer_name VARCHAR(191),
      raw_response LONGTEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    -- 14. Customers
    CREATE TABLE IF NOT EXISTS customers (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      uuid CHAR(36) NOT NULL UNIQUE,
      customer_code VARCHAR(50) UNIQUE,
      name VARCHAR(150),
      first_name VARCHAR(100),
      middle_name VARCHAR(100),
      last_name VARCHAR(100),
      mobile VARCHAR(30) NOT NULL UNIQUE,
      phone VARCHAR(30),
      alternate_mobile VARCHAR(30),
      email VARCHAR(191),
      date_of_birth DATE,
      gender ENUM('MALE','FEMALE','OTHER','NOT_SPECIFIED') DEFAULT 'NOT_SPECIFIED',
      pan_number VARCHAR(20),
      aadhaar_last4 CHAR(4),
      employment_type VARCHAR(50),
      employer_name VARCHAR(191),
      monthly_income DECIMAL(15,2),
      loan_amount DECIMAL(15,2) DEFAULT 0,
      status ENUM('ACTIVE','INACTIVE','BLOCKED') DEFAULT 'ACTIVE',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_customer_pan (pan_number)
    ) ENGINE=InnoDB;

    -- 15. Customer Addresses
    CREATE TABLE IF NOT EXISTS customer_addresses (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      customer_id BIGINT UNSIGNED NOT NULL,
      address_type ENUM('CURRENT','PERMANENT','OFFICE','OTHER') NOT NULL DEFAULT 'CURRENT',
      address_line1 VARCHAR(255) NOT NULL,
      address_line2 VARCHAR(255),
      landmark VARCHAR(191),
      city VARCHAR(100),
      state VARCHAR(100),
      pincode VARCHAR(20),
      country VARCHAR(100) DEFAULT 'India',
      is_primary TINYINT(1) DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
      KEY idx_address_customer (customer_id)
    ) ENGINE=InnoDB;

    -- 16. Customer Contacts
    CREATE TABLE IF NOT EXISTS customer_contacts (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      customer_id BIGINT UNSIGNED NOT NULL,
      contact_type ENUM('REFERENCE','FAMILY','FRIEND','EMPLOYER','OTHER') NOT NULL DEFAULT 'REFERENCE',
      name VARCHAR(150) NOT NULL,
      relationship VARCHAR(100),
      phone VARCHAR(30),
      email VARCHAR(191),
      address VARCHAR(500),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
      KEY idx_contact_customer (customer_id)
    ) ENGINE=InnoDB;

    -- 17. Leads
    CREATE TABLE IF NOT EXISTS leads (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED UNIQUE,
      uuid CHAR(36),
      lead_id VARCHAR(50),
      lead_number VARCHAR(50),
      name VARCHAR(150),
      mobile VARCHAR(30),
      customer_id BIGINT UNSIGNED,
      source VARCHAR(100) DEFAULT 'Website',
      campaign VARCHAR(150),
      source_reference VARCHAR(191),
      loan_applied DECIMAL(15,2),
      loan_purpose VARCHAR(255),
      existing_loan VARCHAR(50),
      requested_amount DECIMAL(15,2),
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
      assigned_to BIGINT UNSIGNED,
      priority ENUM('LOW','MEDIUM','HIGH','URGENT') DEFAULT 'MEDIUM',
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_lead_status (status),
      KEY idx_lead_user (user_id)
    ) ENGINE=InnoDB;

    -- 18. Applications
    CREATE TABLE IF NOT EXISTS applications (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED,
      uuid CHAR(36),
      application_number VARCHAR(50),
      lead_id BIGINT UNSIGNED,
      customer_id BIGINT UNSIGNED,
      loan_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
      approved_amount DECIMAL(15,2),
      loan_purpose VARCHAR(255),
      existing_loan TINYINT(1) DEFAULT 0,
      requested_tenure_days INT UNSIGNED DEFAULT 30,
      approved_tenure_days INT UNSIGNED DEFAULT 30,
      requested_interest_rate DECIMAL(8,4) DEFAULT 1.0000,
      approved_interest_rate DECIMAL(8,4) DEFAULT 1.0000,
      status VARCHAR(50) DEFAULT 'pending',
      current_status VARCHAR(50) DEFAULT 'NEW',
      priority ENUM('LOW','MEDIUM','HIGH','URGENT') DEFAULT 'MEDIUM',
      rejection_reason VARCHAR(500),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_app_user (user_id),
      KEY idx_app_status (status)
    ) ENGINE=InnoDB;

    -- 19. Application Logs & History
    CREATE TABLE IF NOT EXISTS application_status_history (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      application_id BIGINT UNSIGNED NOT NULL,
      from_status VARCHAR(50),
      to_status VARCHAR(50) NOT NULL,
      changed_by BIGINT UNSIGNED,
      remarks TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS application_assignments (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      application_id BIGINT UNSIGNED NOT NULL,
      department ENUM('TELLECALLER','FCU','CREDIT','COLLECTION','ADMIN') NOT NULL,
      assigned_to BIGINT UNSIGNED,
      assigned_by BIGINT UNSIGNED,
      assigned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      unassigned_at DATETIME,
      reason VARCHAR(500),
      FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS application_notes (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      application_id BIGINT UNSIGNED NOT NULL,
      user_id BIGINT UNSIGNED,
      department VARCHAR(50),
      note TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS application_logs (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED,
      telecaller_id BIGINT UNSIGNED,
      application_id BIGINT UNSIGNED,
      action VARCHAR(100) NOT NULL,
      status VARCHAR(50),
      details TEXT,
      performed_by_role VARCHAR(50) DEFAULT 'CUSTOMER',
      performed_by_name VARCHAR(150) DEFAULT 'Customer',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      KEY idx_log_user (user_id)
    ) ENGINE=InnoDB;

    -- 20. Telecallers & Workflows
    CREATE TABLE IF NOT EXISTS telecallers (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      email VARCHAR(191) NOT NULL UNIQUE,
      phone VARCHAR(30),
      password_hash VARCHAR(255) NOT NULL,
      secure_pin VARCHAR(50) NOT NULL DEFAULT '1234',
      referral_code VARCHAR(50) UNIQUE,
      status ENUM('ACTIVE','INACTIVE','SUSPENDED') DEFAULT 'ACTIVE',
      account_status VARCHAR(50) DEFAULT 'active',
      current_status VARCHAR(50) DEFAULT 'OFFLINE',
      current_session_id VARCHAR(100),
      last_login DATETIME,
      last_logout DATETIME,
      last_active DATETIME,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS telecaller_sessions (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      telecaller_id BIGINT UNSIGNED NOT NULL,
      session_token VARCHAR(255),
      session_id VARCHAR(100) UNIQUE,
      ip_address VARCHAR(50),
      user_agent VARCHAR(255),
      login_time DATETIME DEFAULT CURRENT_TIMESTAMP,
      logout_time DATETIME,
      last_active DATETIME DEFAULT CURRENT_TIMESTAMP,
      duration_seconds INT DEFAULT 0,
      is_active TINYINT(1) DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (telecaller_id) REFERENCES telecallers(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS telecaller_activity_logs (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      telecaller_id BIGINT UNSIGNED NOT NULL,
      session_id VARCHAR(100),
      activity_type VARCHAR(100),
      action_type VARCHAR(100),
      metadata LONGTEXT,
      ip_address VARCHAR(50),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (telecaller_id) REFERENCES telecallers(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS telecaller_attendance (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      telecaller_id BIGINT UNSIGNED NOT NULL,
      date DATE NOT NULL,
      status VARCHAR(50) DEFAULT 'PRESENT',
      check_in_time DATETIME,
      check_out_time DATETIME,
      total_working_hours DECIMAL(5,2) DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (telecaller_id) REFERENCES telecallers(id) ON DELETE CASCADE,
      UNIQUE KEY uq_tc_date (telecaller_id, date)
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS telecaller_target_settings (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      telecaller_id BIGINT UNSIGNED NOT NULL UNIQUE,
      daily_call_target INT DEFAULT 50,
      daily_lead_target INT DEFAULT 10,
      monthly_disbursal_target DECIMAL(15,2) DEFAULT 500000,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (telecaller_id) REFERENCES telecallers(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS tellecaller_cases (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      application_id BIGINT UNSIGNED NOT NULL UNIQUE,
      assigned_to BIGINT UNSIGNED,
      status ENUM('PENDING','IN_PROGRESS','COMPLETED','FAILED','CANCELLED') DEFAULT 'PENDING',
      call_attempts INT UNSIGNED DEFAULT 0,
      connected TINYINT(1) DEFAULT 0,
      call_disposition VARCHAR(100),
      remarks TEXT,
      next_followup_at DATETIME,
      started_at DATETIME,
      completed_at DATETIME,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS call_logs (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      application_id BIGINT UNSIGNED NOT NULL,
      agent_id BIGINT UNSIGNED,
      call_started_at DATETIME,
      call_ended_at DATETIME,
      duration_seconds INT UNSIGNED,
      disposition VARCHAR(100),
      remarks TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS followups (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      application_id BIGINT UNSIGNED NOT NULL,
      assigned_to BIGINT UNSIGNED,
      followup_type VARCHAR(50),
      scheduled_at DATETIME NOT NULL,
      completed_at DATETIME,
      status ENUM('PENDING','COMPLETED','MISSED','CANCELLED') DEFAULT 'PENDING',
      remarks TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS fcu_cases (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      application_id BIGINT UNSIGNED NOT NULL UNIQUE,
      assigned_to BIGINT UNSIGNED,
      status ENUM('PENDING','IN_PROGRESS','COMPLETED','FAILED','CANCELLED') DEFAULT 'PENDING',
      remarks TEXT,
      started_at DATETIME,
      completed_at DATETIME,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (application_id) REFERENCES applications(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;

    -- 21. Loans & Repayments
    CREATE TABLE IF NOT EXISTS loans (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      application_id BIGINT UNSIGNED,
      customer_id BIGINT UNSIGNED,
      user_id BIGINT UNSIGNED,
      loan_account_number VARCHAR(50) UNIQUE,
      principal_amount DECIMAL(15,2) NOT NULL,
      disbursed_amount DECIMAL(15,2),
      interest_rate DECIMAL(8,4) DEFAULT 1.0000,
      tenure_days INT UNSIGNED DEFAULT 30,
      status VARCHAR(50) DEFAULT 'ACTIVE',
      disbursed_at DATETIME,
      due_date DATE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS loan_repayments (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED,
      application_id BIGINT UNSIGNED,
      loan_id VARCHAR(50),
      order_id VARCHAR(100) UNIQUE,
      payment_id VARCHAR(100),
      amount DECIMAL(15,2) NOT NULL,
      payment_method VARCHAR(50),
      status VARCHAR(50) DEFAULT 'SUCCESS',
      payment_gateway VARCHAR(50) DEFAULT 'Cashfree',
      raw_response LONGTEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS payments (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      loan_id BIGINT UNSIGNED,
      application_id BIGINT UNSIGNED,
      user_id BIGINT UNSIGNED,
      amount DECIMAL(15,2) NOT NULL,
      payment_date DATETIME DEFAULT CURRENT_TIMESTAMP,
      payment_mode VARCHAR(50) DEFAULT 'ONLINE',
      transaction_reference VARCHAR(100),
      status VARCHAR(50) DEFAULT 'SUCCESS',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB;

    -- 22. DSA System
    CREATE TABLE IF NOT EXISTS dsa_users (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      email VARCHAR(191) UNIQUE,
      phone VARCHAR(30) UNIQUE,
      dsa_code VARCHAR(50) UNIQUE,
      agent_code VARCHAR(50) UNIQUE,
      status VARCHAR(50) DEFAULT 'ACTIVE',
      password_hash VARCHAR(255),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS dsa_partners (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      email VARCHAR(191) UNIQUE,
      phone VARCHAR(30),
      partner_code VARCHAR(50) UNIQUE,
      commission_rate DECIMAL(5,2) DEFAULT 2.00,
      status VARCHAR(50) DEFAULT 'ACTIVE',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB;

    CREATE TABLE IF NOT EXISTS dsa_lead_assignments (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      dsa_id BIGINT UNSIGNED NOT NULL,
      lead_id BIGINT UNSIGNED NOT NULL,
      assigned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      status VARCHAR(50) DEFAULT 'ASSIGNED'
    ) ENGINE=InnoDB;

    -- 23. Audit Logs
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

    -- 24. Bureau Contacts (Extracted Past Contact Numbers)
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

    -- 25. Bureau Addresses (Extracted Past Addresses)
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

    SET FOREIGN_KEY_CHECKS=1;
  `;

  await connection.query(schemaStatements);
  console.log('✅ Schema tables executed successfully!');

  // Seed default roles if empty
  const [roleCount] = await connection.query('SELECT COUNT(*) as count FROM roles');
  if (roleCount[0].count === 0) {
    await connection.query(`
      INSERT INTO roles (id, name, description) VALUES
      (1, 'ADMIN', 'Super Administrator with full access'),
      (2, 'TELECALLER', 'Telecaller agent for lead handling'),
      (3, 'CUSTOMER', 'End-user loan applicant'),
      (4, 'FCU', 'Fraud Control Unit agent'),
      (5, 'CREDIT_OFFICER', 'Credit underwriting officer')
    `);
    console.log('✅ Seeded default roles.');
  }

  // Seed default Telecaller if empty
  const [tcCount] = await connection.query('SELECT COUNT(*) as count FROM telecallers');
  if (tcCount[0].count === 0) {
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('Admin@123', 10);
    await connection.query(`
      INSERT INTO telecallers (id, name, email, phone, password_hash, secure_pin, referral_code, status, account_status, current_status) VALUES
      (1, 'Admin Telecaller', 'admin@friendlysalary.com', '9217859989', '${hash}', '1234', 'FS100', 'ACTIVE', 'active', 'ONLINE')
    `);
    console.log('✅ Seeded initial telecaller user.');
  }

  // List all tables created in database
  const [tables] = await connection.query('SHOW TABLES');
  console.log('\n==============================================');
  console.log(`Total Tables Created: ${tables.length}`);
  console.log('==============================================');
  tables.forEach((t) => {
    const tableName = Object.values(t)[0];
    console.log(` - ${tableName}`);
  });

  await connection.end();
  console.log('\n✅ All database tables created and verified successfully!');
}

createAllTables().catch((err) => {
  console.error('Migration error:', err);
  process.exit(1);
});
