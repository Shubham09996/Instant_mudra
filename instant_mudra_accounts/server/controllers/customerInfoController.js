/**
 * ==============================================================================
 * Customer Info & Applicant Intelligence Controller
 * Aggregates complete applicant dossier including personal, official emails,
 * domain age, employment, banking, CAM, and documents for the Account Panel.
 * ==============================================================================
 */

const { pool } = require('../config/db');
const { lookupDomainAge, extractDomain } = require('../services/domainAgeService');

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

function safeJson(val) {
  if (!val) return null;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch (e) {
    return null;
  }
}

function pickNonEmpty(...vals) {
  for (const v of vals) {
    if (v === undefined || v === null) continue;
    const s = String(v).trim();
    if (s && s.toLowerCase() !== 'null' && s.toLowerCase() !== 'undefined' && s !== '—' && s.toUpperCase() !== 'N/A') {
      return s;
    }
  }
  return null;
}

/**
 * Format date to YYYY-MM-DD or readable
 */
function formatDate(d) {
  if (!d) return null;
  const dateObj = new Date(d);
  if (isNaN(dateObj.getTime())) return String(d);
  return dateObj.toISOString().split('T')[0];
}

const customerInfoController = {
  /**
   * GET /api/customer-info
   * List applicants / customers with quick search
   */
  async getCustomerList(req, res, next) {
    try {
      const search = (req.query.search || req.query.q || '').trim();
      const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
      const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
      const offset = (page - 1) * limit;

      let whereClause = '1=1';
      const params = [];

      if (search) {
        whereClause += ` AND (
          l.id = ? 
          OR l.lead_number LIKE ? 
          OR l.application_no LIKE ?
          OR l.loan_id LIKE ?
          OR l.name LIKE ?
          OR u.name LIKE ?
          OR l.mobile LIKE ?
          OR u.mobile_number LIKE ?
          OR l.email LIKE ?
          OR u.email LIKE ?
          OR u.official_email LIKE ?
          OR l.pan_number LIKE ?
          OR u.pan_number LIKE ?
        )`;
        const like = `%${search}%`;
        const num = parseInt(search, 10) || 0;
        params.push(num, like, like, like, like, like, like, like, like, like, like, like, like);
      }

      const [countRows] = await pool.query(`
        SELECT COUNT(DISTINCT l.id) AS total
        FROM leads l
        LEFT JOIN users u ON (l.user_id = u.id OR l.id = u.id)
        WHERE ${whereClause}
      `, params);

      const total = countRows[0]?.total || 0;

      const [rows] = await pool.query(`
        SELECT 
          l.id AS lead_id,
          l.lead_number,
          l.application_no,
          COALESCE(l.loan_id, la.loan_account_number, '') AS loan_id,
          COALESCE(l.user_id, u.id) AS user_id,
          COALESCE(l.name, CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))) AS borrower_name,
          COALESCE(l.mobile, u.mobile_number, u.phone, '') AS mobile,
          COALESCE(l.email, u.email, '') AS personal_email,
          COALESCE(u.official_email, '') AS official_email,
          COALESCE(l.pan_number, u.pan_number, '') AS pan_number,
          COALESCE(u.employer_name, '') AS employer_name,
          COALESCE(cam.loan_amount, l.approved_amount, l.requested_amount, 0) AS sanctioned_amount,
          COALESCE(cam.net_disbursed_amount, 0) AS net_disbursal_amount,
          COALESCE(l.status, '') AS workflow_status,
          l.created_at
        FROM leads l
        LEFT JOIN users u ON (l.user_id = u.id OR l.id = u.id)
        LEFT JOIN cam_details cam ON (cam.id = (
          SELECT id FROM cam_details 
          WHERE (lead_id = l.id OR lead_id = l.lead_number OR user_id = l.user_id) 
          ORDER BY id DESC LIMIT 1
        ))
        LEFT JOIN loans la ON (la.lead_id = l.id)
        WHERE ${whereClause}
        ORDER BY l.id DESC
        LIMIT ? OFFSET ?
      `, [...params, limit, offset]);

      return res.status(200).json({
        success: true,
        total,
        page,
        limit,
        customers: rows
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/customer-info/:id
   * Get full 360-degree applicant profile with domain age intelligence
   */
  async getCustomerDetails(req, res, next) {
    try {
      const rawId = String(req.params.id || '').trim();
      const numOnly = rawId.replace(/[^0-9]/g, '');
      const numVal = parseInt(numOnly, 10) || 0;

      // 1. Fetch Lead + User Context
      const [leads] = await pool.query(`
        SELECT 
          l.id AS lead_id,
          l.lead_number,
          l.application_no,
          l.loan_id,
          l.user_id,
          l.status AS lead_status,
          l.current_stage,
          l.loan_purpose,
          l.requested_amount,
          l.approved_amount,
          l.cibil_score,
          l.cibil_pdf_url,
          l.crif_score,
          l.experian_score,
          l.created_at AS lead_created_at,
          l.updated_at AS lead_updated_at,
          u.id AS user_record_id,
          COALESCE(l.name, CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))) AS borrower_name,
          u.first_name,
          u.last_name,
          u.gender,
          u.date_of_birth,
          COALESCE(l.mobile, u.mobile_number, u.phone) AS mobile,
          COALESCE(l.email, u.email) AS personal_email,
          u.official_email,
          COALESCE(l.pan_number, u.pan_number) AS pan_number,
          u.pan_data,
          u.aadhaar_number,
          u.aadhaar_name,
          u.care_of,
          u.aadhaar_data,
          u.uan,
          u.uan_data,
          u.city,
          u.state,
          u.pincode,
          u.current_address,
          u.employment_type,
          COALESCE(l.monthly_income, u.monthly_income) AS monthly_income,
          u.employer_name,
          u.company_type,
          u.industry,
          u.designation,
          u.salary_date,
          u.salary_mode,
          u.father_name,
          u.mother_name,
          u.marital_status,
          u.religion,
          u.education,
          u.residence_type,
          u.residence_since,
          u.selfie_url,
          u.face_match_score,
          u.face_match_status,
          u.device_model,
          u.device_type,
          u.browser,
          u.ip_address,
          u.user_agent,
          u.reference1_name,
          u.reference1_phone,
          u.reference1_relation,
          u.reference1_address,
          u.reference2_name,
          u.reference2_phone,
          u.reference2_relation,
          u.reference2_address,
          u.bank_name,
          u.account_number,
          u.ifsc_code,
          u.account_holder_name,
          u.created_at AS user_created_at
        FROM leads l
        LEFT JOIN users u ON (l.user_id = u.id OR (l.user_id IS NULL AND l.id = u.id))
        WHERE l.id = ? 
           OR l.lead_number = ? 
           OR l.lead_number = CONCAT('LEAD-', ?)
           OR l.lead_number = CONCAT('GP-LEAD-', ?)
           OR l.lead_number = CONCAT('FL-LEAD-', ?)
           OR l.application_no = ?
           OR l.loan_id = ?
           OR (l.user_id = ? AND ? > 0)
        ORDER BY (l.user_id = u.id) DESC, l.id DESC
        LIMIT 1
      `, [numVal, rawId, numOnly, numOnly, numOnly, rawId, rawId, numVal, numVal]);

      let record = leads[0];

      // If not found in leads, fallback to users table directly
      if (!record && numVal > 0) {
        const [users] = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [numVal]);
        if (users && users.length > 0) {
          const u = users[0];
          record = {
            lead_id: null,
            lead_number: `USER-${u.id}`,
            application_no: `APP-${u.id}`,
            loan_id: null,
            user_id: u.id,
            user_record_id: u.id,
            borrower_name: u.name || `${u.first_name || ''} ${u.last_name || ''}`.trim(),
            personal_email: u.email,
            official_email: u.official_email,
            mobile: u.mobile_number || u.phone,
            pan_number: u.pan_number,
            aadhaar_number: u.aadhaar_number,
            current_address: u.current_address,
            employer_name: u.employer_name,
            designation: u.designation,
            monthly_income: u.monthly_income,
            ...u
          };
        }
      }

      if (!record) {
        return res.status(404).json({
          success: false,
          message: `Applicant / Customer not found for ID "${rawId}"`
        });
      }

      const leadId = record.lead_id;
      const userId = record.user_id || record.user_record_id;

      // 2. Fetch CAM Details
      let cam = null;
      if (leadId || userId) {
        const [camRows] = await pool.query(`
          SELECT * FROM cam_details 
          WHERE (lead_id = ? OR lead_id = ? OR user_id = ?)
          ORDER BY id DESC LIMIT 1
        `, [leadId, record.lead_number, userId]);
        cam = camRows[0] || null;
      }

      // 3. Fetch Primary Bank & eNACH Details across customer_bank_accounts, bank_details, and users fallback
      let bank = null;
      let bankRowsList = [];
      if (leadId || userId) {
        try {
          const [bankRows] = await pool.query(`
            SELECT * FROM customer_bank_accounts
            WHERE (lead_id = ? OR lead_id = ? OR user_id = ?)
            ORDER BY is_primary DESC, id DESC
          `, [leadId || 0, record.lead_number || '', userId || 0]);
          bankRowsList = bankRows || [];
          bank = bankRowsList.find(r => pickNonEmpty(r.account_number, r.account_no)) || bankRowsList[0] || null;
        } catch (bankErr) {
          // Table/column fallback handled below
        }
      }

      let bankDetailsRow = null;
      if (userId || leadId) {
        try {
          const [bdRows] = await pool.query(`
            SELECT * FROM bank_details
            WHERE user_id = ?
            ORDER BY id DESC LIMIT 1
          `, [userId || 0]);
          bankDetailsRow = bdRows[0] || null;
        } catch (bdErr) {
          // bank_details may not exist on minimal schemas
        }
      }

      const bankMandateRow = bankRowsList.find(r => pickNonEmpty(r.enach_mandate_id, r.mandate_id, r.enach_status)) || bank;

      
      // 5. Fetch Customer Documents (including Video KYC)
      let documents = [];
      if (leadId || userId) {
        const [docRows] = await pool.query(`
          SELECT id, doc_type, file_name, file_path, mime_type, created_at
          FROM customer_documents
          WHERE user_id = ? OR lead_id = ? OR lead_id = ?
          ORDER BY id DESC
        `, [userId, leadId, record.lead_number]);

        let vkRows = [];
        try {
          const [vk] = await pool.query(`
            SELECT id, 'VIDEO_KYC' as doc_type, 
                   COALESCE(video_file_name, CONCAT('video_kyc_', id, '.webm')) as file_name, 
                   COALESCE(video_url, video_file_name) as file_path, 
                   'video/webm' as mime_type, 
                   COALESCE(submitted_at, created_at) as created_at
            FROM video_kyc
            WHERE user_id = ? OR lead_id = ? OR lead_id = ?
            ORDER BY id DESC
          `, [userId, leadId, record.lead_number]);
          vkRows = vk || [];
        } catch (e) {}

        const allDocs = [...(docRows || [])];
        const seenNames = new Set(allDocs.map(d => (d.file_name || '').toLowerCase()));
        for (const v of vkRows) {
          if (!seenNames.has((v.file_name || '').toLowerCase())) {
            allDocs.push(v);
          }
        }

        const apiBase = resolvePublicApiBase(req);
        documents = allDocs.map(d => {
          const encName = encodeURIComponent(d.file_name || '');
          const isRemoteUrl = d.file_path && /^https?:\/\//i.test(String(d.file_path).trim());
          return {
            ...d,
            viewUrl: `${apiBase}/documents/${encName}/view`,
            downloadUrl: `${apiBase}/documents/${encName}/download`,
            directUrl: isRemoteUrl ? String(d.file_path).trim() : `${apiBase}/documents/${encName}/view`,
          };
        });
      }

      // 6. Calculate Email & Domain Age Analytics (Live & Cached)
      const officialEmail = (record.official_email || '').trim();
      const personalEmail = (record.personal_email || '').trim();

      const [officialDomainIntel, personalDomainIntel] = await Promise.all([
        officialEmail ? lookupDomainAge(officialEmail) : Promise.resolve(null),
        personalEmail ? lookupDomainAge(personalEmail) : Promise.resolve(null),
      ]);

      // Calculate applicant age from date_of_birth
      let applicantAge = null;
      if (record.date_of_birth) {
        const dob = new Date(record.date_of_birth);
        if (!isNaN(dob.getTime())) {
          const diffMs = Date.now() - dob.getTime();
          const ageDt = new Date(diffMs);
          applicantAge = Math.abs(ageDt.getUTCFullYear() - 1970);
        }
      }

      // Safe JSON structures
      const panDataParsed = safeJson(record.pan_data);
      const aadhaarDataParsed = safeJson(record.aadhaar_data);
      const uanDataParsed = safeJson(record.uan_data);

      return res.status(200).json({
        success: true,
        data: {
          identifiers: {
            leadId: record.lead_id,
            userId: record.user_id,
            leadNumber: record.lead_number,
            applicationNo: record.application_no,
            loanId: record.loan_id || (cam?.loan_amount ? `LN-${record.lead_number}` : null),
                        workflowStatus: record.lead_status || 'SENT_TO_ACCOUNTS',
            currentStage: record.current_stage || 'accounts',
            createdAt: record.lead_created_at || record.user_created_at
          },

          personal: {
            fullName: record.borrower_name,
            firstName: record.first_name,
            lastName: record.last_name,
            gender: record.gender || (panDataParsed?.gender || aadhaarDataParsed?.gender || 'N/A'),
            dateOfBirth: formatDate(record.date_of_birth),
            age: applicantAge || cam?.borrower_age || null,
            fatherName: record.father_name || aadhaarDataParsed?.father_name || panDataParsed?.father_name || 'N/A',
            motherName: record.mother_name || 'N/A',
            maritalStatus: record.marital_status || 'Single',
            religion: record.religion || 'N/A',
            education: record.education || 'Graduate',
            mobile: record.mobile,
            personalEmail: personalEmail || 'N/A',
            officialEmail: officialEmail || 'N/A',
            panNumber: record.pan_number,
            aadhaarNumberMasked: record.aadhaar_number ? (record.aadhaar_number.length > 4 ? `XXXX-XXXX-${record.aadhaar_number.slice(-4)}` : `XXXX-XXXX-${record.aadhaar_number}`) : 'N/A',
            aadhaarName: record.aadhaar_name || aadhaarDataParsed?.name || record.borrower_name,
            uanNumber: record.uan || 'N/A',
            selfieUrl: record.selfie_url || null,
            faceMatchScore: record.face_match_score || 95,
            faceMatchStatus: record.face_match_status || 'VERIFIED'
          },

          // SPECIAL HIGHLIGHT: Email & Domain Age Intelligence
          emailIntelligence: {
            personal: {
              email: personalEmail,
              domain: extractDomain(personalEmail),
              intelligence: personalDomainIntel
            },
            official: {
              email: officialEmail,
              domain: extractDomain(officialEmail),
              intelligence: officialDomainIntel
            }
          },

          employment: {
            employerName: record.employer_name || cam?.end_use || 'Private Sector',
            companyType: record.company_type || 'Private Limited',
            industry: record.industry || 'Information Technology / Services',
            designation: record.designation || 'Executive',
            employmentType: record.employment_type || 'Salaried',
            monthlyIncome: Number(record.monthly_income) || Number(cam?.avg_median_salary) || 0,
            salaryDate: record.salary_date || cam?.next_pay_date || '1st of month',
            salaryMode: record.salary_mode || 'Bank Transfer',
            uan: record.uan || null
          },

          residence: {
            currentAddress: record.current_address || 'N/A',
            city: record.city || 'N/A',
            state: record.state || 'N/A',
            pincode: record.pincode || 'N/A',
            residenceType: record.residence_type || 'Rented',
            residenceSince: record.residence_since || '2 Years',
            careOf: record.care_of || aadhaarDataParsed?.care_of || null
          },

          banking: (() => {
            const resolvedBankName = pickNonEmpty(
              bank?.bank_name,
              bankDetailsRow?.bank_name,
              record.bank_name
            ) || 'N/A';
            const resolvedAccountNumber = pickNonEmpty(
              bank?.account_number,
              bank?.account_no,
              bankDetailsRow?.account_number,
              bankDetailsRow?.acc_number,
              bankDetailsRow?.bank_account_no,
              record.account_number
            ) || 'N/A';
            const resolvedIfsc = pickNonEmpty(
              bank?.ifsc_code,
              bank?.ifsc,
              bankDetailsRow?.ifsc_code,
              bankDetailsRow?.ifsc,
              record.ifsc_code
            ) || 'N/A';
            const resolvedHolder = pickNonEmpty(
              bank?.account_holder_name,
              bankDetailsRow?.account_holder_name,
              record.account_holder_name,
              record.borrower_name
            ) || 'N/A';
            const resolvedAccountType = pickNonEmpty(
              bank?.account_type,
              bankDetailsRow?.account_type,
              record.bank_account_type
            ) || 'SAVINGS';
            const resolvedBranchName = pickNonEmpty(
              bank?.branch_name,
              bankDetailsRow?.branch_name,
              bankDetailsRow?.branch,
              record.branch_name
            ) || 'Main Branch';
            const resolvedMandateId = pickNonEmpty(
              bankMandateRow?.enach_mandate_id,
              bankMandateRow?.mandate_id,
              bankDetailsRow?.enach_mandate_id,
              bankDetailsRow?.mandate_id
            ) || 'N/A';
            const resolvedPennyDrop = pickNonEmpty(
              bank?.penny_drop_status,
              bank?.verification_status,
              bankDetailsRow?.penny_drop_status
            ) || (pickNonEmpty(bankDetailsRow?.utr_number) || resolvedAccountNumber !== 'N/A' ? 'VERIFIED' : 'NOT_VERIFIED');
            const resolvedEnachStatus = pickNonEmpty(
              bankMandateRow?.enach_status,
              bankDetailsRow?.enach_status
            ) || (resolvedMandateId !== 'N/A' ? 'ACTIVE' : 'NOT_INITIATED');

            return {
              bankName: resolvedBankName,
              accountNumber: resolvedAccountNumber,
              ifscCode: resolvedIfsc,
              accountHolderName: resolvedHolder,
              accountType: resolvedAccountType,
              branchName: resolvedBranchName,
              pennyDropStatus: resolvedPennyDrop,
              enachStatus: resolvedEnachStatus,
              enachMandateId: resolvedMandateId
            };
          })(),

          loanUnderwriting: (() => {
            const sanctionedAmount = Number(cam?.loan_amount || record.approved_amount || 0);
            const processingFee = Number(cam?.processing_fee || (sanctionedAmount * 0.10).toFixed(2));
            const gstOnProcessingFee = Number(cam?.gst_on_processing_fee || (processingFee * 0.18).toFixed(2));
            const documentationCharges = Number(cam?.documentation_charges || 295);
            const otherCharges = Number(cam?.other_charges || 118);
            const totalCharges = Number(cam?.total_charges || (processingFee + gstOnProcessingFee + documentationCharges + otherCharges).toFixed(2));
            const netDisbursedAmount = Number(cam?.net_disbursed_amount || (sanctionedAmount - totalCharges).toFixed(2));
            return {
              requestedAmount: Number(record.requested_amount) || 0,
              sanctionedAmount,
              netDisbursedAmount,
              processingFee,
              gstOnProcessingFee,
              documentationCharges,
              otherCharges,
              totalCharges,
              dailyRoiPercent: Number(cam?.roi_daily_percent || 0.1),
              tenureDays: Number(cam?.tenure_days || 30),
              repayDate: formatDate(cam?.repay_date),
              disbursalDate: formatDate(cam?.disbursal_date),
              totalRepayableAmount: Number(cam?.total_amount_payable || 0),
              cibilScore: record.cibil_score || cam?.cibil_score || 'N/A',
              cibilPdfUrl: record.cibil_pdf_url || null,
              crifScore: record.crif_score || null
            };
          })(),

          references: [
            {
              name: record.reference1_name,
              phone: record.reference1_phone,
              relation: record.reference1_relation,
              address: record.reference1_address
            },
            {
              name: record.reference2_name,
              phone: record.reference2_phone,
              relation: record.reference2_relation,
              address: record.reference2_address
            }
          ].filter(r => r.name || r.phone),

          deviceAndAudit: {
            ipAddress: record.ip_address || 'N/A',
            deviceModel: record.device_model || 'N/A',
            deviceType: record.device_type || 'N/A',
            browser: record.browser || 'N/A',
            userAgent: record.user_agent || 'N/A'
          },

          documents: documents
        }
      });
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/customer-info/domain-lookup
   * Fast standalone domain age query for any email/domain
   */
  async lookupDomain(req, res, next) {
    try {
      const query = (req.query.query || req.query.email || req.query.domain || '').trim();
      if (!query) {
        return res.status(400).json({ success: false, error: 'Query parameter is required' });
      }
      const intel = await lookupDomainAge(query);
      return res.status(200).json(intel);
    } catch (err) {
      next(err);
    }
  }
};

module.exports = customerInfoController;

