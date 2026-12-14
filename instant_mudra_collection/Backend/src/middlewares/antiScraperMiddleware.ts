import { Request, Response, NextFunction } from 'express';

// In-memory blacklist map (IP -> unblock timestamp)
const ipBlacklist = new Map<string, number>();

// In-memory sliding window history maps (IP -> Array<{ id: string; time: number }>)
const applicantAccessHistory = new Map<string, Array<{ id: string; time: number }>>();
const leadAccessHistory = new Map<string, Array<{ id: string; time: number }>>();

export const getClientIp = (req: Request): string => {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    return String(forwarded).split(',')[0].trim();
  }
  return req.socket?.remoteAddress || req.ip || '127.0.0.1';
};

export const isIpBlacklisted = (ip: string): boolean => {
  const unblockAt = ipBlacklist.get(ip);
  if (!unblockAt) return false;
  if (Date.now() > unblockAt) {
    ipBlacklist.delete(ip);
    return false;
  }
  return true;
};

export const blacklistIp = (ip: string, durationMs: number = 30 * 60 * 1000): void => {
  ipBlacklist.set(ip, Date.now() + durationMs);
};

export const clearIpHistory = (ip: string): void => {
  ipBlacklist.delete(ip);
  applicantAccessHistory.delete(ip);
  leadAccessHistory.delete(ip);
};

/**
 * Layer 6: Anti-Scraping Honeypot / Rapid ID Enumeration Guard
 * Sliding-window tracker to detect bots looping sequential IDs:
 * - If a customer/unauthenticated queries > 2 distinct applicant IDs within 5 minutes
 * - If a staff member queries > 12 distinct lead IDs within 60 seconds
 * Automatically blacklists the offending IP for 30 minutes with HTTP 429 RAPID_ENUMERATION_BLOCKED.
 */
export const antiScraperMiddleware = (req: Request, res: Response, next: NextFunction): any => {
  const clientIp = getClientIp(req);

  // 1. Check if IP is currently blacklisted
  if (isIpBlacklisted(clientIp)) {
    return res.status(429).json({
      success: false,
      status: 'error',
      code: 'RAPID_ENUMERATION_BLOCKED',
      message: 'Too Many Requests: Rapid ID enumeration detected. IP has been temporarily blacklisted for 30 minutes.'
    });
  }

  // 2. Extract potential entity / user / lead / borrower ID from request
  const rawUrl = req.originalUrl || req.url || '';
  const idMatch = rawUrl.match(/(?:\/customer\/|\/leads?\/|\/borrower\/|\/users?\/|\/accounts?\/|\/pay\/)([0-9a-zA-Z_-]+)/i);

  const targetId =
    req.params?.userId ||
    req.params?.id ||
    req.params?.borrowerId ||
    req.params?.leadId ||
    req.query?.userId ||
    req.query?.id ||
    (idMatch ? idMatch[1] : null);

  // If no target ID in URL or query, proceed
  if (!targetId || targetId === 'undefined' || targetId === 'null') {
    return next();
  }

  const now = Date.now();
  const isLeadRoute = rawUrl.includes('/leads');

  if (isLeadRoute) {
    // Staff Lead Enumeration Tracker: > 12 distinct lead IDs within 60 seconds
    const windowMs = 60 * 1000;
    const maxThreshold = 12;

    const history = leadAccessHistory.get(clientIp) || [];
    const recentHistory = history.filter(entry => now - entry.time <= windowMs);
    recentHistory.push({ id: String(targetId), time: now });
    leadAccessHistory.set(clientIp, recentHistory);

    const uniqueLeadIds = new Set(recentHistory.map(entry => entry.id));
    if (uniqueLeadIds.size > maxThreshold) {
      blacklistIp(clientIp, 30 * 60 * 1000);
      return res.status(429).json({
        success: false,
        status: 'error',
        code: 'RAPID_ENUMERATION_BLOCKED',
        message: 'Too Many Requests: Rapid ID enumeration detected. IP has been temporarily blacklisted for 30 minutes.'
      });
    }
  } else {
    // Customer Applicant Enumeration Tracker: > 2 distinct applicant IDs within 5 minutes
    const windowMs = 5 * 60 * 1000;
    const maxThreshold = 2;

    const history = applicantAccessHistory.get(clientIp) || [];
    const recentHistory = history.filter(entry => now - entry.time <= windowMs);
    recentHistory.push({ id: String(targetId), time: now });
    applicantAccessHistory.set(clientIp, recentHistory);

    const uniqueApplicantIds = new Set(recentHistory.map(entry => entry.id));
    if (uniqueApplicantIds.size > maxThreshold) {
      blacklistIp(clientIp, 30 * 60 * 1000);
      return res.status(429).json({
        success: false,
        status: 'error',
        code: 'RAPID_ENUMERATION_BLOCKED',
        message: 'Too Many Requests: Rapid ID enumeration detected. IP has been temporarily blacklisted for 30 minutes.'
      });
    }
  }

  return next();
};

export default {
  antiScraperMiddleware,
  getClientIp,
  isIpBlacklisted,
  blacklistIp,
  clearIpHistory
};
