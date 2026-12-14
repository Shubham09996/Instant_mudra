import { Router } from 'express';
import {
  loginTl,
  resendTlOtp,
  logoutTl,
  getTlMe,
  getTlOverview,
  getStaffMatrix,
  getTelecallerPerformance,
  getCallingMonitoring,
  getUnderwritingMonitoring,
  getFcuMonitoring,
  getCreditMonitoring,
  getCollectionMonitoring,
  getAccountsMonitoring,
  getAttendance,
  exportAttendance,
  getInactivityWatchdog,
  getLeads,
  reassignLeadsBatch,
  rejectLeadByCredit,
  getTelecallerCaseload,
  getFloorLeaderboard,
  getYesterdayCohortAnalysis,
  getDsaAnalytics,
  getReassignmentAuditTrail,
  getAuditLogs,
  tlStreamHandler,
  getOnboardingPendingLeads,
  getOnboardingLeadDetails,
  getTlTelecallers,
  assignOnboardingPendingLeads,
  getLeadComprehensiveDetails,
  reverseGeocodeLocation,
  lookupIpGeolocation,
  lookupDomainAge,
  getBreakStatus,
  startBreak,
  endBreak,
  getBreakHistory,
  getStaffActiveBreaks
} from './controllers/tlController';
import { requireTlAuth } from './middleware/tlAuthMiddleware';
import { authLimiter, telecallerLeadLimiter } from '../middleware/rateLimiters';

const router = Router();

// ==========================================
// 1. PUBLIC AUTH ROUTES
// ==========================================
router.post('/auth/login', authLimiter, loginTl);
router.post('/auth/verify-otp', authLimiter, loginTl);
router.post('/auth/resend-otp', authLimiter, resendTlOtp);
router.post('/auth/logout', logoutTl);
router.get('/auth/logout', logoutTl);

// ==========================================
// 2. PROTECTED TEAM LEADER DESK ROUTES
// ==========================================
router.use(requireTlAuth);

router.get('/auth/me', getTlMe);
router.get('/overview', getTlOverview);

// Multi-Department Staff Performance Matrix
router.get('/staff-matrix', getStaffMatrix);
router.get('/telecallers-performance', getTelecallerPerformance); // Frontend backward compatibility

// Department Monitoring
router.get('/calling-monitoring', getCallingMonitoring);
router.get('/underwriting-monitoring', getUnderwritingMonitoring);
router.get('/fcu-monitoring', getUnderwritingMonitoring);
router.get('/credit-monitoring', getCreditMonitoring);
router.get('/sanction-monitoring', getCreditMonitoring);
router.get('/collection-monitoring', getCollectionMonitoring);
router.get('/accounts-monitoring', getAccountsMonitoring);

// Real-Time Activity & Attendance Tracker
router.get('/attendance', getAttendance);
router.get('/attendance/export', exportAttendance);
router.get('/watchdog', getInactivityWatchdog);

// Lead Allocation Desk & Smart Reassignment
router.get('/leads', telecallerLeadLimiter, getLeads);
router.get('/leads/:id/details', telecallerLeadLimiter, getLeadComprehensiveDetails);
router.get('/lead/:id/details', telecallerLeadLimiter, getLeadComprehensiveDetails);
router.get('/leads/:id', telecallerLeadLimiter, getLeadComprehensiveDetails);
router.post('/leads/reassign', telecallerLeadLimiter, reassignLeadsBatch);
router.post('/leads/:id/reject', telecallerLeadLimiter, rejectLeadByCredit);
router.get('/telecallers/caseload', getTelecallerCaseload);

// Real-Time Reverse Geocoding & IP Geolocation (Bharat API Gateway & live provider)
router.post('/lead/reverse-geocode', telecallerLeadLimiter, reverseGeocodeLocation);
router.get('/lead/reverse-geocode', telecallerLeadLimiter, reverseGeocodeLocation);
router.post('/lead/ip-geolocation', telecallerLeadLimiter, lookupIpGeolocation);
router.get('/lead/ip-geolocation', telecallerLeadLimiter, lookupIpGeolocation);
router.post('/lead/domain-age', telecallerLeadLimiter, lookupDomainAge);
router.get('/lead/domain-age', telecallerLeadLimiter, lookupDomainAge);

// Onboarding Incomplete / Pending Desk
router.get('/onboarding-pending/leads', telecallerLeadLimiter, getOnboardingPendingLeads);
router.get('/onboarding-pending/leads/:id', telecallerLeadLimiter, getOnboardingLeadDetails);
router.get('/onboarding-pending/telecallers', getTlTelecallers);
router.post('/onboarding-pending/assign', telecallerLeadLimiter, assignOnboardingPendingLeads);

// Quota & Performance Leaderboard
router.get('/leaderboard', getFloorLeaderboard);
router.get('/yesterday-cohort-analysis', getYesterdayCohortAnalysis);
router.get('/dsa-analytics', getDsaAnalytics);

// Staff Audit Logs
router.get('/reassignments/audit', getReassignmentAuditTrail);
router.get('/audit-logs', getAuditLogs);

// Staff Break System (Ticket Logging & Live Telemetry)
router.get('/break/status', getBreakStatus);
router.post('/break/start', startBreak);
router.post('/break/end', endBreak);
router.get('/break/history', getBreakHistory);
router.get('/break/staff-active', getStaffActiveBreaks);

// Cross-portal / Telecaller compatible break routes
router.get('/telecaller/break/status', getBreakStatus);
router.post('/telecaller/break/start', startBreak);
router.post('/telecaller/break/end', endBreak);
router.get('/telecaller/break/history', getBreakHistory);

// Real-Time Server-Sent Events (SSE) Stream
router.get('/stream', tlStreamHandler);

export default router;
