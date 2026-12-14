import loanModel from '../models/loanModel.js';
import rejectedLoanModel from '../models/rejectedLoanModel.js';
import staffModel from '../models/staffModel.js';

export const loanController = {
  async getLoans(req, res) {
    try {
      const { page, limit, status, search, timeframe, startDate, endDate } = req.query;
      const data = await loanModel.getLoans({ page, limit, status, search, timeframe, startDate, endDate });
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[Loan Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Get all closed / completed payday loans and NOC register
   */
  async getClosedLoans(req, res) {
    try {
      const { page, limit, closureType, search, timeframe, startDate, endDate } = req.query;
      const data = await loanModel.getClosedLoans({ page, limit, closureType, search, timeframe, startDate, endDate });
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[Closed Loan Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Get all repeat / renewal loans (R1, R2, R3, etc.)
   */
  async getReloans(req, res) {
    try {
      const { page, limit, cycle, status, search, timeframe, startDate, endDate } = req.query;
      const data = await loanModel.getReloans({ page, limit, cycle, status, search, timeframe, startDate, endDate });
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[Reloan Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Close a loan account
   */
  async closeLoan(req, res) {
    try {
      const { id } = req.params;
      const { closureType, settleAmount, remarks } = req.body;
      const adminName = req.admin?.name || req.user?.name || 'Master Admin';
      const result = await loanModel.closeLoanAccount(id, { closureType, settleAmount, remarks, adminName });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Close Loan Error]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  async updateLoanAudit(req, res) {
    try {
      const { id } = req.params;
      const { field, newVal, reason } = req.body;
      const adminName = req.admin?.name || 'Master Admin';
      const result = await loanModel.updateLoanAudit(id, field, newVal, reason, adminName);
      return res.status(200).json({ success: true, message: 'Loan updated with audit log', data: result });
    } catch (error) {
      console.error('[Loan Audit Error]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  /**
   * Get all rejected loans categorized by SYSTEM vs PANEL with employee attribution
   */
  async getRejectedLoans(req, res) {
    try {
      const { category, panel, employee, fraudStatus, search, startDate, endDate, branchId, page, limit } = req.query;
      const data = await rejectedLoanModel.getRejectedLoans({
        category,
        panel,
        employee,
        fraudStatus,
        search,
        startDate,
        endDate,
        branchId,
        page,
        limit
      });
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[Rejected Loans Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Get single rejected loan dossier with audit history
   */
  async getRejectedLoanById(req, res) {
    try {
      const { id } = req.params;
      const data = await rejectedLoanModel.getRejectedLoanById(id);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Get Rejected Loan By ID Error]:', error);
      return res.status(404).json({ success: false, message: error.message });
    }
  },

  /**
   * Update rejection record (Fraud tag, Permanent ban, Reapply date, Remarks)
   */
  async updateRejectedLoan(req, res) {
    try {
      const { id } = req.params;
      const { fraudStatus, isPermanentBan, canReapplyAfter, remarks } = req.body;
      const adminName = req.admin?.name || 'Master Admin';
      const result = await rejectedLoanModel.updateRejectionRecord(id, {
        fraudStatus,
        isPermanentBan,
        canReapplyAfter,
        remarks,
        adminName
      });
      return res.status(200).json({ success: true, message: 'Rejection record updated successfully', data: result });
    } catch (error) {
      console.error('[Update Rejected Loan Error]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  /**
   * Un-reject and restore a rejected loan back into active pipeline
   */
  async restoreRejectedLoan(req, res) {
    try {
      const { id } = req.params;
      const { targetPanel = 'telecaller', targetStage = 'IN_PROGRESS', assignedStaffId, remarks } = req.body;
      const adminName = req.admin?.name || req.user?.name || 'Master Admin';

      let numericUserId = Number(String(id).replace(/[^0-9]/g, ''));
      if (String(id).startsWith('REJ-') || String(id).startsWith('LOG-REJ-') || String(id).startsWith('TC-REJ-')) {
        const dossier = await rejectedLoanModel.getRejectedLoanById(id).catch(() => null);
        if (dossier?.user?.id) {
          numericUserId = dossier.user.id;
        }
      }

      const result = await staffModel.executeLeadOmniAction(numericUserId, {
        actionType: 'RESTORE_AND_ROUTE',
        targetPanel,
        targetStage,
        assignedStaffId,
        remarks: remarks || `Super Admin restored lead from rejected status to ${targetPanel.toUpperCase()} panel (${targetStage}).`,
        adminName
      });

      return res.status(200).json(result);
    } catch (error) {
      console.error('[Restore Rejected Loan Error]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  }
};

export default loanController;
