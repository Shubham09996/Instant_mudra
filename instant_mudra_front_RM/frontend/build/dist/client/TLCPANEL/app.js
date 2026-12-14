// cPanel Passenger / Node.js Production Server for Telecaller CRM Dashboard
const http = require('http');
const fs = require('fs');
const path = require('path');

// Global crash protection for cPanel Passenger
process.on('uncaughtException', (err) => {
  console.error('[CRITICAL] Uncaught Exception in Telecaller Server:', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('[CRITICAL] Unhandled Rejection:', reason);
});

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.webmanifest': 'application/manifest+json'
};

const server = http.createServer((req, res) => {
  try {
    const rawUrl = req.url || '/';
    let cleanUrl = rawUrl.split('?')[0];

    // Strip base URI prefix if accessed via /telecaller or /TLCPANEL or /tlcnew
    cleanUrl = cleanUrl.replace(/^\/(?:telecaller|tlcpanel|tlcnew)/i, '');
    if (!cleanUrl || cleanUrl === '/') cleanUrl = '/index.html';

    let safePath = path.normalize(cleanUrl).replace(/^(\.\.[\/\\])+/, '');
    if (safePath === '/' || safePath === '\\' || !safePath) safePath = '/index.html';

    const filePath = path.join(PUBLIC_DIR, safePath);

    fs.stat(filePath, (err, stats) => {
      if (!err && stats.isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': contentType,
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000'
        });
        fs.createReadStream(filePath).pipe(res);
      } else {
        // Fallback to index.html for React SPA Router (Single Page Application)
        const indexPath = path.join(PUBLIC_DIR, 'index.html');
        fs.readFile(indexPath, 'utf8', (indexErr, content) => {
          if (indexErr) {
            res.writeHead(500, { 'Content-Type': 'text/plain' });
            res.end('index.html not found in application root');
          } else {
            res.writeHead(200, {
              'Content-Type': 'text/html; charset=utf-8',
              'Access-Control-Allow-Origin': '*',
              'Cache-Control': 'no-cache'
            });
            res.end(content);
          }
        });
      }
    });
  } catch (err) {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Server Error: ' + err.message);
    }
  }
});

// Support both Phusion Passenger (cPanel) and standalone Node.js
if (typeof(PhusionPassenger) !== 'undefined') {
  PhusionPassenger.configure({ autoInstall: false });
  server.listen('passenger', () => {
    console.log('🚀 Telecaller CRM Dashboard running in Phusion Passenger mode');
  });
} else {
  server.listen(PORT, () => {
    console.log(`🚀 Telecaller CRM Dashboard running on port ${PORT}`);
  });
}

module.exports = server;
