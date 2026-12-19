"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.protectStaticDocs = exports.blockDirectJsonProbing = exports.antiCacheMiddleware = exports.helmetMiddleware = exports.isAllowedOrigin = exports.allowedOrigins = void 0;
const helmet_1 = __importDefault(require("helmet"));

exports.allowedOrigins = [
    ...(process.env.CORS_ORIGIN && process.env.CORS_ORIGIN !== '*'
        ? process.env.CORS_ORIGIN.split(',').map(s => s.trim()).filter(Boolean)
        : []),
    process.env.FRONTEND_URL,
    process.env.APP_BASE_URL,
    'https://instantmudra.net',
    'https://www.instantmudra.net',
    'https://instant-mudra-tys3.vercel.app',
    'https://instant-mudra-ceno.vercel.app',
    'https://instant-mudra-kf8u.vercel.app',
    'https://im-sanction.servrix.cloud',
    'https://im-sanction-api.servrix.cloud',
    'http://localhost:3000',
    'http://localhost:5000',
    'http://localhost:5001',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:5000',
    'http://127.0.0.1:5001',
    'http://127.0.0.1:5173'
].filter(Boolean);

const isAllowedOrigin = (origin) => {
    if (!origin) return false;
    if (process.env.CORS_ORIGIN === '*') return true;
    try {
        const url = new URL(origin.startsWith('http') ? origin : `https://${origin}`);
        const host = url.hostname.toLowerCase();
        return (
            host === 'localhost' ||
            host === '127.0.0.1' ||
            host.endsWith('.vercel.app') ||
            host.endsWith('.onrender.com') ||
            host === 'im-sanction.servrix.cloud' ||
            host === 'im-sanction-api.servrix.cloud' ||
            host.endsWith('.instantmudra.net') ||
            host === 'instantmudra.net' ||
            exports.allowedOrigins.includes(origin)
        );
    } catch {
        return false;
    }
};
exports.isAllowedOrigin = isAllowedOrigin;

/**
 * LAYER 1: Hardened Helmet security headers & server fingerprint removal
 */
exports.helmetMiddleware = (0, helmet_1.default)({
    xContentTypeOptions: true, // Enforces nosniff to prevent MIME confusion
    xXssProtection: true,       // Cross-site scripting filter
    hidePoweredBy: true,        // Removes "X-Powered-By: Express" header
    hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginResourcePolicy: false,
    contentSecurityPolicy: false,
    frameguard: false
});

/**
 * LAYER 2: Anti-Caching Header for Sensitive Financial & PII APIs
 */
const antiCacheMiddleware = (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
    next();
};
exports.antiCacheMiddleware = antiCacheMiddleware;

/**
 * LAYER 3: Block Direct .json URL Probing
 */
const blockDirectJsonProbing = (req, res, next) => {
    if (req.path.toLowerCase().endsWith('.json')) {
        return res.status(403).json({
            status: 'error',
            code: 'DIRECT_JSON_PROHIBITED',
            message: 'Direct .json extension endpoint access is prohibited. Please use standard REST API routes.'
        });
    }
    next();
};
exports.blockDirectJsonProbing = blockDirectJsonProbing;

/**
 * LAYER 4: Lockdown Static Document Folders (protectStaticDocs)
 */
const protectStaticDocs = (req, res, next) => {
    if (req.method === 'OPTIONS') return res.status(200).end();

    const rawUrl = req.url || '';
    if (rawUrl.includes('..') || rawUrl.includes('%2e%2e') || rawUrl.includes('\\')) {
        return res.status(403).json({ status: 'error', message: 'Forbidden path traversal attempt' });
    }

    const reqCookies = req.cookies || {};
    const rawCookies = req.headers.cookie || '';
    const authHeader = req.headers.authorization || '';
    const fullUrl = `${req.originalUrl || ''} ${req.url || ''}`;
    const urlHasClientKey = fullUrl.includes('client_key=FriendlySalarySecureClient2026!') || 
                            fullUrl.includes('key=FriendlySalarySecureClient2026!') ||
                            fullUrl.includes('client_key=friendlysalary_mobile_app_secure_key');
    const urlTokenMatch = fullUrl.match(/[?&](?:token|credit_token|auth)=([^&\s]+)/i);
    const queryToken = (req.query ? (req.query.token || req.query.credit_token || req.query.auth) : undefined) || (urlTokenMatch ? decodeURIComponent(urlTokenMatch[1]) : undefined);
    const hasToken = Boolean(
        reqCookies.token || 
        reqCookies.credit_token || 
        reqCookies.telecaller_token || 
        (authHeader && authHeader.startsWith('Bearer ')) ||
        (queryToken && typeof queryToken === 'string' && queryToken.length > 10) ||
        rawCookies.includes('credit_token=') ||
        rawCookies.includes('token=') ||
        rawCookies.includes('telecaller_token=')
    );

    const clientKey = req.headers['x-client-signature'] || req.headers['x-geetpay-client-key'] || req.headers['x-client-key'] || (req.query && (req.query.client_key || req.query.key));
    const hasClientKey = Boolean(
        urlHasClientKey ||
        (process.env.CLIENT_SECURITY_KEY && clientKey === process.env.CLIENT_SECURITY_KEY) ||
        clientKey === 'FriendlySalarySecureClient2026!' ||
        clientKey === 'friendlysalary_mobile_app_secure_key'
    );

    const origin = req.headers.origin;
    const referer = req.headers.referer;
    const isTrustedOrigin = origin ? isAllowedOrigin(origin) : false;
    const isTrustedReferer = referer ? (
        exports.allowedOrigins.some(o => referer.startsWith(o)) ||
        referer.includes('vercel.app') || referer.includes('onrender.com') || referer.includes('instantmudra.net') ||
        referer.includes('localhost') ||
        referer.includes('127.0.0.1')
    ) : false;

    // Check Sec-Fetch-Site and browser navigation/media context
    const secFetchSite = req.headers['sec-fetch-site'] || '';
    const isSameSiteOrOrigin = secFetchSite === 'same-origin' || secFetchSite === 'same-site';
    const hostHeader = req.headers.host || req.hostname || '';
    const isTrustedHost = hostHeader.includes('vercel.app') || hostHeader.includes('onrender.com') || hostHeader.includes('instantmudra.net') || hostHeader.includes('localhost') || hostHeader.includes('127.0.0.1');
    const isBrowserNavigation = req.headers['sec-fetch-mode'] === 'navigate' || 
                                req.headers['sec-fetch-dest'] === 'document' || 
                                req.headers['sec-fetch-dest'] === 'image' || 
                                req.headers['sec-fetch-dest'] === 'audio' || 
                                req.headers['sec-fetch-dest'] === 'video';
    const isAudioVideoRequest = /\.(mp3|wav|m4a|ogg|aac|mp4|webm)$/i.test(rawUrl);
    const isVerifiedBrowserTab = isTrustedHost && (isBrowserNavigation || isAudioVideoRequest);

    if (!hasToken && !hasClientKey && !isTrustedOrigin && !isTrustedReferer && !isSameSiteOrOrigin && !isVerifiedBrowserTab) {
        return res.status(401).json({
            status: 'error',
            code: 'UNAUTHORIZED_DOCUMENT_ACCESS',
            message: 'Access Denied: Authentication or verified frontend session required to access documents.'
        });
    }

    next();
};
exports.protectStaticDocs = protectStaticDocs;

const clientVerificationGuard = (req, res, next) => {
    if (!req.path.startsWith('/api')) {
        return next();
    }

    const isExempt = 
        req.path === '/api' ||
        req.path === '/api/health' ||
        req.path.startsWith('/api/test/') ||
        req.path.startsWith('/api/loan-action/') ||
        req.path.startsWith('/api/score-callback') ||
        req.path.startsWith('/api/cibil/') ||
        req.path.startsWith('/api/bifrost/') ||
        req.path.includes('/public/enach/') ||
        req.path.includes('/enach/cashfree-') ||
        req.path.includes('/webhook');

    if (isExempt) {
        return next();
    }

    const userAgent = req.headers['user-agent'] || '';
    const isBrowserUa = /Mozilla|Chrome|Safari|Firefox|Edge/i.test(userAgent);

    if (isBrowserUa) {
        const origin = req.headers.origin;
        const referer = req.headers.referer;
        const isTrustedOrigin = origin ? (0, exports.isAllowedOrigin)(origin) : false;
        const isTrustedReferer = referer ? (
            exports.allowedOrigins.some(o => referer.startsWith(o)) ||
            referer.includes('vercel.app') || referer.includes('onrender.com') || referer.includes('instantmudra.net') ||
            referer.includes('localhost') ||
            referer.includes('127.0.0.1')
        ) : false;

        const clientKey = req.headers['x-client-signature'] || req.headers['x-geetpay-client-key'] || req.headers['x-client-key'];
        const hasClientKey = Boolean(
            (process.env.CLIENT_SECURITY_KEY && clientKey === process.env.CLIENT_SECURITY_KEY) ||
            clientKey === 'FriendlySalarySecureClient2026!' ||
            clientKey === 'friendlysalary_mobile_app_secure_key'
        );

        const reqCookies = req.cookies || {};
        const authHeader = req.headers.authorization || '';
        const hasAuthToken = Boolean(
            reqCookies.token ||
            reqCookies.credit_token ||
            reqCookies.telecaller_token ||
            (authHeader && authHeader.startsWith('Bearer '))
        );

        if (!isTrustedOrigin && !isTrustedReferer && !hasClientKey && !hasAuthToken) {
            return res.status(403).json({
                status: 'error',
                code: 'UNAUTHORIZED_CLIENT',
                message: 'Access Denied: Spoofed browser client detected without valid origin, client signature, or authentication.'
            });
        }
    }

    next();
};
exports.clientVerificationGuard = clientVerificationGuard;

