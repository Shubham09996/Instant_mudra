"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
  return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.manualAcceptSanctionByManager = exports.renderSanctionActionPage = void 0;
const db_1 = __importDefault(require("../config/db"));
const token_service_1 = require("../services/token.service");
const sanctionPdfGenerator_1 = require("../utils/sanctionPdfGenerator");
const email_service_1 = require("../services/email.service");
const { resolveLeadRowStrict } = require("../utils/leadIdentifierHelper");

/**
 * Render Public Interactive Sanction Acceptance & Verification Page
 */
const renderSanctionActionPage = async (req, res) => {
  try {
    let action = (req.params.action || '').toLowerCase();
    if (!action) {
      if (req.path.includes('reject')) action = 'reject';
      else if (req.path.includes('agreement')) action = 'agreement';
      else action = 'approve';
    }
    const token = req.params.token;

    if (!token) {
      return res.status(400).send(renderErrorHtml('Invalid Request', 'Missing action token. Please check your link.'));
    }

    // Validate token
    const tokenResult = await (0, token_service_1.validateTokenOnly)(token, action);
    if (!tokenResult.valid) {
      if (tokenResult.reason === 'used') {
        return res.send(renderAlreadyCompletedHtml(action));
      }
      if (tokenResult.reason === 'expired') {
        return res.status(400).send(renderErrorHtml('Link Expired', 'This verification link has expired. Please contact support or request a new sanction letter.'));
      }
      return res.status(400).send(renderErrorHtml('Link Not Found', 'The link you opened is invalid or may have been used.'));
    }

    const loanUserId = tokenResult.loanUserId;
    const rawId = String(loanUserId || '').trim();
    const cleanNum = Number(rawId.replace(/\D/g, '')) || 0;

    // Fetch user and loan details
    let customerName = 'Borrower';
    let customerEmail = 'support@friendlysalary.com';
    let customerMobile = 'N/A';
    let loanAmount = 0;
    let tenureDays = 0;
    let interestRate = '';
    let processingFee = 0;
    let netDisbursed = 0;
    let leadRef = rawId.startsWith('GP-') ? rawId : `GP-LEAD-${rawId}`;

    let foundLead = null;
    try {
      foundLead = await resolveLeadRowStrict(db_1.default, rawId, {
        selectCols: 'id, user_id, lead_number, name, mobile, email, approved_amount, requested_amount',
        preferKind: 'LEAD_ID'
      });
      const targetUserId = foundLead?.user_id || cleanNum || 0;
      const targetLeadId = foundLead?.id || cleanNum || 0;

      let foundUser = null;
      if (targetUserId > 0) {
        const [uRows] = await db_1.default.query(
          `SELECT u.id, u.name, u.email, u.mobile_number FROM users u WHERE u.id = ? LIMIT 1`,
          [targetUserId]
        );
        if (Array.isArray(uRows) && uRows.length > 0) {
          foundUser = uRows[0];
        }
      }

      customerName = foundLead?.name || foundUser?.name || customerName;
      customerEmail = foundLead?.email || foundUser?.email || customerEmail;
      customerMobile = foundLead?.mobile || foundUser?.mobile_number || customerMobile;

      // Ensure users table matches active lead's email and name so subsequent queries are in sync
      if (foundLead?.email && targetUserId > 0) {
        try {
          await db_1.default.query(
            `UPDATE users SET email = ?, name = COALESCE(NULLIF(TRIM(?), ''), name) WHERE id = ?`,
            [foundLead.email.trim(), foundLead?.name || '', targetUserId]
          );
        } catch (syncErr) {
          console.warn('[renderSanctionActionPage] user sync note:', syncErr?.message);
        }
      }
      loanAmount = Number(foundLead?.approved_amount || foundLead?.requested_amount || loanAmount);
      leadRef = foundLead?.lead_number || leadRef;

      // Query cam_details matching on lead.id, lead.user_id, lead_number, or cleanNum
      const [camRows] = await db_1.default.query(`
                SELECT * FROM cam_details 
                WHERE user_id = ? OR lead_id = ? OR lead_id = ? OR application_id = ? OR user_id = ?
                ORDER BY id DESC LIMIT 1
            `, [targetUserId, rawId, `LEAD-${targetLeadId}`, targetLeadId, cleanNum]);

      if (Array.isArray(camRows) && camRows.length > 0) {
        const cam = camRows[0];
        const leadApprovedAmount = Number(foundLead?.approved_amount || 0);
        loanAmount = leadApprovedAmount > 0 ? leadApprovedAmount : Number(cam.loan_approved || cam.loan_amount || loanAmount);
        tenureDays = Number(cam.tenure_days || tenureDays);
        processingFee = Number(cam.processing_fee || (cam.processing_fee_percent ? Math.round(loanAmount * (Number(cam.processing_fee_percent) / 100)) : (loanAmount > 0 ? Math.round(loanAmount * 0.10) : 0)));
        const gst = Number(cam.gst_on_processing_fee || (processingFee > 0 ? Math.round(processingFee * 0.18) : 0));
        const docCharges = 0;
        const gstDoc = 0;
        const cfCharges = 0;
        const gstCf = 0;
        const totalUpfront = Number((processingFee + gst).toFixed(2));
        netDisbursed = Math.max(0, Number((loanAmount - totalUpfront).toFixed(2)));
        if (cam.roi_daily_percent) interestRate = `${(Number(cam.roi_daily_percent) * 365).toFixed(0)}% p.a.`;
      } else {
        processingFee = loanAmount > 0 ? Number((loanAmount * 0.10).toFixed(2)) : 0;
        const gst = Number((processingFee * 0.18).toFixed(2));
        const docCharges = 0;
        const gstDoc = 0;
        const cfCharges = 0;
        const gstCf = 0;
        const totalUpfront = Number((processingFee + gst).toFixed(2));
        netDisbursed = Math.max(0, Number((loanAmount - totalUpfront).toFixed(2)));
      }
    } catch (e) {
      console.warn('[renderSanctionActionPage] lead lookup note:', e?.message);
    }

    const maskedEmail = customerEmail.includes('@')
      ? customerEmail.replace(/(.{2})(.*)(?=@)/, (_m, a, b) => a + '*'.repeat(Math.max(1, b.length)))
      : customerEmail;

    const maskedMobile = customerMobile.length >= 10
      ? customerMobile.slice(0, 2) + '******' + customerMobile.slice(-2)
      : customerMobile;

    res.setHeader('Content-Security-Policy', "default-src * 'unsafe-inline' 'unsafe-eval' data: blob:; script-src * 'unsafe-inline' 'unsafe-eval'; style-src * 'unsafe-inline' https:;");

    const isAgreement = action === 'agreement';

    // If customer returned from Digio with success/digio_doc_id or document is already signed
    let isAlreadySignedOnDigio = false;
    let activeDigioSigningUrl = '';
    let activeDigioDocId = '';

    const digioDocId = req.query.digio_doc_id;

    if (isAgreement) {
      try {
        const [agRows] = await db_1.default.query(
          `SELECT id, status, digio_document_id, signing_url FROM loan_agreements WHERE action_token = ? OR lead_id = ? OR lead_id = ? OR digio_document_id = ? ORDER BY id DESC LIMIT 1`,
          [token, rawId, `LEAD-${cleanNum}`, digioDocId || '']
        );
        if (agRows && agRows.length > 0) {
          activeDigioDocId = agRows[0].digio_document_id || '';
          activeDigioSigningUrl = agRows[0].signing_url || '';

          if (agRows[0].status === 'SIGNED') {
            isAlreadySignedOnDigio = true;
          } else if (req.query.status === 'success' || digioDocId) {
            const effectiveDocId = digioDocId || agRows[0].digio_document_id;
            if (effectiveDocId) {
              const { getDigioDocumentDetails, downloadPDFFromDigio, isDigioDocumentSigned } = require('../services/digioService');
              const digioDetails = await getDigioDocumentDetails(effectiveDocId);
              if (isDigioDocumentSigned(digioDetails)) {
                let signedPdfBuffer = null;
                try {
                  signedPdfBuffer = await downloadPDFFromDigio(effectiveDocId);
                } catch (dErr) {
                  console.warn('[renderSanctionActionPage] Agreement signed PDF download note:', dErr.message);
                }
                await db_1.default.query(
                  `UPDATE loan_agreements SET pdf_data = COALESCE(?, pdf_data), status = 'SIGNED', signed_at = NOW() WHERE id = ?`,
                  [signedPdfBuffer, agRows[0].id]
                );
                isAlreadySignedOnDigio = true;
              }
            }
          }
        }
      } catch (digioCheckErr) {
        console.warn('[renderSanctionActionPage] Agreement Digio return check note:', digioCheckErr.message);
      }
    } else {
      // Sanction Letter Digio Verification
      try {
        const [slRows] = await db_1.default.query(
          `SELECT id, lead_id, status, digio_document_id, signing_url FROM sanction_letters WHERE action_token = ? OR lead_id = ? OR lead_id = ? OR lead_id LIKE ? OR digio_document_id = ? ORDER BY id DESC LIMIT 1`,
          [token, rawId, `LEAD-${cleanNum}`, `LEAD-${cleanNum}-R%`, digioDocId || '']
        );
        if (slRows && slRows.length > 0) {
          activeDigioDocId = slRows[0].digio_document_id || '';
          activeDigioSigningUrl = slRows[0].signing_url || '';

          if (slRows[0].status === 'ACCEPTED') {
            isAlreadySignedOnDigio = true;
          } else if (req.query.status === 'success' || digioDocId) {
            const effectiveDocId = digioDocId || slRows[0].digio_document_id;
            if (effectiveDocId) {
              const { getDigioDocumentDetails, downloadPDFFromDigio, isDigioDocumentSigned } = require('../services/digioService');
              const digioDetails = await getDigioDocumentDetails(effectiveDocId);
              if (isDigioDocumentSigned(digioDetails)) {
                let signedPdfBuffer = null;
                try {
                  signedPdfBuffer = await downloadPDFFromDigio(effectiveDocId);
                } catch (dErr) {
                  console.warn('[renderSanctionActionPage] Sanction signed PDF download note:', dErr.message);
                }
                await db_1.default.query(
                  `UPDATE sanction_letters SET pdf_data = COALESCE(?, pdf_data), status = 'ACCEPTED', accepted_via = 'DIGIO_AADHAAR_ESIGN', accepted_at = NOW(), signed_at = NOW() WHERE id = ?`,
                  [signedPdfBuffer, slRows[0].id]
                );
                // Sync lead, reloan (if reloan), workflow using base lead ID (strip -R1/-R2 suffix)
                const targetLead = slRows[0].lead_id;
                const isReloanSl = /-R\d+$/i.test(String(targetLead));
                const baseLeadStr = String(targetLead).replace(/-R\d+$/i, '');
                const resolvedLeadPk = foundLead?.id || Number(baseLeadStr.replace(/\D/g, '')) || 0;
                const resolvedLeadNum = foundLead?.lead_number || baseLeadStr;
                const resolvedUserId = foundLead?.user_id || targetUserId || resolvedLeadPk;
                await db_1.default.query(`UPDATE leads SET status = IF(UPPER(status) IN ('DISBURSED', 'CLOSED', 'APPROVED'), status, 'SANCTION_ACCEPTED'), current_stage = IF(UPPER(status) IN ('DISBURSED', 'CLOSED', 'APPROVED'), current_stage, 'SANCTION'), credit_status = IF(UPPER(status) IN ('DISBURSED', 'CLOSED', 'APPROVED'), credit_status, 'SANCTION_ACCEPTED'), updated_at = NOW() WHERE lead_number = ? OR id = ?`, [resolvedLeadNum, resolvedLeadPk]);
                if (isReloanSl) {
                  await db_1.default.query(`UPDATE reloans SET status = IF(UPPER(status) IN ('DISBURSED', 'CLOSED', 'APPROVED'), status, 'SANCTION_ACCEPTED'), current_stage = IF(UPPER(status) IN ('DISBURSED', 'CLOSED', 'APPROVED'), current_stage, 'SANCTION_ACCEPTED'), updated_at = NOW() WHERE (reloan_number = ? OR (lead_id = ? AND (user_id = ? OR user_id IS NULL OR user_id = 0)) OR id = (SELECT current_reloan_id FROM leads WHERE id = ? LIMIT 1))`, [targetLead, resolvedLeadPk, resolvedUserId, resolvedLeadPk]);
                }
                await db_1.default.query(`UPDATE credit_manager_lead_workflows SET workflow_status = 'sanction_accepted', case_status = 'SANCTION_ACCEPTED', updated_at = NOW() WHERE application_id = ? OR (user_id = ? AND (application_id IS NULL OR application_id = 0 OR application_id = ?))`, [resolvedLeadPk, resolvedUserId, resolvedLeadPk]);
                
                // Save Digio signed PDF directly into customer_documents folder & database
                if (signedPdfBuffer && signedPdfBuffer.length > 0) {
                  try {
                    const { saveCustomerDocument } = require('../utils/documentStorage');
                    const resolvedUserId = targetUserId || cleanNum || 0;
                    await saveCustomerDocument({
                      userId: resolvedUserId,
                      leadId: targetLead,
                      docType: 'SANCTION_LETTER',
                      fileName: `${resolvedUserId || 1}_sanction_letter_accepted.pdf`,
                      pdfBuffer: signedPdfBuffer,
                      uploadedBy: 'Customer',
                      panelSource: 'CUSTOMER_DOCUMENTS',
                      metadata: {
                        status: 'SIGNED',
                        acceptedVia: 'DIGIO_AADHAAR_ESIGN',
                        digioDocumentId: effectiveDocId,
                        source: 'DIGIO_CUSTOMER_ACTION_PAGE',
                        signedAt: new Date().toISOString()
                      }
                    });
                    console.log(`✓ [renderSanctionActionPage] Saved Digio signed sanction letter to customer_documents for User ${resolvedUserId} (Lead: ${targetLead})`);
                  } catch (saveDocErr) {
                    console.warn('[renderSanctionActionPage] Error saving signed sanction letter to customer_documents:', saveDocErr.message);
                  }
                }
                
                isAlreadySignedOnDigio = true;
              }
            }
          }
        }
      } catch (digioCheckErr) {
        console.warn('[renderSanctionActionPage] Sanction Digio return check note:', digioCheckErr.message);
      }
    }

    // Render Acceptance HTML
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${isAgreement ? 'Loan Agreement Acceptance — Friendly Salary' : 'Sanction Letter Acceptance — Friendly Salary'}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --primary: #0d9488;
      --primary-dark: #0f766e;
      --coral: #047857;
      --dark-ink: #042f2e;
      --navy: #022c22;
      --bg: #f8faff;
      --card-bg: #ffffff;
      --border: #e2e8f0;
      --text: #1e293b;
      --text-muted: #64748b;
      --success: #16a34a;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Plus Jakarta Sans', sans-serif; }
    body {
      background-color: var(--bg);
      color: var(--text);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 24px 16px;
    }
    .header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 24px;
    }
    .brand-badge {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: linear-gradient(135deg, #0d9488 0%, #047857 100%);
      color: #fff;
      font-weight: 800;
      font-size: 18px;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 12px rgba(13, 148, 136, 0.25);
    }
    .brand-title {
      font-size: 20px;
      font-weight: 800;
      color: var(--dark-ink);
      line-height: 1.1;
    }
    .brand-sub {
      font-size: 10px;
      font-weight: 700;
      color: #f3821d;
      letter-spacing: 1.5px;
      text-transform: uppercase;
    }
    .container {
      width: 100%;
      max-width: 580px;
      background: var(--card-bg);
      border-radius: 20px;
      border: 1px solid var(--border);
      box-shadow: 0 10px 30px -5px rgba(0,0,0,0.05);
      overflow: hidden;
    }
    .banner {
      background: linear-gradient(135deg, #042f2e 0%, #064e3b 100%);
      color: #fff;
      padding: 28px 24px;
      text-align: center;
      position: relative;
    }
    .banner h1 {
      font-size: 22px;
      font-weight: 800;
      margin-bottom: 6px;
    }
    .banner p {
      font-size: 13px;
      color: #cbd5e1;
    }
    .banner .badge {
      display: inline-block;
      margin-top: 12px;
      background: rgba(255,255,255,0.15);
      backdrop-filter: blur(8px);
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.5px;
    }
    .content {
      padding: 24px;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
      background: #f8faff;
      border: 1px solid #eef2f6;
      border-radius: 14px;
      padding: 16px;
      margin-bottom: 20px;
    }
    .summary-item {
      display: flex;
      flex-direction: column;
    }
    .summary-label {
      font-size: 11px;
      font-weight: 600;
      color: var(--text-muted);
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 2px;
    }
    .summary-val {
      font-size: 15px;
      font-weight: 700;
      color: var(--dark-ink);
    }
    .summary-val.highlight {
      color: var(--primary);
      font-size: 18px;
    }
    .doc-preview-box {
      border: 1px dashed #cbd5e1;
      background: #fafafa;
      border-radius: 12px;
      padding: 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 24px;
    }
    .doc-info {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .doc-icon {
      width: 36px;
      height: 36px;
      background: #fee2e2;
      color: #ef4444;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 12px;
    }
    .btn-pdf {
      padding: 8px 14px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 700;
      color: var(--text);
      cursor: pointer;
      text-decoration: none;
      transition: all 0.2s;
    }
    .btn-pdf:hover {
      background: #e2e8f0;
    }
    .otp-section {
      background: #fff;
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 20px;
      text-align: center;
    }
    .step-title {
      font-size: 15px;
      font-weight: 700;
      color: var(--dark-ink);
      margin-bottom: 6px;
    }
    .step-desc {
      font-size: 12px;
      color: var(--text-muted);
      margin-bottom: 16px;
    }
    .btn-send-otp {
      width: auto;
      padding: 10px 16px;
      background: #f1f5f9;
      color: var(--dark-ink);
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.2s;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .btn-send-otp:hover {
      background: #e2e8f0;
    }
    .otp-input-group {
      display: block;
      margin-top: 14px;
    }
    .otp-inputs {
      display: flex;
      justify-content: center;
      gap: 10px;
      margin: 16px 0;
    }
    .otp-digit {
      width: 48px;
      height: 56px;
      text-align: center;
      font-size: 24px;
      font-weight: 800;
      color: var(--dark-ink);
      border: 2px solid var(--border);
      border-radius: 12px;
      outline: none;
      background: #fafafa;
      transition: all 0.2s;
    }
    .otp-digit:focus {
      background: #fff;
      border-color: var(--primary);
      box-shadow: 0 0 0 4px rgba(210, 57, 171, 0.15);
    }
    .btn-verify {
      width: 100%;
      padding: 16px;
      background: linear-gradient(135deg, #16a34a 0%, #15803d 100%);
      color: white;
      border: none;
      border-radius: 12px;
      font-size: 16px;
      font-weight: 800;
      cursor: pointer;
      box-shadow: 0 6px 18px rgba(22, 163, 74, 0.35);
      transition: all 0.2s;
      margin-top: 8px;
    }
    .btn-verify:hover {
      opacity: 0.95;
      transform: translateY(-1px);
    }
    .alert-box {
      padding: 12px 16px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 600;
      margin-top: 16px;
      display: none;
      text-align: left;
    }
    .alert-success { background: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; }
    .alert-error { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
    .footer-note {
      margin-top: 20px;
      font-size: 11px;
      color: var(--text-muted);
      text-align: center;
      line-height: 1.5;
    }
    .success-view {
      display: none;
      text-align: center;
      padding: 36px 20px;
    }
    .success-icon {
      width: 72px;
      height: 72px;
      background: #dcfce7;
      color: #16a34a;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 36px;
      margin: 0 auto 20px;
    }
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
      <h1>${isAgreement ? 'Loan Agreement & Terms' : (action === 'reject' ? 'Loan Application Review' : 'Sanction Letter & KFS')}</h1>
      <p>${isAgreement ? 'Digital Execution & Email OTP Verification' : 'Instant Digital Verification & E-Acceptance'}</p>
      <div class="badge">APPLICATION REF: ${leadRef}</div>
    </div>

    <div class="content">
      <div id="mainFlow">
        <div class="summary-grid">
          <div class="summary-item">
            <span class="summary-label">Borrower Name</span>
            <span class="summary-val">${customerName}</span>
          </div>
          <div class="summary-item">
            <span class="summary-label">Approved Amount</span>
            <span class="summary-val highlight">₹${loanAmount.toLocaleString('en-IN')}</span>
          </div>
          <div class="summary-item">
            <span class="summary-label">Tenure</span>
            <span class="summary-val">${tenureDays} Days</span>
          </div>
          <div class="summary-item">
            <span class="summary-label">Net Disbursal</span>
            <span class="summary-val">₹${netDisbursed.toLocaleString('en-IN')}</span>
          </div>
        </div>

        <div class="doc-preview-box">
          <div class="doc-info">
            <div class="doc-icon">PDF</div>
            <div>
              <div style="font-size: 13px; font-weight: 700;">${isAgreement ? 'Official Loan Agreement (Master Document)' : '14-Page Sanction Letter & KFS'}</div>
              <div style="font-size: 11px; color: var(--text-muted);">${isAgreement ? 'Comprehensive agreement & schedule terms' : 'Includes Key Fact Statement & Terms'}</div>
            </div>
          </div>
          <a href="${isAgreement ? `/api/loan-agreements/${foundLead?.id || cleanNum || rawId}/view` : `/api/sanction-letter/${foundLead?.id || cleanNum || rawId}/view`}" target="_blank" class="btn-pdf">Preview PDF ↗</a>
        </div>

        ${activeDigioSigningUrl ? `
        <!-- Digio Aadhaar eSign Primary Section -->
        <div style="background: linear-gradient(135deg, #042f2e 0%, #065f46 100%); color: #fff; border-radius: 16px; padding: 22px 20px; text-align: center; margin-bottom: 24px; box-shadow: 0 4px 18px rgba(6, 95, 70, 0.25);">
          <div style="display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; background: rgba(255,255,255,0.18); border-radius: 50%; margin-bottom: 10px; font-size: 20px;">
            🪪
          </div>
          <h3 style="font-size: 17px; font-weight: 800; margin-bottom: 6px;">
            Aadhaar eSign via Digio
          </h3>
          <p style="font-size: 12px; color: #a7f3d0; line-height: 1.5; margin-bottom: 18px; max-width: 440px; margin-left: auto; margin-right: auto;">
            Legally execute and sign your official ${isAgreement ? 'Loan Agreement' : 'Sanction Letter & Key Fact Statement (KFS)'} instantly via Digio's UIDAI Aadhaar OTP verification.
          </p>
          <a href="${activeDigioSigningUrl}" target="_self" style="display: block; width: 100%; max-width: 380px; margin: 0 auto; padding: 15px 24px; background: #ffffff; color: #042f2e; font-weight: 800; font-size: 15px; border-radius: 12px; text-decoration: none; box-shadow: 0 4px 14px rgba(0,0,0,0.15); transition: all 0.2s;">
            🔒 Proceed to Digio Aadhaar eSign →
          </a>
          <div style="margin-top: 14px; font-size: 11px; color: #6ee7b7; display: flex; align-items: center; justify-content: center; gap: 8px;">
            <span>✓ 100% Paperless</span>
            <span>&bull;</span>
            <span>✓ UIDAI Verified</span>
            <span>&bull;</span>
            <span>✓ IT Act 2000 Compliant</span>
          </div>
          <div style="margin-top: 12px; font-size: 11px;">
            <a href="?status=success&digio_doc_id=${activeDigioDocId}" style="color: #cbd5e1; text-decoration: underline;">Already signed on Digio? Click here to refresh status ↻</a>
          </div>
        </div>
        ` : ''}

        <div class="otp-section" ${activeDigioSigningUrl ? 'style="border-top: 1px dashed #cbd5e1;"' : ''}>
          <div class="step-title">${activeDigioSigningUrl ? 'Alternative: E-Sign via Email OTP' : (isAgreement ? 'E-Sign Verification via Email OTP' : 'Electronic Consent & OTP Verification')}</div>
          <div class="step-desc">
            Enter the 6-digit OTP code sent to your registered contact: <strong id="targetContact">${maskedEmail}</strong> / ${maskedMobile}
          </div>

          <div id="otpGroup" class="otp-input-group">
            <div class="otp-inputs">
              <input type="text" inputmode="numeric" maxlength="1" class="otp-digit" id="otp0" autofocus />
              <input type="text" inputmode="numeric" maxlength="1" class="otp-digit" id="otp1" />
              <input type="text" inputmode="numeric" maxlength="1" class="otp-digit" id="otp2" />
              <input type="text" inputmode="numeric" maxlength="1" class="otp-digit" id="otp3" />
              <input type="text" inputmode="numeric" maxlength="1" class="otp-digit" id="otp4" />
              <input type="text" inputmode="numeric" maxlength="1" class="otp-digit" id="otp5" />
            </div>

            <button id="verifyBtn" class="btn-verify">${isAgreement ? '✓ I Agree & Sign Loan Agreement' : '✓ I Agree & Accept Sanction Letter'}</button>
          </div>

          <div style="margin-top: 16px; display: flex; align-items: center; justify-content: center; gap: 10px;">
            <button id="sendOtpBtn" class="btn-send-otp">📩 Send / Resend OTP</button>
          </div>

          <div id="alertBox" class="alert-box"></div>
        </div>

        <div class="footer-note">
          ${isAgreement 
            ? "By clicking 'Sign Loan Agreement', you confirm having read and agreed to the Master Loan Agreement terms, interest charges, repayment schedule, and authorize legal digital execution via OTP verification."
            : "By clicking 'Accept', you confirm having read and agreed to the Key Fact Statement (KFS), terms of sanction, and authorize Friendly Salary to proceed with Loan Agreement preparation."}
        </div>
      </div>

      <div id="successFlow" class="success-view">
        <div class="success-icon">✓</div>
        <h2 style="font-size: 22px; font-weight: 800; color: #166534; margin-bottom: 8px;">${isAgreement ? 'Loan Agreement Signed Successfully!' : 'Sanction Letter Aadhaar eSigned Successfully!'}</h2>
        <p style="font-size: 14px; color: #475569; line-height: 1.6; margin-bottom: 20px;">
          Thank you, <strong>${customerName}</strong>. Your ${isAgreement ? 'Loan Agreement' : 'Sanction Letter & Key Fact Statement (KFS)'} has been legally signed and validated via Digio Aadhaar eSign in our system.
        </p>
        <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 16px; font-size: 13px; color: #15803d; line-height: 1.5;">
          ${isAgreement
            ? 'All pre-disbursal conditions are now fulfilled. Our Operations team has initiated the direct bank disbursal process.'
            : 'Our Credit Management team has been notified. Your sanction acceptance via Digio Aadhaar eSign has been registered.'}
        </div>
      </div>
    </div>
  </div>

  <script>
    const token = "${token}";
    const action = "${action}";

    function showAlert(msg, isSuccess) {
      const box = document.getElementById('alertBox');
      box.textContent = msg;
      box.className = 'alert-box ' + (isSuccess ? 'alert-success' : 'alert-error');
      box.style.display = 'block';
    }

    async function handleSendOtp() {
      const btn = document.getElementById('sendOtpBtn');
      btn.disabled = true;
      btn.textContent = 'Sending OTP...';

      try {
        const res = await fetch('/api/loan-action/send-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, action })
        });
        const data = await res.json();
        if (res.ok && data.status === 'success') {
          showAlert('✓ ' + data.message, true);
          btn.textContent = '📩 Resend OTP';
          btn.disabled = false;
        } else {
          showAlert(data.message || 'Failed to send OTP. Please try again.', false);
          btn.disabled = false;
          btn.textContent = '📩 Send OTP';
        }
      } catch (err) {
        showAlert('Network error sending OTP. Please check your connection.', false);
        btn.disabled = false;
        btn.textContent = '📩 Send OTP';
      }
    }

    function setupOtpInputs() {
      const inputs = document.querySelectorAll('.otp-digit');
      inputs.forEach((input, index) => {
        input.addEventListener('input', (e) => {
          const val = e.target.value;
          if (val.length > 1) {
            e.target.value = val.slice(-1);
          }
          if (e.target.value && index < inputs.length - 1) {
            inputs[index + 1].focus();
          }
        });

        input.addEventListener('keydown', (e) => {
          if (e.key === 'Backspace' && !input.value && index > 0) {
            inputs[index - 1].focus();
          }
          if (e.key === 'Enter') {
            handleVerifyOtp();
          }
        });

        input.addEventListener('paste', (e) => {
          e.preventDefault();
          const pasted = (e.clipboardData || window.clipboardData).getData('text').trim().replace(/\\D/g, '');
          if (pasted) {
            for (let i = 0; i < inputs.length; i++) {
              if (i < pasted.length) {
                inputs[i].value = pasted[i];
              }
            }
            const nextIdx = Math.min(pasted.length, inputs.length - 1);
            inputs[nextIdx].focus();
          }
        });
      });

      const verifyBtn = document.getElementById('verifyBtn');
      if (verifyBtn && !verifyBtn._bound) {
        verifyBtn._bound = true;
        verifyBtn.addEventListener('click', handleVerifyOtp);
      }

      const sendOtpBtn = document.getElementById('sendOtpBtn');
      if (sendOtpBtn && !sendOtpBtn._bound) {
        sendOtpBtn._bound = true;
        sendOtpBtn.addEventListener('click', handleSendOtp);
      }

      if (inputs[0]) inputs[0].focus();
    }

    async function handleVerifyOtp() {
      const inputs = document.querySelectorAll('.otp-digit');
      let otp = '';
      inputs.forEach(i => otp += i.value.trim());

      if (otp.length !== 6) {
        showAlert('Please enter the complete 6-digit OTP.', false);
        return;
      }

      const btn = document.getElementById('verifyBtn');
      btn.disabled = true;
      btn.textContent = 'Verifying & Registering Consent...';

      try {
        const res = await fetch('/api/loan-action/verify-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, action, otp })
        });
        const data = await res.json();
        if (res.ok && data.status === 'success') {
          document.getElementById('mainFlow').style.display = 'none';
          document.getElementById('successFlow').style.display = 'block';
        } else {
          showAlert(data.message || 'Invalid OTP. Please verify the code and try again.', false);
          btn.disabled = false;
          btn.textContent = action === 'agreement' ? '✓ I Agree & Sign Loan Agreement' : '✓ I Agree & Accept Sanction Letter';
        }
      } catch (err) {
        showAlert('Network error verifying OTP.', false);
        btn.disabled = false;
        btn.textContent = action === 'agreement' ? '✓ I Agree & Sign Loan Agreement' : '✓ I Agree & Accept Sanction Letter';
      }
    }

    function checkCompletedState() {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get('status') === 'success' || urlParams.get('digio_doc_id') || "${isAlreadySignedOnDigio ? 'true' : 'false'}" === 'true') {
        const mainEl = document.getElementById('mainFlow');
        const successEl = document.getElementById('successFlow');
        if (mainEl && successEl) {
          mainEl.style.display = 'none';
          successEl.style.display = 'block';
        }
      }
    }

    document.addEventListener('DOMContentLoaded', () => {
      setupOtpInputs();
      checkCompletedState();
    });
    setupOtpInputs();
    checkCompletedState();
  </script>
</body>
</html>`;

    res.send(html);
  } catch (error) {
    console.error('Error rendering sanction action page:', error);
    res.status(500).send(renderErrorHtml('Server Error', 'Could not load sanction action page.'));
  }
};
exports.renderSanctionActionPage = renderSanctionActionPage;

/**
 * Manual Accept Sanction by Sanction Manager (Bypass for manual verification over call/email)
 */
const manualAcceptSanctionByManager = async (req, res) => {
  try {
    const leadId = req.params.leadId || req.body.leadId;
    const rawId = String(leadId || '').trim();
    const cleanNum = Number(rawId.replace(/\D/g, '')) || 0;

    // Find user & lead info strictly (no lead_id / user_id collision)
    const matchedLead = await resolveLeadRowStrict(db_1.default, rawId, {
      selectCols: 'id, user_id, lead_number, name, email',
      preferKind: 'LEAD_ID'
    });
    let user = null;
    if (matchedLead) {
      let uRow = {};
      if (matchedLead.user_id) {
        const [uRes] = await db_1.default.query(
          `SELECT id, name, first_name, last_name, email FROM users WHERE id = ? LIMIT 1`,
          [matchedLead.user_id]
        );
        if (Array.isArray(uRes) && uRes.length > 0) uRow = uRes[0];
      }
      user = {
        id: matchedLead.user_id || uRow.id || cleanNum,
        lead_number: matchedLead.lead_number,
        full_name: matchedLead.name || uRow.name || [uRow.first_name, uRow.last_name].filter(Boolean).join(' '),
        personal_email: matchedLead.email || uRow.email || '',
        application_id: matchedLead.id
      };
    }

    const canonicalLeadId = user?.lead_number || rawId;
    const userId = user?.id || cleanNum;
    const appId = user?.application_id || cleanNum;

    // Update sanction_letters
    const [existingSl] = await db_1.default.query(`
            SELECT id FROM sanction_letters 
            WHERE lead_id = ? OR lead_id = ? ORDER BY id DESC LIMIT 1
        `, [canonicalLeadId, Number(appId) === Number(userId) ? String(userId) : String(appId)]);

    if (Array.isArray(existingSl) && existingSl.length > 0) {
      await db_1.default.query(`
                UPDATE sanction_letters 
                SET status = 'ACCEPTED', accepted_at = NOW(), accepted_via = 'Sanction Manager (Manual)' 
                WHERE id = ?
            `, [existingSl[0].id]);
    } else {
      await db_1.default.query(`
                INSERT INTO sanction_letters (lead_id, status, accepted_at, accepted_via) 
                VALUES (?, 'ACCEPTED', NOW(), 'Sanction Manager (Manual)')
            `, [canonicalLeadId]);
    }

    // Update credit workflow
    await db_1.default.query(`
            UPDATE credit_manager_lead_workflows 
            SET workflow_status = 'sanction_accepted', case_status = 'SANCTION_ACCEPTED', updated_at = NOW() 
            WHERE application_id = ? OR (user_id = ? AND (application_id IS NULL OR application_id = 0 OR application_id = ?))
        `, [appId, userId, appId]);

    // Update leads table status
    try {
      await db_1.default.query(`
            UPDATE leads 
            SET status = 'SANCTION_ACCEPTED', credit_status = 'SANCTION_ACCEPTED', updated_at = NOW() 
            WHERE id = ? OR lead_number = ?
        `, [appId, canonicalLeadId]);
    } catch (lErr) {
      console.warn('[manualAcceptSanction] leads update note:', lErr?.message);
    }

    // Update reloans table status
    try {
      await db_1.default.query(`
            UPDATE reloans 
            SET status = 'SANCTION_ACCEPTED', current_stage = 'SANCTION_ACCEPTED', updated_at = NOW() 
            WHERE reloan_number = ? OR (lead_id = ? AND (user_id = ? OR user_id IS NULL OR user_id = 0)) OR id = (SELECT current_reloan_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1)
        `, [canonicalLeadId, appId, userId, appId, canonicalLeadId]);
    } catch (rErr) {
      console.warn('[manualAcceptSanction] reloans update note:', rErr?.message);
    }

    // Regenerate accepted 18-page PDF
    try {
      await (0, sanctionPdfGenerator_1.generate18PageSanctionPdf)(canonicalLeadId);
    } catch (pdfErr) {
      console.warn('[manualAcceptSanction] PDF regeneration note:', pdfErr.message);
    }

    res.json({
      success: true,
      status: 'ACCEPTED',
      message: `✓ Sanction letter successfully marked as ACCEPTED for Lead ${canonicalLeadId}.`
    });
  } catch (error) {
    console.error('Error in manualAcceptSanctionByManager:', error);
    res.status(500).json({ success: false, message: 'Failed to accept sanction letter', error: error.message });
  }
};
exports.manualAcceptSanctionByManager = manualAcceptSanctionByManager;

function renderErrorHtml(title, message) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${title} — Friendly Salary</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;800&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Plus Jakarta Sans', sans-serif; background: #f8faff; color: #1e293b; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 16px; margin: 0; }
    .card { background: #fff; max-width: 460px; width: 100%; border-radius: 16px; border: 1px solid #e2e8f0; padding: 32px 24px; text-align: center; box-shadow: 0 10px 25px rgba(0,0,0,0.05); }
    .icon { width: 60px; height: 60px; background: #fef2f2; color: #ef4444; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 28px; margin: 0 auto 16px; font-weight: bold; }
    h2 { font-size: 20px; color: #0f172a; margin-bottom: 8px; }
    p { font-size: 13px; color: #64748b; line-height: 1.5; margin-bottom: 24px; }
    .btn { display: inline-block; padding: 10px 20px; background: #2b306a; color: #fff; border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 13px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">!</div>
    <h2>${title}</h2>
    <p>${message}</p>
    <a href="${process.env.FRONTEND_URL || '/'}" class="btn">Return to Home</a>
  </div>
</body>
</html>`;
}

function renderAlreadyCompletedHtml(action) {
  const isAgreement = action === 'agreement';
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${isAgreement ? 'Agreement Already Signed — Friendly Salary' : 'Action Already Registered — Friendly Salary'}</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;800&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Plus Jakarta Sans', sans-serif; background: #f8faff; color: #1e293b; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 16px; margin: 0; }
    .card { background: #fff; max-width: 480px; width: 100%; border-radius: 20px; border: 1px solid #e2e8f0; padding: 36px 24px; text-align: center; box-shadow: 0 10px 25px rgba(0,0,0,0.05); }
    .icon { width: 64px; height: 64px; background: #f0fdf4; color: #16a34a; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 32px; margin: 0 auto 16px; font-weight: bold; }
    h2 { font-size: 20px; color: #166534; margin-bottom: 8px; font-weight: 800; }
    p { font-size: 13px; color: #475569; line-height: 1.6; margin-bottom: 24px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">✓</div>
    <h2>${isAgreement ? 'Loan Agreement Already Signed' : 'Sanction Already Accepted'}</h2>
    <p>${isAgreement 
      ? 'Your electronic signature and OTP verification for this Loan Agreement have already been successfully completed in our system.' 
      : 'Your acceptance and electronic consent for this sanction letter have already been successfully confirmed in our system.'}</p>
    <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:12px;color:#15803d;font-size:12px;font-weight:600;">
      ${isAgreement 
        ? 'Our Operations team has initiated loan disbursal to your verified bank account.' 
        : 'Our Sanction Team is currently preparing your Loan Agreement.'}
    </div>
  </div>
</body>
</html>`;
}
