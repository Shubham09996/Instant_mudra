/**
 * Friendly Salary Anti-Scraping Honeypot / Rapid ID Enumeration Guard
 * Sliding-window tracker:
 * - If a customer/unauthenticated user queries > 2 distinct applicant IDs within 5 minutes, OR
 * - If a staff member queries > 12 distinct lead IDs within 60 seconds:
 * Automatically blacklists the offending IP address for 30 minutes in an in-memory blacklist map.
 * Immediately returns HTTP 429 Too Many Requests (RAPID_ENUMERATION_BLOCKED) for all requests from that IP.
 */

import { isUserLoggedIn } from './rateLimiters.js';

const ipTracker = new Map();
const bannedIps = new Map(); // ip -> { bannedAt, expiresAt, reason }

const SCRAPER_HONEYPOT_PATHS = [
  '/api/v1/export-all',
  '/export-all',
  '/dump-users',
  '/customers/dump',
  '/leads/dump',
  '/api/export-database',
  '/backup-leads',
  '/customers/export-all-raw',
  '/admin/dump.sql'
];

export function extractClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown-ip';
}

// Cleanup expired records every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [ip, ban] of bannedIps.entries()) {
    if (now > ban.expiresAt) {
      bannedIps.delete(ip);
    }
  }
  for (const [ip, rec] of ipTracker.entries()) {
    for (const [id, time] of rec.ids.entries()) {
      if (now - time > 10 * 60 * 1000) {
        rec.ids.delete(id);
      }
    }
    if (rec.ids.size === 0) {
      ipTracker.delete(ip);
    }
  }
}, 5 * 60 * 1000);

export const antiScraperGuard = (options = {}) => {
  return (req, res, next) => {
    if (req.method === 'OPTIONS') return next();

    // 0. EXEMPT LOGGED IN USERS: Rate limiting and IP blacklisting are completely removed for logged-in users
    if (isUserLoggedIn(req)) {
      const ip = extractClientIp(req);
      if (bannedIps.has(ip)) {
        bannedIps.delete(ip);
      }
      return next();
    }

    const ip = extractClientIp(req);
    const now = Date.now();
    const rawUrl = (req.originalUrl || req.url || '').toLowerCase();

    // 1. HONEYPOT TRAP CHECK
    for (const honeypot of SCRAPER_HONEYPOT_PATHS) {
      if (rawUrl.includes(honeypot)) {
        const banExpiresAt = now + (30 * 60 * 1000); // 30 mins
        bannedIps.set(ip, {
          bannedAt: now,
          expiresAt: banExpiresAt,
          reason: `Accessed honeypot trap: ${honeypot}`
        });

        res.setHeader('Connection', 'close');
        return res.status(429).json({
          status: 'error',
          code: 'RAPID_ENUMERATION_BLOCKED',
          message: 'Security Alert: Malicious scraping honeypot triggered. IP address blacklisted for 30 minutes.'
        });
      }
    }

    // 2. CHECK IF IP IS CURRENTLY BLACKLISTED
    const ban = bannedIps.get(ip);
    if (ban) {
      if (now < ban.expiresAt) {
        const remainingSeconds = Math.ceil((ban.expiresAt - now) / 1000);
        res.setHeader('Connection', 'close');
        res.setHeader('Retry-After', String(remainingSeconds));
        return res.status(429).json({
          status: 'error',
          code: 'RAPID_ENUMERATION_BLOCKED',
          message: `Security Alert: Rapid enumeration detected from this IP. Banned for ${remainingSeconds} more seconds.`
        });
      } else {
        bannedIps.delete(ip);
      }
    }

    // 3. EXTRACT TARGET IDENTIFIER
    let targetId = String(req.params?.userId || req.params?.id || req.query?.userId || req.query?.id || req.query?.customerId || '').trim();
    if (!targetId || targetId === 'null' || targetId === 'undefined') {
      const match = rawUrl.match(/\/(?:customer|customers|lead|leads|application|applications|loan|loans|user|users)\/([^\/?#]+)/i);
      if (match && match[1]) {
        targetId = match[1].trim();
      }
    }

    if (!targetId || targetId === 'null' || targetId === 'undefined') {
      return next();
    }

    // 4. DETERMINE THRESHOLD BASED ON USER ROLE
    const staffUser = req.telecaller || req.user || req.manager || req.admin;
    const isStaff = Boolean(staffUser && ['admin', 'superadmin', 'manager', 'operations_manager', 'telecaller', 'credit_manager'].includes(String(staffUser.role || '').toLowerCase()));

    // Rule:
    // If a customer queries > 2 distinct applicant IDs within 5 minutes (300s), OR
    // If a staff member queries > 12 distinct lead IDs within 60 seconds (60s)
    const windowMs = isStaff ? (60 * 1000) : (5 * 60 * 1000);
    const maxAllowedDistinct = isStaff ? 12 : 2;

    let record = ipTracker.get(ip);
    if (!record) {
      record = { ids: new Map() };
      ipTracker.set(ip, record);
    }

    // Evict timestamps older than windowMs
    for (const [id, ts] of record.ids.entries()) {
      if (now - ts > windowMs) {
        record.ids.delete(id);
      }
    }

    // Register current access
    record.ids.set(targetId, now);

    // If distinct IDs exceed threshold -> Blacklist IP for 30 minutes!
    if (record.ids.size > maxAllowedDistinct) {
      const banExpiresAt = now + (30 * 60 * 1000);
      bannedIps.set(ip, {
        bannedAt: now,
        expiresAt: banExpiresAt,
        reason: `Queried ${record.ids.size} distinct IDs within ${Math.round(windowMs / 1000)}s`
      });

      res.setHeader('Connection', 'close');
      res.setHeader('Retry-After', '1800');

      return res.status(429).json({
        status: 'error',
        code: 'RAPID_ENUMERATION_BLOCKED',
        message: 'Security Alert: Rapid sequential ID enumeration detected. IP address blacklisted for 30 minutes.'
      });
    }

    next();
  };
};

export default antiScraperGuard;
