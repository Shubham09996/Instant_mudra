import re

new_block = """// Email Sender Configuration (Hostinger Official Mail API SDK & SMTP SSL Direct)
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
    if (hostingerClients) return hostingerClients;
    if (!HOSTINGER_API_KEY) return null;
    try {
        const { Configuration, SendApi, AccountApi } = require('hostinger-mail-api-sdk');
        const config = new Configuration({ accessToken: HOSTINGER_API_KEY });
        const sendApi = new SendApi(config);
        const accountApi = new AccountApi(config);
        hostingerClients = { sendApi, accountApi };
        return hostingerClients;
    } catch (err) {
        console.warn('[EmailService] hostinger-mail-api-sdk load warning:', err.message);
        return null;
    }
}

async function resolveMailboxResourceId(clients) {
    if (cachedMailboxId) return cachedMailboxId;
    try {
        const resp = await clients.accountApi.getCurrentAccount();
        const mailboxes = resp?.data?.data?.mailboxes || [];
        const match = mailboxes.find(m => m.address?.toLowerCase() === SENDER_EMAIL.toLowerCase()) || mailboxes[0];
        if (match?.resourceId) {
            cachedMailboxId = match.resourceId;
            return cachedMailboxId;
        }
    } catch (err) {
        console.warn('[EmailService] Mailbox ID lookup fallback:', err?.message);
    }
    return 'AC41c3760c874f5ef9ac1bc9e5c6b2';
}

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
            if (mailOptions.cc) sendPayload.cc = Array.isArray(mailOptions.cc) ? mailOptions.cc : [mailOptions.cc];
            if (mailOptions.bcc) sendPayload.bcc = Array.isArray(mailOptions.bcc) ? mailOptions.bcc : [mailOptions.bcc];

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
        } catch (apiErr) {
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
    } catch (smtpErr) {
        const elapsed = Date.now() - startTime;
        console.error(`[EmailService] ❌ All email dispatch channels failed after ${elapsed}ms:`, smtpErr.message);
        return {
            success: false,
            error: `Email dispatch failed: ${smtpErr.message}`,
            elapsed
        };
    }
}

function getBaseEmailTemplate"""

pattern = r'// Email Sender Configuration.*?function getBaseEmailTemplate'

for path in ['server/src/utils/emailService.js', 'server/dist/utils/emailService.js']:
    with open(path, 'r', encoding='utf-8') as f:
        content = f.read()
    new_content, count = re.subn(pattern, new_block, content, flags=re.DOTALL)
    if count > 0:
        with open(path, 'w', encoding='utf-8') as f:
            f.write(new_content)
        print(f'SUCCESS: Updated {path}')
    else:
        print(f'ERROR: Pattern did not match in {path}')
