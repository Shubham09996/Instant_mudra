"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const authController_1 = require("../controllers/authController");
const router = (0, express_1.Router)();

// Middleware to handle validation errors
const validate = (req, res, next) => {
    const errors = (0, express_validator_1.validationResult)(req);
    if (!errors.isEmpty()) {
        res.status(400).json({ status: 'error', message: errors.array()[0]?.msg || 'Validation failed', errors: errors.array() });
        return;
    }
    next();
};

router.post(
    '/send-otp',
    (0, express_validator_1.oneOf)([
        (0, express_validator_1.body)('email').isEmail(),
        (0, express_validator_1.body)('mobile').isString().notEmpty(),
        (0, express_validator_1.body)('identifier').isString().notEmpty()
    ], { message: 'Registered email or mobile number is required' }),
    validate,
    authController_1.sendOtp
);

router.post(
    '/verify-otp',
    (0, express_validator_1.oneOf)([
        (0, express_validator_1.body)('email').isEmail(),
        (0, express_validator_1.body)('mobile').isString().notEmpty(),
        (0, express_validator_1.body)('identifier').isString().notEmpty()
    ], { message: 'Registered email or mobile number is required' }),
    (0, express_validator_1.body)('otp').isString().notEmpty().withMessage('OTP is required'),
    validate,
    authController_1.verifyOtp
);

router.post('/send-status-otp', (0, express_validator_1.body)('identifier').isString().notEmpty().withMessage('Identifier is required'), validate, authController_1.sendStatusOtp);
router.post('/verify-status-otp', (0, express_validator_1.body)('identifier').isString().notEmpty().withMessage('Identifier is required'), (0, express_validator_1.body)('otp').isString().notEmpty().withMessage('OTP is required'), validate, authController_1.verifyStatusOtp);
// Disable test email in production
if (process.env.NODE_ENV !== 'production') {
    router.all('/test-email', authController_1.testEmail);
} else {
    router.all('/test-email', (req, res) => {
        res.status(403).json({ status: 'error', message: 'Test email endpoint is disabled in production' });
    });
}

// Layer 8: Logout Endpoint
router.all('/logout', (req, res) => {
    res.clearCookie('token', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/'
    });
    res.status(200).json({ status: 'success', message: 'Logged out successfully' });
});

exports.default = router;
