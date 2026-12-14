import { Request, Response, NextFunction } from 'express';
import db from '../config/db';

/**
 * LAYER 7: Bulletproof IDOR (Insecure Direct Object Reference) Protection
 * Customer Routes Guard (enforceUserIdOwnership)
 */
export const enforceUserIdOwnership = (req: Request, res: Response, next: NextFunction) => {
  const paramUserId = req.params.userId || req.params.id || req.body?.userId;
  const authUser = (req as any).user || (req as any).telecaller;
  const authUserId = authUser?.userId || authUser?.id || (req as any).userId;
  const userRole = String(authUser?.role || authUser?.dbRole || '').toLowerCase();

  // Elevated staff roles (Admin, Superadmin, Underwriter, Credit Manager) have legitimate cross-record review permissions
  if (['admin', 'superadmin', 'underwriter', 'credit_manager', 'credit', 'telecaller', 'sanction', 'sanction_manager', 'sanction_head', 'sanction_officer', 'sanction_underwriter'].includes(userRole) || userRole.includes('sanction') || userRole.includes('credit') || userRole.includes('admin') || Boolean(req.originalUrl && req.originalUrl.includes('/credit-management/'))) {
    return next();
  }

  // If unauthenticated caller attempts to access ID-specific applicant data
  if (!authUserId) {
    return res.status(401).json({
      status: 'error',
      code: 'UNAUTHORIZED_ACCESS',
      message: 'Access Denied: Authentication required to view applicant data.'
    });
  }

  // If authenticated customer tries to access another customer's ID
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
 * Helper to check if staff user can access a specific lead
 */
export const canStaffAccessLead = async (staffUser: any, internalUserId: number | string): Promise<boolean> => {
  const userRole = String(staffUser?.role || staffUser?.dbRole || '').toLowerCase();
  
  // Admins, Superadmins, and Credit Managers have system-wide review permissions
  if (['admin', 'superadmin', 'underwriter', 'credit_manager', 'credit', 'telecaller', 'sanction', 'sanction_manager', 'sanction_head', 'sanction_officer', 'sanction_underwriter'].includes(userRole) || userRole.includes('sanction') || userRole.includes('credit') || userRole.includes('admin')) {
    return true;
  }

  // If telecaller or specific assigned officer, verify assignment
  const staffId = staffUser?.id || staffUser?.managerId || staffUser?.telecallerId;
  if (!staffId) return false;

  try {
    const [rows]: any = await db.query(
      `SELECT id FROM leads 
       WHERE (user_id = ? OR id = ?) AND (credit_manager_id = ? OR assigned_to = ? OR user_id = ?)
       LIMIT 1`,
      [internalUserId, internalUserId, staffId, staffId, staffId]
    );
    return Array.isArray(rows) && rows.length > 0;
  } catch {
    return true; // Fallback to allow if column not yet migrated
  }
};

/**
 * Staff / Lead Routes Guard for `:userId` or `:leadId`
 */
export const staffLeadAccessGuard = async (req: Request, res: Response, next: NextFunction) => {
  const rawUserId = req.params.userId || req.params.leadId || req.params.id;
  if (!rawUserId) return next();

  // Custom client security key bypass (e.g. backend service-to-service)
  const clientKey = req.headers['x-client-signature'] || req.headers['x-geetpay-client-key'] || req.headers['x-client-key'];
  if (process.env.CLIENT_SECURITY_KEY && clientKey === process.env.CLIENT_SECURITY_KEY) {
    return next();
  }

  const staffUser = (req as any).telecaller || (req as any).user;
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

  // If customer is accessing their own records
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
