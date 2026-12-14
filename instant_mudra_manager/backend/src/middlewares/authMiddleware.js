import jwt from 'jsonwebtoken';
import Manager from '../models/Manager.js';

const JWT_SECRET = process.env.JWT_SECRET || 'friendly_salary_manager_jwt_secret_key_2026_secured';

export async function authenticateToken(req, res, next) {
  try {
    const authHeader = req.headers['authorization'];
    let token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

    // Query parameter token fallback (essential for <img>, <video>, <audio>, <iframe> previews)
    if (!token && req.query && (req.query.token || req.query.t)) {
      token = req.query.token || req.query.t;
    }

    // Cookie fallback
    if (!token && req.cookies) {
      token = req.cookies.friendly_salary_manager_token || req.cookies.token || req.cookies.manager_token;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        status: 'error',
        code: 'UNAUTHORIZED_ACCESS',
        message: 'Access Denied: Authentication token required to access this resource. Direct URL access is prohibited.'
      });
    }

    let decoded = null;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (verifyErr) {
      // Fallback verification against Admin secret if an Admin/SuperAdmin token was passed
      try {
        decoded = jwt.verify(token, 'FriendlySalarySuperSecureSecretKey2026!');
      } catch {
        throw verifyErr;
      }
    }
    
    let manager = null;
    try {
      manager = await Manager.findById(decoded.id);
    } catch (e) {
      // If table lookup has an issue, fallback to decoded JWT data
    }

    if (manager && manager.status && manager.status.toUpperCase() !== 'ACTIVE') {
      return res.status(403).json({
        success: false,
        status: 'error',
        message: `Manager account is ${manager.status}. Please contact system administrator.`
      });
    }

    const effectiveUser = manager || {
      id: decoded.id,
      userId: decoded.id,
      email: decoded.email,
      name: decoded.name || 'Branch Manager',
      role: decoded.role || 'BRANCH_MANAGER',
      branch_id: decoded.branch_id || null,
      branch_name: decoded.branch_name || null,
      branch_code: decoded.branch_code || null
    };

    // Attach manager context & branch hierarchy to request
    req.manager = effectiveUser;
    req.admin = effectiveUser;
    req.user = effectiveUser;
    req.userId = effectiveUser.id;
    req.branchId = effectiveUser.branch_id ? Number(effectiveUser.branch_id) : (decoded.branch_id ? Number(decoded.branch_id) : null);
    req.isAuthenticated = true;

    // Strict Branch Isolation Enforcer:
    // If the authenticated user is a BRANCH_MANAGER or MANAGER, lock the branch scope so they can NEVER access or query another branch
    const roleUpper = String(effectiveUser.role || '').toUpperCase();
    if (['BRANCH_MANAGER', 'MANAGER'].includes(roleUpper) && req.branchId) {
      req.query = req.query || {};
      req.query.branch_id = req.branchId;
      if (req.body && typeof req.body === 'object') {
        req.body.branch_id = req.branchId;
      }
    }
    
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      status: 'error',
      code: 'UNAUTHORIZED_ACCESS',
      message: 'Access Denied: Authentication token required to access this resource. Direct URL access is prohibited.',
      detail: error.message
    });
  }
}

/**
 * Middleware ensuring user has explicit manager or admin privileges
 */
export function requireManagerRole(req, res, next) {
  const role = (req.manager?.role || req.admin?.role || '').toLowerCase();
  const allowedRoles = ['branch_manager', 'manager', 'operations_manager', 'superadmin', 'admin', 'operations_head'];

  if (!allowedRoles.includes(role)) {
    return res.status(403).json({
      success: false,
      message: 'Access Denied: This portal is strictly restricted to Branch Managers.'
    });
  }
  next();
}

export default {
  authenticateToken,
  requireManagerRole
};
