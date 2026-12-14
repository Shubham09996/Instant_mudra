/**
 * In-Memory High-Speed API Response Cache Middleware
 * Prevents redundant database query storms on frequently polled endpoints (e.g., Dashboard, Staff, Accountant).
 * Delivers sub-5ms responses on cache hit while maintaining data freshness with short TTLs and automatic mutation invalidation.
 */

class MemoryCache {
  constructor() {
    this.cache = new Map();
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

  set(key, data, ttlSeconds = 30) {
    // Prevent memory leaks: cap cache entries at 500
    if (this.cache.size > 500) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }

    this.cache.set(key, {
      data,
      expiry: Date.now() + (ttlSeconds * 1000)
    });
  }

  invalidatePrefix(prefix) {
    for (const key of this.cache.keys()) {
      if (key.includes(prefix)) {
        this.cache.delete(key);
      }
    }
  }

  clear() {
    this.cache.clear();
  }
}

export const memoryCache = new MemoryCache();

/**
 * Express middleware to cache GET requests for a given TTL in seconds
 * @param {number} ttlSeconds - Time-to-live in seconds (default: 20)
 * @param {string} [cacheGroup] - Optional group name for targeted invalidation
 */
export function apiCacheMiddleware(ttlSeconds = 20, cacheGroup = '') {
  return (req, res, next) => {
    // Only cache safe idempotent GET/HEAD requests
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return next();
    }

    // Bypass cache if client explicitly asks to refresh
    const cacheControl = req.headers['cache-control'] || '';
    const forceRefresh = req.headers['x-refresh'] === 'true' || req.query.refresh === 'true' || cacheControl.includes('no-cache');
    if (forceRefresh) {
      return next();
    }

    const authHeader = req.headers.authorization || '';
    const tokenPart = authHeader.slice(-10); // user-scoped isolation
    const cacheKey = `${cacheGroup || 'api'}:${req.originalUrl || req.url}:${tokenPart}`;

    const cachedData = memoryCache.get(cacheKey);
    if (cachedData) {
      res.setHeader('X-Cache', 'HIT');
      res.setHeader('X-Cache-TTL', `${ttlSeconds}s`);
      return res.status(200).json(cachedData);
    }

    res.setHeader('X-Cache', 'MISS');

    // Intercept res.json to capture response payload
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      // Only cache successful 200 responses
      if (res.statusCode === 200 && body && body.success !== false) {
        memoryCache.set(cacheKey, body, ttlSeconds);
      }
      return originalJson(body);
    };

    next();
  };
}

/**
 * Invalidation middleware for mutation routes (POST, PUT, PATCH, DELETE)
 * Automatically clears associated cache groups.
 */
export function invalidateCacheMiddleware(prefixes = ['/dashboard', '/staff', '/users', '/customers', '/loans']) {
  return (req, res, next) => {
    const originalSend = res.send.bind(res);
    res.send = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        prefixes.forEach(prefix => memoryCache.invalidatePrefix(prefix));
      }
      return originalSend(body);
    };
    next();
  };
}
