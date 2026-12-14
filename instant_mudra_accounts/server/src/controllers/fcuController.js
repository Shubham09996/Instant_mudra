const { pool } = require('../config/db');
const leadAssignmentService = require('../services/leadAssignmentService');

/**
 * Helper to check if a user has manager/admin privileges for FCU
 */
function isFcuManagerOrAdmin(user) {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase();
  return (
    role.includes('admin') ||
    role.includes('super admin') ||
    role.includes('manager') ||
    role.includes('head')
  );
}

/**
 * GET /api/fcu/leads
 * Get leads in the FCU stage.
 * Strict role-based isolation:
 * - FCU Officers see ONLY leads assigned to them (current_stage='FCU' AND fcu_assigned_to = req.user.id).
 * - FCU Managers / Admins see all FCU leads, including unassigned pool and other officers' queues.
 */
async function getFcuLeads(req, res, next) {
  try {
    const user = req.user;
    const isManager = isFcuManagerOrAdmin(user);

    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '25', 10)));
    const offset = (page - 1) * limit;

    const {
      status, // 'ALL', 'PENDING', 'VERIFIED', 'FAILED', 'QUERY_RAISED'
      assigned_to, // 'all', 'unassigned', 'my', or specific officer ID
      search,
      from_date,
      to_date,
    } = req.query;

    const whereClauses = ["l.current_stage = 'FCU'"];
    const params = [];

    // Role-based filter
    if (!isManager) {
      // Officer strictly restricted to their own leads
      whereClauses.push('l.fcu_assigned_to = ?');
      params.push(user.id);
    } else {
      // Manager/Admin can filter by assignment status
      if (assigned_to === 'unassigned') {
        whereClauses.push('l.fcu_assigned_to IS NULL');
      } else if (assigned_to === 'my') {
        whereClauses.push('l.fcu_assigned_to = ?');
        params.push(user.id);
      } else if (assigned_to && assigned_to !== 'all') {
        const targetId = parseInt(assigned_to, 10);
        if (!isNaN(targetId)) {
          whereClauses.push('l.fcu_assigned_to = ?');
          params.push(targetId);
        }
      }
    }

    // Status filter
    if (status && status !== 'ALL') {
      whereClauses.push('COALESCE(l.fcu_status, "PENDING") = ?');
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

    // 1. Total count for pagination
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

    // 2. Fetch leads with customer and officer metadata
    const querySql = `
      SELECT
        l.id,
        l.lead_id,
        l.loan_id,
        l.loan_applied,
        l.loan_purpose,
        l.current_stage,
        COALESCE(l.fcu_status, 'PENDING') AS fcu_status,
        l.fcu_remarks,
        l.fcu_assigned_to,
        l.fcu_assigned_at,
        l.created_at,
        l.updated_at,
        COALESCE(up.full_name, 'Applicant') AS borrower_name,
        COALESCE(u.mobile_number, '') AS mobile_number,
        COALESCE(pan.pan_number, '') AS pan_number,
        COALESCE(up.personal_email, '') AS email,
        COALESCE(fu.name, '') AS fcu_officer_name,
        COALESCE(fu.email, '') AS fcu_officer_email,
        fu.last_seen_at AS fcu_officer_last_seen
      FROM leads l
      LEFT JOIN users u ON (l.user_id = u.id OR u.lead_number COLLATE utf8mb4_unicode_ci = l.lead_id COLLATE utf8mb4_unicode_ci)
      LEFT JOIN user_profiles up ON u.id = up.user_id
      LEFT JOIN pan_card_details pan ON u.id = pan.user_id
      LEFT JOIN fcu_users fu ON l.fcu_assigned_to = fu.id
      WHERE ${whereSql}
      ORDER BY l.fcu_assigned_at DESC, l.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const [rows] = await pool.query(querySql, [...params, limit, offset]);

    // 3. Stats for header cards
    const [statsRows] = await pool.query(`
      SELECT
        COUNT(CASE WHEN l.current_stage = 'FCU' AND l.fcu_assigned_to = ? THEN 1 END) AS my_assigned_count,
        COUNT(CASE WHEN l.current_stage = 'FCU' AND l.fcu_assigned_to IS NULL THEN 1 END) AS unassigned_count,
        COUNT(CASE WHEN l.current_stage = 'FCU' THEN 1 END) AS total_fcu_count,
        COUNT(CASE WHEN l.current_stage = 'FCU' AND l.fcu_status = 'VERIFIED' AND DATE(l.updated_at) = CURRENT_DATE() THEN 1 END) AS verified_today_count
      FROM leads l
    `, [user.id]);

    const stats = statsRows[0] || {
      my_assigned_count: 0,
      unassigned_count: 0,
      total_fcu_count: 0,
      verified_today_count: 0,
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
        totalFcuCount: stats.total_fcu_count,
        verifiedTodayCount: stats.verified_today_count,
      },
      isManager,
    });
  } catch (error) {
    console.error('[getFcuLeads Error]:', error);
    next(error);
  }
}

/**
 * GET /api/fcu/leads/:id
 * Retrieve single lead details for FCU verification.
 * Enforces strict ownership: FCU Officers cannot access leads assigned to others.
 */
async function getFcuLeadById(req, res, next) {
  try {
    const { id } = req.params;
    const user = req.user;
    const isManager = isFcuManagerOrAdmin(user);

    // Fetch lead
    const [leadRows] = await pool.query(
      `SELECT l.*,
              fu.name AS fcu_officer_name,
              fu.email AS fcu_officer_email
       FROM leads l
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
    // If not a manager/admin, user must be the assigned officer AND the lead must be in FCU stage
    if (!isManager) {
      if (lead.current_stage !== 'FCU' || Number(lead.fcu_assigned_to) !== Number(user.id)) {
        return res.status(403).json({
          success: false,
          message: 'Access denied: You do not have permission to access this lead. It is assigned to another officer or in a different stage.',
        });
      }
    }

    // Fetch applicant profile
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
      console.error('[getFcuLeadById] profile fetch error:', err.message);
    }

    // Fetch bank details
    let bankDetails = null;
    try {
      const [bRows] = await pool.query(
        `SELECT b.* FROM bank_details b
         WHERE b.user_id = ?
         LIMIT 1`,
        [lead.user_id]
      );
      if (bRows.length > 0) bankDetails = bRows[0];
    } catch (err) {
      console.error('[getFcuLeadById] bank details fetch error:', err.message);
    }

    // Fetch documents from customer_documents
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
      console.error('[getFcuLeadById] documents fetch error:', err.message);
    }

    // Fetch assignment history
    const history = await leadAssignmentService.getAssignmentHistory(lead.id);

    return res.json({
      success: true,
      lead,
      profile,
      bankDetails,
      documents,
      history,
    });
  } catch (error) {
    console.error('[getFcuLeadById Error]:', error);
    next(error);
  }
}

/**
 * POST /api/fcu/claim-next
 * Atomically claims the oldest unassigned FCU lead for the requesting officer
 */
async function claimNextLead(req, res, next) {
  try {
    const user = req.user;
    const result = await leadAssignmentService.claimNextLead(user.id, 'FCU', user);

    if (!result.success) {
      return res.status(200).json({
        success: false,
        message: result.message || 'No unassigned FCU leads available at this time',
      });
    }

    return res.json({
      success: true,
      message: 'Successfully claimed next lead',
      lead: result.lead,
    });
  } catch (error) {
    console.error('[claimNextLead Error]:', error);
    next(error);
  }
}

/**
 * POST /api/fcu/action
 * Submit verification action:
 * - VERIFIED: Moves lead to CREDIT stage and attempts online auto-assignment
 * - FAILED: Rejects lead with reason
 * - QUERY_RAISED: Keeps lead in FCU stage for follow-up
 */
async function submitAction(req, res, next) {
  try {
    const user = req.user;
    const isManager = isFcuManagerOrAdmin(user);
    const { leadId, action, remarks, failureReason } = req.body;

    if (!leadId || !action) {
      return res.status(400).json({ success: false, message: 'leadId and action are required' });
    }

    const cleanAction = String(action).toUpperCase();
    if (!['VERIFIED', 'FAILED', 'QUERY_RAISED'].includes(cleanAction)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid action. Must be VERIFIED, FAILED, or QUERY_RAISED',
      });
    }

    // Verify lead existence and ownership
    const [leadRows] = await pool.query(
      'SELECT id, current_stage, fcu_assigned_to FROM leads WHERE id = ? LIMIT 1',
      [leadId]
    );

    if (leadRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Lead not found' });
    }

    const lead = leadRows[0];

    if (lead.current_stage !== 'FCU') {
      return res.status(400).json({
        success: false,
        message: `Lead is not in FCU stage (current stage: ${lead.current_stage})`,
      });
    }

    if (!isManager && Number(lead.fcu_assigned_to) !== Number(user.id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: You cannot take action on a lead assigned to another officer',
      });
    }

    const finalRemarks = (remarks || failureReason || '').trim();

    if (cleanAction === 'VERIFIED') {
      // Update FCU fields on the lead
      await pool.query(
        'UPDATE leads SET fcu_status = "VERIFIED", fcu_remarks = ?, updated_at = NOW() WHERE id = ?',
        [finalRemarks, leadId]
      );

      // Automatic handoff to CREDIT stage
      const transitionResult = await leadAssignmentService.transitionStage(
        leadId,
        'CREDIT',
        { remarks: `FCU Verified by ${user.name || 'Officer'}: ${finalRemarks}` },
        user
      );

      return res.json({
        success: true,
        message: 'Lead verified successfully and handed off to Credit queue',
        handoff: transitionResult,
      });
    } else if (cleanAction === 'FAILED') {
      await pool.query(
        'UPDATE leads SET fcu_status = "FAILED", fcu_remarks = ?, updated_at = NOW() WHERE id = ?',
        [finalRemarks, leadId]
      );

      const transitionResult = await leadAssignmentService.transitionStage(
        leadId,
        'REJECTED',
        {
          rejectionReason: `FCU Failed: ${finalRemarks}`,
          remarks: finalRemarks,
        },
        user
      );

      return res.json({
        success: true,
        message: 'Lead marked as FCU Failed and rejected',
        handoff: transitionResult,
      });
    } else if (cleanAction === 'QUERY_RAISED') {
      await pool.query(
        'UPDATE leads SET fcu_status = "QUERY_RAISED", fcu_remarks = ?, updated_at = NOW() WHERE id = ?',
        [finalRemarks, leadId]
      );

      // Record in assignment history for tracking
      await pool.query(
        `INSERT INTO lead_assignment_history
          (lead_id, stage, assigned_to_user_id, assigned_to_user_name, assigned_to_user_role,
           assigned_by_user_id, assigned_by_user_name, assignment_type, remarks)
         VALUES (?, 'FCU', ?, ?, ?, ?, ?, 'STAGE_HANDOFF', ?)`,
        [
          leadId,
          lead.fcu_assigned_to,
          user.name || 'FCU Officer',
          user.role || 'FCU Officer',
          user.id,
          user.name || 'FCU Officer',
          `Query Raised: ${finalRemarks}`,
        ]
      );

      return res.json({
        success: true,
        message: 'Query recorded for this lead',
      });
    }
  } catch (error) {
    console.error('[submitAction Error]:', error);
    next(error);
  }
}

/**
 * POST /api/fcu/reassign
 * Manager/Admin reassigns single lead to an officer
 */
async function reassignLead(req, res, next) {
  try {
    const user = req.user;
    if (!isFcuManagerOrAdmin(user)) {
      return res.status(403).json({ success: false, message: 'Forbidden: Only managers and admins can reassign leads' });
    }

    const { leadId, targetUserId, remarks } = req.body;
    if (!leadId || !targetUserId) {
      return res.status(400).json({ success: false, message: 'leadId and targetUserId are required' });
    }

    const result = await leadAssignmentService.reassignLead(leadId, targetUserId, 'FCU', user, remarks);
    return res.json(result);
  } catch (error) {
    console.error('[reassignLead Error]:', error);
    next(error);
  }
}

/**
 * POST /api/fcu/reassign-bulk
 * Manager/Admin bulk reassigns multiple leads to a target officer
 */
async function bulkReassignLeads(req, res, next) {
  try {
    const user = req.user;
    if (!isFcuManagerOrAdmin(user)) {
      return res.status(403).json({ success: false, message: 'Forbidden: Only managers and admins can reassign leads' });
    }

    const { leadIds, targetUserId, remarks } = req.body;
    if (!Array.isArray(leadIds) || leadIds.length === 0 || !targetUserId) {
      return res.status(400).json({ success: false, message: 'leadIds array and targetUserId are required' });
    }

    const result = await leadAssignmentService.bulkReassignLeads(leadIds, targetUserId, 'FCU', user, remarks);
    return res.json(result);
  } catch (error) {
    console.error('[bulkReassignLeads Error]:', error);
    next(error);
  }
}

/**
 * GET /api/fcu/officers
 * Returns list of FCU officers with their online presence and active case count
 */
async function getFcuOfficers(req, res, next) {
  try {
    const threshold = parseInt(process.env.ONLINE_THRESHOLD_SECONDS || '60', 10);

    const [officers] = await pool.query(`
      SELECT
        fu.id,
        fu.name,
        fu.email,
        fu.role,
        fu.status,
        fu.last_seen_at,
        CASE
          WHEN fu.last_seen_at IS NOT NULL AND TIMESTAMPDIFF(SECOND, fu.last_seen_at, NOW()) <= ? THEN 1
          ELSE 0
        END AS is_online,
        COUNT(CASE WHEN l.current_stage = 'FCU' THEN 1 END) AS active_lead_count
      FROM fcu_users fu
      LEFT JOIN leads l ON l.fcu_assigned_to = fu.id
      WHERE fu.status = 'active'
      GROUP BY fu.id, fu.name, fu.email, fu.role, fu.status, fu.last_seen_at
      ORDER BY is_online DESC, active_lead_count ASC, fu.name ASC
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
    console.error('[getFcuOfficers Error]:', error);
    next(error);
  }
}

module.exports = {
  getFcuLeads,
  getFcuLeadById,
  claimNextLead,
  submitAction,
  reassignLead,
  bulkReassignLeads,
  getFcuOfficers,
};
