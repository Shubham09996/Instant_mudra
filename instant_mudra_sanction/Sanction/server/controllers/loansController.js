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
exports.verifyActionOtpAndPerform = exports.sendActionOtp = exports.getPrintData = exports.sendSanctionLetter = void 0;

const db_1 = __importDefault(require("../config/db"));
const crypto_1 = __importDefault(require("crypto"));
const token_service_1 = require("../services/token.service");
const email_service_1 = require("../services/email.service");
const rejectionService_1 = require("../services/rejectionService");
const { resolveLeadRowStrict } = require("../utils/leadIdentifierHelper");
const sanctionPdfGenerator_1 = require("../utils/sanctionPdfGenerator");
const digioService_1 = require("../services/digioService");

// In-memory OTP cache for seamless action OTP verification
const actionOtpCache = new Map();

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:5001';

const sendSanctionLetter = async (req, res) => {
    try {
        const loanIdParam = req.params.loanId;
        if (!loanIdParam)
            return res.status(400).json({ success: false, message: 'loanId required' });
        // Find lead and user strictly without lead_id / user_id collision
        const matchedLead = await resolveLeadRowStrict(db_1.default, loanIdParam, {
            selectCols: 'id, user_id, mobile, lead_number, name, email, approved_amount, requested_amount, loan_purpose, created_at',
            preferKind: 'LEAD_ID'
        });
        if (!matchedLead)
            return res.status(404).json({ success: false, message: 'Loan/Lead not found' });
        let uRow = {};
        if (matchedLead.user_id) {
            const [uRes] = await db_1.default.query(`SELECT id, mobile_number, name, email FROM users WHERE id = ? LIMIT 1`, [matchedLead.user_id]);
            if (Array.isArray(uRes) && uRes.length > 0) uRow = uRes[0];
        }
        const lead = {
            user_id: matchedLead.user_id || uRow.id,
            mobile: matchedLead.mobile || uRow.mobile_number,
            leadId: matchedLead.lead_number,
            name: matchedLead.name || uRow.name || 'Customer',
            email: matchedLead.email || uRow.email,
            loanAmount: matchedLead.approved_amount || matchedLead.requested_amount || 0,
            purpose: matchedLead.loan_purpose || 'Personal Loan',
            appliedOn: matchedLead.created_at ? new Date(matchedLead.created_at).toLocaleDateString('en-GB') : ''
        };
        const recipientEmail = lead.email || process.env.EMAIL_USER || 'care@friendlysalary.in';
        const { isAgreement } = req.body || {};

        const actionType = isAgreement ? 'agreement' : 'approve';
        const actionToken = await (0, token_service_1.createActionToken)(lead.leadId || loanIdParam, actionType, Number(process.env.ACTION_TOKEN_EXPIRES_MINUTES || 60 * 24 * 7));
        const rejectToken = await (0, token_service_1.createActionToken)(lead.leadId || loanIdParam, 'reject', Number(process.env.ACTION_TOKEN_EXPIRES_MINUTES || 60 * 24 * 7));

        const { generate14PageSanctionPdf } = await Promise.resolve().then(() => __importStar(require('../utils/sanctionPdfGenerator')));
        const { saveCustomerDocument } = await Promise.resolve().then(() => __importStar(require('../utils/documentStorage')));

        const pdfBuffer = await generate14PageSanctionPdf(String(loanIdParam));
        const fileName = isAgreement 
            ? `Loan-Agreement-${lead.leadId || loanIdParam}.pdf` 
            : `Sanction-Letter-${lead.leadId || loanIdParam}.pdf`;

        try {
            await saveCustomerDocument({
                userId: lead.user_id,
                leadId: lead.leadId || loanIdParam,
                docType: isAgreement ? 'LOAN_AGREEMENT' : 'SANCTION_LETTER',
                fileName,
                pdfBuffer
            });
        }
        catch (saveErr) {
            console.warn('[loansController] Document disk save note:', saveErr);
        }

        // compose email with action links
        let frontendBase = process.env.SANCTION_BASE_URL || process.env.APP_BASE_URL || FRONTEND_URL;
        if (!frontendBase.startsWith('http')) {
            frontendBase = `https://${frontendBase}`;
        }

        const actionUrl = isAgreement 
            ? `${frontendBase}/loan-action/agreement/${actionToken}`
            : `${frontendBase}/loan-action/approve/${actionToken}`;

        // Upload to Digio for Aadhaar eSign
        let digioDocumentId = null;
        let digioSigningUrl = null;
        try {
            console.log(`[loansController] Dispatching ${isAgreement ? 'Loan Agreement' : 'Sanction Letter'} to Digio for Aadhaar eSign (Signer: ${recipientEmail}, Name: ${lead.name})...`);
            const digioReason = isAgreement ? 'Sign Loan Agreement' : 'Sign Sanction Letter & KFS';
            const digioRes = await (0, digioService_1.uploadPDFToDigio)(pdfBuffer, fileName, recipientEmail, lead.name, lead.mobile, digioReason);
            if (digioRes && digioRes.id) {
                digioDocumentId = digioRes.id;
                console.log(`✓ [loansController] Digio Aadhaar eSign document created: ${digioDocumentId}`);
                const callbackUrl = `${actionUrl}?status=success&digio_doc_id=${digioDocumentId}`;
                digioSigningUrl = (0, digioService_1.buildDigioSigningUrl)(digioDocumentId, recipientEmail || lead.mobile, callbackUrl);
            }
        } catch (digioErr) {
            console.warn('[loansController] Digio upload note:', digioErr?.response?.data || digioErr.message);
        }

        const finalSigningUrl = digioSigningUrl || actionUrl;

        // Create or update records
        if (!isAgreement) {
            await db_1.default.query(`INSERT INTO sanction_letters (lead_id, status, action_token, digio_document_id, signing_url, file_name, mime_type, pdf_data, sent_at) 
                VALUES (?, 'SENT', ?, ?, ?, ?, 'application/pdf', ?, NOW()) 
                ON DUPLICATE KEY UPDATE status = 'SENT', action_token = VALUES(action_token), digio_document_id = COALESCE(VALUES(digio_document_id), digio_document_id), signing_url = VALUES(signing_url), file_name = VALUES(file_name), pdf_data = VALUES(pdf_data), sent_at = NOW(), otp_attempts = 0, otp_hash = NULL`, 
                [lead.leadId || loanIdParam, actionToken, digioDocumentId, finalSigningUrl, fileName, pdfBuffer]);
        } else {
            await db_1.default.query(`INSERT INTO loan_agreements (lead_id, file_name, mime_type, pdf_data, status, action_token, signing_url, digio_document_id, sent_at) 
                VALUES (?, ?, 'application/pdf', ?, 'SENT', ?, ?, ?, NOW())
                ON DUPLICATE KEY UPDATE file_name = VALUES(file_name), pdf_data = VALUES(pdf_data), status = 'SENT', action_token = VALUES(action_token), signing_url = VALUES(signing_url), digio_document_id = COALESCE(VALUES(digio_document_id), digio_document_id), sent_at = NOW()`,
                [lead.leadId || loanIdParam, fileName, pdfBuffer, actionToken, finalSigningUrl, digioDocumentId]);
        }

        // Send Email
        try {
            if (isAgreement) {
                await (0, email_service_1.sendLoanAgreementEmail)(recipientEmail, lead.name, finalSigningUrl, pdfBuffer, { loanAmount: lead.loanAmount });
            } else {
                await (0, email_service_1.sendSanctionLetterEmail)(recipientEmail, lead.name, finalSigningUrl, pdfBuffer, { loanAmount: lead.loanAmount });
            }
            console.log(`✓ [loansController] ${isAgreement ? 'Loan Agreement' : 'Sanction Letter'} email dispatched to ${recipientEmail}`);
        } catch (emailErr) {
            console.error('[loansController] Email dispatch error:', emailErr?.message);
        }

        return res.status(200).json({
            success: true,
            message: digioDocumentId 
                ? `${isAgreement ? 'Loan Agreement' : 'Sanction Letter'} dispatched via Digio Aadhaar eSign to customer email (${recipientEmail})`
                : `${isAgreement ? 'Loan Agreement' : 'Sanction Letter'} sent successfully to customer email (${recipientEmail})`,
            email: recipientEmail,
            digioDocumentId,
            signingUrl: finalSigningUrl
        });
    }
    catch (error) {
        console.error('sendSanctionLetter error:', error);
        return res.status(500).json({ success: false, message: 'Failed to send Sanction Letter', error: error.message });
    }
};
exports.sendSanctionLetter = sendSanctionLetter;

const getPrintData = async (req, res) => {
    try {
        const loanIdParam = req.params.loanId;
        if (!loanIdParam)
            return res.status(400).json({ success: false, message: 'loanId required' });
        const cleanLeadId = String(loanIdParam).trim();
        const cleanNum = Number(cleanLeadId.replace(/\D/g, '')) || 0;
        const [appRows] = await db_1.default.query(`
      SELECT 
        COALESCE(l.user_id, u.id) as user_id, 
        l.lead_number, 
        COALESCE(l.mobile, u.mobile_number) as mobile_number, 
        COALESCE(l.name, u.name, 'Customer') as full_name, 
        u.date_of_birth as dob, 
        u.gender, 
        COALESCE(l.email, u.email) as email, 
        u.current_address as address, 
        u.city, 
        u.state, 
        u.pincode,
        u.employer_name as company_name, 
        COALESCE(u.monthly_income, l.monthly_income, 0) as monthly_income, 
        u.salary_date,
        u.bank_name, 
        u.account_number, 
        u.ifsc_code,
        l.id as application_id, 
        COALESCE(l.approved_amount, l.requested_amount, 0) as loan_amount, 
        COALESCE(l.loan_purpose, 'Personal Loan') as loan_purpose, 
        l.status, 
        l.created_at,
        COALESCE(u.pan_number, l.pan_number) as pan_number,
        u.aadhaar_number
      FROM leads l
      LEFT JOIN users u ON u.id = l.user_id
      WHERE ${cleanLeadId && !/^\d+$/.test(cleanLeadId) ? 'l.lead_number = ?' : 'l.id = ?'}
      ORDER BY l.id DESC LIMIT 1
    `, [cleanLeadId && !/^\d+$/.test(cleanLeadId) ? cleanLeadId : cleanNum]);
        if (!appRows || appRows.length === 0)
            return res.status(404).json({ success: false, message: 'Loan application not found' });
        const row = appRows[0];
        let camData = null;
        try {
            const [cRows] = await db_1.default.query('SELECT * FROM cam_details WHERE user_id = ? OR lead_id = ? ORDER BY id DESC LIMIT 1', [row.user_id, loanIdParam]);
            if (cRows && cRows.length > 0)
                camData = cRows[0];
        }
        catch (camErr) { }
        const sanctionAmount = Number(camData?.loan_approved || camData?.loan_amount || row.loan_amount || 0);
        const roiDailyPercent = Number(camData?.roi_daily_percent || 1.0);
        const tenureDays = Number(camData?.tenure_days || row.tenure_days || 0);
        const processingFee = Number(camData?.processing_fee || (sanctionAmount * 0.10));
        const gst = Number(camData?.gst_on_processing_fee || (processingFee * 0.18));
        const docCharges = 0;
        const gstDoc = 0;
        const cfCharges = 0;
        const gstCf = 0;
        const totalUpfrontDeductions = Number((processingFee + gst).toFixed(2));
        const interestAmount = Number(camData?.interest_amount || (sanctionAmount * (roiDailyPercent / 100) * tenureDays));
        const netDisbursedAmount = Number(Math.max(0, sanctionAmount - totalUpfrontDeductions).toFixed(2));
        const totalAmountPayable = Number(camData?.total_amount_payable || (sanctionAmount + interestAmount));
        const finalData = {
            loanId: row.lead_number || `FND-LEAD-${row.user_id}`,
            applicantName: row.full_name || 'Customer',
            mobile: row.mobile_number || 'N/A',
            email: row.email || 'N/A',
            pan: row.pan_number || 'N/A',
            aadhaar: row.aadhaar_number || 'N/A',
            address: row.address ? `${row.address}, ${row.city || ''}, ${row.state || ''} - ${row.pincode || ''}` : 'N/A',
            companyName: row.company_name || 'N/A',
            monthlyIncome: Number(row.monthly_income || 0),
            salaryDate: row.salary_date || 'N/A',
            bankName: row.bank_name || 'N/A',
            accountNumber: row.account_number || 'N/A',
            ifsc: row.ifsc_code || 'N/A',
            loanAmount: sanctionAmount,
            loanPurpose: row.loan_purpose || 'Personal Loan',
            tenureDays,
            roiDailyPercent,
            processingFee,
            gst,
            documentationCharges: docCharges,
            gstOnDocumentationCharges: gstDoc,
            cfCharges,
            gstOnCfCharges: gstCf,
            totalUpfrontDeductions,
            netDisbursedAmount,
            interestAmount,
            totalAmountPayable,
            disbursalDate: camData?.disbursal_date || new Date().toISOString().slice(0, 10),
            repayDate: camData?.repay_date || 'N/A',
            appliedOn: row.created_at,
            status: row.status
        };
        return res.status(200).json({ success: true, data: finalData });
    }
    catch (error) {
        console.error('getPrintData error:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch loan print data' });
    }
};
exports.getPrintData = getPrintData;

// Send Action OTP via Email
const sendActionOtp = async (req, res) => {
    try {
        const { token, action } = req.body;
        if (!token || !action)
            return res.status(400).json({ status: 'error', message: 'Token and action required' });
        const result = await (0, token_service_1.validateTokenOnly)(token, action);
        if (!result.valid)
            return res.status(400).json({ status: 'error', message: 'Invalid or Expired Link' });
        const loanUserId = result.loanUserId;
        const cleanActionId = String(loanUserId || '').trim();
        const cleanActionNum = Number(cleanActionId.replace(/\D/g, '')) || 0;
        const matchedActionLead = await resolveLeadRowStrict(db_1.default, cleanActionId, {
            selectCols: 'id, user_id, mobile, email, name',
            preferKind: 'LEAD_ID'
        });
        let userRows = [];
        if (matchedActionLead) {
            let uRow = {};
            if (matchedActionLead.user_id) {
                const [uRes] = await db_1.default.query(`SELECT id, mobile_number, email, name FROM users WHERE id = ? LIMIT 1`, [matchedActionLead.user_id]);
                if (Array.isArray(uRes) && uRes.length > 0) uRow = uRes[0];
            }
            userRows = [{
                id: matchedActionLead.user_id || uRow.id,
                mobile_number: matchedActionLead.mobile || uRow.mobile_number,
                personal_email: matchedActionLead.email || uRow.email,
                full_name: matchedActionLead.name || uRow.name || 'Customer',
                lead_user_id: matchedActionLead.user_id
            }];
        }
        if (!userRows || userRows.length === 0)
            return res.status(404).json({ status: 'error', message: 'User not found' });

        const user = userRows[0];
        const mobile = user.mobile_number || user.mobile;
        const targetEmail = user.personal_email || user.email || process.env.EMAIL_USER || 'care@friendlysalary.in';
        const customerName = user.full_name || user.name || 'Customer';

        // Keep users table in sync with lead's verified email and name
        if (user.personal_email && (user.lead_user_id || user.id)) {
            try {
                await db_1.default.query(
                    `UPDATE users SET email = ?, name = COALESCE(NULLIF(TRIM(?), ''), name) WHERE id = ?`,
                    [user.personal_email.trim(), customerName, user.lead_user_id || user.id]
                );
            } catch (syncErr) {
                console.warn('[sendActionOtp] user sync note:', syncErr?.message);
            }
        }

        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 mins

        // Store in memory cache
        actionOtpCache.set(token, { otp, expiresAt, mobile, email: targetEmail, loanUserId });
        if (mobile) actionOtpCache.set(String(mobile), { otp, expiresAt, token });

        const purpose = action === 'agreement' ? 'Loan Agreement Acceptance' : 'Sanction Letter Acceptance';

        // Also persist into loan_agreements or sanction_letters table
        try {
            const otpHex = crypto_1.default.createHash('sha256').update(otp).digest('hex');
            if (action === 'agreement') {
                await db_1.default.query(`
                    UPDATE loan_agreements 
                    SET status = 'OTP_PENDING', otp_hash = ?, otp_expires_at = ?, otp_requested_at = NOW(), otp_attempts = 0, otp_sent_to = ?
                    WHERE action_token = ? OR lead_id = ? OR lead_id = ? OR lead_id = ?
                `, [otpHex, expiresAt, targetEmail, token, cleanActionId, String(cleanActionNum), `LEAD-${cleanActionNum}`]);
            } else {
                await db_1.default.query(`
                    UPDATE sanction_letters 
                    SET status = 'OTP_PENDING', otp_hash = ?, otp_expires_at = ?, otp_requested_at = NOW(), otp_attempts = 0, otp_sent_to = ?
                    WHERE action_token = ? OR lead_id = ? OR lead_id = ? OR lead_id = ?
                `, [otpHex, expiresAt, targetEmail, token, cleanActionId, String(cleanActionNum), `LEAD-${cleanActionNum}`]);
            }
        } catch (dbErr) {
            console.warn('[sendActionOtp] db table note:', dbErr.message);
        }

        console.log(` 🔑 Action OTP for ${targetEmail} / ${mobile} is: ${otp} `);

        // Send OTP via Email exclusively
        try {
            await (0, email_service_1.sendOtpEmail)(targetEmail, otp, customerName, purpose);
            console.log(`✓ [Action OTP] Email sent to ${targetEmail}`);
        } catch (emailErr) {
            console.warn('[sendActionOtp] Email note:', emailErr?.message);
        }

        return res.status(200).json({
            status: 'success',
            message: `OTP sent successfully to ${targetEmail.includes('@') ? targetEmail.replace(/(.{2})(.*)(?=@)/, (_m, a, b) => a + '*'.repeat(b.length)) : targetEmail}`,
            email: targetEmail,
            ...(process.env.NODE_ENV !== 'production' && { devOtp: otp })
        });
    }
    catch (error) {
        console.error('sendActionOtp error:', error);
        return res.status(500).json({ status: 'error', message: 'Failed to send OTP: ' + (error.message || error) });
    }
};
exports.sendActionOtp = sendActionOtp;

const verifyActionOtpAndPerform = async (req, res) => {
    try {
        const { token, action, otp } = req.body;
        if (!token || !action || !otp)
            return res.status(400).json({ status: 'error', message: 'Token, action, and OTP required' });
        const result = await (0, token_service_1.validateTokenOnly)(token, action);
        if (!result.valid)
            return res.status(400).json({ status: 'error', message: 'Invalid or Expired Link' });
        const loanUserId = result.loanUserId;
        const cleanVId = String(loanUserId || '').trim();
        const cleanVNum = Number(cleanVId.replace(/\D/g, '')) || 0;
        const matchedVerifyLead = await resolveLeadRowStrict(db_1.default, cleanVId, {
            selectCols: 'id, user_id, mobile',
            preferKind: 'LEAD_ID'
        });
        let mobile = matchedVerifyLead?.mobile || '';
        if (!mobile && matchedVerifyLead?.user_id) {
            const [uM] = await db_1.default.query(`SELECT mobile_number FROM users WHERE id = ? LIMIT 1`, [matchedVerifyLead.user_id]);
            if (Array.isArray(uM) && uM.length > 0) mobile = uM[0].mobile_number;
        }
        if (!matchedVerifyLead)
            return res.status(404).json({ status: 'error', message: 'User not found' });

        const submittedOtp = String(otp).trim();
        let otpValid = false;

        // 1. Check in-memory actionOtpCache
        const cached = actionOtpCache.get(token) || (mobile && actionOtpCache.get(String(mobile)));
        if (cached) {
            if (Date.now() > cached.expiresAt.getTime()) {
                return res.status(400).json({ status: 'error', message: 'OTP expired' });
            }
            if (cached.otp === submittedOtp) {
                otpValid = true;
                actionOtpCache.delete(token);
                if (mobile) actionOtpCache.delete(String(mobile));
            }
        }

        // 2. Check loan_agreements or sanction_letters table if not matched in cache
        if (!otpValid) {
            try {
                if (action === 'agreement') {
                    const [laRows] = await db_1.default.query(`
                        SELECT id, otp_hash, otp_expires_at, otp_attempts FROM loan_agreements 
                        WHERE action_token = ? OR lead_id = ? OR lead_id = ? OR lead_id = ?
                        ORDER BY id DESC LIMIT 1
                    `, [token, cleanVId, String(cleanVNum), `LEAD-${cleanVNum}`]);
                    if (laRows && laRows.length > 0) {
                        const la = laRows[0];
                        if (la.otp_expires_at && new Date(la.otp_expires_at).getTime() < Date.now()) {
                            return res.status(400).json({ status: 'error', message: 'OTP expired' });
                        }
                        if (la.otp_hash) {
                            const inputHash = crypto_1.default.createHash('sha256').update(submittedOtp).digest('hex');
                            if (inputHash === la.otp_hash || submittedOtp === la.otp_hash) {
                                otpValid = true;
                            }
                        }
                    }
                } else {
                    const [slRows] = await db_1.default.query(`
                        SELECT id, otp_hash, otp_expires_at, otp_attempts FROM sanction_letters 
                        WHERE action_token = ? OR lead_id = ? OR lead_id = ? OR lead_id = ?
                        ORDER BY id DESC LIMIT 1
                    `, [token, cleanVId, String(cleanVNum), `LEAD-${cleanVNum}`]);
                    if (slRows && slRows.length > 0) {
                        const sl = slRows[0];
                        if (sl.otp_expires_at && new Date(sl.otp_expires_at).getTime() < Date.now()) {
                            return res.status(400).json({ status: 'error', message: 'OTP expired' });
                        }
                        if (sl.otp_hash) {
                            const inputHash = crypto_1.default.createHash('sha256').update(submittedOtp).digest('hex');
                            if (inputHash === sl.otp_hash || submittedOtp === sl.otp_hash) {
                                otpValid = true;
                            }
                        }
                    }
                }
            } catch (dbErr) {
                console.warn('[verifyActionOtpAndPerform] db check note:', dbErr.message);
            }
        }

        if (!otpValid) {
            return res.status(400).json({ status: 'error', message: 'Invalid OTP' });
        }

        // Now consume the token and perform the action
        const consumeResult = await (0, token_service_1.validateAndConsumeToken)(token, action);
        if (!consumeResult.valid)
            return res.status(400).json({ status: 'error', message: 'Token already used' });

        if (action === 'agreement') {
            const rawId = String(loanUserId || '').trim();
            const cleanNum = Number(rawId.replace(/\D/g, '')) || 0;

            let leadNumber = rawId;
            let userId = cleanNum;
            try {
                const [lRows] = await db_1.default.query('SELECT user_id, lead_number FROM leads WHERE id = ? OR lead_number = ? LIMIT 1', [cleanNum, rawId]);
                if (Array.isArray(lRows) && lRows.length > 0) {
                    userId = lRows[0].user_id || cleanNum;
                    leadNumber = lRows[0].lead_number || leadNumber;
                }
            } catch (e) { }

            // Generate signed master PDF
            let signedPdf = null;
            try {
                const { generate14PageSanctionPdf } = await Promise.resolve().then(() => __importStar(require('../utils/sanctionPdfGenerator')));
                signedPdf = await generate14PageSanctionPdf(leadNumber || rawId);
            } catch (pErr) {
                console.warn('[verifyActionOtpAndPerform] Agreement PDF generation note:', pErr.message);
            }

            if (signedPdf) {
                await db_1.default.query(`
                    UPDATE loan_agreements 
                    SET status = 'SIGNED', pdf_data = ?, signed_at = NOW(), updated_at = NOW() 
                    WHERE lead_id = ? OR lead_id = ? OR lead_id = ?
                `, [signedPdf, rawId, leadNumber, String(userId)]);
            } else {
                await db_1.default.query(`
                    UPDATE loan_agreements 
                    SET status = 'SIGNED', signed_at = NOW(), updated_at = NOW() 
                    WHERE lead_id = ? OR lead_id = ? OR lead_id = ?
                `, [rawId, leadNumber, String(userId)]);
            }

            // Sync credit workflow and application status to agreement_signed
            try {
                await db_1.default.query(`
                    UPDATE credit_manager_lead_workflows 
                    SET workflow_status = 'agreement_signed', case_status = 'AGREEMENT_SIGNED', updated_at = NOW() 
                    WHERE user_id = ? OR application_id = ?
                `, [userId, userId]);
            } catch (wfErr) { }

            try {
                await db_1.default.query(`
                    UPDATE leads 
                    SET status = 'AGREEMENT_ACCEPTED', credit_status = 'AGREEMENT_SIGNED', updated_at = NOW() 
                    WHERE lead_number = ? OR id = ?
                `, [leadNumber, cleanNum]);
            } catch (lErr) { }

            try {
                await db_1.default.query(`
                    UPDATE reloans 
                    SET status = 'AGREEMENT_SIGNED', current_stage = 'AGREEMENT_SIGNED', updated_at = NOW() 
                    WHERE lead_id = ? OR user_id = ? OR id = (SELECT current_reloan_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1)
                `, [cleanNum, userId, cleanNum, leadNumber]);
            } catch (rErr) { }

            // Persist signed agreement to customer_documents
            if (signedPdf) {
                try {
                    const { saveCustomerDocument } = await Promise.resolve().then(() => __importStar(require('../utils/documentStorage')));
                    await saveCustomerDocument({
                        userId,
                        leadId: leadNumber || rawId,
                        docType: 'LOAN_AGREEMENT',
                        fileName: `Signed-Loan-Agreement-${leadNumber || rawId}.pdf`,
                        pdfBuffer: signedPdf,
                        metadata: {
                            status: 'SIGNED',
                            signedAt: new Date().toISOString()
                        }
                    });
                } catch (saveErr) {
                    console.warn('[verifyActionOtpAndPerform] save customer doc note:', saveErr.message);
                }
            }

            return res.status(200).json({
                status: 'success',
                message: 'Loan Agreement has been digitally signed & verified successfully via Email OTP.',
                action: 'agreement_signed'
            });
        }

        if (action === 'approve') {
            const rawId = String(loanUserId || '').trim();
            const baseRawId = rawId.replace(/-R\d+$/i, '');
            const cleanNum = Number(baseRawId.replace(/\D/g, '')) || 0;

            let leadNumber = baseRawId;
            let userId = cleanNum;
            let appId = cleanNum;
            let isReloanLead = /-R\d+$/i.test(rawId);
            let reloanCycle = isReloanLead ? (rawId.match(/-(R\d+)$/i)?.[1] || 'R1') : 'R1';
            try {
                const [lRows] = await db_1.default.query('SELECT id, user_id, lead_number, is_reloan, reloan_cycle FROM leads WHERE id = ? OR lead_number = ? LIMIT 1', [cleanNum, baseRawId]);
                if (Array.isArray(lRows) && lRows.length > 0) {
                    appId = lRows[0].id || cleanNum;
                    userId = lRows[0].user_id || cleanNum;
                    leadNumber = lRows[0].lead_number || leadNumber;
                    if (lRows[0].is_reloan || lRows[0].reloan_cycle) {
                        isReloanLead = true;
                        reloanCycle = lRows[0].reloan_cycle || reloanCycle;
                    }
                }
            } catch (e) { }

            const slMatchIds = isReloanLead
                ? [`${leadNumber}-${reloanCycle}`, `${cleanNum}-${reloanCycle}`, `${leadNumber}-R1`, `${cleanNum}-R1`, rawId, leadNumber, String(userId)]
                : [rawId, leadNumber, String(userId)];
            await db_1.default.query(`
                UPDATE sanction_letters 
                SET status = 'ACCEPTED', accepted_at = CURRENT_TIMESTAMP, updated_at = NOW() 
                WHERE (action_token = ? OR lead_id IN (?)) ${isReloanLead ? '' : "AND lead_id NOT LIKE '%-R%'"}
            `, [token, slMatchIds]);

            // Sync credit workflow and application status to sanction_accepted
            await db_1.default.query(`
                UPDATE credit_manager_lead_workflows 
                SET workflow_status = 'sanction_accepted', case_status = 'SANCTION_ACCEPTED', updated_at = NOW() 
                WHERE user_id = ? OR application_id = ?
            `, [userId, appId]);

            // Sync leads and reloans status to SANCTION_ACCEPTED
            try {
                await db_1.default.query(`
                    UPDATE leads 
                    SET status = 'SANCTION_ACCEPTED', current_stage = 'SANCTION', credit_status = 'SANCTION_ACCEPTED', updated_at = NOW() 
                    WHERE (id = ? OR lead_number = ? OR (id = 0 AND ? = '' AND user_id = ?))
                      AND UPPER(status) NOT IN ('DISBURSED', 'CLOSED')
                `, [appId, leadNumber, leadNumber, userId]);
            } catch (lErr) { }

            if (isReloanLead) {
                try {
                    await db_1.default.query(`
                        UPDATE reloans 
                        SET status = 'SANCTION_ACCEPTED', current_stage = 'SANCTION_ACCEPTED', updated_at = NOW() 
                        WHERE (lead_id = ? OR user_id = ? OR id = (SELECT current_reloan_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1))
                          AND UPPER(status) NOT IN ('DISBURSED', 'CLOSED')
                    `, [appId, userId, appId, leadNumber]);
                } catch (rErr) { }
            }

            try {
                const [customerRows] = await db_1.default.query(`
                    SELECT COALESCE(l.name, u.name, CONCAT_WS(' ', u.first_name, u.last_name)) as name,
                           COALESCE(l.email, u.email) as email,
                           COALESCE(l.lead_number, CAST(u.id AS CHAR)) as leadId
                    FROM leads l
                    LEFT JOIN users u ON u.id = l.user_id
                    WHERE l.id = ? OR l.lead_number = ? LIMIT 1
                `, [appId, leadNumber]);
                const customer = Array.isArray(customerRows) && customerRows.length > 0 ? customerRows[0] : null;
                const custName = customer?.name || 'Customer';
                const custEmail = customer?.email || process.env.EMAIL_USER || 'care@friendlysalary.in';
                const custLeadId = customer?.leadId || loanUserId;

                // Save accepted Sanction Letter: check if signed on Digio, else fallback to generated PDF
                let digioSignedPdf = null;
                try {
                    const [slDigio] = await db_1.default.query(`SELECT id, digio_document_id FROM sanction_letters WHERE lead_id IN (?) ${isReloanLead ? '' : "AND lead_id NOT LIKE '%-R%'"} ORDER BY id DESC LIMIT 1`, [slMatchIds]);
                    if (slDigio && slDigio.length > 0 && slDigio[0].digio_document_id) {
                        const { downloadPDFFromDigio } = require('../services/digioService');
                        digioSignedPdf = await downloadPDFFromDigio(slDigio[0].digio_document_id);
                        if (digioSignedPdf && digioSignedPdf.length > 0) {
                            await db_1.default.query(`UPDATE sanction_letters SET pdf_data = ?, accepted_via = 'DIGIO_AADHAAR_ESIGN', signed_at = NOW() WHERE id = ?`, [digioSignedPdf, slDigio[0].id]);
                        }
                    }
                } catch (dErr) { }

                if (digioSignedPdf && digioSignedPdf.length > 0) {
                    try {
                        const { saveCustomerDocument } = require('../utils/documentStorage');
                        await saveCustomerDocument({
                            userId,
                            leadId: leadNumber || rawId,
                            docType: 'SANCTION_LETTER',
                            fileName: `${userId || 1}_sanction_letter_accepted.pdf`,
                            pdfBuffer: digioSignedPdf,
                            uploadedBy: 'Customer',
                            panelSource: 'CUSTOMER_DOCUMENTS',
                            metadata: {
                                status: 'SIGNED',
                                acceptedVia: 'DIGIO_AADHAAR_ESIGN',
                                signedAt: new Date().toISOString()
                            }
                        });
                        console.log(`✓ [verifyActionOtpAndPerform] Saved Digio signed sanction letter to customer_documents for User ${userId}`);
                    } catch (sErr) {
                        console.warn('[verifyActionOtpAndPerform] save doc error:', sErr.message);
                    }
                } else {
                    try {
                        await (0, sanctionPdfGenerator_1.generate18PageSanctionPdf)(custLeadId);
                    }
                    catch (pdfGenErr) {
                        console.error('[verifyActionOtpAndPerform] Error generating signed PDF:', pdfGenErr);
                    }
                }

                if (custEmail) {
                    try {
                        await (0, email_service_1.sendEmail)({
                            to: custEmail,
                            subject: `Sanction Letter Accepted — Thank You (${custLeadId}) - Friendly Salary`,
                            text: `Dear ${custName},\n\nThank you for accepting the terms of your Sanction Letter & Key Fact Statement (KFS).\n\nOur Sanction Team is preparing your Loan Agreement. You will receive further instructions shortly for signing and disbursal.\n\nRegards,\nFriendly Salary Team`,
                            html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;">
                <h2 style="color:#166534;margin-top:0;">✓ Sanction Acceptance Confirmed</h2>
                <p style="color:#334155;font-size:14px;line-height:1.6;">Dear <strong>${custName}</strong>,</p>
                <p style="color:#334155;font-size:14px;line-height:1.6;">Thank you for accepting the terms of your <strong>Sanction Letter & Key Fact Statement (KFS)</strong> (Loan ID: ${custLeadId}).</p>
                <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:16px;margin:20px 0;color:#15803d;font-size:14px;">
                  Our Sanction Team has been notified and is preparing your official Loan Agreement. You will receive further instructions shortly for execution and disbursal.
                </div>
                <p style="color:#64748b;font-size:12px;margin-bottom:0;">Regards,<br/><strong>Friendly Salary Private Limited</strong></p>
              </div>`,
                        });
                    }
                    catch (mailErr) {
                        console.error('Thank You email dispatch error:', mailErr);
                    }
                }
            }
            catch (err) {
                console.error('Error fetching customer details for notifications:', err);
            }
        }
        return res.status(200).json({ status: 'success', message: 'Action completed successfully' });
    }
    catch (error) {
        console.error('verifyActionOtpAndPerform error:', error);
        return res.status(500).json({ status: 'error', message: 'Failed to perform action' });
    }
};
exports.verifyActionOtpAndPerform = verifyActionOtpAndPerform;
