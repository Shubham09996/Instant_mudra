"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const express_validator_1 = require("express-validator");
const dsaController_1 = require("../controllers/dsaController");
const router = (0, express_1.Router)();
const validate = (req, res, next) => {
    const errors = (0, express_validator_1.validationResult)(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ status: 'error', errors: errors.array() });
    }
    next();
};
// Register DSA Partner (creates account in PENDING_APPROVAL status)
router.post('/register', (0, express_validator_1.body)('fullName').isString().notEmpty().withMessage('Full name is required'), (0, express_validator_1.body)('mobile').isString().notEmpty().withMessage('Mobile number is required'), (0, express_validator_1.body)('email').isEmail().withMessage('Valid email is required'), (0, express_validator_1.body)('city').isString().notEmpty().withMessage('City is required'), (0, express_validator_1.body)('accountNumber').isString().notEmpty().withMessage('Account number is required'), (0, express_validator_1.body)('ifscCode').isString().notEmpty().withMessage('IFSC code is required'), validate, dsaController_1.registerDsa);
// Login DSA Partner (verifies OTP & checks approval status)
router.post('/login', (0, express_validator_1.body)('mobile').isString().notEmpty().withMessage('Mobile number is required'), (0, express_validator_1.body)('otp').isString().notEmpty().withMessage('OTP is required'), validate, dsaController_1.loginDsa);
// Check approval status by mobile
router.get('/status/:mobile', dsaController_1.checkDsaStatus);
exports.default = router;
