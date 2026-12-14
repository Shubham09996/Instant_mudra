"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ApiLoggerService = void 0;
const db_1 = __importDefault(require("../config/db"));
// In-memory rate card cache for high-speed cost lookup
let rateCardCache = null;
let lastRateCardFetch = 0;
async function getRateCardMap() {
    const now = Date.now();
    if (rateCardCache && (now - lastRateCardFetch < 60000)) {
        return rateCardCache;
    }
    try {
        const [rows] = await db_1.default.query('SELECT api_name, api_category, service_provider, base_cost_inr, default_cost_inr FROM api_rate_card WHERE is_active = 1');
        const map = {};
        if (Array.isArray(rows)) {
            for (const r of rows) {
                map[r.api_name.trim().toLowerCase()] = {
                    base_cost: parseFloat(r.base_cost_inr) || 0,
                    default_cost: parseFloat(r.default_cost_inr) || 0,
                    category: r.api_category,
                    provider: r.service_provider
                };
            }
        }
        rateCardCache = map;
        lastRateCardFetch = now;
        return map;
    }
    catch (err) {
        console.warn('[ApiLoggerService] Warning loading rate card:', err?.message);
        return rateCardCache || {};
    }
}
function safeStringify(data) {
    if (data === undefined || data === null)
        return null;
    if (typeof data === 'string')
        return data;
    try {
        return JSON.stringify(data);
    }
    catch (_) {
        try {
            return String(data);
        }
        catch (_) {
            return null;
        }
    }
}
class ApiLoggerService {
    /**
     * Extract caller details (Telecaller name/role vs Onboarding customer) directly from Express Request
     */
    static extractCallerInfo(req, fallbackStage = 'ONBOARDING') {
        const forwarded = req?.headers?.['cf-connecting-ip'] || req?.headers?.['x-real-ip'] || req?.headers?.['x-forwarded-for'];
        const caller_ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req?.socket?.remoteAddress || req?.ip || '127.0.0.1').replace(/^::ffff:/, '');
        // Check if called by a logged-in Telecaller / Admin / Staff
        if (req?.telecaller && (req.telecaller.name || req.telecaller.id || req.telecaller.email)) {
            return {
                module_stage: (req.telecaller.role === 'FCU' ? 'FCU' : req.telecaller.role === 'CREDIT' ? 'CREDIT' : 'TELECALLER'),
                caller_name: req.telecaller.name || req.telecaller.email || `Telecaller #${req.telecaller.id}`,
                caller_role: String(req.telecaller.role || 'TELECALLER').toUpperCase(),
                caller_ip
            };
        }
        // Check if called by customer / onboarding
        if (req?.user && (req.user.name || req.user.fullName || req.user.userId)) {
            return {
                module_stage: 'ONBOARDING',
                caller_name: req.user.name || req.user.fullName || `Customer #${req.user.userId}`,
                caller_role: 'ONBOARDING',
                caller_ip
            };
        }
        // Check body or fallback
        const bodyName = req?.body?.caller_name || req?.body?.agentName || req?.body?.fullName || req?.body?.name;
        const bodyRole = req?.body?.caller_role || req?.body?.role;
        if (fallbackStage === 'TELECALLER') {
            return {
                module_stage: 'TELECALLER',
                caller_name: bodyName || 'Telecaller Agent',
                caller_role: bodyRole || 'TELECALLER',
                caller_ip
            };
        }
        return {
            module_stage: fallbackStage,
            caller_name: bodyName || 'Customer Self-KYC',
            caller_role: bodyRole || (fallbackStage === 'ONBOARDING' ? 'ONBOARDING' : 'STAFF'),
            caller_ip
        };
    }
    /**
     * Main logger method to insert external API call details into api_logs table
     */
    static async logApiCall(params) {
        try {
            const rateMap = await getRateCardMap();
            const rateInfo = rateMap[params.api_name.trim().toLowerCase()] || {};
            const effectiveStatus = params.status || 'SUCCESS';
            const effectiveHttpCode = Number(params.response_status_code || 200);
            const isFailureLog = effectiveStatus !== 'SUCCESS' || effectiveHttpCode >= 400;
            const base_cost = isFailureLog
                ? 0
                : (params.base_cost !== undefined && params.base_cost !== null
                    ? Number(params.base_cost)
                    : (rateInfo.base_cost !== undefined ? rateInfo.base_cost : 0));
            const unit_cost = isFailureLog
                ? 0
                : (params.unit_cost !== undefined && params.unit_cost !== null
                    ? Number(params.unit_cost)
                    : (rateInfo.default_cost !== undefined ? rateInfo.default_cost : Number((base_cost * 1.18).toFixed(2))));
            const api_category = params.api_category || rateInfo.category || 'KYC_VERIFICATION';
            const service_provider = params.service_provider || rateInfo.provider || 'Bharat API Cloud';
            const requestId = params.request_id || `REQ-API-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;
            // Normalize user_id & lead_id
            let cleanUserId = null;
            if (params.user_id) {
                const parsed = parseInt(String(params.user_id).replace(/\D/g, ''), 10);
                if (!isNaN(parsed))
                    cleanUserId = parsed;
            }
            let cleanLeadId = null;
            if (params.lead_id) {
                cleanLeadId = String(params.lead_id).trim();
            }
            else if (cleanUserId) {
                cleanLeadId = `FL-LEAD-${cleanUserId}`;
            }
            const sql = `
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
          execution_time_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
            const values = [
                requestId,
                params.module_stage || 'ONBOARDING',
                api_category,
                params.api_name,
                service_provider,
                cleanUserId,
                cleanLeadId,
                params.application_id ? Number(params.application_id) : null,
                params.caller_name || 'Customer Self-KYC',
                params.caller_role || 'ONBOARDING',
                params.caller_ip || '127.0.0.1',
                params.http_method || 'POST',
                params.endpoint_url || null,
                safeStringify(params.request_payload),
                safeStringify(params.response_payload),
                params.response_status_code || 200,
                params.status || 'SUCCESS',
                params.error_message || null,
                base_cost,
                unit_cost,
                params.execution_time_ms || 0
            ];
            await db_1.default.query(sql, values);
            console.log(`[ApiLoggerService] 📝 Logged API Call: [${params.module_stage || 'ONBOARDING'}] ${params.api_name} by "${params.caller_name || 'System'}" (${params.status || 'SUCCESS'}) - Cost: ₹${unit_cost}`);
        }
        catch (err) {
            console.error('[ApiLoggerService] ❌ Failed to insert api_log:', err?.message || err);
        }
    }
    /**
     * Helper to execute an async API operation and automatically log performance, caller, payloads, and status
     */
    static async executeAndLog(params) {
        const startTime = Date.now();
        const caller = ApiLoggerService.extractCallerInfo(params.req, params.fallbackStage || 'ONBOARDING');
        let resData = null;
        let statusCode = 200;
        let status = 'SUCCESS';
        let errorMsg = null;
        try {
            const result = await params.fn();
            resData = result;
            if (result && typeof result === 'object') {
                const rAny = result;
                const innerHttp = Number(rAny.statusCode || rAny?.raw?.statusCode || rAny?.raw?.http_response_code || 200);
                if (rAny.isError === true || rAny.status === 'error' || rAny.status === false || innerHttp >= 400) {
                    status = 'FAILED';
                    statusCode = innerHttp >= 400 ? innerHttp : 500;
                    errorMsg = rAny.errorMessage || rAny.message || rAny?.raw?.message || rAny?.raw?.error || 'Gateway returned error';
                }
            }
            return result;
        }
        catch (err) {
            status = 'FAILED';
            statusCode = err?.response?.status || err?.status || 500;
            errorMsg = err?.message || String(err);
            resData = err?.response?.data || null;
            throw err;
        }
        finally {
            const execution_time_ms = Date.now() - startTime;
            const cleanUserId = params.user_id || params.req?.user?.userId || params.req?.user?.id || params.req?.body?.userId;
            const cleanLeadId = params.lead_id || params.req?.params?.userId || params.req?.params?.id || params.req?.body?.leadId;
            ApiLoggerService.logApiCall({
                module_stage: caller.module_stage,
                api_category: params.api_category,
                api_name: params.api_name,
                service_provider: params.service_provider || 'Bharat API Cloud',
                user_id: cleanUserId,
                lead_id: cleanLeadId,
                application_id: params.application_id,
                caller_name: params.caller_name || caller.caller_name,
                caller_role: params.caller_role || caller.caller_role,
                caller_ip: caller.caller_ip,
                http_method: params.http_method || 'POST',
                endpoint_url: params.endpoint_url || null,
                request_payload: params.request_payload,
                response_payload: resData,
                response_status_code: statusCode,
                status,
                error_message: errorMsg,
                execution_time_ms
            }).catch((logErr) => {
                console.error('[ApiLoggerService executeAndLog] Logging error:', logErr?.message || logErr);
            });
        }
    }
}
exports.ApiLoggerService = ApiLoggerService;
exports.default = ApiLoggerService;
