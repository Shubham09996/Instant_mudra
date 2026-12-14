import type { Request, Response, NextFunction } from 'express';
import { isAllowedOriginOrReferer } from './antiScraperMiddleware.js';
import { isLoggedInUser } from './rateLimiters.js';

/**
 * LAYER 4: Lockdown Static Document Folders & Document Streaming Gate
 * Guards directories like /customer_documents and /uploads
 */
export const protectStaticDocs = (req: Request, res: Response, next: NextFunction): any => {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // 0. Logged-in admin/staff users are completely exempt
  if (isLoggedInUser(req as any)) {
    return next();
  }

  // Prevent path traversal attacks
  const rawUrl = req.url || '';
  if (rawUrl.includes('..') || rawUrl.includes('%2e%2e') || rawUrl.includes('\\')) {
    return res.status(403).json({
      status: 'error',
      message: 'Forbidden path traversal attempt'
    });
  }

  // 1. Session Token Check (Customer JWT, Staff JWT, or Bearer auth)
  const hasToken = Boolean(
    (req as any).cookies?.token ||
    (req as any).cookies?.telecaller_token ||
    (req.headers.authorization && req.headers.authorization.startsWith('Bearer '))
  );

  // 2. Custom Client Security Key Check
  const clientKey = req.headers['x-client-signature'] ||
                    req.headers['x-geetpay-client-key'] ||
                    req.headers['x-friendlysalary-client-key'];
  const expectedKey = process.env.CLIENT_SECURITY_KEY || 'FriendlySalarySecureClientKey2026_LiveVault!';
  const hasClientKey = clientKey === expectedKey;

  // 3. Trusted Origin / Referer Check (Legitimate <img> or <iframe> embeds from our portal)
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
  const referer = typeof req.headers.referer === 'string' ? req.headers.referer : undefined;
  const isTrustedOrigin = origin ? isAllowedOriginOrReferer(origin) : false;
  const isTrustedReferer = referer ? isAllowedOriginOrReferer(referer) : false;

  // Reject unauthorized external scrapers, curl, and python scripts
  if (!hasToken && !hasClientKey && !isTrustedOrigin && !isTrustedReferer) {
    return res.status(401).json({
      status: 'error',
      code: 'UNAUTHORIZED_DOCUMENT_ACCESS',
      message: 'Access Denied: Authentication or verified frontend session required to access documents.'
    });
  }

  next();
};

export default protectStaticDocs;
