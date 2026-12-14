// Friendly Salary Server Entry Point (cPanel / Phusion Passenger & Standalone Mode)
if (typeof(PhusionPassenger) !== 'undefined') {
  global.PhusionPassenger = PhusionPassenger;
  globalThis.PhusionPassenger = PhusionPassenger;
  try {
    PhusionPassenger.configure({ autoInstall: false });
  } catch (_) {}
}

const http = require('http');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

// 1. Global crash protection
process.on('uncaughtException', (err) => {
  console.error('[CRITICAL] Uncaught Exception:', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('[CRITICAL] Unhandled Rejection at:', promise, 'reason:', reason);
});

// 2. Explicitly load .env from the application directory
try {
  dotenv.config({ path: path.join(__dirname, '.env') });
} catch (_) {}

// 3. Ensure essential directories exist safely & Auto-heal dist from src if needed
try {
  const uploadsDir = path.join(__dirname, 'uploads');
  const customerDocsDir = path.join(__dirname, 'customer_documents');
  if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
  if (!fs.existsSync(customerDocsDir)) fs.mkdirSync(customerDocsDir, { recursive: true });

  const distDir = path.join(__dirname, 'dist');
  const srcDir = path.join(__dirname, 'src');
  if (fs.existsSync(srcDir)) {
    if (!fs.existsSync(distDir)) fs.mkdirSync(distDir, { recursive: true });
    const subfolders = ['user', 'telecaller', 'config', 'services', 'utils', 'middleware'];
    for (const sub of subfolders) {
      const srcSub = path.join(srcDir, sub);
      const distSub = path.join(distDir, sub);
      if (fs.existsSync(srcSub)) {
        if (!fs.existsSync(distSub)) fs.mkdirSync(distSub, { recursive: true });
        try {
          fs.cpSync(srcSub, distSub, { recursive: true, force: false, errorOnExist: false });
        } catch (_) {}
      }
    }
  }
} catch (healErr) {
  console.warn('[AutoHeal notice]:', healErr.message);
}

let app = null;
let appModule = null;

try {
  // 4. Load compiled Express application with candidate path fallback (absolute paths first)
  const candidateIndexPaths = [
    path.join(__dirname, 'dist', 'index.js'),
    path.join(__dirname, 'index.js'),
    path.join(__dirname, 'dist', 'dist', 'index.js'),
    './dist/index.js',
    './index.js'
  ];

  for (const p of candidateIndexPaths) {
    try {
      if (fs.existsSync(p)) {
        appModule = require(p);
        if (appModule) break;
      }
    } catch (tryErr) {
      console.warn(`[app.js candidate load warning for ${p}]:`, tryErr.message);
    }
  }

  if (!appModule) {
    appModule = require(path.join(__dirname, 'dist', 'index.js'));
  }
  app = appModule.default || appModule;
} catch (loadErr) {
  console.error('[CRITICAL] Failed to load dist/index.js:', loadErr);
  // Emergency fallback HTTP server to prevent Passenger crash screen
  app = (req, res) => {
    const origin = req.headers.origin || '*';
    res.setHeader('Access-Control-Allow-Origin', origin);
    if (origin !== '*') {
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'error',
      message: 'Server startup failed to load backend application module',
      details: loadErr.message,
      stack: loadErr.stack
    }));
  };
}

// 5. Phusion Passenger vs Standalone Server Listener
const isAlreadyStarted = app && app._friendlySalaryStarted;
const isPassenger = 
  typeof PhusionPassenger !== 'undefined' || 
  typeof global.PhusionPassenger !== 'undefined' ||
  Boolean(process.env.PASSENGER_APP_ENV) || 
  Boolean(process.env.PASSENGER_BASE_URI) || 
  process.env.PORT === 'passenger' ||
  Boolean(process.env.NODE_PATH && process.env.NODE_PATH.includes('passenger')) ||
  __dirname.includes('/home/') ||
  __dirname.includes('public_html') ||
  process.cwd().includes('public_html') ||
  process.env.USER === 'friendlysalary';

if (isPassenger) {
  if (typeof PhusionPassenger !== 'undefined') {
    try { PhusionPassenger.configure({ autoInstall: false }); } catch (_) {}
  }
  if (!isAlreadyStarted) {
    if (appModule && typeof appModule.startServer === 'function') {
      appModule.startServer('passenger');
    } else if (app && typeof app.listen === 'function') {
      app._friendlySalaryStarted = true;
      app.listen('passenger', () => {
        console.log('🚀 Friendly Salary Backend Server running in Phusion Passenger mode');
      });
    } else {
      http.createServer(app).listen('passenger');
    }
  }
} else {
  // Standalone mode
  const port = process.env.PORT || 5000;
  if (!isAlreadyStarted) {
    if (appModule && typeof appModule.startServer === 'function') {
      appModule.startServer(port);
    } else if (app && typeof app.listen === 'function') {
      app._friendlySalaryStarted = true;
      app.listen(port, () => {
        console.log(`🚀 Friendly Salary Backend Server running on port ${port}`);
      });
    }
  }
}

module.exports = app;
