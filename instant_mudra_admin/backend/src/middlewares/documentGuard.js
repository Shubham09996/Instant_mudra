import { isAllowedOriginOrReferer } from './antiScraperMiddleware.js';
import { isLoggedInUser } from './rateLimiters.js';

/**
 * LAYER 4: Lockdown Static Document Folders & Document Streaming Gate
 * Guards directories like /customer_documents and /uploads
 */
export const protectStaticDocs = (req, res, next) => {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // 0. Logged-in admin/staff users are completely exempt
  if (isLoggedInUser(req)) {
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
    req.cookies?.token ||
    req.cookies?.telecaller_token ||
    (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) ||
    req.query?.token
  );

  // 2. Custom Client Security Key Check
  const clientKey = req.headers['x-client-signature'] ||
                    req.headers['x-geetpay-client-key'] ||
                    req.headers['x-friendlysalary-client-key'] ||
                    req.query?.key ||
                    req.query?.client_key;
  const expectedKey = process.env.CLIENT_SECURITY_KEY || 'FriendlySalarySecureClientKey2026_LiveVault!';
  const hasClientKey = clientKey === expectedKey;

  // 3. Trusted Origin / Referer Check (Legitimate <img> or <iframe> embeds from our portal)
  const origin = req.headers.origin;
  const referer = req.headers.referer;
  const isTrustedOrigin = origin ? isAllowedOriginOrReferer(origin) : false;
  const isTrustedReferer = referer ? isAllowedOriginOrReferer(referer) : false;

  // 4. Mobile App or legitimate webview access
  const userAgent = String(req.headers['user-agent'] || '').toLowerCase();
  const isMobileClient = userAgent.includes('capacitor') ||
                         userAgent.includes('wv') ||
                         userAgent.includes('friendlysalary') ||
                         userAgent.includes('android');

  // Reject unauthorized external scrapers, curl, and python scripts
  if (!hasToken && !hasClientKey && !isTrustedOrigin && !isTrustedReferer && !isMobileClient) {
    return res.status(401).json({
      status: 'error',
      code: 'UNAUTHORIZED_DOCUMENT_ACCESS',
      message: 'Access Denied: Authentication or verified frontend session required to access documents.'
    });
  }

  next();
};

export default protectStaticDocs;
