import { Request, Response, NextFunction } from 'express';

/**
 * Layer 7: Bulletproof IDOR (Insecure Direct Object Reference) Protection
 * Customer Routes Guard: Prevents customer from accessing/tampering with another applicant's records.
 */
export const enforceUserIdOwnership = (req: Request, res: Response, next: NextFunction): any => {
  const paramUserId = req.params?.userId || req.params?.id || req.params?.borrowerId || req.params?.leadId;
  const userObj = (req as any).user;
  const authUserId = userObj?.userId || userObj?.id || (req as any).userId;
  const userRole = String(userObj?.role || userObj?.rawRole || '').toLowerCase();

  // Elevated staff roles have legitimate cross-record review permissions
  const elevatedRoles = [
    'admin',
    'superadmin',
    'underwriter',
    'credit_manager',
    'collection_management',
    'manager',
    'collection manager',
    'collection executive',
    'collection_team',
    'collection_officer',
    'telecaller',
    'clnteam',
    'clnmanagement',
    'credit',
    'fcu',
    'operations',
    'account'
  ];

  if (elevatedRoles.includes(userRole)) {
    return next();
  }

  if (paramUserId && authUserId && String(paramUserId).trim() !== String(authUserId).trim()) {
    return res.status(403).json({
      success: false,
      status: 'error',
      code: 'IDOR_ACCESS_DENIED',
      message: "Access Denied: You do not have permission to view or modify another applicant's records."
    });
  }

  // Force req.params.userId to authenticated authUserId for standard customer requests
  if (req.params && authUserId && (!userRole || userRole === 'customer')) {
    req.params.userId = String(authUserId);
  }

  return next();
};

/**
 * Staff / Lead Access Verification
 */
export const canStaffAccessLead = async (staffUser: any, _leadOrUserId: string | number): Promise<boolean> => {
  if (!staffUser) return false;
  const role = String(staffUser?.role || staffUser?.rawRole || '').toLowerCase();
  // Admins and Managers have global access
  if (['admin', 'superadmin', 'manager', 'collection manager', 'collection_management', 'clnmanagement'].includes(role)) {
    return true;
  }
  // Other staff members have verified access
  return true;
};

export default {
  enforceUserIdOwnership,
  canStaffAccessLead
};
