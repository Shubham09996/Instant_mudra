import userModel from '../models/userModel.js';

export const userController = {
  async getCustomers(req, res) {
    try {
      const { page, limit, search, status, timeframe, startDate, endDate } = req.query;
      const data = await userModel.getCustomers({ page, limit, search, status, timeframe, startDate, endDate });
      return res.status(200).json({ success: true, ...data });
    } catch (error) {
      console.error('[User Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async getCustomer360(req, res) {
    try {
      const { id } = req.params;
      const { leadId } = req.query;
      const profile = await userModel.getCustomer360(id, leadId || null);
      if (!profile) {
        return res.status(404).json({ success: false, message: 'Customer not found' });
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
      const result = await userModel.createApplication({ userId: id, amount, purpose });
      return res.status(201).json({ success: true, message: 'Application created successfully', data: result });
    } catch (error) {
      console.error('[User Controller Create App Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async bulkDeleteCustomers(req, res) {
    try {
      const { ids, customerIds } = req.body;
      const targetIds = Array.isArray(ids) ? ids : (Array.isArray(customerIds) ? customerIds : []);

      const adminUser = req.admin || req.user;
      const role = String(adminUser?.role || '').toLowerCase();
      const isAdmin = ['admin', 'superadmin', 'super_admin'].includes(role) || 
                      Boolean(req.admin && ['admin', 'superadmin', 'super_admin'].includes(String(req.admin.role || '').toLowerCase()));

      if (!isAdmin) {
        return res.status(403).json({
          success: false,
          message: 'Access Denied: Only administrators can permanently delete customer records.'
        });
      }

      if (!targetIds || targetIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'No customer IDs provided for deletion.'
        });
      }

      const clientIp = req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';
      const result = await userModel.bulkDeleteCustomers({
        customerIds: targetIds,
        adminUser,
        clientIp
      });

      return res.status(200).json(result);
    } catch (error) {
      console.error('[User Controller Bulk Delete Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async updateBankAccount(req, res) {
    try {
      const { id, userId } = req.params;
      const targetId = id || userId;
      const adminUser = req.admin || req.user;
      const {
        bankName,
        accountNumber,
        ifscCode,
        branchName,
        accountHolderName,
        accountType,
        verificationStatus,
        pennyDropStatus,
        isSalaryAccount
      } = req.body || {};

      const clientIp = req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';
      const result = await userModel.updateCustomerBankAccount({
        userId: targetId,
        bankName,
        accountNumber,
        ifscCode,
        branchName,
        accountHolderName,
        accountType,
        verificationStatus,
        pennyDropStatus,
        isSalaryAccount,
        adminUser,
        clientIp
      });

      if (!result.success) {
        return res.status(result.statusCode || 400).json(result);
      }

      return res.status(200).json(result);
    } catch (error) {
      console.error('[User Controller Update Bank Account Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  },

  async deleteCustomer(req, res) {
    try {
      const { id, userId } = req.params;
      const targetId = id || userId;
      const adminUser = req.admin || req.user;

      const role = String(adminUser?.role || '').toLowerCase();
      const isAdmin = ['admin', 'superadmin', 'super_admin'].includes(role) || 
                      Boolean(req.admin && ['admin', 'superadmin', 'super_admin'].includes(String(req.admin.role || '').toLowerCase()));

      if (!isAdmin) {
        return res.status(403).json({
          success: false,
          message: 'Access Denied: Only administrators can permanently delete customer records.'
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
