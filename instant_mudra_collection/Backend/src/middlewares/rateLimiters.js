"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.globalLimiter = exports.documentDownloadLimiter = exports.telecallerLeadLimiter = exports.customerOnboardingLimiter = exports.authLimiter = void 0;
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const antiScraperMiddleware_1 = require("./antiScraperMiddleware");
/**
 * Layer 5: Multi-Tier Rate Limiting
 */
// 1. Auth Limiter: 50 requests per 15 minutes on OTP and login routes
exports.authLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 50,
    standardHeaders: true,
    legacyHeaders: false,
    validate: false,
    keyGenerator: (req) => (0, antiScraperMiddleware_1.getClientIp)(req),
    handler: (_req, res) => {
        return res.status(429).json({
            success: false,
            status: 'error',
            code: 'AUTH_RATE_LIMIT_EXCEEDED',
            message: 'Too many login or OTP requests from this IP. Please try again after 15 minutes.'
        });
    }
});
// 2. Customer Onboarding & Dashboard Limiter: 500 requests per 15 minutes
exports.customerOnboardingLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 500,
    standardHeaders: true,
    legacyHeaders: false,
    validate: false,
    keyGenerator: (req) => (0, antiScraperMiddleware_1.getClientIp)(req),
    handler: (_req, res) => {
        return res.status(429).json({
            success: false,
            status: 'error',
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Too many customer dashboard requests. Please slow down.'
        });
    }
});
// 3. Telecaller / Staff Lead Management Limiter: 3000 requests per 15 minutes per staff member
exports.telecallerLeadLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 3000,
    standardHeaders: true,
    legacyHeaders: false,
    validate: false,
    keyGenerator: (req) => {
        const user = req.user;
        return user?.id ? `staff_${user.id}` : (0, antiScraperMiddleware_1.getClientIp)(req);
    },
    handler: (_req, res) => {
        return res.status(429).json({
            success: false,
            status: 'error',
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Staff request limit exceeded. Please wait a moment before querying more leads.'
        });
    }
});
// 4. Document Download Limiter: 300 requests per 15 minutes
exports.documentDownloadLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    validate: false,
    keyGenerator: (req) => (0, antiScraperMiddleware_1.getClientIp)(req),
    handler: (_req, res) => {
        return res.status(429).json({
            success: false,
            status: 'error',
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Too many document requests from this IP. Please wait before accessing more files.'
        });
    }
});
// 5. Global Limiter: 20,000 requests per 15 minutes to prevent DDoS
// Skips preflight OPTIONS requests, authenticated staff, collection portals, and internal panel operations
exports.globalLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: 20000,
    standardHeaders: true,
    legacyHeaders: false,
    validate: false,
    keyGenerator: (req) => (0, antiScraperMiddleware_1.getClientIp)(req),
    skip: (req) => {
        // 1. Skip preflight OPTIONS requests
        if (req.method === 'OPTIONS')
            return true;
        // 2. Skip authenticated staff / API requests with Authorization header or tokens
        if (req.headers['authorization'] || req.headers['x-auth-token'] || req.cookies?.token)
            return true;
        // 3. Skip internal operations portals (Manager, TL, Team, Web)
        const panel = req.headers['x-panel-type'] || req.headers['x-panel'];
        if (panel)
            return true;
        // 4. Skip trusted origins and internal portal referrers
        const ref = req.headers['referer'] || req.headers['origin'] || '';
        if (ref && /instantmudra|vercel\.app|onrender\.com|collectionmanager|clnmanagement|localhost/i.test(ref)) {
            return true;
        }
        // 5. Skip trusted client API keys
        if (req.headers['x-client-signature'] || req.headers['x-friendlysalary-client-key'] || req.headers['x-app-client-key']) {
            return true;
        }
        // 6. Skip health checks and webhook endpoints
        const url = req.originalUrl || req.url || '';
        if (url.includes('/webhook') || url.includes('/health') || url === '/ping') {
            return true;
        }
        return false;
    },
    handler: (_req, res) => {
        return res.status(429).json({
            success: false,
            status: 'error',
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Global rate limit reached. Please reduce request frequency.'
        });
    }
});
exports.default = {
    authLimiter: exports.authLimiter,
    customerOnboardingLimiter: exports.customerOnboardingLimiter,
    telecallerLeadLimiter: exports.telecallerLeadLimiter,
    documentDownloadLimiter: exports.documentDownloadLimiter,
    globalLimiter: exports.globalLimiter
};
