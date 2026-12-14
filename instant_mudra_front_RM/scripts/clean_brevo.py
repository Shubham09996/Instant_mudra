import re

with open('server/src/utils/emailService.js', 'r', encoding='utf-8') as f:
    content = f.read()

pattern = r'// Email Sender Configuration.*?function getBaseEmailTemplate'

clean_block = """// Email Sender Configuration (Hostinger SMTP SSL Direct)
const SMTP_USER = (process.env.SMTP_USER || process.env.EMAIL_USER || 'noreply@friendlysalary.com').trim();
const SMTP_PASS = (process.env.SMTP_PASS || process.env.EMAIL_PASS || 'Support@@12345##').trim();
const SMTP_HOST = process.env.SMTP_HOST || 'smtp.hostinger.com';
const SMTP_PORT = parseInt(process.env.SMTP_PORT || '465', 10);
const SENDER_NAME = process.env.EMAIL_SENDER_NAME || 'Friendly Salary';
const SENDER_EMAIL = SMTP_USER;
const SENDER_ADDRESS = `"${SENDER_NAME}" <${SENDER_EMAIL}>`;

// Pooled SMTP Transporter (Hostinger SSL - Port 465)
let cachedTransporter = null;
function getSmtpTransporter() {
    if (cachedTransporter) return cachedTransporter;
    if (!SMTP_PASS) return null;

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
 * High-Speed Transactional Email Sender via Hostinger SMTP SSL
 */
async function sendMailWithFailover(mailOptions) {
    const startTime = Date.now();
    const cleanTo = Array.isArray(mailOptions.to) ? mailOptions.to[0] : mailOptions.to;

    if (!cleanTo) {
        return { success: false, error: 'Recipient email address is required' };
    }

    const fromAddress = mailOptions.from || process.env.SMTP_FROM || SENDER_ADDRESS;

    try {
        const smtpTransporter = getSmtpTransporter();
        if (!smtpTransporter) {
            throw new Error('SMTP credentials not configured in environment.');
        }

        const info = await smtpTransporter.sendMail({
            from: fromAddress,
            to: cleanTo.trim().toLowerCase(),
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
        console.log(`[EmailService] ⚡ Email delivered to <${cleanTo}> in ${elapsed}ms via [Hostinger SMTP SSL] (ID: ${info.messageId})`);
        return {
            success: true,
            messageId: info.messageId,
            provider: 'Hostinger SMTP (SSL)',
            elapsed
        };
    } catch (smtpErr) {
        const elapsed = Date.now() - startTime;
        console.error(`[EmailService] ❌ Hostinger SMTP dispatch error after ${elapsed}ms:`, smtpErr.message);
        return {
            success: false,
            error: `Email dispatch failed: ${smtpErr.message}`,
            elapsed
        };
    }
}

function getBaseEmailTemplate"""

new_content, count = re.subn(pattern, clean_block, content, flags=re.DOTALL)
if count > 0:
    with open('server/src/utils/emailService.js', 'w', encoding='utf-8') as f:
        f.write(new_content)
    with open('server/dist/utils/emailService.js', 'w', encoding='utf-8') as f:
        f.write(new_content)
    print('SUCCESS: Cleaned Brevo from emailService.js in src and dist')
else:
    print('ERROR: Pattern did not match')
