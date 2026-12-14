import fs from 'fs';
import path from 'path';

export function formatDocTypeTitle(raw: string = '', fileName: string = ''): string {
  const combined = `${raw || ''} ${fileName || ''}`.toLowerCase().trim();
  if (!combined) return 'Document';

  if (combined.includes('aadhaar_photo') || combined.includes('aadhar_photo') || combined.includes('uidai_photo')) return 'Aadhaar Photo (UIDAI)';
  if (combined.includes('aadhaar_card_front') || combined.includes('aadhaar_front') || combined.includes('aadhar_front') || combined.includes('aadhar_card_front') || combined.includes('aadhaar front') || combined.includes('aadhar front') || ((combined.includes('aadhaar') || combined.includes('aadhar')) && combined.includes('front'))) return 'Aadhaar Card Front';
  if (combined.includes('aadhaar_card_back') || combined.includes('aadhaar_back') || combined.includes('aadhar_back') || combined.includes('aadhar_card_back') || combined.includes('aadhaar back') || combined.includes('aadhar back') || ((combined.includes('aadhaar') || combined.includes('aadhar')) && combined.includes('back'))) return 'Aadhaar Card Back';
  if (combined.includes('aadhaar_card') || combined.includes('aadhar_card') || combined.includes('aadhaar') || combined.includes('aadhar')) return 'Aadhaar Card';

  if (combined.includes('pan_card') || combined.includes('pancard') || (combined.includes('pan') && !combined.includes('company') && !combined.includes('panel'))) return 'PAN Card';

  if (
    combined.includes('driving_license') ||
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
    combined.includes('dl_back')
  ) {
    return 'Driving License';
  }

  if (combined.includes('passport')) return 'Passport';
  if (combined.includes('voter_id') || combined.includes('voter_card') || combined.includes('votercard') || combined.includes('voterid') || combined.includes('voter') || combined.includes('epic')) return 'Voter ID';
  if (combined.includes('selfie') || combined.includes('live_photo') || combined.includes('live_selfie') || combined.includes('face_match') || combined.includes('customer_photo')) return 'Customer Live Selfie / Photo';

  if (combined.includes('latest_month_salary') || combined.includes('latest month salary') || combined.includes('current_month_salary') || combined.includes('current month salary')) return 'Latest Month Salary Slip';
  if (combined.includes('previous_month_salary') || combined.includes('previous month salary')) return 'Previous Month Salary Slip';
  if (combined.includes('salary_slip_for_month_before_last') || combined.includes('month before last') || combined.includes('month_before_last')) return 'Salary Slip (Month Before Last)';
  if (combined.includes('salary_certificate') || combined.includes('salary certificate')) return 'Salary Certificate';
  if (combined.includes('salary') || combined.includes('payslip') || combined.includes('pay_slip') || combined.includes('salary_slip') || combined.includes('salaryslip')) return 'Salary Slip';

  if (combined.includes('last_6_months_bank_statement') || combined.includes('last 6 months bank statement') || combined.includes('last_6_month_bank_statement') || combined.includes('last 6 month bank statement') || combined.includes('last_6_month') || combined.includes('last 6 month') || combined.includes('6_month')) return 'Last 6 Months Bank Statement';
  if (combined.includes('bank_statement') || combined.includes('bank statement') || combined.includes('statement') || combined.includes('bank_stmt') || combined.includes('passbook') || combined.includes('bankstatement')) return 'Bank Statement';

  if (combined.includes('electricity') || combined.includes('electric_bill') || combined.includes('power_bill') || combined.includes('light_bill')) return 'Electricity Bill';
  if (combined.includes('water_bill') || combined.includes('water bill')) return 'Water Bill';
  if (combined.includes('gas_bill') || combined.includes('gas bill')) return 'Gas Bill';
  if (combined.includes('utility') || combined.includes('utility_bill') || combined.includes('utility bill')) return 'Utility Bill (Electricity/Water/Gas)';
  if (combined.includes('rental') || combined.includes('rent_agreement') || combined.includes('rental_agreement') || combined.includes('rent agreement') || combined.includes('lease')) return 'Rental Agreement';

  if (combined.includes('latest_form_16') || combined.includes('latest form 16') || combined.includes('latest_form16')) return 'Latest Form 16';
  if (combined.includes('form_16') || combined.includes('form16') || combined.includes('form 16') || combined.includes('form-16')) return 'Form 16';
  if (combined.includes('itr') || combined.includes('income_tax') || combined.includes('tax_return') || combined.includes('income tax')) return 'ITR / Tax Return';

  if (combined.includes('cancelled_cheque') || combined.includes('canceled_cheque') || combined.includes('cheque') || combined.includes('check_leaf')) return 'Cancelled Cheque';
  if (combined.includes('noc')) return 'NOC';
  if (combined.includes('company_id') || combined.includes('employee_id') || combined.includes('office_id') || combined.includes('id_card')) return 'Company ID Card';
  if (combined.includes('joining_letter') || combined.includes('employment_letter') || combined.includes('offer_letter') || combined.includes('appointment_letter')) return 'Employment / Joining Letter';

  if (combined.includes('cibil') || combined.includes('transunion')) return 'CIBIL Report';
  if (combined.includes('crif') || combined.includes('highmark')) return 'CRIF High Mark Report';
  if (combined.includes('experian')) return 'Experian Credit Report';
  if (combined.includes('equifax')) return 'Equifax Credit Report';

  if (combined.includes('sanction')) return 'Sanction Letter';
  if (combined.includes('loan_agreement') || combined.includes('loan agreement') || combined.includes('agreement')) return 'Loan Agreement';
  if (combined.includes('cam_document') || combined.includes('cam_approval') || combined.includes('cam')) return 'CAM / Approval Document';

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

export class FileStorageService {
  static getAllUploadDirs(): string[] {
    const dirs = new Set<string>();
    const customDir = process.env.DOCUMENT_STORAGE_PATH || process.env.UPLOAD_DIR;
    if (customDir && !customDir.includes('your_username')) {
      try {
        dirs.add(path.resolve(customDir));
      } catch (_) {}
    }
    if (process.platform === 'linux' || !process.platform.startsWith('win')) {
      dirs.add((process.env.DOCUMENT_STORAGE_PATH || (fs.existsSync('/home/friendlysalary/customer_documents') ? '/home/friendlysalary/customer_documents' : '/home/friendlysalary/customer_documents')));
    }
    dirs.add(path.resolve(process.cwd(), '../../customer_documents'));
    dirs.add(path.resolve(process.cwd(), '../customer_documents'));
    dirs.add(path.resolve(process.cwd(), 'customer_documents'));
    dirs.add(path.resolve(__dirname, '../../customer_documents'));
    dirs.add(path.resolve(__dirname, '../../../customer_documents'));
    return Array.from(dirs);
  }

  static getUploadBaseDir(): string {
    const customDir = process.env.DOCUMENT_STORAGE_PATH || process.env.UPLOAD_DIR;
    if (customDir && !customDir.includes('your_username')) {
      if (!(process.platform === 'win32' && customDir.startsWith('/home/'))) {
        try {
          const resolved = path.resolve(customDir);
          this.ensureDirExists(resolved);
          return resolved;
        } catch (err) {
          console.warn('[FileStorageService] Could not initialize configured DOCUMENT_STORAGE_PATH:', err);
        }
      }
    }

    if (process.platform === 'linux' || !process.platform.startsWith('win')) {
      const cpanelHome = (process.env.DOCUMENT_STORAGE_PATH || (fs.existsSync('/home/friendlysalary/customer_documents') ? '/home/friendlysalary/customer_documents' : '/home/friendlysalary/customer_documents'));
      if (fs.existsSync(cpanelHome)) return cpanelHome;
      if (fs.existsSync('/home/friendlysalary')) {
        try {
          fs.mkdirSync(cpanelHome, { recursive: true, mode: 0o755 });
          return cpanelHome;
        } catch (_) {}
      }
      return cpanelHome;
    }

    const localDir = path.resolve(process.cwd(), 'customer_documents');
    const parentDir = path.resolve(process.cwd(), '../customer_documents');
    const grandParentDir = path.resolve(process.cwd(), '../../customer_documents');
    const distLocalDir = path.resolve(__dirname, '../../customer_documents');
    const candidatePaths = [
      grandParentDir,
      parentDir,
      localDir,
      distLocalDir,
      path.resolve(__dirname, '../../../customer_documents'),
      (process.env.DOCUMENT_STORAGE_PATH || (fs.existsSync('/home/friendlysalary/customer_documents') ? '/home/friendlysalary/customer_documents' : '/home/friendlysalary/customer_documents'))
    ];
    for (const candidate of candidatePaths) {
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
          return candidate;
        }
      } catch (_) {}
    }
    this.ensureDirExists(localDir);
    return localDir;
  }

  static ensureDirExists(dirPath: string): void {
    if (!fs.existsSync(dirPath)) {
      try {
        fs.mkdirSync(dirPath, { recursive: true, mode: 0o755 });
      } catch (e) {
        console.warn('[FileStorageService] ensureDirExists error:', e);
      }
    }
  }

  static formatMetadataFileName(
    userId: string | number,
    docType: string = 'document',
    ext: string = 'pdf',
    timestamp?: number,
    password?: string | null
  ): string {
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

  static async saveCustomerDocument(userId: string | number, docType: string, buffer: Buffer, options: any = {}): Promise<any> {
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

    const targetDirs = new Set<string>();
    targetDirs.add(baseDir);
    const allCandidates = this.getAllUploadDirs();
    for (const dir of allCandidates) {
      try {
        if (fs.existsSync(dir)) {
          this.ensureDirExists(dir);
          targetDirs.add(dir);
        }
      } catch (_) {}
    }

    for (const dir of targetDirs) {
      try {
        const targetPath = path.join(dir, fileName);
        await fs.promises.writeFile(targetPath, buffer);
      } catch (_) {}
    }

    const relativeUrl = `/customer_documents/${fileName}`;
    return {
      id: Date.now(),
      docId: `CD-${userId}-${Date.now()}`,
      leadId: `GP-LEAD-${userId}`,
      docType: formatDocTypeTitle(docType),
      type: formatDocTypeTitle(docType),
      name: fileName,
      fileName,
      file_name: fileName,
      filePath: relativeUrl,
      file_path: relativeUrl,
      path: relativeUrl,
      filePassword: password,
      uploadedBy: options.uploadedBy || 'Customer',
      uploadedOn: formattedDate,
      url: relativeUrl,
      secure_url: relativeUrl,
      previewUrl: relativeUrl,
      downloadUrl: relativeUrl,
      size: buffer.length
    };
  }

  static async uploadBuffer(buffer: Buffer, options: any = {}): Promise<any> {
    return this.saveCustomerDocument(options.userId || '0', options.docType || 'document', buffer, options);
  }

  static getDocumentVerifications(): Record<string, any> {
    const map: Record<string, any> = {};
    const dirs = this.getAllUploadDirs();
    for (const d of dirs) {
      const p = path.join(d, 'doc_verifications.json');
      if (fs.existsSync(p)) {
        try {
          const raw = fs.readFileSync(p, 'utf-8');
          const data = JSON.parse(raw);
          if (typeof data === 'object' && data !== null) {
            Object.assign(map, data);
          }
        } catch (_) {}
      }
    }
    return map;
  }

  static saveDocumentVerification(targetKey: string, status: string, verifiedBy?: any, rejectionReason?: string | null): void {
    if (!targetKey) return;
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
    const baseName = path.basename(targetKey).toLowerCase();
    if (baseName && baseName !== cleanKey) {
      verifications[baseName] = record;
    }

    const dirs = this.getAllUploadDirs();
    const targetDirs = new Set<string>();
    targetDirs.add(this.getUploadBaseDir());
    for (const d of dirs) {
      if (fs.existsSync(d)) targetDirs.add(d);
    }

    for (const d of targetDirs) {
      try {
        this.ensureDirExists(d);
        const p = path.join(d, 'doc_verifications.json');
        fs.writeFileSync(p, JSON.stringify(verifications, null, 2), 'utf-8');
      } catch (err: any) {
        console.warn('[FileStorageService] saveDocumentVerification disk write note:', err?.message);
      }
    }
  }

  static async listCustomerDocuments(userIds: string[]): Promise<any[]> {
    const list: any[] = [];
    const uploadDirs = this.getAllUploadDirs();
    const seenFiles = new Set<string>();
    const cleanIds = userIds.map(u => String(u).replace(/\D/g, '')).filter(Boolean);
    const verifications = this.getDocumentVerifications();

    for (const dir of uploadDirs) {
      if (!fs.existsSync(dir)) continue;
      try {
        const files = await fs.promises.readdir(dir);
        for (const file of files) {
          if (seenFiles.has(file)) continue;
          if (file.endsWith('.json') || file.startsWith('.')) continue;
          const matchUser = cleanIds.some(uid => file.startsWith(`${uid}_`));
          if (matchUser) {
            seenFiles.add(file);
            const resolvedType = formatDocTypeTitle('', file);
            const fileKey = file.toLowerCase();
            const verification = verifications[fileKey] || verifications[path.basename(file).toLowerCase()];
            const status = verification?.status || 'PENDING';
            const rejectionReason = verification?.rejectionReason || null;
            const verifiedBy = verification?.verifiedBy || (status === 'VERIFIED' ? 'Telecaller' : null);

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
              uploadedBy: file.toLowerCase().includes('telecaller') ? 'Telecaller' : (resolvedType.includes('UIDAI') ? 'UIDAI' : 'Customer')
            });
          }
        }
      } catch (_) {}
    }
    return list;
  }

  static getLocalDiskPath(filePathOrName: string): string | null {
    if (!filePathOrName) return null;
    const clean = String(filePathOrName).trim();
    if (path.isAbsolute(clean) && fs.existsSync(clean)) {
      return clean;
    }
    const fileName = path.basename(clean.split('?')[0]);
    const dirs = this.getAllUploadDirs();
    for (const d of dirs) {
      const candidate1 = path.join(d, fileName);
      if (fs.existsSync(candidate1)) return candidate1;
      const candidate2 = path.join(d, clean.replace(/^[/\\]+/, ''));
      if (fs.existsSync(candidate2)) return candidate2;
    }
    return path.join(this.getUploadBaseDir(), fileName);
  }

  static async uploadBase64(base64String: string, options: any = {}): Promise<any> {
    if (!base64String || typeof base64String !== 'string') {
      throw new Error('[FileStorageService] Invalid base64 string provided for upload.');
    }

    const match = base64String.match(/^data:([a-zA-Z0-9]+\/[a-zA-Z0-9-.+]+);base64,/);
    let mimeExt = options.ext;
    let mimeType = options.mimeType;
    if (match && match[1]) {
      mimeType = mimeType || match[1];
      const mime = match[1].toLowerCase();
      if (mime.includes('pdf')) mimeExt = mimeExt || 'pdf';
      else if (mime.includes('jpeg') || mime.includes('jpg')) mimeExt = mimeExt || 'jpg';
      else if (mime.includes('png')) mimeExt = mimeExt || 'png';
      else if (mime.includes('webp')) mimeExt = mimeExt || 'webp';
    }

    if (!mimeExt && options.fileName) {
      const extMatch = options.fileName.match(/\.([a-zA-Z0-9]+)$/);
      if (extMatch) mimeExt = extMatch[1].toLowerCase();
    }

    const cleanBase64 = base64String.replace(/^data:.*?;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    return this.saveCustomerDocument(options.userId || '0', options.docType || 'document', buffer, {
      ...options,
      ext: mimeExt || 'pdf',
      mimeType: mimeType || (mimeExt === 'jpg' ? 'image/jpeg' : mimeExt === 'png' ? 'image/png' : 'application/pdf')
    });
  }

  static async deleteFile(filePathOrUrl: string): Promise<boolean> {
    try {
      if (!filePathOrUrl) return false;
      const localPath = this.getLocalDiskPath(filePathOrUrl);
      if (localPath && fs.existsSync(localPath)) {
        await fs.promises.unlink(localPath);
        return true;
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  static getFilePreviewUrl(url: string): string {
    if (!url) return '';
    return url;
  }
}

export const CloudinaryService = FileStorageService;
export default FileStorageService;
