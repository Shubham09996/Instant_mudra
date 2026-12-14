"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createDocumentProtection = void 0;
/**
 * Layer 4: Lockdown Static Document Folders Middleware
 * Defends uploaded documents (Aadhaar, PAN, payslips, bureau reports, selfies) against unauthenticated downloads
 */
const createDocumentProtection = (allowedOrigins) => {
    return (req, res, next) => {
        if (req.method === 'OPTIONS') {
            res.status(200).end();
            return;
        }
        // 0. Prevent Path Traversal
        const rawUrl = req.url || '';
        if (rawUrl.includes('..') || rawUrl.includes('%2e%2e') || rawUrl.includes('\\')) {
            res.status(403).json({
                status: 'error',
                code: 'PATH_TRAVERSAL_BLOCKED',
                message: 'Forbidden: Path traversal attempt detected.'
            });
            return;
        }
        // 1. Session Token Check (Customer JWT, Staff JWT, or Bearer auth)
        const hasToken = Boolean(req.cookies?.token ||
            req.cookies?.tl_token ||
            req.cookies?.telecaller_token ||
            (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')));
        // 2. Custom Client Security Key Check
        const clientKey = req.headers['x-client-signature'] ||
            req.headers['x-friendlysalary-client-key'] ||
            req.headers['x-client-security-key'];
        const expectedKey = process.env.CLIENT_SECURITY_KEY || 'FriendlySalaryClientSecuritySecret2026!';
        const hasClientKey = clientKey === expectedKey;
        // 3. Trusted Origin / Referer Check (Legitimate <img> or <iframe> embeds from our portal)
        const origin = req.headers.origin;
        const referer = req.headers.referer;
        const isTrustedOrigin = origin ? (allowedOrigins.includes(origin) ||
            origin.includes('.vercel.app') ||
            origin.includes('.onrender.com') ||
            origin.includes('instantmudra.net') ||
            origin.includes('localhost') ||
            origin.includes('127.0.0.1')) : false;
        const isTrustedReferer = referer ? (allowedOrigins.some(o => referer.startsWith(o)) ||
            referer.includes('.vercel.app') ||
            referer.includes('.onrender.com') ||
            referer.includes('instantmudra.net') ||
            referer.includes('localhost') ||
            referer.includes('127.0.0.1')) : false;
        // Reject unauthorized external scrapers, curl, and python scripts
        if (!hasToken && !hasClientKey && !isTrustedOrigin && !isTrustedReferer) {
            res.status(401).json({
                status: 'error',
                code: 'UNAUTHORIZED_DOCUMENT_ACCESS',
                message: 'Access Denied: Authentication or verified frontend session required to access documents.'
            });
            return;
        }
        next();
    };
};
exports.createDocumentProtection = createDocumentProtection;
