"use strict";

const db_1 = require("../config/db");

const MEMORY_CACHE = new Map();
const MAX_MEMORY_ENTRIES = 2000;
let cacheTableEnsured = false;

async function ensureApiLookupCacheTable() {
    if (cacheTableEnsured) return true;
    try {
        const [tables] = await db_1.default.query("SHOW TABLES LIKE 'api_lookup_cache'");
        if (!Array.isArray(tables) || tables.length === 0) {
            await db_1.default.query(`
                CREATE TABLE IF NOT EXISTS api_lookup_cache (
                    cache_key VARCHAR(191) NOT NULL PRIMARY KEY,
                    api_type VARCHAR(64) NOT NULL,
                    is_error TINYINT(1) NOT NULL DEFAULT 0,
                    response_json LONGTEXT NOT NULL,
                    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    expires_at DATETIME NULL,
                    INDEX idx_lookup_type_exp (api_type, expires_at)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            `);
        }
        cacheTableEnsured = true;
        return true;
    } catch (err) {
        console.warn("[apiLookupCache] Table check/create notice:", err?.message || err);
        return false;
    }
}

function normalizeKeys(keys) {
    const arr = Array.isArray(keys) ? keys : [keys];
    return [...new Set(arr.map((k) => String(k || "").trim()).filter(Boolean))];
}

function setMemoryEntry(key, value, expiresAtMs) {
    if (MEMORY_CACHE.size >= MAX_MEMORY_ENTRIES) {
        const firstKey = MEMORY_CACHE.keys().next().value;
        if (firstKey !== undefined) MEMORY_CACHE.delete(firstKey);
    }
    MEMORY_CACHE.set(key, { value, expiresAtMs });
}

/**
 * Fetch cached API result by one or more O(1) lookup keys.
 */
async function getCachedLookup(keys) {
    const keyList = normalizeKeys(keys);
    if (keyList.length === 0) return null;

    const now = Date.now();
    for (const k of keyList) {
        const mem = MEMORY_CACHE.get(k);
        if (mem) {
            if (!mem.expiresAtMs || mem.expiresAtMs > now) {
                return mem.value;
            }
            MEMORY_CACHE.delete(k);
        }
    }

    try {
        const ok = await ensureApiLookupCacheTable();
        if (!ok) return null;
        const placeholders = keyList.map(() => "?").join(",");
        const [rows] = await db_1.default.query(
            `SELECT cache_key, api_type, is_error, response_json, created_at, expires_at
             FROM api_lookup_cache
             WHERE cache_key IN (${placeholders})
               AND (expires_at IS NULL OR expires_at > NOW())
             ORDER BY created_at DESC
             LIMIT 1`,
            keyList
        );
        if (!Array.isArray(rows) || rows.length === 0) return null;
        const row = rows[0];
        let parsed = null;
        try {
            parsed = JSON.parse(row.response_json);
        } catch (_) {
            parsed = row.response_json;
        }
        const entry = {
            cacheKey: row.cache_key,
            apiType: row.api_type,
            isError: Boolean(row.is_error),
            data: parsed,
            createdAt: row.created_at,
            expiresAt: row.expires_at
        };
        const expMs = row.expires_at ? new Date(row.expires_at).getTime() : null;
        for (const k of keyList) setMemoryEntry(k, entry, expMs);
        return entry;
    } catch (err) {
        console.warn("[apiLookupCache] getCachedLookup notice:", err?.message || err);
        return null;
    }
}

/**
 * Persist an API lookup response (or negative/cooldown response) under one or more keys.
 */
async function setCachedLookup(keys, apiType, data, ttlMs, isError = false) {
    const keyList = normalizeKeys(keys);
    if (keyList.length === 0) return;

    const expiresAtMs = ttlMs && ttlMs > 0 ? Date.now() + ttlMs : null;
    const entry = {
        cacheKey: keyList[0],
        apiType,
        isError: Boolean(isError),
        data,
        createdAt: new Date(),
        expiresAt: expiresAtMs ? new Date(expiresAtMs) : null
    };
    for (const k of keyList) setMemoryEntry(k, entry, expiresAtMs);

    try {
        const ok = await ensureApiLookupCacheTable();
        if (!ok) return;
        const jsonStr = typeof data === "string" ? data : JSON.stringify(data);
        const expDate = expiresAtMs ? new Date(expiresAtMs) : null;
        for (const k of keyList) {
            await db_1.default.query(
                `INSERT INTO api_lookup_cache (cache_key, api_type, is_error, response_json, created_at, expires_at)
                 VALUES (?, ?, ?, ?, NOW(), ?)
                 ON DUPLICATE KEY UPDATE
                   api_type = VALUES(api_type),
                   is_error = VALUES(is_error),
                   response_json = VALUES(response_json),
                   created_at = NOW(),
                   expires_at = VALUES(expires_at)`,
                [k.slice(0, 191), String(apiType || "GENERIC").slice(0, 64), isError ? 1 : 0, jsonStr, expDate]
            );
        }
    } catch (err) {
        console.warn("[apiLookupCache] setCachedLookup notice:", err?.message || err);
    }
}

function isCallerAdmin(req) {
    const staff = req?.telecaller || req?.user || {};
    const role = String(staff.role || "").trim().toLowerCase();
    const email = String(staff.email || "").trim().toLowerCase();
    return (
        role === "admin" ||
        role === "superadmin" ||
        email === "admin@friendlysalary.com" ||
        email === "superadmin@friendlysalary.com"
    );
}

/**
 * Indexed lookup against api_logs using lead_id or user_id (never unindexed full scan)
 * to check if a bureau inquiry was already attempted recently (success or failure cooldown).
 */
async function findRecentBureauLogForLead(db, { apiNames, leadId, userId, days = 30 }) {
    if (!Array.isArray(apiNames) || apiNames.length === 0) return null;
    const leadVariants = [];
    if (leadId !== null && leadId !== undefined && String(leadId).trim()) {
        const clean = String(leadId).trim();
        leadVariants.push(clean);
        if (/^\d+$/.test(clean)) {
            leadVariants.push(`LEAD-${clean}`, `FL-LEAD-${clean}`, `GP-LEAD-${clean}`);
        }
    }

    const namePlaceholders = apiNames.map(() => "?").join(",");
    try {
        let rows = [];
        if (leadVariants.length > 0) {
            const leadPh = leadVariants.map(() => "?").join(",");
            const [r] = await db.query(
                `SELECT id, api_name, status, response_payload, request_payload, caller_name, created_at
                 FROM api_logs
                 WHERE lead_id IN (${leadPh})
                   AND api_name IN (${namePlaceholders})
                   AND created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
                 ORDER BY id DESC
                 LIMIT 10`,
                [...leadVariants, ...apiNames, Number(days) || 30]
            );
            if (Array.isArray(r) && r.length > 0) rows = r;
        }
        if (rows.length === 0 && userId && Number(userId) > 0) {
            const [r] = await db.query(
                `SELECT id, api_name, status, response_payload, request_payload, caller_name, created_at
                 FROM api_logs
                 WHERE user_id = ?
                   AND api_name IN (${namePlaceholders})
                   AND created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
                 ORDER BY id DESC
                 LIMIT 10`,
                [Number(userId), ...apiNames, Number(days) || 30]
            );
            if (Array.isArray(r) && r.length > 0) rows = r;
        }
        if (rows.length === 0) return null;
        return rows[0];
    } catch (err) {
        console.warn("[apiLookupCache] findRecentBureauLogForLead notice:", err?.message || err);
        return null;
    }
}

async function countBureauLogsForLead(db, { apiNames, leadId, userId, days = 3650 }) {
    if (!Array.isArray(apiNames) || apiNames.length === 0) return 0;
    const leadVariants = [];
    if (leadId !== null && leadId !== undefined && String(leadId).trim()) {
        const clean = String(leadId).trim();
        leadVariants.push(clean);
        if (/^\d+$/.test(clean)) {
            leadVariants.push(`LEAD-${clean}`, `FL-LEAD-${clean}`, `GP-LEAD-${clean}`);
        }
    }

    const namePlaceholders = apiNames.map(() => "?").join(",");
    try {
        if (leadVariants.length > 0) {
            const leadPh = leadVariants.map(() => "?").join(",");
            const [rows] = await db.query(
                `SELECT COUNT(*) AS cnt
                 FROM api_logs
                 WHERE lead_id IN (${leadPh})
                   AND api_name IN (${namePlaceholders})
                   AND (response_payload IS NULL OR (response_payload NOT LIKE '%"result_code":103%' AND response_payload NOT LIKE '%"requires_auth":true%'))
                   AND created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)`,
                [...leadVariants, ...apiNames, Number(days) || 3650]
            );
            const cnt = Number(rows?.[0]?.cnt || 0);
            if (cnt > 0) return cnt;
        }
        if (userId && Number(userId) > 0) {
            const [rows] = await db.query(
                `SELECT COUNT(*) AS cnt
                 FROM api_logs
                 WHERE user_id = ?
                   AND api_name IN (${namePlaceholders})
                   AND (response_payload IS NULL OR (response_payload NOT LIKE '%"result_code":103%' AND response_payload NOT LIKE '%"requires_auth":true%'))
                   AND created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)`,
                [Number(userId), ...apiNames, Number(days) || 3650]
            );
            return Number(rows?.[0]?.cnt || 0);
        }
        return 0;
    } catch (err) {
        console.warn("[apiLookupCache] countBureauLogsForLead notice:", err?.message || err);
        return 0;
    }
}

module.exports = {
    ensureApiLookupCacheTable,
    getCachedLookup,
    setCachedLookup,
    isCallerAdmin,
    findRecentBureauLogForLead,
    countBureauLogsForLead
};
