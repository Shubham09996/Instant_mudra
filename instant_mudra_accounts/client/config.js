(function () {
  var isLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  var defaultBase = isLocal ? 'http://localhost:5005' : 'https://im-accounts-api.servrix.cloud';
  window.__INSTANT_MUDRA_BASE_URL__ = window.__INSTANT_MUDRA_BASE_URL__ || defaultBase;
  window.__INSTANT_MUDRA_API_URL__ = window.__INSTANT_MUDRA_API_URL__ || (window.__INSTANT_MUDRA_BASE_URL__ + '/api');
})();
