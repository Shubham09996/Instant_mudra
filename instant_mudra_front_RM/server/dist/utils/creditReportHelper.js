"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.toPositiveInt = toPositiveInt;
exports.extractNumericLeadId = extractNumericLeadId;
exports.buildStrictCrdQueryParts = buildStrictCrdQueryParts;
exports.isCreditReportRowValidForLead = isCreditReportRowValidForLead;
exports.findLatestCreditReportRow = findLatestCreditReportRow;
exports.findCreditReportRowForUpsert = findCreditReportRowForUpsert;
exports.unwrapTransUnionTrueLink = unwrapTransUnionTrueLink;
exports.extractTransUnionScoreFromPayload = extractTransUnionScoreFromPayload;
exports.isTransUnionRawPayload = isTransUnionRawPayload;
exports.updateLeadsBureauFieldsStrict = updateLeadsBureauFieldsStrict;
const db_1 = __importDefault(require("../config/db"));
function toPositiveInt(val) {
    if (val === null || val === undefined || val === '')
        return null;
    if (typeof val === 'number') {
        return Number.isInteger(val) && val > 0 ? val : null;
    }
    const s = String(val).trim();
    if (!/^\d+$/.test(s))
        return null;
    const n = parseInt(s, 10);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
}
function extractNumericLeadId(val) {
    const direct = toPositiveInt(val);
    if (direct !== null)
        return direct;
    if (val === null || val === undefined)
        return null;
    const s = String(val).trim();
    const match = s.match(/^(?:GP-LEAD-|FL-LEAD-|LEAD-|APP-)(\d+)$/i);
    if (match && match[1]) {
        const n = parseInt(match[1], 10);
        return Number.isSafeInteger(n) && n > 0 ? n : null;
    }
    return null;
}
/**
 * Builds a strict SQL WHERE/ORDER clause for credit_report_details so that
 * user_id and lead_id from separate auto-increment sequences never cross-match
 * across different applicants, even if legacy rows had poisoned lead_id values.
 */
function buildStrictCrdQueryParts(opts) {
    const uid = toPositiveInt(opts.userId);
    const lid = extractNumericLeadId(opts.leadId);
    if (uid && lid) {
        return {
            uid,
            lid,
            whereSql: '((lead_id = ? AND (user_id IS NULL OR user_id = 0 OR user_id = ?)) OR user_id = ?)',
            whereParams: [lid, uid, uid],
            orderPrefixSql: '(lead_id = ? AND user_id = ?) DESC, (lead_id = ?) DESC',
            orderPrefixParams: [lid, uid, lid],
        };
    }
    if (uid) {
        return {
            uid,
            lid: null,
            whereSql: 'user_id = ?',
            whereParams: [uid],
            orderPrefixSql: '',
            orderPrefixParams: [],
        };
    }
    if (lid) {
        return {
            uid: null,
            lid,
            whereSql: '(lead_id = ? AND (user_id IS NULL OR user_id = 0))',
            whereParams: [lid],
            orderPrefixSql: '',
            orderPrefixParams: [],
        };
    }
    return null;
}
function isCreditReportRowValidForLead(row, lead) {
    if (!row || !lead)
        return false;
    const rowUid = toPositiveInt(row.user_id);
    const rowLid = toPositiveInt(row.lead_id);
    const leadUid = toPositiveInt(lead.real_user_id !== undefined ? lead.real_user_id : lead.user_id);
    const leadLid = extractNumericLeadId(lead.id);
    if (leadUid && rowUid) {
        return rowUid === leadUid;
    }
    if (leadUid && !rowUid) {
        return rowLid !== null && leadLid !== null && rowLid === leadLid;
    }
    if (!leadUid && leadLid) {
        return !rowUid && rowLid === leadLid;
    }
    return false;
}
async function findLatestCreditReportRow(poolOrDb, opts) {
    const parts = buildStrictCrdQueryParts(opts);
    if (!parts)
        return null;
    const whereClause = opts.extraWhere
        ? `(${parts.whereSql}) AND (${opts.extraWhere})`
        : parts.whereSql;
    const orderParts = [
        parts.orderPrefixSql,
        opts.scorePrioritySql || '',
        'updated_at DESC',
        'id DESC',
    ].filter(Boolean);
    const sql = `SELECT * FROM credit_report_details WHERE ${whereClause} ORDER BY ${orderParts.join(', ')} LIMIT 1`;
    const params = [...parts.whereParams, ...parts.orderPrefixParams];
    const [rows] = await (poolOrDb || db_1.default).query(sql, params);
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}
async function findCreditReportRowForUpsert(poolOrDb, leadId, userId) {
    return findLatestCreditReportRow(poolOrDb, { leadId, userId });
}
function unwrapTransUnionTrueLink(raw) {
    if (!raw)
        return null;
    let obj = raw;
    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed || trimmed === 'null' || trimmed === '{}')
            return null;
        try {
            obj = JSON.parse(trimmed);
        }
        catch {
            return null;
        }
    }
    if (!obj || typeof obj !== 'object')
        return null;
    const v6Res = obj.data?.result || obj.data?.result_json || obj.result || obj.result_json || {};
    const v6Inner = v6Res?.data || {};
    const steps = obj.data?.steps || obj.steps || v6Res?.steps || v6Inner?.steps || [];
    const step3 = Array.isArray(steps)
        ? steps.find((s) => s?.step === 3 || s?.name === 'GetCustomerAssets' || s?.response?.GetCustomerAssetsResponse)
        : null;
    const assets = step3?.response?.GetCustomerAssetsResponse?.GetCustomerAssetsSuccess?.Asset ||
        obj.GetCustomerAssetsResponse?.GetCustomerAssetsSuccess?.Asset ||
        obj.data?.GetCustomerAssetsResponse?.GetCustomerAssetsSuccess?.Asset ||
        v6Res?.GetCustomerAssetsResponse?.GetCustomerAssetsSuccess?.Asset ||
        v6Inner?.GetCustomerAssetsResponse?.GetCustomerAssetsSuccess?.Asset;
    const tlr = assets?.TrueLinkCreditReport ||
        obj.TrueLinkCreditReport ||
        obj.data?.TrueLinkCreditReport ||
        v6Res?.TrueLinkCreditReport ||
        v6Inner?.TrueLinkCreditReport ||
        null;
    return tlr && typeof tlr === 'object' ? tlr : null;
}
function extractTransUnionScoreFromPayload(raw) {
    if (!raw)
        return null;
    let obj = raw;
    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed || trimmed === 'null' || trimmed === '{}')
            return null;
        try {
            obj = JSON.parse(trimmed);
        }
        catch {
            return null;
        }
    }
    if (!obj || typeof obj !== 'object')
        return null;
    if (obj['B2C-REPORT'] || obj.INProfileResponse || obj.bureau_metrics || obj.dpd_analysis) {
        return null;
    }
    const tlr = unwrapTransUnionTrueLink(obj) || {};
    const b = tlr.Borrower || {};
    const borrowerScoreArr = Array.isArray(b.CreditScore) ? b.CreditScore : (b.CreditScore ? [b.CreditScore] : []);
    const tlrScoreArr = Array.isArray(tlr.CreditScore) ? tlr.CreditScore : (tlr.CreditScore ? [tlr.CreditScore] : []);
    const v6Res = obj.data?.result || obj.data?.result_json || obj.result || obj.result_json || {};
    const v6Inner = v6Res?.data || {};
    const reportSummary = obj.data?.report_summary || obj.report_summary || v6Res?.report_summary || v6Inner?.report_summary || {};
    const candidates = [
        ...tlrScoreArr.map((s) => s?.riskScore),
        ...borrowerScoreArr.map((s) => s?.riskScore),
        reportSummary?.credit_score,
        reportSummary?.score,
        obj?.credit_score_summary?.cibil_score,
        obj?.data?.cibil_score,
        obj?.cibil_score,
        obj?.data?.cibilScore,
        obj?.cibilScore,
        obj?.data?.credit_score,
        obj?.credit_score,
        v6Res?.cibil_score,
        v6Res?.credit_score,
        v6Inner?.cibil_score,
        v6Inner?.credit_score,
    ];
    for (const v of candidates) {
        if (v === null || v === undefined || v === '')
            continue;
        const rawStr = String(v).trim();
        if (rawStr === '-1' || /^0+-1$/.test(rawStr))
            continue;
        const num = typeof v === 'number' ? v : parseInt(rawStr.replace(/[^\d]/g, ''), 10);
        if (!isNaN(num) && ((num >= 300 && num <= 900) || num === 11 || num === 18)) {
            return num;
        }
    }
    return null;
}
function isTransUnionRawPayload(raw) {
    if (!raw)
        return false;
    let obj = raw;
    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed || trimmed === 'null' || trimmed === '{}')
            return false;
        try {
            obj = JSON.parse(trimmed);
        }
        catch {
            return false;
        }
    }
    if (!obj || typeof obj !== 'object')
        return false;
    // Explicitly reject gateway failure payloads (including V6 { status: { code: 400, type: "failed" }, error: true, result_code: 102, data: null })
    const statusObj = obj.status && typeof obj.status === 'object' ? obj.status : null;
    const respStatusObj = obj.response?.status && typeof obj.response.status === 'object' ? obj.response.status : null;
    const isErrorObj = obj.error === true ||
        obj.status === false ||
        obj.status === 'false' ||
        obj.status === 'error' ||
        obj.status === 'failed' ||
        obj.success === false ||
        Number(obj.result_code) === 102 ||
        statusObj?.type === 'failed' ||
        Number(statusObj?.code) >= 400 ||
        respStatusObj?.type === 'failed' ||
        Number(respStatusObj?.code) >= 400 ||
        Number(obj.status_code) >= 400 ||
        Number(obj.statusCode) >= 400;
    if (isErrorObj)
        return false;
    // Reject CRIF/Experian payloads or AI analysis summary objects
    if (obj['B2C-REPORT'] || obj.INProfileResponse || obj.bureau_metrics || obj.dpd_analysis) {
        return false;
    }
    const v6Res = obj.data?.result || obj.data?.result_json || obj.result || obj.result_json || {};
    const v6Inner = v6Res?.data || {};
    const hasSteps = Array.isArray(obj.steps) || Array.isArray(obj.data?.steps) || Array.isArray(v6Res?.steps) || Array.isArray(v6Inner?.steps);
    const hasAssets = Boolean(unwrapTransUnionTrueLink(obj) ||
        obj.GetCustomerAssetsResponse ||
        obj.TrueLinkCreditReport ||
        obj.data?.GetCustomerAssetsResponse ||
        obj.data?.TrueLinkCreditReport ||
        obj.data?.result?.GetCustomerAssetsResponse ||
        obj.data?.result?.data?.GetCustomerAssetsResponse ||
        obj.data?.result?.TrueLinkCreditReport ||
        obj.data?.result?.data?.TrueLinkCreditReport ||
        obj.data?.result_json?.TrueLinkCreditReport);
    const hasSummary = Boolean(obj.report_summary || obj.data?.report_summary);
    const hasVendorPdf = Boolean(obj.pdf_url ||
        obj.report_url ||
        obj.cibil_pdf_url ||
        obj.pdf_base64 ||
        obj.data?.pdf_url ||
        obj.data?.report_url ||
        obj.data?.cibil_pdf_url ||
        obj.data?.credit_report_link ||
        obj.data?.pdf_base64 ||
        obj.data?.pdfBase64 ||
        obj.data?.reports?.pdf_report?.url ||
        obj.data?.reports?.xaler_pdf_report?.url ||
        obj.data?.reports?.cibil_pdf_report?.url);
    if (hasSteps || hasAssets || hasSummary || hasVendorPdf)
        return true;
    // Accept V6 success envelope with non-null data payload
    const hasV6SuccessData = Boolean((statusObj?.type === 'success' || Number(statusObj?.code) === 200 || Number(obj.result_code) === 101) &&
        obj.data &&
        typeof obj.data === 'object');
    if (hasV6SuccessData)
        return true;
    return Boolean(obj.cibil_score !== undefined ||
        obj.cibilScore !== undefined ||
        obj.data?.cibil_score !== undefined ||
        obj.data?.cibilScore !== undefined ||
        obj.data?.credit_score !== undefined);
}
async function updateLeadsBureauFieldsStrict(poolOrDb, opts) {
    if (!opts.setClauses || opts.setClauses.length === 0)
        return;
    const uid = toPositiveInt(opts.userId);
    const lid = extractNumericLeadId(opts.leadId);
    const leadNum = opts.leadNumber && typeof opts.leadNumber === 'string' && !/^\d+$/.test(opts.leadNumber.trim())
        ? opts.leadNumber.trim()
        : null;
    const targetDb = poolOrDb || db_1.default;
    if (lid) {
        if (uid) {
            await targetDb.query(`UPDATE leads SET ${opts.setClauses.join(', ')} WHERE id = ? AND (user_id IS NULL OR user_id = 0 OR user_id = ?)`, [...opts.setParams, lid, uid]);
        }
        else {
            await targetDb.query(`UPDATE leads SET ${opts.setClauses.join(', ')} WHERE id = ?`, [...opts.setParams, lid]);
        }
        return;
    }
    if (leadNum) {
        if (uid) {
            await targetDb.query(`UPDATE leads SET ${opts.setClauses.join(', ')} WHERE lead_number = ? AND (user_id IS NULL OR user_id = 0 OR user_id = ?)`, [...opts.setParams, leadNum, uid]);
        }
        else {
            await targetDb.query(`UPDATE leads SET ${opts.setClauses.join(', ')} WHERE lead_number = ?`, [...opts.setParams, leadNum]);
        }
        return;
    }
    if (uid) {
        await targetDb.query(`UPDATE leads SET ${opts.setClauses.join(', ')} WHERE user_id = ?`, [...opts.setParams, uid]);
    }
}
