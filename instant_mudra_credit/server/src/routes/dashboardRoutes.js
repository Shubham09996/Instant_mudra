import { Router } from "express";
import { DashboardController } from "../controllers/dashboardController.js";
import { authenticateToken } from "../middleware/authMiddleware.js";
import { apiCacheMiddleware } from "../middleware/cacheMiddleware.js";

const router = Router();

// Allow authenticated access to live summary & charts with sub-1ms TTL cache
router.get("/", authenticateToken, apiCacheMiddleware(15, "dashboard"), DashboardController.getSummary);
router.get("/summary", authenticateToken, apiCacheMiddleware(15, "dashboard_summary"), DashboardController.getSummary);
router.get("/charts", authenticateToken, apiCacheMiddleware(15, "dashboard_charts"), DashboardController.getCharts);

export default router;
