/**
 * High-Performance API Cache Middleware for Friendly Salary Master Admin
 * Prevents redundant database query storms on frequently polled endpoints (Dashboard, Staff, Branches, System).
 * Delivers sub-millisecond responses on cache hit while maintaining data freshness with short TTLs and automatic mutation invalidation.
 */

class MemoryCache {
  constructor(maxItems = 1000) {
    this.cache = new Map();
    this.maxItems = maxItems;
    this.hits = 0;
    this.misses = 0;
  }

  get(key) {
    const entry = this.cache.get(key);
    if (!entry) {
      this.misses++;
      return null;
    }
    if (Date.now() > entry.expiry) {
      this.cache.delete(key);
      this.misses++;
      return null;
    }
    this.hits++;
    return entry.data;
  }

  set(key, data, ttlSeconds = 30) {
    // Evict oldest entries if cache exceeds max size to prevent memory leaks
    if (this.cache.size >= this.maxItems) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }

    this.cache.set(key, {
      data,
      expiry: Date.now() + (ttlSeconds * 1000)
    });
  }

  invalidatePrefix(prefix) {
    let count = 0;
    for (const key of this.cache.keys()) {
      if (key.includes(prefix)) {
        this.cache.delete(key);
        count++;
      }
    }
    return count;
  }

  clear() {
    this.cache.clear();
  }

  stats() {
    return {
      size: this.cache.size,
      maxItems: this.maxItems,
      hits: this.hits,
      misses: this.misses,
      hitRate: this.hits + this.misses > 0 ? ((this.hits / (this.hits + this.misses)) * 100).toFixed(1) + '%' : '0%'
    };
  }
}

export const memoryCache = new MemoryCache(1000);

/**
 * Express middleware to cache GET requests for a given TTL in seconds
 * @param {number} ttlSeconds - Time-to-live in seconds (default: 15)
 * @param {string} [cacheGroup] - Optional group name for targeted invalidation
 */
export function apiCacheMiddleware(ttlSeconds = 15, cacheGroup = '') {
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
    const cacheKey = `${cacheGroup || 'admin'}:${req.originalUrl || req.url}:${tokenPart}`;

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
 * Automatically clears associated cache groups when data is modified.
 */
export function invalidateCacheMiddleware(prefixes = ['/dashboard', '/staff', '/users', '/customers', '/leads', '/applications', '/loans', '/branches']) {
  return (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const originalJson = res.json.bind(res);
      res.json = (body) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          // Invalidate relevant caches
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

export default {
  memoryCache,
  apiCacheMiddleware,
  invalidateCacheMiddleware
};
