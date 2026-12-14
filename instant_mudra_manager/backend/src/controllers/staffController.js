import staffModel from '../models/staffModel.js';
import userModel from '../models/userModel.js';
import pool from '../config/db.js';

export const staffController = {
  async getAllStaff(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await staffModel.getAllEmployees(branchId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async updateStatus(req, res) {
    try {
      const { panel, id } = req.params;
      const { status } = req.body;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.user?.name || 'Branch Manager';

      if (branchId) {
        const [pu] = await pool.query('SELECT branch_id FROM panel_users WHERE id = ?', [id]);
        if (pu.length > 0 && pu[0].branch_id && Number(pu[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Employee belongs to another branch.' });
        }
      }

      const result = await staffModel.updateStaffStatus(panel, id, status, adminName);
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Staff Controller Status Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async resetPassword(req, res) {
    try {
      const { panel, id } = req.params;
      const { password, pin } = req.body;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.user?.name || 'Branch Manager';

      if (branchId) {
        const [pu] = await pool.query('SELECT branch_id FROM panel_users WHERE id = ?', [id]);
        if (pu.length > 0 && pu[0].branch_id && Number(pu[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Employee belongs to another branch.' });
        }
      }

      const credential = (pin !== undefined || password !== undefined)
        ? { pin, password }
        : `FriendlySalary@${new Date().getFullYear()}`;
      const result = await staffModel.resetPassword(panel, id, credential, adminName);
      return res.status(200).json({
        success: true,
        message: pin ? 'PIN reset successfully' : 'Password reset successfully',
        ...result
      });
    } catch (error) {
      console.error('[Staff Controller Reset Password Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async updateProfile(req, res) {
    try {
      const { panel, id } = req.params;
      const { name, email, phone, role, branch_id, team_leader_id } = req.body;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.user?.name || 'Branch Manager';

      if (branchId) {
        const [pu] = await pool.query('SELECT branch_id FROM panel_users WHERE id = ?', [id]);
        if (pu.length > 0 && pu[0].branch_id && Number(pu[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Employee belongs to another branch.' });
        }
      }

      const result = await staffModel.updateEmployeeProfile(panel, id, { name, email, phone, role, branch_id, team_leader_id }, adminName);
      return res.status(200).json({ success: true, message: 'Employee profile updated successfully', data: result });
    } catch (error) {
      console.error('[Staff Controller Profile Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async reassignQueue(req, res) {
    try {
      const { panel } = req.params;
      const { fromOfficer, toOfficer, justification, caseId } = req.body;
      const adminName = req.manager?.name || req.user?.name || 'Branch Manager';
      const result = await staffModel.reassignQueue(panel, fromOfficer, toOfficer, justification, caseId, adminName);
      return res.status(200).json({ success: true, message: 'Queue / Case reassigned successfully', data: result });
    } catch (error) {
      console.error('[Staff Controller Reassign Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async createEmployee(req, res) {
    try {
      const { name, email, phone, panel, password, pin } = req.body;
      const branchId = req.branchId || req.manager?.branch_id || req.body.branch_id || null;
      const result = await staffModel.createEmployee({ name, email, phone, panel, password, pin, branchId });
      return res.status(201).json({ success: true, message: 'Employee created successfully', data: result });
    } catch (error) {
      console.error('[Staff Controller Create Error]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  async deleteEmployee(req, res) {
    try {
      const { panel, id } = req.params;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.user?.name || req.admin?.name || 'Branch Manager';

      if (branchId) {
        const [pu] = await pool.query('SELECT branch_id FROM panel_users WHERE id = ?', [id]);
        if (pu.length > 0 && pu[0].branch_id && Number(pu[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Employee belongs to another branch.' });
        }
      }

      const result = await staffModel.deleteEmployee(panel, id, adminName);
      return res.status(200).json(result);
    } catch (error) {
      console.error('[Staff Controller Delete Error]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  async getPanelCases(req, res) {
    try {
      const { panel } = req.params;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const timeframe = req.query.timeframe || (req.query.startDate && req.query.endDate ? `custom:${req.query.startDate}:${req.query.endDate}` : null);
      const data = await staffModel.getPanelCases(panel, timeframe, branchId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Cases Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getPanelLogs(req, res) {
    try {
      const { panel } = req.params;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await staffModel.getPanelLogs(panel, branchId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Logs Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getTelecallerCommandCenter(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await staffModel.getTelecallerCommandCenter(branchId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Telecaller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async updateTelecallerLead(req, res) {
    try {
      const { id } = req.params;
      const { stage, telecallerId, disposition, remarks } = req.body;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.user?.name || 'Branch Manager';

      if (branchId) {
        const cleanId = String(id).replace(/\D/g, '');
        const [lRows] = await pool.query('SELECT branch_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1', [cleanId, id]);
        if (lRows.length > 0 && lRows[0].branch_id && Number(lRows[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Lead belongs to another branch.' });
        }
      }

      const result = await staffModel.updateTelecallerLead(id, { stage, telecallerId, disposition, remarks, adminName });
      return res.status(200).json({ success: true, message: 'Telecaller lead updated successfully', data: result });
    } catch (error) {
      console.error('[Staff Controller Telecaller Action Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async autoDistributeTelecallerQueue(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.user?.name || 'Branch Manager';
      const result = await staffModel.autoDistributeTelecallerQueue({ branchId, adminName });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Staff Controller Auto-Distribute Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getTelecallerDistributionPolicy(req, res) {
    try {
      const data = await staffModel.getTelecallerDistributionPolicy();
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Policy Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getFcuCommandCenter(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await staffModel.getFcuCommandCenter(branchId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller FCU Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async updateFcuCase(req, res) {
    try {
      const { id } = req.params;
      const { stage, caseStatus, reviewedBy, rejectionReason } = req.body;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.user?.name || 'Branch Manager';

      if (branchId) {
        const cleanId = String(id).replace(/\D/g, '');
        const [lRows] = await pool.query('SELECT branch_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1', [cleanId, id]);
        if (lRows.length > 0 && lRows[0].branch_id && Number(lRows[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Case belongs to another branch.' });
        }
      }

      const result = await staffModel.updateFcuCase(id, { stage, caseStatus, reviewedBy, rejectionReason, adminName });
      return res.status(200).json({ success: true, message: 'FCU case updated successfully', data: result });
    } catch (error) {
      console.error('[Staff Controller FCU Action Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getFieldCommandCenter(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await staffModel.getFieldCommandCenter(branchId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Field Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async updateFieldReport(req, res) {
    try {
      const { id } = req.params;
      const { outcome, fieldUserId, rejectionReason } = req.body;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.user?.name || 'Branch Manager';

      if (branchId) {
        const cleanId = String(id).replace(/\D/g, '');
        const [lRows] = await pool.query('SELECT branch_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1', [cleanId, id]);
        if (lRows.length > 0 && lRows[0].branch_id && Number(lRows[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Case belongs to another branch.' });
        }
      }

      const result = await staffModel.updateFieldReport(id, { outcome, fieldUserId, rejectionReason, adminName });
      return res.status(200).json({ success: true, message: 'Field report updated successfully', data: result });
    } catch (error) {
      console.error('[Staff Controller Field Action Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getCreditCommandCenter(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await staffModel.getCreditCommandCenter(branchId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Credit Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async updateCreditCase(req, res) {
    try {
      const { id } = req.params;
      const { stage, caseStatus, creditManagerId, rejectionReason } = req.body;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.user?.name || 'Branch Manager';

      if (branchId) {
        const cleanId = String(id).replace(/\D/g, '');
        const [lRows] = await pool.query('SELECT branch_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1', [cleanId, id]);
        if (lRows.length > 0 && lRows[0].branch_id && Number(lRows[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Case belongs to another branch.' });
        }
      }

      const result = await staffModel.updateCreditCase(id, { stage, caseStatus, creditManagerId, rejectionReason, adminName });
      return res.status(200).json({ success: true, message: 'Credit case updated successfully', data: result });
    } catch (error) {
      console.error('[Staff Controller Credit Action Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async autoDistributeCreditQueue(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.user?.name || 'Branch Manager';
      const result = await staffModel.autoDistributeCreditQueue({ branchId, adminName });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Staff Controller Credit Auto-Distribute Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getCreditDistributionPolicy(req, res) {
    try {
      const data = await staffModel.getCreditDistributionPolicy();
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Credit Policy Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getAllStaffOfficers(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await staffModel.getAllStaffOfficers(branchId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Get Officers Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async executeLeadOmniAction(req, res) {
    try {
      const { id } = req.params;
      const {
        actionType,
        targetPanel,
        targetStage,
        assignedStaffId,
        rejectionReasons,
        fraudStatus,
        isPermanentBan,
        canReapplyAfter,
        remarks
      } = req.body;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.user?.name || req.admin?.name || 'Branch Manager';

      if (branchId) {
        const cleanId = String(id).replace(/\D/g, '');
        const [lRows] = await pool.query('SELECT branch_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1', [cleanId, id]);
        if (lRows.length > 0 && lRows[0].branch_id && Number(lRows[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Lead belongs to another branch.' });
        }
      }

      const result = await staffModel.executeLeadOmniAction(id, {
        actionType,
        targetPanel,
        targetStage,
        assignedStaffId,
        rejectionReasons,
        fraudStatus,
        isPermanentBan,
        canReapplyAfter,
        remarks,
        adminName
      });

      return res.status(200).json(result);
    } catch (error) {
      console.error('[Staff Controller Omni Action Error]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  async autoDistributeFcuQueue(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.user?.name || 'Branch Manager';
      const forceAllStaff = Boolean(req.body?.forceAllStaff);
      const result = await staffModel.autoDistributeFcuQueue({ adminName, forceAllStaff, branchId });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Staff Controller FCU Auto-Distribute Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async sendSanctionDirect(req, res) {
    try {
      const { id } = req.params;
      const cleanId = String(id).replace(/\D/g, '');
      const branchId = req.branchId || req.manager?.branch_id || null;
      if (branchId) {
        const [lRows] = await pool.query('SELECT branch_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1', [cleanId, id]);
        if (lRows.length > 0 && lRows[0].branch_id && Number(lRows[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Case belongs to another branch.' });
        }
      }
      const adminName = req.manager?.name || req.user?.name || req.body?.adminName || 'Credit Manager';
      const creditManagerId = req.manager?.id || req.user?.id || req.body?.creditManagerId || null;

      const result = await staffModel.updateCreditCase(cleanId, {
        stage: 'ACCOUNTANT',
        caseStatus: 'SANCTION_SENT',
        creditManagerId,
        adminName
      });

      return res.status(200).json({
        success: true,
        message: 'Sanction letter sent successfully! Notification email with APK download link dispatched to borrower.',
        data: result
      });
    } catch (err) {
      console.error('[Staff Controller sendSanctionDirect Error]:', err);
      return res.status(500).json({ success: false, message: err.message });
    }
  },

  
  async getSanctionCommandCenter(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await staffModel.getSanctionCommandCenter(branchId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Sanction Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async updateSanctionCase(req, res) {
    try {
      const { id } = req.params;
      const { stage, caseStatus, creditManagerId, rejectionReason, remarks, notes } = req.body;
      const adminName = req.user?.name || req.manager?.name || 'Master Admin';
      const result = await staffModel.updateSanctionCase(id, { stage, caseStatus, creditManagerId, rejectionReason, remarks, notes, adminName });
      return res.status(200).json({ success: true, message: 'Sanction team case updated successfully', data: result });
    } catch (error) {
      console.error('[Staff Controller Sanction Action Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async autoDistributeSanctionQueue(req, res) {
    try {
      const adminName = req.user?.name || req.manager?.name || 'Master Admin';
      const forceAllStaff = Boolean(req.body?.forceAllStaff);
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const result = await staffModel.autoDistributeSanctionQueue({ adminName, forceAllStaff, branchId });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Staff Controller Sanction Auto-Distribute Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getAccountantCommandCenter(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await staffModel.getAccountantCommandCenter(branchId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Accountant Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async updateAccountantCase(req, res) {
    try {
      const { id } = req.params;
      const branchId = req.branchId || req.manager?.branch_id || null;
      if (branchId) {
        const cleanId = String(id).replace(/\D/g, '');
        const [lRows] = await pool.query('SELECT branch_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1', [cleanId, id]);
        if (lRows.length > 0 && lRows[0].branch_id && Number(lRows[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Case belongs to another branch.' });
        }
      }
      const { stage, caseStatus, officerId, rejectionReason, remarks, notes } = req.body;
      const adminName = req.manager?.name || req.user?.name || req.body?.adminName || 'Accounts Manager';
      const result = await staffModel.updateAccountantCase(id, {
        stage,
        caseStatus,
        officerId,
        rejectionReason,
        remarks,
        notes,
        adminName
      });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Staff Controller Update Accountant Case Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async executeDisbursalDirect(req, res) {
    try {
      const { id } = req.params;
      const branchId = req.branchId || req.manager?.branch_id || null;
      if (branchId) {
        const cleanId = String(id).replace(/\D/g, '');
        const [lRows] = await pool.query('SELECT branch_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1', [cleanId, id]);
        if (lRows.length > 0 && lRows[0].branch_id && Number(lRows[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Case belongs to another branch.' });
        }
      }
      const { bankUtr, paymentMode = 'NEFT', remarks } = req.body;
      const adminName = req.manager?.name || req.user?.name || req.body?.adminName || 'Accounts Manager';
      const result = await staffModel.executeDisbursalDirect({
        leadId: id,
        bankUtr,
        paymentMode,
        adminName,
        remarks
      });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Staff Controller Disburse Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async autoDistributeAccountantQueue(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.user?.name || req.body?.adminName || 'Branch Manager';
      const forceAllStaff = Boolean(req.body?.forceAllStaff);
      const result = await staffModel.autoDistributeAccountantQueue({ adminName, forceAllStaff, branchId });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Staff Controller Accountant Auto-Distribute Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getCollectionCommandCenter(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await staffModel.getCollectionCommandCenter(branchId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Collection Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async recordCollectionAction(req, res) {
    try {
      const { id } = req.params;
      const branchId = req.branchId || req.manager?.branch_id || null;
      if (branchId) {
        const cleanId = String(id).replace(/\D/g, '');
        const [lRows] = await pool.query('SELECT branch_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1', [cleanId, id]);
        if (lRows.length > 0 && lRows[0].branch_id && Number(lRows[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Case belongs to another branch.' });
        }
      }
      const adminName = req.manager?.name || req.user?.name || req.body.adminName || 'Collection Officer';
      const adminId = req.manager?.id || req.user?.id || req.body.adminId || null;
      const result = await staffModel.recordCollectionAction(id, req.body, { adminName, adminId });
      return res.status(200).json(result);
    } catch (error) {
      console.error('[Staff Controller Record Collection Action Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async reassignCollectionCase(req, res) {
    try {
      const { id } = req.params;
      const branchId = req.branchId || req.manager?.branch_id || null;
      if (branchId) {
        const cleanId = String(id).replace(/\D/g, '');
        const [lRows] = await pool.query('SELECT branch_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1', [cleanId, id]);
        if (lRows.length > 0 && lRows[0].branch_id && Number(lRows[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Case belongs to another branch.' });
        }
      }
      const { targetOfficerId, remarks } = req.body;
      const adminName = req.manager?.name || req.user?.name || req.body.adminName || 'Collection Manager';
      const adminId = req.manager?.id || req.user?.id || req.body.adminId || null;
      const result = await staffModel.reassignCollectionCase(id, targetOfficerId, { adminName, adminId, remarks });
      return res.status(200).json(result);
    } catch (error) {
      console.error('[Staff Controller Reassign Collection Case Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async autoDistributeCollectionQueue(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.user?.name || req.body?.adminName || 'Branch Manager';
      const adminId = req.manager?.id || req.user?.id || req.body?.adminId || null;
      const forceAllStaff = Boolean(req.body?.forceAllStaff);
      const result = await staffModel.autoDistributeCollectionQueue({ adminName, adminId, forceAllStaff, branchId });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Staff Controller Collection Auto-Distribute Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getLeadDetail(req, res) {
    try {
      const { id } = req.params;
      const data = await userModel.getCustomer360(id);
      if (!data) return res.status(404).json({ success: false, message: 'Lead not found' });
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[Staff Controller getLeadDetail Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};

export default staffController;
