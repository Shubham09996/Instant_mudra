"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.reverseGeocodeGateway = exports.checkIpGeolocationGateway = exports.verifyDomainAgeGateway = exports.extractReferencePrefillFields = exports.fetchReferencePrefillGateway = exports.lookupUanDirectGateway = exports.discoverUanByMobileGateway = exports.lookupIfscGateway = exports.verifyBankAccountGateway = exports.validatePanGateway = exports.compareIndianNames = exports.levenshteinDistance = exports.formatDobToYmd = exports.splitFullName = exports.validatePanFormat = exports.verifyCrif = exports.verifyExperian = exports.reverseGeocode = exports.checkIpFraud = exports.verifyDomainAge = exports.fetchReferencePrefill = exports.lookupUanDirect = exports.discoverUanByMobile = exports.lookupIfsc = exports.verifyBankAccount = exports.verifyCibil = exports.verifyUan = exports.fetchAndSaveUserUan = exports.verifyAadhaar = exports.verifyPan = void 0;

const axios_1 = __importDefault(require("axios"));
const CustomerModel_1 = require("../models/CustomerModel");
const DocumentModel_1 = require("../models/DocumentModel");
const ApplicationModel_1 = require("../models/ApplicationModel");
const AuditLogModel_1 = require("../models/AuditLogModel");
const breEngine_1 = require("../../utils/breEngine");
const apiLoggerService_1 = require("../../services/apiLoggerService");
const { getCachedLookup, setCachedLookup } = require("../../utils/apiLookupCache");

const ENRICH_CACHE_TTL_MS = 3650 * 24 * 60 * 60 * 1000;
const ENRICH_FAIL_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const ENRICH_NOTFOUND_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const isPublicIpAddress = (rawIp) => {
    let ip = String(rawIp || '').trim();
    if (ip.startsWith('::ffff:')) ip = ip.slice(7);
    if (!ip || ['127.0.0.1', '::1', 'localhost', '103.83.129.57', 'Unknown', 'N/A', 'null', 'undefined'].includes(ip)) return false;
    const v4 = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (v4) {
        const [, a, b, c, d] = v4.map(Number);
        if (a > 255 || b > 255 || c > 255 || d > 255) return false;
        if (a === 10 || a === 127 || a === 0) return false;
        if (a === 192 && b === 168) return false;
        if (a === 172 && b >= 16 && b <= 31) return false;
        if (a === 169 && b === 254) return false;
        if (a === 100 && b >= 64 && b <= 127) return false;
        return true;
    }
    const lower = ip.toLowerCase();
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return false;
    return /^[0-9a-f:]+$/i.test(lower) && lower.includes(':');
};

// --- Direct Bharat API Credentials & Base URL ---
const GATEWAY_BASE_URL = () => String(process.env.GATEWAY_BASE_URL || 'https://brown-goldfish-546701.hostingersite.com').trim().replace(/\/+$/, '');
const GATEWAY_TIMEOUT = 30000; // 30 seconds

const getGatewayCredentials = () => {
    return {
        api_id: String(process.env.GATEWAY_API_ID || 'APIDDBCA70').trim(),
        api_key: String(process.env.GATEWAY_API_KEY || '6d35e61b-e81b-4853-a92d-11a2e6dc21b4').trim(),
        token_id: String(process.env.GATEWAY_TOKEN_ID || 'D9GfSaT7IUTQ41t8vVXfFnGXLIHlrVOf').trim()
    };
};

const BHARAT_HEADERS = {
    'Content-Type': 'application/json',
    'Accept': '*/*',
    'User-Agent': 'PostmanRuntime/7.43.0',
    'Accept-Encoding': 'gzip, deflate, br',
    'Connection': 'keep-alive'
};

// --- Helpers ---
const validatePanFormat = (pan) => {
    if (!pan || typeof pan !== 'string') return false;
    const clean = pan.trim().toUpperCase();
    return /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(clean);
};
exports.validatePanFormat = validatePanFormat;

const splitFullName = (fullName) => {
    const clean = (fullName || '').trim().replace(/[^a-zA-Z\s]/g, '');
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return { forename: 'Customer', surname: 'User' };
    if (parts.length === 1) return { forename: parts[0], surname: parts[0] };
    return { forename: parts[0], surname: parts.slice(1).join(' ') };
};
exports.splitFullName = splitFullName;

const sanitizeProviderError = (rawMsg, defaultMsg = 'Server Error: Verification service temporarily unavailable. Please try again.') => {
    if (!rawMsg || typeof rawMsg !== 'string') return defaultMsg;
    const lower = rawMsg.toLowerCase();
    if (
        lower.includes('wallet') || 
        lower.includes('balance') || 
        lower.includes('recharge') || 
        lower.includes('api_key') || 
        lower.includes('token') || 
        lower.includes('api_id') || 
        lower.includes('provider') || 
        lower.includes('gateway') || 
        lower.includes('bharat') || 
        lower.includes('idspay') || 
        lower.includes('bifrost') || 
        lower.includes('digilocker') || 
        lower.includes('timeout') || 
        lower.includes('http') || 
        lower.includes('status code') || 
        lower.includes('500') || 
        lower.includes('400') || 
        lower.includes('sql') || 
        lower.includes('database') || 
        lower.includes('exception') || 
        lower.includes('syntax')
    ) {
        return defaultMsg;
    }
    return rawMsg;
};
exports.sanitizeProviderError = sanitizeProviderError;

const formatDobToYmd = (dob) => {
    if (!dob) return '1990-01-01';
    if (dob instanceof Date) {
        const y = dob.getFullYear();
        const m = String(dob.getMonth() + 1).padStart(2, '0');
        const d = String(dob.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    const str = String(dob).trim();
    const ddmmyyyy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (ddmmyyyy) return `${ddmmyyyy[3]}-${ddmmyyyy[2].padStart(2, '0')}-${ddmmyyyy[1].padStart(2, '0')}`;
    const yyyymmdd = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (yyyymmdd) return `${yyyymmdd[1]}-${yyyymmdd[2].padStart(2, '0')}-${yyyymmdd[3].padStart(2, '0')}`;
    return str || '1990-01-01';
};
exports.formatDobToYmd = formatDobToYmd;

const levenshteinDistance = (a, b) => {
    const str1 = String(a || '').trim().toUpperCase();
    const str2 = String(b || '').trim().toUpperCase();
    const m = str1.length;
    const n = str2.length;
    if (m === 0) return n;
    if (n === 0) return m;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
            dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
        }
    }
    return dp[m][n];
};
exports.levenshteinDistance = levenshteinDistance;

const compareIndianNames = (name1, name2) => {
    if (!name1 || !name2) return { isMatched: false, score: 0, method: 'NONE', details: 'One or both names are empty' };
    const clean = (s) => String(s).toUpperCase().replace(/^(SHRI|SHREE|SMT|MR|MRS|MS|DR|MD|MOHD|MOHAMMED)[\s\.]+/i, '').replace(/[^A-Z\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const n1 = clean(name1);
    const n2 = clean(name2);
    if (!n1 || !n2) return { isMatched: false, score: 0, method: 'NONE', details: 'Cleaned names are empty' };
    if (n1 === n2) return { isMatched: true, score: 100, method: 'EXACT', details: 'Exact match' };

    const tokens1 = n1.split(' ').filter(Boolean);
    const tokens2 = n2.split(' ').filter(Boolean);
    const sorted1 = [...tokens1].sort().join(' ');
    const sorted2 = [...tokens2].sort().join(' ');
    if (sorted1 === sorted2) return { isMatched: true, score: 95, method: 'TOKEN_PERMUTATION', details: 'Token order inverted match' };

    const maxSortedLen = Math.max(sorted1.length, sorted2.length);
    const sortedDist = levenshteinDistance(sorted1, sorted2);
    const sortedScore = maxSortedLen > 0 ? Math.round((1 - sortedDist / maxSortedLen) * 100) : 0;

    const maxDirectLen = Math.max(n1.length, n2.length);
    const directDist = levenshteinDistance(n1, n2);
    const directScore = maxDirectLen > 0 ? Math.round((1 - directDist / maxDirectLen) * 100) : 0;

    const set2 = new Set(tokens2);
    const intersection = tokens1.filter(t => set2.has(t));
    const overlapRatio = intersection.length / Math.min(tokens1.length, tokens2.length);

    // Initials matching (e.g. "S GUPTA" vs "SHUBHAM GUPTA")
    if (tokens1.length === tokens2.length) {
        let allTokensMatch = true;
        let hasInitial = false;
        for (let i = 0; i < tokens1.length; i++) {
            const t1 = tokens1[i];
            const t2 = tokens2[i];
            if (t1 === t2) continue;
            if ((t1.length === 1 && t2.startsWith(t1)) || (t2.length === 1 && t1.startsWith(t2))) {
                hasInitial = true;
                continue;
            }
            allTokensMatch = false;
            break;
        }
        if (allTokensMatch && hasInitial) {
            return { isMatched: true, score: 85, method: 'INITIALS_MATCH', details: `Name 1: "${n1}", Name 2: "${n2}", Similarity: 85%` };
        }
    }

    let finalScore = Math.max(sortedScore, directScore);
    if (overlapRatio >= 0.66) finalScore = Math.max(finalScore, 85);
    const isMatched = finalScore >= 60;
    return { isMatched, score: finalScore, method: sortedScore > directScore ? 'SORTED_LEVENSHTEIN' : 'DIRECT_LEVENSHTEIN', details: `Name 1: "${n1}", Name 2: "${n2}", Similarity: ${finalScore}%` };
};
exports.compareIndianNames = compareIndianNames;

const extractReferencePrefillFields = (prefillData) => {
    if (!prefillData) return null;
    const raw = prefillData.data || prefillData.result || prefillData;
    const primary = raw.primary_result || (Array.isArray(raw.results) && raw.results[0]) || raw;
    const isMobileIntel = Boolean(raw.primary_result || raw.results || primary.fname || primary.alt || primary.match_score);

    const name = primary.name || raw.name || null;
    const fname = primary.fname || raw.fname || raw.father_name || raw.fatherName || null;
    const mobile = primary.mobile || raw.mobile || raw.phone || null;
    const alt = primary.alt || raw.alt || raw.alt_mobile || raw.alternate_phone || null;
    const id = primary.id || raw.id || raw.id_number || raw.aadhaar_number || null;
    const country = primary.country || raw.country || null;
    const matchScore = primary.match_score || null;
    const confidence = primary.confidence !== undefined ? primary.confidence : null;

    const dob = raw.dob || raw.date_of_birth || raw.birth_date || primary.dob || null;
    const age = raw.age || (dob ? Math.floor((new Date() - new Date(formatDobToYmd(dob))) / (365.25 * 24 * 60 * 60 * 1000)) : null);
    const gender = raw.gender || primary.gender || null;
    const pan = raw.pan || raw.pan_number || raw.pan_id || (id && /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i.test(String(id).trim()) ? String(id).trim().toUpperCase() : null);
    const email = raw.email || raw.email_id || null;
    const score = confidence !== null ? Number(confidence) : (raw.score || raw.cibil_score || raw.credit_score || null);

    let line1 = '';
    let line2 = '';
    let city = raw.city || '';
    let state = raw.state || '';
    let pincode = raw.pincode || raw.postal_code || raw.zip || '';
    let selectedAddress = '';

    if (typeof primary.address === 'string' && primary.address.trim()) {
        selectedAddress = primary.address.trim();
    } else if (Array.isArray(raw.address) && raw.address.length > 0) {
        const firstAddr = raw.address[0];
        if (typeof firstAddr === 'object' && firstAddr !== null) {
            line1 = firstAddr.first_line_of_address || firstAddr.line1 || firstAddr.address_line1 || firstAddr.street || '';
            line2 = firstAddr.second_line_of_address || firstAddr.line2 || firstAddr.address_line2 || firstAddr.locality || '';
            city = firstAddr.city || city;
            state = firstAddr.state || state;
            pincode = firstAddr.postal_code || firstAddr.pincode || firstAddr.zip || pincode;
            selectedAddress = [line1, line2, firstAddr.third_line_of_address, city, state, pincode].filter(Boolean).join(', ').replace(/,\s*,+/g, ',').trim();
        } else if (typeof firstAddr === 'string') {
            selectedAddress = firstAddr;
        }
    } else if (typeof raw.address === 'object' && raw.address !== null) {
        const addr = raw.address;
        line1 = addr.first_line_of_address || addr.line1 || addr.address_line1 || addr.street || '';
        line2 = addr.second_line_of_address || addr.line2 || addr.address_line2 || addr.locality || '';
        city = addr.city || city;
        state = addr.state || state;
        pincode = addr.postal_code || addr.pincode || addr.zip || pincode;
        selectedAddress = [line1, line2, addr.third_line_of_address, city, state, pincode].filter(Boolean).join(', ').replace(/,\s*,+/g, ',').trim();
    } else if (typeof raw.address === 'string') {
        selectedAddress = raw.address;
    }

    if (!selectedAddress && (line1 || city || state || pincode)) {
        selectedAddress = [line1, line2, city, state, pincode].filter(Boolean).join(', ').replace(/,\s*,+/g, ',').trim();
    }

    return {
        name,
        fname,
        fatherName: fname,
        mobile,
        alt,
        altPhone: alt,
        id,
        idNumber: id,
        country,
        matchScore,
        confidence,
        dob: dob ? formatDobToYmd(dob) : null,
        age: age ? Number(age) : null,
        gender: gender ? (String(gender).toLowerCase().startsWith('f') ? 'Female' : 'Male') : null,
        pan: pan ? String(pan).toUpperCase() : null,
        email: email || null,
        score: score ? Number(score) : null,
        selectedAddress: selectedAddress || null,
        addressComponents: { line1, line2, city, state, pincode },
        totalRecords: raw.total_records || (Array.isArray(raw.results) ? raw.results.length : (primary ? 1 : 0)),
        results: Array.isArray(raw.results) ? raw.results : [],
        primaryResult: primary,
        isMobileIntel,
        raw
    };
};
exports.extractReferencePrefillFields = extractReferencePrefillFields;

const enrichSingleReference = async (customerId, slotIndex, refName, refPhone, refRelation, leadId = null, opts = {}) => {
    if (!customerId || !refPhone) return null;
    const cleanPhone = String(refPhone).replace(/\D/g, '').slice(-10);
    if (!cleanPhone || !/^[6-9]\d{9}$/.test(cleanPhone) || /^(\d)\1{9}$/.test(cleanPhone)) return null;

    // Defense-in-depth: never run Mobile Intelligence on CRIF / Bureau / Discovered contacts
    if (
        /(crif|cibil|experian|bureau)\s*contact/i.test(String(refRelation || '')) ||
        /^(discovered\s*(contact|mobile(\s*record)?)|alternate\s*contact)$/i.test(String(refRelation || '').trim()) ||
        /\((CRIF|CIBIL|EXPERIAN|Bureau)\)\s*$/i.test(String(refName || '').trim())
    ) {
        console.warn(`[enrichSingleReference] Blocked bureau/discovered contact lookup for ${cleanPhone} (${refName || 'unknown'})`);
        return null;
    }

    const db = require('../../config/db').default;
    const slot = Math.min(Math.max(Number(slotIndex) || 1, 1), 8);

    // DB-level idempotency check: if this customer/lead already has stored Mobile Intelligence JSON for this number, reuse it without hitting gateway
    if (!opts?.force) {
        try {
            let savedApiJson = null;
            if (slot <= 2) {
                const [uSaved] = await db.query(
                    `SELECT reference1_phone, reference1_api_response, reference2_phone, reference2_api_response FROM users WHERE id = ? LIMIT 1`,
                    [customerId]
                );
                const uRow = uSaved?.[0];
                if (uRow) {
                    const p1 = String(uRow.reference1_phone || '').replace(/\D/g, '').slice(-10);
                    const p2 = String(uRow.reference2_phone || '').replace(/\D/g, '').slice(-10);
                    if (p1 === cleanPhone && uRow.reference1_api_response) savedApiJson = uRow.reference1_api_response;
                    else if (p2 === cleanPhone && uRow.reference2_api_response) savedApiJson = uRow.reference2_api_response;
                }
            }
            if (!savedApiJson) {
                const [lrSaved] = await db.query(
                    `SELECT api_response FROM lead_references
                     WHERE (user_id = ? OR (lead_id IS NOT NULL AND lead_id = ?))
                       AND RIGHT(REGEXP_REPLACE(COALESCE(mobile, ''), '[^0-9]', ''), 10) = ?
                       AND api_response IS NOT NULL AND api_response != ''
                     ORDER BY id DESC LIMIT 1`,
                    [customerId, leadId || customerId, cleanPhone]
                );
                if (lrSaved?.[0]?.api_response) savedApiJson = lrSaved[0].api_response;
            }
            if (savedApiJson) {
                const parsedSaved = typeof savedApiJson === 'string' ? JSON.parse(savedApiJson) : savedApiJson;
                const savedExtracted = extractReferencePrefillFields(parsedSaved);
                console.log(`[enrichSingleReference] Skipping duplicate gateway call — reusing existing DB response for customer #${customerId} (${cleanPhone})`);
                return {
                    slot,
                    phone: cleanPhone,
                    name: refName || savedExtracted?.raw?.name || null,
                    linkedLoanId: null,
                    extracted: savedExtracted,
                    isServiceDown: false,
                    isError: false,
                    from_cache: true,
                    raw: parsedSaved
                };
            }
        } catch (idempErr) {
            console.warn('[enrichSingleReference] DB idempotency check warning:', idempErr?.message);
        }
    }

    let linkedLoanId = null;
    try {
        const [leadMatches] = await db.query(
            'SELECT lead_number, application_no, id FROM leads WHERE mobile = ? ORDER BY id DESC LIMIT 1',
            [cleanPhone]
        );
        if (leadMatches && leadMatches.length > 0) {
            linkedLoanId = leadMatches[0].lead_number || leadMatches[0].application_no || `LEAD-${leadMatches[0].id}`;
        } else {
            const [userMatches] = await db.query(
                'SELECT id FROM users WHERE mobile_number = ? OR phone = ? ORDER BY id DESC LIMIT 1',
                [cleanPhone, cleanPhone]
            );
            if (userMatches && userMatches.length > 0) {
                linkedLoanId = `USER-${userMatches[0].id}`;
            }
        }
    } catch (e) {
        console.warn(`[enrichSingleReference] DB lookup warning for slot ${slot}:`, e?.message);
    }

    let prefillRes = null;
    let extracted = null;
    try {
        const nameParts = String(refName || 'Customer').trim().split(/\s+/);
        const firstName = nameParts[0] || 'Customer';
        const lastName = nameParts.slice(1).join(' ') || firstName;

        prefillRes = await fetchReferencePrefillGateway({
            mobileNumber: cleanPhone,
            firstName,
            lastName,
            userId: customerId,
            leadId: leadId || customerId,
            req: opts?.req,
            module_stage: opts?.module_stage || 'ONBOARDING',
            bypassFailCache: Boolean(opts?.bypassFailCache)
        });
        if (prefillRes && prefillRes.raw && !prefillRes.isError) {
            extracted = prefillRes.data || extractReferencePrefillFields(prefillRes.raw);
        }
    } catch (apiErr) {
        console.warn(`[enrichSingleReference] Gateway warning for ${cleanPhone}:`, apiErr?.message);
    }

    const hasMeaningfulFields = Boolean(
        extracted && (
            extracted.name ||
            extracted.fname ||
            extracted.alt ||
            extracted.id ||
            extracted.selectedAddress ||
            extracted.pan ||
            extracted.dob ||
            (Array.isArray(extracted.results) && extracted.results.length > 0)
        )
    );
    const hasValidIntel = Boolean(prefillRes && prefillRes.raw && !prefillRes.isError && hasMeaningfulFields);
    const effectiveName = refName || extracted?.raw?.result?.name || extracted?.raw?.name || null;
    const effectiveAddress = extracted?.selectedAddress || null;
    const apiJson = hasValidIntel ? JSON.stringify(prefillRes.raw) : null;
    const finalStatus = hasValidIntel ? 'VERIFIED' : (opts?.markAttemptOnFail ? 'FAILED' : 'PENDING');

    // 1. Update users table if slot <= 4 (or 1-2)
    if (slot <= 4) {
        try {
            const updateSql = `
                UPDATE users SET
                    reference${slot}_name = COALESCE(?, reference${slot}_name),
                    reference${slot}_phone = ?,
                    reference${slot}_relation = COALESCE(?, reference${slot}_relation),
                    reference${slot}_dob = COALESCE(?, reference${slot}_dob),
                    reference${slot}_age = COALESCE(?, reference${slot}_age),
                    reference${slot}_gender = COALESCE(?, reference${slot}_gender),
                    reference${slot}_pan = COALESCE(?, reference${slot}_pan),
                    reference${slot}_email = COALESCE(?, reference${slot}_email),
                    reference${slot}_address = COALESCE(?, reference${slot}_address),
                    reference${slot}_loan_id = COALESCE(?, reference${slot}_loan_id),
                    reference${slot}_score = COALESCE(?, reference${slot}_score),
                    reference${slot}_api_response = COALESCE(?, reference${slot}_api_response),
                    reference${slot}_status = ?,
                    updated_at = NOW()
                WHERE id = ?
            `;
            const params = [
                effectiveName,
                cleanPhone,
                refRelation || null,
                extracted?.dob || null,
                extracted?.age || null,
                extracted?.gender || null,
                extracted?.pan || null,
                extracted?.email || null,
                effectiveAddress,
                linkedLoanId || null,
                extracted?.score || null,
                apiJson,
                finalStatus,
                customerId
            ];
            await db.query(updateSql, params);
            console.log(`[enrichSingleReference] ✅ Enriched reference slot ${slot} in users table for customer #${customerId} (${cleanPhone})`);
        } catch (dbErr) {
            console.warn(`[enrichSingleReference] Users table update notice:`, dbErr?.message);
        }
    }

    // 2. Update or Insert into lead_references table for complete relational persistence up to 8 references
    try {
        const [refRows] = await db.query(
            'SELECT id FROM lead_references WHERE (user_id = ? OR (lead_id IS NOT NULL AND lead_id = ?)) AND (mobile = ? OR slot_index = ?) ORDER BY id DESC LIMIT 1',
            [customerId, leadId || customerId, cleanPhone, slot]
        );
        if (refRows && refRows.length > 0) {
            await db.query(
                `UPDATE lead_references SET
                    name = COALESCE(?, name),
                    relationship = COALESCE(?, relationship),
                    dob = COALESCE(?, dob),
                    age = COALESCE(?, age),
                    gender = COALESCE(?, gender),
                    pan = COALESCE(?, pan),
                    email = COALESCE(?, email),
                    selected_address = COALESCE(?, selected_address),
                    address = COALESCE(?, address),
                    loan_id = COALESCE(?, loan_id),
                    score = COALESCE(?, score),
                    api_response = COALESCE(?, api_response),
                    status = ?,
                    updated_at = NOW()
                 WHERE id = ?`,
                [
                    effectiveName,
                    refRelation || null,
                    extracted?.dob || null,
                    extracted?.age || null,
                    extracted?.gender || null,
                    extracted?.pan || null,
                    extracted?.email || null,
                    effectiveAddress,
                    effectiveAddress,
                    linkedLoanId || null,
                    extracted?.score || null,
                    apiJson,
                    finalStatus,
                    refRows[0].id
                ]
            );
            console.log(`[enrichSingleReference] ✅ Updated lead_references record #${refRows[0].id} for slot ${slot}`);
        } else if (slot >= 3) {
            await db.query(
                `INSERT INTO lead_references
                    (user_id, lead_id, slot_index, name, relationship, mobile, email, dob, age, gender, pan, address, selected_address, loan_id, score, api_response, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    customerId,
                    leadId || null,
                    slot,
                    effectiveName,
                    refRelation || 'Friend',
                    cleanPhone,
                    extracted?.email || null,
                    extracted?.dob || null,
                    extracted?.age || null,
                    extracted?.gender || null,
                    extracted?.pan || null,
                    effectiveAddress,
                    effectiveAddress,
                    linkedLoanId || null,
                    extracted?.score || null,
                    apiJson,
                    finalStatus
                ]
            );
            console.log(`[enrichSingleReference] ✅ Inserted enriched lead_references record for slot ${slot}`);
        }
    } catch (refTableErr) {
        console.warn(`[enrichSingleReference] lead_references table sync notice:`, refTableErr?.message);
    }

    return {
        slot,
        phone: cleanPhone,
        name: effectiveName,
        linkedLoanId,
        extracted: hasValidIntel ? extracted : null,
        isServiceDown: Boolean(prefillRes?.isServiceDown),
        isError: Boolean(prefillRes?.isError || !hasValidIntel),
        raw: hasValidIntel ? prefillRes.raw : null
    };
};
exports.enrichSingleReference = enrichSingleReference;

// --- In-memory deduplication & caches for paid endpoints ---
const panCache = new Map();
const panInFlight = new Map();
const bankCache = new Map();
const bankInFlight = new Map();
const ifscCache = new Map();
const ifscInFlight = new Map();
const uanDirectCache = new Map();
const uanDirectInFlight = new Map();
const refPrefillCache = new Map();
const refPrefillInFlight = new Map();
const enrichDomainAgeCache = new Map();
const enrichDomainAgeInFlight = new Map();
const enrichIpGeoCache = new Map();
const enrichIpGeoInFlight = new Map();
const enrichRevGeoCache = new Map();
const enrichRevGeoInFlight = new Map();

// --- Direct Gateway Functions ---
const validatePanGateway = async (params) => {
    const pan = String(params.pan || params.panNumber || '').trim().toUpperCase();
    const name = String(params.name || params.fullName || '').trim();

    if (!validatePanFormat(pan)) throw new Error(`Invalid PAN format '${pan}'. Must match [A-Z]{5}[0-9]{4}[A-Z]{1}`);

    // 1. In-memory & Persistent DB cache check (includes 24h failure lock)
    const panCacheKey = `PAN:${pan}`;
    if (panCache.has(pan)) {
        console.log(`[validatePanGateway] Returning in-memory cached PAN verification for ${pan}`);
        return panCache.get(pan);
    }
    const dbPanCached = await getCachedLookup([panCacheKey]);
    if (dbPanCached) {
        const cachedRaw = dbPanCached?.data?.raw || {};
        const cachedHttp = Number(cachedRaw?.http_response_code || cachedRaw?.statusCode || cachedRaw?.status?.code || 0);
        const cachedMsg = String(cachedRaw?.message || cachedRaw?.status_message || '');
        const isTransientOrPermErr = Boolean(
            dbPanCached.isError &&
            (cachedHttp === 403 || cachedHttp >= 500 || /not been assigned|api not assigned|server error|timeout/i.test(cachedMsg))
        );
        if (!isTransientOrPermErr) {
            if (!dbPanCached.isError) panCache.set(pan, dbPanCached.data);
            return dbPanCached.data;
        }
    }

    // 2. In-flight request deduplication
    if (panInFlight.has(pan)) {
        console.log(`[validatePanGateway] Request in-flight for PAN ${pan}, awaiting promise...`);
        return await panInFlight.get(pan);
    }

    // 3. Database cache check (check if pan_card_details already has verified record)
    try {
        const db = require('../../config/db').default;
        const [existingRows] = await db.query(
            'SELECT * FROM pan_card_details WHERE pan_number = ? AND is_verified = 1 ORDER BY id DESC LIMIT 1',
            [pan]
        );
        if (existingRows && existingRows.length > 0) {
            const row = existingRows[0];
            let rawData = {};
            try {
                rawData = typeof row.api_response === 'string' ? JSON.parse(row.api_response) : (row.api_response || {});
            } catch (_) {}

            let addressObj = null;
            if (row.address) {
                try {
                    addressObj = typeof row.address === 'string' ? JSON.parse(row.address) : row.address;
                } catch (_) {
                    addressObj = { full_address: row.address };
                }
            }

            const cachedResult = {
                raw: rawData,
                data: {
                    pan: row.pan_number,
                    pan_number: row.pan_number,
                    full_name: row.pan_name,
                    fullname: row.pan_name,
                    fullName: row.pan_name,
                    name: row.pan_name,
                    father_name: row.father_name,
                    fatherName: row.father_name,
                    dob: row.dob,
                    pan_status: row.pan_status || 'Active and operative',
                    pan_allotment_date: row.pan_allotment_date,
                    aadhaar_linked: Boolean(row.aadhaar_linked),
                    pan_type: row.pan_type,
                    category: row.pan_type,
                    address: addressObj,
                    is_salaried: row.is_salaried
                },
                cached: true
            };
            panCache.set(pan, cachedResult);
            await setCachedLookup([panCacheKey], 'PAN_ADVANCE', cachedResult, ENRICH_CACHE_TTL_MS, false);
            console.log(`[validatePanGateway] Returning database-cached PAN verification for ${pan}`);
            return cachedResult;
        }
    } catch (dbErr) {
        console.warn('[validatePanGateway] DB cache check notice:', dbErr.message);
    }

    const credentials = getGatewayCredentials();
    const clientRef = (params.leadId || params.lead_id || params.userId || params.user_id) ? (String(params.leadId || params.lead_id || params.userId || params.user_id).startsWith('LEAD-') ? String(params.leadId || params.lead_id || params.userId || params.user_id) : `LEAD-${params.leadId || params.lead_id || params.userId || params.user_id}`) : undefined;
    const payload = {
        api_id: credentials.api_id,
        api_key: credentials.api_key,
        token_id: credentials.token_id,
        pan: pan,
        ...(clientRef ? { client_ref_num: clientRef } : {})
    };

    console.log(`[verifyPan] Direct Gateway Plus API call for PAN: ${pan}`);
    const baseUrl = GATEWAY_BASE_URL();
    const endpoint = `${baseUrl}/srv2/validation/pan/plus`;

    const fetchPromise = (async () => {
        try {
            const apiResult = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                req: params.req,
                fallbackStage: params.module_stage || (params.req?.telecaller ? 'TELECALLER' : 'ONBOARDING'),
                api_name: 'PAN Advance',
                api_category: 'KYC_VERIFICATION',
                service_provider: 'Bharat API Cloud',
                endpoint_url: endpoint,
                http_method: 'POST',
                user_id: params.userId || params.user_id,
                lead_id: params.leadId || params.lead_id,
                caller_name: params.caller_name,
                caller_role: params.caller_role,
                request_payload: payload,
                fn: async () => {
                    const response = await axios_1.default.post(endpoint, payload, {
                        headers: {
                            'Content-Type': 'application/json',
                            'Accept': '*/*'
                        },
                        timeout: GATEWAY_TIMEOUT,
                        validateStatus: () => true
                    });

                    const resData = response?.data || {};
                    const resultObj = resData.data || resData.result || resData;
                    const fullName = resultObj.fullname || resultObj.fullName || resultObj.full_name || (resultObj.first_name ? `${resultObj.first_name} ${resultObj.last_name || ''}`.trim() : '') || resultObj.name || resultObj.pan_name || resultObj.registered_name || '';
                    const panStatus = resultObj.pan_status || resultObj.status || (resData.status?.type === 'success' || resData.status?.code === 200 ? 'Active and operative' : '');
                    const panAllotmentDate = resultObj.pan_allotment_date || resultObj.allotment_date || resultObj.issue_date || resultObj.pan_issue_date || resultObj.date_of_issue || null;
                    
                    let aadhaarLinked = null;
                    if (resultObj.aadhaar_linked !== undefined && resultObj.aadhaar_linked !== null) {
                        aadhaarLinked = typeof resultObj.aadhaar_linked === 'boolean' ? resultObj.aadhaar_linked : (String(resultObj.aadhaar_linked).toLowerCase() === 'true' || String(resultObj.aadhaar_linked).toLowerCase() === 'y' || String(resultObj.aadhaar_linked).toLowerCase() === 'yes');
                    } else if (resultObj.is_aadhaar_linked !== undefined && resultObj.is_aadhaar_linked !== null) {
                        aadhaarLinked = Boolean(resultObj.is_aadhaar_linked);
                    } else if (resultObj.aadhaar_linkage !== undefined && resultObj.aadhaar_linkage !== null) {
                        aadhaarLinked = Boolean(resultObj.aadhaar_linkage);
                    }

                    const dob = resultObj.dob || resultObj.dateOfBirth || resultObj.date_of_birth || null;
                    const panType = resultObj.pan_type || resultObj.category || resultObj.type || null;
                    const fatherName = resultObj.father_name || resultObj.father_full_name || resultObj.fatherName || null;
                    const isSalaried = resultObj.is_salaried || resultObj.salaried_status || resultObj.salaried || null;

                    let address = null;
                    if (resultObj.address && typeof resultObj.address === 'object') {
                        address = resultObj.address;
                    } else if (resultObj.building_name || resultObj.locality || resultObj.city || resultObj.state || resultObj.pincode || resultObj.street_name) {
                        address = {
                            building_name: resultObj.building_name || null,
                            street_name: resultObj.street_name || null,
                            locality: resultObj.locality || null,
                            city: resultObj.city || null,
                            state: resultObj.state || null,
                            pincode: resultObj.pincode || null
                        };
                    }

                    const gender = resultObj.gender || null;

                    return {
                        raw: resData,
                        data: {
                            pan: resultObj.pan || pan,
                            pan_number: resultObj.pan || pan,
                            full_name: fullName,
                            fullname: fullName,
                            fullName: fullName,
                            name: fullName,
                            first_name: resultObj.first_name || '',
                            last_name: resultObj.last_name || '',
                            pan_status: panStatus,
                            pan_allotment_date: panAllotmentDate,
                            aadhaar_linked: aadhaarLinked,
                            dob,
                            pan_type: panType,
                            category: panType,
                            father_name: fatherName,
                            is_salaried: isSalaried,
                            address,
                            gender
                        }
                    };
                }
            });

            const rawResp = apiResult?.raw || {};
            const isPanFail = Boolean(
                apiResult?.isError ||
                rawResp.status === 'error' ||
                rawResp.status === 'failed' ||
                rawResp.status === false ||
                rawResp.status === 0 ||
                (typeof rawResp.status === 'object' && rawResp.status?.code >= 400) ||
                rawResp.http_response_code >= 400 ||
                (rawResp.result_code !== undefined && rawResp.result_code !== null && rawResp.result_code !== 101) ||
                rawResp.error
            );
            if (apiResult && !isPanFail) {
                panCache.set(pan, apiResult);
                await setCachedLookup([panCacheKey], 'PAN_ADVANCE', apiResult, ENRICH_CACHE_TTL_MS, false);
            } else if (apiResult) {
                const httpCode = Number(rawResp.http_response_code || rawResp.statusCode || rawResp.status?.code || 0);
                const errText = String(rawResp.message || rawResp.status_message || '');
                const isPermanentInvalidPan = Number(rawResp.result_code) === 102 || httpCode === 404 || /invalid pan|not found|does not exist/i.test(errText);
                const isTransientOrUnassigned = httpCode === 403 || httpCode >= 500 || /not been assigned|api not assigned|server error|timeout/i.test(errText);
                if (isPermanentInvalidPan && !isTransientOrUnassigned) {
                    await setCachedLookup([panCacheKey], 'PAN_ADVANCE', apiResult, ENRICH_NOTFOUND_TTL_MS, true);
                }
            }
            return apiResult;
        } finally {
            panInFlight.delete(pan);
        }
    })();

    panInFlight.set(pan, fetchPromise);
    return await fetchPromise;
};
exports.validatePanGateway = validatePanGateway;

const verifyBankAccountGateway = async (params) => {
    const accountNumber = String(params.accountNumber || params.account_number || '').trim();
    const ifsc = String(params.ifsc || params.ifscCode || '').trim().toUpperCase();
    const panName = String(params.panName || params.name || params.applicantName || '').trim();

    if (!accountNumber || !ifsc) throw new Error('Account number and IFSC code are required for bank verification');
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) throw new Error(`Invalid IFSC format '${ifsc}'`);

    const bankLockKey = `${accountNumber}_${ifsc}`;
    const bankCacheKey = `BANK:${bankLockKey}`;
    if (bankCache.has(bankLockKey)) {
        console.log(`[verifyBankAccountGateway] Returning in-memory cached bank verification for ${bankLockKey}`);
        return bankCache.get(bankLockKey);
    }
    const dbBankCached = await getCachedLookup([bankCacheKey]);
    if (dbBankCached) {
        if (!dbBankCached.isError) bankCache.set(bankLockKey, dbBankCached.data);
        return dbBankCached.data;
    }
    if (bankInFlight.has(bankLockKey)) {
        console.log(`[verifyBankAccountGateway] Request in-flight for ${bankLockKey}, awaiting promise...`);
        return await bankInFlight.get(bankLockKey);
    }

    // Check DB bank_details
    try {
        const db = require('../../config/db').default;
        const [existing] = await db.query(
            'SELECT * FROM bank_details WHERE account_number = ? AND (is_verified = 1 OR status = "VERIFIED") ORDER BY id DESC LIMIT 1',
            [accountNumber]
        );
        if (existing && existing.length > 0) {
            const r = existing[0];
            let rawData = {};
            try { rawData = typeof r.api_response === 'string' ? JSON.parse(r.api_response) : (r.api_response || {}); } catch (_) {}
            const cachedResult = {
                raw: rawData,
                data: {
                    account_number: r.account_number,
                    ifsc: r.ifsc_code || ifsc,
                    account_holder_name: r.account_holder_name,
                    account_exists: true,
                    is_valid: true,
                    bank_name: r.bank_name,
                    branch: r.branch_name,
                    name_match: panName && r.account_holder_name ? compareIndianNames(panName, r.account_holder_name) : null
                },
                cached: true
            };
            bankCache.set(bankLockKey, cachedResult);
            await setCachedLookup([bankCacheKey], 'BANK_VERIFY', cachedResult, ENRICH_CACHE_TTL_MS, false);
            console.log(`[verifyBankAccountGateway] Returning database-cached bank verification for ${bankLockKey}`);
            return cachedResult;
        }
    } catch (dbErr) {
        console.warn('[verifyBankAccountGateway] DB check notice:', dbErr.message);
    }

    const fetchPromise = (async () => {
        try {
            const credentials = getGatewayCredentials();
            const clientRef = (params.leadId || params.lead_id || params.userId || params.user_id) ? (String(params.leadId || params.lead_id || params.userId || params.user_id).startsWith('LEAD-') ? String(params.leadId || params.lead_id || params.userId || params.user_id) : `LEAD-${params.leadId || params.lead_id || params.userId || params.user_id}`) : undefined;
            const payload = {
                api_id: credentials.api_id,
                api_key: credentials.api_key,
                token_id: credentials.token_id,
                account_number: accountNumber,
                ifsc: ifsc,
                ...(clientRef ? { client_ref_num: clientRef } : {})
            };

            console.log(`[verifyBankAccount] Calling Bharat API: ${accountNumber}, IFSC: ${ifsc}`);
            const endpoint = `${GATEWAY_BASE_URL()}/api/v1/validate_bank_account`;

            const result = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                req: params.req,
                fallbackStage: params.module_stage || (params.req?.telecaller ? 'TELECALLER' : 'ONBOARDING'),
                api_name: 'Bank Account Number Verify',
                api_category: 'BANK_ANALYSIS',
                service_provider: 'Bharat API Cloud',
                endpoint_url: endpoint,
                http_method: 'POST',
                user_id: params.userId || params.user_id,
                lead_id: params.leadId || params.lead_id,
                caller_name: params.caller_name,
                caller_role: params.caller_role,
                request_payload: payload,
                fn: async () => {
                    const response = await axios_1.default.post(endpoint, payload, {
                        headers: BHARAT_HEADERS,
                        timeout: GATEWAY_TIMEOUT,
                        validateStatus: () => true
                    });

                    const resData = response.data || {};
                    const rawResult = resData.data || resData.result || resData;
                    const accountHolderName = rawResult.account_holder_name || rawResult.beneficiary_name || rawResult.name || rawResult.holder_name || '';
                    const accountExists = rawResult.account_exists !== undefined ? Boolean(rawResult.account_exists) : (rawResult.is_valid !== undefined ? Boolean(rawResult.is_valid) : (resData.status === 'success' || resData.status === true));
                    const bankName = rawResult.bank_name || rawResult.bank || '';
                    const branch = rawResult.branch || rawResult.branch_name || '';

                    let nameMatchResult = null;
                    if (panName && accountHolderName) {
                        nameMatchResult = compareIndianNames(panName, accountHolderName);
                    }

                    return {
                        raw: resData,
                        data: {
                            account_number: accountNumber,
                            ifsc: ifsc,
                            account_holder_name: accountHolderName,
                            account_exists: accountExists,
                            is_valid: accountExists,
                            bank_name: bankName,
                            branch: branch,
                            name_match: nameMatchResult
                        }
                    };
                }
            });

            const rawBank = result?.raw || {};
            const isBankFail = Boolean(result?.isError || rawBank.status === 'error' || rawBank.status === false || rawBank.error);
            if (result && !isBankFail && result.data?.account_exists) {
                bankCache.set(bankLockKey, result);
                await setCachedLookup([bankCacheKey], 'BANK_VERIFY', result, ENRICH_CACHE_TTL_MS, false);
            } else if (result) {
                await setCachedLookup([bankCacheKey], 'BANK_VERIFY', result, ENRICH_FAIL_COOLDOWN_MS, true);
            }
            return result;
        } finally {
            bankInFlight.delete(bankLockKey);
        }
    })();

    bankInFlight.set(bankLockKey, fetchPromise);
    return await fetchPromise;
};
exports.verifyBankAccountGateway = verifyBankAccountGateway;

const lookupIfscGateway = async (params) => {
    const ifsc = String(params.ifsc || params.ifscCode || '').trim().toUpperCase();
    if (!ifsc || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) throw new Error('Valid 11-character IFSC code is required');

    const ifscCacheKey = `IFSC:${ifsc}`;
    if (ifscCache.has(ifsc)) {
        return ifscCache.get(ifsc);
    }
    const dbIfscCached = await getCachedLookup([ifscCacheKey]);
    if (dbIfscCached) {
        if (!dbIfscCached.isError) ifscCache.set(ifsc, dbIfscCached.data);
        return dbIfscCached.data;
    }
    if (ifscInFlight.has(ifsc)) {
        return await ifscInFlight.get(ifsc);
    }

    const fetchPromise = (async () => {
        try {
            const credentials = getGatewayCredentials();
            const clientRef = (params.leadId || params.lead_id || params.userId || params.user_id) ? (String(params.leadId || params.lead_id || params.userId || params.user_id).startsWith('LEAD-') ? String(params.leadId || params.lead_id || params.userId || params.user_id) : `LEAD-${params.leadId || params.lead_id || params.userId || params.user_id}`) : undefined;
            const payload = {
                api_id: credentials.api_id,
                api_key: credentials.api_key,
                token_id: credentials.token_id,
                ifsc: ifsc,
                ...(clientRef ? { client_ref_num: clientRef } : {})
            };

            console.log(`[lookupIfsc] Calling Bharat API for IFSC: ${ifsc}`);
            const endpoint = `${GATEWAY_BASE_URL()}/bank/ifsc`;

            const result = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                req: params.req,
                fallbackStage: params.module_stage || (params.req?.telecaller ? 'TELECALLER' : 'ONBOARDING'),
                api_name: 'IFSC to Bank',
                api_category: 'BANK_ANALYSIS',
                service_provider: 'Bharat API Cloud',
                endpoint_url: endpoint,
                http_method: 'POST',
                user_id: params.userId || params.user_id,
                lead_id: params.leadId || params.lead_id,
                caller_name: params.caller_name,
                caller_role: params.caller_role,
                request_payload: payload,
                fn: async () => {
                    const response = await axios_1.default.post(endpoint, payload, {
                        headers: BHARAT_HEADERS,
                        timeout: GATEWAY_TIMEOUT,
                        validateStatus: () => true
                    });

                    const resData = response.data || {};
                    const rawResult = resData.data || resData.result || resData;

                    return {
                        raw: resData,
                        data: {
                            ifsc: ifsc,
                            bank: rawResult.bank || rawResult.bank_name || '',
                            branch: rawResult.branch || '',
                            city: rawResult.city || '',
                            state: rawResult.state || '',
                            address: rawResult.address || '',
                            micr: rawResult.micr || '',
                            upi_enabled: rawResult.upi_enabled !== undefined ? Boolean(rawResult.upi_enabled) : (rawResult.upi !== undefined ? Boolean(rawResult.upi) : true),
                            neft_enabled: rawResult.neft_enabled !== undefined ? Boolean(rawResult.neft_enabled) : (rawResult.neft !== undefined ? Boolean(rawResult.neft) : true),
                            rtgs_enabled: rawResult.rtgs_enabled !== undefined ? Boolean(rawResult.rtgs_enabled) : (rawResult.rtgs !== undefined ? Boolean(rawResult.rtgs) : true),
                            imps_enabled: rawResult.imps_enabled !== undefined ? Boolean(rawResult.imps_enabled) : (rawResult.imps !== undefined ? Boolean(rawResult.imps) : true)
                        }
                    };
                }
            });

            const isIfscFail = Boolean(result?.isError || result?.raw?.error || result?.raw?.status === false);
            if (result && !isIfscFail) {
                ifscCache.set(ifsc, result);
                await setCachedLookup([ifscCacheKey], 'IFSC_LOOKUP', result, ENRICH_CACHE_TTL_MS, false);
            } else if (result) {
                await setCachedLookup([ifscCacheKey], 'IFSC_LOOKUP', result, ENRICH_FAIL_COOLDOWN_MS, true);
            }
            return result;
        } finally {
            ifscInFlight.delete(ifsc);
        }
    })();

    ifscInFlight.set(ifsc, fetchPromise);
    return await fetchPromise;
};
exports.lookupIfscGateway = lookupIfscGateway;

const uanCache = new Map();
const uanInFlight = new Map();

const discoverUanByMobileGateway = async (params) => {
    const mobile = String(params.mobile || params.mobileNumber || params.phone || '').replace(/\D/g, '').slice(-10);
    if (!mobile || !/^[6-9]\d{9}$/.test(mobile) || /^(\d)\1{9}$/.test(mobile)) {
        return { raw: { status: false, message: 'Invalid Indian 10-digit mobile number' }, data: { mobile, uan_list: [], primary_uan: null, details: null }, isError: true };
    }

    const uanCacheKey = `UAN_MOBILE:${mobile}`;
    // 1. In-memory & Persistent DB cache check (locks BOTH found UAN and 'not found' / failed so repeat opens never re-bill Get UAN)
    if (uanCache.has(mobile)) {
        console.log(`[discoverUanByMobile] Returning in-memory cached UAN for mobile: ${mobile}`);
        return uanCache.get(mobile);
    }
    const dbUanCached = await getCachedLookup([uanCacheKey]);
    if (dbUanCached) {
        uanCache.set(mobile, dbUanCached.data);
        console.log(`[discoverUanByMobile] Returning DB-locked UAN cache for mobile: ${mobile} (hasUan=${Boolean(dbUanCached.data?.data?.primary_uan)})`);
        return dbUanCached.data;
    }
    if (uanInFlight.has(mobile)) {
        console.log(`[discoverUanByMobile] Request already in-flight for mobile: ${mobile}. Awaiting existing promise...`);
        return await uanInFlight.get(mobile);
    }

    // 2. Database cache check (check if mobile already has UAN stored)
    try {
        const db = require('../../config/db').default;
        const [existingRows] = await db.query(
            'SELECT uan, uan_data FROM users WHERE (mobile_number = ? OR phone = ?) AND uan IS NOT NULL AND uan != "" AND uan != "Not Available" LIMIT 1',
            [mobile, mobile]
        );
        if (existingRows && existingRows.length > 0) {
            const cachedUan = existingRows[0].uan;
            let cachedData = {};
            try {
                cachedData = typeof existingRows[0].uan_data === 'string' ? JSON.parse(existingRows[0].uan_data) : (existingRows[0].uan_data || {});
            } catch (_) {}

            const cachedResult = {
                raw: cachedData,
                data: {
                    mobile: mobile,
                    uan_list: [cachedUan],
                    primary_uan: cachedUan,
                    details: cachedData?.data?.details || cachedData?.data || cachedData
                },
                cached: true
            };
            uanCache.set(mobile, cachedResult);
            await setCachedLookup([uanCacheKey], 'GET_UAN', cachedResult, ENRICH_CACHE_TTL_MS, false);
            console.log(`[discoverUanByMobile] Returning database-cached UAN (${cachedUan}) for mobile: ${mobile}`);
            return cachedResult;
        }
    } catch (dbErr) {
        console.warn('[discoverUanByMobile] DB cache lookup notice:', dbErr.message);
    }

    const credentials = getGatewayCredentials();
    const clientRef = (params.leadId || params.lead_id || params.userId || params.user_id) ? (String(params.leadId || params.lead_id || params.userId || params.user_id).startsWith('LEAD-') ? String(params.leadId || params.lead_id || params.userId || params.user_id) : `LEAD-${params.leadId || params.lead_id || params.userId || params.user_id}`) : undefined;
    const payload = {
        api_id: credentials.api_id,
        api_key: credentials.api_key,
        token_id: credentials.token_id,
        mobile: mobile,
        ...(clientRef ? { client_ref_num: clientRef } : {})
    };

    console.log(`[discoverUanByMobile] Calling Bharat API for mobile: ${mobile}`);
    const endpoint = `${GATEWAY_BASE_URL()}/srv3/uan-mobile`;

    const fetchPromise = (async () => {
        try {
            const result = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                req: params.req,
                fallbackStage: params.module_stage || (params.req?.telecaller ? 'TELECALLER' : 'ONBOARDING'),
                api_name: 'Get UAN',
                api_category: 'EMPLOYMENT_CHECK',
                service_provider: 'Bharat API Cloud',
                endpoint_url: endpoint,
                http_method: 'POST',
                user_id: params.userId || params.user_id,
                lead_id: params.leadId || params.lead_id,
                caller_name: params.caller_name,
                caller_role: params.caller_role,
                request_payload: payload,
                fn: async () => {
                    const response = await axios_1.default.post(endpoint, payload, {
                        headers: BHARAT_HEADERS,
                        timeout: GATEWAY_TIMEOUT,
                        validateStatus: () => true
                    });

                    const resData = response.data || {};
                    const rawResult = resData.data || resData.result || resData;

                    let uanList = [];
                    if (Array.isArray(rawResult.uan_list)) {
                        uanList = rawResult.uan_list.map(u => (typeof u === 'object' && u.uan ? String(u.uan) : String(u)));
                    } else if (Array.isArray(rawResult.uan)) {
                        uanList = rawResult.uan.map(u => (typeof u === 'object' && u.uan ? String(u.uan) : String(u)));
                    } else if (rawResult.uan && typeof rawResult.uan === 'string') {
                        uanList = [rawResult.uan];
                    } else if (Array.isArray(rawResult)) {
                        uanList = rawResult.map(u => String(u));
                    }

                    return {
                        raw: resData,
                        data: {
                            mobile: mobile,
                            uan_list: uanList,
                            primary_uan: uanList[0] || null,
                            details: rawResult
                        }
                    };
                }
            });

            const hasUan = Boolean(result?.data?.primary_uan || (Array.isArray(result?.data?.uan_list) && result.data.uan_list.length > 0));
            const ttl = hasUan ? ENRICH_CACHE_TTL_MS : ENRICH_NOTFOUND_TTL_MS;
            uanCache.set(mobile, result);
            await setCachedLookup([uanCacheKey], 'GET_UAN', result, ttl, !hasUan);
            return result;
        } finally {
            uanInFlight.delete(mobile);
        }
    })();

    uanInFlight.set(mobile, fetchPromise);
    return await fetchPromise;
};
exports.discoverUanByMobileGateway = discoverUanByMobileGateway;

const lookupUanDirectGateway = async (params) => {
    const uan = String(params.uan || params.uanNumber || '').trim().replace(/\D/g, '');
    if (!uan || uan.length < 10) throw new Error('Valid 12-digit UAN number is required for Direct UAN lookup');

    const uanDirectCacheKey = `UAN_DIRECT:${uan}`;
    if (uanDirectCache.has(uan)) {
        console.log(`[lookupUanDirect] Returning in-memory cached UAN direct details for ${uan}`);
        return uanDirectCache.get(uan);
    }
    const dbUanDirectCached = await getCachedLookup([uanDirectCacheKey]);
    if (dbUanDirectCached) {
        if (!dbUanDirectCached.isError) uanDirectCache.set(uan, dbUanDirectCached.data);
        return dbUanDirectCached.data;
    }
    if (uanDirectInFlight.has(uan)) {
        console.log(`[lookupUanDirect] Request in-flight for UAN ${uan}, awaiting promise...`);
        return await uanDirectInFlight.get(uan);
    }

    const fetchPromise = (async () => {
        try {
            const credentials = getGatewayCredentials();
            const clientRef = (params.leadId || params.lead_id || params.userId || params.user_id) ? (String(params.leadId || params.lead_id || params.userId || params.user_id).startsWith('LEAD-') ? String(params.leadId || params.lead_id || params.userId || params.user_id) : `LEAD-${params.leadId || params.lead_id || params.userId || params.user_id}`) : undefined;
            const payload = {
                api_id: credentials.api_id,
                api_key: credentials.api_key,
                token_id: credentials.token_id,
                uan: uan,
                ...(clientRef ? { client_ref_num: clientRef } : {})
            };

            console.log(`[lookupUanDirect] Calling Bharat API for UAN: ${uan}`);
            const endpoint = `${GATEWAY_BASE_URL()}/srv3/uan-direct`;

            const result = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                req: params.req,
                fallbackStage: params.module_stage || 'TELECALLER',
                api_name: 'UAN Employeement History',
                api_category: 'EMPLOYMENT_CHECK',
                service_provider: 'Bharat API Cloud',
                endpoint_url: endpoint,
                http_method: 'POST',
                user_id: params.userId || params.user_id,
                lead_id: params.leadId || params.lead_id,
                caller_name: params.caller_name,
                caller_role: params.caller_role,
                request_payload: payload,
                fn: async () => {
                    const response = await axios_1.default.post(endpoint, payload, {
                        headers: BHARAT_HEADERS,
                        timeout: GATEWAY_TIMEOUT,
                        validateStatus: () => true
                    });

                    const resData = response.data || {};
                    const rawResult = resData.data || resData.result || resData;

                    const basicDetails = rawResult.basic_details || rawResult.basicDetails || {
                        name: rawResult.name || '',
                        father_name: rawResult.father_name || rawResult.fatherName || '',
                        dob: rawResult.dob || rawResult.date_of_birth || ''
                    };

                    const employmentDetails = rawResult.employment_details || rawResult.employmentDetails || [];
                    const recentEmployerData = rawResult.recent_employer_data || rawResult.recentEmployerData || (employmentDetails.length > 0 ? employmentDetails[0] : null);

                    return {
                        raw: resData,
                        data: {
                            uan: uan,
                            basic_details: basicDetails,
                            employment_details: employmentDetails,
                            recent_employer_data: recentEmployerData
                        }
                    };
                }
            });

            const isUanDirectFail = Boolean(result?.isError || result?.raw?.status === false || result?.raw?.error || (result?.raw?.result_code && Number(result.raw.result_code) !== 101));
            if (result && !isUanDirectFail) {
                uanDirectCache.set(uan, result);
                await setCachedLookup([uanDirectCacheKey], 'UAN_DIRECT', result, ENRICH_CACHE_TTL_MS, false);
            } else if (result) {
                await setCachedLookup([uanDirectCacheKey], 'UAN_DIRECT', result, ENRICH_FAIL_COOLDOWN_MS, true);
            }
            return result;
        } finally {
            uanDirectInFlight.delete(uan);
        }
    })();

    uanDirectInFlight.set(uan, fetchPromise);
    return await fetchPromise;
};
exports.lookupUanDirectGateway = lookupUanDirectGateway;

const fetchReferencePrefillGateway = async (params) => {
    const mobile = String(params.mobile || params.mobile_number || params.mobileNumber || '').replace(/\D/g, '').slice(-10);
    const firstName = String(params.firstName || params.first_name || '').trim();
    const lastName = String(params.lastName || params.last_name || '').trim();

    if (!mobile || !/^[6-9]\d{9}$/.test(mobile) || /^(\d)\1{9}$/.test(mobile)) {
        return {
            isError: true,
            isServiceDown: false,
            statusCode: 400,
            errorMessage: `Invalid Indian 10-digit mobile number (${mobile || 'empty'})`,
            raw: null,
            data: null
        };
    }

    if (refPrefillCache.has(mobile)) {
        console.log(`[fetchReferencePrefill] Returning in-memory cached mobile intelligence for ${mobile}`);
        return refPrefillCache.get(mobile);
    }
    const dbMobileCached = await getCachedLookup([`MOBILE_INTEL:${mobile}`]);
    if (dbMobileCached) {
        if (!dbMobileCached.isError) {
            refPrefillCache.set(mobile, dbMobileCached.data);
            return dbMobileCached.data;
        }
        if (!params?.bypassFailCache) {
            return dbMobileCached.data;
        }
    }
    // Historical fallback: reuse any already-paid successful response in api_logs so the same mobile number is never billed twice
    try {
        const db = require('../../config/db').default;
        const [histRows] = await db.query(
            `SELECT response_payload FROM api_logs
             WHERE api_name IN ('Mobile Number Intelligence', 'Mobile Intelligence')
               AND status = 'SUCCESS'
               AND response_payload LIKE '%"isError":false%'
               AND request_payload LIKE ?
             ORDER BY id DESC LIMIT 1`,
            [`%"${mobile}"%`]
        );
        if (Array.isArray(histRows) && histRows.length > 0 && histRows[0].response_payload) {
            const parsedHist = typeof histRows[0].response_payload === 'string'
                ? JSON.parse(histRows[0].response_payload)
                : histRows[0].response_payload;
            if (parsedHist && !parsedHist.isError && parsedHist.raw) {
                const warmResult = {
                    isError: false,
                    isServiceDown: false,
                    raw: parsedHist.raw,
                    data: parsedHist.data || extractReferencePrefillFields(parsedHist.raw),
                    from_cache: true
                };
                refPrefillCache.set(mobile, warmResult);
                await setCachedLookup([`MOBILE_INTEL:${mobile}`], 'MOBILE_INTEL', warmResult, 3650 * 24 * 60 * 60 * 1000, false);
                console.log(`[fetchReferencePrefill] Reused historical api_logs response & warmed permanent cache for ${mobile}`);
                return warmResult;
            }
        }
    } catch (histErr) {
        console.warn('[fetchReferencePrefill] Historical log cache lookup warning:', histErr?.message);
    }
    if (refPrefillInFlight.has(mobile)) {
        console.log(`[fetchReferencePrefill] Request in-flight for ${mobile}, awaiting promise...`);
        return await refPrefillInFlight.get(mobile);
    }

    const fetchPromise = (async () => {
        try {
            const resolvedUserId = params.userId || params.user_id || params.req?.user?.userId || params.req?.user?.id || null;
            const resolvedLeadId = params.leadId || params.lead_id || resolvedUserId || null;
            const clientRef = (resolvedLeadId || resolvedUserId)
                ? (String(resolvedLeadId || resolvedUserId).startsWith('LEAD-') ? String(resolvedLeadId || resolvedUserId) : `LEAD-${resolvedLeadId || resolvedUserId}`)
                : undefined;
            const payload = {
                api_id: process.env.MOBILE_INTELLIGENCE_API_ID || process.env.MOBILE_INTEL_API_ID || 'APIDDBCA70',
                api_key: process.env.MOBILE_INTELLIGENCE_API_KEY || process.env.MOBILE_INTEL_API_KEY || '6d35e61b-e81b-4853-a92d-11a2e6dc21b4',
                token_id: process.env.MOBILE_INTELLIGENCE_TOKEN_ID || process.env.MOBILE_INTEL_TOKEN_ID || 'D9GfSaT7IUTQ41t8vVXfFnGXLIHlrVOf',
                mobile_number: mobile,
                ...(clientRef ? { client_ref_num: clientRef } : {})
            };

            const baseUrl = (process.env.GATEWAY_BASE_URL || 'https://brown-goldfish-546701.hostingersite.com').replace(/\/+$/, '');
            const endpoint = `${baseUrl}/api/v1/verify/mobile-intelligence`;
            console.log(`[fetchReferencePrefill] Calling Mobile Intelligence API for mobile: ${mobile} via ${endpoint}`);

            const result = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                req: params.req,
                fallbackStage: params.module_stage || (params.req?.telecaller ? 'TELECALLER' : 'ONBOARDING'),
                api_name: params.api_name || 'Mobile Number Intelligence',
                api_category: 'COMMUNICATION',
                service_provider: 'Bharat API Cloud',
                endpoint_url: endpoint,
                http_method: 'POST',
                user_id: resolvedUserId,
                lead_id: resolvedLeadId,
                caller_name: params.caller_name,
                caller_role: params.caller_role,
                request_payload: payload,
                fn: async () => {
                    const response = await axios_1.default.post(endpoint, payload, {
                        headers: {
                            'Content-Type': 'application/json',
                            'Accept': '*/*'
                        },
                        timeout: GATEWAY_TIMEOUT,
                        validateStatus: () => true
                    });

                    const resData = response.data || {};
                    const isError = response.status >= 400 || 
                                    resData.status === 'error' || 
                                    Boolean(resData.error) ||
                                    (typeof resData.message === 'string' && /unauthorized|api key|internal error|gateway|server error/i.test(resData.message));

                    if (isError) {
                        const isAuthOrDown = response.status >= 500 || 
                                             response.status === 401 || 
                                             response.status === 403 || 
                                             (typeof resData.message === 'string' && /unauthorized|api key|gateway|down/i.test(resData.message));
                        console.warn(`[fetchReferencePrefill] Gateway error (HTTP ${response.status}):`, resData?.message || resData?.error);
                        return {
                            isError: true,
                            isServiceDown: isAuthOrDown,
                            statusCode: response.status || 500,
                            errorMessage: isAuthOrDown 
                                ? 'Mobile Intelligence verification service is temporarily down / busy.' 
                                : (resData.message || 'Verification service error'),
                            raw: null,
                            data: null
                        };
                    }

                    const extracted = extractReferencePrefillFields(resData);

                    return {
                        isError: false,
                        isServiceDown: false,
                        raw: resData,
                        data: extracted
                    };
                }
            });

            if (result && !result.isError && result.data) {
                refPrefillCache.set(mobile, result);
                await setCachedLookup([`MOBILE_INTEL:${mobile}`], 'MOBILE_INTEL', result, 3650 * 24 * 60 * 60 * 1000, false);
            } else if (result && result.isError) {
                const failTtl = Number(result.statusCode) === 400 ? 365 * 24 * 60 * 60 * 1000 : ENRICH_FAIL_COOLDOWN_MS;
                await setCachedLookup([`MOBILE_INTEL:${mobile}`], 'MOBILE_INTEL', result, failTtl, true);
            }
            return result;
        } finally {
            refPrefillInFlight.delete(mobile);
        }
    })();

    refPrefillInFlight.set(mobile, fetchPromise);
    return await fetchPromise;
};
exports.fetchReferencePrefillGateway = fetchReferencePrefillGateway;

const verifyDomainAgeGateway = async (params) => {
    let domain = String(params.domain || params.email || '').trim().toLowerCase();
    if (domain.includes('@')) domain = domain.split('@')[1];
    domain = domain.replace(/^https?:\/\//, '').split('/')[0].replace(/:\d+$/, '').trim();
    if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,24}$/.test(domain)) {
        throw new Error('Valid domain name is required');
    }

    if (enrichDomainAgeCache.has(domain)) {
        console.log(`[verifyDomainAge] Returning in-memory cached domain age for ${domain}`);
        return enrichDomainAgeCache.get(domain);
    }
    const dbDomCached = await getCachedLookup([`DOMAIN:${domain}`]);
    if (dbDomCached) {
        if (dbDomCached.isError) {
            throw new Error(dbDomCached.data?.message || 'No WHOIS record found');
        }
        const wrapped = dbDomCached.data?.data ? dbDomCached.data : { raw: dbDomCached.data, data: dbDomCached.data };
        enrichDomainAgeCache.set(domain, wrapped);
        return wrapped;
    }
    if (enrichDomainAgeInFlight.has(domain)) {
        console.log(`[verifyDomainAge] Request in-flight for ${domain}, awaiting promise...`);
        return await enrichDomainAgeInFlight.get(domain);
    }

    const fetchPromise = (async () => {
        try {
            const credentials = getGatewayCredentials();
            const clientRef = (params.leadId || params.lead_id || params.userId || params.user_id) ? (String(params.leadId || params.lead_id || params.userId || params.user_id).startsWith('LEAD-') ? String(params.leadId || params.lead_id || params.userId || params.user_id) : `LEAD-${params.leadId || params.lead_id || params.userId || params.user_id}`) : undefined;
            const payload = {
                api_id: credentials.api_id,
                api_key: credentials.api_key,
                token_id: credentials.token_id,
                domain: domain,
                ...(clientRef ? { client_ref_num: clientRef } : {})
            };

            console.log(`[verifyDomainAge] Calling Bharat API for domain: ${domain}`);
            const endpoint = `${GATEWAY_BASE_URL()}/dosvak/domain-age`;

            const result = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                req: params.req,
                fallbackStage: params.module_stage || 'TELECALLER',
                api_name: 'Domain Age Checker',
                api_category: 'FRAUD_CHECK',
                service_provider: 'Bharat API Cloud',
                endpoint_url: endpoint,
                http_method: 'POST',
                user_id: params.userId || params.user_id,
                lead_id: params.leadId || params.lead_id,
                caller_name: params.caller_name,
                caller_role: params.caller_role,
                request_payload: payload,
                fn: async () => {
                    const response = await axios_1.default.post(endpoint, payload, {
                        headers: BHARAT_HEADERS,
                        timeout: GATEWAY_TIMEOUT,
                        validateStatus: () => true
                    });

                    const resData = response.data || {};
                    const rawResult = resData.data || resData.result || resData;

                    const domainAgeYears = rawResult.domain_age_years !== undefined ? Number(rawResult.domain_age_years) : (rawResult.age_years !== undefined ? Number(rawResult.age_years) : null);
                    const creationDate = rawResult.creation_date || rawResult.created_at || rawResult.registered_date || null;
                    const registrar = rawResult.registrar || rawResult.registrar_name || null;
                    const isValidDomain = rawResult.is_valid_domain !== undefined ? Boolean(rawResult.is_valid_domain) : (resData.status === 'success' || Boolean(domainAgeYears !== null));

                    return {
                        raw: resData,
                        data: {
                            domain: domain,
                            domain_age_years: domainAgeYears,
                            creation_date: creationDate,
                            registrar: registrar,
                            is_valid_domain: isValidDomain
                        }
                    };
                }
            });

            const isDomFail = Boolean(!result || result.isError || result.raw?.error || result.raw?.status === false || result.raw?.status === 'error');
            if (!isDomFail) {
                enrichDomainAgeCache.set(domain, result);
                await setCachedLookup([`DOMAIN:${domain}`], 'DOMAIN_AGE', result.data || result, ENRICH_CACHE_TTL_MS, false);
            } else {
                await setCachedLookup([`DOMAIN:${domain}`], 'DOMAIN_AGE', result?.data || { domain, message: 'No WHOIS record found' }, ENRICH_FAIL_COOLDOWN_MS, true);
            }
            return result;
        } finally {
            enrichDomainAgeInFlight.delete(domain);
        }
    })();

    enrichDomainAgeInFlight.set(domain, fetchPromise);
    return await fetchPromise;
};
exports.verifyDomainAgeGateway = verifyDomainAgeGateway;

const checkIpGeolocationGateway = async (params) => {
    const ip = String(params.ip || params.ipAddress || '').trim().replace(/^::ffff:/, '');
    if (!isPublicIpAddress(ip)) {
        throw new Error('Valid public IP address is required for geolocation and fraud check');
    }

    if (enrichIpGeoCache.has(ip)) {
        console.log(`[checkIpFraud] Returning in-memory cached IP geolocation for ${ip}`);
        return enrichIpGeoCache.get(ip);
    }
    const dbIpCached = await getCachedLookup([`IP:${ip}`]);
    if (dbIpCached) {
        if (dbIpCached.isError) {
            return { isError: true, statusCode: 400, errorMessage: dbIpCached.data?.message || 'IP lookup unavailable', raw: dbIpCached.data, data: dbIpCached.data };
        }
        const wrapped = dbIpCached.data?.raw ? dbIpCached.data : { raw: dbIpCached.data, data: dbIpCached.data };
        enrichIpGeoCache.set(ip, wrapped);
        return wrapped;
    }
    if (enrichIpGeoInFlight.has(ip)) {
        console.log(`[checkIpFraud] Request in-flight for ${ip}, awaiting promise...`);
        return await enrichIpGeoInFlight.get(ip);
    }

    const fetchPromise = (async () => {
        try {
            const credentials = getGatewayCredentials();
            const clientRef = (params.leadId || params.lead_id || params.userId || params.user_id) ? (String(params.leadId || params.lead_id || params.userId || params.user_id).startsWith('LEAD-') ? String(params.leadId || params.lead_id || params.userId || params.user_id) : `LEAD-${params.leadId || params.lead_id || params.userId || params.user_id}`) : undefined;
            const payload = {
                api_id: credentials.api_id,
                api_key: credentials.api_key,
                token_id: credentials.token_id,
                ip: ip,
                ...(clientRef ? { client_ref_num: clientRef } : {})
            };

            console.log(`[checkIpFraud] Calling Bharat API for IP: ${ip}`);
            const endpoint = `${GATEWAY_BASE_URL()}/check`;

            const result = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                req: params.req,
                fallbackStage: params.module_stage || 'TELECALLER',
                api_name: 'IP Lookup Advance',
                api_category: 'FRAUD_CHECK',
                service_provider: 'Bharat API Cloud',
                endpoint_url: endpoint,
                http_method: 'POST',
                user_id: params.userId || params.user_id,
                lead_id: params.leadId || params.lead_id,
                caller_name: params.caller_name,
                caller_role: params.caller_role,
                request_payload: payload,
                fn: async () => {
                    const response = await axios_1.default.post(endpoint, payload, {
                        headers: BHARAT_HEADERS,
                        timeout: GATEWAY_TIMEOUT,
                        validateStatus: () => true
                    });

                    const resData = response.data || {};
                    const rawResult = resData.data || resData.result || resData;

                    return {
                        raw: resData,
                        data: {
                            ip: ip,
                            city: rawResult.city || '',
                            region: rawResult.region || rawResult.state || '',
                            country: rawResult.country || rawResult.country_name || '',
                            isp: rawResult.isp || rawResult.org || '',
                            vpn_detected: Boolean(rawResult.vpn_detected || rawResult.is_vpn || rawResult.vpn),
                            proxy_detected: Boolean(rawResult.proxy_detected || rawResult.is_proxy || rawResult.proxy),
                            fraud_risk_score: rawResult.fraud_risk_score !== undefined ? Number(rawResult.fraud_risk_score) : (rawResult.risk_score !== undefined ? Number(rawResult.risk_score) : 0)
                        }
                    };
                }
            });

            const isIpFail = Boolean(!result || result.isError || result.raw?.error || result.raw?.status === false || result.raw?.status === 'error');
            if (!isIpFail) {
                enrichIpGeoCache.set(ip, result);
                await setCachedLookup([`IP:${ip}`], 'IP_LOOKUP', result.raw || result.data || result, 90 * 24 * 60 * 60 * 1000, false);
            } else {
                await setCachedLookup([`IP:${ip}`], 'IP_LOOKUP', { message: result?.errorMessage || 'IP lookup failed' }, ENRICH_FAIL_COOLDOWN_MS, true);
            }
            return result;
        } finally {
            enrichIpGeoInFlight.delete(ip);
        }
    })();

    enrichIpGeoInFlight.set(ip, fetchPromise);
    return await fetchPromise;
};
exports.checkIpGeolocationGateway = checkIpGeolocationGateway;

const reverseGeocodeGateway = async (params) => {
    const lat = Number(params.lat || params.latitude);
    const lon = Number(params.lon || params.lng || params.longitude);

    if (isNaN(lat) || isNaN(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || (Math.abs(lat) < 0.001 && Math.abs(lon) < 0.001)) {
        throw new Error('Valid non-zero latitude and longitude coordinates are required');
    }

    const geoKey = `${lat.toFixed(4)}_${lon.toFixed(4)}`;
    if (enrichRevGeoCache.has(geoKey)) {
        console.log(`[reverseGeocode] Returning in-memory cached geo for ${geoKey}`);
        return enrichRevGeoCache.get(geoKey);
    }
    const dbGeoCached = await getCachedLookup([`GEO:${geoKey}`]);
    if (dbGeoCached) {
        if (dbGeoCached.isError) {
            return { isError: true, statusCode: 400, errorMessage: dbGeoCached.data?.message || 'Reverse geocode unavailable', raw: dbGeoCached.data, data: dbGeoCached.data };
        }
        const wrapped = dbGeoCached.data?.raw ? dbGeoCached.data : { raw: dbGeoCached.data, data: dbGeoCached.data };
        enrichRevGeoCache.set(geoKey, wrapped);
        return wrapped;
    }
    if (enrichRevGeoInFlight.has(geoKey)) {
        console.log(`[reverseGeocode] Request in-flight for ${geoKey}, awaiting promise...`);
        return await enrichRevGeoInFlight.get(geoKey);
    }

    const fetchPromise = (async () => {
        try {
            const credentials = getGatewayCredentials();
            const clientRef = (params.leadId || params.lead_id || params.userId || params.user_id) ? (String(params.leadId || params.lead_id || params.userId || params.user_id).startsWith('LEAD-') ? String(params.leadId || params.lead_id || params.userId || params.user_id) : `LEAD-${params.leadId || params.lead_id || params.userId || params.user_id}`) : undefined;
            const payload = {
                api_id: credentials.api_id,
                api_key: credentials.api_key,
                token_id: credentials.token_id,
                lat: lat,
                lon: lon,
                ...(clientRef ? { client_ref_num: clientRef } : {})
            };

            console.log(`[reverseGeocode] Calling Bharat API for lat=${lat}, lon=${lon}`);
            const endpoint = `${GATEWAY_BASE_URL()}/reverse`;

            const result = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                req: params.req,
                fallbackStage: params.module_stage || 'TELECALLER',
                api_name: 'Reverse Geocoding',
                api_category: 'FRAUD_CHECK',
                service_provider: 'Bharat API Cloud',
                endpoint_url: endpoint,
                http_method: 'POST',
                user_id: params.userId || params.user_id,
                lead_id: params.leadId || params.lead_id,
                caller_name: params.caller_name,
                caller_role: params.caller_role,
                request_payload: payload,
                fn: async () => {
                    const response = await axios_1.default.post(endpoint, payload, {
                        headers: BHARAT_HEADERS,
                        timeout: GATEWAY_TIMEOUT,
                        validateStatus: () => true
                    });

                    const resData = response.data || {};
                    const rawResult = resData.data || resData.result || resData;

                    return {
                        raw: resData,
                        data: {
                            lat: lat,
                            lon: lon,
                            address: rawResult.address || rawResult.full_address || rawResult.display_name || '',
                            locality: rawResult.locality || rawResult.suburb || rawResult.neighbourhood || '',
                            city: rawResult.city || rawResult.town || rawResult.district || '',
                            state: rawResult.state || '',
                            postal_code: rawResult.postal_code || rawResult.postcode || rawResult.pincode || ''
                        }
                    };
                }
            });

            const isGeoFail = Boolean(!result || result.isError || result.raw?.error || result.raw?.status === false || result.raw?.status === 'error');
            if (!isGeoFail) {
                enrichRevGeoCache.set(geoKey, result);
                await setCachedLookup([`GEO:${geoKey}`], 'REVERSE_GEO', result.raw || result.data || result, ENRICH_CACHE_TTL_MS, false);
            } else {
                await setCachedLookup([`GEO:${geoKey}`], 'REVERSE_GEO', { message: result?.errorMessage || 'Reverse geocode failed' }, ENRICH_FAIL_COOLDOWN_MS, true);
            }
            return result;
        } finally {
            enrichRevGeoInFlight.delete(geoKey);
        }
    })();

    enrichRevGeoInFlight.set(geoKey, fetchPromise);
    return await fetchPromise;
};
exports.reverseGeocodeGateway = reverseGeocodeGateway;

// ==========================================
// Controller Route Handlers
// ==========================================

/**
 * 1. Verify PAN (Bharat Cloud Gateway V2)
 */
const verifyPan = async (req, res) => {
    try {
        const { panNumber, pan, userId, name, fullName } = req.body;
        const customerId = userId || req.user?.userId || req.user?.customerId;
        const rawPan = String(panNumber || pan || '').trim().toUpperCase();
        const applicantName = String(name || fullName || '').trim();

        if (!rawPan || !customerId) {
            res.status(400).json({ status: 'error', message: 'panNumber and userId are required' });
            return;
        }

        if (!validatePanFormat(rawPan)) {
            res.status(400).json({
                status: 'error',
                message: `Invalid PAN format "${rawPan}". Must be 10 characters (e.g. ABCDE1234F)`
            });
            return;
        }

        console.log('[verifyPan Controller] Requesting PAN verification for:', rawPan, 'CustomerID:', customerId);

        let gatewayResult = null;
        try {
            gatewayResult = await validatePanGateway({ pan: rawPan, name: applicantName, req, userId: customerId, leadId: customerId });
        } catch (apiErr) {
            console.error('[verifyPan Controller] PAN API call error:', apiErr.message);
            res.status(500).json({
                status: 'error',
                message: sanitizeProviderError(apiErr.message, 'Server Error: Verification service is temporarily busy. Please try again.')
            });
            return;
        }

        if (!gatewayResult) {
            res.status(500).json({ status: 'error', message: 'Server Error: Verification service is temporarily busy. Please try again.' });
            return;
        }

        const apiResponse = gatewayResult.raw || gatewayResult;

        const isStatusError = (apiResponse.status === 'error' || 
                               apiResponse.status === 'failed' || 
                               apiResponse.status === false || 
                               apiResponse.status === 0 || 
                               (typeof apiResponse.status === 'object' && apiResponse.status?.code >= 400) || 
                               apiResponse.http_response_code >= 400 || 
                               (apiResponse.result_code !== undefined && apiResponse.result_code !== null && apiResponse.result_code !== 101 && apiResponse.result_code !== 102 && apiResponse.result_code >= 103) || 
                               apiResponse.status_message === 'Authentication failed' || 
                               apiResponse.error || 
                               apiResponse.status?.type === 'error' || 
                               apiResponse.response_code === 101);

        if (isStatusError) {
            const apiMsg = apiResponse.message || apiResponse.status_message || apiResponse.status?.message || apiResponse.msg || apiResponse.error || '';
            console.error('[verifyPan Controller - Provider Error]:', apiMsg, apiResponse);
            
            let clientMessage = sanitizeProviderError(apiMsg, 'Server Error: Verification service is temporarily busy. Please try again.');
            const lower = String(apiMsg).toLowerCase();
            if (lower.includes('invalid pan') || lower.includes('not found') || lower.includes('does not exist')) {
                clientMessage = 'Invalid PAN card number. Please check and enter a valid 10-digit PAN.';
            }

            res.status(400).json({ status: 'error', message: clientMessage, rawApiResponse: apiResponse });
            return;
        }

        const dataObj = gatewayResult.data || {};
        const panName = dataObj.fullName || dataObj.full_name || dataObj.fullname || dataObj.name || (applicantName ? applicantName.toUpperCase() : '');
        let panDob = dataObj.dob || '';
        const panGender = dataObj.gender ? (String(dataObj.gender).toLowerCase().startsWith('f') ? 'FEMALE' : 'MALE') : '';
        const dbDob = panDob ? formatDobToYmd(panDob) : '';

        const nameParts = (panName || '').trim().split(/\s+/);
        const fName = nameParts[0] || '';
        const lName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : null;

        // Father's Name directly from PAN API JSON response ONLY (Strictly No Fallback)
        const resolvedFatherName = (dataObj.father_name && typeof dataObj.father_name === 'string' && !['n/a', 'na', 'null', 'undefined', '—', '-', ''].includes(dataObj.father_name.trim().toLowerCase()))
            ? dataObj.father_name.trim()
            : null;

        await CustomerModel_1.CustomerModel.updateCustomer(customerId, {
            ...(fName ? { firstName: fName } : {}),
            ...(lName ? { lastName: lName } : {}),
            panNumber: rawPan,
            ...(dbDob ? { dateOfBirth: dbDob } : {}),
            ...(panGender ? { gender: panGender } : {}),
            ...(resolvedFatherName ? { fatherName: resolvedFatherName } : {}),
            panData: apiResponse
        });

        // Persist to pan_card_details and sync leads table
        try {
            const db = require('../../config/db').default || require('../../config/db');
            await db.query(`
                CREATE TABLE IF NOT EXISTS pan_card_details (
                    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                    user_id BIGINT UNSIGNED NOT NULL UNIQUE,
                    pan_number VARCHAR(20) NOT NULL,
                    pan_name VARCHAR(150),
                    father_name VARCHAR(150),
                    dob VARCHAR(30),
                    pan_status VARCHAR(100),
                    pan_type VARCHAR(50),
                    is_salaried VARCHAR(10),
                    aadhaar_linked TINYINT(1) DEFAULT 0,
                    pan_allotment_date VARCHAR(50),
                    address JSON,
                    is_verified TINYINT(1) DEFAULT 1,
                    api_response LONGTEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    KEY idx_pan (pan_number)
                ) ENGINE=InnoDB;
            `);
            await db.query(`
                INSERT INTO pan_card_details 
                (user_id, pan_number, pan_name, father_name, dob, pan_status, pan_type, is_salaried, aadhaar_linked, pan_allotment_date, address, is_verified, api_response)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
                ON DUPLICATE KEY UPDATE
                    pan_number = VALUES(pan_number),
                    pan_name = VALUES(pan_name),
                    father_name = VALUES(father_name),
                    dob = VALUES(dob),
                    pan_status = VALUES(pan_status),
                    pan_type = VALUES(pan_type),
                    is_salaried = VALUES(is_salaried),
                    aadhaar_linked = VALUES(aadhaar_linked),
                    pan_allotment_date = VALUES(pan_allotment_date),
                    address = VALUES(address),
                    is_verified = 1,
                    api_response = VALUES(api_response),
                    updated_at = CURRENT_TIMESTAMP
            `, [
                customerId,
                rawPan,
                panName || null,
                resolvedFatherName || null,
                panDob || null,
                dataObj.pan_status || null,
                dataObj.pan_type || null,
                dataObj.is_salaried || null,
                dataObj.aadhaar_linked === true ? 1 : 0,
                dataObj.pan_allotment_date || null,
                dataObj.address ? JSON.stringify(dataObj.address) : null,
                JSON.stringify(apiResponse)
            ]);

            await db.query(`UPDATE leads SET pan_number = ? WHERE user_id = ?`, [rawPan, customerId]);
        } catch (dbErr) {
            console.error('[verifyPan DB Persistence Warning]:', dbErr.message);
        }

        await AuditLogModel_1.AuditLogModel.log({
            entityType: 'CUSTOMER',
            entityId: customerId,
            action: 'PAN_VERIFIED',
            newValues: { panNumber: rawPan, panName, panDob: dbDob, panGender, fatherName: resolvedFatherName, panData: apiResponse }
        });

        // Execute BRE check internally (Age 23-55, Duplicate PAN)
        try {
            await (0, breEngine_1.executeBreCheck)(customerId, {
                panNumber: rawPan,
                dob: dbDob
            });
        } catch (_) {}

        res.status(200).json({
            status: 'success',
            message: 'PAN verified successfully',
            data: {
                pan: rawPan,
                panNumber: rawPan,
                fullname: panName,
                fullName: panName,
                name: panName,
                gender: panGender ? panGender.toLowerCase() : null,
                dob: panDob || null,
                pan_status: dataObj.pan_status || null,
                panStatus: dataObj.pan_status || null,
                pan_allotment_date: dataObj.pan_allotment_date || null,
                panAllotmentDate: dataObj.pan_allotment_date || null,
                aadhaar_linked: dataObj.aadhaar_linked !== undefined ? dataObj.aadhaar_linked : null,
                aadhaarLinked: dataObj.aadhaar_linked !== undefined ? dataObj.aadhaar_linked : null,
                pan_type: dataObj.pan_type || null,
                category: dataObj.pan_type || null,
                father_name: resolvedFatherName || null,
                fatherName: resolvedFatherName || null,
                is_salaried: dataObj.is_salaried || null,
                isSalaried: dataObj.is_salaried || null,
                address: dataObj.address || null,
                pan_api_response: apiResponse,
                rawApiResponse: apiResponse
            },
            isEligible: true,
            isRejected: false,
            nextRoute: '/personal-details'
        });
    } catch (error) {
        console.error('verifyPan error:', error);
        res.status(500).json({ status: 'error', message: sanitizeProviderError(error?.message, 'Server Error: Verification service is temporarily busy. Please try again.') });
    }
};
exports.verifyPan = verifyPan;

/**
 * 2. Verify Aadhaar Details
 */
const verifyAadhaar = async (req, res) => {
    try {
        const { aadhaarNumber, userId, apiResponse, name, fullName, dob, gender, address, careOf } = req.body;
        const customerId = userId || req.user?.userId || req.user?.customerId;

        if (!customerId) {
            res.status(400).json({ status: 'error', message: 'userId is required' });
            return;
        }
        const cleanAadhaar = aadhaarNumber ? String(aadhaarNumber).replace(/\D/g, '') : '';
        const last4 = cleanAadhaar ? cleanAadhaar.slice(-4) : null;

        await CustomerModel_1.CustomerModel.updateCustomer(customerId, {
            ...(cleanAadhaar ? { aadhaarNumber: cleanAadhaar } : {}),
            ...(last4 ? { aadhaarLast4: last4 } : {}),
            ...(name || fullName ? { aadhaarName: name || fullName } : {}),
            ...(careOf ? { careOf } : {}),
            ...(address ? { currentAddress: address } : {}),
            ...(dob ? { dateOfBirth: dob } : {}),
            ...(gender ? { gender } : {}),
            ...(apiResponse ? { aadhaarData: apiResponse } : {})
        });

        if (apiResponse) {
            try {
                const fs = require('fs');
                const path = require('path');
                const docDir = path.join(__dirname, '..', '..', '..', 'customer_documents');
                if (!fs.existsSync(docDir)) fs.mkdirSync(docDir, { recursive: true });
                fs.writeFileSync(path.join(docDir, `AADHAAR_${customerId}.json`), JSON.stringify(apiResponse, null, 2));
            } catch (fsErr) {
                console.warn('[Aadhaar Document Save Error]:', fsErr.message);
            }
        }

        // Execute BRE check internally (Duplicate Aadhaar, Age)
        try {
            await (0, breEngine_1.executeBreCheck)(customerId, {
                aadhaarNumber: cleanAadhaar,
                dob
            });
        } catch (_) {}

        res.status(200).json({
            status: 'success',
            message: 'Aadhaar verified and saved successfully',
            isEligible: true,
            isRejected: false
        });
    } catch (error) {
        console.error('verifyAadhaar error:', error);
        res.status(500).json({ status: 'error', message: sanitizeProviderError(error?.message, 'Server Error: Unable to save Aadhaar details. Please try again.') });
    }
};
exports.verifyAadhaar = verifyAadhaar;

/**
 * 3. Penny-less Bank Account Verification
 */
const verifyBankAccount = async (req, res) => {
    try {
        const { accountNumber, account_number, ifsc, ifscCode, panName, name, userId } = req.body;
        const customerId = userId || req.user?.userId || req.user?.customerId;
        const cleanAccount = String(accountNumber || account_number || '').trim();
        const cleanIfsc = String(ifsc || ifscCode || '').trim().toUpperCase();

        if (!cleanAccount || !cleanIfsc) {
            res.status(400).json({ status: 'error', message: 'Bank account number and IFSC code are required' });
            return;
        }

        let targetPanName = panName || name || '';
        if (!targetPanName && customerId) {
            const cust = await CustomerModel_1.CustomerModel.getById(customerId);
            targetPanName = cust?.name || `${cust?.first_name || ''} ${cust?.last_name || ''}`.trim() || cust?.aadhaar_name || '';
        }

        const result = await verifyBankAccountGateway({
            accountNumber: cleanAccount,
            ifsc: cleanIfsc,
            panName: targetPanName,
            req,
            userId: customerId,
            leadId: customerId
        });

        if (customerId) {
            const bankData = result.data;
            await CustomerModel_1.CustomerModel.updateCustomer(customerId, {
                bank_account_number: cleanAccount,
                ifsc_code: cleanIfsc,
                bank_name: bankData.bank_name || undefined,
                bank_branch: bankData.branch || undefined,
                bank_account_holder: bankData.account_holder_name || undefined,
                bank_verified: bankData.account_exists ? 1 : 0
            });
        }

        res.status(200).json({
            status: 'success',
            message: 'Bank account verified successfully',
            data: result.data
        });
    } catch (error) {
        console.error('verifyBankAccount error:', error);
        res.status(500).json({ status: 'error', message: sanitizeProviderError(error?.message, 'Server Error: Unable to verify bank details at this moment. Please check details or try again.') });
    }
};
exports.verifyBankAccount = verifyBankAccount;

/**
 * 4. IFSC & Bank Branch Lookup
 */
const lookupIfsc = async (req, res) => {
    try {
        const ifsc = String(req.body.ifsc || req.params.ifsc || req.query.ifsc || '').trim().toUpperCase();
        if (!ifsc) {
            res.status(400).json({ status: 'error', message: 'Valid IFSC code is required' });
            return;
        }

        const result = await lookupIfscGateway({ ifsc, req });
        res.status(200).json({
            status: 'success',
            message: 'IFSC details retrieved successfully',
            data: result.data
        });
    } catch (error) {
        console.error('lookupIfsc error:', error);
        res.status(500).json({ status: 'error', message: sanitizeProviderError(error?.message, 'Server Error: Unable to lookup IFSC details at this moment.') });
    }
};
exports.lookupIfsc = lookupIfsc;

/**
 * 5. UAN Mobile Discovery
 */
const discoverUanByMobile = async (req, res) => {
    try {
        const mobile = String(req.body.mobile || req.body.mobileNumber || req.body.phone || '').replace(/\D/g, '').slice(-10);
        if (!mobile || mobile.length !== 10) {
            res.status(400).json({ status: 'error', message: 'Valid 10-digit mobile number is required' });
            return;
        }

        const result = await discoverUanByMobileGateway({ mobile, req });
        res.status(200).json({
            status: 'success',
            message: 'UAN discovery complete',
            data: result.data
        });
    } catch (error) {
        console.error('discoverUanByMobile error:', error);
        res.status(500).json({ status: 'error', message: sanitizeProviderError(error?.message, 'Server Error: Unable to discover UAN at this moment.') });
    }
};
exports.discoverUanByMobile = discoverUanByMobile;

/**
 * 6. UAN Direct Lookup
 */
const lookupUanDirect = async (req, res) => {
    try {
        const uan = String(req.body.uan || req.body.uanNumber || '').trim().replace(/\D/g, '');
        if (!uan || uan.length < 10) {
            res.status(400).json({ status: 'error', message: 'Valid 12-digit UAN number is required' });
            return;
        }

        const result = await lookupUanDirectGateway({ uan, req });
        res.status(200).json({
            status: 'success',
            message: 'UAN details retrieved successfully',
            data: result.data
        });
    } catch (error) {
        console.error('lookupUanDirect error:', error);
        res.status(500).json({ status: 'error', message: sanitizeProviderError(error?.message, 'Server Error: Unable to fetch UAN details at this moment.') });
    }
};
exports.lookupUanDirect = lookupUanDirect;

/**
 * Auto-fetch UAN and save to customer DB helper
 */
const fetchAndSaveUserUan = async (userId, mobileNumber) => {
    try {
        if (userId) {
            try {
                const db = require('../../config/db').default;
                const [existing] = await db.query(
                    'SELECT uan, uan_data, employer_name FROM users WHERE id = ? LIMIT 1',
                    [userId]
                );
                if (existing && existing.length > 0) {
                    const row = existing[0];
                    const hasValidUan = row.uan && row.uan !== 'Not Available' && String(row.uan).trim() !== '';
                    const hasPriorUanAttempt = Boolean(row.uan_data && String(row.uan_data).trim() !== '' && String(row.uan_data) !== 'null');
                    if (hasValidUan || hasPriorUanAttempt) {
                        console.log(`[fetchAndSaveUserUan] User #${userId} already queried UAN (uan=${row.uan || 'NONE'}). Skipping external call.`);
                        let parsedUanData = null;
                        try { parsedUanData = typeof row.uan_data === 'string' ? JSON.parse(row.uan_data) : row.uan_data; } catch (_) {}
                        return {
                            uan: hasValidUan ? row.uan : '',
                            employerName: row.employer_name || '',
                            apiResponse: parsedUanData,
                            cached: true
                        };
                    }
                }
            } catch (_) {}
        }

        let apiResponse = null;
        if (mobileNumber) {
            console.log('[fetchAndSaveUserUan] Fetching live UAN from Bharat API for mobile:', mobileNumber);
            apiResponse = await discoverUanByMobileGateway({ mobile: mobileNumber, userId });
        }

        let uan = '';
        let employerName = '';
        const rawData = apiResponse?.data || apiResponse?.result || apiResponse || {};
        const uanVal = rawData.uan || apiResponse?.uan || rawData.uan_list || rawData.uan_data || rawData.result?.uan;
        if (Array.isArray(uanVal) && uanVal.length > 0) {
            uan = String(uanVal[0]?.uan || uanVal[0]);
        } else if (uanVal && typeof uanVal === 'string') {
            uan = uanVal;
        } else if (uanVal && typeof uanVal === 'object' && uanVal.uan) {
            uan = String(uanVal.uan);
        }

        const summary = rawData.summary || apiResponse?.summary || {};
        if (summary.recent_employer_data?.establishment_name) {
            employerName = summary.recent_employer_data.establishment_name;
        } else if (rawData.establishment_name) {
            employerName = rawData.establishment_name;
        } else if (rawData.employer_name) {
            employerName = rawData.employer_name;
        }

        if (userId) {
            await CustomerModel_1.CustomerModel.updateCustomer(userId, {
                ...(uan ? { uan } : {}),
                ...(employerName ? { employerName } : {}),
                ...(apiResponse ? { uanData: apiResponse } : {})
            });

            if (apiResponse) {
                try {
                    const fs = require('fs');
                    const path = require('path');
                    const docDir = path.join(__dirname, '..', '..', '..', 'customer_documents');
                    if (!fs.existsSync(docDir)) fs.mkdirSync(docDir, { recursive: true });
                    fs.writeFileSync(path.join(docDir, `UAN_${userId}.json`), JSON.stringify(apiResponse, null, 2));
                } catch (fsErr) {
                    console.warn('[UAN Document Save Error]:', fsErr.message);
                }
            }
        }

        return { uan, employerName, apiResponse };
    } catch (error) {
        console.error(`[UAN Auto-Fetch] Error for Customer #${userId}:`, error.message);
        return { uan: '', employerName: '', apiResponse: null };
    }
};
exports.fetchAndSaveUserUan = fetchAndSaveUserUan;

const verifyUan = async (req, res) => {
    try {
        const { mobileNumber, mobile, userId } = req.body;
        const customerId = userId || req.user?.userId;
        const mob = mobileNumber || mobile;
        if (!mob || !customerId) {
            res.status(400).json({ status: 'error', message: 'mobileNumber and userId are required' });
            return;
        }
        const result = await (0, exports.fetchAndSaveUserUan)(customerId, mob);
        res.status(200).json({
            status: 'success',
            uan: result.uan,
            employerName: result.employerName,
            data: result.apiResponse
        });
    } catch (error) {
        console.error('verifyUan error:', error);
        res.status(500).json({ status: 'error', message: 'Server Error: Verification service is temporarily busy. Please try again.' });
    }
};
exports.verifyUan = verifyUan;

/**
 * 7. Mobile to Credit Profile / Reference Prefill
 */
const fetchReferencePrefill = async (req, res) => {
    try {
        const { mobileNumber, mobile, mobile_number, firstName, first_name, lastName, last_name, userId } = req.body;
        const customerId = userId || req.user?.userId;
        const cleanMobile = String(mobileNumber || mobile || mobile_number || '').replace(/\D/g, '').slice(-10);

        if (!cleanMobile || !/^[6-9]\d{9}$/.test(cleanMobile) || /^(\d)\1{9}$/.test(cleanMobile)) {
            res.status(400).json({ status: 'error', message: 'Valid 10-digit Indian mobile number is required' });
            return;
        }

        // Reuse stored customer.mobile_prefill_data so refreshing onboarding never re-hits Mobile Intelligence
        if (customerId) {
            try {
                const existingCust = await CustomerModel_1.CustomerModel.getById(customerId);
                if (existingCust?.mobile_prefill_data) {
                    const parsedExisting = typeof existingCust.mobile_prefill_data === 'string'
                        ? JSON.parse(existingCust.mobile_prefill_data)
                        : existingCust.mobile_prefill_data;
                    const existingExtracted = extractReferencePrefillFields(parsedExisting);
                    return res.status(200).json({
                        status: 'success',
                        from_cache: true,
                        message: 'Reference prefill retrieved from saved customer record',
                        data: existingExtracted
                    });
                }
            } catch (_) {}
        }

        const result = await fetchReferencePrefillGateway({
            mobileNumber: cleanMobile,
            firstName: firstName || first_name || '',
            lastName: lastName || last_name || '',
            req,
            userId: customerId,
            leadId: customerId
        });

        if (customerId && result.data) {
            await CustomerModel_1.CustomerModel.updateCustomer(customerId, {
                mobilePrefillData: result.raw
            });
        }

        res.status(200).json({
            status: 'success',
            message: 'Reference prefill details retrieved successfully',
            data: result.data
        });
    } catch (error) {
        console.error('fetchReferencePrefill error:', error);
        res.status(500).json({ status: 'error', message: sanitizeProviderError(error?.message, 'Server Error: Unable to fetch reference prefill at this moment.') });
    }
};
exports.fetchReferencePrefill = fetchReferencePrefill;

/**
 * 8. Corporate Work Email & Domain Age Verification
 */
const verifyDomainAge = async (req, res) => {
    try {
        const { domain, email } = req.body;
        const target = domain || email;
        if (!target) {
            res.status(400).json({ status: 'error', message: 'domain or email is required' });
            return;
        }

        const result = await verifyDomainAgeGateway({ domain: target, req });
        res.status(200).json({
            status: 'success',
            message: 'Domain age check completed',
            data: result.data
        });
    } catch (error) {
        console.error('verifyDomainAge error:', error);
        res.status(500).json({ status: 'error', message: sanitizeProviderError(error?.message, 'Server Error: Unable to verify domain at this moment.') });
    }
};
exports.verifyDomainAge = verifyDomainAge;

/**
 * 9. IP Geolocation / Fraud Check
 */
const checkIpFraud = async (req, res) => {
    try {
        const ip = req.body.ip || req.body.ipAddress || req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        if (!ip) {
            res.status(400).json({ status: 'error', message: 'IP address is required' });
            return;
        }

        const cleanIp = String(ip).split(',')[0].trim().replace(/^::ffff:/, '');
        const result = await checkIpGeolocationGateway({ ip: cleanIp, req });
        res.status(200).json({
            status: 'success',
            message: 'IP fraud check completed',
            data: result.data
        });
    } catch (error) {
        console.error('checkIpFraud error:', error);
        res.status(500).json({ status: 'error', message: sanitizeProviderError(error?.message, 'Server Error: Unable to verify location details.') });
    }
};
exports.checkIpFraud = checkIpFraud;

/**
 * 10. Reverse Geocoding
 */
const reverseGeocode = async (req, res) => {
    try {
        const lat = req.body.lat !== undefined ? req.body.lat : (req.body.latitude || req.query.lat);
        const lon = req.body.lon !== undefined ? req.body.lon : (req.body.lng || req.body.longitude || req.query.lon);

        if (lat === undefined || lon === undefined) {
            res.status(400).json({ status: 'error', message: 'lat and lon coordinates are required' });
            return;
        }

        const result = await reverseGeocodeGateway({ lat, lon, req });
        res.status(200).json({
            status: 'success',
            message: 'Reverse geocode lookup successful',
            data: result.data
        });
    } catch (error) {
        console.error('reverseGeocode error:', error);
        res.status(500).json({ status: 'error', message: sanitizeProviderError(error?.message, 'Server Error: Unable to reverse geocode coordinates.') });
    }
};
exports.reverseGeocode = reverseGeocode;

/**
 * 11. TransUnion CIBIL Credit Bureau
 */
const verifyCibil = async (req, res) => {
    try {
        const { panNumber, pan, mobileNumber, mobile, fullName, name, userId, dob, gender } = req.body;
        const customerId = userId || req.user?.userId;
        const cleanPan = String(panNumber || pan || '').trim().toUpperCase();
        const cleanMobile = String(mobileNumber || mobile || '').replace(/\D/g, '').slice(-10);
        const applicantName = fullName || name || '';

        let actualLeadId = req.body?.leadId || null;
        if (!actualLeadId && customerId) {
            try {
                const db = require('../../config/db').default;
                const [lRows] = await db.query('SELECT id FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1', [customerId]);
                if (lRows && lRows.length > 0) actualLeadId = lRows[0].id;
            } catch (_) {}
        }

        const cibilKeys = [
            actualLeadId ? `CIBIL:LEAD:${actualLeadId}` : null,
            customerId ? `CIBIL:USER:${customerId}` : null,
            cleanPan ? `CIBIL:PAN:${cleanPan}` : null
        ].filter(Boolean);
        const existingCibilCache = await getCachedLookup(cibilKeys);
        if (existingCibilCache) {
            if (existingCibilCache.isError) {
                return res.status(400).json({ ...existingCibilCache.data, from_cache: true, locked: true });
            }
            const cachedPayload = existingCibilCache.data?.data ? existingCibilCache.data : { status: 'success', data: existingCibilCache.data };
            return res.status(200).json({ ...cachedPayload, from_cache: true, locked: true });
        }

        console.log('[verifyCibil] Fetching TransUnion CIBIL report for:', cleanPan, cleanMobile, applicantName);
        const apiResponse = await (0, bifrost_1.fetchCibilReport)(cleanPan, cleanMobile, applicantName, undefined, dob, gender, req, { userId: customerId, leadId: actualLeadId, req });

        if (!apiResponse) {
            return res.status(502).json({
                status: 'error',
                message: 'No response received from TransUnion CIBIL Gateway.'
            });
        }

        const { isTransUnionRawPayload } = require('../../utils/creditReportHelper');
        if (!isTransUnionRawPayload(apiResponse)) {
            const failBody = {
                status: 'error',
                message: apiResponse.message || apiResponse.status_message || apiResponse?.status?.message || apiResponse.error || 'TransUnion CIBIL Bureau verification failed at gateway.',
                raw: apiResponse
            };
            await setCachedLookup(cibilKeys, 'CIBIL', failBody, ENRICH_FAIL_COOLDOWN_MS, true);
            return res.status(400).json(failBody);
        }

        let finalPdfUrl = null;
        let score = null;
        let storedResult = null;

        if (customerId && apiResponse) {
            try {
                const { generateAndStoreCibilReportPdf } = require('../../utils/transunionPdfGenerator');
                storedResult = await generateAndStoreCibilReportPdf({
                    userId: customerId,
                    leadId: actualLeadId || undefined,
                    fullName: applicantName,
                    panNumber: cleanPan,
                    mobileNumber: cleanMobile,
                    dob: dob,
                    gender: gender,
                    apiResponse: apiResponse,
                    uploadedBy: 'User Verification CIBIL V6 API'
                });
                score = storedResult?.score;
                finalPdfUrl = storedResult?.relativeUrl || storedResult?.secureUrl || null;
            } catch (genErr) {
                console.warn('[verifyCibil] generateAndStoreCibilReportPdf note:', genErr.message);
                finalPdfUrl = null;
            }
        }

        const okBody = {
            status: 'success',
            score: score,
            data: {
                score: score,
                cibilScore: score,
                cibil_score: score,
                reportUrl: finalPdfUrl,
                pdfUrl: finalPdfUrl,
                totalAccounts: storedResult?.totalAccounts,
                activeAccounts: storedResult?.activeAccounts,
                closedAccounts: storedResult?.closedAccounts,
                rawResponse: apiResponse
            }
        };
        await setCachedLookup(cibilKeys, 'CIBIL', okBody, ENRICH_CACHE_TTL_MS, false);
        res.status(200).json(okBody);
    } catch (error) {
        console.error('verifyCibil error:', error);
        res.status(500).json({ status: 'error', message: sanitizeProviderError(error?.message, 'Server Error: Unable to fetch credit bureau report.') });
    }
};
exports.verifyCibil = verifyCibil;

/**
 * 12. IDsPay Experian Credit Bureau
 */
const verifyExperian = async (req, res) => {
    try {
        const { panNumber, pan, mobileNumber, mobile, firstName, lastName, fullName, dob, userId } = req.body;
        const customerId = userId || req.user?.userId;
        const cleanPan = String(panNumber || pan || '').trim().toUpperCase();
        const cleanMobile = String(mobileNumber || mobile || '').replace(/\D/g, '').slice(-10);

        let actualLeadId = req.body?.leadId || null;
        if (!actualLeadId && customerId) {
            try {
                const db = require('../../config/db').default;
                const [lRows] = await db.query('SELECT id FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1', [customerId]);
                if (lRows && lRows.length > 0) actualLeadId = lRows[0].id;
            } catch (_) {}
        }

        const apiResponse = await (0, bifrost_1.fetchExperianReport)({
            mobile: cleanMobile,
            pan: cleanPan,
            firstName,
            lastName,
            fullName,
            dob,
            userId: customerId,
            leadId: actualLeadId
        }, req);

        if (customerId && apiResponse) {
            try {
                const { BureauDataExtractor } = require('../../services/bureauDataExtractor');
                await BureauDataExtractor.extractAndStore({
                    userId: customerId,
                    leadId: actualLeadId || undefined,
                    bureau: 'EXPERIAN',
                    rawData: apiResponse,
                    sourceStage: 'USER_VERIFY_EXPERIAN'
                });
            } catch (extErr) {
                console.warn('[verifyExperian] BureauDataExtractor notice:', extErr.message);
            }
        }

        res.status(200).json({
            status: 'success',
            message: 'Experian credit report retrieved successfully',
            data: apiResponse
        });
    } catch (error) {
        console.error('verifyExperian error:', error);
        res.status(500).json({ status: 'error', message: sanitizeProviderError(error?.message, 'Server Error: Unable to fetch Experian report.') });
    }
};
exports.verifyExperian = verifyExperian;

/**
 * 13. IDsPay CRIF High Mark Bureau
 */
const verifyCrif = async (req, res) => {
    try {
        const { mobileNumber, mobile, firstName, lastName, fullName, name, userId, pan, panNumber, pan_number, dob, gender } = req.body;
        const customerId = userId || req.user?.userId;
        const cleanMobile = String(mobileNumber || mobile || '').replace(/\D/g, '').slice(-10);

        let actualLeadId = req.body?.leadId || null;
        if (!actualLeadId && customerId) {
            try {
                const db = require('../../config/db').default;
                const [lRows] = await db.query('SELECT id FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1', [customerId]);
                if (lRows && lRows.length > 0) actualLeadId = lRows[0].id;
            } catch (_) {}
        }

        const apiResponse = await (0, bifrost_1.fetchCrifReport)({
            mobile: cleanMobile,
            firstName,
            lastName,
            fullName,
            name,
            pan: pan || panNumber || pan_number,
            dob,
            gender,
            userId: customerId,
            leadId: actualLeadId
        }, req);

        if (customerId && apiResponse) {
            try {
                const { BureauDataExtractor } = require('../../services/bureauDataExtractor');
                await BureauDataExtractor.extractAndStore({
                    userId: customerId,
                    leadId: actualLeadId || undefined,
                    bureau: 'CRIF',
                    rawData: apiResponse,
                    sourceStage: 'USER_VERIFY_CRIF'
                });
            } catch (extErr) {
                console.warn('[verifyCrif] BureauDataExtractor notice:', extErr.message);
            }
        }

        res.status(200).json({
            status: 'success',
            message: 'CRIF credit report retrieved successfully',
            data: apiResponse
        });
    } catch (error) {
        console.error('verifyCrif error:', error);
        res.status(500).json({ status: 'error', message: sanitizeProviderError(error?.message, 'Server Error: Unable to fetch CRIF report.') });
    }
};
exports.verifyCrif = verifyCrif;
