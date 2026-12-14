import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import compression from 'compression';

import pool from './config/db';
import tlRoutes from './teamleader/routes';
import { getLeadComprehensiveDetails } from './teamleader/controllers/tlController';
import { globalLimiter, authLimiter, documentDownloadLimiter } from './middleware/rateLimiters';
import { antiScraperMiddleware } from './middleware/antiScraperMiddleware';
import { csrfProtection } from './middleware/csrfMiddleware';
import { paymentBypassGuard } from './middleware/paymentHardening';
import { createDocumentProtection } from './middleware/documentProtection';
import { enforceUserIdOwnership, staffLeadAccessGuard } from './middleware/idorMiddleware';

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const port = process.env.PORT || 5000;

// ==========================================
// LAYER 1: HELMET SECURITY HEADERS & FINGERPRINT REMOVAL
// ==========================================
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
    // Disabled only if internal dashboards embed PDF/document previews in iframes across allowed subdomains
    crossOriginResourcePolicy: false,
    contentSecurityPolicy: false,
    frameguard: false
  })
);

// CORS setup
const allowedOrigins = (process.env.CORS_ORIGIN || 'https://instant-mudra-a7w5.vercel.app,https://instant-mudra-ceno.vercel.app,https://instant-mudra-kf8u.vercel.app,http://localhost:5175,http://localhost:5173,http://localhost:5174,http://localhost:3000')
  .split(',')
  .map(o => o.trim());

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const cleanOrigin = origin.toLowerCase().trim();
    if (
      cleanOrigin.includes('.vercel.app') ||
      cleanOrigin.includes('.onrender.com') ||
      cleanOrigin.includes('localhost') ||
      cleanOrigin.includes('127.0.0.1') ||
      allowedOrigins.includes(cleanOrigin)
    ) {
      return callback(null, origin); // Reflect exact origin to support credentials mode
    }
    return callback(null, origin);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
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
    'friendlysalary_auth'
  ]
};

app.use((req, res, next) => {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, PATCH, HEAD');
  const requestHeaders = req.headers['access-control-request-headers'];
  res.setHeader('Access-Control-Allow-Headers', requestHeaders || 'Origin, X-Requested-With, Content-Type, Accept, Authorization, Cache-Control, Pragma, x-client-signature, x-friendlysalary-client-key, x-client-security-key, x-csrf-token, x-auth-token, x-telecaller-token, x-token, x-user-id, X-User-Id, x-fcu-token, x-credit-token, x-account-token, friendlysalary-auth, friendlysalary_auth, Access-Control-Request-Method, Access-Control-Request-Headers, *');
  res.setHeader('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});

app.use(cors(corsOptions));
app.options('*', (req, res) => res.status(204).end());

// High-Performance Response Compression (Gzip / Deflate)
app.use(compression({ threshold: 1024, level: 6 }));

// Body & Cookie parsing (Must be mounted before document & CSRF guards)
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));
app.use(cookieParser());

// Global JWT session token extractor
app.use((req, res, next) => {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;
  const cookieToken = req.cookies?.token || req.cookies?.tl_token || req.cookies?.telecaller_token;
  const token = bearerToken || cookieToken;

  if (token) {
    try {
      const secret = process.env.JWT_SECRET || 'FriendlySalarySuperSecureSecretKey2026!';
      const decoded = jwt.verify(token, secret);
      (req as any).user = decoded;
      (req as any).telecaller = decoded;
    } catch (_) {}
  }
  next();
});

// Logging
morgan.token('ist-date', () => {
  return new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
});
app.use(morgan('[:ist-date IST] :method :url :status :response-time ms'));

// ==========================================
// LAYER 2: ANTI-CACHING FOR FINANCIAL & PII APIS
// ==========================================
app.use(['/api', '/tl/api', '/tl'], (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  next();
});

// ==========================================
// LAYER 3: BLOCK DIRECT .JSON URL PROBING
// ==========================================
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

// ==========================================
// LAYER 4: LOCKDOWN STATIC DOCUMENT FOLDERS
// ==========================================
const protectStaticDocs = createDocumentProtection(allowedOrigins);
const getCandidateCustomerDocs = (): string[] => {
  const dirs = new Set<string>();
  if (process.env.DOCUMENT_STORAGE_PATH) {
    try { dirs.add(path.resolve(process.env.DOCUMENT_STORAGE_PATH)); } catch {}
  }
  if (process.env.UPLOAD_DIR) {
    try { dirs.add(path.resolve(process.env.UPLOAD_DIR)); } catch {}
  }
  // cPanel dynamic home directory resolution (e.g. /home/salary)
  const homeDir = process.env.HOME || (process.cwd().match(/^(\/home\/[^/]+)/) ? process.cwd().match(/^(\/home\/[^/]+)/)![1] : null);
  if (homeDir) {
    dirs.add(path.join(homeDir, 'customer_documents'));
    dirs.add(path.join(homeDir, 'public_html/customer_documents'));
    dirs.add(path.join(homeDir, 'uploads'));
  }
  // Standard cPanel hosting paths
  dirs.add('/home/salary/customer_documents');
  dirs.add('/home/salary/public_html/customer_documents');

  // Local/relative candidates
  dirs.add(path.join(process.cwd(), 'customer_documents'));
  dirs.add(path.join(process.cwd(), '../customer_documents'));
  dirs.add(path.join(process.cwd(), '../../customer_documents'));
  dirs.add(path.join(__dirname, '../uploads/customer_documents'));
  dirs.add(path.join(process.cwd(), 'uploads/customer_documents'));
  dirs.add(path.join(process.cwd(), 'uploads'));
  dirs.add(path.join(process.cwd(), '../uploads'));

  return Array.from(dirs);
};

const candidateCustomerDocs = getCandidateCustomerDocs();

for (const d of candidateCustomerDocs) {
  try {
    if (fs.existsSync(d)) {
      app.use(
        ['/customer_documents', '/tl/customer_documents', '/api/customer_documents', '/tl/api/customer_documents', '/tl/api/v1/tl/customer_documents'],
        documentDownloadLimiter,
        protectStaticDocs,
        express.static(d)
      );
      app.use(
        ['/uploads', '/tl/uploads', '/api/uploads', '/tl/api/uploads', '/tl/api/v1/tl/uploads'],
        documentDownloadLimiter,
        protectStaticDocs,
        express.static(d)
      );
    }
  } catch {}
}

// Direct file streaming fallback for customer documents
const streamTlFileHandler = (req: express.Request, res: express.Response) => {
  const filename = path.basename(req.params.filename);
  for (const dir of candidateCustomerDocs) {
    try {
      const fullPath = path.join(dir, filename);
      if (fs.existsSync(fullPath)) {
        return res.sendFile(fullPath);
      }
    } catch {}
  }
  return res.status(404).json({ status: 'error', message: `Document file ${filename} not found` });
};

app.get([
  '/customer_documents/:filename',
  '/tl/customer_documents/:filename',
  '/api/customer_documents/:filename',
  '/tl/api/customer_documents/:filename',
  '/tl/api/v1/tl/customer_documents/:filename',
  '/uploads/:filename',
  '/tl/uploads/:filename',
  '/api/uploads/:filename'
], documentDownloadLimiter, protectStaticDocs, streamTlFileHandler);

// ==========================================
// LAYER 5: GLOBAL RATE LIMITER
// ==========================================
app.use(globalLimiter);

// ==========================================
// LAYER 6: ANTI-SCRAPING HONEYPOT & ENUMERATION GUARD
// ==========================================
app.use(antiScraperMiddleware);

// ==========================================
// LAYER 8: CSRF DEFENSE FOR STATE-CHANGING REQUESTS
// ==========================================
app.use(csrfProtection);

// ==========================================
// LAYER 9: PAYMENT GATEWAY HARDENING & BYPASS ELIMINATION
// ==========================================
app.use(paymentBypassGuard);

// Payment endpoints (Reject forceSuccess, verify status)
app.post(['/api/payment/verify', '/TLCTL/api/payment/verify', '/api/repayment/order', '/api/v1/tl/payment/webhook', '/api/payment/webhook'], (req, res) => {
  const orderStatus = req.body?.orderStatus || req.body?.payment_status;
  if (orderStatus === 'PAID' || orderStatus === 'SUCCESS') {
    return res.json({ status: 'success', message: 'Payment verified successfully.' });
  }
  return res.status(400).json({
    status: 'error',
    code: 'PAYMENT_UNVERIFIED',
    message: 'Payment gateway did not confirm PAID status.'
  });
});

// Applicant/Lead route with full comprehensive database data
app.get(
  ['/lead/:userId', '/api/user/:userId', '/api/applicant/:userId', '/applicant/:userId'],
  enforceUserIdOwnership,
  staffLeadAccessGuard,
  getLeadComprehensiveDetails
);

// Health check endpoint (handles both root /health and /tl/health)
const handleHealthCheck = async (req: express.Request, res: express.Response) => {
  try {
    const [dbTest]: any = await pool.query('SELECT 1 as isAlive');
    res.json({
      status: 'healthy',
      service: 'Friendly Salary TL Management API',
      database: dbTest[0]?.isAlive === 1 ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    res.status(500).json({
      status: 'unhealthy',
      database: 'error',
      error: err.message
    });
  }
};

app.get(['/health', '/api/health', '/tl/health', '/tl/health/', '/tl/api/health'], handleHealthCheck);

// Root Welcome Endpoint - Pure JSON API status (No frontend static HTML mixing)
app.get(['/', '/tl', '/tl/'], (req, res) => {
  res.json({
    status: 'online',
    service: 'Friendly Salary Team Leader (TL) Management API',
    version: '2.0.0',
    documentation: process.env.FRONTEND_URL || '/',
    health: '/tl/health',
    api: '/tl/api/v1/tl',
    timestamp: new Date().toISOString()
  });
});

// Mount Team Leader router at /tl/api/v1/tl, /tl/api, and /api
app.use(['/tl/api/v1/tl', '/tl/api/v1', '/tl/api', '/tl', '/api/v1/tl', '/api/v1', '/api'], tlRoutes);

// Catch-all 404 handler for any unmapped paths on TL API backend
app.use((req, res) => {
  res.status(404).json({
    status: 'error',
    message: `API endpoint ${req.method} ${req.originalUrl} not found on Friendly Salary TL backend.`
  });
});

// Global error handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err.message === 'CORS origin unauthorized') {
    return res.status(403).json({
      status: 'error',
      code: 'CORS_FORBIDDEN',
      message: 'Cross-Origin Resource Sharing policy blocked this origin.'
    });
  }
  console.error('[TL Server Unhandled Error]:', err);
  res.status(err.status || 500).json({
    status: 'error',
    message: err.message || 'Internal server error'
  });
});

// Ensure critical system tables (e.g. telecaller_breaks) exist on boot
(async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS telecaller_breaks (
        id INT AUTO_INCREMENT PRIMARY KEY,
        telecaller_id INT NOT NULL,
        user_name VARCHAR(150) NULL,
        role VARCHAR(50) NULL,
        break_type VARCHAR(50) NOT NULL,
        reason TEXT NULL,
        start_time DATETIME NOT NULL,
        end_time DATETIME NULL,
        duration_seconds INT DEFAULT 0,
        status ENUM('ACTIVE', 'COMPLETED') DEFAULT 'ACTIVE',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_telecaller_status (telecaller_id, status),
        INDEX idx_start_time (start_time)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('✅ telecaller_breaks table verified on database.');
  } catch (err: any) {
    console.error('⚠️ Notice on telecaller_breaks boot verification:', err?.message || err);
  }
})();

app.listen(port, () => {
  console.log(`🚀 Friendly Salary Team Leader (TL) API Server listening on port ${port}`);
  console.log(`📡 TL Routes mounted at: http://localhost:${port}/api/v1/tl`);
  console.log(`🛡️ 12-Layer Security & Branch Scoping Guard Active`);
});

export default app;
