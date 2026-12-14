const fs = require('fs');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const compression = require('compression');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const { checkConnection } = require('./config/db');
const routes = require('./routes');
const errorHandler = require('./middleware/errorHandler');
const { apiCacheMiddleware, invalidateCacheMiddleware } = require('./middleware/cacheMiddleware');

const app = express();
const PORT = process.env.PORT || 5000;

// Helper to determine allowed origin dynamically (reflects requesting origin for credentials support)
function getDynamicOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return (process.env.FRONTEND_URL || 'https://instantmudra-client.vercel.app');
  // Allow all friendlysalary and fundlelo subdomains, panel domains, and local dev origins
  if (
    /^https?:\/\/([a-z0-9-]+\.)?(instantmudra\.net|vercel\.app|onrender\.com)(:\d+)?$/i.test(origin) ||
    /^https?:\/\/([a-z0-9-]+\.)?(vercel\.app|onrender\.com)(:\d+)?$/i.test(origin) ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
  ) {
    return origin;
  }
  return origin;
}

// 1. Explicit preflight & CORS headers middleware at the very TOP of the middleware stack
app.use((req, res, next) => {
  const origin = getDynamicOrigin(req);
  res.header('Access-Control-Allow-Origin', origin);
  res.header('Access-Control-Allow-Credentials', 'true');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, Cookie');
  res.header('Vary', 'Origin');

  // Immediately handle and return status 204 on OPTIONS preflight
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});

// 2. Standard cors() middleware with dynamic origin reflection and credentials enabled
app.use(cors({
  origin: (origin, callback) => {
    // Dynamically reflect origin to support credentials across all subdomains and localhost
    callback(null, true);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Origin', 'X-Requested-With', 'Content-Type', 'Accept', 'Authorization', 'Cookie'],
  exposedHeaders: ['Set-Cookie', 'Authorization', 'Content-Disposition', 'X-Suggested-Filename', 'X-Cache'],
  optionsSuccessStatus: 204,
}));

// Gzip / Deflate Compression Middleware (reduces JSON payload size by 70-90%)
app.use(compression({ threshold: 1024, level: 6 }));

// Cache Invalidation on Mutations
app.use(invalidateCacheMiddleware(['/dashboard', '/staff', '/leads', '/loans', '/disbursals', '/statements', '/repayments']));

// High-Speed In-Memory Cache for GET API requests
app.use('/api', apiCacheMiddleware(15, 'acc_api'));

app.use(morgan('dev'));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Static uploads directory (for payment proof receipts and documents)
const uploadsDir = path.resolve(__dirname, '../uploads');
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
        const full = path.join(dir, filename);
        if (fs.existsSync(full)) {
          return res.sendFile(full);
        }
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

// Restore original requested URL if Apache rewrote non-file path to app.js
app.use((req, res, next) => {
  let currentPath = req.headers['x-original-url'] || req.headers['x-rewrite-url'] || req.originalUrl || req.url;
  if ((req.url === '/app.js' || req.url.startsWith('/app.js/')) && currentPath && currentPath !== '/app.js') {
    req.url = currentPath;
  }
  // Defensively strip any accidental double /api/api prefix
  while (/^\/api\/api(\/|$|\?)/i.test(req.url)) {
    req.url = req.url.replace(/^\/api\/api/i, '/api') || '/';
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

// Direct fallback mounts for repayment-proof-file
const statementController = require('./controllers/statementController');
app.get('/api/statements/repayment-proof-file', statementController.serveRepaymentProofFile);
app.get('/api/api/statements/repayment-proof-file', statementController.serveRepaymentProofFile);
app.get('/statements/repayment-proof-file', statementController.serveRepaymentProofFile);
app.get('/ACC/api/statements/repayment-proof-file', statementController.serveRepaymentProofFile);

// API Base Routes (supports standard /api, cPanel /ACC/api prefixes, and root /)
app.use('/account/api', routes);
app.use('/account', routes);
app.use('/api', routes);
app.use('/ACC/api', routes);
app.use('/ACC', routes);
app.use('/acc/api', routes);
app.use('/acc', routes);
app.use('/app.js/api', routes);
app.use('/app.js', routes);
app.use('/ACC/app.js/api', routes);
app.use('/ACC/app.js', routes);
app.use('/', routes);

// Root Welcome Endpoint (compatible with cPanel availability check)
const welcomeHandler = (req, res) => {
  const acceptsJson = req.xhr || (req.headers.accept && req.headers.accept.includes('application/json')) || req.query.format === 'json';

  if (acceptsJson) {
    return res.json({
      status: 'UP',
      message: 'Instant Mudra Accounts Backend API is running smoothly on cPanel',
      version: '1.0.0',
      endpoints: {
        health: '/account/api/health',
        loans: '/account/api/loans/overview',
        disbursals: '/account/api/disbursals',
        completed: '/account/api/disbursals/completed',
        repayments: '/account/api/repayments',
        schedule: '/account/api/repayments/schedule',
        documents: '/account/api/documents',
        statements: '/account/api/statements',
        settings: '/account/api/settings',
      },
    });
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Instant Mudra Accounts API - Active</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 16px; padding: 32px; max-width: 520px; width: 100%; box-shadow: 0 20px 40px rgba(0,0,0,0.4); }
    .badge { display: inline-flex; align-items: center; gap: 6px; background: rgba(16, 185, 129, 0.15); color: #34d399; padding: 4px 12px; border-radius: 9999px; font-size: 12px; font-weight: 600; margin-bottom: 16px; border: 1px solid rgba(52, 211, 153, 0.3); }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #10b981; display: inline-block; box-shadow: 0 0 8px #10b981; }
    h1 { margin: 0 0 8px 0; font-size: 24px; color: #ffffff; }
    p { color: #94a3b8; font-size: 14px; line-height: 1.5; margin: 0 0 24px 0; }
    .links { display: flex; flex-direction: column; gap: 8px; }
    a { display: block; background: #0f172a; border: 1px solid #334155; color: #38bdf8; text-decoration: none; padding: 10px 14px; border-radius: 8px; font-size: 13px; font-family: monospace; transition: all 0.2s; }
    a:hover { background: #1e293b; border-color: #38bdf8; color: #ffffff; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge"><span class="dot"></span> 200 OK · ACTIVE</div>
    <h1>Instant Mudra Accounts Backend API</h1>
    <p>Node.js backend service is online and running successfully.</p>
    <div class="links">
      <a href="/api/health">GET /api/health (System Health)</a>
      <a href="/api/loans/overview">GET /api/loans/overview</a>
      <a href="/api/disbursals">GET /api/disbursals</a>
      <a href="https://instantmudra-client.vercel.app" target="_blank">Open Instant Mudra Account Panel UI &rarr;</a>
    </div>
  </div>
</body>
</html>`;

  res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' });
  return res.end(html);
};

app.get(['/', '/account', '/ACC', '/acc', '/api', '/account/api', '/ACC/api'], welcomeHandler);

// Error handling middleware
app.use(errorHandler);

// Server startup and database bootstrap (compatible with Phusion Passenger & standalone)
function startServer() {
  try {
    if (typeof PhusionPassenger !== 'undefined') {
      console.log('🚀 Running under Phusion Passenger on cPanel');
      app.listen('passenger');
    } else {
      const server = app.listen(PORT, () => {
        console.log(`🚀 Instant Mudra Accounts Backend running at http://localhost:${PORT}`);
        console.log(`📡 Health Check: http://localhost:${PORT}/api/health`);
      });

      server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
          console.warn(`⚠️ Port ${PORT} already in use. Retrying or running concurrently.`);
        } else {
          console.error('Server error:', err);
        }
      });
    }

    // Connect to database in the background without delaying socket readiness
    checkConnection().then(async (isDbConnected) => {
      if (isDbConnected) {
        console.log('✅ Connected to MySQL database successfully');
      } else {
        console.warn('⚠️ Server running without live database connection. Some endpoints may fail.');
      }
    }).catch(err => {
      console.warn('⚠️ Database connection check notice:', err.message);
    });

      } catch (err) {
    console.error('❌ Failed to start server listener:', err);
  }
}

startServer();

module.exports = app;
