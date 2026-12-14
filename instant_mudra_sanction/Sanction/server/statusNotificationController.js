"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendStatusNotification = void 0;

const db_1 = __importDefault(require("./config/db"));
const email_service_1 = require("./services/email.service");

// Send status notifications using unified email service.
const sendStatusNotification = async (req, res) => {
    try {
        const { email, leadId, action, reason } = req.body;
        if (!email)
            return res.status(400).json({ status: 'error', message: 'Recipient email is required' });
        if (!action)
            return res.status(400).json({ status: 'error', message: 'Notification action is required' });
        const allowed = ['sanction-approved', 'loan-rejected', 'sanction-sent'];
        if (!allowed.includes(action))
            return res.status(400).json({ status: 'error', message: `Unsupported action. Allowed: ${allowed.join(', ')}` });
        const emailFrom = process.env.SMTP_FROM || process.env.EMAIL_FROM || 'Instant Mudra <support@instantmudra.net>';
        const frontendBase = process.env.FRONTEND_BASE || process.env.FRONTEND_URL || 'http://localhost:3000';
        // Fetch lead for personalization
        let lead = null;
        if (leadId) {
            try {
                const cleanId = Number(String(leadId).replace(/\D/g, '')) || 0;
                const [rows] = await db_1.default.query(`
                    SELECT COALESCE(l.name, u.name, CONCAT_WS(' ', u.first_name, u.last_name)) as name,
                           COALESCE(l.email, u.email) as email,
                           COALESCE(l.mobile, u.mobile_number) as mobile
                    FROM leads l
                    LEFT JOIN users u ON l.user_id = u.id
                    WHERE l.id = ? OR l.lead_number = ? OR u.id = ?
                    LIMIT 1
                `, [cleanId, String(leadId), cleanId]);
                lead = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
            }
            catch (e) {
                console.error('Failed to fetch lead for status notification:', e);
            }
        }
        // Build message
        const dynamicData = {
            name: lead?.name || 'Customer',
            leadId: leadId || '',
            dashboardLink: `${frontendBase}/leads/${leadId || ''}`,
            reason: reason || '',
            action,
        };
        let subj = '';
        let plain = '';
        let htmlBody = '';
        if (action === 'sanction-approved') {
            subj = `Sanction Approved${leadId ? ` - ${leadId}` : ''} - Friendly Salary`;
            plain = `Dear ${dynamicData.name},\n\nYour sanction has been approved. Please visit your dashboard to review and sign the loan agreement.\n\nRegards,\nFriendly Salary Team`;
            htmlBody = `<p>Dear ${dynamicData.name},</p><p>Your sanction has been <strong>approved</strong>. Please visit your dashboard to review and sign the loan agreement.</p><p><a href="${dynamicData.dashboardLink}">View application</a></p><p>Regards,<br/>Friendly Salary</p>`;
        }
        else if (action === 'loan-rejected') {
            subj = `Loan Application Update${leadId ? ` - ${leadId}` : ''} - Friendly Salary`;
            plain = `Dear ${dynamicData.name},\n\nWe regret to inform you that your loan application could not be approved at this time${reason ? ` (${reason})` : ''}.\n\nRegards,\nFriendly Salary Team`;
            htmlBody = `<p>Dear ${dynamicData.name},</p><p>We regret to inform you that your loan application could not be approved at this time${reason ? ` (Reason: ${reason})` : ''}.</p><p>Regards,<br/>Friendly Salary</p>`;
        }
        else if (action === 'sanction-sent') {
            subj = `Sanction Letter Generated${leadId ? ` - ${leadId}` : ''} - Friendly Salary`;
            plain = `Dear ${dynamicData.name},\n\nYour sanction letter has been generated and sent for your review.\n\nRegards,\nFriendly Salary Team`;
            htmlBody = `<p>Dear ${dynamicData.name},</p><p>Your sanction letter has been generated and sent for your review.</p><p><a href="${dynamicData.dashboardLink}">Review Sanction Letter</a></p><p>Regards,<br/>Friendly Salary</p>`;
        }
        await (0, email_service_1.sendEmail)({
            from: emailFrom,
            to: email,
            subject: subj,
            text: plain,
            html: htmlBody,
        });
        return res.status(200).json({ status: 'success', message: 'Notification sent successfully' });
    }
    catch (error) {
        console.error('sendStatusNotification error:', error);
        return res.status(500).json({ status: 'error', message: 'Failed to send notification', error: error?.message || String(error) });
    }
};
exports.sendStatusNotification = sendStatusNotification;
