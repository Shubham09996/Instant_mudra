import dsaModel from '../models/dsaModel.js';

export const dsaController = {
  async getDSAs(req, res) {
    try {
      const { status, search, page, limit } = req.query;
      const data = await dsaModel.getDSAs({ status, search, page, limit });
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[DSA Controller Error - getDSAs]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getDSAById(req, res) {
    try {
      const { id } = req.params;
      const data = await dsaModel.getDSAById(id);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      console.error('[DSA Controller Error - getDSAById]:', error);
      return res.status(404).json({ success: false, message: error.message });
    }
  },

  async approveDSA(req, res) {
    try {
      const { id } = req.params;
      const adminName = req.admin?.name || 'Master Admin';
      const result = await dsaModel.approveDSA(id, { ...req.body, adminName });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[DSA Controller Error - approveDSA]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  async rejectDSA(req, res) {
    try {
      const { id } = req.params;
      const adminName = req.admin?.name || 'Master Admin';
      const result = await dsaModel.rejectDSA(id, { ...req.body, adminName });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[DSA Controller Error - rejectDSA]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  async updateCommercials(req, res) {
    try {
      const { id } = req.params;
      const adminName = req.admin?.name || 'Master Admin';
      const result = await dsaModel.updateCommercials(id, { ...req.body, adminName });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[DSA Controller Error - updateCommercials]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  async updateStatus(req, res) {
    try {
      const { id } = req.params;
      const adminName = req.admin?.name || 'Master Admin';
      const result = await dsaModel.updateStatus(id, { ...req.body, adminName });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[DSA Controller Error - updateStatus]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  async resetPassword(req, res) {
    try {
      const { id } = req.params;
      const adminName = req.admin?.name || 'Master Admin';
      const result = await dsaModel.resetPassword(id, { ...req.body, adminName });
      return res.status(200).json({ success: true, ...result });
    } catch (error) {
      console.error('[DSA Controller Error - resetPassword]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  },

  async lookupIFSC(req, res) {
    try {
      const { code } = req.params;
      const result = await dsaModel.lookupIFSC(code);
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      console.error('[DSA Controller Error - lookupIFSC]:', error);
      return res.status(400).json({ success: false, message: error.message });
    }
  }
};

export default dsaController;
