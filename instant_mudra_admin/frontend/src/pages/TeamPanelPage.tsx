import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams, useNavigate, useSearchParams, Navigate } from "react-router-dom";
import { Bdg } from "../components/common/Badge";
import { Modal } from "../components/common/Modal";
import { PANEL_META, CREDIT_STATUS_DEFINITIONS } from "../data/constants";
import { Page, TeamMember } from "../types";
import dashboardService, { DashboardData } from "../services/dashboardService";
import staffService from "../services/staffService";
import { telecallerTrackingService, MonitoringDashboardData, LiveTelecaller, AttendanceSession, ActivityLogItem, DateActiveTelecaller } from "../services/telecallerTrackingService";
import { fmt } from "../utils/formatters";
import { formatToIST, parseCustomerISTDateKey } from "../utils/dateUtils";
import { DateRangeFilter } from "../components/common/DateRangeFilter";
import { branchService } from "../services/branchService";
import { CanonicalBranch, sortBranchesAlphabetically, createBranchMatcher } from "../utils/branchUtils";
import * as XLSX from "xlsx";

export function TeamPanelPage({ panelKey: propKey, onNav: propNav }: { panelKey?: string; onNav?: (p: Page) => void }) {
  const { panelKey: paramKey } = useParams<{ panelKey: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const panelKey = propKey || paramKey || "telecaller";
  const onNav = (p: Page) => (propNav ? propNav(p) : navigate(`/${p}`));

  if (panelKey === "dsa") {
    return <Navigate to="/dashboard" replace />;
  }
  if (panelKey === "fcu") {
    return <Navigate to="/panels/credit" replace />;
  }

  const meta = PANEL_META[panelKey] || {
    label: "Team Operations",
    icon: "👥",
    color: "#0d9488",
    desc: "Operational unit management.",
    kpis: [],
    caseHeaders: [],
    caseRows: [],
  };

  const getTodayIstString = () => {
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istDate = new Date(now.getTime() + istOffset);
    return istDate.toISOString().split("T")[0];
  };

  const [liveStaff, setLiveStaff] = useState<TeamMember[]>([]);
  const [dashData, setDashData] = useState<DashboardData | null>(null);
  const [panelCases, setPanelCases] = useState<{ headers: string[]; rows: string[][] } | null>(null);
  const [panelLogs, setPanelLogs] = useState<{ id: string; detail: string; user: string; time: string }[]>([]);
  const tabParam = searchParams.get("tab") as any;
  const [tab, setTab] = useState<"overview" | "team" | "cases" | "creds" | "activity" | "tracking" | "attendance">(
    tabParam && ["overview", "team", "cases", "creds", "activity", "tracking", "attendance"].includes(tabParam)
      ? tabParam
      : "overview"
  );

  useEffect(() => {
    const currentTabParam = searchParams.get("tab") as any;
    if (currentTabParam && ["overview", "team", "cases", "creds", "activity", "tracking", "attendance"].includes(currentTabParam)) {
      setTab(currentTabParam);
    }
  }, [searchParams]);

  const getPanelRoleLabel = (pKey: string) => {
    switch (pKey) {
      case "credit":
      case "underwriting":
      case "fcu":
        return "Credit Underwriters";
      case "sanction":
      case "sanction_team":
      case "sanction-team":
        return "Sanction Officers";
      case "collection":
      case "recovery":
        return "Collection Officers";
      case "collection_manager":
      case "collection-manager":
        return "Collection Supervisors";
      case "accountant":
      case "accounts":
      case "disbursal":
      case "disbursement":
        return "Accounts & Disbursal Officers";
      case "field":
        return "Field Verification Agents";
      case "telecaller":
      default:
        return "Telecallers";
    }
  };

  const getPanelSingleRoleLabel = (pKey: string) => {
    switch (pKey) {
      case "credit":
      case "underwriting":
      case "fcu":
        return "Credit Underwriter";
      case "sanction":
      case "sanction_team":
      case "sanction-team":
        return "Sanction Officer";
      case "collection":
      case "recovery":
        return "Collection Officer";
      case "collection_manager":
      case "collection-manager":
        return "Collection Supervisor";
      case "accountant":
      case "accounts":
      case "disbursal":
      case "disbursement":
        return "Accountant";
      case "field":
        return "Field Officer";
      case "telecaller":
      default:
        return "Telecaller";
    }
  };

  const handleTabChange = (newTab: "overview" | "team" | "cases" | "creds" | "activity" | "tracking" | "attendance") => {
    setTab(newTab);
    const sp = new URLSearchParams(searchParams);
    sp.set("tab", newTab);
    setSearchParams(sp, { replace: true });
    if (newTab === "tracking" || newTab === "attendance") {
      reloadTracking(trackingDate, trackingCallerId);
    }
  };

  // Universal Date Range & Branch Filters for Operations Desks
  const [panelStartDate, setPanelStartDate] = useState<string>("");
  const [panelEndDate, setPanelEndDate] = useState<string>("");
  const [panelTimeframe, setPanelTimeframe] = useState<string>("all");
  const [panelBranchFilter, setPanelBranchFilter] = useState<string>("all");
  const [branchesList, setBranchesList] = useState<CanonicalBranch[]>([]);

  useEffect(() => {
    branchService.getBranches().then(res => {
      if (res?.data && Array.isArray(res.data)) {
        setBranchesList(sortBranchesAlphabetically(res.data));
      }
    }).catch(() => {});
  }, []);

  const isDateFiltered = Boolean(panelStartDate || panelEndDate || (panelTimeframe && panelTimeframe !== "all"));
  const isBranchFiltered = Boolean(panelBranchFilter && panelBranchFilter !== "all");

  const matchesPanelBranch = useMemo(() => {
    return createBranchMatcher(panelBranchFilter, branchesList);
  }, [panelBranchFilter, branchesList]);

  const getLeadActivityDate = (item: any) =>
    item?.stageDate ||
    item?.disbursedAt ||
    item?.sanctionAssignedAt ||
    item?.sanction_assigned_at ||
    item?.creditAssignedAt ||
    item?.credit_assigned_at ||
    item?.updated_at ||
    item?.updatedAt ||
    item?.decisionDate ||
    item?.submittedAt ||
    item?.scheduledDate ||
    item?.appliedOn ||
    item?.created_at ||
    item?.createdAt ||
    item?.date ||
    item?.timestamp;

  const isItemDateInRange = (dateVal: any, start: string, end: string) => {
    if (!start && !end) return true;
    const key = parseCustomerISTDateKey(dateVal);
    if (!key) return false;
    if (start && key < start) return false;
    if (end && key > end) return false;
    return true;
  };

  const isCollectionItemDateInRange = (item: any, start: string, end: string) => {
    if (!start && !end) return true;
    if (!item) return false;

    // 1. Check Due Date (primary collection schedule)
    const due = item.rawDueDate || (item.dueDate && item.dueDate !== '—' ? item.dueDate : null);
    if (due) {
      if (isItemDateInRange(due, start, end)) return true;
      if (item.promiseDate && item.promiseDate !== '—') {
        if (isItemDateInRange(item.promiseDate, start, end)) return true;
      }
      return false;
    }

    // 2. Check Promise to Pay (PTP) date
    const ptp = item.promiseDate && item.promiseDate !== '—' ? item.promiseDate : null;
    if (ptp) {
      if (isItemDateInRange(ptp, start, end)) return true;
      return false;
    }

    // 3. Fallback only if no due date and no PTP: Disbursal date or Creation date
    const fallback = (item.disbursalDate && item.disbursalDate !== '—' ? item.disbursalDate : null) || item.createdAt || item.created_at || item.date;
    return fallback ? isItemDateInRange(fallback, start, end) : false;
  };

  // Telecaller Live Tracking & Daily Attendance States
  const [trackingData, setTrackingData] = useState<MonitoringDashboardData | null>(null);
  const [trackingDate, setTrackingDate] = useState<string>(getTodayIstString());
  const [trackingCallerId, setTrackingCallerId] = useState<string>("all");
  const [trackingSearch, setTrackingSearch] = useState<string>("");
  const [trackingStatusFilter, setTrackingStatusFilter] = useState<string>("all");
  const [trackingActionFilter, setTrackingActionFilter] = useState<string>("all");
  const [trackingAutoRefresh, setTrackingAutoRefresh] = useState<boolean>(true);
  const [trackingRefreshing, setTrackingRefreshing] = useState<boolean>(false);

  // Reassign Modal State
  const [assignModal, setAssignModal] = useState(false);
  const [selectedCaseForReassign, setSelectedCaseForReassign] = useState<string | null>(null);
  const [fromOfficerId, setFromOfficerId] = useState<string>("");
  const [toOfficerId, setToOfficerId] = useState<string>("");
  const [reassignReason, setReassignReason] = useState<string>("");
  const [reassignSubmitting, setReassignSubmitting] = useState(false);

  // Credentials Modal States
  const [resetPassM, setResetPassM] = useState<any | null>(null);
  const [newPassword, setNewPassword] = useState<string>(`FriendlySalary@${new Date().getFullYear()}`);
  const [resetSubmitting, setResetSubmitting] = useState(false);

  // Status changes & notifications
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);

  // Specialized Telecaller Command Center States
  const [tcData, setTcData] = useState<{
    roster: any[];
    queue: any[];
    activityLogs: any[];
    summary: any;
    leadMetrics?: any;
  } | null>(null);
  const [callerFilter, setCallerFilter] = useState<string>("all");
  const [stageFilter, setStageFilter] = useState<string>("all");
  const [searchLeadQuery, setSearchLeadQuery] = useState("");

  // Dedicated Lead Rejection Modal State (Telecaller)
  const [rejectLeadM, setRejectLeadM] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState<string>("Customer profile / documents rejected by Admin");
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  // Dedicated Telecaller Lead Manual Assignment Modal State
  const [assignLeadM, setAssignLeadM] = useState<any | null>(null);
  const [targetTelecallerId, setTargetTelecallerId] = useState<string>("");
  const [assignNotes, setAssignNotes] = useState<string>("");
  const [assignSubmitting, setAssignSubmitting] = useState<boolean>(false);
  const [distributing, setDistributing] = useState<boolean>(false);

  // Dedicated Telecaller Call Disposition Modal State
  const [tcDispositionM, setTcDispositionM] = useState<any | null>(null);
  const [tcSelectedDisposition, setTcSelectedDisposition] = useState<string>("CONNECTED");
  const [tcDispositionRemarks, setTcDispositionRemarks] = useState<string>("");
  const [tcNextCallDate, setTcNextCallDate] = useState<string>("");
  const [tcDispositionSubmitting, setTcDispositionSubmitting] = useState<boolean>(false);

  // Dedicated Move to FCU Modal State
  const [tcMoveToFcuM, setTcMoveToFcuM] = useState<any | null>(null);
  const [tcFcuRemarks, setTcFcuRemarks] = useState<string>("KYC documents collected. Qualified and transferred to Credit Underwriting.");
  const [tcFcuSubmitting, setTcFcuSubmitting] = useState<boolean>(false);

  // Specialized FCU Command Center States
  const [fcuData, setFcuData] = useState<{
    roster: any[];
    queue: any[];
    activityLogs: any[];
    summary: any;
    leadMetrics?: any;
  } | null>(null);
  const [fcuOfficerFilter, setFcuOfficerFilter] = useState<string>("all");
  const [fcuStageFilter, setFcuStageFilter] = useState<string>("all");
  const [fcuSearchQuery, setFcuSearchQuery] = useState("");
  const [fcuDistributing, setFcuDistributing] = useState<boolean>(false);

  // Dedicated FCU Rejection Modal State
  const [rejectFcuCaseM, setRejectFcuCaseM] = useState<any | null>(null);
  const [rejectFcuReason, setRejectFcuReason] = useState<string>("Fraud / Document verification failed");
  const [rejectFcuSubmitting, setRejectFcuSubmitting] = useState(false);

  // Dedicated FCU Manual Case Assignment Modal State
  const [assignFcuM, setAssignFcuM] = useState<any | null>(null);
  const [targetFcuOfficerId, setTargetFcuOfficerId] = useState<string>("");
  const [assignFcuNotes, setAssignFcuNotes] = useState<string>("");
  const [assignFcuSubmitting, setAssignFcuSubmitting] = useState<boolean>(false);

  // Dedicated FCU Approval Modal State
  const [approveFcuCaseM, setApproveFcuCaseM] = useState<any | null>(null);
  const [approveFcuSubmitting, setApproveFcuSubmitting] = useState<boolean>(false);

  // Dedicated FCU Hold Modal State
  const [holdFcuCaseM, setHoldFcuCaseM] = useState<any | null>(null);
  const [holdFcuReason, setHoldFcuReason] = useState<string>("Additional KYC / Bank Statement verification required");
  const [holdFcuSubmitting, setHoldFcuSubmitting] = useState<boolean>(false);

  // Dedicated FCU Verification Dossier Modal State
  const [fcuDossierM, setFcuDossierM] = useState<any | null>(null);

  // Specialized Field Operations Command Center States
  const [fieldData, setFieldData] = useState<{
    roster: any[];
    queue: any[];
    activityLogs: any[];
    summary: any;
    leadMetrics?: any;
  } | null>(null);
  const [fieldAgentFilter, setFieldAgentFilter] = useState<string>("all");
  const [fieldOutcomeFilter, setFieldOutcomeFilter] = useState<string>("all");
  const [fieldSearchQuery, setFieldSearchQuery] = useState("");

  // Dedicated Field Rejection Modal State
  const [rejectFieldReportM, setRejectFieldReportM] = useState<any | null>(null);
  const [rejectFieldReason, setRejectFieldReason] = useState<string>("Address untraceable / Customer not residing at given address");
  const [rejectFieldSubmitting, setRejectFieldSubmitting] = useState(false);

  // Dedicated Field Manual Report Assignment Modal State
  const [assignFieldM, setAssignFieldM] = useState<any | null>(null);
  const [targetFieldAgentId, setTargetFieldAgentId] = useState<string>("");
  const [assignFieldNotes, setAssignFieldNotes] = useState<string>("");
  const [assignFieldSubmitting, setAssignFieldSubmitting] = useState<boolean>(false);

  // Specialized Credit Decisioning Command Center States
  const [creditData, setCreditData] = useState<{
    roster: any[];
    queue: any[];
    activityLogs: any[];
    summary: any;
    leadMetrics?: any;
  } | null>(null);
  const [creditManagerFilter, setCreditManagerFilter] = useState<string>("all");
  const [creditStageFilter, setCreditStageFilter] = useState<string>("all");
  const [creditSearchQuery, setCreditSearchQuery] = useState("");

  // Dedicated Credit Rejection Modal State
  const [rejectCreditCaseM, setRejectCreditCaseM] = useState<any | null>(null);
  const [rejectCreditReason, setRejectCreditReason] = useState<string>("Credit Underwriting decline / High default risk");
  const [rejectCreditSubmitting, setRejectCreditSubmitting] = useState(false);

  // Dedicated Credit Manual Underwriter Assignment Modal State
  const [assignCreditM, setAssignCreditM] = useState<any | null>(null);
  const [targetCreditManagerId, setTargetCreditManagerId] = useState<string>("");
  const [assignCreditNotes, setAssignCreditNotes] = useState<string>("");
  const [assignCreditSubmitting, setAssignCreditSubmitting] = useState<boolean>(false);
  const [sendingSanctionId, setSendingSanctionId] = useState<string | number | null>(null);

  // Specialized Collection & Recovery Command Center States
  const [collectionData, setCollectionData] = useState<{
    roster: any[];
    queue: any[];
    activityLogs: any[];
    summary: any;
    cases?: any[];
  } | null>(null);
  const [collectionOfficerFilter, setCollectionOfficerFilter] = useState<string>("all");
  const [collectionStageFilter, setCollectionStageFilter] = useState<string>("all");
  const [collectionSearchQuery, setCollectionSearchQuery] = useState("");
  const [collectionPage, setCollectionPage] = useState<number>(1);
  const [collectionDistributing, setCollectionDistributing] = useState<boolean>(false);

  // Dedicated Collection Action Modal State
  const [actionCaseM, setActionCaseM] = useState<any | null>(null);
  const [actionType, setActionType] = useState<'FOLLOW_UP_CALL' | 'PROMISE_TO_PAY' | 'RECORD_PAYMENT' | 'DEMAND_NOTICE_SENT' | 'WAIVEOFF_RECORDED'>('FOLLOW_UP_CALL');
  const [actionAmount, setActionAmount] = useState<string>('');
  const [actionPaymentMode, setActionPaymentMode] = useState<string>('UPI');
  const [actionReferenceId, setActionReferenceId] = useState<string>('');
  const [actionPromiseDate, setActionPromiseDate] = useState<string>('');
  const [actionNextFollowUpDate, setActionNextFollowUpDate] = useState<string>('');
  const [actionRemarks, setActionRemarks] = useState<string>('');
  const [actionSubmitting, setActionSubmitting] = useState(false);

  // Dedicated Collection Reassign Modal State
  const [reassignColM, setReassignColM] = useState<any | null>(null);
  const [targetColOfficerId, setTargetColOfficerId] = useState<string>("");
  const [reassignColNotes, setReassignColNotes] = useState<string>("");
  const [reassignColSubmitting, setReassignColSubmitting] = useState<boolean>(false);

  // Specialized Accounts & Disbursals Command Center States
  const [accountantData, setAccountantData] = useState<{
    roster: any[];
    queue: any[];
    cases?: any[];
    activityLogs: any[];
    summary: any;
    leadMetrics?: any;
  } | null>(null);
  const [accountantOfficerFilter, setAccountantOfficerFilter] = useState<string>("all");
  const [accountantStageFilter, setAccountantStageFilter] = useState<string>("all");
  const [accountantSearchQuery, setAccountantSearchQuery] = useState("");
  const [accountantPage, setAccountantPage] = useState<number>(1);

  // Dedicated Accounts Assignment Modal State
  const [assignAccountantM, setAssignAccountantM] = useState<any | null>(null);
  const [targetAccountantOfficerId, setTargetAccountantOfficerId] = useState<string>("");
  const [assignAccountantNotes, setAssignAccountantNotes] = useState<string>("");
  const [assignAccountantSubmitting, setAssignAccountantSubmitting] = useState<boolean>(false);

  // Dedicated Accounts Disbursal Execution Modal State
  const [disburseModalLead, setDisburseModalLead] = useState<any | null>(null);
  const [disburseUtr, setDisburseUtr] = useState<string>("");
  const [disbursePaymentMode, setDisbursePaymentMode] = useState<string>("NEFT");
  const [disburseRemarks, setDisburseRemarks] = useState<string>("");
  const [disburseSubmitting, setDisburseSubmitting] = useState<boolean>(false);

  // Dedicated Accounts Rejection Modal State
  const [rejectAccountantM, setRejectAccountantM] = useState<any | null>(null);
  const [rejectAccountantReason, setRejectAccountantReason] = useState<string>("Accounts verification decline / Bank or Penny drop mismatch");
  const [rejectAccountantSubmitting, setRejectAccountantSubmitting] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  const reloadTracking = useCallback(async (dVal?: string, cVal?: string) => {
    const targetDate = dVal !== undefined ? dVal : trackingDate;
    const targetCaller = cVal !== undefined ? cVal : trackingCallerId;
    setTrackingRefreshing(true);
    try {
      await telecallerTrackingService.reconcile().catch(() => { });
      const res = await telecallerTrackingService.getDashboardData(targetDate, targetCaller, panelKey);
      if (res) setTrackingData(res);
    } catch (e) {
      console.warn("[TeamPanelPage reloadTracking error]:", e);
    } finally {
      setTrackingRefreshing(false);
    }
  }, [trackingDate, trackingCallerId, panelKey]);

  const loadPanelData = useCallback(async () => {
    try {
      if (panelKey === "telecaller") {
        const [staffRes, dashRes, teleData] = await Promise.all([
          staffService.getAllStaff(),
          dashboardService.getDashboardData(),
          staffService.getTelecallerCommandCenter()
        ]);
        const filteredStaff = staffRes.filter(r => r.panel === panelKey);
        setLiveStaff(filteredStaff);
        if (dashRes) setDashData(dashRes);
        if (teleData) setTcData(teleData);
      } else if (panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") {
        const [staffRes, dashRes, creditRes] = await Promise.all([
          staffService.getAllStaff(),
          dashboardService.getDashboardData(),
          staffService.getCreditCommandCenter()
        ]);
        const filteredStaff = staffRes.filter(r => r.panel === "credit" || r.role?.toLowerCase().includes("credit") || r.role === "UNDERWRITER");
        setLiveStaff(filteredStaff);
        if (dashRes) setDashData(dashRes);
        if (creditRes) setFcuData(creditRes);
      } else if (panelKey === "field") {
        const [staffRes, dashRes, fieldRes] = await Promise.all([
          staffService.getAllStaff(),
          dashboardService.getDashboardData(),
          staffService.getFieldCommandCenter()
        ]);
        const filteredStaff = staffRes.filter(r => r.panel === panelKey);
        setLiveStaff(filteredStaff);
        if (dashRes) setDashData(dashRes);
        if (fieldRes) setFieldData(fieldRes);
      } else if (panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") {
        const [staffRes, dashRes, sanctionRes] = await Promise.all([
          staffService.getAllStaff(),
          dashboardService.getDashboardData(),
          staffService.getSanctionCommandCenter()
        ]);
        const filteredStaff = staffRes.filter(r => r.panel === "sanction" || r.role?.toLowerCase().includes("sanction"));
        setLiveStaff(filteredStaff);
        if (dashRes) setDashData(dashRes);
        if (sanctionRes) setCreditData(sanctionRes);
      } else if (panelKey === "collection" || panelKey === "recovery" || panelKey === "collection_manager") {
        const [staffRes, dashRes, colRes] = await Promise.all([
          staffService.getAllStaff(),
          dashboardService.getDashboardData(),
          staffService.getCollectionCommandCenter()
        ]);
        const filteredStaff = staffRes.filter(r => r.panel === "collection" || r.panel === "collection_manager" || r.role?.toLowerCase().includes("collect"));
        setLiveStaff(filteredStaff);
        if (dashRes) setDashData(dashRes);
        if (colRes) setCollectionData(colRes);
      } else if (panelKey === "accountant" || panelKey === "accounts" || panelKey === "disbursal" || panelKey === "disbursement") {
        const [staffRes, dashRes, accRes] = await Promise.all([
          staffService.getAllStaff(),
          dashboardService.getDashboardData(),
          staffService.getAccountantCommandCenter()
        ]);
        const filteredStaff = staffRes.filter(r => r.panel === "accountant" || r.role?.toLowerCase().includes("account") || r.role?.toLowerCase().includes("operation") || r.role?.toLowerCase().includes("disburs") || r.role?.toLowerCase().includes("payout"));
        setLiveStaff(filteredStaff);
        if (dashRes) setDashData(dashRes);
        if (accRes) setAccountantData(accRes);
      } else {
        const [staffRes, dashRes, casesRes, logsRes] = await Promise.all([
          staffService.getAllStaff(),
          dashboardService.getDashboardData(),
          staffService.getPanelCases(panelKey),
          staffService.getPanelLogs(panelKey)
        ]);

        const filteredStaff = staffRes.filter(r => r.panel === panelKey);
        setLiveStaff(filteredStaff);

        if (dashRes) setDashData(dashRes);
        if (casesRes && casesRes.headers?.length) setPanelCases(casesRes);
        else setPanelCases(null);
        if (logsRes && logsRes.length) setPanelLogs(logsRes);
        else setPanelLogs([]);
      }

      // Always load live presence & attendance monitoring for current panelKey
      try {
        const trackRes = await telecallerTrackingService.getDashboardData(trackingDate, trackingCallerId, panelKey);
        if (trackRes) setTrackingData(trackRes);
      } catch {}
    } catch (e) {
      console.warn('[TeamPanelPage loadPanelData error]:', e);
    }
  }, [panelKey, trackingDate, trackingCallerId]);

  useEffect(() => {
    setCallerFilter("all");
    setStageFilter("all");
    setSearchLeadQuery("");
    setFcuOfficerFilter("all");
    setFcuStageFilter("all");
    setFcuSearchQuery("");
    setCreditManagerFilter("all");
    setCreditStageFilter("all");
    setCreditSearchQuery("");
    setCollectionOfficerFilter("all");
    setCollectionStageFilter("all");
    setCollectionSearchQuery("");
    setAccountantOfficerFilter("all");
    setAccountantStageFilter("all");
    setAccountantSearchQuery("");
  }, [panelKey]);

  useEffect(() => {
    loadPanelData();
    const timer = setInterval(() => {
      if (document.hidden) return;
      loadPanelData();
    }, 20000);
    return () => clearInterval(timer);
  }, [loadPanelData]);

  // Real-time tracking auto-sync (Every 10 seconds when on tracking or attendance tab)
  useEffect(() => {
    if (tab !== "tracking" && tab !== "attendance") return;
    const trackingTimer = setInterval(() => {
      if (!document.hidden) {
        reloadTracking();
      }
    }, 10000);
    return () => clearInterval(trackingTimer);
  }, [tab, reloadTracking]);

  const members = liveStaff;

  const handleStatusToggle = async (m: TeamMember, newStatus: string) => {
    setLoadingAction(m.id);
    try {
      const ok = await staffService.updateStatus(panelKey, m.id, newStatus);
      if (ok) {
        setLiveStaff(prev => prev.map(item => item.id === m.id ? { ...item, status: newStatus as any } : item));
        showToast(`Updated ${m.name}'s status to '${newStatus}'`);
        loadPanelData();
      }
    } finally {
      setLoadingAction(null);
    }
  };

  const handleReassignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toOfficerId) {
      alert("Please select a destination officer.");
      return;
    }
    setReassignSubmitting(true);
    try {
      const fromObj = members.find(m => m.id === fromOfficerId) || fromOfficerId || "Current Officer";
      const toObj = members.find(m => m.id === toOfficerId) || toOfficerId;

      const ok = await staffService.reassignQueue(
        panelKey,
        fromObj,
        toObj,
        reassignReason,
        selectedCaseForReassign
      );

      if (ok) {
        showToast(selectedCaseForReassign ? `Case ${selectedCaseForReassign} reassigned successfully!` : `Awaiting reassigned successfully!`);
        setAssignModal(false);
        setSelectedCaseForReassign(null);
        setReassignReason("");
        loadPanelData();
      } else {
        alert("Failed to reassign awaiting. Please try again.");
      }
    } finally {
      setReassignSubmitting(false);
    }
  };



  // Independent Password Reset
  const handleResetPassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPassM) return;
    if (newPassword.trim().length < 6) {
      showToast("Password must be at least 6 characters");
      return;
    }
    setResetSubmitting(true);
    try {
      const ok = await staffService.resetPassword(panelKey, resetPassM.id, { password: newPassword.trim() });
      if (ok) {
        showToast(`Password updated for ${resetPassM.name}!`);
        setResetPassM(null);
        loadPanelData();
      } else {
        alert("Failed to reset password. Please try again.");
      }
    } finally {
      setResetSubmitting(false);
    }
  };

  // Manual Assign Telecaller Lead Submit Handler
  const handleAssignTelecallerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignLeadM) return;
    setAssignSubmitting(true);
    try {
      const tcIdNum = targetTelecallerId === "unassigned" || !targetTelecallerId ? null : Number(targetTelecallerId);
      const callersList = trackingData?.telecallers || tcData?.roster || [];
      const selectedTcObj = callersList.find((t: any) => String(t.id || t.dbId) === String(targetTelecallerId));
      const tcName = selectedTcObj ? selectedTcObj.name : (targetTelecallerId === "unassigned" ? "Unassigned" : "Telecaller");

      const ok = await staffService.updateTelecallerLead(assignLeadM.userId, {
        telecallerId: tcIdNum,
        remarks: assignNotes ? `Assigned to ${tcName} by Admin. Note: ${assignNotes}` : `Assigned to ${tcName} by Admin`
      });

      if (ok) {
        showToast(`✅ Lead ${assignLeadM.leadNumber} assigned to ${tcName}!`);
        setAssignLeadM(null);
        setTargetTelecallerId("");
        setAssignNotes("");
        loadPanelData();
      } else {
        alert("Failed to assign telecaller lead. Please try again.");
      }
    } catch (err) {
      console.error("Assign error:", err);
      alert("An error occurred while assigning the lead.");
    } finally {
      setAssignSubmitting(false);
    }
  };

  // Call Disposition Submit Handler
  const handleTcDispositionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tcDispositionM) return;
    setTcDispositionSubmitting(true);
    try {
      let mappedStage = "TELECALLER_IN_PROGRESS";
      if (tcSelectedDisposition === "DOCUMENTS_PENDING") mappedStage = "DOCUMENTS_PENDING";
      else if (tcSelectedDisposition === "FOLLOW_UP" || tcSelectedDisposition === "CALL_BACK" || tcSelectedDisposition === "RINGING" || tcSelectedDisposition === "BUSY") mappedStage = "FOLLOW_UP";
      else if (tcSelectedDisposition === "NOT_INTERESTED" || tcSelectedDisposition === "WRONG_NUMBER" || tcSelectedDisposition === "REJECTED") mappedStage = "REJECTED";
      else if (tcSelectedDisposition === "SENT_TO_CREDIT" || tcSelectedDisposition === "SENT_TO_FCU" || tcSelectedDisposition === "QUALIFIED") mappedStage = "SENT_TO_CREDIT";

      const fullRemarks = tcNextCallDate
        ? `${tcDispositionRemarks ? tcDispositionRemarks + ' | ' : ''}Next Follow-up: ${tcNextCallDate}`
        : tcDispositionRemarks;

      const ok = await staffService.updateTelecallerLead(tcDispositionM.userId || tcDispositionM.leadId || tcDispositionM.id, {
        disposition: tcSelectedDisposition,
        stage: mappedStage,
        remarks: fullRemarks
      });

      if (ok) {
        showToast(`📞 Call disposition logged: ${tcSelectedDisposition}`);
        setTcDispositionM(null);
        setTcDispositionRemarks("");
        setTcNextCallDate("");
        loadPanelData();
      } else {
        alert("Failed to save disposition. Please try again.");
      }
    } catch (err) {
      console.error("Disposition error:", err);
      alert("Error saving call disposition.");
    } finally {
      setTcDispositionSubmitting(false);
    }
  };

  // Move to FCU Submit Handler
  const handleTcMoveToFcuSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tcMoveToFcuM) return;
    setTcFcuSubmitting(true);
    try {
      const ok = await staffService.updateTelecallerLead(tcMoveToFcuM.userId || tcMoveToFcuM.leadId || tcMoveToFcuM.id, {
        stage: "SENT_TO_CREDIT", disposition: "SENT_TO_CREDIT", remarks: tcFcuRemarks || "KYC documents collected. Qualified and transferred to Credit Underwriting."
      });
      if (ok) {
        showToast(`🛡️ Lead ${tcMoveToFcuM.leadNumber} transferred to Credit Underwriting!`);
        setTcMoveToFcuM(null);
        setTcFcuRemarks("KYC documents collected. Qualified and transferred to Credit Underwriting.");
        loadPanelData();
      } else {
        alert("Failed to transfer lead to Credit Underwriting.");
      }
    } catch (err) {
      console.error("Move to Credit error:", err);
      alert("Error transferring lead to Credit Underwriting.");
    } finally {
      setTcFcuSubmitting(false);
    }
  };

  // Export Telecaller Leads to Excel
  const exportTelecallerLeadsToExcel = () => {
    try {
      const rows = filteredTcQueue.map((item: any, idx: number) => ({
        "S.No": idx + 1,
        "Lead Number": item.leadNumber || item.id,
        "Customer Name": item.name || item.customerName,
        "Mobile": item.mobile,
        "City": item.city || "—",
        "Employer / Profession": item.employer || "—",
        "Monthly Salary (₹)": item.salary || item.monthlyIncome || 0,
        "Assigned Telecaller": item.telecallerName || "Unassigned",
        "Stage / Disposition": item.stage || "Fresh",
        "Last Remarks": item.lastRemarks || "—",
        "Last Activity": item.lastActivity || "—",
        "Date (IST)": formatToIST(item.created_at || item.createdAt || item.date)
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Telecaller Leads");
      XLSX.writeFile(wb, `Telecaller_Leads_${new Date().toISOString().split("T")[0]}.xlsx`);
      showToast("📥 Exported telecaller leads to Excel successfully!");
    } catch (err) {
      console.error("Export Excel error:", err);
      alert("Failed to export Excel file.");
    }
  };

  // Auto-Distribute Unassigned Leads Handler (Strict Online Load + Referral Attribution)
  const handleAutoDistributeLeads = async () => {
    if (distributing) return;
    const unassignedCount = tcData?.queue ? tcData.queue.filter((q: any) => !q.telecallerId || q.telecallerName === "Unassigned").length : 0;
    if (unassignedCount === 0) {
      showToast("ℹ️ All leads in awaiting are already assigned!");
      return;
    }

    const onlineCallers = (tcData?.roster || []).filter(
      (tc: any) => tc.isOnline || tc.currentStatus === "ONLINE" || tc.presenceStatus === "ONLINE"
    );

    if (onlineCallers.length === 0) {
      if (!confirm(`⚠️ Attention: All telecallers are currently OFFLINE.\n\nAuto-distribution will strictly protect general leads (${unassignedCount}) from being assigned to offline staff. Direct referral leads will be mapped, while general leads remain safely in the Unassigned awaiting until a telecaller comes online.\n\nProceed?`)) {
        return;
      }
    } else {
      if (!confirm(`⚡ Auto-distribute ${unassignedCount} unassigned lead(s) strictly among ${onlineCallers.length} ONLINE telecaller(s) (with direct referral attribution)?`)) {
        return;
      }
    }

    setDistributing(true);
    try {
      const res = await staffService.autoDistributeTelecallerQueue();
      if (res && res.success) {
        showToast(`⚡ ${res.message}`);
        loadPanelData();
      } else {
        alert(res?.message || "Failed to auto-distribute leads.");
      }
    } catch (err) {
      console.error("Auto-distribute error:", err);
      alert("An error occurred during auto-distribution.");
    } finally {
      setDistributing(false);
    }
  };

  // Auto-Distribute Unassigned Credit Cases Handler (Strict Online Load Balancer)
  const handleAutoDistributeCreditCases = async () => {
    if (distributing) return;
    const unassignedCount = creditData?.queue ? creditData.queue.filter((q: any) => !q.creditManagerId || q.creditManagerName === "Unassigned").length : 0;
    if (unassignedCount === 0) {
      showToast("ℹ️ All credit cases in awaiting are already assigned!");
      return;
    }

    const onlineManagers = (creditData?.roster || []).filter(
      (cm: any) => cm.isOnline || cm.currentStatus === "ONLINE" || cm.presenceStatus === "ONLINE" || cm.currentStatus === "IDLE" || cm.presenceStatus === "IDLE"
    );

    if (onlineManagers.length === 0) {
      if (!confirm(`⚠️ Attention: All Sanction Officers are currently OFFLINE.\n\nAuto-distribution strictly protects credit cases (${unassignedCount}) from being assigned to offline underwriters. These cases will remain safely in the Unassigned awaiting until a Credit Manager comes online.\n\nProceed?`)) {
        return;
      }
    } else {
      if (!confirm(`⚡ Auto-distribute ${unassignedCount} unassigned credit case(s) equally among ${onlineManagers.length} ONLINE Credit Manager(s)?`)) {
        return;
      }
    }

    setDistributing(true);
    try {
      const res = await staffService.autoDistributeCreditQueue();
      if (res && res.success) {
        showToast(`⚡ ${res.message}`);
        loadPanelData();
      } else {
        alert(res?.message || "Failed to auto-distribute credit cases.");
      }
    } catch (err) {
      console.error("Auto-distribute credit cases error:", err);
      alert("An error occurred during credit auto-distribution.");
    } finally {
      setDistributing(false);
    }
  };

  // Reject Telecaller Lead Submit Handler
  const handleRejectLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectLeadM) return;
    setRejectSubmitting(true);
    try {
      const ok = await staffService.updateTelecallerLead(rejectLeadM.userId, {
        stage: "REJECTED",
        disposition: "REJECTED_BY_ADMIN",
        remarks: rejectReason || "Applicant rejected by Master Admin."
      });

      if (ok) {
        showToast(`❌ Lead ${rejectLeadM.leadNumber} rejected successfully!`);
        setRejectLeadM(null);
        setRejectReason("Customer profile / documents rejected by Admin");
        loadPanelData();
      } else {
        alert("Failed to reject lead. Please try again.");
      }
    } finally {
      setRejectSubmitting(false);
    }
  };

  // Auto-Distribute Unassigned FCU Cases Handler (Strict Online Load Balancer)
  const handleAutoDistributeFcuCases = async () => {
    if (fcuDistributing) return;
    const unassignedCount = fcuData?.queue ? fcuData.queue.filter((q: any) => !q.officerId && (!q.reviewedBy || q.officerName === "Unassigned")).length : 0;
    if (unassignedCount === 0) {
      showToast("ℹ️ All Credit cases in queue are already assigned!");
      return;
    }

    const onlineOfficers = (fcuData?.roster || []).filter(
      (off: any) => off.isOnline || off.currentStatus === "ONLINE" || off.presenceStatus === "ONLINE" || off.currentStatus === "IDLE" || off.presenceStatus === "IDLE"
    );

    if (onlineOfficers.length === 0) {
      if (!confirm(`⚠️ Attention: All Credit Underwriters are currently OFFLINE.\n\nAuto-distribution strictly protects underwriting cases (${unassignedCount}) from being assigned to offline staff. These cases will remain safely in the Unassigned queue until a Credit Underwriter comes online.\n\nProceed?`)) {
        return;
      }
    } else {
      if (!confirm(`⚡ Auto-distribute ${unassignedCount} unassigned Credit case(s) equally among ${onlineOfficers.length} ONLINE Credit Underwriter(s)?`)) {
        return;
      }
    }

    setFcuDistributing(true);
    try {
      const res = await staffService.autoDistributeFcuQueue();
      if (res && res.success) {
        showToast(`⚡ ${res.message}`);
        loadPanelData();
      } else {
        alert(res?.message || "Failed to auto-distribute Credit cases.");
      }
    } catch (err) {
      console.error("Auto-distribute Credit cases error:", err);
      alert("An error occurred during Credit auto-distribution.");
    } finally {
      setFcuDistributing(false);
    }
  };

  // Approve FCU Case Submit Handler (Forward to Credit Underwriting)
  const handleApproveFcuSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveFcuCaseM) return;
    setApproveFcuSubmitting(true);
    try {
      const ok = await staffService.updateFcuCase(approveFcuCaseM.workflowId, {
        stage: "SANCTION", caseStatus: "SENT_TO_SANCTION", remarks: "Credit Underwriting passed and forwarded to Sanction Team."
      });

      if (ok) {
        showToast(`✅ Credit Case ${approveFcuCaseM.appNumber} approved & forwarded to Sanction Team!`);
        setApproveFcuCaseM(null);
        loadPanelData();
      } else {
        alert("Failed to approve Credit case. Please try again.");
      }
    } catch (err) {
      console.error("Approve Credit error:", err);
      alert("An error occurred while approving Credit case.");
    } finally {
      setApproveFcuSubmitting(false);
    }
  };

  // Hold FCU Case Submit Handler
  const handleHoldFcuSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holdFcuCaseM) return;
    setHoldFcuSubmitting(true);
    try {
      const ok = await staffService.updateFcuCase(holdFcuCaseM.workflowId, {
        stage: "SANCTION", caseStatus: "SANCTION_HOLD", remarks: holdFcuReason || "Placed on Sanction Hold for document verification / appraisal"
      });

      if (ok) {
        showToast(`⏳ Case ${holdFcuCaseM.appNumber} placed on Sanction Hold!`);
        setHoldFcuCaseM(null);
        setHoldFcuReason("Additional KYC / Bank Statement verification required");
        loadPanelData();
      } else {
        alert("Failed to place case on hold. Please try again.");
      }
    } catch (err) {
      console.error("Hold Credit error:", err);
      alert("An error occurred while placing case on hold.");
    } finally {
      setHoldFcuSubmitting(false);
    }
  };

  // Manual Assign FCU Case Submit Handler
  const handleAssignFcuSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignFcuM) return;
    setAssignFcuSubmitting(true);
    try {
      const offIdNum = targetFcuOfficerId === "unassigned" || !targetFcuOfficerId ? null : Number(targetFcuOfficerId);
      const selectedOff = (fcuData?.roster || []).find((o: any) => String(o.dbId || o.id) === String(targetFcuOfficerId));
      const offName = selectedOff ? selectedOff.name : (targetFcuOfficerId === "unassigned" ? "Unassigned" : "Credit Underwriter");

      const ok = await staffService.updateFcuCase(assignFcuM.workflowId, {
        reviewedBy: offIdNum,
        remarks: assignFcuNotes ? `Assigned to ${offName} by Admin. Note: ${assignFcuNotes}` : `Assigned to ${offName} by Admin`
      });

      if (ok) {
        showToast(`✅ Credit Case ${assignFcuM.appNumber} assigned to ${offName}!`);
        setAssignFcuM(null);
        setTargetFcuOfficerId("");
        setAssignFcuNotes("");
        loadPanelData();
      } else {
        alert("Failed to assign Credit case. Please try again.");
      }
    } catch (err) {
      console.error("Assign Credit error:", err);
      alert("An error occurred while assigning Credit case.");
    } finally {
      setAssignFcuSubmitting(false);
    }
  };

  // Reject FCU Case Submit Handler
  const handleRejectFcuSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectFcuCaseM) return;
    setRejectFcuSubmitting(true);
    try {
      const ok = await staffService.updateFcuCase(rejectFcuCaseM.workflowId, {
        stage: "REJECTED",
        caseStatus: "CREDIT_REJECTED",
        rejectionReason: rejectFcuReason || "Credit Underwriting verification rejected."
      });

      if (ok) {
        showToast(`❌ Case ${rejectFcuCaseM.appNumber} rejected by Credit Underwriting!`);
        setRejectFcuCaseM(null);
        setRejectFcuReason("Fraud / Document verification failed");
        loadPanelData();
      } else {
        alert("Failed to reject Credit case. Please try again.");
      }
    } finally {
      setRejectFcuSubmitting(false);
    }
  };

  // Manual Assign Field Report Submit Handler
  const handleAssignFieldSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignFieldM) return;
    setAssignFieldSubmitting(true);
    try {
      const agIdNum = targetFieldAgentId === "unassigned" || !targetFieldAgentId ? null : Number(targetFieldAgentId);
      const selectedAg = (fieldData?.roster || []).find((a: any) => String(a.dbId || a.id) === String(targetFieldAgentId));
      const agName = selectedAg ? selectedAg.name : (targetFieldAgentId === "unassigned" ? "Unassigned" : "Field Agent");

      const ok = await staffService.updateFieldReport(assignFieldM.dbReportId || assignFieldM.reportId, {
        fieldUserId: agIdNum,
        remarks: assignFieldNotes ? `Assigned to ${agName} by Admin. Note: ${assignFieldNotes}` : `Assigned to ${agName} by Admin`
      });

      if (ok) {
        showToast(`✅ Field Verification ${assignFieldM.reportId} assigned to ${agName}!`);
        setAssignFieldM(null);
        setTargetFieldAgentId("");
        setAssignFieldNotes("");
        loadPanelData();
      } else {
        alert("Failed to assign Field report. Please try again.");
      }
    } catch (err) {
      console.error("Assign Field error:", err);
      alert("An error occurred while assigning Field report.");
    } finally {
      setAssignFieldSubmitting(false);
    }
  };

  // Reject Field Report Submit Handler
  const handleRejectFieldSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectFieldReportM) return;
    setRejectFieldSubmitting(true);
    try {
      const ok = await staffService.updateFieldReport(rejectFieldReportM.dbReportId, {
        outcome: "negative",
        rejectionReason: rejectFieldReason || "Field verification negative / rejected by Master Admin."
      });

      if (ok) {
        showToast(`❌ Field Report ${rejectFieldReportM.reportId} marked as Negative!`);
        setRejectFieldReportM(null);
        setRejectFieldReason("Address untraceable / Customer not residing at given address");
        loadPanelData();
      } else {
        alert("Failed to reject Field report. Please try again.");
      }
    } finally {
      setRejectFieldSubmitting(false);
    }
  };

  // Manual Assign Credit Case Submit Handler
  const handleAssignCreditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignCreditM) return;
    setAssignCreditSubmitting(true);
    try {
      const cmIdNum = targetCreditManagerId === "unassigned" || !targetCreditManagerId ? null : Number(targetCreditManagerId);
      const selectedCm = (creditData?.roster || []).find((c: any) => String(c.dbId || c.id) === String(targetCreditManagerId));
      const cmName = selectedCm ? selectedCm.name : (targetCreditManagerId === "unassigned" ? "Unassigned" : "Underwriter");

      const ok = await staffService.updateCreditCase(assignCreditM.workflowId, {
        creditManagerId: cmIdNum,
        remarks: assignCreditNotes ? `Assigned to ${cmName} by Admin. Note: ${assignCreditNotes}` : `Assigned to ${cmName} by Admin`
      });

      if (ok) {
        showToast(`✅ Credit Case ${assignCreditM.appNumber} assigned to ${cmName}!`);
        setAssignCreditM(null);
        setTargetCreditManagerId("");
        setAssignCreditNotes("");
        loadPanelData();
      } else {
        alert("Failed to assign Credit case. Please try again.");
      }
    } catch (err) {
      console.error("Assign Credit error:", err);
      alert("An error occurred while assigning Credit case.");
    } finally {
      setAssignCreditSubmitting(false);
    }
  };

  // Reject Credit Case Submit Handler
  const handleRejectCreditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectCreditCaseM) return;
    setRejectCreditSubmitting(true);
    try {
      const ok = await staffService.updateCreditCase(rejectCreditCaseM.workflowId, {
        stage: "REJECTED",
        caseStatus: "REJECTED",
        rejectionReason: rejectCreditReason || "Credit Underwriting decline / High default risk."
      });

      if (ok) {
        showToast(`❌ Credit Case ${rejectCreditCaseM.appNumber} marked as REJECTED!`);
        setRejectCreditCaseM(null);
        setRejectCreditReason("Credit Underwriting decline / High default risk");
        loadPanelData();
      } else {
        alert("Failed to reject Credit case. Please try again.");
      }
    } finally {
      setRejectCreditSubmitting(false);
    }
  };

  // Direct Send Sanction Handler (dispatches sanction email with APK download link)
  const handleSendSanction = async (item: any) => {
    if (!item) return;
    const wfId = item.workflowId || item.id || item.leadId;
    if (!confirm(`⚡ Send Sanction Letter for Application #${item.appNumber || item.leadNumber || wfId}?\n\nThis will:\n1. Update case status to SANCTION_SENT\n2. Dispatch official sanction email to borrower with the APK download link (https://friendlysalary.site/admin/friendly_salary.apk)\n3. Unlock borrower in-app sanction verification via Email OTP.`)) {
      return;
    }

    setSendingSanctionId(wfId);
    try {
      const res = await staffService.sendSanctionDirect(wfId);
      if (res && res.success) {
        showToast(`⚡ Sanction sent successfully! Email dispatched with APK download link to ${item.name || 'borrower'}.`);
        loadPanelData();
      } else {
        alert(res?.message || "Failed to send sanction letter.");
      }
    } catch (err: any) {
      console.error("Send sanction error:", err);
      alert(err?.response?.data?.message || err?.message || "An error occurred while sending sanction.");
    } finally {
      setSendingSanctionId(null);
    }
  };

  // Inspect Lead -> Direct Navigate to Customer 360 Profile
  const handleInspectTelecallerLead = (lead: any) => {
    navigate(`/customers?search=${encodeURIComponent(lead.mobile || lead.name || lead.leadNumber || lead.userId)}&from=telecaller`);
  };

  const handleInspectFcuCase = (item: any) => {
    navigate(`/customers?search=${encodeURIComponent(item.mobile || item.name || item.leadNumber || item.userId)}&from=credit`);
  };

  const handleInspectFieldReport = (item: any) => {
    navigate(`/customers?search=${encodeURIComponent(item.mobile || item.name || item.leadNumber || item.userId)}&from=field`);
  };

  const handleInspectCreditCase = (item: any) => {
    navigate(`/customers?search=${encodeURIComponent(item.mobile || item.name || item.leadNumber || item.userId)}&from=credit`);
  };

  const handleInspectCollectionCase = (item: any) => {
    navigate(`/customers?search=${encodeURIComponent(item.mobile || item.customerName || item.loanNumber || item.userId || item.leadId)}&from=collection`);
  };

  const handleAutoDistributeCollectionCases = async () => {
    setCollectionDistributing(true);
    try {
      const res = await staffService.autoDistributeCollectionQueue();
      if (res && res.success) {
        showToast(`⚡ ${res.message}`);
        await loadPanelData();
      } else {
        showToast(`⚠️ ${res?.message || 'Failed to auto-distribute cases'}`);
      }
    } catch (e: any) {
      showToast(`❌ Error: ${e.message}`);
    } finally {
      setCollectionDistributing(false);
    }
  };

  const handleRecordCollectionActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionCaseM) return;
    setActionSubmitting(true);
    try {
      const payload: any = {
        actionType,
        remarks: actionRemarks,
        adminName: 'Super Admin'
      };
      if (actionType === 'RECORD_PAYMENT') {
        payload.amount = parseFloat(actionAmount) || 0;
        payload.paymentMode = actionPaymentMode;
        payload.referenceId = actionReferenceId;
      } else if (actionType === 'PROMISE_TO_PAY') {
        payload.promiseDate = actionPromiseDate;
        payload.amount = parseFloat(actionAmount) || undefined;
      } else if (actionType === 'FOLLOW_UP_CALL') {
        payload.nextFollowUpDate = actionNextFollowUpDate;
      } else if (actionType === 'WAIVEOFF_RECORDED') {
        payload.amount = parseFloat(actionAmount) || 0;
      }

      const res = await staffService.recordCollectionAction(actionCaseM.dbId || actionCaseM.id, payload);
      if (res.success) {
        showToast(`✅ Collection action recorded for ${actionCaseM.customerName || actionCaseM.loanNumber}`);
        setActionCaseM(null);
        setActionAmount('');
        setActionRemarks('');
        setActionReferenceId('');
        setActionPromiseDate('');
        setActionNextFollowUpDate('');
        await loadPanelData();
      } else {
        showToast(`❌ ${res.message || 'Failed to record collection action'}`);
      }
    } catch (err: any) {
      showToast(`❌ Error: ${err.message}`);
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleReassignCollectionCaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignColM || !targetColOfficerId) return;
    setReassignColSubmitting(true);
    try {
      const res = await staffService.reassignCollectionCase(reassignColM.dbId || reassignColM.id, targetColOfficerId, reassignColNotes);
      if (res.success) {
        showToast(`✅ Case ${reassignColM.loanNumber || reassignColM.id} reassigned successfully.`);
        setReassignColM(null);
        setTargetColOfficerId('');
        setReassignColNotes('');
        await loadPanelData();
      } else {
        showToast(`❌ ${res.message || 'Failed to reassign case'}`);
      }
    } catch (err: any) {
      showToast(`❌ Error: ${err.message}`);
    } finally {
      setReassignColSubmitting(false);
    }
  };

  // Accounts Auto-Distribution Handler
  const handleAutoDistributeAccountantCases = async () => {
    if (distributing) return;
    const unassignedCount = accountantData?.queue ? accountantData.queue.filter((q: any) => !q.officerId || q.officerName === "Unassigned").length : 0;
    if (unassignedCount === 0) {
      showToast("ℹ️ All accounts cases in awaiting are already assigned!");
      return;
    }

    const onlineOfficers = (accountantData?.roster || []).filter(
      (m: any) => m.isOnline || m.status === "Active"
    );

    if (onlineOfficers.length === 0) {
      if (!confirm(`⚠️ Attention: All Accounts Officers are currently OFFLINE.\n\nAuto-distribution will assign cases across all active accounts staff.\n\nProceed?`)) {
        return;
      }
    } else {
      if (!confirm(`⚡ Auto-distribute ${unassignedCount} unassigned accounts case(s) across Accounts Officers?`)) {
        return;
      }
    }

    setDistributing(true);
    try {
      const res = await staffService.autoDistributeAccountantQueue();
      if (res && res.success) {
        showToast(`🎉 ${res.message || `Successfully distributed ${res.distributedCount} accounts cases!`}`);
        await loadPanelData();
      } else {
        showToast(`⚠️ ${res?.message || "Failed to auto-distribute cases."}`);
      }
    } catch (e: any) {
      showToast(`❌ Error: ${e.message}`);
    } finally {
      setDistributing(false);
    }
  };

  // Accounts Manual Officer Reassignment Handler
  const handleAssignAccountantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignAccountantM) return;
    setAssignAccountantSubmitting(true);
    try {
      const offIdNum = targetAccountantOfficerId === "unassigned" || !targetAccountantOfficerId ? null : Number(targetAccountantOfficerId);
      const selectedOff = (accountantData?.roster || []).find((c: any) => String(c.dbId || c.id) === String(targetAccountantOfficerId));
      const offName = selectedOff ? selectedOff.name : (targetAccountantOfficerId === "unassigned" ? "Unassigned" : targetAccountantOfficerId);

      const ok = await staffService.updateAccountantCase(
        assignAccountantM.workflowId || assignAccountantM.dbId || assignAccountantM.id,
        {
          officerId: offIdNum,
          remarks: assignAccountantNotes || `Reassigned to Accounts Officer ${offName}`
        }
      );

      if (ok) {
        showToast(`✅ Successfully assigned case #${assignAccountantM.leadNumber || assignAccountantM.id} to ${offName}`);
        setAssignAccountantM(null);
        setTargetAccountantOfficerId("");
        setAssignAccountantNotes("");
        await loadPanelData();
      } else {
        showToast(`❌ Failed to reassign case #${assignAccountantM.leadNumber || assignAccountantM.id}`);
      }
    } catch (e: any) {
      showToast(`❌ Error: ${e.message}`);
    } finally {
      setAssignAccountantSubmitting(false);
    }
  };

  // Accounts Disbursal Execution Handler
  const handleDisburseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disburseModalLead) return;
    if (!disburseUtr.trim()) {
      alert("Please enter the Bank UTR / Transaction Reference Number.");
      return;
    }
    setDisburseSubmitting(true);
    try {
      const ok = await staffService.executeDisbursalDirect(
        disburseModalLead.workflowId || disburseModalLead.dbId || disburseModalLead.id,
        {
          bankUtr: disburseUtr.trim(),
          paymentMode: disbursePaymentMode,
          remarks: disburseRemarks.trim() || `Disbursed via ${disbursePaymentMode}. UTR: ${disburseUtr.trim()}`
        }
      );

      if (ok) {
        showToast(`💸 Loan #${disburseModalLead.leadNumber || disburseModalLead.id} marked as Disbursed! UTR: ${disburseUtr.trim()}`);
        setDisburseModalLead(null);
        setDisburseUtr("");
        setDisbursePaymentMode("NEFT");
        setDisburseRemarks("");
        await loadPanelData();
      } else {
        showToast(`❌ Failed to record disbursal for lead #${disburseModalLead.leadNumber || disburseModalLead.id}`);
      }
    } catch (e: any) {
      showToast(`❌ Error: ${e.message}`);
    } finally {
      setDisburseSubmitting(false);
    }
  };

  // Accounts Decline / Reject Case Handler
  const handleRejectAccountantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectAccountantM) return;
    setRejectAccountantSubmitting(true);
    try {
      const ok = await staffService.updateAccountantCase(
        rejectAccountantM.workflowId || rejectAccountantM.dbId || rejectAccountantM.id,
        {
          caseStatus: "REJECTED",
          stage: "REJECTED",
          rejectionReason: rejectAccountantReason
        }
      );

      if (ok) {
        showToast(`⛔ Case #${rejectAccountantM.leadNumber || rejectAccountantM.id} rejected.`);
        setRejectAccountantM(null);
        setRejectAccountantReason("Accounts verification decline / Bank or Penny drop mismatch");
        await loadPanelData();
      } else {
        showToast(`❌ Failed to reject case #${rejectAccountantM.leadNumber || rejectAccountantM.id}`);
      }
    } catch (e: any) {
      showToast(`❌ Error: ${e.message}`);
    } finally {
      setRejectAccountantSubmitting(false);
    }
  };

  const getDynamicKpis = (): { label: string; value: string; sub?: string; badge?: string; color?: string; alert?: boolean }[] => {
    const kp = dashData?.kpis;

    if (panelKey === "telecaller") {
      const allQ = tcData?.queue || [];
      const q = allQ.filter((x: any) => {
        const matchesDate = isDateFiltered
          ? isItemDateInRange(getLeadActivityDate(x), panelStartDate, panelEndDate)
          : true;
        const matchesBranch = matchesPanelBranch(x);
        return matchesDate && matchesBranch;
      });

      // Dynamic pool matching the currently selected caller (or all callers)
      const activePool = callerFilter === "all"
        ? q
        : callerFilter === "unassigned"
          ? q.filter((x: any) => !x.telecallerId || x.telecallerName === "Unassigned")
          : q.filter((x: any) => String(x.telecallerId) === String(callerFilter) || (x.telecallerName && x.telecallerName.toLowerCase() === callerFilter.toLowerCase()));

      const selectedCallerObj = callerFilter !== "all" && callerFilter !== "unassigned"
        ? tcData?.roster?.find((r: any) => String(r.dbId) === String(callerFilter))
        : null;

      const callerRoster = (tcData?.roster || []).filter((r: any) => matchesPanelBranch(r));
      const rosterSummary = callerRoster.length > 0
        ? `Live pool across ${callerRoster.length} active telecallers`
        : 'Live Calling Queue';

      const pfx = selectedCallerObj ? `${selectedCallerObj.name}: ` : (callerFilter === "unassigned" ? "Unassigned: " : "");

      const freshCount = activePool.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
        return !s || s === 'NEW_LEAD' || s === 'FRESH_LEAD' || s === 'PENDING' || s === 'TELECALLER_PENDING' || s === 'NEW' || s === 'UNASSIGNED';
      }).length;

      const inProgressCount = activePool.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
        return s.includes('PROGRESS') || s.includes('CONNECT') || s.includes('CALLING') || s === 'INTERESTED';
      }).length;

      const followUpCount = activePool.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
        return s.includes('FOLLOW') || s.includes('CALL_BACK') || s.includes('CALLBACK') || s.includes('BUSY') || s.includes('RINGING');
      }).length;

      const docsPendingCount = activePool.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
        return s.includes('DOC') || s === 'DOCUMENTS_PENDING' || s === 'DOCUMENTS_UPLOADED' || s === 'DOC_PENDING';
      }).length;

      const sentToCreditCount = activePool.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
        return (s.includes('CREDIT') || s === 'SENT_TO_CREDIT' || s === 'TELECALLER_COMPLETED' || s === 'SANCTION' || s.includes('DISBURS') || s.includes('FCU') || s === 'QUALIFIED_TO_FCU' || s === 'SENT_TO_FCU') && !s.includes('REJECT');
      }).length;

      const rejectedCount = activePool.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
        return s.includes('REJECT') || s.includes('NOT_INTERESTED') || s.includes('DECLINE') || s.includes('FRAUD') || s.includes('WRONG_NUMBER') || s.includes('NOT_REACHABLE') || s.includes('BLACKLIST');
      }).length;

      return [
        {
          label: `${pfx}Total Calling Leads`,
          value: String(activePool.length),
          sub: callerFilter === "all" ? rosterSummary : `Assigned to ${selectedCallerObj?.name || 'Caller'}`,
          badge: "TOTAL LEADS",
          color: "#0d9488"
        },
        {
          label: `${pfx}Fresh Applications`,
          value: String(freshCount),
          sub: "Awaiting initial telecall",
          badge: "FRESH / PENDING",
          color: "#2563EB"
        },
        {
          label: `${pfx}Calling In Progress`,
          value: String(inProgressCount),
          sub: "Active customer discussion",
          badge: "IN PROGRESS",
          color: "#7C3AED"
        },
        {
          label: `${pfx}Follow-up Required`,
          value: String(followUpCount),
          sub: "Customer requested callback",
          badge: "FOLLOW-UP",
          color: "#D97706"
        },
        {
          label: `${pfx}Documents Pending`,
          value: String(docsPendingCount),
          sub: "KYC / Salary slip awaited",
          badge: "DOCS PENDING",
          color: "#EA580C"
        },
        {
          label: `${pfx}Forwarded to Credit`,
          value: String(sentToCreditCount),
          sub: "Sent for sanction approval",
          badge: "SENT TO CREDIT",
          color: "#0D9488"
        },
        {
          label: `${pfx}Rejected / Dropped`,
          value: String(rejectedCount),
          sub: "Not interested / Ineligible",
          badge: "REJECTED",
          color: "#DC2626",
          alert: rejectedCount > 0
        },
        {
          label: `${pfx}Active Telecallers`,
          value: `${callerRoster.length} Agents`,
          sub: `${callerRoster.filter((r: any) => r.isOnline || r.currentStatus === 'ONLINE').length} Online right now`,
          badge: "CALLING TEAM",
          color: "#10B981"
        },
      ];
    } else if (panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") {
      const allQ = fcuData?.queue || [];

      const fcuOfficerPool = allQ.filter((item: any) => {
        const matchesOfficer = fcuOfficerFilter === "all" ? true :
          fcuOfficerFilter === "unassigned" ? (!item.officerId && (!item.reviewedBy || item.officerName === "Unassigned")) :
            (String(item.officerId) === String(fcuOfficerFilter) ||
              String(item.reviewedBy) === String(fcuOfficerFilter) ||
              (item.officerName && item.officerName.toLowerCase() === fcuOfficerFilter.toLowerCase()) ||
              (item.reviewedBy && item.reviewedBy.toLowerCase().includes(fcuOfficerFilter.toLowerCase())));
        const matchesBranch = matchesPanelBranch(item);
        return matchesOfficer && matchesBranch;
      });

      const q = isDateFiltered
        ? fcuOfficerPool.filter((x: any) => isItemDateInRange(getLeadActivityDate(x), panelStartDate, panelEndDate))
        : fcuOfficerPool;

      const totalFcuUsers = q.length;

      const sentToFcuCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return s === 'SENT_TO_CREDIT' || s === 'CREDIT_PENDING' || s === 'SENT_TO_FCU' || s === 'FCU_PENDING' || s === 'NEW_LEAD' || s === 'PENDING';
      }).length;

      const inProgressCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return s === 'CREDIT_IN_PROGRESS' || s === 'FCU_IN_PROGRESS' || s === 'UNDERWRITING';
      }).length;

      const holdCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return s === 'SANCTION_HOLD' || s === 'CREDIT_HOLD' || s === 'FCU_HOLD' || s.includes('HOLD');
      }).length;

      const fieldInvestigationCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return s === 'FIELD_VERIFICATION' || s === 'FIELD_WAIVE' || s === 'FCU_FIELD_VERIFICATION' || s === 'FCU_FIELD_WAIVE' || s.includes('FIELD');
      }).length;

      const approvedCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return s === 'SENT_TO_SANCTION' || s === 'FCU_APPROVED' || s === 'SENT_TO_CREDIT_BY_FCU' || s === 'CREDIT_APPROVED' || s === 'APPROVED';
      }).length;

      const rejectedCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return s === 'CREDIT_REJECTED' || s === 'FCU_REJECTED' || s.includes('REJECT');
      }).length;

      return [
        {
          label: "Total Leads in Credit Underwriting",
          value: String(totalFcuUsers),
          sub: `${sentToFcuCount} Fresh · ${inProgressCount} In Progress`,
          badge: "CREDIT DESK",
          color: "#0F766E"
        },
        {
          label: "Credit In Progress",
          value: String(inProgressCount),
          sub: "Under active KYC & income checks",
          badge: "IN PROGRESS",
          color: "#2563EB"
        },
        {
          label: "Credit Hold",
          value: String(holdCount),
          sub: "Awaiting customer docs / clarity",
          badge: "ON HOLD",
          color: "#D97706",
          alert: holdCount > 0
        },
        {
          label: "Sent to Sanction Desk",
          value: String(approvedCount),
          sub: "Credit verified & sent to Sanction",
          badge: "APPROVED",
          color: "#059669"
        },
        {
          label: "Credit Rejected",
          value: String(rejectedCount),
          sub: "Declined due to fake docs / criteria",
          badge: "REJECTED",
          color: "#DC2626",
          alert: rejectedCount > 0
        }
      ];
    } else if (panelKey === "field") {
      const allQ = fieldData?.queue || [];
      const sum = fieldData?.summary || {};
      const q = allQ.filter((x: any) => {
        const matchesDate = isDateFiltered
          ? isItemDateInRange(getLeadActivityDate(x), panelStartDate, panelEndDate)
          : true;
        const matchesBranch = matchesPanelBranch(x);
        return matchesDate && matchesBranch;
      });
      const activeFieldStaff = (fieldData?.roster || []).filter((r: any) => matchesPanelBranch(r)).length;
      const totalReports = (isDateFiltered || isBranchFiltered) ? q.length : (sum.totalReports ?? q.length);
      const positiveReports = q.filter((x: any) => x.outcome === "POSITIVE").length;
      const pendingReports = q.filter((x: any) => x.outcome !== "POSITIVE" && x.outcome !== "NEGATIVE").length;

      return [
        {
          label: "Total Field Reports",
          value: String(totalReports),
          sub: "Home & office address checks",
          badge: "TOTAL",
          color: "#F59E0B"
        },
        {
          label: "Positive Verified",
          value: String(positiveReports),
          sub: "Address & ID verified successfully",
          badge: "POSITIVE",
          color: "#059669"
        },
        {
          label: "Pending Field Visits",
          value: String(pendingReports),
          sub: "Pending address visits",
          badge: "PENDING",
          color: "#D97706"
        },
        {
          label: "Field Staff on Duty",
          value: String(activeFieldStaff),
          sub: "Active field verification agents",
          badge: "AGENTS",
          color: "#0d9488"
        },
      ];
    } else if (panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") {
      const allQ = creditData?.queue || [];
      const q = allQ.filter((x: any) => {
        const matchesDate = isDateFiltered
          ? isItemDateInRange(getLeadActivityDate(x), panelStartDate, panelEndDate)
          : true;
        const matchesBranch = matchesPanelBranch(x);
        return matchesDate && matchesBranch;
      });
      const totalCreditUsers = q.length;

      const sentToCreditCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return s === 'SENT_TO_SANCTION' || s === 'SENT_TO_CREDIT' || s === 'SENT_TO_CREDIT_BY_FCU' || s === 'SANCTION_PENDING' || s === 'CREDIT_PENDING' || s === 'CREDIT_REVIEW';
      }).length;

      const onHoldCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return s.includes('HOLD') || s.includes('FCU_BY_CREDIT');
      }).length;

      const camCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return s.includes('CAM');
      }).length;

      const sanctionCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return (['SANCTION_SENT', 'SANCTION_PENDING', 'SANCTION_ACCEPTED', 'SANCTION_APPROVED'].includes(s) || s.includes('AGREEMENT')) && !s.includes('REJECT');
      }).length;

      const enachCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return (s.includes('ENACH') || s.includes('VIDEO_KYC')) && !s.includes('REJECT');
      }).length;

      const disbursedCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return (s.includes('DISBURS') || s.includes('ACCOUNT')) && !s.includes('REJECT');
      }).length;

      const rejectedCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return s.includes('REJECT');
      }).length;

      return [
        {
          label: "Total Cases in Sanction",
          value: String(totalCreditUsers),
          sub: `${sentToCreditCount} Fresh · ${onHoldCount} On Hold · ${camCount} In CAM`,
          badge: "SANCTION DESK",
          color: "#042F2E"
        },
        {
          label: "CAM & Appraisal Memo",
          value: String(camCount),
          sub: "CAM sheet prepared & salary verified",
          badge: "CAM",
          color: "#7C3AED"
        },
        {
          label: "Sanctions & Agreements",
          value: String(sanctionCount),
          sub: "Sanction letter & loan agreements",
          badge: "SANCTION",
          color: "#2563EB"
        },
        {
          label: "eNACH & Video KYC",
          value: String(enachCount),
          sub: "Auto-debit & digital verification",
          badge: "eNACH / KYC",
          color: "#0D9488"
        },
        {
          label: "Disbursed / Handover",
          value: String(disbursedCount),
          sub: "Forwarded to Accounts for payout",
          badge: "DISBURSED",
          color: "#059669"
        },
        {
          label: "Sanction Rejected",
          value: String(rejectedCount),
          sub: "Declined high risk applications",
          badge: "DECLINED",
          color: "#DC2626"
        }
      ];
    } else if (panelKey === "disbursement" || panelKey === "accountant" || panelKey === "accounts") {
      const allQ = accountantData?.queue || [];
      const q = allQ.filter((x: any) => {
        const matchesDate = isDateFiltered
          ? isItemDateInRange(getLeadActivityDate(x), panelStartDate, panelEndDate)
          : true;
        const matchesBranch = matchesPanelBranch(x);
        return matchesDate && matchesBranch;
      });
      const totalAccountsLeads = q.length;

      const readyToDisburseCases = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return s === 'READY_FOR_DISBURSEMENT' || s === 'DISBURSEMENT_PENDING' || s === 'ENACH_ACTIVE';
      });
      const readyToDisburseAmount = readyToDisburseCases.reduce((sum, c) => sum + Number(c.netDisbursedAmount || c.loanAmount || 0), 0);

      const disbursedCases = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return s === 'DISBURSED' || s === 'FUNDS_TRANSFERRED' || s === 'COMPLETED' || s === 'CLOSED';
      });
      const disbursedAmount = disbursedCases.reduce((sum, c) => sum + Number(c.netDisbursedAmount || c.loanAmount || 0), 0);

      const enachPendingCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        const es = String(x.enachStatus || '').toUpperCase();
        return s === 'ENACH_PENDING' || s === 'ENACH_SENT' || es === 'PENDING';
      }).length;

      const bankVerifiedCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        const bvs = String(x.bankVerificationStatus || '').toUpperCase();
        return s === 'BANK_VERIFIED' || bvs === 'SUCCESS' || bvs === 'VERIFIED';
      }).length;

      const onHoldCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return s.includes('HOLD');
      }).length;

      const rejectedCount = q.filter((x: any) => {
        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase();
        return s.includes('REJECT');
      }).length;

      return [
        {
          label: "Total Accounts Leads",
          value: String(totalAccountsLeads),
          sub: `${readyToDisburseCases.length} Ready · ${disbursedCases.length} Disbursed`,
          badge: "ACCOUNTS",
          color: "#0f766e"
        },
        {
          label: "Ready for Payout",
          value: String(readyToDisburseCases.length),
          sub: `₹${readyToDisburseAmount.toLocaleString('en-IN')} ready for transfer`,
          badge: "READY",
          color: "#2563EB"
        },
        {
          label: "Total Disbursed",
          value: `₹${disbursedAmount.toLocaleString('en-IN')}`,
          sub: `${disbursedCases.length} payouts settled & active`,
          badge: "PAID",
          color: "#059669"
        },
        {
          label: "Bank Verified",
          value: String(bankVerifiedCount),
          sub: "Penny drop / Pennyless verified",
          badge: "VERIFIED",
          color: "#0D9488"
        },
        {
          label: "eNACH Pending",
          value: String(enachPendingCount),
          sub: "Auto-debit setup in progress",
          badge: "eNACH",
          color: "#D97706"
        },
        {
          label: "Accounts On Hold",
          value: String(onHoldCount),
          sub: "Bank mismatch or pending review",
          badge: "HOLD",
          color: "#F59E0B"
        },
        {
          label: "Accounts Declined",
          value: String(rejectedCount),
          sub: "Declined payout requests",
          badge: "DECLINED",
          color: "#DC2626",
          alert: rejectedCount > 0
        }
      ];
    } else if (panelKey === "collection" || panelKey === "recovery" || panelKey === "collection_manager") {
      const colSum = collectionData?.summary;
      const allQ = collectionData?.queue || [];
      const isFiltered = isDateFiltered || collectionOfficerFilter !== "all" || isBranchFiltered;

      const q = allQ.filter((item: any) => {
        const matchesOfficer = collectionOfficerFilter === "all" ? true :
          collectionOfficerFilter === "unassigned" ? (!item.assignedOfficer || item.assignedOfficer === "Unassigned") :
            (String(item.assignedOfficer).toLowerCase() === collectionOfficerFilter.toLowerCase());
        const matchesDate = isCollectionItemDateInRange(item, panelStartDate, panelEndDate);
        const matchesBranch = matchesPanelBranch(item);
        return matchesOfficer && matchesDate && matchesBranch;
      });

      const overdueCases = q.filter((x: any) => Number(x.daysOverdue) > 0 && Number(x.balanceDue) > 0);
      const overdueCount = isFiltered ? overdueCases.length : (colSum?.overdueAccountsCount ?? overdueCases.length);
      const totalOverdue = isFiltered ? overdueCases.reduce((sum: number, x: any) => sum + Number(x.balanceDue || 0), 0) : (colSum?.totalOverdue ?? 0);
      const totalCollected = isFiltered ? q.reduce((sum: number, x: any) => sum + Number(x.amountReceived || 0), 0) : (colSum?.totalCollected ?? 0);
      const npaCases = q.filter((x: any) => (Number(x.daysOverdue) > 90 || x.status === "NPA") && Number(x.balanceDue) > 0);
      const npaCount = isFiltered ? npaCases.length : (colSum?.npaAccountsCount ?? npaCases.length);

      const b1 = q.filter((x: any) => x.dpdBucket === "BUCKET_1" || (Number(x.daysOverdue) >= 1 && Number(x.daysOverdue) <= 30)).length;
      const b2 = q.filter((x: any) => x.dpdBucket === "BUCKET_2" || (Number(x.daysOverdue) >= 31 && Number(x.daysOverdue) <= 60)).length;
      const b3 = q.filter((x: any) => x.dpdBucket === "BUCKET_3" || (Number(x.daysOverdue) >= 61 && Number(x.daysOverdue) <= 90)).length;

      return [
        { label: "Late / Unpaid EMI Customers", value: String(overdueCount), alert: overdueCount > 0, sub: `${b1} B1 · ${b2} B2 · ${b3} B3 Overdue`, badge: "OVERDUE", color: "#EF4444" },
        { label: "Total Overdue EMI Amount", value: totalOverdue ? fmt(totalOverdue) : "₹0", sub: "Unpaid EMI money to recover", badge: "DUE", color: "#DC2626" },
        { label: "Total Money Collected", value: totalCollected ? fmt(totalCollected) : "₹0", sub: "Total EMI payments received", badge: "COLLECTED", color: "#059669" },
        { label: "90+ Days Late Loans (NPA)", value: String(npaCount), sub: "High risk loans (over 90 days late)", badge: "NPA", color: "#7C3AED" },
      ];
    } else if (panelKey === "dsa") {
      return [
        { label: "Partner (DSA) Leads", value: String(kp?.dsaLeads || 0), sub: "Leads submitted by DSA partners", badge: "LEADS", color: "#F59E0B" },
        { label: "Active DSA Partners", value: String(members.length || 0), sub: "Registered agent partners", badge: "PARTNERS", color: "#0d9488" },
        { label: "Total Customers", value: String(kp?.totalCustomers || 0), sub: "Converted borrowers", badge: "CUSTOMERS", color: "#10B981" },
      ];
    }

    return (meta as any).kpis || [];
  };

  // Active caller pool for Telecaller queue (matching selected caller filter and branch)
  const tcCallerPool = (tcData?.queue || []).filter((item: any) => {
    const matchesCaller = callerFilter === "all" ? true :
      callerFilter === "unassigned" ? (!item.telecallerId || item.telecallerName === "Unassigned") :
        (String(item.telecallerId) === String(callerFilter) ||
          (item.telecallerName && item.telecallerName.toLowerCase() === callerFilter.toLowerCase()));
    const matchesBranch = matchesPanelBranch(item);
    return matchesCaller && matchesBranch;
  });

  // Filtered Telecaller Queue
  const filteredTcQueue = tcCallerPool.filter((item: any) => {
    const s = String(item.rawStatus || item.stage || item.status || '').toUpperCase().trim();
    const matchesStage = stageFilter === "all" ? true :
      stageFilter === "fresh" ? (!s || s === "NEW_LEAD" || s === "FRESH_LEAD" || s === "PENDING" || s === "UNASSIGNED" || s === "TELECALLER_PENDING" || s === "NEW") :
        stageFilter === "inprogress" ? (s.includes("PROGRESS") || s.includes("CONNECT") || s.includes("CALLING") || s === "INTERESTED") :
          stageFilter === "followup" ? (s.includes("FOLLOW") || s.includes("CALL_BACK") || s.includes("CALLBACK") || s.includes("BUSY") || s.includes("RINGING")) :
            stageFilter === "docspending" ? (s.includes("DOC") || s === "DOCUMENTS_PENDING" || s === "DOCUMENTS_UPLOADED" || s === "DOC_PENDING") :
              stageFilter === "senttofcu" || stageFilter === "fcu" ? ((s.includes("FCU") || s === "QUALIFIED_TO_FCU" || s === "SENT_TO_FCU") && !s.includes("REJECT")) :
                stageFilter === "senttocredit" || stageFilter === "credit" ? ((s.includes("CREDIT") || s === "SENT_TO_CREDIT" || s === "TELECALLER_COMPLETED" || s === "SANCTION" || s.includes("DISBURS")) && !s.includes("REJECT")) :
                  stageFilter === "disbursed" ? (s.includes("DISBURS") || s.includes("COMPLET") || s.includes("ACCOUNT")) :
                    stageFilter === "rejected" ? (s.includes("REJECT") || s.includes("NOT_INTERESTED") || s.includes("DECLINE") || s.includes("FRAUD") || s.includes("WRONG_NUMBER") || s.includes("NOT_REACHABLE") || s.includes("BLACKLIST")) :
                      s === stageFilter.toUpperCase();

    const qLower = searchLeadQuery.trim().toLowerCase();
    const matchesSearch = !qLower ? true :
      (item.name && item.name.toLowerCase().includes(qLower)) ||
      (item.mobile && String(item.mobile).includes(qLower)) ||
      (item.leadNumber && item.leadNumber.toLowerCase().includes(qLower)) ||
      (item.appNumber && item.appNumber.toLowerCase().includes(qLower)) ||
      (item.city && item.city.toLowerCase().includes(qLower)) ||
      (item.employer && item.employer.toLowerCase().includes(qLower)) ||
      (item.pan && item.pan.toLowerCase().includes(qLower));

    const matchesDate = isItemDateInRange(getLeadActivityDate(item), panelStartDate, panelEndDate);
    const matchesBranch = matchesPanelBranch(item);

    return matchesStage && matchesSearch && matchesDate && matchesBranch;
  });

  // Telecaller Queue 20-per-page Pagination
  const TC_PAGE_SIZE = 20;
  const [tcPage, setTcPage] = useState<number>(1);

  useEffect(() => {
    setTcPage(1);
  }, [callerFilter, stageFilter, searchLeadQuery, panelStartDate, panelEndDate, panelBranchFilter]);

  const totalTcPages = Math.max(1, Math.ceil(filteredTcQueue.length / TC_PAGE_SIZE));
  const safeTcPage = Math.min(tcPage, totalTcPages);
  const paginatedTcQueue = filteredTcQueue.slice((safeTcPage - 1) * TC_PAGE_SIZE, safeTcPage * TC_PAGE_SIZE);
  const tcStartIndex = filteredTcQueue.length === 0 ? 0 : (safeTcPage - 1) * TC_PAGE_SIZE + 1;
  const tcEndIndex = Math.min(safeTcPage * TC_PAGE_SIZE, filteredTcQueue.length);

  // Active FCU Pool (matching selected officer filter, active Date filter in IST, and branch)
  const fcuPool = (fcuData?.queue || []).filter((item: any) => {
    const matchesOfficer = fcuOfficerFilter === "all" ? true :
      fcuOfficerFilter === "unassigned" ? (!item.officerId && (!item.reviewedBy || item.officerName === "Unassigned")) :
        (String(item.officerId) === String(fcuOfficerFilter) ||
          String(item.reviewedBy) === String(fcuOfficerFilter) ||
          (item.officerName && item.officerName.toLowerCase() === fcuOfficerFilter.toLowerCase()) ||
          (item.reviewedBy && item.reviewedBy.toLowerCase().includes(fcuOfficerFilter.toLowerCase())));

    const matchesDate = isItemDateInRange(getLeadActivityDate(item), panelStartDate, panelEndDate);
    const matchesBranch = matchesPanelBranch(item);

    return matchesOfficer && matchesDate && matchesBranch;
  });

  // Filtered FCU Queue
  const filteredFcuQueue = fcuPool.filter((item: any) => {
    let matchesStage = true;
    const rawSt = String(item.rawStatus || item.stage || item.status || '').toUpperCase().trim();

    if (fcuStageFilter === "all") {
      matchesStage = true;
    } else {
      const targetFilter = fcuStageFilter.toUpperCase().trim();
      if (rawSt === targetFilter) {
        matchesStage = true;
      } else if (targetFilter === 'SENT_TO_SANCTION' && (rawSt === 'FCU_APPROVED' || rawSt === 'SENT_TO_CREDIT_BY_FCU')) {
        matchesStage = true;
      } else if (targetFilter === 'SANCTION_HOLD' && rawSt === 'FCU_HOLD') {
        matchesStage = true;
      } else if (targetFilter === 'SENT_TO_CREDIT' && (rawSt === 'SENT_TO_FCU' || rawSt === 'NEW_LEAD')) {
        matchesStage = true;
      } else if (targetFilter === 'CREDIT_REJECTED' && rawSt === 'FCU_REJECTED') {
        matchesStage = true;
      } else {
        matchesStage = false;
      }
    }

    const qLower = fcuSearchQuery.trim().toLowerCase();
    const matchesSearch = !qLower ? true :
      (item.name && item.name.toLowerCase().includes(qLower)) ||
      (item.mobile && String(item.mobile).includes(qLower)) ||
      (item.appNumber && item.appNumber.toLowerCase().includes(qLower)) ||
      (item.leadNumber && item.leadNumber.toLowerCase().includes(qLower)) ||
      (item.city && item.city.toLowerCase().includes(qLower)) ||
      (item.employer && item.employer.toLowerCase().includes(qLower)) ||
      (item.pan && item.pan.toLowerCase().includes(qLower)) ||
      (item.officerName && item.officerName.toLowerCase().includes(qLower));

    return matchesStage && matchesSearch;
  });

  // FCU Queue 20-per-page Pagination
  const FCU_PAGE_SIZE = 20;
  const [fcuPage, setFcuPage] = useState<number>(1);

  useEffect(() => {
    setFcuPage(1);
  }, [fcuOfficerFilter, fcuStageFilter, fcuSearchQuery, panelStartDate, panelEndDate, panelBranchFilter]);

  const totalFcuPages = Math.max(1, Math.ceil(filteredFcuQueue.length / FCU_PAGE_SIZE));
  const safeFcuPage = Math.min(fcuPage, totalFcuPages);
  const paginatedFcuQueue = filteredFcuQueue.slice((safeFcuPage - 1) * FCU_PAGE_SIZE, safeFcuPage * FCU_PAGE_SIZE);
  const fcuStartIndex = filteredFcuQueue.length === 0 ? 0 : (safeFcuPage - 1) * FCU_PAGE_SIZE + 1;
  const fcuEndIndex = Math.min(safeFcuPage * FCU_PAGE_SIZE, filteredFcuQueue.length);

  // Filtered Field Queue
  const filteredFieldQueue = (fieldData?.queue || []).filter((item: any) => {
    const matchesAgent = fieldAgentFilter === "all" ? true :
      fieldAgentFilter === "unassigned" ? (!item.agentId) :
        String(item.agentId) === String(fieldAgentFilter);

    const matchesOutcome = fieldOutcomeFilter === "all" ? true :
      fieldOutcomeFilter === "positive" ? (item.outcome === "POSITIVE") :
        fieldOutcomeFilter === "negative" ? (item.outcome === "NEGATIVE") :
          fieldOutcomeFilter === "pending" ? (item.outcome !== "POSITIVE" && item.outcome !== "NEGATIVE") :
            item.outcome === fieldOutcomeFilter;

    const matchesSearch = !fieldSearchQuery ? true :
      item.name.toLowerCase().includes(fieldSearchQuery.toLowerCase()) ||
      item.mobile.includes(fieldSearchQuery) ||
      item.reportId.toLowerCase().includes(fieldSearchQuery.toLowerCase()) ||
      item.address.toLowerCase().includes(fieldSearchQuery.toLowerCase());

    const matchesDate = isItemDateInRange(getLeadActivityDate(item), panelStartDate, panelEndDate);
    const matchesBranch = matchesPanelBranch(item);

    return matchesAgent && matchesOutcome && matchesSearch && matchesDate && matchesBranch;
  });

  // Active Credit Pool (matching selected manager filter, active Date filter in IST, and branch)
  const creditPool = (creditData?.queue || []).filter((item: any) => {
    const matchesMgr = creditManagerFilter === "all" ? true :
      creditManagerFilter === "unassigned" ? (!item.creditManagerId || item.creditManagerName === "Unassigned") :
        (String(item.creditManagerId) === String(creditManagerFilter) ||
          (item.creditManagerName && item.creditManagerName.toLowerCase() === creditManagerFilter.toLowerCase()));

    const matchesDate = isItemDateInRange(getLeadActivityDate(item), panelStartDate, panelEndDate);
    const matchesBranch = matchesPanelBranch(item);

    return matchesMgr && matchesDate && matchesBranch;
  });

  // Filtered Credit Queue (filtered by stage and search query)
  const filteredCreditQueue = creditPool.filter((item: any) => {
    const rawSt = (item.rawStatus || item.stage || item.status || '').toLowerCase().trim();
    let matchesStage = true;
    if (creditStageFilter === "all") {
      matchesStage = true;
    } else if (creditStageFilter === "sent_to_credit" || creditStageFilter === "sent_to_sanction" || creditStageFilter === "fresh") {
      matchesStage = rawSt === "sent_to_sanction" || rawSt === "sent_to_credit" || rawSt === "sent_to_credit_by_fcu" || rawSt === "sent_to_credit_by_telecaller";
    } else if (creditStageFilter === "credit_review" || creditStageFilter === "review") {
      matchesStage = rawSt === "credit_review" || rawSt === "credit_pending" || rawSt === "credit_in_progress";
    } else if (creditStageFilter === "hold" || creditStageFilter === "credit_hold") {
      matchesStage = (rawSt === "credit_hold" || rawSt === "sanction_hold" || rawSt === "hold" || rawSt.includes("hold") || rawSt === "sent_to_fcu_by_credit") && !rawSt.includes("reject");
    } else if (creditStageFilter === "cam_saved") {
      matchesStage = rawSt === "cam_saved";
    } else if (creditStageFilter === "cam_approved" || creditStageFilter === "cam") {
      matchesStage = rawSt === "cam_approved" || rawSt === "proceed_to_cam" || rawSt === "cam_pending";
    } else if (creditStageFilter === "sanction_sent" || creditStageFilter === "sanction_pending") {
      matchesStage = rawSt === "sanction_sent" || rawSt === "sanction_pending";
    } else if (creditStageFilter === "sanction_accepted" || creditStageFilter === "sanction_approved") {
      matchesStage = rawSt === "sanction_accepted" || rawSt === "sanction_approved";
    } else if (creditStageFilter === "agreement") {
      matchesStage = rawSt.includes("agreement") && !rawSt.includes("reject");
    } else if (creditStageFilter === "video_kyc") {
      matchesStage = rawSt.includes("video_kyc") && !rawSt.includes("reject");
    } else if (creditStageFilter === "enach_active") {
      matchesStage = rawSt === "enach_active";
    } else if (creditStageFilter === "enach_pending") {
      matchesStage = rawSt === "enach_pending" || rawSt === "enach_sent" || rawSt === "enach_accepted" || rawSt === "enach_failed";
    } else if (creditStageFilter === "accounts" || creditStageFilter === "sent_to_accounts") {
      matchesStage = rawSt === "sent_to_accounts" || rawSt === "sent_to_account" || rawSt === "disbursement_pending";
    } else if (creditStageFilter === "disbursed") {
      matchesStage = rawSt === "disbursed" || rawSt === "funds_transferred";
    } else if (creditStageFilter === "rejected" || creditStageFilter === "credit_rejected") {
      matchesStage = rawSt.includes("reject") || rawSt.includes("fraud") || item.category === "REJECTED";
    } else {
      matchesStage = rawSt === creditStageFilter.toLowerCase() || (item.stage && item.stage.toLowerCase() === creditStageFilter.toLowerCase());
    }

    const qLower = creditSearchQuery.trim().toLowerCase();
    const matchesSearch = !qLower ? true :
      (item.name && item.name.toLowerCase().includes(qLower)) ||
      (item.mobile && String(item.mobile).includes(qLower)) ||
      (item.leadNumber && item.leadNumber.toLowerCase().includes(qLower)) ||
      (item.appNumber && item.appNumber.toLowerCase().includes(qLower)) ||
      (item.city && item.city.toLowerCase().includes(qLower)) ||
      (item.employer && item.employer.toLowerCase().includes(qLower)) ||
      (item.creditManagerName && item.creditManagerName.toLowerCase().includes(qLower));

    return matchesStage && matchesSearch;
  });

  // Credit Queue 20-per-page Pagination
  const CREDIT_PAGE_SIZE = 20;
  const [creditPage, setCreditPage] = useState<number>(1);

  useEffect(() => {
    setCreditPage(1);
  }, [creditManagerFilter, creditStageFilter, creditSearchQuery, panelStartDate, panelEndDate, panelBranchFilter]);

  const totalCreditPages = Math.max(1, Math.ceil(filteredCreditQueue.length / CREDIT_PAGE_SIZE));
  const safeCreditPage = Math.min(creditPage, totalCreditPages);
  const paginatedCreditQueue = filteredCreditQueue.slice((safeCreditPage - 1) * CREDIT_PAGE_SIZE, safeCreditPage * CREDIT_PAGE_SIZE);
  const creditStartIndex = filteredCreditQueue.length === 0 ? 0 : (safeCreditPage - 1) * CREDIT_PAGE_SIZE + 1;
  const creditEndIndex = Math.min(safeCreditPage * CREDIT_PAGE_SIZE, filteredCreditQueue.length);

  // Collection & Recovery Queue Filtering & Pagination
  const COLLECTION_PAGE_SIZE = 15;
  const collectionPool = (collectionData?.queue || []).filter((item: any) => {
    const matchesOfficer = collectionOfficerFilter === "all" ? true :
      collectionOfficerFilter === "unassigned" ? (!item.assignedOfficer || item.assignedOfficer === "Unassigned") :
        (String(item.assignedOfficer).toLowerCase() === collectionOfficerFilter.toLowerCase());

    const matchesDate = isCollectionItemDateInRange(item, panelStartDate, panelEndDate);
    const matchesBranch = matchesPanelBranch(item);

    return matchesOfficer && matchesDate && matchesBranch;
  });

  const filteredCollectionQueue = collectionPool.filter((item: any) => {
    const s = (item.status || '').toUpperCase().trim();
    const bucket = (item.dpdBucket || '').toUpperCase().trim();
    const dpd = Number(item.daysOverdue || 0);

    let matchesStage = true;
    if (collectionStageFilter === "current") {
      matchesStage = bucket === "CURRENT" || (dpd === 0 && s !== 'CLOSED');
    } else if (collectionStageFilter === "due_today") {
      matchesStage = bucket === "DUE_TODAY";
    } else if (collectionStageFilter === "bucket_1") {
      matchesStage = bucket === "BUCKET_1" || (dpd >= 1 && dpd <= 30);
    } else if (collectionStageFilter === "bucket_2") {
      matchesStage = bucket === "BUCKET_2" || (dpd >= 31 && dpd <= 60);
    } else if (collectionStageFilter === "bucket_3") {
      matchesStage = bucket === "BUCKET_3" || (dpd >= 61 && dpd <= 90);
    } else if (collectionStageFilter === "npa") {
      matchesStage = bucket === "NPA" || dpd > 90 || s === 'NPA';
    } else if (collectionStageFilter === "ptp") {
      matchesStage = bucket === "PTP" || s === "PTP" || Boolean(item.promiseDate && item.promiseDate !== '—');
    } else if (collectionStageFilter === "closed") {
      matchesStage = s === "CLOSED" || s === "SETTLED" || Number(item.balanceDue) <= 0;
    }

    const qLower = collectionSearchQuery.trim().toLowerCase();
    const matchesSearch = !qLower ? true :
      (item.customerName && item.customerName.toLowerCase().includes(qLower)) ||
      (item.mobile && String(item.mobile).includes(qLower)) ||
      (item.loanNumber && item.loanNumber.toLowerCase().includes(qLower)) ||
      (item.id && item.id.toLowerCase().includes(qLower)) ||
      (item.panNumber && item.panNumber.toLowerCase().includes(qLower)) ||
      (item.city && item.city.toLowerCase().includes(qLower)) ||
      (item.state && item.state.toLowerCase().includes(qLower)) ||
      (item.email && item.email.toLowerCase().includes(qLower)) ||
      (item.assignedOfficer && item.assignedOfficer.toLowerCase().includes(qLower));

    return matchesStage && matchesSearch;
  });

  useEffect(() => {
    setCollectionPage(1);
  }, [collectionOfficerFilter, collectionStageFilter, collectionSearchQuery, panelStartDate, panelEndDate, panelBranchFilter]);

  const totalCollectionPages = Math.max(1, Math.ceil(filteredCollectionQueue.length / COLLECTION_PAGE_SIZE));
  const safeCollectionPage = Math.min(collectionPage, totalCollectionPages);
  const paginatedCollectionQueue = filteredCollectionQueue.slice((safeCollectionPage - 1) * COLLECTION_PAGE_SIZE, safeCollectionPage * COLLECTION_PAGE_SIZE);
  const collectionStartIndex = filteredCollectionQueue.length === 0 ? 0 : (safeCollectionPage - 1) * COLLECTION_PAGE_SIZE + 1;
  const collectionEndIndex = Math.min(safeCollectionPage * COLLECTION_PAGE_SIZE, filteredCollectionQueue.length);

  // Active Accounts Pool (matching selected officer, active date filter in IST, and branch)
  const accountantPool = (accountantData?.queue || []).filter((item: any) => {
    const matchesOfficer = accountantOfficerFilter === "all" ? true :
      accountantOfficerFilter === "unassigned" ? (!item.officerId || item.officerName === "Unassigned") :
        (String(item.officerId) === String(accountantOfficerFilter) ||
          (item.officerName && item.officerName.toLowerCase() === accountantOfficerFilter.toLowerCase()));

    const matchesDate = isItemDateInRange(getLeadActivityDate(item), panelStartDate, panelEndDate);
    const matchesBranch = matchesPanelBranch(item);

    return matchesOfficer && matchesDate && matchesBranch;
  });

  // Filtered Accounts Queue (filtered by stage and search query)
  const filteredAccountantQueue = accountantPool.filter((item: any) => {
    const rawSt = (item.rawStatus || item.stage || item.status || '').toLowerCase().trim();
    let matchesStage = true;
    if (accountantStageFilter === "all") {
      matchesStage = true;
    } else if (accountantStageFilter === "sent_to_accounts" || accountantStageFilter === "fresh") {
      matchesStage = rawSt === "sent_to_accounts" || rawSt === "sent_to_account";
    } else if (accountantStageFilter === "bank_verified") {
      matchesStage = rawSt === "bank_verified" || (item.bankVerificationStatus && String(item.bankVerificationStatus).toUpperCase() === "VERIFIED");
    } else if (accountantStageFilter === "enach_pending") {
      matchesStage = rawSt === "enach_pending" || rawSt === "enach_sent" || (item.enachStatus && String(item.enachStatus).toUpperCase() === "PENDING");
    } else if (accountantStageFilter === "enach_active") {
      matchesStage = rawSt === "enach_active" || rawSt === "enach_accepted" || (item.enachStatus && String(item.enachStatus).toUpperCase() === "ACTIVE");
    } else if (accountantStageFilter === "ready_for_disbursement" || accountantStageFilter === "ready") {
      matchesStage = rawSt === "ready_for_disbursement" || rawSt === "disbursement_pending";
    } else if (accountantStageFilter === "disbursement_initiated") {
      matchesStage = rawSt === "disbursement_initiated";
    } else if (accountantStageFilter === "disbursed" || accountantStageFilter === "paid") {
      matchesStage = rawSt === "disbursed" || rawSt === "funds_transferred" || rawSt === "completed" || rawSt === "closed";
    } else if (accountantStageFilter === "hold" || accountantStageFilter === "on_hold") {
      matchesStage = rawSt.includes("hold");
    } else if (accountantStageFilter === "rejected") {
      matchesStage = rawSt.includes("reject");
    } else {
      matchesStage = rawSt === accountantStageFilter.toLowerCase() || (item.stage && item.stage.toLowerCase() === accountantStageFilter.toLowerCase());
    }

    const qLower = accountantSearchQuery.trim().toLowerCase();
    const matchesSearch = !qLower ? true :
      (item.name && item.name.toLowerCase().includes(qLower)) ||
      (item.customerName && item.customerName.toLowerCase().includes(qLower)) ||
      (item.mobile && String(item.mobile).includes(qLower)) ||
      (item.leadNumber && item.leadNumber.toLowerCase().includes(qLower)) ||
      (item.appNumber && item.appNumber.toLowerCase().includes(qLower)) ||
      (item.loanId && item.loanId.toLowerCase().includes(qLower)) ||
      (item.pan && item.pan.toLowerCase().includes(qLower)) ||
      (item.bankName && item.bankName.toLowerCase().includes(qLower)) ||
      (item.accountNumber && String(item.accountNumber).includes(qLower)) ||
      (item.ifscCode && item.ifscCode.toLowerCase().includes(qLower)) ||
      (item.bankUtr && item.bankUtr.toLowerCase().includes(qLower)) ||
      (item.officerName && item.officerName.toLowerCase().includes(qLower));

    return matchesStage && matchesSearch;
  });

  // Accounts Queue 15-per-page Pagination
  const ACCOUNTANT_PAGE_SIZE = 15;
  useEffect(() => {
    setAccountantPage(1);
  }, [accountantOfficerFilter, accountantStageFilter, accountantSearchQuery, panelStartDate, panelEndDate, panelBranchFilter]);

  const totalAccountantPages = Math.max(1, Math.ceil(filteredAccountantQueue.length / ACCOUNTANT_PAGE_SIZE));
  const safeAccountantPage = Math.min(accountantPage, totalAccountantPages);
  const paginatedAccountantQueue = filteredAccountantQueue.slice((safeAccountantPage - 1) * ACCOUNTANT_PAGE_SIZE, safeAccountantPage * ACCOUNTANT_PAGE_SIZE);
  const accountantStartIndex = filteredAccountantQueue.length === 0 ? 0 : (safeAccountantPage - 1) * ACCOUNTANT_PAGE_SIZE + 1;
  const accountantEndIndex = Math.min(safeAccountantPage * ACCOUNTANT_PAGE_SIZE, filteredAccountantQueue.length);

  const isCustomPanel = panelKey === "telecaller" || panelKey === "credit" || panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team" || panelKey === "underwriting" || panelKey === "fcu" || panelKey === "field" || panelKey === "credit" || panelKey === "collection" || panelKey === "recovery" || panelKey === "collection_manager" || panelKey === "accountant" || panelKey === "accounts" || panelKey === "disbursal" || panelKey === "disbursement";

  // Branch-filtered Rosters (for Staff Members & Branch Staffing tabs)
  const filteredTcRoster = (tcData?.roster || []).filter((r: any) => matchesPanelBranch(r));
  const filteredFcuRoster = (fcuData?.roster || []).filter((r: any) => matchesPanelBranch(r));
  const filteredFieldRoster = (fieldData?.roster || []).filter((r: any) => matchesPanelBranch(r));
  const filteredCreditRoster = (creditData?.roster || []).filter((r: any) => matchesPanelBranch(r));
  const filteredCollectionRoster = (collectionData?.roster || []).filter((r: any) => matchesPanelBranch(r));
  const filteredAccountantRoster = (accountantData?.roster || []).filter((r: any) => matchesPanelBranch(r));

  // Overview & Dropdown Workload Rosters: include branch-stationed officers PLUS centralized officers actively handling leads in the current branch
  const branchScopedCreditQueueAll = (creditData?.queue || []).filter((q: any) => matchesPanelBranch(q));
  const effectiveCreditRoster = (creditData?.roster || []).filter((r: any) =>
    matchesPanelBranch(r) ||
    branchScopedCreditQueueAll.some((q: any) =>
      String(q.creditManagerId) === String(r.dbId) ||
      (q.creditManagerName && q.creditManagerName.toLowerCase() === (r.name || "").toLowerCase())
    )
  );
  const branchScopedAccountantQueueAll = (accountantData?.queue || []).filter((q: any) => matchesPanelBranch(q));
  const effectiveAccountantRoster = (accountantData?.roster || []).filter((r: any) =>
    matchesPanelBranch(r) ||
    branchScopedAccountantQueueAll.some((q: any) =>
      String(q.officerId) === String(r.dbId || r.id) ||
      (q.officerName && q.officerName.toLowerCase() === (r.name || "").toLowerCase())
    )
  );

  // Date and Branch filtered Activity Logs for panels in Indian Standard Time (IST)
  const tcLogsFiltered = (tcData?.activityLogs || []).filter((l: any) =>
    isItemDateInRange(l.created_at || l.createdAt || l.date || l.timestamp || l.time, panelStartDate, panelEndDate) &&
    matchesPanelBranch(l)
  );
  const fcuLogsFiltered = (fcuData?.activityLogs || []).filter((l: any) =>
    isItemDateInRange(l.created_at || l.createdAt || l.date || l.time, panelStartDate, panelEndDate) &&
    matchesPanelBranch(l)
  );
  const creditLogsFiltered = (creditData?.activityLogs || []).filter((l: any) =>
    isItemDateInRange(l.created_at || l.createdAt || l.date || l.time, panelStartDate, panelEndDate) &&
    matchesPanelBranch(l)
  );
  const fieldLogsFiltered = (fieldData?.activityLogs || []).filter((l: any) =>
    isItemDateInRange(l.created_at || l.createdAt || l.date || l.time, panelStartDate, panelEndDate) &&
    matchesPanelBranch(l)
  );
  const accountantLogsFiltered = (accountantData?.activityLogs || []).filter((l: any) =>
    isItemDateInRange(l.created_at || l.createdAt || l.date || l.time, panelStartDate, panelEndDate) &&
    matchesPanelBranch(l)
  );
  const collectionLogsFiltered = (collectionData?.activityLogs || []).filter((l: any) => {
    const matchesDate = isItemDateInRange(l.created_at || l.createdAt || l.date || l.rawTime || l.timestamp, panelStartDate, panelEndDate);
    const matchesOfficer = collectionOfficerFilter === "all" ? true :
      (l.officerName && l.officerName.toLowerCase().includes(collectionOfficerFilter.toLowerCase()));
    const qLower = collectionSearchQuery.trim().toLowerCase();
    const matchesSearch = !qLower ? true :
      (l.customerName && l.customerName.toLowerCase().includes(qLower)) ||
      (l.mobile && String(l.mobile).includes(qLower)) ||
      (l.loanNumber && l.loanNumber.toLowerCase().includes(qLower)) ||
      (l.remarks && l.remarks.toLowerCase().includes(qLower)) ||
      (l.action && l.action.toLowerCase().includes(qLower));
    const matchesBranch = matchesPanelBranch(l);
    return matchesDate && matchesOfficer && matchesSearch && matchesBranch;
  });

  const onlineStaffBadgeCount = useMemo(() => {
    if (trackingData?.liveTelecallers && trackingData.liveTelecallers.length > 0) {
      return trackingData.liveTelecallers
        .filter((c) => matchesPanelBranch(c))
        .filter((c) => c.currentStatus === "ONLINE").length;
    }
    if (panelBranchFilter && panelBranchFilter !== "all") {
      const activeBranchStaff = (liveStaff || []).filter((m) => matchesPanelBranch(m));
      return activeBranchStaff.filter((m) => {
        const s = String(m.status || (m as any).currentStatus || "").toUpperCase();
        return s === "ONLINE" || Boolean((m as any).isOnline);
      }).length;
    }
    if (trackingData?.summary?.onlineCount !== undefined) {
      return trackingData.summary.onlineCount;
    }
    return (liveStaff || []).filter((m) => {
      const s = String(m.status || (m as any).currentStatus || "").toUpperCase();
      return s === "ONLINE" || s === "ACTIVE";
    }).length;
  }, [trackingData, liveStaff, panelBranchFilter, matchesPanelBranch]);

  return (
    <div className="page-container fade-in">
      {/* Toast Feedback */}
      {toastMsg && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            background: "#0F172A",
            color: "#FFFFFF",
            padding: "12px 20px",
            borderRadius: 10,
            fontSize: "0.85rem",
            fontWeight: 700,
            boxShadow: "0 10px 25px rgba(0,0,0,0.3)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <span>✓</span>
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Panel Header Banner */}
      <div
        style={{
          background: "linear-gradient(135deg, #180D2E 0%, #130B24 50%, #0D0619 100%)",
          border: "1px solid rgba(255, 255, 255, 0.1)",
          borderRadius: 16,
          padding: "clamp(14px, 2.5vw, 22px) clamp(16px, 3vw, 26px)",
          marginBottom: 20,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          boxShadow: "0 8px 32px rgba(0,0,0,0.25)",
          position: "relative",
          overflow: "hidden",
          flexWrap: "wrap",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 14,
              background: meta.color + "25",
              border: `1.5px solid ${meta.color}60`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 24,
              boxShadow: `0 8px 24px ${meta.color}30`,
              flexShrink: 0,
            }}
          >
            {meta.icon}
          </div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <h2 style={{ margin: 0, color: "#FFFFFF", fontSize: "1.1875rem", fontWeight: 800 }}>
                {panelKey === "telecaller"
                  ? "Calling Team Panel"
                  : (panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") ? "Credit Underwriting & Verification Desk" : panelKey === "field" ? "Field Visit Panel" : (panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") ? "Sanction Team & CAM Appraisal Desk"
                        : meta.label}
              </h2>
              <span
                style={{
                  background: meta.color + "30",
                  color: "#FFFFFF",
                  border: `1px solid ${meta.color}60`,
                  fontSize: "0.625rem",
                  fontWeight: 800,
                  padding: "2px 7px",
                  borderRadius: 4,
                }}
              >
                LIVE PANEL
              </span>
            </div>
            <div style={{ color: "#94A3B8", fontSize: "0.78rem", marginTop: 4 }}>
              {panelKey === "telecaller"
                ? "Customer calling list, staff work status, and loan assignments"
                : (panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") ? "Live KYC, Document & Income Verification awaiting sourced directly from master leads database." : panelKey === "field" ? "Home and office address visits, agent reports, and verification checks" : (panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") ? "Credit Appraisal Memo (CAM), CIBIL bureau appraisal, loan limit sanctioning and disbursal clearance."
                      : meta.desc}
            </div>
          </div>
        </div>

        {/* Banner Badges for FCU */}
        {(panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: "0.72rem", fontWeight: 700, padding: "4px 10px", borderRadius: 20, background: "rgba(16, 185, 129, 0.15)", color: "#10B981", border: "1px solid rgba(16, 185, 129, 0.3)", display: "inline-flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#10B981" }} />
              Live Credit Desk Active
            </span>
            <span style={{ fontSize: "0.72rem", fontWeight: 700, padding: "4px 10px", borderRadius: 20, background: "rgba(124, 58, 237, 0.15)", color: "#A78BFA", border: "1px solid rgba(124, 58, 237, 0.3)" }}>
              📥 {fcuData?.summary?.totalCases ?? fcuData?.queue?.length ?? 0} Total Credit Leads
            </span>
            <span style={{ fontSize: "0.72rem", fontWeight: 700, padding: "4px 10px", borderRadius: 20, background: "rgba(245, 158, 11, 0.15)", color: "#FBBF24", border: "1px solid rgba(245, 158, 11, 0.3)" }}>
              ⏳ {fcuData?.summary?.currentlyInFcu ?? 0} In Credit Desk
            </span>
            <span style={{ fontSize: "0.72rem", fontWeight: 700, padding: "4px 10px", borderRadius: 20, background: "rgba(16, 185, 129, 0.15)", color: "#34D399", border: "1px solid rgba(16, 185, 129, 0.3)" }}>
              🛡️ {fcuData?.summary?.passedLeads ?? 0} Passed to Sanction
            </span>
            <span style={{ fontSize: "0.72rem", fontWeight: 700, padding: "4px 10px", borderRadius: 20, background: "rgba(239, 68, 68, 0.15)", color: "#F87171", border: "1px solid rgba(239, 68, 68, 0.3)" }}>
              🚩 {fcuData?.summary?.fcuRejected ?? 0} Rejected by Credit
            </span>
          </div>
        )}



        {/* Banner Actions */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-ghost btn-md"
            onClick={() => {
              if (window.history.length > 1) {
                navigate(-1);
              } else {
                navigate("/dashboard");
              }
            }}
            style={{
              background: "rgba(255, 255, 255, 0.08)",
              color: "#FFFFFF",
              border: "1px solid rgba(255, 255, 255, 0.15)",
              fontWeight: 700,
              fontSize: "0.8125rem",
              padding: "7px 14px",
              borderRadius: 8,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              transition: "all 0.15s ease",
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = "rgba(255, 255, 255, 0.18)";
              e.currentTarget.style.transform = "translateX(-2px)";
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
              e.currentTarget.style.transform = "none";
            }}
            title="Go to Previous Step"
          >
            <span style={{ fontSize: "0.95rem", lineHeight: 1 }}>←</span>
            <span>Back</span>
          </button>
        </div>
      </div>

      {/* Universal Operations Date Range Filter (From - To) & Branch Filter */}
      <div style={{ marginBottom: 16 }}>
        <DateRangeFilter
          startDate={panelStartDate}
          endDate={panelEndDate}
          timeframe={panelTimeframe}
          selectedBranch={panelBranchFilter}
          onBranchChange={(bId) => setPanelBranchFilter(bId)}
          branches={branchesList}
          showBranchFilter={true}
          onChange={(s, e, t) => {
            setPanelStartDate(s);
            setPanelEndDate(e);
            setPanelTimeframe(t);
          }}
          onReset={() => {
            setPanelStartDate("");
            setPanelEndDate("");
            setPanelTimeframe("all");
            setPanelBranchFilter("all");
          }}
          totalCount={
            panelKey === "telecaller"
              ? (isBranchFiltered ? (tcData?.queue || []).filter((q: any) => matchesPanelBranch(q)).length : tcData?.queue?.length)
              : (panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu")
              ? (isBranchFiltered ? (fcuData?.queue || []).filter((q: any) => matchesPanelBranch(q)).length : fcuData?.queue?.length)
              : panelKey === "field"
              ? (isBranchFiltered ? (fieldData?.queue || []).filter((q: any) => matchesPanelBranch(q)).length : fieldData?.queue?.length)
              : (panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team")
              ? (isBranchFiltered ? (creditData?.queue || []).filter((q: any) => matchesPanelBranch(q)).length : creditData?.queue?.length)
              : (panelKey === "collection" || panelKey === "recovery" || panelKey === "collection_manager")
              ? (isBranchFiltered ? (collectionData?.queue || []).filter((q: any) => matchesPanelBranch(q)).length : collectionData?.queue?.length)
              : (panelKey === "accountant" || panelKey === "accounts" || panelKey === "disbursal" || panelKey === "disbursement")
              ? (isBranchFiltered ? (accountantData?.queue || []).filter((q: any) => matchesPanelBranch(q)).length : accountantData?.queue?.length)
              : (isBranchFiltered ? (panelCases?.rows || []).filter((r: any) => matchesPanelBranch(r)).length : panelCases?.rows?.length)
          }
          filteredCount={
            panelKey === "telecaller"
              ? filteredTcQueue.length
              : (panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") ? filteredFcuQueue.length : panelKey === "field" ? filteredFieldQueue.length : (panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") ? filteredCreditQueue.length
              : (panelKey === "collection" || panelKey === "recovery" || panelKey === "collection_manager")
              ? filteredCollectionQueue.length
              : (panelKey === "accountant" || panelKey === "accounts" || panelKey === "disbursal")
              ? filteredAccountantQueue.length
              : undefined
          }
          itemLabel={
            panelKey === "telecaller"
              ? "Calling Leads"
              : (panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") ? "Credit Underwriting Cases" : panelKey === "field" ? "Field Reports" : (panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") ? "Sanction Cases"
              : (panelKey === "collection" || panelKey === "recovery" || panelKey === "collection_manager")
              ? "Recovery Accounts"
              : (panelKey === "accountant" || panelKey === "accounts" || panelKey === "disbursal")
              ? "Accounts Cases"
              : "Cases"
          }
        />
      </div>

      {/* KPI Metrics */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 20 }}>
        {getDynamicKpis().map((k: any) => (
          <div
            key={k.label}
            className="kpi"
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderLeft: `4px solid ${k.color || (k.alert ? "#EF4444" : meta.color)}`,
              borderRadius: 12,
              padding: "12px 16px",
              boxShadow: "0 2px 6px rgba(0,0,0,0.02)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <div
                  style={{
                    fontSize: "0.65rem",
                    fontWeight: 800,
                    color: "#64748B",
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                  }}
                >
                  {k.label}
                </div>
                {k.badge && (
                  <span
                    style={{
                      fontSize: "0.625rem",
                      fontWeight: 800,
                      padding: "2px 6px",
                      borderRadius: 4,
                      background: (k.color || meta.color) + "18",
                      color: k.color || meta.color,
                      border: `1px solid ${(k.color || meta.color)}30`,
                    }}
                  >
                    {k.badge}
                  </span>
                )}
              </div>
              <div
                style={{
                  fontSize: "1.5rem",
                  fontWeight: 800,
                  fontFamily: "var(--mono)",
                  color: k.alert ? "#EF4444" : (k.color || (panelKey === "collection" && k.value === "0" ? "#0F172A" : meta.color)),
                  lineHeight: 1.1,
                }}
              >
                {k.value}
              </div>
            </div>
            {k.sub && (
              <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 6, borderTop: "1px solid #F1F5F9", paddingTop: 5, fontWeight: 500 }}>
                {k.sub}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Tabbed Card */}
      <div className="card">
        <div style={{ padding: "0 clamp(12px, 2vw, 24px)", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
          <div className="tabs tabs-scroll">
            {(["overview", "tracking", "attendance", "cases", "activity", "team", "creds"] as const)
            .map(t => (
              <button key={t} className={`tab${tab === t ? " on" : ""}`} onClick={() => handleTabChange(t as any)}>
                {t === "overview"
                  ? "Overview"
                  : t === "tracking"
                    ? `🟢 Live Online Staff (${onlineStaffBadgeCount})`
                    : t === "attendance"
                      ? `📅 Daily Attendance & Hours`
                      : t === "team"
                        ? `Staff Members (${panelKey === "telecaller" ? filteredTcRoster.length : (panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") ? filteredFcuRoster.length : panelKey === "field" ? filteredFieldRoster.length : (panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") ? filteredCreditRoster.length : (panelKey === "collection" || panelKey === "recovery" || panelKey === "collection_manager") ? filteredCollectionRoster.length : (panelKey === "accountant" || panelKey === "accounts" || panelKey === "disbursal" || panelKey === "disbursement") ? filteredAccountantRoster.length : members.filter((m: any) => matchesPanelBranch(m)).length})`
                        : t === "cases"
                          ? `${panelKey === "telecaller" ? "Calling Leads Awaiting" : (panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") ? "Credit Underwriting Awaiting" : panelKey === "field" ? "Field Visit Reports" : (panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") ? "Sanction Pipeline Awaiting" : (panelKey === "collection" || panelKey === "recovery" || panelKey === "collection_manager") ? "Recovery & Overdue Accounts" : (panelKey === "accountant" || panelKey === "accounts" || panelKey === "disbursal" || panelKey === "disbursement") ? "Accounts & Disbursals Queue" : "Cases"} (${panelKey === "telecaller" ? filteredTcQueue.length : (panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") ? filteredFcuQueue.length : panelKey === "field" ? filteredFieldQueue.length : (panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") ? filteredCreditQueue.length : (panelKey === "collection" || panelKey === "recovery" || panelKey === "collection_manager") ? filteredCollectionQueue.length : (panelKey === "accountant" || panelKey === "accounts" || panelKey === "disbursal" || panelKey === "disbursement") ? filteredAccountantQueue.length : (panelCases?.rows?.length || 0)})`
                          : t === "activity"
                            ? `Live ${panelKey === "telecaller" ? "Calling & Activity" : (panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") ? "Credit Underwriting" : panelKey === "field" ? "Field" : (panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") ? "Sanction Team" : (panelKey === "collection" || panelKey === "recovery" || panelKey === "collection_manager") ? "Collection" : (panelKey === "accountant" || panelKey === "accounts" || panelKey === "disbursal" || panelKey === "disbursement") ? "Accounts" : "Panel"} Logs (${panelKey === "telecaller" ? tcLogsFiltered.length : (panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") ? fcuLogsFiltered.length : panelKey === "field" ? fieldLogsFiltered.length : (panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") ? creditLogsFiltered.length : (panelKey === "collection" || panelKey === "recovery" || panelKey === "collection_manager") ? collectionLogsFiltered.length : accountantLogsFiltered.length})`
                            : "Staff Passwords"}
              </button>
            ))}
          </div>
        </div>

        <div style={{ padding: "clamp(12px, 2vw, 24px)" }}>
          {/* Overview Tab */}
          {tab === "overview" && (
            <div>
              {/* Telecaller Overview */}
              {panelKey === "telecaller" && tcData && (
                <div>
                  {/* Smart Lead Distribution & Referral Engine Rules Banner */}
                  <div
                    style={{
                      background: "linear-gradient(135deg, #f0fdfa 0%, #F0FDF4 100%)",
                      border: "1px solid #99f6e4",
                      borderRadius: 12,
                      padding: "16px 20px",
                      marginBottom: 20,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 16
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                        <span style={{ fontSize: "1.1rem" }}>⚡</span>
                        <span style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                          How Customer Leads Are Assigned
                        </span>
                        <span style={{ fontSize: "0.6875rem", fontWeight: 800, background: "#DCFCE7", color: "#166534", padding: "2px 8px", borderRadius: 12, border: "1px solid #BBF7D0" }}>
                          Active Rules
                        </span>
                      </div>
                      <div style={{ fontSize: "0.78rem", color: "#475569", lineHeight: 1.5 }}>
                        <strong>1. Referral Link:</strong> If a customer registers using a staff member's link, the lead is given directly to them.<br />
                        <strong>2. Equal Sharing:</strong> New website/app leads are shared equally among all online calling staff.<br />
                        <strong>3. Admin Reassign:</strong> Admin can transfer any lead to another staff member anytime.
                      </div>
                    </div>
                  </div>

                  <div style={{ marginBottom: 24 }}>
                    <div style={{ fontWeight: 800, fontSize: "0.9375rem", marginBottom: 14, color: "#0F172A", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span>Calling Team Staff &amp; Work Status</span>
                        <span style={{ fontSize: "0.72rem", fontWeight: 700, padding: "2px 8px", borderRadius: 6, background: "#f0fdfa", color: "#0f766e", border: "1px solid #99f6e4" }}>
                          {filteredTcRoster.length} Staff Members
                        </span>
                      </div>
                      <span style={{ fontSize: "0.75rem", color: "#64748B" }}>Click on any staff member to view their assigned leads</span>
                    </div>

                    {filteredTcRoster.length === 0 && (
                      <div style={{ padding: "28px 20px", textAlign: "center", background: "#F8FAFC", borderRadius: 12, border: "1px dashed #CBD5E1", color: "#64748B", marginBottom: 14 }}>
                        <div style={{ fontSize: "1.5rem", marginBottom: 6 }}>🏢</div>
                        <div style={{ fontWeight: 700, color: "#1E293B" }}>No calling staff members found for the selected branch</div>
                        <div style={{ fontSize: "0.8rem", marginTop: 4 }}>Try selecting "All Branches" in the filter above.</div>
                      </div>
                    )}

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 14 }}>
                      {filteredTcRoster.map((c: any) => {
                        const presence = c.presenceStatus || "OFFLINE";
                        const isOnline = presence === "ONLINE";
                        const isIdle = presence === "IDLE";
                        return (
                          <div
                            key={c.id}
                            style={{
                              background: "#FFFFFF",
                              border: isOnline ? "1.5px solid #10B981" : isIdle ? "1px solid #FDE68A" : "1px solid #E2E8F0",
                              borderRadius: 12,
                              padding: 16,
                              boxShadow: isOnline ? "0 4px 12px rgba(16, 185, 129, 0.08)" : "0 2px 6px rgba(0,0,0,0.02)",
                              display: "flex",
                              flexDirection: "column",
                              justifyContent: "space-between",
                              gap: 12
                            }}
                          >
                            <div>
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                  <div
                                    style={{
                                      width: 38,
                                      height: 38,
                                      borderRadius: "50%",
                                      background: isOnline ? "#ECFDF5" : isIdle ? "#FFFBEB" : "#F1F5F9",
                                      border: `1.5px solid ${isOnline ? "#10B981" : isIdle ? "#F59E0B" : "#CBD5E1"}`,
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      fontSize: "0.85rem",
                                      fontWeight: 800,
                                      color: isOnline ? "#059669" : isIdle ? "#D97706" : "#64748B"
                                    }}
                                  >
                                    {c.name.slice(0, 2).toUpperCase()}
                                  </div>
                                  <div>
                                    <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A", display: "flex", alignItems: "center", gap: 6 }}>
                                      <span>{c.name}</span>
                                      {c.status === "Locked" && (
                                        <span style={{ fontSize: "0.625rem", padding: "1px 5px", borderRadius: 4, background: "#FEE2E2", color: "#DC2626", fontWeight: 700 }}>
                                          Locked
                                        </span>
                                      )}
                                    </div>
                                    <div style={{ fontSize: "0.72rem", color: "#64748B" }}>{c.email}</div>
                                    {c.branchName && (
                                      <div style={{ marginTop: 3 }}>
                                        <span style={{
                                          fontSize: "0.68rem",
                                          fontWeight: 600,
                                          color: "#0f766e",
                                          background: "#f0fdfa",
                                          border: "1px solid #99f6e4",
                                          borderRadius: 4,
                                          padding: "1px 6px",
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: 3
                                        }}>
                                          🏢 {c.branchName}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <span
                                  className={`badge ${isOnline ? "b-green" : isIdle ? "b-yellow" : "b-gray"}`}
                                  style={{ fontSize: "0.6875rem", fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 5 }}
                                >
                                  <span
                                    className={isOnline ? "pulse-dot" : ""}
                                    style={{
                                      width: 6,
                                      height: 6,
                                      borderRadius: "50%",
                                      background: isOnline ? "#10B981" : isIdle ? "#F59E0B" : "#94A3B8"
                                    }}
                                  />
                                  {presence}
                                </span>
                              </div>

                              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 14, background: "#F8FAFC", padding: "10px 12px", borderRadius: 8, border: "1px solid #F1F5F9" }}>
                                <div>
                                  <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Assigned Leads</div>
                                  <div style={{ fontSize: "1.0625rem", fontWeight: 800, color: "#0F172A", marginTop: 2 }}>{c.assigned}</div>
                                </div>
                                <div>
                                  <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Sent to Credit</div>
                                  <div style={{ fontSize: "1.0625rem", fontWeight: 800, color: "#059669", marginTop: 2 }}>{c.closed} ({c.perf}%)</div>
                                </div>
                              </div>

                              <div style={{ marginTop: 10, fontSize: "0.72rem", color: "#64748B", display: "flex", justifyContent: "space-between" }}>
                                <span>Emp ID: <strong style={{ color: "#0d9488" }}>{c.id}</strong></span>
                                <span>Last: <strong style={{ color: "#0F172A" }}>{c.lastActive}</strong></span>
                              </div>
                            </div>

                            <div style={{ display: "flex", gap: 6, paddingTop: 10, borderTop: "1px solid #F1F5F9", flexWrap: "wrap" }}>
                              <button
                                className="btn btn-secondary btn-sm"
                                style={{ flex: 1, fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                                onClick={() => {
                                  setCallerFilter(String(c.dbId));
                                  setStageFilter("all");
                                  setSearchLeadQuery("");
                                  handleTabChange("cases");
                                }}
                              >
                                👁️ View Leads ({c.assigned})
                              </button>

                              {(isOnline || isIdle) && (
                                <button
                                  className="btn btn-ghost btn-sm"
                                  style={{ color: "#EF4444", background: "#FEF2F2", border: "1px solid #FECACA", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                                  onClick={async () => {
                                    if (confirm(`Force ${c.name} OFFLINE and terminate their active session?`)) {
                                      await telecallerTrackingService.forceOffline(c.dbId);
                                      showToast(`🔌 ${c.name} has been set to OFFLINE.`);
                                      loadPanelData();
                                    }
                                  }}
                                  title="Force Offline"
                                >
                                  🔌 Kick
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {/* Unassigned Calling Leads Pool Card */}
                      {(() => {
                        const dateFilteredTc = (tcData.queue || []).filter((item: any) =>
                          (isDateFiltered ? isItemDateInRange(getLeadActivityDate(item), panelStartDate, panelEndDate) : true) &&
                          matchesPanelBranch(item)
                        );
                        const unassignedTcCases = dateFilteredTc.filter((x: any) => !x.telecallerId || x.telecallerName === "Unassigned");
                        const freshUnassigned = unassignedTcCases.filter((x: any) => {
                          const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                          return !s || s === 'NEW_LEAD' || s === 'FRESH_LEAD' || s === 'PENDING' || s === 'TELECALLER_PENDING' || s === 'NEW' || s === 'UNASSIGNED';
                        }).length;
                        const inProgressUnassigned = unassignedTcCases.filter((x: any) => {
                          const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                          return s.includes('PROGRESS') || s.includes('CONNECT') || s.includes('CALLING') || s === 'INTERESTED';
                        }).length;
                        const followUpUnassigned = unassignedTcCases.filter((x: any) => {
                          const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                          return s.includes('FOLLOW') || s.includes('CALL_BACK') || s.includes('CALLBACK') || s.includes('BUSY') || s.includes('RINGING');
                        }).length;
                        const docsUnassigned = unassignedTcCases.filter((x: any) => {
                          const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                          return s.includes('DOC') || s === 'DOCUMENTS_PENDING' || s === 'DOCUMENTS_UPLOADED';
                        }).length;

                        return (
                          <div
                            style={{
                              background: unassignedTcCases.length > 0 ? "#FFFBEB" : "#FFFFFF",
                              border: unassignedTcCases.length > 0 ? "1.5px solid #F59E0B" : "1px solid #E2E8F0",
                              borderRadius: 12,
                              padding: 16,
                              boxShadow: unassignedTcCases.length > 0 ? "0 4px 12px rgba(245, 158, 11, 0.1)" : "0 2px 6px rgba(0,0,0,0.02)",
                              display: "flex",
                              flexDirection: "column",
                              justifyContent: "space-between",
                              gap: 12
                            }}
                          >
                            <div>
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                  <div
                                    style={{
                                      width: 38,
                                      height: 38,
                                      borderRadius: "50%",
                                      background: "#FEF3C7",
                                      border: "1.5px solid #F59E0B",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      fontSize: "1rem",
                                      fontWeight: 800,
                                      color: "#D97706"
                                    }}
                                  >
                                    ⚡
                                  </div>
                                  <div>
                                    <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                                      Unassigned Calling Pool
                                    </div>
                                    <div style={{ fontSize: "0.72rem", color: "#64748B" }}>Incoming leads awaiting caller allocation</div>
                                  </div>
                                </div>

                                <span
                                  style={{
                                    fontSize: "0.6875rem",
                                    fontWeight: 800,
                                    padding: "3px 8px",
                                    borderRadius: 12,
                                    background: unassignedTcCases.length > 0 ? "#FEE2E2" : "#DCFCE7",
                                    color: unassignedTcCases.length > 0 ? "#DC2626" : "#166534",
                                    border: `1px solid ${unassignedTcCases.length > 0 ? "#FECACA" : "#BBF7D0"}`
                                  }}
                                >
                                  {unassignedTcCases.length > 0 ? `⚠️ ${unassignedTcCases.length} Unallocated` : "✅ All Assigned"}
                                </span>
                              </div>

                              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 14, background: "#FFFFFF", padding: "10px 12px", borderRadius: 8, border: "1px solid #F1F5F9" }}>
                                <div>
                                  <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Unassigned Total</div>
                                  <div style={{ fontSize: "1.0625rem", fontWeight: 800, color: unassignedTcCases.length > 0 ? "#DC2626" : "#0F172A", marginTop: 2, fontFamily: "var(--mono)" }}>
                                    {unassignedTcCases.length}
                                  </div>
                                </div>
                                <div>
                                  <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Auto Load Balance</div>
                                  <div style={{ fontSize: "0.8125rem", fontWeight: 700, color: "#059669", marginTop: 4 }}>
                                    ⚡ Active Online
                                  </div>
                                </div>
                              </div>

                              <div style={{ marginTop: 12, background: "#FFFDF5", borderRadius: 8, padding: "8px 10px", border: "1px solid #FEF3C7" }}>
                                <div style={{ fontSize: "0.6875rem", fontWeight: 800, color: "#92400E", marginBottom: 6 }}>
                                  Unassigned Stage Distribution
                                </div>
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, fontSize: "0.6875rem" }}>
                                  <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                    <span>Fresh Leads:</span> <strong style={{ color: "#2563EB" }}>{freshUnassigned}</strong>
                                  </div>
                                  <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                    <span>In Progress:</span> <strong style={{ color: "#7C3AED" }}>{inProgressUnassigned}</strong>
                                  </div>
                                  <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                    <span>Follow-up:</span> <strong style={{ color: "#D97706" }}>{followUpUnassigned}</strong>
                                  </div>
                                  <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                    <span>Docs Pending:</span> <strong style={{ color: "#EA580C" }}>{docsUnassigned}</strong>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div style={{ display: "flex", gap: 8, paddingTop: 10, borderTop: "1px solid #F1F5F9" }}>
                              <button
                                className="btn btn-secondary btn-sm"
                                style={{ flex: 1, fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                                onClick={() => {
                                  setCallerFilter("unassigned");
                                  setStageFilter("all");
                                  setSearchLeadQuery("");
                                  handleTabChange("cases");
                                }}
                              >
                                👁️ View Unassigned ({unassignedTcCases.length})
                              </button>
                              {unassignedTcCases.length > 0 && (
                                <button
                                  className="btn btn-primary btn-sm"
                                  style={{ fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", background: "#0d9488", color: "#fff", borderColor: "#0d9488" }}
                                  onClick={handleAutoDistributeLeads}
                                  title="Auto-distribute unassigned calling leads equally to online staff"
                                >
                                  ⚡ Assign
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Section: Complete Real-Time Calling Workflow Status Matrix */}
                  {(() => {
                    const dateFilteredTc = (tcData.queue || []).filter((item: any) =>
                      (isDateFiltered ? isItemDateInRange(getLeadActivityDate(item), panelStartDate, panelEndDate) : true) &&
                      matchesPanelBranch(item)
                    );

                    const callingStageDefs = [
                      { key: "fresh", name: "Fresh Applications", color: "#2563EB", bg: "#EFF6FF", desc: "Incoming leads awaiting first customer touchpoint", filterFn: (x: any) => {
                        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                        return !s || s === 'NEW_LEAD' || s === 'FRESH_LEAD' || s === 'PENDING' || s === 'TELECALLER_PENDING' || s === 'NEW' || s === 'UNASSIGNED';
                      }},
                      { key: "inprogress", name: "Calling In Progress", color: "#7C3AED", bg: "#F5F3FF", desc: "Active phone consultation & applicant verification", filterFn: (x: any) => {
                        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                        return s.includes('PROGRESS') || s.includes('CONNECT') || s.includes('CALLING') || s === 'INTERESTED';
                      }},
                      { key: "followup", name: "Follow-up Required", color: "#D97706", bg: "#FEF3C7", desc: "Applicant requested callback or line was busy", filterFn: (x: any) => {
                        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                        return s.includes('FOLLOW') || s.includes('CALL_BACK') || s.includes('CALLBACK') || s.includes('BUSY') || s.includes('RINGING');
                      }},
                      { key: "docspending", name: "Documents Pending", color: "#EA580C", bg: "#FFF7ED", desc: "Customer collecting PAN, Aadhaar or salary slip", filterFn: (x: any) => {
                        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                        return s.includes('DOC') || s === 'DOCUMENTS_PENDING' || s === 'DOCUMENTS_UPLOADED' || s === 'DOC_PENDING';
                      }},
                      { key: "senttocredit", name: "Forwarded to Credit", color: "#0D9488", bg: "#F0FDFA", desc: "Expedited application forwarded to Underwriting desk", filterFn: (x: any) => {
                        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                        return (s.includes('CREDIT') || s === 'SENT_TO_CREDIT' || s === 'TELECALLER_COMPLETED' || s === 'SANCTION' || s.includes('DISBURS') || s.includes('FCU') || s === 'QUALIFIED_TO_FCU' || s === 'SENT_TO_FCU') && !s.includes('REJECT');
                      }},
                      { key: "rejected", name: "Not Interested / Dropped", color: "#DC2626", bg: "#FEF2F2", desc: "Customer declined offer, unreachable or disqualified", filterFn: (x: any) => {
                        const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                        return s.includes('REJECT') || s.includes('NOT_INTERESTED') || s.includes('DECLINE') || s.includes('FRAUD') || s.includes('WRONG_NUMBER') || s.includes('NOT_REACHABLE') || s.includes('BLACKLIST');
                      }},
                    ];

                    return (
                      <div style={{ marginBottom: 24 }}>
                        <div style={{ fontWeight: 800, fontSize: "0.9375rem", marginBottom: 14, color: "#0F172A", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span>📊 Real-Time Calling Stage Matrix (All Leads in Indian Time)</span>
                            <span style={{ fontSize: "0.7rem", fontWeight: 700, padding: "2px 8px", borderRadius: 6, background: "#ECFDF5", color: "#065F46" }}>
                              Total: {dateFilteredTc.length} Leads
                            </span>
                          </div>
                          <span style={{ fontSize: "0.75rem", color: "#64748B" }}>Click any calling stage to jump to its awaiting queue</span>
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))", gap: 12 }}>
                          {callingStageDefs.map(def => {
                            const stageCases = dateFilteredTc.filter(def.filterFn);
                            const count = stageCases.length;
                            const unassignedStageCount = stageCases.filter((x: any) => !x.telecallerId || x.telecallerName === 'Unassigned').length;

                            return (
                              <div
                                key={def.key}
                                onClick={() => {
                                  setStageFilter(def.key);
                                  setCallerFilter("all");
                                  setSearchLeadQuery("");
                                  handleTabChange("cases");
                                }}
                                style={{
                                  background: "#FFFFFF",
                                  border: `1.5px solid ${stageFilter === def.key ? def.color : "#E2E8F0"}`,
                                  borderRadius: 12,
                                  padding: 16,
                                  boxShadow: stageFilter === def.key ? `0 4px 14px ${def.color}25` : "0 2px 6px rgba(0,0,0,0.02)",
                                  cursor: "pointer",
                                  transition: "all 0.15s ease",
                                  position: "relative",
                                  overflow: "hidden"
                                }}
                              >
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                                  <span style={{ fontSize: "0.75rem", fontWeight: 800, color: def.color, textTransform: "uppercase", letterSpacing: "0.03em" }}>
                                    {def.name}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: "0.6875rem",
                                      fontWeight: 800,
                                      padding: "2px 7px",
                                      borderRadius: 10,
                                      background: def.bg,
                                      color: def.color,
                                      border: `1px solid ${def.color}40`
                                    }}
                                  >
                                    {count}
                                  </span>
                                </div>

                                <div style={{ fontSize: "1.45rem", fontWeight: 900, color: "#0F172A", fontFamily: "var(--mono)" }}>
                                  {count}
                                </div>
                                <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4, minHeight: 32 }}>
                                  {def.desc}
                                </div>

                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, paddingTop: 8, borderTop: "1px solid #F1F5F9", fontSize: "0.7rem" }}>
                                  <span style={{ color: "#059669", fontWeight: 700 }}>
                                    Assigned: <strong>{count - unassignedStageCount}</strong>
                                  </span>
                                  <span style={{ color: unassignedStageCount > 0 ? "#DC2626" : "#64748B", fontWeight: 700 }}>
                                    Unassigned: <strong>{unassignedStageCount}</strong>
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Activity Log List */}
                  <div>
                    <div style={{ fontWeight: 800, fontSize: "0.9375rem", marginBottom: 12, color: "#0F172A", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span>Live Staff Calling Updates</span>
                      <span style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#059669", background: "#ECFDF5", padding: "2px 7px", borderRadius: 4 }}>
                        Live Feed
                      </span>
                    </div>

                    <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 10, overflow: "hidden" }}>
                      {(!tcData?.activityLogs || tcData.activityLogs.length === 0) ? (
                        <div style={{ color: "#94A3B8", fontSize: "0.8125rem", padding: 20, textAlign: "center" }}>
                          No call activity logged yet.
                        </div>
                      ) : (
                        (tcData.activityLogs || []).slice(0, 8).map((l: any, idx: number) => (
                          <div
                            key={l.id || idx}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              padding: "12px 16px",
                              borderBottom: idx < 7 ? "1px solid #F1F5F9" : "none",
                              fontSize: "0.8125rem"
                            }}
                          >
                            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                              <div style={{ width: 8, height: 8, borderRadius: "50%", background: l.action === "SENT_TO_FCU" ? "#059669" : l.action === "LEAD_REJECTED" ? "#EF4444" : "#0d9488" }} />
                              <div>
                                <div style={{ fontWeight: 700, color: "#0F172A" }}>
                                  <strong style={{ color: "#0d9488" }}>👤 {l.callerName}</strong> <span className="mono" style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700 }}>({l.callerId || `EMP-TC0${l.telecallerId || 1}`})</span> · <span style={{ color: "#334155" }}>{l.action.replace(/_/g, " ")}</span> · Lead: <span className="mono" style={{ color: "#059669" }}>{l.leadNumber}</span> ({l.customerName})
                                </div>
                                <div style={{ fontSize: "0.75rem", color: "#475569", marginTop: 2 }}>{l.details}</div>
                              </div>
                            </div>
                            <span className="mono" style={{ fontSize: "0.72rem", color: "#94A3B8" }}>{l.time}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Field Operations Overview */}
              {panelKey === "field" && fieldData && (
                <div>
                  <div style={{ marginBottom: 24 }}>
                    <div style={{ fontWeight: 800, fontSize: "0.9375rem", marginBottom: 14, color: "#0F172A", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span>Field Visit Staff &amp; Assigned Checks</span>
                      <span style={{ fontSize: "0.75rem", color: "#64748B" }}>Click on any field agent to view their reports</span>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 14 }}>
                      {filteredFieldRoster.map((c: any) => (
                        <div
                          key={c.id}
                          style={{
                            background: "#FFFFFF",
                            border: "1px solid #E2E8F0",
                            borderRadius: 12,
                            padding: 16,
                            boxShadow: "0 2px 6px rgba(0,0,0,0.02)",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "space-between",
                            gap: 12
                          }}
                        >
                          <div>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                <div
                                  style={{
                                    width: 38,
                                    height: 38,
                                    borderRadius: "50%",
                                    background: "#ECFDF5",
                                    border: "1.5px solid #A7F3D0",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    fontSize: "0.85rem",
                                    fontWeight: 800,
                                    color: "#059669"
                                  }}
                                >
                                  {c.name.slice(0, 2).toUpperCase()}
                                </div>
                                <div>
                                  <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>{c.name}</div>
                                  <div style={{ fontSize: "0.72rem", color: "#64748B" }}>{c.email}</div>
                                </div>
                              </div>
                              <Bdg t={c.status} />
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 14, background: "#F8FAFC", padding: "10px 12px", borderRadius: 8, border: "1px solid #F1F5F9" }}>
                              <div>
                                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Assigned Visits</div>
                                <div style={{ fontSize: "1.0625rem", fontWeight: 800, color: "#0F172A", marginTop: 2 }}>{c.assigned}</div>
                              </div>
                              <div>
                                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Positive Verified</div>
                                <div style={{ fontSize: "1.0625rem", fontWeight: 800, color: "#059669", marginTop: 2 }}>{c.closed} ({c.perf}%)</div>
                              </div>
                            </div>

                            <div style={{ marginTop: 10, fontSize: "0.72rem", color: "#64748B", display: "flex", justifyContent: "space-between" }}>
                              <span>Agent ID: <strong style={{ color: "#059669" }}>{c.id}</strong></span>
                              <span>Last: <strong style={{ color: "#0F172A" }}>{c.lastActive}</strong></span>
                            </div>
                          </div>

                          <div style={{ display: "flex", gap: 8, paddingTop: 10, borderTop: "1px solid #F1F5F9" }}>
                            <button
                              className="btn btn-secondary btn-sm"
                              style={{ flex: 1, fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                              onClick={() => {
                                setFieldAgentFilter(String(c.dbId));
                                setTab("cases");
                              }}
                            >
                              👁️ View Reports ({c.assigned})
                            </button>

                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Field Live Geo Logs */}
                  <div>
                    <div style={{ fontWeight: 800, fontSize: "0.9375rem", marginBottom: 12, color: "#0F172A", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span>Live Field Visit Updates &amp; Reports Logs</span>
                      <span style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#059669", background: "#ECFDF5", padding: "2px 7px", borderRadius: 4 }}>
                        Live Feed
                      </span>
                    </div>

                    <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 10, overflow: "hidden" }}>
                      {(!fieldData?.activityLogs || fieldData.activityLogs.length === 0) ? (
                        <div style={{ color: "#94A3B8", fontSize: "0.8125rem", padding: 20, textAlign: "center" }}>
                          No field verification events logged yet.
                        </div>
                      ) : (
                        (fieldData.activityLogs || []).slice(0, 8).map((l: any, idx: number) => (
                          <div
                            key={l.id || idx}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              padding: "12px 16px",
                              borderBottom: idx < 7 ? "1px solid #F1F5F9" : "none",
                              fontSize: "0.8125rem"
                            }}
                          >
                            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                              <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#059669" }} />
                              <div>
                                <div style={{ fontWeight: 700, color: "#0F172A" }}>
                                  <strong style={{ color: "#059669" }}>👤 {l.agentName}</strong> <span className="mono" style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700 }}>({l.agentEmpId})</span> · <span style={{ color: "#334155" }}>{l.action.replace(/_/g, " ")}</span> · Lead: <span className="mono" style={{ color: "#059669" }}>{l.leadNumber}</span> ({l.customerName})
                                </div>
                                <div style={{ fontSize: "0.75rem", color: "#475569", marginTop: 2 }}>{l.details}</div>
                              </div>
                            </div>
                            <span className="mono" style={{ fontSize: "0.72rem", color: "#94A3B8" }}>{l.time}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* FCU Verification Overview */}
              {(panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") && fcuData && (() => {
                const allQ = (fcuData.queue || []).filter((q: any) => matchesPanelBranch(q));
                const dateFilteredQ = isDateFiltered
                  ? allQ.filter((q: any) => isItemDateInRange(getLeadActivityDate(q), panelStartDate, panelEndDate))
                  : allQ;

                const unassignedCasesInDate = dateFilteredQ.filter((q: any) => !q.officerId && (!q.reviewedBy || q.officerName === "Unassigned"));

                const stageDefinitions = FCU_STATUS_DEFINITIONS.map(def => ({
                  key: def.key,
                  title: def.name,
                  icon: def.key === 'SENT_TO_FCU' ? '📥' :
                        def.key === 'FCU_PENDING' ? '⏳' :
                        def.key === 'FCU_IN_PROGRESS' ? '🧐' :
                        def.key === 'FCU_APPROVED' ? '✅' :
                        def.key === 'FCU_REJECTED' ? '❌' :
                        def.key === 'FCU_FIELD_VERIFICATION' ? '🗺️' :
                        def.key === 'FCU_FIELD_WAIVE' ? '🛡️' :
                        def.key === 'SENT_TO_CREDIT_BY_FCU' ? '🚀' :
                        def.key === 'SENT_TO_CREDIT' ? '🏦' : '🔄',
                  color: def.color,
                  bg: def.bg,
                  border: def.border,
                  desc: def.desc,
                  filterFn: (s: string) => s.toUpperCase().trim() === def.key
                }));

                return (
                  <div>
                    {/* Smart FCU Case Distribution Rules Banner */}
                    <div
                      style={{
                        background: "linear-gradient(135deg, #f0fdfa 0%, #F0FDF4 100%)",
                        border: "1px solid #99f6e4",
                        borderRadius: 12,
                        padding: "16px 20px",
                        marginBottom: 20,
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 16
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                          <span style={{ fontSize: "1.1rem" }}>⚡</span>
                          <span style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                            How Credit Verification Cases Are Distributed
                          </span>
                          <span style={{ fontSize: "0.6875rem", fontWeight: 800, background: "#DCFCE7", color: "#166534", padding: "2px 8px", borderRadius: 12, border: "1px solid #BBF7D0" }}>
                            Active Policy
                          </span>
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "#475569", lineHeight: 1.5 }}>
                          <strong>1. Equal Workload Sharing:</strong> Unassigned Credit cases are distributed equally among active ONLINE Credit Underwriters based on lowest active workload.<br />
                          <strong>2. Offline Protection:</strong> If all Credit Officers are offline, cases strictly remain in queue until an officer comes online.<br />
                          <strong>3. Master Admin Override:</strong> Admin can manually assign or reassign any Credit case to any officer anytime (even if offline).
                        </div>
                      </div>
                      {unassignedCasesInDate.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={fcuDistributing}
                          onClick={handleAutoDistributeFcuCases}
                          style={{
                            background: "linear-gradient(135deg, #7C3AED 0%, #0d9488 60%, #042f2e 100%)",
                            color: "#FFFFFF",
                            border: "1px solid #0d9488",
                            fontWeight: 800,
                            fontSize: "0.75rem",
                            padding: "8px 14px",
                            borderRadius: 8,
                            cursor: fcuDistributing ? "wait" : "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            boxShadow: "0 4px 12px rgba(124, 58, 237, 0.25)"
                          }}
                        >
                          <span>⚡</span>
                          <span>{fcuDistributing ? "Distributing..." : `Auto-Distribute (${unassignedCasesInDate.length} Unassigned)`}</span>
                        </button>
                      )}
                    </div>

                    {/* Section: FCU Officers & Workload Roster */}
                    <div style={{ marginBottom: 24 }}>
                      <div style={{ fontWeight: 800, fontSize: "0.9375rem", marginBottom: 14, color: "#0F172A", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span>👥 Credit Underwriters &amp; Document Verification Desks</span>
                          {(panelStartDate || panelEndDate) && (
                            <span style={{ fontSize: "0.7rem", fontWeight: 700, padding: "2px 8px", borderRadius: 6, background: "#99f6e4", color: "#042f2e" }}>
                              Filtered in Indian Standard Time (IST)
                            </span>
                          )}
                        </div>
                        <span style={{ fontSize: "0.75rem", color: "#64748B" }}>Click any Credit Underwriter to view their assigned verification cases</span>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 14 }}>
                        {filteredFcuRoster.map((c: any) => {
                          const presence = c.presenceStatus || c.currentStatus || "OFFLINE";
                          const isOnline = presence === "ONLINE";
                          const isIdle = presence === "IDLE";

                          // Calculate dynamic cases for this officer matching the active date filter
                          const offCasesInDate = dateFilteredQ.filter((q: any) =>
                            (q.officerId && String(q.officerId) === String(c.dbId || c.id)) ||
                            (q.reviewedBy && (q.reviewedBy === c.name || q.reviewedBy.toLowerCase().includes(c.name.toLowerCase()) || String(q.reviewedBy) === String(c.dbId || c.id))) ||
                            (q.officerName && q.officerName.toLowerCase() === c.name.toLowerCase())
                          );
                          const offAssignedCount = offCasesInDate.length;
                          const offClosedCount = offCasesInDate.filter((x: any) =>
                            ['FCU_APPROVED', 'SENT_TO_CREDIT_BY_FCU', 'SENT_TO_CREDIT'].includes(String(x.rawStatus || x.stage || x.status || '').toUpperCase())
                          ).length;
                          const offPerf = offAssignedCount > 0 ? Math.min(100, Math.round((offClosedCount / offAssignedCount) * 100)) : 100;

                          return (
                            <div
                              key={c.id}
                              style={{
                                background: "#FFFFFF",
                                border: isOnline ? "1.5px solid #10B981" : isIdle ? "1px solid #FDE68A" : "1px solid #E2E8F0",
                                borderRadius: 12,
                                padding: 16,
                                boxShadow: isOnline ? "0 4px 12px rgba(16, 185, 129, 0.08)" : "0 2px 6px rgba(0,0,0,0.02)",
                                display: "flex",
                                flexDirection: "column",
                                justifyContent: "space-between",
                                gap: 12
                              }}
                            >
                              <div>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                    <div
                                      style={{
                                        width: 38,
                                        height: 38,
                                        borderRadius: "50%",
                                        background: isOnline ? "#ECFDF5" : isIdle ? "#FFFBEB" : "#F1F5F9",
                                        border: `1.5px solid ${isOnline ? "#10B981" : isIdle ? "#F59E0B" : "#CBD5E1"}`,
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        fontSize: "0.85rem",
                                        fontWeight: 800,
                                        color: isOnline ? "#059669" : isIdle ? "#D97706" : "#64748B"
                                      }}
                                    >
                                      {c.name.slice(0, 2).toUpperCase()}
                                    </div>
                                    <div>
                                      <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A", display: "flex", alignItems: "center", gap: 6 }}>
                                        <span>{c.name}</span>
                                        {c.status === "Locked" && (
                                          <span style={{ fontSize: "0.625rem", padding: "1px 5px", borderRadius: 4, background: "#FEE2E2", color: "#DC2626", fontWeight: 700 }}>
                                            Locked
                                          </span>
                                        )}
                                      </div>
                                      <div style={{ fontSize: "0.72rem", color: "#64748B" }}>{c.email}</div>
                                    {c.branchName && (
                                      <div style={{ marginTop: 3 }}>
                                        <span style={{
                                          fontSize: "0.68rem",
                                          fontWeight: 600,
                                          color: "#0f766e",
                                          background: "#f0fdfa",
                                          border: "1px solid #99f6e4",
                                          borderRadius: 4,
                                          padding: "1px 6px",
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: 3
                                        }}>
                                          🏢 {c.branchName}
                                        </span>
                                      </div>
                                    )}
                                    </div>
                                  </div>

                                  <span
                                    className={`badge ${isOnline ? "b-green" : isIdle ? "b-yellow" : "b-gray"}`}
                                    style={{ fontSize: "0.6875rem", fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 5 }}
                                  >
                                    <span
                                      className={isOnline ? "pulse-dot" : ""}
                                      style={{
                                        width: 6,
                                        height: 6,
                                        borderRadius: "50%",
                                        background: isOnline ? "#10B981" : isIdle ? "#F59E0B" : "#94A3B8"
                                      }}
                                    />
                                    {presence}
                                  </span>
                                </div>

                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 14, background: "#F8FAFC", padding: "10px 12px", borderRadius: 8, border: "1px solid #F1F5F9" }}>
                                  <div>
                                    <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Assigned Cases</div>
                                    <div style={{ fontSize: "1.0625rem", fontWeight: 800, color: "#0F172A", marginTop: 2, fontFamily: "var(--mono)" }}>{offAssignedCount}</div>
                                  </div>
                                  <div>
                                    <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Passed &amp; Forwarded</div>
                                    <div style={{ fontSize: "1.0625rem", fontWeight: 800, color: "#059669", marginTop: 2, fontFamily: "var(--mono)" }}>{offClosedCount} ({offPerf}%)</div>
                                  </div>
                                </div>

                                {/* Live Complete Stage Breakdown for this FCU Officer */}
                                <div style={{ marginTop: 12, background: "#f0fdfa", borderRadius: 8, padding: "8px 10px", border: "1px solid #EDE9FE" }}>
                                  <div style={{ fontSize: "0.6875rem", fontWeight: 800, color: "#0d9488", marginBottom: 6, display: "flex", justifyContent: "space-between" }}>
                                    <span>Live Credit Status Breakdown</span>
                                    <span style={{ color: "#7C3AED" }}>{offAssignedCount} Leads</span>
                                  </div>
                                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, fontSize: "0.6875rem" }}>
                                    {CREDIT_STATUS_DEFINITIONS.map(def => {
                                      const cnt = offCasesInDate.filter((x: any) => String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim() === def.key).length;
                                      return (
                                        <div key={def.key} style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                          <span style={{ maxWidth: 105, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={def.name}>{def.name}:</span>
                                          <strong style={{ color: cnt > 0 ? def.color : "#94A3B8" }}>{cnt}</strong>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>

                                <div style={{ marginTop: 10, fontSize: "0.72rem", color: "#64748B", display: "flex", justifyContent: "space-between" }}>
                                  <span>Emp ID: <strong style={{ color: "#7C3AED" }}>{c.id}</strong></span>
                                  <span>Last: <strong style={{ color: "#0F172A" }}>{c.lastActive}</strong></span>
                                </div>
                              </div>

                              <div style={{ display: "flex", gap: 8, paddingTop: 10, borderTop: "1px solid #F1F5F9" }}>
                                <button
                                  className="btn btn-secondary btn-sm"
                                  style={{ flex: 1, fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                                  onClick={() => {
                                    setFcuOfficerFilter(String(c.dbId || c.id));
                                    setFcuStageFilter("all");
                                    setFcuSearchQuery("");
                                    handleTabChange("cases");
                                  }}
                                >
                                  👁️ View Leads ({offAssignedCount})
                                </button>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  style={{ color: "#7C3AED", background: "#f0fdfa", border: "1px solid #99f6e4", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                                  onClick={() => {
                                    setResetPassM(c);
                                    setNewPassword(`FriendlySalary@${new Date().getFullYear()}`);
                                  }}
                                  title="Reset Login Password"
                                >
                                  🔑 Pass
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {/* Unassigned FCU Leads Card */}
                        <div
                          style={{
                            background: unassignedCasesInDate.length > 0 ? "#FFFBEB" : "#FFFFFF",
                            border: unassignedCasesInDate.length > 0 ? "1.5px solid #F59E0B" : "1px solid #E2E8F0",
                            borderRadius: 12,
                            padding: 16,
                            boxShadow: unassignedCasesInDate.length > 0 ? "0 4px 12px rgba(245, 158, 11, 0.1)" : "0 2px 6px rgba(0,0,0,0.02)",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "space-between",
                            gap: 12
                          }}
                        >
                          <div>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                <div
                                  style={{
                                    width: 38,
                                    height: 38,
                                    borderRadius: "50%",
                                    background: "#FEF3C7",
                                    border: "1.5px solid #F59E0B",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    fontSize: "1rem",
                                    fontWeight: 800,
                                    color: "#D97706"
                                  }}
                                >
                                  ⚡
                                </div>
                                <div>
                                  <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                                    Unassigned FCU Pool
                                  </div>
                                  <div style={{ fontSize: "0.72rem", color: "#64748B" }}>Cases awaiting officer allocation</div>
                                </div>
                              </div>

                              <span
                                style={{
                                  fontSize: "0.6875rem",
                                  fontWeight: 800,
                                  padding: "3px 8px",
                                  borderRadius: 12,
                                  background: unassignedCasesInDate.length > 0 ? "#FEE2E2" : "#DCFCE7",
                                  color: unassignedCasesInDate.length > 0 ? "#DC2626" : "#166534",
                                  border: `1px solid ${unassignedCasesInDate.length > 0 ? "#FECACA" : "#BBF7D0"}`
                                }}
                              >
                                {unassignedCasesInDate.length > 0 ? `⚠️ ${unassignedCasesInDate.length} Unallocated` : "✅ All Assigned"}
                              </span>
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 14, background: "#FFFFFF", padding: "10px 12px", borderRadius: 8, border: "1px solid #F1F5F9" }}>
                              <div>
                                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Unassigned Total</div>
                                <div style={{ fontSize: "1.0625rem", fontWeight: 800, color: unassignedCasesInDate.length > 0 ? "#DC2626" : "#0F172A", marginTop: 2, fontFamily: "var(--mono)" }}>
                                  {unassignedCasesInDate.length}
                                </div>
                              </div>
                              <div>
                                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Auto Load Balance</div>
                                <div style={{ fontSize: "0.8125rem", fontWeight: 700, color: "#059669", marginTop: 4 }}>
                                  ⚡ Active Online
                                </div>
                              </div>
                            </div>

                            <div style={{ marginTop: 12, background: "#FFFDF5", borderRadius: 8, padding: "8px 10px", border: "1px solid #FEF3C7" }}>
                              <div style={{ fontSize: "0.6875rem", fontWeight: 800, color: "#92400E", marginBottom: 6 }}>
                                Unassigned Stage Distribution
                              </div>
                              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, fontSize: "0.6875rem" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                  <span>Fresh / Sent:</span> <strong style={{ color: "#7C3AED" }}>{unassignedCasesInDate.filter((x: any) => ['sent_to_fcu', 'fcu_pending'].includes(String(x.rawStatus || x.stage || x.status || '').toLowerCase())).length}</strong>
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                  <span>Under Review:</span> <strong style={{ color: "#2563EB" }}>{unassignedCasesInDate.filter((x: any) => ['fcu_in_progress', 'fcu_review', 'fcu_verification'].includes(String(x.rawStatus || x.stage || x.status || '').toLowerCase())).length}</strong>
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                  <span>Credit Hold:</span> <strong style={{ color: "#D97706" }}>{unassignedCasesInDate.filter((x: any) => String(x.rawStatus || x.stage || x.status || '').toLowerCase().includes('hold')).length}</strong>
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                  <span>Other Stages:</span> <strong style={{ color: "#475569" }}>{unassignedCasesInDate.filter((x: any) => !['sent_to_fcu', 'fcu_pending', 'fcu_in_progress', 'fcu_review', 'fcu_verification'].includes(String(x.rawStatus || x.stage || x.status || '').toLowerCase()) && !String(x.rawStatus || x.stage || x.status || '').toLowerCase().includes('hold')).length}</strong>
                                </div>
                              </div>
                            </div>
                          </div>

                          <div style={{ display: "flex", gap: 8, paddingTop: 10, borderTop: "1px solid #F1F5F9" }}>
                            <button
                              className="btn btn-secondary btn-sm"
                              style={{ flex: 1, fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                              onClick={() => {
                                setFcuOfficerFilter("unassigned");
                                setFcuStageFilter("all");
                                setFcuSearchQuery("");
                                handleTabChange("cases");
                              }}
                            >
                              👁️ View Unassigned ({unassignedCasesInDate.length})
                            </button>
                            {unassignedCasesInDate.length > 0 && (
                              <button
                                className="btn btn-primary btn-sm"
                                style={{ fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", background: "#7C3AED", color: "#fff", borderColor: "#7C3AED" }}
                                onClick={handleAutoDistributeFcuCases}
                                title="Auto-distribute unassigned Credit cases equally to online officers"
                              >
                                ⚡ Assign
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Section: Complete Real-Time Credit Workflow Status Matrix */}
                    <div style={{ marginBottom: 24 }}>
                      <div style={{ fontWeight: 800, fontSize: "0.9375rem", marginBottom: 14, color: "#0F172A", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span>📊 Real-Time Credit Stage Matrix (All Leads in Indian Time)</span>
                          <span style={{ fontSize: "0.7rem", fontWeight: 700, padding: "2px 8px", borderRadius: 6, background: "#ECFDF5", color: "#065F46" }}>
                            Total: {dateFilteredQ.length} Leads
                          </span>
                        </div>
                        <span style={{ fontSize: "0.75rem", color: "#64748B" }}>Click any verification stage to jump to its awaiting queue</span>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))", gap: 12 }}>
                        {stageDefinitions.map(def => {
                          const stageCases = dateFilteredQ.filter((item: any) =>
                            def.filterFn(String(item.rawStatus || item.stage || item.status || '').toLowerCase())
                          );
                          const count = stageCases.length;
                          const unassignedStageCount = stageCases.filter((x: any) => !x.officerId && (!x.reviewedBy || x.officerName === 'Unassigned')).length;

                          return (
                            <div
                              key={def.key}
                              onClick={() => {
                                setFcuStageFilter(def.key);
                                setFcuOfficerFilter("all");
                                setFcuSearchQuery("");
                                handleTabChange("cases");
                              }}
                              style={{
                                background: "#FFFFFF",
                                border: `1px solid ${count > 0 ? def.border : "#E2E8F0"}`,
                                borderLeft: `4px solid ${def.color}`,
                                borderRadius: 10,
                                padding: "12px 14px",
                                boxShadow: "0 2px 6px rgba(0,0,0,0.02)",
                                display: "flex",
                                flexDirection: "column",
                                justifyContent: "space-between",
                                gap: 10,
                                cursor: "pointer",
                                transition: "all 0.15s ease",
                              }}
                            >
                              <div>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 4 }}>
                                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                    <span style={{ fontSize: "1.1rem" }}>{def.icon}</span>
                                    <span style={{ fontWeight: 800, fontSize: "0.8125rem", color: "#0F172A" }}>
                                      {def.title}
                                    </span>
                                  </div>
                                  <span
                                    style={{
                                      fontSize: "1.2rem",
                                      fontWeight: 900,
                                      fontFamily: "var(--mono)",
                                      color: count > 0 ? def.color : "#94A3B8",
                                      lineHeight: 1
                                    }}
                                  >
                                    {count}
                                  </span>
                                </div>
                                <div style={{ fontSize: "0.7rem", color: "#64748B", lineHeight: 1.3 }}>
                                  {def.desc}
                                </div>

                                {/* Officer breakdown tags */}
                                <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 8 }}>
                                  {filteredFcuRoster.map((off: any) => {
                                    const offCount = stageCases.filter((x: any) =>
                                      (x.officerId && String(x.officerId) === String(off.dbId || off.id)) ||
                                      (x.reviewedBy && (x.reviewedBy === off.name || x.reviewedBy.toLowerCase().includes(off.name.toLowerCase()) || String(x.reviewedBy) === String(off.dbId || off.id))) ||
                                      (x.officerName && x.officerName.toLowerCase() === off.name.toLowerCase())
                                    ).length;
                                    return (
                                      <span key={off.id} style={{ fontSize: "0.625rem", fontWeight: 700, padding: "2px 5px", borderRadius: 4, background: "#f0fdfa", color: "#7C3AED", border: "1px solid #EDE9FE" }}>
                                        {off.name}: {offCount}
                                      </span>
                                    );
                                  })}
                                  {unassignedStageCount > 0 && (
                                    <span style={{ fontSize: "0.625rem", fontWeight: 700, padding: "2px 5px", borderRadius: 4, background: "#FEF2F2", color: "#DC2626", border: "1px solid #FECACA" }}>
                                      Unassigned: {unassignedStageCount}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Credit Decisioning Overview */}
              {(panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") && creditData && (() => {
                const allQ = (creditData.queue || []).filter((q: any) => matchesPanelBranch(q));
                const dateFilteredQ = isDateFiltered
                  ? allQ.filter((q: any) => isItemDateInRange(getLeadActivityDate(q), panelStartDate, panelEndDate))
                  : allQ;

                const unassignedCasesInDate = dateFilteredQ.filter((q: any) => !q.creditManagerId || q.creditManagerName === "Unassigned");

                const stageDefinitions = [
                  {
                    key: "sent_to_credit",
                    title: "Fresh / Sent to Sanction",
                    icon: "📥",
                    color: "#0d9488",
                    bg: "#f0fdfa",
                    border: "#99f6e4",
                    desc: "New leads & cases passed by Telecaller / Credit",
                    filterFn: (s: string) => ['sent_to_sanction', 'sent_to_credit', 'sent_to_credit_by_fcu', 'sent_to_credit_by_telecaller'].includes(s)
                  },
                  {
                    key: "credit_review",
                    title: "Under Credit Review",
                    icon: "🧐",
                    color: "#2563EB",
                    bg: "#EFF6FF",
                    border: "#BFDBFE",
                    desc: "Credit manager assessment & bureau evaluation",
                    filterFn: (s: string) => ['credit_review', 'credit_pending', 'credit_in_progress'].includes(s)
                  },
                  {
                    key: "hold",
                    title: "Sanction / Credit On Hold",
                    icon: "⏸️",
                    color: "#D97706",
                    bg: "#FEF3C7",
                    border: "#FDE68A",
                    desc: "Underwriter hold / awaiting customer docs",
                    filterFn: (s: string) => (s.includes('hold') || s.includes('fcu_by_credit')) && !s.includes('reject')
                  },
                  {
                    key: "cam_saved",
                    title: "CAM Saved / Prepared",
                    icon: "📊",
                    color: "#7C3AED",
                    bg: "#F5F3FF",
                    border: "#99f6e4",
                    desc: "Credit Appraisal Memo & salary calculation ready",
                    filterFn: (s: string) => s === 'cam_saved'
                  },
                  {
                    key: "cam_approved",
                    title: "CAM Approved",
                    icon: "📋",
                    color: "#4F46E5",
                    bg: "#EEF2FF",
                    border: "#C7D2FE",
                    desc: "Loan appraisal approved for sanction",
                    filterFn: (s: string) => ['cam_approved', 'proceed_to_cam', 'cam_pending'].includes(s)
                  },
                  {
                    key: "sanction_sent",
                    title: "Sanction Letter Sent",
                    icon: "📜",
                    color: "#0891B2",
                    bg: "#ECFEFF",
                    border: "#A5F3FC",
                    desc: "Sanction letter generated and sent to customer",
                    filterFn: (s: string) => ['sanction_sent', 'sanction_pending'].includes(s)
                  },
                  {
                    key: "sanction_accepted",
                    title: "Sanction Accepted",
                    icon: "🤝",
                    color: "#059669",
                    bg: "#ECFDF5",
                    border: "#A7F3D0",
                    desc: "Customer accepted sanction offer & loan terms",
                    filterFn: (s: string) => ['sanction_accepted', 'sanction_approved'].includes(s)
                  },
                  {
                    key: "agreement",
                    title: "Loan Agreement Signed",
                    icon: "✍️",
                    color: "#1D4ED8",
                    bg: "#EFF6FF",
                    border: "#BFDBFE",
                    desc: "Digital agreement OTP / e-Signed by applicant",
                    filterFn: (s: string) => s.includes('agreement') && !s.includes('reject')
                  },
                  {
                    key: "video_kyc",
                    title: "Video KYC Verified",
                    icon: "📹",
                    color: "#9333EA",
                    bg: "#f0fdfa",
                    border: "#E9D5FF",
                    desc: "Facial liveness & live video recording approved",
                    filterFn: (s: string) => s.includes('video_kyc') && !s.includes('reject')
                  },
                  {
                    key: "enach_active",
                    title: "eNACH Mandate Active",
                    icon: "⚡",
                    color: "#0D9488",
                    bg: "#F0FDFA",
                    border: "#99F6E4",
                    desc: "Auto-debit recurring mandate active & live",
                    filterFn: (s: string) => s === 'enach_active'
                  },
                  {
                    key: "enach_pending",
                    title: "eNACH Mandate Pending",
                    icon: "⏳",
                    color: "#EA580C",
                    bg: "#FFF7ED",
                    border: "#FFEDD5",
                    desc: "Bank netbanking / debit card auth pending",
                    filterFn: (s: string) => ['enach_pending', 'enach_sent', 'enach_accepted', 'enach_failed'].includes(s)
                  },
                  {
                    key: "disbursed",
                    title: "Disbursed / Payout Handover",
                    icon: "💰",
                    color: "#16A34A",
                    bg: "#F0FDF4",
                    border: "#BBF7D0",
                    desc: "Sent to Accounts / Funds transferred to customer",
                    filterFn: (s: string) => ['disbursed', 'sent_to_accounts', 'sent_to_account', 'disbursement_pending', 'disbursement_initiated', 'funds_transferred'].includes(s)
                  },
                  {
                    key: "rejected",
                    title: "Credit Rejected / Declined",
                    icon: "❌",
                    color: "#DC2626",
                    bg: "#FEF2F2",
                    border: "#FECACA",
                    desc: "Application declined due to high risk or criteria",
                    filterFn: (s: string) => s.includes('reject') || s.includes('fraud')
                  }
                ];

                return (
                  <div>
                    {/* Smart Credit Case Distribution Rules Banner */}
                    <div
                      style={{
                        background: "linear-gradient(135deg, #f0fdfa 0%, #F0FDF4 100%)",
                        border: "1px solid #99f6e4",
                        borderRadius: 12,
                        padding: "16px 20px",
                        marginBottom: 20,
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 16
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                          <span style={{ fontSize: "1.1rem" }}>⚡</span>
                          <span style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                            How Credit Cases Are Distributed
                          </span>
                          <span style={{ fontSize: "0.6875rem", fontWeight: 800, background: "#DCFCE7", color: "#166534", padding: "2px 8px", borderRadius: 12, border: "1px solid #BBF7D0" }}>
                            Active Policy
                          </span>
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "#475569", lineHeight: 1.5 }}>
                          <strong>1. Equal Workload Sharing:</strong> Unassigned credit cases (sent to credit / hold / CAM saved) are distributed equally among active ONLINE underwriters based on lowest active workload.<br />
                          <strong>2. Offline Protection:</strong> If all Credit Managers are offline, unassigned cases strictly remain in awaiting until an underwriter comes online.<br />
                          <strong>3. Master Admin Override:</strong> Admin can manually assign or reassign any credit case to any underwriter anytime (even if offline).
                        </div>
                      </div>
                      {unassignedCasesInDate.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={distributing}
                          onClick={handleAutoDistributeCreditCases}
                          style={{
                            background: "linear-gradient(135deg, #0d9488 0%, #0f766e 60%, #042f2e 100%)",
                            color: "#FFFFFF",
                            border: "1px solid #0d9488",
                            fontWeight: 800,
                            fontSize: "0.75rem",
                            padding: "8px 14px",
                            borderRadius: 8,
                            cursor: distributing ? "wait" : "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            boxShadow: "0 4px 12px rgba(91, 33, 182, 0.25)"
                          }}
                        >
                          <span>⚡</span>
                          <span>{distributing ? "Distributing..." : `Auto-Distribute (${unassignedCasesInDate.length} Unassigned)`}</span>
                        </button>
                      )}
                    </div>

                    {/* Section: Credit Underwriters & Workload Roster */}
                    <div style={{ marginBottom: 24 }}>
                      <div style={{ fontWeight: 800, fontSize: "0.9375rem", marginBottom: 14, color: "#0F172A", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span>👥 Credit Managers &amp; Underwriting Desks</span>
                          {(panelStartDate || panelEndDate) && (
                            <span style={{ fontSize: "0.7rem", fontWeight: 700, padding: "2px 8px", borderRadius: 6, background: "#99f6e4", color: "#042f2e" }}>
                              Filtered in Indian Standard Time (IST)
                            </span>
                          )}
                        </div>
                        <span style={{ fontSize: "0.75rem", color: "#64748B" }}>Click any underwriter to view their assigned credit leads</span>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 14 }}>
                        {effectiveCreditRoster.map((c: any) => {
                          const presence = c.presenceStatus || c.currentStatus || "OFFLINE";
                          const isOnline = presence === "ONLINE";
                          const isIdle = presence === "IDLE";

                          // Calculate dynamic cases for this manager matching the active date filter
                          const mgrCasesInDate = dateFilteredQ.filter((q: any) =>
                            String(q.creditManagerId) === String(c.dbId) ||
                            (q.creditManagerName && q.creditManagerName.toLowerCase() === c.name.toLowerCase())
                          );

                          const mgrAssignedCount = mgrCasesInDate.length;
                          const mgrClosedCount = mgrCasesInDate.filter((x: any) =>
                            ['SANCTION_APPROVED', 'SANCTION_ACCEPTED', 'DISBURSED', 'SENT_TO_ACCOUNTS', 'CREDIT_APPROVED'].includes(String(x.rawStatus || x.stage || x.status || '').toUpperCase())
                          ).length;
                          const mgrPerf = mgrAssignedCount > 0 ? Math.min(100, Math.round((mgrClosedCount / mgrAssignedCount) * 100)) : 100;

                          // Stage counts for this manager (default 0 if empty)
                          const freshCount = mgrCasesInDate.filter((x: any) => ['sent_to_credit', 'sent_to_credit_by_fcu', 'sent_to_credit_by_telecaller', 'new_lead', 'telecaller_pending', 'pending'].includes(String(x.rawStatus || x.stage || x.status || '').toLowerCase())).length;
                          const reviewCount = mgrCasesInDate.filter((x: any) => ['credit_review', 'credit_pending', 'credit_in_progress'].includes(String(x.rawStatus || x.stage || x.status || '').toLowerCase())).length;
                          const holdCount = mgrCasesInDate.filter((x: any) => String(x.rawStatus || x.stage || x.status || '').toLowerCase().includes('hold')).length;
                          const camSavedCount = mgrCasesInDate.filter((x: any) => String(x.rawStatus || x.stage || x.status || '').toLowerCase() === 'cam_saved').length;
                          const camApprovedCount = mgrCasesInDate.filter((x: any) => ['cam_approved', 'proceed_to_cam'].includes(String(x.rawStatus || x.stage || x.status || '').toLowerCase())).length;
                          const sanctionPendingCount = mgrCasesInDate.filter((x: any) => ['sanction_sent', 'sanction_pending'].includes(String(x.rawStatus || x.stage || x.status || '').toLowerCase())).length;
                          const sanctionAcceptedCount = mgrCasesInDate.filter((x: any) => ['sanction_accepted', 'sanction_approved'].includes(String(x.rawStatus || x.stage || x.status || '').toLowerCase())).length;
                          const agreementCount = mgrCasesInDate.filter((x: any) => String(x.rawStatus || x.stage || x.status || '').toLowerCase().includes('agreement')).length;
                          const videoKycCount = mgrCasesInDate.filter((x: any) => String(x.rawStatus || x.stage || x.status || '').toLowerCase().includes('video_kyc')).length;
                          const enachActiveCount = mgrCasesInDate.filter((x: any) => String(x.rawStatus || x.stage || x.status || '').toLowerCase() === 'enach_active').length;
                          const disbursedCount = mgrCasesInDate.filter((x: any) => ['disbursed', 'sent_to_accounts', 'sent_to_account', 'funds_transferred'].includes(String(x.rawStatus || x.stage || x.status || '').toLowerCase())).length;
                          const rejectedCount = mgrCasesInDate.filter((x: any) => String(x.rawStatus || x.stage || x.status || '').toLowerCase().includes('reject')).length;

                          return (
                            <div
                              key={c.id}
                              style={{
                                background: "#FFFFFF",
                                border: isOnline ? "1.5px solid #10B981" : isIdle ? "1px solid #FDE68A" : "1px solid #E2E8F0",
                                borderRadius: 12,
                                padding: 16,
                                boxShadow: isOnline ? "0 4px 12px rgba(16, 185, 129, 0.08)" : "0 2px 6px rgba(0,0,0,0.02)",
                                display: "flex",
                                flexDirection: "column",
                                justifyContent: "space-between",
                                gap: 12
                              }}
                            >
                              <div>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                    <div
                                      style={{
                                        width: 38,
                                        height: 38,
                                        borderRadius: "50%",
                                        background: isOnline ? "#ECFDF5" : isIdle ? "#FFFBEB" : "#F1F5F9",
                                        border: `1.5px solid ${isOnline ? "#10B981" : isIdle ? "#F59E0B" : "#CBD5E1"}`,
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        fontSize: "0.85rem",
                                        fontWeight: 800,
                                        color: isOnline ? "#059669" : isIdle ? "#D97706" : "#64748B"
                                      }}
                                    >
                                      {c.name.slice(0, 2).toUpperCase()}
                                    </div>
                                    <div>
                                      <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A", display: "flex", alignItems: "center", gap: 6 }}>
                                        <span>{c.name}</span>
                                        {c.status === "Locked" && (
                                          <span style={{ fontSize: "0.625rem", padding: "1px 5px", borderRadius: 4, background: "#FEE2E2", color: "#DC2626", fontWeight: 700 }}>
                                            Locked
                                          </span>
                                        )}
                                      </div>
                                      <div style={{ fontSize: "0.72rem", color: "#64748B" }}>{c.email}</div>
                                    {c.branchName && (
                                      <div style={{ marginTop: 3 }}>
                                        <span style={{
                                          fontSize: "0.68rem",
                                          fontWeight: 600,
                                          color: "#0f766e",
                                          background: "#f0fdfa",
                                          border: "1px solid #99f6e4",
                                          borderRadius: 4,
                                          padding: "1px 6px",
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: 3
                                        }}>
                                          🏢 {c.branchName}
                                        </span>
                                      </div>
                                    )}
                                    </div>
                                  </div>

                                  <span
                                    className={`badge ${isOnline ? "b-green" : isIdle ? "b-yellow" : "b-gray"}`}
                                    style={{ fontSize: "0.6875rem", fontWeight: 800, display: "inline-flex", alignItems: "center", gap: 5 }}
                                  >
                                    <span
                                      className={isOnline ? "pulse-dot" : ""}
                                      style={{
                                        width: 6,
                                        height: 6,
                                        borderRadius: "50%",
                                        background: isOnline ? "#10B981" : isIdle ? "#F59E0B" : "#94A3B8"
                                      }}
                                    />
                                    {presence}
                                  </span>
                                </div>

                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 14, background: "#F8FAFC", padding: "10px 12px", borderRadius: 8, border: "1px solid #F1F5F9" }}>
                                  <div>
                                    <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Assigned Cases</div>
                                    <div style={{ fontSize: "1.0625rem", fontWeight: 800, color: "#0F172A", marginTop: 2, fontFamily: "var(--mono)" }}>{mgrAssignedCount}</div>
                                  </div>
                                  <div>
                                    <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Approved / Closed</div>
                                    <div style={{ fontSize: "1.0625rem", fontWeight: 800, color: "#059669", marginTop: 2, fontFamily: "var(--mono)" }}>{mgrClosedCount} ({mgrPerf}%)</div>
                                  </div>
                                </div>

                                {/* Live Complete Stage Breakdown for this Underwriter */}
                                <div style={{ marginTop: 12, background: "#f0fdfa", borderRadius: 8, padding: "8px 10px", border: "1px solid #EDE9FE" }}>
                                  <div style={{ fontSize: "0.6875rem", fontWeight: 800, color: "#0d9488", marginBottom: 6, display: "flex", justifyContent: "space-between" }}>
                                    <span>Live Status Breakdown</span>
                                    <span style={{ color: "#7C3AED" }}>{mgrAssignedCount} Leads</span>
                                  </div>
                                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, fontSize: "0.6875rem" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                      <span>Fresh / Sent:</span> <strong style={{ color: "#0d9488" }}>{freshCount}</strong>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                      <span>Review / Pending:</span> <strong style={{ color: "#2563EB" }}>{reviewCount}</strong>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                      <span>On Hold:</span> <strong style={{ color: "#D97706" }}>{holdCount}</strong>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                      <span>CAM Saved:</span> <strong style={{ color: "#7C3AED" }}>{camSavedCount}</strong>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                      <span>CAM Approved:</span> <strong style={{ color: "#4F46E5" }}>{camApprovedCount}</strong>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                      <span>Sanction Sent:</span> <strong style={{ color: "#0891B2" }}>{sanctionPendingCount}</strong>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                      <span>Sanction Acc:</span> <strong style={{ color: "#059669" }}>{sanctionAcceptedCount}</strong>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                      <span>Agreements:</span> <strong style={{ color: "#1D4ED8" }}>{agreementCount}</strong>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                      <span>Video KYC:</span> <strong style={{ color: "#9333EA" }}>{videoKycCount}</strong>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                      <span>eNACH Active:</span> <strong style={{ color: "#0D9488" }}>{enachActiveCount}</strong>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                      <span>Disbursed:</span> <strong style={{ color: "#16A34A" }}>{disbursedCount}</strong>
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                      <span>Rejected:</span> <strong style={{ color: "#DC2626" }}>{rejectedCount}</strong>
                                    </div>
                                  </div>
                                </div>

                                <div style={{ marginTop: 10, fontSize: "0.72rem", color: "#64748B", display: "flex", justifyContent: "space-between" }}>
                                  <span>Emp ID: <strong style={{ color: "#0d9488" }}>{c.id}</strong></span>
                                  <span>Last: <strong style={{ color: "#0F172A" }}>{c.lastActive}</strong></span>
                                </div>
                              </div>

                              <div style={{ display: "flex", gap: 8, paddingTop: 10, borderTop: "1px solid #F1F5F9" }}>
                                <button
                                  className="btn btn-secondary btn-sm"
                                  style={{ flex: 1, fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                                  onClick={() => {
                                    setCreditManagerFilter(String(c.dbId));
                                    setCreditStageFilter("all");
                                    setCreditSearchQuery("");
                                    handleTabChange("cases");
                                  }}
                                >
                                  👁️ View Leads ({mgrAssignedCount})
                                </button>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  style={{ color: "#0d9488", background: "#f0fdfa", border: "1px solid #99f6e4", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                                  onClick={() => {
                                    setResetPassM(c);
                                    setNewPassword(`FriendlySalary@${new Date().getFullYear()}`);
                                  }}
                                  title="Reset Login Password"
                                >
                                  🔑 Pass
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {/* Unassigned Leads Card */}
                        <div
                          style={{
                            background: unassignedCasesInDate.length > 0 ? "#FFFBEB" : "#FFFFFF",
                            border: unassignedCasesInDate.length > 0 ? "1.5px solid #F59E0B" : "1px solid #E2E8F0",
                            borderRadius: 12,
                            padding: 16,
                            boxShadow: unassignedCasesInDate.length > 0 ? "0 4px 12px rgba(245, 158, 11, 0.1)" : "0 2px 6px rgba(0,0,0,0.02)",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "space-between",
                            gap: 12
                          }}
                        >
                          <div>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                <div
                                  style={{
                                    width: 38,
                                    height: 38,
                                    borderRadius: "50%",
                                    background: "#FEF3C7",
                                    border: "1.5px solid #F59E0B",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    fontSize: "1rem",
                                    fontWeight: 800,
                                    color: "#D97706"
                                  }}
                                >
                                  ⚡
                                </div>
                                <div>
                                  <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                                    Unassigned Credit Pool
                                  </div>
                                  <div style={{ fontSize: "0.72rem", color: "#64748B" }}>Leads awaiting underwriter allocation</div>
                                </div>
                              </div>

                              <span
                                style={{
                                  fontSize: "0.6875rem",
                                  fontWeight: 800,
                                  padding: "3px 8px",
                                  borderRadius: 12,
                                  background: unassignedCasesInDate.length > 0 ? "#FEE2E2" : "#DCFCE7",
                                  color: unassignedCasesInDate.length > 0 ? "#DC2626" : "#166534",
                                  border: `1px solid ${unassignedCasesInDate.length > 0 ? "#FECACA" : "#BBF7D0"}`
                                }}
                              >
                                {unassignedCasesInDate.length > 0 ? `⚠️ ${unassignedCasesInDate.length} Unallocated` : "✅ All Assigned"}
                              </span>
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 14, background: "#FFFFFF", padding: "10px 12px", borderRadius: 8, border: "1px solid #F1F5F9" }}>
                              <div>
                                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Unassigned Total</div>
                                <div style={{ fontSize: "1.0625rem", fontWeight: 800, color: unassignedCasesInDate.length > 0 ? "#DC2626" : "#0F172A", marginTop: 2, fontFamily: "var(--mono)" }}>
                                  {unassignedCasesInDate.length}
                                </div>
                              </div>
                              <div>
                                <div style={{ fontSize: "0.6875rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Auto Load Balance</div>
                                <div style={{ fontSize: "0.8125rem", fontWeight: 700, color: "#059669", marginTop: 4 }}>
                                  ⚡ Active Online
                                </div>
                              </div>
                            </div>

                            <div style={{ marginTop: 12, background: "#FFFDF5", borderRadius: 8, padding: "8px 10px", border: "1px solid #FEF3C7" }}>
                              <div style={{ fontSize: "0.6875rem", fontWeight: 800, color: "#92400E", marginBottom: 6 }}>
                                Unassigned Stage Distribution
                              </div>
                              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, fontSize: "0.6875rem" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                  <span>Fresh/Sent:</span> <strong style={{ color: "#0d9488" }}>{unassignedCasesInDate.filter((x: any) => ['sent_to_credit', 'sent_to_credit_by_fcu', 'sent_to_credit_by_telecaller', 'new_lead', 'telecaller_pending', 'pending'].includes(String(x.rawStatus || x.stage || x.status || '').toLowerCase())).length}</strong>
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                  <span>eNACH Active:</span> <strong style={{ color: "#0D9488" }}>{unassignedCasesInDate.filter((x: any) => String(x.rawStatus || x.stage || x.status || '').toLowerCase() === 'enach_active').length}</strong>
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                  <span>CAM Saved:</span> <strong style={{ color: "#7C3AED" }}>{unassignedCasesInDate.filter((x: any) => String(x.rawStatus || x.stage || x.status || '').toLowerCase() === 'cam_saved').length}</strong>
                                </div>
                                <div style={{ display: "flex", justifyContent: "space-between", color: "#475569", background: "#fff", padding: "3px 6px", borderRadius: 4, border: "1px solid #F1F5F9" }}>
                                  <span>Other / Misc:</span> <strong style={{ color: "#475569" }}>{unassignedCasesInDate.filter((x: any) => !['sent_to_credit', 'sent_to_credit_by_fcu', 'sent_to_credit_by_telecaller', 'new_lead', 'telecaller_pending', 'pending', 'enach_active', 'cam_saved'].includes(String(x.rawStatus || x.stage || x.status || '').toLowerCase())).length}</strong>
                                </div>
                              </div>
                            </div>
                          </div>

                          <div style={{ display: "flex", gap: 8, paddingTop: 10, borderTop: "1px solid #F1F5F9" }}>
                            <button
                              className="btn btn-secondary btn-sm"
                              style={{ flex: 1, fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                              onClick={() => {
                                setCreditManagerFilter("unassigned");
                                setCreditStageFilter("all");
                                setCreditSearchQuery("");
                                handleTabChange("cases");
                              }}
                            >
                              👁️ View Unassigned ({unassignedCasesInDate.length})
                            </button>
                            {unassignedCasesInDate.length > 0 && (
                              <button
                                className="btn btn-primary btn-sm"
                                style={{ fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", background: "#0d9488", color: "#fff" }}
                                onClick={handleAutoDistributeCreditCases}
                                title="Auto-distribute unassigned leads equally to online managers"
                              >
                                ⚡ Assign
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Section: Complete Real-Time Credit Workflow Status Matrix */}
                    <div style={{ marginBottom: 24 }}>
                      <div style={{ fontWeight: 800, fontSize: "0.9375rem", marginBottom: 14, color: "#0F172A", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span>📊 Real-Time Credit Stage Matrix (All Leads in Indian Time)</span>
                          <span style={{ fontSize: "0.7rem", fontWeight: 700, padding: "2px 8px", borderRadius: 6, background: "#ECFDF5", color: "#065F46" }}>
                            Total: {dateFilteredQ.length} Leads
                          </span>
                        </div>
                        <span style={{ fontSize: "0.75rem", color: "#64748B" }}>Click any status stage to jump to its awaiting queue</span>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))", gap: 12 }}>
                        {stageDefinitions.map(def => {
                          const stageCases = dateFilteredQ.filter((item: any) =>
                            def.filterFn(String(item.rawStatus || item.stage || item.status || '').toLowerCase())
                          );
                          const count = stageCases.length;

                          const unassignedStageCount = stageCases.filter((x: any) => !x.creditManagerId || x.creditManagerName === 'Unassigned').length;

                          return (
                            <div
                              key={def.key}
                              style={{
                                background: "#FFFFFF",
                                border: `1px solid ${count > 0 ? def.border : "#E2E8F0"}`,
                                borderLeft: `4px solid ${def.color}`,
                                borderRadius: 10,
                                padding: "12px 14px",
                                boxShadow: "0 2px 6px rgba(0,0,0,0.02)",
                                display: "flex",
                                flexDirection: "column",
                                justifyContent: "space-between",
                                gap: 10,
                                transition: "all 0.15s ease",
                              }}
                            >
                              <div>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 4 }}>
                                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                    <span style={{ fontSize: "1.1rem" }}>{def.icon}</span>
                                    <span style={{ fontWeight: 800, fontSize: "0.8125rem", color: "#0F172A" }}>
                                      {def.title}
                                    </span>
                                  </div>
                                  <span
                                    style={{
                                      fontSize: "1.2rem",
                                      fontWeight: 900,
                                      fontFamily: "var(--mono)",
                                      color: count > 0 ? def.color : "#94A3B8",
                                      lineHeight: 1
                                    }}
                                  >
                                    {count}
                                  </span>
                                </div>
                                <div style={{ fontSize: "0.7rem", color: "#64748B", lineHeight: 1.3 }}>
                                  {def.desc}
                                </div>

                                {/* Underwriter breakdown tags */}
                                <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 8 }}>
                                  {effectiveCreditRoster.map((cm: any) => {
                                    const cmCount = stageCases.filter((x: any) => String(x.creditManagerId) === String(cm.dbId) || (x.creditManagerName && x.creditManagerName.toLowerCase() === cm.name.toLowerCase())).length;
                                    return (
                                      <span key={cm.dbId} style={{ fontSize: "0.625rem", fontWeight: 700, padding: "2px 5px", borderRadius: 4, background: "#f0fdfa", color: "#0d9488", border: "1px solid #EDE9FE" }}>
                                        {cm.name}: {cmCount}
                                      </span>
                                    );
                                  })}
                                  {unassignedStageCount > 0 && (
                                    <span style={{ fontSize: "0.625rem", fontWeight: 700, padding: "2px 5px", borderRadius: 4, background: "#FEF2F2", color: "#DC2626", border: "1px solid #FECACA" }}>
                                      Unassigned: {unassignedStageCount}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  setCreditStageFilter(def.key);
                                  setCreditManagerFilter("all");
                                  setCreditSearchQuery("");
                                  handleTabChange("cases");
                                }}
                                style={{
                                  background: def.bg,
                                  color: def.color,
                                  border: `1px solid ${def.border}`,
                                  borderRadius: 6,
                                  padding: "5px 10px",
                                  fontSize: "0.72rem",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  transition: "all 0.15s ease",
                                }}
                              >
                                <span>View Leads</span>
                                <span>{count} →</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Collection & Recovery Command Center Overview */}
              {(panelKey === "collection" || panelKey === "recovery" || panelKey === "collection_manager") && collectionData && (() => {
                const allQ = (collectionData.queue || []).filter((q: any) => matchesPanelBranch(q));
                const activeOverviewPool = allQ.filter((q: any) => {
                  const matchesOfficer = collectionOfficerFilter === "all" ? true :
                    collectionOfficerFilter === "unassigned" ? (!q.assignedOfficer || q.assignedOfficer === "Unassigned") :
                      (String(q.assignedOfficer).toLowerCase() === collectionOfficerFilter.toLowerCase());
                  const matchesDate = isCollectionItemDateInRange(q, panelStartDate, panelEndDate);
                  return matchesOfficer && matchesDate;
                });

                const unassignedCases = activeOverviewPool.filter((q: any) => !q.assignedOfficer || q.assignedOfficer === "Unassigned");

                const recoveryStageDefs = [
                  {
                    key: "current",
                    title: "Active / Current (0 DPD)",
                    icon: "🟢",
                    color: "#059669",
                    bg: "#ECFDF5",
                    border: "#A7F3D0",
                    desc: "Running loans on track with zero overdue days",
                    filterFn: (item: any) => item.dpdBucket === "CURRENT" || (Number(item.daysOverdue) === 0 && item.status !== 'CLOSED')
                  },
                  {
                    key: "due_today",
                    title: "Due Today / Upcoming",
                    icon: "🔔",
                    color: "#2563EB",
                    bg: "#EFF6FF",
                    border: "#BFDBFE",
                    desc: "Installment due today or within next 24-48 hours",
                    filterFn: (item: any) => item.dpdBucket === "DUE_TODAY"
                  },
                  {
                    key: "bucket_1",
                    title: "Bucket 1 (1–30 DPD)",
                    icon: "⚠️",
                    color: "#D97706",
                    bg: "#FEF3C7",
                    border: "#FDE68A",
                    desc: "Soft recovery, gentle reminder calls and SMS alerts",
                    filterFn: (item: any) => item.dpdBucket === "BUCKET_1" || (Number(item.daysOverdue) >= 1 && Number(item.daysOverdue) <= 30)
                  },
                  {
                    key: "bucket_2",
                    title: "Bucket 2 (31–60 DPD)",
                    icon: "⚡",
                    color: "#EA580C",
                    bg: "#FFF7ED",
                    border: "#FFEDD5",
                    desc: "Formal demand notice & structured follow-up calls",
                    filterFn: (item: any) => item.dpdBucket === "BUCKET_2" || (Number(item.daysOverdue) >= 31 && Number(item.daysOverdue) <= 60)
                  },
                  {
                    key: "bucket_3",
                    title: "Bucket 3 (61–90 DPD)",
                    icon: "🚨",
                    color: "#DC2626",
                    bg: "#FEF2F2",
                    border: "#FECACA",
                    desc: "Intensive recovery & field visit escalation",
                    filterFn: (item: any) => item.dpdBucket === "BUCKET_3" || (Number(item.daysOverdue) >= 61 && Number(item.daysOverdue) <= 90)
                  },
                  {
                    key: "npa",
                    title: "NPA (90+ DPD / Legal)",
                    icon: "⚖️",
                    color: "#7C3AED",
                    bg: "#F5F3FF",
                    border: "#99f6e4",
                    desc: "Defaulted loan accounts & formal legal notice",
                    filterFn: (item: any) => item.dpdBucket === "NPA" || Number(item.daysOverdue) > 90 || item.status === 'NPA'
                  },
                  {
                    key: "ptp",
                    title: "PTP (Promise to Pay)",
                    icon: "🤝",
                    color: "#0D9488",
                    bg: "#F0FDFA",
                    border: "#99F6E4",
                    desc: "Borrower committed specific repayment date",
                    filterFn: (item: any) => item.dpdBucket === "PTP" || item.status === "PTP" || Boolean(item.promiseDate)
                  },
                  {
                    key: "closed",
                    title: "Fully Recovered / Closed",
                    icon: "✅",
                    color: "#16A34A",
                    bg: "#F0FDF4",
                    border: "#BBF7D0",
                    desc: "Full payment received & loan settled/closed",
                    filterFn: (item: any) => item.status === "CLOSED" || item.status === "SETTLED" || Number(item.balanceDue) <= 0
                  }
                ];

                return (
                  <div>
                    {/* Smart Collection & Follow-up Rules Banner */}
                    <div
                      style={{
                        background: "linear-gradient(135deg, #FFF7ED 0%, #FEF2F2 100%)",
                        border: "1px solid #FED7AA",
                        borderRadius: 12,
                        padding: "16px 20px",
                        marginBottom: 20,
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 16
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                          <span style={{ fontSize: "1.1rem" }}>⚡</span>
                          <span style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                            Collection &amp; Recovery Engine Policy
                          </span>
                          <span style={{ fontSize: "0.6875rem", fontWeight: 800, background: "#DCFCE7", color: "#166534", padding: "2px 8px", borderRadius: 12, border: "1px solid #BBF7D0" }}>
                            Active Policy
                          </span>
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "#475569", lineHeight: 1.5 }}>
                          <strong>1. Dynamic DPD Bucketing:</strong> Accounts automatically transition through Bucket 1 (1–30 DPD), Bucket 2 (31–60 DPD), Bucket 3 (61–90 DPD), and NPA (90+ DPD) based on real payment schedules.<br />
                          <strong>2. Equal Workload Sharing:</strong> Unassigned collection accounts are evenly distributed among active online collection officers.<br />
                          <strong>3. Promise to Pay (PTP) Priority:</strong> Accounts with active PTP are highlighted with reminder alerts for committed dates.
                        </div>
                      </div>
                      {unassignedCases.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={collectionDistributing}
                          onClick={handleAutoDistributeCollectionCases}
                          style={{
                            background: "linear-gradient(135deg, #EA580C 0%, #DC2626 100%)",
                            color: "#FFFFFF",
                            border: "none",
                            fontWeight: 800,
                            fontSize: "0.75rem",
                            padding: "8px 14px",
                            borderRadius: 8,
                            cursor: collectionDistributing ? "wait" : "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            boxShadow: "0 4px 12px rgba(220, 38, 38, 0.25)"
                          }}
                        >
                          <span>⚡</span>
                          <span>{collectionDistributing ? "Distributing..." : `Auto-Distribute (${unassignedCases.length} Unassigned)`}</span>
                        </button>
                      )}
                    </div>

                    {/* Section: Officers Workload & Recent Activity Grid */}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, marginBottom: 24 }}>
                      {/* Left: Collection Officers Workload Roster */}
                      <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: 18 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                          <div>
                            <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                              Collection Team Workload &amp; Performance
                            </div>
                            <div style={{ fontSize: "0.75rem", color: "#64748B" }}>
                              Live officer assignment and recovery status
                            </div>
                          </div>
                          <span style={{ fontSize: "0.72rem", fontWeight: 800, background: "#EFF6FF", color: "#2563EB", padding: "2px 8px", borderRadius: 6 }}>
                            {filteredCollectionRoster.length} Officers
                          </span>
                        </div>

                        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                          {filteredCollectionRoster.map((o: any) => {
                            const isOnline = o.status === "Active";
                            return (
                              <div
                                key={o.id}
                                onClick={() => {
                                  setCollectionOfficerFilter(o.name);
                                  setCollectionPage(1);
                                  handleTabChange("cases");
                                }}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  padding: "10px 14px",
                                  borderRadius: 8,
                                  border: "1px solid #F1F5F9",
                                  background: "#F8FAFC",
                                  cursor: "pointer",
                                  transition: "all 0.15s ease"
                                }}
                                title={`Click to view accounts assigned to ${o.name}`}
                              >
                                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                  <div
                                    style={{
                                      width: 34,
                                      height: 34,
                                      borderRadius: 8,
                                      background: "#FEF2F2",
                                      color: "#DC2626",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      fontWeight: 800,
                                      fontSize: "0.78rem"
                                    }}
                                  >
                                    {o.name.split(" ").map((n: string) => n[0]).slice(0, 2).join("")}
                                  </div>
                                  <div>
                                    <div style={{ fontWeight: 700, fontSize: "0.8125rem", color: "#0F172A", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                      <span>{o.name}</span>
                                      {o.branchName && (
                                        <span style={{
                                          fontSize: "0.68rem",
                                          fontWeight: 600,
                                          color: "#0f766e",
                                          background: "#f0fdfa",
                                          border: "1px solid #99f6e4",
                                          borderRadius: 4,
                                          padding: "1px 5px",
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: 3
                                        }}>
                                          🏢 {o.branchName}
                                        </span>
                                      )}
                                    </div>
                                    <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
                                      {o.assignedCount || 0} assigned · {o.overdueCount || 0} overdue
                                    </div>
                                  </div>
                                </div>
                                <div style={{ textAlign: "right" }}>
                                  <span
                                    style={{
                                      fontSize: "0.6875rem",
                                      fontWeight: 700,
                                      padding: "2px 8px",
                                      borderRadius: 12,
                                      background: isOnline ? "#ECFDF5" : "#F1F5F9",
                                      color: isOnline ? "#059669" : "#64748B",
                                      border: `1px solid ${isOnline ? "#A7F3D0" : "#E2E8F0"}`
                                    }}
                                  >
                                    ● {o.status}
                                  </span>
                                  {Number(o.collectedAmount || 0) > 0 && (
                                    <div style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 700, marginTop: 2 }}>
                                      Collected: ₹{Number(o.collectedAmount).toLocaleString('en-IN')}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Right: Recent Team Action History (Strictly from panel_logs) */}
                      <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: 18 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                          <div>
                            <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                              Recent Team Action History
                            </div>
                            <div style={{ fontSize: "0.75rem", color: "#64748B" }}>
                              Audit trail strictly recorded in panel logs
                            </div>
                          </div>
                          <span style={{ fontSize: "0.6875rem", fontWeight: 800, background: "#DCFCE7", color: "#166534", padding: "2px 8px", borderRadius: 6, border: "1px solid #BBF7D0" }}>
                            Live DB Logs
                          </span>
                        </div>

                        {collectionLogsFiltered.length === 0 ? (
                          <div style={{ color: "#94A3B8", fontSize: "0.8125rem", padding: "30px 0", textAlign: "center" }}>
                            No action history records found in panel logs.
                          </div>
                        ) : (
                          <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: 310, overflowY: "auto", paddingRight: 4 }}>
                            {collectionLogsFiltered.slice(0, 10).map((log: any) => (
                              <div
                                key={log.id}
                                style={{
                                  padding: "8px 12px",
                                  borderRadius: 8,
                                  border: "1px solid #F1F5F9",
                                  background: "#F8FAFC",
                                  fontSize: "0.78rem"
                                }}
                              >
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 3 }}>
                                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                    <span style={{ fontWeight: 700, color: "#0F172A" }}>{log.officerName}</span>
                                    <span
                                      style={{
                                        fontSize: "0.625rem",
                                        fontWeight: 800,
                                        padding: "1px 6px",
                                        borderRadius: 4,
                                        background: log.action && (log.action.includes("COLLECT") || log.action.includes("PAYMENT")) ? "#ECFDF5" : "#FFF7ED",
                                        color: log.action && (log.action.includes("COLLECT") || log.action.includes("PAYMENT")) ? "#059669" : "#C2410C",
                                        border: `1px solid ${log.action && (log.action.includes("COLLECT") || log.action.includes("PAYMENT")) ? "#A7F3D0" : "#FFEDD5"}`
                                      }}
                                    >
                                      {log.action}
                                    </span>
                                  </div>
                                  <span style={{ fontSize: "0.7rem", color: "#94A3B8" }}>{log.timestamp}</span>
                                </div>
                                <div style={{ color: "#475569", lineHeight: 1.4 }}>
                                  {log.remarks}
                                </div>
                                {(log.loanNumber || log.customerName) && (
                                  <div style={{ fontSize: "0.7rem", color: "#64748B", marginTop: 2 }}>
                                    {log.loanNumber && <span>Loan: <strong style={{ color: "#0F172A" }}>{log.loanNumber}</strong> </span>}
                                    {log.customerName && <span>· Borrower: {log.customerName}</span>}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Section: Dynamic Recovery Stage Breakdown Cards */}
                    <div>
                      <div style={{ fontWeight: 800, fontSize: "0.9375rem", marginBottom: 4, color: "#0F172A" }}>
                        Portfolio Recovery Pipeline &amp; DPD Buckets
                      </div>
                      <div style={{ fontSize: "0.78rem", color: "#64748B", marginBottom: 14 }}>
                        Click on any bucket to filter the master collection queue
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
                        {recoveryStageDefs.map(def => {
                          const count = activeOverviewPool.filter(def.filterFn).length;
                          return (
                            <div
                              key={def.key}
                              style={{
                                background: "#FFFFFF",
                                border: `1px solid ${def.border}`,
                                borderLeft: `4px solid ${def.color}`,
                                borderRadius: 10,
                                padding: 14,
                                display: "flex",
                                flexDirection: "column",
                                justifyContent: "space-between"
                              }}
                            >
                              <div>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
                                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                    <span style={{ fontSize: "1rem" }}>{def.icon}</span>
                                    <span style={{ fontWeight: 700, fontSize: "0.8125rem", color: "#0F172A" }}>
                                      {def.title}
                                    </span>
                                  </div>
                                  <span
                                    style={{
                                      fontSize: "1.1rem",
                                      fontWeight: 800,
                                      fontFamily: "var(--mono)",
                                      color: def.color
                                    }}
                                  >
                                    {count}
                                  </span>
                                </div>
                                <div style={{ fontSize: "0.72rem", color: "#64748B", lineHeight: 1.4, marginBottom: 10 }}>
                                  {def.desc}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  setCollectionStageFilter(def.key);
                                  setCollectionSearchQuery("");
                                  setCollectionPage(1);
                                  handleTabChange("cases");
                                }}
                                style={{
                                  background: def.bg,
                                  color: def.color,
                                  border: `1px solid ${def.border}`,
                                  borderRadius: 6,
                                  padding: "5px 10px",
                                  fontSize: "0.72rem",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  transition: "all 0.15s ease"
                                }}
                              >
                                <span>View Accounts</span>
                                <span>{count} →</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Accounts & Disbursals Decisioning Overview */}
              {(panelKey === "accountant" || panelKey === "accounts" || panelKey === "disbursal" || panelKey === "disbursement") && accountantData && (() => {
                const allQ = (accountantData.queue || []).filter((q: any) => matchesPanelBranch(q));
                const dateFilteredQ = isDateFiltered
                  ? allQ.filter((q: any) => isItemDateInRange(getLeadActivityDate(q), panelStartDate, panelEndDate))
                  : allQ;

                const unassignedCasesInDate = dateFilteredQ.filter((q: any) => !q.officerId || q.officerName === "Unassigned");

                const stageDefinitions = [
                  {
                    key: "sent_to_accounts",
                    title: "Fresh / Sent to Accounts",
                    icon: "📥",
                    color: "#0f766e",
                    bg: "#f0fdfa",
                    border: "#99f6e4",
                    desc: "Sanctioned & signed leads forwarded from Credit for payout",
                    filterFn: (s: string) => ['sent_to_accounts', 'sent_to_account'].includes(s)
                  },
                  {
                    key: "bank_verified",
                    title: "Bank Account Verified",
                    icon: "🏦",
                    color: "#0D9488",
                    bg: "#F0FDFA",
                    border: "#99F6E4",
                    desc: "Penny drop or penny-less bank account confirmed",
                    filterFn: (s: string, item: any) => s === 'bank_verified' || (item.bankVerificationStatus && String(item.bankVerificationStatus).toUpperCase() === 'VERIFIED')
                  },
                  {
                    key: "enach_pending",
                    title: "eNACH Mandate Pending",
                    icon: "⏳",
                    color: "#EA580C",
                    bg: "#FFF7ED",
                    border: "#FFEDD5",
                    desc: "Customer auto-debit netbanking / debit card auth pending",
                    filterFn: (s: string, item: any) => ['enach_pending', 'enach_sent'].includes(s) || (item.enachStatus && String(item.enachStatus).toUpperCase() === 'PENDING')
                  },
                  {
                    key: "enach_active",
                    title: "eNACH Mandate Active",
                    icon: "⚡",
                    color: "#059669",
                    bg: "#ECFDF5",
                    border: "#A7F3D0",
                    desc: "Auto-debit recurring mandate active & registered with NPCI",
                    filterFn: (s: string, item: any) => s === 'enach_active' || (item.enachStatus && String(item.enachStatus).toUpperCase() === 'ACTIVE')
                  },
                  {
                    key: "ready_for_disbursement",
                    title: "Ready for Disbursement",
                    icon: "💸",
                    color: "#2563EB",
                    bg: "#EFF6FF",
                    border: "#BFDBFE",
                    desc: "Mandate active & bank details verified, awaiting payout",
                    filterFn: (s: string) => ['ready_for_disbursement', 'disbursement_pending'].includes(s)
                  },
                  {
                    key: "disbursement_initiated",
                    title: "Disbursement Initiated",
                    icon: "🔄",
                    color: "#D97706",
                    bg: "#FEF3C7",
                    border: "#FDE68A",
                    desc: "Payout queued in banking channel / pending bank ack",
                    filterFn: (s: string) => s === 'disbursement_initiated'
                  },
                  {
                    key: "disbursed",
                    title: "Disbursed / Payout Completed",
                    icon: "✅",
                    color: "#16A34A",
                    bg: "#F0FDF4",
                    border: "#BBF7D0",
                    desc: "Money successfully transferred to borrower & UTR recorded",
                    filterFn: (s: string) => ['disbursed', 'funds_transferred', 'completed', 'closed'].includes(s)
                  },
                  {
                    key: "hold",
                    title: "Accounts On Hold",
                    icon: "⏸️",
                    color: "#F59E0B",
                    bg: "#FFFBEB",
                    border: "#FCD34D",
                    desc: "Bank mismatch, penny drop retry, or under administrative review",
                    filterFn: (s: string) => s.includes('hold')
                  },
                  {
                    key: "rejected",
                    title: "Accounts Declined",
                    icon: "🚫",
                    color: "#DC2626",
                    bg: "#FEF2F2",
                    border: "#FECACA",
                    desc: "Declined payout request or fraudulent bank credentials",
                    filterFn: (s: string) => s.includes('reject')
                  }
                ];

                return (
                  <div>
                    {/* Smart Accounts Distribution & Banking Protocol Banner */}
                    <div
                      style={{
                        background: "linear-gradient(135deg, #f0fdfa 0%, #F5F3FF 50%, #EFF6FF 100%)",
                        border: "1px solid #99f6e4",
                        borderRadius: 12,
                        padding: "16px 20px",
                        marginBottom: 20,
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 16
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                          <span style={{ fontSize: "1.1rem" }}>⚡</span>
                          <span style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                            Accounts &amp; Disbursal Governance Policy
                          </span>
                          <span style={{ fontSize: "0.6875rem", fontWeight: 800, background: "#DCFCE7", color: "#166534", padding: "2px 8px", borderRadius: 12, border: "1px solid #BBF7D0" }}>
                            Active Auto-Balance
                          </span>
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "#475569", lineHeight: 1.5 }}>
                          <strong>1. Equal Workload Sharing:</strong> Unassigned accounts leads (Sent to Accounts / Ready for Payout) are balanced across active accounts staff.<br />
                          <strong>2. UTR &amp; Repayment Lock:</strong> Once marked as Disbursed with UTR, the loan schedule is automatically initialized into Active Loans.<br />
                          <strong>3. Master Admin Override:</strong> Admin can manually reassign or disburse any case directly with custom UTR and bank mode (NEFT/RTGS/IMPS).
                        </div>
                      </div>
                      {unassignedCasesInDate.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={distributing}
                          onClick={handleAutoDistributeAccountantCases}
                          style={{
                            background: "linear-gradient(135deg, #0f766e 0%, #042f2e 100%)",
                            color: "#FFFFFF",
                            border: "none",
                            fontWeight: 800,
                            fontSize: "0.75rem",
                            padding: "8px 14px",
                            borderRadius: 8,
                            cursor: distributing ? "wait" : "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            boxShadow: "0 4px 12px rgba(13, 148, 136, 0.25)"
                          }}
                        >
                          <span>⚡</span>
                          <span>{distributing ? "Distributing..." : `Auto-Distribute (${unassignedCasesInDate.length} Unassigned)`}</span>
                        </button>
                      )}
                    </div>

                    {/* Section: Accounts Officers & Workload Roster */}
                    <div style={{ marginBottom: 24 }}>
                      <div style={{ fontWeight: 800, fontSize: "0.9375rem", marginBottom: 14, color: "#0F172A", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span>👥 Accounts &amp; Payout Officers ({effectiveAccountantRoster.length})</span>
                          {(panelStartDate || panelEndDate) && (
                            <span style={{ fontSize: "0.7rem", fontWeight: 700, padding: "2px 8px", borderRadius: 6, background: "#99f6e4", color: "#042f2e" }}>
                              Filtered in Indian Standard Time (IST)
                            </span>
                          )}
                        </div>
                        <span style={{ fontSize: "0.75rem", color: "#64748B" }}>Click any officer to view their assigned payouts queue</span>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 14 }}>
                        {effectiveAccountantRoster.map((o: any) => {
                          const isOnline = o.isOnline;
                          const isIdle = o.isIdle;

                          const offCasesInDate = dateFilteredQ.filter((q: any) =>
                            String(q.officerId) === String(o.dbId || o.id) ||
                            (q.officerName && q.officerName.toLowerCase() === (o.name || '').toLowerCase())
                          );

                          const offAssignedCount = offCasesInDate.length;
                          const offDisbursedCount = offCasesInDate.filter((x: any) =>
                            ['DISBURSED', 'FUNDS_TRANSFERRED', 'COMPLETED', 'CLOSED'].includes(String(x.rawStatus || x.stage || x.status || '').toUpperCase())
                          ).length;
                          const offDisbursedAmount = offCasesInDate
                            .filter((x: any) => ['DISBURSED', 'FUNDS_TRANSFERRED', 'COMPLETED', 'CLOSED'].includes(String(x.rawStatus || x.stage || x.status || '').toUpperCase()))
                            .reduce((sum, c) => sum + Number(c.netDisbursedAmount || c.loanAmount || 0), 0);

                          const offReadyCount = offCasesInDate.filter((x: any) =>
                            ['READY_FOR_DISBURSEMENT', 'DISBURSEMENT_PENDING', 'ENACH_ACTIVE'].includes(String(x.rawStatus || x.stage || x.status || '').toUpperCase())
                          ).length;

                          return (
                            <div
                              key={o.id}
                              style={{
                                background: "#FFFFFF",
                                border: "1px solid #E2E8F0",
                                borderRadius: 12,
                                padding: "16px 18px",
                                boxShadow: "0 2px 6px rgba(0,0,0,0.02)",
                                transition: "all 0.15s ease",
                                cursor: "pointer"
                              }}
                              onClick={() => {
                                setAccountantOfficerFilter(String(o.dbId || o.id));
                                setAccountantStageFilter("all");
                                setAccountantSearchQuery("");
                                setAccountantPage(1);
                                handleTabChange("cases");
                              }}
                            >
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                  <div
                                    style={{
                                      width: 36,
                                      height: 36,
                                      borderRadius: "50%",
                                      background: isOnline ? "#ECFDF5" : isIdle ? "#FFFBEB" : "#F1F5F9",
                                      color: isOnline ? "#059669" : isIdle ? "#B45309" : "#64748B",
                                      border: `1.5px solid ${isOnline ? "#A7F3D0" : isIdle ? "#FDE68A" : "#CBD5E1"}`,
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      fontWeight: 800,
                                      fontSize: "0.8125rem"
                                    }}
                                  >
                                    {o.name.slice(0, 2).toUpperCase()}
                                  </div>
                                  <div>
                                    <div style={{ fontWeight: 800, fontSize: "0.875rem", color: "#0F172A", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                      <span>{o.name}</span>
                                      {o.branchName && (
                                        <span style={{
                                          fontSize: "0.68rem",
                                          fontWeight: 600,
                                          color: "#0f766e",
                                          background: "#f0fdfa",
                                          border: "1px solid #99f6e4",
                                          borderRadius: 4,
                                          padding: "1px 5px"
                                        }}>
                                          🏢 {o.branchName}
                                        </span>
                                      )}
                                    </div>
                                    <div className="mono" style={{ fontSize: "0.7rem", color: "#0f766e", fontWeight: 700 }}>
                                      {o.id} · {o.role}
                                    </div>
                                  </div>
                                </div>
                                <span
                                  style={{
                                    fontSize: "0.6875rem",
                                    fontWeight: 800,
                                    padding: "2px 8px",
                                    borderRadius: 12,
                                    background: isOnline ? "#DCFCE7" : isIdle ? "#FEF3C7" : "#F1F5F9",
                                    color: isOnline ? "#166534" : isIdle ? "#92400E" : "#64748B",
                                    border: `1px solid ${isOnline ? "#BBF7D0" : isIdle ? "#FDE68A" : "#CBD5E1"}`
                                  }}
                                >
                                  {isOnline ? "🟢 ONLINE" : isIdle ? "🟡 IDLE" : "⚪ OFFLINE"}
                                </span>
                              </div>

                              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, background: "#F8FAFC", padding: "10px 12px", borderRadius: 8, marginBottom: 10 }}>
                                <div>
                                  <div style={{ fontSize: "0.65rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase" }}>Active Leads</div>
                                  <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "#0F172A" }}>{offAssignedCount}</div>
                                  <div style={{ fontSize: "0.68rem", color: "#2563EB", fontWeight: 600 }}>{offReadyCount} Ready Payout</div>
                                </div>
                                <div>
                                  <div style={{ fontSize: "0.65rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase" }}>Disbursed Payouts</div>
                                  <div style={{ fontSize: "1.1rem", fontWeight: 800, color: "#059669" }}>{offDisbursedCount}</div>
                                  <div style={{ fontSize: "0.68rem", color: "#059669", fontWeight: 700 }}>₹{offDisbursedAmount.toLocaleString('en-IN')}</div>
                                </div>
                              </div>

                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.72rem", color: "#64748B" }}>
                                <span>{o.email}</span>
                                <span style={{ fontWeight: 700, color: "#0f766e" }}>View Queue →</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Section: Complete A to Z Accounts Lifecycle Matrix */}
                    <div style={{ marginBottom: 24 }}>
                      <div style={{ fontWeight: 800, fontSize: "0.9375rem", marginBottom: 4, color: "#0F172A", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span>📊 Real-Time Accounts Stage Matrix (A to Z)</span>
                          <span style={{ fontSize: "0.7rem", fontWeight: 700, padding: "2px 8px", borderRadius: 6, background: "#f0fdfa", color: "#0f766e", border: "1px solid #99f6e4" }}>
                            Total: {dateFilteredQ.length} Accounts Leads
                          </span>
                        </div>
                        <span style={{ fontSize: "0.75rem", color: "#64748B" }}>Click any status stage to jump directly to its awaiting cases</span>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))", gap: 12 }}>
                        {stageDefinitions.map(def => {
                          const stageCases = dateFilteredQ.filter(item => {
                            const raw = (item.rawStatus || item.stage || item.status || '').toLowerCase().trim();
                            return def.filterFn(raw, item);
                          });
                          const count = stageCases.length;
                          const totalAmt = stageCases.reduce((sum, item) => sum + Number(item.netDisbursedAmount || item.loanAmount || 0), 0);

                          return (
                            <div
                              key={def.key}
                              style={{
                                background: "#FFFFFF",
                                border: `1px solid ${def.border}`,
                                borderLeft: `4px solid ${def.color}`,
                                borderRadius: 10,
                                padding: 14,
                                display: "flex",
                                flexDirection: "column",
                                justifyContent: "space-between",
                                boxShadow: "0 1px 3px rgba(0,0,0,0.03)"
                              }}
                            >
                              <div>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 }}>
                                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                    <span style={{ fontSize: "1rem" }}>{def.icon}</span>
                                    <span style={{ fontWeight: 800, fontSize: "0.8125rem", color: "#0F172A" }}>
                                      {def.title}
                                    </span>
                                  </div>
                                  <span
                                    style={{
                                      fontSize: "1.15rem",
                                      fontWeight: 800,
                                      fontFamily: "var(--mono)",
                                      color: def.color
                                    }}
                                  >
                                    {count}
                                  </span>
                                </div>
                                <div style={{ fontSize: "0.72rem", color: "#64748B", lineHeight: 1.4, marginBottom: 8 }}>
                                  {def.desc}
                                </div>
                                {totalAmt > 0 && (
                                  <div style={{ fontSize: "0.72rem", fontWeight: 700, color: def.color, marginBottom: 10 }}>
                                    Total Value: ₹{totalAmt.toLocaleString('en-IN')}
                                  </div>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  setAccountantStageFilter(def.key);
                                  setAccountantSearchQuery("");
                                  setAccountantPage(1);
                                  handleTabChange("cases");
                                }}
                                style={{
                                  background: def.bg,
                                  color: def.color,
                                  border: `1px solid ${def.border}`,
                                  borderRadius: 6,
                                  padding: "6px 10px",
                                  fontSize: "0.72rem",
                                  fontWeight: 800,
                                  cursor: "pointer",
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  transition: "all 0.15s ease"
                                }}
                              >
                                <span>View Leads</span>
                                <span>{count} →</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Standard Overview for other panels */}
              {!isCustomPanel && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 28 }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: "0.875rem", marginBottom: 14, color: "#0F172A" }}>
                      Staff Work &amp; Performance
                    </div>
                    {members.length === 0 ? (
                      <div style={{ color: "#94A3B8", fontSize: "0.8125rem", padding: "16px 0" }}>
                        No staff added to this team yet.
                      </div>
                    ) : (
                      members.map(m => (
                        <div
                          key={m.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 12,
                            marginBottom: 14,
                            padding: "10px 12px",
                            background: "#F8FAFC",
                            borderRadius: 10,
                            border: "1px solid #F1F5F9",
                          }}
                        >
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: "50%",
                              background: meta.color + "20",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: "0.72rem",
                              fontWeight: 800,
                              color: meta.color,
                            }}
                          >
                            {m.name
                              .split(" ")
                              .map((w: string) => w[0])
                              .slice(0, 2)
                              .join("")}
                          </div>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontSize: "0.8125rem", fontWeight: 700, color: "#0F172A" }}>{m.name}</div>
                            <div style={{ fontSize: "0.6875rem", color: "#64748B" }}>
                              {m.cases} assigned · {m.closed} closed
                            </div>
                          </div>
                          <div style={{ width: 80, height: 6, background: "#E2E8F0", borderRadius: 99, overflow: "hidden" }}>
                            <div
                              style={{
                                height: "100%",
                                background: m.perf >= 80 ? "#059669" : m.perf >= 60 ? "#F59E0B" : "#EF4444",
                                borderRadius: 99,
                                width: `${m.perf}%`,
                              }}
                            />
                          </div>
                          <span
                            className="mono"
                            style={{
                              fontSize: "0.72rem",
                              fontWeight: 800,
                              color: m.perf >= 80 ? "#059669" : m.perf >= 60 ? "#D97706" : "#DC2626",
                              minWidth: 36,
                              textAlign: "right",
                            }}
                          >
                            {m.perf}%
                          </span>
                          <Bdg t={m.status} />
                        </div>
                      ))
                    )}
                  </div>

                  <div>
                    <div style={{ fontWeight: 800, fontSize: "0.875rem", marginBottom: 14, color: "#0F172A", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span>Recent Team Action History</span>
                      <span style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#059669", background: "#ECFDF5", padding: "2px 7px", borderRadius: 4 }}>
                        Live DB Logs
                      </span>
                    </div>
                    {panelLogs.length === 0 ? (
                      <div style={{ color: "#94A3B8", fontSize: "0.8125rem", padding: "16px 0" }}>
                        No history records found for this team.
                      </div>
                    ) : (
                      panelLogs.slice(0, 7).map(l => (
                        <div
                          key={l.id}
                          style={{
                            display: "flex",
                            gap: 10,
                            padding: "8px 0",
                            borderBottom: "1px solid #F1F5F9",
                          }}
                        >
                          <div style={{ width: 6, height: 6, borderRadius: "50%", background: meta.color, marginTop: 6, flexShrink: 0 }} />
                          <div>
                            <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "#1E293B" }}>{l.detail}</div>
                            <div style={{ fontSize: "0.675rem", color: "#94A3B8", marginTop: 2, fontFamily: "var(--mono)" }}>
                              {l.time} {l.user ? `· ${l.user}` : ""}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab: Live Monitor & Tracking */}
          {tab === "tracking" && (() => {
            const panelRoleLabel = getPanelRoleLabel(panelKey);
            const panelSingleLabel = getPanelSingleRoleLabel(panelKey);

            // Robust fallback from loaded members so tables never appear empty if tracking data is loading
            const fallbackMembers = (members || []).map((m: any, idx) => {
              const rawEmpId = m.empId || m.emp_id || (String(m.id).startsWith("EMP-") ? m.id : `EMP-${m.dbId || m.id || idx + 1}`);
              const cleanEmpId = String(rawEmpId).replace(/^(EMP-)+/, "EMP-");
              const isUserActive = String(m.status || "").toUpperCase() === "ACTIVE" || String(m.status || "").toUpperCase() === "ONLINE";
              const currentStatus = isUserActive ? "ONLINE" : (String(m.status || "").toUpperCase() === "IDLE" ? "IDLE" : "OFFLINE");

              return {
                id: m.dbId || (typeof m.id === "number" ? m.id : parseInt(String(m.id).replace(/\D/g, ""), 10) || idx + 1),
                empId: cleanEmpId,
                name: m.name || `Staff ${idx + 1}`,
                email: m.email || "—",
                phone: m.phone || "—",
                role: m.role || panelSingleLabel,
                branchName: m.branch_name || m.branchName || m.branch || "HO",
                branchCode: m.branch_code || m.branchCode || null,
                currentStatus,
                lastLoginIst: m.lastLogin || m.last_login_at || "Today",
                lastLogoutIst: "—",
                lastActiveIst: m.lastActive || m.last_seen_at || "Just now",
                currentSessionActiveMins: m.activeMinutes || 30,
                currentSessionIdleMins: 0,
                totalSessionMinutes: m.activeMinutes || 30,
                ipAddress: "127.0.0.1",
                deviceInfo: `${panelSingleLabel} Console`,
                currentSessionId: `SESS-${m.dbId || m.id || idx + 1}`,
                wasActiveOnDate: isUserActive,
                sessionsCountToday: 1,
                activeHoursFormatted: "0h 30m",
                firstLoginIst: m.lastLogin || "—",
                hasOpenSession: isUserActive,
              };
            });

            const liveList = (trackingData?.liveTelecallers && trackingData.liveTelecallers.length > 0)
              ? trackingData.liveTelecallers
              : fallbackMembers;

            const callersOptions = ((trackingData?.telecallers && trackingData.telecallers.length > 0)
              ? trackingData.telecallers
              : liveList.map(c => ({
                  id: c.id,
                  empId: c.empId,
                  name: c.name,
                  email: c.email,
                  phone: c.phone,
                  role: c.role,
                  branchName: c.branchName,
                  branchCode: c.branchCode,
                  branchId: (c as any).branchId || (c as any).branch_id,
                  currentStatus: c.currentStatus,
                }))).filter((c: any) => matchesPanelBranch(c));

            const branchScopedLiveList = liveList.filter(c => matchesPanelBranch(c));
            const onlineCount = branchScopedLiveList.filter(c => c.currentStatus === "ONLINE").length;
            const idleCount = branchScopedLiveList.filter(c => c.currentStatus === "IDLE").length;
            const offlineCount = branchScopedLiveList.filter(c => c.currentStatus === "OFFLINE").length;
            const totalCount = callersOptions.filter(c => matchesPanelBranch(c)).length;
            const activeTodayCount = onlineCount + idleCount;
            const activeTodayRatio = `${activeTodayCount} / ${totalCount}`;
            const activeTodayPercentage = totalCount > 0 ? Math.round((activeTodayCount / totalCount) * 100) : 0;

            const filteredCallers = branchScopedLiveList.filter((c) => {
              const matchSearch =
                trackingSearch === "" ||
                c.name.toLowerCase().includes(trackingSearch.toLowerCase()) ||
                c.email.toLowerCase().includes(trackingSearch.toLowerCase()) ||
                c.phone.includes(trackingSearch) ||
                c.empId.toLowerCase().includes(trackingSearch.toLowerCase());
              const matchStatus =
                trackingStatusFilter === "all" || c.currentStatus.toUpperCase() === trackingStatusFilter.toUpperCase();
              const matchCaller =
                trackingCallerId === "all" || String(c.id) === String(trackingCallerId);
              return matchSearch && matchStatus && matchCaller;
            });

            const activeCardsList = (trackingData?.dateActiveTelecallers && trackingData.dateActiveTelecallers.length > 0)
              ? trackingData.dateActiveTelecallers
              : liveList.map(c => ({
                  id: c.id,
                  empId: c.empId,
                  name: c.name,
                  email: c.email,
                  phone: c.phone,
                  role: c.role,
                  branchName: c.branchName,
                  branchCode: c.branchCode,
                  currentStatus: c.currentStatus,
                  accountStatus: "ACTIVE",
                  wasActiveOnDate: c.currentStatus === "ONLINE" || c.currentStatus === "IDLE",
                  sessionsCountToday: 1,
                  totalActiveMinutesToday: c.currentSessionActiveMins || 0,
                  totalIdleMinutesToday: c.currentSessionIdleMins || 0,
                  totalMinutesToday: c.totalSessionMinutes || 0,
                  activeHoursFormatted: `${Math.floor((c.totalSessionMinutes || 0) / 60)}h ${(c.totalSessionMinutes || 0) % 60}m`,
                  firstLoginIst: c.lastLoginIst || "—",
                  lastActiveIst: c.lastActiveIst || "—",
                  hasOpenSession: c.currentStatus === "ONLINE" || c.currentStatus === "IDLE"
                }));

            return (
              <div>
                {/* Top Controls & Filter Toolbar */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 12,
                    background: "#F8FAFC",
                    padding: "14px 18px",
                    borderRadius: 12,
                    border: "1px solid #E2E8F0",
                    marginBottom: 20,
                  }}
                >
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
                    {/* Quick Date Chips */}
                    <div style={{ display: "flex", background: "#FFFFFF", borderRadius: 8, padding: 2, border: "1px solid #CBD5E1" }}>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          const d = getTodayIstString();
                          setTrackingDate(d);
                          reloadTracking(d, trackingCallerId);
                        }}
                        style={{
                          background: trackingDate === getTodayIstString() ? "#f0fdfa" : "transparent",
                          color: trackingDate === getTodayIstString() ? "#042f2e" : "#64748B",
                          fontWeight: 700,
                          border: "none",
                          padding: "4px 10px",
                          fontSize: "0.75rem",
                        }}
                      >
                        Today
                      </button>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          const now = new Date();
                          const istOffset = 5.5 * 60 * 60 * 1000;
                          const istDate = new Date(now.getTime() + istOffset);
                          istDate.setDate(istDate.getDate() - 1);
                          const d = istDate.toISOString().split("T")[0];
                          setTrackingDate(d);
                          reloadTracking(d, trackingCallerId);
                        }}
                        style={{
                          background: trackingDate !== getTodayIstString() ? "#f0fdfa" : "transparent",
                          color: trackingDate !== getTodayIstString() ? "#042f2e" : "#64748B",
                          fontWeight: 700,
                          border: "none",
                          padding: "4px 10px",
                          fontSize: "0.75rem",
                        }}
                      >
                        Yesterday
                      </button>
                    </div>

                    {/* Date Input */}
                    <input
                      type="date"
                      value={trackingDate}
                      onChange={(e) => {
                        setTrackingDate(e.target.value);
                        reloadTracking(e.target.value, trackingCallerId);
                      }}
                      className="input"
                      style={{ width: "auto", padding: "5px 10px", fontSize: "0.8125rem", fontWeight: 600, background: "#FFFFFF" }}
                    />

                    {/* Role-Aware Staff Filter */}
                    <select
                      value={trackingCallerId}
                      onChange={(e) => {
                        setTrackingCallerId(e.target.value);
                        reloadTracking(trackingDate, e.target.value);
                      }}
                      className="select"
                      style={{ width: "auto", padding: "5px 12px", fontSize: "0.8125rem", fontWeight: 600, minWidth: 160 }}
                    >
                      <option value="all">All {panelRoleLabel} ({callersOptions.length})</option>
                      {callersOptions.map((tc) => (
                        <option key={tc.id} value={String(tc.id)}>
                          {tc.name} ({tc.empId}) — {tc.currentStatus}
                        </option>
                      ))}
                    </select>

                    {/* Live Status Filter */}
                    <select
                      value={trackingStatusFilter}
                      onChange={(e) => setTrackingStatusFilter(e.target.value)}
                      className="select"
                      style={{ width: "auto", padding: "5px 10px", fontSize: "0.8125rem" }}
                    >
                      <option value="all">All Statuses</option>
                      <option value="ONLINE">Online Only</option>
                      <option value="IDLE">Idle Only</option>
                      <option value="OFFLINE">Offline Only</option>
                    </select>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input
                      type="text"
                      placeholder={`Search ${panelSingleLabel.toLowerCase()}, phone, email...`}
                      value={trackingSearch}
                      onChange={(e) => setTrackingSearch(e.target.value)}
                      className="input"
                      style={{ width: 220, padding: "5px 10px", fontSize: "0.8125rem" }}
                    />

                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => reloadTracking()}
                      disabled={trackingRefreshing}
                      title={`Refresh ${panelRoleLabel} Status`}
                      style={{ padding: "6px 12px", fontWeight: 700 }}
                    >
                      <span style={{ display: "inline-block", transform: trackingRefreshing ? "rotate(360deg)" : "none", transition: "transform 0.5s ease" }}>
                        🔄
                      </span>
                      <span>Refresh</span>
                    </button>

                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        const csvContent =
                          "EMP ID,Name,Email,Phone,Role,Current Status,Active Mins,Idle Mins,Last Login IST,Last Active IST,Last Logout IST,IP Address,Device\n" +
                          liveList
                            .map(
                              (c) =>
                                `"${c.empId}","${c.name}","${c.email}","${c.phone}","${c.role || panelSingleLabel}","${c.currentStatus}","${c.currentSessionActiveMins}","${c.currentSessionIdleMins}","${c.lastLoginIst}","${c.lastActiveIst}","${c.lastLogoutIst}","${c.ipAddress}","${c.deviceInfo}"`
                            )
                            .join("\n");
                        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
                        const url = URL.createObjectURL(blob);
                        const link = document.createElement("a");
                        link.href = url;
                        link.download = `${panelKey}_live_${trackingDate}.csv`;
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                      }}
                      style={{ padding: "6px 12px", fontWeight: 700, color: "#0d9488" }}
                    >
                      📥 Download CSV
                    </button>
                  </div>
                </div>

                {/* Summary Metric Cards */}
                <div className="kpi-grid-4" style={{ marginBottom: 20 }}>
                  {/* Metric 1: Online Count & Active Today Ratio */}
                  <div className="kpi" style={{ background: "#FFFFFF", borderLeft: "4px solid #059669" }}>
                    <div style={{ fontSize: "0.64rem", fontWeight: 800, color: "#059669", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>
                      Online {panelRoleLabel} Now
                    </div>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                      <span style={{ fontSize: "1.6rem", fontWeight: 900, fontFamily: "var(--mono)", color: "#059669" }}>
                        {onlineCount}
                      </span>
                      <span className="badge b-green" style={{ fontSize: "0.6875rem", fontWeight: 800 }}>
                        ONLINE NOW
                      </span>
                    </div>
                    <div style={{ marginTop: 8, fontSize: "0.72rem", color: "#64748B", display: "flex", justifyContent: "space-between" }}>
                      <span>Active Today: <strong style={{ color: "#0F172A" }}>{activeTodayRatio}</strong></span>
                      <span>Idle: <strong style={{ color: "#D97706" }}>{idleCount}</strong></span>
                      <span>Offline: <strong>{offlineCount}</strong></span>
                    </div>
                  </div>

                  {/* Metric 2: Working Hours on Date */}
                  <div className="kpi" style={{ background: "#FFFFFF", borderLeft: "4px solid #0d9488" }}>
                    <div style={{ fontSize: "0.64rem", fontWeight: 800, color: "#0d9488", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>
                      Total Working Time ({trackingDate})
                    </div>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                      <span style={{ fontSize: "1.6rem", fontWeight: 900, fontFamily: "var(--mono)", color: "#0d9488" }}>
                        {trackingData?.summary?.totalWorkingHoursFormatted || "0m"}
                      </span>
                      <span style={{ fontSize: "0.75rem", color: "#64748B" }}>
                        ({trackingData?.summary?.totalWorkingHours ?? 0} hrs)
                      </span>
                    </div>
                    <div style={{ marginTop: 8, fontSize: "0.72rem", color: "#64748B" }}>
                      Total Sessions: <strong style={{ color: "#0F172A" }}>{trackingData?.summary?.totalSessions ?? activeTodayCount}</strong> · In-Progress: <strong style={{ color: "#0d9488" }}>{trackingData?.summary?.openSessions ?? onlineCount}</strong>
                    </div>
                  </div>

                  {/* Metric 3: Inactivity Auto-Logouts */}
                  <div className="kpi" style={{ background: "#FFFFFF", borderLeft: "4px solid #DC2626" }}>
                    <div style={{ fontSize: "0.64rem", fontWeight: 800, color: "#DC2626", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>
                      Auto Logged Out (Inactive)
                    </div>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                      <span style={{ fontSize: "1.6rem", fontWeight: 900, fontFamily: "var(--mono)", color: "#DC2626" }}>
                        {trackingData?.summary?.autoLogoutsCount ?? 0}
                      </span>
                      <span className="badge b-red" style={{ fontSize: "0.6875rem", fontWeight: 800 }}>
                        AUTO LOGOUTS
                      </span>
                    </div>
                    <div style={{ marginTop: 8, fontSize: "0.72rem", color: "#64748B" }}>
                      Logged out after 15 minutes of no activity
                    </div>
                  </div>

                  {/* Metric 4: Total Activity Logs */}
                  <div className="kpi" style={{ background: "#FFFFFF", borderLeft: "4px solid #7C3AED" }}>
                    <div style={{ fontSize: "0.64rem", fontWeight: 800, color: "#7C3AED", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>
                      Total Actions Done
                    </div>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                      <span style={{ fontSize: "1.6rem", fontWeight: 900, fontFamily: "var(--mono)", color: "#7C3AED" }}>
                        {trackingData?.summary?.totalLogs ?? 0}
                      </span>
                      <span className="badge b-purple" style={{ fontSize: "0.6875rem", fontWeight: 800 }}>
                        ACTIONS DONE
                      </span>
                    </div>
                    <div style={{ marginTop: 8, fontSize: "0.72rem", color: "#64748B" }}>
                      Live actions feed
                    </div>
                  </div>
                </div>

                {/* Date Active Staff Spotlight Banner (Aaj Ki Date Me Kon Kon Active Hai) */}
                <div
                  style={{
                    background: "#F8FAFC",
                    border: "1px solid #E2E8F0",
                    borderRadius: 12,
                    padding: "16px 20px",
                    marginBottom: 24,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: "1.1rem" }}>👥</span>
                      <div>
                        <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                          Staff Active on {trackingDate === getTodayIstString() ? "Today" : trackingDate}
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
                          {activeTodayCount} of {totalCount} {panelRoleLabel.toLowerCase()} worked on this date
                        </div>
                      </div>
                    </div>

                    <span className="badge b-blue" style={{ fontSize: "0.75rem", fontWeight: 800, padding: "4px 10px" }}>
                      {activeTodayRatio} Logged In ({activeTodayPercentage}%)
                    </span>
                  </div>

                  {/* Individual Staff Active Cards Grid */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 12 }}>
                    {activeCardsList.filter((agent: any) => matchesPanelBranch(agent)).map((agent) => {
                      const isOnline = agent.currentStatus === "ONLINE";
                      const isIdle = agent.currentStatus === "IDLE";
                      const wasActive = agent.wasActiveOnDate;

                      return (
                        <div
                          key={agent.id}
                          onClick={() => {
                            setTrackingCallerId(String(agent.id));
                            setTab("attendance");
                          }}
                          style={{
                            background: "#FFFFFF",
                            border: wasActive
                              ? isOnline
                                ? "1.5px solid #10B981"
                                : "1px solid #99f6e4"
                              : "1px solid #E2E8F0",
                            borderRadius: 10,
                            padding: "12px 14px",
                            boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <div
                                style={{
                                  width: 32,
                                  height: 32,
                                  borderRadius: "50%",
                                  background: isOnline ? "#ECFDF5" : isIdle ? "#FFFBEB" : "#F1F5F9",
                                  color: isOnline ? "#059669" : isIdle ? "#B45309" : "#64748B",
                                  border: `1px solid ${isOnline ? "#A7F3D0" : isIdle ? "#FDE68A" : "#E2E8F0"}`,
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  fontWeight: 800,
                                  fontSize: "0.75rem",
                                }}
                              >
                                {agent.name.slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <div style={{ fontWeight: 800, fontSize: "0.85rem", color: "#0F172A" }}>{agent.name}</div>
                                <div style={{ fontSize: "0.6875rem", color: "#64748B", fontFamily: "var(--mono)" }}>{agent.empId}</div>
                              </div>
                            </div>

                            <span
                              className={`badge ${isOnline ? "b-green" : isIdle ? "b-yellow" : "b-gray"}`}
                              style={{ fontSize: "0.65rem", fontWeight: 800 }}
                            >
                              {agent.currentStatus}
                            </span>
                          </div>

                          <div style={{ borderTop: "1px solid #F1F5F9", paddingTop: 8, display: "flex", justifyContent: "space-between", fontSize: "0.72rem" }}>
                            <div>
                              <span style={{ color: "#64748B" }}>Worked: </span>
                              <strong style={{ color: wasActive ? "#0d9488" : "#94A3B8" }}>
                                {wasActive ? agent.activeHoursFormatted : "No Session"}
                              </strong>
                            </div>
                            <div>
                              <span style={{ color: "#64748B" }}>Sessions: </span>
                              <strong style={{ color: wasActive ? "#0F172A" : "#94A3B8" }}>{agent.sessionsCountToday}</strong>
                            </div>
                          </div>

                          {wasActive && (
                            <div style={{ marginTop: 4, fontSize: "0.6875rem", color: "#94A3B8", display: "flex", justifyContent: "space-between", fontFamily: "var(--mono)" }}>
                              <span>In: {agent.firstLoginIst ? agent.firstLoginIst.split(" ")[1] || "—" : "—"}</span>
                              <span>Last: {agent.lastActiveIst ? agent.lastActiveIst.split(" ")[1] || "—" : "—"}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* View 1: Live Staff Monitor Table */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                    Live {panelRoleLabel} Status &amp; Online Time
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#64748B" }}>
                    Showing {filteredCallers.length} active {panelRoleLabel.toLowerCase()}
                  </div>
                </div>

                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>{panelSingleLabel}</th>
                        <th>Status</th>
                        <th>Active Time Now</th>
                        <th>Last Login Time</th>
                        <th>Last Active Time</th>
                        <th>Last Logout Time</th>
                        <th>Device &amp; IP Address</th>
                        <th style={{ textAlign: "right", paddingRight: 16 }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCallers.length === 0 ? (
                        <tr>
                          <td colSpan={8} style={{ textAlign: "center", padding: 30, color: "#94A3B8" }}>
                            No {panelRoleLabel.toLowerCase()} found matching criteria.
                          </td>
                        </tr>
                      ) : (
                        filteredCallers.map((caller) => {
                          const isOnline = caller.currentStatus === "ONLINE";
                          const isIdle = caller.currentStatus === "IDLE";

                          return (
                            <tr
                              key={caller.id}
                              style={{
                                background: isOnline ? "#F0FDF4" : isIdle ? "#FFFBEB" : "transparent",
                              }}
                            >
                              <td>
                                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                                  <div
                                    style={{
                                      width: 34,
                                      height: 34,
                                      borderRadius: "50%",
                                      background: isOnline ? "#ECFDF5" : isIdle ? "#FFFBEB" : "#F1F5F9",
                                      color: isOnline ? "#059669" : isIdle ? "#B45309" : "#64748B",
                                      border: `1px solid ${isOnline ? "#A7F3D0" : isIdle ? "#FDE68A" : "#E2E8F0"}`,
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      fontWeight: 800,
                                      fontSize: "0.78rem",
                                    }}
                                  >
                                    {caller.name.slice(0, 2).toUpperCase()}
                                  </div>
                                  <div>
                                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                      <span style={{ fontWeight: 700, color: "#0F172A" }}>{caller.name}</span>
                                      {(caller as any).role && (
                                        <span className="badge b-purple" style={{ fontSize: "0.625rem", padding: "1px 5px", textTransform: "uppercase" }}>
                                          {(caller as any).role}
                                        </span>
                                      )}
                                      {(caller as any).branchName && (
                                        <span className="badge b-teal" style={{ fontSize: "0.625rem", padding: "1px 5px" }}>
                                          🏛️ {(caller as any).branchName}
                                        </span>
                                      )}
                                    </div>
                                    <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
                                      <span className="mono" style={{ fontWeight: 700, color: "#0d9488" }}>{caller.empId}</span> · {caller.phone}
                                    </div>
                                    <div style={{ fontSize: "0.6875rem", color: "#94A3B8" }}>{caller.email}</div>
                                  </div>
                                </div>
                              </td>
                              <td>
                                <span className={`badge ${isOnline ? "b-green" : isIdle ? "b-yellow" : "b-gray"}`}>
                                  {caller.currentStatus}
                                </span>
                              </td>
                              <td>
                                {isOnline || isIdle ? (
                                  <div>
                                    <div style={{ fontWeight: 800, color: "#0d9488" }}>
                                      {caller.currentSessionActiveMins} mins active
                                    </div>
                                    {caller.currentSessionIdleMins > 0 && (
                                      <div style={{ fontSize: "0.7rem", color: "#B45309" }}>
                                        {caller.currentSessionIdleMins} mins idle
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span style={{ color: "#94A3B8", fontSize: "0.75rem" }}>Session Closed</span>
                                )}
                              </td>
                              <td className="mono" style={{ fontSize: "0.75rem", color: "#334155" }}>
                                {caller.lastLoginIst}
                              </td>
                              <td className="mono" style={{ fontSize: "0.75rem", color: isOnline ? "#059669" : "#334155", fontWeight: isOnline ? 700 : 400 }}>
                                {caller.lastActiveIst}
                              </td>
                              <td className="mono" style={{ fontSize: "0.75rem", color: "#94A3B8" }}>
                                {caller.lastLogoutIst}
                              </td>
                              <td>
                                <div style={{ fontSize: "0.78rem", color: "#334155" }}>{caller.deviceInfo}</div>
                                <div className="mono" style={{ fontSize: "0.6875rem", color: "#94A3B8" }}>{caller.ipAddress}</div>
                              </td>
                              <td style={{ textAlign: "right", paddingRight: 16 }}>
                                <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                                  <button
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => {
                                      setTrackingCallerId(String(caller.id));
                                      setTab("attendance");
                                    }}
                                    style={{ padding: "4px 8px", fontSize: "0.72rem", fontWeight: 700, color: "#0d9488" }}
                                  >
                                    Logs
                                  </button>
                                  {(isOnline || isIdle) && (
                                    <button
                                      className="btn btn-ghost btn-sm"
                                      onClick={async () => {
                                        if (confirm(`Log out ${caller.name} now and end their session?`)) {
                                          await telecallerTrackingService.forceOffline(caller.id);
                                          showToast(`🔌 ${caller.name} has been logged out.`);
                                          loadPanelData();
                                        }
                                      }}
                                      style={{ padding: "4px 8px", fontSize: "0.72rem", fontWeight: 700, color: "#DC2626", background: "#FEF2F2", border: "1px solid #FECACA" }}
                                      title="Log Out"
                                    >
                                      🔌 Log Out
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* Tab: Daily Attendance & Working Hours Report */}
          {tab === "attendance" && (() => {
            const panelRoleLabel = getPanelRoleLabel(panelKey);
            const panelSingleLabel = getPanelSingleRoleLabel(panelKey);

            const callersOptions = ((trackingData?.telecallers && trackingData.telecallers.length > 0)
              ? trackingData.telecallers
              : (trackingData?.liveTelecallers && trackingData.liveTelecallers.length > 0)
                ? trackingData.liveTelecallers
                : (members || []).map((m: any, idx) => {
                    const rawEmpId = m.empId || m.emp_id || (String(m.id).startsWith("EMP-") ? m.id : `EMP-${m.dbId || m.id || idx + 1}`);
                    const cleanEmpId = String(rawEmpId).replace(/^(EMP-)+/, "EMP-");
                    return {
                      id: m.dbId || (typeof m.id === "number" ? m.id : parseInt(String(m.id).replace(/\D/g, ""), 10) || idx + 1),
                      empId: cleanEmpId,
                      name: m.name || `Staff ${idx + 1}`,
                      email: m.email || "—",
                      phone: m.phone || "—",
                      role: m.role || panelSingleLabel,
                      branchName: m.branch_name || m.branchName || m.branch || null,
                      branchId: m.branch_id || m.branchId || null,
                      currentStatus: String(m.status || "").toUpperCase() === "ACTIVE" ? "ONLINE" : (m.status || "OFFLINE"),
                    };
                  })).filter((c: any) => matchesPanelBranch(c));

            return (
              <div>
                {/* Top Controls & Filter Toolbar */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 12,
                    background: "#F8FAFC",
                    padding: "14px 18px",
                    borderRadius: 12,
                    border: "1px solid #E2E8F0",
                    marginBottom: 20,
                  }}
                >
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
                    <div style={{ display: "flex", background: "#FFFFFF", borderRadius: 8, padding: 2, border: "1px solid #CBD5E1" }}>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          const d = getTodayIstString();
                          setTrackingDate(d);
                          reloadTracking(d, trackingCallerId);
                        }}
                        style={{
                          background: trackingDate === getTodayIstString() ? "#f0fdfa" : "transparent",
                          color: trackingDate === getTodayIstString() ? "#042f2e" : "#64748B",
                          fontWeight: 700,
                          border: "none",
                          padding: "4px 10px",
                          fontSize: "0.75rem",
                        }}
                      >
                        Today
                      </button>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          const now = new Date();
                          const istOffset = 5.5 * 60 * 60 * 1000;
                          const istDate = new Date(now.getTime() + istOffset);
                          istDate.setDate(istDate.getDate() - 1);
                          const d = istDate.toISOString().split("T")[0];
                          setTrackingDate(d);
                          reloadTracking(d, trackingCallerId);
                        }}
                        style={{
                          background: trackingDate !== getTodayIstString() ? "#f0fdfa" : "transparent",
                          color: trackingDate !== getTodayIstString() ? "#042f2e" : "#64748B",
                          fontWeight: 700,
                          border: "none",
                          padding: "4px 10px",
                          fontSize: "0.75rem",
                        }}
                      >
                        Yesterday
                      </button>
                    </div>

                    <input
                      type="date"
                      value={trackingDate}
                      onChange={(e) => {
                        setTrackingDate(e.target.value);
                        reloadTracking(e.target.value, trackingCallerId);
                      }}
                      className="input"
                      style={{ width: "auto", padding: "5px 10px", fontSize: "0.8125rem", fontWeight: 600, background: "#FFFFFF" }}
                    />

                    <select
                      value={trackingCallerId}
                      onChange={(e) => {
                        setTrackingCallerId(e.target.value);
                        reloadTracking(trackingDate, e.target.value);
                      }}
                      className="select"
                      style={{ width: "auto", padding: "5px 12px", fontSize: "0.8125rem", fontWeight: 600, minWidth: 160 }}
                    >
                      <option value="all">All {panelRoleLabel} ({callersOptions.length})</option>
                      {callersOptions.map((tc) => (
                        <option key={tc.id} value={String(tc.id)}>
                          {tc.name} ({tc.empId})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input
                      type="text"
                      placeholder={`Search by ${panelSingleLabel.toLowerCase()}, email, session ID...`}
                      value={trackingSearch}
                      onChange={(e) => setTrackingSearch(e.target.value)}
                      className="input"
                      style={{ width: 240, padding: "5px 10px", fontSize: "0.8125rem" }}
                    />

                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => reloadTracking()}
                      disabled={trackingRefreshing}
                      style={{ padding: "6px 12px", fontWeight: 700 }}
                    >
                      🔄 Refresh
                    </button>

                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        if (!trackingData) return;
                        const csvContent =
                          `Session ID,EMP ID,${panelSingleLabel} Name,Email,Date,Login Time IST,Logout Time IST,Logout Reason,Active Mins,Idle Mins,Total Mins,IP Address,Device\n` +
                          (trackingData.attendance || [])
                            .map(
                              (s) =>
                                `"${s.sessionId}","${s.empId}","${s.telecallerName || (s as any).staffName || ""}","${s.telecallerEmail || (s as any).staffEmail || ""}","${s.dateKey}","${s.loginTimeIst}","${s.logoutTimeIst}","${s.logoutReason}","${s.activeDurationMinutes}","${s.idleDurationMinutes}","${s.totalSessionMinutes}","${s.ipAddress}","${s.deviceInfo}"`
                            )
                            .join("\n");
                        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
                        const url = URL.createObjectURL(blob);
                        const link = document.createElement("a");
                        link.href = url;
                        link.download = `${panelKey}_attendance_${trackingDate}.csv`;
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                      }}
                      style={{ padding: "6px 12px", fontWeight: 700, color: "#0d9488" }}
                    >
                      📥 Download CSV
                    </button>
                  </div>
                </div>

                {/* View 2: Daily Attendance Report Table */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                    Daily Attendance &amp; Work Hours Report ({trackingDate})
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#64748B" }}>
                    Total Sessions: <strong>{(trackingData?.attendance || []).filter((s: any) => matchesPanelBranch(s)).length}</strong>
                  </div>
                </div>

                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Session ID</th>
                        <th>{panelSingleLabel} / Staff</th>
                        <th>Login Time</th>
                        <th>Logout Time</th>
                        <th>Status / Reason</th>
                        <th>Active Time</th>
                        <th>Idle Time</th>
                        <th>Total Time</th>
                        <th>Device &amp; IP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(!trackingData?.attendance || trackingData.attendance.length === 0) ? (
                        <tr>
                          <td colSpan={9} style={{ textAlign: "center", padding: 30, color: "#94A3B8" }}>
                            No login sessions recorded on {trackingDate}{trackingCallerId !== "all" ? " for selected staff member." : ` for ${panelRoleLabel.toLowerCase()}.`}
                          </td>
                        </tr>
                      ) : (
                        trackingData.attendance
                          .filter((s) => {
                            const matchSearch =
                              trackingSearch === "" ||
                              (s.telecallerName || (s as any).staffName || "").toLowerCase().includes(trackingSearch.toLowerCase()) ||
                              (s.telecallerEmail || (s as any).staffEmail || "").toLowerCase().includes(trackingSearch.toLowerCase()) ||
                              s.empId.toLowerCase().includes(trackingSearch.toLowerCase()) ||
                              (s.sessionId && s.sessionId.toLowerCase().includes(trackingSearch.toLowerCase()));
                            const matchBranch = matchesPanelBranch(s);
                            return matchSearch && matchBranch;
                          })
                          .map((session) => {
                            const isAutoLogout = session.logoutReason === "AUTO_LOGOUT_INACTIVITY";
                            const isInProgress = session.logoutReason === "ACTIVE / IN PROGRESS" || session.logoutReason === "SESSION_ACTIVE" || session.logoutReason === "IDLE_IN_PROGRESS";
                            const isManual = session.logoutReason === "MANUAL";

                            return (
                              <tr
                                key={session.id}
                                style={{
                                  background: isInProgress ? "#F0FDF4" : isAutoLogout ? "#FEF2F2" : "transparent",
                                }}
                              >
                                <td className="mono" style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: 700 }}>
                                  #{session.id}
                                </td>
                                <td>
                                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                    <span style={{ fontWeight: 700, color: "#0F172A" }}>{session.telecallerName || (session as any).staffName}</span>
                                    {(session as any).staffRole && (
                                      <span className="badge b-purple" style={{ fontSize: "0.625rem", padding: "1px 5px", textTransform: "uppercase" }}>
                                        {(session as any).staffRole}
                                      </span>
                                    )}
                                    {(session as any).branchName && (
                                      <span className="badge b-teal" style={{ fontSize: "0.625rem", padding: "1px 5px" }}>
                                        🏛️ {(session as any).branchName}
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
                                    <span className="mono" style={{ fontWeight: 700, color: "#0d9488" }}>{session.empId}</span> · {session.telecallerEmail || (session as any).staffEmail}
                                  </div>
                                </td>
                                <td className="mono" style={{ fontSize: "0.75rem", color: "#059669", fontWeight: 700 }}>
                                  {session.loginTimeIst}
                                </td>
                                <td className="mono" style={{ fontSize: "0.75rem", color: session.logoutTimeIst === "—" ? "#0d9488" : "#64748B", fontWeight: session.logoutTimeIst === "—" ? 700 : 400 }}>
                                  {session.logoutTimeIst}
                                </td>
                                <td>
                                  <span
                                    className={`badge ${isInProgress ? "b-blue" : isAutoLogout ? "b-red" : isManual ? "b-gray" : "b-yellow"
                                      }`}
                                  >
                                    {session.logoutReason}
                                  </span>
                                </td>
                                <td style={{ fontWeight: 700, color: "#0d9488" }}>
                                  {session.activeDurationMinutes} mins
                                </td>
                                <td style={{ color: "#B45309" }}>
                                  {session.idleDurationMinutes} mins
                                </td>
                                <td style={{ fontWeight: 800, color: "#0F172A" }}>
                                  {session.totalSessionMinutes} mins
                                </td>
                                <td>
                                  <div style={{ fontSize: "0.75rem", color: "#334155" }}>{session.deviceInfo}</div>
                                  <div className="mono" style={{ fontSize: "0.6875rem", color: "#94A3B8" }}>{session.ipAddress}</div>
                                </td>
                              </tr>
                            );
                          })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* Team / Personnel Tab */}
          {tab === "team" && (
            <div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginBottom: 14 }}>
                <button
                  type="button"
                  className="btn btn-md"
                  onClick={() => onNav("users")}
                  style={{
                    background: "linear-gradient(135deg, #0d9488 0%, #059669 100%)",
                    color: "#FFFFFF",
                    fontWeight: 700,
                    border: "none",
                    borderRadius: 8,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 6
                  }}
                >
                  <span>📊</span>
                  <span>Bulk Upload Staff (Excel / CSV)</span>
                </button>
                <button className="btn btn-primary btn-md" onClick={() => onNav("users")}>
                  ＋ Add Staff Member
                </button>
              </div>
              <div className="table-responsive">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Staff ID</th>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Phone</th>
                      <th>Status</th>
                      <th>Assigned</th>
                      <th>Done / Closed</th>
                      <th>Performance</th>
                      <th>Last Active</th>
                      <th>Joined Date</th>
                      <th style={{ textAlign: "right", paddingRight: 16 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {((panelKey === "telecaller" && tcData?.roster) ? filteredTcRoster : ((panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") && fcuData?.roster) ? filteredFcuRoster : (panelKey === "field" && fieldData?.roster) ? filteredFieldRoster : ((panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") && creditData?.roster) ? filteredCreditRoster : ((panelKey === "collection" || panelKey === "recovery" || panelKey === "collection_manager") && collectionData?.roster) ? filteredCollectionRoster : ((panelKey === "accountant" || panelKey === "accounts" || panelKey === "disbursal" || panelKey === "disbursement") && accountantData?.roster) ? filteredAccountantRoster : members.filter((m: any) => matchesPanelBranch(m))).map((m: any) => (
                      <tr key={m.id}>
                        <td>
                          <span className="mono" style={{ fontSize: "0.75rem", fontWeight: 700, color: meta.color, whiteSpace: "nowrap" }}>
                            {m.id}
                          </span>
                        </td>
                        <td style={{ fontWeight: 700, color: "#0F172A", whiteSpace: "nowrap" }}>
                          <div>{m.name}</div>
                          {m.branchName && (
                            <div style={{ fontSize: "0.68rem", color: "#0F766E", fontWeight: 600, display: "flex", alignItems: "center", gap: 3, marginTop: 2 }}>
                              <span>🏢 {m.branchName}</span>
                            </div>
                          )}
                        </td>
                        <td style={{ fontSize: "0.75rem", color: "#64748B" }}>{m.email}</td>
                        <td className="mono" style={{ fontSize: "0.75rem", whiteSpace: "nowrap" }}>{m.phone}</td>
                        <td>
                          <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
                            <Bdg t={m.status} />
                            <span
                              style={{
                                fontSize: "0.625rem",
                                fontWeight: 800,
                                padding: "1px 6px",
                                borderRadius: 10,
                                background: (m.isOnline || m.currentStatus === "ONLINE" || m.presenceStatus === "ONLINE") ? "#DCFCE7" : (m.isIdle || m.currentStatus === "IDLE" || m.presenceStatus === "IDLE") ? "#FEF9C3" : "#F1F5F9",
                                color: (m.isOnline || m.currentStatus === "ONLINE" || m.presenceStatus === "ONLINE") ? "#166534" : (m.isIdle || m.currentStatus === "IDLE" || m.presenceStatus === "IDLE") ? "#854D0E" : "#64748B",
                                border: `1px solid ${(m.isOnline || m.currentStatus === "ONLINE" || m.presenceStatus === "ONLINE") ? "#BBF7D0" : (m.isIdle || m.currentStatus === "IDLE" || m.presenceStatus === "IDLE") ? "#FEF08A" : "#E2E8F0"}`
                              }}
                            >
                              {(m.isOnline || m.currentStatus === "ONLINE" || m.presenceStatus === "ONLINE") ? "🟢 ONLINE" : (m.isIdle || m.currentStatus === "IDLE" || m.presenceStatus === "IDLE") ? "🟡 IDLE" : "🔴 OFFLINE"}
                            </span>
                          </div>
                        </td>
                        <td className="mono" style={{ fontWeight: 700 }}>{m.assigned ?? m.cases}</td>
                        <td className="mono" style={{ fontWeight: 700, color: "#059669" }}>{m.closed}</td>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <div style={{ width: 44, height: 5, background: "#F1F5F9", borderRadius: 3, overflow: "hidden" }}>
                              <div
                                style={{
                                  height: "100%",
                                  width: `${m.perf}%`,
                                  background: m.perf >= 80 ? "#059669" : m.perf >= 60 ? "#F59E0B" : "#EF4444",
                                }}
                              />
                            </div>
                            <span className="mono" style={{ fontSize: "0.7rem", fontWeight: 800 }}>
                              {m.perf}%
                            </span>
                          </div>
                        </td>
                        <td style={{ fontSize: "0.7rem", color: "#64748B", fontFamily: "var(--mono)", whiteSpace: "nowrap" }}>{m.lastActive || m.lastLogin}</td>
                        <td style={{ fontSize: "0.7rem", color: "#94A3B8", whiteSpace: "nowrap" }}>{m.joined}</td>
                        <td style={{ textAlign: "right", paddingRight: 16 }}>
                          <div style={{ display: "inline-flex", gap: 4, whiteSpace: "nowrap" }}>

                            <button
                              className="btn btn-ghost btn-sm"
                              style={{ color: "#475569", fontWeight: 600, padding: "4px 8px", fontSize: "0.72rem", background: "#F8FAFC", border: "1px solid #E2E8F0" }}
                              onClick={() => {
                                setResetPassM(m);
                                setNewPassword(`FriendlySalary@${new Date().getFullYear()}`);
                              }}
                              title="Reset Password"
                            >
                              Reset Pass
                            </button>
                            {m.status === "Active" && (
                              <button
                                className="btn btn-danger-soft btn-sm"
                                style={{ padding: "4px 8px", fontSize: "0.72rem" }}
                                disabled={loadingAction === m.id}
                                onClick={() => handleStatusToggle(m, "Locked")}
                              >
                                Block
                              </button>
                            )}
                            {m.status === "Locked" && (
                              <button
                                className="btn btn-success-soft btn-sm"
                                style={{ padding: "4px 8px", fontSize: "0.72rem" }}
                                disabled={loadingAction === m.id}
                                onClick={() => handleStatusToggle(m, "Active")}
                              >
                                Unblock
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Master Queue Tab (Cases Tab) */}
          {tab === "cases" && (
            <div>
              {/* Telecaller Master Queue */}
              {panelKey === "telecaller" && tcData && (
                <div>
                  {/* Top Calling Queue Header Title & Chips */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 16,
                      flexWrap: "wrap",
                      gap: 12
                    }}
                  >
                    <div>
                      <h3 style={{ fontSize: "1.35rem", fontWeight: 900, color: "#0F172A", margin: 0, letterSpacing: "-0.02em" }}>
                        {(() => {
                          if (stageFilter === "all") return "All Telecalling & Customer Leads";
                          if (stageFilter === "fresh") return "Fresh Applications Queue";
                          if (stageFilter === "inprogress") return "Calling In Progress Queue";
                          if (stageFilter === "followup") return "Follow-Up Required Queue";
                          if (stageFilter === "docspending") return "Documents Pending Queue";
                          if (stageFilter === "senttofcu" || stageFilter === "fcu") return "Qualified & Sent to FCU";
                          if (stageFilter === "senttocredit" || stageFilter === "credit") return "Forwarded to Credit Desk";
                          if (stageFilter === "rejected") return "Rejected / Dropped Leads";
                          return `Calling Leads (${stageFilter})`;
                        })()}
                      </h3>
                      <div style={{ fontSize: "0.78rem", color: "#64748B", marginTop: 2 }}>
                        Live customer lead qualification, call disposition &amp; round-robin assignments in Indian Standard Time (IST)
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={exportTelecallerLeadsToExcel}
                        style={{
                          fontWeight: 700,
                          fontSize: "0.8125rem",
                          padding: "7px 14px",
                          borderRadius: 8,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6
                        }}
                        title="Download Telecaller Leads as Excel spreadsheet"
                      >
                        <span>📥</span>
                        <span>Export to Excel</span>
                      </button>

                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={handleAutoDistributeLeads}
                        disabled={distributing}
                        style={{
                          fontWeight: 800,
                          fontSize: "0.8125rem",
                          padding: "7px 14px",
                          borderRadius: 8,
                          background: "#0d9488",
                          borderColor: "#0d9488",
                          color: "#FFFFFF",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          cursor: distributing ? "wait" : "pointer"
                        }}
                        title="Evenly distribute unassigned leads to online telecallers"
                      >
                        <span>⚡</span>
                        <span>{distributing ? "Distributing..." : "Auto Distribute Leads"}</span>
                      </button>
                    </div>
                  </div>

                  {/* Telecaller Quick Status Pill Tabs (Strict 8 Statuses matching FCU and Credit) */}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
                    {[
                      { key: "all", label: "All Calling Leads", count: tcCallerPool.length, color: "#0d9488", bg: "#f0fdfa" },
                      {
                        key: "fresh",
                        label: "Fresh Leads",
                        count: tcCallerPool.filter((x: any) => {
                          const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                          return !s || s === 'NEW_LEAD' || s === 'FRESH_LEAD' || s === 'PENDING' || s === 'TELECALLER_PENDING' || s === 'NEW' || s === 'UNASSIGNED';
                        }).length,
                        color: "#2563EB",
                        bg: "#EFF6FF"
                      },
                      {
                        key: "inprogress",
                        label: "In Progress",
                        count: tcCallerPool.filter((x: any) => {
                          const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                          return s.includes('PROGRESS') || s.includes('CONNECT') || s.includes('CALLING') || s === 'INTERESTED';
                        }).length,
                        color: "#7C3AED",
                        bg: "#F5F3FF"
                      },
                      {
                        key: "followup",
                        label: "Follow-Up",
                        count: tcCallerPool.filter((x: any) => {
                          const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                          return s.includes('FOLLOW') || s.includes('CALL_BACK') || s.includes('CALLBACK') || s.includes('BUSY') || s.includes('RINGING');
                        }).length,
                        color: "#D97706",
                        bg: "#FEF3C7"
                      },
                      {
                        key: "docspending",
                        label: "Docs Pending",
                        count: tcCallerPool.filter((x: any) => {
                          const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                          return s.includes('DOC') || s === 'DOCUMENTS_PENDING' || s === 'DOCUMENTS_UPLOADED' || s === 'DOC_PENDING';
                        }).length,
                        color: "#EA580C",
                        bg: "#FFF7ED"
                      },
                      {
                        key: "senttocredit",
                        label: "Sent to Credit",
                        count: tcCallerPool.filter((x: any) => {
                          const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                          return (s.includes('CREDIT') || s === 'SENT_TO_CREDIT' || s === 'TELECALLER_COMPLETED' || s === 'SANCTION' || s.includes('DISBURS') || s === 'QUALIFIED_TO_FCU' || s === 'SENT_TO_FCU') && !s.includes('REJECT');
                        }).length,
                        color: "#0D9488",
                        bg: "#F0FDFA"
                      },
                      {
                        key: "rejected",
                        label: "Rejected",
                        count: tcCallerPool.filter((x: any) => {
                          const s = String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim();
                          return s.includes('REJECT') || s.includes('NOT_INTERESTED') || s.includes('DECLINE') || s.includes('FRAUD') || s.includes('WRONG_NUMBER') || s.includes('NOT_REACHABLE') || s.includes('BLACKLIST');
                        }).length,
                        color: "#DC2626",
                        bg: "#FEF2F2"
                      }
                    ].map(tabItem => {
                      const isActive = stageFilter === tabItem.key || (tabItem.key === "all" && stageFilter === "all");
                      return (
                        <button
                          key={tabItem.key}
                          type="button"
                          onClick={() => {
                            setStageFilter(tabItem.key);
                            setTcPage(1);
                          }}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            padding: "6px 14px",
                            borderRadius: 8,
                            fontSize: "0.8125rem",
                            fontWeight: 700,
                            cursor: "pointer",
                            background: isActive ? tabItem.color : tabItem.bg,
                            color: isActive ? "#FFFFFF" : tabItem.color,
                            border: `1px solid ${isActive ? tabItem.color : tabItem.color + '40'}`,
                            transition: "all 0.15s ease",
                            boxShadow: isActive ? `0 2px 8px ${tabItem.color}35` : "none"
                          }}
                        >
                          <span>{tabItem.label}</span>
                          <span
                            style={{
                              background: isActive ? "rgba(255, 255, 255, 0.25)" : tabItem.color + '20',
                              color: isActive ? "#FFFFFF" : tabItem.color,
                              padding: "1px 6px",
                              borderRadius: 12,
                              fontSize: "0.72rem",
                              fontWeight: 800
                            }}
                          >
                            {tabItem.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Filter Toolbar */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 16,
                      flexWrap: "wrap",
                      gap: 12,
                      background: "#F8FAFC",
                      padding: "12px 16px",
                      borderRadius: 10,
                      border: "1px solid #E2E8F0"
                    }}
                  >
                    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                      <div>
                        <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, marginRight: 6 }}>Caller:</span>
                        <select
                          value={callerFilter}
                          onChange={e => setCallerFilter(e.target.value)}
                          style={{
                            padding: "6px 10px",
                            borderRadius: 6,
                            border: "1px solid #CBD5E1",
                            fontSize: "0.8125rem",
                            background: "#fff",
                            fontWeight: 600
                          }}
                        >
                          <option value="all">All Telecallers ({filteredTcQueue.length})</option>
                          {filteredTcRoster.map((c: any) => {
                            const count = filteredTcQueue.filter((x: any) =>
                              String(x.telecallerId) === String(c.dbId) ||
                              (x.telecallerName && x.telecallerName.toLowerCase() === c.name.toLowerCase())
                            ).length;
                            return (
                              <option key={c.dbId} value={String(c.dbId)}>
                                {c.name} {c.branchCode ? `[${c.branchCode}]` : ""} ({count})
                              </option>
                            );
                          })}
                          <option value="unassigned">
                            Unassigned ({filteredTcQueue.filter((x: any) => !x.telecallerId || x.telecallerName === "Unassigned").length})
                          </option>
                        </select>
                      </div>

                      {(callerFilter !== "all" || stageFilter !== "all" || searchLeadQuery) && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setCallerFilter("all");
                            setStageFilter("all");
                            setSearchLeadQuery("");
                          }}
                          style={{
                            padding: "4px 8px",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            color: "#DC2626",
                            background: "#FEF2F2",
                            border: "1px solid #FECACA",
                            borderRadius: 6,
                            cursor: "pointer"
                          }}
                          title="Reset all active filters"
                        >
                          ✕ Reset Filters ({filteredTcQueue.length} shown)
                        </button>
                      )}
                    </div>

                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          background: "#ECFDF5",
                          border: "1px solid #A7F3D0",
                          padding: "4px 10px",
                          borderRadius: 20,
                          fontSize: "0.75rem",
                          fontWeight: 700,
                          color: "#065F46"
                        }}
                        title="Auto-Distributor is permanently ON in the background: Incoming leads are automatically load-balanced every 15 seconds"
                      >
                        <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: "#10B981", boxShadow: "0 0 6px #10B981" }} />
                        <span>Auto Assign: Always ON</span>
                      </div>

                      <input
                        type="text"
                        placeholder="Search name, phone, lead..."
                        value={searchLeadQuery}
                        onChange={e => setSearchLeadQuery(e.target.value)}
                        style={{
                          padding: "6px 12px",
                          borderRadius: 6,
                          border: "1px solid #CBD5E1",
                          fontSize: "0.8125rem",
                          width: 220
                        }}
                      />
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={loadPanelData}
                        title="Reload Awaiting"
                        style={{ padding: "6px 10px" }}
                      >
                        🔄
                      </button>
                    </div>
                  </div>

                  {/* Leads Queue Table */}
                  <div className="table-responsive">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th style={{ width: 44, textAlign: "center" }}>#</th>
                          <th>Lead ID</th>
                          <th>Customer Name</th>
                          <th>Mobile</th>
                          <th>Job / Monthly Salary</th>
                          <th>Assigned Telecaller</th>
                          <th>Status / Step</th>
                          <th>Last Action / Note</th>
                          <th style={{ textAlign: "right", paddingRight: 16 }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredTcQueue.length === 0 ? (
                          <tr>
                            <td colSpan={9} style={{ textAlign: "center", padding: 30, color: "#94A3B8" }}>
                              No leads matching the selected filter.
                            </td>
                          </tr>
                        ) : (
                          paginatedTcQueue.map((lead: any, idx: number) => (
                            <tr key={lead.userId}>
                              <td style={{ textAlign: "center", color: "#64748B", fontSize: "0.75rem", fontWeight: 700 }}>
                                {(safeTcPage - 1) * TC_PAGE_SIZE + idx + 1}
                              </td>
                              <td>
                                <span className="mono" style={{ fontSize: "0.75rem", fontWeight: 700, color: "#0d9488" }}>
                                  {lead.leadNumber}
                                </span>
                              </td>
                              <td>
                                <div style={{ fontWeight: 700, color: "#0F172A" }}>{lead.name}</div>
                                <div style={{ fontSize: "0.6875rem", color: "#64748B", display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 2 }}>
                                  <span>{lead.city}</span>
                                  {lead.branchName && (
                                    <span style={{ fontSize: "0.625rem", background: "#ECFDF5", color: "#065F46", padding: "1px 6px", borderRadius: 4, fontWeight: 700, border: "1px solid #A7F3D0" }}>
                                      🏢 {lead.branchName}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="mono" style={{ fontSize: "0.78rem" }}>
                                {lead.mobile}
                              </td>
                              <td>
                                <div style={{ fontSize: "0.8125rem", fontWeight: 600, color: "#334155" }}>
                                  {lead.employer}
                                </div>
                                <div className="mono" style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 700 }}>
                                  {fmt(lead.salary)}/mo
                                </div>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAssignLeadM(lead);
                                    setTargetTelecallerId(lead.telecallerId ? String(lead.telecallerId) : "unassigned");
                                    setAssignNotes("");
                                  }}
                                  style={{
                                    fontSize: "0.72rem",
                                    fontWeight: 700,
                                    background: lead.telecallerName === "Unassigned" ? "#FEF2F2" : "#f0fdfa",
                                    color: lead.telecallerName === "Unassigned" ? "#DC2626" : "#0d9488",
                                    padding: "4px 8px",
                                    borderRadius: 6,
                                    border: `1px solid ${lead.telecallerName === "Unassigned" ? "#FECACA" : "#99f6e4"}`,
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 5,
                                    transition: "all 0.15s ease",
                                  }}
                                  title="Click to manually assign or change telecaller"
                                >
                                  <span>👤 {lead.telecallerName}</span>
                                  <span style={{ fontSize: "0.65rem", opacity: 0.7 }}>✏️</span>
                                </button>
                              </td>
                              <td>
                                <span
                                  style={{
                                    fontSize: "0.6875rem",
                                    fontWeight: 800,
                                    padding: "2px 7px",
                                    borderRadius: 4,
                                    background: lead.stage === "REJECTED" ? "#FEE2E2" : lead.stage === "SENT TO FCU" || lead.stage === "COMPLETED" ? "#ECFDF5" : lead.stage.includes("PROGRESS") || lead.stage === "CONNECTED" ? "#FEF3C7" : "#F1F5F9",
                                    color: lead.stage === "REJECTED" ? "#DC2626" : lead.stage === "SENT TO FCU" || lead.stage === "COMPLETED" ? "#059669" : lead.stage.includes("PROGRESS") || lead.stage === "CONNECTED" ? "#D97706" : "#475569"
                                  }}
                                >
                                  {lead.stage}
                                </span>
                              </td>
                              <td>
                                <div style={{ fontSize: "0.75rem", color: "#475569", maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={lead.lastRemarks}>
                                  {lead.lastRemarks}
                                </div>
                                <div className="mono" style={{ fontSize: "0.6875rem", color: "#94A3B8" }}>
                                  {lead.lastActivity}
                                </div>
                              </td>
                              <td style={{ textAlign: "right", paddingRight: 16 }}>
                                <div style={{ display: "inline-flex", gap: 6, alignItems: "center", whiteSpace: "nowrap" }}>
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    style={{
                                      padding: "4px 10px",
                                      fontSize: "0.75rem",
                                      fontWeight: 700,
                                      cursor: "pointer",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 4,
                                      background: "#EFF6FF",
                                      color: "#2563EB",
                                      border: "1px solid #BFDBFE"
                                    }}
                                    onClick={() => {
                                      setTcDispositionM(lead);
                                      setTcSelectedDisposition("CONNECTED");
                                      setTcDispositionRemarks(lead.lastRemarks || "");
                                      setTcNextCallDate("");
                                    }}
                                    title="Log Call Disposition & Notes"
                                  >
                                    <span>📞</span>
                                    <span>Call / Log</span>
                                  </button>

                                  <button
                                    className="btn btn-secondary btn-sm"
                                    style={{
                                      padding: "4px 10px",
                                      fontSize: "0.75rem",
                                      fontWeight: 700,
                                      cursor: "pointer",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 4,
                                      background: "#ECFDF5",
                                      color: "#059669",
                                      border: "1px solid #A7F3D0"
                                    }}
                                    onClick={() => {
                                      setTcMoveToFcuM(lead);
                                      setTcFcuRemarks("KYC documents collected. Qualified and transferred to Credit Underwriting.");
                                    }}
                                    title="Qualify Lead & Send to Credit Underwriting"
                                  >
                                    <span>🏦</span>
                                    <span>To Credit</span>
                                  </button>

                                  <button
                                    className="btn btn-ghost btn-sm"
                                    style={{
                                      padding: "4px 10px",
                                      fontSize: "0.75rem",
                                      fontWeight: 700,
                                      cursor: "pointer",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 4,
                                      background: "#f0fdfa",
                                      color: "#0d9488",
                                      border: "1px solid #99f6e4"
                                    }}
                                    onClick={() => {
                                      setAssignLeadM(lead);
                                      setTargetTelecallerId(lead.telecallerId ? String(lead.telecallerId) : "unassigned");
                                      setAssignNotes("");
                                    }}
                                    title="Manually assign or reassign this lead to a specific telecaller"
                                  >
                                    <span>👤</span>
                                    <span>{lead.telecallerName === "Unassigned" ? "Assign" : "Reassign"}</span>
                                  </button>

                                  <button
                                    className="btn btn-secondary btn-sm"
                                    style={{ padding: "4px 10px", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}
                                    onClick={() => {
                                      navigate(`/customers?search=${lead.mobile}&from=telecaller`);
                                    }}
                                    title="View Customer Profile"
                                  >
                                    <span>👁️</span>
                                    <span>View</span>
                                  </button>

                                  {lead.stage === "REJECTED" ? (
                                    <span style={{ fontSize: "0.72rem", color: "#DC2626", fontWeight: 800, padding: "4px 8px", background: "#FEF2F2", borderRadius: 6, border: "1px solid #FECACA" }}>
                                      ✕ Rejected
                                    </span>
                                  ) : (
                                    <button
                                      className="btn btn-danger-soft btn-sm"
                                      style={{ padding: "4px 10px", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}
                                      onClick={() => {
                                        setRejectLeadM(lead);
                                        setRejectReason("Customer profile / documents rejected by Admin");
                                      }}
                                      title="Reject Lead"
                                    >
                                      <span>✕</span>
                                      <span>Reject</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Clean Pagination Bar (20 leads per page) */}
                  {filteredTcQueue.length > 0 && (
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginTop: 16,
                        padding: "12px 16px",
                        background: "#F8FAFC",
                        borderRadius: 10,
                        border: "1px solid #E2E8F0",
                        flexWrap: "wrap",
                        gap: 12
                      }}
                    >
                      <div style={{ fontSize: "0.8125rem", color: "#475569", fontWeight: 600 }}>
                        Showing <strong style={{ color: "#0F172A" }}>{tcStartIndex}</strong> to <strong style={{ color: "#0F172A" }}>{tcEndIndex}</strong> of <strong style={{ color: "#0d9488" }}>{filteredTcQueue.length}</strong> leads (Page {safeTcPage} of {totalTcPages})
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={safeTcPage <= 1}
                          onClick={() => setTcPage(p => Math.max(1, p - 1))}
                          style={{
                            padding: "5px 12px",
                            fontSize: "0.8125rem",
                            fontWeight: 700,
                            background: safeTcPage <= 1 ? "#F1F5F9" : "#FFFFFF",
                            color: safeTcPage <= 1 ? "#94A3B8" : "#1E293B",
                            border: "1px solid #CBD5E1",
                            borderRadius: 6,
                            cursor: safeTcPage <= 1 ? "not-allowed" : "pointer"
                          }}
                        >
                          ← Prev
                        </button>

                        {/* Page Numbers */}
                        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                          {Array.from({ length: totalTcPages }, (_, i) => i + 1)
                            .filter(p => p === 1 || p === totalTcPages || (p >= safeTcPage - 2 && p <= safeTcPage + 2))
                            .map((p, idx, arr) => {
                              const prev = arr[idx - 1];
                              const hasGap = prev && p - prev > 1;
                              return (
                                <span key={p} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                                  {hasGap && <span style={{ color: "#94A3B8", padding: "0 4px", fontSize: "0.8125rem" }}>...</span>}
                                  <button
                                    type="button"
                                    onClick={() => setTcPage(p)}
                                    style={{
                                      minWidth: 32,
                                      height: 32,
                                      padding: "0 6px",
                                      borderRadius: 6,
                                      fontSize: "0.8125rem",
                                      fontWeight: p === safeTcPage ? 800 : 600,
                                      background: p === safeTcPage ? "#0d9488" : "#FFFFFF",
                                      color: p === safeTcPage ? "#FFFFFF" : "#334155",
                                      border: p === safeTcPage ? "1px solid #0d9488" : "1px solid #CBD5E1",
                                      cursor: "pointer",
                                      transition: "all 0.15s ease"
                                    }}
                                  >
                                    {p}
                                  </button>
                                </span>
                              );
                            })}
                        </div>

                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={safeTcPage >= totalTcPages}
                          onClick={() => setTcPage(p => Math.min(totalTcPages, p + 1))}
                          style={{
                            padding: "5px 12px",
                            fontSize: "0.8125rem",
                            fontWeight: 700,
                            background: safeTcPage >= totalTcPages ? "#F1F5F9" : "#FFFFFF",
                            color: safeTcPage >= totalTcPages ? "#94A3B8" : "#1E293B",
                            border: "1px solid #CBD5E1",
                            borderRadius: 6,
                            cursor: safeTcPage >= totalTcPages ? "not-allowed" : "pointer"
                          }}
                        >
                          Next →
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* FCU Master Verification Queue */}
              {(panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") && fcuData && (() => {
                const dateFilteredAll = (fcuData.queue || []).filter((item: any) =>
                  (isDateFiltered ? isItemDateInRange(getLeadActivityDate(item), panelStartDate, panelEndDate) : true) &&
                  matchesPanelBranch(item)
                );

                const unassignedCount = dateFilteredAll.filter((x: any) => !x.officerId && (!x.reviewedBy || x.officerName === "Unassigned")).length;

                return (
                  <div>
                    {/* Top FCU Queue Header Title & Chips */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 16,
                        flexWrap: "wrap",
                        gap: 12
                      }}
                    >
                      <div>
                        <h3 style={{ fontSize: "1.35rem", fontWeight: 900, color: "#0F172A", margin: 0, letterSpacing: "-0.02em" }}>
                          {(() => {
                            if (fcuStageFilter === "all") return "All Credit Verification Leads";
                            const matchedDef = CREDIT_STATUS_DEFINITIONS.find(d => d.key === fcuStageFilter);
                            return matchedDef ? `${matchedDef.name} Queue` : `Credit Leads (${fcuStageFilter.replace(/_/g, ' ')})`;
                          })()}
                        </h3>
                        <div style={{ fontSize: "0.78rem", color: "#64748B", marginTop: 2 }}>
                          Strict Credit Underwriting verification stages &amp; document tracking in Indian Standard Time (IST)
                        </div>
                      </div>
                    </div>

                    {/* Credit Quick Status Pill Tabs */}
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
                      {[
                        { key: "all", label: "All Sanction Pipeline Leads", count: fcuPool.length, color: "#7C3AED", bg: "#f0fdfa" },
                        ...CREDIT_STATUS_DEFINITIONS.map(def => ({
                          key: def.key,
                          label: def.name,
                          count: fcuPool.filter((x: any) => String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim() === def.key).length,
                          color: def.color,
                          bg: def.bg
                        }))
                      ].map(tabItem => {
                        const isActive = fcuStageFilter === tabItem.key || (tabItem.key === "all" && fcuStageFilter === "all");
                        return (
                          <button
                            key={tabItem.key}
                            type="button"
                            onClick={() => {
                              setFcuStageFilter(tabItem.key);
                              setFcuPage(1);
                            }}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              padding: "6px 14px",
                              borderRadius: 8,
                              fontSize: "0.8125rem",
                              fontWeight: 700,
                              cursor: "pointer",
                              background: isActive ? tabItem.color : tabItem.bg,
                              color: isActive ? "#FFFFFF" : tabItem.color,
                              border: `1px solid ${isActive ? tabItem.color : tabItem.color + '40'}`,
                              transition: "all 0.15s ease",
                              boxShadow: isActive ? `0 2px 8px ${tabItem.color}35` : "none"
                            }}
                          >
                            <span>{tabItem.label}</span>
                            <span
                              style={{
                                background: isActive ? "rgba(255, 255, 255, 0.25)" : tabItem.color + '20',
                                color: isActive ? "#FFFFFF" : tabItem.color,
                                padding: "1px 6px",
                                borderRadius: 12,
                                fontSize: "0.72rem",
                                fontWeight: 800
                              }}
                            >
                              {tabItem.count}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Filter Toolbar */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 16,
                        flexWrap: "wrap",
                        gap: 12,
                        background: "#F8FAFC",
                        padding: "12px 16px",
                        borderRadius: 10,
                        border: "1px solid #E2E8F0"
                      }}
                    >
                      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                        <div>
                          <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, marginRight: 6 }}>Credit Officer:</span>
                          <select
                            value={fcuOfficerFilter}
                            onChange={e => {
                              setFcuOfficerFilter(e.target.value);
                              setFcuStageFilter("all");
                            }}
                            style={{
                              padding: "6px 10px",
                              borderRadius: 6,
                              border: "1px solid #CBD5E1",
                              fontSize: "0.8125rem",
                              background: "#fff",
                              fontWeight: 600
                            }}
                          >
                            <option value="all">All Credit Staff ({dateFilteredAll.length})</option>
                            {filteredFcuRoster.map((r: any) => {
                              const rawStatus = r.presenceStatus || r.currentStatus || (r.isOnline ? "ONLINE" : r.isIdle ? "IDLE" : "OFFLINE");
                              const statusTag = rawStatus === "ONLINE" ? "🟢 [ONLINE]" : rawStatus === "IDLE" ? "🟡 [IDLE]" : "🔴 [OFFLINE]";
                              const count = dateFilteredAll.filter((x: any) => (x.officerId && String(x.officerId) === String(r.dbId || r.id)) || (x.reviewedBy && (x.reviewedBy === r.name || x.reviewedBy.toLowerCase().includes(r.name.toLowerCase()) || String(x.reviewedBy) === String(r.dbId || r.id))) || (x.officerName && x.officerName.toLowerCase() === r.name.toLowerCase())).length;
                              return (
                                <option key={r.id} value={r.name}>
                                  {statusTag} {r.name} {r.branchCode ? `[${r.branchCode}]` : ""} ({count})
                                </option>
                              );
                            })}
                            <option value="unassigned">
                              ❌ Unassigned ({dateFilteredAll.filter((x: any) => !x.officerId && (!x.reviewedBy || x.officerName === "Unassigned")).length})
                            </option>
                          </select>
                        </div>

                        <div>
                          <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, marginRight: 6 }}>Verification Stage:</span>
                          <select
                            value={fcuStageFilter}
                            onChange={e => setFcuStageFilter(e.target.value)}
                            style={{
                              padding: "6px 10px",
                              borderRadius: 6,
                              border: "1px solid #CBD5E1",
                              fontSize: "0.8125rem",
                              background: "#fff",
                              fontWeight: 600
                            }}
                          >
                            <option value="all">All Credit Cases ({fcuPool.length})</option>
                            {CREDIT_STATUS_DEFINITIONS.map(def => {
                              const cnt = fcuPool.filter((x: any) => String(x.rawStatus || x.stage || x.status || '').toUpperCase().trim() === def.key).length;
                              return (
                                <option key={def.key} value={def.key}>
                                  {def.name} ({cnt})
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        {(fcuOfficerFilter !== "all" || fcuStageFilter !== "all" || fcuSearchQuery) && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              setFcuOfficerFilter("all");
                              setFcuStageFilter("all");
                              setFcuSearchQuery("");
                            }}
                            style={{
                              padding: "4px 8px",
                              fontSize: "0.72rem",
                              fontWeight: 700,
                              color: "#DC2626",
                              background: "#FEF2F2",
                              border: "1px solid #FECACA",
                              borderRadius: 6,
                              cursor: "pointer"
                            }}
                            title="Reset all active Credit filters"
                          >
                            ✕ Reset Filters ({filteredFcuQueue.length} shown)
                          </button>
                        )}
                      </div>

                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <div
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            background: "#ECFDF5",
                            border: "1px solid #A7F3D0",
                            padding: "4px 10px",
                            borderRadius: 20,
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            color: "#065F46"
                          }}
                          title="Credit Auto-Distributor: Unassigned cases are automatically load-balanced equally among active online Credit Underwriters"
                        >
                          <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: "#10B981", boxShadow: "0 0 6px #10B981" }} />
                          <span>Auto Assign: Always ON</span>
                        </div>

                        <button
                          className="btn btn-sm"
                          disabled={fcuDistributing}
                          onClick={handleAutoDistributeFcuCases}
                          style={{
                            background: unassignedCount > 0 ? "linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%)" : "#F1F5F9",
                            color: unassignedCount > 0 ? "#FFFFFF" : "#64748B",
                            border: unassignedCount > 0 ? "1px solid #7C3AED" : "1px solid #CBD5E1",
                            fontWeight: 800,
                            fontSize: "0.75rem",
                            padding: "6px 12px",
                            borderRadius: 6,
                            cursor: fcuDistributing ? "wait" : "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            boxShadow: unassignedCount > 0 ? "0 2px 8px rgba(124, 58, 237, 0.25)" : "none"
                          }}
                          title="Equally auto-distribute unassigned Credit cases to online officers based on lowest load"
                        >
                          <span>⚡</span>
                          <span>{fcuDistributing ? "Distributing..." : `Auto-Distribute (${unassignedCount} Unassigned)`}</span>
                        </button>

                        <input
                          type="text"
                          placeholder="Search lead, customer, mobile, PAN..."
                          value={fcuSearchQuery}
                          onChange={e => setFcuSearchQuery(e.target.value)}
                          style={{
                            padding: "6px 12px",
                            borderRadius: 6,
                            border: "1px solid #CBD5E1",
                            fontSize: "0.8125rem",
                            width: 220
                          }}
                        />
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={loadPanelData}
                          title="Reload Credit Awaiting"
                          style={{ padding: "6px 10px" }}
                        >
                          🔄
                        </button>
                      </div>
                    </div>

                    {/* FCU Verification Table */}
                    <div className="table-responsive">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Lead ID</th>
                            <th>Customer &amp; City</th>
                            <th>Mobile</th>
                            <th>KYC Status (PAN / Aadhaar)</th>
                            <th>Job / Monthly Salary</th>
                            <th>KYC Verification Status</th>
                            <th>Credit Underwriter</th>
                            <th>Status</th>
                            <th>Date (IST)</th>
                            <th style={{ textAlign: "right", paddingRight: 16 }}>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredFcuQueue.length === 0 ? (
                            <tr>
                              <td colSpan={10} style={{ textAlign: "center", padding: "40px 20px", color: "#64748B" }}>
                                <div style={{ fontSize: "1rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                                  🔍 No Credit cases matching the selected filter
                                </div>
                                <div style={{ fontSize: "0.8125rem", color: "#94A3B8", marginBottom: 12 }}>
                                  {fcuOfficerFilter !== "all" && fcuStageFilter !== "all"
                                    ? `Selected officer has 0 cases in '${fcuStageFilter}' stage.`
                                    : "Try changing the officer or stage filter to view verification cases."}
                                </div>
                                {(fcuOfficerFilter !== "all" || fcuStageFilter !== "all" || fcuSearchQuery) && (
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => {
                                      setFcuOfficerFilter("all");
                                      setFcuStageFilter("all");
                                      setFcuSearchQuery("");
                                    }}
                                    style={{ fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                                  >
                                    Reset All Filters
                                  </button>
                                )}
                              </td>
                            </tr>
                          ) : (
                            paginatedFcuQueue.map((item: any) => {
                              const itemStage = String(item.stage || item.rawStatus || item.status || '').toUpperCase().trim();
                              const statusDef = FCU_STATUS_DEFINITIONS.find(d => d.key === itemStage);
                              const isApproved = ['FCU_APPROVED', 'SENT_TO_CREDIT_BY_FCU', 'SENT_TO_CREDIT'].includes(itemStage);
                              const isRejected = itemStage === 'FCU_REJECTED';

                              return (
                                <tr key={item.workflowId}>
                                  <td>
                                    <span className="mono" style={{ fontSize: "0.75rem", fontWeight: 700, color: "#7C3AED" }}>
                                      {item.leadNumber || item.appNumber || (item.workflowId ? `LEAD-${item.workflowId}` : item.id)}
                                    </span>
                                  </td>
                                  <td>
                                    <div style={{ fontWeight: 700, color: "#0F172A" }}>{item.name}</div>
                                    <div style={{ fontSize: "0.6875rem", color: "#64748B", display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 2 }}>
                                      <span>📍 {item.city || "—"}</span>
                                      {item.branchName && (
                                        <span style={{ fontSize: "0.625rem", background: "#ECFDF5", color: "#065F46", padding: "1px 6px", borderRadius: 4, fontWeight: 700, border: "1px solid #A7F3D0" }}>
                                          🏢 {item.branchName}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="mono" style={{ fontSize: "0.78rem", fontWeight: 600 }}>
                                    {item.mobile}
                                  </td>
                                  <td>
                                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                      <span style={{ fontSize: "0.6875rem", fontWeight: 700, padding: "2px 6px", borderRadius: 4, background: item.panVerified ? "#ECFDF5" : "#FEF2F2", color: item.panVerified ? "#059669" : "#DC2626", border: `1px solid ${item.panVerified ? "#A7F3D0" : "#FECACA"}` }}>
                                        PAN: {item.panVerified ? "Verified ✓" : "Pending"}
                                      </span>
                                      <span style={{ fontSize: "0.6875rem", fontWeight: 700, padding: "2px 6px", borderRadius: 4, background: item.aadhaarVerified ? "#ECFDF5" : "#FEF2F2", color: item.aadhaarVerified ? "#059669" : "#DC2626", border: `1px solid ${item.aadhaarVerified ? "#A7F3D0" : "#FECACA"}` }}>
                                        Aadhaar: {item.aadhaarVerified ? "Verified ✓" : "Pending"}
                                      </span>
                                    </div>
                                  </td>
                                  <td>
                                    <div style={{ fontSize: "0.8125rem", fontWeight: 600, color: "#334155", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={item.employer}>
                                      {item.employer || "—"}
                                    </div>
                                    <div className="mono" style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 700 }}>
                                      {fmt(item.salary)}/mo
                                    </div>
                                  </td>
                                  <td>
                                    <span style={{ fontSize: "0.72rem", fontWeight: 700, color: item.fieldStatus.includes("Team") ? "#D97706" : "#059669", background: item.fieldStatus.includes("Team") ? "#FEF3C7" : "#ECFDF5", padding: "3px 7px", borderRadius: 4, border: `1px solid ${item.fieldStatus.includes("Team") ? "#FDE68A" : "#A7F3D0"}` }}>
                                      {item.fieldStatus}
                                    </span>
                                  </td>
                                  <td>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAssignFcuM(item);
                                        setTargetFcuOfficerId(item.reviewedBy ? String(item.reviewedBy) : "unassigned");
                                        setAssignFcuNotes("");
                                      }}
                                      style={{
                                        fontSize: "0.72rem",
                                        fontWeight: 700,
                                        background: item.officerName === "Unassigned" ? "#FEF2F2" : "#F5F3FF",
                                        color: item.officerName === "Unassigned" ? "#DC2626" : "#7C3AED",
                                        padding: "4px 8px",
                                        borderRadius: 6,
                                        border: `1px solid ${item.officerName === "Unassigned" ? "#FECACA" : "#99f6e4"}`,
                                        cursor: "pointer",
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 5,
                                        transition: "all 0.15s ease",
                                      }}
                                      title="Click to manually assign or change Credit Underwriter"
                                    >
                                      <span>👤 {item.officerName}</span>
                                      <span style={{ fontSize: "0.65rem", opacity: 0.7 }}>✏️</span>
                                    </button>
                                  </td>
                                  <td>
                                    <span
                                      style={{
                                        fontSize: "0.6875rem",
                                        fontWeight: 800,
                                        padding: "3px 8px",
                                        borderRadius: 5,
                                        background: statusDef ? statusDef.bg : "#F1F5F9",
                                        color: statusDef ? statusDef.color : "#475569",
                                        border: `1px solid ${statusDef ? statusDef.border : "#CBD5E1"}`,
                                        whiteSpace: "nowrap"
                                      }}
                                    >
                                      {statusDef ? statusDef.label : itemStage}
                                    </span>
                                  </td>
                                  <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B", whiteSpace: "nowrap" }}>
                                    {formatToIST(item.created_at || item.createdAt)}
                                  </td>
                                  <td style={{ textAlign: "right", paddingRight: 16 }}>
                                    <div style={{ display: "inline-flex", gap: 6, alignItems: "center", whiteSpace: "nowrap" }}>
                                      <button
                                        className="btn btn-ghost btn-sm"
                                        style={{
                                          padding: "4px 10px",
                                          fontSize: "0.75rem",
                                          fontWeight: 700,
                                          cursor: "pointer",
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: 4,
                                          background: "#f0fdfa",
                                          color: "#7C3AED",
                                          border: "1px solid #99f6e4"
                                        }}
                                        onClick={() => {
                                          setAssignFcuM(item);
                                          setTargetFcuOfficerId(item.reviewedBy ? String(item.reviewedBy) : "unassigned");
                                          setAssignFcuNotes("");
                                        }}
                                        title="Manually assign or reassign this Credit Underwriting case to a specific officer"
                                      >
                                        <span>👤</span>
                                        <span>{item.officerName === "Unassigned" ? "Assign" : "Reassign"}</span>
                                      </button>

                                      <button
                                        className="btn btn-ghost btn-sm"
                                        style={{
                                          padding: "4px 10px",
                                          fontSize: "0.75rem",
                                          fontWeight: 700,
                                          cursor: "pointer",
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: 4,
                                          background: "#F0FDF4",
                                          color: "#059669",
                                          border: "1px solid #A7F3D0"
                                        }}
                                        onClick={() => setFcuDossierM(item)}
                                        title="View full Credit verification dossier & KYC documents"
                                      >
                                        <span>📄</span>
                                        <span>Dossier</span>
                                      </button>

                                      <button
                                        className="btn btn-secondary btn-sm"
                                        style={{ padding: "4px 10px", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}
                                        onClick={() => {
                                          navigate(`/customers?search=${item.mobile}&from=credit`);
                                        }}
                                        title="View Customer Profile"
                                      >
                                        <span>👁️</span>
                                        <span>View</span>
                                      </button>

                                      {!isApproved && !isRejected && (
                                        <button
                                          className="btn btn-sm"
                                          style={{
                                            padding: "4px 10px",
                                            fontSize: "0.75rem",
                                            fontWeight: 700,
                                            cursor: "pointer",
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: 4,
                                            background: "#059669",
                                            color: "#FFFFFF",
                                            border: "1px solid #059669"
                                          }}
                                          onClick={() => setApproveFcuCaseM(item)}
                                          title="Approve documents & forward to Sanction Team"
                                        >
                                          <span>✅</span>
                                          <span>Approve</span>
                                        </button>
                                      )}

                                      {isRejected ? (
                                        <span style={{ fontSize: "0.72rem", color: "#DC2626", fontWeight: 800, padding: "4px 8px", background: "#FEF2F2", borderRadius: 6, border: "1px solid #FECACA" }}>
                                          ✕ Credit Rejected
                                        </span>
                                      ) : !isApproved ? (
                                        <button
                                          className="btn btn-danger-soft btn-sm"
                                          style={{ padding: "4px 10px", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}
                                          onClick={() => {
                                            setRejectFcuCaseM(item);
                                            setRejectFcuReason("Fraud / Document verification failed");
                                          }}
                                          title="Reject Case"
                                        >
                                          <span>✕</span>
                                          <span>Reject</span>
                                        </button>
                                      ) : (
                                        <span style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 800, padding: "4px 8px", background: "#ECFDF5", borderRadius: 6, border: "1px solid #A7F3D0" }}>
                                          ✓ Cleared to Sanction
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Clean FCU Pagination Bar (20 cases per page) */}
                    {filteredFcuQueue.length > 0 && (
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "14px 16px",
                          background: "#F8FAFC",
                          border: "1px solid #E2E8F0",
                          borderTop: "none",
                          borderRadius: "0 0 10px 10px",
                          flexWrap: "wrap",
                          gap: 12,
                          marginTop: -1
                        }}
                      >
                        <div style={{ fontSize: "0.8125rem", color: "#64748B", fontWeight: 600 }}>
                          Showing <strong style={{ color: "#0F172A" }}>{fcuStartIndex}–{fcuEndIndex}</strong> of <strong style={{ color: "#0F172A" }}>{filteredFcuQueue.length}</strong> Credit cases
                          {filteredFcuQueue.length !== (fcuData?.queue?.length || 0) && (
                            <span style={{ marginLeft: 6, color: "#94A3B8" }}>
                              (filtered from {fcuData?.queue?.length || 0} total)
                            </span>
                          )}
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={safeFcuPage <= 1}
                            onClick={() => setFcuPage(p => Math.max(1, p - 1))}
                            style={{
                              padding: "5px 12px",
                              fontSize: "0.8125rem",
                              fontWeight: 700,
                              background: safeFcuPage <= 1 ? "#F1F5F9" : "#FFFFFF",
                              color: safeFcuPage <= 1 ? "#94A3B8" : "#1E293B",
                              border: "1px solid #CBD5E1",
                              borderRadius: 6,
                              cursor: safeFcuPage <= 1 ? "not-allowed" : "pointer"
                            }}
                          >
                            ← Previous
                          </button>

                          {/* Page Numbers */}
                          <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                            {Array.from({ length: totalFcuPages }, (_, i) => i + 1)
                              .filter(p => p === 1 || p === totalFcuPages || (p >= safeFcuPage - 2 && p <= safeFcuPage + 2))
                              .map((p, idx, arr) => {
                                const prev = arr[idx - 1];
                                const hasGap = prev && p - prev > 1;
                                return (
                                  <span key={p} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                                    {hasGap && <span style={{ color: "#94A3B8", padding: "0 4px", fontSize: "0.8125rem" }}>...</span>}
                                    <button
                                      type="button"
                                      onClick={() => setFcuPage(p)}
                                      style={{
                                        minWidth: 32,
                                        height: 32,
                                        padding: "0 6px",
                                        borderRadius: 6,
                                        fontSize: "0.8125rem",
                                        fontWeight: p === safeFcuPage ? 800 : 600,
                                        background: p === safeFcuPage ? "#7C3AED" : "#FFFFFF",
                                        color: p === safeFcuPage ? "#FFFFFF" : "#334155",
                                        border: p === safeFcuPage ? "1px solid #7C3AED" : "1px solid #CBD5E1",
                                        cursor: "pointer",
                                        transition: "all 0.15s ease"
                                      }}
                                    >
                                      {p}
                                    </button>
                                  </span>
                                );
                              })}
                          </div>

                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={safeFcuPage >= totalFcuPages}
                            onClick={() => setFcuPage(p => Math.min(totalFcuPages, p + 1))}
                            style={{
                              padding: "5px 12px",
                              fontSize: "0.8125rem",
                              fontWeight: 700,
                              background: safeFcuPage >= totalFcuPages ? "#F1F5F9" : "#FFFFFF",
                              color: safeFcuPage >= totalFcuPages ? "#94A3B8" : "#1E293B",
                              border: "1px solid #CBD5E1",
                              borderRadius: 6,
                              cursor: safeFcuPage >= totalFcuPages ? "not-allowed" : "pointer"
                            }}
                          >
                            Next →
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Field Master Geo-Reports Queue */}
              {panelKey === "field" && fieldData && (
                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 16,
                      flexWrap: "wrap",
                      gap: 12,
                      background: "#F8FAFC",
                      padding: "12px 16px",
                      borderRadius: 10,
                      border: "1px solid #E2E8F0"
                    }}
                  >
                    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                      <div>
                        <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, marginRight: 6 }}>Field Staff:</span>
                        <select
                          value={fieldAgentFilter}
                          onChange={e => setFieldAgentFilter(e.target.value)}
                          style={{
                            padding: "6px 10px",
                            borderRadius: 6,
                            border: "1px solid #CBD5E1",
                            fontSize: "0.8125rem",
                            background: "#fff"
                          }}
                        >
                          <option value="all">All Field Staff ({filteredFieldQueue.length})</option>
                          {filteredFieldRoster.map((c: any) => (
                            <option key={c.dbId} value={String(c.dbId)}>
                              {c.name} {c.branchCode ? `[${c.branchCode}]` : ""} ({filteredFieldQueue.filter((x: any) => x.agentId === c.dbId).length})
                            </option>
                          ))}
                          <option value="unassigned">Unassigned ({fieldData.queue.filter((x: any) => !x.agentId).length})</option>
                        </select>
                      </div>

                      <div>
                        <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, marginRight: 6 }}>Result / Status:</span>
                        <select
                          value={fieldOutcomeFilter}
                          onChange={e => setFieldOutcomeFilter(e.target.value)}
                          style={{
                            padding: "6px 10px",
                            borderRadius: 6,
                            border: "1px solid #CBD5E1",
                            fontSize: "0.8125rem",
                            background: "#fff"
                          }}
                        >
                          <option value="all">All Outcomes</option>
                          <option value="positive">Approved / Verified (Passed)</option>
                          <option value="pending">Pending Visit</option>
                          <option value="negative">Rejected / Failed</option>
                        </select>
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <input
                        type="text"
                        placeholder="Search customer, mobile, GPS, report..."
                        value={fieldSearchQuery}
                        onChange={e => setFieldSearchQuery(e.target.value)}
                        style={{
                          padding: "6px 12px",
                          borderRadius: 6,
                          border: "1px solid #CBD5E1",
                          fontSize: "0.8125rem",
                          width: 250
                        }}
                      />
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={loadPanelData}
                        title="Reload Awaiting"
                        style={{ padding: "6px 10px" }}
                      >
                        🔄
                      </button>
                    </div>
                  </div>

                  {/* Field Reports Table */}
                  <div className="table-responsive">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Report ID</th>
                          <th>Customer Name</th>
                          <th>Mobile</th>
                          <th>Job / Employer</th>
                          <th>Visited Address &amp; Location (GPS)</th>
                          <th>Field Staff</th>
                          <th>Visit Result</th>
                          <th>Date</th>
                          <th style={{ textAlign: "right", paddingRight: 16 }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredFieldQueue.length === 0 ? (
                          <tr>
                            <td colSpan={9} style={{ textAlign: "center", padding: 30, color: "#94A3B8" }}>
                              No field verification reports matching the selected filter.
                            </td>
                          </tr>
                        ) : (
                          filteredFieldQueue.map((item: any) => (
                            <tr key={item.reportId}>
                              <td>
                                <span className="mono" style={{ fontSize: "0.75rem", fontWeight: 700, color: "#059669" }}>
                                  {item.reportId}
                                </span>
                              </td>
                              <td>
                                <div style={{ fontWeight: 700, color: "#0F172A" }}>{item.name}</div>
                                <div style={{ fontSize: "0.6875rem", color: "#64748B", display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 2 }}>
                                  <span>{item.city}</span>
                                  {item.branchName && (
                                    <span style={{ fontSize: "0.625rem", background: "#ECFDF5", color: "#065F46", padding: "1px 6px", borderRadius: 4, fontWeight: 700, border: "1px solid #A7F3D0" }}>
                                      🏢 {item.branchName}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="mono" style={{ fontSize: "0.78rem" }}>
                                {item.mobile}
                              </td>
                              <td>
                                <div style={{ fontSize: "0.8125rem", fontWeight: 600, color: "#334155" }}>
                                  {item.employer}
                                </div>
                                <div className="mono" style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 700 }}>
                                  {fmt(item.salary)}/mo
                                </div>
                              </td>
                              <td>
                                <div style={{ fontSize: "0.75rem", color: "#1E293B", maxWidth: 280, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={item.address}>
                                  📍 {item.address}
                                </div>
                                <div className="mono" style={{ fontSize: "0.6875rem", color: "#64748B" }}>
                                  GPS: {item.coordinates}
                                </div>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAssignFieldM(item);
                                    setTargetFieldAgentId(item.agentId ? String(item.agentId) : "unassigned");
                                    setAssignFieldNotes("");
                                  }}
                                  style={{
                                    fontSize: "0.72rem",
                                    fontWeight: 700,
                                    background: "#ECFDF5",
                                    color: "#059669",
                                    padding: "4px 8px",
                                    borderRadius: 6,
                                    border: "1px solid #A7F3D0",
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 5,
                                    transition: "all 0.15s ease",
                                  }}
                                  title="Click to manually assign or change Field staff"
                                >
                                  <span>👤 {item.agentName}</span>
                                  <span style={{ fontSize: "0.65rem", opacity: 0.7 }}>✏️</span>
                                </button>
                              </td>
                              <td>
                                <span
                                  style={{
                                    fontSize: "0.6875rem",
                                    fontWeight: 800,
                                    padding: "2px 7px",
                                    borderRadius: 4,
                                    background: item.outcome === "POSITIVE" ? "#ECFDF5" : item.outcome === "NEGATIVE" ? "#FEE2E2" : "#FEF3C7",
                                    color: item.outcome === "POSITIVE" ? "#059669" : item.outcome === "NEGATIVE" ? "#DC2626" : "#D97706"
                                  }}
                                >
                                  {item.outcome === "POSITIVE" ? "POSITIVE ✓" : item.outcome}
                                </span>
                              </td>
                              <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B", whiteSpace: "nowrap" }}>
                                {item.submittedAt}
                              </td>
                              <td style={{ textAlign: "right", paddingRight: 16 }}>
                                <div style={{ display: "inline-flex", gap: 6, alignItems: "center", whiteSpace: "nowrap" }}>
                                  <button
                                    className="btn btn-ghost btn-sm"
                                    style={{
                                      padding: "4px 10px",
                                      fontSize: "0.75rem",
                                      fontWeight: 700,
                                      cursor: "pointer",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 4,
                                      background: "#ECFDF5",
                                      color: "#059669",
                                      border: "1px solid #A7F3D0"
                                    }}
                                    onClick={() => {
                                      setAssignFieldM(item);
                                      setTargetFieldAgentId(item.agentId ? String(item.agentId) : "unassigned");
                                      setAssignFieldNotes("");
                                    }}
                                    title="Manually assign or reassign this Field report to a specific agent"
                                  >
                                    <span>👤</span>
                                    <span>Assign</span>
                                  </button>

                                  <button
                                    className="btn btn-secondary btn-sm"
                                    style={{ padding: "4px 10px", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}
                                    onClick={() => {
                                      navigate(`/customers?search=${item.mobile}&from=field`);
                                    }}
                                    title="View Customer Profile"
                                  >
                                    <span>👁️</span>
                                    <span>View</span>
                                  </button>

                                  {item.outcome === "NEGATIVE" ? (
                                    <span style={{ fontSize: "0.72rem", color: "#DC2626", fontWeight: 800, padding: "4px 8px", background: "#FEF2F2", borderRadius: 6, border: "1px solid #FECACA" }}>
                                      ✕ Negative
                                    </span>
                                  ) : (
                                    <button
                                      className="btn btn-danger-soft btn-sm"
                                      style={{ padding: "4px 10px", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}
                                      onClick={() => {
                                        setRejectFieldReportM(item);
                                        setRejectFieldReason("Address untraceable / Customer not residing at given address");
                                      }}
                                      title="Reject Field Visit"
                                    >
                                      <span>✕</span>
                                      <span>Reject</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Credit Decisioning Master Queue */}
              {(panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") && creditData && (
                <div>
                  {/* Top Credit Queue Header Title & Chips */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 16,
                      flexWrap: "wrap",
                      gap: 12
                    }}
                  >
                    <div>
                      <h3 style={{ fontSize: "1.35rem", fontWeight: 900, color: "#0F172A", margin: 0, letterSpacing: "-0.02em" }}>
                        {creditStageFilter === "all"
                          ? "All Sanction Pipeline Leads"
                          : creditStageFilter === "sent_to_credit" || creditStageFilter === "fresh"
                            ? "Fresh / Sent to Sanction Awaiting"
                            : creditStageFilter === "credit_review"
                              ? "Under Credit Review"
                              : creditStageFilter === "hold" || creditStageFilter === "credit_hold"
                                ? "Credit On Hold Awaiting"
                                : creditStageFilter === "cam_saved"
                                  ? "CAM Saved / Prepared"
                                  : creditStageFilter === "cam_approved" || creditStageFilter === "cam"
                                    ? "CAM Approved Awaiting"
                                    : creditStageFilter === "sanction_sent" || creditStageFilter === "sanction_pending"
                                      ? "Sanction Letter Sent / Pending"
                                      : creditStageFilter === "sanction_accepted"
                                        ? "Sanction Accepted by Customer"
                                        : creditStageFilter === "enach_active"
                                          ? "eNACH Active (Auto-Debit Configured)"
                                          : creditStageFilter === "enach_pending"
                                            ? "eNACH Mandate Pending"
                                            : creditStageFilter === "agreement"
                                              ? "Loan Agreement Signed"
                                              : creditStageFilter === "video_kyc"
                                                ? "Video KYC Completed / Approved"
                                                : creditStageFilter === "disbursed" || creditStageFilter === "accounts"
                                                  ? "Disbursed / Sent to Accounts"
                                                  : creditStageFilter === "rejected" || creditStageFilter === "credit_rejected"
                                                    ? "Credit Rejected Applications"
                                                    : `Credit Leads (${creditStageFilter.replace(/_/g, ' ')})`}
                      </h3>
                      <div style={{ fontSize: "0.78rem", color: "#64748B", marginTop: 2 }}>
                        Salary assessment, CIBIL bureau appraisal, loan calculation sheet (CAM), eNACH, and loan sanctions
                      </div>
                    </div>
                  </div>

                  {/* Credit Quick Status Pill Tabs */}
                  {(() => {
                    const dateFilteredAll = (creditData.queue || []).filter((item: any) =>
                      (isDateFiltered ? isItemDateInRange(getLeadActivityDate(item), panelStartDate, panelEndDate) : true) &&
                      matchesPanelBranch(item)
                    );

                    return (
                      <>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
                          {[
                            { key: "all", label: "All Sanction Pipeline Leads", count: creditPool.length, color: "#0d9488", bg: "#f0fdfa" },
                            { key: "sent_to_credit", label: "Sent to Sanction / Fresh", count: creditPool.filter((x: any) => ['sent_to_sanction', 'sent_to_credit', 'sent_to_credit_by_fcu', 'sent_to_credit_by_telecaller'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length, color: "#6366F1", bg: "#EEF2FF" },
                            { key: "credit_review", label: "Credit Review", count: creditPool.filter((x: any) => ['credit_review', 'credit_pending', 'credit_in_progress'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length, color: "#3B82F6", bg: "#EFF6FF" },
                            { key: "hold", label: "Credit Hold", count: creditPool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase().includes('hold') && !(x.rawStatus || x.stage || x.status || '').toLowerCase().includes('reject')).length, color: "#D97706", bg: "#FEF3C7" },
                            { key: "cam_saved", label: "CAM Prepared", count: creditPool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase() === 'cam_saved').length, color: "#7C3AED", bg: "#F5F3FF" },
                            { key: "sanction_sent", label: "Sanction Sent", count: creditPool.filter((x: any) => ['sanction_sent', 'sanction_pending'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length, color: "#EA580C", bg: "#FFF7ED" },
                            { key: "sanction_accepted", label: "Sanction Accepted", count: creditPool.filter((x: any) => ['sanction_accepted', 'sanction_approved'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length, color: "#059669", bg: "#ECFDF5" },
                            { key: "enach_active", label: "eNACH Active", count: creditPool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase() === 'enach_active').length, color: "#0D9488", bg: "#F0FDFA" },
                            { key: "agreement", label: "Agreement Signed", count: creditPool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase().includes('agreement') && !(x.rawStatus || x.stage || x.status || '').toLowerCase().includes('reject')).length, color: "#2563EB", bg: "#EFF6FF" },
                            { key: "video_kyc", label: "Video KYC", count: creditPool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase().includes('video_kyc') && !(x.rawStatus || x.stage || x.status || '').toLowerCase().includes('reject')).length, color: "#8B5CF6", bg: "#F5F3FF" },
                            { key: "disbursed", label: "Disbursed / Accounts", count: creditPool.filter((x: any) => ['disbursed', 'sent_to_accounts', 'sent_to_account', 'disbursement_pending', 'disbursement_initiated', 'funds_transferred'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length, color: "#10B981", bg: "#ECFDF5" },
                            { key: "rejected", label: "Credit Rejected", count: creditPool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase().includes('reject')).length, color: "#DC2626", bg: "#FEF2F2" }
                          ].map(tabItem => {
                            const isActive = creditStageFilter === tabItem.key || (tabItem.key === "all" && creditStageFilter === "all");
                            return (
                              <button
                                key={tabItem.key}
                                type="button"
                                onClick={() => {
                                  setCreditStageFilter(tabItem.key);
                                  setCreditPage(1);
                                }}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 6,
                                  padding: "6px 14px",
                                  borderRadius: 8,
                                  fontSize: "0.8125rem",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  background: isActive ? tabItem.color : tabItem.bg,
                                  color: isActive ? "#FFFFFF" : tabItem.color,
                                  border: `1px solid ${isActive ? tabItem.color : tabItem.color + '40'}`,
                                  transition: "all 0.15s ease",
                                  boxShadow: isActive ? `0 2px 8px ${tabItem.color}35` : "none"
                                }}
                              >
                                <span>{tabItem.label}</span>
                                <span
                                  style={{
                                    background: isActive ? "rgba(255, 255, 255, 0.25)" : tabItem.color + '20',
                                    color: isActive ? "#FFFFFF" : tabItem.color,
                                    padding: "1px 6px",
                                    borderRadius: 12,
                                    fontSize: "0.72rem",
                                    fontWeight: 800
                                  }}
                                >
                                  {tabItem.count}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginBottom: 16,
                            flexWrap: "wrap",
                            gap: 12,
                            background: "#F8FAFC",
                            padding: "12px 16px",
                            borderRadius: 10,
                            border: "1px solid #E2E8F0"
                          }}
                        >
                          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                            <div>
                              <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, marginRight: 6 }}>Approver / Underwriter:</span>
                              <select
                                value={creditManagerFilter}
                                onChange={e => {
                                  setCreditManagerFilter(e.target.value);
                                  setCreditStageFilter("all");
                                }}
                                style={{
                                  padding: "6px 10px",
                                  borderRadius: 6,
                                  border: "1px solid #CBD5E1",
                                  fontSize: "0.8125rem",
                                  background: "#fff",
                                  fontWeight: 600
                                }}
                              >
                                <option value="all">All Underwriters ({dateFilteredAll.length})</option>
                                {effectiveCreditRoster.map((c: any) => {
                                  const rawStatus = c.presenceStatus || c.currentStatus || (c.isOnline ? "ONLINE" : c.isIdle ? "IDLE" : "OFFLINE");
                                  const statusTag = rawStatus === "ONLINE" ? "🟢 [ONLINE]" : rawStatus === "IDLE" ? "🟡 [IDLE]" : "🔴 [OFFLINE]";
                                  const count = dateFilteredAll.filter((x: any) => String(x.creditManagerId) === String(c.dbId) || (x.creditManagerName && x.creditManagerName.toLowerCase() === c.name.toLowerCase())).length;
                                  return (
                                    <option key={c.dbId} value={String(c.dbId)}>
                                      {statusTag} {c.name} {c.branchCode ? `[${c.branchCode}]` : ""} ({count})
                                    </option>
                                  );
                                })}
                                <option value="unassigned">
                                  ❌ Unassigned ({dateFilteredAll.filter((x: any) => !x.creditManagerId || x.creditManagerName === "Unassigned").length})
                                </option>
                              </select>
                            </div>

                      <div>
                        <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, marginRight: 6 }}>Approval Stage:</span>
                        <select
                          value={creditStageFilter}
                          onChange={e => setCreditStageFilter(e.target.value)}
                          style={{
                            padding: "6px 10px",
                            borderRadius: 6,
                            border: "1px solid #CBD5E1",
                            fontSize: "0.8125rem",
                            background: "#fff",
                            fontWeight: 600
                          }}
                        >
                          <option value="all">All Stages ({creditPool.length})</option>
                          <option value="sent_to_credit">
                            Sent to Sanction / Fresh ({creditPool.filter((x: any) => ['sent_to_sanction', 'sent_to_credit', 'sent_to_credit_by_fcu', 'sent_to_credit_by_telecaller'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length})
                          </option>
                          <option value="credit_review">
                            Credit Review / In Progress ({creditPool.filter((x: any) => ['credit_review', 'credit_pending', 'credit_in_progress'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length})
                          </option>
                          <option value="hold">
                            Credit On Hold ({creditPool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase().includes('hold')).length})
                          </option>
                          <option value="cam_saved">
                            CAM Saved / Prepared ({creditPool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase() === 'cam_saved').length})
                          </option>
                          <option value="cam_approved">
                            CAM Approved ({creditPool.filter((x: any) => ['cam_approved', 'proceed_to_cam'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length})
                          </option>
                          <option value="sanction_sent">
                            Sanction Letter Sent / Pending ({creditPool.filter((x: any) => ['sanction_sent', 'sanction_pending'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length})
                          </option>
                          <option value="sanction_accepted">
                            Sanction Accepted by Customer ({creditPool.filter((x: any) => ['sanction_accepted', 'sanction_approved'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length})
                          </option>
                          <option value="agreement">
                            Loan Agreement Signed ({creditPool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase().includes('agreement')).length})
                          </option>
                          <option value="video_kyc">
                            Video KYC Verified ({creditPool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase().includes('video_kyc')).length})
                          </option>
                          <option value="enach_active">
                            eNACH Active ({creditPool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase() === 'enach_active').length})
                          </option>
                          <option value="enach_pending">
                            eNACH Pending ({creditPool.filter((x: any) => ['enach_pending', 'enach_sent', 'enach_accepted'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length})
                          </option>
                          <option value="disbursed">
                            Disbursed / Sent to Accounts ({creditPool.filter((x: any) => ['disbursed', 'sent_to_accounts', 'sent_to_account', 'disbursement_pending', 'disbursement_initiated', 'funds_transferred'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length})
                          </option>
                          <option value="rejected">
                            Credit Rejected ({creditPool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase().includes('reject')).length})
                          </option>
                        </select>
                      </div>

                      {(creditManagerFilter !== "all" || creditStageFilter !== "all" || creditSearchQuery) && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setCreditManagerFilter("all");
                            setCreditStageFilter("all");
                            setCreditSearchQuery("");
                          }}
                          style={{
                            padding: "4px 8px",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            color: "#DC2626",
                            background: "#FEF2F2",
                            border: "1px solid #FECACA",
                            borderRadius: 6,
                            cursor: "pointer"
                          }}
                          title="Reset all active filters"
                        >
                          ✕ Reset Filters ({filteredCreditQueue.length} shown)
                        </button>
                      )}
                    </div>

                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          background: "#ECFDF5",
                          border: "1px solid #A7F3D0",
                          padding: "4px 10px",
                          borderRadius: 20,
                          fontSize: "0.75rem",
                          fontWeight: 700,
                          color: "#065F46"
                        }}
                        title="Credit Auto-Distributor: Unassigned cases are automatically load-balanced equally among active online underwriters"
                      >
                        <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: "#10B981", boxShadow: "0 0 6px #10B981" }} />
                        <span>Auto Assign: Always ON</span>
                      </div>

                      {(() => {
                        const unassignedCount = creditData.queue.filter((x: any) => !x.creditManagerId || x.creditManagerName === "Unassigned").length;
                        return (
                          <button
                            className="btn btn-sm"
                            disabled={distributing}
                            onClick={handleAutoDistributeCreditCases}
                            style={{
                              background: unassignedCount > 0 ? "linear-gradient(135deg, #0d9488 0%, #0f766e 60%, #042f2e 100%)" : "#F1F5F9",
                              color: unassignedCount > 0 ? "#FFFFFF" : "#64748B",
                              border: unassignedCount > 0 ? "1px solid #0d9488" : "1px solid #CBD5E1",
                              fontWeight: 800,
                              fontSize: "0.75rem",
                              padding: "6px 12px",
                              borderRadius: 6,
                              cursor: distributing ? "wait" : "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              boxShadow: unassignedCount > 0 ? "0 2px 8px rgba(0, 67, 192, 0.25)" : "none"
                            }}
                            title="Equally auto-distribute unassigned credit cases to online underwriters based on lowest load"
                          >
                            <span>⚡</span>
                            <span>{distributing ? "Distributing..." : `Auto-Distribute (${unassignedCount} Unassigned)`}</span>
                          </button>
                        );
                      })()}

                      <input
                        type="text"
                        placeholder="Search customer, mobile, app, employer..."
                        value={creditSearchQuery}
                        onChange={e => setCreditSearchQuery(e.target.value)}
                        style={{
                          padding: "6px 12px",
                          borderRadius: 6,
                          border: "1px solid #CBD5E1",
                          fontSize: "0.8125rem",
                          width: 220
                        }}
                      />
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={loadPanelData}
                        title="Reload Awaiting"
                        style={{ padding: "6px 10px" }}
                      >
                        🔄
                      </button>
                    </div>
                  </div>

                  {/* Credit Cases Table */}
                  <div className="table-responsive">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Lead ID</th>
                          <th>Customer Name</th>
                          <th>Mobile</th>
                          <th>Job / Monthly Salary</th>
                          <th>CIBIL Score</th>
                          <th>Loan Amount</th>
                          <th>Approver (Staff)</th>
                          <th>Status</th>
                          <th>Date (IST)</th>
                          <th style={{ textAlign: "right", paddingRight: 16 }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCreditQueue.length === 0 ? (
                          <tr>
                            <td colSpan={10} style={{ textAlign: "center", padding: "40px 20px", color: "#64748B" }}>
                              <div style={{ fontSize: "1rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                                🔍 No credit cases matching the selected filter
                              </div>
                              <div style={{ fontSize: "0.8125rem", color: "#94A3B8", marginBottom: 12 }}>
                                {creditManagerFilter !== "all" && creditStageFilter !== "all"
                                  ? `Selected underwriter has 0 cases in '${creditStageFilter}' stage.`
                                  : "Try changing the underwriter or stage filter to view leads."}
                              </div>
                              {(creditManagerFilter !== "all" || creditStageFilter !== "all" || creditSearchQuery) && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => {
                                    setCreditManagerFilter("all");
                                    setCreditStageFilter("all");
                                    setCreditSearchQuery("");
                                  }}
                                  style={{ fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                                >
                                  Reset All Filters
                                </button>
                              )}
                            </td>
                          </tr>
                        ) : (
                          paginatedCreditQueue.map((item: any) => (
                            <tr key={item.workflowId}>
                              <td>
                                <span className="mono" style={{ fontSize: "0.75rem", fontWeight: 700, color: "#0d9488" }}>
                                  {item.leadNumber || item.appNumber || item.applicationNumber || (item.workflowId ? `LEAD-${item.workflowId}` : item.id)}
                                </span>
                              </td>
                              <td>
                                <div style={{ fontWeight: 700, color: "#0F172A" }}>{item.name || item.customerName || "Customer"}</div>
                                <div style={{ fontSize: "0.6875rem", color: "#64748B", display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 2 }}>
                                  <span>📍 {item.city || "—"}</span>
                                  {item.branchName && (
                                    <span style={{ fontSize: "0.625rem", background: "#ECFDF5", color: "#065F46", padding: "1px 6px", borderRadius: 4, fontWeight: 700, border: "1px solid #A7F3D0" }}>
                                      🏢 {item.branchName}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="mono" style={{ fontSize: "0.78rem" }}>
                                {item.mobile || item.phone || "—"}
                              </td>
                              <td>
                                <div style={{ fontSize: "0.8125rem", fontWeight: 600, color: "#334155" }}>
                                  {item.employer || item.employerName || item.company_name || "—"}
                                </div>
                                <div className="mono" style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 700 }}>
                                  {fmt(item.salary || item.monthlyIncome || 0)}/mo
                                </div>
                              </td>
                              <td>
                                <div style={{ display: "inline-flex", flexDirection: "column", gap: 2 }}>
                                  {(!item.cibilScore || item.cibilScore === "—" || item.cibilScore === "Not Generated" || item.cibilScore === "null" || item.cibilScore === 0) ? (
                                    <span style={{ fontSize: "0.72rem", fontWeight: 700, padding: "2px 8px", borderRadius: 4, background: "#F1F5F9", color: "#64748B", border: "1px solid #CBD5E1" }}>
                                      CIBIL: Not Generated
                                    </span>
                                  ) : (item.cibilScore === "NTC (-1)" || item.cibilScore === -1 || item.cibilScore === "-1" || (Number.isFinite(Number(item.cibilScore)) && Number(item.cibilScore) > 0 && Number(item.cibilScore) < 300)) ? (
                                    <span title={item.cibilGrade || ""} style={{ fontSize: "0.72rem", fontWeight: 800, padding: "2px 8px", borderRadius: 4, background: "#F5F3FF", color: "#7C3AED", border: "1px solid #DDD6FE" }}>
                                      {item.cibilScore === "NTC (-1)" || Number(item.cibilScore) === -1
                                        ? "CIBIL: NTC (-1)"
                                        : item.cibilScore === 1 || item.cibilScore === "1"
                                        ? "CIBIL: 1 (New to Credit)"
                                        : `${item.bureauSource === "CRIF" ? "CRIF" : "Bureau"}: Not Scored (${item.cibilScore})`}
                                    </span>
                                  ) : (
                                    <span style={{
                                      fontSize: "0.72rem",
                                      fontWeight: 800,
                                      padding: "2px 8px",
                                      borderRadius: 4,
                                      background: Number(item.cibilScore) >= 750 ? "#ECFDF5" : Number(item.cibilScore) >= 700 ? "#f0fdfa" : Number(item.cibilScore) >= 600 ? "#FEF3C7" : "#FEF2F2",
                                      color: Number(item.cibilScore) >= 750 ? "#059669" : Number(item.cibilScore) >= 700 ? "#0d9488" : Number(item.cibilScore) >= 600 ? "#D97706" : "#DC2626",
                                      border: `1px solid ${Number(item.cibilScore) >= 750 ? "#A7F3D0" : Number(item.cibilScore) >= 700 ? "#99f6e4" : Number(item.cibilScore) >= 600 ? "#FDE68A" : "#FECACA"}`
                                    }}>
                                      {item.bureauSource === "CRIF" ? "CRIF" : item.bureauSource === "EXPERIAN" ? "Experian" : "CIBIL"}: {item.cibilScore} {item.cibilGrade && item.cibilGrade !== "Not Generated" ? `(${item.cibilGrade})` : ""}
                                    </span>
                                  )}
                                  {item.experianScore && (
                                    <span className="mono" style={{ fontSize: "0.6875rem", color: "#64748B" }}>
                                      Experian: {item.experianScore}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td>
                                <span className="mono" style={{ fontSize: "0.875rem", fontWeight: 800, color: "#0F172A" }}>
                                  {fmt(item.loanAmount || item.approvedAmount || item.requestedAmount || 0)}
                                </span>
                              </td>
                              <td>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAssignCreditM(item);
                                    setTargetCreditManagerId(item.creditManagerId ? String(item.creditManagerId) : "unassigned");
                                    setAssignCreditNotes("");
                                  }}
                                  style={{
                                    fontSize: "0.72rem",
                                    fontWeight: 700,
                                    background: "#f0fdfa",
                                    color: "#0d9488",
                                    padding: "4px 8px",
                                    borderRadius: 6,
                                    border: "1px solid #99f6e4",
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 5,
                                    transition: "all 0.15s ease",
                                  }}
                                  title="Click to manually assign or change Credit underwriter"
                                >
                                  <span>👤 {item.creditManagerName || item.assignedManager || item.reviewer || "Unassigned"}</span>
                                  <span style={{ fontSize: "0.65rem", opacity: 0.7 }}>✏️</span>
                                </button>
                              </td>
                              <td>
                                <span
                                  style={{
                                    fontSize: "0.6875rem",
                                    fontWeight: 800,
                                    padding: "3px 8px",
                                    borderRadius: 6,
                                    background: (item.stage || item.status) === "REJECTED" ? "#FEE2E2" : ["SENT_TO_ACCOUNTS", "DISBURSED", "APPROVED", "SANCTION_APPROVED", "SANCTION_ACCEPTED", "ENACH_ACTIVE"].includes(item.stage || item.status) ? "#ECFDF5" : (item.stage || item.status) === "CAM_SAVED" ? "#F5F3FF" : "#FEF3C7",
                                    color: (item.stage || item.status) === "REJECTED" ? "#DC2626" : ["SENT_TO_ACCOUNTS", "DISBURSED", "APPROVED", "SANCTION_APPROVED", "SANCTION_ACCEPTED", "ENACH_ACTIVE"].includes(item.stage || item.status) ? "#059669" : (item.stage || item.status) === "CAM_SAVED" ? "#7C3AED" : "#D97706",
                                    border: `1px solid ${(item.stage || item.status) === "REJECTED" ? "#FECACA" : ["SENT_TO_ACCOUNTS", "DISBURSED", "APPROVED", "SANCTION_APPROVED", "SANCTION_ACCEPTED", "ENACH_ACTIVE"].includes(item.stage || item.status) ? "#A7F3D0" : (item.stage || item.status) === "CAM_SAVED" ? "#99f6e4" : "#FDE68A"}`
                                  }}
                                >
                                  {item.stage || item.status || "SENT_TO_CREDIT"}
                                </span>
                              </td>
                              <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B", whiteSpace: "nowrap" }}>
                                {formatToIST(item.created_at || item.createdAt)}
                              </td>
                              <td style={{ textAlign: "right", paddingRight: 16 }}>
                                <div style={{ display: "inline-flex", gap: 6, alignItems: "center", whiteSpace: "nowrap" }}>
                                  <button
                                    className="btn btn-ghost btn-sm"
                                    style={{
                                      padding: "4px 10px",
                                      fontSize: "0.75rem",
                                      fontWeight: 700,
                                      cursor: "pointer",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 4,
                                      background: "#f0fdfa",
                                      color: "#0d9488",
                                      border: "1px solid #99f6e4"
                                    }}
                                    onClick={() => {
                                      setAssignCreditM(item);
                                      setTargetCreditManagerId(item.creditManagerId ? String(item.creditManagerId) : "unassigned");
                                      setAssignCreditNotes("");
                                    }}
                                    title="Manually assign or reassign this Credit case to a specific underwriter"
                                  >
                                    <span>👤</span>
                                    <span>Assign</span>
                                  </button>

                                  <button
                                    className="btn btn-secondary btn-sm"
                                    style={{ padding: "4px 10px", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}
                                    onClick={() => {
                                      navigate(`/customers?search=${item.mobile}&from=credit`);
                                    }}
                                    title="View Customer Profile"
                                  >
                                    <span>👁️</span>
                                    <span>View</span>
                                  </button>

                                  {item.stage !== "REJECTED" && (
                                    <button
                                      className="btn btn-sm"
                                      style={{
                                        padding: "4px 10px",
                                        fontSize: "0.75rem",
                                        fontWeight: 700,
                                        cursor: "pointer",
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 4,
                                        background: (item.stage || item.status) === "SANCTION_SENT" ? "#FFFBEB" : "#ECFDF5",
                                        color: (item.stage || item.status) === "SANCTION_SENT" ? "#B45309" : "#047857",
                                        border: `1px solid ${(item.stage || item.status) === "SANCTION_SENT" ? "#FDE68A" : "#A7F3D0"}`
                                      }}
                                      disabled={sendingSanctionId === (item.workflowId || item.id || item.leadId)}
                                      onClick={() => handleSendSanction(item)}
                                      title="Send Sanction letter email with App APK download link to borrower"
                                    >
                                      <span>{(item.stage || item.status) === "SANCTION_SENT" ? "📨" : "⚡"}</span>
                                      <span>
                                        {sendingSanctionId === (item.workflowId || item.id || item.leadId)
                                          ? "Sending..."
                                          : (item.stage || item.status) === "SANCTION_SENT"
                                          ? "Re-send Sanction"
                                          : "Send Sanction"}
                                      </span>
                                    </button>
                                  )}

                                  {item.stage === "REJECTED" ? (
                                    <span style={{ fontSize: "0.72rem", color: "#DC2626", fontWeight: 800, padding: "4px 8px", background: "#FEF2F2", borderRadius: 6, border: "1px solid #FECACA" }}>
                                      ✕ Rejected
                                    </span>
                                  ) : (
                                    <button
                                      className="btn btn-danger-soft btn-sm"
                                      style={{ padding: "4px 10px", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}
                                      onClick={() => {
                                        setRejectCreditCaseM(item);
                                        setRejectCreditReason("Credit Underwriting decline / High default risk");
                                      }}
                                      title="Decline Loan"
                                    >
                                      <span>✕</span>
                                      <span>Reject</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Credit 20-per-page Pagination Footer */}
                  {filteredCreditQueue.length > 0 && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "14px 16px",
                        background: "#F8FAFC",
                        border: "1px solid #E2E8F0",
                        borderTop: "none",
                        borderRadius: "0 0 10px 10px",
                        flexWrap: "wrap",
                        gap: 12,
                        marginTop: -1
                      }}
                    >
                      <div style={{ fontSize: "0.8125rem", color: "#64748B", fontWeight: 600 }}>
                        Showing <strong style={{ color: "#0F172A" }}>{creditStartIndex}–{creditEndIndex}</strong> of <strong style={{ color: "#0F172A" }}>{filteredCreditQueue.length}</strong> Credit cases
                        {filteredCreditQueue.length !== (creditData?.queue?.length || 0) && (
                          <span style={{ marginLeft: 6, color: "#94A3B8" }}>
                            (filtered from {creditData?.queue?.length || 0} total)
                          </span>
                        )}
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={safeCreditPage <= 1}
                          onClick={() => setCreditPage(p => Math.max(1, p - 1))}
                          style={{
                            padding: "5px 12px",
                            fontSize: "0.8125rem",
                            fontWeight: 700,
                            background: safeCreditPage <= 1 ? "#F1F5F9" : "#FFFFFF",
                            color: safeCreditPage <= 1 ? "#94A3B8" : "#1E293B",
                            border: "1px solid #CBD5E1",
                            borderRadius: 6,
                            cursor: safeCreditPage <= 1 ? "not-allowed" : "pointer"
                          }}
                        >
                          ← Previous
                        </button>

                        <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                          {Array.from({ length: totalCreditPages }, (_, idx) => idx + 1)
                            .filter(p => p === 1 || p === totalCreditPages || Math.abs(p - safeCreditPage) <= 1)
                            .map((p, idx, arr) => {
                              const prev = arr[idx - 1];
                              const hasGap = prev && p - prev > 1;
                              return (
                                <span key={p} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                                  {hasGap && <span style={{ color: "#94A3B8", padding: "0 4px", fontSize: "0.8125rem" }}>...</span>}
                                  <button
                                    type="button"
                                    onClick={() => setCreditPage(p)}
                                    style={{
                                      minWidth: 32,
                                      height: 32,
                                      padding: "0 6px",
                                      borderRadius: 6,
                                      fontSize: "0.8125rem",
                                      fontWeight: p === safeCreditPage ? 800 : 600,
                                      background: p === safeCreditPage ? "#0d9488" : "#FFFFFF",
                                      color: p === safeCreditPage ? "#FFFFFF" : "#334155",
                                      border: p === safeCreditPage ? "1px solid #0d9488" : "1px solid #CBD5E1",
                                      cursor: "pointer",
                                      transition: "all 0.15s ease"
                                    }}
                                  >
                                    {p}
                                  </button>
                                </span>
                              );
                            })}
                        </div>

                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={safeCreditPage >= totalCreditPages}
                          onClick={() => setCreditPage(p => Math.min(totalCreditPages, p + 1))}
                          style={{
                            padding: "5px 12px",
                            fontSize: "0.8125rem",
                            fontWeight: 700,
                            background: safeCreditPage >= totalCreditPages ? "#F1F5F9" : "#FFFFFF",
                            color: safeCreditPage >= totalCreditPages ? "#94A3B8" : "#1E293B",
                            border: "1px solid #CBD5E1",
                            borderRadius: 6,
                            cursor: safeCreditPage >= totalCreditPages ? "not-allowed" : "pointer"
                          }}
                        >
                          Next →
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ); })()}
            </div>
          )}

          {/* Collection & Recovery Master Queue */}
          {(panelKey === "collection" || panelKey === "recovery" || panelKey === "collection_manager") && collectionData && (
            <div>
              {/* Top Collection Queue Header Title */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 16,
                  flexWrap: "wrap",
                  gap: 12
                }}
              >
                <div>
                  <h3 style={{ fontSize: "1.35rem", fontWeight: 900, color: "#0F172A", margin: 0, letterSpacing: "-0.02em" }}>
                    {collectionStageFilter === "all"
                      ? "All Collection & Recovery Accounts"
                      : collectionStageFilter === "current"
                        ? "Active / Current Accounts (0 DPD)"
                        : collectionStageFilter === "due_today"
                          ? "Repayment Due Today / Upcoming"
                          : collectionStageFilter === "bucket_1"
                            ? "Bucket 1 Overdue (1–30 DPD)"
                            : collectionStageFilter === "bucket_2"
                              ? "Bucket 2 Overdue (31–60 DPD)"
                              : collectionStageFilter === "bucket_3"
                                ? "Bucket 3 Intensive Recovery (61–90 DPD)"
                                : collectionStageFilter === "npa"
                                  ? "NPA Accounts (90+ DPD / Legal Notice)"
                                  : collectionStageFilter === "ptp"
                                    ? "Promise to Pay (PTP) Committed"
                                    : collectionStageFilter === "closed"
                                      ? "Fully Recovered / Closed Loans"
                                      : `Collection Accounts (${collectionStageFilter})`}
                  </h3>
                  <div style={{ fontSize: "0.78rem", color: "#64748B", marginTop: 2 }}>
                    Real-time overdue tracking, DPD bucket classification, PTP follow-ups, and payment collections
                  </div>
                </div>
              </div>

              {/* Status Pill Tabs */}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
                {[
                  { key: "all", label: "All Accounts", count: collectionPool.length, color: "#EA580C", bg: "#FFF7ED" },
                  { key: "current", label: "Current (0 DPD)", count: collectionPool.filter((x: any) => x.dpdBucket === "CURRENT" || (Number(x.daysOverdue) === 0 && x.status !== 'CLOSED')).length, color: "#059669", bg: "#ECFDF5" },
                  { key: "due_today", label: "Due Today", count: collectionPool.filter((x: any) => x.dpdBucket === "DUE_TODAY").length, color: "#2563EB", bg: "#EFF6FF" },
                  { key: "bucket_1", label: "Bucket 1 (1–30 DPD)", count: collectionPool.filter((x: any) => x.dpdBucket === "BUCKET_1" || (Number(x.daysOverdue) >= 1 && Number(x.daysOverdue) <= 30)).length, color: "#D97706", bg: "#FEF3C7" },
                  { key: "bucket_2", label: "Bucket 2 (31–60 DPD)", count: collectionPool.filter((x: any) => x.dpdBucket === "BUCKET_2" || (Number(x.daysOverdue) >= 31 && Number(x.daysOverdue) <= 60)).length, color: "#EA580C", bg: "#FFF7ED" },
                  { key: "bucket_3", label: "Bucket 3 (61–90 DPD)", count: collectionPool.filter((x: any) => x.dpdBucket === "BUCKET_3" || (Number(x.daysOverdue) >= 61 && Number(x.daysOverdue) <= 90)).length, color: "#DC2626", bg: "#FEF2F2" },
                  { key: "npa", label: "NPA (90+ DPD)", count: collectionPool.filter((x: any) => x.dpdBucket === "NPA" || Number(x.daysOverdue) > 90 || x.status === 'NPA').length, color: "#7C3AED", bg: "#F5F3FF" },
                  { key: "ptp", label: "PTP Scheduled", count: collectionPool.filter((x: any) => x.dpdBucket === "PTP" || x.status === "PTP" || Boolean(x.promiseDate && x.promiseDate !== '—')).length, color: "#0D9488", bg: "#F0FDFA" },
                  { key: "closed", label: "Recovered / Closed", count: collectionPool.filter((x: any) => x.status === "CLOSED" || x.status === "SETTLED" || Number(x.balanceDue) <= 0).length, color: "#16A34A", bg: "#F0FDF4" }
                ].map(tabItem => {
                  const isActive = collectionStageFilter === tabItem.key || (tabItem.key === "all" && collectionStageFilter === "all");
                  return (
                    <button
                      key={tabItem.key}
                      type="button"
                      onClick={() => {
                        setCollectionStageFilter(tabItem.key);
                        setCollectionPage(1);
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "6px 14px",
                        borderRadius: 8,
                        fontSize: "0.8125rem",
                        fontWeight: 700,
                        cursor: "pointer",
                        background: isActive ? tabItem.color : tabItem.bg,
                        color: isActive ? "#FFFFFF" : tabItem.color,
                        border: `1px solid ${isActive ? tabItem.color : tabItem.color + '40'}`,
                        transition: "all 0.15s ease",
                        boxShadow: isActive ? `0 2px 8px ${tabItem.color}35` : "none"
                      }}
                    >
                      <span>{tabItem.label}</span>
                      <span
                        style={{
                          background: isActive ? "rgba(255, 255, 255, 0.25)" : tabItem.color + '20',
                          color: isActive ? "#FFFFFF" : tabItem.color,
                          padding: "1px 6px",
                          borderRadius: 12,
                          fontSize: "0.72rem",
                          fontWeight: 800
                        }}
                      >
                        {tabItem.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Filter Toolbar matching Credit & FCU */}
              {(() => {
                const dateFilteredCollection = (collectionData.queue || []).filter((item: any) =>
                  (isDateFiltered ? isCollectionItemDateInRange(item, panelStartDate, panelEndDate) : true) &&
                  matchesPanelBranch(item)
                );
                const unassignedCount = dateFilteredCollection.filter((x: any) => !x.assignedOfficer || x.assignedOfficer === "Unassigned").length;

                return (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 16,
                      flexWrap: "wrap",
                      gap: 12,
                      background: "#F8FAFC",
                      padding: "12px 16px",
                      borderRadius: 10,
                      border: "1px solid #E2E8F0"
                    }}
                  >
                    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                      <div>
                        <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, marginRight: 6 }}>Collection Officer:</span>
                        <select
                          value={collectionOfficerFilter}
                          onChange={e => {
                            setCollectionOfficerFilter(e.target.value);
                            setCollectionStageFilter("all");
                            setCollectionPage(1);
                          }}
                          style={{
                            padding: "6px 10px",
                            borderRadius: 6,
                            border: "1px solid #CBD5E1",
                            fontSize: "0.8125rem",
                            background: "#fff",
                            fontWeight: 600
                          }}
                        >
                          <option value="all">All Collection Staff ({filteredCollectionQueue.length})</option>
                          {filteredCollectionRoster.map((o: any) => {
                            const rawStatus = o.presenceStatus || o.currentStatus || (o.isOnline ? "ONLINE" : o.isIdle ? "IDLE" : "OFFLINE");
                            const statusTag = rawStatus === "ONLINE" ? "🟢 [ONLINE]" : rawStatus === "IDLE" ? "🟡 [IDLE]" : "🔴 [OFFLINE]";
                            const count = filteredCollectionQueue.filter((x: any) => String(x.assignedOfficer).toLowerCase() === String(o.name).toLowerCase()).length;
                            return (
                              <option key={o.id || o.name} value={o.name}>
                                {statusTag} {o.name} {o.branchCode ? `[${o.branchCode}]` : ""} ({count})
                              </option>
                            );
                          })}
                          <option value="unassigned">
                            ❌ Unassigned ({unassignedCount})
                          </option>
                        </select>
                      </div>

                      <div>
                        <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, marginRight: 6 }}>Collection Stage:</span>
                        <select
                          value={collectionStageFilter}
                          onChange={e => {
                            setCollectionStageFilter(e.target.value);
                            setCollectionPage(1);
                          }}
                          style={{
                            padding: "6px 10px",
                            borderRadius: 6,
                            border: "1px solid #CBD5E1",
                            fontSize: "0.8125rem",
                            background: "#fff",
                            fontWeight: 600
                          }}
                        >
                          <option value="all">All Accounts ({collectionPool.length})</option>
                          <option value="current">
                            Current (0 DPD) ({collectionPool.filter((x: any) => x.dpdBucket === "CURRENT" || (Number(x.daysOverdue) === 0 && x.status !== 'CLOSED')).length})
                          </option>
                          <option value="due_today">
                            Due Today ({collectionPool.filter((x: any) => x.dpdBucket === "DUE_TODAY").length})
                          </option>
                          <option value="bucket_1">
                            Bucket 1 (1–30 DPD) ({collectionPool.filter((x: any) => x.dpdBucket === "BUCKET_1" || (Number(x.daysOverdue) >= 1 && Number(x.daysOverdue) <= 30)).length})
                          </option>
                          <option value="bucket_2">
                            Bucket 2 (31–60 DPD) ({collectionPool.filter((x: any) => x.dpdBucket === "BUCKET_2" || (Number(x.daysOverdue) >= 31 && Number(x.daysOverdue) <= 60)).length})
                          </option>
                          <option value="bucket_3">
                            Bucket 3 (61–90 DPD) ({collectionPool.filter((x: any) => x.dpdBucket === "BUCKET_3" || (Number(x.daysOverdue) >= 61 && Number(x.daysOverdue) <= 90)).length})
                          </option>
                          <option value="npa">
                            NPA (90+ DPD) ({collectionPool.filter((x: any) => x.dpdBucket === "NPA" || Number(x.daysOverdue) > 90 || x.status === 'NPA').length})
                          </option>
                          <option value="ptp">
                            PTP Scheduled ({collectionPool.filter((x: any) => x.dpdBucket === "PTP" || x.status === "PTP" || Boolean(x.promiseDate && x.promiseDate !== '—')).length})
                          </option>
                          <option value="closed">
                            Recovered / Closed ({collectionPool.filter((x: any) => x.status === "CLOSED" || x.status === "SETTLED" || Number(x.balanceDue) <= 0).length})
                          </option>
                        </select>
                      </div>

                      {(collectionOfficerFilter !== "all" || collectionStageFilter !== "all" || collectionSearchQuery) && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setCollectionOfficerFilter("all");
                            setCollectionStageFilter("all");
                            setCollectionSearchQuery("");
                            setCollectionPage(1);
                          }}
                          style={{
                            padding: "4px 8px",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            color: "#DC2626",
                            background: "#FEF2F2",
                            border: "1px solid #FECACA",
                            borderRadius: 6,
                            cursor: "pointer"
                          }}
                          title="Reset active officer, stage and search filters"
                        >
                          ✕ Reset Filters ({filteredCollectionQueue.length} shown)
                        </button>
                      )}
                    </div>

                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          background: "#ECFDF5",
                          border: "1px solid #A7F3D0",
                          padding: "4px 10px",
                          borderRadius: 20,
                          fontSize: "0.75rem",
                          fontWeight: 700,
                          color: "#065F46"
                        }}
                        title="Collection Auto-Distributor: Unassigned accounts are automatically load-balanced equally among active online collection officers"
                      >
                        <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: "#10B981", boxShadow: "0 0 6px #10B981" }} />
                        <span>Auto Assign: Always ON</span>
                      </div>

                      <button
                        className="btn btn-sm"
                        disabled={collectionDistributing}
                        onClick={handleAutoDistributeCollectionCases}
                        style={{
                          background: unassignedCount > 0 ? "linear-gradient(135deg, #EA580C 0%, #DC2626 100%)" : "#F1F5F9",
                          color: unassignedCount > 0 ? "#FFFFFF" : "#64748B",
                          border: unassignedCount > 0 ? "1px solid #C2410C" : "1px solid #CBD5E1",
                          fontWeight: 800,
                          fontSize: "0.75rem",
                          padding: "6px 12px",
                          borderRadius: 6,
                          cursor: collectionDistributing ? "wait" : "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          boxShadow: unassignedCount > 0 ? "0 2px 8px rgba(234, 88, 12, 0.25)" : "none"
                        }}
                        title="Equally auto-distribute unassigned collection accounts to online officers based on lowest load"
                      >
                        <span>⚡</span>
                        <span>{collectionDistributing ? "Distributing..." : `Auto-Distribute (${unassignedCount} Unassigned)`}</span>
                      </button>

                      <div style={{ position: "relative" }}>
                        <input
                          type="text"
                          placeholder="Search borrower, mobile, loan..."
                          value={collectionSearchQuery}
                          onChange={e => {
                            setCollectionSearchQuery(e.target.value);
                            setCollectionPage(1);
                          }}
                          style={{
                            padding: "6px 12px 6px 28px",
                            borderRadius: 6,
                            border: "1px solid #CBD5E1",
                            fontSize: "0.8125rem",
                            width: 220,
                            background: "#FFFFFF"
                          }}
                        />
                        <span style={{ position: "absolute", left: 8, top: "50%", transform: "translateY(-50%)", color: "#94A3B8", fontSize: "0.8rem", pointerEvents: "none" }}>
                          🔍
                        </span>
                        {collectionSearchQuery && (
                          <button
                            type="button"
                            onClick={() => {
                              setCollectionSearchQuery("");
                              setCollectionPage(1);
                            }}
                            style={{
                              position: "absolute",
                              right: 6,
                              top: "50%",
                              transform: "translateY(-50%)",
                              background: "none",
                              border: "none",
                              color: "#94A3B8",
                              cursor: "pointer",
                              fontSize: "0.75rem",
                              padding: "2px"
                            }}
                          >
                            ✕
                          </button>
                        )}
                      </div>

                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={loadPanelData}
                        title="Reload Collection Queue"
                        style={{ padding: "6px 10px" }}
                      >
                        🔄
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Active Filter Badges Row */}
              {(collectionStageFilter !== "all" || collectionOfficerFilter !== "all" || collectionSearchQuery || panelStartDate || panelEndDate) && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 14, padding: "0 2px" }}>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#64748B" }}>Active Filters:</span>
                  {collectionStageFilter !== "all" && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#EFF6FF", color: "#2563EB", border: "1px solid #BFDBFE", padding: "2px 8px", borderRadius: 12, fontSize: "0.72rem", fontWeight: 700 }}>
                      Stage: {collectionStageFilter.toUpperCase().replace('_', ' ')}
                      <button type="button" onClick={() => setCollectionStageFilter("all")} style={{ background: "none", border: "none", cursor: "pointer", color: "#2563EB", padding: 0, fontSize: "0.75rem", lineHeight: 1 }}>✕</button>
                    </span>
                  )}
                  {collectionOfficerFilter !== "all" && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#F5F3FF", color: "#7C3AED", border: "1px solid #99f6e4", padding: "2px 8px", borderRadius: 12, fontSize: "0.72rem", fontWeight: 700 }}>
                      Officer: {collectionOfficerFilter === "unassigned" ? "Unassigned" : collectionOfficerFilter}
                      <button type="button" onClick={() => setCollectionOfficerFilter("all")} style={{ background: "none", border: "none", cursor: "pointer", color: "#7C3AED", padding: 0, fontSize: "0.75rem", lineHeight: 1 }}>✕</button>
                    </span>
                  )}
                  {collectionSearchQuery && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#FFF7ED", color: "#EA580C", border: "1px solid #FED7AA", padding: "2px 8px", borderRadius: 12, fontSize: "0.72rem", fontWeight: 700 }}>
                      Search: &quot;{collectionSearchQuery}&quot;
                      <button type="button" onClick={() => setCollectionSearchQuery("")} style={{ background: "none", border: "none", cursor: "pointer", color: "#EA580C", padding: 0, fontSize: "0.75rem", lineHeight: 1 }}>✕</button>
                    </span>
                  )}
                  {(panelStartDate || panelEndDate) && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#ECFDF5", color: "#059669", border: "1px solid #A7F3D0", padding: "2px 8px", borderRadius: 12, fontSize: "0.72rem", fontWeight: 700 }}>
                      Date: {panelStartDate || 'Start'} → {panelEndDate || 'Today'}
                      <button type="button" onClick={() => { setPanelStartDate(""); setPanelEndDate(""); setPanelTimeframe("all"); }} style={{ background: "none", border: "none", cursor: "pointer", color: "#059669", padding: 0, fontSize: "0.75rem", lineHeight: 1 }}>✕</button>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCollectionStageFilter("all");
                      setCollectionOfficerFilter("all");
                      setCollectionSearchQuery("");
                      setPanelStartDate("");
                      setPanelEndDate("");
                      setPanelTimeframe("all");
                      setCollectionPage(1);
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "#DC2626",
                      fontSize: "0.72rem",
                      fontWeight: 800,
                      cursor: "pointer",
                      textDecoration: "underline",
                      marginLeft: 4
                    }}
                  >
                    Clear All
                  </button>
                </div>
              )}

              {/* Minimal Clean Collection Table */}
              <div className="table-responsive" style={{ border: "1px solid #E2E8F0", borderRadius: 10, overflow: "hidden", background: "#FFFFFF" }}>
                <table className="admin-table" style={{ margin: 0 }}>
                  <thead>
                    <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                      <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Case / Loan ID</th>
                      <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Borrower Details</th>
                      <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Loan Amount</th>
                      <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Balance Due</th>
                      <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>DPD &amp; Bucket</th>
                      <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Due Date &amp; PTP</th>
                      <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Assigned Officer</th>
                      <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569", textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCollectionQueue.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: "center", padding: "40px 20px", color: "#64748B" }}>
                          <div style={{ fontSize: "1rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                            🔍 No collection accounts matching the selected filter
                          </div>
                          <div style={{ fontSize: "0.8125rem", color: "#94A3B8", marginBottom: 12 }}>
                            {collectionOfficerFilter !== "all" && collectionStageFilter !== "all"
                              ? `Selected officer has 0 accounts in '${collectionStageFilter.toUpperCase().replace('_', ' ')}' stage.`
                              : "Try changing the officer, bucket stage, or date filter to view collection accounts."}
                          </div>
                          {(collectionOfficerFilter !== "all" || collectionStageFilter !== "all" || collectionSearchQuery || panelStartDate || panelEndDate) && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setCollectionOfficerFilter("all");
                                setCollectionStageFilter("all");
                                setCollectionSearchQuery("");
                                setPanelStartDate("");
                                setPanelEndDate("");
                                setPanelTimeframe("all");
                                setCollectionPage(1);
                              }}
                              style={{
                                fontSize: "0.78rem",
                                fontWeight: 700,
                                padding: "5px 14px",
                                borderRadius: 6
                              }}
                            >
                              Clear All Filters
                            </button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      paginatedCollectionQueue.map((item: any) => {
                        const isOverdue = Number(item.daysOverdue) > 0 && Number(item.balanceDue) > 0;
                        const hasRealAmount = Number(item.principalAmount || 0) > 0 || Number(item.totalPayable || 0) > 0 || Number(item.amountReceived || 0) > 0;
                        const isClosed = item.status === "CLOSED" || (hasRealAmount && Number(item.balanceDue) <= 0);
                        const dpd = Number(item.daysOverdue || 0);

                        return (
                          <tr
                            key={item.id}
                            style={{
                              borderBottom: "1px solid #F1F5F9",
                              background: isOverdue && dpd > 30 ? "#FFFDFD" : "#FFFFFF"
                            }}
                          >
                            {/* Case / Loan ID */}
                            <td style={{ padding: "12px 14px" }}>
                              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                <span className="mono" style={{ fontWeight: 800, color: "#EA580C", fontSize: "0.8125rem" }}>
                                  {item.loanNumber || item.id}
                                </span>
                                <span style={{ fontSize: "0.6875rem", color: "#94A3B8" }}>
                                  Ref: {item.id}
                                </span>
                              </div>
                            </td>

                            {/* Borrower Details */}
                            <td style={{ padding: "12px 14px" }}>
                              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.8125rem" }}>
                                  {item.customerName}
                                </span>
                                <div style={{ fontSize: "0.72rem", color: "#64748B", display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                                  <span className="mono">{item.mobile}</span>
                                  {item.panNumber && item.panNumber !== '—' && (
                                    <span>· PAN: <strong style={{ color: "#334155" }}>{item.panNumber}</strong></span>
                                  )}
                                  {item.branchName && (
                                    <span style={{ fontSize: "0.625rem", background: "#ECFDF5", color: "#065F46", padding: "1px 6px", borderRadius: 4, fontWeight: 700, border: "1px solid #A7F3D0" }}>
                                      🏢 {item.branchName}
                                    </span>
                                  )}
                                </div>
                                {item.city && item.city !== '—' && (
                                  <span style={{ fontSize: "0.6875rem", color: "#94A3B8" }}>
                                    📍 {item.city}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Loan Amount */}
                            <td style={{ padding: "12px 14px" }}>
                              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                <span style={{ fontWeight: 700, color: "#0F172A", fontSize: "0.8125rem" }}>
                                  ₹{Number(item.totalPayable || item.principalAmount || 0).toLocaleString('en-IN')}
                                </span>
                                <span style={{ fontSize: "0.6875rem", color: "#64748B" }}>
                                  Principal: ₹{Number(item.principalAmount || 0).toLocaleString('en-IN')}
                                </span>
                                {item.disbursalDate && item.disbursalDate !== '—' && (
                                  <span style={{ fontSize: "0.6875rem", color: "#94A3B8" }}>
                                    Disbursed: {item.disbursalDate}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Balance Due */}
                            <td style={{ padding: "12px 14px" }}>
                              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                <span
                                  style={{
                                    fontWeight: 900,
                                    fontSize: "0.875rem",
                                    color: isClosed ? "#059669" : isOverdue ? "#DC2626" : "#0F172A"
                                  }}
                                >
                                  ₹{Number(item.balanceDue || 0).toLocaleString('en-IN')}
                                </span>
                                {Number(item.amountReceived || 0) > 0 && (
                                  <span style={{ fontSize: "0.6875rem", color: "#059669", fontWeight: 700 }}>
                                    Paid: ₹{Number(item.amountReceived).toLocaleString('en-IN')}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* DPD & Bucket */}
                            <td style={{ padding: "12px 14px" }}>
                              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                <span
                                  style={{
                                    display: "inline-block",
                                    fontSize: "0.6875rem",
                                    fontWeight: 800,
                                    padding: "3px 8px",
                                    borderRadius: 6,
                                    whiteSpace: "nowrap",
                                    background: isClosed
                                      ? "#ECFDF5"
                                      : dpd > 90
                                        ? "#FEF2F2"
                                        : dpd > 60
                                          ? "#FEF2F2"
                                          : dpd > 30
                                            ? "#FFF7ED"
                                            : dpd > 0
                                              ? "#FEF3C7"
                                              : "#EFF6FF",
                                    color: isClosed
                                      ? "#059669"
                                      : dpd > 90
                                        ? "#DC2626"
                                        : dpd > 60
                                          ? "#DC2626"
                                          : dpd > 30
                                            ? "#EA580C"
                                            : dpd > 0
                                              ? "#D97706"
                                              : "#2563EB",
                                    border: `1px solid ${
                                      isClosed
                                        ? "#A7F3D0"
                                        : dpd > 90
                                          ? "#FECACA"
                                          : dpd > 30
                                            ? "#FFEDD5"
                                            : dpd > 0
                                              ? "#FDE68A"
                                              : "#BFDBFE"
                                    }`
                                  }}
                                >
                                  {isClosed ? "Fully Recovered" : item.dpdLabel || `${dpd} DPD`}
                                </span>
                                {item.status && item.status !== 'ACTIVE' && (
                                  <span style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 600 }}>
                                    Status: {item.status}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Due Date & PTP */}
                            <td style={{ padding: "12px 14px" }}>
                              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                <span style={{ fontSize: "0.78rem", fontWeight: 700, color: isOverdue ? "#DC2626" : "#0F172A" }}>
                                  Due: {item.dueDate}
                                </span>
                                {item.promiseDate && (
                                  <span style={{ fontSize: "0.6875rem", fontWeight: 700, color: "#0D9488", background: "#F0FDFA", padding: "1px 5px", borderRadius: 4, display: "inline-block" }}>
                                    🤝 PTP: {item.promiseDate}
                                  </span>
                                )}
                                {item.lastFollowUp && (
                                  <span style={{ fontSize: "0.6875rem", color: "#94A3B8" }}>
                                    Last Call: {item.lastFollowUp}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Assigned Officer */}
                            <td style={{ padding: "12px 14px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                <div
                                  style={{
                                    width: 24,
                                    height: 24,
                                    borderRadius: 6,
                                    background: item.assignedOfficer === "Unassigned" ? "#F1F5F9" : "#FFF7ED",
                                    color: item.assignedOfficer === "Unassigned" ? "#94A3B8" : "#EA580C",
                                    fontSize: "0.6875rem",
                                    fontWeight: 800,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center"
                                  }}
                                >
                                  {item.assignedOfficer === "Unassigned" ? "?" : item.assignedOfficer[0]}
                                </div>
                                <span style={{ fontSize: "0.78rem", fontWeight: 700, color: item.assignedOfficer === "Unassigned" ? "#94A3B8" : "#0F172A" }}>
                                  {item.assignedOfficer || "Unassigned"}
                                </span>
                              </div>
                            </td>

                            {/* Actions */}
                            <td style={{ padding: "12px 14px", textAlign: "right" }}>
                              <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  title="View Borrower 360 File"
                                  onClick={() => handleInspectCollectionCase(item)}
                                  style={{
                                    padding: "4px 8px",
                                    fontSize: "0.72rem",
                                    fontWeight: 700,
                                    background: "#F8FAFC",
                                    border: "1px solid #CBD5E1",
                                    borderRadius: 6,
                                    color: "#334155"
                                  }}
                                >
                                  👁️ 360 File
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  title="Record Follow-up, PTP or Payment"
                                  onClick={() => {
                                    setActionCaseM(item);
                                    setActionType('FOLLOW_UP_CALL');
                                    setActionAmount(String(item.balanceDue || ''));
                                    setActionRemarks('');
                                    setActionReferenceId('');
                                    setActionPromiseDate('');
                                    setActionNextFollowUpDate('');
                                  }}
                                  style={{
                                    padding: "4px 10px",
                                    fontSize: "0.72rem",
                                    fontWeight: 800,
                                    background: "linear-gradient(135deg, #EA580C 0%, #DC2626 100%)",
                                    color: "#FFFFFF",
                                    border: "none",
                                    borderRadius: 6
                                  }}
                                >
                                  ✍️ Action
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  title="Reassign to Another Officer"
                                  onClick={() => {
                                    setReassignColM(item);
                                    setTargetColOfficerId("");
                                    setReassignColNotes("");
                                  }}
                                  style={{
                                    padding: "4px 7px",
                                    fontSize: "0.72rem",
                                    fontWeight: 700,
                                    background: "#FFFFFF",
                                    border: "1px solid #CBD5E1",
                                    borderRadius: 6,
                                    color: "#475569"
                                  }}
                                >
                                  🔄
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
              {totalCollectionPages > 1 && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginTop: 16,
                    padding: "8px 4px"
                  }}
                >
                  <div style={{ fontSize: "0.8125rem", color: "#64748B", fontWeight: 600 }}>
                    Showing <strong style={{ color: "#0F172A" }}>{collectionStartIndex}–{collectionEndIndex}</strong> of <strong style={{ color: "#0F172A" }}>{filteredCollectionQueue.length}</strong> accounts
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={safeCollectionPage <= 1}
                      onClick={() => setCollectionPage(p => Math.max(1, p - 1))}
                      style={{
                        padding: "5px 12px",
                        fontSize: "0.8125rem",
                        fontWeight: 700,
                        background: safeCollectionPage <= 1 ? "#F1F5F9" : "#FFFFFF",
                        color: safeCollectionPage <= 1 ? "#94A3B8" : "#1E293B",
                        border: "1px solid #CBD5E1",
                        borderRadius: 6,
                        cursor: safeCollectionPage <= 1 ? "not-allowed" : "pointer"
                      }}
                    >
                      ← Previous
                    </button>

                    <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                      {Array.from({ length: totalCollectionPages }, (_, idx) => idx + 1)
                        .filter(p => p === 1 || p === totalCollectionPages || Math.abs(p - safeCollectionPage) <= 1)
                        .map((p, idx, arr) => {
                          const prev = arr[idx - 1];
                          const hasGap = prev && p - prev > 1;
                          return (
                            <span key={p} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                              {hasGap && <span style={{ color: "#94A3B8", padding: "0 4px", fontSize: "0.8125rem" }}>...</span>}
                              <button
                                type="button"
                                onClick={() => setCollectionPage(p)}
                                style={{
                                  minWidth: 32,
                                  height: 32,
                                  padding: "0 6px",
                                  borderRadius: 6,
                                  fontSize: "0.8125rem",
                                  fontWeight: p === safeCollectionPage ? 800 : 600,
                                  background: p === safeCollectionPage ? "#EA580C" : "#FFFFFF",
                                  color: p === safeCollectionPage ? "#FFFFFF" : "#334155",
                                  border: p === safeCollectionPage ? "1px solid #EA580C" : "1px solid #CBD5E1",
                                  cursor: "pointer",
                                  transition: "all 0.15s ease"
                                }}
                              >
                                {p}
                              </button>
                            </span>
                          );
                        })}
                    </div>

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={safeCollectionPage >= totalCollectionPages}
                      onClick={() => setCollectionPage(p => Math.min(totalCollectionPages, p + 1))}
                      style={{
                        padding: "5px 12px",
                        fontSize: "0.8125rem",
                        fontWeight: 700,
                        background: safeCollectionPage >= totalCollectionPages ? "#F1F5F9" : "#FFFFFF",
                        color: safeCollectionPage >= totalCollectionPages ? "#94A3B8" : "#1E293B",
                        border: "1px solid #CBD5E1",
                        borderRadius: 6,
                        cursor: safeCollectionPage >= totalCollectionPages ? "not-allowed" : "pointer"
                      }}
                    >
                      Next →
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Accounts & Disbursals Master Queue */}
          {(panelKey === "accountant" || panelKey === "accounts" || panelKey === "disbursal" || panelKey === "disbursement") && accountantData && (
            <div>
              {/* Top Queue Header Title */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 16,
                  flexWrap: "wrap",
                  gap: 12
                }}
              >
                <div>
                  <h3 style={{ fontSize: "1.35rem", fontWeight: 900, color: "#0F172A", margin: 0, letterSpacing: "-0.02em" }}>
                    {accountantStageFilter === "all"
                      ? "All Accounts & Disbursement Leads"
                      : accountantStageFilter === "sent_to_accounts" || accountantStageFilter === "fresh"
                        ? "Fresh / Sent to Accounts Leads"
                        : accountantStageFilter === "bank_verified"
                          ? "Bank Account Verified Leads"
                          : accountantStageFilter === "enach_pending"
                            ? "eNACH Mandate Pending Leads"
                            : accountantStageFilter === "enach_active"
                              ? "eNACH Mandate Active Leads"
                              : accountantStageFilter === "ready_for_disbursement" || accountantStageFilter === "ready"
                                ? "Ready for Disbursement (Payout Awaiting)"
                                : accountantStageFilter === "disbursement_initiated"
                                  ? "Disbursement Initiated Leads"
                                  : accountantStageFilter === "disbursed" || accountantStageFilter === "paid"
                                    ? "Disbursed & Paid Leads"
                                    : accountantStageFilter === "hold" || accountantStageFilter === "on_hold"
                                      ? "Accounts On Hold Leads"
                                      : accountantStageFilter === "rejected"
                                        ? "Accounts Declined Applications"
                                        : `Accounts Leads (${accountantStageFilter.replace(/_/g, ' ')})`}
                  </h3>
                  <div style={{ fontSize: "0.78rem", color: "#64748B", marginTop: 2 }}>
                    Bank verification, eNACH mandate status, payout execution, UTR recording, and lifecycle tracking A to Z
                  </div>
                </div>
              </div>

              {/* Accounts Quick Status Pill Tabs */}
              {(() => {
                return (
                  <>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
                      {[
                        { key: "all", label: "All Accounts Leads", count: accountantPool.length, color: "#0f766e", bg: "#f0fdfa" },
                        { key: "sent_to_accounts", label: "Sent to Accounts / Fresh", count: accountantPool.filter((x: any) => ['sent_to_accounts', 'sent_to_account'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length, color: "#6366F1", bg: "#EEF2FF" },
                        { key: "bank_verified", label: "Bank Verified", count: accountantPool.filter((x: any) => ['bank_verified', 'verified'].includes((x.bankVerificationStatus || x.rawStatus || x.status || '').toLowerCase())).length, color: "#0D9488", bg: "#F0FDFA" },
                        { key: "enach_pending", label: "eNACH Pending", count: accountantPool.filter((x: any) => ['enach_pending', 'enach_sent'].includes((x.enachStatus || x.rawStatus || x.status || '').toLowerCase())).length, color: "#EA580C", bg: "#FFF7ED" },
                        { key: "enach_active", label: "eNACH Active", count: accountantPool.filter((x: any) => ['enach_active', 'enach_accepted', 'active'].includes((x.enachStatus || x.rawStatus || x.status || '').toLowerCase())).length, color: "#059669", bg: "#ECFDF5" },
                        { key: "ready_for_disbursement", label: "Ready for Disbursement", count: accountantPool.filter((x: any) => ['ready_for_disbursement', 'disbursement_pending'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length, color: "#2563EB", bg: "#EFF6FF" },
                        { key: "disbursement_initiated", label: "Disbursement Initiated", count: accountantPool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase() === 'disbursement_initiated').length, color: "#D97706", bg: "#FEF3C7" },
                        { key: "disbursed", label: "Disbursed / Paid", count: accountantPool.filter((x: any) => ['disbursed', 'funds_transferred', 'completed', 'closed'].includes((x.rawStatus || x.stage || x.status || '').toLowerCase())).length, color: "#16A34A", bg: "#F0FDF4" },
                        { key: "hold", label: "Accounts Hold", count: accountantPool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase().includes('hold')).length, color: "#F59E0B", bg: "#FFFBEB" },
                        { key: "rejected", label: "Accounts Rejected", count: accountantPool.filter((x: any) => (x.rawStatus || x.stage || x.status || '').toLowerCase().includes('reject')).length, color: "#DC2626", bg: "#FEF2F2" }
                      ].map(tabItem => {
                        const isActive = accountantStageFilter === tabItem.key || (tabItem.key === "all" && accountantStageFilter === "all");
                        return (
                          <button
                            key={tabItem.key}
                            type="button"
                            onClick={() => {
                              setAccountantStageFilter(tabItem.key);
                              setAccountantPage(1);
                            }}
                            style={{
                              background: isActive ? tabItem.color : tabItem.bg,
                              color: isActive ? "#FFFFFF" : tabItem.color,
                              border: `1.5px solid ${isActive ? tabItem.color : tabItem.color + "40"}`,
                              borderRadius: 20,
                              padding: "6px 12px",
                              fontSize: "0.78rem",
                              fontWeight: 700,
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                              boxShadow: isActive ? `0 2px 8px ${tabItem.color}35` : "none",
                              transition: "all 0.15s ease"
                            }}
                          >
                            <span>{tabItem.label}</span>
                            <span
                              style={{
                                background: isActive ? "rgba(255,255,255,0.25)" : tabItem.color + "20",
                                color: isActive ? "#FFFFFF" : tabItem.color,
                                padding: "1px 6px",
                                borderRadius: 10,
                                fontSize: "0.72rem",
                                fontWeight: 800
                              }}
                            >
                              {tabItem.count}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Filter and Search Controls Toolbar */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                        marginBottom: 14,
                        flexWrap: "wrap"
                      }}
                    >
                      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                        {/* Officer Filter */}
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>Accounts Officer:</label>
                          <select
                            value={accountantOfficerFilter}
                            onChange={e => {
                              setAccountantOfficerFilter(e.target.value);
                              setAccountantPage(1);
                            }}
                            className="select"
                            style={{ padding: "6px 10px", borderRadius: 8, fontSize: "0.8125rem", fontWeight: 600, background: "#FFFFFF", border: "1px solid #CBD5E1" }}
                          >
                            <option value="all">All Accounts Officers ({effectiveAccountantRoster.length})</option>
                            <option value="unassigned">Unassigned Leads</option>
                            {effectiveAccountantRoster.map((o: any) => {
                              const oCount = branchScopedAccountantQueueAll.filter((q: any) =>
                                (isDateFiltered ? isItemDateInRange(getLeadActivityDate(q), panelStartDate, panelEndDate) : true) &&
                                (String(q.officerId) === String(o.dbId || o.id) || (q.officerName && q.officerName.toLowerCase() === (o.name || '').toLowerCase()))
                              ).length;
                              return (
                                <option key={o.id} value={String(o.dbId || o.id)}>
                                  {o.isOnline ? "🟢" : "⚪"} {o.name} {o.branchCode ? `[${o.branchCode}]` : ""} ({oCount} leads)
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        {/* Stage Dropdown */}
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#475569" }}>Stage:</label>
                          <select
                            value={accountantStageFilter}
                            onChange={e => {
                              setAccountantStageFilter(e.target.value);
                              setAccountantPage(1);
                            }}
                            className="select"
                            style={{ padding: "6px 10px", borderRadius: 8, fontSize: "0.8125rem", fontWeight: 600, background: "#FFFFFF", border: "1px solid #CBD5E1" }}
                          >
                            <option value="all">All Stages ({accountantPool.length})</option>
                            <option value="sent_to_accounts">Fresh / Sent to Accounts</option>
                            <option value="bank_verified">Bank Account Verified</option>
                            <option value="enach_pending">eNACH Mandate Pending</option>
                            <option value="enach_active">eNACH Mandate Active</option>
                            <option value="ready_for_disbursement">Ready for Disbursement</option>
                            <option value="disbursement_initiated">Disbursement Initiated</option>
                            <option value="disbursed">Disbursed / Paid</option>
                            <option value="hold">On Hold</option>
                            <option value="rejected">Accounts Declined</option>
                          </select>
                        </div>

                        {/* Auto Assign Status Pill */}
                        <span
                          style={{
                            fontSize: "0.72rem",
                            fontWeight: 800,
                            padding: "6px 10px",
                            borderRadius: 6,
                            background: "#ECFDF5",
                            color: "#059669",
                            border: "1px solid #A7F3D0",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5
                          }}
                        >
                          <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#059669" }} />
                          Auto Assign: Always ON
                        </span>

                        {/* Auto Distribute Button */}
                        {(() => {
                          const unassignedCount = accountantPool.filter((q: any) => !q.officerId || q.officerName === "Unassigned").length;
                          return (
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={distributing}
                              onClick={handleAutoDistributeAccountantCases}
                              style={{
                                background: unassignedCount > 0 ? "linear-gradient(135deg, #0f766e 0%, #042f2e 100%)" : "#F1F5F9",
                                color: unassignedCount > 0 ? "#FFFFFF" : "#64748B",
                                border: unassignedCount > 0 ? "1px solid #0f766e" : "1px solid #CBD5E1",
                                fontWeight: 800,
                                fontSize: "0.75rem",
                                padding: "6px 12px",
                                borderRadius: 6,
                                cursor: distributing ? "wait" : "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 6,
                                boxShadow: unassignedCount > 0 ? "0 2px 8px rgba(13, 148, 136, 0.25)" : "none"
                              }}
                              title="Equally auto-distribute unassigned accounts leads across online officers"
                            >
                              <span>⚡</span>
                              <span>{distributing ? "Distributing..." : `Auto-Distribute (${unassignedCount} Unassigned)`}</span>
                            </button>
                          );
                        })()}
                      </div>

                      {/* Search Bar */}
                      <div style={{ position: "relative", minWidth: 260 }}>
                        <input
                          type="text"
                          placeholder="Search customer, mobile, app, bank, UTR..."
                          value={accountantSearchQuery}
                          onChange={e => {
                            setAccountantSearchQuery(e.target.value);
                            setAccountantPage(1);
                          }}
                          style={{
                            width: "100%",
                            padding: "6px 12px 6px 32px",
                            fontSize: "0.8125rem",
                            borderRadius: 8,
                            border: "1px solid #CBD5E1",
                            background: "#FFFFFF",
                            outline: "none"
                          }}
                        />
                        <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94A3B8", fontSize: "0.85rem" }}>
                          🔍
                        </span>
                        {accountantSearchQuery && (
                          <button
                            type="button"
                            onClick={() => {
                              setAccountantSearchQuery("");
                              setAccountantPage(1);
                            }}
                            style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "#94A3B8", fontSize: "0.75rem" }}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Active Filters Row */}
                    {(accountantStageFilter !== "all" || accountantOfficerFilter !== "all" || accountantSearchQuery || panelStartDate || panelEndDate) && (
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
                        <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#64748B" }}>Active Filters:</span>
                        {accountantStageFilter !== "all" && (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#f0fdfa", color: "#0f766e", border: "1px solid #99f6e4", padding: "2px 8px", borderRadius: 12, fontSize: "0.72rem", fontWeight: 700 }}>
                            Stage: {accountantStageFilter.toUpperCase().replace(/_/g, ' ')}
                            <button type="button" onClick={() => setAccountantStageFilter("all")} style={{ background: "none", border: "none", cursor: "pointer", color: "#0f766e", padding: 0 }}>✕</button>
                          </span>
                        )}
                        {accountantOfficerFilter !== "all" && (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#EFF6FF", color: "#2563EB", border: "1px solid #BFDBFE", padding: "2px 8px", borderRadius: 12, fontSize: "0.72rem", fontWeight: 700 }}>
                            Officer: {accountantOfficerFilter === "unassigned" ? "Unassigned" : (accountantData.roster?.find((o: any) => String(o.dbId || o.id) === accountantOfficerFilter)?.name || accountantOfficerFilter)}
                            <button type="button" onClick={() => setAccountantOfficerFilter("all")} style={{ background: "none", border: "none", cursor: "pointer", color: "#2563EB", padding: 0 }}>✕</button>
                          </span>
                        )}
                        {accountantSearchQuery && (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#F1F5F9", color: "#334155", border: "1px solid #CBD5E1", padding: "2px 8px", borderRadius: 12, fontSize: "0.72rem", fontWeight: 700 }}>
                            Search: &ldquo;{accountantSearchQuery}&rdquo;
                            <button type="button" onClick={() => setAccountantSearchQuery("")} style={{ background: "none", border: "none", cursor: "pointer", color: "#64748B", padding: 0 }}>✕</button>
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setAccountantOfficerFilter("all");
                            setAccountantStageFilter("all");
                            setAccountantSearchQuery("");
                            setPanelStartDate("");
                            setPanelEndDate("");
                            setPanelTimeframe("all");
                            setAccountantPage(1);
                          }}
                          style={{ background: "none", border: "none", color: "#DC2626", fontSize: "0.72rem", fontWeight: 800, cursor: "pointer", textDecoration: "underline" }}
                        >
                          Clear All
                        </button>
                      </div>
                    )}

                    {/* Master Table */}
                    <div className="table-responsive" style={{ border: "1px solid #E2E8F0", borderRadius: 10, overflow: "hidden", background: "#FFFFFF" }}>
                      <table className="admin-table" style={{ margin: 0 }}>
                        <thead>
                          <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                            <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Lead ID</th>
                            <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Customer Name</th>
                            <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Mobile &amp; Email</th>
                            <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Bank Account &amp; IFSC</th>
                            <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Loan &amp; Net Payout</th>
                            <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>eNACH Status</th>
                            <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Accounts Officer</th>
                            <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>Status</th>
                            <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569" }}>UTR / Date</th>
                            <th style={{ padding: "12px 14px", fontWeight: 800, fontSize: "0.75rem", color: "#475569", textAlign: "right" }}>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAccountantQueue.length === 0 ? (
                            <tr>
                              <td colSpan={10} style={{ textAlign: "center", padding: "40px 20px", color: "#64748B" }}>
                                <div style={{ fontSize: "1rem", fontWeight: 700, color: "#334155", marginBottom: 4 }}>
                                  🔍 No accounts leads matching the selected filter
                                </div>
                                <div style={{ fontSize: "0.8125rem", color: "#94A3B8" }}>
                                  Try clearing the stage or officer filter to view all accounts cases.
                                </div>
                              </td>
                            </tr>
                          ) : (
                            paginatedAccountantQueue.map((item: any) => {
                              const st = (item.rawStatus || item.stage || item.status || '').toUpperCase();
                              const isDisbursed = ['DISBURSED', 'FUNDS_TRANSFERRED', 'COMPLETED', 'CLOSED'].includes(st);
                              const isReady = ['READY_FOR_DISBURSEMENT', 'DISBURSEMENT_PENDING'].includes(st);
                              const isEnachActive = st === 'ENACH_ACTIVE' || String(item.enachStatus).toUpperCase() === 'ACTIVE';
                              const isBankVerified = st === 'BANK_VERIFIED' || String(item.bankVerificationStatus).toUpperCase() === 'VERIFIED';
                              const isRejected = st.includes('REJECT');
                              const isHold = st.includes('HOLD');

                              return (
                                <tr key={item.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                                  {/* Lead ID */}
                                  <td style={{ padding: "12px 14px" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                      <span
                                        className="mono"
                                        style={{ fontWeight: 800, color: "#0f766e", fontSize: "0.8125rem", cursor: "pointer" }}
                                        onClick={() => {
                                          setSelectedLeadForAdmin({
                                            id: item.leadDbId || item.dbId || item.id,
                                            leadNumber: item.leadNumber || item.appNumber || item.id,
                                            user_id: item.userId,
                                            current_stage: "ACCOUNTANT",
                                            status: item.status,
                                            fullName: item.customerName || item.name,
                                            mobile: item.mobile || item.phone
                                          });
                                        }}
                                        title="Click to open Admin Lead Controls"
                                      >
                                        {item.leadNumber || item.appNumber || item.id}
                                      </span>
                                      {item.loanId && (
                                        <span className="mono" style={{ fontSize: "0.6875rem", color: "#64748B" }}>
                                          {item.loanId}
                                        </span>
                                      )}
                                    </div>
                                  </td>

                                  {/* Customer Name */}
                                  <td style={{ padding: "12px 14px" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                      <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.8125rem" }}>
                                        {item.customerName || item.name || "Customer"}
                                      </span>
                                      <div style={{ fontSize: "0.7rem", color: "#64748B", display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                                        <span>📍 {item.city || "—"}{item.state ? `, ${item.state}` : ""}</span>
                                        {item.branchName && (
                                          <span style={{ fontSize: "0.625rem", background: "#ECFDF5", color: "#065F46", padding: "1px 6px", borderRadius: 4, fontWeight: 700, border: "1px solid #A7F3D0" }}>
                                            🏢 {item.branchName}
                                          </span>
                                        )}
                                      </div>
                                      {item.pan && (
                                        <span className="mono" style={{ fontSize: "0.6875rem", color: "#64748B" }}>
                                          PAN: {item.pan}
                                        </span>
                                      )}
                                    </div>
                                  </td>

                                  {/* Mobile & Email */}
                                  <td style={{ padding: "12px 14px" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                      <span className="mono" style={{ fontWeight: 700, fontSize: "0.8125rem", color: "#0F172A" }}>
                                        {item.mobile || item.phone || "—"}
                                      </span>
                                      <span style={{ fontSize: "0.7rem", color: "#64748B" }}>
                                        {item.email || "—"}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Bank Account & IFSC */}
                                  <td style={{ padding: "12px 14px" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                      <span style={{ fontWeight: 800, fontSize: "0.8125rem", color: "#0F172A" }}>
                                        🏦 {item.bankName || "Direct Bank"}
                                      </span>
                                      <span className="mono" style={{ fontSize: "0.75rem", fontWeight: 700, color: "#334155" }}>
                                        A/C: {item.accountNumber || item.accountNumberFull || "—"}
                                      </span>
                                      <span className="mono" style={{ fontSize: "0.6875rem", color: "#64748B" }}>
                                        IFSC: {item.ifscCode || "—"}
                                      </span>
                                      <span
                                        style={{
                                          fontSize: "0.625rem",
                                          fontWeight: 800,
                                          padding: "1px 6px",
                                          borderRadius: 4,
                                          display: "inline-block",
                                          width: "fit-content",
                                          background: isBankVerified ? "#ECFDF5" : "#FEF3C7",
                                          color: isBankVerified ? "#059669" : "#92400E",
                                          border: `1px solid ${isBankVerified ? "#A7F3D0" : "#FDE68A"}`
                                        }}
                                      >
                                        {isBankVerified ? "✓ Bank Verified" : "⏳ Verification Pending"}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Loan & Net Payout */}
                                  <td style={{ padding: "12px 14px" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                      <span className="mono" style={{ fontSize: "0.875rem", fontWeight: 800, color: "#0F172A" }}>
                                        ₹{Number(item.approvedAmount || item.loanAmount || 0).toLocaleString('en-IN')}
                                      </span>
                                      <div style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 700 }}>
                                        Net: ₹{Number(item.netDisbursedAmount || (item.loanAmount * 0.88)).toLocaleString('en-IN')}
                                      </div>
                                      {item.processingFee > 0 && (
                                        <div style={{ fontSize: "0.65rem", color: "#64748B" }}>
                                          Fee: ₹{item.processingFee} + GST
                                        </div>
                                      )}
                                    </div>
                                  </td>

                                  {/* eNACH Status */}
                                  <td style={{ padding: "12px 14px" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                                      <span
                                        style={{
                                          fontSize: "0.6875rem",
                                          fontWeight: 800,
                                          padding: "2px 7px",
                                          borderRadius: 4,
                                          width: "fit-content",
                                          background: isEnachActive ? "#ECFDF5" : "#FFF7ED",
                                          color: isEnachActive ? "#059669" : "#C2410C",
                                          border: `1px solid ${isEnachActive ? "#A7F3D0" : "#FFEDD5"}`
                                        }}
                                      >
                                        {isEnachActive ? "⚡ eNACH Active" : "⏳ eNACH Pending"}
                                      </span>
                                      {item.enachMandateId && (
                                        <span className="mono" style={{ fontSize: "0.65rem", color: "#64748B" }}>
                                          ID: {item.enachMandateId}
                                        </span>
                                      )}
                                      {item.enachUrn && (
                                        <span className="mono" style={{ fontSize: "0.65rem", color: "#64748B" }}>
                                          URN: {item.enachUrn}
                                        </span>
                                      )}
                                    </div>
                                  </td>

                                  {/* Accounts Officer */}
                                  <td style={{ padding: "12px 14px" }}>
                                    <div
                                      onClick={() => {
                                        setAssignAccountantM(item);
                                        setTargetAccountantOfficerId(item.officerId ? String(item.officerId) : "unassigned");
                                        setAssignAccountantNotes("");
                                      }}
                                      style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 6,
                                        padding: "4px 8px",
                                        borderRadius: 6,
                                        background: item.officerName === "Unassigned" ? "#F1F5F9" : "#f0fdfa",
                                        border: `1px solid ${item.officerName === "Unassigned" ? "#CBD5E1" : "#99f6e4"}`,
                                        cursor: "pointer"
                                      }}
                                      title="Click to assign or reassign accounts officer"
                                    >
                                      <span style={{ fontSize: "0.75rem", fontWeight: 700, color: item.officerName === "Unassigned" ? "#64748B" : "#0f766e" }}>
                                        👤 {item.officerName || "Unassigned"}
                                      </span>
                                      <span style={{ fontSize: "0.7rem", color: "#94A3B8" }}>✏️</span>
                                    </div>
                                  </td>

                                  {/* Status */}
                                  <td style={{ padding: "12px 14px" }}>
                                    <span
                                      style={{
                                        fontSize: "0.72rem",
                                        fontWeight: 800,
                                        padding: "3px 8px",
                                        borderRadius: 12,
                                        background: isDisbursed ? "#ECFDF5" : isReady ? "#EFF6FF" : isHold ? "#FFFBEB" : isRejected ? "#FEF2F2" : "#f0fdfa",
                                        color: isDisbursed ? "#059669" : isReady ? "#2563EB" : isHold ? "#D97706" : isRejected ? "#DC2626" : "#0f766e",
                                        border: `1px solid ${isDisbursed ? "#A7F3D0" : isReady ? "#BFDBFE" : isHold ? "#FDE68A" : isRejected ? "#FECACA" : "#99f6e4"}`
                                      }}
                                    >
                                      {item.status || item.stage}
                                    </span>
                                  </td>

                                  {/* UTR / Date */}
                                  <td style={{ padding: "12px 14px" }}>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                      {item.bankUtr ? (
                                        <span className="mono" style={{ fontSize: "0.75rem", fontWeight: 800, color: "#059669" }}>
                                          UTR: {item.bankUtr}
                                        </span>
                                      ) : isDisbursed ? (
                                        <span className="mono" style={{ fontSize: "0.72rem", color: "#059669" }}>
                                          ✓ Disbursed
                                        </span>
                                      ) : (
                                        <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>
                                          UTR: Pending
                                        </span>
                                      )}
                                      <span className="mono" style={{ fontSize: "0.6875rem", color: "#64748B" }}>
                                        {item.disbursedAt || item.createdAt || "—"}
                                      </span>
                                    </div>
                                  </td>

                                  {/* Actions */}
                                  <td style={{ padding: "12px 14px", textAlign: "right" }}>
                                    <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                                      {/* Disburse Button */}
                                      {!isDisbursed && !isRejected && (
                                        <button
                                          type="button"
                                          className="btn btn-sm"
                                          onClick={() => {
                                            setDisburseModalLead(item);
                                            setDisburseUtr(item.bankUtr || "");
                                            setDisbursePaymentMode("NEFT");
                                            setDisburseRemarks("");
                                          }}
                                          style={{
                                            padding: "5px 10px",
                                            fontSize: "0.72rem",
                                            fontWeight: 800,
                                            background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                                            color: "#FFFFFF",
                                            border: "none",
                                            borderRadius: 6,
                                            cursor: "pointer",
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: 4
                                          }}
                                          title="Mark loan as Disbursed and record UTR"
                                        >
                                          <span>💸</span>
                                          <span>Disburse</span>
                                        </button>
                                      )}

                                      {/* Assign Button */}
                                      <button
                                        type="button"
                                        className="btn btn-ghost btn-sm"
                                        onClick={() => {
                                          setAssignAccountantM(item);
                                          setTargetAccountantOfficerId(item.officerId ? String(item.officerId) : "unassigned");
                                          setAssignAccountantNotes("");
                                        }}
                                        style={{
                                          padding: "5px 8px",
                                          fontSize: "0.72rem",
                                          fontWeight: 700,
                                          background: "#f0fdfa",
                                          border: "1px solid #99f6e4",
                                          borderRadius: 6,
                                          color: "#0f766e",
                                          cursor: "pointer"
                                        }}
                                        title="Assign to Accounts Officer"
                                      >
                                        👤 Assign
                                      </button>

                                      {/* Admin Omni Control Modal Trigger */}
                                      <button
                                        type="button"
                                        className="btn btn-ghost btn-sm"
                                        onClick={() => {
                                          setSelectedLeadForAdmin({
                                            id: item.leadDbId || item.dbId || item.id,
                                            leadNumber: item.leadNumber || item.appNumber || item.id,
                                            user_id: item.userId,
                                            current_stage: "ACCOUNTANT",
                                            status: item.status,
                                            fullName: item.customerName || item.name,
                                            mobile: item.mobile || item.phone
                                          });
                                        }}
                                        style={{
                                          padding: "5px 8px",
                                          fontSize: "0.72rem",
                                          fontWeight: 700,
                                          background: "#F8FAFC",
                                          border: "1px solid #CBD5E1",
                                          borderRadius: 6,
                                          color: "#334155",
                                          cursor: "pointer"
                                        }}
                                        title="Open Admin Lead Controls (Move panel, reject, reassign)"
                                      >
                                        ⚙️ Controls
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination Footer */}
                    {totalAccountantPages > 1 && (
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginTop: 16,
                          padding: "8px 4px",
                          flexWrap: "wrap",
                          gap: 12
                        }}
                      >
                        <div style={{ fontSize: "0.8125rem", color: "#64748B", fontWeight: 600 }}>
                          Showing <strong style={{ color: "#0F172A" }}>{accountantStartIndex}–{accountantEndIndex}</strong> of <strong style={{ color: "#0F172A" }}>{filteredAccountantQueue.length}</strong> accounts cases
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={safeAccountantPage <= 1}
                            onClick={() => setAccountantPage(p => Math.max(1, p - 1))}
                            style={{
                              padding: "5px 12px",
                              fontSize: "0.8125rem",
                              fontWeight: 700,
                              background: safeAccountantPage <= 1 ? "#F1F5F9" : "#FFFFFF",
                              color: safeAccountantPage <= 1 ? "#94A3B8" : "#1E293B",
                              border: "1px solid #CBD5E1",
                              borderRadius: 6,
                              cursor: safeAccountantPage <= 1 ? "not-allowed" : "pointer"
                            }}
                          >
                            ← Previous
                          </button>

                          <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                            {Array.from({ length: totalAccountantPages }, (_, idx) => idx + 1)
                              .filter(p => p === 1 || p === totalAccountantPages || Math.abs(p - safeAccountantPage) <= 1)
                              .map((p, idx, arr) => {
                                const prev = arr[idx - 1];
                                const hasGap = prev && p - prev > 1;
                                return (
                                  <span key={p} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                                    {hasGap && <span style={{ color: "#94A3B8", padding: "0 4px", fontSize: "0.8125rem" }}>...</span>}
                                    <button
                                      type="button"
                                      onClick={() => setAccountantPage(p)}
                                      style={{
                                        minWidth: 32,
                                        height: 32,
                                        padding: "0 6px",
                                        borderRadius: 6,
                                        fontSize: "0.8125rem",
                                        fontWeight: p === safeAccountantPage ? 800 : 600,
                                        background: p === safeAccountantPage ? "#0f766e" : "#FFFFFF",
                                        color: p === safeAccountantPage ? "#FFFFFF" : "#334155",
                                        border: p === safeAccountantPage ? "1px solid #0f766e" : "1px solid #CBD5E1",
                                        cursor: "pointer"
                                      }}
                                    >
                                      {p}
                                    </button>
                                  </span>
                                );
                              })}
                          </div>

                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={safeAccountantPage >= totalAccountantPages}
                            onClick={() => setAccountantPage(p => Math.min(totalAccountantPages, p + 1))}
                            style={{
                              padding: "5px 12px",
                              fontSize: "0.8125rem",
                              fontWeight: 700,
                              background: safeAccountantPage >= totalAccountantPages ? "#F1F5F9" : "#FFFFFF",
                              color: safeAccountantPage >= totalAccountantPages ? "#94A3B8" : "#1E293B",
                              border: "1px solid #CBD5E1",
                              borderRadius: 6,
                              cursor: safeAccountantPage >= totalAccountantPages ? "not-allowed" : "pointer"
                            }}
                          >
                            Next →
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}

              {/* Standard Cases Tab for other panels */}
              {!isCustomPanel && (
                <div>
                  {panelCases?.rows && panelCases.rows.length > 0 ? (
                    <div className="table-responsive">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            {panelCases.headers.map(h => (
                              <th key={h}>{h}</th>
                            ))}
                            <th style={{ textAlign: "right", paddingRight: 16 }}>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {panelCases.rows.map((row, i) => (
                            <tr key={i}>
                              {row.map((cell, j) => (
                                <td key={j}>
                                  {j === 0 && (cell.startsWith("LEAD-") || cell.startsWith("FL-") || cell.startsWith("APP-") || cell.startsWith("LN-") || cell.startsWith("DB-") || cell.startsWith("COL-") || cell.startsWith("DSA-")) ? (
                                    <span className="mono" style={{ fontSize: "0.75rem", fontWeight: 700, color: meta.color, whiteSpace: "nowrap" }}>
                                      {cell}
                                    </span>
                                  ) : cell === "POSITIVE" || cell === "COMPLETED" || cell === "FINALIZED" || cell === "VERIFIED" || cell.includes("Verified") ? (
                                    <span style={{ fontSize: "0.6875rem", fontWeight: 800, color: "#059669", background: "#ECFDF5", padding: "2px 7px", borderRadius: 4, whiteSpace: "nowrap" }}>
                                      {cell}
                                    </span>
                                  ) : cell === "PENDING" || cell === "IN_PROGRESS" || cell === "FIELD_ASSIGNED" || cell.includes("Review") ? (
                                    <span style={{ fontSize: "0.6875rem", fontWeight: 800, color: "#D97706", background: "#FEF3C7", padding: "2px 7px", borderRadius: 4, whiteSpace: "nowrap" }}>
                                      {cell}
                                    </span>
                                  ) : (
                                    <span style={{ fontSize: "0.8125rem", color: "#0F172A", fontWeight: 500 }}>{cell}</span>
                                  )}
                                </td>
                              ))}
                              <td style={{ textAlign: "right", paddingRight: 16 }}>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: "4px 8px", fontSize: "0.72rem", cursor: "pointer" }}
                                  onClick={() => onNav("customers")}
                                >
                                  View
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div style={{ color: "#94A3B8", fontSize: "0.8125rem", padding: "16px 0", textAlign: "center" }}>
                      No active cases in awaiting.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Activity Logs Tab */}
          {tab === "activity" && (
            <div>
              {panelKey === "telecaller" && (
                <div>
                  {/* Top Controls & Filter Toolbar */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 12,
                      background: "#F8FAFC",
                      padding: "14px 18px",
                      borderRadius: 12,
                      border: "1px solid #E2E8F0",
                      marginBottom: 20,
                    }}
                  >
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
                      <div style={{ display: "flex", background: "#FFFFFF", borderRadius: 8, padding: 2, border: "1px solid #CBD5E1" }}>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            const d = getTodayIstString();
                            setTrackingDate(d);
                            reloadTracking(d, trackingCallerId);
                          }}
                          style={{
                            background: trackingDate === getTodayIstString() ? "#f0fdfa" : "transparent",
                            color: trackingDate === getTodayIstString() ? "#042f2e" : "#64748B",
                            fontWeight: 700,
                            border: "none",
                            padding: "4px 10px",
                            fontSize: "0.75rem",
                          }}
                        >
                          Today
                        </button>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            const now = new Date();
                            const istOffset = 5.5 * 60 * 60 * 1000;
                            const istDate = new Date(now.getTime() + istOffset);
                            istDate.setDate(istDate.getDate() - 1);
                            const d = istDate.toISOString().split("T")[0];
                            setTrackingDate(d);
                            reloadTracking(d, trackingCallerId);
                          }}
                          style={{
                            background: trackingDate !== getTodayIstString() ? "#f0fdfa" : "transparent",
                            color: trackingDate !== getTodayIstString() ? "#042f2e" : "#64748B",
                            fontWeight: 700,
                            border: "none",
                            padding: "4px 10px",
                            fontSize: "0.75rem",
                          }}
                        >
                          Yesterday
                        </button>
                      </div>

                      <input
                        type="date"
                        value={trackingDate}
                        onChange={(e) => {
                          setTrackingDate(e.target.value);
                          reloadTracking(e.target.value, trackingCallerId);
                        }}
                        className="input"
                        style={{ width: "auto", padding: "5px 10px", fontSize: "0.8125rem", fontWeight: 600, background: "#FFFFFF" }}
                      />

                      <select
                        value={trackingCallerId}
                        onChange={(e) => {
                          setTrackingCallerId(e.target.value);
                          reloadTracking(trackingDate, e.target.value);
                        }}
                        className="select"
                        style={{ width: "auto", padding: "5px 12px", fontSize: "0.8125rem", fontWeight: 600, minWidth: 160 }}
                      >
                        <option value="all">All Telecallers ({trackingData?.telecallers?.length || tcData?.roster?.length || 0})</option>
                        {trackingData?.telecallers?.map((tc) => (
                          <option key={tc.id} value={String(tc.id)}>
                            {tc.name} ({tc.empId})
                          </option>
                        ))}
                      </select>

                      <select
                        value={trackingActionFilter}
                        onChange={(e) => setTrackingActionFilter(e.target.value)}
                        className="select"
                        style={{ width: "auto", padding: "5px 10px", fontSize: "0.8125rem" }}
                      >
                        <option value="all">All Actions</option>
                        <option value="LOGIN">Logins Only</option>
                        <option value="MANUAL_LOGOUT">Normal Logouts Only</option>
                        <option value="AUTO_LOGOUT_INACTIVITY">Auto Logouts Only</option>
                        <option value="LEAD">Lead Actions</option>
                        <option value="CALL">Call Records</option>
                      </select>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <input
                        type="text"
                        placeholder="Search caller, lead, description..."
                        value={trackingSearch}
                        onChange={(e) => setTrackingSearch(e.target.value)}
                        className="input"
                        style={{ width: 240, padding: "5px 10px", fontSize: "0.8125rem" }}
                      />

                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => reloadTracking()}
                        disabled={trackingRefreshing}
                        style={{ padding: "6px 12px", fontWeight: 700 }}
                      >
                        🔄 Refresh
                      </button>

                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          if (!trackingData) return;
                          const csvContent =
                            "Log ID,EMP ID,Telecaller Name,Action Type,Lead Number,Description,Timestamp IST,IP Address\n" +
                            (trackingData.activityLogs || [])
                              .map(
                                (l) =>
                                  `"${l.logCode}","${l.empId}","${l.telecallerName}","${l.actionType}","${l.leadNumber}","${l.description.replace(/"/g, '""')}","${l.actionTimeIst}","${l.ipAddress}"`
                              )
                              .join("\n");
                          const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
                          const url = URL.createObjectURL(blob);
                          const link = document.createElement("a");
                          link.href = url;
                          link.download = `telecaller_activity_${trackingDate}.csv`;
                          document.body.appendChild(link);
                          link.click();
                          document.body.removeChild(link);
                        }}
                        style={{ padding: "6px 12px", fontWeight: 700, color: "#0d9488" }}
                      >
                        📥 Download CSV
                      </button>
                    </div>
                  </div>

                  {/* View 3: Activity Audit Trail Table */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                    <div style={{ fontWeight: 800, fontSize: "0.9375rem", color: "#0F172A" }}>
                      Telecaller Activity &amp; Action History ({trackingDate})
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "#64748B" }}>
                      Total Events: <strong>{(trackingData?.activityLogs || []).filter((l: any) => matchesPanelBranch(l)).length}</strong>
                    </div>
                  </div>

                  <div className="table-responsive">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Log ID</th>
                          <th>Telecaller</th>
                          <th>Action Type</th>
                          <th>Lead ID</th>
                          <th>Action Details</th>
                          <th>Time</th>
                          <th>IP Address</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(!trackingData?.activityLogs || trackingData.activityLogs.length === 0) ? (
                          <tr>
                            <td colSpan={7} style={{ textAlign: "center", padding: 30, color: "#94A3B8" }}>
                              No activity records logged on {trackingDate}.
                            </td>
                          </tr>
                        ) : (
                          trackingData.activityLogs
                            .filter((l) => {
                              const matchSearch =
                                trackingSearch === "" ||
                                l.telecallerName.toLowerCase().includes(trackingSearch.toLowerCase()) ||
                                l.description.toLowerCase().includes(trackingSearch.toLowerCase()) ||
                                l.actionType.toLowerCase().includes(trackingSearch.toLowerCase()) ||
                                (l.leadNumber && l.leadNumber.toLowerCase().includes(trackingSearch.toLowerCase()));

                              const matchAction =
                                trackingActionFilter === "all" ||
                                l.actionType.toUpperCase().includes(trackingActionFilter.toUpperCase());
                              const matchBranch = matchesPanelBranch(l);

                              return matchSearch && matchAction && matchBranch;
                            })
                            .map((l) => {
                              const isLogin = l.actionType.includes("LOGIN");
                              const isAutoLogout = l.actionType === "AUTO_LOGOUT_INACTIVITY";
                              const isManualLogout = l.actionType.includes("LOGOUT");

                              return (
                                <tr
                                  key={l.id}
                                  style={{
                                    background: isAutoLogout ? "#FEF2F2" : "transparent",
                                  }}
                                >
                                  <td className="mono" style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: 700 }}>
                                    {l.logCode}
                                  </td>
                                  <td>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                      <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.8125rem", whiteSpace: "nowrap" }}>
                                        👤 {l.telecallerName}
                                      </span>
                                      <span className="mono" style={{ fontSize: "0.6875rem", color: "#0d9488", fontWeight: 700 }}>
                                        {l.empId}
                                      </span>
                                    </div>
                                  </td>
                                  <td>
                                    <span
                                      className={`badge ${isLogin ? "b-green" : isAutoLogout ? "b-red" : isManualLogout ? "b-gray" : "b-purple"
                                        }`}
                                    >
                                      {l.actionType}
                                    </span>
                                  </td>
                                  <td className="mono" style={{ fontWeight: 700, color: l.leadNumber !== "—" ? "#059669" : "#94A3B8" }}>
                                    {l.leadNumber}
                                  </td>
                                  <td style={{ fontSize: "0.8125rem", color: "#334155" }}>
                                    {l.description}
                                  </td>
                                  <td className="mono" style={{ fontSize: "0.75rem", color: "#334155" }}>
                                    {l.actionTimeIst}
                                  </td>
                                  <td className="mono" style={{ fontSize: "0.72rem", color: "#94A3B8" }}>
                                    {l.ipAddress}
                                  </td>
                                </tr>
                              );
                            })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {(panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") && fcuData && (
                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Log ID</th>
                        <th>Credit Underwriter</th>
                        <th>Lead ID</th>
                        <th>Customer Name</th>
                        <th>Mobile</th>
                        <th>Action</th>
                        <th>Check Status &amp; Notes</th>
                        <th>Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(!fcuLogsFiltered || fcuLogsFiltered.length === 0) ? (
                        <tr>
                          <td colSpan={8} style={{ textAlign: "center", padding: "36px", color: "#64748B", fontSize: "0.875rem" }}>
                            No Credit Underwriting activity logs recorded for the selected date range.
                          </td>
                        </tr>
                      ) : (
                        fcuLogsFiltered.map((l: any) => {
                          const actStr = String(l.action || l.status || 'VERIFICATION_LOGGED').toUpperCase().trim();
                          const isAppr = ['FCU_APPROVED', 'APPROVED', 'VERIFIED', 'SENT_TO_CREDIT_BY_FCU', 'SENT_TO_CREDIT'].includes(actStr);
                          const isRej = ['FCU_REJECTED', 'REJECTED', 'FRAUD', 'FAILED'].includes(actStr);
                          const isCam = actStr.includes('CAM');
                          const isVerify = actStr.includes('VERIFY') || actStr.includes('FETCH');

                          return (
                            <tr key={l.id}>
                              <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700 }}>{l.id}</td>
                              <td>
                                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                  <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.8125rem", whiteSpace: "nowrap" }}>
                                    👤 {l.officerName || "Credit Underwriter"}
                                  </span>
                                  <span className="mono" style={{ fontSize: "0.6875rem", color: "#7C3AED", fontWeight: 700 }}>
                                    {l.officerId || "EMP-CRD"}
                                  </span>
                                </div>
                              </td>
                              <td className="mono" style={{ fontWeight: 700, color: "#059669" }}>
                                {l.leadNumber || (l.leadId ? `FL-LEAD-${l.leadId}` : "—")}
                              </td>
                              <td>
                                <span style={{ fontWeight: 700, color: "#0F172A", fontSize: "0.8125rem" }}>
                                  {l.customerName || "Applicant"}
                                </span>
                              </td>
                              <td className="mono" style={{ fontSize: "0.78rem", fontWeight: 600, color: "#334155" }}>
                                {l.mobile || l.phone || "—"}
                              </td>
                              <td>
                                <span
                                  style={{
                                    fontSize: "0.6875rem",
                                    fontWeight: 800,
                                    background: isAppr ? "#ECFDF5" : isRej ? "#FEF2F2" : isCam ? "#f0fdfa" : isVerify ? "#EFF6FF" : "#F1F5F9",
                                    color: isAppr ? "#059669" : isRej ? "#DC2626" : isCam ? "#7C3AED" : isVerify ? "#2563EB" : "#334155",
                                    border: `1px solid ${isAppr ? "#A7F3D0" : isRej ? "#FECACA" : isCam ? "#99f6e4" : isVerify ? "#BFDBFE" : "#E2E8F0"}`,
                                    padding: "2px 8px",
                                    borderRadius: 4,
                                    whiteSpace: "nowrap",
                                    display: "inline-block"
                                  }}
                                >
                                  {actStr.replace(/_/g, " ")}
                                </span>
                              </td>
                              <td style={{ fontSize: "0.8125rem", color: "#334155" }}>{l.details || l.detail || "—"}</td>
                              <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B", whiteSpace: "nowrap" }}>{l.time}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {panelKey === "field" && fieldData && (
                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Log ID</th>
                        <th>Field Staff</th>
                        <th>Lead ID</th>
                        <th>Customer Name</th>
                        <th>Mobile</th>
                        <th>Action</th>
                        <th>Visit &amp; Address Details</th>
                        <th>Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(!fieldLogsFiltered || fieldLogsFiltered.length === 0) ? (
                        <tr>
                          <td colSpan={8} style={{ textAlign: "center", padding: "36px", color: "#64748B", fontSize: "0.875rem" }}>
                            No field verification events logged for the selected date range.
                          </td>
                        </tr>
                      ) : (
                        fieldLogsFiltered.map((l: any) => (
                          <tr key={l.id}>
                            <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B" }}>{l.id}</td>
                            <td>
                              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.8125rem", whiteSpace: "nowrap" }}>
                                  👤 {l.agentName}
                                </span>
                                <span className="mono" style={{ fontSize: "0.6875rem", color: "#059669", fontWeight: 700 }}>
                                  {l.agentEmpId}
                                </span>
                              </div>
                            </td>
                            <td className="mono" style={{ fontWeight: 700, color: "#059669" }}>{l.leadNumber}</td>
                            <td style={{ fontWeight: 600 }}>{l.customerName}</td>
                            <td className="mono">{l.mobile}</td>
                            <td>
                              <span style={{ fontSize: "0.72rem", fontWeight: 700, background: "#ECFDF5", color: "#059669", padding: "2px 6px", borderRadius: 4 }}>
                                {l.action}
                              </span>
                            </td>
                            <td style={{ fontSize: "0.8125rem", color: "#334155" }}>{l.details}</td>
                            <td className="mono" style={{ fontSize: "0.72rem", color: "#94A3B8" }}>{l.time}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {(panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") && creditData && (
                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Log ID</th>
                        <th>Sanction Officer</th>
                        <th>Lead ID</th>
                        <th>Customer Name</th>
                        <th>Mobile</th>
                        <th>Action</th>
                        <th>Approval Decision &amp; Notes</th>
                        <th>Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(!creditLogsFiltered || creditLogsFiltered.length === 0) ? (
                        <tr>
                          <td colSpan={8} style={{ textAlign: "center", padding: "36px", color: "#64748B", fontSize: "0.875rem" }}>
                            No Sanction Team activity logs recorded for the selected date range.
                          </td>
                        </tr>
                      ) : (
                        creditLogsFiltered.map((l: any) => (
                          <tr key={l.id}>
                            <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B" }}>{l.id}</td>
                            <td>
                              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.8125rem", whiteSpace: "nowrap" }}>
                                  👤 {l.managerName}
                                </span>
                                <span className="mono" style={{ fontSize: "0.6875rem", color: "#0d9488", fontWeight: 700 }}>
                                  {l.managerEmpId}
                                </span>
                              </div>
                            </td>
                            <td className="mono" style={{ fontWeight: 700, color: "#059669" }}>{l.leadNumber}</td>
                            <td style={{ fontWeight: 600 }}>{l.customerName}</td>
                            <td className="mono">{l.mobile}</td>
                            <td>
                              <span style={{ fontSize: "0.72rem", fontWeight: 700, background: l.status === "APPROVED" ? "#ECFDF5" : l.status === "REJECTED" ? "#FEE2E2" : "#F1F5F9", color: l.status === "APPROVED" ? "#059669" : l.status === "REJECTED" ? "#DC2626" : "#334155", padding: "2px 6px", borderRadius: 4 }}>
                                {l.status}
                              </span>
                            </td>
                            <td style={{ fontSize: "0.8125rem", color: "#334155" }}>{l.details}</td>
                            <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B", whiteSpace: "nowrap" }}>{l.time}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {(panelKey === "collection" || panelKey === "recovery" || panelKey === "collection_manager") && collectionData && (
                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Log ID</th>
                        <th>Officer (Staff)</th>
                        <th>Loan / Lead ID</th>
                        <th>Borrower Name</th>
                        <th>Mobile</th>
                        <th>Action</th>
                        <th>Activity &amp; Remarks</th>
                        <th>Timestamp (IST)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(!collectionLogsFiltered || collectionLogsFiltered.length === 0) ? (
                        <tr>
                          <td colSpan={8} style={{ textAlign: "center", padding: "36px", color: "#64748B", fontSize: "0.875rem" }}>
                            No collection action logs recorded for the selected date range.
                          </td>
                        </tr>
                      ) : (
                        collectionLogsFiltered.map((l: any) => (
                          <tr key={l.id}>
                            <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B" }}>{l.id}</td>
                            <td>
                              <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.8125rem", whiteSpace: "nowrap" }}>
                                👤 {l.officerName}
                              </span>
                            </td>
                            <td className="mono" style={{ fontWeight: 700, color: "#EA580C" }}>
                              {l.loanNumber || (l.leadId ? `FL-LEAD-${l.leadId}` : "—")}
                            </td>
                            <td style={{ fontWeight: 600 }}>{l.customerName || "Customer"}</td>
                            <td className="mono">{l.mobile || "—"}</td>
                            <td>
                              <span
                                style={{
                                  fontSize: "0.72rem",
                                  fontWeight: 700,
                                  background: l.action && (l.action.includes("COLLECT") || l.action.includes("PAYMENT")) ? "#ECFDF5" : "#FFF7ED",
                                  color: l.action && (l.action.includes("COLLECT") || l.action.includes("PAYMENT")) ? "#059669" : "#C2410C",
                                  border: `1px solid ${l.action && (l.action.includes("COLLECT") || l.action.includes("PAYMENT")) ? "#A7F3D0" : "#FFEDD5"}`,
                                  padding: "2px 6px",
                                  borderRadius: 4
                                }}
                              >
                                {l.action}
                              </span>
                            </td>
                            <td style={{ fontSize: "0.8125rem", color: "#334155" }}>{l.remarks}</td>
                            <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B", whiteSpace: "nowrap" }}>{l.timestamp}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {(panelKey === "accountant" || panelKey === "accounts" || panelKey === "disbursal" || panelKey === "disbursement") && accountantData && (
                <div className="table-responsive">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Log ID</th>
                        <th>Accounts Officer</th>
                        <th>Lead / Loan ID</th>
                        <th>Customer Name</th>
                        <th>Mobile</th>
                        <th>Action</th>
                        <th>Activity Details &amp; UTR</th>
                        <th>Timestamp (IST)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(!accountantLogsFiltered || accountantLogsFiltered.length === 0) ? (
                        <tr>
                          <td colSpan={8} style={{ textAlign: "center", padding: "36px", color: "#64748B", fontSize: "0.875rem" }}>
                            No accounts or disbursal activity logs recorded for the selected date range.
                          </td>
                        </tr>
                      ) : (
                        accountantLogsFiltered.map((l: any) => {
                          const act = String(l.action || l.status || "ACCOUNT_UPDATE").toUpperCase();
                          const isDisb = act.includes("DISBURS") || act.includes("PAYOUT");
                          const isRej = act.includes("REJECT");
                          return (
                            <tr key={l.id}>
                              <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B" }}>{l.id}</td>
                              <td>
                                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                  <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.8125rem", whiteSpace: "nowrap" }}>
                                    👤 {l.manager || l.managerName || "Accounts Desk"}
                                  </span>
                                  <span className="mono" style={{ fontSize: "0.6875rem", color: "#0f766e", fontWeight: 700 }}>
                                    {l.managerEmpId || "EMP-ACC"}
                                  </span>
                                </div>
                              </td>
                              <td className="mono" style={{ fontWeight: 700, color: "#0f766e" }}>
                                {l.leadNumber || (l.leadId ? `LEAD-${l.leadId}` : "—")}
                              </td>
                              <td style={{ fontWeight: 600 }}>{l.customerName || "Customer"}</td>
                              <td className="mono">{l.mobile || l.phone || "—"}</td>
                              <td>
                                <span
                                  style={{
                                    fontSize: "0.72rem",
                                    fontWeight: 700,
                                    background: isDisb ? "#ECFDF5" : isRej ? "#FEF2F2" : "#f0fdfa",
                                    color: isDisb ? "#059669" : isRej ? "#DC2626" : "#0f766e",
                                    border: `1px solid ${isDisb ? "#A7F3D0" : isRej ? "#FECACA" : "#E9D5FF"}`,
                                    padding: "2px 6px",
                                    borderRadius: 4
                                  }}
                                >
                                  {l.action}
                                </span>
                              </td>
                              <td style={{ fontSize: "0.8125rem", color: "#334155" }}>{l.detail || l.details || l.remarks}</td>
                              <td className="mono" style={{ fontSize: "0.72rem", color: "#64748B", whiteSpace: "nowrap" }}>{l.time}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Credential Governance Tab */}
          {tab === "creds" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <div style={{ fontSize: "0.8125rem", color: "#64748B" }}>
                  Login details and referral links for this team.
                </div>
              </div>
              <div className="table-responsive">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Staff ID</th>
                      <th>Name</th>
                      <th>Role</th>
                      {panelKey === "telecaller" && <th>Referral Link</th>}
                      <th>Login Email</th>
                      <th>Status</th>
                      <th style={{ textAlign: "right", paddingRight: 16 }}>Password Reset</th>
                    </tr>
                  </thead>
                  <tbody>
                    {((panelKey === "telecaller" && tcData?.roster) ? filteredTcRoster : ((panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu") && fcuData?.roster) ? filteredFcuRoster : (panelKey === "field" && fieldData?.roster) ? filteredFieldRoster : ((panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team") && creditData?.roster) ? filteredCreditRoster : members.filter((m: any) => matchesPanelBranch(m))).map((m: any) => {
                      const refCode = m.referralCode || `TC-${m.name.slice(0, 4).toUpperCase()}${m.dbId || m.id.replace(/\D/g, '') || '1'}`;
                      const refLink = `https://friendlysalary.com/apply?ref=${refCode}`;

                      return (
                        <tr key={m.id}>
                          <td className="mono" style={{ fontWeight: 700, color: meta.color }}>{m.id}</td>
                          <td style={{ fontWeight: 700 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                              <span>{m.name}</span>
                              {m.branchName && (
                                <span style={{
                                  fontSize: "0.68rem",
                                  fontWeight: 600,
                                  color: "#0f766e",
                                  background: "#f0fdfa",
                                  border: "1px solid #99f6e4",
                                  borderRadius: 4,
                                  padding: "1px 5px"
                                }}>
                                  🏢 {m.branchName}
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ fontWeight: 600, color: "#334155" }}>
                            {m.role || ((panelKey === "credit" || panelKey === "underwriting" || panelKey === "fcu")
                              ? "Credit Underwriter"
                              : panelKey === "telecaller"
                                ? "Telecaller Officer"
                                : (panelKey === "sanction" || panelKey === "sanction_team" || panelKey === "sanction-team")
                                  ? "Sanction Officer"
                                  : panelKey === "field"
                                    ? "Field Verification Officer"
                                    : `${meta.label.split(" ")[0]} Officer`)}
                          </td>
                          {panelKey === "telecaller" && (
                            <td>
                              <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                                <span className="mono" style={{ fontSize: "0.75rem", fontWeight: 800, background: "#f0fdfa", color: "#0d9488", padding: "2px 8px", borderRadius: 6, border: "1px solid #99f6e4" }}>
                                  🏷️ {refCode}
                                </span>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => {
                                    navigator.clipboard.writeText(refLink);
                                    showToast(`📋 Copied ${m.name}'s referral link: ${refLink}`);
                                  }}
                                  style={{ padding: "3px 8px", fontSize: "0.72rem", color: "#059669", background: "#ECFDF5", border: "1px solid #A7F3D0", cursor: "pointer" }}
                                  title={`Copy ${m.name}'s referral link`}
                                >
                                  📋 Copy Link
                                </button>
                              </div>
                            </td>
                          )}
                          <td className="mono">{m.email}</td>
                          <td><Bdg t={m.status} /></td>
                          <td style={{ textAlign: "right", paddingRight: 16 }}>
                            <div style={{ display: "inline-flex", gap: 6 }}>

                              <button
                                className="btn btn-ghost btn-sm"
                                style={{ color: "#475569", background: "#F8FAFC", border: "1px solid #CBD5E1", fontSize: "0.72rem", fontWeight: 600, cursor: "pointer" }}
                                onClick={() => {
                                  setResetPassM(m);
                                  setNewPassword(`FriendlySalary@${new Date().getFullYear()}`);
                                }}
                              >
                                Reset Password
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Manual Assign Telecaller Lead Modal */}
      {assignLeadM && (
        <Modal
          title={`Assign Lead — ${assignLeadM.leadNumber}`}
          onClose={() => setAssignLeadM(null)}
          maxWidth={520}
        >
          <form onSubmit={handleAssignTelecallerSubmit}>
            {/* Customer Summary Dossier */}
            <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: "14px 16px", marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
                <div>
                  <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.9375rem" }}>{assignLeadM.name}</div>
                  <div className="mono" style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 2 }}>
                    📱 {assignLeadM.mobile} · 📍 {assignLeadM.city}
                  </div>
                </div>
                <span
                  className="badge b-blue"
                  style={{ fontSize: "0.6875rem", fontWeight: 800 }}
                >
                  {assignLeadM.stage}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 12px", fontSize: "0.75rem", borderTop: "1px solid #E2E8F0", paddingTop: 10 }}>
                <div>
                  <span style={{ color: "#64748B" }}>Company / Employer: </span>
                  <strong style={{ color: "#334155" }}>{assignLeadM.employer}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Monthly Salary: </span>
                  <strong style={{ color: "#059669" }}>{fmt(assignLeadM.salary)}/mo</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Currently Assigned To: </span>
                  <strong style={{ color: assignLeadM.telecallerName === "Unassigned" ? "#DC2626" : "#0d9488" }}>
                    {assignLeadM.telecallerName}
                  </strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Application ID: </span>
                  <strong className="mono" style={{ color: "#0F172A" }}>{assignLeadM.appNumber}</strong>
                </div>
              </div>
            </div>

            {/* Target Telecaller Selection */}
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#334155" }}>
                  Choose Caller to Assign <span style={{ color: "#EF4444" }}>*</span>
                </label>
                <span style={{ fontSize: "0.72rem", color: "#64748B" }}>
                  🟢 Online callers take calls immediately
                </span>
              </div>
              <select
                value={targetTelecallerId}
                onChange={(e) => setTargetTelecallerId(e.target.value)}
                className="select"
                style={{ width: "100%", padding: "9px 12px", borderRadius: 8, fontSize: "0.875rem", fontWeight: 600, background: "#fff", marginBottom: 10 }}
                required
              >
                <option value="">-- Select Caller --</option>
                <option value="unassigned">❌ Keep / Make Unassigned (In Awaiting)</option>
                {(trackingData?.telecallers || tcData?.roster || []).map((tc: any) => {
                  const idVal = String(tc.id || tc.dbId);
                  const rawStatus = (tc.currentStatus || tc.presenceStatus || (tc.isOnline ? "ONLINE" : tc.isIdle ? "IDLE" : "OFFLINE")).toUpperCase();
                  const isOnline = rawStatus === "ONLINE";
                  const isIdle = rawStatus === "IDLE";
                  const statusTag = isOnline ? "🟢 [ONLINE]" : isIdle ? "🟡 [IDLE]" : "🔴 [OFFLINE]";
                  const empIdStr = tc.empId || `EMP-TC0${idVal}`;
                  const currentLeadsCount = (tcData?.queue || []).filter(
                    (q: any) => String(q.telecallerId) === idVal
                  ).length;

                  return (
                    <option key={idVal} value={idVal}>
                      {statusTag} {tc.name} ({empIdStr}) — 📊 {currentLeadsCount} Leads Assigned
                    </option>
                  );
                })}
              </select>

              {/* Informational badge if offline caller is selected */}
              {(() => {
                if (!targetTelecallerId || targetTelecallerId === "unassigned") return null;
                const selectedTc = (trackingData?.telecallers || tcData?.roster || []).find((t: any) => String(t.id || t.dbId) === String(targetTelecallerId));
                const rawStatus = selectedTc ? (selectedTc.currentStatus || selectedTc.presenceStatus || (selectedTc.isOnline ? "ONLINE" : selectedTc.isIdle ? "IDLE" : "OFFLINE")).toUpperCase() : "OFFLINE";
                if (rawStatus === "OFFLINE") {
                  return (
                    <div style={{ padding: "8px 12px", background: "#FEF3C7", border: "1px solid #FCD34D", borderRadius: 8, color: "#92400E", fontSize: "0.78rem", fontWeight: 600, marginBottom: 10, display: "flex", alignItems: "center", gap: 6 }}>
                      <span>👤</span>
                      <span><strong>Admin Override:</strong> {selectedTc?.name || "This telecaller"} is currently <strong>OFFLINE</strong>. You can assign this lead now; it will appear in their roster immediately and be ready when they log in.</span>
                    </div>
                  );
                }
                return null;
              })()}

              {/* Visual Telecaller Workload Quick Selector Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
                {(trackingData?.telecallers || tcData?.roster || []).map((tc: any) => {
                  const idVal = String(tc.id || tc.dbId);
                  const isSelected = targetTelecallerId === idVal;
                  const rawStatus = (tc.currentStatus || tc.presenceStatus || (tc.isOnline ? "ONLINE" : tc.isIdle ? "IDLE" : "OFFLINE")).toUpperCase();
                  const isOnline = rawStatus === "ONLINE";
                  const isIdle = rawStatus === "IDLE";
                  const empIdStr = tc.empId || `EMP-TC0${idVal}`;
                  const currentLeadsCount = (tcData?.queue || []).filter(
                    (q: any) => String(q.telecallerId) === idVal
                  ).length;

                  return (
                    <div
                      key={idVal}
                      onClick={() => setTargetTelecallerId(idVal)}
                      style={{
                        background: isSelected ? "#f0fdfa" : isOnline ? "#F0FDF4" : "#F8FAFC",
                        border: isSelected ? "1.5px solid #042f2e" : isOnline ? "1px solid #86EFAC" : "1px solid #E2E8F0",
                        borderRadius: 8,
                        padding: "8px 10px",
                        cursor: "pointer",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        transition: "all 0.15s ease",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: "50%",
                            background: isOnline ? "#ECFDF5" : isIdle ? "#FFFBEB" : "#F1F5F9",
                            color: isOnline ? "#059669" : isIdle ? "#B45309" : "#64748B",
                            border: `1px solid ${isOnline ? "#A7F3D0" : isIdle ? "#FDE68A" : "#CBD5E1"}`,
                            fontSize: "0.68rem",
                            fontWeight: 800,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {tc.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: "0.8125rem", color: isSelected ? "#042f2e" : "#0F172A" }}>
                            {tc.name}
                          </div>
                          <div className="mono" style={{ fontSize: "0.6875rem", color: "#64748B" }}>
                            {empIdStr}
                          </div>
                        </div>
                      </div>

                      <div style={{ textAlign: "right" }}>
                        <span
                          className="badge"
                          style={{
                            fontSize: "0.6875rem",
                            fontWeight: 800,
                            background: currentLeadsCount > 10 ? "#FEF3C7" : "#F5D0FE",
                            color: currentLeadsCount > 10 ? "#B45309" : "#0d9488",
                            padding: "2px 6px",
                            borderRadius: 4,
                          }}
                        >
                          {currentLeadsCount} Leads
                        </span>
                        <div style={{ fontSize: "0.625rem", color: isOnline ? "#059669" : isIdle ? "#D97706" : "#EF4444", fontWeight: 700, marginTop: 2 }}>
                          {isOnline ? "● ONLINE" : isIdle ? "● IDLE" : "● OFFLINE"}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Assignment Note */}
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                Note / Remarks (Optional)
              </label>
              <textarea
                value={assignNotes}
                onChange={(e) => setAssignNotes(e.target.value)}
                placeholder="e.g. Assigned for urgent calling..."
                rows={2}
                className="input"
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            {/* Modal Actions */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-md"
                onClick={() => setAssignLeadM(null)}
                style={{ cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-md"
                disabled={assignSubmitting || targetTelecallerId === ""}
                style={{ fontWeight: 800, cursor: "pointer" }}
              >
                {assignSubmitting ? "Assigning..." : "Assign Lead"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reject Telecaller Lead Modal */}
      {rejectLeadM && (
        <Modal
          title={`Reject Lead — ${rejectLeadM.leadNumber}`}
          onClose={() => setRejectLeadM(null)}
          maxWidth={480}
        >
          <form onSubmit={handleRejectLeadSubmit}>
            <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 10, padding: "12px 14px", marginBottom: 16, color: "#991B1B", fontSize: "0.8125rem" }}>
              Are you sure you want to reject <strong>{rejectLeadM.name}</strong> ({rejectLeadM.mobile})? This will mark the lead as <strong>REJECTED</strong>.
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Why are you rejecting this lead?
              </label>
              <select
                value={rejectReason}
                onChange={e => setRejectReason(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", marginBottom: 8 }}
              >
                <option value="Documents / profile rejected by admin">Documents / profile rejected by admin</option>
                <option value="Low CIBIL score / past default">Low CIBIL score / past default</option>
                <option value="Low salary / income not enough">Low salary / income not enough</option>
                <option value="Call not received / customer not interested">Call not received / customer not interested</option>
                <option value="Fake or missing documents">Fake or missing documents</option>
              </select>
              <textarea
                value={rejectReason}
                onChange={e => setRejectReason(e.target.value)}
                placeholder="Write rejection reason here..."
                rows={2}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="btn btn-secondary btn-md" onClick={() => setRejectLeadM(null)} style={{ cursor: "pointer" }}>
                Cancel
              </button>
              <button type="submit" className="btn btn-danger btn-md" disabled={rejectSubmitting} style={{ fontWeight: 800, cursor: "pointer" }}>
                {rejectSubmitting ? "Rejecting..." : "Reject Lead"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Telecaller Call Disposition Modal */}
      {tcDispositionM && (
        <Modal
          title={`Log Customer Call — ${tcDispositionM.leadNumber}`}
          onClose={() => setTcDispositionM(null)}
          maxWidth={520}
        >
          <form onSubmit={handleTcDispositionSubmit}>
            <div style={{ background: "#EFF6FF", border: "1px solid #BFDBFE", borderRadius: 10, padding: "14px 16px", marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                <div>
                  <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.95rem" }}>{tcDispositionM.name}</div>
                  <div className="mono" style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 2 }}>
                    📱 {tcDispositionM.mobile} • 📍 {tcDispositionM.city || "N/A"}
                  </div>
                </div>
                <span className="badge b-blue" style={{ fontSize: "0.6875rem", fontWeight: 800 }}>
                  {tcDispositionM.stage}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 12px", fontSize: "0.75rem", borderTop: "1px solid #BFDBFE", paddingTop: 8, marginTop: 4 }}>
                <div>
                  <span style={{ color: "#64748B" }}>Employer: </span>
                  <strong style={{ color: "#0F172A" }}>{tcDispositionM.employer || "—"}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Monthly Salary: </span>
                  <strong style={{ color: "#059669" }}>{fmt(tcDispositionM.salary)}/mo</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Assigned To: </span>
                  <strong style={{ color: "#0284C7" }}>{tcDispositionM.telecallerName || "Unassigned"}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Lead ID: </span>
                  <strong className="mono" style={{ color: "#0284C7" }}>{tcDispositionM.leadNumber}</strong>
                </div>
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                Call Outcome / Disposition <span style={{ color: "#EF4444" }}>*</span>
              </label>
              <select
                required
                value={tcSelectedDisposition}
                onChange={e => setTcSelectedDisposition(e.target.value)}
                style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", fontWeight: 700, color: "#0F172A" }}
              >
                <option value="CONNECTED">📞 Connected & Pitch In Progress</option>
                <option value="INTERESTED">✨ Customer Interested / Applying</option>
                <option value="FOLLOW_UP">⏰ Follow-Up Required / Callback Scheduled</option>
                <option value="DOCUMENTS_PENDING">📄 Documents Pending (Awaiting KYC / Salary Slip)</option>
                <option value="SENT_TO_CREDIT">🛡️ Qualified & Ready for Credit Underwriting (Docs & Income)</option>
                <option value="RINGING">📳 Phone Ringing / No Answer</option>
                <option value="BUSY">📵 Line Busy / Call Disconnected</option>
                <option value="NOT_INTERESTED">❌ Not Interested / Loan Not Needed</option>
                <option value="WRONG_NUMBER">🚫 Wrong Number / Invalid Contact</option>
              </select>
            </div>

            {(tcSelectedDisposition === "FOLLOW_UP" || tcSelectedDisposition === "RINGING" || tcSelectedDisposition === "BUSY") && (
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                  Next Scheduled Callback Date & Time
                </label>
                <input
                  type="datetime-local"
                  value={tcNextCallDate}
                  onChange={e => setTcNextCallDate(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem" }}
                />
              </div>
            )}

            <div style={{ marginBottom: 18 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Call Discussion Notes / Remarks <span style={{ color: "#EF4444" }}>*</span>
              </label>
              <textarea
                required
                rows={3}
                value={tcDispositionRemarks}
                onChange={e => setTcDispositionRemarks(e.target.value)}
                placeholder="e.g. Spoke with applicant. Needs loan for personal emergency. Salary slip requested."
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-md"
                onClick={() => setTcDispositionM(null)}
                style={{ cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-md"
                disabled={tcDispositionSubmitting}
                style={{ fontWeight: 800, cursor: "pointer", background: "#0284C7", borderColor: "#0284C7" }}
              >
                {tcDispositionSubmitting ? "Saving..." : "Save Call Disposition"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Move to FCU Modal */}
      {tcMoveToFcuM && (
        <Modal
          title={`Transfer to Credit Underwriting — ${tcMoveToFcuM.leadNumber}`}
          onClose={() => setTcMoveToFcuM(null)}
          maxWidth={500}
        >
          <form onSubmit={handleTcMoveToFcuSubmit}>
            <div style={{ background: "#ECFDF5", border: "1px solid #A7F3D0", borderRadius: 10, padding: "14px 16px", marginBottom: 16 }}>
              <div style={{ fontWeight: 800, color: "#065F46", fontSize: "0.95rem" }}>{tcMoveToFcuM.name}</div>
              <div className="mono" style={{ fontSize: "0.75rem", color: "#047857", marginTop: 2 }}>
                📱 {tcMoveToFcuM.mobile} • Salary: {fmt(tcMoveToFcuM.salary)}/mo
              </div>
              <div style={{ fontSize: "0.8125rem", color: "#334155", marginTop: 8 }}>
                This lead will be promoted from Telecaller to <strong>SENT_TO_CREDIT</strong> and queued for Credit Underwriting &amp; Document Verification.
              </div>
            </div>

            <div style={{ marginBottom: 18 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Qualification Notes for Credit Underwriter
              </label>
              <textarea
                rows={3}
                value={tcFcuRemarks}
                onChange={e => setTcFcuRemarks(e.target.value)}
                placeholder="Notes for Credit Underwriter..."
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-md"
                onClick={() => setTcMoveToFcuM(null)}
                style={{ cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-md"
                disabled={tcFcuSubmitting}
                style={{ fontWeight: 800, cursor: "pointer", background: "#059669", borderColor: "#059669" }}
              >
                {tcFcuSubmitting ? "Transferring..." : "🏦 Confirm Transfer to Credit"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Manual Assign Credit Case Modal */}
      {assignFcuM && (
        <Modal
          title={`Assign Credit Underwriter — ${assignFcuM.appNumber}`}
          onClose={() => setAssignFcuM(null)}
          maxWidth={520}
        >
          <form onSubmit={handleAssignFcuSubmit}>
            {/* Customer Dossier Preview */}
            <div style={{ background: "#f0fdfa", border: "1px solid #99f6e4", borderRadius: 10, padding: "14px 16px", marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
                <div>
                  <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.9375rem" }}>{assignFcuM.name}</div>
                  <div className="mono" style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 2 }}>
                    📱 {assignFcuM.mobile} · 📍 {assignFcuM.city || "—"}
                  </div>
                </div>
                <span
                  style={{
                    fontSize: "0.6875rem",
                    fontWeight: 800,
                    padding: "3px 8px",
                    borderRadius: 6,
                    background: "#EDE9FE",
                    color: "#7C3AED",
                    border: "1px solid #99f6e4"
                  }}
                >
                  {assignFcuM.stage}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 12px", fontSize: "0.75rem", borderTop: "1px solid #99f6e4", paddingTop: 10 }}>
                <div>
                  <span style={{ color: "#64748B" }}>Employer / Job: </span>
                  <strong style={{ color: "#0F172A" }}>{assignFcuM.employer || "—"}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Monthly Salary: </span>
                  <strong style={{ color: "#059669" }}>{fmt(assignFcuM.salary)}/mo</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Currently Assigned: </span>
                  <strong style={{ color: "#7C3AED" }}>
                    {assignFcuM.officerName || "Unassigned"}
                  </strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>KYC Status: </span>
                  <strong style={{ color: assignFcuM.panVerified && assignFcuM.aadhaarVerified ? "#059669" : "#DC2626" }}>
                    PAN {assignFcuM.panVerified ? "✓" : "✗"} · Aadhaar {assignFcuM.aadhaarVerified ? "✓" : "✗"}
                  </strong>
                </div>
              </div>
            </div>

            {/* Target FCU Officer Selection */}
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#334155" }}>
                  Choose Credit Underwriter <span style={{ color: "#EF4444" }}>*</span>
                </label>
                <span style={{ fontSize: "0.72rem", color: "#64748B" }}>
                  Shows active cases assigned to each officer
                </span>
              </div>
              <select
                value={targetFcuOfficerId}
                onChange={(e) => setTargetFcuOfficerId(e.target.value)}
                className="select"
                style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.875rem", fontWeight: 600, background: "#fff", marginBottom: 10 }}
                required
              >
                <option value="">-- Select Credit Underwriter --</option>
                <option value="unassigned">❌ Remove Officer (Make Unassigned)</option>
                {(fcuData?.roster || []).map((off: any) => {
                  const idVal = String(off.dbId || off.id);
                  const rawStatus = (off.currentStatus || off.presenceStatus || (off.isOnline ? "ONLINE" : off.isIdle ? "IDLE" : "OFFLINE")).toUpperCase();
                  const statusTag = rawStatus === "ONLINE" ? "🟢 [ONLINE]" : rawStatus === "IDLE" ? "🟡 [IDLE]" : "🔴 [OFFLINE]";
                  const currentCasesCount = (fcuData?.queue || []).filter(
                    (q: any) => String(q.officerId) === String(off.dbId || off.id) || (q.reviewedBy && (q.reviewedBy === off.name || String(q.reviewedBy) === String(off.dbId || off.id))) || (q.officerName && q.officerName.toLowerCase() === off.name.toLowerCase())
                  ).length;

                  return (
                    <option key={idVal} value={idVal}>
                      {statusTag} 👤 {off.name} ({off.id}) — 📊 {currentCasesCount} Cases Assigned
                    </option>
                  );
                })}
              </select>

              {/* Informational badge if offline officer is selected */}
              {(() => {
                if (!targetFcuOfficerId || targetFcuOfficerId === "unassigned") return null;
                const selectedOff = (fcuData?.roster || []).find((c: any) => String(c.dbId || c.id) === String(targetFcuOfficerId));
                const rawStatus = selectedOff ? (selectedOff.currentStatus || selectedOff.presenceStatus || (selectedOff.isOnline ? "ONLINE" : selectedOff.isIdle ? "IDLE" : "OFFLINE")).toUpperCase() : "OFFLINE";
                if (rawStatus === "OFFLINE") {
                  return (
                    <div style={{ padding: "8px 12px", background: "#FEF3C7", border: "1px solid #FCD34D", borderRadius: 8, color: "#92400E", fontSize: "0.78rem", fontWeight: 600, marginBottom: 10, display: "flex", alignItems: "center", gap: 6 }}>
                      <span>👤</span>
                      <span><strong>Admin Override:</strong> {selectedOff?.name || "This officer"} is currently <strong>OFFLINE</strong>. As Master Admin, you can manually assign/reassign cases to any officer directly. It will appear on their queue immediately.</span>
                    </div>
                  );
                }
                return null;
              })()}

              {/* Visual Officer Workload Quick Selector Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
                {(fcuData?.roster || []).map((off: any) => {
                  const idVal = String(off.dbId || off.id);
                  const isSelected = targetFcuOfficerId === idVal;
                  const rawStatus = (off.currentStatus || off.presenceStatus || (off.isOnline ? "ONLINE" : off.isIdle ? "IDLE" : "OFFLINE")).toUpperCase();
                  const isOnline = rawStatus === "ONLINE";
                  const isIdle = rawStatus === "IDLE";
                  const currentCasesCount = (fcuData?.queue || []).filter(
                    (q: any) => String(q.officerId) === String(off.dbId || off.id) || (q.reviewedBy && (q.reviewedBy === off.name || String(q.reviewedBy) === String(off.dbId || off.id))) || (q.officerName && q.officerName.toLowerCase() === off.name.toLowerCase())
                  ).length;

                  return (
                    <div
                      key={idVal}
                      onClick={() => setTargetFcuOfficerId(idVal)}
                      style={{
                        background: isSelected ? "#f0fdfa" : isOnline ? "#F0FDF4" : "#F8FAFC",
                        border: isSelected ? "1.5px solid #7C3AED" : isOnline ? "1px solid #86EFAC" : "1px solid #E2E8F0",
                        borderRadius: 8,
                        padding: "8px 10px",
                        cursor: "pointer",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        transition: "all 0.15s ease",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: "50%",
                            background: isOnline ? "#ECFDF5" : isIdle ? "#FFFBEB" : "#F1F5F9",
                            color: isOnline ? "#059669" : isIdle ? "#B45309" : "#64748B",
                            border: `1px solid ${isOnline ? "#A7F3D0" : isIdle ? "#FDE68A" : "#CBD5E1"}`,
                            fontSize: "0.68rem",
                            fontWeight: 800,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {off.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: "0.8125rem", color: isSelected ? "#7C3AED" : "#0F172A" }}>
                            {off.name}
                          </div>
                          <div className="mono" style={{ fontSize: "0.6875rem", color: "#64748B" }}>
                            {off.id}
                          </div>
                        </div>
                      </div>

                      <div style={{ textAlign: "right" }}>
                        <span
                          className="badge"
                          style={{
                            fontSize: "0.6875rem",
                            fontWeight: 800,
                            background: currentCasesCount > 10 ? "#FEF3C7" : isOnline ? "#DCFCE7" : "#F5D0FE",
                            color: currentCasesCount > 10 ? "#B45309" : isOnline ? "#166534" : "#7C3AED",
                            padding: "2px 6px",
                            borderRadius: 4,
                          }}
                        >
                          {currentCasesCount} Cases
                        </span>
                        <div style={{ fontSize: "0.625rem", color: isOnline ? "#059669" : isIdle ? "#D97706" : "#EF4444", fontWeight: 700, marginTop: 2 }}>
                          {isOnline ? "● ONLINE" : isIdle ? "● IDLE" : "● OFFLINE"}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Assignment Note */}
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                Note / Remarks (Optional)
              </label>
              <textarea
                value={assignFcuNotes}
                onChange={(e) => setAssignFcuNotes(e.target.value)}
                placeholder="e.g. Expedited document audit..."
                rows={2}
                className="input"
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            {/* Modal Actions */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-md"
                onClick={() => setAssignFcuM(null)}
                style={{ cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-md"
                disabled={assignFcuSubmitting || targetFcuOfficerId === ""}
                style={{ fontWeight: 800, cursor: "pointer", background: "#7C3AED", borderColor: "#7C3AED" }}
              >
                {assignFcuSubmitting ? "Assigning..." : "Assign Credit Case"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Approve FCU Case Modal */}
      {approveFcuCaseM && (
        <Modal
          title={`Approve Document Verification — ${approveFcuCaseM.appNumber}`}
          onClose={() => setApproveFcuCaseM(null)}
          maxWidth={480}
        >
          <form onSubmit={handleApproveFcuSubmit}>
            <div style={{ background: "#ECFDF5", border: "1px solid #A7F3D0", borderRadius: 10, padding: "14px 16px", marginBottom: 16 }}>
              <div style={{ fontWeight: 800, color: "#065F46", fontSize: "0.9375rem", marginBottom: 4 }}>
                Confirm Credit Clearance &amp; Forward to Sanction Team
              </div>
              <div style={{ fontSize: "0.8125rem", color: "#047857" }}>
                You are approving all document checks for <strong>{approveFcuCaseM.name}</strong> ({approveFcuCaseM.mobile}). This will mark the application as <strong>SENT_TO_SANCTION</strong> and immediately forward it to the Sanction Team queue.
              </div>
            </div>

            <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 8, padding: "12px 14px", marginBottom: 16, fontSize: "0.78rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <div><span style={{ color: "#64748B" }}>Applicant:</span> <strong>{approveFcuCaseM.name}</strong></div>
                <div><span style={{ color: "#64748B" }}>City:</span> <strong>{approveFcuCaseM.city || "—"}</strong></div>
                <div><span style={{ color: "#64748B" }}>Employer:</span> <strong>{approveFcuCaseM.employer || "—"}</strong></div>
                <div><span style={{ color: "#64748B" }}>Salary:</span> <strong style={{ color: "#059669" }}>{fmt(approveFcuCaseM.salary)}/mo</strong></div>
                <div><span style={{ color: "#64748B" }}>PAN Status:</span> <strong style={{ color: approveFcuCaseM.panVerified ? "#059669" : "#DC2626" }}>{approveFcuCaseM.panVerified ? "Verified ✓" : "Pending"}</strong></div>
                <div><span style={{ color: "#64748B" }}>Aadhaar Status:</span> <strong style={{ color: approveFcuCaseM.aadhaarVerified ? "#059669" : "#DC2626" }}>{approveFcuCaseM.aadhaarVerified ? "Verified ✓" : "Pending"}</strong></div>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="btn btn-secondary btn-md" onClick={() => setApproveFcuCaseM(null)} style={{ cursor: "pointer" }}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-md" disabled={approveFcuSubmitting} style={{ fontWeight: 800, cursor: "pointer", background: "#059669", borderColor: "#059669" }}>
                {approveFcuSubmitting ? "Approving..." : "✅ Approve & Forward to Sanction Team"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Hold FCU Case Modal */}
      {holdFcuCaseM && (
        <Modal
          title={`Place on Sanction Hold — ${holdFcuCaseM.appNumber}`}
          onClose={() => setHoldFcuCaseM(null)}
          maxWidth={480}
        >
          <form onSubmit={handleHoldFcuSubmit}>
            <div style={{ background: "#FEF3C7", border: "1px solid #FDE68A", borderRadius: 10, padding: "12px 14px", marginBottom: 16, color: "#92400E", fontSize: "0.8125rem" }}>
              Placing this case on <strong>SANCTION_HOLD</strong> will notify the customer/telecaller to provide missing clarification documents.
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Reason for Sanction Hold
              </label>
              <select
                value={holdFcuReason}
                onChange={e => setHoldFcuReason(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", marginBottom: 8 }}
              >
                <option value="Additional KYC / Bank Statement verification required">Additional KYC / Bank Statement verification required</option>
                <option value="Salary slip unreadable or missing seal">Salary slip unreadable or missing seal</option>
                <option value="PAN / Aadhaar name mismatch document needed">PAN / Aadhaar name mismatch document needed</option>
                <option value="Employer / HR email confirmation pending">Employer / HR email confirmation pending</option>
                <option value="Customer not reachable for verification call">Customer not reachable for verification call</option>
              </select>
              <textarea
                value={holdFcuReason}
                onChange={e => setHoldFcuReason(e.target.value)}
                placeholder="Detailed remarks for the hold..."
                rows={2}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="btn btn-secondary btn-md" onClick={() => setHoldFcuCaseM(null)} style={{ cursor: "pointer" }}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-md" disabled={holdFcuSubmitting} style={{ fontWeight: 800, cursor: "pointer", background: "#D97706", borderColor: "#D97706" }}>
                {holdFcuSubmitting ? "Placing on Hold..." : "⏸️ Confirm Hold"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Dedicated Credit Verification Dossier Modal */}
      {fcuDossierM && (
        <Modal
          title={`Credit Verification Dossier — ${fcuDossierM.leadNumber || fcuDossierM.appNumber}`}
          onClose={() => setFcuDossierM(null)}
          maxWidth={640}
        >
          <div>
            {/* Top Customer Header */}
            <div style={{ background: "#f0fdfa", border: "1px solid #99f6e4", borderRadius: 10, padding: "14px 16px", marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "1.05rem" }}>{fcuDossierM.name}</div>
                <div className="mono" style={{ fontSize: "0.78rem", color: "#64748B", marginTop: 2 }}>
                  📱 {fcuDossierM.mobile} · 📍 {fcuDossierM.city || "—"} · Lead ID: <span style={{ color: "#7C3AED", fontWeight: 700 }}>{fcuDossierM.leadNumber || fcuDossierM.appNumber}</span>
                </div>
              </div>
              <span
                style={{
                  fontSize: "0.75rem",
                  fontWeight: 800,
                  padding: "4px 10px",
                  borderRadius: 6,
                  background: "#EDE9FE",
                  color: "#7C3AED",
                  border: "1px solid #99f6e4"
                }}
              >
                {fcuDossierM.stage}
              </span>
            </div>

            {/* Verification Checklist Matrix */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
              {/* PAN Card Verification Card */}
              <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 8, padding: "12px 14px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <span style={{ fontWeight: 800, fontSize: "0.8125rem", color: "#0F172A" }}>💳 PAN Card Check</span>
                  <span style={{ fontSize: "0.6875rem", fontWeight: 800, padding: "2px 6px", borderRadius: 4, background: fcuDossierM.panVerified ? "#ECFDF5" : "#FEF2F2", color: fcuDossierM.panVerified ? "#059669" : "#DC2626", border: `1px solid ${fcuDossierM.panVerified ? "#A7F3D0" : "#FECACA"}` }}>
                    {fcuDossierM.panVerified ? "VERIFIED ✓" : "PENDING ⏳"}
                  </span>
                </div>
                <div className="mono" style={{ fontSize: "0.78rem", color: "#334155" }}>
                  PAN: {fcuDossierM.pan || "—"}
                </div>
              </div>

              {/* Aadhaar Card Verification Card */}
              <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 8, padding: "12px 14px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <span style={{ fontWeight: 800, fontSize: "0.8125rem", color: "#0F172A" }}>🆔 Aadhaar Check</span>
                  <span style={{ fontSize: "0.6875rem", fontWeight: 800, padding: "2px 6px", borderRadius: 4, background: fcuDossierM.aadhaarVerified ? "#ECFDF5" : "#FEF2F2", color: fcuDossierM.aadhaarVerified ? "#059669" : "#DC2626", border: `1px solid ${fcuDossierM.aadhaarVerified ? "#A7F3D0" : "#FECACA"}` }}>
                    {fcuDossierM.aadhaarVerified ? "VERIFIED ✓" : "PENDING ⏳"}
                  </span>
                </div>
                <div className="mono" style={{ fontSize: "0.78rem", color: "#334155" }}>
                  UIDAI: {fcuDossierM.aadhaar ? `XXXX-XXXX-${String(fcuDossierM.aadhaar).slice(-4)}` : "Verified"}
                </div>
              </div>

              {/* Employment & Salary Card */}
              <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 8, padding: "12px 14px" }}>
                <div style={{ fontWeight: 800, fontSize: "0.8125rem", color: "#0F172A", marginBottom: 6 }}>
                  🏢 Employment &amp; Income
                </div>
                <div style={{ fontSize: "0.78rem", color: "#334155" }}>
                  <strong>Employer:</strong> {fcuDossierM.employer || "—"}
                </div>
                <div className="mono" style={{ fontSize: "0.78rem", color: "#059669", fontWeight: 700, marginTop: 2 }}>
                  Salary: {fmt(fcuDossierM.salary)}/mo
                </div>
              </div>

              {/* Field Verification & Allocation Card */}
              <div style={{ background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 8, padding: "12px 14px" }}>
                <div style={{ fontWeight: 800, fontSize: "0.8125rem", color: "#0F172A", marginBottom: 6 }}>
                  🗺️ Field &amp; Officer Allocation
                </div>
                <div style={{ fontSize: "0.78rem", color: "#334155" }}>
                  <strong>Field Visit:</strong> {fcuDossierM.fieldStatus}
                </div>
                <div style={{ fontSize: "0.78rem", color: "#7C3AED", fontWeight: 700, marginTop: 2 }}>
                  Officer: 👤 {fcuDossierM.officerName}
                </div>
              </div>
            </div>

            {/* Action Buttons in Modal */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #E2E8F0", paddingTop: 14, flexWrap: "wrap", gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  const m = fcuDossierM;
                  setFcuDossierM(null);
                  navigate(`/customers?search=${m.mobile}&from=credit`);
                }}
              >
                👁️ Full Customer Profile
              </button>

              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ color: "#7C3AED", background: "#f0fdfa", border: "1px solid #99f6e4" }}
                  onClick={() => {
                    const m = fcuDossierM;
                    setFcuDossierM(null);
                    setAssignFcuM(m);
                    setTargetFcuOfficerId(m.reviewedBy ? String(m.reviewedBy) : "unassigned");
                    setAssignFcuNotes("");
                  }}
                >
                  👤 Assign
                </button>
                <button
                  type="button"
                  className="btn btn-warning-soft btn-sm"
                  style={{ color: "#D97706", background: "#FEF3C7", border: "1px solid #FDE68A" }}
                  onClick={() => {
                    const m = fcuDossierM;
                    setFcuDossierM(null);
                    setHoldFcuCaseM(m);
                    setHoldFcuReason("Additional KYC / Bank Statement verification required");
                  }}
                >
                  ⏸️ Hold
                </button>
                <button
                  type="button"
                  className="btn btn-danger-soft btn-sm"
                  onClick={() => {
                    const m = fcuDossierM;
                    setFcuDossierM(null);
                    setRejectFcuCaseM(m);
                    setRejectFcuReason("Fraud / Document verification failed");
                  }}
                >
                  ✕ Reject
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ background: "#059669", borderColor: "#059669" }}
                  onClick={() => {
                    const m = fcuDossierM;
                    setFcuDossierM(null);
                    setApproveFcuCaseM(m);
                  }}
                >
                  ✅ Approve &amp; Forward
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Manual Assign Field Report Modal */}
      {assignFieldM && (
        <Modal
          title={`Assign Field Visit — ${assignFieldM.reportId}`}
          onClose={() => setAssignFieldM(null)}
          maxWidth={520}
        >
          <form onSubmit={handleAssignFieldSubmit}>
            {/* Customer Dossier Preview */}
            <div style={{ background: "#ECFDF5", border: "1px solid #A7F3D0", borderRadius: 10, padding: "14px 16px", marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
                <div>
                  <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.9375rem" }}>{assignFieldM.name}</div>
                  <div className="mono" style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 2 }}>
                    📱 {assignFieldM.mobile} · 📍 {assignFieldM.city}
                  </div>
                </div>
                <span
                  className="badge b-green"
                  style={{ fontSize: "0.6875rem", fontWeight: 800, background: "#D1FAE5", color: "#059669" }}
                >
                  {assignFieldM.outcome}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 12px", fontSize: "0.75rem", borderTop: "1px solid #A7F3D0", paddingTop: 10 }}>
                <div style={{ gridColumn: "1 / -1" }}>
                  <span style={{ color: "#64748B" }}>Address: </span>
                  <strong style={{ color: "#1E293B" }}>📍 {assignFieldM.address}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Currently Assigned To: </span>
                  <strong style={{ color: "#059669" }}>
                    {assignFieldM.agentName}
                  </strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Visit ID: </span>
                  <strong className="mono" style={{ color: "#059669" }}>{assignFieldM.reportId}</strong>
                </div>
              </div>
            </div>

            {/* Target Field Executive Selection */}
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#334155" }}>
                  Choose Staff for Field Visit <span style={{ color: "#EF4444" }}>*</span>
                </label>
                <span style={{ fontSize: "0.72rem", color: "#64748B" }}>
                  Shows active visits assigned to each staff
                </span>
              </div>
              <select
                value={targetFieldAgentId}
                onChange={(e) => setTargetFieldAgentId(e.target.value)}
                className="select"
                style={{ width: "100%", padding: "9px 12px", borderRadius: 8, fontSize: "0.875rem", fontWeight: 600, background: "#fff", marginBottom: 10 }}
                required
              >
                <option value="">-- Select Staff --</option>
                <option value="unassigned">❌ Remove Staff (Make Unassigned)</option>
                {(fieldData?.roster || []).map((ag: any) => {
                  const idVal = String(ag.dbId || ag.id);
                  const currentReportsCount = (fieldData?.queue || []).filter(
                    (q: any) => String(q.agentId) === String(ag.dbId)
                  ).length;

                  return (
                    <option key={idVal} value={idVal}>
                      👤 {ag.name} ({ag.id}) — 📊 {currentReportsCount} Reports Assigned · [{ag.status}]
                    </option>
                  );
                })}
              </select>

              {/* Visual Field Workload Quick Selector Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
                {(fieldData?.roster || []).map((ag: any) => {
                  const idVal = String(ag.dbId || ag.id);
                  const isSelected = targetFieldAgentId === idVal;
                  const currentReportsCount = (fieldData?.queue || []).filter(
                    (q: any) => String(q.agentId) === String(ag.dbId)
                  ).length;

                  return (
                    <div
                      key={idVal}
                      onClick={() => setTargetFieldAgentId(idVal)}
                      style={{
                        background: isSelected ? "#ECFDF5" : "#F8FAFC",
                        border: isSelected ? "1.5px solid #059669" : "1px solid #E2E8F0",
                        borderRadius: 8,
                        padding: "8px 10px",
                        cursor: "pointer",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        transition: "all 0.15s ease",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: "50%",
                            background: "#D1FAE5",
                            color: "#059669",
                            border: "1px solid #A7F3D0",
                            fontSize: "0.68rem",
                            fontWeight: 800,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {ag.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: "0.8125rem", color: isSelected ? "#059669" : "#0F172A" }}>
                            {ag.name}
                          </div>
                          <div className="mono" style={{ fontSize: "0.6875rem", color: "#64748B" }}>
                            {ag.id}
                          </div>
                        </div>
                      </div>

                      <div style={{ textAlign: "right" }}>
                        <span
                          className="badge"
                          style={{
                            fontSize: "0.6875rem",
                            fontWeight: 800,
                            background: currentReportsCount > 10 ? "#FEF3C7" : "#D1FAE5",
                            color: currentReportsCount > 10 ? "#B45309" : "#059669",
                            padding: "2px 6px",
                            borderRadius: 4,
                          }}
                        >
                          {currentReportsCount} Reports
                        </span>
                        <div style={{ fontSize: "0.625rem", color: ag.status === "Active" ? "#059669" : "#94A3B8", fontWeight: 700, marginTop: 2 }}>
                          ● {ag.status}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Assignment Note */}
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                Note / Remarks (Optional)
              </label>
              <textarea
                value={assignFieldNotes}
                onChange={(e) => setAssignFieldNotes(e.target.value)}
                placeholder="e.g. Urgent home visit..."
                rows={2}
                className="input"
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            {/* Modal Actions */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-md"
                onClick={() => setAssignFieldM(null)}
                style={{ cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-md"
                disabled={assignFieldSubmitting || targetFieldAgentId === ""}
                style={{ fontWeight: 800, cursor: "pointer", background: "#059669", borderColor: "#059669" }}
              >
                {assignFieldSubmitting ? "Assigning..." : "Assign Field Visit"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Manual Assign Credit Case Modal */}
      {assignCreditM && (
        <Modal
          title={`Assign Loan Approver — ${assignCreditM.appNumber}`}
          onClose={() => setAssignCreditM(null)}
          maxWidth={520}
        >
          <form onSubmit={handleAssignCreditSubmit}>
            {/* Customer Dossier Preview */}
            <div style={{ background: "#f0fdfa", border: "1px solid #99f6e4", borderRadius: 10, padding: "14px 16px", marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
                <div>
                  <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.9375rem" }}>{assignCreditM.name}</div>
                  <div className="mono" style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 2 }}>
                    📱 {assignCreditM.mobile} · 📍 {assignCreditM.city}
                  </div>
                </div>
                <span
                  className="badge b-blue"
                  style={{ fontSize: "0.6875rem", fontWeight: 800 }}
                >
                  {assignCreditM.stage}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 12px", fontSize: "0.75rem", borderTop: "1px solid #99f6e4", paddingTop: 10 }}>
                <div>
                  <span style={{ color: "#64748B" }}>Loan Amount: </span>
                  <strong style={{ color: "#0F172A" }}>{fmt(assignCreditM.loanAmount)}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Monthly Salary: </span>
                  <strong style={{ color: "#059669" }}>{fmt(assignCreditM.salary)}/mo</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Currently Assigned To: </span>
                  <strong style={{ color: "#0d9488" }}>
                    {assignCreditM.creditManagerName}
                  </strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Lead ID: </span>
                  <strong className="mono" style={{ color: "#0d9488" }}>{assignCreditM.leadNumber || assignCreditM.appNumber}</strong>
                </div>
              </div>
            </div>

            {/* Target Underwriter Selection */}
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <label style={{ fontSize: "0.78rem", fontWeight: 700, color: "#334155" }}>
                  Choose Loan Approver <span style={{ color: "#EF4444" }}>*</span>
                </label>
                <span style={{ fontSize: "0.72rem", color: "#64748B" }}>
                  Shows active cases assigned to each approver
                </span>
              </div>
              <select
                value={targetCreditManagerId}
                onChange={(e) => setTargetCreditManagerId(e.target.value)}
                className="select"
                style={{ width: "100%", padding: "9px 12px", borderRadius: 8, fontSize: "0.875rem", fontWeight: 600, background: "#fff", marginBottom: 10 }}
                required
              >
                <option value="">-- Select Approver --</option>
                <option value="unassigned">❌ Remove Approver (Make Unassigned)</option>
                {(assignCreditM.branchId
                  ? (creditData?.roster || []).filter((cm: any) => Number(cm.branchId) === Number(assignCreditM.branchId))
                  : (creditData?.roster || [])
                ).map((cm: any) => {
                  const idVal = String(cm.dbId || cm.id);
                  const rawStatus = (cm.currentStatus || cm.presenceStatus || (cm.isOnline ? "ONLINE" : cm.isIdle ? "IDLE" : "OFFLINE")).toUpperCase();
                  const statusTag = rawStatus === "ONLINE" ? "🟢 [ONLINE]" : rawStatus === "IDLE" ? "🟡 [IDLE]" : "🔴 [OFFLINE]";
                  const currentCasesCount = (creditData?.queue || []).filter(
                    (q: any) => String(q.creditManagerId) === String(cm.dbId)
                  ).length;

                  return (
                    <option key={idVal} value={idVal}>
                      {statusTag} 👤 {cm.name} ({cm.id}) — 📊 {currentCasesCount} Cases Assigned
                    </option>
                  );
                })}
              </select>

              {/* Informational badge if offline underwriter is selected */}
              {(() => {
                if (!targetCreditManagerId || targetCreditManagerId === "unassigned") return null;
                const selectedCm = (creditData?.roster || []).find((c: any) => String(c.dbId || c.id) === String(targetCreditManagerId));
                const rawStatus = selectedCm ? (selectedCm.currentStatus || selectedCm.presenceStatus || (selectedCm.isOnline ? "ONLINE" : selectedCm.isIdle ? "IDLE" : "OFFLINE")).toUpperCase() : "OFFLINE";
                if (rawStatus === "OFFLINE") {
                  return (
                    <div style={{ padding: "8px 12px", background: "#FEF3C7", border: "1px solid #FCD34D", borderRadius: 8, color: "#92400E", fontSize: "0.78rem", fontWeight: 600, marginBottom: 10, display: "flex", alignItems: "center", gap: 6 }}>
                      <span>👤</span>
                      <span><strong>Admin Override:</strong> {selectedCm?.name || "This underwriter"} is currently <strong>OFFLINE</strong>. As Master Admin, you can manually assign/reassign cases to any underwriter directly. It will appear on their workbench immediately.</span>
                    </div>
                  );
                }
                return null;
              })()}

              {/* Visual Underwriter Workload Quick Selector Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
                {(assignCreditM.branchId
                  ? (creditData?.roster || []).filter((cm: any) => Number(cm.branchId) === Number(assignCreditM.branchId))
                  : (creditData?.roster || [])
                ).map((cm: any) => {
                  const idVal = String(cm.dbId || cm.id);
                  const isSelected = targetCreditManagerId === idVal;
                  const rawStatus = (cm.currentStatus || cm.presenceStatus || (cm.isOnline ? "ONLINE" : cm.isIdle ? "IDLE" : "OFFLINE")).toUpperCase();
                  const isOnline = rawStatus === "ONLINE";
                  const isIdle = rawStatus === "IDLE";
                  const currentCasesCount = (creditData?.queue || []).filter(
                    (q: any) => String(q.creditManagerId) === String(cm.dbId)
                  ).length;

                  return (
                    <div
                      key={idVal}
                      onClick={() => setTargetCreditManagerId(idVal)}
                      style={{
                        background: isSelected ? "#f0fdfa" : isOnline ? "#F0FDF4" : "#F8FAFC",
                        border: isSelected ? "1.5px solid #042f2e" : isOnline ? "1px solid #86EFAC" : "1px solid #E2E8F0",
                        borderRadius: 8,
                        padding: "8px 10px",
                        cursor: "pointer",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        transition: "all 0.15s ease",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div
                          style={{
                            width: 24,
                            height: 24,
                            borderRadius: "50%",
                            background: isOnline ? "#ECFDF5" : isIdle ? "#FFFBEB" : "#F1F5F9",
                            color: isOnline ? "#059669" : isIdle ? "#B45309" : "#64748B",
                            border: `1px solid ${isOnline ? "#A7F3D0" : isIdle ? "#FDE68A" : "#CBD5E1"}`,
                            fontSize: "0.68rem",
                            fontWeight: 800,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {cm.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: "0.8125rem", color: isSelected ? "#042f2e" : "#0F172A" }}>
                            {cm.name}
                          </div>
                          <div className="mono" style={{ fontSize: "0.6875rem", color: "#64748B" }}>
                            {cm.id}
                          </div>
                        </div>
                      </div>

                      <div style={{ textAlign: "right" }}>
                        <span
                          className="badge"
                          style={{
                            fontSize: "0.6875rem",
                            fontWeight: 800,
                            background: currentCasesCount > 10 ? "#FEF3C7" : isOnline ? "#DCFCE7" : "#F5D0FE",
                            color: currentCasesCount > 10 ? "#B45309" : isOnline ? "#166534" : "#0d9488",
                            padding: "2px 6px",
                            borderRadius: 4,
                          }}
                        >
                          {currentCasesCount} Cases
                        </span>
                        <div style={{ fontSize: "0.625rem", color: isOnline ? "#059669" : isIdle ? "#D97706" : "#EF4444", fontWeight: 700, marginTop: 2 }}>
                          {isOnline ? "● ONLINE" : isIdle ? "● IDLE" : "● OFFLINE"}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Assignment Note */}
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                Note / Remarks (Optional)
              </label>
              <textarea
                value={assignCreditNotes}
                onChange={(e) => setAssignCreditNotes(e.target.value)}
                placeholder="e.g. High loan amount approval..."
                rows={2}
                className="input"
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            {/* Modal Actions */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-md"
                onClick={() => setAssignCreditM(null)}
                style={{ cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-md"
                disabled={assignCreditSubmitting || targetCreditManagerId === ""}
                style={{ fontWeight: 800, cursor: "pointer" }}
              >
                {assignCreditSubmitting ? "Assigning..." : "Assign Case"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reject FCU Case Modal */}
      {rejectFcuCaseM && (
        <Modal
          title={`Reject Credit Verification — ${rejectFcuCaseM.appNumber}`}
          onClose={() => setRejectFcuCaseM(null)}
          maxWidth={480}
        >
          <form onSubmit={handleRejectFcuSubmit}>
            <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 10, padding: "12px 14px", marginBottom: 16, color: "#991B1B", fontSize: "0.8125rem" }}>
              Are you sure you want to reject documents for <strong>{rejectFcuCaseM.name}</strong> ({rejectFcuCaseM.mobile})? This will mark the application as <strong>REJECTED</strong>.
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Why are you rejecting these documents?
              </label>
              <select
                value={rejectFcuReason}
                onChange={e => setRejectFcuReason(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", marginBottom: 8 }}
              >
                <option value="Fake or invalid documents">Fake or invalid documents</option>
                <option value="Edited or fake salary slip">Edited or fake salary slip</option>
                <option value="PAN or Aadhaar details mismatch">PAN or Aadhaar details mismatch</option>
                <option value="Address check failed in field visit">Address check failed in field visit</option>
                <option value="Fake company or office">Fake company or office</option>
                <option value="Fake or edited bank statement">Fake or edited bank statement</option>
              </select>
              <textarea
                value={rejectFcuReason}
                onChange={e => setRejectFcuReason(e.target.value)}
                placeholder="Write document check notes here..."
                rows={2}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="btn btn-secondary btn-md" onClick={() => setRejectFcuCaseM(null)} style={{ cursor: "pointer" }}>
                Cancel
              </button>
              <button type="submit" className="btn btn-danger btn-md" disabled={rejectFcuSubmitting} style={{ fontWeight: 800, cursor: "pointer" }}>
                {rejectFcuSubmitting ? "Rejecting..." : "Reject Case"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reject Field Report Modal */}
      {rejectFieldReportM && (
        <Modal
          title={`Reject Field Visit — ${rejectFieldReportM.reportId}`}
          onClose={() => setRejectFieldReportM(null)}
          maxWidth={480}
        >
          <form onSubmit={handleRejectFieldSubmit}>
            <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 10, padding: "12px 14px", marginBottom: 16, color: "#991B1B", fontSize: "0.8125rem" }}>
              Are you sure you want to reject field visit for <strong>{rejectFieldReportM.name}</strong> ({rejectFieldReportM.mobile})?
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Why is the field visit rejected?
              </label>
              <select
                value={rejectFieldReason}
                onChange={e => setRejectFieldReason(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", marginBottom: 8 }}
              >
                <option value="Customer not living at given address">Customer not living at given address</option>
                <option value="Company or office is closed / fake">Company or office is closed / fake</option>
                <option value="Customer refused address visit">Customer refused address visit</option>
                <option value="Bad feedback from neighbours or office">Bad feedback from neighbours or office</option>
                <option value="House locked / customer unreachable">House locked / customer unreachable</option>
                <option value="Fake documents found during visit">Fake documents found during visit</option>
              </select>
              <textarea
                value={rejectFieldReason}
                onChange={e => setRejectFieldReason(e.target.value)}
                placeholder="Write field visit notes here..."
                rows={2}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="btn btn-secondary btn-md" onClick={() => setRejectFieldReportM(null)} style={{ cursor: "pointer" }}>
                Cancel
              </button>
              <button type="submit" className="btn btn-danger btn-md" disabled={rejectFieldSubmitting} style={{ fontWeight: 800, cursor: "pointer" }}>
                {rejectFieldSubmitting ? "Rejecting..." : "Reject Visit"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reject Credit Case Modal */}
      {rejectCreditCaseM && (
        <Modal
          title={`Decline Loan Application — ${rejectCreditCaseM.appNumber}`}
          onClose={() => setRejectCreditCaseM(null)}
          maxWidth={480}
        >
          <form onSubmit={handleRejectCreditSubmit}>
            <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 10, padding: "12px 14px", marginBottom: 16, color: "#991B1B", fontSize: "0.8125rem" }}>
              Are you sure you want to decline loan for <strong>{rejectCreditCaseM.name}</strong> ({rejectCreditCaseM.mobile})? This will mark the application as <strong>REJECTED</strong>.
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Why are you declining this loan?
              </label>
              <select
                value={rejectCreditReason}
                onChange={e => setRejectCreditReason(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", marginBottom: 8 }}
              >
                <option value="High risk / loan not approved">High risk / loan not approved</option>
                <option value="Low CIBIL score / unpaid loan history">Low CIBIL score / unpaid loan history</option>
                <option value="Too many running loans / high EMI burden">Too many running loans / high EMI burden</option>
                <option value="Low salary for this loan amount">Low salary for this loan amount</option>
                <option value="Past loan write-off / settlement in CIBIL">Past loan write-off / settlement in CIBIL</option>
                <option value="Too many cheque / EMI bounces in bank">Too many cheque / EMI bounces in bank</option>
              </select>
              <textarea
                value={rejectCreditReason}
                onChange={e => setRejectCreditReason(e.target.value)}
                placeholder="Write loan decline reason here..."
                rows={2}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="btn btn-secondary btn-md" onClick={() => setRejectCreditCaseM(null)} style={{ cursor: "pointer" }}>
                Cancel
              </button>
              <button type="submit" className="btn btn-danger btn-md" disabled={rejectCreditSubmitting} style={{ fontWeight: 800, cursor: "pointer" }}>
                {rejectCreditSubmitting ? "Rejecting..." : "Decline Loan"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Queue Reassign Modal */}
      {assignModal && (
        <Modal
          title={`Reassign Cases — ${meta.label.split(" ")[0]}`}
          onClose={() => {
            setAssignModal(false);
            setSelectedCaseForReassign(null);
          }}
          maxWidth={500}
        >
          <form onSubmit={handleReassignSubmit}>
            {selectedCaseForReassign && (
              <div style={{ marginBottom: 14, background: "#f0fdfa", padding: "10px 14px", borderRadius: 8, fontSize: "0.8125rem", color: "#0d9488" }}>
                Reassigning Case: <strong>{selectedCaseForReassign}</strong>
              </div>
            )}

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                From Staff Member
              </label>
              <select
                value={fromOfficerId}
                onChange={e => setFromOfficerId(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem" }}
              >
                <option value="">Select current staff member...</option>
                {members.map(m => (
                  <option key={m.id} value={m.id}>{m.name} ({m.cases} active cases)</option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Assign To (New Staff)
              </label>
              <select
                value={toOfficerId}
                onChange={e => setToOfficerId(e.target.value)}
                required
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem" }}
              >
                <option value="">Select new staff member...</option>
                {members.map(m => (
                  <option key={m.id} value={m.id}>{m.name} ({m.cases} active cases)</option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: 18 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Reason for Reassigning
              </label>
              <textarea
                value={reassignReason}
                onChange={e => setReassignReason(e.target.value)}
                placeholder="e.g. Staff on leave, balancing work..."
                rows={3}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-md"
                onClick={() => {
                  setAssignModal(false);
                  setSelectedCaseForReassign(null);
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-md"
                disabled={reassignSubmitting}
                style={{ fontWeight: 800, cursor: "pointer" }}
              >
                {reassignSubmitting ? "Reassigning..." : "Reassign Cases"}
              </button>
            </div>
          </form>
        </Modal>
      )}



      {/* Record Collection Action Modal */}
      {actionCaseM && (
        <Modal
          title={`Recovery Action — ${actionCaseM.loanNumber || actionCaseM.id}`}
          onClose={() => setActionCaseM(null)}
          maxWidth={500}
        >
          <form onSubmit={handleRecordCollectionActionSubmit}>
            <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: "12px 14px", marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.875rem" }}>
                  {actionCaseM.customerName}
                </span>
                <span className="mono" style={{ fontWeight: 800, color: "#EA580C", fontSize: "0.8125rem" }}>
                  {actionCaseM.loanNumber}
                </span>
              </div>
              <div style={{ display: "flex", gap: 12, fontSize: "0.75rem", color: "#64748B" }}>
                <span>Mobile: <strong style={{ color: "#334155" }}>{actionCaseM.mobile}</strong></span>
                <span>· Total: ₹{Number(actionCaseM.totalPayable || 0).toLocaleString('en-IN')}</span>
                <span>· Balance Due: <strong style={{ color: "#DC2626" }}>₹{Number(actionCaseM.balanceDue || 0).toLocaleString('en-IN')}</strong></span>
              </div>
            </div>

            {/* Action Type Selector */}
            <div style={{ marginBottom: 14 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Select Collection Action
              </label>
              <select
                value={actionType}
                onChange={(e: any) => setActionType(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", fontWeight: 700, color: "#0F172A" }}
              >
                <option value="FOLLOW_UP_CALL">📞 Follow-up Call &amp; Customer Interaction</option>
                <option value="PROMISE_TO_PAY">🤝 Promise to Pay (PTP Committed)</option>
                <option value="RECORD_PAYMENT">💵 Record Payment Collected</option>
                <option value="DEMAND_NOTICE_SENT">📜 Send Formal Demand / Recovery Notice</option>
                <option value="WAIVEOFF_RECORDED">⚖️ Apply Late Fee / Interest Waiver</option>
              </select>
            </div>

            {/* Conditional fields based on actionType */}
            {actionType === 'RECORD_PAYMENT' && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                    Amount Collected (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={actionAmount}
                    onChange={e => setActionAmount(e.target.value)}
                    placeholder="Enter collected ₹"
                    style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", fontWeight: 700 }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                    Payment Mode
                  </label>
                  <select
                    value={actionPaymentMode}
                    onChange={e => setActionPaymentMode(e.target.value)}
                    style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", fontWeight: 600 }}
                  >
                    <option value="UPI">UPI / QR Code</option>
                    <option value="IMPS">IMPS / Netbanking</option>
                    <option value="NEFT">NEFT / RTGS</option>
                    <option value="DEBIT_CARD">Debit Card / eNACH</option>
                    <option value="CASH">Cash Deposit</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                </div>
                <div style={{ gridColumn: "span 2" }}>
                  <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                    Payment Reference / Bank UTR No
                  </label>
                  <input
                    type="text"
                    value={actionReferenceId}
                    onChange={e => setActionReferenceId(e.target.value)}
                    placeholder="e.g. UPI Ref / UTR / TXN-ID"
                    style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem" }}
                  />
                </div>
              </div>
            )}

            {actionType === 'PROMISE_TO_PAY' && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                    Promise to Pay Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={actionPromiseDate}
                    onChange={e => setActionPromiseDate(e.target.value)}
                    style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                    Committed Amount (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={actionAmount}
                    onChange={e => setActionAmount(e.target.value)}
                    placeholder={`Max ₹${actionCaseM.balanceDue || 0}`}
                    style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem" }}
                  />
                </div>
              </div>
            )}

            {actionType === 'FOLLOW_UP_CALL' && (
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                  Next Follow-up Scheduled Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  value={actionNextFollowUpDate}
                  onChange={e => setActionNextFollowUpDate(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem" }}
                />
              </div>
            )}

            {actionType === 'WAIVEOFF_RECORDED' && (
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                  Waiver Amount (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={actionAmount}
                  onChange={e => setActionAmount(e.target.value)}
                  placeholder="Enter late fee / penalty to waive"
                  style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", fontWeight: 700 }}
                />
              </div>
            )}

            {/* Remarks / Conversation Notes */}
            <div style={{ marginBottom: 18 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Action Remarks / Notes *
              </label>
              <textarea
                required
                rows={3}
                value={actionRemarks}
                onChange={e => setActionRemarks(e.target.value)}
                placeholder="Enter conversation summary, borrower responses, or reason..."
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
              <div style={{ fontSize: "0.7rem", color: "#64748B", marginTop: 4 }}>
                🔒 This action will be strictly logged to the master panel audit trail.
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-md"
                onClick={() => setActionCaseM(null)}
                style={{ cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-md"
                disabled={actionSubmitting}
                style={{
                  background: "linear-gradient(135deg, #EA580C 0%, #DC2626 100%)",
                  color: "#FFFFFF",
                  border: "none",
                  fontWeight: 800,
                  cursor: "pointer"
                }}
              >
                {actionSubmitting ? "Recording..." : "Save Action"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reassign Collection Case Modal */}
      {reassignColM && (
        <Modal
          title={`Reassign Account — ${reassignColM.loanNumber || reassignColM.id}`}
          onClose={() => setReassignColM(null)}
          maxWidth={460}
        >
          <form onSubmit={handleReassignCollectionCaseSubmit}>
            <div style={{ background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 10, padding: "12px 14px", marginBottom: 16 }}>
              <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.875rem" }}>
                {reassignColM.customerName}
              </div>
              <div style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 2 }}>
                Current Officer: <strong style={{ color: "#EA580C" }}>{reassignColM.assignedOfficer || "Unassigned"}</strong>
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Select Target Collection Officer *
              </label>
              <select
                required
                value={targetColOfficerId}
                onChange={e => setTargetColOfficerId(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", fontWeight: 700, color: "#0F172A" }}
              >
                <option value="">Select Officer...</option>
                {(reassignColM.branchId
                  ? (collectionData?.roster || []).filter((o: any) => Number(o.branchId) === Number(reassignColM.branchId))
                  : (collectionData?.roster || [])
                ).map((o: any) => (
                  <option key={o.id} value={o.dbId || o.id}>
                    {o.name} ({o.assignedCount || 0} assigned) — {o.status}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: 18 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Assignment Reason / Notes
              </label>
              <textarea
                rows={2}
                value={reassignColNotes}
                onChange={e => setReassignColNotes(e.target.value)}
                placeholder="e.g. Workload balancing, geographical assignment..."
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-md"
                onClick={() => setReassignColM(null)}
                style={{ cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-md"
                disabled={reassignColSubmitting}
                style={{ fontWeight: 800, cursor: "pointer" }}
              >
                {reassignColSubmitting ? "Reassigning..." : "Confirm Assignment"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reset Password Modal */}
      {resetPassM && (
        <Modal
          title={`Reset Password — ${resetPassM.name}`}
          onClose={() => setResetPassM(null)}
          maxWidth={420}
        >
          <form onSubmit={handleResetPassSubmit}>
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                New Password
              </label>
              <input
                type="text"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                required
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: 8,
                  border: "1px solid #CBD5E1",
                  fontSize: "0.875rem",
                  fontWeight: 700
                }}
              />
              <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 4 }}>
                This sets the new login password for {resetPassM.email}.
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="btn btn-secondary btn-md" onClick={() => setResetPassM(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-md" disabled={resetSubmitting} style={{ fontWeight: 800, cursor: "pointer" }}>
                {resetSubmitting ? "Saving..." : "Save Password"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Manual Assign Accounts Case Modal */}
      {assignAccountantM && (
        <Modal
          title={`Assign Accounts Officer — ${assignAccountantM.appNumber || assignAccountantM.leadNumber}`}
          onClose={() => setAssignAccountantM(null)}
          maxWidth={520}
        >
          <form onSubmit={handleAssignAccountantSubmit}>
            <div style={{ background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 10, padding: "14px 16px", marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
                <div>
                  <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.9375rem" }}>{assignAccountantM.name}</div>
                  <div className="mono" style={{ fontSize: "0.75rem", color: "#64748B", marginTop: 2 }}>
                    📱 {assignAccountantM.mobile} • 📍 {assignAccountantM.city || "N/A"}
                  </div>
                </div>
                <span className="badge b-green" style={{ fontSize: "0.6875rem", fontWeight: 800 }}>
                  {assignAccountantM.stage || assignAccountantM.status}
                </span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 12px", fontSize: "0.75rem", borderTop: "1px solid #BBF7D0", paddingTop: 10 }}>
                <div>
                  <span style={{ color: "#64748B" }}>Net Payout: </span>
                  <strong style={{ color: "#0F172A" }}>{fmt(assignAccountantM.netDisbursalAmount || assignAccountantM.loanAmount)}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Bank Status: </span>
                  <strong style={{ color: "#059669" }}>{assignAccountantM.bankVerificationStatus || "VERIFIED"}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Assigned Officer: </span>
                  <strong style={{ color: "#047857" }}>{assignAccountantM.officerName || "Unassigned"}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Lead ID: </span>
                  <strong className="mono" style={{ color: "#047857" }}>{assignAccountantM.leadNumber || assignAccountantM.appNumber}</strong>
                </div>
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                Choose Accounts Officer <span style={{ color: "#EF4444" }}>*</span>
              </label>
              <select
                required
                value={targetAccountantOfficerId}
                onChange={e => setTargetAccountantOfficerId(e.target.value)}
                style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", fontWeight: 700, color: "#0F172A" }}
              >
                <option value="">-- Select Accounts Officer --</option>
                <option value="unassigned">-- Leave Unassigned --</option>
                {(accountantData?.roster || []).map((o: any) => (
                  <option key={o.id || o.dbId} value={o.dbId || o.id}>
                    {o.name} ({o.assignedCount || 0} active leads) • {o.status}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: 18 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Assignment Note / Instructions
              </label>
              <textarea
                rows={2}
                value={assignAccountantNotes}
                onChange={e => setAssignAccountantNotes(e.target.value)}
                placeholder="e.g. Verify beneficiary bank statement and execute RTGS disbursement immediately."
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-md"
                onClick={() => setAssignAccountantM(null)}
                style={{ cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-md"
                disabled={assignAccountantSubmitting || targetAccountantOfficerId === ""}
                style={{ fontWeight: 800, cursor: "pointer", background: "#059669", borderColor: "#059669" }}
              >
                {assignAccountantSubmitting ? "Assigning..." : "Confirm Assignment"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Execute Accounts Disbursal Direct Modal */}
      {disburseModalLead && (
        <Modal
          title={`Execute Direct Disbursal — ${disburseModalLead.appNumber || disburseModalLead.leadNumber}`}
          onClose={() => setDisburseModalLead(null)}
          maxWidth={540}
        >
          <form onSubmit={handleDisburseSubmit}>
            <div style={{ background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 10, padding: "14px 16px", marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <div>
                  <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "1rem" }}>{disburseModalLead.name}</div>
                  <div className="mono" style={{ fontSize: "0.75rem", color: "#64748B" }}>
                    📱 {disburseModalLead.mobile} • {disburseModalLead.leadNumber || disburseModalLead.appNumber}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "0.72rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Net Disbursal Amount</div>
                  <div style={{ fontSize: "1.25rem", fontWeight: 900, color: "#059669" }}>
                    {fmt(disburseModalLead.netDisbursalAmount || disburseModalLead.loanAmount)}
                  </div>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 12px", fontSize: "0.75rem", borderTop: "1px solid #BBF7D0", paddingTop: 10, marginTop: 4 }}>
                <div>
                  <span style={{ color: "#64748B" }}>Beneficiary: </span>
                  <strong style={{ color: "#0F172A" }}>{disburseModalLead.beneficiaryName || disburseModalLead.name}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Bank: </span>
                  <strong style={{ color: "#0F172A" }}>{disburseModalLead.bankName || "N/A"}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>A/C Number: </span>
                  <strong className="mono" style={{ color: "#047857" }}>{disburseModalLead.accountNumber || "N/A"}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>IFSC: </span>
                  <strong className="mono" style={{ color: "#047857" }}>{disburseModalLead.ifscCode || "N/A"}</strong>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>eNACH Status: </span>
                  <span className={`badge ${disburseModalLead.enachStatus === 'ACTIVE' || disburseModalLead.enachStatus === 'SUCCESS' ? 'b-green' : 'b-amber'}`} style={{ fontSize: "0.6875rem", fontWeight: 800 }}>
                    {disburseModalLead.enachStatus || "N/A"}
                  </span>
                </div>
                <div>
                  <span style={{ color: "#64748B" }}>Mandate / URN: </span>
                  <span className="mono" style={{ fontSize: "0.72rem", color: "#64748B" }}>{disburseModalLead.enachUrn || disburseModalLead.enachMandateId || "—"}</span>
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
              <div>
                <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                  Payment Mode <span style={{ color: "#EF4444" }}>*</span>
                </label>
                <select
                  required
                  value={disbursePaymentMode}
                  onChange={e => setDisbursePaymentMode(e.target.value)}
                  style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", fontWeight: 700, color: "#0F172A" }}
                >
                  <option value="NEFT">NEFT</option>
                  <option value="RTGS">RTGS</option>
                  <option value="IMPS">IMPS</option>
                  <option value="UPI">UPI</option>
                  <option value="INTERNAL_TRANSFER">Internal Transfer</option>
                </select>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#334155", marginBottom: 6 }}>
                  Bank UTR / Transaction Reference <span style={{ color: "#EF4444" }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. UTR123456789012"
                  value={disburseUtr}
                  onChange={e => setDisburseUtr(e.target.value)}
                  style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", fontWeight: 700, fontFamily: "monospace" }}
                />
              </div>
            </div>

            <div style={{ marginBottom: 18 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Disbursal Notes / Audit Remarks
              </label>
              <textarea
                rows={2}
                value={disburseRemarks}
                onChange={e => setDisburseRemarks(e.target.value)}
                placeholder="e.g. Disbursed via ICICI Corporate Banking. UTR generated and verified."
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="btn btn-secondary btn-md"
                onClick={() => setDisburseModalLead(null)}
                style={{ cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-success btn-md"
                disabled={disburseSubmitting || !disburseUtr.trim()}
                style={{ fontWeight: 800, cursor: "pointer", background: "#059669", borderColor: "#059669", color: "#fff", display: "flex", alignItems: "center", gap: 6 }}
              >
                {disburseSubmitting ? "Processing Disbursal..." : "💸 Confirm & Complete Disbursal"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reject Accounts Case Modal */}
      {rejectAccountantM && (
        <Modal
          title={`Decline Accounts Payout — ${rejectAccountantM.appNumber || rejectAccountantM.leadNumber}`}
          onClose={() => setRejectAccountantM(null)}
          maxWidth={480}
        >
          <form onSubmit={handleRejectAccountantSubmit}>
            <div style={{ background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 10, padding: "12px 14px", marginBottom: 16, color: "#991B1B", fontSize: "0.8125rem" }}>
              Are you sure you want to decline disbursal for <strong>{rejectAccountantM.name}</strong> ({rejectAccountantM.mobile})? This will transition the lead to <strong>REJECTED</strong>.
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#475569", marginBottom: 6 }}>
                Reason for Accounts Rejection
              </label>
              <select
                value={rejectAccountantReason}
                onChange={e => setRejectAccountantReason(e.target.value)}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.85rem", marginBottom: 8 }}
              >
                <option value="Penny drop failed / Name mismatch on bank account">Penny drop failed / Name mismatch on bank account</option>
                <option value="Invalid IFSC code / Bank branch closed">Invalid IFSC code / Bank branch closed</option>
                <option value="eNACH mandate rejected by beneficiary bank">eNACH mandate rejected by beneficiary bank</option>
                <option value="Fraudulent bank account detected">Fraudulent bank account detected</option>
                <option value="Customer requested loan cancellation">Customer requested loan cancellation</option>
                <option value="Other Accounts Compliance issue">Other Accounts Compliance issue</option>
              </select>
              <textarea
                value={rejectAccountantReason}
                onChange={e => setRejectAccountantReason(e.target.value)}
                placeholder="Write rejection audit notes here..."
                rows={2}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #CBD5E1", fontSize: "0.8125rem", resize: "vertical" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="btn btn-secondary btn-md" onClick={() => setRejectAccountantM(null)} style={{ cursor: "pointer" }}>
                Cancel
              </button>
              <button type="submit" className="btn btn-danger btn-md" disabled={rejectAccountantSubmitting} style={{ fontWeight: 800, cursor: "pointer" }}>
                {rejectAccountantSubmitting ? "Rejecting..." : "Reject Payout"}
              </button>
            </div>
          </form>
        </Modal>
      )}

    </div>
  );
}
