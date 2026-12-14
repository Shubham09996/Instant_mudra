import express from 'express';
import staffController from '../controllers/staffController.js';
import telecallerTrackingController from '../controllers/telecallerTrackingController.js';
import { staffLeadParamGuard } from '../middlewares/idorGuard.js';
import { telecallerLeadLimiter } from '../middlewares/rateLimiters.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(telecallerLeadLimiter);
router.use(authenticateToken);
router.param('userId', staffLeadParamGuard);
router.param('id', staffLeadParamGuard);

router.get('/', staffController.getAllStaff);
router.post('/', staffController.createEmployee);
router.post('/bulk-import', staffController.bulkImportStaff);
router.get('/telecaller/command-center', staffController.getTelecallerCommandCenter);
router.get('/telecaller/monitoring', telecallerTrackingController.getDashboard);
router.get('/telecaller/live-monitor', telecallerTrackingController.getLiveMonitor);
router.get('/telecaller/attendance', telecallerTrackingController.getAttendance);
router.get('/telecaller/activity', telecallerTrackingController.getActivityTrail);
router.patch('/telecaller/lead/:id/action', staffController.updateTelecallerLead);
router.post('/telecaller/auto-distribute', staffController.autoDistributeTelecallerQueue);
router.get('/telecaller/distribution-policy', staffController.getTelecallerDistributionPolicy);

// Credit Underwriting Desk (replaces FCU)
router.get('/credit/command-center', staffController.getCreditCommandCenter);
router.patch('/credit/case/:id/action', staffController.updateCreditCase);
router.post('/credit/auto-distribute', staffController.autoDistributeCreditQueue);

// Sanction Team Desk (replaces previous Credit)
router.get('/sanction/command-center', staffController.getSanctionCommandCenter);
router.patch('/sanction/case/:id/action', staffController.updateSanctionCase);
router.post('/sanction/case/:id/send-sanction', staffController.sendSanctionDirect);
router.post('/sanction/auto-distribute', staffController.autoDistributeSanctionQueue);

// Backward Compatibility aliases
router.get('/fcu/command-center', staffController.getCreditCommandCenter);
router.patch('/fcu/case/:id/action', staffController.updateCreditCase);
router.post('/fcu/auto-distribute', staffController.autoDistributeCreditQueue);

router.get('/field/command-center', staffController.getFieldCommandCenter);
router.patch('/field/report/:id/action', staffController.updateFieldReport);

router.get('/credit/command-center', staffController.getCreditCommandCenter);
router.patch('/credit/case/:id/action', staffController.updateCreditCase);
router.post('/credit/case/:id/send-sanction', staffController.sendSanctionDirect);
router.post('/credit/auto-distribute', staffController.autoDistributeCreditQueue);

router.get('/accountant/command-center', staffController.getAccountantCommandCenter);
router.patch('/accountant/case/:id/action', staffController.updateAccountantCase);
router.post('/accountant/case/:id/disburse', staffController.executeDisbursalDirect);
router.post('/accountant/auto-distribute', staffController.autoDistributeAccountantQueue);

router.get('/collection/command-center', staffController.getCollectionCommandCenter);
router.get('/recovery/command-center', staffController.getCollectionCommandCenter);
router.post('/collection/case/:id/action', staffController.recordCollectionAction);
router.patch('/collection/case/:id/action', staffController.recordCollectionAction);
router.post('/collection/case/:id/reassign', staffController.reassignCollectionCase);
router.post('/collection/auto-distribute', staffController.autoDistributeCollectionQueue);

// Super Admin Omni-Action & Routing APIs
router.get('/all-officers', staffController.getAllStaffOfficers);
router.get('/leads/:id', staffController.getLeadDetail);
router.post('/leads/:id/omni-action', staffController.executeLeadOmniAction);

router.get('/:panel/cases', staffController.getPanelCases);
router.get('/:panel/logs', staffController.getPanelLogs);
router.patch('/:panel/:id/status', staffController.updateStatus);
router.put('/:panel/:id/profile', staffController.updateProfile);
router.post('/:panel/reassign', staffController.reassignQueue);
router.post('/:panel/:id/reset-password', staffController.resetPassword);
router.delete('/:panel/:id', staffController.deleteEmployee);

export default router;
