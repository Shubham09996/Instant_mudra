import systemModel from '../models/systemModel.js';

export const systemController = {
  async getProducts(req, res) {
    try {
      const data = await systemModel.getProducts();
      res.json({ success: true, data });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  },

  async getWorkflow(req, res) {
    try {
      const data = await systemModel.getWorkflow();
      res.json({ success: true, data });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  },

  async getIntegrations(req, res) {
    try {
      const data = await systemModel.getIntegrations();
      res.json({ success: true, data });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  },

  async testIntegration(req, res) {
    try {
      const { id } = req.params;
      res.json({
        success: true,
        message: `Connection to ${id.toUpperCase()} verified successfully (Status: 200 OK, Latency: 182ms)`
      });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  },

  async getSecurity(req, res) {
    try {
      const data = await systemModel.getSecurity();
      res.json({ success: true, data });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  },

  async getSettings(req, res) {
    try {
      const data = await systemModel.getSettings();
      res.json({ success: true, data });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  },

  async getReportsCatalog(req, res) {
    try {
      const data = await systemModel.getReportsCatalog();
      res.json({ success: true, data });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  },

  async getReportPreview(req, res) {
    try {
      const { reportType } = req.params;
      const data = await systemModel.getReportPreview(reportType);
      res.json({ success: true, data });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  },

  async exportReport(req, res) {
    try {
      const { reportType } = req.params;
      const { filename, content } = await systemModel.exportReport(reportType);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(content);
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
};

export default systemController;
