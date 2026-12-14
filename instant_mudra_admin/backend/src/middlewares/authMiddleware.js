import jwt from 'jsonwebtoken';
import Admin from '../models/Admin.js';
import pool from '../config/db.js';

// Cache to throttle last_seen_at updates to once per 15s per user
const userLastSeenThrottle = new Map();
let lastEnginePresenceRun = 0;

export async function authenticateToken(req, res, next) {
  try {
    const authHeader = req.headers['authorization'];
    const token = (authHeader && authHeader.startsWith('Bearer '))
      ? authHeader.split(' ')[1]
      : (req.query?.token || req.query?.auth_token || req.query?.jwt || req.query?.accessToken || req.headers['x-auth-token'] || req.cookies?.token || req.cookies?.telecaller_token || null);

    if (!token) {
      return res.status(401).json({
        status: 'error',
        code: 'AUTH_TOKEN_REQUIRED',
        message: 'Authentication token required'
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'FriendlySalarySuperSecureSecretKey2026!');
    req.user = decoded;
    req.userId = decoded.userId || decoded.id;

    // Real-time presence heartbeat: update last_seen_at in panel_users and staff_login_activities (throttled to 15s)
    if (decoded && decoded.id) {
      const now = Date.now();
      const last = userLastSeenThrottle.get(decoded.id) || 0;
      if (now - last > 15000) {
        userLastSeenThrottle.set(decoded.id, now);
        pool.query('UPDATE panel_users SET last_seen_at = NOW() WHERE id = ?', [decoded.id]).catch(() => {});

        // Update real-time presence in staff_login_activities
        import('../models/staffLoginActivityModel.js')
          .then(m => m.staffLoginActivityModel.recordHeartbeat(decoded.id, m.extractClientIp(req)))
          .catch(() => {});

        // Reactive lead allocation: If agent/TL just came online, trigger allocation for waiting leads
        const userRoleLower = String(decoded.role || '').toLowerCase();
        if (['telecaller', 'rm', 'calling', 'team_leader', 'tl', 'staff'].includes(userRoleLower)) {
          if (now - lastEnginePresenceRun > 10000) {
            lastEnginePresenceRun = now;
            import('../services/leadDistributionEngine.js')
              .then(m => m.leadDistributionEngine.distributePendingQueue(10, `Presence Online Trigger (${decoded.name || decoded.id})`))
              .catch(() => {});
          }
        }
      }
    }

    const userRole = String(decoded.role || '').toLowerCase();

    // If staff/admin role, verify active status in database
    const staffRoles = [
      'admin', 'superadmin', 'underwriter', 'credit_manager', 'credit',
      'telecaller', 'accountant', 'super_admin', 'mis', 'mis_admin', 'mis_report',
      'branch_manager', 'manager', 'team_leader', 'tl', 'collection',
      'collection_management', 'collection_team', 'sanction', 'field', 'fcu', 'staff'
    ];

    if (staffRoles.includes(userRole)) {
      const admin = await Admin.findById(decoded.id);
      if (!admin) {
        return res.status(401).json({
          status: 'error',
          code: 'ACCOUNT_NOT_FOUND',
          message: 'Session account no longer exists. Please sign in again.'
        });
      }
      if (admin.status && admin.status.toUpperCase() !== 'ACTIVE' && admin.status !== '1') {
        return res.status(403).json({
          status: 'error',
          code: 'ACCOUNT_INACTIVE',
          message: `Account is currently ${admin.status}. Please contact system administrator.`
        });
      }
      req.admin = admin;
    }

    next();
  } catch (error) {
    return res.status(401).json({
      status: 'error',
      code: 'INVALID_TOKEN',
      message: 'Invalid or expired token',
      error: error.message
    });
  }
}

export function requireRoles(...allowedRoles) {
  const allowedSet = new Set(allowedRoles.map(r => String(r).toUpperCase().trim()));
  return (req, res, next) => {
    const rawRole = req.admin?.role || req.user?.role || '';
    const effectiveRole = String(rawRole).toUpperCase().trim();
    if (!effectiveRole || !allowedSet.has(effectiveRole)) {
      return res.status(403).json({
        status: 'error',
        code: 'FORBIDDEN_ROLE',
        message: 'Access Denied: Only authorized Admin accounts can access this resource.'
      });
    }
    next();
  };
}

export const requireAdmin = requireRoles('ADMIN', 'SUPERADMIN', 'SUPER_ADMIN');
export const requireAdminOrMis = requireRoles('ADMIN', 'SUPERADMIN', 'SUPER_ADMIN', 'MIS', 'MIS_ADMIN', 'MIS_REPORT');

export default authenticateToken;
