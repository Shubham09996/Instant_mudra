"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const tlController_1 = require("./controllers/tlController");
const tlAuthMiddleware_1 = require("./middleware/tlAuthMiddleware");
const rateLimiters_1 = require("../middleware/rateLimiters");
const router = (0, express_1.Router)();
// ==========================================
// 1. PUBLIC AUTH ROUTES
// ==========================================
router.post('/auth/login', rateLimiters_1.authLimiter, tlController_1.loginTl);
router.post('/auth/verify-otp', rateLimiters_1.authLimiter, tlController_1.loginTl);
router.post('/auth/resend-otp', rateLimiters_1.authLimiter, tlController_1.resendTlOtp);
router.post('/auth/logout', tlController_1.logoutTl);
router.get('/auth/logout', tlController_1.logoutTl);
// ==========================================
// 2. PROTECTED TEAM LEADER DESK ROUTES
// ==========================================
router.use(tlAuthMiddleware_1.requireTlAuth);
router.get('/auth/me', tlController_1.getTlMe);
router.get('/overview', tlController_1.getTlOverview);
// Multi-Department Staff Performance Matrix
router.get('/staff-matrix', tlController_1.getStaffMatrix);
router.get('/telecallers-performance', tlController_1.getTelecallerPerformance); // Frontend backward compatibility
// Department Monitoring
router.get('/calling-monitoring', tlController_1.getCallingMonitoring);
router.get('/underwriting-monitoring', tlController_1.getUnderwritingMonitoring);
router.get('/fcu-monitoring', tlController_1.getUnderwritingMonitoring);
router.get('/credit-monitoring', tlController_1.getCreditMonitoring);
router.get('/sanction-monitoring', tlController_1.getCreditMonitoring);
router.get('/collection-monitoring', tlController_1.getCollectionMonitoring);
router.get('/accounts-monitoring', tlController_1.getAccountsMonitoring);
// Real-Time Activity & Attendance Tracker
router.get('/attendance', tlController_1.getAttendance);
router.get('/attendance/export', tlController_1.exportAttendance);
router.get('/watchdog', tlController_1.getInactivityWatchdog);
// Lead Allocation Desk & Smart Reassignment
router.get('/leads', rateLimiters_1.telecallerLeadLimiter, tlController_1.getLeads);
router.get('/leads/:id/details', rateLimiters_1.telecallerLeadLimiter, tlController_1.getLeadComprehensiveDetails);
router.get('/lead/:id/details', rateLimiters_1.telecallerLeadLimiter, tlController_1.getLeadComprehensiveDetails);
router.get('/leads/:id', rateLimiters_1.telecallerLeadLimiter, tlController_1.getLeadComprehensiveDetails);
router.post('/leads/reassign', rateLimiters_1.telecallerLeadLimiter, tlController_1.reassignLeadsBatch);
router.post('/leads/:id/reject', rateLimiters_1.telecallerLeadLimiter, tlController_1.rejectLeadByCredit);
router.get('/telecallers/caseload', tlController_1.getTelecallerCaseload);
// Real-Time Reverse Geocoding & IP Geolocation (Bharat API Gateway & live provider)
router.post('/lead/reverse-geocode', rateLimiters_1.telecallerLeadLimiter, tlController_1.reverseGeocodeLocation);
router.get('/lead/reverse-geocode', rateLimiters_1.telecallerLeadLimiter, tlController_1.reverseGeocodeLocation);
router.post('/lead/ip-geolocation', rateLimiters_1.telecallerLeadLimiter, tlController_1.lookupIpGeolocation);
router.get('/lead/ip-geolocation', rateLimiters_1.telecallerLeadLimiter, tlController_1.lookupIpGeolocation);
router.post('/lead/domain-age', rateLimiters_1.telecallerLeadLimiter, tlController_1.lookupDomainAge);
router.get('/lead/domain-age', rateLimiters_1.telecallerLeadLimiter, tlController_1.lookupDomainAge);
// Onboarding Incomplete / Pending Desk
router.get('/onboarding-pending/leads', rateLimiters_1.telecallerLeadLimiter, tlController_1.getOnboardingPendingLeads);
router.get('/onboarding-pending/leads/:id', rateLimiters_1.telecallerLeadLimiter, tlController_1.getOnboardingLeadDetails);
router.get('/onboarding-pending/telecallers', tlController_1.getTlTelecallers);
router.post('/onboarding-pending/assign', rateLimiters_1.telecallerLeadLimiter, tlController_1.assignOnboardingPendingLeads);
// Quota & Performance Leaderboard
router.get('/leaderboard', tlController_1.getFloorLeaderboard);
router.get('/yesterday-cohort-analysis', tlController_1.getYesterdayCohortAnalysis);
router.get('/dsa-analytics', tlController_1.getDsaAnalytics);
// Staff Audit Logs
router.get('/reassignments/audit', tlController_1.getReassignmentAuditTrail);
router.get('/audit-logs', tlController_1.getAuditLogs);
// Staff Break System (Ticket Logging & Live Telemetry)
router.get('/break/status', tlController_1.getBreakStatus);
router.post('/break/start', tlController_1.startBreak);
router.post('/break/end', tlController_1.endBreak);
router.get('/break/history', tlController_1.getBreakHistory);
router.get('/break/staff-active', tlController_1.getStaffActiveBreaks);
// Cross-portal / Telecaller compatible break routes
router.get('/telecaller/break/status', tlController_1.getBreakStatus);
router.post('/telecaller/break/start', tlController_1.startBreak);
router.post('/telecaller/break/end', tlController_1.endBreak);
router.get('/telecaller/break/history', tlController_1.getBreakHistory);
// Real-Time Server-Sent Events (SSE) Stream
router.get('/stream', tlController_1.tlStreamHandler);
exports.default = router;
