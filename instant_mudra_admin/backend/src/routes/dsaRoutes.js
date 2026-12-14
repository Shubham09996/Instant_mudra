import express from 'express';
import dsaController from '../controllers/dsaController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(authenticateToken);

// Specific routes first
router.get('/ifsc/:code', dsaController.lookupIFSC);
router.post('/approve/:id', dsaController.approveDSA);
router.post('/reject/:id', dsaController.rejectDSA);
router.patch('/:id/commercials', dsaController.updateCommercials);
router.patch('/:id/status', dsaController.updateStatus);
router.post('/:id/reset-password', dsaController.resetPassword);

// General resource routes
router.get('/', dsaController.getDSAs);
router.get('/list', dsaController.getDSAs);
router.get('/:id', dsaController.getDSAById);

export default router;

