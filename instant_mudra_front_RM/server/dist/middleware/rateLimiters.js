"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.documentDownloadLimiter = exports.telecallerLeadLimiter = exports.customerOnboardingLimiter = exports.authLimiter = exports.globalLimiter = exports.isLoggedInUser = void 0;
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const isLoggedInUser = (req) => {
    // 1. Direct request objects attached by middleware
    if (req.telecaller || req.user || req.admin || req.staff || req.userId)
        return true;
    // 2. Auth headers
    if (req.headers.authorization)
        return true;
    if (req.headers['x-admin-token'] || req.headers['x-telecaller-token'] ||
        req.headers['x-auth-token'] ||
        req.headers['x-token'] ||
        req.headers['friendly-salary-auth'] || req.headers['friendlysalary-auth'] ||
        req.headers['friendly_salary_auth'] ||
        req.headers['x-fcu-token'] ||
        req.headers['x-credit-token'] ||
        req.headers['x-account-token']) {
        return true;
    }
    // 3. Cookies (parsed or raw cookie header)
    if (req.cookies?.admin_token || req.cookies?.telecaller_token ||
        req.cookies?.friendly_salary_token ||
        req.cookies?.token ||
        req.cookies?.['friendlysalary-auth'] ||
        req.cookies?.['friendly_salary_auth']) {
        return true;
    }
    const rawCookie = String(req.headers.cookie || '');
    if (rawCookie.includes('admin_token') || rawCookie.includes('telecaller_token') ||
        rawCookie.includes('friendly_salary_token') ||
        rawCookie.includes('token=') ||
        rawCookie.includes('friendlysalary-auth') ||
        rawCookie.includes('friendlysalary_auth')) {
        return true;
    }
    // 4. Query params (e.g. fallback SSO, image links, or apiFetch fallback)
    if (req.query?.telecaller_token || req.query?.token || req.query?.auth_token) {
        return true;
    }
    // 5. Staff Panel Origin / Referer / Routes
    const referer = String(req.headers.referer || '').toLowerCase();
    const origin = String(req.headers.origin || '').toLowerCase();
    const url = String(req.originalUrl || req.url || '').toLowerCase();
    if (referer.includes('.vercel.app') ||
        referer.includes('.onrender.com') ||
        referer.includes('instantmudra.net') ||
        referer.includes('/tlcpanel') ||
        referer.includes('/adminpanel') ||
        origin.includes('.vercel.app') ||
        origin.includes('.onrender.com') ||
        origin.includes('instantmudra.net') ||
        url.includes('/telecaller') ||
        url.includes('/caller/') ||
        url.includes('/customers') ||
        url.includes('/admin')) {
        return true;
    }
    // 6. Verified client keys
    if ((req.headers['x-client-signature'] && req.headers['x-client-signature'] === process.env.CLIENT_SECURITY_KEY)) {
        return true;
    }
    return false;
};
exports.isLoggedInUser = isLoggedInUser;
exports.globalLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10000,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { trustProxy: false, xForwardedForHeader: false, default: false },
    skip: (req) => req.method === 'OPTIONS' || (0, exports.isLoggedInUser)(req),
    handler: (req, res) => {
        res.status(429).json({
            status: 'error',
            code: 'GLOBAL_RATE_LIMIT_EXCEEDED',
            message: 'System traffic threshold exceeded. Please try again shortly.'
        });
    }
});
exports.authLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // 100 requests per 15 minutes on OTP sending/verification
    standardHeaders: true,
    legacyHeaders: false,
    validate: { trustProxy: false, xForwardedForHeader: false, default: false },
    skip: (req) => req.method === 'OPTIONS' || (0, exports.isLoggedInUser)(req),
    handler: (req, res) => {
        res.status(429).json({
            status: 'error',
            code: 'AUTH_RATE_LIMIT_EXCEEDED',
            message: 'Too many authentication attempts. Please try again in 15 minutes.'
        });
    }
});
exports.customerOnboardingLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10000,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { trustProxy: false, xForwardedForHeader: false, default: false },
    skip: (req) => req.method === 'OPTIONS' || (0, exports.isLoggedInUser)(req),
    handler: (req, res) => {
        res.status(429).json({
            status: 'error',
            code: 'ONBOARDING_RATE_LIMIT_EXCEEDED',
            message: 'Too many requests to onboarding portal. Please slow down.'
        });
    }
});
exports.telecallerLeadLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20000,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { trustProxy: false, xForwardedForHeader: false, default: false },
    // Apne hi logged in staff/telecaller user ke liye rate limiter bilkul skip karo
    skip: (req) => req.method === 'OPTIONS' || (0, exports.isLoggedInUser)(req),
    handler: (req, res) => {
        res.status(429).json({
            status: 'error',
            code: 'STAFF_RATE_LIMIT_EXCEEDED',
            message: 'Staff query limit reached for this window.'
        });
    }
});
exports.documentDownloadLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10000,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { trustProxy: false, xForwardedForHeader: false, default: false },
    skip: (req) => req.method === 'OPTIONS' || (0, exports.isLoggedInUser)(req),
    handler: (req, res) => {
        res.status(429).json({
            status: 'error',
            code: 'DOCUMENT_DOWNLOAD_LIMIT_EXCEEDED',
            message: 'Document download rate limit exceeded. Please wait before fetching more files.'
        });
    }
});
