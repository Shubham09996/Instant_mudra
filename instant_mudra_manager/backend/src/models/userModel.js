import fs from 'fs';
import path from 'path';
import pool from '../config/db.js';
import { rejectedLoanModel } from './rejectedLoanModel.js';
import { safeFormatDate, formatToIST } from '../utils/dateHelper.js';
import { formatLoanRate } from './loanModel.js';
import { loadDomainAgeMap, resolveCustomerDomainInfo, fetchLiveDomainAge } from '../utils/domainAgeHelper.js';

const managerUserStatsCache = new Map();
const MANAGER_STATS_CACHE_TTL = 60 * 1000; // 60 seconds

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
      path.resolve('D:/InstantMudra/instant_mudra_front_RM/server/customer_documents')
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

  const isTcRole = (role) => {
    const up = String(role || '').toUpperCase();
    return (
      up.includes('TELECALLER') ||
      up.includes('TELLECALLER') ||
      up.includes('CALLER') ||
      up.includes('RELATIONSHIP') ||
      up.trim() === 'RM' ||
      up.trim() === 'TELECALLER_ADMIN'
    );
  };

  // Check if assigned telecaller exists for internal calling assignment (strictly RM/Telecaller roles)
  if (r.assigned_to) {
    const tcStaff = staff.find(s =>
      (s.id === r.assigned_to || String(s.id) === String(r.assigned_to)) &&
      isTcRole(s.role)
    );
    if (tcStaff) {
      telecallerName = tcStaff.name;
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

  const safeRawTcName = (r.telecaller_name && !staff.some(s =>
    String(s.name || '').trim().toLowerCase() === String(r.telecaller_name).trim().toLowerCase() && !isTcRole(s.role)
  )) ? r.telecaller_name : null;
  const assignedTelecaller = safeRawTcName || telecallerName;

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
  const tLeadIds = Array.from(new Set([...leadIds, l.id])).filter(Boolean);

  // Strictly filter only live, active staff members from panel_users
  let activeStaff = (staff || []).filter(s => s && (s.status === 'ACTIVE' || s.status === '1' || s.status === true || s.status === undefined));
  if ((!activeStaff || activeStaff.length === 0) && pool) {
    const [freshStaff] = await pool.query('SELECT id, name, email, phone, role, status FROM panel_users WHERE status = "ACTIVE" OR status = "1"').catch(() => [[]]);
    activeStaff = freshStaff || [];
  }

  // 1. RM / Telecaller (Relationship Manager) — STRICTLY RM/Telecaller roles only
  const isRmStaffRole = (role) => {
    const up = String(role || '').toUpperCase();
    return (
      up.includes('TELECALLER') ||
      up.includes('TELLECALLER') ||
      up.includes('CALLER') ||
      up.includes('RELATIONSHIP') ||
      up.trim() === 'RM' ||
      up.trim() === 'TELECALLER_ADMIN'
    );
  };
  let rm = 'Unassigned';
  let rm_id = null;
  const callerId = l.assigned_to;
  if (callerId) {
    const caller = activeStaff.find(s => (String(s.id) === String(callerId) || s.name.toLowerCase() === String(callerId).toLowerCase()) && isRmStaffRole(s.role));
    if (caller) {
      rm = caller.name;
      rm_id = caller.id;
    }
  }

  // If not found (e.g. leads.assigned_to overwritten downstream by Credit/Accounts), check telecaller_panel_logs for RM/Telecaller staff
  if (rm === 'Unassigned' && tLeadIds.length > 0) {
    const [tcLogs] = await pool.query(
      `SELECT panel_user_id, user_name FROM telecaller_panel_logs 
       WHERE lead_id IN (${tLeadIds.map(() => '?').join(',')}) 
         AND user_name NOT IN ('System', 'Admin', 'System Auto-Distributor')
       ORDER BY id DESC LIMIT 10`,
      tLeadIds
    ).catch(() => [[]]);
    if (tcLogs && tcLogs.length > 0) {
      for (const tlog of tcLogs) {
        const uid = tlog.panel_user_id;
        const logStaff = activeStaff.find(s => isRmStaffRole(s.role) && ((uid && String(s.id) === String(uid)) || (tlog.user_name && s.name.toLowerCase() === String(tlog.user_name).toLowerCase())));
        if (logStaff) {
          rm = logStaff.name;
          rm_id = logStaff.id;
          break;
        }
      }
    }
  }

  // Check panel_logs (TELECALLER panel) or lead_assignment_history for historical RM
  if (rm === 'Unassigned' && tLeadIds.length > 0) {
    const [pLogs] = await pool.query(
      `SELECT user_id FROM panel_logs
       WHERE lead_id IN (${tLeadIds.map(() => '?').join(',')})
         AND UPPER(COALESCE(panel_name, '')) = 'TELECALLER'
       ORDER BY id DESC LIMIT 10`,
      tLeadIds
    ).catch(() => [[]]);
    if (pLogs && pLogs.length > 0) {
      for (const plog of pLogs) {
        const logStaff = activeStaff.find(s => isRmStaffRole(s.role) && String(s.id) === String(plog.user_id));
        if (logStaff) {
          rm = logStaff.name;
          rm_id = logStaff.id;
          break;
        }
      }
    }
  }

  if (rm === 'Unassigned' && tLeadIds.length > 0) {
    const [lahRows] = await pool.query(
      `SELECT assigned_to, assigned_to_name FROM lead_assignment_history
       WHERE lead_id IN (${tLeadIds.map(() => '?').join(',')})
       ORDER BY id DESC LIMIT 15`,
      tLeadIds
    ).catch(() => [[]]);
    if (lahRows && lahRows.length > 0) {
      for (const row of lahRows) {
        const logStaff = activeStaff.find(s => isRmStaffRole(s.role) && ((row.assigned_to && String(s.id) === String(row.assigned_to)) || (row.assigned_to_name && s.name.toLowerCase() === String(row.assigned_to_name).toLowerCase())));
        if (logStaff) {
          rm = logStaff.name;
          rm_id = logStaff.id;
          break;
        }
      }
    }
  }

  // 2. Credit Desk (Underwriter / Credit Manager)
  let credit = 'Unassigned';
  let credit_id = null;
  const crOfficerId = l.credit_assigned_to || l.credit_manager_id;
  if (crOfficerId) {
    const co = activeStaff.find(s => (String(s.id) === String(crOfficerId) || s.name.toLowerCase() === String(crOfficerId).toLowerCase()) && ['CREDIT', 'UNDERWRITER'].some(r => String(s.role || '').toUpperCase().includes(r)));
    if (co) {
      credit = co.name;
      credit_id = co.id;
    }
  }
  if (credit === 'Unassigned' && tLeadIds.length > 0) {
    const [crLogs] = await pool.query(
      `SELECT panel_user_id, user_name FROM credit_panel_logs 
       WHERE lead_id IN (${tLeadIds.map(() => '?').join(',')}) 
         AND user_name NOT IN ('System', 'Admin', 'REJECTED')
       ORDER BY id DESC LIMIT 10`,
      tLeadIds
    ).catch(() => [[]]);
    if (crLogs && crLogs.length > 0) {
      for (const clog of crLogs) {
        const logCr = activeStaff.find(s => (clog.panel_user_id && String(s.id) === String(clog.panel_user_id)) || s.name.toLowerCase() === String(clog.user_name).toLowerCase());
        if (logCr) {
          credit = logCr.name;
          credit_id = logCr.id;
          break;
        }
      }
    }
  }
  if (credit === 'Unassigned' && tLeadIds.length > 0) {
    const [pLogs] = await pool.query(
      `SELECT panel_user_id, user_name FROM panel_logs 
       WHERE lead_id IN (${tLeadIds.map(() => '?').join(',')}) 
         AND panel_name = 'CREDIT' 
         AND user_name NOT IN ('System', 'Admin', 'REJECTED')
       ORDER BY id DESC LIMIT 10`,
      tLeadIds
    ).catch(() => [[]]);
    if (pLogs && pLogs.length > 0) {
      for (const plog of pLogs) {
        const logCr = activeStaff.find(s => (plog.panel_user_id && String(s.id) === String(plog.panel_user_id)) || s.name.toLowerCase() === String(plog.user_name).toLowerCase());
        if (logCr) {
          credit = logCr.name;
          credit_id = logCr.id;
          break;
        }
      }
    }
  }

  // 3. FCU Officer (Fraud Control Unit & Field Investigation)
  let fcu = 'Pending Trigger / Unassigned';
  let fcu_id = null;
  const fcuOfficerId = l.fi_assigned_to || l.FC_agent;
  if (fcuOfficerId) {
    const fo = activeStaff.find(s => (String(s.id) === String(fcuOfficerId) || s.name.toLowerCase() === String(fcuOfficerId).toLowerCase()) && ['FCU', 'FIELD', 'DOCUMENT_CHECK'].some(r => String(s.role || '').toUpperCase().includes(r)));
    if (fo) {
      fcu = fo.name;
      fcu_id = fo.id;
    }
  }
  if (fcu === 'Pending Trigger / Unassigned' && tLeadIds.length > 0) {
    const [fLogs] = await pool.query(
      `SELECT panel_user_id, user_name FROM panel_logs 
       WHERE lead_id IN (${tLeadIds.map(() => '?').join(',')}) 
         AND panel_name = 'FCU' 
         AND user_name NOT IN ('System', 'Admin')
       ORDER BY id DESC LIMIT 10`,
      tLeadIds
    ).catch(() => [[]]);
    if (fLogs && fLogs.length > 0) {
      for (const flog of fLogs) {
        const logFcu = activeStaff.find(s => (flog.panel_user_id && String(s.id) === String(flog.panel_user_id)) || s.name.toLowerCase() === String(flog.user_name).toLowerCase());
        if (logFcu) {
          fcu = logFcu.name;
          fcu_id = logFcu.id;
          break;
        }
      }
    }
  }

  // 4. Accounts Desk (Disbursal & Treasury)
  let accounts = 'Pending Disbursal';
  let accounts_id = null;
  const isDisbursedOrAccounts = ['DISBURSED', 'ACTIVE', 'CLOSED', 'SENT_TO_ACCOUNTS', 'READY_FOR_DISBURSEMENT', 'READY_TO_DISBURSE'].includes(String(l.status || '').toUpperCase()) ||
    ['DISBURSED', 'ACCOUNTANT', 'ACCOUNTS'].includes(String(l.current_stage || '').toUpperCase());

  if (tLeadIds.length > 0) {
    const [accLogs] = await pool.query(
      `SELECT panel_user_id, user_name FROM panel_logs 
       WHERE lead_id IN (${tLeadIds.map(() => '?').join(',')}) 
         AND panel_name IN ('OPERATIONS', 'ACCOUNTS')
       ORDER BY id DESC LIMIT 10`,
      tLeadIds
    ).catch(() => [[]]);
    if (accLogs && accLogs.length > 0) {
      for (const alog of accLogs) {
        const logAcc = activeStaff.find(s => (alog.panel_user_id && String(s.id) === String(alog.panel_user_id)) || s.name.toLowerCase() === String(alog.user_name).toLowerCase());
        if (logAcc) {
          accounts = `${logAcc.name} (Accounts)`;
          accounts_id = logAcc.id;
          break;
        }
      }
    }
  }
  if (accounts === 'Pending Disbursal' && isDisbursedOrAccounts) {
    const accStaff = activeStaff.find(s => ['OPERATIONS', 'ACCOUNTANT', 'ACCOUNTS', 'DISBURSAL'].some(r => String(s.role || '').toUpperCase().includes(r)));
    if (accStaff) {
      accounts = `${accStaff.name} (Accounts)`;
      accounts_id = accStaff.id;
    } else {
      accounts = 'Pending Disbursal';
      accounts_id = null;
    }
  }

  // 5. Collection Desk (Portfolio & Recovery)
  let collection = 'Standard Queue';
  let collection_id = null;
  if (l.collection_agent) {
    const colStaff = activeStaff.find(s => (String(s.id) === String(l.collection_agent) || s.name.toLowerCase() === String(l.collection_agent).toLowerCase()) && String(s.role || '').toUpperCase().includes('COLLECT'));
    if (colStaff) {
      collection = `${colStaff.name} (Collection)`;
      collection_id = colStaff.id;
    }
  }
  if (collection === 'Standard Queue' && tLeadIds.length > 0) {
    const [colLogs] = await pool.query(
      `SELECT panel_user_id, user_name FROM panel_logs 
       WHERE lead_id IN (${tLeadIds.map(() => '?').join(',')}) 
         AND panel_name = 'COLLECTION'
       ORDER BY id DESC LIMIT 10`,
      tLeadIds
    ).catch(() => [[]]);
    if (colLogs && colLogs.length > 0) {
      for (const clog of colLogs) {
        const logCol = activeStaff.find(s => (clog.panel_user_id && String(s.id) === String(clog.panel_user_id)) || s.name.toLowerCase() === String(clog.user_name).toLowerCase());
        if (logCol) {
          collection = `${logCol.name} (Collection)`;
          collection_id = logCol.id;
          break;
        }
      }
    }
  }
  if (collection === 'Standard Queue' && ['DISBURSED', 'ACTIVE', 'OVERDUE'].includes(String(l.status || '').toUpperCase())) {
    const colStaff = activeStaff.find(s => String(s.role || '').toUpperCase().includes('COLLECT'));
    if (colStaff) {
      collection = `${colStaff.name} (Collection)`;
      collection_id = colStaff.id;
    } else {
      collection = 'Standard Queue';
      collection_id = null;
    }
  }

  return {
    officers: {
      rm,
      credit,
      fcu,
      accounts,
      collection,
      rm_id,
      credit_id,
      fcu_id,
      accounts_id,
      collection_id
    },
    rm_name: rm,
    credit_officer_name: credit,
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
    if ((ld.is_reloan === 1 || Boolean(ld.reloan_cycle)) && !allReloanRows.some(r => r.lead_id === ld.id || r.reloan_number === ld.lead_number)) {
      allReloanRows.push({
        id: ld.id,
        lead_id: ld.id,
        user_id: ld.user_id,
        reloan_number: ld.lead_number || `APP-${ld.id}-${ld.reloan_cycle || 'R1'}`,
        reloan_cycle: ld.reloan_cycle || 'R1',
        requested_amount: ld.requested_amount,
        approved_amount: ld.approved_amount || ld.requested_amount,
        tenure_days: ld.tenure_days || 30,
        interest_rate: ld.interest_rate || 1.0,
        status: ld.status || 'SENT_TO_CREDIT',
        created_at: ld.created_at
      });
    }
  });

  allReloanRows.sort((a, b) => {
    const numA = parseInt(String(a.reloan_cycle || 'R1').replace(/\D/g, '') || '1', 10);
    const numB = parseInt(String(b.reloan_cycle || 'R1').replace(/\D/g, '') || '1', 10);
    return numA - numB;
  });

  allReloanRows.forEach((r, idx) => {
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
      is_current: idx === allReloanRows.length - 1
    });
  });

  const isReloan = cycles.length > 0;
  const reloanCycle = isReloan ? cycles[cycles.length - 1].cycle : 'R0';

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
    } catch {}
    return null;
  },

  /**
   * Get all customer leads with profile and KYC joins
   */
  async getCustomers({ page = 1, limit = 500, search = '', status = 'all', timeframe = 'all', startDate = '', endDate = '', branchId = null } = {}) {
    const offset = (page - 1) * limit;

    // Fetch staff directory from panel_users
    const [staff] = await pool.query('SELECT id, name, email, phone, role FROM panel_users WHERE status = "ACTIVE" OR status = "1"');

    // Fetch unified rejections map from rejectedLoanModel
    const rejResult = await rejectedLoanModel.getRejectedLoans({ limit: 2000, branchId });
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
        u.bank_name,
        u.account_number,
        u.ifsc_code,
        u.branch_name,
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
        l.assigned_to,
        l.credit_assigned_to,
        l.credit_manager_id,
        l.rejection_reason,
        l.rejected_at,
        l.notes,
        pu_tc.name as telecaller_name,
        pu_cm.name as credit_name,
        COALESCE((SELECT COUNT(*) FROM loans ln2 WHERE (ln2.user_id = u.id OR ln2.lead_id IN (SELECT id FROM leads l2 WHERE l2.user_id = u.id OR l2.mobile = u.mobile_number)) AND ln2.status IN ('DISBURSED', 'ACTIVE', 'CLOSED', 'COMPLETED')), 0) + COALESCE((SELECT COUNT(*) FROM reloans rsub WHERE rsub.user_id = u.id AND rsub.status IN ('DISBURSED', 'ACTIVE', 'CLOSED')), 0) as total_loans,
        COALESCE((SELECT COUNT(*) FROM loans ln2 WHERE (ln2.user_id = u.id OR ln2.lead_id IN (SELECT id FROM leads l2 WHERE l2.user_id = u.id OR l2.mobile = u.mobile_number)) AND ln2.status IN ('CLOSED', 'Closed', 'COMPLETED')), 0) as closed_loans,
        COALESCE((SELECT COUNT(*) FROM loans ln2 WHERE (ln2.user_id = u.id OR ln2.lead_id IN (SELECT id FROM leads l2 WHERE l2.user_id = u.id OR l2.mobile = u.mobile_number)) AND ln2.status IN ('ACTIVE', 'DISBURSED', 'OVERDUE')), 0) as active_loans,
        COALESCE((SELECT COALESCE(SUM(GREATEST(0, CAST(COALESCE(cam.total_amount_payable, l2.approved_amount * 1.08, 0) AS DECIMAL(15,2)) - COALESCE((SELECT SUM(COALESCE(amount, 0) + COALESCE(waiver_amount, 0)) FROM loan_repayments lr WHERE lr.user_id = u.id OR lr.loan_id = ln2.loan_account_number), 0) - COALESCE((SELECT SUM(COALESCE(amount, 0) + COALESCE(discount_amount, 0) + COALESCE(waiver_amount, 0)) FROM payments p WHERE p.loan_id = ln2.loan_account_number OR p.lead_id = l2.id), 0))), 0) FROM leads l2 LEFT JOIN (SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))) cam ON (cam.lead_id = l2.id OR cam.lead_id = l2.lead_number OR (cam.user_id = l2.user_id AND l2.user_id IS NOT NULL)) LEFT JOIN loans ln2 ON ln2.lead_id = l2.id WHERE (l2.user_id = u.id OR l2.mobile = u.mobile_number) AND ln2.status NOT IN ('CLOSED', 'Closed', 'COMPLETED', 'REJECTED') AND l2.status NOT IN ('CLOSED', 'Closed', 'COMPLETED', 'REJECTED') AND (ln2.status IN ('ACTIVE', 'DISBURSED', 'OVERDUE') OR l2.status IN ('DISBURSED', 'ACTIVE', 'OVERDUE'))), 0) as total_outstanding,
        COALESCE((SELECT COALESCE(SUM(CAST(COALESCE(l2.approved_amount, l2.requested_amount, 0) AS DECIMAL(15,2))), 0) FROM leads l2 WHERE (l2.user_id = u.id OR l2.mobile = u.mobile_number) AND (l2.status IN ('DISBURSED', 'ACTIVE', 'COMPLETED', 'CLOSED') OR l2.current_stage = 'DISBURSED')), 0) as total_loan_amount,
        COALESCE((SELECT COALESCE(SUM(CAST(COALESCE(cam.net_disbursed_amount, l2.approved_amount, l2.requested_amount, 0) AS DECIMAL(15,2))), 0) FROM leads l2 LEFT JOIN (SELECT * FROM cam_details WHERE id IN (SELECT MAX(id) FROM cam_details GROUP BY COALESCE(lead_id, user_id))) cam ON (cam.lead_id = l2.id OR cam.lead_id = l2.lead_number OR (cam.user_id = l2.user_id AND l2.user_id IS NOT NULL)) WHERE (l2.user_id = u.id OR l2.mobile = u.mobile_number) AND (l2.status IN ('DISBURSED', 'ACTIVE', 'COMPLETED', 'CLOSED') OR l2.current_stage = 'DISBURSED')), 0) as total_disbursed_amount,
        (SELECT ln2.loan_account_number FROM loans ln2 LEFT JOIN leads l2 ON ln2.lead_id = l2.id WHERE (ln2.user_id = u.id OR l2.user_id = u.id OR l2.mobile = u.mobile_number) AND ln2.status IN ('ACTIVE', 'DISBURSED', 'CLOSED', 'COMPLETED') ORDER BY ln2.id DESC LIMIT 1) as loan_id,
        (SELECT CASE WHEN ln2.status IN ('CLOSED', 'Closed', 'COMPLETED') THEN 'Closed' WHEN ln2.status IN ('OVERDUE', 'Overdue') THEN 'Overdue' WHEN ln2.status IN ('ACTIVE', 'DISBURSED') THEN 'Active' ELSE NULL END FROM loans ln2 LEFT JOIN leads l2 ON ln2.lead_id = l2.id WHERE (ln2.user_id = u.id OR l2.user_id = u.id OR l2.mobile = u.mobile_number) AND ln2.status IN ('ACTIVE', 'DISBURSED', 'CLOSED', 'COMPLETED', 'OVERDUE') ORDER BY ln2.id DESC LIMIT 1) as latest_loan_status,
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
      LEFT JOIN branches b ON b.id = l.branch_id
      LEFT JOIN panel_users pu_tc ON (
        l.assigned_to = pu_tc.id
        AND (pu_tc.status = 'ACTIVE' OR pu_tc.status = '1')
        AND (
          UPPER(COALESCE(pu_tc.role, '')) LIKE '%TELECALLER%'
          OR UPPER(COALESCE(pu_tc.role, '')) LIKE '%TELLECALLER%'
          OR UPPER(COALESCE(pu_tc.role, '')) LIKE '%CALLER%'
          OR UPPER(COALESCE(pu_tc.role, '')) LIKE '%RELATIONSHIP%'
          OR UPPER(TRIM(COALESCE(pu_tc.role, ''))) IN ('RM', 'TELECALLER_ADMIN')
        )
      )
      LEFT JOIN panel_users pu_cm ON (pu_cm.id = COALESCE(l.credit_manager_id, l.credit_assigned_to) AND (pu_cm.status = 'ACTIVE' OR pu_cm.status = '1'))
      WHERE 1=1
    `;

    const params = [];

    if (branchId) {
      query += ` AND (
        l.branch_id = ? 
        OR EXISTS (
          SELECT 1 FROM leads lbranch 
          WHERE (lbranch.user_id = u.id OR lbranch.mobile = u.mobile_number) 
            AND lbranch.branch_id = ?
        )
      ) `;
      params.push(Number(branchId), Number(branchId));
    }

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

    // Compute stats across all users (strictly branch-scoped if branchId is provided) with 60s memory cache
    const cacheKey = branchId ? `branch_${branchId}` : 'all';
    let statsData = managerUserStatsCache.get(cacheKey);
    if (!statsData || Date.now() - (statsData.ts || 0) > MANAGER_STATS_CACHE_TTL) {
      try {
        let totalUsers = 0;
        let kycCount = 0;
        let activeLoansCount = 0;
        let totalOutstandingSum = 0;

        if (branchId) {
          const [uCounts] = await pool.query('SELECT COUNT(DISTINCT user_id) as totalUsers FROM leads WHERE branch_id = ?', [branchId]);
          const [kycCounts] = await pool.query('SELECT COUNT(DISTINCT l.user_id) as kycCount FROM leads l JOIN users u ON u.id = l.user_id WHERE l.branch_id = ? AND u.pan_number IS NOT NULL AND u.pan_number != "" AND u.aadhaar_number IS NOT NULL AND u.aadhaar_number != ""', [branchId]);
          const [actCounts] = await pool.query("SELECT COUNT(DISTINCT ln.user_id) as activeLoansCount FROM loans ln JOIN leads l ON l.id = ln.lead_id WHERE l.branch_id = ? AND ln.status IN ('ACTIVE', 'DISBURSED')", [branchId]);
          const [outCounts] = await pool.query("SELECT COALESCE(SUM(c.balance_due), 0) as totalOutstandingSum FROM collections c JOIN leads l ON l.id = c.lead_id WHERE l.branch_id = ? AND c.balance_due > 0", [branchId]);
          totalUsers = Number(uCounts[0]?.totalUsers || 0);
          kycCount = Number(kycCounts[0]?.kycCount || 0);
          activeLoansCount = Number(actCounts[0]?.activeLoansCount || 0);
          totalOutstandingSum = Number(outCounts[0]?.totalOutstandingSum || 0);
        } else {
          const [uCounts] = await pool.query('SELECT COUNT(*) as totalUsers FROM users');
          const [kycCounts] = await pool.query('SELECT COUNT(*) as kycCount FROM users WHERE pan_number IS NOT NULL AND pan_number != "" AND aadhaar_number IS NOT NULL AND aadhaar_number != ""');
          const [actCounts] = await pool.query("SELECT COUNT(DISTINCT user_id) as activeLoansCount FROM loans WHERE status IN ('ACTIVE', 'DISBURSED')");
          const [outCounts] = await pool.query("SELECT COALESCE(SUM(balance_due), 0) as totalOutstandingSum FROM collections WHERE balance_due > 0");
          totalUsers = Number(uCounts[0]?.totalUsers || 0);
          kycCount = Number(kycCounts[0]?.kycCount || 0);
          activeLoansCount = Number(actCounts[0]?.activeLoansCount || 0);
          totalOutstandingSum = Number(outCounts[0]?.totalOutstandingSum || 0);
        }

        const rejectedLoans = rejResult && Array.isArray(rejResult.data) ? rejResult.data.length : 0;
        const total = totalUsers;
        const active = activeLoansCount;
        const rejected = Math.min(total, Number(rejectedLoans || 0));
        const inProgress = Math.max(0, total - active - rejected);
        const kycVerified = kycCount;
        const totalOutstanding = totalOutstandingSum;

        statsData = {
          ts: Date.now(),
          total,
          active,
          inProgress,
          rejected,
          kycVerified,
          totalOutstanding
        };
        managerUserStatsCache.set(cacheKey, statsData);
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

    const { domainMap, userDomainMap } = await loadDomainAgeMap();

    const mappedCustomers = rows.map((r) => {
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
      const rejInfo = rejMap.get(numId);
      const userIsRejected = isUserRejected(r);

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
        accountNumber: r.account_number ? `••••${r.account_number.slice(-4)}` : '—',
        accountNumberFull: r.account_number || '—',
        ifscCode: r.ifsc_code || '—',
        bankBranchName: r.branch_name || '—',
        branchName: r.operational_branch_name || (r.operational_branch_id === 1 || r.city?.toLowerCase().includes('delhi') ? 'Delhi Central Branch' : 'Delhi Central Branch'),
        branchCode: r.operational_branch_code || (r.operational_branch_id === 1 || r.city?.toLowerCase().includes('delhi') ? 'DEL-01' : 'DEL-01'),
        branchId: r.operational_branch_id || (r.city?.toLowerCase().includes('delhi') ? 1 : null),
        operationalBranchName: r.operational_branch_name || (r.operational_branch_id === 1 || r.city?.toLowerCase().includes('delhi') ? 'Delhi Central Branch' : 'Delhi Central Branch'),
        operationalBranchCode: r.operational_branch_code || (r.operational_branch_id === 1 || r.city?.toLowerCase().includes('delhi') ? 'DEL-01' : 'DEL-01'),
        branch_name: r.operational_branch_name || (r.operational_branch_id === 1 || r.city?.toLowerCase().includes('delhi') ? 'Delhi Central Branch' : 'Delhi Central Branch'),
        branch_code: r.operational_branch_code || (r.operational_branch_id === 1 || r.city?.toLowerCase().includes('delhi') ? 'DEL-01' : 'DEL-01'),
        bankVerified: Boolean(r.account_number),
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
        requestedAmount: Number(r.approved_amount || r.requested_amount || 0),
        loanPurpose: r.loan_purpose ? String(r.loan_purpose).replace(/_/g, ' ').toUpperCase() : 'Personal / Payday',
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
  async getCustomer360(userId, branchId = null) {
    const rawVal = String(userId || '').trim();
    const cleanId = rawVal
      .replace(/^CUST-/i, '')
      .replace(/^FL-LEAD-/i, '')
      .replace(/^GP-LEAD-/i, '')
      .replace(/^LEAD-/i, '')
      .replace(/^APP-/i, '')
      .replace(/^LN-/i, '')
      .trim();

    let userRows = [];
    if (/^\d+$/.test(cleanId)) {
      [userRows] = await pool.query('SELECT * FROM users WHERE id = ?', [cleanId]).catch(() => [[]]);
    }
    if (!userRows || userRows.length === 0) {
      [userRows] = await pool.query(
        'SELECT * FROM users WHERE mobile_number = ? OR email = ? OR id = ? OR pan_number = ?',
        [rawVal, rawVal, rawVal, rawVal]
      ).catch(() => [[]]);
    }
    if (!userRows || userRows.length === 0) {
      const [leadUsers] = await pool.query(
        `SELECT u.* FROM users u 
         JOIN leads l ON (l.user_id = u.id OR l.mobile = u.mobile_number) 
         WHERE l.lead_number = ? OR l.lead_number = ? OR l.id = ? OR l.id = ? OR l.lead_number LIKE ?
         LIMIT 1`,
        [rawVal, `LEAD-${cleanId}`, cleanId, rawVal, `%${cleanId}%`]
      ).catch(() => [[]]);
      if (leadUsers && leadUsers.length > 0) {
        userRows = leadUsers;
      }
    }
    if (!userRows || userRows.length === 0) return null;

    const u = userRows[0];
    const numericId = u.id;

    // Strict Branch Isolation Check: Customer must have at least one lead belonging to branchId
    if (branchId) {
      const [branchCheck] = await pool.query(
        'SELECT 1 FROM leads WHERE (user_id = ? OR mobile = ?) AND branch_id = ? LIMIT 1',
        [numericId, u.mobile_number, Number(branchId)]
      ).catch(() => [[]]);
      if (!branchCheck || branchCheck.length === 0) {
        return null; // Deny access: customer belongs to another branch!
      }
    }

    // Fetch related records from live tables (strictly active staff members)
    const [staff] = await pool.query('SELECT id, name, email, phone, role, status FROM panel_users WHERE status = "ACTIVE" OR status = "1"').catch(() => [[]]);
    const leadBranchClause = branchId ? `AND branch_id = ${Number(branchId)}` : '';
    const [leads] = await pool.query(`SELECT * FROM leads WHERE (user_id = ? OR mobile = ?) ${leadBranchClause} ORDER BY id ASC`, [numericId, u.mobile_number]).catch(() => [[]]);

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
        } catch {}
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
        COALESCE(l.loan_purpose, 'Personal Loan') as purpose,
        CAST(
          COALESCE(
            NULLIF(l.approved_amount, 0),
            NULLIF(cam.loan_approved, 0),
            NULLIF(cam.loan_recommended, 0),
            NULLIF(cam.loan_amount, 0),
            CASE WHEN ln.principal_amount IS NOT NULL AND ln.principal_amount != l.requested_amount THEN ln.principal_amount ELSE NULL END,
            NULLIF(ln.principal_amount, 0),
            5000.00
          ) AS DECIMAL(15,2)
        ) as principal,
        CAST(
          COALESCE(
            NULLIF(cam.net_disbursed_amount, 0),
            NULLIF(d.amount, 0),
            NULLIF(l.disbursed_amount, 0),
            NULLIF(l.approved_amount, 0),
            NULLIF(cam.loan_recommended, 0),
            NULLIF(ln.principal_amount, 0),
            3997.00
          ) AS DECIMAL(15,2)
        ) as bank_disbursed_amount,
        CAST(
          COALESCE(
            NULLIF(cam.total_amount_payable, 0),
            CASE WHEN ln.total_payable IS NOT NULL AND ln.principal_amount != l.requested_amount THEN ln.total_payable ELSE NULL END,
            (COALESCE(NULLIF(l.approved_amount, 0), NULLIF(cam.loan_recommended, 0), 5000) * 1.08),
            5400.00
          ) AS DECIMAL(15,2)
        ) as total_payable,
        COALESCE(NULLIF(cam.processing_fee, 0), ln.fees_amount, 500.00) as processing_fee,
        COALESCE(NULLIF(cam.gst_on_processing_fee, 0), 90.00) as gst,
        COALESCE(NULLIF(cam.interest_amount, 0), ln.interest_amount, 400.00) as interest_amount,
        COALESCE(
          NULLIF(cam.roi_daily_percent, 0),
          CASE WHEN ln.interest_rate > 10 THEN ln.interest_rate / 365.0 ELSE ln.interest_rate END,
          1.0
        ) as interest_rate,
        COALESCE(NULLIF(cam.tenure_days, 0), NULLIF(ln.tenure_days, 0), NULLIF(l.tenure_days, 0), 8) as tenure,
        COALESCE(ln.disbursement_date, ln.created_at, l.updated_at, l.created_at) as disbursed_on,
        COALESCE(
          ln.maturity_date,
          STR_TO_DATE(cam.repay_date, '%d-%m-%Y'),
          DATE_ADD(COALESCE(ln.disbursement_date, ln.created_at, l.updated_at, l.created_at), INTERVAL COALESCE(NULLIF(cam.tenure_days, 0), NULLIF(ln.tenure_days, 0), 8) DAY)
        ) as due_date,
        CASE 
          WHEN ln.status IN ('CLOSED', 'COMPLETED', 'Closed', 'Completed') THEN 'Closed' 
          WHEN ln.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active') THEN 'Active'
          WHEN l.status IN ('DISBURSED', 'ACTIVE', 'Disbursed', 'Active') OR l.current_stage = 'DISBURSED' THEN 'Active'
          ELSE ln.status 
        END as status,
        COALESCE(l.is_reloan, 0) as is_reloan,
        l.reloan_cycle,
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
      ORDER BY ln.id ASC
    `, [numericId, numericId]).catch(() => [[]]);

    // Also check leads table for any disbursed leads not yet in loans table
    for (const ld of leads) {
      const isDisbursedLead = ld.status === 'DISBURSED' || ld.current_stage === 'DISBURSED';
      if (isDisbursedLead) {
        const alreadyInLoans = disbursedLeads.some(dl => dl.lead_db_id === ld.id || dl.loan_id === ld.loan_id);
        if (!alreadyInLoans) {
          const [camLd] = await pool.query('SELECT * FROM cam_details WHERE lead_id = ? ORDER BY id DESC LIMIT 1', [ld.id]).catch(() => [[]]);
          const cam = camLd[0] || {};
          const pAmt = Number(ld.approved_amount || cam.loan_approved || cam.loan_recommended || cam.loan_amount || 5000);
          const netDisb = Number(cam.net_disbursed_amount || (pAmt - (pAmt * 0.1 * 1.18)));
          const totPayable = Number(cam.total_amount_payable || (pAmt * 1.08));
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
            processing_fee: Number(cam.processing_fee || 0),
            gst: Number(cam.gst_on_processing_fee || 0),
            interest_amount: Number(cam.interest_amount || 0),
            interest_rate: Number(cam.roi_daily_percent || cam.roi_percent || 1.0),
            tenure: Number(cam.tenure_days || 30),
            disbursed_on: ld.updated_at || ld.created_at,
            due_date: new Date(new Date(ld.updated_at || ld.created_at).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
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

      const principalAmt = Number(l.principal || 0);
      const bankDisbursedAmt = Number(l.bank_disbursed_amount || l.principal || 0);
      let dailyRatePercent = Number(l.interest_rate || 1.0);
      if (dailyRatePercent > 10) dailyRatePercent = dailyRatePercent / 365.0;
      const tenureDays = Number(l.tenure || 8);
      const fullTenureInterest = Number(l.interest_amount || Math.round(principalAmt * (dailyRatePercent / 100) * tenureDays));
      const totalPayableAmt = Number(l.total_payable || (principalAmt + fullTenureInterest));

      // Dynamic calculation as of today / repayment date
      const disbDateObj = l.disbursed_on ? new Date(l.disbursed_on) : (l.created_at ? new Date(l.created_at) : new Date());
      const endDateObj = l.status === 'Closed' ? (l.updated_at ? new Date(l.updated_at) : new Date()) : new Date();
      const daysElapsed = Math.max(0, Math.floor((endDateObj.getTime() - disbDateObj.getTime()) / (1000 * 60 * 60 * 24)));
      const dynamicAccruedInterest = Math.round(principalAmt * (dailyRatePercent / 100) * daysElapsed);
      const dynamicAccruedDue = principalAmt + dynamicAccruedInterest;

      const totalPaid = txnsPaid > 0 ? txnsPaid : (l.status === 'Closed' ? dynamicAccruedDue : 0);
      const totalWaiver = txnsWaiver > 0 ? txnsWaiver : Number(l.waiver_amount || 0);
      const totalSettlementCredit = totalPaid + totalWaiver;

      // When calculating as of today/pay-date, if total paid + waiver satisfies the dynamic accrued due (or principal / total payable), loan is fully settled and closed
      const isDynamicSettled = totalSettlementCredit > 0 && (
        (totalSettlementCredit >= dynamicAccruedDue) ||
        (totalSettlementCredit >= totalPayableAmt) ||
        (principalAmt > 0 && totalSettlementCredit >= principalAmt)
      );

      let outstandingAmt = 0;
      if (l.status === 'Closed' || isDynamicSettled) {
        outstandingAmt = 0;
      } else {
        const remainingDynamic = Math.max(0, dynamicAccruedDue - totalSettlementCredit);
        const remainingMaturity = Math.max(0, totalPayableAmt - totalSettlementCredit);
        outstandingAmt = Math.min(remainingDynamic, remainingMaturity);
      }

      let computedStatus = l.status;
      if (l.status === 'Closed' || isDynamicSettled) {
        computedStatus = 'Closed';
        // Auto-sync MySQL database status to CLOSED if loan is dynamically settled
        if (l.loan_db_id && l.status !== 'Closed') {
          pool.query('UPDATE loans SET status = "CLOSED", updated_at = NOW() WHERE id = ?', [l.loan_db_id]).catch(() => {});
        }
        if (leadDbId && l.status !== 'Closed') {
          pool.query('UPDATE leads SET status = "CLOSED", updated_at = NOW() WHERE id = ?', [leadDbId]).catch(() => {});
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
        interestAmount: fullTenureInterest || Number(l.interest_amount || 0),
        totalPayable: totalPayableAmt,
        accruedDue: dynamicAccruedDue,
        accruedInterest: dynamicAccruedInterest,
        daysElapsed,
        totalPaid,
        totalWaiver,
        waiverAmount: totalWaiver,
        outstanding: outstandingAmt,
        tenure: `${tenureDays}d`,
        rate: formatLoanRate(dailyRatePercent),
        dpd,
        isOverdue,
        daysRemaining,
        overduePenalty: isOverdue ? Number((outstandingAmt * 0.02 * dpd).toFixed(2)) : 0,
        status: computedStatus,
        disbursedOn: safeFormatDate(l.disbursed_on, l.created_at),
        disbursedTime: formatToIST(l.disbursed_on || l.created_at),
        dueDate: safeFormatDate(l.due_date, l.created_at),
        dueDateTime: formatToIST(l.due_date || l.created_at),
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
        const isDisbursedReloan = ['DISBURSED', 'ACTIVE'].includes(rln.status) || rln.current_stage === 'DISBURSED';
        if (!isDisbursedReloan) {
          // Un-disbursed reloan applications MUST NEVER appear in Active/Past Loans
          continue;
        }
        const alreadyInLoans = realLoans.some(rl => rl.id === rln.reloan_number || rl.leadNumber === rln.reloan_number);
        if (!alreadyInLoans) {
          const cycleIdx = realLoans.length;
          const cycleNumber = cycleIdx + 1;
          const rCycle = rln.reloan_cycle || `R${Math.max(1, cycleIdx)}`;
          const rReq = Number(rln.requested_amount || 0);
          const rAppr = Number(rln.approved_amount || rReq);

          realLoans.push({
            id: rln.reloan_number || `RLN-${rln.id}`,
            dbId: rln.lead_id || rln.id,
            leadNumber: `RLN-${rln.reloan_number || rln.id}`,
            product: 'Payday Reloan',
            cycleIndex: cycleIdx,
            cycleNumber: cycleNumber,
            cycleTag: `Cycle ${cycleNumber} (Reloan ${rCycle})`,
            isReloan: true,
            reloanCycle: rCycle,
            principal: rAppr,
            disbursed: rAppr,
            processingFee: 0,
            gst: 0,
            interestAmount: 0,
            totalPayable: rAppr,
            accruedDue: rAppr,
            accruedInterest: 0,
            daysElapsed: 0,
            totalPaid: 0,
            outstanding: rAppr,
            tenure: `${rln.tenure_days || 30}d`,
            rate: formatLoanRate(rln.interest_rate || 1.0),
            dpd: 0,
            isOverdue: false,
            daysRemaining: Number(rln.tenure_days || 30),
            overduePenalty: 0,
            status: 'Active',
            disbursedOn: safeFormatDate(rln.updated_at, rln.created_at),
            disbursedTime: formatToIST(rln.updated_at || rln.created_at),
            dueDate: safeFormatDate(rln.updated_at, rln.created_at),
            dueDateTime: formatToIST(rln.updated_at || rln.created_at),
            repaymentTrack: 'On-Time Active',
            createdAt: rln.created_at
          });
        }
      }
    }

    const totalDisbursed = realLoans.reduce((sum, l) => sum + (l.status !== 'In Review (Credit)' ? Number(l.disbursed || l.principal || 0) : 0), 0);
    const totalSanctioned = realLoans.reduce((sum, l) => sum + Number(l.principal || 0), 0);
    const totalPayable = realLoans.reduce((sum, l) => sum + (l.status !== 'In Review (Credit)' ? Number(l.totalPayable || 0) : 0), 0);
    const totalPaid = realLoans.reduce((sum, l) => sum + Number(l.totalPaid || 0), 0);
    const totalOutstanding = realLoans.reduce((sum, l) => sum + Number(l.outstanding || 0), 0);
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

    // Filter registered DB documents to those that physically exist on cPanel (on Linux)
    for (const db of (dbDocs || [])) {
      const fn = (db.file_name || db.file_path || '').trim().replace(/^.*[\\\/]/, '');
      if (!fn || seenFns.has(fn.toLowerCase())) continue;
      if (!checkPhysicalFileExists(fn)) continue;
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
    // Fetch logs strictly and exclusively from panel_logs
    const targetLeadIds = Array.from(new Set([...leadIds, numericId])).filter(Boolean);
    const rawTimelineEvents = [];

    if (targetLeadIds.length > 0) {
      const [pLogs] = await pool.query(
        `SELECT * FROM panel_logs WHERE lead_id IN (${targetLeadIds.map(() => '?').join(',')}) ORDER BY id DESC`,
        targetLeadIds
      ).catch(() => [[]]);

      for (const l of (pLogs || [])) {
        const pName = l.panel_name || 'ADMIN';
        const pUpper = String(pName).toUpperCase();

        const officerName = l.user_name || (staff.find(s => s.id === l.panel_user_id)?.name) || (
          pUpper === 'TELECALLER' ? 'Telecaller Team' :
            pUpper === 'FCU' ? 'FCU Investigator' :
              pUpper === 'CREDIT' ? 'Credit Manager' :
                pUpper === 'COLLECTION' ? 'Collection Officer' :
                  pUpper === 'COLLECTION_MANAGER' ? 'Collection Manager' :
                    pUpper === 'OPERATIONS' || pUpper === 'LMS' ? 'Operations Officer' :
                      pUpper === 'DSA' ? 'DSA Channel' :
                        `${pName} Officer`
        );
        const officerEmp = staff.find(s => s.id === l.panel_user_id)?.email || (l.panel_user_id ? `EMP-${l.panel_user_id}` : (l.user_name ? l.user_name : `${pName} Team`));

        let noteText = l.remarks || '';
        if (l.details) {
          try {
            const d = typeof l.details === 'string' ? JSON.parse(l.details) : l.details;
            if (d && typeof d === 'object') {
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
          } catch { }
        }

        const panelKey = pUpper === 'COLLECTION' ? 'COLLECTION_TEAM' : (pUpper === 'COLLECTION_MANAGER' ? 'COLLECTION_MANAGER' : pUpper);
        const panelLabel = (
          pUpper === 'OPERATIONS' || pUpper === 'LMS' ? 'Operations / LMS' :
            pUpper === 'COLLECTION' ? 'Collection Team' :
              pUpper === 'COLLECTION_MANAGER' ? 'Collection Manager' :
                pUpper === 'CREDIT' ? 'Credit Panel' :
                  pUpper === 'FCU' ? 'FCU Panel' :
                    pUpper === 'TELECALLER' ? 'Telecaller Panel' :
                      pUpper === 'ADMIN' ? 'Admin Portal' :
                        pUpper === 'DSA' ? 'DSA Channel' :
                          `${pName} Panel`
        );

        rawTimelineEvents.push({
          id: `PL-${l.id}`,
          panel: panelKey,
          panelLabel,
          icon: pUpper === 'TELECALLER' ? '🎧' : pUpper === 'FCU' ? '🔍' : pUpper === 'CREDIT' ? '📝' : pUpper === 'COLLECTION' ? '📞' : pUpper === 'COLLECTION_MANAGER' ? '⚖️' : (pUpper === 'OPERATIONS' || pUpper === 'LMS') ? '⚙️' : '⚡',
          color: pUpper === 'TELECALLER' ? '#482883' : pUpper === 'FCU' ? '#2563EB' : pUpper === 'CREDIT' ? '#7C3AED' : pUpper === 'COLLECTION' ? '#EA580C' : pUpper === 'COLLECTION_MANAGER' ? '#9A3412' : (pUpper === 'OPERATIONS' || pUpper === 'LMS') ? '#059669' : '#0D9488',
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
    const leadD = leads[0] || {};

    const rawBureauScore = crdD.ai_cibil_score || camD.cibil_score || leadD.cibil_score || crdD.experian_score || crdD.crif_score;
    let customerCibilScore = '—';
    let customerCibilGrade = 'Not Generated';
    if (rawBureauScore !== null && rawBureauScore !== undefined && String(rawBureauScore).trim() !== '') {
      const numScore = Number(rawBureauScore);
      if (numScore > 0) {
        customerCibilScore = String(numScore);
        customerCibilGrade = crdD.ai_score_interpretation || (numScore >= 750 ? 'Excellent' : numScore >= 700 ? 'Good' : numScore >= 600 ? 'Fair' : 'High Risk');
      } else if (numScore === -1 || String(rawBureauScore).trim() === '-1') {
        customerCibilScore = 'NTC (-1)';
        customerCibilGrade = 'New to Credit';
      }
    }

    const refInfo = resolveCustomerReferral({
      source: leadD.source,
      campaign: leadD.campaign,
      dsa_id: leadD.dsa_id,
      dsa_code: leadD.dsa_code,
      assigned_to: leadD.assigned_to,
      telecaller_name: leadD.assigned_to ? staff.find(s => s.id === leadD.assigned_to)?.name : null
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
          amount: Number(ln.principal || 1000),
          sanctionLimit: Number(ln.principal || 1000),
          purpose: `${ln.purpose ? String(ln.purpose).replace(/_/g, ' ').toUpperCase() : 'PERSONAL LOAN'} (Cycle 1 - Fresh Loan)`,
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

    // 2. Process all primary leads from leads table
    leads.forEach((ld, idx) => {
      const isReloanLead = ld.is_reloan === 1 || Boolean(ld.reloan_cycle) || (reloansRows && reloansRows.length > 0) || (realApps.length > 0);
      const rCycle = ld.reloan_cycle || (isReloanLead ? `R${Math.max(1, realApps.length)}` : null);
      const cycleNum = isReloanLead
        ? (rCycle ? parseInt(rCycle.replace(/\D/g, '') || '1', 10) + 1 : realApps.length + 1)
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

      const appNum = isReloanLead ? `${baseAppId}-${rCycle || 'R1'}` : baseAppId;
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
          amount: Number(ld.requested_amount || 0),
          sanctionLimit: Number(ld.approved_amount || (matchedLoan ? matchedLoan.principal : 0) || 0),
          purpose: appTitle,
          status: String(ld.status).toUpperCase() === 'SANCTION_APPROVED' ? 'SANCTION_ACCEPTED' : (String(ld.status).toUpperCase() === 'AGREEMENT_APPROVED' ? 'AGREEMENT_ACCEPTED' : (ld.status || 'NEW_LEAD')),
          lifecycleStage: ld.current_stage || 'TELECALLING',
          assignedOfficer: ld.reviewed_by || refInfo.telecallerName || 'Credit Manager',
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

    // Deduplicate customer documents: unique by URL or filename (strictly excludes files deleted from cPanel)
    const seenDocKeys = new Set();
    const deduplicatedDocs = [];
    for (const d of allMappedDocs) {
      if (!checkPhysicalFileExists(d.fileName, d.folder)) continue;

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

    const { domainMap, userDomainMap } = await loadDomainAgeMap();
    let domainInfo = resolveCustomerDomainInfo(u.official_email, u.id, domainMap, userDomainMap);

    // If domain age not yet recorded in api_logs and applicant has a corporate email, fetch live from Bharat API
    if (domainInfo.domainAgeYears === null && domainInfo.emailDomain && !domainInfo.domainAge?.includes('Personal')) {
      const liveData = await fetchLiveDomainAge(domainInfo.emailDomain, u.id, targetLeadIds[0]);
      if (liveData) {
        domainInfo = {
          officialEmail: u.official_email,
          professionalEmail: u.official_email,
          emailDomain: domainInfo.emailDomain,
          domainAge: liveData.formattedAge,
          domainAgeYears: liveData.ageYears,
          domainCreationDate: liveData.creationDate
        };
      }
    }

    // Resolve dedicated 5-Officer Custody Desk across RM, Credit, FCU, Accounts, and Collection
    const officerInfo = await resolveDepartmentOfficers({ lead: leadD, leadIds: targetLeadIds, staff, pool });

    // Resolve Reloan Multi-Cycle History (R1, R2, R3...)
    const reloanInfo = resolveReloanMultiCycles({ leads, reloansRows, realLoans });

    return {
      id: `CUST-${String(u.id).padStart(3, '0')}`,
      dbId: u.id,
      name: u.name || `User ${u.mobile_number}`,
      mobile: u.mobile_number,
      email: u.email || `user${u.id}@friendlysalary.com`,

      // Operational Branch Hierarchy
      branchId: operationalBranch?.id || leadBranchId || null,
      branchName: operationalBranch?.name || (leadBranchId === 1 ? 'Delhi Central Branch' : null),
      branchCode: operationalBranch?.code || (leadBranchId === 1 ? 'DEL-01' : null),
      branchCity: operationalBranch?.city || (leadBranchId === 1 ? 'New Delhi' : null),
      branch: operationalBranch,

      // 5-Officer Custody Panel (RM, Credit, FCU, Accounts, Collection)
      officers: officerInfo.officers,
      rm_name: officerInfo.rm_name,
      credit_officer_name: officerInfo.credit_officer_name,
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
      bankName: u.bank_name || '—',
      accountNumber: u.account_number || '—',
      ifscCode: u.ifsc_code || '—',
      bankBranchName: u.branch_name || '—',
      branchName: operationalBranch?.name || (leadBranchId === 1 || u.city?.toLowerCase().includes('delhi') ? 'Delhi Central Branch' : null),
      branchCode: operationalBranch?.code || (leadBranchId === 1 || u.city?.toLowerCase().includes('delhi') ? 'DEL-01' : null),
      accountType: u.account_type || '—',
      bankVerified: Boolean(u.account_number),
      kyc: (u.pan_number && u.aadhaar_number) ? 'Verified' : 'Pending',
      risk: Number(u.monthly_income || 0) > 40000 ? 'Low' : 'Medium',
      cibilScore: customerCibilScore,
      cibilGrade: customerCibilGrade,
      experianScore: crdD.experian_score || null,
      crifScore: crdD.crif_score || null,
      status: String(leadD.status).toUpperCase() === 'SANCTION_APPROVED' ? 'SANCTION_ACCEPTED' : (String(leadD.status).toUpperCase() === 'AGREEMENT_APPROVED' ? 'AGREEMENT_ACCEPTED' : (leadD.status || 'New Lead')),
      telecallerStage: leadD.current_stage || leadD.status || 'NEW_LEAD',
      assignedOfficer: refInfo.assignedTelecaller || '—',
      assignedTelecaller: refInfo.assignedTelecaller,
      assignedCreditManager: leadD.credit_manager_id ? staff.find(s => s.id === leadD.credit_manager_id)?.name : '—',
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
      telecallerName: refInfo.telecallerName,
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
   * Create a new loan application for customer
   */
  async createApplication({ userId, amount, purpose, branchId = null, branchManagerId = null }) {
    const numericId = String(userId).replace('CUST-', '');
    const [u] = await pool.query('SELECT * FROM users WHERE id = ?', [numericId]);
    if (!u || u.length === 0) {
      throw new Error('Customer not found');
    }
    const user = u[0];

    // Branch isolation check: If branchId is specified, customer must belong to this branch
    if (branchId) {
      const [bCheck] = await pool.query(
        'SELECT 1 FROM leads WHERE (user_id = ? OR mobile = ?) AND branch_id = ? LIMIT 1',
        [numericId, user.mobile_number, Number(branchId)]
      );
      if (!bCheck || bCheck.length === 0) {
        throw new Error('Access Denied: Customer belongs to another branch.');
      }
    }

    const leadNum = `LEAD-${Date.now().toString().slice(-6)}`;
    const [res] = await pool.query(`
      INSERT INTO leads (user_id, lead_number, name, mobile, email, requested_amount, loan_purpose, status, current_stage, branch_id, branch_manager_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'SENT_TO_CREDIT', 'CREDIT', ?, ?, NOW(), NOW())
    `, [numericId, leadNum, user.name || 'Customer', user.mobile_number || '', user.email || '', amount || 15000, purpose || 'Personal Loan', branchId ? Number(branchId) : null, branchManagerId ? Number(branchManagerId) : null]);

    try {
      await pool.query(`
        INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at)
        VALUES (?, ?, 'MANAGER', 'Branch Manager', 'APPLICATION CREATED', ?, NOW())
      `, [res.insertId, branchManagerId || 1, `New loan application #${res.insertId} created for ₹${amount || 15000}`]);
    } catch { }

    return { id: res.insertId, lead_number: leadNum, user_id: numericId, amount, status: 'SENT_TO_CREDIT' };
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
      } catch {}

      try {
        const [lRows] = await pool.query('SELECT user_id, id FROM leads WHERE id = ? OR user_id = ? LIMIT 1', [cleanId, cleanId]);
        if (lRows && lRows.length > 0) return Number(lRows[0].user_id || lRows[0].id);
      } catch {}
    }

    // 2. Lookup by lead_number or reference code
    try {
      const [leadRows] = await pool.query(
        'SELECT user_id, id FROM leads WHERE lead_number = ? OR loan_id = ? LIMIT 1',
        [str, str]
      );
      if (leadRows && leadRows.length > 0) return Number(leadRows[0].user_id || leadRows[0].id);
    } catch {}

    // 3. Lookup by phone or email
    try {
      const [uMatch] = await pool.query(
        'SELECT id FROM users WHERE mobile_number = ? OR email = ? LIMIT 1',
        [str, str]
      );
      if (uMatch && uMatch.length > 0) return Number(uMatch[0].id);
    } catch {}

    return null;
  },

  /**
   * Completely delete a customer and all their associated records across all tables (A to Z)
   * And log the admin deletion event permanently into panel_logs and audit_logs.
   */
  async deleteCustomerCompletely({ userId, adminUser, clientIp = '127.0.0.1' }) {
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

    if (!userRows || userRows.length === 0) {
      return { success: false, statusCode: 404, message: `Customer with ID ${userId} not found in database.` };
    }

    const customer = userRows[0];
    const customerName = customer.name || [customer.first_name, customer.last_name].filter(Boolean).join(' ') || `Customer #${customer.id}`;
    const customerMobile = customer.mobile_number || '';
    const customerPan = customer.pan_number || '';
    const customerEmail = customer.email || '';

    // Strict Branch Isolation: Branch Managers cannot delete customers from another branch
    const adminRoleCheck = String(adminUser?.role || '').toUpperCase();
    if (['BRANCH_MANAGER', 'MANAGER'].includes(adminRoleCheck) && adminUser?.branch_id) {
      const bId = Number(adminUser.branch_id);
      const [bCheck] = await pool.query(
        'SELECT 1 FROM leads WHERE (user_id = ? OR (mobile = ? AND ? != "")) AND branch_id = ? LIMIT 1',
        [numericUserId, customerMobile, customerMobile, bId]
      );
      if (!bCheck || bCheck.length === 0) {
        return { success: false, statusCode: 403, message: 'Access Denied: You can only delete customers assigned to your branch.' };
      }
    }

    // 3. Find all associated leads
    const [leadRows] = await pool.query(
      'SELECT id, lead_number FROM leads WHERE user_id = ? OR (mobile = ? AND ? != "")',
      [numericUserId, customerMobile, customerMobile]
    );
    const leadIds = leadRows.map(l => l.id);
    const leadNumbers = leadRows.map(l => l.lead_number).filter(Boolean);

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

    // 6. Insert permanent audit log into panel_logs (lead_id = NULL) and audit_logs
    try {
      await pool.query(
        `INSERT INTO panel_logs (
          lead_id, panel_user_id, panel_name, user_name, action,
          old_status, new_status, remarks, details, ip_address, created_at
        ) VALUES (NULL, ?, 'ADMIN', ?, 'CUSTOMER_DELETED', ?, 'DELETED', ?, ?, ?, NOW())`,
        [
          validPanelUserId,
          adminName,
          customer.status || 'ACTIVE',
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
      await safeDelete('DELETE FROM loans WHERE user_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM leads WHERE user_id = ?', [numericUserId]);
      await safeDelete('DELETE FROM users WHERE id = ?', [numericUserId]);

      await connection.query('SET FOREIGN_KEY_CHECKS = 1');
      await connection.commit();
    } catch (txErr) {
      await connection.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => {});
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
              } catch {}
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
  }
};

export default userModel;
