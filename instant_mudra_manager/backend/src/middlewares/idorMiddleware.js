import userModel from '../models/userModel.js';
import pool from '../config/db.js';

/**
 * Customer Routes Guard (enforceUserIdOwnership)
 * Defends against Insecure Direct Object Reference (IDOR) attacks.
 */
export const enforceUserIdOwnership = (req, res, next) => {
  const paramUserId = req.params.userId || req.params.id;
  const authUserId = req.user?.userId || req.user?.id || req.userId || req.manager?.id;
  const userRole = String(req.user?.role || req.manager?.role || '').toLowerCase();

  // Elevated staff roles have legitimate cross-record review permissions
  if (['admin', 'superadmin', 'branch_manager', 'manager', 'operations_manager', 'underwriter', 'credit_manager'].includes(userRole)) {
    return next();
  }

  if (paramUserId && authUserId && String(paramUserId).trim() !== String(authUserId).trim()) {
    return res.status(403).json({
      status: 'error',
      code: 'IDOR_ACCESS_DENIED',
      message: "Access Denied: You do not have permission to view or modify another applicant's records."
    });
  }

  // Force req.params.userId to authenticated authUserId for standard customer requests
  if (req.params && authUserId && !userRole) {
    req.params.userId = String(authUserId);
  }

  next();
};

/**
 * Check if a staff member / telecaller / branch manager has access to a specific lead
 */
export async function canStaffAccessLead(staffUser, internalUserId) {
  if (!staffUser) return false;
  const role = String(staffUser.role || '').toLowerCase();

  // Strict Branch Isolation for Branch Managers
  if (['branch_manager', 'manager'].includes(role) && staffUser.branch_id) {
    try {
      const bId = Number(staffUser.branch_id);
      const [bCheck] = await pool.query(
        'SELECT 1 FROM leads WHERE (user_id = ? OR id = ?) AND branch_id = ? LIMIT 1',
        [internalUserId, internalUserId, bId]
      );
      if (!bCheck || bCheck.length === 0) {
        return false; // Deny access: Lead belongs to another branch!
      }
      return true;
    } catch (err) {
      console.warn('[canStaffAccessLead branch check error]:', err.message);
      return false;
    }
  }

  // Elevated managerial roles have global access
  if (['admin', 'superadmin', 'operations_manager', 'operations_head'].includes(role)) {
    return true;
  }

  // Telecallers can only access leads assigned to them or unassigned
  try {
    const [rows] = await pool.query(
      'SELECT id, telecaller_id FROM users WHERE id = ? LIMIT 1',
      [internalUserId]
    );
    if (!rows || rows.length === 0) return true; // not found handled elsewhere
    const lead = rows[0];
    if (!lead.telecaller_id) return true; // unassigned leads can be claimed
    return String(lead.telecaller_id) === String(staffUser.id);
  } catch (err) {
    console.warn('[canStaffAccessLead error]:', err);
    return true;
  }
}

/**
 * Staff / Lead Routes Guard (router.param('userId'))
 */
export const handleUserIdParam = async (req, res, next, rawUserId) => {
  try {
    const internalUserId = await userModel.getInternalUserId(rawUserId);
    if (!internalUserId) {
      return res.status(404).json({ status: 'error', message: 'Lead / User not found' });
    }

    const staffUser = req.telecaller || req.user || req.manager;
    if (staffUser) {
      const hasAccess = await canStaffAccessLead(staffUser, internalUserId);
      if (!hasAccess) {
        return res.status(403).json({
          status: 'error',
          code: 'FORBIDDEN_LEAD_ACCESS',
          message: 'Access Denied: This lead is assigned to another officer.'
        });
      }
    }

    req.internalUserId = internalUserId;
    next();
  } catch (err) {
    next(err);
  }
};

export default {
  enforceUserIdOwnership,
  canStaffAccessLead,
  handleUserIdParam
};
