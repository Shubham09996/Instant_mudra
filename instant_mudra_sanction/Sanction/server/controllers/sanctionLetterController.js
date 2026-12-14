"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function (o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
        desc = { enumerable: true, get: function () { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function (o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function (o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function (o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function (o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.syncDigioSanctionStatus = exports.simulateDigioSanctionSigning = exports.digioWebhook = exports.downloadSanctionLetter = exports.viewSanctionLetter = exports.generateSanctionPdfBuffer = exports.rejectSanctionLetter = exports.acceptSanctionLetter = exports.verifySanctionOTP = exports.requestSanctionOTP = exports.getSanctionLetterStatusByLead = exports.getSanctionLetterDetails = void 0;
const db_1 = __importDefault(require("../config/db"));
const crypto_1 = __importDefault(require("crypto"));
const email_service_1 = require("../services/email.service");
const rejectionService_1 = require("../services/rejectionService");
const digioService_1 = require("../services/digioService");
const documentStorage_1 = require("../utils/documentStorage");
const fileUtils_1 = require("../utils/fileUtils");
const sanctionPdfGenerator_1 = require("../utils/sanctionPdfGenerator");
const { resolveLeadRowStrict } = require("../utils/leadIdentifierHelper");
const OTP_EXPIRY_MINUTES = 5;
const MAX_OTP_ATTEMPTS = 5;
const OTP_COOLDOWN_SECONDS = 60;
/**
 * Generate a secure 6-digit OTP.
 */
const generateOTP = () => {
    return crypto_1.default.randomInt(100000, 1000000).toString();
};
/**
 * Hash OTP.
 */
const hashOTP = (otp) => {
    return crypto_1.default.createHash('sha256').update(otp).digest('hex');
};
/**
 * Timing-safe comparison of two hashes.
 */
const compareHashes = (inputHash, storedHash) => {
    const inputBuffer = Buffer.from(inputHash, 'hex');
    const storedBuffer = Buffer.from(storedHash, 'hex');
    if (inputBuffer.length !== storedBuffer.length) {
        return false;
    }
    return crypto_1.default.timingSafeEqual(inputBuffer, storedBuffer);
};
/**
 * Validate action token.
 *
 * We use the action token together with the sanction-letter ID
 * so that a customer cannot simply guess/use another sanction letter ID.
 */
const getSanctionLetterByIdAndToken = async (id, actionToken) => {
    const [rows] = await db_1.default.query(`
      SELECT
        sl.id,
        sl.lead_id,
        sl.status,
        sl.action_token,
        sl.otp_hash,
        sl.otp_expires_at,
        sl.otp_attempts,
        sl.otp_requested_at,
        sl.accepted_at,
        sl.accepted_via,
        COALESCE(l.user_id, u.id) AS user_id,
        COALESCE(l.mobile, u.mobile_number) AS mobile_number,
        COALESCE(l.email, u.email) AS email,
        COALESCE(l.name, u.name, 'Customer') AS customerName
      FROM sanction_letters sl
      LEFT JOIN leads l
        ON sl.lead_id = l.lead_number
        OR sl.lead_id = CAST(l.id AS CHAR)
      LEFT JOIN users u
        ON u.id = l.user_id
        OR sl.lead_id = CAST(u.id AS CHAR)
      WHERE sl.id = ?
        AND sl.action_token = ?
      LIMIT 1
    `, [id, actionToken]);
    if (!Array.isArray(rows) || rows.length === 0) {
        return null;
    }
    return rows[0];
};
/**
 * GET /api/sanction-letter/:token
 *
 * Used when customer opens the link from email.
 */
const getSanctionLetterDetails = async (req, res) => {
    try {
        const token = String(req.params.token || '').trim();
        if (!token) {
            return res.status(400).json({
                success: false,
                message: 'Invalid sanction letter token',
            });
        }
        const [rows] = await db_1.default.query(`
        SELECT
          sl.id,
          sl.lead_id,
          sl.status,
          sl.otp_attempts,
          sl.otp_requested_at,
          COALESCE(l.user_id, u.id) AS user_id,
          COALESCE(l.mobile, u.mobile_number) AS mobile_number,
          COALESCE(l.email, u.email) AS email,
          COALESCE(l.name, u.name, 'Customer') AS customerName
        FROM sanction_letters sl
        LEFT JOIN leads l
          ON sl.lead_id = l.lead_number
          OR sl.lead_id = CAST(l.id AS CHAR)
        LEFT JOIN users u
          ON u.id = l.user_id
          OR sl.lead_id = CAST(u.id AS CHAR)
        WHERE sl.action_token = ?
        LIMIT 1
      `, [token]);
        if (!Array.isArray(rows) || rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Invalid or expired token',
            });
        }
        const sl = rows[0];
        const mobile = sl.mobile_number
            ? String(sl.mobile_number)
            : '';
        const maskedWhatsapp = mobile
            ? `${mobile.slice(0, 2)}******${mobile.slice(-2)}`
            : null;
        return res.json({
            success: true,
            sanctionLetterId: sl.id,
            leadId: sl.lead_id,
            customerName: sl.customerName,
            status: sl.status,
            maskedWhatsapp,
            otpAttempts: Number(sl.otp_attempts || 0),
            otpRequestedAt: sl.otp_requested_at,
            loanAgreementReady: sl.status === 'ACCEPTED',
        });
    }
    catch (error) {
        console.error('getSanctionLetterDetails error:', error instanceof Error ? error.message : error);
        return res.status(500).json({
            success: false,
            message: 'Internal server error',
        });
    }
};
exports.getSanctionLetterDetails = getSanctionLetterDetails;
/**
 * Resolve lead, user, reloan record, and cycle-aware sanction_letters candidate IDs.
 * Strictly separates Fresh/R0 lookups from Reloan (R1+) lookups when requestedCycle is specified.
 */
const resolveLeadAndReloanContext = async (rawLeadId, requestedCycle = null) => {
    const raw = String(rawLeadId || '').trim();
    const explicitCycleMatch = raw.match(/-(R\d+)$/i);
    const reqCycleUpper = String(requestedCycle || '').trim().toUpperCase();
    const isForcedFresh = reqCycleUpper === 'FRESH' || reqCycleUpper === 'R0';
    const isForcedReloan = reqCycleUpper.startsWith('R') && reqCycleUpper !== 'R0';

    const baseRaw = raw.replace(/-R\d+$/i, '');
    const numericMatch = baseRaw.match(/\d+/);
    const cleanNum = numericMatch ? Number(numericMatch[0]) : 0;

    let userId = cleanNum;
    let leadNum = baseRaw;
    let appId = cleanNum;
    let leadDbStatus = null;
    let isLeadReloan = Boolean(explicitCycleMatch || isForcedReloan);

    const candLeads = Array.from(new Set([
        raw,
        baseRaw,
        cleanNum,
        String(cleanNum),
        `LEAD-${cleanNum}`,
        `FL-LEAD-${cleanNum}`,
        `GP-LEAD-${cleanNum}`,
        baseRaw.replace(/^FL-/, ''),
        baseRaw.replace(/^GP-/, ''),
        `FL-${baseRaw}`,
        `GP-${baseRaw}`
    ])).filter(Boolean);

    let reloanRecord = null;
    try {
        const resolvedLead = await resolveLeadRowStrict(db_1.default, baseRaw || raw, {
            selectCols: 'id, user_id, lead_number, status, is_reloan, reloan_cycle',
            preferKind: 'LEAD_ID'
        });
        if (resolvedLead) {
            userId = resolvedLead.user_id || resolvedLead.id || cleanNum;
            leadNum = resolvedLead.lead_number || baseRaw;
            appId = resolvedLead.id || cleanNum;
            leadDbStatus = resolvedLead.status;
            if (!isForcedFresh && (resolvedLead.is_reloan || resolvedLead.reloan_cycle)) {
                isLeadReloan = true;
            }
            candLeads.push(leadNum, String(appId), `LEAD-${resolvedLead.id}`);
        }
        if (!isForcedFresh) {
            const [rRows] = await db_1.default.query(
                `SELECT * FROM reloans WHERE lead_id = ? OR lead_id = ? OR (user_id = ? AND user_id > 0) ORDER BY id DESC LIMIT 1`,
                [appId, leadNum, userId]
            );
            if (Array.isArray(rRows) && rRows.length > 0) {
                reloanRecord = rRows[0];
                isLeadReloan = true;
            }
        }
    } catch (e) { }

    if (isForcedFresh) {
        isLeadReloan = false;
    }

    const cycleTag = isLeadReloan
        ? String((isForcedReloan ? reqCycleUpper : null) || explicitCycleMatch?.[1] || reloanRecord?.reloan_cycle || 'R1').toUpperCase()
        : (reqCycleUpper === 'R0' ? 'R0' : 'FRESH');

    const cycleCandidates = isLeadReloan ? [
        `${leadNum}-${cycleTag}`,
        `${baseRaw}-${cycleTag}`,
        `${cleanNum}-${cycleTag}`,
        `${appId}-${cycleTag}`,
        `APP-${cleanNum}-${cycleTag}`,
        `APP-${leadNum}-${cycleTag}`,
        `LN-LEAD-${cleanNum}-${cycleTag}`,
        `${leadNum}-R1`,
        `${cleanNum}-R1`,
        `APP-${cleanNum}-R1`,
        `LN-LEAD-${cleanNum}-R1`,
        reloanRecord?.reloan_number
    ] : [];

    // Do NOT include userId as a bare lead_id string unless appId === userId, to prevent lead_id/user_id collision
    const baseCandidates = [
        raw,
        baseRaw,
        leadNum,
        String(appId),
        ...(Number(appId) === Number(userId) && userId > 0 ? [String(userId)] : []),
        `L${userId}`,
        `LEAD-${cleanNum}`,
        `LN-LEAD-${cleanNum}`,
        `LN-${cleanNum}`
    ];

    const sanctionCandidates = Array.from(new Set([
        ...cycleCandidates,
        ...baseCandidates
    ].filter(Boolean).map(String)));

    return {
        raw,
        baseRaw,
        cleanNum,
        userId,
        leadNum,
        appId,
        leadDbStatus,
        reloanRecord,
        isLeadReloan,
        isForcedFresh,
        cycleTag,
        sanctionCandidates,
        baseCandidates: Array.from(new Set(baseCandidates.filter(Boolean).map(String)))
    };
};

/**
 * Sync leads, reloans (if reloan), and credit_manager_lead_workflows to SANCTION_ACCEPTED.
 */
const syncSanctionAcceptedTables = async (conn, { rawTargetLead, appId = 0, userId = 0, leadNum = '', reloanId = 0, isReloan = false }) => {
    const rawStr = String(rawTargetLead || leadNum || '').trim();
    const isReloanTarget = Boolean(isReloan || /-R\d+$/i.test(rawStr) || reloanId > 0);
    const baseStr = rawStr.replace(/-R\d+$/i, '');
    const digitsMatch = baseStr.match(/\d+/);
    const numId = digitsMatch ? Number(digitsMatch[0]) : 0;

    let resolvedAppId = Number(appId) || 0;
    let resolvedUserId = Number(userId) || 0;
    let resolvedLeadNum = leadNum || baseStr;

    if (!resolvedAppId || !resolvedUserId) {
        try {
            const matchedLead = await resolveLeadRowStrict(conn, baseStr || rawStr, {
                selectCols: 'id, user_id, lead_number, is_reloan',
                preferKind: 'LEAD_ID'
            });
            if (matchedLead) {
                resolvedAppId = resolvedAppId || matchedLead.id || 0;
                resolvedUserId = resolvedUserId || matchedLead.user_id || matchedLead.id || 0;
                resolvedLeadNum = matchedLead.lead_number || resolvedLeadNum;
            }
        } catch { }
    }

    const effectiveAppId = resolvedAppId || numId;
    const effectiveUserId = resolvedUserId || numId;

    await conn.query(
        `UPDATE leads SET status = IF(UPPER(status) IN ('DISBURSED', 'CLOSED', 'APPROVED'), status, 'SANCTION_ACCEPTED'),
            current_stage = IF(UPPER(status) IN ('DISBURSED', 'CLOSED', 'APPROVED'), current_stage, 'SANCTION'),
            credit_status = IF(UPPER(status) IN ('DISBURSED', 'CLOSED', 'APPROVED'), credit_status, 'SANCTION_ACCEPTED'),
            updated_at = NOW()
         WHERE ${resolvedAppId > 0 ? 'id = ?' : '(lead_number = ? OR lead_number = ? OR (user_id = ? AND user_id > 0))'}`,
        resolvedAppId > 0 ? [resolvedAppId] : [resolvedLeadNum, baseStr, effectiveUserId]
    );
    if (isReloanTarget) {
        await conn.query(
            `UPDATE reloans SET status = IF(UPPER(status) IN ('DISBURSED', 'CLOSED', 'APPROVED'), status, 'SANCTION_ACCEPTED'),
                current_stage = IF(UPPER(status) IN ('DISBURSED', 'CLOSED', 'APPROVED'), current_stage, 'SANCTION_ACCEPTED'),
                updated_at = NOW()
             WHERE id = ? OR reloan_number = ? OR lead_id = ? OR lead_id = ? OR (user_id = ? AND user_id > 0)
                OR id = (SELECT current_reloan_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1)`,
            [reloanId || 0, rawStr, effectiveAppId, String(effectiveAppId), effectiveUserId, effectiveAppId, resolvedLeadNum]
        );
    }
    await conn.query(
        `UPDATE credit_manager_lead_workflows SET workflow_status = IF(UPPER(workflow_status) IN ('DISBURSED', 'APPROVED'), workflow_status, 'sanction_accepted'),
            case_status = IF(UPPER(case_status) IN ('DISBURSED', 'APPROVED'), case_status, 'SANCTION_ACCEPTED'),
            updated_at = NOW()
         WHERE application_id = ? OR user_id = ?`,
        [effectiveAppId, effectiveUserId]
    );
};

/**
 * GET /api/sanction-letter/status/:leadId
 *
 * Used by the admin/frontend side to determine
 * whether the loan agreement can be activated.
 */
const getSanctionLetterStatusByLead = async (req, res) => {
    try {
        const rawLeadId = String(req.params.leadId || '').trim();
        if (!rawLeadId) {
            return res.status(400).json({
                success: false,
                message: 'Lead ID is required',
            });
        }
        const requestedCycle = req.query?.cycle || (req.query?.is_reloan === '0' ? 'FRESH' : null);
        const ctx = await resolveLeadAndReloanContext(rawLeadId, requestedCycle);
        const { cleanNum, userId, leadNum, appId, leadDbStatus, reloanRecord, isLeadReloan, sanctionCandidates } = ctx;

        // 1. Check sanction_letters table directly (strictly separated between Fresh and Reloan)
        try {
            let querySql;
            let queryParams;
            if (isLeadReloan) {
                querySql = reloanRecord?.created_at
                    ? `SELECT id, lead_id, status, action_token, accepted_at, accepted_via, sent_at, updated_at, created_at, digio_document_id, signing_url FROM sanction_letters 
                       WHERE (lead_id IN (?) OR lead_id LIKE ? OR lead_id LIKE ?)
                         AND (lead_id LIKE '%-R%' OR created_at >= ? OR updated_at >= ? OR accepted_at >= ?)
                       ORDER BY (lead_id LIKE '%-R%') DESC, (status = 'ACCEPTED') DESC, (digio_document_id IS NOT NULL AND digio_document_id != '') DESC, id DESC LIMIT 1`
                    : `SELECT id, lead_id, status, action_token, accepted_at, accepted_via, sent_at, updated_at, created_at, digio_document_id, signing_url FROM sanction_letters 
                       WHERE (lead_id IN (?) OR lead_id LIKE ? OR lead_id LIKE ?)
                       ORDER BY (lead_id LIKE '%-R%') DESC, (status = 'ACCEPTED') DESC, (digio_document_id IS NOT NULL AND digio_document_id != '') DESC, id DESC LIMIT 1`;
                queryParams = reloanRecord?.created_at
                    ? [sanctionCandidates, `${leadNum}-R%`, `${cleanNum}-R%`, reloanRecord.created_at, reloanRecord.created_at, reloanRecord.created_at]
                    : [sanctionCandidates, `${leadNum}-R%`, `${cleanNum}-R%`];
            } else {
                querySql = `SELECT id, lead_id, status, action_token, accepted_at, accepted_via, sent_at, updated_at, created_at, digio_document_id, signing_url FROM sanction_letters 
                            WHERE lead_id IN (?) AND lead_id NOT LIKE '%-R%'
                            ORDER BY (status = 'ACCEPTED') DESC, (digio_document_id IS NOT NULL AND digio_document_id != '') DESC, id DESC LIMIT 1`;
                queryParams = [sanctionCandidates];
            }
            const [slRows] = await db_1.default.query(querySql, queryParams);
            if (Array.isArray(slRows) && slRows.length > 0 && slRows[0].status) {
                let slStatus = String(slRows[0].status).toUpperCase();
                let acceptedAt = slStatus === 'ACCEPTED' ? (slRows[0].accepted_at || slRows[0].updated_at) : null;
                let acceptedVia = slRows[0].accepted_via;

                // Proactively check Digio if SENT or OTP_PENDING and digio_document_id is present
                if ((slStatus === 'SENT' || slStatus === 'OTP_PENDING') && slRows[0].digio_document_id) {
                    try {
                        const digioDetails = await (0, digioService_1.getDigioDocumentDetails)(slRows[0].digio_document_id);
                        if ((0, digioService_1.isDigioDocumentSigned)(digioDetails)) {
                            let signedPdfBuffer = null;
                            try {
                                signedPdfBuffer = await (0, digioService_1.downloadPDFFromDigio)(slRows[0].digio_document_id);
                            } catch (dErr) {
                                console.warn('[sanctionLetterController] Digio signed PDF download note:', dErr.message);
                            }
                            await db_1.default.query(
                                `UPDATE sanction_letters SET pdf_data = COALESCE(?, pdf_data), status = 'ACCEPTED', accepted_via = 'DIGIO_AADHAAR_ESIGN', accepted_at = NOW(), signed_at = NOW() WHERE id = ?`,
                                [signedPdfBuffer, slRows[0].id]
                            );
                            if (signedPdfBuffer && signedPdfBuffer.length > 0) {
                                const targetUid = userId || cleanNum || 1;
                                (0, documentStorage_1.saveCustomerDocument)({
                                    userId: targetUid,
                                    leadId: leadNum || slRows[0].lead_id,
                                    docType: 'SANCTION_LETTER',
                                    fileName: `${targetUid}_sanction_letter_accepted.pdf`,
                                    pdfBuffer: signedPdfBuffer,
                                    uploadedBy: 'Customer',
                                    panelSource: 'CUSTOMER_DOCUMENTS',
                                    metadata: { 
                                        status: 'SIGNED', 
                                        acceptedVia: 'DIGIO_AADHAAR_ESIGN', 
                                        digioDocumentId: slRows[0].digio_document_id,
                                        applicationId: appId,
                                        source: 'DIGIO_STATUS_POLL',
                                        signedAt: new Date().toISOString()
                                    }
                                }).catch((e) => console.warn('[getSanctionLetterStatusByLead auto-save note]:', e.message));
                                console.log(`✓ [getSanctionLetterStatusByLead] Saved signed Sanction Letter to customer_documents for User ${targetUid}`);
                            }
                            // Sync lead, reloan, workflow using resolved IDs
                            await syncSanctionAcceptedTables(db_1.default, {
                                rawTargetLead: slRows[0].lead_id,
                                appId,
                                userId,
                                leadNum,
                                reloanId: reloanRecord?.id || 0,
                                isReloan: isLeadReloan
                            });
                            slStatus = 'ACCEPTED';
                            acceptedAt = new Date();
                            acceptedVia = 'DIGIO_AADHAAR_ESIGN';
                        }
                    } catch (digioPollErr) {
                        console.warn('[sanctionLetterController] Digio polling note:', digioPollErr?.message);
                    }
                }

                let resolvedSigningUrl = slRows[0].signing_url || null;
                if (!resolvedSigningUrl && slRows[0].action_token) {
                    let frontendBase = process.env.SANCTION_BASE_URL || process.env.APP_BASE_URL || process.env.FRONTEND_URL || 'http://localhost:5001';
                    if (!frontendBase.startsWith('http')) {
                        frontendBase = `https://${frontendBase}`;
                    }
                    resolvedSigningUrl = `${frontendBase.replace(/\/+$/, '')}/loan-action/approve/${slRows[0].action_token}`;
                }

                return res.json({
                    success: true,
                    status: slStatus,
                    sanctionStatus: slStatus,
                    acceptedAt: slStatus === 'ACCEPTED' ? acceptedAt : null,
                    acceptedVia: acceptedVia,
                    sentAt: slRows[0].sent_at || slRows[0].updated_at || slRows[0].created_at || null,
                    loanAgreementReady: slStatus === 'ACCEPTED',
                    digioDocumentId: slRows[0].digio_document_id || null,
                    signingUrl: resolvedSigningUrl,
                });
            }
        } catch (slErr) {
            console.warn('sanction_letters query error:', slErr.message);
        }

        // For active reloan leads, check if the current reloan record itself has progressed to sanction/agreement stage
        if (reloanRecord?.created_at) {
            const relStatus = String(reloanRecord.status || '').toUpperCase();
            if ([
                'SANCTION_ACCEPTED',
                'AGREEMENT_SENT',
                'AGREEMENT_ACCEPTED',
                'AGREEMENT_SIGNED',
                'SENT_TO_ACCOUNTS',
                'SENT_TO_ACCOUNT',
                'DISBURSED'
            ].includes(relStatus)) {
                return res.json({
                    success: true,
                    status: 'ACCEPTED',
                    sanctionStatus: 'ACCEPTED',
                    acceptedAt: reloanRecord.updated_at,
                    loanAgreementReady: true,
                });
            }
            if (relStatus === 'SANCTION_SENT') {
                return res.json({
                    success: true,
                    status: 'SENT',
                    sanctionStatus: 'SENT',
                    loanAgreementReady: false,
                });
            }
            return res.json({
                success: true,
                status: 'NOT_SENT',
                sanctionStatus: 'NOT_SENT',
                acceptedAt: null,
                loanAgreementReady: false,
            });
        }

        // 2. Check leads table status directly (only for non-reloan customers)
        const normalizedDbStatus = String(leadDbStatus || '').toUpperCase();
        if ([
            'SANCTION_ACCEPTED',
            'AGREEMENT_SENT',
            'AGREEMENT_ACCEPTED',
            'AGREEMENT_SIGNED',
            'SENT_TO_ACCOUNTS',
            'DISBURSED'
        ].includes(normalizedDbStatus)) {
            return res.json({
                success: true,
                status: 'ACCEPTED',
                sanctionStatus: 'ACCEPTED',
                loanAgreementReady: true,
            });
        }
        if (normalizedDbStatus === 'SANCTION_SENT') {
            return res.json({
                success: true,
                status: 'SENT',
                sanctionStatus: 'SENT',
                loanAgreementReady: false,
            });
        }
        if (normalizedDbStatus.startsWith('REJECT')) {
            return res.json({
                success: true,
                status: 'REJECTED',
                sanctionStatus: 'REJECTED',
                loanAgreementReady: false,
            });
        }

        // 3. Optional fallback to credit_manager_lead_workflows
        try {
            const [wfRows] = await db_1.default.query(`
            SELECT wf.case_status, wf.workflow_status, wf.cam_locked, wf.updated_at
            FROM credit_manager_lead_workflows wf
            WHERE (wf.user_id = ? AND ? > 0) OR (wf.application_id = ? AND ? > 0)
            ORDER BY wf.id DESC
            LIMIT 1
          `, [userId, userId, appId, appId]);
            const caseStatus = String(wfRows?.[0]?.case_status || wfRows?.[0]?.workflow_status || '').toLowerCase();
            if (caseStatus === 'sanction_accepted' || caseStatus === 'agreement_signed' || caseStatus === 'disbursed') {
                return res.json({
                    success: true,
                    status: 'ACCEPTED',
                    sanctionStatus: 'ACCEPTED',
                    acceptedAt: wfRows[0].updated_at,
                    acceptedVia: 'EMAIL_OTP',
                    loanAgreementReady: true,
                });
            }
            if (caseStatus === 'sanction_sent' || caseStatus === 'sent') {
                return res.json({
                    success: true,
                    status: 'SENT',
                    sanctionStatus: 'SENT',
                    acceptedAt: null,
                    acceptedVia: null,
                    loanAgreementReady: false,
                });
            }
        } catch (wfErr) { }

        return res.json({
            success: true,
            status: null,
            sanctionStatus: 'NOT_SENT',
            loanAgreementReady: false,
        });
    }
    catch (error) {
        console.error('getSanctionLetterStatusByLead error:', error instanceof Error ? error.message : error);
        return res.json({
            success: true,
            status: null,
            sanctionStatus: 'NOT_SENT',
            loanAgreementReady: false,
        });
    }
};
exports.getSanctionLetterStatusByLead = getSanctionLetterStatusByLead;
/**
 * POST /api/sanction-letter/:id/request-otp
 *
 * IMPORTANT:
 * Body must contain:
 *
 * {
 *   "actionToken": "token-from-email-link"
 * }
 */
const requestSanctionOTP = async (req, res) => {
    try {
        const id = String(req.params.id || '').trim();
        const actionToken = String(req.body?.actionToken || '').trim();
        if (!id || !actionToken) {
            return res.status(400).json({
                success: false,
                message: 'Sanction letter ID and action token are required',
            });
        }
        /**
         * Fetch sanction letter using BOTH ID and action token.
         */
        const sl = await getSanctionLetterByIdAndToken(id, actionToken);
        if (!sl) {
            return res.status(404).json({
                success: false,
                message: 'Invalid sanction letter',
            });
        }
        /**
         * Already accepted.
         */
        if (sl.status === 'ACCEPTED') {
            return res.status(400).json({
                success: false,
                message: 'Sanction letter is already accepted',
            });
        }
        /**
         * Only allow OTP for valid sanction-letter states.
         *
         * Adjust these states if your database uses different names.
         */
        const allowedStatuses = [
            'SENT',
            'OTP_PENDING',
        ];
        if (!allowedStatuses.includes(sl.status)) {
            return res.status(400).json({
                success: false,
                message: `OTP cannot be requested when sanction letter status is ${sl.status}`,
            });
        }
        if (!sl.email) {
            return res.status(400).json({
                success: false,
                message: 'Customer email not found',
            });
        }
        /**
         * Cooldown check.
         */
        if (sl.otp_requested_at) {
            const now = Date.now();
            const lastRequested = new Date(sl.otp_requested_at).getTime();
            const secondsSince = (now - lastRequested) / 1000;
            if (secondsSince < OTP_COOLDOWN_SECONDS) {
                const remaining = Math.ceil(OTP_COOLDOWN_SECONDS - secondsSince);
                return res.status(429).json({
                    success: false,
                    message: `Please wait ${remaining} seconds before requesting a new OTP.`,
                    retryAfter: remaining,
                });
            }
        }
        /**
         * Generate OTP.
         */
        const otp = generateOTP();
        const otpHash = hashOTP(otp);
        const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
        const targetEmail = sl.email || process.env.EMAIL_USER || 'support@friendlysalary.com';

        /**
         * Send the Email OTP (WhatsApp removed)
         */
        try {
            await (0, email_service_1.sendOtpEmail)(targetEmail, otp, sl.customerName || 'Customer', 'Sanction Letter Acceptance');
            console.log(`✓ [Sanction OTP] Dispatched email to ${targetEmail}`);
        }
        catch (emailError) {
            console.error('Email OTP delivery failed:', emailError instanceof Error ? emailError.message : emailError);
            return res.status(502).json({
                success: false,
                message: 'Unable to send OTP through Email. Please try again later.',
            });
        }

        /**
         * Save the OTP information.
         */
        await db_1.default.query(`
        UPDATE sanction_letters
        SET
          status = 'OTP_PENDING',
          otp_hash = ?,
          otp_expires_at = ?,
          otp_attempts = 0,
          otp_requested_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND action_token = ?
      `, [otpHash, expiresAt, id, actionToken]);

        const maskedEmail = targetEmail.includes('@') ? targetEmail.replace(/(.{2})(.*)(?=@)/, (_m, a, b) => a + '*'.repeat(b.length)) : targetEmail;
        return res.json({
            success: true,
            message: `An OTP has been sent to your registered email (${maskedEmail}).`,
            expiresInMinutes: OTP_EXPIRY_MINUTES,
            cooldown: OTP_COOLDOWN_SECONDS,
            ...(process.env.NODE_ENV !== 'production' && { devOtp: otp })
        });
    }
    catch (error) {
        console.error('requestSanctionOTP error:', error instanceof Error ? error.message : error);
        return res.status(500).json({
            success: false,
            message: 'Internal server error',
        });
    }
};
exports.requestSanctionOTP = requestSanctionOTP;
/**
 * POST /api/sanction-letter/:id/verify-otp
 *
 * Body:
 *
 * {
 *   "otp": "123456",
 *   "actionToken": "token-from-email-link"
 * }
 */
const verifySanctionOTP = async (req, res) => {
    const connection = await db_1.default.getConnection();
    try {
        const id = String(req.params.id || '').trim();
        const actionToken = String(req.body?.actionToken || '').trim();
        const otp = String(req.body?.otp || '').trim();
        /**
         * Validate input.
         */
        if (!id || !actionToken) {
            return res.status(400).json({
                success: false,
                message: 'Sanction letter ID and action token are required',
            });
        }
        if (!/^\d{6}$/.test(otp)) {
            return res.status(400).json({
                success: false,
                message: 'OTP must be a 6-digit number',
            });
        }
        /**
         * Start transaction.
         *
         * FOR UPDATE prevents two simultaneous OTP verification
         * requests from modifying the same sanction letter.
         */
        await connection.beginTransaction();
        const [rows] = await connection.query(`
        SELECT
          id,
          lead_id,
          status,
          action_token,
          otp_hash,
          otp_expires_at,
          otp_attempts,
          accepted_at,
          accepted_via
        FROM sanction_letters
        WHERE id = ?
          AND action_token = ?
        LIMIT 1
        FOR UPDATE
      `, [id, actionToken]);
        if (!Array.isArray(rows) || rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: 'Invalid sanction letter',
            });
        }
        const sl = rows[0];
        /**
         * Already accepted.
         */
        if (sl.status === 'ACCEPTED') {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: 'Sanction letter is already accepted',
            });
        }
        /**
         * OTP must have been requested.
         */
        if (!sl.otp_hash || !sl.otp_expires_at) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: 'No active OTP request found',
            });
        }
        /**
         * Maximum attempts.
         */
        const attempts = Number(sl.otp_attempts || 0);
        if (attempts >= MAX_OTP_ATTEMPTS) {
            await connection.rollback();
            return res.status(429).json({
                success: false,
                message: 'Maximum verification attempts exceeded. Please request a new OTP.',
            });
        }
        /**
         * Check expiry.
         */
        const expiresAt = new Date(sl.otp_expires_at).getTime();
        if (Date.now() > expiresAt) {
            /**
             * Clear expired OTP.
             */
            await connection.query(`
          UPDATE sanction_letters
          SET
            otp_hash = NULL,
            otp_expires_at = NULL,
            otp_attempts = 0
          WHERE id = ?
            AND action_token = ?
        `, [id, actionToken]);
            await connection.commit();
            return res.status(400).json({
                success: false,
                message: 'OTP has expired. Please request a new OTP.',
            });
        }
        /**
         * Hash submitted OTP.
         */
        const inputHash = hashOTP(otp);
        /**
         * Timing-safe comparison.
         */
        const isValidOTP = compareHashes(inputHash, String(sl.otp_hash));
        if (!isValidOTP) {
            /**
             * Increment attempts atomically while row is locked.
             */
            await connection.query(`
          UPDATE sanction_letters
          SET otp_attempts = otp_attempts + 1
          WHERE id = ?
            AND action_token = ?
        `, [id, actionToken]);
            await connection.commit();
            const remainingAttempts = Math.max(0, MAX_OTP_ATTEMPTS - (attempts + 1));
            return res.status(400).json({
                success: false,
                message: 'Invalid OTP',
                remainingAttempts,
            });
        }
        /**
         * SUCCESS
         *
         * IMPORTANT:
         *
         * We update ONLY sanction_letters.
         *
         * We DO NOT modify:
         * - lead status
         * - application status
         * - loan status
         */
        await connection.query(`
        UPDATE sanction_letters
        SET
          status = 'ACCEPTED',
          otp_hash = NULL,
          otp_expires_at = NULL,
          otp_attempts = 0,
          accepted_at = CURRENT_TIMESTAMP,
          accepted_via = 'EMAIL_OTP'
        WHERE id = ?
          AND action_token = ?
      `, [id, actionToken]);

        // Also sync workflow status in credit_manager_lead_workflows
        // Sync credit_manager_lead_workflows, leads, and reloans to SANCTION_ACCEPTED
        try {
            await syncSanctionAcceptedTables(connection, { rawTargetLead: sl.lead_id });
        } catch (wfErr) { }

        await connection.commit();

        // Auto-save accepted sanction letter to cPanel documents directory
        try {
            const { generate14PageSanctionPdf } = await Promise.resolve().then(() => __importStar(require('../utils/sanctionPdfGenerator')));
            generate14PageSanctionPdf(sl.lead_id).catch(e => console.warn('[verifySanctionOTP auto-save PDF]:', e.message));
        } catch (genErr) { }

        return res.json({
            success: true,
            message: 'Sanction letter accepted successfully',
            sanctionLetterStatus: 'ACCEPTED',
            loanAgreementReady: true,
        });
    }
    catch (error) {
        /**
         * Roll back transaction if anything failed.
         */
        try {
            await connection.rollback();
        }
        catch {
            // Ignore rollback errors.
        }
        console.error('verifySanctionOTP error:', error instanceof Error ? error.message : error);
        return res.status(500).json({
            success: false,
            message: 'Internal server error',
        });
    }
    finally {
        connection.release();
    }
};
exports.verifySanctionOTP = verifySanctionOTP;
const acceptSanctionLetter = async (req, res) => {
    const connection = await db_1.default.getConnection();
    try {
        const { id } = req.params;
        await connection.query(`UPDATE sanction_letters SET status = 'ACCEPTED', accepted_at = CURRENT_TIMESTAMP WHERE id = ?`, [id]);
        try {
            const [slRows] = await connection.query(`SELECT lead_id FROM sanction_letters WHERE id = ?`, [id]);
            if (slRows && slRows.length > 0) {
                const targetLead = slRows[0].lead_id;
                await syncSanctionAcceptedTables(connection, { rawTargetLead: targetLead });

                // Auto-save accepted sanction letter: prefer Digio signed PDF if available
                try {
                    const [slDoc] = await connection.query(`SELECT digio_document_id FROM sanction_letters WHERE id = ?`, [id]);
                    let digioPdf = null;
                    if (slDoc && slDoc.length > 0 && slDoc[0].digio_document_id) {
                        try {
                            const { downloadPDFFromDigio } = require('../services/digioService');
                            digioPdf = await downloadPDFFromDigio(slDoc[0].digio_document_id);
                        } catch (dErr) { }
                    }
                    if (digioPdf && digioPdf.length > 0) {
                        await connection.query(`UPDATE sanction_letters SET pdf_data = ?, accepted_via = 'DIGIO_AADHAAR_ESIGN', signed_at = NOW() WHERE id = ?`, [digioPdf, id]);
                        const { saveCustomerDocument } = require('../utils/documentStorage');
                        const cleanNum = Number(String(targetLead).replace(/\D/g, '')) || 1;
                        await saveCustomerDocument({
                            userId: cleanNum,
                            leadId: targetLead,
                            docType: 'SANCTION_LETTER',
                            fileName: `${cleanNum}_sanction_letter_accepted.pdf`,
                            pdfBuffer: digioPdf,
                            uploadedBy: 'Customer',
                            panelSource: 'CUSTOMER_DOCUMENTS',
                            metadata: {
                                status: 'SIGNED',
                                acceptedVia: 'DIGIO_AADHAAR_ESIGN',
                                digioDocumentId: slDoc?.[0]?.digio_document_id || '',
                                signedAt: new Date().toISOString()
                            }
                        });
                    } else {
                        const { generate14PageSanctionPdf } = await Promise.resolve().then(() => __importStar(require('../utils/sanctionPdfGenerator')));
                        await generate14PageSanctionPdf(targetLead);
                    }
                } catch (genErr) {
                    console.warn('[acceptSanctionLetter auto-save PDF]:', genErr.message);
                }
            }
        } catch (syncErr) { }
        await connection.commit();
        return res.json({ success: true, message: 'Accepted' });
    }
    catch (error) {
        await connection.rollback();
        return res.status(500).json({ success: false });
    }
    finally {
        connection.release();
    }
};
exports.acceptSanctionLetter = acceptSanctionLetter;
const rejectSanctionLetter = async (req, res) => {
    const connection = await db_1.default.getConnection();
    try {
        const { id, token } = req.params;
        const identifier = id || token || req.body?.id || req.body?.leadId;
        const reason = String(req.body?.reason || req.body?.remarks || 'Borrower declined the Sanction Letter & KFS terms').trim();
        const [rows] = await connection.query(`SELECT * FROM sanction_letters WHERE id = ? OR action_token = ? OR lead_id = ? ORDER BY id DESC LIMIT 1`, [identifier, identifier, identifier]);
        if (rows && rows.length > 0) {
            const sanction = rows[0];
            await connection.query(`UPDATE sanction_letters SET status = 'REJECTED' WHERE id = ?`, [sanction.id]);
            await connection.commit();
            await (0, rejectionService_1.recordRejectedLoan)({
                leadId: sanction.lead_id,
                rejectionReasons: [reason],
                remarks: `Auto-rejected: ${reason}`,
                fraudStatus: 'NOT_FRAUD',
                isPermanentBan: 0,
                canReapplyDays: 45,
                updatedBy: 'CUSTOMER_SANCTION_REJECTION'
            });
        }
        else {
            await connection.commit();
            if (identifier) {
                await (0, rejectionService_1.recordRejectedLoan)({
                    leadId: identifier,
                    rejectionReasons: [reason],
                    remarks: `Auto-rejected: ${reason}`,
                    fraudStatus: 'NOT_FRAUD',
                    isPermanentBan: 0,
                    canReapplyDays: 45,
                    updatedBy: 'CUSTOMER_SANCTION_REJECTION'
                });
            }
        }
        return res.json({ success: true, message: 'Sanction letter rejected' });
    }
    catch (error) {
        await connection.rollback();
        console.error('rejectSanctionLetter error:', error);
        return res.status(500).json({ success: false, message: 'Internal server error' });
    }
    finally {
        connection.release();
    }
};
exports.rejectSanctionLetter = rejectSanctionLetter;
const generateSanctionPdfBuffer = async (leadId, customCamValues = {}) => {
    try {
        delete require.cache[require.resolve('../utils/sanctionPdfGenerator')];
    } catch (e) { }
    const { generate14PageSanctionPdf, generate18PageSanctionPdf } = await Promise.resolve().then(() => __importStar(require('../utils/sanctionPdfGenerator')));
    const fn = generate14PageSanctionPdf || generate18PageSanctionPdf;
    return await fn(leadId, customCamValues);
};
exports.generateSanctionPdfBuffer = generateSanctionPdfBuffer;
const resolveSanctionPdfBuffer = async (rawLeadId, cycle = null, queryParams = {}) => {
    const rawLead = String(rawLeadId || '').trim();
    const cleanNum = Number(rawLead.replace(/\D/g, '')) || 0;
    const requestedCycle = String(cycle || queryParams?.cycle || '').toUpperCase();
    const isReloanRequest = requestedCycle.startsWith('R') && requestedCycle !== 'R0';
    const isCycleR0 = requestedCycle === 'R0' || requestedCycle === 'FRESH';

    const candidateIds = Array.from(new Set([
        rawLead,
        cleanNum,
        String(cleanNum),
        `LEAD-${cleanNum}`,
        `FL-LEAD-${cleanNum}`,
        `GP-LEAD-${cleanNum}`,
        rawLead.replace(/^FL-/, ''),
        rawLead.replace(/^GP-/, ''),
        `FL-${rawLead}`,
        `GP-${rawLead}`
    ])).filter(Boolean);

    let targetLeadNumber = rawLead;
    let targetUserId = cleanNum;
    let applicationId = cleanNum;
    try {
        const [lRows] = await db_1.default.query(
            `SELECT id, user_id, lead_number FROM leads 
             WHERE lead_number IN (?) OR id IN (?) OR user_id IN (?) 
             ORDER BY id DESC LIMIT 1`,
            [candidateIds, [cleanNum, Number(rawLead)].filter(Boolean), [cleanNum, Number(rawLead)].filter(Boolean)]
        );
        if (Array.isArray(lRows) && lRows.length > 0) {
            targetLeadNumber = lRows[0].lead_number || targetLeadNumber;
            targetUserId = lRows[0].user_id || targetUserId;
            applicationId = lRows[0].id || applicationId;
            candidateIds.push(targetLeadNumber, String(targetUserId), String(lRows[0].id), `LEAD-${lRows[0].id}`);
        }
    } catch (e) { }

    let slCandidates = [];
    if (isReloanRequest) {
        slCandidates = [
            `${targetLeadNumber}-${requestedCycle}`,
            `${targetLeadNumber}-R1`,
            `${cleanNum}-${requestedCycle}`,
            `${cleanNum}-R1`,
            `APP-${cleanNum}-${requestedCycle}`,
            `APP-${targetLeadNumber}-${requestedCycle}`
        ];
    } else {
        slCandidates = candidateIds;
    }

    const uniqueCandidates = Array.from(new Set(slCandidates.map(String)));
    let slQuery = `SELECT id, lead_id, pdf_data, status, file_name, digio_document_id FROM sanction_letters WHERE lead_id IN (?)`;
    if (isCycleR0) {
        slQuery += ` AND (file_name NOT LIKE '%reloan%' OR file_name IS NULL) AND lead_id NOT LIKE '%-R%'`;
    }
    slQuery += ` ORDER BY (digio_document_id IS NOT NULL AND digio_document_id != '') DESC, (status = 'ACCEPTED') DESC, id DESC LIMIT 1`;

    const [rows] = await db_1.default.query(slQuery, [uniqueCandidates]);

    const slRow = rows && rows.length > 0 ? rows[0] : null;

    // 1. If slRow has digio_document_id, check if Digio document is signed or download live
    if (slRow && slRow.digio_document_id) {
        // A. If pdf_data is already a valid signed PDF buffer (>90,000 bytes)
        if (slRow.pdf_data && slRow.pdf_data.length > 90000 && slRow.status === 'ACCEPTED') {
            return { pdfBuffer: slRow.pdf_data, isSigned: true, leadNumber: targetLeadNumber };
        }

        try {
            const digioDetails = await (0, digioService_1.getDigioDocumentDetails)(slRow.digio_document_id);
            if ((0, digioService_1.isDigioDocumentSigned)(digioDetails)) {
                const signedBuf = await (0, digioService_1.downloadPDFFromDigio)(slRow.digio_document_id);
                if (signedBuf && signedBuf.length > 5000) {
                    await db_1.default.query(
                        `UPDATE sanction_letters SET pdf_data = ?, status = 'ACCEPTED', accepted_via = 'DIGIO_AADHAAR_ESIGN', accepted_at = NOW(), signed_at = NOW() WHERE id = ?`,
                        [signedBuf, slRow.id]
                    );
                    // Sync lead and workflows
                    await db_1.default.query(`UPDATE leads SET status = 'SANCTION_ACCEPTED', current_stage = 'SANCTION', credit_status = 'SANCTION_ACCEPTED', updated_at = NOW() WHERE id = ? OR lead_number = ?`, [applicationId, targetLeadNumber]);
                    await db_1.default.query(`UPDATE reloans SET status = 'SANCTION_ACCEPTED', current_stage = 'SANCTION_ACCEPTED', updated_at = NOW() WHERE (reloan_number = ? OR lead_id = ? OR lead_id = ?)`, [targetLeadNumber, applicationId, targetUserId]);
                    await db_1.default.query(`UPDATE credit_manager_lead_workflows SET workflow_status = 'sanction_accepted', case_status = 'SANCTION_ACCEPTED', updated_at = NOW() WHERE application_id = ? OR user_id = ?`, [applicationId, targetUserId]);

                    // Save directly into customer_documents physical directory and database
                    try {
                        const docUid = targetUserId || cleanNum || 1;
                        await (0, documentStorage_1.saveCustomerDocument)({
                            userId: docUid,
                            leadId: targetLeadNumber,
                            docType: 'SANCTION_LETTER',
                            fileName: `${docUid}_sanction_letter_accepted.pdf`,
                            pdfBuffer: signedBuf,
                            uploadedBy: 'Customer',
                            panelSource: 'CUSTOMER_DOCUMENTS',
                            metadata: {
                                status: 'SIGNED',
                                acceptedVia: 'DIGIO_AADHAAR_ESIGN',
                                digioDocumentId: slRow.digio_document_id,
                                applicationId,
                                signedAt: new Date().toISOString()
                            }
                        });
                        console.log(`✓ [resolveSanctionPdfBuffer] Saved Digio signed sanction letter to customer_documents for User ${docUid}`);
                    } catch (saveErr) {
                        console.warn('[resolveSanctionPdfBuffer] Document save warning:', saveErr.message);
                    }

                    return { pdfBuffer: signedBuf, isSigned: true, leadNumber: targetLeadNumber };
                }
            }
        } catch (digioErr) {
            console.warn('[resolveSanctionPdfBuffer] Digio live check note:', digioErr.message);
        }
    }

    // 2. If pdf_data is already in DB and is marked ACCEPTED
    if (slRow && slRow.pdf_data && slRow.pdf_data.length > 5000 && slRow.status === 'ACCEPTED') {
        return { pdfBuffer: slRow.pdf_data, isSigned: true, leadNumber: targetLeadNumber };
    }

    // 3. Fallback: Check physical customer_documents disk file ONLY when sanction is ACCEPTED or historical R0
    if (slRow?.status === 'ACCEPTED' || isCycleR0) {
        try {
            const storageDir = (0, fileUtils_1.getStorageDir)();
            const candidateFiles = isReloanRequest ? [
                `${targetUserId}_sanction_letter_${requestedCycle}.pdf`,
                `Sanction_Letter_${targetLeadNumber}_${requestedCycle}.pdf`,
                `${cleanNum}_sanction_letter_${requestedCycle}.pdf`
            ] : [
                `${targetUserId}_sanction_letter_accepted.pdf`,
                `${cleanNum}_sanction_letter_accepted.pdf`,
                `Sanction_Letter_${targetLeadNumber}.pdf`
            ];
            const fsMod = require('fs');
            const pathMod = require('path');
            for (const fname of candidateFiles) {
                const fpath = pathMod.join(storageDir, fname);
                if (fsMod.existsSync(fpath)) {
                    const diskBuf = fsMod.readFileSync(fpath);
                    if (diskBuf && diskBuf.length > 5000) {
                        return { pdfBuffer: diskBuf, isSigned: true, leadNumber: targetLeadNumber };
                    }
                }
            }
        } catch (diskCheckErr) { }
    }

    // 4. Dynamic generation from saved CAM (and explicit query overrides if provided)
    const camOverride = {
        isReloan: isReloanRequest,
        ...(requestedCycle ? { reloanCycle: requestedCycle } : {})
    };
    const qAmount = Number(queryParams.amount || queryParams.loanAmount);
    if (Number.isFinite(qAmount) && qAmount > 0) {
        camOverride.loanApproved = qAmount;
        camOverride.loanAmount = qAmount;
    }
    const qTenure = Number(queryParams.tenure || queryParams.tenureDays);
    if (Number.isFinite(qTenure) && qTenure > 0) {
        camOverride.tenure = qTenure;
        camOverride.tenureDays = qTenure;
    }
    const qRoi = Number(queryParams.roi || queryParams.roiDaily);
    if (Number.isFinite(qRoi) && qRoi > 0) {
        camOverride.roiDailyPercent = qRoi;
    }

    const draftBuf = await (0, exports.generateSanctionPdfBuffer)(targetLeadNumber || rawLead, camOverride);
    const displayLeadNumber = requestedCycle ? `${targetLeadNumber}-${requestedCycle}` : targetLeadNumber;
    return { pdfBuffer: draftBuf, isSigned: isCycleR0, leadNumber: displayLeadNumber };
};

const viewSanctionLetter = async (req, res) => {
    try {
        const cycle = req.query.cycle || (req.query.is_reloan === '1' ? 'R1' : null);
        const { pdfBuffer, leadNumber } = await resolveSanctionPdfBuffer(req.params.leadId, cycle, req.query);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="SanctionLetter-L${leadNumber || req.params.leadId}.pdf"`);
        res.send(pdfBuffer);
    }
    catch (err) {
        console.error('viewSanctionLetter error:', err);
        res.status(400).json({ success: false, message: err.message || 'Failed to generate sanction letter PDF' });
    }
};
exports.viewSanctionLetter = viewSanctionLetter;

const downloadSanctionLetter = async (req, res) => {
    try {
        const cycle = req.query.cycle || (req.query.is_reloan === '1' ? 'R1' : null);
        const { pdfBuffer, leadNumber } = await resolveSanctionPdfBuffer(req.params.leadId, cycle, req.query);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="SanctionLetter-L${leadNumber || req.params.leadId}.pdf"`);
        res.send(pdfBuffer);
    }
    catch (err) {
        console.error('downloadSanctionLetter error:', err);
        res.status(400).json({ success: false, message: err.message || 'Failed to generate sanction letter PDF' });
    }
};
exports.downloadSanctionLetter = downloadSanctionLetter;

/**
 * Digio Webhook Handler for Sanction Letters
 */
const digioWebhook = async (req, res) => {
    try {
        const documentId = req.body?.payload?.document?.id ||
            req.body?.id ||
            req.body?.document_id ||
            req.body?.doc_id ||
            req.query?.document_id ||
            req.query?.doc_id;
        const leadIdParam = req.params.leadId || req.body?.leadId || req.query?.leadId;

        let sanction = null;
        if (documentId) {
            const [rows] = await db_1.default.query(
                `SELECT id, lead_id, file_name, mime_type, status, digio_document_id, signing_url, sent_at FROM sanction_letters WHERE digio_document_id = ? ORDER BY id DESC LIMIT 1`,
                [documentId]
            );
            if (rows && rows.length > 0) {
                sanction = rows[0];
            }
        }
        if (!sanction && leadIdParam) {
            const cleanLead = String(leadIdParam).trim();
            const cleanNum = Number(cleanLead.replace(/\D/g, '')) || 0;
            const [rows] = await db_1.default.query(
                `SELECT id, lead_id, file_name, mime_type, status, digio_document_id, signing_url, sent_at FROM sanction_letters WHERE lead_id = ? OR lead_id = ? ORDER BY id DESC LIMIT 1`,
                [cleanLead, cleanNum]
            );
            if (rows && rows.length > 0) {
                sanction = rows[0];
            }
        }
        if (!sanction) {
            // Forward to loanAgreementController if it belongs to loan agreement
            try {
                const { digioWebhook: agreementDigioWebhook } = require('./loanAgreementController');
                if (typeof agreementDigioWebhook === 'function') {
                    return agreementDigioWebhook(req, res);
                }
            } catch (fErr) {}
            return res.status(404).json({ success: false, message: 'Sanction letter / Agreement not found for webhook.' });
        }

        const eventType = String(req.body?.event ||
            req.body?.status ||
            req.body?.payload?.document?.status ||
            req.body?.payload?.document?.agreement_status ||
            '').toLowerCase();

        if (['declined', 'rejected', 'expired', 'failed', 'cancelled'].includes(eventType)) {
            await db_1.default.query(`UPDATE sanction_letters SET status = 'REJECTED' WHERE id = ?`, [sanction.id]);
            await (0, rejectionService_1.recordRejectedLoan)({
                leadId: sanction.lead_id,
                rejectionReasons: [`Customer did not accept / declined Sanction Letter on Digio (${eventType})`],
                remarks: `Auto-rejected: Customer declined Sanction Letter on Digio`,
                fraudStatus: 'NOT_FRAUD',
                isPermanentBan: 0,
                canReapplyDays: 45,
                updatedBy: 'DIGIO_SANCTION_LETTER_SYSTEM'
            });
            return res.status(200).json({ success: true, message: `Sanction letter rejected/failed due to ${eventType}.` });
        }

        // Download signed PDF
        let webhookUserId = null;
        let webhookLeadNum = String(sanction.lead_id || '').replace(/-R\d+$/i, '');
        let webhookAppId = null;
        try {
            const cleanNum = Number(webhookLeadNum.replace(/\D/g, '')) || 0;
            const [lRows] = await db_1.default.query(
                `SELECT id, user_id, lead_number FROM leads WHERE lead_number = ? OR lead_number = ? OR id = ? OR user_id = ? LIMIT 1`,
                [sanction.lead_id, webhookLeadNum, cleanNum, cleanNum]
            );
            if (Array.isArray(lRows) && lRows.length > 0) {
                webhookUserId = lRows[0].user_id || lRows[0].id;
                webhookLeadNum = lRows[0].lead_number || webhookLeadNum;
                webhookAppId = lRows[0].id;
            }
        } catch (uErr) {}
        const cleanUid = webhookUserId || Number(webhookLeadNum.replace(/\D/g, '')) || 1;

        try {
            const signedPdfBuffer = await (0, digioService_1.downloadPDFFromDigio)(sanction.digio_document_id);
            if (signedPdfBuffer && signedPdfBuffer.length > 0) {
                await db_1.default.query(
                    `UPDATE sanction_letters SET pdf_data = ?, status = 'ACCEPTED', accepted_via = 'DIGIO_AADHAAR_ESIGN', accepted_at = NOW(), signed_at = NOW() WHERE id = ?`,
                    [signedPdfBuffer, sanction.id]
                );

                await (0, documentStorage_1.saveCustomerDocument)({
                    userId: cleanUid,
                    leadId: webhookLeadNum,
                    docType: 'SANCTION_LETTER',
                    fileName: `${cleanUid}_sanction_letter_accepted.pdf`,
                    pdfBuffer: signedPdfBuffer,
                    uploadedBy: 'Customer',
                    panelSource: 'CUSTOMER_DOCUMENTS',
                    metadata: { 
                        status: 'SIGNED', 
                        acceptedVia: 'DIGIO_AADHAAR_ESIGN', 
                        digioDocumentId: sanction.digio_document_id,
                        applicationId: webhookAppId,
                        source: 'DIGIO_WEBHOOK',
                        signedAt: new Date().toISOString()
                    }
                });
                console.log(`✓ [sanctionLetterController digioWebhook] Successfully saved signed Sanction Letter to customer_documents for User ${cleanUid} (Lead: ${webhookLeadNum})`);
            } else {
                await db_1.default.query(
                    `UPDATE sanction_letters SET status = 'ACCEPTED', accepted_via = 'DIGIO_AADHAAR_ESIGN', accepted_at = NOW(), signed_at = NOW() WHERE id = ?`,
                    [sanction.id]
                );
            }
        } catch (downErr) {
            console.warn('[sanctionLetterController] Digio webhook signed PDF download note:', downErr.message);
            await db_1.default.query(
                `UPDATE sanction_letters SET status = 'ACCEPTED', accepted_via = 'DIGIO_AADHAAR_ESIGN', accepted_at = NOW(), signed_at = NOW() WHERE id = ?`,
                [sanction.id]
            );
        }

        try {
            await syncSanctionAcceptedTables(db_1.default, {
                rawTargetLead: sanction.lead_id,
                appId: webhookAppId || 0,
                userId: cleanUid,
                leadNum: webhookLeadNum
            });
        } catch (syncErr) {
            console.warn('[sanctionLetterController digioWebhook sync note]:', syncErr.message);
        }

        return res.status(200).json({ success: true, message: 'Sanction letter webhook processed successfully and status updated.' });
    } catch (error) {
        console.error('sanctionLetterController digioWebhook error:', error);
        return res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
};
exports.digioWebhook = digioWebhook;

/**
 * Manual sync of Sanction Letter signing status directly with Digio API
 */
const syncDigioSanctionStatus = async (req, res) => {
    try {
        const rawLeadId = req.params.leadId || req.body?.leadId || req.query?.leadId;
        if (!rawLeadId) {
            return res.status(400).json({ success: false, message: 'leadId is required' });
        }

        const requestedCycle = req.body?.cycle || req.query?.cycle || (req.query?.is_reloan === '0' ? 'FRESH' : null);
        const ctx = await resolveLeadAndReloanContext(rawLeadId, requestedCycle);
        const { cleanNum, userId, leadNum, appId, reloanRecord, isLeadReloan, sanctionCandidates, baseCandidates } = ctx;

        // 1. Check sanction_letters table (strictly separated between Fresh and Reloan)
        let slQuery;
        let slParams;
        if (isLeadReloan) {
            slQuery = reloanRecord?.created_at
                ? `SELECT id, lead_id, status, action_token, digio_document_id, signing_url, file_name, created_at, updated_at 
                   FROM sanction_letters 
                   WHERE (lead_id IN (?) OR lead_id = ? OR lead_id LIKE ? OR lead_id LIKE ?)
                     AND (lead_id LIKE '%-R%' OR created_at >= ? OR updated_at >= ? OR accepted_at >= ?)
                   ORDER BY (lead_id LIKE '%-R%') DESC, (digio_document_id IS NOT NULL AND digio_document_id != '') DESC, (status = 'ACCEPTED') DESC, id DESC LIMIT 1`
                : `SELECT id, lead_id, status, action_token, digio_document_id, signing_url, file_name, created_at, updated_at 
                   FROM sanction_letters 
                   WHERE (lead_id IN (?) OR lead_id = ? OR lead_id LIKE ? OR lead_id LIKE ?)
                   ORDER BY (lead_id LIKE '%-R%') DESC, (digio_document_id IS NOT NULL AND digio_document_id != '') DESC, (status = 'ACCEPTED') DESC, id DESC LIMIT 1`;
            slParams = reloanRecord?.created_at
                ? [sanctionCandidates, String(rawLeadId), `${leadNum}-R%`, `${cleanNum}-R%`, reloanRecord.created_at, reloanRecord.created_at, reloanRecord.created_at]
                : [sanctionCandidates, String(rawLeadId), `${leadNum}-R%`, `${cleanNum}-R%`];
        } else {
            slQuery = `SELECT id, lead_id, status, action_token, digio_document_id, signing_url, file_name, created_at, updated_at 
                       FROM sanction_letters 
                       WHERE (lead_id IN (?) OR lead_id = ?) AND lead_id NOT LIKE '%-R%'
                       ORDER BY (digio_document_id IS NOT NULL AND digio_document_id != '') DESC, (status = 'ACCEPTED') DESC, id DESC LIMIT 1`;
            slParams = [baseCandidates, String(rawLeadId)];
        }

        const [slRows] = await db_1.default.query(slQuery, slParams);

        let docId = slRows?.[0]?.digio_document_id || req.body?.documentId || req.query?.documentId;
        let slRow = slRows?.[0] || null;

        if (!docId && slRow?.signing_url) {
            const match = slRow.signing_url.match(/(DID[a-zA-Z0-9_-]+)/);
            if (match) docId = match[1];
        }

        // 1b. Legacy/cross-tag fallback: if Fresh lead was previously dispatched under -R1 (or vice versa), find row with digio_document_id
        if (!docId) {
            const [fallbackSlRows] = await db_1.default.query(
                `SELECT id, lead_id, status, action_token, digio_document_id, signing_url, file_name, created_at, updated_at
                 FROM sanction_letters
                 WHERE (lead_id IN (?) OR lead_id LIKE ? OR lead_id LIKE ?)
                   AND (digio_document_id IS NOT NULL AND digio_document_id != '' OR signing_url LIKE '%DID%')
                 ORDER BY id DESC LIMIT 1`,
                [sanctionCandidates, `${leadNum}-R%`, `${cleanNum}-R%`]
            );
            if (Array.isArray(fallbackSlRows) && fallbackSlRows.length > 0) {
                slRow = fallbackSlRows[0];
                docId = slRow.digio_document_id;
                if (!docId && slRow.signing_url) {
                    const match = slRow.signing_url.match(/(DID[a-zA-Z0-9_-]+)/);
                    if (match) docId = match[1];
                }
            }
        }

        // 2. If not found in sanction_letters, check loan_agreements
        if (!docId) {
            const [agRows] = await db_1.default.query(
                `SELECT id, lead_id, status, digio_document_id, signing_url FROM loan_agreements WHERE lead_id IN (?) OR lead_id = ? ORDER BY id DESC LIMIT 1`,
                [sanctionCandidates, String(rawLeadId)]
            );
            if (agRows && agRows.length > 0) {
                docId = agRows[0].digio_document_id;
                if (!docId && agRows[0].signing_url) {
                    const match = agRows[0].signing_url.match(/(DID[a-zA-Z0-9_-]+)/);
                    if (match) docId = match[1];
                }
            }
        }

        // 3. Also check customer_documents metadata
        if (!docId) {
            const [docRows] = await db_1.default.query(
                `SELECT metadata FROM customer_documents WHERE (user_id = ? OR lead_id IN (?)) AND (doc_type = 'SANCTION_LETTER' OR doc_type LIKE '%SANCTION%') AND metadata IS NOT NULL ORDER BY id DESC LIMIT 1`,
                [userId || cleanNum, sanctionCandidates]
            );
            if (docRows && docRows.length > 0) {
                try {
                    const meta = typeof docRows[0].metadata === 'string' ? JSON.parse(docRows[0].metadata) : docRows[0].metadata;
                    if (meta?.digioDocumentId) docId = meta.digioDocumentId;
                } catch (e) {}
            }
        }

        if (!docId) {
            return res.status(404).json({
                success: false,
                message: 'No Digio Document ID found for this lead. Please send the sanction letter via Digio first.'
            });
        }

        console.log(`[syncDigioSanctionStatus] Calling Digio API for document ID: ${docId} (Lead: ${rawLeadId})...`);
        const digioDetails = await (0, digioService_1.getDigioDocumentDetails)(docId);
        const isSigned = (0, digioService_1.isDigioDocumentSigned)(digioDetails);
        const digioAgreementStatus = String(digioDetails.agreement_status || digioDetails.status || 'PENDING').toUpperCase();

        if (isSigned) {
            let signedPdfBuffer = null;
            try {
                signedPdfBuffer = await (0, digioService_1.downloadPDFFromDigio)(docId);
            } catch (dErr) {
                console.warn('[syncDigioSanctionStatus] Digio signed PDF download note:', dErr.message);
            }

            if (slRow) {
                await db_1.default.query(
                    `UPDATE sanction_letters SET pdf_data = COALESCE(?, pdf_data), digio_document_id = COALESCE(digio_document_id, ?), status = 'ACCEPTED', accepted_via = 'DIGIO_AADHAAR_ESIGN', accepted_at = NOW(), signed_at = NOW(), updated_at = NOW() WHERE id = ?`,
                    [signedPdfBuffer, docId, slRow.id]
                );
            }

            const cleanUid = userId || cleanNum || 1;
            const targetLeadNum = leadNum || String(slRow?.lead_id || rawLeadId).replace(/-R\d+$/i, '');
            const targetAppId = appId || cleanNum;

            if (signedPdfBuffer && signedPdfBuffer.length > 0) {
                try {
                    await (0, documentStorage_1.saveCustomerDocument)({
                        userId: cleanUid,
                        leadId: targetLeadNum,
                        docType: 'SANCTION_LETTER',
                        fileName: `${cleanUid}_sanction_letter_accepted.pdf`,
                        pdfBuffer: signedPdfBuffer,
                        uploadedBy: 'Customer',
                        panelSource: 'CUSTOMER_DOCUMENTS',
                        metadata: {
                            status: 'SIGNED',
                            acceptedVia: 'DIGIO_AADHAAR_ESIGN',
                            digioDocumentId: docId,
                            applicationId: targetAppId,
                            source: 'DIGIO_MANUAL_SYNC',
                            signedAt: new Date().toISOString()
                        }
                    });
                } catch (saveErr) {
                    console.warn('[syncDigioSanctionStatus save doc error]:', saveErr.message);
                }
            }

            // Sync leads, reloans, and workflow tables without overwriting advanced post-sanction statuses
            try {
                await syncSanctionAcceptedTables(db_1.default, {
                    rawTargetLead: slRow?.lead_id || targetLeadNum,
                    appId: targetAppId,
                    userId: cleanUid,
                    leadNum: targetLeadNum,
                    reloanId: reloanRecord?.id || 0,
                    isReloan: isLeadReloan
                });
            } catch (dbErr) {
                console.warn('[syncDigioSanctionStatus db sync note]:', dbErr.message);
            }

            return res.json({
                success: true,
                isSigned: true,
                status: 'ACCEPTED',
                sanctionStatus: 'ACCEPTED',
                digioStatus: digioAgreementStatus,
                digioDocumentId: docId,
                message: '✓ Digio signature verified! Sanction Letter status has been updated to ACCEPTED.'
            });
        } else {
            return res.json({
                success: true,
                isSigned: false,
                status: slRow?.status || 'SENT',
                sanctionStatus: slRow?.status || 'SENT',
                digioStatus: digioAgreementStatus,
                digioDocumentId: docId,
                message: `Digio status is "${digioAgreementStatus}". Borrower has not yet completed the Aadhaar eSign.`
            });
        }
    } catch (apiErr) {
        console.error('[syncDigioSanctionStatus Digio API error]:', apiErr?.response?.data || apiErr.message);
        return res.status(502).json({
            success: false,
            message: `Failed to communicate with Digio API: ${apiErr?.response?.data?.message || apiErr.message}`
        });
    }
};
exports.syncDigioSanctionStatus = syncDigioSanctionStatus;

/**
 * Simulate Digio Signing for Sanction Letter
 */
const simulateDigioSanctionSigning = async (req, res) => {
    try {
        const leadId = req.params.leadId;
        const cleanNum = Number(String(leadId).replace(/\D/g, '')) || 0;
        const [rows] = await db_1.default.query(`SELECT id, lead_id FROM sanction_letters WHERE lead_id = ? OR lead_id = ? ORDER BY id DESC LIMIT 1`, [leadId, cleanNum]);
        if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Sanction letter not found' });
        }
        await db_1.default.query(`UPDATE sanction_letters SET status = 'ACCEPTED', accepted_via = 'SIMULATED_DIGIO_AADHAAR', accepted_at = NOW(), signed_at = NOW() WHERE id = ?`, [rows[0].id]);
        await db_1.default.query(`UPDATE leads SET status = 'SANCTION_ACCEPTED', current_stage = 'SANCTION', credit_status = 'SANCTION_ACCEPTED', updated_at = NOW() WHERE lead_number = ? OR id = ?`, [leadId, cleanNum]);
        await db_1.default.query(`UPDATE reloans SET status = 'SANCTION_ACCEPTED', current_stage = 'SANCTION_ACCEPTED', updated_at = NOW() WHERE reloan_number = ? OR lead_id = ?`, [leadId, cleanNum]);
        await db_1.default.query(`UPDATE credit_manager_lead_workflows SET workflow_status = 'sanction_accepted', case_status = 'SANCTION_ACCEPTED', updated_at = NOW() WHERE application_id = ?`, [cleanNum]);
        return res.status(200).json({ success: true, message: `Simulated Digio Aadhaar eSign success for sanction letter ${leadId}` });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};
exports.simulateDigioSanctionSigning = simulateDigioSanctionSigning;
