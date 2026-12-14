import jwt from 'jsonwebtoken';
// In-memory blacklisted IPs (IP -> expiry details)
const blacklistedIps = new Map();
// In-memory sliding window of ID queries by IP (IP -> list of accessed IDs with timestamp)
const loggedOutAccessMap = new Map();
const ENUMERATION_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const BLACKLIST_DURATION_MS = 30 * 60 * 1000; // 30 minutes
const MAX_LOGGED_OUT_DISTINCT_IDS = 2; // > 2 triggers block
export function getClientIp(req) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string') {
        return forwarded.split(',')[0].trim();
    }
    return req.socket.remoteAddress || req.ip || '127.0.0.1';
}
/**
 * Checks if the request comes from an authenticated / logged-in user.
 * Verified via req.user or valid JWT in cookie/header.
 */
export function isUserLoggedIn(req) {
    if (req.user || req.staffUser) {
        return true;
    }
    const token = req.cookies?.token ||
        req.cookies?.friendlysalary_token ||
        req.cookies?.telecaller_token ||
        (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')
            ? req.headers.authorization.slice(7).trim()
            : null) ||
        (typeof req.query?.token === 'string' ? req.query.token.trim() : null) ||
        (typeof req.query?.auth_token === 'string' ? req.query.auth_token.trim() : null) ||
        (typeof req.query?.credit_auth_token === 'string' ? req.query.credit_auth_token.trim() : null);
    if (!token)
        return false;
    const secret = process.env.JWT_SECRET;
    if (!secret)
        return false;
    try {
        const decoded = jwt.verify(token, secret);
        if (decoded && typeof decoded === 'object') {
            req.user = req.user || decoded;
            return true;
        }
    }
    catch {
        return false;
    }
    return false;
}
/**
 * Extracts candidate target IDs being queried from URL path or query params.
 */
function extractTargetId(req) {
    if (req.params?.id)
        return String(req.params.id);
    if (req.params?.userId)
        return String(req.params.userId);
    if (req.query?.id)
        return String(req.query.id);
    if (req.query?.userId)
        return String(req.query.userId);
    const rawPath = req.path || '';
    // Document and evidence streaming routes - do not treat multiple photos of same customer as distinct attacks
    if (rawPath.includes('/documents/file/') ||
        rawPath.includes('/customer_documents/') ||
        rawPath.includes('/fi_documents/') ||
        rawPath.includes('/uploads/')) {
        const leadMatch = rawPath.match(/(?:LEAD|lead)[-_]?([0-9]{3,10})/i);
        if (leadMatch && leadMatch[1]) {
            return `lead_${leadMatch[1]}`;
        }
        const userMatch = rawPath.match(/(?:userID|user)[-_]?([0-9]{1,10})/i);
        if (userMatch && userMatch[1]) {
            return `user_${userMatch[1]}`;
        }
        return null;
    }
    // Match /leads/123, /lead/123, /applicant/123, /users/123, etc.
    const pathIdMatch = rawPath.match(/\/(?:leads|lead|applicant|applicants|users|user)\/([a-zA-Z0-9_-]+)/i);
    if (pathIdMatch && pathIdMatch[1]) {
        const id = pathIdMatch[1].toLowerCase();
        if (['documents', 'file', 'team', 'upload', 'action', 'cam', 'public-upload', 'field-details'].includes(id)) {
            return null;
        }
        return pathIdMatch[1];
    }
    // Match filenames containing IDs like 1119_pan.pdf, PAN_1119.html, AADHAAR_1119.json
    const fileIdMatch = rawPath.match(/(?:^|\/|_)([0-9]{2,10})(?:_[a-z0-9]+)?\.(?:pdf|png|jpg|jpeg|json|html)/i);
    if (fileIdMatch && fileIdMatch[1]) {
        return fileIdMatch[1];
    }
    return null;
}
/**
 * Anti-Scraping Honeypot / Rapid ID Enumeration Guard.
 * NOTE: As explicitly required, IP blocking logic ONLY applies to logged-out users, NOT logged-in users.
 */
export function antiScraperMiddleware(req, res, next) {
    const ip = getClientIp(req);
    const now = Date.now();
    // Test suite / Admin unblock hook
    if (process.env.CLIENT_SECURITY_KEY &&
        req.headers['x-reset-blacklist'] === process.env.CLIENT_SECURITY_KEY) {
        clearBlacklist(ip);
        return next();
    }
    // 1. Check if this IP is already blacklisted
    const blacklistInfo = blacklistedIps.get(ip);
    if (blacklistInfo) {
        if (now < blacklistInfo.expiresAt) {
            // If a logged-in user makes a request from this IP, allow them through and unblock IP
            if (isUserLoggedIn(req)) {
                blacklistedIps.delete(ip);
                return next();
            }
            const remainingMin = Math.ceil((blacklistInfo.expiresAt - now) / 60000);
            res.status(429).json({
                status: 'error',
                code: 'RAPID_ENUMERATION_BLOCKED',
                message: `Rapid ID enumeration detected. IP address blacklisted. Try again in ${remainingMin} minutes.`,
                retryAfterMinutes: remainingMin,
            });
            return;
        }
        else {
            // Blacklist expired, remove it
            blacklistedIps.delete(ip);
        }
    }
    // 2. IMPORTANT: If user is logged in, EXEMPT them from ID enumeration tracking and IP blocks
    if (isUserLoggedIn(req)) {
        if (blacklistedIps.has(ip)) {
            blacklistedIps.delete(ip);
        }
        return next();
    }
    // 3. User is LOGGED OUT: monitor for sequential/rapid ID scanning
    const targetId = extractTargetId(req);
    if (!targetId) {
        return next();
    }
    // Get or initialize window for this IP
    let records = loggedOutAccessMap.get(ip) || [];
    // Prune entries older than ENUMERATION_WINDOW_MS
    records = records.filter((r) => now - r.timestamp < ENUMERATION_WINDOW_MS);
    // Add the current access
    records.push({ id: targetId, timestamp: now });
    loggedOutAccessMap.set(ip, records);
    // Count distinct IDs accessed within window
    const distinctIds = new Set(records.map((r) => r.id));
    if (distinctIds.size > MAX_LOGGED_OUT_DISTINCT_IDS) {
        // Blacklist this IP for 30 minutes
        const expiresAt = now + BLACKLIST_DURATION_MS;
        blacklistedIps.set(ip, {
            blockedAt: now,
            expiresAt,
            reason: `Logged-out rapid enumeration: accessed ${distinctIds.size} distinct IDs in 5 min`,
        });
        // Clean tracking map for this IP
        loggedOutAccessMap.delete(ip);
        res.status(429).json({
            status: 'error',
            code: 'RAPID_ENUMERATION_BLOCKED',
            message: 'Rapid ID enumeration detected. IP address blacklisted for 30 minutes.',
            retryAfterMinutes: 30,
        });
        return;
    }
    next();
}
// Utility functions for management & testing
export function isIpBlacklisted(ip) {
    const entry = blacklistedIps.get(ip);
    if (!entry)
        return false;
    if (Date.now() > entry.expiresAt) {
        blacklistedIps.delete(ip);
        return false;
    }
    return true;
}
export function blacklistIp(ip, durationMs = BLACKLIST_DURATION_MS, reason = 'MANUAL_OR_HONEYPOT') {
    blacklistedIps.set(ip, {
        blockedAt: Date.now(),
        expiresAt: Date.now() + durationMs,
        reason,
    });
}
export function clearBlacklist(ip) {
    if (ip) {
        blacklistedIps.delete(ip);
        loggedOutAccessMap.delete(ip);
    }
    else {
        blacklistedIps.clear();
        loggedOutAccessMap.clear();
    }
}
