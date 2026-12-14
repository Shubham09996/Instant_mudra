"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSecureCookieOptions = exports.csrfProtection = void 0;
const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
/**
 * Layer 8: CSRF Defense Middleware for state-changing HTTP requests carrying browser cookies
 */
const csrfProtection = (req, res, next) => {
    // Safe read-only methods (GET, HEAD, OPTIONS) do not require CSRF token validation
    if (!STATE_CHANGING_METHODS.has(req.method.toUpperCase())) {
        return next();
    }
    // Determine if the request relies on browser cookies for authentication
    const hasCookieAuth = Boolean(req.cookies?.token || req.cookies?.tl_token || req.cookies?.telecaller_token);
    // If request is purely API/Bearer token without cookies, CSRF does not apply in standard REST
    // But if cookies are attached OR request has an external Origin/Referer header, perform strict origin/header check
    const origin = req.headers.origin;
    const referer = req.headers.referer;
    // Custom client headers inherently block cross-origin browser form/img submissions
    const customSecurityHeader = req.headers['x-csrf-token'] ||
        req.headers['x-client-signature'] ||
        req.headers['x-friendlysalary-client-key'] ||
        req.headers['x-client-security-key'];
    if (customSecurityHeader) {
        return next();
    }
    // Check origin / referer validity
    const allowedOrigins = (process.env.CORS_ORIGIN || 'https://instant-mudra-a7w5.vercel.app,https://instant-mudra-ceno.vercel.app,https://instant-mudra-kf8u.vercel.app,http://localhost:5175,http://localhost:5173,http://localhost:5174,http://localhost:3000')
        .split(',')
        .map(o => o.trim());
    const isAllowedOrigin = (url) => {
        if (!url)
            return false;
        try {
            const parsed = new URL(url);
            const host = parsed.hostname.toLowerCase();
            return (allowedOrigins.includes(parsed.origin) ||
                host === 'localhost' ||
                host === '127.0.0.1' ||
                host.endsWith('.vercel.app') ||
                host.endsWith('.onrender.com') ||
                host.endsWith('.instantmudra.net') ||
                host === 'instantmudra.net');
        }
        catch {
            return false;
        }
    };
    const validOrigin = origin ? isAllowedOrigin(origin) : true;
    const validReferer = referer ? isAllowedOrigin(referer) : true;
    // If request has origin or referer that is UNTRUSTED (e.g. evil-hacker.com)
    if (origin && !isAllowedOrigin(origin)) {
        res.status(403).json({
            status: 'error',
            code: 'CSRF_BLOCKED',
            message: 'Cross-Site Request Forgery blocked: Request origin is unauthorized.'
        });
        return;
    }
    if (referer && !isAllowedOrigin(referer)) {
        res.status(403).json({
            status: 'error',
            code: 'CSRF_BLOCKED',
            message: 'Cross-Site Request Forgery blocked: Request referer is unauthorized.'
        });
        return;
    }
    // If state-changing request has cookie auth but NO custom header and NO trusted origin/referer
    if (hasCookieAuth && !origin && !referer) {
        res.status(403).json({
            status: 'error',
            code: 'CSRF_BLOCKED',
            message: 'Cross-Site Request Forgery blocked: Missing verification headers for cookie-authenticated mutation.'
        });
        return;
    }
    next();
};
exports.csrfProtection = csrfProtection;
/**
 * Cookie options helper for secure JWT storage
 */
const getSecureCookieOptions = () => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000 // 24 hours
});
exports.getSecureCookieOptions = getSecureCookieOptions;
