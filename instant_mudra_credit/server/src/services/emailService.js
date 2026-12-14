import nodemailer from "nodemailer";
import dotenv from "dotenv";
dotenv.config();

// In-memory OTP cache for instant verification (keyed by lowercase email)
const otpCache = new Map();

/**
 * Configure Nodemailer Transporter using environment SMTP settings
 */
/**
 * Configure Nodemailer Transporter
 * 1. Checks configured SMTP (e.g. Gmail SMTP, local Exim, or custom SMTP)
 * 2. On Linux cPanel, prepares native /usr/sbin/sendmail transport
 */
/**
 * Configure Nodemailer Transporter
 * 1. Primary: Hostinger Official Domain Mail (noreply@friendlysalary.com on smtp.hostinger.com:465 SSL)
 * 2. Backup: Gmail SMTP Backup (shubhamgupta0996@gmail.com on smtp.gmail.com:587)
 * 3. Linux /usr/sbin/sendmail as local fallback
 */
function createPrimaryTransporter() {
  const host = process.env.SMTP_HOST || "smtp.hostinger.com";
  const port = parseInt(process.env.SMTP_PORT || "465", 10);
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  const user = process.env.SMTP_USER || "noreply@friendlysalary.com";
  let pass = (process.env.SMTP_PASS || "Support@@12345##").replace(/^"|"$/g, "").trim();
  if (pass === "Support@@12345") pass = "Support@@12345##";

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user && pass ? { user, pass } : undefined,
    tls: {
      rejectUnauthorized: false,
    },
    connectionTimeout: 8000,
    greetingTimeout: 6000,
    socketTimeout: 15000,
  });
}

function createBackupTransporter() {
  const host = process.env.BACKUP_SMTP_HOST || "smtp.gmail.com";
  const port = parseInt(process.env.BACKUP_SMTP_PORT || "587", 10);
  const secure = process.env.BACKUP_SMTP_SECURE === "true" || port === 465;
  const user = process.env.BACKUP_SMTP_USER || "shubhamgupta0996@gmail.com";
  let pass = (process.env.BACKUP_SMTP_PASS || "sozbutzdghnunnee").replace(/\s+/g, "");

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user && pass ? { user, pass } : undefined,
    tls: {
      rejectUnauthorized: false,
    },
    connectionTimeout: 8000,
    greetingTimeout: 6000,
    socketTimeout: 15000,
  });
}

function createSendmailTransporter() {
  return nodemailer.createTransport({
    sendmail: true,
    newline: "unix",
    path: "/usr/sbin/sendmail",
    args: ["-f", "noreply@friendlysalary.com"],
  });
}

let primaryTransporter = null;
let backupTransporter = null;
let sendmailTransporter = null;

try {
  primaryTransporter = createPrimaryTransporter();
} catch (err) {
  console.warn("Primary SMTP transporter init warning:", err.message);
}

try {
  backupTransporter = createBackupTransporter();
} catch (err) {
  console.warn("Backup SMTP transporter init warning:", err.message);
}

if (process.platform === "linux") {
  try {
    sendmailTransporter = createSendmailTransporter();
  } catch (err) {
    console.warn("Sendmail transporter init warning:", err.message);
  }
}

export const EmailService = {
  /**
   * Generic send email method with multi-transport fallback:
   * Hostinger Official SMTP -> Gmail Backup SMTP -> Sendmail
   */
  async sendMail({ to, subject, html, text }) {
    if (!to || !to.includes("@")) {
      console.warn("[EmailService] Invalid recipient email:", to);
      return { success: false, message: "Invalid recipient email address" };
    }

    const cleanTo = to.trim();
    const primarySender = process.env.SMTP_USER || "noreply@friendlysalary.com";
    const fromAddress = process.env.SMTP_FROM || `"Friendly Salary Credit Panel" <${primarySender}>`;
    const mailPayload = {
      from: fromAddress,
      to: cleanTo,
      subject,
      text: text || html.replace(/<[^>]+>/g, " "),
      html,
    };

    let lastError = null;

    // 1. Attempt Primary Hostinger Official SMTP (smtp.hostinger.com:465)
    if (!primaryTransporter) {
      try {
        primaryTransporter = createPrimaryTransporter();
      } catch (err) {
        lastError = err;
      }
    }

    if (primaryTransporter) {
      try {
        const info = await primaryTransporter.sendMail(mailPayload);
        console.log(`[EmailService] Email sent successfully via Hostinger SMTP to ${cleanTo} (MessageId: ${info.messageId})`);
        return { success: true, messageId: info.messageId, method: "hostinger-smtp" };
      } catch (smtpErr) {
        console.warn(`[EmailService] Hostinger SMTP failed to ${cleanTo} (${smtpErr.message}). Trying backup Gmail SMTP...`);
        lastError = smtpErr;
      }
    }

    // 2. Fallback to Backup Gmail SMTP (smtp.gmail.com:587)
    if (!backupTransporter) {
      try {
        backupTransporter = createBackupTransporter();
      } catch (err) {
        lastError = err;
      }
    }

    if (backupTransporter) {
      try {
        const backupPayload = {
          ...mailPayload,
          from: process.env.BACKUP_SMTP_FROM || `"Friendly Salary Credit Panel" <${process.env.BACKUP_SMTP_USER || "shubhamgupta0996@gmail.com"}>`,
        };
        const info = await backupTransporter.sendMail(backupPayload);
        console.log(`[EmailService] Email sent successfully via Backup Gmail SMTP to ${cleanTo} (MessageId: ${info.messageId})`);
        return { success: true, messageId: info.messageId, method: "gmail-backup-smtp" };
      } catch (gmailErr) {
        console.warn(`[EmailService] Backup Gmail SMTP attempt failed to ${cleanTo}: ${gmailErr.message}`);
        lastError = gmailErr;
      }
    }

    // 3. Fallback to /usr/sbin/sendmail on Linux (standard for cPanel CloudLinux) or if USE_SENDMAIL=true
    if (process.platform === "linux" || process.env.USE_SENDMAIL === "true") {
      try {
        if (!sendmailTransporter) {
          sendmailTransporter = createSendmailTransporter();
        }
        const sendmailPayload = {
          ...mailPayload,
          from: process.env.SENDMAIL_FROM || `"Friendly Salary Credit Operations" <support@friendlysalary.com>`,
          replyTo: "support@friendlysalary.com",
        };
        const info = await sendmailTransporter.sendMail(sendmailPayload);
        console.log(`[EmailService] Email sent successfully via /usr/sbin/sendmail to ${cleanTo}`);
        return { success: true, messageId: info.messageId || "sendmail-ok", method: "sendmail" };
      } catch (smErr) {
        console.warn(`[EmailService] Sendmail attempt failed to ${cleanTo}: ${smErr.message}`);
        lastError = smErr;
      }
    }

    // All mail transports failed
    const errorMsg = lastError ? lastError.message : "All mail transports unavailable";
    console.error(`[EmailService] Delivery FAILED to ${cleanTo}: ${errorMsg}`);
    console.log(`[Email Content Logged]\nTo: ${cleanTo}\nSubject: ${subject}\nSnippet: ${(text || html).slice(0, 200)}...`);

    return {
      success: false,
      error: errorMsg,
      message: `Email delivery failed (${errorMsg}). Please verify SMTP credentials or network settings.`,
    };
  },

  /**
   * Send a branded OTP verification email
   */
  async sendOtpEmail({ to, name, otp, purpose = "Verification", expiryMinutes = 10 }) {
    const applicantName = name ? String(name).trim() : "Customer";
    const subject = `Your Friendly Salary Verification Code: ${otp}`;
    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #FAF7F2; margin: 0; padding: 20px; color: #1C1917; }
    .container { max-width: 540px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; border: 1px solid #EBE4D8; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
    .header { background: #1C1917; padding: 24px; text-align: center; }
    .logo { color: #FFFFFF; font-size: 22px; font-weight: 900; letter-spacing: -0.5px; }
    .badge { display: inline-block; background: #EA580C; color: #FFFFFF; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 6px; margin-left: 6px; }
    .content { padding: 32px 28px; }
    .title { font-size: 18px; font-weight: 800; color: #1C1917; margin-bottom: 12px; }
    .lead-text { font-size: 14px; line-height: 1.6; color: #57534E; margin-bottom: 24px; }
    .otp-box { background: #FFF7ED; border: 2px dashed #EA580C; border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 24px; }
    .otp-code { font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #C2410C; font-family: monospace; }
    .otp-expiry { font-size: 12px; color: #78716C; margin-top: 6px; font-weight: 600; }
    .warning { background: #FEF2F2; border: 1px solid #FEE2E2; border-radius: 8px; padding: 12px; font-size: 12px; color: #991B1B; margin-bottom: 24px; }
    .footer { background: #F5F5F4; padding: 20px 28px; text-align: center; font-size: 12px; color: #A8A29E; border-top: 1px solid #E7E5E4; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo">Friendly Salary <span class="badge">Credit Security</span></div>
    </div>
    <div class="content">
      <div class="title">Verification Code</div>
      <div class="lead-text">
        Hello <strong>${applicantName}</strong>,<br><br>
        Your One-Time Password (OTP) for <strong>${purpose}</strong> is:
      </div>
      <div class="otp-box">
        <div class="otp-code">${otp}</div>
        <div class="otp-expiry">⏱ Valid for ${expiryMinutes} minutes</div>
      </div>
      <div class="warning">
        🔒 <strong>Security Warning:</strong> Never share this OTP with anyone, including Friendly Salary representatives.
      </div>
      <div class="lead-text" style="font-size: 13px; color: #78716C; margin-bottom: 0;">
        If you did not initiate this request, please contact our support desk immediately at <a href="mailto:support@friendlysalary.com" style="color: #EA580C; text-decoration: none;">support@friendlysalary.com</a>.
      </div>
    </div>
    <div class="footer">
      &copy; ${new Date().getFullYear()} Friendly Salary. All rights reserved. • Credit Underwriting & Risk Operations
    </div>
  </div>
</body>
</html>
    `;

    const text = `Hello ${applicantName},\n\nYour Friendly Salary OTP for ${purpose} is: ${otp}\n\nThis OTP is valid for ${expiryMinutes} minutes. Never share this code with anyone.\n\nFriendly Salary Credit Operations`;

    return await this.sendMail({ to, subject, html, text });
  },

  /**
   * Create an OTP, store in memory, and send via email
   */
  async createAndSendOtp({ email, name, purpose = "Verification", expiryMinutes = 10 }) {
    if (!email || !email.includes("@")) {
      throw new Error("A valid email address is required to dispatch an OTP");
    }

    const cleanEmail = email.trim().toLowerCase();
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = Date.now() + expiryMinutes * 60 * 1000;

    otpCache.set(cleanEmail, {
      otp,
      expiresAt,
      attempts: 0,
      name,
      purpose,
    });

    const result = await this.sendOtpEmail({
      to: cleanEmail,
      name,
      otp,
      purpose,
      expiryMinutes,
    });

    return {
      success: result.success,
      email: cleanEmail,
      expiresAt,
      message: `OTP sent successfully to ${cleanEmail}`,
    };
  },

  /**
   * Verify an OTP submitted for an email
   */
  async verifyOtp({ email, otp, purpose }) {
    if (!email || !otp) {
      return { success: false, message: "Email and OTP are both required" };
    }

    const cleanEmail = email.trim().toLowerCase();
    const record = otpCache.get(cleanEmail);

    if (!record) {
      return { success: false, message: "No active OTP request found or OTP has expired. Please request a new code." };
    }

    if (Date.now() > record.expiresAt) {
      otpCache.delete(cleanEmail);
      return { success: false, message: "The OTP has expired. Please request a new code." };
    }

    record.attempts += 1;
    if (record.attempts > 5) {
      otpCache.delete(cleanEmail);
      return { success: false, message: "Too many incorrect attempts. Please request a new OTP." };
    }

    if (String(record.otp).trim() !== String(otp).trim()) {
      return { success: false, message: "Invalid verification code. Please check and try again." };
    }

    // OTP is valid - remove from cache
    otpCache.delete(cleanEmail);
    return { success: true, message: "Email verified successfully" };
  },

  /**
   * Send document upload request link via email
   * Exactly matching official Friendly Salary Credit Underwriting template
   */
  async sendDocumentRequestEmail({ to, name, link, documents = [], leadId, token, expiryDays = 7 }) {
    const applicantName = name ? String(name).trim() : "Customer";
    const leadRef = leadId ? String(leadId) : "Your Loan Application";

    const docsListHtml = Array.isArray(documents) && documents.length > 0
      ? documents.map((d, i) => `<li style="padding: 6px 0; color: #1E293B; font-size: 13.5px; font-weight: 700;"><span style="color: #059669; font-weight: 900; margin-right: 6px;">${i + 1}.</span> ${d}</li>`).join("")
      : "<li style=\"padding: 6px 0; color: #1E293B; font-size: 13.5px; font-weight: 700;\"><span style=\"color: #059669; font-weight: 900; margin-right: 6px;\">1.</span> Required Loan Verification Documents</li>";

    const subject = `Required Documents for Your Friendly Salary Loan Application - ${leadRef}`;
    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #F8FAFC; margin: 0; padding: 24px; color: #1E293B; line-height: 1.6; }
    .container { max-width: 600px; margin: 0 auto; background: #FFFFFF; border-radius: 20px; border: 1px solid #E2E8F0; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
    .header { background: linear-gradient(135deg, #004D40 0%, #065F46 100%); padding: 28px; text-align: center; }
    .logo { color: #FFFFFF; font-size: 24px; font-weight: 900; letter-spacing: -0.5px; }
    .subtitle { color: #A7F3D0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; margin-top: 4px; }
    .content { padding: 36px 32px; }
    .greeting { font-size: 16px; font-weight: 800; color: #0F172A; margin-bottom: 16px; }
    .lead-text { font-size: 14px; color: #334155; margin-bottom: 20px; }
    .doc-box { background: #F8FAFC; border: 1.5px solid #E2E8F0; border-radius: 14px; padding: 18px 24px; margin-bottom: 24px; }
    .doc-list { list-style-type: none; margin: 0; padding: 0; }
    .btn-container { text-align: center; margin: 30px 0; }
    .btn { display: inline-block; background: #059669; color: #FFFFFF !important; font-size: 14px; font-weight: 800; text-decoration: none; padding: 14px 32px; border-radius: 12px; box-shadow: 0 3px 8px rgba(5,150,105,0.35); }
    .link-box { background: #F1F5F9; border: 1px dashed #CBD5E1; border-radius: 10px; padding: 12px 16px; font-size: 12px; word-break: break-all; color: #0284C7; font-family: monospace; font-weight: 700; margin: 12px 0 24px 0; }
    .guidelines-box { background: #FFFBEB; border: 1px solid #FDE68A; border-radius: 12px; padding: 16px 20px; font-size: 12.5px; color: #92400E; margin-bottom: 24px; }
    .guidelines-title { font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px; font-size: 11.5px; color: #78350F; }
    .signoff { font-size: 13.5px; color: #475569; border-top: 1px solid #E2E8F0; pt: 20px; margin-top: 28px; padding-top: 20px; }
    .footer { background: #F8FAFC; padding: 20px 32px; text-align: center; font-size: 12px; color: #64748B; border-top: 1px solid #E2E8F0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo">Friendly Salary</div>
      <div class="subtitle">Credit Underwriting &amp; Appraisal Desk</div>
    </div>
    <div class="content">
      <div class="greeting">Dear ${applicantName},</div>
      
      <p class="lead-text">
        Greetings from the Credit Underwriting Team at Friendly Salary.<br><br>
        We are currently assessing your loan application (<strong>${leadRef}</strong>). To proceed with your credit review and finalize your loan sanction, please upload the following required documents:
      </p>

      <div class="doc-box">
        <ul class="doc-list">
          ${docsListHtml}
        </ul>
      </div>

      <p class="lead-text" style="font-weight: 700; color: #0F172A; margin-bottom: 8px;">
        Please use your personalized secure upload link below:
      </p>

      <div class="btn-container">
        <a href="${link}" class="btn" target="_blank">👉 Upload Documents Securely ➔</a>
      </div>

      <div class="lead-text" style="font-size: 12px; color: #64748B;">
        Or copy and paste this link in your browser:
      </div>
      <div class="link-box">${link}</div>

      <div class="guidelines-box">
        <div class="guidelines-title">📌 Upload Guidelines:</div>
        • All uploaded files must be clear and complete (PDF or JPEG format).<br>
        • If your bank statement or salary slips are password-protected, please provide the password.<br>
        • This upload link is strictly valid for <strong>${expiryDays} days</strong>.
      </div>

      <p class="lead-text" style="font-size: 13px; color: #64748B;">
        If you have any questions or need assistance, feel free to reply directly to this email.
      </p>

      <div class="signoff">
        Warm regards,<br>
        <strong style="color: #0F172A;">Credit Underwriting &amp; Risk Operations</strong><br>
        Friendly Salary<br>
        Website: <a href="https://www.friendlysalary.com" style="color: #059669; text-decoration: none; font-weight: 700;">www.friendlysalary.com</a> | Email: <a href="mailto:support@friendlysalary.com" style="color: #059669; text-decoration: none; font-weight: 700;">support@friendlysalary.com</a>
      </div>
    </div>
    <div class="footer">
      &copy; ${new Date().getFullYear()} Friendly Salary. All rights reserved. • Confidential Loan Communication
    </div>
  </div>
</body>
</html>
    `;

    const docItemsText = Array.isArray(documents) && documents.length > 0
      ? documents.map((d, i) => `${i + 1}. ${d}`).join("\n")
      : "1. Required Loan Verification Documents";

    const text = `Dear ${applicantName},

Greetings from the Credit Underwriting Team at Friendly Salary.

We are currently assessing your loan application (${leadRef}). To proceed with your credit review and finalize your loan sanction, please upload the following required documents:

${docItemsText}

Please use your personalized secure upload link below:
👉 Upload Link: ${link}

Guidelines:
• All uploaded files must be clear and complete (PDF or JPEG format).
• If your bank statement or salary slips are password-protected, please provide the password.
• This upload link is strictly valid for ${expiryDays} days.

If you have any questions or need assistance, feel free to reply directly to this email.

Warm regards,
Credit Underwriting & Risk Operations
Friendly Salary
Website: www.friendlysalary.com | Email: support@friendlysalary.com`;

    return await this.sendMail({ to, subject, html, text });
  },

  /**
   * Send loan application rejection notice via email
   */
  async sendRejectionNotification({ to, name, leadId, reason }) {
    const applicantName = name ? String(name).trim() : "Customer";
    const leadRef = leadId ? String(leadId) : "Your Loan";
    const subject = `Update on your Friendly Salary Loan Application (${leadRef})`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #FAF7F2; margin: 0; padding: 20px; color: #1C1917; }
    .container { max-width: 560px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; border: 1px solid #EBE4D8; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
    .header { background: #1C1917; padding: 24px; text-align: center; }
    .logo { color: #FFFFFF; font-size: 22px; font-weight: 900; }
    .content { padding: 32px 28px; }
    .title { font-size: 18px; font-weight: 800; color: #1C1917; margin-bottom: 12px; }
    .lead-text { font-size: 14px; line-height: 1.6; color: #57534E; margin-bottom: 20px; }
    .footer { background: #F5F5F4; padding: 20px 28px; text-align: center; font-size: 12px; color: #A8A29E; border-top: 1px solid #E7E5E4; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo">Friendly Salary</div>
    </div>
    <div class="content">
      <div class="title">Loan Application Status</div>
      <div class="lead-text">
        Dear <strong>${applicantName}</strong>,<br><br>
        Thank you for applying for a loan with Friendly Salary.<br><br>
        After reviewing your application <strong>${leadRef}</strong> and the information provided, we regret to inform you that your loan application could not be approved at this time.<br><br>
        This decision was made based on our internal underwriting guidelines and risk evaluation policies.
      </div>
      <div class="lead-text" style="font-size: 13px; color: #78716C;">
        You may reapply in the future once your profile criteria are updated. Thank you for your interest in Friendly Salary.
      </div>
    </div>
    <div class="footer">
      &copy; ${new Date().getFullYear()} Friendly Salary. All rights reserved. • Underwriting & Fraud Control Unit
    </div>
  </div>
</body>
</html>
    `;

    const text = `Dear ${applicantName},\n\nThank you for applying for a loan with Friendly Salary.\n\nAfter reviewing your application (${leadRef}), we regret to inform you that your loan application could not be approved at this time.\n\nRegards,\nFriendly Salary Team`;

    return await this.sendMail({ to, subject, html, text });
  },
};
