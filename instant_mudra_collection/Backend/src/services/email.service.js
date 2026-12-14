/**
 * Email Service using Brevo (Sendinblue) Transactional REST API
 */

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

const EmailService = {
  /**
   * Dispatches an email via Brevo Transactional API
   */
  async sendEmail({
    to,
    toName = 'Valued Customer',
    subject,
    htmlContent,
    textContent,
    attachments = [],
    sender = {},
  }) {
    const apiKey = process.env.BREVO_API_KEY;

    if (!apiKey) {
      throw new Error('BREVO_API_KEY is not configured in environment variables');
    }

    if (!to) {
      throw new Error('Recipient email address is required');
    }

    // Format Brevo payload
    const payload = {
      sender: {
        name: sender.name || process.env.BREVO_SENDER_NAME || 'Instant Mudra',
        email: sender.email || process.env.BREVO_SENDER_EMAIL || 'support@instantmudra.net',
      },
      to: [
        {
          email: to.trim(),
          name: toName || to.trim(),
        },
      ],
      subject: subject || 'Notice from WAQT FINANCE PRIVATE LIMITED',
      htmlContent: htmlContent || '<p>Please find attached your document.</p>',
    };

    if (textContent) {
      payload.textContent = textContent;
    }

    // Add attachments if present: [{ content: '<base64>', name: 'file.pdf' }]
    if (attachments && Array.isArray(attachments) && attachments.length > 0) {
      payload.attachment = attachments.map((att) => ({
        content: typeof att.content === 'string' ? att.content : att.content.toString('base64'),
        name: att.name || 'document.pdf',
      }));
    }

    const response = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': apiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      const errMsg = data.message || `Brevo Email dispatch failed with HTTP ${response.status}`;
      console.error('❌ Brevo Email Error:', data);
      throw new Error(errMsg);
    }

    console.log(`✅ Brevo Email sent successfully to ${to}. MessageId: ${data.messageId}`);
    return {
      success: true,
      messageId: data.messageId,
      recipient: to,
    };
  },

  /**
   * Dispatches a 6-digit 2FA OTP code to staff email via Brevo
   */
  async sendOtpEmail({ to, name = 'Staff Member', otp }) {
    const subject = `Your Friendly Salary Staff 2FA Verification Code: ${otp}`;
    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; padding: 24px; }
          .card { background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 32px; max-width: 480px; margin: 0 auto; text-align: center; }
          .logo { font-size: 20px; font-weight: 800; color: #10b981; letter-spacing: 0.5px; margin-bottom: 24px; }
          .title { font-size: 18px; font-weight: 700; color: #ffffff; margin-bottom: 8px; }
          .desc { font-size: 13px; color: #94a3b8; line-height: 1.5; margin-bottom: 24px; }
          .otp-box { background: #0f172a; border: 1px dashed #10b981; border-radius: 8px; padding: 16px; font-family: 'Space Mono', monospace; font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #34d399; margin-bottom: 24px; }
          .footer { font-size: 11px; color: #64748b; border-top: 1px solid #334155; padding-top: 16px; }
        </style>
      </head>
      <body>
        <div class="card">
          <div class="logo">⚡ FRIENDLY SALARY</div>
          <div class="title">Staff 2-Factor Authentication</div>
          <div class="desc">Hello ${name}, your verification code for the Staff / Officer Portal is:</div>
          <div class="otp-box">${otp}</div>
          <div class="desc" style="font-size: 12px;">This one-time passcode is strictly confidential and valid for 10 minutes. Do not share it with anyone.</div>
          <div class="footer">Friendly Salary Financial Services Ltd. · Enterprise Portal Security</div>
        </div>
      </body>
      </html>
    `;
    try {
      return await this.sendEmail({
        to,
        toName: name,
        subject,
        htmlContent,
        textContent: `Your Friendly Salary Staff 2FA OTP is: ${otp}. Valid for 10 minutes.`,
      });
    } catch (err) {
      console.warn(`[2FA Email Dispatch Notice for ${to}]:`, err.message);
      return null;
    }
  },

  /**
   * Sends the official Loan Settlement Letter to the borrower with attached 3-page PDF
   */
  async sendSettlementLetterEmail({
    borrowerName,
    borrowerEmail,
    loanId,
    settlementAmount,
    settlementDate,
    pdfBuffer,
  }) {
    const formattedAmt = `₹${Number(settlementAmount).toLocaleString('en-IN')}`;
    const subject = `Official Loan Settlement Letter - ${loanId} - WAQT FINANCE PRIVATE LIMITED`;

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1e293b; line-height: 1.6; margin: 0; padding: 20px; background-color: #f8fafc; }
          .container { max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; }
          .header { background: #0f172a; color: #ffffff; padding: 24px; text-align: center; }
          .header h1 { margin: 0; font-size: 18px; letter-spacing: 0.5px; text-transform: uppercase; }
          .header p { margin: 4px 0 0 0; font-size: 11px; color: #94a3b8; }
          .content { padding: 28px 24px; }
          .highlight-box { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 16px; margin: 20px 0; }
          .highlight-box table { width: 100%; border-collapse: collapse; font-size: 13px; }
          .highlight-box td { padding: 6px 0; }
          .label { color: #475569; font-weight: 500; }
          .value { color: #0f172a; font-weight: 700; text-align: right; font-family: monospace; font-size: 14px; }
          .footer { background: #f8fafc; padding: 18px 24px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; text-align: center; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            ${process.env.BRAND_LOGO_URL ? `<img src="${process.env.BRAND_LOGO_URL}" alt="Brand Logo" style="width: 52px; height: 52px; margin-bottom: 10px; border-radius: 50%; vertical-align: middle;" />` : ''}
            <h1>WAQT FINANCE PRIVATE LIMITED</h1>
            <p>Loan Collection & Asset Recovery Desk</p>
          </div>
          <div class="content">
            <p>Dear <strong>${borrowerName}</strong>,</p>
            <p>This is with reference to your Loan Account Ref: <strong>${loanId}</strong>.</p>
            <p>We are pleased to inform you that your <strong>One-Time Settlement (OTS)</strong> proposal has been approved as per the agreed terms.</p>
            
            <div class="highlight-box">
              <table>
                <tr>
                  <td class="label">Loan Account No:</td>
                  <td class="value">${loanId}</td>
                </tr>
                <tr>
                  <td class="label">Approved Settlement Amount:</td>
                  <td class="value" style="color: #16a34a; font-size: 16px;">${formattedAmt}</td>
                </tr>
                <tr>
                  <td class="label">Payment Deadline:</td>
                  <td class="value">${settlementDate}</td>
                </tr>
              </table>
            </div>

            <p>Please find attached the official 3-Page <strong>Loan Settlement Letter</strong> (PDF) containing the settlement terms, dispute resolution clauses, and official signatures.</p>
            <p><strong>Important:</strong> Please discharge the agreed settlement amount on or before <strong>${settlementDate}</strong> through the authorized payment mode to receive your official No-Dues Certificate (NOC).</p>
            
            <p style="margin-top: 24px;">Sincerely,<br>
            <strong>Recovery Desk</strong><br>
            WAQT FINANCE PRIVATE LIMITED<br>
            MGF Metropolis Mall MG Road Gurugram Haryana -122002<br>
            Helpline: +91 9289119401 &nbsp;|&nbsp; grievance@waqtfinance.com
            </p>
          </div>
          <div class="footer">
            Unit no 421, 4th Floor, MGF Metropolis Mall MG Road Gurugram Haryana -122002<br>
            CIN: CIN-U67120RJ1995PTC009521 | GSTIN: 08AAACW1509R1ZX | www.waqtfinance.com
          </div>
        </div>
      </body>
      </html>
    `;

    const textContent = `Dear ${borrowerName},\n\nYour One-Time Settlement (OTS) proposal for Loan Account ${loanId} has been approved for ${formattedAmt}, payable on or before ${settlementDate}.\n\nPlease find attached your official 3-Page Loan Settlement Letter.\n\nWAQT FINANCE PRIVATE LIMITED\nHelpline: +91 9289119401`;

    return await this.sendEmail({
      to: borrowerEmail,
      toName: borrowerName,
      subject,
      htmlContent,
      textContent,
      attachments: [
        {
          content: pdfBuffer,
          name: `Loan_Settlement_Letter_${loanId}.pdf`,
        },
      ],
    });
  },
};

module.exports = EmailService;
