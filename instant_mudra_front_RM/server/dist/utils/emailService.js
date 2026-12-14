"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendMailWithFailover = exports.sendGenericEmail = exports.sendLoanRepaymentConfirmationEmail = exports.sendDocumentRequestEmail = exports.sendApplicationRejectionEmail = exports.sendApplicationCompletionEmail = exports.sendOtpEmail = void 0;
const nodemailer_1 = __importDefault(require("nodemailer"));
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
// Email Sender Configuration (Hostinger Official Mail API SDK & SMTP SSL Direct)
const HOSTINGER_API_KEY = (process.env.HOSTINGER_MAIL_API_KEY || process.env.EMAIL_API_KEY || 'c909105e2089435327d03606ad6afeea48f07237c5864044104247794a92e8ef').trim();
let cachedMailboxId = (process.env.HOSTINGER_MAILBOX_ID || 'AC41c3760c874f5ef9ac1bc9e5c6b2').trim();
const SMTP_USER = (process.env.SMTP_USER || process.env.EMAIL_USER || 'noreply@friendlysalary.com').trim();
const SMTP_PASS = (process.env.SMTP_PASS || process.env.EMAIL_PASS || 'Support@@12345##').trim();
const SMTP_HOST = process.env.SMTP_HOST || 'smtp.hostinger.com';
const SMTP_PORT = parseInt(process.env.SMTP_PORT || '465', 10);
const SENDER_NAME = process.env.EMAIL_SENDER_NAME || 'Friendly Salary';
const SENDER_EMAIL = SMTP_USER;
const SENDER_ADDRESS = `"${SENDER_NAME}" <${SENDER_EMAIL}>`;
// Hostinger Mail API SDK Client
let hostingerClients = null;
function getHostingerClients() {
    if (hostingerClients)
        return hostingerClients;
    if (!HOSTINGER_API_KEY)
        return null;
    try {
        const { Configuration, SendApi, AccountApi } = require('hostinger-mail-api-sdk');
        const config = new Configuration({ accessToken: HOSTINGER_API_KEY });
        const sendApi = new SendApi(config);
        const accountApi = new AccountApi(config);
        hostingerClients = { sendApi, accountApi };
        return hostingerClients;
    }
    catch (err) {
        console.warn('[EmailService] hostinger-mail-api-sdk load warning:', err.message);
        return null;
    }
}
async function resolveMailboxResourceId(clients) {
    if (cachedMailboxId)
        return cachedMailboxId;
    try {
        const resp = await clients.accountApi.getCurrentAccount();
        const mailboxes = resp?.data?.data?.mailboxes || [];
        const match = mailboxes.find(m => m.address?.toLowerCase() === SENDER_EMAIL.toLowerCase()) || mailboxes[0];
        if (match?.resourceId) {
            cachedMailboxId = match.resourceId;
            return cachedMailboxId;
        }
    }
    catch (err) {
        console.warn('[EmailService] Mailbox ID lookup fallback:', err?.message);
    }
    return 'AC41c3760c874f5ef9ac1bc9e5c6b2';
}
// Pooled SMTP Transporter (Hostinger SSL - Port 465)
let cachedTransporter = null;
function getSmtpTransporter() {
    if (cachedTransporter)
        return cachedTransporter;
    if (!SMTP_PASS)
        return null;
    cachedTransporter = nodemailer_1.default.createTransport({
        pool: true,
        maxConnections: 5,
        maxMessages: 100,
        host: SMTP_HOST,
        port: SMTP_PORT,
        secure: SMTP_PORT === 465,
        auth: { user: SMTP_USER, pass: SMTP_PASS },
        tls: { rejectUnauthorized: false }
    });
    return cachedTransporter;
}
/**
 * High-Speed Transactional Email Sender:
 * Primary Channel: Hostinger Mail API SDK (Cloud REST API - Guaranteed SPF & DKIM)
 * Failover Channel: Hostinger SMTP SSL (Port 465)
 */
async function sendMailWithFailover(mailOptions) {
    const startTime = Date.now();
    const cleanTo = Array.isArray(mailOptions.to) ? mailOptions.to[0] : mailOptions.to;
    if (!cleanTo) {
        return { success: false, error: 'Recipient email address is required' };
    }
    const recipient = cleanTo.trim().toLowerCase();
    // 1. Primary: Hostinger Official Mail API SDK (REST API)
    const hostinger = getHostingerClients();
    if (hostinger) {
        try {
            const mailboxId = await resolveMailboxResourceId(hostinger);
            const sendPayload = {
                to: [recipient],
                displayName: SENDER_NAME,
                subject: mailOptions.subject,
                text: mailOptions.text || '',
                html: mailOptions.html || ''
            };
            if (mailOptions.cc)
                sendPayload.cc = Array.isArray(mailOptions.cc) ? mailOptions.cc : [mailOptions.cc];
            if (mailOptions.bcc)
                sendPayload.bcc = Array.isArray(mailOptions.bcc) ? mailOptions.bcc : [mailOptions.bcc];
            const response = await hostinger.sendApi.sendEmail(mailboxId, sendPayload);
            const elapsed = Date.now() - startTime;
            if (response.status === 204 || response.status === 200 || response.status === 201) {
                console.log(`[EmailService] ⚡ Email delivered to <${recipient}> in ${elapsed}ms via [Hostinger Mail API SDK] (Status: ${response.status})`);
                return {
                    success: true,
                    provider: 'Hostinger Mail API SDK',
                    status: response.status,
                    elapsed
                };
            }
        }
        catch (apiErr) {
            const errDetails = apiErr?.response?.data || apiErr?.message || apiErr;
            console.warn(`[EmailService] Hostinger Mail API SDK warning after ${Date.now() - startTime}ms:`, JSON.stringify(errDetails));
            console.log('[EmailService] Attempting Hostinger SMTP SSL fallback...');
        }
    }
    // 2. Secondary Failover: Hostinger SMTP SSL (Port 465)
    try {
        const smtpTransporter = getSmtpTransporter();
        if (!smtpTransporter) {
            throw new Error('SMTP credentials not configured in environment.');
        }
        const fromAddress = mailOptions.from || process.env.SMTP_FROM || SENDER_ADDRESS;
        const info = await smtpTransporter.sendMail({
            from: fromAddress,
            to: recipient,
            subject: mailOptions.subject,
            text: mailOptions.text,
            html: mailOptions.html,
            headers: {
                'X-Priority': '1',
                'X-MSMail-Priority': 'High',
                'Importance': 'High',
                'X-Mailer': 'Friendly Salary-Engine/3.0'
            }
        });
        const elapsed = Date.now() - startTime;
        console.log(`[EmailService] ⚡ Email delivered to <${recipient}> in ${elapsed}ms via [Hostinger SMTP SSL] (ID: ${info.messageId})`);
        return {
            success: true,
            messageId: info.messageId,
            provider: 'Hostinger SMTP (SSL)',
            elapsed
        };
    }
    catch (smtpErr) {
        const elapsed = Date.now() - startTime;
        console.error(`[EmailService] ❌ All email dispatch channels failed after ${elapsed}ms:`, smtpErr.message);
        return {
            success: false,
            error: `Email dispatch failed: ${smtpErr.message}`,
            elapsed
        };
    }
}
function getBaseEmailTemplate({ title, subtitle, contentHtml, footerNote }) {
    return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${title || 'Friendly Salary Notification'}</title>
      <style>
        body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 0; color: #1e293b; }
        .container { max-width: 540px; margin: 30px auto; background-color: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.03); border: 1px solid #e2e8f0; }
        .header { background: linear-gradient(135deg, #0d4a3f 0%, #10b981 100%); padding: 30px 25px; text-align: center; color: #ffffff; }
        .header h1 { margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px; }
        .header p { margin: 6px 0 0 0; font-size: 13px; opacity: 0.92; font-weight: 500; }
        .content { padding: 35px 30px; text-align: left; }
        .greeting { font-size: 17px; font-weight: 700; color: #0f172a; margin-bottom: 12px; }
        .subtext { font-size: 14px; color: #475569; line-height: 1.6; margin-bottom: 20px; }
        .info-card { background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 18px 20px; margin: 20px 0; }
        .info-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px dashed #e2e8f0; font-size: 13px; }
        .info-row:last-child { border-bottom: none; }
        .info-label { color: #64748b; font-weight: 500; }
        .info-value { color: #0f172a; font-weight: 700; text-align: right; }
        .btn-container { text-align: center; margin: 30px 0 20px 0; }
        .action-btn { display: inline-block; background-color: #0d4a3f; color: #ffffff !important; padding: 14px 32px; border-radius: 50px; font-weight: 700; text-decoration: none; font-size: 14px; box-shadow: 0 4px 12px rgba(13, 74, 63, 0.25); }
        .alert-box { background-color: #f0fdf4; border-left: 4px solid #10b981; border-radius: 8px; padding: 14px; margin-top: 25px; font-size: 12px; color: #166534; line-height: 1.5; }
        .warning-box { background-color: #fef2f2; border-left: 4px solid #ef4444; border-radius: 8px; padding: 14px; margin-top: 25px; font-size: 12px; color: #991b1b; line-height: 1.5; }
        .footer { background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 22px; text-align: center; font-size: 12px; color: #94a3b8; line-height: 1.6; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Friendly Salary</h1>
          <p>${subtitle || 'Fast, Secure & Simple Digital Loans'}</p>
        </div>
        <div class="content">
          ${contentHtml}
        </div>
        <div class="footer">
          &copy; ${new Date().getFullYear()} Friendly Salary. All rights reserved.<br/>
          ${footerNote || 'This is an automated communication from Friendly Salary. Please do not reply directly to this email.'}
        </div>
      </div>
    </body>
    </html>
    `;
}
/**
 * 1. Send OTP Verification Email
 */
async function sendOtpEmail(toEmail, otp, fullName = '') {
    if (!toEmail)
        return false;
    const cleanEmail = toEmail.trim().toLowerCase();
    const displayName = fullName ? fullName.trim() : 'Valued Applicant';
    const contentHtml = `
      <div class="greeting">Hello ${displayName},</div>
      <div class="subtext">Use the one-time verification code below to proceed with your Friendly Salary loan application.</div>
      
      <div style="text-align: center; margin: 25px 0;">
        <div style="background-color: #f1f5f9; border: 2px dashed #0d4a3f; border-radius: 14px; padding: 18px 25px; display: inline-block;">
          <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #0d4a3f; font-family: monospace;">${otp}</span>
        </div>
      </div>
      
      <div style="text-align: center; font-size: 12px; color: #64748b;">⏱ This OTP is valid for <strong>10 minutes</strong>.</div>
      
      <div class="warning-box">
        🔒 <strong>Security Warning:</strong> Friendly Salary representatives will never ask you to share your OTP or password. Never share this code with anyone.
      </div>
    `;
    const html = getBaseEmailTemplate({
        title: `[Friendly Salary] Verification Code: ${otp}`,
        subtitle: 'Digital Verification Service',
        contentHtml
    });
    const plainText = `Hello ${displayName},\n\nYour Friendly Salary verification code is: ${otp}\n\nThis OTP is valid for 10 minutes. Never share this code with anyone.\n\nBest regards,\nFriendly Salary Customer Care Team\nhttps://friendlysalary.com`;
    try {
        const result = await sendMailWithFailover({
            to: cleanEmail,
            subject: `[Friendly Salary] Your Verification Code is ${otp}`,
            text: plainText,
            html
        });
        if (result.success) {
            console.log(`[EmailService] OTP email sent successfully to ${cleanEmail} (ID: ${result.messageId})`);
            return true;
        }
        else {
            console.error('[EmailService] Error sending OTP email:', result.error);
            return false;
        }
    }
    catch (error) {
        console.error('[EmailService] Error sending OTP email:', error.message);
        return false;
    }
}
exports.sendOtpEmail = sendOtpEmail;
/**
 * 2. Send Application Completion / Submission Confirmation Email
 */
async function sendApplicationCompletionEmail(toEmail, applicationId, customerName, loanAmount, applicationDate) {
    if (!toEmail)
        return false;
    const cleanEmail = toEmail.trim().toLowerCase();
    const displayName = customerName || 'Applicant';
    const formattedAmount = loanAmount ? `₹${Number(loanAmount).toLocaleString('en-IN')}` : 'Requested Amount';
    const formattedDate = applicationDate || new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const contentHtml = `
      <div class="greeting">Dear ${displayName},</div>
      <div class="subtext">Your personal loan application has been successfully submitted and is currently being processed by our credit underwriting team.</div>
      
      <div class="info-card">
        <div class="info-row">
          <span class="info-label">Application ID</span>
          <span class="info-value">${applicationId || 'FL-APP'}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Applicant Name</span>
          <span class="info-value">${displayName}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Loan Amount</span>
          <span class="info-value">${formattedAmount}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Submission Date</span>
          <span class="info-value">${formattedDate}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Application Status</span>
          <span class="info-value" style="color: #0d4a3f;">Under Review</span>
        </div>
      </div>
      
      <div class="alert-box">
        ✅ <strong>What happens next?</strong> Our loan manager is reviewing your documents. You will receive updates directly via email regarding the approval and disbursal of your loan.
      </div>
    `;
    const html = getBaseEmailTemplate({
        title: `Loan Application #${applicationId} Submitted - Friendly Salary`,
        subtitle: 'Application Status Update',
        contentHtml
    });
    try {
        const result = await sendMailWithFailover({
            from: SENDER_ADDRESS,
            to: cleanEmail,
            subject: `Loan Application #${applicationId} Received Successfully - Friendly Salary`,
            text: `Dear ${displayName}, your loan application #${applicationId} for ${formattedAmount} has been received and is under review.`,
            html
        });
        return result.success;
    }
    catch (error) {
        console.error('[EmailService] Error sending completion email:', error.message);
        return false;
    }
}
exports.sendApplicationCompletionEmail = sendApplicationCompletionEmail;
/**
 * 3. Send Application Rejection / Status Email
 */
async function sendApplicationRejectionEmail(toEmail, applicationId, customerName, loanAmount, applicationDate, rejectionReason) {
    if (!toEmail)
        return false;
    const cleanEmail = toEmail.trim().toLowerCase();
    const displayName = customerName || 'Applicant';
    const contentHtml = `
      <div class="greeting">Dear ${displayName},</div>
      <div class="subtext">Thank you for your interest in Friendly Salary. We have carefully evaluated your loan application (<strong>#${applicationId}</strong>).</div>
      
      <p style="font-size: 14px; color: #475569; line-height: 1.6;">
        After reviewing the details provided against our current credit policy criteria, we regret to inform you that we are unable to approve your loan application at this time.
      </p>
      
      <div class="info-card">
        <p style="margin: 0; font-size: 13px; color: #64748b; line-height: 1.5;">
          You are eligible to re-apply after <strong>30 to 90 days</strong> once your credit profile and financial parameters align with our partner lending guidelines.
        </p>
      </div>
    `;
    const html = getBaseEmailTemplate({
        title: `Update on Loan Application #${applicationId} - Friendly Salary`,
        subtitle: 'Application Status Update',
        contentHtml
    });
    try {
        const result = await sendMailWithFailover({
            from: SENDER_ADDRESS,
            to: cleanEmail,
            subject: `Update regarding your Loan Application #${applicationId} - Friendly Salary`,
            text: `Dear ${displayName}, we are unable to approve your loan application #${applicationId} at this time. You may re-apply after 30-90 days.`,
            html
        });
        return result.success;
    }
    catch (error) {
        console.error('[EmailService] Error sending rejection email:', error.message);
        return false;
    }
}
exports.sendApplicationRejectionEmail = sendApplicationRejectionEmail;
/**
 * 4. Send Document Upload Request Link Email
 */
async function sendDocumentRequestEmail(toEmail, applicationId, customerName, link, docTypes = []) {
    if (!toEmail)
        return false;
    const cleanEmail = toEmail.trim().toLowerCase();
    const displayName = customerName || 'Valued Customer';
    const { normalizeCustomerUploadLink } = require('./shareLinkUrl');
    const cleanLink = normalizeCustomerUploadLink(link);
    const rawDocs = Array.isArray(docTypes) ? docTypes : (typeof docTypes === 'string' ? [docTypes] : []);
    const docsArray = rawDocs.map(d => {
        if (!d)
            return '';
        if (typeof d === 'object') {
            const name = d.name || d.type || 'Document';
            const fmts = Array.isArray(d.formats) && d.formats.length > 0 ? ` (${d.formats.join(', ')})` : '';
            return `${name}${fmts}`;
        }
        const s = String(d).replace(/_/g, ' ').trim();
        return s.replace(/\b\w/g, l => l.toUpperCase());
    }).filter(Boolean);
    const docsListHtml = docsArray.length > 0
        ? `<ul style="margin: 10px 0; padding-left: 20px; font-size: 13px; color: #334155;">` +
            docsArray.map(d => `<li style="margin-bottom: 6px;">📄 <strong>${d}</strong></li>`).join('') +
            `</ul>`
        : '';
    const contentHtml = `
      <div class="greeting">Dear ${displayName},</div>
      <div class="subtext">To expedite the approval and disbursal of your Friendly Salary loan application (<strong>#${applicationId}</strong>), our verification team requires you to upload the following pending documents:</div>
      
      ${docsListHtml ? `
      <div class="info-card">
        <span style="font-size: 12px; font-weight: 700; color: #64748b; text-transform: uppercase;">Requested Documents:</span>
        ${docsListHtml}
      </div>
      ` : ''}
      
      <div class="btn-container">
        <a href="${cleanLink}" class="action-btn" target="_blank">Upload Documents Now &rarr;</a>
      </div>

      <div style="font-size: 12px; color: #64748b; text-align: center; word-break: break-all; margin-top: 15px;">
        If the button above does not work, copy and paste this link in your browser:<br/>
        <a href="${cleanLink}" style="color: #0d4a3f; font-weight: 600;">${cleanLink}</a>
      </div>

      <div class="alert-box">
        ⏱ Please upload these documents at your earliest convenience to avoid any delay in loan processing.
      </div>
    `;
    const html = getBaseEmailTemplate({
        title: `Documents Required for Loan Application #${applicationId} - Friendly Salary`,
        subtitle: 'Document Verification Request',
        contentHtml
    });
    try {
        const result = await sendMailWithFailover({
            from: SENDER_ADDRESS,
            to: cleanEmail,
            subject: `Action Required: Upload Documents for Application #${applicationId} - Friendly Salary`,
            text: `Dear ${displayName}, please upload the requested documents for your loan application #${applicationId} using this link: ${cleanLink}`,
            html
        });
        return result.success;
    }
    catch (error) {
        console.error('[EmailService] Error sending document request email:', error.message);
        return false;
    }
}
exports.sendDocumentRequestEmail = sendDocumentRequestEmail;
/**
 * 5. Send Loan Repayment Confirmation Email
 */
async function sendLoanRepaymentConfirmationEmail(toEmail, applicationId, customerName, amount, repaymentDate, receiptNumber) {
    if (!toEmail)
        return false;
    const cleanEmail = toEmail.trim().toLowerCase();
    const displayName = customerName || 'Valued Customer';
    const formattedAmount = amount ? `₹${Number(amount).toLocaleString('en-IN')}` : 'Payment';
    const formattedDate = repaymentDate || new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const contentHtml = `
      <div class="greeting">Dear ${displayName},</div>
      <div class="subtext">We have successfully received your loan repayment for application <strong>#${applicationId}</strong>. Thank you for your payment!</div>
      
      <div class="info-card">
        <div class="info-row">
          <span class="info-label">Application / Lead ID</span>
          <span class="info-value">${applicationId}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Amount Paid</span>
          <span class="info-value" style="color: #0d4a3f; font-size: 16px;">${formattedAmount}</span>
        </div>
        <div class="info-row">
          <span class="info-label">Payment Date</span>
          <span class="info-value">${formattedDate}</span>
        </div>
        ${receiptNumber ? `
        <div class="info-row">
          <span class="info-label">Receipt / Reference No.</span>
          <span class="info-value">${receiptNumber}</span>
        </div>
        ` : ''}
        <div class="info-row">
          <span class="info-label">Payment Status</span>
          <span class="info-value" style="color: #10b981;">SUCCESSFUL</span>
        </div>
      </div>
      
      <div class="alert-box">
        🌟 Timely repayments maintain your excellent credit score and make you eligible for higher loan limits and instant re-loans!
      </div>
    `;
    const html = getBaseEmailTemplate({
        title: `Payment Receipt: ${formattedAmount} Received - Friendly Salary`,
        subtitle: 'Loan Repayment Acknowledgment',
        contentHtml
    });
    try {
        const result = await sendMailWithFailover({
            from: SENDER_ADDRESS,
            to: cleanEmail,
            subject: `Repayment Confirmation: ${formattedAmount} Received for #${applicationId} - Friendly Salary`,
            text: `Dear ${displayName}, payment of ${formattedAmount} for application #${applicationId} received successfully on ${formattedDate}.`,
            html
        });
        return result.success;
    }
    catch (error) {
        console.error('[EmailService] Error sending repayment email:', error.message);
        return false;
    }
}
exports.sendLoanRepaymentConfirmationEmail = sendLoanRepaymentConfirmationEmail;
/**
 * 6. Send Generic Notification Email
 */
async function sendGenericEmail(toEmail, subject, heading, message, buttonText, buttonUrl) {
    if (!toEmail)
        return false;
    const cleanEmail = toEmail.trim().toLowerCase();
    const contentHtml = `
      <div class="greeting">${heading || 'Friendly Salary Notification'}</div>
      <div class="subtext">${message || ''}</div>
      
      ${buttonUrl ? `
      <div class="btn-container">
        <a href="${buttonUrl}" class="action-btn" target="_blank">${buttonText || 'View Details'} &rarr;</a>
      </div>
      ` : ''}
    `;
    const html = getBaseEmailTemplate({
        title: subject,
        subtitle: 'Notification Update',
        contentHtml
    });
    try {
        const result = await sendMailWithFailover({
            from: SENDER_ADDRESS,
            to: cleanEmail,
            subject: subject || 'Notification from Friendly Salary',
            text: message || '',
            html
        });
        return result.success;
    }
    catch (error) {
        console.error('[EmailService] Error sending generic email:', error.message);
        return false;
    }
}
exports.sendGenericEmail = sendGenericEmail;
exports.sendMailWithFailover = sendMailWithFailover;
