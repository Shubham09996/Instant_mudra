import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import jwt from 'jsonwebtoken';
import { testConnection } from './config/db.js';
import { ensurePerformanceIndexes } from './utils/optimizeIndexes.js';
import { authenticateToken } from './middlewares/authMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import userRoutes from './routes/userRoutes.js';
import staffRoutes from './routes/staffRoutes.js';
import applicationRoutes from './routes/applicationRoutes.js';
import loanRoutes from './routes/loanRoutes.js';
import rejectedLoanRoutes from './routes/rejectedLoanRoutes.js';
import documentRoutes from './routes/documentRoutes.js';
import documentController from './controllers/documentController.js';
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

import compression from 'compression';
import { wafSecurityMiddleware } from './middlewares/wafMiddleware.js';
import { globalLimiter, isUserLoggedIn } from './middlewares/rateLimiters.js';
import { antiScraperGuard } from './middlewares/antiScraperMiddleware.js';
import { csrfValidationMiddleware } from './middlewares/csrfMiddleware.js';
import { apiCacheMiddleware, invalidateCacheMiddleware } from './middlewares/cacheMiddleware.js';

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET || 'friendly_salary_manager_jwt_secret_key_2026_secured';

const app = express();
const PORT = process.env.PORT || 5000;

// ============================================================================
// LAYER 1: Helmet Security Headers & Server Fingerprint Removal
// ============================================================================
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

// Cookie Parser mounted before security middlewares
app.use(cookieParser());

// Trust Proxy for reverse proxy / cPanel / passenger
app.set('trust proxy', 1);

// ============================================================================
// ZERO-CORS ERROR MIDDLEWARE (Preflight OPTIONS & headers)
// ============================================================================
const allowedOrigins = [
  'https://instant-mudra.vercel.app',
  'https://instant-mudra-ceno.vercel.app',
  'https://instant-mudra-kf8u.vercel.app',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://localhost:3000',
  'http://localhost:5000',
  'http://localhost:5001',
  'http://localhost:5002',
  'http://127.0.0.1:5174',
  'http://127.0.0.1:5000',
  'http://127.0.0.1:5002'
];

app.use((req, res, next) => {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS, HEAD');
  const requestHeaders = req.headers['access-control-request-headers'];
  res.setHeader('Access-Control-Allow-Headers', requestHeaders || 'Content-Type, Authorization, X-Requested-With, Accept, Origin, Cache-Control, Pragma, X-Custom-Header, x-client-signature, x-client-security-key, x-friendlysalary-client-key, x-friendly-salary-client-key, x-csrf-token, x-auth-token, x-telecaller-token, x-token, x-user-id, X-User-Id, x-fcu-token, x-credit-token, x-account-token, friendlysalary-auth, friendlysalary_auth, *');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Max-Age', '86400');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});

app.use(cors({
  origin: (origin, callback) => {
    callback(null, true);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS', 'HEAD'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin', 'Cache-Control', 'Pragma', 'X-Custom-Header', 'x-client-signature', 'x-client-security-key', 'x-friendlysalary-client-key', 'x-friendly-salary-client-key', 'x-csrf-token', 'x-auth-token', 'x-telecaller-token', 'x-token', 'x-user-id', 'X-User-Id', 'x-fcu-token', 'x-credit-token', 'x-account-token', 'friendlysalary-auth', 'friendlysalary_auth']
}));

// High-Performance Response Compression (Gzip / Deflate)
app.use(compression({
  threshold: 1024,
  level: 6
}));

// Body Parsers
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// ============================================================================
// LAYER 2: Sensitive Data Anti-Caching Headers (Applied Globally)
// ============================================================================
app.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  next();
});

// ============================================================================
// LAYER 3: Block Direct Probing of Sensitive File Extensions (.json, .sql, .env, .bak, .git)
// ============================================================================
const PROBED_EXTENSIONS = ['.json', '.sql', '.env', '.bak', '.git'];
app.use((req, res, next) => {
  const reqPath = (req.path || '').toLowerCase();
  if (reqPath.endsWith('.json')) {
    return res.status(403).json({
      success: false,
      status: 'error',
      code: 'DIRECT_JSON_PROHIBITED',
      message: 'Direct .json extension endpoint access is prohibited. Please use standard REST API routes.'
    });
  }
  for (const ext of PROBED_EXTENSIONS) {
    if (reqPath.endsWith(ext) || reqPath.includes(`${ext}/`)) {
      return res.status(403).json({
        success: false,
        status: 'error',
        code: 'PROHIBITED_FILE_PROBE',
        message: 'Direct access to server internal files is strictly forbidden.'
      });
    }
  }
  next();
});

// ============================================================================
// LAYER 4: Static Document Guard Middleware
// ============================================================================
const protectStaticDocs = (req, res, next) => {
  let token = null;

  // Check Authorization Header
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  }

  // Check HttpOnly Cookies
  if (!token && req.cookies) {
    token = req.cookies.friendly_salary_manager_token || req.cookies.token || req.cookies.manager_token;
  }

  // Check URL Token Query Parameter
  if (!token && req.query && req.query.token) {
    token = req.query.token;
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      status: 'error',
      code: 'UNAUTHORIZED_ACCESS',
      category: 'UNAUTHORIZED_DOCUMENT_ACCESS',
      message: 'Access Denied: Authentication token required to access this resource. Direct URL access is prohibited.'
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    return next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      status: 'error',
      code: 'UNAUTHORIZED_ACCESS',
      category: 'UNAUTHORIZED_DOCUMENT_ACCESS',
      message: 'Access Denied: Authentication token required to access this resource. Direct URL access is prohibited.',
      detail: err.message
    });
  }
};

const candidateCustomerDocs = [
  '/home/salary/customer_documents',
  '/home/salary/public_html/customer_documents',
  '/home/friendlysalary/customer_documents',
  '/home/friendlysalary/public_html/customer_documents',
  path.join(process.cwd(), 'customer_documents'),
  path.join(process.cwd(), '../customer_documents'),
  path.join(process.cwd(), '../../customer_documents'),
  path.join(process.cwd(), 'uploads'),
  path.join(process.cwd(), '../uploads')
];

for (const d of candidateCustomerDocs) {
  try {
    if (fs.existsSync(d)) {
      app.use(getStaticPrefixes('/customer_documents'), protectStaticDocs, express.static(d));
      app.use(getStaticPrefixes('/documents'), protectStaticDocs, express.static(d));
      app.use(getStaticPrefixes('/uploads'), protectStaticDocs, express.static(d));
    }
  } catch {}
}

// Early Authenticated User Context Resolver
app.use((req, res, next) => {
  isUserLoggedIn(req);
  next();
});

// Global Rate Limiting
app.use(globalLimiter);

// WAF Security Shield
app.use(wafSecurityMiddleware);

// Anti-Scraping Honeypot
app.use(antiScraperGuard());

// CSRF Defense Middleware
app.use(csrfValidationMiddleware);

// Health Check
app.get([
  '/',
  '/health',
  '/api/health',
  '/branchmanager',
  '/branchmanager/',
  '/branchmanager/health',
  '/branchmanager/api/health',
], (req, res) => {
  res.json({
    status: 'online',
    service: 'Friendly Salary · Branch Manager Backend API',
    cors: 'enabled (wildcard & credential friendly)',
    security: '12-Layer Hardened Anti-Scraping & IDOR Armor',
    timestamp: new Date().toISOString()
  });
});

// Route Mounting Helper
const mountRoute = (routePath, ...handlers) => {
  app.use(`/branchmanager/api/v1${routePath}`, ...handlers);
  app.use(`/branchmanager/api${routePath}`, ...handlers);
  app.use(`/branchmanager${routePath}`, ...handlers);
  app.use(`/api/v1${routePath}`, ...handlers);
  app.use(`/api${routePath}`, ...handlers);
  app.use(routePath, ...handlers);
};

// Public Authentication Action Endpoints
mountRoute('/auth', authRoutes);

// Automatic Mutation Cache Invalidator
app.use(invalidateCacheMiddleware());

// Protected Resources
mountRoute('/dashboard', authenticateToken, apiCacheMiddleware(20, 'dashboard'), dashboardRoutes);
mountRoute('/users', authenticateToken, userRoutes);
mountRoute('/customers', authenticateToken, userRoutes);
mountRoute('/staff', authenticateToken, apiCacheMiddleware(15, 'staff'), staffRoutes);
mountRoute('/applications', authenticateToken, applicationRoutes);
mountRoute('/loans', authenticateToken, loanRoutes);
mountRoute('/rejected_loans', authenticateToken, rejectedLoanRoutes);
mountRoute('/rejected-loans', authenticateToken, rejectedLoanRoutes);
mountRoute('/documents', authenticateToken, documentRoutes);
mountRoute('/reports', authenticateToken, misReportRoutes);
mountRoute('/audit', authenticateToken, auditRoutes);
mountRoute('/search', authenticateToken, searchRoutes);
mountRoute('/system', authenticateToken, apiCacheMiddleware(30, 'system'), systemRoutes);
mountRoute('/dsa', authenticateToken, apiCacheMiddleware(20, 'dsa'), dsaRoutes);
mountRoute('/accountant', authenticateToken, apiCacheMiddleware(20, 'accountant'), accountantRoutes);
mountRoute('/telecaller-monitoring', authenticateToken, telecallerTrackingRoutes);
mountRoute('/v1/telecaller-monitoring', authenticateToken, telecallerTrackingRoutes);
mountRoute('/api-logs', authenticateToken, apiLogRoutes);
mountRoute('/branches', authenticateToken, branchRoutes);

// Document direct streaming endpoints (mapped to /home/salary/customer_documents and uploads)
app.get([
  '/customer_documents/:filename',
  '/branchmanager/customer_documents/:filename',
  '/branchmanager/api/customer_documents/:filename',
  '/branchmanager/api/v1/customer_documents/:filename',
  '/uploads/:filename',
  '/branchmanager/uploads/:filename',
  '/branchmanager/api/uploads/:filename'
], protectStaticDocs, documentController.streamFile);

// Payment Webhook & routes
mountRoute('/payments', (req, res, next) => {
  if (req.path === '/webhook' && req.method === 'POST') {
    return next();
  }
  return authenticateToken(req, res, next);
}, paymentRoutes);

// Global 404 Handler
app.use((req, res, next) => {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  res.status(404).json({
    success: false,
    status: 'error',
    message: `Endpoint not found: ${req.method} ${req.originalUrl}`,
    suggestion: `Verify path under /api or root`
  });
});

// Error Handler
app.use((err, req, res, next) => {
  console.error('[Friendly Salary Manager Server Error]:', err);
  res.status(err.status || 500).json({
    success: false,
    status: 'error',
    message: process.env.NODE_ENV === 'production' ? 'An unexpected internal error occurred.' : (err.message || 'Internal Server Error')
  });
});

// Start Server & Test DB
const server = app.listen(PORT, async () => {
  console.log(`\n======================================================`);
  console.log(`🚀 Instant Mudra · Branch Manager Backend API running on http://localhost:${PORT}`);
  console.log(`📡 Production URL: ${process.env.FRONTEND_URL || 'https://instant-mudra.vercel.app'}`);
  console.log(`🛡️ 12-Layer Defense Security Suite: Fully Active`);
  console.log(`======================================================\n`);
  await testConnection();
  ensurePerformanceIndexes().catch(() => {});
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ [PORT ${PORT} OCCUPIED]: Another process is currently listening on port ${PORT}.`);
    console.error(`👉 Run 'netstat -ano | findstr :${PORT}' or terminate the existing process.\n`);
  } else {
    console.error('[Friendly Salary Manager Server Error]:', err);
  }
});

export default app;
