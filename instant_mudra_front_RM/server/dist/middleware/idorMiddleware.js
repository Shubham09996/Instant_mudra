"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.enforceUserIdOwnership = void 0;
exports.canStaffAccessLead = canStaffAccessLead;
const db_1 = __importDefault(require("../config/db"));
/**
 * Customer Routes Guard: Enforce User ID Ownership to prevent IDOR attacks
 */
const enforceUserIdOwnership = (req, res, next) => {
    const paramUserId = req.params.userId || req.params.id;
    const authUserId = req.user?.userId || req.user?.id || req.userId;
    const userRole = String(req.user?.role || '').toLowerCase();
    // Elevated staff roles (Admin, Underwriter, Credit Manager, FCU) have legitimate cross-record review permissions
    if (['admin', 'superadmin', 'underwriter', 'credit_manager', 'credit', 'fcu', 'fcu_officer', 'operations', 'collection'].includes(userRole)) {
        return next();
    }
    if (paramUserId && authUserId && String(paramUserId).trim() !== String(authUserId).trim()) {
        res.status(403).json({
            status: 'error',
            code: 'IDOR_ACCESS_DENIED',
            message: "Access Denied: You do not have permission to view or modify another applicant's records."
        });
        return;
    }
    // Force req.params.userId to authenticated authUserId for standard customer requests
    if (req.params && authUserId && !userRole) {
        req.params.userId = String(authUserId);
    }
    next();
};
exports.enforceUserIdOwnership = enforceUserIdOwnership;
/**
 * Staff / Lead Routes Guard: Check if staff officer is assigned or permitted to access a given lead
 */
async function canStaffAccessLead(staffUser, rawLeadOrUserId) {
    if (!staffUser)
        return false;
    const role = String(staffUser?.role || staffUser?.role_name || '').trim().toUpperCase();
    // Cross-department / executive oversight roles (Credit, Sanction, FCU, Accounts, Collection, Operations, Admin)
    const crossLeadRoles = [
        'ADMIN',
        'SUPERADMIN',
        'SUPER_ADMIN',
        'UNDERWRITER',
        'CREDIT_MANAGER',
        'CREDIT',
        'SANCTION',
        'SANCTION_MANAGER',
        'FCU',
        'FCU_OFFICER',
        'OPERATIONS',
        'ACCOUNT',
        'ACCOUNT_MANAGER',
        'COLLECTION',
        'COLLECTION_TEAM',
        'COLLECTION_MANAGER',
    ];
    if (crossLeadRoles.includes(role)) {
        return true;
    }
    // Resolve target lead strictly by lead ID / lead_number / user_id (preferring exact lead match over user_id collision)
    try {
        const rawStr = String(rawLeadOrUserId || '').trim();
        if (!rawStr)
            return false;
        const digitsMatch = rawStr.match(/^(?:GP-LEAD-|FL-LEAD-|LEAD-|APP-)?(\d+)$/i);
        const numId = digitsMatch && digitsMatch[1] ? parseInt(digitsMatch[1], 10) : null;
        const [rows] = await db_1.default.query(`SELECT id, user_id, assigned_to, team_leader_id, branch_id, branch_manager_id, source, source_reference, status
       FROM leads
       WHERE lead_number = ? OR lead_reference_no = ? OR application_no = ?
         ${numId ? 'OR id = ? OR user_id = ?' : ''}
       ORDER BY (lead_number = ?) DESC
         ${numId ? ', (id = ?) DESC' : ''}, id DESC
       LIMIT 1`, numId ? [rawStr, rawStr, rawStr, numId, numId, rawStr, numId] : [rawStr, rawStr, rawStr, rawStr]);
        if (!rows || rows.length === 0) {
            // No lead row exists yet for a pure customer user_id: allow initial setup only for admin/TL/BM
            return ['TEAM_LEADER', 'TL', 'BRANCH_MANAGER', 'BM'].includes(role);
        }
        const lead = rows[0];
        const assignedTo = String(lead.assigned_to || '').trim();
        const assignedLower = assignedTo.toLowerCase();
        const isUnassigned = !assignedTo || assignedTo === '0' || assignedLower === 'unassigned';
        const staffId = String(staffUser?.id || staffUser?.userId || '').trim();
        const staffNameLower = String(staffUser?.name || '').trim().toLowerCase();
        const isDirectAssignee = Boolean(!isUnassigned &&
            ((staffId && assignedTo === staffId) || (staffNameLower && assignedLower === staffNameLower)));
        if (role === 'TEAM_LEADER' || role === 'TL') {
            if (isUnassigned || isDirectAssignee)
                return true;
            if (staffId && String(lead.team_leader_id || '').trim() === staffId)
                return true;
            if (staffId && assignedTo) {
                const [tlCheck] = await db_1.default.query(`SELECT id FROM panel_users WHERE (id = ? OR LOWER(TRIM(name)) = ?) AND team_leader_id = ? LIMIT 1`, [assignedTo, assignedLower, staffId]);
                if (Array.isArray(tlCheck) && tlCheck.length > 0)
                    return true;
            }
            return false;
        }
        if (role === 'BRANCH_MANAGER' || role === 'BM') {
            if (isDirectAssignee)
                return true;
            if (staffId && String(lead.branch_manager_id || '').trim() === staffId)
                return true;
            if (staffUser?.branch_id && lead.branch_id && String(lead.branch_id) === String(staffUser.branch_id))
                return true;
            return false;
        }
        // Strict isolation for TELECALLER / TELLECALLER / RM / STAFF: only own assigned leads
        if (isDirectAssignee) {
            return true;
        }
        if (isUnassigned && staffNameLower && String(lead.source || '') === 'Telecaller Referral' && String(lead.source_reference || '').trim().toLowerCase() === staffNameLower) {
            return true;
        }
        return false;
    }
    catch (err) {
        console.error('[canStaffAccessLead] Error checking lead assignment:', err);
        return false;
    }
}
