"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.simulateLoanAgreementReject = exports.rejectLoanAgreement = exports.simulateDigioSigning = exports.getAgreementStatus = exports.viewAgreement = exports.downloadAgreement = exports.digioWebhook = exports.generateAndSendAgreement = exports.generateAgreementPdfBuffer = exports.buildAgreementTemplateData = void 0;
const db_1 = __importDefault(require("../config/db"));
const sanctionPdfGenerator_1 = require("../utils/sanctionPdfGenerator");
const documentStorage_1 = require("../utils/documentStorage");
const fileUtils_1 = require("../utils/fileUtils");
const token_service_1 = require("../services/token.service");
const email_service_1 = require("../services/email.service");
const rejectionService_1 = require("../services/rejectionService");
const aprCalculator_1 = require("../utils/aprCalculator");
const digioService_1 = require("../services/digioService");
const sanctionRoleHelper_1 = require("../utils/sanctionRoleHelper");
const { resolveLeadRowStrict } = require("../utils/leadIdentifierHelper");
const { resolvePublicBackendUrl, sanitizePublicUrl } = require("../utils/urlHelper");
/**
 * 1. Generate PDF
 * 2. Store in loan_agreements
 * 3. Send to Digio
 * 4. Update Digio request details
 * 5. Email customer
 */
const buildAgreementTemplateData = async (leadId, customCamValues, customLeadData) => {
    let dbCam = {};
    let dbUser = {};
    let dbProfile = {};
    let dbAadhaar = {};
    let dbBank = {};
    try {
        const cleanLeadId = String(leadId || '').trim();
        const cleanNum = Number(cleanLeadId.replace(/\D/g, '')) || 0;
        const foundLead = await resolveLeadRowStrict(db_1.default, cleanLeadId, {
            selectCols: 'id, user_id, lead_number, name, mobile, email, pan_number, requested_amount, approved_amount, loan_purpose, status',
            preferKind: 'LEAD_ID'
        });
        const targetUserId = foundLead?.user_id || cleanNum || 0;

        let foundUser = null;
        if (targetUserId > 0) {
            const [uRows] = await db_1.default.query(
                `SELECT u.id, u.name, u.email, u.mobile_number, u.pan_number, u.aadhaar_number,
                        u.current_address, u.city, u.state, u.pincode,
                        u.bank_name, u.account_number, u.ifsc_code, u.branch_name, u.account_holder_name
                 FROM users u
                 WHERE u.id = ? LIMIT 1`,
                [targetUserId]
            );
            if (Array.isArray(uRows) && uRows.length > 0) {
                foundUser = uRows[0];
            }
        }

        const addressParts = [foundUser?.current_address, foundUser?.city, foundUser?.state, foundUser?.pincode].filter(Boolean);
        const resolvedAddress = addressParts.length > 0 ? addressParts.join(', ') : (foundUser?.current_address || 'N/A');

        dbUser = {
            id: foundUser?.id || targetUserId,
            lead_number: foundLead?.lead_number || cleanLeadId,
            application_id: foundLead?.id || cleanNum,
            mobile_number: foundLead?.mobile || foundUser?.mobile_number || 'N/A',
            user_email: foundLead?.email || foundUser?.email || 'support@friendlysalary.com',
            full_name: foundLead?.name || foundUser?.name || 'Borrower',
            resolved_pan: foundLead?.pan_number || foundUser?.pan_number || 'N/A',
            resolved_address: resolvedAddress,
            app_loan_amount: foundLead?.approved_amount || foundLead?.requested_amount || 0,
            bank_name: foundUser?.bank_name || '',
            account_number: foundUser?.account_number || '',
            ifsc_code: foundUser?.ifsc_code || '',
            branch_name: foundUser?.branch_name || '',
            account_holder_name: foundUser?.account_holder_name || foundUser?.name || ''
        };
        dbProfile = dbUser;
        dbAadhaar = dbUser;
        dbBank = dbUser;
    }
    catch (e) {
        console.warn('[buildAgreementTemplateData] note:', e?.message);
    }

    let reloanRecord = null;
    try {
        const cleanLeadId = String(leadId || '').trim();
        const cleanNum = Number(cleanLeadId.replace(/\D/g, '')) || 0;
        const [relRows] = await db_1.default.query(
            `SELECT * FROM reloans WHERE lead_id = ? OR reloan_number = ? OR user_id = ? ORDER BY id DESC LIMIT 1`,
            [dbUser.application_id || cleanNum, cleanLeadId, dbUser.id || 0]
        );
        if (Array.isArray(relRows) && relRows.length > 0) {
            reloanRecord = relRows[0];
        }
    } catch (rErr) {}

    try {
        const camLeadCondition = reloanRecord?.created_at
            ? `(user_id = ? OR lead_id = ? OR application_id = ?) AND created_at >= ?`
            : `user_id = ? OR lead_id = ? OR application_id = ?`;
        const camParams = reloanRecord?.created_at
            ? [dbUser.id || Number(leadId) || 0, String(leadId), dbUser.application_id || Number(leadId) || 0, reloanRecord.created_at]
            : [dbUser.id || Number(leadId) || 0, String(leadId), dbUser.application_id || Number(leadId) || 0];

        const [camRows] = await db_1.default.query(`SELECT * FROM cam_details WHERE ${camLeadCondition} ORDER BY id DESC LIMIT 1`, camParams);
        if (camRows && camRows.length > 0) {
            dbCam = camRows[0];
        }
    }
    catch (e) { }
    const customerName = customLeadData?.name || dbProfile?.full_name || 'Borrower';
    const pan = customLeadData?.pan_number || customLeadData?.pan || dbProfile?.resolved_pan || dbProfile?.pan_number || 'N/A';
    const address = customLeadData?.address || customLeadData?.aadhaar_address || dbAadhaar?.resolved_address || dbProfile?.current_address || dbProfile?.user_address || 'N/A';
    const email = customLeadData?.email || dbProfile?.personal_email || dbUser?.user_email || 'support@friendlysalary.com';
    const mobile = customLeadData?.mobile || dbUser?.mobile_number || 'N/A';
    const reloanAmt = reloanRecord?.approved_amount && Number(reloanRecord.approved_amount) > 0 ? Number(reloanRecord.approved_amount) : (reloanRecord?.requested_amount && Number(reloanRecord.requested_amount) > 0 ? Number(reloanRecord.requested_amount) : null);
    const loanAmount = customCamValues?.loanAmount || customCamValues?.loanApproved || reloanAmt || dbCam.loan_approved || dbCam.loan_amount || dbUser.app_loan_amount || 0;
    const rawRoi = customCamValues?.roiDailyPercent || reloanRecord?.interest_rate || dbCam.roi_daily_percent;
    const roi = Number(rawRoi) > 0 ? Number(rawRoi) : 1;
    const processingFee = Number(customCamValues?.processingFee || dbCam.processing_fee || (customCamValues?.processingFeePercent ? Math.round(Number(loanAmount) * (Number(customCamValues.processingFeePercent) / 100)) : (Number(loanAmount) > 0 ? Math.round(Number(loanAmount) * 0.10) : 0)));
    const gst = Number(customCamValues?.gstOnProcessingFee || dbCam.gst_on_processing_fee || (processingFee > 0 ? Math.round(Number(processingFee) * 0.18) : 0));
    const docCharges = 0;
    const gstDoc = 0;
    const cfCharges = 0;
    const gstCf = 0;
    const totalDeductions = Number((processingFee + gst).toFixed(2));
    const disburseAmount = customCamValues?.disburseAmount ? Number(customCamValues.disburseAmount) : (loanAmount > 0 ? Math.max(0, Number((Number(loanAmount) - totalDeductions).toFixed(2))) : 0);
    const rawTenure = customCamValues?.tenure || reloanRecord?.tenure_days || dbCam.tenure_days;
    const tenure = Number(rawTenure) > 0 ? Number(rawTenure) : 30;
    const interestAmount = (loanAmount > 0 && tenure > 0 && roi > 0)
        ? Number((Number(loanAmount) * (roi / 100) * tenure).toFixed(2))
        : Number(customCamValues?.interestAmount || dbCam.interest_amount || 0);
    const repayAmount = Number((Number(loanAmount) + Number(interestAmount)).toFixed(2));
    const formatDate = (val) => {
        if (!val)
            return new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
        try {
            const d = new Date(val);
            if (isNaN(d.getTime()))
                return String(val);
            return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
        }
        catch {
            return String(val);
        }
    };
    const sanctionDate = formatDate(customCamValues?.disbursalDate || dbCam.disbursal_date);
    const repayDate = formatDate(customCamValues?.repayDate || dbCam.repay_date);
    const aprCalc = (0, aprCalculator_1.calculateLoanApr)({
        loanAmount,
        roiDailyPercent: roi,
        tenureDays: tenure,
        processingFee,
        gstOnProcessingFee: gst,
        documentationCharges: docCharges,
        gstOnDocumentationCharges: gstDoc,
        otherCharges: cfCharges,
        gstOnOtherCharges: gstCf,
        interestAmount,
        disbursalDate: customCamValues?.disbursalDate || dbCam.disbursal_date,
        repayDate: customCamValues?.repayDate || dbCam.repay_date,
        repaymentFrequency: customCamValues?.repaymentFrequency || dbCam.repayment_frequency || 'Bullet',
        repaymentSchedule: customCamValues?.repaymentSchedule
    });
    const apr = aprCalc.aprPercent;
    const numCode = String(dbUser.application_number || dbUser.lead_number || leadId).replace(/\D/g, '').padStart(5, '0') || '00001';
    return {
        agreementNumber: `FNDLO${numCode}`,
        agreementDate: sanctionDate,
        borrowerName: customerName.toUpperCase(),
        borrowerPan: String(pan).toUpperCase(),
        borrowerAddress: address,
        borrowerEmail: email,
        borrowerPhone: mobile,
        lenderName: "WAQT FINANCE PVT LTD",
        nbfcName: "WAQT FINANCE PVT LTD",
        lenderCIN: "U65929DL2021PTC384351",
        lenderGSTIN: "09AAACW1509R1ZX",
        lenderAddress: "BSI Business Park, Sector 63, Noida, UP - 201301",
        lenderPhone: "+91 92170 86610",
        lenderEmail: "customercare@waqtfinance.com",
        lenderWebsite: "www.waqtfinance.com",
        lspName: "Friendly Salary",
        lspAddress: "Plot no 61-A office no 07 , A Block Noida Sec 63 Uttar Pradesh 201301",
        lspPhone: "7669100120",
        lspEmail: "support@friendlysalary.com",
        grievanceOfficerName: "HIMANSHU NEGI",
        grievancePhone: "93104 70684",
        grievanceEmail: "himanshu.negi@friendlysalary.com",
        officeAddress: "Plot no 61-A office no 07 , A Block Noida Sec 63 Uttar Pradesh 201301",
        principalAmount: Number(loanAmount).toFixed(2),
        tenure: String(tenure),
        interestRate: `${(Number(roi) * 365).toFixed(0)}% p.a.`,
        processingFee: Number(processingFee).toFixed(2),
        gst: Number(gst).toFixed(2),
        documentationCharges: Number(docCharges).toFixed(2),
        gstOnDocumentationCharges: Number(gstDoc).toFixed(2),
        documentationChargesTotal: Number(docCharges + gstDoc).toFixed(2),
        cfCharges: Number(cfCharges).toFixed(2),
        gstOnCfCharges: Number(gstCf).toFixed(2),
        cfChargesTotal: Number(cfCharges + gstCf).toFixed(2),
        totalUpfrontDeductions: Number(totalDeductions).toFixed(2),
        disbursedAmount: Number(disburseAmount).toFixed(2),
        dueDate: repayDate,
        repaymentAmount: Number(repayAmount).toFixed(2),
        apr: String(apr),
        purpose: "Personal Loan",
        bankName: customLeadData?.bank_name || customLeadData?.bankName || dbBank?.bank_name || "Designated Bank Account",
        bankAccountNumber: customLeadData?.bank_account_number || customLeadData?.bankAccountNumber || dbBank?.account_number || "Registered Account",
        bankIfsc: customLeadData?.bank_ifsc_code || customLeadData?.ifsc || dbBank?.ifsc_code || "Registered IFSC",
        agreementRecordId: String(dbUser.id || leadId),
        isSigned: false,
    };
};
exports.buildAgreementTemplateData = buildAgreementTemplateData;
const generateAgreementPdfBuffer = async (templateDataOrLeadId, customCamValues = {}) => {
    const leadId = typeof templateDataOrLeadId === 'string' || typeof templateDataOrLeadId === 'number'
        ? templateDataOrLeadId
        : (templateDataOrLeadId?.agreementRecordId || templateDataOrLeadId?.leadId || templateDataOrLeadId?.lead_id || '1');
    return await (0, sanctionPdfGenerator_1.generate14PageSanctionPdf)(leadId, customCamValues);
};
exports.generateAgreementPdfBuffer = generateAgreementPdfBuffer;
/**
 * 1. Generate PDF
 * 2. Store in loan_agreements
 * 3. Send to Digio
 * 4. Update Digio request details
 * 5. Email customer
 */
const generateAndSendAgreement = async (req, res) => {
    try {
        const { email: rawEmail, leadId, camValues, leadData } = req.body;
        if (!leadId) {
            return res.status(400).json({ success: false, message: 'leadId is required' });
        }
        const cleanUid = Number(String(leadId).replace(/\D/g, '')) || 1;

        // Fetch lead & user strictly without lead_id / user_id collision
        const matchedLead = await resolveLeadRowStrict(db_1.default, leadId, {
            selectCols: 'id, user_id, lead_number, name, email, approved_amount, requested_amount, is_reloan',
            preferKind: 'LEAD_ID'
        });
        let foundLead = null;
        if (matchedLead) {
            let uRow = {};
            if (matchedLead.user_id) {
                const [uRes] = await db_1.default.query(`SELECT name, email FROM users WHERE id = ? LIMIT 1`, [matchedLead.user_id]);
                if (Array.isArray(uRes) && uRes.length > 0) uRow = uRes[0];
            }
            foundLead = {
                id: matchedLead.id,
                user_id: matchedLead.user_id,
                lead_number: matchedLead.lead_number,
                is_reloan: matchedLead.is_reloan,
                name: matchedLead.name || uRow.name || 'Customer',
                email: matchedLead.email || uRow.email || '',
                loan_amount: matchedLead.approved_amount || matchedLead.requested_amount || 50000
            };
        }
        let email = (rawEmail && String(rawEmail).includes('@')) ? String(rawEmail).trim() : String(foundLead?.email || '').trim();
        if (!email) {
            return res.status(400).json({ success: false, message: 'Borrower email is required to send loan agreement.' });
        }
        const borrowerName = String(foundLead?.name || leadData?.name || 'Customer').trim();
        const canonicalLeadId = foundLead?.lead_number || String(leadId);

        const isReloanRequest = Boolean(
            req.body.isReloan || 
            req.body.reloanCycle || 
            req.body.camValues?.isReloan || 
            foundLead?.is_reloan
        );
        const reloanCycleTag = req.body.reloanCycle || req.body.camValues?.reloanCycle || 'R1';
        const effectiveAgLeadId = isReloanRequest ? `${canonicalLeadId}-${reloanCycleTag}` : canonicalLeadId;

        // Generate Master 14-page PDF (Same as Sanction Letter template)
        const pdfBuffer = await (0, sanctionPdfGenerator_1.generate14PageSanctionPdf)(canonicalLeadId, camValues);
        const fileName = (0, fileUtils_1.generateUnifiedFilename)(cleanUid, isReloanRequest ? `loan_agreement_${reloanCycleTag}` : 'loan_agreement', 'pdf');

        // Check if record exists for this specific agreement
        let existingAgRows = [];
        if (isReloanRequest) {
            const [rRows] = await db_1.default.query(
                `SELECT id FROM loan_agreements WHERE lead_id = ? OR lead_id = ? ORDER BY id DESC LIMIT 1`,
                [effectiveAgLeadId, `${cleanUid}-${reloanCycleTag}`]
            );
            if (Array.isArray(rRows) && rRows.length > 0) existingAgRows = rRows;
        } else {
            const [rows] = await db_1.default.query(
                `SELECT id FROM loan_agreements WHERE (lead_id = ? OR lead_id = ?) AND lead_id NOT LIKE '%-R%' ORDER BY id DESC LIMIT 1`,
                [canonicalLeadId, String(leadId)]
            );
            if (Array.isArray(rows) && rows.length > 0) existingAgRows = rows;
        }
        let agreementId;

        // Generate action token for agreement acceptance (7 days validity)
        const frontendBase = resolvePublicBackendUrl(req);

        const agreementToken = await (0, token_service_1.createActionToken)(effectiveAgLeadId, 'agreement', 10080);
        const signingUrl = `${frontendBase}/loan-action/agreement/${agreementToken}`;

        // Upload to Digio for Aadhaar eSigning
        let digioDocumentId = null;
        let digioSigningUrl = null;
        try {
            console.log(`[loanAgreementController] Dispatching loan agreement to Digio for Aadhaar eSign (Signer: ${email}, Name: ${borrowerName})...`);
            const digioRes = await (0, digioService_1.uploadPDFToDigio)(pdfBuffer, fileName, email, borrowerName, foundLead?.mobile);
            if (digioRes && digioRes.id) {
                digioDocumentId = digioRes.id;
                console.log(`✓ [loanAgreementController] Digio Aadhaar eSign document created successfully: ${digioDocumentId}`);
                const digioGatewayDomain = (process.env.DIGIO_API_BASE_URL && process.env.DIGIO_API_BASE_URL.includes('ext.digio.in'))
                    ? 'ext.digio.in'
                    : 'app.digio.in';
                const txnId = `TXN${Date.now()}`;
                const signerId = String(email || foundLead?.mobile || '').trim();
                const callbackUrl = encodeURIComponent(`${signingUrl}?status=success&digio_doc_id=${digioDocumentId}`);
                digioSigningUrl = `https://${digioGatewayDomain}/#/gateway/login/${digioDocumentId}/${txnId}/${signerId}?redirect_url=${callbackUrl}`;
            }
        } catch (digioErr) {
            console.warn('[loanAgreementController] Digio upload error/warning:', digioErr?.response?.data || digioErr.message);
        }

        const finalSigningUrl = digioSigningUrl || signingUrl;

        if (Array.isArray(existingAgRows) && existingAgRows.length > 0) {
            agreementId = existingAgRows[0].id;
            await db_1.default.query(`UPDATE loan_agreements 
                SET lead_id = ?, file_name = ?, pdf_data = ?, status = 'SENT', action_token = ?, signing_url = ?, digio_document_id = COALESCE(?, digio_document_id), sent_at = NOW(), created_at = NOW(), updated_at = NOW() 
                WHERE id = ?`, [effectiveAgLeadId, fileName, pdfBuffer, agreementToken, finalSigningUrl, digioDocumentId, agreementId]);
        } else {
            const [insertRes] = await db_1.default.query(`INSERT INTO loan_agreements (lead_id, file_name, mime_type, pdf_data, status, action_token, signing_url, digio_document_id, sent_at) 
                VALUES (?, ?, 'application/pdf', ?, 'SENT', ?, ?, ?, NOW())`, [effectiveAgLeadId, fileName, pdfBuffer, agreementToken, finalSigningUrl, digioDocumentId]);
            agreementId = insertRes.insertId;
        }

        // Update workflow and lead status
        try {
            await db_1.default.query(`UPDATE credit_manager_lead_workflows 
                SET workflow_status = 'agreement_sent', case_status = 'AGREEMENT_SENT', updated_at = NOW() 
                WHERE application_id = ? OR (user_id = ? AND (application_id IS NULL OR application_id = 0 OR application_id = ?))`, [foundLead?.id || 0, foundLead?.user_id || cleanUid || 0, foundLead?.id || 0]);
            await db_1.default.query(`UPDATE leads 
                SET status = 'AGREEMENT_SENT', current_stage = 'SANCTION', credit_status = 'AGREEMENT_SENT', updated_at = NOW() 
                WHERE id = ? OR lead_number = ?`, [foundLead?.id || 0, canonicalLeadId]);
            await db_1.default.query(`UPDATE reloans 
                SET status = 'AGREEMENT_SENT', current_stage = 'AGREEMENT_SENT', updated_at = NOW() 
                WHERE reloan_number = ? OR (lead_id = ? AND (user_id = ? OR user_id IS NULL OR user_id = 0))`, [canonicalLeadId, foundLead?.id || 0, foundLead?.user_id || cleanUid || 0]);
        } catch (wfErr) {
            console.warn('[loanAgreementController] Workflow update note:', wfErr.message);
        }

        // Note: Loan Agreement is ONLY persisted to customer documents after customer has signed it.

        // Send Email with signing link and attached PDF
        const dynamicLoanDetails = {
            loanAmount: foundLead?.loan_amount || camValues?.loanApproved || camValues?.loanAmount || 0,
            tenure: camValues?.tenure || ''
        };

        await (0, email_service_1.sendLoanAgreementEmail)(email, borrowerName, finalSigningUrl, pdfBuffer, dynamicLoanDetails);
        console.log(`✓ [loanAgreementController] Loan Agreement email sent to ${email} with signing link`);

        if (req.user && String(req.user.role || '').toUpperCase().includes('SANCTION')) {
            const targetNumericLead = Number(foundLead?.id || dbUser?.application_id || cleanUid || 0);
            if (targetNumericLead > 0) {
                await (0, sanctionRoleHelper_1.recordSanctionWorkActivity)(
                    db_1.default,
                    targetNumericLead,
                    req.user,
                    'LOAN_AGREEMENT_SENT',
                    `Loan Agreement dispatched to ${email}`
                );
            }
        }

        return res.status(200).json({
            success: true,
            message: digioDocumentId 
                ? `✓ Loan Agreement generated and dispatched via Digio Aadhaar eSign to ${email}.`
                : `✓ Loan Agreement generated and dispatched via email to ${email}.`,
            agreementId,
            digioDocumentId,
            signingUrl: finalSigningUrl
        });
    }
    catch (error) {
        console.error('generateAndSendAgreement error:', error);
        return res.status(500).json({ success: false, message: 'Failed to process loan agreement: ' + error.message, error: error.message });
    }
};
exports.generateAndSendAgreement = generateAndSendAgreement;
/**
 * Helper to check if a Digio document is signed/completed
 */
const isDigioDocumentSigned = (digioDetails) => {
    if (!digioDetails)
        return false;
    const agreementStatus = String(digioDetails.agreement_status || digioDetails.status || '').toLowerCase();
    if (['completed', 'signed', 'signed_and_completed', 'success'].includes(agreementStatus)) {
        return true;
    }
    const signers = Array.isArray(digioDetails.signing_parties) ? digioDetails.signing_parties : (Array.isArray(digioDetails.signers) ? digioDetails.signers : []);
    if (signers.length > 0) {
        const allSigned = signers.every((s) => {
            const st = String(s.status || s.signing_status || '').toLowerCase();
            return ['completed', 'signed', 'success'].includes(st);
        });
        if (allSigned)
            return true;
    }
    return false;
};
exports.isDigioDocumentSigned = isDigioDocumentSigned;
/**
 * Real Digio Webhook Handler
 */
const digioWebhook = async (req, res) => {
    try {
        const leadIdParam = req.params.leadId;
        const documentId = req.body?.payload?.document?.id ||
            req.body?.id ||
            req.body?.document_id ||
            req.body?.doc_id ||
            req.query?.document_id ||
            req.query?.doc_id;
        let agreement = null;
        if (documentId) {
            const [rows] = await db_1.default.query(`SELECT id, lead_id, file_name, mime_type, status, digio_document_id, signing_url, sent_at, signed_at FROM loan_agreements WHERE digio_document_id = ? ORDER BY id DESC LIMIT 1`, [documentId]);
            if (rows.length > 0) {
                agreement = rows[0];
            }
        }
        if (!agreement && (leadIdParam || req.body?.leadId || req.query?.leadId)) {
            const leadId = leadIdParam || req.body?.leadId || req.query?.leadId;
            const [rows] = await db_1.default.query(`SELECT id, lead_id, file_name, mime_type, status, digio_document_id, signing_url, sent_at, signed_at FROM loan_agreements WHERE lead_id = ? ORDER BY id DESC LIMIT 1`, [leadId]);
            if (rows.length > 0) {
                agreement = rows[0];
            }
        }
        if (!agreement) {
            return res.status(404).json({ success: false, message: 'Agreement not found for webhook.' });
        }
        const eventType = String(req.body?.event ||
            req.body?.status ||
            req.body?.payload?.document?.status ||
            req.body?.payload?.document?.agreement_status ||
            '').toLowerCase();
        const isDeclinedOrExpired = ['declined', 'rejected', 'expired', 'failed', 'cancelled'].includes(eventType);
        if (isDeclinedOrExpired) {
            await db_1.default.query(`UPDATE loan_agreements SET status = 'FAILED' WHERE id = ?`, [agreement.id]);
            await (0, rejectionService_1.recordRejectedLoan)({
                leadId: agreement.lead_id,
                rejectionReasons: [`Customer did not accept / ${eventType} Loan Agreement signing on Digio`],
                remarks: `Auto-rejected: Customer did not accept or ${eventType} Loan Agreement on Digio`,
                fraudStatus: 'NOT_FRAUD',
                isPermanentBan: 0,
                canReapplyDays: 45,
                updatedBy: 'DIGIO_LOAN_AGREEMENT_SYSTEM'
            });
            return res.status(200).json({ success: true, message: `Agreement rejected/failed due to ${eventType}. Lead moved to rejected.` });
        }
        // Download signed PDF from Digio
        try {
            const signedPdfBuffer = await (0, digioService_1.downloadPDFFromDigio)(agreement.digio_document_id);
            if (signedPdfBuffer && signedPdfBuffer.length > 0) {
                await db_1.default.query(`UPDATE loan_agreements SET pdf_data = ?, status = 'SIGNED', signed_at = NOW() WHERE id = ?`, [signedPdfBuffer, agreement.id]);
                // Persist to centralized cPanel storage with unified metadata format
                const cleanUid = Number(String(agreement.lead_id).replace(/\D/g, '')) || 1;
                const signedFileName = (0, fileUtils_1.generateUnifiedFilename)(cleanUid, 'signed_loan_agreement', 'pdf');
                await (0, documentStorage_1.saveCustomerDocument)({
                    userId: cleanUid,
                    leadId: agreement.lead_id,
                    docType: 'LOAN_AGREEMENT',
                    fileName: signedFileName,
                    pdfBuffer: signedPdfBuffer,
                    metadata: {
                        status: 'SIGNED',
                        signedAt: new Date().toISOString(),
                        digioDocumentId: agreement.digio_document_id,
                        leadId: agreement.lead_id
                    }
                });
            }
        }
        catch (downloadErr) {
            console.warn("Could not download signed PDF from Digio during webhook:", downloadErr.message);
            await db_1.default.query(`UPDATE loan_agreements SET status = 'SIGNED', signed_at = NOW() WHERE id = ?`, [agreement.id]);
        }

        try {
            const resolvedWhLead = await resolveLeadRowStrict(db_1.default, agreement.lead_id);
            const whAppId = resolvedWhLead?.id || (Number(agreement.lead_id) > 0 ? Number(agreement.lead_id) : 0);
            const whLeadNum = resolvedWhLead?.lead_number || String(agreement.lead_id || '');
            const whUserId = resolvedWhLead?.user_id || 0;
            await db_1.default.query(`UPDATE leads SET status = 'AGREEMENT_ACCEPTED', current_stage = 'SANCTION', credit_status = 'AGREEMENT_SIGNED', updated_at = NOW() WHERE id = ? OR lead_number = ?`, [whAppId, whLeadNum]);
            await db_1.default.query(`UPDATE reloans SET status = 'AGREEMENT_SIGNED', current_stage = 'AGREEMENT_SIGNED', updated_at = NOW() WHERE reloan_number = ? OR (lead_id = ? AND (? = 0 OR user_id = ? OR user_id IS NULL OR user_id = 0))`, [whLeadNum, whAppId, whUserId, whUserId]);
            await db_1.default.query(`UPDATE credit_manager_lead_workflows SET workflow_status = 'agreement_signed', case_status = 'AGREEMENT_SIGNED', updated_at = NOW() WHERE application_id = ?`, [whAppId]);
        } catch (syncErr) {
            console.warn('[digioWebhook sync note]:', syncErr.message);
        }

        return res.status(200).json({ success: true, message: 'Webhook processed successfully and signed PDF updated.' });
    }
    catch (error) {
        console.error('digioWebhook error:', error);
        return res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
};
exports.digioWebhook = digioWebhook;
/**
 * Download stored PDF (attachment)
 */
const downloadAgreement = async (req, res) => {
    try {
        const { leadId } = req.params;
        const cycle = String(req.query.cycle || '').toUpperCase();
        const isReloan = cycle.startsWith('R') && cycle !== 'R0';
        const isCycleR0 = cycle === 'R0' || cycle === 'FRESH';

        let targetId = String(leadId);
        if (isReloan) targetId = `${leadId}-${cycle}`;

        let query = `SELECT id, lead_id, file_name, mime_type, pdf_data, status, digio_document_id FROM loan_agreements WHERE lead_id = ? OR lead_id = ?`;
        if (isCycleR0) query += ` AND lead_id NOT LIKE '%-R%'`;
        query += ` ORDER BY id DESC LIMIT 1`;

        const [rows] = await db_1.default.query(query, [targetId, leadId]);
        let pdfData = rows.length > 0 ? rows[0].pdf_data : null;
        let agreementStatus = rows.length > 0 ? rows[0].status : 'DRAFT';

        // Always generate fresh dynamic master 14-page replica unless verified signed PDF exists
        if (!pdfData || agreementStatus !== 'SIGNED' || pdfData.length < 5000) {
            const camVals = isReloan ? {
                loanApproved: Number(req.query.amount) || 63800,
                tenure: Number(req.query.tenure) || 45,
                roiDailyPercent: Number(req.query.roi) || 1.0,
                isReloan: true,
                reloanCycle: cycle
            } : isCycleR0 ? {
                loanApproved: 58000,
                tenure: 30,
                roiDailyPercent: 1.0,
                isReloan: false,
                reloanCycle: 'R0'
            } : {};
            pdfData = await (0, sanctionPdfGenerator_1.generate14PageSanctionPdf)(String(leadId), camVals);
        }
        const downloadFileName = agreementStatus === 'SIGNED'
            ? `Signed-Agreement-L${leadId}${cycle ? `_${cycle}` : ''}.pdf`
            : `Agreement-L${leadId}${cycle ? `_${cycle}` : ''}.pdf`;
        // Persist to customer_documents ONLY if agreement is SIGNED
        if (pdfData && pdfData.length > 0 && agreementStatus === 'SIGNED') {
            (0, documentStorage_1.saveCustomerDocument)({
                leadId: String(leadId),
                docType: 'LOAN_AGREEMENT',
                fileName: downloadFileName,
                pdfBuffer: pdfData,
                metadata: {
                    status: 'SIGNED'
                }
            }).catch(() => { });
        }
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${downloadFileName}"`);
        res.setHeader('Content-Length', pdfData.length);
        res.send(pdfData);
    }
    catch (error) {
        console.error("Error downloading agreement:", error);
        res.status(500).send("Internal server error: " + error.message);
    }
};
exports.downloadAgreement = downloadAgreement;
/**
 * View stored PDF (inline)
 */
const viewAgreement = async (req, res) => {
    try {
        const { leadId } = req.params;
        const cycle = String(req.query.cycle || '').toUpperCase();
        const isReloan = cycle.startsWith('R') && cycle !== 'R0';
        const isCycleR0 = cycle === 'R0' || cycle === 'FRESH';

        let targetId = String(leadId);
        if (isReloan) targetId = `${leadId}-${cycle}`;

        let query = `SELECT id, lead_id, file_name, mime_type, pdf_data, status, digio_document_id FROM loan_agreements WHERE lead_id = ? OR lead_id = ?`;
        if (isCycleR0) query += ` AND lead_id NOT LIKE '%-R%'`;
        query += ` ORDER BY id DESC LIMIT 1`;

        const [rows] = await db_1.default.query(query, [targetId, leadId]);
        let pdfData = rows.length > 0 ? rows[0].pdf_data : null;
        let agreementStatus = rows.length > 0 ? rows[0].status : 'DRAFT';

        // Always generate fresh dynamic master 14-page replica unless verified signed PDF exists
        if (!pdfData || agreementStatus !== 'SIGNED' || pdfData.length < 5000) {
            const camVals = isReloan ? {
                loanApproved: Number(req.query.amount) || 63800,
                tenure: Number(req.query.tenure) || 45,
                roiDailyPercent: Number(req.query.roi) || 1.0,
                isReloan: true,
                reloanCycle: cycle
            } : isCycleR0 ? {
                loanApproved: 58000,
                tenure: 30,
                roiDailyPercent: 1.0,
                isReloan: false,
                reloanCycle: 'R0'
            } : {};
            pdfData = await (0, sanctionPdfGenerator_1.generate14PageSanctionPdf)(String(leadId), camVals);
        }
        const viewFileName = agreementStatus === 'SIGNED'
            ? `Signed-Agreement-L${leadId}${cycle ? `_${cycle}` : ''}.pdf`
            : `Agreement-L${leadId}${cycle ? `_${cycle}` : ''}.pdf`;
        // Persist to customer_documents ONLY if agreement is SIGNED
        if (pdfData && pdfData.length > 0 && agreementStatus === 'SIGNED') {
            (0, documentStorage_1.saveCustomerDocument)({
                leadId: String(leadId),
                docType: 'LOAN_AGREEMENT',
                fileName: viewFileName,
                pdfBuffer: pdfData,
                metadata: {
                    status: 'SIGNED'
                }
            }).catch(() => { });
        }
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${viewFileName}"`);
        res.setHeader('Content-Length', pdfData.length);
        res.send(pdfData);
    }
    catch (error) {
        console.error("Error viewing agreement:", error);
        res.status(500).send("Internal server error: " + error.message);
    }
};
exports.viewAgreement = viewAgreement;
/**
 * Get agreement status for a lead
 */
const getAgreementStatus = async (req, res) => {
    try {
        const rawLeadId = String(req.params.leadId || '').trim();
        const cleanNum = Number(rawLeadId.replace(/\D/g, '')) || 0;
        let leadDbId = 0;
        let userId = 0;
        let leadNum = rawLeadId;
        try {
            const resolved = await resolveLeadRowStrict(db_1.default, rawLeadId, {
                selectCols: 'id, user_id, lead_number, status',
                preferKind: 'LEAD_ID'
            });
            if (resolved) {
                leadDbId = resolved.id;
                userId = resolved.user_id || resolved.id;
                leadNum = resolved.lead_number || rawLeadId;
            }
        } catch (e) {}

        let reloanRecord = null;
        try {
            const [rRows] = await db_1.default.query(
                `SELECT * FROM reloans WHERE lead_id = ? OR lead_id = ? OR user_id = ? ORDER BY id DESC LIMIT 1`,
                [leadDbId, leadNum, userId]
            );
            if (Array.isArray(rRows) && rRows.length > 0) {
                reloanRecord = rRows[0];
            }
        } catch (rErr) {}

        const candidates = [rawLeadId, ...(leadDbId ? [String(leadDbId), `GP-LEAD-${leadDbId}`, `L${leadDbId}`] : []), leadNum, `L${rawLeadId}`, reloanRecord?.reloan_number].filter(Boolean);
        let rows = [];
        try {
            const querySql = reloanRecord?.created_at
                ? `SELECT id, lead_id, status, sent_at, signed_at, digio_document_id, file_name, created_at, updated_at 
                   FROM loan_agreements 
                   WHERE lead_id IN (?) AND (created_at >= ? OR updated_at >= ? OR sent_at >= ? OR signed_at >= ?) 
                   ORDER BY id DESC LIMIT 1`
                : `SELECT id, lead_id, status, sent_at, signed_at, digio_document_id, file_name, created_at, updated_at FROM loan_agreements WHERE lead_id IN (?) ORDER BY id DESC LIMIT 1`;
            const queryParams = reloanRecord?.created_at 
                ? [candidates, reloanRecord.created_at, reloanRecord.created_at, reloanRecord.created_at, reloanRecord.created_at] 
                : [candidates];
            const [r] = await db_1.default.query(querySql, queryParams);
            rows = r || [];
        } catch (tableErr) {
            console.warn("loan_agreements query error:", tableErr.message);
        }

        if (rows.length === 0) {
            // For active reloan leads, check if the current reloan record itself has agreement status
            if (reloanRecord?.created_at) {
                const rSt = String(reloanRecord.status || '').toUpperCase();
                if ([
                    'AGREEMENT_SIGNED', 'AGREEMENT_ACCEPTED'
                ].includes(rSt)) {
                    return res.json({ success: true, agreementStatus: 'SIGNED' });
                }
                if (rSt === 'AGREEMENT_SENT') {
                    return res.json({ success: true, agreementStatus: 'SENT' });
                }
                return res.json({ success: true, agreementStatus: 'DRAFT' });
            }

            // Check leads table to see if agreement status is tracked in workflow (non-reloan leads only)
            try {
                const [lRows] = await db_1.default.query(
                    `SELECT status FROM leads WHERE lead_number = ? OR (id = ? AND ? > 0) LIMIT 1`,
                    [rawLeadId, cleanNum, cleanNum]
                );
                if (lRows && lRows.length > 0) {
                    const st = String(lRows[0].status || '').toUpperCase();
                    if ([
                        'AGREEMENT_SIGNED', 'AGREEMENT_ACCEPTED', 'LOAN_AGREEMENT_ACCEPTED'
                    ].includes(st)) {
                        return res.json({ success: true, agreementStatus: 'SIGNED' });
                    }
                    if (st === 'AGREEMENT_SENT') {
                        return res.json({ success: true, agreementStatus: 'SENT' });
                    }
                }
            } catch (leadErr) { }

            return res.json({ success: true, agreementStatus: 'DRAFT' });
        }
        let agreementData = rows[0];
        if (agreementData && agreementData.signing_url) {
            agreementData.signing_url = sanitizePublicUrl(agreementData.signing_url, req);
        }
        let currentStatus = agreementData.status;
        // If it's SENT, proactively check Digio for updates
        if (currentStatus === 'SENT' && agreementData.digio_document_id) {
            try {
                const digioDetails = await (0, digioService_1.getDigioDocumentDetails)(agreementData.digio_document_id);
                if (isDigioDocumentSigned(digioDetails)) {
                    // Download signed PDF and update DB
                    const signedPdfBuffer = await (0, digioService_1.downloadPDFFromDigio)(agreementData.digio_document_id);
                    if (signedPdfBuffer && signedPdfBuffer.length > 0) {
                        await db_1.default.query(`UPDATE loan_agreements SET pdf_data = ?, status = 'SIGNED', signed_at = NOW() WHERE id = ?`, [signedPdfBuffer, agreementData.id]);
                        // Persist signed agreement to cPanel documents directory
                        const cleanUid = Number(String(agreementData.lead_id).replace(/\D/g, '')) || 1;
                        const signedFileName = (0, fileUtils_1.generateUnifiedFilename)(cleanUid, 'signed_loan_agreement', 'pdf');
                        (0, documentStorage_1.saveCustomerDocument)({
                            userId: cleanUid,
                            leadId: agreementData.lead_id,
                            docType: 'LOAN_AGREEMENT',
                            fileName: signedFileName,
                            pdfBuffer: signedPdfBuffer,
                            metadata: {
                                status: 'SIGNED',
                                signedAt: new Date().toISOString(),
                                digioDocumentId: agreementData.digio_document_id,
                                leadId: agreementData.lead_id
                            }
                        }).catch(() => {});
                    }
                    else {
                        await db_1.default.query(`UPDATE loan_agreements SET status = 'SIGNED', signed_at = NOW() WHERE id = ?`, [agreementData.id]);
                    }
                    currentStatus = 'SIGNED';
                    agreementData.status = 'SIGNED';
                    agreementData.signed_at = new Date();

                    try {
                        await db_1.default.query(`UPDATE leads SET status = 'AGREEMENT_ACCEPTED', current_stage = 'SANCTION', credit_status = 'AGREEMENT_SIGNED', updated_at = NOW() WHERE id = ? OR lead_number = ?`, [agreementData.lead_id, agreementData.lead_id]);
                        await db_1.default.query(`UPDATE reloans SET status = 'AGREEMENT_SIGNED', current_stage = 'AGREEMENT_SIGNED', updated_at = NOW() WHERE (reloan_number = ? OR lead_id = ? OR lead_id = (SELECT id FROM leads WHERE lead_number = ? OR id = ? LIMIT 1))`, [agreementData.lead_id, Number(agreementData.lead_id) || 0, agreementData.lead_id, Number(agreementData.lead_id) || 0]);
                        await db_1.default.query(`UPDATE credit_manager_lead_workflows SET workflow_status = 'agreement_signed', case_status = 'AGREEMENT_SIGNED', updated_at = NOW() WHERE application_id = ?`, [agreementData.lead_id]);
                    } catch (syncErr) { }
                }
            }
            catch (err) {
                console.error("Proactive Digio sync failed:", err.message);
            }
        }
        return res.json({
            success: true,
            agreementStatus: currentStatus,
            data: agreementData,
            downloadUrl: `/api/loan-agreements/${rawLeadId}/download`,
            viewUrl: `/api/loan-agreements/${rawLeadId}/view`
        });
    }
    catch (error) {
        console.error("Error getting agreement status:", error);
        res.json({ success: true, agreementStatus: 'DRAFT' });
    }
};
exports.getAgreementStatus = getAgreementStatus;
/**
 * Simulate Digio signing (development / testing tool)
 */
const simulateDigioSigning = async (req, res) => {
    try {
        const rawLeadId = String(req.params.leadId || '').trim();
        const cleanNum = Number(rawLeadId.replace(/\D/g, '')) || 0;
        let candidates = [rawLeadId];
        if (cleanNum > 0) candidates.push(String(cleanNum));

        let foundLead = null;
        try {
            const [lRows] = await db_1.default.query(
                `SELECT id, lead_number, user_id FROM leads 
                 WHERE id = ? OR lead_number = ? 
                 ORDER BY (id = ?) DESC LIMIT 1`,
                [cleanNum, rawLeadId, cleanNum]
            );
            if (Array.isArray(lRows) && lRows.length > 0) {
                foundLead = lRows[0];
            } else if (cleanNum > 0) {
                const [uRows] = await db_1.default.query(
                    `SELECT id, lead_number, user_id FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1`,
                    [cleanNum]
                );
                if (Array.isArray(uRows) && uRows.length > 0) {
                    foundLead = uRows[0];
                }
            }
            if (foundLead) {
                if (foundLead.lead_number) candidates.push(foundLead.lead_number);
                if (foundLead.id) candidates.push(String(foundLead.id));
                if (foundLead.user_id) candidates.push(String(foundLead.user_id));
            }
        } catch (e) { }
        candidates = Array.from(new Set(candidates));

        const [rows] = await db_1.default.query(`SELECT * FROM loan_agreements WHERE lead_id IN (?) ORDER BY id DESC LIMIT 1`, [candidates]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Loan agreement not found for simulation.' });
        }
        const agreement = rows[0];
        let signedPdf = agreement.pdf_data;
        if (agreement.digio_document_id) {
            try {
                const digioPdf = await (0, digioService_1.downloadPDFFromDigio)(agreement.digio_document_id);
                if (digioPdf && digioPdf.length > 0) {
                    signedPdf = digioPdf;
                }
            }
            catch (err) {
                console.warn("Simulation could not pull from Digio, retaining local PDF:", err.message);
            }
        }
        await db_1.default.query(`UPDATE loan_agreements SET pdf_data = ?, status = 'SIGNED', signed_at = NOW() WHERE id = ?`, [signedPdf, agreement.id]);

        // Persist simulated signed agreement to cPanel documents directory
        if (signedPdf && signedPdf.length > 0) {
            const cleanUid = Number(String(agreement.lead_id).replace(/\D/g, '')) || 1;
            const signedFileName = (0, fileUtils_1.generateUnifiedFilename)(cleanUid, 'signed_loan_agreement', 'pdf');
            (0, documentStorage_1.saveCustomerDocument)({
                userId: cleanUid,
                leadId: agreement.lead_id,
                docType: 'LOAN_AGREEMENT',
                fileName: signedFileName,
                pdfBuffer: signedPdf,
                metadata: {
                    status: 'SIGNED',
                    signedAt: new Date().toISOString(),
                    digioDocumentId: agreement.digio_document_id,
                    leadId: agreement.lead_id
                }
            }).catch(() => {});
        }

        // Sync lead status to AGREEMENT_ACCEPTED / AGREEMENT_SIGNED
        const targetLeadNumber = foundLead?.lead_number || agreement.lead_id;
        const targetLeadId = foundLead?.id || cleanNum;
        const targetUserId = foundLead?.user_id || cleanNum;

        try {
            await db_1.default.query(
                `UPDATE leads SET status = 'AGREEMENT_ACCEPTED', current_stage = 'SANCTION', updated_at = NOW() WHERE id = ? OR lead_number = ?`,
                [targetLeadId, targetLeadNumber]
            );
        } catch (lErr) {
            console.warn('[simulateDigioSigning] leads update note:', lErr?.message);
        }

        try {
            await db_1.default.query(
                `UPDATE credit_manager_lead_workflows SET workflow_status = 'agreement_signed', case_status = 'AGREEMENT_ACCEPTED', updated_at = NOW() WHERE user_id = ? OR application_id = ?`,
                [targetUserId, targetLeadId]
            );
        } catch (wErr) {
            console.warn('[simulateDigioSigning] workflow update note:', wErr?.message);
        }

        try {
            await db_1.default.query(
                `UPDATE reloans SET status = 'AGREEMENT_SIGNED', current_stage = 'AGREEMENT_SIGNED', updated_at = NOW() WHERE (reloan_number = ? OR lead_id = ? OR lead_id = (SELECT id FROM leads WHERE lead_number = ? OR id = ? LIMIT 1))`,
                [targetLeadNumber, Number(targetLeadId) || 0, targetLeadNumber, Number(targetLeadId) || 0]
            );
        } catch (rErr) { }

        return res.json({
            success: true,
            message: 'Loan Agreement marked as SIGNED successfully.',
            agreementId: agreement.id,
            downloadUrl: `/api/loan-agreements/${rawLeadId}/download`,
            viewUrl: `/api/loan-agreements/${rawLeadId}/view`
        });
    }
    catch (error) {
        console.error("simulateDigioSigning error:", error);
        res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
};
exports.simulateDigioSigning = simulateDigioSigning;
/**
 * Explicitly reject / decline loan agreement
 */
const rejectLoanAgreement = async (req, res) => {
    try {
        const { leadId } = req.params;
        const reason = String(req.body?.reason || req.body?.remarks || 'Customer did not accept / rejected Loan Agreement').trim();
        const leadIdStr = Array.isArray(leadId) ? leadId[0] : String(leadId || '');
        await db_1.default.query(`UPDATE loan_agreements SET status = 'FAILED' WHERE lead_id = ?`, [leadIdStr]);
        await (0, rejectionService_1.recordRejectedLoan)({
            leadId: leadIdStr,
            rejectionReasons: [reason],
            remarks: `Auto-rejected: ${reason}`,
            fraudStatus: 'NOT_FRAUD',
            isPermanentBan: 0,
            canReapplyDays: 45,
            updatedBy: 'CUSTOMER_LOAN_AGREEMENT_REJECTION'
        });
        return res.json({ success: true, message: 'Loan agreement rejected successfully.' });
    }
    catch (error) {
        console.error('rejectLoanAgreement error:', error);
        return res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
};
exports.rejectLoanAgreement = rejectLoanAgreement;
/**
 * Simulate Loan Agreement rejection / expiration (development / testing tool)
 */
const simulateLoanAgreementReject = async (req, res) => {
    try {
        const { leadId } = req.params;
        const leadIdStr = Array.isArray(leadId) ? leadId[0] : String(leadId || '');
        const reason = String(req.body?.reason || 'Customer rejected Loan Agreement (Simulated)').trim();
        await db_1.default.query(`UPDATE loan_agreements SET status = 'FAILED' WHERE lead_id = ?`, [leadIdStr]);
        await (0, rejectionService_1.recordRejectedLoan)({
            leadId: leadIdStr,
            rejectionReasons: [reason],
            remarks: `Auto-rejected (Simulated): ${reason}`,
            fraudStatus: 'NOT_FRAUD',
            isPermanentBan: 0,
            canReapplyDays: 45,
            updatedBy: 'SIMULATION'
        });
        return res.json({
            success: true,
            message: 'Loan Agreement rejection simulated and recorded in rejected_loans successfully.'
        });
    }
    catch (error) {
        console.error('simulateLoanAgreementReject error:', error);
        return res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
};
exports.simulateLoanAgreementReject = simulateLoanAgreementReject;
