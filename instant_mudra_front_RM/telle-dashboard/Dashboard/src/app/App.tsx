import React, { useEffect, useRef, useState, useMemo, Fragment } from "react";
import type { ReactNode } from "react";
import { Mail, Menu, X, Search as SearchIcon, Link2, Smartphone, Loader2, ChevronLeft, ChevronRight, ShieldAlert, Share2, ShieldCheck, CheckCircle2, AlertOctagon, BarChart3, Users, FileText, LayoutDashboard, UserCheck, Clock, User, Bell, IndianRupee, XCircle, Landmark, Eye, EyeOff, Coffee } from "lucide-react";
import { BreakModal } from "../components/breaks/BreakModal";
import { BLUE, GREEN, BLUE_DARK, allLoans } from "./data";
import type { Loan } from "./data";
import { getDateKey, formatLoginTimestamp, readStoredLoginHistory, writeStoredLoginHistory, isRejectedLeadLocked } from "../utils/helpers";
import type { LoginHistoryEntry } from "../types/index";
import { TOP_NAV } from "../utils/constants";
import { FriendlySalaryLogo } from "../components/ui/FriendlySalaryLogo";
import { CalculatorDialog } from "../components/ui/CalculatorDialog";
import { ReferralLinkModal } from "../components/ui/ReferralLinkModal";
import { ProfilePage } from "../pages/ProfilePage";
import { LeadsPage, isLeadOpenForCalling } from "../pages/LeadsPage";
import { CreditPage } from "../pages/CreditPage";
import { ReportsPage } from "../pages/ReportsPage";
import { NotificationsPage } from "../pages/NotificationsPage";
import { DsaChannelPage } from "../pages/DsaChannelPage";
import { DetailView } from "../components/leads/DetailView";
import { LeadDetailView } from "../components/leads/LeadDetailView";
import { CustomerUploadPage } from "../pages/CustomerUploadPage";
import { DocumentPreviewPage } from "../pages/DocumentPreviewPage";
import { Toaster } from "../components/ui/sonner";
import { toast } from "sonner";


import { Sidebar } from "../components/layout/Sidebar";
import { TopHeader } from "../components/layout/TopHeader";
import DashboardPage from "./DashboardPage";
import LoanListPage from "./LoanListPage";
import { TasksPage, DocsPage, SearchPage } from "./OtherPages";
import { API_BASE_URL, apiFetch } from "../utils/api";
import { useInactivityLogout } from "../hooks/useInactivityLogout";
import { playFollowUpChime, playNewLeadChime, sendDesktopNotification } from "../utils/soundEffects";

function MainApp() {
  const [activeMain, setActiveMain] = useState(() => {
    if (typeof window === "undefined") return 0;
    try {
      const raw = sessionStorage.getItem("telecaller_user") ||
        localStorage.getItem("telecaller_user") ||
        localStorage.getItem("fcu_auth_user") ||
        localStorage.getItem("credit_user") ||
        localStorage.getItem("account_user");
      if (raw) {
        const parsed = JSON.parse(raw);
        const r = String(parsed.role || parsed.role_name || '').toUpperCase();
        if (r === "CREDIT" || r === "CREDIT_MANAGER") return 10;
        if (r === "FCU" || r === "FCU_OFFICER") return 12;
        if (r === "OPERATIONS" || r === "COLLECTION" || r === "ACCOUNT" || r === "ACCOUNT_MANAGER") return 5;
      }
    } catch (_) {}
    return 0;
  });
  const [selectedLoan, setSelectedLoan] = useState<Loan | null>(null);
  const [selectedLoanSource, setSelectedLoanSource] = useState<"app" | "lead" | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [warningVisible, setWarningVisible] = useState(true);
  const [activeReport, setActiveReport] = useState<string | null>(null);
  const [referralModalOpen, setReferralModalOpen] = useState(false);
  const [breakModalOpen, setBreakModalOpen] = useState(false);
  const [activeBreak, setActiveBreak] = useState<any>(null);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [canInstallPwa, setCanInstallPwa] = useState(false);

  useEffect(() => {
    const handleBeforeInstall = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setCanInstallPwa(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", () => {
      setDeferredPrompt(null);
      setCanInstallPwa(false);
      console.log("Friendly Salary CRM App installed successfully");
    });

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  // Global Ctrl+K / Cmd+K Search shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setActiveMain(8); // Switch to Search tab
        setSelectedLoan(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleInstallPwa = async () => {
    if (!deferredPrompt) {
      toast.info("To install the app, click the Install / Download icon (⊕) on the right side of your browser URL bar.");
      return;
    }
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setCanInstallPwa(false);
      toast.success("Friendly Salary CRM installed successfully!");
    }
    setDeferredPrompt(null);
  };
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    if (typeof window === "undefined") return false;
    
    // Check URL parameters first (SSO login redirection from https://friendlysalary.com/AUTH/)
    try {
      const urlParams = new URLSearchParams(window.location.search);
      let urlToken = urlParams.get('telecaller_token') ||
        urlParams.get('fcu_auth_token') ||
        urlParams.get('credit_token') ||
        urlParams.get('account_token') ||
        urlParams.get('token') ||
        urlParams.get('auth_token') ||
        urlParams.get('access_token');
      let userObj: any = null;

      const rawUser = urlParams.get('telecaller_user') ||
        urlParams.get('fcu_auth_user') ||
        urlParams.get('credit_user') ||
        urlParams.get('account_user') ||
        urlParams.get('user') ||
        urlParams.get('data');
      if (rawUser) {
        try {
          userObj = JSON.parse(rawUser);
          if (userObj && userObj.token && !urlToken) {
            urlToken = userObj.token;
          }
        } catch (_) {}
      }

      if (urlToken) {
        localStorage.setItem('telecaller_token', urlToken);
        sessionStorage.setItem('telecaller_token', urlToken);
        localStorage.setItem('telecaller_authenticated', 'true');
        sessionStorage.setItem('telecaller_authenticated', 'true');
        localStorage.setItem('friendlysalary-auth', urlToken);
        sessionStorage.setItem('friendlysalary-auth', urlToken);

        if (!userObj) {
          try {
            const parts = urlToken.split('.');
            if (parts.length === 3) {
              userObj = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
            }
          } catch (_) {}
        }

        if (userObj) {
          const uStr = JSON.stringify(userObj);
          localStorage.setItem('telecaller_user', uStr);
          sessionStorage.setItem('telecaller_user', uStr);
        }
        return true;
      }
    } catch (_) {}

    // Auto-authenticate from storage across all 4 panels
    const storedToken = localStorage.getItem('telecaller_token') ||
      localStorage.getItem('fcu_auth_token') ||
      localStorage.getItem('credit_token') ||
      localStorage.getItem('account_token') ||
      localStorage.getItem('friendlysalary-auth');

    if (storedToken && storedToken !== 'pending') {
      if (!sessionStorage.getItem('telecaller_token')) {
        sessionStorage.setItem('telecaller_token', storedToken);
        const storedUser = localStorage.getItem('telecaller_user') ||
          localStorage.getItem('fcu_auth_user') ||
          localStorage.getItem('credit_user') ||
          localStorage.getItem('account_user');
        if (storedUser) {
          sessionStorage.setItem('telecaller_user', storedUser);
        }
        sessionStorage.setItem('telecaller_authenticated', 'true');
      }
      return true;
    }

    const sessionToken = sessionStorage.getItem('telecaller_token') || sessionStorage.getItem('friendlysalary-auth');
    const localToken = localStorage.getItem('telecaller_token') || localStorage.getItem('friendlysalary-auth');
    const hasToken = !!(sessionToken || localToken) && sessionToken !== 'pending' && localToken !== 'pending';
    return hasToken;
  });

  const currentUser = useMemo(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = sessionStorage.getItem("telecaller_user") ||
        localStorage.getItem("telecaller_user") ||
        localStorage.getItem("fcu_auth_user") ||
        localStorage.getItem("credit_user") ||
        localStorage.getItem("account_user");
      if (raw) return JSON.parse(raw);
    } catch { }

    try {
      const tok = sessionStorage.getItem("telecaller_token") || localStorage.getItem("telecaller_token");
      if (tok) {
        const parts = tok.split('.');
        if (parts.length === 3) {
          return JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
        }
      }
    } catch (_) {}

    return null;
  }, [isAuthenticated]);

  const userRole = useMemo(() => {
    const r = String(currentUser?.role || currentUser?.role_name || "TELECALLER").toUpperCase();
    return r;
  }, [currentUser]);

  const getDefaultTabForRole = (roleStr: string) => {
    const r = (roleStr || '').toUpperCase();
    if (r === "CREDIT" || r === "CREDIT_MANAGER") return 10;
    if (r === "SANCTION" || r === "SANCTION_MANAGER" || r === "FCU" || r === "FCU_OFFICER") return 12;
    if (r === "OPERATIONS" || r === "COLLECTION" || r === "ACCOUNT" || r === "ACCOUNT_MANAGER") return 5;
    return 0; // TELECALLER / ADMIN default
  };

  const roleNavItems = useMemo(() => {
    const role = userRole;
    if (role === "ADMIN" || role === "SUPER_ADMIN") {
      return [
        { index: 0, label: "Dashboard", icon: <LayoutDashboard size={13} /> },
        { index: 1, label: "Leads", icon: <Users size={13} /> },
        { index: 2, label: "Applications", icon: <FileText size={13} /> },
        { index: 3, label: "Pending", icon: <Clock size={13} /> },
        { index: 4, label: "Approved", icon: <CheckCircle2 size={13} /> },
        { index: 5, label: "Disbursed", icon: <IndianRupee size={13} /> },
        { index: 6, label: "Rejected/Closed", icon: <XCircle size={13} /> },
        { index: 10, label: "Credit Unit", icon: <ShieldCheck size={13} /> },
        { index: 12, label: "Sanction Team", icon: <Landmark size={13} /> },
        { index: 13, label: "DSA Partners", icon: <Share2 size={13} /> },
        { index: 7, label: "Reports", icon: <BarChart3 size={13} /> },
        { index: 8, label: "Search", icon: <SearchIcon size={13} /> },
        { index: 9, label: "Notifications", icon: <Bell size={13} /> },
        { index: 11, label: "Profile", icon: <UserCheck size={13} /> },
      ];
    }

    if (role === "CREDIT" || role === "CREDIT_MANAGER") {
      return [
        { index: 10, label: "Credit Unit", icon: <ShieldCheck size={13} /> },
        { index: 12, label: "Sanction Team", icon: <Landmark size={13} /> },
        { index: 2, label: "Applications", icon: <FileText size={13} /> },
        { index: 3, label: "Pending Review", icon: <Clock size={13} /> },
        { index: 4, label: "Approved", icon: <CheckCircle2 size={13} /> },
        { index: 5, label: "Disbursed", icon: <IndianRupee size={13} /> },
        { index: 6, label: "Rejected/Closed", icon: <XCircle size={13} /> },
        { index: 7, label: "CAM Reports", icon: <BarChart3 size={13} /> },
        { index: 8, label: "Search", icon: <SearchIcon size={13} /> },
        { index: 9, label: "Notifications", icon: <Bell size={13} /> },
        { index: 11, label: "Profile", icon: <UserCheck size={13} /> },
      ];
    }

    if (role === "SANCTION" || role === "SANCTION_MANAGER" || role === "FCU" || role === "FCU_OFFICER") {
      return [
        { index: 12, label: "Sanction Team", icon: <Landmark size={13} /> },
        { index: 10, label: "Credit Unit", icon: <ShieldCheck size={13} /> },
        { index: 2, label: "Applications", icon: <FileText size={13} /> },
        { index: 7, label: "CAM & Sanction Reports", icon: <BarChart3 size={13} /> },
        { index: 8, label: "Search", icon: <SearchIcon size={13} /> },
        { index: 9, label: "Notifications", icon: <Bell size={13} /> },
        { index: 11, label: "Profile", icon: <UserCheck size={13} /> },
      ];
    }

    if (role === "COLLECTION" || role === "OPERATIONS") {
      return [
        { index: 5, label: "Disbursed / Repayments", icon: <IndianRupee size={13} /> },
        { index: 2, label: "Applications", icon: <FileText size={13} /> },
        { index: 7, label: "Reports", icon: <BarChart3 size={13} /> },
        { index: 8, label: "Search", icon: <SearchIcon size={13} /> },
        { index: 9, label: "Notifications", icon: <Bell size={13} /> },
        { index: 11, label: "Profile", icon: <UserCheck size={13} /> },
      ];
    }

    // Default: TELECALLER
    return [
      { index: 0, label: "Dashboard", icon: <LayoutDashboard size={13} /> },
      { index: 1, label: "Leads", icon: <Users size={13} /> },
      { index: 2, label: "Applications", icon: <FileText size={13} /> },
      { index: 3, label: "Pending", icon: <Clock size={13} /> },
      { index: 4, label: "Approved", icon: <CheckCircle2 size={13} /> },
      { index: 5, label: "Disbursed", icon: <IndianRupee size={13} /> },
      { index: 6, label: "Rejected/Closed", icon: <XCircle size={13} /> },
      { index: 7, label: "Reports", icon: <BarChart3 size={13} /> },
      { index: 8, label: "Search", icon: <SearchIcon size={13} /> },
      { index: 9, label: "Notifications", icon: <Bell size={13} /> },
      { index: 11, label: "Profile", icon: <UserCheck size={13} /> },
    ];
  }, [userRole]);

  const [sessionIp, setSessionIp] = useState("Unknown");
  const [sessionBrowser, setSessionBrowser] = useState("Unknown browser");
  const [sessionLocation, setSessionLocation] = useState("Unknown location");
  const [sessionScreen, setSessionScreen] = useState("Unknown screen");
  const [sessionDevice, setSessionDevice] = useState("Unknown device");
  const [currentDateTime, setCurrentDateTime] = useState(() => new Date());
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [dynamicLeads, setDynamicLeads] = useState<any[]>([]);
  const [isLoadingLeads, setIsLoadingLeads] = useState(true);
  const yesterdayDateTime = new Date(currentDateTime);
  yesterdayDateTime.setDate(currentDateTime.getDate() - 1);

  // Direct in-panel authentication - auto-redirect disabled

  // Inactivity auto-logout after 20 minutes of idle time
  useInactivityLogout({
    isAuthenticated,
    onAutoLogout: () => {
      setIsAuthenticated(false);
      sessionStorage.clear();
      localStorage.removeItem("telecaller_token");
      localStorage.removeItem("telecaller_user");
      localStorage.removeItem("telecaller_authenticated");
      localStorage.removeItem("friendlysalary-auth");
      toast.info("Session expired due to inactivity. Please log in again.");
    }
  });

  const knownNotifIdsRef = useRef<Set<string | number>>(new Set());
  const isInitialNotifRef = useRef<boolean>(true);
  const isFetchingNotifsRef = useRef<boolean>(false);
  const isFetchingLeadsRef = useRef<boolean>(false);

  const openLeadById = (targetLeadId?: string | number) => {
    if (!targetLeadId) return;
    const cleanId = String(targetLeadId).toLowerCase().trim();
    const found = dynamicLeads.find(l => 
      String(l.id).toLowerCase() === cleanId ||
      String(l.user_id).toLowerCase() === cleanId ||
      String(l.leadId || '').toLowerCase() === cleanId ||
      String(l.lead_number || '').toLowerCase() === cleanId ||
      String(l.application_no || '').toLowerCase() === cleanId
    );
    if (found) {
      setSelectedLoan(found);
      setSelectedLoanSource("lead");
      setActiveMain(0);
    } else {
      apiFetch(`/telecaller/lead/${cleanId}`)
        .then(res => res.json())
        .then(d => {
          if (d?.data) {
            setSelectedLoan(d.data);
            setSelectedLoanSource("lead");
            setActiveMain(0);
          }
        })
        .catch(() => {});
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;

    const fetchNotifications = (isPeriodic = false) => {
      if (isFetchingNotifsRef.current) return;
      isFetchingNotifsRef.current = true;
      apiFetch('/telecaller/notifications').then(res => res.json()).then(data => {
        if (data && Array.isArray(data.data)) {
          const list: any[] = data.data;
          const unread = list.filter((n: any) => n.unread).length;
          setUnreadNotifCount(unread);

          const dueFollowUps = list.filter((n: any) => 
            (n.isDue || String(n.id).startsWith('NTF-FU-DUE') || (n.category === 'Follow-up' && n.unread)) &&
            !sessionStorage.getItem(`alerted_${n.id}`)
          );

          if (dueFollowUps.length > 0) {
            const top = dueFollowUps[0];
            sessionStorage.setItem(`alerted_${top.id}`, '1');
            playFollowUpChime();

            const notifTitle = top.title || '🔔 Follow-Up Time Reached';
            const notifBody = top.body || top.message || 'Scheduled follow-up is due now.';

            toast.info(notifTitle, {
              description: notifBody,
              duration: 12000,
              action: top.leadId ? {
                label: 'Open Lead',
                onClick: () => openLeadById(top.leadId)
              } : undefined
            });

            sendDesktopNotification({
              title: notifTitle,
              body: notifBody,
              leadId: top.leadId,
              onClick: () => {
                if (top.leadId) openLeadById(top.leadId);
              }
            });

            dueFollowUps.forEach((n: any) => {
              sessionStorage.setItem(`alerted_${n.id}`, '1');
              knownNotifIdsRef.current.add(n.id);
            });
          } else if (isPeriodic) {
            const newOtherItems = list.filter((n: any) => n.unread && !knownNotifIdsRef.current.has(n.id));
            if (newOtherItems.length > 0) {
              const top = newOtherItems[0];
              knownNotifIdsRef.current.add(top.id);
              toast.info(top.title || '⚡ Lead Activity Alert', {
                description: top.body || top.message,
                duration: 8000,
                action: top.leadId ? {
                  label: 'Open Lead',
                  onClick: () => openLeadById(top.leadId)
                } : undefined
              });
            }
          }

          list.forEach((n: any) => {
            if (n.id) knownNotifIdsRef.current.add(n.id);
          });
        }
      }).catch(() => { })
        .finally(() => {
          isFetchingNotifsRef.current = false;
        });
    };

    const fetchAllLeads = (isSilent = false) => {
      if (isFetchingLeadsRef.current) return;
      isFetchingLeadsRef.current = true;
      if (!isSilent) setIsLoadingLeads(true);
      apiFetch('/telecaller/leads').then(res => res.json()).then(data => {
        if (data && data.status === 'success') {
          setDynamicLeads(data.data);
        }
      }).catch(() => { })
        .finally(() => {
          isFetchingLeadsRef.current = false;
          if (!isSilent) setIsLoadingLeads(false);
        });
    };

    // Initial fetch on mount / tab change
    fetchNotifications(false);
    fetchAllLeads(false);

    // Active polling interval debounced to 60 seconds and skipped while tab is hidden
    const pollInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchNotifications(true);
    }, 60000);

    const handleGlobalRefresh = () => {
      fetchAllLeads(true);
      fetchNotifications(false);
    };
    const handleOpenLeadEvent = (e: any) => {
      if (e?.detail?.id) openLeadById(e.detail.id);
    };
    window.addEventListener('refresh-leads', handleGlobalRefresh);
    window.addEventListener('refresh-subtab', handleGlobalRefresh);
    window.addEventListener('open-lead-by-id', handleOpenLeadEvent);
    return () => {
      clearInterval(pollInterval);
      window.removeEventListener('refresh-leads', handleGlobalRefresh);
      window.removeEventListener('refresh-subtab', handleGlobalRefresh);
      window.removeEventListener('open-lead-by-id', handleOpenLeadEvent);
    };
  }, [isAuthenticated, activeMain]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const val = isAuthenticated ? "granted" : "pending";
      sessionStorage.setItem("friendlysalary-auth", val);
      localStorage.setItem("friendlysalary-auth", val);
      if (!isAuthenticated) {
        sessionStorage.removeItem("telecaller_token");
        sessionStorage.removeItem("telecaller_user");
        sessionStorage.removeItem("telecaller_authenticated");
        localStorage.removeItem("telecaller_token");
        localStorage.removeItem("telecaller_user");
        localStorage.removeItem("telecaller_authenticated");
      }
    }
  }, [isAuthenticated]);

  useEffect(() => {
    const interval = setInterval(() => setCurrentDateTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  // Sync staff break status on login/mount
  useEffect(() => {
    if (!isAuthenticated) return;
    apiFetch('/telecaller/break/status')
      .then((res: any) => (typeof res.json === 'function' ? res.json() : res))
      .then((res: any) => {
        if (res?.status === 'success' && res.onBreak && res.currentBreak) {
          setActiveBreak(res.currentBreak);
        } else {
          setActiveBreak(null);
        }
      })
      .catch(() => {});
  }, [isAuthenticated]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const ua = window.navigator.userAgent;
    const browserList = [
      { name: "Edge", key: "Edg" },
      { name: "Chrome", key: "Chrome" },
      { name: "Firefox", key: "Firefox" },
      { name: "Safari", key: "Safari" },
      { name: "Opera", key: "OPR" },
    ];
    const browserMatch = browserList.find((item) => ua.includes(item.key));
    const browserVersion = browserMatch ? ua.match(new RegExp(`${browserMatch.key}/[0-9.]+`))?.[0] : undefined;
    setSessionBrowser(browserMatch ? `${browserMatch.name} ${browserVersion ?? "latest"}` : ua);

    const platform = (window.navigator as any).userAgentData?.platform || window.navigator.platform || "Unknown platform";
    const deviceType = /Mobi|Android|iPhone|iPad|iPod/i.test(ua)
      ? "Mobile"
      : /Tablet|iPad/i.test(ua)
        ? "Tablet"
        : "Desktop";
    setSessionDevice(`${deviceType} · ${platform}`);

    setSessionScreen(`${window.screen.width}×${window.screen.height}`);

    const hostname = window.location.hostname || "localhost";
    setSessionIp(hostname === "localhost" ? "127.0.0.1" : hostname);
    setSessionLocation(hostname === "localhost" ? "Localhost, Unknown, Unknown" : `${hostname}, Unknown, Unknown`);
  }, []);

  function markLeadAsViewed(loan: any) {
    if (!loan || typeof window === "undefined") return;
    if (isRejectedLeadLocked(loan)) return;
    try {
      const stored = localStorage.getItem('friendlysalary_viewed_leads');
      const set = stored ? new Set(JSON.parse(stored)) : new Set();
      if (loan.id) set.add(String(loan.id));
      if (loan.lead_number) set.add(String(loan.lead_number));
      if (loan.leadId) set.add(String(loan.leadId));
      localStorage.setItem('friendlysalary_viewed_leads', JSON.stringify(Array.from(set)));
    } catch (_) {}

    const targetId = loan.id || loan.lead_number || loan.leadId;
    if (targetId) {
      loan.is_viewed = 1;
      loan.is_touched = 1;
      apiFetch(`/telecaller/lead/${targetId}/mark-viewed`, {
        method: 'POST'
      }).catch((err) => {
        console.warn('[markLeadAsViewed] error:', err);
      });
    }
  }

  function viewLoan(loan: Loan) { 
    markLeadAsViewed(loan);
    setSelectedLoan(loan); 
    setSelectedLoanSource("app"); 
  }
  function viewLead(loan: Loan) { 
    markLeadAsViewed(loan);
    setSelectedLoan(loan); 
    setSelectedLoanSource("lead"); 
  }
  function goBack() { setSelectedLoan(null); setSelectedLoanSource(null); }

  const isLeadAssignedToCurrentStaff = (lead: any, user: any, role: string) => {
    const r = (role || "").toUpperCase();
    if (r === "ADMIN" || r === "SUPER_ADMIN" || r === "SUPERADMIN") return true;
    if (r === "TEAM_LEADER" || r === "TL" || r === "BRANCH_MANAGER" || r === "BM" || r === "CREDIT" || r === "CREDIT_MANAGER" || r === "FCU" || r === "FCU_OFFICER") {
      return true;
    }
    if (!user) return false;

    const currentUserId = user.id !== undefined && user.id !== null ? String(user.id).trim().toLowerCase() : "";
    const currentEmpId = (user.emp_id || user.employee_id) ? String(user.emp_id || user.employee_id).trim().toLowerCase() : "";
    const currentName = (user.name || user.fullName || user.username) ? String(user.name || user.fullName || user.username).trim().toLowerCase() : "";
    const currentEmail = user.email ? String(user.email).trim().toLowerCase() : "";

    const assignedTo = lead.assigned_to !== undefined && lead.assigned_to !== null ? String(lead.assigned_to).trim().toLowerCase() : "";
    const assignedAgentName = (lead.assigned_agent_name || lead.rm || lead.rm_name || lead.rmName || lead.assignedTo || "") ? String(lead.assigned_agent_name || lead.rm || lead.rm_name || lead.rmName || lead.assignedTo).trim().toLowerCase() : "";
    const sourceRef = lead.source_reference ? String(lead.source_reference).trim().toLowerCase() : "";

    // Direct staff ownership match via telecaller_id, team_member_id, created_by_user_id or officer RM
    if (currentUserId && (
      String(lead.telecaller_id || lead.telecallerId || '').trim().toLowerCase() === currentUserId ||
      String(lead.team_member_id || '').trim().toLowerCase() === currentUserId ||
      String(lead.created_by_user_id || '').trim().toLowerCase() === currentUserId
    )) return true;

    if (currentName) {
      if (lead.rm_name && (String(lead.rm_name).toLowerCase().includes(currentName) || currentName.includes(String(lead.rm_name).toLowerCase()))) return true;
      if (lead.officers?.rm && (String(lead.officers.rm).toLowerCase().includes(currentName) || currentName.includes(String(lead.officers.rm).toLowerCase()))) return true;
    }

    const hasExplicitAssignment = assignedTo && assignedTo !== "0" && assignedTo !== "unassigned";

    if (hasExplicitAssignment) {
      // 1. Direct ID match
      if (currentUserId && (
        assignedTo === currentUserId || 
        assignedAgentName === currentUserId || 
        assignedAgentName.includes(`#${currentUserId}`) ||
        String(lead.telecaller_id || lead.telecallerId || '').trim().toLowerCase() === currentUserId ||
        String(lead.team_member_id || '').trim().toLowerCase() === currentUserId ||
        String(lead.created_by_user_id || '').trim().toLowerCase() === currentUserId
      )) return true;
      if (currentEmpId && (assignedTo === currentEmpId || assignedAgentName.includes(currentEmpId))) return true;

      // 2. Direct Name match
      if (currentName) {
        if (assignedTo === currentName || assignedAgentName === currentName) return true;
        if (assignedAgentName.includes(currentName) || currentName.includes(assignedAgentName)) return true;
        if (lead.rm_name && (String(lead.rm_name).toLowerCase().includes(currentName) || currentName.includes(String(lead.rm_name).toLowerCase()))) return true;
        if (lead.officers?.rm && (String(lead.officers.rm).toLowerCase().includes(currentName) || currentName.includes(String(lead.officers.rm).toLowerCase()))) return true;
        const firstName = currentName.split(" ")[0];
        if (firstName && firstName.length > 2 && (assignedTo === firstName || assignedAgentName === firstName || assignedAgentName.includes(firstName))) return true;
      }

      // If explicitly assigned to another staff member, do NOT match
      return false;
    }

    // Check referral match
    if (sourceRef && (sourceRef === currentName || (user.referralCode && sourceRef === String(user.referralCode).toLowerCase()))) {
      return true;
    }

    // 3. Unassigned leads in the calling queue - do NOT show to standard telecallers!
    // Unassigned leads go directly to Team Leader (TL) for allocation.
    return false;
  };

  const visibleLeads = useMemo(() => {
    if (!dynamicLeads || dynamicLeads.length === 0) return [];
    const r = (userRole || "").toUpperCase();
    if (
      r === "ADMIN" ||
      r === "SUPER_ADMIN" ||
      r === "SUPERADMIN" ||
      r === "CREDIT" ||
      r === "CREDIT_MANAGER" ||
      r === "FCU" ||
      r === "FCU_OFFICER" ||
      r === "TEAM_LEADER" ||
      r === "TL" ||
      r === "BRANCH_MANAGER" ||
      r === "BM" ||
      r === "TELECALLER" ||
      r === "TELLECALLER" ||
      r === "RM"
    ) {
      // Backend /telecaller/leads already strictly scopes leads to the authenticated user and their branch/referral/assigned cases!
      return dynamicLeads;
    }
    return dynamicLeads.filter(lead => isLeadAssignedToCurrentStaff(lead, currentUser, userRole));
  }, [dynamicLeads, currentUser, userRole]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const appParam = params.get("app");
    const leadParam = params.get("lead");
    const sourceLeads = visibleLeads && visibleLeads.length > 0 ? visibleLeads : [];
    if (appParam) {
      const found = sourceLeads.find((l: any) => String(l.id) === appParam || String(l.id).includes(appParam) || String(l.loanNo || '').includes(appParam));
      if (found) {
        setSelectedLoan(found);
        setSelectedLoanSource("app");
      }
    } else if (leadParam) {
      const cleanRaw = leadParam.replace(/^GP-LEAD-/i, '').replace(/^LEAD-/i, '').replace(/^LEAD/i, '').replace(/^USR-/i, '').trim();
      const found = sourceLeads.find((l: any) =>
        String(l.lead_number || '') === leadParam ||
        String(l.leadId || '') === leadParam ||
        String(l.id) === leadParam ||
        String(l.lead_number || '').includes(cleanRaw) ||
        String(l.leadId || '').includes(cleanRaw) ||
        String(l.id) === cleanRaw
      );
      if (found) {
        setSelectedLoan(found);
        setSelectedLoanSource("lead");
      }
    }
  }, [visibleLeads]);

  async function handleLogout() {
    try {
      const userRaw = sessionStorage.getItem('telecaller_user') || localStorage.getItem('telecaller_user');
      let telecallerId: any = null;
      let sessionId: any = null;
      try {
        if (userRaw) {
          const u = JSON.parse(userRaw);
          telecallerId = u.id;
          sessionId = u.sessionId;
        }
      } catch (_) { }

      await apiFetch('/telecaller/auth/logout', {
        method: "POST",
        body: JSON.stringify({ telecallerId, sessionId })
      });
    } catch (e) {
      // Ignore errors on logout
    }

    // Clear all storage session and token keys across local & session
    localStorage.removeItem('telecaller_token');
    localStorage.removeItem('telecaller_user');
    localStorage.removeItem('telecaller_authenticated');
    localStorage.removeItem('friendlysalary-auth');
    localStorage.removeItem('fcu_auth_token');
    localStorage.removeItem('fcu_auth_user');
    localStorage.removeItem('credit_token');
    localStorage.removeItem('credit_user');
    localStorage.removeItem('account_token');
    localStorage.removeItem('account_user');

    sessionStorage.clear();
    setIsAuthenticated(false);

    toast.info("You have signed out successfully.");
  }

  const pageTitle = ["Dashboard", "Leads", "All Applications", "Pending Applications", "Sent to Credit Applications", "Disbursed Loans", "Rejected / Closed", "Reports", "Search", "Notifications", "Credit Unit", "Profile"][activeMain] ?? "";

  // Real dynamic counts computed from live database leads
  const navCounts = useMemo(() => {
    const totalApplications = visibleLeads?.length || 0;

    let pending = 0;
    let approved = 0;
    let disbursed = 0;
    let rejected = 0;
    let creditUnit = 0;
    let callingLeads = 0;

    const seenCalling = new Set();

    (visibleLeads || []).forEach((l: any) => {
      const s = String(l.status || "").toUpperCase();
      const stage = String(l.stage || "").toUpperCase();
      const rawStage = String(l.telecallerStage || l.fileStage || "").toUpperCase();
      const cs = String(l.customer_status || l.customerStatus || "").toUpperCase();

      if (isLeadOpenForCalling(l)) {
        const key = l?.id || l?.leadId || l?.lead_number;
        if (key && !seenCalling.has(key)) {
          seenCalling.add(key);
          callingLeads++;
        } else if (!key) {
          callingLeads++;
        }
      }

      const isRejected = Boolean(
        s.includes("REJECT") ||
        s.includes("DROP") ||
        s.includes("FRAUD") ||
        s.includes("CANCEL") ||
        s === "CLOSED" ||
        s.includes("CLOSED") ||
        stage.includes("REJECT") ||
        stage.includes("DROP") ||
        stage.includes("FRAUD") ||
        stage.includes("CLOSED") ||
        rawStage.includes("REJECT") ||
        rawStage.includes("CLOSED") ||
        cs.includes("REJECT") ||
        cs.includes("CLOSED") ||
        Boolean(l.rejection) ||
        Boolean(l.rejection_reasons) ||
        Boolean(l.rejection_remarks) ||
        Boolean(l.isPermanentBan) ||
        Boolean(l.is_permanent_ban) ||
        Boolean(l.rejected_at) ||
        Boolean(l.rejectedAt) ||
        l.fraudStatus === "REPORT_FRAUD" ||
        l.fraud_status === "REPORT_FRAUD"
      );

      const isDisbursed = !isRejected && Boolean(
        s.includes("DISBURS") ||
        s === "SETTLED" ||
        stage.includes("DISBURS") ||
        rawStage.includes("DISBURS") ||
        (Number(l.disbursed || l.disbursed_amount || 0) > 0) ||
        Boolean(l.disbursed_at)
      );

      const isApproved = !isRejected && !isDisbursed && Boolean(
        s.includes("APPROV") ||
        s.includes("SANCTION") ||
        s.includes("CREDIT") ||
        s.includes("AGREEMENT") ||
        s.includes("CAM") ||
        s.includes("ACCOUNT") ||
        s.includes("VIDEO_KYC") ||
        s.includes("VIDEO KYC") ||
        s.includes("VKYC") ||
        s.includes("ENACH") ||
        s.includes("NACH") ||
        s.includes("FCU") ||
        s === "SENT_TO_CREDIT" ||
        s === "SENT TO CREDIT" ||
        s === "SENT_TO_CREDIT_BY_FCU" ||
        s === "CREDIT_APPROVED" ||
        s === "FCU_APPROVED" ||
        s === "SANCTIONED" ||
        s === "PROCEED_TO_CAM" ||
        s === "CAM_SAVED" ||
        s === "SANCTION_SENT" ||
        s === "SANCTION_ACCEPTED" ||
        s === "AGREEMENT_SENT" ||
        s === "AGREEMENT_ACCEPTED" ||
        s === "VIDEO_KYC_SENT" ||
        s === "VIDEO_KYC_APPROVED" ||
        s === "VIDEO_KYC_PENDING" ||
        s === "ENACH_PENDING" ||
        s === "ENACH_ACTIVE" ||
        s === "SENT_TO_ACCOUNTS" ||
        stage.includes("APPROV") ||
        stage.includes("SANCTION") ||
        stage.includes("CREDIT") ||
        stage.includes("AGREEMENT") ||
        stage.includes("VIDEO_KYC") ||
        stage.includes("VIDEO KYC") ||
        stage.includes("VKYC") ||
        stage.includes("ENACH") ||
        stage.includes("NACH") ||
        stage.includes("FCU") ||
        rawStage.includes("CREDIT") ||
        rawStage.includes("FCU") ||
        rawStage.includes("VIDEO_KYC") ||
        rawStage.includes("VKYC") ||
        rawStage === "SUBMITTED TO REVIEW" ||
        cs.includes("CREDIT") ||
        cs.includes("APPROV") ||
        cs.includes("SANCTION") ||
        cs.includes("VIDEO_KYC") ||
        cs.includes("VKYC") ||
        cs.includes("ENACH")
      );

      if (isDisbursed) {
        disbursed++;
      } else if (isApproved) {
        approved++;
      } else if (isRejected) {
        rejected++;
      } else {
        pending++;
      }

      const isCreditOrSanction =
        s.includes("CREDIT") ||
        s.includes("APPROVED") ||
        s.includes("SANCTIONED") ||
        s.includes("DISBURSED") ||
        s.includes("CAM") ||
        stage.includes("CREDIT") ||
        stage.includes("SANCTION") ||
        stage.includes("REVIEW") ||
        cs.includes("CREDIT") ||
        cs.includes("SANCTION") ||
        rawStage.includes("REVIEW") ||
        rawStage.includes("SANCTION") ||
        rawStage === "SUBMITTED TO REVIEW" ||
        Boolean(l.cibil_score);

      if (isCreditOrSanction) {
        creditUnit++;
      }
    });

    return {
      "Leads": callingLeads,
      "Applications": totalApplications,
      "Pending": pending,
      "Approved": approved,
      "Disbursed": disbursed,
      "Rejected/Closed": rejected,
      "Credit Unit": creditUnit,
    };
  }, [dynamicLeads, visibleLeads]);

  const navRef = useRef<HTMLElement>(null);
  const scrollNav = (direction: 'left' | 'right') => {
    if (navRef.current) {
      navRef.current.scrollBy({ left: direction === 'left' ? -220 : 220, behavior: 'smooth' });
    }
  };

  const [localEmail, setLocalEmail] = useState("");
  const [localPassword, setLocalPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [localAuthLoading, setLocalAuthLoading] = useState(false);
  const [localAuthError, setLocalAuthError] = useState("");

  const finalizeLogin = (data: any) => {
    const token = data.token;
    const userObj = data.data || data.user || {
      name: localEmail.split('@')[0],
      email: localEmail,
      role: 'TELECALLER',
      status: 'ACTIVE'
    };

    const uStr = JSON.stringify(userObj);
    localStorage.setItem('telecaller_token', token);
    localStorage.setItem('telecaller_user', uStr);
    localStorage.setItem('telecaller_authenticated', 'true');
    localStorage.setItem('friendlysalary-auth', token);

    sessionStorage.setItem('telecaller_token', token);
    sessionStorage.setItem('telecaller_user', uStr);
    sessionStorage.setItem('telecaller_authenticated', 'true');
    sessionStorage.setItem('friendlysalary-auth', token);

    setIsAuthenticated(true);
    toast.success(`Welcome back, ${userObj.name || 'Agent'}!`);
  };

  const handleDirectLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!localEmail.trim() || !localPassword.trim()) {
      setLocalAuthError("Please enter email and password.");
      return;
    }
    setLocalAuthLoading(true);
    setLocalAuthError("");

    try {
      const res = await apiFetch('/telecaller/auth/login', {
        method: "POST",
        body: JSON.stringify({
          email: localEmail.trim().toLowerCase(),
          password: localPassword
        })
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && (data.status === 'success' || data.token)) {
        finalizeLogin(data);
      } else {
        setLocalAuthError(data.message || "Invalid credentials. Please verify your email and password.");
      }
    } catch (err: any) {
      setLocalAuthError("Failed to connect to authentication server: " + (err?.message || ""));
    } finally {
      setLocalAuthLoading(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-[#021817] via-[#042f2e] to-[#0a192f] px-4 py-10 relative overflow-hidden font-sans text-white">
        {/* Ambient background decorative orbs matching frontend */}
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-teal-500/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />

        <div className="relative w-full max-w-md overflow-hidden rounded-[28px] border border-teal-800/40 bg-[#03201e]/95 backdrop-blur-xl shadow-2xl p-8 sm:p-9 text-center">
          <div className="mx-auto mb-5 flex items-center justify-center">
            <FriendlySalaryLogo />
          </div>

          <h2 className="text-xl font-bold tracking-tight text-white mb-1.5">
            Staff & Telecaller Portal
          </h2>

          <p className="text-xs leading-5 text-teal-200/70 mb-6">
            Enter your credentials to access the Friendly Salary CRM dashboard.
          </p>

          <form onSubmit={handleDirectLogin} className="space-y-4 text-left">
            {localAuthError && (
              <div className="p-3 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 text-xs text-center font-medium">
                ⚠️ {localAuthError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-teal-100/90 mb-1.5">
                Staff Email
              </label>
              <input
                type="email"
                value={localEmail}
                onChange={(e) => setLocalEmail(e.target.value)}
                placeholder="name@friendlysalary.com"
                className="w-full px-4 py-2.5 rounded-xl bg-[#062d2b] border border-teal-700/50 text-white placeholder-teal-400/50 text-xs focus:outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-400/20 transition"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-teal-100/90 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={localPassword}
                  onChange={(e) => setLocalPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-2.5 pr-10 rounded-xl bg-[#062d2b] border border-teal-700/50 text-white placeholder-teal-400/50 text-xs focus:outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-400/20 transition"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-teal-400/70 hover:text-teal-200 transition p-1 focus:outline-none cursor-pointer flex items-center justify-center"
                  title={showPassword ? "Hide password" : "Show password"}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={localAuthLoading}
              className="w-full flex items-center justify-center gap-2 rounded-xl btn-saffron py-3 text-xs font-bold shadow-lg transition active:scale-98 disabled:opacity-50 cursor-pointer mt-2"
            >
              {localAuthLoading ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Signing In...</span>
                </>
              ) : (
                "Sign In as Telecaller →"
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-teal-900/50 flex items-center justify-center gap-2 text-[11px] text-teal-300/60 font-medium">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Secure 256-bit Encrypted Session</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen creamy-canvas text-stone-900 font-sans flex flex-col">
      {/* EXECUTIVE TOP NAVIGATION BAR (Solid Deep Matte Ink for Luxury Contrast) */}
      <header className="sticky top-0 z-50 bg-[#0c1017] text-white shadow-xl border-b border-stone-800/80 select-none transition-all">
        <div className="flex items-center justify-between px-3 md:px-6 py-2.5 gap-3 w-full min-w-0">
          <div className="flex items-center gap-3 shrink-0">
            <FriendlySalaryLogo />
          </div>

          {/* Center Tabs with Scroll Controls & Visible Sleek Scrollbar (Full Available Width) */}
          <div className="hidden lg:flex items-center gap-1 flex-1 min-w-0 overflow-hidden">
            <button
              type="button"
              onClick={() => scrollNav('left')}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer shrink-0 shadow-xs border border-slate-700/60 z-10"
              title="Scroll Left"
            >
              <ChevronLeft size={14} />
            </button>

            <nav
              ref={navRef}
              onWheel={(e) => {
                if (e.deltaY !== 0) {
                  e.currentTarget.scrollLeft += e.deltaY;
                }
              }}
              className="flex items-center gap-1.5 flex-1 min-w-0 overflow-x-auto overflow-y-hidden no-scrollbar nav-scroll py-1 px-1 select-none scroll-smooth"
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
              {roleNavItems.map((tab) => {
                const isActive = activeMain === tab.index && !selectedLoan;
                const count = navCounts[tab.label as keyof typeof navCounts];

                return (
                  <button
                    key={tab.index}
                    onClick={() => { setActiveMain(tab.index); setSelectedLoan(null); }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl transition-all duration-200 whitespace-nowrap cursor-pointer relative shrink-0 ${isActive
                      ? "bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow-lg shadow-teal-950/60 ring-2 ring-white/20"
                      : "text-slate-300 hover:text-white hover:bg-slate-800/80 hover:-translate-y-0.5 active:scale-95"
                      }`}
                  >
                    {tab.icon && tab.icon}
                    <span>{tab.label}</span>
                    {count !== undefined && (
                      <span
                        className={`ml-1 text-[10px] font-black px-1.5 py-0.2 rounded-full transition-all ${isActive
                            ? "bg-white text-teal-700 shadow-xs ring-1 ring-black/10"
                            : tab.label.includes("Pending")
                              ? "bg-amber-500/25 text-amber-300 border border-amber-500/40"
                              : tab.label === "Approved"
                                ? "bg-blue-500/25 text-blue-300 border border-blue-500/40"
                                : tab.label.includes("Disbursed")
                                  ? "bg-emerald-500/25 text-emerald-300 border border-emerald-500/40"
                                  : tab.label.includes("Reject")
                                    ? "bg-teal-500/25 text-teal-300 border border-teal-500/40"
                                    : tab.label.includes("Credit")
                                      ? "bg-indigo-500/25 text-indigo-300 border border-indigo-500/40"
                                      : tab.label.includes("Sanction")
                                        ? "bg-amber-500/25 text-amber-300 border border-amber-500/40"
                                        : "bg-slate-700/80 text-slate-200 border border-slate-600"
                          }`}
                      >
                        {count}
                      </span>
                    )}
                    {tab.label === "Notifications" && unreadNotifCount > 0 && (
                      <span className="ml-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-amber-400 text-[9px] font-black text-slate-950 shadow-sm ring-1 ring-white animate-pulse">
                        {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={() => scrollNav('right')}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer shrink-0 shadow-xs border border-slate-700/60 z-10"
              title="Scroll Right"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2 shrink-0 z-20 pl-2 ml-auto bg-[#0c1017]">
            {/* User Identity & Role Pill */}
            <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/90 border border-slate-700/80 text-xs shadow-xs">
              <div className="w-5 h-5 rounded-full bg-slate-700 flex items-center justify-center text-[10px] font-black text-teal-300">
                {(currentUser?.name || "U")[0]}
              </div>
              <span className="font-semibold text-slate-200 max-w-[120px] truncate">{currentUser?.name || "Agent"}</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${userRole.includes('ADMIN') ? 'bg-indigo-500/25 text-indigo-300 border border-indigo-500/40' :
                  userRole.includes('SANCTION') ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40' :
                    userRole.includes('CREDIT') ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40' :
                      userRole.includes('OPERATIONS') ? 'bg-teal-500/25 text-teal-300 border border-teal-500/40' :
                        'bg-purple-500/25 text-purple-300 border border-purple-500/40'
                }`}>
                {userRole.includes('ADMIN') ? '👑 Admin' :
                  userRole.includes('SANCTION') ? '🏛️ Sanction' :
                    userRole.includes('CREDIT') ? '🛡️ Credit' :
                      userRole.includes('OPERATIONS') ? '⚡ Operations' :
                        '📞 Telecaller'}
              </span>
            </div>

            {/* Live Clock & Shift Badge */}
            <div className="hidden 2xl:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/90 border border-slate-700/80 text-slate-200 text-xs font-semibold">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{currentDateTime.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
            </div>

            {/* Staff Break Ticket / Status Button */}
            {activeBreak ? (
              <button
                type="button"
                onClick={() => setBreakModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500/60 text-amber-300 hover:bg-amber-500/30 text-xs font-bold transition-all shadow-xs cursor-pointer animate-pulse"
                title="You are currently on break. Click to view ticket or resume work."
              >
                <Coffee size={14} className="text-amber-400" />
                <span className="hidden sm:inline">On Break:</span>
                <span className="font-extrabold">{activeBreak.break_type}</span>
                <span className="h-2 w-2 rounded-full bg-amber-400" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setBreakModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800/90 border border-slate-700/80 text-slate-200 hover:text-white hover:bg-slate-700/90 text-xs font-bold transition-all shadow-xs cursor-pointer"
                title="Take Break (Tea, Coffee, Lunch, Bio Break)"
              >
                <Coffee size={14} className="text-amber-400" />
                <span>Take Break</span>
              </button>
            )}


            <button
              onClick={() => {
                setActiveMain(11); // open Profile tab
                if (typeof window !== "undefined") {
                  const params = new URLSearchParams(window.location.search);
                  params.set("profile", "Logout");
                  window.history.replaceState(null, "", `?${params.toString()}`);
                }
              }}
              className="rounded-xl px-3 py-1.5 text-xs font-bold border border-teal-500/40 bg-teal-500/20 text-teal-300 hover:bg-teal-600 hover:text-white hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer"
            >
              Logout
            </button>

            <button className="lg:hidden p-2 rounded-xl text-white hover:bg-white/10 transition cursor-pointer" onClick={() => setMobileMenuOpen(o => !o)}>
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile menu drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-white/10 bg-slate-950/95 backdrop-blur-xl px-4 py-3 flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {roleNavItems.map((tab) => {
                const isActive = activeMain === tab.index && !selectedLoan;
                const count = navCounts[tab.label as keyof typeof navCounts];

                return (
                  <button
                    key={tab.index}
                    onClick={() => { setActiveMain(tab.index); setSelectedLoan(null); setMobileMenuOpen(false); }}
                    className={`flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-xl ${isActive ? "btn-saffron text-white" : "text-slate-300 hover:bg-white/10"
                      }`}
                  >
                    <span className="flex items-center gap-2">
                      {tab.icon && tab.icon}{tab.label}
                    </span>
                    {count !== undefined && (
                      <span
                        className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${isActive
                            ? "bg-white text-teal-700"
                            : "bg-slate-800 text-slate-300 border border-slate-700"
                          }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* ACTIVE BREAK PERSISTENT NOTIFICATION BANNER */}
      {activeBreak && (
        <div className="bg-gradient-to-r from-amber-600 via-amber-700 to-orange-700 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-bold shadow-md z-30 shrink-0 border-b border-amber-500/50">
          <div className="flex items-center gap-2.5">
            <span className="p-1 rounded-lg bg-black/20 text-amber-200">
              <Coffee size={16} className="animate-bounce" />
            </span>
            <span>
              You are currently on <strong>{activeBreak.break_type} Break</strong>
              {activeBreak.reason ? ` ("${activeBreak.reason}")` : ''} · Dialing & active lead allocation are temporarily paused.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setBreakModalOpen(true)}
            className="px-3.5 py-1.5 rounded-lg bg-white text-amber-950 font-black text-xs hover:bg-amber-50 transition cursor-pointer shadow-xs active:scale-95 flex items-center gap-1.5"
          >
            End Break & Resume Work
          </button>
        </div>
      )}

      {/* WORKSPACE CONTENT (Full Width High Visibility Canvas) */}
      <main className="flex-1 overflow-y-auto p-3 md:p-6 no-scrollbar animate-smooth-in">
        <div className="w-full max-w-[1780px] mx-auto space-y-5">
          {selectedLoan ? (
            selectedLoanSource === "lead" ? (
              <LeadDetailView loan={selectedLoan} onBack={goBack} />
            ) : (
              <DetailView loan={selectedLoan} onBack={goBack} />
            )
          ) : activeMain === 0 ? (
            <DashboardPage onViewLoan={viewLoan} />
          ) : activeMain === 1 ? (
            <LeadsPage onView={viewLead} dynamicLeads={visibleLeads} isLoading={isLoadingLeads} />
          ) : activeMain === 2 ? (
            <LoanListPage title="All Applications" onView={viewLoan} loansData={visibleLeads} isLoading={isLoadingLeads} />
          ) : activeMain === 3 ? (
            <LoanListPage title="Pending Applications" filter="PENDING" onView={viewLoan} loansData={visibleLeads} isLoading={isLoadingLeads} />
          ) : activeMain === 4 ? (
            <LoanListPage title="Approved Applications" filter="APPROVED" onView={viewLoan} loansData={visibleLeads} isLoading={isLoadingLeads} />
          ) : activeMain === 5 ? (
            <LoanListPage title="Disbursed Loans" filter="DISBURSED" onView={viewLoan} loansData={visibleLeads} isLoading={isLoadingLeads} />
          ) : activeMain === 6 ? (
            <LoanListPage title="Rejected / Closed" filter="REJECTED" onView={viewLoan} loansData={visibleLeads} isLoading={isLoadingLeads} />
          ) : activeMain === 7 ? (
            <ReportsPage activeReport={activeReport} setActiveReport={setActiveReport} loansData={visibleLeads} />
          ) : activeMain === 8 ? (
            <SearchPage onView={viewLoan} loansData={visibleLeads} />
          ) : activeMain === 9 ? (
            <NotificationsPage onViewLead={viewLead} onViewLoan={viewLoan} />
          ) : activeMain === 10 ? (
            <CreditPage onView={viewLoan} onViewLead={viewLead} dynamicLeads={visibleLeads} initialTab="ALL" />
          ) : activeMain === 12 ? (
            <CreditPage onView={viewLoan} onViewLead={viewLead} dynamicLeads={visibleLeads} initialTab="SANCTION" />
          ) : activeMain === 13 ? (
            <DsaChannelPage />
          ) : (
            <ProfilePage onLogout={handleLogout} dynamicLeads={visibleLeads} />
          )}
        </div>
      </main>

      {/* EXECUTIVE BOTTOM FOOTER (Pinned to Bottom) */}
      <footer className="mt-auto border-t border-stone-200/70 bg-[#FAF8F5]/90 backdrop-blur-sm px-4 md:px-8 py-2.5 text-xs text-stone-500 shadow-2xs select-none">
        <div className="w-full max-w-[1780px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-bold text-slate-800">Friendly Salary Enterprise CRM v2.4</span>
            <span className="text-slate-300">·</span>
            <span>IP: <strong className="text-slate-700">{sessionIp}</strong></span>
            <span className="text-slate-300">·</span>
            <span>Browser: <strong className="text-slate-700">{sessionBrowser}</strong></span>
            <span className="text-slate-300">·</span>
            <span>Device: <strong className="text-slate-700">{sessionDevice}</strong></span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <CalculatorDialog />
            <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              System Normal · Active
            </span>
          </div>
        </div>
      </footer>

      <ReferralLinkModal isOpen={referralModalOpen} onClose={() => setReferralModalOpen(false)} />
      <BreakModal
        isOpen={breakModalOpen}
        onClose={() => setBreakModalOpen(false)}
        activeBreak={activeBreak}
        onBreakChange={(nb) => setActiveBreak(nb)}
        apiFetch={apiFetch}
      />
      <Toaster richColors position="top-right" closeButton />
    </div>
  );
}

export default function App() {
  const isCustomerUploadRoute = typeof window !== "undefined" && window.location.pathname.includes("/customer-upload");
  if (isCustomerUploadRoute) {
    return <CustomerUploadPage />;
  }

  const isDocumentPreviewRoute = typeof window !== "undefined" && (
    window.location.pathname.includes("/document-preview") ||
    window.location.pathname.includes("/preview-doc") ||
    window.location.pathname.includes("/view-document") ||
    new URLSearchParams(window.location.search).has("ref")
  );
  if (isDocumentPreviewRoute) {
    return <DocumentPreviewPage />;
  }

  return <MainApp />;
}
