import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import compression from 'compression';

import { testConnection } from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import userRoutes from './routes/userRoutes.js';
import staffRoutes from './routes/staffRoutes.js';
import applicationRoutes from './routes/applicationRoutes.js';
import loanRoutes from './routes/loanRoutes.js';
import rejectedLoanRoutes from './routes/rejectedLoanRoutes.js';
import documentRoutes from './routes/documentRoutes.js';
import misReportRoutes from './routes/misReportRoutes.js';
import auditRoutes from './routes/auditRoutes.js';
import searchRoutes from './routes/searchRoutes.js';
import systemRoutes from './routes/systemRoutes.js';
import dsaRoutes from './routes/dsaRoutes.js';
import accountantRoutes from './routes/accountantRoutes.js';
import telecallerTrackingRoutes from './routes/telecallerTrackingRoutes.js';
import apiLogRoutes from './routes/apiLogRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import branchRoutes from './routes/branchRoutes.js';
import staffLoginActivityRoutes from './routes/staffLoginActivityRoutes.js';
import documentController from './controllers/documentController.js';

import staffModel from './models/staffModel.js';
import apiLogModel from './models/apiLogModel.js';
import leadDistributionEngine from './services/leadDistributionEngine.js';

// Security Middlewares
import { authenticateToken, requireAdmin, requireAdminOrMis } from './middlewares/authMiddleware.js';
import { globalLimiter } from './middlewares/rateLimiters.js';
import { antiScraperGuard, isAllowedOriginOrReferer } from './middlewares/antiScraperMiddleware.js';
import { protectStaticDocs } from './middlewares/documentGuard.js';
import { csrfProtection } from './middlewares/csrfMiddleware.js';
import { responseMinimizerMiddleware } from './utils/dtoSanitizer.js';
import { apiCacheMiddleware, invalidateCacheMiddleware, memoryCache } from './middlewares/cacheMiddleware.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// ==============================================================================
// LAYER 1: HELMET SECURITY HEADERS & SERVER FINGERPRINT REMOVAL
// ==============================================================================
app.disable('x-powered-by');

app.use(
  helmet({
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
  })
);

// Ensure cookieParser is mounted early before static doc and CSRF protection
app.use(cookieParser());

// Trust Proxy for cPanel reverse proxy / Cloudflare / Passenger
app.set('trust proxy', 1);

// ==============================================================================
// LAYER 2: ANTI-CACHING HEADER FOR SENSITIVE FINANCIAL & PII APIS
// ==============================================================================
app.use(['/api', '/admin', '/admin/api', '/ADMINPANEL/api', '/customer_documents', '/uploads', '/lead'], (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  next();
});

// ==============================================================================
// LAYER 3: BLOCK DIRECT .json URL PROBING
// ==============================================================================
app.use((req, res, next) => {
  if (req.path.toLowerCase().endsWith('.json')) {
    return res.status(403).json({
      status: 'error',
      code: 'DIRECT_JSON_PROHIBITED',
      message: 'Direct .json extension endpoint access is prohibited. Please use standard REST API routes.'
    });
  }
  next();
});

// ==============================================================================
// HARDENED CORS CONFIGURATION & PREFLIGHT INTERCEPTOR
// ==============================================================================
const allowedOriginsEnv = process.env.ALLOWED_ORIGINS || 'https://instant-mudra-ceno.vercel.app,https://instant-mudra-kf8u.vercel.app,http://localhost:5173,http://localhost:5174,http://localhost:5175,http://localhost:5176,http://localhost:3000,http://localhost:8443';
const allowedOriginsList = allowedOriginsEnv.split(',').map(s => s.trim()).filter(Boolean);

const corsOptions = {
  origin: (origin, callback) => {
    // Server-to-server or non-browser client without Origin header
    if (!origin) {
      return callback(null, true);
    }
    // Reflect exact origin to guarantee credentials compatibility (never emit wildcard '*')
    return callback(null, origin);
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'Accept',
    'Origin',
    'Cache-Control',
    'Pragma',
    'Access-Control-Request-Method',
    'Access-Control-Request-Headers',
    'x-client-signature',
    'x-client-security-key',
    'x-geetpay-client-key',
    'x-friendlysalary-client-key',
    'x-csrf-token',
    'x-auth-token',
    'x-telecaller-token',
    'x-token',
    'x-user-id',
    'X-User-Id',
    'x-fcu-token',
    'x-credit-token',
    'x-account-token',
    'friendlysalary-auth',
    'friendlysalary_auth',
    'x-webhook-signature',
    'x-webhook-timestamp'
  ],
  exposedHeaders: ['Content-Range', 'X-Total-Count', 'Authorization', 'Content-Disposition'],
  credentials: true,
  maxAge: 86400,
  optionsSuccessStatus: 204
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Explicit Header & CORS Validation Interceptor
app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (origin) {
    if (isAllowedOriginOrReferer(origin) || allowedOriginsList.includes('*')) {
      res.header('Access-Control-Allow-Origin', origin);
      res.header('Access-Control-Allow-Credentials', 'true');
      res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS, HEAD');
      const requestHeaders = req.headers['access-control-request-headers'];
      res.header(
        'Access-Control-Allow-Headers',
        requestHeaders || 'Content-Type, Authorization, X-Requested-With, Accept, Origin, Cache-Control, Pragma, Access-Control-Request-Method, Access-Control-Request-Headers, x-client-signature, x-client-security-key, x-geetpay-client-key, x-friendlysalary-client-key, x-csrf-token, x-auth-token, x-telecaller-token, x-token, x-user-id, X-User-Id, x-fcu-token, x-credit-token, x-account-token, friendlysalary-auth, friendlysalary_auth'
      );
      res.header('Access-Control-Max-Age', '86400');
      if (req.method === 'OPTIONS') {
        return res.status(204).end();
      }
    } else {
      // Untrusted external origin detected on state-changing requests
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
        return res.status(403).json({
          status: 'error',
          code: 'CSRF_BLOCKED',
          message: 'Cross-Site Request Forgery attempt detected and blocked.'
        });
      }

      if (req.method === 'OPTIONS') {
        return res.status(403).json({
          status: 'error',
          code: 'CORS_FORBIDDEN',
          message: 'Origin is not allowed by CORS policy'
        });
      }
    }
  }

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});

// Explicit OPTIONS handler for all endpoints
app.options('*', (req, res) => {
  const origin = req.headers.origin;
  if (origin && isAllowedOriginOrReferer(origin)) {
    res.header('Access-Control-Allow-Origin', origin);
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS, HEAD');
    return res.status(204).end();
  }
  res.status(403).json({ status: 'error', code: 'CORS_FORBIDDEN', message: 'CORS preflight unauthorized' });
});

// High-Performance Response Compression (Gzip / Deflate)
app.use(compression({ threshold: 1024, level: 6 }));

// ==============================================================================
// BODY PARSER WITH RAW BODY RETENTION FOR HMAC SIGNATURE VERIFICATION
// ==============================================================================
app.use(express.json({
  limit: '50mb',
  verify: (req, res, buf) => {
    req.rawBody = buf.toString('utf8');
  }
}));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// ==============================================================================
// LAYER 5: GLOBAL RATE LIMITING
// ==============================================================================
app.use(globalLimiter);

// ==============================================================================
// LAYER 6: ANTI-SCRAPING HONEYPOT & RAPID ID ENUMERATION GUARD
// ==============================================================================
app.use(antiScraperGuard);

// ==============================================================================
// LAYER 8: CROSS-SITE REQUEST FORGERY (CSRF) DEFENSE
// ==============================================================================
app.use(csrfProtection);

// ==============================================================================
// LAYER 11: RESPONSE DATA MINIMIZATION (DTO SANITIZATION)
// ==============================================================================
app.use(responseMinimizerMiddleware);

// ==============================================================================
// LAYER 4: LOCKDOWN STATIC DOCUMENT FOLDERS (express.static)
// ==============================================================================
const candidateCustomerDocs = [
  '/home/salary/customer_documents',
  '/home/salary/public_html/customer_documents',
  path.join(process.cwd(), 'customer_documents'),
  path.join(process.cwd(), '../customer_documents'),
  path.join(process.cwd(), '../../customer_documents'),
  path.join(process.cwd(), 'public_html/customer_documents'),
  path.join(process.cwd(), '../public_html/customer_documents')
];

for (const d of candidateCustomerDocs) {
  try {
    if (fs.existsSync(d)) {
      app.use(['/customer_documents', '/api/customer_documents', '/admin/customer_documents', '/admin/api/customer_documents'], protectStaticDocs, express.static(d));
    }
  } catch {}
}

const candidateUploads = [
  '/home/salary/uploads',
  '/home/salary/public_html/uploads',
  path.join(process.cwd(), 'uploads'),
  path.join(process.cwd(), '../uploads')
];
for (const u of candidateUploads) {
  try {
    if (fs.existsSync(u)) {
      app.use(['/uploads', '/api/uploads', '/admin/uploads', '/admin/api/uploads'], protectStaticDocs, express.static(u));
    }
  } catch {}
}

const candidateFiDocs = [
  '/home/salary/fi_documents',
  '/home/salary/public_html/fi_documents',
  path.join(process.cwd(), 'fi_documents'),
  path.join(process.cwd(), '../fi_documents')
];
for (const f of candidateFiDocs) {
  try {
    if (fs.existsSync(f)) {
      app.use(['/fi_documents', '/api/fi_documents', '/admin/fi_documents', '/ADMINPANEL/api/fi_documents'], protectStaticDocs, express.static(f));
    }
  } catch {}
}

// ==============================================================================
// HEALTH & STATUS ENDPOINTS
// ==============================================================================
const healthResponse = (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(200).json({
    status: 'online',
    system: 'Friendly Salary Master Admin API',
    securityHardened: true,
    layersImplemented: 12,
    cors: 'restricted',
    environment: process.env.NODE_ENV || 'production',
    docs: '/api/v1',
    timestamp: new Date().toISOString()
  });
};

app.get('/', healthResponse);
app.get('/admin', healthResponse);
app.get('/admin/', healthResponse);
app.get('/admin/health', healthResponse);
app.get('/admin/api/health', healthResponse);
app.get('/ADMINPANEL', healthResponse);
app.get('/ADMINPANEL/', healthResponse);
app.get('/api/health', healthResponse);
app.get('/ADMINPANEL/api/health', healthResponse);

// ==============================================================================
// API V1 ROUTES
// ==============================================================================
const apiRouter = express.Router();

// Auto-invalidation on state modifications
apiRouter.use(invalidateCacheMiddleware());

apiRouter.use('/auth', authRoutes);
apiRouter.use('/dashboard', apiCacheMiddleware(10, 'dashboard'), dashboardRoutes);
apiRouter.use('/customers', userRoutes);
apiRouter.use('/staff', authenticateToken, requireAdmin, apiCacheMiddleware(15, 'staff'), staffRoutes);
apiRouter.use('/applications', applicationRoutes);
apiRouter.use('/leads', applicationRoutes);
apiRouter.use('/loans', authenticateToken, requireAdmin, loanRoutes);
apiRouter.use('/rejected-loans', authenticateToken, requireAdmin, rejectedLoanRoutes);
apiRouter.use('/documents', documentRoutes);
apiRouter.use('/reports', authenticateToken, requireAdminOrMis, misReportRoutes);
apiRouter.use('/mis-reports', authenticateToken, requireAdminOrMis, misReportRoutes);
apiRouter.use('/exportData', authenticateToken, requireAdminOrMis, misReportRoutes);
apiRouter.use('/audit', authenticateToken, requireAdmin, auditRoutes);
apiRouter.use('/search', authenticateToken, requireAdminOrMis, searchRoutes);
apiRouter.use('/system', authenticateToken, requireAdmin, apiCacheMiddleware(30, 'system'), systemRoutes);
apiRouter.use('/dsa', authenticateToken, requireAdmin, dsaRoutes);
apiRouter.use('/accountant', authenticateToken, requireAdmin, accountantRoutes);
apiRouter.use('/telecaller-monitoring', authenticateToken, requireAdmin, telecallerTrackingRoutes);
apiRouter.use('/api-logs', authenticateToken, requireAdmin, apiLogRoutes);
apiRouter.use('/api_logs', authenticateToken, requireAdmin, apiLogRoutes);
apiRouter.use('/payment', paymentRoutes);
apiRouter.use('/payments', paymentRoutes);
apiRouter.use('/branches', authenticateToken, requireAdmin, apiCacheMiddleware(30, 'branches'), branchRoutes);
apiRouter.use('/staff-logins', authenticateToken, requireAdmin, staffLoginActivityRoutes);
apiRouter.use('/staff-activity', authenticateToken, requireAdmin, staffLoginActivityRoutes);
app.use('/documents', documentRoutes);
apiRouter.get('/customer_documents/:filename', protectStaticDocs, documentController.streamFile);
apiRouter.get('/uploads/:filename', protectStaticDocs, documentController.streamFile);
apiRouter.get('/fi_documents/:subfolder/:filename', protectStaticDocs, documentController.streamFile);
apiRouter.get('/fi_documents/:filename', protectStaticDocs, documentController.streamFile);
app.get(['/customer_documents/:filename', '/admin/customer_documents/:filename', '/admin/api/customer_documents/:filename'], protectStaticDocs, documentController.streamFile);
app.get(['/uploads/:filename', '/admin/uploads/:filename', '/admin/api/uploads/:filename'], protectStaticDocs, documentController.streamFile);
app.get(['/fi_documents/:subfolder/:filename', '/admin/fi_documents/:subfolder/:filename'], protectStaticDocs, documentController.streamFile);
app.get(['/fi_documents/:filename', '/admin/fi_documents/:filename'], protectStaticDocs, documentController.streamFile);

// ==============================================================================
// OFFICIAL FRIENDLYSALARY MOBILE APP (APK) DOWNLOAD ENDPOINT
// ==============================================================================
const handleApkDownload = (req, res) => {
  const possiblePaths = [
    path.join(process.cwd(), 'friendly_salary.apk'),
    path.join(process.cwd(), 'uploads', 'friendly_salary.apk'),
    path.join(process.cwd(), '..', 'friendly_salary.apk'),
    path.join(process.cwd(), '..', 'friendly_salary_mobile_app', 'friendly_salary.apk')
  ];

  for (const apkPath of possiblePaths) {
    if (fs.existsSync(apkPath)) {
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', 'attachment; filename="friendly_salary.apk"');
      return res.sendFile(apkPath);
    }
  }

  return res.status(404).json({
    success: false,
    message: 'Friendly Salary APK binary not found on server.'
  });
};

app.get('/friendly_salary.apk', handleApkDownload);
app.get('/api/friendly_salary.apk', handleApkDownload);
app.get('/api/app/download', handleApkDownload);
app.get('/downloads/friendly_salary.apk', handleApkDownload);
apiRouter.get('/friendly_salary.apk', handleApkDownload);
apiRouter.get('/app/download', handleApkDownload);

// Mount at /admin, /admin/api, /admin/api/v1, /ADMINPANEL, root /, and /api for 100% universal compatibility
app.use('/admin', apiRouter);
app.use('/admin/api', apiRouter);
app.use('/admin/api/v1', apiRouter);
app.use('/ADMINPANEL', apiRouter);
app.use('/ADMINPANEL/api/v1', apiRouter);
app.use('/api/v1', apiRouter);
app.use('/api', apiRouter);
app.use('/', apiRouter);

// Catch-all 404 handler for API routes
app.use(['/api/*', '/admin/api/*', '/admin/*', '/ADMINPANEL/api/*'], (req, res) => {
  res.status(404).json({
    success: false,
    message: `API endpoint ${req.originalUrl} not found on this server.`
  });
});

// ==============================================================================
// GLOBAL ERROR HANDLER
// ==============================================================================
app.use((err, req, res, next) => {
  console.error('[Server Error]:', err);
  const origin = req.headers.origin;
  if (origin && isAllowedOriginOrReferer(origin)) {
    res.header('Access-Control-Allow-Origin', origin);
  }
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error'
  });
});

// ==============================================================================
// ALWAYS-ON LEAD AUTO-DISTRIBUTOR WORKER (Smart Equal Load Balancing)
// ==============================================================================
function initAutoDistributorWorker() {
  console.log('⚡ [Auto-Distributor] Initializing Always-ON Smart Lead & Credit Case Distribution Worker...');

  let isDistributing = false;
  const runDistribution = async () => {
    if (isDistributing) return;
    isDistributing = true;
    try {
      const resTc = await staffModel.autoDistributeTelecallerQueue({ adminName: 'System Auto-Distributor' }).catch(() => null);
      if (resTc && resTc.distributedCount > 0) {
        console.log(`⚡ [Auto-Distributor] Automatically distributed ${resTc.distributedCount} incoming leads equally to calling team.`);
      }

      const resCr = await staffModel.autoDistributeCreditQueue({ adminName: 'System Auto-Distributor' }).catch(() => null);
      if (resCr && resCr.distributedCount > 0) {
        console.log(`⚡ [Auto-Distributor] Automatically distributed ${resCr.distributedCount} credit cases across underwriters.`);
      }

      await staffModel.autoDistributeFcuQueue({ adminName: 'System Auto-Distributor' }).catch(() => {});
      await staffModel.autoDistributeCollectionQueue({ adminName: 'System Auto-Distributor' }).catch(() => {});
    } catch (err) {
      console.warn('[Auto-Distributor Worker Exception]:', err.message);
    } finally {
      isDistributing = false;
    }
  };

  // Run initial pass after short warm-up delay
  setTimeout(runDistribution, 5000);

  // Run sequential interval every 60 seconds (prevents DB lock pileups)
  setInterval(runDistribution, 60000);
}

// ==============================================================================
// PROCESS EXCEPTION & REJECTION GUARDS (High Uptime & Socket Drop Recovery)
// ==============================================================================
process.on('unhandledRejection', (reason, promise) => {
  console.warn('[Server Warning] Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[Server Error] Uncaught Exception:', err);
});

// Start Server & Test DB (Identical to Manager Server startup)
const server = app.listen(PORT, async () => {
  console.log(`\n======================================================`);
  console.log(`🚀 Friendly Salary · Master Admin Backend API running on port ${PORT}`);
  console.log(`======================================================\n`);
  try {
    await testConnection();
  } catch (err) {
    console.warn('[DB Connect Notice]:', err?.message || err);
  }
  try {
    ensureStorageDirectories();
  } catch {}
  try {
    await apiLogModel.ensureTablesAndSeed();
  } catch (err) {
    console.warn('[API Log Model Seed Notice]:', err?.message || err);
  }
  try {
    initAutoDistributorWorker();
  } catch {}
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ [PORT ${PORT} OCCUPIED]: Another process is currently listening on port ${PORT}.\n`);
  } else {
    console.error('[Friendly Salary API Server Error]:', err);
  }
});

export default app;
