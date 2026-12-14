"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
  return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendRejectionEmail = exports.sendEnachMandateEmail = exports.sendVideoKycLinkEmail = exports.sendLoanAgreementEmail = exports.sendSanctionLetterEmail = exports.sendOtpEmail = exports.sendEmailWithAttachment = exports.sendEmail = void 0;

const nodemailer_1 = __importDefault(require("nodemailer"));
const axios_1 = __importDefault(require("axios"));
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));

dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../.env') });
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../../.env') });
dotenv_1.default.config({ path: path_1.default.resolve(process.cwd(), 'server/.env') });
dotenv_1.default.config({ path: path_1.default.resolve(process.cwd(), '.env') });
dotenv_1.default.config();

// ── Hostinger Mail SDK Integration ──────────────────────────────────────────
let hostingerSdk = null;
try {
  hostingerSdk = require('@hostinger/mail-sdk');
} catch (e) {
  console.warn('[email.service] Notice: @hostinger/mail-sdk load note:', e.message);
}

let cachedMailboxResourceId = process.env.HOSTINGER_MAILBOX_RESOURCE_ID || 'ACb97dd14dc371fff2e0ab86bf287e';

/**
 * Helper to discover or retrieve the Hostinger Mailbox Resource ID
 */
async function getHostingerMailboxResourceId(apiConfig) {
  if (cachedMailboxResourceId) {
    return cachedMailboxResourceId;
  }
  if (!hostingerSdk) return null;

  try {
    const accountApi = new hostingerSdk.AccountApi(apiConfig);
    const accountRes = await accountApi.getCurrentAccount();
    const mailboxes = accountRes.data?.data?.mailboxes || [];
    const targetEmail = (process.env.HOSTINGER_MAILBOX_EMAIL || 'sanction@friendlysalary.com').toLowerCase();
    const found = mailboxes.find(m => m.address && m.address.toLowerCase() === targetEmail) || mailboxes[0];
    if (found?.resourceId) {
      cachedMailboxResourceId = found.resourceId;
      console.log(`✓ [Hostinger Mail SDK] Auto-discovered Mailbox Resource ID: ${cachedMailboxResourceId} for ${found.address}`);
      return cachedMailboxResourceId;
    }
  } catch (err) {
    console.warn('[Hostinger Mail SDK] Note on mailbox auto-discovery:', err?.response?.data || err?.message);
  }
  // Fallback to known pre-verified ID
  cachedMailboxResourceId = 'ACb97dd14dc371fff2e0ab86bf287e';
  return cachedMailboxResourceId;
}

/**
 * Primary Sender: Dispatch email using official @hostinger/mail-sdk
 */
async function sendViaHostingerSdk(payload) {
  if (!hostingerSdk) {
    throw new Error('@hostinger/mail-sdk package is not installed');
  }

  const token = process.env.HOSTINGER_MAIL_API_TOKEN || '3461c179e1f394a48921e231e18abf8a1c74b8ee7211372b6b590dc382afa798';
  if (!token) {
    throw new Error('HOSTINGER_MAIL_API_TOKEN is missing');
  }

  const apiConfig = new hostingerSdk.Configuration({ accessToken: token });
  const mailboxId = await getHostingerMailboxResourceId(apiConfig);
  if (!mailboxId) {
    throw new Error('Failed to resolve Hostinger mailboxResourceId');
  }

  const recipientList = String(payload.to || '')
    .split(',')
    .map(e => e.trim())
    .filter(Boolean);

  if (recipientList.length === 0) {
    throw new Error('No valid recipient email address');
  }

  // Format attachments for Hostinger API
  const attachments = (payload.attachments || []).map(att => {
    let contentBase64 = '';
    if (Buffer.isBuffer(att.content)) {
      contentBase64 = att.content.toString('base64');
    } else if (typeof att.content === 'string') {
      contentBase64 = att.content.startsWith('data:') ? att.content.split(',')[1] : att.content;
    }
    return {
      filename: att.filename || 'document.pdf',
      content: contentBase64,
      contentType: att.contentType || 'application/pdf',
      cid: att.cid || undefined
    };
  });

  const sendApi = new hostingerSdk.SendApi(apiConfig);
  const displayName = process.env.HOSTINGER_MAIL_DISPLAY_NAME || 'Friendly Salary Sanction Team';

  const sendRequest = {
    to: recipientList,
    displayName: displayName,
    cc: payload.cc || [],
    bcc: payload.bcc || [],
    subject: payload.subject,
    text: payload.text || (payload.html ? payload.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : ''),
    html: payload.html || (payload.text ? `<p style="white-space: pre-wrap;">${payload.text}</p>` : '<p></p>'),
    attachments: attachments
  };

  const response = await sendApi.sendEmail(mailboxId, sendRequest);
  const status = response?.status || 204;
  console.log(`✓ [@hostinger/mail-sdk] Sent email to ${payload.to}. Subject: "${payload.subject}". Status: ${status}`);

  return {
    messageId: `hostinger-sdk-${Date.now()}`,
    status: 'success',
    provider: '@hostinger/mail-sdk',
    data: response?.data || { status }
  };
}

/**
 * Secondary Helper: Build Nodemailer transporter dynamically (Hostinger SMTP)
 */
function getTransporter(overridePort) {
  const user = process.env.EMAIL_USER || process.env.SMTP_USER || 'sanction@friendlysalary.com';
  const pass = process.env.EMAIL_PASS || process.env.SMTP_PASS || 'Support@@12345##';
  let host = process.env.SMTP_HOST || 'smtp.hostinger.com';
  if (host === 'localhost' || host === 'mail.friendlysalary.in') {
    host = 'smtp.hostinger.com';
  }
  const port = overridePort || Number(process.env.SMTP_PORT) || 465;

  if (user && pass && host) {
    return {
      transporter: nodemailer_1.default.createTransport({
        host,
        port,
        secure: port === 465,
        auth: {
          user,
          pass,
        },
        tls: {
          rejectUnauthorized: false
        }
      }),
      fromEmail: user,
      host,
      port
    };
  }
  return null;
}

/**
 * Universal Send Email Dispatcher:
 * 1. Primary: @hostinger/mail-sdk (Official Hostinger REST API)
 * 2. Secondary: Hostinger SMTP (Nodemailer via smtp.hostinger.com)
 * 3. Tertiary: Brevo API if configured
 */
async function sendEmail(payload) {
  const recipient = payload.to;
  if (!recipient) {
    throw new Error('No recipient email address provided in payload.');
  }

  // ── 1. PRIMARY: @hostinger/mail-sdk ────────────────────────────────────────
  const hostingerToken = process.env.HOSTINGER_MAIL_API_TOKEN || '3461c179e1f394a48921e231e18abf8a1c74b8ee7211372b6b590dc382afa798';
  if (hostingerToken && hostingerSdk) {
    try {
      return await sendViaHostingerSdk(payload);
    } catch (hErr) {
      console.error(`⚠️ [@hostinger/mail-sdk] Dispatch failed for ${recipient}: ${hErr?.message}. Falling back to Hostinger SMTP...`);
    }
  }

  // ── 2. SECONDARY: Hostinger SMTP (Nodemailer) ──────────────────────────────
  const transportInfo = getTransporter();
  if (transportInfo?.transporter) {
    try {
      const senderDisplayName = process.env.HOSTINGER_MAIL_DISPLAY_NAME || 'Friendly Salary Sanction Team';
      const smtpFrom = `"${senderDisplayName}" <${transportInfo.fromEmail}>`;
      const mailOptions = {
        from: payload.from || smtpFrom,
        to: recipient,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
        attachments: payload.attachments?.map(att => ({
          filename: att.filename,
          content: att.content,
          contentType: att.contentType || 'application/pdf'
        }))
      };

      const info = await transportInfo.transporter.sendMail(mailOptions);
      console.log(`✓ [Hostinger SMTP Fallback] Email sent successfully to ${recipient}. MessageId: ${info.messageId}`);
      return {
        messageId: info.messageId,
        status: 'success',
        provider: 'hostinger-smtp',
        data: info
      };
    } catch (smtpErr) {
      console.error(`❌ [Hostinger SMTP] Failed sending to ${recipient}: ${smtpErr.message}`);
    }
  }

  // ── 3. TERTIARY: Brevo API fallback if configured ──────────────────────────
  const brevoApiKey = process.env.BREVO_API_KEY;
  if (brevoApiKey) {
    try {
      const brevoSenderName = process.env.BREVO_SENDER_NAME || 'Friendly Salary';
      const brevoSenderEmail = process.env.BREVO_SENDER_EMAIL || 'sanction@friendlysalary.com';
      const recipients = recipient.split(',').map(e => ({ email: e.trim() })).filter(e => e.email);

      const brevoAttachments = payload.attachments?.map(att => {
        let base64Content = '';
        if (Buffer.isBuffer(att.content)) {
          base64Content = att.content.toString('base64');
        } else if (typeof att.content === 'string') {
          base64Content = att.content.startsWith('data:') ? att.content.split(',')[1] : att.content;
        }
        return { name: att.filename, content: base64Content };
      }) || [];

      const brevoPayload = {
        sender: { name: brevoSenderName, email: brevoSenderEmail },
        to: recipients,
        subject: payload.subject,
        htmlContent: payload.html || (payload.text ? `<p style="white-space: pre-wrap;">${payload.text}</p>` : '<p></p>')
      };
      if (payload.text) brevoPayload.textContent = payload.text;
      if (brevoAttachments.length > 0) brevoPayload.attachment = brevoAttachments;

      const response = await axios_1.default.post('https://api.brevo.com/v3/smtp/email', brevoPayload, {
        headers: { 'api-key': brevoApiKey, 'Content-Type': 'application/json', 'Accept': 'application/json' },
        timeout: 30000
      });
      const messageId = response.data?.messageId || response.data?.messageIds?.[0] || 'sent';
      console.log(`✓ [Brevo Email Fallback] Sent email to ${recipient}. MessageId: ${messageId}`);
      return { messageId, status: 'success', provider: 'brevo', data: response.data };
    } catch (brevoErr) {
      console.error(`❌ [Brevo Fallback] Error: ${brevoErr?.message}`);
    }
  }

  throw new Error('No active email service available. Please verify HOSTINGER_MAIL_API_TOKEN or SMTP credentials.');
}
exports.sendEmail = sendEmail;

/**
 * Send email with Buffer attachment
 */
async function sendEmailWithAttachment(to, subject, html, attachmentBuffer, attachmentName, textFallback = '') {
  const mailPayload = {
    to,
    subject,
    html,
    text: textFallback || html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  };
  if (attachmentBuffer && Buffer.isBuffer(attachmentBuffer) && attachmentBuffer.length > 0) {
    mailPayload.attachments = [
      {
        filename: attachmentName || 'document.pdf',
        content: attachmentBuffer,
        contentType: 'application/pdf',
      },
    ];
  }
  return await sendEmail(mailPayload);
}
exports.sendEmailWithAttachment = sendEmailWithAttachment;

/**
 * Send OTP Verification Email
 */
async function sendOtpEmail(to, otp, customerName = 'Customer', purpose = 'Account Verification') {
  const subject = `${otp} is your Friendly Salary verification OTP`;
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
        .container { max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
        .header { background: linear-gradient(135deg, #0f172a 0%, #0d9488 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
        .header h1 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px; }
        .header p { margin: 6px 0 0; font-size: 13px; color: #ccfbf1; }
        .content { padding: 32px 24px; text-align: center; }
        .greeting { font-size: 16px; font-weight: 600; color: #0f172a; margin-bottom: 16px; text-align: left; }
        .desc { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 24px; text-align: left; }
        .otp-box { background: #f0fdf4; border: 2px dashed #22c55e; border-radius: 12px; padding: 20px; margin: 24px 0; display: inline-block; width: 80%; }
        .otp-code { font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #15803d; font-family: monospace; }
        .otp-expiry { font-size: 12px; color: #64748b; margin-top: 8px; }
        .warning { font-size: 12px; color: #94a3b8; text-align: left; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 16px; }
        .footer { background: #f8fafc; padding: 20px 24px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; line-height: 1.6; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Friendly Salary</h1>
          <p>Instant Digital Credit & Sanction Portal</p>
        </div>
        <div class="content">
          <div class="greeting">Dear ${customerName},</div>
          <div class="desc">
            Use the One-Time Password (OTP) below to complete your <strong>${purpose}</strong> on Friendly Salary.
          </div>
          <div class="otp-box">
            <div class="otp-code">${otp}</div>
            <div class="otp-expiry">Valid for 10 minutes</div>
          </div>
          <div class="warning">
            Please do not share this OTP with anyone, including Friendly Salary representatives. If you did not request this OTP, please contact support immediately.
          </div>
        </div>
        <div class="footer">
          <strong>Friendly Salary</strong> | Support: <a href="mailto:support@friendlysalary.com" style="color:#0d9488;text-decoration:none;">support@friendlysalary.com</a> | Helpline: <a href="tel:7669100120" style="color:#0d9488;text-decoration:none;">7669100120</a><br/>
          Corporate Office: Plot no 61-A office no 07 , A Block Noida Sec 63 Uttar Pradesh 201301<br/>
          &copy; ${new Date().getFullYear()} Friendly Salary. All rights reserved. | <a href="https://friendlysalary.com" style="color:#0d9488;text-decoration:none;">www.friendlysalary.com</a>
        </div>
      </div>
    </body>
    </html>
  `;

  return await sendEmail({
    to,
    subject,
    html,
    text: `Dear ${customerName},\n\nYour Friendly Salary OTP for ${purpose} is: ${otp}\n\nThis OTP is valid for 10 minutes. Do not share this code with anyone.\n\nRegards,\nFriendly Salary Team`
  });
}
exports.sendOtpEmail = sendOtpEmail;

/**
 * Send Sanction Letter Approval Email with PDF attachment via @hostinger/mail-sdk
 */
async function sendSanctionLetterEmail(to, customerName, sanctionLink, pdfBuffer, loanDetails = {}) {
  const loanAmount = loanDetails.loanAmount ? `₹${Number(loanDetails.loanAmount).toLocaleString('en-IN')}` : 'Sanctioned Amount';
  const tenure = loanDetails.tenure ? `${loanDetails.tenure} Days` : 'Short Term';
  const subject = `Congratulations! Your Sanction Letter is Ready for Aadhaar eSign - Friendly Salary`;

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
        .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
        .header { background: linear-gradient(135deg, #0f172a 0%, #0d9488 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
        .header h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px; }
        .header p { margin: 6px 0 0; font-size: 13px; color: #ccfbf1; }
        .content { padding: 28px 24px; }
        .greeting { font-size: 16px; font-weight: 700; color: #0f172a; margin-bottom: 12px; }
        .desc { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 24px; }
        .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; margin-bottom: 24px; }
        .card-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px dashed #e2e8f0; font-size: 13px; }
        .card-row:last-child { border-bottom: none; }
        .card-label { color: #64748b; font-weight: 600; }
        .card-value { color: #0f172a; font-weight: 700; }
        .btn-container { text-align: center; margin: 28px 0; }
        .btn { display: inline-block; background: #0d9488; color: #ffffff !important; font-weight: 800; font-size: 15px; text-decoration: none; padding: 15px 36px; border-radius: 10px; box-shadow: 0 4px 14px rgba(13, 148, 136, 0.35); }
        .badge-bar { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 10px 14px; font-size: 12px; color: #166534; font-weight: 600; text-align: center; margin: 16px 0; }
        .footer { background: #f8fafc; padding: 20px 24px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; line-height: 1.6; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Sanction Letter & Key Fact Statement (KFS)</h1>
          <p>WAQT FINANCE PVT LTD &bull; Powered by Digio Aadhaar eSign</p>
        </div>
        <div class="content">
          <div class="greeting">Dear ${customerName || 'Customer'},</div>
          <div class="desc">
            We are pleased to inform you that your loan application has been approved by <strong>WAQT FINANCE PVT LTD</strong> through the <strong>Friendly Salary</strong> platform. Your official Sanction Letter & Key Fact Statement (KFS) is attached to this email.
          </div>
          <div class="card">
            <div class="card-row">
              <span class="card-label">Sanctioned Amount:</span>
              <span class="card-value" style="color: #0d9488; font-size: 15px;">${loanAmount}</span>
            </div>
            <div class="card-row">
              <span class="card-label">Tenure:</span>
              <span class="card-value">${tenure}</span>
            </div>
            <div class="card-row">
              <span class="card-label">Daily ROI:</span>
              <span class="card-value">1.0% / day</span>
            </div>
            <div class="card-row">
              <span class="card-label">Regulated Entity (Lender):</span>
              <span class="card-value">WAQT FINANCE PVT LTD</span>
            </div>
          </div>

          <div class="badge-bar">
            🔒 Fast &amp; Secure Digio Aadhaar eSign &bull; Legally Binding under IT Act 2000
          </div>

          <div class="btn-container">
            <a href="${sanctionLink}" class="btn" target="_blank">🔒 Review &amp; eSign via Digio Aadhaar</a>
          </div>
          <p style="font-size: 12px; color: #94a3b8; text-align: center;">
            Or copy and paste this link in your browser:<br/>
            <a href="${sanctionLink}" style="color: #0d9488; word-break: break-all;">${sanctionLink}</a>
          </p>
        </div>
        <div class="footer">
          <strong>Friendly Salary (Lending Service Provider)</strong> | Sanction Team: <a href="mailto:sanction@friendlysalary.com" style="color:#0d9488;text-decoration:none;">sanction@friendlysalary.com</a> | Helpline: <a href="tel:7669100120" style="color:#0d9488;text-decoration:none;">7669100120</a><br/>
          Corporate Office: Plot no 61-A office no 07 , A Block Noida Sec 63 Uttar Pradesh 201301<br/>
          Grievance Officer: HIMANSHU NEGI (<a href="mailto:himanshu.negi@friendlysalary.com" style="color:#0d9488;text-decoration:none;">himanshu.negi@friendlysalary.com</a> | 93104 70684)<br/>
          Regulated Entity: WAQT FINANCE PVT LTD (BSI Business Park, Sector 63, Noida, UP - 201301 | customercare@waqtfinance.com | +91 92170 86610)<br/>
          &copy; ${new Date().getFullYear()} Friendly Salary. All rights reserved. | <a href="https://friendlysalary.com" style="color:#0d9488;text-decoration:none;">www.friendlysalary.com</a>
        </div>
      </div>
    </body>
    </html>
  `;

  return await sendEmailWithAttachment(to, subject, html, pdfBuffer, 'Friendly_Salary_Sanction_Letter.pdf');
}
exports.sendSanctionLetterEmail = sendSanctionLetterEmail;

/**
 * Send Loan Agreement Ready for Signing Email via @hostinger/mail-sdk
 */
async function sendLoanAgreementEmail(to, customerName, signingLink, pdfBuffer, loanDetails = {}) {
  const subject = `Your Loan Agreement is Ready for Digital Signature - Friendly Salary`;
  const loanAmount = loanDetails.loanAmount ? `₹${Number(loanDetails.loanAmount).toLocaleString('en-IN')}` : 'Sanctioned Amount';
  const tenure = loanDetails.tenure ? `${loanDetails.tenure} Days` : 'Short Term';

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
        .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
        .header { background: linear-gradient(135deg, #0f172a 0%, #047857 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
        .header h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px; }
        .header p { margin: 6px 0 0; font-size: 13px; color: #a7f3d0; }
        .content { padding: 28px 24px; }
        .greeting { font-size: 16px; font-weight: 700; color: #0f172a; margin-bottom: 12px; }
        .desc { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 24px; }
        .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; margin-bottom: 24px; }
        .card-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px dashed #e2e8f0; font-size: 13px; }
        .card-row:last-child { border-bottom: none; }
        .card-label { color: #64748b; font-weight: 600; }
        .card-value { color: #0f172a; font-weight: 700; }
        .btn-container { text-align: center; margin: 28px 0; }
        .btn { display: inline-block; background: #047857; color: #ffffff !important; font-weight: 700; font-size: 14px; text-decoration: none; padding: 14px 32px; border-radius: 10px; box-shadow: 0 4px 12px rgba(4, 120, 87, 0.3); }
        .footer { background: #f8fafc; padding: 20px 24px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; line-height: 1.6; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Digital Loan Agreement</h1>
          <p>WAQT FINANCE PVT LTD & Friendly Salary</p>
        </div>
        <div class="content">
          <div class="greeting">Dear ${customerName || 'Customer'},</div>
          <div class="desc">
            Your official Loan Agreement with <strong>WAQT FINANCE PVT LTD</strong> via <strong>Friendly Salary</strong> is ready for digital signature and verification via OTP. Please review the attached agreement PDF and click below to sign for instant disbursal.
          </div>
          <div class="card">
            <div class="card-row">
              <span class="card-label">Loan Amount:</span>
              <span class="card-value" style="color: #047857; font-size: 15px;">${loanAmount}</span>
            </div>
            <div class="card-row">
              <span class="card-label">Tenure:</span>
              <span class="card-value">${tenure}</span>
            </div>
            <div class="card-row">
              <span class="card-label">Lender NBFC:</span>
              <span class="card-value">WAQT FINANCE PVT LTD</span>
            </div>
          </div>
          <div class="btn-container">
            <a href="${signingLink}" class="btn" target="_blank">Review & Sign Loan Agreement</a>
          </div>
          <p style="font-size: 12px; color: #94a3b8; text-align: center;">
            Or copy and paste this link in your browser:<br/>
            <a href="${signingLink}" style="color: #047857; word-break: break-all;">${signingLink}</a>
          </p>
        </div>
        <div class="footer">
          <strong>Friendly Salary (Lending Service Provider)</strong> | Sanction Team: <a href="mailto:sanction@friendlysalary.com" style="color:#047857;text-decoration:none;">sanction@friendlysalary.com</a> | Helpline: <a href="tel:7669100120" style="color:#047857;text-decoration:none;">7669100120</a><br/>
          Corporate Office: Plot no 61-A office no 07 , A Block Noida Sec 63 Uttar Pradesh 201301<br/>
          Grievance Officer: HIMANSHU NEGI (<a href="mailto:himanshu.negi@friendlysalary.com" style="color:#047857;text-decoration:none;">himanshu.negi@friendlysalary.com</a> | 93104 70684)<br/>
          Regulated Entity: WAQT FINANCE PVT LTD (BSI Business Park, Sector 63, Noida, UP - 201301 | customercare@waqtfinance.com | +91 92170 86610)<br/>
          &copy; ${new Date().getFullYear()} Friendly Salary. All rights reserved. | <a href="https://friendlysalary.com" style="color:#047857;text-decoration:none;">www.friendlysalary.com</a>
        </div>
      </div>
    </body>
    </html>
  `;

  const plainText = `Dear ${customerName || 'Customer'},\n\nYour Loan Agreement with WAQT FINANCE PVT LTD via Friendly Salary is ready for digital signature and OTP verification.\nLoan Amount: ${loanAmount}\nTenure: ${tenure}\n\nPlease click the link below to review and sign:\n${signingLink}\n\nRegards,\nFriendly Salary Sanction Team`;
  return await sendEmailWithAttachment(to, subject, html, pdfBuffer, 'Friendly_Salary_Loan_Agreement.pdf', plainText);
}
exports.sendLoanAgreementEmail = sendLoanAgreementEmail;

/**
 * Send Video KYC Invitation Email via @hostinger/mail-sdk
 */
async function sendVideoKycLinkEmail(to, customerName, vkycLink) {
  const subject = `Pending Video KYC Verification - Friendly Salary`;
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
        .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
        .header { background: linear-gradient(135deg, #0f172a 0%, #4338ca 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
        .header h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px; }
        .header p { margin: 6px 0 0; font-size: 13px; color: #c7d2fe; }
        .content { padding: 28px 24px; }
        .greeting { font-size: 16px; font-weight: 700; color: #0f172a; margin-bottom: 12px; }
        .desc { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 24px; }
        .btn-container { text-align: center; margin: 28px 0; }
        .btn { display: inline-block; background: #4338ca; color: #ffffff !important; font-weight: 700; font-size: 14px; text-decoration: none; padding: 14px 32px; border-radius: 10px; box-shadow: 0 4px 12px rgba(67, 56, 202, 0.3); }
        .footer { background: #f8fafc; padding: 20px 24px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; line-height: 1.6; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Video KYC Verification</h1>
          <p>Friendly Salary Secure Digital Underwriting</p>
        </div>
        <div class="content">
          <div class="greeting">Dear ${customerName || 'Customer'},</div>
          <div class="desc">
            To finalize your personal loan application with <strong>Friendly Salary</strong> and <strong>WAQT FINANCE PVT LTD</strong>, please complete a quick 10-second Video KYC recording using your smartphone or webcam.
          </div>
          <div class="btn-container">
            <a href="${vkycLink}" class="btn" target="_blank">Start Video KYC Recording</a>
          </div>
          <p style="font-size: 12px; color: #94a3b8; text-align: center;">
            Or copy and paste this link in your browser:<br/>
            <a href="${vkycLink}" style="color: #4338ca; word-break: break-all;">${vkycLink}</a>
          </p>
        </div>
        <div class="footer">
          <strong>Friendly Salary (Lending Service Provider)</strong> | Sanction Team: <a href="mailto:sanction@friendlysalary.com" style="color:#4338ca;text-decoration:none;">sanction@friendlysalary.com</a> | Helpline: <a href="tel:7669100120" style="color:#4338ca;text-decoration:none;">7669100120</a><br/>
          Corporate Office: Plot no 61-A office no 07 , A Block Noida Sec 63 Uttar Pradesh 201301<br/>
          Grievance Officer: HIMANSHU NEGI (<a href="mailto:himanshu.negi@friendlysalary.com" style="color:#4338ca;text-decoration:none;">himanshu.negi@friendlysalary.com</a> | 93104 70684)<br/>
          &copy; ${new Date().getFullYear()} Friendly Salary. All rights reserved. | <a href="https://friendlysalary.com" style="color:#4338ca;text-decoration:none;">www.friendlysalary.com</a>
        </div>
      </div>
    </body>
    </html>
  `;

  return await sendEmail({
    to,
    subject,
    html,
    text: `Dear ${customerName},\n\nPlease complete your Video KYC verification for Friendly Salary personal loan by opening this link: ${vkycLink}\n\nRegards,\nFriendly Salary Sanction Team`
  });
}
exports.sendVideoKycLinkEmail = sendVideoKycLinkEmail;

/**
 * Send eNACH Mandate Authorization Email
 */
async function sendEnachMandateEmail(to, customerName, authLink, sanctionAmount = 0, maxAmount = 0, bankName = '', accountNumber = '') {
  const maskedAcc = accountNumber ? accountNumber.replace(/\d(?=\d{4})/g, 'X') : 'XXXX';
  const subject = `Authorize your eNACH Auto-Debit Mandate - Friendly Salary`;
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
        .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
        .header { background: linear-gradient(135deg, #0f172a 0%, #4f46e5 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
        .header h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px; }
        .header p { margin: 6px 0 0; font-size: 13px; color: #94a3b8; }
        .content { padding: 28px 24px; }
        .greeting { font-size: 16px; font-weight: 700; color: #0f172a; margin-bottom: 12px; }
        .desc { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 24px; }
        .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 18px; margin-bottom: 24px; }
        .card-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px dashed #e2e8f0; font-size: 13px; }
        .card-row:last-child { border-bottom: none; }
        .card-label { color: #64748b; font-weight: 600; }
        .card-value { color: #0f172a; font-weight: 700; }
        .btn-container { text-align: center; margin: 28px 0; }
        .btn { display: inline-block; background: #4f46e5; color: #ffffff !important; font-weight: 700; font-size: 14px; text-decoration: none; padding: 14px 32px; border-radius: 10px; box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3); }
        .footer { background: #f8fafc; padding: 20px 24px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; line-height: 1.6; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>eNACH Mandate Authorization</h1>
          <p>NPCI National Automated Clearing House</p>
        </div>
        <div class="content">
          <div class="greeting">Dear ${customerName || 'Customer'},</div>
          <div class="desc">
            Your loan application with <strong>Friendly Salary</strong> is ready for repayment mandate setup. Please authorize your eNACH auto-debit mandate online via NetBanking or Debit Card to enable seamless loan processing and disbursement.
          </div>
          <div class="card">
            <div class="card-row">
              <span class="card-label">Applicant Name:</span>
              <span class="card-value">${customerName}</span>
            </div>
            <div class="card-row">
              <span class="card-label">Bank Name:</span>
              <span class="card-value">${bankName || '-'}</span>
            </div>
            <div class="card-row">
              <span class="card-label">Bank Account:</span>
              <span class="card-value">${maskedAcc}</span>
            </div>
            <div class="card-row">
              <span class="card-label">Loan Sanction Amount:</span>
              <span class="card-value">₹${Number(sanctionAmount).toLocaleString('en-IN')}</span>
            </div>
            <div class="card-row">
              <span class="card-label">Maximum Auto-Debit Limit:</span>
              <span class="card-value" style="color: #059669;">₹${Number(maxAmount).toLocaleString('en-IN')}</span>
            </div>
          </div>
          <div class="btn-container">
            <a href="${authLink}" class="btn" target="_blank">Authorize eNACH Mandate Now</a>
          </div>
          <p style="font-size: 12px; color: #94a3b8; text-align: center;">
            Or copy and paste this link in your browser:<br/>
            <a href="${authLink}" style="color: #4f46e5; word-break: break-all;">${authLink}</a>
          </p>
        </div>
        <div class="footer">
          <strong>Friendly Salary (Lending Service Provider)</strong> | Support: <a href="mailto:support@friendlysalary.com" style="color:#4f46e5;text-decoration:none;">support@friendlysalary.com</a> | Helpline: <a href="tel:7669100120" style="color:#4f46e5;text-decoration:none;">7669100120</a><br/>
          Corporate Office: Plot no 61-A office no 07 , A Block Noida Sec 63 Uttar Pradesh 201301<br/>
          &copy; ${new Date().getFullYear()} Friendly Salary. All rights reserved. | <a href="https://friendlysalary.com" style="color:#4f46e5;text-decoration:none;">www.friendlysalary.com</a>
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    return await sendEmail({
      to,
      subject,
      html,
      text: `Dear ${customerName},\n\nPlease authorize your eNACH mandate for Friendly Salary: ${authLink}\n\nRegards,\nFriendly Salary Team`
    });
  } catch (err) {
    console.error(`[Email Service] Failed to send eNACH authorization email to ${to}:`, err?.message || err);
    return null;
  }
}
exports.sendEnachMandateEmail = sendEnachMandateEmail;

/**
 * Send Rejection Notification Email
 */
async function sendRejectionEmail(to, customerName = 'Customer', reason = '') {
  const subject = `Update Regarding Your Loan Application - Friendly Salary`;
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
        .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
        .header { background: linear-gradient(135deg, #0f172a 0%, #dc2626 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
        .header h1 { margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px; }
        .header p { margin: 6px 0 0; font-size: 13px; color: #fecaca; }
        .content { padding: 28px 24px; }
        .greeting { font-size: 16px; font-weight: 700; color: #0f172a; margin-bottom: 12px; }
        .desc { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 24px; }
        .footer { background: #f8fafc; padding: 20px 24px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; line-height: 1.6; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Application Status Update</h1>
          <p>Friendly Salary Underwriting Team</p>
        </div>
        <div class="content">
          <div class="greeting">Dear ${customerName},</div>
          <div class="desc">
            We regret to inform you that after careful review of your application against our current lending criteria, we are unable to approve your loan request at this time${reason ? ` (${reason})` : ''}.
          </div>
          <div class="desc">
            You may re-apply after 90 days or contact our support team at <a href="mailto:support@friendlysalary.com" style="color: #0d9488;">support@friendlysalary.com</a> for further guidance.
          </div>
        </div>
        <div class="footer">
          <strong>Friendly Salary</strong> | Support: <a href="mailto:support@friendlysalary.com" style="color:#0d9488;text-decoration:none;">support@friendlysalary.com</a> | Helpline: <a href="tel:7669100120" style="color:#0d9488;text-decoration:none;">7669100120</a><br/>
          Corporate Office: Plot no 61-A office no 07 , A Block Noida Sec 63 Uttar Pradesh 201301<br/>
          &copy; ${new Date().getFullYear()} Friendly Salary. All rights reserved. | <a href="https://friendlysalary.com" style="color:#0d9488;text-decoration:none;">www.friendlysalary.com</a>
        </div>
      </div>
    </body>
    </html>
  `;

  return await sendEmail({
    to,
    subject,
    html,
    text: `Dear ${customerName},\n\nWe regret to inform you that your loan application could not be approved at this time${reason ? ` (${reason})` : ''}.\n\nRegards,\nFriendly Salary Team`
  });
}
exports.sendRejectionEmail = sendRejectionEmail;
