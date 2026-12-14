import type { Request, Response, NextFunction } from 'express';
import { isAllowedOriginOrReferer } from './antiScraperMiddleware.js';

/**
 * LAYER 8: Cross-Site Request Forgery (CSRF) Defense Middleware
 */
export const csrfProtection = (req: Request, res: Response, next: NextFunction): any => {
  // Only state-changing HTTP methods require CSRF validation
  const stateChangingMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
  if (!stateChangingMethods.includes(req.method.toUpperCase())) {
    return next();
  }

  // Exempt webhooks from CSRF checks (they use cryptographic HMAC signature validation)
  if (req.path.includes('/webhook') || req.path.includes('/payment/webhook')) {
    return next();
  }

  const hasSessionCookie = Boolean((req as any).cookies?.token || (req as any).cookies?.telecaller_token);
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
  const referer = typeof req.headers.referer === 'string' ? req.headers.referer : undefined;

  // 1. Explicit external origin check (blocks cross-site forged requests like evil-attacker.com)
  if (origin && !isAllowedOriginOrReferer(origin)) {
    return res.status(403).json({
      status: 'error',
      code: 'CSRF_BLOCKED',
      message: 'Cross-Site Request Forgery attempt detected and blocked.'
    });
  }

  if (referer && !isAllowedOriginOrReferer(referer)) {
    return res.status(403).json({
      status: 'error',
      code: 'CSRF_BLOCKED',
      message: 'Cross-Site Request Forgery attempt detected and blocked.'
    });
  }

  // 2. If session cookie is attached, require either trusted origin/referer OR custom anti-CSRF header
  if (hasSessionCookie) {
    const hasCustomHeader = Boolean(
      req.headers['x-csrf-token'] ||
      req.headers['x-client-signature'] ||
      req.headers['x-geetpay-client-key'] ||
      req.headers['x-friendlysalary-client-key'] ||
      req.headers['x-requested-with'] === 'XMLHttpRequest'
    );

    const isTrustedSource = isAllowedOriginOrReferer(origin) || isAllowedOriginOrReferer(referer);

    if (!hasCustomHeader && !isTrustedSource) {
      return res.status(403).json({
        status: 'error',
        code: 'CSRF_BLOCKED',
        message: 'Cross-Site Request Forgery attempt detected: Missing anti-CSRF token or trusted origin.'
      });
    }
  }

  next();
};

export default csrfProtection;
