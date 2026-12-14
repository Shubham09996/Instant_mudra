import { Router } from 'express';
import { accountantController } from '../controllers/accountantController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(authenticateToken);

// 1. Overview Financial KPIs
router.get('/overview', accountantController.getOverview);

// 2. Disbursals Engine & Journal
router.get('/disbursals', accountantController.getDisbursals);
router.post('/disbursals/execute', accountantController.recordDisbursal);

// 3. DSA Partner Commercial Settlements
router.get('/dsa-settlements', accountantController.getDSASettlements);
router.post('/dsa-settlements/settle', accountantController.recordDSASettlement);

// 4. Repayments & Collections Ledger
router.get('/repayments', accountantController.getRepayments);
router.post('/repayments/record', accountantController.recordManualRepayment);

// 5. Accounting Staff
router.get('/personnel', accountantController.getPersonnel);

export default router;

