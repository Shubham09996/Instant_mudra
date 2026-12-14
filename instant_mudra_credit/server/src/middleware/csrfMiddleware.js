import { isAllowedOrigin, isAllowedReferer } from './documentProtection.js';
export const COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
};
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
/**
 * CSRF Validation Middleware:
 * For state-changing methods carrying a session cookie, enforce strict Origin/Referer matching
 * or presence of verified client headers (x-client-signature or x-csrf-token).
 */
export const csrfProtection = (req, res, next) => {
    if (!MUTATING_METHODS.has(req.method)) {
        return next();
    }
    // Exempt payment webhooks or public callbacks which are secured via HMAC signatures
    const path = req.path.toLowerCase();
    if (path.includes('/webhook') || path.includes('/callback')) {
        return next();
    }
    const hasSessionCookie = Boolean(req.cookies?.token ||
        req.cookies?.friendlysalary_token ||
        req.cookies?.telecaller_token);
    const origin = req.headers.origin;
    const referer = req.headers.referer;
    const customHeader = req.headers['x-client-signature'] || req.headers['x-csrf-token'];
    // 1. If an explicit Origin is provided from an external untrusted domain, immediately block CSRF
    if (origin && !isAllowedOrigin(origin)) {
        res.status(403).json({
            status: 'error',
            code: 'CSRF_BLOCKED',
            message: 'Cross-Site Request Forgery blocked: Unauthorized origin.',
        });
        return;
    }
    // 2. If an explicit Referer is provided from an external untrusted domain, block CSRF
    if (referer && !isAllowedReferer(referer)) {
        res.status(403).json({
            status: 'error',
            code: 'CSRF_BLOCKED',
            message: 'Cross-Site Request Forgery blocked: Unauthorized referer.',
        });
        return;
    }
    // 3. If request relies on cookie session auth (vulnerable to browser cross-site dispatch):
    // Require at least a trusted origin, trusted referer, or custom CSRF/signature header
    if (hasSessionCookie) {
        const isOriginTrusted = isAllowedOrigin(origin);
        const isRefererTrusted = isAllowedReferer(referer);
        const isHeaderValid = Boolean(customHeader);
        if (!isOriginTrusted && !isRefererTrusted && !isHeaderValid) {
            res.status(403).json({
                status: 'error',
                code: 'CSRF_BLOCKED',
                message: 'Cross-Site Request Forgery blocked: Missing trusted origin or anti-CSRF token.',
            });
            return;
        }
    }
    next();
};
