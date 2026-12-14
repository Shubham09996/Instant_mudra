const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from all possible locations
dotenv.config({ path: path.resolve(__dirname, '.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'server/.env') });
dotenv.config();

const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const compression = require('compression');
const { apiCacheMiddleware, invalidateCacheMiddleware } = require('./middleware/cacheMiddleware');

const { checkConnection } = require('./config/db');
const routes = require('./routes');

const app = express();
const port = process.env.PORT || 5000;

// 1. Universal CORS & Preflight OPTIONS Handler (Executes FIRST before any routing or body parsing)
app.use((req, res, next) => {
  const rawOrigin = req.headers.origin;
  let origin = rawOrigin;
  if (!origin && req.headers.referer) {
    try {
      origin = new URL(req.headers.referer).origin;
    } catch (e) {
      origin = null;
    }
  }
  if (!origin) {
    origin = (process.env.FRONTEND_URL || 'https://instantmudra-client.vercel.app');
  }

  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, PATCH, HEAD');
  const reqHeaders = req.headers['access-control-request-headers'];
  if (reqHeaders) {
    res.setHeader('Access-Control-Allow-Headers', reqHeaders);
  } else {
    res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, Cookie, X-API-KEY, Cache-Control, Pragma, Expires, X-Client-Version, X-Custom-Header, Accept-Language, Accept-Encoding');
  }
  res.setHeader('Access-Control-Expose-Headers', 'Set-Cookie, Authorization, Content-Disposition, X-Suggested-Filename');
  res.setHeader('Vary', 'Origin');

  // Immediately respond to preflight OPTIONS requests with 204 No Content
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});

// 2. Standard CORS middleware (reflects incoming origin, never wildcard *)
app.use(cors({
  origin: (origin, callback) => {
    callback(null, origin || (process.env.FRONTEND_URL || 'https://instantmudra-client.vercel.app'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH', 'HEAD'],
  allowedHeaders: ['Origin', 'X-Requested-With', 'Content-Type', 'Accept', 'Authorization', 'Cookie', 'X-API-KEY', 'Cache-Control', 'Pragma', 'Expires', 'X-Client-Version', 'X-Custom-Header', 'Accept-Language', 'Accept-Encoding'],
  exposedHeaders: ['Set-Cookie', 'Authorization', 'Content-Disposition', 'X-Suggested-Filename', 'X-Cache'],
}));

// Gzip / Deflate Compression Middleware (reduces JSON payload size by 70-90%)
app.use(compression({ threshold: 1024, level: 6 }));

// 3. Normalize /ACC, /acc, and duplicate /api/api prefixes
app.use((req, res, next) => {
  let currentPath = req.url;
  const originalHeader = req.headers['x-original-url'] || req.headers['x-rewrite-url'] || req.headers['x-forwarded-uri'] || req.originalUrl;
  if ((currentPath === '/index.js' || currentPath === 'index.js' || currentPath === '/app.js' || currentPath === 'app.js' || currentPath === '') && originalHeader) {
    currentPath = originalHeader;
  }
  if (/^\/ACC(\/|$|\?)/i.test(currentPath)) {
    currentPath = currentPath.replace(/^\/ACC/i, '') || '/';
    if (currentPath.startsWith('?')) currentPath = '/' + currentPath;
  } else if (/^\/acc(\/|$|\?)/i.test(currentPath)) {
    currentPath = currentPath.replace(/^\/acc/i, '') || '/';
    if (currentPath.startsWith('?')) currentPath = '/' + currentPath;
  }

  // Defensively collapse any accidental double /api/api prefix
  while (/^\/api\/api(\/|$|\?)/i.test(currentPath)) {
    currentPath = currentPath.replace(/^\/api\/api/i, '/api') || '/';
    if (currentPath.startsWith('?')) currentPath = '/' + currentPath;
  }

  req.url = currentPath;
  next();
});

// Cache Invalidation on Mutations
app.use(invalidateCacheMiddleware(['/dashboard', '/staff', '/leads', '/loans', '/disbursals', '/statements', '/repayments']));

// High-Speed In-Memory Cache for GET API requests
app.use('/api', apiCacheMiddleware(15, 'acc_api'));
app.use('/ACC/api', apiCacheMiddleware(15, 'acc_api'));
app.use('/acc/api', apiCacheMiddleware(15, 'acc_api'));

// 4. Force No-Cache on all API dynamic responses (prevents cPanel / browser stale caching)
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  next();
});

app.use(morgan('dev'));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Static uploads directory (for payment proof receipts and documents)
const uploadsDir = path.resolve(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));
app.use('/ACC/uploads', express.static(uploadsDir));
app.use('/acc/uploads', express.static(uploadsDir));

// Direct mounts for customer documents stored on cPanel home directory (outside public_html)
const customerDocDirs = [
  '/home/salary/customer_documents',
  process.env.CUSTOMER_DOCUMENTS_PATH ? path.resolve(process.env.CUSTOMER_DOCUMENTS_PATH) : null,
  '/home/salary/customer_repayments',
  process.env.CUSTOMER_REPAYMENTS_PATH ? path.resolve(process.env.CUSTOMER_REPAYMENTS_PATH) : null,
  '/home/friendlysalary/customer_documents',
  '/home/fundlelo/customer_documents',
  '/home/u604739185/customer_documents',
  path.resolve(__dirname, '../../../../customer_documents'),
  path.resolve(__dirname, '../../../customer_documents'),
  path.resolve(__dirname, '../../customer_documents'),
  path.resolve(__dirname, '../customer_documents'),
  path.resolve(process.cwd(), '../../../../customer_documents'),
  path.resolve(process.cwd(), '../../../customer_documents'),
  path.resolve(process.cwd(), '../../customer_documents'),
  path.resolve(process.cwd(), '../customer_documents'),
  path.resolve(process.cwd(), 'customer_documents'),
  '/home/salary/public_html/customer_documents',
  '/home/salary/public_html/instantmudra.net/customer_documents',
  '/home/salary/public_html/instantmudra.net/account/customer_documents',
].filter(Boolean);

for (const dir of customerDocDirs) {
  try {
    if (fs.existsSync(dir)) {
      app.use('/customer_documents', express.static(dir));
      app.use('/account/customer_documents', express.static(dir));
      app.use('/ACC/customer_documents', express.static(dir));
      app.use('/acc/customer_documents', express.static(dir));
    }
  } catch (e) {}
}

const commonCustomerSubdirs = ['video_kyc', 'kyc', 'videos', '1', 'documents', 'uploads'];

app.use((req, res, next) => {
  if (
    req.path.startsWith('/customer_documents/') ||
    req.path.startsWith('/account/customer_documents/') ||
    req.path.startsWith('/ACC/customer_documents/') ||
    req.path.startsWith('/acc/customer_documents/')
  ) {
    const filename = path.basename(req.path);
    if (filename) {
      for (const dir of customerDocDirs) {
        // Direct root match
        const full = path.join(dir, filename);
        if (fs.existsSync(full)) {
          return res.sendFile(full);
        }
        // Subdirectory check (video_kyc, kyc, etc.)
        for (const sub of commonCustomerSubdirs) {
          const subFull = path.join(dir, sub, filename);
          if (fs.existsSync(subFull)) {
            return res.sendFile(subFull);
          }
        }
      }
    }
  }
  next();
});


// Direct mounts for customer repayments stored on cPanel home directory (outside public_html)
const customerRepaymentDirs = [
  '/home/salary/customer_repayments',
  '/home/salary/public_html/customer_repayments',
  process.env.CUSTOMER_REPAYMENTS_PATH ? path.resolve(process.env.CUSTOMER_REPAYMENTS_PATH) : null,
  '/home/friendlysalary/customer_repayments',
  '/home/friendlysalary/public_html/customer_repayments',
  '/home/salary/public_html/instantmudra.net/customer_repayments',
  '/home/salary/public_html/instantmudra.net/account/customer_repayments',
  path.resolve(__dirname, '../../../../customer_repayments'),
  path.resolve(__dirname, '../../../customer_repayments'),
  path.resolve(__dirname, '../../customer_repayments'),
  path.resolve(__dirname, '../customer_repayments'),
  path.resolve(process.cwd(), '../../../../customer_repayments'),
  path.resolve(process.cwd(), '../../../customer_repayments'),
  path.resolve(process.cwd(), '../../customer_repayments'),
  path.resolve(process.cwd(), '../customer_repayments'),
  path.resolve(process.cwd(), 'customer_repayments'),
].filter(Boolean);

for (const dir of customerRepaymentDirs) {
  try {
    if (fs.existsSync(dir)) {
      app.use('/customer_repayments', express.static(dir));
      app.use('/account/customer_repayments', express.static(dir));
      app.use('/ACC/customer_repayments', express.static(dir));
      app.use('/acc/customer_repayments', express.static(dir));
    }
  } catch (e) {}
}

app.use((req, res, next) => {
  if (
    req.path.startsWith('/customer_repayments/') ||
    req.path.startsWith('/account/customer_repayments/') ||
    req.path.startsWith('/ACC/customer_repayments/') ||
    req.path.startsWith('/acc/customer_repayments/')
  ) {
    const filename = path.basename(req.path);
    if (filename) {
      const parts = req.path.split('/').filter(Boolean);
      const userFolder = parts.length >= 2 ? parts[parts.length - 2] : null;

      for (const dir of customerRepaymentDirs) {
        if (!fs.existsSync(dir)) continue;

        // Check inside user folder (e.g. /home/salary/customer_repayments/559/file.png)
        if (userFolder && /^\d+$/.test(userFolder)) {
          const userFull = path.join(dir, userFolder, filename);
          if (fs.existsSync(userFull) && fs.statSync(userFull).isFile()) {
            return res.sendFile(userFull);
          }
        }

        // Direct root match
        const full = path.join(dir, filename);
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
          return res.sendFile(full);
        }

        // Subdirectory check
        try {
          const subdirs = fs.readdirSync(dir);
          for (const sub of subdirs) {
            const subFull = path.join(dir, sub, filename);
            if (fs.existsSync(subFull) && fs.statSync(subFull).isFile()) {
              return res.sendFile(subFull);
            }
          }
        } catch (e) {}
      }
    }
  }
  next();
});

// Direct fallback mounts for repayment proof document viewing and downloading
const statementController = require('./controllers/statementController');
app.get('/api/statements/repayment-proof-file', statementController.serveRepaymentProofFile);
app.get('/account/api/statements/repayment-proof-file', statementController.serveRepaymentProofFile);
app.get('/account/statements/repayment-proof-file', statementController.serveRepaymentProofFile);
app.get('/api/api/statements/repayment-proof-file', statementController.serveRepaymentProofFile);
app.get('/statements/repayment-proof-file', statementController.serveRepaymentProofFile);
app.get('/ACC/api/statements/repayment-proof-file', statementController.serveRepaymentProofFile);

// 5. Mount API Routes (standard /api and fallbacks)
app.use('/account/api', routes);
app.use('/account', routes);
app.use('/api', routes);
app.use('/ACC/api', routes);
app.use('/ACC', routes);
app.use('/acc/api', routes);
app.use('/acc', routes);
app.use('/', routes);

// 6. Welcome & Health Check Endpoints (Compatible with cPanel Node.js Selector Availability Check)
const welcomeHandler = (req, res) => {
  const accept = req.headers.accept || '';
  const isApiUrl = req.path === '/api' || req.path === '/ACC/api' || req.path === '/acc/api';
  const explicitlyWantsJson = req.xhr || req.query.format === 'json' || (accept.includes('application/json') && !accept.includes('text/html'));

  if (isApiUrl || explicitlyWantsJson) {
    return res.status(200).json({
      status: 'success',
      service: 'Instant Mudra Accounting API',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      health: '/api/health',
      message: 'Backend server is running successfully on cPanel',
    });
  }

  // cPanel CloudLinux Node.js Availability Check expects text/html; charset=UTF-8
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Instant Mudra Accounting API - Active</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 16px; padding: 32px; max-width: 520px; width: 100%; box-shadow: 0 20px 40px rgba(0,0,0,0.4); text-align: center; }
    .badge { display: inline-flex; align-items: center; gap: 6px; background: rgba(16, 185, 129, 0.15); color: #34d399; padding: 6px 14px; border-radius: 9999px; font-size: 13px; font-weight: 600; margin-bottom: 20px; border: 1px solid rgba(52, 211, 153, 0.3); }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; display: inline-block; box-shadow: 0 0 8px #10b981; }
    h1 { margin: 0 0 8px 0; font-size: 24px; color: #ffffff; }
    p { color: #94a3b8; font-size: 14px; line-height: 1.5; margin: 0 0 24px 0; }
    .links { display: flex; flex-direction: column; gap: 10px; }
    a { display: block; background: #0f172a; border: 1px solid #334155; color: #38bdf8; text-decoration: none; padding: 12px 16px; border-radius: 10px; font-size: 13px; font-family: monospace; transition: all 0.2s; }
    a:hover { background: #334155; border-color: #38bdf8; color: #ffffff; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge"><span class="dot"></span> 200 OK · ACTIVE</div>
    <h1>Instant Mudra Accounting API</h1>
    <p>Node.js backend service is online, healthy, and operational on cPanel.</p>
    <div class="links">
      <a href="/api/health">GET /api/health (System Health)</a>
      <a href="/api/documents">GET /api/documents</a>
      <a href="/api/disbursals">GET /api/disbursals</a>
      <a href="https://instantmudra-client.vercel.app" target="_blank">Open Accounting Panel UI &rarr;</a>
    </div>
  </div>
</body>
</html>`;

  res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
  return res.end(html);
};

app.get(['/', '/account', '/ACC', '/acc', '/api', '/ACC/api', '/account/api'], welcomeHandler);

app.get(['/api/health', '/health', '/account/api/health', '/account/health', '/ACC/api/health', '/ACC/health'], async (req, res) => {
  try {
    const isDbConnected = await checkConnection();
    res.status(200).json({
      status: 'healthy',
      service: 'Instant Mudra Accounting API',
      database: isDbConnected ? 'Connected' : 'Disconnected',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: 'Database check failed',
      error: error?.message,
    });
  }
});

// 7. 404 Route Handler
app.use((req, res) => {
  res.status(404).json({
    status: 'error',
    message: `API route not found: ${req.method} ${req.url}`,
  });
});

// 8. Global Error Handler
app.use((err, req, res, next) => {
  console.error('[ServerError]', err);
  res.status(err.status || 500).json({
    status: 'error',
    message: err.message || 'Internal Server Error',
  });
});

// 9. Startup Listener (Supports Phusion Passenger & Standalone Node)
// Must bind synchronously and immediately so Phusion Passenger hooks without delay
try {
  const server = app.listen(port, () => {
    console.log(`🚀 Instant Mudra Accounts Server is running on port ${port}`);
    console.log(`📡 Health Check: http://localhost:${port}/api/health`);
  });
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`Port ${port} in use. Handled by process manager.`);
    } else {
      console.error('Server listen error:', err);
    }
  });
} catch (e) {
  console.error('Startup listen error:', e.message);
}

// Background database health check (non-blocking)
checkConnection().then((isDbConnected) => {
  if (isDbConnected) {
    console.log('✅ Connected to live production database');
  } else {
    console.warn('⚠️ Server running without live database connection. Some endpoints may fail.');
  }
}).catch((error) => {
  console.error('Database connection error:', error?.message);
});


module.exports = app;
module.exports.default = app;
