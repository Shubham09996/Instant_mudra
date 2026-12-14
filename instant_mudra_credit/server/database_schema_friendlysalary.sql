-- =============================================================================
-- FRIENDLY SALARY UNIFIED CRM & CREDIT PANEL DATABASE SCHEMA
-- Database: salary_backend (Host: friendlysalary.com / localhost)
-- Current live schema aligned with panel_users & centralized leads architecture
-- =============================================================================

SET FOREIGN_KEY_CHECKS = 0;

-- -------------------------------------------------------------
-- Table: collections
-- -------------------------------------------------------------
CREATE TABLE `collections` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned DEFAULT NULL,
  `collection_id` varchar(100) DEFAULT NULL,
  `customer_name` varchar(255) DEFAULT NULL,
  `invoice_no` varchar(100) DEFAULT NULL,
  `invoice_date` date DEFAULT NULL,
  `invoice_amount` decimal(15,2) DEFAULT '0.00',
  `amount_received` decimal(15,2) DEFAULT '0.00',
  `balance_due` decimal(15,2) DEFAULT '0.00',
  `due_date` date DEFAULT NULL,
  `days_overdue` int DEFAULT '0',
  `payment_status` varchar(50) DEFAULT 'PENDING',
  `last_payment_date` datetime DEFAULT NULL,
  `payment_method` varchar(50) DEFAULT NULL,
  `assigned_to` varchar(100) DEFAULT NULL,
  `last_follow_up` datetime DEFAULT NULL,
  `next_follow_up` datetime DEFAULT NULL,
  `follow_up_status` varchar(50) DEFAULT NULL,
  `promise_date` date DEFAULT NULL,
  `remarks` text,
  `amount` decimal(15,2) DEFAULT '0.00',
  `status` varchar(50) DEFAULT 'PENDING',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_customer` (`customer_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: credit_panel_logs
-- -------------------------------------------------------------
CREATE TABLE `credit_panel_logs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `lead_id` bigint unsigned NOT NULL,
  `panel_user_id` bigint unsigned DEFAULT NULL,
  `user_name` varchar(150) DEFAULT NULL,
  `action` varchar(100) NOT NULL,
  `approved_amount` decimal(15,2) DEFAULT NULL,
  `risk_grade` varchar(20) DEFAULT NULL,
  `old_status` varchar(50) DEFAULT NULL,
  `new_status` varchar(50) DEFAULT NULL,
  `remarks` text,
  `ip_address` varchar(50) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_credit_logs_lead` (`lead_id`),
  KEY `idx_credit_logs_user` (`panel_user_id`),
  CONSTRAINT `credit_panel_logs_ibfk_1` FOREIGN KEY (`lead_id`) REFERENCES `leads` (`id`) ON DELETE CASCADE,
  CONSTRAINT `credit_panel_logs_ibfk_2` FOREIGN KEY (`panel_user_id`) REFERENCES `panel_users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: credit_report_details
-- -------------------------------------------------------------
CREATE TABLE `credit_report_details` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `lead_id` int DEFAULT NULL,
  `score` int DEFAULT NULL,
  `bureau` varchar(100) DEFAULT 'CIBIL',
  `cibil_score` int DEFAULT NULL,
  `crif_score` int DEFAULT NULL,
  `experian_score` int DEFAULT NULL,
  `cibil_pdf_url` text,
  `crif_pdf_url` text,
  `experian_pdf_url` text,
  `cibil_report_date` varchar(50) DEFAULT NULL,
  `crif_report_date` varchar(50) DEFAULT NULL,
  `experian_report_date` varchar(50) DEFAULT NULL,
  `crif_total_accounts` int DEFAULT '0',
  `crif_active_accounts` int DEFAULT '0',
  `crif_data` longtext,
  `experian_total_accounts` int DEFAULT '0',
  `experian_active_accounts` int DEFAULT '0',
  `experian_data` longtext,
  `report_data` longtext,
  `report_pdf_path` text,
  `report_url` text,
  `total_accounts` int DEFAULT '0',
  `active_accounts` int DEFAULT '0',
  `closed_accounts` int DEFAULT '0',
  `total_enquiries` int DEFAULT '0',
  `ai_summary` longtext,
  `ai_key_factors` longtext,
  `ai_dpd_analysis` longtext,
  `ai_active_loans` longtext,
  `ai_closed_loans` longtext,
  `ai_score_interpretation` text,
  `ai_score_date` varchar(50) DEFAULT NULL,
  `ai_risk_flag` varchar(50) DEFAULT NULL,
  `ai_severity` varchar(100) DEFAULT NULL,
  `ai_explanation` text,
  `ai_inquiry_date` text,
  `ai_inquiry_institution` text,
  `ai_inquiry_purpose` text,
  `ai_related_account` varchar(255) DEFAULT NULL,
  `ai_amount_involved` varchar(255) DEFAULT NULL,
  `ai_date_period` varchar(255) DEFAULT NULL,
  `status` varchar(50) DEFAULT 'COMPLETED',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cr_user_id` (`user_id`),
  KEY `idx_cr_lead_id` (`lead_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: customer_documents
-- -------------------------------------------------------------
CREATE TABLE `customer_documents` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `lead_id` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `doc_type` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `file_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `file_path` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `file_password` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `uploaded_by` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'Customer',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `verified_by` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `panel_verified_by` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `panel_verification_status` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'PENDING',
  `rejection_reason` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `meta_creator` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `meta_producer` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `meta_creation_date` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `meta_mod_date` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `meta_software` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_modified_or_edited` tinyint(1) DEFAULT '0',
  `tamper_status` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'CLEAN',
  `tamper_analysis` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `application_id` bigint unsigned DEFAULT NULL,
  `panel_source` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `metadata` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `file_size` int DEFAULT NULL,
  `mime_type` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_cust_docs_user_id` (`user_id`),
  KEY `idx_cust_docs_lead_id` (`lead_id`),
  KEY `idx_cust_docs_doc_type` (`doc_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------
-- Table: disbursements
-- -------------------------------------------------------------
CREATE TABLE `disbursements` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `amount` decimal(15,2) DEFAULT '0.00',
  `disbursed_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user_id` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: dsa_users
-- -------------------------------------------------------------
CREATE TABLE `dsa_users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dsa_code` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `company_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `city` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `state` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pincode` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('PENDING','ACTIVE','INACTIVE','SUSPENDED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `commission_rate` decimal(5,2) DEFAULT '2.00',
  `total_disbursed_amount` decimal(15,2) DEFAULT '0.00',
  `total_commission_earned` decimal(15,2) DEFAULT '0.00',
  `total_commission_paid` decimal(15,2) DEFAULT '0.00',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------
-- Table: face_match_details
-- -------------------------------------------------------------
CREATE TABLE `face_match_details` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned DEFAULT NULL,
  `lead_id` int DEFAULT NULL,
  `selfie_path` text,
  `aadhaar_image_path` text,
  `match_score` decimal(5,2) DEFAULT NULL,
  `match_status` varchar(50) DEFAULT NULL,
  `confidence` varchar(50) DEFAULT NULL,
  `verification_quality` varchar(50) DEFAULT NULL,
  `result_text` varchar(255) DEFAULT NULL,
  `message` text,
  `facial_structure` varchar(255) DEFAULT NULL,
  `eyes` varchar(255) DEFAULT NULL,
  `nose` varchar(255) DEFAULT NULL,
  `mouth` varchar(255) DEFAULT NULL,
  `jawline_chin` varchar(255) DEFAULT NULL,
  `overall_similarity` varchar(255) DEFAULT NULL,
  `analysis_json` longtext,
  `raw_response` longtext,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_fmd_user_id` (`user_id`),
  KEY `idx_fmd_lead_id` (`lead_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: credit_panel_logs
-- -------------------------------------------------------------
CREATE TABLE `credit_panel_logs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `lead_id` bigint unsigned NOT NULL,
  `panel_user_id` bigint unsigned DEFAULT NULL,
  `user_name` varchar(150) DEFAULT NULL,
  `action` varchar(100) NOT NULL,
  `verification_type` varchar(100) DEFAULT NULL,
  `verification_status` varchar(50) DEFAULT NULL,
  `old_status` varchar(50) DEFAULT NULL,
  `new_status` varchar(50) DEFAULT NULL,
  `remarks` text,
  `ip_address` varchar(50) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_credit_logs_lead` (`lead_id`),
  KEY `idx_credit_logs_user` (`panel_user_id`),
  CONSTRAINT `credit_panel_logs_ibfk_1` FOREIGN KEY (`lead_id`) REFERENCES `leads` (`id`) ON DELETE CASCADE,
  CONSTRAINT `credit_panel_logs_ibfk_2` FOREIGN KEY (`panel_user_id`) REFERENCES `panel_users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: leads
-- -------------------------------------------------------------
CREATE TABLE `leads` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `lead_number` varchar(50) NOT NULL,
  `user_id` bigint unsigned DEFAULT NULL,
  `name` varchar(150) DEFAULT NULL,
  `mobile` varchar(30) DEFAULT NULL,
  `email` varchar(191) DEFAULT NULL,
  `pan_number` varchar(20) DEFAULT NULL,
  `monthly_income` decimal(15,2) DEFAULT NULL,
  `source` varchar(100) DEFAULT 'Website',
  `campaign` varchar(150) DEFAULT NULL,
  `source_reference` varchar(191) DEFAULT NULL,
  `requested_amount` decimal(15,2) DEFAULT NULL,
  `approved_amount` decimal(15,2) DEFAULT NULL,
  `loan_purpose` varchar(255) DEFAULT NULL,
  `existing_loan` varchar(50) DEFAULT NULL,
  `cibil_score` int DEFAULT NULL,
  `face_match_score` decimal(5,2) DEFAULT NULL,
  `face_match_status` varchar(50) DEFAULT NULL,
  `face_match_confidence` varchar(50) DEFAULT NULL,
  `status` enum('NEW_LEAD','TELECALLER_PENDING','TELECALLER_IN_PROGRESS','TELECALLER_COMPLETED','SENT_TO_CREDIT','CREDIT_IN_PROGRESS','CREDIT_APPROVED','APPROVED','REJECTED','DISBURSEMENT_PENDING','DISBURSED','CLOSED') NOT NULL DEFAULT 'NEW_LEAD',
  `assigned_to` bigint unsigned DEFAULT NULL,
  `priority` enum('LOW','MEDIUM','HIGH','URGENT') DEFAULT 'MEDIUM',
  `rejected_by` varchar(255) DEFAULT NULL,
  `rejection_reason` text,
  `rejected_at` datetime DEFAULT NULL,
  `notes` text,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `lead_number` (`lead_number`),
  KEY `idx_lead_status` (`status`),
  KEY `idx_lead_assigned` (`assigned_to`,`status`),
  KEY `idx_lead_mobile` (`mobile`),
  KEY `idx_lead_user` (`user_id`),
  CONSTRAINT `leads_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `leads_ibfk_2` FOREIGN KEY (`assigned_to`) REFERENCES `panel_users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: loans
-- -------------------------------------------------------------
CREATE TABLE `loans` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `loan_account_number` varchar(50) NOT NULL,
  `lead_id` bigint unsigned DEFAULT NULL,
  `user_id` bigint unsigned NOT NULL,
  `principal_amount` decimal(15,2) NOT NULL,
  `interest_amount` decimal(15,2) DEFAULT '0.00',
  `fees_amount` decimal(15,2) DEFAULT '0.00',
  `total_payable` decimal(15,2) NOT NULL,
  `tenure_days` int unsigned NOT NULL,
  `interest_rate` decimal(8,4) DEFAULT NULL,
  `disbursement_date` date DEFAULT NULL,
  `maturity_date` date DEFAULT NULL,
  `status` enum('PENDING','ACTIVE','OVERDUE','CLOSED','WRITTEN_OFF','CANCELLED') DEFAULT 'PENDING',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `loan_account_number` (`loan_account_number`),
  UNIQUE KEY `lead_id` (`lead_id`),
  KEY `idx_loan_status` (`status`),
  KEY `idx_loan_user` (`user_id`),
  CONSTRAINT `loans_ibfk_1` FOREIGN KEY (`lead_id`) REFERENCES `leads` (`id`) ON DELETE SET NULL,
  CONSTRAINT `loans_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: panel_logs
-- -------------------------------------------------------------
CREATE TABLE `panel_logs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `lead_id` bigint unsigned NOT NULL,
  `panel_user_id` bigint unsigned DEFAULT NULL,
  `panel_name` enum('ADMIN','TELECALLER','CREDIT','COLLECTION','OPERATIONS') NOT NULL,
  `user_name` varchar(150) DEFAULT NULL,
  `action` varchar(100) NOT NULL,
  `old_status` varchar(50) DEFAULT NULL,
  `new_status` varchar(50) DEFAULT NULL,
  `remarks` text,
  `details` json DEFAULT NULL,
  `ip_address` varchar(50) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `panel_user_id` (`panel_user_id`),
  KEY `idx_panel_logs_lead` (`lead_id`),
  KEY `idx_panel_logs_panel` (`panel_name`),
  CONSTRAINT `panel_logs_ibfk_1` FOREIGN KEY (`lead_id`) REFERENCES `leads` (`id`) ON DELETE CASCADE,
  CONSTRAINT `panel_logs_ibfk_2` FOREIGN KEY (`panel_user_id`) REFERENCES `panel_users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: panel_notes
-- -------------------------------------------------------------
CREATE TABLE `panel_notes` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `lead_id` bigint unsigned NOT NULL,
  `panel_user_id` bigint unsigned DEFAULT NULL,
  `panel_name` enum('ADMIN','TELECALLER','CREDIT','COLLECTION','OPERATIONS') NOT NULL,
  `user_name` varchar(150) NOT NULL,
  `note` text NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `panel_user_id` (`panel_user_id`),
  KEY `idx_panel_notes_lead` (`lead_id`),
  KEY `idx_panel_notes_panel` (`panel_name`),
  CONSTRAINT `panel_notes_ibfk_1` FOREIGN KEY (`lead_id`) REFERENCES `leads` (`id`) ON DELETE CASCADE,
  CONSTRAINT `panel_notes_ibfk_2` FOREIGN KEY (`panel_user_id`) REFERENCES `panel_users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: panel_notifications
-- -------------------------------------------------------------
CREATE TABLE `panel_notifications` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned DEFAULT NULL,
  `panel` varchar(50) DEFAULT 'TELECALLER',
  `title` varchar(255) DEFAULT NULL,
  `message` text,
  `is_read` tinyint(1) DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_panel` (`panel`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: panel_users
-- -------------------------------------------------------------
CREATE TABLE `panel_users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `email` varchar(191) NOT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` enum('ADMIN','TELECALLER','CREDIT','COLLECTION','OPERATIONS') NOT NULL DEFAULT 'TELECALLER',
  `status` enum('ACTIVE','INACTIVE','SUSPENDED') DEFAULT 'ACTIVE',
  `last_login_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  KEY `idx_panel_user_role` (`role`),
  KEY `idx_panel_user_status` (`status`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: payments
-- -------------------------------------------------------------
CREATE TABLE `payments` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `loan_id` bigint unsigned NOT NULL,
  `lead_id` bigint unsigned DEFAULT NULL,
  `amount` decimal(15,2) NOT NULL,
  `payment_method` enum('UPI','BANK_TRANSFER','CASH','CARD','NACH','OTHER') NOT NULL,
  `transaction_reference` varchar(191) DEFAULT NULL,
  `payment_date` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `status` enum('PENDING','SUCCESS','FAILED','REFUNDED') DEFAULT 'PENDING',
  `remarks` varchar(500) DEFAULT NULL,
  `created_by` bigint unsigned DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `lead_id` (`lead_id`),
  KEY `created_by` (`created_by`),
  KEY `idx_payment_loan` (`loan_id`,`payment_date`),
  CONSTRAINT `payments_ibfk_1` FOREIGN KEY (`loan_id`) REFERENCES `loans` (`id`) ON DELETE CASCADE,
  CONSTRAINT `payments_ibfk_2` FOREIGN KEY (`lead_id`) REFERENCES `leads` (`id`) ON DELETE SET NULL,
  CONSTRAINT `payments_ibfk_3` FOREIGN KEY (`created_by`) REFERENCES `panel_users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: salary_credits
-- -------------------------------------------------------------
CREATE TABLE `salary_credits` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `lead_id` int NOT NULL,
  `user_id` bigint unsigned DEFAULT NULL,
  `credit_date` varchar(50) NOT NULL,
  `amount` decimal(15,2) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_sc_lead` (`lead_id`),
  KEY `idx_sc_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: telecaller_details
-- -------------------------------------------------------------
CREATE TABLE `telecaller_details` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `file_stage` varchar(100) DEFAULT NULL,
  `customer_status` varchar(100) DEFAULT NULL,
  `last_contact` varchar(100) DEFAULT NULL,
  `salary_credits` json DEFAULT NULL,
  `salary_on_time` varchar(50) DEFAULT NULL,
  `delay_in_other_loans` varchar(50) DEFAULT NULL,
  `salary_submit_status` varchar(100) DEFAULT NULL,
  `missing_docs` json DEFAULT NULL,
  `notes` text,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_id` (`user_id`),
  KEY `idx_user_id` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: telecaller_follow_ups
-- -------------------------------------------------------------
CREATE TABLE `telecaller_follow_ups` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `telecaller_id` int DEFAULT NULL,
  `followed_by` varchar(255) DEFAULT NULL,
  `scheduled_on` datetime DEFAULT NULL,
  `initiated_on` datetime DEFAULT NULL,
  `mode` varchar(50) DEFAULT 'Call',
  `status` varchar(50) DEFAULT 'PENDING',
  `note` text,
  `next_action` varchar(255) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user_id` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: telecaller_notifications
-- -------------------------------------------------------------
CREATE TABLE `telecaller_notifications` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned DEFAULT NULL,
  `telecaller_id` int DEFAULT NULL,
  `title` varchar(255) DEFAULT NULL,
  `message` text,
  `is_read` tinyint(1) DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: telecaller_panel_logs
-- -------------------------------------------------------------
CREATE TABLE `telecaller_panel_logs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `lead_id` bigint unsigned NOT NULL,
  `panel_user_id` bigint unsigned DEFAULT NULL,
  `user_name` varchar(150) DEFAULT NULL,
  `action` varchar(100) NOT NULL,
  `call_disposition` varchar(100) DEFAULT NULL,
  `call_duration_seconds` int unsigned DEFAULT '0',
  `old_status` varchar(50) DEFAULT NULL,
  `new_status` varchar(50) DEFAULT NULL,
  `remarks` text,
  `ip_address` varchar(50) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_tc_logs_lead` (`lead_id`),
  KEY `idx_tc_logs_user` (`panel_user_id`),
  CONSTRAINT `telecaller_panel_logs_ibfk_1` FOREIGN KEY (`lead_id`) REFERENCES `leads` (`id`) ON DELETE CASCADE,
  CONSTRAINT `telecaller_panel_logs_ibfk_2` FOREIGN KEY (`panel_user_id`) REFERENCES `panel_users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: telecaller_share_links
-- -------------------------------------------------------------
CREATE TABLE `telecaller_share_links` (
  `id` varchar(100) NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `doc_types` json DEFAULT NULL,
  `status` varchar(50) DEFAULT 'PENDING',
  `link` text,
  `enabled` tinyint(1) DEFAULT '1',
  `created_on` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user_id` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: users
-- -------------------------------------------------------------
CREATE TABLE `users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(150) DEFAULT NULL,
  `first_name` varchar(100) DEFAULT NULL,
  `last_name` varchar(100) DEFAULT NULL,
  `gender` varchar(20) DEFAULT NULL,
  `date_of_birth` date DEFAULT NULL,
  `mobile_number` varchar(30) DEFAULT NULL,
  `email` varchar(191) DEFAULT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `password_hash` varchar(255) DEFAULT NULL,
  `pan_number` varchar(20) DEFAULT NULL,
  `aadhaar_number` varchar(20) DEFAULT NULL,
  `aadhaar_name` varchar(191) DEFAULT NULL,
  `care_of` varchar(191) DEFAULT NULL,
  `pan_data` longtext,
  `aadhaar_data` longtext,
  `uan` varchar(30) DEFAULT NULL,
  `uan_data` longtext,
  `city` varchar(100) DEFAULT NULL,
  `state` varchar(100) DEFAULT NULL,
  `pincode` varchar(20) DEFAULT NULL,
  `current_address` text,
  `employment_type` varchar(50) DEFAULT NULL,
  `monthly_income` decimal(15,2) DEFAULT NULL,
  `employer_name` varchar(191) DEFAULT NULL,
  `company_type` varchar(100) DEFAULT NULL,
  `industry` varchar(100) DEFAULT NULL,
  `designation` varchar(100) DEFAULT NULL,
  `official_email` varchar(191) DEFAULT NULL,
  `salary_date` varchar(20) DEFAULT NULL,
  `salary_mode` varchar(50) DEFAULT NULL,
  `bank_name` varchar(150) DEFAULT NULL,
  `account_number` varchar(50) DEFAULT NULL,
  `ifsc_code` varchar(30) DEFAULT NULL,
  `account_holder_name` varchar(150) DEFAULT NULL,
  `branch_name` varchar(150) DEFAULT NULL,
  `father_name` varchar(150) DEFAULT NULL,
  `mother_name` varchar(150) DEFAULT NULL,
  `marital_status` varchar(50) DEFAULT NULL,
  `education` varchar(100) DEFAULT NULL,
  `residence_type` varchar(50) DEFAULT NULL,
  `selfie_url` text,
  `latitude` varchar(50) DEFAULT NULL,
  `longitude` varchar(50) DEFAULT NULL,
  `reference1_name` varchar(150) DEFAULT NULL,
  `reference1_phone` varchar(30) DEFAULT NULL,
  `reference1_relation` varchar(50) DEFAULT NULL,
  `reference2_name` varchar(150) DEFAULT NULL,
  `reference2_phone` varchar(30) DEFAULT NULL,
  `reference2_relation` varchar(50) DEFAULT NULL,
  `face_match_score` decimal(5,2) DEFAULT NULL,
  `face_match_status` varchar(50) DEFAULT NULL,
  `face_match_confidence` varchar(50) DEFAULT NULL,
  `face_match_details` longtext,
  `device_model` varchar(150) DEFAULT NULL,
  `device_type` varchar(100) DEFAULT NULL,
  `browser` varchar(150) DEFAULT NULL,
  `ip_address` varchar(50) DEFAULT NULL,
  `user_agent` text,
  `status` enum('ACTIVE','INACTIVE','BLOCKED') DEFAULT 'ACTIVE',
  `last_login_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `mobile_number` (`mobile_number`),
  UNIQUE KEY `email` (`email`),
  KEY `idx_user_mobile` (`mobile_number`),
  KEY `idx_user_email` (`email`),
  KEY `idx_user_pan` (`pan_number`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- -------------------------------------------------------------
-- Table: api_logs (Third-party service provider API hits only: IDSPay, bureau, CKYC, banking, EPFO, etc.)
-- -------------------------------------------------------------
CREATE TABLE `api_logs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `request_id` varchar(150) DEFAULT NULL,
  `module_stage` enum('ONBOARDING','TELECALLER','CREDIT','ACCOUNTANT','SYSTEM') DEFAULT NULL,
  `api_category` varchar(100) DEFAULT NULL,
  `api_name` varchar(150) NOT NULL,
  `service_provider` varchar(100) DEFAULT NULL,
  `user_id` int DEFAULT NULL,
  `lead_id` varchar(100) DEFAULT NULL,
  `application_id` int DEFAULT NULL,
  `caller_name` varchar(150) DEFAULT NULL,
  `caller_role` varchar(50) DEFAULT NULL,
  `caller_ip` varchar(50) DEFAULT NULL,
  `http_method` varchar(10) DEFAULT 'POST',
  `endpoint_url` varchar(255) DEFAULT NULL,
  `request_payload` longtext DEFAULT NULL,
  `response_payload` longtext DEFAULT NULL,
  `response_status_code` int DEFAULT NULL,
  `status` enum('SUCCESS','FAILED','TIMEOUT','ERROR') NOT NULL DEFAULT 'SUCCESS',
  `error_message` text DEFAULT NULL,
  `base_cost` decimal(10,2) DEFAULT NULL,
  `unit_cost` decimal(10,2) DEFAULT NULL,
  `execution_time_ms` int DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_api_logs_lead` (`lead_id`),
  KEY `idx_api_logs_user` (`user_id`),
  KEY `idx_api_logs_api` (`api_name`),
  KEY `idx_api_logs_status` (`status`),
  KEY `idx_api_logs_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

SET FOREIGN_KEY_CHECKS = 1;

