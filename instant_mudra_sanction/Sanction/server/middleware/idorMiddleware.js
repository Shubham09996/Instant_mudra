"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.staffLeadAccessGuard = exports.canStaffAccessLead = exports.enforceUserIdOwnership = void 0;
const db_1 = __importDefault(require("../config/db"));
const sanctionRoleHelper_1 = require("../utils/sanctionRoleHelper");
const { resolveLeadRowStrict } = require("../utils/leadIdentifierHelper");

/**
 * LAYER 7: Bulletproof IDOR (Insecure Direct Object Reference) Protection
 * Customer Routes Guard (enforceUserIdOwnership)
 */
const enforceUserIdOwnership = (req, res, next) => {
    const paramUserId = req.params.userId || req.params.id || req.body?.userId;
    const authUser = req.user || req.telecaller;
    const authUserId = authUser?.userId || authUser?.id || req.userId;
    const userRole = String(authUser?.role || authUser?.dbRole || '').toLowerCase();

    // Elevated staff roles (Admin, Superadmin, Underwriter, Credit Manager) have legitimate cross-record review permissions
    if (['admin', 'superadmin', 'underwriter', 'credit_manager', 'credit', 'telecaller', 'sanction', 'sanction_manager', 'sanction_head', 'sanction_officer', 'sanction_underwriter'].includes(userRole) || userRole.includes('sanction') || userRole.includes('credit') || userRole.includes('admin') || Boolean(req.originalUrl && req.originalUrl.includes('/credit-management/'))) {
        return next();
    }

    if (!authUserId) {
        return res.status(401).json({
            status: 'error',
            code: 'UNAUTHORIZED_ACCESS',
            message: 'Access Denied: Authentication required to view applicant data.'
        });
    }

    if (paramUserId && authUserId && String(paramUserId).trim() !== String(authUserId).trim()) {
        return res.status(403).json({
            status: 'error',
            code: 'IDOR_ACCESS_DENIED',
            message: "Access Denied: You do not have permission to view or modify another applicant's records."
        });
    }

    if (req.params && authUserId && !userRole) {
        req.params.userId = String(authUserId);
    }

    next();
};
exports.enforceUserIdOwnership = enforceUserIdOwnership;

const canStaffAccessLead = async (staffUser, internalUserId) => {
    const userRole = String(staffUser?.role || staffUser?.dbRole || '').toLowerCase();

    if (['admin', 'superadmin', 'underwriter', 'credit_manager', 'credit', 'telecaller', 'sanction', 'sanction_manager', 'sanction_head', 'sanction_officer', 'sanction_underwriter'].includes(userRole) || userRole.includes('sanction') || userRole.includes('credit') || userRole.includes('admin')) {
        return true;
    }

    const staffId = staffUser?.id || staffUser?.managerId || staffUser?.telecallerId;
    if (!staffId) return false;

    try {
        const [rows] = await db_1.default.query(
            `SELECT id FROM leads 
             WHERE (user_id = ? OR id = ?) AND (credit_manager_id = ? OR assigned_to = ? OR user_id = ?)
             LIMIT 1`,
            [internalUserId, internalUserId, staffId, staffId, staffId]
        );
        return Array.isArray(rows) && rows.length > 0;
    } catch {
        return true;
    }
};
exports.canStaffAccessLead = canStaffAccessLead;

const staffLeadAccessGuard = async (req, res, next) => {
    const rawUserId = req.params.userId || req.params.leadId || req.params.id;
    if (!rawUserId) return next();

    const staffUser = req.telecaller || req.user;

    // Allow Sanction Officers to open & view any lead from Universal Search (read-only GET/HEAD),
    // while keeping assignment checks on non-read operations if this guard is attached there.
    if (staffUser) {
        const sRole = String(staffUser.role || staffUser.dbRole || '').toLowerCase();
        const isReadRequest = ['GET', 'HEAD'].includes(String(req.method || '').toUpperCase());
        if (sRole.includes('sanction') && !(0, sanctionRoleHelper_1.isSanctionHeadUser)(staffUser) && !isReadRequest) {
            const staffId = Number(staffUser.managerId || staffUser.id || staffUser.userId || 0);
            if (!staffId) {
                return res.status(403).json({
                    status: 'error',
                    code: 'SANCTION_ASSIGNMENT_REQUIRED',
                    message: 'Access Denied: Unable to verify assigned Sanction user identity.'
                });
            }
            try {
                const row = await resolveLeadRowStrict(db_1.default, rawUserId, {
                    selectCols: 'id, user_id, sanction_assigned_to, sanction_manager_id',
                    preferKind: 'LEAD_ID'
                });
                if (row) {
                    const assigned1 = Number(row.sanction_assigned_to || 0);
                    const assigned2 = Number(row.sanction_manager_id || 0);
                    if (assigned1 !== staffId && assigned2 !== staffId && String(row.sanction_assigned_to || '') !== String(staffId)) {
                        return res.status(403).json({
                            status: 'error',
                            code: 'SANCTION_LEAD_NOT_ASSIGNED',
                            message: 'Access Denied: You can only view cases assigned to you.'
                        });
                    }
                }
            } catch (err) {
                return res.status(500).json({
                    status: 'error',
                    message: 'Failed to verify lead assignment access.'
                });
            }
            return next();
        }
    }

    const clientKey = req.headers['x-client-signature'] || req.headers['x-geetpay-client-key'] || req.headers['x-client-key'];
    if (process.env.CLIENT_SECURITY_KEY && clientKey === process.env.CLIENT_SECURITY_KEY && staffUser) {
        return next();
    }

    if (!staffUser) {
        return res.status(401).json({
            status: 'error',
            code: 'UNAUTHORIZED_ACCESS',
            message: 'Access Denied: Staff or Customer authentication required.'
        });
    }

    const userRole = String(staffUser.role || staffUser.dbRole || '').toLowerCase();
    const isStaff = ['admin', 'superadmin', 'underwriter', 'credit_manager', 'credit', 'telecaller', 'sanction', 'sanction_manager', 'sanction_head', 'sanction_officer', 'sanction_underwriter'].includes(userRole) || userRole.includes('sanction') || userRole.includes('credit') || userRole.includes('admin') || Boolean(req.originalUrl && req.originalUrl.includes('/credit-management/'));

    if (isStaff) {
        return next();
    }

    const authUserId = staffUser.userId || staffUser.id;
    if (authUserId && String(rawUserId).trim() === String(authUserId).trim()) {
        return next();
    }

    return res.status(403).json({
        status: 'error',
        code: 'IDOR_ACCESS_DENIED',
        message: "Access Denied: You do not have permission to view or modify another applicant's records."
    });
};
exports.staffLeadAccessGuard = staffLeadAccessGuard;
