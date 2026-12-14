import pool from '../config/db.js';

/**
 * Multi-Branch Weighted Lead Auto-Distribution Engine
 * 
 * Strict Admin-Controlled Percentage Distribution:
 * - Reads active branches with auto_distribution_enabled = 1 and lead_percentage > 0.
 * - Uses Weighted Deficit Round-Robin to guarantee that incoming applications
 *   are distributed across branches strictly according to the admin-configured percentages.
 * - Within the chosen branch, routes the lead to active Telecallers under their Team Leaders.
 * - Zero fallback: operates strictly on database branch configuration.
 */
export const leadDistributionEngine = {
  /**
   * Distribute a single lead according to admin-defined branch percentages
   */
  async distributeSingleLead(leadId, adminName = 'System Lead Engine') {
    const cleanId = String(leadId).replace(/\D/g, '');
    if (!cleanId) return { success: false, message: 'Invalid lead ID' };

    // 1. Fetch active branches configured with lead percentages
    const [branches] = await pool.query(`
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
        AND b.auto_distribution_enabled = 1 
        AND b.lead_percentage > 0
      ORDER BY b.id ASC;
    `);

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
        AND DATE(created_at) = CURDATE()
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

    // 3. Compute deficit for each branch: Deficit = Expected - Actual
    let bestBranch = null;
    let maxDeficit = -Infinity;

    for (const b of branches) {
      const targetRatio = Number(b.lead_percentage) / totalWeight;
      const actualCount = statsMap.get(b.id) || 0;
      // Expected count after assigning this next lead (N + 1)
      const expectedCount = (totalAssignedToday + 1) * targetRatio;
      const deficit = expectedCount - actualCount;

      if (deficit > maxDeficit) {
        maxDeficit = deficit;
        bestBranch = b;
      }
    }

    if (!bestBranch) {
      bestBranch = branches[0];
    }

    // 4. Within the chosen branch, find active Telecallers and their TLs
    const [telecallers] = await pool.query(`
      SELECT 
        pu.id, 
        pu.name, 
        pu.email, 
        pu.phone, 
        pu.branch_id,
        pu.branch_manager_id,
        pu.team_leader_id,
        tl.name as tl_name,
        COALESCE(today_q.today_count, 0) as today_assigned,
        COALESCE(last_assign.last_time, '2000-01-01 00:00:00') as last_assigned_at
      FROM panel_users pu
      LEFT JOIN panel_users tl ON tl.id = pu.team_leader_id
      LEFT JOIN (
        SELECT assigned_to, COUNT(*) as today_count
        FROM leads
        WHERE DATE(created_at) = CURDATE()
        GROUP BY assigned_to
      ) today_q ON (today_q.assigned_to = pu.id OR today_q.assigned_to = pu.name)
      LEFT JOIN (
        SELECT panel_user_id, MAX(created_at) as last_time
        FROM telecaller_panel_logs
        WHERE action IN ('AUTO_DISTRIBUTED', 'MANUALLY_REASSIGNED')
        GROUP BY panel_user_id
      ) last_assign ON last_assign.panel_user_id = pu.id
      WHERE pu.branch_id = ? 
        AND pu.role = 'TELECALLER' 
        AND pu.status = 'ACTIVE'
      ORDER BY today_assigned ASC, last_assigned_at ASC, pu.id ASC;
    `, [bestBranch.id]);

    const chosenTelecaller = (telecallers && telecallers.length > 0) ? telecallers[0] : null;

    // 5. Update the lead record
    const updateFields = [
      'branch_id = ?',
      'branch_manager_id = ?',
      'updated_at = NOW()'
    ];
    const updateParams = [bestBranch.id, bestBranch.manager_id || null];

    if (chosenTelecaller) {
      updateFields.push('assigned_to = ?');
      updateParams.push(chosenTelecaller.id);

      if (chosenTelecaller.team_leader_id) {
        updateFields.push('team_leader_id = ?');
        updateParams.push(String(chosenTelecaller.team_leader_id));
      }
    }

    updateParams.push(cleanId);
    await pool.query(`UPDATE leads SET ${updateFields.join(', ')} WHERE id = ?`, updateParams);

    // 6. Log the distribution in audit and telecaller panel logs
    const remark = chosenTelecaller
      ? `Lead #${cleanId} auto-distributed to ${bestBranch.name} (${bestBranch.lead_percentage}%) -> Telecaller ${chosenTelecaller.name} (TL: ${chosenTelecaller.tl_name || 'Direct'}) by ${adminName}`
      : `Lead #${cleanId} auto-routed to ${bestBranch.name} (${bestBranch.lead_percentage}%) Queue (Awaiting Staff Assignment) by ${adminName}`;

    try {
      if (chosenTelecaller) {
        await pool.query(
          'INSERT INTO telecaller_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "AUTO_DISTRIBUTED", ?, NOW())',
          [cleanId, chosenTelecaller.id, chosenTelecaller.name, remark]
        );
      }
      await pool.query(
        'INSERT INTO panel_logs (lead_id, panel_name, user_name, action, remarks, created_at) VALUES (?, "DISTRIBUTION", ?, "BRANCH_DISTRIBUTED", ?, NOW())',
        [cleanId, adminName, remark]
      );
    } catch { }

    return {
      success: true,
      leadId: cleanId,
      branchId: bestBranch.id,
      branchName: bestBranch.name,
      branchPercentage: bestBranch.lead_percentage,
      branchManagerId: bestBranch.manager_id,
      telecallerId: chosenTelecaller ? chosenTelecaller.id : null,
      telecallerName: chosenTelecaller ? chosenTelecaller.name : null,
      teamLeaderId: chosenTelecaller ? chosenTelecaller.team_leader_id : null,
      teamLeaderName: chosenTelecaller ? chosenTelecaller.tl_name : null,
      message: remark
    };
  },

  /**
   * Distribute all pending unassigned leads across branches strictly by configured percentages
   */
  async distributePendingQueue(limit = 100, adminName = 'System Batch Distributor') {
    // 1. Fetch unassigned leads
    const [unassigned] = await pool.query(`
      SELECT id, name, user_id, source, campaign, source_reference
      FROM leads
      WHERE (branch_id IS NULL OR assigned_to IS NULL OR assigned_to = 0 OR assigned_to = '' OR assigned_to = 'Unassigned')
        AND status NOT IN ('REJECTED', 'DISBURSED', 'CLOSED')
      ORDER BY id ASC
      LIMIT ?
    `, [Number(limit)]);

    if (!unassigned || unassigned.length === 0) {
      return { distributedCount: 0, message: 'No unassigned leads found in database.' };
    }

    // 2. Fetch active branches configured with lead percentages
    const [branches] = await pool.query(`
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
        AND b.auto_distribution_enabled = 1 
        AND b.lead_percentage > 0
      ORDER BY b.id ASC;
    `);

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
        AND DATE(created_at) = CURDATE()
      GROUP BY branch_id;
    `);

    // In-memory simulation pool to maintain exact proportions throughout the batch
    const branchPool = branches.map(b => {
      const existing = branchStats.find(s => Number(s.branch_id) === Number(b.id));
      return {
        ...b,
        lead_percentage: Number(b.lead_percentage),
        weightRatio: Number(b.lead_percentage) / totalWeight,
        assignedCount: existing ? Number(existing.today_count) : 0
      };
    });

    let totalAssignedToday = branchPool.reduce((sum, b) => sum + b.assignedCount, 0);

    // Fetch telecallers cache grouped by branch
    const [allTelecallers] = await pool.query(`
      SELECT 
        pu.id, 
        pu.name, 
        pu.branch_id,
        pu.team_leader_id,
        tl.name as tl_name,
        COALESCE(today_q.today_count, 0) as today_assigned,
        COALESCE(last_assign.last_time, '2000-01-01 00:00:00') as last_assigned_at
      FROM panel_users pu
      LEFT JOIN panel_users tl ON tl.id = pu.team_leader_id
      LEFT JOIN (
        SELECT assigned_to, COUNT(*) as today_count
        FROM leads
        WHERE DATE(created_at) = CURDATE()
        GROUP BY assigned_to
      ) today_q ON (today_q.assigned_to = pu.id OR today_q.assigned_to = pu.name)
      LEFT JOIN (
        SELECT panel_user_id, MAX(created_at) as last_time
        FROM telecaller_panel_logs
        WHERE action IN ('AUTO_DISTRIBUTED', 'MANUALLY_REASSIGNED')
        GROUP BY panel_user_id
      ) last_assign ON last_assign.panel_user_id = pu.id
      WHERE pu.role = 'TELECALLER' AND pu.status = 'ACTIVE'
      ORDER BY pu.branch_id ASC, today_assigned ASC, last_assigned_at ASC;
    `);

    const telecallerMap = new Map();
    for (const tc of allTelecallers) {
      const bId = Number(tc.branch_id);
      if (!telecallerMap.has(bId)) {
        telecallerMap.set(bId, []);
      }
      telecallerMap.get(bId).push({
        ...tc,
        today_assigned: Number(tc.today_assigned)
      });
    }

    let distributedCount = 0;
    const assignmentsSummary = [];

    for (const lead of unassigned) {
      // Pick branch with highest deficit
      let bestBranch = null;
      let maxDeficit = -Infinity;

      for (const b of branchPool) {
        const expected = (totalAssignedToday + 1) * b.weightRatio;
        const deficit = expected - b.assignedCount;
        if (deficit > maxDeficit) {
          maxDeficit = deficit;
          bestBranch = b;
        }
      }

      if (!bestBranch) bestBranch = branchPool[0];

      // Pick telecaller in that branch
      const branchCallers = telecallerMap.get(bestBranch.id) || [];
      branchCallers.sort((a, b) => a.today_assigned - b.today_assigned);
      const chosenCaller = branchCallers.length > 0 ? branchCallers[0] : null;

      // Update lead
      const updateFields = ['branch_id = ?', 'branch_manager_id = ?', 'updated_at = NOW()'];
      const updateParams = [bestBranch.id, bestBranch.manager_id || null];

      if (chosenCaller) {
        updateFields.push('assigned_to = ?');
        updateParams.push(chosenCaller.id);
        if (chosenCaller.team_leader_id) {
          updateFields.push('team_leader_id = ?');
          updateParams.push(String(chosenCaller.team_leader_id));
        }
      }

      updateParams.push(lead.id);
      await pool.query(`UPDATE leads SET ${updateFields.join(', ')} WHERE id = ?`, updateParams);

      // In-memory counter increments
      bestBranch.assignedCount += 1;
      totalAssignedToday += 1;
      if (chosenCaller) {
        chosenCaller.today_assigned += 1;
      }

      distributedCount++;
      assignmentsSummary.push({
        leadId: lead.id,
        branchName: bestBranch.name,
        branchPercentage: `${bestBranch.lead_percentage}%`,
        telecaller: chosenCaller ? chosenCaller.name : 'Unassigned (Branch Queue)'
      });
    }

    return {
      success: true,
      distributedCount,
      assignments: assignmentsSummary,
      message: `Successfully distributed ${distributedCount} leads across ${branches.length} branches strictly by configured percentages.`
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
            AND DATE(created_at) = CURDATE()
        ) as today_leads
      FROM branches b
      LEFT JOIN panel_users pu ON pu.id = b.manager_id
      ORDER BY b.id ASC;
    `);

    const [totalStats] = await pool.query(`
      SELECT 
        COUNT(*) as all_time_total,
        SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) as today_total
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
