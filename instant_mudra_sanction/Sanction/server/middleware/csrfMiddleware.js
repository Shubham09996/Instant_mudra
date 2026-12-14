"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.csrfProtection = exports.getSecureCookieOptions = void 0;
const securityHeaders_1 = require("./securityHeaders");

/**
 * LAYER 8: Browser Sessions, Cookie Hardening & CSRF Defense
 */

const getSecureCookieOptions = () => ({
    httpOnly: true,                               // Prevents JavaScript/XSS reading
    secure: process.env.NODE_ENV === 'production', // Transmitted strictly via HTTPS
    sameSite: 'strict',                           // Defends against Cross-Site Request Forgery
    path: '/'
});
exports.getSecureCookieOptions = getSecureCookieOptions;

/**
 * CSRF Validation Middleware
 */
const csrfProtection = (req, res, next) => {
    const method = req.method.toUpperCase();
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
        return next();
    }

    const isExempt = 
        req.path.includes('/webhook') ||
        req.path.includes('/score-callback') ||
        req.path.includes('/bifrost/callback') ||
        req.path.startsWith('/api/loan-action/') ||
        req.path.startsWith('/loan-action/') ||
        req.path.startsWith('/sanction-letter/reject/') ||
        req.path.startsWith('/api/auth/send-otp') ||
        req.path.startsWith('/api/auth/verify-otp') ||
        req.path.startsWith('/api/credit-management/login') ||
        req.path.startsWith('/api/credit-management/register');

    const origin = req.headers.origin;
    const referer = req.headers.referer;
    const customSignature = req.headers['x-client-signature'] || req.headers['x-csrf-token'];

    // 1. Explicit untrusted origin check
    if (origin && !(0, securityHeaders_1.isAllowedOrigin)(origin)) {
        return res.status(403).json({
            status: 'error',
            code: 'CSRF_BLOCKED',
            message: 'Cross-Site Request Forgery blocked: Unauthorized origin domain.'
        });
    }

    // 2. Explicit untrusted referer check
    if (referer && !(0, securityHeaders_1.isAllowedOrigin)(referer)) {
        return res.status(403).json({
            status: 'error',
            code: 'CSRF_BLOCKED',
            message: 'Cross-Site Request Forgery blocked: Unauthorized referer domain.'
        });
    }

    // 3. For session-authenticated requests (browser cookies):
    const reqCookies = req.cookies || {};
    const hasSessionCookie = Boolean(
        reqCookies.token || 
        reqCookies.credit_token || 
        reqCookies.telecaller_token
    );

    if (hasSessionCookie && !isExempt) {
        const isTrusted = (origin && (0, securityHeaders_1.isAllowedOrigin)(origin)) || 
                          (referer && (0, securityHeaders_1.isAllowedOrigin)(referer)) || 
                          Boolean(customSignature);

        if (!isTrusted) {
            return res.status(403).json({
                status: 'error',
                code: 'CSRF_BLOCKED',
                message: 'CSRF Protection: Request rejected due to missing trusted origin or security token.'
            });
        }
    }

    next();
};
exports.csrfProtection = csrfProtection;
