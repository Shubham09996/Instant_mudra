"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.trackThirdPartyApi = exports.logApiCall = void 0;
const db_1 = __importDefault(require("../config/db"));

// In-memory cache for api_rate_card to avoid hammering the DB on every single API log
let rateCardCache = null;
let lastRateCardFetch = 0;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

const getRateCardItem = async (apiName, apiCategory) => {
    try {
        const now = Date.now();
        if (!rateCardCache || (now - lastRateCardFetch > CACHE_TTL_MS)) {
            const [rows] = await db_1.default.query("SELECT * FROM api_rate_card WHERE is_active = 1");
            if (Array.isArray(rows)) {
                rateCardCache = rows;
                lastRateCardFetch = now;
            }
        }
        if (Array.isArray(rateCardCache)) {
            const apiNameLower = (apiName || '').toLowerCase().trim();
            const categoryLower = (apiCategory || '').toLowerCase().trim();

            // 1. Exact API name match
            let match = rateCardCache.find(r => r.api_name && r.api_name.toLowerCase().trim() === apiNameLower);

            // 2. Partial API name match
            if (!match && apiNameLower) {
                match = rateCardCache.find(r => {
                    const rName = (r.api_name || '').toLowerCase().trim();
                    return rName && (apiNameLower.includes(rName) || rName.includes(apiNameLower));
                });
            }

            // 3. Fallback to API Category
            if (!match && categoryLower) {
                match = rateCardCache.find(r => r.api_category && r.api_category.toLowerCase().trim() === categoryLower);
            }

            if (match) {
                return {
                    base_cost: Number(match.base_cost_inr) || 0,
                    unit_cost: Number(match.default_cost_inr) || 0,
                    service_provider: match.service_provider || 'Bharat API Cloud'
                };
            }
        }
    } catch (e) {
        console.warn("[apiLogger] Rate card fetch warning:", e.message);
    }
    return null;
};

/**
 * Clean & truncate payloads to prevent DB overflow while ensuring readable audit logs
 */
const safeStringifyPayload = (payload) => {
    if (payload === undefined || payload === null) return null;
    if (typeof payload === 'string') {
        if (payload.length > 50000) {
            return payload.substring(0, 50000) + '... [TRUNCATED]';
        }
        return payload;
    }
    try {
        // Handle Buffer / FormData representation
        if (Buffer.isBuffer(payload)) {
            return `[Binary Buffer: ${payload.length} bytes]`;
        }
        const str = JSON.stringify(payload, (key, value) => {
            if (typeof value === 'string' && value.length > 5000) {
                return value.substring(0, 5000) + '... [TRUNCATED]';
            }
            if (key === 'file' || key === 'document' || key === 'buffer') {
                return '[Binary Media Content]';
            }
            return value;
        });
        return str;
    } catch {
        return String(payload);
    }
};

/**
 * Core function to insert a log entry into api_logs table
 */
const logApiCall = async (options = {}) => {
    try {
        const {
            requestId = `REQ-API-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
            moduleStage = 'CREDIT',
            apiCategory = 'BANK_ANALYSIS',
            apiName = 'Third Party API',
            serviceProvider: givenProvider,
            userId = null,
            leadId = null,
            applicationId = null,
            callerName = 'Credit Manager',
            callerRole = 'CREDIT',
            callerIp = '127.0.0.1',
            httpMethod = 'POST',
            endpointUrl = '',
            requestPayload = null,
            responsePayload = null,
            responseStatusCode = 200,
            status = 'SUCCESS',
            errorMessage = null,
            baseCost: givenBaseCost,
            unitCost: givenUnitCost,
            executionTimeMs = 0
        } = options;

        let baseCost = givenBaseCost !== undefined ? Number(givenBaseCost) : null;
        let unitCost = givenUnitCost !== undefined ? Number(givenUnitCost) : null;
        let serviceProvider = givenProvider || 'Bharat API Cloud';

        // Auto-lookup rate card if not explicitly provided
        if (baseCost === null || unitCost === null) {
            const rc = await getRateCardItem(apiName, apiCategory);
            if (rc) {
                if (baseCost === null) baseCost = rc.base_cost;
                if (unitCost === null) unitCost = rc.unit_cost;
                if (!givenProvider) serviceProvider = rc.service_provider;
            } else {
                baseCost = baseCost || 0.00;
                unitCost = unitCost || 0.00;
            }
        }

        const cleanReqPayload = safeStringifyPayload(requestPayload);
        const cleanResPayload = safeStringifyPayload(responsePayload);
        const cleanLeadId = leadId ? String(leadId).substring(0, 100) : null;
        const cleanUserId = userId ? (Number(userId) || null) : null;
        const cleanAppId = applicationId ? (Number(applicationId) || null) : null;

        await db_1.default.query(`
            INSERT INTO api_logs (
                request_id,
                module_stage,
                api_category,
                api_name,
                service_provider,
                user_id,
                lead_id,
                application_id,
                caller_name,
                caller_role,
                caller_ip,
                http_method,
                endpoint_url,
                request_payload,
                response_payload,
                response_status_code,
                status,
                error_message,
                base_cost,
                unit_cost,
                execution_time_ms,
                created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
        `, [
            requestId,
            moduleStage,
            apiCategory,
            apiName,
            serviceProvider,
            cleanUserId,
            cleanLeadId,
            cleanAppId,
            callerName,
            callerRole,
            callerIp,
            httpMethod,
            String(endpointUrl).substring(0, 255),
            cleanReqPayload,
            cleanResPayload,
            responseStatusCode || (status === 'SUCCESS' ? 200 : 500),
            status,
            errorMessage ? String(errorMessage).substring(0, 65535) : null,
            baseCost,
            unitCost,
            Math.max(0, Math.round(executionTimeMs))
        ]);
    } catch (logErr) {
        // Logging should never crash application business logic
        console.error("[apiLogger] Failed to write into api_logs table:", logErr.message);
    }
};
exports.logApiCall = logApiCall;

/**
 * Wrapper to automatically track, measure, and log any 3rd party API execution
 * Logs whether it succeeds or fails!
 */
const trackThirdPartyApi = async (meta = {}, executeFn) => {
    const startTime = Date.now();
    let responseData = null;
    let statusCode = 200;
    try {
        const result = await executeFn();
        const executionTimeMs = Date.now() - startTime;

        responseData = result?.data !== undefined ? result.data : result;
        statusCode = result?.status || result?.statusCode || 200;

        await logApiCall({
            ...meta,
            executionTimeMs,
            responseStatusCode: statusCode,
            status: 'SUCCESS',
            responsePayload: responseData,
            errorMessage: null
        });

        return result;
    } catch (err) {
        const executionTimeMs = Date.now() - startTime;
        const errResp = err?.response?.data || err?.response || null;
        statusCode = err?.response?.status || err?.status || 500;
        const errMsg = err?.response?.data?.message || err?.message || String(err);
        const statusType = err?.code === 'ECONNABORTED' || errMsg.toLowerCase().includes('timeout') ? 'TIMEOUT' : 'FAILED';

        await logApiCall({
            ...meta,
            executionTimeMs,
            responseStatusCode: statusCode,
            status: statusType,
            responsePayload: errResp || errMsg,
            errorMessage: errMsg
        });

        throw err;
    }
};
exports.trackThirdPartyApi = trackThirdPartyApi;
