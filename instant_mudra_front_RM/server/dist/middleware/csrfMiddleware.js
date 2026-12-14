"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.csrfProtectionMiddleware = void 0;
exports.isAllowedOriginOrReferer = isAllowedOriginOrReferer;
const ENV_ALLOWED = (process.env.CORS_ORIGIN || process.env.CLIENT_URL || '')
    .split(',')
    .map((item) => {
        try {
            const t = item.trim();
            if (!t) return '';
            return new URL(t.startsWith('http') ? t : `https://${t}`).hostname.toLowerCase();
        }
        catch {
            return '';
        }
    })
    .filter(Boolean);
const ALLOWED_ORIGIN_PATTERNS = [
    'vercel.app',
    'onrender.com',
    'instant-mudra.onrender.com',
    'instantmudra.net',
    'instantmudra.com',
    'localhost',
    '127.0.0.1',
    ...ENV_ALLOWED
];
function isAllowedOriginOrReferer(urlStr) {
    if (!urlStr)
        return false;
    try {
        const parsed = new URL(urlStr);
        return ALLOWED_ORIGIN_PATTERNS.some(domain => parsed.hostname === domain || parsed.hostname.endsWith(`.${domain}`));
    }
    catch {
        return ALLOWED_ORIGIN_PATTERNS.some(domain => urlStr.includes(domain));
    }
}
/**
 * CSRF Validation Middleware for state-changing methods with session cookies
 */
const csrfProtectionMiddleware = (req, res, next) => {
    // Safe read-only HTTP methods are exempt from CSRF checks
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        return next();
    }
    // Check if incoming request carries a browser session cookie
    const hasSessionCookie = Boolean(req.cookies?.token ||
        req.cookies?.telecaller_token ||
        req.cookies?.friendly_salary_token);
    // If no session cookie is present (e.g. pure Bearer token or server-to-server webhook), pass through
    if (!hasSessionCookie) {
        return next();
    }
    // Custom client header bypass (x-client-signature, x-csrf-token)
    const clientSignature = req.headers['x-client-signature'];
    const csrfToken = req.headers['x-csrf-token'];
    if (clientSignature || csrfToken) {
        return next();
    }
    const origin = req.headers.origin;
    const referer = req.headers.referer;
    const validOrigin = origin ? isAllowedOriginOrReferer(origin) : false;
    const validReferer = referer ? isAllowedOriginOrReferer(referer) : false;
    if (validOrigin || validReferer) {
        return next();
    }
    // Untrusted external origin / forged cross-site request
    res.status(403).json({
        status: 'error',
        code: 'CSRF_BLOCKED',
        message: 'Cross-Site Request Forgery blocked. State-changing request from unauthorized origin.'
    });
};
exports.csrfProtectionMiddleware = csrfProtectionMiddleware;
