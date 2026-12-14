const express = require('express');
const router = express.Router();
const { 
  getDashboardSummary, 
  getCollectionsTimeframe, 
  getDailyTargetPnL, 
  updateCustomerDetails,
  uploadCustomerRepaymentScreenshot,
  getCustomerRepayments,
  verifyAccountsPayment,
  sendCaseToCollectionAgent,
  addCustomerReference,
  blacklistCustomer,
  getTeamHierarchyPerformance,
  assignTeamMember,
  saveTeamLeader
} = require('../controllers/dashboard.controller');
const { universalSearch } = require('../controllers/universalSearch.controller');
const { authenticateToken } = require('../middlewares/auth.middleware');
const { apiCacheMiddleware } = require('../middlewares/cache.middleware');

// GET /api/dashboard/universal-search?q=... - Cross-department universal search
router.get('/universal-search', authenticateToken, universalSearch);

// POST /api/dashboard/cases/send-to-collection-agent
router.post('/cases/send-to-collection-agent', authenticateToken, sendCaseToCollectionAgent);

// GET /api/dashboard/summary
router.get('/summary', authenticateToken, apiCacheMiddleware(25, 'dashboard:summary'), getDashboardSummary);

// GET /api/dashboard/collections-timeframe
router.get('/collections-timeframe', authenticateToken, apiCacheMiddleware(25, 'dashboard:timeframe'), getCollectionsTimeframe);

// GET /api/dashboard/daily-target-pnl
router.get('/daily-target-pnl', authenticateToken, apiCacheMiddleware(25, 'dashboard:pnl'), getDailyTargetPnL);

// PUT & POST /api/dashboard/customer/update (Edit & persist customer details to database)
router.put('/customer/update', authenticateToken, updateCustomerDetails);
router.post('/customer/update', authenticateToken, updateCustomerDetails);

// POST & PUT /api/dashboard/customer/add-reference
router.post('/customer/add-reference', authenticateToken, addCustomerReference);
router.put('/customer/add-reference', authenticateToken, addCustomerReference);

// POST & PUT /api/dashboard/customer/blacklist
router.post('/customer/blacklist', authenticateToken, blacklistCustomer);
router.put('/customer/blacklist', authenticateToken, blacklistCustomer);

// Customer Repayments & Accounts Verification
router.post('/repayments/upload-screenshot', authenticateToken, uploadCustomerRepaymentScreenshot);
router.get('/repayments/customer-repayments/:loanId', authenticateToken, apiCacheMiddleware(25, 'dashboard:repayments'), getCustomerRepayments);
router.post('/repayments/verify-accounts-payment', authenticateToken, verifyAccountsPayment);
router.put('/repayments/verify-accounts-payment', authenticateToken, verifyAccountsPayment);
router.post('/repayments/verify-payment', authenticateToken, verifyAccountsPayment);
router.put('/repayments/verify-payment', authenticateToken, verifyAccountsPayment);

// Collection Team Hierarchy & Branch-wise Performance (Multi-Tier)
router.get('/team-hierarchy', authenticateToken, apiCacheMiddleware(30, 'dashboard:team'), getTeamHierarchyPerformance);
router.post('/team-hierarchy/assign-member', authenticateToken, assignTeamMember);
router.put('/team-hierarchy/assign-member', authenticateToken, assignTeamMember);
router.post('/team-hierarchy/save-leader', authenticateToken, saveTeamLeader);

module.exports = router;



