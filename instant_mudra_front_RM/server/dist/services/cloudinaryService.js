"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CloudinaryService = void 0;
let cloudinary_1 = null;
try { cloudinary_1 = __importDefault(require("cloudinary")); } catch (_) {}
const crypto_1 = __importDefault(require("crypto"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
try {
    const dotenv_1 = __importDefault(require("dotenv"));
    dotenv_1.default.config();
} catch (_) {}

function resolveCloudinaryConfig() {
    let cloud_name = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
    let api_key = (process.env.CLOUDINARY_API_KEY || '').trim();
    let api_secret = (process.env.CLOUDINARY_API_SECRET || '').trim();

    if ((!cloud_name || !api_key || !api_secret) && process.env.CLOUDINARY_URL) {
        const m = String(process.env.CLOUDINARY_URL).trim().match(/^cloudinary:\/\/([^:]+):([^@]+)@([^/\s]+)$/i);
        if (m) {
            api_key = api_key || decodeURIComponent(m[1]);
            api_secret = api_secret || decodeURIComponent(m[2]);
            cloud_name = cloud_name || decodeURIComponent(m[3]);
        }
    }
    return { cloud_name, api_key, api_secret };
}

const CLOUDINARY_CONFIG = resolveCloudinaryConfig();
if (CLOUDINARY_CONFIG.cloud_name && CLOUDINARY_CONFIG.api_key && CLOUDINARY_CONFIG.api_secret) {
    if (cloudinary_1?.default?.v2) {
        cloudinary_1.default.v2.config(CLOUDINARY_CONFIG);
    }
    console.log(`[Cloudinary] Initialized with Cloud: ${CLOUDINARY_CONFIG.cloud_name}, Key: ${CLOUDINARY_CONFIG.api_key.substring(0, 5)}...`);
} else {
    console.warn('[Cloudinary] Credentials not configured in environment (set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET or CLOUDINARY_URL). Using local fallback.');
}

class CloudinaryService {
    static isConfigured() {
        const cfg = resolveCloudinaryConfig();
        return Boolean(cfg.cloud_name && cfg.api_key && cfg.api_secret);
    }

    /**
     * Upload binary Buffer directly to Cloudinary
     */
    static async uploadBuffer(buffer, options = {}) {
        if (!buffer || buffer.length === 0) {
            throw new Error('[CloudinaryService] Empty or invalid buffer provided for upload.');
        }

        const cfg = resolveCloudinaryConfig();
        if (!cfg.cloud_name || !cfg.api_key || !cfg.api_secret) {
            throw new Error('[CloudinaryService] Cloudinary credentials are not configured.');
        }
        if (cloudinary_1?.default?.v2) {
            cloudinary_1.default.v2.config(cfg);
        }

        const isPdf = Boolean(
            options.mimeType?.includes('pdf') ||
            (options.fileName && options.fileName.toLowerCase().endsWith('.pdf')) ||
            (options.docType && options.docType.toLowerCase().includes('statement')) ||
            (options.docType && options.docType.toLowerCase().includes('agreement')) ||
            (options.docType && options.docType.toLowerCase().includes('sanction')) ||
            (options.docType && options.docType.toLowerCase().includes('salary'))
        );

        const cleanDocType = String(options.docType || 'document')
            .toLowerCase()
            .trim()
            .replace(/[\s\/-]+/g, '_')
            .replace(/[^a-z0-9_]/g, '');

        let cleanUserId = 'common';
        if (options.userId !== undefined && options.userId !== null) {
            const match = String(options.userId).match(/\d+/);
            cleanUserId = match ? match[0] : String(options.userId).replace(/[^a-zA-Z0-9]/g, '');
        }

        const timestamp = Math.floor(Date.now() / 1000);
        const folder = options.folder || 'instant_mudra_documents';
        const rawPublicId = options.publicId
            ? String(options.publicId).replace(/\.[^/.]+$/, '')
            : `${cleanUserId}_${cleanDocType || 'doc'}_${timestamp}`;

        if (!cloudinary_1?.default?.v2) {
            const rt = options.resourceType || 'auto';
            const mimeType = options.mimeType || (isPdf ? 'application/pdf' : 'application/octet-stream');
            const sigStr = `folder=${folder}&invalidate=true&overwrite=true&public_id=${rawPublicId}&timestamp=${timestamp}${cfg.api_secret}`;
            const signature = crypto_1.default.createHash('sha1').update(sigStr).digest('hex');
            const fd = new FormData();
            fd.append('file', new Blob([buffer], { type: mimeType }), options.fileName || rawPublicId);
            fd.append('api_key', cfg.api_key);
            fd.append('timestamp', String(timestamp));
            fd.append('folder', folder);
            fd.append('public_id', rawPublicId);
            fd.append('overwrite', 'true');
            fd.append('invalidate', 'true');
            fd.append('signature', signature);
            const resp = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloud_name}/${rt}/upload`, { method: 'POST', body: fd });
            const result = await resp.json().catch(() => ({}));
            if (!resp.ok || !result?.secure_url) {
                throw new Error(`[CloudinaryService] REST upload error: ${result?.error?.message || resp.status}`);
            }
            const format = result.format || (isPdf ? 'pdf' : 'jpg');
            const fileName = `${rawPublicId}.${format}`;
            try {
                const localDir = path_1.default.resolve(process.cwd(), 'customer_documents');
                if (!fs_1.default.existsSync(localDir)) fs_1.default.mkdirSync(localDir, { recursive: true });
                await fs_1.default.promises.writeFile(path_1.default.join(localDir, fileName), buffer);
            } catch (_) {}
            return {
                secure_url: result.secure_url,
                secureUrl: result.secure_url,
                url: result.secure_url,
                file_path: result.secure_url,
                file_name: fileName,
                public_id: result.public_id,
                resource_type: result.resource_type,
                format: result.format,
                bytes: result.bytes || buffer.length,
                size: result.bytes || buffer.length,
                width: result.width,
                height: result.height
            };
        }

        return new Promise((resolve, reject) => {
            const uploadOptions = {
                folder,
                public_id: rawPublicId,
                resource_type: options.resourceType || 'auto',
                overwrite: true,
                invalidate: true
            };

            const uploadStream = cloudinary_1.default.v2.uploader.upload_stream(
                uploadOptions,
                async (error, result) => {
                    if (error) {
                        console.error('[CloudinaryService] Cloudinary stream upload error:', error.message);
                        return reject(error);
                    }
                    if (!result || !result.secure_url) {
                        return reject(new Error('[CloudinaryService] Cloudinary returned empty response'));
                    }

                    const format = result.format || (isPdf ? 'pdf' : 'jpg');
                    const fileName = `${rawPublicId}.${format}`;
                    const secureUrl = result.secure_url;

                    console.log(`[CloudinaryService] Uploaded to Cloudinary: ${secureUrl} (${result.bytes || buffer.length} bytes)`);

                    // Best-effort local backup copy in customer_documents
                    try {
                        const localDir = path_1.default.resolve(process.cwd(), 'customer_documents');
                        if (!fs_1.default.existsSync(localDir)) {
                            fs_1.default.mkdirSync(localDir, { recursive: true });
                        }
                        const localPath = path_1.default.join(localDir, fileName);
                        await fs_1.default.promises.writeFile(localPath, buffer);
                    } catch (_) {}

                    resolve({
                        secure_url: secureUrl,
                        secureUrl,
                        url: secureUrl,
                        file_path: secureUrl,
                        file_name: fileName,
                        public_id: result.public_id,
                        resource_type: result.resource_type,
                        format: result.format,
                        bytes: result.bytes || buffer.length,
                        size: result.bytes || buffer.length,
                        width: result.width,
                        height: result.height
                    });
                }
            );

            uploadStream.end(buffer);
        });
    }

    /**
     * Upload Base64 Data URI or raw Base64 string directly to Cloudinary
     */
    static async uploadBase64(base64String, options = {}) {
        if (!base64String || typeof base64String !== 'string') {
            throw new Error('[CloudinaryService] Invalid base64 string provided for upload.');
        }
        const cleanBase64 = base64String.replace(/^data:.*?;base64,/, '');
        const buffer = Buffer.from(cleanBase64, 'base64');
        return this.uploadBuffer(buffer, options);
    }

    /**
     * Fetch buffer from a Cloudinary URL, falling back to authenticated /download API if ACL blocks public PDFs
     */
    static async fetchBuffer(fileUrl) {
        if (!fileUrl) return null;
        try {
            const resp = await fetch(fileUrl);
            if (resp.ok) {
                return Buffer.from(await resp.arrayBuffer());
            }
            const cfg = resolveCloudinaryConfig();
            if ((resp.status === 401 || resp.status === 403) && cfg.cloud_name && cfg.api_key && cfg.api_secret && fileUrl.includes('res.cloudinary.com')) {
                const parsed = fileUrl.match(/res\.cloudinary\.com\/[^/]+\/(image|video|raw)\/(?:upload|authenticated)\/(?:v\d+\/)?(.+)$/i);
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
                    const params = { public_id: fullId, timestamp: ts, type: 'upload' };
                    if (format) params.format = format;
                    const sigStr = Object.keys(params).sort().map(k => `${k}=${params[k]}`).join('&') + cfg.api_secret;
                    const signature = crypto_1.default.createHash('sha1').update(sigStr).digest('hex');
                    const qs = new URLSearchParams({ ...params, timestamp: String(ts), api_key: cfg.api_key, signature }).toString();
                    const apiResp = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloud_name}/${rt}/download?${qs}`);
                    if (apiResp.ok) {
                        return Buffer.from(await apiResp.arrayBuffer());
                    }
                }
            }
        } catch (err) {
            console.warn('[CloudinaryService] fetchBuffer warning:', err.message);
        }
        return null;
    }

    /**
     * Delete file from Cloudinary by public ID or full URL
     */
    static async deleteFile(filePathOrUrl) {
        try {
            if (!filePathOrUrl || !this.isConfigured()) return false;
            let publicId = filePathOrUrl;
            if (filePathOrUrl.startsWith('http://') || filePathOrUrl.startsWith('https://')) {
                const match = filePathOrUrl.match(/\/(?:upload|authenticated)\/(?:v\d+\/)?(.+?)(?:\.[a-zA-Z0-9]+)?$/);
                publicId = match ? match[1] : path_1.default.parse(filePathOrUrl).name;
            }
            const cfg = resolveCloudinaryConfig();
            if (cloudinary_1?.default?.v2) {
                cloudinary_1.default.v2.config(cfg);
                const result = await cloudinary_1.default.v2.uploader.destroy(publicId);
                return result.result === 'ok';
            }
            const ts = Math.floor(Date.now() / 1000);
            const sig = crypto_1.default.createHash('sha1').update(`public_id=${publicId}&timestamp=${ts}${cfg.api_secret}`).digest('hex');
            const fd = new FormData();
            fd.append('public_id', publicId);
            fd.append('api_key', cfg.api_key);
            fd.append('timestamp', String(ts));
            fd.append('signature', sig);
            const resp = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloud_name}/image/destroy`, { method: 'POST', body: fd });
            const data = await resp.json().catch(() => ({}));
            return data.result === 'ok';
        } catch (err) {
            console.warn('[CloudinaryService] Failed to delete file from Cloudinary:', filePathOrUrl, err.message);
            return false;
        }
    }

    static getFilePreviewUrl(url) {
        if (!url) return '';
        if (url.includes('res.cloudinary.com') && url.toLowerCase().endsWith('.pdf')) {
            return url.replace(/\.pdf$/i, '.jpg');
        }
        return url;
    }
}
exports.CloudinaryService = CloudinaryService;
exports.default = CloudinaryService;
