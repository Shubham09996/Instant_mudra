const express = require('express');
const router = express.Router();

const authRoutes = require('./authRoutes');
const disbursalRoutes = require('./disbursalRoutes');
const loanRoutes = require('./loanRoutes');
const repaymentRoutes = require('./repaymentRoutes');
const documentRoutes = require('./documentRoutes');
const statementRoutes = require('./statementRoutes');
const settingsRoutes = require('./settingsRoutes');

const fcuRoutes = require('./fcuRoutes');
const creditRoutes = require('./creditRoutes');
const { verifyAuthToken } = require('../middleware/auth');
const leadAssignmentService = require('../services/leadAssignmentService');

// Authentication routes
router.use('/auth', authRoutes);

// Multi-stage lead management routes
router.use('/fcu', fcuRoutes);
router.use('/credit', creditRoutes);

// Lead assignment audit history
router.get('/leads/:id/assignment-history', verifyAuthToken, async (req, res, next) => {
  try {
    const history = await leadAssignmentService.getAssignmentHistory(req.params.id);
    res.json({ success: true, history });
  } catch (err) {
    next(err);
  }
});

// Core panel routes
router.use('/disbursals', disbursalRoutes);
router.use('/loans', loanRoutes);
router.use('/repayments', repaymentRoutes);
router.use('/documents', documentRoutes);
router.use('/statements', statementRoutes);
router.use('/settings', settingsRoutes);

// Customer Info & Applicant Intelligence (Email & Domain Age)
const customerInfoRoutes = require('./customerInfoRoutes');
router.use('/customer-info', customerInfoRoutes);

// Payment, Foreclosure & Waive-off Routes
const paymentClosureRoutes = require('./paymentClosureRoutes');
router.use('/payment', paymentClosureRoutes);



// Cashfree Webhooks
const repaymentController = require('../controllers/repaymentController');
router.post('/payments/webhook', repaymentController.handleCashfreeWebhook);
router.post('/webhook', repaymentController.handleCashfreeWebhook);

const { checkConnection, checkConnectionDetails } = require('../config/db');

router.get('/health', async (req, res) => {
  const dbCheck = await checkConnectionDetails();
  res.json({
    status: dbCheck.connected ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    service: 'Instant Mudra Accounts Backend API',
    database: dbCheck.connected ? 'Connected' : 'Disconnected',
    dbDetails: {
      host: process.env.DB_HOST || '127.0.0.1',
      port: process.env.DB_PORT || 3306,
      user: process.env.DB_USER || 'none',
      database: process.env.DB_NAME || 'none',
      hasPassword: Boolean(process.env.DB_PASSWORD),
      error: dbCheck.error || null,
    },
  });
});

module.exports = router;
