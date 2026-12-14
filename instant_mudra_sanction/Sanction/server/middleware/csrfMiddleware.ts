import { Request, Response, NextFunction } from 'express';
import { isAllowedOrigin } from './securityHeaders';

/**
 * LAYER 8: Browser Sessions, Cookie Hardening & CSRF Defense
 */

export const getSecureCookieOptions = () => ({
  httpOnly: true,                               // Prevents JavaScript/XSS reading
  secure: process.env.NODE_ENV === 'production', // Transmitted strictly via HTTPS in production
  sameSite: 'strict' as const,                  // Defends against Cross-Site Request Forgery
  path: '/'
});

/**
 * CSRF Validation Middleware
 * Enforces origin / referer / custom token validation for all state-changing requests
 * carrying session cookies.
 */
export const csrfProtection = (req: Request, res: Response, next: NextFunction) => {
  // Only inspect state-changing HTTP verbs
  const method = req.method.toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    return next();
  }

  // Paths exempt from browser CSRF (machine-to-machine webhooks, public action tokens, initial auth)
  const isExempt = 
    req.path.includes('/webhook') ||
    req.path.includes('/score-callback') ||
    req.path.includes('/bifrost/callback') ||
    req.path.startsWith('/api/loan-action/') ||
    req.path.startsWith('/loan-action/') ||
    req.path.startsWith('/sanction-letter/reject/') ||
    req.path.startsWith('/api/auth/send-otp') ||
    req.path.startsWith('/api/auth/verify-otp') ||
    req.path.startsWith('/api/credit-management/login') ||
    req.path.startsWith('/api/credit-management/register');

  const origin = req.headers.origin;
  const referer = req.headers.referer;
  const customSignature = req.headers['x-client-signature'] || req.headers['x-csrf-token'];

  // 1. Explicit untrusted origin check (even without cookie)
  if (origin && !isAllowedOrigin(origin)) {
    return res.status(403).json({
      status: 'error',
      code: 'CSRF_BLOCKED',
      message: 'Cross-Site Request Forgery blocked: Unauthorized origin domain.'
    });
  }

  // 2. Explicit untrusted referer check
  if (referer && !isAllowedOrigin(referer)) {
    return res.status(403).json({
      status: 'error',
      code: 'CSRF_BLOCKED',
      message: 'Cross-Site Request Forgery blocked: Unauthorized referer domain.'
    });
  }

  // 3. For session-authenticated requests (browser cookies):
  const reqCookies = req.cookies || {};
  const hasSessionCookie = Boolean(
    reqCookies.token || 
    reqCookies.credit_token || 
    reqCookies.telecaller_token
  );

  if (hasSessionCookie && !isExempt) {
    const isTrusted = (origin && isAllowedOrigin(origin)) || 
                      (referer && isAllowedOrigin(referer)) || 
                      Boolean(customSignature);

    if (!isTrusted) {
      return res.status(403).json({
        status: 'error',
        code: 'CSRF_BLOCKED',
        message: 'CSRF Protection: Request rejected due to missing trusted origin or security token.'
      });
    }
  }

  next();
};
