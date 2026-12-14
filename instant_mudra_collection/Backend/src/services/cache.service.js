/**
 * Cache Management & Real-Time Invalidation Service
 * Provides thread-safe in-memory caching with TTL and immediate cache invalidation
 * for Dashboard, Loan Accounts, and Collection Panel views.
 */

const { memoryCache } = require('../middlewares/cache.middleware');

class CacheService {
  constructor() {
    this.store = new Map();
    this.lastInvalidatedAt = Date.now();
  }

  /**
   * Store a value in cache with TTL (in seconds)
   */
  set(key, value, ttlSeconds = 60) {
    const expiresAt = Date.now() + (ttlSeconds * 1000);
    this.store.set(key, { value, expiresAt });
  }

  /**
   * Retrieve a value from cache if not expired
   */
  get(key) {
    const item = this.store.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return item.value;
  }

  /**
   * Invalidate a specific key or pattern
   */
  del(key) {
    this.store.delete(key);
  }

  /**
   * Clear all cache entries
   */
  clear() {
    this.store.clear();
    this.lastInvalidatedAt = Date.now();
  }

  /**
   * Invalidate dashboard and collection panel caches
   * Broadcasts invalidation timestamp so all officers and telecallers see latest data
   */
  invalidateDashboardCache(loanId = null) {
    this.clear();
    memoryCache.clear();
    global.lastDashboardCacheInvalidation = this.lastInvalidatedAt;
    console.log(
      `⚡ [CACHE INVALIDATION] Dashboard & Collection Panel cache invalidated at ${new Date(this.lastInvalidatedAt).toISOString()}` +
      (loanId ? ` (Triggered by Loan: ${loanId})` : '')
    );
  }
}

const cacheInstance = new CacheService();

module.exports = {
  CacheService: cacheInstance,
  invalidateDashboardCache: (loanId) => cacheInstance.invalidateDashboardCache(loanId),
};

