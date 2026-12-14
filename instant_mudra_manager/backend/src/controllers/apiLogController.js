import apiLogModel from '../models/apiLogModel.js';

export const apiLogController = {
  /**
   * GET /api-logs/stats
   * Returns KPI summary stats, today's totals, timeframe totals, and module breakdowns
   */
  async getStats(req, res) {
    try {
      const { timeframe = 'today', startDate, endDate } = req.query;
      const stats = await apiLogModel.getSummaryStats({
        timeframe: String(timeframe),
        startDate: startDate ? String(startDate) : '',
        endDate: endDate ? String(endDate) : ''
      });

      return res.status(200).json({
        success: true,
        data: stats
      });
    } catch (err) {
      console.error('[API Log Controller getStats Error]:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to calculate API usage stats.',
        error: err.message
      });
    }
  },

  /**
   * GET /api-logs
   * Returns paginated, searchable, and filtered API logs
   */
  async getLogs(req, res) {
    try {
      const {
        page = 1,
        limit = 50,
        search = '',
        module = 'all',
        apiName = 'all',
        serviceProvider = 'all',
        status = 'all',
        timeframe = 'today',
        startDate = '',
        endDate = '',
        sortBy = 'id',
        sortOrder = 'DESC'
      } = req.query;

      const result = await apiLogModel.getLogs({
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        search: String(search),
        module: String(module),
        apiName: String(apiName),
        serviceProvider: String(serviceProvider),
        status: String(status),
        timeframe: String(timeframe),
        startDate: String(startDate),
        endDate: String(endDate),
        sortBy: String(sortBy),
        sortOrder: String(sortOrder)
      });

      return res.status(200).json({
        success: true,
        ...result
      });
    } catch (err) {
      console.error('[API Log Controller getLogs Error]:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch API log records.',
        error: err.message
      });
    }
  },

  /**
   * GET /api-logs/services
   * Returns API service provider breakdown matrix (hits, spend, latency, success rate)
   */
  async getServiceBreakdown(req, res) {
    try {
      const { timeframe = 'today', startDate, endDate } = req.query;
      const data = await apiLogModel.getServiceBreakdown({
        timeframe: String(timeframe),
        startDate: startDate ? String(startDate) : '',
        endDate: endDate ? String(endDate) : ''
      });

      return res.status(200).json({
        success: true,
        data
      });
    } catch (err) {
      console.error('[API Log Controller getServiceBreakdown Error]:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to retrieve service provider analytics.',
        error: err.message
      });
    }
  },

  /**
   * GET /api-logs/rate-card
   * Returns standard pricing catalog
   */
  async getRateCard(req, res) {
    try {
      const data = await apiLogModel.getRateCard();
      return res.status(200).json({
        success: true,
        data
      });
    } catch (err) {
      console.error('[API Log Controller getRateCard Error]:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch API rate card.',
        error: err.message
      });
    }
  },

  /**
   * PUT /api-logs/rate-card
   * Update API unit pricing
   */
  async updateRateCard(req, res) {
    try {
      const { rates } = req.body;
      if (!rates || !Array.isArray(rates)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid rate card payload. Array expected.'
        });
      }

      await apiLogModel.updateRateCard(rates);
      const updated = await apiLogModel.getRateCard();

      return res.status(200).json({
        success: true,
        message: 'API rate card updated successfully.',
        data: updated
      });
    } catch (err) {
      console.error('[API Log Controller updateRateCard Error]:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to update API rate card.',
        error: err.message
      });
    }
  },

  /**
   * GET /api-logs/:id
   * Returns full details and request/response payloads for a single log
   */
  async getLogDetails(req, res) {
    try {
      const { id } = req.params;
      const log = await apiLogModel.getLogDetails(id);

      if (!log) {
        return res.status(404).json({
          success: false,
          message: `API log record '${id}' not found.`
        });
      }

      return res.status(200).json({
        success: true,
        data: log
      });
    } catch (err) {
      console.error('[API Log Controller getLogDetails Error]:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch log details.',
        error: err.message
      });
    }
  },

  /**
   * POST /api-logs/record
   * Reusable endpoint to manually or externally record an API hit
   */
  async recordHit(req, res) {
    try {
      const logId = await apiLogModel.logApiCall(req.body);
      return res.status(201).json({
        success: true,
        logId,
        message: 'API call logged successfully.'
      });
    } catch (err) {
      return res.status(500).json({
        success: false,
        message: 'Failed to record API call log.',
        error: err.message
      });
    }
  }
};

export default apiLogController;
