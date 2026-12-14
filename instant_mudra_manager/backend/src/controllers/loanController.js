import loanModel from '../models/loanModel.js';
import rejectedLoanModel from '../models/rejectedLoanModel.js';
import staffModel from '../models/staffModel.js';
import pool from '../config/db.js';

export const loanController = {
  /**
   * Get all active payday loans scoped by branch
   */
  async getLoans(req, res) {
    try {
      const { page, limit, status, search, timeframe, startDate, endDate } = req.query;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await loanModel.getLoans({
        page,
        limit,
        status,
        search,
        timeframe,
        startDate,
        endDate,
        branchId
      });
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[Loan Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Get all closed / completed payday loans and NOC register scoped by branch
   */
  async getClosedLoans(req, res) {
    try {
      const { page, limit, closureType, search, timeframe, startDate, endDate } = req.query;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await loanModel.getClosedLoans({
        page,
        limit,
        closureType,
        search,
        timeframe,
        startDate,
        endDate,
        branchId
      });
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[Closed Loan Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Get all repeat / renewal loans (R1, R2, R3, etc.) scoped by branch
   */
  async getReloans(req, res) {
    try {
      const { page, limit, cycle, status, search, timeframe, startDate, endDate } = req.query;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await loanModel.getReloans({
        page,
        limit,
        cycle,
        status,
        search,
        timeframe,
        startDate,
        endDate,
        branchId
      });
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[Reloan Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getReloanCustomers(req, res) {
    return loanController.getReloans(req, res);
  },

  /**
   * Close a loan account with branch ownership verification
   */
  async closeLoan(req, res) {
    try {
      const { id } = req.params;
      const { closureType, settleAmount, remarks } = req.body;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.admin?.name || 'Branch Manager';

      if (branchId) {
        const numericId = String(id).replace(/[^0-9]/g, '');
        const [check] = await pool.query(
          'SELECT branch_id FROM leads WHERE (id = ? OR lead_number = ?) LIMIT 1',
          [numericId, id]
        );
        if (check.length > 0 && check[0].branch_id && Number(check[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Loan does not belong to your assigned branch.' });
        }
      }

      const result = await loanModel.closeLoanAccount(id, { closureType, settleAmount, remarks, adminName });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[Close Loan Error]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  /**
   * Update loan audit with branch ownership verification
   */
  async updateLoanAudit(req, res) {
    try {
      const { id } = req.params;
      const { field, newVal, reason } = req.body;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.admin?.name || 'Branch Manager';

      if (branchId) {
        const numericId = String(id).replace(/[^0-9]/g, '');
        const [check] = await pool.query(
          'SELECT branch_id FROM leads WHERE (id = ? OR lead_number = ?) LIMIT 1',
          [numericId, id]
        );
        if (check.length > 0 && check[0].branch_id && Number(check[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Loan does not belong to your assigned branch.' });
        }
      }

      const result = await loanModel.updateLoanAudit(id, field, newVal, reason, adminName);
      return res.status(200).json({ success: true, message: 'Loan updated with audit log', data: result });
    } catch (error) {
      console.error('[Loan Audit Error]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  /**
   * Get all rejected loans categorized by SYSTEM vs PANEL with employee attribution (branch scoped)
   */
  async getRejectedLoans(req, res) {
    try {
      const { category, panel, employee, fraudStatus, search, startDate, endDate, page, limit } = req.query;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await rejectedLoanModel.getRejectedLoans({
        category,
        panel,
        employee,
        fraudStatus,
        search,
        startDate,
        endDate,
        page,
        limit,
        branchId
      });
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[Rejected Loans Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  /**
   * Get single rejected loan dossier with branch ownership check
   */
  async getRejectedLoanById(req, res) {
    try {
      const { id } = req.params;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const data = await rejectedLoanModel.getRejectedLoanById(id, branchId);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[Get Rejected Loan By ID Error]:', error);
      const statusCode = error.message && error.message.includes('Access Denied') ? 403 : 404;
      return res.status(statusCode).json({ success: false, message: error.message });
    }
  },

  /**
   * Update rejection record (Fraud tag, Permanent ban, Reapply date, Remarks)
   */
  async updateRejectedLoan(req, res) {
    try {
      const { id } = req.params;
      const { fraudStatus, isPermanentBan, canReapplyAfter, remarks } = req.body;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.admin?.name || 'Branch Manager';

      if (branchId) {
        const numericId = String(id).replace(/[^0-9]/g, '');
        const [check] = await pool.query(
          'SELECT branch_id FROM leads WHERE (id = ? OR lead_number = ?) LIMIT 1',
          [numericId, id]
        );
        if (check.length > 0 && check[0].branch_id && Number(check[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Rejected loan does not belong to your assigned branch.' });
        }
      }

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
      const branchId = req.branchId || req.manager?.branch_id || null;
      const adminName = req.manager?.name || req.admin?.name || 'Branch Manager';

      let numericUserId = Number(String(id).replace(/[^0-9]/g, ''));
      if (String(id).startsWith('REJ-') || String(id).startsWith('LOG-REJ-') || String(id).startsWith('TC-REJ-')) {
        const dossier = await rejectedLoanModel.getRejectedLoanById(id, branchId).catch(() => null);
        if (dossier?.user?.id) {
          numericUserId = dossier.user.id;
        }
      }

      if (branchId) {
        const [check] = await pool.query(
          'SELECT branch_id FROM leads WHERE (id = ? OR user_id = ?) LIMIT 1',
          [numericUserId, numericUserId]
        );
        if (check.length > 0 && check[0].branch_id && Number(check[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Lead does not belong to your assigned branch.' });
        }
      }

      const result = await staffModel.executeLeadOmniAction(numericUserId, {
        actionType: 'RESTORE_AND_ROUTE',
        targetPanel,
        targetStage,
        assignedStaffId,
        remarks: remarks || `Branch Manager restored lead from rejected status to ${targetPanel.toUpperCase()} panel (${targetStage}).`,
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
