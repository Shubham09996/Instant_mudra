const { pool } = require('../config/db');

// Configurable online threshold in seconds (default 60s)
const ONLINE_THRESHOLD_SECONDS = parseInt(process.env.ONLINE_THRESHOLD_SECONDS || '60', 10);

/**
 * Record heartbeat for authenticated user
 * Updates last_seen_at in their corresponding database table
 */
async function recordHeartbeat(user) {
  if (!user || !user.id) return { success: false, message: 'Invalid user payload' };

  const userId = user.id;
  const role = String(user.role || '').toLowerCase();
  const now = new Date();

  let table = 'account_panel_users';
  if (role.includes('fcu')) {
    table = 'fcu_users';
  } else if (role.includes('credit')) {
    table = 'credit_managers';
  } else if (role.includes('telecaller')) {
    table = 'telecallers';
  } else if (role.includes('account') || role.includes('disburs')) {
    table = 'account_panel_users';
  }

  try {
    if (table === 'telecallers') {
      // Telecallers table has last_active_at and current_status
      await pool.query(
        'UPDATE `telecallers` SET last_active_at = NOW(), current_status = "ONLINE" WHERE id = ?',
        [userId]
      );
    } else {
      await pool.query(
        `UPDATE \`${table}\` SET last_seen_at = NOW() WHERE id = ?`,
        [userId]
      );
    }
    return { success: true, online: true, lastSeenAt: now.toISOString(), table };
  } catch (err) {
    console.error(`[Heartbeat Error] Failed to record heartbeat for user ${userId} in ${table}:`, err.message);
    return { success: false, message: err.message };
  }
}

/**
 * Check if a specific user is currently online based on last_seen_at threshold
 */
async function isUserOnline(userId, role, thresholdSeconds = ONLINE_THRESHOLD_SECONDS) {
  if (!userId) return false;
  const r = String(role || '').toLowerCase();

  let query = 'SELECT last_seen_at FROM `account_panel_users` WHERE id = ?';
  if (r.includes('fcu')) {
    query = 'SELECT last_seen_at FROM `fcu_users` WHERE id = ? AND status = "active"';
  } else if (r.includes('credit')) {
    query = 'SELECT last_seen_at FROM `credit_managers` WHERE id = ? AND status = "active"';
  } else if (r.includes('telecaller')) {
    query = 'SELECT last_active_at AS last_seen_at FROM `telecallers` WHERE id = ? AND status = "active"';
  }

  try {
    const [rows] = await pool.query(query, [userId]);
    if (rows.length === 0 || !rows[0].last_seen_at) return false;
    const lastSeen = new Date(rows[0].last_seen_at).getTime();
    const diffSeconds = (Date.now() - lastSeen) / 1000;
    return diffSeconds <= thresholdSeconds;
  } catch (err) {
    console.error('[isUserOnline Error]:', err.message);
    return false;
  }
}

/**
 * Fetch all eligible online officers for a specific workflow stage
 */
async function getEligibleOnlineOfficers(stage, connection = null, thresholdSeconds = ONLINE_THRESHOLD_SECONDS) {
  const conn = connection || pool;
  const s = String(stage || '').toUpperCase();

  if (s === 'FCU') {
    const [officers] = await conn.query(`
      SELECT id, name, email, role, status, last_seen_at
      FROM fcu_users
      WHERE status = 'active'
        AND last_seen_at IS NOT NULL
        AND last_seen_at >= NOW() - INTERVAL ? SECOND
      ORDER BY id ASC;
    `, [thresholdSeconds]);
    return officers;
  }

  if (s === 'CREDIT') {
    const [underwriters] = await conn.query(`
      SELECT id, name, email, role, status, last_seen_at
      FROM credit_managers
      WHERE status = 'active'
        AND last_seen_at IS NOT NULL
        AND last_seen_at >= NOW() - INTERVAL ? SECOND
      ORDER BY id ASC;
    `, [thresholdSeconds]);
    return underwriters;
  }

  return [];
}

/**
 * Find the least-loaded online officer for a stage
 * Counts active leads assigned to each online user in that stage
 */
async function getLeastLoadedOfficer(stage, connection = null, thresholdSeconds = ONLINE_THRESHOLD_SECONDS) {
  const conn = connection || pool;
  const onlineOfficers = await getEligibleOnlineOfficers(stage, conn, thresholdSeconds);
  if (!onlineOfficers || onlineOfficers.length === 0) {
    return null;
  }

  const s = String(stage).toUpperCase();
  const officerLoads = [];

  for (const officer of onlineOfficers) {
    let countSql = '';
    let params = [];

    if (s === 'FCU') {
      countSql = `
        SELECT COUNT(*) as active_count, MAX(fcu_assigned_at) as last_assigned
        FROM leads
        WHERE current_stage = 'FCU'
          AND fcu_assigned_to = ?
          AND fcu_status IN ('PENDING', 'IN_REVIEW', 'QUERY_RAISED');
      `;
      params = [officer.id];
    } else if (s === 'CREDIT') {
      countSql = `
        SELECT COUNT(*) as active_count, MAX(credit_assigned_at) as last_assigned
        FROM leads
        WHERE current_stage = 'CREDIT'
          AND credit_assigned_to = ?
          AND credit_status IN ('PENDING', 'IN_ASSESSMENT');
      `;
      params = [officer.id];
    }

    const [countRows] = await conn.query(countSql, params);
    const activeLoad = countRows[0] ? Number(countRows[0].active_count) : 0;
    const lastAssigned = countRows[0] && countRows[0].last_assigned ? new Date(countRows[0].last_assigned).getTime() : 0;

    officerLoads.push({
      officer,
      activeLoad,
      lastAssigned,
    });
  }

  // Sort by activeLoad ascending; if tied, pick officer who has gone longest without an assignment
  officerLoads.sort((a, b) => {
    if (a.activeLoad !== b.activeLoad) {
      return a.activeLoad - b.activeLoad;
    }
    return a.lastAssigned - b.lastAssigned;
  });

  return officerLoads[0];
}

/**
 * Atomically assign a lead to the least-loaded eligible online user in destination stage
 * Must be executed inside an active transaction with a locked lead record
 */
async function assignLeadToEligibleUser(connection, leadId, stage, assignmentType = 'AUTO', actorUser = null) {
  const s = String(stage).toUpperCase();

  // 1. Lock the lead row to prevent any concurrent assignment race condition
  const [lockedRows] = await connection.query(
    'SELECT * FROM leads WHERE (id = ? OR lead_id = ?) FOR UPDATE;',
    [leadId, leadId]
  );

  if (lockedRows.length === 0) {
    throw new Error(`Lead ${leadId} not found`);
  }

  const lead = lockedRows[0];
  const leadPk = lead.id;
  const canonicalLeadId = lead.lead_id || `GP-LEAD-${String(leadPk).padStart(4, '0')}`;

  // 2. Find eligible online least-loaded officer
  const selection = await getLeastLoadedOfficer(s, connection);

  if (!selection || !selection.officer) {
    // No online officer available -> leave unassigned in pool
    if (s === 'FCU') {
      await connection.query(`
        UPDATE leads
        SET current_stage = 'FCU',
            fcu_assigned_to = NULL,
            fcu_assigned_at = NULL,
            fcu_status = 'PENDING',
            updated_at = NOW()
        WHERE id = ?;
      `, [leadPk]);
    } else if (s === 'CREDIT') {
      await connection.query(`
        UPDATE leads
        SET current_stage = 'CREDIT',
            credit_assigned_to = NULL,
            credit_assigned_at = NULL,
            credit_status = 'PENDING',
            updated_at = NOW()
        WHERE id = ?;
      `, [leadPk]);
    }

    await connection.query(`
      INSERT INTO lead_assignment_history
        (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
      VALUES
        (?, ?, 0, 'Unassigned Pool', 'none@instantmudra.net', ?, NOW(), ?, ?, ?, 'UNASSIGNED', 'No eligible online officers available. Lead placed in unassigned pool.', NOW());
    `, [
      canonicalLeadId,
      leadPk,
      s,
      assignmentType,
      actorUser ? actorUser.id : null,
      actorUser ? (actorUser.name || actorUser.username) : 'System Engine',
    ]);

    return {
      assigned: false,
      leadId: canonicalLeadId,
      stage: s,
      reason: 'NO_ONLINE_OFFICERS_AVAILABLE',
    };
  }

  const targetOfficer = selection.officer;

  // 3. Atomically assign to target officer
  if (s === 'FCU') {
    await connection.query(`
      UPDATE leads
      SET current_stage = 'FCU',
          fcu_assigned_to = ?,
          fcu_assigned_at = NOW(),
          fcu_status = 'IN_REVIEW',
          FC_agent = ?,
          updated_at = NOW()
      WHERE id = ?;
    `, [targetOfficer.id, targetOfficer.name, leadPk]);
  } else if (s === 'CREDIT') {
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
    `, [targetOfficer.id, targetOfficer.id, targetOfficer.name, leadPk]);
  }

  // 4. Record audit entry in `lead_assignment_history`
  await connection.query(`
    INSERT INTO lead_assignment_history
      (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
    VALUES
      (?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?, 'ASSIGNED', ?, NOW());
  `, [
    canonicalLeadId,
    leadPk,
    targetOfficer.id,
    targetOfficer.name,
    targetOfficer.email,
    s,
    assignmentType,
    actorUser ? actorUser.id : null,
    actorUser ? (actorUser.name || actorUser.username) : 'System Assignment Engine',
    `Lead atomically assigned to ${targetOfficer.name} (Load: ${selection.activeLoad} active leads) via ${assignmentType}.`
  ]);

  return {
    assigned: true,
    leadId: canonicalLeadId,
    stage: s,
    officer: {
      id: targetOfficer.id,
      name: targetOfficer.name,
      email: targetOfficer.email,
    },
    assignmentType,
    activeLoad: selection.activeLoad,
  };
}

/**
 * Claim the oldest unassigned lead in a stage for the authenticated user
 * Implements atomic row locking (SELECT ... FOR UPDATE) to prevent race conditions
 */
async function claimNextLead(userId, stage, actorUser) {
  const s = String(stage).toUpperCase();

  // 1. Verify user is online
  const isOnline = await isUserOnline(userId, actorUser.role);
  if (!isOnline) {
    const error = new Error('You must be ONLINE with an active heartbeat to claim cases.');
    error.status = 403;
    throw error;
  }

  const connection = await pool.getConnection();
  await connection.beginTransaction();

  try {
    let unassignedSql = '';
    if (s === 'FCU') {
      unassignedSql = `
        SELECT * FROM leads
        WHERE current_stage = 'FCU'
          AND (fcu_assigned_to IS NULL OR fcu_assigned_to = 0)
        ORDER BY created_at ASC, id ASC
        LIMIT 1
        FOR UPDATE;
      `;
    } else if (s === 'CREDIT') {
      unassignedSql = `
        SELECT * FROM leads
        WHERE current_stage = 'CREDIT'
          AND (credit_assigned_to IS NULL OR credit_assigned_to = 0)
        ORDER BY created_at ASC, id ASC
        LIMIT 1
        FOR UPDATE;
      `;
    } else {
      throw new Error(`Stage ${stage} does not support claim-next.`);
    }

    const [candidates] = await connection.query(unassignedSql);

    if (candidates.length === 0) {
      await connection.rollback();
      return { success: false, claimed: false, message: `No unassigned leads available in ${s} stage.` };
    }

    const lead = candidates[0];
    const leadPk = lead.id;
    const canonicalLeadId = lead.lead_id || `GP-LEAD-${String(leadPk).padStart(4, '0')}`;

    // 2. Perform atomic claim
    if (s === 'FCU') {
      await connection.query(`
        UPDATE leads
        SET fcu_assigned_to = ?,
            fcu_assigned_at = NOW(),
            fcu_status = 'IN_REVIEW',
            FC_agent = ?,
            updated_at = NOW()
        WHERE id = ?;
      `, [userId, actorUser.name || 'FCU Officer', leadPk]);
    } else if (s === 'CREDIT') {
      await connection.query(`
        UPDATE leads
        SET credit_assigned_to = ?,
            credit_assigned_at = NOW(),
            credit_status = 'IN_ASSESSMENT',
            credit_manager_id = ?,
            reviewed_by = ?,
            updated_at = NOW()
        WHERE id = ?;
      `, [userId, userId, actorUser.name || 'Credit Underwriter', leadPk]);
    }

    // 3. Write history record
    await connection.query(`
      INSERT INTO lead_assignment_history
        (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
      VALUES
        (?, ?, ?, ?, ?, ?, NOW(), 'CLAIM', ?, ?, 'ASSIGNED', ?, NOW());
    `, [
      canonicalLeadId,
      leadPk,
      userId,
      actorUser.name || 'Officer',
      actorUser.email || '',
      s,
      userId,
      actorUser.name || 'Officer',
      `Officer claimed oldest unassigned case in ${s} queue.`
    ]);

    await connection.commit();

    return {
      success: true,
      claimed: true,
      lead: { id: leadPk, lead_id: canonicalLeadId, ...lead },
      leadId: canonicalLeadId,
      stage: s,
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
 * Reassign a single lead to a target user (Manager / Head / Admin only)
 */
async function reassignLead(leadId, targetUserId, stage, actorUser, remarks = '') {
  const s = String(stage).toUpperCase();

  // Verify target user belongs to the stage and is active
  let targetUser = null;
  if (s === 'FCU') {
    const [rows] = await pool.query('SELECT * FROM fcu_users WHERE id = ? AND status = "active"', [targetUserId]);
    if (rows.length === 0) throw new Error(`Target FCU officer ID ${targetUserId} not found or inactive`);
    targetUser = rows[0];
  } else if (s === 'CREDIT') {
    const [rows] = await pool.query('SELECT * FROM credit_managers WHERE id = ? AND status = "active"', [targetUserId]);
    if (rows.length === 0) throw new Error(`Target Credit underwriter ID ${targetUserId} not found or inactive`);
    targetUser = rows[0];
  } else {
    throw new Error(`Invalid stage ${stage} for reassignment`);
  }

  const connection = await pool.getConnection();
  await connection.beginTransaction();

  try {
    // Lock lead
    const [leads] = await connection.query(
      'SELECT * FROM leads WHERE (id = ? OR lead_id = ?) AND current_stage = ? FOR UPDATE;',
      [leadId, leadId, s]
    );

    if (leads.length === 0) {
      throw new Error(`Lead ${leadId} not found in stage ${s}`);
    }

    const lead = leads[0];
    const canonicalLeadId = lead.lead_id || `GP-LEAD-${String(lead.id).padStart(4, '0')}`;

    // Release previous active assignment in history
    await connection.query(`
      UPDATE lead_assignment_history
      SET released_at = NOW(), status = 'REASSIGNED'
      WHERE lead_pk = ? AND stage = ? AND released_at IS NULL;
    `, [lead.id, s]);

    // Update lead
    if (s === 'FCU') {
      await connection.query(`
        UPDATE leads
        SET fcu_assigned_to = ?,
            fcu_assigned_at = NOW(),
            fcu_status = 'IN_REVIEW',
            FC_agent = ?,
            updated_at = NOW()
        WHERE id = ?;
      `, [targetUser.id, targetUser.name, lead.id]);
    } else if (s === 'CREDIT') {
      await connection.query(`
        UPDATE leads
        SET credit_assigned_to = ?,
            credit_assigned_at = NOW(),
            credit_status = 'IN_ASSESSMENT',
            credit_manager_id = ?,
            reviewed_by = ?,
            updated_at = NOW()
        WHERE id = ?;
      `, [targetUser.id, targetUser.id, targetUser.name, lead.id]);
    }

    // Insert new history record
    await connection.query(`
      INSERT INTO lead_assignment_history
        (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
      VALUES
        (?, ?, ?, ?, ?, ?, NOW(), 'MANUAL_REASSIGN', ?, ?, 'ASSIGNED', ?, NOW());
    `, [
      canonicalLeadId,
      lead.id,
      targetUser.id,
      targetUser.name,
      targetUser.email,
      s,
      actorUser ? actorUser.id : null,
      actorUser ? (actorUser.name || actorUser.username) : 'Manager',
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
 * Bulk reassign multiple leads to a target user (Manager / Head / Admin only)
 */
async function bulkReassignLeads(leadIds, targetUserId, stage, actorUser, remarks = '') {
  if (!Array.isArray(leadIds) || leadIds.length === 0) {
    throw new Error('leadIds array must contain at least one lead ID');
  }

  const s = String(stage).toUpperCase();

  // Verify target user belongs to the stage and is active
  let targetUser = null;
  if (s === 'FCU') {
    const [rows] = await pool.query('SELECT * FROM fcu_users WHERE id = ? AND status = "active"', [targetUserId]);
    if (rows.length === 0) throw new Error(`Target FCU officer ID ${targetUserId} not found or inactive`);
    targetUser = rows[0];
  } else if (s === 'CREDIT') {
    const [rows] = await pool.query('SELECT * FROM credit_managers WHERE id = ? AND status = "active"', [targetUserId]);
    if (rows.length === 0) throw new Error(`Target Credit underwriter ID ${targetUserId} not found or inactive`);
    targetUser = rows[0];
  } else {
    throw new Error(`Invalid stage ${stage} for bulk reassignment`);
  }

  const connection = await pool.getConnection();
  await connection.beginTransaction();

  try {
    const updatedLeadIds = [];

    for (const rawId of leadIds) {
      const [leads] = await connection.query(
        'SELECT * FROM leads WHERE (id = ? OR lead_id = ?) AND current_stage = ? FOR UPDATE;',
        [rawId, rawId, s]
      );

      if (leads.length === 0) {
        continue;
      }

      const lead = leads[0];
      const canonicalLeadId = lead.lead_id || `GP-LEAD-${String(lead.id).padStart(4, '0')}`;

      // Release previous assignment in history
      await connection.query(`
        UPDATE lead_assignment_history
        SET released_at = NOW(), status = 'REASSIGNED'
        WHERE lead_pk = ? AND stage = ? AND released_at IS NULL;
      `, [lead.id, s]);

      // Update assignment
      if (s === 'FCU') {
        await connection.query(`
          UPDATE leads
          SET fcu_assigned_to = ?,
              fcu_assigned_at = NOW(),
              fcu_status = 'IN_REVIEW',
              FC_agent = ?,
              updated_at = NOW()
          WHERE id = ?;
        `, [targetUser.id, targetUser.name, lead.id]);
      } else if (s === 'CREDIT') {
        await connection.query(`
          UPDATE leads
          SET credit_assigned_to = ?,
              credit_assigned_at = NOW(),
              credit_status = 'IN_ASSESSMENT',
              credit_manager_id = ?,
              reviewed_by = ?,
              updated_at = NOW()
          WHERE id = ?;
        `, [targetUser.id, targetUser.id, targetUser.name, lead.id]);
      }

      // Record in history
      await connection.query(`
        INSERT INTO lead_assignment_history
          (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
        VALUES
          (?, ?, ?, ?, ?, ?, NOW(), 'MANUAL_REASSIGN', ?, ?, 'ASSIGNED', ?, NOW());
      `, [
        canonicalLeadId,
        lead.id,
        targetUser.id,
        targetUser.name,
        targetUser.email,
        s,
        actorUser ? actorUser.id : null,
        actorUser ? (actorUser.name || actorUser.username) : 'Manager',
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
 * Stage handoff: Transactionally transitions a lead from one stage to another
 * Automatically invokes assignment engine on the destination stage
 */
async function transitionStage(leadId, targetStage, payload = {}, actorUser = null) {
  const connection = await pool.getConnection();
  await connection.beginTransaction();

  try {
    // 1. Lock lead
    const [leads] = await connection.query(
      'SELECT * FROM leads WHERE (id = ? OR lead_id = ?) FOR UPDATE;',
      [leadId, leadId]
    );

    if (leads.length === 0) {
      throw new Error(`Lead ${leadId} not found`);
    }

    const lead = leads[0];
    const leadPk = lead.id;
    const currentStage = lead.current_stage;
    const canonicalLeadId = lead.lead_id || `GP-LEAD-${String(leadPk).padStart(4, '0')}`;
    const destinationStage = String(targetStage).toUpperCase();

    // 2. Release current stage assignment in history
    await connection.query(`
      UPDATE lead_assignment_history
      SET released_at = NOW(), status = 'HANDED_OFF'
      WHERE lead_pk = ? AND stage = ? AND released_at IS NULL;
    `, [leadPk, currentStage]);

    // 3. Apply stage-specific transition rules
    if (destinationStage === 'CREDIT') {
      // From FCU (VERIFIED) -> CREDIT
      await connection.query(`
        UPDATE leads
        SET current_stage = 'CREDIT',
            status = 'sent_to_credit',
            fcu_status = 'VERIFIED',
            fcu_assigned_to = NULL,
            credit_status = 'PENDING',
            credit_assigned_to = NULL,
            credit_assigned_at = NULL,
            updated_at = NOW()
        WHERE id = ?;
      `, [leadPk]);

      // Automatically assign to eligible online Credit underwriter
      const assignResult = await assignLeadToEligibleUser(
        connection,
        leadPk,
        'CREDIT',
        'STAGE_HANDOFF',
        actorUser
      );

      await connection.commit();
      return { success: true, leadId: canonicalLeadId, fromStage: currentStage, toStage: 'CREDIT', assignResult };
    }

    if (destinationStage === 'DISBURSAL') {
      // From CREDIT (APPROVED) -> DISBURSAL (SENT_TO_ACCOUNTS)
      const approvedAmount = payload.approvedAmount || payload.amount || lead.loan_applied || 0;
      const approvedTenure = payload.approvedTenure || payload.tenure || 7;
      const approvedRoi = payload.approvedRoi || payload.roi || 1.0;

      await connection.query(`
        UPDATE leads
        SET current_stage = 'DISBURSAL',
            status = 'SENT_TO_ACCOUNTS',
            credit_status = 'APPROVED',
            approved_amount = ?,
            approved_tenure = ?,
            approved_roi = ?,
            credit_assigned_to = NULL,
            updated_at = NOW()
        WHERE id = ?;
      `, [approvedAmount, approvedTenure, approvedRoi, leadPk]);

      // Record stage handoff in history
      await connection.query(`
        INSERT INTO lead_assignment_history
          (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
        VALUES
          (?, ?, 0, 'Disbursal Queue', 'disbursal@instantmudra.net', 'DISBURSAL', NOW(), 'STAGE_HANDOFF', ?, ?, 'SENT_TO_ACCOUNTS', ?, NOW());
      `, [
        canonicalLeadId,
        leadPk,
        actorUser ? actorUser.id : null,
        actorUser ? (actorUser.name || actorUser.username) : 'Credit Officer',
        `Lead approved in Credit and moved to Disbursal queue (Approved: ₹${approvedAmount}, Tenure: ${approvedTenure} days, ROI: ${approvedRoi}%/day).`
      ]);

      await connection.commit();

      
      return { success: true, leadId: canonicalLeadId, fromStage: currentStage, toStage: 'DISBURSAL' };
    }

    if (destinationStage === 'REJECTED') {
      const remarks = payload.remarks || payload.reason || 'Case failed verification/underwriting';

      await connection.query(`
        UPDATE leads
        SET current_stage = 'REJECTED',
            status = CASE
              WHEN ? = 'FCU' THEN 'rejected_by_fcu'
              ELSE 'rejected'
            END,
            fcu_status = CASE WHEN ? = 'FCU' THEN 'FAILED' ELSE fcu_status END,
            fcu_remarks = CASE WHEN ? = 'FCU' THEN ? ELSE fcu_remarks END,
            credit_status = CASE WHEN ? = 'CREDIT' THEN 'REJECTED' ELSE credit_status END,
            fcu_assigned_to = NULL,
            credit_assigned_to = NULL,
            updated_at = NOW()
        WHERE id = ?;
      `, [currentStage, currentStage, currentStage, remarks, currentStage, leadPk]);

      await connection.query(`
        INSERT INTO lead_assignment_history
          (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
        VALUES
          (?, ?, 0, 'Rejected', 'none@instantmudra.net', 'REJECTED', NOW(), 'STAGE_HANDOFF', ?, ?, 'REJECTED', ?, NOW());
      `, [
        canonicalLeadId,
        leadPk,
        actorUser ? actorUser.id : null,
        actorUser ? (actorUser.name || actorUser.username) : 'Reviewer',
        `Lead rejected in ${currentStage}: ${remarks}`
      ]);

      await connection.commit();
      return { success: true, leadId: canonicalLeadId, fromStage: currentStage, toStage: 'REJECTED' };
    }

    if (destinationStage === 'FCU') {
      // Sent back to FCU
      const remarks = payload.remarks || payload.comments || 'Sent back to FCU with queries';

      await connection.query(`
        UPDATE leads
        SET current_stage = 'FCU',
            status = 'Sent to FCU',
            fcu_status = 'QUERY_RAISED',
            fcu_remarks = ?,
            credit_status = 'SENT_BACK',
            credit_assigned_to = NULL,
            fcu_assigned_to = NULL,
            updated_at = NOW()
        WHERE id = ?;
      `, [remarks, leadPk]);

      // Automatically assign to eligible online FCU officer
      const assignResult = await assignLeadToEligibleUser(
        connection,
        leadPk,
        'FCU',
        'STAGE_HANDOFF',
        actorUser
      );

      await connection.commit();
      return { success: true, leadId: canonicalLeadId, fromStage: currentStage, toStage: 'FCU', assignResult };
    }

    if (destinationStage === 'TELECALLER') {
      // Sent back to Telecaller
      const remarks = payload.remarks || payload.comments || 'Sent back to Telecaller';

      await connection.query(`
        UPDATE leads
        SET current_stage = 'TELECALLER',
            status = 'ON HOLD',
            credit_status = 'SENT_BACK',
            credit_assigned_to = NULL,
            fcu_assigned_to = NULL,
            updated_at = NOW()
        WHERE id = ?;
      `, [leadPk]);

      await connection.query(`
        INSERT INTO lead_assignment_history
          (lead_id, lead_pk, user_id, user_name, user_email, stage, assigned_at, assignment_type, assigned_by, assigned_by_name, status, remarks, created_at)
        VALUES
          (?, ?, 0, 'Telecaller Stage', 'telecallers@instantmudra.net', 'TELECALLER', NOW(), 'STAGE_HANDOFF', ?, ?, 'SENT_BACK', ?, NOW());
      `, [
        canonicalLeadId,
        leadPk,
        actorUser ? actorUser.id : null,
        actorUser ? (actorUser.name || actorUser.username) : 'Reviewer',
        `Sent back to Telecaller from ${currentStage}: ${remarks}`
      ]);

      await connection.commit();
      return { success: true, leadId: canonicalLeadId, fromStage: currentStage, toStage: 'TELECALLER' };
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

module.exports = {
  ONLINE_THRESHOLD_SECONDS,
  recordHeartbeat,
  isUserOnline,
  getEligibleOnlineOfficers,
  getLeastLoadedOfficer,
  assignLeadToEligibleUser,
  claimNextLead,
  reassignLead,
  bulkReassignLeads,
  transitionStage,
  getAssignmentHistory,
};
