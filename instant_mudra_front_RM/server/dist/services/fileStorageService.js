"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CloudinaryService = exports.FileStorageService = void 0;
exports.formatDocTypeTitle = formatDocTypeTitle;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const cloudinaryService_1 = require("./cloudinaryService");
function formatDocTypeTitle(raw = '', fileName = '') {
    const combined = `${raw || ''} ${fileName || ''}`.toLowerCase().trim();
    if (!combined)
        return 'Document';
    if (combined.includes('aadhaar_photo') || combined.includes('aadhar_photo') || combined.includes('uidai_photo') || combined.includes('uidai_selfie') || combined.includes('aadhar uidai selfie') || combined.includes('aadhaar uidai selfie'))
        return 'Aadhar UIDAI Selfie';
    if (combined.includes('aadhaar_card_front') || combined.includes('aadhaar_front') || combined.includes('aadhar_front') || combined.includes('aadhar_card_front') || combined.includes('aadhaar front') || combined.includes('aadhar front') || ((combined.includes('aadhaar') || combined.includes('aadhar')) && combined.includes('front')))
        return 'Aadhaar Card Front';
    if (combined.includes('aadhaar_card_back') || combined.includes('aadhaar_back') || combined.includes('aadhar_back') || combined.includes('aadhar_card_back') || combined.includes('aadhaar back') || combined.includes('aadhar back') || ((combined.includes('aadhaar') || combined.includes('aadhar')) && combined.includes('back')))
        return 'Aadhaar Card Back';
    if (combined.includes('aadhaar_card') || combined.includes('aadhar_card') || combined.includes('aadhaar') || combined.includes('aadhar'))
        return 'Aadhaar Card';
    if (combined.includes('pan_card') || combined.includes('pancard') || (combined.includes('pan') && !combined.includes('company') && !combined.includes('panel')))
        return 'PAN Card';
    if (combined.includes('driving_license') ||
        combined.includes('driving_licence') ||
        combined.includes('driving-license') ||
        combined.includes('driving-licence') ||
        combined.includes('drivinglicense') ||
        combined.includes('drivinglicence') ||
        combined.includes('driving') ||
        combined.includes('license') ||
        combined.includes('licence') ||
        combined.includes('_dl_') ||
        combined.includes('_dl.') ||
        combined.includes('dl_front') ||
        combined.includes('dl_back')) {
        return 'Driving License';
    }
    if (combined.includes('passport'))
        return 'Passport';
    if (combined.includes('voter_id') || combined.includes('voter_card') || combined.includes('votercard') || combined.includes('voterid') || combined.includes('voter') || combined.includes('epic'))
        return 'Voter ID';
    if (combined.includes('selfie') || combined.includes('live_photo') || combined.includes('live_selfie') || combined.includes('face_match') || combined.includes('customer_photo'))
        return 'Customer Live Selfie / Photo';
    if (combined.includes('last_3_months_salary') || combined.includes('last 3 months salary') || combined.includes('last_3_month_salary') || combined.includes('last 3 month salary') || combined.includes('3_month_salary') || combined.includes('3 month salary') || combined.includes('three_month_salary'))
        return 'Last 3 Months Salary Slip';
    if (combined.includes('latest_month_salary') || combined.includes('latest month salary') || combined.includes('current_month_salary') || combined.includes('current month salary'))
        return 'Latest Month Salary Slip';
    if (combined.includes('previous_month_salary') || combined.includes('previous month salary'))
        return 'Previous Month Salary Slip';
    if (combined.includes('salary_slip_for_month_before_last') || combined.includes('month before last') || combined.includes('month_before_last'))
        return 'Salary Slip (Month Before Last)';
    if (combined.includes('salary_certificate') || combined.includes('salary certificate'))
        return 'Salary Certificate';
    if (combined.includes('salary') || combined.includes('payslip') || combined.includes('pay_slip') || combined.includes('salary_slip') || combined.includes('salaryslip'))
        return 'Salary Slip';
    if (combined.includes('last_6_months_bank_statement') || combined.includes('last 6 months bank statement') || combined.includes('last_6_month_bank_statement') || combined.includes('last 6 month bank statement') || combined.includes('last_6_month') || combined.includes('last 6 month') || combined.includes('6_month'))
        return 'Last 6 Months Bank Statement';
    if (combined.includes('bank_statement') || combined.includes('bank statement') || combined.includes('statement') || combined.includes('bank_stmt') || combined.includes('passbook') || combined.includes('bankstatement'))
        return 'Bank Statement';
    if (combined.includes('ownership') && (combined.includes('wifi') || combined.includes('electric') || combined.includes('water') || combined.includes('gas') || combined.includes('proof')))
        return 'Ownership Proof (Utility / WIFI Bill)';
    if (combined.includes('wifi') || combined.includes('wi-fi') || combined.includes('broadband') || combined.includes('internet_bill') || combined.includes('internet bill'))
        return 'WIFI Bill';
    if (combined.includes('electricity') || combined.includes('electric_bill') || combined.includes('power_bill') || combined.includes('light_bill'))
        return 'Electricity Bill';
    if (combined.includes('water_bill') || combined.includes('water bill'))
        return 'Water Bill';
    if (combined.includes('gas_bill') || combined.includes('gas bill'))
        return 'Gas Bill';
    if (combined.includes('utility') || combined.includes('utility_bill') || combined.includes('utility bill'))
        return 'Utility Bill (Electricity/Water/Gas)';
    if (combined.includes('rental') || combined.includes('rent_agreement') || combined.includes('rental_agreement') || combined.includes('rent agreement') || combined.includes('lease'))
        return 'Rental Agreement';
    if (combined.includes('latest_form_16') || combined.includes('latest form 16') || combined.includes('latest_form16'))
        return 'Latest Form 16';
    if (combined.includes('form_16') || combined.includes('form16') || combined.includes('form 16') || combined.includes('form-16'))
        return 'Form 16';
    if (combined.includes('itr') || combined.includes('income_tax') || combined.includes('tax_return') || combined.includes('income tax'))
        return 'ITR / Tax Return';
    if (combined.includes('cancelled_cheque') || combined.includes('canceled_cheque') || combined.includes('cancel_cheque') || combined.includes('cancel cheque') || combined.includes('cheque') || combined.includes('check_leaf'))
        return 'Cancelled Cheque';
    if (combined.includes('noc'))
        return 'NOC';
    if (combined.includes('offer') && (combined.includes('company_id') || combined.includes('company id')))
        return 'Offer Letter / Company ID Card';
    if (combined.includes('company_id') || combined.includes('employee_id') || combined.includes('office_id') || combined.includes('id_card'))
        return 'Company ID Card';
    if (combined.includes('joining_letter') || combined.includes('employment_letter') || combined.includes('offer_letter') || combined.includes('offer letter') || combined.includes('appointment_letter'))
        return 'Offer Letter / Employment Letter';
    if (combined.includes('official') && (combined.includes('mail') || combined.includes('email')))
        return 'Official Mail ID';
    if (combined.includes('cibil') || combined.includes('transunion'))
        return 'CIBIL Report';
    if (combined.includes('crif') || combined.includes('highmark'))
        return 'CRIF High Mark Report';
    if (combined.includes('experian'))
        return 'Experian Credit Report';
    if (combined.includes('equifax'))
        return 'Equifax Credit Report';
    if (combined.includes('sanction'))
        return 'Sanction Letter';
    if (combined.includes('loan_agreement') || combined.includes('loan agreement') || combined.includes('agreement'))
        return 'Loan Agreement';
    if (combined.includes('cam_document') || combined.includes('cam_approval') || combined.includes('cam'))
        return 'CAM / Approval Document';
    const clean = (raw || '').toLowerCase().trim().replace(/^_+|_+$/g, '');
    if (clean && !['document', 'other', 'file', 'customer_document', 'doc', 'customer document'].includes(clean)) {
        return clean.replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    }
    if (fileName) {
        const cleanName = fileName
            .replace(/^https?:\/\/[^\/]+\//, '')
            .replace(/^customer_documents\//, '')
            .replace(/^uploads\//, '')
            .replace(/\.[a-zA-Z0-9]+$/, '');
        const stripped = cleanName
            .replace(/^([a-zA-Z]+-)?\d+_/g, '')
            .replace(/_pass_[a-zA-Z0-9@#$&*_-]+/g, '')
            .replace(/_\d{9,15}$/g, '')
            .replace(/[_-]+/g, ' ')
            .trim();
        if (stripped && !['document', 'doc', 'file'].includes(stripped.toLowerCase())) {
            return stripped.replace(/\b\w/g, c => c.toUpperCase());
        }
    }
    return 'Document';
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
        // Dynamic cPanel home resolution (e.g. /home/salary or from process.env.HOME)
        const homeDir = process.env.HOME || (process.cwd().match(/^(\/home\/[^/]+)/) ? process.cwd().match(/^(\/home\/[^/]+)/)[1] : null);
        if (homeDir) {
            const homeDocDir = path_1.default.join(homeDir, 'customer_documents');
            if (fs_1.default.existsSync(homeDocDir))
                dirs.add(homeDocDir);
            const homePublicDocDir = path_1.default.join(homeDir, 'public_html/customer_documents');
            if (fs_1.default.existsSync(homePublicDocDir))
                dirs.add(homePublicDocDir);
        }
        // Standard cPanel hosting paths - only if they exist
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
        // Local / relative candidates
        const localCandidates = [
            path_1.default.resolve(process.cwd(), 'customer_documents'),
            path_1.default.resolve(process.cwd(), '../customer_documents'),
            path_1.default.resolve(process.cwd(), '../../customer_documents'),
            path_1.default.resolve(__dirname, '../../customer_documents'),
            path_1.default.resolve(__dirname, '../../../customer_documents')
        ];
        for (const lc of localCandidates) {
            try {
                if (fs_1.default.existsSync(lc))
                    dirs.add(lc);
            }
            catch (_) { }
        }
        // Always ensure the active base upload dir is included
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
        // 1. Dynamic cPanel home directory (e.g. /home/salary or user running process)
        const cwd = process.cwd();
        const homeMatch = process.env.HOME || (cwd.match(/^(\/home\/[^/]+)/) ? cwd.match(/^(\/home\/[^/]+)/)[1] : null);
        if (homeMatch) {
            const cpanelDir = path_1.default.join(homeMatch, 'customer_documents');
            if (fs_1.default.existsSync(cpanelDir) || this.ensureDirExists(cpanelDir)) {
                return cpanelDir;
            }
        }
        // 2. Production cPanel standard path (/home/salary/customer_documents)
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
        // 3. Local candidates inside project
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
            // Permission denied or path uncreatable - handle gracefully without polluting error logs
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
        const formattedDate = now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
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
            createdAt: now.toISOString(),
            created_at: now.toISOString(),
            uploadedAt: now.toISOString(),
            uploaded_at: now.toISOString(),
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
    static getDocumentVerifications() {
        const map = {};
        const dirs = this.getAllUploadDirs();
        for (const d of dirs) {
            const p = path_1.default.join(d, 'doc_verifications.json');
            if (fs_1.default.existsSync(p)) {
                try {
                    const raw = fs_1.default.readFileSync(p, 'utf-8');
                    const data = JSON.parse(raw);
                    if (typeof data === 'object' && data !== null) {
                        Object.assign(map, data);
                    }
                }
                catch (_) { }
            }
        }
        return map;
    }
    static saveDocumentVerification(targetKey, status, verifiedBy, rejectionReason) {
        if (!targetKey)
            return;
        const cleanKey = String(targetKey).trim().toLowerCase();
        const verifications = this.getDocumentVerifications();
        const record = {
            key: targetKey,
            status: (status || 'VERIFIED').toUpperCase(),
            verifiedBy: verifiedBy ? `Telecaller (ID: ${verifiedBy})` : 'Telecaller',
            rejectionReason: status === 'REJECTED' ? (rejectionReason || 'Rejected by Telecaller') : null,
            updatedAt: new Date().toISOString()
        };
        verifications[cleanKey] = record;
        const baseName = path_1.default.basename(targetKey).toLowerCase();
        if (baseName && baseName !== cleanKey) {
            verifications[baseName] = record;
        }
        const dirs = this.getAllUploadDirs();
        const targetDirs = new Set();
        const baseDir = this.getUploadBaseDir();
        if (baseDir && (fs_1.default.existsSync(baseDir) || this.ensureDirExists(baseDir))) {
            targetDirs.add(baseDir);
        }
        for (const d of dirs) {
            if (fs_1.default.existsSync(d))
                targetDirs.add(d);
        }
        for (const d of targetDirs) {
            try {
                if (!fs_1.default.existsSync(d) && !this.ensureDirExists(d))
                    continue;
                const p = path_1.default.join(d, 'doc_verifications.json');
                fs_1.default.writeFileSync(p, JSON.stringify(verifications, null, 2), 'utf-8');
            }
            catch (_) { }
        }
    }
    static async listCustomerDocuments(userIds) {
        const list = [];
        const uploadDirs = this.getAllUploadDirs();
        const seenFiles = new Set();
        const cleanIds = userIds.map(u => String(u).replace(/\D/g, '')).filter(Boolean);
        const verifications = this.getDocumentVerifications();
        for (const dir of uploadDirs) {
            if (!fs_1.default.existsSync(dir))
                continue;
            try {
                const files = await fs_1.default.promises.readdir(dir);
                for (const file of files) {
                    if (seenFiles.has(file))
                        continue;
                    if (file.endsWith('.json') || file.startsWith('.'))
                        continue;
                    const matchUser = cleanIds.some(uid => file.startsWith(`${uid}_`));
                    if (matchUser) {
                        seenFiles.add(file);
                        const resolvedType = formatDocTypeTitle('', file);
                        const fileKey = file.toLowerCase();
                        const verification = verifications[fileKey] || verifications[path_1.default.basename(file).toLowerCase()];
                        const status = verification?.status || 'PENDING';
                        const rejectionReason = verification?.rejectionReason || null;
                        const verifiedBy = verification?.verifiedBy || (status === 'VERIFIED' ? 'Telecaller' : null);
                        let fileDate = new Date();
                        try {
                            const fullFilePath = path_1.default.join(dir, file);
                            if (fs_1.default.existsSync(fullFilePath)) {
                                const st = fs_1.default.statSync(fullFilePath);
                                fileDate = st.mtime || st.birthtime || fileDate;
                            }
                        }
                        catch (_) { }
                        const tsMatch = file.match(/_(\d{10,13})\.[a-zA-Z0-9]+$/);
                        if (tsMatch) {
                            const tsNum = parseInt(tsMatch[1], 10);
                            fileDate = new Date(tsNum < 10000000000 ? tsNum * 1000 : tsNum);
                        }
                        const diskFormattedDate = fileDate.toLocaleString('en-IN', {
                            timeZone: 'Asia/Kolkata',
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: true
                        });
                        list.push({
                            id: file,
                            docId: `CD-${file}`,
                            fileName: file,
                            file_name: file,
                            name: file,
                            filePath: `/customer_documents/${file}`,
                            file_path: `/customer_documents/${file}`,
                            path: `/customer_documents/${file}`,
                            url: `/customer_documents/${file}`,
                            docType: resolvedType,
                            doc_type: resolvedType,
                            type: resolvedType,
                            status: status,
                            panelVerificationStatus: status,
                            panel_verification_status: status,
                            rejectionReason: rejectionReason,
                            rejection_reason: rejectionReason,
                            verifiedBy: verifiedBy,
                            uploadedBy: file.toLowerCase().includes('telecaller') ? 'Telecaller' : (resolvedType.includes('UIDAI') ? 'UIDAI' : 'Customer'),
                            uploadedOn: diskFormattedDate,
                            createdAt: fileDate.toISOString(),
                            created_at: fileDate.toISOString(),
                            uploadedAt: fileDate.toISOString(),
                            uploaded_at: fileDate.toISOString()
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
