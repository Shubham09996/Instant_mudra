"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendSanctionLetter = void 0;

const db_1 = __importDefault(require("./config/db"));
const email_service_1 = require("./services/email.service");
const token_service_1 = require("./services/token.service");
const sanctionPdfGenerator_1 = require("./utils/sanctionPdfGenerator");
const documentStorage_1 = require("./utils/documentStorage");
const digioService_1 = require("./services/digioService");
const sanctionRoleHelper_1 = require("./utils/sanctionRoleHelper");
const { resolveLeadRowStrict } = require("./utils/leadIdentifierHelper");

// Server-side PDF generation, Digio Aadhaar eSign dispatch, and email delivery
const sendSanctionLetter = async (req, res) => {
    try {
        const { email: rawEmail, action, html, fileBase64, filename, subject: requestSubject, isAgreement } = req.body;
        const leadId = req.body.leadId || req.body.loanId || req.body.id;
        let email = (rawEmail && String(rawEmail).includes('@')) ? String(rawEmail).trim() : '';
        let borrowerName = 'Customer';
        let borrowerMobile = '';
        let dynamicLoanDetails = { loanAmount: 0, tenure: '', roi: '' };

        if (leadId) {
            try {
                const cleanId = Number(String(leadId).replace(/\D/g, '')) || 0;
                const [rows] = await db_1.default.query(
                    `SELECT l.id, l.user_id, COALESCE(l.name, u.name, 'Customer') AS name, 
                            COALESCE(l.email, u.email) AS email, 
                            COALESCE(l.mobile, u.mobile_number) AS mobile,
                            COALESCE(l.approved_amount, l.requested_amount, 0) AS loan_amount
                     FROM leads l
                     LEFT JOIN users u ON l.user_id = u.id
                     WHERE l.id = ? OR l.lead_number = ? OR u.id = ?
                     ORDER BY l.id DESC LIMIT 1`,
                    [cleanId, String(leadId), cleanId]
                );
                if (Array.isArray(rows) && rows.length > 0) {
                    if (!email && rows[0].email) email = String(rows[0].email).trim();
                    if (rows[0].name) borrowerName = String(rows[0].name).trim();
                    if (rows[0].mobile) borrowerMobile = String(rows[0].mobile).trim();
                    dynamicLoanDetails.loanAmount = Number(rows[0].loan_amount || 0);

                    // Fetch from cam_details if available
                    try {
                        const [cRows] = await db_1.default.query(
                            `SELECT loan_approved, loan_amount, tenure_days, roi_daily_percent FROM cam_details WHERE user_id = ? OR lead_id = ? OR lead_id = ? ORDER BY id DESC LIMIT 1`,
                            [rows[0].user_id, String(leadId), `LEAD-${rows[0].id}`]
                        );
                        if (Array.isArray(cRows) && cRows.length > 0) {
                            if (cRows[0].loan_approved || cRows[0].loan_amount) dynamicLoanDetails.loanAmount = Number(cRows[0].loan_approved || cRows[0].loan_amount);
                            if (cRows[0].tenure_days) dynamicLoanDetails.tenure = Number(cRows[0].tenure_days);
                            if (cRows[0].roi_daily_percent) dynamicLoanDetails.roi = `${(Number(cRows[0].roi_daily_percent) * 365).toFixed(0)}% p.a.`;
                        }
                    } catch { }
                }
            }
            catch (e) {
                console.warn('[sendSanctionController] Could not auto-resolve details for lead:', leadId, e);
            }
        }

        // Simple notification actions
        if (action === 'sanction-approved' || action === 'loan-rejected') {
            let lead = null;
            if (leadId) {
                try {
                    const cleanId = Number(String(leadId).replace(/\D/g, '')) || 0;
                    const [rows] = await db_1.default.query(`
                        SELECT COALESCE(l.name, u.name, CONCAT_WS(' ', u.first_name, u.last_name), 'Customer') as name, 
                               COALESCE(l.email, u.email) as email, 
                               COALESCE(l.mobile, u.mobile_number) as mobile
                        FROM leads l
                        LEFT JOIN users u ON u.id = l.user_id
                        WHERE l.id = ? OR l.lead_number = ? OR u.id = ? LIMIT 1
                    `, [cleanId, String(leadId), cleanId]);
                    lead = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
                }
                catch (e) {
                    console.error('Failed to fetch lead for notification:', e);
                }
            }
            const customerName = lead?.name || borrowerName || 'Customer';

            if (action === 'sanction-approved') {
                await (0, email_service_1.sendEmail)({
                    to: email,
                    subject: `Sanction Approved${leadId ? ` - ${leadId}` : ''} - Friendly Salary`,
                    text: `Dear ${customerName},\n\nYour sanction has been approved. Congratulations! Please check your dashboard for next steps regarding the loan agreement and disbursal.\n\nRegards,\nFriendly Salary Team`,
                    html: `<p>Dear ${customerName},</p><p>Your sanction has been <strong>approved</strong>. Congratulations!</p><p>Please visit your dashboard to review and sign the Loan Agreement to proceed to disbursal.</p><p>Regards,<br/><strong>Friendly Salary</strong></p>`
                });
                return res.status(200).json({ status: 'success', message: 'Sanction approved notification sent via Email' });
            }
            if (action === 'loan-rejected') {
                await (0, email_service_1.sendRejectionEmail)(email, customerName);
                return res.status(200).json({ status: 'success', message: 'Loan rejection notification sent via Email' });
            }
        }

        if (!email) {
            return res.status(400).json({ status: 'error', message: 'Borrower email is missing. Please provide a valid email to send the sanction letter.' });
        }

        console.log(`[sendSanctionController] Preparing Sanction Letter dispatch for borrower: ${email} (Lead: ${leadId})`);
        let frontendBase = process.env.SANCTION_BASE_URL || process.env.APP_BASE_URL || process.env.FRONTEND_URL || 'http://localhost:5001';
        if (!frontendBase.startsWith('http')) {
            frontendBase = `https://${frontendBase}`;
        }

        const targetLeadId = leadId || 'sanction';
        let approveUrl = '#';
        let rejectUrl = '#';
        let approveToken = '';
        let rejectToken = '';
        try {
            approveToken = await (0, token_service_1.createActionToken)(targetLeadId, 'approve', 10080);
            rejectToken = await (0, token_service_1.createActionToken)(targetLeadId, 'reject', 10080);
            approveUrl = `${frontendBase}/loan-action/approve/${approveToken}`;
            rejectUrl = `${frontendBase}/loan-action/reject/${rejectToken}`;
        }
        catch (tokenErr) {
            console.error('Failed to create action tokens:', tokenErr);
        }

        // Fetch lead information for canonical updates (collision-safe)
        const rawId = String(leadId || '').trim();
        const cleanNum = Number(rawId.replace(/\D/g, '')) || 0;
        let lead = null;
        try {
            const matchedLead = await resolveLeadRowStrict(db_1.default, rawId, {
                selectCols: 'id, user_id, lead_number, mobile, name, email, approved_amount, is_reloan, reloan_cycle',
                preferKind: 'LEAD_ID'
            });
            if (matchedLead) {
                let uRow = {};
                if (matchedLead.user_id) {
                    const [uRes] = await db_1.default.query(`SELECT id, mobile_number, name, email FROM users WHERE id = ? LIMIT 1`, [matchedLead.user_id]);
                    if (Array.isArray(uRes) && uRes.length > 0) uRow = uRes[0];
                }
                lead = {
                    user_id: matchedLead.user_id || matchedLead.id,
                    lead_number: matchedLead.lead_number,
                    mobile_number: matchedLead.mobile || uRow.mobile_number || '',
                    full_name: matchedLead.name || uRow.name || '',
                    personal_email: matchedLead.email || uRow.email || '',
                    application_id: matchedLead.id,
                    approved_amount: matchedLead.approved_amount,
                    is_reloan: matchedLead.is_reloan,
                    reloan_cycle: matchedLead.reloan_cycle,
                    tenor_days: 30
                };
            }
        } catch (lErr) {
            console.warn('[sendSanctionController] lead fetch note:', lErr.message);
        }

        const canonicalLeadId = lead?.lead_number || String(leadId);
        const effectiveMobile = borrowerMobile || lead?.mobile_number || '';
        const effectiveName = borrowerName || lead?.full_name || 'Borrower';

        // 1. Obtain PDF Buffer
        let pdfBuffer = null;
        if (fileBase64) {
            let content = fileBase64;
            const dataUrlPrefix = /data:([a-zA-Z0-9+/.-]+);base64,/;
            if (content.match(dataUrlPrefix)) {
                content = content.replace(dataUrlPrefix, '');
            }
            pdfBuffer = Buffer.from(content, 'base64');
        } else {
            try {
                pdfBuffer = await (0, sanctionPdfGenerator_1.generate14PageSanctionPdf)(targetLeadId, req.body.camValues || {});
                console.log(`[sendSanctionController] Generated 14-page Master Sanction PDF (${pdfBuffer?.length} bytes) for ${targetLeadId}`);
            }
            catch (pdfErr) {
                console.error('[sendSanctionController] Error generating 14-page PDF:', pdfErr.message);
                return res.status(500).json({ status: 'error', message: 'Failed to generate Sanction Letter PDF: ' + pdfErr.message });
            }
        }

        const attachFileName = filename || `Sanction_Letter_${canonicalLeadId}.pdf`;

        // 2. Dispatch to Digio for Aadhaar eSign
        let digioDocumentId = null;
        let digioSigningUrl = null;
        let digioError = null;
        try {
            console.log(`[sendSanctionController] Dispatching Sanction Letter to Digio for Aadhaar eSign (Signer: ${email}, Name: ${effectiveName})...`);
            const digioReason = isAgreement ? 'Sign Loan Agreement' : 'Sign Sanction Letter & KFS';
            const digioRes = await (0, digioService_1.uploadPDFToDigio)(pdfBuffer, attachFileName, email, effectiveName, effectiveMobile, digioReason);
            if (digioRes && digioRes.id) {
                digioDocumentId = digioRes.id;
                console.log(`✓ [sendSanctionController] Digio Aadhaar eSign document created successfully: ${digioDocumentId}`);
                const callbackUrl = `${approveUrl}?status=success&digio_doc_id=${digioDocumentId}`;
                digioSigningUrl = (0, digioService_1.buildDigioSigningUrl)(digioDocumentId, email || effectiveMobile, callbackUrl);
            } else {
                digioError = 'Digio API did not return a document ID';
                console.warn('[sendSanctionController] Digio response missing id:', digioRes);
            }
        } catch (digioErr) {
            digioError = digioErr?.response?.data?.message || digioErr?.response?.data?.error || digioErr.message || 'Digio upload failed';
            console.error('[sendSanctionController] Digio upload error/warning:', digioErr?.response?.data || digioErr.message);
        }

        const finalSigningUrl = digioSigningUrl || approveUrl;

        // 3. Update database sanction_letters & workflows (Fresh vs Reloan strictly separated)
        try {
            const explicitIsReloan = req.body.isReloan !== undefined
                ? Boolean(req.body.isReloan)
                : (req.body.camValues?.isReloan !== undefined ? Boolean(req.body.camValues.isReloan) : null);
            const isReloanRequest = explicitIsReloan !== null
                ? explicitIsReloan
                : Boolean(
                    req.body.reloanCycle ||
                    (lead && (lead.is_reloan || lead.reloan_cycle))
                );
            const reloanCycleTag = req.body.reloanCycle || req.body.camValues?.reloanCycle || lead?.reloan_cycle || 'R1';
            const reloanSpecificId = isReloanRequest ? `${canonicalLeadId}-${reloanCycleTag}` : canonicalLeadId;
            const reloanAltId = isReloanRequest ? `${cleanNum}-${reloanCycleTag}` : null;

            let existingRows = [];
            if (isReloanRequest) {
                // Strictly search only for reloan-specific sanction record
                const [rRows] = await db_1.default.query(
                    `SELECT id FROM sanction_letters WHERE lead_id = ? OR lead_id = ? OR lead_id = ? ORDER BY id DESC LIMIT 1`,
                    [reloanSpecificId, reloanAltId, req.body.reloanNumber || '']
                );
                if (Array.isArray(rRows) && rRows.length > 0) existingRows = rRows;
            } else {
                const sameId = lead && Number(lead.application_id) > 0 && Number(lead.user_id) === Number(lead.application_id);
                const altIds = [
                    String(lead?.lead_number || ''),
                    String(lead?.application_id || ''),
                    ...(sameId ? [String(lead.user_id)] : []),
                    ...(lead ? [] : [String(leadId)])
                ].filter(Boolean);
                const [rows] = await db_1.default.query(`SELECT id FROM sanction_letters WHERE lead_id IN (?) AND lead_id NOT LIKE '%-R%' ORDER BY id DESC LIMIT 1`, [altIds.length ? altIds : [canonicalLeadId]]);
                if (Array.isArray(rows) && rows.length > 0) existingRows = rows;
            }

            const effectiveRecordLeadId = isReloanRequest ? reloanSpecificId : canonicalLeadId;
            const effectiveAttachFileName = isReloanRequest
                ? (filename || `Sanction_Letter_${canonicalLeadId}_${reloanCycleTag}.pdf`)
                : attachFileName;

            if (Array.isArray(existingRows) && existingRows.length > 0) {
                await db_1.default.query(`UPDATE sanction_letters 
                    SET lead_id = ?, status = 'SENT', action_token = ?, digio_document_id = COALESCE(?, digio_document_id), 
                        signing_url = ?, file_name = ?, pdf_data = ?, sent_at = NOW(), otp_attempts = 0, otp_hash = NULL, created_at = NOW(), updated_at = NOW() 
                    WHERE id = ?`,
                    [effectiveRecordLeadId, approveToken, digioDocumentId, finalSigningUrl, effectiveAttachFileName, pdfBuffer, existingRows[0].id]
                );
            } else {
                await db_1.default.query(`INSERT INTO sanction_letters 
                    (lead_id, status, action_token, digio_document_id, signing_url, file_name, mime_type, pdf_data, sent_at) 
                    VALUES (?, 'SENT', ?, ?, ?, ?, 'application/pdf', ?, NOW())`,
                    [effectiveRecordLeadId, approveToken, digioDocumentId, finalSigningUrl, effectiveAttachFileName, pdfBuffer]
                );
            }

            if (lead) {
                await db_1.default.query(`UPDATE credit_manager_lead_workflows 
                    SET workflow_status = 'sanction_sent', case_status = 'sanction_sent', updated_at = NOW() 
                    WHERE user_id = ? OR application_id = ?`, [lead.user_id, lead.application_id]);

                await db_1.default.query(`UPDATE leads 
                    SET status = CASE 
                        WHEN UPPER(status) IN ('SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_SIGNED', 'APPROVED', 'DISBURSED', 'CLOSED') THEN status 
                        ELSE 'SANCTION_SENT' 
                    END,
                    credit_status = CASE 
                        WHEN UPPER(COALESCE(credit_status, '')) IN ('SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_SIGNED', 'APPROVED', 'DISBURSED', 'CLOSED') THEN credit_status 
                        ELSE 'SANCTION_SENT' 
                    END,
                    updated_at = NOW() 
                    WHERE ${lead?.application_id ? 'id = ?' : 'lead_number = ?'}`, lead?.application_id ? [lead.application_id] : [canonicalLeadId]);

                if (isReloanRequest) {
                    await db_1.default.query(`UPDATE reloans 
                        SET status = CASE 
                            WHEN UPPER(status) IN ('SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_SIGNED', 'APPROVED', 'DISBURSED', 'CLOSED') THEN status 
                            ELSE 'SANCTION_SENT' 
                        END,
                        current_stage = CASE 
                            WHEN UPPER(COALESCE(current_stage, '')) IN ('SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_SIGNED', 'APPROVED', 'DISBURSED', 'CLOSED') THEN current_stage 
                            ELSE 'SANCTION_SENT' 
                        END,
                        updated_at = NOW() 
                        WHERE lead_id = ? OR user_id = ? OR id = (SELECT current_reloan_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1)`, [lead.application_id || cleanNum, lead.user_id, lead.application_id || cleanNum, canonicalLeadId]);
                }
            }
            if (lead && req.user && String(req.user.role || '').toUpperCase().includes('SANCTION')) {
                await (0, sanctionRoleHelper_1.recordSanctionWorkActivity)(
                    db_1.default,
                    lead.application_id || lead.id || cleanNum,
                    req.user,
                    isAgreement ? 'LOAN_AGREEMENT_SENT' : 'SANCTION_LETTER_SENT',
                    `${isAgreement ? 'Loan Agreement' : 'Sanction Letter'} dispatched to ${email}`
                );
            }
        }
        catch (dbErr) {
            console.error('Failed to update sanction_letters / workflow status:', dbErr);
        }

        // 4. Send Email to Borrower with the Digio Aadhaar eSign link and attached PDF
        let emailSuccess = false;
        let emailError = '';
        try {
            if (isAgreement) {
                await (0, email_service_1.sendLoanAgreementEmail)(email, effectiveName, finalSigningUrl, pdfBuffer, dynamicLoanDetails);
            } else {
                await (0, email_service_1.sendSanctionLetterEmail)(email, effectiveName, finalSigningUrl, pdfBuffer, dynamicLoanDetails);
            }
            emailSuccess = true;
            console.log(`✓ [sendSanctionController] Sanction Letter email sent to ${email} with signing link: ${finalSigningUrl}`);
        }
        catch (sendErr) {
            console.error('Failed to send sanction email:', sendErr);
            emailError = String(sendErr?.message || sendErr);
        }

        if (!emailSuccess) {
            return res.status(500).json({
                status: 'error',
                message: 'Failed to send sanction letter via Email: ' + emailError,
                error: emailError,
                digioDocumentId,
                digioError,
                signingUrl: finalSigningUrl,
                emailSuccess: false
            });
        }

        return res.status(200).json({
            status: 'success',
            message: digioDocumentId
                ? `✓ Sanction Letter & KFS dispatched via Digio Aadhaar eSign to ${email}.`
                : `✓ Sanction letter dispatched successfully to ${email} (check Inbox & Spam/Junk)`,
            digioDocumentId,
            digioError,
            signingUrl: finalSigningUrl,
            emailSuccess
        });
    }
    catch (error) {
        console.error('sendSanctionLetter error:', error);
        const errStr = String(error?.message || error);
        res.status(500).json({ status: 'error', message: 'Failed to send sanction letter: ' + errStr, error: errStr });
    }
};
exports.sendSanctionLetter = sendSanctionLetter;
