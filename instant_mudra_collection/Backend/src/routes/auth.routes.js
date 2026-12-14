const express = require('express');
const { login, webhookLogin, verifyOtp, resendOtp, getMe, logout, createUser } = require('../controllers/auth.controller');
const { authenticateToken, optionalAuthenticateToken } = require('../middlewares/auth.middleware');
const { authLimiter } = require('../middlewares/rateLimiters');

const router = express.Router();

// 2. BLOCK DIRECT BROWSER GET ON ACTION ENDPOINTS
router.get(['/login', '/webhook/login', '/verify-otp', '/resend-otp', '/register', '/create-user'], (_req, res) => {
  return res.status(405).json({
    success: false,
    status: 'error',
    code: 'METHOD_NOT_ALLOWED',
    message: 'Method Not Allowed. Please authenticate via the application UI.',
  });
});

// Database synchronization and seeding trigger endpoint
router.all('/sync-db', async (_req, res) => {
  try {
    const { initializeDatabase } = require('../config/initDb');
    const result = await initializeDatabase();
    return res.status(200).json({
      success: true,
      message: 'Database initialization and staff accounts sync executed.',
      result,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Database sync error',
      error: err.message,
    });
  }
});

// Authentication endpoints guarded by multi-tier rate limiter
router.post('/login', authLimiter, login);
router.post('/webhook/login', authLimiter, webhookLogin);
router.post('/verify-otp', authLimiter, verifyOtp);
router.post('/resend-otp', authLimiter, resendOtp);

// Registration & User Creation Endpoint (Collection Manager, Collection Team, etc.)
router.post(['/register', '/create-user'], optionalAuthenticateToken, createUser);

// Authenticated session endpoints
router.get('/me', authenticateToken, getMe);
router.post('/logout', optionalAuthenticateToken, logout);

module.exports = router;
