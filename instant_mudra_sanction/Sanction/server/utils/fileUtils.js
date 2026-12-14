"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseUnifiedFilename = exports.generateUnifiedFilename = exports.getUploadsBaseDir = exports.getStorageDir = exports.getAllUploadDirs = void 0;
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));

/**
 * Single Centralized Customer Documents Storage Directory:
 * Located OUTSIDE public_html in cPanel: /home/<user>/customer_documents
 * (or local dev ./customer_documents / ../customer_documents).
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

    // 2. cPanel user home directory (OUTSIDE public_html)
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

    // 3. Fixed cPanel salary target
    if (process.platform === 'linux') {
        const salaryTarget = '/home/salary/customer_documents';
        try {
            if (!fs_1.default.existsSync(salaryTarget)) {
                fs_1.default.mkdirSync(salaryTarget, { recursive: true, mode: 0o755 });
            }
            return salaryTarget;
        } catch {}
    }

    // 4. Local fallback in project workspace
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

    const defaultDir = path_1.default.resolve(process.cwd(), 'customer_documents');
    try {
        if (!fs_1.default.existsSync(defaultDir)) {
            fs_1.default.mkdirSync(defaultDir, { recursive: true, mode: 0o755 });
        }
    } catch {}
    return defaultDir;
};
exports.getStorageDir = getStorageDir;
exports.getUploadsBaseDir = getStorageDir;

const getAllUploadDirs = () => {
    return [getStorageDir()];
};
exports.getAllUploadDirs = getAllUploadDirs;

/**
 * Generates a unified filename format with metadata
 * Format: {userId}_{documentType}_{extension}_{timestamp}.{extension}
 * Example: 124_aadhaar_pdf_1724109432.pdf
 */
const generateUnifiedFilename = (userId, docType, originalNameOrExt, timestamp) => {
    const cleanUserId = String(userId || '0').replace(/\D/g, '') || '0';
    const docSlug = String(docType || 'doc')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'doc';
    let rawExt = path_1.default.extname(originalNameOrExt).toLowerCase().replace(/^\./, '');
    if (!rawExt) {
        rawExt = originalNameOrExt.toLowerCase().replace(/^\./, '');
    }
    if (!rawExt || rawExt === 'octet-stream') {
        if (docSlug.includes('pdf') || docSlug.includes('sanction') || docSlug.includes('agreement') || docSlug.includes('statement'))
            rawExt = 'pdf';
        else if (docSlug.includes('video'))
            rawExt = 'webm';
        else if (docSlug.includes('recording') || docSlug.includes('audio'))
            rawExt = 'mp3';
        else
            rawExt = 'png';
    }
    const cleanExt = rawExt.replace(/[^a-z0-9]/g, '') || 'pdf';
    const time = timestamp || Date.now();
    return `${cleanUserId}_${docSlug}_${cleanExt}_${time}.${cleanExt}`;
};
exports.generateUnifiedFilename = generateUnifiedFilename;

/**
 * Parses a unified metadata filename back into its components
 */
const parseUnifiedFilename = (fileName) => {
    const nameWithoutExt = path_1.default.basename(fileName, path_1.default.extname(fileName));
    const ext = path_1.default.extname(fileName).toLowerCase().replace(/^\./, '');
    const parts = nameWithoutExt.split('_');
    if (parts.length >= 4) {
        const userId = Number(parts[0]) || 0;
        const timeStr = parts[parts.length - 1];
        const timestamp = Number(timeStr) || 0;
        const fileType = parts[parts.length - 2] || ext;
        const docType = parts.slice(1, parts.length - 2).join('_');
        return {
            userId,
            docType,
            fileType,
            timestamp,
            isValid: Boolean(userId && docType && timestamp)
        };
    }
    return {
        userId: Number(parts[0]) || 0,
        docType: parts[1] || 'doc',
        fileType: ext || 'bin',
        timestamp: 0,
        isValid: false
    };
};
exports.parseUnifiedFilename = parseUnifiedFilename;
