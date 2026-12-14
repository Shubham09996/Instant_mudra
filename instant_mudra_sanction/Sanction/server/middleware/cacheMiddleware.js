"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.invalidateCacheMiddleware = exports.apiCacheMiddleware = exports.memoryCache = exports.MemoryCache = void 0;
const crypto_1 = require("crypto");

/**
 * High-Performance Dual In-Memory TTL Cache with Mutation Invalidation
 * Provides sub-millisecond responses for read-heavy dashboard and leads queries.
 */
class MemoryCache {
    constructor(maxItems = 1000) {
        this.cache = new Map();
        this.maxItems = maxItems;
    }
    get(key) {
        const entry = this.cache.get(key);
        if (!entry) return null;
        if (Date.now() > entry.expiry) {
            this.cache.delete(key);
            return null;
        }
        return entry.data;
    }
    set(key, data, ttlSeconds = 15) {
        if (this.cache.size >= this.maxItems) {
            const oldestKey = this.cache.keys().next().value;
            if (oldestKey) this.cache.delete(oldestKey);
        }
        this.cache.set(key, { data, expiry: Date.now() + (ttlSeconds * 1000) });
    }
    invalidatePrefix(prefix) {
        for (const key of this.cache.keys()) {
            if (key.includes(prefix)) this.cache.delete(key);
        }
    }
    clear() {
        this.cache.clear();
    }
}
exports.MemoryCache = MemoryCache;

const memoryCache = new MemoryCache(1000);
exports.memoryCache = memoryCache;

/**
 * GET Cache Middleware: Delivers cached responses with X-Cache: HIT / MISS
 */
function apiCacheMiddleware(ttlSeconds = 15, cacheGroup = '') {
    return (req, res, next) => {
        if (req.method !== 'GET') return next();
        if (req.headers['x-refresh'] === 'true' || req.query.refresh === 'true') return next();
        const rawToken = String(req.headers.authorization || req.headers['x-auth-token'] || req.cookies?.credit_token || '');
        const tokenHash = rawToken ? (0, crypto_1.createHash)('sha256').update(rawToken).digest('hex').slice(0, 12) : 'no-token';
        const userPart = req.user
            ? `${req.user.managerId || req.user.id || '0'}:${String(req.user.role || '').toUpperCase()}`
            : 'anon';
        const cacheKey = `${cacheGroup}:${userPart}:${tokenHash}:${req.originalUrl || req.url}`;
        const cachedData = memoryCache.get(cacheKey);
        if (cachedData) {
            res.setHeader('X-Cache', 'HIT');
            return res.status(200).json(cachedData);
        }
        res.setHeader('X-Cache', 'MISS');
        const originalJson = res.json.bind(res);
        res.json = (body) => {
            if (res.statusCode === 200 && body && body.success !== false) {
                memoryCache.set(cacheKey, body, ttlSeconds);
            }
            return originalJson(body);
        };
        next();
    };
}
exports.apiCacheMiddleware = apiCacheMiddleware;

/**
 * Mutation Invalidation Middleware: Purges cached keys on state changes
 */
function invalidateCacheMiddleware(prefixes = ['/dashboard', '/staff', '/leads', '/loans', '/credit-management']) {
    return (req, res, next) => {
        if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
            const originalJson = res.json.bind(res);
            res.json = (body) => {
                if (res.statusCode >= 200 && res.statusCode < 300) {
                    for (const prefix of prefixes) {
                        memoryCache.invalidatePrefix(prefix);
                    }
                }
                return originalJson(body);
            };
        }
        next();
    };
}
exports.invalidateCacheMiddleware = invalidateCacheMiddleware;
