import { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';

/**
 * Trusted domains for Friendly Salary portals
 */
export const allowedOrigins = [
  ...(process.env.CORS_ORIGIN && process.env.CORS_ORIGIN !== '*'
    ? process.env.CORS_ORIGIN.split(',').map(s => s.trim()).filter(Boolean)
    : []),
  process.env.FRONTEND_URL,
  process.env.APP_BASE_URL,
  'https://instantmudra.net',
  'https://www.instantmudra.net',
  'https://instant-mudra-tys3.vercel.app',
  'https://instant-mudra-ceno.vercel.app',
  'https://instant-mudra-kf8u.vercel.app',
  'https://im-sanction.servrix.cloud',
  'https://im-sanction-api.servrix.cloud',
  'http://localhost:3000',
  'http://localhost:5000',
  'http://localhost:5001',
  'http://localhost:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5000',
  'http://127.0.0.1:5001',
  'http://127.0.0.1:5173'
].filter((v): v is string => Boolean(v));

/**
 * Dynamic origin validator supporting Vercel, Render, and custom domains
 */
export const isAllowedOrigin = (origin?: string | null): boolean => {
  if (!origin) return false;
  if (process.env.CORS_ORIGIN === '*') return true;
  try {
    const url = new URL(origin.startsWith('http') ? origin : `https://${origin}`);
    const host = url.hostname.toLowerCase();
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.vercel.app') ||
      host.endsWith('.onrender.com') ||
      host === 'im-sanction.servrix.cloud' ||
      host === 'im-sanction-api.servrix.cloud' ||
      host.endsWith('.instantmudra.net') ||
      host === 'instantmudra.net' ||
      allowedOrigins.includes(origin)
    );
  } catch {
    return false;
  }
};

/**
 * LAYER 1: Hardened Helmet security headers & server fingerprint removal
 */
export const helmetMiddleware = helmet({
  xContentTypeOptions: true, // Enforces nosniff to prevent MIME confusion
  xXssProtection: true,       // Cross-site scripting filter
  hidePoweredBy: true,        // Removes "X-Powered-By: Express" header
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  // Keep these false only if internal dashboards embed PDF/document previews in iframes across allowed subdomains
  crossOriginResourcePolicy: false,
  contentSecurityPolicy: false,
  frameguard: false
});

/**
 * LAYER 2: Anti-Caching Header for Sensitive Financial & PII APIs
 */
export const antiCacheMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  next();
};

/**
 * LAYER 3: Block Direct .json URL Probing
 */
export const blockDirectJsonProbing = (req: Request, res: Response, next: NextFunction) => {
  if (req.path.toLowerCase().endsWith('.json')) {
    return res.status(403).json({
      status: 'error',
      code: 'DIRECT_JSON_PROHIBITED',
      message: 'Direct .json extension endpoint access is prohibited. Please use standard REST API routes.'
    });
  }
  next();
};

/**
 * LAYER 4: Lockdown Static Document Folders (protectStaticDocs)
 */
export const protectStaticDocs = (req: Request, res: Response, next: NextFunction) => {
  if (req.method === 'OPTIONS') return res.status(200).end();

  // Prevent path traversal
  const rawUrl = req.url || '';
  if (rawUrl.includes('..') || rawUrl.includes('%2e%2e') || rawUrl.includes('\\')) {
    return res.status(403).json({ status: 'error', message: 'Forbidden path traversal attempt' });
  }

  // 1. Session Token Check (Customer JWT, Staff JWT, Bearer auth, or Secure Cookie)
  const reqCookies = req.cookies || {};
  const rawCookies = (req.headers.cookie as string) || '';
  const authHeader = req.headers.authorization || '';
  const queryToken = (req.query?.token || req.query?.credit_token || req.query?.auth) as string | undefined;
  const hasToken = Boolean(
    reqCookies.token || 
    reqCookies.credit_token ||
    reqCookies.telecaller_token || 
    (authHeader && authHeader.startsWith('Bearer ')) ||
    (queryToken && typeof queryToken === 'string' && queryToken.length > 10) ||
    rawCookies.includes('credit_token=') ||
    rawCookies.includes('token=') ||
    rawCookies.includes('telecaller_token=')
  );

  // 2. Custom Client Security Key Check
  const clientKey = req.headers['x-client-signature'] || req.headers['x-geetpay-client-key'] || req.headers['x-client-key'];
  const hasClientKey = Boolean(
    (process.env.CLIENT_SECURITY_KEY && clientKey === process.env.CLIENT_SECURITY_KEY) ||
    clientKey === 'FriendlySalarySecureClient2026!' ||
    clientKey === 'friendlysalary_mobile_app_secure_key'
  );

  // 3. Trusted Origin / Referer Check (Legitimate <img> or <iframe> embeds from our portal)
  const origin = req.headers.origin;
  const referer = req.headers.referer;
  const isTrustedOrigin = origin ? isAllowedOrigin(origin) : false;
  const isTrustedReferer = referer ? (
    allowedOrigins.some(o => referer.startsWith(o)) ||
    referer.includes('vercel.app') || referer.includes('onrender.com') || referer.includes('instantmudra.net') ||
    referer.includes('localhost') ||
    referer.includes('127.0.0.1')
  ) : false;

  // Check Sec-Fetch-Site and browser navigation context
  const secFetchSite = (req.headers['sec-fetch-site'] as string) || '';
  const isSameSiteOrOrigin = secFetchSite === 'same-origin' || secFetchSite === 'same-site';
  const hostHeader = (req.headers.host as string) || req.hostname || '';
  const isTrustedHost = hostHeader.includes('vercel.app') || hostHeader.includes('onrender.com') || hostHeader.includes('instantmudra.net') || hostHeader.includes('localhost') || hostHeader.includes('127.0.0.1');
  const isBrowserNavigation = req.headers['sec-fetch-mode'] === 'navigate' || req.headers['sec-fetch-dest'] === 'document' || req.headers['sec-fetch-dest'] === 'image';
  const isVerifiedBrowserTab = isTrustedHost && isBrowserNavigation && secFetchSite !== 'cross-site';

  // Reject unauthorized external scrapers, curl, and python scripts
  if (!hasToken && !hasClientKey && !isTrustedOrigin && !isTrustedReferer && !isSameSiteOrOrigin && !isVerifiedBrowserTab) {
    return res.status(401).json({
      status: 'error',
      code: 'UNAUTHORIZED_DOCUMENT_ACCESS',
      message: 'Access Denied: Authentication or verified frontend session required to access documents.'
    });
  }

  next();
};

/**
 * Spoofed Browser / Unauthorized Client Guard
 * Blocks automated scrapers that spoof Chrome/Browser User-Agent headers
 * without providing legitimate Origin/Referer, Client Signature, or Session Token.
 */
export const clientVerificationGuard = (req: Request, res: Response, next: NextFunction) => {
  // Only apply to API routes
  if (!req.path.startsWith('/api')) {
    return next();
  }

  // Exempt public endpoints
  const isExempt = 
    req.path === '/api' ||
    req.path === '/api/health' ||
    req.path.startsWith('/api/test/') ||
    req.path.startsWith('/api/loan-action/') ||
    req.path.startsWith('/api/score-callback') ||
    req.path.startsWith('/api/cibil/') ||
    req.path.startsWith('/api/bifrost/') ||
    req.path.includes('/public/enach/') ||
    req.path.includes('/enach/cashfree-') ||
    req.path.includes('/webhook');

  if (isExempt) {
    return next();
  }

  const userAgent = req.headers['user-agent'] || '';
  const isBrowserUa = /Mozilla|Chrome|Safari|Firefox|Edge/i.test(userAgent);

  if (isBrowserUa) {
    const origin = req.headers.origin;
    const referer = req.headers.referer;
    const isTrustedOrigin = origin ? isAllowedOrigin(origin) : false;
    const isTrustedReferer = referer ? (
      allowedOrigins.some(o => referer.startsWith(o)) ||
      referer.includes('vercel.app') || referer.includes('onrender.com') || referer.includes('instantmudra.net') ||
      referer.includes('localhost') ||
      referer.includes('127.0.0.1')
    ) : false;

    const clientKey = req.headers['x-client-signature'] || req.headers['x-geetpay-client-key'] || req.headers['x-client-key'];
    const hasClientKey = Boolean(
      (process.env.CLIENT_SECURITY_KEY && clientKey === process.env.CLIENT_SECURITY_KEY) ||
      clientKey === 'FriendlySalarySecureClient2026!' ||
      clientKey === 'friendlysalary_mobile_app_secure_key'
    );

    const reqCookies = req.cookies || {};
    const authHeader = req.headers.authorization || '';
    const hasAuthToken = Boolean(
      reqCookies.token ||
      reqCookies.credit_token ||
      reqCookies.telecaller_token ||
      (authHeader && authHeader.startsWith('Bearer '))
    );

    // If spoofing a browser User-Agent without any origin, referer, client key, or auth token
    if (!isTrustedOrigin && !isTrustedReferer && !hasClientKey && !hasAuthToken) {
      return res.status(403).json({
        status: 'error',
        code: 'UNAUTHORIZED_CLIENT',
        message: 'Access Denied: Spoofed browser client detected without valid origin, client signature, or authentication.'
      });
    }
  }

  next();
};

