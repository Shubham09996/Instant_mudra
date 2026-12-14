// ==============================================================================
// IN-MEMORY DUAL TTL CACHE WITH MUTATION INVALIDATION
// Provides Sub-Millisecond (<1ms) Response Latency for Aggregation & Dashboard
// ==============================================================================

export class MemoryCache {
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

export const memoryCache = new MemoryCache(1000);

// GET Cache Middleware with Strict User & Role Namespacing
export function apiCacheMiddleware(ttlSeconds = 15, cacheGroup = "") {
  return (req, res, next) => {
    if (req.method !== "GET") return next();
    if (req.headers["x-refresh"] === "true" || req.query.refresh === "true") return next();

    // STRICT USER, ROLE & BRANCH ISOLATION IN CACHE KEY
    // Guarantees zero cross-user cache leakage (each staff member only sees their personalized response)
    const userId = req.user?.id || req.userId || req.staffUser?.id || "anon";
    const userRole = String(req.user?.dbRole || req.user?.role || req.staffUser?.role || "anon").toUpperCase();
    const branchId = req.user?.branch_id || "0";
    const cacheKey = `${cacheGroup}:u_${userId}:r_${userRole}:b_${branchId}:${req.originalUrl || req.url}`;

    const cachedData = memoryCache.get(cacheKey);
    if (cachedData) {
      res.setHeader("X-Cache", "HIT");
      return res.status(200).json(cachedData);
    }
    res.setHeader("X-Cache", "MISS");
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

// Invalidation on POST/PUT/DELETE
export function invalidateCacheMiddleware(prefixes = ["/dashboard", "/staff", "/leads", "/loans"]) {
  return (req, res, next) => {
    if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
      const originalJson = res.json.bind(res);
      res.json = (body) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          memoryCache.clear();
          for (const prefix of prefixes) memoryCache.invalidatePrefix(prefix);
        }
        return originalJson(body);
      };
    }
    next();
  };
}
