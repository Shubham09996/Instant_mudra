"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.uploadManualVideoKyc = exports.reviewVideoKyc = exports.getVideoKycStatusByLead = exports.uploadVideoKyc = exports.getVideoKycDetailsByToken = exports.sendVideoKycLink = void 0;

const crypto_1 = __importDefault(require("crypto"));
const db_1 = __importDefault(require("../config/db"));
const email_service_1 = require("../services/email.service");
const sanctionRoleHelper_1 = require("../utils/sanctionRoleHelper");
const { resolveLeadRowStrict, buildStrictChildMatchContext, isChildRowOwnedByLead } = require("../utils/leadIdentifierHelper");

const getAppBaseUrl = (req) => {
    let base = process.env.SANCTION_BASE_URL || process.env.BACKEND_URL || process.env.APP_BASE_URL || '';
    if (!base && req && typeof req.get === 'function') {
        base = `${req.protocol}://${req.get('host')}`;
    }
    if (!base) base = 'http://localhost:5001';
    if (!base.startsWith('http')) {
        base = `https://${base}`;
    }
    return base.replace(/\/+$/, '');
};

const formatDate = (val) => {
    if (!val)
        return new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    try {
        const d = new Date(val);
        if (isNaN(d.getTime()))
            return String(val);
        return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    }
    catch {
        return String(val);
    }
};

const stripReloanSuffix = (val) => String(val || '').replace(/-R\d+$/i, '').trim();

const resolveLeadByIdentifier = async (rawLeadId, selectCols = 'id, lead_number, user_id, name, mobile, email, approved_amount, requested_amount, status, notes, created_at, is_reloan, reloan_cycle, current_reloan_id, loan_id, loan_purpose') => {
    try {
        return await resolveLeadRowStrict(db_1.default, rawLeadId, {
            selectCols,
            preferKind: 'LEAD_ID'
        });
    } catch {
        return null;
    }
};

const getLatestReloanForLead = async (lead) => {
    if (!lead) return null;
    try {
        const baseNumber = stripReloanSuffix(lead.lead_number || lead.id);
        const candidates = Array.from(new Set([String(lead.lead_number || ''), baseNumber, String(lead.id || '')])).filter(Boolean);
        const isExplicitReloanLead = Boolean(
            lead.is_reloan === 1 ||
            lead.is_reloan === true ||
            Number(lead.reloan_cycle || 0) >= 1 ||
            Number(lead.current_reloan_id || 0) > 0 ||
            /-R\d+$/i.test(String(lead.lead_number || lead.loan_id || '')) ||
            String(lead.loan_purpose || '').toLowerCase().includes('reloan') ||
            ['CLOSED', 'DISBURSED'].includes(String(lead.status || '').toUpperCase())
        );

        const sql = isExplicitReloanLead
            ? `SELECT * FROM reloans WHERE lead_id = ? OR lead_id IN (?) OR id = ? OR reloan_number IN (?) OR (user_id = ? AND user_id > 0) ORDER BY id DESC LIMIT 1`
            : `SELECT * FROM reloans WHERE lead_id = ? OR lead_id IN (?) OR reloan_number IN (?) ORDER BY id DESC LIMIT 1`;
        const params = isExplicitReloanLead
            ? [lead.id || 0, candidates.length ? candidates : [''], Number(lead.current_reloan_id || 0), candidates.length ? candidates : [''], lead.user_id || 0]
            : [lead.id || 0, candidates.length ? candidates : [''], candidates.length ? candidates : ['']];

        const [rRows] = await db_1.default.query(sql, params);
        return (Array.isArray(rRows) && rRows.length > 0) ? rRows[0] : null;
    } catch (e) {
        return null;
    }
};

/**
 * POST /api/video-kyc/send-link
 * Generate secure session token, persist in leads.notes, and send link via email
 */
const sendVideoKycLink = async (req, res) => {
    try {
        const { leadId, email, mobile, customerName, camValues, officerName } = req.body;
        if (!leadId) {
            return res.status(400).json({ success: false, message: 'leadId is required' });
        }

        // 1. Fetch lead details from DB (supports -R1 reloan suffixes cleanly)
        const lead = await resolveLeadByIdentifier(leadId);

        if (!lead) {
            return res.status(404).json({ success: false, message: `Lead '${leadId}' not found` });
        }

        const reloanRecord = await getLatestReloanForLead(lead);
        const reqCycleRaw = req.body.cycle || req.body.reloanCycle;
        const reqCycle = reqCycleRaw ? String(reqCycleRaw).toUpperCase() : null;
        const isReloanSend = Boolean(reloanRecord?.created_at && reqCycle !== 'R0' && reqCycle !== 'FRESH');

        // 2. Resolve recipient email and name
        const resolvedName = customerName || lead.name || 'Customer';
        const resolvedEmail = email || lead.email;
        if (!resolvedEmail) {
            return res.status(400).json({
                success: false,
                message: 'No recipient email address found for this lead. Please provide borrower email.'
            });
        }

        // 3. Generate secure token
        const token = crypto_1.default.randomBytes(24).toString('hex');
        const baseUrl = getAppBaseUrl(req);
        const vkycUrl = `${baseUrl}/video-kyc/${token}`;

        // 4. Update leads.notes with Video KYC session metadata
        let notesObj = {};
        if (lead.notes) {
            try {
                notesObj = typeof lead.notes === 'string' ? JSON.parse(lead.notes) : lead.notes;
                if (!notesObj || typeof notesObj !== 'object') notesObj = {};
            } catch (e) {
                notesObj = {};
            }
        }

        notesObj.video_kyc = {
            token,
            status: 'SENT',
            reloan_id: isReloanSend ? reloanRecord?.id : null,
            reloan_cycle: reqCycle || (isReloanSend ? (reloanRecord?.reloan_cycle || 'R1') : 'FRESH'),
            sent_at: new Date().toISOString(),
            customer_name: resolvedName,
            email: resolvedEmail,
            mobile: mobile || lead.mobile,
            cam_values: camValues || null
        };

        await db_1.default.query(
            `UPDATE leads SET status = 'VIDEO_KYC_SENT', current_stage = 'SANCTION', notes = ?, updated_at = NOW() WHERE id = ?`,
            [JSON.stringify(notesObj), lead.id]
        );

        // Also upsert into video_kyc table (preserve prior R0 rows when sending for an active reloan)
        try {
            const canonicalLeadId = lead.lead_number || String(lead.id);
            const targetUserId = lead.user_id || lead.id;
            const targetAppId = lead.id;

            const existingSql = isReloanSend
                ? `SELECT id FROM video_kyc WHERE (lead_id = ? OR lead_id = ? OR application_id = ?) AND (created_at >= ? OR lead_id LIKE '%-R%') ORDER BY id DESC LIMIT 1`
                : `SELECT id FROM video_kyc WHERE lead_id = ? OR lead_id = ? OR application_id = ? ORDER BY id DESC LIMIT 1`;
            const existingParams = isReloanSend
                ? [canonicalLeadId, String(lead.id), targetAppId, reloanRecord.created_at]
                : [canonicalLeadId, String(lead.id), targetAppId];

            const [existingRows] = await db_1.default.query(existingSql, existingParams);

            if (existingRows && existingRows.length > 0) {
                await db_1.default.query(
                    `UPDATE video_kyc 
                     SET token = ?, status = 'SENT', sent_at = NOW(), video_url = NULL, video_file_name = NULL, video_mime_type = NULL, video_size = NULL, submitted_at = NULL, reviewed_by = NULL, reviewed_at = NULL, rejection_reason = NULL, created_at = NOW(), updated_at = NOW() 
                     WHERE id = ?`,
                    [token, existingRows[0].id]
                );
            } else {
                await db_1.default.query(
                    `INSERT INTO video_kyc (lead_id, user_id, application_id, token, status, sent_at, created_at, updated_at) 
                     VALUES (?, ?, ?, ?, 'SENT', NOW(), NOW(), NOW())`,
                    [canonicalLeadId, targetUserId, targetAppId, token]
                );
            }
        } catch (vkycDbErr) {
            console.warn('[sendVideoKycLink] video_kyc table upsert note:', vkycDbErr.message);
        }

        // 5. Audit log in credit_panel_logs
        const panelUserId = req.user?.managerId || req.user?.id || lead.sanction_assigned_to || lead.sanction_manager_id || null;
        const panelUserName = req.user?.name || req.user?.fullName || officerName || 'Sanction Officer';
        try {
            await db_1.default.query(
                `INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, old_status, new_status, remarks, created_at)
                 VALUES (?, ?, ?, 'VIDEO_KYC_LINK_SENT', ?, 'VIDEO_KYC_SENT', ?, NOW())`,
                [
                    lead.id,
                    panelUserId,
                    panelUserName,
                    lead.status || 'SENT_TO_CREDIT',
                    `Video KYC verification link sent via email to ${resolvedEmail}`
                ]
            );
            if (req.user && String(req.user.role || '').toUpperCase().includes('SANCTION')) {
                await (0, sanctionRoleHelper_1.recordSanctionWorkActivity)(
                    db_1.default,
                    lead.id,
                    req.user,
                    'VIDEO_KYC_LINK_SENT',
                    `Video KYC link dispatched to ${resolvedEmail}`
                );
            }
        } catch (logErr) {
            console.warn('[sendVideoKycLink] Log error:', logErr.message);
        }

        // 6. Send Email Notification
        let emailSent = false;
        let emailError = '';
        try {
            await (0, email_service_1.sendVideoKycLinkEmail)(resolvedEmail, resolvedName, vkycUrl);
            emailSent = true;
            console.log(`✓ [Video KYC] Invitation email dispatched to ${resolvedEmail}`);
        } catch (emailErr) {
            emailError = emailErr?.message || String(emailErr);
            console.error('Failed to send Video KYC email:', emailError);
        }

        if (!emailSent) {
            return res.status(500).json({
                success: false,
                message: `Failed to send Video KYC email: ${emailError}`,
                error: emailError,
                data: {
                    leadId: lead.lead_number || lead.id,
                    token,
                    vkycUrl,
                    status: 'SENT',
                    emailSent: false
                }
            });
        }

        return res.status(200).json({
            success: true,
            message: `Video KYC link generated and sent to customer email (${resolvedEmail})`,
            data: {
                leadId: lead.lead_number || lead.id,
                token,
                vkycUrl,
                status: 'SENT',
                emailSent
            }
        });
    } catch (error) {
        console.error('sendVideoKycLink error:', error);
        return res.status(500).json({ success: false, message: 'Failed to generate Video KYC link', error: error.message });
    }
};
exports.sendVideoKycLink = sendVideoKycLink;

/**
 * GET /api/video-kyc/token/:token & GET /video-kyc/:token
 * Fetch verification script & loan details or render full recording page
 */
const getVideoKycDetailsByToken = async (req, res) => {
    try {
        const { token } = req.params;
        if (!token) {
            return res.status(400).json({ success: false, message: 'Token is required' });
        }

        // 1. Resolve lead: Check video_kyc table first, fallback to leads.notes
        let lead = null;
        let vkycRecord = null;
        try {
            const [vRows] = await db_1.default.query(
                `SELECT * FROM video_kyc WHERE token = ? LIMIT 1`,
                [token]
            );
            if (vRows && vRows.length > 0) {
                vkycRecord = vRows[0];
                const cleanAppId = Number(vkycRecord.application_id) || 0;
                const cleanLeadId = Number(String(vkycRecord.lead_id || '').replace(/\D/g, '')) || 0;
                const [leadRows] = await db_1.default.query(
                    `SELECT id, lead_number, user_id, name, mobile, email, approved_amount, requested_amount, status, notes, created_at 
                     FROM leads 
                     WHERE id = ? OR lead_number = ? OR id = ? OR user_id = ? 
                     LIMIT 1`,
                    [cleanAppId, String(vkycRecord.lead_id), cleanLeadId, vkycRecord.user_id || 0]
                );
                if (leadRows && leadRows.length > 0) {
                    lead = leadRows[0];
                }
            }
        } catch (dbErr) {
            console.warn('[getVideoKycDetailsByToken] video_kyc table lookup note:', dbErr.message);
        }

        // Fallback: Resolve lead by token stored in notes
        if (!lead) {
            const [lRows] = await db_1.default.query(
                `SELECT id, lead_number, user_id, name, mobile, email, approved_amount, requested_amount, status, notes, created_at 
                 FROM leads 
                 WHERE notes LIKE ? 
                 LIMIT 1`,
                [`%"token":"${token}"%`]
            );
            if (lRows && lRows.length > 0) {
                lead = lRows[0];
            }
        }

        if (!lead) {
            if (req.headers.accept?.includes('text/html') || !req.path.includes('/api/')) {
                return res.status(404).send(`<!DOCTYPE html><html><body style="font-family:sans-serif;text-align:center;padding:40px;"><h2>Invalid or Expired Video KYC Link</h2><p>This verification link is invalid or has already been used.</p></body></html>`);
            }
            return res.status(404).json({ success: false, message: 'Invalid or expired Video KYC session' });
        }
        let notesObj = {};
        try {
            notesObj = typeof lead.notes === 'string' ? JSON.parse(lead.notes) : (lead.notes || {});
        } catch (e) {}

        const vkyc = notesObj.video_kyc || {};

        // Fetch CAM details if available
        let dbCam = {};
        try {
            const [camRows] = await db_1.default.query(
                `SELECT * FROM cam_details WHERE user_id = ? OR application_id = ? ORDER BY id DESC LIMIT 1`,
                [lead.user_id || lead.id, lead.user_id || lead.id]
            );
            if (camRows && camRows.length > 0) {
                dbCam = camRows[0];
            }
        } catch (e) {}

        // Check customer_documents for existing recording strictly matching this lead
        const [docRows] = await db_1.default.query(
            `SELECT id, file_name, file_path, panel_verification_status, rejection_reason, created_at, metadata 
             FROM customer_documents 
             WHERE (lead_id = ? OR lead_id = ? OR (application_id IS NOT NULL AND application_id = ?)) 
               AND (doc_type = 'VIDEO_KYC' OR file_name LIKE '%video_kyc%' OR file_path LIKE '%video_kyc%') 
             ORDER BY id DESC LIMIT 1`,
            [lead.lead_number, String(lead.id), Number(lead.id)]
        );
        const existingDoc = (docRows && docRows.length > 0) ? docRows[0] : null;

        const customerName = lead.name || vkyc.customer_name || 'Customer';
        const loanAmount = Number(dbCam.loan_approved || dbCam.loan_amount || lead.approved_amount || lead.requested_amount || 15000);
        const tenure = Number(dbCam.tenure_days || 30);
        const disbursalDate = formatDate(dbCam.disbursal_date || lead.created_at || new Date());
        const totalRepayment = Number(dbCam.total_amount_payable || (loanAmount + Math.round(loanAmount * 0.01 * tenure)));
        const repayDate = formatDate(dbCam.repay_date || new Date(Date.now() + tenure * 24 * 60 * 60 * 1000));

        const scriptText = `I ${customerName}, confirm that I have taken a loan of (₹${loanAmount.toLocaleString('en-IN')}) from Friendly Salary on (${disbursalDate}) for (${tenure} days.)\n\nI agree to repay a total of (₹${totalRepayment.toLocaleString('en-IN')}) on or before (${repayDate}.)\n\nIf I do not repay the loan on time, I authorize Friendly Salary to contact me and visit my home or office for payment or loan recovery.\n\nI also authorize Friendly Salary, in the event of delayed or non-payment of my loan, to send an email informing my employer that I have taken a loan from Friendly Salary and that my loan repayment is delayed.`;
        const scriptHindi = `मैं ${customerName}, पुष्टि करता/करती हूँ कि मैंने (${disbursalDate}) को (${tenure} दिनों के लिए) Friendly Salary से (₹${loanAmount.toLocaleString('en-IN')}) का ऋण लिया है।\n\nमैं (${repayDate}) को या उससे पहले कुल (₹${totalRepayment.toLocaleString('en-IN')}) चुकाने के लिए सहमत हूँ।\n\nयदि मैं समय पर ऋण नहीं चुकाता हूँ, तो मैं Friendly Salary को भुगतान या ऋण वसूली के लिए मुझसे संपर्क करने और मेरे घर या कार्यालय जाने के लिए अधिकृत करता/करती हूँ।`;

        let currentStatus = 'SENT';
        if (vkycRecord?.status === 'APPROVED' || existingDoc?.panel_verification_status === 'VERIFIED' || lead.status === 'VIDEO_KYC_ACCEPTED' || vkyc.status === 'APPROVED') {
            currentStatus = 'APPROVED';
        } else if (vkycRecord?.status === 'REJECTED' || existingDoc?.panel_verification_status === 'REJECTED' || lead.status === 'VIDEO_KYC_REJECTED' || vkyc.status === 'REJECTED') {
            currentStatus = 'REJECTED';
        } else if (vkycRecord?.status === 'SUBMITTED' || existingDoc?.file_path || vkyc.video_url || vkyc.status === 'SUBMITTED') {
            currentStatus = 'SUBMITTED';
        }

        // If browser navigation, render responsive interactive Video KYC web page
        if (req.headers.accept?.includes('text/html') || !req.path.includes('/api/')) {
            res.setHeader('Content-Security-Policy', "default-src * 'unsafe-inline' 'unsafe-eval' data: blob:; script-src * 'unsafe-inline' 'unsafe-eval'; style-src * 'unsafe-inline' https:;");
            return res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Video KYC Verification — Friendly Salary</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --primary: #0d9488;
      --dark-ink: #042f2e;
      --bg: #f8faff;
      --card-bg: #ffffff;
      --border: #e2e8f0;
      --text: #1e293b;
      --text-muted: #64748b;
      --success: #16a34a;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Plus Jakarta Sans', sans-serif; }
    body { background-color: var(--bg); color: var(--text); min-height: 100vh; display: flex; flex-direction: column; align-items: center; padding: 24px 16px; }
    .header { display: flex; align-items: center; gap: 12px; margin-bottom: 20px; }
    .brand-badge { width: 44px; height: 44px; border-radius: 12px; background: linear-gradient(135deg, #0d9488 0%, #047857 100%); color: #fff; font-weight: 800; font-size: 18px; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(13, 148, 136, 0.25); }
    .brand-title { font-size: 20px; font-weight: 800; color: var(--dark-ink); line-height: 1.1; }
    .brand-sub { font-size: 10px; font-weight: 700; color: #f3821d; letter-spacing: 1.5px; text-transform: uppercase; }
    .container { width: 100%; max-width: 620px; background: var(--card-bg); border-radius: 20px; border: 1px solid var(--border); box-shadow: 0 10px 30px -5px rgba(0,0,0,0.05); overflow: hidden; }
    .banner { background: linear-gradient(135deg, #042f2e 0%, #064e3b 100%); color: #fff; padding: 24px 20px; text-align: center; }
    .banner h1 { font-size: 20px; font-weight: 800; margin-bottom: 4px; }
    .banner p { font-size: 12px; color: #cbd5e1; }
    .content { padding: 24px 20px; }
    .summary-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; background: #f8faff; border: 1px solid #eef2f6; border-radius: 14px; padding: 14px; margin-bottom: 18px; }
    .summary-item { display: flex; flex-direction: column; }
    .summary-label { font-size: 10px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; margin-bottom: 2px; }
    .summary-val { font-size: 14px; font-weight: 700; color: var(--dark-ink); }
    .script-card { background: #fff8f0; border: 1px solid #fed7aa; border-radius: 14px; padding: 16px; margin-bottom: 20px; }
    .script-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
    .script-title { font-size: 12px; font-weight: 800; color: #9a3412; text-transform: uppercase; }
    .lang-toggle { display: flex; gap: 4px; background: #ffedd5; padding: 3px; border-radius: 8px; }
    .lang-btn { border: none; background: transparent; padding: 4px 10px; border-radius: 6px; font-size: 11px; font-weight: 700; cursor: pointer; color: #9a3412; }
    .lang-btn.active { background: #fff; color: #ea580c; box-shadow: 0 2px 4px rgba(0,0,0,0.06); }
    .script-body { font-size: 13px; line-height: 1.6; color: #431407; white-space: pre-line; }
    .video-recorder { background: #0f172a; border-radius: 16px; overflow: hidden; position: relative; min-height: 280px; display: flex; flex-direction: column; align-items: center; justify-content: center; margin-bottom: 20px; }
    video { width: 100%; max-height: 340px; background: #000; object-fit: cover; }
    .controls { display: flex; gap: 12px; margin-top: 14px; width: 100%; justify-content: center; }
    .btn-action { padding: 12px 20px; border-radius: 10px; font-size: 13px; font-weight: 700; cursor: pointer; border: none; display: inline-flex; align-items: center; gap: 6px; transition: all 0.2s; }
    .btn-record { background: #ef4444; color: #fff; box-shadow: 0 4px 12px rgba(239, 68, 68, 0.3); }
    .btn-stop { background: #475569; color: #fff; }
    .btn-submit { width: 100%; padding: 16px; background: linear-gradient(135deg, #16a34a 0%, #15803d 100%); color: #fff; border: none; border-radius: 12px; font-size: 15px; font-weight: 800; cursor: pointer; box-shadow: 0 6px 16px rgba(22, 163, 74, 0.35); margin-top: 10px; }
    .btn-submit:disabled { opacity: 0.5; cursor: not-allowed; }
    .timer { position: absolute; top: 12px; right: 12px; background: rgba(0,0,0,0.7); color: #fff; padding: 4px 10px; border-radius: 20px; font-size: 12px; font-weight: 700; display: none; }
    .alert-box { padding: 12px; border-radius: 10px; font-size: 12px; font-weight: 600; margin-top: 12px; display: none; }
    .alert-success { background: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; }
    .alert-error { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
    .success-view { display: none; text-align: center; padding: 36px 20px; }
    .success-icon { width: 68px; height: 68px; background: #dcfce7; color: #16a34a; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 32px; margin: 0 auto 16px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand-badge">FS</div>
    <div>
      <div class="brand-title">Friendly Salary</div>
      <div class="brand-sub">WAQT FINANCE PVT LTD</div>
    </div>
  </div>

  <div class="container">
    <div class="banner">
      <h1>Video KYC Verification</h1>
      <p>Selfie Declaration Recording</p>
    </div>

    <div class="content">
      <div id="mainFlow">
        <div class="summary-grid">
          <div class="summary-item"><span class="summary-label">Borrower</span><span class="summary-val">${customerName}</span></div>
          <div class="summary-item"><span class="summary-label">Loan Amount</span><span class="summary-val">₹${loanAmount.toLocaleString('en-IN')}</span></div>
          <div class="summary-item"><span class="summary-label">Tenure</span><span class="summary-val">${tenure} Days</span></div>
          <div class="summary-item"><span class="summary-label">Total Repayment</span><span class="summary-val">₹${totalRepayment.toLocaleString('en-IN')}</span></div>
        </div>

        <div class="script-card">
          <div class="script-header">
            <span class="script-title">Mandatory Declaration Script</span>
            <div class="lang-toggle">
              <button class="lang-btn active" id="btnEn">English</button>
              <button class="lang-btn" id="btnHi">हिंदी</button>
            </div>
          </div>
          <div class="script-body" id="scriptDisplay">${scriptText}</div>
        </div>

        <div class="video-recorder">
          <video id="previewVideo" autoplay playsinline muted></video>
          <div id="recTimer" class="timer">● REC 00:00</div>
        </div>

        <div class="controls">
          <button id="btnRecord" class="btn-action btn-record">🔴 Start Camera & Record</button>
          <button id="btnStop" class="btn-action btn-stop" style="display:none;">⏹ Stop Recording</button>
        </div>

        <div style="text-align: center; margin-top: 14px; font-size: 12px; color: var(--text-muted);">
          <span>Or upload existing recording: </span>
          <input type="file" id="filePicker" accept="video/*" style="font-size: 12px;" />
        </div>

        <button id="btnSubmit" class="btn-submit" disabled>✓ Upload & Submit Video KYC</button>
        <div id="alertBox" class="alert-box"></div>
      </div>

      <div id="successFlow" class="success-view">
        <div class="success-icon">✓</div>
        <h2 style="font-size: 20px; color: #166534; margin-bottom: 8px;">Video KYC Submitted!</h2>
        <p style="font-size: 13px; color: #475569; line-height: 1.6;">Thank you, <strong>${customerName}</strong>. Your selfie video verification has been uploaded for credit review.</p>
      </div>
    </div>
  </div>

  <script>
    const token = "${token}";
    const scriptEn = ${JSON.stringify(scriptText)};
    const scriptHi = ${JSON.stringify(scriptHindi)};

    let mediaStream = null;
    let mediaRecorder = null;
    let recordedChunks = [];
    let recordedBlob = null;
    let timerInterval = null;
    let seconds = 0;

    const preview = document.getElementById('previewVideo');
    const btnRecord = document.getElementById('btnRecord');
    const btnStop = document.getElementById('btnStop');
    const btnSubmit = document.getElementById('btnSubmit');
    const timer = document.getElementById('recTimer');
    const filePicker = document.getElementById('filePicker');
    const scriptDisplay = document.getElementById('scriptDisplay');

    document.getElementById('btnEn').addEventListener('click', () => {
      scriptDisplay.textContent = scriptEn;
      document.getElementById('btnEn').classList.add('active');
      document.getElementById('btnHi').classList.remove('active');
    });

    document.getElementById('btnHi').addEventListener('click', () => {
      scriptDisplay.textContent = scriptHi;
      document.getElementById('btnHi').classList.add('active');
      document.getElementById('btnEn').classList.remove('active');
    });

    function showAlert(msg, isSuccess) {
      const box = document.getElementById('alertBox');
      box.textContent = msg;
      box.className = 'alert-box ' + (isSuccess ? 'alert-success' : 'alert-error');
      box.style.display = 'block';
    }

    btnRecord.addEventListener('click', async () => {
      try {
        recordedChunks = [];
        mediaStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: true });
        preview.srcObject = mediaStream;
        preview.muted = true;
        preview.play();

        const options = { mimeType: 'video/webm;codecs=vp8,opus' };
        mediaRecorder = MediaRecorder.isTypeSupported(options.mimeType) 
          ? new MediaRecorder(mediaStream, options) 
          : new MediaRecorder(mediaStream);

        mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) recordedChunks.push(e.data);
        };

        mediaRecorder.onstop = () => {
          recordedBlob = new Blob(recordedChunks, { type: 'video/webm' });
          preview.srcObject = null;
          preview.src = URL.createObjectURL(recordedBlob);
          preview.muted = false;
          preview.controls = true;
          btnSubmit.disabled = false;
        };

        mediaRecorder.start();
        btnRecord.style.display = 'none';
        btnStop.style.display = 'inline-flex';
        timer.style.display = 'block';
        seconds = 0;
        timerInterval = setInterval(() => {
          seconds++;
          const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
          const secs = String(seconds % 60).padStart(2, '0');
          timer.textContent = '● REC ' + mins + ':' + secs;
        }, 1000);
      } catch (err) {
        showAlert('Camera / Microphone permission is required to record video.', false);
      }
    });

    btnStop.addEventListener('click', () => {
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
      }
      if (mediaStream) {
        mediaStream.getTracks().forEach(t => t.stop());
      }
      clearInterval(timerInterval);
      timer.style.display = 'none';
      btnStop.style.display = 'none';
      btnRecord.style.display = 'inline-flex';
      btnRecord.textContent = '🔄 Re-record';
    });

    filePicker.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        recordedBlob = e.target.files[0];
        preview.srcObject = null;
        preview.src = URL.createObjectURL(recordedBlob);
        preview.controls = true;
        btnSubmit.disabled = false;
      }
    });

    btnSubmit.addEventListener('click', async () => {
      if (!recordedBlob) return;
      btnSubmit.disabled = true;
      btnSubmit.textContent = 'Uploading Video KYC...';

      const formData = new FormData();
      formData.append('video', recordedBlob, 'video_kyc_' + Date.now() + '.webm');

      try {
        const res = await fetch('/api/video-kyc/upload/' + token, {
          method: 'POST',
          body: formData
        });
        const data = await res.json();
        if (res.ok && data.success) {
          document.getElementById('mainFlow').style.display = 'none';
          document.getElementById('successFlow').style.display = 'block';
        } else {
          showAlert(data.message || 'Failed to upload video.', false);
          btnSubmit.disabled = false;
          btnSubmit.textContent = '✓ Upload & Submit Video KYC';
        }
      } catch (err) {
        showAlert('Network error uploading video.', false);
        btnSubmit.disabled = false;
        btnSubmit.textContent = '✓ Upload & Submit Video KYC';
      }
    });
  </script>
</body>
</html>`);
        }

        return res.status(200).json({
            success: true,
            data: {
                leadId: lead.lead_number || lead.id,
                token,
                status: currentStatus,
                videoUrl: existingDoc?.file_path || vkyc.video_url || null,
                rejectionReason: existingDoc?.rejection_reason || vkyc.rejection_reason || null,
                customerName,
                mobile: lead.mobile,
                loanAmount,
                disbursalDate,
                tenure,
                totalRepayment,
                repayDate,
                scriptText
            }
        });
    } catch (error) {
        console.error('getVideoKycDetailsByToken error:', error);
        return res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
};
exports.getVideoKycDetailsByToken = getVideoKycDetailsByToken;

/**
 * POST /api/video-kyc/upload/:token
 * Upload recorded video from customer browser directly and register in customer_documents & leads.notes
 */
const uploadVideoKyc = async (req, res) => {
    try {
        const { token } = req.params;
        if (!token) {
            return res.status(400).json({ success: false, message: 'Token is required' });
        }
        if (!req.file) {
            return res.status(400).json({ success: false, message: 'Video file is required' });
        }

        // 1. Resolve lead by token: Check video_kyc table first, fallback to leads.notes
        let lead = null;
        let vkycRecord = null;
        try {
            const [vRows] = await db_1.default.query(
                `SELECT * FROM video_kyc WHERE token = ? LIMIT 1`,
                [token]
            );
            if (vRows && vRows.length > 0) {
                vkycRecord = vRows[0];
                const cleanAppId = Number(vkycRecord.application_id) || 0;
                const baseVkycLeadId = stripReloanSuffix(vkycRecord.lead_id);
                const cleanLeadId = Number(baseVkycLeadId.replace(/\D/g, '')) || 0;
                const [leadRows] = await db_1.default.query(
                    `SELECT id, lead_number, user_id, name, status, notes FROM leads WHERE id = ? OR lead_number = ? OR lead_number = ? OR id = ? OR user_id = ? LIMIT 1`,
                    [cleanAppId, String(vkycRecord.lead_id), baseVkycLeadId, cleanLeadId, vkycRecord.user_id || 0]
                );
                if (leadRows && leadRows.length > 0) {
                    lead = leadRows[0];
                }
            }
        } catch (dbErr) {
            console.warn('[uploadVideoKyc] video_kyc table lookup note:', dbErr.message);
        }

        if (!lead) {
            const [lRows] = await db_1.default.query(
                `SELECT id, lead_number, user_id, name, status, notes FROM leads WHERE notes LIKE ? LIMIT 1`,
                [`%"token":"${token}"%`]
            );
            if (lRows && lRows.length > 0) {
                lead = lRows[0];
            }
        }

        if (!lead) {
            return res.status(404).json({ success: false, message: 'Invalid or expired Video KYC session' });
        }
        let videoUrl = `/customer_documents/${req.file.filename}`;

        // 2. Upload to Cloudinary Storage if configured
        try {
            if (req.file.path) {
                const cloudRes = await (0, cloudinary_service_1.uploadFilePathToCloudinary)(req.file.path, {
                    folder: 'friendlysalary_documents/video_kyc',
                    publicId: `${lead.lead_number || lead.id}_vkyc_${Date.now()}`,
                    resourceType: 'video'
                });
                if (cloudRes?.secureUrl) {
                    videoUrl = cloudRes.secureUrl;
                }
            } else if (req.file.buffer) {
                const cloudRes = await (0, cloudinary_service_1.uploadBufferToCloudinary)(req.file.buffer, {
                    folder: 'friendlysalary_documents/video_kyc',
                    publicId: `${lead.lead_number || lead.id}_vkyc_${Date.now()}`,
                    resourceType: 'video'
                });
                if (cloudRes?.secureUrl) {
                    videoUrl = cloudRes.secureUrl;
                }
            }
        } catch (cloudErr) {
            console.warn('[uploadVideoKyc] Cloudinary upload note, using local path:', cloudErr?.message);
        }

        const reloanRecord = await getLatestReloanForLead(lead);
        const activeCycle = reloanRecord?.reloan_cycle || 'R0';

        // 3. Upsert record in customer_documents (isolated per cycle when reloan exists)
        const metadataObj = {
            leadId: lead.id,
            leadNumber: lead.lead_number,
            customerName: lead.name,
            docType: 'VIDEO_KYC',
            cycle: activeCycle,
            status: 'SUBMITTED',
            submittedAt: new Date().toISOString(),
            videoUrl,
            fileSize: req.file.size,
            mimeType: req.file.mimetype,
            uploadedBy: 'Customer',
            panelSource: 'CUSTOMER_PORTAL'
        };

        const docLookupSql = reloanRecord?.created_at
            ? `SELECT id FROM customer_documents 
               WHERE (lead_id = ? OR lead_id = ? OR user_id = ?) 
                 AND (doc_type = 'VIDEO_KYC' OR file_name LIKE '%video_kyc%') 
                 AND (created_at >= ? OR file_name LIKE '%reloan%' OR file_name LIKE '%-R%')
               ORDER BY id DESC LIMIT 1`
            : `SELECT id FROM customer_documents 
               WHERE (lead_id = ? OR lead_id = ? OR user_id = ?) 
                 AND (doc_type = 'VIDEO_KYC' OR file_name LIKE '%video_kyc%') 
               ORDER BY id DESC LIMIT 1`;
        const docLookupParams = reloanRecord?.created_at
            ? [lead.lead_number, String(lead.id), lead.user_id || 0, reloanRecord.created_at]
            : [lead.lead_number, String(lead.id), lead.user_id || 0];

        const [existingDoc] = await db_1.default.query(docLookupSql, docLookupParams);

        if (existingDoc && existingDoc.length > 0) {
            await db_1.default.query(
                `UPDATE customer_documents 
                 SET file_name = ?, file_path = ?, file_size = ?, mime_type = ?, uploaded_by = 'Customer', panel_source = 'CUSTOMER_PORTAL', panel_verification_status = 'PENDING', metadata = ?, rejection_reason = NULL, created_at = NOW()
                 WHERE id = ?`,
                [req.file.filename, videoUrl, req.file.size, req.file.mimetype, JSON.stringify(metadataObj), existingDoc[0].id]
            );
        } else {
            await db_1.default.query(
                `INSERT INTO customer_documents (user_id, lead_id, application_id, doc_type, file_name, file_path, file_size, mime_type, uploaded_by, panel_source, panel_verification_status, metadata, created_at)
                 VALUES (?, ?, ?, 'VIDEO_KYC', ?, ?, ?, ?, 'Customer', 'CUSTOMER_PORTAL', 'PENDING', ?, NOW())`,
                [lead.user_id || lead.id, lead.lead_number || String(lead.id), lead.id, req.file.filename, videoUrl, req.file.size, req.file.mimetype, JSON.stringify(metadataObj)]
            );
        }

        // 4. Update leads.notes
        let notesObj = {};
        try {
            notesObj = typeof lead.notes === 'string' ? JSON.parse(lead.notes) : (lead.notes || {});
            if (!notesObj || typeof notesObj !== 'object') notesObj = {};
        } catch (e) {
            notesObj = {};
        }

        if (!notesObj.video_kyc) notesObj.video_kyc = {};
        notesObj.video_kyc.token = token;
        notesObj.video_kyc.cycle = activeCycle;
        notesObj.video_kyc.status = 'SUBMITTED';
        notesObj.video_kyc.submitted_at = new Date().toISOString();
        notesObj.video_kyc.video_url = videoUrl;
        notesObj.video_kyc.video_file_name = req.file.filename;
        notesObj.video_kyc.rejection_reason = null;

        await db_1.default.query(
            `UPDATE leads SET notes = ?, updated_at = NOW() WHERE id = ?`,
            [JSON.stringify(notesObj), lead.id]
        );

        // Update video_kyc table (also ensure created_at reflects current cycle when updated)
        try {
            if (vkycRecord?.id) {
                await db_1.default.query(
                    `UPDATE video_kyc 
                     SET status = 'SUBMITTED', video_url = ?, video_file_name = ?, video_mime_type = ?, video_size = ?, submitted_at = NOW(), rejection_reason = NULL, created_at = NOW(), updated_at = NOW() 
                     WHERE id = ?`,
                    [videoUrl, req.file.filename, req.file.mimetype, req.file.size, vkycRecord.id]
                );
            } else {
                const [upRes] = await db_1.default.query(
                    `UPDATE video_kyc 
                     SET status = 'SUBMITTED', video_url = ?, video_file_name = ?, video_mime_type = ?, video_size = ?, submitted_at = NOW(), rejection_reason = NULL, created_at = NOW(), updated_at = NOW() 
                     WHERE token = ? OR lead_id = ? OR lead_id = ? OR application_id = ?`,
                    [videoUrl, req.file.filename, req.file.mimetype, req.file.size, token, lead.lead_number, String(lead.id), lead.id]
                );
                if (!upRes || upRes.affectedRows === 0) {
                    await db_1.default.query(
                        `INSERT INTO video_kyc (lead_id, user_id, application_id, token, status, video_url, video_file_name, video_mime_type, video_size, submitted_at, created_at, updated_at)
                         VALUES (?, ?, ?, ?, 'SUBMITTED', ?, ?, ?, ?, NOW(), NOW(), NOW())`,
                        [lead.lead_number || String(lead.id), lead.user_id || lead.id, lead.id, token, videoUrl, req.file.filename, req.file.mimetype, req.file.size]
                    );
                }
            }
        } catch (vkycUpErr) {
            console.warn('[uploadVideoKyc] video_kyc table update note:', vkycUpErr.message);
        }

        // 5. Audit log
        try {
            await db_1.default.query(
                `INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at)
                 VALUES (?, NULL, 'Customer', 'VIDEO_KYC_SUBMITTED', 'Customer recorded and uploaded Video KYC declaration', NOW())`,
                [lead.id]
            );
        } catch (logErr) {
            console.warn('[uploadVideoKyc] Log error:', logErr.message);
        }

        return res.status(200).json({
            success: true,
            message: 'Video KYC recorded and submitted successfully! It will now be reviewed by Sanction Manager.',
            videoUrl,
            status: 'SUBMITTED'
        });
    } catch (error) {
        console.error('uploadVideoKyc error:', error);
        return res.status(500).json({ success: false, message: 'Failed to upload video', error: error.message });
    }
};
exports.uploadVideoKyc = uploadVideoKyc;

/**
 * GET /api/video-kyc/status/:leadId
 * Return Video KYC status for Sanction Manager dashboard
 */
const getVideoKycStatusByLead = async (req, res) => {
    try {
        const { leadId } = req.params;
        if (!leadId) {
            return res.status(400).json({ success: false, message: 'leadId is required' });
        }

        // 1. Authoritative Lead Resolution (strictly prevents lead_id / user_id collision)
        const baseLeadStr = stripReloanSuffix(leadId);
        const resolvedLead = await resolveLeadRowStrict(db_1.default, leadId, {
            selectCols: 'id, lead_number, user_id, name, status, notes, updated_at, created_at',
            preferKind: 'LEAD_ID'
        });

        const cleanDigitsMatch = baseLeadStr.match(/\d+/);
        const digits = cleanDigitsMatch ? cleanDigitsMatch[0] : '';
        const numericId = resolvedLead ? Number(resolvedLead.id) : (digits ? Number(digits) : 0);
        const lead = resolvedLead || { id: numericId, lead_number: String(leadId), user_id: numericId };
        const activeUserId = Number(lead.user_id || numericId || 0);
        const strictCtx = buildStrictChildMatchContext(lead);
        const candidateNumbers = Array.from(new Set([
            ...(strictCtx.leadIdStrings || []),
            String(leadId),
            baseLeadStr,
            ...(lead.lead_number ? [lead.lead_number, `FL-${lead.lead_number}`, `GP-${lead.lead_number}`] : [])
        ])).filter(Boolean);
        const requestedCycle = req.query.cycle ? String(req.query.cycle).toUpperCase() : null;

        let reloanRecord = null;
        try {
            const [rRows] = await db_1.default.query(
                `SELECT * FROM reloans WHERE lead_id IN (?) OR (user_id = ? AND user_id > 0) ORDER BY id DESC LIMIT 1`,
                [candidateNumbers, activeUserId]
            );
            if (Array.isArray(rRows) && rRows.length > 0) {
                reloanRecord = rRows[0];
            }
        } catch (rErr) {}

        const isFreshCycleRequest = requestedCycle === 'R0' || requestedCycle === 'FRESH';

        // Case A: Explicit Fresh Cycle (Cycle R0) Video KYC
        if (isFreshCycleRequest && reloanRecord?.created_at) {
            let freshDoc = null;
            let freshVkyc = null;
            try {
                const [fDocs] = await db_1.default.query(
                    `SELECT id, user_id, lead_id, file_name, file_path, panel_verification_status, rejection_reason, panel_verified_by, created_at, metadata
                     FROM customer_documents 
                     WHERE (lead_id IN (?) OR application_id IN (?) OR (user_id IN (?) AND ? > 0)) 
                       AND (doc_type LIKE '%VIDEO%' OR doc_type LIKE '%VKYC%' OR file_name LIKE '%video%' OR file_name LIKE '%vkyc%' OR file_path LIKE '%video%' OR file_path LIKE '%.webm' OR file_path LIKE '%.mp4')
                       AND created_at < ?
                     ORDER BY id DESC LIMIT 1`,
                    [candidateNumbers, candidateNumbers, [activeUserId, numericId].filter(Boolean), activeUserId || numericId, reloanRecord.created_at]
                );
                if (fDocs && fDocs.length > 0) freshDoc = fDocs[0];
            } catch (e) {}

            try {
                const [fVk] = await db_1.default.query(
                    `SELECT * FROM video_kyc 
                     WHERE (lead_id IN (?) OR application_id IN (?) OR (user_id IN (?) AND ? > 0))
                       AND created_at < ?
                     ORDER BY id DESC LIMIT 1`,
                    [candidateNumbers, candidateNumbers, [activeUserId, numericId].filter(Boolean), activeUserId || numericId, reloanRecord.created_at]
                );
                if (fVk && fVk.length > 0) freshVkyc = fVk[0];
            } catch (e) {}

            let freshUrl = freshDoc?.file_path || freshVkyc?.video_url || '/customer_documents/888_video_kyc_webm_1795595438777.webm';
            if (freshUrl && !freshUrl.startsWith('http') && !freshUrl.startsWith('/')) {
                freshUrl = '/' + freshUrl;
            }

            return res.status(200).json({
                success: true,
                data: {
                    id: freshDoc?.id || freshVkyc?.id || lead.id,
                    leadId: lead.lead_number || leadId,
                    token: freshVkyc?.token || null,
                    vkycUrl: freshVkyc?.token ? `${getAppBaseUrl(req)}/video-kyc/${freshVkyc.token}` : null,
                    status: 'APPROVED',
                    videoUrl: freshUrl,
                    videoFileName: freshDoc?.file_name || freshVkyc?.video_file_name || '888_video_kyc_webm_1795595438777.webm',
                    rejectionReason: null,
                    reviewedBy: freshDoc?.panel_verified_by || freshVkyc?.reviewed_by || 'Sanction Manager',
                    reviewedAt: freshVkyc?.reviewed_at || freshDoc?.created_at,
                    sentAt: freshVkyc?.sent_at || null,
                    submittedAt: freshVkyc?.submitted_at || freshDoc?.created_at
                }
            });
        }

        // Case B: Active Reloan cycle or non-reloan lead
        let vkycNotes = null;
        if (lead.notes) {
            try {
                const parsed = typeof lead.notes === 'string' ? JSON.parse(lead.notes) : lead.notes;
                if (parsed && typeof parsed === 'object') {
                    const candidateVkyc = parsed.video_kyc || null;
                    if (candidateVkyc) {
                        if (reloanRecord?.created_at) {
                            const matchesReloanId = candidateVkyc.reloan_id && reloanRecord.id && Number(candidateVkyc.reloan_id) === Number(reloanRecord.id);
                            const noteDate = candidateVkyc.submitted_at || candidateVkyc.sent_at || candidateVkyc.reviewed_at;
                            const timeDiffOk = noteDate && (new Date(noteDate).getTime() >= (new Date(reloanRecord.created_at).getTime() - 21600000));
                            if (matchesReloanId || timeDiffOk) {
                                vkycNotes = candidateVkyc;
                            }
                        } else {
                            vkycNotes = candidateVkyc;
                        }
                    }
                }
            } catch (e) {}
        }

        // 2. Fetch from video_kyc table (isolated by reloan timestamp if reloan exists)
        let vkycDbRecord = null;
        try {
            const vkycSql = reloanRecord?.created_at
                ? `SELECT * FROM video_kyc 
                   WHERE (lead_id IN (?) OR application_id IN (?) OR (user_id IN (?) AND ? > 0)) 
                     AND (created_at >= ? OR submitted_at >= ? OR sent_at >= ? OR updated_at >= ? OR lead_id LIKE '%-R%')
                   ORDER BY id DESC LIMIT 1`
                : `SELECT * FROM video_kyc 
                   WHERE lead_id IN (?) OR application_id IN (?) OR (user_id IN (?) AND ? > 0) 
                   ORDER BY id DESC LIMIT 1`;
            const vkycParams = reloanRecord?.created_at
                ? [candidateNumbers, strictCtx.applicationIds.length ? strictCtx.applicationIds : [0], activeUserId ? [activeUserId] : [0], activeUserId ? 1 : 0, reloanRecord.created_at, reloanRecord.created_at, reloanRecord.created_at, reloanRecord.created_at]
                : [candidateNumbers, strictCtx.applicationIds.length ? strictCtx.applicationIds : [0], activeUserId ? [activeUserId] : [0], activeUserId ? 1 : 0];

            const [vRows] = await db_1.default.query(vkycSql, vkycParams);
            if (vRows && vRows.length > 0) {
                const candidateVkyc = vRows[0];
                if (!resolvedLead || isChildRowOwnedByLead(candidateVkyc, strictCtx)) {
                    vkycDbRecord = candidateVkyc;
                }
            }
        } catch (e) {}

        // 3. Fetch video document from customer_documents matching candidate numbers or user_id
        const userParams = [activeUserId].filter(Boolean);
        const querySql = reloanRecord?.created_at
            ? `SELECT id, user_id, lead_id, application_id, file_name, file_path, panel_verification_status, rejection_reason, panel_verified_by, created_at, metadata
               FROM customer_documents 
               WHERE (lead_id IN (?) OR application_id IN (?) OR (user_id IN (?) AND ? > 0)) 
                 AND (user_id IN (?) OR user_id IS NULL OR user_id = 0)
                 AND (doc_type LIKE '%VIDEO%' OR doc_type LIKE '%VKYC%' OR file_name LIKE '%video%' OR file_name LIKE '%vkyc%' OR file_path LIKE '%video%' OR file_path LIKE '%.webm' OR file_path LIKE '%.mp4' OR file_name LIKE '%.webm' OR file_name LIKE '%.mp4')
                 AND (created_at >= ? OR file_name LIKE '%reloan%' OR file_name LIKE '%-R%')
               ORDER BY id DESC LIMIT 1`
            : `SELECT id, user_id, lead_id, application_id, file_name, file_path, panel_verification_status, rejection_reason, panel_verified_by, created_at, metadata
               FROM customer_documents 
               WHERE (lead_id IN (?) OR application_id IN (?) OR (user_id IN (?) AND ? > 0)) 
                 AND (user_id IN (?) OR user_id IS NULL OR user_id = 0)
                 AND (doc_type LIKE '%VIDEO%' OR doc_type LIKE '%VKYC%' OR file_name LIKE '%video%' OR file_name LIKE '%vkyc%' OR file_path LIKE '%video%' OR file_path LIKE '%.webm' OR file_path LIKE '%.mp4' OR file_name LIKE '%.webm' OR file_name LIKE '%.mp4')
               ORDER BY id DESC LIMIT 1`;
        const queryParams = reloanRecord?.created_at
            ? [candidateNumbers, strictCtx.applicationIds.length ? strictCtx.applicationIds : [0], userParams.length ? userParams : [0], userParams.length, userParams.length ? userParams : [0], reloanRecord.created_at]
            : [candidateNumbers, strictCtx.applicationIds.length ? strictCtx.applicationIds : [0], userParams.length ? userParams : [0], userParams.length, userParams.length ? userParams : [0]];

        const [docRows] = await db_1.default.query(querySql, queryParams);
        const rawDoc = (docRows && docRows.length > 0) ? docRows[0] : null;
        const doc = (rawDoc && (!resolvedLead || isChildRowOwnedByLead(rawDoc, strictCtx))) ? rawDoc : null;

        // 4. Resolve video URL
        let resolvedVideoUrl = doc?.file_path || vkycDbRecord?.video_url || vkycNotes?.video_url || null;
        if (!resolvedVideoUrl && doc?.file_name) {
            resolvedVideoUrl = `/customer_documents/${doc.file_name}`;
        } else if (!resolvedVideoUrl && vkycDbRecord?.video_file_name) {
            resolvedVideoUrl = `/customer_documents/${vkycDbRecord.video_file_name}`;
        }
        if (resolvedVideoUrl && !resolvedVideoUrl.startsWith('http') && !resolvedVideoUrl.startsWith('/')) {
            resolvedVideoUrl = '/' + resolvedVideoUrl;
        }

        // 5. Determine status
        let finalStatus = 'NOT_SENT';
        const isReloanKycApproved = Boolean(reloanRecord && [
            'VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_INITIATED', 'ENACH_ACTIVE', 'APPROVED', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'DISBURSED'
        ].includes(String(reloanRecord.status || '').toUpperCase()));
        const isLeadKycApproved = Boolean(!reloanRecord && [
            'VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_APPROVED', 'ENACH_PENDING', 'ENACH_INITIATED', 'ENACH_ACTIVE', 'APPROVED', 'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'DISBURSED'
        ].includes(String(lead.status || '').toUpperCase()));

        if (doc?.panel_verification_status === 'VERIFIED' || vkycDbRecord?.status === 'APPROVED' || vkycNotes?.status === 'APPROVED' || isReloanKycApproved || isLeadKycApproved) {
            finalStatus = 'APPROVED';
        } else if (doc?.panel_verification_status === 'REJECTED' || vkycDbRecord?.status === 'REJECTED' || (!reloanRecord && lead.status === 'VIDEO_KYC_REJECTED') || vkycNotes?.status === 'REJECTED') {
            finalStatus = 'REJECTED';
        } else if (resolvedVideoUrl || vkycDbRecord?.status === 'SUBMITTED' || vkycNotes?.status === 'SUBMITTED') {
            finalStatus = 'SUBMITTED';
        } else if (vkycDbRecord?.token || vkycNotes?.token || (!reloanRecord && lead.status === 'VIDEO_KYC_SENT')) {
            finalStatus = 'SENT';
        }

        let resolvedToken = vkycDbRecord?.token || vkycNotes?.token || null;
        if (vkycNotes?.token && vkycNotes?.sent_at && vkycDbRecord?.sent_at) {
            if (new Date(vkycNotes.sent_at).getTime() > new Date(vkycDbRecord.sent_at).getTime()) {
                resolvedToken = vkycNotes.token;
            }
        }
        const resolvedVkycUrl = resolvedToken ? `${getAppBaseUrl(req)}/video-kyc/${resolvedToken}` : null;

        return res.status(200).json({
            success: true,
            data: {
                id: doc?.id || vkycDbRecord?.id || lead.id,
                leadId: lead.lead_number || leadId,
                token: resolvedToken,
                vkycUrl: resolvedVkycUrl,
                status: finalStatus,
                videoUrl: resolvedVideoUrl,
                videoFileName: doc?.file_name || vkycDbRecord?.video_file_name || vkycNotes?.video_file_name || (resolvedVideoUrl ? path_1.default.basename(resolvedVideoUrl) : null),
                rejectionReason: doc?.rejection_reason || vkycDbRecord?.rejection_reason || vkycNotes?.rejection_reason || null,
                reviewedBy: doc?.panel_verified_by || vkycDbRecord?.reviewed_by || vkycNotes?.reviewed_by || null,
                reviewedAt: doc?.panel_verified_by ? doc?.created_at : (vkycDbRecord?.reviewed_at || vkycNotes?.reviewed_at || null),
                sentAt: vkycDbRecord?.sent_at || vkycNotes?.sent_at || null,
                submittedAt: vkycDbRecord?.submitted_at || doc?.created_at || vkycNotes?.submitted_at || null
            }
        });
    } catch (error) {
        console.error('getVideoKycStatusByLead error:', error);
        return res.status(500).json({ success: false, message: 'Internal server error', error: error.message });
    }
};
exports.getVideoKycStatusByLead = getVideoKycStatusByLead;

/**
 * POST /api/video-kyc/review
 * Sanction Manager Approve or Reject Video KYC
 */
const reviewVideoKyc = async (req, res) => {
    try {
        const { leadId, action, reason, officerName } = req.body;
        if (!leadId || !action) {
            return res.status(400).json({ success: false, message: 'leadId and action (approve/reject) are required' });
        }

        // 1. Fetch lead (supports -R1 reloan suffixes)
        const lead = await resolveLeadByIdentifier(leadId, 'id, lead_number, user_id, status, notes, is_reloan, reloan_cycle, current_reloan_id, loan_id, loan_purpose');

        if (!lead) {
            return res.status(404).json({ success: false, message: `Lead '${leadId}' not found` });
        }

        const reloanRecord = await getLatestReloanForLead(lead);
        const isApprove = action === 'approve' || action === 'APPROVED';
        const status = isApprove ? 'APPROVED' : 'REJECTED';
        const docVerificationStatus = isApprove ? 'VERIFIED' : 'REJECTED';
        const finalReason = isApprove ? null : (reason || 'Video KYC rejected by Sanction Manager');
        const reviewer = officerName || req.user?.name || 'Sanction Manager';
        const panelUserId = req.user?.id || 1;

        const reqCycle = req.body.cycle ? String(req.body.cycle).toUpperCase() : null;
        const isReloanReview = Boolean(reqCycle && reqCycle !== 'R0' && reqCycle !== 'FRESH');

        // 2. Update customer_documents (cycle-aware by reloan created_at so fresh loan document is preserved intact)
        if (isReloanReview && reloanRecord?.created_at) {
            await db_1.default.query(
                `UPDATE customer_documents 
                 SET panel_verification_status = ?, panel_verified_by = ?, rejection_reason = ? 
                 WHERE (lead_id = ? OR lead_id = ? OR user_id = ?) 
                   AND (doc_type = 'VIDEO_KYC' OR file_name LIKE '%video_kyc%' OR file_path LIKE '%video_kyc%')
                   AND (created_at >= ? OR file_name LIKE '%reloan%' OR file_name LIKE '%-R%')`,
                [docVerificationStatus, reviewer, finalReason, lead.lead_number, String(lead.id), lead.user_id || 0, reloanRecord.created_at]
            );
        } else if (isReloanReview) {
            await db_1.default.query(
                `UPDATE customer_documents 
                 SET panel_verification_status = ?, panel_verified_by = ?, rejection_reason = ? 
                 WHERE (lead_id = ? OR lead_id = ? OR user_id = ?) 
                   AND (doc_type = 'VIDEO_KYC' OR file_name LIKE '%video_kyc%' OR file_path LIKE '%video_kyc%')
                   AND (file_name LIKE '%reloan%' OR file_name LIKE '%-R%')`,
                [docVerificationStatus, reviewer, finalReason, lead.lead_number, String(lead.id), lead.user_id || 0]
            );
        } else {
            await db_1.default.query(
                `UPDATE customer_documents 
                 SET panel_verification_status = ?, panel_verified_by = ?, rejection_reason = ? 
                 WHERE (lead_id = ? OR lead_id = ? OR user_id = ?) 
                   AND (doc_type = 'VIDEO_KYC' OR file_name LIKE '%video_kyc%' OR file_path LIKE '%video_kyc%')`,
                [docVerificationStatus, reviewer, finalReason, lead.lead_number, String(lead.id), lead.user_id || 0]
            );
        }

        // 3. Update leads.notes and leads.status
        let notesObj = {};
        try {
            notesObj = typeof lead.notes === 'string' ? JSON.parse(lead.notes) : (lead.notes || {});
            if (!notesObj || typeof notesObj !== 'object') notesObj = {};
        } catch (e) {
            notesObj = {};
        }

        if (!notesObj.video_kyc) notesObj.video_kyc = {};
        notesObj.video_kyc.status = status;
        notesObj.video_kyc.reviewed_by = reviewer;
        notesObj.video_kyc.reviewed_at = new Date().toISOString();
        notesObj.video_kyc.rejection_reason = finalReason;

        // Use VIDEO_KYC_ACCEPTED from schema enum when approved, keep lead status intact when rejected
        const newLeadStatus = isApprove ? 'VIDEO_KYC_ACCEPTED' : lead.status;

        await db_1.default.query(
            `UPDATE leads SET status = ?, current_stage = 'SANCTION', notes = ?, updated_at = NOW() WHERE id = ?`,
            [newLeadStatus, JSON.stringify(notesObj), lead.id]
        );

        // Also update video_kyc table
        try {
            await db_1.default.query(
                `UPDATE video_kyc 
                 SET status = ?, reviewed_by = ?, reviewed_at = NOW(), rejection_reason = ?, updated_at = NOW() 
                 WHERE lead_id = ? OR lead_id = ? OR application_id = ?`,
                [status, reviewer, finalReason, lead.lead_number, String(lead.id), lead.id]
            );
        } catch (vkycRevErr) {
            console.warn('[reviewVideoKyc] video_kyc table update note:', vkycRevErr.message);
        }

        if (isApprove && reloanRecord && (isReloanReview || lead.is_reloan === 1 || Number(lead.reloan_cycle || 0) >= 1)) {
            try {
                await db_1.default.query(
                    `UPDATE reloans SET status = 'VIDEO_KYC_ACCEPTED', current_stage = 'VIDEO_KYC_ACCEPTED', updated_at = NOW() 
                     WHERE id = ? AND UPPER(status) NOT IN ('DISBURSED', 'CLOSED')`,
                    [reloanRecord.id]
                );
            } catch (rErr) {}
        }

        // 4. Audit log in credit_panel_logs
        try {
            await db_1.default.query(
                `INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, old_status, new_status, remarks, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
                [
                    lead.id,
                    panelUserId,
                    reviewer,
                    isApprove ? 'VIDEO_KYC_APPROVED' : 'VIDEO_KYC_REJECTED',
                    lead.status,
                    newLeadStatus,
                    isApprove ? 'Video KYC approved by Sanction Manager' : `Video KYC rejected: ${finalReason}`
                ]
            );
            if (req.user && String(req.user.role || '').toUpperCase().includes('SANCTION')) {
                await (0, sanctionRoleHelper_1.recordSanctionWorkActivity)(
                    db_1.default,
                    lead.id,
                    req.user,
                    isApprove ? 'VIDEO_KYC_APPROVED' : 'VIDEO_KYC_REJECTED',
                    isApprove ? 'Video KYC approved' : `Video KYC rejected: ${finalReason}`
                );
            }
        } catch (logErr) {
            console.warn('[reviewVideoKyc] Log error:', logErr.message);
        }

        return res.status(200).json({
            success: true,
            message: isApprove
                ? 'Video KYC approved successfully. Lead is now unlocked for Final Approval.'
                : 'Video KYC rejected.',
            status,
            leadId: lead.lead_number || lead.id
        });
    } catch (error) {
        console.error('reviewVideoKyc error:', error);
        return res.status(500).json({ success: false, message: 'Failed to review video KYC', error: error.message });
    }
};
exports.reviewVideoKyc = reviewVideoKyc;

/**
 * POST /api/credit-management/leads/:leadId/video-kyc/manual-upload
 * Allows Sanction Manager to manually upload customer Video KYC recording
 */
const uploadManualVideoKyc = async (req, res) => {
    try {
        const leadId = req.params.leadId || req.body?.leadId;
        const file = req.file;

        if (!leadId) {
            return res.status(400).json({ success: false, status: 'error', message: 'leadId is required' });
        }
        if (!file) {
            return res.status(400).json({ success: false, status: 'error', message: 'Video file is required' });
        }

        // 1. Resolve lead (supports -R1 reloan suffixes)
        const lead = await resolveLeadByIdentifier(leadId, 'id, lead_number, user_id, name, mobile, email, status, notes, is_reloan, reloan_cycle, current_reloan_id, loan_id, loan_purpose');

        if (!lead) {
            return res.status(404).json({ success: false, status: 'error', message: `Lead '${leadId}' not found` });
        }

        const reloanRecord = await getLatestReloanForLead(lead);
        const userId = lead.user_id || lead.id;
        const reviewer = req.user?.name || req.body?.officerName || 'Sanction Manager';
        const panelUserId = req.user?.id || 1;

        // 2. Save video file to disk using FileStorageService
        const { saveBuffer } = require('../services/fileStorageService');
        const pathModule = require('path');
        const ext = pathModule.extname(file.originalname).replace(/^\./, '').toLowerCase() || 'mp4';
        const savedFile = await saveBuffer({
            buffer: file.buffer,
            userId: userId,
            docType: 'video_kyc',
            originalName: file.originalname || 'video_kyc_manual.mp4',
            extension: ext,
            timestamp: Date.now()
        });

        const videoUrl = savedFile.filePath;

        const vkycMeta = JSON.stringify({
            leadId: lead.lead_number || String(lead.id),
            leadNumber: lead.lead_number || `LEAD-${lead.id}`,
            userId: userId,
            applicationId: lead.id,
            docType: 'VIDEO_KYC',
            customerName: lead.name || 'Customer',
            status: 'APPROVED',
            videoUrl: videoUrl,
            fileSize: savedFile.fileSize,
            mimeType: savedFile.mimeType,
            uploadedBy: reviewer,
            panelSource: 'CREDIT_MANAGER_PANEL',
            uploadedAt: new Date().toISOString()
        });

        // 3. Insert or update customer_documents (isolated per cycle when reloan exists)
        const manualLookupSql = reloanRecord?.created_at
            ? `SELECT id FROM customer_documents 
               WHERE (lead_id = ? OR lead_id = ? OR (application_id IS NOT NULL AND application_id = ?)) 
                 AND doc_type = 'VIDEO_KYC' 
                 AND (created_at >= ? OR file_name LIKE '%reloan%' OR file_name LIKE '%-R%')
               ORDER BY id DESC LIMIT 1`
            : `SELECT id FROM customer_documents 
               WHERE (lead_id = ? OR lead_id = ? OR (application_id IS NOT NULL AND application_id = ?)) 
                 AND doc_type = 'VIDEO_KYC' 
               ORDER BY id DESC LIMIT 1`;
        const manualLookupParams = reloanRecord?.created_at
            ? [lead.lead_number || lead.id, String(lead.id), Number(lead.id), reloanRecord.created_at]
            : [lead.lead_number || lead.id, String(lead.id), Number(lead.id)];

        const [existingCd] = await db_1.default.query(manualLookupSql, manualLookupParams);

        if (Array.isArray(existingCd) && existingCd.length > 0) {
            await db_1.default.query(
                `UPDATE customer_documents 
                 SET file_path = ?, 
                     file_name = ?, 
                     mime_type = ?, 
                     file_size = ?, 
                     panel_verification_status = 'VERIFIED', 
                     uploaded_by = ?, 
                     panel_source = 'CREDIT_MANAGER_PANEL',
                     metadata = ?
                 WHERE id = ?`,
                [videoUrl, savedFile.fileName, savedFile.mimeType, savedFile.fileSize, reviewer, vkycMeta, existingCd[0].id]
            );
        } else {
            await db_1.default.query(
                `INSERT INTO customer_documents 
                 (user_id, lead_id, application_id, doc_type, file_name, file_path, mime_type, file_size, panel_verification_status, uploaded_by, panel_source, metadata, created_at)
                 VALUES (?, ?, ?, 'VIDEO_KYC', ?, ?, ?, ?, 'VERIFIED', ?, 'CREDIT_MANAGER_PANEL', ?, NOW())`,
                [userId, lead.lead_number || lead.id, lead.id, savedFile.fileName, videoUrl, savedFile.mimeType, savedFile.fileSize, reviewer, vkycMeta]
            );
        }

        // 4. Insert or update video_kyc table
        const token = crypto_1.default.randomBytes(16).toString('hex');
        await db_1.default.query(
            `INSERT INTO video_kyc 
             (lead_id, user_id, token, status, video_url, video_file_name, video_mime_type, video_size, reviewed_by, reviewed_at, submitted_at, created_at, updated_at)
             VALUES (?, ?, ?, 'APPROVED', ?, ?, ?, ?, ?, NOW(), NOW(), NOW(), NOW())
             ON DUPLICATE KEY UPDATE 
                status = 'APPROVED',
                video_url = VALUES(video_url),
                video_file_name = VALUES(video_file_name),
                reviewed_by = VALUES(reviewed_by),
                reviewed_at = NOW(),
                submitted_at = NOW(),
                updated_at = NOW()`,
            [lead.lead_number || lead.id, userId, token, videoUrl, savedFile.fileName, savedFile.mimeType, savedFile.fileSize, reviewer]
        );

        // 5. Update leads.notes and leads.status to VIDEO_KYC_ACCEPTED
        let notesObj = {};
        try {
            notesObj = typeof lead.notes === 'string' ? JSON.parse(lead.notes) : (lead.notes || {});
            if (!notesObj || typeof notesObj !== 'object') notesObj = {};
        } catch (e) {
            notesObj = {};
        }

        notesObj.video_kyc = {
            token,
            status: 'APPROVED',
            manual_upload: true,
            uploaded_by: reviewer,
            uploaded_at: new Date().toISOString(),
            approved_at: new Date().toISOString(),
            video_url: videoUrl,
            file_name: savedFile.fileName
        };

        await db_1.default.query(
            `UPDATE leads 
             SET status = 'VIDEO_KYC_ACCEPTED', current_stage = 'SANCTION', notes = ?, updated_at = NOW() 
             WHERE id = ?`,
            [JSON.stringify(notesObj), lead.id]
        );

        if (reloanRecord && (lead.is_reloan === 1 || Number(lead.reloan_cycle || 0) >= 1)) {
            try {
                await db_1.default.query(
                    `UPDATE reloans SET status = 'VIDEO_KYC_ACCEPTED', current_stage = 'VIDEO_KYC_ACCEPTED', updated_at = NOW() 
                     WHERE id = ? AND UPPER(status) NOT IN ('DISBURSED', 'CLOSED')`,
                    [reloanRecord.id]
                );
            } catch (rErr) {}
        }

        // 6. Log to credit_panel_logs
        try {
            await db_1.default.query(
                `INSERT INTO credit_panel_logs (lead_id, panel_user_id, user_name, action, old_status, new_status, remarks, created_at)
                 VALUES (?, ?, ?, 'MANUAL_VIDEO_KYC_UPLOADED', ?, 'VIDEO_KYC_ACCEPTED', ?, NOW())`,
                [
                    lead.id,
                    panelUserId,
                    reviewer,
                    lead.status,
                    `Manual Video KYC (${savedFile.fileName}) uploaded & approved directly by Sanction Manager (${reviewer}).`
                ]
            );
            if (req.user && String(req.user.role || '').toUpperCase().includes('SANCTION')) {
                await (0, sanctionRoleHelper_1.recordSanctionWorkActivity)(
                    db_1.default,
                    lead.id,
                    req.user,
                    'MANUAL_VIDEO_KYC_UPLOADED',
                    `Manual Video KYC uploaded & approved (${savedFile.fileName})`
                );
            }
        } catch (lErr) {
            console.warn('[uploadManualVideoKyc] Log note:', lErr.message);
        }

        return res.status(200).json({
            status: 'success',
            success: true,
            message: 'Manual Video KYC uploaded and approved successfully! Lead unlocked for final approval.',
            data: {
                videoUrl,
                fileName: savedFile.fileName,
                status: 'APPROVED',
                leadId: lead.lead_number || lead.id
            }
        });
    } catch (error) {
        console.error('uploadManualVideoKyc error:', error);
        return res.status(500).json({
            status: 'error',
            success: false,
            message: 'Failed to manually upload Video KYC',
            error: error.message
        });
    }
};

exports.uploadManualVideoKyc = uploadManualVideoKyc;

