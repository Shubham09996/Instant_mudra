const db = require('../config/db');
const pool = db.default || db;

// Configurable online threshold in seconds (default 120s = 2 minutes for heartbeats)
const ONLINE_THRESHOLD_SECONDS = parseInt(process.env.ONLINE_THRESHOLD_SECONDS || "120", 10);

const SANCTION_STAFF_WHERE = `
  UPPER(COALESCE(role, '')) LIKE '%SANCTION%'
  AND UPPER(COALESCE(role, '')) != 'SANCTION_HEAD'
  AND LOWER(TRIM(COALESCE(email, ''))) NOT IN ('joti.jaipal@friendlysalary.com', 'sanction@friendlysalary.com', 'sanction.officer@friendlysalary.com')
  AND LOWER(TRIM(COALESCE(name, ''))) NOT IN ('joti jaipal', 'sanction authority', 'sanction officer', 'sanction desk', 'sanction manager', 'sanction head')
  AND id != 221
  AND UPPER(COALESCE(status, 'ACTIVE')) = 'ACTIVE'
`;

const SANCTION_ACTIVE_STATUSES = [
  'sent_to_sanction', 'sent to sanction', 'sanction_pending',
  'proceed_to_cam', 'cam_saved', 'cam_pending', 'cam_completed',
  'sanction_sent', 'sanction_accepted',
  'agreement_pending', 'agreement_sent', 'agreement_accepted', 'agreement_signed',
  'loan_agreement_sent', 'loan_agreement_accepted',
  'video_kyc_pending', 'video_kyc_sent', 'video_kyc_accepted', 'video_kyc_approved',
  'enach_pending', 'enach_initiated', 'enach_sent', 'enach_active',
  'hold', 'sanction_hold', 'credit_hold', 'on_hold'
];

/**
 * Record heartbeat for authenticated Credit underwriter / manager
 * Updates last_seen_at and last_active_at in credit_managers table
 */
async function recordHeartbeat(user) {
  if (!user || (!user.id && !user.managerId)) return { success: false, message: "Invalid user payload" };

  const userId = user.managerId || user.id;
  const now = new Date();

  try {
    await pool.query(
      "UPDATE panel_users SET last_seen_at = NOW(), last_login_at = NOW() WHERE id = ?",
      [userId]
    );
  } catch (e) {}
  try {
    await pool.query(
      "UPDATE credit_managers SET last_seen_at = NOW(), last_active_at = NOW() WHERE id = ?",
      [userId]
    );
  } catch (e) {}
  return { success: true, online: true, lastSeenAt: now.toISOString() };
  if (false) {
    console.error(`[Credit Heartbeat Error] Failed to record heartbeat for user ${userId}:`, err.message);
    return { success: false, message: err.message };
  }
}

/**
 * Check if a specific user is currently online based on last_seen_at threshold
 */
async function isUserOnline(userId, role = "credit", thresholdSeconds = ONLINE_THRESHOLD_SECONDS) {
  if (!userId) return false;
  const r = String(role || "").toLowerCase();

  let query = "SELECT COALESCE(last_seen_at, last_login_at) AS last_seen_at FROM panel_users WHERE id = ? AND status = 'ACTIVE'";

  try {
    const [rows] = await pool.query(query, [userId]);
    if (rows.length === 0 || !rows[0].last_seen_at) return false;
    const lastSeen = new Date(rows[0].last_seen_at).getTime();
    const diffSeconds = (Date.now() - lastSeen) / 1000;
    return diffSeconds <= thresholdSeconds;
  } catch (err) {
    console.error("[Credit isUserOnline Error]:", err.message);
    return false;
  }
}

/**
 * Fetch all eligible online officers for a specific workflow stage
 */
async function getEligibleOnlineOfficers(stage, connection = null, thresholdSeconds = ONLINE_THRESHOLD_SECONDS) {
  const conn = connection || pool;
  const s = String(stage || "").toUpperCase();

  if (s === "CREDIT") {
    let underwriters = [];
    try {
      const [rows] = await conn.query(`
        SELECT id, name, email, role, status, COALESCE(last_seen_at, last_login_at) AS last_seen_at
        FROM panel_users
        WHERE (role = 'CREDIT' OR role = 'ADMIN') AND status = 'ACTIVE'
          AND (
            (last_seen_at IS NOT NULL AND last_seen_at >= NOW() - INTERVAL ? SECOND)
            OR (last_login_at IS NOT NULL AND last_login_at >= NOW() - INTERVAL ? SECOND)
          )
        ORDER BY id ASC;
      `, [thresholdSeconds, thresholdSeconds]);
      underwriters = rows || [];
    } catch (puErr) {
      try {
        const [rows] = await conn.query(`
          SELECT id, name, email, role, status, COALESCE(last_seen_at, last_active_at) AS last_seen_at
          FROM credit_managers
          WHERE status = 'active'
            AND (
              (last_seen_at IS NOT NULL AND last_seen_at >= NOW() - INTERVAL ? SECOND)
              OR (last_active_at IS NOT NULL AND last_active_at >= NOW() - INTERVAL ? SECOND)
            )
          ORDER BY id ASC;
        `, [thresholdSeconds, thresholdSeconds]);
        underwriters = rows || [];
      } catch (e) {}
    }
    return underwriters;
  }

  if (s === "SANCTION") {
    try {
      const [rows] = await conn.query(`
        SELECT id, name, email, role, status, COALESCE(last_seen_at, last_login_at) AS last_seen_at
        FROM panel_users
        WHERE ${SANCTION_STAFF_WHERE}
          AND (
            (last_seen_at IS NOT NULL AND last_seen_at >= NOW() - INTERVAL ? SECOND)
            OR (last_login_at IS NOT NULL AND last_login_at >= NOW() - INTERVAL ? SECOND)
          )
        ORDER BY id ASC;
      `, [thresholdSeconds, thresholdSeconds]);
      return rows || [];
    } catch (e) {
      return [];
    }
  }

  return [];
}

/**
 * Find the least-loaded online officer for a stage
 */
async function getLeastLoadedOfficer(stage, connection = null, thresholdSeconds = ONLINE_THRESHOLD_SECONDS) {
  const conn = connection || pool;
  const onlineOfficers = await getEligibleOnlineOfficers(stage, conn, thresholdSeconds);
  if (!onlineOfficers || onlineOfficers.length === 0) {
    return null;
  }

  const s = String(stage).toUpperCase();
  const officerIds = onlineOfficers.map(o => o.id);
  const loadMap = new Map();
  for (const o of onlineOfficers) {
    loadMap.set(o.id, { activeLoad: 0, lastAssigned: 0 });
  }

  if (s === "SANCTION") {
    const [countRows] = await conn.query(`
      SELECT
        COALESCE(sanction_assigned_to, sanction_manager_id) AS officer_id,
        COUNT(*) AS active_count,
        MAX(updated_at) AS last_assigned
      FROM leads
      WHERE (sanction_assigned_to IN (?) OR sanction_manager_id IN (?))
        AND LOWER(TRIM(COALESCE(status, ''))) NOT IN ('approved', 'sent_to_accounts', 'sent_to_account', 'disbursed', 'closed', 'rejected', 'loan_reject', 'forwarded_reject')
        AND LOWER(COALESCE(status, '')) NOT LIKE '%reject%'
      GROUP BY COALESCE(sanction_assigned_to, sanction_manager_id)
    `, [officerIds, officerIds]);

    for (const r of countRows) {
      const oId = Number(r.officer_id);
      if (loadMap.has(oId)) {
        loadMap.set(oId, {
          activeLoad: Number(r.active_count || 0),
          lastAssigned: r.last_assigned ? new Date(r.last_assigned).getTime() : 0
        });
      }
    }
  } else if (s === "CREDIT") {
    const [countRows] = await conn.query(`
      SELECT 
        COALESCE(credit_assigned_to, credit_manager_id) as officer_id,
        COUNT(*) as active_count, 
        MAX(credit_assigned_at) as last_assigned
      FROM leads
      WHERE current_stage = 'CREDIT'
        AND (credit_assigned_to IN (?) OR credit_manager_id IN (?))
        AND (credit_status IS NULL OR credit_status IN ('PENDING', 'IN_ASSESSMENT'))
        AND (LOWER(status) NOT LIKE '%reject%' AND LOWER(status) NOT LIKE '%fraud%')
      GROUP BY COALESCE(credit_assigned_to, credit_manager_id)
    `, [officerIds, officerIds]);

    for (const r of countRows) {
      const oId = Number(r.officer_id);
      if (loadMap.has(oId)) {
        loadMap.set(oId, {
          activeLoad: Number(r.active_count || 0),
          lastAssigned: r.last_assigned ? new Date(r.last_assigned).getTime() : 0
        });
      }
    }
  }

  const officerLoads = onlineOfficers.map(officer => {
    const data = loadMap.get(officer.id) || { activeLoad: 0, lastAssigned: 0 };
    return {
      officer,
      activeLoad: data.activeLoad,
      lastAssigned: data.lastAssigned
    };
  });

  officerLoads.sort((a, b) => {
    if (a.activeLoad !== b.activeLoad) {
      return a.activeLoad - b.activeLoad;
    }
    return a.lastAssigned - b.lastAssigned;
  });

  return officerLoads[0];
}

/**
 * Claim the oldest unassigned lead in CREDIT stage for the authenticated underwriter
 */
async function claimNextLead(userId, stage = "CREDIT", actorUser = {}) {
  const s = String(stage).toUpperCase();

  const connection = await pool.getConnection();
  await connection.beginTransaction();

  try {
    const isSanctionStage = s === "SANCTION";
    const statusFilter = isSanctionStage
      ? `LOWER(TRIM(status)) IN (
          'proceed_to_cam', 'cam_saved', 'cam_pending', 'cam_completed',
          'sanction_pending', 'sanction_sent', 'sanction_accepted',
          'agreement_pending', 'agreement_sent', 'loan_agreement_sent', 'agreement_signed', 'agreement_accepted',
          'video_kyc_pending', 'video_kyc_sent', 'video_kyc_accepted', 'video_kyc_approved',
          'enach_pending', 'enach_initiated', 'enach_active', 'sent_to_sanction'
        ) AND (sanction_manager_id IS NULL OR sanction_manager_id = 0)`
      : `LOWER(TRIM(status)) IN (
          'sent_to_credit', 'under_credit_review', 'credit_pending', 'credit_in_assessment'
        ) AND (credit_assigned_to IS NULL OR credit_assigned_to = 0)`;

    const unassignedSql = `
      SELECT * FROM leads
      WHERE ${statusFilter}
      AND LOWER(TRIM(status)) NOT IN (
        'new', 'new_lead', 'draft', 'telecaller_draft', 'telecaller_pending', 'telecaller_in_progress',
        'approved', 'sent_to_accounts', 'sent_to_account', 'disbursed', 'closed', 'rejected', 'loan_reject', 'forwarded_reject'
      )
      AND LOWER(status) NOT LIKE '%reject%'
      AND LOWER(status) NOT LIKE '%fraud%'
      ORDER BY created_at ASC, id ASC
      LIMIT 1
      FOR UPDATE;
    `;

    const [candidates] = await connection.query(unassignedSql);

    if (candidates.length === 0) {
      await connection.rollback();
      return { success: false, claimed: false, message: `No unassigned leads available in ${isSanctionStage ? 'Sanction' : 'Credit'} queue.` };
    }

    const lead = candidates[0];
    const leadPk = lead.id;
    const canonicalLeadId = lead.lead_number || lead.application_no || `FL-LEAD-${String(leadPk).padStart(4, "0")}`;

    if (isSanctionStage) {
      await connection.query(`
        UPDATE leads
        SET current_stage = 'SANCTION',
            sanction_manager_id = ?,
            updated_at = NOW()
        WHERE id = ?;
      `, [userId, leadPk]);

      await connection.query(`
        INSERT INTO lead_assignment_history
          (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
        VALUES
          (?, ?, ?, ?, ?, 'SANCTION', NOW(), 'CLAIM', ?, ?, 'ASSIGNED', ?, NOW());
      `, [
        canonicalLeadId,
        leadPk,
        userId,
        actorUser.name || "Sanction Manager",
        actorUser.email || "sanction@friendlysalary.com",
        actorUser.managerId || actorUser.id || userId,
        actorUser.name || "Sanction Manager",
        `Claimed lead by Sanction Manager ${actorUser.name || userId}`
      ]);
    } else {
      await connection.query(`
        UPDATE leads
        SET current_stage = 'CREDIT',
            credit_assigned_to = ?,
            credit_assigned_at = NOW(),
            credit_status = 'IN_ASSESSMENT',
            credit_manager_id = ?,
            reviewed_by = ?,
            updated_at = NOW()
        WHERE id = ?;
      `, [userId, userId, actorUser.name || "Credit Underwriter", leadPk]);

      await connection.query(`
        INSERT INTO lead_assignment_history
          (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
        VALUES
          (?, ?, ?, ?, ?, 'CREDIT', NOW(), 'CLAIM', ?, ?, 'ASSIGNED', ?, NOW());
      `, [
        canonicalLeadId,
        leadPk,
        userId,
        actorUser.name || "Credit Underwriter",
        actorUser.email || "underwriter@friendlysalary.com",
        actorUser.managerId || actorUser.id || userId,
        actorUser.name || "Credit Underwriter",
        `Claimed lead by Credit Underwriter ${actorUser.name || userId}`
      ]);
    }

    await connection.commit();

    return {
      success: true,
      claimed: true,
      lead: { id: leadPk, lead_id: canonicalLeadId, ...lead },
      leadId: canonicalLeadId,
      stage: "CREDIT",
      officer: {
        id: userId,
        name: actorUser.name,
      },
    };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

/**
 * Reassign a single lead to a target underwriter
 */
async function reassignLead(leadId, targetUserId, stage = "CREDIT", actorUser = {}, remarks = "") {
  const s = String(stage).toUpperCase();

  const [rows] = await pool.query("SELECT * FROM panel_users WHERE id = ? AND (role = 'CREDIT' OR role = 'ADMIN') AND status = 'ACTIVE'", [targetUserId]);
  if (rows.length === 0) throw new Error(`Target Credit underwriter ID ${targetUserId} not found or inactive`);
  const targetUser = rows[0];

  const connection = await pool.getConnection();
  await connection.beginTransaction();

  try {
    const [leads] = await connection.query(
      "SELECT * FROM leads WHERE (id = ? OR lead_number = ? OR application_no = ?) FOR UPDATE;",
      [leadId, leadId, leadId]
    );

    if (leads.length === 0) {
      throw new Error(`Lead ${leadId} not found`);
    }

    const lead = leads[0];
    const canonicalLeadId = lead.lead_number || lead.application_no || `FL-LEAD-${String(lead.id).padStart(4, "0")}`;

    await connection.query(`
      UPDATE lead_assignment_history
      SET released_at = NOW(), status = 'REASSIGNED'
      WHERE lead_pk = ? AND stage = ? AND released_at IS NULL;
    `, [lead.id, s]);

    await connection.query(`
      UPDATE leads
      SET current_stage = 'CREDIT',
          credit_assigned_to = ?,
          credit_assigned_at = NOW(),
          credit_status = 'IN_ASSESSMENT',
          credit_manager_id = ?,
          reviewed_by = ?,
          updated_at = NOW()
      WHERE id = ?;
    `, [targetUser.id, targetUser.id, targetUser.name, lead.id]);

    await connection.query(`
      INSERT INTO lead_assignment_history
        (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
      VALUES
        (?, ?, ?, ?, ?, 'CREDIT', NOW(), 'MANUAL_REASSIGN', ?, ?, 'ASSIGNED', ?, NOW());
    `, [
      canonicalLeadId,
      lead.id,
      targetUser.id,
      targetUser.name,
      targetUser.email,
      actorUser ? (actorUser.managerId || actorUser.id) : null,
      actorUser ? (actorUser.name || "Manager") : "Manager",
      remarks || `Manually reassigned to ${targetUser.name} by ${actorUser ? actorUser.name : 'Manager'}.`
    ]);

    await connection.commit();

    return {
      success: true,
      leadId: canonicalLeadId,
      targetUser: { id: targetUser.id, name: targetUser.name },
      stage: s,
    };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

/**
 * Bulk reassign multiple leads to a target underwriter
 */
async function bulkReassignLeads(leadIds, targetUserId, stage = "CREDIT", actorUser = {}, remarks = "") {
  if (!Array.isArray(leadIds) || leadIds.length === 0) {
    throw new Error("leadIds array must contain at least one lead ID");
  }

  const s = String(stage).toUpperCase();

  const [rows] = await pool.query("SELECT * FROM panel_users WHERE id = ? AND (role = 'CREDIT' OR role = 'ADMIN') AND status = 'ACTIVE'", [targetUserId]);
  if (rows.length === 0) throw new Error(`Target Credit underwriter ID ${targetUserId} not found or inactive`);
  const targetUser = rows[0];

  const connection = await pool.getConnection();
  await connection.beginTransaction();

  try {
    const updatedLeadIds = [];

    for (const rawId of leadIds) {
      const [leads] = await connection.query(
        "SELECT * FROM leads WHERE (id = ? OR lead_number = ? OR application_no = ?) FOR UPDATE;",
        [rawId, rawId, rawId]
      );

      if (leads.length === 0) continue;

      const lead = leads[0];
      const canonicalLeadId = lead.lead_number || lead.application_no || `FL-LEAD-${String(lead.id).padStart(4, "0")}`;

      await connection.query(`
        UPDATE lead_assignment_history
        SET released_at = NOW(), status = 'REASSIGNED'
        WHERE lead_pk = ? AND stage = ? AND released_at IS NULL;
      `, [lead.id, s]);

      await connection.query(`
        UPDATE leads
        SET current_stage = 'CREDIT',
            credit_assigned_to = ?,
            credit_assigned_at = NOW(),
            credit_status = 'IN_ASSESSMENT',
            credit_manager_id = ?,
            reviewed_by = ?,
            updated_at = NOW()
        WHERE id = ?;
      `, [targetUser.id, targetUser.id, targetUser.name, lead.id]);

      await connection.query(`
        INSERT INTO lead_assignment_history
          (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
        VALUES
          (?, ?, ?, ?, ?, 'CREDIT', NOW(), 'MANUAL_REASSIGN', ?, ?, 'ASSIGNED', ?, NOW());
      `, [
        canonicalLeadId,
        lead.id,
        targetUser.id,
        targetUser.name,
        targetUser.email,
        actorUser ? (actorUser.managerId || actorUser.id) : null,
        actorUser ? (actorUser.name || "Manager") : "Manager",
        remarks || `Bulk reassigned to ${targetUser.name} by ${actorUser ? actorUser.name : 'Manager'}.`
      ]);

      updatedLeadIds.push(canonicalLeadId);
    }

    await connection.commit();

    return {
      success: true,
      count: updatedLeadIds.length,
      updatedLeadIds,
      targetUser: { id: targetUser.id, name: targetUser.name },
      stage: s,
    };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

/**
 * Stage handoff: Moves lead from CREDIT to SANCTION, DISBURSAL, or REJECTED
 */
async function transitionStage(leadId, targetStage, payload = {}, actorUser = {}) {
  const connection = await pool.getConnection();
  await connection.beginTransaction();

  try {
    const [leads] = await connection.query(
      "SELECT * FROM leads WHERE (id = ? OR lead_number = ? OR application_no = ?) FOR UPDATE;",
      [leadId, leadId, leadId]
    );

    if (leads.length === 0) {
      throw new Error(`Lead ${leadId} not found`);
    }

    const lead = leads[0];
    const leadPk = lead.id;
    const currentStage = lead.current_stage || "CREDIT";
    const canonicalLeadId = lead.lead_id || `GP-LEAD-${String(leadPk).padStart(4, "0")}`;
    const destinationStage = String(targetStage).toUpperCase();

    // Release current assignment in history
    await connection.query(`
      UPDATE lead_assignment_history
      SET released_at = NOW(), status = 'HANDED_OFF'
      WHERE lead_pk = ? AND stage = ? AND released_at IS NULL;
    `, [leadPk, currentStage]);

    if (destinationStage === "DISBURSAL") {
      const approvedAmount = payload.approvedAmount || payload.amount || lead.loan_applied || 0;
      const approvedTenure = payload.approvedTenure || payload.tenure || 7;
      const approvedRoi = payload.approvedRoi || payload.roi || 1.0;
      const cmId = actorUser ? (actorUser.managerId || actorUser.id) : (lead.credit_manager_id || lead.credit_assigned_to || null);
      const revName = (actorUser && actorUser.name) ? `Credit Manager: ${actorUser.name}` : (lead.reviewed_by || 'Credit Manager');

      await connection.query(`
        UPDATE leads
        SET current_stage = 'DISBURSAL',
            status = 'SENT_TO_ACCOUNTS',
            credit_status = 'APPROVED',
            approved_amount = ?,
            approved_tenure = ?,
            approved_roi = ?,
            credit_assigned_to = COALESCE(?, credit_assigned_to),
            credit_manager_id = COALESCE(?, credit_manager_id),
            reviewed_by = COALESCE(?, reviewed_by),
            updated_at = NOW()
        WHERE id = ?;
      `, [approvedAmount, approvedTenure, approvedRoi, cmId, cmId, revName, leadPk]);

      if (lead.user_id && cmId) {
        await connection.query(`
          UPDATE users SET credit_manager_id = ? WHERE id = ?
        `, [cmId, lead.user_id]);
      }

      await connection.query(`
        INSERT INTO lead_assignment_history
          (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
        VALUES
          (?, ?, 0, 'Disbursal Queue', 'disbursal@friendlysalary.com', 'DISBURSAL', NOW(), 'STAGE_HANDOFF', ?, ?, 'SENT_TO_ACCOUNTS', ?, NOW());
      `, [
        canonicalLeadId,
        leadPk,
        actorUser ? (actorUser.managerId || actorUser.id) : null,
        actorUser ? (actorUser.name || "Credit Underwriter") : "Credit Underwriter",
        `Credit approved and handed off to Accounts/Disbursal: ₹${approvedAmount}, Tenure: ${approvedTenure} days, ROI: ${approvedRoi}%/day.`
      ]);

      await connection.commit();
      return { success: true, leadId: canonicalLeadId, fromStage: currentStage, toStage: "DISBURSAL" };
    }

    if (destinationStage === "REJECTED") {
      const remarks = payload.remarks || payload.reason || "Case rejected in credit evaluation";
      const rejectionReasons = payload.rejectionReasons || [remarks];
      const cmId = actorUser ? (actorUser.managerId || actorUser.id) : (lead.credit_manager_id || lead.credit_assigned_to || null);
      const revName = (actorUser && actorUser.name) ? `Credit Manager: ${actorUser.name}` : (lead.reviewed_by || 'Credit Manager');

      await connection.query(`
        UPDATE leads
        SET current_stage = 'REJECTED',
            status = 'rejected',
            credit_status = 'REJECTED',
            credit_assigned_to = COALESCE(?, credit_assigned_to),
            credit_manager_id = COALESCE(?, credit_manager_id),
            reviewed_by = COALESCE(?, reviewed_by),
            updated_at = NOW()
        WHERE id = ?;
      `, [cmId, cmId, revName, leadPk]);

      if (lead.user_id && cmId) {
        await connection.query(`
          UPDATE users SET credit_manager_id = ? WHERE id = ?
        `, [cmId, lead.user_id]);
      }

      await connection.query(`
        INSERT INTO lead_assignment_history
          (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
        VALUES
          (?, ?, 0, 'Rejected', 'none@friendlysalary.com', 'REJECTED', NOW(), 'STAGE_HANDOFF', ?, ?, 'REJECTED', ?, NOW());
      `, [
        canonicalLeadId,
        leadPk,
        actorUser ? (actorUser.managerId || actorUser.id) : null,
        actorUser ? (actorUser.name || "Credit Underwriter") : "Credit Underwriter",
        `Lead rejected in Credit: ${remarks}`
      ]);

      await connection.commit();
      return { success: true, leadId: canonicalLeadId, fromStage: currentStage, toStage: "REJECTED" };
    }

    if (destinationStage === "SANCTION") {
      const remarks = payload.remarks || "Transitioned to Sanction stage";
      const smId = actorUser ? (actorUser.managerId || actorUser.id) : (lead.sanction_manager_id || null);
      const smName = (actorUser && actorUser.name) ? `Sanction Manager: ${actorUser.name}` : "Sanction Manager";

      await connection.query(`
        UPDATE leads
        SET current_stage = 'SANCTION',
            sanction_manager_id = COALESCE(?, sanction_manager_id),
            updated_at = NOW()
        WHERE id = ?;
      `, [smId, leadPk]);

      await connection.query(`
        INSERT INTO lead_assignment_history
          (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
        VALUES
          (?, ?, ?, ?, 'sanction@friendlysalary.com', 'SANCTION', NOW(), 'STAGE_HANDOFF', ?, ?, 'SANCTION_STAGE', ?, NOW());
      `, [
        canonicalLeadId,
        leadPk,
        smId || 0,
        smName,
        actorUser ? (actorUser.managerId || actorUser.id) : null,
        actorUser ? (actorUser.name || "System") : "System",
        `Lead moved to Sanction pipeline: ${remarks}`
      ]);

      await connection.commit();
      return { success: true, leadId: canonicalLeadId, fromStage: currentStage, toStage: "SANCTION" };
    }

    throw new Error(`Unsupported destination stage: ${targetStage}`);
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

/**
 * Get chronological assignment history for a lead
 */
async function getAssignmentHistory(leadId) {
  const [rows] = await pool.query(`
    SELECT *
    FROM lead_assignment_history
    WHERE lead_id = ? OR lead_pk = ?
    ORDER BY id ASC;
  `, [leadId, leadId]);
  return rows;
}

/**
 * Get list of Credit underwriters with their active workload and live online status
 */
async function getOfficersWithWorkload(stage = "CREDIT") {
  let underwriters = [];
  try {
    const [rows] = await pool.query(`
      SELECT 
        pu.id, 
        pu.name, 
        pu.email, 
        pu.role, 
        pu.status, 
        COALESCE(pu.last_seen_at, pu.last_login_at) AS last_seen_at,
        COUNT(l.id) AS active_leads
      FROM panel_users pu
      LEFT JOIN leads l 
        ON (l.credit_assigned_to = pu.id OR l.credit_manager_id = pu.id)
        AND (l.current_stage = 'CREDIT' OR l.current_stage IS NULL)
        AND (l.credit_status IS NULL OR l.credit_status IN ('PENDING', 'IN_ASSESSMENT'))
        AND (LOWER(l.status) NOT LIKE '%reject%' AND LOWER(l.status) NOT LIKE '%fraud%')
      WHERE (pu.role = 'CREDIT' OR pu.role = 'ADMIN') AND pu.status = 'ACTIVE'
      GROUP BY pu.id, pu.name, pu.email, pu.role, pu.status, pu.last_seen_at, pu.last_login_at
      ORDER BY pu.name ASC;
    `);
    underwriters = rows || [];
  } catch (puErr) {
    console.error("[getAllOfficersWithMetrics puErr]:", puErr.message);
  }

  const now = Date.now();
  return underwriters.map((u) => {
    const lastSeen = u.last_seen_at ? new Date(u.last_seen_at).getTime() : 0;
    const isOnline = lastSeen > 0 && (now - lastSeen) / 1000 <= ONLINE_THRESHOLD_SECONDS;
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      status: u.status,
      last_seen_at: u.last_seen_at,
      active_leads: Number(u.active_leads || 0),
      is_online: isOnline,
    };
  });
}

/**
 * Automatically assign a single lead to the least-loaded active Credit Underwriter
 */
async function autoAssignLeadToCredit(leadId, preferredOfficerId = null) {
  const connection = await pool.getConnection();
  await connection.beginTransaction();

  try {
    const [leads] = await connection.query(
      "SELECT * FROM leads WHERE (id = ? OR lead_number = ? OR application_no = ?) FOR UPDATE;",
      [leadId, leadId, leadId]
    );

    if (leads.length === 0) {
      await connection.rollback();
      return null;
    }

    const lead = leads[0];
    const canonicalLeadId = lead.lead_number || lead.application_no || `FL-LEAD-${String(lead.id).padStart(4, "0")}`;

    // Track lead status strictly from lead.status: Never auto-assign non-credit leads
    const rawStatus = String(lead.status || '').trim().toLowerCase();
    const ineligibleStatuses = [
      'new', 'new_lead', 'draft', 'telecaller_draft', 'telecaller_pending', 'telecaller_in_progress',
      'approved', 'sent_to_accounts', 'sent_to_account', 'disbursed', 'closed', 'rejected', 'loan_reject', 'forwarded_reject'
    ];
    if (ineligibleStatuses.includes(rawStatus) || rawStatus.includes('reject') || rawStatus.includes('telecaller')) {
      await connection.rollback();
      return null;
    }

    // If lead is already assigned to a valid credit manager, ensure sync and return
    const currentCreditOfficerId = lead.credit_assigned_to || lead.credit_manager_id;
    if (currentCreditOfficerId && !preferredOfficerId) {
      const [existingCm] = await connection.query(
        "SELECT id, name, email FROM panel_users WHERE id = ? AND (role = 'CREDIT' OR role = 'ADMIN') AND status = 'ACTIVE'",
        [currentCreditOfficerId]
      );
      if (existingCm.length > 0) {
        if (!lead.credit_assigned_to || !lead.credit_manager_id) {
          await connection.query(
            "UPDATE leads SET credit_assigned_to = ?, credit_manager_id = ? WHERE id = ?",
            [existingCm[0].id, existingCm[0].id, lead.id]
          );
        }
        await connection.commit();
        return { success: true, leadId: canonicalLeadId, assignedTo: existingCm[0] };
      }
    }

    // Determine target officer
    let targetOfficer = null;
    if (preferredOfficerId) {
      const [preferredRows] = await connection.query(
        "SELECT id, name, email FROM panel_users WHERE id = ? AND (role = 'CREDIT' OR role = 'ADMIN') AND status = 'ACTIVE'",
        [preferredOfficerId]
      );
      if (preferredRows.length > 0) {
        targetOfficer = preferredRows[0];
      }
    }

    // If no preferred, pick least loaded online credit underwriter
    if (!targetOfficer) {
      const leastLoaded = await getLeastLoadedOfficer("CREDIT", connection);
      if (leastLoaded && leastLoaded.officer) {
        targetOfficer = leastLoaded.officer;
      }
    }

    // Fallback: pick any active credit manager with least active pending leads
    if (!targetOfficer) {
      const [allActive] = await connection.query(
        "SELECT id, name, email FROM panel_users WHERE (role = 'CREDIT' OR role = 'ADMIN') AND status = 'ACTIVE' ORDER BY id ASC"
      );
      if (allActive.length > 0) {
        const activeIds = allActive.map(cm => cm.id);
        const [counts] = await connection.query(
          `SELECT COALESCE(credit_assigned_to, credit_manager_id) as cm_id, COUNT(*) as c 
           FROM leads 
           WHERE (credit_assigned_to IN (?) OR credit_manager_id IN (?)) 
             AND (credit_status IS NULL OR credit_status IN ('PENDING', 'IN_ASSESSMENT'))
             AND LOWER(status) NOT LIKE '%reject%' AND LOWER(status) NOT LIKE '%fraud%'
           GROUP BY COALESCE(credit_assigned_to, credit_manager_id)`,
          [activeIds, activeIds]
        );
        const countMap = new Map();
        for (const row of counts) {
          countMap.set(Number(row.cm_id), Number(row.c || 0));
        }

        let minCount = Infinity;
        let best = allActive[0];
        for (const cm of allActive) {
          const c = countMap.get(Number(cm.id)) || 0;
          if (c < minCount) {
            minCount = c;
            best = cm;
          }
        }
        targetOfficer = best;
      }
    }

    if (!targetOfficer) {
      await connection.rollback();
      return null;
    }

    await connection.query(`
      UPDATE leads
      SET current_stage = 'CREDIT',
          credit_assigned_to = ?,
          credit_assigned_at = NOW(),
          credit_status = COALESCE(credit_status, 'IN_ASSESSMENT'),
          credit_manager_id = ?,
          reviewed_by = ?,
          updated_at = NOW()
      WHERE id = ?;
    `, [targetOfficer.id, targetOfficer.id, `Credit Manager: ${targetOfficer.name}`, lead.id]);

    await connection.query(`
      INSERT INTO lead_assignment_history
        (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
      VALUES
        (?, ?, ?, ?, ?, 'CREDIT', NOW(), 'AUTO_ASSIGN', 0, 'System Auto-Assign', 'ASSIGNED', ?, NOW());
    `, [
      canonicalLeadId,
      lead.id,
      targetOfficer.id,
      targetOfficer.name,
      targetOfficer.email || '',
      `Automatically assigned to ${targetOfficer.name} on status change / stage entry.`
    ]);

    await connection.commit();
    return {
      success: true,
      leadId: canonicalLeadId,
      assignedTo: targetOfficer,
    };
  } catch (err) {
    await connection.rollback();
    console.error("[autoAssignLeadToCredit Error]:", err.message);
    return null;
  } finally {
    connection.release();
  }
}

/**
 * Auto-sweep and assign any unassigned pending credit leads to active underwriters
 * Strictly tracks pipeline eligibility from lead.status
 */
async function autoAssignUnassignedCreditLeads() {
  try {
    const [unassigned] = await pool.query(`
      SELECT id, lead_number FROM leads
      WHERE LOWER(TRIM(status)) IN (
        'sent_to_credit', 'under_credit_review', 'credit_pending', 'credit_in_assessment'
      )
      AND LOWER(TRIM(status)) NOT IN (
        'new', 'new_lead', 'draft', 'telecaller_draft', 'telecaller_pending', 'telecaller_in_progress',
        'approved', 'sent_to_accounts', 'sent_to_account', 'disbursed', 'closed', 'rejected', 'loan_reject', 'forwarded_reject'
      )
      AND (
        credit_assigned_to IS NULL 
        OR credit_assigned_to = 0 
        OR credit_manager_id IS NULL 
        OR credit_manager_id = 0
        OR credit_assigned_to NOT IN (SELECT id FROM panel_users WHERE (role = 'CREDIT' OR role = 'ADMIN') AND status = 'ACTIVE')
      )
      AND LOWER(status) NOT LIKE '%reject%'
      AND LOWER(status) NOT LIKE '%fraud%'
      ORDER BY id ASC
      LIMIT 10
    `);

    for (const l of unassigned) {
      await autoAssignLeadToCredit(l.id);
    }
  } catch (err) {
    console.error("[autoAssignUnassignedCreditLeads Error]:", err.message);
  }
}

/**
 * Automatically assign a Sanction-stage lead to active non-Head Sanction staff.
 * - Currently only Rajesh Mishra is active Sanction staff, so all cases route to him.
 * - As soon as additional Sanction staff members are added in panel_users (role='SANCTION', status='ACTIVE'),
 *   new unassigned cases distribute automatically (least-loaded first) across all active Sanction staff.
 * - Sanction Head (Joti Jaipal) is excluded because she oversees all cases and holds final approval only.
 */
async function autoAssignLeadToSanction(leadId, preferredOfficerId = null) {
  const connection = await pool.getConnection();
  await connection.beginTransaction();

  try {
    const [leads] = await connection.query(
      "SELECT * FROM leads WHERE (id = ? OR lead_number = ? OR application_no = ?) FOR UPDATE;",
      [leadId, leadId, leadId]
    );

    if (!Array.isArray(leads) || leads.length === 0) {
      await connection.rollback();
      return null;
    }

    const lead = leads[0];
    const canonicalLeadId = lead.lead_number || lead.application_no || `FL-LEAD-${String(lead.id).padStart(4, "0")}`;
    const rawStatus = String(lead.status || '').trim().toLowerCase();
    const rawStage = String(lead.current_stage || '').trim().toUpperCase();

    const blockedStatuses = [
      'new', 'new_lead', 'draft', 'telecaller_draft', 'telecaller_pending', 'telecaller_in_progress',
      'sent_to_credit', 'under_credit_review', 'credit_pending', 'credit_in_assessment',
      'approved', 'sent_to_accounts', 'sent_to_account', 'sent to accounts', 'sent to account',
      'disbursed', 'closed', 'rejected', 'loan_reject', 'forwarded_reject'
    ];
    if (blockedStatuses.includes(rawStatus) || rawStatus.includes('reject') || rawStatus.includes('telecaller')) {
      await connection.rollback();
      return null;
    }

    const isEligibleSanction =
      SANCTION_ACTIVE_STATUSES.includes(rawStatus) ||
      rawStatus.includes('sanction') ||
      rawStage === 'SANCTION';

    if (!isEligibleSanction) {
      await connection.rollback();
      return null;
    }

    // Check if already assigned to an active non-Head Sanction staff member
    const currentSanctionId = Number(lead.sanction_assigned_to || lead.sanction_manager_id || 0);
    if (currentSanctionId > 0 && !preferredOfficerId) {
      const [existingStaff] = await connection.query(
        `SELECT id, name, email FROM panel_users WHERE id = ? AND ${SANCTION_STAFF_WHERE} LIMIT 1`,
        [currentSanctionId]
      );
      if (Array.isArray(existingStaff) && existingStaff.length > 0) {
        if (Number(lead.sanction_assigned_to || 0) !== existingStaff[0].id || Number(lead.sanction_manager_id || 0) !== existingStaff[0].id) {
          await connection.query(
            "UPDATE leads SET sanction_assigned_to = ?, sanction_manager_id = ? WHERE id = ?",
            [existingStaff[0].id, existingStaff[0].id, lead.id]
          );
        }
        await connection.commit();
        return { success: true, leadId: canonicalLeadId, assignedTo: existingStaff[0], alreadyAssigned: true };
      }
    }

    let targetOfficer = null;
    if (preferredOfficerId) {
      const [prefRows] = await connection.query(
        `SELECT id, name, email FROM panel_users WHERE id = ? AND ${SANCTION_STAFF_WHERE} LIMIT 1`,
        [preferredOfficerId]
      );
      if (Array.isArray(prefRows) && prefRows.length > 0) {
        targetOfficer = prefRows[0];
      }
    }

    // 1. Prefer least-loaded online Sanction staff when more than one online staff exist
    if (!targetOfficer) {
      const leastLoaded = await getLeastLoadedOfficer("SANCTION", connection);
      if (leastLoaded && leastLoaded.officer) {
        targetOfficer = leastLoaded.officer;
      }
    }

    // 2. Distribute evenly (least active cases first) across ALL active non-Head Sanction staff
    if (!targetOfficer) {
      const [allStaff] = await connection.query(
        `SELECT id, name, email FROM panel_users WHERE ${SANCTION_STAFF_WHERE} ORDER BY id ASC`
      );
      if (Array.isArray(allStaff) && allStaff.length > 0) {
        if (allStaff.length === 1) {
          targetOfficer = allStaff[0];
        } else {
          const staffIds = allStaff.map(u => u.id);
          const [counts] = await connection.query(
            `SELECT COALESCE(sanction_assigned_to, sanction_manager_id) AS sm_id, COUNT(*) AS c
             FROM leads
             WHERE (sanction_assigned_to IN (?) OR sanction_manager_id IN (?))
               AND LOWER(TRIM(COALESCE(status, ''))) NOT IN ('approved', 'sent_to_accounts', 'sent_to_account', 'disbursed', 'closed', 'rejected', 'loan_reject', 'forwarded_reject')
               AND LOWER(COALESCE(status, '')) NOT LIKE '%reject%'
             GROUP BY COALESCE(sanction_assigned_to, sanction_manager_id)`,
            [staffIds, staffIds]
          );
          const countMap = new Map();
          for (const row of counts) {
            countMap.set(Number(row.sm_id), Number(row.c || 0));
          }
          let minCount = Infinity;
          let best = allStaff[0];
          for (const st of allStaff) {
            const c = countMap.get(Number(st.id)) || 0;
            if (c < minCount) {
              minCount = c;
              best = st;
            }
          }
          targetOfficer = best;
        }
      }
    }

    if (!targetOfficer) {
      await connection.rollback();
      return null;
    }

    await connection.query(
      `UPDATE leads
       SET sanction_assigned_to = ?,
           sanction_manager_id = ?,
           current_stage = CASE WHEN UPPER(COALESCE(current_stage, '')) IN ('ACCOUNTS', 'ACCOUNT', 'DISBURSAL', 'DISBURSED', 'CLOSED') THEN current_stage ELSE 'SANCTION' END,
           updated_at = NOW()
       WHERE id = ?`,
      [targetOfficer.id, targetOfficer.id, lead.id]
    );

    try {
      await connection.query(
        `INSERT INTO lead_assignment_history
           (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
         VALUES
           (?, ?, ?, ?, ?, 'SANCTION', NOW(), 'AUTO_ASSIGN', 0, 'System Auto-Assign', 'ASSIGNED', ?, NOW())`,
        [
          canonicalLeadId,
          lead.id,
          targetOfficer.id,
          targetOfficer.name,
          targetOfficer.email || '',
          `Automatically assigned to Sanction Staff ${targetOfficer.name}`
        ]
      );
    } catch {}

    await connection.commit();
    return {
      success: true,
      leadId: canonicalLeadId,
      assignedTo: targetOfficer
    };
  } catch (err) {
    await connection.rollback();
    console.error("[autoAssignLeadToSanction Error]:", err.message);
    return null;
  } finally {
    connection.release();
  }
}

/**
 * Auto-sweep unassigned Sanction-stage leads across active non-Head Sanction staff.
 * Routes all unassigned cases to Rajesh Mishra while he is the sole Sanction staff,
 * and distributes automatically across team members as more Sanction staff are added.
 */
async function autoAssignUnassignedSanctionLeads(limit = 50) {
  try {
    const statusListSql = SANCTION_ACTIVE_STATUSES.map(s => `'${s}'`).join(',');
    const [unassigned] = await pool.query(`
      SELECT id, lead_number
      FROM leads
      WHERE (
        LOWER(TRIM(COALESCE(status, ''))) IN (${statusListSql})
        OR UPPER(COALESCE(current_stage, '')) = 'SANCTION'
      )
      AND LOWER(TRIM(COALESCE(status, ''))) NOT IN (
        'new', 'new_lead', 'draft', 'telecaller_draft', 'telecaller_pending', 'telecaller_in_progress',
        'sent_to_credit', 'under_credit_review', 'credit_pending', 'credit_in_assessment',
        'approved', 'sent_to_accounts', 'sent_to_account', 'sent to accounts', 'sent to account',
        'disbursed', 'closed', 'rejected', 'loan_reject', 'forwarded_reject'
      )
      AND LOWER(COALESCE(status, '')) NOT LIKE '%reject%'
      AND LOWER(COALESCE(status, '')) NOT LIKE '%telecaller%'
      AND (
        sanction_assigned_to IS NULL
        OR sanction_assigned_to = 0
        OR sanction_assigned_to = ''
        OR sanction_manager_id IS NULL
        OR sanction_manager_id = 0
        OR sanction_assigned_to NOT IN (SELECT id FROM panel_users WHERE ${SANCTION_STAFF_WHERE})
      )
      ORDER BY id ASC
      LIMIT ?
    `, [Number(limit) || 50]);

    for (const l of (Array.isArray(unassigned) ? unassigned : [])) {
      await autoAssignLeadToSanction(l.id);
    }
  } catch (err) {
    console.error("[autoAssignUnassignedSanctionLeads Error]:", err.message);
  }
}

module.exports = {
  ONLINE_THRESHOLD_SECONDS,
  recordHeartbeat,
  isUserOnline,
  getEligibleOnlineOfficers,
  getLeastLoadedOfficer,
  claimNextLead,
  autoAssignLeadToCredit,
  autoAssignUnassignedCreditLeads,
  autoAssignLeadToSanction,
  autoAssignUnassignedSanctionLeads,
  reassignLead,
  bulkReassignLeads,
  transitionStage,
  getAssignmentHistory,
  getOfficersWithWorkload,
};

