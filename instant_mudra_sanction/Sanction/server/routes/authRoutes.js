"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const authController_1 = require("../controllers/authController");
const rateLimiters_1 = require("../middleware/rateLimiters");
const csrfMiddleware_1 = require("../middleware/csrfMiddleware");

const router = (0, express_1.Router)();

// Apply auth rate limiter (25 requests per 15 mins) on OTP authentication
router.post('/send-otp', rateLimiters_1.authLimiter, authController_1.sendOtp);
router.post('/verify-otp', rateLimiters_1.authLimiter, authController_1.verifyOtp);
router.post('/send-status-otp', rateLimiters_1.authLimiter, authController_1.sendStatusOtp);
router.post('/verify-status-otp', rateLimiters_1.authLimiter, authController_1.verifyStatusOtp);

// LAYER 8: Standard logout endpoint clearing session cookie with matching options
router.all('/logout', (req, res) => {
    const cookieOpts = (0, csrfMiddleware_1.getSecureCookieOptions)();
    res.clearCookie('token', cookieOpts);
    res.clearCookie('credit_token', cookieOpts);
    res.clearCookie('telecaller_token', cookieOpts);
    return res.status(200).json({ status: 'success', message: 'Logged out successfully' });
});

exports.default = router;
