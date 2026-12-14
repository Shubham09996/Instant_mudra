/**
 * ==============================================================================
 * High-Performance Dual In-Memory TTL Cache & Invalidation Middleware
 * Supports sub-millisecond aggregation and KPI responses with automated invalidation
 * ==============================================================================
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
    this.cache.set(key, { data, expiry: Date.now() + ttlSeconds * 1000 });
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

const memoryCache = new MemoryCache(1000);

/**
 * GET Cache Middleware:
 * Caches successful JSON responses in-memory with custom TTL
 */
function apiCacheMiddleware(ttlSeconds = 15, cacheGroup = '') {
  return (req, res, next) => {
    if (req.method !== 'GET') return next();
    // Do not cache sensitive auth or heartbeat endpoints
    const pathLower = (req.originalUrl || req.url || '').toLowerCase();
    if (pathLower.includes('/auth') || pathLower.includes('/heartbeat')) return next();
    if (req.headers['x-refresh'] === 'true' || req.query.refresh === 'true') return next();

    const tokenPart = (req.headers.authorization || '').slice(-10);
    const cacheKey = `${cacheGroup}:${req.originalUrl || req.url}:${tokenPart}`;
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

/**
 * Invalidation on POST/PUT/PATCH/DELETE:
 * Automatically purges cache keys matching affected resource prefixes
 */
function invalidateCacheMiddleware(prefixes = ['/dashboard', '/staff', '/leads', '/loans', '/disbursals', '/statements', '/repayments']) {
  return (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const originalJson = res.json.bind(res);
      res.json = (body) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          for (const prefix of prefixes) memoryCache.invalidatePrefix(prefix);
        }
        return originalJson(body);
      };
    }
    next();
  };
}

module.exports = {
  MemoryCache,
  memoryCache,
  apiCacheMiddleware,
  invalidateCacheMiddleware,
};
