"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clientVerificationMiddleware = exports.csrfDefenseMiddleware = exports.protectStaticDocs = exports.antiCachingMiddleware = exports.blockDirectJson = exports.wafMiddleware = exports.hasValidClientKey = exports.isAllowedReferer = exports.isAllowedOrigin = exports.allowedOrigins = void 0;
const auth_middleware_1 = require("./auth.middleware");
exports.allowedOrigins = [
    ...(process.env.CORS_ORIGIN && process.env.CORS_ORIGIN !== '*'
        ? process.env.CORS_ORIGIN.split(',').map(s => s.trim()).filter(Boolean)
        : []),
    process.env.FRONTEND_URL,
    process.env.PUBLIC_SITE_URL,
    process.env.CLN_MNGR_URL,
    process.env.CLN_TL_URL,
    process.env.CLN_TM_URL,
    'https://instantmudraclnmgr.vercel.app',
    'https://instantmudraclntl-eta.vercel.app',
    'https://instantmudraclntm.vercel.app',
    'https://im-collection-mngr.servrix.cloud',
    'https://im-collection-tl.servrix.cloud',
    'https://im-collection-tm.servrix.cloud',
    'https://instant-mudra-ceno.vercel.app',
    'https://instant-mudra.onrender.com',
    'https://instantmudra.net',
    'https://www.instantmudra.net',
    'https://instant-mudra-kf8u.vercel.app',
    'http://localhost:3000',
    'http://localhost:5173',
    'http://localhost:5000',
    'http://localhost:5005',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:5000',
    'http://127.0.0.1:5005'
].filter(Boolean);
const isAllowedOrigin = (origin) => {
    if (!origin)
        return false;
    if (process.env.CORS_ORIGIN === '*')
        return true;
    return (exports.allowedOrigins.includes(origin) ||
        /^https?:\/\/([a-zA-Z0-9-]+\.)?vercel\.app$/.test(origin) ||
        /^https?:\/\/([a-zA-Z0-9-]+\.)?onrender\.com$/.test(origin) ||
        /^https:\/\/im-collection-(mngr|tl|tm)\.servrix\.cloud$/.test(origin) ||
        /^https?:\/\/([a-zA-Z0-9-]+\.)?instantmudra\.net(:[0-9]+)?$/.test(origin) ||
        /^http:\/\/localhost(:[0-9]+)?$/.test(origin) ||
        /^http:\/\/127\.0\.0\.1(:[0-9]+)?$/.test(origin));
};
exports.isAllowedOrigin = isAllowedOrigin;
const isAllowedReferer = (referer) => {
    if (!referer)
        return false;
    return (exports.allowedOrigins.some(o => referer.startsWith(o)) ||
        referer.includes('vercel.app') ||
        referer.includes('onrender.com') ||
        /^https:\/\/im-collection-(mngr|tl|tm)\.servrix\.cloud(?:\/|$)/.test(referer) ||
        referer.includes('instantmudra.net') ||
        referer.includes('localhost') ||
        referer.includes('127.0.0.1'));
};
exports.isAllowedReferer = isAllowedReferer;
const hasValidClientKey = (req) => {
    const clientKey = req.headers['x-client-signature'] ||
        req.headers['x-client-key'] ||
        req.headers['x-app-client-key'] ||
        req.headers['x-internal-client-key'] ||
        req.headers['x-admin-registration-key'];
    if (!clientKey)
        return false;
    const validKeys = [
        process.env.CLIENT_SECURITY_KEY,
        process.env.ADMIN_REGISTRATION_KEY,
        'instant_mudra_client_secure_sig_key_2026',
        'instant_mudra_master_admin_registration_key_2026'
    ].filter(Boolean);
    return validKeys.includes(String(clientKey).trim());
};
exports.hasValidClientKey = hasValidClientKey;
/**
 * 4. WEB APPLICATION FIREWALL (WAF) & PROBING PROTECTION
 */
const wafMiddleware = (req, res, next) => {
    // 1. Reject deprecated HTTP/1.0 protocol requests with HTTP 505
    if (req.httpVersion === '1.0') {
        return res.status(505).json({
            success: false,
            status: 'error',
            code: 'HTTP_1_0_PROHIBITED',
            message: 'HTTP/1.0 protocol is outdated and prohibited by WAF. Please use HTTP/1.1 or HTTP/2.'
        });
    }
    const pathLower = (req.path || '').toLowerCase();
    // 2. Block direct file extension probes (.json, .sql, .env, .bak, .git)
    if (pathLower.endsWith('.json')) {
        return res.status(403).json({
            success: false,
            status: 'error',
            code: 'DIRECT_JSON_PROHIBITED',
            message: 'Direct .json extension endpoint access is prohibited. Please use standard REST API routes.'
        });
    }
    const sensitiveExtensions = ['.sql', '.env', '.bak', '.git', '.log', '.yml', '.yaml', '.sh'];
    if (sensitiveExtensions.some(ext => pathLower.endsWith(ext)) ||
        pathLower.includes('.git/') ||
        pathLower.includes('.env')) {
        return res.status(403).json({
            success: false,
            status: 'error',
            code: 'PROHIBITED_FILE_PROBE',
            message: 'Access to sensitive file extensions (.sql, .env, .bak, .git) is strictly prohibited.'
        });
    }
    // 3. Block xmlrpc.php & CMS probes
    if (pathLower.includes('xmlrpc.php') || pathLower.includes('wp-login') || pathLower.includes('wp-admin')) {
        return res.status(403).json({
            success: false,
            status: 'error',
            code: 'WAF_PROBE_BLOCKED',
            message: 'Access Denied: xmlrpc.php and automated CMS probing are blocked by backend WAF.'
        });
    }
    // 4. Block Disallowed Tools & Vulnerability Scanners
    const ua = String(req.headers['user-agent'] || '').toLowerCase();
    const authHeader = req.headers['authorization'];
    let tokenCandidate = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!tokenCandidate && req.query?.token) {
        tokenCandidate = String(req.query.token).trim();
    }
    if (!tokenCandidate && req.cookies?.token) {
        tokenCandidate = req.cookies.token;
    }
    const isBearerVerified = Boolean(tokenCandidate && (0, auth_middleware_1.verifyJwtToken)(tokenCandidate));
    const hasClientKey = (0, exports.hasValidClientKey)(req);
    // Vulnerability Scanners (always blocked)
    const scannerSignatures = ['sqlmap', 'nikto', 'acunetix', 'nmap', 'masscan', 'w3af', 'dirbuster', 'gobuster', 'havij'];
    if (scannerSignatures.some(sig => ua.includes(sig))) {
        return res.status(403).json({
            success: false,
            status: 'error',
            code: 'WAF_SCANNER_BLOCKED',
            message: 'Access Denied: Automated security scanner detected and blocked by WAF.'
        });
    }
    // Disallowed automated tools (postman, insomnia, python-requests, curl, etc.)
    const isHealthCheck = pathLower === '/' || pathLower === '/health' || pathLower === '/api/health';
    const isRegistration = pathLower.includes('/register') || pathLower.includes('/create-user');
    const isDocumentPreview = pathLower.includes('/document-preview') || pathLower.includes('/preview-doc') || pathLower.includes('/view-document');
    if (isRegistration && req.method === 'POST') {
        const masterKey = req.headers['x-admin-registration-key'];
        const validMasterKey = process.env.ADMIN_REGISTRATION_KEY || 'instant_mudra_master_admin_registration_key_2026';
        if (!isBearerVerified && (!masterKey || masterKey !== validMasterKey)) {
            return res.status(403).json({
                success: false,
                status: 'error',
                code: 'REGISTRATION_PROHIBITED',
                message: 'Access Denied: Registration requires elevated superadmin credentials or valid internal registration key.'
            });
        }
    }
    const toolSignatures = ['postman', 'insomnia', 'python-requests', 'curl', 'wget', 'httpie'];
    const isTool = toolSignatures.some(t => ua.includes(t));
    if (!isHealthCheck && !isRegistration && !isDocumentPreview && isTool && !isBearerVerified && !hasClientKey) {
        if (ua.includes('python-requests') || ua.includes('curl') || ua.includes('wget')) {
            return res.status(401).json({
                success: false,
                status: 'error',
                code: 'UNAUTHORIZED_ACCESS',
                message: 'Access Denied: Authentication token required to access this resource. Direct URL access is prohibited.'
            });
        }
        return res.status(403).json({
            success: false,
            status: 'error',
            code: 'DISALLOWED_USER_AGENT',
            message: 'Access Denied: Direct tool navigation without verified Bearer token or client secret is prohibited.'
        });
    }
    // 5. Sanitize and block SQL Injection & XSS Signatures
    const rawUrl = req.url || '';
    const queryString = decodeURIComponent(rawUrl.replace(/\+/g, ' '));
    const bodyString = typeof req.body === 'object' ? JSON.stringify(req.body) : String(req.body || '');
    const payloadToCheck = `${rawUrl} ${queryString} ${bodyString}`.toLowerCase();
    const sqliPatterns = [
        /union[\s+]+select/i,
        /information_schema/i,
        /--/,
        /;\s*drop\s+table/i,
        /;\s*delete\s+from/i,
        /or[\s+]+1[\s+]*=[\s+]*1/i
    ];
    const xssPatterns = [
        /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/i,
        /javascript:/i,
        /onerror\s*=/i,
        /onload\s*=/i
    ];
    if (sqliPatterns.some(pattern => pattern.test(payloadToCheck)) || xssPatterns.some(pattern => pattern.test(payloadToCheck))) {
        return res.status(403).json({
            success: false,
            status: 'error',
            code: 'WAF_ATTACK_DETECTED',
            message: 'Potential SQL Injection or XSS payload detected and blocked by WAF.'
        });
    }
    return next();
};
exports.wafMiddleware = wafMiddleware;
/**
 * Layer 3: Block Direct .json URL Probing
 */
const blockDirectJson = (req, res, next) => {
    if (req.path.toLowerCase().endsWith('.json')) {
        return res.status(403).json({
            success: false,
            status: 'error',
            code: 'DIRECT_JSON_PROHIBITED',
            message: 'Direct .json extension endpoint access is prohibited. Please use standard REST API routes.'
        });
    }
    return next();
};
exports.blockDirectJson = blockDirectJson;
/**
 * 5. SENSITIVE DATA ANTI-CACHING HEADERS
 */
const antiCachingMiddleware = (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
    next();
};
exports.antiCachingMiddleware = antiCachingMiddleware;
/**
 * 3. SECURE STATIC UPLOADS & DOCUMENTS
 */
const protectStaticDocs = (req, res, next) => {
    if (req.method === 'OPTIONS')
        return res.status(200).end();
    // a) Block path traversal attempts
    const rawUrl = req.url || '';
    if (rawUrl.includes('..') || rawUrl.includes('%2e%2e') || rawUrl.includes('\\')) {
        return res.status(403).json({
            success: false,
            status: 'error',
            code: 'PATH_TRAVERSAL_FORBIDDEN',
            message: 'Forbidden path traversal attempt'
        });
    }
    // b) Accept valid JWT token from Bearer header OR ?token=<jwt> query parameter OR cookies
    let token = null;
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.slice(7).trim();
    }
    if (!token && req.query?.token) {
        token = String(req.query.token).trim();
    }
    if (!token && req.cookies) {
        token = req.cookies.token || req.cookies.telecaller_token;
    }
    // c) Cryptographically verify the token
    const verifiedUser = token ? (0, auth_middleware_1.verifyJwtToken)(token) : null;
    const hasClientKey = (0, exports.hasValidClientKey)(req);
    const origin = req.headers.origin;
    const referer = req.headers.referer;
    const isTrustedOrigin = origin ? (0, exports.isAllowedOrigin)(origin) : false;
    const isTrustedReferer = referer ? (0, exports.isAllowedReferer)(referer) : false;
    // Reject unauthorized visits with HTTP 401
    if (!verifiedUser && !hasClientKey && !isTrustedOrigin && !isTrustedReferer) {
        return res.status(401).json({
            success: false,
            status: 'error',
            code: 'UNAUTHORIZED_DOCUMENT_ACCESS',
            message: 'Access Denied: Authentication token required to access documents. Direct URL access is prohibited.'
        });
    }
    if (verifiedUser) {
        req.user = verifiedUser;
    }
    return next();
};
exports.protectStaticDocs = protectStaticDocs;
/**
 * Cross-Site Request Forgery (CSRF) Defense
 */
const csrfDefenseMiddleware = (req, res, next) => {
    const method = req.method.toUpperCase();
    const isStateChanging = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
    if (!isStateChanging) {
        return next();
    }
    const path = req.path || '';
    if (path.includes('/webhook') ||
        path.startsWith('/RZHOOK') ||
        path.startsWith('/CFHOOK') ||
        path.includes('/payments/razorpay') ||
        path.includes('/payments/cashfree')) {
        return next();
    }
    const hasSessionCookie = Boolean(req.cookies?.token || req.cookies?.telecaller_token);
    const origin = req.headers.origin;
    const referer = req.headers.referer;
    const hasClientKey = (0, exports.hasValidClientKey)(req);
    if (hasSessionCookie || origin) {
        const isOriginTrusted = origin ? (0, exports.isAllowedOrigin)(origin) : false;
        const isRefererTrusted = referer ? (0, exports.isAllowedReferer)(referer) : false;
        if (!isOriginTrusted && !isRefererTrusted && !hasClientKey) {
            return res.status(403).json({
                success: false,
                status: 'error',
                code: 'CSRF_BLOCKED',
                message: 'Cross-Site Request Forgery attempt detected and blocked from unauthorized origin.'
            });
        }
    }
    return next();
};
exports.csrfDefenseMiddleware = csrfDefenseMiddleware;
/**
 * Client Verification Middleware: Blocks spoofed browser User-Agents without token or client signature.
 */
const clientVerificationMiddleware = (req, res, next) => {
    const path = req.path || '';
    // Public or independently guarded routes
    if (path === '/' ||
        path === '/health' ||
        path === '/api/health' ||
        path.startsWith('/customer_documents') ||
        path.startsWith('/uploads') ||
        path.startsWith('/documents') ||
        path.includes('/document-preview') ||
        path.includes('/preview-doc') ||
        path.includes('/view-document') ||
        path.includes('/webhook') ||
        path.startsWith('/RZHOOK') ||
        path.startsWith('/CFHOOK') ||
        path.includes('/auth/login') ||
        path.includes('/webhook/login') ||
        path.includes('/pay/')) {
        return next();
    }
    const ua = String(req.headers['user-agent'] || '');
    const isBrowserUa = ua.includes('Mozilla') || ua.includes('Chrome') || ua.includes('Safari');
    const isPythonOrScraper = ua.includes('python-requests') || ua.includes('curl') || ua.includes('Wget') || !ua;
    const authHeader = req.headers['authorization'];
    const hasToken = Boolean(req.user ||
        (authHeader && authHeader.startsWith('Bearer ')) ||
        req.query?.token ||
        req.cookies?.token ||
        req.cookies?.telecaller_token);
    const origin = req.headers.origin;
    const referer = req.headers.referer;
    const isTrustedOrigin = origin ? (0, exports.isAllowedOrigin)(origin) : false;
    const isTrustedReferer = referer ? (0, exports.isAllowedReferer)(referer) : false;
    const hasClientKey = (0, exports.hasValidClientKey)(req);
    // If direct browser navigation without any authentication, valid origin, or security key
    if (isBrowserUa && !hasToken && !isTrustedOrigin && !isTrustedReferer && !hasClientKey) {
        return res.status(401).json({
            success: false,
            status: 'error',
            code: 'UNAUTHORIZED_ACCESS',
            message: 'Access Denied: Authentication token required to access this resource. Direct URL access is prohibited.'
        });
    }
    // If scraper User-Agent without token or client key
    if (isPythonOrScraper && !hasToken && !hasClientKey) {
        return res.status(401).json({
            success: false,
            status: 'error',
            code: 'UNAUTHORIZED_ACCESS',
            message: 'Access Denied: Authentication token required to access this resource. Direct URL access is prohibited.'
        });
    }
    return next();
};
exports.clientVerificationMiddleware = clientVerificationMiddleware;
exports.default = {
    wafMiddleware: exports.wafMiddleware,
    blockDirectJson: exports.blockDirectJson,
    antiCachingMiddleware: exports.antiCachingMiddleware,
    protectStaticDocs: exports.protectStaticDocs,
    csrfDefenseMiddleware: exports.csrfDefenseMiddleware,
    clientVerificationMiddleware: exports.clientVerificationMiddleware,
    isAllowedOrigin: exports.isAllowedOrigin,
    isAllowedReferer: exports.isAllowedReferer,
    hasValidClientKey: exports.hasValidClientKey,
    allowedOrigins: exports.allowedOrigins
};
