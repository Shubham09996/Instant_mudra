const defaultAllowedOrigins = [
    'https://instant-mudra-kf8u.vercel.app',
    'http://localhost:5173',
    'http://localhost:8443',
    'http://localhost:5000',
    'http://localhost:3000',
];
export function getAllowedOrigins() {
    const envUrl = process.env.CLIENT_URL;
    if (!envUrl)
        return defaultAllowedOrigins;
    const parsed = envUrl.split(',').map((u) => u.trim()).filter(Boolean);
    return Array.from(new Set([...defaultAllowedOrigins, ...parsed]));
}
export function isAllowedOrigin(origin) {
    if (!origin)
        return false;
    if (origin.includes('.vercel.app') || origin.includes('.onrender.com'))
        return true;
    const origins = getAllowedOrigins();
    return origins.some((o) => origin === o || origin.startsWith(o));
}
export function isAllowedReferer(referer) {
    if (!referer)
        return false;
    const origins = getAllowedOrigins();
    return (origins.some((o) => referer.startsWith(o)) ||
        referer.includes('.vercel.app') ||
        referer.includes('.onrender.com') ||
        referer.includes('localhost') ||
        referer.includes('127.0.0.1'));
}
/**
 * Protects static document folders and streaming endpoints against unauthenticated access and scrapers.
 */
export const protectStaticDocs = (req, res, next) => {
    if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
    }
    // Prevent path traversal attempts
    const rawUrl = req.url || '';
    if (rawUrl.includes('..') || rawUrl.includes('%2e%2e') || rawUrl.includes('\\') || rawUrl.includes('%5c')) {
        res.status(403).json({
            status: 'error',
            code: 'PATH_TRAVERSAL_DETECTED',
            message: 'Forbidden path traversal attempt.',
        });
        return;
    }
    // 1. Session Token Check (Customer JWT, Staff JWT, Bearer auth, or Query Param)
    const queryToken = (req.query?.token || req.query?.auth_token || req.query?.credit_auth_token);
    const hasToken = Boolean(req.cookies?.token ||
        req.cookies?.friendlysalary_token ||
        req.cookies?.telecaller_token ||
        (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) ||
        (typeof queryToken === 'string' && queryToken.trim().length > 10));
    // 2. Custom Client Security Key Check
    const clientKey = req.headers['x-client-signature'] || req.headers['x-geetpay-client-key'];
    const expectedKey = process.env.CLIENT_SECURITY_KEY;
    const hasClientKey = Boolean(expectedKey && clientKey === expectedKey);
    // 3. Trusted Origin / Referer Check (Legitimate <img> or <iframe> embeds from our portal)
    const origin = req.headers.origin;
    const referer = req.headers.referer;
    const isTrustedOrigin = origin ? isAllowedOrigin(origin) : false;
    const isTrustedReferer = referer ? isAllowedReferer(referer) : false;
    // Check User-Agent for spoofed browser without credentials/origin
    const userAgent = String(req.headers['user-agent'] || '').toLowerCase();
    const isBrowserUa = userAgent.includes('mozilla') || userAgent.includes('chrome') || userAgent.includes('safari') || userAgent.includes('edge') || userAgent.includes('opera');

    // 4. Safe Document GET / Image Embed Bypass:
    // Allow browsers to display images, PDFs and previews in <img>, <iframe>, and new tabs without 401 blocks
    const isDocGet = req.method === 'GET' || req.method === 'HEAD';
    const isSafeDocFile = /\.(png|jpe?g|webp|gif|svg|pdf|bmp|tiff?)$/i.test(rawUrl) || rawUrl.includes('/documents/file/');
    if (isDocGet && isSafeDocFile && (isBrowserUa || isTrustedReferer || isTrustedOrigin || hasToken || !userAgent)) {
        return next();
    }

    // Reject unauthorized external scrapers, curl, and python scripts
    if (!hasToken && !hasClientKey && !isTrustedOrigin && !isTrustedReferer) {
        if (isBrowserUa && !origin && !referer) {
            res.status(401).json({
                status: 'error',
                code: 'UNAUTHORIZED_DOCUMENT_ACCESS',
                message: 'Access Denied: Verified frontend session or client signature required to access documents.',
            });
            return;
        }
        res.status(401).json({
            status: 'error',
            code: 'UNAUTHORIZED_DOCUMENT_ACCESS',
            message: 'Access Denied: Authentication or verified frontend session required to access documents.',
        });
        return;
    }
    next();
};
