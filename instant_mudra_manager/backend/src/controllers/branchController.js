import pool from '../config/db.js';
import leadDistributionEngine from '../services/leadDistributionEngine.js';

export const branchController = {
  /**
   * Get the logged-in Branch Manager's assigned branch information and live distribution metrics
   */
  async getMyBranch(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || req.query.branchId;

      if (!branchId) {
        // If user is a general manager or admin with no single branch, return summary of all branches
        const allMetrics = await leadDistributionEngine.getBranchDistributionMetrics();
        return res.status(200).json({
          success: true,
          hasSpecificBranch: false,
          summary: allMetrics.summary,
          branches: allMetrics.branches
        });
      }

      // Fetch specific branch details
      const [bRows] = await pool.query(`
        SELECT 
          b.id,
          b.name,
          b.code,
          b.city,
          b.state,
          b.address,
          b.phone,
          b.email,
          CAST(b.lead_percentage AS DECIMAL(5,2)) as lead_percentage,
          b.auto_distribution_enabled,
          b.status,
          b.manager_id,
          pu.name as manager_name,
          pu.email as manager_email,
          pu.phone as manager_phone
        FROM branches b
        LEFT JOIN panel_users pu ON pu.id = b.manager_id
        WHERE b.id = ?
        LIMIT 1
      `, [branchId]);

      if (!bRows || bRows.length === 0) {
        return res.status(404).json({ success: false, message: 'Assigned branch not found in database.' });
      }

      const branch = bRows[0];

      // Fetch today's total leads and branch leads
      const [todayStats] = await pool.query(`
        SELECT 
          COUNT(*) as total_today,
          SUM(CASE WHEN branch_id = ? THEN 1 ELSE 0 END) as branch_today
        FROM leads
        WHERE DATE(created_at) = CURDATE()
      `, [branchId]);

      const [allTimeStats] = await pool.query(`
        SELECT 
          COUNT(*) as all_time_total,
          SUM(CASE WHEN branch_id = ? THEN 1 ELSE 0 END) as branch_all_time
        FROM leads
      `, [branchId]);

      const totalToday = Number(todayStats[0]?.total_today || 0);
      const branchToday = Number(todayStats[0]?.branch_today || 0);
      const allTimeTotal = Number(allTimeStats[0]?.all_time_total || 0);
      const branchAllTime = Number(allTimeStats[0]?.branch_all_time || 0);

      const todayAchievedPercentage = totalToday > 0 ? Number(((branchToday / totalToday) * 100).toFixed(1)) : 0;
      const allTimeAchievedPercentage = allTimeTotal > 0 ? Number(((branchAllTime / allTimeTotal) * 100).toFixed(1)) : 0;

      // Fetch Team Leaders belonging to this branch
      const [tls] = await pool.query(`
        SELECT 
          pu.id,
          pu.name,
          pu.email,
          pu.phone,
          pu.role,
          pu.status,
          pu.last_login_at,
          pu.last_seen_at,
          (SELECT COUNT(*) FROM panel_users WHERE team_leader_id = pu.id AND status = 'ACTIVE') as team_member_count,
          (SELECT COUNT(*) FROM leads WHERE team_leader_id = pu.id) as total_leads_routed
        FROM panel_users pu
        WHERE pu.branch_id = ? AND pu.role = 'TEAM_LEADER'
        ORDER BY pu.name ASC
      `, [branchId]);

      // Fetch Staff / Telecallers belonging to this branch
      const [staff] = await pool.query(`
        SELECT 
          pu.id,
          pu.name,
          pu.email,
          pu.phone,
          pu.role,
          pu.status,
          pu.team_leader_id,
          tl.name as team_leader_name,
          pu.last_login_at,
          pu.last_seen_at,
          (SELECT COUNT(*) FROM leads WHERE assigned_to = pu.id) as total_leads_assigned
        FROM panel_users pu
        LEFT JOIN panel_users tl ON tl.id = pu.team_leader_id
        WHERE pu.branch_id = ? AND pu.role != 'BRANCH_MANAGER'
        ORDER BY pu.role ASC, pu.name ASC
      `, [branchId]);

      return res.status(200).json({
        success: true,
        hasSpecificBranch: true,
        branch: {
          ...branch,
          lead_percentage: Number(branch.lead_percentage),
          target_percentage: Number(branch.lead_percentage),
          today_leads: branchToday,
          today_total_leads: totalToday,
          today_achieved_pct: todayAchievedPercentage,
          all_time_leads: branchAllTime,
          all_time_total_leads: allTimeTotal,
          all_time_achieved_pct: allTimeAchievedPercentage,
          team_leaders_count: tls.length,
          staff_count: staff.length,
          team_leaders: tls,
          staff_members: staff
        }
      });
    } catch (error) {
      console.error('[Branch Controller Error - getMyBranch]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Get all branches with management details and distribution metrics
   */
  async getBranches(req, res) {
    try {
      const metrics = await leadDistributionEngine.getBranchDistributionMetrics();
      return res.status(200).json({
        success: true,
        count: metrics.branches.length,
        totalTargetPercentage: metrics.summary.totalTargetPercentage,
        isBalanced100: metrics.summary.isBalanced100,
        data: metrics.branches,
        summary: metrics.summary
      });
    } catch (error) {
      console.error('[Branch Controller Error - getBranches]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Get Team Leaders for a specific branch (or manager's assigned branch)
   */
  async getBranchTLs(req, res) {
    try {
      const isBM = ['BRANCH_MANAGER', 'MANAGER'].includes(String(req.manager?.role || req.user?.role || '').toUpperCase());
      const branchId = (isBM && req.branchId) ? req.branchId : (req.params.branchId || req.branchId || req.manager?.branch_id || req.query.branchId);

      let query = `
        SELECT 
          pu.id, 
          pu.name, 
          pu.email, 
          pu.phone, 
          pu.role, 
          pu.branch_id, 
          pu.status,
          b.name as branch_name,
          b.code as branch_code,
          (SELECT COUNT(*) FROM panel_users WHERE team_leader_id = pu.id AND status = 'ACTIVE') as team_member_count
        FROM panel_users pu
        LEFT JOIN branches b ON b.id = pu.branch_id
        WHERE (pu.role IN ('TEAM_LEADER', 'COLLECTION_TEAM_LEADER', 'CREDIT_TEAM_LEADER', 'SANCTION_TEAM_LEADER', 'COLLECTION_MANAGEMENT') OR pu.role LIKE '%_TL' OR pu.role LIKE '%TEAM_LEADER%') AND pu.status = 'ACTIVE'
      `;
      const params = [];

      if (branchId && branchId !== 'all') {
        query += ' AND pu.branch_id = ?';
        params.push(Number(branchId));
      }

      query += ' ORDER BY pu.name ASC';
      const [tls] = await pool.query(query, params);

      return res.status(200).json({ success: true, data: tls });
    } catch (error) {
      console.error('[Branch Controller Error - getBranchTLs]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};

export default branchController;

