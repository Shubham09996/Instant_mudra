import dotenv from 'dotenv';
dotenv.config();

const BREVO_API_KEY = (process.env.BREVO_API_KEY || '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').trim();
const BREVO_SENDER_EMAIL = (process.env.BREVO_SENDER_EMAIL || process.env.EMAIL_USER || 'shubhamgupta0996@gmail.com').trim();
const BREVO_SENDER_NAME = process.env.BREVO_SENDER_NAME || 'Friendly Salary';
const APITXT_AUTHKEY = (process.env.APITXT_AUTHKEY || 'mjkEd10GbY_lPV0aNfKDWD-tH1uUED8VrIoGHPOxIuA').trim();

/**
 * Dispatch Email OTP via Brevo HTTPS API
 */
export async function sendOtpEmail(toEmail, otp, customerName = 'Borrower') {
  if (!toEmail) return { success: false, error: 'Recipient email required' };
  const cleanEmail = toEmail.trim().toLowerCase();
  const startTime = Date.now();

  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Friendly Salary Login OTP</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0d1136; color: #ffffff; padding: 20px; margin: 0; }
        .card { max-width: 480px; margin: 0 auto; background: #161c4c; border-radius: 20px; padding: 32px; border: 1px solid rgba(255,255,255,0.1); }
        .logo { font-size: 20px; font-weight: 800; color: #ff6b35; margin-bottom: 20px; }
        .otp { font-size: 36px; font-weight: 900; letter-spacing: 6px; color: #ff8c42; text-align: center; margin: 24px 0; padding: 16px; background: rgba(0,0,0,0.25); border-radius: 12px; border: 1px dashed rgba(255,140,66,0.4); }
        .footer { font-size: 11px; color: #8e9bb0; text-align: center; margin-top: 24px; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="logo">⚡ Friendly Salary</div>
        <h2 style="margin-top:0; color:#fff;">Your Login Verification Code</h2>
        <p style="color:#cbd5e1; font-size:14px;">Dear ${customerName},</p>
        <p style="color:#cbd5e1; font-size:14px;">Use the following one-time password (OTP) to sign in to your FriendlySalary Sanctioned Borrower App:</p>
        <div class="otp">${otp}</div>
        <p style="color:#94a3b8; font-size:12px;">This code is valid for 10 minutes. Do not share this OTP with anyone, including FriendlySalary staff.</p>
        <div class="footer">
          Friendly Salary Financial Technologies Pvt. Ltd. • RBI Compliant NBFC Partner
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': BREVO_API_KEY,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        sender: { name: BREVO_SENDER_NAME, email: BREVO_SENDER_EMAIL },
        to: [{ email: cleanEmail }],
        subject: `${otp} is your Friendly Salary mobile app login verification code`,
        htmlContent
      }),
      signal: controller.signal
    });
    clearTimeout(timeout);

    const data = await res.json();
    const elapsed = Date.now() - startTime;

    if (res.ok && data.messageId) {
      console.log(`[OtpNotification] Email OTP delivered to <${cleanEmail}> in ${elapsed}ms (ID: ${data.messageId})`);
      return { success: true, messageId: data.messageId };
    } else {
      console.warn(`[OtpNotification] Brevo API status ${res.status}:`, data);
      return { success: false, error: data.message || 'Brevo dispatch error' };
    }
  } catch (err) {
    console.error('[OtpNotification] Email dispatch error:', err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Dispatch SMS OTP via APITxT API
 */
export async function sendSmsOtp(mobile, otp) {
  if (!mobile || !otp) return { success: false, error: 'Mobile & OTP required' };
  const rawMobile = String(mobile).replace(/\D/g, '');
  const cleanMobile = rawMobile.length === 10 ? `91${rawMobile}` : (rawMobile.startsWith('91') ? rawMobile : `91${rawMobile.slice(-10)}`);
  const cleanOtp = String(otp).trim();
  const startTime = Date.now();

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const payload = new URLSearchParams({
      authkey: APITXT_AUTHKEY,
      mobile: cleanMobile,
      otp: cleanOtp
    });

    const res = await fetch('https://apitxt.com/api/sendOTP', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json'
      },
      body: payload.toString(),
      signal: controller.signal
    });
    clearTimeout(timeout);

    const elapsed = Date.now() - startTime;
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }

    console.log(`[OtpNotification] APITxT SMS response (${res.status}) in ${elapsed}ms:`, data);
    return {
      success: res.ok && !data.error,
      data
    };
  } catch (err) {
    console.error('[OtpNotification] SMS dispatch error:', err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Dispatch Sanction Sent Notification Email with APK Download Link
 * (Enforces that sanction must be accepted strictly inside mobile app, not email)
 */
export async function sendSanctionNotificationEmail({
  toEmail,
  customerName = 'Borrower',
  loanAmount = 10000,
  leadNumber = 'FL-LEAD',
  apkUrl = process.env.APK_DOWNLOAD_URL || '/api/app/download'
}) {
  if (!toEmail) return { success: false, error: 'Recipient email required' };
  const cleanEmail = toEmail.trim().toLowerCase();
  const formattedAmount = Number(loanAmount || 0).toLocaleString('en-IN');
  const startTime = Date.now();

  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Friendly Salary - Loan Sanction Notification</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0A0515; color: #ffffff; padding: 24px 12px; margin: 0; }
        .card { max-width: 520px; margin: 0 auto; background: linear-gradient(145deg, #1A0D33 0%, #120924 60%, #0A0515 100%); border-radius: 24px; padding: 36px 28px; border: 1px solid rgba(213, 70, 142, 0.35); box-shadow: 0 20px 50px -15px rgba(213, 70, 142, 0.3); }
        .logo { font-size: 22px; font-weight: 900; color: #D5468E; letter-spacing: -0.5px; margin-bottom: 24px; }
        .badge { display: inline-block; padding: 4px 12px; border-radius: 20px; background: rgba(16, 185, 129, 0.15); border: 1px solid rgba(16, 185, 129, 0.4); color: #34D399; font-size: 11px; font-weight: 800; text-transform: uppercase; margin-bottom: 16px; }
        h1 { margin: 0 0 12px 0; font-size: 24px; font-weight: 900; color: #FFFFFF; letter-spacing: -0.5px; }
        .hero-box { background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 16px; padding: 20px; margin: 24px 0; text-align: center; }
        .hero-label { font-size: 12px; color: #94A3B8; text-transform: uppercase; font-weight: 700; letter-spacing: 0.5px; }
        .hero-amount { font-size: 34px; font-weight: 900; color: #FFFFFF; margin: 6px 0; text-shadow: 0 2px 10px rgba(213,70,142,0.4); }
        .step-box { background: rgba(213, 70, 142, 0.08); border-left: 4px solid #D5468E; border-radius: 8px; padding: 14px 16px; margin: 18px 0; font-size: 13px; color: #E2E8F0; line-height: 1.6; }
        .btn-download { display: block; text-align: center; background: linear-gradient(135deg, #D5468E 0%, #7E22CE 100%); color: #FFFFFF !important; text-decoration: none; font-weight: 800; font-size: 15px; padding: 16px 24px; border-radius: 14px; margin: 26px 0 16px 0; box-shadow: 0 8px 24px rgba(213, 70, 142, 0.5); }
        .security-notice { background: rgba(239, 68, 68, 0.1); border: 1px dashed rgba(239, 68, 68, 0.35); border-radius: 12px; padding: 14px; font-size: 12px; color: #FCA5A5; line-height: 1.5; margin-top: 20px; }
        .footer { font-size: 11px; color: #64748B; text-align: center; margin-top: 28px; line-height: 1.6; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="logo">⚡ FRIENDLY SALARY</div>
        <div class="badge">✓ SANCTION APPROVED</div>
        <h1>Your Loan has been Sanctioned!</h1>
        <p style="color: #CBD5E1; font-size: 14px; line-height: 1.6;">
          Dear <strong>${customerName}</strong>,<br/>
          Great news! Your loan application <strong>(${leadNumber})</strong> has been successfully reviewed and sanctioned by the Friendly Salary Credit Committee.
        </p>

        <div class="hero-box">
          <div class="hero-label">Approved Sanction Limit</div>
          <div class="hero-amount">₹${formattedAmount}</div>
          <div style="font-size: 12px; color: #34D399; font-weight: 700;">Ready for Borrower Acceptance</div>
        </div>

        <div class="step-box">
          <strong>📲 Next Steps to Receive Your Money:</strong><br/>
          1. Download and install the <strong>Friendly Salary Mobile App</strong> using the link below.<br/>
          2. Log in using your registered mobile number or email.<br/>
          3. Complete the Email OTP verification inside the app.<br/>
          4. Review your approved loan terms and digitally accept your Sanction Letter.
        </div>

        <a href="${apkUrl}" class="btn-download" target="_blank">
          ⬇️ Download Friendly Salary App (APK)
        </a>

        <div class="security-notice">
          <strong>🔒 Important Security Notice:</strong><br/>
          In accordance with NBFC lending guidelines, your Sanction Letter and Loan Agreement can <strong>only be verified and accepted inside the official FriendlySalary Mobile App</strong>. Direct acceptance links via email are strictly disabled to protect your identity and security.
        </div>

        <div class="footer">
          Friendly Salary Financial Technologies Pvt. Ltd.<br/>
          RBI Regulated NBFC Lending Partner • 100% Encrypted & Secure
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': BREVO_API_KEY,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        sender: { name: BREVO_SENDER_NAME, email: BREVO_SENDER_EMAIL },
        to: [{ email: cleanEmail }],
        subject: `🎉 Congratulations! Your Loan of ₹${formattedAmount} is Sanctioned – Download App to Accept`,
        htmlContent
      }),
      signal: controller.signal
    });
    clearTimeout(timeout);

    const data = await res.json();
    const elapsed = Date.now() - startTime;

    if (res.ok && data.messageId) {
      console.log(`[SanctionEmail] Sent to <${cleanEmail}> in ${elapsed}ms (ID: ${data.messageId})`);
      return { success: true, messageId: data.messageId };
    } else {
      console.warn(`[SanctionEmail] Brevo API status ${res.status}:`, data);
      return { success: false, error: data.message || 'Brevo dispatch error' };
    }
  } catch (err) {
    console.error('[SanctionEmail] Error:', err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Dispatch Document Verification OTP Email (For Sanction Letter or Loan Agreement)
 */
export async function sendDocVerificationOtpEmail({
  toEmail,
  customerName = 'Borrower',
  otp,
  docType = 'sanction'
}) {
  if (!toEmail || !otp) return { success: false, error: 'Recipient email & OTP required' };
  const cleanEmail = toEmail.trim().toLowerCase();
  const isAgreement = docType === 'agreement';
  const docTitle = isAgreement ? 'Loan Agreement' : 'Sanction Letter';
  const actionTitle = isAgreement ? 'Digitally Sign & Accept Your Loan Agreement' : 'Unlock & Accept Your Loan Sanction Letter';
  const startTime = Date.now();

  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Friendly Salary - ${docTitle} Verification OTP</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0A0515; color: #ffffff; padding: 24px 12px; margin: 0; }
        .card { max-width: 480px; margin: 0 auto; background: linear-gradient(145deg, #1A0D33 0%, #120924 60%, #0A0515 100%); border-radius: 24px; padding: 36px 28px; border: 1px solid rgba(213, 70, 142, 0.35); box-shadow: 0 20px 50px -15px rgba(213, 70, 142, 0.3); }
        .logo { font-size: 20px; font-weight: 900; color: #D5468E; margin-bottom: 20px; }
        .badge { display: inline-block; padding: 3px 10px; border-radius: 12px; background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.4); color: #FBBF24; font-size: 11px; font-weight: 800; text-transform: uppercase; margin-bottom: 12px; }
        .otp { font-size: 38px; font-weight: 900; letter-spacing: 8px; color: #F59E0B; text-align: center; margin: 24px 0; padding: 18px; background: rgba(0,0,0,0.35); border-radius: 14px; border: 1px dashed rgba(245, 158, 11, 0.5); }
        .footer { font-size: 11px; color: #64748B; text-align: center; margin-top: 24px; line-height: 1.5; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="logo">⚡ FRIENDLY SALARY</div>
        <div class="badge">VERIFICATION REQUIRED</div>
        <h2 style="margin-top:0; color:#fff; font-size: 20px;">${docTitle} Verification Code</h2>
        <p style="color:#cbd5e1; font-size:14px;">Dear ${customerName},</p>
        <p style="color:#cbd5e1; font-size:14px; line-height: 1.5;">
          Use the following one-time password (OTP) in your FriendlySalary App to <strong>${actionTitle}</strong>:
        </p>
        <div class="otp">${otp}</div>
        <p style="color:#94a3b8; font-size:12px; line-height: 1.5;">
          This code is valid for 10 minutes. Please enter this OTP directly in the FriendlySalary App to unlock your document and proceed with your loan. Do not share this OTP with anyone.
        </p>
        <div class="footer">
          Friendly Salary Financial Technologies Pvt. Ltd. • RBI Compliant NBFC Partner
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': BREVO_API_KEY,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        sender: { name: BREVO_SENDER_NAME, email: BREVO_SENDER_EMAIL },
        to: [{ email: cleanEmail }],
        subject: `${otp} is your verification OTP for ${docTitle} - Friendly Salary`,
        htmlContent
      }),
      signal: controller.signal
    });
    clearTimeout(timeout);

    const data = await res.json();
    const elapsed = Date.now() - startTime;

    if (res.ok && data.messageId) {
      console.log(`[DocOtpEmail] Sent ${docType} OTP to <${cleanEmail}> in ${elapsed}ms (ID: ${data.messageId})`);
      return { success: true, messageId: data.messageId };
    } else {
      console.warn(`[DocOtpEmail] Brevo API status ${res.status}:`, data);
      return { success: false, error: data.message || 'Brevo dispatch error' };
    }
  } catch (err) {
    console.error('[DocOtpEmail] Error:', err.message);
    return { success: false, error: err.message };
  }
}

export default {
  sendOtpEmail,
  sendSmsOtp,
  sendSanctionNotificationEmail,
  sendDocVerificationOtpEmail
};

