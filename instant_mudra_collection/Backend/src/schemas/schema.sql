-- ==============================================================================
-- Friendly Salary CRM - Comprehensive Database Schema Architecture
-- Database Name: friendly_salary_db
-- Generated from Live MySQL Database Engine: InnoDB | Charset: utf8mb4
-- Total Tables Documented: 45
-- ==============================================================================

SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET time_zone = "+05:30";


-- ==============================================================================
-- 1. COLLECTION & RECOVERY MANAGEMENT MODULE
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- Table: `collection_manager_logs`
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `collection_manager_logs` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `manager_id` int(11) DEFAULT NULL,
  `manager_name` varchar(150) NOT NULL,
  `manager_email` varchar(150) DEFAULT NULL,
  `action_type` varchar(100) NOT NULL,
  `loan_id` varchar(100) DEFAULT NULL,
  `borrower_name` varchar(150) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `details_json` longtext DEFAULT NULL,
  `ip_address` varchar(100) DEFAULT NULL,
  `user_agent` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_cm_logs_manager_id` (`manager_id`),
  KEY `idx_cm_logs_action_type` (`action_type`),
  KEY `idx_cm_logs_loan_id` (`loan_id`),
  KEY `idx_cm_logs_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `collection_team_logs`
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `collection_team_logs` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `team_member_id` int(11) DEFAULT NULL,
  `member_name` varchar(150) NOT NULL,
  `member_email` varchar(150) DEFAULT NULL,
  `action_type` varchar(100) NOT NULL,
  `loan_id` varchar(100) DEFAULT NULL,
  `borrower_name` varchar(150) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `details_json` longtext DEFAULT NULL,
  `ip_address` varchar(100) DEFAULT NULL,
  `user_agent` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_ct_logs_member_id` (`team_member_id`),
  KEY `idx_ct_logs_action_type` (`action_type`),
  KEY `idx_ct_logs_loan_id` (`loan_id`),
  KEY `idx_ct_logs_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `collection_officers` (Live DB records: 1)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `collection_officers` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `email` varchar(100) NOT NULL,
  `password` varchar(255) NOT NULL,
  `phone` varchar(20) DEFAULT NULL,
  `status` enum('active','inactive') DEFAULT 'active',
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- ------------------------------------------------------------------------------
-- Table: `collection_team_panel` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `collection_team_panel` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `team_member_id` varchar(100) DEFAULT NULL,
  `name` varchar(255) NOT NULL,
  `email` varchar(255) NOT NULL,
  `password` varchar(255) NOT NULL,
  `phone` varchar(50) DEFAULT NULL,
  `role` varchar(100) NOT NULL DEFAULT 'Collection Executive',
  `assigned_bucket` varchar(100) NOT NULL DEFAULT 'All Buckets',
  `daily_calling_target` int(11) NOT NULL DEFAULT 50,
  `monthly_target_amount` decimal(15,2) NOT NULL DEFAULT 500000.00,
  `status` enum('active','inactive') NOT NULL DEFAULT 'active',
  `avatar_initials` varchar(10) DEFAULT NULL,
  `last_login` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `team_member_id` (`team_member_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- ------------------------------------------------------------------------------
-- Table: `emi_reminder_logs` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `emi_reminder_logs` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `loan_id` varchar(100) NOT NULL,
  `installment_id` varchar(100) DEFAULT NULL,
  `borrower_name` varchar(150) DEFAULT NULL,
  `borrower_phone` varchar(50) DEFAULT NULL,
  `borrower_email` varchar(150) DEFAULT NULL,
  `emi_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `due_date` varchar(50) NOT NULL,
  `days_remaining` int(11) NOT NULL,
  `reminder_date` date NOT NULL,
  `reminder_sequence` int(11) NOT NULL,
  `channel` varchar(50) NOT NULL DEFAULT 'sms',
  `status` enum('SCHEDULED','SENT','FAILED','SKIPPED') NOT NULL DEFAULT 'SENT',
  `message_payload` text DEFAULT NULL,
  `response_payload` text DEFAULT NULL,
  `sent_at` datetime NOT NULL DEFAULT current_timestamp(),
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uniq_loan_rem_date_seq` (`loan_id`,`reminder_date`,`reminder_sequence`),
  KEY `idx_loan_date` (`loan_id`,`reminder_date`),
  KEY `idx_status_sent` (`status`,`sent_at`),
  KEY `idx_rem_date` (`reminder_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;


-- ==============================================================================
-- 2. LOANS, REPAYMENTS & PAYMENT GATEWAY
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- Table: `loan_repayments` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `loan_repayments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `application_id` bigint(20) unsigned DEFAULT NULL,
  `loan_id` varchar(50) DEFAULT NULL,
  `order_id` varchar(100) DEFAULT NULL,
  `payment_id` varchar(100) DEFAULT NULL,
  `amount` decimal(15,2) NOT NULL,
  `payment_method` varchar(50) DEFAULT NULL,
  `status` varchar(50) DEFAULT 'SUCCESS',
  `payment_gateway` varchar(50) DEFAULT 'Cashfree',
  `raw_response` longtext DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `order_id` (`order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `customer_repayments` (Manual payment receipts & screenshots before Accounts verification)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `customer_repayments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `loan_id` varchar(50) NOT NULL,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `borrower_name` varchar(150) DEFAULT NULL,
  `borrower_phone` varchar(30) DEFAULT NULL,
  `amount` decimal(15,2) NOT NULL,
  `payment_mode` varchar(50) DEFAULT 'UPI',
  `utr_number` varchar(100) DEFAULT NULL,
  `screenshot_url` varchar(500) NOT NULL,
  `screenshot_filename` varchar(255) DEFAULT NULL,
  `uploaded_by` varchar(100) NOT NULL,
  `uploader_role` varchar(50) DEFAULT 'Collection Officer',
  `status` enum('PENDING_ACCOUNTS_VERIFICATION','VERIFIED_BY_ACCOUNTS','REJECTED') DEFAULT 'PENDING_ACCOUNTS_VERIFICATION',
  `verified_by` varchar(100) DEFAULT NULL,
  `verified_at` datetime DEFAULT NULL,
  `accounts_remarks` text DEFAULT NULL,
  `collector_notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_cr_loan_id` (`loan_id`),
  KEY `idx_cr_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ==============================================================================
-- 3. LEADS & APPLICATION WORKFLOW
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- Table: `leads` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `leads` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `uuid` char(36) DEFAULT NULL,
  `lead_id` varchar(50) DEFAULT NULL,
  `lead_number` varchar(50) DEFAULT NULL,
  `name` varchar(150) DEFAULT NULL,
  `mobile` varchar(30) DEFAULT NULL,
  `customer_id` bigint(20) unsigned DEFAULT NULL,
  `source` varchar(100) DEFAULT 'Website',
  `campaign` varchar(150) DEFAULT NULL,
  `source_reference` varchar(191) DEFAULT NULL,
  `loan_applied` decimal(15,2) DEFAULT NULL,
  `loan_purpose` varchar(255) DEFAULT NULL,
  `existing_loan` varchar(50) DEFAULT NULL,
  `requested_amount` decimal(15,2) DEFAULT NULL,
  `status` varchar(50) DEFAULT 'New Lead',
  `lead_status` varchar(50) DEFAULT 'NEW',
  `assigned_to` bigint(20) unsigned DEFAULT NULL,
  `credit_assigned_to` bigint(20) unsigned DEFAULT NULL,
  `branch_id` bigint(20) unsigned DEFAULT 1,
  `current_stage` varchar(50) DEFAULT 'NEW',
  `priority` enum('LOW','MEDIUM','HIGH','URGENT') DEFAULT 'MEDIUM',
  `notes` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_id` (`user_id`),
  KEY `idx_lead_status` (`status`),
  KEY `idx_lead_user` (`user_id`),
  KEY `idx_leads_branch_status` (`branch_id`, `status`),
  KEY `idx_leads_branch_created` (`branch_id`, `created_at`),
  KEY `idx_leads_credit_assigned` (`credit_assigned_to`, `status`),
  KEY `idx_leads_assigned_status` (`assigned_to`, `status`),
  KEY `idx_leads_current_stage` (`current_stage`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `applications` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `applications` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `uuid` char(36) DEFAULT NULL,
  `application_number` varchar(50) DEFAULT NULL,
  `lead_id` bigint(20) unsigned DEFAULT NULL,
  `customer_id` bigint(20) unsigned DEFAULT NULL,
  `loan_amount` decimal(15,2) NOT NULL DEFAULT 0.00,
  `approved_amount` decimal(15,2) DEFAULT NULL,
  `loan_purpose` varchar(255) DEFAULT NULL,
  `existing_loan` tinyint(1) DEFAULT 0,
  `requested_tenure_days` int(10) unsigned DEFAULT 30,
  `approved_tenure_days` int(10) unsigned DEFAULT 30,
  `requested_interest_rate` decimal(8,4) DEFAULT 1.0000,
  `approved_interest_rate` decimal(8,4) DEFAULT 1.0000,
  `status` varchar(50) DEFAULT 'pending',
  `current_status` varchar(50) DEFAULT 'NEW',
  `priority` enum('LOW','MEDIUM','HIGH','URGENT') DEFAULT 'MEDIUM',
  `rejection_reason` varchar(500) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_app_user` (`user_id`),
  KEY `idx_app_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `application_logs` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `application_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `telecaller_id` bigint(20) unsigned DEFAULT NULL,
  `application_id` bigint(20) unsigned DEFAULT NULL,
  `action` varchar(100) NOT NULL,
  `status` varchar(50) DEFAULT NULL,
  `details` text DEFAULT NULL,
  `performed_by_role` varchar(50) DEFAULT 'CUSTOMER',
  `performed_by_name` varchar(150) DEFAULT 'Customer',
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_log_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `dsa_users` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `dsa_users` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `email` varchar(191) DEFAULT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `dsa_code` varchar(50) DEFAULT NULL,
  `agent_code` varchar(50) DEFAULT NULL,
  `status` varchar(50) DEFAULT 'ACTIVE',
  `password_hash` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `phone` (`phone`),
  UNIQUE KEY `dsa_code` (`dsa_code`),
  UNIQUE KEY `agent_code` (`agent_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `telecallers` (Live DB records: 1)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `telecallers` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `email` varchar(191) NOT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `password_hash` varchar(255) NOT NULL,
  `secure_pin` varchar(50) NOT NULL DEFAULT '1234',
  `referral_code` varchar(50) DEFAULT NULL,
  `status` enum('ACTIVE','INACTIVE','SUSPENDED') DEFAULT 'ACTIVE',
  `account_status` varchar(50) DEFAULT 'active',
  `current_status` varchar(50) DEFAULT 'OFFLINE',
  `current_session_id` varchar(100) DEFAULT NULL,
  `last_login` datetime DEFAULT NULL,
  `last_logout` datetime DEFAULT NULL,
  `last_active` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `referral_code` (`referral_code`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `telecaller_sessions` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `telecaller_sessions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `telecaller_id` bigint(20) unsigned DEFAULT NULL,
  `panel_user_id` bigint(20) unsigned DEFAULT NULL,
  `session_token` varchar(255) DEFAULT NULL,
  `session_id` varchar(100) DEFAULT NULL,
  `ip_address` varchar(50) DEFAULT NULL,
  `user_agent` varchar(255) DEFAULT NULL,
  `status` varchar(50) DEFAULT 'ACTIVE',
  `last_heartbeat_at` datetime DEFAULT current_timestamp(),
  `login_time` datetime DEFAULT current_timestamp(),
  `logout_time` datetime DEFAULT NULL,
  `last_active` datetime DEFAULT current_timestamp(),
  `duration_seconds` int(11) DEFAULT 0,
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `session_id` (`session_id`),
  KEY `telecaller_id` (`telecaller_id`),
  KEY `idx_sess_user_heartbeat` (`panel_user_id`, `status`, `last_heartbeat_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `telecaller_activity_logs` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `telecaller_activity_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `telecaller_id` bigint(20) unsigned NOT NULL,
  `session_id` varchar(100) DEFAULT NULL,
  `activity_type` varchar(100) DEFAULT NULL,
  `action_type` varchar(100) DEFAULT NULL,
  `metadata` longtext DEFAULT NULL,
  `ip_address` varchar(50) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `telecaller_id` (`telecaller_id`),
  CONSTRAINT `telecaller_activity_logs_ibfk_1` FOREIGN KEY (`telecaller_id`) REFERENCES `telecallers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ==============================================================================
-- 4. CUSTOMER PROFILE & VERIFICATION (KYC, BANK, EMPLOYMENT)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- Table: `users` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `uuid` char(36) NOT NULL,
  `role_id` bigint(20) unsigned DEFAULT 3,
  `employee_code` varchar(50) DEFAULT NULL,
  `name` varchar(150) DEFAULT NULL,
  `mobile_number` varchar(30) DEFAULT NULL,
  `email` varchar(191) DEFAULT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `password_hash` varchar(255) DEFAULT NULL,
  `lead_number` varchar(50) DEFAULT NULL,
  `application_number` varchar(50) DEFAULT NULL,
  `lead_source` varchar(100) DEFAULT 'Website',
  `telecaller_id` bigint(20) unsigned DEFAULT NULL,
  `referral_code` varchar(50) DEFAULT NULL,
  `mobile_prefill_data` longtext DEFAULT NULL,
  `telecaller_stage` varchar(100) DEFAULT NULL,
  `status` enum('ACTIVE','INACTIVE','SUSPENDED') DEFAULT 'ACTIVE',
  `last_login_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uuid` (`uuid`),
  UNIQUE KEY `employee_code` (`employee_code`),
  UNIQUE KEY `mobile_number` (`mobile_number`),
  UNIQUE KEY `email` (`email`),
  KEY `idx_user_mobile` (`mobile_number`),
  KEY `idx_user_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `user_profiles` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `user_profiles` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `full_name` varchar(150) DEFAULT NULL,
  `father_name` varchar(150) DEFAULT NULL,
  `mother_name` varchar(150) DEFAULT NULL,
  `dob` varchar(30) DEFAULT NULL,
  `gender` varchar(20) DEFAULT NULL,
  `marital_status` varchar(50) DEFAULT NULL,
  `religion` varchar(50) DEFAULT 'Hindu',
  `education` varchar(100) DEFAULT NULL,
  `address_type` varchar(50) DEFAULT 'own',
  `address` varchar(500) DEFAULT NULL,
  `city` varchar(100) DEFAULT NULL,
  `state` varchar(100) DEFAULT NULL,
  `pincode` varchar(20) DEFAULT NULL,
  `rent_amount` decimal(15,2) DEFAULT 0.00,
  `personal_email` varchar(191) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_id` (`user_id`),
  CONSTRAINT `user_profiles_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `employment_details` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `employment_details` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `company_name` varchar(191) DEFAULT NULL,
  `company_type` varchar(100) DEFAULT 'Private company',
  `industry` varchar(100) DEFAULT 'Information technology',
  `role` varchar(100) DEFAULT NULL,
  `monthly_income` decimal(15,2) DEFAULT 0.00,
  `official_email` varchar(191) DEFAULT NULL,
  `work_address` varchar(500) DEFAULT NULL,
  `work_pincode` varchar(20) DEFAULT NULL,
  `work_city` varchar(100) DEFAULT NULL,
  `work_state` varchar(100) DEFAULT NULL,
  `experience_years` varchar(50) DEFAULT NULL,
  `salary_date` varchar(50) DEFAULT '1st of every month',
  `employment_type` varchar(50) DEFAULT 'salaried',
  `corporate_email_status` varchar(50) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_id` (`user_id`),
  CONSTRAINT `employment_details_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `bank_details` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `bank_details` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `account_type` varchar(50) DEFAULT 'Savings',
  `is_salary_account` tinyint(1) DEFAULT 1,
  `account_holder_name` varchar(150) DEFAULT NULL,
  `bank_name` varchar(150) DEFAULT NULL,
  `account_number` varchar(50) DEFAULT NULL,
  `ifsc_code` varchar(30) DEFAULT NULL,
  `branch_name` varchar(150) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_id` (`user_id`),
  CONSTRAINT `bank_details_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `pan_card_details` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `pan_card_details` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `pan_number` varchar(20) NOT NULL,
  `pan_name` varchar(150) DEFAULT NULL,
  `is_verified` tinyint(1) DEFAULT 1,
  `api_response` longtext DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_id` (`user_id`),
  KEY `idx_pan` (`pan_number`),
  CONSTRAINT `pan_card_details_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `aadhaar_card_details` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `aadhaar_card_details` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `aadhaar_number` varchar(20) NOT NULL,
  `is_verified` tinyint(1) DEFAULT 1,
  `api_response` longtext DEFAULT NULL,
  `client_id` varchar(100) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_id` (`user_id`),
  KEY `idx_aadhaar` (`aadhaar_number`),
  CONSTRAINT `aadhaar_card_details_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `uan_details` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `uan_details` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `uan` varchar(50) DEFAULT NULL,
  `employer_name` varchar(191) DEFAULT NULL,
  `raw_response` longtext DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_id` (`user_id`),
  CONSTRAINT `uan_details_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `references_details` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `references_details` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `reference_name` varchar(150) NOT NULL,
  `mobile_number` varchar(30) NOT NULL,
  `relationship` varchar(100) NOT NULL,
  `dob` varchar(30) DEFAULT NULL,
  `age` int(11) DEFAULT NULL,
  `gender` varchar(20) DEFAULT NULL,
  `pan` varchar(20) DEFAULT NULL,
  `email` varchar(191) DEFAULT NULL,
  `selected_address` varchar(500) DEFAULT NULL,
  `api_response` longtext DEFAULT NULL,
  `http_response_code` varchar(20) DEFAULT NULL,
  `client_ref_num` varchar(100) DEFAULT NULL,
  `request_id` varchar(100) DEFAULT NULL,
  `result_code` varchar(20) DEFAULT NULL,
  `message` varchar(255) DEFAULT NULL,
  `result` longtext DEFAULT NULL,
  `idspay_message` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_ref_user` (`user_id`),
  CONSTRAINT `references_details_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `customer_contacts` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `customer_contacts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint(20) unsigned NOT NULL,
  `contact_type` enum('REFERENCE','FAMILY','FRIEND','EMPLOYER','OTHER') NOT NULL DEFAULT 'REFERENCE',
  `name` varchar(150) NOT NULL,
  `relationship` varchar(100) DEFAULT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `email` varchar(191) DEFAULT NULL,
  `address` varchar(500) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_contact_customer` (`customer_id`),
  CONSTRAINT `customer_contacts_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `customer_documents` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `customer_documents` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `customer_id` bigint(20) unsigned DEFAULT NULL,
  `application_id` bigint(20) unsigned DEFAULT NULL,
  `doc_type` varchar(100) NOT NULL,
  `file_name` varchar(255) NOT NULL,
  `file_path` varchar(500) NOT NULL,
  `original_name` varchar(255) DEFAULT NULL,
  `mime_type` varchar(100) DEFAULT NULL,
  `file_size` bigint(20) DEFAULT NULL,
  `uploaded_by` varchar(100) DEFAULT 'Customer',
  `status` varchar(50) DEFAULT 'PENDING',
  `is_verified` tinyint(1) DEFAULT 0,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_doc_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `customers` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `customers` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `uuid` char(36) NOT NULL,
  `customer_code` varchar(50) DEFAULT NULL,
  `name` varchar(150) DEFAULT NULL,
  `first_name` varchar(100) DEFAULT NULL,
  `middle_name` varchar(100) DEFAULT NULL,
  `last_name` varchar(100) DEFAULT NULL,
  `mobile` varchar(30) NOT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `alternate_mobile` varchar(30) DEFAULT NULL,
  `email` varchar(191) DEFAULT NULL,
  `date_of_birth` date DEFAULT NULL,
  `gender` enum('MALE','FEMALE','OTHER','NOT_SPECIFIED') DEFAULT 'NOT_SPECIFIED',
  `pan_number` varchar(20) DEFAULT NULL,
  `aadhaar_last4` char(4) DEFAULT NULL,
  `employment_type` varchar(50) DEFAULT NULL,
  `employer_name` varchar(191) DEFAULT NULL,
  `monthly_income` decimal(15,2) DEFAULT NULL,
  `loan_amount` decimal(15,2) DEFAULT 0.00,
  `status` enum('ACTIVE','INACTIVE','BLOCKED') DEFAULT 'ACTIVE',
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uuid` (`uuid`),
  UNIQUE KEY `mobile` (`mobile`),
  UNIQUE KEY `customer_code` (`customer_code`),
  KEY `idx_customer_pan` (`pan_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `kyc_documents` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `kyc_documents` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `selfie_path` varchar(500) NOT NULL,
  `face_match_percentage` decimal(5,2) DEFAULT NULL,
  `face_match_status` varchar(50) DEFAULT NULL,
  `face_match_confidence` varchar(50) DEFAULT NULL,
  `face_match_details` longtext DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_id` (`user_id`),
  CONSTRAINT `kyc_documents_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ==============================================================================
-- 5. SYSTEM, AUDIT, SESSIONS & NOTIFICATIONS
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- Table: `browser_info` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `browser_info` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `ip_address` varchar(50) DEFAULT NULL,
  `browser_info` varchar(255) DEFAULT NULL,
  `device_type` varchar(50) DEFAULT NULL,
  `device_model` varchar(100) DEFAULT NULL,
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_id` (`user_id`),
  CONSTRAINT `browser_info_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `otp_requests` (Live DB records: 1)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `otp_requests` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `mobile_number` varchar(30) NOT NULL,
  `otp` varchar(10) NOT NULL,
  `expires_at` datetime NOT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `mobile_number` (`mobile_number`),
  KEY `idx_otp_mobile` (`mobile_number`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ==============================================================================
-- 6. ADDITIONAL EXTENSION & AUXILIARY TABLES
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- Table: `application_assignments` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `application_assignments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `application_id` bigint(20) unsigned NOT NULL,
  `department` enum('TELLECALLER','FCU','CREDIT','COLLECTION','ADMIN') NOT NULL,
  `assigned_to` bigint(20) unsigned DEFAULT NULL,
  `assigned_by` bigint(20) unsigned DEFAULT NULL,
  `assigned_at` datetime DEFAULT current_timestamp(),
  `unassigned_at` datetime DEFAULT NULL,
  `reason` varchar(500) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `application_id` (`application_id`),
  CONSTRAINT `application_assignments_ibfk_1` FOREIGN KEY (`application_id`) REFERENCES `applications` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `application_notes` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `application_notes` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `application_id` bigint(20) unsigned NOT NULL,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `department` varchar(50) DEFAULT NULL,
  `note` text NOT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `application_id` (`application_id`),
  CONSTRAINT `application_notes_ibfk_1` FOREIGN KEY (`application_id`) REFERENCES `applications` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `application_status_history` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `application_status_history` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `application_id` bigint(20) unsigned NOT NULL,
  `from_status` varchar(50) DEFAULT NULL,
  `to_status` varchar(50) NOT NULL,
  `changed_by` bigint(20) unsigned DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `application_id` (`application_id`),
  CONSTRAINT `application_status_history_ibfk_1` FOREIGN KEY (`application_id`) REFERENCES `applications` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `audit_logs` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `action` varchar(100) NOT NULL,
  `entity_type` varchar(50) DEFAULT NULL,
  `entity_id` bigint(20) unsigned DEFAULT NULL,
  `details` longtext DEFAULT NULL,
  `ip_address` varchar(50) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `call_logs` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `call_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `application_id` bigint(20) unsigned NOT NULL,
  `agent_id` bigint(20) unsigned DEFAULT NULL,
  `call_started_at` datetime DEFAULT NULL,
  `call_ended_at` datetime DEFAULT NULL,
  `duration_seconds` int(10) unsigned DEFAULT NULL,
  `disposition` varchar(100) DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `application_id` (`application_id`),
  CONSTRAINT `call_logs_ibfk_1` FOREIGN KEY (`application_id`) REFERENCES `applications` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `customer_addresses` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `customer_addresses` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint(20) unsigned NOT NULL,
  `address_type` enum('CURRENT','PERMANENT','OFFICE','OTHER') NOT NULL DEFAULT 'CURRENT',
  `address_line1` varchar(255) NOT NULL,
  `address_line2` varchar(255) DEFAULT NULL,
  `landmark` varchar(191) DEFAULT NULL,
  `city` varchar(100) DEFAULT NULL,
  `state` varchar(100) DEFAULT NULL,
  `pincode` varchar(20) DEFAULT NULL,
  `country` varchar(100) DEFAULT 'India',
  `is_primary` tinyint(1) DEFAULT 0,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_address_customer` (`customer_id`),
  CONSTRAINT `customer_addresses_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `dsa_lead_assignments` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `dsa_lead_assignments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `dsa_id` bigint(20) unsigned NOT NULL,
  `lead_id` bigint(20) unsigned NOT NULL,
  `assigned_at` datetime DEFAULT current_timestamp(),
  `status` varchar(50) DEFAULT 'ASSIGNED',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `dsa_partners` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `dsa_partners` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `email` varchar(191) DEFAULT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `partner_code` varchar(50) DEFAULT NULL,
  `commission_rate` decimal(5,2) DEFAULT 2.00,
  `status` varchar(50) DEFAULT 'ACTIVE',
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `partner_code` (`partner_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `fcu_cases` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `fcu_cases` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `application_id` bigint(20) unsigned NOT NULL,
  `assigned_to` bigint(20) unsigned DEFAULT NULL,
  `status` enum('PENDING','IN_PROGRESS','COMPLETED','FAILED','CANCELLED') DEFAULT 'PENDING',
  `remarks` text DEFAULT NULL,
  `started_at` datetime DEFAULT NULL,
  `completed_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `application_id` (`application_id`),
  CONSTRAINT `fcu_cases_ibfk_1` FOREIGN KEY (`application_id`) REFERENCES `applications` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `followups` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `followups` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `application_id` bigint(20) unsigned NOT NULL,
  `assigned_to` bigint(20) unsigned DEFAULT NULL,
  `followup_type` varchar(50) DEFAULT NULL,
  `scheduled_at` datetime NOT NULL,
  `completed_at` datetime DEFAULT NULL,
  `status` enum('PENDING','COMPLETED','MISSED','CANCELLED') DEFAULT 'PENDING',
  `remarks` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `application_id` (`application_id`),
  CONSTRAINT `followups_ibfk_1` FOREIGN KEY (`application_id`) REFERENCES `applications` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `loans` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `loans` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `application_id` bigint(20) unsigned DEFAULT NULL,
  `customer_id` bigint(20) unsigned DEFAULT NULL,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `loan_account_number` varchar(50) DEFAULT NULL,
  `principal_amount` decimal(15,2) NOT NULL,
  `disbursed_amount` decimal(15,2) DEFAULT NULL,
  `interest_rate` decimal(8,4) DEFAULT 1.0000,
  `tenure_days` int(10) unsigned DEFAULT 30,
  `status` varchar(50) DEFAULT 'ACTIVE',
  `disbursed_at` datetime DEFAULT NULL,
  `due_date` date DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `loan_account_number` (`loan_account_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `payments` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `payments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `loan_id` bigint(20) unsigned DEFAULT NULL,
  `application_id` bigint(20) unsigned DEFAULT NULL,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `amount` decimal(15,2) NOT NULL,
  `payment_date` datetime DEFAULT current_timestamp(),
  `payment_mode` varchar(50) DEFAULT 'ONLINE',
  `transaction_reference` varchar(100) DEFAULT NULL,
  `status` varchar(50) DEFAULT 'SUCCESS',
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `permissions` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `permissions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `role_permissions` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `role_permissions` (
  `role_id` bigint(20) unsigned NOT NULL,
  `permission_id` bigint(20) unsigned NOT NULL,
  PRIMARY KEY (`role_id`,`permission_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `roles` (Live DB records: 5)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `roles` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(50) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `telecaller_attendance` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `telecaller_attendance` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `telecaller_id` bigint(20) unsigned NOT NULL,
  `date` date NOT NULL,
  `status` varchar(50) DEFAULT 'PRESENT',
  `check_in_time` datetime DEFAULT NULL,
  `check_out_time` datetime DEFAULT NULL,
  `total_working_hours` decimal(5,2) DEFAULT 0.00,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tc_date` (`telecaller_id`,`date`),
  CONSTRAINT `telecaller_attendance_ibfk_1` FOREIGN KEY (`telecaller_id`) REFERENCES `telecallers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `telecaller_target_settings` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `telecaller_target_settings` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `telecaller_id` bigint(20) unsigned NOT NULL,
  `daily_call_target` int(11) DEFAULT 50,
  `daily_lead_target` int(11) DEFAULT 10,
  `monthly_disbursal_target` decimal(15,2) DEFAULT 500000.00,
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `telecaller_id` (`telecaller_id`),
  CONSTRAINT `telecaller_target_settings_ibfk_1` FOREIGN KEY (`telecaller_id`) REFERENCES `telecallers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `tellecaller_cases` (Live DB records: 0)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `tellecaller_cases` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `application_id` bigint(20) unsigned NOT NULL,
  `assigned_to` bigint(20) unsigned DEFAULT NULL,
  `status` enum('PENDING','IN_PROGRESS','COMPLETED','FAILED','CANCELLED') DEFAULT 'PENDING',
  `call_attempts` int(10) unsigned DEFAULT 0,
  `connected` tinyint(1) DEFAULT 0,
  `call_disposition` varchar(100) DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `next_followup_at` datetime DEFAULT NULL,
  `started_at` datetime DEFAULT NULL,
  `completed_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `application_id` (`application_id`),
  CONSTRAINT `tellecaller_cases_ibfk_1` FOREIGN KEY (`application_id`) REFERENCES `applications` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------------------------
-- Table: `panel_users` (Staff & Officer authentication)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `panel_users` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `email` varchar(150) NOT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` varchar(50) NOT NULL DEFAULT 'STAFF',
  `branch_id` bigint(20) unsigned DEFAULT 1,
  `team_leader_id` bigint(20) unsigned DEFAULT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'ACTIVE',
  `last_login_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_pu_email` (`email`),
  KEY `idx_pu_branch_role` (`branch_id`, `role`, `status`),
  KEY `idx_pu_tl_status` (`team_leader_id`, `status`),
  KEY `idx_pu_role_status` (`role`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `telecaller_panel_logs` (Staff activity logging)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `telecaller_panel_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `panel_user_id` bigint(20) unsigned DEFAULT NULL,
  `lead_id` varchar(50) DEFAULT NULL,
  `user_name` varchar(150) DEFAULT NULL,
  `action` varchar(100) NOT NULL,
  `details` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_tpl_user_created` (`panel_user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `cam_details` (Credit Assessment & CAM Approval records)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `cam_details` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `lead_id` bigint(20) unsigned DEFAULT NULL,
  `cam_amount` decimal(15,2) DEFAULT NULL,
  `loan_approved` decimal(15,2) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_cam_user_created` (`user_id`, `created_at`),
  KEY `idx_cam_lead` (`lead_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- Table: `collections` (Loan Collection Recovery Ledger)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `collections` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `loan_id` varchar(50) DEFAULT NULL,
  `assigned_to` bigint(20) unsigned DEFAULT NULL,
  `amount_received` decimal(15,2) DEFAULT 0.00,
  `status` varchar(50) DEFAULT 'RECEIVED',
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_col_assigned_status` (`assigned_to`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ==============================================================================
-- DEFAULT FRIENDLY SALARY SEED DATA
-- ==============================================================================

-- 1. Collection Manager (manager@friendlysalary.com | Manager@123)
INSERT INTO panel_users (name, email, phone, password_hash, role, status, created_at, updated_at)
SELECT 'Collection Manager', 'manager@friendlysalary.com', '+91 98765 43210', '$2a$10$6Gp/USl4QmqBss4e8.SplOEI7t9RdfogGB/cNUVfmkLf0LwGylh6K', 'COLLECTION_MANAGEMENT', 'ACTIVE', NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM panel_users WHERE email = 'manager@friendlysalary.com');

-- 2. Collection Team Member (team@friendlysalary.com | Team@123)
INSERT INTO panel_users (name, email, phone, password_hash, role, status, created_at, updated_at)
SELECT 'Collection Team Member', 'team@friendlysalary.com', '+91 99712 22197', '$2a$10$ZQpoH9BjVftXIFJQaRWTMO1YQlhqwebnUzd0kcD.XrpIGeb6LLqI6', 'COLLECTION_TEAM', 'ACTIVE', NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM panel_users WHERE email = 'team@friendlysalary.com');

-- Also seed into collection_officers for backward compatibility
INSERT INTO collection_officers (name, email, password, phone, status)
SELECT 'Collection Manager', 'manager@friendlysalary.com', '$2a$10$6Gp/USl4QmqBss4e8.SplOEI7t9RdfogGB/cNUVfmkLf0LwGylh6K', '+91 98765 43210', 'active'
WHERE NOT EXISTS (SELECT 1 FROM collection_officers WHERE email = 'manager@friendlysalary.com');

INSERT INTO collection_officers (name, email, password, phone, status)
SELECT 'Collection Team Member', 'team@friendlysalary.com', '$2a$10$ZQpoH9BjVftXIFJQaRWTMO1YQlhqwebnUzd0kcD.XrpIGeb6LLqI6', '+91 99712 22197', 'active'
WHERE NOT EXISTS (SELECT 1 FROM collection_officers WHERE email = 'team@friendlysalary.com');

SET FOREIGN_KEY_CHECKS = 1;
