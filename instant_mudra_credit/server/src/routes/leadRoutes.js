import { Router } from "express";
import multer from "multer";
import { LeadController } from "../controllers/leadController.js";
import { authenticateToken } from "../middleware/authMiddleware.js";
import { enforceUserIdOwnership } from "../middleware/idorMiddleware.js";
import { protectStaticDocs } from "../middleware/documentProtection.js";
import { apiCacheMiddleware, invalidateCacheMiddleware } from "../middleware/cacheMiddleware.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB max
});

// Invalidation middleware for all mutations
router.use(invalidateCacheMiddleware(["/dashboard", "/staff", "/leads", "/loans"]));

// Public customer document upload endpoints (token-verified, no JWT needed)
router.get("/public-upload/:token", LeadController.getPublicDocumentRequest);
router.post("/public-upload/:token", upload.any(), LeadController.uploadPublicDocuments);

// Secure document streaming endpoint (Layer 4: protected against unauthenticated scrapers)
router.get("/documents/file/:fileName", protectStaticDocs, LeadController.serveDocumentFile);

// Real-time live personalized leads listing (direct query from MySQL with zero stale cache risk)
router.get("/", authenticateToken, LeadController.listLeads);
router.get("/team", authenticateToken, LeadController.getTeam);
router.get("/field-agents", authenticateToken, LeadController.getFieldAgents);
router.get("/team/field-agents", authenticateToken, LeadController.getFieldAgents);

// Scheduled Callback & Followup Routes (Must be declared before /:id wildcard)
router.get("/followups/due", authenticateToken, LeadController.getDueFollowups);
router.patch("/followups/:followupId", authenticateToken, LeadController.updateLeadFollowup);
router.post("/followups/:followupId/mark-notified", authenticateToken, LeadController.markFollowupNotified);
router.get("/:id/followups", authenticateToken, LeadController.getLeadFollowups);
router.post("/:id/followups", authenticateToken, LeadController.createLeadFollowup);

router.get("/:id", authenticateToken, enforceUserIdOwnership, LeadController.getLead);
router.get("/case/:id", authenticateToken, enforceUserIdOwnership, LeadController.getLead);
router.get("/lead/:id", authenticateToken, enforceUserIdOwnership, LeadController.getLead);
router.get("/:id/field-details", authenticateToken, LeadController.getFieldDetails);
router.get("/:id/documents", authenticateToken, enforceUserIdOwnership, LeadController.getDocuments);
router.post("/:id/documents/upload", authenticateToken, upload.single("file"), LeadController.uploadDocument);
router.post("/:id/documents/:docId/status", authenticateToken, LeadController.updateDocumentStatus);
router.post("/:id/documents/:docId/rename", authenticateToken, LeadController.renameDocument);
router.post("/:id/document-request", authenticateToken, LeadController.createDocumentRequest);
router.post("/:id/action", authenticateToken, LeadController.takeAction);
router.post("/:id/take-action", authenticateToken, LeadController.takeAction);
router.post("/:id/reloan-fast-track", authenticateToken, LeadController.fastTrackReloan);
router.post("/:id/cam", authenticateToken, LeadController.updateCam);
router.post("/:id/update-field", authenticateToken, LeadController.updateField);
router.post("/:id/field", authenticateToken, LeadController.updateField);
router.post("/:id/fetch-aadhaar", authenticateToken, LeadController.fetchAadhaar);
router.post("/:id/verify-bank-penny", authenticateToken, LeadController.verifyBankPenny);
router.post("/:id/verify-mobile-bank", authenticateToken, LeadController.verifyMobileBank);
router.post("/:id/verify-mobile-upi", authenticateToken, LeadController.verifyMobileUpi);
router.post("/:id/verify-uan-employment", authenticateToken, LeadController.verifyUanEmployment);
router.post("/:id/search-ckyc", authenticateToken, LeadController.searchCkyc);
router.post("/:id/verify-reference", authenticateToken, LeadController.verifyReference);

export default router;
