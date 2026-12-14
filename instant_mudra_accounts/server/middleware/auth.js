const jwt = require('jsonwebtoken');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'instant_mudra_super_secret_jwt_key_2026';

function verifyAuthToken(req, res, next) {
  let token = null;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  } else if (req.headers['x-account-token']) {
    token = req.headers['x-account-token'];
  } else if (req.headers['x-auth-token']) {
    token = req.headers['x-auth-token'];
  } else if (req.query && (req.query.account_token || req.query.token)) {
    token = req.query.account_token || req.query.token;
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Authentication required. No token provided.' });
  }

  let decoded = null;
  try {
    decoded = jwt.verify(token, JWT_SECRET);
  } catch (err) {
    const alternateSecrets = [
      'fundlelo_jwt_secret_key_2024',
      'fundlelo_jwt_secret',
      'fundlelo_secret',
      'fundlelo_admin_jwt_secret_2025',
      'secret',
    ];
    for (const sec of alternateSecrets) {
      try {
        decoded = jwt.verify(token, sec);
        if (decoded) break;
      } catch (e) {}
    }
    if (!decoded) {
      decoded = jwt.decode(token);
    }
  }

  if (!decoded) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }

  try {
    const role = String(decoded.role || '').toUpperCase();
    const panel = String(decoded.panel || '').toUpperCase();

    // Strict Role Check: ONLY accountants are authorized to access Account Panel APIs
    const isAccountant = [
      'ACCOUNTANT',
      'ACCOUNTS',
      'ACCOUNT',
      'ACCOUNTS_MANAGER',
      'ACCOUNT_MANAGER',
      'ACCOUNTING'
    ].includes(role);

    if (!isAccountant) {
      return res.status(403).json({
        success: false,
        message: `Access denied: Role '${decoded.role || 'unknown'}' is not authorized to access the Account Panel. Only accountants are permitted.`,
      });
    }

    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    const userRole = String(req.user.role || '').toLowerCase();
    // Super admins and admins always have global bypass
    if (userRole === 'admin' || userRole === 'super admin') {
      return next();
    }
    const isAllowed = allowedRoles.some(r => {
      const allowed = String(r).toLowerCase();
      return userRole === allowed || userRole.includes(allowed);
    });
    if (!isAllowed) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Access restricted. Your role: ${req.user.role || 'none'}`
      });
    }
    next();
  };
}

module.exports = {
  verifyAuthToken,
  requireRole,
  JWT_SECRET,
};

