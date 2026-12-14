"use strict";
/**
 * Ultra-fast In-Memory TTL Cache for Team Leader Analytics & Aggregates.
 * Eliminates redundant database roundtrips during rapid polling and tab switches.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.memoryCache = void 0;
class MemoryCache {
    store = new Map();
    maxItems = 500;
    get(key) {
        const entry = this.store.get(key);
        if (!entry)
            return null;
        if (Date.now() > entry.expiresAt) {
            this.store.delete(key);
            return null;
        }
        return entry.data;
    }
    set(key, data, ttlSeconds = 10) {
        // Evict oldest entries if capacity reached
        if (this.store.size >= this.maxItems) {
            const firstKey = this.store.keys().next().value;
            if (firstKey)
                this.store.delete(firstKey);
        }
        this.store.set(key, {
            data,
            expiresAt: Date.now() + ttlSeconds * 1000
        });
    }
    invalidate(pattern) {
        if (!pattern) {
            this.store.clear();
            return;
        }
        for (const key of this.store.keys()) {
            if (key.includes(pattern)) {
                this.store.delete(key);
            }
        }
    }
    size() {
        return this.store.size;
    }
}
exports.memoryCache = new MemoryCache();
exports.default = exports.memoryCache;
