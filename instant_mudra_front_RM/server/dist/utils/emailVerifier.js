"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyCorporateEmail = void 0;
const axios_1 = __importDefault(require("axios"));
const { getCachedLookup, setCachedLookup } = require("./apiLookupCache");
const EMAIL_CACHE_TTL_MS = 3650 * 24 * 60 * 60 * 1000;
const EMAIL_FAIL_TTL_MS = 24 * 60 * 60 * 1000;
/**
 * Work Email Verifier Plus (Bharat API Cloud Production Gateway)
 * Endpoint: /api/v1/verify/work-email-plus
 * Deep deliverability, syntax validation, corporate domain detection,
 * spam/disposable classification, catch-all policy, role accounts, and full MX record inspection.
 */
const verifyCorporateEmail = async (email, leadRef = null) => {
    const cleanEmail = (email || '').trim().toLowerCase();
    const result = {
        email: cleanEmail,
        status: 'UNKNOWN',
        result: 'unknown',
        is_valid: false,
        is_syntax_valid: false,
        syntaxValid: false,
        mxValid: false,
        is_corporate: false,
        smtpStatus: 'UNKNOWN',
        reason: '',
        order_id: null,
        charged: false,
        domain: null,
        account: null,
        mx_records: []
    };
    // 1. Basic RFC Syntax Pre-check
    const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
    if (!emailRegex.test(cleanEmail)) {
        result.status = 'INVALID';
        result.result = 'undeliverable';
        result.is_syntax_valid = false;
        result.syntaxValid = false;
        result.smtpStatus = 'INVALID';
        result.reason = 'Invalid email syntax format';
        return result;
    }
    result.is_syntax_valid = true;
    result.syntaxValid = true;
    const domain = cleanEmail.split('@')[1] || '';
    // 1b. Persistent DB / in-memory cache check at gateway level
    const emailCacheKey = `EMAIL:${cleanEmail}`;
    try {
        const cached = await getCachedLookup([emailCacheKey]);
        if (cached && cached.data) {
            return cached.data;
        }
    }
    catch (_) { }
    // 2. Gateway API Credentials
    const GATEWAY_API_ID = process.env.WORK_EMAIL_API_ID || process.env.GATEWAY_API_ID || 'APIDE2FB6E';
    const GATEWAY_API_KEY = process.env.WORK_EMAIL_API_KEY || process.env.GATEWAY_API_KEY || '8c9c7e6a-fe8b-436b-946c-266eed3febea';
    const GATEWAY_TOKEN_ID = process.env.WORK_EMAIL_TOKEN_ID || process.env.GATEWAY_TOKEN_ID || '9nN87iCJe96mMf9Gjk13IJWP0zCZMuz1';
    const GATEWAY_URL = 'https://brown-goldfish-546701.hostingersite.com/api/v1/verify/work-email-plus';
    const payload = {
        api_id: GATEWAY_API_ID,
        api_key: GATEWAY_API_KEY,
        token_id: GATEWAY_TOKEN_ID,
        email: cleanEmail,
        client_ref_num: leadRef ? (String(leadRef).startsWith('LEAD-') ? String(leadRef) : `LEAD-${leadRef}`) : undefined
    };
    try {
        const response = await axios_1.default.post(GATEWAY_URL, payload, {
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            timeout: 30000,
            validateStatus: () => true
        });
        const respData = response.data || {};
        if (response.status >= 400 || respData?.error || respData?.status === false || respData?.status === 'error') {
            result.isError = true;
            result.statusCode = response.status >= 400 ? response.status : 500;
            result.errorMessage = respData?.message || respData?.error || `Gateway HTTP ${response.status}`;
            result.status = 'UNKNOWN';
            result.smtpStatus = 'UNKNOWN';
            result.reason = result.errorMessage;
            result.raw = respData;
            await setCachedLookup([emailCacheKey], 'EMAIL_VERIFY', result, EMAIL_FAIL_TTL_MS, true).catch(() => { });
            return result;
        }
        const gatewayData = respData?.data || respData?.result || {};
        const outcomeResult = (gatewayData?.result || respData?.status || 'unknown').toLowerCase();
        result.order_id = gatewayData?.order_id || respData?.order_id || null;
        result.charged = Boolean(gatewayData?.charged ?? respData?.charged);
        result.duration_ms = gatewayData?.duration_ms;
        result.verified_at = gatewayData?.verified_at || new Date().toISOString();
        result.is_valid = Boolean(gatewayData?.is_valid);
        result.is_corporate = Boolean(gatewayData?.is_corporate);
        result.reason = gatewayData?.reason || respData?.message || 'Verification completed';
        result.domain = gatewayData?.domain || { name: domain, is_valid: true };
        result.account = gatewayData?.account || {};
        result.mx_records = gatewayData?.mx_records || [];
        result.mxValid = Boolean(gatewayData?.domain?.is_valid || (result.mx_records && result.mx_records.length > 0));
        result.result = outcomeResult;
        // Map outcome result to standardized status codes
        if (outcomeResult === 'deliverable' || outcomeResult === 'valid' || gatewayData?.is_valid === true) {
            result.status = 'VALID';
            result.smtpStatus = 'VALID';
        }
        else if (outcomeResult === 'risky' || gatewayData?.domain?.is_catch_all === true) {
            result.status = 'CATCH_ALL';
            result.smtpStatus = 'CATCH_ALL';
        }
        else if (outcomeResult === 'unknown') {
            result.status = 'UNKNOWN';
            result.smtpStatus = 'PROTECTED';
        }
        else if (outcomeResult === 'undeliverable' || outcomeResult === 'invalid') {
            result.status = 'INVALID';
            result.smtpStatus = 'INVALID';
        }
        else {
            result.status = outcomeResult.toUpperCase();
            result.smtpStatus = outcomeResult.toUpperCase();
        }
        result.raw = respData;
        await setCachedLookup([emailCacheKey], 'EMAIL_VERIFY', result, EMAIL_CACHE_TTL_MS, false).catch(() => { });
        return result;
    }
    catch (err) {
        console.error('[verifyCorporateEmail] Gateway Error:', err?.response?.data || err?.message || err);
        result.isError = true;
        result.statusCode = err?.response?.status || 500;
        result.errorMessage = err?.response?.data?.message || err?.message || 'Gateway verification failed';
        result.status = 'UNKNOWN';
        result.smtpStatus = 'UNKNOWN';
        result.reason = result.errorMessage;
        await setCachedLookup([emailCacheKey], 'EMAIL_VERIFY', result, EMAIL_FAIL_TTL_MS, true).catch(() => { });
        return result;
    }
};
exports.verifyCorporateEmail = verifyCorporateEmail;
