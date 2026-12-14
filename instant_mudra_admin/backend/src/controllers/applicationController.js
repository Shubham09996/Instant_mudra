import applicationModel from '../models/applicationModel.js';
import { userModel } from '../models/userModel.js';

export const applicationController = {
  async getApplications(req, res) {
    try {
      const { page, limit, stage, search } = req.query;
      const data = await applicationModel.getAllApplications({ page, limit, stage, search });
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[Application Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getApplicationById(req, res) {
    try {
      const { id } = req.params;
      const data = await userModel.getCustomer360(id);
      if (!data) return res.status(404).json({ success: false, message: 'Application/Lead not found' });
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[Get Application By Id Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};

export default applicationController;
