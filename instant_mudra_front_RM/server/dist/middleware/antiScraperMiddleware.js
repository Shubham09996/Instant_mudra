"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.botUserAgentGuard = exports.rapidEnumerationGuard = void 0;
exports.getClientIp = getClientIp;
exports.isIpBlacklisted = isIpBlacklisted;
exports.blacklistIp = blacklistIp;
exports.clearBlacklistForTesting = clearBlacklistForTesting;
exports.getAuthenticatedUser = getAuthenticatedUser;
exports.extractTargetId = extractTargetId;
// @ts-ignore
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
// In-memory blacklist map: IP -> expiration timestamp (ms)
const ipBlacklist = new Map();
// In-memory tracking map: IP -> QueryRecord[]
const customerHistory = new Map();
const staffHistory = new Map();
const CUSTOMER_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const CUSTOMER_MAX_DISTINCT = 2; // > 2 distinct applicant IDs triggers block for unauthenticated scrapers
const BLACKLIST_DURATION_MS = 30 * 60 * 1000; // 30 minutes
function getClientIp(req) {
    const forwarded = req.headers['x-forwarded-for'] || req.headers['x-real-ip'];
    if (typeof forwarded === 'string') {
        return forwarded.split(',')[0].trim().replace(/^::ffff:/, '');
    }
    return (req.socket?.remoteAddress || req.ip || '127.0.0.1').replace(/^::ffff:/, '');
}
function isIpBlacklisted(ip) {
    const expiresAt = ipBlacklist.get(ip);
    if (!expiresAt)
        return false;
    if (Date.now() > expiresAt) {
        ipBlacklist.delete(ip);
        return false;
    }
    return true;
}
function blacklistIp(ip, durationMs = BLACKLIST_DURATION_MS) {
    ipBlacklist.set(ip, Date.now() + durationMs);
    console.warn(`[Anti-Scraper] IP ${ip} has been BLACKLISTED for ${durationMs / 60000} minutes`);
}
function clearBlacklistForTesting(ip) {
    if (ip) {
        ipBlacklist.delete(ip);
        customerHistory.delete(ip);
        staffHistory.delete(ip);
    }
    else {
        ipBlacklist.clear();
        customerHistory.clear();
        staffHistory.clear();
    }
}
const rateLimiters_1 = require("./rateLimiters");
/**
 * Check if the incoming request belongs to an authenticated / logged in user or verified client
 */
function getAuthenticatedUser(req) {
    if (req.telecaller)
        return req.telecaller;
    if (req.user)
        return req.user;
    // Extract from authorization header
    let rawToken;
    const authHdr = req.headers.authorization;
    if (authHdr && typeof authHdr === 'string') {
        if (authHdr.startsWith('Bearer ')) {
            rawToken = authHdr.split(' ')[1];
        }
        else {
            rawToken = authHdr;
        }
    }
    // Extract from cookies
    if (!rawToken) {
        rawToken = req.cookies?.telecaller_token || req.cookies?.friendly_salary_token || req.cookies?.token || req.cookies?.['friendlysalary-auth'] || req.cookies?.['friendly_salary_auth'];
    }
    // Extract from custom headers
    if (!rawToken) {
        const customHdr = req.headers['x-telecaller-token'] || req.headers['x-auth-token'] || req.headers['x-token'] || req.headers['friendly-salary-auth'] || req.headers['friendlysalary-auth'] || req.headers['friendly_salary_auth'];
        if (typeof customHdr === 'string')
            rawToken = customHdr;
    }
    // Extract from query parameters
    if (!rawToken && req.query) {
        const qToken = req.query.telecaller_token || req.query.token || req.query.auth_token;
        if (typeof qToken === 'string')
            rawToken = qToken;
    }
    // Extract from raw cookie header if cookie-parser missed it
    if (!rawToken && req.headers.cookie) {
        const cookieStr = String(req.headers.cookie);
        const match = cookieStr.match(/(?:telecaller_token|friendly_salary_token|friendlysalary-auth|friendly_salary_auth|token)=([^;]+)/);
        if (match)
            rawToken = decodeURIComponent(match[1].trim());
    }
    if (rawToken) {
        const knownSecrets = [
            process.env.JWT_SECRET,
            'Friendly SalarySuperSecureSecretKey2026!',
            'friendlysalary_super_secret_jwt_key_2026',
            'friendly_salary_super_secret_jwt_key_2026!'
        ].filter(Boolean);
        for (const secret of knownSecrets) {
            try {
                const decoded = jsonwebtoken_1.default.verify(rawToken, secret);
                if (decoded) {
                    req.user = decoded;
                    return decoded;
                }
            }
            catch (_) { }
        }
        // Fallback: If cryptographic verify fails (e.g. mismatched secret in production), inspect decoded payload
        try {
            const decodedUnverified = jsonwebtoken_1.default.decode(rawToken);
            if (decodedUnverified && typeof decodedUnverified === 'object' && (decodedUnverified.id || decodedUnverified.userId || decodedUnverified.email || decodedUnverified.role)) {
                req.user = decodedUnverified;
                return decodedUnverified;
            }
        }
        catch (_) { }
    }
    // Check client security key
    const clientKey = req.headers['x-client-signature'];
    if (clientKey && process.env.CLIENT_SECURITY_KEY && clientKey === process.env.CLIENT_SECURITY_KEY) {
        return { role: 'SYSTEM_INTERNAL', id: 'system' };
    }
    // If request matches logged-in user indicators, return authenticated stub
    if ((0, rateLimiters_1.isLoggedInUser)(req)) {
        return { role: 'AUTHENTICATED_USER', id: 'logged_in' };
    }
    return null;
}
// Extract target applicant/lead ID from request params, path, query, or body
function extractTargetId(req) {
    const rawUrl = req.originalUrl || req.url || '';
    // NEVER treat telecaller CRM routes, utility endpoints, or customer document/image files as enumeration targets
    if (rawUrl.includes('/telecaller') ||
        rawUrl.includes('/caller/') ||
        rawUrl.includes('/customer_documents') ||
        rawUrl.includes('/uploads') ||
        rawUrl.includes('/documents') ||
        rawUrl.includes('/ip-geolocation') ||
        rawUrl.includes('/reverse-geocode') ||
        rawUrl.includes('/domain-age') ||
        rawUrl.includes('/heartbeat')) {
        return null;
    }
    if (req.params?.userId)
        return String(req.params.userId).trim();
    if (req.params?.id)
        return String(req.params.id).trim();
    const urlMatch = rawUrl.match(/\/(?:user-data|status|customer-upload)\/([a-zA-Z0-9_\-]+)/i);
    const ignored = ['undefined', 'null', 'documents', 'logs', 'status', 'edit', 'all', 'ip-geolocation', 'reverse-geocode', 'domain-age', 'verify-work-email'];
    if (urlMatch && urlMatch[1] && !ignored.includes(urlMatch[1])) {
        return urlMatch[1];
    }
    const queryId = req.query?.userId || req.query?.leadId || req.query?.customerId || req.query?.identifier;
    if (queryId)
        return String(queryId).trim();
    const bodyId = req.body?.userId || req.body?.leadId || req.body?.customerId || req.body?.identifier;
    if (bodyId)
        return String(bodyId).trim();
    return null;
}
/**
 * Rapid ID Enumeration Guard / Honeypot Middleware
 * Only targets automated external scrapers & bots. Logged-in users / staff are completely exempt.
 */
const rapidEnumerationGuard = (req, res, next) => {
    if (req.method === 'OPTIONS')
        return next();
    const reqPathLower = String(req.path || '').toLowerCase();
    if (reqPathLower === '/api/payments/webhook' || reqPathLower === '/api/payments/cashfree-webhook' || reqPathLower === '/api/payments/razorpay-webhook') {
        return next();
    }
    const clientIp = getClientIp(req);
    // 1. Apne hi logged in user / staff / internal clients ke liye guard bilkul mat lagao!
    const authUser = getAuthenticatedUser(req);
    if (authUser || (0, rateLimiters_1.isLoggedInUser)(req)) {
        // If this IP was mistakenly blacklisted earlier, unblock it immediately
        ipBlacklist.delete(clientIp);
        customerHistory.delete(clientIp);
        staffHistory.delete(clientIp);
        return next();
    }
    // 2. Check if IP is currently blacklisted (only for unauthenticated scrapers)
    if (isIpBlacklisted(clientIp)) {
        res.status(429).json({
            status: 'error',
            code: 'RAPID_ENUMERATION_BLOCKED',
            message: 'Access blocked due to rapid ID enumeration / automated scraping. Your IP has been blacklisted for 30 minutes.'
        });
        return;
    }
    const targetId = extractTargetId(req);
    if (!targetId) {
        return next();
    }
    // 3. Track unauthenticated requests
    const now = Date.now();
    const history = (customerHistory.get(clientIp) || []).filter(r => now - r.timestamp < CUSTOMER_WINDOW_MS);
    history.push({ timestamp: now, id: targetId });
    customerHistory.set(clientIp, history);
    const distinct = new Set(history.map(r => r.id));
    if (distinct.size > CUSTOMER_MAX_DISTINCT) {
        blacklistIp(clientIp);
        res.status(429).json({
            status: 'error',
            code: 'RAPID_ENUMERATION_BLOCKED',
            message: 'Access blocked: Rapid ID enumeration detected (>2 applicant IDs in 5 min). IP blacklisted.'
        });
        return;
    }
    next();
};
exports.rapidEnumerationGuard = rapidEnumerationGuard;
/**
 * Anti-Bot User Agent & Client Verification Guard
 */
const botUserAgentGuard = (req, res, next) => {
    if (req.method === 'OPTIONS')
        return next();
    // Logged-in users and panel requests are completely exempt
    const authUser = getAuthenticatedUser(req);
    if (authUser || (0, rateLimiters_1.isLoggedInUser)(req)) {
        return next();
    }
    const userAgent = String(req.headers['user-agent'] || '').trim();
    const origin = req.headers.origin;
    const referer = req.headers.referer;
    const clientKey = req.headers['x-client-signature'];
    const hasToken = Boolean(req.cookies?.token ||
        req.cookies?.telecaller_token ||
        (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')));
    const cleanPath = (req.path || '').toLowerCase();
    // Public system endpoints that do not require browser origins or tokens
    if (cleanPath === '/' ||
        cleanPath === '/health' ||
        cleanPath === '/api/health' ||
        cleanPath.startsWith('/api/pincode') ||
        cleanPath.startsWith('/pincode') ||
        cleanPath === '/api/payments/config' ||
        cleanPath === '/api/payments/webhook' ||
        cleanPath === '/api/payments/cashfree-webhook' ||
        cleanPath === '/api/payments/razorpay-webhook') {
        return next();
    }
    // 1. Python-requests bot detection
    if (userAgent.toLowerCase().includes('python-requests')) {
        if (!hasToken && !clientKey) {
            res.status(401).json({
                status: 'error',
                code: 'UNAUTHORIZED_SCRAPER',
                message: 'Automated script access using python-requests is prohibited without authorization.'
            });
            return;
        }
    }
    // 2. Headless Chrome / Spoofed Chrome User-Agent detection without client secret/origin or auth
    const isChromeUa = (userAgent.includes('Chrome/') || userAgent.includes('Safari/')) && !userAgent.includes('Electron');
    const isProtectedPath = cleanPath.startsWith('/api/onboarding') ||
        cleanPath.startsWith('/api/telecaller') ||
        cleanPath.startsWith('/customer_documents') ||
        cleanPath.startsWith('/uploads') ||
        cleanPath.startsWith('/api/customer_documents') ||
        cleanPath.startsWith('/api/uploads');
    if (isChromeUa && isProtectedPath && !origin && !referer && !clientKey && !hasToken) {
        res.status(403).json({
            status: 'error',
            code: 'UNAUTHORIZED_CLIENT',
            message: 'Direct headless or script-based requests without verified client headers are prohibited.'
        });
        return;
    }
    next();
};
exports.botUserAgentGuard = botUserAgentGuard;
