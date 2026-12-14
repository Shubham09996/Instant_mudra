"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.globalLimiter = exports.documentDownloadLimiter = exports.telecallerLeadLimiter = exports.customerOnboardingLimiter = exports.authLimiter = void 0;
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const antiScraperMiddleware_1 = require("./antiScraperMiddleware");
const isLocalOrStaff = (req) => {
    const ip = (0, antiScraperMiddleware_1.getClientIp)(req);
    if (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || ip === 'localhost' || ip.startsWith('127.')) {
        return true;
    }
    // Check if staff token or staff path
    if (req.headers.authorization || req.cookies?.token || req.cookies?.tl_token || req.cookies?.telecaller_token) {
        return true;
    }
    if (req.path?.startsWith('/tl') || req.path?.startsWith('/telecaller') || req.path?.startsWith('/api/v1/tl')) {
        return true;
    }
    return false;
};
exports.authLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 60,
    skip: isLocalOrStaff,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        status: 'error',
        code: 'AUTH_RATE_LIMIT_EXCEEDED',
        message: 'Too many authentication attempts. Please try again after 15 minutes.'
    }
});
exports.customerOnboardingLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 300,
    skip: isLocalOrStaff,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        status: 'error',
        code: 'ONBOARDING_RATE_LIMIT_EXCEEDED',
        message: 'Too many onboarding requests. Please slow down.'
    }
});
exports.telecallerLeadLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 10000, // High capacity for floor monitoring & rapid lead triage
    skip: isLocalOrStaff,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        status: 'error',
        code: 'LEAD_RATE_LIMIT_EXCEEDED',
        message: 'Lead management rate limit exceeded. Please try again shortly.'
    }
});
exports.documentDownloadLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 1000,
    skip: isLocalOrStaff,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        status: 'error',
        code: 'DOC_RATE_LIMIT_EXCEEDED',
        message: 'Document access rate limit exceeded.'
    }
});
exports.globalLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 20000,
    skip: isLocalOrStaff,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        status: 'error',
        code: 'GLOBAL_RATE_LIMIT_EXCEEDED',
        message: 'System traffic limit exceeded. Please try again later.'
    }
});
