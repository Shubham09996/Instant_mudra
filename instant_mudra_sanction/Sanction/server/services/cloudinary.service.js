"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isCloudinaryConfigured = exports.deleteFromCloudinary = exports.fetchCloudinaryBuffer = exports.getCloudinaryUrl = exports.uploadBufferToCloudinary = exports.uploadFilePathToCloudinary = exports.cloudinary = void 0;

const crypto = require('crypto');
const fs = require('fs');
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
exports.isCloudinaryConfigured = isCloudinaryConfigured;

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
    const resourceType = detectResourceType(options.mimeType || options.fileName || options.originalName, options.resourceType);
    const mimeType = options.mimeType || 'application/octet-stream';
    const uploadFileName = options.fileName || `${rawPublicId}`;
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
        const errMsg = data?.error?.message || `HTTP ${resp.status}`;
        throw new Error(`[Cloudinary Upload Failed]: ${errMsg}`);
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
exports.uploadBufferToCloudinary = uploadBufferToCloudinary;

async function uploadFilePathToCloudinary(filePath, options = {}) {
    if (!filePath || !fs.existsSync(filePath)) return null;
    const buffer = fs.readFileSync(filePath);
    const fileName = options.fileName || path.basename(filePath);
    return uploadBufferToCloudinary(buffer, { ...options, fileName });
}
exports.uploadFilePathToCloudinary = uploadFilePathToCloudinary;

function getCloudinaryUrl(publicId, options = {}) {
    const cfg = resolveCloudinaryConfig();
    if (!cfg.cloudName || !publicId) return '';
    if (String(publicId).startsWith('http://') || String(publicId).startsWith('https://')) {
        return String(publicId);
    }
    const rt = options.resourceType || 'image';
    return `https://res.cloudinary.com/${cfg.cloudName}/${rt}/upload/${String(publicId).replace(/^\/+/, '')}`;
}
exports.getCloudinaryUrl = getCloudinaryUrl;

async function fetchCloudinaryBuffer(urlOrPublicId) {
    if (!urlOrPublicId) return null;
    try {
        const targetUrl = getCloudinaryUrl(urlOrPublicId);
        if (!targetUrl) return null;
        const resp = await fetch(targetUrl);
        if (resp.ok) {
            return Buffer.from(await resp.arrayBuffer());
        }
        const cfg = resolveCloudinaryConfig();
        if ((resp.status === 401 || resp.status === 403) && cfg.cloudName && cfg.apiKey && cfg.apiSecret && targetUrl.includes('res.cloudinary.com')) {
            const parsed = targetUrl.match(/res\.cloudinary\.com\/[^/]+\/(image|video|raw)\/(?:upload|authenticated)\/(?:v\d+\/)?(.+)$/i);
            if (parsed) {
                const rt = parsed[1].toLowerCase();
                let fullId = decodeURIComponent(parsed[2].split('?')[0]);
                let format = '';
                if (rt !== 'raw') {
                    const extM = fullId.match(/\.([a-z0-9]+)$/i);
                    if (extM) {
                        format = extM[1];
                        fullId = fullId.slice(0, -extM[0].length);
                    }
                }
                const ts = Math.floor(Date.now() / 1000);
                const params = { public_id: fullId, timestamp: String(ts), type: 'upload' };
                if (format) params.format = format;
                const signature = signParams(params, cfg.apiSecret);
                const qs = new URLSearchParams({ ...params, api_key: cfg.apiKey, signature }).toString();
                const apiResp = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/${rt}/download?${qs}`);
                if (apiResp.ok) {
                    return Buffer.from(await apiResp.arrayBuffer());
                }
            }
        }
    } catch (err) {
        console.warn('[Cloudinary] fetchCloudinaryBuffer warning:', err.message);
    }
    return null;
}
exports.fetchCloudinaryBuffer = fetchCloudinaryBuffer;

async function deleteFromCloudinary(publicIdOrUrl, options = {}) {
    const cfg = resolveCloudinaryConfig();
    if (!cfg.cloudName || !cfg.apiKey || !cfg.apiSecret || !publicIdOrUrl) return null;
    try {
        let publicId = String(publicIdOrUrl);
        let resourceType = options.resourceType || 'image';
        if (publicId.startsWith('http://') || publicId.startsWith('https://')) {
            const m = publicId.match(/res\.cloudinary\.com\/[^/]+\/(image|video|raw)\/(?:upload|authenticated)\/(?:v\d+\/)?(.+?)(?:\.[a-zA-Z0-9]+)?$/i);
            if (m) {
                resourceType = m[1].toLowerCase();
                publicId = decodeURIComponent(m[2]);
            }
        }
        const ts = Math.floor(Date.now() / 1000);
        const signature = signParams({ public_id: publicId, timestamp: String(ts) }, cfg.apiSecret);
        const fd = new FormData();
        fd.append('public_id', publicId);
        fd.append('api_key', cfg.apiKey);
        fd.append('timestamp', String(ts));
        fd.append('signature', signature);
        const resp = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/${resourceType}/destroy`, { method: 'POST', body: fd });
        return await resp.json().catch(() => null);
    } catch (err) {
        console.warn('[Cloudinary] deleteFromCloudinary warning:', err.message);
        return null;
    }
}
exports.deleteFromCloudinary = deleteFromCloudinary;

exports.cloudinary = {
    isConfigured: isCloudinaryConfigured,
    uploadBuffer: uploadBufferToCloudinary,
    uploadFilePath: uploadFilePathToCloudinary,
    fetchBuffer: fetchCloudinaryBuffer,
    destroy: deleteFromCloudinary
};
