const { pool } = require('../config/db');

const MandateModel = {
  /**
   * Retrieve all e-NACH mandates ordered by creation date
   */
  async getAllMandates() {
    try {
      const [rows] = await pool.query('SELECT * FROM enach_mandates ORDER BY created_at DESC');
      return rows || [];
    } catch (err) {
      console.warn('MandateModel.getAllMandates warning:', err.message);
      return [];
    }
  },
};

module.exports = MandateModel;
