import { accountantModel } from '../models/accountantModel.js';

export const accountantController = {
  /**
   * Get High-Level Treasury & Accounting Overview KPIs
   */
  async getOverview(req, res) {
    try {
      const data = await accountantModel.getOverview();
      res.json({ success: true, ...data });
    } catch (err) {
      console.error('[Accountant Controller] getOverview error:', err);
      res.status(500).json({ success: false, message: err.message });
    }
  },

  /**
   * Get Disbursals List
   */
  async getDisbursals(req, res) {
    try {
      const { status, search, page, limit } = req.query;
      const data = await accountantModel.getDisbursals({
        status,
        search,
        page: page ? parseInt(page, 10) : 1,
        limit: limit ? parseInt(limit, 10) : 50
      });
      res.json({ success: true, ...data });
    } catch (err) {
      console.error('[Accountant Controller] getDisbursals error:', err);
      res.status(500).json({ success: false, message: err.message });
    }
  },

  /**
   * Execute / Record Disbursal
   */
  async recordDisbursal(req, res) {
    try {
      const { leadDbId, bankUtr, paymentMode, remarks } = req.body;
      const officerName = req.user?.name || req.body.officerName || 'Super Admin';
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
        limit: limit ? parseInt(limit, 10) : 50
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
      const officerName = req.user?.name || req.body.officerName || 'Super Admin';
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
   * Get Repayments & Collections List
   */
  async getRepayments(req, res) {
    try {
      const { search, status, paymentMode, page, limit } = req.query;
      const data = await accountantModel.getRepayments({
        search,
        status,
        paymentMode,
        page: page ? parseInt(page, 10) : 1,
        limit: limit ? parseInt(limit, 10) : 50
      });
      res.json({ success: true, ...data });
    } catch (err) {
      console.error('[Accountant Controller] getRepayments error:', err);
      res.status(500).json({ success: false, message: err.message });
    }
  },

  /**
   * Record Manual Repayment
   */
  async recordManualRepayment(req, res) {
    try {
      const {
        loanId,
        amount,
        waiverAmount,
        paymentDate,
        paymentMode,
        bankReference,
        settleAndClose,
        interestAccrued,
        interestSaved,
        remarks
      } = req.body;
      const officerName = req.user?.name || req.body.officerName || 'Super Admin';
      const result = await accountantModel.recordManualRepayment({
        loanId,
        amount,
        waiverAmount,
        paymentDate,
        paymentMode,
        bankReference,
        settleAndClose,
        interestAccrued,
        interestSaved,
        officerName,
        remarks
      });
      res.json({ success: true, message: 'Repayment and settlement recorded successfully', ...result });
    } catch (err) {
      console.error('[Accountant Controller] recordManualRepayment error:', err);
      res.status(400).json({ success: false, message: err.message });
    }
  },

  /**
   * Get Accounting Personnel
   */
  async getPersonnel(req, res) {
    try {
      const personnel = await accountantModel.getPersonnel();
      res.json({ success: true, data: personnel });
    } catch (err) {
      console.error('[Accountant Controller] getPersonnel error:', err);
      res.status(500).json({ success: false, message: err.message });
    }
  }
};
