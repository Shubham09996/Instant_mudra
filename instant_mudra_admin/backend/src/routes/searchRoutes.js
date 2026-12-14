import express from 'express';
import searchController from '../controllers/searchController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';
import { telecallerLeadLimiter } from '../middlewares/rateLimiters.js';

const router = express.Router();

router.use(telecallerLeadLimiter);
router.use(authenticateToken);

router.get('/', searchController.search);

export default router;

