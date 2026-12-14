"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.clearIpBlacklist = exports.rapidEnumerationGuard = exports.ipBlacklistGuard = exports.getClientIp = exports.isUserLoggedIn = exports.ipBlacklist = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));

exports.ipBlacklist = new Map();
const accessTracker = new Map();

const JWT_SECRETS = [
    process.env.JWT_SECRET,
    'FriendlySalarySuperSecureSecretKey2026!',
    'friendlysalary_super_secret_jwt_key_2026',
    'your_long_random_secret'
].filter(Boolean);

const isUserLoggedIn = (req) => {
    const user = req.user || req.telecaller;
    if (user && (user.id || user.userId || user.managerId || user.email)) {
        return true;
    }

    const reqCookies = req.cookies || {};
    const token = reqCookies.token || reqCookies.credit_token || reqCookies.telecaller_token;
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const candidateToken = token || bearerToken;

    if (candidateToken) {
        for (const secret of JWT_SECRETS) {
            try {
                const decoded = jsonwebtoken_1.default.verify(candidateToken, secret);
                if (decoded && (decoded.id || decoded.userId || decoded.managerId || decoded.mobile || decoded.email || decoded.role || decoded.sub)) {
                    req.user = decoded;
                    return true;
                }
            } catch {}
        }
    }

    return false;
};
exports.isUserLoggedIn = isUserLoggedIn;

const getClientIp = (req) => {
    const forwarded = req.headers['x-forwarded-for'];
    if (forwarded) {
        const ips = Array.isArray(forwarded) ? forwarded[0] : forwarded.split(',')[0];
        return ips.trim();
    }
    return req.socket.remoteAddress || req.ip || '127.0.0.1';
};
exports.getClientIp = getClientIp;

/**
 * LAYER 6: Global IP Blacklist Gate
 * CRITICAL RULE: IP block is strictly for logged-out / unauthenticated users.
 * Logged-in staff and applicants are NEVER blocked.
 */
const ipBlacklistGuard = (req, res, next) => {
    const clientIp = (0, exports.getClientIp)(req);
    const blacklistedUntil = exports.ipBlacklist.get(clientIp);

    if (blacklistedUntil) {
        if (Date.now() < blacklistedUntil) {
            if (req.path.startsWith('/api/test/') || req.path.startsWith('/loan-action/') || req.path.startsWith('/sanction/') || req.path.startsWith('/api/credit-management') || req.path.startsWith('/CRDPANEL')) {
                return next();
            }

            // If the user has a valid logged-in session, bypass the IP block!
            if ((0, exports.isUserLoggedIn)(req)) {
                return next();
            }

            return res.status(429).json({
                status: 'error',
                code: 'RAPID_ENUMERATION_BLOCKED',
                message: 'Too many requests. Automated scraping and rapid ID enumeration detected. IP blacklisted for 30 minutes.'
            });
        } else {
            exports.ipBlacklist.delete(clientIp);
        }
    }

    next();
};
exports.ipBlacklistGuard = ipBlacklistGuard;

/**
 * LAYER 6: Rapid ID Enumeration Detector
 * Tracks distinct IDs queried. If an unauthenticated user queries > 2 distinct applicant IDs
 * within 5 minutes, their IP is blacklisted for 30 minutes.
 * Logged-in users are completely exempt from IP blocking.
 */
const rapidEnumerationGuard = (req, res, next) => {
    // Never block internal Credit CRM or panel routes
    const url = req.originalUrl || req.url || req.path || '';
    if (url.includes('/credit-management') || url.includes('/CRDPANEL')) {
        return next();
    }
    // If user is logged in, DO NOT block their IP
    if ((0, exports.isUserLoggedIn)(req)) {
        return next();
    }

    const rawId = req.params?.userId || req.params?.leadId || req.params?.id;
    let targetId = rawId ? String(rawId).trim() : null;

    if (!targetId) {
        const searchStr = req.originalUrl || req.url || req.path || '';
        const match = searchStr.match(/\/(?:leads?|users?|customer_documents|documents|onboarding\/user-data|onboarding\/dashboard|user-data|dashboard)\/([a-zA-Z0-9_-]+)/i);
        if (match && match[1]) {
            targetId = match[1];
        }
    }

    if (targetId) {
        const clientIp = (0, exports.getClientIp)(req);
        const now = Date.now();
        const windowMs = 5 * 60 * 1000; // 5 minutes

        const existingHistory = accessTracker.get(clientIp) || [];
        const recentHistory = existingHistory.filter(item => now - item.timestamp < windowMs);
        recentHistory.push({ id: targetId, timestamp: now });
        accessTracker.set(clientIp, recentHistory);

        const distinctIds = new Set(recentHistory.map(item => item.id));

        if (distinctIds.size > 2) {
            exports.ipBlacklist.set(clientIp, now + 30 * 60 * 1000);
            return res.status(429).json({
                status: 'error',
                code: 'RAPID_ENUMERATION_BLOCKED',
                message: 'Too many requests. Automated scraping and rapid ID enumeration detected. IP blacklisted for 30 minutes.'
            });
        }
    }

    next();
};
exports.rapidEnumerationGuard = rapidEnumerationGuard;

const clearIpBlacklist = (ip) => {
    if (ip) {
        exports.ipBlacklist.delete(ip);
        accessTracker.delete(ip);
    } else {
        exports.ipBlacklist.clear();
        accessTracker.clear();
    }
};
exports.clearIpBlacklist = clearIpBlacklist;
