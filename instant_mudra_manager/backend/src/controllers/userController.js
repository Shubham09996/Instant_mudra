import userModel from '../models/userModel.js';

export const userController = {
  async getCustomers(req, res) {
    try {
      const { page, limit, search, status, timeframe, startDate, endDate } = req.query;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const data = await userModel.getCustomers({ page, limit, search, status, timeframe, startDate, endDate, branchId });
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[User Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getCustomer360(req, res) {
    try {
      const { id } = req.params;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const profile = await userModel.getCustomer360(id, branchId);
      if (!profile) {
        return res.status(404).json({ success: false, message: 'Customer not found or does not belong to your assigned branch.' });
      }
      return res.status(200).json({ success: true, profile });
    } catch (error) {
      console.error('[User Controller 360 Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async createApplication(req, res) {
    try {
      const { id } = req.params;
      const { amount, purpose } = req.body;
      const branchId = req.branchId || req.manager?.branch_id || req.query.branch_id || null;
      const branchManagerId = req.manager?.id || null;
      const result = await userModel.createApplication({ userId: id, amount, purpose, branchId, branchManagerId });
      return res.status(201).json({ success: true, message: 'Application created successfully', data: result });
    } catch (error) {
      console.error('[User Controller Create App Error]:', error);
      const statusCode = error.message.includes('Access Denied') ? 403 : error.message.includes('not found') ? 404 : 500;
      return res.status(statusCode).json({ success: false, message: error.message });
    }
  },

  async deleteCustomer(req, res) {
    try {
      const { id, userId } = req.params;
      const targetId = id || userId;
      const adminUser = req.admin || req.user || req.manager;

      const role = String(adminUser?.role || '').toLowerCase();
      const isAllowed = ['admin', 'superadmin', 'super_admin', 'branch_manager', 'manager'].includes(role) || 
                        Boolean(req.admin && ['admin', 'superadmin', 'super_admin', 'branch_manager', 'manager'].includes(String(req.admin.role || '').toLowerCase()));

      if (!isAllowed) {
        return res.status(403).json({
          success: false,
          message: 'Access Denied: Only administrators and branch managers can permanently delete customer records.'
        });
      }

      const clientIp = req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';
      const result = await userModel.deleteCustomerCompletely({
        userId: targetId,
        adminUser,
        clientIp
      });

      if (!result.success) {
        return res.status(result.statusCode || 400).json(result);
      }

      return res.status(200).json(result);
    } catch (error) {
      console.error('[User Controller Delete Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};

export default userController;
