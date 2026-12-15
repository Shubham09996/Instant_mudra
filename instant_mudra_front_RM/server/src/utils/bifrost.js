"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatDobToYmd = exports.splitFullName = exports.fetchCrifReport = exports.fetchExperianReport = exports.fetchCibilReport = exports.fetchUanDetails = exports.fetchPanDetails = void 0;

const axios_1 = __importDefault(require("axios"));
const enrichmentController_1 = require("../user/controllers/enrichmentController");
const apiLoggerService_1 = require("../services/apiLoggerService");
const { getCachedLookup, setCachedLookup } = require("./apiLookupCache");

const BIFROST_PERM_TTL_MS = 3650 * 24 * 60 * 60 * 1000;

async function findCachedBureauPayload(bureau, { leadId, userId, pan, force }) {
    if (force) return null;
    const keys = [
        pan ? `BIFROST:${bureau}:PAN:${pan}` : null,
        leadId ? `BIFROST:${bureau}:LEAD:${leadId}` : null
    ].filter(Boolean);
    if (keys.length > 0) {
        const cached = await getCachedLookup(keys);
        if (cached && !cached.isError && cached.data) return cached.data;
    }
    if (leadId || userId) {
        try {
            const dbModule = require('../config/db');
            const db = dbModule.default || dbModule;
            const lidNum = Number(String(leadId || '').replace(/\D/g, '')) || 0;
            const uidNum = Number(String(userId || '').replace(/\D/g, '')) || 0;
            if (lidNum || uidNum) {
                const upperB = bureau.toUpperCase();
                const [rows] = await db.query(
                    `SELECT bureau, crif_data, experian_data, report_data
                     FROM credit_report_details
                     WHERE UPPER(COALESCE(bureau, '')) = ?
                       AND ((lead_id = ? AND ? > 0) OR (user_id = ? AND ? > 0))
                     ORDER BY id DESC LIMIT 1`,
                    [upperB, lidNum, lidNum, uidNum, uidNum]
                );
                const row = rows?.[0];
                if (row) {
                    const rawStr = upperB === 'CRIF'
                        ? (row.crif_data || row.report_data)
                        : (upperB === 'EXPERIAN' ? (row.experian_data || row.report_data) : row.report_data);
                    if (rawStr) {
                        const parsed = typeof rawStr === 'string' ? JSON.parse(rawStr) : rawStr;
                        if (parsed && typeof parsed === 'object' && !parsed.error && parsed.status !== false) {
                            if (keys.length > 0) await setCachedLookup(keys, upperB, parsed, BIFROST_PERM_TTL_MS, false);
                            return parsed;
                        }
                    }
                }
            }
        } catch (_) {}
    }
    return null;
}

async function saveCachedBureauPayload(bureau, { leadId, pan }, responseData) {
    if (!responseData || typeof responseData !== 'object') return;
    const hasErr = Boolean(
        responseData.error ||
        responseData.status === false ||
        responseData.status === 'error' ||
        responseData.requires_auth === true ||
        Number(responseData.result_code) === 102 ||
        Number(responseData.result_code) === 103 ||
        Number(responseData.http_response_code) >= 400 ||
        responseData?.data?.errorMessage
    );
    if (hasErr) return;
    const keys = [
        pan ? `BIFROST:${bureau}:PAN:${pan}` : null,
        leadId ? `BIFROST:${bureau}:LEAD:${leadId}` : null
    ].filter(Boolean);
    if (keys.length > 0) {
        await setCachedLookup(keys, bureau.toUpperCase(), responseData, BIFROST_PERM_TTL_MS, false);
    }
}

exports.splitFullName = enrichmentController_1.splitFullName;
exports.formatDobToYmd = enrichmentController_1.formatDobToYmd;

const IDSPAY_TIMEOUT = 35000; // 35 seconds
const GATEWAY_TIMEOUT = 45000; // 45 seconds

// In-flight deduplication map to prevent simultaneous duplicate requests to paid bureau endpoints
const activeBureauGatewayRequests = new Map();

const getTransUnionCredentials = () => {
    return {
        api_id: process.env.TRANSUNION_API_ID || process.env.GATEWAY_API_ID || 'APIDDBCA70',
        api_key: process.env.TRANSUNION_API_KEY || process.env.GATEWAY_API_KEY || '6d35e61b-e81b-4853-a92d-11a2e6dc21b4',
        token_id: process.env.TRANSUNION_TOKEN_ID || process.env.GATEWAY_TOKEN_ID || 'D9GfSaT7IUTQ41t8vVXfFnGXLIHlrVOf'
    };
};

const getIdspayCredentials = () => {
    return {
        api_id: process.env.IDSPAY_API_ID || 'APIDDBCA70',
        api_key: process.env.IDSPAY_API_KEY || '6d35e61b-e81b-4853-a92d-11a2e6dc21b4',
        token_id: process.env.IDSPAY_TOKEN_ID || 'D9GfSaT7IUTQ41t8vVXfFnGXLIHlrVOf'
    };
};

/**
 * Fetch PAN card validation & enrichment details (Bharat Cloud Gateway V2)
 */
const fetchPanDetails = async (pan, token, name = '', req = null) => {
    try {
        const cleanPan = String(pan || '').trim().toUpperCase();
        console.log('[PAN Verification] Requesting Gateway PAN verification for:', cleanPan);
        const result = await (0, enrichmentController_1.validatePanGateway)({ pan: cleanPan, name: name || '', req });
        return result.raw || result;
    } catch (error) {
        console.error('PAN API Error:', error?.response?.data || error.message);
        throw error;
    }
};
exports.fetchPanDetails = fetchPanDetails;

/**
 * Fetch EPFO UAN details by Mobile Number (Bharat Cloud Gateway)
 */
const fetchUanDetails = async (mobileNumber, req = null) => {
    try {
        const cleanMobile = String(mobileNumber || '').replace(/\D/g, '').slice(-10);
        console.log('[UAN Discovery] Requesting Gateway UAN Mobile lookup for:', cleanMobile);
        const result = await (0, enrichmentController_1.discoverUanByMobileGateway)({ mobile: cleanMobile, req });
        return result.raw || result;
    } catch (error) {
        console.error('UAN API Error:', error?.response?.data || error.message);
        throw error;
    }
};
exports.fetchUanDetails = fetchUanDetails;

/**
 * Fetch TransUnion CIBIL Credit Report (TransUnion Advance V6)
 * Endpoint: POST https://brown-goldfish-546701.hostingersite.com/api/v1/cibil/transunion-advance-v6
 */
const fetchCibilReport = async (pan, mobile, fullName, token, dob, gender, req = null, extraContext = {}) => {
    const cleanMobile = String(mobile || '').replace(/\D/g, '').slice(-10);
    const cleanPan = String(pan || '').trim().toUpperCase();
    const cleanFullName = String(fullName || '').replace(/[^a-zA-Z\s.]/g, ' ').replace(/\s+/g, ' ').trim();

    if (!cleanPan || !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(cleanPan)) {
        throw new Error(`Valid 10-character PAN number is strictly required for TransUnion CIBIL V6 (Found: '${cleanPan || 'None'}').`);
    }
    if (!cleanMobile || cleanMobile.length !== 10) {
        throw new Error(`Valid 10-digit Mobile number is strictly required for TransUnion CIBIL V6 (Found: '${cleanMobile || 'None'}').`);
    }
    if (!cleanFullName || cleanFullName.length < 2) {
        throw new Error('Applicant full name is strictly required for TransUnion CIBIL V6.');
    }

    const scopeId = extraContext?.leadId || extraContext?.userId || '0';
    const existingCibil = await findCachedBureauPayload('CIBIL', {
        leadId: extraContext?.leadId,
        userId: extraContext?.userId,
        pan: cleanPan,
        force: Boolean(extraContext?.force)
    });
    if (existingCibil) {
        console.log(`[TransUnion CIBIL V6] Returning cached CIBIL report for ${cleanPan} without external API call.`);
        return existingCibil;
    }

    const cibilLockKey = `CIBIL_V6:${scopeId}:${cleanPan}:${cleanMobile}`;

    if (activeBureauGatewayRequests.has(cibilLockKey)) {
        console.log(`[TransUnion CIBIL V6] Request already in-flight for ${cibilLockKey}, awaiting promise...`);
        return await activeBureauGatewayRequests.get(cibilLockKey);
    }

    const cibilPromise = (async () => {
        try {
            const refLead = extraContext?.leadId
                ? (String(extraContext.leadId).startsWith('LEAD-') ? String(extraContext.leadId) : `LEAD-${extraContext.leadId}`)
                : (extraContext?.userId ? `USER-${extraContext.userId}` : null) || req?.body?.leadId || req?.params?.leadId || req?.params?.id;
            const credentials = getTransUnionCredentials();
            const publicBase = (process.env.BACKEND_PUBLIC_URL || process.env.API_PUBLIC_URL || process.env.BACKEND_URL || 'https://instant-mudra-1.onrender.com').replace(/\/+$/, '');
            const callbackUrl = extraContext?.callbackUrl || process.env.TRANSUNION_CALLBACK_URL || `${publicBase}/api/telecaller/cibil/v6-callback`;
            const consentText = 'We confirm and undertake that valid end-user consent has been obtained for fetching CIBIL REPORT using MOBILE NUMBER, and that such consent remains active and unrevoked at the time of this request.';

            const payload = {
                api_id: credentials.api_id,
                api_key: credentials.api_key,
                token_id: credentials.token_id,
                Mobile_Number: cleanMobile,
                PAN_Number: cleanPan,
                Full_Name: cleanFullName,
                Callback_Url: callbackUrl,
                Concent_Text: consentText,
                Concent: 'Y',
                ...(refLead ? { client_ref_num: String(refLead) } : {})
            };

            const gatewayBase = (process.env.GATEWAY_BASE_URL || 'https://brown-goldfish-546701.hostingersite.com').replace(/\/+$/, '');
            const endpoint = process.env.TRANSUNION_API_URL || `${gatewayBase}/api/v1/cibil/transunion-advance-v6`;

            console.log('[TransUnion CIBIL V6] Requesting live CIBIL report:', {
                endpoint,
                Full_Name: cleanFullName,
                Mobile_Number: cleanMobile,
                PAN_Number: cleanPan,
                Callback_Url: callbackUrl,
                client_ref_num: payload.client_ref_num || null
            });

            const outData = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                req: req || extraContext?.req,
                fallbackStage: (req?.telecaller || extraContext?.telecaller) ? 'TELECALLER' : 'ONBOARDING',
                api_name: 'TransUnion CIBIL Advance V6',
                api_category: 'BUREAU_PULL',
                service_provider: 'Bharat API Cloud',
                endpoint_url: endpoint,
                http_method: 'POST',
                user_id: extraContext?.userId,
                lead_id: extraContext?.leadId,
                request_payload: payload,
                fn: async () => {
                    const response = await axios_1.default.post(endpoint, payload, {
                        headers: { 'Content-Type': 'application/json' },
                        timeout: GATEWAY_TIMEOUT,
                        validateStatus: () => true
                    });
                    return response.data;
                }
            });
            await saveCachedBureauPayload('CIBIL', { leadId: extraContext?.leadId, pan: cleanPan }, outData);
            return outData;
        } catch (error) {
            console.error('TransUnion CIBIL V6 Gateway API Error:', error?.response?.data || error.message);
            throw error;
        }
    })();

    activeBureauGatewayRequests.set(cibilLockKey, cibilPromise);
    try {
        return await cibilPromise;
    } finally {
        activeBureauGatewayRequests.delete(cibilLockKey);
    }
};
exports.fetchCibilReport = fetchCibilReport;

const getExperianCredentials = () => {
    return {
        api_id: process.env.EXPERIAN_API_ID || process.env.GATEWAY_API_ID || 'APIDDBCA70',
        api_key: process.env.EXPERIAN_API_KEY || process.env.GATEWAY_API_KEY || '6d35e61b-e81b-4853-a92d-11a2e6dc21b4',
        token_id: process.env.EXPERIAN_TOKEN_ID || process.env.GATEWAY_TOKEN_ID || 'D9GfSaT7IUTQ41t8vVXfFnGXLIHlrVOf'
    };
};

/**
 * Fetch Experian Credit Report from Bharat API Gateway (Srv2)
 * Endpoint: POST https://brown-goldfish-546701.hostingersite.com/srv2/credit-report/experian
 */
const fetchExperianReport = async (params, req = null, extraContext = {}) => {
    const cleanMobile = String(params.mobile || params.mobile_no || '').replace(/\D/g, '').slice(-10);
    const cleanPan = String(params.pan || params.pan_number || '').trim().toUpperCase();
    const experianLockKey = `EXPERIAN:${cleanPan || cleanMobile}`;

    const existingExp = await findCachedBureauPayload('EXPERIAN', {
        leadId: params.leadId || extraContext?.leadId,
        userId: params.userId || extraContext?.userId,
        pan: cleanPan,
        force: Boolean(params.force || extraContext?.force)
    });
    if (existingExp) {
        console.log(`[Experian Srv2] Returning cached Experian report for ${cleanPan} without external API call.`);
        return existingExp;
    }

    if (activeBureauGatewayRequests.has(experianLockKey)) {
        console.log(`[Experian Srv2] Request already in-flight for ${experianLockKey}, awaiting promise...`);
        return await activeBureauGatewayRequests.get(experianLockKey);
    }

    const experianPromise = (async () => {
        try {
            let firstName = String(params.firstName || params.first_name || '').trim();
            let lastName = String(params.lastName || params.last_name || '').trim();

            if (!firstName && (params.fullName || params.name)) {
                const split = (0, enrichmentController_1.splitFullName)(params.fullName || params.name);
                firstName = split.forename;
                lastName = split.surname;
            }

            const finalFirstName = firstName || 'Customer';
            const finalLastName = lastName || finalFirstName;
            const formattedDob = (0, enrichmentController_1.formatDobToYmd)(params.dob);

            const refLead = params.leadId || params.lead_id || extraContext?.leadId || (params.userId || extraContext?.userId ? `LEAD-${params.userId || extraContext?.userId}` : null);
            const credentials = getExperianCredentials();
            const payload = {
                api_id: credentials.api_id,
                api_key: credentials.api_key,
                token_id: credentials.token_id,
                mobile_no: cleanMobile,
                pan: cleanPan,
                first_name: finalFirstName,
                last_name: finalLastName,
                dob: formattedDob,
                ...(refLead ? { client_ref_num: String(refLead) } : {})
            };

            const gatewayBase = (process.env.GATEWAY_BASE_URL || 'https://brown-goldfish-546701.hostingersite.com').replace(/\/+$/, '');
            const endpoint = process.env.EXPERIAN_API_URL || `${gatewayBase}/srv2/credit-report/experian`;

            console.log('[Experian Srv2] Requesting credit report from Gateway:', {
                endpoint,
                mobile_no: cleanMobile,
                pan: cleanPan,
                first_name: finalFirstName,
                last_name: finalLastName,
                dob: formattedDob
            });

            return await apiLoggerService_1.ApiLoggerService.executeAndLog({
                req: req || params.req || extraContext?.req,
                fallbackStage: (req?.telecaller || extraContext?.telecaller || params.telecaller) ? 'TELECALLER' : 'ONBOARDING',
                api_name: 'Experian Credit Report Srv2',
                api_category: 'BUREAU_PULL',
                service_provider: 'Bharat API Cloud',
                endpoint_url: endpoint,
                http_method: 'POST',
                user_id: params.userId || params.user_id || extraContext?.userId,
                lead_id: params.leadId || params.lead_id || extraContext?.leadId,
                request_payload: payload,
                fn: async () => {
                    const response = await axios_1.default.post(endpoint, payload, {
                        headers: { 'Content-Type': 'application/json' },
                        timeout: GATEWAY_TIMEOUT,
                        validateStatus: () => true
                    });
                    return response.data;
                }
            });
        } catch (error) {
            console.error('Experian Gateway API Error:', error?.response?.data || error.message);
            throw error;
        }
    })();

    activeBureauGatewayRequests.set(experianLockKey, experianPromise);
    try {
        return await experianPromise;
    } finally {
        activeBureauGatewayRequests.delete(experianLockKey);
    }
};
exports.fetchExperianReport = fetchExperianReport;

const getCrifCredentials = () => {
    return {
        api_id: process.env.CRIF_API_ID || process.env.GATEWAY_API_ID || 'APIDDBCA70',
        api_key: process.env.CRIF_API_KEY || process.env.GATEWAY_API_KEY || '6d35e61b-e81b-4853-a92d-11a2e6dc21b4',
        token_id: process.env.CRIF_TOKEN_ID || process.env.GATEWAY_TOKEN_ID || 'D9GfSaT7IUTQ41t8vVXfFnGXLIHlrVOf'
    };
};

/**
 * Fetch CRIF High Mark Report from Bharat API Gateway (CRIF V3)
 * Endpoint: POST https://brown-goldfish-546701.hostingersite.com/api/v1/crif/v3
 * // V4 Endpoint (commented out):
 * // Endpoint: POST https://brown-goldfish-546701.hostingersite.com/crif/Credit-ScoreV4
 */
const fetchCrifReport = async (params, req = null, extraContext = {}) => {
    const cleanMobile = String(params.mobile || params.mobile_no || params.mobile_number || params.phone_number || '').replace(/\D/g, '').slice(-10);
    const hasCrifAuthSubmission = Boolean(
        params.report_id &&
        params.order_id &&
        params.auth_answers !== undefined &&
        String(params.auth_answers).trim() !== ''
    );
    const crifLockKey = hasCrifAuthSubmission ? `CRIF_AUTH:${cleanMobile}:${params.order_id}` : `CRIF:${cleanMobile}`;

    if (activeBureauGatewayRequests.has(crifLockKey)) {
        console.log(`[CRIF High Mark V3] Request already in-flight for ${crifLockKey}, awaiting promise...`);
        return await activeBureauGatewayRequests.get(crifLockKey);
    }

    const crifPromise = (async () => {
        try {
            let firstName = String(params.firstName || params.first_name || params.First_Name || '').trim();
            let middleName = String(params.middleName || params.middle_name || params.Middle_Name || '').trim();
            let lastName = String(params.lastName || params.last_name || params.Last_Name || '').trim();
            let rawDob = params.dob || params.DOB || params.dateOfBirth || params.date_of_birth || null;

            const rawFullName = String(params.name || params.fullName || '').trim();
            if (!firstName && rawFullName) {
                const tokens = rawFullName.replace(/[^a-zA-Z\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
                if (tokens.length === 1) {
                    firstName = tokens[0];
                    lastName = tokens[0];
                } else if (tokens.length === 2) {
                    firstName = tokens[0];
                    lastName = tokens[1];
                } else if (tokens.length >= 3) {
                    firstName = tokens[0];
                    middleName = middleName || tokens.slice(1, -1).join(' ');
                    lastName = tokens[tokens.length - 1];
                }
            } else if (!middleName && lastName && /\s+/.test(lastName)) {
                const lTokens = lastName.replace(/[^a-zA-Z\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
                if (lTokens.length >= 2) {
                    middleName = lTokens.slice(0, -1).join(' ');
                    lastName = lTokens[lTokens.length - 1];
                }
            }

            let cleanPan = String(params.pan || params.pan_number || params.pan_id || params.panNumber || params.PAN_Number || '').trim().toUpperCase();
            if ((!cleanPan || !rawDob) && (params.userId || params.leadId || extraContext?.userId || extraContext?.leadId)) {
                try {
                    const dbModule = require('../config/db');
                    const db = dbModule.default || dbModule;
                    if (db && typeof db.query === 'function') {
                        const targetLeadId = params.leadId || params.lead_id || extraContext?.leadId;
                        let resolvedUserIdFromLead = null;
                        if (targetLeadId) {
                            const [leadRows] = await db.query('SELECT user_id, pan_number, pan, name FROM leads WHERE id = ? LIMIT 1', [targetLeadId]);
                            if (leadRows?.[0]) {
                                resolvedUserIdFromLead = leadRows[0].user_id;
                                if (!cleanPan && (leadRows[0].pan_number || leadRows[0].pan)) {
                                    cleanPan = String(leadRows[0].pan_number || leadRows[0].pan).trim().toUpperCase();
                                }
                            }
                        }
                        const targetUserId = params.userId || params.user_id || extraContext?.userId || resolvedUserIdFromLead;
                        if (targetUserId) {
                            const [userRows] = await db.query('SELECT pan_number, pan, date_of_birth, first_name, last_name FROM users WHERE id = ? LIMIT 1', [targetUserId]);
                            if (userRows?.[0]) {
                                if (!cleanPan && (userRows[0].pan_number || userRows[0].pan)) {
                                    cleanPan = String(userRows[0].pan_number || userRows[0].pan).trim().toUpperCase();
                                }
                                if (!rawDob && userRows[0].date_of_birth) {
                                    rawDob = userRows[0].date_of_birth;
                                }
                            }
                        }
                    }
                } catch (dbErr) {
                    console.warn('[fetchCrifReport] PAN/DOB DB fallback lookup note:', dbErr.message);
                }
            }

            if ((!cleanPan || !rawDob) && cleanMobile && cleanMobile.length === 10) {
                try {
                    const dbModule = require('../config/db');
                    const db = dbModule.default || dbModule;
                    if (db && typeof db.query === 'function') {
                        if (!cleanPan) {
                            const [mRows] = await db.query(
                                'SELECT pan_number, pan FROM leads WHERE (RIGHT(mobile, 10) = ? OR RIGHT(phone, 10) = ?) AND pan_number IS NOT NULL AND pan_number != "" ORDER BY id DESC LIMIT 1',
                                [cleanMobile, cleanMobile]
                            );
                            if (mRows?.[0]?.pan_number || mRows?.[0]?.pan) {
                                cleanPan = String(mRows[0].pan_number || mRows[0].pan).trim().toUpperCase();
                            }
                        }
                        if (!rawDob) {
                            const [uMobRows] = await db.query(
                                'SELECT date_of_birth FROM users WHERE (RIGHT(mobile_number, 10) = ? OR RIGHT(phone, 10) = ?) AND date_of_birth IS NOT NULL ORDER BY id DESC LIMIT 1',
                                [cleanMobile, cleanMobile]
                            );
                            if (uMobRows?.[0]?.date_of_birth) {
                                rawDob = uMobRows[0].date_of_birth;
                            }
                        }
                    }
                } catch (_) {}
            }

            const finalFirstName = firstName || 'Valued';
            const finalMiddleName = middleName || '';
            const finalLastName = lastName || 'Customer';
            const formattedDob = (0, enrichmentController_1.formatDobToYmd)(rawDob);

            const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
            if (!cleanPan || !panRegex.test(cleanPan)) {
                console.error('[CRIF High Mark V3] Blocked inquiry: Missing or invalid PAN card number');
                throw new Error(`Valid 10-digit PAN card number is strictly required to execute CRIF High Mark credit report pull (Found: '${cleanPan || 'None'}'). Bureau inquiry blocked.`);
            }

            const refLead = params.leadId || params.lead_id || extraContext?.leadId || (params.userId || extraContext?.userId ? `LEAD-${params.userId || extraContext?.userId}` : null);
            const credentials = getCrifCredentials();
            const consentText = params.Concent_Text || params.concent_text || 'We confirm and undertake that valid end-user consent has been obtained for fetching CRIF REPORT V2 using MOBILE NUMBER, and that such consent remains active and unrevoked at the time of this request.';
            const payload = {
                api_id: credentials.api_id,
                api_key: credentials.api_key,
                token_id: credentials.token_id,
                First_Name: finalFirstName,
                Last_Name: finalLastName,
                Middle_Name: finalMiddleName,
                Mobile_Number: cleanMobile,
                PAN_Number: cleanPan,
                DOB: formattedDob,
                Concent: params.Concent || params.concent || 'Y',
                Concent_Text: consentText,
                ...(refLead ? { client_ref_num: String(refLead) } : {}),
                ...(hasCrifAuthSubmission ? {
                    report_id: String(params.report_id).trim(),
                    order_id: String(params.order_id).trim(),
                    auth_answers: String(params.auth_answers).trim()
                } : {})
            };

            const gatewayBase = (process.env.GATEWAY_BASE_URL || 'https://brown-goldfish-546701.hostingersite.com').replace(/\/+$/, '');
            // CRIF V3 endpoint:
            const endpoint = process.env.CRIF_API_URL || `${gatewayBase}/api/v1/crif/v3`;
            // CRIF V4 endpoint (commented out):
            // const endpoint = process.env.CRIF_API_URL || `${gatewayBase}/crif/Credit-ScoreV4`;

            console.log('[CRIF High Mark V3] Requesting credit report from Gateway:', {
                endpoint,
                First_Name: finalFirstName,
                Middle_Name: finalMiddleName,
                Last_Name: finalLastName,
                Mobile_Number: cleanMobile,
                PAN_Number: cleanPan,
                DOB: formattedDob,
                Concent: payload.Concent
            });

            const existingCrif = hasCrifAuthSubmission
                ? null
                : await findCachedBureauPayload('CRIF', {
                    leadId: params.leadId || params.lead_id || extraContext?.leadId,
                    userId: params.userId || params.user_id || extraContext?.userId,
                    pan: cleanPan,
                    force: Boolean(params.force || extraContext?.force)
                });
            if (existingCrif) {
                console.log(`[CRIF High Mark V3] Returning cached CRIF report for ${cleanPan} without external API call.`);
                return existingCrif;
            }

            const crifOut = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                req: req || params.req || extraContext?.req,
                fallbackStage: (req?.telecaller || extraContext?.telecaller || params.telecaller) ? 'TELECALLER' : 'ONBOARDING',
                api_name: 'CRIF High Mark Credit Report V3',
                api_category: 'BUREAU_PULL',
                service_provider: 'Bharat API Cloud',
                endpoint_url: endpoint,
                http_method: 'POST',
                user_id: params.userId || params.user_id || extraContext?.userId,
                lead_id: params.leadId || params.lead_id || extraContext?.leadId,
                request_payload: payload,
                fn: async () => {
                    const response = await axios_1.default.post(endpoint, payload, {
                        headers: { 'Content-Type': 'application/json' },
                        timeout: GATEWAY_TIMEOUT,
                        validateStatus: () => true
                    });
                    return response.data;
                }
            });
            await saveCachedBureauPayload('CRIF', { leadId: params.leadId || params.lead_id || extraContext?.leadId, pan: cleanPan }, crifOut);
            return crifOut;
        } catch (error) {
            console.error('CRIF High Mark Gateway API Error:', error?.response?.data || error.message);
            throw error;
        }
    })();

    activeBureauGatewayRequests.set(crifLockKey, crifPromise);
    try {
        return await crifPromise;
    } finally {
        activeBureauGatewayRequests.delete(crifLockKey);
    }
};
exports.fetchCrifReport = fetchCrifReport;
