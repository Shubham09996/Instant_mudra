"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CloudinaryService = void 0;
const cloudinary_1 = __importDefault(require("cloudinary"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();

// Configure Cloudinary credentials from environment with fallback
const CLOUDINARY_CONFIG = {
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'dvssokckw',
    api_key: process.env.CLOUDINARY_API_KEY || '426588441797434',
    api_secret: process.env.CLOUDINARY_API_SECRET || '38HWMATaHGUxs4i3PpnW2Fh_fDw'
};

cloudinary_1.default.v2.config(CLOUDINARY_CONFIG);

console.log(`[Cloudinary] Initialized with Cloud: ${CLOUDINARY_CONFIG.cloud_name}, Key: ${CLOUDINARY_CONFIG.api_key.substring(0, 5)}...`);

class CloudinaryService {
    /**
     * Upload binary Buffer directly to Cloudinary
     */
    static async uploadBuffer(buffer, options = {}) {
        if (!buffer || buffer.length === 0) {
            throw new Error('[CloudinaryService] Empty or invalid buffer provided for upload.');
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
        const folder = options.folder || 'friendly_salary_documents';
        const publicId = `${cleanUserId}_${cleanDocType || 'doc'}_${timestamp}`;

        return new Promise((resolve, reject) => {
            const uploadOptions = {
                folder,
                public_id: publicId,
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
                    const fileName = `${publicId}.${format}`;
                    const secureUrl = result.secure_url;

                    console.log(`[CloudinaryService] Successfully uploaded to Cloudinary: ${secureUrl} (${result.bytes || buffer.length} bytes)`);

                    // Save local backup copy in customer_documents for resilience
                    try {
                        const localDir = path_1.default.resolve(process.cwd(), 'customer_documents');
                        if (!fs_1.default.existsSync(localDir)) {
                            fs_1.default.mkdirSync(localDir, { recursive: true });
                        }
                        const localPath = path_1.default.join(localDir, fileName);
                        await fs_1.default.promises.writeFile(localPath, buffer);
                    } catch (localErr) {
                        // Local backup failure is non-fatal
                    }

                    resolve({
                        secure_url: secureUrl,
                        url: secureUrl,
                        file_path: secureUrl,
                        file_name: fileName,
                        public_id: result.public_id,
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

        // Clean raw base64 to buffer
        const cleanBase64 = base64String.replace(/^data:.*?;base64,/, '');
        const buffer = Buffer.from(cleanBase64, 'base64');
        return this.uploadBuffer(buffer, options);
    }

    /**
     * Delete file from Cloudinary by public ID or full URL
     */
    static async deleteFile(filePathOrUrl) {
        try {
            if (!filePathOrUrl) return false;
            let publicId = filePathOrUrl;
            if (filePathOrUrl.startsWith('http://') || filePathOrUrl.startsWith('https://')) {
                // Extract public_id from Cloudinary URL: e.g. friendly_salary_documents/33_selfie_1787394700
                const match = filePathOrUrl.match(/\/([^/]+\/[^/.]+)(?:\.[a-zA-Z0-9]+)?$/);
                if (match) {
                    publicId = match[1];
                } else {
                    publicId = path_1.default.parse(filePathOrUrl).name;
                }
            }
            const result = await cloudinary_1.default.v2.uploader.destroy(publicId);
            return result.result === 'ok';
        } catch (err) {
            console.warn('[CloudinaryService] Failed to delete file from Cloudinary:', filePathOrUrl, err.message);
            return false;
        }
    }

    /**
     * Returns thumbnail / preview image URL for Cloudinary PDFs or images
     */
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
