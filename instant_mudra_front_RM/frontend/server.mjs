// Friendly Salary Server Startup
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import serverModule from './build/dist/server/server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_DIR = path.join(__dirname, 'build', 'dist', 'client');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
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
  '.wasm': 'application/wasm',
  '.lottie': 'application/zip'
};

const server = http.createServer(async (nodeReq, nodeRes) => {
  try {
    const host = nodeReq.headers.host || 'localhost:3000';
    const url = new URL(nodeReq.url, `http://${host}`);
    const pathname = decodeURIComponent(url.pathname);

    // Global referral code capture: set 30-day cookie if present in request
    const incomingRef = url.searchParams.get('ref') || url.searchParams.get('payday') || url.searchParams.get('referralCode') || url.searchParams.get('dsa') || url.searchParams.get('source_reference');
    if (incomingRef) {
      const cleanRef = incomingRef.trim();
      nodeRes.setHeader('Set-Cookie', [`friendly_salary_ref=${encodeURIComponent(cleanRef)}; Path=/; Max-Age=2592000; SameSite=Lax`]);
    }

    // 0. Handle panel routings (/TLCPANEL, /FCUPANEL, /CRDPANEL, /ACCPANEL, /TELECALLER)
    const upperPath = pathname.toUpperCase();
    if (upperPath === '/TLCPANEL' || upperPath === '/FCUPANEL' || upperPath === '/CRDPANEL' || upperPath === '/ACCPANEL' || upperPath === '/TELECALLER') {
      nodeRes.writeHead(301, { 'Location': `${pathname}/` });
      nodeRes.end();
      return;
    }

    // 0. Handle customer document upload route (/customer-upload/...) and panel routes
    const localTlcDirs = [
      path.join(CLIENT_DIR, 'telecaller'),
      path.join(CLIENT_DIR, 'TLCPANEL'),
      path.join(__dirname, 'telecaller'),
      path.join(__dirname, 'TLCPANEL'),
      path.join(__dirname, '..', 'telle-dashboard', 'Dashboard', 'dist'),
      path.join(__dirname, '..', 'telecaller')
    ];

    const STATIC_EXT_REGEX = /\.(js|mjs|css|map|png|jpg|jpeg|gif|svg|webp|woff|woff2|ttf|eot|ico|json|webmanifest|lottie)$/i;

    const serveTlcFile = (candidateFile) => {
      const ext = path.extname(candidateFile).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      nodeRes.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000'
      });
      fs.createReadStream(candidateFile).pipe(nodeRes);
      return true;
    };

    const getOrderedTlcDirs = () => {
      return localTlcDirs
        .filter((d) => fs.existsSync(d))
        .map((d) => {
          const idx = path.join(d, 'index.html');
          let mtime = -1;
          try {
            if (fs.existsSync(idx) && fs.statSync(idx).isFile()) {
              mtime = fs.statSync(idx).mtimeMs || 0;
            }
          } catch (_) {}
          return { dir: d, mtime };
        })
        .sort((a, b) => b.mtime - a.mtime)
        .map((item) => item.dir);
    };

    const serveNewestTlcIndexHtml = (rewriteForPublicCustomer = false) => {
      for (const tlcDir of getOrderedTlcDirs()) {
        const indexPath = path.join(tlcDir, 'index.html');
        if (fs.existsSync(indexPath) && fs.statSync(indexPath).isFile()) {
          let html = fs.readFileSync(indexPath, 'utf-8');
          if (rewriteForPublicCustomer) {
            html = html
              .replace(/\/telecaller\/assets\//gi, '/customer-upload-assets/')
              .replace(/\/TLCPANEL\/assets\//gi, '/customer-upload-assets/')
              .replace(/\/telecaller\/manifest\.json/gi, '/customer-upload-assets/manifest.json');
          }
          nodeRes.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
          });
          nodeRes.end(html);
          return true;
        }
      }
      return false;
    };

    const tryServeTlcAsset = (reqRel) => {
      let cleanRel = reqRel.replace(/^\/+/g, '');
      const hasAssetsSegment = cleanRel.includes('assets/');
      if (hasAssetsSegment) {
        cleanRel = cleanRel.substring(cleanRel.indexOf('assets/'));
      }
      const baseName = path.basename(cleanRel);
      const orderedDirs = getOrderedTlcDirs();

      // Pass 1: exact asset match across synced directories (newest deploy dir first)
      for (const tlcDir of orderedDirs) {
        const candidateFile = path.join(tlcDir, cleanRel);
        if (fs.existsSync(candidateFile) && fs.statSync(candidateFile).isFile()) {
          return serveTlcFile(candidateFile);
        }

        // If a nested route (e.g. /customer-upload/lead-1/manifest.json) requests a root PWA/icon file
        if (!hasAssetsSegment && baseName && baseName !== cleanRel) {
          const rootCandidate = path.join(tlcDir, baseName);
          if (fs.existsSync(rootCandidate) && fs.statSync(rootCandidate).isFile()) {
            return serveTlcFile(rootCandidate);
          }
        }
      }

      // Pass 2: compatibility fallback if stale/cached HTML requests old-hash or unhashed index-*.js|css
      if (hasAssetsSegment && /^index(?:-[a-zA-Z0-9_-]+)?\.(js|css)$/i.test(baseName)) {
        const targetExt = path.extname(baseName).toLowerCase();
        for (const tlcDir of orderedDirs) {
          const assetsDir = path.join(tlcDir, 'assets');
          if (!fs.existsSync(assetsDir)) continue;
          const matched = fs.readdirSync(assetsDir).find(f =>
            (f.startsWith('index-') || f === 'index.js' || f === 'index.css') &&
            f.toLowerCase().endsWith(targetExt)
          );
          if (matched) {
            const candidateFile = path.join(assetsDir, matched);
            nodeRes.writeHead(200, {
              'Content-Type': MIME_TYPES[targetExt] || 'application/octet-stream',
              'Cache-Control': 'no-cache, no-store, must-revalidate'
            });
            fs.createReadStream(candidateFile).pipe(nodeRes);
            return true;
          }
        }
      }

      return false;
    };

    if (pathname.startsWith('/customer-upload-assets')) {
      const assetRel = pathname.replace(/^\/customer-upload-assets\/?/i, '');
      const handled = tryServeTlcAsset(
        assetRel.includes('.') && !assetRel.includes('/') && !assetRel.startsWith('manifest') && !assetRel.startsWith('favicon') && !assetRel.startsWith('apple-touch-icon')
          ? `assets/${assetRel}`
          : assetRel
      ) || tryServeTlcAsset(`assets/${assetRel}`);
      if (!handled) {
        nodeRes.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        nodeRes.end('Asset not found');
      }
      return;
    }

    if (
      pathname.startsWith('/customer-upload') ||
      pathname.startsWith('/document-preview') ||
      pathname.startsWith('/preview-doc') ||
      pathname.startsWith('/view-document')
    ) {
      // If an asset is requested under customer-upload / document-preview path
      if (pathname.includes('/assets/') || STATIC_EXT_REGEX.test(pathname)) {
        const handled = tryServeTlcAsset(pathname);
        if (!handled) {
          nodeRes.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          nodeRes.end('Asset not found');
        }
        return;
      }

      if (serveNewestTlcIndexHtml(true)) return;
    }

    if (
      (upperPath.startsWith('/TLCPANEL/') ||
      upperPath.startsWith('/FCUPANEL/') ||
      upperPath.startsWith('/CRDPANEL/') ||
      upperPath.startsWith('/ACCPANEL/') ||
      upperPath.startsWith('/TELECALLER/')) &&
      !/^\/(?:TLCPANEL|FCUPANEL|CRDPANEL|ACCPANEL|TELECALLER)\/(?:api|customer_documents|uploads)(?:\/|$)/i.test(pathname)
    ) {
      let tlcRel = pathname.replace(/^\/(?:TLCPANEL|FCUPANEL|CRDPANEL|ACCPANEL|TELECALLER|tlcpanel|fcupanel|crdpanel|accpanel|telecaller)\/?/i, '');
      const isAssetReq = tlcRel.includes('assets/') || STATIC_EXT_REGEX.test(tlcRel);

      if (isAssetReq) {
        const handled = tryServeTlcAsset(tlcRel);
        if (!handled) {
          nodeRes.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          nodeRes.end('Asset not found: ' + tlcRel);
        }
        return;
      }

      if (serveNewestTlcIndexHtml()) return;
    }

    // 0.1 Proxy API, customer documents, and uploads to backend server
    const isLocalhost = host.includes('localhost') || host.includes('127.0.0.1');
    const BACKEND_URL = (process.env.BACKEND_URL || (isLocalhost ? 'http://localhost:5000' : 'https://instant-mudra-1.onrender.com')).replace(/\/+$/, '');
    const strippedPanelPath = pathname.replace(/^\/(?:TLCPANEL|FCUPANEL|CRDPANEL|ACCPANEL|TELECALLER)(?=\/(?:api|customer_documents|uploads)(?:\/|$))/i, '');
    if (strippedPanelPath.startsWith('/api') || strippedPanelPath.startsWith('/customer_documents') || strippedPanelPath.startsWith('/uploads')) {
      const backendBase = new URL(BACKEND_URL);
      const basePath = backendBase.pathname.replace(/\/+$/, '');
      const rawStrippedUrl = nodeReq.url.replace(/^\/(?:TLCPANEL|FCUPANEL|CRDPANEL|ACCPANEL|TELECALLER)(?=\/(?:api|customer_documents|uploads)(?:\/|$|\?))/i, '');
      const cleanReqUrl = rawStrippedUrl.startsWith('/') ? rawStrippedUrl : `/${rawStrippedUrl}`;
      const targetUrl = new URL(`${basePath}${cleanReqUrl}`, `${backendBase.protocol}//${backendBase.host}`);
      const isHttps = targetUrl.protocol === 'https:';
      const client = isHttps ? https : http;

      // Filter request headers: don't forward raw host, connection, or compressed accept-encoding (since response strips content-encoding)
      const forwardReqHeaders = {};
      for (const [k, v] of Object.entries(nodeReq.headers)) {
        const lowerK = k.toLowerCase();
        if (lowerK !== 'host' && lowerK !== 'connection' && lowerK !== 'accept-encoding') {
          forwardReqHeaders[k] = v;
        }
      }
      forwardReqHeaders['accept-encoding'] = 'identity';
      forwardReqHeaders['host'] = targetUrl.host;
      forwardReqHeaders['x-forwarded-host'] = nodeReq.headers.host || 'localhost:3000';
      forwardReqHeaders['x-forwarded-proto'] = isHttps ? 'https' : 'http';

      const proxyReq = client.request(
        targetUrl,
        {
          method: nodeReq.method,
          headers: forwardReqHeaders
        },
        (proxyRes) => {
          // Hop-by-hop headers and internal Passenger/CGI pseudo-headers that must NOT be passed to nodeRes.writeHead
          const forbiddenHeaders = new Set([
            'status',
            'connection',
            'keep-alive',
            'transfer-encoding',
            'content-encoding',
            'upgrade',
            'proxy-authenticate',
            'proxy-authorization',
            'te',
            'trailers',
            'server',
            'x-powered-by'
          ]);

          const safeHeaders = {};
          for (const [key, value] of Object.entries(proxyRes.headers)) {
            const lowerK = key.toLowerCase();
            if (!forbiddenHeaders.has(lowerK) && value !== undefined && value !== null) {
              if (typeof value === 'string') {
                const trimmed = value.trim();
                if (!trimmed) continue;
                // Deduplicate duplicate comma-separated headers (e.g., 'nosniff, nosniff')
                if (trimmed.includes(',')) {
                  const parts = trimmed.split(',').map(p => p.trim());
                  if (new Set(parts).size === 1) {
                    safeHeaders[key] = parts[0];
                    continue;
                  }
                }
                safeHeaders[key] = trimmed;
              } else {
                safeHeaders[key] = value;
              }
            }
          }

          // Ensure valid CORS headers for browser clients
          const clientOrigin = nodeReq.headers.origin || '*';
          safeHeaders['access-control-allow-origin'] = clientOrigin;
          safeHeaders['access-control-allow-credentials'] = 'true';
          safeHeaders['access-control-allow-methods'] = 'GET, POST, PUT, DELETE, PATCH, OPTIONS, HEAD';
          safeHeaders['access-control-allow-headers'] = 'Origin, X-Requested-With, Content-Type, Accept, Authorization, Cookie, x-auth-token, x-telecaller-token, x-token, friendlysalary-auth, x-user-id, *';

          try {
            nodeRes.writeHead(proxyRes.statusCode || 200, safeHeaders);
            proxyRes.pipe(nodeRes, { end: true });
          } catch (writeHeadErr) {
            console.error('[API Proxy writeHead Error]', writeHeadErr.message);
            if (!nodeRes.headersSent) {
              nodeRes.writeHead(500, { 'Content-Type': 'application/json' });
            }
            nodeRes.end(JSON.stringify({ status: 'error', message: writeHeadErr.message }));
          }
        }
      );

      proxyReq.on('error', (err) => {
        console.error('[API Proxy Error]', err.message);
        if (!nodeRes.headersSent) {
          nodeRes.writeHead(502, { 'Content-Type': 'application/json' });
        }
        nodeRes.end(JSON.stringify({ status: 'error', message: 'Backend server is unreachable at ' + BACKEND_URL, error: err.message }));
      });

      if (nodeReq.method === 'GET' || nodeReq.method === 'HEAD') {
        proxyReq.end();
      } else {
        nodeReq.pipe(proxyReq, { end: true });
      }
      return;
    }

    // 1. Try static client asset
    if (pathname.includes('fundlogo')) {
      nodeRes.writeHead(301, { 'Location': '/assets/friendly-salary-logo.png' });
      nodeRes.end();
      return;
    }

    let filePath = path.join(CLIENT_DIR, pathname);

    // Security check to avoid path traversal
    if (filePath.startsWith(CLIENT_DIR) && fs.existsSync(filePath)) {
      const stat = fs.statSync(filePath);
      if (stat.isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        nodeRes.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': stat.size,
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        });
        fs.createReadStream(filePath).pipe(nodeRes);
        return;
      }
    }

    const cleanPath = pathname.replace(/\/+$/, '') || '/';

    // 1.1 Direct static serving of pre-rendered home page
    if (cleanPath === '/' || cleanPath === '') {
      const homePath = path.join(CLIENT_DIR, 'index.html');
      if (fs.existsSync(homePath)) {
        const stat = fs.statSync(homePath);
        nodeRes.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': stat.size,
          'Cache-Control': 'no-cache, no-store, must-revalidate'
        });
        fs.createReadStream(homePath).pipe(nodeRes);
        return;
      }
    }

    // 1.2 Direct static serving of pre-rendered marketing pages (/about, /calculator, /reviews, etc.)
    const cleanRouteName = cleanPath.replace(/^\/+/, '');
    const portalRoutes = ['login', 'signin', 'apply', 'signup', 'register', 'loan-dashboard', 'user-dashboard', 'repay'];
    if (cleanRouteName && !portalRoutes.includes(cleanRouteName) && !cleanRouteName.startsWith('apply')) {
      const routeHtmlPath = path.join(CLIENT_DIR, `${cleanRouteName}.html`);
      if (fs.existsSync(routeHtmlPath) && fs.statSync(routeHtmlPath).isFile()) {
        const stat = fs.statSync(routeHtmlPath);
        nodeRes.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': stat.size,
          'Cache-Control': 'no-cache, no-store, must-revalidate'
        });
        fs.createReadStream(routeHtmlPath).pipe(nodeRes);
        return;
      }
    }

    if (cleanPath === '/login' || cleanPath === '/signin' || cleanPath === '/apply' || cleanPath === '/signup' || cleanPath === '/register' || cleanPath.startsWith('/apply') || cleanPath === '/loan-dashboard' || cleanPath === '/user-dashboard' || cleanPath === '/repay') {
      const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5">
  <title>Friendly Salary | Customer Portal & Instant Loans</title>
  <meta name="description" content="Friendly Salary Customer Portal: Apply online, complete digital e-KYC, check loan approval status and make instant repayments.">
  <meta name="keywords" content="friendly salary, loan dashboard, apply loan, instant personal loan, salary advance login, loan repayment">
  <meta name="author" content="Friendly Salary">
  <meta name="robots" content="index, follow">
  <meta name="theme-color" content="#042f2e">
  <link rel="canonical" href="${process.env.CLIENT_URL || ''}${cleanPath}">

  <!-- Favicons -->
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <link rel="icon" type="image/x-icon" href="/favicon.ico">
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
  <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">

  <!-- Open Graph / Facebook -->
  <meta property="og:site_name" content="Friendly Salary">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Friendly Salary | Customer Portal & Instant Loans">
  <meta property="og:description" content="Instant short term personal loans & salary advance from ₹10,000 to ₹2,00,000. 100% digital e-KYC and 10-minute disbursal.">
  <meta property="og:url" content="${process.env.CLIENT_URL || ''}${cleanPath}">
  <meta property="og:image" content="${process.env.CLIENT_URL || ''}/og-image.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Friendly Salary — Instant Short Term Personal Loans">

  <!-- Twitter -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:site" content="@friendlysalary">
  <meta name="twitter:title" content="Friendly Salary | Customer Portal & Instant Loans">
  <meta name="twitter:description" content="Instant short term personal loans & salary advance from ₹10,000 to ₹2,00,000. 100% digital e-KYC and 10-minute disbursal.">
  <meta name="twitter:image" content="${process.env.CLIENT_URL || ''}/og-image.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&family=Outfit:wght@400;500;600;700;800;900&family=Plus+Jakarta+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,600;1,700&family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/assets/styles-BXUek3EF.css">
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://sdk.cashfree.com/js/v3/cashfree.js"></script>
  <script>
    (function() {
      try {
        var p = new URLSearchParams(window.location.search);
        var r = p.get('ref') || p.get('payday') || p.get('referralCode') || p.get('dsa') || p.get('source_reference');
        if (r) {
          var clean = r.trim();
          localStorage.setItem('friendly_salary_referral_code', clean);
          sessionStorage.setItem('friendly_salary_referral_code', clean);
          document.cookie = 'friendly_salary_ref=' + encodeURIComponent(clean) + '; path=/; max-age=2592000; SameSite=Lax';
        } else {
          var cookieMatch = document.cookie && document.cookie.match(/(?:^|; )friendly_salary_ref=([^;]*)/);
          var saved = (cookieMatch && decodeURIComponent(cookieMatch[1])) || localStorage.getItem('friendly_salary_referral_code') || sessionStorage.getItem('friendly_salary_referral_code');
          if (saved && (window.location.pathname === '/apply' || window.location.pathname.startsWith('/apply'))) {
            var url = new URL(window.location.href);
            if (!url.searchParams.get('ref')) {
              url.searchParams.set('ref', saved.trim());
              window.history.replaceState({}, '', url.toString());
            }
          }
        }
      } catch(e) {}
    })();
  </script>
  <script>
    tailwind.config = {
      theme: {
        extend: {
          fontFamily: {
            sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
            display: ['"Plus Jakarta Sans"', 'Inter', 'sans-serif'],
            heading: ['"Plus Jakarta Sans"', 'Inter', 'sans-serif'],
            mono: ['"JetBrains Mono"', '"Space Grotesk"', 'monospace'],
            num: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'sans-serif']
          },
          colors: {
            brand: {
              50: '#f0fdfa',
              100: '#ccfbf1',
              200: '#99f6e4',
              300: '#5eead4',
              400: '#2dd4bf',
              500: '#0d9488',
              600: '#0f766e',
              700: '#115e59',
              800: '#134e4a',
              900: '#042f2e',
              950: '#021a19'
            },
            navy: {
              800: '#0c2d2b',
              900: '#042f2e',
              950: '#021a19'
            }
          },
          animation: {
            'shimmer': 'shimmer 2.5s linear infinite',
            'pulse-subtle': 'pulseSubtle 3s ease-in-out infinite',
            'float-slow': 'floatSlow 4s ease-in-out infinite',
            'glow-pulse': 'glowPulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite'
          },
          keyframes: {
            shimmer: {
              '0%': { transform: 'translateX(-100%)' },
              '100%': { transform: 'translateX(200%)' }
            },
            pulseSubtle: {
              '0%, 100%': { opacity: '1', transform: 'scale(1)' },
              '50%': { opacity: '0.94', transform: 'scale(1.008)' }
            },
            floatSlow: {
              '0%, 100%': { transform: 'translateY(0px)' },
              '50%': { transform: 'translateY(-6px)' }
            },
            glowPulse: {
              '0%, 100%': { opacity: '0.6' },
              '50%': { opacity: '1' }
            }
          }
        }
      }
    }
  </script>
  <style>
    * {
      font-family: 'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      text-rendering: optimizeLegibility;
    }
    .font-display {
      font-family: 'Plus Jakarta Sans', 'Inter', sans-serif !important;
      letter-spacing: -0.015em;
    }
    .font-heading {
      font-family: 'Plus Jakarta Sans', 'Inter', sans-serif !important;
      letter-spacing: -0.02em;
    }
    .font-mono {
      font-family: 'JetBrains Mono', 'Space Grotesk', monospace !important;
    }
    .font-num {
      font-family: 'Space Grotesk', 'Plus Jakarta Sans', sans-serif !important;
    }
    
    /* Luxury Glassmorphism */
    .glass-card-luxury {
      background: rgba(255, 255, 255, 0.92);
      backdrop-filter: blur(24px);
      -webkit-backdrop-filter: blur(24px);
      border: 1px solid rgba(255, 255, 255, 0.85);
      box-shadow: 0 20px 40px -15px rgba(7, 22, 79, 0.07), 0 1px 3px 0 rgba(0, 0, 0, 0.02);
    }
    .glass-card-dark {
      background: linear-gradient(135deg, rgba(8, 18, 52, 0.95), rgba(28, 10, 48, 0.92));
      backdrop-filter: blur(24px);
      -webkit-backdrop-filter: blur(24px);
      border: 1px solid rgba(255, 255, 255, 0.12);
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.4), inset 0 1px 1px rgba(255, 255, 255, 0.15);
    }
    .glass-pill {
      background: rgba(255, 255, 255, 0.75);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(226, 232, 240, 0.8);
    }
    .glass-pill-dark {
      background: rgba(255, 255, 255, 0.08);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(255, 255, 255, 0.15);
    }
    
    /* Neon Glows & Accents */
    .glow-teal {
      box-shadow: 0 12px 36px -8px rgba(13, 148, 136, 0.45);
    }
    .glow-emerald {
      box-shadow: 0 12px 36px -8px rgba(16, 185, 129, 0.4);
    }
    .glow-indigo {
      box-shadow: 0 12px 36px -8px rgba(99, 102, 241, 0.35);
    }

    /* Holographic / Chip Styling */
    .chip-gold {
      background: linear-gradient(135deg, #ffd700 0%, #ffae19 50%, #d48b00 100%);
      box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.6), 0 2px 4px rgba(0,0,0,0.2);
    }
    
    /* Custom Scrollbar */
    ::-webkit-scrollbar {
      width: 6px;
      height: 6px;
    }
    ::-webkit-scrollbar-track {
      background: #f1f5f9;
      border-radius: 9999px;
    }
    ::-webkit-scrollbar-thumb {
      background: #cbd5e1;
      border-radius: 9999px;
    }
    ::-webkit-scrollbar-thumb:hover {
      background: #94a3b8;
    }
  </style>
</head>
<body class="bg-[#f8fafc] text-slate-900 antialiased selection:bg-[#0d9488]/20 selection:text-[#0d9488]">
  <div id="user-portal-root"></div>
  <script src="/assets/user-portal.js?v=20261205"></script>
</body>
</html>`;
      nodeRes.writeHead(200, { 'Content-Type': 'text/html' });
      nodeRes.end(htmlContent);
      return;
    }

    // 1.9 Safeguard: Never forward static assets (.js, .css, .mjs, .map, .png, .jpg, .svg, .woff2) to SSR HTML renderer
    const reqExt = path.extname(pathname).toLowerCase();
    if (reqExt && reqExt !== '.html' && reqExt !== '.htm') {
      const mime = MIME_TYPES[reqExt] || 'text/plain; charset=utf-8';
      nodeRes.writeHead(404, { 'Content-Type': mime.includes('text/html') ? 'text/plain; charset=utf-8' : mime });
      nodeRes.end(`Asset not found: ${pathname}`);
      return;
    }

    // 2. Forward to SSR handler
    const headers = new Headers();
    for (const [key, value] of Object.entries(nodeReq.headers)) {
      if (value !== undefined) {
        if (Array.isArray(value)) {
          for (const v of value) headers.append(key, v);
        } else {
          headers.set(key, value);
        }
      }
    }

    const init = {
      method: nodeReq.method,
      headers
    };

    if (nodeReq.method !== 'GET' && nodeReq.method !== 'HEAD') {
      init.body = nodeReq;
      init.duplex = 'half';
    }

    const webReq = new Request(url.href, init);
    let webRes;
    try {
      webRes = await serverModule.fetch(webReq);
    } catch (ssrErr) {
      console.error('[SSR Fetch Error]', ssrErr);
    }

    if (!webRes || webRes.status >= 500) {
      const homePath = path.join(CLIENT_DIR, 'index.html');
      if (fs.existsSync(homePath)) {
        const stat = fs.statSync(homePath);
        nodeRes.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': stat.size
        });
        fs.createReadStream(homePath).pipe(nodeRes);
        return;
      }
    }

    nodeRes.statusCode = (webRes.status >= 500) ? 200 : webRes.status;
    webRes.headers.forEach((val, key) => {
      nodeRes.setHeader(key, val);
    });

    if (webRes.body) {
      const nodeStream = Readable.fromWeb(webRes.body);
      nodeStream.on('error', (streamErr) => {
        // Stream lifetime exceeded or client disconnected
        if (!nodeRes.destroyed) {
          nodeRes.destroy();
        }
      });
      nodeRes.on('error', () => {
        nodeStream.destroy();
      });
      nodeReq.on('close', () => {
        nodeStream.destroy();
      });
      nodeStream.pipe(nodeRes);
    } else {
      nodeRes.end();
    }
  } catch (err) {
    console.error('[Frontend Server Error on request]', nodeReq.url, err);
    if (!nodeRes.headersSent) {
      nodeRes.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      nodeRes.end('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Friendly Salary</title><script>setTimeout(function(){window.location.reload();}, 1500);</script></head><body><div style="font-family:sans-serif;text-align:center;padding:50px;"><h2>Loading Friendly Salary...</h2><p>Please wait a moment while the application is starting up.</p></div></body></html>');
    }
  }
});

// Prevent stream lifetime cleanup or premature close from crashing nodemon
process.on('uncaughtException', (err) => {
  if (
    err?.message?.includes('Stream lifetime exceeded') ||
    err?.code === 'ERR_STREAM_PREMATURE_CLOSE' ||
    err?.code === 'ECONNRESET' ||
    err?.code === 'EPIPE'
  ) {
    // Gracefully ignore normal stream cleanup timeouts
    return;
  }
  console.error('[Uncaught Exception]', err);
});

process.on('unhandledRejection', (reason) => {
  console.warn('[Unhandled Rejection]', reason);
});

const isPassenger = 
  typeof PhusionPassenger !== 'undefined' || 
  (typeof global !== 'undefined' && typeof global.PhusionPassenger !== 'undefined') ||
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
  if (!server.listening) {
    try {
      server.listen('passenger', () => {
        console.log('🚀 Friendly Salary Frontend running in Phusion Passenger mode (server.mjs)');
      });
    } catch (listenErr) {
      console.warn('[server.mjs Passenger listen note]:', listenErr.message);
    }
  }
} else if (!server.listening && process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  const PORT = process.env.PORT || 3000;
  try {
    server.listen(PORT, () => {
      const listenTarget = typeof PORT === 'string' && (PORT.startsWith('/') || PORT.startsWith('\\\\')) ? PORT : `http://localhost:${PORT}`;
      console.log(`\n==============================================`);
      console.log(`🚀 Friendly Salary Frontend running at ${listenTarget}`);
      console.log(`==============================================\n`);
    });
  } catch (listenErr) {
    console.warn('[server.mjs Standalone listen note]:', listenErr.message);
  }
}

export default server;
