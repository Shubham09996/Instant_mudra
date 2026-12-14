const crypto = require('crypto');
const path = require('path');

try { require('dotenv').config(); } catch (_) {}

function resolveCloudinaryConfig() {
  let cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  let apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
  let apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();

  if ((!cloudName || !apiKey || !apiSecret) && process.env.CLOUDINARY_URL) {
    const m = String(process.env.CLOUDINARY_URL).trim().match(/^cloudinary:\/\/([^:]+):([^@]+)@([^/\s]+)$/i);
    if (m) {
      apiKey = apiKey || decodeURIComponent(m[1]);
      apiSecret = apiSecret || decodeURIComponent(m[2]);
      cloudName = cloudName || decodeURIComponent(m[3]);
    }
  }
  return { cloudName, apiKey, apiSecret };
}

function isCloudinaryConfigured() {
  const cfg = resolveCloudinaryConfig();
  return Boolean(cfg.cloudName && cfg.apiKey && cfg.apiSecret);
}

function signParams(params, apiSecret) {
  const clean = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== undefined && v !== null && v !== '') {
      clean[k] = String(v);
    }
  }
  const str = Object.keys(clean).sort().map((k) => `${k}=${clean[k]}`).join('&') + apiSecret;
  return crypto.createHash('sha1').update(str).digest('hex');
}

function detectResourceType(fileNameOrMime, explicitType) {
  if (explicitType && explicitType !== 'auto') return explicitType;
  const s = String(fileNameOrMime || '').toLowerCase();
  if (/(\.mp4|\.webm|\.mov|\.avi|\.mkv|\.mp3|\.wav|\.ogg|\.aac|\.m4a)$|^(video|audio)\//.test(s)) {
    return 'video';
  }
  return 'auto';
}

async function uploadBufferToCloudinary(buffer, options = {}) {
  if (!buffer || buffer.length === 0) return null;
  const cfg = resolveCloudinaryConfig();
  if (!cfg.cloudName || !cfg.apiKey || !cfg.apiSecret) {
    return null;
  }

  const folder = String(options.folder || 'instant_mudra_documents').replace(/^\/+|\/+$/g, '');
  const rawPublicId = options.publicId
    ? String(options.publicId).replace(/\.[^/.]+$/, '')
    : `${options.userId || 'doc'}_${Date.now()}`;
  const resourceType = detectResourceType(options.mimeType || options.fileName, options.resourceType);
  const mimeType = options.mimeType || 'application/octet-stream';
  const uploadFileName = options.fileName || rawPublicId;
  const timestamp = Math.floor(Date.now() / 1000);

  const paramsToSign = {
    folder,
    invalidate: 'true',
    overwrite: 'true',
    public_id: rawPublicId,
    timestamp: String(timestamp)
  };
  const signature = signParams(paramsToSign, cfg.apiSecret);

  const formData = new FormData();
  formData.append('file', new Blob([buffer], { type: mimeType }), uploadFileName);
  formData.append('api_key', cfg.apiKey);
  formData.append('timestamp', String(timestamp));
  formData.append('folder', folder);
  formData.append('public_id', rawPublicId);
  formData.append('overwrite', 'true');
  formData.append('invalidate', 'true');
  formData.append('signature', signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${cfg.cloudName}/${resourceType}/upload`;
  const resp = await fetch(endpoint, { method: 'POST', body: formData });
  const data = await resp.json().catch(() => ({}));

  if (!resp.ok || !data || !data.secure_url) {
    throw new Error(`[Cloudinary Upload Failed]: ${data?.error?.message || `HTTP ${resp.status}`}`);
  }

  console.log(`[Cloudinary] Uploaded (${data.resource_type}): ${data.secure_url}`);
  return {
    secureUrl: data.secure_url,
    secure_url: data.secure_url,
    url: data.secure_url,
    publicId: data.public_id,
    public_id: data.public_id,
    resourceType: data.resource_type,
    format: data.format,
    bytes: data.bytes || buffer.length
  };
}

module.exports = {
  isCloudinaryConfigured,
  uploadBufferToCloudinary
};
