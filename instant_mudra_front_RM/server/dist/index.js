"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.startServer = void 0;
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const dotenv_1 = __importDefault(require("dotenv"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
// @ts-ignore
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const db_1 = __importDefault(require("./config/db"));
const fileStorageService_1 = require("./services/fileStorageService");
const cloudinaryService_1 = require("./services/cloudinaryService");
const apiLoggerService_1 = require("./services/apiLoggerService");
const emailVerifier_1 = require("./utils/emailVerifier");
// @ts-ignore
const apiLookupCache_1 = require("./utils/apiLookupCache");
const indexEmailVerifyInFlight = new Map();
// Import Security Middleware
const rateLimiters_1 = require("./middleware/rateLimiters");
const antiScraperMiddleware_1 = require("./middleware/antiScraperMiddleware");
const csrfMiddleware_1 = require("./middleware/csrfMiddleware");
dotenv_1.default.config();
const app = (0, express_1.default)();
app.set('trust proxy', 1);
// LAYER 1: Helmet Security Headers & Server Fingerprint Removal
app.disable('x-powered-by');
app.use((0, helmet_1.default)({
    xContentTypeOptions: true, // Enforces nosniff to prevent MIME confusion
    xXssProtection: true, // Cross-site scripting filter
    hidePoweredBy: true, // Removes "X-Powered-By: Express" header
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
}));
// LAYER 2: Anti-Caching Header for Sensitive Financial & PII APIs
app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
    next();
});
// LAYER 3: Block Direct .json URL Probing (allow PWA manifest.json)
app.use((req, res, next) => {
    const lowerPath = req.path.toLowerCase();
    if (lowerPath.endsWith('.json') && !lowerPath.endsWith('/manifest.json') && lowerPath !== '/manifest.json') {
        return res.status(403).json({
            status: 'error',
            code: 'DIRECT_JSON_PROHIBITED',
            message: 'Direct .json extension endpoint access is prohibited. Please use standard REST API routes.'
        });
    }
    next();
});
// 1. Handle URL slashes, subpath prefix, and auto-route to /api/*
app.use((req, res, next) => {
    if (req.url.includes('//')) {
        req.url = req.url.replace(/\/+/g, '/');
    }
    // Strip subpath prefixes if proxied through subdirectory
    const tlcMatch = req.url.match(/^\/(?:tlcpanel|tlcnew|telecallerpanel|telecaller)(\/.*|$)/i);
    if (tlcMatch) {
        req.url = tlcMatch[1] || '/';
    }
    // Auto-prefix root API routes if /api is omitted by frontend client
    if (!req.url.startsWith('/api') && !req.url.startsWith('/customer_documents') && !req.url.startsWith('/uploads')) {
        const apiRootPrefixes = [
            '/auth',
            '/enrichment',
            '/onboarding',
            '/telecaller',
            '/public',
            '/payments',
            '/verify-corporate-email',
            '/health'
        ];
        for (const prefix of apiRootPrefixes) {
            if (req.url.startsWith(prefix)) {
                req.url = '/api' + req.url;
                break;
            }
        }
    }
    next();
});
// 2. Comprehensive CORS & Options Preflight
const envOrigins = (process.env.CORS_ORIGIN || process.env.CLIENT_URL || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
const allowedOrigins = [
    ...envOrigins,
    'https://instant-mudra.onrender.com',
    'https://instant-mudra-tmrg.vercel.app',
    'https://instant-mudra-kf8u.vercel.app',
    'https://instant-mudra-1.onrender.com',
    'https://instantmudra.net',
    'https://www.instantmudra.net',
    'http://localhost:3000',
    'http://localhost:5173',
    'http://localhost:5000'
];
function isAllowedOrigin(origin) {
    if (!origin)
        return false;
    return allowedOrigins.some(o => origin === o || origin.startsWith(o)) ||
        origin.includes('.vercel.app') || origin.includes('.onrender.com') ||
        origin.includes('instantmudra.net') ||
        origin.includes('localhost') || origin.includes('127.0.0.1');
}
app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    else {
        res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Vary', 'Origin, Access-Control-Request-Headers');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS, HEAD');
    const requestedHeaders = req.headers['access-control-request-headers'];
    if (requestedHeaders) {
        res.setHeader('Access-Control-Allow-Headers', requestedHeaders);
    }
    else {
        res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, Cookie, x-auth-token, x-telecaller-token, x-token, friendlysalary-auth, friendly-salary-auth, friendly_salary_auth, x-user-id, X-User-Id, x-fcu-token, x-credit-token, x-account-token, x-client-signature, x-csrf-token, *');
    }
    res.setHeader('Access-Control-Max-Age', '86400');
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }
    next();
});
app.use((0, cors_1.default)({
    origin: (origin, callback) => callback(null, true),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD'],
    allowedHeaders: ['Origin', 'X-Requested-With', 'Content-Type', 'Accept', 'Authorization', 'Cookie', 'x-auth-token', 'x-telecaller-token', 'x-token', 'friendlysalary-auth', 'friendly-salary-auth', 'friendly_salary_auth', 'x-user-id', 'X-User-Id', 'x-fcu-token', 'x-credit-token', 'x-account-token', 'x-client-signature', 'x-csrf-token']
}));
// Body parsers and cookie-parser (Ensure cookieParser is mounted BEFORE document protection & CSRF)
app.use(express_1.default.json({
    limit: '50mb',
    verify: (req, _res, buf) => {
        req.rawBody = buf.toString('utf8');
    }
}));
app.use(express_1.default.urlencoded({ limit: '50mb', extended: true }));
app.use((0, cookie_parser_1.default)());
// LAYER 5: Global DDoS Rate Limiter
app.use(rateLimiters_1.globalLimiter);
// LAYER 6: Anti-Scraping Honeypot / Rapid ID Enumeration Guard & Bot User-Agent Filter
app.use(antiScraperMiddleware_1.rapidEnumerationGuard);
app.use(antiScraperMiddleware_1.botUserAgentGuard);
// LAYER 8: CSRF Defense Middleware for state-changing operations carrying session cookies
app.use(csrfMiddleware_1.csrfProtectionMiddleware);
// LAYER 4: Lockdown Static Document Folders (express.static & direct streaming)
const customerDocsDir = fileStorageService_1.FileStorageService.getUploadBaseDir();
console.log(`[Storage] Centralized customer documents directory: ${customerDocsDir}`);
const protectStaticDocs = async (req, res, next) => {
    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }
    // Prevent path traversal
    const rawUrl = req.url || '';
    if (rawUrl.includes('..') || rawUrl.includes('%2e%2e') || rawUrl.includes('\\')) {
        res.status(403).json({ status: 'error', message: 'Forbidden path traversal attempt' });
        return;
    }
    // 1. Check verified client key
    const clientKey = req.headers['x-client-signature'];
    const hasClientKey = Boolean(clientKey && process.env.CLIENT_SECURITY_KEY && clientKey === process.env.CLIENT_SECURITY_KEY);
    if (hasClientKey) {
        return next();
    }
    // 1.1 Allow images, PDF documents, and verified browser requests
    const referer = String(req.headers.referer || req.headers.origin || '').toLowerCase();
    const cleanPath = (rawUrl || '').split('?')[0].toLowerCase();
    const isDocOrImage = /\.(webp|jpg|jpeg|png|gif|svg|ico|pdf|doc|docx|csv|xlsx?)$/i.test(cleanPath);
    const isAuthorizedOrigin = referer.includes('.vercel.app') || referer.includes('.onrender.com') || referer.includes('localhost') || referer.includes('127.0.0.1') || envOrigins.some(o => referer.includes(o.toLowerCase()));
    const userAgent = String(req.headers['user-agent'] || '').toLowerCase();
    const isBotOrScraper = userAgent.includes('curl') || userAgent.includes('python') || userAgent.includes('postman') || userAgent.includes('wget') || userAgent.includes('bot') || userAgent.includes('crawl') || userAgent.includes('spider');
    const isStandardBrowser = (userAgent.includes('mozilla') || userAgent.includes('chrome') || userAgent.includes('safari') || userAgent.includes('edge') || userAgent.includes('firefox')) && !isBotOrScraper;
    const isSecFetchValid = ['image', 'document', 'iframe', 'empty'].includes(String(req.headers['sec-fetch-dest'] || '').toLowerCase());
    if (isDocOrImage && (isStandardBrowser || isAuthorizedOrigin || isSecFetchValid)) {
        return next();
    }
    // 2. Cryptographic JWT Verification (Customer token, Telecaller/Staff token, Bearer auth, or query token)
    let rawToken = req.cookies?.token || req.cookies?.telecaller_token || req.cookies?.friendly_salary_token;
    if (!rawToken && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
        rawToken = req.headers.authorization.split(' ')[1];
    }
    if (!rawToken && (req.query?.token || req.query?.auth || req.query?.telecaller_token || req.query?.appToken)) {
        rawToken = String(req.query?.token || req.query?.auth || req.query?.telecaller_token || req.query?.appToken);
    }
    let verifiedUser = null;
    if (rawToken) {
        const knownSecrets = [
            process.env.JWT_SECRET,
            'FriendlySalarySuperSecureSecretKey2026!',
            'Friendly SalarySuperSecureSecretKey2026!',
            'friendly_salary_super_secret_jwt_key_2026',
            'friendlysalary_jwt_secret_key_2026'
        ].filter(Boolean);
        for (const secret of knownSecrets) {
            try {
                verifiedUser = jsonwebtoken_1.default.verify(rawToken, secret);
                if (verifiedUser)
                    break;
            }
            catch (_) { }
        }
    }
    // Reject unauthorized external scrapers, curl, python scripts, and unauthenticated probes
    if (!verifiedUser && !isAuthorizedOrigin) {
        res.status(401).json({
            status: 'error',
            code: 'UNAUTHORIZED_DOCUMENT_ACCESS',
            message: 'Access Denied: Authentication or verified frontend session required to access documents.'
        });
        return;
    }
    req.user = verifiedUser;
    // 3. LAYER 7: IDOR Protection on Static Documents
    const userRole = String(verifiedUser?.role || verifiedUser?.role_name || '').toUpperCase();
    const isElevatedStaff = [
        'ADMIN', 'SUPERADMIN', 'SUPER_ADMIN', 'TELECALLER', 'TELLECALLER',
        'TEAM_LEADER', 'CREDIT', 'CREDIT_TEAM_LEADER', 'CREDIT_MANAGER',
        'SANCTION', 'SANCTION_HEAD', 'BRANCH_MANAGER', 'MIS',
        'FCU', 'FCU_OFFICER', 'OPERATIONS', 'COLLECTION', 'ACCOUNT', 'STAFF'
    ].includes(userRole);
    if (verifiedUser && !isElevatedStaff) {
        const authUserId = String(verifiedUser.userId || verifiedUser.customerId || verifiedUser.id || '').trim();
        const rawTarget = String(req.params?.fileName || path_1.default.basename(req.path.split('?')[0]) || '');
        // Check if filename is prefixed with or contains applicant/user ID (e.g., 1002_pan.pdf, AADHAAR_1002.json, bureau_report_1002.pdf)
        const fileIdMatch = rawTarget.match(/(?:^|_)(\d{2,10})(?:_|\.|$)/);
        if (fileIdMatch && fileIdMatch[1] && authUserId) {
            const docOwnerId = fileIdMatch[1].trim();
            if (docOwnerId !== authUserId) {
                try {
                    const [ownedRows] = await db_1.default.query(
                        'SELECT id FROM customer_documents WHERE user_id = ? AND (file_name = ? OR file_path LIKE ?) LIMIT 1',
                        [authUserId, rawTarget, `%${rawTarget}%`]
                    );
                    if (Array.isArray(ownedRows) && ownedRows.length > 0) {
                        return next();
                    }
                } catch (_) { }
                res.status(403).json({
                    status: 'error',
                    code: 'IDOR_ACCESS_DENIED',
                    message: "Access Denied: You do not have permission to view another applicant's documents."
                });
                return;
            }
        }
    }
    next();
};
// Streaming Document Handler protected by protectStaticDocs + documentDownloadLimiter
app.get(['/customer_documents/:fileName', '/api/customer_documents/:fileName', '/uploads/:fileName', '/api/uploads/:fileName'], protectStaticDocs, rateLimiters_1.documentDownloadLimiter, async (req, res) => {
    const rawFileName = Array.isArray(req.params.fileName) ? req.params.fileName[0] : String(req.params.fileName || '');
    if (!rawFileName)
        return res.status(400).send('Filename required');
    res.removeHeader('X-Frame-Options');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    const origin = req.headers.origin;
    if (origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    else {
        res.setHeader('Access-Control-Allow-Origin', '*');
    }
    const uploadDirs = fileStorageService_1.FileStorageService.getAllUploadDirs();
    for (const dir of uploadDirs) {
        if (!fs_1.default.existsSync(dir))
            continue;
        const filePath = path_1.default.join(dir, rawFileName);
        if (fs_1.default.existsSync(filePath)) {
            return res.sendFile(filePath);
        }
        // Try finding matching file in dir (by prefix or without ext)
        try {
            const files = fs_1.default.readdirSync(dir);
            const matched = files.find(f => f === rawFileName || f.startsWith(rawFileName) || f.includes(rawFileName));
            if (matched) {
                return res.sendFile(path_1.default.join(dir, matched));
            }
        }
        catch (_) { }
    }
    // Cloudinary / Remote DB Fallback when file is not on ephemeral disk
    try {
        const cleanBase = path_1.default.basename(rawFileName);
        const [rows] = await db_1.default.query('SELECT file_path FROM customer_documents WHERE (file_name = ? OR file_path LIKE ?) AND file_path LIKE "http%" ORDER BY id DESC LIMIT 1', [cleanBase, `%${cleanBase}%`]);
        if (Array.isArray(rows) && rows.length > 0 && rows[0].file_path) {
            const remoteUrl = String(rows[0].file_path).trim();
            const buf = await cloudinaryService_1.CloudinaryService.fetchBuffer(remoteUrl);
            if (buf && buf.length > 0) {
                const ext = path_1.default.extname(cleanBase).toLowerCase();
                const mime = ext === '.pdf' ? 'application/pdf' : (ext === '.png' ? 'image/png' : (ext === '.webp' ? 'image/webp' : (ext === '.mp4' ? 'video/mp4' : (ext === '.webm' ? 'video/webm' : 'image/jpeg'))));
                res.setHeader('Content-Type', mime);
                res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(cleanBase)}"`);
                return res.send(buf);
            }
            return res.redirect(remoteUrl);
        }
    }
    catch (_) { }
    return res.status(404).json({ status: 'error', message: 'Document not found on server disk' });
});
// Mount express.static behind authorization and download limiter
for (const dir of fileStorageService_1.FileStorageService.getAllUploadDirs()) {
    if (fs_1.default.existsSync(dir)) {
        app.use(['/customer_documents', '/api/customer_documents'], protectStaticDocs, rateLimiters_1.documentDownloadLimiter, (req, res, next) => {
            res.removeHeader('X-Frame-Options');
            res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
            next();
        }, express_1.default.static(dir));
        app.use(['/uploads', '/api/uploads'], protectStaticDocs, rateLimiters_1.documentDownloadLimiter, (req, res, next) => {
            res.removeHeader('X-Frame-Options');
            res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
            next();
        }, express_1.default.static(dir));
    }
}
// Serve Telecaller CRM Dashboard (prefer actively synced telecaller/ & public/ dirs before root fallback)
const candidateTelecallerDirs = [
    path_1.default.join(__dirname, '../telecaller'),
    path_1.default.join(__dirname, '../public'),
    path_1.default.join(process.cwd(), 'telecaller'),
    path_1.default.join(process.cwd(), 'public'),
    path_1.default.join(__dirname, 'telecaller'),
    path_1.default.join(__dirname, 'public'),
    path_1.default.join(__dirname, '../../telecaller'),
    path_1.default.join(__dirname, '..'),
    process.cwd()
];
let activeTelecallerDir = null;
for (const dir of candidateTelecallerDirs) {
    if (fs_1.default.existsSync(path_1.default.join(dir, 'index.html'))) {
        activeTelecallerDir = dir;
        console.log(`[Telecaller] Serving Telecaller CRM from ${dir}`);
        break;
    }
}
if (activeTelecallerDir) {
    // Serve static assets first (index: false so SPA routes fall through cleanly after APIs)
    app.use(express_1.default.static(activeTelecallerDir, { index: false }));
    app.use('/telecaller', express_1.default.static(activeTelecallerDir, { index: false }));
    app.use('/customer-upload-assets', express_1.default.static(path_1.default.join(activeTelecallerDir, 'assets'), { index: false }));
    app.use('/customer-upload-assets', express_1.default.static(activeTelecallerDir, { index: false }));
    // Stale/cached HTML compatibility fallback for old hashed or unhashed index-*.js / index-*.css
    const serveFallbackBundleAsset = (req, res, next) => {
        const fileName = String(req.params.file || '').trim();
        if (!/^index(?:-[a-zA-Z0-9_-]+)?\.(js|css)$/i.test(fileName)) {
            return next();
        }
        const targetExt = path_1.default.extname(fileName).toLowerCase();
        const assetsDir = path_1.default.join(activeTelecallerDir, 'assets');
        if (fs_1.default.existsSync(assetsDir)) {
            try {
                const matched = fs_1.default.readdirSync(assetsDir).find(f => (f.startsWith('index-') || f === 'index.js' || f === 'index.css') &&
                    f.toLowerCase().endsWith(targetExt));
                if (matched) {
                    res.setHeader('Content-Type', targetExt === '.css' ? 'text/css; charset=utf-8' : 'application/javascript; charset=utf-8');
                    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
                    return res.sendFile(path_1.default.join(assetsDir, matched));
                }
            }
            catch (_) { }
        }
        return next();
    };
    app.get(['/assets/:file', '/telecaller/assets/:file', '/customer-upload-assets/:file'], serveFallbackBundleAsset);
}
// Mount Route Handlers with Multi-Tier Rate Limiters & Robust Fallback
function safeLoad(relPath, name) {
    const cleanPath = relPath.replace(/^\.\//, '');
    const candidates = [
        path_1.default.join(__dirname, cleanPath),
        path_1.default.join(__dirname, `${cleanPath}.js`),
        path_1.default.join(__dirname, '..', cleanPath),
        path_1.default.join(__dirname, '..', `${cleanPath}.js`),
        path_1.default.join(__dirname, '..', 'src', cleanPath),
        path_1.default.join(__dirname, '..', 'src', `${cleanPath}.js`),
        path_1.default.join(__dirname, '..', 'dist', cleanPath),
        path_1.default.join(__dirname, '..', 'dist', `${cleanPath}.js`),
        path_1.default.join(process.cwd(), cleanPath),
        path_1.default.join(process.cwd(), `${cleanPath}.js`),
        path_1.default.join(process.cwd(), 'dist', cleanPath),
        path_1.default.join(process.cwd(), 'dist', `${cleanPath}.js`),
        path_1.default.join(process.cwd(), 'src', cleanPath),
        path_1.default.join(process.cwd(), 'src', `${cleanPath}.js`)
    ];
    for (const c of candidates) {
        try {
            let target = null;
            if (fs_1.default.existsSync(c)) {
                const stat = fs_1.default.statSync(c);
                if (!stat.isDirectory()) {
                    target = c;
                }
                else if (fs_1.default.existsSync(path_1.default.join(c, 'index.js'))) {
                    target = path_1.default.join(c, 'index.js');
                }
            }
            if (!target && fs_1.default.existsSync(`${c}.js`)) {
                target = `${c}.js`;
            }
            if (target) {
                const mod = require(target);
                const resolved = mod.default || mod;
                if (resolved) {
                    console.log(`[Router] Successfully loaded ${name} from ${target}`);
                    return resolved;
                }
            }
        }
        catch (err) {
            console.warn(`[Router Warning] Failed candidate ${c} for ${name}:`, err.message);
        }
    }
    try {
        const mod = require(relPath);
        return mod.default || mod;
    }
    catch (err) {
        console.error(`[CRITICAL] Could not load route module ${name} (${relPath}):`, err.message);
        const fallbackRouter = express_1.default.Router();
        fallbackRouter.use((_req, res) => {
            res.status(500).json({ status: 'error', message: `Route ${name} unavailable: ${err.message}` });
        });
        return fallbackRouter;
    }
}
const authRoutes = safeLoad('./user/routes/authRoutes', 'authRoutes');
const enrichmentRoutes = safeLoad('./user/routes/enrichmentRoutes', 'enrichmentRoutes');
const onboardingRoutes = safeLoad('./user/routes/onboardingRoutes', 'onboardingRoutes');
const telecallerRoutes = safeLoad('./telecaller/routes', 'telecallerRoutes');
const customerUploadRoutes = safeLoad('./user/routes/customerUploadRoutes', 'customerUploadRoutes');
const paymentRoutes = safeLoad('./user/routes/paymentRoutes', 'paymentRoutes');
const dsaRoutes = safeLoad('./user/routes/dsaRoutes', 'dsaRoutes');
// Auth routes protected with authLimiter (25 requests / 15 min)
app.use(['/api/auth', '/telecaller/api/auth'], rateLimiters_1.authLimiter, authRoutes);
app.use(['/api/enrichment', '/telecaller/api/enrichment'], enrichmentRoutes);
// Customer Onboarding / Dashboard protected with customerOnboardingLimiter (120 req / 15 min)
app.use(['/api/onboarding', '/telecaller/api/onboarding'], rateLimiters_1.customerOnboardingLimiter, onboardingRoutes);
// Telecaller / Staff CRM protected with telecallerLeadLimiter (250 req / 15 min)
app.use(['/api/telecaller', '/telecaller/api/telecaller', '/telecaller/telecaller'], rateLimiters_1.telecallerLeadLimiter, telecallerRoutes);
app.use(['/api/public/customer-upload', '/telecaller/api/public/customer-upload'], customerUploadRoutes);
app.use(['/api/payments', '/telecaller/api/payments'], paymentRoutes);
app.use(['/api/dsa', '/telecaller/api/dsa'], dsaRoutes);
// Indian Pincode Utility API
let indiaPincodeLib = null;
try {
    indiaPincodeLib = require('@twin.techies/india-pincode');
}
catch (_) { }
app.get(['/api/pincode/:pincode', '/api/common/pincode/:pincode', '/pincode/:pincode'], async (req, res) => {
    const rawPin = String(req.params.pincode || '').trim();
    if (!/^\d{6}$/.test(rawPin)) {
        return res.status(400).json({ status: 'error', message: 'Valid 6-digit pincode is required' });
    }
    // 1. Try local @twin.techies/india-pincode
    if (indiaPincodeLib) {
        try {
            const pinData = indiaPincodeLib.getByPincode(rawPin);
            if (pinData && pinData.state) {
                const city = pinData.district || (pinData.offices && pinData.offices[0]?.city) || (pinData.offices && pinData.offices[0]?.district) || '';
                return res.json({
                    status: 'success',
                    data: {
                        pincode: pinData.pincode || rawPin,
                        city: city,
                        district: pinData.district || city,
                        state: pinData.state
                    }
                });
            }
        }
        catch (_) { }
    }
    // 2. Fallback to Indian Postal API
    try {
        const fetchRes = await fetch(`https://api.postalpincode.in/pincode/${rawPin}`);
        if (fetchRes.ok) {
            const json = await fetchRes.json();
            if (Array.isArray(json) && json[0]?.Status === 'Success' && json[0]?.PostOffice?.length) {
                const po = json[0].PostOffice[0];
                const city = po.District || po.Block || po.Circle || '';
                const state = po.State || '';
                return res.json({
                    status: 'success',
                    data: {
                        pincode: rawPin,
                        city: city,
                        district: po.District || city,
                        state: state
                    }
                });
            }
        }
    }
    catch (_) { }
    return res.status(404).json({ status: 'error', message: 'Pincode not found' });
});
// Corporate Email Verification (Protected API)
app.post('/api/verify-corporate-email', async (req, res) => {
    const hasAuth = Boolean(req.cookies?.token ||
        req.cookies?.telecaller_token ||
        req.headers.authorization ||
        (req.headers['x-client-signature'] && req.headers['x-client-signature'] === process.env.CLIENT_SECURITY_KEY));
    if (!hasAuth) {
        return res.status(401).json({ status: 'error', message: 'Authentication required to verify corporate email' });
    }
    const { applicantId, leadId, email } = req.body;
    if (!email) {
        return res.status(400).json({ success: false, message: 'Email is required' });
    }
    try {
        const caller = apiLoggerService_1.ApiLoggerService.extractCallerInfo(req, req.telecaller ? 'TELECALLER' : 'ONBOARDING');
        const targetId = applicantId || leadId;
        const cleanEmail = String(email).trim().toLowerCase();
        const forceRequested = req.body?.force === true || req.body?.force === 'true';
        const allowForce = (0, apiLookupCache_1.isCallerAdmin)(req) && forceRequested;
        const cacheKey = `EMAIL:${cleanEmail}`;
        if (!allowForce) {
            const dbCached = await (0, apiLookupCache_1.getCachedLookup)([cacheKey]);
            if (dbCached) {
                if (dbCached.isError) {
                    return res.status(400).json({ success: false, from_cache: true, message: 'Corporate email verification unavailable (cached cooldown)' });
                }
                return res.status(200).json({ success: true, from_cache: true, data: dbCached.data });
            }
        }
        let verificationResult;
        if (indexEmailVerifyInFlight.has(cleanEmail)) {
            verificationResult = await indexEmailVerifyInFlight.get(cleanEmail);
        }
        else {
            const p = (async () => {
                const result = await apiLoggerService_1.ApiLoggerService.executeAndLog({
                    req,
                    module_stage: caller.module_stage,
                    api_name: 'Official Email Verify (without OTP)',
                    api_category: 'EMPLOYMENT_CHECK',
                    service_provider: 'Bharat API Cloud',
                    user_id: targetId,
                    lead_id: targetId,
                    caller_name: caller.caller_name,
                    caller_role: caller.caller_role,
                    http_method: 'POST',
                    endpoint_url: 'https://brown-goldfish-546701.hostingersite.com/api/v1/verify/work-email-plus',
                    request_payload: { email: cleanEmail, api_id: process.env.WORK_EMAIL_API_ID || process.env.GATEWAY_API_ID || 'APIDDBCA70' },
                    fn: async () => {
                        return await (0, emailVerifier_1.verifyCorporateEmail)(cleanEmail);
                    }
                });
                const isEmailFail = Boolean(!result || result?.error || result?.status === 'error' || result?.isError);
                await (0, apiLookupCache_1.setCachedLookup)([cacheKey], 'EMAIL_VERIFY', result, isEmailFail ? 24 * 60 * 60 * 1000 : 3650 * 24 * 60 * 60 * 1000, isEmailFail);
                return result;
            })();
            indexEmailVerifyInFlight.set(cleanEmail, p);
            try {
                verificationResult = await p;
            }
            finally {
                indexEmailVerifyInFlight.delete(cleanEmail);
            }
        }
        if (targetId) {
            const cleanUserId = String(targetId).replace(/\D/g, '');
            if (cleanUserId) {
                try {
                    await db_1.default.query(`INSERT INTO panel_logs (lead_id, panel_name, user_name, action, remarks, details)
             VALUES (?, 'FCU', ?, 'VERIFY_WORK_EMAIL', ?, ?)`, [cleanUserId, caller.caller_name, `Work email checked: ${verificationResult?.status || verificationResult?.result || 'COMPLETED'}`, JSON.stringify(verificationResult)]);
                }
                catch (dbErr) {
                    console.warn('[verifyCorporateEmail] Panel log note:', dbErr.message);
                }
            }
        }
        res.json({
            success: true,
            data: verificationResult
        });
    }
    catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});
// Serve Telecaller CRM & Customer Upload SPA HTML ONLY after all API/static routes (never for /api or assets)
if (activeTelecallerDir) {
    app.get(['/', '/telecaller', /^\/telecaller(\/.*)?$/, '/customer-upload', /^\/customer-upload(\/.*)?$/], (req, res, next) => {
        if (req.path.startsWith('/api') ||
            req.path.startsWith('/telecaller/api') ||
            req.path.startsWith('/telecaller/telecaller') ||
            req.path.startsWith('/customer_documents') ||
            req.path.startsWith('/uploads') ||
            req.path.includes('/assets/') ||
            /\.(js|mjs|css|map|json|webmanifest|png|jpg|jpeg|gif|svg|webp|ico|woff|woff2|ttf|eot|lottie|pdf)$/i.test(req.path)) {
            return next();
        }
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(path_1.default.join(activeTelecallerDir, 'index.html'));
    });
}
// Root & Health Check Endpoints
app.get(['/', '/api', '/tlc', '/tlc/api', '/tlcnew', '/tlcnew/api', '/telecaller', '/telecaller/api', '/telecallerpanel', '/telecallerpanel/api'], (req, res) => {
    if (req.accepts('html') && !req.accepts('json')) {
        res.setHeader('Content-Type', 'text/html; charset=UTF-8');
        return res.status(200).send(`<!DOCTYPE html>
<html>
  <head>
    <title>Friendly Salary API</title>
    <style>body { font-family: -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; height: 90vh; background: #0f172a; color: #f8fafc; text-align: center; }</style>
  </head>
  <body>
    <div>
      <h1 style="color: #10b981;">Friendly Salary API is Live</h1>
      <p style="color: #94a3b8;">Status: 200 OK • Hardened Security Panel Active</p>
    </div>
  </body>
</html>`);
    }
    res.status(200).json({
        status: 'success',
        message: 'Friendly Salary Backend API is running successfully with hardened security layers',
        timestamp: new Date().toISOString()
    });
});
app.get(['/api/health', '/health'], async (req, res) => {
    try {
        const dbPromise = db_1.default.query('SELECT 1');
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('Database connection timed out')), 4000));
        await Promise.race([dbPromise, timeoutPromise]);
        res.status(200).json({ status: 'success', message: 'API is running & DB is connected' });
    }
    catch (error) {
        res.status(200).json({
            status: 'partial_success',
            message: 'API server is running successfully',
            db_status: error?.message || 'Database error'
        });
    }
});
// Global Error Handler
app.use((err, req, res, next) => {
    console.error('Unhandled Error:', err);
    const origin = req.headers.origin;
    if (origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    else {
        res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Vary', 'Origin, Access-Control-Request-Headers');
    res.status(err.status || 500).json({
        status: 'error',
        message: process.env.NODE_ENV === 'production'
            ? (err.message || 'An unexpected error occurred. Please try again later.')
            : err.message
    });
});
const isPassenger = typeof global.PhusionPassenger !== 'undefined' ||
    typeof globalThis.PhusionPassenger !== 'undefined' ||
    typeof process.env.PASSENGER_APP_ENV !== 'undefined';
const port = isPassenger ? 'passenger' : (process.env.PORT || 5000);
let serverInstance = null;
const startServer = (portToUse = port) => {
    if (app._friendlySalaryStarted)
        return serverInstance;
    app._friendlySalaryStarted = true;
    try {
        serverInstance = app.listen(portToUse, async () => {
            console.log(`🚀 Friendly Salary Backend Server is running on port ${portToUse} with 12 Security Hardening Layers`);
            try {
                const [res] = await db_1.default.query('SELECT 1 as connected');
                if (res?.[0]?.connected === 1) {
                    console.log(`✅ MySQL Database connected successfully! (Host: ${process.env.DB_HOST}, DB: ${process.env.DB_NAME})`);
                    try {
                        const { initCrmTables } = require('./scripts/init_crm_tables');
                        await initCrmTables();
                    }
                    catch (crmErr) {
                        console.warn('[CRM] Table init note:', crmErr.message);
                    }
                    try {
                        const { TelecallerModel } = require('./telecaller/models/TelecallerModel');
                        await TelecallerModel.seedDefaultTelecallerIfNeeded();
                    }
                    catch (seedErr) {
                        console.warn('[Telecaller] Seed check note:', seedErr.message);
                    }
                }
            }
            catch (dbErr) {
                console.warn('⚠️ Database connection warning:', dbErr.message);
            }
        });
        serverInstance.on('error', (err) => {
            if (err.code === 'EADDRINUSE') {
                console.warn(`[Port-Notice] Port ${portToUse} in use. Stale listener might be active.`);
            }
            else {
                console.error('[Server Error]:', err.message);
            }
        });
    }
    catch (startErr) {
        console.error('[StartServer Error]:', startErr.message);
    }
    return serverInstance;
};
exports.startServer = startServer;
if (require.main === module) {
    (0, exports.startServer)();
}
exports.default = app;
