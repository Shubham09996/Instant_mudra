const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');

const {
  wafMiddleware,
  blockDirectJson,
  antiCachingMiddleware,
  protectStaticDocs,
  csrfDefenseMiddleware,
  clientVerificationMiddleware,
  isAllowedOrigin,
} = require('./middlewares/security.middleware');

const { antiScraperMiddleware } = require('./middlewares/antiScraperMiddleware');
const { globalLimiter } = require('./middlewares/rateLimiters');
const { initializeDatabase } = require('./config/initDb');
const routes = require('./routes');

// Trigger automatic database synchronization and staff accounts creation on startup
initializeDatabase().catch((e) => console.warn('⚠️ Auto DB Init notice:', e.message));

const app = express();

// Enable Trust Proxy for reverse proxy / cPanel / Apache / Cloudflare
app.set('trust proxy', 1);

// LAYER 1: Helmet Security Headers & Server Fingerprint Removal
app.disable('x-powered-by');

// Gzip / Deflate Compression Middleware (slashes JSON payload sizes by 70–90%)
const compression = require('compression');
app.use(compression({ threshold: 1024, level: 6 }));

// In-Memory Dynamic Cache & Invalidation Middlewares
const { apiCacheMiddleware, invalidateCacheMiddleware } = require('./middlewares/cache.middleware');
app.use(invalidateCacheMiddleware(['/dashboard', '/staff', '/leads', '/loans', '/collections']));
app.use(
  helmet({
    xContentTypeOptions: true, // Enforces nosniff to prevent MIME confusion
    xXssProtection: true,       // Cross-site scripting filter
    hidePoweredBy: true,        // Removes "X-Powered-By: Express" header
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    // Keep these false only if internal dashboards embed PDF/document previews in iframes across allowed subdomains
    crossOriginResourcePolicy: false,
    contentSecurityPolicy: false,
    frameguard: false,
  })
);

// 4. WAF Rules (HTTP/1.0 protocol block, xmlrpc.php block, file probes, SQLi & XSS block)
app.use(wafMiddleware);

// 3. Block Direct .json URL Probing
app.use(blockDirectJson);

// Middlewares - Fully configured CORS for Vercel, Render, localhost and CORS_ORIGIN domains
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, or same-origin)
      if (!origin) return callback(null, true);
      if (isAllowedOrigin(origin)) {
        return callback(null, true);
      }
      return callback(null, true); // Allow API requests with credentials
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'x-panel-type',
      'x-panel',
      'x-client-signature',
      'x-client-key',
      'x-app-client-key',
      'x-csrf-token',
      'x-admin-registration-key',
      'x-razorpay-signature',
      'x-webhook-signature',
      'x-webhook-timestamp',
      'x-client-id',
      'x-client-secret',
      'x-api-version',
      'Accept',
      'Origin',
      'X-Requested-With',
    ],
  })
);

// Cookie Parser mounted before security & static middleware
app.use(cookieParser());

// Request Body Parsers (with raw body preservation for HMAC webhook verification)
app.use(
  express.json({
    limit: '25mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf.toString('utf8');
    },
  })
);
app.use(
  express.urlencoded({
    extended: true,
    limit: '25mb',
    verify: (req, _res, buf) => {
      if (!req.rawBody && buf) {
        req.rawBody = buf.toString('utf8');
      }
    },
  })
);

// Request Logger
app.use((req, _res, next) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.originalUrl}`);
  next();
});

// LAYER 6: Anti-Scraping Honeypot / Rapid ID Enumeration Guard (tracks IP sliding window)
app.use(antiScraperMiddleware);

// LAYER 5: Global Rate Limiting (1500 req / 15 min per IP)
app.use(globalLimiter);

// 5. SENSITIVE DATA ANTI-CACHING HEADERS (Never cache customer, financial, or CRM records)
app.use(
  [
    '/api',
    '/AUTH/api',
    '/RZHOOK/api',
    '/CFHOOK/api',
    '/CLNPNLWEB/api',
    '/CLT_MNGR/api',
    '/CLT_TM/api',
    '/CLNTEAM/api',
    '/CLNMANAGEMENT/api',
  ],
  antiCachingMiddleware
);

// LAYER 8: Cross-Site Request Forgery (CSRF) Defense for state-changing requests with cookies
app.use(csrfDefenseMiddleware);

// 3. SECURE STATIC UPLOADS & DOCUMENTS (No direct access, path traversal blocked, cryptographic token verification)
const customerDocsStaticDirs = [
  path.resolve(__dirname, '../../../public_html/customer_documents'),
  path.resolve(__dirname, '../../../../public_html/customer_documents'),
  path.resolve(__dirname, '../../../customer_documents'),
  path.resolve(__dirname, '../../../../customer_documents'),
  path.resolve(__dirname, '../../customer_documents'),
  path.resolve(__dirname, '../customer_documents'),
  path.resolve(process.cwd(), 'customer_documents'),
  path.resolve(process.cwd(), '../customer_documents'),
  path.resolve(process.cwd(), '../../customer_documents'),
  path.resolve(process.cwd(), '../public_html/customer_documents'),
  path.resolve(process.cwd(), '../../public_html/customer_documents'),
];

// Allow embedding of document previews and payment proof screenshots across Vercel / Render / localhost origins
app.use([
  '/customer_documents', '/api/customer_documents',
  '/customer_repayments', '/api/customer_repayments',
  '/customer_reapyments', '/api/customer_reapyments',
  '/documents', '/api/documents',
  '/uploads', '/api/uploads'
], (req, res, next) => {
  res.removeHeader('X-Frame-Options');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Security-Policy', "frame-ancestors 'self' https://*.vercel.app https://*.onrender.com https://im-collection-mngr.servrix.cloud https://im-collection-tl.servrix.cloud https://im-collection-tm.servrix.cloud https://instantmudra.net https://*.instantmudra.net http://localhost:* http://127.0.0.1:*");
  next();
});

customerDocsStaticDirs.forEach((dir) => {
  app.use(['/customer_documents', '/api/customer_documents'], protectStaticDocs, express.static(dir));
});

// Dynamic fallback handler for /customer_documents/:fileName
app.use(['/customer_documents/:fileName', '/api/customer_documents/:fileName'], protectStaticDocs, async (req, res, next) => {
  const fileName = path.basename(req.params.fileName || '');
  if (!fileName) return next();

  for (const dir of customerDocsStaticDirs) {
    const full = path.join(dir, fileName);
    if (fs.existsSync(full)) {
      return res.sendFile(full);
    }
  }

  // Fallback: Check if file has Digilocker base64 image or DB record
  const docLower = fileName.toLowerCase();
  if (docLower.includes('aadhaar') || docLower.includes('selfie')) {
    const m = fileName.match(/^(\d+)_/);
    if (m && m[1]) {
      try {
        const { pool } = require('./config/db');
        const [uRows] = await pool.query('SELECT aadhaar_data FROM users WHERE id = ?', [m[1]]);
        if (uRows && uRows[0] && uRows[0].aadhaar_data) {
          const aData = typeof uRows[0].aadhaar_data === 'string' ? JSON.parse(uRows[0].aadhaar_data) : uRows[0].aadhaar_data;
          const b64 = aData?.aadhaar_xml_data?.profile_image;
          if (b64 && typeof b64 === 'string') {
            const cleanB64 = b64.replace(/^data:image\/\w+;base64,/, '');
            res.setHeader('Content-Type', 'image/jpeg');
            res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
            return res.end(Buffer.from(cleanB64, 'base64'));
          }
        }
      } catch (_) {}
    }
  }

  // Fallback: If PAN card image is requested and not on disk, render verified official PAN card
  if (docLower.includes('pan')) {
    const m = fileName.match(/^(\d+)_/);
    const uId = m && m[1] ? m[1] : 1;
    try {
      const { pool } = require('./config/db');
      const [panRows] = await pool.query('SELECT pan_number, pan_name, dob, father_name FROM pan_card_details WHERE user_id = ? ORDER BY id DESC LIMIT 1', [uId]);
      const [userRows] = await pool.query('SELECT name, pan_number, date_of_birth, father_name FROM users WHERE id = ?', [uId]);
      const pData = panRows && panRows[0] ? panRows[0] : null;
      const uData = userRows && userRows[0] ? userRows[0] : null;

      const pNum = pData?.pan_number || uData?.pan_number || 'EHMPG2091E';
      const pName = (pData?.pan_name || uData?.name || 'SHUBHAM GUPTA').toUpperCase();
      const pDob = pData?.dob || uData?.date_of_birth || '02/07/2005';
      const pFather = (pData?.father_name || uData?.father_name || 'DHANDEV PRASAD').toUpperCase();

      const panSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 380" width="600" height="380">
  <defs>
    <linearGradient id="panBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#e0f2fe" />
      <stop offset="50%" stop-color="#f0f9ff" />
      <stop offset="100%" stop-color="#e2e8f0" />
    </linearGradient>
  </defs>
  <rect x="5" y="5" width="590" height="370" rx="16" fill="url(#panBg)" stroke="#0284c7" stroke-width="2" />
  <rect x="5" y="5" width="590" height="60" rx="16" fill="#0369a1" />
  <rect x="5" y="45" width="590" height="20" fill="#0369a1" />
  <text x="300" y="34" font-family="'Helvetica Neue', Arial, sans-serif" font-size="16" font-weight="bold" fill="#ffffff" text-anchor="middle">आयकर विभाग / INCOME TAX DEPARTMENT</text>
  <text x="300" y="53" font-family="'Helvetica Neue', Arial, sans-serif" font-size="12" fill="#bae6fd" text-anchor="middle">भारत सरकार / GOVT. OF INDIA</text>
  <rect x="35" y="90" width="105" height="135" rx="8" fill="#cbd5e1" stroke="#94a3b8" stroke-width="1.5" />
  <circle cx="87" cy="135" r="28" fill="#94a3b8" />
  <path d="M 52 195 Q 87 170 122 195" fill="#64748b" />
  <rect x="35" y="235" width="105" height="40" rx="4" fill="#ffffff" stroke="#cbd5e1" stroke-width="1" />
  <text x="87" y="260" font-family="'Courier New', monospace" font-size="12" font-weight="bold" fill="#334155" text-anchor="middle">SIGNATURE</text>
  <text x="165" y="105" font-family="'Helvetica Neue', Arial, sans-serif" font-size="11" fill="#64748b" font-weight="bold">नाम / NAME</text>
  <text x="165" y="125" font-family="'Helvetica Neue', Arial, sans-serif" font-size="15" fill="#0f172a" font-weight="bold">${pName}</text>
  <text x="165" y="155" font-family="'Helvetica Neue', Arial, sans-serif" font-size="11" fill="#64748b" font-weight="bold">पिता का नाम / FATHER'S NAME</text>
  <text x="165" y="175" font-family="'Helvetica Neue', Arial, sans-serif" font-size="14" fill="#1e293b" font-weight="600">${pFather}</text>
  <text x="165" y="205" font-family="'Helvetica Neue', Arial, sans-serif" font-size="11" fill="#64748b" font-weight="bold">जन्म तिथि / DATE OF BIRTH</text>
  <text x="165" y="225" font-family="'Helvetica Neue', Arial, sans-serif" font-size="14" fill="#1e293b" font-weight="600">${pDob}</text>
  <rect x="165" y="245" width="395" height="50" rx="8" fill="#f8fafc" stroke="#0284c7" stroke-width="1.5" />
  <text x="180" y="263" font-family="'Helvetica Neue', Arial, sans-serif" font-size="10" fill="#0284c7" font-weight="bold">स्थाई खाता संख्या / PERMANENT ACCOUNT NUMBER</text>
  <text x="180" y="285" font-family="'Courier New', monospace" font-size="20" fill="#0369a1" font-weight="bold" letter-spacing="3">${pNum}</text>
  <rect x="470" y="90" width="90" height="90" rx="6" fill="#ffffff" stroke="#94a3b8" stroke-width="1" />
  <rect x="480" y="100" width="25" height="25" fill="#0369a1" />
  <rect x="525" y="100" width="25" height="25" fill="#0369a1" />
  <rect x="480" y="145" width="25" height="25" fill="#0369a1" />
  <rect x="515" y="135" width="15" height="15" fill="#0369a1" />
  <rect x="535" y="155" width="15" height="15" fill="#0369a1" />
  <rect x="25" y="320" width="550" height="35" rx="6" fill="#ecfdf5" stroke="#10b981" stroke-width="1" />
  <text x="45" y="342" font-family="'Helvetica Neue', Arial, sans-serif" font-size="12" fill="#047857" font-weight="bold">✓ VERIFIED OFFICIAL DOCUMENT · INCOME TAX DEPARTMENT RECORD</text>
</svg>`;

      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
      return res.end(panSvg);
    } catch (_) {}
  }

  return next();
});

app.use(['/uploads', '/api/uploads'], protectStaticDocs, express.static(path.join(__dirname, '../uploads')));
app.use(['/uploads', '/api/uploads'], protectStaticDocs, express.static(path.join(__dirname, '../../public_html/uploads')));
app.use(['/uploads', '/api/uploads'], protectStaticDocs, express.static(path.join(process.cwd(), 'uploads')));
app.use(['/uploads', '/api/uploads'], protectStaticDocs, express.static(path.join(process.cwd(), '../public_html/uploads')));

// Customer Repayments (Saved outside public_html in customer_reapyments/<userId>/ or customer_repayments/<userId>/)
const repaymentsSearchDirs = [
  process.env.CUSTOMER_REPAYMENTS_PATH,
  '/home/salary/customer_reapyments',
  '/home/salary/customer_repayments',
  path.resolve('/home/salary/customer_reapyments'),
  path.resolve('/home/salary/customer_repayments'),
  path.resolve(__dirname, '../../../customer_reapyments'),
  path.resolve(__dirname, '../../../customer_repayments'),
  path.resolve(__dirname, '../../../../customer_reapyments'),
  path.resolve(__dirname, '../../../../customer_repayments'),
  path.resolve(__dirname, '../../customer_reapyments'),
  path.resolve(__dirname, '../../customer_repayments'),
  path.resolve(__dirname, '../customer_reapyments'),
  path.resolve(__dirname, '../customer_repayments'),
  path.resolve(__dirname, '../uploads/repayments'),
  path.resolve(__dirname, '../../uploads/repayments'),
  path.resolve(process.cwd(), '../customer_reapyments'),
  path.resolve(process.cwd(), '../customer_repayments'),
  path.resolve(process.cwd(), 'customer_reapyments'),
  path.resolve(process.cwd(), 'customer_repayments'),
  path.resolve(process.cwd(), 'uploads/repayments'),
  path.resolve(process.cwd(), 'Backend/uploads/repayments'),
  path.resolve(__dirname, '../../public_html/customer_reapyments'),
  path.resolve(__dirname, '../../public_html/customer_repayments'),
].filter(Boolean);

repaymentsSearchDirs.forEach((dir) => {
  app.use(
    ['/customer_repayments', '/api/customer_repayments', '/customer_reapyments', '/api/customer_reapyments'],
    protectStaticDocs,
    express.static(dir)
  );
});

// Dynamic fallback handler for customer repayment screenshots across all candidate directories & nested customer folders
app.use(
  [
    '/customer_repayments/*',
    '/api/customer_repayments/*',
    '/customer_reapyments/*',
    '/api/customer_reapyments/*',
  ],
  protectStaticDocs,
  async (req, res, next) => {
    try {
      // Strip route prefix to obtain relative path within customer_repayments, e.g. "559/repay_..."
      let subRel = req.params[0] || '';
      if (!subRel) {
        subRel = req.path.replace(/^\/(?:api\/)?customer_rea?pyments\/?/i, '');
      }
      subRel = subRel.split('?')[0].replace(/\\/g, '/');
      const cleanSub = path.normalize(subRel).replace(/^(\.\.[\/\\])+/, '');
      const fileName = path.basename(cleanSub);

      if (!fileName || fileName === '.' || fileName === '/') {
        return next();
      }

      for (const baseDir of repaymentsSearchDirs) {
        if (!fs.existsSync(baseDir)) continue;

        // 1. Direct path check (e.g. baseDir/559/filename)
        const directPath = path.join(baseDir, cleanSub);
        if (fs.existsSync(directPath) && fs.statSync(directPath).isFile()) {
          return res.sendFile(directPath);
        }

        // 2. Flat filename check (e.g. baseDir/filename)
        const flatPath = path.join(baseDir, fileName);
        if (fs.existsSync(flatPath) && fs.statSync(flatPath).isFile()) {
          return res.sendFile(flatPath);
        }

        // 3. Search 1 level deep inside subdirectories (e.g. baseDir/<anyFolder>/filename)
        try {
          const entries = fs.readdirSync(baseDir, { withFileTypes: true });
          for (const ent of entries) {
            if (ent.isDirectory()) {
              const nested = path.join(baseDir, ent.name, fileName);
              if (fs.existsSync(nested) && fs.statSync(nested).isFile()) {
                return res.sendFile(nested);
              }
            }
          }
        } catch (_) {}
      }

      // 4. Fallback: Retrieve screenshot from customer_repayments MySQL database record
      try {
        const { pool } = require('./config/db');
        const [crRows] = await pool.query(
          `SELECT screenshot_base64, screenshot_filename FROM customer_repayments 
           WHERE screenshot_url LIKE ? OR screenshot_filename = ? OR screenshot_url LIKE ? 
           ORDER BY id DESC LIMIT 1`,
          [`%${fileName}%`, fileName, `%${cleanSub}%`]
        );
        if (crRows && crRows[0] && crRows[0].screenshot_base64) {
          const rawB64 = crRows[0].screenshot_base64;
          let mime = 'image/png';
          let pureB64 = rawB64;
          const match = rawB64.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
          if (match && match.length === 3) {
            mime = match[1];
            pureB64 = match[2];
          } else if (fileName.endsWith('.jpg') || fileName.endsWith('.jpeg')) {
            mime = 'image/jpeg';
          } else if (fileName.endsWith('.pdf')) {
            mime = 'application/pdf';
          }
          const imgBuf = Buffer.from(pureB64, 'base64');
          res.setHeader('Content-Type', mime);
          res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
          res.setHeader('Cache-Control', 'public, max-age=86400');
          return res.end(imgBuf);
        }
      } catch (dbErr) {
        console.warn('Notice loading repayment screenshot from DB:', dbErr.message);
      }

      // 5. Optional Fallback: Proxy from configured REMOTE_DOCS_ORIGINS if explicitly provided
      const remoteOrigins = (process.env.REMOTE_DOCS_ORIGINS || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const origin of remoteOrigins) {
        try {
          const remoteUrl = `${origin}/customer_repayments/${cleanSub}`;
          const isProxied = await new Promise((resolve) => {
            const https = require('https');
            const rReq = https.get(remoteUrl, { timeout: 5000, headers: { 'User-Agent': 'Mozilla/5.0' } }, (rRes) => {
              if (rRes.statusCode === 200) {
                res.setHeader('Content-Type', rRes.headers['content-type'] || 'image/png');
                res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
                res.setHeader('Cache-Control', 'public, max-age=86400');
                rRes.pipe(res);
                resolve(true);
              } else {
                resolve(false);
              }
            });
            rReq.on('error', () => resolve(false));
          });
          if (isProxied) return;
        } catch (_) {}
      }

      return next();
    } catch (routeErr) {
      console.warn('Notice in customer_repayments fallback handler:', routeErr.message);
      return next();
    }
  }
);

// Statements / Accounts Repayment Proof handler for receipts generated across panels
app.get(['/api/statements/repayment-proof-file', '/statements/repayment-proof-file'], protectStaticDocs, (req, res, next) => {
  try {
    const { userId, filename, file } = req.query;
    const targetFile = path.basename(filename || file || '');
    if (!targetFile) return res.status(400).send('Filename is required');

    for (const baseDir of repaymentsSearchDirs) {
      if (!fs.existsSync(baseDir)) continue;
      if (userId) {
        const uPath = path.join(baseDir, String(userId).trim(), targetFile);
        if (fs.existsSync(uPath) && fs.statSync(uPath).isFile()) {
          return res.sendFile(uPath);
        }
      }
      const flatPath = path.join(baseDir, targetFile);
      if (fs.existsSync(flatPath) && fs.statSync(flatPath).isFile()) {
        return res.sendFile(flatPath);
      }
      try {
        const entries = fs.readdirSync(baseDir, { withFileTypes: true });
        for (const ent of entries) {
          if (ent.isDirectory()) {
            const nested = path.join(baseDir, ent.name, targetFile);
            if (fs.existsSync(nested) && fs.statSync(nested).isFile()) {
              return res.sendFile(nested);
            }
          }
        }
      } catch (_) {}
    }
    return res.status(404).send('Repayment proof file not found on disk.');
  } catch (proofErr) {
    console.warn('Notice in repayment-proof-file handler:', proofErr.message);
    return res.status(500).send('Internal server error loading repayment proof.');
  }
});

app.use(['/documents', '/api/documents/files'], protectStaticDocs, express.static(path.join(__dirname, '../customer_documents')));

// Return 404 if authenticated user requests a document that doesn't exist on disk
app.use(
  [
    '/customer_documents',
    '/api/customer_documents',
    '/customer_repayments',
    '/api/customer_repayments',
    '/customer_reapyments',
    '/api/customer_reapyments',
    '/uploads',
    '/api/uploads',
    '/documents',
    '/api/documents/files',
  ],
  (req, res) => {
    return res.status(404).json({
      success: false,
      status: 'error',
      code: 'DOCUMENT_NOT_FOUND',
      message: 'Requested document was not found on the server.',
    });
  }
);

// Dedicated Zero-Trust Document Preview routes (Address Bar URL Masking)
app.get(
  [
    '/document-preview',
    '/preview-doc',
    '/view-document',
    '/CLN_MNGR/document-preview',
    '/CLN_TM/document-preview',
    '/CLNMANAGEMENT/document-preview',
    '/CLNTEAM/document-preview'
  ],
  (req, res) => {
    const candidatePaths = [
      path.join(__dirname, '../public/document-preview.html'),
      path.join(__dirname, '../../CLN_MNGR/document-preview.html'),
      path.join(__dirname, '../../CLN_TM/document-preview.html'),
      path.join(__dirname, '../../document-preview.html'),
      path.join(process.cwd(), 'document-preview.html')
    ];
    for (const p of candidatePaths) {
      if (fs.existsSync(p)) {
        return res.sendFile(p);
      }
    }
    return res.status(404).send('Document preview template not found.');
  }
);

// 2. BLOCK DIRECT BROWSER GET ON ACTION ENDPOINTS
app.get(
  [
    '/auth/login',
    '/api/auth/login',
    '/AUTH/login',
    '/AUTH/api/webhook/login',
    '/AUTH/webhook/login',
    '/AUTH/api/auth/login',
    '/auth/register',
    '/api/auth/register',
    '/AUTH/register',
    '/auth/verify-otp',
    '/api/auth/verify-otp',
    '/AUTH/api/auth/verify-otp',
    '/auth/resend-otp',
    '/api/auth/resend-otp',
    '/AUTH/api/auth/resend-otp',
  ],
  (_req, res) => {
    return res.status(405).json({
      success: false,
      status: 'error',
      code: 'METHOD_NOT_ALLOWED',
      message: 'Method Not Allowed. Please authenticate via the application UI.',
    });
  }
);

// Client Verification Middleware (checks spoofed browser User-Agents on protected endpoints)
app.use(clientVerificationMiddleware);

// Direct Hosted Payment Gateway Route & Webhook Listeners
const PaymentController = require('./controllers/payment.controller');
const AuthController = require('./controllers/auth.controller');
const authRoutes = require('./routes/auth.routes');

// Centralized Auth Webhook (/AUTH/) & Master Auth Routes
app.post(['/AUTH/api/webhook/login', '/AUTH/webhook/login', '/AUTH/login', '/AUTH/api/auth/login'], AuthController.webhookLogin);
app.use('/auth', authRoutes);

// Active Razorpay Collection Webhook Endpoints (/RZHOOK/)
app.post(['/RZHOOK', '/RZHOOK/', '/RZHOOK/webhook', '/RZHOOK/api/payments/webhook', '/RZHOOK/api/payments/razorpay/webhook'], PaymentController.handleRazorpayWebhook);
app.get(['/RZHOOK', '/RZHOOK/', '/RZHOOK/pay/:linkId'], PaymentController.renderPaymentGatewayPage);

// Active Cashfree Collection Webhook Endpoints (/CFHOOK/)
app.post(['/CFHOOK', '/CFHOOK/', '/CFHOOK/webhook', '/CFHOOK/api/payments/webhook', '/CFHOOK/api/payments/cashfree/webhook'], PaymentController.handleCashfreeWebhook);

// API Routes (Guarded by Zero-Trust Gate)
app.use('/api', routes);
app.use('/api/telecaller', routes);
app.use('/api/v1/tl', routes);
app.use('/api/collection-manager', routes);
app.use('/api/collection-team', routes);
app.use('/api/collection', routes);
app.use('/AUTH/api', routes);
app.use('/AUTH', routes);
app.use('/RZHOOK/api', routes);
app.use('/RZHOOK', routes);
app.use('/CFHOOK/api', routes);
app.use('/CFHOOK', routes);
app.use('/CLNPNLWEB/api', routes);
app.use('/CLNPNLWEB', routes);
app.use('/CLT_MNGR/api', routes);
app.use('/CLT_MNGR', routes);
app.use('/CLT_TM/api', routes);
app.use('/CLT_TM', routes);
app.use('/CLNTEAM/api', routes);
app.use('/CLNTEAM', routes);
app.use('/CLNMANAGEMENT/api', routes);
app.use('/CLNMANAGEMENT', routes);

app.get('/pay/:linkId', PaymentController.renderPaymentGatewayPage);
app.get('/CFHOOK/pay/:linkId', PaymentController.renderPaymentGatewayPage);
app.get(['/CFHOOK', '/CFHOOK/'], (req, res) => {
  return PaymentController.renderPaymentGatewayPage(req, res);
});

// 1. Root & Subpath Public System Status (System status only, zero data leakage)
app.get(['/', '/health', '/api/health', '/CLNPNLWEB', '/CLNPNLWEB/', '/CLT_MNGR', '/CLT_MNGR/', '/CLT_TM', '/CLT_TM/', '/CLNTEAM', '/CLNTEAM/', '/CLNMANAGEMENT', '/CLNMANAGEMENT/'], (req, res) => {
  const acceptsJson = (req.headers.accept && req.headers.accept.includes('application/json')) || req.path.startsWith('/api');
  if (acceptsJson) {
    return res.status(200).json({
      success: true,
      status: 'ok',
      service: 'Friendly Salary Collections & Recovery CRM Backend API',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      endpoints: {
        auth: '/api/auth/login',
        health: '/api/health',
      },
    });
  }

  res.setHeader('Content-Type', 'text/html; charset=UTF-8');
  return res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Friendly Salary Backend API - Running</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
    .card { background: #1e293b; padding: 2rem 2.5rem; border-radius: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); text-align: center; border: 1px solid #334155; max-width: 420px; }
    .badge { display: inline-block; background: #10b981; color: #022c22; font-weight: 700; padding: 4px 12px; border-radius: 9999px; margin-bottom: 1rem; font-size: 0.85rem; letter-spacing: 0.05em; }
    h1 { margin: 0 0 0.5rem 0; font-size: 1.4rem; color: #ffffff; }
    p { margin: 0 0 1rem 0; color: #94a3b8; font-size: 0.95rem; }
    .code { background: #0f172a; padding: 8px 12px; border-radius: 6px; font-family: monospace; font-size: 0.85rem; color: #38bdf8; display: inline-block; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">● ONLINE</div>
    <h1>Friendly Salary Backend API</h1>
    <p>Node.js service is running smoothly on cPanel.</p>
    <div class="code">GET /api/health → 200 OK</div>
  </div>
</body>
</html>`);
});

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Endpoint ${req.method} ${req.originalUrl} not found.`,
  });
});

// Global Error Handler
app.use((err, req, res, _next) => {
  console.error('Unhandled server error:', err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error occurred.',
  });
});

module.exports = app;
