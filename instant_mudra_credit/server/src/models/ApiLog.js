import { pool } from "../config/db.js";

let tableEnsured = false;

export const ApiLogModel = {
  // api_logs is reserved for third-party provider API hits, never internal panel actions.
  async ensureTable() {
    if (tableEnsured) return true;
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS \`api_logs\` (
          \`id\` bigint unsigned NOT NULL AUTO_INCREMENT,
          \`request_id\` varchar(150) DEFAULT NULL,
          \`module_stage\` enum('ONBOARDING','TELECALLER','SANCTION','CREDIT','ACCOUNTANT','SYSTEM') DEFAULT NULL,
          \`api_category\` varchar(100) DEFAULT NULL,
          \`api_name\` varchar(150) NOT NULL,
          \`service_provider\` varchar(100) DEFAULT NULL,
          \`user_id\` int DEFAULT NULL,
          \`lead_id\` varchar(100) DEFAULT NULL,
          \`application_id\` int DEFAULT NULL,
          \`caller_name\` varchar(150) DEFAULT NULL,
          \`caller_role\` varchar(50) DEFAULT NULL,
          \`caller_ip\` varchar(50) DEFAULT NULL,
          \`http_method\` varchar(10) DEFAULT 'POST',
          \`endpoint_url\` varchar(255) DEFAULT NULL,
          \`request_payload\` longtext DEFAULT NULL,
          \`response_payload\` longtext DEFAULT NULL,
          \`response_status_code\` int DEFAULT NULL,
          \`status\` enum('SUCCESS','FAILED','TIMEOUT','ERROR') NOT NULL DEFAULT 'SUCCESS',
          \`error_message\` text DEFAULT NULL,
          \`base_cost\` decimal(10,2) DEFAULT NULL,
          \`unit_cost\` decimal(10,2) DEFAULT NULL,
          \`execution_time_ms\` int DEFAULT NULL,
          \`created_at\` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (\`id\`),
          KEY \`idx_api_logs_lead\` (\`lead_id\`),
          KEY \`idx_api_logs_user\` (\`user_id\`),
          KEY \`idx_api_logs_api\` (\`api_name\`),
          KEY \`idx_api_logs_status\` (\`status\`),
          KEY \`idx_api_logs_created\` (\`created_at\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
      `);
      tableEnsured = true;
      return true;
    } catch (err) {
      console.warn("ApiLogModel.ensureTable notice:", err.message);
      return false;
    }
  },

  // Record a Third-Party API hit (IDSPay, Bureau, CKYC, Banking, EPFO, etc.)
  async log({
    requestId = null,
    moduleStage = "CREDIT",
    apiCategory = "KYC_VERIFICATION",
    apiName,
    serviceProvider = "Credit Gateway",
    userId = null,
    leadId = null,
    applicationId = null,
    callerName = null,
    userName = null,
    callerRole = "CREDIT",
    callerIp = null,
    ipAddress = null,
    httpMethod = null,
    method = "POST",
    endpointUrl = null,
    endpoint = null,
    requestPayload = null,
    responsePayload = null,
    responseStatusCode = null,
    statusCode = 200,
    status = "SUCCESS", // "SUCCESS" | "FAILED" | "TIMEOUT" | "ERROR"
    errorMessage = null,
    baseCost = null,
    unitCost = null,
    executionTimeMs = null,
  }) {
    try {
      await this.ensureTable();

      // Normalize status to valid MySQL ENUM ('SUCCESS','FAILED','TIMEOUT','ERROR')
      let normStatus = "SUCCESS";
      const stUpper = String(status || "").toUpperCase();
      if (stUpper.includes("FAIL")) normStatus = "FAILED";
      else if (stUpper.includes("TIME")) normStatus = "TIMEOUT";
      else if (stUpper.includes("ERR")) normStatus = "ERROR";

      // Normalize payloads to safe strings
      let safeReq = null;
      if (requestPayload !== null && requestPayload !== undefined) {
        safeReq = typeof requestPayload === "string" ? requestPayload : JSON.stringify(requestPayload);
      }
      let safeRes = null;
      if (responsePayload !== null && responsePayload !== undefined) {
        safeRes = typeof responsePayload === "string" ? responsePayload : JSON.stringify(responsePayload);
      }

      // Normalize identifier values
      let cleanLeadId = leadId ? String(leadId) : null;
      let cleanUserId = userId ? parseInt(userId, 10) || null : null;
      let cleanAppId = applicationId ? parseInt(applicationId, 10) || null : null;
      if (!cleanAppId && cleanLeadId && /^\d+$/.test(cleanLeadId)) {
        cleanAppId = parseInt(cleanLeadId, 10);
      }

      const finalRequestId = requestId || `REQ-CREDIT-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const finalMethod = (httpMethod || method || "POST").toUpperCase();
      const finalEndpoint = endpointUrl || endpoint || null;
      const finalStatusCode = responseStatusCode !== null && responseStatusCode !== undefined
        ? Number(responseStatusCode)
        : (statusCode !== null && statusCode !== undefined ? Number(statusCode) : (normStatus === "SUCCESS" ? 200 : 500));
      const finalCallerName = callerName || userName || "Credit Officer";
      const finalCallerIp = callerIp || ipAddress || null;

      const [result] = await pool.query(
        `INSERT INTO api_logs (
          request_id, module_stage, api_category, api_name, service_provider,
          user_id, lead_id, application_id, caller_name, caller_role,
          caller_ip, http_method, endpoint_url, request_payload, response_payload,
          response_status_code, status, error_message, base_cost, unit_cost,
          execution_time_ms, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          finalRequestId,
          moduleStage || "CREDIT",
          apiCategory || "KYC_VERIFICATION",
          apiName || "THIRD_PARTY_API",
          serviceProvider || "Credit Gateway",
          cleanUserId,
          cleanLeadId,
          cleanAppId,
          finalCallerName,
          callerRole || "CREDIT",
          finalCallerIp,
          finalMethod,
          finalEndpoint,
          safeReq,
          safeRes,
          finalStatusCode,
          normStatus,
          errorMessage || null,
          baseCost !== null && baseCost !== undefined ? Number(baseCost) : 0.00,
          unitCost !== null && unitCost !== undefined ? Number(unitCost) : 0.00,
          executionTimeMs || null,
        ]
      );

      return result.insertId;
    } catch (err) {
      console.error("ApiLogModel.log Error:", err.message);
      return null;
    }
  },

  // Fetch recent third-party API logs
  async getRecentLogs(limit = 100, apiName = null, status = null, moduleStage = null) {
    try {
      await this.ensureTable();

      let sql = "SELECT * FROM api_logs WHERE 1=1";
      const params = [];

      if (apiName) {
        sql += " AND api_name = ?";
        params.push(apiName);
      }
      if (status) {
        sql += " AND status = ?";
        params.push(status);
      }
      if (moduleStage) {
        sql += " AND module_stage = ?";
        params.push(moduleStage);
      }

      sql += " ORDER BY id DESC LIMIT ?";
      params.push(Math.min(Number(limit) || 100, 500));

      const [rows] = await pool.query(sql, params);
      return rows || [];
    } catch (err) {
      console.error("ApiLogModel.getRecentLogs Error:", err.message);
      return [];
    }
  },
};
