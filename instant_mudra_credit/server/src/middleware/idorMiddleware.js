const ELEVATED_ROLES = [
    'admin',
    'superadmin',
    'underwriter',
    'credit',
    'credit_manager',
    'credit officer',
    'sanction',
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
export const enforceUserIdOwnership = (req, res, next) => {
    const paramUserId = req.params.userId || req.params.id;
    const userObj = req.user || req.staffUser || {};
    const authUserId = userObj.userId || userObj.id || req.userId;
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
        if (req.params.userId)
            req.params.userId = String(authUserId);
        if (req.params.id && !paramUserId)
            req.params.id = String(authUserId);
    }
    next();
};
/**
 * Staff / Lead Access Validator
 * Ensures staff members have active authorization before accessing leads.
 */
export const staffLeadAccessGuard = (req, res, next) => {
    const staffUser = req.staffUser || req.user;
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
