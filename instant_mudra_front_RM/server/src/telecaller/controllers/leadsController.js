"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordManualRepaymentHandler = exports.getLeadLoansHandler = exports.updateLeadStatus = exports.addLeadLog = exports.getLeadLogs = exports.verifyCustomerDocHandler = exports.getRejectionReportStats = exports.updateLeadRejectionRemarks = exports.updateLeadFraudStatus = exports.getLeadByIdHandler = exports.getLeadDocumentsHandler = exports.getLeads = void 0;
const TelecallerLeadModel_1 = require("../models/TelecallerLeadModel");
const DocumentModel_1 = require("../../user/models/DocumentModel");
const ApplicationModel_1 = require("../../user/models/ApplicationModel");
const LoanRepaymentModel_1 = require("../../user/models/LoanRepaymentModel");
const {
    toPositiveInt,
    extractNumericLeadId,
    isCreditReportRowValidForLead,
    findLatestCreditReportRow,
    isTransUnionRawPayload,
    extractTransUnionScoreFromPayload
} = require("../../utils/creditReportHelper");
const {
    getCachedLookup,
    setCachedLookup,
    findRecentBureauLogForLead,
    countBureauLogsForLead
} = require("../../utils/apiLookupCache");
const { isLeadRejectedRecord } = require("../rejectedLeadLock");

const AUTO_CRIF_SUCCESS_TTL_MS = 3650 * 24 * 60 * 60 * 1000;
const AUTO_CRIF_FAIL_TTL_MS = 3650 * 24 * 60 * 60 * 1000;

const autoCrifAttemptedLeads = new Set();

function cleanStrictUidaiSelfie(val) {
    if (!val || typeof val !== 'string') return null;
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('data:image/')) return trimmed;
    const lower = trimmed.toLowerCase();
    if (
        lower.includes('front') ||
        lower.includes('back') ||
        lower.includes('aadhaar_card') ||
        lower.includes('aadhar_card') ||
        lower.includes('card') ||
        lower.endsWith('.pdf') ||
        lower.includes('.pdf?')
    ) {
        return null;
    }
    return trimmed;
}

function isCrifSuccessPayload(apiResponse) {
    if (!apiResponse || typeof apiResponse !== 'object') return false;
    const isExplicitFailure = (
        apiResponse?.status === false ||
        apiResponse?.status === 'error' ||
        Number(apiResponse?.result_code) === 102 ||
        apiResponse?.response?.status?.type === 'failed' ||
        apiResponse?.status?.type === 'failed' ||
        Number(apiResponse?.response?.status?.code) >= 400 ||
        Number(apiResponse?.status?.code) >= 400
    );
    if (isExplicitFailure) return false;
    const hasPayloadData = Boolean(
        apiResponse?.data?.result ||
        apiResponse?.response?.data?.result_json ||
        apiResponse?.response?.data?.result ||
        apiResponse?.result_json ||
        apiResponse?.result ||
        apiResponse?.['B2C-REPORT'] ||
        apiResponse?.data?.['B2C-REPORT'] ||
        apiResponse?.credit_report ||
        apiResponse?.data?.credit_report ||
        apiResponse?.data?.score ||
        apiResponse?.data?.credit_score ||
        apiResponse?.score ||
        apiResponse?.credit_score
    );
    return Boolean(
        apiResponse?.status === 'success' ||
        apiResponse?.status === 1 ||
        apiResponse?.status === '1' ||
        apiResponse?.status === true ||
        apiResponse?.statusCode === 200 ||
        apiResponse?.status_code === 200 ||
        Number(apiResponse?.result_code) === 101 ||
        hasPayloadData
    );
}

function triggerAutoCrifOnTelecallerLeadOpen({ lead, formatted, docs, req }) {
    try {
        if (isLeadRejectedRecord(lead) || isLeadRejectedRecord(formatted)) {
            return false;
        }
        const resolvedLeadId = extractNumericLeadId(lead?.id || lead?.lead_id || formatted?.id);
        const resolvedLeadNumber = lead?.lead_number || formatted?.lead_number || (resolvedLeadId ? `LEAD-${resolvedLeadId}` : null);
        const customerId = toPositiveInt(lead?.customer_id || lead?.user_id || formatted?.actual_user_id);
        if (!resolvedLeadId && !customerId) return false;

        // 1. Skip if CRIF already exists on lead / credit_report_details / customer_documents (including -1 NTC)
        const hasScoreVal = formatted?.crif_score !== null && formatted?.crif_score !== undefined && String(formatted.crif_score).trim() !== '';
        const hasExistingCrif = Boolean(
            hasScoreVal ||
            formatted?.crif_pdf_url ||
            (formatted?.crif_data && typeof formatted.crif_data === 'object' && formatted.crif_data.status !== false && !formatted.crif_data.error) ||
            (Array.isArray(docs) && docs.some(d => {
                const dt = String(d.doc_type || d.type || d.document_type || d.name || d.file_name || d.fileName || '').toLowerCase();
                return dt.includes('crif');
            }))
        );
        if (hasExistingCrif) return false;

        // 2. Skip if already attempted / in-flight for this lead in current process
        const lockKey = `LEAD:${resolvedLeadId || customerId}`;
        if (autoCrifAttemptedLeads.has(lockKey)) return false;

        // 3. Validate PAN & Mobile before initiating background fetch
        const cleanPan = String(formatted?.pan_number || formatted?.pan || lead?.pan_number || lead?.pan || '').trim().toUpperCase();
        const cleanMobile = String(formatted?.mobile || formatted?.phone || lead?.mobile || lead?.phone || '').replace(/\D/g, '').slice(-10);
        const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
        if (!cleanMobile || cleanMobile.length !== 10 || !panRegex.test(cleanPan)) {
            return false;
        }

        // Mark synchronously before async execution so concurrent/repeat opens never re-trigger
        autoCrifAttemptedLeads.add(lockKey);

        const reqSnapshot = {
            headers: req?.headers || {},
            ip: req?.ip,
            telecaller: req?.telecaller || null,
            user: req?.user || null,
            body: { name: formatted?.name || lead?.name || '' }
        };

        (async () => {
            try {
                const db = require('../../config/db').default;
                const crifCacheKeys = [
                    resolvedLeadId ? `CRIF:LEAD:${resolvedLeadId}` : null,
                    customerId ? `CRIF:USER:${customerId}` : null,
                    cleanPan ? `CRIF:PAN:${cleanPan}` : null
                ].filter(Boolean);

                // 0. Check persistent api_lookup_cache first (never retry CRIF if already succeeded or failed; never auto-fallback to TransUnion)
                const existingCache = await getCachedLookup(crifCacheKeys);
                if (existingCache) return;

                // Persistent DB check: never re-fetch if credit_report_details or api_logs already has CRIF for this lead
                try {
                    const existingCrd = await findLatestCreditReportRow(db, {
                        userId: customerId,
                        leadId: resolvedLeadId,
                        extraWhere: `(crif_score IS NOT NULL OR (crif_pdf_url IS NOT NULL AND crif_pdf_url != '') OR (crif_data IS NOT NULL AND crif_data != ''))`
                    });
                    if (existingCrd) return;
                } catch (_) {}

                try {
                    const recentCrifLog = await findRecentBureauLogForLead(db, {
                        apiNames: ['CRIF High Mark Credit Report V3', 'Official CRIF CIBIL PDF + JSON', 'CRIF High Mark Report'],
                        leadId: resolvedLeadId || resolvedLeadNumber,
                        userId: customerId,
                        days: 3650
                    });
                    if (recentCrifLog) {
                        console.log(`[Telecaller Auto CRIF] CRIF already attempted previously for Lead #${resolvedLeadId}, skipping repeat fetch (no TransUnion fallback).`);
                        return;
                    }
                } catch (_) {}

                const fullName = String(formatted?.name || lead?.name || 'Valued Customer').trim();
                const nameParts = fullName.split(/\s+/).filter(Boolean);
                const firstName = formatted?.first_name || lead?.first_name || nameParts[0] || 'Valued';
                const lastName = formatted?.last_name || lead?.last_name || (nameParts.length > 1 ? nameParts.slice(1).join(' ') : firstName);
                const dob = formatted?.dob || lead?.dob || lead?.date_of_birth || null;
                const gender = formatted?.gender || lead?.gender || null;

                console.log(`[Telecaller Auto CRIF] Lead #${resolvedLeadId} opened in telecaller panel. Fetching CRIF automatically...`);

                const { fetchCrifReport } = require('../../utils/bifrost');
                const { generateAndStoreCrifReportPdf } = require('../../utils/crifPdfGenerator');

                const apiResponse = await fetchCrifReport({
                    name: fullName,
                    firstName,
                    lastName,
                    mobile: cleanMobile,
                    pan: cleanPan,
                    dob,
                    gender,
                    userId: customerId || 0,
                    leadId: resolvedLeadId
                }, reqSnapshot);

                if (!isCrifSuccessPayload(apiResponse)) {
                    const errDetail = apiResponse?.message || apiResponse?.response?.status?.message || apiResponse?.error || apiResponse?.msg || 'No valid CRIF payload returned';
                    console.warn(`[Telecaller Auto CRIF] CRIF fetch unsuccessful for Lead #${resolvedLeadId} (locked; NOT hitting TransUnion): ${errDetail}`);
                    await setCachedLookup(
                        crifCacheKeys,
                        'CRIF',
                        { status: 'error', locked: true, from_cache: true, message: `CRIF Bureau Error: ${errDetail}` },
                        AUTO_CRIF_FAIL_TTL_MS,
                        true
                    );
                    return;
                }

                const stored = await generateAndStoreCrifReportPdf({
                    userId: customerId || 0,
                    leadId: String(resolvedLeadId),
                    fullName,
                    panNumber: cleanPan,
                    mobileNumber: cleanMobile,
                    dob,
                    gender,
                    apiResponse,
                    uploadedBy: 'Telecaller Auto CRIF Engine'
                });

                const score = (stored?.score !== null && stored?.score !== undefined && !isNaN(Number(stored.score))) ? Number(stored.score) : -1;
                const reportUrl = stored?.relativeUrl || stored?.secureUrl || `/api/telecaller/lead/${resolvedLeadId || customerId}/crif-pdf`;
                await setCachedLookup(
                    crifCacheKeys,
                    'CRIF',
                    {
                        status: 'success',
                        from_cache: true,
                        locked: true,
                        data: { crifScore: score, score, crif_score: score, crif_pdf_url: reportUrl, reportUrl, pdfUrl: reportUrl, webUrl: reportUrl, rawResponse: apiResponse }
                    },
                    AUTO_CRIF_SUCCESS_TTL_MS,
                    false
                );

                console.log(`[Telecaller Auto CRIF] ✅ Stored CRIF report for Lead #${resolvedLeadId} (Score: ${stored?.score ?? 'N/A'})`);
            } catch (err) {
                console.warn(`[Telecaller Auto CRIF] Background CRIF fetch note for Lead #${resolvedLeadId}:`, err?.message || err);
            }
        })();

        return true;
    } catch (_) {
        return false;
    }
}

function isBrokenGatewayRefUrl(url) {
    if (!url || typeof url !== 'string') return false;
    const lower = url.toLowerCase();
    return lower.includes('apiuser.idspay.in') ||
           lower.includes('javabackend.idspay.in') ||
           lower.includes('idspay.in/credit-report-pdf') ||
           lower.includes('transunion_live_report') ||
           lower.includes('type=svc0259');
}

function safeJsonParse(raw) {
    if (!raw) return null;
    if (typeof raw !== 'string') return raw;
    try { return JSON.parse(raw); } catch { return null; }
}

function sanitizeBureauPdfUrl(url, leadId) {
    if (!url) {
        return leadId ? `/api/telecaller/lead/${leadId}/transunion-pdf` : null;
    }
    const lower = String(url).toLowerCase();
    if (lower.includes('crif') || lower.includes('experian')) {
        return null;
    }
    if (isBrokenGatewayRefUrl(url)) {
        return leadId ? `/api/telecaller/lead/${leadId}/transunion-pdf` : null;
    }
    return url;
}

function resolveStrictCibilScoreFromRow(cr, fallbackLeadScore, fallbackRawCrd) {
    const isValidScore = (val) => {
        if (val === null || val === undefined || val === '') return false;
        const n = typeof val === 'number' ? val : parseInt(String(val).replace(/[^\d]/g, ''), 10);
        return !isNaN(n) && ((n >= 300 && n <= 900) || n === 11 || n === 18);
    };
    const rowBureau = String(cr?.bureau || '').toUpperCase();
    const rowCibilPdf = String(cr?.cibil_pdf_url || '').toLowerCase();
    const hasOwnCibilPdf = Boolean(rowCibilPdf && !rowCibilPdf.includes('crif') && !rowCibilPdf.includes('experian'));
    const hasTuRaw = Boolean(isTransUnionRawPayload(cr?.report_data) || isTransUnionRawPayload(fallbackRawCrd));
    const isCrifOrExpPolluted = (rowBureau.includes('CRIF') || rowBureau.includes('EXPERIAN')) && !hasOwnCibilPdf && !hasTuRaw;

    if (!isCrifOrExpPolluted && isValidScore(cr?.cibil_score)) {
        if (cr?.crif_score && Number(cr.cibil_score) === Number(cr.crif_score) && !hasOwnCibilPdf && !hasTuRaw) {
            return null;
        }
        return Number(cr.cibil_score);
    }
    if (rowBureau.includes('CIBIL') || rowBureau.includes('TRANSUNION')) {
        if (isValidScore(cr?.score)) return Number(cr.score);
    }
    if (!isCrifOrExpPolluted && isValidScore(fallbackLeadScore)) {
        if (cr?.crif_score && Number(fallbackLeadScore) === Number(cr.crif_score) && !hasOwnCibilPdf && !hasTuRaw) {
            return null;
        }
        return Number(fallbackLeadScore);
    }
    const extractedFromRaw =
        extractTransUnionScoreFromPayload(cr?.report_data) ??
        extractTransUnionScoreFromPayload(fallbackRawCrd);
    if (isValidScore(extractedFromRaw)) {
        return Number(extractedFromRaw);
    }
    return null;
}

function formatSingleLead(lead) {
    if (!lead) return null;

    const parseApi = (raw) => {
        if (!raw) return {};
        try {
            const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
            return parsed?.result || parsed?.data || parsed || {};
        } catch { return {}; }
    };

    const userRefs = [];
    if (lead.reference1_name || lead.reference1_phone) {
        const api1 = parseApi(lead.reference1_api_response);
        const fullAddr1 = (Array.isArray(api1.address) && api1.address[0] ? [
            api1.address[0].first_line_of_address,
            api1.address[0].second_line_of_address,
            api1.address[0].city,
            api1.address[0].state,
            api1.address[0].postal_code
        ].filter(Boolean).join(', ') : null);

        userRefs.push({
            id: 1,
            sr: 1,
            name: lead.reference1_name || api1.full_name || api1.name || '—',
            reference_name: lead.reference1_name || api1.full_name || api1.name || '—',
            mobile: lead.reference1_phone || api1.mobile || '—',
            mobile_number: lead.reference1_phone || api1.mobile || '—',
            relationship: lead.reference1_relation || 'Friend',
            reference: lead.reference1_relation || 'Friend',
            dob: lead.reference1_dob || api1.dob || api1.date_of_birth || '—',
            age: lead.reference1_age || api1.age || '—',
            gender: lead.reference1_gender || api1.gender || '—',
            pan: lead.reference1_pan || api1.pan || api1.pan_number || '—',
            email: lead.reference1_email || api1.email || '—',
            address: lead.reference1_address || fullAddr1 || '—',
            selected_address: lead.reference1_address || fullAddr1 || '—',
            loanId: lead.reference1_loan_id || '—',
            score: lead.reference1_score || api1.score || '—',
            api_response: lead.reference1_api_response || null,
            status: lead.reference1_status || (lead.reference1_api_response ? 'VERIFIED' : 'PENDING')
        });
    }
    if (lead.reference2_name || lead.reference2_phone) {
        const api2 = parseApi(lead.reference2_api_response);
        const fullAddr2 = (Array.isArray(api2.address) && api2.address[0] ? [
            api2.address[0].first_line_of_address,
            api2.address[0].second_line_of_address,
            api2.address[0].city,
            api2.address[0].state,
            api2.address[0].postal_code
        ].filter(Boolean).join(', ') : null);

        userRefs.push({
            id: 2,
            sr: 2,
            name: lead.reference2_name || api2.full_name || api2.name || '—',
            reference_name: lead.reference2_name || api2.full_name || api2.name || '—',
            mobile: lead.reference2_phone || api2.mobile || '—',
            mobile_number: lead.reference2_phone || api2.mobile || '—',
            relationship: lead.reference2_relation || 'Colleague',
            reference: lead.reference2_relation || 'Colleague',
            dob: lead.reference2_dob || api2.dob || api2.date_of_birth || '—',
            age: lead.reference2_age || api2.age || '—',
            gender: lead.reference2_gender || api2.gender || '—',
            pan: lead.reference2_pan || api2.pan || api2.pan_number || '—',
            email: lead.reference2_email || api2.email || '—',
            address: lead.reference2_address || fullAddr2 || '—',
            selected_address: lead.reference2_address || fullAddr2 || '—',
            loanId: lead.reference2_loan_id || '—',
            score: lead.reference2_score || api2.score || '—',
            api_response: lead.reference2_api_response || null,
            status: lead.reference2_status || (lead.reference2_api_response ? 'VERIFIED' : 'PENDING')
        });
    }
    if (lead.reference3_name || lead.reference3_phone) {
        const api3 = parseApi(lead.reference3_api_response);
        const fullAddr3 = (Array.isArray(api3.address) && api3.address[0] ? [
            api3.address[0].first_line_of_address,
            api3.address[0].second_line_of_address,
            api3.address[0].city,
            api3.address[0].state,
            api3.address[0].postal_code
        ].filter(Boolean).join(', ') : null);

        userRefs.push({
            id: 3,
            sr: 3,
            name: lead.reference3_name || api3.full_name || api3.name || '—',
            reference_name: lead.reference3_name || api3.full_name || api3.name || '—',
            mobile: lead.reference3_phone || api3.mobile || '—',
            mobile_number: lead.reference3_phone || api3.mobile || '—',
            relationship: lead.reference3_relation || 'Friend',
            reference: lead.reference3_relation || 'Friend',
            dob: lead.reference3_dob || api3.dob || api3.date_of_birth || '—',
            age: lead.reference3_age || api3.age || '—',
            gender: lead.reference3_gender || api3.gender || '—',
            pan: lead.reference3_pan || api3.pan || api3.pan_number || '—',
            email: lead.reference3_email || api3.email || '—',
            address: lead.reference3_address || fullAddr3 || '—',
            selected_address: lead.reference3_address || fullAddr3 || '—',
            loanId: lead.reference3_loan_id || '—',
            score: lead.reference3_score || api3.score || '—',
            api_response: lead.reference3_api_response || null,
            status: lead.reference3_status || (lead.reference3_api_response ? 'VERIFIED' : 'PENDING')
        });
    }
    if (lead.reference4_name || lead.reference4_phone) {
        const api4 = parseApi(lead.reference4_api_response);
        const fullAddr4 = (Array.isArray(api4.address) && api4.address[0] ? [
            api4.address[0].first_line_of_address,
            api4.address[0].second_line_of_address,
            api4.address[0].city,
            api4.address[0].state,
            api4.address[0].postal_code
        ].filter(Boolean).join(', ') : null);

        userRefs.push({
            id: 4,
            sr: 4,
            name: lead.reference4_name || api4.full_name || api4.name || '—',
            reference_name: lead.reference4_name || api4.full_name || api4.name || '—',
            mobile: lead.reference4_phone || api4.mobile || '—',
            mobile_number: lead.reference4_phone || api4.mobile || '—',
            relationship: lead.reference4_relation || 'Colleague',
            reference: lead.reference4_relation || 'Colleague',
            dob: lead.reference4_dob || api4.dob || api4.date_of_birth || '—',
            age: lead.reference4_age || api4.age || '—',
            gender: lead.reference4_gender || api4.gender || '—',
            pan: lead.reference4_pan || api4.pan || api4.pan_number || '—',
            email: lead.reference4_email || api4.email || '—',
            address: lead.reference4_address || fullAddr4 || '—',
            selected_address: lead.reference4_address || fullAddr4 || '—',
            loanId: lead.reference4_loan_id || '—',
            score: lead.reference4_score || api4.score || '—',
            api_response: lead.reference4_api_response || null,
            status: lead.reference4_status || (lead.reference4_api_response ? 'VERIFIED' : 'PENDING')
        });
    }

    const rawRefs = (Array.isArray(lead.references) && lead.references.length > 0) ? lead.references : userRefs;
    const refs = rawRefs.filter((ref) => {
        if (!ref) return false;
        const idStr = String(ref.id || '').trim();
        const rel = String(ref.relationship || ref.reference || ref.relation || '').trim();
        const nm = String(ref.name || ref.reference_name || '').trim();
        if (/^(bureau_|prefill_)/i.test(idStr)) return false;
        if (/(crif|cibil|experian|bureau)\s*contact/i.test(rel)) return false;
        if (/^(discovered\s*(contact|mobile(\s*record)?)|alternate\s*contact)$/i.test(rel)) return false;
        if (/\((CRIF|CIBIL|EXPERIAN|Bureau)\)\s*$/i.test(nm)) return false;
        return true;
    }).map((ref, idx) => ({ ...ref, sr: idx + 1 }));

    return {
        id: lead.id,
        lead_id: lead.id,
        user_id: lead.customer_id || lead.id,
        customer_id: lead.customer_id || lead.id,
        actual_user_id: toPositiveInt(lead.customer_id ?? lead.user_id),
        leadId: lead.lead_number || `LEAD-${lead.id}`,
        lead_number: lead.lead_number,
        is_reloan: Boolean(lead.is_reloan === 1 || lead.is_reloan === true || lead.is_reloan === '1'),
        reloan_cycle: lead.reloan_cycle || null,
        reloan_amount: lead.reloan_amount || null,
        previous_loan_id: lead.previous_loan_id || null,
        is_viewed: Boolean(lead.is_viewed === 1 || lead.is_viewed === true || lead.is_viewed === '1'),
        is_touched: Boolean(lead.is_viewed === 1 || lead.is_viewed === true || lead.is_viewed === '1'),
        viewed_at: lead.viewed_at || null,
        application_no: lead.application_no || lead.applicationNo || null,
        applicationNo: lead.application_no || lead.applicationNo || null,
        lead_reference_no: lead.lead_reference_no || lead.leadReferenceNo || null,
        leadReferenceNo: lead.lead_reference_no || lead.leadReferenceNo || null,
        loan_id: lead.loan_id || null,
        loanId: lead.loan_id || null,
        mobile: lead.mobile,
        phone: lead.mobile,
        name: lead.name || 'Applicant',
        first_name: lead.first_name || lead.name?.split(' ')[0] || 'Applicant',
        last_name: lead.last_name || lead.name?.split(' ').slice(1).join(' ') || '',
        email: lead.email,
        dob: lead.dob,
        date_of_birth: lead.date_of_birth ? (lead.date_of_birth instanceof Date ? lead.date_of_birth.toISOString().split('T')[0] : String(lead.date_of_birth).split('T')[0]) : lead.dob,
        gender: lead.gender ? String(lead.gender).toUpperCase() : 'MALE',
        pan_number: (() => {
            const directPan = (lead.pan_number && String(lead.pan_number).trim()) || (lead.pan && String(lead.pan).trim()) || '';
            if (directPan) return directPan.toUpperCase();
            if (lead.pan_data) {
                try {
                    const p = typeof lead.pan_data === 'string' ? JSON.parse(lead.pan_data) : lead.pan_data;
                    const raw = p?.data || p?.result || p?.rawApiResponse?.data || p || {};
                    const found = raw.pan || raw.pan_number || raw.panNumber || raw.pan_no || raw.id_number || p?.pan || p?.pan_number || '';
                    if (found && String(found).trim()) return String(found).trim().toUpperCase();
                } catch {}
            }
            return lead.pan_number || null;
        })(),
        pan: (() => {
            const directPan = (lead.pan_number && String(lead.pan_number).trim()) || (lead.pan && String(lead.pan).trim()) || '';
            if (directPan) return directPan.toUpperCase();
            if (lead.pan_data) {
                try {
                    const p = typeof lead.pan_data === 'string' ? JSON.parse(lead.pan_data) : lead.pan_data;
                    const raw = p?.data || p?.result || p?.rawApiResponse?.data || p || {};
                    const found = raw.pan || raw.pan_number || raw.panNumber || raw.pan_no || raw.id_number || p?.pan || p?.pan_number || '';
                    if (found && String(found).trim()) return String(found).trim().toUpperCase();
                } catch {}
            }
            return lead.pan_number || null;
        })(),
        aadhaar_number: lead.aadhaar_number,
        aadhaar_last4: lead.aadhaar_last4 || (lead.aadhaar_number ? String(lead.aadhaar_number).slice(-4) : ''),
        aadhaar_data: lead.aadhaar_data ? (() => { try { return typeof lead.aadhaar_data === 'string' ? JSON.parse(lead.aadhaar_data) : lead.aadhaar_data; } catch { return lead.aadhaar_data; } })() : null,
        aadhaar_profile_image: (() => {
            let parsedAadhaar = null;
            if (lead.aadhaar_data) {
                try {
                    parsedAadhaar = typeof lead.aadhaar_data === 'string' ? JSON.parse(lead.aadhaar_data) : lead.aadhaar_data;
                } catch { }
            }
            const xmlData = parsedAadhaar?.aadhaar_xml_data || parsedAadhaar?.data?.aadhaar_xml_data || parsedAadhaar?.data || {};
            const candidate = xmlData.profile_image || xmlData.photo || xmlData.image || parsedAadhaar?.profile_image || parsedAadhaar?.photo || parsedAadhaar?.image || lead.aadhaar_profile_image || lead.aadhaar_photo_url || null;
            return cleanStrictUidaiSelfie(candidate);
        })(),
        father_name: lead.father_name,
        fatherName: lead.father_name,
        mother_name: lead.mother_name,
        motherName: lead.mother_name,
        marital_status: lead.marital_status || 'Single',
        maritalStatus: lead.marital_status || 'Single',
        religion: lead.religion || 'Hindu',
        education: lead.education,
        residence_type: lead.residence_type,
        residenceType: lead.residence_type,
        residence_since: lead.residence_since,
        residenceSince: lead.residence_since,
        address: lead.address || lead.current_address,
        current_address: lead.current_address || lead.address,
        address_line2: lead.address_line2 || null,
        city: lead.city,
        state: lead.state || 'Delhi',
        pincode: lead.pincode,
        employed_since: lead.employed_since || lead.employedSince || null,
        employedSince: lead.employed_since || lead.employedSince || null,
        company_name: lead.company_name || lead.employer_name,
        employer_name: lead.employer_name || lead.company_name,
        employment_type: lead.employment_type || 'Salaried',
        incomeType: lead.employment_type || (lead.salary_mode ? String(lead.salary_mode).toUpperCase() : 'Salaried'),
        company_type: lead.company_type,
        industry: lead.industry,
        designation: lead.designation,
        official_email: lead.official_email,
        corporateEmail: lead.official_email,
        salary_date: lead.salary_date,
        salary_mode: lead.salary_mode,
        monthly_income: Number(lead.monthly_income) || 0,
        salary: Number(lead.monthly_income) || 0,
        income: Number(lead.monthly_income) || 0,
        work_address: lead.work_address || lead.office_address || '',
        workAddress: lead.work_address || lead.office_address || '',
        office_address: lead.office_address || lead.work_address || '',
        officeAddress: lead.office_address || lead.work_address || '',
        workplace_address: lead.workplace_address || lead.work_address || '',
        employer_address: lead.employer_address || lead.work_address || '',
        work_city: lead.work_city || lead.office_city || '',
        workCity: lead.work_city || lead.office_city || '',
        office_city: lead.office_city || lead.work_city || '',
        officeCity: lead.office_city || lead.work_city || '',
        work_state: lead.work_state || lead.office_state || '',
        workState: lead.work_state || lead.office_state || '',
        office_state: lead.office_state || lead.work_state || '',
        officeState: lead.office_state || lead.work_state || '',
        work_pincode: lead.work_pincode || lead.office_pincode || '',
        workPincode: lead.work_pincode || lead.office_pincode || '',
        office_pincode: lead.office_pincode || lead.work_pincode || '',
        officePincode: lead.office_pincode || lead.work_pincode || '',
        bank_name: lead.bank_name,
        account_number: lead.account_number,
        bank_account_number: lead.account_number,
        ifsc_code: lead.ifsc_code,
        bank_ifsc: lead.ifsc_code,
        account_holder_name: lead.account_holder_name || lead.name,
        bank_account_name: lead.account_holder_name || lead.name,
        branch: lead.branch || lead.branch_name || null,
        branch_name: lead.branch_name || lead.branch || null,
        bank_branch: lead.bank_branch || lead.branch_name || lead.branch || null,
        account_type: lead.account_type || lead.bank_account_type || 'Savings',
        bank_account_type: lead.account_type || lead.bank_account_type || 'Savings',
        alternate_mobile: lead.alternate_mobile || null,
        alternateMobile: lead.alternate_mobile || null,
        bank_verified: Boolean(lead.bank_verified === 1 || lead.bank_verified === true || (lead.account_number && lead.ifsc_code)),
        uan: lead.uan,
        selfie_url: lead.selfie_url || lead.selfie_path,
        selfie_path: lead.selfie_path || lead.selfie_url,
        latitude: (lead.latitude && !isNaN(Number(lead.latitude))) ? Number(lead.latitude) : (lead.latitude || null),
        longitude: (lead.longitude && !isNaN(Number(lead.longitude))) ? Number(lead.longitude) : (lead.longitude || null),
        location: (lead.latitude && lead.longitude) ? `${lead.latitude}, ${lead.longitude}` : null,
        reference1_name: lead.reference1_name,
        reference1_phone: lead.reference1_phone,
        reference1_relation: lead.reference1_relation,
        reference1_dob: lead.reference1_dob,
        reference1_age: lead.reference1_age,
        reference1_gender: lead.reference1_gender,
        reference1_pan: lead.reference1_pan,
        reference1_email: lead.reference1_email,
        reference1_address: lead.reference1_address,
        reference1_loan_id: lead.reference1_loan_id,
        reference1_score: lead.reference1_score,
        reference1_api_response: lead.reference1_api_response,
        reference1_status: lead.reference1_status,
        reference2_name: lead.reference2_name,
        reference2_phone: lead.reference2_phone,
        reference2_relation: lead.reference2_relation,
        reference2_dob: lead.reference2_dob,
        reference2_age: lead.reference2_age,
        reference2_gender: lead.reference2_gender,
        reference2_pan: lead.reference2_pan,
        reference2_email: lead.reference2_email,
        reference2_address: lead.reference2_address,
        reference2_loan_id: lead.reference2_loan_id,
        reference2_score: lead.reference2_score,
        reference2_api_response: lead.reference2_api_response,
        reference2_status: lead.reference2_status,
        reference3_name: lead.reference3_name,
        reference3_phone: lead.reference3_phone,
        reference3_relation: lead.reference3_relation,
        reference3_dob: lead.reference3_dob,
        reference3_age: lead.reference3_age,
        reference3_gender: lead.reference3_gender,
        reference3_pan: lead.reference3_pan,
        reference3_email: lead.reference3_email,
        reference3_address: lead.reference3_address,
        reference3_loan_id: lead.reference3_loan_id,
        reference3_score: lead.reference3_score,
        reference3_api_response: lead.reference3_api_response,
        reference3_status: lead.reference3_status,
        reference4_name: lead.reference4_name,
        reference4_phone: lead.reference4_phone,
        reference4_relation: lead.reference4_relation,
        reference4_dob: lead.reference4_dob,
        reference4_age: lead.reference4_age,
        reference4_gender: lead.reference4_gender,
        reference4_pan: lead.reference4_pan,
        reference4_email: lead.reference4_email,
        reference4_address: lead.reference4_address,
        reference4_loan_id: lead.reference4_loan_id,
        reference4_score: lead.reference4_score,
        reference4_api_response: lead.reference4_api_response,
        reference4_status: lead.reference4_status,
        references: refs,
        mobile_prefill_data: (() => {
            if (lead.mobile_prefill_data) {
                try { return typeof lead.mobile_prefill_data === 'string' ? JSON.parse(lead.mobile_prefill_data) : lead.mobile_prefill_data; } catch {}
            }
            const fullAddr = [lead.current_address || lead.address, lead.city, lead.state, lead.pincode].filter(Boolean).join(', ');
            return {
                mobile: lead.mobile || lead.phone || '',
                full_name: lead.name || '',
                pan: lead.pan_number || lead.pan || '',
                dob: lead.dob || lead.date_of_birth || '',
                gender: lead.gender ? (String(lead.gender).toUpperCase() === 'M' || String(lead.gender).toUpperCase() === 'MALE' ? 'MALE' : (String(lead.gender).toUpperCase() === 'F' || String(lead.gender).toUpperCase() === 'FEMALE' ? 'FEMALE' : String(lead.gender).toUpperCase())) : '',
                email: lead.email || '',
                father_name: lead.father_name || '',
                address: fullAddr ? [{
                    first_line_of_address: lead.current_address || lead.address || '',
                    city: lead.city || '',
                    state: lead.state || '',
                    postal_code: lead.pincode || ''
                }] : []
            };
        })(),
        loan_id: lead.loan_id || null,
        loanId: lead.loan_id || null,
        loan_account_number: lead.loan_id || null,
        application_no: lead.application_no || null,
        loanAmount: Number(lead.loanAmount || lead.approved_amount || lead.app_requested_amount || 0),
        requested_amount: Number(lead.requested_amount || lead.app_requested_amount || 0),
        app_requested_amount: Number(lead.app_requested_amount || lead.requested_amount || 0),
        approved_amount: Number(lead.approved_amount || 0),
        tenure: lead.tenure_days || lead.tenure || 45,
        tenure_days: lead.tenure_days || lead.tenure || 45,
        disbursed_amount: ['DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID'].includes(String(lead.status || lead.lead_status || lead.application_status || '').toUpperCase()) ? Number(lead.disbursed_amount || lead.disbursed || 0) : 0,
        disbursed: ['DISBURSED', 'ACTIVE', 'CLOSED', 'REPAID'].includes(String(lead.status || lead.lead_status || lead.application_status || '').toUpperCase()) ? Number(lead.disbursed || lead.disbursed_amount || 0) : 0,
        purpose: lead.loan_purpose || lead.end_use || 'Personal Loan',
        loan_purpose: lead.loan_purpose || lead.end_use || 'Personal Loan',
        obligations: (lead.appraised_obligations !== undefined && lead.appraised_obligations !== null && Number(lead.appraised_obligations) > 0) ? `₹${Number(lead.appraised_obligations).toLocaleString('en-IN')}` : (lead.existing_loan && Number(lead.existing_loan) > 0 ? `₹${Number(lead.existing_loan).toLocaleString('en-IN')}` : 'N/A'),
        source: (() => {
            if (lead.campaign && lead.campaign !== 'null' && lead.campaign !== 'N/A') {
                return `Campaign (${lead.campaign})`;
            }
            if (lead.source && /telecaller/i.test(lead.source)) {
                const cName = lead.assigned_agent_name || lead.source_reference;
                return cName ? `Telecaller Referral (${cName})` : 'Telecaller Referral';
            }
            if (lead.source && lead.source !== 'N/A' && lead.source !== 'null' && !/dsa/i.test(lead.source)) {
                if (/website|online|direct/i.test(lead.source)) return 'Website (Direct Application)';
                return lead.source;
            }
            return 'Website (Direct Application)';
        })(),
        lead_source: (() => {
            if (lead.campaign && lead.campaign !== 'null' && lead.campaign !== 'N/A') {
                return `Campaign (${lead.campaign})`;
            }
            if (lead.source && /telecaller/i.test(lead.source)) {
                const cName = lead.assigned_agent_name || lead.source_reference;
                return cName ? `Telecaller Referral (${cName})` : 'Telecaller Referral';
            }
            if (lead.source && lead.source !== 'N/A' && lead.source !== 'null' && !/dsa/i.test(lead.source)) {
                if (/website|online|direct/i.test(lead.source)) return 'Website (Direct Application)';
                return lead.source;
            }
            return 'Website (Direct Application)';
        })(),
        campaign: lead.campaign || 'Direct Application',
        status: (() => {
            const isLeadViewed = Boolean(lead.is_viewed === 1 || lead.is_viewed === true || lead.is_viewed === '1' || lead.viewed_at);
            const rawStatus = lead.application_status || lead.lead_status || 'NEW_LEAD';
            if (rawStatus === 'NEW_LEAD' || rawStatus === 'NEW' || rawStatus === 'TELECALLER_PENDING' || rawStatus === 'PENDING') {
                return isLeadViewed ? 'TELECALLER_PENDING' : 'NEW_LEAD';
            }
            return rawStatus;
        })(),
        application_status: (() => {
            const isLeadViewed = Boolean(lead.is_viewed === 1 || lead.is_viewed === true || lead.is_viewed === '1' || lead.viewed_at);
            const rawStatus = lead.application_status || lead.lead_status || 'NEW_LEAD';
            if (rawStatus === 'NEW_LEAD' || rawStatus === 'NEW' || rawStatus === 'TELECALLER_PENDING' || rawStatus === 'PENDING') {
                return isLeadViewed ? 'TELECALLER_PENDING' : 'NEW_LEAD';
            }
            return rawStatus;
        })(),
        stage: (() => {
            const isLeadViewed = Boolean(lead.is_viewed === 1 || lead.is_viewed === true || lead.is_viewed === '1' || lead.viewed_at);
            const rawStatus = lead.application_status || lead.lead_status || 'NEW_LEAD';
            if (rawStatus === 'NEW_LEAD' || rawStatus === 'NEW' || rawStatus === 'TELECALLER_PENDING' || rawStatus === 'PENDING') {
                return isLeadViewed ? 'TELECALLER_PENDING' : 'NEW_LEAD';
            }
            return rawStatus;
        })(),
        telecaller_stage: (lead.is_viewed === 1 || lead.is_viewed === true || lead.is_viewed === '1' || lead.viewed_at) ? 'IN_PROGRESS' : 'PENDING',
        receivedOn: lead.receivedOn,
        appliedOn: lead.appliedOn,
        team_leader_id: lead.team_leader_id || null,
        team_leader_name: lead.team_leader_name || null,
        teamLeaderId: lead.team_leader_id || null,
        teamLeaderName: lead.team_leader_name || null,
        telecaller_id: lead.telecaller_id || lead.assigned_to,
        telecallerId: lead.telecaller_id || lead.assigned_to,
        team_member_id: lead.team_member_id || null,
        created_by_user_id: lead.created_by_user_id || null,
        assigned_to: lead.assigned_to || lead.telecaller_id || null,
        assigned_agent_name: (lead.officers?.rm && lead.officers.rm !== 'Unassigned') ? lead.officers.rm : ((lead.rm_name && lead.rm_name !== 'Unassigned') ? lead.rm_name : ((lead.assigned_agent_name && !/^\d+$/.test(String(lead.assigned_agent_name))) ? lead.assigned_agent_name : 'Unassigned')),
        rm: (lead.officers?.rm && lead.officers.rm !== 'Unassigned') ? lead.officers.rm : ((lead.rm_name && lead.rm_name !== 'Unassigned') ? lead.rm_name : ((lead.assigned_agent_name && !/^\d+$/.test(String(lead.assigned_agent_name))) ? lead.assigned_agent_name : 'Unassigned')),
        rm_name: (lead.officers?.rm && lead.officers.rm !== 'Unassigned') ? lead.officers.rm : ((lead.rm_name && lead.rm_name !== 'Unassigned') ? lead.rm_name : ((lead.assigned_agent_name && !/^\d+$/.test(String(lead.assigned_agent_name))) ? lead.assigned_agent_name : 'Unassigned')),
        rmName: (lead.officers?.rm && lead.officers.rm !== 'Unassigned') ? lead.officers.rm : ((lead.rm_name && lead.rm_name !== 'Unassigned') ? lead.rm_name : ((lead.assigned_agent_name && !/^\d+$/.test(String(lead.assigned_agent_name))) ? lead.assigned_agent_name : 'Unassigned')),
        assignedTo: (lead.officers?.rm && lead.officers.rm !== 'Unassigned') ? lead.officers.rm : ((lead.rm_name && lead.rm_name !== 'Unassigned') ? lead.rm_name : ((lead.assigned_agent_name && !/^\d+$/.test(String(lead.assigned_agent_name))) ? lead.assigned_agent_name : 'Unassigned')),

        // Custody Desk Officers (Credit, FCU, Accounts, Collection)
        credit_officer_name: lead.credit_officer_name || lead.officers?.credit || (lead.reviewed_by ? String(lead.reviewed_by).replace(/^Credit Manager:\s*/i, '').trim() : null) || 'Unassigned',
        credit_assigned_to: lead.credit_assigned_to || lead.credit_manager_id || null,
        credit_manager_id: lead.credit_manager_id || lead.credit_assigned_to || null,
        creditAssignedTo: lead.credit_assigned_to || lead.credit_manager_id || null,
        creditManagerId: lead.credit_manager_id || lead.credit_assigned_to || null,
        credit_assigned_name: lead.credit_officer_name || lead.officers?.credit || null,
        reviewed_by: lead.reviewed_by || null,

        fcu_officer_name: lead.fcu_officer_name || lead.officers?.fcu || lead.FC_agent || 'Unassigned',
        fi_assigned_to: lead.fi_assigned_to || null,
        fiAssignedTo: lead.fi_assigned_to || null,
        fi_assigned_name: lead.fcu_officer_name || lead.officers?.fcu || null,
        FC_agent: lead.FC_agent || null,

        accounts_officer_name: lead.accounts_officer_name || lead.officers?.accounts || 'Pending Disbursal',
        collection_officer_name: lead.collection_officer_name || lead.officers?.collection || lead.collection_agent || 'Unassigned',
        collection_agent: lead.collection_agent || null,
        collection_agent_id: lead.collection_agent_id || null,

        officers: lead.officers || {
            rm: (lead.rm_name && lead.rm_name !== 'Unassigned') ? lead.rm_name : ((lead.assigned_agent_name && !/^\d+$/.test(String(lead.assigned_agent_name))) ? lead.assigned_agent_name : 'Unassigned'),
            credit: lead.credit_officer_name || (lead.reviewed_by ? String(lead.reviewed_by).replace(/^Credit Manager:\s*/i, '').trim() : null) || 'Unassigned',
            fcu: lead.fcu_officer_name || lead.FC_agent || 'Unassigned',
            accounts: lead.accounts_officer_name || 'Pending Disbursal',
            collection: lead.collection_officer_name || lead.collection_agent || 'Unassigned'
        },
        deviceModel: lead.device_model || null,
        deviceType: lead.device_type || null,
        browser: lead.browser || null,
        ipAddress: lead.ip_address || '',
        device_model: lead.device_model || null,
        device_type: lead.device_type || null,
        user_agent: lead.user_agent || '',
        application_notes: lead.application_notes || [],
        rejection_reason: lead.rejection_reason || null,
        rejectionReason: lead.rejection_reason || null,
        rejected_by: lead.rejected_by || null,
        rejected_at: lead.rejected_at || null,
        rejectedAt: lead.rejected_at || null,
        rejection: (lead.rejection_reason || lead.rejected_at || String(lead.status || '').toUpperCase().includes('REJECT') || String(lead.lead_status || '').toUpperCase().includes('REJECT') || String(lead.application_status || '').toUpperCase().includes('REJECT') || String(lead.stage || '').toUpperCase().includes('REJECT')) ? {
            reasons: lead.rejection_reason ? [lead.rejection_reason] : ['Rejected by Telecaller'],
            remarks: lead.rejection_reason || lead.notes || '',
            fraudStatus: lead.fraud_status || null,
            isPermanentBan: Boolean(lead.fraud_status === 'REPORT_FRAUD' || lead.is_permanent_ban),
            canReapplyAfter: lead.can_reapply_after || null,
            rejectedAt: lead.rejected_at || null,
            rejectedBy: lead.rejected_by || null
        } : null,
        fraudStatus: lead.fraud_status || null,
        isPermanentBan: Boolean(lead.fraud_status === 'REPORT_FRAUD' || lead.is_permanent_ban),
        canReapplyAfter: lead.can_reapply_after || null,
        cibil_score: (lead.cibil_score !== undefined && lead.cibil_score !== null) ? Number(lead.cibil_score) : null,
        cibil_pdf_url: sanitizeBureauPdfUrl(lead.cibil_pdf_url || lead.report_url || null, lead.id || lead.lead_id),
        report_url: sanitizeBureauPdfUrl(lead.report_url || lead.cibil_pdf_url || null, lead.id || lead.lead_id),
        crif_score: (lead.crif_score !== undefined && lead.crif_score !== null) ? Number(lead.crif_score) : null,
        crif_pdf_url: lead.crif_pdf_url || null,
        crif_report_date: lead.crif_report_date || null,
        crif_total_accounts: lead.crif_total_accounts || 0,
        crif_active_accounts: lead.crif_active_accounts || 0,
        crif_data: safeJsonParse(lead.crif_data),
        experian_score: (lead.experian_score !== undefined && lead.experian_score !== null) ? Number(lead.experian_score) : null,
        experian_pdf_url: lead.experian_pdf_url || null,
        experian_report_date: lead.experian_report_date || null,
        experian_total_accounts: lead.experian_total_accounts || 0,
        experian_active_accounts: lead.experian_active_accounts || 0,
        experian_data: safeJsonParse(lead.experian_data),
        crd_api_response: (() => {
            const directCrd = safeJsonParse(lead.crd_api_response);
            if (isTransUnionRawPayload(directCrd)) return directCrd;
            const rawRep = safeJsonParse(lead.report_data);
            return isTransUnionRawPayload(rawRep) ? rawRep : null;
        })(),
        ai_summary: lead.ai_summary || null,
        ai_key_factors: lead.ai_key_factors || null,
        ai_dpd_analysis: lead.ai_dpd_analysis || null,
        ai_active_loans: lead.ai_active_loans ? (typeof lead.ai_active_loans === 'string' ? JSON.parse(lead.ai_active_loans) : lead.ai_active_loans) : [],
        ai_closed_loans: lead.ai_closed_loans ? (typeof lead.ai_closed_loans === 'string' ? JSON.parse(lead.ai_closed_loans) : lead.ai_closed_loans) : [],
        ai_score_interpretation: lead.ai_score_interpretation || null,
        ai_score_date: lead.ai_score_date || null,
        ai_risk_flag: lead.ai_risk_flag || null,
        ekyc: {
            pan: (() => {
                let parsedPan = null;
                if (lead.pan_data) {
                    try {
                        parsedPan = typeof lead.pan_data === 'string' ? JSON.parse(lead.pan_data) : lead.pan_data;
                    } catch {}
                }
                const panRawObj = parsedPan?.data || parsedPan?.result || parsedPan?.rawApiResponse?.data || parsedPan || {};
                const panNumber = (lead.pan_number && String(lead.pan_number).trim()) || (lead.pan && String(lead.pan).trim()) || panRawObj.pan || panRawObj.pan_number || panRawObj.panNumber || panRawObj.pan_no || panRawObj.id_number || null;
                const panName = panRawObj.fullname || panRawObj.name || panRawObj.full_name || panRawObj.pan_name || panRawObj.fullName || (panRawObj.first_name ? `${panRawObj.first_name} ${panRawObj.last_name || ''}`.trim() : '') || lead.name || null;
                const panStatus = panRawObj.pan_status || panRawObj.status || (panNumber ? 'Active and operative' : null);
                const panAllotmentDate = panRawObj.pan_allotment_date || panRawObj.allotment_date || panRawObj.issue_date || panRawObj.pan_issue_date || panRawObj.date_of_issue || null;
                const aadhaarLinked = panRawObj.aadhaar_linked !== undefined ? (typeof panRawObj.aadhaar_linked === 'boolean' ? panRawObj.aadhaar_linked : (String(panRawObj.aadhaar_linked).toLowerCase() === 'true' || String(panRawObj.aadhaar_linked).toLowerCase() === 'y')) : (panRawObj.is_aadhaar_linked !== undefined ? Boolean(panRawObj.is_aadhaar_linked) : null);
                const panDob = panRawObj.dob || panRawObj.date_of_birth || lead.dob || null;
                const panType = panRawObj.pan_type || panRawObj.category || panRawObj.type || null;
                const isSalaried = panRawObj.is_salaried || panRawObj.salaried_status || panRawObj.salaried || null;

                // Father's Name directly from PAN API JSON response ONLY (Strictly No Fallback)
                const rawPanFather = panRawObj.father_name || panRawObj.father_full_name || panRawObj.fatherName;
                const resolvedFatherName = (rawPanFather && typeof rawPanFather === 'string' && !['n/a', 'na', 'null', 'undefined', '—', '-', ''].includes(rawPanFather.trim().toLowerCase()))
                    ? rawPanFather.trim()
                    : null;

                // Registered Address Object
                let panAddress = null;
                if (panRawObj.address && typeof panRawObj.address === 'object') {
                    panAddress = panRawObj.address;
                } else if (panRawObj.building_name || panRawObj.locality || panRawObj.city || panRawObj.state || panRawObj.pincode || panRawObj.street_name) {
                    panAddress = {
                        building_name: panRawObj.building_name || null,
                        street_name: panRawObj.street_name || null,
                        locality: panRawObj.locality || null,
                        city: panRawObj.city || null,
                        state: panRawObj.state || null,
                        pincode: panRawObj.pincode || null
                    };
                }

                return {
                    number: panNumber,
                    pan: panNumber,
                    panNumber: panNumber,
                    name: panName,
                    fullname: panName,
                    fullName: panName,
                    dob: panDob,
                    gender: panRawObj.gender || lead.gender || null,
                    pan_status: panStatus,
                    panStatus: panStatus,
                    pan_allotment_date: panAllotmentDate,
                    panAllotmentDate: panAllotmentDate,
                    allotmentDate: panAllotmentDate,
                    aadhaar_linked: aadhaarLinked,
                    aadhaarLinked: aadhaarLinked,
                    pan_type: panType,
                    panType: panType,
                    category: panType,
                    father_name: resolvedFatherName,
                    fatherName: resolvedFatherName,
                    is_salaried: isSalaried,
                    isSalaried: isSalaried,
                    address: panAddress,
                    verified: Boolean(panNumber),
                    rawData: parsedPan
                };
            })(),
            aadhaar: (() => {
                let parsedAadhaar = null;
                if (lead.aadhaar_data) {
                    try {
                        parsedAadhaar = typeof lead.aadhaar_data === 'string' ? JSON.parse(lead.aadhaar_data) : lead.aadhaar_data;
                    } catch { }
                }
                const xmlData = parsedAadhaar?.aadhaar_xml_data || parsedAadhaar?.data?.aadhaar_xml_data || parsedAadhaar?.data || {};
                const digiMeta = parsedAadhaar?.digilocker_metadata || parsedAadhaar?.data?.digilocker_metadata || {};
                const rawAddrCandidate = xmlData.address || xmlData.split_address || digiMeta.address || digiMeta.split_address || parsedAadhaar?.split_address || parsedAadhaar?.address;
                const xmlAddr = rawAddrCandidate && typeof rawAddrCandidate === 'object' ? rawAddrCandidate : {};
                const assembledXmlAddr = [
                    xmlAddr.house || xmlAddr.house_no,
                    xmlAddr.street,
                    xmlAddr.landmark,
                    xmlAddr.loc || xmlAddr.locality,
                    xmlAddr.vtc,
                    xmlAddr.po || xmlAddr.post_office,
                    xmlAddr.subdist || xmlAddr.sub_district,
                    xmlAddr.dist || xmlAddr.district,
                    xmlAddr.state,
                    xmlData.zip || xmlAddr.pincode || xmlAddr.postal_code || xmlAddr.pc || digiMeta.pincode
                ].filter(Boolean).join(', ');
                const aadhaarFullAddress = (
                    xmlData.full_address ||
                    digiMeta.full_address ||
                    parsedAadhaar?.full_address ||
                    parsedAadhaar?.permanent_address ||
                    (typeof xmlData.address === 'string' ? xmlData.address : '') ||
                    (typeof digiMeta.address === 'string' ? digiMeta.address : '') ||
                    (typeof parsedAadhaar?.address === 'string' ? parsedAadhaar.address : '') ||
                    assembledXmlAddr
                ).trim();
                const parsedPinFromAddr = aadhaarFullAddress ? (aadhaarFullAddress.match(/\b(\d{6})\b\s*$/)?.[1] || aadhaarFullAddress.match(/\b(\d{6})\b/)?.[1] || '') : '';
                const parsedDistFromAddr = aadhaarFullAddress ? (aadhaarFullAddress.match(/\bDIST(?:RICT)?\s*[:\-]\s*([^,\-\d]+)/i)?.[1]?.trim() || '') : '';
                const parsedStateFromAddr = aadhaarFullAddress ? (aadhaarFullAddress.match(/,\s*([A-Za-z][A-Za-z\s&]+?)\s*(?:[-–,]\s*\d{6}\b|\b\d{6}\b)\s*$/)?.[1]?.trim() || '') : '';
                const aadhaarDistrict = xmlAddr.dist || xmlAddr.district || xmlAddr.city || xmlAddr.vtc || xmlData.dist || xmlData.district || digiMeta.district || parsedAadhaar?.district || parsedDistFromAddr || '';
                const aadhaarState = xmlAddr.state || xmlData.state || digiMeta.state || parsedAadhaar?.state || parsedStateFromAddr || '';
                const aadhaarPincode = xmlData.zip || xmlData.pincode || digiMeta.pincode || xmlAddr.pincode || xmlAddr.postal_code || xmlAddr.zip || xmlAddr.pc || parsedAadhaar?.pincode || parsedPinFromAddr || '';
                const rawUidaiPhotoCandidate = xmlData.profile_image || xmlData.photo || xmlData.image || digiMeta.image || digiMeta.photo || digiMeta.profile_image || parsedAadhaar?.profile_image || parsedAadhaar?.photo || parsedAadhaar?.image || lead.aadhaar_profile_image || lead.aadhaar_photo_url || null;
                const lowerPhotoCand = typeof rawUidaiPhotoCandidate === 'string' ? rawUidaiPhotoCandidate.toLowerCase() : '';
                const aadhaarPhoto = (rawUidaiPhotoCandidate && typeof rawUidaiPhotoCandidate === 'string' && !lowerPhotoCand.includes('front') && !lowerPhotoCand.includes('back') && !lowerPhotoCand.includes('card') && !lowerPhotoCand.endsWith('.pdf'))
                    ? rawUidaiPhotoCandidate
                    : null;
                const aadhaarVerifiedDate = xmlData.verified_on || xmlData.generated_date || xmlData.auth_date || digiMeta.verified_on || parsedAadhaar?.verified_at || parsedAadhaar?.timestamp || null;

                const rawNum = lead.aadhaar_number || lead.aadhaar_last4;
                const maskedNum = xmlData.masked_aadhaar || digiMeta.masked_aadhaar || (rawNum && String(rawNum).length === 12 ? `XXXX-XXXX-${String(rawNum).slice(-4)}` : (rawNum ? `XXXX-XXXX-${String(rawNum).slice(-4)}` : null));

                return {
                    number: maskedNum || lead.aadhaar_number || lead.aadhaar_last4,
                    masked_aadhaar: maskedNum,
                    name: xmlData.full_name || xmlData.name || digiMeta.name || lead.aadhaar_name || lead.name,
                    careOf: xmlData.care_of || digiMeta.care_of || lead.care_of,
                    dob: xmlData.dob || digiMeta.dob || lead.dob || (lead.date_of_birth ? new Date(lead.date_of_birth).toLocaleDateString('en-IN') : null),
                    gender: xmlData.gender || digiMeta.gender || lead.gender,
                    address: aadhaarFullAddress || '—',
                    full_address: aadhaarFullAddress || '—',
                    district: aadhaarDistrict || '—',
                    state: aadhaarState || '—',
                    pincode: aadhaarPincode || '—',
                    residence_type: 'Residential',
                    address_type: 'Residential',
                    verified: Boolean(lead.aadhaar_number || lead.aadhaar_last4 || lead.aadhaar_data || lead.aadhaar_name),
                    verifiedOn: aadhaarVerifiedDate || (lead.aadhaar_number ? 'Verified Record' : '—'),
                    profileImage: aadhaarPhoto,
                    profile_image: aadhaarPhoto,
                    image: aadhaarPhoto,
                    photo: aadhaarPhoto,
                    rawData: parsedAadhaar
                };
            })(),
            uan: (() => {
                const parsedUan = lead.uan_data ? (() => { try { return typeof lead.uan_data === 'string' ? JSON.parse(lead.uan_data) : lead.uan_data; } catch { return null; } })() : null;
                const uanDataNode = parsedUan?.data || parsedUan?.result || parsedUan || {};
                const summaryNode = uanDataNode?.summary || {};
                const recentEmp = summaryNode?.recent_employer_data || {};
                const allUanDetails = uanDataNode?.uan_details || {};
                const targetUan = lead.uan || Object.keys(allUanDetails)[0] || (Array.isArray(uanDataNode.uan) ? uanDataNode.uan[0] : null);
                const firstUanDetail = (targetUan && allUanDetails[targetUan]) ? allUanDetails[targetUan] : (Object.values(allUanDetails)[0] || {});
                const basicDetails = firstUanDetail?.basic_details || {};
                const empDetails = firstUanDetail?.employment_details || {};

                const employerName = recentEmp.establishment_name || empDetails.establishment_name || lead.company_name || lead.employer_name;
                const nameInUan = basicDetails.name || lead.name;
                const mobileInUan = basicDetails.mobile || lead.mobile;
                const genderInUan = basicDetails.gender || lead.gender;
                const dobInUan = basicDetails.date_of_birth || lead.dob;
                const aadhaarVerStatus = basicDetails.aadhaar_verification_status !== undefined ? (basicDetails.aadhaar_verification_status ? 'Verified' : 'Unverified') : (lead.aadhaar_number ? 'Verified' : '—');
                const uanCount = summaryNode.uan_count !== undefined ? summaryNode.uan_count : (Array.isArray(uanDataNode.uan) ? uanDataNode.uan.length : 1);
                const isEmployed = summaryNode.is_employed !== undefined ? summaryNode.is_employed : (recentEmp.date_of_exit ? false : true);
                const joinedOn = recentEmp.date_of_joining || empDetails.date_of_joining || lead.employed_since || '—';
                const dateOfExit = recentEmp.date_of_exit || empDetails.date_of_exit || '—';
                const dateOfExitMarked = summaryNode.date_of_exit_marked !== undefined ? summaryNode.date_of_exit_marked : (dateOfExit !== '—');
                const memberId = recentEmp.member_id || empDetails.member_id || '—';
                const establishmentId = recentEmp.establishment_id || empDetails.establishment_id || '—';
                const leaveReason = recentEmp.leave_reason || empDetails.leave_reason || '—';
                const officeLocation = recentEmp.establishment_address || empDetails.establishment_address || lead.city || '—';

                return {
                    number: lead.uan || targetUan,
                    employer: employerName || '—',
                    employmentType: uanDataNode.employment_type || empDetails.employment_type || lead.employment_type || 'Salaried',
                    designation: empDetails.designation || recentEmp.designation || lead.designation || 'Software Engineer',
                    nameInUan: nameInUan || '—',
                    mobileInUan: mobileInUan || '—',
                    gender: genderInUan ? String(genderInUan).toUpperCase() : '—',
                    dateOfBirth: dobInUan || '—',
                    aadhaarVerificationStatus: aadhaarVerStatus,
                    uanCount: uanCount,
                    isEmployed: Boolean(isEmployed),
                    joinedOn: joinedOn,
                    dateOfExit: dateOfExit,
                    dateOfExitMarked: Boolean(dateOfExitMarked),
                    officeLocation: officeLocation,
                    employeeStatus: isEmployed ? 'Active' : 'Exited',
                    memberId: memberId,
                    establishmentId: establishmentId,
                    leaveReason: leaveReason,
                    previousEmployer: recentEmp.previous_employer || empDetails.previous_employer || '—',
                    verified: Boolean(lead.uan || targetUan),
                    verifiedOn: summaryNode.verified_on || uanDataNode.verified_on || (lead.updated_at ? new Date(lead.updated_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'),
                    rawData: parsedUan
                };
            })(),
            selfie: lead.selfie_url || lead.selfie_path,
            faceMatchScore: (lead.face_match_score !== undefined && lead.face_match_score !== null) ? Number(lead.face_match_score) : null,
            faceMatchStatus: lead.face_match_status || null,
            faceMatchConfidence: lead.face_match_confidence || null,
            faceMatchDetails: lead.face_match_details ? (() => { try { return typeof lead.face_match_details === 'string' ? JSON.parse(lead.face_match_details) : lead.face_match_details; } catch { return null; } })() : null
        },
        banking: {
            bankName: lead.bank_name,
            accountNumber: lead.account_number,
            account: lead.account_number,
            ifsc: lead.ifsc_code,
            branch: lead.branch_name,
            verifiedName: lead.account_holder_name || lead.name,
            accountType: lead.account_type || 'Savings',
            verified: Boolean(lead.bank_verified === 1 || lead.bank_verified === true || (lead.account_number && lead.ifsc_code)),
            status: Boolean(lead.bank_verified === 1 || lead.bank_verified === true || (lead.account_number && lead.ifsc_code)) ? 'Verified' : 'Pending',
            verificationStatus: Boolean(lead.bank_verified === 1 || lead.bank_verified === true || (lead.account_number && lead.ifsc_code)) ? 'Verified' : 'Pending'
        },
        employment: {
            companyName: lead.company_name || lead.employer_name,
            employerName: lead.company_name || lead.employer_name,
            employmentType: lead.employment_type || '—',
            companyType: lead.company_type,
            industry: lead.industry,
            designation: lead.designation,
            officialEmail: lead.official_email,
            corporateEmail: lead.official_email,
            salaryDate: lead.salary_date,
            salaryMode: lead.salary_mode,
            monthlyIncome: Number(lead.monthly_income) || 0,
            workAddress: lead.work_address || lead.office_address || '',
            work_address: lead.work_address || lead.office_address || '',
            workCity: lead.work_city || lead.office_city || '',
            work_city: lead.work_city || lead.office_city || '',
            workState: lead.work_state || lead.office_state || '',
            work_state: lead.work_state || lead.office_state || '',
            workPincode: lead.work_pincode || lead.office_pincode || '',
            work_pincode: lead.work_pincode || lead.office_pincode || '',
            officeAddress: lead.work_address || lead.office_address || '',
            officeCity: lead.work_city || lead.office_city || '',
            officeState: lead.work_state || lead.office_state || '',
            officePincode: lead.work_pincode || lead.office_pincode || ''
        },
        personal: {
            firstName: lead.first_name || lead.name?.split(' ')[0] || 'Applicant',
            lastName: lead.last_name || lead.name?.split(' ').slice(1).join(' ') || '',
            name: lead.name || 'Applicant',
            gender: lead.gender ? (String(lead.gender).toUpperCase() === 'M' || String(lead.gender).toUpperCase() === 'MALE' ? 'Male' : String(lead.gender).toUpperCase() === 'F' || String(lead.gender).toUpperCase() === 'FEMALE' ? 'Female' : String(lead.gender)) : 'Male',
            dob: lead.dob,
            date_of_birth: lead.date_of_birth ? (lead.date_of_birth instanceof Date ? lead.date_of_birth.toISOString().split('T')[0] : String(lead.date_of_birth).split('T')[0]) : lead.dob,
            fatherName: lead.father_name,
            father_name: lead.father_name,
            motherName: lead.mother_name,
            mother_name: lead.mother_name,
            maritalStatus: lead.marital_status || 'Single',
            marital_status: lead.marital_status || 'Single',
            religion: lead.religion || 'Hindu',
            education: lead.education,
            qualification: lead.education,
            residenceType: lead.residence_type,
            residence_type: lead.residence_type,
            residenceSince: lead.residence_since,
            residence_since: lead.residence_since,
            address: lead.address || lead.current_address,
            current_address: lead.current_address || lead.address,
            city: lead.city,
            state: lead.state || 'Delhi',
            pincode: lead.pincode,
            email: lead.email,
            mobile: lead.mobile,
            alternateMobile: lead.alternate_mobile
        }
    };
}

/**
 * 1. Get All Leads for Telecaller CRM
 */
const getLeads = async (req, res) => {
    try {
        const telecaller = req.telecaller || {};
        const role = String(telecaller.role || '').toLowerCase();
        const email = String(telecaller.email || '').toLowerCase();
        const isAdmin = role === 'admin' || role === 'superadmin' || email === 'admin@friendlysalary.com';

        const rawLeads = await TelecallerLeadModel_1.TelecallerLeadModel.getLeads(telecaller, null, isAdmin);
        const leads = rawLeads.map(formatSingleLead);

        // Enrich all leads with credit_report_details in batch (strictly scoped by lead_id and real user_id)
        try {
            if (leads && leads.length > 0) {
                const leadIds = [...new Set(leads.map(l => toPositiveInt(l.id || l.lead_id)).filter(Boolean))];
                const userIds = [...new Set(leads.map(l => toPositiveInt(l.actual_user_id)).filter(Boolean))];

                const whereParts = [];
                const queryParams = [];
                if (leadIds.length > 0) {
                    whereParts.push(`lead_id IN (${leadIds.map(() => '?').join(',')})`);
                    queryParams.push(...leadIds);
                }
                if (userIds.length > 0) {
                    whereParts.push(`user_id IN (${userIds.map(() => '?').join(',')})`);
                    queryParams.push(...userIds);
                }

                if (whereParts.length > 0) {
                    const db = require('../../config/db').default;
                    const [allCreditDetails] = await db.query(
                        `SELECT id, lead_id, user_id, bureau, cibil_score, score, crif_score, experian_score,
                                cibil_pdf_url, report_url, report_pdf_path, crif_pdf_url, experian_pdf_url,
                                crif_report_date, experian_report_date, crif_total_accounts, crif_active_accounts,
                                experian_total_accounts, experian_active_accounts,
                                ai_score_interpretation, ai_score_date, ai_risk_flag, updated_at
                         FROM credit_report_details
                         WHERE ${whereParts.join(' OR ')}
                         ORDER BY (cibil_score IS NOT NULL OR crif_score IS NOT NULL OR experian_score IS NOT NULL OR cibil_pdf_url IS NOT NULL OR crif_pdf_url IS NOT NULL OR report_url IS NOT NULL) DESC, updated_at DESC, id DESC`,
                        queryParams
                    );
                    if (allCreditDetails && allCreditDetails.length > 0) {
                        const crByExactPair = new Map();
                        const crByLeadOnly = new Map();
                        const crByUserId = new Map();
                        for (const cr of allCreditDetails) {
                            const rUid = toPositiveInt(cr.user_id);
                            const rLid = toPositiveInt(cr.lead_id);
                            if (rUid && rLid && !crByExactPair.has(`${rUid}:${rLid}`)) {
                                crByExactPair.set(`${rUid}:${rLid}`, cr);
                            }
                            if (rLid && !rUid && !crByLeadOnly.has(rLid)) {
                                crByLeadOnly.set(rLid, cr);
                            }
                            if (rUid && !crByUserId.has(rUid)) {
                                crByUserId.set(rUid, cr);
                            }
                        }
                        for (const lead of leads) {
                            const lId = toPositiveInt(lead.id || lead.lead_id);
                            const lUid = toPositiveInt(lead.actual_user_id);
                            let cr = null;
                            if (lUid && lId && crByExactPair.has(`${lUid}:${lId}`)) {
                                cr = crByExactPair.get(`${lUid}:${lId}`);
                            } else if (lId && !lUid && crByLeadOnly.has(lId)) {
                                cr = crByLeadOnly.get(lId);
                            } else if (lUid && crByUserId.has(lUid)) {
                                const cand = crByUserId.get(lUid);
                                if (isCreditReportRowValidForLead(cand, lead)) {
                                    cr = cand;
                                }
                            } else if (lId && crByLeadOnly.has(lId)) {
                                const cand = crByLeadOnly.get(lId);
                                if (isCreditReportRowValidForLead(cand, lead)) {
                                    cr = cand;
                                }
                            }
                            if (cr) {
                                const crBureau = String(cr.bureau || '').toUpperCase();
                                lead.cibil_score = resolveStrictCibilScoreFromRow(cr, lead.cibil_score, lead.crd_api_response);
                                const rawCibilPdf = cr.cibil_pdf_url || (!crBureau.includes('CRIF') && !crBureau.includes('EXPERIAN') ? (cr.report_pdf_path || cr.report_url) : null) || lead.cibil_pdf_url;
                                const cleanCibilPdf = (lead.cibil_score !== null || isTransUnionRawPayload(lead.crd_api_response) || cr.cibil_pdf_url)
                                    ? sanitizeBureauPdfUrl(rawCibilPdf, lead.id || lead.lead_id)
                                    : null;
                                lead.cibil_pdf_url = cleanCibilPdf;
                                lead.report_url = cleanCibilPdf;
                                lead.crif_score = cr.crif_score ?? lead.crif_score;
                                lead.crif_pdf_url = cr.crif_pdf_url || lead.crif_pdf_url;
                                lead.crif_report_date = cr.crif_report_date || lead.crif_report_date;
                                lead.crif_total_accounts = cr.crif_total_accounts || lead.crif_total_accounts;
                                lead.crif_active_accounts = cr.crif_active_accounts || lead.crif_active_accounts;
                                lead.crif_data = safeJsonParse(cr.crif_data) || lead.crif_data;
                                lead.experian_score = cr.experian_score ?? lead.experian_score;
                                lead.experian_pdf_url = cr.experian_pdf_url || lead.experian_pdf_url;
                                lead.experian_report_date = cr.experian_report_date || lead.experian_report_date;
                                lead.experian_total_accounts = cr.experian_total_accounts || lead.experian_total_accounts;
                                lead.experian_active_accounts = cr.experian_active_accounts || lead.experian_active_accounts;
                                lead.experian_data = safeJsonParse(cr.experian_data) || lead.experian_data;
                                lead.ai_summary = cr.ai_summary || lead.ai_summary;
                                lead.ai_key_factors = cr.ai_key_factors || lead.ai_key_factors;
                                lead.ai_dpd_analysis = cr.ai_dpd_analysis || lead.ai_dpd_analysis;
                                lead.ai_active_loans = cr.ai_active_loans ? (typeof cr.ai_active_loans === 'string' ? JSON.parse(cr.ai_active_loans) : cr.ai_active_loans) : lead.ai_active_loans;
                                lead.ai_closed_loans = cr.ai_closed_loans ? (typeof cr.ai_closed_loans === 'string' ? JSON.parse(cr.ai_closed_loans) : cr.ai_closed_loans) : lead.ai_closed_loans;
                                lead.ai_score_interpretation = cr.ai_score_interpretation || lead.ai_score_interpretation;
                                lead.ai_score_date = cr.ai_score_date || lead.ai_score_date;
                                lead.ai_risk_flag = cr.ai_risk_flag || lead.ai_risk_flag;
                            }
                        }
                    }
                }
            }
        } catch (crErr) {
            console.warn('[getLeads] enrichment note:', crErr.message);
        }

        res.status(200).json({
            status: 'success',
            data: leads
        });
    } catch (error) {
        console.error('getLeads error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch leads' });
    }
};
exports.getLeads = getLeads;

/**
 * 2. Get Lead Details by ID
 */
const getLeadByIdHandler = async (req, res) => {
    try {
        const userId = req.params.userId || req.params.id;
        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);

        if (!lead) {
            res.status(404).json({ status: 'error', message: 'Lead not found' });
            return;
        }

        const formatted = formatSingleLead(lead);

        // Automatically mark lead as viewed in database (O(1) Primary Key Seek)
        try {
            const db = require('../../config/db').default;
            const targetLeadId = lead.id || lead.lead_id;
            if (targetLeadId) {
                await db.query(
                    'UPDATE leads SET is_viewed = 1, viewed_at = COALESCE(viewed_at, NOW()) WHERE id = ?',
                    [targetLeadId]
                );
            }
        } catch (vErr) {
            console.warn('[getLeadByIdHandler] mark viewed note:', vErr.message);
        }

        // Fetch credit report details enrichment from credit_report_details (strictly scoped)
        try {
            const db = require('../../config/db').default;
            const strictLeadId = toPositiveInt(lead.id);
            const strictUserId = toPositiveInt(lead.user_id || lead.customer_id);
            const cr = await findLatestCreditReportRow(db, {
                userId: strictUserId,
                leadId: strictLeadId,
                scorePrioritySql: '(cibil_score IS NOT NULL OR crif_score IS NOT NULL OR experian_score IS NOT NULL OR cibil_pdf_url IS NOT NULL OR crif_pdf_url IS NOT NULL OR report_url IS NOT NULL) DESC'
            });
            if (cr) {
                const crBureau = String(cr.bureau || '').toUpperCase();
                formatted.cibil_score = resolveStrictCibilScoreFromRow(cr, formatted.cibil_score, cr.report_data || lead.crd_api_response);
                const rawCibilPdf = cr.cibil_pdf_url || (!crBureau.includes('CRIF') && !crBureau.includes('EXPERIAN') ? (cr.report_pdf_path || cr.report_url) : null) || formatted.cibil_pdf_url;
                const cleanCibilPdf = (formatted.cibil_score !== null || isTransUnionRawPayload(cr.report_data) || isTransUnionRawPayload(lead.crd_api_response) || cr.cibil_pdf_url)
                    ? sanitizeBureauPdfUrl(rawCibilPdf, strictLeadId)
                    : null;
                formatted.cibil_pdf_url = cleanCibilPdf;
                formatted.report_url = cleanCibilPdf;
                formatted.crif_score = cr.crif_score ?? formatted.crif_score;
                formatted.crif_pdf_url = cr.crif_pdf_url || formatted.crif_pdf_url;
                formatted.crif_report_date = cr.crif_report_date || formatted.crif_report_date;
                formatted.crif_total_accounts = cr.crif_total_accounts || formatted.crif_total_accounts;
                formatted.crif_active_accounts = cr.crif_active_accounts || formatted.crif_active_accounts;
                formatted.crif_data = safeJsonParse(cr.crif_data) || formatted.crif_data;
                formatted.experian_score = cr.experian_score ?? formatted.experian_score;
                formatted.experian_pdf_url = cr.experian_pdf_url || formatted.experian_pdf_url;
                formatted.experian_report_date = cr.experian_report_date || formatted.experian_report_date;
                formatted.experian_total_accounts = cr.experian_total_accounts || formatted.experian_total_accounts;
                formatted.experian_active_accounts = cr.experian_active_accounts || formatted.experian_active_accounts;
                formatted.experian_data = safeJsonParse(cr.experian_data) || formatted.experian_data;
                formatted.ai_summary = cr.ai_summary || formatted.ai_summary;
                formatted.ai_key_factors = cr.ai_key_factors || formatted.ai_key_factors;
                formatted.ai_dpd_analysis = cr.ai_dpd_analysis || formatted.ai_dpd_analysis;
                formatted.ai_active_loans = cr.ai_active_loans ? (typeof cr.ai_active_loans === 'string' ? JSON.parse(cr.ai_active_loans) : cr.ai_active_loans) : formatted.ai_active_loans;
                formatted.ai_closed_loans = cr.ai_closed_loans ? (typeof cr.ai_closed_loans === 'string' ? JSON.parse(cr.ai_closed_loans) : cr.ai_closed_loans) : formatted.ai_closed_loans;
                formatted.ai_score_interpretation = cr.ai_score_interpretation || formatted.ai_score_interpretation;
                formatted.ai_score_date = cr.ai_score_date || formatted.ai_score_date;
                formatted.ai_risk_flag = cr.ai_risk_flag || formatted.ai_risk_flag;
                formatted.total_accounts = cr.total_accounts ?? formatted.total_accounts;
                formatted.active_accounts = cr.active_accounts ?? formatted.active_accounts;
                formatted.closed_accounts = cr.closed_accounts ?? formatted.closed_accounts;
                formatted.total_enquiries = cr.total_enquiries ?? formatted.total_enquiries;
                formatted.report_data = cr.report_data || formatted.report_data;
                const parsedLeadCrd = safeJsonParse(lead.crd_api_response);
                const parsedCrReportData = safeJsonParse(cr.report_data);
                if (isTransUnionRawPayload(parsedLeadCrd)) {
                    formatted.crd_api_response = parsedLeadCrd;
                } else if (isTransUnionRawPayload(parsedCrReportData)) {
                    formatted.crd_api_response = parsedCrReportData;
                }
            }
        } catch (crErr) {
            console.warn('[getLeadByIdHandler] credit_report_details error:', crErr.message);
        }

        // Fetch documents from cPanel storage & customer_documents table (never pass lead.id as userId)
        const targetCustId = toPositiveInt(lead.user_id || lead.customer_id);
        const targetLeadNumber = lead.lead_number || lead.leadId || lead.id;
        const docs = await DocumentModel_1.DocumentModel.getDocuments(targetCustId || '', targetLeadNumber);
        formatted.documents = docs;
        formatted.customer_documents = docs;

        // Only enrich aadhaar profile photo if it was saved from UIDAI Aadhaar JSON (doc_type: AADHAAR_PHOTO / Aadhar UIDAI Selfie)
        const uidaiPhotoDoc = (docs || []).find(d => {
            const dt = String(d.doc_type || d.type || d.document_type || d.name || d.fileName || '').toUpperCase();
            const fp = String(d.filePath || d.file_path || d.path || d.url || '').toUpperCase();
            const ub = String(d.uploadedBy || d.uploaded_by || '').toUpperCase();
            const combined = `${dt} ${fp}`;
            if (combined.includes('FRONT') || combined.includes('BACK') || combined.includes('CARD') || combined.endsWith('.PDF')) return false;
            return dt === 'AADHAAR_PHOTO' || dt === 'AADHAAR PHOTO' || dt === 'AADHAR UIDAI SELFIE' || dt === 'AADHAAR PHOTO (UIDAI)' || ub === 'UIDAI';
        });

        if (uidaiPhotoDoc) {
            const aadhaarFilePath = uidaiPhotoDoc.filePath || uidaiPhotoDoc.file_path || uidaiPhotoDoc.path || uidaiPhotoDoc.url;
            const fpLower = String(aadhaarFilePath || '').toLowerCase();
            if (aadhaarFilePath && !fpLower.includes('front') && !fpLower.includes('back') && !fpLower.includes('card') && !fpLower.endsWith('.pdf')) {
                formatted.aadhaar_photo_url = formatted.aadhaar_photo_url || aadhaarFilePath;
                formatted.aadhaar_profile_image = formatted.aadhaar_profile_image || aadhaarFilePath;
                if (formatted.ekyc && formatted.ekyc.aadhaar) {
                    formatted.ekyc.aadhaar.profileImage = formatted.ekyc.aadhaar.profileImage || aadhaarFilePath;
                    formatted.ekyc.aadhaar.profile_image = formatted.ekyc.aadhaar.profile_image || aadhaarFilePath;
                    formatted.ekyc.aadhaar.image = formatted.ekyc.aadhaar.image || aadhaarFilePath;
                    formatted.ekyc.aadhaar.photo = formatted.ekyc.aadhaar.photo || aadhaarFilePath;
                    if (!formatted.ekyc.aadhaar.verified && aadhaarFilePath) {
                        formatted.ekyc.aadhaar.verified = true;
                    }
                }
            }
        }

        const selfieDoc = (docs || []).find(d => {
            const dt = String(d.doc_type || d.type || d.document_type || d.name || d.fileName || '').toUpperCase();
            return dt.includes('SELFIE') || dt.includes('PHOTO') || dt.includes('LIVE_PHOTO');
        });
        if (selfieDoc) {
            const selfieFilePath = selfieDoc.filePath || selfieDoc.file_path || selfieDoc.path || selfieDoc.url;
            formatted.selfie_url = formatted.selfie_url || selfieFilePath;
            formatted.selfie_path = formatted.selfie_path || selfieFilePath;
            if (formatted.ekyc) {
                formatted.ekyc.selfie = formatted.ekyc.selfie || selfieFilePath;
            }
        }

        // Strictly match ONLY TransUnion/CIBIL documents (never CRIF/Experian or synthetic URL fallback)
        const cibilDoc = (docs || []).find(d => {
            const dt = String(d.doc_type || d.type || d.document_type || d.name || d.fileName || '').toLowerCase();
            if (dt.includes('crif') || dt.includes('experian')) return false;
            return dt.includes('cibil') || dt.includes('transunion');
        });
        if (cibilDoc && (cibilDoc.url || cibilDoc.path || cibilDoc.filePath || cibilDoc.file_path)) {
            const docUrl = cibilDoc.url || cibilDoc.path || cibilDoc.filePath || cibilDoc.file_path;
            formatted.cibil_pdf_url = docUrl;
            formatted.report_url = docUrl;
        } else if (!formatted.cibil_score && !isTransUnionRawPayload(formatted.crd_api_response)) {
            formatted.cibil_pdf_url = null;
            formatted.report_url = null;
        }

        // Auto-fetch of Mobile Intelligence MUST ONLY happen during onboarding (2 refs) or when a telecaller adds a reference.
        // Never auto-fetch on lead open/refresh. Instead, attach persistent per-reference 1-time manual attempt lock flags.
        try {
            if (Array.isArray(formatted.references) && formatted.references.length > 0) {
                const db = require('../../config/db').default;
                const lid = extractNumericLeadId(lead.id || formatted.id) || lead.customer_id || lead.user_id || 0;
                const attemptKeys = [];
                for (const r of formatted.references) {
                    const cleanMob = String(r.mobile || r.mobile_number || r.phone || '').replace(/\D/g, '').slice(-10);
                    if (cleanMob && /^[6-9]\d{9}$/.test(cleanMob)) {
                        attemptKeys.push(`TELECALLER_REF_ATTEMPT:${lid}:${cleanMob}`);
                    }
                }
                const attemptedKeySet = new Set();
                if (attemptKeys.length > 0) {
                    const placeholders = attemptKeys.map(() => '?').join(',');
                    const [attRows] = await db.query(
                        `SELECT cache_key FROM api_lookup_cache WHERE cache_key IN (${placeholders}) AND expires_at > NOW()`,
                        attemptKeys
                    );
                    for (const row of (attRows || [])) {
                        if (row?.cache_key) attemptedKeySet.add(row.cache_key);
                    }
                }
                formatted.references = formatted.references.map((r) => {
                    const cleanMob = String(r.mobile || r.mobile_number || r.phone || '').replace(/\D/g, '').slice(-10);
                    const attKey = cleanMob ? `TELECALLER_REF_ATTEMPT:${lid}:${cleanMob}` : '';
                    const st = String(r.status || '').toUpperCase();
                    let hasCompletedNonErrorApi = false;
                    if (r.api_response) {
                        try {
                            const pApi = typeof r.api_response === 'string' ? JSON.parse(r.api_response) : r.api_response;
                            hasCompletedNonErrorApi = Boolean(
                                pApi &&
                                !pApi.isError &&
                                !pApi.isServiceDown &&
                                pApi.status !== 'error' &&
                                pApi.status !== false &&
                                !(pApi.http_response_code && Number(pApi.http_response_code) >= 400)
                            );
                        } catch (_) {}
                    }
                    const isLocked = Boolean(
                        (attKey && attemptedKeySet.has(attKey)) ||
                        ['VERIFIED', 'FAILED', 'LOCKED', 'ATTEMPTED', 'NOT_FOUND'].includes(st) ||
                        hasCompletedNonErrorApi
                    );
                    return {
                        ...r,
                        prefill_attempted: isLocked
                    };
                });
            }
        } catch (refLockErr) {
            console.warn('[getLeadByIdHandler] Reference attempt lock hydration warning:', refLockErr?.message);
        }

        // Enrich rejection & fraud status from rejected_loans table if present
        try {
            const db = require('../../config/db').default;
            const customerId = lead.customer_id || lead.user_id || lead.id;
            const [rejRows] = await db.query(
                'SELECT * FROM rejected_loans WHERE user_id = ? OR application_id = ? ORDER BY id DESC LIMIT 1',
                [customerId, lead.application_id || 0]
            );
            if (rejRows && rejRows.length > 0) {
                const rej = rejRows[0];
                let reasons = [];
                try {
                    reasons = typeof rej.rejection_reasons === 'string' ? JSON.parse(rej.rejection_reasons) : (rej.rejection_reasons || []);
                } catch {
                    reasons = [String(rej.rejection_reasons)];
                }
                formatted.rejection = {
                    reasons: Array.isArray(reasons) ? reasons : [String(reasons)],
                    remarks: rej.remarks || lead.rejection_reason || '',
                    fraudStatus: rej.fraud_status || (rej.is_permanent_ban ? 'REPORT_FRAUD' : null),
                    isPermanentBan: Boolean(rej.is_permanent_ban === 1 || rej.fraud_status === 'REPORT_FRAUD'),
                    canReapplyAfter: rej.can_reapply_after ? new Date(rej.can_reapply_after).toISOString() : null,
                    rejectedAt: rej.created_at || lead.rejected_at || null
                };
                formatted.fraudStatus = formatted.rejection.fraudStatus;
                formatted.isPermanentBan = formatted.rejection.isPermanentBan;
                formatted.canReapplyAfter = formatted.rejection.canReapplyAfter;
            }
        } catch (rejErr) {
            console.warn('[getLeadByIdHandler] rejected_loans enrichment notice:', rejErr.message);
        }

        // Build persistent 1-attempt bureau lock flags so UI disables buttons even after reload or failure/pending
        const MAX_BUREAU_PULLS = 2;
        const bureauAttempts = {
            crif: { attempted: false, attemptsUsed: 0, maxAttempts: MAX_BUREAU_PULLS, remainingAttempts: MAX_BUREAU_PULLS, failed: false, pending: false, locked: false, message: null },
            cibil: { attempted: false, attemptsUsed: 0, maxAttempts: MAX_BUREAU_PULLS, remainingAttempts: MAX_BUREAU_PULLS, failed: false, pending: false, locked: false, message: null },
            experian: { attempted: false, attemptsUsed: 0, maxAttempts: 1, remainingAttempts: 1, failed: false, pending: false, locked: false, message: null }
        };
        try {
            const db = require('../../config/db').default;
            const lid = extractNumericLeadId(lead.id || formatted.id);
            const cid = toPositiveInt(lead.user_id || lead.customer_id || formatted.actual_user_id);
            const panClean = String(formatted.pan_number || formatted.pan || lead.pan_number || lead.pan || '').trim().toUpperCase();
            const validPan = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(panClean) ? panClean : null;

            const hasCrifSaved = Boolean(
                (formatted.crif_score !== null && formatted.crif_score !== undefined && String(formatted.crif_score).trim() !== '') ||
                formatted.crif_pdf_url ||
                (formatted.crif_data && typeof formatted.crif_data === 'object' && formatted.crif_data.status !== false && !formatted.crif_data.error)
            );
            const hasCibilSaved = Boolean(
                (formatted.cibil_score !== null && formatted.cibil_score !== undefined && String(formatted.cibil_score).trim() !== '') ||
                formatted.cibil_pdf_url ||
                isTransUnionRawPayload(formatted.crd_api_response)
            );
            const hasExperianSaved = Boolean(
                (formatted.experian_score !== null && formatted.experian_score !== undefined && String(formatted.experian_score).trim() !== '') ||
                formatted.experian_pdf_url ||
                (formatted.experian_data && typeof formatted.experian_data === 'object' && formatted.experian_data.status !== false && !formatted.experian_data.error)
            );

            const mkKeys = (prefix) => [
                lid ? `${prefix}:LEAD:${lid}` : null,
                cid ? `${prefix}:USER:${cid}` : null,
                validPan ? `${prefix}:PAN:${validPan}` : null
            ].filter(Boolean);

            const crifApiNames = ['CRIF High Mark Credit Report V3', 'Official CRIF CIBIL PDF + JSON', 'CRIF High Mark Report'];
            const cibilApiNames = ['TransUnion CIBIL Credit Report', 'TransUnion CIBIL Advance V6', 'TransUnion CIBIL Score Hybrid'];

            const [crifCache, cibilCache, expCache, crifLogCount, cibilLogCount, rLog, cLog] = await Promise.all([
                getCachedLookup(mkKeys('CRIF')),
                getCachedLookup(mkKeys('CIBIL')),
                hasExperianSaved ? null : getCachedLookup(mkKeys('EXPERIAN')),
                countBureauLogsForLead(db, { apiNames: crifApiNames, leadId: lid || lead.lead_number, userId: cid, days: 3650 }),
                countBureauLogsForLead(db, { apiNames: cibilApiNames, leadId: lid || lead.lead_number, userId: cid, days: 3650 }),
                findRecentBureauLogForLead(db, { apiNames: crifApiNames, leadId: lid || lead.lead_number, userId: cid, days: 3650 }),
                findRecentBureauLogForLead(db, { apiNames: cibilApiNames, leadId: lid || lead.lead_number, userId: cid, days: 3650 })
            ]);

            // CRIF High Mark: allow up to 2 manual fetches per lead
            const crifAttempts = Math.min(
                MAX_BUREAU_PULLS,
                Math.max(crifLogCount, (hasCrifSaved || crifCache || rLog) ? 1 : 0)
            );
            if (crifAttempts > 0) {
                let crifFailed = false;
                let crifMsg = null;
                if (rLog) {
                    const pResp = safeJsonParse(rLog.response_payload);
                    crifFailed = Boolean(rLog.status === 'FAILED' || pResp?.status === false || pResp?.status === 'error' || Number(pResp?.result_code) === 102 || Number(pResp?.status?.code) >= 400);
                    crifMsg = pResp?.message || pResp?.status?.message || null;
                } else if (!hasCrifSaved && crifCache) {
                    crifFailed = Boolean(crifCache.isError);
                    crifMsg = crifCache.data?.message || null;
                }
                if (hasCrifSaved && !crifFailed) crifMsg = null;
                bureauAttempts.crif = {
                    attempted: true,
                    attemptsUsed: crifAttempts,
                    maxAttempts: MAX_BUREAU_PULLS,
                    remainingAttempts: Math.max(0, MAX_BUREAU_PULLS - crifAttempts),
                    failed: crifFailed,
                    pending: false,
                    locked: crifAttempts >= MAX_BUREAU_PULLS,
                    message: crifMsg
                };
            }

            // TransUnion CIBIL: independently unlocked, allow up to 2 manual fetches per lead
            const cibilAttempts = Math.min(
                MAX_BUREAU_PULLS,
                Math.max(cibilLogCount, (hasCibilSaved || cibilCache || cLog) ? 1 : 0)
            );
            if (cibilAttempts > 0) {
                let cibilFailed = false;
                let cibilPending = false;
                let cibilMsg = null;
                if (cLog) {
                    const pResp = safeJsonParse(cLog.response_payload);
                    cibilPending = Number(pResp?.result_code) === 100 || pResp?.status === 'pending' || pResp?.status?.type === 'pending';
                    cibilFailed = !cibilPending && Boolean(cLog.status === 'FAILED' || Number(pResp?.result_code) === 102 || pResp?.error === true || pResp?.status === false || Number(pResp?.status?.code) >= 400);
                    cibilMsg = pResp?.message || pResp?.status?.message || null;
                } else if (!hasCibilSaved && cibilCache) {
                    cibilPending = !cibilCache.isError && cibilCache.data?.status === 'pending';
                    cibilFailed = Boolean(cibilCache.isError);
                    cibilMsg = cibilCache.data?.message || null;
                }
                if (hasCibilSaved && !cibilFailed && !cibilPending) cibilMsg = null;
                bureauAttempts.cibil = {
                    attempted: true,
                    attemptsUsed: cibilAttempts,
                    maxAttempts: MAX_BUREAU_PULLS,
                    remainingAttempts: Math.max(0, MAX_BUREAU_PULLS - cibilAttempts),
                    failed: cibilFailed,
                    pending: cibilPending,
                    locked: cibilAttempts >= MAX_BUREAU_PULLS,
                    message: cibilMsg
                };
            }

            // Experian: remains 1-attempt unless manually extended
            if (hasExperianSaved) {
                bureauAttempts.experian = { attempted: true, attemptsUsed: 1, maxAttempts: 1, remainingAttempts: 0, failed: false, pending: false, locked: true, message: null };
            } else if (expCache) {
                bureauAttempts.experian = {
                    attempted: true,
                    attemptsUsed: 1,
                    maxAttempts: 1,
                    remainingAttempts: 0,
                    failed: Boolean(expCache.isError),
                    pending: false,
                    locked: true,
                    message: expCache.data?.message || null
                };
            } else {
                const eLog = await findRecentBureauLogForLead(db, {
                    apiNames: ['Experian Credit Report Srv2', 'Experian Credit Report'],
                    leadId: lid || lead.lead_number,
                    userId: cid,
                    days: 3650
                });
                if (eLog) {
                    const pResp = safeJsonParse(eLog.response_payload);
                    const failed = Boolean(eLog.status === 'FAILED' || pResp?.status === false || pResp?.error);
                    bureauAttempts.experian = { attempted: true, attemptsUsed: 1, maxAttempts: 1, remainingAttempts: 0, failed, pending: false, locked: true, message: pResp?.message || null };
                }
            }
        } catch (baErr) {
            console.warn('[getLeadByIdHandler] bureau_attempts notice:', baErr?.message);
        }
        const isRejectedLocked = isLeadRejectedRecord(lead) || isLeadRejectedRecord(formatted);
        formatted.is_rejected_locked = isRejectedLocked;
        if (isRejectedLocked) {
            bureauAttempts.crif.locked = true;
            bureauAttempts.cibil.locked = true;
            bureauAttempts.experian.locked = true;
        }
        formatted.bureau_attempts = bureauAttempts;

        // Auto-CRIF on lead open is disabled; telecallers manually trigger CRIF / CIBIL (up to 2 times each).
        formatted.auto_crif_triggered = false;

        res.status(200).json({
            status: 'success',
            data: formatted
        });
    } catch (error) {
        console.error('getLeadByIdHandler error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch lead details' });
    }
};
exports.getLeadByIdHandler = getLeadByIdHandler;

/**
 * 3. Get Lead Documents
 */
const getLeadDocumentsHandler = async (req, res) => {
    try {
        const userId = req.params.userId || req.params.id;
        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        const customerId = lead ? (toPositiveInt(lead.user_id || lead.customer_id) || '') : userId;
        const targetLeadId = lead?.lead_number || lead?.leadId || lead?.id || userId;

        const docs = await DocumentModel_1.DocumentModel.getDocuments(customerId, targetLeadId);

        res.status(200).json({
            status: 'success',
            data: docs
        });
    } catch (error) {
        console.error('getLeadDocumentsHandler error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch lead documents' });
    }
};
exports.getLeadDocumentsHandler = getLeadDocumentsHandler;

/**
 * 4. Update Lead / Application Status
 */
const updateLeadStatus = async (req, res) => {
    try {
        const userId = req.params.userId || req.params.id;
        const { status, file_stage, remarks, note, rejection_reason, rejectionReason } = req.body;
        const newStatus = status || file_stage;
        const changedBy = req.telecaller?.id || null;

        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        if (!lead) {
            res.status(404).json({ status: 'error', message: 'Lead not found' });
            return;
        }

        const effectiveRemarks = remarks || note || rejection_reason || rejectionReason;
        await TelecallerLeadModel_1.TelecallerLeadModel.updateStatus(lead.id, newStatus, changedBy, effectiveRemarks, req.body);

        res.status(200).json({
            status: 'success',
            message: 'Status updated successfully'
        });
    } catch (error) {
        console.error('updateLeadStatus error:', error);
        const statusCode = error?.statusCode || 500;
        res.status(statusCode).json({
            status: 'error',
            message: error?.message || 'Failed to update lead status',
            ...(Array.isArray(error?.missingDocs) ? { missingDocs: error.missingDocs } : {})
        });
    }
};
exports.updateLeadStatus = updateLeadStatus;

/**
 * 5. Add Lead Log
 */
const addLeadLog = async (req, res) => {
    try {
        const userId = req.params.userId || req.params.id;
        const { disposition, remarks, duration, note, action, details } = req.body;
        const agentId = req.telecaller?.id || null;

        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        if (!lead) {
            res.status(404).json({ status: 'error', message: 'Lead not found' });
            return;
        }

        const logRemarks = remarks || note || details || action || 'Activity logged';
        const logDisp = disposition || action || 'CONTACTED';
        const targetAppId = lead.id || lead.application_id;

        if (targetAppId) {
            await TelecallerLeadModel_1.TelecallerLeadModel.addCallLog(
                targetAppId,
                agentId,
                logDisp,
                Number(duration) || 0,
                logRemarks
            );

            await ApplicationModel_1.ApplicationModel.addNote(
                targetAppId,
                agentId,
                'TELECALLER',
                logRemarks
            );

            // Record in unified panel_logs
            try {
                const db = require('../../config/db').default;
                let staffName = req.telecaller?.name || 'Telecaller';
                if (!req.telecaller?.name && agentId) {
                    const [pu] = await db.query('SELECT name FROM panel_users WHERE id = ? LIMIT 1', [agentId]);
                    if (pu.length > 0) staffName = pu[0].name;
                }
                await db.query(
                    `INSERT INTO panel_logs (
                        lead_id, panel_user_id, panel_name, user_name, action, remarks, details
                    ) VALUES (?, ?, 'TELECALLER', ?, ?, ?, ?)`,
                    [
                        targetAppId,
                        agentId,
                        staffName,
                        action || logDisp || 'NOTE_ADDED',
                        logRemarks,
                        JSON.stringify({ disposition: logDisp, details: details || logRemarks, panel: 'TELECALLER' })
                    ]
                );
            } catch (pErr) {
                console.warn('[addLeadLog] panel_logs insert note:', pErr?.message);
            }
        }

        res.status(200).json({
            status: 'success',
            message: 'Log added successfully'
        });
    } catch (error) {
        console.error('addLeadLog error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to add lead log' });
    }
};
exports.addLeadLog = addLeadLog;

/**
 * 6. Get Lead Logs (Aggregates unified panel_logs, credit_panel_logs, fcu_panel_logs, lead_assignment_history, telecaller_panel_logs, panel_notes, collection_interaction_logs, loans/disbursal/repayments, and gateway api_logs)
 */
const getLeadLogs = async (req, res) => {
    try {
        const userId = req.params.userId || req.params.id;
        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        const leadId = lead ? lead.id : (parseInt(String(userId).replace(/\D/g, ''), 10) || null);
        const targetAppId = lead?.application_id || leadId;
        const leadNumber = lead?.lead_number || (leadId ? `LEAD-${leadId}` : null);
        const customerId = lead?.user_id || lead?.customer_id || null;
        const customerName = lead?.name || lead?.full_name || 'Applicant';
        const cleanDigits = String(userId || '').replace(/\D/g, '');
        const loanNo = lead?.loan_account_number || (leadNumber ? `LN-${leadNumber}` : null);

        if (!leadId && !targetAppId && !customerId && !cleanDigits) {
            res.status(200).json({ status: 'success', data: [] });
            return;
        }

        const formatLogDate = (d) => {
            if (!d) return new Date().toISOString();
            if (d instanceof Date) return d.toISOString();
            const str = String(d).trim();
            if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?(\.\d+)?$/.test(str)) {
                return str.replace(' ', 'T') + 'Z';
            }
            return str;
        };

        const idList = [leadId, targetAppId, customerId].filter(Boolean);
        const numList = idList.filter(id => !isNaN(id));
        if (numList.length === 0 && cleanDigits) {
            numList.push(parseInt(cleanDigits, 10));
        }

        const db = require('../../config/db').default;
        const inPlaceholders = numList.map(() => '?').join(',');

        // Execute all 9 log queries concurrently via Promise.all
        const fetchPanelLogs = async () => {
            if (numList.length === 0) return [];
            try {
                const [pRows] = await db.query(
                    `SELECT pl.*, pu.name as staff_name, pu.role as staff_role
                     FROM panel_logs pl
                     LEFT JOIN panel_users pu ON pl.panel_user_id = pu.id
                     WHERE pl.lead_id IN (${inPlaceholders})
                     ORDER BY pl.created_at DESC LIMIT 200`,
                    numList
                );
                return Array.isArray(pRows) ? pRows : [];
            } catch (pErr) {
                console.warn('[getLeadLogs] Failed to fetch panel_logs:', pErr?.message);
                return [];
            }
        };

        const fetchCreditLogs = async () => {
            if (numList.length === 0) return [];
            try {
                const [cRows] = await db.query(
                    `SELECT cpl.*, pu.name as staff_name, pu.role as staff_role
                     FROM credit_panel_logs cpl
                     LEFT JOIN panel_users pu ON cpl.panel_user_id = pu.id
                     WHERE (cpl.lead_id IN (${inPlaceholders}) OR cpl.lead_id = ?)
                       AND cpl.action != 'CLICKED_ACTION'
                     ORDER BY cpl.created_at DESC LIMIT 120`,
                    [...numList, parseInt(cleanDigits, 10) || 0]
                );
                return Array.isArray(cRows) ? cRows : [];
            } catch (cErr) {
                console.warn('[getLeadLogs] Failed to fetch credit_panel_logs:', cErr?.message);
                return [];
            }
        };

        const fetchFcuLogs = async () => {
            if (numList.length === 0) return [];
            try {
                const [fRows] = await db.query(
                    `SELECT fpl.*, pu.name as staff_name, pu.role as staff_role
                     FROM fcu_panel_logs fpl
                     LEFT JOIN panel_users pu ON fpl.panel_user_id = pu.id
                     WHERE fpl.lead_id IN (${inPlaceholders})
                     ORDER BY fpl.created_at DESC LIMIT 60`,
                    numList
                );
                return Array.isArray(fRows) ? fRows : [];
            } catch (fErr) {
                console.warn('[getLeadLogs] Failed to fetch fcu_panel_logs:', fErr?.message);
                return [];
            }
        };

        const fetchLahLogs = async () => {
            if (numList.length === 0) return [];
            try {
                const [aRows] = await db.query(
                    `SELECT lah.*
                     FROM lead_assignment_history lah
                     WHERE lah.lead_pk IN (${inPlaceholders})
                        OR lah.lead_id IN (?, ?, ?)
                     ORDER BY lah.created_at DESC LIMIT 60`,
                    [...numList, leadNumber || '', `LEAD-${cleanDigits}`, `GP-LEAD-${cleanDigits}`]
                );
                return Array.isArray(aRows) ? aRows : [];
            } catch (aErr) {
                console.warn('[getLeadLogs] Failed to fetch lead_assignment_history:', aErr?.message);
                return [];
            }
        };

        const fetchTeleLogs = async () => {
            if (numList.length === 0) return [];
            try {
                const [tRows] = await db.query(
                    `SELECT tpl.*, pu.name as staff_name
                     FROM telecaller_panel_logs tpl
                     LEFT JOIN panel_users pu ON tpl.panel_user_id = pu.id
                     WHERE tpl.lead_id IN (${inPlaceholders})
                     ORDER BY tpl.created_at DESC LIMIT 100`,
                    numList
                );
                return Array.isArray(tRows) ? tRows : [];
            } catch (tErr) {
                console.warn('[getLeadLogs] Failed to fetch telecaller_panel_logs:', tErr?.message);
                return [];
            }
        };

        const fetchNotes = async () => {
            if (numList.length === 0) return [];
            try {
                const [nRows] = await db.query(
                    `SELECT pn.*, pu.name as staff_name, pu.role as staff_role
                     FROM panel_notes pn
                     LEFT JOIN panel_users pu ON pn.panel_user_id = pu.id
                     WHERE pn.lead_id IN (${inPlaceholders})
                     ORDER BY pn.created_at DESC LIMIT 60`,
                    numList
                );
                return Array.isArray(nRows) ? nRows : [];
            } catch (nErr) {
                console.warn('[getLeadLogs] Failed to fetch panel_notes:', nErr?.message);
                return [];
            }
        };

        const fetchCollectionLogs = async () => {
            try {
                const [cilRows] = await db.query(
                    `SELECT cil.*
                     FROM collection_interaction_logs cil
                     WHERE cil.loan_id = ? OR (cil.borrower_name IS NOT NULL AND cil.borrower_name = ?)
                     ORDER BY cil.created_at DESC LIMIT 50`,
                    [loanNo || '', customerName]
                );
                return Array.isArray(cilRows) ? cilRows : [];
            } catch (cilErr) {
                console.warn('[getLeadLogs] Failed to fetch collection_interaction_logs:', cilErr?.message);
                return [];
            }
        };

        const fetchLoanLogs = async () => {
            if (numList.length === 0) return [];
            const resultLogs = [];
            try {
                const [loans] = await db.query(
                    `SELECT ln.* FROM loans ln WHERE ln.lead_id IN (${inPlaceholders}) OR ln.loan_account_number = ?`,
                    [...numList, loanNo || '']
                );
                if (Array.isArray(loans) && loans.length > 0) {
                    const loanAccNos = loans.map(ln => ln.loan_account_number).filter(Boolean);
                    const loanUserIds = loans.map(ln => ln.user_id).filter(Boolean);
                    if (customerId) loanUserIds.push(customerId);

                    const repWhere = [];
                    const repParams = [];
                    if (loanAccNos.length > 0) {
                        repWhere.push(`loan_id IN (${loanAccNos.map(() => '?').join(',')})`);
                        repParams.push(...loanAccNos);
                    }
                    if (loanUserIds.length > 0) {
                        repWhere.push(`user_id IN (${loanUserIds.map(() => '?').join(',')})`);
                        repParams.push(...loanUserIds);
                    }

                    let allRepayments = [];
                    if (repWhere.length > 0) {
                        const [rRows] = await db.query(
                            `SELECT * FROM loan_repayments WHERE ${repWhere.join(' OR ')} ORDER BY created_at DESC LIMIT 60`,
                            repParams
                        );
                        if (Array.isArray(rRows)) allRepayments = rRows;
                    }

                    const repaymentsByLoanAcc = new Map();
                    const repaymentsByUserId = new Map();
                    for (const rp of allRepayments) {
                        if (rp.loan_id) {
                            if (!repaymentsByLoanAcc.has(rp.loan_id)) repaymentsByLoanAcc.set(rp.loan_id, []);
                            repaymentsByLoanAcc.get(rp.loan_id).push(rp);
                        }
                        if (rp.user_id) {
                            if (!repaymentsByUserId.has(rp.user_id)) repaymentsByUserId.set(rp.user_id, []);
                            repaymentsByUserId.get(rp.user_id).push(rp);
                        }
                    }

                    for (const ln of loans) {
                        if (ln.disbursement_date || ['ACTIVE', 'DISBURSED', 'SANCTIONED', 'CLOSED'].includes(String(ln.status).toUpperCase())) {
                            resultLogs.push({
                                id: `DISBURSAL-${ln.id}`,
                                action: 'LOAN_DISBURSED',
                                status: 'DISBURSED',
                                disposition: 'DISBURSED',
                                remarks: `Loan #${ln.loan_account_number || ln.id} of ₹${Number(ln.principal_amount || 0).toLocaleString('en-IN')} disbursed. Tenure: ${ln.tenure_days || 30} days, Total Payable: ₹${Number(ln.total_payable || 0).toLocaleString('en-IN')}`,
                                details: `Disbursal executed by Operations / Accounts. Principal: ₹${Number(ln.principal_amount || 0).toLocaleString('en-IN')}, Interest: ₹${Number(ln.interest_amount || 0).toLocaleString('en-IN')}, Fees: ₹${Number(ln.fees_amount || 0).toLocaleString('en-IN')}`,
                                performed_by: 'Accounts & Treasury Desk',
                                user: 'Accounts & Treasury Desk',
                                role: 'ACCOUNTS',
                                department: 'OPERATIONS',
                                date: formatLogDate(ln.disbursement_date || ln.created_at),
                                created_at: formatLogDate(ln.disbursement_date || ln.created_at)
                            });
                        }
                        const repayments = (ln.loan_account_number && repaymentsByLoanAcc.get(ln.loan_account_number)) ||
                                           (ln.user_id && repaymentsByUserId.get(ln.user_id)) ||
                                           (customerId && repaymentsByUserId.get(customerId)) ||
                                           [];
                        for (const rp of repayments.slice(0, 30)) {
                            resultLogs.push({
                                id: `REPAY-${rp.id}`,
                                action: rp.payment_type || 'REPAYMENT_RECEIVED',
                                status: rp.status || 'SUCCESS',
                                disposition: rp.status || 'SUCCESS',
                                remarks: rp.payment_message || `Payment of ₹${Number(rp.amount || 0).toLocaleString('en-IN')} received via ${rp.payment_method || 'Gateway'}`,
                                details: `Repayment Credit: ₹${Number(rp.amount || 0).toLocaleString('en-IN')} via ${rp.payment_method || 'Razorpay'}${rp.balance_after_payment ? ` | Remaining Balance: ₹${Number(rp.balance_after_payment).toLocaleString('en-IN')}` : ''}`,
                                performed_by: 'Customer (Repayment Gateway)',
                                user: 'Customer (Repayment Gateway)',
                                role: 'ACCOUNTS',
                                department: 'OPERATIONS',
                                date: formatLogDate(rp.payment_time || rp.created_at),
                                created_at: formatLogDate(rp.payment_time || rp.created_at)
                            });
                        }
                    }
                }
            } catch (loanErr) {
                console.warn('[getLeadLogs] Failed to fetch loans/repayments:', loanErr?.message);
            }
            return resultLogs;
        };

        const fetchApiLogs = async () => {
            try {
                const numUserId = parseInt(String(userId).replace(/\D/g, ''), 10);
                const leadStr = String(userId);
                const [rows] = await db.query(
                    `SELECT id, request_id, module_stage, api_category, api_name, service_provider, 
                            caller_name, caller_role, caller_ip, http_method, response_status_code, 
                            status, error_message, base_cost, unit_cost, execution_time_ms, created_at 
                     FROM api_logs 
                     WHERE (user_id = ? AND user_id IS NOT NULL) 
                        OR lead_id = ? 
                        OR lead_id = ? 
                        OR lead_id = ?
                        OR application_id = ?
                        OR application_id = ?
                     ORDER BY id DESC LIMIT 40`,
                    [isNaN(numUserId) ? null : numUserId, leadStr, `FL-LEAD-${numUserId}`, `GP-LEAD-${numUserId}`, targetAppId || null, leadId || null]
                );
                return Array.isArray(rows) ? rows : [];
            } catch (apiErr) {
                console.warn('[getLeadLogs] Failed to fetch api_logs:', apiErr?.message);
                return [];
            }
        };

        const [
            panelLogs,
            creditLogs,
            fcuLogs,
            lahLogs,
            teleLogs,
            notes,
            collectionLogs,
            loanLogs,
            apiLogs
        ] = await Promise.all([
            fetchPanelLogs(),
            fetchCreditLogs(),
            fetchFcuLogs(),
            fetchLahLogs(),
            fetchTeleLogs(),
            fetchNotes(),
            fetchCollectionLogs(),
            fetchLoanLogs(),
            fetchApiLogs()
        ]);

        // Assemble unified list
        const rawEntries = [
            ...panelLogs
                .filter(p => p.action !== 'METADATA_RECORDED' && p.action !== 'DEVICE_METADATA_SAVED' && (p.remarks || (p.details && p.details !== '{}')))
                .map(p => {
                    const logDate = formatLogDate(p.created_at);
                    let detailsStr = p.remarks || p.action || '-';
                    if (p.details) {
                        try {
                            const parsedDetails = typeof p.details === 'string' ? JSON.parse(p.details) : p.details;
                            if (Array.isArray(parsedDetails?.changes) && parsedDetails.changes.length > 0) {
                                const changeDetails = parsedDetails.changes.map(c => `${c.label || c.field}: "${c.oldValue || '—'}" ➔ "${c.newValue || '—'}"`).join(', ');
                                detailsStr = p.remarks ? `${p.remarks} (${changeDetails})` : changeDetails;
                            }
                        } catch (_) {}
                    }

                    let staffUser = p.user_name || p.staff_name || (p.panel_name ? `${p.panel_name} Staff` : 'System');
                    let panelRole = p.panel_name || p.staff_role || 'OPERATIONS';

                    // In FriendlySalary workflow, FCU is strictly Credit Desk
                    if (String(panelRole).toUpperCase() === 'FCU' || String(p.panel_name).toUpperCase() === 'FCU') {
                        panelRole = 'CREDIT';
                        staffUser = String(staffUser).replace(/\bFCU\b/gi, 'Credit');
                        detailsStr = String(detailsStr).replace(/\[FCU\]/gi, '[CREDIT]');
                    }

                    // Normalize Onboarding / Customer actions
                    const isCustomerAction = ['PAN_VERIFIED', 'BASIC_DETAILS_SAVED', 'PERSONAL_DETAILS_SAVED', 'BANK_STATEMENT_UPLOAD', 'KYC Selfie and Full Onboarding Completed'].includes(p.action) ||
                                             (p.panel_name === 'ADMIN' && (!p.user_name || p.user_name === 'System') && (p.action.includes('DETAILS') || p.action.includes('VERIFIED')));
                    if (isCustomerAction) {
                        staffUser = customerName ? `${customerName} (Applicant)` : 'Customer (Self)';
                        panelRole = 'CUSTOMER';
                        if (!p.remarks) {
                            if (p.action === 'PAN_VERIFIED') detailsStr = 'PAN card verified successfully via verification API';
                            else if (p.action === 'BASIC_DETAILS_SAVED') detailsStr = 'Basic profile & KYC data submitted by applicant';
                            else if (p.action === 'PERSONAL_DETAILS_SAVED') detailsStr = 'Personal, employment & residential details saved';
                            else if (p.action === 'BANK_STATEMENT_UPLOAD') detailsStr = 'Bank statement uploaded and financial statement analyzed';
                        }
                    }

                    return {
                        id: `PANEL-${p.id}`,
                        action: p.action || 'ACTIVITY',
                        status: p.new_status || p.action || 'ACTIVITY',
                        disposition: p.new_status || p.action,
                        remarks: p.remarks || detailsStr,
                        details: detailsStr,
                        performed_by: staffUser,
                        user: staffUser,
                        role: panelRole,
                        department: p.panel_name || 'OPERATIONS',
                        date: logDate,
                        created_at: logDate
                    };
                }),

            ...creditLogs.map(c => {
                const logDate = formatLogDate(c.created_at);
                let detailsStr = c.remarks || c.action || 'Credit action logged';
                if (c.approved_amount && !detailsStr.includes('₹')) {
                    detailsStr += ` | Approved Amount: ₹${Number(c.approved_amount).toLocaleString('en-IN')}`;
                }
                if (c.risk_grade && !detailsStr.includes('Risk Grade')) {
                    detailsStr += ` | Risk Grade: ${c.risk_grade}`;
                }

                const isCustomer = c.user_name === 'Customer' || (c.action && c.action.includes('VIDEO_KYC_SUBMITTED'));
                const staffUser = isCustomer ? (customerName ? `${customerName} (Applicant)` : 'Customer (Self)') : (c.user_name || c.staff_name || 'Credit Manager');
                const role = isCustomer ? 'CUSTOMER' : 'CREDIT';

                return {
                    id: `CREDIT-${c.id}`,
                    action: c.action || 'CREDIT_DECISION',
                    status: c.new_status || c.action || 'CREDIT_PROCESSED',
                    disposition: c.new_status || c.action,
                    remarks: c.remarks || detailsStr,
                    details: detailsStr,
                    performed_by: staffUser,
                    user: staffUser,
                    role: role,
                    department: 'CREDIT',
                    date: logDate,
                    created_at: logDate
                };
            }),

            ...fcuLogs.map(f => {
                const logDate = formatLogDate(f.created_at);
                const detailsStr = `${f.verification_type ? `[${f.verification_type}] ` : ''}${f.remarks || f.verification_status || 'Credit verification logged'}`.replace(/\bFCU\b/gi, 'Credit');
                const staffUser = (f.user_name || f.staff_name || 'Credit Officer').replace(/\bFCU\b/gi, 'Credit');
                let act = f.action || f.verification_type || 'CREDIT_VERIFICATION';
                if (act.includes('FCU')) act = act.replace(/FCU/g, 'CREDIT');
                let st = f.new_status || f.verification_status || f.action || 'CREDIT_PROCESSED';
                if (st.includes('FCU')) st = st.replace(/FCU/g, 'CREDIT');
                return {
                    id: `CREDIT-FCU-${f.id}`,
                    action: act,
                    status: st,
                    disposition: st,
                    remarks: (f.remarks || detailsStr).replace(/\bFCU\b/gi, 'Credit'),
                    details: detailsStr,
                    performed_by: staffUser,
                    user: staffUser,
                    role: 'CREDIT',
                    department: 'CREDIT',
                    date: logDate,
                    created_at: logDate
                };
            }),

            ...lahLogs.map(a => {
                const logDate = formatLogDate(a.created_at || a.assigned_at);
                const assignBy = a.assigned_by_name || (a.assigned_by === 0 ? 'System Auto-Assign' : 'Supervisor');
                const assignTo = a.user_name || 'Staff';
                const stageName = (a.stage || 'OPERATIONS').toUpperCase() === 'FCU' ? 'CREDIT' : (a.stage || 'OPERATIONS');
                const detailsStr = `Assigned to ${assignTo} (${stageName} Desk) by ${assignBy}${a.remarks ? ` — Note: ${a.remarks}` : ''}`;
                return {
                    id: `ASSIGN-${a.id}`,
                    action: a.assignment_type ? `ASSIGN: ${a.assignment_type}` : 'LEAD_ASSIGNED',
                    status: a.status || 'ASSIGNED',
                    disposition: a.status || 'ASSIGNED',
                    remarks: a.remarks || detailsStr,
                    details: detailsStr,
                    performed_by: assignBy,
                    user: assignBy,
                    role: stageName.toUpperCase(),
                    department: stageName.toUpperCase(),
                    date: logDate,
                    created_at: logDate
                };
            }),

            ...teleLogs.map(t => {
                const logDate = formatLogDate(t.created_at);
                const isCall = t.call_disposition || t.action === 'CALL_LOG' || t.action === 'CALL_ATTEMPT' || (t.call_duration_seconds > 0);
                const action = isCall ? (t.action || 'CALL_ATTEMPT') : (t.action || 'STATUS_UPDATE');
                const status = isCall ? (t.call_disposition || 'CONTACTED') : (t.new_status || t.action);
                const durationStr = t.call_duration_seconds ? ` (Duration: ${t.call_duration_seconds}s)` : '';
                const detailsStr = `${t.remarks || t.call_disposition || 'Action logged'}${durationStr}`;
                const staffUser = t.user_name || t.staff_name || 'Telecaller';
                return {
                    id: `TC-${t.id}`,
                    action: action,
                    status: status,
                    disposition: status,
                    duration: t.call_duration_seconds,
                    remarks: t.remarks || detailsStr,
                    details: detailsStr,
                    performed_by: staffUser,
                    user: staffUser,
                    role: 'TELECALLER',
                    department: 'TELECALLER',
                    date: logDate,
                    created_at: logDate
                };
            }),

            ...notes.map(n => {
                const logDate = formatLogDate(n.created_at);
                const noteDept = (n.panel_name || n.department || 'OPERATIONS').toUpperCase() === 'FCU' ? 'CREDIT' : (n.panel_name || n.department || 'OPERATIONS');
                const staffUser = n.user_name || n.staff_name || (n.panel_name ? `${n.panel_name} Staff` : 'Staff');
                return {
                    id: `NOTE-${n.id}`,
                    action: n.note?.includes('Assigned') ? 'LEAD_ASSIGNED' : 'NOTE_ADDED',
                    status: 'NOTE_RECORDED',
                    disposition: 'NOTE_RECORDED',
                    remarks: n.note,
                    details: n.note || 'Internal note added',
                    performed_by: staffUser,
                    user: staffUser,
                    role: noteDept.toUpperCase(),
                    department: noteDept.toUpperCase(),
                    date: logDate,
                    created_at: logDate
                };
            }),

            ...collectionLogs.map(c => {
                const logDate = formatLogDate(c.created_at);
                let detailsStr = c.notes || c.outcome || 'Collection interaction logged';
                if (c.ptp_date) detailsStr += ` | PTP Date: ${new Date(c.ptp_date).toLocaleDateString('en-IN')}`;
                if (c.ptp_amount) detailsStr += ` | PTP Amount: ₹${Number(c.ptp_amount).toLocaleString('en-IN')}`;
                const staffUser = c.officer_name || 'Collection Officer';
                return {
                    id: `COLL-${c.id}`,
                    action: c.outcome === 'assigned' ? 'COLLECTION_ASSIGNED' : 'COLLECTION_INTERACTION',
                    status: c.outcome || 'CONTACTED',
                    disposition: c.outcome || 'CONTACTED',
                    remarks: c.notes || detailsStr,
                    details: detailsStr,
                    performed_by: staffUser,
                    user: staffUser,
                    role: 'COLLECTION',
                    department: 'COLLECTION',
                    date: logDate,
                    created_at: logDate
                };
            }),

            ...loanLogs,

            ...apiLogs.map(a => {
                const logDate = formatLogDate(a.created_at);
                const isSuccess = a.status === 'SUCCESS';
                const rawName = String(a.api_name || 'Verification API').trim();
                const lower = rawName.toLowerCase();

                let cleanAction = 'KYC_VERIFICATION';
                let performedBy = 'System Verification';
                let cleanRole = 'KYC';
                let cleanDetails = '';

                if (lower.includes('digilocker') || lower.includes('aadhar') || lower.includes('aadhaar')) {
                    cleanAction = isSuccess ? 'AADHAAR_VERIFIED' : 'AADHAAR_FAILED';
                    performedBy = 'DigiLocker System';
                    cleanDetails = isSuccess
                        ? 'Aadhaar identity verification completed successfully via DigiLocker'
                        : `Aadhaar verification failed: ${a.error_message || 'Verification could not be completed'}`;
                } else if (lower.includes('pan')) {
                    cleanAction = isSuccess ? 'PAN_VERIFIED' : 'PAN_FAILED';
                    performedBy = 'NSDL / Income Tax Verification';
                    cleanDetails = isSuccess
                        ? 'PAN card verified successfully via verification API'
                        : `PAN verification failed: ${a.error_message || 'Verification could not be completed'}`;
                } else if (lower.includes('uan') || lower.includes('epfo')) {
                    cleanAction = isSuccess ? 'UAN_VERIFIED' : 'UAN_FAILED';
                    performedBy = 'EPFO Gateway';
                    cleanDetails = isSuccess
                        ? 'EPFO employment & UAN profile verified successfully'
                        : `UAN verification failed: ${a.error_message || 'UAN not found or unverifiable'}`;
                } else if (lower.includes('ckyc')) {
                    cleanAction = isSuccess ? 'CKYC_VERIFIED' : 'CKYC_FAILED';
                    performedBy = 'Central KYC Registry';
                    cleanDetails = isSuccess
                        ? 'Central KYC (CKYC) record fetched and verified successfully'
                        : `Central KYC verification failed: ${a.error_message || 'CKYC record not found'}`;
                } else if (lower.includes('bank') || lower.includes('penny')) {
                    cleanAction = isSuccess ? 'BANK_VERIFIED' : 'BANK_FAILED';
                    performedBy = 'NPCI / Bank Gateway';
                    cleanRole = 'BANKING';
                    cleanDetails = isSuccess
                        ? 'Bank account verified successfully via penny drop'
                        : `Bank account verification failed: ${a.error_message || 'Bank account invalid'}`;
                } else if (lower.includes('face') || lower.includes('selfie')) {
                    cleanAction = isSuccess ? 'FACE_MATCH_VERIFIED' : 'FACE_MATCH_FAILED';
                    performedBy = 'Face Match Engine';
                    cleanDetails = isSuccess
                        ? 'Applicant live selfie and KYC photo match verified'
                        : `Face match verification failed: ${a.error_message || 'Match score below policy threshold'}`;
                } else if (lower.includes('bureau') || lower.includes('cibil') || lower.includes('crif')) {
                    cleanAction = isSuccess ? 'BUREAU_PULLED' : 'BUREAU_FAILED';
                    performedBy = 'TransUnion CIBIL / CRIF';
                    cleanRole = 'CREDIT';
                    cleanDetails = isSuccess
                        ? 'Credit Bureau CIR report generated successfully'
                        : `Credit Bureau fetch failed: ${a.error_message || 'Service unavailable'}`;
                } else {
                    cleanAction = isSuccess ? 'API_VERIFICATION_SUCCESS' : 'API_VERIFICATION_FAILED';
                    cleanDetails = isSuccess
                        ? `${rawName} verification completed successfully`
                        : `${rawName} verification failed: ${a.error_message || 'Verification error'}`;
                }

                return {
                    id: `API-${a.id}`,
                    action: cleanAction,
                    status: cleanAction,
                    disposition: isSuccess ? 'VERIFIED' : 'FAILED',
                    remarks: cleanDetails,
                    details: cleanDetails,
                    department: cleanRole,
                    role: cleanRole,
                    performed_by: performedBy,
                    user: performedBy,
                    date: logDate,
                    created_at: logDate
                };
            })
        ];

        // Smart deduplication across merged multi-panel tables (60-second window per action)
        const seen = new Map();
        const merged = [];

        for (const log of rawEntries) {
            let normAction = String(log.action || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (normAction === 'LEADFIELDEDIT') normAction = 'FIELDEDITED';
            if (normAction === 'STATUSUPDATED') normAction = 'STATUSUPDATE';
            const timeBucket = Math.floor(new Date(log.created_at).getTime() / 60000);
            const key = `${normAction}_${timeBucket}`;

            if (seen.has(key)) {
                const existing = seen.get(key);
                if ((log.details?.length || 0) > (existing.details?.length || 0)) {
                    existing.details = log.details;
                    existing.remarks = log.remarks || log.details;
                }
                continue;
            }

            seen.set(key, log);
            merged.push(log);
        }

        merged.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

        res.status(200).json({
            status: 'success',
            data: merged
        });
    } catch (error) {
        console.error('getLeadLogs error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch lead logs' });
    }
};
exports.getLeadLogs = getLeadLogs;

/**
 * 7. Verify Document
 */
const verifyCustomerDocHandler = async (req, res) => {
    try {
        const docId = req.params.docId || req.body.docId;
        const fileName = req.body.fileName || req.body.name || (typeof docId === 'string' && docId.includes('.') ? docId : null);
        const { status, remarks, rejectionReason } = req.body;
        const verifiedBy = req.telecaller?.id || null;

        await DocumentModel_1.DocumentModel.verifyDocument(
            docId,
            verifiedBy,
            status || 'VERIFIED',
            remarks || rejectionReason,
            fileName
        );

        res.status(200).json({
            status: 'success',
            message: 'Document verified successfully on server'
        });
    } catch (error) {
        console.error('verifyCustomerDocHandler error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to verify document' });
    }
};
exports.verifyCustomerDocHandler = verifyCustomerDocHandler;

/**
 * 8. Fraud & Rejection Remarks
 */
const updateLeadFraudStatus = async (req, res) => {
    try {
        const leadId = req.params.id || req.body.leadId;
        const { fraudStatus, remarks } = req.body;
        const changedBy = req.telecaller?.id || null;
        const isPermanent = fraudStatus === 'REPORT_FRAUD' || fraudStatus === 'PERMANENT_REJECT';
        const reasonPrefix = isPermanent ? 'Permanent Reject' : 'Reject (45-Day Cooling Period)';
        const reasonText = remarks ? `${reasonPrefix}: ${remarks}` : reasonPrefix;

        await TelecallerLeadModel_1.TelecallerLeadModel.updateStatus(leadId, 'REJECTED', changedBy, reasonText, {
            fraudStatus: isPermanent ? 'REPORT_FRAUD' : 'NOT_FRAUD',
            rejectionReason: reasonText,
            remarks: remarks || reasonText
        });

        try {
            const db = require('../../config/db').default;
            const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(leadId);
            const customerId = lead?.customer_id || lead?.user_id;
            const canReapply = !isPermanent ? new Date(Date.now() + 45 * 24 * 60 * 60 * 1000) : null;
            if (customerId) {
                await db.query(
                    `INSERT INTO rejected_loans (user_id, application_id, rejection_reasons, remarks, fraud_status, is_permanent_ban, can_reapply_after)
                     VALUES (?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE rejection_reasons = VALUES(rejection_reasons), remarks = VALUES(remarks), fraud_status = VALUES(fraud_status), is_permanent_ban = VALUES(is_permanent_ban), can_reapply_after = VALUES(can_reapply_after)`,
                    [
                        customerId,
                        lead?.application_id || null,
                        JSON.stringify([reasonText]),
                        remarks || reasonText,
                        isPermanent ? 'REPORT_FRAUD' : 'NOT_FRAUD',
                        isPermanent ? 1 : 0,
                        canReapply
                    ]
                ).catch(() => {});
            }
        } catch (_) {}

        res.status(200).json({ status: 'success', message: 'Fraud status updated' });
    } catch (error) {
        console.error('updateLeadFraudStatus error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to update fraud status' });
    }
};
exports.updateLeadFraudStatus = updateLeadFraudStatus;

const updateLeadRejectionRemarks = async (req, res) => {
    try {
        const leadId = req.params.id || req.body.leadId;
        const { rejectionReasons, remarks, rejectionReason } = req.body;
        const changedBy = req.telecaller?.id || null;
        const reasonText = rejectionReason || (Array.isArray(rejectionReasons) ? rejectionReasons.join('; ') : rejectionReasons) || remarks || 'Rejected by Telecaller';
        const finalRemarks = remarks ? `${reasonText} - ${remarks}` : reasonText;

        await TelecallerLeadModel_1.TelecallerLeadModel.updateStatus(leadId, 'REJECTED', changedBy, finalRemarks, {
            rejectionReason: reasonText,
            remarks: finalRemarks
        });

        res.status(200).json({ status: 'success', message: 'Rejection remarks recorded' });
    } catch (error) {
        console.error('updateLeadRejectionRemarks error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to record rejection remarks' });
    }
};
exports.updateLeadRejectionRemarks = updateLeadRejectionRemarks;

const getRejectionReportStats = async (req, res) => {
    res.status(200).json({
        status: 'success',
        data: { totalRejected: 0, permanentBans: 0, coolingPeriod: 0 }
    });
};
exports.getRejectionReportStats = getRejectionReportStats;

/**
 * 9. Lead Loans & Manual Repayments
 */
const getLeadLoansHandler = async (req, res) => {
    try {
        const userId = req.params.userId || req.params.id;
        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        if (!lead || !lead.application_id) {
            res.status(200).json({ status: 'success', data: [] });
            return;
        }

        const loan = await LoanRepaymentModel_1.LoanRepaymentModel.getLoanByApplication(lead.application_id);
        if (!loan) {
            res.status(200).json({ status: 'success', data: [] });
            return;
        }

        const schedules = await LoanRepaymentModel_1.LoanRepaymentModel.getRepaymentSchedule(loan.id);
        const payments = await LoanRepaymentModel_1.LoanRepaymentModel.getPayments(loan.id);

        res.status(200).json({
            status: 'success',
            data: [{
                ...loan,
                repayment_schedules: schedules,
                payments
            }]
        });
    } catch (error) {
        console.error('getLeadLoansHandler error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch loans' });
    }
};
exports.getLeadLoansHandler = getLeadLoansHandler;

const recordManualRepaymentHandler = async (req, res) => {
    try {
        const { loanId, repaymentScheduleId, amount, paymentMethod = 'UPI', transactionReference, remarks } = req.body;
        const agentId = req.telecaller?.id || null;

        const paymentId = await LoanRepaymentModel_1.LoanRepaymentModel.recordPayment({
            loanId,
            repaymentScheduleId,
            amount: Number(amount),
            paymentMethod,
            transactionReference,
            status: 'SUCCESS',
            remarks,
            createdBy: agentId
        });

        res.status(200).json({
            status: 'success',
            message: 'Repayment recorded successfully',
            paymentId
        });
    } catch (error) {
        console.error('recordManualRepaymentHandler error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to record repayment' });
    }
};
exports.recordManualRepaymentHandler = recordManualRepaymentHandler;

const updateLeadLoanId = async (req, res) => {
    try {
        const userId = req.params.userId;
        const { loanId, loan_id } = req.body;
        const cleanVal = (loanId || loan_id || '').trim();
        const lead = await TelecallerLeadModel_1.TelecallerLeadModel.getLeadById(userId);
        const targetLeadId = lead?.id || userId;
        await TelecallerLeadModel_1.TelecallerLeadModel.updateLeadLoanId(targetLeadId, cleanVal);
        res.status(200).json({
            status: 'success',
            message: cleanVal ? `Loan ID ${cleanVal} assigned successfully` : 'Loan ID cleared successfully',
            loan_id: cleanVal || null
        });
    } catch (error) {
        console.error('updateLeadLoanId error:', error);
        res.status(500).json({ status: 'error', message: 'Failed to update Loan ID' });
    }
};
exports.updateLeadLoanId = updateLeadLoanId;

const markLeadViewedHandler = async (req, res) => {
    try {
        const userId = req.params.userId || req.params.id;
        const clean = String(userId || '').trim();
        if (!clean) {
            return res.status(400).json({ status: 'error', message: 'Lead ID required' });
        }
        const cleanNum = clean.replace(/^(GP-LEAD-|LEAD-|APP-)/i, '').trim();
        const isNum = /^\d+$/.test(clean);
        const numericVal = isNum ? parseInt(clean, 10) : (/^\d+$/.test(cleanNum) ? parseInt(cleanNum, 10) : 0);
        const db = require('../../config/db').default;
        await db.query(
            `UPDATE leads 
             SET is_viewed = 1,
                 viewed_at = COALESCE(viewed_at, NOW()),
                 status = CASE 
                     WHEN status = 'NEW_LEAD' OR status = 'NEW' OR status IS NULL OR status = '' 
                     THEN 'TELECALLER_PENDING' 
                     ELSE status 
                 END
             WHERE lead_number = ? 
                OR lead_number = ? 
                OR lead_number = CONCAT('LEAD-', ?) 
                OR lead_number = CONCAT('GP-LEAD-', ?)
                OR (? > 0 AND id = ?)`,
            [clean, cleanNum, cleanNum, cleanNum, numericVal, numericVal]
        );
        res.status(200).json({ status: 'success', message: 'Lead marked as viewed' });
    } catch (error) {
        console.error('markLeadViewedHandler error:', error);
        res.status(500).json({ status: 'error', message: error.message });
    }
};
exports.markLeadViewedHandler = markLeadViewedHandler;

/**
 * Universal RM Lead Details Update Handler (Direct DB Edit for Any Field)
 */
const updateLeadDetailsHandler = async (req, res) => {
    try {
        const userId = req.params.userId || req.params.id;
        if (!userId) {
            return res.status(400).json({ status: 'error', message: 'Lead / User ID is required' });
        }

        const editorInfo = {
            id: req.telecaller?.id || null,
            name: req.telecaller?.name || req.telecaller?.email || 'RM Telecaller',
            email: req.telecaller?.email || '',
            role: req.telecaller?.role || 'TELECALLER'
        };

        const updatedLead = await TelecallerLeadModel_1.TelecallerLeadModel.updateLeadFields(userId, req.body, editorInfo);

        const formattedLead = formatSingleLead(updatedLead);

        res.status(200).json({
            status: 'success',
            message: 'Lead details updated successfully in database',
            data: formattedLead || updatedLead
        });
    } catch (error) {
        console.error('updateLeadDetailsHandler error:', error);
        const statusCode = error?.statusCode || 500;
        res.status(statusCode).json({
            status: 'error',
            message: statusCode === 400 ? error.message : ('Failed to update lead details: ' + error.message),
            ...(Array.isArray(error?.missingDocs) ? { missingDocs: error.missingDocs } : {})
        });
    }
};
exports.updateLeadDetailsHandler = updateLeadDetailsHandler;
