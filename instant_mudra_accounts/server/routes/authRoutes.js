const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { verifyAuthToken } = require('../middleware/auth');

// Register endpoint (usable via Postman / backend API)
router.post('/register', authController.register);

// Login endpoint (Step 1 credentials check & Step 2 OTP verification)
router.post('/login', authController.login);

// Step 2: Explicit 2FA OTP verification endpoint
router.post('/verify-otp', authController.verifyOtp);

// Step 3: Resend 2FA OTP code endpoint
router.post('/resend-otp', authController.resendOtp);

// Current user profile
router.get('/me', verifyAuthToken, authController.getMe);

// Heartbeat endpoint for active presence detection
router.post('/heartbeat', verifyAuthToken, authController.heartbeat);

module.exports = router;
