import pool from '../config/db.js';
import { safeFormatDate, formatToIST, parseSafeDate, IST_TIMEZONE } from '../utils/dateHelper.js';
import { TC_ROLE_SQL } from '../utils/officerRoleHelper.js';

function toISTDateKey(val) {
  if (!val) return null;
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
    return val.trim();
  }
  const d = parseSafeDate(val);
  if (!d || isNaN(d.getTime())) return null;
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: IST_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(d);
  } catch {
    return null;
  }
}

function parseRejectionReasons(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
      return [String(parsed)];
    } catch {
      return [raw];
    }
  }
  return [String(raw)];
}

function extractBreReasons(data) {
  const reasons = [];

  // 1. Age Rule
  if (data.date_of_birth || data.dob) {
    const birthDate = new Date(data.date_of_birth || data.dob);
    if (!isNaN(birthDate.getTime())) {
      const ageDiff = Date.now() - birthDate.getTime();
      const ageDate = new Date(ageDiff);
      const age = Math.abs(ageDate.getUTCFullYear() - 1970);
      if (age < 21) {
        reasons.push(`Underage Applicant (${age} yrs, Min: 21)`);
      } else if (age > 58) {
        reasons.push(`Overage Applicant (${age} yrs, Max: 58)`);
      }
    }
  }

  // 2. PAN Verification Rule
  if (!data.pan_number && !data.pan) {
    reasons.push('PAN Card Not Provided');
  }

  // 3. Aadhaar Verification Rule
  if (!data.aadhaar_number && !data.aadhaar) {
    reasons.push('Aadhaar / Digilocker Verification Pending');
  }

  // 4. Monthly Income Threshold Rule
  const income = Number(data.monthly_income || data.lead_income || 0);
  if (income > 0 && income < 25000) {
    reasons.push(`Salary < ₹25,000 (₹${income.toLocaleString('en-IN')}/mo)`);
  }

  // 5. CIBIL Score
  const cibil = Number(data.cibil_score || 0);
  if (cibil > 0 && cibil < 650) {
    reasons.push(`Low CIBIL Score (${cibil}, Min: 650)`);
  }

  if (reasons.length === 0) {
    reasons.push('Bureau Risk Score & Underwriting Eligibility Policy');
  }

  return reasons;
}

export const rejectedLoanModel = {
  /**
   * Get staff members directory from panel_users
   */
  async getStaffData() {
    const staffById = new Map();
    const staffByName = new Map();
    const staffByPanel = {
      telecaller: [],
      fcu: [],
      field: [],
      credit: [],
      accountant: [],
      collection: [],
      dsa: [],
      admin: []
    };

    try {
      const [staff] = await pool.query('SELECT id, name, email, phone, role FROM panel_users WHERE status = "ACTIVE" OR status = "1"');
      staff.forEach(s => {
        const role = String(s.role || '').toUpperCase();
        let panel = 'admin';
        let panelName = 'Master Administration';
        let displayRole = s.role ? String(s.role).replace(/_/g, ' ') : 'Operations Officer';

        if (role.includes('TELECALLER') || role.includes('CALLER') || role.includes('TC')) {
          panel = 'telecaller';
          panelName = 'Telecaller Unit';
          displayRole = 'Telecalling Officer';
        } else if (role.includes('FCU') || role.includes('FRAUD') || role.includes('VERIF')) {
          panel = 'fcu';
          panelName = 'FCU Verification';
          displayRole = 'FCU Risk Officer';
        } else if (role.includes('CREDIT') || role.includes('UNDERWRIT')) {
          panel = 'credit';
          panelName = 'Credit Review';
          displayRole = 'Credit Underwriter';
        } else if (role.includes('COLLECTION') || role.includes('CLN') || role.includes('RECOVERY')) {
          panel = 'collection';
          panelName = 'Collection Unit';
          displayRole = role.includes('MANAG') ? 'Collection Manager' : 'Recovery Officer';
        } else if (role.includes('DSA') || role.includes('AGENT') || role.includes('PARTNER')) {
          panel = 'dsa';
          panelName = 'DSA Channel';
          displayRole = 'DSA Partner';
        } else if (role.includes('ACCOUNT') || role.includes('OPS') || role.includes('OPERATIONS') || role.includes('DISBURS')) {
          panel = 'accountant';
          panelName = 'Accounts & Operations';
          displayRole = 'Accounts Officer';
        } else if (role.includes('FIELD')) {
          panel = 'field';
          panelName = 'Field Operations';
          displayRole = 'Field Officer';
        } else if (role.includes('ADMIN')) {
          panel = 'admin';
          panelName = 'Master Administration';
          displayRole = 'Super Admin';
        }

        const item = {
          id: `EMP-${s.id}`,
          dbId: s.id,
          name: s.name || `Staff #${s.id}`,
          email: s.email || '—',
          phone: s.phone || '—',
          panel,
          panelName,
          role: displayRole
        };

        staffById.set(String(s.id), item);
        if (s.name) {
          staffByName.set(s.name.trim().toLowerCase(), item);
        }
        if (staffByPanel[panel]) {
          staffByPanel[panel].push(item);
        }
      });
    } catch (err) {
      console.warn('[Staff Lookup Error]:', err.message);
    }

    return { staffById, staffByName, staffByPanel };
  },

  /**
   * Resolve dynamic panel and employee attribution
   */
  resolveAttribution(lead, latestLog, staffById, staffByName) {
    const logPanel = (latestLog?.panel_name || '').toLowerCase();
    const leadStage = (lead.current_stage || '').toLowerCase();
    const leadStatus = (lead.status || '').toLowerCase();
    const rejectedByStr = (lead.rejected_by || '').trim();

    const hasOfficer = Boolean(
      lead.assigned_to || 
      lead.credit_manager_id || 
      lead.credit_assigned_to || 
      lead.reviewed_by || 
      latestLog?.panel_user_id || 
      (rejectedByStr && !rejectedByStr.toLowerCase().includes('system') && !rejectedByStr.toLowerCase().includes('bre'))
    );

    const isSystemExplicit = (rejectedByStr && (rejectedByStr.toLowerCase().includes('system') || rejectedByStr.toLowerCase().includes('bre'))) ||
                             (leadStatus.includes('system') || leadStatus.includes('auto_reject')) ||
                             (!hasOfficer && !latestLog?.panel_name);

    let panelKey = 'system';
    let panelName = 'Business Rule Engine (BRE)';
    let employeeName = 'BRE Auto Rule Engine';
    let employeeRole = 'Automated System';
    let employeeEmail = 'system@friendlysalary.com';
    let employeePhone = '—';
    let employeeId = 'SYS-BRE-001';
    let rejectionCategory = 'SYSTEM';

    if (!isSystemExplicit) {
      // 1. Determine Panel Key (Telecaller -> Credit -> Sanction -> Accounts -> Collection)
      if (logPanel === 'telecaller' || leadStage === 'telecaller' || leadStatus.includes('telecaller') || (lead.assigned_to && !leadStage.includes('credit') && !leadStage.includes('sanction') && !leadStage.includes('fcu') && !logPanel.includes('credit') && !logPanel.includes('sanction') && !logPanel.includes('fcu'))) {
        panelKey = 'telecaller';
        panelName = 'Telecaller Unit';
      } else if (logPanel === 'sanction' || leadStage === 'sanction' || leadStatus.includes('sanction')) {
        panelKey = 'sanction';
        panelName = 'Sanction Team';
      } else if (logPanel === 'credit' || logPanel === 'fcu' || logPanel === 'field' || leadStage === 'credit' || leadStage === 'fcu' || leadStage === 'field' || (lead.credit_manager_id || lead.credit_assigned_to) || leadStatus.includes('credit') || leadStatus.includes('fcu')) {
        panelKey = 'credit';
        panelName = 'Credit Review';
      } else if (logPanel === 'accountant' || logPanel === 'operations' || leadStage === 'accountant' || leadStage === 'operations') {
        panelKey = 'accountant';
        panelName = 'Accounts & Operations';
      } else if (logPanel === 'collection' || leadStage === 'collection') {
        panelKey = 'collection';
        panelName = 'Collection Unit';
      } else if (logPanel === 'dsa' || leadStage === 'dsa') {
        panelKey = 'dsa';
        panelName = 'DSA Channel';
      } else if (logPanel === 'admin' || leadStage === 'admin' || rejectedByStr.toLowerCase().includes('admin')) {
        panelKey = 'admin';
        panelName = 'Master Administration';
      } else if (lead.credit_manager_id || lead.credit_assigned_to) {
        panelKey = 'credit';
        panelName = 'Credit Review';
      } else if (lead.assigned_to) {
        panelKey = 'telecaller';
        panelName = 'Telecaller Unit';
      }

      if (panelKey !== 'system') {
        rejectionCategory = 'PANEL';
      }

      // 2. Determine Staff Member dynamically based on panelKey and actual actor
      if (panelKey === 'telecaller') {
        employeeRole = 'Telecalling Officer';
        let tcStaff = null;
        if (lead.assigned_to && staffById.has(String(lead.assigned_to))) {
          tcStaff = staffById.get(String(lead.assigned_to));
        } else if (latestLog?.panel_user_id && staffById.has(String(latestLog.panel_user_id))) {
          const userStaff = staffById.get(String(latestLog.panel_user_id));
          if (userStaff.panel === 'telecaller') tcStaff = userStaff;
        } else if (rejectedByStr && staffByName.has(rejectedByStr.toLowerCase())) {
          const namedStaff = staffByName.get(rejectedByStr.toLowerCase());
          if (namedStaff.panel === 'telecaller') tcStaff = namedStaff;
        }

        if (tcStaff) {
          employeeName = tcStaff.name;
          employeeRole = tcStaff.role;
          employeeEmail = tcStaff.email;
          employeePhone = tcStaff.phone;
          employeeId = tcStaff.id;
        } else {
          employeeName = lead.telecaller_name || (rejectedByStr && !rejectedByStr.toLowerCase().includes('credit') ? rejectedByStr : 'Telecalling Officer');
          employeeEmail = `${employeeName.toLowerCase().replace(/\s+/g, '')}@friendlysalary.com`;
          employeePhone = '—';
          employeeId = `EMP-${lead.assigned_to || 'TC'}`;
        }
      } else if (panelKey === 'credit' || panelKey === 'sanction') {
        employeeRole = panelKey === 'sanction' ? 'Sanction Officer' : 'Credit Underwriter';
        let cmStaff = null;
        const cmId = panelKey === 'sanction'
          ? (lead.sanction_assigned_to || lead.sanction_manager_id)
          : (lead.credit_manager_id || lead.credit_assigned_to);
        if (cmId && staffById.has(String(cmId))) {
          cmStaff = staffById.get(String(cmId));
        } else if (latestLog?.panel_user_id && staffById.has(String(latestLog.panel_user_id))) {
          cmStaff = staffById.get(String(latestLog.panel_user_id));
        } else if (lead.reviewed_by && staffByName.has(lead.reviewed_by.toLowerCase())) {
          cmStaff = staffByName.get(lead.reviewed_by.toLowerCase());
        } else if (rejectedByStr && staffByName.has(rejectedByStr.toLowerCase())) {
          cmStaff = staffByName.get(rejectedByStr.toLowerCase());
        }

        if (cmStaff) {
          employeeName = cmStaff.name;
          employeeRole = cmStaff.role;
          employeeEmail = cmStaff.email;
          employeePhone = cmStaff.phone;
          employeeId = cmStaff.id;
        } else {
          employeeName = lead.reviewed_by || rejectedByStr || employeeRole;
          employeeEmail = `${employeeName.toLowerCase().replace(/\s+/g, '')}@friendlysalary.com`;
          employeePhone = '—';
          employeeId = panelKey === 'sanction' ? 'EMP-SN' : 'EMP-CR';
        }
      } else if (panelKey === 'admin') {
        employeeRole = 'Super Admin';
        let adminStaff = null;
        if (latestLog?.panel_user_id && staffById.has(String(latestLog.panel_user_id))) {
          adminStaff = staffById.get(String(latestLog.panel_user_id));
        } else if (rejectedByStr && staffByName.has(rejectedByStr.toLowerCase())) {
          adminStaff = staffByName.get(rejectedByStr.toLowerCase());
        }

        if (adminStaff) {
          employeeName = adminStaff.name;
          employeeRole = adminStaff.role;
          employeeEmail = adminStaff.email;
          employeePhone = adminStaff.phone;
          employeeId = adminStaff.id;
        } else {
          employeeName = rejectedByStr || latestLog?.user_name || 'Super Admin';
          employeeEmail = 'superadmin@friendlysalary.com';
          employeePhone = '—';
          employeeId = 'EMP-ADM';
        }
      } else if (panelKey === 'accountant') {
        employeeRole = 'Accounts Officer';
        employeeName = rejectedByStr || 'Operations Desk';
        employeeEmail = 'accounts@friendlysalary.com';
        employeePhone = '—';
        employeeId = 'EMP-ACC';
      } else if (panelKey === 'collection') {
        employeeRole = 'Recovery Officer';
        employeeName = rejectedByStr || 'Collection Officer';
        employeeEmail = 'collection@friendlysalary.com';
        employeePhone = '—';
        employeeId = 'EMP-CLN';
      } else if (panelKey === 'dsa') {
        employeeRole = 'DSA Partner';
        employeeName = rejectedByStr || 'DSA Channel Partner';
        employeeEmail = 'dsa@friendlysalary.com';
        employeePhone = '—';
        employeeId = 'EMP-DSA';
      }
    }

    // 3. Reasons & Remarks
    let reasons = parseRejectionReasons(lead.rejection_reason);
    if (reasons.length === 0 && latestLog?.remarks) {
      reasons = [latestLog.remarks];
    }
    if (reasons.length === 0 && isSystemExplicit) {
      reasons = extractBreReasons(lead);
    }
    if (reasons.length === 0) {
      reasons = ['Profile & document review requirements not met'];
    }

    const remarks = latestLog?.remarks || lead.notes || lead.rejection_reason || 'Application rejected.';
    
    // Combine all relevant textual fields to assess fraud & permanent ban accurately
    const textPool = `${latestLog?.action || ''} ${latestLog?.remarks || ''} ${lead.notes || ''} ${lead.rejection_reason || ''} ${leadStatus}`.toLowerCase();
    
    // Check if explicitly marked NOT_FRAUD / clean
    const isExplicitNotFraud = textPool.includes('not_fraud') || textPool.includes('not fraud') || textPool.includes('clean profile') || textPool.includes('not_a_fraud');

    // Detect fraud status
    let isFraud = false;
    if (!isExplicitNotFraud) {
      if (
        textPool.includes('report_fraud') ||
        textPool.includes('suspected_fraud') ||
        textPool.includes('flagged fraud') ||
        textPool.includes('fraud blacklisted') ||
        leadStatus === 'fraud blacklisted' ||
        leadStatus.includes('fraud') ||
        textPool.includes('fraud')
      ) {
        isFraud = true;
      }
    }

    // Detect permanent ban / blacklist
    const isPermanentBan = isFraud ||
      leadStatus === 'fraud blacklisted' ||
      leadStatus.includes('blacklist') ||
      leadStatus.includes('permanent') ||
      textPool.includes('permanent') ||
      textPool.includes('blacklist') ||
      textPool.includes('permanent_ban') ||
      textPool.includes('blocked');

    const canReapplyAfter = isPermanentBan ? 'Permanent' : 'After 45 Days';

    const rawDate = latestLog?.created_at || lead.rejected_at || lead.lead_updated_at || lead.lead_created_at;

    return {
      rejectionCategory,
      panelKey,
      panelName,
      employeeName,
      employeeRole,
      employeeEmail,
      employeePhone,
      employeeId,
      reasons,
      remarks,
      fraudStatus: isFraud ? 'REPORT_FRAUD' : 'NOT_FRAUD',
      isPermanentBan,
      canReapplyAfter,
      rawRejectedAt: rawDate,
      rejectedAt: safeFormatDate(rawDate)
    };
  },

  /**
   * Get all rejected loans from live leads and panel logs
   */
  async getRejectedLoans({
    category = 'all',
    panel = 'all',
    employee = 'all',
    fraudStatus = 'all',
    search = '',
    startDate = '',
    endDate = '',
    branchId = 'all',
    page = 1,
    limit = 5000
  } = {}) {
    const { staffById, staffByName } = await this.getStaffData();

    // 1. Query leads that are rejected or have rejection reasons/timestamps
    const [leadsRows] = await pool.query(`
      SELECT 
        l.id as lead_db_id,
        l.lead_number,
        l.user_id,
        l.name as lead_name,
        l.mobile as lead_mobile,
        l.email as lead_email,
        l.pan_number as lead_pan,
        l.monthly_income as lead_income,
        l.requested_amount,
        l.approved_amount,
        l.loan_purpose,
        l.cibil_score,
        l.status as lead_status,
        l.current_stage,
        l.assigned_to,
        l.credit_assigned_to,
        l.credit_manager_id,
        l.reviewed_by,
        l.rejected_by,
        l.rejection_reason,
        l.rejected_at,
        l.notes,
        l.created_at as lead_created_at,
        l.updated_at as lead_updated_at,
        u.name as user_name,
        u.mobile_number as user_mobile,
        u.email as user_email,
        u.pan_number as user_pan,
        u.aadhaar_number,
        u.date_of_birth,
        u.city,
        u.state,
        u.pincode,
        u.employer_name,
        u.monthly_income as user_income,
        u.employment_type,
        COALESCE(
          pu_tc.name,
          (SELECT tpl.user_name FROM telecaller_panel_logs tpl LEFT JOIN panel_users pu_t2 ON tpl.panel_user_id = pu_t2.id WHERE tpl.lead_id = l.id AND (pu_t2.id IS NULL OR UPPER(pu_t2.role) IN ${TC_ROLE_SQL}) ORDER BY tpl.id DESC LIMIT 1)
        ) as telecaller_name,
        pu_cm.name as credit_name,
        COALESCE(l.branch_id, pu_tc.branch_id, pu_cm.branch_id) as branch_id,
        COALESCE(b.name, b_tc.name, b_cm.name) as branch_name,
        COALESCE(b.code, b_tc.code, b_cm.code) as branch_code,
        COALESCE(b.city, b_tc.city, b_cm.city) as branch_city,
        (SELECT COUNT(*) FROM leads l2 WHERE (l2.mobile = l.mobile OR l2.user_id = u.id) AND (l2.status IN ('DISBURSED', 'ACTIVE') OR l2.current_stage = 'DISBURSED')) as active_loans_count
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN panel_users pu_tc ON (l.assigned_to = pu_tc.id AND UPPER(pu_tc.role) IN ${TC_ROLE_SQL})
      LEFT JOIN panel_users pu_cm ON pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), NULLIF(l.credit_manager_id, ''))
      LEFT JOIN branches b ON l.branch_id = b.id
      LEFT JOIN branches b_tc ON pu_tc.branch_id = b_tc.id
      LEFT JOIN branches b_cm ON pu_cm.branch_id = b_cm.id
      WHERE l.status = 'REJECTED' 
         OR l.status LIKE '%REJECT%' 
         OR l.status = 'Fraud Blacklisted'
         OR l.rejected_at IS NOT NULL 
         OR l.rejection_reason IS NOT NULL
      ORDER BY COALESCE(l.rejected_at, l.updated_at, l.created_at) DESC
    `);

    // 2. Query rejection logs from panel_logs and specialized panel log tables
    const [panelLogs] = await pool.query(`
      SELECT 
        pl.id as log_id,
        pl.lead_id,
        pl.panel_user_id,
        pl.panel_name,
        pl.user_name as officer_name,
        pl.action,
        pl.remarks,
        pl.created_at as log_created_at
      FROM panel_logs pl
      WHERE pl.action LIKE '%REJECT%' 
         OR pl.new_status LIKE '%REJECT%' 
         OR pl.remarks LIKE '%reject%'
         OR pl.remarks LIKE '%fraud%'
      UNION ALL
      SELECT 
        tpl.id as log_id,
        tpl.lead_id,
        tpl.panel_user_id,
        'TELECALLER' as panel_name,
        tpl.user_name as officer_name,
        tpl.action,
        tpl.remarks,
        tpl.created_at as log_created_at
      FROM telecaller_panel_logs tpl
      WHERE tpl.action LIKE '%REJECT%' 
         OR tpl.remarks LIKE '%reject%'
         OR tpl.remarks LIKE '%fraud%'
      UNION ALL
      SELECT 
        cpl.id as log_id,
        cpl.lead_id,
        cpl.panel_user_id,
        'CREDIT' as panel_name,
        cpl.user_name as officer_name,
        cpl.action,
        cpl.remarks,
        cpl.created_at as log_created_at
      FROM credit_panel_logs cpl
      WHERE cpl.action LIKE '%REJECT%' 
         OR cpl.remarks LIKE '%reject%'
      UNION ALL
      SELECT 
        fpl.id as log_id,
        fpl.lead_id,
        fpl.panel_user_id,
        'CREDIT' as panel_name,
        fpl.user_name as officer_name,
        fpl.action,
        fpl.remarks,
        fpl.created_at as log_created_at
      FROM fcu_panel_logs fpl
      WHERE fpl.action LIKE '%REJECT%' 
         OR fpl.remarks LIKE '%reject%'
      ORDER BY log_created_at DESC, log_id DESC
    `).catch(() => [[]]);

    // Group newest rejection log per lead (normalize key to String for safe Map lookup)
    const leadLatestLogMap = new Map();
    panelLogs.forEach(log => {
      const lid = log.lead_id != null ? String(log.lead_id).trim() : '';
      if (lid && !leadLatestLogMap.has(lid)) {
        leadLatestLogMap.set(lid, log);
      }
    });

    const processedMap = new Map();

    // Process leads
    leadsRows.forEach(r => {
      const latestLog = leadLatestLogMap.get(String(r.lead_db_id));
      const attr = this.resolveAttribution(r, latestLog, staffById, staffByName);

      const item = {
        id: `REJ-${String(r.lead_db_id).padStart(4, '0')}`,
        dbId: r.lead_db_id,
        userId: r.user_id || r.lead_db_id,
        leadNumber: r.lead_number || `FL-LEAD-${r.lead_db_id}`,
        applicationNumber: `APP-${String(r.lead_db_id).padStart(4, '0')}`,
        customerName: r.lead_name || r.user_name || `Applicant #${r.lead_db_id}`,
        customerMobile: r.lead_mobile || r.user_mobile || '—',
        customerEmail: r.lead_email || r.user_email || '—',
        pan: r.lead_pan || r.user_pan || '—',
        panVerified: Boolean(r.lead_pan || r.user_pan),
        aadhaar: r.aadhaar_number || '—',
        aadhaarVerified: Boolean(r.aadhaar_number),
        city: r.city ? `${r.city}${r.state ? `, ${r.state}` : ''}` : '—',
        pincode: r.pincode || '—',
        companyName: r.employer_name || '—',
        monthlyIncome: Number(r.lead_income || r.user_income || 0),
        requestedAmount: Number(r.requested_amount || 0),
        loanPurpose: r.loan_purpose ? String(r.loan_purpose).replace(/_/g, ' ').toUpperCase() : 'Flexi Payday',
        branchId: r.branch_id || null,
        branchName: r.branch_name || null,
        branchCode: r.branch_code || null,
        branchCity: r.branch_city || null,
        rejectionCategory: attr.rejectionCategory,
        panelKey: attr.panelKey,
        panelName: attr.panelName,
        employeeName: attr.employeeName,
        employeeRole: attr.employeeRole,
        employeeEmail: attr.employeeEmail,
        employeePhone: attr.employeePhone,
        employeeId: attr.employeeId,
        reasons: attr.reasons,
        remarks: attr.remarks,
        fraudStatus: attr.fraudStatus,
        isPermanentBan: attr.isPermanentBan,
        canReapplyAfter: attr.canReapplyAfter,
        rejectedAt: attr.rejectedAt,
        rawRejectedAt: attr.rawRejectedAt,
        rejectedDateKey: toISTDateKey(attr.rawRejectedAt),
        waNotificationSent: false,
        sourceTable: 'leads'
      };

      processedMap.set(`lead-${r.lead_db_id}`, item);
    });

    const allRejections = Array.from(processedMap.values());
    allRejections.sort((a, b) => new Date(b.rawRejectedAt || 0).getTime() - new Date(a.rawRejectedAt || 0).getTime());

    // Distinct employees across all panel/officer rejections (sorted A-Z)
    const distinctEmployees = Array.from(
      new Set(
        allRejections
          .filter(r => r.rejectionCategory === 'PANEL' || r.rejectionCategory === 'OFFICER')
          .map(r => r.employeeName)
      )
    )
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

    // Apply Date, Branch, Panel, Employee, and Search filters first (pre-fraud & pre-category)
    let baseFiltered = allRejections;

    const normStart = startDate ? toISTDateKey(startDate) : null;
    const normEnd = endDate ? toISTDateKey(endDate) : null;
    if (normStart || normEnd) {
      baseFiltered = baseFiltered.filter(r => {
        const key = r.rejectedDateKey;
        if (!key) return false;
        if (normStart && key < normStart) return false;
        if (normEnd && key > normEnd) return false;
        return true;
      });
    }

    if (branchId && branchId !== 'all') {
      const targetB = String(branchId).trim().toLowerCase();
      baseFiltered = baseFiltered.filter(r => {
        const rId = r.branchId != null ? String(r.branchId).trim().toLowerCase() : '';
        const rName = String(r.branchName || '').trim().toLowerCase();
        const rCode = String(r.branchCode || '').trim().toLowerCase();
        const rCity = String(r.branchCity || '').trim().toLowerCase();
        return rId === targetB || rName === targetB || (rCode && rCode === targetB) || (rCity && rCity === targetB);
      });
    }

    if (panel && panel !== 'all') {
      const pLower = String(panel).trim().toLowerCase();
      baseFiltered = baseFiltered.filter(r => String(r.panelKey || '').toLowerCase() === pLower);
    }

    if (employee && employee !== 'all') {
      const empLower = String(employee).trim().toLowerCase();
      baseFiltered = baseFiltered.filter(r =>
        String(r.employeeName || '').trim().toLowerCase() === empLower ||
        String(r.employeeId || '').trim().toLowerCase() === empLower
      );
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      baseFiltered = baseFiltered.filter(r =>
        r.customerName.toLowerCase().includes(q) ||
        r.customerMobile.toLowerCase().includes(q) ||
        r.leadNumber.toLowerCase().includes(q) ||
        r.employeeName.toLowerCase().includes(q) ||
        r.panelName.toLowerCase().includes(q) ||
        r.pan.toLowerCase().includes(q) ||
        r.remarks.toLowerCase().includes(q) ||
        r.reasons.some(rs => rs.toLowerCase().includes(q))
      );
    }

    // Fraud & Blacklist KPI counts reflect the active Date / Branch / Panel / Employee / Search scope
    const fraudCount = baseFiltered.filter(r => r.fraudStatus === 'REPORT_FRAUD').length;
    const permanentBanCount = baseFiltered.filter(r => r.isPermanentBan).length;

    let afterFraudFiltered = baseFiltered;
    if (fraudStatus && fraudStatus !== 'all') {
      if (fraudStatus === 'BLACKLISTED' || fraudStatus === 'PERMANENT_BAN') {
        afterFraudFiltered = afterFraudFiltered.filter(r => r.isPermanentBan);
      } else if (fraudStatus === 'NOT_FRAUD') {
        afterFraudFiltered = afterFraudFiltered.filter(r => r.fraudStatus === 'NOT_FRAUD' && !r.isPermanentBan);
      } else {
        afterFraudFiltered = afterFraudFiltered.filter(r => r.fraudStatus === fraudStatus);
      }
    }

    // Category & Total KPI counts reflect active Date / Branch / Panel / Employee / Search / Fraud filters
    const totalCount = afterFraudFiltered.length;
    const systemRejectedCount = afterFraudFiltered.filter(r => r.rejectionCategory === 'SYSTEM').length;
    const panelRejectedCount = afterFraudFiltered.filter(r => r.rejectionCategory === 'PANEL' || r.rejectionCategory === 'OFFICER').length;

    let filtered = afterFraudFiltered;
    if (category && category !== 'all') {
      const cat = String(category).trim().toLowerCase();
      if (cat === 'officer' || cat === 'panel') {
        filtered = filtered.filter(r => r.rejectionCategory.toLowerCase() === 'panel' || r.rejectionCategory.toLowerCase() === 'officer');
      } else {
        filtered = filtered.filter(r => r.rejectionCategory.toLowerCase() === cat);
      }
    }

    const parsedPage = Math.max(1, parseInt(page, 10) || 1);
    const parsedLimit = Math.max(1, parseInt(limit, 10) || 5000);
    const offset = (parsedPage - 1) * parsedLimit;
    const paginated = filtered.slice(offset, offset + parsedLimit);

    return {
      stats: {
        total: totalCount,
        systemCount: systemRejectedCount,
        panelCount: panelRejectedCount,
        officerCount: panelRejectedCount,
        fraudCount,
        permanentBanCount,
        allTimeTotal: allRejections.length
      },
      distinctEmployees,
      data: paginated,
      total: filtered.length,
      page: parsedPage,
      limit: parsedLimit
    };
  },

  /**
   * Get single rejected loan dossier with complete audit logs & timeline
   */
  async getRejectedLoanById(id) {
    const numericId = String(id).replace(/^(REJ-|LOG-REJ-)/, '');
    const { staffById, staffByName } = await this.getStaffData();

    const [leadRows] = await pool.query(`
      SELECT 
        l.*,
        u.name as user_name,
        u.mobile_number as user_mobile,
        u.email as user_email,
        u.pan_number,
        u.aadhaar_number,
        u.date_of_birth,
        u.city,
        u.state,
        u.pincode,
        u.employer_name,
        u.monthly_income,
        u.employment_type,
        u.current_address,
        COALESCE(
          pu_tc.name,
          (SELECT tpl.user_name FROM telecaller_panel_logs tpl LEFT JOIN panel_users pu_t2 ON tpl.panel_user_id = pu_t2.id WHERE tpl.lead_id = l.id AND (pu_t2.id IS NULL OR UPPER(pu_t2.role) IN ${TC_ROLE_SQL}) ORDER BY tpl.id DESC LIMIT 1)
        ) as telecaller_name,
        pu_cm.name as credit_name
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN panel_users pu_tc ON (l.assigned_to = pu_tc.id AND UPPER(pu_tc.role) IN ${TC_ROLE_SQL})
      LEFT JOIN panel_users pu_cm ON pu_cm.id = COALESCE(NULLIF(l.credit_assigned_to, ''), NULLIF(l.credit_manager_id, ''))
      WHERE l.id = ? OR l.lead_number = ?
    `, [numericId, id]);

    if (!leadRows || leadRows.length === 0) {
      throw new Error(`Rejected loan with ID ${id} not found.`);
    }

    const lead = leadRows[0];

    const [logs] = await pool.query(`
      SELECT * FROM panel_logs WHERE lead_id = ? ORDER BY id DESC
    `, [lead.id]).catch(() => [[]]);

    const latestRejLog = (logs || []).find(l => 
      (l.action && l.action.toUpperCase().includes('REJECT')) ||
      (l.new_status && l.new_status.toUpperCase().includes('REJECT')) ||
      (l.remarks && l.remarks.toLowerCase().includes('reject')) ||
      (l.remarks && l.remarks.toLowerCase().includes('fraud'))
    );

    const attr = this.resolveAttribution(lead, latestRejLog, staffById, staffByName);

    const formattedTimeline = (logs || []).map(l => ({
      id: `LOG-${l.id}`,
      action: l.action || 'LOG_ENTRY',
      status: l.new_status || l.action,
      remarks: l.remarks || '',
      details: l.details ? (typeof l.details === 'object' ? JSON.stringify(l.details) : l.details) : (l.remarks || ''),
      user_name: l.user_name || 'System',
      officer_name: l.user_name || 'System',
      performed_by_name: l.user_name || 'System',
      panel_name: l.panel_name || 'SYSTEM',
      created_at: l.created_at
    }));

    return {
      user: {
        id: lead.user_id || lead.id,
        lead_number: lead.lead_number,
        full_name: lead.name || lead.user_name,
        mobile_number: lead.mobile || lead.user_mobile,
        personal_email: lead.email || lead.user_email,
        pan_number: lead.pan_number,
        aadhaar_number: lead.aadhaar_number,
        city: lead.city,
        state: lead.state,
        pincode: lead.pincode,
        company_name: lead.employer_name,
        monthly_income: lead.monthly_income || lead.lead_income
      },
      rejectionRecord: {
        id: lead.id,
        rejection_reasons: attr.reasons,
        remarks: attr.remarks,
        rejected_by: attr.employeeName,
        rejected_at: attr.rejectedAt,
        panelName: attr.panelName,
        panelKey: attr.panelKey,
        employeeName: attr.employeeName,
        employeeRole: attr.employeeRole,
        employeeEmail: attr.employeeEmail,
        employeePhone: attr.employeePhone,
        employeeId: attr.employeeId,
        fraudStatus: attr.fraudStatus,
        isPermanentBan: attr.isPermanentBan,
        canReapplyAfter: attr.canReapplyAfter
      },
      auditTimeline: formattedTimeline
    };
  },

  /**
   * Update rejection flags
   */
  async updateRejectionRecord(id, { fraudStatus, isPermanentBan, canReapplyAfter, remarks, adminName = 'Master Admin' }) {
    const numericId = String(id).replace(/^(REJ-|LOG-REJ-)/, '');

    const isBan = Boolean(isPermanentBan) || fraudStatus === 'REPORT_FRAUD';
    const newLeadStatus = isBan ? 'Fraud Blacklisted' : 'REJECTED';
    const fraudTag = fraudStatus === 'REPORT_FRAUD' ? 'REPORT_FRAUD' : 'NOT_FRAUD';
    const banText = isBan ? 'PERMANENT BAN / BLACKLISTED' : (canReapplyAfter || 'After 45 Days');

    const formattedReason = `Fraud Report: ${fraudTag} - ${remarks || 'Rejection updated by Super Admin'} [${banText}]`;

    await pool.query(`
      UPDATE leads 
      SET status = ?,
          notes = CONCAT(COALESCE(notes, ''), ' | Admin Note: ', ?),
          rejection_reason = ?,
          rejected_by = ?,
          updated_at = NOW()
      WHERE id = ?
    `, [newLeadStatus, remarks || 'Admin Updated', formattedReason, adminName, numericId]);

    try {
      await pool.query(`
        INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, new_status, remarks, created_at)
        VALUES (?, 1, 'ADMIN', ?, 'REJECTION_OVERRIDE_EDIT', ?, ?, NOW())
      `, [numericId, adminName, newLeadStatus, `Admin override: ${fraudTag} | Ban: ${isBan ? 'YES' : 'NO'} | ${remarks || ''}`]);
    } catch {}

    return { 
      success: true, 
      id, 
      remarks, 
      fraudStatus: fraudTag, 
      isPermanentBan: isBan, 
      canReapplyAfter: isBan ? 'Permanent' : (canReapplyAfter || 'After 45 Days') 
    };
  }
};

export default rejectedLoanModel;
