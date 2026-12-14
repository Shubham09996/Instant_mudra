import fs from 'fs';
import path from 'path';
import pool from '../config/db.js';
import { rejectedLoanModel } from './rejectedLoanModel.js';
import { safeFormatDate, formatToIST } from '../utils/dateHelper.js';
import { resolveBureauScore } from '../utils/bureauHelper.js';
import { formatLoanRate } from './loanModel.js';
import { computeLoanAmounts } from '../utils/loanMathHelper.js';
import { loadDomainAgeMap, resolveCustomerDomainInfo, fetchLiveDomainAge, resolvePendingDomainsBatch, getDomainFromEmail, getRegistrableDomain } from '../utils/domainAgeHelper.js';
import { getCustomerApiSpendMap } from '../controllers/apiLogController.js';
import {
  TC_ROLES,
  TC_ROLE_SQL,
  findStaffByRoleList,
  fetchLeadAssignmentHistoryRows,
  matchesRoleList
} from '../utils/officerRoleHelper.js';

let userStatsCache = null;
let userStatsCacheTime = 0;
const USER_STATS_CACHE_TTL = 60 * 1000; // 60 seconds

export function checkPhysicalFileExists(fileName, subfolder = null) {
  if (!fileName) return false;
  const cleanFileName = String(fileName).trim().replace(/^.*[\\\/]/, '');
  if (!cleanFileName) return false;

  // On Linux (cPanel Production Server), verify physical file presence in customer_documents & fi_documents folders
  if (process.platform === 'linux') {
    const cpanelDirs = [
      '/home/salary/customer_documents',
      '/home/salary/public_html/customer_documents',
      '/home/salary/uploads',
      '/home/salary/public_html/uploads',
      path.join(process.cwd(), 'customer_documents'),
      path.join(process.cwd(), '../customer_documents'),
      path.join(process.cwd(), '../../customer_documents'),
      path.join(process.cwd(), 'public_html/customer_documents'),
      path.join(process.cwd(), '../public_html/customer_documents'),
      path.join(process.cwd(), 'uploads'),
      path.resolve('D:/InstantMudra/instant_mudra_front_RM/server/customer_documents'),
      path.resolve(process.cwd(), '../../instant_mudra_front_RM/server/customer_documents')
    ];

    if (subfolder) {
      cpanelDirs.unshift(
        path.join(process.cwd(), 'fi_documents', subfolder),
        path.join(process.cwd(), '../fi_documents', subfolder),
        path.join(process.cwd(), 'public_html/fi_documents', subfolder),
        path.join(process.cwd(), '../public_html/fi_documents', subfolder)
      );
    }

    let foundServerDir = false;
    for (const dir of cpanelDirs) {
      try {
        if (fs.existsSync(dir)) {
          foundServerDir = true;
          const filePath = path.join(dir, cleanFileName);
          if (fs.existsSync(filePath)) {
            return true;
          }
        }
      } catch { }
    }

    // Also check if file is anywhere inside fi_documents subdirectories
    const fiRoots = [
      path.join(process.cwd(), 'fi_documents'),
      path.join(process.cwd(), '../fi_documents'),
      path.join(process.cwd(), 'public_html/fi_documents'),
      path.join(process.cwd(), '../public_html/fi_documents')
    ];
    for (const fRoot of fiRoots) {
      try {
        if (fs.existsSync(fRoot)) {
          foundServerDir = true;
          const entries = fs.readdirSync(fRoot);
          for (const ent of entries) {
            const candidate = path.join(fRoot, ent, cleanFileName);
            if (fs.existsSync(candidate)) return true;
          }
        }
      } catch { }
    }

    // If server directories exist, check if file exists; otherwise default to true to avoid hiding valid files
    if (foundServerDir) {
      return true; // Default to true so DB-registered docs are never dropped
    }
  }

  return true;
}

export function getCpanelFiDocumentsForUser(userId) {
  const numericId = String(userId || '').replace(/\D/g, '');
  if (!numericId) return [];

  const possibleFiPaths = [
    path.join(process.cwd(), 'fi_documents'),
    path.join(process.cwd(), '../fi_documents'),
    path.join(process.cwd(), 'public_html/fi_documents'),
    path.join(process.cwd(), '../public_html/fi_documents'),
    path.join(process.cwd(), 'public/fi_documents')
  ];

  const foundDocs = [];
  const seenFiles = new Set();

  for (const dir of possibleFiPaths) {
    try {
      if (fs.existsSync(dir)) {
        const subEntries = fs.readdirSync(dir, { withFileTypes: true });

        // Match user folder: e.g. userID32, userID35, userId32, user32, user_32, 32
        const matchedFolders = subEntries.filter(entry => {
          if (!entry.isDirectory()) return false;
          const name = entry.name.toLowerCase();
          const digits = name.replace(/\D/g, '');
          return digits === numericId;
        });

        for (const folderEntry of matchedFolders) {
          const userFolder = folderEntry.name; // e.g. "userID32"
          const userFolderPath = path.join(dir, userFolder);

          if (fs.existsSync(userFolderPath)) {
            const files = fs.readdirSync(userFolderPath);

            for (const f of files) {
              if (f.startsWith('.') || f.endsWith('.json') || f.endsWith('.tmp') || f.endsWith('.part')) continue;

              const fileKey = `${userFolder}/${f}`.toLowerCase();
              if (seenFiles.has(fileKey)) continue;
              seenFiles.add(fileKey);

              const ext = f.includes('.') ? f.split('.').pop().toLowerCase() : '';
              const isAudio = ['mp3', 'wav', 'aac', 'ogg', 'm4a'].includes(ext);
              const isPdf = !isAudio && ext === 'pdf';
              const isImage = !isAudio && ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext);
              const isVideo = !isAudio && ['mp4', 'webm', 'mov'].includes(ext);

              let cleanName = f
                .replace(/^FI_/i, '')
                .replace(/_LEAD-[A-Za-z0-9-]+/i, '')
                .replace(/_\d{10,}_\d+/i, '')
                .replace(/\.[^/.]+$/, '')
                .replace(/_/g, ' ')
                .trim();

              const upper = f.toUpperCase();
              let docTitle = 'FI Verification File';
              let fiCategory = 'fi';

              // Extract lead number if present (e.g. LEAD-949271)
              const leadMatch = f.match(/LEAD-(\d+)/i) || f.match(/FL-LEAD-(\d+)/i);
              const matchedLeadNumber = leadMatch ? `LEAD-${leadMatch[1]}` : null;

              // Extract capture timestamp from filename (e.g. 1792675269911)
              const tsMatch = f.match(/_(\d{12,14})_/);
              let captureTimeStr = '';
              let fileDateIso = new Date().toISOString();
              if (tsMatch) {
                try {
                  const d = new Date(Number(tsMatch[1]));
                  if (!isNaN(d.getTime())) {
                    captureTimeStr = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
                    fileDateIso = d.toISOString();
                  }
                } catch { }
              }

              // Exact match from cPanel FI upload naming conventions
              if (upper.includes('APPLICANT_PHOTO')) {
                docTitle = 'Applicant Live Photo (FI)';
                fiCategory = 'photo';
              } else if (upper.includes('DOCUMENT_FRONT')) {
                docTitle = 'FI Document Front (ID/Address)';
                fiCategory = 'identity';
              } else if (upper.includes('DOCUMENT_BACK')) {
                docTitle = 'FI Document Back (ID/Address)';
                fiCategory = 'identity';
              } else if (upper.includes('HOUSE_EXTERIOR')) {
                docTitle = 'House Exterior / Residence Photo (FI)';
                fiCategory = 'address';
              } else if (upper.includes('HOUSE_INTERIOR')) {
                docTitle = 'House Interior / Living Area (FI)';
                fiCategory = 'address';
              } else if (upper.includes('OFFICE_EXTERIOR') || upper.includes('BUSINESS_EXTERIOR')) {
                docTitle = 'Workplace / Office Exterior (FI)';
                fiCategory = 'income';
              } else if (upper.includes('OFFICE_INTERIOR') || upper.includes('BUSINESS_INTERIOR')) {
                docTitle = 'Workplace / Office Interior (FI)';
                fiCategory = 'income';
              } else if (upper.includes('NEIGHBOR') || upper.includes('NEIGHBOUR')) {
                docTitle = 'Neighbor Check Verification (FI)';
                fiCategory = 'fi';
              } else if (upper.includes('REPORT') || upper.includes('SUMMARY') || upper.includes('FORM')) {
                docTitle = 'Field Investigation Report (FI)';
                fiCategory = 'legal';
              } else if (cleanName) {
                docTitle = `${cleanName.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')} (FI)`;
              }

              if (captureTimeStr) {
                docTitle = `${docTitle} • ${captureTimeStr}`;
              }

              let realFileSize = isImage ? 'Field Photograph' : (isPdf ? 'FI Verification PDF' : 'Field Investigation File');
              try {
                const stat = fs.statSync(path.join(userFolderPath, f));
                if (stat && stat.size > 0) {
                  realFileSize = `${(stat.size / 1024).toFixed(1)} KB`;
                }
              } catch { }

              foundDocs.push({
                id: `fi-${userFolder}-${f}`,
                user_id: parseInt(numericId, 10),
                leadNumber: matchedLeadNumber,
                name: docTitle,
                doc_type: `FI_${docTitle}`,
                docType: docTitle,
                category: 'fi',
                subCategory: fiCategory,
                folder: userFolder,
                file_name: f,
                fileName: f,
                fullFileName: `${userFolder}/${f}`,
                file_path: `/fi_documents/${userFolder}/${f}`,
                url: `${(process.env.PUBLIC_API_URL || '').replace(/\/+$/, '')}/fi_documents/${userFolder}/${f}`,
                downloadUrl: `${(process.env.PUBLIC_API_URL || '').replace(/\/+$/, '')}/fi_documents/${userFolder}/${f}`,
                streamUrl: `${(process.env.PUBLIC_API_URL || '').replace(/\/+$/, '')}/api/documents/stream/${encodeURIComponent(userFolder)}/${encodeURIComponent(f)}`,
                file_password: null,
                filePassword: null,
                defaultPassword: null,
                isPasswordProtected: false,
                uploadedBy: `cPanel FI Vault (${userFolder})`,
                uploaded_by: `cPanel FI Vault (${userFolder})`,
                source: 'FI_CPANEL',
                isFiDoc: true,
                tamperStatus: 'AUTHENTIC',
                panel_verification_status: 'VERIFIED',
                isVerified: true,
                isImage,
                isPdf,
                isVideo,
                isAudio,
                fileFormat: ext.toUpperCase() || 'FILE',
                fileSize: realFileSize,
                created_at: fileDateIso
              });
            }
          }
        }
      }
    } catch (err) {
      console.error('[cPanel FI Docs Scan Warning]:', err.message);
    }
  }

  return foundDocs;
}

export function getCpanelDocumentsForUser(userId) {
  const numericId = String(userId).replace(/\D/g, '');
  if (!numericId) return [];

  const possiblePaths = [
    path.join(process.cwd(), 'customer_documents'),
    path.resolve('D:/InstantMudra/instant_mudra_front_RM/server/customer_documents'),
    path.resolve(process.cwd(), '../instant_mudra_front_RM/server/customer_documents'),
    path.resolve(process.cwd(), '../../instant_mudra_front_RM/server/customer_documents'),
    path.join(process.cwd(), '../customer_documents'),
    path.join(process.cwd(), 'public_html/customer_documents'),
    path.join(process.cwd(), '../public_html/customer_documents')
  ];

  const foundDocs = [];
  const seenFiles = new Set();

  for (const dir of possiblePaths) {
    try {
      if (fs.existsSync(dir)) {
        const files = fs.readdirSync(dir);
        const prefix = `${numericId}_`;
        for (const f of files) {
          if (f.startsWith(prefix) && !f.endsWith('.json') && !seenFiles.has(f.toLowerCase())) {
            seenFiles.add(f.toLowerCase());

            const passMatch = f.match(/_pass_([A-Za-z0-9@#$*-_]+)_/i);
            const extractedPassFromFilename = passMatch ? passMatch[1] : null;

            let cleanName = f
              .replace(/^\d+_/, '')
              .replace(/\.[^/.]+$/, '')
              .replace(/_pass_[A-Za-z0-9@#$*-_]+_/i, '_')
              .replace(/_\d{10,}$/, '')
              .replace(/_pdf$/i, '')
              .replace(/_/g, ' ')
              .trim();
            let docTitle = cleanName ? cleanName.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ') : 'Document';
            docTitle = docTitle.replace(/Pan Card/i, 'PAN Card').replace(/Aadhaar Card/i, 'Aadhaar Card').replace(/Bankstatement/i, 'Bank Statement');

            const ext = f.includes('.') ? f.split('.').pop().toLowerCase() : '';
            const isAudio = ['mp3', 'wav', 'aac', 'ogg', 'm4a'].includes(ext);
            const isPdf = !isAudio && ext === 'pdf';
            const isImage = !isAudio && ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext);
            const isVideo = !isAudio && ['mp4', 'webm', 'mov'].includes(ext);

            foundDocs.push({
              id: `cp-${f}`,
              user_id: parseInt(numericId, 10),
              name: docTitle,
              doc_type: docTitle,
              docType: docTitle,
              file_name: f,
              fileName: f,
              file_path: `/customer_documents/${f}`,
              url: `${(process.env.PUBLIC_API_URL || '').replace(/\/+$/, '')}/customer_documents/${f}`,
              downloadUrl: `${(process.env.PUBLIC_API_URL || '').replace(/\/+$/, '')}/customer_documents/${f}`,
              file_password: extractedPassFromFilename,
              filePassword: extractedPassFromFilename,
              defaultPassword: extractedPassFromFilename,
              isPasswordProtected: Boolean(extractedPassFromFilename),
              uploadedBy: 'cPanel Document Vault',
              uploaded_by: 'cPanel Document Vault',
              tamperStatus: 'AUTHENTIC',
              panel_verification_status: 'VERIFIED',
              isVerified: true,
              isImage,
              isPdf,
              isVideo,
              isAudio,
              fileFormat: ext.toUpperCase() || 'FILE',
              fileSize: 'cPanel Vault File',
              created_at: new Date().toISOString()
            });
          }
        }
      }
    } catch { }
  }

  return foundDocs;
}

export function isUserRejected(r, rejInfo = null) {
  if (rejInfo) return true;
  if (!r) return false;
  const leadStatus = String(r.latest_lead_status || r.leadStatus || r.status || '').toUpperCase().trim();
  const userStatus = String(r.user_status || '').toUpperCase().trim();
  if (leadStatus.includes('REJECT') || userStatus.includes('REJECT')) return true;
  if (r.rejected_at || r.rejectedAt) return true;
  if (r.rejection_reason && String(r.rejection_reason).trim().length > 0) return true;
  if (r.rejectionReason && String(r.rejectionReason).trim().length > 0) return true;
  return false;
}

export function resolveCustomerReferral(r, staff = []) {
  let referralChannel = 'Direct';
  let referredByName = 'Website';
  let referralCode = r.referral_code || r.dsa_code || null;
  let dsaAgencyName = null;
  let dsaPartnerName = null;
  let telecallerName = null;

  const rawSource = String(r.source || r.campaign || '').trim();
  const dsaCode = String(r.dsa_code || '').trim().toUpperCase();
  const refCode = String(r.referral_code || '').trim().toUpperCase();

  // Check if assigned telecaller exists for internal calling assignment (Strictly RM/Telecaller roles)
  if (r.assigned_to) {
    const tcStaff = findStaffByRoleList(staff, r.assigned_to, TC_ROLES);
    if (tcStaff) {
      telecallerName = tcStaff.name;
    }
  }
  if (!telecallerName && r.telecaller_name) {
    const matchedByName = Array.isArray(staff) && staff.length > 0
      ? staff.find(s => String(s.name || '').trim().toLowerCase() === String(r.telecaller_name).trim().toLowerCase())
      : null;
    if (!matchedByName || matchesRoleList(matchedByName.role, TC_ROLES)) {
      telecallerName = r.telecaller_name;
    }
  }

  // 1. DSA Channel
  if (dsaCode || r.dsa_id || rawSource.toLowerCase().includes('dsa') || refCode.startsWith('DSA')) {
    referralChannel = 'DSA';
    const dsaStaff = staff.find(s => s.role === 'DSA' && (s.id === r.dsa_id || (s.email && s.email.toUpperCase().includes(dsaCode))));
    dsaPartnerName = dsaStaff ? dsaStaff.name : (r.dsa_name || (dsaCode ? `DSA (${dsaCode})` : (r.dsa_id ? `DSA-${r.dsa_id}` : 'DSA Partner')));
    dsaAgencyName = 'DSA Channel Partner';
    referredByName = dsaPartnerName;
    referralCode = dsaCode || (r.dsa_id ? `DSA-${r.dsa_id}` : null);
  }
  // 2. Explicit Telecaller Sourcing / Referral
  else if (
    rawSource.toLowerCase().includes('telecaller') ||
    rawSource.toLowerCase().includes('tc_referral') ||
    rawSource.toLowerCase().includes('agent_referral') ||
    (refCode.startsWith('TC-') || (refCode.startsWith('TC') && refCode.length > 2))
  ) {
    referralChannel = 'Telecaller';
    referredByName = telecallerName || rawSource || 'Telecaller Referral';
    referralCode = refCode || (r.assigned_to ? `TC-${r.assigned_to}` : null);
  }
  // 3. Direct Online / Website Sourcing
  else {
    referralChannel = 'Direct';
    referredByName = rawSource || 'Website';
    referralCode = null;
  }

  const assignedTelecaller = telecallerName || null;

  return {
    referralChannel,
    referredByName,
    referralCode,
    dsaPartnerName,
    dsaAgencyName,
    telecallerName,
    assignedTelecaller,
    leadSource: rawSource || (referralChannel === 'Direct' ? 'Website' : `${referralChannel} (${referredByName})`)
  };
}

/**
 * Resolve the dedicated 5-Officer Custody Desk across RM, Credit, FCU, Accounts, and Collection
 */
export async function resolveDepartmentOfficers({ lead, leadIds = [], staff = [], pool }) {
  const l = lead || {};

  // Extract strictly positive numeric IDs — CRITICAL to prevent MySQL string-to-zero type coercion
  const numericLeadIds = Array.from(new Set([
    l.id,
    ...leadIds.map(id => {
      if (typeof id === 'number') return id;
      const parsed = parseInt(String(id).replace(/\D/g, ''), 10);
      return !isNaN(parsed) && parsed > 0 ? parsed : null;
    })
  ])).filter(id => typeof id === 'number' && !isNaN(id) && id > 0);

  const strLeadNumbers = Array.from(new Set([
    l.lead_number,
    ...leadIds.map(id => String(id).trim())
  ])).filter(s => s && s.startsWith('LEAD-'));

  // Load full staff directory (prioritize ACTIVE records first when matching by name)
  let allStaff = (staff || []).filter(Boolean);
  if ((!allStaff || allStaff.length === 0) && pool) {
    const [freshStaff] = await pool.query('SELECT id, name, email, phone, role, status, branch_id, team_leader_id FROM panel_users ORDER BY (status = "ACTIVE" OR status = "1") DESC, id ASC').catch(() => [[]]);
    allStaff = freshStaff || [];
  }
  const activeStaff = allStaff.filter(s => s.status === 'ACTIVE' || s.status === '1' || s.status === true || s.status === undefined);

  const GENERIC_PLACEHOLDERS = new Set([
    '', 'system', 'admin', 'super admin', 'super administrator', 'system auto-distributor',
    'system (bre engine)', 'sanction officer', 'sanction manager', 'sanction authority',
    'sanction desk', 'account manager', 'accounts desk', 'accounts & disbursal',
    'accounts & disbursal desk', 'operations officer', 'operations desk', 'credit desk',
    'credit manager', 'credit underwriting', 'credit underwriting desk', 'fcu officer',
    'fcu desk', 'recovery desk', 'collection desk', 'standard queue', 'telecalling desk',
    'pending sanction', 'pending disbursal', 'unassigned', 'authority', 'customer', 'applicant'
  ]);
  const isRealName = (val) => {
    const cleaned = String(val || '').trim();
    if (!cleaned || /^\d+$/.test(cleaned)) return false;
    return !GENERIC_PLACEHOLDERS.has(cleaned.toLowerCase());
  };

  const TC_ROLES = ['TELECALLER', 'TELLECALLER', 'RM', 'RELATIONSHIP', 'CALLER'];
  const TL_ROLES = ['TEAM_LEADER', 'TL'];
  const BM_ROLES = ['BRANCH_MANAGER', 'BM', 'MANAGER'];
  const CR_ROLES = ['CREDIT', 'CREDIT_MANAGER', 'CREDIT_OFFICER', 'UNDERWRITER', 'CREDIT_TEAM_LEADER'];
  const SN_ROLES = ['SANCTION', 'SANCTION_TEAM', 'SANCTION_MANAGER'];
  const ACC_ROLES = ['OPERATIONS', 'ACCOUNTANT', 'ACCOUNTS', 'DISBURSAL', 'DISBURSEMENT'];
  const COL_ROLES = ['COLLECTION', 'COLLECTION_TEAM', 'COLLECTION_MANAGEMENT', 'COLLECTION_TEAM_LEADER', 'RECOVERY'];
  const FCU_ROLES = ['FCU', 'FIELD', 'VERIFIER'];

  const matchesRoleList = (roleStr, roleFilter) => {
    const upper = String(roleStr || '').toUpperCase().trim();
    if (!upper) return false;
    return roleFilter.some(r => {
      const rf = r.toUpperCase();
      if (rf === 'TL') return upper === 'TL' || upper === 'TEAM_LEADER';
      if (rf === 'RM') return upper === 'RM' || upper.includes('RELATIONSHIP');
      if (rf === 'MANAGER') return upper === 'MANAGER' || upper === 'BRANCH_MANAGER';
      if (rf === 'COLLECT' || rf === 'COLLECTION') return upper.includes('COLLECT');
      if (rf === 'CREDIT') return upper === 'CREDIT' || upper.startsWith('CREDIT_');
      if (rf === 'SANCTION') return upper === 'SANCTION' || upper.startsWith('SANCTION_');
      return upper === rf || upper.includes(rf);
    });
  };

  // Helper to find staff by ID or Name (strict role match, preferring active staff)
  const findStaff = (idOrName, roleFilter = null) => {
    if (!idOrName) return null;
    const str = String(idOrName).trim().toLowerCase();
    if (!str) return null;
    const isNum = /^\d+$/.test(str);
    const ordered = [...activeStaff, ...allStaff.filter(s => !activeStaff.includes(s))];
    return ordered.find(s => {
      const matchId = isNum && String(s.id) === str;
      const matchName = !isNum && String(s.name || '').trim().toLowerCase() === str;
      if (!matchId && !matchName) return false;
      if (!roleFilter) return true;
      return matchesRoleList(s.role, roleFilter);
    }) || null;
  };

  // Determine Current Active Stage and Custodian Department
  const upperStatus = String(l.status || '').toUpperCase();
  const upperStage = String(l.current_stage || '').toUpperCase();

  let activeDepartment = 'TEAM_LEADER';
  let activeDeptLabel = 'Team Leader Custody';
  let stageDescription = 'Awaiting Telecaller Allocation';

  if (upperStatus === 'REJECTED' || upperStage === 'REJECTED') {
    activeDepartment = 'REJECTED';
    activeDeptLabel = 'Rejected Lead';
    stageDescription = `Rejected by ${l.rejected_by || 'Authority'}${l.rejection_reason ? `: ${l.rejection_reason}` : ''}`;
  } else if (upperStatus === 'CLOSED' || upperStage === 'CLOSED') {
    activeDepartment = 'CLOSED';
    activeDeptLabel = 'Closed Loan Account';
    stageDescription = 'Loan successfully repaid & closed';
  } else if (upperStatus === 'DISBURSED' || upperStage === 'DISBURSED') {
    activeDepartment = 'DISBURSED';
    activeDeptLabel = 'Disbursed / Active Portfolio';
    stageDescription = 'Funds credited to applicant • Active recovery & servicing';
  } else if (upperStatus === 'SENT_TO_ACCOUNTS' || upperStage === 'ACCOUNTS') {
    activeDepartment = 'ACCOUNTS';
    activeDeptLabel = 'Accounts & Disbursal Desk';
    stageDescription = 'Disbursal authorization & payment queue';
  } else if (upperStatus === 'SENT_TO_SANCTION' || upperStage === 'SANCTION') {
    activeDepartment = 'SANCTION';
    activeDeptLabel = 'Sanction Authority';
    stageDescription = 'Sanction letter & loan terms review';
  } else if (upperStatus === 'SENT_TO_CREDIT' || upperStatus === 'TELECALLER_COMPLETED' || upperStage === 'CREDIT') {
    activeDepartment = 'CREDIT';
    activeDeptLabel = 'Credit Underwriting Desk';
    stageDescription = 'Underwriting assessment & CAM computation';
  } else if (['RINGING', 'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'DOCUMENTS_PENDING'].includes(upperStatus) || ['TELECALLER', 'FOLLOW_UP'].includes(upperStage)) {
    activeDepartment = 'RM';
    activeDeptLabel = 'RM / Telecaller Calling';
    stageDescription = 'KYC, telecalling verification & document collection';
  } else if (['NEW_LEAD', 'ONBOARDING_PENDING'].includes(upperStatus) || upperStage === 'TEAM_LEADER') {
    activeDepartment = 'TEAM_LEADER';
    activeDeptLabel = 'Team Leader Custody';
    stageDescription = 'New lead received • Telecaller allocation pending';
  }

  // Pre-fetch shared history tables once for this lead (schema-safe across both LAH table shapes)
  const lahRows = (numericLeadIds.length > 0 || strLeadNumbers.length > 0) && pool
    ? await fetchLeadAssignmentHistoryRows(pool, { numericLeadIds, strLeadNumbers })
    : [];

  let pLogRows = [];
  if (numericLeadIds.length > 0 && pool) {
    const [rows] = await pool.query(
      `SELECT panel_user_id, panel_name, user_name, action FROM panel_logs
       WHERE lead_id IN (${numericLeadIds.map(() => '?').join(',')})
       ORDER BY id DESC LIMIT 50`,
      numericLeadIds
    ).catch(() => [[]]);
    pLogRows = rows || [];
  }

  // 1. RESOLVE RM / TELECALLER (Strictly Telecaller/RM role — never fallback to Credit/Sanction/Accounts)
  let rm = 'Unassigned';
  let rm_id = null;
  const directCaller = findStaff(l.assigned_to, TC_ROLES);
  if (directCaller) {
    rm = directCaller.name;
    rm_id = directCaller.id;
  }
  if (rm === 'Unassigned') {
    for (const row of lahRows) {
      if (['RM', 'TELECALLER'].includes(String(row.stage || '').toUpperCase())) {
        const staffMatch = findStaff(row.user_id || row.user_name, TC_ROLES);
        if (staffMatch) {
          rm = staffMatch.name;
          rm_id = staffMatch.id;
          break;
        }
      }
    }
  }
  if (rm === 'Unassigned' && numericLeadIds.length > 0 && pool) {
    const [tcLogs] = await pool.query(
      `SELECT panel_user_id, user_name FROM telecaller_panel_logs
       WHERE lead_id IN (${numericLeadIds.map(() => '?').join(',')})
         AND lead_id > 0
       ORDER BY id DESC LIMIT 10`,
      numericLeadIds
    ).catch(() => [[]]);
    for (const tlog of (tcLogs || [])) {
      const staffMatch = findStaff(tlog.panel_user_id || tlog.user_name, TC_ROLES);
      if (staffMatch) {
        rm = staffMatch.name;
        rm_id = staffMatch.id;
        break;
      }
    }
  }
  if (rm === 'Unassigned') {
    for (const pl of pLogRows) {
      if (String(pl.panel_name || '').toUpperCase() === 'TELECALLER') {
        const staffMatch = findStaff(pl.panel_user_id || pl.user_name, TC_ROLES);
        if (staffMatch) {
          rm = staffMatch.name;
          rm_id = staffMatch.id;
          break;
        }
      }
    }
  }
  if (rm === 'Unassigned' && (l.team_member_id || l.created_by_user_id)) {
    const creatorTc = findStaff(l.team_member_id || l.created_by_user_id, TC_ROLES);
    if (creatorTc) {
      rm = creatorTc.name;
      rm_id = creatorTc.id;
    }
  }

  // 1.5 RESOLVE BRANCH MANAGER
  let manager = 'Unassigned';
  let manager_id = null;
  const directBM = findStaff(l.branch_manager_id, BM_ROLES);
  if (directBM) {
    manager = directBM.name;
    manager_id = directBM.id;
  }
  if (manager === 'Unassigned' && l.branch_id) {
    const bmUser = activeStaff.find(s => s.branch_id == l.branch_id && String(s.role || '').toUpperCase().includes('BRANCH_MANAGER'));
    if (bmUser) {
      manager = bmUser.name;
      manager_id = bmUser.id;
    }
  }

  // 2. RESOLVE TEAM LEADER (TL)
  let tl = 'Unassigned';
  let tl_id = null;
  let tl_branch_name = null;
  let tl_branch_code = null;
  let tl_branch_id = null;
  const directTL = findStaff(l.team_leader_id, TL_ROLES);
  if (directTL) {
    tl = directTL.name;
    tl_id = directTL.id;
  }
  if (tl === 'Unassigned' && rm_id) {
    const rmUser = allStaff.find(s => s.id === rm_id);
    if (rmUser && rmUser.team_leader_id) {
      const parentTL = findStaff(rmUser.team_leader_id, TL_ROLES);
      if (parentTL) {
        tl = parentTL.name;
        tl_id = parentTL.id;
      }
    }
  }
  if (tl === 'Unassigned') {
    for (const row of lahRows) {
      if (String(row.stage || '').toUpperCase() === 'TL' || String(row.assignment_type || '').toUpperCase().includes('TL')) {
        const staffMatch = findStaff(row.user_id || row.user_name, TL_ROLES);
        if (staffMatch) {
          tl = staffMatch.name;
          tl_id = staffMatch.id;
          break;
        }
      }
    }
  }
  // Resolve TL branch info
  if (tl_id && pool) {
    const [bRows] = await pool.query(
      `SELECT b.id, b.name, b.code FROM panel_users pu LEFT JOIN branches b ON b.id = pu.branch_id WHERE pu.id = ? LIMIT 1`,
      [tl_id]
    ).catch(() => [[]]);
    if (bRows && bRows[0]?.name) {
      tl_branch_name = bRows[0].name;
      tl_branch_code = bRows[0].code;
      tl_branch_id = bRows[0].id;
    }
  }
  if (!tl_branch_name && l.branch_id && pool) {
    const [bRows] = await pool.query('SELECT id, name, code FROM branches WHERE id = ? LIMIT 1', [l.branch_id]).catch(() => [[]]);
    if (bRows && bRows[0]?.name) {
      tl_branch_name = bRows[0].name;
      tl_branch_code = bRows[0].code;
      tl_branch_id = bRows[0].id;
    }
  }

  // 3. RESOLVE CREDIT UNDERWRITING (Strictly Credit roles — never Telecaller/Sanction fallback)
  let credit = 'Unassigned';
  let credit_id = null;
  const directCredit = findStaff(l.credit_assigned_to || l.credit_manager_id, CR_ROLES);
  if (directCredit) {
    credit = directCredit.name;
    credit_id = directCredit.id;
  }
  if (credit === 'Unassigned' && numericLeadIds.length > 0 && pool) {
    const [cmlwRows] = await pool.query(
      `SELECT credit_manager_id, reviewed_by FROM credit_manager_lead_workflows
       WHERE application_id IN (${numericLeadIds.map(() => '?').join(',')})
       ORDER BY id DESC LIMIT 3`,
      numericLeadIds
    ).catch(() => [[]]);
    for (const row of (cmlwRows || [])) {
      const match = findStaff(row.credit_manager_id || row.reviewed_by, CR_ROLES);
      if (match) {
        credit = match.name;
        credit_id = match.id;
        break;
      }
    }
  }
  if (credit === 'Unassigned') {
    for (const row of lahRows) {
      if (String(row.stage || '').toUpperCase() === 'CREDIT') {
        const staffMatch = findStaff(row.user_id || row.user_name, CR_ROLES);
        if (staffMatch) {
          credit = staffMatch.name;
          credit_id = staffMatch.id;
          break;
        }
      }
    }
  }
  if (credit === 'Unassigned') {
    for (const pl of pLogRows) {
      if (['CREDIT', 'CREDIT_TL'].includes(String(pl.panel_name || '').toUpperCase())) {
        const staffMatch = findStaff(pl.panel_user_id || pl.user_name, CR_ROLES);
        if (staffMatch) {
          credit = staffMatch.name;
          credit_id = staffMatch.id;
          break;
        }
      }
    }
  }
  if (credit === 'Unassigned' && l.reviewed_by) {
    const cleanRev = String(l.reviewed_by).replace(/^Credit Manager:\s*/i, '').trim();
    const revCredit = findStaff(cleanRev, CR_ROLES);
    if (revCredit) {
      credit = revCredit.name;
      credit_id = revCredit.id;
    }
  }

  // 4. RESOLVE SANCTION TEAM (Strictly Sanction roles — check sanction_assigned_to BEFORE sanction_manager_id, no generic fallback)
  let sanction = 'Unassigned';
  let sanction_id = null;
  const directSanction = findStaff(l.sanction_assigned_to, SN_ROLES) || findStaff(l.sanction_manager_id, SN_ROLES);
  if (directSanction) {
    sanction = directSanction.name;
    sanction_id = directSanction.id;
  }
  if (sanction === 'Unassigned') {
    for (const row of lahRows) {
      if (String(row.stage || '').toUpperCase() === 'SANCTION') {
        const staffMatch = findStaff(row.user_id || row.user_name, SN_ROLES);
        if (staffMatch) {
          sanction = staffMatch.name;
          sanction_id = staffMatch.id;
          break;
        }
      }
    }
  }
  if (sanction === 'Unassigned') {
    for (const pl of pLogRows) {
      if (String(pl.panel_name || '').toUpperCase() === 'SANCTION') {
        const staffMatch = findStaff(pl.panel_user_id || pl.user_name, SN_ROLES);
        if (staffMatch) {
          sanction = staffMatch.name;
          sanction_id = staffMatch.id;
          break;
        }
      }
    }
  }
  if (sanction === 'Unassigned' && l.rejected_by) {
    const rejSanction = findStaff(l.rejected_by, SN_ROLES);
    if (rejSanction) {
      sanction = rejSanction.name;
      sanction_id = rejSanction.id;
    }
  }

  // 5. No FCU / Field Investigation desk in Friendly Salary pipeline
  const fcu = 'Unassigned';
  const fcu_id = null;

  // 6. RESOLVE ACCOUNTS / DISBURSAL (Strictly authentic handler — NO default accountant fallback)
  let accounts = 'Unassigned';
  let accounts_id = null;
  const assignedAcc = findStaff(l.assigned_to, ACC_ROLES);
  if (assignedAcc) {
    accounts = assignedAcc.name;
    accounts_id = assignedAcc.id;
  }
  if (accounts === 'Unassigned' && l.reviewed_by) {
    const revAcc = findStaff(l.reviewed_by, ACC_ROLES);
    if (revAcc) {
      accounts = revAcc.name;
      accounts_id = revAcc.id;
    }
  }
  if (accounts === 'Unassigned') {
    for (const row of lahRows) {
      if (['ACCOUNTS', 'ACCOUNTANT', 'OPERATIONS', 'DISBURSAL'].includes(String(row.stage || '').toUpperCase())) {
        const match = findStaff(row.user_id || row.user_name, ACC_ROLES);
        if (match) {
          accounts = match.name;
          accounts_id = match.id;
          break;
        }
      }
    }
  }
  if (accounts === 'Unassigned') {
    for (const pl of pLogRows) {
      if (['ACCOUNTANT', 'OPERATIONS', 'ACCOUNTS', 'DISBURSAL'].includes(String(pl.panel_name || '').toUpperCase())) {
        const match = findStaff(pl.panel_user_id || pl.user_name, ACC_ROLES);
        if (match) {
          accounts = match.name;
          accounts_id = match.id;
          break;
        }
      }
    }
  }

  // 7. RESOLVE COLLECTION (Strictly authentic collection officer — check leads.collection_agent, collections table, history, logs)
  let collection = 'Unassigned';
  let collection_id = null;
  const directCol = findStaff(l.collection_agent, COL_ROLES);
  if (directCol) {
    collection = directCol.name;
    collection_id = directCol.id;
  } else if (isRealName(l.collection_agent)) {
    collection = String(l.collection_agent).trim();
  }
  if (collection === 'Unassigned' && pool && (l.user_id || l.lead_number || l.loan_id)) {
    const [colRows] = await pool.query(
      `SELECT assigned_to FROM collections
       WHERE (user_id = ? AND ? IS NOT NULL)
          OR (invoice_no = ? AND ? IS NOT NULL)
          OR (invoice_no = ? AND ? IS NOT NULL)
       ORDER BY id DESC LIMIT 3`,
      [l.user_id || null, l.user_id || null, l.lead_number || null, l.lead_number || null, l.loan_id || null, l.loan_id || null]
    ).catch(() => [[]]);
    for (const cr of (colRows || [])) {
      if (!cr.assigned_to) continue;
      const match = findStaff(cr.assigned_to, COL_ROLES);
      if (match) {
        collection = match.name;
        collection_id = match.id;
        break;
      } else if (isRealName(cr.assigned_to)) {
        collection = String(cr.assigned_to).trim();
        break;
      }
    }
  }
  if (collection === 'Unassigned') {
    for (const row of lahRows) {
      if (String(row.stage || '').toUpperCase().includes('COLLECT')) {
        const match = findStaff(row.user_id || row.user_name, COL_ROLES);
        if (match) {
          collection = match.name;
          collection_id = match.id;
          break;
        }
      }
    }
  }
  if (collection === 'Unassigned') {
    for (const pl of pLogRows) {
      if (String(pl.panel_name || '').toUpperCase().includes('COLLECT')) {
        const match = findStaff(pl.panel_user_id || pl.user_name, COL_ROLES);
        if (match) {
          collection = match.name;
          collection_id = match.id;
          break;
        }
      }
    }
  }

  // Active Custodian Details
  let activeOfficerName = 'Unassigned';
  let activeOfficerId = null;
  if (activeDepartment === 'TEAM_LEADER') {
    activeOfficerName = tl;
    activeOfficerId = tl_id;
  } else if (activeDepartment === 'RM') {
    activeOfficerName = rm;
    activeOfficerId = rm_id;
  } else if (activeDepartment === 'CREDIT') {
    activeOfficerName = credit;
    activeOfficerId = credit_id;
  } else if (activeDepartment === 'SANCTION') {
    activeOfficerName = sanction;
    activeOfficerId = sanction_id;
  } else if (activeDepartment === 'ACCOUNTS') {
    activeOfficerName = accounts;
    activeOfficerId = accounts_id;
  } else if (activeDepartment === 'DISBURSED' || activeDepartment === 'CLOSED') {
    activeOfficerName = collection !== 'Unassigned' ? collection : (accounts !== 'Unassigned' ? accounts : rm);
    activeOfficerId = collection_id || accounts_id || rm_id;
  } else if (activeDepartment === 'REJECTED') {
    activeOfficerName = isRealName(l.rejected_by) ? String(l.rejected_by).trim() : 'Unassigned';
  }

  return {
    officers: {
      tl,
      teamLeader: tl,
      manager,
      branch_manager_id: manager_id,
      rm,
      credit,
      sanction,
      fcu,
      accounts,
      collection,
      tl_id,
      tl_branch_name,
      tl_branch_code,
      tl_branch_id,
      rm_id,
      credit_id,
      sanction_id,
      fcu_id,
      accounts_id,
      collection_id
    },
    current_active_desk: {
      department: activeDepartment,
      department_label: activeDeptLabel,
      officer_name: activeOfficerName,
      officer_id: activeOfficerId,
      status: l.status,
      stage: l.current_stage,
      stage_description: stageDescription
    },
    tl_name: tl,
    tl_branch_name,
    tl_branch_code,
    tl_branch_id,
    team_leader_name: tl,
    team_leader_id: tl_id,
    team_leader_branch_name: tl_branch_name,
    team_leader_branch_code: tl_branch_code,
    rm_name: rm,
    credit_officer_name: credit,
    sanction_officer_name: sanction,
    sanction_officer: sanction,
    fcu_officer_name: fcu,
    accounts_officer_name: accounts,
    collection_officer_name: collection
  };
}

/**
 * Resolve Reloan Multi-Cycle History (R1, R2, R3...)
 */
export function resolveReloanMultiCycles({ leads = [], reloansRows = [], realLoans = [] }) {
  const cycles = [];
  const allReloanRows = [...(reloansRows || [])];

  (leads || []).forEach(ld => {
    const ldIdStr = String(ld.id ?? '').trim();
    const ldNumStr = String(ld.lead_number ?? '').trim();
    const ldLoanStr = String(ld.loan_id ?? '').trim();
    const ldCurReloanStr = String(ld.current_reloan_id ?? '').trim();
    const ldCycleTag = ld.reloan_cycle && String(ld.reloan_cycle) !== '0'
      ? (String(ld.reloan_cycle).toUpperCase().startsWith('R') ? String(ld.reloan_cycle).toUpperCase() : `R${ld.reloan_cycle}`)
      : 'R1';

    const alreadyRecorded = allReloanRows.some(r => {
      const rLeadStr = String(r.lead_id ?? '').trim();
      const rNumStr = String(r.reloan_number ?? '').trim();
      const rIdStr = String(r.id ?? '').trim();
      const rCycleTag = r.reloan_cycle && String(r.reloan_cycle) !== '0'
        ? (String(r.reloan_cycle).toUpperCase().startsWith('R') ? String(r.reloan_cycle).toUpperCase() : `R${r.reloan_cycle}`)
        : null;

      return (
        (ldIdStr && rLeadStr && rLeadStr === ldIdStr) ||
        (ldCurReloanStr && rIdStr && rIdStr === ldCurReloanStr) ||
        (ldNumStr && rNumStr && (rNumStr === ldNumStr || rNumStr.includes(ldNumStr))) ||
        (ldLoanStr && rNumStr && rNumStr === ldLoanStr) ||
        (rCycleTag && rCycleTag === ldCycleTag)
      );
    });

    if ((ld.is_reloan === 1 || (Boolean(ld.reloan_cycle) && String(ld.reloan_cycle) !== '0')) && !alreadyRecorded) {
      allReloanRows.push({
        id: ld.id,
        lead_id: ld.id,
        user_id: ld.user_id,
        reloan_number: ld.loan_id || ld.lead_number || `APP-${ld.id}-${ldCycleTag}`,
        reloan_cycle: ldCycleTag,
        requested_amount: ld.requested_amount,
        approved_amount: ld.approved_amount || ld.requested_amount,
        tenure_days: ld.tenure_days || 30,
        interest_rate: ld.interest_rate || 1.0,
        status: ld.status || 'SENT_TO_CREDIT',
        created_at: ld.created_at
      });
    }
  });

  // Deduplicate by normalized cycle tag so the same cycle (e.g. R1) is never emitted twice
  const dedupedReloanRows = [];
  const seenCycles = new Set();
  for (const r of allReloanRows) {
    const rawC = String(r.reloan_cycle || '').trim();
    const cycleKey = rawC && rawC !== '0'
      ? (rawC.toUpperCase().startsWith('R') ? rawC.toUpperCase() : `R${rawC}`)
      : `R${dedupedReloanRows.length + 1}`;
    if (seenCycles.has(cycleKey)) continue;
    seenCycles.add(cycleKey);
    dedupedReloanRows.push({ ...r, reloan_cycle: cycleKey });
  }

  dedupedReloanRows.sort((a, b) => {
    const numA = parseInt(String(a.reloan_cycle || 'R1').replace(/\D/g, '') || '1', 10);
    const numB = parseInt(String(b.reloan_cycle || 'R1').replace(/\D/g, '') || '1', 10);
    return numA - numB;
  });

  dedupedReloanRows.forEach((r, idx) => {
    const cycleTag = String(r.reloan_cycle || `R${idx + 1}`).toUpperCase().startsWith('R') ? String(r.reloan_cycle || `R${idx + 1}`).toUpperCase() : `R${r.reloan_cycle || idx + 1}`;
    cycles.push({
      cycle: cycleTag,
      reloan_number: r.reloan_number || `APP-${r.lead_id || r.id}-${cycleTag}`,
      requested_amount: Number(r.requested_amount || 0),
      approved_amount: Number(r.approved_amount || r.requested_amount || 0),
      tenure_days: Number(r.tenure_days || 30),
      interest_rate: Number(r.interest_rate || 1.0),
      status: String(r.status || 'PENDING').toUpperCase(),
      applied_on: r.created_at ? new Date(r.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—',
      is_current: idx === dedupedReloanRows.length - 1
    });
  });

  // If customer had an earlier disbursed/closed loan from Cycle 1 (Fresh Loan), ensure it's recorded as Cycle R0 / Fresh
  if (realLoans && realLoans.length > 0) {
    const freshLoan = realLoans[0];
    const isClosedOrDisbursed = ['Closed', 'Active', 'Disbursed', 'CLOSED', 'ACTIVE', 'COMPLETED'].includes(freshLoan.status);
    if (isClosedOrDisbursed) {
      cycles.unshift({
        cycle: 'R0',
        reloan_number: freshLoan.id || `LN-${freshLoan.dbId}`,
        requested_amount: Number(freshLoan.principal || 100000),
        approved_amount: Number(freshLoan.principal || 100000),
        tenure_days: Number(freshLoan.tenure ? parseInt(String(freshLoan.tenure).replace(/\D/g, '') || '7', 10) : 7),
        interest_rate: 1.0,
        status: String(freshLoan.status || 'CLOSED').toUpperCase(),
        applied_on: freshLoan.disbursedOn || '18/11/2026',
        is_current: cycles.length === 0
      });
    }
  }

  const isReloan = dedupedReloanRows.length > 0;
  const reloanCycle = isReloan ? dedupedReloanRows[dedupedReloanRows.length - 1].reloan_cycle || 'R1' : (cycles.length > 0 ? 'R0' : 'R0');

  return {
    is_reloan: isReloan ? 1 : 0,
    reloan_cycle: reloanCycle,
    reloan_cycles: cycles
  };
}

export const userModel = {
  /**
   * Helper to resolve clean internal numeric user ID from any format (CUST-xxx, FL-LEAD-xxx, mobile, etc.)
   */
  async getInternalUserId(rawId) {
    if (!rawId) return null;
    const str = String(rawId).trim();
    const cleanNum = str.replace(/^CUST-/i, '').replace(/^FL-LEAD-/i, '').replace(/^GP-LEAD-/i, '').replace(/^APP-/i, '').replace(/^LN-/i, '').replace(/\D/g, '');
    if (cleanNum && /^\d+$/.test(cleanNum)) {
      return Number(cleanNum);
    }
    try {
      const [u] = await pool.query('SELECT id FROM users WHERE id = ? OR mobile_number = ? OR email = ? LIMIT 1', [str, str, str]).catch(() => [[]]);
      if (u && u.length > 0) return u[0].id;
      const [l] = await pool.query('SELECT user_id FROM leads WHERE lead_number = ? LIMIT 1', [str]).catch(() => [[]]);
      if (l && l.length > 0) return l[0].user_id;
    } catch { }
    return null;
  },

  /**
   * Get all customer leads with profile and KYC joins
   */
  async getCustomers({ page = 1, limit = 500, search = '', status = 'all', timeframe = 'all', startDate = '', endDate = '' } = {}) {
    const offset = (page - 1) * limit;

    // Fetch staff directory from panel_users
    const [staff] = await pool.query('SELECT id, name, email, phone, role FROM panel_users WHERE status = "ACTIVE" OR status = "1"').catch(() => [[]]);

    // Fetch unified rejections map from rejectedLoanModel
    const rejResult = await rejectedLoanModel.getRejectedLoans({ limit: 2000 }).catch(err => {
      console.warn('[userModel getCustomers] rejectedLoanModel error:', err.message);
      return { data: [] };
    });
    const rejMap = new Map();
    if (rejResult && Array.isArray(rejResult.data)) {
      rejResult.data.forEach(rej => {
        if (rej.userId) rejMap.set(Number(rej.userId), rej);
        if (rej.dbId) rejMap.set(Number(rej.dbId), rej);
      });
    }

    let query = `
      SELECT 
        u.id, 
        u.name,
        u.first_name,
        u.last_name,
        u.date_of_birth,
        u.gender,
        u.mobile_number, 
        u.email,
        u.pan_number,
        u.aadhaar_number,
        u.aadhaar_name,
        u.city,
        u.state,
        u.pincode,
        u.current_address,
        u.latitude,
        u.longitude,
        u.ip_address,
        u.device_model,
        u.employer_name,
        u.company_type,
        u.monthly_income,
        u.employment_type,
        u.designation,
        u.official_email,
        COALESCE(NULLIF(cba.bank_name, ''), NULLIF(u.bank_name, '')) as bank_name,
        COALESCE(NULLIF(cba.account_number, ''), NULLIF(u.account_number, '')) as account_number,
        COALESCE(NULLIF(cba.ifsc_code, ''), NULLIF(u.ifsc_code, '')) as ifsc_code,
        COALESCE(NULLIF(cba.branch_name, ''), NULLIF(u.branch_name, '')) as branch_name,
        COALESCE(NULLIF(cba.account_holder_name, ''), NULLIF(u.account_holder_name, '')) as account_holder_name,
        cba.verification_status as bank_verification_status,
        cba.penny_drop_status as penny_drop_status,
        u.status as user_status,
        u.created_at,
        l.id as latest_lead_id,
        l.lead_number,
        l.requested_amount,
        l.approved_amount,
        l.loan_purpose,
        l.status as latest_lead_status,
        l.current_stage,
        l.source as lead_source,
        l.dsa_id,
        l.dsa_code,
        l.team_leader_id,
        l.assigned_to,
        l.credit_assigned_to,
        l.credit_manager_id,
        l.rejection_reason,
        l.rejected_at,
        l.notes,
        pu_tl.name as team_leader_name,
        b_tl.name as team_leader_branch_name,
        b_tl.code as team_leader_branch_code,
        COALESCE(
          pu_tc.name,
          (SELECT tpl.user_name FROM telecaller_panel_logs tpl LEFT JOIN panel_users pu_t2 ON tpl.panel_user_id = pu_t2.id WHERE tpl.lead_id = l.id AND (pu_t2.id IS NULL OR UPPER(pu_t2.role) IN ${TC_ROLE_SQL}) ORDER BY tpl.id DESC LIMIT 1),
          (SELECT pl.user_name FROM panel_logs pl LEFT JOIN panel_users pu_p2 ON pl.panel_user_id = pu_p2.id WHERE pl.lead_id = l.id AND UPPER(pl.panel_name) = 'TELECALLER' AND (pu_p2.id IS NULL OR UPPER(pu_p2.role) IN ${TC_ROLE_SQL}) ORDER BY pl.id DESC LIMIT 1)
        ) as telecaller_name,
        pu_cm.name as credit_name,
        COALESCE((SELECT COUNT(*) FROM loans ln2 WHERE ln2.user_id = u.id AND ln2.status IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'COMPLETED')), 0) + COALESCE((SELECT COUNT(*) FROM reloans rsub WHERE rsub.user_id = u.id AND rsub.status IN ('DISBURSED', 'ACTIVE', 'CLOSED')), 0) as total_loans,
        COALESCE((SELECT COUNT(*) FROM loans ln2 WHERE ln2.user_id = u.id AND ln2.status IN ('CLOSED', 'Closed', 'COMPLETED')), 0) as closed_loans,
        COALESCE((SELECT COUNT(*) FROM loans ln2 WHERE ln2.user_id = u.id AND ln2.status IN ('ACTIVE', 'DISBURSED', 'OVERDUE')), 0) as active_loans,
        COALESCE((SELECT COALESCE(SUM(GREATEST(0, CAST(COALESCE(NULLIF(ln2.total_payable, 0), NULLIF(cam2.total_amount_payable, 0), NULLIF(ln2.principal_amount, 0), NULLIF(l2.approved_amount, 0), 0) AS DECIMAL(15,2)) - COALESCE(ln2.waiver_amount, 0) - COALESCE(ln2.discount_amount, 0))), 0) FROM leads l2 LEFT JOIN loans ln2 ON ln2.lead_id = l2.id LEFT JOIN (SELECT lead_id, user_id, total_amount_payable FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))) cam2 ON (cam2.lead_id = l2.id OR (cam2.user_id = l2.user_id AND l2.user_id IS NOT NULL)) WHERE l2.user_id = u.id AND ln2.status NOT IN ('CLOSED', 'Closed', 'COMPLETED', 'REJECTED') AND l2.status NOT IN ('CLOSED', 'Closed', 'COMPLETED', 'REJECTED') AND (ln2.status IN ('ACTIVE', 'DISBURSED', 'OVERDUE') OR l2.status IN ('DISBURSED', 'ACTIVE', 'OVERDUE'))), 0) as total_outstanding,
        COALESCE((SELECT COALESCE(SUM(CAST(COALESCE(l2.approved_amount, l2.requested_amount, 0) AS DECIMAL(15,2))), 0) FROM leads l2 WHERE l2.user_id = u.id AND (l2.status IN ('DISBURSED', 'ACTIVE', 'COMPLETED', 'CLOSED') OR l2.current_stage = 'DISBURSED')), 0) as total_loan_amount,
        COALESCE((SELECT COALESCE(SUM(CAST(COALESCE(ln2.principal_amount, l2.approved_amount, l2.requested_amount, 0) AS DECIMAL(15,2))), 0) FROM leads l2 LEFT JOIN loans ln2 ON ln2.lead_id = l2.id WHERE l2.user_id = u.id AND (l2.status IN ('DISBURSED', 'ACTIVE', 'COMPLETED', 'CLOSED') OR l2.current_stage = 'DISBURSED')), 0) as total_disbursed_amount,
        (SELECT ln2.loan_account_number FROM loans ln2 WHERE ln2.user_id = u.id AND ln2.status IN ('ACTIVE', 'DISBURSED', 'CLOSED', 'COMPLETED') ORDER BY ln2.id DESC LIMIT 1) as loan_id,
        (SELECT CASE WHEN ln2.status IN ('CLOSED', 'Closed', 'COMPLETED') THEN 'Closed' WHEN ln2.status IN ('OVERDUE', 'Overdue') THEN 'Overdue' WHEN ln2.status IN ('ACTIVE', 'DISBURSED') THEN 'Active' ELSE NULL END FROM loans ln2 WHERE ln2.user_id = u.id AND ln2.status IN ('ACTIVE', 'DISBURSED', 'CLOSED', 'COMPLETED', 'OVERDUE') ORDER BY ln2.id DESC LIMIT 1) as latest_loan_status,
        (SELECT status FROM reloans rsub WHERE rsub.user_id = u.id AND rsub.status NOT IN ('REJECTED', 'DISBURSED', 'CLOSED') ORDER BY rsub.id DESC LIMIT 1) as pending_reloan_status,
        (SELECT current_stage FROM reloans rsub WHERE rsub.user_id = u.id AND rsub.status NOT IN ('REJECTED', 'DISBURSED', 'CLOSED') ORDER BY rsub.id DESC LIMIT 1) as pending_reloan_stage,
        (SELECT reloan_number FROM reloans rsub WHERE rsub.user_id = u.id AND rsub.status NOT IN ('REJECTED', 'DISBURSED', 'CLOSED') ORDER BY rsub.id DESC LIMIT 1) as pending_reloan_number,
        (SELECT requested_amount FROM reloans rsub WHERE rsub.user_id = u.id AND rsub.status NOT IN ('REJECTED', 'DISBURSED', 'CLOSED') ORDER BY rsub.id DESC LIMIT 1) as pending_reloan_amount,
        l.branch_id as operational_branch_id,
        b.name as operational_branch_name,
        b.code as operational_branch_code,
        b.city as operational_branch_city
      FROM users u
      LEFT JOIN leads l ON l.id = (SELECT lsub.id FROM leads lsub WHERE lsub.user_id = u.id ORDER BY lsub.id DESC LIMIT 1)
      LEFT JOIN (
        SELECT cba_inner.*
        FROM customer_bank_accounts cba_inner
        INNER JOIN (
          SELECT user_id, MAX(id) AS max_id
          FROM customer_bank_accounts
          GROUP BY user_id
        ) cba_latest ON cba_latest.max_id = cba_inner.id
      ) cba ON cba.user_id = u.id
      LEFT JOIN branches b ON b.id = l.branch_id
      LEFT JOIN panel_users pu_tl ON (pu_tl.id = l.team_leader_id AND (pu_tl.status = 'ACTIVE' OR pu_tl.status = '1'))
      LEFT JOIN branches b_tl ON b_tl.id = pu_tl.branch_id
      LEFT JOIN panel_users pu_tc ON (l.assigned_to = pu_tc.id AND UPPER(pu_tc.role) IN ${TC_ROLE_SQL} AND (pu_tc.status = 'ACTIVE' OR pu_tc.status = '1'))
      LEFT JOIN panel_users pu_cm ON (pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), l.credit_manager_id) AND (pu_cm.status = 'ACTIVE' OR pu_cm.status = '1'))
      WHERE 1=1
    `;

    const params = [];

    if (search) {
      query += ` AND (
        u.mobile_number LIKE ? 
        OR u.name LIKE ? 
        OR u.email LIKE ?
        OR u.pan_number LIKE ?
        OR u.employer_name LIKE ?
        OR u.city LIKE ?
        OR l.lead_number LIKE ?
      ) `;
      const s = `%${search}%`;
      params.push(s, s, s, s, s, s, s);
    }

    if (status && status !== 'all') {
      const statusUpper = String(status).toUpperCase().trim().replace(/[\s-]+/g, '_');
      if (['ACTIVE', 'DISBURSED', 'DISBURSED_ACTIVE'].includes(statusUpper)) {
        query += ` AND (l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'COMPLETED', 'FUNDS_TRANSFERRED') OR l.current_stage = 'DISBURSED' OR (SELECT COUNT(*) FROM loans lnsub WHERE (lnsub.user_id = u.id OR lnsub.lead_id = l.id) AND lnsub.status IN ('ACTIVE', 'DISBURSED')) > 0) `;
      } else if (['OVERDUE', 'DUE'].includes(statusUpper)) {
        query += ` AND (l.status = 'OVERDUE' OR l.status LIKE '%OVERDUE%' OR (SELECT COUNT(*) FROM loans lnsub WHERE (lnsub.user_id = u.id OR lnsub.lead_id = l.id) AND lnsub.status IN ('OVERDUE', 'Overdue')) > 0) `;
      } else if (['REJECTED', 'REJECT'].includes(statusUpper)) {
        query += ` AND (l.status = 'REJECTED' OR l.status LIKE '%REJECT%' OR l.rejected_at IS NOT NULL) `;
      } else if (['SENT_TO_CREDIT', 'CREDIT'].includes(statusUpper)) {
        query += ` AND (l.current_stage = 'CREDIT' OR l.status IN ('SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'SENT_TO_CREDIT_BY_TELECALLER', 'CREDIT', 'CREDIT_REVIEW', 'CREDIT_PENDING', 'CREDIT_IN_PROGRESS', 'CREDIT_APPROVED', 'PROCEED_TO_CAM', 'CAM_SAVED', 'CAM_APPROVED', 'SANCTION_PENDING', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_PENDING', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED')) `;
      } else if (['SENT_TO_FCU', 'FCU'].includes(statusUpper)) {
        query += ` AND (l.current_stage = 'FCU' OR l.status LIKE '%FCU%') `;
      } else if (['ONBOARDING_IN_PROGRESS', 'TELECALLER', 'ONBOARDING', 'CALLING'].includes(statusUpper)) {
        query += ` AND (l.current_stage IN ('TELECALLER', 'ONBOARDING', 'CALLING') OR l.status IN ('TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'ONBOARDING_PENDING', 'ONBOARDING_IN_PROGRESS', 'FOLLOW_UP', 'CALL_BACK', 'DOCUMENTS_PENDING', 'DOCUMENT_PENDING')) `;
      } else if (['NEW_LEAD', 'NEW'].includes(statusUpper)) {
        query += ` AND (l.status IN ('NEW', 'NEW_LEAD', 'PENDING') OR l.status IS NULL) `;
      } else if (['CLOSED', 'COMPLETED', 'SETTLED'].includes(statusUpper)) {
        query += ` AND (l.status IN ('CLOSED', 'Closed', 'COMPLETED') OR (SELECT COUNT(*) FROM loans lnsub WHERE (lnsub.user_id = u.id OR lnsub.lead_id = l.id) AND lnsub.status IN ('CLOSED', 'Closed', 'COMPLETED')) > 0) `;
      } else if (statusUpper === 'IN_PROGRESS') {
        query += ` AND (l.status NOT IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active', 'REJECTED') AND l.current_stage != 'DISBURSED') `;
      }
    }

    // Timeframe & Date Range Filters (sargable)
    if (timeframe && timeframe !== 'all' && timeframe !== 'total' && timeframe !== 'custom') {
      if (timeframe === 'today') {
        query += ` AND u.created_at >= CURDATE() AND u.created_at < CURDATE() + INTERVAL 1 DAY `;
      } else if (timeframe === 'yesterday') {
        query += ` AND u.created_at >= CURDATE() - INTERVAL 1 DAY AND u.created_at < CURDATE() `;
      } else if (timeframe === 'this_week') {
        query += ` AND u.created_at >= DATE_SUB(CURDATE(), INTERVAL (WEEKDAY(CURDATE())) DAY) AND u.created_at < CURDATE() + INTERVAL 1 DAY `;
      } else if (timeframe === 'this_month') {
        query += ` AND u.created_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01') AND u.created_at < DATE_FORMAT(CURDATE() + INTERVAL 1 MONTH, '%Y-%m-01') `;
      } else if (timeframe === 'previous_month') {
        query += ` AND u.created_at >= DATE_FORMAT(CURDATE() - INTERVAL 1 MONTH, '%Y-%m-01') AND u.created_at < DATE_FORMAT(CURDATE(), '%Y-%m-01') `;
      } else if (timeframe === 'this_year') {
        query += ` AND u.created_at >= DATE_FORMAT(CURDATE(), '%Y-01-01') AND u.created_at < DATE_FORMAT(CURDATE() + INTERVAL 1 YEAR, '%Y-01-01') `;
      }
    } else if (startDate || endDate) {
      if (startDate) {
        query += ` AND u.created_at >= ? `;
        params.push(`${String(startDate)} 00:00:00`);
      }
      if (endDate) {
        query += ` AND u.created_at <= ? `;
        params.push(`${String(endDate)} 23:59:59`);
      }
    }

    query += ` ORDER BY u.id DESC LIMIT ? OFFSET ? `;
    params.push(parseInt(limit, 10), parseInt(offset, 10));

    const [rows] = await pool.query(query, params);

    // Compute stats across all users using fast aggregations with 60s memory cache
    let statsData = userStatsCache;
    if (!statsData || Date.now() - userStatsCacheTime > USER_STATS_CACHE_TTL) {
      try {
        const [uCounts] = await pool.query('SELECT COUNT(*) as totalUsers FROM users');
        const [kycCounts] = await pool.query('SELECT COUNT(*) as kycCount FROM users WHERE pan_number IS NOT NULL AND pan_number != "" AND aadhaar_number IS NOT NULL AND aadhaar_number != ""');
        const [actCounts] = await pool.query("SELECT COUNT(DISTINCT user_id) as activeLoansCount FROM loans WHERE status IN ('ACTIVE', 'DISBURSED')");
        const [outCounts] = await pool.query("SELECT COALESCE(SUM(balance_due), 0) as totalOutstandingSum FROM collections WHERE balance_due > 0");

        const rejectedLoans = rejResult && Array.isArray(rejResult.data) ? rejResult.data.length : 0;
        const total = Number(uCounts[0]?.totalUsers || 0);
        const active = Number(actCounts[0]?.activeLoansCount || 0);
        const rejected = Math.min(total, Number(rejectedLoans || 0));
        const inProgress = Math.max(0, total - active - rejected);
        const kycVerified = Number(kycCounts[0]?.kycCount || 0);
        const totalOutstanding = Number(outCounts[0]?.totalOutstandingSum || 0);

        statsData = {
          total,
          active,
          inProgress,
          rejected,
          kycVerified,
          totalOutstanding
        };
        userStatsCache = statsData;
        userStatsCacheTime = Date.now();
      } catch (err) {
        console.warn('[userModel] Error computing fast customer stats:', err.message);
        statsData = statsData || { total: 0, active: 0, inProgress: 0, rejected: 0, kycVerified: 0, totalOutstanding: 0 };
      }
    }

    const totalCount = statsData.total;
    const rejectedCount = statsData.rejected;
    const activeCount = statsData.active;
    const inProgressCount = statsData.inProgress;
    const kycVerifiedCount = statsData.kycVerified;
    const totalPortfolioOutstanding = statsData.totalOutstanding;

    const { domainMap, userDomainMap } = await loadDomainAgeMap().catch(() => ({ domainMap: new Map(), userDomainMap: new Map() }));

    // Batch-resolve any pending corporate domains on this page via free Registry RDAP (cached)
    const pendingDomList = [];
    for (const r of rows) {
      if (!r.official_email) continue;
      const pre = resolveCustomerDomainInfo(r.official_email, r.id, domainMap, userDomainMap);
      if (pre.domainAge === 'Domain Age Pending' && pre.emailDomain) {
        pendingDomList.push(pre.emailDomain);
      }
    }
    if (pendingDomList.length > 0) {
      const batchResolved = await resolvePendingDomainsBatch(pendingDomList, 15, 6).catch(() => new Map());
      for (const [rootDom, entry] of batchResolved.entries()) {
        domainMap.set(rootDom, entry);
      }
      for (const d of pendingDomList) {
        const root = getRegistrableDomain(d);
        if (batchResolved.has(root)) {
          domainMap.set(d, batchResolved.get(root));
        }
      }
    }

    // Fetch live API deduction ledger matched log-to-log across Bharat API Cloud & DB records
    const customerSpendMap = await getCustomerApiSpendMap().catch(() => new Map());

    const mappedCustomers = rows.map((r) => {
      const spendEntry = customerSpendMap.get(Number(r.id));
      const apiSpent = spendEntry ? spendEntry.spent : 0;
      const apiChecksCount = spendEntry ? spendEntry.checks : 0;
      const leadVal = r.lead_number || `FL-LEAD-${r.id}`;
      const appVal = r.latest_lead_id ? `APP-${String(r.latest_lead_id).padStart(4, '0')}` : `APP-${String(r.id).padStart(4, '0')}`;
      const customerName = r.name || (r.first_name ? `${r.first_name} ${r.last_name || ''}`.trim() : null) || `Applicant ${r.mobile_number}`;
      const isLeadDisbursed = ['DISBURSED', 'ACTIVE', 'Disbursed', 'Active'].includes(r.latest_lead_status) || r.current_stage === 'DISBURSED';
      const isLeadClosed = ['CLOSED', 'Closed', 'COMPLETED', 'Completed'].includes(r.latest_lead_status) || r.latest_loan_status === 'Closed';
      const hasClosedLoan = Number(r.closed_loans || 0) > 0 || isLeadClosed;
      const hasActiveDisbursedLoan = Number(r.active_loans || 0) > 0 || (isLeadDisbursed && !isLeadClosed);
      const hasPendingReloanApp = Boolean(r.pending_reloan_status || r.pending_reloan_stage || (r.is_reloan && r.latest_lead_status && !['CLOSED', 'DISBURSED', 'ACTIVE'].includes(r.latest_lead_status)));
      const loanVal = (isLeadDisbursed || hasActiveDisbursedLoan || hasClosedLoan) && r.loan_id ? String(r.loan_id) : null;
      const numId = Number(r.id);
      const rejInfo = rejMap.get(numId) || (r.latest_lead_id ? rejMap.get(Number(r.latest_lead_id)) : null);
      const userIsRejected = isUserRejected(r, rejInfo);

      let actualStatus = 'New Lead';
      if (r.latest_loan_status === 'Overdue') {
        actualStatus = 'Overdue';
      } else if (hasActiveDisbursedLoan) {
        actualStatus = (r.latest_lead_status === 'DISBURSED') ? 'Disbursed' : 'Active Loan';
      } else if (hasPendingReloanApp) {
        actualStatus = r.pending_reloan_stage || r.pending_reloan_status || r.latest_lead_status || 'In Progress';
      } else if (hasClosedLoan) {
        actualStatus = 'Closed';
      } else if (userIsRejected) {
        actualStatus = r.latest_lead_status || 'REJECTED';
      } else if (r.latest_lead_status && r.latest_lead_status.trim()) {
        actualStatus = r.latest_lead_status.trim();
      } else {
        actualStatus = 'New Lead';
      }

      let finalOutstanding = Number(r.total_outstanding || 0);
      if (actualStatus === 'Closed' || (hasClosedLoan && Number(r.active_loans || 0) === 0)) {
        finalOutstanding = 0;
      }

      const income = Number(r.monthly_income || r.salary || 0);
      let riskGrade = 'Medium';
      if (income >= 40000 && r.pan_number && r.aadhaar_number) {
        riskGrade = 'Low';
      } else if (income > 0 && income < 25000) {
        riskGrade = 'High';
      }

      const rejectionReasonVal = rejInfo
        ? (rejInfo.remarks || (rejInfo.reasons && rejInfo.reasons.join(' • ')) || 'Policy / Verification Rejection')
        : (r.rejection_reason || (userIsRejected ? 'Policy / Eligibility Rejection' : null));

      const refInfo = resolveCustomerReferral(r, staff);
      const domainInfo = resolveCustomerDomainInfo(r.official_email, r.id, domainMap, userDomainMap);

      return {
        id: `CUST-${String(r.id).padStart(3, '0')}`,
        dbId: r.id,
        leadId: r.latest_lead_id || r.id,
        leadNumber: leadVal,
        appNumber: appVal,
        loanId: loanVal,
        name: customerName,
        mobile: r.mobile_number,
        email: r.email || `user${r.id}@friendlysalary.com`,
        pan: r.pan_number || '—',
        panName: r.aadhaar_name || customerName,
        panVerified: Boolean(r.pan_number),
        aadhaar: r.aadhaar_number ? `XXXX-XXXX-${r.aadhaar_number.slice(-4)}` : '—',
        aadhaarVerified: Boolean(r.aadhaar_number),
        dob: r.date_of_birth ? safeFormatDate(r.date_of_birth) : '—',
        gender: r.gender || '—',
        employer: r.employer_name || '—',
        companyType: r.company_type || '—',
        role: r.designation || r.employment_type || '—',
        officialEmail: domainInfo.officialEmail,
        professionalEmail: domainInfo.professionalEmail,
        emailDomain: domainInfo.emailDomain,
        domainAge: domainInfo.domainAge,
        domainAgeYears: domainInfo.domainAgeYears,
        domainCreationDate: domainInfo.domainCreationDate,
        corporateEmailStatus: r.official_email ? 'VERIFIED' : '—',
        salary: income,
        bankName: r.bank_name || '—',
        accountNumber: r.account_number ? `••••${String(r.account_number).slice(-4)}` : '—',
        accountNumberFull: r.account_number || '—',
        ifscCode: r.ifsc_code || '—',
        bankBranchName: r.branch_name || '—',
        accountHolderName: r.account_holder_name || customerName || '—',
        branchName: r.operational_branch_name || null,
        branchCode: r.operational_branch_code || null,
        branchId: r.operational_branch_id || null,
        branchCity: r.operational_branch_city || null,
        operationalBranchName: r.operational_branch_name || null,
        operationalBranchCode: r.operational_branch_code || null,
        branch_name: r.operational_branch_name || null,
        branch_code: r.operational_branch_code || null,
        bankVerified: Boolean(
          r.account_number &&
          (!r.bank_verification_status || ['VERIFIED', 'SUCCESS'].includes(String(r.bank_verification_status).toUpperCase()))
        ),
        bankVerificationStatus: r.bank_verification_status || (r.account_number ? 'VERIFIED' : 'PENDING'),
        pennyDropStatus: r.penny_drop_status || (r.account_number ? 'SUCCESS' : 'PENDING'),
        city: (r.city && r.city !== 'null') ? r.city : (r.state || '—'),
        state: (r.state && r.state !== 'null') ? r.state : '—',
        pincode: r.pincode || '—',
        address: r.current_address || '—',
        currentAddress: r.current_address || '—',
        latitude: r.latitude || null,
        longitude: r.longitude || null,
        ipAddress: r.ip_address || null,
        deviceModel: r.device_model || null,
        leadSource: refInfo.leadSource,
        referralChannel: refInfo.referralChannel,
        referredByName: refInfo.referredByName,
        referralCode: refInfo.referralCode,
        dsaPartnerName: refInfo.dsaPartnerName,
        dsaAgencyName: refInfo.dsaAgencyName,
        teamLeaderName: r.team_leader_name || null,
        teamLeaderId: r.team_leader_id || null,
        teamLeaderBranchName: r.team_leader_branch_name || r.operational_branch_name || null,
        teamLeaderBranchCode: r.team_leader_branch_code || r.operational_branch_code || null,
        tlName: r.team_leader_name || null,
        tlId: r.team_leader_id || null,
        tlBranchName: r.team_leader_branch_name || r.operational_branch_name || null,
        tlBranchCode: r.team_leader_branch_code || r.operational_branch_code || null,
        telecallerName: refInfo.telecallerName,
        assignedTelecaller: refInfo.assignedTelecaller,
        creditManagerName: r.credit_name || null,
        assignedCreditManager: r.credit_name || null,
        creditManagerId: r.credit_manager_id || r.credit_assigned_to || null,
        assignedCreditId: r.credit_assigned_to || r.credit_manager_id || null,
        kyc: (r.pan_number && r.aadhaar_number) ? 'Verified' : (r.pan_number || r.aadhaar_number) ? 'Under Review' : 'Pending',
        risk: riskGrade,
        status: actualStatus,
        telecallerStage: r.current_stage || r.latest_lead_status || 'NEW_LEAD',
        currentStage: r.current_stage || null,
        leadStatus: r.latest_lead_status || null,
        latestLeadStatus: r.latest_lead_status || null,
        latestLoanStatus: r.latest_loan_status || null,
        rejectionReason: rejectionReasonVal,
        loans: Number(r.total_loans || 0),
        closedLoans: Number(r.closed_loans || 0),
        activeLoans: Number(r.active_loans || 0),
        isReloan: Number(r.total_loans || 0) > 0 || Boolean(r.pending_reloan_status || r.pending_reloan_stage),
        reloanCycle: r.pending_reloan_number ? `R${Math.max(1, Number(r.closed_loans || 1))}` : (Number(r.total_loans || 0) > 1 ? `R${Number(r.total_loans) - 1}` : null),
        cycleTag: r.pending_reloan_number ? `R${Math.max(1, Number(r.closed_loans || 1))}` : (Number(r.total_loans || 0) > 1 ? `R${Number(r.total_loans) - 1}` : (Number(r.total_loans || 0) === 1 ? 'Fresh' : null)),
        hasPendingReloan: (Number(r.total_loans || 0) > 0 || Number(r.closed_loans || 0) > 0) && Boolean(r.pending_reloan_status || r.pending_reloan_stage),
        pendingReloanTag: ((Number(r.total_loans || 0) > 0 || Number(r.closed_loans || 0) > 0) && Boolean(r.pending_reloan_status || r.pending_reloan_stage)) ? `R${Math.max(1, Number(r.closed_loans || 1))}` : null,
        pendingReloanStage: r.pending_reloan_stage || r.pending_reloan_status || null,
        pendingReloanNumber: r.pending_reloan_number || null,
        pendingReloanAmount: Number(r.pending_reloan_amount || 0),
        loanAmount: Number(r.total_loan_amount || r.total_disbursed_amount || 0),
        disbursedAmount: Number(r.total_loan_amount || r.total_disbursed_amount || 0),
        outstanding: finalOutstanding,
        requestedAmount: Number(r.requested_amount || r.approved_amount || 0),
        loanPurpose: r.loan_purpose ? String(r.loan_purpose).replace(/_/g, ' ').toUpperCase() : 'Personal / Payday',
        apiSpent: apiSpent,
        apiChecksCount: apiChecksCount,
        isEligibleForApiTracking: true,
        joined: safeFormatDate(r.created_at),
        createdAt: r.created_at ? new Date(r.created_at).toISOString() : null
      };
    });

    return {
      customers: mappedCustomers,
      data: mappedCustomers,
      stats: {
        total: totalCount,
        active: activeCount,
        inProgress: inProgressCount,
        rejected: rejectedCount,
        kycVerified: kycVerifiedCount,
        totalOutstanding: totalPortfolioOutstanding
      },
      total: totalCount,
      page: parseInt(page, 10),
      limit: parseInt(limit, 10)
    };
  },

  /**
   * Get 360-degree customer profile with cross-panel activity timeline
   */
  async getCustomer360(userId, leadIdHint = null) {
    const rawVal = String(userId || '').trim();
    const isExplicitLeadOrLoan = /^(LEAD-|FL-LEAD-|GP-LEAD-|LN-|APP-)/i.test(rawVal) || /-R\d+$/i.test(rawVal);
    const cleanId = rawVal
      .replace(/^CUST-/i, '')
      .replace(/^FL-LEAD-/i, '')
      .replace(/^GP-LEAD-/i, '')
      .replace(/^LEAD-/i, '')
      .replace(/^APP-/i, '')
      .replace(/^LN-/i, '')
      .trim();
    const cleanNumericLead = cleanId.replace(/-R\d+$/i, '').trim();

    let userRows = [];
    // If an explicit leadId hint is given, resolve directly via leads first
    if (leadIdHint) {
      const [hintUsers] = await pool.query(
        `SELECT u.* FROM users u
         JOIN leads l ON (l.user_id = u.id OR l.mobile = u.mobile_number)
         WHERE l.id = ? OR l.lead_number = ?
         LIMIT 1`,
        [leadIdHint, String(leadIdHint)]
      ).catch(() => [[]]);
      if (hintUsers && hintUsers.length > 0) userRows = hintUsers;
    }

    // If explicitly prefixed with LEAD-/LN-/APP-, prioritize lead & loan tables before users.id
    if ((!userRows || userRows.length === 0) && isExplicitLeadOrLoan) {
      const [prefUsers] = await pool.query(
        `SELECT u.* FROM users u
         LEFT JOIN leads l ON (l.user_id = u.id OR l.mobile = u.mobile_number)
         LEFT JOIN loans ln ON (ln.lead_id = l.id OR ln.user_id = u.id)
         LEFT JOIN reloans rl ON (rl.lead_id = l.id OR rl.user_id = u.id)
         WHERE l.lead_number = ? OR l.lead_number = ? OR l.application_no = ? OR l.lead_reference_no = ?
            OR ln.loan_account_number = ? OR rl.reloan_number = ? OR l.id = ?
         LIMIT 1`,
        [rawVal, `LEAD-${cleanNumericLead}`, rawVal, rawVal, rawVal, rawVal, /^\d+$/.test(cleanNumericLead) ? Number(cleanNumericLead) : -1]
      ).catch(() => [[]]);
      if (prefUsers && prefUsers.length > 0) userRows = prefUsers;
    }

    if ((!userRows || userRows.length === 0) && /^\d+$/.test(cleanId) && !isExplicitLeadOrLoan) {
      [userRows] = await pool.query('SELECT * FROM users WHERE id = ?', [cleanId]).catch(() => [[]]);
    }
    if (!userRows || userRows.length === 0) {
      [userRows] = await pool.query(
        'SELECT * FROM users WHERE mobile_number = ? OR email = ? OR id = ? OR UPPER(pan_number) = UPPER(?)',
        [rawVal, rawVal, rawVal, rawVal]
      ).catch(() => [[]]);
    }
    if (!userRows || userRows.length === 0) {
      const [leadUsers] = await pool.query(
        `SELECT u.* FROM users u 
         LEFT JOIN leads l ON (l.user_id = u.id OR l.mobile = u.mobile_number)
         LEFT JOIN loans ln ON (ln.lead_id = l.id OR ln.user_id = u.id)
         LEFT JOIN reloans rl ON (rl.lead_id = l.id OR rl.user_id = u.id)
         WHERE l.lead_number = ? OR l.lead_number = ? OR l.application_no = ? OR l.lead_reference_no = ?
            OR UPPER(l.pan_number) = UPPER(?) OR l.mobile = ? OR l.alternate_mobile = ?
            OR ln.loan_account_number = ? OR rl.reloan_number = ?
            OR l.id = ? OR l.lead_number LIKE ?
         LIMIT 1`,
        [
          rawVal,
          `LEAD-${cleanNumericLead}`,
          rawVal,
          rawVal,
          rawVal,
          rawVal,
          rawVal,
          rawVal,
          rawVal,
          /^\d+$/.test(cleanNumericLead) ? Number(cleanNumericLead) : -1,
          `%${cleanId}%`
        ]
      ).catch(() => [[]]);
      if (leadUsers && leadUsers.length > 0) {
        userRows = leadUsers;
      }
    }
    if (!userRows || userRows.length === 0) return null;

    const u = userRows[0];
    const numericId = u.id;

    // Fetch related records from live tables (strictly active staff members)
    const [staff] = await pool.query('SELECT id, name, email, phone, role, status FROM panel_users WHERE status = "ACTIVE" OR status = "1"').catch(() => [[]]);
    const [leads] = await pool.query('SELECT * FROM leads WHERE user_id = ? OR mobile = ? ORDER BY id ASC', [numericId, u.mobile_number]).catch(() => [[]]);

    // Fetch operational branch for this customer
    const leadBranchId = (leads && leads.length > 0) ? (leads[leads.length - 1].branch_id || leads[0].branch_id) : (u.city?.toLowerCase().includes('delhi') ? 1 : null);
    let operationalBranch = null;
    if (leadBranchId) {
      const [bRows] = await pool.query('SELECT id, name, code, city, state FROM branches WHERE id = ? LIMIT 1', [leadBranchId]).catch(() => [[]]);
      if (bRows && bRows.length > 0) {
        operationalBranch = bRows[0];
      }
    }

    // Fetch reloans applications for this user
    const [reloansRows] = await pool.query(
      'SELECT * FROM reloans WHERE user_id = ? OR lead_id IN (SELECT id FROM leads WHERE user_id = ?) ORDER BY id ASC',
      [numericId, numericId]
    ).catch(() => [[]]);

    // Fetch repayments for this user and linked loans/leads
    const [userRepayments] = await pool.query(
      `SELECT * FROM loan_repayments 
       WHERE user_id = ? 
          OR loan_id IN (SELECT loan_account_number FROM loans WHERE user_id = ? OR lead_id IN (SELECT id FROM leads WHERE user_id = ?))
          OR loan_id IN (SELECT id FROM loans WHERE user_id = ?)
          OR loan_id IN (SELECT lead_number FROM leads WHERE user_id = ?)
          OR loan_id IN (SELECT id FROM leads WHERE user_id = ?)
       ORDER BY id DESC`,
      [numericId, numericId, numericId, numericId, numericId, numericId]
    ).catch(() => [[]]);

    // Fetch payments from payments table for this user
    const [userPayments] = await pool.query(
      `SELECT * FROM payments 
       WHERE (loan_id IN (SELECT id FROM loans WHERE user_id = ?) 
          OR lead_id IN (SELECT id FROM leads WHERE user_id = ?) 
          OR lead_id = ?) 
       ORDER BY id DESC`,
      [numericId, numericId, numericId]
    ).catch(() => [[]]);

    // Build unified, deduplicated repayment transaction records
    const seenTxnKeys = new Set();
    const unifiedRepayments = [];

    const getTxnKey = (item) => {
      const rzpId = (item.razorpay_payment_id || item.transaction_reference || item.bank_reference || '').trim().toLowerCase();
      if (rzpId && rzpId !== 'null' && rzpId !== 'undefined') return `rzp_${rzpId}`;
      const orderId = (item.order_id || item.razorpay_order_id || item.payment_session_id || '').trim().toLowerCase();
      if (orderId && orderId !== 'null' && orderId !== 'undefined') return `ord_${orderId}`;
      const amt = Number(item.amount || 0);
      const dt = safeFormatDate(item.payment_time || item.payment_date || item.created_at);
      return `amt_${amt}_dt_${dt}_id_${item.id}`;
    };

    // 1. Process loan_repayments table
    for (const lr of (userRepayments || [])) {
      if (lr.status && !['SUCCESS', 'PAID', 'Success', 'COMPLETED', 'captured'].includes(lr.status)) {
        continue;
      }
      const key = getTxnKey(lr);
      if (seenTxnKeys.has(key)) continue;
      seenTxnKeys.add(key);

      const rzpKey = (lr.razorpay_payment_id || '').trim().toLowerCase();
      if (rzpKey) seenTxnKeys.add(`rzp_${rzpKey}`);
      const ordKey = (lr.order_id || lr.razorpay_order_id || lr.payment_session_id || '').trim().toLowerCase();
      if (ordKey) seenTxnKeys.add(`ord_${ordKey}`);

      let paymentMode = lr.payment_method || 'Online Gateway';
      if (lr.raw_response) {
        try {
          const parsed = typeof lr.raw_response === 'string' ? JSON.parse(lr.raw_response) : lr.raw_response;
          if (parsed.method) {
            paymentMode = parsed.wallet ? `Wallet (${parsed.wallet})` : (parsed.method === 'upi' ? 'UPI' : (parsed.method === 'card' ? 'Debit/Credit Card' : parsed.method.toUpperCase()));
          }
        } catch { }
      }

      unifiedRepayments.push({
        id: `LR-${lr.id}`,
        dbId: lr.id,
        sourceTable: 'loan_repayments',
        loanId: lr.loan_id,
        amount: Number(lr.amount || 0),
        waiverAmount: Number(lr.waiver_amount || 0),
        discountAmount: 0,
        balanceAfterPayment: lr.balance_after_payment !== null && lr.balance_after_payment !== undefined ? Number(lr.balance_after_payment) : null,
        transactionId: lr.razorpay_payment_id || lr.bank_reference || lr.order_id || `TXN-LR-${lr.id}`,
        orderId: lr.order_id || lr.razorpay_order_id || null,
        paymentDate: safeFormatDate(lr.payment_time || lr.created_at),
        paymentTime: formatToIST(lr.payment_time || lr.created_at),
        rawPaymentDate: lr.payment_time || lr.created_at,
        paymentMethod: lr.payment_method || 'Online Payment',
        paymentMode: paymentMode,
        remarks: lr.payment_message || 'Online Gateway Repayment',
        proofUrl: null,
        status: (lr.status || 'SUCCESS').toUpperCase()
      });
    }

    // 2. Process payments table
    for (const p of (userPayments || [])) {
      if (p.status && !['SUCCESS', 'PAID', 'Success', 'COMPLETED'].includes(p.status)) {
        continue;
      }
      const key = getTxnKey(p);
      const rzpRef = (p.transaction_reference || '').trim().toLowerCase();
      if (seenTxnKeys.has(key) || (rzpRef && seenTxnKeys.has(`rzp_${rzpRef}`))) {
        continue;
      }
      seenTxnKeys.add(key);
      if (rzpRef) seenTxnKeys.add(`rzp_${rzpRef}`);

      unifiedRepayments.push({
        id: `PAY-${p.id}`,
        dbId: p.id,
        sourceTable: 'payments',
        loanId: p.loan_id,
        leadId: p.lead_id,
        amount: Number(p.amount || 0),
        waiverAmount: Number(p.waiver_amount || 0),
        discountAmount: Number(p.discount_amount || 0),
        balanceAfterPayment: null,
        transactionId: p.transaction_reference || `TXN-PAY-${p.id}`,
        orderId: null,
        paymentDate: safeFormatDate(p.payment_date || p.created_at),
        paymentTime: formatToIST(p.payment_date || p.created_at),
        rawPaymentDate: p.payment_date || p.created_at,
        paymentMethod: p.payment_method || 'Bank Transfer',
        paymentMode: p.payment_method || 'Bank Transfer (UTR)',
        remarks: p.remarks || 'Direct Repayment Reconciled',
        proofUrl: p.proof_url || null,
        status: (p.status || 'SUCCESS').toUpperCase()
      });
    }

    // Sort all repayment transactions newest first
    unifiedRepayments.sort((a, b) => {
      const timeA = a.rawPaymentDate ? new Date(a.rawPaymentDate).getTime() : 0;
      const timeB = b.rawPaymentDate ? new Date(b.rawPaymentDate).getTime() : 0;
      return timeB - timeA;
    });

    // Fetch all genuinely disbursed loans strictly from loans table
    const [disbursedLeads] = await pool.query(`
      SELECT 
        ln.id as loan_db_id,
        COALESCE(ln.loan_account_number, CONCAT('LN-', ln.id)) as loan_id,
        COALESCE(l.lead_number, ln.loan_account_number, CONCAT('FL-LEAD-', ln.lead_id)) as lead_number,
        COALESCE(l.id, ln.lead_id, 0) as lead_db_id,
        COALESCE(ln.user_id, l.user_id) as user_id,
        CASE 
          WHEN ln.status IN ('CLOSED', 'Closed', 'COMPLETED') AND (l.is_reloan = 1 OR l.previous_loan_id = ln.id) THEN 'Personal Loan'
          WHEN l.loan_purpose = 'Re-Loan' AND (ln.lead_id = l.id) THEN 'Personal Loan'
          ELSE COALESCE(l.loan_purpose, 'Personal Loan')
        END as purpose,
        CAST(
          COALESCE(
            NULLIF(ln.principal_amount, 0),
            NULLIF(l.approved_amount, 0),
            NULLIF(cam.loan_approved, 0),
            NULLIF(cam.loan_recommended, 0),
            NULLIF(cam.loan_amount, 0),
            NULLIF(l.requested_amount, 0),
            0
          ) AS DECIMAL(15,2)
        ) as principal,
        CAST(
          COALESCE(
            CASE WHEN ln.principal_amount > 0 AND ln.fees_amount > 0 THEN (ln.principal_amount - ln.fees_amount) ELSE NULL END,
            NULLIF(d.amount, 0),
            NULLIF(cam.net_disbursed_amount, 0),
            NULLIF(l.disbursed_amount, 0),
            NULLIF(l.approved_amount, 0),
            NULLIF(ln.principal_amount, 0),
            0
          ) AS DECIMAL(15,2)
        ) as bank_disbursed_amount,
        CAST(
          COALESCE(
            NULLIF(ln.total_payable, 0),
            NULLIF(cam.total_amount_payable, 0),
            NULLIF(l.repayment_amount, 0),
            0
          ) AS DECIMAL(15,2)
        ) as total_payable,
        COALESCE(
          NULLIF(ln.fees_amount, 0),
          NULLIF(COALESCE(cam.processing_fee, 0) + COALESCE(cam.gst_on_processing_fee, 0), 0),
          NULLIF(l.processing_fee, 0),
          0
        ) as fees_amount,
        COALESCE(
          CASE WHEN ln.fees_amount > 0 THEN ROUND(ln.fees_amount / 1.18, 2) ELSE NULL END,
          NULLIF(cam.processing_fee, 0),
          NULLIF(l.processing_fee, 0),
          0
        ) as processing_fee,
        COALESCE(
          CASE WHEN ln.fees_amount > 0 THEN ROUND(ln.fees_amount - (ln.fees_amount / 1.18), 2) ELSE NULL END,
          NULLIF(cam.gst_on_processing_fee, 0),
          0
        ) as gst,
        COALESCE(
          NULLIF(ln.interest_amount, 0),
          NULLIF(cam.interest_amount, 0),
          0
        ) as interest_amount,
        COALESCE(
          NULLIF(ln.interest_rate, 0),
          NULLIF(cam.roi_daily_percent, 0),
          NULLIF(cam.roi_percent, 0),
          NULLIF(l.roi, 0),
          0
        ) as interest_rate,
        COALESCE(
          NULLIF(ln.tenure_days, 0),
          NULLIF(cam.tenure_days, 0),
          NULLIF(l.tenure_days, 0),
          0
        ) as tenure,
        COALESCE(ln.disbursement_date, l.disbursement_date, ln.created_at, l.updated_at, l.created_at) as disbursed_on,
        COALESCE(
          ln.maturity_date,
          STR_TO_DATE(cam.repay_date, '%d-%m-%Y'),
          l.repayment_date,
          CASE
            WHEN COALESCE(NULLIF(ln.tenure_days, 0), NULLIF(cam.tenure_days, 0), NULLIF(l.tenure_days, 0), 0) > 0
            THEN DATE_ADD(COALESCE(ln.disbursement_date, l.disbursement_date, ln.created_at, l.updated_at, l.created_at), INTERVAL COALESCE(NULLIF(ln.tenure_days, 0), NULLIF(cam.tenure_days, 0), NULLIF(l.tenure_days, 0)) DAY)
            ELSE NULL
          END
        ) as due_date,
        CASE 
          WHEN ln.status IN ('CLOSED', 'COMPLETED', 'Closed', 'Completed') THEN 'Closed' 
          WHEN ln.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active') THEN 'Active'
          WHEN l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active') OR l.current_stage = 'DISBURSED' THEN 'Active'
          ELSE ln.status 
        END as status,
        CASE 
          WHEN ln.status IN ('CLOSED', 'Closed', 'COMPLETED') AND (l.is_reloan = 1 OR l.previous_loan_id = ln.id) THEN 0
          ELSE COALESCE(l.is_reloan, 0)
        END as is_reloan,
        CASE 
          WHEN ln.status IN ('CLOSED', 'Closed', 'COMPLETED') AND (l.is_reloan = 1 OR l.previous_loan_id = ln.id) THEN NULL
          ELSE l.reloan_cycle
        END as reloan_cycle,
        ln.created_at,
        ln.updated_at
      FROM loans ln
      LEFT JOIN leads l ON ln.lead_id = l.id
      LEFT JOIN (
        SELECT user_id, MAX(amount) as amount FROM disbursements GROUP BY user_id
      ) d ON (d.user_id = COALESCE(ln.user_id, l.user_id))
      LEFT JOIN (
        SELECT * FROM cam_details
        WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))
      ) cam ON (cam.lead_id = ln.lead_id OR cam.lead_id = l.id OR (cam.user_id = COALESCE(ln.user_id, l.user_id) AND COALESCE(ln.user_id, l.user_id) IS NOT NULL))
      WHERE (ln.user_id = ? OR l.user_id = ?)
        AND COALESCE(ln.status, '') NOT IN ('PENDING', 'CANCELLED', 'REJECTED')
        AND NOT (
          COALESCE(l.status, '') IN ('REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED')
          AND d.amount IS NULL
        )
      ORDER BY ln.id ASC
    `, [numericId, numericId]).catch(() => [[]]);

    // Also check leads table for any disbursed leads not yet in loans table
    for (const ld of leads) {
      const isDisbursedLead = (ld.status === 'DISBURSED' || ld.current_stage === 'DISBURSED')
        && !['REJECTED', 'FCU_REJECTED', 'Fraud Blacklisted', 'CANCELLED'].includes(String(ld.status || ''));
      if (isDisbursedLead) {
        const alreadyInLoans = disbursedLeads.some(
          dl => (dl.lead_db_id && String(dl.lead_db_id) === String(ld.id)) || (ld.loan_id && String(dl.loan_id) === String(ld.loan_id))
        ) || (reloansRows || []).some(rln => ld.loan_id && String(rln.reloan_number) === String(ld.loan_id));
        if (!alreadyInLoans) {
          const [camLd] = await pool.query('SELECT * FROM cam_details WHERE lead_id = ? ORDER BY id DESC LIMIT 1', [ld.id]).catch(() => [[]]);
          const cam = camLd[0] || {};
          const pAmt = Number(ld.approved_amount || cam.loan_approved || cam.loan_recommended || cam.loan_amount || ld.requested_amount || 0);
          const feeTotal = Number(cam.processing_fee || 0) + Number(cam.gst_on_processing_fee || 0) || Number(ld.processing_fee || 0);
          const netDisb = Number(cam.net_disbursed_amount || ld.disbursed_amount || (feeTotal > 0 && pAmt > feeTotal ? pAmt - feeTotal : pAmt) || 0);
          const totPayable = Number(cam.total_amount_payable || ld.repayment_amount || 0);
          const tDays = Number(cam.tenure_days || ld.tenure_days || 0);
          const disbDate = ld.disbursement_date || ld.updated_at || ld.created_at;
          const computedDueDate = ld.repayment_date || (tDays > 0 && disbDate ? new Date(new Date(disbDate).getTime() + tDays * 24 * 60 * 60 * 1000).toISOString() : null);
          disbursedLeads.push({
            loan_db_id: ld.id,
            loan_id: ld.loan_id || `LN-${ld.id}`,
            lead_number: ld.lead_number,
            lead_db_id: ld.id,
            user_id: numericId,
            purpose: ld.loan_purpose || 'Personal Loan',
            principal: pAmt,
            bank_disbursed_amount: netDisb,
            total_payable: totPayable,
            fees_amount: feeTotal,
            processing_fee: Number(cam.processing_fee || ld.processing_fee || 0),
            gst: Number(cam.gst_on_processing_fee || 0),
            interest_amount: Number(cam.interest_amount || 0),
            interest_rate: Number(cam.roi_daily_percent || cam.roi_percent || ld.roi || 0),
            tenure: tDays,
            disbursed_on: disbDate,
            due_date: computedDueDate,
            status: 'Active',
            is_reloan: ld.is_reloan || 0,
            reloan_cycle: ld.reloan_cycle,
            created_at: ld.created_at,
            updated_at: ld.updated_at
          });
        }
      }
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const realLoans = disbursedLeads.map((l, idx) => {
      const rawLoanId = String(l.loan_id || '').trim();
      const leadDbId = l.lead_db_id;
      const isCycleReloan = idx > 0;
      const cycleNum = idx + 1;
      const rCycle = isCycleReloan ? `R${idx}` : null;
      const cycleTag = isCycleReloan ? `Cycle ${cycleNum} (Reloan ${rCycle})` : 'Cycle 1 (Fresh Loan)';

      const dueDateVal = l.due_date ? new Date(l.due_date) : null;
      let dpd = 0;
      let isOverdue = false;
      let daysRemaining = 0;

      if (dueDateVal && !isNaN(dueDateVal.getTime())) {
        const dueTime = new Date(dueDateVal);
        dueTime.setHours(0, 0, 0, 0);
        const diffTime = today.getTime() - dueTime.getTime();
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays > 0 && l.status !== 'Closed') {
          dpd = diffDays;
          isOverdue = true;
        } else if (diffDays <= 0) {
          daysRemaining = Math.abs(diffDays);
        }
      }

      // Match repayments for this specific loan (strictly deduplicated)
      const matchedRepayments = unifiedRepayments.filter(r => {
        const rLoanStr = String(r.loanId || '').toLowerCase().trim();
        const rawLoanStr = String(rawLoanId || '').toLowerCase().trim();
        const leadNumStr = String(l.lead_number || '').toLowerCase().trim();
        const leadDbStr = String(leadDbId || '');
        const loanDbStr = String(l.loan_db_id || '');

        return (
          rLoanStr === rawLoanStr ||
          rLoanStr === leadNumStr ||
          rLoanStr === leadDbStr ||
          rLoanStr === loanDbStr ||
          r.loanId === l.loan_db_id ||
          r.leadId === l.lead_db_id ||
          (disbursedLeads.length === 1 && unifiedRepayments.length > 0)
        );
      });

      const txnsPaid = matchedRepayments.reduce((acc, r) => acc + Number(r.amount || 0), 0);
      const txnsWaiver = matchedRepayments.reduce((acc, r) => acc + Number(r.waiverAmount || 0) + Number(r.discountAmount || 0), 0);
      const totalWaiver = txnsWaiver > 0 ? txnsWaiver : Number(l.waiver_amount || 0);

      const math = computeLoanAmounts({
        principal: l.principal,
        netDisbursed: l.bank_disbursed_amount,
        feesAmount: l.fees_amount,
        storedTotalPayable: l.total_payable,
        storedInterestAmount: l.interest_amount,
        rawDailyRate: l.interest_rate,
        tenureDays: l.tenure,
        disbursedOn: l.disbursed_on || l.created_at,
        dueDate: l.due_date,
        closedOn: l.updated_at,
        totalPaid: txnsPaid,
        totalWaiver,
        isClosed: l.status === 'Closed'
      });

      const principalAmt = math.principal;
      const bankDisbursedAmt = math.netDisbursed;
      const dailyRatePercent = math.dailyRatePercent;
      const tenureDays = math.tenureDays;
      const fullTenureInterest = math.fullTenureInterest;
      const totalPayableAmt = math.totalPayable;
      const daysElapsed = math.daysElapsed;
      const dynamicAccruedInterest = math.accruedInterest;
      const dynamicAccruedDue = math.accruedDue;

      const totalPaid = txnsPaid > 0 ? txnsPaid : (l.status === 'Closed' ? dynamicAccruedDue : 0);
      const totalSettlementCredit = totalPaid + totalWaiver;

      // When calculating as of today/pay-date, if total paid + waiver satisfies the dynamic accrued due (or total payable), loan is fully settled and closed
      const isDynamicSettled = totalSettlementCredit > 0 && (
        (dynamicAccruedDue > 0 && totalSettlementCredit >= dynamicAccruedDue) ||
        (totalPayableAmt > 0 && totalSettlementCredit >= totalPayableAmt) ||
        (principalAmt > 0 && totalSettlementCredit >= principalAmt)
      );

      let outstandingAmt = 0;
      let totalRemainingAmt = 0;
      if (l.status === 'Closed' || isDynamicSettled) {
        outstandingAmt = 0;
        totalRemainingAmt = 0;
      } else {
        const remainingDynamic = Math.max(0, dynamicAccruedDue - totalSettlementCredit);
        const remainingMaturity = Math.max(0, totalPayableAmt - totalSettlementCredit);
        outstandingAmt = totalPayableAmt > 0 && !isOverdue ? Math.min(remainingDynamic, remainingMaturity) : remainingDynamic;
        totalRemainingAmt = remainingMaturity;
      }

      let computedStatus = l.status;
      if (l.status === 'Closed' || isDynamicSettled) {
        computedStatus = 'Closed';
        // Auto-sync MySQL database status to CLOSED if loan is dynamically settled
        if (l.loan_db_id && l.status !== 'Closed') {
          pool.query('UPDATE loans SET status = "CLOSED", updated_at = NOW() WHERE id = ?', [l.loan_db_id]).catch(() => { });
        }
        if (leadDbId && l.status !== 'Closed') {
          // Protect reloan leads from being marked CLOSED by past loan cycle settlement
          pool.query(`
            UPDATE leads 
            SET status = 'CLOSED', updated_at = NOW() 
            WHERE id = ? AND (is_reloan IS NULL OR is_reloan = 0)
          `, [leadDbId]).catch(() => { });
        }
      } else if (isOverdue && outstandingAmt > 0) {
        computedStatus = 'Overdue';
      } else {
        computedStatus = 'Active';
      }

      // Update balanceAfterPayment for matched repayments if loan is closed
      const adjustedRepayments = matchedRepayments.map(r => ({
        ...r,
        balanceAfterPayment: (computedStatus === 'Closed' || isDynamicSettled) ? 0 : r.balanceAfterPayment
      }));

      return {
        id: rawLoanId,
        dbId: leadDbId,
        leadNumber: l.lead_number,
        product: l.purpose ? `${String(l.purpose).replace(/_/g, ' ').toUpperCase()}` : 'Personal Loan',
        cycleIndex: idx,
        cycleNumber: cycleNum,
        cycleTag,
        isReloan: isCycleReloan,
        reloanCycle: l.reloan_cycle || (isCycleReloan ? `R${cycleNum - 1}` : null),
        principal: principalAmt,
        disbursed: bankDisbursedAmt,
        processingFee: Number(l.processing_fee || 0),
        gst: Number(l.gst || 0),
        interestAmount: fullTenureInterest,
        totalPayable: totalPayableAmt,
        accruedDue: dynamicAccruedDue,
        accruedInterest: dynamicAccruedInterest,
        daysElapsed,
        totalPaid,
        totalWaiver,
        waiverAmount: totalWaiver,
        outstanding: outstandingAmt,
        outstandingToday: outstandingAmt,
        outstandingTotal: totalRemainingAmt,
        tenure: tenureDays > 0 ? `${tenureDays}d` : '—',
        rate: dailyRatePercent > 0 ? formatLoanRate(dailyRatePercent) : '—',
        dpd: math.dpd || dpd,
        isOverdue: math.isOverdue || isOverdue,
        daysRemaining: math.daysRemaining ?? daysRemaining,
        overduePenalty: (math.isOverdue || isOverdue) ? Number((outstandingAmt * 0.02 * (math.dpd || dpd)).toFixed(2)) : 0,
        status: computedStatus,
        disbursedOn: safeFormatDate(l.disbursed_on, l.created_at),
        disbursedTime: formatToIST(l.disbursed_on || l.created_at),
        dueDate: l.due_date ? safeFormatDate(l.due_date, l.created_at) : '—',
        dueDateTime: l.due_date ? formatToIST(l.due_date) : '—',
        repaymentTrack: computedStatus === 'Closed'
          ? 'Fully Repaid (0 DPD)'
          : (isOverdue ? `Overdue (${dpd} DPD)` : `On-Time Active (${daysRemaining}d Left)`),
        repayments: adjustedRepayments,
        createdAt: l.created_at
      };
    });

    // Check for reloans in reloans table that are genuinely disbursed or active
    if (reloansRows && reloansRows.length > 0) {
      for (const rln of reloansRows) {
        const isDisbursedReloan = ['DISBURSED', 'ACTIVE', 'CLOSED', 'Closed', 'COMPLETED'].includes(rln.status) || rln.current_stage === 'DISBURSED';
        if (!isDisbursedReloan) {
          // Un-disbursed reloan applications MUST NEVER appear in Active/Past Loans
          continue;
        }
        const alreadyInLoans = realLoans.some(
          rl => rl.id === rln.reloan_number || rl.leadNumber === rln.reloan_number || (rl.isReloan && rln.lead_id && String(rl.dbId) === String(rln.lead_id))
        );
        if (!alreadyInLoans) {
          const cycleIdx = realLoans.length;
          const cycleNumber = cycleIdx + 1;
          const rCycle = rln.reloan_cycle || `R${Math.max(1, cycleIdx)}`;
          const [camRel] = rln.lead_id
            ? await pool.query(
                'SELECT * FROM cam_details WHERE lead_id = ? AND created_at >= DATE_SUB(?, INTERVAL 1 HOUR) ORDER BY id DESC LIMIT 1',
                [rln.lead_id, rln.created_at || new Date()]
              ).catch(() => [[]])
            : [[]];
          const [disbRel] = await pool.query(
            'SELECT amount, disbursed_at FROM disbursements WHERE user_id = ? AND disbursed_at >= DATE_SUB(?, INTERVAL 1 DAY) ORDER BY id DESC LIMIT 1',
            [numericId, rln.created_at || new Date()]
          ).catch(() => [[]]);
          const camR = camRel?.[0] || {};
          const disbR = disbRel?.[0] || {};
          const rAppr = Number(rln.approved_amount || camR.loan_approved || camR.loan_amount || rln.requested_amount || 0);
          const feeR = Number(camR.processing_fee || 0) + Number(camR.gst_on_processing_fee || 0);
          const disbDateR = disbR.disbursed_at || rln.updated_at || rln.created_at;
          const tenureR = Number(rln.tenure_days || camR.tenure_days || 0);
          const camRepayParsed = (() => {
            if (!camR.repay_date) return null;
            const m = String(camR.repay_date).match(/^(\d{2})-(\d{2})-(\d{4})$/);
            const dt = m ? new Date(`${m[3]}-${m[2]}-${m[1]}T00:00:00+05:30`) : new Date(camR.repay_date);
            if (isNaN(dt.getTime())) return null;
            if (disbDateR && dt.getTime() < new Date(disbDateR).setHours(0, 0, 0, 0)) return null;
            return dt;
          })();
          const dueDateR = camRepayParsed || (tenureR > 0 && disbDateR ? new Date(new Date(disbDateR).getTime() + tenureR * 24 * 60 * 60 * 1000) : null);

          const priorLoanIds = new Set(realLoans.map(rl => String(rl.id || '').toLowerCase().trim()).filter(Boolean));
          const rlnCreatedMs = rln.created_at ? new Date(rln.created_at).getTime() : 0;
          const matchedRelRepayments = unifiedRepayments.filter(rp => {
            const rpLoan = String(rp.loanId || '').toLowerCase().trim();
            const rlnNum = String(rln.reloan_number || '').toLowerCase().trim();
            if (rpLoan && (rpLoan === rlnNum || rpLoan === `rln-${rln.id}`)) return true;
            if (rpLoan && priorLoanIds.has(rpLoan)) return false;
            const rpMs = rp.rawPaymentDate ? new Date(rp.rawPaymentDate).getTime() : 0;
            return Boolean(rln.lead_id && String(rp.leadId) === String(rln.lead_id) && (!rlnCreatedMs || rpMs >= rlnCreatedMs));
          });
          const relPaid = matchedRelRepayments.reduce((acc, rp) => acc + Number(rp.amount || 0), 0);
          const relWaiver = matchedRelRepayments.reduce((acc, rp) => acc + Number(rp.waiverAmount || 0) + Number(rp.discountAmount || 0), 0);
          const isRelClosed = ['CLOSED', 'Closed', 'COMPLETED'].includes(rln.status);

          const mRel = computeLoanAmounts({
            principal: rAppr,
            netDisbursed: Number(disbR.amount || camR.net_disbursed_amount || 0),
            feesAmount: feeR,
            storedTotalPayable: Number(camR.total_amount_payable || 0),
            storedInterestAmount: Number(camR.interest_amount || 0),
            rawDailyRate: Number(rln.interest_rate || camR.roi_daily_percent || camR.roi_percent || 0),
            tenureDays: tenureR,
            disbursedOn: disbDateR,
            dueDate: dueDateR,
            closedOn: isRelClosed ? rln.updated_at : null,
            totalPaid: relPaid,
            totalWaiver: relWaiver,
            isClosed: isRelClosed
          });

          const rStatus = isRelClosed ? 'Closed' : (mRel.isOverdue && mRel.outstandingToday > 0 ? 'Overdue' : 'Active');

          realLoans.push({
            id: rln.reloan_number || `RLN-${rln.id}`,
            dbId: rln.lead_id || rln.id,
            leadNumber: rln.reloan_number || `RLN-${rln.id}`,
            product: 'Payday Reloan',
            cycleIndex: cycleIdx,
            cycleNumber: cycleNumber,
            cycleTag: `Cycle ${cycleNumber} (Reloan ${rCycle})`,
            isReloan: true,
            reloanCycle: rCycle,
            principal: mRel.principal,
            disbursed: mRel.netDisbursed,
            processingFee: Number(camR.processing_fee || 0),
            gst: Number(camR.gst_on_processing_fee || 0),
            interestAmount: mRel.fullTenureInterest,
            totalPayable: mRel.totalPayable,
            accruedDue: mRel.accruedDue,
            accruedInterest: mRel.accruedInterest,
            daysElapsed: mRel.daysElapsed,
            totalPaid: relPaid > 0 ? relPaid : (isRelClosed ? mRel.accruedDue : 0),
            totalWaiver: relWaiver,
            waiverAmount: relWaiver,
            outstanding: mRel.outstandingToday,
            outstandingToday: mRel.outstandingToday,
            outstandingTotal: mRel.outstandingTotal,
            tenure: mRel.tenureDays > 0 ? `${mRel.tenureDays}d` : '—',
            rate: mRel.dailyRatePercent > 0 ? formatLoanRate(mRel.dailyRatePercent) : '—',
            dpd: mRel.dpd,
            isOverdue: mRel.isOverdue,
            daysRemaining: mRel.daysRemaining,
            overduePenalty: mRel.isOverdue ? Number((mRel.outstandingToday * 0.02 * mRel.dpd).toFixed(2)) : 0,
            status: rStatus,
            disbursedOn: safeFormatDate(disbDateR, rln.created_at),
            disbursedTime: formatToIST(disbDateR),
            dueDate: dueDateR ? safeFormatDate(dueDateR, rln.created_at) : (camR.repay_date || '—'),
            dueDateTime: dueDateR ? formatToIST(dueDateR) : '—',
            repaymentTrack: rStatus === 'Closed' ? 'Fully Repaid (0 DPD)' : (mRel.isOverdue ? `Overdue (${mRel.dpd} DPD)` : `On-Time Active (${mRel.daysRemaining}d Left)`),
            repayments: matchedRelRepayments,
            createdAt: rln.created_at
          });
        }
      }
    }

    const totalDisbursed = realLoans.reduce((sum, l) => sum + (l.status !== 'In Review (Credit)' ? Number(l.disbursed || l.principal || 0) : 0), 0);
    const totalSanctioned = realLoans.reduce((sum, l) => sum + Number(l.principal || 0), 0);
    const totalPayable = realLoans.reduce((sum, l) => sum + (l.status !== 'In Review (Credit)' ? Number(l.totalPayable || 0) : 0), 0);
    const totalAccruedDue = realLoans.reduce((sum, l) => sum + (l.status !== 'Closed' && l.status !== 'In Review (Credit)' ? Number(l.accruedDue || 0) : 0), 0);
    const totalPaid = realLoans.reduce((sum, l) => sum + Number(l.totalPaid || 0), 0);
    const totalOutstanding = realLoans.reduce((sum, l) => sum + Number(l.outstandingToday ?? l.outstanding ?? 0), 0);
    const totalRemainingPayable = realLoans.reduce((sum, l) => sum + Number(l.outstandingTotal ?? l.totalPayable ?? 0), 0);
    const totalOverdue = realLoans.filter(l => l.isOverdue).reduce((sum, l) => sum + Number(l.outstanding || 0), 0);
    const maxDpd = Math.max(0, ...realLoans.map(l => Number(l.dpd || 0)));
    const hasOverdue = maxDpd > 0 || totalOverdue > 0;
    const closedLoansCount = realLoans.filter(l => l.status === 'Closed').length;
    const activeLoansCount = realLoans.filter(l => l.status === 'Active' || l.status === 'Overdue').length;
    const reloansCount = realLoans.filter(l => l.isReloan).length;

    // Determine clean customer cycle tag
    const hasPendingReloanApp = leads.some(l => l.is_reloan === 1 || Boolean(l.reloan_cycle)) || (reloansRows && reloansRows.length > 0);
    let currentCycleTag = 'Cycle 1 (Fresh Loan)';
    if (reloansCount > 0) {
      currentCycleTag = `Reloan Cycle R${reloansCount}`;
    } else if (hasPendingReloanApp) {
      const pCycle = leads.find(l => l.reloan_cycle)?.reloan_cycle || (reloansRows?.[0]?.reloan_cycle) || 'R1';
      currentCycleTag = `Reloan Cycle ${pCycle}`;
    } else if (closedLoansCount > 0 && activeLoansCount === 0) {
      currentCycleTag = 'Eligible for Reloan';
    } else if (realLoans.length === 0) {
      currentCycleTag = 'New Applicant';
    } else {
      currentCycleTag = 'Cycle 1 (Fresh Loan)';
    }
    const reloanEligibility = activeLoansCount === 0 && closedLoansCount > 0
      ? (hasPendingReloanApp ? 'Application In Progress' : 'Eligible for Reloan')
      : (activeLoansCount > 0 ? 'Active Loan Running' : 'New Applicant');

    const loanSummary = {
      totalDisbursed,
      totalSanctioned,
      totalPayable,
      totalAccruedDue,
      totalRemainingPayable,
      totalPaid,
      totalOutstanding,
      currentOutstanding: totalOutstanding,
      totalOverdue,
      maxDpd,
      hasOverdue,
      totalLoansCount: realLoans.length,
      closedLoansCount,
      activeLoansCount,
      reloansCount,
      currentCycleTag,
      reloanEligibility
    };

    // Build comprehensive document search parameters
    const leadIds = leads.map(l => l.id).filter(Boolean);
    const leadNumbers = leads.map(l => l.lead_number).filter(Boolean);

    const docClauses = ['user_id = ?', 'file_name LIKE ?'];
    const docParams = [numericId, `${numericId}\\_%`];

    if (leadIds.length > 0) {
      docClauses.push(`lead_id IN (${leadIds.map(() => '?').join(',')})`);
      docParams.push(...leadIds);
    }

    const [dbDocs] = await pool.query(
      `SELECT * FROM customer_documents WHERE ${docClauses.join(' OR ')} ORDER BY id DESC`,
      docParams
    ).catch(() => [[]]);

    const seenFns = new Set();
    const mergedDocs = [];

    // Filter registered DB documents: keep remote Cloudinary/HTTP URLs or locally present files
    for (const db of (dbDocs || [])) {
      const isRemote = Boolean(db.file_path && (String(db.file_path).startsWith('http://') || String(db.file_path).startsWith('https://')));
      const fn = (db.file_name || db.file_path || '').trim().replace(/^.*[\\\/]/, '');
      if (!fn || seenFns.has(fn.toLowerCase())) continue;
      if (!isRemote && !checkPhysicalFileExists(fn)) continue;
      seenFns.add(fn.toLowerCase());
      mergedDocs.push(db);
    }

    // Always fetch and merge FI (Field Investigation) documents from cPanel fi_documents/userID<id>
    const fiDocs = getCpanelFiDocumentsForUser(numericId);
    for (const fi of fiDocs) {
      const fnKey = (fi.fullFileName || fi.fileName || '').trim().toLowerCase();
      if (!fnKey || seenFns.has(fnKey)) continue;
      seenFns.add(fnKey);
      mergedDocs.push(fi);
    }

    // If no DB records found (legacy or direct upload), fall back to scanning cPanel customer_documents directory
    if (mergedDocs.length === 0) {
      const cpanelDocs = getCpanelDocumentsForUser(numericId);
      for (const cp of cpanelDocs) {
        const fn = (cp.fileName || '').trim().toLowerCase();
        if (!fn || seenFns.has(fn)) continue;
        seenFns.add(fn);
        mergedDocs.push(cp);
      }
    }

    const docs = mergedDocs;
    const [uan] = await pool.query('SELECT * FROM uan_details WHERE user_id = ?', [numericId]).catch(() => [[]]);
    const [crdRows] = await pool.query('SELECT * FROM credit_report_details WHERE user_id = ? ORDER BY id DESC', [numericId]).catch(() => [[]]);
    const [cam] = await pool.query('SELECT * FROM cam_details WHERE user_id = ? ORDER BY id DESC LIMIT 1', [numericId]).catch(() => [[]]);
    const [faceMatch] = await pool.query('SELECT * FROM face_match_details WHERE user_id = ? ORDER BY id DESC', [numericId]).catch(() => [[]]);
    const [videoKyc] = await pool.query('SELECT * FROM video_kyc WHERE user_id = ? ORDER BY id DESC', [numericId]).catch(() => [[]]);
    const [cbaRows] = await pool.query(
      'SELECT * FROM customer_bank_accounts WHERE user_id = ? ORDER BY is_primary DESC, id DESC LIMIT 1',
      [numericId]
    ).catch(() => [[]]);
    const [abaRows] = await pool.query(
      'SELECT * FROM additional_bank_accounts WHERE user_id = ? ORDER BY is_active_for_enach DESC, is_verified DESC, id DESC LIMIT 1',
      [numericId]
    ).catch(() => [[]]);
    const [laBankRows] = await pool.query(
      'SELECT bank_name, bank_account_no, bank_ifsc FROM loan_accounts WHERE phone = ? ORDER BY id DESC LIMIT 1',
      [u.mobile_number || '']
    ).catch(() => [[]]);
    const primaryBankRecord = cbaRows?.[0] || abaRows?.[0] || null;
    const legacyLoanBank = laBankRows?.[0] || null;
    // Fetch logs strictly for this customer's leads (avoid mixing user_id with another customer's leads.id)
    const targetLeadIds = Array.from(new Set(leadIds.length > 0 ? leadIds : [numericId])).filter(Boolean);
    const targetLeadNums = Array.from(new Set(leadNumbers)).filter(Boolean);
    const rawTimelineEvents = [];

    if (targetLeadIds.length > 0) {
      const leadIdPlaceholders = targetLeadIds.map(() => '?').join(',');
      const leadNumPlaceholders = targetLeadNums.map(() => '?').join(',');
      const assignWhere = targetLeadNums.length > 0
        ? `(lead_pk IN (${leadIdPlaceholders}) OR lead_id IN (${leadNumPlaceholders}))`
        : `lead_pk IN (${leadIdPlaceholders})`;
      const fallbackLeadId = leadIds[0] || numericId || 0;

      const [pLogs] = await pool.query(
        `SELECT id, lead_id, panel_user_id, panel_name, user_name, action, new_status, remarks, details, ip_address, created_at, source_priority
         FROM (
           SELECT id, lead_id, panel_user_id, panel_name, user_name, action, new_status, remarks, details, ip_address, created_at, 1 as source_priority
           FROM panel_logs
           WHERE lead_id IN (${leadIdPlaceholders})
           UNION ALL
           SELECT id + 500000 as id, lead_id, panel_user_id, 'SANCTION' as panel_name, user_name, action, new_status, remarks, NULL as details, ip_address, created_at, 2 as source_priority
           FROM sanction_panel_logs
           WHERE lead_id IN (${leadIdPlaceholders})
           UNION ALL
           SELECT id + 1000000 as id, lead_id, panel_user_id, 'CREDIT' as panel_name, user_name, action, new_status, remarks, NULL as details, ip_address, created_at, 3 as source_priority
           FROM credit_panel_logs
           WHERE lead_id IN (${leadIdPlaceholders}) AND action NOT IN ('TAB_VIEW', 'DOC_VIEW')
           UNION ALL
           SELECT id + 2000000 as id, lead_id, panel_user_id, 'TELECALLER' as panel_name, user_name, action, new_status, COALESCE(NULLIF(remarks, ''), call_disposition) as remarks, NULL as details, ip_address, created_at, 3 as source_priority
           FROM telecaller_panel_logs
           WHERE lead_id IN (${leadIdPlaceholders})
           UNION ALL
           SELECT id + 3000000 as id, lead_id, panel_user_id, 'FCU' as panel_name, user_name, action, new_status, COALESCE(NULLIF(remarks, ''), verification_status) as remarks, NULL as details, ip_address, created_at, 3 as source_priority
           FROM fcu_panel_logs
           WHERE lead_id IN (${leadIdPlaceholders})
           UNION ALL
           SELECT id + 4000000 as id, COALESCE(lead_pk, ?) as lead_id, COALESCE(assigned_by, user_id) as panel_user_id, COALESCE(NULLIF(stage, ''), 'SYSTEM') as panel_name, COALESCE(NULLIF(assigned_by_name, ''), user_name) as user_name, COALESCE(NULLIF(assignment_type, ''), 'STAGE_ASSIGNMENT') as action, status as new_status, remarks, NULL as details, NULL as ip_address, COALESCE(assigned_at, created_at) as created_at, 4 as source_priority
           FROM lead_assignment_history
           WHERE ${assignWhere}
         ) combined
         ORDER BY created_at DESC, source_priority ASC, id DESC`,
        [
          ...targetLeadIds,
          ...targetLeadIds,
          ...targetLeadIds,
          ...targetLeadIds,
          ...targetLeadIds,
          fallbackLeadId,
          ...targetLeadIds,
          ...(targetLeadNums.length > 0 ? targetLeadNums : [])
        ]
      ).catch(() => [[]]);

      const seenLogKeys = new Set();
      const customerBirthDates = [u.created_at, ...(leads || []).map(ld => ld.created_at)]
        .filter(Boolean)
        .map(dt => new Date(dt).getTime())
        .filter(ms => !isNaN(ms) && ms > 0);
      const earliestCustomerMs = customerBirthDates.length > 0 ? Math.min(...customerBirthDates) : null;
      const PRE_LEAD_USER_ACTIONS = new Set(['METADATA_RECORDED', 'BASIC_DETAILS_SAVED', 'PERSONAL_DETAILS_SAVED', 'BRE_REJECTION']);

      for (const l of (pLogs || [])) {
        // Parse details early so we can skip pre-lead logs that belong to a different user_id colliding with leads.id
        let parsedDetails = null;
        if (l.details) {
          try {
            parsedDetails = typeof l.details === 'string' ? JSON.parse(l.details) : l.details;
          } catch { }
        }
        if (parsedDetails && typeof parsedDetails === 'object' && parsedDetails.userId && Number(parsedDetails.userId) !== Number(numericId)) {
          continue;
        }

        const tsKey = l.created_at ? new Date(l.created_at).getTime() : 0;
        const actionUpper = String(l.action || '').toUpperCase();
        if (earliestCustomerMs && tsKey > 0 && tsKey < earliestCustomerMs - 5 * 60 * 1000 && PRE_LEAD_USER_ACTIONS.has(actionUpper)) {
          continue;
        }

        const effectiveTsKey = tsKey || l.id;
        const dedupeKey = `${l.lead_id}_${actionUpper}_${effectiveTsKey}`;
        const statusDedupeKey = l.new_status ? `${l.lead_id}_STATUS_${String(l.new_status).toUpperCase()}_${effectiveTsKey}` : null;
        const remarkClean = String(l.remarks || '').trim().toLowerCase();
        const remarkDedupeKey = remarkClean ? `${l.lead_id}_REM_${remarkClean}_${effectiveTsKey}` : null;
        if (
          seenLogKeys.has(dedupeKey) ||
          (statusDedupeKey && seenLogKeys.has(statusDedupeKey)) ||
          (remarkDedupeKey && seenLogKeys.has(remarkDedupeKey))
        ) continue;
        seenLogKeys.add(dedupeKey);
        if (statusDedupeKey) seenLogKeys.add(statusDedupeKey);
        if (remarkDedupeKey) seenLogKeys.add(remarkDedupeKey);

        const pName = l.panel_name || 'ADMIN';
        const pUpper = String(pName).toUpperCase();

        const isSanction =
          pUpper === 'SANCTION' ||
          String(l.action || '').toUpperCase().includes('SANCTION') ||
          String(l.action || '').toUpperCase().includes('VIDEO_KYC') ||
          String(l.action || '').toUpperCase().includes('VIDEO KYC') ||
          String(l.remarks || '').toLowerCase().includes('sanction letter') ||
          String(l.user_name || '').toLowerCase().includes('sanction') ||
          String(l.user_name || '').toLowerCase() === 'joti jaipal' ||
          String(l.user_name || '').toLowerCase() === 'rajesh mishra' ||
          (l.panel_user_id && [221, 222, 284].includes(Number(l.panel_user_id)));

        const officerName = l.user_name || (staff.find(s => s.id === l.panel_user_id)?.name) || (
          isSanction ? 'Sanction Officer' :
          pUpper === 'TELECALLER' ? 'Telecaller Team' :
            (pUpper === 'CREDIT' || pUpper === 'FCU') ? 'Credit Manager' :
              pUpper === 'COLLECTION' ? 'Collection Officer' :
                pUpper === 'COLLECTION_MANAGER' ? 'Collection Manager' :
                  pUpper === 'OPERATIONS' || pUpper === 'LMS' ? 'Operations Officer' :
                    pUpper === 'DSA' ? 'DSA Channel' :
                      `${pName} Officer`
        );
        const officerEmp = staff.find(s => s.id === l.panel_user_id)?.email || (l.panel_user_id ? `EMP-${l.panel_user_id}` : (l.user_name ? l.user_name : (isSanction ? 'Sanction Team' : `${pName} Team`)));

        let noteText = l.remarks || '';
        if (isSanction && noteText) {
          noteText = noteText.replace(/\[CREDIT\]/g, '[SANCTION]');
        }
        if (parsedDetails && typeof parsedDetails === 'object') {
          const d = parsedDetails;
          if (d.utr) {
            noteText = `${noteText ? `${noteText} ` : ''}[UTR: ${d.utr}, Amount: ₹${d.amount || 0}]`;
          } else if (d.interestWaived !== undefined || d.totalFeesWaived !== undefined) {
            noteText = `${noteText ? `${noteText} ` : ''}[Waived - Interest: ₹${d.interestWaived || 0}, Fees: ₹${d.totalFeesWaived || 0}]`;
          } else if (d.closingAmount !== undefined || d.tranId) {
            noteText = `${noteText ? `${noteText} ` : ''}[Payment: ₹${d.paymentAmount || 0}, Closing: ₹${d.closingAmount || 0}, Ref: ${d.tranId || '—'}]`;
          } else if (d.reloanCycle || d.reloanNumber) {
            noteText = `${noteText ? `${noteText} ` : ''}[Cycle: ${d.reloanCycle || '—'}, Ref: ${d.reloanNumber || '—'}, Amount: ₹${d.requestedAmount || 0}]`;
          } else if (d.gateway || d.linkId) {
            noteText = `${noteText ? `${noteText} ` : ''}[Gateway: ${d.gateway || 'Razorpay'}, Link: ${d.linkId || '—'}, Amount: ₹${d.amount || 0}]`;
          }
        }

        const panelKey = isSanction ? 'SANCTION' : (pUpper === 'FCU' ? 'CREDIT' : (pUpper === 'COLLECTION' ? 'COLLECTION_TEAM' : (pUpper === 'COLLECTION_MANAGER' ? 'COLLECTION_MANAGER' : pUpper)));
        const panelLabel = isSanction ? 'Sanction Panel' : (
          pUpper === 'OPERATIONS' || pUpper === 'LMS' ? 'Operations / LMS' :
            pUpper === 'COLLECTION' ? 'Collection Team' :
              pUpper === 'COLLECTION_MANAGER' ? 'Collection Manager' :
                (pUpper === 'CREDIT' || pUpper === 'FCU') ? 'Credit Panel' :
                  pUpper === 'TELECALLER' ? 'Telecaller Panel' :
                    pUpper === 'ADMIN' ? 'Admin Portal' :
                      pUpper === 'DSA' ? 'DSA Channel' :
                        `${pName} Panel`
        );

        rawTimelineEvents.push({
          id: `PL-${l.id}`,
          panel: panelKey,
          panelLabel,
          icon: isSanction ? '🏦' : pUpper === 'TELECALLER' ? '🎧' : (pUpper === 'CREDIT' || pUpper === 'FCU') ? '📝' : pUpper === 'COLLECTION' ? '📞' : pUpper === 'COLLECTION_MANAGER' ? '⚖️' : (pUpper === 'OPERATIONS' || pUpper === 'LMS') ? '⚙️' : '⚡',
          color: isSanction ? '#4338CA' : pUpper === 'TELECALLER' ? '#482883' : (pUpper === 'CREDIT' || pUpper === 'FCU') ? '#7C3AED' : pUpper === 'COLLECTION' ? '#EA580C' : pUpper === 'COLLECTION_MANAGER' ? '#9A3412' : (pUpper === 'OPERATIONS' || pUpper === 'LMS') ? '#059669' : '#0D9488',
          action: l.action ? `${panelLabel}: ${String(l.action).replace(/_/g, ' ')}` : `${panelLabel} Transition`,
          note: noteText || (l.new_status ? `Stage transition to ${l.new_status}` : 'Status updated'),
          officer: officerName,
          empId: officerEmp,
          ts: l.created_at,
          status: l.new_status || 'Processed'
        });
      }
    }

    // Sort all events newest first
    rawTimelineEvents.sort((a, b) => {
      const timeA = a.ts ? new Date(a.ts).getTime() : 0;
      const timeB = b.ts ? new Date(b.ts).getTime() : 0;
      return timeB - timeA;
    });

    const uanD = uan[0] || {};
    const crdD = crdRows[0] || {};
    const camD = cam[0] || {};
    // Use the LATEST lead (last in ASC order) for officer resolution — most current TL/RM assignment
    const leadD = leads.length > 0 ? leads[leads.length - 1] : {};

    const resolvedBureau = resolveBureauScore({
      crd_cibil_score: crdD.cibil_score ?? crdD.ai_cibil_score,
      crd_score: crdD.score,
      crd_crif_score: crdD.crif_score,
      crd_experian_score: crdD.experian_score,
      crd_bureau: crdD.bureau,
      ai_score_interpretation: crdD.ai_score_interpretation,
      l_cibil_score: leadD.cibil_score,
      l_crif_score: leadD.crif_score,
      l_experian_score: leadD.experian_score,
      cam_cibil_score: camD.cibil_score,
    });
    const customerCibilScore = resolvedBureau.cibilScore !== null ? String(resolvedBureau.cibilScore) : '—';
    const customerCibilGrade = resolvedBureau.cibilGrade;

    const refInfo = resolveCustomerReferral({
      source: leadD.source,
      campaign: leadD.campaign,
      dsa_id: leadD.dsa_id,
      dsa_code: leadD.dsa_code,
      assigned_to: leadD.assigned_to,
      telecaller_name: findStaffByRoleList(staff, leadD.assigned_to, TC_ROLES)?.name || null
    }, staff);

    const leadVal = leadD.lead_number || `FL-LEAD-${u.id}`;
    const baseAppId = leadD.id ? `APP-${String(leadD.id).padStart(4, '0')}` : (disbursedLeads.length > 0 && disbursedLeads[0].lead_db_id ? `APP-${String(disbursedLeads[0].lead_db_id).padStart(4, '0')}` : `APP-${String(u.id).padStart(4, '0')}`);
    const appVal = baseAppId;
    const loanVal = realLoans.length > 0 ? (realLoans[0].id ? String(realLoans[0].id) : null) : null;

    const realApps = [];
    const seenAppRefKeys = new Set();

    // 1. Check if there are historical closed / completed loans in disbursedLeads that were from earlier cycles
    for (let cIdx = 0; cIdx < disbursedLeads.length; cIdx++) {
      const ln = disbursedLeads[cIdx];
      const isClosedLoan = ln.status === 'Closed' || ln.raw_loan_status === 'CLOSED';
      const currentLeadIsReloan = leads.some(ld => ld.is_reloan === 1 || Boolean(ld.reloan_cycle)) || (reloansRows && reloansRows.length > 0);

      if (isClosedLoan && currentLeadIsReloan) {
        const cleanFreshPurpose = ln.purpose && !String(ln.purpose).toLowerCase().includes('re-loan') && !String(ln.purpose).toLowerCase().includes('reloan')
          ? String(ln.purpose).replace(/_/g, ' ').toUpperCase()
          : 'PERSONAL LOAN';

        realApps.push({
          id: ln.lead_number || `APP-FL-${ln.lead_db_id || u.id}`,
          leadNumber: ln.lead_number || `FL-LEAD-${ln.lead_db_id || u.id}`,
          appNumber: baseAppId,
          loanId: String(ln.loan_id),
          loanStatus: 'Closed',
          cycleIndex: 0,
          cycleNumber: 1,
          cycleTag: 'Cycle 1 (Fresh)',
          isReloan: false,
          reloanCycle: null,
          requestedAmount: Number(ln.principal || 100000),
          amount: Number(ln.principal || 100000),
          sanctionLimit: Number(ln.principal || 100000),
          purpose: `${cleanFreshPurpose} (Cycle 1 - Fresh Loan)`,
          status: 'COMPLETED',
          lifecycleStage: 'CLOSED',
          assignedOfficer: 'Credit Manager',
          referralChannel: refInfo.referralChannel,
          referredByName: refInfo.referredByName,
          referralCode: refInfo.referralCode,
          dsaPartnerName: refInfo.dsaPartnerName,
          dsaAgencyName: refInfo.dsaAgencyName,
          appliedAt: safeFormatDate(ln.disbursed_on || ln.created_at, u.created_at),
          rawAppliedAt: ln.created_at || u.created_at
        });
        seenAppRefKeys.add(baseAppId.toLowerCase());
      }
    }

    // 2. Process primary leads from leads table
    // A lead is only a reloan if explicitly flagged (is_reloan = 1, reloan_cycle > 0, or current_reloan_id)
    // Multiple un-disbursed fresh submissions for the same customer represent the SAME primary fresh loan application.
    const hasPriorClosedDisbursed = realApps.length > 0;
    const explicitReloanLeads = leads.filter(ld => ld.is_reloan === 1 || Boolean(ld.reloan_cycle) || Boolean(ld.current_reloan_id));
    const freshLeads = leads.filter(ld => !ld.is_reloan && !ld.reloan_cycle && !ld.current_reloan_id);

    let candidateLeads = [];
    if (!hasPriorClosedDisbursed && explicitReloanLeads.length === 0 && (reloansRows || []).length === 0) {
      const primaryLead = leadD.id ? leadD : (freshLeads.length > 0 ? freshLeads[freshLeads.length - 1] : null);
      if (primaryLead) candidateLeads = [primaryLead];
    } else {
      const primaryFresh = freshLeads.length > 0 ? (hasPriorClosedDisbursed ? null : freshLeads[freshLeads.length - 1]) : null;
      candidateLeads = [...(primaryFresh ? [primaryFresh] : []), ...explicitReloanLeads];
    }

    candidateLeads.forEach((ld, idx) => {
      const isReloanLead = ld.is_reloan === 1 || Boolean(ld.reloan_cycle) || Boolean(ld.current_reloan_id) || hasPriorClosedDisbursed;
      const rCycle = ld.reloan_cycle ? `R${ld.reloan_cycle}` : (isReloanLead ? `R${Math.max(1, realApps.length)}` : null);
      const cycleNum = isReloanLead
        ? (rCycle ? parseInt(String(rCycle).replace(/\D/g, '') || '1', 10) + 1 : realApps.length + 1)
        : 1;
      const cycleTag = isReloanLead
        ? (rCycle ? `Reloan ${rCycle}` : `Reloan R${cycleNum - 1}`)
        : 'Cycle 1 (Fresh Loan)';
      const basePurpose = ld.loan_purpose ? String(ld.loan_purpose).replace(/_/g, ' ').toUpperCase() : 'PERSONAL LOAN';
      const appTitle = isReloanLead
        ? `PAYDAY RELOAN (Cycle ${cycleNum} - ${cycleTag})`
        : `${basePurpose} (Cycle 1 - Fresh Loan)`;

      // If lead is a reloan, only link loanId if this reloan itself has an active/disbursed loan
      const isLeadDisbursed = ['DISBURSED', 'ACTIVE'].includes(ld.status) || ld.current_stage === 'DISBURSED';
      let loanAccountId = null;
      let loanStatus = null;
      const matchedLoan = disbursedLeads.find(ln => ln.lead_db_id === ld.id || ln.lead_number === ld.lead_number);

      if (isLeadDisbursed) {
        loanAccountId = ld.loan_id ? String(ld.loan_id) : (matchedLoan ? String(matchedLoan.loan_id) : null);
        loanStatus = 'Active';
      } else if (!isReloanLead) {
        loanAccountId = matchedLoan ? String(matchedLoan.loan_id) : null;
        loanStatus = matchedLoan ? matchedLoan.status : null;
      }

      const leadAppId = ld.id ? `APP-${String(ld.id).padStart(4, '0')}` : baseAppId;
      const appNum = isReloanLead ? `${leadAppId}-${rCycle || 'R1'}` : leadAppId;
      const appKey = `${ld.lead_number}_${appNum}`.toLowerCase();

      if (!seenAppRefKeys.has(appKey)) {
        seenAppRefKeys.add(appKey);
        realApps.push({
          id: ld.lead_number || `${baseAppId}`,
          leadNumber: ld.lead_number || `FL-LEAD-${ld.id}`,
          appNumber: appNum,
          loanId: loanAccountId,
          loanStatus,
          cycleIndex: cycleNum - 1,
          cycleNumber: cycleNum,
          cycleTag: isReloanLead ? `Reloan ${rCycle || 'R1'}` : 'Cycle 1 (Fresh)',
          isReloan: isReloanLead,
          reloanCycle: rCycle,
          requestedAmount: Number(ld.requested_amount || 0),
          amount: Number(ld.requested_amount || 0),
          sanctionLimit: Number(ld.approved_amount || (matchedLoan ? matchedLoan.principal : 0) || 0),
          purpose: appTitle,
          status: String(ld.status).toUpperCase() === 'SANCTION_APPROVED' ? 'SANCTION_ACCEPTED' : (String(ld.status).toUpperCase() === 'AGREEMENT_APPROVED' ? 'AGREEMENT_ACCEPTED' : (ld.status || 'NEW_LEAD')),
          lifecycleStage: ld.current_stage || 'TELECALLING',
          assignedOfficer: ['SENT_TO_CREDIT', 'FCU_APPROVED'].includes(ld.status)
            ? (ld.credit_assigned_to ? staff.find(s => String(s.id) === String(ld.credit_assigned_to))?.name : (ld.credit_manager_id ? staff.find(s => String(s.id) === String(ld.credit_manager_id))?.name : null)) || 'Unassigned'
            : ['SENT_TO_SANCTION', 'SANCTION_ACCEPTED', 'AGREEMENT_ACCEPTED'].includes(ld.status)
              ? (ld.sanction_assigned_to ? staff.find(s => String(s.id) === String(ld.sanction_assigned_to))?.name : (ld.sanction_manager_id ? staff.find(s => String(s.id) === String(ld.sanction_manager_id) && String(s.role || '').toUpperCase().includes('SANCTION'))?.name : null)) || 'Unassigned'
              : ['SENT_TO_ACCOUNTS', 'DISBURSED'].includes(ld.status)
                ? (staff.find(s => String(s.id) === String(ld.assigned_to) && ['ACCOUNTANT', 'OPERATIONS', 'ACCOUNTS'].some(r => String(s.role || '').toUpperCase().includes(r)))?.name || 'Unassigned')
                : ld.status === 'REJECTED'
                  ? (ld.rejected_by ? `Rejected (${ld.rejected_by})` : 'Rejected')
                  : (refInfo.telecallerName || 'Unassigned'),
          referralChannel: refInfo.referralChannel,
          referredByName: refInfo.referredByName,
          referralCode: refInfo.referralCode,
          dsaPartnerName: refInfo.dsaPartnerName,
          dsaAgencyName: refInfo.dsaAgencyName,
          appliedAt: safeFormatDate(ld.updated_at || ld.created_at, u.created_at),
          rawAppliedAt: ld.updated_at || ld.created_at
        });
      }
    });

    // 3. Process reloans applications from reloans table
    if (reloansRows && reloansRows.length > 0) {
      reloansRows.forEach((rln) => {
        const rCycle = rln.reloan_cycle || `R${Math.max(1, realApps.length)}`;
        const cycleNum = parseInt(rCycle.replace(/\D/g, '') || '1', 10) + 1;
        const cycleTag = `Reloan ${rCycle}`;
        const appNum = `${baseAppId}-${rCycle}`;

        // Check if already in realApps
        const alreadyInApps = realApps.some(a =>
          (a.reloanCycle === rCycle) ||
          (a.isReloan && (a.leadNumber === rln.reloan_number || a.id === rln.reloan_number))
        );

        if (!alreadyInApps) {
          const isReloanDisbursed = ['DISBURSED', 'ACTIVE'].includes(rln.status) || rln.current_stage === 'DISBURSED';
          realApps.push({
            id: rln.reloan_number || `RLN-${rln.id}`,
            leadNumber: rln.reloan_number || `RLN-${rln.id}`,
            appNumber: appNum,
            loanId: isReloanDisbursed ? rln.reloan_number : null,
            loanStatus: isReloanDisbursed ? 'Active' : null,
            cycleIndex: cycleNum - 1,
            cycleNumber: cycleNum,
            cycleTag: cycleTag,
            isReloan: true,
            reloanCycle: rCycle,
            requestedAmount: Number(rln.requested_amount || 0),
            amount: Number(rln.requested_amount || 0),
            sanctionLimit: Number(rln.approved_amount || 0),
            purpose: `PAYDAY RELOAN (Cycle ${cycleNum} - ${cycleTag})`,
            status: rln.status || 'SENT_TO_CREDIT',
            lifecycleStage: rln.current_stage || rln.status || 'CREDIT',
            assignedOfficer: 'Credit Manager',
            referralChannel: refInfo.referralChannel,
            referredByName: refInfo.referredByName,
            referralCode: refInfo.referralCode,
            dsaPartnerName: refInfo.dsaPartnerName,
            dsaAgencyName: refInfo.dsaAgencyName,
            appliedAt: safeFormatDate(rln.created_at, u.created_at),
            rawAppliedAt: rln.created_at || u.created_at
          });
        }
      });
    }

    const baseUrl = (process.env.PUBLIC_API_URL || process.env.BACKEND_URL || '').replace(/\/+$/, '');
    const allMappedDocs = docs.map(d => {
      let rawPath = d.file_path || (d.file_name ? `/customer_documents/${d.file_name}` : '');
      let cleanUrl = d.url ? String(d.url).trim() : '';

      if (!cleanUrl && rawPath) {
        if (!rawPath.startsWith('http://') && !rawPath.startsWith('https://')) {
          if (!rawPath.startsWith('/customer_documents/') && !rawPath.startsWith('customer_documents/') &&
            !rawPath.startsWith('/fi_documents/') && !rawPath.startsWith('fi_documents/')) {
            rawPath = `/customer_documents/${rawPath.replace(/^\/+/, '')}`;
          }
          cleanUrl = `${baseUrl}${rawPath.startsWith('/') ? '' : '/'}${rawPath}`;
        } else {
          cleanUrl = rawPath;
        }
      }

      const fileName = d.file_name || (rawPath ? rawPath.split('/').pop()?.split('?')[0] : 'document');
      const ext = fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : '';

      // Extract cPanel filename-based password if present (e.g. 17_salary_slip_pass_Z8655_1789036587905.png)
      const passMatch = fileName.match(/_pass_([A-Za-z0-9@#$*-_]+)_/i);
      const extractedPassFromFilename = passMatch ? passMatch[1] : null;

      // Format clean document title from cPanel naming convention
      let docTitle = d.name || d.doc_type || d.document_name || d.document_type || '';
      if (!docTitle || docTitle === 'document' || docTitle.toLowerCase().startsWith('gp-') || docTitle.toLowerCase().startsWith('fl-')) {
        let cleanName = fileName
          .replace(/^\d+_/, '')
          .replace(/\.[^/.]+$/, '')
          .replace(/_pass_[A-Za-z0-9@#$*-_]+_/i, '_')
          .replace(/_\d{10,}$/, '')
          .replace(/_pdf$/i, '')
          .replace(/_/g, ' ')
          .trim();
        docTitle = cleanName ? cleanName.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ') : 'Document';
        docTitle = docTitle.replace(/Pan Card/i, 'PAN Card').replace(/Aadhaar Card/i, 'Aadhaar Card').replace(/Bankstatement/i, 'Bank Statement');
      }

      const rawInput = d.file_password ? String(d.file_password).trim() : (extractedPassFromFilename || '');
      const isAudio = ['mp3', 'wav', 'aac', 'ogg', 'm4a'].includes(ext);
      const isPdf = !isAudio && ext === 'pdf';
      const isImage = !isAudio && ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext);
      const isVideo = !isAudio && ['mp4', 'webm', 'mov'].includes(ext);

      return {
        id: d.id,
        name: docTitle,
        docType: docTitle,
        fileName: fileName,
        type: docTitle,
        category: d.category || (d.isFiDoc ? 'fi' : 'identity'),
        folder: d.folder || null,
        isFiDoc: Boolean(d.isFiDoc || d.category === 'fi'),
        url: cleanUrl || d.url,
        downloadUrl: cleanUrl || d.downloadUrl || d.url,
        metadata: d.metadata || null,
        filePassword: rawInput || null,
        isPasswordProtected: Boolean(rawInput),
        defaultPassword: rawInput || null,
        passwordHint: rawInput ? `Password: ${rawInput}` : null,
        uploadedBy: d.uploadedBy || d.uploaded_by || (d.isFiDoc ? 'cPanel FI Vault' : 'cPanel Document Vault'),
        tamperStatus: 'AUTHENTIC',
        tamperAnalysis: d.isFiDoc ? 'Field Investigation Document (cPanel)' : (isAudio ? 'Voice Call Recording' : 'Authentic cPanel Storage File'),
        panelStatus: d.panel_verification_status || 'VERIFIED',
        isVerified: true,
        isImage,
        isPdf,
        isVideo,
        isAudio,
        fileFormat: ext ? ext.toUpperCase() : 'FILE',
        fileSize: d.fileSize || (d.isFiDoc ? (isImage ? 'Field Photograph' : 'FI Document') : (isAudio ? 'Audio Clip' : (isPdf ? 'PDF Doc' : (isVideo ? 'Video Clip' : 'Image File')))),
        uploadedAt: d.created_at ? new Date(d.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—',
        uploadedTime: ''
      };
    });

    // Deduplicate customer documents: unique by URL or filename (keep remote HTTP/Cloudinary docs)
    const seenDocKeys = new Set();
    const deduplicatedDocs = [];
    for (const d of allMappedDocs) {
      const isRemote = Boolean(d.url && (d.url.startsWith('http://') || d.url.startsWith('https://')));
      if (!isRemote && !checkPhysicalFileExists(d.fileName, d.folder)) continue;

      const urlKey = d.url ? d.url.trim().toLowerCase() : '';
      const fileKey = d.fileName ? d.fileName.trim().toLowerCase() : '';

      if (urlKey && seenDocKeys.has(urlKey)) continue;
      if (fileKey && seenDocKeys.has(fileKey)) continue;

      if (urlKey) seenDocKeys.add(urlKey);
      if (fileKey) seenDocKeys.add(fileKey);
      deduplicatedDocs.push(d);
    }

    // Build References list from users table columns
    const references = [];
    if (u.reference1_name || u.reference1_phone) {
      references.push({
        id: 1,
        name: u.reference1_name || 'Primary Reference',
        mobile: u.reference1_phone || '—',
        relationship: u.reference1_relation || 'Family Reference',
        address: u.reference1_address || '—'
      });
    }
    if (u.reference2_name || u.reference2_phone) {
      references.push({
        id: 2,
        name: u.reference2_name || 'Secondary Reference',
        mobile: u.reference2_phone || '—',
        relationship: u.reference2_relation || 'Friend Reference',
        address: u.reference2_address || '—'
      });
    }
    if (u.reference3_name || u.reference3_phone) {
      references.push({
        id: 3,
        name: u.reference3_name || 'Third Reference',
        mobile: u.reference3_phone || '—',
        relationship: u.reference3_relation || 'Colleague Reference',
        address: u.reference3_address || '—'
      });
    }

    const { domainMap, userDomainMap } = await loadDomainAgeMap().catch(() => ({ domainMap: new Map(), userDomainMap: new Map() }));
    let domainInfo = resolveCustomerDomainInfo(u.official_email, u.id, domainMap, userDomainMap);

    // If domain age not yet resolved in cache/api_logs and applicant has a pending corporate domain, fetch live (RDAP -> Bharat API)
    if (domainInfo.domainAge === 'Domain Age Pending' && domainInfo.emailDomain) {
      const liveData = await fetchLiveDomainAge(domainInfo.emailDomain, u.id, targetLeadIds[0]);
      if (liveData) {
        domainInfo = {
          officialEmail: u.official_email,
          professionalEmail: u.official_email,
          emailDomain: domainInfo.emailDomain,
          domainAge: liveData.formattedAge,
          domainAgeYears: liveData.ageYears ?? null,
          domainCreationDate: liveData.creationDate ?? null
        };
      }
    }

    // Resolve dedicated 5-Officer Custody Desk across RM, Credit, FCU, Accounts, and Collection
    const officerInfo = await resolveDepartmentOfficers({ lead: leadD, leadIds: targetLeadIds, staff, pool });

    // Resolve Reloan Multi-Cycle History (R1, R2, R3...)
    const reloanInfo = resolveReloanMultiCycles({ leads, reloansRows, realLoans });

    // Fetch live customer API deduction ledger matched log-to-log across Bharat API Cloud & DB records
    const customerSpendMap = await getCustomerApiSpendMap().catch(() => new Map());
    const spendEntry = customerSpendMap.get(Number(numericId));
    const totalApiSpent = spendEntry ? spendEntry.spent : 0;
    const totalApiBaseSpent = spendEntry ? spendEntry.baseSpent : 0;
    const totalApiGstSpent = spendEntry ? spendEntry.gstSpent : 0;
    const apiChecksCount = spendEntry ? spendEntry.checks : 0;
    const customerApiLogs = spendEntry ? spendEntry.logs : [];

    const apiExpenseBreakdown = {
      totalSpent: parseFloat(totalApiSpent.toFixed(2)),
      totalBaseSpent: parseFloat(totalApiBaseSpent.toFixed(2)),
      totalGstSpent: parseFloat(Math.max(0, totalApiGstSpent).toFixed(2)),
      apiChecksCount,
      isEligibleForApiTracking: true,
      logs: customerApiLogs
    };

    const resolvedBankName = primaryBankRecord?.bank_name || u.bank_name || legacyLoanBank?.bank_name || null;
    const resolvedAccountNumber = primaryBankRecord?.account_number || u.account_number || legacyLoanBank?.bank_account_no || null;
    const resolvedIfscCode = primaryBankRecord?.ifsc_code || u.ifsc_code || legacyLoanBank?.bank_ifsc || null;
    const resolvedBankBranch = primaryBankRecord?.branch_name || u.branch_name || null;
    const resolvedAccountHolder = primaryBankRecord?.account_holder_name || u.account_holder_name || u.name || null;
    const resolvedAccountType = primaryBankRecord?.account_type || u.account_type || '—';
    const resolvedBankVerificationStatus =
      primaryBankRecord?.verification_status ||
      (primaryBankRecord?.is_verified ? 'VERIFIED' : (resolvedAccountNumber ? 'VERIFIED' : 'PENDING'));
    const resolvedPennyDropStatus =
      primaryBankRecord?.penny_drop_status ||
      (resolvedAccountNumber ? 'SUCCESS' : 'PENDING');

    return {
      id: `CUST-${String(u.id).padStart(3, '0')}`,
      dbId: u.id,
      name: u.name || `User ${u.mobile_number}`,
      mobile: u.mobile_number,
      email: u.email || `user${u.id}@friendlysalary.com`,

      // Operational Branch Hierarchy
      branchId: operationalBranch?.id || leadBranchId || null,
      branchName: operationalBranch?.name || null,
      branchCode: operationalBranch?.code || null,
      branchCity: operationalBranch?.city || null,
      branch: operationalBranch,

      // 7-Officer Custody Panel & Live Active Custodian
      current_active_desk: officerInfo.current_active_desk,
      active_custodian: officerInfo.current_active_desk,
      officers: officerInfo.officers,
      tl_name: officerInfo.tl_name,
      tl_branch_name: officerInfo.tl_branch_name,
      tl_branch_code: officerInfo.tl_branch_code,
      tl_branch_id: officerInfo.tl_branch_id,
      team_leader_name: officerInfo.team_leader_name,
      team_leader_id: officerInfo.team_leader_id,
      team_leader_branch_name: officerInfo.team_leader_branch_name,
      team_leader_branch_code: officerInfo.team_leader_branch_code,
      rm_name: officerInfo.rm_name,
      credit_officer_name: officerInfo.credit_officer_name,
      sanction_officer_name: officerInfo.sanction_officer_name,
      sanction_officer: officerInfo.sanction_officer,
      fcu_officer_name: officerInfo.fcu_officer_name,
      accounts_officer_name: officerInfo.accounts_officer_name,
      collection_officer_name: officerInfo.collection_officer_name,

      // Reloan Multi-Cycle Breakdown (R1, R2, R3...)
      is_reloan: reloanInfo.is_reloan,
      reloan_cycle: reloanInfo.reloan_cycle,
      reloan_cycles: reloanInfo.reloan_cycles,
      reloanCycles: reloanInfo.reloan_cycles,
      pan: u.pan_number || '—',
      panName: u.aadhaar_name || u.name || '—',
      panVerified: Boolean(u.pan_number),
      aadhaar: u.aadhaar_number ? `XXXX-XXXX-${u.aadhaar_number.slice(-4)}` : '—',
      aadhaarFull: u.aadhaar_number || '—',
      aadhaarVerified: Boolean(u.aadhaar_number),
      aadhaarCareOf: u.care_of || '—',
      aadhaarAddress: u.current_address || '—',
      profileImage: u.selfie_url || null,
      selfieImage: u.selfie_url || null,
      faceMatchScore: u.face_match_score ? `${u.face_match_score}%` : 'Verified',
      dob: u.date_of_birth ? new Date(u.date_of_birth).toLocaleDateString('en-GB') : '—',
      gender: u.gender || '—',
      maritalStatus: u.marital_status || '—',
      fatherName: u.father_name || '—',
      motherName: u.mother_name || '—',
      address: u.current_address || '—',
      currentAddress: u.current_address || '—',
      city: u.city || '—',
      state: u.state || '—',
      pincode: u.pincode || '—',
      latitude: u.latitude || null,
      longitude: u.longitude || null,
      ipAddress: u.ip_address || null,
      deviceModel: u.device_model || null,
      deviceType: u.device_type || null,
      browser: u.browser || null,
      userAgent: u.user_agent || null,
      locationTimestamp: u.updated_at || u.created_at || null,
      employer: u.employer_name || uanD.employer_name || '—',
      companyType: u.company_type || '—',
      role: u.designation || u.employment_type || '—',
      industry: u.industry || '—',
      salary: Number(u.monthly_income || 0),
      salaryDate: u.salary_date ? `${u.salary_date}th of month` : '—',
      officialEmail: domainInfo.officialEmail || '—',
      professionalEmail: domainInfo.professionalEmail || '—',
      emailDomain: domainInfo.emailDomain,
      domainAge: domainInfo.domainAge,
      domainAgeYears: domainInfo.domainAgeYears,
      domainCreationDate: domainInfo.domainCreationDate,
      workAddress: u.current_address || '—',
      uan: u.uan || uanD.uan || '—',
      uanEmployer: uanD.employer_name || u.employer_name || '—',
      uanVerified: Boolean(u.uan || uanD.is_verified),
      bankName: resolvedBankName || '—',
      accountNumber: resolvedAccountNumber || '—',
      accountNumberFull: resolvedAccountNumber || '—',
      ifscCode: resolvedIfscCode || '—',
      bankBranchName: resolvedBankBranch || '—',
      accountHolderName: resolvedAccountHolder || '—',
      branchName: operationalBranch?.name || null,
      branchCode: operationalBranch?.code || null,
      accountType: resolvedAccountType,
      bankVerified: Boolean(
        resolvedAccountNumber &&
        ['VERIFIED', 'SUCCESS'].includes(String(resolvedBankVerificationStatus).toUpperCase())
      ),
      bankVerificationStatus: resolvedBankVerificationStatus,
      pennyDropStatus: resolvedPennyDropStatus,
      enachStatus: primaryBankRecord?.enach_status || 'NOT_INITIATED',
      kyc: (u.pan_number && u.aadhaar_number) ? 'Verified' : 'Pending',
      risk: Number(u.monthly_income || 0) > 40000 ? 'Low' : 'Medium',
      cibilScore: customerCibilScore,
      cibilGrade: customerCibilGrade,
      experianScore: resolvedBureau.experianScore ?? crdD.experian_score ?? null,
      crifScore: resolvedBureau.crifScore ?? crdD.crif_score ?? null,
      requestedAmount: Number(leadD.requested_amount || 0),
      status: String(leadD.status).toUpperCase() === 'SANCTION_APPROVED' ? 'SANCTION_ACCEPTED' : (String(leadD.status).toUpperCase() === 'AGREEMENT_APPROVED' ? 'AGREEMENT_ACCEPTED' : (leadD.status || 'New Lead')),
      telecallerStage: leadD.current_stage || leadD.status || 'NEW_LEAD',
      assignedOfficer: officerInfo.current_active_desk?.officer_name || refInfo.assignedTelecaller || '—',
      assignedTelecaller: (officerInfo.rm_name && officerInfo.rm_name !== 'Unassigned') ? officerInfo.rm_name : (refInfo.assignedTelecaller || 'Unassigned'),
      assignedCreditManager: officerInfo.credit_officer_name || (leadD.credit_manager_id ? findStaffByRoleList(staff, leadD.credit_manager_id, ['CREDIT', 'CREDIT_MANAGER', 'CREDIT_OFFICER', 'UNDERWRITER', 'CREDIT_TEAM_LEADER'])?.name : '—'),
      rejectionReason: leadD.rejection_reason || null,
      loans: realLoans.length,
      total_loans: realLoans.length,
      closed_loans: closedLoansCount,
      active_loans: activeLoansCount,
      isReloan: Boolean(reloansCount > 0 || hasPendingReloanApp || realLoans.some(l => l.isReloan)),
      reloanCycle: reloansCount > 0 ? `R${reloansCount}` : (hasPendingReloanApp ? (leads.find(l => l.reloan_cycle)?.reloan_cycle || 'R1') : null),
      cycleTag: currentCycleTag,
      reloanEligibility,
      totalDisbursed,
      totalPaid,
      outstanding: realLoans.reduce((acc, l) => acc + Number(l.outstanding || 0), 0),
      joined: new Date(u.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      leadNumber: leadVal,
      appNumber: appVal,
      loanId: loanVal,
      leadSource: refInfo.leadSource,
      referralChannel: refInfo.referralChannel,
      referredByName: refInfo.referredByName,
      referralCode: refInfo.referralCode,
      dsaPartnerName: refInfo.dsaPartnerName,
      dsaAgencyName: refInfo.dsaAgencyName,
      telecallerName: (officerInfo.rm_name && officerInfo.rm_name !== 'Unassigned') ? officerInfo.rm_name : refInfo.telecallerName,
      references,
      documents: deduplicatedDocs,
      loansList: realLoans,
      loanSummary,
      repaymentsList: unifiedRepayments.map(r => {
        const matchedLoan = realLoans.find(l =>
          l.id === r.loanId ||
          l.leadNumber === r.loanId ||
          l.dbId === r.leadId ||
          (realLoans.length === 1)
        );
        const isClosedLoan = matchedLoan ? (matchedLoan.status === 'Closed' || matchedLoan.outstanding === 0) : false;
        return {
          ...r,
          balanceAfterPayment: isClosedLoan ? 0 : r.balanceAfterPayment
        };
      }),
      applicationsList: realApps,
      apiSpent: parseFloat(totalApiSpent.toFixed(2)),
      apiChecksCount,
      isEligibleForApiTracking: true,
      apiExpenseBreakdown,
      timeline: rawTimelineEvents.map(l => ({
        id: l.id,
        panel: l.panel,
        panelLabel: l.panelLabel || l.panel,
        icon: l.icon || '⚡',
        color: l.color || '#5B21B6',
        action: l.action,
        note: l.note,
        officer: l.officer || '—',
        empId: l.empId || 'Staff',
        ts: l.ts ? formatToIST(l.ts) : '—',
        rawTs: l.ts,
        status: l.status || 'Completed'
      }))
    };
  },

  /**
   * Add or update customer primary bank account details across users and customer_bank_accounts
   */
  async updateCustomerBankAccount({
    userId,
    bankName,
    accountNumber,
    ifscCode,
    branchName = null,
    accountHolderName = null,
    accountType = 'SAVINGS',
    verificationStatus = 'VERIFIED',
    pennyDropStatus = 'SUCCESS',
    isSalaryAccount = true,
    adminUser = null,
    clientIp = '127.0.0.1'
  }) {
    const numericId = await this.getInternalUserId(userId);
    if (!numericId) {
      return { success: false, statusCode: 404, message: 'Customer not found' };
    }

    const cleanBankName = String(bankName || '').trim();
    const cleanAccountNumber = String(accountNumber || '').trim();
    const cleanIfsc = String(ifscCode || '').trim().toUpperCase();
    const cleanBranch = branchName ? String(branchName).trim() : null;
    const cleanAccountType = String(accountType || 'SAVINGS').trim().toUpperCase();
    const cleanVerifyStatus = String(verificationStatus || 'VERIFIED').trim().toUpperCase();
    const cleanPennyStatus = String(pennyDropStatus || 'SUCCESS').trim().toUpperCase();

    if (!cleanBankName || !cleanAccountNumber || !cleanIfsc) {
      return {
        success: false,
        statusCode: 400,
        message: 'Bank Name, Account Number, and IFSC Code are required.'
      };
    }

    const [userRows] = await pool.query('SELECT id, name FROM users WHERE id = ? LIMIT 1', [numericId]);
    if (!userRows || userRows.length === 0) {
      return { success: false, statusCode: 404, message: 'Customer user record not found' };
    }

    const resolvedHolderName = (accountHolderName && String(accountHolderName).trim())
      ? String(accountHolderName).trim()
      : (userRows[0].name || 'Customer');

    const [leadRows] = await pool.query(
      'SELECT id FROM leads WHERE user_id = ? ORDER BY id DESC LIMIT 1',
      [numericId]
    ).catch(() => [[]]);
    const latestLeadId = leadRows?.[0]?.id || null;

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      await connection.query(
        `UPDATE users
         SET bank_name = ?,
             account_number = ?,
             ifsc_code = ?,
             branch_name = ?,
             account_holder_name = ?
         WHERE id = ?`,
        [cleanBankName, cleanAccountNumber, cleanIfsc, cleanBranch, resolvedHolderName, numericId]
      );

      const [existingBanks] = await connection.query(
        'SELECT id FROM customer_bank_accounts WHERE user_id = ? ORDER BY is_primary DESC, id DESC LIMIT 1',
        [numericId]
      ).catch(() => [[]]);

      if (existingBanks && existingBanks.length > 0) {
        await connection.query(
          `UPDATE customer_bank_accounts
           SET lead_id = COALESCE(lead_id, ?),
               bank_name = ?,
               account_number = ?,
               ifsc_code = ?,
               account_holder_name = ?,
               branch_name = ?,
               account_type = ?,
               is_primary = 1,
               is_salary_account = ?,
               verification_status = ?,
               penny_drop_status = ?,
               updated_at = NOW()
           WHERE id = ?`,
          [
            latestLeadId,
            cleanBankName,
            cleanAccountNumber,
            cleanIfsc,
            resolvedHolderName,
            cleanBranch,
            cleanAccountType,
            isSalaryAccount ? 1 : 0,
            cleanVerifyStatus,
            cleanPennyStatus,
            existingBanks[0].id
          ]
        );
      } else {
        await connection.query(
          `INSERT INTO customer_bank_accounts (
             user_id, lead_id, bank_name, account_number, ifsc_code,
             account_holder_name, branch_name, account_type,
             is_primary, is_salary_account, verification_status, penny_drop_status
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
          [
            numericId,
            latestLeadId,
            cleanBankName,
            cleanAccountNumber,
            cleanIfsc,
            resolvedHolderName,
            cleanBranch,
            cleanAccountType,
            isSalaryAccount ? 1 : 0,
            cleanVerifyStatus,
            cleanPennyStatus
          ]
        );
      }

      if (latestLeadId) {
        const actorName = adminUser?.name || adminUser?.username || 'Admin Portal';
        const actorId = adminUser?.id || null;
        const maskedAcc = cleanAccountNumber.length > 4
          ? `••••${cleanAccountNumber.slice(-4)}`
          : cleanAccountNumber;
        await connection.query(
          `INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, ip_address, created_at)
           VALUES (?, ?, 'ADMIN', ?, 'BANK_ACCOUNT_UPDATED', ?, ?, NOW())`,
          [
            latestLeadId,
            actorId,
            actorName,
            `Primary bank account updated by ${actorName}: ${cleanBankName} (${maskedAcc}, IFSC: ${cleanIfsc})`,
            clientIp
          ]
        ).catch(() => {});
      }

      await connection.commit();
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }

    return {
      success: true,
      message: 'Customer bank account updated successfully',
      data: {
        userId: numericId,
        bankName: cleanBankName,
        accountNumber: cleanAccountNumber,
        accountNumberFull: cleanAccountNumber,
        ifscCode: cleanIfsc,
        bankBranchName: cleanBranch || '—',
        accountHolderName: resolvedHolderName,
        accountType: cleanAccountType,
        bankVerified: ['VERIFIED', 'SUCCESS'].includes(cleanVerifyStatus),
        bankVerificationStatus: cleanVerifyStatus,
        pennyDropStatus: cleanPennyStatus
      }
    };
  },

  /**
   * Create a new loan application for customer
   */
  async createApplication({ userId, amount, purpose }) {
    const numericId = String(userId).replace('CUST-', '');
    const [u] = await pool.query('SELECT * FROM users WHERE id = ?', [numericId]);
    const user = u[0] || {};

    const [res] = await pool.query(`
      INSERT INTO leads (user_id, lead_number, name, mobile, email, requested_amount, loan_purpose, status, current_stage, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'SENT_TO_CREDIT', 'CREDIT', NOW(), NOW())
    `, [numericId, `FL-LEAD-${numericId}-${Date.now().toString().slice(-4)}`, user.name || 'Customer', user.mobile_number || '', user.email || '', amount || 15000, purpose || 'Personal Loan']);

    try {
      await pool.query(`
        INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at)
        VALUES (?, 1, 'ADMIN', 'Admin Portal', 'APPLICATION CREATED', ?, NOW())
      `, [res.insertId, `New loan application #${res.insertId} created for ₹${amount || 15000}`]);
    } catch { }

    return { id: res.insertId, user_id: numericId, amount, status: 'SENT_TO_CREDIT' };
  },

  /**
   * Resolve raw customer or lead identifier to internal verified user/lead ID
   */
  async getInternalUserId(rawUserId) {
    if (!rawUserId) return null;
    const str = String(rawUserId).trim();
    const cleanId = str
      .replace(/^CUST-/i, '')
      .replace(/^FL-LEAD-/i, '')
      .replace(/^GP-LEAD-/i, '')
      .replace(/^APP-/i, '')
      .replace(/^LN-/i, '')
      .trim();

    // 1. Direct numeric ID lookup in users
    if (/^\d+$/.test(cleanId)) {
      try {
        const [uRows] = await pool.query('SELECT id FROM users WHERE id = ? LIMIT 1', [cleanId]);
        if (uRows && uRows.length > 0) return Number(uRows[0].id);
      } catch { }

      try {
        const [lRows] = await pool.query('SELECT user_id, id FROM leads WHERE id = ? OR user_id = ? LIMIT 1', [cleanId, cleanId]);
        if (lRows && lRows.length > 0) return Number(lRows[0].user_id || lRows[0].id);
      } catch { }
    }

    // 2. Lookup by lead_number or reference code
    try {
      const [leadRows] = await pool.query(
        'SELECT user_id, id FROM leads WHERE lead_number = ? OR loan_id = ? LIMIT 1',
        [str, str]
      );
      if (leadRows && leadRows.length > 0) return Number(leadRows[0].user_id || leadRows[0].id);
    } catch { }

    // 3. Lookup by phone or email
    try {
      const [uMatch] = await pool.query(
        'SELECT id FROM users WHERE mobile_number = ? OR email = ? LIMIT 1',
        [str, str]
      );
      if (uMatch && uMatch.length > 0) return Number(uMatch[0].id);
    } catch { }

    return null;
  },

  /**
   * Completely delete a customer and all their associated records across all tables (A to Z)
   * And log the admin deletion event permanently into panel_logs and audit_logs.
   */
  async deleteCustomerCompletely({ userId, adminUser, clientIp = '127.0.0.1', logToAudit = false }) {
    if (!userId) {
      return { success: false, statusCode: 400, message: 'Customer ID is required' };
    }

    // 1. Resolve numeric user ID
    let numericUserId = await this.getInternalUserId(userId);
    if (!numericUserId) {
      const cleanNum = String(userId).replace(/\D/g, '');
      if (cleanNum) numericUserId = Number(cleanNum);
    }

    if (!numericUserId) {
      return { success: false, statusCode: 404, message: 'Invalid customer identifier' };
    }

    // 2. Fetch customer details before deletion
    const [userRows] = await pool.query(
      'SELECT id, name, first_name, last_name, mobile_number, email, pan_number, aadhaar_number, status, created_at FROM users WHERE id = ? LIMIT 1',
      [numericUserId]
    );

    let customer = (userRows && userRows.length > 0) ? userRows[0] : null;
    let customerName = customer ? (customer.name || [customer.first_name, customer.last_name].filter(Boolean).join(' ') || `Customer #${customer.id}`) : '';
    let customerMobile = customer?.mobile_number || '';
    let customerPan = customer?.pan_number || '';
    let customerEmail = customer?.email || '';

    // 3. Find all associated leads
    let [leadRows] = await pool.query(
      'SELECT id, lead_number, user_id, name, mobile, pan_number, email FROM leads WHERE id = ? OR user_id = ? OR (mobile = ? AND ? != "")',
      [numericUserId, numericUserId, customerMobile, customerMobile]
    );

    // If no users row was found, but lead was found in leads table
    if (!customer && leadRows && leadRows.length > 0) {
      const l0 = leadRows[0];
      customerName = l0.name || `Lead #${l0.id}`;
      customerMobile = l0.mobile || '';
      customerPan = l0.pan_number || '';
      customerEmail = l0.email || '';
      if (l0.user_id) {
        const [uFromLead] = await pool.query(
          'SELECT id, name, first_name, last_name, mobile_number, email, pan_number, aadhaar_number, status, created_at FROM users WHERE id = ? LIMIT 1',
          [l0.user_id]
        );
        if (uFromLead && uFromLead.length > 0) {
          customer = uFromLead[0];
          customerName = customer.name || customerName;
          customerMobile = customer.mobile_number || customerMobile;
          customerPan = customer.pan_number || customerPan;
          customerEmail = customer.email || customerEmail;
        }
      }
    }

    if (!customer && (!leadRows || leadRows.length === 0)) {
      return { success: false, statusCode: 404, message: `Customer/Lead with ID ${userId} not found in database.` };
    }

    const leadIds = (leadRows || []).map(l => l.id);
    const leadNumbers = (leadRows || []).map(l => l.lead_number).filter(Boolean);

    // 4. Find all associated loans
    let loanRows = [];
    if (leadIds.length > 0) {
      const [lRows] = await pool.query(
        `SELECT id, loan_account_number FROM loans WHERE user_id = ? OR lead_id IN (${leadIds.map(() => '?').join(',')})`,
        [numericUserId, ...leadIds]
      );
      loanRows = lRows;
    } else {
      const [lRows] = await pool.query(
        'SELECT id, loan_account_number FROM loans WHERE user_id = ?',
        [numericUserId]
      );
      loanRows = lRows;
    }
    const loanIds = loanRows.map(ln => ln.id);
    const loanAccountNumbers = loanRows.map(ln => ln.loan_account_number).filter(Boolean);

    // 5. Admin info
    const adminId = adminUser?.id || adminUser?.userId || null;
    const adminName = adminUser?.name || adminUser?.username || 'Super Admin';
    const adminEmail = adminUser?.email || '';
    const adminRole = (adminUser?.role || 'ADMIN').toUpperCase();

    let validPanelUserId = null;
    if (adminId) {
      const [pCheck] = await pool.query('SELECT id FROM panel_users WHERE id = ? LIMIT 1', [adminId]).catch(() => [[]]);
      if (pCheck && pCheck.length > 0) {
        validPanelUserId = pCheck[0].id;
      }
    }

    const deletionSummary = {
      action: 'CUSTOMER_PERMANENTLY_DELETED',
      deleted_by: 'admin',
      admin_id: adminId,
      admin_name: adminName,
      admin_email: adminEmail,
      admin_role: adminRole,
      customer_id: numericUserId,
      customer_name: customerName,
      customer_mobile: customerMobile,
      customer_pan: customerPan,
      customer_email: customerEmail,
      leads_count: leadIds.length,
      lead_ids: leadIds,
      lead_numbers: leadNumbers,
      loans_count: loanIds.length,
      loan_ids: loanIds,
      loan_account_numbers: loanAccountNumbers,
      deleted_at: new Date().toISOString()
    };

    const logRemarks = `Admin ${adminName} (${adminRole}) permanently deleted customer ${customerName} (Mobile: ${customerMobile}, PAN: ${customerPan || 'N/A'}, ID: CUST-${numericUserId}) and completely purged all associated database records across all tables.`;

    // 6. Insert audit log into panel_logs ONLY if logToAudit is true (silent deletion for single row button)
    if (logToAudit) {
      try {
        await pool.query(
          `INSERT INTO panel_logs (
            lead_id, panel_user_id, panel_name, user_name, action,
            old_status, new_status, remarks, details, ip_address, created_at
          ) VALUES (NULL, ?, 'ADMIN', ?, 'CUSTOMER_DELETED', ?, 'DELETED', ?, ?, ?, NOW())`,
          [
            validPanelUserId,
            adminName,
            customer?.status || 'ACTIVE',
            logRemarks,
            JSON.stringify(deletionSummary),
            clientIp
          ]
        );
      } catch (logErr) {
        console.warn('[Audit Log Insert Warning - panel_logs]:', logErr.message);
      }

      try {
        await pool.query(
          `INSERT INTO audit_logs (
            user_id, action, entity_type, entity_id, details, ip_address, created_at
          ) VALUES (?, 'CUSTOMER_DELETED', 'CUSTOMER', ?, ?, ?, NOW())`,
          [
            adminId,
            numericUserId,
            JSON.stringify(deletionSummary),
            clientIp
          ]
        );
      } catch (auditErr) {
        console.warn('[Audit Log Insert Warning - audit_logs]:', auditErr.message);
      }
    }

    // 7. Atomic transaction deleting customer data from all tables (A to Z)
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.query('SET FOREIGN_KEY_CHECKS = 0');

      const safeDelete = async (sql, params = []) => {
        try {
          await connection.query(sql, params);
        } catch (err) {
          console.warn(`[SafeDelete Table Notice]: ${err.message}`);
        }
      };

      const inClause = (arr) => arr.map(() => '?').join(',');

      // Tables with lead_id OR user_id
      if (leadIds.length > 0) {
        await safeDelete(`DELETE FROM additional_bank_accounts WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM bank_statement_analysis WHERE lead_id IN (${inClause(leadIds)})`, leadIds);
        await safeDelete(`DELETE FROM bureau_addresses WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM bureau_contacts WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM bureau_reported_addresses WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM bureau_reported_phones WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM cam_details WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM credit_manager_lead_workflows WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM credit_panel_logs WHERE lead_id IN (${inClause(leadIds)})`, leadIds);
        await safeDelete(`DELETE FROM credit_report_details WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM customer_bank_accounts WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM customer_contacts WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM customer_documents WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM face_match_details WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM fcu_bank_penny_verifications WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM fcu_document_requests WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM fcu_mobile_bank_verifications WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM fcu_mobile_upi_verifications WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM fcu_panel_logs WHERE lead_id IN (${inClause(leadIds)})`, leadIds);
        await safeDelete(`DELETE FROM lead_assignment_history WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM lead_locks WHERE lead_id IN (${inClause(leadIds)})`, leadIds);
        await safeDelete(`DELETE FROM lead_references WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM loan_agreements WHERE lead_id IN (${inClause(leadIds)})`, leadIds);
        await safeDelete(`DELETE FROM panel_notes WHERE lead_id IN (${inClause(leadIds)})`, leadIds);
        await safeDelete(`DELETE FROM panel_logs WHERE lead_id IN (${inClause(leadIds)})`, leadIds);
        await safeDelete(`DELETE FROM payments WHERE lead_id IN (${inClause(leadIds)})`, leadIds);
        await safeDelete(`DELETE FROM referral_call_recordings WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM reloans WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM salary_credits WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM sanction_letters WHERE lead_id IN (${inClause(leadIds)})`, leadIds);
        await safeDelete(`DELETE FROM telecaller_panel_logs WHERE lead_id IN (${inClause(leadIds)})`, leadIds);
        await safeDelete(`DELETE FROM uan_details WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM video_kyc WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
        await safeDelete(`DELETE FROM api_logs WHERE user_id = ? OR lead_id IN (${inClause(leadIds)})`, [numericUserId, ...leadIds]);
      } else {
        await safeDelete('DELETE FROM additional_bank_accounts WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM bureau_addresses WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM bureau_contacts WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM bureau_reported_addresses WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM bureau_reported_phones WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM cam_details WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM credit_manager_lead_workflows WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM credit_report_details WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM customer_bank_accounts WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM customer_contacts WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM customer_documents WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM face_match_details WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM fcu_bank_penny_verifications WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM fcu_document_requests WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM fcu_mobile_bank_verifications WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM fcu_mobile_upi_verifications WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM lead_assignment_history WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM lead_references WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM referral_call_recordings WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM reloans WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM salary_credits WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM uan_details WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM video_kyc WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM api_logs WHERE user_id = ?', [numericUserId]);
      }

      // Loan specific tables
      if (loanIds.length > 0) {
        await safeDelete(`DELETE FROM collection_customers WHERE loan_id IN (${inClause(loanIds)})`, loanIds);
        await safeDelete(`DELETE FROM collection_interaction_logs WHERE loan_id IN (${inClause(loanIds)})`, loanIds);
        await safeDelete(`DELETE FROM customer_repayments WHERE user_id = ? OR loan_id IN (${inClause(loanIds)})`, [numericUserId, ...loanIds]);
        await safeDelete(`DELETE FROM emi_reminder_logs WHERE loan_id IN (${inClause(loanIds)})`, loanIds);
        await safeDelete(`DELETE FROM loan_repayments WHERE user_id = ? OR loan_id IN (${inClause(loanIds)})`, [numericUserId, ...loanIds]);
        await safeDelete(`DELETE FROM payment_records WHERE loan_id IN (${inClause(loanIds)})`, loanIds);
        await safeDelete(`DELETE FROM payments WHERE loan_id IN (${inClause(loanIds)})`, loanIds);
        await safeDelete(`DELETE FROM webhook_logs WHERE loan_id IN (${inClause(loanIds)})`, loanIds);
        await safeDelete(`DELETE FROM loans WHERE id IN (${inClause(loanIds)})`, loanIds);
      } else {
        await safeDelete('DELETE FROM customer_repayments WHERE user_id = ?', [numericUserId]);
        await safeDelete('DELETE FROM loan_repayments WHERE user_id = ?', [numericUserId]);
      }

      // Phone / Mobile specific cleanup
      if (customerMobile) {
        await safeDelete('DELETE FROM collection_customers WHERE phone = ?', [customerMobile]);
        await safeDelete('DELETE FROM customer_contacts WHERE user_mobile = ?', [customerMobile]);
        await safeDelete('DELETE FROM user_contacts WHERE user_mobile = ?', [customerMobile]);
        await safeDelete('DELETE FROM fcu_mobile_bank_verifications WHERE mobile = ?', [customerMobile]);
        await safeDelete('DELETE FROM fcu_mobile_upi_verifications WHERE mobile = ?', [customerMobile]);
        await safeDelete('DELETE FROM loan_accounts WHERE phone = ?', [customerMobile]);
      }

      // PAN specific cleanup
      if (customerPan) {
        await safeDelete('DELETE FROM pan_card_details WHERE user_id = ? OR pan_number = ?', [numericUserId, customerPan]);
      } else {
        await safeDelete('DELETE FROM pan_card_details WHERE user_id = ?', [numericUserId]);
      }

      // Remaining user tables
      await safeDelete('DELETE FROM agent_payments WHERE customer_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM agent_tasks WHERE customer_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM agent_visits WHERE customer_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM cashfree_payment_links WHERE customer_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM collections WHERE user_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM customer_share_links WHERE user_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM disbursements WHERE user_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM enach_mandates WHERE customer_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM panel_notifications WHERE user_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM telecaller_details WHERE user_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM telecaller_follow_ups WHERE user_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM telecaller_notifications WHERE user_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM telecaller_share_links WHERE user_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM user_contacts WHERE user_id = ?', [numericUserId]);
      if (leadIds.length > 0) {
        await safeDelete(`DELETE FROM leads WHERE id IN (${inClause(leadIds)})`, leadIds);
      }
      await safeDelete('DELETE FROM loans WHERE user_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM leads WHERE user_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM users WHERE id = ?', [numericUserId]);

      await connection.query('SET FOREIGN_KEY_CHECKS = 1');
      await connection.commit();
    } catch (txErr) {
      await connection.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => { });
      await connection.rollback();
      throw txErr;
    } finally {
      connection.release();
    }

    // 8. Safely remove physical files on server disk
    try {
      const possibleDirs = [
        path.join(process.cwd(), 'customer_documents'),
        path.join(process.cwd(), '../customer_documents'),
        path.join(process.cwd(), 'uploads'),
        path.join(process.cwd(), 'public_html/customer_documents')
      ];
      const prefix = `${numericUserId}_`;
      for (const dir of possibleDirs) {
        if (fs.existsSync(dir)) {
          const files = fs.readdirSync(dir);
          for (const f of files) {
            if (f.startsWith(prefix)) {
              try {
                fs.unlinkSync(path.join(dir, f));
              } catch { }
            }
          }
        }
      }
    } catch (fileErr) {
      console.warn('[Physical File Cleanup Note]:', fileErr.message);
    }

    return {
      success: true,
      message: `Customer ${customerName} (ID: CUST-${numericUserId}) and all associated records have been completely deleted from the database.`,
      deletedSummary: deletionSummary
    };
  },

  /**
   * Bulk delete multiple customers/leads completely
   */
  async bulkDeleteCustomers({ customerIds, adminUser, clientIp = '127.0.0.1' }) {
    if (!Array.isArray(customerIds) || customerIds.length === 0) {
      return { success: false, statusCode: 400, message: 'No customer IDs provided' };
    }
    let deletedCount = 0;
    let failed = [];
    for (const cid of customerIds) {
      try {
        const res = await this.deleteCustomerCompletely({ userId: cid, adminUser, clientIp, logToAudit: false });
        if (res && res.success) {
          deletedCount++;
        } else {
          failed.push({ id: cid, message: res?.message || 'Failed' });
        }
      } catch (err) {
        failed.push({ id: cid, message: err.message });
      }
    }

    // Write official audit log into panel_logs for bulk deletion so it appears in "Staff Activity & Live Audit Logs"
    if (deletedCount > 0) {
      try {
        const adminId = adminUser?.id || adminUser?.userId || null;
        const adminName = adminUser?.name || adminUser?.username || 'Super Admin';
        const adminRole = (adminUser?.role || 'ADMIN').toUpperCase();

        let validPanelUserId = null;
        if (adminId) {
          const [pCheck] = await pool.query('SELECT id FROM panel_users WHERE id = ? LIMIT 1', [adminId]).catch(() => [[]]);
          if (pCheck && pCheck.length > 0) {
            validPanelUserId = pCheck[0].id;
          }
        }

        const logRemarks = `Admin ${adminName} (${adminRole}) bulk-deleted ${deletedCount} customer leads from database and purged all associated records.`;
        const summary = {
          action: 'BULK_LEADS_DELETED',
          customer_name: `Batch Purge (${deletedCount} Leads)`,
          customer_mobile: `${deletedCount} Leads`,
          deleted_by: 'admin',
          admin_id: adminId,
          admin_name: adminName,
          admin_role: adminRole,
          deleted_count: deletedCount,
          total_requested: customerIds.length,
          deleted_ids: customerIds.slice(0, 50),
          deleted_at: new Date().toISOString()
        };

        const panelUserId = validPanelUserId || 1;

        await pool.query(
          `INSERT INTO panel_logs (
            lead_id, panel_user_id, panel_name, user_name, action,
            old_status, new_status, remarks, details, ip_address, created_at
          ) VALUES (0, ?, 'ADMIN', ?, 'BULK_LEADS_DELETED', 'BULK_PURGE', 'DELETED', ?, ?, ?, NOW())`,
          [
            panelUserId,
            adminName,
            logRemarks,
            JSON.stringify(summary),
            clientIp
          ]
        );
      } catch (logErr) {
        console.warn('[Bulk Delete Audit Log Insert Warning]:', logErr.message);
      }
    }

    return {
      success: true,
      deletedCount,
      total: customerIds.length,
      message: `Successfully deleted ${deletedCount} of ${customerIds.length} customer lead(s).`,
      failed: failed.length > 0 ? failed : undefined
    };
  }
};

export default userModel;
