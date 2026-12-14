import applicationModel from '../models/applicationModel.js';

export const applicationController = {
  async getApplications(req, res) {
    try {
      const { page, limit, stage, search } = req.query;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await applicationModel.getAllApplications({ page, limit, stage, search, branchId });
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[Application Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};

export default applicationController;
