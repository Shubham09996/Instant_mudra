import { accountantModel } from '../models/accountantModel.js';
import pool from '../config/db.js';

export const accountantController = {
  /**
   * Get High-Level Treasury & Accounting Overview KPIs (branch scoped)
   */
  async getOverview(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await accountantModel.getOverview(branchId);
      res.json({ success: true, ...data });
    } catch (err) {
      console.error('[Accountant Controller] getOverview error:', err);
      res.status(500).json({ success: false, message: err.message });
    }
  },

  /**
   * Get Disbursals List (branch scoped)
   */
  async getDisbursals(req, res) {
    try {
      const { status, search, page, limit } = req.query;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await accountantModel.getDisbursals({
        status,
        search,
        page: page ? parseInt(page, 10) : 1,
        limit: limit ? parseInt(limit, 10) : 10000,
        branchId
      });
      res.json({ success: true, ...data });
    } catch (err) {
      console.error('[Accountant Controller] getDisbursals error:', err);
      res.status(500).json({ success: false, message: err.message });
    }
  },

  /**
   * Execute / Record Disbursal with branch ownership verification
   */
  async recordDisbursal(req, res) {
    try {
      const { leadDbId, bankUtr, paymentMode, remarks } = req.body;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const officerName = req.manager?.name || req.user?.name || 'Branch Manager';

      if (branchId) {
        const cleanId = String(leadDbId).replace(/\D/g, '');
        const [lRows] = await pool.query('SELECT branch_id FROM leads WHERE id = ? OR lead_number = ? LIMIT 1', [cleanId, leadDbId]);
        if (lRows.length > 0 && lRows[0].branch_id && Number(lRows[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Lead does not belong to your assigned branch.' });
        }
      }

      const result = await accountantModel.recordDisbursal({
        leadDbId,
        bankUtr,
        paymentMode,
        officerName,
        remarks
      });
      res.json({ success: true, message: 'Disbursal executed successfully', ...result });
    } catch (err) {
      console.error('[Accountant Controller] recordDisbursal error:', err);
      res.status(400).json({ success: false, message: err.message });
    }
  },

  /**
   * Get DSA Partner Commercial Settlements List
   */
  async getDSASettlements(req, res) {
    try {
      const { search, page, limit } = req.query;
      const data = await accountantModel.getDSASettlements({
        search,
        page: page ? parseInt(page, 10) : 1,
        limit: limit ? parseInt(limit, 10) : 10000
      });
      res.json({ success: true, ...data });
    } catch (err) {
      console.error('[Accountant Controller] getDSASettlements error:', err);
      res.status(500).json({ success: false, message: err.message });
    }
  },

  /**
   * Record DSA Commission Settlement Payout
   */
  async recordDSASettlement(req, res) {
    try {
      const { dsaDbId, utrNumber, amount, paymentMode, remarks } = req.body;
      const officerName = req.manager?.name || req.user?.name || 'Branch Manager';
      const result = await accountantModel.recordDSASettlement({
        dsaDbId,
        utrNumber,
        amount,
        paymentMode,
        officerName,
        remarks
      });
      res.json({ success: true, message: 'DSA Commission payout settled successfully', ...result });
    } catch (err) {
      console.error('[Accountant Controller] recordDSASettlement error:', err);
      res.status(400).json({ success: false, message: err.message });
    }
  },

  /**
   * Get Repayments & Collections List (branch scoped)
   */
  async getRepayments(req, res) {
    try {
      const { search, status, paymentMode, page, limit } = req.query;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await accountantModel.getRepayments({
        search,
        status,
        paymentMode,
        page: page ? parseInt(page, 10) : 1,
        limit: limit ? parseInt(limit, 10) : 10000,
        branchId
      });
      res.json({ success: true, ...data });
    } catch (err) {
      console.error('[Accountant Controller] getRepayments error:', err);
      res.status(500).json({ success: false, message: err.message });
    }
  },

  /**
   * Record Manual Repayment with branch ownership verification
   */
  async recordManualRepayment(req, res) {
    try {
      const { loanId, amount, paymentMode, bankReference, remarks, paymentDate } = req.body;
      const branchId = req.branchId || req.manager?.branch_id || null;
      const officerName = req.manager?.name || req.user?.name || 'Branch Manager';

      if (branchId) {
        const cleanId = String(loanId).replace(/\D/g, '');
        const [lRows] = await pool.query(
          `SELECT l.branch_id FROM leads l 
           LEFT JOIN loans ln ON ln.lead_id = l.id 
           WHERE l.id = ? OR l.lead_number = ? OR ln.loan_account_number = ? OR ln.id = ? 
           LIMIT 1`,
          [cleanId, loanId, loanId, cleanId]
        );
        if (lRows.length > 0 && lRows[0].branch_id && Number(lRows[0].branch_id) !== Number(branchId)) {
          return res.status(403).json({ success: false, message: 'Access Denied: Loan does not belong to your assigned branch.' });
        }
      }

      const result = await accountantModel.recordManualRepayment({
        loanId,
        amount,
        paymentMode,
        bankReference,
        officerName,
        remarks,
        paymentDate
      });
      res.json({ success: true, message: 'Repayment recorded successfully', ...result });
    } catch (err) {
      console.error('[Accountant Controller] recordManualRepayment error:', err);
      res.status(400).json({ success: false, message: err.message });
    }
  },

  /**
   * Get Accounting Personnel (branch scoped)
   */
  async getPersonnel(req, res) {
    try {
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const personnel = await accountantModel.getPersonnel(branchId);
      res.json({ success: true, data: personnel });
    } catch (err) {
      console.error('[Accountant Controller] getPersonnel error:', err);
      res.status(500).json({ success: false, message: err.message });
    }
  }
};

export default accountantController;
