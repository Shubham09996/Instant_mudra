import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'friendly_salary_manager_jwt_secret_key_2026_secured';

/**
 * Safe IP address extractor supporting proxy, load balancer, and direct socket headers.
 */
export function extractClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || '127.0.0.1';
}

/**
 * Checks whether the incoming request is from an authenticated / logged-in user.
 * Validates JWT token from Bearer Authorization header, query param, or cookies.
 */
export function isUserLoggedIn(req) {
  // 1. If already resolved by authentication middleware
  if (req.isAuthenticated || req.user || req.manager || req.admin) {
    return true;
  }

  // 2. Extract token from Authorization header (Bearer), x-access-token, query, or cookies
  let token = null;
  const authHeader = req.headers?.['authorization'] || req.headers?.['Authorization'];
  if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  } else if (req.headers?.['x-access-token']) {
    token = req.headers['x-access-token'];
  } else if (req.query?.token && typeof req.query.token === 'string') {
    token = req.query.token;
  } else if (req.cookies) {
    token = req.cookies.token || req.cookies.manager_token || req.cookies.admin_token || req.cookies.telecaller_token;
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      if (decoded && (decoded.id || decoded.userId || decoded.email)) {
        req.user = req.user || decoded;
        req.manager = req.manager || decoded;
        req.admin = req.admin || decoded;
        req.userId = req.userId || decoded.id || decoded.userId;
        req.isAuthenticated = true;
        return true;
      }
    } catch {
      // Invalid or expired token
    }
  }

  return false;
}

// 1. Authentication Limiter (OTP sending, OTP verification, and login routes)
// Bypassed for logged-in users; generous threshold for office IP environments
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 150,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  keyGenerator: (req) => extractClientIp(req),
  message: {
    status: 'error',
    code: 'AUTH_RATE_LIMIT_EXCEEDED',
    message: 'Too many authentication attempts from this IP. Please wait 15 minutes before retrying.'
  },
  skip: (req) => req.method === 'OPTIONS' || isUserLoggedIn(req)
});

// 2. Customer Onboarding Limiter (Customer onboarding / dashboard routes)
// Completely bypassed for logged-in users
export const customerOnboardingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  keyGenerator: (req) => extractClientIp(req),
  message: {
    status: 'error',
    code: 'CUSTOMER_RATE_LIMIT_EXCEEDED',
    message: 'Too many customer onboarding requests from this IP. Please slow down.'
  },
  skip: (req) => req.method === 'OPTIONS' || isUserLoggedIn(req)
});

// 3. Telecaller / Staff Lead Limiter (Staff lead management routes)
// Completely bypassed for logged-in users
export const telecallerLeadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  keyGenerator: (req) => extractClientIp(req),
  message: {
    status: 'error',
    code: 'STAFF_RATE_LIMIT_EXCEEDED',
    message: 'Staff lead request rate limit exceeded. Please wait a few moments.'
  },
  skip: (req) => req.method === 'OPTIONS' || isUserLoggedIn(req)
});

// 4. Document Download Limiter (Document downloads / vault routes)
// Completely bypassed for logged-in users
export const documentDownloadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  keyGenerator: (req) => extractClientIp(req),
  message: {
    status: 'error',
    code: 'DOCUMENT_DOWNLOAD_RATE_LIMIT_EXCEEDED',
    message: 'Document download limit reached. Maximum document requests allowed per 15 minutes.'
  },
  skip: (req) => req.method === 'OPTIONS' || isUserLoggedIn(req)
});

// 5. Global Limiter (Across all IPs to prevent DDoS)
// Completely bypassed for logged-in users
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 2500,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  keyGenerator: (req) => extractClientIp(req),
  message: {
    status: 'error',
    code: 'GLOBAL_RATE_LIMIT_EXCEEDED',
    message: 'Global request rate limit exceeded. System is protecting against DDoS.'
  },
  skip: (req) => req.method === 'OPTIONS' || isUserLoggedIn(req)
});

export default {
  isUserLoggedIn,
  extractClientIp,
  authLimiter,
  customerOnboardingLimiter,
  telecallerLeadLimiter,
  documentDownloadLimiter,
  globalLimiter
};
