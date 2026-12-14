import { LeadModel } from "../models/Lead.js";

export const DashboardController = {
  // GET /api/dashboard/summary?timeRange=This%20Month
  async getSummary(req, res) {
    try {
      const timeRange = req.query.timeRange || "This Month";
      const data = await LeadModel.getDashboardSummary(timeRange, req.user);
      return res.status(200).json({
        success: true,
        data,
      });
    } catch (err) {
      console.error("Dashboard Summary Error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to calculate live dashboard metrics from database",
        error: err.message,
      });
    }
  },

  // GET /api/dashboard/charts?timeRange=This%20Month
  async getCharts(req, res) {
    try {
      const timeRange = req.query.timeRange || "This Month";
      const data = await LeadModel.getChartTrends(timeRange, req.user);
      return res.status(200).json({
        success: true,
        data,
      });
    } catch (err) {
      console.error("Dashboard Charts Error:", err);
      return res.status(500).json({
        success: false,
        message: "Failed to fetch live chart trends from database",
        error: err.message,
      });
    }
  },
};
