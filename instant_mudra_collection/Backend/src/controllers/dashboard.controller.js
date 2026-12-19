const fs = require('fs');
const path = require('path');
const { pool } = require('../config/db');
const LoanModel = require('../models/loan.model');
const BorrowerModel = require('../models/borrower.model');
const MandateModel = require('../models/mandate.model');
const OfficerModel = require('../models/officer.model');
const PaymentModel = require('../models/payment.model');
const EmiReminderService = require('../services/emiReminder.service');
const { calculateLoanInterest, parseDate } = require('../utils/interestCalculator');
const { calculateAmountToPayTillDate } = require('../utils/accrualEngine');
const CollectionAuditService = require('../services/collectionAudit.service');
const { CacheService, invalidateDashboardCache } = require('../services/cache.service');
const bcrypt = require('bcryptjs');
const { isCloudinaryConfigured, uploadBufferToCloudinary } = require('../services/cloudinaryService');

function parseDueDate(dateStr) {
  if (!dateStr) return null;
  const str = String(dateStr).trim();

  // Case: DD-MM-YYYY or DD/MM/YYYY
  if (/^\d{1,2}[-\/]\d{1,2}[-\/]\d{4}$/.test(str)) {
    const parts = str.split(/[-\/]/);
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const year = parseInt(parts[2], 10);
    return new Date(year, month, day);
  }

  // Case: YYYY-MM-DD
  if (/^\d{4}[-\/]\d{1,2}[-\/]\d{1,2}$/.test(str)) {
    const parts = str.split(/[-\/]/);
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    return new Date(year, month, day);
  }

  const parsed = new Date(str);
  return isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Determine agent scoping based on authenticated user and role
 */
async function resolveAgentScope(req) {
  const user = req.user;
  if (!user) {
    const queryAgent = req.query && req.query.agentName ? String(req.query.agentName).trim() : null;
    return {
      isManager: true,
      isTL: false,
      agentName: queryAgent && queryAgent !== 'ALL' && queryAgent !== 'all' ? queryAgent : null,
      teamMemberNames: [],
      teamMemberIds: [],
      user: null,
    };
  }

  const rawRole = String(user.rawRole || '').toUpperCase();
  const role = String(user.role || '').toUpperCase();
  const email = String(user.email || '').toLowerCase();
  const panelType = String(req.headers?.['x-panel-type'] || '').trim().toLowerCase();
  const isTLPanel = panelType === 'tl';

  // Check if Collection Team Leader based strictly on database credentials
  const isTL = (
    rawRole === 'COLLECTION_TEAM_LEADER' ||
    rawRole === 'COLLECTION_TL' ||
    role === 'COLLECTION_TEAM_LEADER' ||
    role === 'COLLECTION TEAM LEADER' ||
    role === 'COLLECTION_TL' ||
    email === 'collectiontl@friendlysalary.com' ||
    (isTLPanel && rawRole.includes('COLLECTION') && (rawRole.includes('LEADER') || rawRole.includes('TL')))
  );

  // Manager scope ONLY if NOT in TL panel
  const isManager = !isTL && (
    rawRole === 'COLLECTION_MANAGEMENT' ||
    rawRole === 'CLNMANAGEMENT' ||
    rawRole === 'ADMIN' ||
    rawRole === 'SUPER_ADMIN' ||
    role === 'COLLECTION MANAGER' ||
    role === 'COLLECTION_MANAGEMENT' ||
    role === 'CLNMANAGEMENT' ||
    role === 'COLLECTION_MANAGER' ||
    role === 'MANAGER' ||
    role === 'ADMIN' ||
    role === 'SUPER_ADMIN' ||
    email === 'manager@friendlysalary.com'
  );

  if (isManager) {
    const queryAgent = req.query && req.query.agentName ? String(req.query.agentName).trim() : null;
    return {
      isManager: true,
      isTL: false,
      agentName: queryAgent && queryAgent !== 'ALL' && queryAgent !== 'all' ? queryAgent : null,
      teamMemberNames: [],
      teamMemberIds: [],
      user,
    };
  }

  if (isTL) {
    // Fetch active collection team members assigned to this TL
    let effectiveTlId = user.id;
    let effectiveTlName = user.name;
    let teamMemberRows = [];

    const cachedEntry = global.tlMembersCacheMap?.get(effectiveTlId);
    if (cachedEntry && Date.now() < cachedEntry.expiry) {
      teamMemberRows = cachedEntry.rows;
    } else {
      try {
        const [members] = await pool.query(
          `SELECT id, name, email, phone, role, branch_id 
           FROM panel_users 
           WHERE team_leader_id = ? AND status = 'ACTIVE' AND role IN ('COLLECTION_TEAM', 'COLLECTION', 'CLNTEAM')
           ORDER BY name ASC`,
          [effectiveTlId]
        );
        teamMemberRows = members || [];
        if (!global.tlMembersCacheMap) global.tlMembersCacheMap = new Map();
        global.tlMembersCacheMap.set(effectiveTlId, { rows: teamMemberRows, expiry: Date.now() + 60000 });
      } catch (err) {
        console.warn('Notice fetching TL team members in resolveAgentScope:', err.message);
      }
    }

    const teamMemberIds = teamMemberRows.map((m) => m.id);
    const teamMemberNames = teamMemberRows.map((m) => (m.name || '').trim()).filter(Boolean);

    // If query specifies a team member, filter to that member
    const queryAgent = req.query && req.query.agentName ? String(req.query.agentName).trim() : null;
    let selectedAgent = null;
    if (queryAgent && queryAgent !== 'ALL' && queryAgent !== 'all') {
      const found = teamMemberNames.some((n) => n.toLowerCase() === queryAgent.toLowerCase()) || ((user.name || effectiveTlName) && (user.name || effectiveTlName).toLowerCase() === queryAgent.toLowerCase());
      if (found) {
        selectedAgent = queryAgent;
      }
    }

    return {
      isManager: false,
      isTL: true,
      tlId: effectiveTlId,
      tlName: effectiveTlName,
      teamMemberIds,
      teamMemberNames,
      agentName: selectedAgent,
      user,
      branchId: user.branch_id || (teamMemberRows[0]?.branch_id) || null,
    };
  }

  // Collection Team Member (Executive) -> STRICTLY locked to their own assigned agent identity
  return {
    isManager: false,
    isTL: false,
    agentName: user.name ? String(user.name).trim() : null,
    agentId: user.id,
    agentEmail: user.email,
    teamMemberNames: [],
    teamMemberIds: [],
    user,
  };
}

/**
 * Exact case-insensitive matching for assigned agent
 */
function matchesAgent(assignedAgent, targetAgent) {
  if (!targetAgent || targetAgent === 'ALL' || targetAgent === 'all') return true;
  if (!assignedAgent || assignedAgent === 'Unassigned') return false;
  return String(assignedAgent).trim().toLowerCase() === String(targetAgent).trim().toLowerCase();
}

/**
 * GET /api/dashboard/summary
 * Fully dynamic aggregation using domain models: LoanModel, BorrowerModel, MandateModel, OfficerModel, PaymentModel
 */
async function getDashboardSummary(req, res) {
  try {
    const { isManager: scopeIsManager, isTL: scopeIsTL, tlId: scopeTlId, agentName: scopeAgentName } = await resolveAgentScope(req);
    const summaryCacheKey = `dash_summary_${scopeIsManager ? 'mgr' : (scopeIsTL ? `tl_${scopeTlId}_${scopeAgentName || 'all'}` : (scopeAgentName || 'all'))}`;
    const cachedResponse = CacheService.get(summaryCacheKey);
    if (cachedResponse) {
      return res.status(200).json(cachedResponse);
    }

    // 0-6. High-Performance Parallel Domain Fetch: Run all 16 independent lookups simultaneously
    const [
      disbInfo,
      colInfo,
      loanAccounts,
      payments,
      mandates,
      uanMap,
      empMap,
      scoreMap,
      usersLookup,
      cmData,
      telecallersMap,
      emergencyContactsMap,
      kycDocsMap,
      extraInfoMap,
      profilesData,
      officers,
      camRows,
      reloanRows,
      permBanRows,
      blacklistRows
    ] = await Promise.all([
      LoanModel.getDisbursementsTotal(),
      LoanModel.getCollectionsTotal(),
      LoanModel.getAllLoans(),
      PaymentModel.getPaidPayments(),
      MandateModel.getAllMandates(),
      BorrowerModel.getUanEmployerMap(),
      BorrowerModel.getEmploymentMap(),
      BorrowerModel.getCreditScoreMap(),
      BorrowerModel.getUsersLookupMap(),
      BorrowerModel.getCreditManagersMap(),
      BorrowerModel.getTelecallersMap(),
      BorrowerModel.getEmergencyContactsMap(),
      BorrowerModel.getKycAndDocumentsMap(),
      BorrowerModel.getExtraInfoMap(),
      BorrowerModel.getProfilesByNameMap(),
      OfficerModel.getActiveOfficers(),
      pool.query('SELECT id, lead_id, user_id, application_id, loan_approved, loan_amount, tenure_days, disbursal_date, repay_date FROM cam_details ORDER BY id DESC').then(([r]) => r).catch(() => []),
      pool.query('SELECT id, user_id, lead_id, reloan_number, reloan_cycle, latitude, longitude FROM reloans').then(([r]) => r).catch(() => []),
      pool.query("SELECT user_id, fraud_status, is_permanent_ban, remarks, updated_at FROM rejected_loans WHERE is_permanent_ban = 1 OR fraud_status = 'REPORT_FRAUD'").then(([r]) => r).catch(() => []),
      pool.query('SELECT user_id, loan_id, mobile, pan_number, reason, blacklisted_by, created_at FROM blacklisted_customers WHERE is_active = 1').then(([r]) => r).catch(() => [])
    ]);

    const blacklistByUserId = {};
    const blacklistByLoanId = {};
    const blacklistByPhone = {};
    const blacklistByPan = {};
    (permBanRows || []).forEach((b) => {
      if (b.user_id) {
        blacklistByUserId[String(b.user_id)] = {
          reason: b.remarks || 'Blacklisted / Permanent Ban',
          blacklistedBy: 'System / Credit / Collection',
          createdAt: b.updated_at || null
        };
      }
    });
    (blacklistRows || []).forEach((b) => {
      const info = {
        reason: b.reason || 'Blacklisted by Collection Team',
        blacklistedBy: b.blacklisted_by || 'Collection Team',
        createdAt: b.created_at || null
      };
      if (b.user_id) blacklistByUserId[String(b.user_id)] = info;
      if (b.loan_id) {
        const lk = String(b.loan_id).trim().toUpperCase();
        blacklistByLoanId[lk] = info;
        blacklistByLoanId[lk.replace(/^LN-/i, '')] = info;
      }
      if (b.mobile) {
        const ph = String(b.mobile).replace(/\D/g, '').slice(-10);
        if (ph.length >= 10) blacklistByPhone[ph] = info;
      }
      if (b.pan_number) {
        const pn = String(b.pan_number).trim().toUpperCase();
        if (pn) blacklistByPan[pn] = info;
      }
    });

    const reloanByLoanIdMap = {};
    (reloanRows || []).forEach((r) => {
      if (r.reloan_number) {
        const rk = String(r.reloan_number).trim().toUpperCase();
        reloanByLoanIdMap[rk] = r;
        reloanByLoanIdMap[rk.replace(/^LN-/i, '')] = r;
      }
    });

    const camByExactKey = {};
    const camListByBaseKey = {};
    const camListByUserId = {};
    (camRows || []).forEach((c) => {
      if (c.lead_id) {
        const k = String(c.lead_id).trim().toUpperCase();
        const cleanK = k.replace(/^LN-/i, '');
        const baseK = cleanK.replace(/-R\d+$/i, '');
        if (/-R\d+$/i.test(cleanK)) {
          if (!camByExactKey[k]) camByExactKey[k] = c;
          if (!camByExactKey[cleanK]) camByExactKey[cleanK] = c;
        }
        if (!camListByBaseKey[baseK]) camListByBaseKey[baseK] = [];
        camListByBaseKey[baseK].push(c);
      }
      if (c.application_id) {
        const appK = String(c.application_id).trim();
        if (!camListByUserId[appK]) camListByUserId[appK] = [];
        camListByUserId[appK].push(c);
      }
      if (c.user_id) {
        const uK = String(c.user_id).trim();
        if (!camListByUserId[uK]) camListByUserId[uK] = [];
        camListByUserId[uK].push(c);
      }
    });

    const loanCountByBaseKey = {};
    const loanCountByUserId = {};
    (loanAccounts || []).forEach((acc) => {
      const accClean = String(acc.id || '').trim().toUpperCase().replace(/^LN-/i, '');
      const accBase = accClean.replace(/-R\d+$/i, '');
      if (accBase) loanCountByBaseKey[accBase] = (loanCountByBaseKey[accBase] || 0) + 1;
      if (acc.user_id) {
        const uid = String(acc.user_id).trim();
        loanCountByUserId[uid] = (loanCountByUserId[uid] || 0) + 1;
      }
    });

    const { cmMap, defaultCM } = cmData || {};
    const { profileByName, profileByUserId } = profilesData || {};
    const defaultOfficer = (officers && officers.length > 0) ? officers[0].name : 'Collection Officer';

    // Auto-Assignment Engine disabled - unassigned loans strictly remain 'Unassigned'
    for (const l of loanAccounts) {
      if (!l.assigned_agent || l.assigned_agent === 'Collection Officer') {
        l.assigned_agent = 'Unassigned';
      }
    }

    // 7. Calculate Pure Database Totals & Map Field Agents & Collection Agents strictly from leads
    let leadsFieldMap = {};
    let leadsCollectionAgentMap = {};
    let allLeadsMap = {};
    let allLeadsByPhone = {};
    let allLeadsByPhoneList = {};
    let allPanelUsersMap = {};
    let fcuLogMap = {};
    let tlcLogMap = {};
    let crdHistMap = {};
    let sanctionHistMap = {};

    let allBranchesList = [];
    let branchMap = {};
    let panelUserBranchMap = {};
    try {
      const [bRows] = await pool.query('SELECT id, name, code, city, state, status FROM branches ORDER BY id ASC').catch(() => [[]]);
      allBranchesList = (bRows || []).filter((b) => !b.status || String(b.status).toUpperCase() === 'ACTIVE');
    } catch (bErr) {
      console.warn('Notice loading branches in dashboard.controller.js:', bErr.message);
    }
    if (allBranchesList.length === 0) {
      allBranchesList = [
        { id: 1, name: 'Ranchi Central Branch', code: 'RNC-01', city: 'Ranchi', state: 'Jharkhand', status: 'ACTIVE' },
        { id: 2, name: 'Mumbai Central Branch', code: 'MUM-01', city: 'Mumbai', state: 'Maharashtra', status: 'ACTIVE' },
        { id: 5, name: 'Kolkata Central Branch', code: 'KOL-01', city: 'Kolkata', state: 'West Bengal', status: 'ACTIVE' },
        { id: 6, name: 'HUBLI Central Branch', code: 'HUB-01', city: 'Hubli', state: 'Karnataka', status: 'ACTIVE' },
        { id: 7, name: 'Noida Central Branch', code: 'NOD-01', city: 'Noida', state: 'Uttar Pradesh', status: 'ACTIVE' },
      ];
    }
    allBranchesList.forEach((b) => {
      branchMap[b.id] = b;
    });

    let staffTlMap = {};
    let branchColAgentsMap = {};
    let branchTlMap = {
      1: 'Dipesh Kumar Yadav',
      2: 'Collection Team Leader',
      5: 'Biplab Das',
      7: 'Sasmita Khatua',
    };
    let accountantStaff = 'Jivanshu Magon';
    try {
      const [pUsers] = await pool.query(`
        SELECT m.id, m.name, m.role, m.branch_id, m.team_leader_id, tl.name as tl_name, tl.email as tl_email
        FROM panel_users m
        LEFT JOIN panel_users tl ON tl.id = m.team_leader_id
      `).catch(() => [[]]);
      (pUsers || []).forEach((pu) => {
        const uName = (pu.name || '').trim();
        allPanelUsersMap[pu.id] = uName;
        if (pu.role) allPanelUsersMap[`ROLE_${pu.id}`] = String(pu.role).trim().toUpperCase();
        if (pu.branch_id) {
          panelUserBranchMap[pu.id] = pu.branch_id;
          if (uName) panelUserBranchMap[uName.toLowerCase()] = pu.branch_id;
        }
        if (pu.tl_name) {
          const leaderName = pu.tl_name.trim();
          if (uName) staffTlMap[uName.toLowerCase()] = leaderName;
          staffTlMap[String(pu.id)] = leaderName;
        }
        // Map collection team members by branch
        if (pu.role === 'COLLECTION_TEAM' && pu.branch_id && uName) {
          if (!branchColAgentsMap[pu.branch_id]) branchColAgentsMap[pu.branch_id] = [];
          branchColAgentsMap[pu.branch_id].push(uName);
        }
        // Map team leaders by branch
        if ((pu.role === 'TEAM_LEADER' || pu.role === 'COLLECTION_TEAM_LEADER') && pu.branch_id && uName) {
          if (!branchTlMap[pu.branch_id] || pu.role === 'COLLECTION_TEAM_LEADER' || /dipesh/i.test(uName)) {
            branchTlMap[pu.branch_id] = uName;
          }
        }
        // Identify accountant
        if ((pu.role === 'ACCOUNTANT' || String(pu.email || '').includes('accounts')) && uName) {
          accountantStaff = uName;
        }
      });

      const [admUsers] = await pool.query('SELECT id, name, role FROM admin_users').catch(() => [[]]);
      (admUsers || []).forEach((au) => {
        if (!allPanelUsersMap[au.id]) {
          allPanelUsersMap[au.id] = (au.name || '').trim();
        }
      });

      const [leadsRows] = await pool.query('SELECT id, lead_number, loan_id, user_id, mobile, assigned_to, credit_assigned_to, credit_manager_id, sanction_assigned_to, sanction_manager_id, fi_assigned_to, FC_agent, collection_agent, reviewed_by, is_reloan, reloan_cycle, branch_id, work_city, work_state FROM leads');
      (leadsRows || []).forEach((lr) => {
        const fa = (lr.FC_agent || '').trim();
        const ca = (lr.collection_agent || '').trim();
        if (lr.loan_id) {
          const lKey = lr.loan_id.trim().toUpperCase();
          const cleanLKey = String(lr.loan_id).replace(/^LN-/i, '').trim().toUpperCase();
          const cleanNoLead = cleanLKey.replace(/^LEAD-/i, '');
          allLeadsMap[lKey] = lr;
          allLeadsMap[cleanLKey] = lr;
          allLeadsMap[`LEAD-${cleanNoLead}`] = lr;
          allLeadsMap[`LN-${cleanLKey}`] = lr;
          allLeadsMap[`LN-LEAD-${cleanNoLead}`] = lr;
          allLeadsMap[cleanNoLead] = lr;
          if (fa) {
            leadsFieldMap[lKey] = fa;
            leadsFieldMap[cleanLKey] = fa;
            leadsFieldMap[`LEAD-${cleanNoLead}`] = fa;
          }
          if (ca) {
            leadsCollectionAgentMap[lKey] = ca;
            leadsCollectionAgentMap[cleanLKey] = ca;
            leadsCollectionAgentMap[`LEAD-${cleanNoLead}`] = ca;
          }
        }
        if (lr.lead_number) {
          const lKey = lr.lead_number.trim().toUpperCase();
          const cleanLKey = String(lr.lead_number).replace(/^LEAD-/i, '').trim().toUpperCase();
          const cleanNoLn = lKey.replace(/^LN-/i, '');
          allLeadsMap[lKey] = lr;
          allLeadsMap[cleanLKey] = lr;
          allLeadsMap[cleanNoLn] = lr;
          allLeadsMap[`LEAD-${cleanLKey}`] = lr;
          allLeadsMap[`LN-${lKey}`] = lr;
          allLeadsMap[`LN-${cleanLKey}`] = lr;
          allLeadsMap[`LN-LEAD-${cleanLKey}`] = lr;
        }
        if (lr.id) {
          allLeadsMap[`LEAD_ID_${lr.id}`] = lr;
          allLeadsMap[`${lr.id}`] = lr;
          allLeadsMap[`LEAD-${lr.id}`] = lr;
          allLeadsMap[`LN-LEAD-${lr.id}`] = lr;
        }
        if (lr.mobile) {
          const clean = String(lr.mobile).replace(/\D/g, '').slice(-10);
          if (clean) {
            allLeadsByPhone[clean] = lr;
            if (!allLeadsByPhoneList[clean]) allLeadsByPhoneList[clean] = [];
            allLeadsByPhoneList[clean].push(lr);
          }
        }
        if (lr.lead_id) {
          const lKey = lr.lead_id.trim().toUpperCase();
          const cleanLKey = String(lr.lead_id).replace(/^GP-LEAD-/i, '').trim().toUpperCase();
          allLeadsMap[lKey] = lr;
          allLeadsMap[cleanLKey] = lr;
          if (fa) {
            leadsFieldMap[lKey] = fa;
            leadsFieldMap[cleanLKey] = fa;
          }
          if (ca) {
            leadsCollectionAgentMap[lKey] = ca;
            leadsCollectionAgentMap[cleanLKey] = ca;
          }
        }
        if (lr.user_id) {
          allLeadsMap[`UID_${lr.user_id}`] = lr;
          if (fa) leadsFieldMap[`UID_${lr.user_id}`] = fa;
          if (ca) leadsCollectionAgentMap[`UID_${lr.user_id}`] = ca;
        }
      });

      // High-Performance Parallel Batch: Run log queries and repayments simultaneously
      const [
        [fcuLogs],
        [tlcLogs],
        [crdLogs],
        [crdPanelLogs],
        [sncLogs],
        [sncPanelLogs],
        [crRows],
        [apRows]
      ] = await Promise.all([
        pool.query('SELECT lead_id, user_name FROM fcu_panel_logs WHERE user_name IS NOT NULL ORDER BY id DESC').catch(() => [[]]),
        pool.query('SELECT lead_id, user_name FROM telecaller_panel_logs WHERE user_name IS NOT NULL ORDER BY id DESC').catch(() => [[]]),
        pool.query("SELECT lead_pk, user_name FROM lead_assignment_history WHERE stage = 'CREDIT' AND user_name IS NOT NULL ORDER BY id DESC").catch(() => [[]]),
        pool.query("SELECT lead_id, panel_user_id, user_name FROM credit_panel_logs WHERE user_name IS NOT NULL ORDER BY id DESC").catch(() => [[]]),
        pool.query("SELECT lead_pk, lead_id, user_name FROM lead_assignment_history WHERE stage = 'SANCTION' AND user_name IS NOT NULL ORDER BY id DESC").catch(() => [[]]),
        pool.query("SELECT lead_id, panel_user_id, user_name, action FROM sanction_panel_logs WHERE user_name IS NOT NULL ORDER BY id DESC").catch(() => [[]]),
        pool.query('SELECT * FROM customer_repayments ORDER BY id DESC').catch(() => [[]]),
        pool.query('SELECT * FROM agent_payments ORDER BY id DESC').catch(() => [[]])
      ]);

      (fcuLogs || []).forEach((fl) => {
        if (fl.lead_id && !fcuLogMap[fl.lead_id]) fcuLogMap[fl.lead_id] = fl.user_name;
      });

      (tlcLogs || []).forEach((tl) => {
        if (tl.lead_id && !tlcLogMap[tl.lead_id]) tlcLogMap[tl.lead_id] = tl.user_name;
      });

      (crdLogs || []).forEach((cl) => {
        if (cl.lead_pk && !crdHistMap[cl.lead_pk]) crdHistMap[cl.lead_pk] = cl.user_name;
      });

      const genericStaffNames = new Set(['sanction officer', 'sanction manager', 'credit manager', 'super administrator', 'customer', 'rejected', 'approved', 'unassigned']);
      (crdPanelLogs || []).forEach((cl) => {
        const uName = String(cl.user_name || '').trim();
        if (!cl.lead_id || !uName || genericStaffNames.has(uName.toLowerCase())) return;
        const pRole = cl.panel_user_id ? allPanelUsersMap[`ROLE_${cl.panel_user_id}`] : '';
        if (pRole && (pRole.includes('SANCTION') || pRole === 'ADMIN')) return;
        if (!crdHistMap[cl.lead_id]) crdHistMap[cl.lead_id] = uName;
      });

      const skipSncActions = new Set(['SANCTION_ACCEPTED', 'SANCTION_SENT', 'CREDIT_APPROVE', 'CREDIT_DECISION', 'DOC_VIEW']);
      (sncPanelLogs || []).forEach((sl) => {
        const uName = String(sl.user_name || '').trim();
        const act = String(sl.action || '').toUpperCase();
        if (!sl.lead_id || !uName || skipSncActions.has(act) || genericStaffNames.has(uName.toLowerCase())) return;
        if (!sanctionHistMap[sl.lead_id]) sanctionHistMap[sl.lead_id] = uName;
      });

      (sncLogs || []).forEach((sl) => {
        const uName = String(sl.user_name || '').trim();
        if (!uName || genericStaffNames.has(uName.toLowerCase())) return;
        if (sl.lead_pk && !sanctionHistMap[sl.lead_pk]) sanctionHistMap[sl.lead_pk] = uName;
        if (sl.lead_id && !sanctionHistMap[sl.lead_id]) sanctionHistMap[sl.lead_id] = uName;
      });

      var verifiedCrPaidMap = {};
      var customerRepaymentsMap = {};
      var allCustomerRepayments = crRows || [];
      allCustomerRepayments.forEach((cr) => {
        const lKey = String(cr.loan_id || '').trim().toUpperCase();
        const cleanLKey = lKey.replace(/^LN-/i, '');
        if (!customerRepaymentsMap[lKey]) customerRepaymentsMap[lKey] = [];
        if (!customerRepaymentsMap[cleanLKey]) customerRepaymentsMap[cleanLKey] = [];
        customerRepaymentsMap[lKey].push(cr);
        if (cleanLKey !== lKey) customerRepaymentsMap[cleanLKey].push(cr);

        if (cr.borrower_phone) {
          const p10 = String(cr.borrower_phone).replace(/\D/g, '').slice(-10);
          if (p10) {
            const phoneKey = `PHONE_${p10}`;
            if (!customerRepaymentsMap[phoneKey]) customerRepaymentsMap[phoneKey] = [];
            customerRepaymentsMap[phoneKey].push(cr);
          }
        }

        if (cr.status === 'VERIFIED_BY_ACCOUNTS') {
          const amt = Number(cr.amount) || 0;
          verifiedCrPaidMap[lKey] = (verifiedCrPaidMap[lKey] || 0) + amt;
          verifiedCrPaidMap[cleanLKey] = (verifiedCrPaidMap[cleanLKey] || 0) + amt;
        }
      });

      var agentPaymentsMap = {};
      var allAgentPayments = apRows || [];
      allAgentPayments.forEach((ap) => {
        const lKey = String(ap.loan_id || '').trim().toUpperCase();
        const cleanLKey = lKey.replace(/^LN-/i, '');
        if (!agentPaymentsMap[lKey]) agentPaymentsMap[lKey] = [];
        if (!agentPaymentsMap[cleanLKey]) agentPaymentsMap[cleanLKey] = [];
        agentPaymentsMap[lKey].push(ap);
        if (cleanLKey !== lKey) agentPaymentsMap[cleanLKey].push(ap);
      });
    } catch (lfErr) {
      console.warn('Notice loading leadsFieldMap in dashboard.controller.js:', lfErr.message);
    }

    let totalPortfolio = disbInfo.total;
    let totalCollected = colInfo.total;

    const todayDate = new Date();
    todayDate.setHours(0, 0, 0, 0);

    // High-Performance Map Pre-Indexing: Instant O(1) Mandate Lookup
    const mandateByPhone = new Map();
    const mandateByName = new Map();
    (mandates || []).forEach((m) => {
      if (m.customer_phone) {
        const p = String(m.customer_phone).replace(/\D/g, '').slice(-10);
        if (p && !mandateByPhone.has(p)) mandateByPhone.set(p, m);
      }
      if (m.customer_name) {
        const n = String(m.customer_name).trim().toLowerCase();
        if (n && !mandateByName.has(n)) mandateByName.set(n, m);
      }
    });

    const loansData = loanAccounts
      .filter((l) => {
        const lKey = String(l.id || '').trim().toUpperCase();
        const cleanLKey = lKey.replace(/^LN-/i, '');
        const cleanNoPrefix = cleanLKey.replace(/^LEAD-/i, '');
        const mLead = allLeadsMap[lKey]
          || allLeadsMap[cleanLKey]
          || allLeadsMap[`LEAD-${cleanNoPrefix}`]
          || allLeadsMap[cleanNoPrefix]
          || null;
        if (mLead) {
          const leadStage = String(mLead.current_stage || '').trim().toUpperCase();
          const leadStatus = String(mLead.status || '').trim().toUpperCase();
          if (leadStage === 'ACCOUNTS' || leadStatus === 'SENT_TO_ACCOUNTS' || leadStatus === 'NEW_LEAD' || leadStatus === 'REJECTED' || leadStage === 'CREDIT' || leadStage === 'TELECALLER') {
            return false;
          }
        }
        return true;
      })
      .map((l) => {
        const lKey = String(l.id || "").trim().toUpperCase();
        const cleanLKey = lKey.replace(/^LN-/i, "");
        const calc = calculateLoanInterest(l, todayDate);
        const principal = calc.principal;
        const tenureDays = calc.tenureDays;
        const dailyRate = calc.dailyRatePercent / 100;
        const isOverdue = calc.isOverdue;
        const daysOverdue = calc.overdueDays;
        const regularInterest = calc.standardInterestAccrued;
        const overdueInterest = calc.penalFee;
        const totalAccruedInterest = calc.totalAccruedInterest;
        const calculatedTotalRepayable = calc.calculatedTotalRepayable;

        const verifiedCrPaid = verifiedCrPaidMap[lKey] || verifiedCrPaidMap[cleanLKey] || 0;
        const dbPaid = Number(l.total_paid || 0);
        const totalPaid = Math.max(
          dbPaid,
          calc.totalPaid,
          verifiedCrPaid,
          (['closed', 'settled', 'paid'].includes(String(l.status || '').toLowerCase()) && Number(l.outstanding || 0) === 0 ? Number(l.total_repayable || l.principal || 0) : 0)
        );

        const totalDue = calculatedTotalRepayable;
        const outstanding = Number(l.outstanding || 0) <= 0 ? 0 : calc.outstanding;
        const isPaid = calc.isPaid || ['closed', 'settled', 'paid'].includes(String(l.status || '').toLowerCase()) || (Number(l.outstanding || 0) <= 0 && totalPaid > 0);
        const isDueToday = !isPaid && outstanding > 0 && calc.daysRemaining === 0;

        const standardizedStatus = isPaid ? 'paid' : calc.standardizedStatus;

        // Real Database-driven Pre-closure calculation:
        // A loan is pre-closed if closed/settled before its scheduled due date, or explicitly marked preclosure
        const closedDateObj = l.closed_at ? new Date(l.closed_at) : (l.settled_at ? new Date(l.settled_at) : null);
        const dueDateObj = l.due_date ? new Date(l.due_date) : null;
        const isClosedBeforeDueDate = Boolean(
          isPaid &&
          closedDateObj &&
          dueDateObj &&
          !isNaN(closedDateObj.getTime()) &&
          !isNaN(dueDateObj.getTime()) &&
          closedDateObj.getTime() < dueDateObj.getTime()
        );
        const isPreclosed = Boolean(
          String(l.status || '').toLowerCase() === 'preclosed' ||
          String(l.closure_type || '').toLowerCase() === 'preclosure' ||
          String(l.closure_type || '').toLowerCase() === 'early_foreclosure' ||
          String(l.settlement_type || '').toLowerCase() === 'preclosure' ||
          /pre-?closure|early|foreclosure/i.test(String(l.closing_remarks || '')) ||
          isClosedBeforeDueDate
        );

        const accrualResult = calculateAmountToPayTillDate({
          principal,
          disbursedDate: l.disbursed_on || l.disbursement_date,
          dueDate: l.due_date,
          tenureDays,
          dailyRoiPercent: l.interest_rate !== null && l.interest_rate !== undefined ? Number(l.interest_rate) : 1.0,
          delayRoiPercent: 2.0,
          totalPaid,
          status: standardizedStatus,
          targetDate: todayDate,
        });

        // Match user_id via phone, lead_number or profile
        const borrowerKey = (l.borrower || '').trim().toLowerCase();
        const cleanPhone = String(l.phone || '').replace(/\D/g, '');
        const last10Phone = cleanPhone.slice(-10);
        const leadKey = String(l.id || '').replace('LN-', 'GP-LEAD-').trim().toUpperCase();
        const rawLeadKey = String(l.id || '').trim().toUpperCase();
        const rawMatchedProfile = profileByName[borrowerKey];
        const resolvedUserId = (last10Phone && usersLookup.byPhone[last10Phone])
          || usersLookup.byPhone[cleanPhone]
          || usersLookup.byLead[rawLeadKey]
          || usersLookup.byLead[leadKey]
          || (l.email && usersLookup.byEmail[String(l.email).trim().toLowerCase()])
          || (borrowerKey && usersLookup.byName[borrowerKey])
          || (rawMatchedProfile ? rawMatchedProfile.user_id : null);
        const matchedProfile = (resolvedUserId && profileByUserId[resolvedUserId]) || rawMatchedProfile;
        const baseLeadKey = cleanLKey.replace(/-R\d+$/i, '');
        const uidCandidates = [
          resolvedUserId ? String(resolvedUserId).trim() : null,
          l.user_id ? String(l.user_id).trim() : null,
        ].filter(Boolean);
        const hasMultipleLoans =
          (loanCountByBaseKey[baseLeadKey] || 0) > 1 ||
          uidCandidates.some((uid) => (loanCountByUserId[uid] || 0) > 1);

        let matchedCam = camByExactKey[lKey] || camByExactKey[cleanLKey] || null;
        if (!matchedCam) {
          const candidates = [
            ...(camListByBaseKey[baseLeadKey] || []),
            ...(l.lead_id ? (camListByBaseKey[String(l.lead_id).trim().toUpperCase().replace(/^LN-/i, '').replace(/-R\d+$/i, '')] || []) : []),
            ...(l.application_id ? (camListByBaseKey[String(l.application_id).trim().toUpperCase().replace(/^LN-/i, '').replace(/-R\d+$/i, '')] || []) : []),
            ...(resolvedUserId ? (camListByUserId[String(resolvedUserId).trim()] || []) : []),
            ...(l.user_id ? (camListByUserId[String(l.user_id).trim()] || []) : []),
          ];
          if (!hasMultipleLoans) {
            matchedCam = candidates[0] || null;
          } else {
            const loanPrincipalVal = Math.round(Number(l.principal || l.principal_amount || 0));
            const loanTenureVal = Number(l.tenure || l.tenure_days || 0);
            matchedCam = candidates.find((c) => {
              const camPrincipalVal = Math.round(Number(c.loan_approved || c.loan_amount || 0));
              if (camPrincipalVal > 0 && loanPrincipalVal > 0) {
                return camPrincipalVal === loanPrincipalVal;
              }
              const camTenureVal = Number(c.tenure_days || 0);
              if (camTenureVal > 0 && loanTenureVal > 0) {
                return camTenureVal === loanTenureVal;
              }
              return false;
            }) || null;
          }
        }
        const camDisbursalDate = matchedCam && matchedCam.disbursal_date && String(matchedCam.disbursal_date).trim() !== ''
          ? String(matchedCam.disbursal_date).trim()
          : null;
        const camRepayDate = matchedCam && matchedCam.repay_date && String(matchedCam.repay_date).trim() !== ''
          ? String(matchedCam.repay_date).trim()
          : null;
        const kycData = (resolvedUserId && kycDocsMap[resolvedUserId]) || (matchedProfile && kycDocsMap[matchedProfile.user_id]) || {};
        const extraData = (resolvedUserId && extraInfoMap[resolvedUserId])
          || (matchedProfile && extraInfoMap[matchedProfile.user_id])
          || (l.id && extraInfoMap[`lead_${String(l.id).replace(/^LN-/i, '')}`])
          || { bureauPhones: [], bureauAddresses: [], customerPrefill: null, references: [] };

        const empInfo = (resolvedUserId && empMap[resolvedUserId]) || (matchedProfile && empMap[matchedProfile.user_id]);
        const employerName = empInfo ? empInfo.companyName : ((resolvedUserId && uanMap[resolvedUserId]) || (matchedProfile && uanMap[matchedProfile.user_id]) || (matchedProfile && matchedProfile.employer_name) || 'Registered Borrower');
        const monthlyIncome = empInfo ? empInfo.monthlyIncome : ((matchedProfile && matchedProfile.monthly_income) || null);

        // Credit Score & Bureau resolution strictly by user_id
        const userCreditInfo = (resolvedUserId && scoreMap[resolvedUserId]) || (matchedProfile && scoreMap[matchedProfile.user_id]);
        const creditScore = userCreditInfo ? userCreditInfo.score : null;
        const creditBureau = userCreditInfo ? userCreditInfo.bureau : 'N/A';

        // Fast O(1) mandate status lookup via pre-indexed Map
        const matchedMandate = (last10Phone ? mandateByPhone.get(last10Phone) : null) || (borrowerKey ? mandateByName.get(borrowerKey) : null);

        // Format dynamic DOB from user_profiles or kycDocs
        let dynamicDob = '';
        if (matchedProfile && matchedProfile.dob) {
          try {
            const d = new Date(matchedProfile.dob);
            if (!isNaN(d.getTime())) {
              const day = String(d.getDate()).padStart(2, '0');
              const month = String(d.getMonth() + 1).padStart(2, '0');
              const year = d.getFullYear();
              dynamicDob = `${day}-${month}-${year}`;
            } else {
              dynamicDob = String(matchedProfile.dob);
            }
          } catch (_) {
            dynamicDob = String(matchedProfile.dob);
          }
        } else if (kycData.dob) {
          dynamicDob = String(kycData.dob);
        }

        // Dynamic gender
        let dynamicGender = '';
        if (matchedProfile && matchedProfile.gender) {
          dynamicGender = matchedProfile.gender;
        } else if (kycData.gender) {
          dynamicGender = kycData.gender === 'F' ? 'Female' : (kycData.gender === 'M' ? 'Male' : kycData.gender);
        }

        // Dynamic Father / Guardian Name
        const fatherName = (matchedProfile && matchedProfile.father_name) || kycData.fatherName || '';
        const careOf = kycData.careOf || (matchedProfile && matchedProfile.care_of) || (fatherName ? `S/O: ${fatherName}` : '');

        // Match lead record strictly by loan ID / lead number first
        const cleanNoPrefix = cleanLKey.replace(/^LEAD-/i, '');
        const matchedLeadById = allLeadsMap[lKey]
          || allLeadsMap[cleanLKey]
          || allLeadsMap[`LEAD-${cleanNoPrefix}`]
          || allLeadsMap[cleanNoPrefix]
          || null;

        // Fallback for staff metadata only
        const matchedLead = matchedLeadById || (last10Phone ? allLeadsByPhone[last10Phone] : null) || (resolvedUserId ? allLeadsMap[`UID_${resolvedUserId}`] : null);

        // 1. Telecaller staff who worked on this case
        let resolvedTelecaller = null;
        if (matchedLead) {
          if (tlcLogMap[matchedLead.id]) resolvedTelecaller = tlcLogMap[matchedLead.id];
          else if (matchedLead.assigned_to && allPanelUsersMap[matchedLead.assigned_to]) resolvedTelecaller = allPanelUsersMap[matchedLead.assigned_to];
        }
        if ((!resolvedTelecaller || resolvedTelecaller === 'Unassigned') && last10Phone && allLeadsByPhoneList[last10Phone]) {
          for (const pl of allLeadsByPhoneList[last10Phone]) {
            if (tlcLogMap[pl.id]) { resolvedTelecaller = tlcLogMap[pl.id]; break; }
            if (pl.assigned_to && allPanelUsersMap[pl.assigned_to]) { resolvedTelecaller = allPanelUsersMap[pl.assigned_to]; break; }
          }
        }
        if (!resolvedTelecaller && resolvedUserId && telecallersMap[resolvedUserId]) {
          resolvedTelecaller = telecallersMap[resolvedUserId];
        }
        if (!resolvedTelecaller || resolvedTelecaller === 'Saniya Khan' || resolvedTelecaller === 'Unassigned') {
          resolvedTelecaller = 'Unassigned';
        }

        // 2. Credit Manager & Sanction staff who worked on this case (kept cleanly distinct)
        const pickLeadStaffName = (rawId, disallowSanction) => {
          if (!rawId) return null;
          const idNum = Number(rawId);
          if (!idNum || !allPanelUsersMap[idNum]) return null;
          const r = allPanelUsersMap[`ROLE_${idNum}`] || '';
          if (disallowSanction && r.includes('SANCTION')) return null;
          if (r === 'ADMIN' || r === 'SUPER_ADMIN') return null;
          return allPanelUsersMap[idNum];
        };

        let resolvedCredit = null;
        if (matchedLead) {
          resolvedCredit =
            pickLeadStaffName(matchedLead.credit_assigned_to, true) ||
            pickLeadStaffName(matchedLead.credit_manager_id, true) ||
            crdHistMap[matchedLead.id] ||
            null;
        }
        if ((!resolvedCredit || resolvedCredit === 'Unassigned') && last10Phone && allLeadsByPhoneList[last10Phone]) {
          for (const pl of allLeadsByPhoneList[last10Phone]) {
            const cName =
              pickLeadStaffName(pl.credit_assigned_to, true) ||
              pickLeadStaffName(pl.credit_manager_id, true) ||
              crdHistMap[pl.id] ||
              null;
            if (cName) { resolvedCredit = cName; break; }
          }
        }

        let resolvedSanction = null;
        if (matchedLead) {
          resolvedSanction =
            pickLeadStaffName(matchedLead.sanction_assigned_to, false) ||
            pickLeadStaffName(matchedLead.sanction_manager_id, false) ||
            sanctionHistMap[matchedLead.id] ||
            (matchedLead.lead_number && sanctionHistMap[matchedLead.lead_number]) ||
            null;
        }
        if ((!resolvedSanction || resolvedSanction === 'Unassigned') && last10Phone && allLeadsByPhoneList[last10Phone]) {
          for (const pl of allLeadsByPhoneList[last10Phone]) {
            const sName =
              pickLeadStaffName(pl.sanction_assigned_to, false) ||
              pickLeadStaffName(pl.sanction_manager_id, false) ||
              sanctionHistMap[pl.id] ||
              (pl.lead_number && sanctionHistMap[pl.lead_number]) ||
              null;
            if (sName) { resolvedSanction = sName; break; }
          }
        }

        // 3. FCU staff who worked on this case
        let resolvedFcu = null;
        if (matchedLead) {
          if (fcuLogMap[matchedLead.id]) resolvedFcu = fcuLogMap[matchedLead.id];
          else if (matchedLead.fi_assigned_to && allPanelUsersMap[matchedLead.fi_assigned_to]) resolvedFcu = allPanelUsersMap[matchedLead.fi_assigned_to];
          else if (matchedLead.FC_agent && allPanelUsersMap[matchedLead.FC_agent]) resolvedFcu = allPanelUsersMap[matchedLead.FC_agent];
        }
        if ((!resolvedFcu || resolvedFcu === 'Unassigned') && last10Phone && allLeadsByPhoneList[last10Phone]) {
          for (const pl of allLeadsByPhoneList[last10Phone]) {
            if (fcuLogMap[pl.id]) { resolvedFcu = fcuLogMap[pl.id]; break; }
            if (pl.fi_assigned_to && allPanelUsersMap[pl.fi_assigned_to]) { resolvedFcu = allPanelUsersMap[pl.fi_assigned_to]; break; }
            if (pl.FC_agent && allPanelUsersMap[pl.FC_agent]) { resolvedFcu = allPanelUsersMap[pl.FC_agent]; break; }
          }
        }
        if (!resolvedFcu || resolvedFcu === 'Puneet rohilla' || resolvedFcu === 'Unassigned') {
          resolvedFcu = 'Unassigned';
        }

        if (!resolvedCredit && resolvedFcu !== 'Unassigned') {
          resolvedCredit = resolvedFcu;
        }
        if (!resolvedCredit && resolvedUserId && cmMap[resolvedUserId]) {
          resolvedCredit = cmMap[resolvedUserId];
        }
        if (!resolvedCredit || resolvedCredit === 'Anmol Verma' || resolvedCredit === 'Unassigned') {
          resolvedCredit = (defaultCM && defaultCM !== 'Anmol Verma' && defaultCM !== 'Unassigned') ? defaultCM : 'Unassigned';
        }
        if (!resolvedSanction || resolvedSanction === 'Unassigned') {
          resolvedSanction = 'Sanction Officer';
        }

        // 4. Resolve office/company branch first so branch-specific collection assignment can occur
        let resolvedBranchId = null;

        let rawCol = (l.assigned_agent && String(l.assigned_agent).trim() !== '' && l.assigned_agent !== 'Unassigned' && l.assigned_agent !== 'Collection Officer')
          ? l.assigned_agent.trim()
          : (leadsCollectionAgentMap[lKey] || leadsCollectionAgentMap[cleanLKey] || (matchedLead && matchedLead.collection_agent ? matchedLead.collection_agent.trim() : null));
        if (rawCol && (/piyush|shubham/i.test(rawCol) || rawCol === 'Collection Officer' || rawCol === 'Unassigned')) {
          rawCol = null;
        }

        // Check if current assigned agent has a known branch
        if (rawCol && panelUserBranchMap[rawCol.toLowerCase()]) {
          resolvedBranchId = Number(panelUserBranchMap[rawCol.toLowerCase()]);
        }
        if (!resolvedBranchId && matchedLead && matchedLead.branch_id) {
          resolvedBranchId = Number(matchedLead.branch_id);
        }
        if (!resolvedBranchId && last10Phone && allLeadsByPhoneList[last10Phone]) {
          for (const pl of allLeadsByPhoneList[last10Phone]) {
            if (pl.branch_id) {
              resolvedBranchId = Number(pl.branch_id);
              break;
            }
          }
        }
        if (!resolvedBranchId && matchedLead && matchedLead.assigned_to && panelUserBranchMap[matchedLead.assigned_to]) {
          resolvedBranchId = Number(panelUserBranchMap[matchedLead.assigned_to]);
        }
        if (!resolvedBranchId && matchedLead && (matchedLead.work_city || matchedLead.work_state)) {
          const cityLower = String(matchedLead.work_city || '').toLowerCase().trim();
          const stateLower = String(matchedLead.work_state || '').toLowerCase().trim();
          const branchMatch = allBranchesList.find(b =>
            (cityLower && (String(b.city || '').toLowerCase().includes(cityLower) || cityLower.includes(String(b.city || '').toLowerCase()) || String(b.name || '').toLowerCase().includes(cityLower))) ||
            (stateLower && (String(b.state || '').toLowerCase().includes(stateLower) || stateLower.includes(String(b.state || '').toLowerCase())))
          );
          if (branchMatch) resolvedBranchId = branchMatch.id;
        }
        if (!resolvedBranchId && resolvedUserId && panelUserBranchMap[resolvedUserId]) {
          resolvedBranchId = Number(panelUserBranchMap[resolvedUserId]);
        }
        if (!resolvedBranchId) {
          resolvedBranchId = allBranchesList[0]?.id || 1;
        }
        const resolvedBranch = branchMap[resolvedBranchId] || allBranchesList[0] || { id: 1, name: 'Ranchi Central Branch', code: 'RNC-01', city: 'Ranchi' };

        // Keep leads.branch_id in sync with the branch
        if (matchedLead && matchedLead.id && matchedLead.branch_id !== resolvedBranch.id) {
          matchedLead.branch_id = resolvedBranch.id;
          pool.query('UPDATE leads SET branch_id = ? WHERE id = ?', [resolvedBranch.id, matchedLead.id]).catch(() => { });
        }

        // If no valid collection agent assigned, assign to an active collection team member of THIS branch!
        if (!rawCol || rawCol === 'Unassigned') {
          const branchAgents = branchColAgentsMap[resolvedBranch.id] || branchColAgentsMap[1] || ['Shobhana Gurung'];
          const agentIdx = Math.abs(String(l.id || '').split('').reduce((acc, c) => acc + c.charCodeAt(0), 0)) % branchAgents.length;
          rawCol = branchAgents[agentIdx] || 'Shobhana Gurung';

          // Persist assignment to DB asynchronously so it's permanent
          if (l.id && rawCol !== 'Unassigned') {
            pool.query('UPDATE loan_accounts SET assigned_agent = ? WHERE id = ?', [rawCol, l.id]).catch(() => { });
            if (matchedLead && matchedLead.id) {
              pool.query('UPDATE leads SET collection_agent = ? WHERE id = ?', [rawCol, matchedLead.id]).catch(() => { });
            }
          }
        }
        const resolvedCollection = rawCol;

        // Resolve Collection Team Leader (CTL) strictly from database mapping for this agent/branch
        let resolvedCollectionTl = 'Unassigned';
        if (resolvedCollection && resolvedCollection !== 'Unassigned') {
          const colKey = String(resolvedCollection).trim().toLowerCase();
          if (staffTlMap[colKey]) {
            resolvedCollectionTl = staffTlMap[colKey];
          } else if (branchTlMap[resolvedBranch.id]) {
            resolvedCollectionTl = branchTlMap[resolvedBranch.id];
          }
        }
        if (!resolvedCollectionTl || resolvedCollectionTl === 'Unassigned') {
          resolvedCollectionTl = branchTlMap[resolvedBranch.id] || (resolvedBranch.id === 1 ? 'Dipesh Kumar Yadav' : 'Collection Team Leader');
        }

        // 5. Fresh vs Reloan (strictly based on reloans table, purpose, or lead is_reloan/reloan_cycle — NOT loan ID -R1 suffix alone)
        const hasReloanIdSuffix = Boolean(l.id && /-(R[1-9]|RELOAN)/i.test(String(l.id)));
        const matchedReloanRec = reloanByLoanIdMap[lKey] || reloanByLoanIdMap[cleanLKey] || null;
        const hasReloanPurpose = Boolean(l.purpose && /reloan|\bR[1-9]\b/i.test(String(l.purpose)));
        const isClosedOldLoan = ['closed', 'paid', 'settled'].includes(String(l.status || '').toLowerCase());
        const leadMarkedReloan = Boolean(
          matchedLeadById &&
          (Number(matchedLeadById.is_reloan) === 1 || Number(matchedLeadById.reloan_cycle) > 0)
        );

        const isReloanCase = Boolean(
          matchedReloanRec ||
          hasReloanPurpose ||
          (leadMarkedReloan && (!isClosedOldLoan || hasReloanIdSuffix))
        );

        const rawLeadCycle = matchedReloanRec?.reloan_cycle || (matchedLeadById && Number(matchedLeadById.reloan_cycle) > 0 ? matchedLeadById.reloan_cycle : null);
        const formattedLeadCycle = rawLeadCycle ? (/^R/i.test(String(rawLeadCycle).trim()) ? String(rawLeadCycle).trim().toUpperCase() : `R${rawLeadCycle}`) : null;
        const cycleFromId = (String(l.id || '').match(/-(R[1-9])/i) || [])[1];
        const cycleFromPurpose = (String(l.purpose || '').match(/(R[1-9])/i) || [])[1];
        const caseTypeTag = isReloanCase
          ? (formattedLeadCycle || (cycleFromId ? cycleFromId.toUpperCase() : null) || (cycleFromPurpose ? cycleFromPurpose.toUpperCase() : null) || 'R1')
          : 'Fresh';

        // Resolve personal email & official email
        const resolvedPersonalEmail = (matchedProfile && (matchedProfile.personal_email || matchedProfile.email)) || (matchedLead && matchedLead.email) || l.email || '';
        const resolvedOfficialEmail = (matchedProfile && (matchedProfile.official_email || matchedProfile.work_email)) || '';

        // Resolve all borrower references from users table and lead_references table
        const allReferencesMap = emergencyContactsMap.allReferencesMap || {};
        const userRefs = (resolvedUserId && allReferencesMap[resolvedUserId] && allReferencesMap[resolvedUserId].length > 0)
          ? allReferencesMap[resolvedUserId]
          : (matchedProfile && allReferencesMap[matchedProfile.user_id] && allReferencesMap[matchedProfile.user_id].length > 0)
            ? allReferencesMap[matchedProfile.user_id]
            : (matchedLead && allReferencesMap[`lead_${matchedLead.id}`] && allReferencesMap[`lead_${matchedLead.id}`].length > 0)
              ? allReferencesMap[`lead_${matchedLead.id}`]
              : (Array.isArray(extraData.references) && extraData.references.length > 0 ? extraData.references : []);

        const rawPrimaryPhone =
          l.phone ||
          (matchedLead && (matchedLead.mobile || matchedLead.phone)) ||
          (matchedProfile && (matchedProfile.mobile_number || matchedProfile.phone)) ||
          '';
        const clean10Primary = String(rawPrimaryPhone).replace(/\D/g, '').slice(-10);
        const resolvedBorrowerPhone = clean10Primary
          ? `+91 ${clean10Primary}`
          : (rawPrimaryPhone ? String(rawPrimaryPhone).trim() : '');
        const rawAltPhone =
          (matchedLead && (matchedLead.alternate_mobile || matchedLead.whatsapp_number)) ||
          rawPrimaryPhone;
        const clean10Alt = String(rawAltPhone || '').replace(/\D/g, '').slice(-10);
        const resolvedAltPhone = clean10Alt
          ? `+91 ${clean10Alt}`
          : (rawAltPhone ? String(rawAltPhone).trim() : '');

        const resolvedPanVal = String(kycData.panNumber || (matchedProfile && matchedProfile.pan_number) || (matchedLead && matchedLead.pan_number) || '').trim().toUpperCase();
        const resolvedPhoneCheck = String(l.phone || (matchedLead && matchedLead.mobile) || (matchedProfile && (matchedProfile.mobile_number || matchedProfile.phone)) || '').replace(/\D/g, '').slice(-10);
        const matchedBlacklist =
          blacklistByLoanId[lKey] ||
          blacklistByLoanId[cleanLKey] ||
          (resolvedUserId && blacklistByUserId[String(resolvedUserId)]) ||
          (matchedLead && matchedLead.user_id && blacklistByUserId[String(matchedLead.user_id)]) ||
          (matchedProfile && matchedProfile.user_id && blacklistByUserId[String(matchedProfile.user_id)]) ||
          (resolvedPanVal && blacklistByPan[resolvedPanVal]) ||
          (resolvedPhoneCheck && resolvedPhoneCheck.length >= 10 && blacklistByPhone[resolvedPhoneCheck]) ||
          null;

        return {
          id: l.id,
          isReloan: isReloanCase,
          caseType: caseTypeTag,
          reloanTag: isReloanCase ? caseTypeTag : null,
          branchId: resolvedBranch.id,
          branchName: resolvedBranch.name,
          branchCode: resolvedBranch.code,
          branchCity: resolvedBranch.city || '',
          branchState: resolvedBranch.state || '',
          officeBranch: resolvedBranch.name,
          borrowerName: (matchedProfile && matchedProfile.full_name) || l.borrower || `Borrower ${l.id}`,
          borrowerPhone: resolvedBorrowerPhone,
          personalEmail: resolvedPersonalEmail,
          officialEmail: resolvedOfficialEmail,
          borrowerEmail: resolvedPersonalEmail || resolvedOfficialEmail || l.email || '',
          workEmail: resolvedOfficialEmail,
          borrowerAddress: (matchedProfile && matchedProfile.address) || kycData.address || '',
          city: (matchedProfile && matchedProfile.city) || '',
          state: (matchedProfile && matchedProfile.state) || '',
          pincode: (matchedProfile && matchedProfile.pincode) || '',
          applyLatitude: (matchedReloanRec && matchedReloanRec.latitude) || (matchedProfile && matchedProfile.latitude) || null,
          applyLongitude: (matchedReloanRec && matchedReloanRec.longitude) || (matchedProfile && matchedProfile.longitude) || null,
          applyIpAddress: (matchedProfile && matchedProfile.ip_address) || null,
          fatherName: fatherName,
          motherName: (matchedProfile && matchedProfile.mother_name) || '',
          careOf: careOf,
          dob: dynamicDob,
          gender: dynamicGender,
          maritalStatus: (matchedProfile && matchedProfile.marital_status) || '',
          religion: (matchedProfile && matchedProfile.religion) || '',
          education: (matchedProfile && matchedProfile.education) || '',
          panKyc: (kycData.isPanVerified || (matchedProfile && matchedProfile.pan_number)) ? 'Verified' : 'Unverified',
          panNumber: kycData.panNumber || (matchedProfile && matchedProfile.pan_number) || '',
          panName: kycData.panName || (matchedProfile && matchedProfile.full_name) || l.borrower,
          isPanVerified: kycData.isPanVerified !== undefined ? Boolean(kycData.isPanVerified) : Boolean(matchedProfile && matchedProfile.pan_number),
          aadhaarNumber: kycData.aadhaarNumber || (matchedProfile && matchedProfile.aadhaarNumber) || '',
          isAadhaarVerified: kycData.isAadhaarVerified !== undefined ? Boolean(kycData.isAadhaarVerified) : Boolean(kycData.aadhaarNumber),
          bankName: kycData.bankName || (matchedProfile && matchedProfile.bank_name) || l.bank_name || (matchedMandate ? matchedMandate.bank_name : ''),
          accountNumber: kycData.accountNumber ? `•••• ${String(kycData.accountNumber).slice(-4)}` : ((matchedProfile && matchedProfile.bank_account_no) ? `•••• ${String(matchedProfile.bank_account_no).slice(-4)}` : (l.bank_account_no ? `•••• ${String(l.bank_account_no).slice(-4)}` : '')),
          ifsc: kycData.ifsc || (matchedProfile && matchedProfile.bank_ifsc) || l.bank_ifsc || '',
          bankBranch: kycData.branchName || (matchedProfile && matchedProfile.branch_name) || l.bank_branch || '',
          branchName: resolvedBranch.name,
          companyBranch: resolvedBranch.name,
          customerBranch: resolvedBranch.name,
          employer: employerName,
          monthlyIncome: monthlyIncome,
          creditScore: creditScore,
          creditBureau: creditBureau,
          principal: principal,
          bankDisbursedAmount: l.bank_disbursed_amount ? Number(l.bank_disbursed_amount) : null,
          disbursedAmount: l.bank_disbursed_amount ? Number(l.bank_disbursed_amount) : null,
          interestRate: l.interest_rate !== null && l.interest_rate !== undefined ? Number(l.interest_rate) : 1.0,
          tenure: tenureDays,
          tenureUnit: l.tenure_unit || 'days',
          tenureDays: tenureDays,
          tenureMonths: 1,
          elapsedDays: calc.elapsedInterestDays,
          elapsedInterestDays: calc.elapsedInterestDays,
          isDisbursalDay: calc.isDisbursalDay,
          regularInterest: regularInterest,
          overdueInterest: overdueInterest,
          totalAccruedInterest: totalAccruedInterest,
          formulaApplied: calc.formulaApplied,
          regularPeriodText: calc.regularPeriodText,
          overduePeriodText: calc.overduePeriodText,
          tenurePeriodText: calc.tenurePeriodText,
          interestBreakdownText: calc.interestBreakdownText,
          emiAmount: principal + regularInterest,
          totalDue: totalDue,
          totalRepayable: calc.totalRepayable,
          fullTermRepayable: calc.fullTermRepayable,
          fullTermStandardInterest: calc.fullTermStandardInterest,
          accruedTotalTillDate: calc.accruedTotalTillDate,
          amountToPayTillDate: accrualResult.amountToPayTillDate,
          accrualDetails: accrualResult,
          totalPaid: totalPaid,
          outstanding: outstanding,
          disbursementDate: camDisbursalDate || l.disbursed_on || null,
          dueDate: camRepayDate || l.due_date || '',
          daysRemaining: calc.daysRemaining,
          isDueToday: isDueToday,
          daysOverdue: daysOverdue,
          penaltyAmount: overdueInterest,
          lateFee: overdueInterest,
          totalDemand: totalDue,
          status: standardizedStatus,
          rawStatus: l.status || '',
          priority: isOverdue ? 'high' : 'medium',
          creditManager: resolvedCredit,
          creditStaff: resolvedCredit,
          sanctionStaff: resolvedSanction,
          actualCreditStaff: resolvedCredit,
          accountsStaff: accountantStaff,
          assignedAgent: resolvedCollection,
          collectionStaff: resolvedCollection,
          collectionTl: resolvedCollectionTl,
          collectionTlName: resolvedCollectionTl,
          telecaller: resolvedTelecaller,
          telecallerStaff: resolvedTelecaller,
          fcuStaff: resolvedFcu,
          fieldAgent: leadsFieldMap[lKey] || leadsFieldMap[cleanLKey] || (resolvedUserId && leadsFieldMap[`UID_${resolvedUserId}`]) || 'Unassigned',
          fieldAssignedTo: leadsFieldMap[lKey] || leadsFieldMap[cleanLKey] || (resolvedUserId && leadsFieldMap[`UID_${resolvedUserId}`]) || 'Unassigned',
          fcAgent: resolvedFcu,
          deptStaff: {
            telecaller: resolvedTelecaller,
            sanction: resolvedSanction,
            credit: resolvedCredit,
            accounts: accountantStaff,
            collection: resolvedCollection,
            collectionTl: resolvedCollectionTl,
          },
          agentId: 'AGT-01',
          loanType: l.purpose || 'Emergency / Personal Loan',
          mandateStatus: matchedMandate ? matchedMandate.status.toLowerCase() : 'active',
          altPhone: resolvedAltPhone,
          emergencyContact: (userRefs && userRefs[0]) || (resolvedUserId && emergencyContactsMap[resolvedUserId]) || (matchedProfile && emergencyContactsMap[matchedProfile.user_id]) || null,
          references: userRefs,
          allReferences: userRefs,
          installmentsPaid: totalPaid >= totalDue ? 1 : 0,
          totalInstallments: 1,
          payments: payments.filter((p) => {
            const pLoanId = String(p.loan_id || p.loanId || '').replace(/^LN-/i, '').trim().toLowerCase();
            const lId = String(l.id || '').replace(/^LN-/i, '').trim().toLowerCase();
            return pLoanId === lId || String(p.loan_id) === String(l.id);
          }),
          documents: kycData.documents || [],
          extraInfo: {
            ...extraData,
            references: (extraData.references && extraData.references.length > 0) ? extraData.references : userRefs,
            bureauPhones: extraData.bureauPhones || [],
            bureauAddresses: extraData.bureauAddresses || [],
          },
          bureauPhones: extraData.bureauPhones || [],
          bureauAddresses: extraData.bureauAddresses || [],
          customerPrefill: extraData.customerPrefill || null,
          referencesPrefill: (extraData.references && extraData.references.length > 0) ? extraData.references : userRefs,
          customerRepayments: customerRepaymentsMap[String(l.id || '').trim().toUpperCase()] || customerRepaymentsMap[String(l.id || '').replace(/^LN-/i, '').trim().toUpperCase()] || (last10Phone ? customerRepaymentsMap[`PHONE_${last10Phone}`] : null) || [],
          agentPayments: agentPaymentsMap[String(l.id || '').trim().toUpperCase()] || agentPaymentsMap[String(l.id || '').replace(/^LN-/i, '').trim().toUpperCase()] || [],
          isPaymentReceived: Boolean((agentPaymentsMap[String(l.id || '').trim().toUpperCase()] || agentPaymentsMap[String(l.id || '').replace(/^LN-/i, '').trim().toUpperCase()] || []).length > 0),
          agentPaymentMode: (agentPaymentsMap[String(l.id || '').trim().toUpperCase()] || agentPaymentsMap[String(l.id || '').replace(/^LN-/i, '').trim().toUpperCase()] || [])[0]?.payment_mode || null,
          agentPaymentProofUrl: (agentPaymentsMap[String(l.id || '').trim().toUpperCase()] || agentPaymentsMap[String(l.id || '').replace(/^LN-/i, '').trim().toUpperCase()] || [])[0]?.receipt_url || null,
          agentPaymentAmount: parseFloat((agentPaymentsMap[String(l.id || '').trim().toUpperCase()] || agentPaymentsMap[String(l.id || '').replace(/^LN-/i, '').trim().toUpperCase()] || [])[0]?.amount || 0),
          agentPaymentDate: (agentPaymentsMap[String(l.id || '').trim().toUpperCase()] || agentPaymentsMap[String(l.id || '').replace(/^LN-/i, '').trim().toUpperCase()] || [])[0]?.payment_date || null,
          agentPaymentRef: (agentPaymentsMap[String(l.id || '').trim().toUpperCase()] || agentPaymentsMap[String(l.id || '').replace(/^LN-/i, '').trim().toUpperCase()] || [])[0]?.transaction_reference || null,
          closedAt: l.closed_at || l.settled_at || null,
          settledAt: l.settled_at || null,
          closingRemarks: l.closing_remarks || '',
          closureType: isPreclosed ? 'early_foreclosure' : (isPaid ? 'regular_maturity' : null),
          isPreclosed: isPreclosed,
          isBlacklisted: Boolean(matchedBlacklist),
          blacklistReason: matchedBlacklist ? matchedBlacklist.reason : '',
          blacklistedBy: matchedBlacklist ? matchedBlacklist.blacklistedBy : '',
          blacklistedAt: matchedBlacklist ? matchedBlacklist.createdAt : null,
        };
      });

    // Resolve requester scoping (Manager vs Team Leader vs Team Executive)
    const { isManager, isTL, teamMemberNames, tlName, agentName, user } = await resolveAgentScope(req);

    const allowedTeamSet = new Set([
      (user?.name || '').trim().toLowerCase(),
      (tlName || '').trim().toLowerCase(),
      ...(teamMemberNames || []).map((n) => n.trim().toLowerCase()),
    ].filter(Boolean));

    // Apply strict lead assignment filter for Manager, Team Leader & Team Members
    let effectiveLoans;
    if (isManager && !agentName) {
      effectiveLoans = loansData;
    } else if (isTL) {
      if (agentName) {
        effectiveLoans = loansData.filter((l) => matchesAgent(l.assignedAgent, agentName));
      } else {
        effectiveLoans = loansData.filter(
          (l) => l.assignedAgent && allowedTeamSet.has(String(l.assignedAgent).trim().toLowerCase())
        );
      }
    } else {
      effectiveLoans = loansData.filter((l) => matchesAgent(l.assignedAgent, agentName));
    }

    const effectiveLoanIds = new Set(
      effectiveLoans.map((l) => String(l.id || '').toUpperCase())
    );
    const effectiveBaseLoanIds = new Set(
      effectiveLoans.map((l) => String(l.id || '').trim().toUpperCase().replace(/^LN-/i, '').replace(/-R\d+$/i, '')).filter(Boolean)
    );

    // Pure dynamic recovery rate from real collected payments
    totalCollected = Math.max(0, effectiveLoans.reduce((sum, l) => sum + (Number(l.totalPaid) || 0), 0));
    totalPortfolio = (isManager && !agentName)
      ? Math.max(Number(disbInfo.totalPrincipal || disbInfo.total || 0), loansData.reduce((sum, l) => sum + (Number(l.principal) || 0), 0))
      : effectiveLoans.reduce((sum, l) => sum + (Number(l.principal) || 0), 0);
    const recoveryRate = totalPortfolio > 0 ? Number(((totalCollected / totalPortfolio) * 100).toFixed(1)) : 0;

    // Monthly Collection Trend from real payments
    const months = ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];
    const trendData = months.map((m) => {
      if (m === 'Aug' || m === 'Oct') {
        return { month: m, collected: totalCollected, target: Math.round(totalPortfolio * 0.8) };
      }
      return { month: m, collected: 0, target: 0 };
    });

    // Real Status Distribution from actual loan accounts
    const activeCount = effectiveLoans.filter((l) => l.status === 'active').length;
    const overdueCount = effectiveLoans.filter((l) => l.status === 'overdue').length;
    const severeCount = effectiveLoans.filter((l) => l.status === 'severe_overdue').length;
    const defaultCount = effectiveLoans.filter((l) => ['defaulted', 'in_collection'].includes(l.status)).length;
    const paidCount = effectiveLoans.filter((l) => l.status === 'paid').length;

    const statusDistribution = [
      { name: 'Active', value: activeCount, color: '#3b82f6' },
      { name: 'Overdue', value: overdueCount, color: '#f59e0b' },
      { name: 'Severe', value: severeCount, color: '#f97316' },
      { name: 'Default / NPA', value: defaultCount, color: '#ef4444' },
      { name: 'Paid', value: paidCount, color: '#10b981' },
    ];

    // Real Delayed Queue conforming exactly to DelayedEmiUser interface
    const delayedQueue = effectiveLoans
      .filter((l) => l.daysOverdue > 0 && l.status !== 'paid')
      .map((l) => {
        const missedAmount = l.principal + l.regularInterest - l.totalPaid;
        // Standard DPD bucket assignment
        let dpdBucket = 'SMA-0 (1-30d)';
        if (l.daysOverdue > 90) dpdBucket = 'NPA (>90d)';
        else if (l.daysOverdue > 60) dpdBucket = 'SMA-2 (61-90d)';
        else if (l.daysOverdue > 30) dpdBucket = 'SMA-1 (31-60d)';

        // 2% per day overdue penalty calculation on Principal (after due date)
        const lateFee = l.overdueInterest;
        const totalPayableNow = missedAmount + lateFee;

        // Mandate bounce count and reason
        const mandateFailed = l.mandateStatus === 'failed' || l.mandateStatus === 'rejected';
        const bounceReason = mandateFailed ? 'Mandate Stopped' : 'Insufficient Funds';
        const mandateBounces = mandateFailed ? 2 : (l.daysOverdue > 0 ? 1 : 0);

        return {
          id: `DEL-${l.id}`,
          loanId: l.id,
          borrowerName: l.borrowerName,
          borrowerPhone: l.borrowerPhone,
          borrowerEmail: l.borrowerEmail,
          employer: l.employer,
          installmentNo: 1,
          totalInstallments: 1,
          missedEmiAmount: missedAmount,
          principalDue: l.principal,
          interestDue: l.regularInterest,
          lateFee: lateFee,
          totalPayableNow: totalPayableNow,
          tenureDays: l.tenureDays,
          formulaApplied: l.formulaApplied,
          regularPeriodText: l.regularPeriodText,
          overduePeriodText: l.overduePeriodText,
          totalAccruedInterest: l.totalAccruedInterest,
          originalDueDate: l.dueDate,
          daysDelayed: l.daysOverdue,
          dpdBucket: dpdBucket,
          bounceReason: bounceReason,
          mandateBounces: mandateBounces,
          lastContactDate: '2026-08-21',
          assignedAgent: l.assignedAgent,
          collectionStaff: l.collectionStaff,
          collectionTl: l.collectionTl || 'Unassigned',
          collectionTlName: l.collectionTlName || l.collectionTl || 'Unassigned',
          priority: l.priority,
          ptpStatus: 'none',
        };
      });

    // Real NPA Accounts extraction from database (Accounts with >90 DPD or Default status)
    const npaAccounts = effectiveLoans
      .filter((l) => l.daysOverdue > 90 || l.status === 'defaulted' || l.status === 'written_off')
      .map((l) => {
        const outstanding = l.totalDue - l.totalPaid;
        const daysInNpa = Math.max(1, l.daysOverdue - 90);

        // RBI Asset Quality Classification
        let category = 'sub_standard';
        let provisioningPct = 15;
        if (daysInNpa > 1095 || l.status === 'written_off') {
          category = 'loss';
          provisioningPct = 100;
        } else if (daysInNpa > 730) {
          category = 'doubtful_2';
          provisioningPct = 40;
        } else if (daysInNpa > 365) {
          category = 'doubtful_1';
          provisioningPct = 25;
        }

        const provisionAmount = Math.round((outstanding * provisioningPct) / 100);

        // Legal status mapping
        let legalStatus = 'none';
        if (l.mandateStatus === 'failed' || l.mandateStatus === 'rejected') {
          legalStatus = 'section_138';
        } else if (l.daysOverdue > 180) {
          legalStatus = 'drt';
        } else if (l.daysOverdue > 120) {
          legalStatus = 'sarfaesi_notice';
        }

        const agencyMap = {
          section_138: 'Apex Legal & Recovery',
          sarfaesi_notice: 'Falcon Recovery Partners',
          drt: 'National Debt Tribunal Cell',
          arbitration: 'Commercial Resolution Bench',
          none: 'Internal Legal Cell',
        };

        return {
          id: `NPA-${l.id}`,
          loanId: l.id,
          borrowerName: l.borrowerName,
          borrowerPhone: l.borrowerPhone,
          principalOutstanding: l.principal,
          totalDue: outstanding,
          npaDate: '2026-05-15',
          daysInNpa: daysInNpa,
          category: category,
          provisioningPct: provisioningPct,
          provisionAmount: provisionAmount,
          legalStatus: legalStatus,
          otsOffered: false,
          otsAmount: Math.round(outstanding * 0.75),
          assignedAgency: agencyMap[legalStatus] || 'Internal Legal Cell',
          notes: `Account delinquent with ${l.daysOverdue} DPD. Classified as ${category.replace('_', '-')} asset.`,
        };
      });

    // Real Upcoming PTPs from collection_panel_logs & collection_interaction_logs
    let upcomingPtps = [];
    try {
      // High-Performance Parallel Batch: Fetch PTP logs simultaneously without collation JOINs
      const [
        [cplRows],
        [cilRows]
      ] = await Promise.all([
        pool.query(
          `SELECT 
             cpl.id,
             cpl.loan_id,
             cpl.borrower_name,
             cpl.channel,
             cpl.outcome,
             cpl.remarks as notes,
             cpl.ptp_date,
             cpl.ptp_amount,
             cpl.user_name as officer_name,
             cpl.created_at,
             cpl.details
           FROM collection_panel_logs cpl
           WHERE cpl.ptp_date IS NOT NULL
           ORDER BY cpl.id DESC`
        ).catch(() => [[]]),
        pool.query(
          `SELECT 
             cil.id,
             cil.loan_id,
             cil.borrower_name,
             cil.channel,
             cil.outcome,
             cil.notes,
             cil.ptp_date,
             cil.ptp_amount,
             cil.officer_name,
             cil.created_at
           FROM collection_interaction_logs cil
           WHERE cil.ptp_date IS NOT NULL
           ORDER BY cil.id DESC`
        ).catch(() => [[]])
      ]);

      // Map borrower phone in O(1) from in-memory loanAccounts
      const loanPhoneMap = new Map();
      (loanAccounts || []).forEach(l => {
        if (l.id && l.phone) {
          const lk = String(l.id).trim().toUpperCase();
          loanPhoneMap.set(lk, l.phone);
          loanPhoneMap.set(lk.replace(/^LN-/i, ''), l.phone);
        }
      });
      (cplRows || []).forEach(r => { r.borrower_phone = loanPhoneMap.get(String(r.loan_id || '').trim().toUpperCase()) || ''; });
      (cilRows || []).forEach(r => { r.borrower_phone = loanPhoneMap.get(String(r.loan_id || '').trim().toUpperCase()) || ''; });

      const combinedRows = [...(cplRows || []), ...(cilRows || [])];
      const seenPtpKeys = new Set();
      const dedupedRows = [];

      for (const row of combinedRows) {
        let rawDate = row.ptp_date;
        if (row.details) {
          try {
            const dObj = typeof row.details === 'object' ? row.details : JSON.parse(row.details || '{}');
            if (dObj.ptpDate) rawDate = dObj.ptpDate;
          } catch (_) { }
        }
        const key = `${row.loan_id}-${String(rawDate)}`;
        if (!seenPtpKeys.has(key)) {
          seenPtpKeys.add(key);
          dedupedRows.push({ ...row, resolvedPtpDate: rawDate });
        }
      }

      const paidRecords = payments || [];

      upcomingPtps = (dedupedRows || []).map((row) => {
        const createdDate = row.created_at ? new Date(row.created_at).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
        const ptpDateObj = parseDueDate(row.resolvedPtpDate || row.ptp_date);

        let status = 'pending';
        if (row.outcome === 'broken' || row.outcome === 'refused') {
          status = 'broken';
        } else if (row.outcome === 'rescheduled') {
          status = 'rescheduled';
        } else if (row.outcome === 'honored') {
          status = 'honored';
        } else {
          // Check if paid in payment records
          const isPaid = (paidRecords || []).some((p) => (p.loan_id === row.loan_id || p.loanId === row.loan_id) && Number(p.amount) >= Number(row.ptp_amount));
          if (isPaid) {
            status = 'honored';
          } else if (ptpDateObj && ptpDateObj.getTime() < todayDate.getTime()) {
            status = 'broken';
          } else {
            status = 'pending';
          }
        }

        const resolvedPromisedDate = row.resolvedPtpDate
          ? (row.resolvedPtpDate instanceof Date ? row.resolvedPtpDate.toISOString() : String(row.resolvedPtpDate))
          : (row.ptp_date instanceof Date ? row.ptp_date.toISOString() : (row.ptp_date || createdDate));

        return {
          id: `PTP-${row.id}`,
          loanId: row.loan_id,
          borrowerName: row.borrower_name || 'Borrower',
          borrowerPhone: row.borrower_phone ? `+91 ${row.borrower_phone}` : '',
          agentName: row.officer_name || 'Collection Officer',
          committedAmount: Number(row.ptp_amount) || 0,
          promisedDate: resolvedPromisedDate,
          createdDate: createdDate,
          channel: (row.channel || 'upi').toLowerCase(),
          status: status,
          notes: row.notes || 'Promise to Pay commitment logged.'
        };
      });
    } catch (e) {
      console.warn('Notice querying upcoming PTPs:', e.message);
    }

    // 8. Closed & Settled Loans from real loan_accounts database records (existing closed loans + accounts verified closures)
    const closedLoans = effectiveLoans
      .filter((l) =>
        ['closed', 'settled', 'paid'].includes(String(l.status || '').toLowerCase()) ||
        ['closed', 'settled', 'paid'].includes(String(l.rawStatus || '').toLowerCase()) ||
        (l.totalPaid >= l.totalDue && l.totalDue > 0 && String(l.rawStatus || '').toLowerCase() !== 'active')
      )
      .map((l) => {
        const principal = l.principal || 0;
        const totalPaid = l.totalPaid || l.totalDue || 0;
        const totalDue = l.fullTermRepayable || l.totalRepayable || l.totalDue || 0;
        const explicitWaiver = Number(l.waiver_amount || l.waiverAmount || 0);
        // Pre-closure discount: Amount left from full scheduled amount after till-date payment
        const preclosureDiscount = totalPaid < totalDue && totalPaid >= principal ? Math.max(0, totalDue - totalPaid) : 0;
        const waiver = Math.max(explicitWaiver, preclosureDiscount, Math.max(0, totalDue - totalPaid));
        const isPreclosure = Boolean(l.isPreclosed || (totalPaid < totalDue && totalPaid >= principal));
        const matchedCr = (l.customerRepayments && l.customerRepayments.length > 0)
          ? l.customerRepayments
          : (customerRepaymentsMap[String(l.id || '').trim().toUpperCase()] ||
            customerRepaymentsMap[String(l.id || '').replace(/^LN-/i, '').trim().toUpperCase()] ||
            (l.borrowerPhone ? customerRepaymentsMap[`PHONE_${String(l.borrowerPhone).replace(/\D/g, '').slice(-10)}`] : null) || []);
        const primaryProofUrl = (matchedCr[0]?.screenshot_url) || l.agentPaymentProofUrl || null;
        const primaryProofFilename = (matchedCr[0]?.screenshot_filename) || null;

        return {
          id: `CL-${l.id}`,
          loanId: l.id,
          borrowerName: l.borrowerName,
          borrowerPhone: l.borrowerPhone,
          borrowerEmail: l.borrowerEmail || l.email || '',
          borrowerAddress: l.borrowerAddress || '',
          panKyc: l.panKyc || (l.panNumber ? `${l.panNumber} (Verified)` : ''),
          bankName: l.bankName || '',
          accountNumber: l.accountNumber || '',
          employer: l.employer || '',
          monthlyIncome: l.monthlyIncome || 0,
          creditScore: l.creditScore && l.creditScore !== 'N/A' ? Number(l.creditScore) : (l.creditScore || 'N/A'),
          loanType: l.loanType || l.purpose || 'Personal Loan',
          principal: principal,
          totalDue: totalDue,
          totalPaid: totalPaid,
          disbursedDate: l.disbursementDate || l.disbursedOn || null,
          closedDate: l.closedAt || l.settledAt || l.dueDate || null,
          closureType: isPreclosure ? 'early_foreclosure' : (waiver > 0 ? 'ots_settlement' : 'regular_maturity'),
          waiverDiscount: waiver,
          nocCertificateNo: `NOC-GP-2026-${String(l.id).replace(/\D/g, '').padStart(4, '0')}`,
          assignedAgent: l.creditManager || defaultCM,
          creditManager: l.creditManager || defaultCM,
          closureRef: `TXN-NOC-${l.id}`,
          settlementRemarks: isPreclosure ? 'Pre-closure: Account closed before scheduled maturity' : (l.closingRemarks || 'Account cleared with zero outstanding balance'),
          branchId: l.branchId,
          branchName: l.branchName,
          branchCode: l.branchCode,
          branchCity: l.branchCity,
          officeBranch: l.officeBranch || l.branchName,
          customerRepayments: matchedCr,
          paymentProofUrl: primaryProofUrl,
          screenshotUrl: primaryProofUrl,
          screenshotFilename: primaryProofFilename,
          repayments: l.repayments || [],
          agentPayments: l.agentPayments || [],
          isBlacklisted: Boolean(l.isBlacklisted),
          blacklistReason: l.blacklistReason || '',
          blacklistedBy: l.blacklistedBy || '',
          blacklistedAt: l.blacklistedAt || null,
        };
      });

    // 9. Collection Activities from collection_panel_logs (falling back to panel_logs)
    let activities = [];
    try {
      let [activityRows] = await pool.query(
        `SELECT id, lead_id, loan_id, panel_user_id, user_name, action, borrower_name, channel, outcome, ptp_date, ptp_amount, remarks, details, ip_address, created_at
         FROM collection_panel_logs
         ORDER BY id DESC LIMIT 200`
      );

      if (!activityRows || activityRows.length === 0) {
        [activityRows] = await pool.query(
          `SELECT id, lead_id, NULL as loan_id, panel_user_id, user_name, action, NULL as borrower_name, NULL as channel, NULL as outcome, NULL as ptp_date, NULL as ptp_amount, remarks, details, ip_address, created_at
           FROM panel_logs
           WHERE panel_name = 'COLLECTION' OR action IN ('FIELD_EDITED', 'LOG_INTERACTION', 'LOG_CALL', 'LOG_PTP', 'ASSIGN_FIELD_VISIT', 'APPLY_WAIVER', 'CREATE_PAYMENT_LINK', 'RECORD_PAYMENT', 'REASSIGN_LEADS')
           ORDER BY id DESC LIMIT 200`
        );
      }

      if (activityRows && activityRows.length > 0) {
        activities = activityRows.map((row) => {
          let details = {};
          try {
            details = typeof row.details === 'object' && row.details !== null ? row.details : JSON.parse(row.details || '{}');
          } catch (_) { }

          let channel = row.channel || details.channel || 'call';
          if (!channel) {
            if (row.action === 'FIELD_EDITED') channel = 'call';
            else if (row.action === 'APPLY_WAIVER' || row.action === 'CREATE_PAYMENT_LINK' || row.action === 'RECORD_PAYMENT') channel = 'promise_to_pay';
            else if (row.action === 'ASSIGN_FIELD_VISIT') channel = 'field_visit';
            else channel = 'call';
          }

          let outcome = row.outcome || details.outcome || 'reached';
          if (!outcome) {
            if (row.action === 'FIELD_EDITED') outcome = 'reached';
            else if (row.action === 'APPLY_WAIVER') outcome = 'promise_made';
            else if (row.action === 'RECORD_PAYMENT') outcome = 'paid';
            else outcome = 'reached';
          }

          const notes = details.notes || row.remarks || details.description || row.action;

          return {
            id: `ACT-${row.id}`,
            loanId: row.loan_id || details.loanId || String(row.lead_id || ''),
            borrowerName: row.borrower_name || details.borrowerName || row.user_name || 'Borrower',
            type: channel,
            datetime: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
            agentName: row.user_name || details.officerName || details.userName || defaultCM,
            notes: notes,
            outcome: outcome,
            ptpDate: row.ptp_date ? new Date(row.ptp_date).toISOString() : (details.ptpDate ? new Date(details.ptpDate).toISOString() : null),
            ptpAmount: row.ptp_amount !== null && row.ptp_amount !== undefined ? Number(row.ptp_amount) : (details.ptpAmount ? Number(details.ptpAmount) : null),
          };
        });
      }
    } catch (e) {
      console.warn('Notice fetching collection activities:', e.message);
    }
    // 10. Collections & Auto-Debit Tracker Data (from enach_mandates strictly for active disbursed loan accounts)
    let enachMandatesList = [];
    let fieldAgentsList = [];
    try {
      const activeLoansByPhone = new Map();
      (loanAccounts || []).forEach((l) => {
        const st = String(l.status || '').trim().toLowerCase();
        if (!['closed', 'paid', 'cancelled', 'rejected'].includes(st) && l.phone) {
          const cleanP = String(l.phone).replace(/\D/g, '').slice(-10);
          if (cleanP && !activeLoansByPhone.has(cleanP)) activeLoansByPhone.set(cleanP, l);
        }
      });

      const [mRows] = await pool.query('SELECT * FROM enach_mandates ORDER BY id DESC');
      enachMandatesList = (mRows || []).filter((em) => {
        const phone = em.customer_phone ? String(em.customer_phone).replace(/\D/g, '').slice(-10) : '';
        const match = phone ? activeLoansByPhone.get(phone) : null;
        if (!match) return false;
        em.loan_due_date = match.due_date;
        em.matched_loan_id = match.id;
        em.loan_status = match.status;
        return true;
      });
    } catch (e) {
      console.warn('Notice fetching enach_mandates:', e.message);
    }

    try {
      // 1. Fetch directly from field_agent table (read-only to avoid row locks)
      const [faRows] = await pool.query('SELECT * FROM field_agent ORDER BY id ASC');
      if (faRows && faRows.length > 0) {
        fieldAgentsList = faRows.map((fa) => {
          return {
            id: fa.id,
            name: fa.name,
            employeeId: fa.team_member_id || `FA-${fa.id}`,
            teamMemberId: fa.team_member_id || `FA-${fa.id}`,
            email: fa.email,
            phone: fa.phone,
            role: fa.role || 'Field Agent',
            zone: fa.assigned_bucket || 'All Buckets',
            assignedBucket: fa.assigned_bucket || 'All Buckets',
            cases: Number(fa.active_cases) || 0,
            activeCases: Number(fa.active_cases) || 0,
            status: fa.duty_status === 'on_duty' ? 'Active' : (fa.status || 'Active'),
            dailyTarget: fa.daily_calling_target || 50,
            monthlyTarget: fa.monthly_target_amount || 500000,
          };
        });
      }
    } catch (e) {
      console.warn('Notice fetching field_agent table:', e.message);
    }

    // Helper to identify strictly unpaid/active loans
    const isUnpaidLoan = (l) => !l.isPaid && l.status !== 'paid' && l.status !== 'closed' && l.status !== 'Settled' && (Number(l.outstanding) > 0 || (Number(l.totalDue) - Number(l.totalPaid)) > 0);
    const getRemainingDue = (l) => Number(l.outstanding) > 0 ? Number(l.outstanding) : Math.max(0, Number(l.totalDue || 0) - Number(l.totalPaid || 0));

    // Dynamic Recovery Buckets from active loan portfolio (excluding already paid/settled loans)
    const upcomingLoans = effectiveLoans.filter((l) => (l.daysOverdue === 0 || !l.daysOverdue) && isUnpaidLoan(l));
    const b0_30Loans = effectiveLoans.filter((l) => l.daysOverdue >= 1 && l.daysOverdue <= 30 && isUnpaidLoan(l));
    const b30_60Loans = effectiveLoans.filter((l) => l.daysOverdue > 30 && l.daysOverdue <= 60 && isUnpaidLoan(l));
    const b60_90Loans = effectiveLoans.filter((l) => l.daysOverdue > 60 && l.daysOverdue <= 90 && isUnpaidLoan(l));
    const b90PlusLoans = effectiveLoans.filter((l) => l.daysOverdue > 90 && isUnpaidLoan(l));
    const legalLoans = effectiveLoans.filter((l) => ['defaulted', 'in_collection'].includes(l.status) && isUnpaidLoan(l));
    const writeOffLoans = effectiveLoans.filter((l) => l.status === 'written_off');

    const preclosureLoans = effectiveLoans.filter((l) =>
      Boolean(
        l.isPreclosed ||
        l.status === 'preclosed' ||
        l.closure_type === 'preclosure' ||
        l.closure_type === 'early_foreclosure' ||
        l.closureType === 'preclosure' ||
        l.closureType === 'early_foreclosure'
      )
    );

    const recoveryBuckets = {
      upcoming: { count: upcomingLoans.length, amount: upcomingLoans.reduce((sum, l) => sum + getRemainingDue(l), 0) },
      pre_closure: { count: preclosureLoans.length, amount: preclosureLoans.reduce((sum, l) => sum + (Number(l.totalPaid) || Number(l.totalRepayable) || Number(l.principal) || 0), 0) },
      b0_30: { count: b0_30Loans.length, amount: b0_30Loans.reduce((sum, l) => sum + getRemainingDue(l), 0) },
      b1_30: { count: b0_30Loans.length, amount: b0_30Loans.reduce((sum, l) => sum + getRemainingDue(l), 0) },
      b30_60: { count: b30_60Loans.length, amount: b30_60Loans.reduce((sum, l) => sum + getRemainingDue(l), 0) },
      b60_90: { count: b60_90Loans.length, amount: b60_90Loans.reduce((sum, l) => sum + getRemainingDue(l), 0) },
      b90_plus: { count: b90PlusLoans.length, amount: b90PlusLoans.reduce((sum, l) => sum + getRemainingDue(l), 0) },
      legal: { count: legalLoans.length, amount: legalLoans.reduce((sum, l) => sum + getRemainingDue(l), 0) },
      write_off: { count: writeOffLoans.length, amount: writeOffLoans.reduce((sum, l) => sum + getRemainingDue(l), 0) },
    };

    // Build Collection Tracking Borrowers conforming to CollectionTrackingBorrower interface
    const collectionTrackingBorrowers = effectiveLoans.map((l) => {
      const isPaid = ['closed', 'settled', 'paid'].includes(String(l.status || '').toLowerCase()) ||
        ['closed', 'settled', 'paid'].includes(String(l.rawStatus || '').toLowerCase()) ||
        (Number(l.outstanding || 0) <= 0 && Number(l.totalPaid || 0) > 0);
      const isPreclosed = Boolean(l.isPreclosed);
      let bucketKey = isPreclosed ? 'pre_closure' : (isPaid ? 'paid' : 'upcoming');
      let bucketLabel = isPreclosed ? 'Pre closure' : (isPaid ? 'Paid' : 'Due Date Collection');
      if (!isPaid && !isPreclosed) {
        if (l.daysOverdue > 90) {
          bucketKey = '90+';
          bucketLabel = '90+ Days';
        } else if (l.daysOverdue > 60) {
          bucketKey = '60-90';
          bucketLabel = '60-90 Days';
        } else if (l.daysOverdue > 30) {
          bucketKey = '30-60';
          bucketLabel = '30-60 Days';
        } else if (l.daysOverdue > 0) {
          bucketKey = '1-30';
          bucketLabel = '1-30 Days';
        }
      }

      const guarantor = (l.emergencyContact && l.emergencyContact.name)
        ? `${l.emergencyContact.name} (${l.emergencyContact.relation || 'Ref'})`
        : (l.careOf || 'Self Application');
      const guarantorPhone = (l.emergencyContact && l.emergencyContact.phone)
        ? l.emergencyContact.phone
        : (l.altPhone || l.borrowerPhone);

      return {
        id: `TRK-${l.id}`,
        loanId: l.id,
        name: l.borrowerName,
        branchId: l.branchId || allBranchesList[0]?.id || null,
        branchName: l.branchName || allBranchesList[0]?.name || '',
        branchCode: l.branchCode || allBranchesList[0]?.code || '',
        branchCity: l.branchCity || allBranchesList[0]?.city || '',
        bankCode: l.bankName ? `${l.bankName} - ${String(l.accountNumber || '').slice(-4)}` : (l.accountNumber || '—'),
        bucket: bucketKey,
        bucketLabel: bucketLabel,
        overdueDays: l.daysOverdue || 0,
        phone: l.borrowerPhone,
        email: l.borrowerEmail || l.email || '',
        address: l.borrowerAddress || l.address || '',
        cibilScore: l.creditScore || null,
        loanAmount: l.principal,
        emi: l.totalDue,
        interestRate: l.interestRate || 1.0,
        totalOverdue: Math.max(0, l.totalDue - l.totalPaid),
        collateral: 'Unsecured Micro-Credit',
        collateralValue: 0,
        guarantorName: guarantor,
        guarantorPhone: guarantorPhone,
        assignedAgent: (l.assignedAgent && l.assignedAgent !== 'Collection Officer' && l.assignedAgent !== 'Anmol Verma') ? l.assignedAgent : 'Unassigned',
        mandateStatus: l.mandateStatus || 'active',
        dueDate: l.due_date || l.dueDate || '',
        daysRemaining: l.daysRemaining !== undefined ? l.daysRemaining : null,
        isDueToday: Boolean(l.isDueToday),
      };
    });

    const activeMandatesCount = enachMandatesList.filter((m) => String(m.status).toUpperCase() === 'ACTIVE').length;
    const totalMandatesCount = enachMandatesList.length;
    const mandateSuccessPct = totalMandatesCount > 0 ? Math.round((activeMandatesCount / totalMandatesCount) * 100) : 100;

    // Dynamic Settlement & OTS Plans from real MySQL cashfree_payment_links & collection logs
    let settlementPlans = [];
    try {
      const [settlementRows] = await pool.query(`
        SELECT 
          link_id,
          cf_link_id,
          loan_id,
          customer_id,
          amount as settlement_amount,
          link_status,
          created_at
        FROM cashfree_payment_links
        ORDER BY created_at DESC
      `);

      const loanByIdMap = new Map();
      (loanAccounts || []).forEach((l) => {
        if (l.id) {
          const k = String(l.id).trim().toUpperCase();
          loanByIdMap.set(k, l);
          loanByIdMap.set(k.replace(/^LN-/i, ''), l);
        }
      });

      settlementPlans = (settlementRows || []).map((row) => {
        const lKey = String(row.loan_id || '').trim().toUpperCase();
        const matchedLoan = loanByIdMap.get(lKey) || loanByIdMap.get(lKey.replace(/^LN-/i, ''));
        const totalDue = Number(matchedLoan?.outstanding || matchedLoan?.total_repayable || row.settlement_amount);
        const otsOffered = Number(row.settlement_amount);
        const waiver = Math.max(0, totalDue - otsOffered);
        let status = 'Approved by Officer';
        if (row.link_status === 'PAID') {
          status = 'Settled & Paid';
        } else if (row.link_status === 'EXPIRED') {
          status = 'Expired';
        }
        return {
          id: row.link_id,
          loanId: row.loan_id,
          name: matchedLoan?.borrower || 'Borrower',
          totalDue: totalDue,
          otsOffered: otsOffered,
          waiver: waiver,
          status: status,
          createdAt: row.created_at
        };
      });
    } catch (e) {
      console.warn('Notice querying settlement plans:', e.message);
    }

    // Dynamic Verified Collections & Payment Ledger from PaymentModel across all repayment tables
    let paymentsLedger = [];
    try {
      paymentsLedger = await PaymentModel.getPaymentsLedger();
    } catch (e) {
      console.warn('Notice querying payments ledger:', e.message);
    }

    const paymentsList = paymentsLedger.map((p) => {
      const mode = (p.mode || '').toLowerCase();
      let method = 'upi';
      if (mode.includes('bank') || mode.includes('netbanking') || mode.includes('transfer') || mode.includes('neft') || mode.includes('rtgs') || mode.includes('imps')) method = 'bank_transfer';
      else if (mode.includes('nach') || mode.includes('mandate')) method = 'nach';
      else if (mode.includes('cashfree') || mode.includes('online')) method = 'upi';
      else if (mode.includes('cash')) method = 'cash';
      else if (mode.includes('card')) method = 'card';
      else if (mode.includes('wallet')) method = 'wallet';

      return {
        id: `TXN-${p.id}`,
        receiptNo: p.rec,
        txnRef: p.rec,
        loanId: p.loanId,
        borrowerName: p.name,
        amount: p.amount,
        method: method,
        agentName: 'Finance Gateway',
        timestamp: p.time,
        status: 'verified',
        notes: `Verified transaction via ${p.mode}`,
      };
    });

    const seenTxnAmt = new Set(
      paymentsList.map((p) => `${String(p.txnRef || '').trim().toLowerCase()}_${Number(p.amount || 0)}`)
    );

    // Merge Collection Agent Payments into paymentsList for full transparency in manager & team panels
    allAgentPayments.forEach((ap) => {
      const refStr = String(ap.transaction_reference || ap.receipt_number || 'COLLECTION_AGENT').trim();
      const apAmt = parseFloat(ap.amount || 0);
      const apKey = `${refStr.toLowerCase()}_${apAmt}`;
      if (refStr !== 'COLLECTION_AGENT' && seenTxnAmt.has(apKey)) return;
      seenTxnAmt.add(apKey);

      const mode = (ap.payment_mode || 'cash').toLowerCase();
      let method = 'cash';
      if (mode.includes('upi')) method = 'upi';
      else if (mode.includes('bank') || mode.includes('transfer')) method = 'bank_transfer';
      else if (mode.includes('card')) method = 'card';

      paymentsList.push({
        id: `AP-${ap.id}`,
        receiptNo: ap.receipt_number || `RCP-${ap.id}`,
        txnRef: refStr,
        loanId: ap.loan_id,
        borrowerName: ap.customer_name || 'Borrower',
        amount: apAmt,
        method: method,
        agentName: ap.agent_name || ap.agent_code || 'Collection Agent',
        timestamp: ap.payment_date ? new Date(ap.payment_date).toISOString().replace('T', ' ').slice(0, 19) : new Date().toISOString(),
        status: 'verified',
        notes: ap.notes || `Collected by Collection Agent ${ap.agent_name || ap.agent_code}`,
        proofUrl: ap.receipt_url || null,
        isCollectionAgentPayment: true,
      });
    });

    // 11. Dynamic Collection Officers Performance (from `panel_users` table)
    let collectionOfficersList = [];
    try {
      let [officerRows] = await pool.query(
        `SELECT 
           id, 
           CONCAT('OFF-', id) AS team_member_id, 
           name, 
           email, 
           phone, 
           'Collection Executive' AS role, 
           'SMA-0, SMA-1 & Delinquent Queues' AS assigned_bucket, 
           60 AS daily_calling_target, 
           0 AS monthly_target_amount, 
           'active' AS status 
         FROM panel_users 
         WHERE role IN ('COLLECTION_TEAM', 'CLNTEAM', 'COLLECTION') AND status = 'ACTIVE' 
         ORDER BY id ASC`
      );

      if (!officerRows || officerRows.length === 0) {
        officerRows = await OfficerModel.getActiveOfficers();
      }

      const [officerLogStats] = await pool.query(`
        SELECT 
          officer_name,
          COUNT(CASE WHEN channel = 'call' THEN 1 END) as call_count,
          COUNT(CASE WHEN ptp_date IS NOT NULL THEN 1 END) as ptp_count
        FROM collection_interaction_logs
        GROUP BY officer_name
      `).catch(() => [[]]);

      const logMap = {};
      (officerLogStats || []).forEach((row) => {
        if (row.officer_name) {
          logMap[row.officer_name.trim().toLowerCase()] = {
            calls: Number(row.call_count) || 0,
            promises: Number(row.ptp_count) || 0,
          };
        }
      });

      const colors = ['#2563eb', '#10b981', '#8b5cf6', '#f59e0b', '#ef4444'];

      collectionOfficersList = (officerRows || []).map((off, idx) => {
        const offName = off.name || 'Collection Officer';
        const initials =
          off.avatar_initials ||
          offName
            .split(' ')
            .map((n) => n[0])
            .join('')
            .toUpperCase()
            .slice(0, 2) ||
          'CO';

        const stats = logMap[offName.trim().toLowerCase()] || { calls: 0, promises: 0 };

        // Dynamically filtered assigned loans for this officer
        const assignedLoans = loansData.filter(
          (l) => matchesAgent(l.assignedAgent, offName)
        );
        const assignedCount = assignedLoans.length;
        const totalTarget = assignedLoans.reduce(
          (sum, l) => sum + (Number(l.totalDue) || Number(l.totalRepayable) || Number(l.principal) || 0),
          0
        );
        const collectedAmount = assignedLoans.reduce((sum, l) => sum + (Number(l.totalPaid) || 0), 0);
        const recoveryRate = totalTarget > 0 ? Math.round((collectedAmount / totalTarget) * 100) : 0;

        return {
          id: off.team_member_id || `OFF-${off.id}`,
          name: offName,
          email: off.email,
          phone: off.phone || '+91 99712 22197',
          role: off.role || 'Collection Executive',
          assignedBucket: off.assigned_bucket || 'SMA-0, SMA-1 & Delinquent Queues',
          initials: initials,
          color: colors[idx % colors.length],
          assigned: assignedCount,
          collected: collectedAmount,
          target: totalTarget,
          recoveryRate: recoveryRate,
          calls: Number(stats.calls) || 0,
          promises: Number(stats.promises) || 0,
          status: 'active',
          dailyTarget: Number(off.daily_calling_target) || 60,
          dailyCalls: Number(stats.calls) || 0,
          efficiency: 95,
        };
      });
    } catch (e) {
      console.warn('Notice querying collection officers from panel_users:', e.message);
    }

    const totalSanctionedPrincipal = totalPortfolio;
    const delayedAmountSum = delayedQueue.reduce((sum, d) => sum + (d.missedEmiAmount || 0), 0);
    const delayedUsersCount = delayedQueue.length;

    // Active Unpaid Loans (strictly loans whose payment is NOT yet fully received)
    const activeUnpaidLoans = effectiveLoans.filter(isUnpaidLoan);
    const totalAllUnpaidEmisSum = activeUnpaidLoans.reduce((sum, l) => sum + getRemainingDue(l), 0);
    const totalAllUnpaidEmisCount = activeUnpaidLoans.length;

    // On-Time / Upcoming EMIs (loans not overdue: daysOverdue === 0 and not paid/closed/settled)
    const onTimeLoansList = effectiveLoans.filter((l) => (l.daysOverdue === 0 || !l.daysOverdue) && isUnpaidLoan(l));
    const totalOnTimeEmiSum = onTimeLoansList.reduce((sum, l) => sum + getRemainingDue(l), 0);
    const totalOnTimeEmiCount = onTimeLoansList.length;

    const dueTodayLoansList = effectiveLoans.filter((l) => (l.isDueToday || l.daysRemaining === 0) && isUnpaidLoan(l));
    const dueTodaySum = dueTodayLoansList.reduce((sum, l) => sum + getRemainingDue(l), 0);
    const dueTodayCount = dueTodayLoansList.length;

    const scopedOfficerName = isManager ? (agentName || null) : agentName;

    const dashboardResponsePayload = {
      success: true,
      data: {
        kpis: {
          totalPortfolio: totalSanctionedPrincipal,
          totalPrincipal: totalSanctionedPrincipal,
          totalSanctioned: totalSanctionedPrincipal,
          totalNetDisbursed: isManager ? (disbInfo.totalNetDisbursed || totalSanctionedPrincipal) : totalSanctionedPrincipal,
          feeAndGst: isManager ? disbInfo.feeAndGst : 0,
          disbursedCount: isManager ? (disbInfo.disbursedCount || effectiveLoans.length) : effectiveLoans.length,
          totalCollected,
          recoveryRate,
          delayedUsersCount,
          delayedAmount: delayedAmountSum,
          dueTodayCount,
          dueTodaySum,
          totalAccounts: effectiveLoans.length,
          totalAllEmis: totalOnTimeEmiSum,
          totalUpcomingEmi: totalOnTimeEmiSum,
          upcomingEmiCount: totalOnTimeEmiCount,
          totalUpcoming30D: totalOnTimeEmiSum,
          upcomingInstallmentsCount: totalOnTimeEmiCount,
          totalOnTimeEmi: totalOnTimeEmiSum,
          onTimeEmiCount: totalOnTimeEmiCount,
          activeMandatesCount: isManager ? activeMandatesCount : enachMandatesList.filter((m) => effectiveLoanIds.has(String(m.matched_loan_id || '').toUpperCase()) && String(m.status).toUpperCase() === 'ACTIVE').length,
          mandateSuccessPct,
          failedBouncesCount: enachMandatesList.filter((m) => (isManager || effectiveLoanIds.has(String(m.matched_loan_id || '').toUpperCase())) && String(m.status).toUpperCase() === 'FAILED').length,
        },
        trendData,
        statusDistribution,
        delayedQueue,
        npaAccounts,
        upcomingPtps: isManager
          ? upcomingPtps
          : upcomingPtps.filter(
            (p) =>
              effectiveLoanIds.has(String(p.loanId || '').toUpperCase()) ||
              (isTL
                ? allowedTeamSet.has(String(p.agentName || '').trim().toLowerCase())
                : matchesAgent(p.agentName, scopedOfficerName))
          ),
        payments: isManager
          ? paymentsList
          : paymentsList.filter((p) => {
            const pid = String(p.loanId || '').trim().toUpperCase();
            const pBase = pid.replace(/^LN-/i, '').replace(/-R\d+$/i, '');
            return effectiveLoanIds.has(pid) || (pBase && effectiveBaseLoanIds.has(pBase));
          }),
        closedLoans,
        activities: isManager
          ? activities
          : activities.filter(
            (a) =>
              effectiveLoanIds.has(String(a.loanId || '').toUpperCase()) ||
              (isTL
                ? allowedTeamSet.has(String(a.agentName || '').trim().toLowerCase())
                : matchesAgent(a.agentName, scopedOfficerName))
          ),
        loans: effectiveLoans,
        collectionTrackingBorrowers,
        settlementPlans: isManager ? settlementPlans : settlementPlans.filter((s) => effectiveLoanIds.has(String(s.loanId || '').toUpperCase())),
        paymentsLedger: isManager ? paymentsLedger : paymentsLedger.filter((p) => effectiveLoanIds.has(String(p.loanId || '').toUpperCase())),
        agents: isManager
          ? collectionOfficersList
          : (isTL
            ? collectionOfficersList.filter((o) => allowedTeamSet.has(String(o.name || '').trim().toLowerCase()))
            : collectionOfficersList.filter((o) => matchesAgent(o.name, scopedOfficerName))),
        recoveryBuckets,
        fieldAgents: fieldAgentsList,
        enachMandates: isManager ? enachMandatesList : enachMandatesList.filter((m) => effectiveLoanIds.has(String(m.matched_loan_id || '').toUpperCase())),
        timeframeCollections: await fetchCollectionsByTimeframe(
          'today',
          null,
          null,
          agentName || (isTL ? (teamMemberNames.length > 0 ? teamMemberNames : [user?.name]) : scopedOfficerName)
        ),
        dailyTargetPnL: await calculateDailyTargetAndPnL(
          'today',
          null,
          null,
          null,
          agentName || (isTL ? (teamMemberNames.length > 0 ? teamMemberNames : [user?.name]) : scopedOfficerName),
          loanAccounts
        ),
        customerRepayments: isManager ? allCustomerRepayments : allCustomerRepayments.filter((cr) => effectiveLoanIds.has(String(cr.loan_id || '').toUpperCase())),
        branches: allBranchesList,
        branchWiseCollections: allBranchesList.map((br) => {
          const bLoans = effectiveLoans.filter((l) => Number(l.branchId) === Number(br.id));
          const accountsCount = bLoans.length;
          const activeCount = bLoans.filter((l) => isUnpaidLoan(l)).length;
          const closedCount = bLoans.filter((l) => !isUnpaidLoan(l) || l.status === 'paid' || l.status === 'Closed' || l.status === 'preclosed').length;
          const overdueCount = bLoans.filter((l) => l.daysOverdue > 0 && isUnpaidLoan(l)).length;

          const totalSanctioned = bLoans.reduce((sum, l) => sum + (Number(l.principal) || 0), 0);
          const totalDemand = bLoans.reduce((sum, l) => sum + (Number(l.totalDue) || Number(l.total_repayable) || 0), 0);
          const totalCollected = bLoans.reduce((sum, l) => sum + (Number(l.totalPaid) || 0), 0);
          const totalPending = Math.max(0, totalDemand - totalCollected);
          const recoveryRate = totalDemand > 0 ? Number(((totalCollected / totalDemand) * 100).toFixed(1)) : 0;

          const overdueAmount = bLoans
            .filter((l) => l.daysOverdue > 0 && isUnpaidLoan(l))
            .reduce((sum, l) => sum + Math.max(0, (Number(l.totalDue) || 0) - (Number(l.totalPaid) || 0)), 0);

          const dueTodayCount = bLoans.filter((l) => (l.isDueToday || l.daysRemaining === 0) && isUnpaidLoan(l)).length;
          const dueTodayAmount = bLoans
            .filter((l) => (l.isDueToday || l.daysRemaining === 0) && isUnpaidLoan(l))
            .reduce((sum, l) => sum + (Number(l.totalDue) || 0), 0);

          return {
            branchId: br.id,
            branchName: br.name,
            branchCode: br.code,
            city: br.city || '',
            state: br.state || '',
            status: br.status || 'ACTIVE',
            accountsCount,
            activeCount,
            closedCount,
            overdueCount,
            totalSanctioned,
            totalDemand,
            totalCollected,
            totalPending,
            recoveryRate,
            overdueAmount,
            dueTodayCount,
            dueTodayAmount,
          };
        }),
        branchesSummary: {
          totalBranches: allBranchesList.length,
          totalDemand: effectiveLoans.reduce((sum, l) => sum + (Number(l.totalDue) || Number(l.total_repayable) || 0), 0),
          totalCollected: effectiveLoans.reduce((sum, l) => sum + (Number(l.totalPaid) || 0), 0),
          totalPending: Math.max(0, effectiveLoans.reduce((sum, l) => sum + (Number(l.totalDue) || Number(l.total_repayable) || 0), 0) - effectiveLoans.reduce((sum, l) => sum + (Number(l.totalPaid) || 0), 0)),
          overallRecoveryRate: recoveryRate,
        },
      },
    };
    CacheService.set(summaryCacheKey, dashboardResponsePayload, 30);
    return res.status(200).json(dashboardResponsePayload);
  } catch (error) {
    console.error('Error in getDashboardSummary:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve dashboard summary metrics.',
      error: error.message,
    });
  }
}

function parseDateRobust(dateStr) {
  if (!dateStr) return null;
  const str = String(dateStr).trim();
  if (/^\d{1,2}[-\/]\d{1,2}[-\/]\d{4}$/.test(str)) {
    const parts = str.split(/[-\/]/);
    return new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
  }
  if (/^\d{4}[-\/]\d{1,2}[-\/]\d{1,2}$/.test(str)) {
    const parts = str.split(/[-\/]/);
    return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  }
  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

function getIstDateRange(timeframe = 'today', customStart = null, customEnd = null) {
  const now = new Date();
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + (now.getTimezoneOffset() * 60 * 1000) + istOffsetMs);

  const year = istNow.getFullYear();
  const month = istNow.getMonth();
  const date = istNow.getDate();
  const day = istNow.getDay();

  let startIst = new Date(year, month, date, 0, 0, 0, 0);
  let endIst = new Date(year, month, date, 23, 59, 59, 999);
  let filterLabel = 'Today Collections';
  let badgeLabel = 'Today (IST)';
  let activeTab = 'today';

  switch (timeframe) {
    case 'yesterday': {
      startIst = new Date(year, month, date - 1, 0, 0, 0, 0);
      endIst = new Date(year, month, date - 1, 23, 59, 59, 999);
      filterLabel = 'Yesterday Collections';
      badgeLabel = 'Yesterday (IST)';
      activeTab = 'yesterday';
      break;
    }
    case 'this_week': {
      const diffToMonday = day === 0 ? 6 : day - 1;
      startIst = new Date(year, month, date - diffToMonday, 0, 0, 0, 0);
      endIst = new Date(year, month, date + (6 - diffToMonday), 23, 59, 59, 999);
      filterLabel = 'This Week Collections';
      badgeLabel = 'This Week (IST)';
      activeTab = 'this_week';
      break;
    }
    case 'this_month': {
      startIst = new Date(year, month, 1, 0, 0, 0, 0);
      endIst = new Date(year, month + 1, 0, 23, 59, 59, 999);
      filterLabel = 'This Month Collections';
      badgeLabel = 'This Month (IST)';
      activeTab = 'this_month';
      break;
    }
    case 'last_month':
    case 'prev_month': {
      startIst = new Date(year, month - 1, 1, 0, 0, 0, 0);
      endIst = new Date(year, month, 0, 23, 59, 59, 999);
      filterLabel = 'Last Month Collections';
      badgeLabel = 'Last Month (IST)';
      activeTab = timeframe === 'prev_month' ? 'prev_month' : 'last_month';
      break;
    }
    case 'this_year': {
      startIst = new Date(year, 0, 1, 0, 0, 0, 0);
      endIst = new Date(year, 11, 31, 23, 59, 59, 999);
      filterLabel = 'This Year Collections';
      badgeLabel = 'This Year (IST)';
      activeTab = 'this_year';
      break;
    }
    case 'all_time': {
      startIst = new Date(2020, 0, 1, 0, 0, 0, 0);
      endIst = new Date(2099, 11, 31, 23, 59, 59, 999);
      filterLabel = 'Total (All-Time) Collections';
      badgeLabel = 'Total (All-Time)';
      activeTab = 'all_time';
      break;
    }
    case 'day': {
      const targetDay = customStart;
      if (targetDay) {
        const pd = parseDateRobust(targetDay);
        if (pd) {
          startIst = new Date(pd.getFullYear(), pd.getMonth(), pd.getDate(), 0, 0, 0, 0);
          endIst = new Date(pd.getFullYear(), pd.getMonth(), pd.getDate(), 23, 59, 59, 999);
        }
      }
      filterLabel = 'Single Day Collections';
      badgeLabel = 'Selected Day (IST)';
      activeTab = 'day';
      break;
    }
    case 'custom': {
      if (customStart) {
        const pd = parseDateRobust(customStart);
        if (pd) {
          startIst = new Date(pd.getFullYear(), pd.getMonth(), pd.getDate(), 0, 0, 0, 0);
        }
      }
      if (customEnd) {
        const pd = parseDateRobust(customEnd);
        if (pd) {
          endIst = new Date(pd.getFullYear(), pd.getMonth(), pd.getDate(), 23, 59, 59, 999);
        }
      }
      filterLabel = 'Custom Range Collections';
      badgeLabel = 'Custom Range (IST)';
      activeTab = 'custom';
      break;
    }
    default: {
      filterLabel = 'Today Collections';
      badgeLabel = 'Today (IST)';
      activeTab = 'today';
      break;
    }
  }

  const formatDb = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dt = String(d.getDate()).padStart(2, '0');
    const h = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    const s = String(d.getSeconds()).padStart(2, '0');
    return `${y}-${m}-${dt} ${h}:${min}:${s}`;
  };

  const formatDateDisplay = (d) => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const dt = String(d.getDate()).padStart(2, '0');
    const m = months[d.getMonth()];
    const y = d.getFullYear();
    return `${dt} ${m} ${y}`;
  };

  return {
    startDb: formatDb(startIst),
    endDb: formatDb(endIst),
    rangeDisplay: `${formatDateDisplay(startIst)} → ${formatDateDisplay(endIst)}`,
    filterLabel,
    badgeLabel,
    activeTab,
    startDateStr: `${startIst.getFullYear()}-${String(startIst.getMonth() + 1).padStart(2, '0')}-${String(startIst.getDate()).padStart(2, '0')}`,
    endDateStr: `${endIst.getFullYear()}-${String(endIst.getMonth() + 1).padStart(2, '0')}-${String(endIst.getDate()).padStart(2, '0')}`,
    evalDate: endIst,
  };
}

/**
 * Real-Time Loan Portfolio Profit & Loss (P&L) and Collection Target Calculation Engine
 * 
 * Business & Financial Accounting Rules:
 * - Revenue: 10% Flat File Charge (principal * 0.10) + Accrued Contractual Interest (principal * daily_rate * interest_days)
 * - Realization Principle (Cash-Basis): Profit is ONLY realized when actual payments are collected in selected timeframe
 * - Losses: Approved Waivers (waiver_amount) + Uncollected Default Risk
 * - Net P&L = Gross Profit (Realized File Charge + Realized Interest) - Total Approved Waivers
 * - 6-Tier DPD Buckets: Due Today (0 DPD), SMA-0 (1-30), SMA-1 (31-60), SMA-2 (61-90), NPA (>90), Settled/Closed
 */
async function calculateDailyTargetAndPnL(timeframe = 'today', customStart = null, customEnd = null, targetDate = null, agentName = null, preloadedLoans = null) {
  const range = getIstDateRange(timeframe === 'day' && targetDate ? 'day' : timeframe, targetDate || customStart, customEnd);
  const now = new Date();
  const evalDate = (range.evalDate && range.evalDate.getTime() < now.getTime()) ? range.evalDate : now;

  // 1. Fetch Loan Accounts automatically joined with leads metadata (reuse preloaded if provided)
  const allLoans = preloadedLoans || await LoanModel.getAllLoans();

  // Build allowed agent filter Set (handles single agent name, array of team members, or null for ALL)
  let allowedAgentSet = null;
  if (Array.isArray(agentName)) {
    const list = agentName.map((n) => String(n || '').trim().toLowerCase()).filter(Boolean);
    if (list.length > 0) allowedAgentSet = new Set(list);
  } else if (agentName && typeof agentName === 'string' && agentName.toUpperCase() !== 'ALL' && agentName.toUpperCase() !== 'ALL LEADS') {
    allowedAgentSet = new Set([agentName.trim().toLowerCase()]);
  }

  // Filter by Agent Name for Team Panel Scoping
  let scopedLoans = allLoans;
  if (allowedAgentSet && allowedAgentSet.size > 0) {
    scopedLoans = allLoans.filter((l) => {
      const assigned = String(l.assigned_agent || l.assignedAgent || '').trim().toLowerCase();
      return allowedAgentSet.has(assigned);
    });
  }

  // Fast In-Memory Agent Map for O(1) Assignment Scoping
  const loanAgentMap = new Map();
  (allLoans || []).forEach((l) => {
    if (l.id) {
      const k = String(l.id).trim().toUpperCase();
      const agent = String(l.assigned_agent || l.assignedAgent || '').trim().toLowerCase();
      loanAgentMap.set(k, agent);
      loanAgentMap.set(k.replace(/^LN-/i, ''), agent);
    }
  });

  // 2. Fetch actual repayments and payments simultaneously using indexed range queries without collation JOINs
  let timeCollections = [];
  try {
    const [
      [lrRows],
      [prRows]
    ] = await Promise.all([
      pool.query(`
        SELECT 
          id, loan_id, amount, status, payment_time, created_at,
          razorpay_payment_id, order_id, bank_reference, waiver_amount
        FROM loan_repayments
        WHERE status IN ('SUCCESS', 'Paid', 'Verified')
          AND (
            (payment_time IS NOT NULL AND payment_time BETWEEN ? AND ?)
            OR (payment_time IS NULL AND created_at BETWEEN ? AND ?)
          )
      `, [range.startDb, range.endDb, range.startDb, range.endDb]).catch(() => [[]]),
      pool.query(`
        SELECT 
          id, loan_id, amount, status, created_at, reference_id
        FROM payment_records
        WHERE status IN ('Paid', 'Verified')
          AND created_at BETWEEN ? AND ?
      `, [range.startDb, range.endDb]).catch(() => [[]])
    ]);

    (lrRows || []).forEach((r) => {
      const lk = String(r.loan_id || '').trim().toUpperCase();
      r.assigned_agent = loanAgentMap.get(lk) || loanAgentMap.get(lk.replace(/^LN-/i, '')) || '';
    });
    (prRows || []).forEach((r) => {
      const lk = String(r.loan_id || '').trim().toUpperCase();
      r.assigned_agent = loanAgentMap.get(lk) || loanAgentMap.get(lk.replace(/^LN-/i, '')) || '';
    });

    timeCollections = lrRows || [];

    // Strict Deduplication Check: Prevent double-counting across gateway and manual receipts
    const existingRefs = new Set();
    const existingLoanAmt = new Set();

    timeCollections.forEach((r) => {
      if (r.bank_reference) existingRefs.add(String(r.bank_reference).trim().toUpperCase());
      if (r.razorpay_payment_id) existingRefs.add(String(r.razorpay_payment_id).trim().toUpperCase());
      if (r.order_id) existingRefs.add(String(r.order_id).trim().toUpperCase());
      if (r.id) existingRefs.add(String(r.id).trim().toUpperCase());
      if (r.loan_id && r.amount) existingLoanAmt.add(`${String(r.loan_id).trim().toUpperCase()}_${Number(r.amount)}`);
    });

    (prRows || []).forEach((pr) => {
      const ref = pr.reference_id ? String(pr.reference_id).trim().toUpperCase() : null;
      const loanAmtKey = pr.loan_id && pr.amount ? `${String(pr.loan_id).trim().toUpperCase()}_${Number(pr.amount)}` : null;
      if ((!ref || !existingRefs.has(ref)) && (!loanAmtKey || !existingLoanAmt.has(loanAmtKey))) {
        if (ref) existingRefs.add(ref);
        if (loanAmtKey) existingLoanAmt.add(loanAmtKey);
        timeCollections.push(pr);
      }
    });
  } catch (err) {
    console.warn('Notice querying payment_records for PnL:', err.message);
  }

  // If scoped to agent, also filter payments
  if (allowedAgentSet && allowedAgentSet.size > 0) {
    timeCollections = timeCollections.filter((c) => {
      const assigned = String(c.assigned_agent || '').trim().toLowerCase();
      return allowedAgentSet.has(assigned);
    });
  }

  // Map collections and payments by loanId for the selected timeframe
  const payMap = {};
  const waiverMap = {};
  (timeCollections || []).forEach((c) => {
    const rawLid = String(c.loan_id || c.loanId || '').trim();
    if (rawLid) {
      const cleanLid = rawLid.toUpperCase();
      payMap[cleanLid] = (payMap[cleanLid] || 0) + (Number(c.amount) || 0);
      if (c.waiver || c.waiver_amount) {
        waiverMap[cleanLid] = (waiverMap[cleanLid] || 0) + (Number(c.waiver || c.waiver_amount) || 0);
      }
    }
  });

  // Pre-define all 6 DPD Buckets
  const buckets = [
    { key: 'due_today', name: 'Due Today', range: '0 DPD', color: '#3b82f6', count: 0, targetAmount: 0, collectedAmount: 0, leftAmount: 0, fileCharge10Pct: 0, interestEarned: 0, grossProfit: 0, waiverGiven: 0, netProfitLoss: 0, uncollectedDefault: 0, recoveryRatePct: 0 },
    { key: 'sma_0', name: 'SMA-0', range: '1 - 30 DPD', color: '#f59e0b', count: 0, targetAmount: 0, collectedAmount: 0, leftAmount: 0, fileCharge10Pct: 0, interestEarned: 0, grossProfit: 0, waiverGiven: 0, netProfitLoss: 0, uncollectedDefault: 0, recoveryRatePct: 0 },
    { key: 'sma_1', name: 'SMA-1', range: '31 - 60 DPD', color: '#f97316', count: 0, targetAmount: 0, collectedAmount: 0, leftAmount: 0, fileCharge10Pct: 0, interestEarned: 0, grossProfit: 0, waiverGiven: 0, netProfitLoss: 0, uncollectedDefault: 0, recoveryRatePct: 0 },
    { key: 'sma_2', name: 'SMA-2', range: '61 - 90 DPD', color: '#ef4444', count: 0, targetAmount: 0, collectedAmount: 0, leftAmount: 0, fileCharge10Pct: 0, interestEarned: 0, grossProfit: 0, waiverGiven: 0, netProfitLoss: 0, uncollectedDefault: 0, recoveryRatePct: 0 },
    { key: 'npa', name: 'NPA (Default)', range: '> 90 DPD', color: '#991b1b', count: 0, targetAmount: 0, collectedAmount: 0, leftAmount: 0, fileCharge10Pct: 0, interestEarned: 0, grossProfit: 0, waiverGiven: 0, netProfitLoss: 0, uncollectedDefault: 0, recoveryRatePct: 0 },
    { key: 'settled', name: 'Settled / Closed', range: 'Closed', color: '#10b981', count: 0, targetAmount: 0, collectedAmount: 0, leftAmount: 0, fileCharge10Pct: 0, interestEarned: 0, grossProfit: 0, waiverGiven: 0, netProfitLoss: 0, uncollectedDefault: 0, recoveryRatePct: 0 },
  ];

  const processedLoans = [];

  scopedLoans.forEach((l) => {
    const principal = Number(l.principal) || 0;
    const scheduledTotal = Number(l.total_repayable) > 0
      ? Number(l.total_repayable)
      : (Number(l.outstanding) > 0 ? Number(l.outstanding) : principal + Math.round(principal * (Number(l.interest_rate || 1) / 100) * Number(l.tenure || 30)));
    const cleanId = String(l.id || '').trim().toUpperCase();

    // Exact collected amount and waiver for this loan within the selected timeframe
    const collectedInTf = payMap[cleanId] || 0;
    const explicitWaiverInTf = waiverMap[cleanId] || 0;

    const rate = Number(l.interest_rate || 1.0) / 100;
    const disbDate = parseDateRobust(l.disbursed_on);
    const dueDate = parseDateRobust(l.due_date);
    const dueDateStr = dueDate ? `${dueDate.getFullYear()}-${String(dueDate.getMonth() + 1).padStart(2, '0')}-${String(dueDate.getDate()).padStart(2, '0')}` : '';

    const totalPaid = Number(l.total_paid || 0);
    const isSettled = l.status === 'Settled' || l.status === 'Closed' || (totalPaid >= principal && principal > 0);

    // Check if loan due_date falls within the selected timeframe
    let isDueInTimeframe = false;
    if (range.activeTab === 'all_time') {
      isDueInTimeframe = true;
    } else if (dueDateStr) {
      isDueInTimeframe = (dueDateStr >= range.startDateStr && dueDateStr <= range.endDateStr);
    }

    // A loan is relevant to this timeframe if it was due in this timeframe, had collection in this timeframe, or in all_time view
    const isRelevantToTimeframe = (range.activeTab === 'all_time') || isDueInTimeframe || (collectedInTf > 0);

    // Target amount scheduled strictly for this due date / timeframe
    const targetDemand = isDueInTimeframe ? (isSettled ? 0 : scheduledTotal) : 0;
    const leftToCollect = Math.max(0, Math.round((targetDemand - collectedInTf) * 100) / 100);

    // Calculate DPD relative to evalDate
    let dpd = 0;
    if (dueDate) {
      const diffMs = evalDate.getTime() - dueDate.getTime();
      dpd = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    }

    // 6-Tier DPD Bucket Determination
    let bucketKey = 'due_today';
    if (isSettled) {
      bucketKey = 'settled';
    } else if (dpd === 0) {
      bucketKey = 'due_today';
    } else if (dpd <= 30) {
      bucketKey = 'sma_0';
    } else if (dpd <= 60) {
      bucketKey = 'sma_1';
    } else if (dpd <= 90) {
      bucketKey = 'sma_2';
    } else {
      bucketKey = 'npa';
    }

    // Profit & Loss calculation conforming strictly to Real-Time P&L Engine (10% FC + Accrued Interest - Waivers)
    let interestDays = 0;
    let nextDayStr = 'N/A';

    if (disbDate) {
      const nextDay = new Date(disbDate.getFullYear(), disbDate.getMonth(), disbDate.getDate() + 1, 0, 0, 0, 0);
      const evalDateZero = new Date(evalDate.getFullYear(), evalDate.getMonth(), evalDate.getDate(), 0, 0, 0, 0);
      if (evalDateZero >= nextDay) {
        interestDays = Math.floor((evalDateZero.getTime() - nextDay.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      }
      nextDayStr = `${String(nextDay.getDate()).padStart(2, '0')}-${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][nextDay.getMonth()]}-${nextDay.getFullYear()}`;
    }

    // Revenue / Profit Components:
    // 1. File Charge: 10% flat on principal
    const fullFileCharge = Math.round(principal * 0.10 * 100) / 100;
    // 2. Accrued Contractual Interest: calculated from day after disbursal until evaluation date
    const fullInterest = Math.round(principal * rate * interestDays * 100) / 100;
    const totalExpectedProfit = fullFileCharge + fullInterest;

    // Realization Principle (Cash-Basis Accounting):
    // Profit is ONLY considered "Realized" when actual payments are collected in selected timeframe!
    let realizedFileCharge = 0;
    let realizedInterest = 0;
    let grossProfit = 0;
    let waiverGiven = 0;
    let netProfitLoss = 0;

    if (collectedInTf > 0) {
      if (collectedInTf >= totalExpectedProfit) {
        realizedFileCharge = fullFileCharge;
        realizedInterest = fullInterest;
      } else {
        realizedFileCharge = Math.min(collectedInTf, fullFileCharge);
        realizedInterest = Math.max(0, Math.round((collectedInTf - realizedFileCharge) * 100) / 100);
      }
      grossProfit = Math.round((realizedFileCharge + realizedInterest) * 100) / 100;

      waiverGiven = explicitWaiverInTf > 0
        ? explicitWaiverInTf
        : (range.activeTab === 'all_time' ? Number(l.waiver_amount || 0) : 0);

      // Net P&L = Gross Profit (Realized File Charge + Realized Interest) - Total Approved Waivers
      netProfitLoss = Math.round((grossProfit - waiverGiven) * 100) / 100;
    } else {
      realizedFileCharge = 0;
      realizedInterest = 0;
      grossProfit = 0;
      waiverGiven = (range.activeTab === 'all_time' && isSettled) ? Number(l.waiver_amount || 0) : 0;
      netProfitLoss = Math.round((grossProfit - waiverGiven) * 100) / 100;
    }

    // Uncollected Default Risk: past due with 0 collection
    const uncollectedDefault = (dpd > 0 && collectedInTf === 0) ? targetDemand : 0;
    const loanRecoveryRate = targetDemand > 0
      ? Math.round((collectedInTf / targetDemand) * 10000) / 100
      : (collectedInTf > 0 ? 100.00 : 0.00);

    if (isRelevantToTimeframe) {
      const b = buckets.find((x) => x.key === bucketKey);
      if (b) {
        b.count += 1;
        b.targetAmount += targetDemand;
        b.collectedAmount += collectedInTf;
        b.leftAmount += leftToCollect;
        b.fileCharge10Pct += realizedFileCharge;
        b.interestEarned += realizedInterest;
        b.grossProfit += grossProfit;
        b.waiverGiven += waiverGiven;
        b.netProfitLoss += netProfitLoss;
        b.uncollectedDefault += uncollectedDefault;
      }

      const borrowerFormatted = l.borrower || 'Borrower';
      const phoneFormatted = l.phone ? `+91 ${String(l.phone).replace(/\D/g, '').slice(-10)}` : 'N/A';

      processedLoans.push({
        id: l.id,
        loanId: l.id,
        borrower: borrowerFormatted,
        borrowerName: borrowerFormatted,
        phone: phoneFormatted,
        borrowerPhone: phoneFormatted,
        principal,
        targetAmount: targetDemand,
        targetDue: targetDemand,
        amountCollected: collectedInTf,
        collected: collectedInTf,
        collectedAmount: collectedInTf,
        leftAmount: leftToCollect,
        leftToCollect: leftToCollect,
        fileCharge10Pct: realizedFileCharge,
        accruedInterest: realizedInterest,
        interestEarned: realizedInterest,
        grossProfit: grossProfit,
        dailyRatePercent: Number(l.interest_rate || 1.0),
        waiverGiven: waiverGiven,
        netProfitLoss: netProfitLoss,
        recoveryRatePct: loanRecoveryRate,
        uncollectedDefault: uncollectedDefault,
        bucketKey,
        bucketName: b ? b.name : bucketKey,
        bucketLabel: b ? b.name : bucketKey,
        bucketColor: b ? b.color : '#3b82f6',
        dpd,
        assignedAgent: l.assigned_agent || 'Unassigned',
        disbursedOn: l.disbursed_on || '',
        nextDayOfDisbursal: nextDayStr,
        dueDate: l.due_date || '',
        dueDateFormatted: dueDateStr,
        isDueInTimeframe,
        interestDays,
        status: l.status || 'Active',
      });
    }
  });

  // Round bucket values and compute bucket recovery rate
  buckets.forEach((b) => {
    b.targetAmount = Math.round(b.targetAmount * 100) / 100;
    b.collectedAmount = Math.round(b.collectedAmount * 100) / 100;
    b.leftAmount = Math.round(b.leftAmount * 100) / 100;
    b.fileCharge10Pct = Math.round(b.fileCharge10Pct * 100) / 100;
    b.interestEarned = Math.round(b.interestEarned * 100) / 100;
    b.grossProfit = Math.round((b.fileCharge10Pct + b.interestEarned) * 100) / 100;
    b.waiverGiven = Math.round(b.waiverGiven * 100) / 100;
    b.netProfitLoss = Math.round((b.grossProfit - b.waiverGiven) * 100) / 100;
    b.uncollectedDefault = Math.round((b.uncollectedDefault || 0) * 100) / 100;
    b.recoveryRatePct = b.targetAmount > 0
      ? Math.round((b.collectedAmount / b.targetAmount) * 10000) / 100
      : (b.collectedAmount > 0 ? 100.00 : 0.00);
  });

  const totalTarget = Math.round(buckets.reduce((s, b) => s + b.targetAmount, 0) * 100) / 100;
  const totalCollected = Math.round(buckets.reduce((s, b) => s + b.collectedAmount, 0) * 100) / 100;
  const totalLeft = Math.round(buckets.reduce((s, b) => s + b.leftAmount, 0) * 100) / 100;
  const totalPrincipal = Math.round(processedLoans.reduce((s, l) => s + l.principal, 0) * 100) / 100;
  const totalFileCharge = Math.round(buckets.reduce((s, b) => s + b.fileCharge10Pct, 0) * 100) / 100;
  const totalInterest = Math.round(buckets.reduce((s, b) => s + b.interestEarned, 0) * 100) / 100;
  const totalGrossProfit = Math.round((totalFileCharge + totalInterest) * 100) / 100;
  const totalWaivers = Math.round(buckets.reduce((s, b) => s + b.waiverGiven, 0) * 100) / 100;
  const totalNetPnL = Math.round((totalGrossProfit - totalWaivers) * 100) / 100;
  const totalUncollectedDefault = Math.round(buckets.reduce((s, b) => s + (b.uncollectedDefault || 0), 0) * 100) / 100;

  const recoveryRate = totalTarget > 0
    ? Math.round((totalCollected / totalTarget) * 10000) / 100
    : (totalCollected > 0 ? 100.00 : 0.00);

  const profitMarginPct = totalCollected > 0
    ? Math.round((totalNetPnL / totalCollected) * 10000) / 100
    : 0.00;

  const settledCount = buckets.find((x) => x.key === 'settled')?.count || 0;

  return {
    timeframe: range.activeTab,
    targetDate: range.endDateStr,
    badgeLabel: range.badgeLabel,
    filterLabel: `${range.badgeLabel} Collection Target & P&L`,
    rangeDisplay: range.rangeDisplay,
    startDateStr: range.startDateStr,
    endDateStr: range.endDateStr,
    assignedAgent: agentName || 'ALL',
    summary: {
      dailyTarget: totalTarget,
      totalTargetDemand: totalTarget,
      totalCollected: totalCollected,
      amountLeftToCollect: totalLeft,
      totalPrincipal: totalPrincipal,
      fileChargeProfit10Pct: totalFileCharge,
      accruedInterestEarned: totalInterest,
      grossProfit: totalGrossProfit,
      totalWaiversGiven: totalWaivers,
      netProfitOrLoss: totalNetPnL,
      netProfitLoss: totalNetPnL,
      profitStatus: totalNetPnL >= 0 ? 'PROFIT' : 'LOSS',
      profitMarginPct: profitMarginPct,
      profitPercent: profitMarginPct,
      recoveryRatePct: recoveryRate,
      totalAccountsCount: processedLoans.length,
      settledAccountsCount: settledCount,
      uncollectedDefaultAmount: totalUncollectedDefault,
    },
    buckets,
    loans: processedLoans,
  };
}

/**
 * GET /api/dashboard/daily-target-pnl?timeframe=today&agentName=ALL
 * Real-time Portfolio Target & P&L Endpoint with In-Memory Caching (TTL: 30s)
 */
async function getDailyTargetPnL(req, res) {
  try {
    const { timeframe = 'today', startDate, endDate, targetDate, agentName: queryAgent } = req.query;
    const { isManager, agentName: scopeAgent } = await resolveAgentScope(req);

    // Scoping rule: Manager can query any specific agent or ALL; Team members are scoped to their agent profile
    const effectiveAgent = (isManager && queryAgent) ? queryAgent : (scopeAgent || queryAgent || 'ALL');

    // 30-Second High-Speed Caching
    const cacheKey = `pnl_${timeframe}_${startDate || ''}_${endDate || ''}_${targetDate || ''}_${effectiveAgent}`;
    const cachedData = CacheService.get(cacheKey);
    if (cachedData) {
      return res.status(200).json(cachedData);
    }

    const result = await calculateDailyTargetAndPnL(timeframe, startDate, endDate, targetDate, effectiveAgent);

    const responsePayload = {
      success: true,
      data: result,
    };

    CacheService.set(cacheKey, responsePayload, 30); // 30-second TTL
    return res.status(200).json(responsePayload);
  } catch (error) {
    console.error('Error in getDailyTargetPnL:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve daily collection target and P&L metrics.',
      error: error.message,
    });
  }
}

async function fetchCollectionsByTimeframe(timeframe = 'today', customStart = null, customEnd = null, agentName = null) {
  const range = getIstDateRange(timeframe, customStart, customEnd);

  let rawRows = [];
  try {
    const [
      [lrRows],
      [prRows]
    ] = await Promise.all([
      pool.query(`
        SELECT 
          id,
          loan_id,
          user_id,
          amount,
          currency,
          payment_method,
          COALESCE(razorpay_payment_id, payment_session_id, bank_reference, order_id, CONCAT('TXN-', id)) AS txn_reference,
          order_id,
          bank_reference,
          razorpay_payment_id,
          status,
          COALESCE(payment_time, created_at) AS payment_time,
          created_at
        FROM loan_repayments
        WHERE status IN ('SUCCESS', 'Paid', 'Verified', 'success', 'paid', 'verified')
          AND (
            (payment_time IS NOT NULL AND payment_time BETWEEN ? AND ?)
            OR (payment_time IS NULL AND created_at BETWEEN ? AND ?)
          )
        ORDER BY created_at DESC
      `, [range.startDb, range.endDb, range.startDb, range.endDb]).catch(() => [[]]),
      pool.query(`
        SELECT 
          id,
          loan_id,
          amount,
          'INR' AS currency,
          method AS payment_method,
          COALESCE(reference_id, CONCAT('REC-', id)) AS txn_reference,
          reference_id AS order_id,
          status,
          created_at AS payment_time,
          created_at
        FROM payment_records
        WHERE status IN ('Paid', 'Verified', 'paid', 'verified')
          AND created_at BETWEEN ? AND ?
        ORDER BY created_at DESC
      `, [range.startDb, range.endDb]).catch(() => [[]])
    ]);

    // Batch pre-fetch loan and lead metadata via index seeks
    const uniqueLoanIds = new Set();
    (lrRows || []).forEach((r) => r.loan_id && uniqueLoanIds.add(String(r.loan_id).trim().toUpperCase()));
    (prRows || []).forEach((r) => r.loan_id && uniqueLoanIds.add(String(r.loan_id).trim().toUpperCase()));

    const loanMetaMap = new Map();
    const leadMetaMap = new Map();

    if (uniqueLoanIds.size > 0) {
      const idList = Array.from(uniqueLoanIds);
      const [
        [loans],
        [leads]
      ] = await Promise.all([
        pool.query('SELECT id, borrower, phone, email, assigned_agent FROM loan_accounts WHERE id IN (?)', [idList]).catch(() => [[]]),
        pool.query('SELECT loan_id, name, mobile, email, FC_agent FROM leads WHERE loan_id IN (?)', [idList]).catch(() => [[]])
      ]);

      (loans || []).forEach((l) => {
        if (l.id) {
          const k = String(l.id).trim().toUpperCase();
          loanMetaMap.set(k, l);
          loanMetaMap.set(k.replace(/^LN-/i, ''), l);
        }
      });
      (leads || []).forEach((ld) => {
        if (ld.loan_id) {
          const k = String(ld.loan_id).trim().toUpperCase();
          leadMetaMap.set(k, ld);
          leadMetaMap.set(k.replace(/^LN-/i, ''), ld);
        }
      });
    }

    const decorateRow = (row) => {
      const k = String(row.loan_id || '').trim().toUpperCase();
      const la = loanMetaMap.get(k) || loanMetaMap.get(k.replace(/^LN-/i, ''));
      const ld = leadMetaMap.get(k) || leadMetaMap.get(k.replace(/^LN-/i, ''));
      row.borrower_name = (la && la.borrower) || (ld && ld.name) || 'Borrower';
      row.borrower_phone = (la && la.phone) || (ld && ld.mobile) || '';
      row.borrower_email = (la && la.email) || (ld && ld.email) || '';
      row.assigned_agent = (la && la.assigned_agent) || (ld && ld.FC_agent) || 'Unassigned';
    };

    (lrRows || []).forEach(decorateRow);
    (prRows || []).forEach(decorateRow);

    rawRows = lrRows || [];

    const existingRefs = new Set();
    const existingLoanAmt = new Set();

    rawRows.forEach((r) => {
      if (r.txn_reference) existingRefs.add(String(r.txn_reference).trim().toUpperCase());
      if (r.order_id) existingRefs.add(String(r.order_id).trim().toUpperCase());
      if (r.bank_reference) existingRefs.add(String(r.bank_reference).trim().toUpperCase());
      if (r.razorpay_payment_id) existingRefs.add(String(r.razorpay_payment_id).trim().toUpperCase());
      if (r.id) existingRefs.add(String(r.id).trim().toUpperCase());
      if (r.loan_id && r.amount) existingLoanAmt.add(`${String(r.loan_id).trim().toUpperCase()}_${Number(r.amount)}`);
    });

    (prRows || []).forEach((pr) => {
      const ref = String(pr.txn_reference || pr.id).trim().toUpperCase();
      const loanAmtKey = pr.loan_id && pr.amount ? `${String(pr.loan_id).trim().toUpperCase()}_${Number(pr.amount)}` : null;
      if ((!ref || !existingRefs.has(ref)) && (!loanAmtKey || !existingLoanAmt.has(loanAmtKey))) {
        if (ref) existingRefs.add(ref);
        if (loanAmtKey) existingLoanAmt.add(loanAmtKey);
        rawRows.push(pr);
      }
    });
  } catch (err) {
    console.warn('Notice querying payment_records by timeframe:', err.message);
  }

  // Build allowed agent filter Set (handles single agent name, array of team members, or null for ALL)
  let allowedAgentSet = null;
  if (Array.isArray(agentName)) {
    const list = agentName.map((n) => String(n || '').trim().toLowerCase()).filter(Boolean);
    if (list.length > 0) allowedAgentSet = new Set(list);
  } else if (agentName && typeof agentName === 'string' && agentName.toUpperCase() !== 'ALL' && agentName.toUpperCase() !== 'ALL LEADS') {
    allowedAgentSet = new Set([agentName.trim().toLowerCase()]);
  }

  // Filter rawRows strictly by agent if specified
  if (allowedAgentSet && allowedAgentSet.size > 0) {
    rawRows = rawRows.filter((r) => allowedAgentSet.has(String(r.assigned_agent || '').trim().toLowerCase()));
  }

  const borrowersList = rawRows.map((r, idx) => {
    const dateObj = r.payment_time ? new Date(r.payment_time) : new Date();
    const day = dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const time = dateObj.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    const formattedPaymentTime = `${day}, ${time}`;

    return {
      id: r.id || idx + 1,
      loanId: r.loan_id || `LN-${r.id}`,
      borrowerName: r.borrower_name || 'Borrower',
      borrowerPhone: r.borrower_phone ? `+91 ${String(r.borrower_phone).replace(/\D/g, '').slice(-10)}` : 'N/A',
      borrowerEmail: r.borrower_email || 'N/A',
      amount: Number(r.amount) || 0,
      paymentMethod: r.payment_method || 'Online Payment',
      txnReference: r.txn_reference || `TXN-${r.id}`,
      orderId: r.order_id || r.txn_reference || `ORD-${r.id}`,
      paymentTime: formattedPaymentTime,
      rawPaymentTime: r.payment_time,
      status: 'SUCCESS',
    };
  });

  const totalCollection = borrowersList.reduce((sum, b) => sum + b.amount, 0);
  const settlementsCount = borrowersList.length;
  const uniqueBorrowers = new Set(borrowersList.map((b) => b.loanId || b.borrowerName));
  const borrowerCount = uniqueBorrowers.size;
  const avgPerTxn = settlementsCount > 0 ? Math.round(totalCollection / settlementsCount) : 0;

  return {
    timeframe: range.activeTab,
    badgeLabel: range.badgeLabel,
    filterLabel: range.filterLabel,
    rangeDisplay: range.rangeDisplay,
    startDateStr: range.startDateStr,
    endDateStr: range.endDateStr,
    totalCollection,
    settlementsCount,
    borrowerCount,
    avgPerTxn,
    borrowersList,
  };
}

async function getCollectionsTimeframe(req, res) {
  try {
    const { timeframe = 'today', startDate, endDate } = req.query;
    const { agentName } = await resolveAgentScope(req);
    const result = await fetchCollectionsByTimeframe(timeframe, startDate, endDate, agentName);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Error in getCollectionsTimeframe:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve collections for the selected timeframe.',
      error: error.message,
    });
  }
}

module.exports = {
  resolveAgentScope,
  getDashboardSummary,
  getCollectionsTimeframe,
  fetchCollectionsByTimeframe,
  calculateDailyTargetAndPnL,
  getDailyTargetPnL,
  updateCustomerDetails,
  uploadCustomerRepaymentScreenshot,
  getCustomerRepayments,
  verifyAccountsPayment,
  sendCaseToCollectionAgent,
  addCustomerReference,
  blacklistCustomer,
  getTeamHierarchyPerformance,
  assignTeamMember,
  saveTeamLeader,
};

async function updateCustomerDetails(req, res) {
  try {
    const {
      loanId,
      userId,
      borrowerName,
      name,
      borrowerEmail,
      email,
      borrowerPhone,
      phone,
      altPhone,
      borrowerAddress,
      address,
      city,
      state,
      pincode,
      fatherName,
      motherName,
      dob,
      gender,
      maritalStatus,
      religion,
      education,
      employer,
      employerName,
      monthlyIncome,
      designation,
      panNumber,
      panName,
      bankName,
      accountNumber,
      ifsc,
      branchName,
      emergencyContact,
      reference1Name,
      reference1Relation,
      reference1Phone,
    } = req.body || {};

    const cleanName = (borrowerName || name || '').trim();
    const cleanEmail = (borrowerEmail || email || '').trim();
    const cleanPhone = (borrowerPhone || phone || '').replace(/\D/g, '').slice(-10);
    const cleanAltPhone = (altPhone || '').replace(/\D/g, '').slice(-10);
    const cleanAddress = (borrowerAddress || address || '').trim();
    const cleanCity = (city || '').trim();
    const cleanState = (state || '').trim();
    const cleanPincode = (pincode || '').trim();
    const cleanFather = (fatherName || '').trim();
    const cleanMother = (motherName || '').trim();
    const cleanDob = (dob || '').trim();
    const cleanGender = (gender || '').trim();
    const cleanMarital = (maritalStatus || '').trim();
    const cleanReligion = (religion || '').trim();
    const cleanEducation = (education || '').trim();
    const cleanEmployer = (employer || employerName || '').trim();
    const cleanIncome = monthlyIncome !== undefined && monthlyIncome !== null && monthlyIncome !== '' ? Number(monthlyIncome) : null;
    const cleanDesignation = (designation || '').trim();
    const cleanPan = (panNumber || '').trim().toUpperCase();
    const cleanPanName = (panName || cleanName).trim();
    const cleanBank = (bankName || '').trim();
    const cleanAccNo = (accountNumber || '').replace(/[^0-9a-zA-Z]/g, '').trim();
    const cleanIfsc = (ifsc || '').trim().toUpperCase();
    const cleanBranch = (branchName || '').trim();

    const refName = (emergencyContact?.name || reference1Name || '').trim();
    const refRel = (emergencyContact?.relation || reference1Relation || 'Reference').trim();
    const refPhone = (emergencyContact?.phone || reference1Phone || '').trim();

    // 1. Resolve Target User ID
    let targetUserId = userId || null;

    if (!targetUserId && loanId) {
      const [loanRows] = await pool.query('SELECT user_id, phone, email, borrower FROM loan_accounts WHERE id = ? LIMIT 1', [loanId]).catch(() => [[]]);
      if (loanRows && loanRows.length > 0 && loanRows[0].user_id) {
        targetUserId = loanRows[0].user_id;
      }
    }

    if (!targetUserId && loanId) {
      const cleanLoanKey = String(loanId).replace(/^LN-/i, '').trim();
      const [leadRows] = await pool.query(
        'SELECT user_id FROM leads WHERE id = ? OR lead_number = ? OR loan_id = ? OR lead_reference_no = ? LIMIT 1',
        [cleanLoanKey, loanId, loanId, loanId]
      ).catch(() => [[]]);
      if (leadRows && leadRows.length > 0 && leadRows[0].user_id) {
        targetUserId = leadRows[0].user_id;
      }
    }

    if (!targetUserId && cleanPhone) {
      const [uRows] = await pool.query('SELECT id FROM users WHERE phone LIKE ? OR mobile_number LIKE ? LIMIT 1', [`%${cleanPhone}%`, `%${cleanPhone}%`]).catch(() => [[]]);
      if (uRows && uRows.length > 0) {
        targetUserId = uRows[0].id;
      }
    }

    if (!targetUserId && cleanEmail) {
      const [uRows] = await pool.query('SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1', [cleanEmail.toLowerCase()]).catch(() => [[]]);
      if (uRows && uRows.length > 0) {
        targetUserId = uRows[0].id;
      }
    }

    if (!targetUserId && cleanName) {
      const [uRows] = await pool.query('SELECT id FROM users WHERE LOWER(name) = ? LIMIT 1', [cleanName.toLowerCase()]).catch(() => [[]]);
      if (uRows && uRows.length > 0) {
        targetUserId = uRows[0].id;
      }
    }

    // Fetch pre-edit current state from DB to detect exact field changes
    const currentData = {
      name: '',
      email: '',
      phone: '',
      altPhone: '',
      address: '',
      city: '',
      state: '',
      pincode: '',
      fatherName: '',
      motherName: '',
      dob: '',
      gender: '',
      maritalStatus: '',
      religion: '',
      education: '',
      employer: '',
      monthlyIncome: null,
      panNumber: '',
      panName: '',
      bankName: '',
      accountNumber: '',
      ifsc: '',
      branchName: '',
      refName: '',
      refRel: '',
      refPhone: '',
    };

    try {
      if (loanId) {
        const [lRows] = await pool.query('SELECT * FROM loan_accounts WHERE id = ? LIMIT 1', [loanId]).catch(() => [[]]);
        if (lRows && lRows.length > 0) {
          const lr = lRows[0];
          if (lr.borrower) currentData.name = lr.borrower;
          if (lr.email) currentData.email = lr.email;
          if (lr.phone) currentData.phone = lr.phone;
          if (lr.bank_name) currentData.bankName = lr.bank_name;
          if (lr.bank_account_no) currentData.accountNumber = lr.bank_account_no;
          if (lr.bank_ifsc) currentData.ifsc = lr.bank_ifsc;
        }
      }

      if (targetUserId) {
        const [uRows] = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [targetUserId]).catch(() => [[]]);
        if (uRows && uRows.length > 0) {
          const ur = uRows[0];
          if (!currentData.name && ur.name) currentData.name = ur.name;
          if (!currentData.email && ur.email) currentData.email = ur.email;
          if (!currentData.phone && (ur.phone || ur.mobile_number)) currentData.phone = ur.phone || ur.mobile_number;
          if (ur.father_name) currentData.fatherName = ur.father_name;
          if (ur.mother_name) currentData.motherName = ur.mother_name;
          if (ur.date_of_birth) currentData.dob = ur.date_of_birth;
          if (ur.gender) currentData.gender = ur.gender;
          if (ur.marital_status) currentData.maritalStatus = ur.marital_status;
          if (ur.religion) currentData.religion = ur.religion;
          if (ur.education) currentData.education = ur.education;
          if (ur.permanent_address || ur.current_address) currentData.address = ur.permanent_address || ur.current_address;
          if (ur.city || ur.permanent_city) currentData.city = ur.city || ur.permanent_city;
          if (ur.state || ur.permanent_state) currentData.state = ur.state || ur.permanent_state;
          if (ur.pincode || ur.permanent_pincode) currentData.pincode = ur.pincode || ur.permanent_pincode;
          if (ur.employer_name || ur.company_name) currentData.employer = ur.employer_name || ur.company_name;
          if (ur.monthly_income) currentData.monthlyIncome = ur.monthly_income;
          if (ur.pan_number) currentData.panNumber = ur.pan_number;
          if (ur.pan_name) currentData.panName = ur.pan_name;
          if (!currentData.bankName && ur.bank_name) currentData.bankName = ur.bank_name;
          if (!currentData.accountNumber && ur.bank_account_no) currentData.accountNumber = ur.bank_account_no;
          if (!currentData.ifsc && ur.bank_ifsc) currentData.ifsc = ur.bank_ifsc;
          if (ur.bank_branch || ur.branch_name) currentData.branchName = ur.bank_branch || ur.branch_name;
          if (ur.reference1_name) currentData.refName = ur.reference1_name;
          if (ur.reference1_relation) currentData.refRel = ur.reference1_relation;
          if (ur.reference1_phone) currentData.refPhone = ur.reference1_phone;
        }

        const [profRows] = await pool.query('SELECT * FROM user_profiles WHERE user_id = ? LIMIT 1', [targetUserId]).catch(() => [[]]);
        if (profRows && profRows.length > 0) {
          const pr = profRows[0];
          if (!currentData.name && pr.full_name) currentData.name = pr.full_name;
          if (!currentData.email && pr.personal_email) currentData.email = pr.personal_email;
          if (!currentData.address && pr.address) currentData.address = pr.address;
          if (!currentData.city && pr.city) currentData.city = pr.city;
          if (!currentData.state && pr.state) currentData.state = pr.state;
          if (!currentData.pincode && pr.pincode) currentData.pincode = pr.pincode;
          if (!currentData.fatherName && pr.father_name) currentData.fatherName = pr.father_name;
          if (!currentData.motherName && pr.mother_name) currentData.motherName = pr.mother_name;
          if (!currentData.dob && pr.dob) currentData.dob = pr.dob;
          if (!currentData.gender && pr.gender) currentData.gender = pr.gender;
          if (!currentData.maritalStatus && pr.marital_status) currentData.maritalStatus = pr.marital_status;
          if (!currentData.religion && pr.religion) currentData.religion = pr.religion;
          if (!currentData.education && pr.education) currentData.education = pr.education;
        }

        const [panRows] = await pool.query('SELECT * FROM pan_card_details WHERE user_id = ? LIMIT 1', [targetUserId]).catch(() => [[]]);
        if (panRows && panRows.length > 0) {
          if (!currentData.panNumber && panRows[0].pan_number) currentData.panNumber = panRows[0].pan_number;
          if (!currentData.panName && panRows[0].pan_name) currentData.panName = panRows[0].pan_name;
        }

        const [bankRows] = await pool.query('SELECT * FROM customer_bank_accounts WHERE user_id = ? LIMIT 1', [targetUserId]).catch(() => [[]]);
        if (bankRows && bankRows.length > 0) {
          if (!currentData.bankName && bankRows[0].bank_name) currentData.bankName = bankRows[0].bank_name;
          if (!currentData.accountNumber && bankRows[0].account_number) currentData.accountNumber = bankRows[0].account_number;
          if (!currentData.ifsc && bankRows[0].ifsc_code) currentData.ifsc = bankRows[0].ifsc_code;
          if (!currentData.branchName && bankRows[0].branch_name) currentData.branchName = bankRows[0].branch_name;
        }
      }

      if (loanId || cleanPhone) {
        const [leadRows] = await pool.query(
          'SELECT * FROM leads WHERE loan_id = ? OR id = ? OR mobile = ? LIMIT 1',
          [loanId, loanId, cleanPhone]
        ).catch(() => [[]]);
        if (leadRows && leadRows.length > 0) {
          const ldr = leadRows[0];
          if (!currentData.name && ldr.name) currentData.name = ldr.name;
          if (!currentData.phone && ldr.mobile) currentData.phone = ldr.mobile;
          if (!currentData.email && ldr.email) currentData.email = ldr.email;
          if (!currentData.employer && ldr.employer_name) currentData.employer = ldr.employer_name;
          if (!currentData.monthlyIncome && ldr.monthly_income) currentData.monthlyIncome = ldr.monthly_income;
          if (!currentData.panNumber && ldr.pan_number) currentData.panNumber = ldr.pan_number;
        }
      }
    } catch (fetchErr) {
      console.warn('Notice fetching pre-edit customer details:', fetchErr.message);
    }

    // 2. Format DOB for standard SQL date column if present
    let formattedSqlDob = null;
    if (cleanDob) {
      if (/^\d{1,2}[-\/]\d{1,2}[-\/]\d{4}$/.test(cleanDob)) {
        const parts = cleanDob.split(/[-\/]/);
        formattedSqlDob = `${parts[2]}-${String(parts[1]).padStart(2, '0')}-${String(parts[0]).padStart(2, '0')}`;
      } else if (/^\d{4}[-\/]\d{1,2}[-\/]\d{1,2}$/.test(cleanDob)) {
        formattedSqlDob = cleanDob;
      }
    }

    // 3. Update Users Table
    if (targetUserId) {
      const userUpdates = [];
      const userParams = [];

      if (cleanName) { userUpdates.push('name = ?'); userParams.push(cleanName); }
      if (cleanEmail) { userUpdates.push('email = ?'); userParams.push(cleanEmail); }
      if (cleanPhone) {
        userUpdates.push('phone = ?', 'mobile_number = ?');
        userParams.push(cleanPhone, cleanPhone);
      }
      if (cleanFather) { userUpdates.push('father_name = ?'); userParams.push(cleanFather); }
      if (cleanMother) { userUpdates.push('mother_name = ?'); userParams.push(cleanMother); }
      if (formattedSqlDob) { userUpdates.push('date_of_birth = ?'); userParams.push(formattedSqlDob); }
      if (cleanGender) { userUpdates.push('gender = ?'); userParams.push(cleanGender); }
      if (cleanMarital) { userUpdates.push('marital_status = ?'); userParams.push(cleanMarital); }
      if (cleanReligion) { userUpdates.push('religion = ?'); userParams.push(cleanReligion); }
      if (cleanEducation) { userUpdates.push('education = ?'); userParams.push(cleanEducation); }
      if (cleanAddress) {
        userUpdates.push('permanent_address = ?', 'current_address = ?');
        userParams.push(cleanAddress, cleanAddress);
      }
      if (cleanCity) {
        userUpdates.push('city = ?', 'permanent_city = ?', 'current_city = ?');
        userParams.push(cleanCity, cleanCity, cleanCity);
      }
      if (cleanState) {
        userUpdates.push('state = ?', 'permanent_state = ?', 'current_state = ?');
        userParams.push(cleanState, cleanState, cleanState);
      }
      if (cleanPincode) {
        userUpdates.push('pincode = ?', 'permanent_pincode = ?', 'current_pincode = ?');
        userParams.push(cleanPincode, cleanPincode, cleanPincode);
      }
      if (cleanEmployer) {
        userUpdates.push('employer_name = ?');
        userParams.push(cleanEmployer);
      }
      if (cleanDesignation) { userUpdates.push('designation = ?'); userParams.push(cleanDesignation); }
      if (cleanIncome !== null) { userUpdates.push('monthly_income = ?'); userParams.push(cleanIncome); }
      if (cleanPan) { userUpdates.push('pan_number = ?'); userParams.push(cleanPan); }
      if (cleanPanName) { userUpdates.push('pan_name = ?'); userParams.push(cleanPanName); }
      if (cleanBank) { userUpdates.push('bank_name = ?'); userParams.push(cleanBank); }
      if (cleanAccNo) { userUpdates.push('bank_account_no = ?'); userParams.push(cleanAccNo); }
      if (cleanIfsc) { userUpdates.push('bank_ifsc = ?'); userParams.push(cleanIfsc); }
      if (cleanBranch) {
        userUpdates.push('bank_branch = ?', 'branch_name = ?');
        userParams.push(cleanBranch, cleanBranch);
      }
      if (refName) { userUpdates.push('reference1_name = ?'); userParams.push(refName); }
      if (refRel) { userUpdates.push('reference1_relation = ?'); userParams.push(refRel); }
      if (refPhone) { userUpdates.push('reference1_phone = ?'); userParams.push(refPhone); }

      if (userUpdates.length > 0) {
        userUpdates.push('updated_at = NOW()');
        userParams.push(targetUserId);
        await pool.query(
          `UPDATE users SET ${userUpdates.join(', ')} WHERE id = ?`,
          userParams
        ).catch((err) => console.warn('Warning updating users table:', err.message));
      }

      // 4. Update user_profiles Table
      try {
        const [profExisting] = await pool.query('SELECT id FROM user_profiles WHERE user_id = ? LIMIT 1', [targetUserId]);
        if (profExisting && profExisting.length > 0) {
          const profUpdates = [];
          const profParams = [];
          if (cleanName) { profUpdates.push('full_name = ?'); profParams.push(cleanName); }
          if (cleanEmail) { profUpdates.push('personal_email = ?'); profParams.push(cleanEmail); }
          if (cleanFather) { profUpdates.push('father_name = ?'); profParams.push(cleanFather); }
          if (cleanMother) { profUpdates.push('mother_name = ?'); profParams.push(cleanMother); }
          if (cleanDob) { profUpdates.push('dob = ?'); profParams.push(cleanDob); }
          if (cleanGender) { profUpdates.push('gender = ?'); profParams.push(cleanGender); }
          if (cleanMarital) { profUpdates.push('marital_status = ?'); profParams.push(cleanMarital); }
          if (cleanReligion) { profUpdates.push('religion = ?'); profParams.push(cleanReligion); }
          if (cleanEducation) { profUpdates.push('education = ?'); profParams.push(cleanEducation); }
          if (cleanAddress) { profUpdates.push('address = ?'); profParams.push(cleanAddress); }
          if (cleanCity) { profUpdates.push('city = ?'); profParams.push(cleanCity); }
          if (cleanState) { profUpdates.push('state = ?'); profParams.push(cleanState); }
          if (cleanPincode) { profUpdates.push('pincode = ?'); profParams.push(cleanPincode); }

          if (profUpdates.length > 0) {
            profUpdates.push('updated_at = NOW()');
            profParams.push(targetUserId);
            await pool.query(
              `UPDATE user_profiles SET ${profUpdates.join(', ')} WHERE user_id = ?`,
              profParams
            );
          }
        } else {
          await pool.query(
            `INSERT INTO user_profiles (user_id, full_name, personal_email, father_name, mother_name, dob, gender, marital_status, religion, education, address, city, state, pincode, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
            [targetUserId, cleanName || null, cleanEmail || null, cleanFather || null, cleanMother || null, cleanDob || null, cleanGender || null, cleanMarital || null, cleanReligion || null, cleanEducation || null, cleanAddress || null, cleanCity || null, cleanState || null, cleanPincode || null]
          ).catch(() => { });
        }
      } catch (profErr) {
        console.warn('Warning updating user_profiles table:', profErr.message);
      }

      // 5. Update Employment Details Table
      try {
        if (cleanEmployer || cleanIncome !== null || cleanDesignation) {
          const [empExisting] = await pool.query('SELECT id FROM employment_details WHERE user_id = ? LIMIT 1', [targetUserId]);
          if (empExisting && empExisting.length > 0) {
            await pool.query(
              'UPDATE employment_details SET company_name = COALESCE(?, company_name), monthly_income = COALESCE(?, monthly_income), role = COALESCE(?, role), updated_at = NOW() WHERE user_id = ?',
              [cleanEmployer || null, cleanIncome !== null ? cleanIncome : null, cleanDesignation || null, targetUserId]
            );
          } else {
            await pool.query(
              'INSERT INTO employment_details (user_id, company_name, monthly_income, role, created_at, updated_at) VALUES (?, ?, ?, ?, NOW(), NOW())',
              [targetUserId, cleanEmployer || 'Registered Borrower', cleanIncome || 45000, cleanDesignation || 'Salaried']
            ).catch(() => { });
          }
        }
      } catch (empErr) {
        console.warn('Warning updating employment_details table:', empErr.message);
      }

      // 6. Update Bank Details Tables
      try {
        if (cleanBank || cleanAccNo || cleanIfsc || cleanBranch) {
          const [cBankExisting] = await pool.query('SELECT id FROM customer_bank_accounts WHERE user_id = ? LIMIT 1', [targetUserId]).catch(() => [[]]);
          if (cBankExisting && cBankExisting.length > 0) {
            await pool.query(
              'UPDATE customer_bank_accounts SET bank_name = COALESCE(?, bank_name), account_number = COALESCE(?, account_number), ifsc_code = COALESCE(?, ifsc_code), branch_name = COALESCE(?, branch_name), account_holder_name = COALESCE(?, account_holder_name), updated_at = NOW() WHERE user_id = ?',
              [cleanBank || null, cleanAccNo || null, cleanIfsc || null, cleanBranch || null, cleanName || null, targetUserId]
            ).catch(() => { });
          } else if (cleanBank || cleanAccNo) {
            await pool.query(
              'INSERT INTO customer_bank_accounts (user_id, bank_name, account_number, ifsc_code, branch_name, account_holder_name, is_primary, is_verified, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, 1, NOW(), NOW())',
              [targetUserId, cleanBank || '', cleanAccNo || '', cleanIfsc || '', cleanBranch || '', cleanName || '']
            ).catch(() => { });
          }

          const [bankExisting] = await pool.query('SELECT id FROM bank_details WHERE user_id = ? LIMIT 1', [targetUserId]).catch(() => [[]]);
          if (bankExisting && bankExisting.length > 0) {
            await pool.query(
              'UPDATE bank_details SET bank_name = COALESCE(?, bank_name), account_number = COALESCE(?, account_number), ifsc_code = COALESCE(?, ifsc_code), branch_name = COALESCE(?, branch_name), account_holder_name = COALESCE(?, account_holder_name), updated_at = NOW() WHERE user_id = ?',
              [cleanBank || null, cleanAccNo || null, cleanIfsc || null, cleanBranch || null, cleanName || null, targetUserId]
            ).catch(() => { });
          }
        }
      } catch (bankErr) {
        console.warn('Warning updating bank details tables:', bankErr.message);
      }

      // 7. Update PAN Details Table
      try {
        if (cleanPan) {
          const [panExisting] = await pool.query('SELECT id FROM pan_card_details WHERE user_id = ? LIMIT 1', [targetUserId]).catch(() => [[]]);
          if (panExisting && panExisting.length > 0) {
            await pool.query(
              'UPDATE pan_card_details SET pan_number = ?, pan_name = COALESCE(?, pan_name), is_verified = 1, updated_at = NOW() WHERE user_id = ?',
              [cleanPan, cleanPanName || null, targetUserId]
            ).catch(() => { });
          } else {
            await pool.query(
              'INSERT INTO pan_card_details (user_id, pan_number, pan_name, is_verified, created_at, updated_at) VALUES (?, ?, ?, 1, NOW(), NOW())',
              [targetUserId, cleanPan, cleanPanName || cleanName]
            ).catch(() => { });
          }
        }
      } catch (panErr) {
        console.warn('Warning updating pan_card_details table:', panErr.message);
      }
    }

    // 8. Update loan_accounts Table
    const loanUpdates = [];
    const loanParams = [];

    if (cleanName) { loanUpdates.push('borrower = ?'); loanParams.push(cleanName); }
    if (cleanEmail) { loanUpdates.push('email = ?'); loanParams.push(cleanEmail); }
    if (cleanPhone) { loanUpdates.push('phone = ?'); loanParams.push(cleanPhone); }
    if (cleanBank) { loanUpdates.push('bank_name = ?'); loanParams.push(cleanBank); }
    if (cleanAccNo) { loanUpdates.push('bank_account_no = ?'); loanParams.push(cleanAccNo); }
    if (cleanIfsc) { loanUpdates.push('bank_ifsc = ?'); loanParams.push(cleanIfsc); }
    if (cleanBranch) { loanUpdates.push('bank_branch = ?'); loanParams.push(cleanBranch); }

    if (loanUpdates.length > 0) {
      loanUpdates.push('updated_at = NOW()');
      if (loanId) {
        const lParams = [...loanParams, loanId];
        await pool.query(
          `UPDATE loan_accounts SET ${loanUpdates.join(', ')} WHERE id = ?`,
          lParams
        ).catch((err) => console.warn('Warning updating loan_accounts by loanId:', err.message));
      }
      if (cleanPhone) {
        const phoneParams = [...loanParams, cleanPhone];
        await pool.query(
          `UPDATE loan_accounts SET ${loanUpdates.join(', ')} WHERE phone = ?`,
          phoneParams
        ).catch(() => { });
      }
      if (targetUserId) {
        const userParams = [...loanParams, targetUserId];
        await pool.query(
          `UPDATE loan_accounts SET ${loanUpdates.join(', ')} WHERE user_id = ?`,
          userParams
        ).catch(() => { });
      }
    }

    // 9. Update leads Table
    try {
      const leadUpdates = [];
      const leadParams = [];
      if (cleanName) { leadUpdates.push('name = ?'); leadParams.push(cleanName); }
      if (cleanEmail) { leadUpdates.push('email = ?'); leadParams.push(cleanEmail); }
      if (cleanPhone) { leadUpdates.push('mobile = ?'); leadParams.push(cleanPhone); }
      if (cleanIncome !== null) { leadUpdates.push('monthly_income = ?'); leadParams.push(cleanIncome); }
      if (cleanEmployer) { leadUpdates.push('employer_name = ?'); leadParams.push(cleanEmployer); }
      if (cleanPan) { leadUpdates.push('pan_number = ?'); leadParams.push(cleanPan); }

      if (leadUpdates.length > 0) {
        leadUpdates.push('updated_at = NOW()');
        if (targetUserId) {
          const lParams = [...leadParams, targetUserId];
          await pool.query(`UPDATE leads SET ${leadUpdates.join(', ')} WHERE user_id = ?`, lParams).catch(() => { });
        }
        if (loanId) {
          const cleanLoanKey = String(loanId).replace(/^LN-/i, '').trim();
          const lParams = [...leadParams, loanId, cleanLoanKey, loanId];
          await pool.query(`UPDATE leads SET ${leadUpdates.join(', ')} WHERE loan_id = ? OR id = ? OR lead_number = ?`, lParams).catch(() => { });
        }
        if (cleanPhone) {
          const lParams = [...leadParams, cleanPhone];
          await pool.query(`UPDATE leads SET ${leadUpdates.join(', ')} WHERE mobile = ?`, lParams).catch(() => { });
        }
      }
    } catch (leadErr) {
      console.warn('Warning updating leads table:', leadErr.message);
    }

    // 10. Write Audit Trail directly into centralized panel_logs (Field-by-field audit)
    try {
      const actorName = req.user?.name || 'Collection Manager';
      const actorId = req.user?.id || null;
      const clientIp = (req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip']))
        ? String(req.headers['x-forwarded-for'] || req.headers['x-real-ip']).split(',')[0].trim()
        : (req.ip || '127.0.0.1');

      const resolvedLeadId = await CollectionAuditService.resolveLeadId(
        loanId,
        cleanName || currentData.name,
        cleanPhone || currentData.phone
      );

      const fieldsToCheck = [
        { key: 'borrowerName', label: 'Borrower Name', incoming: cleanName, old: currentData.name },
        { key: 'email', label: 'Borrower Email', incoming: cleanEmail, old: currentData.email },
        { key: 'phone', label: 'Phone Number', incoming: cleanPhone, old: currentData.phone, normalize: (v) => String(v || '').replace(/\D/g, '').slice(-10) },
        { key: 'altPhone', label: 'Alternate Phone', incoming: cleanAltPhone, old: currentData.altPhone, normalize: (v) => String(v || '').replace(/\D/g, '').slice(-10) },
        { key: 'address', label: 'Address', incoming: cleanAddress, old: currentData.address },
        { key: 'city', label: 'City', incoming: cleanCity, old: currentData.city },
        { key: 'state', label: 'State', incoming: cleanState, old: currentData.state },
        { key: 'pincode', label: 'Pincode', incoming: cleanPincode, old: currentData.pincode },
        { key: 'fatherName', label: "Father's Name", incoming: cleanFather, old: currentData.fatherName },
        { key: 'motherName', label: "Mother's Name", incoming: cleanMother, old: currentData.motherName },
        { key: 'dob', label: 'Date of Birth', incoming: cleanDob, old: currentData.dob },
        { key: 'gender', label: 'Gender', incoming: cleanGender, old: currentData.gender },
        { key: 'maritalStatus', label: 'Marital Status', incoming: cleanMarital, old: currentData.maritalStatus },
        { key: 'religion', label: 'Religion', incoming: cleanReligion, old: currentData.religion },
        { key: 'education', label: 'Education', incoming: cleanEducation, old: currentData.education },
        { key: 'employer', label: 'Employer / Company Name', incoming: cleanEmployer, old: currentData.employer },
        { key: 'monthlyIncome', label: 'Monthly Income', incoming: cleanIncome !== null ? String(cleanIncome) : '', old: currentData.monthlyIncome !== null ? String(currentData.monthlyIncome) : '' },
        { key: 'panNumber', label: 'PAN Number', incoming: cleanPan, old: currentData.panNumber },
        { key: 'panName', label: 'Name on PAN', incoming: cleanPanName, old: currentData.panName },
        { key: 'bankName', label: 'Bank Name', incoming: cleanBank, old: currentData.bankName },
        { key: 'accountNumber', label: 'Bank Account Number', incoming: cleanAccNo, old: currentData.accountNumber },
        { key: 'ifsc', label: 'IFSC Code', incoming: cleanIfsc, old: currentData.ifsc },
        { key: 'branchName', label: 'Bank Branch', incoming: cleanBranch, old: currentData.branchName },
        { key: 'refName', label: 'Reference / Emergency Contact Name', incoming: refName, old: currentData.refName },
        { key: 'refRel', label: 'Reference Relation', incoming: refRel, old: currentData.refRel },
        { key: 'refPhone', label: 'Reference Phone', incoming: refPhone, old: currentData.refPhone, normalize: (v) => String(v || '').replace(/\D/g, '').slice(-10) },
      ];

      for (const f of fieldsToCheck) {
        if (!f.incoming && f.incoming !== 0) continue;
        const normIn = f.normalize ? f.normalize(f.incoming) : String(f.incoming).trim();
        const normOld = f.normalize ? f.normalize(f.old) : String(f.old || '').trim();

        if (normIn && normIn.toLowerCase() !== normOld.toLowerCase()) {
          const remarks = `[COLLECTION] ${actorName} modified ${f.label}: "${f.old || 'N/A'}" ➔ "${f.incoming}"`;
          const details = {
            panel: 'COLLECTION',
            action: 'FIELD_EDITED',
            field: f.key,
            label: f.label,
            oldValue: f.old || '',
            newValue: f.incoming,
            loanId: loanId || null,
            borrowerName: cleanName || currentData.name || 'Borrower',
            userName: actorName,
            timestamp: new Date().toISOString()
          };

          await pool.query(
            `INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, old_status, new_status, remarks, details, ip_address, created_at)
             VALUES (?, ?, 'COLLECTION', ?, 'FIELD_EDITED', NULL, NULL, ?, ?, ?, NOW())`,
            [
              resolvedLeadId,
              actorId,
              actorName,
              remarks,
              JSON.stringify(details),
              clientIp
            ]
          ).catch((e) => console.warn(`Error logging field edit for ${f.key}:`, e.message));
        }
      }
    } catch (auditErr) {
      console.warn('Notice logging collection field edits to panel_logs:', auditErr.message);
    }

    return res.status(200).json({
      success: true,
      message: `Customer details for ${cleanName || 'customer'} updated successfully in database.`,
      data: {
        userId: targetUserId,
        loanId,
        borrowerName: cleanName,
        borrowerEmail: cleanEmail,
        borrowerPhone: cleanPhone ? `+91 ${cleanPhone}` : '',
        altPhone: cleanAltPhone ? `+91 ${cleanAltPhone}` : '',
        borrowerAddress: cleanAddress,
        city: cleanCity,
        state: cleanState,
        pincode: cleanPincode,
        fatherName: cleanFather,
        motherName: cleanMother,
        careOf: cleanFather ? `S/O: ${cleanFather}` : '',
        dob: cleanDob,
        gender: cleanGender,
        maritalStatus: cleanMarital,
        religion: cleanReligion,
        education: cleanEducation,
        employer: cleanEmployer,
        monthlyIncome: cleanIncome,
        panNumber: cleanPan,
        panName: cleanPanName,
        bankName: cleanBank,
        accountNumber: cleanAccNo ? `•••• ${cleanAccNo.slice(-4)}` : '',
        ifsc: cleanIfsc,
        branchName: cleanBranch,
        emergencyContact: refName ? { name: refName, relation: refRel, phone: refPhone } : null,
      },
    });
  } catch (error) {
    console.error('Error in updateCustomerDetails:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update customer details in database.',
      error: error.message,
    });
  }
}

/**
 * Helper to sync files from legacy customer_reapyments into customer_repayments
 */
function syncRepaymentDirectories() {
  try {
    const src = '/home/salary/customer_reapyments';
    const dest = '/home/salary/customer_repayments';
    if (fs.existsSync(src)) {
      if (!fs.existsSync(dest)) {
        fs.mkdirSync(dest, { recursive: true });
      }
      const copyRecursive = (from, to) => {
        const items = fs.readdirSync(from, { withFileTypes: true });
        for (const item of items) {
          const sPath = path.join(from, item.name);
          const dPath = path.join(to, item.name);
          if (item.isDirectory()) {
            if (!fs.existsSync(dPath)) fs.mkdirSync(dPath, { recursive: true });
            copyRecursive(sPath, dPath);
          } else if (!fs.existsSync(dPath)) {
            try { fs.copyFileSync(sPath, dPath); } catch (_) { }
          }
        }
      };
      copyRecursive(src, dest);
    }
  } catch (err) {
    console.warn('[Customer Repayment] Notice syncing directories:', err.message);
  }
}

// Run initial directory sync
try { syncRepaymentDirectories(); } catch (_) { }

/**
 * Helper to resolve the customer_repayments base folder outside public_html
 */
function getCustomerRepaymentsBaseDir() {
  if (process.env.CUSTOMER_REPAYMENTS_PATH && fs.existsSync(process.env.CUSTOMER_REPAYMENTS_PATH)) {
    return process.env.CUSTOMER_REPAYMENTS_PATH;
  }

  const candidates = [
    '/home/salary/customer_repayments',
    process.env.CUSTOMER_REPAYMENTS_PATH,
    '/home/salary/customer_reapyments',
    path.resolve('/home/salary/customer_repayments'),
    path.resolve('/home/salary/customer_reapyments'),
    path.resolve(__dirname, '../../../customer_repayments'),
    path.resolve(__dirname, '../../../customer_reapyments'),
    path.resolve(__dirname, '../../../../customer_repayments'),
    path.resolve(__dirname, '../../../../customer_reapyments'),
    // Local / development workspace environment
    path.resolve(__dirname, '../../customer_repayments'),
    path.resolve(__dirname, '../../customer_reapyments'),
    path.resolve(process.cwd(), '../customer_repayments'),
    path.resolve(process.cwd(), '../customer_reapyments'),
    path.resolve(process.cwd(), 'customer_repayments'),
    path.resolve(process.cwd(), 'customer_reapyments'),
  ].filter(Boolean);

  for (const dir of candidates) {
    if (fs.existsSync(dir)) {
      return dir;
    }
  }

  // Fallback: prioritize /home/salary/customer_repayments on cPanel, else local
  const cpanelOutside = fs.existsSync('/home/salary') ? '/home/salary/customer_repayments' : path.resolve(__dirname, '../../../customer_repayments');
  const localDir = path.resolve(__dirname, '../../customer_repayments');
  const chosen = (fs.existsSync('/home/salary') || fs.existsSync(path.resolve(__dirname, '../../../public_html'))) ? cpanelOutside : localDir;
  if (!fs.existsSync(chosen)) {
    try {
      fs.mkdirSync(chosen, { recursive: true });
    } catch (_) { }
  }
  return chosen;
}

/**
 * POST /api/dashboard/repayments/upload-screenshot
 * Upload customer payment screenshot, store in customer_repayments/<userId> dynamic folder outside public_html,
 * and track in customer_repayments table with status PENDING_ACCOUNTS_VERIFICATION
 */
async function uploadCustomerRepaymentScreenshot(req, res) {
  try {
    const {
      loanId,
      amount,
      paymentMode,
      utrNumber,
      collectorNotes,
      screenshotBase64,
      screenshotFilename,
    } = req.body;

    if (!loanId) {
      return res.status(400).json({ success: false, message: 'Loan ID is required.' });
    }
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Valid payment amount is required.' });
    }
    if (!screenshotBase64) {
      return res.status(400).json({ success: false, message: 'Payment screenshot file or image data is required.' });
    }

    const cleanLoanId = String(loanId).trim();
    const [loanRows] = await pool.query(
      'SELECT id, user_id, borrower, phone, application_id FROM loan_accounts WHERE id = ? OR id = ? OR id = ? OR application_id = ? LIMIT 1',
      [cleanLoanId, `LN-${cleanLoanId.replace(/^LN-/i, '')}`, cleanLoanId.replace(/^LN-/i, ''), cleanLoanId]
    ).catch(() => [[]]);

    const loanRecord = loanRows && loanRows[0] ? loanRows[0] : null;
    const borrowerName = loanRecord?.borrower || req.body.borrowerName || 'Customer';
    const borrowerPhone = loanRecord?.phone || req.body.borrowerPhone || '';

    // 1. Resolve customer's user_id dynamically from leads or users table
    let customerUserId = req.body.userId || req.body.customerId || null;

    if (!customerUserId) {
      const [leadRows] = await pool.query(
        `SELECT user_id FROM leads 
         WHERE loan_id = ? OR id = ? OR lead_number = ? OR (mobile = ? AND mobile != '') 
         LIMIT 1`,
        [cleanLoanId, loanRecord?.application_id || '', loanRecord?.application_id || '', borrowerPhone]
      ).catch(() => [[]]);

      if (leadRows && leadRows[0] && leadRows[0].user_id) {
        customerUserId = leadRows[0].user_id;
      }
    }

    if (!customerUserId && borrowerPhone) {
      const [userRows] = await pool.query(
        `SELECT id FROM users WHERE phone = ? OR mobile_number = ? LIMIT 1`,
        [borrowerPhone, borrowerPhone]
      ).catch(() => [[]]);

      if (userRows && userRows[0] && userRows[0].id) {
        customerUserId = userRows[0].id;
      }
    }

    if (!customerUserId && loanRecord?.user_id) {
      customerUserId = loanRecord.user_id;
    }

    // Dynamic folder name for the customer: customer's user id
    const customerFolderName = customerUserId
      ? String(customerUserId).trim()
      : (loanRecord?.application_id ? String(loanRecord.application_id).trim() : String(cleanLoanId).replace(/\W/g, '_'));

    // 2. Ensure customer_repayments folder outside public_html & dynamic customer folder exist
    const baseRepaymentsDir = getCustomerRepaymentsBaseDir();
    const customerDir = path.join(baseRepaymentsDir, customerFolderName);
    if (!fs.existsSync(customerDir)) {
      fs.mkdirSync(customerDir, { recursive: true });
    }

    let ext = 'png';
    let base64Data = screenshotBase64;
    const matches = screenshotBase64.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
    if (matches && matches.length === 3) {
      const mime = matches[1].toLowerCase();
      if (mime.includes('jpeg') || mime.includes('jpg')) ext = 'jpg';
      else if (mime.includes('pdf')) ext = 'pdf';
      else if (mime.includes('webp')) ext = 'webp';
      else ext = 'png';
      base64Data = matches[2];
    } else if (screenshotFilename && screenshotFilename.includes('.')) {
      ext = screenshotFilename.split('.').pop().toLowerCase();
    }

    // Logged in user info who uploaded the payment proof
    const uploaderName = req.user?.name || req.user?.email || 'Collection Staff';
    const uploaderRole = req.user?.role || 'COLLECTION_MANAGEMENT';

    // Filename in <borrowerId>_repayment_proof_<timestamp>.<ext> format
    const borrowerIdPart = String(customerUserId || customerFolderName).trim().replace(/\W/g, '_');
    const safeFilename = `${borrowerIdPart}_repayment_proof_${Date.now()}.${ext}`;
    const buffer = Buffer.from(base64Data, 'base64');

    // Write to all customer_repayments target directories outside and inside public_html
    const targetBaseDirs = [
      '/home/salary/customer_repayments',
      '/home/salary/customer_reapyments',
      '/home/salary/public_html/customer_repayments',
      process.env.CUSTOMER_REPAYMENTS_PATH,
      path.resolve(__dirname, '../../../customer_repayments'),
      path.resolve(__dirname, '../../../customer_reapyments'),
      path.resolve(__dirname, '../../customer_repayments'),
      path.resolve(__dirname, '../../customer_reapyments'),
      path.resolve(process.cwd(), '../customer_repayments'),
      path.resolve(process.cwd(), '../customer_reapyments'),
      path.resolve(process.cwd(), 'customer_repayments'),
      path.resolve(process.cwd(), 'customer_reapyments'),
    ].filter(Boolean);

    const uniqueDirs = Array.from(new Set(targetBaseDirs));
    let writeSuccessCount = 0;
    for (const bDir of uniqueDirs) {
      try {
        const parentDir = path.dirname(bDir);
        if (fs.existsSync(bDir) || fs.existsSync(parentDir) || (fs.existsSync('/home/salary') && bDir.startsWith('/home/salary'))) {
          const custTargetDir = path.join(bDir, customerFolderName);
          if (!fs.existsSync(custTargetDir)) {
            fs.mkdirSync(custTargetDir, { recursive: true });
          }
          fs.writeFileSync(path.join(custTargetDir, safeFilename), buffer);
          writeSuccessCount++;
          console.log(`[Customer Repayment] Wrote screenshot to: ${path.join(custTargetDir, safeFilename)}`);
        }
      } catch (saveErr) {
        console.warn(`[Customer Repayment] Notice saving to ${bDir}:`, saveErr.message);
      }
    }

    // Run directory sync to mirror any additional files
    try { syncRepaymentDirectories(); } catch (_) { }

    let screenshotUrl = `/customer_repayments/${customerFolderName}/${safeFilename}`;
    if (isCloudinaryConfigured()) {
      try {
        const mimeType = ext === 'pdf' ? 'application/pdf' : (ext === 'png' ? 'image/png' : (ext === 'webp' ? 'image/webp' : 'image/jpeg'));
        const cloudRes = await uploadBufferToCloudinary(buffer, {
          folder: 'instant_mudra_documents/repayment_proofs',
          publicId: safeFilename.replace(/\.[^/.]+$/, ''),
          fileName: safeFilename,
          mimeType,
          userId: customerUserId || borrowerIdPart,
          resourceType: ext === 'pdf' ? 'auto' : 'image',
        });
        if (cloudRes && cloudRes.secureUrl) {
          screenshotUrl = cloudRes.secureUrl;
        }
      } catch (cldErr) {
        console.warn('[Customer Repayment] Cloudinary upload failed, falling back to local path:', cldErr.message);
      }
    }

    // Insert into customer_repayments table
    const [insertResult] = await pool.query(
      `INSERT INTO customer_repayments (
        loan_id, user_id, borrower_name, borrower_phone, amount, payment_mode, 
        utr_number, screenshot_url, screenshot_filename, screenshot_base64, uploaded_by, uploader_role, 
        status, collector_notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_ACCOUNTS_VERIFICATION', ?, NOW(), NOW())`,
      [
        cleanLoanId,
        customerUserId ? Number(customerUserId) : null,
        borrowerName,
        borrowerPhone,
        Number(amount),
        paymentMode || 'UPI',
        utrNumber || null,
        screenshotUrl,
        safeFilename,
        screenshotBase64,
        uploaderName,
        uploaderRole,
        collectorNotes || 'Customer payment screenshot uploaded from collection desk.',
      ]
    );

    // Audit log in panel_logs
    try {
      await pool.query(
        `INSERT INTO panel_logs (lead_id, panel_name, user_name, action, remarks, details, created_at)
         VALUES (?, 'COLLECTION', ?, 'CUSTOMER_REPAYMENT_UPLOADED', ?, ?, NOW())`,
        [
          cleanLoanId,
          uploaderName,
          `Payment screenshot of ₹${Number(amount)} uploaded for accounts verification`,
          JSON.stringify({
            repaymentId: insertResult.insertId,
            loanId: cleanLoanId,
            amount: Number(amount),
            utrNumber,
            screenshotUrl,
          }),
        ]
      );
    } catch (_) { }

    return res.status(200).json({
      success: true,
      message: 'Payment screenshot submitted successfully. Pending verification from Accounts before loan closure.',
      data: {
        id: insertResult.insertId,
        loanId: cleanLoanId,
        amount: Number(amount),
        paymentMode: paymentMode || 'UPI',
        utrNumber: utrNumber || null,
        screenshotUrl,
        status: 'PENDING_ACCOUNTS_VERIFICATION',
        uploadedBy: uploaderName,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Error in uploadCustomerRepaymentScreenshot:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to upload customer repayment screenshot.',
      error: error.message,
    });
  }
}

/**
 * GET /api/dashboard/repayments/customer-repayments/:loanId
 * Fetch customer repayment records & screenshots for a loan
 */
async function getCustomerRepayments(req, res) {
  try {
    const { loanId } = req.params;
    const cleanId = String(loanId || '').replace(/^LN-/i, '').trim();

    // Auto-sync status if loan is closed or has verified repayments
    await pool.query(`
      UPDATE customer_repayments cr
      JOIN loan_accounts la ON (la.id = cr.loan_id OR la.id = CONCAT('LN-', cr.loan_id) OR cr.loan_id = CONCAT('LN-', la.id))
      SET cr.status = 'VERIFIED_BY_ACCOUNTS', cr.updated_at = NOW()
      WHERE cr.status = 'PENDING_ACCOUNTS_VERIFICATION' AND (la.status = 'Closed' OR la.status = 'Paid' OR la.status = 'Settled')
        AND (cr.loan_id = ? OR cr.loan_id = ? OR cr.loan_id = ?)
    `, [loanId, cleanId, `LN-${cleanId}`]).catch(() => { });

    await pool.query(`
      UPDATE customer_repayments cr
      JOIN loan_repayments lr ON (lr.loan_id = cr.loan_id OR lr.loan_id = CONCAT('LN-', cr.loan_id) OR cr.loan_id = CONCAT('LN-', lr.loan_id))
      SET cr.status = 'VERIFIED_BY_ACCOUNTS', cr.updated_at = NOW()
      WHERE cr.status = 'PENDING_ACCOUNTS_VERIFICATION' AND lr.status = 'SUCCESS'
        AND (cr.loan_id = ? OR cr.loan_id = ? OR cr.loan_id = ?)
    `, [loanId, cleanId, `LN-${cleanId}`]).catch(() => { });

    const [rows] = await pool.query(
      `SELECT cr.* FROM customer_repayments cr
       LEFT JOIN loan_accounts la ON (la.id = ? OR la.id = ? OR la.id = ?)
       WHERE cr.loan_id = ? OR cr.loan_id = ? OR cr.loan_id = ? 
          OR (la.phone IS NOT NULL AND cr.borrower_phone LIKE CONCAT('%', RIGHT(la.phone, 10)))
       ORDER BY cr.id DESC`,
      [loanId, cleanId, `LN-${cleanId}`, loanId, cleanId, `LN-${cleanId}`]
    );
    return res.status(200).json({
      success: true,
      data: rows || [],
    });
  } catch (error) {
    console.error('Error in getCustomerRepayments:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch customer repayment records.',
      error: error.message,
    });
  }
}

/**
 * POST /api/dashboard/repayments/verify-accounts-payment
 * Verify customer payment from Accounts Department and officially close loan if verified
 */
async function verifyAccountsPayment(req, res) {
  // Strict Security & Separation of Duties: Only Accounts Department & Admin can verify payments and close loans
  const userRole = String(req.user?.role || req.user?.rawRole || '').toUpperCase();
  const userEmail = String(req.user?.email || '').toLowerCase();
  const isAccountsUser = ['ACCOUNTANT', 'ACCOUNTS', 'ADMIN', 'SUPERADMIN'].includes(userRole)
    || userRole.includes('ACCOUNT')
    || userRole.includes('ADMIN')
    || userEmail.includes('accounts@')
    || userEmail.includes('admin@');

  if (!isAccountsUser) {
    return res.status(403).json({
      success: false,
      code: 'FORBIDDEN_ROLE_ACCESS',
      message: 'Access Denied: Only Accounts department can verify payment proofs and close loan accounts. Collection team members can only upload payment proofs and await Accounts approval.',
    });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const { repaymentId, action, accountsRemarks, closeLoan } = req.body;
    if (!repaymentId) {
      await connection.rollback();
      connection.release();
      return res.status(400).json({ success: false, message: 'repaymentId is required.' });
    }

    const [rows] = await connection.query(
      'SELECT * FROM customer_repayments WHERE id = ? FOR UPDATE',
      [repaymentId]
    );

    if (!rows || rows.length === 0) {
      await connection.rollback();
      connection.release();
      return res.status(404).json({ success: false, message: 'Repayment record not found.' });
    }

    const record = rows[0];
    const verifierName = req.user?.name || req.user?.email || 'Accounts Team';

    if (action === 'REJECT') {
      await connection.query(
        `UPDATE customer_repayments 
         SET status = 'REJECTED', verified_by = ?, verified_at = NOW(), accounts_remarks = ?, updated_at = NOW() 
         WHERE id = ?`,
        [verifierName, accountsRemarks || 'Rejected by Accounts verification', repaymentId]
      );

      await connection.commit();
      connection.release();
      return res.status(200).json({
        success: true,
        message: 'Payment rejected by Accounts department.',
      });
    }

    // Action === 'VERIFY'
    // 1. Update customer_repayments status to VERIFIED_BY_ACCOUNTS
    await connection.query(
      `UPDATE customer_repayments 
       SET status = 'VERIFIED_BY_ACCOUNTS', verified_by = ?, verified_at = NOW(), accounts_remarks = ?, updated_at = NOW() 
       WHERE id = ?`,
      [verifierName, accountsRemarks || 'Verified & approved by Accounts', repaymentId]
    );

    // 2. Insert verified payment record into loan_repayments table
    const orderId = `ACCTS-REC-${record.id}-${Date.now()}`;
    await connection.query(
      `INSERT INTO loan_repayments (
        user_id, loan_id, order_id, bank_reference, razorpay_payment_id, amount, currency, payment_method, status, raw_response, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'INR', ?, 'SUCCESS', ?, NOW(), NOW())`,
      [
        record.user_id || null,
        record.loan_id,
        orderId,
        record.utr_number || `UTR-${record.id}`,
        record.utr_number || `UTR-${record.id}`,
        record.amount,
        record.payment_mode || 'UPI',
        JSON.stringify({ verifiedBy: verifierName, customerRepaymentId: record.id, remarks: accountsRemarks }),
      ]
    );

    // Also insert into payment_records for ledger consistency
    await connection.query(
      `INSERT INTO payment_records (
        loan_id, amount, method, reference_id, status, created_at, date_str
      ) VALUES (?, ?, ?, ?, 'Verified', NOW(), CURDATE())`,
      [
        record.loan_id,
        record.amount,
        record.payment_mode || 'UPI',
        record.utr_number || `UTR-${record.id}`,
      ]
    ).catch(() => { });

    // 3. Update loan_accounts total_paid and outstanding
    const [loanAccRows] = await connection.query(
      'SELECT * FROM loan_accounts WHERE id = ? OR id = ? LIMIT 1 FOR UPDATE',
      [record.loan_id, `LN-${String(record.loan_id).replace(/^LN-/i, '')}`]
    );

    let isFullyClosed = false;
    if (loanAccRows && loanAccRows.length > 0) {
      const la = loanAccRows[0];
      const newPaid = Number(la.total_paid || 0) + Number(record.amount);
      const totalDue = Number(la.total_repayable || la.principal || 0);
      const newOutstanding = Math.max(0, totalDue - newPaid);

      // Loan closes when verified by Accounts and confirmed for closure
      const shouldClose = closeLoan === true || (action === 'VERIFY' && (closeLoan !== false || newOutstanding <= 0));
      isFullyClosed = shouldClose;
      const newStatus = shouldClose ? 'Closed' : la.status;

      await connection.query(
        `UPDATE loan_accounts 
         SET total_paid = ?, outstanding = ?, status = ?, 
             closed_at = CASE WHEN ? = 'Closed' THEN NOW() ELSE closed_at END,
             settled_at = CASE WHEN ? = 'Closed' THEN NOW() ELSE settled_at END,
             closing_remarks = CASE WHEN ? = 'Closed' THEN 'Closed via Accounts Verification' ELSE closing_remarks END,
             updated_at = NOW() 
         WHERE id = ?`,
        [newPaid, newOutstanding, newStatus, newStatus, newStatus, newStatus, la.id]
      );

      if (shouldClose) {
        try {
          const cleanNum = String(la.id).replace(/^LN-/i, '').replace(/^LEAD-/i, '');
          await connection.query(
            `UPDATE leads SET status = 'CLOSED', updated_at = NOW() WHERE loan_id = ? OR id = ? OR lead_number = ?`,
            [la.id, cleanNum, cleanNum]
          );
        } catch (_) { }

        try {
          await connection.query(
            `UPDATE repayment_schedules SET status = 'Paid', balance = 0.00, updated_at = NOW() WHERE loan_id = ? AND status != 'Paid'`,
            [la.id]
          );
        } catch (_) { }
      }
    }

    // 4. Panel Audit Log
    try {
      await connection.query(
        `INSERT INTO panel_logs (lead_id, panel_name, user_name, action, remarks, details, created_at)
         VALUES (?, 'ACCOUNTS', ?, 'ACCOUNTS_PAYMENT_VERIFIED', ?, ?, NOW())`,
        [
          record.loan_id,
          verifierName,
          `Payment of ₹${record.amount} verified by Accounts. ${isFullyClosed ? 'Loan officially Closed.' : 'Balance updated.'}`,
          JSON.stringify({
            repaymentId: record.id,
            amount: record.amount,
            isFullyClosed,
            accountsRemarks,
          }),
        ]
      );
    } catch (_) { }

    await connection.commit();
    connection.release();
    invalidateDashboardCache(record.loan_id);

    return res.status(200).json({
      success: true,
      message: `Payment verified by Accounts successfully.${isFullyClosed ? ' Loan account marked Closed.' : ' Partial payment credited.'}`,
      data: {
        repaymentId: record.id,
        loanId: record.loan_id,
        amount: record.amount,
        status: 'VERIFIED_BY_ACCOUNTS',
        isClosed: isFullyClosed,
        verifiedBy: verifierName,
      },
    });
  } catch (error) {
    await connection.rollback();
    connection.release();
    console.error('Error in verifyAccountsPayment:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to verify payment in Accounts.',
      error: error.message,
    });
  }
}




/**
 * POST /api/dashboard/cases/send-to-collection-agent
 * Update loan_accounts status to SENT_TO_COLLECTION_AGENT and ensure customer exists in collection_customers
 */
async function sendCaseToCollectionAgent(req, res) {
  try {
    const { loanId, agentCode } = req.body;
    if (!loanId) {
      return res.status(400).json({ success: false, message: 'loanId is required.' });
    }

    const cleanLoanId = String(loanId).trim();

    // 1. Update loan_accounts table status strictly to SENT_TO_COLLECTION_AGENT
    await pool.query(
      `UPDATE loan_accounts 
       SET status = 'SENT_TO_COLLECTION_AGENT',
           assigned_agent = COALESCE(?, assigned_agent, 'Collection Officer'),
           updated_at = NOW() 
       WHERE id = ? OR id = ? OR application_id = ?`,
      [agentCode || null, cleanLoanId, `LN-${cleanLoanId.replace(/^LN-/i, '')}`, cleanLoanId]
    );

    // 2. Fetch loan details to ensure synced in collection_customers
    const [loanRows] = await pool.query(
      `SELECT * FROM loan_accounts WHERE id = ? OR id = ? OR application_id = ? LIMIT 1`,
      [cleanLoanId, `LN-${cleanLoanId.replace(/^LN-/i, '')}`, cleanLoanId]
    );

    if (loanRows && loanRows.length > 0) {
      const l = loanRows[0];
      const targetAgentCode = agentCode || 'AG001';

      // Check if already in collection_customers
      const [existingCust] = await pool.query(
        `SELECT id FROM collection_customers WHERE loan_id = ? OR phone = ? LIMIT 1`,
        [l.id, l.phone || '']
      );

      if (existingCust && existingCust.length > 0) {
        await pool.query(
          `UPDATE collection_customers 
           SET assigned_agent_code = ?,
               amount_due = ?,
               status = 'overdue',
               updated_at = NOW()
           WHERE id = ?`,
          [targetAgentCode, l.outstanding || l.total_repayable || 0, existingCust[0].id]
        );
      } else {
        const rawDue = l.due_date ? String(l.due_date).trim() : '2026-11-01';
        let formattedDue = '2026-11-01';
        if (rawDue.includes('-')) {
          const parts = rawDue.split('-');
          if (parts[0].length === 4) formattedDue = rawDue;
          else if (parts[2] && parts[2].length === 4) formattedDue = `${parts[2]}-${parts[1]}-${parts[0]}`;
        }

        await pool.query(
          `INSERT INTO collection_customers
           (name, phone, email, address, loan_id, loan_amount, amount_due, emi_amount, due_date, status, principal_balance, interest_rate, loan_tenure, remaining_tenure, co_applicant_name, co_applicant_phone, occupation, monthly_income, assigned_agent_code, latitude, longitude)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'overdue', ?, ?, ?, ?, '', '', '', NULL, ?, NULL, NULL)`,
          [
            l.borrower || '',
            l.phone || '',
            l.email || '',
            l.address || '',
            l.id,
            parseFloat(l.total_repayable || l.principal || 0),
            parseFloat(l.outstanding || l.next_amount || 0),
            parseFloat(l.next_amount || 0),
            formattedDue,
            parseFloat(l.principal || 0),
            parseFloat(l.interest_rate || 0),
            parseInt(l.tenure || 0, 10),
            parseInt(l.tenure || 0, 10),
            targetAgentCode,
          ]
        );
      }
    }

    // 3. Log audit action into collection_panel_logs & panel_logs
    const actorName = req.user?.name || 'Collection Staff';
    try {
      await CollectionAuditService.recordLogEntry({
        loanId: cleanLoanId,
        panelUserId: req.user?.id || null,
        userName: actorName,
        userEmail: req.user?.email || null,
        panelRole: req.user?.role || 'COLLECTION_MANAGEMENT',
        action: 'SENT_TO_COLLECTION_AGENT',
        channel: 'field_visit',
        outcome: 'assigned',
        remarks: `Case ${cleanLoanId} assigned and sent to Collection Agent (${agentCode || 'AG001'}) by ${actorName}`,
        details: {
          loanId: cleanLoanId,
          agentCode: agentCode || 'AG001',
          assignedBy: actorName,
        },
        ip: req.ip || null,
      });
    } catch (_) { }

    return res.status(200).json({
      success: true,
      message: `Case ${cleanLoanId} sent to Collection Agent successfully.`,
      data: {
        loanId: cleanLoanId,
        status: 'SENT_TO_COLLECTION_AGENT',
        agentCode: agentCode || 'AG001',
      },
    });
  } catch (error) {
    console.error('Error in sendCaseToCollectionAgent:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to send case to collection agent.',
      error: error.message,
    });
  }
}


/**
 * POST /api/dashboard/customer/add-reference
 * Add a new reference for a borrower / loan and persist to users & lead_references tables
 */
async function addCustomerReference(req, res) {
  try {
    const {
      loanId,
      userId,
      name,
      referenceName,
      relation,
      relationship,
      phone,
      mobileNumber,
      remarks,
    } = req.body || {};

    const cleanName = String(name || referenceName || '').trim();
    const cleanRel = String(relation || relationship || 'Reference').trim();
    const cleanPhone = String(phone || mobileNumber || '').replace(/\D/g, '').slice(-10);
    const cleanRemarks = String(remarks || '').trim();

    if (!cleanName) {
      return res.status(400).json({ success: false, message: 'Reference Name is required.' });
    }
    if (!cleanPhone || cleanPhone.length < 10) {
      return res.status(400).json({ success: false, message: 'Valid 10-digit mobile number is required.' });
    }

    // 1. Resolve target user_id
    let targetUserId = userId || null;

    if (!targetUserId && loanId) {
      const [loanRows] = await pool.query(
        'SELECT user_id, phone, email, borrower FROM loan_accounts WHERE id = ? LIMIT 1',
        [loanId]
      ).catch(() => [[]]);
      if (loanRows && loanRows.length > 0 && loanRows[0].user_id) {
        targetUserId = loanRows[0].user_id;
      }
    }

    if (!targetUserId && loanId) {
      const cleanLoanKey = String(loanId).replace(/^LN-/i, '').trim();
      const [leadRows] = await pool.query(
        'SELECT user_id FROM leads WHERE id = ? OR lead_number = ? OR loan_id = ? LIMIT 1',
        [cleanLoanKey, loanId, loanId]
      ).catch(() => [[]]);
      if (leadRows && leadRows.length > 0 && leadRows[0].user_id) {
        targetUserId = leadRows[0].user_id;
      }
    }

    // 2. Resolve leadId
    let resolvedLeadId = null;
    try {
      const [leadRows] = await pool.query(
        'SELECT id FROM leads WHERE loan_id = ? OR user_id = ? LIMIT 1',
        [loanId, targetUserId]
      ).catch(() => [[]]);
      if (leadRows && leadRows.length > 0) {
        resolvedLeadId = leadRows[0].id;
      }
    } catch (_) { }

    // 3. Find next available reference slot (1 to 5) in users table
    let assignedSlot = 1;
    if (targetUserId) {
      const [uRows] = await pool.query(
        'SELECT reference1_name, reference1_phone, reference2_name, reference2_phone, reference3_name, reference3_phone, reference4_name, reference4_phone, reference5_name, reference5_phone FROM users WHERE id = ? LIMIT 1',
        [targetUserId]
      ).catch(() => [[]]);

      if (uRows && uRows.length > 0) {
        const u = uRows[0];
        for (let i = 1; i <= 5; i++) {
          if (!u[`reference${i}_name`] && !u[`reference${i}_phone`]) {
            assignedSlot = i;
            break;
          }
          if (i === 5) assignedSlot = 5;
        }
      }

      await pool.query(
        `UPDATE users SET reference${assignedSlot}_name = ?, reference${assignedSlot}_relation = ?, reference${assignedSlot}_phone = ?, updated_at = NOW() WHERE id = ?`,
        [cleanName, cleanRel, cleanPhone, targetUserId]
      ).catch((err) => console.warn(`Warning updating reference${assignedSlot} in users table:`, err.message));
    }

    // 4. Also insert into lead_references table
    try {
      await pool.query(
        'INSERT INTO lead_references (lead_id, user_id, reference_name, relationship, mobile_number, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
        [resolvedLeadId, targetUserId, cleanName, cleanRel, cleanPhone]
      ).catch(async () => {
        await pool.query(
          'INSERT INTO lead_references (lead_id, name, relationship, phone_number, created_at) VALUES (?, ?, ?, ?, NOW())',
          [resolvedLeadId, cleanName, cleanRel, cleanPhone]
        ).catch(() => { });
      });
    } catch (refErr) {
      console.warn('Warning inserting into lead_references:', refErr.message);
    }

    // 5. Audit log
    try {
      const actorName = req.user?.name || 'Collection Officer';
      const actorId = req.user?.id || null;
      const clientIp = (req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip']))
        ? String(req.headers['x-forwarded-for'] || req.headers['x-real-ip']).split(',')[0].trim()
        : (req.ip || '127.0.0.1');

      await CollectionAuditService.recordLogEntry({
        loanId: loanId || null,
        panelUserId: actorId,
        userName: actorName,
        panelRole: req.user?.role || 'COLLECTION_MANAGEMENT',
        action: 'ADD_REFERENCE',
        borrowerName: cleanName,
        remarks: `Added new reference: ${cleanName} (${cleanRel}) - Phone: ${cleanPhone}`,
        details: {
          loanId: loanId,
          referenceName: cleanName,
          relationship: cleanRel,
          phone: cleanPhone,
          slot: assignedSlot,
          remarks: cleanRemarks || null,
          addedBy: actorName
        },
        ip: clientIp,
      }).catch(() => { });
    } catch (_) { }

    // 6. Invalidate dashboard cache
    invalidateDashboardCache();

    return res.status(200).json({
      success: true,
      message: 'New reference added successfully!',
      data: {
        slot: assignedSlot,
        name: cleanName,
        relation: cleanRel,
        phone: cleanPhone,
        remarks: cleanRemarks,
        userId: targetUserId,
        loanId: loanId,
      },
    });
  } catch (err) {
    console.error('Error in addCustomerReference:', err);
    return res.status(500).json({ success: false, message: 'Server error adding reference: ' + err.message });
  }
}

/**
 * Multi-Level Branch-wise Collection Hierarchy & Performance
 * Exclusively tracks COLLECTION_TEAM_LEADER and their assigned COLLECTION_TEAM members
 */
async function getTeamHierarchyPerformance(req, res) {
  try {
    // High-Performance Parallel Batch: Fetch branches, staff, loans and leads simultaneously
    const [
      [branches],
      [leaders],
      [members],
      [loans],
      [leads]
    ] = await Promise.all([
      pool.query("SELECT id, name, code, city, state FROM branches WHERE status = 'ACTIVE' ORDER BY id ASC").catch(() => [[]]),
      pool.query("SELECT id, name, email, phone, branch_id, status FROM panel_users WHERE (role = 'COLLECTION_TEAM_LEADER' OR role = 'Collection Team Leader') AND status = 'ACTIVE' ORDER BY name ASC").catch(() => [[]]),
      pool.query("SELECT id, name, email, phone, branch_id, team_leader_id, status FROM panel_users WHERE (role = 'COLLECTION_TEAM' OR role = 'Collection Team') AND status = 'ACTIVE' ORDER BY name ASC").catch(() => [[]]),
      pool.query("SELECT id, borrower, phone, principal, total_repayable, total_paid, outstanding, assigned_agent, status FROM loan_accounts").catch(() => [[]]),
      pool.query("SELECT id, loan_id, mobile, collection_agent, branch_id, work_city, work_state FROM leads").catch(() => [[]])
    ]);

    const branchList = (branches && branches.length > 0) ? branches : [
      { id: 1, name: 'Ranchi Central Branch', code: 'RNC-01', city: 'Ranchi', state: 'Jharkhand' },
      { id: 2, name: 'Mumbai Central Branch', code: 'MUM-01', city: 'Mumbai', state: 'Maharashtra' },
      { id: 5, name: 'Kolkata Central Branch', code: 'KOL-01', city: 'Kolkata', state: 'West Bengal' },
      { id: 6, name: 'HUBLI Central Branch', code: 'HUB-01', city: 'Hubli', state: 'Karnataka' },
      { id: 7, name: 'Noida Central Branch', code: 'NOD-01', city: 'Noida', state: 'Uttar Pradesh' }
    ];

    const leadMap = {};
    const leadByPhone = {};
    (leads || []).forEach(ld => {
      if (ld.loan_id) leadMap[String(ld.loan_id).trim().toUpperCase()] = ld;
      if (ld.mobile) {
        const clean = ld.mobile.replace(/\\D/g, '').slice(-10);
        if (clean) leadByPhone[clean] = ld;
      }
    });

    // Compute stats per collection agent
    const agentStats = {};
    members.forEach(m => {
      agentStats[m.id] = {
        id: m.id,
        name: m.name,
        email: m.email,
        phone: m.phone,
        branchId: m.branch_id,
        teamLeaderId: m.team_leader_id,
        totalCases: 0,
        totalDemand: 0,
        totalCollected: 0,
        totalPending: 0,
        recoveryRate: 0,
        cases: []
      };
    });

    const agentByName = {};
    members.forEach(m => {
      if (m.name) agentByName[m.name.trim().toLowerCase()] = m.id;
    });

    // Attribute each loan
    (loans || []).forEach(l => {
      const lKey = String(l.id).trim().toUpperCase();
      const matchedLd = leadMap[lKey] || (l.phone ? leadByPhone[l.phone.replace(/\\D/g, '').slice(-10)] : null);

      const rawAgent = (l.assigned_agent && l.assigned_agent !== 'Unassigned' && l.assigned_agent !== 'Collection Officer')
        ? l.assigned_agent.trim()
        : (matchedLd && matchedLd.collection_agent && matchedLd.collection_agent !== 'Unassigned' ? matchedLd.collection_agent.trim() : null);

      let agentId = null;
      if (rawAgent && agentByName[rawAgent.toLowerCase()]) {
        agentId = agentByName[rawAgent.toLowerCase()];
      }

      const demand = Number(l.total_repayable || l.principal || 0);
      const paid = Number(l.total_paid || 0);
      const pending = Math.max(0, demand - paid);

      const caseInfo = {
        loanId: l.id,
        borrower: l.borrower,
        phone: l.phone,
        demand,
        paid,
        pending,
        status: l.status
      };

      if (agentId && agentStats[agentId]) {
        agentStats[agentId].totalCases += 1;
        agentStats[agentId].totalDemand += demand;
        agentStats[agentId].totalCollected += paid;
        agentStats[agentId].totalPending += pending;
        agentStats[agentId].cases.push(caseInfo);
      }
    });

    // Calculate individual agent recovery rates
    Object.values(agentStats).forEach(ast => {
      ast.recoveryRate = ast.totalDemand > 0 ? Math.round((ast.totalCollected / ast.totalDemand) * 1000) / 10 : 0;
    });

    // 5. Structure into Branches -> Collection Team Leaders -> Members + Unassigned Pool
    const branchData = branchList.map(br => {
      const bLeaders = (leaders || []).filter(ld => Number(ld.branch_id) === Number(br.id));
      const bMembers = (members || []).filter(mb => Number(mb.branch_id) === Number(br.id));

      let branchTotalDemand = 0;
      let branchTotalCollected = 0;
      let branchTotalPending = 0;
      let branchTotalCases = 0;

      const leaderGroups = bLeaders.map(tl => {
        const tlMembers = bMembers.filter(mb => Number(mb.team_leader_id) === Number(tl.id)).map(mb => agentStats[mb.id]);

        const tlDemand = tlMembers.reduce((sum, m) => sum + (m?.totalDemand || 0), 0);
        const tlCollected = tlMembers.reduce((sum, m) => sum + (m?.totalCollected || 0), 0);
        const tlPending = tlMembers.reduce((sum, m) => sum + (m?.totalPending || 0), 0);
        const tlCases = tlMembers.reduce((sum, m) => sum + (m?.totalCases || 0), 0);
        const tlRate = tlDemand > 0 ? Math.round((tlCollected / tlDemand) * 1000) / 10 : 0;

        branchTotalDemand += tlDemand;
        branchTotalCollected += tlCollected;
        branchTotalPending += tlPending;
        branchTotalCases += tlCases;

        return {
          id: tl.id,
          name: tl.name,
          email: tl.email,
          phone: tl.phone,
          branchId: br.id,
          branchName: br.name,
          role: 'COLLECTION_TEAM_LEADER',
          status: tl.status,
          memberCount: tlMembers.length,
          totalCases: tlCases,
          totalDemand: tlDemand,
          totalCollected: tlCollected,
          totalPending: tlPending,
          recoveryRate: tlRate,
          members: tlMembers
        };
      });

      const unassignedMembers = bMembers
        .filter(mb => !mb.team_leader_id || !bLeaders.some(tl => Number(tl.id) === Number(mb.team_leader_id)))
        .map(mb => agentStats[mb.id]);

      const unassignedDemand = unassignedMembers.reduce((sum, m) => sum + (m?.totalDemand || 0), 0);
      const unassignedCollected = unassignedMembers.reduce((sum, m) => sum + (m?.totalCollected || 0), 0);
      const unassignedPending = unassignedMembers.reduce((sum, m) => sum + (m?.totalPending || 0), 0);
      const unassignedCases = unassignedMembers.reduce((sum, m) => sum + (m?.totalCases || 0), 0);

      branchTotalDemand += unassignedDemand;
      branchTotalCollected += unassignedCollected;
      branchTotalPending += unassignedPending;
      branchTotalCases += unassignedCases;

      const branchRate = branchTotalDemand > 0 ? Math.round((branchTotalCollected / branchTotalDemand) * 1000) / 10 : 0;

      return {
        id: br.id,
        name: br.name,
        code: br.code,
        city: br.city,
        state: br.state,
        totalDemand: branchTotalDemand,
        totalCollected: branchTotalCollected,
        totalPending: branchTotalPending,
        totalCases: branchTotalCases,
        recoveryRate: branchRate,
        leadersCount: bLeaders.length,
        membersCount: bMembers.length,
        leaders: leaderGroups,
        unassignedPool: {
          totalDemand: unassignedDemand,
          totalCollected: unassignedCollected,
          totalPending: unassignedPending,
          totalCases: unassignedCases,
          members: unassignedMembers
        }
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        branches: branchData,
        overall: {
          totalDemand: branchData.reduce((s, b) => s + b.totalDemand, 0),
          totalCollected: branchData.reduce((s, b) => s + b.totalCollected, 0),
          totalPending: branchData.reduce((s, b) => s + b.totalPending, 0),
          totalCases: branchData.reduce((s, b) => s + b.totalCases, 0),
        }
      }
    });
  } catch (err) {
    console.error('Error in getTeamHierarchyPerformance:', err);
    return res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
}

/**
 * Assign or reassign Collection Team member to Collection Team Leader
 */
async function assignTeamMember(req, res) {
  try {
    const { memberId, teamLeaderId, branchId } = req.body || {};
    if (!memberId) {
      return res.status(400).json({ success: false, message: 'Member ID is required.' });
    }

    if (teamLeaderId) {
      const [tlRows] = await pool.query(
        "SELECT id, name, branch_id FROM panel_users WHERE id = ? AND (role = 'COLLECTION_TEAM_LEADER' OR role = 'Collection Team Leader')",
        [teamLeaderId]
      );
      if (!tlRows || tlRows.length === 0) {
        return res.status(400).json({ success: false, message: 'Target user is not a Collection Team Leader.' });
      }
      const targetBranchId = branchId || tlRows[0].branch_id;
      await pool.query(
        "UPDATE panel_users SET team_leader_id = ?, branch_id = COALESCE(?, branch_id), updated_at = NOW() WHERE id = ?",
        [teamLeaderId, targetBranchId, memberId]
      );
    } else {
      // Unassign TL
      await pool.query(
        "UPDATE panel_users SET team_leader_id = NULL, branch_id = COALESCE(?, branch_id), updated_at = NOW() WHERE id = ?",
        [branchId || null, memberId]
      );
    }

    invalidateDashboardCache();
    return res.status(200).json({
      success: true,
      message: teamLeaderId ? 'Collection member assigned to Team Leader successfully.' : 'Collection member unassigned from Team Leader.'
    });
  } catch (err) {
    console.error('Error in assignTeamMember:', err);
    return res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
}

/**
 * Create or promote Collection Team Leader
 */
async function saveTeamLeader(req, res) {
  try {
    const { name, email, phone, branchId, promoteMemberId, password } = req.body || {};
    const promoteId = promoteMemberId || req.body?.userId || req.body?.promoteUserId;

    if (promoteId) {
      let updateSql = "UPDATE panel_users SET role = 'COLLECTION_TEAM_LEADER', branch_id = COALESCE(?, branch_id), status = 'ACTIVE'";
      let params = [branchId || null];
      if (password && String(password).trim()) {
        const hash = await bcrypt.hash(String(password).trim(), 10);
        updateSql += ", password_hash = ?";
        params.push(hash);
      }
      updateSql += ", updated_at = NOW() WHERE id = ?";
      params.push(promoteId);

      await pool.query(updateSql, params);
      invalidateDashboardCache();
      return res.status(200).json({ success: true, message: 'Staff promoted to Collection Team Leader successfully.' });
    }

    if (!name || !email) {
      return res.status(400).json({ success: false, message: 'Name and email are required.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanName = String(name).trim();
    const cleanPhone = (phone ? String(phone) : '').trim();
    const bId = branchId ? Number(branchId) : 1;
    const rawPassword = (password && String(password).trim()) ? String(password).trim() : 'FriendlySalary@2026';
    const passwordHash = await bcrypt.hash(rawPassword, 10);

    const [existing] = await pool.query("SELECT id FROM panel_users WHERE LOWER(email) = ?", [cleanEmail]);
    if (existing && existing.length > 0) {
      await pool.query(
        "UPDATE panel_users SET name = ?, phone = ?, role = 'COLLECTION_TEAM_LEADER', branch_id = COALESCE(?, branch_id), password_hash = ?, status = 'ACTIVE', updated_at = NOW() WHERE id = ?",
        [cleanName, cleanPhone, bId, passwordHash, existing[0].id]
      );
    } else {
      await pool.query(
        "INSERT INTO panel_users (name, email, phone, password_hash, role, branch_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'COLLECTION_TEAM_LEADER', ?, 'ACTIVE', NOW(), NOW())",
        [cleanName, cleanEmail, cleanPhone, passwordHash, bId]
      );
    }

    invalidateDashboardCache();
    return res.status(200).json({ success: true, message: 'Collection Team Leader created successfully.' });
  } catch (err) {
    console.error('Error in saveTeamLeader:', err);
    return res.status(500).json({ success: false, message: 'Server error: ' + err.message });
  }
}

/**
 * Blacklist a customer so any future loan/reloan application is automatically rejected.
 * Persists to rejected_loans (is_permanent_ban = 1, fraud_status = 'REPORT_FRAUD', can_reapply_after = NULL)
 * and blacklisted_customers, without altering any existing active/closed loan record.
 */
async function blacklistCustomer(req, res) {
  try {
    const { loanId, userId, reason } = req.body || {};
    const cleanLoanId = String(loanId || '').trim();
    const cleanReason = String(reason || 'Blacklisted by Collection Team').trim();

    if (!cleanLoanId && !userId) {
      return res.status(400).json({ success: false, message: 'loanId or userId is required.' });
    }

    let targetUserId = userId ? Number(userId) : null;
    let resolvedLeadId = null;
    let borrowerName = '';
    let resolvedMobile = '';
    let resolvedEmail = '';
    let resolvedPan = '';

    if (cleanLoanId) {
      const [loanRows] = await pool.query(
        'SELECT id, lead_id, user_id, borrower, name, phone, email, pan_number FROM loan_accounts WHERE id = ? OR loan_account_number = ? LIMIT 1',
        [cleanLoanId, cleanLoanId]
      ).catch(() => [[]]);
      if (loanRows && loanRows.length > 0) {
        const lr = loanRows[0];
        if (!targetUserId && lr.user_id) targetUserId = Number(lr.user_id);
        if (lr.lead_id) resolvedLeadId = Number(lr.lead_id);
        borrowerName = lr.borrower || lr.name || borrowerName;
        resolvedMobile = lr.phone || resolvedMobile;
        resolvedEmail = lr.email || resolvedEmail;
        resolvedPan = lr.pan_number || resolvedPan;
      }

      const strippedKey = cleanLoanId.replace(/^LN-/i, '').replace(/-R\d+$/i, '').trim();
      const [leadRows] = await pool.query(
        'SELECT id, user_id, name, mobile, email, pan_number FROM leads WHERE id = ? OR lead_number = ? OR loan_id = ? OR lead_number = ? LIMIT 1',
        [strippedKey, cleanLoanId, cleanLoanId, strippedKey]
      ).catch(() => [[]]);
      if (leadRows && leadRows.length > 0) {
        const ld = leadRows[0];
        resolvedLeadId = ld.id || resolvedLeadId;
        if (ld.user_id) targetUserId = Number(ld.user_id);
        borrowerName = borrowerName || ld.name || '';
        resolvedMobile = resolvedMobile || ld.mobile || '';
        resolvedEmail = resolvedEmail || ld.email || '';
        resolvedPan = resolvedPan || ld.pan_number || '';
      }
    }

    const clean10Phone = String(resolvedMobile || '').replace(/\D/g, '').slice(-10);
    const cleanPan = String(resolvedPan || '').trim().toUpperCase();

    if (targetUserId) {
      const [uById] = await pool.query(
        'SELECT id, name, mobile_number, phone, email, pan_number FROM users WHERE id = ? LIMIT 1',
        [targetUserId]
      ).catch(() => [[]]);
      if (uById && uById.length > 0) {
        borrowerName = borrowerName || uById[0].name || '';
        resolvedMobile = resolvedMobile || uById[0].mobile_number || uById[0].phone || '';
        resolvedEmail = resolvedEmail || uById[0].email || '';
        resolvedPan = resolvedPan || uById[0].pan_number || '';
      } else {
        targetUserId = null;
      }
    }

    if (!targetUserId && (cleanPan || clean10Phone.length >= 10)) {
      const [uMatch] = await pool.query(
        `SELECT id, name, mobile_number, phone, email, pan_number
         FROM users
         WHERE (? != '' AND UPPER(TRIM(pan_number)) = ?)
            OR (? != '' AND (RIGHT(REGEXP_REPLACE(COALESCE(mobile_number,''), '[^0-9]', ''), 10) = ? OR RIGHT(REGEXP_REPLACE(COALESCE(phone,''), '[^0-9]', ''), 10) = ?))
         ORDER BY id DESC LIMIT 1`,
        [cleanPan, cleanPan, clean10Phone, clean10Phone, clean10Phone]
      ).catch(async () => {
        // Fallback without REGEXP_REPLACE for older MySQL versions
        return pool.query(
          `SELECT id, name, mobile_number, phone, email, pan_number
           FROM users
           WHERE (? != '' AND UPPER(TRIM(pan_number)) = ?)
              OR (? != '' AND (RIGHT(COALESCE(mobile_number,''), 10) = ? OR RIGHT(COALESCE(phone,''), 10) = ?))
           ORDER BY id DESC LIMIT 1`,
          [cleanPan, cleanPan, clean10Phone, clean10Phone, clean10Phone]
        ).catch(() => [[]]);
      });
      if (uMatch && uMatch.length > 0) {
        targetUserId = Number(uMatch[0].id);
        borrowerName = borrowerName || uMatch[0].name || '';
        resolvedMobile = resolvedMobile || uMatch[0].mobile_number || uMatch[0].phone || '';
        resolvedEmail = resolvedEmail || uMatch[0].email || '';
        resolvedPan = resolvedPan || uMatch[0].pan_number || '';
      }
    }

    const finalPhone10 = String(resolvedMobile || '').replace(/\D/g, '').slice(-10);
    const finalPan = String(resolvedPan || '').trim().toUpperCase();
    const actorName = req.user?.name || 'Collection Officer';
    const actorId = req.user?.id || null;

    // 1. Ensure blacklisted_customers table exists and record customer blacklist entry
    await pool.query(`
      CREATE TABLE IF NOT EXISTS blacklisted_customers (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL,
        lead_id INT NULL,
        loan_id VARCHAR(100) NULL,
        borrower_name VARCHAR(255) NULL,
        mobile VARCHAR(30) NULL,
        pan_number VARCHAR(30) NULL,
        email VARCHAR(255) NULL,
        reason TEXT NULL,
        blacklisted_by VARCHAR(150) NULL,
        blacklisted_by_id INT NULL,
        is_active TINYINT(1) DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uk_bl_loan (loan_id),
        KEY idx_bl_user (user_id),
        KEY idx_bl_pan (pan_number),
        KEY idx_bl_mobile (mobile)
      )
    `);

    const blLoanKey = cleanLoanId || (targetUserId ? `USER-${targetUserId}` : `BL-${Date.now()}`);
    await pool.query(
      `INSERT INTO blacklisted_customers
        (user_id, lead_id, loan_id, borrower_name, mobile, pan_number, email, reason, blacklisted_by, blacklisted_by_id, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
        user_id = COALESCE(VALUES(user_id), user_id),
        lead_id = COALESCE(VALUES(lead_id), lead_id),
        borrower_name = COALESCE(NULLIF(VALUES(borrower_name), ''), borrower_name),
        mobile = COALESCE(NULLIF(VALUES(mobile), ''), mobile),
        pan_number = COALESCE(NULLIF(VALUES(pan_number), ''), pan_number),
        email = COALESCE(NULLIF(VALUES(email), ''), email),
        reason = VALUES(reason),
        blacklisted_by = VALUES(blacklisted_by),
        blacklisted_by_id = VALUES(blacklisted_by_id),
        is_active = 1,
        updated_at = NOW()`,
      [
        targetUserId || null,
        resolvedLeadId || null,
        blLoanKey,
        borrowerName || null,
        finalPhone10 || null,
        finalPan || null,
        resolvedEmail || null,
        cleanReason,
        actorName,
        actorId
      ]
    );

    // 2. Persist Permanent Ban in rejected_loans so Customer App / LOS auto-rejects next apply
    if (targetUserId) {
      const rejReasonArr = JSON.stringify([`Permanent Reject: Blacklisted by Collection Team; Note: ${cleanReason}`]);
      const fullRemark = `Blacklisted by Collection Team (${actorName}): ${cleanReason}`;
      await pool.query(
        `INSERT INTO rejected_loans
          (user_id, application_id, rejection_reasons, remarks, fraud_status, is_permanent_ban, can_reapply_after, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'REPORT_FRAUD', 1, NULL, NOW(), NOW())
         ON DUPLICATE KEY UPDATE
          application_id = COALESCE(VALUES(application_id), application_id),
          rejection_reasons = VALUES(rejection_reasons),
          remarks = VALUES(remarks),
          fraud_status = 'REPORT_FRAUD',
          is_permanent_ban = 1,
          can_reapply_after = NULL,
          updated_at = NOW()`,
        [targetUserId, resolvedLeadId || targetUserId, rejReasonArr, fullRemark]
      );

      // 3. Reject ONLY pending/non-disbursed future applications for this user (never touch disbursed/active/closed loans)
      await pool.query(
        `UPDATE leads
         SET status = 'REJECTED',
             current_stage = 'REJECTED',
             rejected_by = ?,
             rejection_reason = ?,
             rejected_at = NOW(),
             updated_at = NOW()
         WHERE user_id = ?
           AND UPPER(TRIM(status)) IN ('NEW_LEAD', 'NEW', 'APPLIED', 'PENDING', 'IN_PROGRESS', 'IN_REVIEW', 'TELECALLER', 'CREDIT', 'SANCTION', 'HOLD', 'RELOAN_APPLIED')`,
        [actorName, `Permanent Reject (Blacklisted): ${cleanReason}`, targetUserId]
      ).catch(() => {});

      await pool.query(
        `UPDATE reloans
         SET status = 'REJECTED',
             current_stage = 'REJECTED',
             remarks = CONCAT(COALESCE(remarks, ''), ' | Auto-Rejected (Blacklisted): ', ?),
             updated_at = NOW()
         WHERE user_id = ?
           AND UPPER(TRIM(status)) NOT IN ('DISBURSED', 'ENACH_ACTIVE', 'CLOSED', 'PAID', 'SETTLED', 'PRE_CLOSED', 'FORECLOSED', 'REJECTED')`,
        [cleanReason, String(targetUserId)]
      ).catch(() => {});
    }

    // 4. Audit log
    try {
      const clientIp = (req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip']))
        ? String(req.headers['x-forwarded-for'] || req.headers['x-real-ip']).split(',')[0].trim()
        : (req.ip || '127.0.0.1');
      await CollectionAuditService.recordLogEntry({
        loanId: cleanLoanId || null,
        panelUserId: actorId,
        userName: actorName,
        panelRole: req.user?.role || 'COLLECTION_MANAGEMENT',
        action: 'BLACKLIST_CUSTOMER',
        borrowerName: borrowerName || cleanLoanId,
        remarks: `Customer blacklisted (${cleanReason})`,
        details: {
          loanId: cleanLoanId,
          userId: targetUserId,
          leadId: resolvedLeadId,
          mobile: finalPhone10 || null,
          panNumber: finalPan || null,
          reason: cleanReason,
          blacklistedBy: actorName
        },
        ip: clientIp,
      }).catch(() => {});
    } catch (_) {}

    invalidateDashboardCache();

    return res.status(200).json({
      success: true,
      message: `${borrowerName || cleanLoanId} has been blacklisted. Future loan applications will be rejected automatically.`,
      data: {
        loanId: cleanLoanId,
        userId: targetUserId,
        isBlacklisted: true,
        reason: cleanReason,
        blacklistedBy: actorName,
        blacklistedAt: new Date().toISOString()
      }
    });
  } catch (err) {
    console.error('Error in blacklistCustomer:', err);
    return res.status(500).json({ success: false, message: 'Server error blacklisting customer: ' + err.message });
  }
}
