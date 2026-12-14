const { pool } = require('../config/db');
const leadAssignmentService = require('../services/leadAssignmentService');

/**
 * Helper to check if a user has manager/head/admin privileges for Credit
 */
function isCreditHeadOrAdmin(user) {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase();
  return (
    role.includes('admin') ||
    role.includes('super admin') ||
    role.includes('head') ||
    role.includes('senior manager') ||
    role === 'credit head'
  );
}

/**
 * GET /api/credit/leads
 * Get leads in the CREDIT stage.
 * Strict role-based isolation:
 * - Credit Underwriters see ONLY leads assigned to them (current_stage='CREDIT' AND credit_assigned_to = req.user.id).
 * - Credit Heads / Admins see all Credit leads, including unassigned pool and other underwriters' queues.
 */
async function getCreditLeads(req, res, next) {
  try {
    const user = req.user;
    const isHead = isCreditHeadOrAdmin(user);

    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '25', 10)));
    const offset = (page - 1) * limit;

    const {
      status, // 'ALL', 'PENDING', 'APPROVED', 'REJECTED', 'SENT_BACK', 'HOLD'
      assigned_to, // 'all', 'unassigned', 'my', or specific credit officer ID
      search,
      from_date,
      to_date,
    } = req.query;

    const whereClauses = ["l.current_stage = 'CREDIT'"];
    const params = [];

    // Role-based filter
    if (!isHead) {
      // Underwriter strictly restricted to their own leads
      whereClauses.push('l.credit_assigned_to = ?');
      params.push(user.id);
    } else {
      // Head/Admin can filter by assignment status
      if (assigned_to === 'unassigned') {
        whereClauses.push('l.credit_assigned_to IS NULL');
      } else if (assigned_to === 'my') {
        whereClauses.push('l.credit_assigned_to = ?');
        params.push(user.id);
      } else if (assigned_to && assigned_to !== 'all') {
        const targetId = parseInt(assigned_to, 10);
        if (!isNaN(targetId)) {
          whereClauses.push('l.credit_assigned_to = ?');
          params.push(targetId);
        }
      }
    }

    // Status filter
    if (status && status !== 'ALL') {
      whereClauses.push('COALESCE(l.credit_status, "PENDING") = ?');
      params.push(status);
    }

    // Date filters
    if (from_date) {
      whereClauses.push('DATE(l.created_at) >= ?');
      params.push(from_date);
    }
    if (to_date) {
      whereClauses.push('DATE(l.created_at) <= ?');
      params.push(to_date);
    }

    // Search query
    if (search && search.trim()) {
      const s = `%${search.trim()}%`;
      whereClauses.push('(l.lead_id LIKE ? OR l.loan_id LIKE ? OR up.full_name LIKE ? OR u.mobile_number LIKE ? OR pan.pan_number LIKE ?)');
      params.push(s, s, s, s, s);
    }

    const whereSql = whereClauses.join(' AND ');

    // 1. Total count
    const countSql = `
      SELECT COUNT(*) AS total
      FROM leads l
      LEFT JOIN users u ON (l.user_id = u.id OR u.lead_number COLLATE utf8mb4_unicode_ci = l.lead_id COLLATE utf8mb4_unicode_ci)
      LEFT JOIN user_profiles up ON u.id = up.user_id
      LEFT JOIN pan_card_details pan ON u.id = pan.user_id
      WHERE ${whereSql}
    `;
    const [countRows] = await pool.query(countSql, params);
    const total = countRows[0] ? countRows[0].total : 0;

    // 2. Fetch leads with FCU summary, underwriter, and customer info
    const querySql = `
      SELECT
        l.id,
        l.lead_id,
        l.loan_id,
        l.loan_applied,
        l.loan_purpose,
        l.current_stage,
        COALESCE(l.fcu_status, 'VERIFIED') AS fcu_status,
        l.fcu_remarks,
        COALESCE(l.credit_status, 'PENDING') AS credit_status,
        l.credit_assigned_to,
        l.credit_assigned_at,
        l.approved_amount,
        l.approved_tenure,
        l.approved_roi,
        l.cibil_score,
        l.created_at,
        l.updated_at,
        COALESCE(up.full_name, 'Applicant') AS borrower_name,
        COALESCE(u.mobile_number, '') AS mobile_number,
        COALESCE(pan.pan_number, '') AS pan_number,
        COALESCE(up.personal_email, '') AS email,
        COALESCE(cm.name, '') AS credit_officer_name,
        COALESCE(cm.email, '') AS credit_officer_email,
        cm.last_seen_at AS credit_officer_last_seen
      FROM leads l
      LEFT JOIN users u ON (l.user_id = u.id OR u.lead_number COLLATE utf8mb4_unicode_ci = l.lead_id COLLATE utf8mb4_unicode_ci)
      LEFT JOIN user_profiles up ON u.id = up.user_id
      LEFT JOIN pan_card_details pan ON u.id = pan.user_id
      LEFT JOIN credit_managers cm ON l.credit_assigned_to = cm.id
      WHERE ${whereSql}
      ORDER BY l.credit_assigned_at DESC, l.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const [rows] = await pool.query(querySql, [...params, limit, offset]);

    // 3. Stats
    const [statsRows] = await pool.query(`
      SELECT
        COUNT(CASE WHEN l.current_stage = 'CREDIT' AND l.credit_assigned_to = ? THEN 1 END) AS my_assigned_count,
        COUNT(CASE WHEN l.current_stage = 'CREDIT' AND l.credit_assigned_to IS NULL THEN 1 END) AS unassigned_count,
        COUNT(CASE WHEN l.current_stage = 'CREDIT' THEN 1 END) AS total_credit_count,
        COUNT(CASE WHEN l.current_stage = 'CREDIT' AND l.credit_status = 'APPROVED' AND DATE(l.updated_at) = CURRENT_DATE() THEN 1 END) AS approved_today_count
      FROM leads l
    `, [user.id]);

    const stats = statsRows[0] || {
      my_assigned_count: 0,
      unassigned_count: 0,
      total_credit_count: 0,
      approved_today_count: 0,
    };

    return res.json({
      success: true,
      data: rows,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
      stats: {
        myAssignedCount: stats.my_assigned_count,
        unassignedCount: stats.unassigned_count,
        totalCreditCount: stats.total_credit_count,
        approvedTodayCount: stats.approved_today_count,
      },
      isHead,
    });
  } catch (error) {
    console.error('[getCreditLeads Error]:', error);
    next(error);
  }
}

/**
 * GET /api/credit/leads/:id
 * Retrieve single lead details for credit appraisal.
 * Enforces strict ownership: Underwriters cannot access leads assigned to other officers.
 */
async function getCreditLeadById(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;
    const isHead = isCreditHeadOrAdmin(user);

    // Fetch lead with FCU officer details
    const [leadRows] = await pool.query(
      `SELECT l.*,
              cm.name AS credit_officer_name,
              cm.email AS credit_officer_email,
              fu.name AS fcu_officer_name
       FROM leads l
       LEFT JOIN credit_managers cm ON l.credit_assigned_to = cm.id
       LEFT JOIN fcu_users fu ON l.fcu_assigned_to = fu.id
       WHERE l.id = ? OR l.lead_id = ?
       LIMIT 1`,
      [id, id]
    );

    if (leadRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Lead not found' });
    }

    const lead = leadRows[0];

    // Ownership Enforcement:
    if (!isHead) {
      if (lead.current_stage !== 'CREDIT' || Number(lead.credit_assigned_to) !== Number(user.id)) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: You do not have permission to access this lead. It is assigned to another underwriter or in a different stage.',
        });
      }
    }

    // Applicant Profile
    let profile = null;
    try {
      const [pRows] = await pool.query(
        `SELECT up.*, u.mobile_number, up.personal_email AS user_email
         FROM users u
         LEFT JOIN user_profiles up ON u.id = up.user_id
         WHERE u.id = ? OR u.lead_number COLLATE utf8mb4_unicode_ci = ?
         LIMIT 1`,
        [lead.user_id, lead.lead_id]
      );
      if (pRows.length > 0) profile = pRows[0];
    } catch (err) {
      console.error('[getCreditLeadById] profile error:', err.message);
    }

    // Bank Details
    let bankDetails = null;
    try {
      const [bRows] = await pool.query(
        `SELECT b.* FROM bank_details b WHERE b.user_id = ? LIMIT 1`,
        [lead.user_id]
      );
      if (bRows.length > 0) bankDetails = bRows[0];
    } catch (err) {
      console.error('[getCreditLeadById] bank error:', err.message);
    }

    // CAM Details
    let camDetails = null;
    try {
      const [camRows] = await pool.query(
        `SELECT cam.* FROM cam_details cam
         WHERE cam.user_id = ? OR cam.lead_id COLLATE utf8mb4_unicode_ci = ?
         LIMIT 1`,
        [lead.user_id, lead.lead_id]
      );
      if (camRows.length > 0) camDetails = camRows[0];
    } catch (err) {
      console.error('[getCreditLeadById] cam error:', err.message);
    }

    // Documents from customer_documents
    let documents = [];
    try {
      const [docRows] = await pool.query(
        `SELECT id, doc_type AS document_type, file_name, file_path AS file_url, panel_verification_status AS status, created_at
         FROM customer_documents
         WHERE user_id = ? OR lead_id COLLATE utf8mb4_unicode_ci = ?
         ORDER BY created_at DESC`,
        [lead.user_id, lead.lead_id]
      );
      documents = docRows.map((doc) => ({
        ...doc,
        file_url:
          doc.file_url && (doc.file_url.startsWith('http://') || doc.file_url.startsWith('https://'))
            ? doc.file_url
            : `/api/documents/CD-${doc.id}/view`,
      }));
    } catch (err) {
      console.error('[getCreditLeadById] documents error:', err.message);
    }

    // Assignment history
    const history = await leadAssignmentService.getAssignmentHistory(lead.id);

    return res.json({
      success: true,
      lead,
      profile,
      bankDetails,
      camDetails,
      documents,
      history,
    });
  } catch (error) {
    console.error('[getCreditLeadById Error]:', error);
    next(error);
  }
}

/**
 * POST /api/credit/claim-next
 * Atomically claims the oldest unassigned Credit lead for the requesting underwriter
 */
async function claimNextLead(req, res, next) {
  try {
    const user = req.user;
    const result = await leadAssignmentService.claimNextLead(user.id, 'CREDIT', user);

    if (!result.success) {
      return res.status(200).json({
        success: false,
        message: result.message || 'No unassigned Credit leads available at this time',
      });
    }

    return res.json({
      success: true,
      message: 'Successfully claimed next credit case',
      lead: result.lead,
    });
  } catch (error) {
    console.error('[claimNextCreditLead Error]:', error);
    next(error);
  }
}

/**
 * POST /api/credit/action
 * Submit credit appraisal decision:
 * - APPROVED: Sanctions loan, sets approved terms, transitions to DISBURSAL stage
 * - REJECTED: Marks credit status rejected, transitions to REJECTED stage
 * - SENT_BACK: Returns lead to FCU or TELECALLER for rework
 * - HOLD: Places case on hold pending documentation
 */
async function submitAction(req, res, next) {
  try {
    const user = req.user;
    const isHead = isCreditHeadOrAdmin(user);
    const {
      leadId,
      action,
      remarks,
      approvedAmount,
      approvedTenure,
      approvedRoi,
      sendBackStage,
      rejectionReason,
    } = req.body;

    if (!leadId || !action) {
      return res.status(400).json({ success: false, message: 'leadId and action are required' });
    }

    const cleanAction = String(action).toUpperCase();
    if (!['APPROVED', 'REJECTED', 'SENT_BACK', 'HOLD'].includes(cleanAction)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid action. Must be APPROVED, REJECTED, SENT_BACK, or HOLD',
      });
    }

    // Verify lead existence and ownership
    const [leadRows] = await pool.query(
      'SELECT id, lead_id, user_id, current_stage, credit_assigned_to, loan_applied FROM leads WHERE id = ? LIMIT 1',
      [leadId]
    );

    if (leadRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Lead not found' });
    }

    const lead = leadRows[0];

    if (lead.current_stage !== 'CREDIT') {
      return res.status(400).json({
        success: false,
        message: `Lead is not in CREDIT stage (current stage: ${lead.current_stage})`,
      });
    }

    if (!isHead && Number(lead.credit_assigned_to) !== Number(user.id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: You cannot take action on a lead assigned to another underwriter',
      });
    }

    const finalRemarks = (remarks || rejectionReason || '').trim();

    if (cleanAction === 'APPROVED') {
      const finalAmount = Number(approvedAmount) || Number(lead.loan_applied) || 0;
      const finalTenure = Number(approvedTenure) || 30;
      const finalRoi = Number(approvedRoi) || 0.1;

      if (finalAmount <= 0) {
        return res.status(400).json({ success: false, message: 'A valid approved loan amount is required' });
      }

      // 1. Update lead record
      await pool.query(
        `UPDATE leads SET
          credit_status = 'APPROVED',
          approved_amount = ?,
          approved_tenure = ?,
          approved_roi = ?,
          status = 'approved',
          reviewed_by = ?,
          decision_locked = 1,
          updated_at = NOW()
        WHERE id = ?`,
        [finalAmount, finalTenure, finalRoi, user.name || 'Credit Manager', leadId]
      );

      // 2. Synchronize CAM details so accounting/disbursal has exact numbers
      try {
        await pool.query(
          `INSERT INTO cam_details
            (user_id, lead_id, loan_amount, tenure_days, roi_daily_percent, net_disbursed_amount)
           VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            loan_amount = VALUES(loan_amount),
            tenure_days = VALUES(tenure_days),
            roi_daily_percent = VALUES(roi_daily_percent),
            net_disbursed_amount = VALUES(net_disbursed_amount)`,
          [lead.user_id, lead.lead_id, finalAmount, finalTenure, finalRoi, finalAmount]
        );
      } catch (camErr) {
        console.error('[submitAction] cam_details sync error (non-fatal):', camErr.message);
      }

      // 3. Automatic handoff to DISBURSAL stage
      const transitionResult = await leadAssignmentService.transitionStage(
        leadId,
        'DISBURSAL',
        {
          approvedAmount: finalAmount,
          approvedTenure: finalTenure,
          approvedRoi: finalRoi,
          remarks: `Sanctioned by ${user.name || 'Credit Manager'}: ₹${finalAmount} @ ${finalRoi}% for ${finalTenure} days. ${finalRemarks}`,
        },
        user
      );

      return res.json({
        success: true,
        message: 'Loan approved successfully and handed off to Disbursal queue',
        handoff: transitionResult,
      });
    } else if (cleanAction === 'REJECTED') {
      await pool.query(
        `UPDATE leads SET
          credit_status = 'REJECTED',
          status = 'rejected',
          rejection_reason = ?,
          reviewed_by = ?,
          decision_locked = 1,
          updated_at = NOW()
        WHERE id = ?`,
        [finalRemarks || 'Rejected by Credit Underwriter', user.name || 'Credit Manager', leadId]
      );

      const transitionResult = await leadAssignmentService.transitionStage(
        leadId,
        'REJECTED',
        {
          rejectionReason: finalRemarks || 'Rejected during credit appraisal',
          remarks: finalRemarks,
        },
        user
      );

      return res.json({
        success: true,
        message: 'Lead rejected by Credit',
        handoff: transitionResult,
      });
    } else if (cleanAction === 'SENT_BACK') {
      const targetBackStage = String(sendBackStage || 'FCU').toUpperCase();
      if (!['FCU', 'TELECALLER'].includes(targetBackStage)) {
        return res.status(400).json({ success: false, message: 'Invalid sendBackStage. Must be FCU or TELECALLER' });
      }

      await pool.query(
        `UPDATE leads SET
          credit_status = 'SENT_BACK',
          fcu_status = 'PENDING',
          updated_at = NOW()
        WHERE id = ?`,
        [leadId]
      );

      const transitionResult = await leadAssignmentService.transitionStage(
        leadId,
        targetBackStage,
        {
          remarks: `Sent back to ${targetBackStage} by ${user.name || 'Credit'}: ${finalRemarks}`,
          sendBackStage: targetBackStage,
        },
        user
      );

      return res.json({
        success: true,
        message: `Case sent back to ${targetBackStage}`,
        handoff: transitionResult,
      });
    } else if (cleanAction === 'HOLD') {
      await pool.query(
        'UPDATE leads SET credit_status = "HOLD", updated_at = NOW() WHERE id = ?',
        [leadId]
      );

      await pool.query(
        `INSERT INTO lead_assignment_history
          (lead_id, stage, assigned_to_user_id, assigned_to_user_name, assigned_to_user_role,
           assigned_by_user_id, assigned_by_user_name, assignment_type, remarks)
         VALUES (?, 'CREDIT', ?, ?, ?, ?, ?, 'STAGE_HANDOFF', ?)`,
        [
          leadId,
          lead.credit_assigned_to,
          user.name || 'Credit Manager',
          user.role || 'Credit Manager',
          user.id,
          user.name || 'Credit Manager',
          `Case Placed On Hold: ${finalRemarks}`,
        ]
      );

      return res.json({
        success: true,
        message: 'Case placed on hold',
      });
    }
  } catch (error) {
    console.error('[submitCreditAction Error]:', error);
    next(error);
  }
}

/**
 * POST /api/credit/reassign
 * Head/Admin reassigns single lead to another credit manager
 */
async function reassignLead(req, res, next) {
  try {
    const user = req.user;
    if (!isCreditHeadOrAdmin(user)) {
      return res.status(403).json({ success: false, message: 'Forbidden: Only Credit Heads and Admins can reassign cases' });
    }

    const { leadId, targetUserId, remarks } = req.body;
    if (!leadId || !targetUserId) {
      return res.status(400).json({ success: false, message: 'leadId and targetUserId are required' });
    }

    const result = await leadAssignmentService.reassignLead(leadId, targetUserId, 'CREDIT', user, remarks);
    return res.json(result);
  } catch (error) {
    console.error('[reassignCreditLead Error]:', error);
    next(error);
  }
}

/**
 * POST /api/credit/reassign-bulk
 * Head/Admin bulk reassigns multiple leads to a target underwriter
 */
async function bulkReassignLeads(req, res, next) {
  try {
    const user = req.user;
    if (!isCreditHeadOrAdmin(user)) {
      return res.status(403).json({ success: false, message: 'Forbidden: Only Credit Heads and Admins can reassign cases' });
    }

    const { leadIds, targetUserId, remarks } = req.body;
    if (!Array.isArray(leadIds) || leadIds.length === 0 || !targetUserId) {
      return res.status(400).json({ success: false, message: 'leadIds array and targetUserId are required' });
    }

    const result = await leadAssignmentService.bulkReassignLeads(leadIds, targetUserId, 'CREDIT', user, remarks);
    return res.json(result);
  } catch (error) {
    console.error('[bulkReassignCreditLeads Error]:', error);
    next(error);
  }
}

/**
 * GET /api/credit/officers
 * Returns list of credit underwriters with their online presence and active case count
 */
async function getCreditOfficers(req, res, next) {
  try {
    const threshold = parseInt(process.env.ONLINE_THRESHOLD_SECONDS || '60', 10);

    const [officers] = await pool.query(`
      SELECT
        cm.id,
        cm.name,
        cm.email,
        cm.role,
        cm.status,
        cm.last_seen_at,
        CASE
          WHEN cm.last_seen_at IS NOT NULL AND TIMESTAMPDIFF(SECOND, cm.last_seen_at, NOW()) <= ? THEN 1
          ELSE 0
        END AS is_online,
        COUNT(CASE WHEN l.current_stage = 'CREDIT' THEN 1 END) AS active_lead_count
      FROM credit_managers cm
      LEFT JOIN leads l ON l.credit_assigned_to = cm.id
      WHERE cm.status = 'active'
      GROUP BY cm.id, cm.name, cm.email, cm.role, cm.status, cm.last_seen_at
      ORDER BY is_online DESC, active_lead_count ASC, cm.name ASC
    `, [threshold]);

    return res.json({
      success: true,
      data: officers.map(o => ({
        id: o.id,
        name: o.name,
        email: o.email,
        role: o.role,
        status: o.status,
        lastSeenAt: o.last_seen_at,
        isOnline: Boolean(o.is_online),
        activeLeadCount: Number(o.active_lead_count || 0),
      })),
    });
  } catch (error) {
    console.error('[getCreditOfficers Error]:', error);
    next(error);
  }
}

module.exports = {
  getCreditLeads,
  getCreditLeadById,
  claimNextLead,
  submitAction,
  reassignLead,
  bulkReassignLeads,
  getCreditOfficers,
};
