/**
 * Friendly Salary Manager Panel - Web Application Firewall (WAF) Middleware
 * Enforces protocol validation (blocks HTTP/1.0, HTTP/0.9), blocks xmlrpc.php & CMS/bot probes,
 * prohibited HTTP methods (TRACE/TRACK), scanner toolchains (python-requests, Postman, sqlmap),
 * path traversal, SQL injection, and XSS payload signatures.
 */

const DISALLOWED_USER_AGENTS = [
  'python-requests',
  'postmanruntime',
  'postman',
  'insomnia',
  'thunder client',
  'hoppscotch',
  'nikto',
  'sqlmap',
  'nmap',
  'masscan',
  'wpscan',
  'gobuster',
  'dirbuster',
  'dirb',
  'acunetix',
  'havij',
  'burpcollaborator',
  'go-http-client'
];

const BANNED_PATH_PATTERNS = [
  'xmlrpc.php',
  'xmlrpc',
  'wp-login.php',
  'wp-login',
  'wp-admin',
  'wp-content',
  'wp-includes',
  'wp-config',
  'wlwmanifest.xml',
  '.env',
  '.git',
  '.aws',
  '.svn',
  '.sql',
  '.bak',
  '.tar',
  '.gz',
  '.dump',
  'dump.sql',
  'backup.sql',
  'db.sql',
  'backup.zip',
  'phpinfo',
  'eval-stdin',
  'phpmyadmin',
  'pma',
  'adminer',
  'actuator',
  'telescope',
  'web.config'
];

const SQLI_REGEX = /(\bunion\s+select\b|\bselect\s+.*\s+from\b|\binsert\s+into\b|\bdrop\s+table\b|\bupdate\s+.*\s+set\b|information_schema|benchmark\s*\(|sleep\s*\(|waitfor\s+delay|;\s*drop|--\s*$)/i;
const XSS_REGEX = /(<script\b[^>]*>|javascript:\s*|onerror\s*=|onload\s*=|document\.cookie|<iframe\b|<svg\b[^>]*onload)/i;
const PATH_TRAVERSAL_REGEX = /(\.\.[\/\\]|%2e%2e[\/\\]|%2e%2e%2f|%252e%252e|\/etc\/passwd|c:\\windows)/i;

export const wafSecurityMiddleware = (req, res, next) => {
  // Preflight CORS OPTIONS requests bypass inspection
  if (req.method === 'OPTIONS') {
    return next();
  }

  // 1. BLOCK HTTP/1.0 and HTTP/0.9 (Enforces modern HTTP/1.1 or HTTP/2 protocol)
  if (req.httpVersion === '1.0' || req.httpVersion === '0.9') {
    return res.status(505).json({
      status: 'error',
      code: 'HTTP_VERSION_BLOCKED',
      message: 'HTTP/1.0 is deprecated and prohibited by WAF security policy. Please upgrade to HTTP/1.1 or HTTP/2.'
    });
  }

  // 2. BLOCK PROHIBITED HTTP METHODS (TRACE, TRACK, DEBUG)
  if (['TRACE', 'TRACK', 'DEBUG'].includes(req.method.toUpperCase())) {
    return res.status(405).json({
      status: 'error',
      code: 'METHOD_NOT_ALLOWED',
      message: 'HTTP method not allowed by WAF security policy.'
    });
  }

  const rawUrl = (req.originalUrl || req.url || '').toLowerCase();
  const userAgent = (req.headers['user-agent'] || '').toLowerCase();
  const hasPostmanToken = Boolean(req.headers['postman-token']);

  // 3. BLOCK xmlrpc.php & SENSITIVE BOT PROBE PATHS
  for (const pattern of BANNED_PATH_PATTERNS) {
    if (rawUrl.includes(pattern)) {
      console.warn(`[WAF Blocked] Malicious probe path "${pattern}" from IP: ${req.ip}`);
      return res.status(403).json({
        status: 'error',
        code: 'WAF_PROBE_BLOCKED',
        message: 'Access Denied: Requested endpoint is classified as an unauthorized probe and blocked by Friendly Salary WAF.'
      });
    }
  }

  // 4. BLOCK DISALLOWED AUTOMATED TOOLING & PYTHON-REQUESTS (Unless authorized with JWT or Client Key)
  const isDisallowedTool = DISALLOWED_USER_AGENTS.some(tool => userAgent.includes(tool)) || hasPostmanToken;
  const clientKey = req.headers['x-friendly-salary-client-key'] || req.headers['x-client-signature'];
  const hasClientKey = clientKey === (process.env.CLIENT_SECURITY_KEY || 'FriendlySalarySecureClientKey2026_LiveVault!');
  const hasAuthToken = Boolean(
    (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) ||
    req.cookies?.friendly_salary_manager_token ||
    req.cookies?.token ||
    req.cookies?.manager_token
  );
  const isWebhook = rawUrl.includes('/payments/webhook') || rawUrl.includes('/webhook');

  if (isDisallowedTool && !hasClientKey && !hasAuthToken && !isWebhook) {
    return res.status(403).json({
      status: 'error',
      code: 'UNAUTHORIZED_CLIENT',
      message: 'Access Denied: Direct automated tooling / unauthorized scraper access blocked. Verified client signature or auth session required.'
    });
  }

  // 5. BLOCK PATH TRAVERSAL
  if (PATH_TRAVERSAL_REGEX.test(req.originalUrl || '') || PATH_TRAVERSAL_REGEX.test(req.url || '')) {
    return res.status(403).json({
      status: 'error',
      code: 'WAF_TRAVERSAL_BLOCKED',
      message: 'Access Denied: Path traversal attack detected and blocked.'
    });
  }

  // 6. INSPECT QUERY STRINGS FOR SQLi & XSS
  const queryString = (req.originalUrl || '').split('?')[1] || '';
  if (queryString) {
    try {
      const normalizedQuery = queryString.replace(/\+/g, ' ');
      const decodedQuery = decodeURIComponent(normalizedQuery);
      if (SQLI_REGEX.test(decodedQuery) || SQLI_REGEX.test(queryString)) {
        return res.status(403).json({
          status: 'error',
          code: 'WAF_SQLI_BLOCKED',
          message: 'Access Denied: Potentially malicious SQL signature detected in query parameters.'
        });
      }

      if (XSS_REGEX.test(decodedQuery)) {
        return res.status(403).json({
          status: 'error',
          code: 'WAF_XSS_BLOCKED',
          message: 'Access Denied: Potentially malicious script / XSS payload detected.'
        });
      }
    } catch {
      return res.status(400).json({
        status: 'error',
        code: 'BAD_REQUEST_PAYLOAD',
        message: 'Malformed request query string'
      });
    }
  }

  // 7. INSPECT REQUEST BODY FOR SQLi & XSS
  if (req.body && typeof req.body === 'object') {
    const checkThreat = (val, key) => {
      // Skip password fields so complex passwords with symbols aren't false-positive flagged
      if (['password', 'newPassword', 'currentPassword', 'confirmPassword'].includes(key)) {
        return null;
      }
      if (typeof val === 'string') {
        if (SQLI_REGEX.test(val)) return 'sqli';
        if (XSS_REGEX.test(val)) return 'xss';
      } else if (typeof val === 'object' && val !== null) {
        for (const [subKey, subVal] of Object.entries(val)) {
          const res = checkThreat(subVal, subKey);
          if (res) return res;
        }
      }
      return null;
    };

    for (const [k, v] of Object.entries(req.body)) {
      const threat = checkThreat(v, k);
      if (threat === 'sqli') {
        return res.status(403).json({
          status: 'error',
          code: 'WAF_SQLI_BLOCKED',
          message: 'Access Denied: Potentially malicious SQL signature detected in request body.'
        });
      }
      if (threat === 'xss') {
        return res.status(403).json({
          status: 'error',
          code: 'WAF_XSS_BLOCKED',
          message: 'Access Denied: Potentially malicious script / XSS payload detected in request body.'
        });
      }
    }
  }

  next();
};

export default wafSecurityMiddleware;
