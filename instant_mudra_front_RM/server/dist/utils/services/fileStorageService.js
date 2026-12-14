"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CloudinaryService = exports.FileStorageService = void 0;
exports.formatDocTypeTitle = formatDocTypeTitle;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const cloudinaryService_1 = require("../../services/cloudinaryService");
function formatDocTypeTitle(raw) {
    if (!raw)
        return 'Document';
    const clean = raw.toLowerCase().trim().replace(/^_+|_+$/g, '');
    const map = {
        'aadhaar_card': 'Aadhaar Card',
        'aadhaar_card_front': 'Aadhaar Card Front',
        'aadhaar_card_back': 'Aadhaar Card Back',
        'aadhaar_front': 'Aadhaar Card Front',
        'aadhaar_back': 'Aadhaar Card Back',
        'aadhar_front': 'Aadhaar Card Front',
        'aadhar_back': 'Aadhaar Card Back',
        'aadhar_card_front': 'Aadhaar Card Front',
        'aadhar_card_back': 'Aadhaar Card Back',
        'aadhaar front': 'Aadhaar Card Front',
        'aadhaar back': 'Aadhaar Card Back',
        'aadhar front': 'Aadhaar Card Front',
        'aadhar back': 'Aadhaar Card Back',
        'aadhaar_photo': 'Aadhaar Photo (UIDAI)',
        'pan_card': 'PAN Card',
        'pan': 'PAN Card',
        'selfie': 'Customer Live Selfie / Photo',
        'bank_statement': 'Bank Statement',
        'salary_slip': 'Salary Slip',
        'cibil_report': 'CIBIL Report',
        'cibil_report_pdf': 'CIBIL Report (PDF)',
        'cam_document': 'CAM / Approval Document',
        'sanction_letter': 'Sanction Letter (eSigned)',
        'loan_agreement': 'Loan Agreement (eSigned)',
        'cancelled_cheque': 'Cancelled Cheque',
        'reference_call_recording': 'Reference Call Recording',
        'customer_document': 'Customer Document',
        'doc': 'Document'
    };
    if (map[clean])
        return map[clean];
    return clean.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}
class FileStorageService {
    static getAllUploadDirs() {
        const dirs = new Set();
        const customDir = process.env.DOCUMENT_STORAGE_PATH || process.env.UPLOAD_DIR;
        if (customDir && !customDir.includes('your_username')) {
            try {
                const resolved = path_1.default.resolve(customDir);
                if (fs_1.default.existsSync(resolved))
                    dirs.add(resolved);
            }
            catch (_) { }
        }
        const homeDir = process.env.HOME || (process.cwd().match(/^(\/home\/[^/]+)/) ? process.cwd().match(/^(\/home\/[^/]+)/)[1] : null);
        if (homeDir) {
            const homeDocDir = path_1.default.join(homeDir, 'customer_documents');
            if (fs_1.default.existsSync(homeDocDir))
                dirs.add(homeDocDir);
            const homePublicDocDir = path_1.default.join(homeDir, 'public_html/customer_documents');
            if (fs_1.default.existsSync(homePublicDocDir))
                dirs.add(homePublicDocDir);
        }
        const knownCpanelPaths = [
            '/home/salary/customer_documents',
            '/home/salary/public_html/customer_documents',
            '/home/friendlysalary/customer_documents',
            '/home/friendlysalary/public_html/customer_documents'
        ];
        for (const kp of knownCpanelPaths) {
            try {
                if (fs_1.default.existsSync(kp))
                    dirs.add(kp);
            }
            catch (_) { }
        }
        const localCandidates = [
            path_1.default.resolve(process.cwd(), 'customer_documents'),
            path_1.default.resolve(process.cwd(), '../customer_documents'),
            path_1.default.resolve(process.cwd(), '../../customer_documents'),
            path_1.default.resolve(__dirname, '../../customer_documents'),
            path_1.default.resolve(__dirname, '../../../customer_documents'),
            path_1.default.resolve(process.cwd(), 'uploads')
        ];
        for (const lc of localCandidates) {
            try {
                if (fs_1.default.existsSync(lc))
                    dirs.add(lc);
            }
            catch (_) { }
        }
        const baseDir = this.getUploadBaseDir();
        if (baseDir)
            dirs.add(baseDir);
        return Array.from(dirs);
    }
    static getUploadBaseDir() {
        const customDir = process.env.DOCUMENT_STORAGE_PATH || process.env.UPLOAD_DIR;
        if (customDir && !customDir.includes('your_username')) {
            if (!(process.platform === 'win32' && customDir.startsWith('/home/'))) {
                try {
                    const resolved = path_1.default.resolve(customDir);
                    if (this.ensureDirExists(resolved)) {
                        return resolved;
                    }
                }
                catch (err) { }
            }
        }
        const cwd = process.cwd();
        const homeMatch = process.env.HOME || (cwd.match(/^(\/home\/[^/]+)/) ? cwd.match(/^(\/home\/[^/]+)/)[1] : null);
        if (homeMatch) {
            const cpanelDir = path_1.default.join(homeMatch, 'customer_documents');
            if (fs_1.default.existsSync(cpanelDir) || this.ensureDirExists(cpanelDir)) {
                return cpanelDir;
            }
        }
        if (process.platform === 'linux' || !process.platform.startsWith('win')) {
            const salaryTarget = '/home/salary/customer_documents';
            if (fs_1.default.existsSync(salaryTarget) || this.ensureDirExists(salaryTarget)) {
                return salaryTarget;
            }
            const friendlyTarget = '/home/friendlysalary/customer_documents';
            if (fs_1.default.existsSync(friendlyTarget) || this.ensureDirExists(friendlyTarget)) {
                return friendlyTarget;
            }
        }
        const candidatePaths = [
            path_1.default.resolve(process.cwd(), 'customer_documents'),
            path_1.default.resolve(process.cwd(), '../customer_documents'),
            path_1.default.resolve(process.cwd(), '../../customer_documents'),
            path_1.default.resolve(__dirname, '../../customer_documents'),
            path_1.default.resolve(__dirname, '../../../customer_documents')
        ];
        for (const candidate of candidatePaths) {
            if (fs_1.default.existsSync(candidate) || this.ensureDirExists(candidate)) {
                return candidate;
            }
        }
        const defaultFallback = path_1.default.resolve(process.cwd(), 'customer_documents');
        this.ensureDirExists(defaultFallback);
        return defaultFallback;
    }
    static ensureDirExists(dirPath) {
        if (!dirPath)
            return false;
        try {
            if (fs_1.default.existsSync(dirPath))
                return true;
            fs_1.default.mkdirSync(dirPath, { recursive: true, mode: 0o755 });
            return true;
        }
        catch (_) {
            return false;
        }
    }
    static formatMetadataFileName(userId, docType = 'document', ext = 'pdf', timestamp, password) {
        let cleanUserId = '0';
        if (userId !== undefined && userId !== null) {
            const str = String(userId);
            const match = str.match(/\d+/);
            cleanUserId = match ? match[0] : str.replace(/[^a-zA-Z0-9]/g, '');
        }
        const cleanDocType = String(docType || 'document')
            .toLowerCase()
            .trim()
            .replace(/[\s\/-]+/g, '_')
            .replace(/[^a-z0-9_]/g, '')
            .replace(/^_+|_+$/g, '') || 'document';
        const cleanExt = String(ext || 'pdf').toLowerCase().replace(/^\./, '').trim() || 'pdf';
        const unixTimestamp = timestamp || Math.floor(Date.now() / 1000);
        const cleanPass = password ? String(password).trim().replace(/[^a-zA-Z0-9@#$&*_-]/g, '') : null;
        if (cleanPass) {
            return `${cleanUserId}_${cleanDocType}_pass_${cleanPass}_${unixTimestamp}.${cleanExt}`;
        }
        return `${cleanUserId}_${cleanDocType}_${unixTimestamp}.${cleanExt}`;
    }
    static async saveCustomerDocument(userId, docType, buffer, options = {}) {
        const baseDir = this.getUploadBaseDir();
        this.ensureDirExists(baseDir);
        let cleanUserId = String(userId || options.userId || '0').replace(/^(GP-LEAD-|USR-|USER-|LEAD-)/i, '').trim();
        let ext = options.ext || 'pdf';
        const password = (options.password || options.filePassword || '').trim() || null;
        let fileName = options.fileName;
        if (!fileName || !fileName.startsWith(`${cleanUserId}_`)) {
            fileName = this.formatMetadataFileName(cleanUserId, docType || 'document', ext, Date.now(), password);
        }
        const now = new Date();
        const formattedDate = now.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
        const targetDirs = new Set();
        targetDirs.add(baseDir);
        const allCandidates = this.getAllUploadDirs();
        for (const dir of allCandidates) {
            try {
                if (fs_1.default.existsSync(dir)) {
                    this.ensureDirExists(dir);
                    targetDirs.add(dir);
                }
            }
            catch (_) { }
        }
        for (const dir of targetDirs) {
            try {
                const targetPath = path_1.default.join(dir, fileName);
                await fs_1.default.promises.writeFile(targetPath, buffer);
            }
            catch (_) { }
        }
        const relativeUrl = `/customer_documents/${fileName}`;
        let resolvedUrl = relativeUrl;
        try {
            if (cloudinaryService_1.CloudinaryService && typeof cloudinaryService_1.CloudinaryService.isConfigured === 'function' && cloudinaryService_1.CloudinaryService.isConfigured()) {
                const publicId = fileName.replace(/\.[^/.]+$/, '');
                const cloudRes = await cloudinaryService_1.CloudinaryService.uploadBuffer(buffer, {
                    userId: cleanUserId,
                    docType: docType || 'document',
                    fileName,
                    publicId,
                    mimeType: options.mimeType,
                    folder: options.folder || 'instant_mudra_documents',
                    resourceType: options.resourceType || 'auto'
                });
                if (cloudRes && cloudRes.secure_url) {
                    resolvedUrl = cloudRes.secure_url;
                }
            }
        }
        catch (cldErr) {
            console.warn('[FileStorageService] Cloudinary upload failed, falling back to local path:', cldErr?.message || cldErr);
        }
        return {
            id: Date.now(),
            docId: `CD-${userId}-${Date.now()}`,
            leadId: `GP-LEAD-${userId}`,
            docType: formatDocTypeTitle(docType),
            type: formatDocTypeTitle(docType),
            name: fileName,
            fileName,
            file_name: fileName,
            filePath: resolvedUrl,
            file_path: resolvedUrl,
            path: resolvedUrl,
            filePassword: password,
            uploadedBy: options.uploadedBy || 'Customer',
            uploadedOn: formattedDate,
            url: resolvedUrl,
            secure_url: resolvedUrl,
            previewUrl: resolvedUrl,
            downloadUrl: resolvedUrl,
            size: buffer.length
        };
    }
    static async uploadBuffer(buffer, options = {}) {
        return this.saveCustomerDocument(options.userId || '0', options.docType || 'document', buffer, options);
    }
    static async listCustomerDocuments(userIds) {
        const list = [];
        const uploadDirs = this.getAllUploadDirs();
        const seenFiles = new Set();
        const cleanIds = userIds.map(u => String(u).replace(/\D/g, '')).filter(Boolean);
        for (const dir of uploadDirs) {
            if (!fs_1.default.existsSync(dir))
                continue;
            try {
                const files = await fs_1.default.promises.readdir(dir);
                for (const file of files) {
                    if (seenFiles.has(file))
                        continue;
                    const matchUser = cleanIds.some(uid => file.startsWith(`${uid}_`));
                    if (matchUser) {
                        seenFiles.add(file);
                        list.push({
                            fileName: file,
                            filePath: `/customer_documents/${file}`,
                            url: `/customer_documents/${file}`,
                            docType: file.includes('cibil') ? 'CIBIL Report' : 'Document'
                        });
                    }
                }
            }
            catch (_) { }
        }
        return list;
    }
    static getLocalDiskPath(filePathOrName) {
        if (!filePathOrName)
            return null;
        const clean = String(filePathOrName).trim();
        if (path_1.default.isAbsolute(clean) && fs_1.default.existsSync(clean)) {
            return clean;
        }
        const fileName = path_1.default.basename(clean.split('?')[0]);
        const dirs = this.getAllUploadDirs();
        for (const d of dirs) {
            const candidate1 = path_1.default.join(d, fileName);
            if (fs_1.default.existsSync(candidate1))
                return candidate1;
            const candidate2 = path_1.default.join(d, clean.replace(/^[/\\]+/, ''));
            if (fs_1.default.existsSync(candidate2))
                return candidate2;
        }
        return path_1.default.join(this.getUploadBaseDir(), fileName);
    }
    static async uploadBase64(base64String, options = {}) {
        if (!base64String || typeof base64String !== 'string') {
            throw new Error('[FileStorageService] Invalid base64 string provided for upload.');
        }
        const match = base64String.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,/);
        let mimeExt = options.ext;
        let mimeType = options.mimeType;
        if (match && match[1]) {
            mimeType = mimeType || match[1];
            const mime = match[1].toLowerCase();
            if (mime.includes('pdf'))
                mimeExt = mimeExt || 'pdf';
            else if (mime.includes('jpeg') || mime.includes('jpg'))
                mimeExt = mimeExt || 'jpg';
            else if (mime.includes('png'))
                mimeExt = mimeExt || 'png';
            else if (mime.includes('webp'))
                mimeExt = mimeExt || 'webp';
        }
        if (!mimeExt && options.fileName) {
            const extMatch = options.fileName.match(/\.([a-zA-Z0-9]+)$/);
            if (extMatch)
                mimeExt = extMatch[1].toLowerCase();
        }
        const cleanBase64 = base64String.replace(/^data:.*?;base64,/, '');
        const buffer = Buffer.from(cleanBase64, 'base64');
        return this.saveCustomerDocument(options.userId || '0', options.docType || 'document', buffer, {
            ...options,
            ext: mimeExt || 'pdf',
            mimeType: mimeType || (mimeExt === 'jpg' ? 'image/jpeg' : mimeExt === 'png' ? 'image/png' : 'application/pdf')
        });
    }
    static async deleteFile(filePathOrUrl) {
        try {
            if (!filePathOrUrl)
                return false;
            const localPath = this.getLocalDiskPath(filePathOrUrl);
            if (localPath && fs_1.default.existsSync(localPath)) {
                await fs_1.default.promises.unlink(localPath);
                return true;
            }
            return false;
        }
        catch (_) {
            return false;
        }
    }
    static getFilePreviewUrl(url) {
        if (!url)
            return '';
        return url;
    }
}
exports.FileStorageService = FileStorageService;
exports.CloudinaryService = FileStorageService;
exports.default = FileStorageService;
