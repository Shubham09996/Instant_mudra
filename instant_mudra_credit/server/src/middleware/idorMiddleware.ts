import { Request, Response, NextFunction } from 'express';

const ELEVATED_ROLES = [
  'admin',
  'superadmin',
  'underwriter',
  'credit_manager',
  'credit officer',
  'credit analyst',
  'credit reviewer',
  'telecaller',
  'operations',
  'collection',
  'dsa',
];

/**
 * Bulletproof Insecure Direct Object Reference (IDOR) Protection.
 * Ensures customers cannot view, query, or mutate another applicant's record.
 */
export const enforceUserIdOwnership = (req: Request, res: Response, next: NextFunction): void => {
  const paramUserId = req.params.userId || req.params.id;
  const userObj = (req as any).user || (req as any).staffUser || {};
  const authUserId = userObj.userId || userObj.id || (req as any).userId;
  const userRole = String(userObj.role || userObj.dbRole || '').toLowerCase();

  // Elevated staff roles have legitimate cross-record review permissions across all leads
  if (ELEVATED_ROLES.some((role) => userRole.includes(role))) {
    return next();
  }

  // If applicant is querying or modifying a specific user ID/lead ID:
  if (paramUserId && authUserId && String(paramUserId).trim() !== String(authUserId).trim()) {
    res.status(403).json({
      status: 'error',
      code: 'IDOR_ACCESS_DENIED',
      message: "Access Denied: You do not have permission to view or modify another applicant's records.",
    });
    return;
  }

  // If customer has no specific role specified or role is 'customer', bind params to authenticated authUserId
  if (req.params && authUserId && (!userRole || userRole === 'customer' || userRole === 'user')) {
    if (req.params.userId) req.params.userId = String(authUserId);
    if (req.params.id && !paramUserId) req.params.id = String(authUserId);
  }

  next();
};

/**
 * Staff / Lead Access Validator
 * Ensures staff members have active authorization before accessing leads.
 */
export const staffLeadAccessGuard = (req: Request, res: Response, next: NextFunction): void => {
  const staffUser = (req as any).staffUser || (req as any).user;
  if (!staffUser) {
    res.status(401).json({
      status: 'error',
      code: 'UNAUTHENTICATED_STAFF',
      message: 'Staff authentication required.',
    });
    return;
  }

  const role = String(staffUser.role || staffUser.dbRole || '').toLowerCase();
  const hasAccess = ELEVATED_ROLES.some((r) => role.includes(r));
  if (!hasAccess) {
    res.status(403).json({
      status: 'error',
      code: 'FORBIDDEN_LEAD_ACCESS',
      message: 'Access Denied: You do not have permission to access lead records.',
    });
    return;
  }

  next();
};
