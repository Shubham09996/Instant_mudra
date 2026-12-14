/**
 * Friendly Salary CSRF Defense Middleware
 * Protects state-changing operations carrying session cookies against Cross-Site Request Forgery.
 */

const ENV_ALLOWED = (process.env.ALLOWED_ORIGINS || process.env.CORS_ORIGIN || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

const ALLOWED_ORIGINS = [
  ...ENV_ALLOWED.filter(s => s !== '*'),
  'https://instant-mudra.vercel.app',
  'https://instant-mudra-ceno.vercel.app',
  'https://instant-mudra-kf8u.vercel.app',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://localhost:3000',
  'http://localhost:5001',
  'http://localhost:5002',
  'http://127.0.0.1:5174',
  'http://127.0.0.1:5002'
];

export function isAllowedOrigin(origin) {
  if (!origin) return false;
  return ALLOWED_ORIGINS.some(o => origin === o || origin.startsWith(o)) ||
    origin.includes('.vercel.app') ||
    origin.includes('.onrender.com') ||
    origin.includes('localhost') ||
    origin.includes('127.0.0.1');
}

export const csrfValidationMiddleware = (req, res, next) => {
  // Safe read methods don't modify state
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  // Webhooks are machine-to-machine with signature validation
  if (req.path.includes('/webhook') || req.path.includes('/payments/webhook')) {
    return next();
  }

  const hasSessionCookie = Boolean(
    req.cookies?.friendly_salary_manager_token ||
    req.cookies?.token || 
    req.cookies?.manager_token || 
    req.cookies?.admin_token || 
    req.cookies?.telecaller_token
  );

  // If request does not carry cookies (e.g., pure API token client), CSRF does not apply
  if (!hasSessionCookie) {
    return next();
  }

  // Check custom CSRF / Client headers
  const customCsrfHeader = req.headers['x-csrf-token'] || req.headers['x-client-signature'] || req.headers['x-friendly-salary-client-key'];
  if (customCsrfHeader) {
    return next();
  }

  // Verify Origin or Referer matches authorized domains
  const origin = req.headers.origin;
  const referer = req.headers.referer;

  const validOrigin = origin ? isAllowedOrigin(origin) : false;
  const validReferer = referer ? (
    ALLOWED_ORIGINS.some(o => referer.startsWith(o)) ||
    referer.includes('.vercel.app') ||
    referer.includes('.onrender.com') ||
    referer.includes('localhost') ||
    referer.includes('127.0.0.1')
  ) : false;

  if (validOrigin || validReferer) {
    return next();
  }

  // If carrying cookies from untrusted external origin -> Block CSRF attempt
  console.warn(`[CSRF Blocked] Untrusted state-changing request from Origin="${origin}", Referer="${referer}", IP=${req.ip}`);
  return res.status(403).json({
    status: 'error',
    code: 'CSRF_BLOCKED',
    message: 'Access Denied: State-changing request failed CSRF origin / anti-tampering verification.'
  });
};

export default csrfValidationMiddleware;
