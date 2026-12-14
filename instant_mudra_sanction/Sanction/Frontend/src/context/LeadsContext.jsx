import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { fetchAllLeads, fetchRejectedLeads, fetchLeadDetail, getStoredUser, setStoredUser, clearAuthToken, checkSession, getAuthToken } from '../services/api';
import { toast } from '../components/Toast';
import { isSanctionHead as checkIsSanctionHead } from '../utils/permissions';

const LeadsContext = createContext(null);

export function LeadsProvider({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [leads, setLeads] = useState([]);
  const [rejectedLeads, setRejectedLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentUser, setCurrentUser] = useState(() => getStoredUser());

  const knownAcceptedLeadsRef = useRef(new Set());
  const notifiedHoldRemindersRef = useRef(new Set());
  const initialSyncDoneRef = useRef(false);
  const isFetchingRef = useRef(false);

  const checkHoldReminders = useCallback((leadList) => {
    if (!Array.isArray(leadList)) return;
    const now = Date.now();
    leadList.forEach((lead) => {
      const s = String(lead.status || lead.lead_status || '').toUpperCase();
      const isHold = s.includes('HOLD');
      if (!isHold) return;

      const holdUntilVal = lead.hold_until || lead.holdUntil;
      if (!holdUntilVal) return;

      const holdTime = new Date(holdUntilVal).getTime();
      if (isNaN(holdTime)) return;

      if (now >= holdTime) {
        const leadIdent = String(lead.lead_number || lead.leadId || lead.id || '');
        const alertKey = `hold_reminded_${leadIdent}_${holdTime}`;
        if (!notifiedHoldRemindersRef.current.has(alertKey)) {
          let alreadyDismissed = false;
          try {
            alreadyDismissed = sessionStorage.getItem(alertKey) === '1';
          } catch {}
          if (!alreadyDismissed) {
            notifiedHoldRemindersRef.current.add(alertKey);
            try {
              sessionStorage.setItem(alertKey, '1');
            } catch {}
            toast.holdReminder({
              name: lead.name || 'Applicant',
              leadId: lead.lead_number || (lead.id ? `LEAD-${lead.id}` : leadIdent),
              holdUntil: holdUntilVal,
              notes: lead.hold_notes || lead.holdNotes || lead.notes || lead.remarks || 'Scheduled hold review time has arrived.',
              id: lead.id
            });
          }
        }
      }
    });
  }, []);

  const checkAndRecordAcceptedLeads = useCallback((leadList, triggerAlert = false) => {
    if (!Array.isArray(leadList)) return;
    leadList.forEach((lead) => {
      const leadIdent = String(lead.lead_number || lead.leadId || lead.id || '');
      if (!leadIdent) return;
      const isAccepted = Boolean(
        lead.sanction_accepted === true ||
        String(lead.status || '').toUpperCase() === 'SANCTION_ACCEPTED' ||
        String(lead.sanction_status || '').toUpperCase() === 'ACCEPTED' ||
        String(lead.credit_status || '').toUpperCase() === 'SANCTION_ACCEPTED'
      );

      if (isAccepted) {
        if (triggerAlert && !knownAcceptedLeadsRef.current.has(leadIdent)) {
          knownAcceptedLeadsRef.current.add(leadIdent);
          toast.sanctionAccepted({
            name: lead.name || lead.full_name || 'Borrower',
            leadId: lead.lead_number || (lead.id ? `LEAD-${lead.id}` : leadIdent)
          });
        } else if (!triggerAlert) {
          knownAcceptedLeadsRef.current.add(leadIdent);
        }
      }
    });
  }, []);

  const loadLeads = useCallback(async (isInitial = true) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    if (isInitial) setLoading(true);
    setError(null);
    setCurrentUser(getStoredUser());
    try {
      const [data, rejData] = await Promise.all([
        fetchAllLeads(),
        fetchRejectedLeads().catch(() => [])
      ]);
      const list = Array.isArray(data) ? data : [];
      const rejList = Array.isArray(rejData) ? rejData : [];
      checkAndRecordAcceptedLeads(list, initialSyncDoneRef.current);
      checkHoldReminders(list);
      initialSyncDoneRef.current = true;
      setLeads(list);
      setRejectedLeads(rejList);
    } catch (err) {
      console.error('[LeadsContext] Failed to load leads:', err);
      if (isInitial) setError(err.message || 'Failed to load leads from server');
    } finally {
      isFetchingRef.current = false;
      if (isInitial) setLoading(false);
    }
  }, [checkAndRecordAcceptedLeads]);

  const isAuthOrPublicPath = useCallback((pathname) => {
    const p = pathname || '';
    return (
      p === '/login' ||
      p === '/auth' ||
      p.startsWith('/video-kyc') ||
      p.startsWith('/vkyc') ||
      p.startsWith('/loan-action') ||
      p.startsWith('/sanction-letter') ||
      p.startsWith('/sanction/accept') ||
      p.startsWith('/sanction/review')
    );
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearAuthToken();
      setCurrentUser(null);
      setLeads([]);
      if (!isAuthOrPublicPath(location.pathname)) {
        navigate('/login');
      }
    };

    window.addEventListener('fs:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('fs:unauthorized', handleUnauthorized);
    };
  }, [navigate, location.pathname, isAuthOrPublicPath]);

  useEffect(() => {
    let active = true;
    const syncSessionUser = async () => {
      if (!getAuthToken()) return;
      try {
        const res = await checkSession();
        const sessionUser = res?.success ? (res.data?.data || res.data?.user) : null;
        if (active && sessionUser && typeof sessionUser === 'object' && sessionUser.email) {
          setStoredUser(sessionUser);
          setCurrentUser(sessionUser);
        } else if (active && res?.success && res.data && res.data.data === null && !isAuthOrPublicPath(location.pathname)) {
          clearAuthToken();
          setCurrentUser(null);
          setLeads([]);
        setRejectedLeads([]);
          navigate('/login');
        }
      } catch {}
    };
    syncSessionUser();
    if (getAuthToken()) {
      loadLeads(true);
    } else {
      setLoading(false);
    }
    return () => {
      active = false;
    };
  // Run initial session check & lead fetch once on mount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced background sync (polls every 35s guarded with isFetchingRef mutex)
  useEffect(() => {
    let isCancelled = false;
    const interval = setInterval(async () => {
      if (isCancelled || isFetchingRef.current) return;
      isFetchingRef.current = true;
      try {
        const [fresh, freshRej] = await Promise.all([
          fetchAllLeads(),
          fetchRejectedLeads().catch(() => null)
        ]);
        if (isCancelled || !Array.isArray(fresh)) return;
        checkAndRecordAcceptedLeads(fresh, initialSyncDoneRef.current);
        checkHoldReminders(fresh);
        initialSyncDoneRef.current = true;
        setLeads(fresh);
        if (Array.isArray(freshRej)) setRejectedLeads(freshRej);
      } catch (e) {
        // silent sync note
      } finally {
        isFetchingRef.current = false;
      }
    }, 35000);

    return () => {
      isCancelled = true;
      clearInterval(interval);
    };
  }, [checkAndRecordAcceptedLeads, checkHoldReminders]);

  // Periodic real-time check for due hold reminders on loaded leads (every 10s)
  useEffect(() => {
    checkHoldReminders(leads);
    const holdTimer = setInterval(() => {
      checkHoldReminders(leads);
    }, 10000);

    return () => clearInterval(holdTimer);
  }, [leads, checkHoldReminders]);

  // Dynamic filter helpers matching CRM pipeline statuses
  const filterLeadsByTab = useCallback((tabId, leadList = leads) => {
    if (!Array.isArray(leadList)) return [];

    const getUpper = (v) => String(v || '').trim().toUpperCase();
    const isHoldLead = (lead) => {
      const s = getUpper(lead.status || lead.lead_status);
      const cs = getUpper(lead.credit_status || lead.creditStatus);
      const st = getUpper(lead.stage || lead.current_stage);
      return s.includes('HOLD') || cs.includes('HOLD') || st.includes('HOLD');
    };
    const isRejectedLead = (lead) => {
      const s = getUpper(lead.status || lead.lead_status);
      const cs = getUpper(lead.credit_status || lead.creditStatus);
      const st = getUpper(lead.stage || lead.current_stage);
      return (
        s.includes('REJECT') ||
        s.includes('DECLINE') ||
        cs.includes('REJECT') ||
        st.includes('REJECT') ||
        Boolean(lead.is_credit_rejected || lead.isCreditRejected) ||
        Boolean(lead.is_telecaller_rejected || lead.isTelecallerRejected)
      );
    };
    const isClosedLead = (lead) => {
      const s = getUpper(lead.status || lead.lead_status);
      const st = getUpper(lead.stage || lead.current_stage);
      return s.includes('CLOSE') || s.includes('SETTLE') || s.includes('REPAID') || st === 'CLOSED';
    };
    const isFinalApprovedOrDisbursed = (lead) => {
      const s = getUpper(lead.status || lead.lead_status);
      const st = getUpper(lead.stage || lead.current_stage);
      if (isHoldLead(lead) || isRejectedLead(lead) || isClosedLead(lead)) return false;
      const isMidSanctionStatus =
        s === 'SENT_TO_SANCTION' ||
        s === 'SENT TO SANCTION' ||
        s === 'SENT_TO_CREDIT' ||
        s === 'SENT TO CREDIT' ||
        s.startsWith('CAM_') ||
        s === 'PROCEED_TO_CAM' ||
        s === 'SANCTION_PENDING' ||
        s === 'SANCTION_SENT' ||
        s === 'SANCTION_ACCEPTED' ||
        s.startsWith('AGREEMENT_') ||
        s.startsWith('VIDEO_KYC_') ||
        s.startsWith('ENACH_');
      if (isMidSanctionStatus) return false;
      const isAccountsOrDisbursedStage = ['ACCOUNTS', 'ACCOUNT', 'DISBURSED', 'DISBURSAL', 'ACTIVE'].includes(st);
      const isApprovedStatus =
        s === 'APPROVED' ||
        s === 'SANCTION_FINAL_APPROVED' ||
        s.includes('ACCOUNTS') ||
        s === 'SENT_TO_ACCOUNT' ||
        s === 'SENT TO ACCOUNT' ||
        s.includes('DISBURS') ||
        s === 'ACTIVE' ||
        s === 'ACTIVE_LOAN' ||
        s === 'COLLECTION' ||
        s === 'IN_REPAYMENT';
      return isAccountsOrDisbursedStage || isApprovedStatus;
    };

    switch (tabId) {
      case 'dashboard':
        return leadList;

      case 'leads': // Active Sanction queue: keep ALL mid-sanction leads until Approved / Accounts / Disbursed / Hold / Rejected / Closed
        return leadList.filter((lead) => {
          if (isHoldLead(lead) || isRejectedLead(lead) || isClosedLead(lead) || isFinalApprovedOrDisbursed(lead)) {
            return false;
          }
          const s = getUpper(lead.status || lead.lead_status);
          return (
            s === 'SENT_TO_SANCTION' ||
            s === 'SENT TO SANCTION' ||
            s === 'SENT_TO_CREDIT' ||
            s === 'SENT TO CREDIT' ||
            s.includes('PENDING') ||
            s.includes('FOLLOW') ||
            s.includes('CAM') ||
            s.includes('SANCTION') ||
            s.includes('AGREEMENT') ||
            s.includes('VIDEO_KYC') ||
            s.includes('VKYC') ||
            s.includes('ENACH')
          );
        });

      case 'applications': // All Applications portfolio
        return leadList;

      case 'approved':
        return leadList.filter((lead) => isFinalApprovedOrDisbursed(lead));

      case 'active_loans':
        return leadList.filter((lead) => {
          if (isClosedLead(lead) || isRejectedLead(lead)) return false;
          const s = getUpper(lead.status || lead.lead_status);
          const st = getUpper(lead.stage || lead.current_stage);
          if (s.startsWith('ENACH_')) return false;
          return (
            s === 'ACTIVE' ||
            s === 'ACTIVE_LOAN' ||
            s === 'IN_REPAYMENT' ||
            s.includes('DISBURS') ||
            st === 'ACTIVE' ||
            st.includes('DISBURS')
          );
        });

      case 'closed_loans':
        return leadList.filter((lead) => isClosedLead(lead) && !isRejectedLead(lead));

      case 'rejected': {
        const fromMain = leadList.filter((lead) => isRejectedLead(lead));
        if (leadList !== leads || !Array.isArray(rejectedLeads) || rejectedLeads.length === 0) return fromMain;
        const map = new Map();
        for (const l of [...rejectedLeads, ...fromMain]) {
          const k = String(l.leadDbId || l.lead_number || l.id || '');
          if (k && !map.has(k)) map.set(k, l);
        }
        return Array.from(map.values()).sort((a, b) => Number(b.leadDbId || 0) - Number(a.leadDbId || 0));
      }

      case 'hold':
        return leadList.filter((lead) => isHoldLead(lead));

      default:
        return leadList;
    }
  }, [leads, rejectedLeads]);

  // Compute live tab counts for the navbar
  const dueHoldCount = useMemo(() => {
    const now = Date.now();
    return leads.filter((lead) => {
      const s = String(lead.status || lead.lead_status || '').toUpperCase();
      if (!s.includes('HOLD')) return false;
      const holdUntilVal = lead.hold_until || lead.holdUntil;
      if (!holdUntilVal) return false;
      const holdTime = new Date(holdUntilVal).getTime();
      return !isNaN(holdTime) && now >= holdTime;
    }).length;
  }, [leads]);

  const tabCounts = useMemo(() => {
    return {
      dashboard: null,
      leads: filterLeadsByTab('leads').length,
      applications: filterLeadsByTab('applications').length,
      approved: filterLeadsByTab('approved').length,
      active_loans: filterLeadsByTab('active_loans').length,
      closed_loans: filterLeadsByTab('closed_loans').length,
      rejected: filterLeadsByTab('rejected').length,
      hold: filterLeadsByTab('hold').length,
      dueHold: dueHoldCount
    };
  }, [leads, filterLeadsByTab, dueHoldCount]);

  // Compute dynamic stats metrics for the cards
  const getMetricsForTab = useCallback((tabId) => {
    const tabLeads = filterLeadsByTab(tabId);
    const totalCount = tabLeads.length;

    let totalDisbursedAmt = 0;
    let totalLoanAmt = 0;

    tabLeads.forEach((l) => {
      const amt = Number(l.loanAmount || l.approved_amount || l.requested_amount || 0);
      totalLoanAmt += amt;
      if (String(l.status || '').toUpperCase().includes('DISBURS')) {
        totalDisbursedAmt += amt;
      }
    });

    const avgTicket = totalCount > 0 ? `₹${Math.round(totalLoanAmt / totalCount).toLocaleString('en-IN')}` : '₹0';
    const pendingCount = filterLeadsByTab('leads', tabLeads).length;
    const approvedCount = filterLeadsByTab('approved', tabLeads).length;
    const disbursedCount = filterLeadsByTab('active_loans', tabLeads).length;
    const rejectedCount = filterLeadsByTab('rejected', tabLeads).length;

    const convRate = totalCount > 0 ? `${Math.round(((approvedCount + disbursedCount) / totalCount) * 100)}%` : '0%';
    const rejRate = totalCount > 0 ? `${Math.round((rejectedCount / totalCount) * 100)}%` : '0%';

    return {
      totalApplications: totalCount,
      totalSubtitle: 'In Real Database',
      pendingReviews: pendingCount,
      approvedLeads: approvedCount,
      disbursed: disbursedCount,
      rejectedClosed: rejectedCount,
      avgTicket,
      avgRoi: '1.0% / Day',
      conversionRate: convRate,
      rejectionRate: rejRate
    };
  }, [filterLeadsByTab]);

  return (
    <LeadsContext.Provider
      value={{
        leads,
        currentUser,
        isSanctionHead: checkIsSanctionHead(currentUser),
        loading,
        error,
        refreshLeads: loadLeads,
        loadLeads,
        filterLeadsByTab,
        tabCounts,
        dueHoldCount,
        getMetricsForTab
      }}
    >
      {children}
    </LeadsContext.Provider>
  );
}

export function useLeads() {
  const context = useContext(LeadsContext);
  if (!context) {
    throw new Error('useLeads must be used within a LeadsProvider');
  }
  return context;
}
