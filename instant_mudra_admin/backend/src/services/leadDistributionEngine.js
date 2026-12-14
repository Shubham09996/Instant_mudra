import pool from '../config/db.js';

/**
 * Real-time SQL filter for strictly ONLINE staff members (Active within the last 15 minutes)
 */
export const ONLINE_SQL_CONDITION = `
  (pu.status = 'ACTIVE' OR pu.status = '1')
  AND (
    pu.last_seen_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
    OR (pu.last_login_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE) AND pu.last_seen_at IS NULL)
  )
`;

/**
 * Multi-Branch Weighted Lead Auto-Distribution Engine
 * 
 * Strict Admin-Controlled Percentage Distribution:
 * - Reads active branches with auto_distribution_enabled = 1 and lead_percentage > 0.
 * - Uses Weighted Deficit Round-Robin to guarantee that incoming applications
 *   are distributed across branches strictly according to the admin-configured percentages.
 * - STRICT ONLINE ENFORCEMENT: Never assigns leads to offline agents under any circumstance.
 * - As soon as agents come online, pending leads are allocated to them.
 * - STRICT BRANCH BOUNDARY: Leads belonging to a branch are strictly assigned within that branch.
 * - TEAM LEADER ATTRIBUTION: "jis TL ne aage RM ko bheja usi ke credit pe jaana chahiye".
 *   The lead's team_leader_id is preserved and credited to that TL throughout the lifecycle.
 */
export const leadDistributionEngine = {
  /**
   * Release untouched leads assigned to agents who went offline, returning them to the branch queue
   */
  async reclaimStaleOfflineLeads(maxInactiveMinutes = 45) {
    try {
      const [stale] = await pool.query(`
        SELECT l.id, l.lead_number, l.assigned_to, l.branch_id, l.team_leader_id, pu.name as agent_name
        FROM leads l
        JOIN panel_users pu ON (pu.id = l.assigned_to OR CAST(pu.id AS CHAR) = l.assigned_to)
        LEFT JOIN (
          SELECT lead_id, COUNT(*) as call_count 
          FROM telecaller_panel_logs 
          GROUP BY lead_id
        ) tpl ON tpl.lead_id = l.id
        WHERE l.status IN ('NEW_LEAD', 'NEW', 'TELECALLER_PENDING', 'ONBOARDING_PENDING', 'FRESH_LEAD')
          AND l.current_stage = 'TELECALLER'
          AND COALESCE(tpl.call_count, 0) = 0
          AND (
            pu.status NOT IN ('ACTIVE', '1')
            OR (
              (pu.last_seen_at IS NULL OR pu.last_seen_at < DATE_SUB(NOW(), INTERVAL ? MINUTE))
              AND (pu.last_login_at IS NULL OR pu.last_login_at < DATE_SUB(NOW(), INTERVAL ? MINUTE))
            )
          )
      `, [maxInactiveMinutes, maxInactiveMinutes]);

      if (!stale || stale.length === 0) return { reclaimedCount: 0 };

      const ids = stale.map(s => s.id);
      await pool.query(
        `UPDATE leads SET assigned_to = NULL, updated_at = NOW() WHERE id IN (${ids.map(() => '?').join(',')})`,
        ids
      );

      console.log(`⚡ [Auto-Distributor] Reclaimed ${ids.length} untouched lead(s) from offline agents back into awaiting queue.`);
      return { reclaimedCount: ids.length, reclaimedLeads: ids };
    } catch (err) {
      console.warn('[leadDistributionEngine reclaimStaleOfflineLeads Note]:', err.message);
      return { reclaimedCount: 0 };
    }
  },

  /**
   * Distribute a single lead according to admin-defined branch percentages
   */
  async distributeSingleLead(leadId, adminName = 'System Lead Engine') {
    const cleanId = String(leadId).replace(/\D/g, '');
    if (!cleanId) return { success: false, message: 'Invalid lead ID' };

    // 1. Fetch ALL active branches and those configured with lead percentages
    const [allActiveBranches] = await pool.query(`
      SELECT 
        b.id, 
        b.name, 
        b.code, 
        b.city,
        CAST(b.lead_percentage AS DECIMAL(5,2)) as lead_percentage, 
        b.auto_distribution_enabled, 
        b.manager_id,
        pu.name as manager_name
      FROM branches b
      LEFT JOIN panel_users pu ON pu.id = b.manager_id
      WHERE b.status = 'ACTIVE'
      ORDER BY b.id ASC;
    `);

    const [leadRows] = await pool.query('SELECT id, branch_id FROM leads WHERE id = ? LIMIT 1', [cleanId]);
    const existingLeadBranchId = leadRows?.[0]?.branch_id ? Number(leadRows[0].branch_id) : null;

    const branches = (allActiveBranches || []).filter(
      b => Number(b.auto_distribution_enabled) === 1 && Number(b.lead_percentage) > 0
    );

    if (!branches || branches.length === 0) {
      return { 
        success: false, 
        message: 'No active branches with configured lead percentages found in database.' 
      };
    }

    // 2. Fetch today's lead distribution count per branch
    const [branchStats] = await pool.query(`
      SELECT 
        branch_id, 
        COUNT(*) as today_count
      FROM leads
      WHERE branch_id IS NOT NULL 
        AND created_at >= CURDATE()
      GROUP BY branch_id;
    `);

    const statsMap = new Map();
    let totalAssignedToday = 0;
    for (const stat of branchStats) {
      const c = Number(stat.today_count || 0);
      statsMap.set(Number(stat.branch_id), c);
      totalAssignedToday += c;
    }

    const totalWeight = branches.reduce((sum, b) => sum + Number(b.lead_percentage || 0), 0);
    if (totalWeight <= 0) {
      return { success: false, message: 'Total configured branch percentage is 0%.' };
    }

    // 3. Retain lead's existing active branch if set; otherwise compute deficit for each branch
    let bestBranch = existingLeadBranchId
      ? allActiveBranches.find(b => Number(b.id) === existingLeadBranchId) || null
      : null;

    if (!bestBranch) {
      let maxDeficit = -Infinity;

      for (const b of branches) {
        const targetRatio = Number(b.lead_percentage) / totalWeight;
        const actualCount = statsMap.get(b.id) || 0;
        const expectedCount = (totalAssignedToday + 1) * targetRatio;
        const deficit = expectedCount - actualCount;

        if (deficit > maxDeficit) {
          maxDeficit = deficit;
          bestBranch = b;
        }
      }
    }

    if (!bestBranch) {
      bestBranch = branches[0];
    }

    // 4. Within the chosen branch, find ONLINE Team Leaders (TLs) and load-balance by active leads
    let [onlineTLs] = await pool.query(`
      SELECT 
        pu.id, 
        pu.name, 
        pu.email, 
        pu.phone, 
        pu.branch_id,
        pu.branch_manager_id,
        COALESCE(act.active_count, 0) as active_leads,
        COALESCE(today_q.today_count, 0) as today_assigned
      FROM panel_users pu
      LEFT JOIN (
        SELECT team_leader_id, COUNT(*) as active_count
        FROM leads
        WHERE status NOT IN ('REJECTED', 'CLOSED', 'DISBURSED')
        GROUP BY team_leader_id
      ) act ON (act.team_leader_id = pu.id OR act.team_leader_id = CAST(pu.id AS CHAR))
      LEFT JOIN (
        SELECT team_leader_id, COUNT(*) as today_count
        FROM leads
        WHERE created_at >= CURDATE()
        GROUP BY team_leader_id
      ) today_q ON (today_q.team_leader_id = pu.id OR today_q.team_leader_id = CAST(pu.id AS CHAR))
      WHERE pu.branch_id = ? 
        AND pu.role IN ('TEAM_LEADER', 'TL') 
        AND ${ONLINE_SQL_CONDITION}
      ORDER BY active_leads ASC, today_assigned ASC, pu.id ASC;
    `, [bestBranch.id]);

    let chosenTL = (onlineTLs && onlineTLs.length > 0) ? onlineTLs[0] : null;

    // Strict Branch Boundary: If no online TL in this branch, find active TL in THIS SAME branch for custody attribution.
    // ZERO cross-branch spillover!
    if (!chosenTL) {
      const [branchTLs] = await pool.query(`
        SELECT pu.id, pu.name, pu.email, pu.phone, pu.branch_id, pu.branch_manager_id,
               0 as active_leads, 0 as today_assigned
        FROM panel_users pu
        WHERE pu.branch_id = ? 
          AND pu.role IN ('TEAM_LEADER', 'TL') 
          AND (pu.status = 'ACTIVE' OR pu.status = '1')
        ORDER BY pu.id ASC
        LIMIT 1;
      `, [bestBranch.id]);
      chosenTL = (branchTLs && branchTLs.length > 0) ? branchTLs[0] : null;
    }

    // 5. Within the chosen branch, find ONLINE Telecallers / RMs (Agents)
    // Strictly ONLINE only: Offline agents NEVER receive leads!
    const [onlineRMs] = await pool.query(`
      SELECT 
        pu.id, 
        pu.name, 
        pu.email, 
        pu.phone, 
        pu.branch_id,
        pu.branch_manager_id,
        pu.team_leader_id,
        COALESCE(act.active_count, 0) as active_leads,
        COALESCE(today_q.today_count, 0) as today_assigned
      FROM panel_users pu
      LEFT JOIN (
        SELECT assigned_to, COUNT(*) as active_count
        FROM leads
        WHERE status NOT IN ('REJECTED', 'CLOSED', 'DISBURSED')
        GROUP BY assigned_to
      ) act ON (act.assigned_to = pu.id OR act.assigned_to = CAST(pu.id AS CHAR) OR act.assigned_to = pu.name)
      LEFT JOIN (
        SELECT assigned_to, COUNT(*) as today_count
        FROM leads
        WHERE created_at >= CURDATE()
        GROUP BY assigned_to
      ) today_q ON (today_q.assigned_to = pu.id OR today_q.assigned_to = CAST(pu.id AS CHAR) OR today_q.assigned_to = pu.name)
      WHERE pu.branch_id = ? 
        AND pu.role IN ('TELECALLER', 'RM', 'CALLING') 
        AND ${ONLINE_SQL_CONDITION}
      ORDER BY active_leads ASC, today_assigned ASC, pu.id ASC;
    `, [bestBranch.id]);

    let chosenRM = null;
    if (onlineRMs && onlineRMs.length > 0) {
      // Prioritize online RM reporting to the chosen TL so the TL's team gets the lead
      if (chosenTL) {
        const underTL = onlineRMs.filter(r => Number(r.team_leader_id) === Number(chosenTL.id));
        chosenRM = underTL.length > 0 ? underTL[0] : onlineRMs[0];
      } else {
        chosenRM = onlineRMs[0];
      }
    }

    // Attribution: "jis TL ne aage RM ko bheja usi ke credit pe jaana chahiye"
    // Strictly verify that any RM's team_leader_id is a valid TL belonging to THIS SAME branch!
    const [validBranchTLs] = await pool.query(
      'SELECT id FROM panel_users WHERE branch_id = ? AND role IN ("TEAM_LEADER", "TL") AND (status = "ACTIVE" OR status = "1")',
      [bestBranch.id]
    );
    const validBranchTLSet = new Set((validBranchTLs || []).map(t => Number(t.id)));
    const rmTLId = chosenRM?.team_leader_id && validBranchTLSet.has(Number(chosenRM.team_leader_id))
      ? Number(chosenRM.team_leader_id)
      : null;
    const creditedTLId = rmTLId || (chosenTL ? chosenTL.id : null);

    // 6. Update the lead record:
    // If chosenRM is ONLINE: assigned_to = chosenRM.id
    // If NO online RM: assigned_to = NULL (strictly NEVER assign to offline agent!)
    const updateFields = [
      'branch_id = ?',
      'branch_manager_id = ?',
      'current_stage = "TELECALLER"',
      'updated_at = NOW()'
    ];
    const updateParams = [bestBranch.id, bestBranch.manager_id || (chosenTL ? chosenTL.branch_manager_id : null)];

    if (creditedTLId) {
      updateFields.push('team_leader_id = ?');
      updateParams.push(String(creditedTLId));
    }

    if (chosenRM) {
      updateFields.push('assigned_to = ?', 'reviewed_by = ?');
      updateParams.push(chosenRM.id, chosenRM.name);
    } else {
      updateFields.push('assigned_to = NULL');
    }

    updateParams.push(cleanId);
    await pool.query(`UPDATE leads SET ${updateFields.join(', ')} WHERE id = ?`, updateParams);

    // 7. Log the distribution in audit and panel logs
    const remark = chosenRM
      ? `Lead #${cleanId} auto-distributed to ${bestBranch.name} (${bestBranch.lead_percentage}%) -> Team Leader (Credit): #${creditedTLId || 'N/A'} -> Assigned to ONLINE RM: ${chosenRM.name} by ${adminName}.`
      : `Lead #${cleanId} auto-routed to ${bestBranch.name} (${bestBranch.lead_percentage}%) -> Team Leader #${creditedTLId || 'Branch Queue'} by ${adminName}. Awaiting online RM (Protected from offline assignment).`;

    try {
      await pool.query(
        'INSERT INTO panel_logs (lead_id, panel_name, user_name, action, remarks, created_at) VALUES (?, "DISTRIBUTION", ?, "TL_DISTRIBUTED", ?, NOW())',
        [cleanId, adminName, remark]
      );
      if (chosenRM) {
        await pool.query(
          'INSERT INTO telecaller_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "AUTO_DISTRIBUTED", ?, NOW())',
          [cleanId, chosenRM.id, chosenRM.name, `Auto-assigned to ONLINE RM ${chosenRM.name} under Team Leader #${creditedTLId || 'HO'}`]
        );
        await pool.query(
          'INSERT INTO lead_assignment_history (lead_id, stage, assigned_to, assigned_to_name, assigned_by_name, reason, remarks) VALUES (?, "TELECALLER", ?, ?, ?, "AUTO_DISTRIBUTION", ?)',
          [cleanId, chosenRM.id, chosenRM.name, adminName, remark]
        ).catch(() => {});
      }
    } catch { }

    return {
      success: true,
      leadId: cleanId,
      branchId: bestBranch.id,
      branchName: bestBranch.name,
      branchPercentage: bestBranch.lead_percentage,
      branchManagerId: bestBranch.manager_id,
      telecallerId: chosenRM ? chosenRM.id : null,
      telecallerName: chosenRM ? chosenRM.name : null,
      teamLeaderId: creditedTLId,
      teamLeaderName: chosenTL ? chosenTL.name : null,
      message: remark
    };
  },

  /**
   * Distribute all pending unassigned leads across branches strictly by configured percentages
   * Enforces:
   * 1. Offline Agent Protection: Leads are NEVER assigned to offline staff.
   * 2. Branch-Wise Boundary: Leads for branch X only go to staff in branch X.
   * 3. TL Attribution: "jis TL ne aage RM ko bheja usi ke credit pe jaana chahiye".
   */
  async distributePendingQueue(limit = 100, adminName = 'System Batch Distributor') {
    // 0. Reclaim any stale leads stuck on agents who went offline before distributing
    await this.reclaimStaleOfflineLeads(45).catch(() => {});

    // 1. Fetch leads requiring TL assignment OR awaiting Telecaller/RM assignment
    const [unassigned] = await pool.query(`
      SELECT id, name, user_id, source, campaign, source_reference, branch_id, team_leader_id, assigned_to, current_stage, status
      FROM leads
      WHERE status NOT IN ('REJECTED', 'DISBURSED', 'CLOSED')
        AND (
          branch_id IS NULL 
          OR team_leader_id IS NULL OR team_leader_id = 0 OR team_leader_id = ''
          OR assigned_to IS NULL OR assigned_to = 0 OR assigned_to = '' OR assigned_to = 'Unassigned'
        )
        AND (
          current_stage = 'TELECALLER' 
          OR current_stage IS NULL 
          OR status IN ('NEW_LEAD', 'NEW', 'TELECALLER_PENDING', 'FRESH_LEAD', 'ONBOARDING_PENDING')
        )
      ORDER BY id ASC
      LIMIT ?
    `, [Number(limit)]);

    if (!unassigned || unassigned.length === 0) {
      return { 
        distributedCount: 0, 
        message: 'No pending leads requiring branch, TL, or RM allocation in database.' 
      };
    }

    // 2. Fetch ALL active branches (and filter auto-distribution pool for new leads)
    const [allActiveBranches] = await pool.query(`
      SELECT 
        b.id, 
        b.name, 
        b.code, 
        b.city,
        CAST(b.lead_percentage AS DECIMAL(5,2)) as lead_percentage, 
        b.auto_distribution_enabled, 
        b.manager_id
      FROM branches b
      WHERE b.status = 'ACTIVE'
      ORDER BY b.id ASC;
    `);

    const branches = (allActiveBranches || []).filter(
      b => Number(b.auto_distribution_enabled) === 1 && Number(b.lead_percentage) > 0
    );

    if (!branches || branches.length === 0) {
      return { 
        distributedCount: 0, 
        message: 'No active branches with configured lead percentages found in database.' 
      };
    }

    const totalWeight = branches.reduce((sum, b) => sum + Number(b.lead_percentage || 0), 0);
    if (totalWeight <= 0) {
      return { distributedCount: 0, message: 'Total configured branch percentage is 0%.' };
    }

    // 3. Count existing assignments today to establish baseline counts
    const [branchStats] = await pool.query(`
      SELECT branch_id, COUNT(*) as today_count
      FROM leads
      WHERE branch_id IS NOT NULL 
        AND created_at >= CURDATE()
      GROUP BY branch_id;
    `);

    const allBranchPool = (allActiveBranches || []).map(b => {
      const existing = branchStats.find(s => Number(s.branch_id) === Number(b.id));
      return {
        ...b,
        lead_percentage: Number(b.lead_percentage),
        weightRatio: Number(b.lead_percentage) / totalWeight,
        assignedCount: existing ? Number(existing.today_count) : 0
      };
    });

    // In-memory simulation pool to maintain exact proportions throughout the batch
    const branchPool = allBranchPool.filter(
      b => Number(b.auto_distribution_enabled) === 1 && b.lead_percentage > 0
    );

    let totalAssignedToday = branchPool.reduce((sum, b) => sum + b.assignedCount, 0);

    // Preload ALL valid active Team Leaders (TEAM_LEADER / TL) for strict branch validation
    const [validTLRows] = await pool.query(`
      SELECT id, name, branch_id, branch_manager_id
      FROM panel_users
      WHERE role IN ('TEAM_LEADER', 'TL')
        AND (status = 'ACTIVE' OR status = '1')
      ORDER BY id ASC;
    `);
    const validTLById = new Map();
    const staticTLsByBranch = new Map();
    for (const tl of validTLRows || []) {
      validTLById.set(String(tl.id), tl);
      const bId = Number(tl.branch_id);
      if (bId) {
        if (!staticTLsByBranch.has(bId)) staticTLsByBranch.set(bId, []);
        staticTLsByBranch.get(bId).push({ ...tl, rrCount: 0 });
      }
    }

    // 4. Fetch ONLINE Team Leaders cache grouped by branch
    const [allTLs] = await pool.query(`
      SELECT 
        pu.id, 
        pu.name, 
        pu.branch_id,
        pu.branch_manager_id,
        COALESCE(act.active_count, 0) as active_leads,
        COALESCE(today_q.today_count, 0) as today_assigned
      FROM panel_users pu
      LEFT JOIN (
        SELECT team_leader_id, COUNT(*) as active_count
        FROM leads
        WHERE status NOT IN ('REJECTED', 'CLOSED', 'DISBURSED')
        GROUP BY team_leader_id
      ) act ON (act.team_leader_id = pu.id OR act.team_leader_id = CAST(pu.id AS CHAR))
      LEFT JOIN (
        SELECT team_leader_id, COUNT(*) as today_count
        FROM leads
        WHERE created_at >= CURDATE()
        GROUP BY team_leader_id
      ) today_q ON (today_q.team_leader_id = pu.id OR today_q.team_leader_id = CAST(pu.id AS CHAR))
      WHERE pu.role IN ('TEAM_LEADER', 'TL') 
        AND ${ONLINE_SQL_CONDITION}
      ORDER BY pu.branch_id ASC, active_leads ASC, today_assigned ASC;
    `);

    const tlMap = new Map();
    for (const tl of allTLs) {
      const bId = Number(tl.branch_id);
      if (!tlMap.has(bId)) tlMap.set(bId, []);
      tlMap.get(bId).push({
        ...tl,
        active_leads: Number(tl.active_leads),
        today_assigned: Number(tl.today_assigned)
      });
    }

    // 5. Fetch ONLINE Telecallers / RMs cache grouped by branch
    // Strictly ONLINE only: Offline agents NEVER receive leads!
    const [allRMs] = await pool.query(`
      SELECT 
        pu.id, 
        pu.name, 
        pu.branch_id,
        pu.branch_manager_id,
        pu.team_leader_id,
        COALESCE(act.active_count, 0) as active_leads,
        COALESCE(today_q.today_count, 0) as today_assigned
      FROM panel_users pu
      LEFT JOIN (
        SELECT assigned_to, COUNT(*) as active_count
        FROM leads
        WHERE status NOT IN ('REJECTED', 'CLOSED', 'DISBURSED')
        GROUP BY assigned_to
      ) act ON (act.assigned_to = pu.id OR act.assigned_to = CAST(pu.id AS CHAR) OR act.assigned_to = pu.name)
      LEFT JOIN (
        SELECT assigned_to, COUNT(*) as today_count
        FROM leads
        WHERE created_at >= CURDATE()
        GROUP BY assigned_to
      ) today_q ON (today_q.assigned_to = pu.id OR today_q.assigned_to = CAST(pu.id AS CHAR) OR today_q.assigned_to = pu.name)
      WHERE pu.role IN ('TELECALLER', 'RM', 'CALLING') 
        AND ${ONLINE_SQL_CONDITION}
      ORDER BY pu.branch_id ASC, active_leads ASC, today_assigned ASC;
    `);

    const rmMap = new Map();
    for (const rm of allRMs) {
      const bId = Number(rm.branch_id);
      if (!rmMap.has(bId)) rmMap.set(bId, []);
      rmMap.get(bId).push({
        ...rm,
        active_leads: Number(rm.active_leads),
        today_assigned: Number(rm.today_assigned)
      });
    }

    let distributedCount = 0;
    let assignedToRmCount = 0;
    let awaitingRmCount = 0;
    const assignmentsSummary = [];

    for (const lead of unassigned) {
      // Step A: Determine Branch
      // If lead already has a valid active branch_id, retain it!
      let bestBranch = null;
      if (lead.branch_id) {
        bestBranch = allBranchPool.find(b => Number(b.id) === Number(lead.branch_id));
      }

      // Otherwise pick branch with highest deficit according to percentage
      if (!bestBranch) {
        let maxDeficit = -Infinity;
        for (const b of branchPool) {
          const expected = (totalAssignedToday + 1) * b.weightRatio;
          const deficit = expected - b.assignedCount;
          if (deficit > maxDeficit) {
            maxDeficit = deficit;
            bestBranch = b;
          }
        }
      }

      if (!bestBranch) bestBranch = branchPool[0];

      // Step B: Determine Team Leader (STRICTLY belonging to bestBranch.id!)
      // Only keep existing lead.team_leader_id if it is a valid active TL in THIS SAME branch.
      let chosenTLId = null;
      let chosenTLName = null;
      if (lead.team_leader_id) {
        const existingTL = validTLById.get(String(lead.team_leader_id).trim());
        if (existingTL && Number(existingTL.branch_id) === Number(bestBranch.id)) {
          chosenTLId = String(existingTL.id);
          chosenTLName = existingTL.name;
        }
      }

      let branchTLs = tlMap.get(bestBranch.id) || [];
      if ((!chosenTLId || chosenTLId === '0') && branchTLs.length > 0) {
        branchTLs.sort((a, b) => a.active_leads - b.active_leads || a.today_assigned - b.today_assigned);
        chosenTLId = String(branchTLs[0].id);
        chosenTLName = branchTLs[0].name;
      }

      // If no online TL in this branch, pick active TL in THIS SAME branch for custody mapping (strictly no cross-branch fallback!)
      if (!chosenTLId || chosenTLId === '0') {
        const staticTLs = staticTLsByBranch.get(Number(bestBranch.id)) || [];
        if (staticTLs.length > 0) {
          staticTLs.sort((a, b) => a.rrCount - b.rrCount || a.id - b.id);
          chosenTLId = String(staticTLs[0].id);
          chosenTLName = staticTLs[0].name;
          staticTLs[0].rrCount += 1;
        }
      }

      // Step C: Determine Telecaller / RM (Agent)
      // Strictly branch-wise! Only check online RMs belonging to bestBranch.id!
      let branchRMs = rmMap.get(bestBranch.id) || [];
      let chosenRM = null;

      if (branchRMs.length > 0) {
        // Priority 1: Match online RM reporting to this TL
        if (chosenTLId) {
          const underTL = branchRMs.filter(r => String(r.team_leader_id) === String(chosenTLId));
          if (underTL.length > 0) {
            underTL.sort((a, b) => a.active_leads - b.active_leads || a.today_assigned - b.today_assigned);
            chosenRM = underTL[0];
          }
        }
        // Priority 2: Online RM in same branch
        if (!chosenRM) {
          branchRMs.sort((a, b) => a.active_leads - b.active_leads || a.today_assigned - b.today_assigned);
          chosenRM = branchRMs[0];
        }
      }

      // "jis TL ne aage RM ko bheja usi ke credit pe jaana chahiye"
      // Strictly ensure credited TL is a valid TL belonging to bestBranch.id
      let rmTLId = null;
      if (chosenRM?.team_leader_id) {
        const rmTL = validTLById.get(String(chosenRM.team_leader_id));
        if (rmTL && Number(rmTL.branch_id) === Number(bestBranch.id)) {
          rmTLId = String(rmTL.id);
          chosenTLName = rmTL.name;
        }
      }
      const creditedTLId = rmTLId || chosenTLId || null;

      if (creditedTLId && branchTLs.length > 0) {
        const tlEntry = branchTLs.find(t => String(t.id) === String(creditedTLId));
        if (tlEntry) {
          tlEntry.active_leads += 1;
          tlEntry.today_assigned += 1;
        }
      }

      // Step D: Update Lead Record
      const updateFields = [
        'branch_id = ?',
        'branch_manager_id = ?',
        'team_leader_id = ?',
        'current_stage = "TELECALLER"',
        'updated_at = NOW()'
      ];
      const updateParams = [bestBranch.id, bestBranch.manager_id || null, creditedTLId ? String(creditedTLId) : null];

      if (chosenRM) {
        // ONLINE AGENT FOUND: Assign safely
        updateFields.push('assigned_to = ?', 'reviewed_by = ?');
        updateParams.push(chosenRM.id, chosenRM.name);

        chosenRM.active_leads += 1;
        chosenRM.today_assigned += 1;
        assignedToRmCount++;
      } else {
        // NO ONLINE AGENT: assigned_to MUST REMAIN NULL (Never assign offline agents!)
        updateFields.push('assigned_to = NULL');
        awaitingRmCount++;
      }

      updateParams.push(lead.id);
      await pool.query(`UPDATE leads SET ${updateFields.join(', ')} WHERE id = ?`, updateParams);

      // In-memory counter increments
      bestBranch.assignedCount += 1;
      totalAssignedToday += 1;
      distributedCount++;

      // Log assignment history & audit logs
      try {
        const remark = chosenRM
          ? `Lead #${lead.id} auto-distributed in ${bestBranch.name} -> Team Leader (Credit): #${creditedTLId || 'HO'} -> Allocated to ONLINE RM: ${chosenRM.name}.`
          : `Lead #${lead.id} routed to ${bestBranch.name} -> Team Leader #${creditedTLId || 'Branch Queue'}. Awaiting online RM (Protected from offline assignment).`;

        await pool.query(
          'INSERT INTO panel_logs (lead_id, panel_name, user_name, action, remarks, created_at) VALUES (?, "DISTRIBUTION", ?, "TL_DISTRIBUTED", ?, NOW())',
          [lead.id, adminName, remark]
        );

        if (chosenRM) {
          await pool.query(
            'INSERT INTO telecaller_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "AUTO_DISTRIBUTED", ?, NOW())',
            [lead.id, chosenRM.id, chosenRM.name, `Auto-assigned to ONLINE RM ${chosenRM.name} under Team Leader #${creditedTLId || 'HO'}`]
          );
          await pool.query(
            'INSERT INTO lead_assignment_history (lead_id, stage, assigned_to, assigned_to_name, assigned_by_name, reason, remarks) VALUES (?, "TELECALLER", ?, ?, ?, "AUTO_DISTRIBUTION", ?)',
            [lead.id, chosenRM.id, chosenRM.name, adminName, remark]
          ).catch(() => {});
        }
      } catch {}

      assignmentsSummary.push({
        leadId: lead.id,
        branchName: bestBranch.name,
        branchPercentage: `${bestBranch.lead_percentage}%`,
        teamLeader: creditedTLId ? `TL #${creditedTLId}` : (chosenTLName || 'Branch TL'),
        telecaller: chosenRM ? `🟢 ${chosenRM.name} (ONLINE)` : '⏳ Awaiting Online RM'
      });
    }

    return {
      success: true,
      distributedCount,
      assignedToRmCount,
      awaitingRmCount,
      assignments: assignmentsSummary,
      message: `Processed ${distributedCount} leads strictly branch-wise. Allocated ${assignedToRmCount} to ONLINE RMs (credited to their TLs). ${awaitingRmCount} leads awaiting online staff (strictly protected from offline assignment).`
    };
  },

  /**
   * Get live branch distribution analytics: target % vs achieved %
   */
  async getBranchDistributionMetrics() {
    const [branches] = await pool.query(`
      SELECT 
        b.id,
        b.name,
        b.code,
        b.city,
        b.state,
        CAST(b.lead_percentage AS DECIMAL(5,2)) as target_percentage,
        b.auto_distribution_enabled,
        b.status,
        b.manager_id,
        pu.name as manager_name,
        pu.email as manager_email,
        pu.phone as manager_phone,
        (SELECT COUNT(*) FROM panel_users WHERE branch_id = b.id AND role = 'TEAM_LEADER' AND status = 'ACTIVE') as tl_count,
        (SELECT COUNT(*) FROM panel_users WHERE branch_id = b.id AND role = 'TELECALLER' AND status = 'ACTIVE') as telecaller_count,
        (SELECT COUNT(*) FROM panel_users WHERE branch_id = b.id AND status = 'ACTIVE') as total_staff_count,
        (SELECT COUNT(*) FROM leads WHERE branch_id = b.id) as all_time_leads,
        (
          SELECT COUNT(*) FROM leads 
          WHERE branch_id = b.id 
            AND created_at >= CURDATE()
        ) as today_leads
      FROM branches b
      LEFT JOIN panel_users pu ON pu.id = b.manager_id
      ORDER BY b.id ASC;
    `);

    const [totalStats] = await pool.query(`
      SELECT 
        COUNT(*) as all_time_total,
        (SELECT COUNT(*) FROM leads WHERE created_at >= CURDATE()) as today_total
      FROM leads;
    `);

    const allTimeTotal = Number(totalStats[0]?.all_time_total || 0);
    const todayTotal = Number(totalStats[0]?.today_total || 0);

    const enrichedBranches = branches.map(b => {
      const todayLeads = Number(b.today_leads || 0);
      const allTimeLeads = Number(b.all_time_leads || 0);
      const todayAchievedPercentage = todayTotal > 0 ? Number(((todayLeads / todayTotal) * 100).toFixed(1)) : 0;
      const allTimeAchievedPercentage = allTimeTotal > 0 ? Number(((allTimeLeads / allTimeTotal) * 100).toFixed(1)) : 0;

      return {
        ...b,
        lead_percentage: Number(b.target_percentage),
        target_percentage: Number(b.target_percentage),
        today_leads: todayLeads,
        all_time_leads: allTimeLeads,
        today_achieved_pct: todayAchievedPercentage,
        todayAchievedPercentage,
        all_time_achieved_pct: allTimeAchievedPercentage,
        allTimeAchievedPercentage,
        total_staff: Number(b.total_staff_count || 0),
        total_tls: Number(b.tl_count || 0),
        tl_count: Number(b.tl_count || 0),
        telecaller_count: Number(b.telecaller_count || 0),
        total_staff_count: Number(b.total_staff_count || 0)
      };
    });

    const totalTargetPercentage = enrichedBranches.reduce((sum, b) => sum + (b.status === 'ACTIVE' ? b.target_percentage : 0), 0);

    return {
      branches: enrichedBranches,
      summary: {
        totalBranches: enrichedBranches.length,
        activeBranches: enrichedBranches.filter(b => b.status === 'ACTIVE').length,
        totalTargetPercentage: Number(totalTargetPercentage.toFixed(2)),
        isBalanced100: Math.abs(totalTargetPercentage - 100) < 0.01,
        todayTotalLeads: todayTotal,
        allTimeTotalLeads: allTimeTotal
      }
    };
  }
};

export default leadDistributionEngine;
