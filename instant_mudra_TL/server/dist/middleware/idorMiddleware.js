"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.staffLeadAccessGuard = exports.canStaffAccessLead = exports.enforceUserIdOwnership = void 0;
const db_1 = __importDefault(require("../config/db"));
/**
 * Layer 7: Enforce User ID Ownership (Customer IDOR Protection)
 */
const enforceUserIdOwnership = (req, res, next) => {
    const paramUserId = req.params.userId || req.params.id || req.query.userId;
    const authUser = req.user || req.telecaller;
    const authUserId = authUser?.userId || authUser?.id || req.userId;
    // If not authenticated, require auth
    if (!authUser && !authUserId) {
        res.status(401).json({
            status: 'error',
            code: 'AUTH_REQUIRED',
            message: 'Authentication required to access applicant records.'
        });
        return;
    }
    const userRole = String(authUser?.role || '').toLowerCase();
    // Elevated staff roles (Admin, Superadmin, Underwriter, Credit Manager, TL) have legitimate cross-record review permissions
    if (['admin', 'superadmin', 'underwriter', 'credit_manager', 'tl', 'team_leader'].includes(userRole)) {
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
 * Check if a staff member (telecaller) is permitted to access a specific lead/user record
 */
const canStaffAccessLead = async (staffUser, internalUserId) => {
    if (!staffUser)
        return false;
    const role = String(staffUser?.role || '').toLowerCase();
    // If the user IS the applicant/customer accessing their own account
    const authUserId = staffUser.userId || staffUser.id;
    if (authUserId && String(authUserId).trim() === String(internalUserId).trim()) {
        return true;
    }
    // Admin, Superadmin, and Team Leaders have global oversight
    if (['admin', 'superadmin', 'tl', 'team_leader', 'underwriter', 'credit_manager'].includes(role)) {
        return true;
    }
    // Individual telecallers are strictly restricted to leads assigned to them
    if (role === 'telecaller' || role === 'staff') {
        try {
            const [rows] = await db_1.default.query('SELECT telecaller_id FROM users WHERE id = ?', [internalUserId]);
            if (rows.length === 0)
                return false;
            return Number(rows[0].telecaller_id) === Number(staffUser.id);
        }
        catch {
            return false;
        }
    }
    return false;
};
exports.canStaffAccessLead = canStaffAccessLead;
/**
 * Middleware for staff routes referencing :userId or :leadId
 */
const staffLeadAccessGuard = async (req, res, next) => {
    const targetId = req.params.userId || req.params.leadId || req.params.id;
    if (!targetId)
        return next();
    const staffUser = req.user || req.telecaller;
    if (staffUser) {
        const hasAccess = await (0, exports.canStaffAccessLead)(staffUser, targetId);
        if (!hasAccess) {
            res.status(403).json({
                status: 'error',
                code: 'FORBIDDEN_LEAD_ACCESS',
                message: 'Access Denied: This lead is assigned to another officer.'
            });
            return;
        }
    }
    next();
};
exports.staffLeadAccessGuard = staffLeadAccessGuard;
