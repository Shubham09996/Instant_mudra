const express = require('express');
const authRoutes = require('./auth.routes');
const dashboardRoutes = require('./dashboard.routes');
const paymentRoutes = require('./payment.routes');
const activityRoutes = require('./activity.routes');
const reminderRoutes = require('./reminder.routes');
const settlementRoutes = require('./settlement.routes');
const documentRoutes = require('./document.routes');
const leadRoutes = require('./lead.routes');
const AuthController = require('../controllers/auth.controller');
const { authenticateToken } = require('../middlewares/auth.middleware');

const router = express.Router();

// 1. PUBLIC HEALTH CHECK ENDPOINT (System status only, zero data leakage)
router.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'Friendly Salary CRM Backend API',
    time: new Date().toISOString(),
  });
});

// 2. AUTHENTICATION & LOGIN WEBHOOKS (Public action routes, guarded against direct GET)
router.use('/auth', authRoutes);
router.post('/webhook/login', AuthController.webhookLogin);

// 3. PAYMENT GATEWAY WEBHOOKS & HOSTED CHECKOUT
router.use('/payments', paymentRoutes);

// =========================================================================
// 1. ZERO-TRUST BACKEND AUTHENTICATION GATE
// STRICTLY MOUNTED BEFORE SENSITIVE USER, LEAD, CUSTOMER, LOAN, & ADMIN ROUTES
// =========================================================================
router.use(authenticateToken);

// All sensitive resources mounted behind the Zero-Trust gate
router.use('/dashboard', dashboardRoutes);
router.use('/leads', leadRoutes);
router.use('/activities', activityRoutes);
router.use('/reminders', reminderRoutes);
router.use('/settlement', settlementRoutes);
router.use('/documents', documentRoutes);

module.exports = router;
