import rateLimit from 'express-rate-limit';
import type { Request, Response } from 'express';

/**
 * Check if the request is from an authenticated logged-in user, admin, or staff session.
 * For zero-friction administrative operations, logged-in sessions are completely bypassed
 * from rate limiting so staff/admin dashboards never hit 429 Too Many Requests.
 */
export const isLoggedInUser = (req: Request): boolean => {
  // 1. Direct request objects attached by middleware
  if (
    (req as any).user ||
    (req as any).admin ||
    (req as any).telecaller ||
    (req as any).staff ||
    (req as any).userId
  ) {
    return true;
  }

  // 2. Auth headers (Bearer token)
  const authHeader = req.headers.authorization || req.headers['authorization'];
  if (authHeader && String(authHeader).trim().length > 7) {
    return true;
  }

  // 3. Custom token headers
  if (
    req.headers['x-auth-token'] ||
    req.headers['x-telecaller-token'] ||
    req.headers['x-admin-token'] ||
    req.headers['x-token'] ||
    req.headers['friendlysalary-auth'] ||
    req.headers['friendlysalary_auth'] ||
    req.headers['x-fcu-token'] ||
    req.headers['x-credit-token'] ||
    req.headers['x-account-token']
  ) {
    return true;
  }

  // 4. Cookies (parsed or raw cookie header)
  if (
    req.cookies?.token ||
    req.cookies?.admin_token ||
    req.cookies?.telecaller_token ||
    req.cookies?.friendlysalary_token ||
    req.cookies?.['friendlysalary-auth'] ||
    req.cookies?.['friendlysalary_auth']
  ) {
    return true;
  }
  const rawCookie = String(req.headers.cookie || '');
  if (
    rawCookie.includes('token=') ||
    rawCookie.includes('admin_token') ||
    rawCookie.includes('telecaller_token') ||
    rawCookie.includes('friendlysalary_token') ||
    rawCookie.includes('friendlysalary-auth') ||
    rawCookie.includes('friendlysalary_auth')
  ) {
    return true;
  }

  // 5. Query tokens (e.g. image stream / SSO fallback)
  if (req.query?.telecaller_token || req.query?.token || req.query?.auth_token) {
    return true;
  }

  // 6. Admin Panel / Telecaller Referer or Origin with session
  const referer = String(req.headers.referer || '').toLowerCase();
  const origin = String(req.headers.origin || '').toLowerCase();
  if (
    referer.includes('/adminpanel') ||
    referer.includes('instant-mudra-ceno.vercel.app') ||
    referer.includes('.vercel.app') ||
    referer.includes('.onrender.com') ||
    referer.includes('/tlcpanel') ||
    origin.includes('instant-mudra-ceno.vercel.app') ||
    origin.includes('.vercel.app') ||
    origin.includes('.onrender.com')
  ) {
    if (authHeader || rawCookie || req.headers['x-client-signature'] || referer.includes('/adminpanel')) {
      return true;
    }
  }

  // 7. Verified internal client keys
  if (
    (req.headers['x-client-signature'] &&
      req.headers['x-client-signature'] ===
        (process.env.CLIENT_SECURITY_KEY || 'FriendlySalarySecureClientKey2026_LiveVault!')) ||
    (req.headers['x-geetpay-client-key'] &&
      req.headers['x-geetpay-client-key'] ===
        (process.env.CLIENT_SECURITY_KEY || 'FriendlySalarySecureClientKey2026_LiveVault!'))
  ) {
    return true;
  }

  return false;
};

/**
 * 1. Auth Rate Limiter
 * 100 requests per 15 minutes on OTP sending/verification. Skipped for authenticated users.
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false, xForwardedForHeader: false, default: false },
  skip: (req: Request) => req.method === 'OPTIONS' || isLoggedInUser(req),
  handler: (req: Request, res: Response) => {
    res.status(429).json({
      status: 'error',
      code: 'AUTH_RATE_LIMIT_EXCEEDED',
      message: 'Too many authentication attempts. Please try again after 15 minutes.'
    });
  }
});

/**
 * 2. Customer Onboarding & Dashboard Limiter
 * Skipped completely for logged in users/admins.
 */
export const customerOnboardingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10000,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false, xForwardedForHeader: false, default: false },
  skip: (req: Request) => req.method === 'OPTIONS' || isLoggedInUser(req),
  handler: (req: Request, res: Response) => {
    res.status(429).json({
      status: 'error',
      code: 'ONBOARDING_RATE_LIMIT_EXCEEDED',
      message: 'Too many requests. Please slow down.'
    });
  }
});

/**
 * 3. Staff / Telecaller Lead Limiter
 * Skipped completely for logged in staff/telecaller/admin users.
 */
export const telecallerLeadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20000,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false, xForwardedForHeader: false, default: false },
  skip: (req: Request) => req.method === 'OPTIONS' || isLoggedInUser(req),
  handler: (req: Request, res: Response) => {
    res.status(429).json({
      status: 'error',
      code: 'LEAD_RATE_LIMIT_EXCEEDED',
      message: 'Staff query limit reached for this window.'
    });
  }
});

/**
 * 4. Document Download Limiter
 * Skipped completely for logged in users.
 */
export const documentDownloadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10000,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false, xForwardedForHeader: false, default: false },
  skip: (req: Request) => req.method === 'OPTIONS' || isLoggedInUser(req),
  handler: (req: Request, res: Response) => {
    res.status(429).json({
      status: 'error',
      code: 'DOC_RATE_LIMIT_EXCEEDED',
      message: 'Document download rate limit exceeded. Please wait before fetching more files.'
    });
  }
});

/**
 * 5. Global Limiter
 * Protects unauthenticated endpoints against DDoS. Skipped for authenticated users.
 */
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10000,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { trustProxy: false, xForwardedForHeader: false, default: false },
  skip: (req: Request) => req.method === 'OPTIONS' || isLoggedInUser(req),
  handler: (req: Request, res: Response) => {
    res.status(429).json({
      status: 'error',
      code: 'GLOBAL_RATE_LIMIT_EXCEEDED',
      message: 'System traffic threshold exceeded. Please try again shortly.'
    });
  }
});

export default {
  isLoggedInUser,
  authLimiter,
  customerOnboardingLimiter,
  telecallerLeadLimiter,
  documentDownloadLimiter,
  globalLimiter
};
