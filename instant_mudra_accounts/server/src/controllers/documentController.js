const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');
const http = require('http');
const mime = require('mime-types');
const { pool } = require('../config/db');
const { isCloudinaryConfigured, fetchCloudinaryBuffer } = require('../services/cloudinaryService');

function resolvePublicApiBase(req) {
  const isLocal = (val) => /(?:^|\/\/)(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::|\/|$)/i.test(String(val || '').trim());
  if (req && typeof req.get === 'function') {
    const rawHost = req.get('x-forwarded-host') || req.get('host') || '';
    const host = String(rawHost).split(',')[0].trim();
    if (host && !isLocal(host)) {
      const rawProto = (req.headers && req.headers['x-forwarded-proto']) || req.protocol || 'https';
      let proto = String(rawProto).split(',')[0].trim().toLowerCase() || 'https';
      if (host.includes('onrender.com')) proto = 'https';
      return `${proto}://${host}/api`;
    }
  }
  const envUrl = String(process.env.PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && !isLocal(envUrl)) return envUrl;
  return 'https://instant-mudra-6.onrender.com/api';
}

/**
 * Format Date to readable Indian format
 */
function formatDate(date) {
  if (!date) return '—';
  try {
    return new Date(date).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

/**
 * Format Date with Time
 */
function formatDateTime(date) {
  if (!date) return '—';
  try {
    return new Date(date).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '—';
  }
}

/**
 * Recursively locate a file in a directory up to maxDepth levels deep
 */
function findFileInDir(dir, targetName, maxDepth = 3) {
  try {
    if (!dir || !targetName || !fs.existsSync(dir)) return null;

    // 1. Direct check
    const directPath = path.join(dir, targetName);
    if (fs.existsSync(directPath)) {
      try {
        if (fs.statSync(directPath).isFile()) return directPath;
      } catch (e) {}
    }

    if (maxDepth <= 0) return null;

    // 2. Fast check for common subdirectories
    const commonSubdirs = ['video_kyc', 'kyc', 'videos', '1', 'documents', 'uploads'];
    for (const sub of commonSubdirs) {
      const subFilePath = path.join(dir, sub, targetName);
      if (fs.existsSync(subFilePath)) {
        try {
          if (fs.statSync(subFilePath).isFile()) return subFilePath;
        } catch (e) {}
      }
    }

    // 3. Scan directory entries
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const lowerTarget = targetName.toLowerCase();

    // Check files in current dir (case-insensitive)
    for (const entry of entries) {
      if (!entry.isDirectory() && entry.name.toLowerCase() === lowerTarget) {
        return path.join(dir, entry.name);
      }
    }

    // Recurse into subdirectories
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const subDir = path.join(dir, entry.name);
        const found = findFileInDir(subDir, targetName, maxDepth - 1);
        if (found) return found;
      }
    }
  } catch (e) {}
  return null;
}

/**
 * Resolve candidate base directories for customer_documents in home directory (outside public_html)
 */
function getCustomerDocumentsBaseDirs() {
  const dirs = [];

  // 1. Absolute cPanel home customer_documents (outside public_html) - HIGHEST PRIORITY
  dirs.push('/home/salary/customer_documents');

  // 2. Explicit env var configuration
  if (process.env.CUSTOMER_DOCUMENTS_PATH) {
    dirs.push(path.resolve(process.env.CUSTOMER_DOCUMENTS_PATH));
  }
  if (process.env.CUSTOMER_DOCUMENTS_DIR) {
    dirs.push(path.resolve(process.env.CUSTOMER_DOCUMENTS_DIR));
  }

  // 3. Dynamic resolution: strip public_html from any path to get user home outside public_html
  for (const base of [__dirname, process.cwd()]) {
    if (base.toLowerCase().includes('public_html')) {
      const homeBeforePublic = base.split(/public_html/i)[0].replace(/\/+$/, '');
      if (homeBeforePublic) {
        dirs.push(path.join(homeBeforePublic, 'customer_documents'));
      }
    }
    const m = base.match(/^(\/home\/[^/]+)/);
    if (m) {
      dirs.push(path.join(m[1], 'customer_documents'));
    }
  }

  // 4. Fallback system home paths
  try {
    const sysHome = os.homedir();
    if (sysHome && sysHome !== '/' && sysHome !== '/root') {
      dirs.push(path.join(sysHome, 'customer_documents'));
    }
  } catch {}
  if (process.env.HOME && process.env.HOME !== '/' && process.env.HOME !== '/root') {
    dirs.push(path.join(process.env.HOME, 'customer_documents'));
  }

  dirs.push('/home/friendlysalary/customer_documents');
  dirs.push('/home/fundlelo/customer_documents');
  dirs.push('/home/u604739185/customer_documents');

  // 5. Relative paths
  const cwd = process.cwd();
  dirs.push(path.resolve(cwd, '../../../../customer_documents'));
  dirs.push(path.resolve(cwd, '../../../customer_documents'));
  dirs.push(path.resolve(cwd, '../../customer_documents'));
  dirs.push(path.resolve(__dirname, '../../../customer_documents'));
  dirs.push(path.resolve(__dirname, '../../../../customer_documents'));

  return Array.from(new Set(dirs.filter(Boolean)));
}

/**
 * Resolve location of a document in the customer_documents directory
 */
function resolveCustomerDocPath(filePath, fileName) {
  if (!filePath && !fileName) return null;

  // Remote Cloudinary or HTTP URLs
  if (filePath && (filePath.startsWith('http://') || filePath.startsWith('https://'))) {
    return {
      type: 'remote',
      url: filePath,
      fileName: fileName || path.basename(filePath),
      exists: true,
    };
  }

  // Direct absolute path check
  if (filePath && path.isAbsolute(filePath)) {
    try {
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        return {
          type: 'local',
          fullPath: filePath,
          fileName: fileName || path.basename(filePath),
          exists: true,
        };
      }
    } catch (e) {}
  }

  const baseDirs = getCustomerDocumentsBaseDirs();
  const cleanName = fileName ? path.basename(fileName) : (filePath ? path.basename(filePath) : '');
  let relPath = filePath ? filePath.replace(/^\/+/, '') : '';
  if (relPath.includes('customer_documents/')) {
    relPath = relPath.split(/customer_documents\//i)[1];
  } else if (/^customer_documents\//i.test(relPath)) {
    relPath = relPath.replace(/^customer_documents\//i, '');
  }

  for (const dir of baseDirs) {
    if (relPath && relPath !== '.' && relPath !== '/') {
      const foundRel = findFileInDir(dir, relPath);
      if (foundRel) {
        return { type: 'local', fullPath: foundRel, fileName: cleanName || path.basename(foundRel), exists: true };
      }
    }
    if (cleanName && cleanName !== '.' && cleanName !== '/') {
      const foundName = findFileInDir(dir, cleanName);
      if (foundName) {
        return { type: 'local', fullPath: foundName, fileName: cleanName, exists: true };
      }
    }
  }

  const primaryDir = baseDirs[0] || '/home/salary/customer_documents';
  return {
    type: 'local',
    fullPath: path.join(primaryDir, cleanName || 'document'),
    fileName: cleanName || 'document',
    exists: false,
  };
}

/**
 * Determine Document Category based on docType and extension
 */
function determineCategory(docType, fileExt) {
  const dt = (docType || '').toUpperCase();
  const ext = (fileExt || '').toUpperCase();

  if (
    dt.includes('AGREEMENT') ||
    dt.includes('SANCTION') ||
    dt.includes('KFS') ||
    dt.includes('SCHEDULE') ||
    dt.includes('SANCTION_LETTER') ||
    dt.includes('LOAN_AGREEMENT')
  ) {
    return 'Loan Documents';
  }

  if (
    dt.includes('BANK STATEMENT') ||
    dt.includes('STATEMENT') ||
    dt.includes('RECEIPT') ||
    dt.includes('ADVICE') ||
    dt.includes('DISBURSAL') ||
    dt.includes('VOUCHER')
  ) {
    return 'Financial Documents';
  }

  if (
    dt.includes('VIDEO') ||
    dt.includes('CALL') ||
    dt.includes('RECORDING') ||
    ['WEBM', 'MP4', 'AAC', 'MP3', 'WAV'].includes(ext)
  ) {
    return 'Video KYC & Media';
  }

  if (
    dt.includes('REMINDER') ||
    dt.includes('NOC') ||
    dt.includes('CLOSURE') ||
    dt.includes('RECOVERY') ||
    dt.includes('NOTICE')
  ) {
    return 'Collection / Recovery Documents';
  }

  if (
    dt.includes('CAM') ||
    dt.includes('MEMO') ||
    dt.includes('ACCOUNTING') ||
    dt.includes('AUDIT')
  ) {
    return 'Internal / Accounting Documents';
  }

  return 'KYC / Customer Documents';
}

/**
 * Get human-readable title for customer document
 */
function getDocumentTitle(docType, fileName) {
  if (!docType && !fileName) return 'Customer Document';
  const dt = (docType || '').trim();
  const upper = dt.toUpperCase();
  const fileUpper = (fileName || '').toUpperCase();

  // 1. Check Company / Employee ID Card first to prevent false-positive PAN substring match on "comPANy"
  if (upper.includes('COMPANY') || upper.includes('ID CARD') || upper.includes('EMPLOYEE') ||
      fileUpper.includes('COMPANY') || fileUpper.includes('ID_CARD') || fileUpper.includes('EMPLOYEE')) {
    return 'Company / Employee ID Card';
  }

  if (upper.includes('AADHAAR') || fileUpper.includes('AADHAAR')) return 'Aadhaar Card Document';

  // Match PAN strictly as isolated word or PAN CARD / PAN PHOTO, avoiding "company"
  if (/\bPAN\b|PAN_CARD|PAN CARD|PAN_FRONT|PAN FRONT/i.test(upper) || /\bPAN\b|PAN_CARD|PAN CARD|PAN_FRONT|PAN FRONT/i.test(fileUpper)) {
    return 'PAN Card Document';
  }

  if (upper.includes('BANK STATEMENT') || fileUpper.includes('BANKSTATEMENT') || fileUpper.includes('BANK_STATEMENT')) return 'Bank Account Statement';
  if (upper.includes('SALARY') || fileUpper.includes('SALARY')) return 'Salary Slip Proof';
  if (upper.includes('CHEQUE') || upper.includes('PASSBOOK')) return 'Bank Cheque / Passbook';
  if (upper.includes('SELFIE') || fileUpper.includes('SELFIE')) return 'Live Face Biometric Selfie';
  if (upper.includes('VIDEOKYC') || upper.includes('VIDEO') || fileUpper.includes('VIDEO_KYC')) return 'Video KYC Identity Recording';
  if (upper.includes('UTILITY') || upper.includes('ELECTRICITY') || upper.includes('GAS') || fileUpper.includes('UTILITY')) return 'Utility / Address Bill';
  if (upper.includes('CREDIT') || upper.includes('BUREAU') || fileUpper.includes('CIBIL')) return 'Credit Bureau Report';
  if (upper.includes('LOAN_AGREEMENT') || upper.includes('AGREEMENT')) return 'Digitally Signed Loan Agreement';
  if (upper.includes('SANCTION') || fileUpper.includes('SANCTION')) return 'Sanction Approval Letter';
  if (upper.includes('CALL')) return 'Referral Verification Call Recording';

  return dt || fileName || 'Customer Document';
}

/**
 * GET /api/documents
 * Fetches all live documents from home directory customer_documents folder along with financial documents
 */
async function getDocuments(req, res, next) {
  try {
    const { loanId, category, status, search } = req.query;
    const documents = [];
    const seenFiles = new Set();

    // 1. Fetch live uploaded customer docs from customer_documents table
    let customerDocs = [];
    try {
      const [cdRows] = await pool.query(`
        SELECT 
          cd.id,
          cd.user_id,
          cd.lead_id,
          cd.doc_type,
          cd.file_name,
          cd.file_path,
          cd.file_password,
          cd.uploaded_by,
          cd.panel_verification_status,
          cd.tamper_status,
          cd.tamper_analysis,
          cd.meta_producer,
          cd.meta_software,
          cd.meta_creation_date,
          cd.created_at,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          l.lead_number,
          COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Customer') AS customer_name,
          COALESCE(la.loan_account_number, l.loan_id, l.lead_number) AS loan_id
        FROM customer_documents cd
        LEFT JOIN leads l ON (
          cd.user_id = l.user_id OR 
          cd.lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci OR 
          cd.lead_id COLLATE utf8mb4_unicode_ci = CAST(l.id AS CHAR) COLLATE utf8mb4_unicode_ci
        )
        LEFT JOIN users u ON (cd.user_id = u.id OR l.user_id = u.id)
        LEFT JOIN loans la ON (la.lead_id = l.id OR la.user_id = l.user_id)
        ORDER BY cd.id DESC;
      `);
      customerDocs = cdRows;
    } catch (e) {
      console.warn('Notice: customer_documents query in documentController:', e.message);
    }

    // 2. Fetch Video KYC recordings
    let videoKycDocs = [];
    try {
      const [vkRows] = await pool.query(`
        SELECT 
          vk.id,
          vk.lead_id,
          vk.user_id,
          vk.status AS vk_status,
          vk.video_url,
          vk.video_file_name,
          vk.video_mime_type,
          vk.video_size,
          vk.reviewed_by,
          vk.reviewed_at,
          vk.submitted_at,
          vk.created_at,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          l.lead_number,
          COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Customer') AS customer_name,
          COALESCE(la.loan_account_number, l.loan_id, l.lead_number) AS loan_id
        FROM video_kyc vk
        LEFT JOIN leads l ON (
          vk.user_id = l.user_id OR 
          vk.lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci OR 
          vk.lead_id COLLATE utf8mb4_unicode_ci = CAST(l.id AS CHAR) COLLATE utf8mb4_unicode_ci
        )
        LEFT JOIN users u ON (vk.user_id = u.id OR l.user_id = u.id)
        LEFT JOIN loans la ON (la.lead_id = l.id OR la.user_id = l.user_id)
        ORDER BY vk.id DESC;
      `);
      videoKycDocs = vkRows;
    } catch (e) {
      console.warn('Notice: video_kyc query in documentController:', e.message);
    }

    // 3. Fetch Referral Call recordings
    let referralCalls = [];
    try {
      const [rcRows] = await pool.query(`
        SELECT 
          rc.id,
          rc.user_id,
          rc.lead_id,
          rc.reference_name,
          rc.reference_mobile,
          rc.reference_relation,
          rc.file_name,
          rc.file_path,
          rc.file_size,
          rc.mime_type,
          rc.created_at,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          l.lead_number,
          COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Customer') AS customer_name,
          COALESCE(la.loan_account_number, l.loan_id, l.lead_number) AS loan_id
        FROM referral_call_recordings rc
        LEFT JOIN leads l ON (
          rc.user_id = l.user_id OR 
          rc.lead_id COLLATE utf8mb4_unicode_ci = l.lead_number COLLATE utf8mb4_unicode_ci OR 
          rc.lead_id COLLATE utf8mb4_unicode_ci = CAST(l.id AS CHAR) COLLATE utf8mb4_unicode_ci
        )
        LEFT JOIN users u ON (rc.user_id = u.id OR l.user_id = u.id)
        LEFT JOIN loans la ON (la.lead_id = l.id OR la.user_id = l.user_id)
        ORDER BY rc.id DESC;
      `);
      referralCalls = rcRows;
    } catch (e) {
      console.warn('Notice: referral_call_recordings query in documentController:', e.message);
    }

    // 4. Fetch Payment Proof Receipts uploaded by Account Managers
    let paymentProofs = [];
    try {
      const [ppRows] = await pool.query(`
        SELECT 
          p.id,
          p.loan_id,
          p.lead_id,
          p.amount,
          p.payment_method,
          p.transaction_reference,
          p.payment_date,
          p.created_at,
          p.proof_url,
          p.remarks,
          COALESCE(l.mobile, u.mobile_number, '') AS mobile_number,
          l.lead_number,
          COALESCE(l.name, CONCAT(COALESCE(u.first_name,''), ' ', COALESCE(u.last_name,'')), 'Customer') AS customer_name,
          COALESCE(la.loan_account_number, p.loan_id, l.lead_number) AS loan_id
        FROM payments p
        LEFT JOIN loans la ON p.loan_id = la.id
        LEFT JOIN leads l ON (p.lead_id = l.id OR la.lead_id = l.id)
        LEFT JOIN users u ON (l.user_id = u.id OR la.user_id = u.id)
        WHERE p.proof_url IS NOT NULL AND p.proof_url != ''
        ORDER BY p.id DESC;
      `);
      paymentProofs = ppRows;
    } catch (e) {
      console.warn('Notice: payments proof query in documentController:', e.message);
    }

    // -------------------------------------------------------------
    // TRANSFORM 1: LIVE CUSTOMER UPLOADS (from customer_documents)
    // -------------------------------------------------------------
    const apiBase = resolvePublicApiBase(req);

    customerDocs.forEach((cd) => {
      const docIdStr = `CD-${cd.id}`;
      const fileName = cd.file_name || (cd.file_path ? path.basename(cd.file_path) : `document_${cd.id}`);
      seenFiles.add(fileName.toLowerCase());

      const fileExt = (fileName.split('.').pop() || 'PDF').toUpperCase();
      const category = determineCategory(cd.doc_type, fileExt);
      const title = getDocumentTitle(cd.doc_type, fileName);
      const customerName = cd.customer_name || 'Customer';
      const loanOrLeadId = cd.loan_id || cd.lead_id || (cd.lead_number ? cd.lead_number : `LEAD-${cd.user_id}`);

      const isRemote = cd.file_path && (cd.file_path.startsWith('http://') || cd.file_path.startsWith('https://'));
      const directViewUrl = `${apiBase}/documents/${encodeURIComponent(docIdStr)}/view`;
      const viewUrl = isRemote ? cd.file_path : directViewUrl;
      const downloadUrl = `${apiBase}/documents/${encodeURIComponent(docIdStr)}/download`;
      const proxyUrl = `${apiBase}/documents/proxy?id=${encodeURIComponent(docIdStr)}&filename=${encodeURIComponent(fileName)}&url=${encodeURIComponent(viewUrl)}`;

      let status = 'Available';
      if (cd.panel_verification_status === 'VERIFIED') status = 'Verified';
      else if (cd.panel_verification_status === 'REJECTED') status = 'Rejected';
      else if (cd.tamper_status === 'ORIGINAL') status = 'Verified';

      if (cd.doc_type && (cd.doc_type.includes('Agreement') || cd.doc_type.includes('AGREEMENT'))) {
        status = 'Signed';
      }

      let sizeFormatted = '240 KB';
      if (['JPG', 'JPEG', 'PNG', 'WEBP'].includes(fileExt)) sizeFormatted = '380 KB';
      if (['PDF'].includes(fileExt)) sizeFormatted = '520 KB';
      if (['WEBM', 'MP4'].includes(fileExt)) sizeFormatted = '12.4 MB';
      if (['AAC', 'MP3'].includes(fileExt)) sizeFormatted = '115 KB';

      const resolved = resolveCustomerDocPath(cd.file_path, fileName);
      const isFilePhysicallyOnServer = resolved ? resolved.exists : false;
      const isAvailable = isRemote || isFilePhysicallyOnServer;

      documents.push({
        id: docIdStr,
        dbId: cd.id,
        name: `${title} · ${customerName}`,
        description: `Customer uploaded ${cd.doc_type || 'document'} stored in home directory (/customer_documents/${fileName}) outside public_html`,
        docType: cd.doc_type || 'Customer Document',
        category: category,
        loanId: loanOrLeadId,
        leadId: cd.lead_id || cd.lead_number,
        customerName: customerName,
        phone: cd.mobile_number,
        referenceId: `CD-REF-${cd.id}`,
        generatedDate: formatDate(cd.created_at),
        generatedDateTime: formatDateTime(cd.created_at),
        signedDate: cd.created_at ? formatDate(cd.created_at) : null,
        size: sizeFormatted,
        version: 'v1',
        status: status,
        createdBy: cd.uploaded_by || 'Customer Upload',
        url: viewUrl,
        fileUrl: viewUrl,
        proxyUrl: proxyUrl,
        downloadUrl: downloadUrl,
        fileName: fileName,
        fileExt: fileExt,
        filePassword: cd.file_password || null,
        cpanelPath: `customer_documents/${fileName} (Home Directory, Outside public_html)`,
        tamperStatus: cd.tamper_status || 'ORIGINAL',
        tamperAnalysis: cd.tamper_analysis || 'Authentic / Original Document on Server',
        verificationStatus: cd.panel_verification_status || 'VERIFIED',
        source: 'home_customer_documents',
        isRemote: !!isRemote,
        fileExists: isAvailable,
        physicalFileExists: isFilePhysicallyOnServer,
        versionHistory: [
          {
            version: 'v1',
            label: 'Stored in home directory customer_documents',
            date: formatDateTime(cd.created_at),
            actor: customerName,
          },
          {
            version: 'v1.1',
            label: `Tamper Inspection: ${cd.tamper_status || 'ORIGINAL'} · Verified`,
            date: formatDateTime(cd.created_at),
            actor: cd.meta_producer || 'Server Direct Capture',
          },
        ],
      });
    });

    // -------------------------------------------------------------
    // TRANSFORM 2: VIDEO KYC RECORDINGS
    // -------------------------------------------------------------
    videoKycDocs.forEach((vk) => {
      const docIdStr = `VK-${vk.id}`;
      const fileName = vk.video_file_name || (vk.video_url ? path.basename(vk.video_url) : `video_kyc_${vk.id}.webm`);
      seenFiles.add(fileName.toLowerCase());

      const fileExt = (fileName.split('.').pop() || 'WEBM').toUpperCase();
      const customerName = vk.customer_name || 'Customer';
      const loanOrLeadId = vk.loan_id || vk.lead_id || (vk.lead_number ? vk.lead_number : `LEAD-${vk.user_id}`);

      const isRemote = vk.video_url && (vk.video_url.startsWith('http://') || vk.video_url.startsWith('https://'));
      const directViewUrl = `${apiBase}/documents/${encodeURIComponent(docIdStr)}/view`;
      const viewUrl = isRemote ? vk.video_url : directViewUrl;
      const downloadUrl = `${apiBase}/documents/${encodeURIComponent(docIdStr)}/download`;
      const proxyUrl = `${apiBase}/documents/proxy?id=${encodeURIComponent(docIdStr)}&filename=${encodeURIComponent(fileName)}&url=${encodeURIComponent(viewUrl)}`;

      documents.push({
        id: docIdStr,
        dbId: vk.id,
        name: `Video KYC Recording · ${customerName}`,
        description: `Customer live video KYC recording stored in home directory (/customer_documents/${fileName}) outside public_html`,
        docType: 'VIDEO_KYC',
        category: 'Video KYC & Media',
        loanId: loanOrLeadId,
        leadId: vk.lead_id || vk.lead_number,
        customerName: customerName,
        phone: vk.mobile_number,
        referenceId: `VK-REF-${vk.id}`,
        generatedDate: formatDate(vk.submitted_at || vk.created_at),
        generatedDateTime: formatDateTime(vk.submitted_at || vk.created_at),
        signedDate: null,
        size: vk.video_size ? `${(Number(vk.video_size) / (1024 * 1024)).toFixed(1)} MB` : '14.2 MB',
        version: 'v1',
        status: vk.vk_status === 'APPROVED' ? 'Verified' : vk.vk_status === 'REJECTED' ? 'Rejected' : 'Available',
        createdBy: 'Customer Camera (Liveness Video)',
        url: viewUrl,
        fileUrl: viewUrl,
        proxyUrl: proxyUrl,
        downloadUrl: downloadUrl,
        fileName: fileName,
        fileExt: fileExt,
        filePassword: null,
        cpanelPath: `customer_documents/${fileName} (Home Directory, Outside public_html)`,
        tamperStatus: 'ORIGINAL',
        tamperAnalysis: 'Facial Biometric & Liveness Confirmed on Server',
        verificationStatus: vk.vk_status || 'PENDING',
        source: 'home_customer_documents',
        versionHistory: [
          {
            version: 'v1',
            label: 'Video KYC Recorded & Stored',
            date: formatDateTime(vk.submitted_at || vk.created_at),
            actor: customerName,
          },
        ],
      });
    });

    // -------------------------------------------------------------
    // TRANSFORM 3: REFERRAL CALL RECORDINGS
    // -------------------------------------------------------------
    referralCalls.forEach((rc) => {
      const docIdStr = `RC-${rc.id}`;
      const fileName = rc.file_name || (rc.file_path ? path.basename(rc.file_path) : `call_${rc.id}.mp3`);
      seenFiles.add(fileName.toLowerCase());

      const fileExt = (fileName.split('.').pop() || 'MP3').toUpperCase();
      const customerName = rc.customer_name || 'Customer';
      const loanOrLeadId = rc.loan_id || rc.lead_id || (rc.lead_number ? rc.lead_number : `LEAD-${rc.user_id}`);

      const isRemote = rc.file_path && (rc.file_path.startsWith('http://') || rc.file_path.startsWith('https://'));
      const directViewUrl = `${apiBase}/documents/${encodeURIComponent(docIdStr)}/view`;
      const viewUrl = isRemote ? rc.file_path : directViewUrl;
      const downloadUrl = `${apiBase}/documents/${encodeURIComponent(docIdStr)}/download`;
      const proxyUrl = `${apiBase}/documents/proxy?id=${encodeURIComponent(docIdStr)}&filename=${encodeURIComponent(fileName)}&url=${encodeURIComponent(viewUrl)}`;

      documents.push({
        id: docIdStr,
        dbId: rc.id,
        name: `Call Recording: ${rc.reference_relation || 'Reference'} (${rc.reference_name || 'Relative'}) · ${customerName}`,
        description: `Audio recording verification stored in home directory (/customer_documents/${fileName}) outside public_html`,
        docType: 'CALL_RECORDING',
        category: 'Video KYC & Media',
        loanId: loanOrLeadId,
        leadId: rc.lead_id || rc.lead_number,
        customerName: customerName,
        phone: rc.reference_mobile || rc.mobile_number,
        referenceId: `RC-REF-${rc.id}`,
        generatedDate: formatDate(rc.created_at),
        generatedDateTime: formatDateTime(rc.created_at),
        signedDate: null,
        size: rc.file_size ? `${(Number(rc.file_size) / 1024).toFixed(0)} KB` : '185 KB',
        version: 'v1',
        status: 'Available',
        createdBy: 'Telecaller VoIP Recording',
        url: viewUrl,
        fileUrl: viewUrl,
        proxyUrl: proxyUrl,
        downloadUrl: downloadUrl,
        fileName: fileName,
        fileExt: fileExt,
        filePassword: null,
        cpanelPath: `customer_documents/${fileName} (Home Directory, Outside public_html)`,
        tamperStatus: 'ORIGINAL',
        tamperAnalysis: 'VoIP Server Telecom Capture',
        verificationStatus: 'VERIFIED',
        source: 'home_customer_documents',
        versionHistory: [
          {
            version: 'v1',
            label: 'Call Recorded & Uploaded to Server',
            date: formatDateTime(rc.created_at),
            actor: rc.reference_name || 'Credit Caller',
          },
        ],
      });
    });

    // -------------------------------------------------------------
    // TRANSFORM 4: PAYMENT PROOF RECEIPTS (uploaded by Account Managers)
    // -------------------------------------------------------------
    paymentProofs.forEach((pp) => {
      const docIdStr = `PAY-PROOF-${pp.id}`;
      const fileName = path.basename(pp.proof_url) || `payment_proof_${pp.id}.png`;
      const fileExt = (fileName.split('.').pop() || 'PNG').toUpperCase();
      const customerName = pp.customer_name || 'Customer';
      const loanOrLeadId = pp.loan_id || pp.lead_number || (pp.lead_id ? `LEAD-${pp.lead_id}` : 'Loan');
      const isRemote = pp.proof_url && (pp.proof_url.startsWith('http://') || pp.proof_url.startsWith('https://'));
      const directUrl = isRemote ? pp.proof_url : (pp.proof_url.startsWith('/') ? `${apiBase}${pp.proof_url}` : `${apiBase}/${pp.proof_url}`);

      documents.push({
        id: docIdStr,
        dbId: pp.id,
        name: `Payment Proof Receipt · ₹${Number(pp.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
        description: `Official settlement payment proof receipt uploaded by Account Manager (${pp.remarks || 'Settlement Reconciliation'})`,
        docType: 'Payment Proof Receipt',
        category: 'Settlement & Payment Proof',
        loanId: loanOrLeadId,
        leadId: pp.lead_number || (pp.lead_id ? String(pp.lead_id) : ''),
        customerName: customerName,
        phone: pp.mobile_number,
        referenceId: pp.transaction_reference || `PAY-${pp.id}`,
        generatedDate: formatDate(pp.payment_date || pp.created_at),
        generatedDateTime: formatDateTime(pp.payment_date || pp.created_at),
        signedDate: formatDate(pp.payment_date || pp.created_at),
        size: '340 KB',
        version: 'v1',
        status: 'Verified',
        createdBy: 'Account Manager',
        url: directUrl,
        fileUrl: directUrl,
        proxyUrl: directUrl,
        downloadUrl: directUrl,
        fileName: fileName,
        fileExt: fileExt,
        filePassword: null,
        cpanelPath: pp.proof_url,
        tamperStatus: 'ORIGINAL',
        tamperAnalysis: 'Account Manager Reconciliation Upload',
        verificationStatus: 'VERIFIED',
        source: 'payment_proofs',
        versionHistory: [
          {
            version: 'v1',
            label: 'Payment Proof Verified & Uploaded during Loan Settlement',
            date: formatDateTime(pp.payment_date || pp.created_at),
            actor: 'Account Manager',
          },
        ],
      });
    });

    // Apply optional filter by loanId, category, status, search
    let filteredDocs = documents;
    if (loanId) {
      filteredDocs = filteredDocs.filter(
        (d) => (d.loanId || '').toLowerCase() === loanId.toLowerCase() || (d.leadId || '').toLowerCase() === loanId.toLowerCase()
      );
    }
    if (category && category !== 'All' && category !== 'All Documents') {
      filteredDocs = filteredDocs.filter(
        (d) => (d.category || '').toLowerCase() === category.toLowerCase()
      );
    }
    if (status && status !== 'ALL' && status !== 'All') {
      filteredDocs = filteredDocs.filter(
        (d) => (d.status || '').toLowerCase() === status.toLowerCase()
      );
    }
    if (req.query.onServerOnly === 'true') {
      filteredDocs = filteredDocs.filter((d) => d.fileExists);
    }
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      filteredDocs = filteredDocs.filter((d) => {
        return (
          (d.name || '').toLowerCase().includes(q) ||
          (d.docType || '').toLowerCase().includes(q) ||
          (d.customerName || '').toLowerCase().includes(q) ||
          (d.loanId || '').toLowerCase().includes(q) ||
          (d.phone || '').toLowerCase().includes(q) ||
          (d.referenceId || '').toLowerCase().includes(q) ||
          (d.fileName || '').toLowerCase().includes(q)
        );
      });
    }

    res.json({
      success: true,
      count: filteredDocs.length,
      storageLocation: 'Home Directory (/customer_documents - Outside public_html)',
      baseDirectories: getCustomerDocumentsBaseDirs(),
      documents: filteredDocs,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Helper to fetch file info from DB by ID
 */
async function getDocDbRecord(id) {
  if (!id) return null;
  const cleanId = String(id).trim();

  if (cleanId.startsWith('CD-')) {
    const crmId = cleanId.replace('CD-', '');
    const [rows] = await pool.query('SELECT * FROM customer_documents WHERE id = ?;', [crmId]);
    if (rows.length > 0) {
      return {
        table: 'customer_documents',
        filePath: rows[0].file_path,
        fileName: rows[0].file_name,
        docType: rows[0].doc_type,
      };
    }
  }

  if (cleanId.startsWith('VK-')) {
    const vkId = cleanId.replace('VK-', '');
    const [rows] = await pool.query('SELECT * FROM video_kyc WHERE id = ?;', [vkId]);
    if (rows.length > 0) {
      return {
        table: 'video_kyc',
        filePath: rows[0].video_url,
        fileName: rows[0].video_file_name,
        docType: 'VIDEO_KYC',
      };
    }
  }

  if (cleanId.startsWith('RC-')) {
    const rcId = cleanId.replace('RC-', '');
    const [rows] = await pool.query('SELECT * FROM referral_call_recordings WHERE id = ?;', [rcId]);
    if (rows.length > 0) {
      return {
        table: 'referral_call_recordings',
        filePath: rows[0].file_path,
        fileName: rows[0].file_name,
        docType: 'CALL_RECORDING',
      };
    }
  }

  // 1. Check customer_documents by exact file_name first
  let [rows] = await pool.query(
    'SELECT * FROM customer_documents WHERE file_name = ? LIMIT 1;',
    [cleanId]
  );
  if (rows.length > 0) {
    return {
      table: 'customer_documents',
      filePath: rows[0].file_path,
      fileName: rows[0].file_name,
      docType: rows[0].doc_type,
    };
  }

  // 1b. Check video_kyc table by video_file_name or video_url substring
  try {
    const [vkRows] = await pool.query(
      'SELECT * FROM video_kyc WHERE video_file_name = ? OR video_url LIKE CONCAT("%", ?, "%") LIMIT 1;',
      [cleanId, cleanId]
    );
    if (vkRows && vkRows.length > 0) {
      return {
        table: 'video_kyc',
        filePath: vkRows[0].video_url,
        fileName: vkRows[0].video_file_name || cleanId,
        docType: 'VIDEO_KYC',
      };
    }
  } catch (e) {}

  // 2. If cleanId is purely numeric, check by primary key id
  if (/^\d+$/.test(cleanId)) {
    [rows] = await pool.query(
      'SELECT * FROM customer_documents WHERE id = ? LIMIT 1;',
      [parseInt(cleanId, 10)]
    );
    if (rows.length > 0) {
      return {
        table: 'customer_documents',
        filePath: rows[0].file_path,
        fileName: rows[0].file_name,
        docType: rows[0].doc_type,
      };
    }
  }

  // 3. Fallback: Check customer_documents by file_path substring
  [rows] = await pool.query(
    'SELECT * FROM customer_documents WHERE file_path LIKE CONCAT("%", ?, "%") LIMIT 1;',
    [cleanId]
  );
  if (rows.length > 0) {
    return {
      table: 'customer_documents',
      filePath: rows[0].file_path,
      fileName: rows[0].file_name,
      docType: rows[0].doc_type,
    };
  }

  return null;
}

/**
 * GET /api/documents/:id/view
 * Streams document directly for inline browser viewing (PDFs, Images, Videos, Audio)
 * Fetches from home directory /customer_documents/ folder outside public_html
 */
async function viewDocument(req, res, next) {
  try {
    const { id } = req.params;
    let docInfo = await getDocDbRecord(id);
    let resolved = null;

    if (docInfo) {
      resolved = resolveCustomerDocPath(docInfo.filePath, docInfo.fileName);
    } else {
      // Direct file lookup fallback: check if requested id exists directly on disk in customer_documents
      resolved = resolveCustomerDocPath(null, id);
    }

    if (!resolved) {
      return res.status(404).json({ success: false, error: 'Could not resolve document path' });
    }

    if (resolved.type === 'remote') {
      // Some older rows contain only the storage host while keeping the actual
      // customer_documents path in file_name.
      try {
        const remoteUrl = new URL(resolved.url);
        if (remoteUrl.pathname === '/' && docInfo?.fileName) {
          remoteUrl.pathname = `/customer_documents/${encodeURIComponent(path.basename(docInfo.fileName))}`;
          resolved.url = remoteUrl.toString();
        }
      } catch (_) {}
      if (resolved.url.includes('res.cloudinary.com') && isCloudinaryConfigured()) {
        try {
          const cldBuf = await fetchCloudinaryBuffer(resolved.url);
          if (cldBuf && cldBuf.length > 0) {
            const safeName = (docInfo?.fileName || resolved.url.split('/').pop() || 'document').split('?')[0];
            const contentType = mime.lookup(safeName) || 'application/octet-stream';
            res.setHeader('Content-Type', contentType);
            res.setHeader('Content-Length', cldBuf.length);
            res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
            res.setHeader('Cache-Control', 'public, max-age=3600');
            return res.send(cldBuf);
          }
        } catch (_) {}
      }
      try {
        const remoteResponse = await fetch(resolved.url, {
          redirect: 'follow',
          headers: {
            'User-Agent': 'Instant-Mudra-Account-Panel-Proxy/1.0',
            Referer: 'https://geetpay.in/',
            Origin: 'https://geetpay.in',
          },
        });
        if (remoteResponse.ok) {
          const body = Buffer.from(await remoteResponse.arrayBuffer());
          if (body.length) {
            const safeName = (docInfo?.fileName || resolved.url.split('/').pop() || 'document').split('?')[0];
            res.setHeader('Content-Type', remoteResponse.headers.get('content-type') || mime.lookup(safeName) || 'application/octet-stream');
            res.setHeader('Content-Length', body.length);
            res.setHeader('Content-Disposition', `inline; filename="${safeName.replace(/[\r\n"\\]/g, '_')}"`);
            res.setHeader('Cache-Control', 'private, no-store');
            return res.send(body);
          }
        }
      } catch (error) {
        console.warn('Could not proxy remote Accounts document:', error.message);
      }
      return res.status(502).json({ success: false, error: 'Document source could not be streamed through the Accounts API' });
    }

    if (!resolved.exists || !fs.existsSync(resolved.fullPath)) {
      return res.status(404).json({
        success: false,
        error: `File "${resolved.fileName}" not found in home directory customer_documents folder (${path.dirname(resolved.fullPath)})`,
        resolvedPath: resolved.fullPath,
      });
    }

    const contentType = mime.lookup(resolved.fullPath) || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `inline; filename="${resolved.fileName}"`);
    res.setHeader('Cache-Control', 'public, max-age=3600');

    return res.sendFile(resolved.fullPath);
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/documents/:id/download
 * Downloads customer document directly from home directory customer_documents folder (outside public_html)
 */
async function downloadDocument(req, res, next) {
  try {
    const { id } = req.params;
    let docInfo = await getDocDbRecord(id);
    let resolved = null;

    if (docInfo) {
      resolved = resolveCustomerDocPath(docInfo.filePath, docInfo.fileName);
    } else {
      // Direct file lookup fallback: check if requested id exists directly on disk in customer_documents
      resolved = resolveCustomerDocPath(null, id);
    }

    if (!resolved) {
      return res.status(404).json({ success: false, error: 'Could not resolve document path' });
    }

    if (resolved.type === 'remote') {
      try {
        const remoteUrl = new URL(resolved.url);
        if (remoteUrl.pathname === '/' && docInfo?.fileName) {
          remoteUrl.pathname = `/customer_documents/${encodeURIComponent(path.basename(docInfo.fileName))}`;
          resolved.url = remoteUrl.toString();
        }
      } catch (_) {}
      if (resolved.url.includes('res.cloudinary.com') && isCloudinaryConfigured()) {
        try {
          const cldBuf = await fetchCloudinaryBuffer(resolved.url);
          if (cldBuf && cldBuf.length > 0) {
            const safeName = (docInfo?.fileName || resolved.url.split('/').pop() || 'document').split('?')[0];
            const contentType = mime.lookup(safeName) || 'application/octet-stream';
            res.setHeader('Content-Type', contentType);
            res.setHeader('Content-Length', cldBuf.length);
            res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
            res.setHeader('Cache-Control', 'public, max-age=3600');
            return res.send(cldBuf);
          }
        } catch (_) {}
      }
      try {
        const remoteResponse = await fetch(resolved.url, {
          redirect: 'follow',
          headers: {
            'User-Agent': 'Instant-Mudra-Account-Panel-Proxy/1.0',
            Referer: 'https://geetpay.in/',
            Origin: 'https://geetpay.in',
          },
        });
        if (remoteResponse.ok) {
          const body = Buffer.from(await remoteResponse.arrayBuffer());
          const safeName = (docInfo?.fileName || resolved.url.split('/').pop() || 'document').split('?')[0].replace(/[\r\n"\\]/g, '_');
          res.setHeader('Content-Type', remoteResponse.headers.get('content-type') || mime.lookup(safeName) || 'application/octet-stream');
          res.setHeader('Content-Length', body.length);
          res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
          res.setHeader('Cache-Control', 'private, no-store');
          return res.send(body);
        }
      } catch (error) {
        console.warn('Could not proxy remote Accounts document download:', error.message);
      }
      return res.status(502).json({ success: false, error: 'Document source could not be downloaded through the Accounts API' });
    }

    if (!resolved.exists || !fs.existsSync(resolved.fullPath)) {
      return res.status(404).json({
        success: false,
        error: `File "${resolved.fileName}" not found in home directory customer_documents folder (${path.dirname(resolved.fullPath)})`,
        resolvedPath: resolved.fullPath,
      });
    }

    return res.download(resolved.fullPath, resolved.fileName);
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/documents/proxy
 * Supports proxying remote URLs or streaming local files from customer_documents outside public_html
 */
async function proxyDocument(req, res, next) {
  console.log('>>> proxyDocument CALLED! query:', req.query);
  try {
    const { url, filename, id, download } = req.query;

    // 1. If id explicitly passed, resolve from home directory customer_documents
    if (id) {
      req.params = { id };
      if (download === 'true') {
        return downloadDocument(req, res, next);
      }
      return viewDocument(req, res, next);
    }

    // 2. If url contains an internal document route (/documents/:id/view or download)
    if (url && url.includes('/documents/')) {
      const match = url.match(/\/documents\/([^/?#]+)\/(view|download)/);
      if (match) {
        req.params = { id: decodeURIComponent(match[1]) };
        if (match[2] === 'download' || download === 'true') {
          return downloadDocument(req, res, next);
        }
        return viewDocument(req, res, next);
      }
    }

    // 3. If filename or customer_documents path passed, resolve from home directory customer_documents
    const candidateFile = filename || (url && url.includes('customer_documents') ? path.basename(url.split('?')[0]) : null);
    if (candidateFile) {
      const resolved = resolveCustomerDocPath(null, candidateFile);
      if (resolved && resolved.type === 'local' && resolved.exists && fs.existsSync(resolved.fullPath) && fs.statSync(resolved.fullPath).isFile()) {
        if (download === 'true') {
          return res.download(resolved.fullPath, resolved.fileName);
        }
        const contentType = mime.lookup(resolved.fullPath) || 'application/octet-stream';
        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Disposition', `inline; filename="${resolved.fileName}"`);
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.sendFile(resolved.fullPath);
      }
    }

    if (!url) {
      return res.status(400).json({ success: false, error: 'Document URL, ID, or filename is required' });
    }

    // 4. Remote URL proxy (Cloudinary / CDN)
    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      // Might be local filename
      const resolved = resolveCustomerDocPath(null, url);
      if (resolved && resolved.type === 'local' && resolved.exists && fs.existsSync(resolved.fullPath) && fs.statSync(resolved.fullPath).isFile()) {
        return res.sendFile(resolved.fullPath);
      }
      return res.status(400).json({ success: false, error: 'Invalid URL provided' });
    }

    const isHttps = parsedUrl.protocol === 'https:';
    const client = isHttps ? https : http;

    const requestOptions = {
      headers: {
        'User-Agent': 'Instant-Mudra-Account-Panel-Proxy/1.0',
        ...(parsedUrl.hostname === 'geetpay.in' ? { Referer: 'https://geetpay.in/', Origin: 'https://geetpay.in' } : {}),
        ...(req.headers.range ? { Range: req.headers.range } : {}),
      },
    };

    client.get(url, requestOptions, async (proxyRes) => {
      if (proxyRes.statusCode >= 400) {
        if (url.includes('res.cloudinary.com') && isCloudinaryConfigured()) {
          try {
            const cldBuf = await fetchCloudinaryBuffer(url);
            if (cldBuf && cldBuf.length > 0) {
              const safeFilename = (filename || url.split('/').pop() || 'document').replace(/[^a-zA-Z0-9_.-]/g, '_');
              const guessedMime = mime.lookup(safeFilename) || 'application/pdf';
              res.setHeader('Content-Type', guessedMime);
              res.setHeader('Content-Length', cldBuf.length);
              res.setHeader('Content-Disposition', `${download === 'true' ? 'attachment' : 'inline'}; filename="${safeFilename}"`);
              res.setHeader('Cache-Control', 'public, max-age=3600');
              return res.send(cldBuf);
            }
          } catch (_) {}
        }
        return res.status(proxyRes.statusCode).json({
          success: false,
          error: `Document file not found on remote server (HTTP ${proxyRes.statusCode})`,
        });
      }

      const contentType = proxyRes.headers['content-type'] || '';
      const isFileExpected = !filename || !filename.endsWith('.html');
      if (isFileExpected && contentType.includes('text/html')) {
        return res.status(404).json({
          success: false,
          error: 'Document file not found on remote server',
        });
      }

      if (proxyRes.headers['content-type']) {
        res.setHeader('Content-Type', proxyRes.headers['content-type']);
      }
      if (proxyRes.headers['content-length']) {
        res.setHeader('Content-Length', proxyRes.headers['content-length']);
      }
      if (proxyRes.headers['accept-ranges']) {
        res.setHeader('Accept-Ranges', proxyRes.headers['accept-ranges']);
      }
      if (proxyRes.headers['content-range']) {
        res.setHeader('Content-Range', proxyRes.headers['content-range']);
      }

      const safeFilename = (filename || url.split('/').pop() || 'document').replace(/[^a-zA-Z0-9_.-]/g, '_');
      const disposition = download === 'true' ? 'attachment' : 'inline';
      res.setHeader('Content-Disposition', `${disposition}; filename="${safeFilename}"`);
      res.setHeader('Cache-Control', 'public, max-age=3600');

      if (proxyRes.statusCode === 206) {
        res.status(206);
      }

      proxyRes.pipe(res);
    }).on('error', (err) => {
      console.error('Document Proxy Error:', err);
      res.status(502).json({ success: false, error: 'Error connecting to document server' });
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getDocuments,
  viewDocument,
  downloadDocument,
  proxyDocument,
  getCustomerDocumentsBaseDirs,
  resolveCustomerDocPath,
};
