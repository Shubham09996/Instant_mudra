import pool from '../config/db.js';
import leadDistributionEngine from '../services/leadDistributionEngine.js';

export const branchController = {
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
   * Create a new branch (Admin only)
   */
  async createBranch(req, res) {
    try {
      const { name, code, city, state, address, phone, email, lead_percentage, manager_id } = req.body;

      if (!name || !code) {
        return res.status(400).json({ success: false, message: 'Branch Name and Branch Code are required.' });
      }

      const cleanCode = String(code).trim().toUpperCase();
      const pct = parseFloat(lead_percentage) || 0.00;

      // Check duplicate code
      const [existing] = await pool.query('SELECT id FROM branches WHERE code = ?', [cleanCode]);
      if (existing && existing.length > 0) {
        return res.status(400).json({ success: false, message: `Branch Code '${cleanCode}' already exists.` });
      }

      const [insertResult] = await pool.query(`
        INSERT INTO branches (name, code, city, state, address, phone, email, lead_percentage, auto_distribution_enabled, manager_id, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'ACTIVE')
      `, [
        String(name).trim(),
        cleanCode,
        city ? String(city).trim() : null,
        state ? String(state).trim() : null,
        address ? String(address).trim() : null,
        phone ? String(phone).trim() : null,
        email ? String(email).trim().toLowerCase() : null,
        pct,
        manager_id ? Number(manager_id) : null
      ]);

      const branchId = insertResult.insertId;

      // If a manager was assigned, update panel_users with branch_id
      if (manager_id) {
        await pool.query('UPDATE panel_users SET branch_id = ?, role = "BRANCH_MANAGER" WHERE id = ?', [branchId, manager_id]);
      }

      return res.status(201).json({
        success: true,
        message: `Branch '${name}' (${cleanCode}) created successfully.`,
        data: { id: branchId, name, code: cleanCode, lead_percentage: pct }
      });
    } catch (error) {
      console.error('[Branch Controller Error - createBranch]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Update branch metadata
   */
  async updateBranch(req, res) {
    try {
      const { id } = req.params;
      const cleanId = parseInt(id, 10);
      if (isNaN(cleanId) || cleanId <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid branch ID.' });
      }

      const { name, code, city, state, address, phone, email, manager_id, lead_percentage, status, auto_distribution_enabled } = req.body;

      const [existing] = await pool.query('SELECT id, manager_id FROM branches WHERE id = ?', [cleanId]);
      if (!existing || existing.length === 0) {
        return res.status(404).json({ success: false, message: 'Branch not found.' });
      }

      const updateFields = [];
      const updateParams = [];

      if (name !== undefined) { updateFields.push('name = ?'); updateParams.push(String(name).trim()); }
      if (code !== undefined) { updateFields.push('code = ?'); updateParams.push(String(code).trim().toUpperCase()); }
      if (city !== undefined) { updateFields.push('city = ?'); updateParams.push(String(city).trim()); }
      if (state !== undefined) { updateFields.push('state = ?'); updateParams.push(String(state).trim()); }
      if (address !== undefined) { updateFields.push('address = ?'); updateParams.push(address ? String(address).trim() : null); }
      if (phone !== undefined) { updateFields.push('phone = ?'); updateParams.push(phone ? String(phone).trim() : null); }
      if (email !== undefined) { updateFields.push('email = ?'); updateParams.push(email ? String(email).trim().toLowerCase() : null); }
      if (lead_percentage !== undefined) {
        const parsed = parseFloat(lead_percentage);
        updateFields.push('lead_percentage = ?');
        updateParams.push(isNaN(parsed) ? 0 : Math.max(0, Math.min(100, Math.round(parsed * 100) / 100)));
      }
      if (status !== undefined) { updateFields.push('status = ?'); updateParams.push(status); }
      if (auto_distribution_enabled !== undefined) { updateFields.push('auto_distribution_enabled = ?'); updateParams.push(auto_distribution_enabled ? 1 : 0); }
      if (manager_id !== undefined) {
        const cleanMgrId = manager_id ? parseInt(manager_id, 10) : null;
        const validMgrId = cleanMgrId && !isNaN(cleanMgrId) && cleanMgrId > 0 ? cleanMgrId : null;
        updateFields.push('manager_id = ?');
        updateParams.push(validMgrId);

        // Assign manager in panel_users
        if (validMgrId) {
          await pool.query('UPDATE panel_users SET branch_id = ?, role = "BRANCH_MANAGER" WHERE id = ?', [cleanId, validMgrId]);
        }
      }

      if (updateFields.length > 0) {
        updateParams.push(cleanId);
        await pool.query(`UPDATE branches SET ${updateFields.join(', ')} WHERE id = ?`, updateParams);
      }

      return res.status(200).json({ success: true, message: 'Branch updated successfully.' });
    } catch (error) {
      console.error('[Branch Controller Error - updateBranch]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Bulk update lead distribution percentages across all branches (Admin Master Control)
   */
  async updatePercentages(req, res) {
    try {
      const { allocations } = req.body;

      if (!Array.isArray(allocations) || allocations.length === 0) {
        return res.status(400).json({ success: false, message: 'Valid allocations array is required.' });
      }

      let totalPct = 0;
      for (const item of allocations) {
        const rawPct = item.lead_percentage !== undefined ? item.lead_percentage : (item.percentage !== undefined ? item.percentage : item.pct);
        const pct = Math.max(0, parseFloat(rawPct) || 0);
        totalPct += pct;
      }

      // Check if percentages sum to roughly 100% (tolerance 0.5%)
      const isTotal100 = Math.abs(totalPct - 100) <= 0.5;

      for (const item of allocations) {
        const rawId = item.id !== undefined ? item.id : (item.branch_id !== undefined ? item.branch_id : item.branchId);
        const cleanId = parseInt(rawId, 10);
        if (isNaN(cleanId) || cleanId <= 0) {
          console.warn('[Branch Controller updatePercentages]: Skipping invalid branch ID:', rawId);
          continue;
        }

        const rawPct = item.lead_percentage !== undefined ? item.lead_percentage : (item.percentage !== undefined ? item.percentage : item.pct);
        const parsed = parseFloat(rawPct);
        const cleanPct = isNaN(parsed) ? 0 : Math.max(0, Math.min(100, Math.round(parsed * 100) / 100));

        await pool.query('UPDATE branches SET lead_percentage = ? WHERE id = ?', [cleanPct, cleanId]);
      }

      const refreshed = await leadDistributionEngine.getBranchDistributionMetrics();

      return res.status(200).json({
        success: true,
        message: `Branch lead distribution percentages updated successfully. Total: ${totalPct.toFixed(1)}%`,
        isBalanced100: isTotal100,
        data: refreshed
      });
    } catch (error) {
      console.error('[Branch Controller Error - updatePercentages]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Toggle branch auto-distribution or status
   */
  async toggleBranch(req, res) {
    try {
      const { id } = req.params;
      const cleanId = parseInt(id, 10);
      if (isNaN(cleanId) || cleanId <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid branch ID.' });
      }

      const { auto_distribution_enabled, status } = req.body;

      const [existing] = await pool.query('SELECT id, auto_distribution_enabled, status FROM branches WHERE id = ?', [cleanId]);
      if (!existing || existing.length === 0) {
        return res.status(404).json({ success: false, message: 'Branch not found.' });
      }

      const current = existing[0];
      const newAuto = auto_distribution_enabled !== undefined ? (auto_distribution_enabled ? 1 : 0) : (current.auto_distribution_enabled ? 0 : 1);
      const newStatus = status !== undefined ? status : current.status;

      await pool.query('UPDATE branches SET auto_distribution_enabled = ?, status = ? WHERE id = ?', [newAuto, newStatus, cleanId]);

      return res.status(200).json({
        success: true,
        message: `Branch #${cleanId} settings updated. Auto-distribution: ${newAuto ? 'ENABLED' : 'DISABLED'}, Status: ${newStatus}`,
        data: { id, auto_distribution_enabled: newAuto, status: newStatus }
      });
    } catch (error) {
      console.error('[Branch Controller Error - toggleBranch]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Delete a branch permanently, safely unlinking any leads or staff first
   */
  async deleteBranch(req, res) {
    try {
      const { id } = req.params;

      const [existing] = await pool.query('SELECT id, name, code FROM branches WHERE id = ?', [id]);
      if (!existing || existing.length === 0) {
        return res.status(404).json({ success: false, message: 'Branch not found.' });
      }

      const branch = existing[0];

      // Safely unlink leads assigned to this branch
      await pool.query('UPDATE leads SET branch_id = NULL, branch_manager_id = NULL WHERE branch_id = ?', [id]);

      // Safely unlink panel users assigned to this branch
      await pool.query('UPDATE panel_users SET branch_id = NULL, branch_manager_id = NULL WHERE branch_id = ?', [id]);

      // Hard delete from branches table
      await pool.query('DELETE FROM branches WHERE id = ?', [id]);

      return res.status(200).json({
        success: true,
        message: `Branch "${branch.name}" (${branch.code}) deleted successfully.`
      });
    } catch (error) {
      console.error('[Branch Controller Error - deleteBranch]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Get Team Leaders for a specific branch (Used when creating staff in dropdown)
   */
  async getBranchTLs(req, res) {
    try {
      const branchId = req.params.branchId || req.query.branchId;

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
          (SELECT COUNT(*) FROM panel_users WHERE team_leader_id = pu.id AND status = 'ACTIVE') as team_member_count
        FROM panel_users pu
        LEFT JOIN branches b ON b.id = pu.branch_id
        WHERE (
          pu.role IN ('TEAM_LEADER', 'TL', 'COLLECTION_TEAM_LEADER', 'CREDIT_TEAM_LEADER', 'SANCTION_TEAM_LEADER')
          OR pu.role LIKE '%LEADER%' 
          OR pu.role LIKE '%_TL'
          OR pu.role IN ('COLLECTION_MANAGEMENT', 'COLLECTION_MANAGER')
        ) AND (pu.status = 'ACTIVE' OR pu.status = '1')
      `;
      const params = [];

      if (branchId && branchId !== 'all') {
        const cleanBId = parseInt(branchId, 10);
        if (!isNaN(cleanBId) && cleanBId > 0) {
          query += ' AND pu.branch_id = ?';
          params.push(cleanBId);
        }
      }

      query += ' ORDER BY pu.name ASC';
      const [tls] = await pool.query(query, params);

      return res.status(200).json({ success: true, data: tls });
    } catch (error) {
      console.error('[Branch Controller Error - getBranchTLs]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Trigger immediate lead distribution across branches strictly by configured percentages
   */
  async distributePendingLeads(req, res) {
    try {
      const adminName = req.user?.name || req.admin?.name || 'Master Admin';
      const result = await leadDistributionEngine.distributePendingQueue(100, adminName);
      return res.status(200).json(result);
    } catch (error) {
      console.error('[Branch Controller Error - distributePendingLeads]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};

export default branchController;
