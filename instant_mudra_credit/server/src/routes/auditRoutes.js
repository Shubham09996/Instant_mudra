import { Router } from "express";
import { AuditController } from "../controllers/auditController.js";

const router = Router();

// Click logging endpoints (public/open so clicks before or during session termination are never dropped)
router.post("/click", AuditController.recordClick);
router.post("/clicks", AuditController.recordBatchClicks);
router.get("/clicks", AuditController.getRecentClicks);
router.post("/logout", AuditController.recordLogout);
router.get("/api-logs", AuditController.getApiLogs);

export default router;
