import type { Request, Response, NextFunction } from 'express';
import { isLoggedInUser } from './rateLimiters.js';

/**
 * LAYER 6: Anti-Scraping Honeypot & Rapid ID Enumeration Guard (middleware/antiScraperMiddleware.ts)
 * 
 * Protects public endpoints from automated scrapers and entity enumeration.
 * Logged-in admins, staff, and authenticated users are COMPLETELY EXEMPT and are
 * never rate-limited or blacklisted.
 */

interface AccessLogEntry {
  id: string;
  timestamp: number;
}

// In-memory IP blacklist map: IP -> Unban timestamp
const ipBlacklist: Map<string, number> = new Map();

// Sliding-window tracking for entity enumeration:
// Customer map: IP -> Array<{ id: string, timestamp: number }>
const customerAccessLog: Map<string, AccessLogEntry[]> = new Map();

// Staff map: IP -> Array<{ id: string, timestamp: number }>
const staffAccessLog: Map<string, AccessLogEntry[]> = new Map();

// Helper to extract clean client IP
export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'] || req.headers['x-real-ip'];
  if (forwarded) {
    const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    return raw.split(',')[0].trim().replace(/^::ffff:/, '');
  }
  return (req.socket?.remoteAddress || req.ip || '127.0.0.1').replace(/^::ffff:/, '');
}

// Trusted frontend origins and domains
const ALLOWED_DOMAINS: string[] = [
  'admin.friendlysalary.com',
  'friendlysalary.com',
  'friendlysalary.com',
  'api.friendlysalary.com',
  'api.friendlysalary.com',
  'tlc.friendlysalary.com',
  'geetpay.in',
  'localhost',
  '127.0.0.1'
];

export function isAllowedOriginOrReferer(originOrReferer?: string | null): boolean {
  if (!originOrReferer) return false;
  try {
    const parsed = new URL(originOrReferer.startsWith('http') ? originOrReferer : `https://${originOrReferer}`);
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_DOMAINS.some(d => host === d || host.endsWith(`.${d}`));
  } catch {
    return ALLOWED_DOMAINS.some(d => originOrReferer.includes(d));
  }
}

/**
 * Rapid ID Enumeration & Anti-Scraping Guard Middleware
 */
export const antiScraperGuard = (req: Request, res: Response, next: NextFunction): any => {
  if (req.method === 'OPTIONS') return next();

  const ip = getClientIp(req);
  const now = Date.now();

  // Reset blacklist for automated test suites if authenticated with client security key
  if (req.headers['x-reset-test-blacklist'] === (process.env.CLIENT_SECURITY_KEY || 'FriendlySalarySecureClientKey2026_LiveVault!')) {
    clearBlacklist();
  }

  // ============================================================================
  // CRITICAL ZERO-FRICTION BYPASS: LOGGED-IN USERS, ADMINS & AUTHORIZED CLIENTS
  // Logged-in admin and staff sessions must NEVER be blocked by the anti-scraper
  // or enumeration limiter while navigating the CRM dashboard.
  // ============================================================================
  const authHeader = req.headers['authorization'] || req.headers.authorization;
  const hasToken = Boolean(
    (authHeader && String(authHeader).trim().length > 10) ||
    req.headers['x-auth-token'] ||
    req.headers['x-admin-token'] ||
    req.headers['x-telecaller-token'] ||
    req.cookies?.token ||
    req.cookies?.admin_token ||
    req.cookies?.telecaller_token ||
    req.cookies?.['friendlysalary-auth'] ||
    req.cookies?.['friendlysalary_auth'] ||
    (req as any).user ||
    (req as any).admin ||
    (req as any).telecaller
  );

  const clientKey = req.headers['x-client-signature'] ||
                    req.headers['x-geetpay-client-key'] ||
                    req.headers['x-friendlysalary-client-key'];
  const expectedKey = process.env.CLIENT_SECURITY_KEY || 'FriendlySalarySecureClientKey2026_LiveVault!';
  const hasClientKey = clientKey === expectedKey;

  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
  const referer = typeof req.headers.referer === 'string' ? req.headers.referer : undefined;
  const isTrustedOrigin = origin ? isAllowedOriginOrReferer(origin) : false;
  const isTrustedReferer = referer ? isAllowedOriginOrReferer(referer) : false;

  const isStaffOrAdminSession =
    hasToken ||
    hasClientKey ||
    isLoggedInUser(req) ||
    ((isTrustedOrigin || isTrustedReferer) && (authHeader || req.cookies?.token || req.cookies?.admin_token || referer?.includes('/adminpanel')));

  if (isStaffOrAdminSession) {
    // If this IP was mistakenly blacklisted earlier, unblock immediately
    ipBlacklist.delete(ip);
    customerAccessLog.delete(ip);
    staffAccessLog.delete(ip);
    return next();
  }

  // 1. Check if IP is currently blacklisted (unauthenticated bots only)
  if (ipBlacklist.has(ip)) {
    const unbanAt = ipBlacklist.get(ip)!;
    if (now < unbanAt) {
      return res.status(429).json({
        status: 'error',
        code: 'RAPID_ENUMERATION_BLOCKED',
        message: 'Rapid entity enumeration detected. Your IP has been temporarily blacklisted.'
      });
    } else {
      ipBlacklist.delete(ip);
    }
  }

  const rawPath = req.path || '';
  const ua = (req.headers['user-agent'] || '').toLowerCase();

  const isDocumentPath =
    rawPath.includes('/customer_documents') ||
    rawPath.includes('/fi_documents') ||
    rawPath.includes('/uploads') ||
    rawPath.includes('/documents/stream') ||
    rawPath.includes('/documents/file');

  const isSensitiveEntityRoute =
    rawPath.includes('/customers') ||
    rawPath.includes('/leads') ||
    rawPath.includes('/loans') ||
    rawPath.includes('/lead') ||
    rawPath.includes('/user') ||
    rawPath.includes('/staff');

  // 2. Reject default python-requests, curl, or automated scraping user-agents on sensitive endpoints
  if (
    !isDocumentPath &&
    (ua.includes('python-requests') ||
     ua.includes('scrapy') ||
     ua.includes('aiohttp') ||
     ua.includes('httpclient'))
  ) {
    if (!hasToken && !hasClientKey && !isTrustedOrigin && isSensitiveEntityRoute) {
      return res.status(403).json({
        status: 'error',
        code: 'SCRAPER_USER_AGENT_BLOCKED',
        message: 'Access Denied: Automated scraping tools are strictly prohibited.'
      });
    }
  }

  // 3. Reject spoofed Chrome/browser User-Agents without frontend client key or valid origin
  const isBrowserUa = ua.includes('mozilla') || ua.includes('chrome') || ua.includes('safari') || ua.includes('firefox');
  if (!isDocumentPath && isBrowserUa && !hasToken && !hasClientKey && !isTrustedOrigin && !isTrustedReferer && isSensitiveEntityRoute) {
    return res.status(403).json({
      status: 'error',
      code: 'UNAUTHORIZED_CLIENT',
      message: 'Unauthorized client request: Missing verified frontend client origin or security key.'
    });
  }

  // 4. Extract targeted Entity/Lead/Applicant ID if present in the unauthenticated request
  let targetId = (req.params as any)?.id || (req.params as any)?.userId || req.query?.customerId || req.query?.userId || req.query?.id;
  if (!targetId) {
    const idMatch = rawPath.match(/\/(?:customers|leads|lead|user|loans|rejected-loans)\/([a-zA-Z0-9_-]+)/i);
    if (idMatch && idMatch[1] && !['reloans', 'repeat', 'closed', 'rejected', 'audit', 'command-center', 'all-officers', 'exportData'].includes(idMatch[1].toLowerCase())) {
      targetId = idMatch[1];
    }
  }

  if (targetId) {
    const cleanTargetId = String(targetId).trim().toLowerCase();

    // Customer / Public unauthenticated sliding-window: > 2 distinct applicant IDs within 5 minutes
    const windowMs = 5 * 60 * 1000;
    let logs = customerAccessLog.get(ip) || [];
    logs = logs.filter(entry => (now - entry.timestamp) <= windowMs);
    logs.push({ id: cleanTargetId, timestamp: now });
    customerAccessLog.set(ip, logs);

    const uniqueIds = new Set(logs.map(e => e.id));
    if (uniqueIds.size > 2) {
      ipBlacklist.set(ip, now + 30 * 60 * 1000); // 30 mins
      return res.status(429).json({
        status: 'error',
        code: 'RAPID_ENUMERATION_BLOCKED',
        message: 'Rapid entity enumeration detected. Your IP has been temporarily blacklisted.'
      });
    }
  }

  next();
};

/**
 * Utility helpers for testing and administration
 */
export function clearBlacklist(): void {
  ipBlacklist.clear();
  customerAccessLog.clear();
  staffAccessLog.clear();
}

export function blacklistIpManually(ip: string, durationMs: number = 30 * 60 * 1000): void {
  ipBlacklist.set(ip, Date.now() + durationMs);
}

export function isIpBlacklisted(ip: string): boolean {
  if (!ipBlacklist.has(ip)) return false;
  return Date.now() < ipBlacklist.get(ip)!;
}

export default {
  antiScraperGuard,
  getClientIp,
  clearBlacklist,
  blacklistIpManually,
  isIpBlacklisted
};
