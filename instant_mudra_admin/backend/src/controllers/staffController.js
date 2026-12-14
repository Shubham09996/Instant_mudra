import staffModel from '../models/staffModel.js';
import { userModel } from '../models/userModel.js';
import xlsx from 'xlsx';

export const staffController = {
  async getAllStaff(req, res) {
    try {
      const data = await staffModel.getAllEmployees();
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
      const adminName = req.user?.name || 'Master Admin';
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
      const { password } = req.body;
      const adminName = req.user?.name || 'Master Admin';
      const credential = password !== undefined
        ? password
        : `FriendlySalary@${new Date().getFullYear()}`;
      const result = await staffModel.resetPassword(panel, id, credential, adminName);
      return res.status(200).json({
        success: true,
        message: 'Password reset successfully',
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
      const { name, email, phone, role, branch_id, branch_manager_id, team_leader_id } = req.body;
      const adminName = req.user?.name || req.admin?.name || 'Master Admin';
      const result = await staffModel.updateEmployeeProfile(panel, id, { name, email, phone, role, branch_id, branch_manager_id, team_leader_id }, adminName);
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
      const adminName = req.user?.name || 'Master Admin';
      const result = await staffModel.reassignQueue(panel, fromOfficer, toOfficer, justification, caseId, adminName);
      return res.status(200).json({ success: true, message: 'Queue / Case reassigned successfully', data: result });
    } catch (error) {
      console.error('[Staff Controller Reassign Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async createEmployee(req, res) {
    try {
      const { name, email, phone, panel, role, password, branch_id, team_leader_id, branch_manager_id } = req.body;
      const result = await staffModel.createEmployee({ 
        name, 
        email, 
        phone, 
        panel, 
        role, 
        password, 
        branch_id, 
        team_leader_id, 
        branch_manager_id 
      });
      return res.status(201).json({ success: true, message: 'Employee created successfully', data: result });
    } catch (error) {
      console.error('[Staff Controller Create Error]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  async bulkImportStaff(req, res) {
    try {
      const adminName = req.admin?.name || req.user?.name || 'Master Admin';
      let staffList = req.body.staffList;

      // Support base64 or raw file payload if uploaded directly
      if (!staffList && req.body.fileBase64) {
        const buffer = Buffer.from(req.body.fileBase64, 'base64');
        const workbook = xlsx.read(buffer, { type: 'buffer' });
        const firstSheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[firstSheetName];
        staffList = xlsx.utils.sheet_to_json(sheet);
      }

      if (!staffList || !Array.isArray(staffList) || staffList.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'No valid staff rows found in payload. Please provide an array of staff or upload a valid Excel/CSV file.'
        });
      }

      const results = await staffModel.bulkImportStaff(staffList, adminName);
      return res.status(200).json({
        success: true,
        message: `Successfully processed ${results.total} records: ${results.created} added, ${results.updated} updated, ${results.skipped} skipped.`,
        data: results
      });
    } catch (error) {
      console.error('[Staff Controller Bulk Import Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async deleteEmployee(req, res) {
    try {
      const { panel, id } = req.params;
      const adminName = req.user?.name || req.admin?.name || 'Master Admin';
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
      const data = await staffModel.getPanelCases(panel);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Cases Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getPanelLogs(req, res) {
    try {
      const { panel } = req.params;
      const data = await staffModel.getPanelLogs(panel);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Logs Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getTelecallerCommandCenter(req, res) {
    try {
      const data = await staffModel.getTelecallerCommandCenter();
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
      const adminName = req.user?.name || 'Master Admin';
      const result = await staffModel.updateTelecallerLead(id, { stage, telecallerId, disposition, remarks, adminName });
      return res.status(200).json({ success: true, message: 'Telecaller lead updated successfully', data: result });
    } catch (error) {
      console.error('[Staff Controller Telecaller Action Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async autoDistributeTelecallerQueue(req, res) {
    try {
      const adminName = req.user?.name || req.admin?.name || 'Master Admin';
      const forceAllStaff = Boolean(req.body?.forceAllStaff);
      const result = await staffModel.autoDistributeTelecallerQueue({ adminName, forceAllStaff });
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
      const data = await staffModel.getFcuCommandCenter();
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller FCU Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async updateFcuCase(req, res) {
    try {
      const { id } = req.params;
      const { stage, caseStatus, reviewedBy, rejectionReason, remarks, notes } = req.body;
      const adminName = req.user?.name || req.admin?.name || 'Master Admin';
      const result = await staffModel.updateFcuCase(id, { stage, caseStatus, reviewedBy, rejectionReason, remarks, notes, adminName });
      return res.status(200).json({ success: true, message: 'FCU case updated successfully', data: result });
    } catch (error) {
      console.error('[Staff Controller FCU Action Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async autoDistributeFcuQueue(req, res) {
    try {
      const adminName = req.user?.name || req.admin?.name || 'Master Admin';
      const forceAllStaff = Boolean(req.body?.forceAllStaff);
      const result = await staffModel.autoDistributeFcuQueue({ adminName, forceAllStaff });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Staff Controller FCU Auto-Distribute Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getFieldCommandCenter(req, res) {
    try {
      const data = await staffModel.getFieldCommandCenter();
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Field Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async updateFieldReport(req, res) {
    try {
      const { id } = req.params;
      const { outcome, fieldUserId, rejectionReason, remarks, notes } = req.body;
      const adminName = req.user?.name || 'Master Admin';
      const result = await staffModel.updateFieldReport(id, { outcome, fieldUserId, rejectionReason, remarks, notes, adminName });
      return res.status(200).json({ success: true, message: 'Field report updated successfully', data: result });
    } catch (error) {
      console.error('[Staff Controller Field Action Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getCreditCommandCenter(req, res) {
    try {
      const data = await staffModel.getCreditCommandCenter();
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Credit Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async updateCreditCase(req, res) {
    try {
      const { id } = req.params;
      const { stage, caseStatus, creditManagerId, rejectionReason, remarks, notes } = req.body;
      const adminName = req.user?.name || 'Master Admin';
      const result = await staffModel.updateCreditCase(id, { stage, caseStatus, creditManagerId, rejectionReason, remarks, notes, adminName });
      return res.status(200).json({ success: true, message: 'Credit case updated successfully', data: result });
    } catch (error) {
      console.error('[Staff Controller Credit Action Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async autoDistributeCreditQueue(req, res) {
    try {
      const adminName = req.user?.name || req.admin?.name || 'Master Admin';
      const forceAllStaff = Boolean(req.body?.forceAllStaff);
      const result = await staffModel.autoDistributeCreditQueue({ adminName, forceAllStaff });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Staff Controller Credit Auto-Distribute Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async sendSanctionDirect(req, res) {
    try {
      const { id } = req.params;
      const cleanId = String(id).replace(/\D/g, '');
      const adminName = req.user?.name || req.body?.adminName || 'Credit Manager';
      const creditManagerId = req.user?.id || req.body?.creditManagerId || null;

      const result = await staffModel.updateCreditCase(cleanId, {
        stage: 'ACCOUNTANT',
        caseStatus: 'SANCTION_SENT',
        creditManagerId,
        adminName
      });

      try {
        await pool.query(
          'INSERT INTO panel_logs (lead_id, panel_user_id, panel_name, user_name, action, remarks, created_at) VALUES (?, ?, "SANCTION", ?, "SANCTION_SENT", ?, NOW())',
          [cleanId, creditManagerId || null, adminName || 'Sanction Officer', 'Official Sanction Letter & KFS sent to borrower with APK download link']
        );
        await pool.query(
          'INSERT INTO sanction_panel_logs (lead_id, panel_user_id, user_name, action, remarks, created_at) VALUES (?, ?, ?, "SANCTION_SENT", ?, NOW())',
          [cleanId, creditManagerId || null, adminName || 'Sanction Officer', 'Official Sanction Letter & KFS sent to borrower with APK download link']
        );
      } catch { }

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
      const data = await staffModel.getAccountantCommandCenter();
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Accountant Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async updateAccountantCase(req, res) {
    try {
      const { id } = req.params;
      const { stage, caseStatus, officerId, rejectionReason, remarks, notes } = req.body;
      const adminName = req.user?.name || req.body?.adminName || 'Accounts Manager';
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
      const { bankUtr, paymentMode = 'NEFT', remarks } = req.body;
      const adminName = req.user?.name || req.body?.adminName || 'Accounts Manager';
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
      const adminName = req.user?.name || req.body?.adminName || 'Super Admin';
      const forceAllStaff = Boolean(req.body?.forceAllStaff);
      const result = await staffModel.autoDistributeAccountantQueue({ adminName, forceAllStaff });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Staff Controller Accountant Auto-Distribute Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getCollectionCommandCenter(req, res) {
    try {
      const data = await staffModel.getCollectionCommandCenter();
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Staff Controller Collection Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async recordCollectionAction(req, res) {
    try {
      const { id } = req.params;
      const adminName = req.user?.name || req.body.adminName || 'Collection Officer';
      const adminId = req.user?.id || req.body.adminId || null;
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
      const { targetOfficerId, remarks } = req.body;
      const adminName = req.user?.name || req.body.adminName || 'Collection Manager';
      const adminId = req.user?.id || req.body.adminId || null;
      const result = await staffModel.reassignCollectionCase(id, targetOfficerId, { adminName, adminId, remarks });
      return res.status(200).json(result);
    } catch (error) {
      console.error('[Staff Controller Reassign Collection Case Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async autoDistributeCollectionQueue(req, res) {
    try {
      const adminName = req.user?.name || req.body?.adminName || 'Super Admin';
      const adminId = req.user?.id || req.body?.adminId || null;
      const forceAllStaff = Boolean(req.body?.forceAllStaff);
      const result = await staffModel.autoDistributeCollectionQueue({ adminName, adminId, forceAllStaff });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Staff Controller Collection Auto-Distribute Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getAllStaffOfficers(req, res) {
    try {
      const data = await staffModel.getAllStaffOfficers();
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
      const adminName = req.user?.name || req.admin?.name || 'Master Admin';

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
