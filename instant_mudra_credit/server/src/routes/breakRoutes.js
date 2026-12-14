import { Router } from "express";
import { authenticateToken } from "../middleware/authMiddleware.js";
import * as BreakController from "../controllers/breakController.js";

const router = Router();

// Break endpoints are authenticated for Credit & Staff officers
router.post("/start", authenticateToken, BreakController.startBreak);
router.post("/end", authenticateToken, BreakController.endBreak);
router.get("/status", authenticateToken, BreakController.getBreakStatus);
router.get("/history", authenticateToken, BreakController.getBreakHistory);

export default router;
