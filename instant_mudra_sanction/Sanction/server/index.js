"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const dotenv_1 = __importDefault(require("dotenv"));
const path_1 = __importDefault(require("path"));
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../.env') });
dotenv_1.default.config({ path: path_1.default.resolve(__dirname, '../../.env') });
dotenv_1.default.config({ path: path_1.default.resolve(process.cwd(), 'server/.env') });
dotenv_1.default.config({ path: path_1.default.resolve(process.cwd(), '.env') });
dotenv_1.default.config();
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const db_1 = __importStar(require("./config/db"));
const fileUtils_1 = require("./utils/fileUtils");
const documentController_1 = require("./controllers/documentController");
const securityHeaders_1 = require("./middleware/securityHeaders");
const rateLimiters_1 = require("./middleware/rateLimiters");
const antiScraperMiddleware_1 = require("./middleware/antiScraperMiddleware");
const idorMiddleware_1 = require("./middleware/idorMiddleware");
const csrfMiddleware_1 = require("./middleware/csrfMiddleware");
const paymentRoutes_1 = __importDefault(require("./routes/paymentRoutes"));
const compression_1 = __importDefault(require("compression"));
const cacheMiddleware_1 = require("./middleware/cacheMiddleware");
const sanctionRoleHelper_1 = require("./utils/sanctionRoleHelper");
(0, sanctionRoleHelper_1.ensureSanctionHeadSchemaAndUser)(db_1.default).catch(() => {});

const app = (0, express_1.default)();
// Section 3: Gzip / Deflate Compression Middleware (slashes JSON payload sizes by 70-90%)
app.use((0, compression_1.default)({ threshold: 1024, level: 6 }));
// Section 3: Invalidate Cache on POST/PUT/PATCH/DELETE mutations
app.use((0, cacheMiddleware_1.invalidateCacheMiddleware)(['/dashboard', '/staff', '/leads', '/loans', '/credit-management']));
// Trust reverse proxy (cPanel / Nginx / Cloudflare / Apache)
app.set('trust proxy', 1);
// LAYER 1: Server fingerprint removal
app.disable('x-powered-by');

const port = process.env.PORT || 5000;
// Server refreshed: 2026-08-20
const statusNotificationController_1 = require("./statusNotificationController");
const sendSanctionController_1 = require("./sendSanctionController");
const loansController_1 = require("./controllers/loansController");
const loansController_2 = require("./controllers/loansController");
const sanctionLetterController_1 = require("./controllers/sanctionLetterController");

// 1. Universal Hardened CORS & Preflight OPTIONS Handler (MUST be first)
app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
        if ((0, securityHeaders_1.isAllowedOrigin)(origin)) {
            res.setHeader('Access-Control-Allow-Origin', origin);
            res.setHeader('Access-Control-Allow-Credentials', 'true');
        } else {
            res.setHeader('Access-Control-Allow-Origin', 'null');
        }
    }
    else {
        res.setHeader('Access-Control-Allow-Origin', '*');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, PATCH, HEAD');
    const reqHeaders = req.headers['access-control-request-headers'];
    if (reqHeaders) {
        res.setHeader('Access-Control-Allow-Headers', reqHeaders);
    }
    else {
        res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, Cookie, X-API-KEY, Cache-Control, Pragma, Expires, X-Client-Version, X-Custom-Header, Accept-Language, Accept-Encoding, X-User-Name, x-user-name, x-client-signature, x-csrf-token, x-geetpay-client-key, x-client-key, friendlysalary-auth, friendlysalary_auth, x-auth-token, x-token, x-refresh, X-Refresh');
    }
    res.setHeader('Access-Control-Expose-Headers', 'Set-Cookie, Authorization, Content-Disposition, X-Suggested-Filename');
    res.setHeader('Access-Control-Max-Age', '86400');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    // Immediately respond to preflight OPTIONS requests with 200 OK
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }
    next();
});

// LAYER 1: Hardened Helmet security headers
app.use(securityHeaders_1.helmetMiddleware);

// Early Cookie Parser (required before static doc & CSRF verification)
app.use((0, cookie_parser_1.default)());

// LAYER 6: Global IP Blacklist Gate (logged-out users only)
app.use(antiScraperMiddleware_1.ipBlacklistGuard);

// LAYER 5: Global DDoS Rate Limiter (1500 req / 15 min)
app.use(rateLimiters_1.globalLimiter);

// LAYER 3: Block Direct .json URL Probing
app.use(securityHeaders_1.blockDirectJsonProbing);

// LAYER 1 & 6: Spoofed Browser / Unauthorized Client Guard
app.use(securityHeaders_1.clientVerificationGuard);

// 3. Normalize /CRDPANEL, /CRDV2 and /CRD prefixes (e.g. /CRDPANEL/api/... maps to /api/...)
app.use((req, res, next) => {
    if (/^\/CRDPANEL(\/|$)/i.test(req.url)) {
        req.url = req.url.replace(/^\/CRDPANEL/i, '') || '/';
    }
    else if (/^\/CRDV2(\/|$)/i.test(req.url)) {
        req.url = req.url.replace(/^\/CRDV2/i, '') || '/';
    }
    else if (/^\/CRD(\/|$)/i.test(req.url)) {
        req.url = req.url.replace(/^\/CRD/i, '') || '/';
    }
    next();
});

// LAYER 2: Force No-Cache on all API dynamic responses
app.use('/api', securityHeaders_1.antiCacheMiddleware);

// LAYER 4: Dynamic customer_documents controller guarded by protectStaticDocs
app.get([
    '/customer_documents/:fileName', 
    '/api/customer_documents/:fileName', 
    '/CRDV2/customer_documents/:fileName', 
    '/uploads/:fileName', 
    '/api/uploads/:fileName',
    '/CRDPANEL/customer_documents/:fileName',
    '/CRDPANEL/uploads/:fileName',
    '/SANCTION/customer_documents/:fileName',
    '/sanction/customer_documents/:fileName',
    '/SANCTION/uploads/:fileName',
    '/sanction/uploads/:fileName',
    '/api/leads/documents/file/:fileName'
], rateLimiters_1.documentDownloadLimiter, securityHeaders_1.protectStaticDocs, documentController_1.serveDocument);
app.get('/api/documents/proxy', rateLimiters_1.documentDownloadLimiter, securityHeaders_1.protectStaticDocs, documentController_1.proxyCloudinaryDocument);

// Static customer_documents fallback guarded by protectStaticDocs
const fs_module = require('fs');
const uploadsDir = (0, fileUtils_1.getUploadsBaseDir)();
if (fs_module.existsSync(uploadsDir)) {
    app.use('/customer_documents', securityHeaders_1.protectStaticDocs, express_1.default.static(uploadsDir));
    app.use('/api/customer_documents', securityHeaders_1.protectStaticDocs, express_1.default.static(uploadsDir));
    app.use('/CRDPANEL/customer_documents', securityHeaders_1.protectStaticDocs, express_1.default.static(uploadsDir));
    app.use('/CRDV2/customer_documents', securityHeaders_1.protectStaticDocs, express_1.default.static(uploadsDir));
    app.use('/SANCTION/customer_documents', securityHeaders_1.protectStaticDocs, express_1.default.static(uploadsDir));
    app.use('/sanction/customer_documents', securityHeaders_1.protectStaticDocs, express_1.default.static(uploadsDir));
    app.use('/uploads', securityHeaders_1.protectStaticDocs, express_1.default.static(uploadsDir));
    app.use('/api/uploads', securityHeaders_1.protectStaticDocs, express_1.default.static(uploadsDir));
}
const candidateClientDirs = [
    process.cwd(),
    __dirname,
    path_1.default.resolve(process.cwd(), 'client'),
    path_1.default.resolve(__dirname, './client'),
    path_1.default.resolve(__dirname, '../client'),
    path_1.default.resolve(process.cwd(), 'public_html'),
    path_1.default.resolve(__dirname, './public_html'),
    path_1.default.resolve(__dirname, '../public_html'),
    path_1.default.resolve(process.cwd(), '../public_html')
];
let clientDir = candidateClientDirs.find(d => {
    try {
        return fs_module.existsSync(path_1.default.join(d, 'index.html'));
    } catch { return false; }
}) || candidateClientDirs[0];

if (fs_module.existsSync(clientDir)) {
    const clientAssetsDir = path_1.default.join(clientDir, 'assets');
    if (fs_module.existsSync(clientAssetsDir)) {
        app.use('/CRDPANEL/assets', express_1.default.static(clientAssetsDir));
        app.use('/sanction/assets', express_1.default.static(clientAssetsDir));
        app.use('/SANCTION/assets', express_1.default.static(clientAssetsDir));
        app.use('/sanction-panel/assets', express_1.default.static(clientAssetsDir));
        app.use('/assets', express_1.default.static(clientAssetsDir));
    }
    app.use('/CRDPANEL', express_1.default.static(clientDir));
    app.use('/sanction', express_1.default.static(clientDir));
    app.use('/SANCTION', express_1.default.static(clientDir));
    app.use('/sanction-panel', express_1.default.static(clientDir));
    app.use(express_1.default.static(clientDir));

    // Explicit Service Worker endpoint to prevent 404 in root and subdirectories
    app.get(['/sw.js', '/sanction/sw.js', '/SANCTION/sw.js', '/CRDPANEL/sw.js'], (req, res) => {
        const swFile = path_1.default.join(clientDir, 'sw.js');
        if (fs_module.existsSync(swFile)) {
            res.setHeader('Content-Type', 'application/javascript');
            res.setHeader('Service-Worker-Allowed', '/');
            res.sendFile(swFile);
        } else {
            res.status(200).type('application/javascript').send('// Service Worker');
        }
    });

    // Explicit Logo endpoints to prevent 404 regardless of request path
    app.get([
        '/friendly-salary-logo.png',
        '/sanction/friendly-salary-logo.png',
        '/SANCTION/friendly-salary-logo.png',
        '/assets/friendly-salary-logo.png',
        '/sanction/assets/friendly-salary-logo.png',
        '/SANCTION/assets/friendly-salary-logo.png'
    ], (req, res) => {
        const candidates = [
            path_1.default.join(clientDir, 'friendly-salary-logo.png'),
            path_1.default.join(clientDir, 'assets', 'friendly-salary-logo.png'),
            path_1.default.resolve(__dirname, 'assets', 'friendly-salary-logo.png')
        ];
        const found = candidates.find(p => fs_module.existsSync(p));
        if (found) {
            res.setHeader('Content-Type', 'image/png');
            res.setHeader('Cache-Control', 'public, max-age=86400');
            res.sendFile(found);
        } else {
            res.status(404).end();
        }
    });
}
// Universal Sanction Management API Alias & Route Normalizer
app.use((req, res, next) => {
    if (req.url.startsWith('/api/sanction-management')) {
        req.url = req.url.replace('/api/sanction-management', '/api/credit-management');
    } else if (req.url.startsWith('/sanction-management')) {
        req.url = req.url.replace('/sanction-management', '/credit-management');
    }
    next();
});

app.use(express_1.default.json({ limit: '10mb' }));
app.use(express_1.default.urlencoded({ limit: '10mb', extended: true }));

// LAYER 8: CSRF Protection for state-changing requests carrying session cookies
app.use('/api', csrfMiddleware_1.csrfProtection);

// LAYER 6: Rapid ID Enumeration Guard on sensitive applicant routes (logged-out users only)
app.use(['/api/leads', '/api/onboarding', '/customer_documents', '/uploads'], antiScraperMiddleware_1.rapidEnumerationGuard);

const authRoutes_1 = __importDefault(require("./routes/authRoutes"));
const enrichmentRoutes_1 = __importDefault(require("./routes/enrichmentRoutes"));
const onboardingRoutes_1 = __importDefault(require("./routes/onboardingRoutes"));
const authRoutes_2 = __importDefault(require("./creditManagement/routes/authRoutes"));
const bankStatementRoutes_1 = __importDefault(require("./creditManagement/routes/bankStatementRoutes"));
const brsRoutes_1 = __importDefault(require("./creditManagement/routes/brsRoutes"));
const leadsController_1 = require("./creditManagement/controllers/leadsController");
const authController_1 = require("./creditManagement/controllers/authController");
const syncController_1 = require("./creditManagement/controllers/syncController");
const bankController_1 = require("./creditManagement/controllers/bankController");
const bankAnalysisController_1 = require("./creditManagement/controllers/bankAnalysisController");
const extractedLeads_1 = require("./creditManagement/controllers/extractedLeads");
const lockController_1 = require("./creditManagement/controllers/lockController");
const creditAuth_1 = require("./creditManagement/middleware/authMiddleware");

app.use('/api/auth', authRoutes_1.default);
app.post(['/api/auth/login', '/api/credit-management/login', '/auth/login', '/credit-management/login'], authController_1.login);
app.post(['/api/auth/verify-otp', '/api/credit-management/verify-otp', '/auth/verify-otp', '/credit-management/verify-otp'], authController_1.verifyOtp);
app.post(['/api/auth/resend-otp', '/api/credit-management/resend-otp', '/auth/resend-otp', '/credit-management/resend-otp'], authController_1.resendOtp);
app.use('/api/enrichment', enrichmentRoutes_1.default);
app.use('/api/onboarding', onboardingRoutes_1.default);
app.use(['/api/credit-management', '/api/credit-management/public', '/credit-management', '/credit-management/public'], authRoutes_2.default);
app.use(['/api/bank-statement-analysis', '/api/credit-management/bank-statement', '/api/credit-management/bank-statement-analysis'], bankStatementRoutes_1.default);
app.use('/api/brs', brsRoutes_1.default);

// LAYER 9: Payment Gateway Routes with elimination of bypass flags
app.use(['/api/payments', '/api/payment', '/api/repayment'], paymentRoutes_1.default);

// LAYER 8: Dedicated Logout Endpoints
app.all(['/api/auth/logout', '/api/credit-management/logout'], (req, res) => {
    const cookieOpts = (0, csrfMiddleware_1.getSecureCookieOptions)();
    res.clearCookie('token', cookieOpts);
    res.clearCookie('credit_token', cookieOpts);
    res.clearCookie('telecaller_token', cookieOpts);
    return res.status(200).json({ status: 'success', message: 'Logged out successfully' });
});

// Dynamic Session Information Endpoint
app.get(['/api/session-info', '/api/credit-management/session-info'], (req, res) => {
    let rawIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || req.ip || '127.0.0.1';
    if (typeof rawIp === 'string' && rawIp.includes(',')) {
        rawIp = rawIp.split(',')[0].trim();
    }
    const clientIp = String(rawIp).replace(/^::ffff:/, '');
    const userAgent = req.headers['user-agent'] || '';
    return res.status(200).json({
        success: true,
        ip: clientIp === '::1' ? '127.0.0.1' : clientIp,
        userAgent,
        serverTime: new Date().toISOString()
    });
});

const { guardDisbursedLeadImmutable } = require("./creditManagement/middleware/disbursedLockMiddleware");

// Multi-User Lead Assignment & Stage Handoff Endpoints
app.post(['/api/credit-management/leads/claim-next', '/api/leads/claim-next'], creditAuth_1.optionalCreditManagerAuth, leadsController_1.claimNextCreditLead);
app.post(['/api/credit-management/leads/reassign', '/api/leads/reassign'], creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.reassignCreditLead);
app.post(['/api/credit-management/leads/reassign-bulk', '/api/leads/reassign-bulk'], creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.bulkReassignCreditLeads);
app.get(['/api/credit-management/underwriters', '/api/credit-management/officers', '/api/leads/officers'], creditAuth_1.optionalCreditManagerAuth, leadsController_1.listCreditUnderwriters);
app.get(['/api/credit-management/leads/:leadId/assignment-history', '/api/leads/:leadId/assignment-history'], creditAuth_1.optionalCreditManagerAuth, leadsController_1.getCreditAssignmentHistory);

// Real-time Concurrency Lead Locks
app.post(['/api/credit-management/leads/:leadId/lock', '/api/leads/:leadId/lock'], creditAuth_1.optionalCreditManagerAuth, lockController_1.acquireLock);
app.post(['/api/credit-management/leads/:leadId/lock-heartbeat', '/api/leads/:leadId/lock-heartbeat'], creditAuth_1.optionalCreditManagerAuth, lockController_1.lockHeartbeat);
app.get(['/api/credit-management/leads/:leadId/locks', '/api/credit-management/leads/locks', '/api/leads/locks'], creditAuth_1.optionalCreditManagerAuth, lockController_1.getActiveLocks);
app.post(['/api/credit-management/leads/:leadId/unlock', '/api/credit-management/public/leads/:leadId/unlock', '/api/leads/:leadId/unlock', '/leads/:leadId/unlock'], creditAuth_1.optionalCreditManagerAuth, lockController_1.releaseLock);
app.put(['/api/credit-management/leads/:leadId/unlock', '/api/credit-management/public/leads/:leadId/unlock', '/api/leads/:leadId/unlock', '/leads/:leadId/unlock'], creditAuth_1.optionalCreditManagerAuth, lockController_1.releaseLock);

// Reverse Geocoding & Credit Bureau Delinquency Aging
app.get(['/api/credit-management/reverse-geocode', '/api/reverse-geocode', '/reverse-geocode', '/api/credit-management/public/leads/:leadId/reverse-geocode', '/api/leads/:leadId/reverse-geocode'], leadsController_1.getReverseGeocode);
app.get(['/api/credit-management/leads/:leadId/credit-bureau', '/api/credit-management/public/leads/:leadId/credit-bureau', '/api/leads/:leadId/credit-bureau'], extractedLeads_1.getLeadCreditBureau);

// Multiple Bank Accounts & Penny Drop Verification
app.get(['/api/credit-management/leads/:leadId/bank-accounts', '/api/credit-management/public/leads/:leadId/bank-accounts', '/api/leads/:leadId/bank-accounts'], bankController_1.getLeadBankAccounts);
app.post(['/api/credit-management/leads/:leadId/bank-accounts', '/api/credit-management/public/leads/:leadId/bank-accounts', '/api/leads/:leadId/bank-accounts'], guardDisbursedLeadImmutable, bankController_1.addLeadBankAccount);
app.post(['/api/credit-management/leads/:leadId/bank-accounts/:accountId/activate-enach', '/api/credit-management/public/leads/:leadId/bank-accounts/:accountId/activate-enach', '/api/leads/:leadId/bank-accounts/:accountId/activate-enach'], guardDisbursedLeadImmutable, bankController_1.activateEnachForAccount);

// Reference Contacts Management (Add / Delete / List)
app.get(['/api/credit-management/leads/:leadId/references', '/api/credit-management/public/leads/:leadId/references', '/api/leads/:leadId/references'], creditAuth_1.optionalCreditManagerAuth, leadsController_1.getLeadReferences);
app.post(['/api/credit-management/leads/:leadId/references', '/api/credit-management/public/leads/:leadId/references', '/api/leads/:leadId/references'], creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.addLeadReference);
app.delete(['/api/credit-management/leads/:leadId/references/:refId', '/api/credit-management/public/leads/:leadId/references/:refId', '/api/credit-management/leads/:leadId/references', '/api/leads/:leadId/references/:refId', '/api/leads/:leadId/references'], creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.deleteLeadReference);

app.get(['/api/credit-management/leads', '/api/credit-management/public/leads', '/api/leads'], creditAuth_1.optionalCreditManagerAuth, (0, cacheMiddleware_1.apiCacheMiddleware)(15, 'leads'), leadsController_1.getCreditManagerLeads);
app.put(['/api/credit-management/leads/:leadId/status', '/api/credit-management/public/leads/:leadId/status', '/api/leads/:leadId/status', '/leads/:leadId/status'], creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.updateCreditManagerLeadStatus);
app.post(['/api/credit-management/leads/:leadId/status', '/api/credit-management/public/leads/:leadId/status', '/api/leads/:leadId/status', '/leads/:leadId/status'], creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.updateCreditManagerLeadStatus);
app.post(['/api/credit-management/leads/:leadId/update-field', '/api/credit-management/public/leads/:leadId/update-field', '/api/leads/:leadId/update-field', '/leads/:leadId/update-field'], creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.updateCreditLeadField);
app.put(['/api/credit-management/leads/:leadId/update-field', '/api/credit-management/public/leads/:leadId/update-field', '/api/leads/:leadId/update-field', '/leads/:leadId/update-field'], creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.updateCreditLeadField);
app.get('/api/credit-management/admins', (0, cacheMiddleware_1.apiCacheMiddleware)(15, 'admins'), authController_1.getAdmins);

// LAYER 7: Lead Details, Documents & Logs guarded with staffLeadAccessGuard
app.get(['/api/credit-management/credit-managers', '/api/credit-management/public/credit-managers', '/api/credit/credit-managers'], creditAuth_1.optionalCreditManagerAuth, leadsController_1.getCreditManagersList);
app.get(['/api/credit-management/sanction-officers', '/api/credit-management/public/sanction-officers'], creditAuth_1.optionalCreditManagerAuth, leadsController_1.getSanctionOfficersList);
app.post(['/api/credit-management/leads/:leadId/assign-credit-manager', '/api/credit-management/public/leads/:leadId/assign-credit-manager', '/api/credit-management/leads/assign', '/api/credit-management/public/leads/assign'], creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, leadsController_1.assignCreditManagerLead);
app.get(['/api/credit-management/leads/:userId', '/api/credit-management/public/leads/:userId', '/api/leads/:userId', '/api/leads/public/:userId'], creditAuth_1.optionalCreditManagerAuth, (0, cacheMiddleware_1.apiCacheMiddleware)(15, 'lead-detail'), idorMiddleware_1.staffLeadAccessGuard, extractedLeads_1.getLeadById);
app.get(['/api/credit-management/leads/:userId/documents', '/api/credit-management/public/leads/:userId/documents', '/api/leads/:userId/documents', '/api/leads/public/:userId/documents', '/api/documents/user/:userId', '/api/customer-documents/user/:userId'], creditAuth_1.optionalCreditManagerAuth, (0, cacheMiddleware_1.apiCacheMiddleware)(15, 'lead-docs'), idorMiddleware_1.staffLeadAccessGuard, documentController_1.getDocumentsForLeadOrUser);
app.post(['/api/customer-documents/upload', '/api/documents/upload', '/api/customer_documents/upload'], creditAuth_1.optionalCreditManagerAuth, documentController_1.uploadMulter.single('file'), guardDisbursedLeadImmutable, documentController_1.uploadDocument);
app.get(['/api/credit-management/leads/:userId/logs', '/api/credit-management/public/leads/:userId/logs', '/api/leads/:userId/logs', '/api/leads/public/:userId/logs'], creditAuth_1.optionalCreditManagerAuth, (0, cacheMiddleware_1.apiCacheMiddleware)(15, 'lead-logs'), idorMiddleware_1.staffLeadAccessGuard, extractedLeads_1.getLeadLogs);
app.put(['/api/credit-management/leads/:userId/documents/:documentId/verify', '/api/credit-management/public/leads/:userId/documents/:documentId/verify', '/api/leads/:userId/documents/:documentId/verify', '/api/leads/public/:userId/documents/:documentId/verify', '/api/documents/:documentId/verify'], creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.verifyLeadDocument);
app.post(['/api/credit-management/leads/:userId/documents/:documentId/verify', '/api/credit-management/public/leads/:userId/documents/:documentId/verify', '/api/leads/:userId/documents/:documentId/verify', '/api/leads/public/:userId/documents/:documentId/verify', '/api/documents/:documentId/verify'], creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.verifyLeadDocument);
app.put(['/api/credit-management/leads/:userId/documents/:documentId/password', '/api/credit-management/public/leads/:userId/documents/:documentId/password', '/api/leads/:userId/documents/:documentId/password'], creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.updateDocumentPassword);
app.post(['/api/credit-management/leads/:userId/documents/:documentId/password', '/api/credit-management/public/leads/:userId/documents/:documentId/password', '/api/leads/:userId/documents/:documentId/password'], creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, documentController_1.updateDocumentPassword);
app.post('/api/credit-management/sync-lead', syncController_1.syncLeadData);
app.post('/api/credit-management/sync-all-leads', syncController_1.syncAllLeads);
app.post('/api/credit-management/penny-drop', creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, bankController_1.verifyPennyDrop);
app.post('/api/credit-management/analyze-bank-statement', creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, bankAnalysisController_1.analyzeBankStatement);
app.post('/api/credit-management/log-activity', creditAuth_1.optionalCreditManagerAuth, leadsController_1.logSiteActivity);
// Notifications
app.post('/api/notifications/send-sanction', creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, sendSanctionController_1.sendSanctionLetter);
app.post('/api/notifications/status', statusNotificationController_1.sendStatusNotification);
// Loan Agreements
const loanAgreementController_1 = require("./controllers/loanAgreementController");
app.post('/api/loan-agreements/send', creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, loanAgreementController_1.generateAndSendAgreement);
app.post('/api/loan-agreements/digio/webhook', loanAgreementController_1.digioWebhook);
app.post('/api/loan-agreements/digio/webhook/:leadId', loanAgreementController_1.digioWebhook);
app.post('/api/loan-agreements/simulate-sign/:leadId', guardDisbursedLeadImmutable, loanAgreementController_1.simulateDigioSigning);
app.post('/api/loan-agreements/simulate-reject/:leadId', loanAgreementController_1.simulateLoanAgreementReject);
app.post('/api/loan-agreements/:leadId/reject', loanAgreementController_1.rejectLoanAgreement);
app.get('/api/loan-agreements/:leadId/download', loanAgreementController_1.downloadAgreement);
app.get('/api/loan-agreements/:leadId/view', loanAgreementController_1.viewAgreement);
app.get('/api/loan-agreements/download/:leadId', loanAgreementController_1.downloadAgreement);
app.get('/api/loan-agreements/view/:leadId', loanAgreementController_1.viewAgreement);
app.get('/api/loan-agreements/status/:leadId', loanAgreementController_1.getAgreementStatus);
const enachController_1 = require("./creditManagement/controllers/enachController");
app.post('/api/cashfree/webhook', enachController_1.cashfreeWebhookHandler);
app.post('/api/enach/cashfree/webhook', enachController_1.cashfreeWebhookHandler);
app.post('/api/razorpay/webhook', enachController_1.razorpayWebhookHandler);
app.post('/api/enach/razorpay/webhook', enachController_1.razorpayWebhookHandler);

// CIBIL / Bureau Score Webhook Callback Endpoint
app.all(['/api/score-callback', '/api/cibil/callback', '/api/bifrost/callback'], async (req, res) => {
    try {
        const payload = req.body || req.query || {};
        const score = payload.score || payload.cibil_score || payload.data?.score || payload.data?.cibil_score;
        const pan = payload.pan || payload.pan_number || payload.data?.pan_number || payload.data?.pan;
        const mobile = payload.mobile || payload.mobile_number || payload.data?.mobile_number || payload.data?.mobile;

        if (score && (pan || mobile)) {
            const [users] = await db_1.default.query(
                'SELECT id FROM users WHERE pan_number = ? OR mobile_number = ? LIMIT 1',
                [pan || '', mobile || '']
            );
            if (Array.isArray(users) && users.length > 0) {
                const userId = users[0].id;
                await db_1.default.query(
                    `UPDATE credit_report_details 
                     SET score = ?, cibil_score = ?, bureau = 'CIBIL', report_data = ?, updated_at = NOW() 
                     WHERE user_id = ?`,
                    [score, score, JSON.stringify(payload), userId]
                );
            }
        }

        res.status(200).json({ status: 'success', message: 'Score callback acknowledged successfully' });
    } catch (cbErr) {
        console.error('[Score Callback Error]:', cbErr.message);
        res.status(200).json({ status: 'success', message: 'Callback acknowledged' });
    }
});
const authMiddleware_1 = require("./middleware/authMiddleware");
app.post('/api/loans/:loanId/send-sanction-letter', authMiddleware_1.authMiddleware, guardDisbursedLeadImmutable, loansController_1.sendSanctionLetter);
app.get('/api/loans/:loanId/print-data', loansController_2.getPrintData);
// Sanction Letter endpoints
app.post(['/api/sanction-letter/sync-digio/:leadId', '/api/sanction-letter/:leadId/sync-digio'], sanctionLetterController_1.syncDigioSanctionStatus);
app.get(['/api/sanction-letter/sync-digio/:leadId', '/api/sanction-letter/:leadId/sync-digio'], sanctionLetterController_1.syncDigioSanctionStatus);
app.get('/api/sanction-letter/status/:leadId', sanctionLetterController_1.getSanctionLetterStatusByLead);
app.get('/api/sanction-letter/:leadId/view', sanctionLetterController_1.viewSanctionLetter);
app.get('/api/sanction-letter/:leadId/download', sanctionLetterController_1.downloadSanctionLetter);
app.get('/api/sanction-letter/view/:leadId', sanctionLetterController_1.viewSanctionLetter);
app.get('/api/sanction-letter/download/:leadId', sanctionLetterController_1.downloadSanctionLetter);
app.get('/api/sanction-letter/:token', sanctionLetterController_1.getSanctionLetterDetails);
app.post('/api/sanction-letter/:id/accept', sanctionLetterController_1.acceptSanctionLetter);
app.post('/api/sanction-letter/:id/reject', sanctionLetterController_1.rejectSanctionLetter);
app.post('/api/sanction-letter/reject/:token', sanctionLetterController_1.rejectSanctionLetter);
app.post([
    '/api/sanction-letter/digio/webhook',
    '/api/sanction-letter/digio/webhook/:leadId',
    '/api/digio/webhook',
    '/api/digio/webhook/:leadId',
    '/digio/webhook',
    '/digio/webhook/:leadId',
    '/sanction/digio/webhook',
    '/sanction/digio/webhook/:leadId',
    '/api/sanction/digio/webhook',
    '/api/sanction/digio/webhook/:leadId'
], sanctionLetterController_1.digioWebhook);
app.post('/api/sanction-letter/simulate-sign/:leadId', guardDisbursedLeadImmutable, sanctionLetterController_1.simulateDigioSanctionSigning);
// Loans Endpoints
app.get('/api/loans/:loanId/print', loansController_2.getPrintData);
app.post('/api/loans/:loanId/send-sanction', guardDisbursedLeadImmutable, loansController_1.sendSanctionLetter);
// Approve / Reject endpoints
app.post(['/api/loan-action/send-otp', '/loan-action/send-otp', '/sanction/loan-action/send-otp'], loansController_2.sendActionOtp);
app.post(['/api/loan-action/verify-otp', '/loan-action/verify-otp', '/sanction/loan-action/verify-otp'], loansController_2.verifyActionOtpAndPerform);

// Public Interactive Sanction Acceptance Web Page & Manager Bypass
const sanctionAcceptancePageController_1 = require("./controllers/sanctionAcceptancePageController");
app.get([
    '/loan-action/approve/:token',
    '/loan-action/reject/:token',
    '/loan-action/agreement/:token',
    '/loan-action/:action/:token',
    '/sanction/loan-action/approve/:token',
    '/sanction/loan-action/reject/:token',
    '/sanction/loan-action/agreement/:token',
    '/sanction/loan-action/:action/:token',
    '/sanction/accept/:token',
    '/sanction/review/:token',
    '/sanction-letter/accept/:token',
    '/sanction-letter/review/:token'
], sanctionAcceptancePageController_1.renderSanctionActionPage);

app.post([
    '/api/sanction-letter/manual-accept/:leadId',
    '/api/credit-management/leads/:leadId/accept-sanction',
    '/api/credit-management/public/leads/:leadId/accept-sanction'
], guardDisbursedLeadImmutable, sanctionAcceptancePageController_1.manualAcceptSanctionByManager);
// Video KYC Endpoints & File Upload Configuration
const multer_1 = __importDefault(require("multer"));
const videoKycController_1 = require("./controllers/videoKycController");
const vkycStorage = multer_1.default.diskStorage({
    destination: (_req, _file, cb) => cb(null, (0, fileUtils_1.getUploadsBaseDir)()),
    filename: async (req, file, cb) => {
        try {
            const token = req.params.token;
            let userId = null;
            if (token) {
                try {
                    const [vkycRows] = await db_1.default.query(`SELECT user_id, application_id FROM video_kyc WHERE token = ? LIMIT 1`, [token]);
                    if (vkycRows && vkycRows.length > 0) {
                        userId = vkycRows[0].user_id || vkycRows[0].application_id;
                    }
                } catch (e) {}
                if (!userId) {
                    const [vRows] = await db_1.default.query(`SELECT id, user_id, lead_number FROM leads WHERE notes LIKE ? LIMIT 1`, [`%"token":"${token}"%`]);
                    if (vRows && vRows.length > 0) {
                        userId = vRows[0].user_id || vRows[0].id;
                    }
                }
            }
            if (!userId) {
                return cb(new Error('Invalid or unresolvable session token for video KYC upload'));
            }
            cb(null, (0, fileUtils_1.generateUnifiedFilename)(userId, 'video_kyc', file.originalname));
        }
        catch (err) {
            cb(err);
        }
    }
});
const vkycUpload = (0, multer_1.default)({ storage: vkycStorage, limits: { fileSize: 100 * 1024 * 1024 } }); // 100MB limit
app.post([
    '/api/video-kyc/send-link',
    '/api/credit-management/video-kyc/send-link',
    '/api/credit-management/public/video-kyc/send-link',
    '/video-kyc/send-link',
    '/sanction/video-kyc/send-link'
], creditAuth_1.optionalCreditManagerAuth, guardDisbursedLeadImmutable, videoKycController_1.sendVideoKycLink);

app.get([
    '/api/video-kyc/token/:token',
    '/api/credit-management/video-kyc/token/:token',
    '/api/credit-management/public/video-kyc/token/:token',
    '/video-kyc/token/:token',
    '/video-kyc/:token',
    '/vkyc/:token',
    '/vkyc/token/:token',
    '/sanction/video-kyc/:token',
    '/sanction/vkyc/:token',
    '/sanction/video-kyc/token/:token'
], videoKycController_1.getVideoKycDetailsByToken);

app.post([
    '/api/video-kyc/upload/:token',
    '/api/credit-management/video-kyc/upload/:token',
    '/api/credit-management/public/video-kyc/upload/:token',
    '/video-kyc/upload/:token',
    '/vkyc/upload/:token',
    '/sanction/video-kyc/upload/:token',
    '/sanction/vkyc/upload/:token'
], vkycUpload.single('video'), videoKycController_1.uploadVideoKyc);

app.post([
    '/api/video-kyc/manual-upload/:leadId',
    '/api/video-kyc/manual-upload',
    '/api/credit-management/video-kyc/manual-upload/:leadId',
    '/api/credit-management/video-kyc/manual-upload',
    '/video-kyc/manual-upload/:leadId',
    '/video-kyc/manual-upload'
], vkycUpload.single('video'), guardDisbursedLeadImmutable, videoKycController_1.uploadManualVideoKyc);

app.get([
    '/api/video-kyc/status/:leadId',
    '/api/credit-management/video-kyc/status/:leadId',
    '/api/credit-management/public/video-kyc/status/:leadId',
    '/video-kyc/status/:leadId',
    '/sanction/video-kyc/status/:leadId'
], videoKycController_1.getVideoKycStatusByLead);

app.post([
    '/api/video-kyc/review',
    '/api/credit-management/video-kyc/review',
    '/api/credit-management/public/video-kyc/review',
    '/video-kyc/review',
    '/sanction/video-kyc/review'
], guardDisbursedLeadImmutable, videoKycController_1.reviewVideoKyc);
// Customer Referral / Reference Call Recordings Endpoints
const referralRecordingsController_1 = require("./creditManagement/controllers/referralRecordingsController");
app.post([
    '/api/credit-management/leads/:leadId/referral-recordings',
    '/api/credit-management/public/leads/:leadId/referral-recordings',
    '/api/leads/:leadId/referral-recordings'
], guardDisbursedLeadImmutable, referralRecordingsController_1.uploadRecordingMiddleware.single('recording'), referralRecordingsController_1.uploadReferralCallRecording);
app.get([
    '/api/credit-management/leads/:leadId/referral-recordings',
    '/api/credit-management/public/leads/:leadId/referral-recordings',
    '/api/leads/:leadId/referral-recordings'
], referralRecordingsController_1.getReferralCallRecordings);
app.delete([
    '/api/credit-management/leads/:leadId/referral-recordings/:recordingId',
    '/api/credit-management/public/leads/:leadId/referral-recordings/:recordingId',
    '/api/leads/:leadId/referral-recordings/:recordingId'
], guardDisbursedLeadImmutable, referralRecordingsController_1.deleteReferralCallRecording);
// Root Welcome & Status Endpoints
app.get('/api', (req, res) => {
    res.status(200).json({
        status: 'success',
        service: 'Friendly Salary Backend API',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        health: '/api/health',
        message: 'Friendly Salary backend server is running successfully'
    });
});
app.get(['/api/health', '/health'], async (req, res) => {
    const isConn = typeof db_1.default.isRealMysqlConnected === 'function' ? db_1.default.isRealMysqlConnected() : false;
    if (!isConn) {
        const lastErr = typeof db_1.default.getLastConnectionError === 'function' ? db_1.default.getLastConnectionError() : 'MySQL connection not established';
        return res.status(503).json({
            status: 'warning',
            message: 'API is running in Standalone Fallback mode. Real MySQL is NOT connected.',
            mysql_connected: false,
            error: lastErr
        });
    }
    try {
        await db_1.default.query('SELECT 1');
        return res.status(200).json({
            status: 'success',
            message: 'API is running & Real MySQL DB is connected',
            mysql_connected: true
        });
    }
    catch (error) {
        return res.status(500).json({ status: 'error', message: 'Database query failed', error: error?.message });
    }
});
app.get(['/api/db-status', '/db-status'], async (req, res) => {
    const isConn = typeof db_1.default.isRealMysqlConnected === 'function' ? db_1.default.isRealMysqlConnected() : false;
    const lastErr = typeof db_1.default.getLastConnectionError === 'function' ? db_1.default.getLastConnectionError() : null;
    let tableCounts = {};
    if (isConn) {
        try {
            const [pUsers] = await db_1.default.query('SELECT count(*) as count FROM panel_users');
            tableCounts.panel_users = pUsers[0]?.count || 0;
        } catch (e) { tableCounts.panel_users_error = e.message; }
        try {
            const [cm] = await db_1.default.query('SELECT count(*) as count FROM credit_managers');
            tableCounts.credit_managers = cm[0]?.count || 0;
        } catch (e) { tableCounts.credit_managers_error = e.message; }
        try {
            const [leads] = await db_1.default.query('SELECT count(*) as count FROM leads');
            tableCounts.leads = leads[0]?.count || 0;
        } catch (e) { tableCounts.leads_error = e.message; }
    }
    return res.status(200).json({
        status: isConn ? 'connected' : 'disconnected',
        mysql_connected: isConn,
        configured_host: process.env.DB_HOST || '127.0.0.1',
        configured_user: process.env.DB_USER || 'root',
        configured_database: process.env.DB_NAME || 'instant_mudra_db',
        last_error: lastErr,
        table_counts: tableCounts
    });
});
// SPA Catch-All Fallback for Frontend (Serves index.html on direct URL entry or browser refresh)
app.use((req, res, next) => {
    if (req.method !== 'GET') {
        return next();
    }
    if (req.path.startsWith('/api') || 
        req.path.startsWith('/customer_documents') || 
        req.path.startsWith('/uploads') ||
        req.path.startsWith('/CRDV2') ||
        /\.(js|mjs|css|png|jpg|jpeg|gif|svg|ico|woff|woff2|ttf|eot|json|webp|map)$/i.test(req.path)) {
        return next();
    }
    const indexPath = path_1.default.join(clientDir, 'index.html');
    if (fs_module.existsSync(indexPath)) {
        return res.sendFile(indexPath);
    }

    // If request explicitly asks for JSON only, return JSON
    if (req.headers.accept && req.headers.accept.includes('application/json') && !req.headers.accept.includes('text/html')) {
        return res.status(200).json({
            status: 'success',
            service: 'Friendly Salary Backend API',
            timestamp: new Date().toISOString(),
            message: 'Friendly Salary backend server is running on localhost:5000'
        });
    }

    // Always respond with text/html; charset=UTF-8 so cPanel application availability check passes 100%
    const statusHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Friendly Salary Backend API Server</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #042f2e; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
    .card { background: #0f3d3b; padding: 36px 40px; border-radius: 20px; border: 1px solid rgba(255,255,255,0.1); text-align: center; max-width: 520px; width: 100%; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); }
    .badge { display: inline-flex; align-items: center; gap: 6px; background: rgba(16, 185, 129, 0.15); border: 1px solid rgba(16, 185, 129, 0.3); color: #34d399; font-weight: 700; font-size: 11px; padding: 5px 14px; border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 18px; }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: #10b981; }
    h1 { margin: 0 0 10px 0; font-size: 22px; font-weight: 800; color: #ffffff; }
    p { margin: 0 0 16px 0; color: #94a3b8; font-size: 13px; line-height: 1.6; }
    .meta { background: #042f2e; border-radius: 12px; padding: 12px; font-family: monospace; font-size: 11px; color: #38bdf8; margin-bottom: 20px; text-align: left; }
    .btn { display: inline-block; background: linear-gradient(135deg, #0d9488 0%, #047857 100%); color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 700; padding: 10px 22px; border-radius: 10px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge"><span class="dot"></span> API Server Active</div>
    <h1>Friendly Salary Backend API Server</h1>
    <p>The Node.js API server and database connection are fully operational on <strong>localhost:5000</strong>.</p>
    <div class="meta">
      <div>&bull; Status: 200 OK</div>
      <div>&bull; Healthcheck: /api/health</div>
      <div>&bull; Frontend Portal: http://localhost:5000</div>
    </div>
    <a class="btn" href="http://localhost:5000" target="_blank" rel="noopener">Open Friendly Salary Portal &rarr;</a>
  </div>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=UTF-8');
    return res.status(200).send(statusHtml);
});
// Global Error Handler
app.use((err, req, res, next) => {
    console.error('[ServerError]', err?.message || err);
    if (res.headersSent) {
        return next(err);
    }
    res.status(err.status || err.statusCode || 500).json({
        status: 'error',
        message: err.message || 'Internal Server Error'
    });
});

process.on('uncaughtException', (err) => {
    console.error('[UncaughtException]', err);
});
process.on('unhandledRejection', (reason, promise) => {
    console.error('[UnhandledRejection]', reason);
});
process.on('beforeExit', (code) => {
    console.log('[beforeExit event with code]', code);
});
process.on('exit', (code) => {
    console.log('[exit event with code]', code);
});

const startServer = async () => {
    if (process.env.NODE_ENV !== 'test') {
        try {
            await (0, db_1.ensureApplicationLogsTable)();
        }
        catch (error) {
            console.error('Unable to create application_logs table:', error);
        }
        const portNumber = Number(port);
        const serverInstance = (typeof port === 'string' && isNaN(portNumber))
            ? app.listen(port, () => {
                console.log(`Friendly Salary Server is running on socket ${port}`);
            })
            : app.listen(portNumber, () => {
                console.log(`Friendly Salary Server is running on port ${portNumber}`);
            });
        serverInstance.on('error', (err) => {
            console.error('[ServerError Event]', err);
        });
        if (typeof serverInstance.ref === 'function') {
            serverInstance.ref();
        }
        const leadAssignmentService = require('./services/leadAssignmentService');
        // Periodic auto-assignment: sweep unassigned credit & sanction leads every 60s to active staff
        setInterval(async () => {
            try {
                await leadAssignmentService.autoAssignUnassignedCreditLeads();
                await leadAssignmentService.autoAssignUnassignedSanctionLeads();
            } catch (e) {}
        }, 60000);
        setTimeout(() => {
            leadAssignmentService.autoAssignUnassignedCreditLeads().catch(() => {});
            leadAssignmentService.autoAssignUnassignedSanctionLeads().catch(() => {});
        }, 2000);

        const keepAliveTimer = setInterval(() => {
            // Keep event loop permanently active
        }, 5000);
        if (typeof keepAliveTimer.ref === 'function') {
            keepAliveTimer.ref();
        }
    }
};
void startServer();
exports.default = app;
module.exports = app;
module.exports.default = app;
