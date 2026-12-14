import express from 'express';
import searchController from '../controllers/searchController.js';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.use(authenticateToken);
router.get('/', searchController.search);

export default router;
