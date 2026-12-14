// Auto-generated runtime config for Vercel / local deployment
(function () {
  var isLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  var configuredBase = "http://localhost:5000";
  var configuredApi = "http://localhost:5000/api";
  var configuredPublic = "http://localhost:5173";

  window.__COLLECTION_BASE__ = configuredBase || (isLocal ? 'http://localhost:5000' : '');
  window.__COLLECTION_API_BASE__ = configuredApi || (isLocal ? 'http://localhost:5000/api' : '/api');
  window.__PUBLIC_SITE_URL__ = configuredPublic || (typeof window !== 'undefined' ? window.location.origin : '');
})();
