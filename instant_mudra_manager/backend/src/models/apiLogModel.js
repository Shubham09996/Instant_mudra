import pool, { safeQuery } from '../config/db.js';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatISTTime(dateVal) {
  if (!dateVal) return { formatted: '—', timeAgo: '—', dateGroup: 'Older', dateKey: '' };
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return { formatted: '—', timeAgo: '—', dateGroup: 'Older', dateKey: '' };

  // Calculate IST Date (+5:30)
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(d.getTime() + istOffset);
  const now = new Date();
  const nowIST = new Date(now.getTime() + istOffset);

  // Date formatted: "14 Sep 2026, 01:47 pm"
  const day = String(istDate.getUTCDate()).padStart(2, '0');
  const month = MONTH_NAMES[istDate.getUTCMonth()];
  const year = istDate.getUTCFullYear();
  let hours = istDate.getUTCHours();
  const minutes = String(istDate.getUTCMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'pm' : 'am';
  hours = hours % 12 || 12;
  const hourStr = String(hours).padStart(2, '0');
  const formatted = `${day} ${month} ${year}, ${hourStr}:${minutes} ${ampm}`;

  // Date Key for grouping: YYYY-MM-DD
  const dateKey = `${year}-${String(istDate.getUTCMonth() + 1).padStart(2, '0')}-${day}`;

  // Time ago
  const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);
  let timeAgo = 'Just now';
  if (diffSec < 60) {
    timeAgo = `${Math.max(1, diffSec)}s ago`;
  } else if (diffSec < 3600) {
    timeAgo = `${Math.floor(diffSec / 60)}m ago`;
  } else if (diffSec < 86400) {
    timeAgo = `${Math.floor(diffSec / 3600)}h ago`;
  } else if (diffSec < 172800) {
    timeAgo = 'Yesterday';
  } else {
    timeAgo = `${Math.floor(diffSec / 86400)}d ago`;
  }

  // Group Label: "Today", "Yesterday", or "DD Mon YYYY"
  const isToday =
    istDate.getUTCFullYear() === nowIST.getUTCFullYear() &&
    istDate.getUTCMonth() === nowIST.getUTCMonth() &&
    istDate.getUTCDate() === nowIST.getUTCDate();

  const yest = new Date(nowIST.getTime() - 24 * 60 * 60 * 1000);
  const isYesterday =
    istDate.getUTCFullYear() === yest.getUTCFullYear() &&
    istDate.getUTCMonth() === yest.getUTCMonth() &&
    istDate.getUTCDate() === yest.getUTCDate();

  let dateGroup = `${day} ${month} ${year}`;
  if (isToday) dateGroup = 'Today';
  else if (isYesterday) dateGroup = 'Yesterday';

  return { formatted, timeAgo, dateGroup, dateKey };
}

// Exact API Rate Card catalog from Customer Onboarding to Disbursement Chart (Direct standard rates)
export const DEFAULT_RATE_CARD = [
  // 01. Customer Onboarding APIs (Essential KYC & Verification)
  { api_name: 'PAN Advance', api_category: 'KYC_VERIFICATION', module_stage: 'ONBOARDING', service_provider: 'Bharat API Cloud', base_cost_inr: 2.00, gst_pct: 18.00, default_cost_inr: 2.36, description: 'PAN Card Advance Verification & Name Match' },
  { api_name: 'Aadhar DigiLocker', api_category: 'KYC_VERIFICATION', module_stage: 'ONBOARDING', service_provider: 'Bharat API Cloud', base_cost_inr: 3.00, gst_pct: 18.00, default_cost_inr: 3.54, description: 'UIDAI Aadhaar DigiLocker XML fetch with photo' },
  { api_name: 'Get UAN', api_category: 'EMPLOYMENT_CHECK', module_stage: 'ONBOARDING', service_provider: 'Bharat API Cloud', base_cost_inr: 2.79, gst_pct: 18.00, default_cost_inr: 3.29, description: 'Universal Account Number (UAN) lookup from phone/PAN' },
  { api_name: 'CKYC Get', api_category: 'KYC_VERIFICATION', module_stage: 'ONBOARDING', service_provider: 'Bharat API Cloud', base_cost_inr: 2.00, gst_pct: 18.00, default_cost_inr: 2.36, description: 'Central KYC search & basic identifier retrieval' },
  { api_name: 'Bank Acc no Verify (Advance)', api_category: 'BANK_ANALYSIS', module_stage: 'ONBOARDING', service_provider: 'Bharat API Cloud', base_cost_inr: 3.00, gst_pct: 18.00, default_cost_inr: 3.54, description: 'Advanced Bank Account & Beneficiary Name verification' },
  { api_name: 'IFSC to Bank', api_category: 'BANK_ANALYSIS', module_stage: 'ONBOARDING', service_provider: 'Bharat API Cloud', base_cost_inr: 1.00, gst_pct: 18.00, default_cost_inr: 1.18, description: 'IFSC code validation and branch lookup' },
  { api_name: 'Mobile Prefill', api_category: 'COMMUNICATION', module_stage: 'ONBOARDING', service_provider: 'Bharat API Cloud', base_cost_inr: 5.00, gst_pct: 18.00, default_cost_inr: 5.90, description: 'Applicant profile & address prefill from mobile' },

  // 02. Telecaller Onboarding Process (Risk & Background Verification)
  { api_name: 'IP Lookup Advance', api_category: 'FRAUD_CHECK', module_stage: 'TELECALLER', service_provider: 'Bharat API Cloud', base_cost_inr: 2.00, gst_pct: 18.00, default_cost_inr: 2.36, description: 'Advanced IP geolocation and fraud risk scoring' },
  { api_name: 'Reverse Geocoding', api_category: 'FRAUD_CHECK', module_stage: 'TELECALLER', service_provider: 'Bharat API Cloud', base_cost_inr: 2.00, gst_pct: 18.00, default_cost_inr: 2.36, description: 'Reverse GPS geo-coordinates to residential address match' },
  { api_name: 'Domain Age Checker', api_category: 'FRAUD_CHECK', module_stage: 'TELECALLER', service_provider: 'Bharat API Cloud', base_cost_inr: 2.00, gst_pct: 18.00, default_cost_inr: 2.36, description: 'Employer domain age, DNS stability, and fraud risk check' },
  { api_name: 'Official TransUnion CIBIL PDF', api_category: 'BUREAU_PULL', module_stage: 'TELECALLER', service_provider: 'Bharat API Cloud', base_cost_inr: 75.00, gst_pct: 18.00, default_cost_inr: 88.50, description: 'Official TransUnion CIBIL CIR report & PDF pull' },
  { api_name: 'Official Email Verify (without OTP)', api_category: 'EMPLOYMENT_CHECK', module_stage: 'TELECALLER', service_provider: 'Bharat API Cloud', base_cost_inr: 2.00, gst_pct: 18.00, default_cost_inr: 2.36, description: 'Corporate work email deliverability & corporate validation' },
  { api_name: 'UAN Employeement History', api_category: 'EMPLOYMENT_CHECK', module_stage: 'TELECALLER', service_provider: 'Bharat API Cloud', base_cost_inr: 3.80, gst_pct: 18.00, default_cost_inr: 4.48, description: 'EPFO employer service records and monthly contribution history' },
  { api_name: 'Mobile Prefill (4 Reference Numbers)', api_category: 'COMMUNICATION', module_stage: 'TELECALLER', service_provider: 'Bharat API Cloud', base_cost_inr: 20.00, gst_pct: 18.00, default_cost_inr: 23.60, description: '4 Reference contacts (2 Family + 1 Friend + 1 Office Colleague)' },

  // 03. FCU Onboarding Process (Banking & Identity Verification)
  { api_name: 'Mobile to VPA id', api_category: 'BANK_ANALYSIS', module_stage: 'FCU', service_provider: 'Bharat API Cloud', base_cost_inr: 2.80, gst_pct: 18.00, default_cost_inr: 3.30, description: 'Fetch registered UPI VPA handles from mobile number' },
  { api_name: 'Mobile to Bank (Advance)', api_category: 'BANK_ANALYSIS', module_stage: 'FCU', service_provider: 'Bharat API Cloud', base_cost_inr: 5.00, gst_pct: 18.00, default_cost_inr: 5.90, description: 'Discover bank accounts linked to applicant phone number' },
  { api_name: 'Bank Verification (Penny)', api_category: 'BANK_ANALYSIS', module_stage: 'FCU', service_provider: 'Bharat API Cloud', base_cost_inr: 3.00, gst_pct: 18.00, default_cost_inr: 3.54, description: 'IMPS ₹1 penny drop and bank account name verification' },
  { api_name: 'Aadhar without OTP', api_category: 'KYC_VERIFICATION', module_stage: 'FCU', service_provider: 'Bharat API Cloud', base_cost_inr: 8.00, gst_pct: 18.00, default_cost_inr: 9.44, description: 'Aadhaar biometric / non-OTP verification and data validation' },
  { api_name: 'CKYC Download', api_category: 'KYC_VERIFICATION', module_stage: 'FCU', service_provider: 'Bharat API Cloud', base_cost_inr: 2.65, gst_pct: 18.00, default_cost_inr: 3.13, description: 'Full CKYC document pack and photo download' },

  // 04. Credit Manager Onboarding Process (Financial Analysis)
  { api_name: 'Statement Analyzer AI (Advance)', api_category: 'BANK_ANALYSIS', module_stage: 'CREDIT', service_provider: 'Bharat API Cloud', base_cost_inr: 25.00, gst_pct: 18.00, default_cost_inr: 29.50, description: 'AI Bank Statement multi-month cashflow & salary parsing' }
];

let initPromise = null;
let syncPromise = null;

export const apiLogModel = {
  /**
   * Ensure necessary tables exist, populate default rate card, and backfill historical API calls
   */
  async ensureTablesAndSeed() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      try {
        // 1. Create api_rate_card table
        await pool.query(`
          CREATE TABLE IF NOT EXISTS \`api_rate_card\` (
            \`id\` INT AUTO_INCREMENT PRIMARY KEY,
            \`api_name\` VARCHAR(150) NOT NULL UNIQUE,
            \`api_category\` VARCHAR(100) NOT NULL,
            \`module_stage\` VARCHAR(50) NOT NULL,
            \`service_provider\` VARCHAR(100) NOT NULL,
            \`base_cost_inr\` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
            \`gst_pct\` DECIMAL(5, 2) NOT NULL DEFAULT 18.00,
            \`default_cost_inr\` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
            \`is_active\` TINYINT(1) DEFAULT 1,
            \`description\` VARCHAR(255) NULL,
            \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        // Ensure columns in api_rate_card
        try {
          await pool.query('ALTER TABLE api_rate_card ADD COLUMN base_cost_inr DECIMAL(10,2) NOT NULL DEFAULT 0.00 AFTER service_provider');
        } catch (e) {}
        try {
          await pool.query('ALTER TABLE api_rate_card ADD COLUMN gst_pct DECIMAL(5,2) NOT NULL DEFAULT 18.00 AFTER base_cost_inr');
        } catch (e) {}

        // 2. Create api_logs table
        await pool.query(`
          CREATE TABLE IF NOT EXISTS \`api_logs\` (
            \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            \`request_id\` VARCHAR(150) NOT NULL UNIQUE,
            \`module_stage\` ENUM('ONBOARDING', 'TELECALLER', 'FCU', 'CREDIT', 'ACCOUNTANT', 'SYSTEM') NOT NULL DEFAULT 'ONBOARDING',
            \`api_category\` VARCHAR(100) NOT NULL,
            \`api_name\` VARCHAR(150) NOT NULL,
            \`service_provider\` VARCHAR(100) NOT NULL DEFAULT 'Bharat API Cloud',
            \`user_id\` INT NULL,
            \`lead_id\` VARCHAR(100) NULL,
            \`application_id\` INT NULL,
            \`caller_name\` VARCHAR(150) NOT NULL DEFAULT 'System',
            \`caller_role\` VARCHAR(50) NOT NULL DEFAULT 'SYSTEM',
            \`caller_ip\` VARCHAR(50) DEFAULT '127.0.0.1',
            \`http_method\` VARCHAR(10) DEFAULT 'POST',
            \`endpoint_url\` VARCHAR(255) NULL,
            \`request_payload\` LONGTEXT NULL,
            \`response_payload\` LONGTEXT NULL,
            \`response_status_code\` INT DEFAULT 200,
            \`status\` ENUM('SUCCESS', 'FAILED', 'TIMEOUT', 'ERROR') NOT NULL DEFAULT 'SUCCESS',
            \`error_message\` TEXT NULL,
            \`base_cost\` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
            \`unit_cost\` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
            \`execution_time_ms\` INT DEFAULT 0,
            \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (\`id\`),
            KEY \`idx_api_created_at\` (\`created_at\`),
            KEY \`idx_api_module_stage\` (\`module_stage\`),
            KEY \`idx_api_name\` (\`api_name\`),
            KEY \`idx_api_status\` (\`status\`),
            KEY \`idx_api_user_lead\` (\`user_id\`, \`lead_id\`)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        // Ensure base_cost column in api_logs
        try {
          await pool.query('ALTER TABLE api_logs ADD COLUMN base_cost DECIMAL(10,2) NOT NULL DEFAULT 0.00 AFTER error_message');
        } catch (e) {}

        // 3. Seed / Update standard rate card (Set Bharat API Cloud)
        for (const item of DEFAULT_RATE_CARD) {
          await pool.query(`
            INSERT INTO api_rate_card (api_name, api_category, module_stage, service_provider, base_cost_inr, gst_pct, default_cost_inr, is_active, description)
            VALUES (?, ?, ?, 'Bharat API Cloud', ?, ?, ?, 1, ?)
            ON DUPLICATE KEY UPDATE
              api_category = VALUES(api_category),
              module_stage = VALUES(module_stage),
              service_provider = 'Bharat API Cloud',
              base_cost_inr = VALUES(base_cost_inr),
              gst_pct = VALUES(gst_pct),
              default_cost_inr = VALUES(default_cost_inr),
              description = VALUES(description)
          `, [item.api_name, item.api_category, item.module_stage, item.base_cost_inr, item.gst_pct, item.default_cost_inr, item.description]);
        }

        // Ensure all rate card and logs have Bharat API Cloud as provider
        try {
          await pool.query("UPDATE api_rate_card SET service_provider = 'Bharat API Cloud'");
          await pool.query("UPDATE api_logs SET service_provider = 'Bharat API Cloud'");
        } catch (e) {}

        // 4. Initial historical sync
        await this.backfillHistoricalLogs();
      } catch (err) {
        console.warn('[API Logs EnsureTables Warning]:', err.message);
      }
    })();
    return initPromise;
  },

  /**
   * Back-populate real historical API hits from existing DB tables matching exact rate card & 18% GST in real-time
   */
  async backfillHistoricalLogs() {
    if (syncPromise) {
      return syncPromise;
    }
    syncPromise = (async () => {
      try {
        // 01. Customer Onboarding: PAN & Aadhaar & Docs from customer_documents
        await pool.query(`
          INSERT IGNORE INTO api_logs (request_id, module_stage, api_category, api_name, service_provider, user_id, lead_id, caller_name, caller_role, base_cost, unit_cost, response_status_code, status, execution_time_ms, request_payload, response_payload, created_at)
          SELECT 
            CONCAT('REQ-DOC-', id) as request_id,
            'ONBOARDING' as module_stage,
            'KYC_VERIFICATION' as api_category,
            IF(doc_type = 'PAN', 'PAN Advance', IF(doc_type = 'AADHAAR', 'Aadhar DigiLocker', 'CKYC Get')) as api_name,
            'Bharat API Cloud' as service_provider,
            user_id,
            IF(lead_id IS NOT NULL, CONCAT('FL-LEAD-', lead_id), CONCAT('FL-LEAD-', user_id)) as lead_id,
            COALESCE(panel_verified_by, verified_by, 'Customer Self-KYC') as caller_name,
            'ONBOARDING' as caller_role,
            IF(doc_type = 'PAN', 2.00, IF(doc_type = 'AADHAAR', 3.00, 2.00)) as base_cost,
            IF(doc_type = 'PAN', 2.36, IF(doc_type = 'AADHAAR', 3.54, 2.36)) as unit_cost,
            200 as response_status_code,
            'SUCCESS' as status,
            320 as execution_time_ms,
            JSON_OBJECT('doc_type', COALESCE(doc_type, ''), 'file_name', COALESCE(file_name, ''), 'user_id', COALESCE(user_id, 0)) as request_payload,
            JSON_OBJECT('verification_status', COALESCE(panel_verification_status, 'VERIFIED')) as response_payload,
            COALESCE(created_at, NOW()) as created_at
          FROM customer_documents
        `).catch(() => {});

        // 02. Customer Onboarding: Get UAN
        await pool.query(`
          INSERT IGNORE INTO api_logs (request_id, module_stage, api_category, api_name, service_provider, user_id, lead_id, caller_name, caller_role, base_cost, unit_cost, response_status_code, status, execution_time_ms, request_payload, response_payload, created_at)
          SELECT 
            CONCAT('REQ-UAN-GET-', id) as request_id,
            'ONBOARDING' as module_stage,
            'EMPLOYMENT_CHECK' as api_category,
            'Get UAN' as api_name,
            'Bharat API Cloud' as service_provider,
            user_id,
            IF(lead_id IS NOT NULL, CONCAT('FL-LEAD-', lead_id), CONCAT('FL-LEAD-', user_id)) as lead_id,
            'Onboarding Engine' as caller_name,
            'ONBOARDING' as caller_role,
            2.79 as base_cost,
            3.29 as unit_cost,
            200 as response_status_code,
            IF(is_verified = 1 OR is_employed = 1, 'SUCCESS', 'FAILED') as status,
            410 as execution_time_ms,
            JSON_OBJECT('uan', COALESCE(uan, ''), 'user_id', COALESCE(user_id, 0)) as request_payload,
            api_response as response_payload,
            COALESCE(created_at, NOW()) as created_at
          FROM uan_details
        `).catch(() => {});

        // 03. Telecaller: Official TransUnion CIBIL PDF
        await pool.query(`
          INSERT IGNORE INTO api_logs (request_id, module_stage, api_category, api_name, service_provider, user_id, lead_id, caller_name, caller_role, base_cost, unit_cost, response_status_code, status, execution_time_ms, request_payload, response_payload, created_at)
          SELECT 
            CONCAT('REQ-CIBIL-PDF-', id) as request_id,
            'TELECALLER' as module_stage,
            'BUREAU_PULL' as api_category,
            'Official TransUnion CIBIL PDF' as api_name,
            'Bharat API Cloud' as service_provider,
            user_id,
            IF(lead_id IS NOT NULL, CONCAT('FL-LEAD-', lead_id), CONCAT('FL-LEAD-', user_id)) as lead_id,
            'Telecaller Risk Bureau Pull' as caller_name,
            'TELECALLER' as caller_role,
            75.00 as base_cost,
            88.50 as unit_cost,
            200 as response_status_code,
            'SUCCESS' as status,
            1250 as execution_time_ms,
            JSON_OBJECT('user_id', COALESCE(user_id, 0), 'inquiry_purpose', 'Payday Assessment') as request_payload,
            COALESCE(report_data, ai_summary) as response_payload,
            COALESCE(created_at, NOW()) as created_at
          FROM credit_report_details
        `).catch(() => {});

        // 04. FCU: Face Match Details
        await pool.query(`
          INSERT IGNORE INTO api_logs (request_id, module_stage, api_category, api_name, service_provider, user_id, lead_id, caller_name, caller_role, base_cost, unit_cost, response_status_code, status, execution_time_ms, request_payload, response_payload, created_at)
          SELECT 
            CONCAT('REQ-FACE-MATCH-', id) as request_id,
            'FCU' as module_stage,
            'KYC_VERIFICATION' as api_category,
            'Aadhar without OTP' as api_name,
            'Bharat API Cloud' as service_provider,
            user_id,
            IF(lead_id IS NOT NULL, CONCAT('FL-LEAD-', lead_id), CONCAT('FL-LEAD-', user_id)) as lead_id,
            'FCU Biometrics Desk' as caller_name,
            'FCU' as caller_role,
            8.00 as base_cost,
            9.44 as unit_cost,
            200 as response_status_code,
            IF(match_status = 'MATCHED' OR match_score >= 60, 'SUCCESS', 'FAILED') as status,
            580 as execution_time_ms,
            JSON_OBJECT('match_score', COALESCE(match_score, 0), 'user_id', COALESCE(user_id, 0)) as request_payload,
            raw_response as response_payload,
            COALESCE(created_at, NOW()) as created_at
          FROM face_match_details
        `).catch(() => {});

        // 05. Credit: Bank Statement Analyzer AI
        await pool.query(`
          INSERT IGNORE INTO api_logs (request_id, module_stage, api_category, api_name, service_provider, user_id, lead_id, caller_name, caller_role, base_cost, unit_cost, response_status_code, status, execution_time_ms, request_payload, response_payload, created_at)
          SELECT 
            CONCAT('REQ-BSA-AI-', id) as request_id,
            'CREDIT' as module_stage,
            'BANK_ANALYSIS' as api_category,
            'Statement Analyzer AI (Advance)' as api_name,
            'Bharat API Cloud' as service_provider,
            IF(lead_id IS NOT NULL AND lead_id REGEXP '^[0-9]+$', CAST(lead_id AS UNSIGNED), NULL) as user_id,
            lead_id,
            'Credit Statement Analyzer' as caller_name,
            'CREDIT' as caller_role,
            25.00 as base_cost,
            29.50 as unit_cost,
            200 as response_status_code,
            IF(status = 'COMPLETED', 'SUCCESS', 'FAILED') as status,
            2100 as execution_time_ms,
            JSON_OBJECT('lead_id', COALESCE(lead_id, ''), 'file_name', COALESCE(file_name, ''), 'request_id', COALESCE(request_id, '')) as request_payload,
            analysis_data as response_payload,
            COALESCE(created_at, NOW()) as created_at
          FROM bank_statement_analysis
        `).catch(() => {});

      } catch (err) {
        console.warn('[API Logs Backfill Warning]:', err.message);
      } finally {
        syncPromise = null;
      }
    })();
    return syncPromise;
  },

  /**
   * Universal Helper: Build SQL date conditions based on timeframe & custom range
   */
  buildDateCondition(timeframe = 'today', startDate = '', endDate = '', column = 'created_at') {
    let sql = '';
    const params = [];

    if (timeframe && timeframe !== 'all' && timeframe !== 'custom') {
      if (timeframe === 'today') {
        sql = ` AND DATE(${column}) = CURDATE() `;
      } else if (timeframe === 'yesterday') {
        sql = ` AND DATE(${column}) = DATE_SUB(CURDATE(), INTERVAL 1 DAY) `;
      } else if (timeframe === 'this_week') {
        sql = ` AND DATE(${column}) >= DATE_SUB(CURDATE(), INTERVAL (WEEKDAY(CURDATE())) DAY) `;
      } else if (timeframe === 'this_month') {
        sql = ` AND DATE_FORMAT(${column}, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m') `;
      } else if (timeframe === 'this_year') {
        sql = ` AND YEAR(${column}) = YEAR(CURDATE()) `;
      }
    } else if (startDate || endDate) {
      if (startDate && endDate) {
        sql = ` AND DATE(${column}) BETWEEN ? AND ? `;
        params.push(startDate, endDate);
      } else if (startDate) {
        sql = ` AND DATE(${column}) >= ? `;
        params.push(startDate);
      } else if (endDate) {
        sql = ` AND DATE(${column}) <= ? `;
        params.push(endDate);
      }
    }

    return { sql, params };
  },

  /**
   * Get Summary KPI Metrics across All 4 Modules & Timeframes (with 18% GST)
   */
  async getSummaryStats({ timeframe = 'today', startDate = '', endDate = '' } = {}) {
    await this.ensureTablesAndSeed();
    await this.backfillHistoricalLogs();

    // 1. Filtered Period Stats
    const { sql: dateSql, params: dateParams } = this.buildDateCondition(timeframe, startDate, endDate, 'l.created_at');

    const [filteredAggRows] = await pool.query(`
      SELECT 
        COUNT(*) as total_hits,
        COALESCE(SUM(base_cost), 0) as total_base_cost,
        COALESCE(SUM(unit_cost), 0) as total_cost,
        COALESCE(SUM(CASE WHEN status = 'SUCCESS' THEN 1 ELSE 0 END), 0) as success_hits,
        COALESCE(SUM(CASE WHEN status != 'SUCCESS' THEN 1 ELSE 0 END), 0) as failed_hits,
        COALESCE(SUM(CASE WHEN status != 'SUCCESS' THEN unit_cost ELSE 0 END), 0) as failed_cost,
        COUNT(DISTINCT l.user_id) as distinct_users_count,
        COALESCE(AVG(execution_time_ms), 0) as avg_latency_ms
      FROM api_logs l
      WHERE 1=1 ${dateSql}
    `, dateParams);

    const filteredAgg = filteredAggRows[0] || {};

    // 2. Separate Module Breakdowns for Filtered Period
    const [moduleAggRows] = await pool.query(`
      SELECT 
        module_stage,
        COUNT(*) as hits,
        COALESCE(SUM(base_cost), 0) as base_cost,
        COALESCE(SUM(unit_cost), 0) as cost,
        COALESCE(SUM(CASE WHEN status = 'SUCCESS' THEN 1 ELSE 0 END), 0) as success_hits,
        COALESCE(SUM(CASE WHEN status != 'SUCCESS' THEN 1 ELSE 0 END), 0) as failed_hits
      FROM api_logs l
      WHERE 1=1 ${dateSql}
      GROUP BY module_stage
    `, dateParams);

    const moduleMap = {};
    for (const r of moduleAggRows) {
      moduleMap[r.module_stage] = {
        hits: parseInt(r.hits, 10),
        baseCost: parseFloat(r.base_cost),
        cost: parseFloat(r.cost),
        gstCost: parseFloat((r.cost - r.base_cost).toFixed(2)),
        successHits: parseInt(r.success_hits, 10),
        failedHits: parseInt(r.failed_hits, 10)
      };
    }

    // 3. Timeframe Benchmarks: Today, Yesterday, This Week, This Month, This Year, All-Time
    const [todayRows] = await pool.query(`
      SELECT COUNT(*) as hits, COALESCE(SUM(base_cost), 0) as base_cost, COALESCE(SUM(unit_cost), 0) as cost 
      FROM api_logs 
      WHERE DATE(created_at) = CURDATE()
    `);
    const [yesterdayRows] = await pool.query(`
      SELECT COUNT(*) as hits, COALESCE(SUM(base_cost), 0) as base_cost, COALESCE(SUM(unit_cost), 0) as cost 
      FROM api_logs 
      WHERE DATE(created_at) = DATE_SUB(CURDATE(), INTERVAL 1 DAY)
    `);
    const [thisWeekRows] = await pool.query(`
      SELECT COUNT(*) as hits, COALESCE(SUM(base_cost), 0) as base_cost, COALESCE(SUM(unit_cost), 0) as cost 
      FROM api_logs 
      WHERE DATE(created_at) >= DATE_SUB(CURDATE(), INTERVAL (WEEKDAY(CURDATE())) DAY)
    `);
    const [thisMonthRows] = await pool.query(`
      SELECT COUNT(*) as hits, COALESCE(SUM(base_cost), 0) as base_cost, COALESCE(SUM(unit_cost), 0) as cost 
      FROM api_logs 
      WHERE DATE_FORMAT(created_at, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')
    `);
    const [thisYearRows] = await pool.query(`
      SELECT COUNT(*) as hits, COALESCE(SUM(base_cost), 0) as base_cost, COALESCE(SUM(unit_cost), 0) as cost 
      FROM api_logs 
      WHERE YEAR(created_at) = YEAR(CURDATE())
    `);
    const [allTimeRows] = await pool.query(`
      SELECT COUNT(*) as hits, COALESCE(SUM(base_cost), 0) as base_cost, COALESCE(SUM(unit_cost), 0) as cost 
      FROM api_logs
    `);

    // Department Specifics (01 Onboarding, 02 Telecaller, 03 FCU, 04 Credit)
    const onboarding = moduleMap['ONBOARDING'] || { hits: 0, baseCost: 0, cost: 0, gstCost: 0, successHits: 0, failedHits: 0 };
    const telecaller = moduleMap['TELECALLER'] || { hits: 0, baseCost: 0, cost: 0, gstCost: 0, successHits: 0, failedHits: 0 };
    const fcu = moduleMap['FCU'] || { hits: 0, baseCost: 0, cost: 0, gstCost: 0, successHits: 0, failedHits: 0 };
    const credit = moduleMap['CREDIT'] || { hits: 0, baseCost: 0, cost: 0, gstCost: 0, successHits: 0, failedHits: 0 };

    const totalFilteredHits = parseInt(filteredAgg.total_hits || 0, 10);
    const totalFilteredBaseCost = parseFloat(filteredAgg.total_base_cost || 0);
    const totalFilteredCost = parseFloat(filteredAgg.total_cost || 0);
    const totalFilteredGst = parseFloat((totalFilteredCost - totalFilteredBaseCost).toFixed(2));
    const distinctUsers = parseInt(filteredAgg.distinct_users_count || 1, 10) || 1;
    const avgCostPerUser = totalFilteredCost > 0 && distinctUsers > 0 ? (totalFilteredCost / distinctUsers).toFixed(2) : '0.00';

    const successHits = parseInt(filteredAgg.success_hits || 0, 10);
    const failedHits = parseInt(filteredAgg.failed_hits || 0, 10);
    const successRate = totalFilteredHits > 0 ? ((successHits / totalFilteredHits) * 100).toFixed(1) : '100.0';

    return {
      today: {
        hits: parseInt(todayRows[0]?.hits || 0, 10),
        baseCost: parseFloat(todayRows[0]?.base_cost || 0),
        cost: parseFloat(todayRows[0]?.cost || 0),
        gstCost: parseFloat(((todayRows[0]?.cost || 0) - (todayRows[0]?.base_cost || 0)).toFixed(2))
      },
      yesterday: {
        hits: parseInt(yesterdayRows[0]?.hits || 0, 10),
        baseCost: parseFloat(yesterdayRows[0]?.base_cost || 0),
        cost: parseFloat(yesterdayRows[0]?.cost || 0),
        gstCost: parseFloat(((yesterdayRows[0]?.cost || 0) - (yesterdayRows[0]?.base_cost || 0)).toFixed(2))
      },
      thisWeek: {
        hits: parseInt(thisWeekRows[0]?.hits || 0, 10),
        baseCost: parseFloat(thisWeekRows[0]?.base_cost || 0),
        cost: parseFloat(thisWeekRows[0]?.cost || 0),
        gstCost: parseFloat(((thisWeekRows[0]?.cost || 0) - (thisWeekRows[0]?.base_cost || 0)).toFixed(2))
      },
      thisMonth: {
        hits: parseInt(thisMonthRows[0]?.hits || 0, 10),
        baseCost: parseFloat(thisMonthRows[0]?.base_cost || 0),
        cost: parseFloat(thisMonthRows[0]?.cost || 0),
        gstCost: parseFloat(((thisMonthRows[0]?.cost || 0) - (thisMonthRows[0]?.base_cost || 0)).toFixed(2))
      },
      thisYear: {
        hits: parseInt(thisYearRows[0]?.hits || 0, 10),
        baseCost: parseFloat(thisYearRows[0]?.base_cost || 0),
        cost: parseFloat(thisYearRows[0]?.cost || 0),
        gstCost: parseFloat(((thisYearRows[0]?.cost || 0) - (thisYearRows[0]?.base_cost || 0)).toFixed(2))
      },
      allTime: {
        hits: parseInt(allTimeRows[0]?.hits || 0, 10),
        baseCost: parseFloat(allTimeRows[0]?.base_cost || 0),
        cost: parseFloat(allTimeRows[0]?.cost || 0),
        gstCost: parseFloat(((allTimeRows[0]?.cost || 0) - (allTimeRows[0]?.base_cost || 0)).toFixed(2))
      },
      filtered: {
        timeframe,
        startDate,
        endDate,
        totalHits: totalFilteredHits,
        totalBaseCost: totalFilteredBaseCost,
        totalCost: totalFilteredCost,
        totalGst: totalFilteredGst,
        successHits,
        failedHits,
        failedCost: parseFloat(filteredAgg.failed_cost || 0),
        successRate: parseFloat(successRate),
        avgCostPerUser: parseFloat(avgCostPerUser),
        distinctUsers,
        avgLatencyMs: Math.round(filteredAgg.avg_latency_ms || 0)
      },
      modules: {
        onboarding: {
          ...onboarding,
          sharePct: totalFilteredCost > 0 ? ((onboarding.cost / totalFilteredCost) * 100).toFixed(1) : '0'
        },
        telecaller: {
          ...telecaller,
          sharePct: totalFilteredCost > 0 ? ((telecaller.cost / totalFilteredCost) * 100).toFixed(1) : '0'
        },
        fcu: {
          ...fcu,
          sharePct: totalFilteredCost > 0 ? ((fcu.cost / totalFilteredCost) * 100).toFixed(1) : '0'
        },
        credit: {
          ...credit,
          sharePct: totalFilteredCost > 0 ? ((credit.cost / totalFilteredCost) * 100).toFixed(1) : '0'
        }
      },
      // Target Benchmark Constants from the standard chart:
      benchmark: {
        onboardingBase: 18.79,
        onboardingWithGst: 22.17,
        telecallerBase: 106.80,
        telecallerWithGst: 126.02,
        fcuBase: 21.45,
        fcuWithGst: 25.31,
        creditBase: 25.00,
        creditWithGst: 29.50,
        totalBasePerCustomer: 172.04,
        totalWithGstPerCustomer: 203.01
      }
    };
  },

  /**
   * Get Paginated, Searchable & Multi-Filtered Detailed API Logs
   */
  async getLogs({
    page = 1,
    limit = 50,
    search = '',
    module = 'all',
    apiName = 'all',
    serviceProvider = 'all',
    status = 'all',
    timeframe = 'today',
    startDate = '',
    endDate = '',
    sortBy = 'id',
    sortOrder = 'DESC'
  } = {}) {
    await this.ensureTablesAndSeed();
    await this.backfillHistoricalLogs();

    const offset = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    let baseQuery = `
      FROM api_logs l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN leads ld ON (l.lead_id = CAST(ld.id AS CHAR) OR l.lead_id COLLATE utf8mb4_unicode_ci = ld.lead_number COLLATE utf8mb4_unicode_ci)
      WHERE 1=1
    `;

    const params = [];

    // Search filter
    if (search && search.trim()) {
      baseQuery += ` AND (
        l.request_id LIKE ? 
        OR l.api_name LIKE ? 
        OR l.service_provider LIKE ? 
        OR l.caller_name LIKE ? 
        OR l.lead_id LIKE ? 
        OR u.mobile_number LIKE ? 
        OR u.name LIKE ? 
        OR ld.lead_number LIKE ? 
        OR CAST(l.user_id AS CHAR) LIKE ?
      ) `;
      const s = `%${search.trim()}%`;
      params.push(s, s, s, s, s, s, s, s, s);
    }

    // Module / Stage filter
    if (module && module !== 'all') {
      baseQuery += ` AND l.module_stage = ? `;
      params.push(module.toUpperCase());
    }

    // API Name filter
    if (apiName && apiName !== 'all') {
      baseQuery += ` AND l.api_name = ? `;
      params.push(apiName);
    }

    // Service Provider filter
    if (serviceProvider && serviceProvider !== 'all') {
      baseQuery += ` AND l.service_provider = ? `;
      params.push(serviceProvider);
    }

    // Status filter
    if (status && status !== 'all') {
      baseQuery += ` AND l.status = ? `;
      params.push(status.toUpperCase());
    }

    // Timeframe & Date filter
    const { sql: dateSql, params: dateParams } = this.buildDateCondition(timeframe, startDate, endDate, 'l.created_at');
    baseQuery += dateSql;
    params.push(...dateParams);

    // Total Count
    const [countResult] = await pool.query(`SELECT COUNT(*) as total, COALESCE(SUM(l.unit_cost), 0) as total_cost, COALESCE(SUM(l.base_cost), 0) as total_base_cost ${baseQuery}`, params);
    const totalCount = countResult[0]?.total || 0;
    const totalCost = parseFloat(countResult[0]?.total_cost || 0);
    const totalBaseCost = parseFloat(countResult[0]?.total_base_cost || 0);

    // Fetch Paginated Rows
    const safeSortBy = ['id', 'created_at', 'unit_cost', 'base_cost', 'execution_time_ms', 'api_name', 'module_stage'].includes(sortBy) ? sortBy : 'id';
    const safeSortOrder = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const dataQuery = `
      SELECT 
        l.id,
        l.request_id,
        l.module_stage,
        l.api_category,
        l.api_name,
        l.service_provider,
        l.user_id,
        l.lead_id,
        l.application_id,
        l.caller_name,
        l.caller_role,
        l.caller_ip,
        l.http_method,
        l.endpoint_url,
        l.response_status_code,
        l.status,
        l.error_message,
        l.base_cost,
        l.unit_cost,
        l.execution_time_ms,
        l.created_at,
        u.mobile_number,
        u.name as customer_name,
        ld.lead_number
      ${baseQuery}
      ORDER BY l.${safeSortBy} ${safeSortOrder}
      LIMIT ? OFFSET ?
    `;

    const dataParams = [...params, parseInt(limit, 10), parseInt(offset, 10)];
    const [rows] = await pool.query(dataQuery, dataParams);

    // Distinct Filter Options
    const [distinctApiNames] = await pool.query('SELECT DISTINCT api_name FROM api_logs ORDER BY api_name ASC');
    const [distinctProviders] = await pool.query('SELECT DISTINCT service_provider FROM api_logs ORDER BY service_provider ASC');

    return {
      data: rows.map(r => {
        const timeMeta = formatISTTime(r.created_at);
        const targetLead = r.lead_id || r.lead_number || (r.user_id ? `FL-LEAD-${r.user_id}` : null);
        const targetApp = r.application_number || (r.user_id ? `APP-${r.user_id}` : null);

        let customerLabel = 'General Operation';
        if (r.customer_name) {
          customerLabel = `${r.customer_name} (${r.mobile_number || targetLead || 'CUST-' + r.user_id})`;
        } else if (r.mobile_number) {
          customerLabel = `Applicant ${r.mobile_number}`;
        } else if (targetLead) {
          customerLabel = targetLead;
        } else if (r.user_id) {
          customerLabel = `User #${r.user_id}`;
        }

        const bCost = parseFloat(r.base_cost || 0);
        const uCost = parseFloat(r.unit_cost || 0);
        const gstVal = parseFloat((uCost - bCost).toFixed(2));

        return {
          id: `API-${String(r.id).padStart(6, '0')}`,
          dbId: r.id,
          requestId: r.request_id,
          moduleStage: r.module_stage,
          apiCategory: r.api_category,
          apiName: r.api_name,
          serviceProvider: r.service_provider,
          userId: r.user_id,
          leadId: targetLead,
          appId: targetApp,
          customerName: r.customer_name || null,
          customerMobile: r.mobile_number || null,
          customerLabel,
          callerName: r.caller_name || 'System Engine',
          callerRole: r.caller_role || 'SYSTEM',
          callerIp: r.caller_ip || '127.0.0.1',
          httpMethod: r.http_method || 'POST',
          endpointUrl: r.endpoint_url || `/api/v1/${r.api_category?.toLowerCase() || 'verification'}`,
          responseStatusCode: r.response_status_code || 200,
          status: r.status || 'SUCCESS',
          errorMessage: r.error_message || null,
          baseCost: bCost,
          unitCost: uCost,
          gstCost: gstVal,
          executionTimeMs: parseInt(r.execution_time_ms || 0, 10),
          time: timeMeta.formatted,
          timeAgo: timeMeta.timeAgo,
          dateGroup: timeMeta.dateGroup,
          dateKey: timeMeta.dateKey,
          rawTime: r.created_at
        };
      }),
      pagination: {
        total: totalCount,
        totalCost,
        totalBaseCost,
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        totalPages: Math.ceil(totalCount / parseInt(limit, 10)) || 1
      },
      filterOptions: {
        apiNames: distinctApiNames.map(a => a.api_name).filter(Boolean),
        serviceProviders: distinctProviders.map(p => p.service_provider).filter(Boolean)
      }
    };
  },

  /**
   * Get Service Breakdown Matrix (All 20 Standard Rate Card APIs in Exact Stage Order with live stats)
   */
  async getServiceBreakdown({ timeframe = 'today', startDate = '', endDate = '' } = {}) {
    await this.ensureTablesAndSeed();
    await this.backfillHistoricalLogs();

    const { sql: dateSql, params: dateParams } = this.buildDateCondition(timeframe, startDate, endDate, 'l.created_at');

    const [rows] = await pool.query(`
      SELECT 
        rc.id as rate_card_id,
        rc.api_name,
        rc.api_category,
        rc.module_stage,
        rc.service_provider,
        rc.base_cost_inr as base_cost,
        rc.default_cost_inr as unit_cost,
        rc.description,
        COUNT(l.id) as total_hits,
        COALESCE(SUM(l.base_cost), 0) as total_base_cost,
        COALESCE(SUM(l.unit_cost), 0) as total_cost,
        COALESCE(SUM(CASE WHEN l.status = 'SUCCESS' THEN 1 ELSE 0 END), 0) as success_hits,
        COALESCE(SUM(CASE WHEN l.status != 'SUCCESS' AND l.id IS NOT NULL THEN 1 ELSE 0 END), 0) as failed_hits,
        COALESCE(AVG(l.execution_time_ms), 0) as avg_latency_ms
      FROM api_rate_card rc
      LEFT JOIN api_logs l ON rc.api_name = l.api_name ${dateSql}
      WHERE rc.is_active = 1
      GROUP BY rc.id, rc.api_name, rc.api_category, rc.module_stage, rc.service_provider, rc.base_cost_inr, rc.default_cost_inr, rc.description
      ORDER BY 
        CASE rc.module_stage
          WHEN 'ONBOARDING' THEN 1
          WHEN 'TELECALLER' THEN 2
          WHEN 'FCU' THEN 3
          WHEN 'CREDIT' THEN 4
          ELSE 5
        END ASC,
        rc.id ASC
    `, dateParams);

    return rows.map(r => {
      const hits = parseInt(r.total_hits, 10);
      const successHits = parseInt(r.success_hits, 10);
      const successRate = hits > 0 ? ((successHits / hits) * 100).toFixed(1) : '100.0';
      const bCost = parseFloat(r.base_cost || 0);
      const uCost = parseFloat(r.unit_cost || 0);
      const totBase = parseFloat(r.total_base_cost || 0);
      const totCost = parseFloat(r.total_cost || 0);

      return {
        rateCardId: r.rate_card_id,
        apiName: r.api_name,
        apiCategory: r.api_category,
        moduleStage: r.module_stage,
        serviceProvider: r.service_provider,
        description: r.description,
        baseCost: bCost,
        unitCost: uCost,
        gstPct: 18,
        totalHits: hits,
        totalBaseCost: totBase,
        totalCost: totCost,
        totalGstCost: parseFloat((totCost - totBase).toFixed(2)),
        successHits,
        failedHits: parseInt(r.failed_hits, 10),
        successRate: parseFloat(successRate),
        avgLatencyMs: Math.round(r.avg_latency_ms || 0)
      };
    });
  },

  /**
   * Get Full Log Details (Including Request & Response JSON payloads)
   */
  async getLogDetails(id) {
    const cleanId = String(id).replace(/^API-0*/i, '');
    const [rows] = await pool.query(`
      SELECT 
        l.*,
        u.mobile_number,
        u.lead_number,
        u.application_number,
        p.full_name as customer_name
      FROM api_logs l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN user_profiles p ON l.user_id = p.user_id
      WHERE l.id = ? OR l.request_id = ?
      LIMIT 1
    `, [cleanId, id]);

    if (!rows || rows.length === 0) return null;
    const r = rows[0];
    const timeMeta = formatISTTime(r.created_at);

    let reqJson = null;
    let resJson = null;

    if (r.request_payload) {
      try {
        reqJson = JSON.parse(r.request_payload);
      } catch {
        reqJson = { raw: r.request_payload };
      }
    }

    if (r.response_payload) {
      try {
        resJson = JSON.parse(r.response_payload);
      } catch {
        resJson = { raw: r.response_payload };
      }
    }

    const bCost = parseFloat(r.base_cost || 0);
    const uCost = parseFloat(r.unit_cost || 0);

    return {
      id: `API-${String(r.id).padStart(6, '0')}`,
      dbId: r.id,
      requestId: r.request_id,
      moduleStage: r.module_stage,
      apiCategory: r.api_category,
      apiName: r.api_name,
      serviceProvider: r.service_provider,
      userId: r.user_id,
      leadId: r.lead_id,
      customerName: r.customer_name,
      customerMobile: r.mobile_number,
      callerName: r.caller_name,
      callerRole: r.caller_role,
      callerIp: r.caller_ip,
      httpMethod: r.http_method,
      endpointUrl: r.endpoint_url,
      responseStatusCode: r.response_status_code,
      status: r.status,
      errorMessage: r.error_message,
      baseCost: bCost,
      unitCost: uCost,
      gstCost: parseFloat((uCost - bCost).toFixed(2)),
      executionTimeMs: r.execution_time_ms,
      requestPayload: reqJson,
      responsePayload: resJson,
      time: timeMeta.formatted,
      timeAgo: timeMeta.timeAgo,
      rawTime: r.created_at
    };
  },

  /**
   * Get Active API Rate Card Catalog
   */
  async getRateCard() {
    await this.ensureTablesAndSeed();
    const [rows] = await pool.query(`
      SELECT 
        id,
        api_name,
        api_category,
        module_stage,
        service_provider,
        base_cost_inr,
        gst_pct,
        default_cost_inr,
        is_active,
        description,
        updated_at
      FROM api_rate_card
      ORDER BY module_stage ASC, base_cost_inr DESC
    `);
    return rows.map(r => ({
      id: r.id,
      apiName: r.api_name,
      apiCategory: r.api_category,
      moduleStage: r.module_stage,
      serviceProvider: r.service_provider,
      baseCostInr: parseFloat(r.base_cost_inr || 0),
      gstPct: parseFloat(r.gst_pct || 18.00),
      defaultCostInr: parseFloat(r.default_cost_inr || 0),
      isActive: Boolean(r.is_active),
      description: r.description,
      updatedAt: r.updated_at
    }));
  },

  /**
   * Update Rate Card Item Price
   */
  async updateRateCard(rates = []) {
    if (!Array.isArray(rates) || rates.length === 0) return false;
    for (const r of rates) {
      if (r.id && (r.baseCostInr !== undefined || r.defaultCostInr !== undefined)) {
        const baseCost = r.baseCostInr !== undefined ? parseFloat(r.baseCostInr) : null;
        const gstPct = r.gstPct !== undefined ? parseFloat(r.gstPct) : 18.00;
        const defaultCost = r.defaultCostInr !== undefined ? parseFloat(r.defaultCostInr) : (baseCost !== null ? Number((baseCost * (1 + gstPct / 100)).toFixed(2)) : null);

        await pool.query(`
          UPDATE api_rate_card
          SET 
            base_cost_inr = COALESCE(?, base_cost_inr),
            gst_pct = COALESCE(?, gst_pct),
            default_cost_inr = COALESCE(?, default_cost_inr),
            is_active = COALESCE(?, is_active),
            description = COALESCE(?, description)
          WHERE id = ?
        `, [baseCost, gstPct, defaultCost, r.isActive !== undefined ? (r.isActive ? 1 : 0) : null, r.description || null, r.id]);
      }
    }
    return true;
  },

  /**
   * Reusable Logger Helper for any backend service
   */
  async logApiCall({
    requestId = `REQ-${Date.now()}`,
    moduleStage = 'ONBOARDING',
    apiCategory = 'KYC_VERIFICATION',
    apiName = 'Generic API',
    serviceProvider = 'Friendly Salary Gateway',
    userId = null,
    leadId = null,
    applicationId = null,
    callerName = 'System',
    callerRole = 'SYSTEM',
    callerIp = '127.0.0.1',
    httpMethod = 'POST',
    endpointUrl = null,
    requestPayload = null,
    responsePayload = null,
    responseStatusCode = 200,
    status = 'SUCCESS',
    errorMessage = null,
    baseCost = null,
    unitCost = null,
    executionTimeMs = 0
  }) {
    try {
      let finalBaseCost = baseCost;
      let finalUnitCost = unitCost;

      if (finalUnitCost === null || finalUnitCost === undefined || finalBaseCost === null || finalBaseCost === undefined) {
        const [card] = await pool.query('SELECT base_cost_inr, default_cost_inr FROM api_rate_card WHERE api_name = ? LIMIT 1', [apiName]);
        if (card && card[0]) {
          if (finalBaseCost === null || finalBaseCost === undefined) finalBaseCost = card[0].base_cost_inr || 0.00;
          if (finalUnitCost === null || finalUnitCost === undefined) finalUnitCost = card[0].default_cost_inr || 0.00;
        } else {
          if (finalBaseCost === null || finalBaseCost === undefined) finalBaseCost = 0.00;
          if (finalUnitCost === null || finalUnitCost === undefined) finalUnitCost = Number((finalBaseCost * 1.18).toFixed(2));
        }
      }

      const reqStr = typeof requestPayload === 'object' ? JSON.stringify(requestPayload) : requestPayload;
      const resStr = typeof responsePayload === 'object' ? JSON.stringify(responsePayload) : responsePayload;

      const [res] = await pool.query(`
        INSERT INTO api_logs (
          request_id, module_stage, api_category, api_name, service_provider,
          user_id, lead_id, application_id, caller_name, caller_role, caller_ip,
          http_method, endpoint_url, request_payload, response_payload,
          response_status_code, status, error_message, base_cost, unit_cost, execution_time_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        requestId, moduleStage.toUpperCase(), apiCategory, apiName, serviceProvider,
        userId, leadId, applicationId, callerName, callerRole.toUpperCase(), callerIp,
        httpMethod, endpointUrl, reqStr, resStr,
        responseStatusCode, status.toUpperCase(), errorMessage, finalBaseCost, finalUnitCost, executionTimeMs
      ]);

      return res.insertId;
    } catch (err) {
      console.warn('[logApiCall Error]:', err.message);
      return null;
    }
  },

  async getAnalyticsSummary() {
    return this.getSummaryStats();
  },

  async getLiveStream(limit = 10) {
    const res = await this.getLogs({ limit, page: 1, sortBy: 'id', sortOrder: 'DESC' });
    return res.data;
  },

  async getExportRows(params = {}) {
    const res = await this.getLogs({ ...params, limit: 5000 });
    return res.data;
  },

  async getStageAnalytics() {
    try {
      const [rows] = await pool.query(`
        SELECT 
          module_stage,
          COUNT(*) as total_calls,
          SUM(CASE WHEN status = 'SUCCESS' THEN 1 ELSE 0 END) as success_calls,
          SUM(CASE WHEN status != 'SUCCESS' THEN 1 ELSE 0 END) as failed_calls,
          COALESCE(SUM(unit_cost), 0) as total_cost,
          COALESCE(AVG(execution_time_ms), 0) as avg_latency
        FROM api_logs
        GROUP BY module_stage
      `);
      return rows;
    } catch {
      return [];
    }
  },

  async getRateCards() {
    try {
      const [rows] = await pool.query('SELECT * FROM api_rate_card ORDER BY id ASC');
      return rows;
    } catch {
      return [];
    }
  }
};

export default apiLogModel;
