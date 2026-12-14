"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.formatDocTypeLabel = exports.detectMimeType = exports.findFilesForUser = exports.saveBuffer = exports.parseFileName = exports.generateFileName = exports.getStorageDir = void 0;

const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const cloudinary_service_1 = require("./cloudinary.service");

/**
 * 1. Storage Directory Resolution
 * Primary: /home/salary/customer_documents (cPanel centralized storage)
 * Fallback: ./customer_documents or ./uploads (local dev)
 * Auto-creates directory with mode 0o755.
 */
const getStorageDir = () => {
    // 1. Explicit environment variable override
    if (process.env.DOCUMENT_STORAGE_PATH) {
        const envPath = path_1.default.resolve(process.env.DOCUMENT_STORAGE_PATH);
        try {
            if (!fs_1.default.existsSync(envPath)) {
                fs_1.default.mkdirSync(envPath, { recursive: true, mode: 0o755 });
            }
            return envPath;
        } catch {}
    }

    // 2. cPanel standard centralized directory (OUTSIDE public_html)
    const cwd = process.cwd();
    const homeMatch = cwd.match(/^(\/home\/[^/]+)/);
    if (homeMatch) {
        const homeDir = homeMatch[1];
        const cpanelDir = path_1.default.join(homeDir, 'customer_documents');
        try {
            if (!fs_1.default.existsSync(cpanelDir)) {
                fs_1.default.mkdirSync(cpanelDir, { recursive: true, mode: 0o755 });
            }
            return cpanelDir;
        } catch {}
    }

    if (process.platform === 'linux') {
        const salaryTarget = '/home/salary/customer_documents';
        try {
            if (!fs_1.default.existsSync(salaryTarget)) {
                fs_1.default.mkdirSync(salaryTarget, { recursive: true, mode: 0o755 });
            }
            return salaryTarget;
        } catch {}
    }

    // 3. Local fallback in workspace / app root
    const localCandidates = [
        path_1.default.resolve(process.cwd(), 'customer_documents'),
        path_1.default.resolve(process.cwd(), '../customer_documents'),
        path_1.default.resolve(__dirname, '../../customer_documents')
    ];

    for (const dir of localCandidates) {
        try {
            if (!fs_1.default.existsSync(dir)) {
                fs_1.default.mkdirSync(dir, { recursive: true, mode: 0o755 });
            }
            return dir;
        } catch {}
    }

    const defaultFallback = path_1.default.resolve(process.cwd(), 'customer_documents');
    try {
        if (!fs_1.default.existsSync(defaultFallback)) {
            fs_1.default.mkdirSync(defaultFallback, { recursive: true, mode: 0o755 });
        }
    } catch {}
    return defaultFallback;
};
exports.getStorageDir = getStorageDir;

/**
 * 2. Strict Metadata-Embedded Naming Convention
 * - Without password: {userId}_{docType}_{timestamp}.{ext}
 *   Example: 12_aadhaar_card_front_1788944470974.png
 * - With password: {userId}_{docType}_pass_{password}_{timestamp}.{ext}
 *   Example: 12_bank_statement_pass_HDFC1234_1788944470974.pdf
 */
const generateFileName = (opts) => {
    const cleanUserId = String(opts.userId || '0').replace(/\D/g, '') || '0';
    const cleanDocType = String(opts.docType || 'document')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'document';

    let rawExt = opts.extension || path_1.default.extname(opts.originalName || '').replace(/^\./, '');
    if (!rawExt || rawExt === 'octet-stream') {
        if (cleanDocType.includes('pdf') || cleanDocType.includes('statement') || cleanDocType.includes('salary') || cleanDocType.includes('sanction') || cleanDocType.includes('agreement') || cleanDocType.includes('cibil')) {
            rawExt = 'pdf';
        } else if (cleanDocType.includes('video') || cleanDocType.includes('vkyc')) {
            rawExt = 'webm';
        } else if (cleanDocType.includes('docx') || cleanDocType.includes('doc')) {
            rawExt = 'docx';
        } else {
            rawExt = 'png';
        }
    }
    const cleanExt = rawExt.toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf';
    const timestamp = opts.timestamp || Date.now();

    // Sanitize password (alphanumeric only, remove spaces/symbols)
    const cleanPassword = opts.password ? String(opts.password).trim().replace(/[^a-zA-Z0-9]/g, '') : '';

    if (cleanPassword) {
        return `${cleanUserId}_${cleanDocType}_pass_${cleanPassword}_${timestamp}.${cleanExt}`;
    }
    return `${cleanUserId}_${cleanDocType}_${timestamp}.${cleanExt}`;
};
exports.generateFileName = generateFileName;

/**
 * 3. Filename Parser for Strict Metadata Extraction
 */
const parseFileName = (fileName) => {
    const base = path_1.default.basename(fileName);
    const ext = path_1.default.extname(base).replace(/^\./, '').toLowerCase();
    const nameWithoutExt = base.slice(0, base.length - (ext ? ext.length + 1 : 0));

    // Case A: With password: {userId}_{docType}_pass_{password}_{timestamp}
    const passMatch = nameWithoutExt.match(/^(\d+)_([a-zA-Z0-9_-]+?)_pass_([a-zA-Z0-9]+)_(\d+)$/);
    if (passMatch) {
        return {
            userId: Number(passMatch[1]),
            docType: passMatch[2],
            filePassword: passMatch[3],
            timestamp: Number(passMatch[4]),
            extension: ext,
            hasPassword: true,
            isValid: true
        };
    }

    // Case B: Without password: {userId}_{docType}_{timestamp}
    const stdMatch = nameWithoutExt.match(/^(\d+)_([a-zA-Z0-9_-]+?)_(\d+)$/);
    if (stdMatch) {
        return {
            userId: Number(stdMatch[1]),
            docType: stdMatch[2],
            filePassword: null,
            timestamp: Number(stdMatch[3]),
            extension: ext,
            hasPassword: false,
            isValid: true
        };
    }

    // Fallback: Check if starts with {userId}_
    const prefixMatch = nameWithoutExt.match(/^(\d+)_(.+)$/);
    if (prefixMatch) {
        return {
            userId: Number(prefixMatch[1]),
            docType: prefixMatch[2],
            filePassword: null,
            timestamp: 0,
            extension: ext,
            hasPassword: false,
            isValid: true
        };
    }

    return {
        userId: 0,
        docType: nameWithoutExt,
        filePassword: null,
        timestamp: 0,
        extension: ext,
        hasPassword: false,
        isValid: false
    };
};
exports.parseFileName = parseFileName;

/**
 * 4. Save Buffer directly to disk
 */
const saveBuffer = async (opts) => {
    const storageDir = (0, exports.getStorageDir)();
    const fileName = opts.fileName || (0, exports.generateFileName)({
        userId: opts.userId,
        docType: opts.docType,
        originalName: opts.originalName,
        extension: opts.extension,
        password: opts.password,
        timestamp: opts.timestamp
    });

    const fullPath = path_1.default.join(storageDir, fileName);
    try {
        fs_1.default.writeFileSync(fullPath, opts.buffer, { mode: 0o644 });
    } catch (_) {}

    const mimeType = opts.mimeType || (0, exports.detectMimeType)(fileName);
    let resolvedFilePath = `/customer_documents/${fileName}`;

    try {
        if (cloudinary_service_1.isCloudinaryConfigured()) {
            const publicId = fileName.replace(/\.[^/.]+$/, '');
            const cloudRes = await cloudinary_service_1.uploadBufferToCloudinary(opts.buffer, {
                folder: opts.folder || 'instant_mudra_documents',
                publicId,
                fileName,
                mimeType,
                userId: opts.userId,
                resourceType: opts.resourceType || 'auto'
            });
            if (cloudRes && cloudRes.secureUrl) {
                resolvedFilePath = cloudRes.secureUrl;
            }
        }
    } catch (cloudErr) {
        console.warn('[saveBuffer] Cloudinary upload failed, falling back to local path:', cloudErr?.message || cloudErr);
    }

    return {
        fileName,
        filePath: resolvedFilePath,
        fullPath,
        fileSize: opts.buffer.length,
        mimeType,
        filePassword: opts.password || null
    };
};
exports.saveBuffer = saveBuffer;

/**
 * Extract embedded millisecond epoch timestamp from a filename if present
 * e.g. 810_pan_card_1795260260498.jpg -> 1795260260498
 *      810_crif_report_1796120720.pdf -> 1796120720000
 */
const extractTimestampFromFileName = (fileName) => {
    const parsed = (0, exports.parseFileName)(fileName);
    if (parsed && parsed.timestamp > 0) {
        return parsed.timestamp < 10000000000 ? parsed.timestamp * 1000 : parsed.timestamp;
    }
    const m = String(fileName || '').match(/_(\d{10,13})(?:\.[a-z0-9]+)?$/i);
    if (m) {
        const val = Number(m[1]);
        return m[1].length === 10 ? val * 1000 : val;
    }
    return 0;
};
exports.extractTimestampFromFileName = extractTimestampFromFileName;

/**
 * 5. Strictly Find Files on Disk for User (Zero cross-user bleeding)
 */
const findFilesForUser = (userId, leadId, options = {}) => {
    const cleanUserId = Number(userId) || 0;
    const cleanLeadId = String(leadId || '').trim();
    if (!cleanUserId && !cleanLeadId) return [];

    const userCreatedAtMs = options?.userCreatedAt ? new Date(options.userCreatedAt).getTime() : 0;
    // Reject stale pre-registration orphan files created > 12h before this user registered
    const minValidFileTs = (userCreatedAtMs && !Number.isNaN(userCreatedAtMs))
        ? userCreatedAtMs - (12 * 3600 * 1000)
        : 0;

    const storageDir = (0, exports.getStorageDir)();
    const candidateDirs = [storageDir];

    const matchedFiles = [];
    const seenNames = new Set();

    for (const dir of candidateDirs) {
        try {
            if (!fs_1.default.existsSync(dir)) continue;
            const files = fs_1.default.readdirSync(dir);
            for (const f of files) {
                if (seenNames.has(f.toLowerCase())) continue;
                const fullP = path_1.default.join(dir, f);
                try {
                    const stat = fs_1.default.statSync(fullP);
                    if (!stat.isFile()) continue;
                } catch {
                    continue;
                }

                const parsed = (0, exports.parseFileName)(f);
                // Guard 1: If filename embeds a different numeric user prefix, never match it by substring!
                if (cleanUserId > 0 && parsed.userId > 0 && parsed.userId !== cleanUserId) {
                    continue;
                }

                let matches = false;
                // Strict Rule 1: Filename must start with "{cleanUserId}_"
                if (cleanUserId > 0 && f.startsWith(`${cleanUserId}_`)) {
                    matches = true;
                }
                // Strict Rule 2: Explicit Lead ID match (e.g. LEAD-804102 or FL-LEAD-804102 with len >= 8)
                else if (cleanLeadId.length >= 8 && f.toLowerCase().includes(cleanLeadId.toLowerCase())) {
                    matches = true;
                }

                if (matches) {
                    const fileTsMs = (0, exports.extractTimestampFromFileName)(f);
                    // Guard 2: Reject stale leftover files from a previous DB/ID sequence predating this user
                    if (minValidFileTs > 0 && fileTsMs > 0 && fileTsMs < minValidFileTs) {
                        continue;
                    }
                    seenNames.add(f.toLowerCase());
                    matchedFiles.push({
                        fileName: f,
                        filePath: `/customer_documents/${f}`,
                        fullPath: fullP,
                        size: fs_1.default.statSync(fullP).size,
                        docType: parsed.docType,
                        filePassword: parsed.filePassword,
                        timestamp: fileTsMs || parsed.timestamp,
                        extension: parsed.extension,
                        cleanLabel: (0, exports.formatDocTypeLabel)(parsed.docType)
                    });
                }
            }
        } catch {}
    }

    return matchedFiles;
};
exports.findFilesForUser = findFilesForUser;

/**
 * 6. Format Clean Labels (e.g. aadhaar_card_front -> Aadhaar Card Front)
 */
const formatDocTypeLabel = (docType) => {
    if (!docType) return 'Supporting Document';
    const lower = String(docType).toLowerCase().trim();
    if (
        lower.includes('aadhaar_photo') ||
        lower.includes('aadhaar photo') ||
        lower.includes('aadhar_photo') ||
        lower.includes('aadhar photo') ||
        lower.includes('aadhaar_selfie') ||
        lower.includes('aadhaar selfie') ||
        lower.includes('aadhar_selfie') ||
        lower.includes('aadhar selfie')
    ) {
        return 'Aadhaar Selfie';
    }
    if (lower.includes('selfie') || lower.includes('live_selfie') || lower.includes('customer_photo')) {
        return 'Customer Live Selfie';
    }
    const clean = String(docType)
        .replace(/[_-]+/g, ' ')
        .trim();
    return clean
        .split(' ')
        .filter(Boolean)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
};
exports.formatDocTypeLabel = formatDocTypeLabel;

/**
 * 7. Detect MIME type from extension
 */
const detectMimeType = (fileName) => {
    const ext = path_1.default.extname(fileName).toLowerCase();
    switch (ext) {
        case '.pdf': return 'application/pdf';
        case '.png': return 'image/png';
        case '.jpg':
        case '.jpeg': return 'image/jpeg';
        case '.webp': return 'image/webp';
        case '.mp3': return 'audio/mpeg';
        case '.wav': return 'audio/wav';
        case '.m4a': return 'audio/mp4';
        case '.ogg': return 'audio/ogg';
        case '.aac': return 'audio/aac';
        case '.amr': return 'audio/amr';
        case '.3gp': return 'audio/3gpp';
        case '.docx': return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        case '.doc': return 'application/msword';
        case '.webm': return 'video/webm';
        case '.mp4': return 'video/mp4';
        default: return 'application/octet-stream';
    }
};
exports.detectMimeType = detectMimeType;
