const fs = require('fs');
const path = require('path');

// Load .env if present (local dev / custom build)
const envFile = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (process.env[k] === undefined) process.env[k] = v;
    }
  }
}

const rawApi = (process.env.VITE_API_URL || 'https://instant-mudra-7.onrender.com').trim().replace(/\/+$/, '');
const base = rawApi ? (rawApi.endsWith('/api') ? rawApi.slice(0, -4) : rawApi) : '';
const apiBase = base ? `${base}/api` : '';
const publicSiteUrl = (process.env.VITE_PUBLIC_SITE_URL || 'https://instant-mudra.onrender.com').trim().replace(/\/+$/, '');

const out = `// Auto-generated runtime config for Vercel / local deployment
(function () {
  var isLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  var configuredBase = ${JSON.stringify(base)};
  var configuredApi = ${JSON.stringify(apiBase)};
  var configuredPublic = ${JSON.stringify(publicSiteUrl)};

  window.__COLLECTION_BASE__ = configuredBase || (isLocal ? 'http://localhost:5000' : '');
  window.__COLLECTION_API_BASE__ = configuredApi || (isLocal ? 'http://localhost:5000/api' : '/api');
  window.__PUBLIC_SITE_URL__ = configuredPublic || (typeof window !== 'undefined' ? window.location.origin : '');
})();
`;

fs.writeFileSync(path.resolve(process.cwd(), 'config.js'), out, 'utf8');
console.log('Generated config.js -> BASE:', base || '(local/relative)', 'API:', apiBase || '(local/relative)');
