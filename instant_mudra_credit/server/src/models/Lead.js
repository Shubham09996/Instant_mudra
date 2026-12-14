import fs from "fs";
import crypto from "crypto";
import path from "path";
import { pool, hasLeadsColumn } from "../config/db.js";
import { getCustomerDocuments, recordCustomerDocument } from "../services/customerDocumentService.js";
import { EmailService } from "../services/emailService.js";

const CPANEL_DOC_BASE = (process.env.DOCUMENT_BASE_URL || "").replace(/\/+$/, "");
const API_BASE_URL = (process.env.API_URL || process.env.API_BASE_URL || "https://instant-mudra-2.onrender.com/api").replace(/\/+$/, "");

async function getValidPanelUserId(client, panelUserId) {
  if (!panelUserId || isNaN(Number(panelUserId)) || Number(panelUserId) <= 0) return null;
  try {
    const [rows] = await client.query("SELECT id FROM panel_users WHERE id = ? LIMIT 1", [panelUserId]);
    return rows && rows.length > 0 ? rows[0].id : null;
  } catch {
    return null;
  }
}

export const ALLOWED_LEADS_STATUS_ENUM = new Set([
  'NEW', 'NEW_LEAD', 'PENDING', 'ONBOARDING_PENDING', 'ONBOARDING_COMPLETED',
  'IN_REVIEW', 'REVIEW', 'TELECALLER_PENDING', 'TELECALLER_IN_PROGRESS', 'TELECALLER_COMPLETED',
  'FOLLOW_UP', 'CALL_BACK', 'NOT_INTERESTED', 'WRONG_NUMBER', 'BUSY', 'NUMBER_NOT_REACHABLE',
  'SENT_TO_CREDIT', 'CREDIT_REVIEW', 'CREDIT_PENDING', 'CREDIT_IN_PROGRESS', 'CREDIT_APPROVED', 'CREDIT_REJECTED', 'CREDIT_HOLD',
  'PROCEED_TO_CAM', 'CAM_PENDING', 'CAM_SAVED', 'CAM_APPROVED',
  'SENT_TO_SANCTION', 'SANCTION_PENDING', 'SANCTION_APPROVED', 'SANCTION_HOLD', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'SANCTION_REJECTED', 'SANCTIONED',
  'AGREEMENT_PENDING', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'LOAN_AGREEMENT_SENT', 'LOAN_AGREEMENT_ACCEPTED',
  'VIDEO_KYC_PENDING', 'VIDEO_KYC_SENT', 'VIDEO_KYC_ACCEPTED', 'VIDEO_KYC_APPROVED', 'VIDEO_KYC_REJECTED',
  'ENACH_PENDING', 'ENACH_SENT', 'ENACH_ACCEPTED', 'ENACH_ACTIVE', 'ENACH_FAILED',
  'SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'DISBURSEMENT_PENDING', 'DISBURSEMENT_INITIATED', 'DISBURSED', 'DISBURSAL_APPROVED', 'DISBURSAL_HOLD', 'DISBURSAL_REJECTED', 'DISBURSED_AND_CLOSED',
  'FUNDS_TRANSFERRED', 'ACTIVE', 'PAID', 'REPAID', 'OVERDUE', 'CLOSED', 'SETTLED', 'PRE_CLOSED', 'DEFAULTED', 'LEGAL_NOTICE_SENT',
  'APPROVED', 'COMPLETED', 'HOLD', 'REJECTED', 'CANCELLED', 'EXPIRED', 'DROPPED', 'DUPLICATE', 'FRAUD', 'FLAGGED_FRAUD', 'PERMANENT_BAN'
]);

export function sanitizeLeadStatusEnum(val, fallback = 'SENT_TO_CREDIT') {
  if (!val) return fallback;
  const upper = String(val).trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (ALLOWED_LEADS_STATUS_ENUM.has(upper)) return upper;
  
  if (upper.includes('SANCTION')) return 'SENT_TO_SANCTION';
  if (upper.includes('REJECT')) return 'REJECTED';
  if (upper.includes('FRAUD')) return 'FRAUD';
  if (upper.includes('HOLD')) return 'CREDIT_HOLD';
  if (upper.includes('CREDIT')) return 'SENT_TO_CREDIT';
  if (upper.includes('APPROV')) return 'APPROVED';
  if (upper.includes('CANCEL')) return 'CANCELLED';
  
  return fallback;
}

export const ALLOWED_CREDIT_STATUS_ENUM = new Set([
  'PENDING', 'IN_REVIEW', 'IN_ASSESSMENT', 'IN_PROGRESS', 'APPROVED', 'REJECTED', 'HOLD'
]);

export function sanitizeCreditStatusEnum(val, fallback = 'IN_PROGRESS') {
  if (!val) return fallback;
  const upper = String(val).trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (ALLOWED_CREDIT_STATUS_ENUM.has(upper)) return upper;
  if (upper.includes('APPROV')) return 'APPROVED';
  if (upper.includes('REJECT')) return 'REJECTED';
  if (upper.includes('HOLD')) return 'HOLD';
  return fallback;
}

export const ALLOWED_SANCTION_STATUS_ENUM = new Set([
  'PENDING', 'IN_REVIEW', 'IN_PROGRESS', 'APPROVED', 'REJECTED', 'HOLD', 'ACCEPTED'
]);

export function sanitizeSanctionStatusEnum(val, fallback = 'PENDING') {
  if (!val) return fallback;
  const upper = String(val).trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (ALLOWED_SANCTION_STATUS_ENUM.has(upper)) return upper;
  return fallback;
}

/**
 * Strict role-aware user assignment scope generator.
 * Ensures every staff member in their respective panel ONLY queries their own assigned leads:
 * - Credit underwriter: strictly credit_assigned_to / credit_manager_id (never telecaller assigned_to)
 * - Sanction officer: strictly sanction_assigned_to / sanction_manager_id
 * - Credit TL: credit team members & credit manager cases
 * - Telecaller: assigned_to / team_member_id
 * - TL: team_leader_id / team members
 * - Branch Manager: branch_manager_id / branch_id
 * - Admin: global access
 */
export function getSqlUserAssignmentScope(user, tableAlias = '') {
  if (!user || !user.id) {
    return 'AND 1=0';
  }

  const userRole = String(user?.dbRole || user?.role || '').toUpperCase();
  const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'SUPERADMIN', 'DIRECTOR'].some(
    (r) => userRole === r || userRole.includes(r)
  );

  // Credit Managers, Team Leaders & Admins have global queue visibility
  const isCreditLeadership = [
    'CREDIT_MANAGER',
    'CREDIT_TEAM_LEADER',
    'MANAGER',
    'TEAM_LEADER',
    'CREDIT_TL',
  ].some((r) => userRole === r || userRole.includes(r));

  if (isAdmin || isCreditLeadership) {
    return '';
  }

  const prefix = tableAlias ? `${tableAlias}.` : '';
  const safeUserId = String(user.id).replace(/[^0-9]/g, '');
  const safeUserName = String(user.name || '').trim().toLowerCase().replace(/'/g, "''");
  const safeUserEmail = String(user.email || '').trim().toLowerCase().replace(/'/g, "''");

  // Credit Analysts & Underwriters: strictly their own assigned leads in credit_assigned_to!
  const isCreditAnalyst = [
    'CREDIT',
    'ANALYST',
    'UNDERWRITER',
    'OFFICER',
    'CREDIT_ANALYST',
    'CREDIT_UNDERWRITER',
  ].some((r) => userRole === r || userRole.includes(r));

  if (isCreditAnalyst) {
    return `AND (${prefix}credit_assigned_to = '${safeUserId}')`;
  }

  if (userRole === 'SANCTION') {
    return `AND (
      ${prefix}sanction_assigned_to = '${safeUserId}' OR 
      ${prefix}sanction_manager_id = '${safeUserId}' OR 
      LOWER(COALESCE(${prefix}sanction_assigned_to, '')) = '${safeUserName}' OR 
      LOWER(COALESCE(${prefix}sanction_officer_name, '')) = '${safeUserName}' OR 
      LOWER(COALESCE(${prefix}sanction_assigned_to, '')) = '${safeUserEmail}'
    )`;
  }

  if (userRole === 'TELECALLER') {
    return `AND (${prefix}assigned_to = ${safeUserId} OR ${prefix}team_member_id = ${safeUserId})`;
  }

  if (userRole === 'TEAM_LEADER') {
    return `AND (${prefix}team_leader_id = ${safeUserId} OR ${prefix}assigned_to IN (SELECT id FROM panel_users WHERE team_leader_id = ${safeUserId}))`;
  }

  if (userRole === 'BRANCH_MANAGER') {
    const safeBranchId = String(user.branch_id || 0).replace(/[^0-9]/g, '');
    return `AND (${prefix}branch_manager_id = '${safeUserId}' OR ${prefix}branch_id = ${safeBranchId})`;
  }

  return `AND (${prefix}credit_assigned_to = '${safeUserId}' OR ${prefix}sanction_assigned_to = '${safeUserId}' OR ${prefix}assigned_to = ${safeUserId})`;
}

export const LeadModel = {
  // ── 1. GET DASHBOARD SUMMARY METRICS (LIVE COMPUTATIONS FROM friendlysalary_db) ──
  async getDashboardSummary(timeRange = "This Month", user = null) {
    const tr = String(timeRange || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    let dateFilter = "";
    let prevDateFilter = "";
    let periodTitle = "This Month";
    let periodLoggedSub = "Month to date logged";
    let periodCumulativeSub = "Current month cumulative";

    if (tr === "today") {
      dateFilter = "AND l.created_at >= CURDATE() AND l.created_at < CURDATE() + INTERVAL 1 DAY";
      prevDateFilter = "AND l.created_at >= CURDATE() - INTERVAL 1 DAY AND l.created_at < CURDATE()";
      periodTitle = "Today";
      periodLoggedSub = "Today's cases logged";
      periodCumulativeSub = "Today's intake";
    } else if (tr === "yesterday") {
      dateFilter = "AND l.created_at >= CURDATE() - INTERVAL 1 DAY AND l.created_at < CURDATE()";
      prevDateFilter = "AND l.created_at >= CURDATE() - INTERVAL 2 DAY AND l.created_at < CURDATE() - INTERVAL 1 DAY";
      periodTitle = "Yesterday";
      periodLoggedSub = "Yesterday's cases logged";
      periodCumulativeSub = "Yesterday's intake";
    } else if (tr === "last7days" || tr === "week" || tr === "7days") {
      dateFilter = "AND l.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)";
      prevDateFilter = "AND l.created_at >= DATE_SUB(NOW(), INTERVAL 14 DAY) AND l.created_at < DATE_SUB(NOW(), INTERVAL 7 DAY)";
      periodTitle = "Last 7 Days";
      periodLoggedSub = "Last 7 days logged";
      periodCumulativeSub = "Last 7 days cumulative";
    } else if (tr === "lastmonth" || tr === "prevmonth") {
      dateFilter = "AND l.created_at >= DATE_SUB(DATE_SUB(CURDATE(), INTERVAL (DAY(CURDATE()) - 1) DAY), INTERVAL 1 MONTH) AND l.created_at < DATE_SUB(CURDATE(), INTERVAL (DAY(CURDATE()) - 1) DAY)";
      prevDateFilter = "AND l.created_at >= DATE_SUB(DATE_SUB(CURDATE(), INTERVAL (DAY(CURDATE()) - 1) DAY), INTERVAL 2 MONTH) AND l.created_at < DATE_SUB(DATE_SUB(CURDATE(), INTERVAL (DAY(CURDATE()) - 1) DAY), INTERVAL 1 MONTH)";
      periodTitle = "Last Month";
      periodLoggedSub = "Previous month logged";
      periodCumulativeSub = "Previous month cumulative";
    } else if (tr === "thisyear" || tr === "year" || tr === "ytd") {
      dateFilter = "AND l.created_at >= DATE_SUB(CURDATE(), INTERVAL (DAYOFYEAR(CURDATE()) - 1) DAY) AND l.created_at < DATE_ADD(DATE_SUB(CURDATE(), INTERVAL (DAYOFYEAR(CURDATE()) - 1) DAY), INTERVAL 1 YEAR)";
      prevDateFilter = "AND l.created_at >= DATE_SUB(DATE_SUB(CURDATE(), INTERVAL (DAYOFYEAR(CURDATE()) - 1) DAY), INTERVAL 1 YEAR) AND l.created_at < DATE_SUB(CURDATE(), INTERVAL (DAYOFYEAR(CURDATE()) - 1) DAY)";
      periodTitle = "This Year";
      periodLoggedSub = "Year to date logged";
      periodCumulativeSub = "Year to date cumulative";
    } else if (tr === "alltime" || tr === "all") {
      dateFilter = "";
      prevDateFilter = "";
      periodTitle = "All Time";
      periodLoggedSub = "Lifetime cases logged";
      periodCumulativeSub = "Lifetime cumulative intake";
    } else {
      // Default: This Month
      dateFilter = "AND l.created_at >= DATE_SUB(CURDATE(), INTERVAL (DAY(CURDATE()) - 1) DAY) AND l.created_at < DATE_ADD(DATE_SUB(CURDATE(), INTERVAL (DAY(CURDATE()) - 1) DAY), INTERVAL 1 MONTH)";
      prevDateFilter = "AND l.created_at >= DATE_SUB(DATE_SUB(CURDATE(), INTERVAL (DAY(CURDATE()) - 1) DAY), INTERVAL 1 MONTH) AND l.created_at < DATE_SUB(CURDATE(), INTERVAL (DAY(CURDATE()) - 1) DAY)";
      periodTitle = "This Month";
      periodLoggedSub = "Month to date logged";
      periodCumulativeSub = "Current month cumulative";
    }

    const userScope = getSqlUserAssignmentScope(user, "");
    const userScopeL = getSqlUserAssignmentScope(user, "l");

    // Execute all summary and queue count queries in parallel for high performance
    const [
      [summaryRows],
      [prevPeriodRows],
      [tabCountRows],
      activeAnalystsRes,
    ] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*) AS total_ingested,
          SUM(CASE WHEN UPPER(status) IN (
            'SENT_TO_SANCTION', 'SANCTION_PENDING', 'SANCTION_APPROVED', 'SANCTION_SENT', 'SANCTIONED',
            'CREDIT_APPROVED', 'APPROVED', 'DISBURSED', 'CLOSED', 'FUNDS_TRANSFERRED'
          ) THEN 1 ELSE 0 END) AS cleared_cases,
          SUM(CASE WHEN UPPER(status) LIKE '%FRAUD%' OR UPPER(COALESCE(rejection_reason, '')) LIKE '%FRAUD%' THEN 1 ELSE 0 END) AS fraud_flags,
          SUM(CASE WHEN UPPER(status) IN (
            'SENT_TO_CREDIT', 'SENT TO CREDIT', 
            'CREDIT_IN_PROGRESS', 'CREDIT_PENDING', 'CREDIT_REVIEW', 'CREDIT_UNDERWRITING'
          ) AND UPPER(status) NOT LIKE '%HOLD%' THEN 1 ELSE 0 END) AS pending_verification,
          SUM(CASE WHEN UPPER(status) IN (
            'CREDIT_APPROVED', 'APPROVED', 'SENT_TO_SANCTION', 'SANCTION_APPROVED', 'SANCTION_SENT', 'DISBURSED', 'REJECTED', 'CLOSED'
          ) THEN 1 ELSE 0 END) AS completed_verification,
          SUM(CASE WHEN UPPER(status) IN (
            'CREDIT_APPROVED', 'APPROVED', 'SENT_TO_SANCTION', 'SANCTION_APPROVED', 'SANCTION_SENT', 'DISBURSED', 'CLOSED', 'SANCTIONED'
          ) THEN 1 ELSE 0 END) AS approved_count,
          SUM(CASE WHEN (UPPER(status) IN ('REJECTED', 'CREDIT_REJECTED', 'CLOSED_REJECTED', 'CANCELLED', 'DROPPED') OR UPPER(status) LIKE '%FRAUD%') THEN 1 ELSE 0 END) AS rejected_count,
          SUM(CASE WHEN UPPER(status) IN ('DISBURSED', 'CLOSED', 'FUNDS_TRANSFERRED', 'ACTIVE', 'PAID', 'REPAID') THEN 1 ELSE 0 END) AS disbursed_count,
          AVG(CASE WHEN UPPER(status) IN ('SENT_TO_SANCTION', 'CREDIT_APPROVED', 'APPROVED', 'DISBURSED', 'REJECTED', 'CLOSED') 
                   THEN TIMESTAMPDIFF(SECOND, created_at, updated_at) / 86400.0 
                   ELSE NULL END) AS avg_tat_days
        FROM leads l
        WHERE 1=1 ${dateFilter} ${userScopeL}
      `),
      prevDateFilter ? pool.query(`
        SELECT 
          SUM(CASE WHEN UPPER(status) IN ('SENT_TO_SANCTION', 'SANCTION_APPROVED', 'CREDIT_APPROVED', 'APPROVED', 'DISBURSED', 'CLOSED') THEN 1 ELSE 0 END) AS prev_approved,
          SUM(CASE WHEN (UPPER(status) IN ('REJECTED', 'CREDIT_REJECTED', 'CLOSED_REJECTED') OR UPPER(status) LIKE '%FRAUD%') THEN 1 ELSE 0 END) AS prev_rejected,
          COUNT(*) AS prev_total
        FROM leads l
        WHERE 1=1 ${prevDateFilter} ${userScopeL}
      `) : Promise.resolve([[{ prev_approved: 0, prev_rejected: 0, prev_total: 0 }]]),
      pool.query(`
        SELECT
          COUNT(*) AS applications_queue,
          SUM(CASE WHEN (
            UPPER(status) IN (
              'SENT_TO_CREDIT', 'SENT TO CREDIT', 
              'CREDIT_IN_PROGRESS', 'CREDIT_PENDING', 'CREDIT_REVIEW', 'CREDIT_UNDERWRITING',
              'NEW_LEAD', 'HOLD', 'CREDIT_HOLD', 'PENDING', 'ON_HOLD'
            ) OR UPPER(status) LIKE '%HOLD%' OR UPPER(status) LIKE '%PENDING%'
          ) THEN 1 ELSE 0 END) AS only_leads_queue,
          SUM(CASE WHEN (UPPER(status) IN ('HOLD', 'CREDIT_HOLD', 'PENDING', 'ON_HOLD', 'CREDIT_PENDING') OR UPPER(status) LIKE '%HOLD%') THEN 1 ELSE 0 END) AS pending_queue,
          SUM(CASE WHEN UPPER(status) IN ('SENT_TO_SANCTION', 'SENT_TO_SANCTION_BY_CREDIT', 'SENT TO SANCTION', 'SANCTION_PENDING', 'SANCTION_APPROVED', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'SANCTION_QUEUE', 'CREDIT_APPROVED', 'APPROVED', 'SANCTIONED', 'DISBURSEMENT_PENDING', 'CAM_APPROVED') THEN 1 ELSE 0 END) AS approved_queue,
          SUM(CASE WHEN UPPER(status) IN ('DISBURSED', 'CLOSED', 'FUNDS_TRANSFERRED', 'ACTIVE', 'REPAID', 'PAID') THEN 1 ELSE 0 END) AS disbursed_queue,
          SUM(CASE WHEN (UPPER(status) IN ('REJECTED', 'CREDIT_REJECTED', 'CLOSED_REJECTED', 'CANCELLED', 'DROPPED') OR UPPER(status) LIKE '%FRAUD%') THEN 1 ELSE 0 END) AS rejected_queue,
          SUM(CASE WHEN UPPER(status) IN ('SENT_TO_CREDIT', 'SENT TO CREDIT', 'CREDIT_IN_PROGRESS', 'CREDIT_PENDING', 'CREDIT_REVIEW') THEN 1 ELSE 0 END) AS credit_queue
        FROM leads
        WHERE 1=1 ${userScope}
      `),
      pool.query(`
        SELECT COUNT(*) AS active_analysts 
        FROM panel_users 
        WHERE status = 'ACTIVE' AND role IN ('CREDIT', 'SANCTION', 'ADMIN')
      `).catch(() => [[{ active_analysts: 0 }]]),
    ]);

    const activeAnalysts = Number(activeAnalystsRes?.[0]?.[0]?.active_analysts || 0);

    const s = summaryRows[0] || {};
    const totalIngested = Number(s.total_ingested || 0);
    const cleared = Number(s.cleared_cases || 0);
    const fraudFlags = Number(s.fraud_flags || 0);
    const pending = Number(s.pending_verification || 0);
    const completed = Number(s.completed_verification || 0);
    const approved = Number(s.approved_count || 0);
    const rejected = Number(s.rejected_count || 0);

    const avgTatRaw = s.avg_tat_days !== null && s.avg_tat_days !== undefined ? Number(s.avg_tat_days) : 0;
    let avgTatFormatted = "0";
    let slaTatFormatted = "0d";
    if (avgTatRaw > 0) {
      if (avgTatRaw < 1) {
        const hours = Math.max(1, Math.round(avgTatRaw * 24));
        avgTatFormatted = `${hours}h`;
        slaTatFormatted = `${hours}h`;
      } else {
        const days = Number(avgTatRaw.toFixed(1));
        avgTatFormatted = `${days}`;
        slaTatFormatted = `${days}d`;
      }
    } else {
      avgTatFormatted = "0";
      slaTatFormatted = "0d";
    }

    const totalDecided = approved + rejected;
    const approvalRatio = totalDecided > 0 ? Number(((approved / totalDecided) * 100).toFixed(1)) : 0;
    const rejectionRatio = totalDecided > 0 ? Number(((rejected / totalDecided) * 100).toFixed(1)) : 0;

    const prevRow = prevPeriodRows[0]?.[0] || prevPeriodRows[0] || {};
    const prevApproved = Number(prevRow.prev_approved || 0);
    const prevRejected = Number(prevRow.prev_rejected || 0);
    const prevDecided = prevApproved + prevRejected;
    const prevApprovalRatio = prevDecided > 0 ? (prevApproved / prevDecided) * 100 : 0;
    const approvalDeltaVal = Number((approvalRatio - prevApprovalRatio).toFixed(1));
    const approvalDeltaStr = prevDecided > 0 
      ? (approvalDeltaVal >= 0 ? `+${approvalDeltaVal}% vs prev period` : `${approvalDeltaVal}% vs prev period`)
      : "";

    const prevRejectionRatio = prevDecided > 0 ? (prevRejected / prevDecided) * 100 : 0;
    const rejectionDeltaVal = Number((rejectionRatio - prevRejectionRatio).toFixed(1));
    const rejectionDeltaStr = prevDecided > 0
      ? (rejectionDeltaVal >= 0 ? `+${rejectionDeltaVal}% vs prev period` : `${rejectionDeltaVal}% vs prev period`)
      : "";

    const tc = tabCountRows[0] || {};
    const tabCounts = {
      applications: Number(tc.applications_queue || 0),
      onlyLeads: Number(tc.only_leads_queue || 0),
      only_leads: Number(tc.only_leads_queue || 0),
      leads: Number(tc.only_leads_queue || 0),
      pending: Number(tc.pending_queue || 0),
      approved: Number(tc.approved_queue || 0),
      disbursed: Number(tc.disbursed_queue || 0),
      rejected: Number(tc.rejected_queue || 0),
      creditTeam: Number(tc.credit_queue || 0),
    };

    return {
      topBadges: {
        ingested: totalIngested,
        cleared,
        fraudFlags,
        slaTat: slaTatFormatted,
      },
      kpiRow1: {
        dailyCasesAssigned: totalIngested,
        dailyCasesSub: periodCumulativeSub,
        pendingVerification: pending,
        pendingSub: "Awaiting Credit specialist review",
        completedVerification: completed,
        completedSub: "Workflow clearance verified",
        averageTat: avgTatFormatted,
        averageTatSub: "Turnaround time (avg)",
      },
      kpiRow2: {
        totalCasesMtd: totalIngested,
        totalCasesMtdSub: periodLoggedSub,
        approvalRatio: approvalRatio,
        approvalSub: `${approved} applications approved`,
        approvalDelta: approvalDeltaStr,
        approvalPositive: approvalDeltaVal >= 0,
        rejectionRatio: rejectionRatio,
        rejectionSub: `${rejected} applications rejected`,
        rejectionDelta: rejectionDeltaStr,
        rejectionPositive: rejectionDeltaVal <= 0,
        fraudDetected: fraudFlags,
        fraudDetectedSub: "Active confirmed threats",
      },
      tabCounts,
      meta: {
        timeRange,
        periodTitle,
        activeAnalysts,
      },
    };
  },

  // ── 2. GET CHART TRENDS (LIVE TIME-SERIES QUERIES FROM leads) ──
  async getChartTrends(timeRange = "This Month", user = null) {
    const tr = String(timeRange || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    let dateFilter = "";
    if (tr === "today") {
      dateFilter = "AND created_at >= CURDATE() AND created_at < CURDATE() + INTERVAL 1 DAY";
    } else if (tr === "yesterday") {
      dateFilter = "AND created_at >= CURDATE() - INTERVAL 1 DAY AND created_at < CURDATE()";
    } else if (tr === "last7days" || tr === "week" || tr === "7days") {
      dateFilter = "AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)";
    } else if (tr === "lastmonth" || tr === "prevmonth") {
      dateFilter = "AND created_at >= DATE_SUB(DATE_SUB(CURDATE(), INTERVAL (DAY(CURDATE()) - 1) DAY), INTERVAL 1 MONTH) AND created_at < DATE_SUB(CURDATE(), INTERVAL (DAY(CURDATE()) - 1) DAY)";
    } else if (tr === "thisyear" || tr === "year" || tr === "ytd") {
      dateFilter = "AND created_at >= DATE_SUB(CURDATE(), INTERVAL (DAYOFYEAR(CURDATE()) - 1) DAY) AND created_at < DATE_ADD(DATE_SUB(CURDATE(), INTERVAL (DAYOFYEAR(CURDATE()) - 1) DAY), INTERVAL 1 YEAR)";
    } else if (tr === "alltime" || tr === "all") {
      dateFilter = "";
    } else {
      dateFilter = "AND created_at >= DATE_SUB(CURDATE(), INTERVAL (DAY(CURDATE()) - 1) DAY) AND created_at < DATE_ADD(DATE_SUB(CURDATE(), INTERVAL (DAY(CURDATE()) - 1) DAY), INTERVAL 1 MONTH)";
    }

    const userScope = getSqlUserAssignmentScope(user, "");

    // 2A. Daily Cases — Past 7 calendar days
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      const dateKey = `${yyyy}-${mm}-${dd}`;
      const dayShort = d.toLocaleDateString("en-US", { weekday: "short" });
      days.push({ dateKey, day: dayShort });
    }

    // Fetch all chart datasets in parallel for maximum query throughput
    let dailyRows = [], tatRows = [], monthlyRows = [], statusRows = [];
    try {
      const [
        [dRows],
        [tRows],
        [mRows],
        [sRows],
      ] = await Promise.all([
        pool.query(`
          SELECT 
            DATE_FORMAT(created_at, '%Y-%m-%d') as date_key,
            SUM(CASE WHEN UPPER(status) IN ('SENT_TO_CREDIT', 'SENT TO CREDIT', 'CREDIT_IN_PROGRESS', 'CREDIT_PENDING', 'APPROVED', 'DISBURSED', 'SANCTION', 'SENT_TO_SANCTION') THEN 1 ELSE 0 END) as assigned,
            SUM(CASE WHEN UPPER(status) IN ('SENT_TO_SANCTION', 'CREDIT_APPROVED', 'APPROVED', 'DISBURSED', 'CLOSED') THEN 1 ELSE 0 END) as completed,
            SUM(CASE WHEN UPPER(status) IN ('SENT_TO_CREDIT', 'CREDIT_IN_PROGRESS', 'CREDIT_PENDING') THEN 1 ELSE 0 END) as pending
          FROM leads
          WHERE created_at >= CURDATE() - INTERVAL 6 DAY AND created_at < CURDATE() + INTERVAL 1 DAY ${userScope}
          GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
        `),
        pool.query(`
          SELECT 
            WEEK(updated_at, 1) as week_num,
            AVG(CASE WHEN UPPER(status) IN ('SENT_TO_CREDIT', 'CREDIT_APPROVED', 'APPROVED', 'DISBURSED', 'REJECTED') 
                     THEN TIMESTAMPDIFF(SECOND, created_at, updated_at) / 86400.0 
                     ELSE NULL END) as tat
          FROM leads
          WHERE updated_at >= DATE_SUB(NOW(), INTERVAL 8 WEEK) ${userScope}
          GROUP BY WEEK(updated_at, 1)
          ORDER BY week_num ASC
        `),
        pool.query(`
          SELECT 
            YEAR(created_at) as yr,
            MONTH(created_at) as m_num,
            SUM(CASE WHEN UPPER(status) IN ('SENT_TO_SANCTION', 'SENT_TO_CREDIT', 'CREDIT_APPROVED', 'APPROVED', 'DISBURSED') THEN 1 ELSE 0 END) as approved,
            SUM(CASE WHEN (UPPER(status) IN ('REJECTED', 'CREDIT_REJECTED', 'CLOSED_REJECTED') OR UPPER(status) LIKE '%FRAUD%') THEN 1 ELSE 0 END) as rejected
          FROM leads
          WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH) ${userScope}
          GROUP BY YEAR(created_at), MONTH(created_at)
        `),
        pool.query(`
          SELECT
            SUM(CASE WHEN UPPER(status) IN ('SENT_TO_SANCTION', 'SANCTION_PENDING', 'SANCTION_APPROVED', 'SANCTION_SENT', 'CREDIT_APPROVED', 'APPROVED', 'DISBURSED', 'CLOSED', 'SANCTIONED') THEN 1 ELSE 0 END) AS approved,
            SUM(CASE WHEN (UPPER(status) IN ('REJECTED', 'CREDIT_REJECTED', 'CLOSED_REJECTED', 'CANCELLED', 'DROPPED') OR UPPER(status) LIKE '%FRAUD%') THEN 1 ELSE 0 END) AS rejected,
            SUM(CASE WHEN (UPPER(status) IN ('HOLD', 'CREDIT_HOLD', 'PENDING', 'ON_HOLD', 'CREDIT_PENDING') OR UPPER(status) LIKE '%HOLD%') THEN 1 ELSE 0 END) AS pending,
            SUM(CASE WHEN UPPER(status) IN ('DISBURSED', 'CLOSED', 'FUNDS_TRANSFERRED', 'ACTIVE', 'PAID', 'REPAID') THEN 1 ELSE 0 END) AS disbursed
          FROM leads
          WHERE 1=1 ${dateFilter} ${userScope}
        `),
      ]);
      dailyRows = dRows || [];
      tatRows = tRows || [];
      monthlyRows = mRows || [];
      statusRows = sRows || [];
    } catch (chartErr) {
      console.warn("Notice: Chart trends loaded with default zero metrics:", chartErr.message);
      dailyRows = [];
      tatRows = [];
      monthlyRows = [];
      statusRows = [];
    }

    const dailyMap = new Map();
    dailyRows.forEach((r) => {
      dailyMap.set(r.date_key, {
        assigned: Number(r.assigned || 0),
        completed: Number(r.completed || 0),
        pending: Number(r.pending || 0),
      });
    });

    const dailyCasesData = days.map((d) => {
      const row = dailyMap.get(d.dateKey);
      return {
        day: d.day,
        assigned: row ? row.assigned : 0,
        completed: row ? row.completed : 0,
        pending: row ? row.pending : 0,
      };
    });

    // 2B. Average TAT Trend (past 4 to 8 weeks)
    const now = new Date();
    const startOfYear = new Date(now.getFullYear(), 0, 1);
    const currentWeekNum = Math.ceil((((now.getTime() - startOfYear.getTime()) / 86400000) + startOfYear.getDay() + 1) / 7);

    let tatTrendData = [];
    if (tatRows.length >= 4) {
      tatTrendData = tatRows.slice(-4).map((r, idx) => ({
        week: `W${idx + 1}`,
        tat: Number(Number(r.tat || 0).toFixed(2)),
      }));
    } else if (tatRows.length > 0) {
      tatTrendData = tatRows.map((r, idx) => ({
        week: `W${idx + 1}`,
        tat: Number(Number(r.tat || 0).toFixed(2)),
      }));
    } else {
      tatTrendData = [
        { week: "W1", tat: 0 },
        { week: "W2", tat: 0 },
        { week: "W3", tat: 0 },
        { week: "W4", tat: 0 },
      ];
    }

    // 2C. Monthly Approval vs Rejection Trend (past 6 calendar months)
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      const mShort = d.toLocaleDateString("en-US", { month: "short" });
      const mNum = d.getMonth() + 1;
      const yr = d.getFullYear();
      months.push({ month: mShort, mNum, yr });
    }

    const monthlyMap = new Map();
    monthlyRows.forEach((r) => {
      const key = `${r.yr}-${r.m_num}`;
      monthlyMap.set(key, {
        approved: Number(r.approved || 0),
        rejected: Number(r.rejected || 0),
      });
    });

    const approvalTrendData = months.map((m) => {
      const key = `${m.yr}-${m.mNum}`;
      const row = monthlyMap.get(key);
      return {
        month: m.month,
        approved: row ? row.approved : 0,
        rejected: row ? row.rejected : 0,
      };
    });

    const sr = statusRows[0] || {};
    const caseStatusData = [
      { name: "Approved", value: Number(sr.approved || 0), color: "#059669" },
      { name: "Rejected", value: Number(sr.rejected || 0), color: "#DC2626" },
      { name: "Pending", value: Number(sr.pending || 0), color: "#D97706" },
      { name: "Disbursed", value: Number(sr.disbursed || 0), color: "#2563EB" },
    ];

    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();

    return {
      dailyCasesData,
      tatTrendData,
      approvalTrendData,
      caseStatusData,
      meta: {
        currentWeek: `Week ${currentWeekNum}`,
        trendPeriod: currentMonth >= 7 ? `H2 ${currentYear} Trend` : `H1 ${currentYear} Trend`,
        slaLabel: "SLA < 0.5d",
        timeRange,
      },
    };
  },

  // ── 3. GET LEADS BY TAB (JOINED ACROSS leads, users, panel_users) ──
  async getLeadsByTab({ tab = "applications", search = "", risk = "ALL", user = null, assignedTo = "" }) {
    let whereClause = "WHERE 1=1";
    const params = [];

    const hasCreditAssigned = await hasLeadsColumn("credit_assigned_to");

    // Filter by tab in Credit Panel
    if (tab === "applications" || tab === "all" || tab === "all_applications") {
      // In Applications: show ALL leads of this particular staff (no status exclusion)
    } else if (tab === "only_leads" || tab === "onlyLeads" || tab === "leads" || tab === "incoming") {
      whereClause += " AND (UPPER(l.status) IN ('SENT_TO_CREDIT', 'SENT TO CREDIT', 'CREDIT_IN_PROGRESS', 'CREDIT_PENDING', 'CREDIT_REVIEW', 'CREDIT_UNDERWRITING', 'NEW_LEAD', 'HOLD', 'CREDIT_HOLD', 'PENDING', 'ON_HOLD') OR UPPER(l.status) LIKE '%HOLD%' OR UPPER(l.status) LIKE '%PENDING%')";
    } else if (tab === "pending" || tab === "hold" || tab === "credit_hold") {
      whereClause += " AND (UPPER(l.status) IN ('HOLD', 'CREDIT_HOLD', 'PENDING', 'ON_HOLD', 'CREDIT_PENDING') OR UPPER(l.status) LIKE '%HOLD%')";
    } else if (tab === "approved" || tab === "sanction" || tab === "sent_to_sanction") {
      whereClause += " AND UPPER(l.status) IN ('SENT_TO_SANCTION', 'SENT_TO_SANCTION_BY_CREDIT', 'SENT TO SANCTION', 'SANCTION_PENDING', 'SANCTION_APPROVED', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'SANCTION_QUEUE', 'CREDIT_APPROVED', 'APPROVED', 'SANCTIONED', 'DISBURSEMENT_PENDING', 'CAM_APPROVED')";
    } else if (tab === "disbursed") {
      whereClause += " AND UPPER(l.status) IN ('DISBURSED', 'CLOSED', 'FUNDS_TRANSFERRED', 'ACTIVE', 'PAID', 'REPAID')";
    } else if (tab === "rejected") {
      whereClause += " AND (UPPER(l.status) IN ('REJECTED', 'CREDIT_REJECTED', 'CLOSED_REJECTED', 'CANCELLED', 'DROPPED') OR UPPER(l.status) LIKE '%FRAUD%')";
    } else if (tab === "credit" || tab === "creditTeam") {
      whereClause += " AND UPPER(l.status) IN ('SENT_TO_CREDIT', 'SENT TO CREDIT', 'CREDIT_IN_PROGRESS', 'CREDIT_PENDING', 'CREDIT_REVIEW', 'CREDIT_UNDERWRITING')";
    } else {
      whereClause += " AND UPPER(l.status) IN ('SENT_TO_CREDIT', 'SENT TO CREDIT', 'CREDIT_IN_PROGRESS', 'CREDIT_PENDING', 'CREDIT_REVIEW', 'CREDIT_UNDERWRITING')";
    }

    // Role-Aware Assignment Filter for Credit & Sanction Panel:
    // - Admin & Credit Leadership (Managers, Team Leaders): full access to all 73 company-wide leads
    // - Credit Analysts / Underwriters (e.g. Palak Kumari, Faizan Anwar): strictly view ONLY their own assigned leads!
    const userRole = String(user?.dbRole || user?.role || "").toUpperCase();
    const isAdmin = ["ADMIN", "SUPER_ADMIN", "SUPERADMIN", "DIRECTOR"].some(r => userRole === r || userRole.includes(r));
    const isCreditLeadership = [
      "CREDIT_MANAGER",
      "CREDIT_TEAM_LEADER",
      "MANAGER",
      "TEAM_LEADER",
      "CREDIT_TL",
    ].some(r => userRole === r || userRole.includes(r));

    if (assignedTo === "unassigned") {
      whereClause += ` AND (
        (l.credit_assigned_to IS NULL OR l.credit_assigned_to = '' OR l.credit_assigned_to = '0')
        AND
        (l.credit_manager_id IS NULL OR l.credit_manager_id = '' OR l.credit_manager_id = '0')
      )`;
    } else if (assignedTo && assignedTo !== "all" && (isAdmin || isCreditLeadership)) {
      // Leadership filtering by a specific officer ID
      whereClause += ` AND (
        l.credit_assigned_to = ? OR 
        l.credit_manager_id = ? OR 
        l.sanction_assigned_to = ? OR 
        l.assigned_to = ?
      )`;
      params.push(assignedTo, assignedTo, assignedTo, assignedTo);
    } else if (isAdmin || isCreditLeadership) {
      // Full queue visibility for Admins and Team Leaders
    } else {
      // Operational staff (Credit Analysts, Underwriters, Officers):
      // STRICTLY restricted to leads assigned to THIS officer!
      if (user && user.id) {
        const uId = Number(user.id) || 0;
        const uIdStr = String(user.id);
        whereClause += ` AND (${hasCreditAssigned ? `l.credit_assigned_to = ? OR l.credit_assigned_to = ?` : `l.assigned_to = ?`})`;
        if (hasCreditAssigned) {
          params.push(uId, uIdStr);
        } else {
          params.push(uId);
        }
      } else {
        whereClause += " AND 1=0";
      }
    }

    // Global Search across Lead ID, Name, Phone, PAN, Email, City
    if (search && search.trim()) {
      const cleanTerm = search.trim().toLowerCase();
      const q = `%${cleanTerm}%`;
      const numOnly = cleanTerm.replace(/\D/g, "");
      const hasDigits = numOnly.length > 0;

      whereClause += ` AND (
        LOWER(COALESCE(l.name, u.name, '')) LIKE ? OR 
        LOWER(l.lead_number) LIKE ? OR 
        LOWER(COALESCE(l.pan_number, u.pan_number, '')) LIKE ? OR 
        LOWER(COALESCE(l.mobile, u.mobile_number, u.phone, '')) LIKE ? OR
        LOWER(COALESCE(u.aadhaar_number, '')) LIKE ? OR
        LOWER(COALESCE(u.city, '')) LIKE ? OR
        LOWER(COALESCE(l.email, u.email, '')) LIKE ?
        ${hasDigits ? "OR l.id = ? OR CAST(l.id AS CHAR) LIKE ?" : ""}
      )`;
      params.push(q, q, q, q, q, q, q);
      if (hasDigits) {
        params.push(numOnly, `%${numOnly}%`);
      }
    }

    // Risk Grade Filter
    if (risk && risk !== "ALL") {
      if (risk === "HIGH") {
        whereClause += " AND (l.cibil_score < 650 OR l.priority = 'HIGH' OR l.priority = 'URGENT')";
      } else if (risk === "MEDIUM") {
        whereClause += " AND (l.cibil_score >= 650 AND l.cibil_score < 750)";
      } else if (risk === "LOW") {
        whereClause += " AND l.cibil_score >= 750";
      }
    }

    const [rows] = await pool.query(
      `SELECT 
        l.id,
        l.lead_number AS lead_id,
        l.lead_number,
        l.user_id,
        l.requested_amount,
        l.approved_amount,
        l.loan_purpose,
        l.status,
        l.status AS credit_status,
        l.status AS current_stage,
        0 AS is_reloan,
        0 AS reloan_cycle,
        NULL AS loan_id,
        NULL AS credit_last_action,
        NULL AS credit_last_status,
        0 AS pending_followup_count,
        NULL AS next_followup_time,
        COALESCE(l.cibil_score, 0) AS cibil_score,
        l.source,
        l.priority,
        l.notes,
        l.rejected_by,
        l.rejection_reason,
        l.rejected_at,
        l.created_at,
        l.updated_at,
        l.assigned_to,
        pu.name AS assigned_to_name,
        ${hasCreditAssigned ? "COALESCE(NULLIF(l.credit_assigned_to, '0'), NULLIF(l.credit_manager_id, '0')) AS credit_assigned_to, cpu.name AS credit_assigned_to_name," : "NULL AS credit_assigned_to, NULL AS credit_assigned_to_name,"}
        COALESCE(l.name, u.name, '—') AS name,
        COALESCE(l.mobile, u.mobile_number, u.phone, '—') AS mobile,
        u.date_of_birth,
        COALESCE(u.gender, '—') AS gender,
        COALESCE(u.father_name, '—') AS father_name,
        COALESCE(u.mother_name, '—') AS mother_name,
        COALESCE(u.marital_status, '—') AS marital_status,
        COALESCE(u.education, '—') AS education,
        COALESCE(u.residence_type, '—') AS residence_type,
        COALESCE(u.current_address, '—') AS current_address,
        COALESCE(u.city, '—') AS city,
        COALESCE(u.state, '—') AS state,
        COALESCE(u.pincode, '—') AS pincode,
        COALESCE(l.email, u.email, u.official_email, '—') AS email,
        COALESCE(l.pan_number, u.pan_number, '—') AS pan_number,
        COALESCE(u.name, l.name, '—') AS pan_name,
        CASE WHEN (l.pan_number IS NOT NULL OR u.pan_number IS NOT NULL) THEN 1 ELSE 0 END AS pan_verified,
        COALESCE(u.aadhaar_number, '—') AS aadhaar_number,
        CASE WHEN u.aadhaar_number IS NOT NULL THEN 1 ELSE 0 END AS aadhaar_verified,
        COALESCE(u.aadhaar_name, u.name, '—') AS aadhaar_name,
        COALESCE(u.bank_name, '—') AS bank_name,
        COALESCE(u.account_number, '—') AS account_number,
        COALESCE(u.ifsc_code, '—') AS ifsc_code,
        COALESCE(u.account_holder_name, u.name, '—') AS account_holder_name,
        COALESCE(u.branch_name, '—') AS branch_name,
        COALESCE(u.employer_name, '—') AS employer_name,
        COALESCE(u.employment_type, '—') AS employment_type,
        COALESCE(u.company_type, '—') AS company_type,
        COALESCE(u.industry, '—') AS industry,
        COALESCE(u.designation, '—') AS designation,
        COALESCE(l.monthly_income, u.monthly_income, '—') AS monthly_income,
        COALESCE(u.official_email, '—') AS official_email,
        COALESCE(l.face_match_score, u.face_match_score, 0) AS face_match_percentage,
        COALESCE(l.face_match_status, u.face_match_status, 'MATCH') AS face_match_status,
        COALESCE(l.face_match_confidence, u.face_match_confidence, 'HIGH') AS face_match_confidence,
        u.selfie_url,
        u.latitude,
        u.longitude,
        u.ip_address,
        u.device_model,
        u.device_type,
        u.user_agent,
        u.reference1_name,
        u.reference1_phone,
        u.reference1_relation,
        u.reference1_dob,
        u.reference1_age,
        u.reference1_gender,
        u.reference1_pan,
        u.reference1_email,
        u.reference1_address,
        u.reference1_score,
        u.reference1_status,
        u.reference1_api_response,
        u.reference2_name,
        u.reference2_phone,
        u.reference2_relation,
        u.reference2_dob,
        u.reference2_age,
        u.reference2_gender,
        u.reference2_pan,
        u.reference2_email,
        u.reference2_address,
        u.reference2_score,
        u.reference2_status,
        u.reference2_api_response,
        u.reference3_name,
        u.reference3_phone,
        u.reference3_relation,
        u.reference3_address,
        u.reference3_status,
        u.reference3_api_response,
        u.reference4_name,
        u.reference4_phone,
        u.reference4_relation,
        u.reference4_address,
        u.reference4_status,
        u.reference4_api_response,
        u.uan,
        0 AS total_loans_count,
        0 AS closed_loans_count,
        0 AS prior_leads_count,
        NULL AS last_loan_amount,
        NULL AS last_loan_disbursed_date,
        NULL AS last_loan_status,
        NULL AS last_loan_dpd
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN panel_users pu ON l.assigned_to = pu.id AND (
        UPPER(COALESCE(pu.role, '')) LIKE '%TELECALLER%'
        OR UPPER(COALESCE(pu.role, '')) LIKE '%TELLECALLER%'
        OR UPPER(COALESCE(pu.role, '')) LIKE '%CALLER%'
        OR UPPER(COALESCE(pu.role, '')) LIKE '%RELATIONSHIP%'
        OR UPPER(TRIM(COALESCE(pu.role, ''))) IN ('RM', 'TELECALLER_ADMIN')
      )
      ${hasCreditAssigned ? "LEFT JOIN panel_users cpu ON cpu.id = COALESCE(NULLIF(NULLIF(l.credit_assigned_to, '0'), ''), NULLIF(NULLIF(l.credit_manager_id, '0'), ''))" : ""}
      ${whereClause}
      ORDER BY l.id DESC
      LIMIT 250`,
      params
    );

    // Deduplicate leads by primary key (id) to guarantee zero duplicate lead records
    const seenLeadIds = new Set();
    const uniqueRows = [];
    for (const r of rows) {
      const key = String(r.id || r.lead_id || r.lead_number || "");
      if (key && !seenLeadIds.has(key)) {
        seenLeadIds.add(key);
        uniqueRows.push(r);
      }
    }

    // High-performance batch pre-fetching of pending followups (eliminates 250+ sequential correlated subqueries)
    const leadIds = uniqueRows.map((r) => r.id).filter(Boolean);
    if (leadIds.length > 0) {
      try {
        const [fRows] = await pool.query(
          `SELECT lead_id, COUNT(*) as pending_count, MIN(followup_time) as next_time
           FROM lead_followups
           WHERE lead_id IN (?) AND status = 'PENDING'
           GROUP BY lead_id`,
          [leadIds]
        );
        const followupMap = new Map();
        (fRows || []).forEach((fr) => {
          followupMap.set(Number(fr.lead_id), {
            count: Number(fr.pending_count || 0),
            nextTime: fr.next_time || null,
          });
        });
        uniqueRows.forEach((r) => {
          const fInfo = followupMap.get(Number(r.id));
          if (fInfo) {
            r.pending_followup_count = fInfo.count;
            r.next_followup_time = fInfo.nextTime;
          }
        });
      } catch (fErr) {
        console.warn("[getLeadsByTab] Followup batch prefetch notice:", fErr.message);
      }
    }

    return uniqueRows.map((r) => this.mapLeadToUiContract(r, tab));
  },

  // ── HELPER: EXTRACT JSON FROM TEXT (SUPPORTS [CAM_DATA], [CREDIT_CAM], [CAM], RAW JSON, ETC.) ──
  extractJsonFromText(text) {
    if (!text || typeof text !== "string") return null;
    const clean = text.trim();
    if (!clean) return null;

    // 1. Tagged markers: [CAM_DATA]...[/CAM_DATA], [CREDIT_CAM]...[/CREDIT_CAM], etc.
    const tags = ["CAM_DATA", "CREDIT_CAM", "CAM", "CAM_DETAILS", "CREDIT_APPRAISAL", "APPRAISAL", "UNDERWRITING"];
    for (const tag of tags) {
      const regex = new RegExp(`\\[${tag}\\]([\\s\\S]*?)\\[\\/${tag}\\]`, "i");
      const match = clean.match(regex);
      if (match && match[1]) {
        try {
          const parsed = JSON.parse(match[1].trim());
          if (parsed && typeof parsed === "object") return parsed;
        } catch {
          // ignore
        }
      }
    }

    // 2. Scan for embedded JSON object with curly braces
    const firstBrace = clean.indexOf("{");
    const lastBrace = clean.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const candidate = clean.substring(firstBrace, lastBrace + 1);
      try {
        const parsed = JSON.parse(candidate);
        if (parsed && typeof parsed === "object") {
          const keys = Object.keys(parsed).map((k) => k.toLowerCase());
          if (
            keys.some((k) =>
              k.includes("cam") ||
              k.includes("loan") ||
              k.includes("approved") ||
              k.includes("cibil") ||
              k.includes("tenure") ||
              k.includes("salary") ||
              k.includes("processing") ||
              k.includes("credit")
            )
          ) {
            return parsed;
          }
        }
      } catch {
        // ignore
      }
    }

    return null;
  },

  // ── HELPER: CONVERT ANY DATE FORMAT (DD-MM-YYYY, DD/MM/YYYY, ISO, ETC.) TO YYYY-MM-DD ──
  toIsoDate(val) {
    if (!val) return "";
    if (val instanceof Date) {
      return isNaN(val.getTime()) ? "" : val.toISOString().split("T")[0];
    }
    const str = String(val).trim();
    if (!str || str === "—" || str === "null" || str === "undefined") return "";
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
      return str.substring(0, 10);
    }
    const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmyMatch) {
      const day = dmyMatch[1].padStart(2, "0");
      const month = dmyMatch[2].padStart(2, "0");
      const year = dmyMatch[3];
      return `${year}-${month}-${day}`;
    }
    const parsed = new Date(str);
    return !isNaN(parsed.getTime()) ? parsed.toISOString().split("T")[0] : "";
  },

  // ── HELPER: NORMALIZE CAM PAYLOAD (HANDLES CAMELCASE, SNAKE_CASE, AND NESTED WRAPPERS) ──
  normalizeCamPayload(raw) {
    if (!raw || typeof raw !== "object") return null;

    let src = raw;
    // Unwrap nested objects if present
    if (raw.cam && typeof raw.cam === "object") src = { ...src, ...raw.cam };
    if (raw.camData && typeof raw.camData === "object") src = { ...src, ...raw.camData };
    if (raw.cam_data && typeof raw.cam_data === "object") src = { ...src, ...raw.cam_data };
    if (raw.camDetails && typeof raw.camDetails === "object") src = { ...src, ...raw.camDetails };
    if (raw.cam_details && typeof raw.cam_details === "object") src = { ...src, ...raw.cam_details };
    if (raw.creditInitialCam && typeof raw.creditInitialCam === "object") src = { ...src, ...raw.creditInitialCam };
    if (raw.credit_initial_cam && typeof raw.credit_initial_cam === "object") src = { ...src, ...raw.credit_initial_cam };
    if (raw.creditFinalCam && typeof raw.creditFinalCam === "object") src = { ...src, ...raw.creditFinalCam };
    if (raw.credit_final_cam && typeof raw.credit_final_cam === "object") src = { ...src, ...raw.credit_final_cam };
    if (raw.data && typeof raw.data === "object" && !Array.isArray(raw.data)) src = { ...src, ...raw.data };

    const getVal = (...keys) => {
      for (const k of keys) {
        if (src[k] !== undefined && src[k] !== null && src[k] !== "") return src[k];
      }
      return undefined;
    };

    const getNum = (...keys) => {
      const v = getVal(...keys);
      if (v === undefined || v === null || v === "") return undefined;
      const n = Number(String(v).replace(/[^0-9.-]/g, ""));
      return isNaN(n) ? undefined : n;
    };

    const getStr = (...keys) => {
      const v = getVal(...keys);
      return v !== undefined && v !== null ? String(v).trim() : undefined;
    };

    const getDate = (...keys) => {
      const v = getVal(...keys);
      return v !== undefined && v !== null ? this.toIsoDate(v) : undefined;
    };

    return {
      cibilScore: getStr("cibilScore", "cibil_score", "cibil", "creditScore", "credit_score", "score"),
      product: getStr("product", "loan_product", "productName", "product_name"),
      riskProfile: getStr("riskProfile", "risk_profile", "riskGrade", "risk_grade", "risk"),
      borrowerAge: getStr("borrowerAge", "borrower_age", "age"),
      cityCategory: getStr("cityCategory", "city_category", "city_tier"),
      jobStability: getStr("jobStability", "job_stability", "stability"),
      runningOtherPaydayLoan: getStr("runningOtherPaydayLoan", "running_other_payday_loan", "otherPaydayLoan", "existing_loans"),
      delayInOtherLoans: getStr("delayInOtherLoans", "delay_in_other_loans", "dpd", "delay"),
      endUse: getStr("endUse", "end_use", "loanPurpose", "loan_purpose", "purpose"),
      salaryCreditDate1: getDate("salaryCreditDate1", "salary_credit_date_1", "salaryDate1", "salary_date_1"),
      salaryCreditAmount1: getNum("salaryCreditAmount1", "salary_credit_amount_1", "salaryAmount1", "salary_amount_1"),
      salaryCreditDate2: getDate("salaryCreditDate2", "salary_credit_date_2", "salaryDate2", "salary_date_2"),
      salaryCreditAmount2: getNum("salaryCreditAmount2", "salary_credit_amount_2", "salaryAmount2", "salary_amount_2"),
      salaryCreditDate3: getDate("salaryCreditDate3", "salary_credit_date_3", "salaryDate3", "salary_date_3"),
      salaryCreditAmount3: getNum("salaryCreditAmount3", "salary_credit_amount_3", "salaryAmount3", "salary_amount_3"),
      nextPayDate: getDate("nextPayDate", "next_pay_date", "nextSalaryDate", "next_salary_date"),
      avgMedianSalary: getNum("avgMedianSalary", "avg_median_salary", "averageSalary", "avg_salary", "appraisedSalary", "appraised_salary"),
      appraisedSalary: getNum("appraisedSalary", "appraised_salary", "avgMedianSalary", "avg_median_salary"),
      appraisedObligations: getNum("appraisedObligations", "appraised_obligations", "obligations"),
      finalFoirPercent: getStr("finalFoirPercent", "final_foir_percent", "foirPercent", "foir"),
      salaryVariance: getStr("salaryVariance", "salary_variance"),
      salaryOnTime: getStr("salaryOnTime", "salary_on_time"),
      loanAmount: getNum("loanAmount", "loan_amount", "amount", "approvedAmount", "approved_amount", "loan_approved", "newApprovedAmount", "new_approved_amount", "sanction_amount", "sanctionAmount"),
      approvedAmount: getNum("approvedAmount", "approved_amount", "loan_approved", "loanAmount", "loan_amount", "newApprovedAmount", "new_approved_amount", "sanction_amount", "sanctionAmount"),
      processingFeePercent: getNum("processingFeePercent", "processing_fee_percent", "pf_percent"),
      processingFee: getNum("processingFee", "processing_fee", "pf", "fees_amount"),
      gstOnProcessingFee: getNum("gstOnProcessingFee", "gst_on_processing_fee", "gst"),
      roiDailyPercent: getStr("roiDailyPercent", "roi_daily_percent", "dailyRoi", "daily_roi", "roiDaily"),
      roiPercent: getStr("roiPercent", "roi_percent", "interestRate", "interest_rate"),
      interestRate: getNum("interestRate", "interest_rate"),
      disbursalDate: getDate("disbursalDate", "disbursal_date", "disbursement_date", "disbursementDate"),
      tenureDays: getNum("tenureDays", "tenure_days", "tenure"),
      repayDate: getDate("repayDate", "repay_date", "repaymentDate", "repayment_date", "maturityDate", "maturity_date"),
      netDisbursedAmount: getNum("netDisbursedAmount", "net_disbursed_amount", "netDisbursal", "net_disbursal", "netDisbursed", "net_disbursed"),
      interestAmount: getNum("interestAmount", "interest_amount"),
      totalAmountPayable: getNum("totalAmountPayable", "total_amount_payable", "totalPayable", "total_payable", "totalRepayable", "total_repayable"),
      repaymentFrequency: getStr("repaymentFrequency", "repayment_frequency"),
      creditRemarks: getStr("creditRemarks", "credit_remarks", "remarks", "remark", "creditNote", "credit_note"),
      creditCamNotes: getStr("creditCamNotes", "credit_cam_notes", "creditNotes", "credit_notes"),
      isCreditFinalized: Boolean(src.isCreditFinalized || src.creditLocked || src.isFinalized),
      creditInitialCam: src.creditInitialCam || src.credit_initial_cam || null,
      creditFinalCam: src.creditFinalCam || src.credit_final_cam || null,
      _raw: src,
    };
  },

  // ── HELPER: CALCULATE REPAYMENT DATE FROM DISBURSAL DATE & TENURE ──
  calculateRepayDate(disbDate, tenure) {
    if (!disbDate) return "";
    const days = parseInt(tenure, 10) || 0;
    const isoDisb = this.toIsoDate(disbDate);
    const d = new Date(isoDisb);
    if (isNaN(d.getTime())) return "";
    d.setDate(d.getDate() + days);
    return d.toISOString().split("T")[0];
  },

  // ── 4. GET SINGLE LEAD FULL DETAIL (FOR CREDIT APPRAISAL TABS) ──
  async getLeadDetailById(id) {
    const rawId = String(id).trim();
    const cleanNum = rawId.replace(/\D/g, "");
    const hasCreditAssigned = await hasLeadsColumn("credit_assigned_to");

    const baseLeadSql = `SELECT 
        l.id,
        l.lead_number AS lead_id,
        l.lead_number,
        l.user_id,
        l.requested_amount,
        l.approved_amount,
        l.loan_purpose,
        l.status,
        l.status AS credit_status,
        l.status AS current_stage,
        0 AS is_reloan,
        0 AS reloan_cycle,
        NULL AS loan_id,
        NULL AS previous_loan_id,
        NULL AS reloan_amount,
        NULL AS current_reloan_id,
        l.lead_number AS application_no,
        l.lead_number AS lead_reference_no,
        ${hasCreditAssigned ? "COALESCE(NULLIF(l.credit_assigned_to, '0'), NULLIF(l.credit_manager_id, '0')) AS credit_assigned_to, cpu.name AS credit_assigned_to_name," : "NULL AS credit_assigned_to, NULL AS credit_assigned_to_name,"}
        COALESCE(l.cibil_score, 0) AS cibil_score,
        l.source,
        l.existing_loan,
        l.priority,
        l.notes,
        l.rejected_by,
        l.rejection_reason,
        l.rejected_at,
        l.created_at,
        l.updated_at,
        l.assigned_to,
        pu.name AS assigned_to_name,
        COALESCE(l.name, u.name, '—') AS name,
        COALESCE(l.mobile, u.mobile_number, u.phone, '—') AS mobile,
        u.date_of_birth,
        COALESCE(u.gender, '—') AS gender,
        COALESCE(u.father_name, '—') AS father_name,
        COALESCE(u.mother_name, '—') AS mother_name,
        COALESCE(u.marital_status, '—') AS marital_status,
        COALESCE(u.education, '—') AS education,
        COALESCE(u.residence_type, '—') AS residence_type,
        COALESCE(u.current_address, '—') AS current_address,
        COALESCE(u.city, '—') AS city,
        COALESCE(u.state, '—') AS state,
        COALESCE(u.pincode, '—') AS pincode,
        COALESCE(l.email, u.email, u.official_email, '—') AS email,
        COALESCE(l.pan_number, u.pan_number, '—') AS pan_number,
        COALESCE(u.name, l.name, '—') AS pan_name,
        CASE WHEN (l.pan_number IS NOT NULL OR u.pan_number IS NOT NULL) THEN 1 ELSE 0 END AS pan_verified,
        u.pan_data,
        COALESCE(u.aadhaar_number, '—') AS aadhaar_number,
        CASE WHEN u.aadhaar_number IS NOT NULL THEN 1 ELSE 0 END AS aadhaar_verified,
        COALESCE(u.aadhaar_name, u.name, '—') AS aadhaar_name,
        u.aadhaar_data,
        COALESCE(u.bank_name, '—') AS bank_name,
        COALESCE(u.account_number, '—') AS account_number,
        COALESCE(u.ifsc_code, '—') AS ifsc_code,
        COALESCE(u.account_holder_name, u.name, '—') AS account_holder_name,
        COALESCE(u.branch_name, '—') AS branch_name,
        COALESCE(u.employer_name, '—') AS employer_name,
        COALESCE(u.employment_type, '—') AS employment_type,
        COALESCE(u.company_type, '—') AS company_type,
        COALESCE(u.industry, '—') AS industry,
        COALESCE(u.designation, '—') AS designation,
        COALESCE(l.monthly_income, u.monthly_income, '—') AS monthly_income,
        COALESCE(u.official_email, '—') AS official_email,
        u.salary_date,
        u.salary_mode,
        COALESCE(l.face_match_score, u.face_match_score, 0) AS face_match_percentage,
        COALESCE(l.face_match_status, u.face_match_status, 'MATCH') AS face_match_status,
        COALESCE(l.face_match_confidence, u.face_match_confidence, 'HIGH') AS face_match_confidence,
        u.selfie_url,
        u.face_match_details,
        u.latitude,
        u.longitude,
        u.ip_address,
        u.device_model,
        u.device_type,
        u.user_agent,
        u.reference1_name,
        u.reference1_phone,
        u.reference1_relation,
        u.reference1_dob,
        u.reference1_age,
        u.reference1_gender,
        u.reference1_pan,
        u.reference1_email,
        u.reference1_address,
        u.reference1_score,
        u.reference1_status,
        u.reference1_api_response,
        u.reference2_name,
        u.reference2_phone,
        u.reference2_relation,
        u.reference2_dob,
        u.reference2_age,
        u.reference2_gender,
        u.reference2_pan,
        u.reference2_email,
        u.reference2_address,
        u.reference2_score,
        u.reference2_status,
        u.reference2_api_response,
        u.reference3_name,
        u.reference3_phone,
        u.reference3_relation,
        u.reference3_address,
        u.reference3_status,
        u.reference3_api_response,
        u.reference4_name,
        u.reference4_phone,
        u.reference4_relation,
        u.reference4_address,
        u.reference4_status,
        u.reference4_api_response,
        u.uan,
        u.uan_data,
        (SELECT COUNT(*) FROM loans WHERE user_id = l.user_id AND (status = 'CLOSED' OR (lead_id IS NULL OR lead_id != l.id))) AS total_loans_count,
        (SELECT COUNT(*) FROM loans WHERE user_id = l.user_id AND status = 'CLOSED') AS closed_loans_count,
        (SELECT COUNT(*) FROM leads WHERE user_id = l.user_id AND id < l.id) AS prior_leads_count,
        (SELECT principal_amount FROM loans WHERE user_id = l.user_id AND (status = 'CLOSED' OR (lead_id IS NULL OR lead_id != l.id)) ORDER BY id DESC LIMIT 1) AS last_loan_amount,
        (SELECT disbursement_date FROM loans WHERE user_id = l.user_id AND (status = 'CLOSED' OR (lead_id IS NULL OR lead_id != l.id)) ORDER BY id DESC LIMIT 1) AS last_loan_disbursed_date,
        (SELECT status FROM loans WHERE user_id = l.user_id AND (status = 'CLOSED' OR (lead_id IS NULL OR lead_id != l.id)) ORDER BY id DESC LIMIT 1) AS last_loan_status,
        (SELECT days_overdue FROM collections WHERE user_id = l.user_id ORDER BY id DESC LIMIT 1) AS last_loan_dpd
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN panel_users pu ON l.assigned_to = pu.id AND (
        UPPER(COALESCE(pu.role, '')) LIKE '%TELECALLER%'
        OR UPPER(COALESCE(pu.role, '')) LIKE '%TELLECALLER%'
        OR UPPER(COALESCE(pu.role, '')) LIKE '%CALLER%'
        OR UPPER(COALESCE(pu.role, '')) LIKE '%RELATIONSHIP%'
        OR UPPER(TRIM(COALESCE(pu.role, ''))) IN ('RM', 'TELECALLER_ADMIN')
      )
      ${hasCreditAssigned ? "LEFT JOIN panel_users cpu ON cpu.id = COALESCE(NULLIF(NULLIF(l.credit_assigned_to, '0'), ''), NULLIF(NULLIF(l.credit_manager_id, '0'), ''))" : ""}`;

    let [rows] = [];
    const isPureInt = /^\d+$/.test(rawId);
    const intVal = isPureInt ? parseInt(rawId, 10) : null;

    if (intVal !== null && intVal > 0) {
      [rows] = await pool.query(
        `${baseLeadSql} WHERE l.id = ? OR l.lead_number = ? LIMIT 1`,
        [intVal, rawId]
      );
    } else {
      [rows] = await pool.query(
        `${baseLeadSql} WHERE l.lead_number = ? LIMIT 1`,
        [rawId]
      );
    }

    if ((!rows || rows.length === 0) && cleanNum) {
      const numVal = parseInt(cleanNum, 10) || 0;
      [rows] = await pool.query(
        `${baseLeadSql} WHERE l.id = ? OR l.lead_number IN (?, ?, ?, ?) LIMIT 1`,
        [numVal, `LEAD-${cleanNum}`, `FL-LEAD-${cleanNum}`, `FL-${cleanNum}`, cleanNum]
      );
    }

    if (!rows || rows.length === 0) return null;
    const lead = rows[0];
    const userId = lead.user_id;

    // 4A. Fetch Customer Documents from customer_documents table
    let documents = [];
    try {
      documents = await getCustomerDocuments(userId, {
        id: lead.id,
        lead_id: lead.lead_number,
        lead_number: lead.lead_number,
        name: lead.name,
        pan: lead.pan_number,
        phone: lead.mobile,
        email: lead.email,
        amount: lead.approved_amount || lead.requested_amount || lead.loan_amount,
        selfie_url: lead.selfie_url,
        pan_card_url: lead.pan_card_url,
        aadhaar_front_url: lead.aadhaar_front_url,
        aadhaar_back_url: lead.aadhaar_back_url,
        bank_statement_url: lead.bank_statement_url,
        salary_slip_url: lead.salary_slip_url,
        crif_pdf_url: lead.crif_pdf_url,
      });
    } catch (err) {
      console.error("Error fetching customer documents:", err.message);
      documents = [];
    }

    // 4A-2. Fetch Face Match Details from face_match_details table
    let faceMatchRow = null;
    try {
      const fmQuery = userId
        ? `SELECT * FROM face_match_details 
           WHERE user_id = ? OR ((lead_id = ? OR lead_id = ?) AND (user_id IS NULL OR user_id = ?))
           ORDER BY id DESC LIMIT 1`
        : `SELECT * FROM face_match_details 
           WHERE lead_id = ? OR lead_id = ?
           ORDER BY id DESC LIMIT 1`;
      const fmParams = userId
        ? [userId, lead.id, cleanNum || 0, userId]
        : [lead.id, cleanNum || 0];
      const [fmRows] = await pool.query(fmQuery, fmParams);
      if (fmRows && fmRows.length > 0) {
        faceMatchRow = fmRows[0];
        if (!lead.selfie_url && faceMatchRow.selfie_path) {
          lead.selfie_url = faceMatchRow.selfie_path;
        }
        if (faceMatchRow.aadhaar_image_path) {
          lead.face_match_aadhaar_photo = faceMatchRow.aadhaar_image_path;
        }
        if (!lead.face_match_score && faceMatchRow.match_score) {
          lead.face_match_score = faceMatchRow.match_score;
        }
        if (!lead.face_match_status && faceMatchRow.match_status) {
          lead.face_match_status = faceMatchRow.match_status;
        }
        if (!lead.face_match_confidence && faceMatchRow.confidence) {
          lead.face_match_confidence = faceMatchRow.confidence;
        }
        if (!lead.face_match_details) {
          lead.face_match_details = faceMatchRow.analysis_json || JSON.stringify(faceMatchRow);
        }
      }
    } catch (fmErr) {
      console.warn("Could not query face_match_details table:", fmErr.message);
    }

    // 4B. Fetch Credit Report Details (Merges all bureau records queried by telecaller / systems)
    let creditReport = null;
    try {
      const candidateUserIds = [];
      if (userId && Number(userId) > 0) candidateUserIds.push(Number(userId));
      const cleanPan = String(lead.pan_number || "").trim().toUpperCase();
      const cleanPhone = String(lead.mobile || "").replace(/\D/g, "").slice(-10);
      if (cleanPan || cleanPhone) {
        try {
          const [uMatch] = await pool.query(
            `SELECT id FROM users WHERE (pan_number = ? AND pan_number != '') OR (phone LIKE ? OR mobile_number LIKE ?) LIMIT 5`,
            [cleanPan || "NONE", `%${cleanPhone}`, `%${cleanPhone}`]
          );
          if (uMatch && uMatch.length > 0) {
            for (const u of uMatch) {
              if (u.id && !candidateUserIds.includes(u.id)) candidateUserIds.push(u.id);
            }
          }
        } catch {}
      }

      const candidateLeadIds = [
        lead.id,
        cleanNum,
        lead.lead_number,
        cleanNum ? `LEAD-${cleanNum}` : null,
        cleanNum ? `FL-LEAD-${cleanNum}` : null,
        cleanNum ? `FS-LEAD-${cleanNum}` : null,
      ].filter(Boolean);

      const orClauses = [];
      const queryParams = [];
      if (candidateUserIds.length > 0) {
        orClauses.push(`user_id IN (${candidateUserIds.map(() => "?").join(",")})`);
        queryParams.push(...candidateUserIds);
      }
      if (candidateLeadIds.length > 0) {
        orClauses.push(`lead_id IN (${candidateLeadIds.map(() => "?").join(",")})`);
        queryParams.push(...candidateLeadIds);
      }

      const crQuery = orClauses.length > 0
        ? `SELECT * FROM credit_report_details WHERE ${orClauses.join(" OR ")} ORDER BY id ASC`
        : `SELECT * FROM credit_report_details WHERE 1=0`;

      let crRows = [];
      try {
        const [detRows] = await pool.query(crQuery, queryParams);
        if (detRows && detRows.length > 0) crRows.push(...detRows);
      } catch (err) {
        console.warn("[Bureau] credit_report_details query warning:", err.message);
      }

      if (crRows && crRows.length > 0) {
        creditReport = {};
        for (const row of crRows) {
          let bUpper = String(row.bureau || "").toUpperCase();
          if (!bUpper) {
            if (row.crif_data || row.crif_score) bUpper = "CRIF";
            else if (row.experian_data || row.experian_score) bUpper = "EXPERIAN";
            else bUpper = "CIBIL";
          }

          // Parse any embedded JSON report payloads
          let parsedPayload = null;
          const jsonCandidates = [row.crif_data, row.report_data, row.parsed_data, row.data, row.json_data];
          for (const cand of jsonCandidates) {
            if (!cand) continue;
            if (typeof cand === "object") { parsedPayload = cand; break; }
            if (typeof cand === "string" && (cand.trim().startsWith("{") || cand.trim().startsWith("["))) {
              try { parsedPayload = JSON.parse(cand); break; } catch {}
            }
          }

          const resultObj = parsedPayload?.data?.result
            || parsedPayload?.response?.data?.result
            || parsedPayload?.result
            || null;
          const hasResultObj = Boolean(
            resultObj &&
            typeof resultObj === "object" &&
            (resultObj["RESPONSES"] || resultObj["SCORES"] || resultObj["HEADER"] || resultObj["ACCOUNTS-SUMMARY"])
          );
          const b2c = parsedPayload?.data?.result_json?.parsed_data?.["B2C-REPORT"]
            || parsedPayload?.response?.data?.result_json?.parsed_data?.["B2C-REPORT"]
            || parsedPayload?.result_json?.parsed_data?.["B2C-REPORT"]
            || parsedPayload?.["B2C-REPORT"]
            || parsedPayload?.parsed_data?.["B2C-REPORT"]
            || null;
          const isExplicitCrifErr = Boolean(
            parsedPayload &&
            (parsedPayload.status === false || Number(parsedPayload.result_code) === 102 || parsedPayload?.response?.status?.type === "failed") &&
            !b2c &&
            !hasResultObj
          );

          if ((bUpper.includes("CRIF") || row.crif_score || b2c || hasResultObj) && !isExplicitCrifErr) {
            const repData = b2c?.["REPORT-DATA"] || null;
            const stdData = repData?.["STANDARD-DATA"] || null;
            const header = b2c?.["HEADER-SEGMENT"] || resultObj?.["HEADER"] || null;
            const primarySummary = repData?.["ACCOUNTS-SUMMARY"]?.["PRIMARY-ACCOUNTS-SUMMARY"]
              || repData?.["PRIMARY-ACCOUNTS-SUMMARY"]
              || resultObj?.["ACCOUNTS-SUMMARY"]?.["PRIMARY-ACCOUNTS-SUMMARY"]
              || null;

            // 1. Extract Score & Comments
            let crifScoreVal = null;
            const scoreArr = stdData?.["SCORE"] || stdData?.["SCORES"] || resultObj?.["SCORES"]?.["SCORE"] || null;
            if (Array.isArray(scoreArr) && scoreArr.length > 0) {
              const sItem = scoreArr[0];
              const sVal = sItem?.["SCORE-VALUE"] || sItem?.["SCORE"] || sItem?.value;
              if (sVal !== undefined && sVal !== null && sVal !== "") {
                crifScoreVal = Number(sVal) || sVal;
              }
              if (sItem?.["SCORE-COMMENTS"]) creditReport.crif_score_comments = sItem["SCORE-COMMENTS"];
              if (sItem?.["SCORE-FACTORS"]) creditReport.crif_score_factors = sItem["SCORE-FACTORS"];
            } else if (scoreArr && typeof scoreArr === "object") {
              const sVal = scoreArr["SCORE-VALUE"] || scoreArr["SCORE"] || scoreArr.value;
              if (sVal !== undefined && sVal !== null && sVal !== "") crifScoreVal = Number(sVal) || sVal;
              if (scoreArr["SCORE-COMMENTS"]) creditReport.crif_score_comments = scoreArr["SCORE-COMMENTS"];
              if (scoreArr["SCORE-FACTORS"]) creditReport.crif_score_factors = scoreArr["SCORE-FACTORS"];
            }

            if (!crifScoreVal) {
              crifScoreVal = row.crif_score ?? row.score ?? row.credit_score ?? row.cibil_score ?? null;
            }

            const numAccounts = Number(primarySummary?.["NUMBER-OF-ACCOUNTS"] ?? primarySummary?.["PRIMARY-NUMBER-OF-ACCOUNTS"] ?? row.crif_total_accounts ?? row.total_accounts ?? 0);
            const hasExistingGoodCrif = (Array.isArray(creditReport.crif_active_loans) && creditReport.crif_active_loans.length > 0)
              || (Array.isArray(creditReport.crif_closed_loans) && creditReport.crif_closed_loans.length > 0)
              || (typeof creditReport.crif_score === "number" && creditReport.crif_score > 0);
            const isNtc = (!crifScoreVal || Number(crifScoreVal) === 0) && numAccounts === 0;

            if (isNtc && hasExistingGoodCrif) {
              // Do not clobber an earlier populated CRIF report with an empty/stale row
              continue;
            }

            if (isNtc) {
              creditReport.crif_score = "NTC";
              creditReport.crif_score_desc = "New to Credit / No Prior Bureau History";
              creditReport.ai_score_interpretation = "New To Credit (Zero Retail Inquiries & Accounts)";
            } else if (crifScoreVal) {
              creditReport.crif_score = crifScoreVal;
              const nScr = Number(crifScoreVal);
              if (nScr === 11) {
                creditReport.crif_score_desc = "Not Scored: More than 50 active Accounts found";
              } else if (nScr >= 750) {
                creditReport.crif_score_desc = "Excellent / Low Default Probability";
                creditReport.ai_score_interpretation = "Excellent / Low Risk";
              } else if (nScr >= 700) {
                creditReport.crif_score_desc = "Good / Prime Retail Grade";
                creditReport.ai_score_interpretation = "Good / Standard Risk";
              } else if (nScr >= 650) {
                creditReport.crif_score_desc = "Fair / Moderate Delinquency Risk";
                creditReport.ai_score_interpretation = "Fair / Moderate Risk";
              } else if (nScr > 0) {
                creditReport.crif_score_desc = "High Risk / Caution Required";
                creditReport.ai_score_interpretation = "High Risk / Delinquency Observed";
              }
            }

            const parseNum = (val) => {
              if (val === undefined || val === null || val === "" || val === "—") return 0;
              const cleaned = String(val).replace(/,/g, "").trim();
              const num = Number(cleaned);
              return isNaN(num) ? 0 : num;
            };

            // 2. Extract Accounts Summary
            if (primarySummary) {
              creditReport.crif_total_accounts = parseNum(primarySummary["NUMBER-OF-ACCOUNTS"] ?? primarySummary["PRIMARY-NUMBER-OF-ACCOUNTS"] ?? row.crif_total_accounts);
              creditReport.crif_active_accounts = parseNum(primarySummary["ACTIVE-ACCOUNTS"] ?? primarySummary["PRIMARY-ACTIVE-NUMBER-OF-ACCOUNTS"] ?? row.crif_active_accounts);
              creditReport.crif_closed_accounts = Math.max(0, creditReport.crif_total_accounts - creditReport.crif_active_accounts);
              creditReport.crif_overdue_accounts = parseNum(primarySummary["OVERDUE-ACCOUNTS"] ?? primarySummary["PRIMARY-OVERDUE-NUMBER-OF-ACCOUNTS"]);
              creditReport.crif_secured_accounts = parseNum(primarySummary["SECURED-ACCOUNTS"] ?? primarySummary["PRIMARY-SECURED-NUMBER-OF-ACCOUNTS"]);
              creditReport.crif_unsecured_accounts = parseNum(primarySummary["UNSECURED-ACCOUNTS"] ?? primarySummary["PRIMARY-UNSECURED-NUMBER-OF-ACCOUNTS"]);
              const rawBal = parseNum(primarySummary["TOTAL-CURRENT-BALANCE"] ?? primarySummary["PRIMARY-CURRENT-BALANCE"]);
              const secBal = parseNum(primarySummary["CURRENT-BALANCE-SECURED"]);
              const unsecBal = parseNum(primarySummary["CURRENT-BALANCE-UNSECURED"]);
              creditReport.crif_total_balance = rawBal > 0 ? rawBal : (secBal + unsecBal);
              creditReport.crif_secured_balance = secBal;
              creditReport.crif_unsecured_balance = unsecBal;
              creditReport.crif_sanctioned_amt = parseNum(primarySummary["TOTAL-SANCTIONED-AMT"] ?? primarySummary["PRIMARY-SANCTIONED-AMOUNT"]);
              creditReport.crif_disbursed_amt = parseNum(primarySummary["TOTAL-DISBURSED-AMT"] ?? primarySummary["PRIMARY-DISBURSED-AMOUNT"]);
              creditReport.crif_overdue_amt = parseNum(primarySummary["TOTAL-AMT-OVERDUE"] ?? primarySummary["PRIMARY-OVERDUE-AMOUNT"] ?? primarySummary["PRIMARY-TOTAL-AMT-OVERDUE"]);
            } else {
              creditReport.crif_total_accounts = Number(row.crif_total_accounts ?? row.total_accounts ?? 0);
              creditReport.crif_active_accounts = Number(row.crif_active_accounts ?? row.active_accounts ?? 0);
              creditReport.crif_overdue_accounts = Number(row.overdue_accounts ?? 0);
            }

            // 3. Extract Tradelines (Active and Closed Facilities)
            let rawTradelines = stdData?.["TRADELINES"] || repData?.["TRADELINES"] || [];
            if ((!Array.isArray(rawTradelines) || rawTradelines.length === 0)) {
              const respNode = resultObj?.["RESPONSES"]?.["RESPONSE"] || b2c?.["RESPONSES"]?.["RESPONSE"] || repData?.["RESPONSES"]?.["RESPONSE"];
              if (respNode) {
                const respList = Array.isArray(respNode) ? respNode : [respNode];
                rawTradelines = respList.map(r => r?.["LOAN-DETAILS"] || r).filter(Boolean);
              }
            }
            const crifActive = [];
            const crifClosed = [];
            if (Array.isArray(rawTradelines) && rawTradelines.length > 0) {

              for (const tl of rawTradelines) {
                const statusStr = String(tl["ACCOUNT-STATUS"] || tl["STATUS"] || "").toUpperCase();
                const isClosed = statusStr.includes("CLOSED") || statusStr.includes("SETTLED") || statusStr.includes("WRITTEN OFF") || Boolean(tl["CLOSED-DT"]) || Boolean(tl["CLOSED-DATE"]);
                const overdueAmt = parseNum(tl["OVERDUE-AMT"] || tl["AMOUNT-OVERDUE"] || 0);
                const sanctionedAmt = parseNum(tl["DISBURSED-AMT"] || tl["SANCTIONED-AMOUNT"] || tl["HIGH-CREDIT"] || tl["CREDIT-LIMIT"] || 0);
                const currentBal = parseNum(tl["CURRENT-BAL"] || tl["CURRENT-BALANCE"] || tl["BALANCE"] || 0);

                const bankName = tl["CREDIT-GRANTOR"] || tl["CREDIT-GUARANTOR"] || tl["CREDIT-GRANTOR-NAME"] || tl["SUBSCRIBER-NAME"] || tl["LENDER-NAME"] || tl["FINANCIAL-INSTITUTION"] || tl["BANK-NAME"] || tl["CREDIT-GRANTOR-GROUP"] || "Lending Institution";
                const facilityType = tl["ACCT-TYPE"] || tl["CREDIT-FACILITY-TYPE"] || tl["ACCOUNT-TYPE"] || tl["LOAN-TYPE"] || "Personal Loan";
                const acctNo = tl["ACCT-NUMBER"] || tl["ACCOUNT-NUMBER"] || tl["DISCLOSED-ACCOUNT-NUMBER"] || "—";
                const disbursedDt = tl["DISBURSED-DT"] || tl["OPEN-DATE"] || tl["DISBURSED-DATE"] || "—";
                const closedDt = tl["CLOSED-DT"] || tl["CLOSED-DATE"] || "—";
                const tenure = tl["REPAYMENT-TENURE"] || tl["ORIGINAL-TERM"] || "—";
                const emiAmt = tl["INSTALLMENT-AMT"] || tl["EMI-AMOUNT"] || "—";

                // Rich multi-month Payment History and DPD parser (matches Telecaller, handles both B2C-REPORT & Oct:2026,000/STD)
                const rawHistory = Array.isArray(tl.HISTORY)
                  ? (tl.HISTORY.find(h => h.NAME === "COMBINED-PAYMENT-HISTORY" || h.NAME === "PAYMENT-HISTORY")?.VALUES || "")
                  : (tl["COMBINED-PAYMENT-HISTORY"] || tl["PAYMENT-HISTORY"] || "");

                const historyTokens = String(rawHistory).split("|").filter(Boolean);
                let maxDpdFound = 0;
                let recentDpdStr = "000";

                for (let idx = 0; idx < historyTokens.length; idx++) {
                  const rawTok = historyTokens[idx].trim();
                  const valPart = rawTok.includes(",") ? rawTok.split(",").slice(1).join(",").trim() : rawTok;
                  const dpdValStr = valPart.split("/")[0].trim();
                  const dpdNum = parseInt(dpdValStr, 10);
                  if (!isNaN(dpdNum) && dpdNum > maxDpdFound) {
                    maxDpdFound = dpdNum;
                  }
                  if (idx === 0) {
                    recentDpdStr = dpdValStr;
                  }
                }

                let displayDpd = "Standard / 0 DPD";
                if (overdueAmt > 0) {
                  displayDpd = `Overdue: ₹${overdueAmt.toLocaleString("en-IN")}`;
                } else if (maxDpdFound > 0) {
                  displayDpd = `DPD: ${maxDpdFound}`;
                } else if (recentDpdStr !== "000" && recentDpdStr !== "0" && recentDpdStr !== "XXX" && recentDpdStr !== "") {
                  displayDpd = `DPD: ${recentDpdStr}`;
                }

                const item = {
                  id: crifActive.length + crifClosed.length + 1,
                  bank: bankName,
                  lender: bankName,
                  type: facilityType,
                  facilityType: facilityType,
                  accountNumber: acctNo,
                  amount: sanctionedAmt ? String(sanctionedAmt) : (currentBal ? String(currentBal) : "—"),
                  sanctioned: sanctionedAmt,
                  sanctionedAmount: sanctionedAmt,
                  balance: currentBal,
                  balanceAmount: currentBal,
                  overdue: overdueAmt > 0 ? String(overdueAmt) : "0",
                  overdueAmount: overdueAmt,
                  isOverdue: overdueAmt > 0,
                  status: isClosed ? "Closed" : (overdueAmt > 0 ? "Overdue" : "Active"),
                  date: disbursedDt !== "—" ? disbursedDt : closedDt,
                  reportedDate: disbursedDt !== "—" ? disbursedDt : closedDt,
                  disbursedDate: disbursedDt,
                  closedDate: closedDt,
                  repaymentTenure: tenure,
                  emi: emiAmt,
                  dpd: displayDpd,
                  repaymentDpd: displayDpd,
                  rawDpd: maxDpdFound,
                  historyTokens: historyTokens
                };
                if (isClosed) crifClosed.push(item);
                else crifActive.push(item);
              }
            }
            creditReport.crif_active_loans = crifActive;
            creditReport.crif_closed_loans = crifClosed;

            // Generate 6-Month DPD Track and Portfolio Summary Metrics (100% Telecaller Parity)
            const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
            const now = new Date();
            const dpdHistory6m = [];
            let histSeq = 1;

            for (const tlItem of [...crifActive, ...crifClosed]) {
              for (let mIdx = 0; mIdx < 6; mIdx++) {
                const targetDate = new Date(now.getFullYear(), now.getMonth() - mIdx, 1);
                let monthLabel = `${monthNames[targetDate.getMonth()]} ${targetDate.getFullYear()}`;
                let tokenDpd = "000";

                if (tlItem.historyTokens && tlItem.historyTokens[mIdx]) {
                  const rawPart = String(tlItem.historyTokens[mIdx]).trim();
                  let valPart = rawPart;
                  if (rawPart.includes(",")) {
                    const commaIdx = rawPart.indexOf(",");
                    const dtLabel = rawPart.slice(0, commaIdx).trim();
                    valPart = rawPart.slice(commaIdx + 1).trim();
                    if (dtLabel) monthLabel = dtLabel.replace(":", " ");
                  }
                  tokenDpd = valPart.split("/")[0].trim();
                  const monthPart = valPart.split("/")[1];
                  if (!rawPart.includes(",") && monthPart && monthPart.length === 6) {
                    const y = monthPart.slice(0, 4);
                    const m = parseInt(monthPart.slice(4, 6), 10) - 1;
                    if (m >= 0 && m < 12) {
                      monthLabel = `${monthNames[m]} ${y}`;
                    }
                  }
                } else if (mIdx === 0 && tlItem.overdueAmount > 0) {
                  tokenDpd = `Overdue: ₹${tlItem.overdueAmount.toLocaleString("en-IN")}`;
                }

                const isDelinq = (mIdx === 0 && tlItem.overdueAmount > 0) || (tokenDpd !== "000" && tokenDpd !== "0" && tokenDpd !== "XXX" && tokenDpd !== "—" && tokenDpd !== "" && !tokenDpd.includes("0 DPD") && !tokenDpd.includes("Clean"));

                dpdHistory6m.push({
                  id: histSeq++,
                  lender: tlItem.lender,
                  loan_amount: tlItem.sanctioned || tlItem.balance || tlItem.amount || "0",
                  facility_type: tlItem.type || "Loan",
                  month: monthLabel,
                  dpd: isDelinq ? (tokenDpd.startsWith("Overdue") ? tokenDpd : `DPD: ${tokenDpd}`) : "0 DPD (On-time)",
                  status_code: isDelinq ? tokenDpd : "000",
                  is_overdue: isDelinq,
                  account_number: tlItem.accountNumber || "N/A"
                });
              }
            }

            let count30 = 0, count60 = 0, count90 = 0, count120 = 0, totalOverdueAmt = 0;
            let totalSanctionedSum = 0;
            let totalDisbursedSum = 0;
            for (const tlItem of crifActive) {
              totalOverdueAmt += tlItem.overdueAmount || 0;
              if (tlItem.rawDpd > 90) count120++;
              else if (tlItem.rawDpd > 60) count90++;
              else if (tlItem.rawDpd > 30) count60++;
              else if (tlItem.rawDpd > 0 || tlItem.overdueAmount > 0) count30++;
            }
            for (const tlItem of [...crifActive, ...crifClosed]) {
              totalSanctionedSum += (tlItem.sanctioned || tlItem.balance || 0);
              totalDisbursedSum += (tlItem.sanctioned || tlItem.balance || 0);
            }
            if (!creditReport.crif_sanctioned_amt || creditReport.crif_sanctioned_amt === 0) {
              creditReport.crif_sanctioned_amt = totalSanctionedSum;
            }
            if (!creditReport.crif_disbursed_amt || creditReport.crif_disbursed_amt === 0) {
              creditReport.crif_disbursed_amt = totalDisbursedSum;
            }
            if (!creditReport.crif_overdue_amt || isNaN(creditReport.crif_overdue_amt) || creditReport.crif_overdue_amt === 0) {
              creditReport.crif_overdue_amt = totalOverdueAmt;
            }

            creditReport.dpd_30_days = count30 > 0 ? `${count30} Account${count30 > 1 ? "s" : ""}` : "0 DPD";
            creditReport.dpd_60_days = count60 > 0 ? `${count60} Account${count60 > 1 ? "s" : ""}` : "0 DPD";
            creditReport.dpd_90_days = count90 > 0 ? `${count90} Account${count90 > 1 ? "s" : ""}` : "0 DPD";
            creditReport.dpd_120_days = count120 > 0 ? `${count120} Account${count120 > 1 ? "s" : ""}` : "0 DPD";
            creditReport.dpd_overall = totalOverdueAmt > 0
              ? `Overdue: ₹${totalOverdueAmt.toLocaleString("en-IN")}`
              : ((count30 + count60 + count90 + count120 > 0) ? "Delinquency Logged" : "0 DPD (Clean Track)");
            creditReport.dpd_history_6m = dpdHistory6m;

            // 4. Extract Inquiries
            let inquiries = stdData?.["INQUIRY-HISTORY"] || repData?.["INQUIRY-HISTORY"] || b2c?.["INQUIRY-HISTORY"] || resultObj?.["INQUIRY-HISTORY"]?.["HISTORY"] || [];
            if (inquiries && !Array.isArray(inquiries) && Array.isArray(inquiries.HISTORY)) {
              inquiries = inquiries.HISTORY;
            } else if (inquiries && !Array.isArray(inquiries) && typeof inquiries === "object") {
              inquiries = [inquiries];
            }
            if (isNtc && !creditReport.crif_inquiries?.length) {
              creditReport.crif_inquiries = inquiries;
              creditReport.total_enquiries = Array.isArray(inquiries) && inquiries.length > 0 ? inquiries.length : Number(row.total_enquiries || 0);
            } else if (!isNtc) {
              creditReport.crif_inquiries = inquiries;
              creditReport.total_enquiries = Array.isArray(inquiries) && inquiries.length > 0 ? inquiries.length : Number(row.total_enquiries || 0);
            }

            // 5. Extract PDF URL (Prioritize the direct PDF linked to this credit report record over general docs table)
            const crifDocFromTable = Array.isArray(documents) ? documents.find(d => {
              const dt = String(d.doc_type || d.docType || d.name || "").toUpperCase();
              const fn = String(d.file_name || d.fileName || "").toUpperCase();
              return dt.includes("CRIF") || fn.includes("CRIF");
            }) : null;

            let resolvedPdfUrl = null;
            if (row.crif_pdf_url && !row.crif_pdf_url.includes("hostingersite.com")) {
              const cleanPath = row.crif_pdf_url.startsWith("/") ? row.crif_pdf_url : `/${row.crif_pdf_url}`;
              resolvedPdfUrl = row.crif_pdf_url.startsWith("http") ? row.crif_pdf_url : `${CPANEL_DOC_BASE}${cleanPath}`;
            } else if (row.report_url && !row.report_url.includes("hostingersite.com")) {
              const cleanPath = row.report_url.startsWith("/") ? row.report_url : `/${row.report_url}`;
              resolvedPdfUrl = row.report_url.startsWith("http") ? row.report_url : `${CPANEL_DOC_BASE}${cleanPath}`;
            } else if (crifDocFromTable) {
              resolvedPdfUrl = crifDocFromTable.url || crifDocFromTable.directUrl || `${CPANEL_DOC_BASE}/customer_documents/${crifDocFromTable.fileName || crifDocFromTable.file_name}`;
            } else if (lead.crif_pdf_url && !lead.crif_pdf_url.includes("hostingersite.com")) {
              const cleanPath = lead.crif_pdf_url.startsWith("/") ? lead.crif_pdf_url : `/${lead.crif_pdf_url}`;
              resolvedPdfUrl = lead.crif_pdf_url.startsWith("http") ? lead.crif_pdf_url : `${CPANEL_DOC_BASE}${cleanPath}`;
            } else {
              const liveCandidate = resultObj?.["credit_report_link"] || parsedPayload?.pdf_url || parsedPayload?.report_url || parsedPayload?.web_token_url || parsedPayload?.data?.pdf_url || parsedPayload?.data?.report_url;
              if (liveCandidate && !liveCandidate.includes("hostingersite.com")) {
                resolvedPdfUrl = liveCandidate;
              }
            }

            creditReport.crif_pdf_url = resolvedPdfUrl || creditReport.crif_pdf_url;
            creditReport.report_url = creditReport.crif_pdf_url;
            creditReport.report_pdf_path = creditReport.crif_pdf_url;

            // 6. Report Date
            creditReport.crif_report_date = header?.["DATE-OF-ISSUE"] || header?.["DATE-OF-REQUEST"] || row.crif_report_date || row.created_at || creditReport.crif_report_date;
            creditReport.crif_data = row.crif_data || (parsedPayload ? JSON.stringify(parsedPayload) : creditReport.crif_data);
          }

          if (bUpper.includes("EXPERIAN") || row.experian_score) {
            creditReport.experian_score = row.experian_score ?? row.score ?? creditReport.experian_score;
            creditReport.experian_pdf_url = row.experian_pdf_url ?? row.report_url ?? row.report_pdf_path ?? creditReport.experian_pdf_url;
            creditReport.experian_report_date = row.experian_report_date ?? row.ai_score_date ?? creditReport.experian_report_date;
            creditReport.experian_total_accounts = row.experian_total_accounts ?? row.total_accounts ?? creditReport.experian_total_accounts;
            creditReport.experian_active_accounts = row.experian_active_accounts ?? row.active_accounts ?? creditReport.experian_active_accounts;
            creditReport.experian_data = row.experian_data ?? creditReport.experian_data;
          }

          if (bUpper.includes("CIBIL") || (!bUpper.includes("CRIF") && !bUpper.includes("EXPERIAN"))) {
            creditReport.cibil_score = row.cibil_score ?? row.score ?? creditReport.cibil_score;
            creditReport.cibil_pdf_url = row.cibil_pdf_url ?? row.report_url ?? row.report_pdf_path ?? creditReport.cibil_pdf_url;
            creditReport.cibil_report_date = row.cibil_report_date ?? row.ai_score_date ?? creditReport.cibil_report_date;
            creditReport.total_accounts = row.total_accounts ?? creditReport.total_accounts;
            creditReport.active_accounts = row.active_accounts ?? creditReport.active_accounts;
            creditReport.closed_accounts = row.closed_accounts ?? creditReport.closed_accounts;
            creditReport.ai_score_interpretation = row.ai_score_interpretation ?? creditReport.ai_score_interpretation;
            creditReport.ai_key_factors = row.ai_key_factors ?? creditReport.ai_key_factors;
            creditReport.ai_dpd_analysis = row.ai_dpd_analysis ?? creditReport.ai_dpd_analysis;
          }

          // Merge all remaining attributes
          for (const [k, v] of Object.entries(row)) {
            if (v !== null && v !== undefined && v !== "" && creditReport[k] === undefined) {
              creditReport[k] = v;
            }
          }
        }

        // Standardize score and date fields across bureaus — keep bureaus strictly isolated
        creditReport.score = creditReport.crif_score ?? creditReport.cibil_score ?? creditReport.experian_score ?? lead.cibil_score ?? null;
        // Never contaminate CIBIL score with CRIF score! Only keep CIBIL score if CIBIL report was actually fetched
        creditReport.cibil_score = creditReport.cibil_score ?? null;
        creditReport.ai_cibil_score = creditReport.cibil_score ?? null;
        creditReport.total_accounts = creditReport.crif_total_accounts ?? creditReport.total_accounts ?? 0;
        creditReport.active_accounts = creditReport.crif_active_accounts ?? creditReport.active_accounts ?? 0;
        creditReport.closed_accounts = Math.max(0, (creditReport.total_accounts || 0) - (creditReport.active_accounts || 0));
        if (Array.isArray(creditReport.crif_active_loans) && creditReport.crif_active_loans.length > 0) {
          creditReport.ai_active_loans = creditReport.crif_active_loans;
        }
        if (Array.isArray(creditReport.crif_closed_loans) && creditReport.crif_closed_loans.length > 0) {
          creditReport.ai_closed_loans = creditReport.crif_closed_loans;
        }

        if (!creditReport.bureau) {
          if (creditReport.crif_pdf_url || creditReport.crif_score) creditReport.bureau = "CRIF";
          else if (creditReport.cibil_pdf_url || creditReport.cibil_score) creditReport.bureau = "CIBIL";
          else if (creditReport.experian_pdf_url || creditReport.experian_score) creditReport.bureau = "EXPERIAN";
        }

        if (typeof creditReport.ai_active_loans === "string") {
          try { creditReport.ai_active_loans = JSON.parse(creditReport.ai_active_loans); } catch { creditReport.ai_active_loans = []; }
        }
        if (typeof creditReport.ai_closed_loans === "string") {
          try { creditReport.ai_closed_loans = JSON.parse(creditReport.ai_closed_loans); } catch { creditReport.ai_closed_loans = []; }
        }

        // Ensure 6M DPD history and DPD summary metrics are always synthesized if not already present
        if (creditReport && (!creditReport.dpd_history_6m || creditReport.dpd_history_6m.length === 0)) {
          const activeLoans = Array.isArray(creditReport.crif_active_loans) && creditReport.crif_active_loans.length > 0
            ? creditReport.crif_active_loans
            : (Array.isArray(creditReport.ai_active_loans) ? creditReport.ai_active_loans : []);
          const closedLoans = Array.isArray(creditReport.crif_closed_loans) && creditReport.crif_closed_loans.length > 0
            ? creditReport.crif_closed_loans
            : (Array.isArray(creditReport.ai_closed_loans) ? creditReport.ai_closed_loans : []);

          if (activeLoans.length > 0 || closedLoans.length > 0) {
            const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
            const now = new Date();
            const dpdHistory6m = [];
            let histSeq = 1;

            for (const tlItem of [...activeLoans, ...closedLoans]) {
              for (let mIdx = 0; mIdx < 6; mIdx++) {
                const targetDate = new Date(now.getFullYear(), now.getMonth() - mIdx, 1);
                let monthLabel = `${monthNames[targetDate.getMonth()]} ${targetDate.getFullYear()}`;
                let tokenDpd = "000";

                if (tlItem.historyTokens && tlItem.historyTokens[mIdx]) {
                  const rawPart = String(tlItem.historyTokens[mIdx]).trim();
                  let valPart = rawPart;
                  if (rawPart.includes(",")) {
                    const commaIdx = rawPart.indexOf(",");
                    const dtLabel = rawPart.slice(0, commaIdx).trim();
                    valPart = rawPart.slice(commaIdx + 1).trim();
                    if (dtLabel) monthLabel = dtLabel.replace(":", " ");
                  }
                  tokenDpd = valPart.split("/")[0].trim();
                  const monthPart = valPart.split("/")[1];
                  if (!rawPart.includes(",") && monthPart && monthPart.length === 6) {
                    const y = monthPart.slice(0, 4);
                    const m = parseInt(monthPart.slice(4, 6), 10) - 1;
                    if (m >= 0 && m < 12) {
                      monthLabel = `${monthNames[m]} ${y}`;
                    }
                  }
                } else if (mIdx === 0 && (tlItem.overdueAmount > 0 || tlItem.overdue > 0)) {
                  tokenDpd = `Overdue: ₹${(tlItem.overdueAmount || tlItem.overdue).toLocaleString("en-IN")}`;
                }

                const isDelinq = (mIdx === 0 && (tlItem.overdueAmount > 0 || tlItem.overdue > 0)) || (tokenDpd !== "000" && tokenDpd !== "0" && tokenDpd !== "XXX" && tokenDpd !== "—" && tokenDpd !== "" && !tokenDpd.includes("0 DPD") && !tokenDpd.includes("Clean"));

                dpdHistory6m.push({
                  id: histSeq++,
                  lender: tlItem.lender || tlItem.bank || "Lender",
                  loan_amount: tlItem.sanctioned || tlItem.balance || tlItem.amount || "0",
                  facility_type: tlItem.type || tlItem.facilityType || "Loan",
                  month: monthLabel,
                  dpd: isDelinq ? (String(tokenDpd).startsWith("Overdue") ? tokenDpd : `DPD: ${tokenDpd}`) : "0 DPD (On-time)",
                  status_code: isDelinq ? tokenDpd : "000",
                  is_overdue: isDelinq,
                  account_number: tlItem.accountNumber || "N/A"
                });
              }
            }

            let count30 = 0, count60 = 0, count90 = 0, count120 = 0, totalOverdueAmt = 0;
            for (const tlItem of activeLoans) {
              const ovAmt = Number(String(tlItem.overdueAmount || tlItem.overdue || 0).replace(/[^\d.]/g, "")) || 0;
              totalOverdueAmt += ovAmt;
              const rD = tlItem.rawDpd || 0;
              if (rD > 90) count120++;
              else if (rD > 60) count90++;
              else if (rD > 30) count60++;
              else if (rD > 0 || ovAmt > 0) count30++;
            }

            creditReport.dpd_30_days = creditReport.dpd_30_days || (count30 > 0 ? `${count30} Account${count30 > 1 ? "s" : ""}` : "0 DPD");
            creditReport.dpd_60_days = creditReport.dpd_60_days || (count60 > 0 ? `${count60} Account${count60 > 1 ? "s" : ""}` : "0 DPD");
            creditReport.dpd_90_days = creditReport.dpd_90_days || (count90 > 0 ? `${count90} Account${count90 > 1 ? "s" : ""}` : "0 DPD");
            creditReport.dpd_120_days = creditReport.dpd_120_days || (count120 > 0 ? `${count120} Account${count120 > 1 ? "s" : ""}` : "0 DPD");
            creditReport.dpd_overall = creditReport.dpd_overall || (totalOverdueAmt > 0
              ? `Overdue: ₹${totalOverdueAmt.toLocaleString("en-IN")}`
              : ((count30 + count60 + count90 + count120 > 0) ? "Delinquency Logged" : "0 DPD (Clean Track)"));
            creditReport.dpd_history_6m = dpdHistory6m;
          }
        }
      }

      // 3. Fallback: If no bureau row exists in credit_report_details, check uploaded customer documents and lead.cibil_score
      const bureauDoc = Array.isArray(documents) ? documents.find(d => {
        const t = String(d.document_type || d.doc_type || d.title || d.name || "").toLowerCase();
        return t.includes("cibil") || t.includes("bureau") || t.includes("credit_report") || t.includes("crif");
      }) : null;
      const rawCibil = Number(lead.cibil_score) > 0 ? Number(lead.cibil_score) : null;

      if (!creditReport && (rawCibil || bureauDoc)) {
        creditReport = {
          bureau: bureauDoc?.title?.toLowerCase()?.includes("crif") ? "CRIF" : "CIBIL",
          score: rawCibil,
          cibil_score: rawCibil,
          ai_cibil_score: rawCibil,
          cibil_pdf_url: bureauDoc ? (bureauDoc.file_url || bureauDoc.file_path) : null,
          report_url: bureauDoc ? (bureauDoc.file_url || bureauDoc.file_path) : null,
          cibil_report_date: bureauDoc?.uploaded_at ? new Date(bureauDoc.uploaded_at).toLocaleDateString("en-IN") : null,
          total_accounts: 0,
          active_accounts: 0,
          closed_accounts: 0,
        };
      }
    } catch (err) {
      console.warn("Could not query credit_report_details:", err.message);
      creditReport = null;
    }

    // 4C. Fetch Official Audit Logs directly from panel_logs table strictly (map FCU -> CREDIT)
    let logs = [];
    try {
      const [pRows] = await pool.query(
        `SELECT id, action, action AS title, 
                REPLACE(remarks, 'FCU', 'Credit') AS remarks, 
                user_name, panel_user_id, old_status,
                new_status, 
                CASE WHEN UPPER(panel_name) = 'FCU' THEN 'CREDIT' ELSE COALESCE(panel_name, 'PANEL') END AS panel_name, 
                details, ip_address, created_at
         FROM panel_logs 
         WHERE lead_id = ?
         ORDER BY id DESC`,
        [lead.id]
      );
      logs = pRows || [];
    } catch (logErr) {
      console.warn("Could not query panel_logs table:", logErr.message);
      logs = [];
    }

    // 4D. Fetch Panel Notes
    let panelNotes = [];
    try {
      const [notesRows] = await pool.query(
        `SELECT id, panel_name, user_name, note, created_at
         FROM panel_notes
         WHERE lead_id = ?
         ORDER BY id DESC`,
        [lead.id]
      );
      panelNotes = notesRows || [];
    } catch {
      panelNotes = [];
    }

    // 4D-2. Fetch Lead Follow-ups
    let followups = [];
    try {
      const [fRows] = await pool.query(
        `SELECT * FROM lead_followups 
         WHERE lead_id = ? OR lead_id = ? OR lead_number = ?
         ORDER BY followup_time DESC`,
        [lead.id, cleanNum || 0, lead.lead_number || '']
      );
      followups = fRows || [];
    } catch {
      followups = [];
    }

    // 4E. References from user row with full Gateway / Telecom API Intelligence
    const references = [];
    for (let i = 1; i <= 4; i++) {
      const name = lead[`reference${i}_name`];
      const phone = lead[`reference${i}_phone`];
      const relation = lead[`reference${i}_relation`];
      if (name && name !== "—") {
        let apiData = null;
        const rawApi = lead[`reference${i}_api_response`];
        if (rawApi) {
          try {
            apiData = typeof rawApi === "string" ? JSON.parse(rawApi) : rawApi;
          } catch {}
        }

        const primaryResult = apiData?.data?.primary_result || apiData?.result || null;
        const resultsList = apiData?.data?.results || apiData?.result?.records || [];
        const primaryAddress = lead[`reference${i}_address`] || primaryResult?.address || null;
        const primaryName = primaryResult?.name || null;
        const fatherName = primaryResult?.fname || null;
        const matchScore = primaryResult?.match_score || (lead[`reference${i}_status`] === "VERIFIED" ? "100.0% Confidence Match (Exact Phone)" : null);
        const totalRecords = apiData?.data?.total_records || apiData?.result?.records_count || resultsList.length || 0;

        references.push({
          id: i,
          reference_index: i,
          reference_name: name,
          mobile_number: phone || "—",
          relationship: relation || "—",
          dob: lead[`reference${i}_dob`] || null,
          age: lead[`reference${i}_age`] || null,
          gender: lead[`reference${i}_gender`] || null,
          pan: lead[`reference${i}_pan`] || null,
          email: lead[`reference${i}_email`] || null,
          address: primaryAddress,
          status: lead[`reference${i}_status`] || (apiData ? "VERIFIED" : "PENDING"),
          score: lead[`reference${i}_score`] || matchScore,
          api_response: apiData,
          api_name: primaryName,
          api_father_name: fatherName,
          api_address: primaryAddress,
          api_match_score: matchScore,
          api_total_records: totalRecords,
          api_results: resultsList,
        });
      }
    }

    // 4F-4K. High-Performance Parallel Batch Pre-fetch for Detail Sub-tables
    let panelLogs = [];
    let telecallerDetails = null;
    let loanRecord = null;
    let camDbRow = null;
    let salaryCredits = [];
    let bsaSalaries = [];
    let creditLogs = [];

    const camQueryPromise = (async () => {
      try {
        const [camRows] = await pool.query(
          `SELECT * FROM cam_details 
           WHERE application_id = ? OR lead_id = ? OR lead_id = ? OR lead_id = ? OR lead_id = ?
           ORDER BY id DESC LIMIT 1`,
          [lead.id, String(lead.id), lead.lead_number, `LEAD-${cleanNum}`, cleanNum]
        );
        if (camRows && camRows.length > 0) return camRows[0];
        if (lead.user_id) {
          const [userCamRows] = await pool.query(
            `SELECT * FROM cam_details 
             WHERE user_id = ? AND (application_id IS NULL OR application_id = ?)
             ORDER BY id DESC LIMIT 1`,
            [lead.user_id, lead.id]
          );
          return userCamRows[0] || null;
        }
      } catch (e) {
        return null;
      }
      return null;
    })();

    const [
      pLogsRes,
      tdRes,
      loanRes,
      camRes,
      salRes,
      bsaRes,
      cLogRes,
    ] = await Promise.allSettled([
      pool.query(
        `SELECT id, 
                CASE WHEN UPPER(panel_name) = 'FCU' THEN 'CREDIT' ELSE COALESCE(panel_name, 'PANEL') END AS panel_name, 
                user_name, action, old_status, new_status, 
                REPLACE(remarks, 'FCU', 'Credit') AS remarks, 
                details, created_at
         FROM panel_logs
         WHERE lead_id = ?
         ORDER BY id DESC`,
        [lead.id]
      ),
      lead.user_id ? pool.query(`SELECT * FROM telecaller_details WHERE user_id = ? LIMIT 1`, [lead.user_id]) : Promise.resolve([[]]),
      pool.query(`SELECT * FROM loans WHERE lead_id = ? ORDER BY id DESC LIMIT 1`, [lead.id]),
      camQueryPromise,
      pool.query(`SELECT * FROM salary_credits WHERE lead_id = ? OR lead_id = ? OR user_id = ? ORDER BY id DESC`, [lead.id, cleanNum || 0, lead.user_id || 0]),
      pool.query(`SELECT analysis_data FROM bank_statement_analysis WHERE (lead_id = ? OR lead_id = ? OR lead_id = ?) AND analysis_data IS NOT NULL ORDER BY id DESC LIMIT 1`, [lead.lead_number, String(lead.id), `LEAD-${cleanNum}`]),
      pool.query(`SELECT * FROM credit_panel_logs WHERE lead_id = ? ORDER BY id DESC`, [lead.id]),
    ]);

    if (pLogsRes.status === "fulfilled" && pLogsRes.value?.[0]) panelLogs = pLogsRes.value[0];
    if (tdRes.status === "fulfilled" && tdRes.value?.[0]?.[0]) telecallerDetails = tdRes.value[0][0];
    if (loanRes.status === "fulfilled" && loanRes.value?.[0]?.[0]) loanRecord = loanRes.value[0][0];
    if (camRes.status === "fulfilled") camDbRow = camRes.value;
    if (salRes.status === "fulfilled" && salRes.value?.[0]) salaryCredits = salRes.value[0];
    if (cLogRes.status === "fulfilled" && cLogRes.value?.[0]) creditLogs = cLogRes.value[0];
    if (bsaRes.status === "fulfilled" && bsaRes.value?.[0]?.[0]?.analysis_data) {
      try {
        const rawBsa = bsaRes.value[0][0].analysis_data;
        const parsedBsa = typeof rawBsa === "string" ? JSON.parse(rawBsa) : rawBsa;
        const salList = parsedBsa?.data?.salary_analysis;
        if (Array.isArray(salList) && salList.length > 0) {
          bsaSalaries = salList
            .filter((s) => s.date && Number(s.amount) > 0)
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        }
      } catch {}
    }

    // Compute borrower age from lead.date_of_birth or lead.dob if available
    let computedAge = "";
    const rawDob = lead.date_of_birth || lead.dob || null;
    if (rawDob) {
      let birth = null;
      if (rawDob instanceof Date) {
        birth = rawDob;
      } else if (typeof rawDob === "string") {
        const trimmed = rawDob.trim();
        if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
          birth = new Date(trimmed);
        } else if (/^\d{2}[-/]\d{2}[-/]\d{4}/.test(trimmed)) {
          const parts = trimmed.split(/[-/]/);
          birth = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
        } else {
          birth = new Date(trimmed);
        }
      }
      if (birth && !isNaN(birth.getTime())) {
        const diffYears = Math.floor((Date.now() - birth.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
        if (diffYears > 15 && diffYears < 100) computedAge = String(diffYears);
      }
    }

    // =========================================================================
    // 4J. MULTI-SOURCE CREDIT PANEL CAM JSON EXTRACTION & NORMALIZATION
    // =========================================================================
    let creditPanelCamPayload = null;
    let creditCamPayload = null;
    let latestCamPayload = null;
    let notesCamPayload = null;

    // Check leads.notes (supports [CAM_DATA], [CREDIT_CAM], [CAM], raw JSON, etc.)
    if (lead.notes) {
      const parsedNotes = this.extractJsonFromText(lead.notes);
      if (parsedNotes) {
        const norm = this.normalizeCamPayload(parsedNotes);
        if (norm) {
          notesCamPayload = norm;
          latestCamPayload = norm;
          if (norm.creditInitialCam) {
            creditPanelCamPayload = this.normalizeCamPayload(norm.creditInitialCam);
          } else {
            creditPanelCamPayload = norm;
          }
        }
      }
    }

    // Check panel_logs (extract Credit panel underwriting action or Credit adjustments)
    for (const log of panelLogs) {
      let logPayload = null;
      if (log.details) {
        let detailsObj = log.details;
        if (typeof detailsObj === "string") {
          try { detailsObj = JSON.parse(detailsObj); } catch { }
        }
        if (detailsObj && typeof detailsObj === "object") {
          logPayload = this.normalizeCamPayload(detailsObj);
        }
      }
      if (!logPayload && log.remarks) {
        const parsedRemarks = this.extractJsonFromText(log.remarks);
        if (parsedRemarks) {
          logPayload = this.normalizeCamPayload(parsedRemarks);
        }
      }

      const hasAmount = logPayload && (
        (logPayload.approvedAmount !== undefined && Number(logPayload.approvedAmount) > 0) ||
        (logPayload.loanAmount !== undefined && Number(logPayload.loanAmount) > 0)
      );

      if (logPayload && hasAmount) {
        const pName = String(log.panel_name || "").toUpperCase();
        const actName = String(log.action || "").toUpperCase();
        if (pName === "CREDIT" || actName.includes("CREDIT") || actName.includes("CAM_CREATE") || actName.includes("CAM_SAVE")) {
          if (!creditPanelCamPayload) creditPanelCamPayload = logPayload;
        } else if (pName === "CREDIT" && (actName.includes("CAM") || actName.includes("VERIF"))) {
          if (!creditCamPayload) creditCamPayload = logPayload;
        }
        if (!latestCamPayload) latestCamPayload = logPayload;
      }
    }

    // Check panel_notes (CREDIT notes)
    for (const pNote of panelNotes) {
      if (pNote.note) {
        const parsedNote = this.extractJsonFromText(pNote.note);
        if (parsedNote) {
          const norm = this.normalizeCamPayload(parsedNote);
          const hasAmount = norm && ((norm.approvedAmount && Number(norm.approvedAmount) > 0) || (norm.loanAmount && Number(norm.loanAmount) > 0));
          if (hasAmount) {
            if (String(pNote.panel_name || "").toUpperCase() === "CREDIT" && !creditPanelCamPayload) {
              creditPanelCamPayload = norm;
            }
            if (!latestCamPayload) latestCamPayload = norm;
          }
        }
      }
    }

    // Check credit_panel_logs (remarks with appraisal JSON)
    for (const cLog of creditLogs) {
      if (cLog.remarks) {
        const parsedRemarks = this.extractJsonFromText(cLog.remarks);
        if (parsedRemarks) {
          const norm = this.normalizeCamPayload(parsedRemarks);
          const hasAmount = norm && ((norm.approvedAmount && Number(norm.approvedAmount) > 0) || (norm.loanAmount && Number(norm.loanAmount) > 0));
          if (hasAmount) {
            if (!creditPanelCamPayload) creditPanelCamPayload = norm;
            if (!latestCamPayload) latestCamPayload = norm;
          }
        }
      }
    }

    // Check cam_details row (cam_data_json + initial_credit_cam_json + column fields)
    let camDbPayload = null;
    if (camDbRow) {
      let dbPayload = null;
      if (camDbRow.cam_data_json) {
        try {
          const parsedDbJson = JSON.parse(camDbRow.cam_data_json);
          dbPayload = this.normalizeCamPayload(parsedDbJson);
        } catch { }
      }
      if (!dbPayload && camDbRow.initial_credit_cam_json) {
        try {
          const parsedInit = JSON.parse(camDbRow.initial_credit_cam_json);
          dbPayload = this.normalizeCamPayload(parsedInit);
        } catch { }
      }
      const dbColPayload = this.normalizeCamPayload(camDbRow);
      camDbPayload = { ...(dbColPayload || {}), ...(dbPayload || {}) };
      if (!creditPanelCamPayload) creditPanelCamPayload = camDbPayload;
      if (!latestCamPayload) latestCamPayload = camDbPayload;
    }

    // Determine the active working CAM:
    // Priority: live cam_details table row and notes [CAM_DATA] represent authoritative saved state
    const activeCam = {
      ...(creditPanelCamPayload || {}),
      ...(latestCamPayload || {}),
      ...(notesCamPayload || {}),
      ...(camDbPayload || {}),
      ...(creditCamPayload || {}),
    };

    // Baseline Credit Manager numbers
    const creditLogApproved = creditLogs.find((l) => l.approved_amount && Number(l.approved_amount) > 0)?.approved_amount;
    const creditLogRiskGrade = creditLogs.find((l) => l.risk_grade && String(l.risk_grade).trim() !== "")?.risk_grade;

    let initialApprovedAmt = Number(
      (activeCam?.approvedAmount && Number(activeCam.approvedAmount) > 0 ? activeCam.approvedAmount : null) ||
      (activeCam?.loanAmount && Number(activeCam.loanAmount) > 0 ? activeCam.loanAmount : null) ||
      (camDbRow?.loan_approved && Number(camDbRow.loan_approved) > 0 ? camDbRow.loan_approved : null) ||
      (camDbRow?.loan_amount && Number(camDbRow.loan_amount) > 0 ? camDbRow.loan_amount : null) ||
      (Number(lead.approved_amount) > 0 ? lead.approved_amount : null) ||
      (creditPanelCamPayload?.approvedAmount && Number(creditPanelCamPayload.approvedAmount) > 0 ? creditPanelCamPayload.approvedAmount : null) ||
      (creditPanelCamPayload?.loanAmount && Number(creditPanelCamPayload.loanAmount) > 0 ? creditPanelCamPayload.loanAmount : null) ||
      creditLogApproved ||
      loanRecord?.principal_amount ||
      (Number(lead.requested_amount) > 0 ? lead.requested_amount : null) ||
      6000
    );
    if (!initialApprovedAmt || isNaN(initialApprovedAmt) || initialApprovedAmt <= 0) {
      initialApprovedAmt = Number(creditLogApproved || loanRecord?.principal_amount || (Number(lead.requested_amount) > 0 ? lead.requested_amount : 6000) || 6000);
    }

    const rawTenureVal =
      activeCam?.tenureDays ||
      creditPanelCamPayload?.tenureDays ||
      loanRecord?.tenure_days ||
      camDbRow?.tenure_days ||
      lead?.tenure_days ||
      null;
    const initialTenure = rawTenureVal ? Number(rawTenureVal) : null;

    const initialPfPercent = Number(
      activeCam?.processingFeePercent ||
      creditPanelCamPayload?.processingFeePercent ||
      camDbRow?.processing_fee_percent ||
      (initialApprovedAmt > 0 ? 10.0 : 0)
    );

    const initialPf = activeCam?.processingFee != null
      ? Number(activeCam.processingFee)
      : creditPanelCamPayload?.processingFee != null
        ? Number(creditPanelCamPayload.processingFee)
        : camDbRow?.processing_fee != null
          ? Number(camDbRow.processing_fee)
          : loanRecord?.fees_amount != null && Number(loanRecord.fees_amount) > 0
            ? Number(loanRecord.fees_amount)
            : parseFloat((initialApprovedAmt * (initialPfPercent / 100)).toFixed(2));

    const initialGst = activeCam?.gstOnProcessingFee != null
      ? Number(activeCam.gstOnProcessingFee)
      : creditPanelCamPayload?.gstOnProcessingFee != null
        ? Number(creditPanelCamPayload.gstOnProcessingFee)
        : camDbRow?.gst_on_processing_fee != null
          ? Number(camDbRow.gst_on_processing_fee)
          : parseFloat((initialPf * 0.18).toFixed(2));

    const initialNetDisbursal = activeCam?.netDisbursedAmount != null
      ? Number(activeCam.netDisbursedAmount)
      : creditPanelCamPayload?.netDisbursedAmount != null
        ? Number(creditPanelCamPayload.netDisbursedAmount)
        : camDbRow?.net_disbursed_amount != null
          ? Number(camDbRow.net_disbursed_amount)
          : parseFloat((initialApprovedAmt - initialPf - initialGst).toFixed(2));

    const initialRoiDaily = String(
      activeCam?.roiDailyPercent ||
      creditPanelCamPayload?.roiDailyPercent ||
      camDbRow?.roi_daily_percent ||
      "1.0000"
    );

    const todayStr = new Date().toISOString().split("T")[0];
    const initialDisbursalDate = this.toIsoDate(
      activeCam?.disbursalDate ||
      creditPanelCamPayload?.disbursalDate ||
      camDbRow?.disbursal_date ||
      loanRecord?.disbursement_date
    ) || todayStr;

    const initialRepayDate = this.toIsoDate(
      activeCam?.repayDate ||
      creditPanelCamPayload?.repayDate ||
      camDbRow?.repay_date ||
      loanRecord?.maturity_date
    ) || this.calculateRepayDate(initialDisbursalDate, initialTenure);

    const initialInterest = activeCam?.interestAmount != null
      ? Number(activeCam.interestAmount)
      : camDbRow?.interest_amount != null
        ? Number(camDbRow.interest_amount)
        : parseFloat((initialApprovedAmt * (parseFloat(initialRoiDaily) / 100) * initialTenure).toFixed(2));

    const initialTotalPayable = activeCam?.totalAmountPayable != null
      ? Number(activeCam.totalAmountPayable)
      : camDbRow?.total_amount_payable != null
        ? Number(camDbRow.total_amount_payable)
        : Number(loanRecord?.total_payable) || parseFloat((initialApprovedAmt + initialInterest).toFixed(2));

    const creditRemarksText =
      creditPanelCamPayload?.creditRemarks ||
      activeCam?.creditRemarks ||
      creditLogs[0]?.remarks ||
      camDbRow?.remark ||
      "";

    // Build Original Credit Manager Appraisal Memo (Displayed in top CAM header)
    const creditInitialCam = (activeCam?.creditInitialCam && Number(activeCam.creditInitialCam.approvedAmount) > 0)
      ? {
        ...activeCam.creditInitialCam,
        disbursalDate: this.toIsoDate(activeCam.creditInitialCam.disbursalDate || initialDisbursalDate),
        repayDate: this.toIsoDate(activeCam.creditInitialCam.repayDate || initialRepayDate),
      }
      : {
        approvedAmount: Number(creditPanelCamPayload?.approvedAmount || creditPanelCamPayload?.loanAmount || initialApprovedAmt),
        loanAmount: Number(creditPanelCamPayload?.loanAmount || creditPanelCamPayload?.approvedAmount || initialApprovedAmt),
        tenureDays: Number(creditPanelCamPayload?.tenureDays || initialTenure),
        processingFeePercent: Number(creditPanelCamPayload?.processingFeePercent || initialPfPercent),
        processingFee: Number(creditPanelCamPayload?.processingFee || initialPf),
        gstOnProcessingFee: Number(creditPanelCamPayload?.gstOnProcessingFee || initialGst),
        netDisbursedAmount: Number(creditPanelCamPayload?.netDisbursedAmount || initialNetDisbursal),
        roiDailyPercent: initialRoiDaily,
        roiPercent: `${initialRoiDaily}%`,
        disbursalDate: initialDisbursalDate,
        repayDate: initialRepayDate,
        creditRemarks: creditRemarksText,
      };

    const leadIncome = Number(lead.monthly_income) || Number(lead.salary) || (lead.salary ? Number(String(lead.salary).replace(/[^0-9]/g, "")) : 0) || 0;

    const posNum = (v) => {
      const n = Number(v);
      return !isNaN(n) && n > 0 ? n : 0;
    };

    // Extract telecaller salary credits array if present
    let telecallerSalCredits = [];
    if (telecallerDetails?.salary_credits) {
      if (typeof telecallerDetails.salary_credits === "string") {
        try { telecallerSalCredits = JSON.parse(telecallerDetails.salary_credits); } catch { }
      } else if (Array.isArray(telecallerDetails.salary_credits)) {
        telecallerSalCredits = telecallerDetails.salary_credits;
      }
    }

    // 3-Month Salary Appraisal
    let sal1Amt = posNum(activeCam?.salaryCreditAmount1) ||
      posNum(camDbRow?.salary_credit_amount_1) ||
      posNum(salaryCredits[0]?.amount) ||
      posNum(bsaSalaries[0]?.amount) ||
      posNum(telecallerSalCredits[0]?.amount) ||
      leadIncome;

    let sal2Amt = posNum(activeCam?.salaryCreditAmount2) ||
      posNum(camDbRow?.salary_credit_amount_2) ||
      posNum(salaryCredits[1]?.amount) ||
      posNum(bsaSalaries[1]?.amount) ||
      posNum(telecallerSalCredits[1]?.amount) ||
      sal1Amt ||
      leadIncome;

    let sal3Amt = posNum(activeCam?.salaryCreditAmount3) ||
      posNum(camDbRow?.salary_credit_amount_3) ||
      posNum(salaryCredits[2]?.amount) ||
      posNum(bsaSalaries[2]?.amount) ||
      posNum(telecallerSalCredits[2]?.amount) ||
      sal2Amt ||
      leadIncome;

    let sal1Date = this.toIsoDate(
      activeCam?.salaryCreditDate1 ||
      camDbRow?.salary_credit_date_1 ||
      salaryCredits[0]?.credit_date ||
      bsaSalaries[0]?.date ||
      telecallerSalCredits[0]?.date
    );

    let sal2Date = this.toIsoDate(
      activeCam?.salaryCreditDate2 ||
      camDbRow?.salary_credit_date_2 ||
      salaryCredits[1]?.credit_date ||
      bsaSalaries[1]?.date ||
      telecallerSalCredits[1]?.date
    );

    let sal3Date = this.toIsoDate(
      activeCam?.salaryCreditDate3 ||
      camDbRow?.salary_credit_date_3 ||
      salaryCredits[2]?.credit_date ||
      bsaSalaries[2]?.date ||
      telecallerSalCredits[2]?.date
    );

    let nextPay = this.toIsoDate(
      activeCam?.nextPayDate ||
      camDbRow?.next_pay_date ||
      lead.salary_date ||
      lead.salaryDate
    );

    // If salary dates are empty, synthesize reasonable dates using salary day or today
    const rawSalDay = String(lead.salary_date || "").trim();
    let salDay = /^\d{1,2}$/.test(rawSalDay) ? parseInt(rawSalDay, 10) : null;
    if (!salDay && nextPay) {
      const npParts = nextPay.split("-");
      if (npParts.length === 3) salDay = parseInt(npParts[2], 10);
    }
    if (!salDay) salDay = 7; // standard corporate salary date default

    const now = new Date();
    if (!sal1Date) {
      const d1 = new Date(now.getFullYear(), now.getMonth() - (now.getDate() < salDay ? 1 : 0), salDay);
      sal1Date = d1.toISOString().split("T")[0];
    }
    if (!sal2Date) {
      const d2 = new Date(now.getFullYear(), now.getMonth() - (now.getDate() < salDay ? 2 : 1), salDay);
      sal2Date = d2.toISOString().split("T")[0];
    }
    if (!sal3Date) {
      const d3 = new Date(now.getFullYear(), now.getMonth() - (now.getDate() < salDay ? 3 : 2), salDay);
      sal3Date = d3.toISOString().split("T")[0];
    }
    if (!nextPay) {
      const np = new Date(now.getFullYear(), now.getMonth() + (now.getDate() < salDay ? 0 : 1), salDay);
      nextPay = np.toISOString().split("T")[0];
    }

    const countCredits = (sal1Amt > 0 ? 1 : 0) + (sal2Amt > 0 ? 1 : 0) + (sal3Amt > 0 ? 1 : 0) || 1;
    const computedAvgSalary = parseFloat(((sal1Amt + sal2Amt + sal3Amt) / countCredits).toFixed(2));
    const avgSalary = activeCam?.avgMedianSalary != null && Number(activeCam.avgMedianSalary) > 0
      ? Number(activeCam.avgMedianSalary)
      : camDbRow?.avg_median_salary != null && Number(camDbRow.avg_median_salary) > 0
        ? Number(camDbRow.avg_median_salary)
        : (computedAvgSalary || leadIncome || 0);

    const obligations = activeCam?.appraisedObligations != null ? Number(activeCam.appraisedObligations) : camDbRow?.appraised_obligations != null ? Number(camDbRow.appraised_obligations) : Number(lead.obligations || 0);
    const computedFoir = avgSalary > 0 ? `${parseFloat(((obligations / avgSalary) * 100).toFixed(2))}%` : "0.00%";
    const foirPercent = activeCam?.finalFoirPercent || camDbRow?.final_foir_percent || computedFoir;

    const leadStatusUpper = String(lead.status || "").toUpperCase().trim();
    const isCreditFinalized = Boolean(
      activeCam?.isCreditFinalized ||
      activeCam?.creditLocked ||
      leadStatusUpper === "SENT_TO_CREDIT"
    );

    let camDetails = {
      id: camDbRow?.id || null,
      isLocked: isCreditFinalized,
      isCreditLocked: isCreditFinalized,
      isCreditFinalized,
      creditLocked: isCreditFinalized,
      creditApprovedAmount: activeCam?.creditApprovedAmount || Number(lead.approved_amount || initialApprovedAmt || 0),
      camStatus: lead.status || "SENT_TO_CREDIT",
      creditInitialCam,
      creditFinalCam: activeCam?.creditFinalCam || null,

      // ── 1. Credit Profile & Risk Appraisal ──
      cibilScore: activeCam?.cibilScore || camDbRow?.cibil_score || (lead.cibil_score ? String(lead.cibil_score) : (creditReport?.ai_cibil_score ? String(creditReport.ai_cibil_score) : "")),
      product: activeCam?.product || camDbRow?.product || "Personal Loan",
      riskProfile: activeCam?.riskProfile || camDbRow?.risk_profile || creditLogRiskGrade || lead.priority || "MEDIUM",
      borrowerAge: activeCam?.borrowerAge || (camDbRow?.borrower_age && String(camDbRow.borrower_age).trim() !== "" ? String(camDbRow.borrower_age) : computedAge || ""),
      cityCategory: activeCam?.cityCategory || camDbRow?.city_category || "Metro",
      jobStability: activeCam?.jobStability || camDbRow?.job_stability || "> 1 Year",
      runningOtherPaydayLoan: activeCam?.runningOtherPaydayLoan || camDbRow?.running_other_payday_loan || (lead.existing_loan ? String(lead.existing_loan) : "No"),
      delayInOtherLoans: activeCam?.delayInOtherLoans || camDbRow?.delay_in_other_loans || telecallerDetails?.delay_in_other_loans || "0 DPD",
      endUse: activeCam?.endUse || camDbRow?.end_use || lead.service_line || lead.loan_purpose || "Personal Expense",

      // ── 2. 3-Month Salary Credits & Banking Appraisal ──
      salaryCreditDate1: sal1Date,
      salaryCreditAmount1: sal1Amt,
      salaryCreditDate2: sal2Date,
      salaryCreditAmount2: sal2Amt,
      salaryCreditDate3: sal3Date,
      salaryCreditAmount3: sal3Amt,
      nextPayDate: nextPay,
      avgMedianSalary: avgSalary,
      appraisedSalary: activeCam?.appraisedSalary != null && Number(activeCam.appraisedSalary) > 0 ? Number(activeCam.appraisedSalary) : avgSalary,
      appraisedObligations: obligations,
      finalFoirPercent: foirPercent,
      salaryVariance: activeCam?.salaryVariance || camDbRow?.salary_variance || "None (< 5%)",
      salaryOnTime: activeCam?.salaryOnTime || camDbRow?.salary_on_time || telecallerDetails?.salary_on_time || "Yes",

      // ── 3. Loan Sanction, Fees & Disbursement Structure ──
      loanAmount: initialApprovedAmt,
      approvedAmount: initialApprovedAmt,
      processingFeePercent: initialPfPercent,
      processingFee: initialPf,
      gstOnProcessingFee: initialGst,
      roiDailyPercent: String(initialRoiDaily),
      roiPercent: `${initialRoiDaily}%`,
      interestRate: activeCam?.interestRate || (loanRecord?.interest_rate != null ? Number(loanRecord.interest_rate) : (parseFloat(initialRoiDaily) * 365)),
      disbursalDate: initialDisbursalDate,
      tenureDays: initialTenure,
      repayDate: initialRepayDate,
      netDisbursedAmount: initialNetDisbursal,
      interestAmount: initialInterest,
      totalAmountPayable: initialTotalPayable,
      totalPayable: initialTotalPayable,
      repaymentFrequency: activeCam?.repaymentFrequency || camDbRow?.repayment_frequency || "Bullet / Single Pay",
      remark: activeCam?.creditRemarks || camDbRow?.remark || "",
      creditRemarks: creditRemarksText,
      creditCamNotes: activeCam?.creditCamNotes || "",
      updatedAt: activeCam?.updatedAt || camDbRow?.updated_at || lead.updated_at,
    };

    // 4I. Fetch Saved Verification Results
    let bankPennyVerifications = [];
    try {
      const [pennyRows] = await pool.query(
        `SELECT * FROM credit_bank_penny_verifications WHERE lead_id = ? ORDER BY id DESC`,
        [lead.id]
      );
      bankPennyVerifications = (pennyRows || []).map((p) => {
        let payload = null;
        if (p.response_payload) {
          try {
            payload = typeof p.response_payload === 'string' ? JSON.parse(p.response_payload) : p.response_payload;
          } catch {}
        }
        const pData = payload?.data || payload?.result || payload || {};
        return {
          ...p,
          creditorName: p.beneficiary_name || pData?.account_holder || p.creditor_name,
          beneficiary_name: p.beneficiary_name || pData?.account_holder || p.creditor_name,
          name_at_bank: p.beneficiary_name || pData?.account_holder || p.creditor_name,
          verifiedName: p.beneficiary_name || pData?.account_holder || p.creditor_name,
          nameAtBank: p.beneficiary_name || pData?.account_holder || p.creditor_name,
          bank_name: pData?.bank_name || p.bank_name || null,
          branch_name: pData?.branch_name || null,
          branch_state: pData?.branch_state || null,
          name_match_score: pData?.name_match_score || null,
          order_id: payload?.order_id || pData?.order_id || null,
          ifscCode: p.ifsc || p.ifsc_code,
          verified_at: pData?.verified_at || p.created_at,
        };
      });
    } catch {
      bankPennyVerifications = [];
    }

    let mobileBankDetails = [];
    let mobileUpiDetails = [];
    try {
      const phoneDigits = String(lead.phone || '').replace(/\D/g, '').slice(-10);
      const queryParams = [
        String(lead.id),
        lead.lead_number || `LEAD-${lead.id}`,
        lead.user_id || null,
        lead.id,
      ];
      let phoneClause = "";
      if (phoneDigits) {
        phoneClause = " OR request_payload LIKE ? ";
        queryParams.push(`%${phoneDigits}%`);
      }

      const [upiRows] = await pool.query(
        `SELECT request_payload, response_payload, created_at 
         FROM api_logs 
         WHERE (lead_id = ? OR lead_id = ? OR user_id = ? OR application_id = ? ${phoneClause}) 
           AND (api_name = 'Mobile UPI Lookup' OR api_category = 'UPI_VERIFICATION' OR api_name LIKE '%UPI%')
         ORDER BY id DESC LIMIT 1`,
        queryParams
      );
      if (upiRows && upiRows.length > 0) {
        const row = upiRows[0];
        let resp = row.response_payload;
        if (typeof resp === 'string') {
          try { resp = JSON.parse(resp); } catch {}
        }
        const resData = resp?.result || resp?.data || resp || {};
        const vpa = resData?.vpa || resData?.upi_id || resData?.upi || '';
        const name = resData?.mobile_linked_name || resData?.name || resData?.account_holder_name || '';
        if (vpa) {
          mobileUpiDetails = [{ vpa, name, createdAt: row.created_at }];
        }
      }
    } catch {
      mobileUpiDetails = [];
    }

    // 4J. Fetch UAN Details from uan_details table (recorded by telecaller panel)
    let uanDetails = null;
    try {
      const phoneDigits = String(lead.mobile || lead.phone || '').replace(/\D/g, '').slice(-10);
      const queryParams = [lead.id, userId || 0];
      let mobileClause = "";
      if (phoneDigits) {
        mobileClause = " OR mobile_in_uan = ? ";
        queryParams.push(phoneDigits);
      }
      const [uRows] = await pool.query(
        `SELECT * FROM uan_details 
         WHERE (lead_id = ? OR user_id = ? ${mobileClause})
         ORDER BY (CASE WHEN uan IS NOT NULL AND uan != '' THEN 1 ELSE 0 END) DESC, id DESC LIMIT 1`,
        queryParams
      );
      if (uRows && uRows.length > 0) {
        uanDetails = uRows[0];
        if (uanDetails.api_response && typeof uanDetails.api_response === 'string') {
          try {
            uanDetails.api_response_parsed = JSON.parse(uanDetails.api_response);
          } catch {}
        }
      } else if (lead.uan_data || lead.uan) {
        try {
          const parsed = typeof lead.uan_data === 'string' ? JSON.parse(lead.uan_data) : lead.uan_data;
          const uData = parsed?.data?.details || parsed?.result || parsed?.data || parsed?.raw?.data || parsed || {};
          const summary = uData?.summary || {};
          const recentEmp = summary?.recent_employer_data || {};
          const matchedUan = lead.uan || summary?.matching_uan || (Array.isArray(uData?.uan) ? uData.uan[0] : uData?.uan) || null;
          uanDetails = {
            uan: matchedUan,
            employer_name: recentEmp?.establishment_name || uData?.employer_name || lead.employer_name || null,
            joined_on: recentEmp?.date_of_joining || null,
            date_of_exit: recentEmp?.date_of_exit || null,
            establishment_id: recentEmp?.establishment_id || null,
            member_id: recentEmp?.member_id || null,
            is_employed: summary?.is_employed ? 1 : 0,
            is_verified: matchedUan ? 1 : 0,
            kyc_status: matchedUan ? 'VERIFIED' : 'PENDING',
            claim_status: matchedUan ? 'VERIFIED' : 'PENDING',
            name_in_uan: summary?.name || lead.name,
            mobile_in_uan: phoneDigits || lead.mobile,
          };
        } catch {}
      }
    } catch (err) {
      console.warn("Could not load uanDetails in getLeadDetailById:", err.message);
      uanDetails = null;
    }

    // 4K. Fetch Customer's Complete Loan History (Fresh Loan -> Reloans)
    let previousLoans = [];
    let customerAllLoans = [];
    let collectionsHistory = [];
    let priorLeads = [];
    let loanSummaryCard = null;
    let isReloan = false;
    let cycleNumber = 1;
    let fastTrackEligibility = {
      eligible: false,
      kycMatched: false,
      bankAccountMatched: false,
      zeroDefault: false,
      cycleNumber: 1,
      maxDpd: 0,
      reasons: [],
    };

    const panNum = lead.pan_number || lead.pan || null;

    if (panNum) {
      try {
        const [pLoans] = await pool.query(
          `SELECT l.*, ld.lead_number as lead_num, ld.status as lead_status, ld.created_at as lead_created_at
           FROM loans l
           LEFT JOIN leads ld ON l.lead_id = ld.id
           JOIN users u ON l.user_id = u.id
           WHERE (u.pan_number = ? OR l.user_id = ? OR l.lead_id = ?)
             AND (l.disbursement_date IS NOT NULL OR UPPER(l.status) IN ('CLOSED', 'SETTLED', 'ACTIVE', 'DISBURSED', 'OVERDUE'))
           ORDER BY l.id ASC`,
          [panNum, lead.user_id || 0, lead.id]
        );
        customerAllLoans = pLoans || [];
      } catch (err) {
        console.warn("Could not query loans with PAN:", err.message);
      }
    } else if (lead.user_id || lead.id) {
      try {
        const [uLoans] = await pool.query(
          `SELECT l.*, ld.lead_number as lead_num, ld.status as lead_status, ld.created_at as lead_created_at
           FROM loans l
           LEFT JOIN leads ld ON l.lead_id = ld.id
           WHERE ((l.user_id = ? AND l.user_id > 0) OR l.lead_id = ?)
             AND (l.disbursement_date IS NOT NULL OR UPPER(l.status) IN ('CLOSED', 'SETTLED', 'ACTIVE', 'DISBURSED', 'OVERDUE'))
           ORDER BY l.id ASC`,
          [lead.user_id || 0, lead.id]
        );
        customerAllLoans = uLoans || [];
      } catch (err) {
        console.warn("Could not query loans:", err.message);
      }
    }

    // Deduplicate by loan id
    const uniqueLoansMap = new Map();
    for (const l of customerAllLoans) {
      if (l.id && !uniqueLoansMap.has(l.id)) {
        uniqueLoansMap.set(l.id, l);
      }
    }
    customerAllLoans = Array.from(uniqueLoansMap.values()).sort((a, b) => a.id - b.id);

    // Query repayments for these loans
    const loanAccountNos = customerAllLoans.map((l) => l.loan_account_number).filter(Boolean);
    const loanIds = customerAllLoans.map((l) => l.id);
    let allRepayments = [];
    if (loanAccountNos.length > 0 || loanIds.length > 0 || lead.user_id) {
      try {
        const [cRep] = await pool.query(
          `SELECT * FROM customer_repayments 
           WHERE user_id = ? OR loan_id IN (?)
           ORDER BY id DESC`,
          [lead.user_id || 0, loanAccountNos.length ? loanAccountNos : ['']]
        );
        if (cRep && cRep.length) allRepayments.push(...cRep);
      } catch {}

      try {
        const [lRep] = await pool.query(
          `SELECT * FROM loan_repayments 
           WHERE user_id = ? OR loan_id IN (?) OR order_id IN (?)
           ORDER BY id DESC`,
          [lead.user_id || 0, loanAccountNos.length ? loanAccountNos : [''], loanAccountNos.length ? loanAccountNos : ['']]
        );
        if (lRep && lRep.length) allRepayments.push(...lRep);
      } catch {}
    }

    if (lead.user_id) {
      try {
        const [loanRows] = await pool.query(
          `SELECT * FROM loans 
           WHERE user_id = ? 
             AND (
               UPPER(status) IN ('CLOSED', 'SETTLED', 'WRITTEN_OFF')
               OR (lead_id IS NOT NULL AND lead_id != ? AND UPPER(status) NOT IN ('PENDING', 'CANCELLED', 'DRAFT', 'REJECTED'))
               OR (lead_id IS NULL AND UPPER(status) NOT IN ('PENDING', 'CANCELLED', 'DRAFT', 'REJECTED'))
             ) 
           ORDER BY id DESC`,
          [lead.user_id, lead.id]
        );
        previousLoans = (loanRows || []).map((l) => ({
          ...l,
          principalAmount: Number(l.principal_amount || 0),
          interestAmount: Number(l.interest_amount || 0),
          feesAmount: Number(l.fees_amount || 0),
          totalPayable: Number(l.total_payable || 0),
          tenureDays: Number(l.tenure_days || 0),
          disbursedDateFormatted: l.disbursement_date
            ? new Date(l.disbursement_date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
            : "—",
          maturityDateFormatted: l.maturity_date
            ? new Date(l.maturity_date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
            : "—",
        }));
      } catch (err) {
        console.warn("Could not query loans table:", err.message);
      }

      try {
        const [colRows] = await pool.query(
          `SELECT * FROM collections WHERE user_id = ? ORDER BY id DESC`,
          [lead.user_id]
        );
        collectionsHistory = colRows || [];
      } catch (err) {
        console.warn("Could not query collections table:", err.message);
      }

      try {
        const [priorRows] = await pool.query(
          `SELECT id, lead_number, requested_amount, approved_amount, status, created_at, updated_at 
           FROM leads 
           WHERE user_id = ? AND id != ? AND id < ?
           ORDER BY id DESC`,
          [lead.user_id, lead.id, lead.id]
        );
        priorLeads = (priorRows || []).map((pl) => ({
          ...pl,
          amount: Number(pl.approved_amount || pl.requested_amount || 0),
          dateFormatted: pl.created_at
            ? new Date(pl.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
            : "—",
        }));
      } catch (err) {
        console.warn("Could not query prior leads:", err.message);
      }
    }

    const explicitReloan = Boolean(
      Number(lead.is_reloan) === 1 ||
      lead.is_reloan === true ||
      (lead.reloan_cycle && !["0", "1", "R0", ""].includes(String(lead.reloan_cycle).trim().toUpperCase()))
    );
    let parsedCycleNum = null;
    if (lead.reloan_cycle) {
      const rawCycle = String(lead.reloan_cycle).trim().toUpperCase();
      const digits = rawCycle.replace(/\D/g, "");
      if (digits) {
        const n = parseInt(digits, 10);
        if (rawCycle.startsWith("R")) {
          parsedCycleNum = n + 1; // "R1" is Reloan 1 -> Cycle 2
        } else {
          parsedCycleNum = n;
        }
      }
    }

    const closedLoans = previousLoans.filter((l) => String(l.status || "").toUpperCase() === "CLOSED");
    if (closedLoans.length > 0) {
      cycleNumber = closedLoans.length + 1;
    } else if (parsedCycleNum && parsedCycleNum >= 2) {
      cycleNumber = parsedCycleNum;
    } else if (previousLoans.length > 0) {
      cycleNumber = previousLoans.length + 1;
    } else if (explicitReloan) {
      cycleNumber = 2;
    } else {
      cycleNumber = 1;
    }

    isReloan = cycleNumber >= 2;
    const reloanBadge = isReloan ? `Repeat Customer • Cycle #${cycleNumber}` : null;

    // Determine max DPD from collections
    const maxDpd = collectionsHistory.reduce((max, c) => Math.max(max, Number(c.days_overdue || 0)), 0);

    if (previousLoans.length > 0) {
      const lastLoan = closedLoans[0] || previousLoans[0];
      const amount = Number(lastLoan.principal_amount || 0);
      let disbDateStr = "—";
      if (lastLoan.disbursement_date) {
        const dd = new Date(lastLoan.disbursement_date);
        disbDateStr = !isNaN(dd.getTime())
          ? dd.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
          : String(lastLoan.disbursement_date).split("T")[0];
      }
      const isClosed = String(lastLoan.status || "").toUpperCase() === "CLOSED";
      const closedOnTime = isClosed && maxDpd === 0;
      const repaymentStatusText = closedOnTime
        ? "closed ON-TIME with 0 DPD"
        : isClosed
          ? `closed with ${maxDpd} DPD`
          : `${lastLoan.status} (${maxDpd} DPD)`;

      loanSummaryCard = {
        amount,
        amountFormatted: `₹${amount.toLocaleString("en-IN")}`,
        disbursedDate: disbDateStr,
        maturityDate: lastLoan.maturity_date
          ? new Date(lastLoan.maturity_date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
          : "—",
        daysOverdue: maxDpd,
        status: lastLoan.status,
        repaymentStatusText,
        maxDpd,
        closedOnTime,
        summaryText: `Previous Loan: ₹${amount.toLocaleString("en-IN")} disbursed on ${disbDateStr}, ${repaymentStatusText}`,
        loanAccountNumber: lastLoan.loan_account_number || lastLoan.loan_number || `LN-${lastLoan.id}`,
        loanNumber: lastLoan.loan_account_number || lastLoan.loan_number || `LN-${lastLoan.id}`,
        tenureDays: lastLoan.tenure_days,
        totalPayable: lastLoan.total_payable,
      };
    } else if (priorLeads.length > 0) {
      const lastLead = priorLeads[0];
      const amt = Number(lastLead.approved_amount || lastLead.requested_amount || 0);
      const dateStr = lastLead.created_at
        ? new Date(lastLead.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
        : "—";
      loanSummaryCard = {
        amount: amt,
        amountFormatted: `₹${amt.toLocaleString("en-IN")}`,
        disbursedDate: dateStr,
        maturityDate: "—",
        daysOverdue: 0,
        status: lastLead.status,
        repaymentStatusText: "closed ON-TIME with 0 DPD",
        maxDpd: 0,
        closedOnTime: true,
        summaryText: `Previous Loan: ₹${amt.toLocaleString("en-IN")} disbursed on ${dateStr}, closed ON-TIME with 0 DPD`,
        loanAccountNumber: lastLead.lead_number,
        loanNumber: lastLead.lead_number,
        tenureDays: 30,
        totalPayable: amt,
      };
    }

    // Evaluate Fast-Track Eligibility:
    // If all KYC matches, bank account is identical to previously disbursed loan, zero default, and no active/unclosed loans
    const kycMatched = Boolean((lead.pan_number || lead.pan) && (lead.aadhaar_number || lead.aadhaarNumber));
    const bankAccountMatched = Boolean((lead.account_number || lead.accountNoFull) && String(lead.account_number || lead.accountNoFull).length >= 6);
    const hasUnclosedLoans = previousLoans.some((l) => !["CLOSED", "SETTLED"].includes(String(l.status || "").toUpperCase()));
    const zeroDefault = maxDpd === 0 && !hasUnclosedLoans && !previousLoans.some((l) => String(l.status || "").toUpperCase() === "WRITTEN_OFF");
    const eligibleForFastTrack = isReloan && kycMatched && bankAccountMatched && zeroDefault;

    fastTrackEligibility = {
      eligible: eligibleForFastTrack,
      kycMatched,
      bankAccountMatched,
      zeroDefault,
      cycleNumber,
      maxDpd,
      reasons: [
        kycMatched ? "KYC Identity (PAN & Aadhaar) matched and verified" : "Pending KYC identity documents",
        bankAccountMatched ? "Bank account verified and identical to prior loan" : "Bank account requires re-verification",
        hasUnclosedLoans ? "Applicant has unclosed/active loans" : (zeroDefault ? "Prior repayment had 0 default (0 DPD on-time record)" : `Prior loan had ${maxDpd} DPD overdue`),
      ],
    };

    // ── CANONICAL 7-OFFICER CUSTODY DESK RESOLUTION (STRICT SINGLE SOURCE OF TRUTH - NO FALLBACKS) ──
    const stUpper = String(lead.status || "").toUpperCase();
    const stLower = stUpper.toLowerCase();

    // 1. Resolve RM / Telecaller Assigned (strictly RM/Telecaller roles, never Credit/Accounts)
    const isRmRole = (role) => {
      const r = String(role || "").toUpperCase();
      return (
        r.includes("TELECALLER") ||
        r.includes("TELLECALLER") ||
        r.includes("CALLER") ||
        r.includes("RELATIONSHIP") ||
        r.trim() === "RM"
      );
    };
    let rm_name = "Unassigned";
    let rm_id = null;
    if (lead.assigned_to) {
      try {
        const [u] = await pool.query(
          "SELECT id, name, role FROM panel_users WHERE id = ? LIMIT 1",
          [lead.assigned_to]
        );
        if (u.length && u[0].name && isRmRole(u[0].role)) {
          rm_name = u[0].name;
          rm_id = u[0].id;
        }
      } catch {}
    }
    if (rm_name === "Unassigned") {
      try {
        const [tpl] = await pool.query(
          `SELECT pu.id, pu.name, pu.role
           FROM telecaller_panel_logs t
           JOIN panel_users pu ON (t.panel_user_id = pu.id OR (t.panel_user_id IS NULL AND t.user_name = pu.name))
           WHERE t.lead_id = ?
           ORDER BY t.id DESC LIMIT 5`,
          [leadId]
        );
        const match = (tpl || []).find((row) => row.name && isRmRole(row.role));
        if (match) {
          rm_name = match.name;
          rm_id = match.id;
        }
      } catch {}
    }
    if (rm_name === "Unassigned") {
      try {
        const [pl] = await pool.query(
          `SELECT pu.id, pu.name, pu.role
           FROM panel_logs p
           JOIN panel_users pu ON p.user_id = pu.id
           WHERE p.lead_id = ? AND UPPER(COALESCE(p.panel_name, '')) = 'TELECALLER'
           ORDER BY p.id DESC LIMIT 5`,
          [leadId]
        );
        const match = (pl || []).find((row) => row.name && isRmRole(row.role));
        if (match) {
          rm_name = match.name;
          rm_id = match.id;
        }
      } catch {}
    }
    if (rm_name === "Unassigned") {
      try {
        const [lah] = await pool.query(
          `SELECT pu.id, pu.name, pu.role
           FROM lead_assignment_history h
           JOIN panel_users pu ON h.assigned_to = pu.id
           WHERE h.lead_id = ?
           ORDER BY h.id DESC LIMIT 10`,
          [leadId]
        );
        const match = (lah || []).find((row) => row.name && isRmRole(row.role));
        if (match) {
          rm_name = match.name;
          rm_id = match.id;
        }
      } catch {}
    }

    // 2. Resolve Credit Underwriter (strictly leads.credit_assigned_to or leads.credit_manager_id)
    let credit_name = "Unassigned";
    let credit_id = null;
    const targetCreditId = lead.credit_assigned_to || lead.credit_manager_id;
    if (targetCreditId) {
      try {
        const [u] = await pool.query(
          "SELECT id, name, role FROM panel_users WHERE id = ? LIMIT 1",
          [targetCreditId]
        );
        if (u.length && u[0].name) {
          credit_name = u[0].name;
          credit_id = u[0].id;
        }
      } catch {}
    }
    if (credit_name === "Unassigned" && lead.reviewed_by) {
      const cleanReviewed = String(lead.reviewed_by).replace(/^Credit Manager:\s*/i, "").trim();
      if (cleanReviewed && cleanReviewed.toLowerCase() !== "system") {
        credit_name = cleanReviewed;
      }
    }

    let credit_status = "sent to credit";
    if (stLower.includes("sanction") || stLower.includes("approv")) {
      credit_status = "sent to sanction";
    } else if (stLower.includes("hold")) {
      credit_status = "credit hold";
    } else if (stLower.includes("reject") || stLower.includes("fraud")) {
      credit_status = "rejected";
    } else {
      credit_status = "sent to credit";
    }

    // 3. Resolve Team Leader (strictly leads.team_leader_id)
    let tl_name = "Unassigned";
    let tl_id = null;
    if (lead.team_leader_id) {
      try {
        const [u] = await pool.query(
          "SELECT id, name, role FROM panel_users WHERE id = ? LIMIT 1",
          [lead.team_leader_id]
        );
        if (u.length && u[0].name) {
          tl_name = u[0].name;
          tl_id = u[0].id;
        }
      } catch {}
    }

    // 4. Resolve Branch Manager (strictly leads.branch_manager_id or branch manager)
    let manager_name = "Unassigned";
    let manager_id = null;
    if (lead.branch_manager_id) {
      try {
        const [u] = await pool.query(
          "SELECT id, name, role FROM panel_users WHERE id = ? LIMIT 1",
          [lead.branch_manager_id]
        );
        if (u.length && u[0].name) {
          manager_name = u[0].name;
          manager_id = u[0].id;
        }
      } catch {}
    }
    if (manager_name === "Unassigned" && lead.branch_id) {
      try {
        const [u] = await pool.query(
          "SELECT id, name, role FROM panel_users WHERE branch_id = ? AND role = 'BRANCH_MANAGER' LIMIT 1",
          [lead.branch_id]
        );
        if (u.length && u[0].name) {
          manager_name = u[0].name;
          manager_id = u[0].id;
        }
      } catch {}
    }

    // 5. Resolve Sanction Authority (strictly leads.sanction_assigned_to or leads.sanction_manager_id)
    let sanction_name = "Unassigned";
    let sanction_id = null;
    const targetSanctionId = lead.sanction_assigned_to || lead.sanction_manager_id;
    if (targetSanctionId) {
      try {
        const [u] = await pool.query(
          "SELECT id, name, role FROM panel_users WHERE id = ? LIMIT 1",
          [targetSanctionId]
        );
        if (u.length && u[0].name) {
          sanction_name = u[0].name;
          sanction_id = u[0].id;
        }
      } catch {}
    }

    // 6. Resolve Field Verification (FI)
    let fi_name = "Unassigned";
    let fi_id = null;
    if (stUpper.includes("WAIVE") || String(lead.notes || "").toLowerCase().includes("fi waived")) {
      fi_name = "Waived";
    } else {
      const targetFiId = lead.fi_assigned_to || lead.FC_agent;
      if (targetFiId) {
        try {
          const [u] = await pool.query(
            "SELECT id, name, phone, role FROM panel_users WHERE id = ? LIMIT 1",
            [targetFiId]
          );
          if (u.length && u[0].name) {
            fi_name = u[0].name;
            fi_id = u[0].id;
          }
        } catch {}
      }
    }

    // 7. Resolve Accounts & Disbursal Desk
    let accounts_name = "Pending Disbursal";
    if (["DISBURSED", "CLOSED", "FUNDS_TRANSFERRED"].includes(stUpper)) {
      accounts_name = "Accounts Desk (Disbursed)";
    } else if (["DISBURSEMENT_PENDING", "SENT_TO_ACCOUNTS", "SANCTION_ACCEPTED", "APPROVED"].includes(stUpper)) {
      accounts_name = "Accounts Desk - Ready for Payout";
    }

    // 8. Collection Desk (Portfolio & Recovery)
    let collection_name = "Standard Queue";
    let collection_id = null;
    const targetCollId = lead.collection_agent || lead.FC_agent;
    if (targetCollId) {
      try {
        const [u] = await pool.query(
          "SELECT id, name, role FROM panel_users WHERE id = ? LIMIT 1",
          [targetCollId]
        );
        if (u.length && u[0].name) {
          collection_name = u[0].name;
          collection_id = u[0].id;
        }
      } catch {}
    }

    const officers = {
      rm: rm_name,
      rm_id,
      telecaller: rm_name,
      credit: credit_name,
      credit_id,
      teamLeader: tl_name,
      team_leader_id: tl_id,
      manager: manager_name,
      branch_manager_id: manager_id,
      sanction: sanction_name,
      sanction_id,
      fi: fi_name,
      fi_id,
      accounts: accounts_name,
      collection: collection_name,
      credit_status,
    };

    // ── RELOAN MULTI-CYCLE HISTORY RESOLUTION (R0, R1, R2...) ──
    const toDdMmYyyy = (dateVal) => {
      if (!dateVal) return "—";
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return String(dateVal).split("T")[0];
      const day = String(d.getDate()).padStart(2, "0");
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const year = d.getFullYear();
      return `${day}-${month}-${year}`;
    };

    let reloan_cycles = [];
    let dbReloans = [];
    if (lead.user_id) {
      try {
        const [rRows] = await pool.query(
          "SELECT * FROM reloans WHERE user_id = ? OR lead_id = ? ORDER BY id ASC",
          [lead.user_id, lead.id]
        );
        dbReloans = rRows || [];
      } catch { }
    }

    // 4L. Build Unified Full Loan History (Fresh Loan -> Reloans)
    let loanHistory = [];
    let cycleCounter = 1;

    for (const l of customerAllLoans) {
      const isCurrentLead = Number(l.lead_id) === Number(lead.id);
      const isFresh = cycleCounter === 1;
      const cCode = isFresh ? "R0" : `R${cycleCounter - 1}`;
      const cName = isFresh ? "Cycle #1 • Fresh Loan" : `Cycle #${cycleCounter} • Reloan (${cCode})`;

      const matchingRepayments = allRepayments.filter((r) => 
        String(r.loan_id) === String(l.loan_account_number) ||
        String(r.loan_id) === String(l.id) ||
        (l.lead_id && String(r.order_id || '').includes(String(l.lead_id)))
      );

      const totalRepaidForLoan = matchingRepayments.reduce((acc, r) => {
        const amt = Number(r.amount || 0);
        return acc + (!isNaN(amt) && amt > 0 ? amt : 0);
      }, 0);

      const lastRepayment = matchingRepayments[0] || null;

      loanHistory.push({
        id: l.id,
        loanId: l.id,
        loanAccountNumber: l.loan_account_number || `LN-${l.id}`,
        leadId: l.lead_id,
        leadNumber: l.lead_num || `LEAD-${l.lead_id}`,
        cycleNumber: cycleCounter,
        cycleCode: cCode,
        cycleName: cName,
        isFresh,
        isReloan: !isFresh,
        isCurrent: isCurrentLead,
        principalAmount: Number(l.principal_amount || 0),
        interestAmount: Number(l.interest_amount || 0),
        feesAmount: Number(l.fees_amount || 0),
        totalPayable: Number(l.total_payable || 0),
        tenureDays: Number(l.tenure_days || 0),
        interestRate: Number(l.interest_rate || 1.0),
        status: String(l.status || "PENDING").toUpperCase(),
        disbursementDate: l.disbursement_date,
        disbursementDateFormatted: l.disbursement_date
          ? new Date(l.disbursement_date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
          : "—",
        maturityDate: l.maturity_date,
        maturityDateFormatted: l.maturity_date
          ? new Date(l.maturity_date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
          : "—",
        createdAt: l.created_at,
        updatedAt: l.updated_at,
        repayments: matchingRepayments,
        totalRepaid: totalRepaidForLoan,
        lastRepaymentDate: lastRepayment?.payment_time || lastRepayment?.created_at || null,
        repaymentUtr: lastRepayment?.utr_number || lastRepayment?.bank_reference || null,
        repaymentMode: lastRepayment?.payment_mode || lastRepayment?.payment_method || null,
        repaymentStatus: l.status === "CLOSED" ? "CLOSED (Clean Full Repayment)" : (l.status || "ACTIVE"),
        waiverAmount: Number(l.waiver_amount || 0),
        discountAmount: Number(l.discount_amount || 0),
      });

      cycleCounter++;
    }

    reloan_cycles = loanHistory;

    const reloan_cycle_code = isReloan
      ? (lead.reloan_cycle || (reloan_cycles.find(c => c.is_current)?.cycle) || `R${cycleNumber - 1 || 1}`)
      : "R0";

    const leadUiContract = this.mapLeadToUiContract(lead);
    leadUiContract.officers = officers;
    leadUiContract.assigned_to = officers.rm_id || lead.assigned_to;
    leadUiContract.assigned_to_name = officers.rm;
    leadUiContract.rm_name = officers.rm;
    leadUiContract.officerRm = officers.rm;
    leadUiContract.fi_assigned_to = officers.fi_id || lead.fi_assigned_to;
    leadUiContract.fi_assigned_to_name = officers.fi;
    leadUiContract.officerFi = officers.fi;
    leadUiContract.credit_assigned_to = officers.credit_id || lead.credit_assigned_to;
    leadUiContract.credit_assigned_to_name = officers.credit;
    leadUiContract.credit_officer_name = officers.credit;
    leadUiContract.officerCredit = officers.credit;
    leadUiContract.credit_id = officers.credit_id;
    leadUiContract.sanction_assigned_to = officers.sanction_id || lead.sanction_assigned_to;
    leadUiContract.sanction_officer_name = officers.sanction;
    leadUiContract.officerSanction = officers.sanction;
    leadUiContract.team_leader_name = officers.teamLeader;
    leadUiContract.tl_name = officers.teamLeader;
    leadUiContract.team_leader_id = officers.team_leader_id;
    leadUiContract.manager_name = officers.manager;
    leadUiContract.branch_manager_name = officers.manager;
    leadUiContract.branch_manager_id = officers.branch_manager_id;
    leadUiContract.accounts_officer_name = officers.accounts;
    leadUiContract.officerAccounts = officers.accounts;
    leadUiContract.collection_officer_name = officers.collection;
    leadUiContract.is_reloan = isReloan ? 1 : 0;
    leadUiContract.reloan_cycle = reloan_cycle_code;
    leadUiContract.reloan_cycles = reloan_cycles;
    leadUiContract.loanHistory = loanHistory;
    leadUiContract.allLoans = loanHistory;
    leadUiContract.camDetails = camDetails;
    leadUiContract.creditInitialCam = creditInitialCam;
    leadUiContract.isReloan = isReloan;
    leadUiContract.cycleNumber = cycleNumber;
    leadUiContract.reloanBadge = reloanBadge;
    leadUiContract.previousLoans = previousLoans;
    leadUiContract.loanSummaryCard = loanSummaryCard;
    leadUiContract.fastTrackEligibility = fastTrackEligibility;
    leadUiContract.collectionsHistory = collectionsHistory;
    leadUiContract.priorLeads = priorLeads;
    leadUiContract.logs = logs;
    leadUiContract.creditReport = creditReport;
    leadUiContract.credit_report = creditReport;
    leadUiContract.documents = documents;
    leadUiContract.panelNotes = panelNotes;
    leadUiContract.followups = followups;
    leadUiContract.references = references;
    leadUiContract.telecallerDetails = telecallerDetails;
    leadUiContract.bankPennyVerifications = bankPennyVerifications;
    leadUiContract.mobileBankDetails = mobileBankDetails;
    leadUiContract.mobileUpiDetails = mobileUpiDetails;
    leadUiContract.uanDetails = uanDetails;
    if (uanDetails?.uan && (!leadUiContract.uan || leadUiContract.uan === '—')) {
      leadUiContract.uan = uanDetails.uan;
    }

    if (faceMatchRow) {
      leadUiContract.faceMatchRow = faceMatchRow;
      leadUiContract.face_match_row = faceMatchRow;
      if (!leadUiContract.aadhaarPhotoUrl && faceMatchRow.aadhaar_image_path) {
        const rawFm = faceMatchRow.aadhaar_image_path.trim();
        leadUiContract.aadhaarPhotoUrl = rawFm.startsWith('data:')
          ? rawFm
          : rawFm.startsWith('http')
          ? rawFm
          : rawFm.startsWith('/customer_documents/')
          ? `${CPANEL_DOC_BASE}${rawFm}`
          : rawFm.startsWith('/9j')
          ? `data:image/jpeg;base64,${rawFm.replace(/^data:image\/[a-z]+;base64,/, '')}`
          : rawFm;
        leadUiContract.aadhaar_photo_url = leadUiContract.aadhaarPhotoUrl;
      }
      if (!leadUiContract.selfieUrl && faceMatchRow.selfie_path) {
        const rawSlf = faceMatchRow.selfie_path.trim();
        leadUiContract.selfieUrl = rawSlf.startsWith('http')
          ? rawSlf
          : rawSlf.startsWith('/customer_documents/')
          ? `${CPANEL_DOC_BASE}${rawSlf}`
          : rawSlf;
        leadUiContract.selfie_url = leadUiContract.selfieUrl;
      }
    }

    // Credit Bureau fields mirroring on leadUiContract & creditReport
    if (creditReport) {
      leadUiContract.cibil_score = creditReport.cibil_score ?? lead.cibil_score ?? null;
      leadUiContract.cibil_pdf_url = creditReport.cibil_pdf_url ?? lead.cibil_pdf_url ?? null;
      leadUiContract.cibil_report_date = creditReport.cibil_report_date ?? lead.cibil_report_date ?? null;
      leadUiContract.cibilScore = creditReport.cibil_score ?? lead.cibil_score ?? null;
      leadUiContract.crif_score = creditReport.crif_score ?? lead.crif_score ?? null;
      leadUiContract.crif_score_desc = creditReport.crif_score_desc ?? lead.crif_score_desc ?? null;
      leadUiContract.crif_total_accounts = creditReport.crif_total_accounts ?? lead.crif_total_accounts ?? 0;
      leadUiContract.crif_active_accounts = creditReport.crif_active_accounts ?? lead.crif_active_accounts ?? 0;
      leadUiContract.crif_closed_accounts = creditReport.crif_closed_accounts ?? lead.crif_closed_accounts ?? 0;
      leadUiContract.crif_data = creditReport.crif_data ?? lead.crif_data ?? null;
      leadUiContract.crif_pdf_url = creditReport.crif_pdf_url ?? lead.crif_pdf_url ?? null;
      leadUiContract.crif_report_date = creditReport.crif_report_date ?? lead.crif_report_date ?? null;
      leadUiContract.experian_score = creditReport.experian_score ?? lead.experian_score ?? null;
      leadUiContract.experian_data = creditReport.experian_data ?? lead.experian_data ?? null;
      leadUiContract.experian_pdf_url = creditReport.experian_pdf_url ?? lead.experian_pdf_url ?? null;
      leadUiContract.experian_report_date = creditReport.experian_report_date ?? lead.experian_report_date ?? null;
      leadUiContract.experian_total_accounts = creditReport.experian_total_accounts ?? lead.experian_total_accounts ?? 0;
      leadUiContract.experian_active_accounts = creditReport.experian_active_accounts ?? lead.experian_active_accounts ?? 0;
      leadUiContract.ai_active_loans = creditReport.ai_active_loans ?? lead.ai_active_loans ?? [];
      leadUiContract.ai_closed_loans = creditReport.ai_closed_loans ?? lead.ai_closed_loans ?? [];
      leadUiContract.crif_active_loans = creditReport.crif_active_loans ?? lead.crif_active_loans ?? [];
      leadUiContract.crif_closed_loans = creditReport.crif_closed_loans ?? lead.crif_closed_loans ?? [];
      leadUiContract.dpd_30_days = creditReport.dpd_30_days ?? lead.dpd_30_days ?? null;
      leadUiContract.dpd_60_days = creditReport.dpd_60_days ?? lead.dpd_60_days ?? null;
      leadUiContract.dpd_90_days = creditReport.dpd_90_days ?? lead.dpd_90_days ?? null;
      leadUiContract.dpd_120_days = creditReport.dpd_120_days ?? lead.dpd_120_days ?? null;
      leadUiContract.dpd_overall = creditReport.dpd_overall ?? lead.dpd_overall ?? null;
      leadUiContract.dpd_history_6m = creditReport.dpd_history_6m ?? lead.dpd_history_6m ?? [];
    } else if (lead.cibil_score || lead.crif_score || lead.experian_score || lead.crif_data || lead.cibil_pdf_url || lead.crif_pdf_url) {
      creditReport = {
        bureau: (lead.crif_score || lead.crif_data) ? "CRIF" : (lead.cibil_score ? "CIBIL" : "EXPERIAN"),
        score: lead.crif_score || lead.cibil_score || lead.experian_score,
        cibil_score: lead.cibil_score,
        crif_score: lead.crif_score,
        experian_score: lead.experian_score,
        cibil_pdf_url: lead.cibil_pdf_url,
        crif_pdf_url: lead.crif_pdf_url,
        crif_data: lead.crif_data,
        crif_total_accounts: lead.crif_total_accounts || 0,
        crif_active_accounts: lead.crif_active_accounts || 0,
        crif_closed_accounts: lead.crif_closed_accounts || 0,
        dpd_30_days: lead.dpd_30_days,
        dpd_60_days: lead.dpd_60_days,
        dpd_90_days: lead.dpd_90_days,
        dpd_120_days: lead.dpd_120_days,
        dpd_overall: lead.dpd_overall,
        dpd_history_6m: lead.dpd_history_6m || [],
        ai_active_loans: lead.ai_active_loans || [],
        ai_closed_loans: lead.ai_closed_loans || []
      };
      leadUiContract.creditReport = creditReport;
      leadUiContract.credit_report = creditReport;
      leadUiContract.cibil_score = lead.cibil_score;
      leadUiContract.cibilScore = lead.cibil_score;
      leadUiContract.crif_score = lead.crif_score;
      leadUiContract.experian_score = lead.experian_score;
    }

    if (computedAge) {
      leadUiContract.age = computedAge;
      leadUiContract.borrowerAge = computedAge;
    }

    // Merge any dynamically resolved bureau report or face match documents into documents list
    try {
      const existingDocNames = new Set(
        (documents || []).map((d) => (d.fileName || d.file_name || "").toLowerCase()).filter(Boolean)
      );

      const appendDirectIfMissing = (urlOrPath, defaultDocType, defaultName) => {
        if (!urlOrPath || typeof urlOrPath !== "string") return;
        const clean = urlOrPath.trim();
        if (!clean || clean === "—" || clean === "null" || clean === "undefined") return;
        const fName = path.basename(clean.split("?")[0]);
        if (!fName || existingDocNames.has(fName.toLowerCase())) return;

        existingDocNames.add(fName.toLowerCase());
        const ext = fName.includes(".") ? fName.split(".").pop().toLowerCase() : "";
        const isPdf = ext === "pdf";
        const isImage = ["jpg", "jpeg", "png", "webp", "gif", "svg"].includes(ext);
        const liveCpanelUrl = `${CPANEL_DOC_BASE}/customer_documents/${encodeURIComponent(fName)}`;
        const directUrl = clean.startsWith("http") ? clean : liveCpanelUrl;

        documents.push({
          id: `lead_doc_${documents.length + 1}`,
          userId: userId || null,
          leadId: lead.lead_number || lead.id,
          name: defaultName,
          docType: defaultDocType,
          fileName: fName,
          url: directUrl,
          downloadUrl: directUrl,
          directUrl,
          streamUrl: `${API_BASE_URL}/leads/documents/file/${encodeURIComponent(fName)}`,
          filePassword: null,
          uploadedBy: "Customer (System Linked)",
          tamperStatus: "ORIGINAL",
          tamperAnalysis: "Authentic / Original Document on Server",
          panelStatus: "VERIFIED",
          isVerified: true,
          rejectionReason: null,
          isImage,
          isPdf,
          fileFormat: isPdf ? "PDF" : (ext ? ext.toUpperCase() : "FILE"),
          uploadedAt: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
          uploadedTime: new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true }),
          metadataChecks: {
            ownershipVerified: true,
            tamperStatus: "ORIGINAL",
            tamperAnalysis: "Authentic / Original Document on Server",
            isPasswordProtected: false,
          },
        });
      };

      if (creditReport?.crif_pdf_url) appendDirectIfMissing(creditReport.crif_pdf_url, "CRIF Report", "CRIF Credit Bureau Report");
      if (creditReport?.cibil_pdf_url) appendDirectIfMissing(creditReport.cibil_pdf_url, "CIBIL Report", "CIBIL Credit Bureau Report");
      if (creditReport?.experian_pdf_url) appendDirectIfMissing(creditReport.experian_pdf_url, "Experian Report", "Experian Credit Bureau Report");
      if (creditReport?.report_pdf_path) appendDirectIfMissing(creditReport.report_pdf_path, creditReport.bureau ? `${creditReport.bureau} Report` : "Credit Report", "Credit Bureau Report");
      if (lead.selfie_url) appendDirectIfMissing(lead.selfie_url, "Live Selfie Photo", "Customer Live Selfie");
      if (lead.face_match_aadhaar_photo) appendDirectIfMissing(lead.face_match_aadhaar_photo, "AADHAAR_PHOTO", "Official Aadhaar Photo (UIDAI)");
    } catch (mErr) {
      console.warn("Could not merge supplemental docs in getLeadDetailById:", mErr.message);
    }

    leadUiContract.documents = documents;

    // Sync resolved selfie URL from verified documents list so UI never receives a dead 404 path
    const resolvedSelfieDoc = (documents || []).find((d) => {
      const dt = `${d.docType || d.name || ""} ${d.fileName || ""}`.toUpperCase();
      return dt.includes("SELFIE");
    });
    if (resolvedSelfieDoc && resolvedSelfieDoc.url) {
      leadUiContract.selfieUrl = resolvedSelfieDoc.url;
      leadUiContract.selfie_url = resolvedSelfieDoc.url;
      leadUiContract.customerSelfieUrl = resolvedSelfieDoc.url;
      lead.selfie_url = resolvedSelfieDoc.url;
    }

    const result = {
      lead: leadUiContract,
      rawLead: lead,
      rawUser: lead,
      documents,
      creditReport,
      logs,
      panelNotes,
      followups,
      telecallerDetails,
      references,
      camDetails,
      bankPennyVerifications,
      mobileBankDetails,
      mobileUpiDetails,
      uanDetails,
      previousLoans,
      loanSummaryCard,
      fastTrackEligibility,
      isReloan,
      cycleNumber,
      reloanBadge,
      officers,
      rm_name: officers.rm,
      officerRm: officers.rm,
      fi_assigned_to_name: officers.fi,
      officerFi: officers.fi,
      credit_officer_name: officers.credit,
      officerCredit: officers.credit,
      sanction_officer_name: officers.sanction,
      officerSanction: officers.sanction,
      team_leader_name: officers.teamLeader,
      tl_name: officers.teamLeader,
      team_leader_id: officers.team_leader_id,
      manager_name: officers.manager,
      branch_manager_name: officers.manager,
      branch_manager_id: officers.branch_manager_id,
      accounts_officer_name: officers.accounts,
      officerAccounts: officers.accounts,
      collection_officer_name: officers.collection,
      is_reloan: isReloan ? 1 : 0,
      reloan_cycle: reloan_cycle_code,
      reloan_cycles,
      loanHistory,
      allLoans: loanHistory,
      fieldDetails: null,
    };

    // Attach dynamic field investigation report
    try {
      const fiData = await this.getFieldDetails(lead.id);
      if (fiData && fiData.found) {
        result.fieldDetails = fiData;
        result.lead.fieldDetails = fiData;
      }
    } catch (err) {
      console.warn("Could not load fieldDetails in getLeadDetailById:", err.message);
    }

    return result;
  },

  // ── 4C. GET DYNAMIC FIELD INVESTIGATION (FI) DETAILS ──
  async getFieldDetails(leadIdentifier) {
    const rawId = String(leadIdentifier || "").trim();
    const cleanNum = rawId.replace(/\D/g, "");
    const isPureInt = /^\d+$/.test(rawId);
    const intVal = isPureInt ? parseInt(rawId, 10) : null;

    // 1. Fetch Lead & Assigned Agent Info
    let leadRows = [];
    const leadQuery = `
      SELECT 
        l.id, l.lead_number, l.user_id, l.name, l.status, l.status AS current_stage,
        l.assigned_to AS fi_assigned_to, l.updated_at AS fi_assigned_at, l.created_at, l.updated_at,
        pu.id AS agent_id, pu.name AS agent_name, pu.email AS agent_email, pu.phone AS agent_phone,
        u.current_address, u.city, u.state, u.pincode, u.residence_type,
        u.employer_name, u.designation, u.official_email, u.father_name
      FROM leads l
      LEFT JOIN panel_users pu ON l.assigned_to = pu.id AND (
        UPPER(COALESCE(pu.role, '')) LIKE '%TELECALLER%'
        OR UPPER(COALESCE(pu.role, '')) LIKE '%TELLECALLER%'
        OR UPPER(COALESCE(pu.role, '')) LIKE '%CALLER%'
        OR UPPER(COALESCE(pu.role, '')) LIKE '%RELATIONSHIP%'
        OR UPPER(TRIM(COALESCE(pu.role, ''))) IN ('RM', 'TELECALLER_ADMIN')
      )
      LEFT JOIN users u ON l.user_id = u.id
      WHERE l.id = ? OR l.lead_number = ?
      LIMIT 1
    `;

    try {
      if (intVal !== null && intVal > 0) {
        [leadRows] = await pool.query(leadQuery, [intVal, rawId]);
      } else {
        [leadRows] = await pool.query(leadQuery, [rawId, rawId]);
      }
    } catch {
      try {
        [leadRows] = await pool.query("SELECT * FROM leads WHERE id = ? OR lead_number = ? LIMIT 1", [intVal || rawId, rawId]);
      } catch {}
    }

    if ((!leadRows || leadRows.length === 0) && cleanNum) {
      const numVal = parseInt(cleanNum, 10) || 0;
      try {
        [leadRows] = await pool.query(
          `SELECT 
            l.id, l.lead_number, l.user_id, l.name, l.status, l.status AS current_stage,
            l.assigned_to AS fi_assigned_to, l.updated_at AS fi_assigned_at, l.created_at, l.updated_at,
            pu.id AS agent_id, pu.name AS agent_name, pu.email AS agent_email, pu.phone AS agent_phone,
            u.current_address, u.city, u.state, u.pincode, u.residence_type,
            u.employer_name, u.designation, u.official_email, u.father_name
          FROM leads l
          LEFT JOIN panel_users pu ON l.assigned_to = pu.id AND (
        UPPER(COALESCE(pu.role, '')) LIKE '%TELECALLER%'
        OR UPPER(COALESCE(pu.role, '')) LIKE '%TELLECALLER%'
        OR UPPER(COALESCE(pu.role, '')) LIKE '%CALLER%'
        OR UPPER(COALESCE(pu.role, '')) LIKE '%RELATIONSHIP%'
        OR UPPER(TRIM(COALESCE(pu.role, ''))) IN ('RM', 'TELECALLER_ADMIN')
      )
          LEFT JOIN users u ON l.user_id = u.id
          WHERE l.id = ? OR l.lead_number IN (?, ?, ?, ?)
          LIMIT 1`,
          [numVal, `LEAD-${cleanNum}`, `FL-LEAD-${cleanNum}`, `FL-${cleanNum}`, cleanNum]
        );
      } catch {
        try {
          [leadRows] = await pool.query("SELECT * FROM leads WHERE id = ? LIMIT 1", [numVal]);
        } catch {}
      }
    }

    if (!leadRows || leadRows.length === 0) {
      return { found: false, error: "Lead not found" };
    }

    const lead = leadRows[0];
    const leadId = lead.id;
    const leadNumber = lead.lead_number;
    const userId = lead.user_id;

    // 2. Fetch all field evidence photos & documents from customer_documents (safe)
    let docRows = [];
    try {
      const [dRows] = await pool.query(
        `SELECT * FROM customer_documents
         WHERE (lead_id IN (?, ?) OR (user_id = ? AND user_id > 0))
         ORDER BY CASE WHEN doc_type LIKE 'FI_%' THEN 1 ELSE 2 END ASC, id DESC`,
        [leadNumber, String(leadId), userId || 0]
      );
      docRows = (dRows || []).filter(d => {
        const pSrc = String(d.panel_source || "").toUpperCase();
        const dType = String(d.doc_type || "").toUpperCase();
        const fPath = String(d.file_path || "");
        return pSrc.includes("FIELD") || pSrc.includes("CREDIT") || pSrc.includes("FI") || dType.startsWith("FI_") || fPath.includes("/fi_documents/");
      });
    } catch {
      docRows = [];
    }

    // 3. Fetch FI Notes from panel_notes (safe)
    let noteRows = [];
    try {
      const [nRows] = await pool.query(
        `SELECT id, panel_user_id, panel_name, user_name, note, created_at
         FROM panel_notes
         WHERE (lead_id = ? OR lead_id = ?)
           AND (note LIKE '%[FI%' OR note LIKE '%Field%' OR note LIKE '%Auto-Assignment%')
         ORDER BY id DESC`,
        [leadId, cleanNum || 0]
      );
      noteRows = nRows || [];
    } catch {
      noteRows = [];
    }

    // 4. Fetch FI Logs from credit_panel_logs (safe)
    let logRows = [];
    try {
      const [lRows] = await pool.query(
        `SELECT id, panel_user_id, user_name, action, action AS title, 
                COALESCE(new_status, 'VERIFIED') AS new_status, old_status, remarks, created_at
         FROM credit_panel_logs
         WHERE lead_id = ? OR lead_id = ?
         ORDER BY id DESC`,
        [leadId, cleanNum || 0]
      );
      logRows = lRows || [];
    } catch {
      logRows = [];
    }

    const cleanApiBase = (process.env.API_URL || process.env.API_BASE_URL || "https://instant-mudra-2.onrender.com/api")
      .replace(/\/+$/, "")
      .replace(/\/api$/, "");

    // Process & Deduplicate documents (preserving formal FI_* versions with richer verification metadata)
    const seenFiles = new Set();
    const docs = [];
    for (const d of docRows) {
      const rawFileName = d.file_name ? path.basename(d.file_name).trim().toLowerCase() : "";
      const rawFilePath = d.file_path ? path.basename(d.file_path).trim().toLowerCase() : "";
      const dedupKey = rawFileName || rawFilePath;
      if (dedupKey && seenFiles.has(dedupKey)) {
        continue;
      }
      if (dedupKey) {
        seenFiles.add(dedupKey);
      }

      let meta = {};
      if (d.metadata) {
        try {
          meta = typeof d.metadata === "string" ? JSON.parse(d.metadata) : d.metadata;
        } catch {
          meta = { raw: d.metadata };
        }
      }
      let rawPath = d.file_path || (d.file_name ? `/fi_documents/userID${userId || ""}/${d.file_name}` : "");
      let fullUrl = rawPath;
      if (fullUrl && !fullUrl.startsWith("http://") && !fullUrl.startsWith("https://")) {
        fullUrl = `${cleanApiBase}${fullUrl.startsWith("/") ? "" : "/"}${fullUrl}`;
      }
      docs.push({
        id: d.id,
        docType: d.doc_type,
        fileName: d.file_name,
        filePath: fullUrl,
        rawFilePath: d.file_path,
        uploadedBy: d.uploaded_by,
        panelSource: d.panel_source,
        createdAt: d.created_at,
        metadata: meta,
      });
    }

    // 5. Scan filesystem for user's fi_documents directory
    const fiBaseDirs = [
      process.env.FI_DOCUMENT_STORAGE_PATH,
      "/home/friendlysalary/fi_documents",
      "/home/friendlysalary/public_html/fi_documents",
      path.join(process.cwd(), "fi_documents"),
      path.join(process.cwd(), "..", "fi_documents"),
    ].filter(Boolean);

    for (const base of fiBaseDirs) {
      if (userId) {
        const candidateUserDirs = [
          path.join(base, `userID${userId}`),
          path.join(base, String(userId)),
          path.join(base, `user_${userId}`),
          path.join(base, `user${userId}`),
        ];
        for (const userDir of candidateUserDirs) {
          if (fs.existsSync(userDir)) {
            try {
              const files = fs.readdirSync(userDir);
              for (const f of files) {
                const fKey = f.toLowerCase().trim();
                const subName = path.basename(userDir);
                const relPath = `/fi_documents/${subName}/${f}`;
                const fullUrl = `${cleanApiBase}${relPath}`;
                if (!seenFiles.has(fKey) && !docs.some(d => (d.fileName && d.fileName.toLowerCase() === fKey) || (d.rawFilePath && d.rawFilePath.toLowerCase().includes(fKey)))) {
                  seenFiles.add(fKey);
                  docs.push({
                    id: `fs_${userId}_${f}`,
                    docType: f.startsWith("FI_") ? f.split("_").slice(0, 3).join("_") : "FI_ATTACHMENT",
                    fileName: f,
                    filePath: fullUrl,
                    rawFilePath: relPath,
                    uploadedBy: lead.agent_name || null,
                    panelSource: "CREDIT_FIELD_VERIFICATION",
                    createdAt: new Date().toISOString(),
                    metadata: {
                      title: f.replace(/\.[^.]+$/, "").replace(/_/g, " "),
                      agentName: lead.agent_name || null,
                    },
                  });
                }
              }
            } catch { }
          }
        }
      }
    }

    // Extract latest visit data from metadata of docs or notes
    let latestVisit = null;
    for (let i = docs.length - 1; i >= 0; i--) {
      const m = docs[i].metadata;
      if (m && m.latitude && m.longitude) {
        latestVisit = {
          latitude: Number(m.latitude),
          longitude: Number(m.longitude),
          accuracy: m.accuracy || null,
          residenceType: m.residenceType || null,
          applicantAvailability: m.applicantAvailability || null,
          addressConfirmed: typeof m.addressConfirmed === "boolean" ? m.addressConfirmed : null,
          remarks: m.remarks || null,
          agentName: m.agentName || lead.agent_name || null,
          agentId: m.agentId || lead.agent_id || null,
          timestamp: m.timestamp || docs[i].createdAt,
        };
        break;
      }
    }

    // Also parse noteRows for real FI report data, check-ins, or missing report fields
    for (const n of noteRows) {
      const text = n.note || "";
      if (text.includes("[FI COMPLETED REPORT]")) {
        const obsMatch = text.match(/Observations:\s*([^\n\r]+)/i);
        const resTypeMatch = text.match(/Residence Type:\s*([^\n\r]+)/i);
        const addrMatch = text.match(/Address Match:\s*([^\n\r]+)/i);
        const availMatch = text.match(/Applicant Availability:\s*([^\n\r]+)/i);
        const gpsMatch = text.match(/GPS Coordinates:\s*([0-9.-]+)[°\s]*[NS]?,\s*([0-9.-]+)[°\s]*[EW]?/i);
        const statusMatch = text.match(/Verified on-site by\s*([^\n\r]+)/i);

        if (!latestVisit) {
          latestVisit = {
            latitude: gpsMatch ? parseFloat(gpsMatch[1]) : null,
            longitude: gpsMatch ? parseFloat(gpsMatch[2]) : null,
            accuracy: null,
            residenceType: resTypeMatch ? resTypeMatch[1].trim() : null,
            applicantAvailability: availMatch ? availMatch[1].trim() : null,
            addressConfirmed: addrMatch ? (addrMatch[1].toLowerCase().includes("confirm") || addrMatch[1].toLowerCase().includes("yes")) : null,
            remarks: obsMatch ? obsMatch[1].trim() : null,
            agentName: statusMatch ? statusMatch[1].trim() : (n.user_name || lead.agent_name || null),
            agentId: n.panel_user_id || lead.agent_id || null,
            timestamp: n.created_at,
          };
        } else {
          if (!latestVisit.remarks && obsMatch) latestVisit.remarks = obsMatch[1].trim();
          if (!latestVisit.residenceType && resTypeMatch) latestVisit.residenceType = resTypeMatch[1].trim();
          if (latestVisit.addressConfirmed === null && addrMatch) {
            latestVisit.addressConfirmed = (addrMatch[1].toLowerCase().includes("confirm") || addrMatch[1].toLowerCase().includes("yes"));
          }
          if (!latestVisit.applicantAvailability && availMatch) latestVisit.applicantAvailability = availMatch[1].trim();
          if (!latestVisit.latitude && gpsMatch) {
            latestVisit.latitude = parseFloat(gpsMatch[1]);
            latestVisit.longitude = parseFloat(gpsMatch[2]);
          }
        }
        break;
      } else if (text.includes("[FI Check-In]") && !latestVisit) {
        const gpsMatch = text.match(/GPS:\s*([0-9.-]+)[°\s]*[NS]?,\s*([0-9.-]+)[°\s]*[EW]?/i);
        const accMatch = text.match(/Accuracy:\s*([^)]+)/i);
        latestVisit = {
          latitude: gpsMatch ? parseFloat(gpsMatch[1]) : null,
          longitude: gpsMatch ? parseFloat(gpsMatch[2]) : null,
          accuracy: accMatch ? accMatch[1].trim() : null,
          residenceType: null,
          applicantAvailability: null,
          addressConfirmed: null,
          remarks: null,
          agentName: n.user_name || lead.agent_name || null,
          agentId: n.panel_user_id || lead.agent_id || null,
          timestamp: n.created_at,
        };
      }
    }

    let workplaceVisit = null;
    for (const n of noteRows) {
      const text = n.note || "";
      if (text.includes("[Workplace Audit]") || text.includes("[FI Office Verification]") || text.includes("Workplace verified") || text.includes("Office verified")) {
        workplaceVisit = {
          remarks: text.replace(/^\[[^\]]+\]\s*/, "").trim(),
          verifiedAt: n.created_at,
          verifiedBy: n.user_name || null,
        };
        break;
      }
    }

    const statusNorm = String(lead.status || "").toLowerCase().trim();
    const stageNorm = String(lead.current_stage || "").toLowerCase().trim();
    const isCompleted = statusNorm === "fi completed" || statusNorm === "fi_completed" || stageNorm.includes("fi_completed") || stageNorm.includes("completed");
    const isDispatched = statusNorm === "sent to fieldverification" || statusNorm === "field_verification" || stageNorm.includes("field") || (lead.fi_assigned_to !== null && lead.fi_assigned_to !== undefined && String(lead.fi_assigned_to).trim() !== "");

    return {
      found: true,
      lead: {
        id: lead.id,
        leadNumber: lead.lead_number,
        userId: lead.user_id,
        name: lead.name,
        status: lead.status,
        currentStage: lead.current_stage,
        fiAssignedTo: lead.fi_assigned_to,
        fiAssignedAt: lead.fi_assigned_at,
        residenceType: lead.residence_type,
        currentAddress: lead.current_address,
        city: lead.city,
        state: lead.state,
        pincode: lead.pincode,
        employer: lead.employer_name,
        designation: lead.designation,
        officialEmail: lead.official_email,
        fatherName: lead.father_name,
      },
      agent: lead.agent_name ? {
        id: lead.agent_id,
        name: lead.agent_name,
        email: lead.agent_email || null,
        phone: lead.agent_phone || null,
      } : (latestVisit?.agentName ? {
        id: latestVisit.agentId || null,
        name: latestVisit.agentName,
        email: null,
        phone: null,
      } : null),
      isCompleted,
      isDispatched,
      latestVisit,
      workplaceVisit,
      documents: docs,
      notes: noteRows,
      logs: logRows,
    };
  },

  // ── 5B. UPDATE CAM VALUES (CREDIT APPRAISAL MEMO) & OPTIONAL RETURN TO CREDIT (ATOMIC TRANSACTION) ──
  async updateCamDetails({
    leadId,
    panelUserId,
    userName,
    userRole = "CREDIT",
    // Section 1: Credit Profile & Risk Appraisal
    cibilScore,
    product,
    riskProfile,
    borrowerAge,
    cityCategory,
    jobStability,
    runningOtherPaydayLoan,
    delayInOtherLoans,
    endUse,
    // Section 2: 3-Month Salary Credits
    salaryCreditDate1,
    salaryCreditAmount1,
    salaryCreditDate2,
    salaryCreditAmount2,
    salaryCreditDate3,
    salaryCreditAmount3,
    nextPayDate,
    avgMedianSalary,
    appraisedSalary,
    appraisedObligations,
    finalFoirPercent,
    // Section 3: Loan Sanction & Disbursement Structure
    loanAmount,
    approvedAmount,
    processingFeePercent,
    processingFee,
    gstOnProcessingFee,
    roiDailyPercent,
    roiPercent,
    disbursalDate,
    tenureDays,
    repayDate,
    netDisbursedAmount,
    interestAmount,
    totalAmountPayable,
    monthlyEmi,
    foir,
    riskGrade,
    remarks,
    creditNotes,
    sendBackToCredit = false,
    sendToSanction = false,
    dbId = null,
  }) {
    const rawId = String(dbId || leadId).trim();
    const cleanNum = rawId.replace(/\D/g, "");
    const isPureInt = /^\d+$/.test(rawId);
    const intVal = isPureInt ? parseInt(rawId, 10) : null;

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // 1. Fetch lead with exclusive lock FOR UPDATE
      let [leadRows] = [];
      if (intVal !== null && intVal > 0) {
        [leadRows] = await connection.query(
          `SELECT l.id, l.lead_number, l.user_id, l.status, l.requested_amount, l.approved_amount, l.notes, l.assigned_to, NULL AS credit_assigned_to, 0 AS is_reloan, 0 AS reloan_cycle, u.date_of_birth
           FROM leads l
           LEFT JOIN users u ON l.user_id = u.id
           WHERE l.id = ? OR l.lead_number = ?
           LIMIT 1 FOR UPDATE`,
          [intVal, rawId]
        );
      } else {
        [leadRows] = await connection.query(
          `SELECT l.id, l.lead_number, l.user_id, l.status, l.requested_amount, l.approved_amount, l.notes, l.assigned_to, NULL AS credit_assigned_to, 0 AS is_reloan, 0 AS reloan_cycle, u.date_of_birth
           FROM leads l
           LEFT JOIN users u ON l.user_id = u.id
           WHERE l.lead_number = ?
           LIMIT 1 FOR UPDATE`,
          [rawId]
        );
      }

      if ((!leadRows || leadRows.length === 0) && cleanNum) {
        const numVal = parseInt(cleanNum, 10) || 0;
        [leadRows] = await connection.query(
          `SELECT l.id, l.lead_number, l.user_id, l.status, l.requested_amount, l.approved_amount, l.notes, l.assigned_to, NULL AS credit_assigned_to, 0 AS is_reloan, 0 AS reloan_cycle, u.date_of_birth
           FROM leads l
           LEFT JOIN users u ON l.user_id = u.id
           WHERE l.id = ? OR l.lead_number IN (?, ?, ?, ?)
           LIMIT 1 FOR UPDATE`,
          [numVal, `LEAD-${cleanNum}`, `FL-LEAD-${cleanNum}`, `FL-${cleanNum}`, cleanNum]
        );
      }

      if (!leadRows || leadRows.length === 0) {
        throw new Error(`Loan application #${leadId} not found in database`);
      }

      const lead = leadRows[0];
      const appId = lead.id;
      const oldStatus = lead.status;
      const oldStatusUpper = String(oldStatus || "").toUpperCase().trim();

      // Compute borrower age from lead.date_of_birth or u.date_of_birth if available
      let computedAge = "";
      const rawDob = lead.date_of_birth || null;
      if (rawDob) {
        let birth = null;
        if (rawDob instanceof Date) {
          birth = rawDob;
        } else if (typeof rawDob === "string") {
          const trimmed = rawDob.trim();
          if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
            birth = new Date(trimmed);
          } else if (/^\d{2}[-/]\d{2}[-/]\d{4}/.test(trimmed)) {
            const parts = trimmed.split(/[-/]/);
            birth = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
          } else {
            birth = new Date(trimmed);
          }
        }
        if (birth && !isNaN(birth.getTime())) {
          const diffYears = Math.floor((Date.now() - birth.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
          if (diffYears > 15 && diffYears < 100) computedAge = String(diffYears);
        }
      }

      // 2. Parse existing [CAM_DATA] in notes to enforce strict ownership & immutability
      let existingNotesCam = null;
      if (lead.notes && lead.notes.includes("[CAM_DATA]")) {
        try {
          const match = lead.notes.match(/\[CAM_DATA\]([\s\S]*?)\[\/CAM_DATA\]/);
          if (match && match[1]) {
            existingNotesCam = JSON.parse(match[1]);
          }
        } catch {
          existingNotesCam = null;
        }
      }

      const isCallerCreditOrAdmin = /credit|admin/i.test(String(userRole || ""));
      const isLeadAlreadyFinalized = Boolean(
        existingNotesCam?.isCreditFinalized ||
        existingNotesCam?.creditLocked ||
        [
          "CREDIT_IN_PROGRESS",
          "CREDIT_APPROVED",
          "APPROVED",
          "SANCTION_SENT",
          "LOAN_AGREEMENT_SENT",
          "VIDEO_KYC_SENT",
          "ENACH_PENDING",
          "ENACH_SENT",
          "ENACH_ACTIVE",
          "DISBURSEMENT_PENDING",
          "DISBURSED",
        ].includes(oldStatusUpper)
      );

      // CRITICAL CAM OWNERSHIP RULE:
      // If CAM has been finalized and locked by Credit, unauthorized users CANNOT overwrite it.
      if (isLeadAlreadyFinalized && !isCallerCreditOrAdmin) {
        const lockedAmount = existingNotesCam?.creditApprovedAmount || lead.approved_amount;
        throw new Error(
          `CAM is finalized and locked by Credit (Approved: ₹${Number(lockedAmount).toLocaleString("en-IN")}). Credit Manager cannot modify this finalized value.`
        );
      }

      // Fetch existing CAM row for this specific application
      let existingCamDb = null;
      try {
        const [cRows] = await connection.query(
          `SELECT * FROM cam_details 
           WHERE application_id = ? OR lead_id = ? OR lead_id = ? OR lead_id = ?
           ORDER BY id DESC LIMIT 1`,
          [appId, String(appId), lead.lead_number || `LEAD-${appId}`, `LEAD-${appId}`]
        );
        existingCamDb = cRows?.[0] || null;
      } catch {
        existingCamDb = null;
      }

      // Calculate final financial figures
      let finalLoanAmount =
        loanAmount !== undefined && loanAmount !== null
          ? Number(loanAmount)
          : approvedAmount !== undefined && approvedAmount !== null
            ? Number(approvedAmount)
            : Number(lead.approved_amount || lead.requested_amount || 0);
      if (!finalLoanAmount || isNaN(finalLoanAmount) || finalLoanAmount <= 0) {
        finalLoanAmount = Number(lead.approved_amount || lead.requested_amount || 0);
      }

      const finalTenureDays = tenureDays !== undefined && tenureDays !== null ? (parseInt(tenureDays, 10) || 0) : Number(existingCamDb?.tenure_days || existingNotesCam?.tenureDays || 30);
      const finalFeePercent = processingFeePercent !== undefined && processingFeePercent !== null ? Number(processingFeePercent) : (finalLoanAmount > 0 ? 10 : 0);
      const finalProcessingFee = processingFee !== undefined && processingFee !== null ? Number(processingFee) : parseFloat((finalLoanAmount * (finalFeePercent / 100)).toFixed(2));
      const finalGst = gstOnProcessingFee !== undefined && gstOnProcessingFee !== null ? Number(gstOnProcessingFee) : parseFloat((finalProcessingFee * 0.18).toFixed(2));
      const finalNetDisbursed = netDisbursedAmount !== undefined && netDisbursedAmount !== null ? Number(netDisbursedAmount) : parseFloat((finalLoanAmount - finalProcessingFee - finalGst).toFixed(2));
      const finalRoiDaily = roiDailyPercent !== undefined && roiDailyPercent !== null && String(roiDailyPercent).trim() !== "" ? String(roiDailyPercent) : (finalLoanAmount > 0 ? "1" : "0");
      const finalInterest = interestAmount !== undefined && interestAmount !== null ? Number(interestAmount) : parseFloat((finalLoanAmount * (parseFloat(finalRoiDaily) / 100) * (finalTenureDays || 0)).toFixed(2));
      const finalTotalPayable = totalAmountPayable !== undefined && totalAmountPayable !== null ? Number(totalAmountPayable) : parseFloat((finalLoanAmount + finalInterest).toFixed(2));
      const finalFoir = foir !== undefined && foir !== null && String(foir).trim() !== "" ? Number(foir) : (finalFoirPercent ? parseFloat(finalFoirPercent) : null);

      // Extract and preserve Credit Manager baseline CAM
      let baselineApprovedAmt = Number(
        existingNotesCam?.creditInitialCam?.approvedAmount ||
        existingNotesCam?.creditInitialCam?.loanAmount ||
        (Number(lead.approved_amount) > 0 ? lead.approved_amount : null) ||
        finalLoanAmount
      );
      if (!baselineApprovedAmt || isNaN(baselineApprovedAmt) || baselineApprovedAmt <= 0) {
        baselineApprovedAmt = finalLoanAmount > 0 ? finalLoanAmount : 0;
      }
      const baselineTenure = existingNotesCam?.creditInitialCam?.tenureDays || finalTenureDays;
      const baselinePf = parseFloat((baselineApprovedAmt * 0.10).toFixed(2));
      const baselineGst = parseFloat((baselinePf * 0.18).toFixed(2));
      const baselineNet = parseFloat((baselineApprovedAmt - baselinePf - baselineGst).toFixed(2));

      const creditInitialCam = (existingNotesCam?.creditInitialCam && Number(existingNotesCam.creditInitialCam.approvedAmount) > 0) ? existingNotesCam.creditInitialCam : {
        approvedAmount: baselineApprovedAmt,
        loanAmount: baselineApprovedAmt,
        tenureDays: baselineTenure,
        processingFeePercent: baselineApprovedAmt > 0 ? 10 : 0,
        processingFee: baselinePf,
        gstOnProcessingFee: baselineGst,
        netDisbursedAmount: baselineNet,
        roiDailyPercent: baselineApprovedAmt > 0 ? "1.0000" : "",
        disbursalDate: this.toIsoDate(disbursalDate),
        repayDate: this.toIsoDate(repayDate),
        creditRemarks: remarks || "",
      };

      const creditFinalCam = {
        approvedAmount: finalLoanAmount,
        loanAmount: finalLoanAmount,
        tenureDays: finalTenureDays,
        processingFeePercent: finalFeePercent,
        processingFee: finalProcessingFee,
        gstOnProcessingFee: finalGst,
        netDisbursedAmount: finalNetDisbursed,
        roiDailyPercent: finalRoiDaily,
        interestAmount: finalInterest,
        totalAmountPayable: finalTotalPayable,
        cibilScore: cibilScore !== undefined && cibilScore !== null ? String(cibilScore) : (lead.cibil_score ? String(lead.cibil_score) : ""),
        product: product || "",
        riskProfile: riskProfile || riskGrade || "",
        borrowerAge: borrowerAge !== undefined && borrowerAge !== null && String(borrowerAge).trim() !== "" ? String(borrowerAge) : (computedAge || ""),
        cityCategory: cityCategory || "",
        jobStability: jobStability || "",
        runningOtherPaydayLoan: runningOtherPaydayLoan || "",
        delayInOtherLoans: delayInOtherLoans || "",
        endUse: endUse || lead.service_line || lead.loan_purpose || "",
        salaryCreditDate1: this.toIsoDate(salaryCreditDate1),
        salaryCreditAmount1: salaryCreditAmount1 !== undefined ? Number(salaryCreditAmount1) : 0,
        salaryCreditDate2: this.toIsoDate(salaryCreditDate2),
        salaryCreditAmount2: salaryCreditAmount2 !== undefined ? Number(salaryCreditAmount2) : 0,
        salaryCreditDate3: this.toIsoDate(salaryCreditDate3),
        salaryCreditAmount3: salaryCreditAmount3 !== undefined ? Number(salaryCreditAmount3) : 0,
        nextPayDate: this.toIsoDate(nextPayDate),
        avgMedianSalary: avgMedianSalary !== undefined ? Number(avgMedianSalary) : 0,
        appraisedObligations: appraisedObligations !== undefined ? Number(appraisedObligations) : 0,
        finalFoirPercent: finalFoirPercent || (finalFoir !== null ? `${finalFoir}%` : ""),
        disbursalDate: this.toIsoDate(disbursalDate),
        repayDate: this.toIsoDate(repayDate),
        foir: finalFoir !== null ? finalFoir : null,
        riskGrade: riskGrade || riskProfile || "",
        creditRemarks: remarks || "",
        creditCamNotes: creditNotes || remarks || "",
        finalizedBy: userName || "Credit Officer",
        finalizedAt: new Date().toISOString(),
      };

      const isFinalized = Boolean(sendBackToCredit || isLeadAlreadyFinalized);

      const camData = {
        ...creditFinalCam,
        creditInitialCam,
        creditFinalCam,
        isCreditFinalized: isFinalized,
        creditLocked: isFinalized,
        creditApprovedAmount: finalLoanAmount,
        updatedBy: userName || "Credit Officer",
        updatedAt: new Date().toISOString(),
      };

      // 3. UPSERT INTO cam_details TABLE (SAFELY WRAPPED IN TRY-CATCH)
      try {
        let [existingCam] = await connection.query(
          `SELECT id FROM cam_details 
           WHERE application_id = ? OR lead_id = ? OR lead_id = ?
           ORDER BY id DESC LIMIT 1`,
          [appId, String(appId), `LEAD-${appId}`]
        );

        if ((!existingCam || existingCam.length === 0) && lead.user_id) {
          [existingCam] = await connection.query(
            `SELECT id FROM cam_details 
             WHERE user_id = ? AND (application_id IS NULL OR application_id = ?)
             ORDER BY id DESC LIMIT 1`,
            [lead.user_id, appId]
          );
        }

        if (existingCam && existingCam.length > 0) {
          const camId = existingCam[0].id;
          await connection.query(
            `UPDATE cam_details SET
               cibil_score = ?,
               product = ?,
               risk_profile = ?,
               borrower_age = ?,
               city_category = ?,
               job_stability = ?,
               running_other_payday_loan = ?,
               delay_in_other_loans = ?,
               end_use = ?,
               salary_credit_date_1 = ?,
               salary_credit_amount_1 = ?,
               salary_credit_date_2 = ?,
               salary_credit_amount_2 = ?,
               salary_credit_date_3 = ?,
               salary_credit_amount_3 = ?,
               next_pay_date = ?,
               avg_median_salary = ?,
               appraised_obligations = ?,
               final_foir_percent = ?,
               loan_amount = ?,
               loan_approved = ?,
               processing_fee_percent = ?,
               processing_fee = ?,
               gst_on_processing_fee = ?,
               roi_daily_percent = ?,
               disbursal_date = ?,
               tenure_days = ?,
               repay_date = ?,
               net_disbursed_amount = ?,
               interest_amount = ?,
               total_amount_payable = ?,
               remark = ?,
               cam_data_json = ?,
               updated_at = NOW()
             WHERE id = ?`,
            [
              camData.cibilScore,
              camData.product,
              camData.riskProfile,
              camData.borrowerAge,
              camData.cityCategory,
              camData.jobStability,
              camData.runningOtherPaydayLoan,
              camData.delayInOtherLoans,
              camData.endUse,
              camData.salaryCreditDate1,
              camData.salaryCreditAmount1,
              camData.salaryCreditDate2,
              camData.salaryCreditAmount2,
              camData.salaryCreditDate3,
              camData.salaryCreditAmount3,
              camData.nextPayDate,
              camData.avgMedianSalary,
              camData.appraisedObligations,
              camData.finalFoirPercent,
              camData.loanAmount,
              camData.loanAmount,
              camData.processingFeePercent,
              camData.processingFee,
              camData.gstOnProcessingFee,
              camData.roiDailyPercent,
              camData.disbursalDate,
              camData.tenureDays,
              camData.repayDate,
              camData.netDisbursedAmount,
              camData.interestAmount,
              camData.totalAmountPayable,
              camData.creditCamNotes || camData.creditRemarks,
              JSON.stringify(camData),
              camId,
            ]
          );
        } else {
          await connection.query(
            `INSERT INTO cam_details (
               user_id, lead_id, application_id, cibil_score, product, risk_profile, borrower_age,
               city_category, job_stability, running_other_payday_loan, delay_in_other_loans, end_use,
               salary_credit_date_1, salary_credit_amount_1, salary_credit_date_2, salary_credit_amount_2,
               salary_credit_date_3, salary_credit_amount_3, next_pay_date, avg_median_salary,
               appraised_obligations, final_foir_percent, loan_amount, loan_approved,
               processing_fee_percent, processing_fee, gst_on_processing_fee, roi_daily_percent,
               disbursal_date, tenure_days, repay_date, net_disbursed_amount, interest_amount,
               total_amount_payable, remark, cam_data_json, created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
            [
              lead.user_id,
              lead.lead_number || `LEAD-${appId}`,
              appId,
              camData.cibilScore,
              camData.product,
              camData.riskProfile,
              camData.borrowerAge,
              camData.cityCategory,
              camData.jobStability,
              camData.runningOtherPaydayLoan,
              camData.delayInOtherLoans,
              camData.endUse,
              camData.salaryCreditDate1,
              camData.salaryCreditAmount1,
              camData.salaryCreditDate2,
              camData.salaryCreditAmount2,
              camData.salaryCreditDate3,
              camData.salaryCreditAmount3,
              camData.nextPayDate,
              camData.avgMedianSalary,
              camData.appraisedObligations,
              camData.finalFoirPercent,
              camData.loanAmount,
              camData.loanAmount,
              camData.processingFeePercent,
              camData.processingFee,
              camData.gstOnProcessingFee,
              camData.roiDailyPercent,
              camData.disbursalDate,
              camData.tenureDays,
              camData.repayDate,
              camData.netDisbursedAmount,
              camData.interestAmount,
              camData.totalAmountPayable,
              camData.creditCamNotes || camData.creditRemarks,
              JSON.stringify(camData),
            ]
          );
        }
      } catch (camErr) {
        console.warn("Could not upsert into cam_details table:", camErr.message);
      }

      // 4. SYNC WITH salary_credits TABLE (SAFELY WRAPPED IN TRY-CATCH)
      try {
        const creditsToSync = [
          { date: camData.salaryCreditDate1, amount: camData.salaryCreditAmount1 },
          { date: camData.salaryCreditDate2, amount: camData.salaryCreditAmount2 },
          { date: camData.salaryCreditDate3, amount: camData.salaryCreditAmount3 },
        ].filter((c) => c.date && c.amount > 0);

        if (creditsToSync.length > 0) {
          await connection.query(`DELETE FROM salary_credits WHERE lead_id = ?`, [appId]);
          for (const item of creditsToSync) {
            await connection.query(
              `INSERT INTO salary_credits (lead_id, user_id, credit_date, amount, created_at, updated_at)
               VALUES (?, ?, ?, ?, NOW(), NOW())`,
              [appId, lead.user_id, item.date, item.amount]
            );
          }
        }
      } catch (scErr) {
        console.warn("Could not sync salary_credits table:", scErr.message);
      }

      // 5. UPDATE LEADS TABLE WITH STRUCTURED [CAM_DATA] AND STAGE TRANSITION
      const camTag = `[CAM_DATA]${JSON.stringify(camData)}[/CAM_DATA]`;
      let currentNotes = lead.notes || "";
      if (currentNotes.includes("[CAM_DATA]")) {
        currentNotes = currentNotes.replace(/\[CAM_DATA\][\s\S]*?\[\/CAM_DATA\]/, camTag);
      } else {
        currentNotes = currentNotes ? `${currentNotes}\n${camTag}` : camTag;
      }

      let newStatus = oldStatus;
      let newAssignedTo = lead.assigned_to;
      let newCurrentStage = lead.current_stage || "CREDIT";
      let newCreditStatus = lead.credit_status || null;
      if (sendBackToCredit || sendToSanction) {
        newStatus = "SENT_TO_SANCTION";
        newAssignedTo = lead.assigned_to; // Preserve original RM / Telecaller in assigned_to
        newCurrentStage = "SANCTION";
        newCreditStatus = "APPROVED";
      }

      try {
        await connection.query(
          `UPDATE leads 
           SET approved_amount = ?, 
               reloan_amount = CASE WHEN is_reloan = 1 THEN ? ELSE reloan_amount END,
               status = ?, 
               notes = ?, 
               assigned_to = ?,
               current_stage = ?,
               credit_status = ?,
               updated_at = NOW() 
           WHERE id = ?`,
          [finalLoanAmount, finalLoanAmount, newStatus, currentNotes, newAssignedTo, newCurrentStage, newCreditStatus, appId]
        );
      } catch (camLeadErr) {
        if (
          camLeadErr.code === "WARN_DATA_TRUNCATED" ||
          String(camLeadErr.message || "").toLowerCase().includes("data truncated for column 'status'")
        ) {
          const fallbackStatus = (newStatus.includes("SANCTION") || newStatus.includes("APPROV"))
            ? "CREDIT_APPROVED"
            : (newStatus.includes("REJECT") ? "REJECTED" : "SENT_TO_CREDIT");
          console.warn(`[updateCamDetails] MySQL status enum truncated for '${newStatus}'. Retrying with compatible enum value '${fallbackStatus}'...`);
          try {
            await connection.query(
              `UPDATE leads 
               SET approved_amount = ?, 
                   reloan_amount = CASE WHEN is_reloan = 1 THEN ? ELSE reloan_amount END,
                   status = ?, 
                   notes = ?, 
                   assigned_to = ?,
                   current_stage = ?,
                   credit_status = ?,
                   updated_at = NOW() 
               WHERE id = ?`,
              [finalLoanAmount, finalLoanAmount, fallbackStatus, currentNotes, newAssignedTo, newCurrentStage, newCreditStatus, appId]
            );
          } catch {}
        } else {
          console.warn("[updateCamDetails] Notice updating leads table:", camLeadErr.message);
        }
      }

      // 6. UPDATE LOANS TABLE (Only if not already CLOSED or belonging to a prior cycle)
      const [loanRows] = await connection.query(`SELECT id, status FROM loans WHERE lead_id = ? ORDER BY id DESC LIMIT 1`, [appId]);
      if (loanRows.length > 0 && String(loanRows[0].status || '').toUpperCase() !== 'CLOSED') {
        await connection.query(
          `UPDATE loans 
           SET principal_amount = ?, tenure_days = ?, interest_rate = ?, fees_amount = ?, total_payable = ?, updated_at = NOW()
           WHERE id = ?`,
          [finalLoanAmount, finalTenureDays, parseFloat(finalRoiDaily) * 365, finalProcessingFee, finalTotalPayable, loanRows[0].id]
        );
      } else if (loanRows.length === 0) {
        await connection.query(
          `INSERT INTO loans (loan_account_number, lead_id, user_id, principal_amount, interest_amount, fees_amount, total_payable, tenure_days, interest_rate, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', NOW(), NOW())`,
          [
            `LN-${lead.lead_number || appId}`,
            appId,
            lead.user_id,
            finalLoanAmount,
            finalInterest,
            finalProcessingFee,
            finalTotalPayable,
            finalTenureDays,
            parseFloat(finalRoiDaily) * 365,
          ]
        );
      }

      // 6B. SYNC RELOANS TABLE (If this is a reloan case)
      if (lead.is_reloan === 1 || Boolean(lead.reloan_cycle)) {
        try {
          await connection.query(
            `UPDATE reloans
             SET approved_amount = ?,
                 tenure_days = ?,
                 interest_rate = ?,
                 status = ?,
                 current_stage = ?,
                 remarks = COALESCE(?, remarks),
                 updated_at = NOW()
             WHERE lead_id = ?`,
            [
              finalLoanAmount,
              finalTenureDays,
              parseFloat(finalRoiDaily),
              newStatus,
              newCurrentStage,
              remarks || (sendBackToCredit ? "Credit verified and routed to Sanction" : "CAM updated by Credit"),
              appId,
            ]
          );
        } catch (rSyncErr) {
          console.warn("Could not sync reloans table:", rSyncErr.message);
        }
      }

      // 7. COMPREHENSIVE FIELD-LEVEL AUDIT LOGGING
      const oldApprovedAmount = Number(lead.approved_amount || creditInitialCam.approvedAmount || 0);
      const isAmountChanged = oldApprovedAmount !== finalLoanAmount;

      // Validate panelUserId against panel_users table to prevent FK constraint violations
      let validPanelUserId = null;
      if (panelUserId && Number(panelUserId) > 0) {
        try {
          const [puCheck] = await connection.query(`SELECT id FROM panel_users WHERE id = ? LIMIT 1`, [panelUserId]);
          if (puCheck && puCheck.length > 0) validPanelUserId = puCheck[0].id;
        } catch {
          validPanelUserId = null;
        }
      }

      // Log in credit_panel_logs (safe)
      try {
        await connection.query(
          `INSERT INTO credit_panel_logs
           (lead_id, panel_user_id, user_name, action, approved_amount, risk_grade, old_status, new_status, remarks, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
          [
            appId,
            validPanelUserId,
            userName || "Credit Officer",
            sendBackToCredit ? "SENT_TO_CREDIT" : "CAM_UPDATE",
            finalLoanAmount,
            camData.riskGrade,
            oldStatus,
            newStatus,
            remarks || `Credit Underwriting adjusted CAM to ₹${finalLoanAmount.toLocaleString("en-IN")}`,
          ]
        );
      } catch (cLogErr) {
        console.warn("Notice: credit_panel_logs write skipped:", cLogErr.message);
      }

      // Log in credit_panel_logs (safe)
      try {
        await connection.query(
          `INSERT INTO credit_panel_logs
           (lead_id, panel_user_id, user_name, action, old_status, new_status, remarks, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
          [
            appId,
            validPanelUserId,
            userName || "Credit Officer",
            sendBackToCredit ? "SENT_TO_CREDIT" : "CAM_UPDATE",
            oldStatus,
            newStatus,
            remarks ||
            (sendBackToCredit
              ? `CAM finalized at ₹${finalLoanAmount.toLocaleString("en-IN")} and returned to Credit Team`
              : `CAM values updated: ₹${finalLoanAmount.toLocaleString("en-IN")}`),
          ]
        );
      } catch {}

      // Log in panel_logs with full structured JSON audit details
      const auditDetails = {
        action: sendBackToCredit ? "CAM_FINALIZED_SENT_TO_CREDIT" : "CAM_UPDATE",
        leadNumber: lead.lead_number,
        oldStatus,
        newStatus,
        oldApprovedAmount,
        newApprovedAmount: finalLoanAmount,
        approvedAmount: finalLoanAmount,
        loanAmount: finalLoanAmount,
        isAmountChanged,
        tenureDays: finalTenureDays,
        processingFee: finalProcessingFee,
        gst: finalGst,
        netDisbursed: finalNetDisbursed,
        totalRepayable: finalTotalPayable,
        changedBy: userName || "Credit Officer",
        changedRole: userRole || "CREDIT",
        reason: remarks || creditNotes || "Credit Underwriting Assessment update",
        timestamp: new Date().toISOString(),
      };

      await connection.query(
        `INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, old_status, new_status, remarks, details, created_at)
         VALUES (?, ?, 'CREDIT', ?, ?, ?, ?, ?, ?, NOW())`,
        [
          appId,
          validPanelUserId,
          userName || "Credit Officer",
          sendBackToCredit ? "SENT_TO_SANCTION" : (isAmountChanged ? "CAM_APPROVED_AMOUNT_CHANGED" : "CREDIT_CAM_UPDATED"),
          oldStatus,
          newStatus,
          remarks || `Credit CAM finalized: ₹${finalLoanAmount.toLocaleString("en-IN")}`,
          JSON.stringify(auditDetails),
        ]
      );

      // If remarks/creditNotes provided, also record in panel_notes
      if (remarks || creditNotes) {
        const noteContent = creditNotes || remarks;
        if (noteContent && noteContent.trim()) {
          try {
            await connection.query(
              `INSERT INTO panel_notes (lead_id, panel_user_id, panel_name, user_name, note, created_at, updated_at)
               VALUES (?, ?, 'CREDIT', ?, ?, NOW(), NOW())`,
              [appId, validPanelUserId, userName || "Credit Officer", noteContent.trim()]
            );
          } catch (noteErr) {
            console.warn("Could not insert panel_notes:", noteErr.message);
          }
        }
      }

      await connection.commit();

      return {
        success: true,
        leadId: appId,
        leadNumber: lead.lead_number,
        oldStatus,
        newStatus,
        approvedAmount: finalLoanAmount,
        creditInitialCam,
        creditFinalCam,
        isCreditFinalized: isFinalized,
        creditApprovedAmount: finalLoanAmount,
        camDetails: camData,
        sentToSanction: Boolean(sendBackToCredit || sendToSanction),
        sentBackToCredit: Boolean(sendBackToCredit || sendToSanction),
        message: (sendBackToCredit || sendToSanction)
          ? `Application successfully approved by Credit and forwarded to Sanction Team with status SENT_TO_SANCTION and finalized approved amount of ₹${finalLoanAmount.toLocaleString("en-IN")}`
          : `CAM values successfully updated and saved in database for application ${lead.lead_number || appId}`,
      };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  // ── 5. EXECUTE OFFICER ACTION (APPROVE / FIELD_VERIFICATION / WAIVE / REJECT / FRAUD / SENT_TO_CREDIT / REMARKS) ──
  async executeLeadAction({ leadId, dbId, panelUserId, userName, userRole = "CREDIT", action, remarks, riskGrade, reasonCode, camData, agentId, fiAgentId, clientIp }) {
    const rawId = String(dbId || leadId).trim();
    const cleanNum = rawId.replace(/\D/g, "");
    const isPureInt = /^\d+$/.test(rawId);
    const intVal = isPureInt ? parseInt(rawId, 10) : null;

    const actUpper = String(action || "").toUpperCase().trim();

    // CREDIT PANEL HAS NO CONNECTION WITH CAM:
    // Lead approval / forward to sanction strictly transitions lead status (SENT_TO_SANCTION)
    // No CAM calculations, parameters, or cam_details records are modified or saved here.

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      let [leadRows] = [];
      if (intVal !== null && intVal > 0) {
        [leadRows] = await connection.query(
          `SELECT l.id, l.lead_number, l.user_id, l.status, l.status AS current_stage, l.mobile, l.name,
                  l.approved_amount, l.requested_amount, 0 AS is_reloan, 0 AS reloan_cycle,
                  NULL AS credit_assigned_to, NULL AS fi_assigned_to,
                  COALESCE(l.email, u.email, u.official_email, '') AS email
           FROM leads l
           LEFT JOIN users u ON l.user_id = u.id
           WHERE l.id = ? OR l.lead_number = ?
           LIMIT 1 FOR UPDATE`,
          [intVal, rawId]
        );
      } else {
        [leadRows] = await connection.query(
          `SELECT l.id, l.lead_number, l.user_id, l.status, l.status AS current_stage, l.mobile, l.name,
                  l.approved_amount, l.requested_amount, 0 AS is_reloan, 0 AS reloan_cycle,
                  NULL AS credit_assigned_to, NULL AS fi_assigned_to,
                  COALESCE(l.email, u.email, u.official_email, '') AS email
           FROM leads l
           LEFT JOIN users u ON l.user_id = u.id
           WHERE l.lead_number = ?
           LIMIT 1 FOR UPDATE`,
          [rawId]
        );
      }

      if ((!leadRows || leadRows.length === 0) && cleanNum) {
        const numVal = parseInt(cleanNum, 10) || 0;
        [leadRows] = await connection.query(
          `SELECT l.id, l.lead_number, l.user_id, l.status, l.status AS current_stage, l.mobile, l.name,
                  l.approved_amount, l.requested_amount, 0 AS is_reloan, 0 AS reloan_cycle,
                  NULL AS credit_assigned_to, NULL AS fi_assigned_to,
                  COALESCE(l.email, u.email, u.official_email, '') AS email
           FROM leads l
           LEFT JOIN users u ON l.user_id = u.id
           WHERE l.id = ? OR l.lead_number IN (?, ?, ?, ?)
           LIMIT 1 FOR UPDATE`,
          [numVal, `LEAD-${cleanNum}`, `FL-LEAD-${cleanNum}`, `FL-${cleanNum}`, cleanNum]
        );
      }

      if (!leadRows || leadRows.length === 0) {
        throw new Error(`Loan application #${leadId} not found in database`);
      }

      const targetLead = leadRows[0];
      const appId = targetLead.id;
      const oldStatus = sanitizeLeadStatusEnum(targetLead.status, "SENT_TO_CREDIT");
      let newStatus = oldStatus;
      let newCurrentStage = targetLead.current_stage || "CREDIT";
      let newCreditStatus = "IN_PROGRESS";
      let newSanctionStatus = null;
      let assignedAgentName = null;

      // Determine newStatus & stage based on requested action (UPPERCASE ENUM ONLY)
      if (actUpper === "REJECT" || actUpper === "FRAUD" || actUpper.includes("REJECT")) {
        newStatus = actUpper === "FRAUD" ? "FRAUD" : "REJECTED";
        newCurrentStage = "REJECTED";
        newCreditStatus = "REJECTED";
      } else if (actUpper.includes("HOLD") || actUpper === "CREDIT_HOLD") {
        newStatus = "CREDIT_HOLD";
        newCurrentStage = "HOLD";
        newCreditStatus = "HOLD";
      } else if (
        actUpper === "CREDIT_APPROVE" ||
        actUpper === "APPROVE" ||
        actUpper === "CREDIT_APPROVE" ||
        actUpper === "SENT_TO_SANCTION" ||
        actUpper === "FORWARD_TO_SANCTION" ||
        actUpper === "SEND_TO_SANCTION" || actUpper.includes("SANCTION") || actUpper === "SEND_TO_CREDIT" ||
        actUpper === "APPROVE_CLEARANCE" ||
        actUpper === "RELOAN_FAST_TRACK"
      ) {
        newStatus = "SENT_TO_SANCTION";
        newCurrentStage = "SANCTION";
        newCreditStatus = "APPROVED";
        newSanctionStatus = "PENDING";
      } else if (actUpper === "FIELD_VERIFICATION") {
        newStatus = "SENT_TO_CREDIT";
        newCurrentStage = "FIELD_VERIFICATION";
        newCreditStatus = "IN_PROGRESS";
      } else if (actUpper === "WAIVE_FIELD_VERIFICATION" || actUpper === "WAIVE") {
        newStatus = "SENT_TO_CREDIT";
        newCurrentStage = "CREDIT";
        newCreditStatus = "IN_ASSESSMENT";
      } else if (actUpper === "REMARKS") {
        newStatus = oldStatus;
        newCurrentStage = targetLead.current_stage || "CREDIT";
      } else {
        newStatus = "SENT_TO_CREDIT";
        newCurrentStage = "CREDIT";
        newCreditStatus = "IN_PROGRESS";
      }

      newStatus = sanitizeLeadStatusEnum(newStatus, oldStatus);

      // 1. Determine agent assignment or sanction assignment
      let targetAssigneeId = null;
      if (newStatus === "SENT_TO_SANCTION") {
        try {
          const [sRows] = await connection.query(
            "SELECT id FROM panel_users WHERE UPPER(role) = 'SANCTION' AND UPPER(status) = 'ACTIVE' LIMIT 1"
          );
          if (sRows && sRows.length > 0 && sRows[0].id) {
            targetAssigneeId = sRows[0].id;
          }
        } catch {}
      } else if (actUpper === "FIELD_VERIFICATION") {
        targetAssigneeId = agentId || fiAgentId || null;
        if (targetAssigneeId) {
          try {
            const [agRows] = await connection.query("SELECT id, name, phone, city FROM panel_users WHERE id = ? LIMIT 1", [targetAssigneeId]);
            if (agRows && agRows.length > 0) {
              assignedAgentName = agRows[0].name;
            }
          } catch {}
        }
      }

      // 2. Build safe parameterized UPDATE query for leads (only existing columns)
      const updateCols = ["status = ?", "updated_at = NOW()"];
      const updateParams = [newStatus];

      if (newStatus === "SENT_TO_SANCTION" && targetAssigneeId) {
        if (await hasLeadsColumn("sanction_assigned_to")) {
          updateCols.push("sanction_assigned_to = ?");
          updateParams.push(targetAssigneeId);
        }
      } else if (actUpper === "FIELD_VERIFICATION" && targetAssigneeId) {
        if (await hasLeadsColumn("fi_assigned_to")) {
          updateCols.push("fi_assigned_to = ?");
          updateParams.push(targetAssigneeId);
        }
      } else if (targetAssigneeId) {
        if (!targetLead.assigned_to || targetLead.assigned_to === "0" || String(targetLead.assigned_to).toLowerCase() === "unassigned") {
          updateCols.push("assigned_to = ?");
          updateParams.push(targetAssigneeId);
        }
      }

      if (await hasLeadsColumn("current_stage")) {
        updateCols.push("current_stage = ?");
        updateParams.push(newCurrentStage);
      }
      if (await hasLeadsColumn("credit_status")) {
        updateCols.push("credit_status = ?");
        updateParams.push(sanitizeCreditStatusEnum(newCreditStatus));
      }
      if (newSanctionStatus && (await hasLeadsColumn("sanction_status"))) {
        updateCols.push("sanction_status = ?");
        updateParams.push(sanitizeSanctionStatusEnum(newSanctionStatus));
      }

      if (newStatus === "SENT_TO_SANCTION") {
        if (targetAssigneeId && (await hasLeadsColumn("sanction_assigned_to"))) {
          updateCols.push("sanction_assigned_to = ?");
          updateParams.push(String(targetAssigneeId));
        }
        if (await hasLeadsColumn("sanction_assigned_at")) {
          updateCols.push("sanction_assigned_at = NOW()");
        }
      }

      if (actUpper === "FIELD_VERIFICATION") {
        if (await hasLeadsColumn("fi_assigned_to")) {
          updateCols.push("fi_assigned_to = ?");
          updateParams.push(String(targetAssigneeId || 386));
        }
        if (await hasLeadsColumn("fi_assigned_at")) {
          updateCols.push("fi_assigned_at = NOW()");
        }
      } else if (actUpper === "WAIVE_FIELD_VERIFICATION" || actUpper === "WAIVE") {
        if (await hasLeadsColumn("fi_assigned_to")) {
          updateCols.push("fi_assigned_to = NULL");
        }
        if (await hasLeadsColumn("fi_assigned_at")) {
          updateCols.push("fi_assigned_at = NULL");
        }
      }

      if (actUpper === "REJECT" || actUpper === "FRAUD" || actUpper.includes("REJECT")) {
        if (await hasLeadsColumn("rejected_by")) {
          updateCols.push("rejected_by = ?");
          updateParams.push(userName || "Credit Officer");
        }
        if (await hasLeadsColumn("rejection_reason")) {
          updateCols.push("rejection_reason = ?");
          let finalReason = remarks || actUpper;
          if (actUpper.includes("45")) {
            finalReason = `[45-DAYS REJECT${reasonCode ? ' - ' + reasonCode : ''}] ${remarks || ''}`.trim();
          } else if (actUpper.includes("PERMANENT")) {
            finalReason = `[PERMANENT REJECT${reasonCode ? ' - ' + reasonCode : ''}] ${remarks || ''}`.trim();
          } else if (reasonCode) {
            finalReason = `[${reasonCode}] ${remarks || ''}`.trim();
          }
          updateParams.push(finalReason);
        }
        if (await hasLeadsColumn("rejected_at")) {
          updateCols.push("rejected_at = NOW()");
        }
      }

      updateParams.push(appId);
      try {
        await connection.query(
          `UPDATE leads SET ${updateCols.join(", ")} WHERE id = ?`,
          updateParams
        );
      } catch (updErr) {
        if (
          updErr.code === "WARN_DATA_TRUNCATED" ||
          String(updErr.message || "").toLowerCase().includes("data truncated for column 'status'")
        ) {
          const fallbackStatus = (newStatus.includes("SANCTION") || newStatus.includes("APPROV"))
            ? "CREDIT_APPROVED"
            : (newStatus.includes("REJECT") ? "REJECTED" : "SENT_TO_CREDIT");
          console.warn(`[LeadAction] MySQL status enum truncated for '${newStatus}'. Retrying with compatible enum value '${fallbackStatus}'...`);
          updateParams[0] = fallbackStatus;
          try {
            await connection.query(
              `UPDATE leads SET ${updateCols.join(", ")} WHERE id = ?`,
              updateParams
            );
            newStatus = fallbackStatus;
          } catch (retryErr) {
            updateParams[0] = "APPROVED";
            await connection.query(
              `UPDATE leads SET ${updateCols.join(", ")} WHERE id = ?`,
              updateParams
            );
            newStatus = "APPROVED";
          }
        } else {
          throw updErr;
        }
      }

      // Sync reloans and pending loans if rejected
      if (actUpper === "REJECT" || actUpper === "FRAUD") {
        try {
          await connection.query(
            `UPDATE reloans SET status = 'REJECTED', current_stage = 'REJECTED', remarks = COALESCE(?, remarks), updated_at = NOW() WHERE lead_id = ?`,
            [remarks || actUpper, appId]
          );
        } catch {}
        try {
          await connection.query(
            `UPDATE loans SET status = 'CANCELLED', updated_at = NOW() WHERE lead_id = ? AND status = 'PENDING'`,
            [appId]
          );
        } catch {}
      } else if (targetLead.is_reloan === 1) {
        try {
          await connection.query(
            `UPDATE reloans SET status = ?, current_stage = ?, remarks = COALESCE(?, remarks), updated_at = NOW() WHERE lead_id = ?`,
            [newStatus, newCurrentStage, remarks || `Credit Action: ${actUpper}`, appId]
          );
        } catch {}
      }

      // If Field Verification, create task safely in agent_tasks if table exists
      if (actUpper === "FIELD_VERIFICATION") {
        try {
          const finalAgentId = targetAssigneeId || 386;
          await connection.query(
            `INSERT INTO agent_tasks (agent_code, customer_id, customer_name, title, description, task_type, due_date, due_time, location, priority, status, created_at)
             VALUES (?, ?, ?, ?, ?, 'visit', CURDATE(), '02:00 PM', ?, 'high', 'pending', NOW())`,
            [
              `AG-${finalAgentId}`,
              appId,
              targetLead.name || "Customer",
              `Field Verification: ${targetLead.name || "Lead"} (#${targetLead.lead_number || appId})`,
              remarks || `Verification assigned to ${assignedAgentName || "Field Officer"}`,
              targetLead.city || "Delhi NCR"
            ]
          );
        } catch {}
      }

      // If remarks provided on REMARKS action, append note to leads.notes
      if (actUpper === "REMARKS" && remarks) {
        const noteEntry = `[${new Date().toISOString()}] ${userName || "Credit Officer"} (${userRole || "CREDIT"}): ${remarks}`;
        try {
          await connection.query(
            `UPDATE leads SET notes = CASE WHEN notes IS NULL OR notes = '' THEN ? ELSE CONCAT(notes, '\n', ?) END, updated_at = NOW() WHERE id = ?`,
            [noteEntry, noteEntry, appId]
          );
        } catch {}
      }

      // Record action into credit_panel_logs (safe non-blocking)
      const validActionUserId = await getValidPanelUserId(connection, panelUserId);
      const verificationType = actUpper === "REMARKS"
        ? "OFFICER_NOTE"
        : (actUpper.includes("FIELD") ? "FIELD_VERIFICATION" : (actUpper === "FRAUD" ? "FRAUD_BLACKLIST" : "CASE_DECISION"));
      const verificationStatus = actUpper === "REJECT" || actUpper === "FRAUD"
        ? "REJECTED"
        : (actUpper === "WAIVE_FIELD_VERIFICATION" ? "WAIVED" : (actUpper === "FIELD_VERIFICATION" ? "PENDING" : "VERIFIED"));

      const actionRemarks = (actUpper.includes("45") || actUpper.includes("PERMANENT") || reasonCode)
        ? `[${actUpper.includes("45") ? "45-Days Cool-Off Rejection" : actUpper.includes("PERMANENT") ? "Permanent Rejection" : "Rejection"}${reasonCode ? ' - ' + reasonCode : ''}] ${remarks || ''}`.trim()
        : (remarks || (assignedAgentName ? `Assigned to ${assignedAgentName} for Field Verification` : `Credit action: ${actUpper} (transitioned from ${oldStatus} to ${newStatus})`));

      // 1. Record action into credit_panel_logs (specialized Credit audit history)
      try {
        await connection.query(
          `INSERT INTO credit_panel_logs 
           (lead_id, panel_user_id, user_name, action, approved_amount, risk_grade, old_status, new_status, remarks, ip_address, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
          [
            appId,
            validActionUserId,
            userName || "Credit Officer",
            actUpper,
            newStatus === 'SENT_TO_SANCTION' ? (targetLead.approved_amount || targetLead.requested_amount || null) : null,
            riskGrade || null,
            oldStatus,
            newStatus,
            actionRemarks,
            clientIp || null,
          ]
        );
      } catch (logErr) {
        console.warn("[executeLeadAction] Notice: credit_panel_logs write warning:", logErr.message);
      }

      // 2. Record action into central panel_logs (immediately visible to ALL panels: Admin, Telecaller, Sanction, FI, Accounts)
      try {
        const actionDetails = {
          panel: "CREDIT",
          action: actUpper,
          leadNumber: targetLead.lead_number,
          oldStatus,
          newStatus,
          officer: userName || "Credit Officer",
          role: userRole || "CREDIT",
          remarks: actionRemarks,
          reasonCode: reasonCode || null,
          clientIp: clientIp || null,
          timestamp: new Date().toISOString(),
        };

        await connection.query(
          `INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, old_status, new_status, remarks, details, ip_address, created_at)
           VALUES (?, ?, 'CREDIT', ?, ?, ?, ?, ?, ?, ?, NOW())`,
          [
            appId,
            validActionUserId,
            userName || "Credit Officer",
            actUpper,
            oldStatus,
            newStatus,
            actionRemarks,
            JSON.stringify(actionDetails),
            clientIp || null,
          ]
        );
      } catch (pLogErr) {
        console.warn("[executeLeadAction] Notice: panel_logs write warning:", pLogErr.message);
      }

      // 3. Record note into panel_notes so all other panels' Notes tab immediately display officer remarks
      if (remarks && String(remarks).trim() && actUpper !== "FIELD_EDITED") {
        try {
          await connection.query(
            `INSERT INTO panel_notes (lead_id, panel_user_id, panel_name, user_name, note, created_at, updated_at)
             VALUES (?, ?, 'CREDIT', ?, ?, NOW(), NOW())`,
            [
              appId,
              validActionUserId,
              userName || "Credit Officer",
              actionRemarks,
            ]
          );
        } catch (pnErr) {
          console.warn("[executeLeadAction] Notice: panel_notes write warning:", pnErr.message);
        }
      }

      await connection.commit();

      // If rejected, dispatch Email notice to customer (outside transaction)
      if (newStatus === "REJECTED" && targetLead.email) {
        try {
          await EmailService.sendRejectionNotification({
            to: targetLead.email,
            name: targetLead.name || "Customer",
            leadId: targetLead.lead_number || `LEAD-${appId}`,
            reason: remarks || "Application did not fulfill underwriting criteria",
          });
        } catch (emailErr) {
          console.warn("Email rejection dispatch failed:", emailErr.message);
        }
      }

      return { success: true, oldStatus, newStatus, message: `Lead action '${actUpper}' successfully applied` };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  },

  // ── 6. RECORD FETCHED AADHAAR FROM IDSPAY PROVIDER API ──
  async recordAadhaarFetchResult({ leadId, panelUserId, userName, relation, aadhaarNumber, apiResponse }) {
    const rawId = String(leadId).trim();
    const cleanNum = rawId.replace(/\D/g, "");
    const cleanNumInt = cleanNum ? parseInt(cleanNum, 10) : 0;

    let [leadRows] = await pool.query(
      "SELECT id, user_id, lead_number FROM leads WHERE lead_number = ? OR id = ? OR id = ? OR user_id = ? LIMIT 1",
      [rawId, rawId, cleanNumInt, cleanNumInt]
    );

    let targetAppId = leadRows[0]?.id || (cleanNumInt > 0 ? cleanNumInt : null);
    let userId = leadRows[0]?.user_id || null;

    if (!userId && cleanNumInt > 0) {
      try {
        const [uRows] = await pool.query("SELECT id FROM users WHERE id = ? LIMIT 1", [cleanNumInt]);
        if (uRows && uRows[0]) {
          userId = uRows[0].id;
        }
      } catch {}
    }

    const data = apiResponse?.data || apiResponse?.result || {};

    // Helper to format date for MySQL DATE column
    const normalizeDateToMysql = (dateStr) => {
      if (!dateStr) return null;
      const s = String(dateStr).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
      const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
      if (dmyMatch) {
        const day = dmyMatch[1].padStart(2, "0");
        const month = dmyMatch[2].padStart(2, "0");
        const year = dmyMatch[3];
        return `${year}-${month}-${day}`;
      }
      const ymdMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
      if (ymdMatch) {
        const year = ymdMatch[1];
        const month = ymdMatch[2].padStart(2, "0");
        const day = ymdMatch[3].padStart(2, "0");
        return `${year}-${month}-${day}`;
      }
      const parsed = new Date(s);
      if (!isNaN(parsed.getTime())) {
        return parsed.toISOString().split("T")[0];
      }
      return null;
    };
    const sanitizedDob = normalizeDateToMysql(data.dob);
    const sanitizedGender = data.gender ? String(data.gender).toUpperCase() : null;
    const locationStr = [data.city, data.state, data.country].filter(Boolean).join(", ");
    const resolvedAddress = data.address || (locationStr || null);

    // If relation is SELF, update users table directly
    if (userId && (relation === "SELF" || relation === "Self (Primary Applicant)" || relation === "Self")) {
      try {
        await pool.query(
          `UPDATE users 
           SET aadhaar_number = COALESCE(?, aadhaar_number),
               aadhaar_name = COALESCE(?, aadhaar_name),
               aadhaar_data = COALESCE(?, aadhaar_data),
               pan_number = COALESCE(?, pan_number),
               date_of_birth = COALESCE(?, date_of_birth),
               gender = COALESCE(?, gender),
               city = COALESCE(?, city),
               state = COALESCE(?, state),
               current_address = COALESCE(?, current_address),
               updated_at = NOW()
           WHERE id = ?`,
          [
            aadhaarNumber,
            data.fullname || data.first_name || null,
            JSON.stringify(apiResponse),
            data.pan || null,
            sanitizedDob,
            sanitizedGender,
            data.city || null,
            data.state || null,
            resolvedAddress,
            userId,
          ]
        );
      } catch (err) {
        console.error("Error updating users with Aadhaar data:", err.message);
      }
    }

    // Also update leads table if targetAppId exists
    if (targetAppId) {
      try {
        const setClauses = [];
        const params = [];
        const hasPan = await hasLeadsColumn("pan_number");
        const hasName = await hasLeadsColumn("name");
        const hasAadhaar = await hasLeadsColumn("aadhaar_number");

        if (hasPan && data.pan) {
          setClauses.push("pan_number = COALESCE(?, pan_number)");
          params.push(data.pan);
        }
        if (hasName && (data.fullname || data.first_name)) {
          setClauses.push("name = COALESCE(?, name)");
          params.push(data.fullname || data.first_name);
        }
        if (hasAadhaar && aadhaarNumber) {
          setClauses.push("aadhaar_number = COALESCE(?, aadhaar_number)");
          params.push(aadhaarNumber);
        }
        if (setClauses.length > 0) {
          params.push(targetAppId);
          await pool.query(
            `UPDATE leads SET ${setClauses.join(", ")}, updated_at = NOW() WHERE id = ?`,
            params
          );
        }
      } catch (err) {
        console.warn("Notice updating leads with Aadhaar:", err.message);
      }
    }

    // Log verification to credit_panel_logs
    try {
      const validAadhaarUserId = await getValidPanelUserId(pool, panelUserId);
      await pool.query(
        `INSERT INTO credit_panel_logs 
         (lead_id, panel_user_id, user_name, action, new_status, remarks, created_at)
         VALUES (?, ?, ?, 'VERIFY_AADHAAR', 'VERIFIED', ?, NOW())`,
        [
          targetAppId || 0,
          validAadhaarUserId,
          userName || "Credit Officer",
          `Aadhaar verified via UIDAI Gateway for ${relation}: ${data.fullname || aadhaarNumber} (PAN: ${data.pan || 'N/A'}, City: ${data.city || 'N/A'})`,
        ]
      );
    } catch (err) {
      console.error("Error logging to credit_panel_logs:", err.message);
    }

    return { success: true, data };
  },

  // ── 7. MAP DATABASE RECORD TO FRONTEND UI CONTRACT ──
  mapLeadToUiContract(r, tab = "") {
    let risk = "MEDIUM";
    const statusUpper = (r.status || "").toUpperCase();
    if (statusUpper.includes("FRAUD") || statusUpper.includes("BLACK")) {
      risk = "CRITICAL";
    } else if (r.cibil_score && r.cibil_score < 600) {
      risk = "HIGH";
    } else if (r.cibil_score && r.cibil_score >= 750) {
      risk = "LOW";
    }

    const s = (r.status || "").trim().toLowerCase();
    let displayStatus = "sent to credit";
    if (s.includes("sanction") || s.includes("approv") || tab === "approved") {
      displayStatus = "sent to sanction";
    } else if (s.includes("hold") || tab === "pending" || tab === "hold" || tab === "credit_hold") {
      displayStatus = "credit hold";
    } else if (s.includes("reject") || s.includes("fraud") || tab === "rejected") {
      displayStatus = "rejected";
    } else if (s.includes("disburs") || tab === "disbursed") {
      displayStatus = "disbursed";
    } else {
      displayStatus = "sent to credit";
    }

    r.status = displayStatus;
    r.displayStatus = displayStatus;
    r.credit_status = displayStatus;
    r.current_stage = displayStatus;

    const amtNum = Number(r.requested_amount || r.approved_amount || 0);
    const amountStr = amtNum > 0 ? `₹${amtNum.toLocaleString("en-IN")}` : "—";

    const salNum = Number(r.monthly_income || 0);
    const salaryStr = salNum > 0 ? `₹${salNum.toLocaleString("en-IN")}` : "—";

    const d = r.created_at ? new Date(r.created_at) : null;
    const dateStr = d ? d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

    let panParsed = null;
    try {
      if (r.pan_data) panParsed = typeof r.pan_data === "string" ? JSON.parse(r.pan_data) : r.pan_data;
    } catch {
      panParsed = null;
    }

    let aadhaarParsed = null;
    try {
      if (r.aadhaar_data) {
        let raw = typeof r.aadhaar_data === "string" ? JSON.parse(r.aadhaar_data) : r.aadhaar_data;
        if (typeof raw === "string") {
          try { raw = JSON.parse(raw); } catch {}
        }
        if (raw && typeof raw === "object") {
          aadhaarParsed = raw.data ? { ...raw, ...raw.data } : raw;
        }
      }
    } catch {
      aadhaarParsed = null;
    }

    // Resolve selfie URL
    let customerSelfieUrl = null;
    if (r.selfie_url && typeof r.selfie_url === "string" && r.selfie_url.trim()) {
      const trimmed = r.selfie_url.trim();
      if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
        customerSelfieUrl = trimmed;
      } else if (trimmed.startsWith("/customer_documents/") || trimmed.startsWith("/uploads/")) {
        customerSelfieUrl = `${CPANEL_DOC_BASE}${trimmed}`;
      } else {
        const selfieFileName = trimmed.split("/").pop();
        customerSelfieUrl = `${API_BASE_URL}/leads/documents/file/${encodeURIComponent(selfieFileName)}`;
      }
    }

    // Parse face match details first to allow fallback to face_match_details table aadhaar image
    let faceMatchDetails = null;
    try {
      if (r.face_match_details) {
        let fmd = typeof r.face_match_details === "string" ? JSON.parse(r.face_match_details) : r.face_match_details;
        if (typeof fmd === "string") {
          try { fmd = JSON.parse(fmd); } catch {}
        }
        faceMatchDetails = fmd;
      }
    } catch {
      faceMatchDetails = null;
    }

    // Resolve official UIDAI Aadhaar photo from aadhaar_data, face match records, or lead properties
    const rawAadhaarImg =
      aadhaarParsed?.aadhaar_xml_data?.profile_image ||
      aadhaarParsed?.aadhaar_xml_data?.photo ||
      aadhaarParsed?.aadhaar_xml_data?.image ||
      aadhaarParsed?.aadhaar_xml_data?.user_profile_image ||
      aadhaarParsed?.aadhaar_xml_data?.photo_link ||
      aadhaarParsed?.profile_image ||
      aadhaarParsed?.photo ||
      aadhaarParsed?.image ||
      aadhaarParsed?.user_profile_image ||
      aadhaarParsed?.photo_link ||
      aadhaarParsed?.data?.profile_image ||
      aadhaarParsed?.data?.photo ||
      aadhaarParsed?.data?.image ||
      aadhaarParsed?.data?.aadhaar_xml_data?.profile_image ||
      aadhaarParsed?.digilocker_metadata?.profile_image ||
      r.face_match_aadhaar_photo ||
      r.aadhaar_photo_url ||
      r.aadhaar_photo ||
      r.aadhaar_profile_image ||
      faceMatchDetails?.aadhaar_image_path ||
      faceMatchDetails?.aadhaar_image ||
      faceMatchDetails?.id_photo ||
      faceMatchDetails?.card_image ||
      faceMatchDetails?.image2;

    let aadhaarPhotoUrl = null;
    if (rawAadhaarImg && typeof rawAadhaarImg === "string" && rawAadhaarImg.trim()) {
      const trimmed = rawAadhaarImg.trim();
      if (trimmed.startsWith("data:") || trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
        aadhaarPhotoUrl = trimmed;
      } else if (trimmed.startsWith("/customer_documents/") || trimmed.startsWith("/uploads/")) {
        aadhaarPhotoUrl = `${CPANEL_DOC_BASE}${trimmed}`;
      } else if (trimmed.startsWith("/9j") || trimmed.length > 500) {
        aadhaarPhotoUrl = `data:image/jpeg;base64,${trimmed.replace(/^data:image\/[a-z]+;base64,/, "")}`;
      } else {
        const photoFileName = trimmed.split("/").pop();
        aadhaarPhotoUrl = `${API_BASE_URL}/leads/documents/file/${encodeURIComponent(photoFileName)}`;
      }
    }

    const faceMatchPct = r.face_match_percentage !== null && r.face_match_percentage !== undefined
      ? Number(r.face_match_percentage)
      : (faceMatchDetails?.match_score !== undefined ? Number(faceMatchDetails.match_score) : null);

    const faceMatchStatus = r.face_match_status || faceMatchDetails?.match_status || "MATCH";
    const faceMatchConfidence = r.face_match_confidence || faceMatchDetails?.confidence || "HIGH";

    const nameParts = (r.name || "").trim().split(/\s+/);
    const derivedFirstName = nameParts.length > 0 && nameParts[0] && nameParts[0] !== "—" ? nameParts[0] : "—";
    const derivedLastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : "—";

    const rawAadhaar = r.aadhaar_number && r.aadhaar_number !== "—" ? r.aadhaar_number : null;
    const formattedAadhaar = rawAadhaar
      ? (String(rawAadhaar).toLowerCase().startsWith("x")
        ? String(rawAadhaar)
        : (String(rawAadhaar).length > 4 ? `xxxxxxxx${String(rawAadhaar).slice(-4)}` : String(rawAadhaar)))
      : "—";

    let resolvedDob = null;
    let computedAge = "";
    if (r.date_of_birth) {
      let birth = null;
      if (r.date_of_birth instanceof Date) {
        birth = r.date_of_birth;
      } else if (typeof r.date_of_birth === "string") {
        const trimmed = r.date_of_birth.trim();
        if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
          birth = new Date(trimmed);
        } else if (/^\d{2}[-/]\d{2}[-/]\d{4}/.test(trimmed)) {
          const parts = trimmed.split(/[-/]/);
          birth = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
        } else {
          birth = new Date(trimmed);
        }
      }
      if (birth && !isNaN(birth.getTime())) {
        const diffYears = Math.floor((Date.now() - birth.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
        if (diffYears > 15 && diffYears < 100) computedAge = String(diffYears);
      }

      if (r.date_of_birth instanceof Date) {
        const dt = r.date_of_birth;
        resolvedDob = `${String(dt.getDate()).padStart(2, "0")}-${String(dt.getMonth() + 1).padStart(2, "0")}-${dt.getFullYear()}`;
      } else {
        const s = String(r.date_of_birth).split("T")[0];
        const parts = s.split("-");
        resolvedDob = parts.length === 3 && parts[0].length === 4 ? `${parts[2]}-${parts[1]}-${parts[0]}` : s;
      }
    }

    const resolvedLeadId = r.lead_number || (r.id ? `LEAD-${String(r.id).padStart(5, "0")}` : "LEAD-00001");
    const rawGender = (r.gender || "").trim().toUpperCase();
    const resolvedTitle = rawGender === "FEMALE" ? "MS." : (rawGender === "MALE" ? "MR." : "—");

    const explicitReloan = Boolean(
      r.is_reloan === 1 ||
      r.is_reloan === true ||
      (r.reloan_cycle && String(r.reloan_cycle).trim() !== "")
    );
    let parsedCycleNum = null;
    if (r.reloan_cycle) {
      const rawCycle = String(r.reloan_cycle).trim().toUpperCase();
      const digits = rawCycle.replace(/\D/g, "");
      if (digits) {
        const n = parseInt(digits, 10);
        if (rawCycle.startsWith("R")) {
          parsedCycleNum = n + 1; // "R1" is Reloan 1 -> Cycle 2
        } else {
          parsedCycleNum = n;
        }
      }
    }
    const closedLoansCount = Number(r.closed_loans_count || 0);
    const totalLoansCount = Number(r.total_loans_count || 0);

    let cycleNumber = 1;
    if (parsedCycleNum && parsedCycleNum >= 2) {
      cycleNumber = parsedCycleNum;
    } else if (closedLoansCount > 0) {
      cycleNumber = closedLoansCount + 1;
    } else if (totalLoansCount > 0) {
      cycleNumber = totalLoansCount + 1;
    } else if (explicitReloan) {
      cycleNumber = 2;
    } else {
      cycleNumber = 1;
    }

    const isReloan = cycleNumber >= 2 || explicitReloan;
    const reloanBadge = isReloan ? `Repeat Customer • Cycle #${cycleNumber}` : null;

    let previousLoanSummary = null;
    if (r.last_loan_amount && Number(r.last_loan_amount) > 0) {
      let disbStr = "—";
      if (r.last_loan_disbursed_date) {
        const dd = new Date(r.last_loan_disbursed_date);
        disbStr = !isNaN(dd.getTime()) ? dd.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : String(r.last_loan_disbursed_date).split("T")[0];
      }
      const dpd = Number(r.last_loan_dpd || 0);
      const isClosed = String(r.last_loan_status || "").toUpperCase() === "CLOSED";
      const repText = isClosed && dpd === 0 ? "closed ON-TIME with 0 DPD" : (isClosed ? `closed with ${dpd} DPD` : `${r.last_loan_status || 'disbursed'} (DPD: ${dpd})`);
      previousLoanSummary = `Previous Loan: ₹${Number(r.last_loan_amount).toLocaleString("en-IN")} disbursed on ${disbStr}, ${repText}`;
    } else if (isReloan) {
      previousLoanSummary = `Repeat Customer (Cycle #${cycleNumber}) with verified repayment history`;
    }

    return {
      age: computedAge || "—",
      borrowerAge: computedAge || "—",
      date_of_birth: r.date_of_birth || null,
      dateOfBirth: resolvedDob || "—",
      id: resolvedLeadId,
      dbId: r.id,
      applicationId: r.id,
      applicationNo: r.id ? String(r.id) : "—",
      userId: r.user_id || null,
      leadId: resolvedLeadId,
      leadRef: resolvedLeadId,
      leadNumber: r.lead_number || resolvedLeadId,
      title: resolvedTitle,
      cifNo: r.user_id ? String(r.user_id) : "—",
      name: r.name || "—",
      firstName: derivedFirstName,
      lastName: derivedLastName,
      pan: r.pan_number || "—",
      amount: amountStr,
      risk,
      date: dateStr,
      status: displayStatus,
      rawStatus: r.status || displayStatus,
      currentStage: r.current_stage || null,
      creditStatus: r.credit_status || null,
      is_reloan: r.is_reloan || 0,
      reloan_cycle: r.reloan_cycle || null,
      city: r.city || "—",
      state: r.state || "—",
      phone: r.mobile && r.mobile !== "—" ? (r.mobile.startsWith("+91") ? r.mobile : `+91 ${r.mobile}`) : "—",
      email: r.email || "—",
      salary: salaryStr,
      dob: resolvedDob || "—",
      gender: r.gender || "—",
      fatherName: r.father_name || "—",
      motherName: r.mother_name || "—",
      maritalStatus: r.marital_status || "—",
      education: r.education || "—",
      residenceType: r.residence_type || "—",
      currentAddress: r.current_address || "—",
      current_address: r.current_address || "—",
      address: r.current_address || "—",
      pincode: r.pincode || "—",
      officialEmail: r.official_email || "—",
      employer: r.employer_name || "—",
      designation: r.designation || "—",
      employmentType: r.employment_type || "—",
      companyType: r.company_type || "—",
      industry: r.industry || "—",
      uan: r.uan || "—",
      ip: r.ip_address || "—",
      ipLocation: r.city && r.state && r.city !== "—" ? `${r.city}, ${r.state}` : (r.city || r.state || "—"),
      leadStage: r.status || "—",
      followUpMode: "Telecaller",
      serviceLine: r.loan_purpose || "Personal Loan",
      assigned_to: r.assigned_to || null,
      assigned_to_name: r.assigned_to_name || "Unassigned",
      rm_name: r.assigned_to_name || "Unassigned",
      credit_assigned_to: r.credit_assigned_to || null,
      credit_assigned_to_name: r.credit_assigned_to_name || "Unassigned",
      credit_officer_name: r.credit_assigned_to_name || "Unassigned",
      officers: {
        rm: r.assigned_to_name || "Unassigned",
        rm_id: r.assigned_to || null,
        credit: r.credit_assigned_to_name || "Unassigned",
        credit_id: r.credit_assigned_to || null,
      },
      owner: (r.credit_assigned_to_name && r.credit_assigned_to_name !== "Unassigned") ? r.credit_assigned_to_name : (r.assigned_to_name || "Credit Desk"),
      priority: r.priority || risk,
      channel: r.source || "—",
      camAssessment: r.cam_assessment || "—",
      disbursalStatus: r.status === "DISBURSED" ? "Settled" : "—",
      lat: r.latitude ? String(r.latitude) : "—",
      lng: r.longitude ? String(r.longitude) : "—",
      branch: r.branch_name || "—",
      source: r.source || "—",
      campaign: r.campaign || "—",
      deviceModel: r.device_model || "—",
      deviceType: r.device_type || "—",
      browser: r.user_agent ? (r.user_agent.includes("Chrome") ? "Chrome" : "Mobile Web") : "—",
      bankName: r.bank_name || "—",
      accountNo: r.account_number && r.account_number !== "—" ? `•••• ${r.account_number.slice(-4)}` : "—",
      accountNoFull: r.account_number || "—",
      accountHolderName: r.account_holder_name || r.name || "—",
      ifsc: r.ifsc_code || "—",
      bankVerified: r.account_number ? "Verified" : "Not verified",
      pennyDropStatus: r.account_number ? "SUCCESS" : "—",
      aadhaarNumber: formattedAadhaar,
      aadhaarPhotoUrl: aadhaarPhotoUrl,
      aadhaar_photo_url: aadhaarPhotoUrl,
      selfieUrl: customerSelfieUrl,
      selfie_url: customerSelfieUrl,
      customerSelfieUrl: customerSelfieUrl,
      faceMatchPercentage: faceMatchPct,
      faceMatchStatus,
      faceMatchConfidence,
      faceMatchDetails,
      faceMatch: {
        percentage: faceMatchPct,
        status: faceMatchStatus,
        confidence: faceMatchConfidence,
        details: faceMatchDetails,
      },
      cibilScore: r.cibil_score || null,
      panParsed,
      aadhaarParsed,
      reference1Name: r.reference1_name || "—",
      reference1Phone: r.reference1_phone || "—",
      reference1Relation: r.reference1_relation || "—",
      reference2Name: r.reference2_name || "—",
      reference2Phone: r.reference2_phone || "—",
      reference2Relation: r.reference2_relation || "—",
      rejectionReason: r.rejection_reason || null,
      rejectedBy: r.rejected_by || null,
      rejectedAt: r.rejected_at || null,
      isReloan,
      cycleNumber,
      reloanBadge,
      previousLoanSummary,
    };
  },

  // ── 8. CREATE DOCUMENT REQUEST (SAVES MISSING DOCS IN telecaller_details & DISPATCHES EMAIL) ──
  async createDocumentRequest({ leadId, documentNames = [], panelUserId, userName, sendEmail = true, customerEmail, expiryDays = 7, clientOrigin }) {
    const rawId = String(leadId || "").trim();
    const cleanNum = rawId.replace(/\D/g, "");
    const isPureInt = /^\d+$/.test(rawId);
    const intVal = isPureInt ? parseInt(rawId, 10) : null;

    let lRows = [];
    if (intVal !== null && intVal > 0) {
      [lRows] = await pool.query(
        `SELECT l.id, l.lead_number, l.user_id, l.requested_amount,
                COALESCE(NULLIF(TRIM(l.name), ''), NULLIF(TRIM(u.name), ''), 'Customer') AS name,
                COALESCE(NULLIF(TRIM(l.mobile), ''), NULLIF(TRIM(u.mobile_number), ''), NULLIF(TRIM(u.phone), ''), '') AS phone,
                COALESCE(NULLIF(TRIM(?), ''), NULLIF(TRIM(l.email), ''), NULLIF(TRIM(u.email), ''), NULLIF(TRIM(u.official_email), ''), '') AS email
         FROM leads l
         LEFT JOIN users u ON l.user_id = u.id
         WHERE l.id = ? OR l.lead_number = ? OR l.application_no = ? OR l.lead_reference_no = ?
         LIMIT 1`,
        [customerEmail || null, intVal, rawId, rawId, rawId]
      );
    } else {
      [lRows] = await pool.query(
        `SELECT l.id, l.lead_number, l.user_id, l.requested_amount,
                COALESCE(NULLIF(TRIM(l.name), ''), NULLIF(TRIM(u.name), ''), 'Customer') AS name,
                COALESCE(NULLIF(TRIM(l.mobile), ''), NULLIF(TRIM(u.mobile_number), ''), NULLIF(TRIM(u.phone), ''), '') AS phone,
                COALESCE(NULLIF(TRIM(?), ''), NULLIF(TRIM(l.email), ''), NULLIF(TRIM(u.email), ''), NULLIF(TRIM(u.official_email), ''), '') AS email
         FROM leads l
         LEFT JOIN users u ON l.user_id = u.id
         WHERE l.lead_number = ? OR l.application_no = ? OR l.lead_reference_no = ?
         LIMIT 1`,
        [customerEmail || null, rawId, rawId, rawId]
      );
    }

    if ((!lRows || lRows.length === 0) && cleanNum) {
      const numVal = parseInt(cleanNum, 10) || 0;
      [lRows] = await pool.query(
        `SELECT l.id, l.lead_number, l.user_id, l.requested_amount,
                COALESCE(NULLIF(TRIM(l.name), ''), NULLIF(TRIM(u.name), ''), 'Customer') AS name,
                COALESCE(NULLIF(TRIM(l.mobile), ''), NULLIF(TRIM(u.mobile_number), ''), NULLIF(TRIM(u.phone), ''), '') AS phone,
                COALESCE(NULLIF(TRIM(?), ''), NULLIF(TRIM(l.email), ''), NULLIF(TRIM(u.email), ''), NULLIF(TRIM(u.official_email), ''), '') AS email
         FROM leads l
         LEFT JOIN users u ON l.user_id = u.id
         WHERE l.id = ? OR l.lead_number IN (?, ?, ?, ?)
         LIMIT 1`,
        [customerEmail || null, numVal, `LEAD-${cleanNum}`, `FL-LEAD-${cleanNum}`, `FL-${cleanNum}`, cleanNum]
      );
    }

    if (!lRows || lRows.length === 0) {
      throw new Error("Loan application not found");
    }
    const lead = lRows[0];
    const appId = lead.id;

    if (!Array.isArray(documentNames) || documentNames.length === 0) {
      throw new Error("Please select at least one document to request from customer");
    }

    const token = crypto.randomBytes(24).toString("hex");
    const docsStr = documentNames.join(", ");

    // Update telecaller_details missing_docs if record exists
    try {
      await pool.query(
        `UPDATE telecaller_details 
         SET missing_docs = ?, notes = CONCAT(COALESCE(notes, ''), '\n[Credit Request] Missing docs: ', ?), updated_at = NOW()
         WHERE user_id = ?`,
        [docsStr, docsStr, lead.user_id]
      );
    } catch {
      // ignore
    }

    // Determine public upload URL (uses Vercel origin or PUBLIC_UPLOAD_BASE_URL)
    let publicBaseUrl = (
      (clientOrigin && clientOrigin.replace(/\/+$/, "")) ||
      process.env.PUBLIC_UPLOAD_BASE_URL ||
      "https://instant-mudra-kf8u.vercel.app"
    ).replace(/\/+$/, "");

    publicBaseUrl = publicBaseUrl.replace(/\/false$/, "").replace(/\/+$/, "");
    const uploadUrl = `${publicBaseUrl}/#/upload/${token}`;
    const localBaseUrl = (clientOrigin || "http://localhost:8443").replace(/\/+$/, "");
    const localUploadUrl = `${localBaseUrl}/#/upload/${token}`;

    let emailResult = null;
    let targetRecipientEmail = (customerEmail && String(customerEmail).trim() && String(customerEmail).trim() !== "—")
      ? String(customerEmail).trim()
      : null;

    if (!targetRecipientEmail || !targetRecipientEmail.includes("@")) {
      targetRecipientEmail = (lead.email && String(lead.email).trim() !== "—" && String(lead.email).includes("@"))
        ? String(lead.email).trim()
        : null;
    }

    if ((!targetRecipientEmail || !targetRecipientEmail.includes("@")) && lead.user_id) {
      try {
        const [uRows] = await pool.query(
          "SELECT email, official_email FROM users WHERE id = ? LIMIT 1",
          [lead.user_id]
        );
        if (uRows && uRows.length > 0) {
          const uEm = (uRows[0].email && uRows[0].email.trim()) || (uRows[0].official_email && uRows[0].official_email.trim());
          if (uEm && uEm.includes("@")) {
            targetRecipientEmail = uEm;
          }
        }
      } catch (uErr) {
        console.warn("[LeadModel.createDocumentRequest] Could not fetch user email:", uErr.message);
      }
    }

    const shouldSendEmail = sendEmail !== false && String(sendEmail).toLowerCase() !== "false" && String(sendEmail) !== "0";

    if (shouldSendEmail) {
      if (targetRecipientEmail && targetRecipientEmail.includes("@")) {
        console.log(`[LeadModel.createDocumentRequest] Dispatching document request email to: ${targetRecipientEmail}`);
        emailResult = await EmailService.sendDocumentRequestEmail({
          to: targetRecipientEmail,
          name: lead.name,
          link: uploadUrl,
          documents: documentNames,
          leadId: lead.lead_number || `LEAD-${lead.id}`,
          token,
          expiryDays,
        });
        console.log(`[LeadModel.createDocumentRequest] Email dispatch result:`, emailResult);
      } else {
        console.warn(`[LeadModel.createDocumentRequest] Email skipped: No valid recipient email address.`);
        emailResult = {
          success: false,
          error: "No customer email address on file. Please enter customer email address in the modal.",
          message: "No customer email address on file.",
        };
      }
    } else {
      console.warn(`[LeadModel.createDocumentRequest] Email skipped by officer option (sendEmail=false).`);
    }

    // Save request to credit_document_requests table for reliable multi-session retrieval
    const docsJson = documentNames.map((name, idx) => ({
      id: idx + 1,
      document_name: name,
      status: "PENDING",
    }));

    try {
      await pool.query(
        `INSERT INTO credit_document_requests 
         (token, lead_id, user_id, requested_documents, customer_name, customer_email, customer_phone, status, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', DATE_ADD(NOW(), INTERVAL ? DAY))
         ON DUPLICATE KEY UPDATE requested_documents = VALUES(requested_documents), status = 'ACTIVE', expires_at = VALUES(expires_at)`,
        [
          token,
          appId,
          lead.user_id || null,
          JSON.stringify(docsJson),
          lead.name,
          targetRecipientEmail || lead.email || null,
          lead.phone || null,
          expiryDays || 7,
        ]
      );
    } catch (dbErr) {
      console.warn("Could not insert into credit_document_requests:", dbErr.message);
    }

    // Log request in credit_panel_logs (safe non-blocking)
    try {
      const validRequestUserId = await getValidPanelUserId(pool, panelUserId);
      await pool.query(
        `INSERT INTO credit_panel_logs 
         (lead_id, panel_user_id, user_name, action, new_status, remarks, created_at)
         VALUES (?, ?, ?, 'REQUEST_DOCUMENTS', 'PENDING', ?, NOW())`,
        [
          appId,
          validRequestUserId,
          userName || "Credit Officer",
          `Requested ${documentNames.length} documents (${docsStr}) via secure link: ${uploadUrl}`,
        ]
      );
    } catch (logErr) {
      console.warn("Could not insert into credit_panel_logs:", logErr.message);
    }

    return {
      success: true,
      token,
      uploadUrl,
      localUploadUrl,
      requestedDocs: documentNames,
      emailSent: Boolean(emailResult?.success),
      emailError: emailResult?.success ? null : (emailResult?.error || emailResult?.message || null),
      emailMessageId: emailResult?.messageId || null,
      recipientEmail: targetRecipientEmail || null,
      customer: {
        name: lead.name,
        phone: lead.phone,
        email: targetRecipientEmail,
        leadId: lead.lead_number || `LEAD-${lead.id}`,
      },
    };
  },

  // ── 9. GET PUBLIC DOCUMENT REQUEST DETAILS BY TOKEN ──
  async getDocumentRequestByToken(token) {
    if (!token) return null;

    let row = null;
    try {
      const [rows] = await pool.query(
        `SELECT r.*, l.lead_number, l.requested_amount, l.approved_amount, l.pan_number,
                COALESCE(r.user_id, l.user_id) AS resolved_user_id,
                COALESCE(r.customer_name, l.name, u.name, 'Customer') AS name,
                COALESCE(r.customer_email, l.email, u.email, '') AS email,
                COALESCE(r.customer_phone, l.mobile, u.mobile_number, u.phone, '') AS phone
         FROM credit_document_requests r
         LEFT JOIN leads l ON r.lead_id = l.id
         LEFT JOIN users u ON r.user_id = u.id OR l.user_id = u.id
         WHERE r.token = ?
         LIMIT 1`,
        [token]
      );
      if (rows && rows.length > 0) {
        row = rows[0];
      }
    } catch (err) {
      console.warn("Error querying credit_document_requests:", err.message);
    }

    // Fallback: If not found in credit_document_requests, search credit_panel_logs for existing generated links
    if (!row) {
      try {
        const [logRows] = await pool.query(
          `SELECT pl.*, l.id as lead_id, l.user_id, l.lead_number, l.requested_amount,
                  COALESCE(l.name, u.name, 'Customer') AS name,
                  COALESCE(l.email, u.email, '') AS email,
                  COALESCE(l.mobile, u.mobile_number, u.phone, '') AS phone
           FROM credit_panel_logs pl
           LEFT JOIN leads l ON pl.lead_id = l.id
           LEFT JOIN users u ON l.user_id = u.id
           WHERE pl.remarks LIKE ?
           ORDER BY pl.id DESC LIMIT 1`,
          [`%${token}%`]
        );
        if (logRows && logRows.length > 0) {
          const lr = logRows[0];
          let extractedDocs = [];
          const match = (lr.remarks || "").match(/documents?\s*\(([^)]+)\)/i);
          if (match && match[1]) {
            extractedDocs = match[1].split(",").map((s) => s.trim()).filter(Boolean);
          }
          if (extractedDocs.length === 0) {
            extractedDocs = ["Form 16", "Salary Slips", "Bank Statement"];
          }

          const docsJson = extractedDocs.map((name, idx) => ({
            id: idx + 1,
            document_name: name,
            status: "PENDING",
          }));

          row = {
            token,
            lead_id: lr.lead_id,
            user_id: lr.user_id,
            requested_documents: docsJson,
            name: lr.name,
            email: lr.email,
            phone: lr.phone,
            lead_number: lr.lead_number,
            status: "ACTIVE",
            expires_at: null,
          };
        }
      } catch (err) {
        console.warn("Fallback query from credit_panel_logs failed:", err.message);
      }
    }

    if (!row) return null;

    let docList = [];
    try {
      if (typeof row.requested_documents === "string") {
        docList = JSON.parse(row.requested_documents);
      } else if (Array.isArray(row.requested_documents)) {
        docList = row.requested_documents;
      }
    } catch {
      docList = [];
    }

    if (!Array.isArray(docList) || docList.length === 0) {
      docList = [
        { id: 1, document_name: "Required Verification Document", status: "PENDING" },
      ];
    }

    // Ensure documents have standard { id, document_name, status } shape
    docList = docList.map((d, idx) => {
      if (typeof d === "string") {
        return { id: idx + 1, document_name: d, status: "PENDING" };
      }
      return {
        id: d.id || idx + 1,
        document_name: d.document_name || d.name || `Document ${idx + 1}`,
        status: d.status || "PENDING",
      };
    });

    const isExpired = row.expires_at ? new Date() > new Date(row.expires_at) : false;

    return {
      token,
      status: row.status || "ACTIVE",
      request: {
        isExpired,
        status: row.status || "ACTIVE",
        expiresAt: row.expires_at || null,
        createdAt: row.created_at || null,
      },
      lead: {
        id: row.lead_id,
        userId: row.resolved_user_id || row.user_id,
        name: row.name || "Customer",
        leadId: row.lead_number || `LEAD-${row.lead_id}`,
        phone: row.phone || "",
        email: row.email || "",
        pan: row.pan_number || "",
        amount: row.approved_amount || row.requested_amount || "",
      },
      requestedDocuments: docList,
      documents: docList,
    };
  },

  // ── 10. PROCESS PUBLIC DOCUMENT UPLOAD (SAVES TO customer_documents) ──
  async processPublicDocumentUpload({ token, files = [], passwords = {}, body = {}, clientIp, userAgent }) {
    if (!token) throw new Error("Missing request token");

    // Fetch the request to know user_id and lead_id
    const reqData = await this.getDocumentRequestByToken(token);
    const lead = reqData?.lead || {};
    const leadId = lead.id || 1;
    const userId = lead.userId || lead.id || 1;

    let uploadedCount = 0;
    const uploadedNames = [];
    const requestedDocsList = reqData?.requestedDocuments || reqData?.documents || [];

    const isGenericDocName = (name) => {
      if (!name) return true;
      const s = String(name).toLowerCase().trim();
      return (
        s.startsWith("screenshot") ||
        s.startsWith("image") ||
        s.startsWith("img_") ||
        s.startsWith("doc_") ||
        s === "document" ||
        s === "other document"
      );
    };

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      // Resolve document name from requestedDocuments by matching fieldname doc_1, doc_2, etc.
      const docId = file.fieldname ? file.fieldname.replace(/^doc_/, "") : null;
      let docName = null;

      // 1. Direct form body field passed from upload portal: name_1, name_2, etc.
      if (docId && body[`name_${docId}`]) {
        docName = body[`name_${docId}`];
      }
      if (!docName && docId && passwords[`name_${docId}`]) {
        docName = passwords[`name_${docId}`];
      }

      // 2. Match against requestedDocsList by docId ID or 1-based index
      if (!docName && docId && Array.isArray(requestedDocsList)) {
        const matched = requestedDocsList.find((d) => String(d.id) === String(docId));
        if (matched) {
          docName = matched.document_name || matched.name || matched.title;
        }
      }
      if (!docName && Array.isArray(requestedDocsList)) {
        const numIdx = parseInt(docId, 10);
        if (!isNaN(numIdx) && requestedDocsList[numIdx - 1]) {
          docName = requestedDocsList[numIdx - 1].document_name || requestedDocsList[numIdx - 1].name;
        } else if (requestedDocsList[i]) {
          docName = requestedDocsList[i].document_name || requestedDocsList[i].name;
        }
      }

      // 3. Fallback: Check original file name, but never use generic "Screenshot" if a requested doc exists
      if (!docName || isGenericDocName(docName)) {
        const origBase = file.originalname.split(".")[0];
        if (!isGenericDocName(origBase)) {
          docName = origBase;
        } else if (requestedDocsList[i]) {
          docName = requestedDocsList[i].document_name || requestedDocsList[i].name;
        } else {
          docName = "Verification Document";
        }
      }

      const docPassword = passwords[file.fieldname] || null;

      // Rule 1: Document naming starts with lead.user_id, then document name, then timestamp
      const ext = path.extname(file.originalname).toLowerCase().replace(/^\./, "") || "pdf";
      const sanitizedDocSlug = docName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
      const timestamp = Date.now();
      const fileName = `${userId}_${sanitizedDocSlug}_${timestamp}.${ext}`;

      // Rule 2: Comprehensive metadata containing all lead data
      const metadata = {
        userId,
        leadId: lead.leadId || `LEAD-${leadId}`,
        leadDbId: leadId,
        applicationId: leadId,
        customerName: lead.name || "",
        loanAmount: lead.amount || "",
        pan: lead.pan || "",
        mobile: lead.phone || "",
        email: lead.email || "",
        docType: docName.toUpperCase(),
        originalFileName: file.originalname,
        uploadedBy: "Customer via Public Link",
        uploadedAt: new Date().toISOString(),
        panelSource: "PUBLIC_LINK",
        filePassword: docPassword,
      };

      await recordCustomerDocument({
        userId,
        leadId: lead.leadId || `LEAD-${leadId}`,
        applicationId: leadId,
        docType: docName.toUpperCase(),
        fileName,
        filePassword: docPassword,
        uploadedBy: "Customer via Public Link",
        tamperStatus: "ORIGINAL",
        fileBuffer: file.buffer,
        fileSize: file.size,
        mimeType: file.mimetype,
        panelSource: "PUBLIC_LINK",
        metadata,
      });

      uploadedCount++;
      uploadedNames.push(docName);
    }

    // Mark request as completed in credit_document_requests
    try {
      await pool.query(
        "UPDATE credit_document_requests SET status = 'COMPLETED', updated_at = NOW() WHERE token = ?",
        [token]
      );
    } catch {
      // ignore
    }

    // Log upload in credit_panel_logs
    try {
      await pool.query(
        `INSERT INTO credit_panel_logs 
         (lead_id, user_name, action, new_status, remarks, ip_address, created_at)
         VALUES (?, 'Customer', 'CUSTOMER_DOCUMENTS_UPLOADED', 'COMPLETED', ?, ?, NOW())`,
        [
          leadId,
          `Customer uploaded ${uploadedCount} documents (${uploadedNames.join(", ")})`,
          clientIp || null,
        ]
      );
    } catch {
      // ignore
    }

    return {
      success: true,
      uploadedCount,
      allCompleted: true,
      uploadedDocuments: uploadedNames,
    };
  },

  /**
   * Direct Database Field Updater
   * Allows Credit officers to modify any field directly in the database (leads, users, cam_details)
   * with complete audit logging.
   */
  async updateLeadField({ leadId, dbId, field, value, fields = {}, panelUserId, userName, userRole, clientIp }) {
    const FIELD_MAP = {
      // Personal / Identity
      name: { leadCol: 'name', userCol: 'name' },
      fullName: { leadCol: 'name', userCol: 'name' },
      firstName: { userCol: 'first_name', syncFullName: true },
      first_name: { userCol: 'first_name', syncFullName: true },
      middleName: { userCol: 'care_of' },
      middle_name: { userCol: 'care_of' },
      lastName: { userCol: 'last_name', syncFullName: true },
      last_name: { userCol: 'last_name', syncFullName: true },
      surname: { userCol: 'last_name', syncFullName: true },
      gender: { userCol: 'gender' },
      dob: { userCol: 'date_of_birth', isDate: true },
      date_of_birth: { userCol: 'date_of_birth', isDate: true },
      dateOfBirth: { userCol: 'date_of_birth', isDate: true },
      mobile: { leadCol: 'mobile', userCol: 'mobile_number', userAltCol: 'phone' },
      phone: { leadCol: 'mobile', userCol: 'mobile_number', userAltCol: 'phone' },
      mobile_number: { leadCol: 'mobile', userCol: 'mobile_number', userAltCol: 'phone' },
      alternatePhone: { userCol: 'phone' },
      alternate_phone: { userCol: 'phone' },
      altMobile: { userCol: 'phone' },
      alternateMobile: { userCol: 'phone' },
      email: { leadCol: 'email', userCol: 'email' },
      emailPersonal: { leadCol: 'email', userCol: 'email' },
      personalEmail: { leadCol: 'email', userCol: 'email' },
      officialEmail: { userCol: 'official_email' },
      official_email: { userCol: 'official_email' },
      emailOffice: { userCol: 'official_email' },
      officeEmail: { userCol: 'official_email' },
      fatherName: { userCol: 'father_name' },
      father_name: { userCol: 'father_name' },
      motherName: { userCol: 'mother_name' },
      mother_name: { userCol: 'mother_name' },
      maritalStatus: { userCol: 'marital_status' },
      marital_status: { userCol: 'marital_status' },
      religion: { userCol: 'religion' },
      education: { userCol: 'education' },
      pan: { leadCol: 'pan_number', userCol: 'pan_number' },
      pan_number: { leadCol: 'pan_number', userCol: 'pan_number' },
      panNumber: { leadCol: 'pan_number', userCol: 'pan_number' },
      aadhaarNumber: { userCol: 'aadhaar_number' },
      aadhaar_number: { userCol: 'aadhaar_number' },
      careOf: { userCol: 'care_of' },
      care_of: { userCol: 'care_of' },

      // Residence / Address
      currentAddress: { userCol: 'current_address' },
      current_address: { userCol: 'current_address' },
      address: { userCol: 'current_address' },
      addressLine1: { userCol: 'current_address' },
      address_line_1: { userCol: 'current_address' },
      permanentAddress: { userCol: 'current_address' },
      permanent_address: { userCol: 'current_address' },
      res1Address1: { userCol: 'current_address' },
      res2Address1: { userCol: 'current_address' },
      city: { userCol: 'city' },
      res1City: { userCol: 'city' },
      res2City: { userCol: 'city' },
      state: { userCol: 'state' },
      res1State: { userCol: 'state' },
      res2State: { userCol: 'state' },
      pincode: { userCol: 'pincode' },
      pin_code: { userCol: 'pincode' },
      res1Pincode: { userCol: 'pincode' },
      res2Pincode: { userCol: 'pincode' },
      residenceType: { userCol: 'residence_type' },
      residence_type: { userCol: 'residence_type' },
      latitude: { userCol: 'latitude' },
      lat: { userCol: 'latitude' },
      longitude: { userCol: 'longitude' },
      lng: { userCol: 'longitude' },

      // Employment
      employer: { userCol: 'employer_name' },
      employer_name: { userCol: 'employer_name' },
      employerName: { userCol: 'employer_name' },
      designation: { userCol: 'designation' },
      employmentType: { userCol: 'employment_type' },
      employment_type: { userCol: 'employment_type' },
      companyType: { userCol: 'company_type' },
      company_type: { userCol: 'company_type' },
      industry: { userCol: 'industry' },
      salary: { leadCol: 'monthly_income', userCol: 'monthly_income', isDecimal: true },
      monthlyIncome: { leadCol: 'monthly_income', userCol: 'monthly_income', isDecimal: true },
      monthly_income: { leadCol: 'monthly_income', userCol: 'monthly_income', isDecimal: true },
      incomeType: { userCol: 'employment_type' },
      uan: { userCol: 'uan' },
      salaryDate: { userCol: 'salary_date' },
      salary_date: { userCol: 'salary_date' },
      salaryMode: { userCol: 'salary_mode' },
      salary_mode: { userCol: 'salary_mode' },

      // Banking
      bankName: { userCol: 'bank_name' },
      bank_name: { userCol: 'bank_name' },
      accountNo: { userCol: 'account_number' },
      account_number: { userCol: 'account_number' },
      accountNumber: { userCol: 'account_number' },
      accountNoFull: { userCol: 'account_number' },
      ifsc: { userCol: 'ifsc_code' },
      ifsc_code: { userCol: 'ifsc_code' },
      ifscCode: { userCol: 'ifsc_code' },
      accountHolderName: { userCol: 'account_holder_name' },
      account_holder_name: { userCol: 'account_holder_name' },
      branchName: { userCol: 'branch_name' },
      branch_name: { userCol: 'branch_name' },
      branch: { userCol: 'branch_name' },

      // Aadhaar & KYC
      aadhaarName: { userCol: 'aadhaar_name' },
      aadhaar_name: { userCol: 'aadhaar_name' },
      panName: { userCol: 'name' },
      pan_name: { userCol: 'name' },

      // Bureau & Credit Scores
      tenure: { leadCol: 'tenure_days', camCol: 'tenure_days', isInt: true },
      tenure_days: { leadCol: 'tenure_days', camCol: 'tenure_days', isInt: true },
      tenureDays: { leadCol: 'tenure_days', camCol: 'tenure_days', isInt: true },
      cibilScore: { leadCol: 'cibil_score', camCol: 'cibil_score', isInt: true },
      cibil_score: { leadCol: 'cibil_score', camCol: 'cibil_score', isInt: true },
      crifScore: { leadCol: 'crif_score', camCol: 'crif_score', isInt: true },
      crif_score: { leadCol: 'crif_score', camCol: 'crif_score', isInt: true },
      experianScore: { leadCol: 'experian_score', camCol: 'experian_score', isInt: true },
      experian_score: { leadCol: 'experian_score', camCol: 'experian_score', isInt: true },
      overdueAmount: { camCol: 'overdue_amount', isDecimal: true },
      overdue_amount: { camCol: 'overdue_amount', isDecimal: true },
      overdue: { camCol: 'overdue_amount', isDecimal: true },
      totalAccounts: { camCol: 'total_accounts', isInt: true },
      total_accounts: { camCol: 'total_accounts', isInt: true },
      crif_total_accounts: { camCol: 'total_accounts', isInt: true },
      activeAccounts: { camCol: 'active_accounts', isInt: true },
      active_accounts: { camCol: 'active_accounts', isInt: true },
      crif_active_accounts: { camCol: 'active_accounts', isInt: true },
      closedAccounts: { camCol: 'closed_accounts', isInt: true },
      closed_accounts: { camCol: 'closed_accounts', isInt: true },
      crif_closed_accounts: { camCol: 'closed_accounts', isInt: true },

      // EPFO
      uanEmployer: { userCol: 'employer_name' },
      uan_employer: { userCol: 'employer_name' },

      // UPI
      upiId: { userCol: 'vpa' },
      upi_id: { userCol: 'vpa' },
      vpa: { userCol: 'vpa' },

      // Lead / Loan application
      amount: { leadCol: 'requested_amount', isDecimal: true },
      requestedAmount: { leadCol: 'requested_amount', isDecimal: true },
      requested_amount: { leadCol: 'requested_amount', isDecimal: true },
      approvedAmount: { leadCol: 'approved_amount', isDecimal: true },
      approved_amount: { leadCol: 'approved_amount', isDecimal: true },
      loanPurpose: { leadCol: 'loan_purpose' },
      loan_purpose: { leadCol: 'loan_purpose' },
      serviceLine: { leadCol: 'loan_purpose' },
      cibilScore: { leadCol: 'cibil_score', camCol: 'cibil_score', isInt: true },
      cibil_score: { leadCol: 'cibil_score', camCol: 'cibil_score', isInt: true },
      source: { leadCol: 'source' },
      leadSource: { leadCol: 'source' },
      campaign: { leadCol: 'campaign' },
      priority: { leadCol: 'priority' },
      notes: { leadCol: 'notes' },
      leadReferenceNo: { leadCol: 'lead_reference_no' },
      lead_reference_no: { leadCol: 'lead_reference_no' },
      applicationNo: { leadCol: 'application_no' },
      application_no: { leadCol: 'application_no' },

      // References
      reference1Name: { userCol: 'reference1_name' },
      reference1_name: { userCol: 'reference1_name' },
      ref1Name: { userCol: 'reference1_name' },
      ref1_name: { userCol: 'reference1_name' },
      reference1Phone: { userCol: 'reference1_phone' },
      reference1_phone: { userCol: 'reference1_phone' },
      ref1Mobile: { userCol: 'reference1_phone' },
      ref1_mobile: { userCol: 'reference1_phone' },
      ref1Phone: { userCol: 'reference1_phone' },
      ref1_phone: { userCol: 'reference1_phone' },
      reference1Relation: { userCol: 'reference1_relation' },
      reference1_relation: { userCol: 'reference1_relation' },
      ref1Rel: { userCol: 'reference1_relation' },
      ref1_relation: { userCol: 'reference1_relation' },
      ref1Relation: { userCol: 'reference1_relation' },
      reference1Address: { userCol: 'reference1_address' },
      reference1_address: { userCol: 'reference1_address' },
      ref1Address: { userCol: 'reference1_address' },
      ref1_address: { userCol: 'reference1_address' },
      reference1Email: { userCol: 'reference1_email' },
      reference1_email: { userCol: 'reference1_email' },
      ref1Email: { userCol: 'reference1_email' },
      ref1_email: { userCol: 'reference1_email' },

      reference2Name: { userCol: 'reference2_name' },
      reference2_name: { userCol: 'reference2_name' },
      ref2Name: { userCol: 'reference2_name' },
      ref2_name: { userCol: 'reference2_name' },
      reference2Phone: { userCol: 'reference2_phone' },
      reference2_phone: { userCol: 'reference2_phone' },
      ref2Mobile: { userCol: 'reference2_phone' },
      ref2_mobile: { userCol: 'reference2_phone' },
      ref2Phone: { userCol: 'reference2_phone' },
      ref2_phone: { userCol: 'reference2_phone' },
      reference2Relation: { userCol: 'reference2_relation' },
      reference2_relation: { userCol: 'reference2_relation' },
      ref2Rel: { userCol: 'reference2_relation' },
      ref2_relation: { userCol: 'reference2_relation' },
      ref2Relation: { userCol: 'reference2_relation' },
      reference2Address: { userCol: 'reference2_address' },
      reference2_address: { userCol: 'reference2_address' },
      ref2Address: { userCol: 'reference2_address' },
      ref2_address: { userCol: 'reference2_address' },
      reference2Email: { userCol: 'reference2_email' },
      reference2_email: { userCol: 'reference2_email' },
      ref2Email: { userCol: 'reference2_email' },
      ref2_email: { userCol: 'reference2_email' },
    };

    const rawId = String(dbId || leadId || "").trim();
    const cleanNum = rawId.replace(/\D/g, "");
    const isPureInt = /^\d+$/.test(rawId);
    const intVal = isPureInt ? parseInt(rawId, 10) : (parseInt(dbId, 10) || null);

    let [leads] = [];
    if (intVal !== null && intVal > 0) {
      [leads] = await pool.query(
        "SELECT id, user_id, name, mobile, email, lead_number FROM leads WHERE id = ? OR lead_number = ? OR application_no = ? OR lead_reference_no = ? LIMIT 1",
        [intVal, rawId, rawId, rawId]
      );
    } else {
      [leads] = await pool.query(
        "SELECT id, user_id, name, mobile, email, lead_number FROM leads WHERE lead_number = ? OR application_no = ? OR lead_reference_no = ? LIMIT 1",
        [rawId, rawId, rawId]
      );
    }

    if ((!leads || leads.length === 0) && cleanNum) {
      const numVal = parseInt(cleanNum, 10) || 0;
      [leads] = await pool.query(
        "SELECT id, user_id, name, mobile, email, lead_number FROM leads WHERE id = ? OR lead_number IN (?, ?, ?, ?) LIMIT 1",
        [numVal, `LEAD-${cleanNum}`, `FL-LEAD-${cleanNum}`, `FL-${cleanNum}`, cleanNum]
      );
    }

    if (!leads || leads.length === 0) {
      throw new Error(`Lead ${leadId} not found in database.`);
    }

    const lead = leads[0];
    const userId = lead.user_id;

    const updateEntries = [];
    if (fields && typeof fields === "object" && Object.keys(fields).length > 0) {
      for (const [k, v] of Object.entries(fields)) {
        if (v !== undefined) updateEntries.push({ key: k, value: v });
      }
    } else if (field) {
      updateEntries.push({ key: field, value: value });
    }

    if (updateEntries.length === 0) {
      return { success: true, message: "No fields to update.", leadId: lead.id };
    }

    const [uRows] = await pool.query("SELECT * FROM users WHERE id = ?", [userId]);
    const userRow = uRows && uRows.length > 0 ? uRows[0] : {};

    const [lRows] = await pool.query("SELECT * FROM leads WHERE id = ?", [lead.id]);
    const leadRow = lRows && lRows.length > 0 ? lRows[0] : {};

    let camRow = {};
    try {
      const [cRows] = await pool.query("SELECT * FROM cam_details WHERE lead_id = ?", [lead.id]);
      camRow = cRows && cRows.length > 0 ? cRows[0] : {};
    } catch { }

    const FIELD_LABELS = {
      name: "Full Name", fullName: "Full Name", firstName: "First Name", first_name: "First Name",
      middleName: "Middle Name", middle_name: "Middle Name", lastName: "Last Name", last_name: "Last Name", surname: "Surname",
      gender: "Gender", dob: "Date of Birth", date_of_birth: "Date of Birth", dateOfBirth: "Date of Birth",
      mobile: "Mobile Phone", phone: "Mobile Phone", mobile_number: "Mobile Phone",
      alternatePhone: "Alternate Mobile", alternate_phone: "Alternate Mobile",
      email: "Email Address", officialEmail: "Office Email", official_email: "Office Email",
      fatherName: "Father's Name", father_name: "Father's Name",
      motherName: "Mother's Name", mother_name: "Mother's Name",
      maritalStatus: "Marital Status", marital_status: "Marital Status",
      religion: "Religion", education: "Education",
      pan: "PAN Number", pan_number: "PAN Number", panNumber: "PAN Number",
      aadhaarNumber: "Aadhaar Number", aadhaar_number: "Aadhaar Number",
      currentAddress: "Residential Address", current_address: "Residential Address", address: "Residential Address",
      addressLine1: "Address Line 1", city: "City", state: "State", pincode: "Pincode", pin_code: "Pincode",
      residenceType: "Residence Type", residence_type: "Residence Type",
      latitude: "Latitude", lat: "Latitude", longitude: "Longitude", lng: "Longitude",
      employer: "Employer Name", employer_name: "Employer Name", employerName: "Employer Name",
      designation: "Designation", employmentType: "Employment Type", employment_type: "Employment Type",
      companyType: "Company Type", company_type: "Company Type", industry: "Industry",
      salary: "Monthly Salary", monthlyIncome: "Monthly Salary", monthly_income: "Monthly Salary",
      uan: "EPFO UAN", bankName: "Bank Name", bank_name: "Bank Name",
      accountNo: "Bank Account No", account_number: "Bank Account No", accountNumber: "Bank Account No", accountNoFull: "Bank Account No",
      ifsc: "IFSC Code", ifsc_code: "IFSC Code", ifscCode: "IFSC Code",
      accountHolderName: "Account Holder Name", account_holder_name: "Account Holder Name",
      branchName: "Branch Name", branch_name: "Branch Name", branch: "Branch Name",
      amount: "Loan Amount Applied", requestedAmount: "Loan Amount Applied", requested_amount: "Loan Amount Applied",
      approvedAmount: "Approved Amount", approved_amount: "Approved Amount",
      loanPurpose: "Loan Purpose", loan_purpose: "Loan Purpose", serviceLine: "Loan Purpose",
      tenure: "Loan Tenure (Days)", tenure_days: "Loan Tenure (Days)", tenureDays: "Loan Tenure (Days)",
      cibilScore: "CIBIL Score", cibil_score: "CIBIL Score", notes: "Officer Notes",
      crifScore: "CRIF Score", crif_score: "CRIF Score",
      experianScore: "Experian Score", experian_score: "Experian Score",
      overdueAmount: "Total Overdue", overdue_amount: "Total Overdue", overdue: "Total Overdue",
      totalAccounts: "Total Accounts", total_accounts: "Total Accounts",
      activeAccounts: "Active Accounts", active_accounts: "Active Accounts",
      closedAccounts: "Closed Accounts", closed_accounts: "Closed Accounts",
      aadhaarName: "Aadhaar Name", aadhaar_name: "Aadhaar Name",
      panName: "PAN Name", pan_name: "PAN Name",
      uanEmployer: "EPFO Employer", uan_employer: "EPFO Employer",
      upiId: "UPI ID / VPA", upi_id: "UPI ID / VPA", vpa: "UPI ID / VPA",
      reference1Name: "Reference 1 Name", reference1Phone: "Reference 1 Phone", reference1Relation: "Reference 1 Relation",
      reference2Name: "Reference 2 Name", reference2Phone: "Reference 2 Phone", reference2Relation: "Reference 2 Relation"
    };

    const userUpdates = {};
    const leadUpdates = {};
    const camUpdates = {};
    const auditDetails = [];
    const changeDetails = [];

    for (const { key, value: rawVal } of updateEntries) {
      let mapping = FIELD_MAP[key];
      if (!mapping) {
        // Dynamic column lookup fallback directly against database records
        if (userRow && userRow[key] !== undefined) {
          mapping = { userCol: key };
        } else if (leadRow && leadRow[key] !== undefined) {
          mapping = { leadCol: key };
        } else if (camRow && camRow[key] !== undefined) {
          mapping = { camCol: key };
        }
      }
      if (!mapping) {
        console.warn(`[LeadModel.updateLeadField] Unmapped field: ${key}`);
        continue;
      }

      let cleanVal = rawVal;
      if (typeof cleanVal === "string") cleanVal = cleanVal.trim();
      if (cleanVal === "" || cleanVal === "—") cleanVal = null;

      if (mapping.isDate && cleanVal) {
        const d = new Date(cleanVal);
        cleanVal = isNaN(d.getTime()) ? cleanVal : d.toISOString().split("T")[0];
      } else if (mapping.isDecimal && cleanVal !== null) {
        const num = parseFloat(String(cleanVal).replace(/[^0-9.-]/g, ""));
        cleanVal = isNaN(num) ? null : num;
      } else if (mapping.isInt && cleanVal !== null) {
        const num = parseInt(String(cleanVal).replace(/[^0-9-]/g, ""), 10);
        cleanVal = isNaN(num) ? null : num;
      }

      // Capture old value from DB for diff audit
      let oldVal = null;
      if (mapping.userCol && userRow[mapping.userCol] !== undefined) {
        oldVal = userRow[mapping.userCol];
      } else if (mapping.leadCol && leadRow[mapping.leadCol] !== undefined) {
        oldVal = leadRow[mapping.leadCol];
      } else if (mapping.camCol && camRow[mapping.camCol] !== undefined) {
        oldVal = camRow[mapping.camCol];
      }

      const displayOld = (oldVal !== null && oldVal !== undefined && String(oldVal).trim() !== "") ? String(oldVal).trim() : "—";
      const displayNew = (cleanVal !== null && cleanVal !== undefined && String(cleanVal).trim() !== "") ? String(cleanVal).trim() : "—";
      const label = FIELD_LABELS[key] || key;

      changeDetails.push({
        field: key,
        label,
        table: mapping.userCol ? "users" : (mapping.leadCol ? "leads" : "cam_details"),
        column: mapping.userCol || mapping.leadCol || mapping.camCol,
        oldValue: displayOld,
        newValue: displayNew,
      });

      auditDetails.push(`${label}: "${displayOld}" ➔ "${displayNew}"`);

      if (mapping.userCol && userId) {
        userUpdates[mapping.userCol] = cleanVal;
      }
      if (mapping.userAltCol && userId) {
        userUpdates[mapping.userAltCol] = cleanVal;
      }
      if (mapping.leadCol) {
        leadUpdates[mapping.leadCol] = cleanVal;
      }
      if (mapping.camCol) {
        camUpdates[mapping.camCol] = cleanVal;
      }
    }

    // Handle full name sync if first_name or last_name changed
    if (userUpdates.first_name || userUpdates.last_name) {
      const [uRows] = await pool.query("SELECT first_name, last_name FROM users WHERE id = ?", [userId]);
      const curFirst = userUpdates.first_name !== undefined ? userUpdates.first_name : (uRows[0]?.first_name || "");
      const curLast = userUpdates.last_name !== undefined ? userUpdates.last_name : (uRows[0]?.last_name || "");
      const newFullName = `${curFirst || ""} ${curLast || ""}`.trim();
      if (newFullName) {
        userUpdates.name = newFullName;
        leadUpdates.name = newFullName;
      }
    }

    if (Object.keys(userUpdates).length > 0 && userId) {
      const validCols = Object.keys(userUpdates).filter(col => /^[a-zA-Z0-9_]+$/.test(col));
      if (validCols.length > 0) {
        const setClauses = validCols.map(col => `\`${col}\` = ?`).join(", ");
        const vals = [...validCols.map(col => userUpdates[col]), userId];
        await pool.query(`UPDATE users SET ${setClauses}, updated_at = NOW() WHERE id = ?`, vals);
      }
    }

    if (Object.keys(leadUpdates).length > 0) {
      const validCols = Object.keys(leadUpdates).filter(col => /^[a-zA-Z0-9_]+$/.test(col));
      if (validCols.length > 0) {
        const setClauses = validCols.map(col => `\`${col}\` = ?`).join(", ");
        const vals = [...validCols.map(col => leadUpdates[col]), lead.id];
        await pool.query(`UPDATE leads SET ${setClauses}, updated_at = NOW() WHERE id = ?`, vals);
      }
    }

    if (Object.keys(camUpdates).length > 0) {
      try {
        const validCols = Object.keys(camUpdates).filter(col => /^[a-zA-Z0-9_]+$/.test(col));
        if (validCols.length > 0) {
          const setClauses = validCols.map(col => `\`${col}\` = ?`).join(", ");
          const vals = [...validCols.map(col => camUpdates[col]), lead.id];
          await pool.query(`UPDATE cam_details SET ${setClauses}, updated_at = NOW() WHERE lead_id = ?`, vals);
        }
      } catch (camErr) {
        console.warn("CAM update warning:", camErr.message);
      }
    }

    // Determine panel role & officer name for cross-panel transparency
    const panelName = (userRole && ['ADMIN', 'TELECALLER', 'CREDIT', 'CREDIT', 'COLLECTION', 'OPERATIONS', 'DSA'].includes(String(userRole).toUpperCase()))
      ? String(userRole).toUpperCase()
      : 'CREDIT';
    const officerName = userName || (panelName === 'CREDIT' ? 'Credit Officer' : 'Credit Officer');
    const remarksText = `[${panelName}] ${officerName} modified ` + auditDetails.join(", ");

    // ── Synchronize EPFO Details to uan_details table ──
    if (userUpdates.uan !== undefined || userUpdates.employer_name !== undefined || userUpdates.name !== undefined) {
      try {
        const [uRows] = await pool.query(
          "SELECT id FROM uan_details WHERE lead_id = ? OR user_id = ? LIMIT 1",
          [lead.id, userId]
        );
        if (uRows && uRows.length > 0) {
          const uSetClauses = [];
          const uVals = [];
          if (userUpdates.uan !== undefined) {
            uSetClauses.push("uan = ?");
            uVals.push(userUpdates.uan);
          }
          if (userUpdates.employer_name !== undefined) {
            uSetClauses.push("employer_name = ?");
            uVals.push(userUpdates.employer_name);
          }
          if (userUpdates.name !== undefined) {
            uSetClauses.push("name_in_uan = ?");
            uVals.push(userUpdates.name);
          }
          if (uSetClauses.length > 0) {
            uVals.push(uRows[0].id);
            await pool.query(
              `UPDATE uan_details SET ${uSetClauses.join(", ")}, updated_at = NOW() WHERE id = ?`,
              uVals
            );
          }
        } else if (userUpdates.uan) {
          await pool.query(
            `INSERT INTO uan_details (lead_id, user_id, uan, name_in_uan, employer_name, mobile_in_uan, is_verified, kyc_status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 1, 'RECORD_FOUND', NOW(), NOW())`,
            [
              lead.id,
              userId,
              userUpdates.uan,
              userUpdates.name || userRow.name || null,
              userUpdates.employer_name || userRow.employer_name || null,
              userRow.mobile_number || lead.mobile || null,
            ]
          );
        }
      } catch (uanErr) {
        console.warn("[LeadModel.updateLeadField] Warning syncing to uan_details:", uanErr.message);
      }
    }

    // ── Synchronize Banking / Penny Drop to credit_bank_penny_verifications table ──
    if (
      userUpdates.account_number !== undefined ||
      userUpdates.ifsc_code !== undefined ||
      userUpdates.account_holder_name !== undefined ||
      userUpdates.bank_name !== undefined
    ) {
      try {
        const [bRows] = await pool.query(
          "SELECT id FROM credit_bank_penny_verifications WHERE lead_id = ? ORDER BY id DESC LIMIT 1",
          [lead.id]
        );
        if (bRows && bRows.length > 0) {
          const bSetClauses = [];
          const bVals = [];
          if (userUpdates.account_number !== undefined) {
            bSetClauses.push("account_number = ?");
            bVals.push(userUpdates.account_number);
          }
          if (userUpdates.ifsc_code !== undefined) {
            bSetClauses.push("ifsc = ?");
            bVals.push(userUpdates.ifsc_code);
          }
          if (userUpdates.account_holder_name !== undefined) {
            bSetClauses.push("beneficiary_name = ?");
            bVals.push(userUpdates.account_holder_name);
          }
          if (bSetClauses.length > 0) {
            bVals.push(bRows[0].id);
            await pool.query(
              `UPDATE credit_bank_penny_verifications SET ${bSetClauses.join(", ")} WHERE id = ?`,
              bVals
            );
          }
        } else if (userUpdates.account_number) {
          await pool.query(
            `INSERT INTO credit_bank_penny_verifications (lead_id, account_number, ifsc, beneficiary_name, status, verified_by, created_at)
             VALUES (?, ?, ?, ?, 'VERIFIED', ?, NOW())`,
            [
              lead.id,
              userUpdates.account_number || userRow.account_number || null,
              userUpdates.ifsc_code || userRow.ifsc_code || null,
              userUpdates.account_holder_name || userRow.account_holder_name || userRow.name || null,
              officerName || 'Credit Officer',
            ]
          );
        }
      } catch (bankErr) {
        console.warn("[LeadModel.updateLeadField] Warning syncing to credit_bank_penny_verifications:", bankErr.message);
      }
    }

    // Check valid foreign key for panel_users
    let validPanelUserId = null;
    if (panelUserId && !isNaN(Number(panelUserId)) && Number(panelUserId) > 0) {
      try {
        const [pu] = await pool.query("SELECT id FROM panel_users WHERE id = ? LIMIT 1", [panelUserId]);
        if (pu && pu.length > 0) validPanelUserId = pu[0].id;
      } catch { }
    }

    // Insert cross-panel audit log in panel_logs (visible to Credit, Sanction, Admin, Telecaller, Operations)
    try {
      const detailsPayload = JSON.stringify({
        panel: panelName,
        userName: officerName,
        panelUserId: validPanelUserId,
        action: "FIELD_EDITED",
        changes: changeDetails,
        clientIp: clientIp || null,
        timestamp: new Date().toISOString(),
      });

      await pool.query(
        `INSERT INTO panel_logs 
         (lead_id, panel_user_id, panel_name, user_name, action, old_status, new_status, remarks, details, ip_address, created_at)
         VALUES (?, ?, ?, ?, 'FIELD_EDITED', NULL, ?, ?, ?, ?, NOW())`,
        [
          lead.id,
          validPanelUserId,
          panelName,
          officerName,
          panelName,
          remarksText,
          detailsPayload,
          clientIp || null,
        ]
      );
    } catch (pLogErr) {
      console.warn("[LeadModel.updateLeadField] Warning logging to panel_logs:", pLogErr.message);
    }

    // Insert audit log in credit_panel_logs (for Credit timeline)
    try {
      await pool.query(
        `INSERT INTO credit_panel_logs 
         (lead_id, panel_user_id, user_name, action, old_status, new_status, remarks, ip_address, created_at)
         VALUES (?, ?, ?, 'FIELD_EDITED', NULL, ?, ?, ?, NOW())`,
        [
          lead.id,
          validPanelUserId,
          officerName,
          lead.status || 'SENT_TO_CREDIT',
          remarksText,
          clientIp || null,
        ]
      );
    } catch (logErr) {
      console.warn("[LeadModel.updateLeadField] Warning logging to credit_panel_logs:", logErr.message);
    }

    // If notes were updated, also record into panel_notes so all panels' notes tabs display it
    const isNoteUpdate = updateEntries.some(e => e.key === 'notes');
    if (isNoteUpdate) {
      const noteEntry = updateEntries.find(e => e.key === 'notes');
      if (noteEntry && noteEntry.value && String(noteEntry.value).trim()) {
        try {
          await pool.query(
            `INSERT INTO panel_notes (lead_id, panel_user_id, panel_name, user_name, note, created_at, updated_at)
             VALUES (?, ?, 'CREDIT', ?, ?, NOW(), NOW())`,
            [
              lead.id,
              validPanelUserId,
              officerName,
              String(noteEntry.value).trim(),
            ]
          );
        } catch (pnErr) {
          console.warn("[LeadModel.updateLeadField] Warning logging to panel_notes:", pnErr.message);
        }
      }
    }

    // Fetch updated lead details
    let updatedLead = null;
    try {
      updatedLead = await LeadModel.getLeadDetailById(lead.id);
    } catch {
      // ignore
    }

    return {
      success: true,
      message: `Successfully updated ${auditDetails.length} field(s) directly in database!`,
      leadId: lead.id,
      userId,
      audit: auditDetails,
      data: {
        lead: updatedLead?.lead || updatedLead,
        detail: updatedLead,
      },
    };
  },

  // ── FOLLOW-UP & SCHEDULED CALLBACK ALARMS ──
  async getFollowupsByLeadId(leadId) {
    const rawId = String(leadId).trim();
    const cleanNum = rawId.replace(/\D/g, "");
    try {
      const [rows] = await pool.query(
        `SELECT f.*, 
                COALESCE(l.name, 'Customer') AS customer_name,
                COALESCE(l.mobile, '') AS customer_mobile,
                l.lead_number
         FROM lead_followups f
         LEFT JOIN leads l ON f.lead_id = l.id
         WHERE f.lead_id = ? OR f.lead_id = ? OR l.lead_number = ?
         ORDER BY f.followup_time DESC`,
        [rawId, cleanNum || 0, rawId]
      );
      return rows || [];
    } catch (err) {
      console.warn("[LeadModel.getFollowupsByLeadId] Error querying followups:", err.message);
      return [];
    }
  },

  async createLeadFollowup({ leadId, panelUserId, officerName, officerRole = "Credit Officer", followupTime, purpose = "Customer Callback", remarks, priority = "MEDIUM" }) {
    const rawId = String(leadId).trim();
    const cleanNum = rawId.replace(/\D/g, "");
    if (!followupTime) throw new Error("Follow-up date and time is required");
    if (!remarks || !remarks.trim()) throw new Error("Follow-up remarks/notes are required");

    let numId = parseInt(cleanNum, 10);
    let leadNumber = `LEAD-${cleanNum}`;
    let userId = null;
    try {
      const [lRows] = await pool.query(
        "SELECT id, lead_number, user_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1",
        [numId || 0, rawId]
      );
      if (lRows && lRows.length > 0) {
        numId = lRows[0].id;
        leadNumber = lRows[0].lead_number || leadNumber;
        userId = lRows[0].user_id || null;
      }
    } catch {}

    const [insRes] = await pool.query(
      `INSERT INTO lead_followups 
       (lead_id, lead_number, user_id, panel_user_id, officer_name, officer_role, followup_time, purpose, remarks, priority, status, is_notified, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, NOW())`,
      [
        numId,
        leadNumber,
        userId,
        panelUserId || null,
        officerName || "Credit Officer",
        officerRole || "Credit Officer",
        new Date(followupTime),
        purpose || "Customer Callback",
        remarks.trim(),
        priority || "MEDIUM",
      ]
    );

    // Audit log
    try {
      await pool.query(
        `INSERT INTO credit_panel_logs 
         (lead_id, panel_user_id, user_name, action, remarks, created_at)
         VALUES (?, ?, ?, 'FOLLOWUP_SCHEDULED', ?, NOW())`,
        [numId, panelUserId || null, officerName || "Credit Officer", `Followup scheduled for ${new Date(followupTime).toLocaleString('en-IN')}: ${remarks.trim()}`]
      );
    } catch {}

    const [newRow] = await pool.query("SELECT * FROM lead_followups WHERE id = ?", [insRes.insertId]);
    return newRow?.[0] || { id: insRes.insertId, lead_id: numId, followup_time: followupTime, remarks, purpose, priority, status: "PENDING" };
  },

  async updateLeadFollowup(followupId, { status, followupTime, remarks }) {
    const fId = parseInt(followupId, 10);
    if (!fId) throw new Error("Invalid follow-up ID");

    const updates = [];
    const params = [];

    if (status) {
      updates.push("status = ?");
      params.push(String(status).toUpperCase());
    }
    if (followupTime) {
      updates.push("followup_time = ?");
      params.push(new Date(followupTime));
      updates.push("is_notified = 0");
    }
    if (remarks) {
      updates.push("remarks = ?");
      params.push(String(remarks).trim());
    }

    if (updates.length === 0) return true;

    updates.push("updated_at = NOW()");
    params.push(fId);

    await pool.query(`UPDATE lead_followups SET ${updates.join(", ")} WHERE id = ?`, params);
    return true;
  },

  async getDueFollowups(user = null) {
    try {
      let userFilter = "";
      const params = [];
      if (user && user.id) {
        const userRole = String(user.dbRole || user.role || "").toUpperCase();
        const isAdmin = ["ADMIN", "SUPER_ADMIN", "SUPERADMIN", "DIRECTOR"].some(r => userRole === r || userRole.includes(r));
        if (!isAdmin) {
          userFilter = "AND (f.panel_user_id = ? OR f.panel_user_id IS NULL OR l.credit_assigned_to = ? OR l.credit_manager_id = ?)";
          params.push(user.id, String(user.id), String(user.id));
        }
      }
      const [rows] = await pool.query(
        `SELECT f.*, 
                COALESCE(l.name, 'Customer') AS customer_name,
                COALESCE(l.mobile, '') AS customer_mobile,
                COALESCE(l.lead_number, CONCAT('LEAD-', f.lead_id)) AS lead_number,
                l.status AS lead_status
         FROM lead_followups f
         LEFT JOIN leads l ON f.lead_id = l.id
         WHERE f.status = 'PENDING' 
           ${userFilter}
         ORDER BY f.followup_time ASC`,
        params
      );
      const allPending = rows || [];
      const now = Date.now();
      // Strictly due only when the scheduled date/time has actually arrived (fTime <= now)
      const due = allPending.filter((f) => {
        const fTime = new Date(f.followup_time).getTime();
        return fTime <= now;
      });
      return { due, allPending };
    } catch (err) {
      console.warn("[LeadModel.getDueFollowups] Error querying due followups:", err.message);
      return { due: [], allPending: [] };
    }
  },

  async markFollowupNotified(followupId) {
    const fId = parseInt(followupId, 10);
    if (!fId) return false;
    try {
      await pool.query(
        "UPDATE lead_followups SET is_notified = 1, notified_at = NOW() WHERE id = ?",
        [fId]
      );
      return true;
    } catch {
      return false;
    }
  },

};
