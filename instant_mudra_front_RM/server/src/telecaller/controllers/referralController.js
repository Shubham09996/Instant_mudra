"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateTelecallerReferralCode = exports.getTelecallerReferralInfo = void 0;
const db_1 = __importDefault(require("../../config/db"));
const getTelecallerReferralInfo = async (req, res) => {
    try {
        let telecallerId = req.telecaller?.id || req.telecaller?.userId || req.telecaller?.telecallerId;
        if (!telecallerId && (req.telecaller?.email || req.telecaller?.name)) {
            const [findRows] = await db_1.default.query(
                'SELECT id FROM panel_users WHERE email = ? OR name = ? LIMIT 1',
                [req.telecaller.email || '', req.telecaller.name || '']
            );
            if (findRows && findRows.length > 0) telecallerId = findRows[0].id;
        }
        if (!telecallerId) {
            res.status(401).json({ status: 'error', message: 'Unauthorized: Telecaller ID missing' });
            return;
        }
        // Get telecaller details from panel_users
        const [tcRows] = await db_1.default.query('SELECT id, name, email, referral_code FROM panel_users WHERE id = ?', [telecallerId]);
        if (!tcRows || tcRows.length === 0) {
            res.status(404).json({ status: 'error', message: 'Telecaller not found' });
            return;
        }
        const tc = tcRows[0];
        let referralCode = tc.referral_code;
        if (!referralCode || !referralCode.trim()) {
            const cleanName = (tc.name || 'TC').replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 4) || 'TC';
            referralCode = `TC-${cleanName}${tc.id}`;
            await db_1.default.query('UPDATE panel_users SET referral_code = ? WHERE id = ?', [referralCode, tc.id]).catch(() => {});
        }
        // Count statistics ONLY from leads that originated via this telecaller's referral link
        const [statsRows] = await db_1.default.query(`
            SELECT 
                COUNT(DISTINCT l.id) as totalReferred,
                COUNT(DISTINCT CASE WHEN LOWER(COALESCE(l.status, '')) = 'disbursed' THEN l.id END) as disbursedReferred,
                COUNT(DISTINCT CASE WHEN LOWER(COALESCE(l.status, '')) = 'rejected' THEN l.id END) as rejectedReferred,
                COUNT(DISTINCT CASE WHEN LOWER(COALESCE(l.status, '')) NOT IN ('disbursed', 'rejected', 'closed') THEN l.id END) as activeReferred
            FROM leads l
            WHERE (
                (l.source = 'Telecaller Referral' AND (l.assigned_to = ? OR l.assigned_to COLLATE utf8mb4_unicode_ci = ? OR l.source_reference COLLATE utf8mb4_unicode_ci = ? OR l.source_reference COLLATE utf8mb4_unicode_ci = ?))
                OR (l.source_reference IS NOT NULL AND l.source_reference != '' AND (l.source_reference COLLATE utf8mb4_unicode_ci = ? OR l.source_reference COLLATE utf8mb4_unicode_ci = ?))
                OR (l.assigned_to = ? AND l.source = 'Telecaller Referral')
            )
        `, [String(telecallerId), tc.name || '', referralCode, tc.name || '', referralCode, tc.name || '', String(telecallerId)]);
        const stats = statsRows[0] || {};
        const baseUrl = (process.env.CLIENT_URL || process.env.FRONTEND_URL || 'https://instant-mudra.onrender.com').replace(/\/+$/, '');
        const referralLink = `${baseUrl}/?ref=${referralCode}`;
        const applyLink = `${baseUrl}/apply?ref=${referralCode}`;
        res.status(200).json({
            status: 'success',
            data: {
                telecallerId: tc.id,
                name: tc.name,
                email: tc.email,
                referralCode: referralCode,
                referralLink: referralLink,
                applyLink: applyLink,
                stats: {
                    totalReferred: Number(stats.totalReferred) || 0,
                    activeReferred: Number(stats.activeReferred) || 0,
                    disbursedReferred: Number(stats.disbursedReferred) || 0,
                    rejectedReferred: Number(stats.rejectedReferred) || 0
                }
            }
        });
    }
    catch (error) {
        console.error('Error in getTelecallerReferralInfo:', error);
        res.status(500).json({ status: 'error', message: 'Failed to fetch referral information' });
    }
};
exports.getTelecallerReferralInfo = getTelecallerReferralInfo;
const updateTelecallerReferralCode = async (req, res) => {
    try {
        const telecallerId = req.telecaller?.id;
        const { customCode } = req.body;
        if (!telecallerId) {
            res.status(401).json({ status: 'error', message: 'Unauthorized' });
            return;
        }
        if (!customCode || typeof customCode !== 'string') {
            res.status(400).json({ status: 'error', message: 'Valid custom referral code is required' });
            return;
        }
        const cleanCode = customCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
        // Persist custom code to panel_users table
        await db_1.default.query('UPDATE panel_users SET referral_code = ? WHERE id = ?', [cleanCode, telecallerId]);
        const baseUrl = (process.env.CLIENT_URL || process.env.FRONTEND_URL || 'https://instant-mudra.onrender.com').replace(/\/+$/, '');
        const referralLink = `${baseUrl}/?ref=${cleanCode}`;
        const applyLink = `${baseUrl}/apply?ref=${cleanCode}`;
        res.status(200).json({
            status: 'success',
            message: 'Referral code updated successfully',
            data: {
                referralCode: cleanCode,
                referralLink: referralLink,
                applyLink: applyLink
            }
        });
    }
    catch (error) {
        console.error('Error in updateTelecallerReferralCode:', error);
        res.status(500).json({ status: 'error', message: 'Failed to update referral code' });
    }
};
exports.updateTelecallerReferralCode = updateTelecallerReferralCode;
