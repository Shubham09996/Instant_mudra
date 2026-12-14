"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.antiScraperMiddleware = exports.getClientIp = exports.clearBlacklist = exports.ipActivityTracker = exports.blacklistedIps = void 0;
// Blacklist store: IP -> expiry timestamp (Date.now() + 30 minutes)
exports.blacklistedIps = new Map();
exports.ipActivityTracker = new Map();
// Manual blacklist flush helper
const clearBlacklist = () => {
    exports.blacklistedIps.clear();
    exports.ipActivityTracker.clear();
};
exports.clearBlacklist = clearBlacklist;
// Initial cleanup on boot
(0, exports.clearBlacklist)();
// Helper to get client IP
const getClientIp = (req) => {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string') {
        return forwarded.split(',')[0].trim();
    }
    return req.ip || req.socket.remoteAddress || 'unknown';
};
exports.getClientIp = getClientIp;
/**
 * Layer 6 Anti-Scraper & Rapid Enumeration Guard Middleware
 * Protects customer-facing endpoints against aggressive enumeration while allowing
 * staff portals (Team Leader, Telecaller, Admin) and verified clients full operational capacity.
 */
const antiScraperMiddleware = (req, res, next) => {
    const clientIp = (0, exports.getClientIp)(req);
    const now = Date.now();
    const isLocalhost = clientIp === '127.0.0.1' ||
        clientIp === '::1' ||
        clientIp === '::ffff:127.0.0.1' ||
        clientIp === 'localhost' ||
        clientIp.startsWith('127.');
    // 1. Check if IP is currently blacklisted (skip completely for localhost)
    if (!isLocalhost) {
        const bannedUntil = exports.blacklistedIps.get(clientIp);
        if (bannedUntil) {
            if (bannedUntil > now) {
                res.status(429).json({
                    status: 'error',
                    code: 'RAPID_ENUMERATION_BLOCKED',
                    message: 'Automated rapid ID enumeration detected. IP has been temporarily blacklisted.'
                });
                return;
            }
            else {
                // Expiry passed, unban
                exports.blacklistedIps.delete(clientIp);
                exports.ipActivityTracker.delete(clientIp);
            }
        }
    }
    // 2. Determine Staff / Internal Desk or Authenticated status
    const clientKey = req.headers['x-client-signature'] || req.headers['x-friendlysalary-client-key'] || req.headers['x-client-security-key'];
    const validKeys = [
        process.env.CLIENT_SECURITY_KEY,
        'FS-SEC-2026-LIVE-TOKEN-friendlysalary.in',
        'FriendlySalaryClientSecuritySecret2026!'
    ].filter(Boolean);
    const hasClientKey = Boolean(clientKey && validKeys.includes(String(clientKey)));
    const hasAuth = Boolean(req.cookies?.token ||
        req.cookies?.tl_token ||
        req.cookies?.telecaller_token ||
        req.headers['x-telecaller-token'] ||
        req.headers['x-auth-token'] ||
        (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')));
    const isStaffRoute = Boolean(req.path.startsWith('/tl') ||
        req.path.startsWith('/telecaller') ||
        req.path.startsWith('/admin') ||
        req.path.startsWith('/api/v1/tl') ||
        req.path.startsWith('/tl/api') ||
        req.baseUrl?.includes('/tl') ||
        req.baseUrl?.includes('/telecaller') ||
        req.originalUrl?.includes('/tl/') ||
        req.originalUrl?.includes('/telecaller/'));
    // 3. Sliding Window Rapid ID Enumeration Tracker
    // ONLY enforce on unauthenticated, external public customer endpoints
    if (!isLocalhost && !isStaffRoute && !hasAuth && !hasClientKey) {
        let targetId = null;
        if (req.params?.id)
            targetId = String(req.params.id);
        else if (req.params?.userId)
            targetId = String(req.params.userId);
        else if (req.params?.leadId)
            targetId = String(req.params.leadId);
        else if (req.query?.id)
            targetId = String(req.query.id);
        else if (req.query?.userId)
            targetId = String(req.query.userId);
        else if (req.query?.leadId)
            targetId = String(req.query.leadId);
        else {
            const pathMatch = req.path.match(/\/(?:leads?|users?|applicants?|customers?|customer_documents|documents|accounts)\/([0-9a-zA-Z_-]+)/i);
            if (pathMatch && pathMatch[1] && !pathMatch[1].endsWith('.html') && !pathMatch[1].endsWith('.js')) {
                targetId = pathMatch[1];
            }
        }
        if (targetId) {
            let tracker = exports.ipActivityTracker.get(clientIp);
            if (!tracker) {
                tracker = { entries: [] };
                exports.ipActivityTracker.set(clientIp, tracker);
            }
            const windowMs = 5 * 60 * 1000; // 5 mins
            const threshold = 15; // Raised threshold to avoid false positives
            // Prune expired entries
            tracker.entries = tracker.entries.filter(e => now - e.timestamp < windowMs);
            // Record this ID touch
            tracker.entries.push({ id: targetId, timestamp: now });
            // Count distinct IDs in current window
            const distinctIds = new Set(tracker.entries.map(e => e.id));
            if (distinctIds.size > threshold) {
                // Trigger Blacklist for 30 minutes!
                const banDuration = 30 * 60 * 1000;
                exports.blacklistedIps.set(clientIp, now + banDuration);
                exports.ipActivityTracker.delete(clientIp);
                res.status(429).json({
                    status: 'error',
                    code: 'RAPID_ENUMERATION_BLOCKED',
                    message: 'Automated rapid ID enumeration detected. IP has been temporarily blacklisted.'
                });
                return;
            }
        }
    }
    // 4. Payment and gateway webhooks bypass browser origin checks
    if (req.path.includes('webhook')) {
        return next();
    }
    const userAgent = String(req.headers['user-agent'] || '').trim().toLowerCase();
    // 5. Reject default scraper User-Agents (python-requests, curl, wget, scrapy, urllib) unless local or staff/signed
    if (!isLocalhost && !isStaffRoute) {
        const scraperKeywords = ['python-requests', 'curl', 'wget', 'scrapy', 'urllib', 'aiohttp', 'httpx'];
        const isScraperAgent = scraperKeywords.some(keyword => userAgent.includes(keyword));
        if (isScraperAgent && !hasClientKey && !hasAuth) {
            res.status(403).json({
                status: 'error',
                code: 'UNAUTHORIZED_CLIENT',
                message: 'Automated scraping tools are strictly blocked. Use verified client headers.'
            });
            return;
        }
        // 6. Direct unauthenticated probe rejection
        const isBrowserClaim = userAgent.includes('mozilla') || userAgent.includes('chrome') || userAgent.includes('safari');
        const origin = req.headers.origin;
        const referer = req.headers.referer;
        const isApiRoute = req.path.startsWith('/api') || req.path.startsWith('/TLCTL/api') || req.path.startsWith('/tlctl/api');
        if (isBrowserClaim && !origin && !referer && !hasAuth && !hasClientKey && isApiRoute) {
            if (req.method !== 'GET' || req.path.includes('/user') || req.path.includes('/lead') || req.path.includes('/auth')) {
                res.status(403).json({
                    status: 'error',
                    code: 'UNAUTHORIZED_CLIENT',
                    message: 'Direct API access without verified client origin or signature is prohibited.'
                });
                return;
            }
        }
    }
    next();
};
exports.antiScraperMiddleware = antiScraperMiddleware;
