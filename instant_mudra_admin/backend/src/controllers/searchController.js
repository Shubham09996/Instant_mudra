import searchModel from '../models/searchModel.js';

export const searchController = {
  async search(req, res) {
    try {
      const { q } = req.query;
      const results = await searchModel.universalSearch(q);
      return res.status(200).json({ success: true, ...results });
    } catch (error) {
      console.error('[Search Controller Error]:', error);
      return res.status(500).json({ success: false, message: error.message });
    }
  }
};

export default searchController;
