import express from 'express';
import jwt from 'jsonwebtoken';
import authController from '../controllers/authController.js';
import { authenticateToken, requireManagerRole } from '../middlewares/authMiddleware.js';
import { authLimiter } from '../middlewares/rateLimiters.js';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'friendly_salary_manager_jwt_secret_key_2026_secured';

// Guard for registration: requires master registration key or superadmin role
const requireRegistrationGuard = (req, res, next) => {
  const masterKey = process.env.ADMIN_REGISTRATION_KEY || 'FS-MASTER-REG-2026-KEY-friendlysalary.com';
  const providedKey = req.headers['x-admin-registration-key'];

  if (providedKey && providedKey === masterKey) {
    return next();
  }

  // Check if authenticated as superadmin / admin
  const authHeader = req.headers['authorization'];
  const token = (authHeader && authHeader.startsWith('Bearer ')) 
    ? authHeader.split(' ')[1] 
    : req.cookies?.token || req.cookies?.admin_token;

  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      if (['superadmin', 'admin', 'operations_head'].includes(decoded.role?.toLowerCase())) {
        req.manager = decoded;
        return next();
      }
    } catch {
      // Invalid token
    }
  }

  return res.status(403).json({
    success: false,
    status: 'error',
    code: 'REGISTRATION_RESTRICTED',
    message: 'Access Denied: Account creation is restricted to Superadmins or requests with a valid x-admin-registration-key.'
  });
};

// LAYER 2: Block direct browser address bar GET hits to action endpoints with 405
router.get(['/login', '/register', '/logout', '/change-password'], (req, res) => {
  return res.status(405).json({
    success: false,
    status: 'error',
    code: 'METHOD_NOT_ALLOWED',
    message: 'Method Not Allowed. Please authenticate via the application UI.'
  });
});

// Manager Login (Protected by authLimiter)
router.post('/login', authLimiter, authController.login);
router.post('/resend-otp', authLimiter, authController.resendOtp);

// Verify Session / Get Manager Profile
router.get('/me', authenticateToken, authController.getMe);
router.get('/verify', authenticateToken, authController.verifyToken);

// Change Password
router.post('/change-password', authenticateToken, authController.changePassword);

// Update Profile
router.put('/profile', authenticateToken, authController.updateProfile);

// Manager Registration (Backend / Setup provisioning - Protected by authLimiter and Registration Guard)
router.post('/register', authLimiter, requireRegistrationGuard, authController.register);

// Logout (Clears secure cookies)
router.post('/logout', authController.logout);

export default router;
