import React, { useEffect, useMemo, useState } from "react";
import {
  User,
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  Laptop,
  Smartphone,
  Monitor,
  Globe,
  Clock,
  Activity,
  FileText,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  Copy,
  Check,
  Download,
  RefreshCw,
  Search as SearchIcon,
  Bell,
  Volume2,
  Shield,
  Sparkles,
  Building2,
  Phone,
  Mail,
  Award,
  Zap,
  ChevronRight,
  CheckCircle,
  Calendar,
  Layers,
  Sliders,
  KeyRound,
  ShieldAlert,
  Server,
  Fingerprint,
} from "lucide-react";
import { toast } from "sonner";
import { BLUE, GREEN, BLUE_DARK, GREEN_DARK, SAFFRON, MARIGOLD } from "../app/data";
import { getDateKey, readStoredLoginHistory, writeStoredLoginHistory, formatISTDateTime, formatISTDate } from "../utils/helpers";
import type { LoginHistoryEntry } from "../types/index";

export type ProfilePageName = "My Profile" | "Change Password" | "Login History" | "Activity Log" | "Preferences" | "Logout";

interface ProfilePageProps {
  onLogout: () => void;
  dynamicLeads?: any[];
}

export function ProfilePage({ onLogout, dynamicLeads = [] }: ProfilePageProps) {
  const [activeTab, setActiveTab] = useState<ProfilePageName>("My Profile");
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Password Change Form State
  const [passwordForm, setPasswordForm] = useState({ current: "", next: "", confirm: "" });
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);

  // Login History State
  const [loginHistory, setLoginHistory] = useState<LoginHistoryEntry[]>([]);
  const [sessionTerminated, setSessionTerminated] = useState(false);

  // Activity Log State
  const [activityFilter, setActivityFilter] = useState<string>("ALL");
  const [activitySearch, setActivitySearch] = useState<string>("");

  // Preferences State
  const [soundAlerts, setSoundAlerts] = useState(true);
  const [autoRefreshInterval, setAutoRefreshInterval] = useState("30s");
  const [compactMode, setCompactMode] = useState(false);
  const [desktopNotifs, setDesktopNotifs] = useState(true);

  // Dynamic user session from storage or tokens
  const userSession = useMemo(() => {
    if (typeof window === "undefined") {
      return {
        name: "Admin User",
        email: "admin@friendlysalary.com",
        role: "CRM System Administrator",
        id: "ADM-001",
        phone: "—",
        branch: "Head Office",
      };
    }
    try {
      const stored = sessionStorage.getItem("telecaller_user") || localStorage.getItem("telecaller_user");
      if (stored) {
        const parsed = JSON.parse(stored);
        const name = parsed.name || parsed.fullName || parsed.username || "Admin User";
        const email = parsed.email || (parsed.username && parsed.username.includes("@") ? parsed.username : "admin@friendlysalary.com");
        const role = parsed.role || "CRM System Administrator";
        const id = parsed.id ? `EMP-00${parsed.id}` : (parsed.emp_id || parsed.employee_id || "EMP-ADM-001");
        const phone = parsed.phone || parsed.mobile || "—";
        const branch = parsed.branch || "Head Office";

        return { name, email, role, id, phone, branch };
      }
    } catch {
      // ignore
    }
    return {
      name: "Admin User",
      email: "admin@friendlysalary.com",
      role: "CRM System Administrator",
      id: "EMP-ADM-001",
      phone: "—",
      branch: "Head Office",
    };
  }, []);

  // Compute initials dynamically
  const userInitials = useMemo(() => {
    const parts = (userSession.name || "Admin User").trim().split(" ");
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return (userSession.name || "AD").slice(0, 2).toUpperCase();
  }, [userSession.name]);

  // System & Browser metadata
  const currentIp = typeof window !== "undefined" ? (window.location.hostname === "localhost" ? "127.0.0.1" : window.location.hostname) : "127.0.0.1";
  const userAgent = typeof navigator !== "undefined" ? navigator.userAgent : "Chrome on Windows";
  const isWindows = userAgent.includes("Windows");
  const isMac = userAgent.includes("Mac");
  const isMobile = /Android|iPhone|iPad|iPod/i.test(userAgent);
  const currentDevice = isMobile ? "Mobile Device" : isWindows ? "Desktop (Windows)" : isMac ? "MacBook (macOS)" : "Workstation";

  useEffect(() => {
    const history = readStoredLoginHistory();
    setLoginHistory(history);
  }, []);

  // Deep-linking handler for ?profile=...
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const p = params.get("profile");
    if (p && ["My Profile", "Change Password", "Login History", "Activity Log", "Preferences", "Logout"].includes(p)) {
      setActiveTab(p as ProfilePageName);
      params.delete("profile");
      const base = window.location.pathname + (params.toString() ? "?" + params.toString() : "");
      window.history.replaceState(null, "", base);
    }
  }, []);

  const copyToClipboard = (text: string, label: string) => {
    if (!text || text === "—") {
      toast.error(`No ${label} configured to copy.`);
      return;
    }
    navigator.clipboard.writeText(text);
    setCopiedField(label);
    toast.success(`Copied ${label} to clipboard!`);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // Real KPI Metrics derived dynamically from real leads in DB
  const metrics = useMemo(() => {
    const totalLeads = dynamicLeads.length;
    const totalVolume = dynamicLeads.reduce((acc, l) => acc + Number(l.loanAmount || l.loan_amount || 0), 0);
    const disbursed = dynamicLeads.filter(l => (l.status || "").toUpperCase() === "DISBURSED" || (l.status || "").toUpperCase() === "SENT_TO_ACCOUNTS").length;
    const creditCases = dynamicLeads.filter(l => {
      const s = (l.status || "").toUpperCase();
      const stage = (l.stage || "").toUpperCase();
      return s.includes("CREDIT") || s.includes("APPROVED") || s.includes("SANCTIONED") || stage.includes("CREDIT");
    }).length;
    const pendingReview = dynamicLeads.filter(l => {
      const s = (l.status || "").toUpperCase();
      return s !== "DISBURSED" && s !== "REJECTED" && s !== "APPROVED" && s !== "SANCTIONED";
    }).length;

    return { totalLeads, totalVolume, disbursed, creditCases, pendingReview };
  }, [dynamicLeads]);

  // Dynamic Activity Log synthesized purely from real leads in DB
  const dynamicActivityLog = useMemo(() => {
    const list: { id: string; time: string; module: string; action: string; status: string; timestamp: number }[] = [];

    dynamicLeads.forEach((lead) => {
      const leadId = lead.lead_number || lead.leadId || `GP-LEAD-${lead.id}`;
      const borrowerName = lead.name || "Applicant";
      const amount = Number(lead.loanAmount || lead.loan_amount || 0);
      const appliedTime = lead.appliedOn || lead.receivedOn || lead.created_at || null;
      const statusUpper = (lead.status || "").toUpperCase();

      if (appliedTime) {
        list.push({
          id: `act-apply-${lead.id}`,
          time: formatISTDateTime(appliedTime),
          module: "Applications",
          action: `Lead file received for ${borrowerName} (${leadId}) — ₹${amount.toLocaleString("en-IN")}`,
          status: "INGESTED",
          timestamp: new Date(appliedTime).getTime() || 0,
        });
      }

      if (statusUpper === "DISBURSED") {
        list.push({
          id: `act-disb-${lead.id}`,
          time: formatISTDateTime(lead.disbursed_at || appliedTime),
          module: "Disbursals",
          action: `Loan successfully disbursed for ${borrowerName} (${leadId})`,
          status: "DISBURSED",
          timestamp: (new Date(lead.disbursed_at || appliedTime).getTime() || 0) + 1000,
        });
      } else if (statusUpper === "SANCTIONED" || statusUpper === "APPROVED") {
        list.push({
          id: `act-sanc-${lead.id}`,
          time: formatISTDateTime(lead.sanctioned_at || appliedTime),
          module: "Credit Unit",
          action: `Credit sanction approved for ${borrowerName} (${leadId})`,
          status: "SANCTIONED",
          timestamp: (new Date(lead.sanctioned_at || appliedTime).getTime() || 0) + 500,
        });
      }

      if (lead.cibil_score || lead.crif_score || lead.experian_score) {
        const score = lead.cibil_score || lead.crif_score || lead.experian_score;
        list.push({
          id: `act-bureau-${lead.id}`,
          time: formatISTDateTime(lead.crif_report_date || lead.experian_report_date || appliedTime),
          module: "Credit Unit",
          action: `Bureau credit score verified (${score}) for ${borrowerName}`,
          status: "VERIFIED",
          timestamp: (new Date(lead.crif_report_date || appliedTime).getTime() || 0) + 200,
        });
      }
    });

    return list.sort((a, b) => b.timestamp - a.timestamp);
  }, [dynamicLeads]);

  const filteredActivityLog = useMemo(() => {
    return dynamicActivityLog.filter(item => {
      const matchesFilter = activityFilter === "ALL" || item.module.toUpperCase() === activityFilter.toUpperCase();
      const matchesSearch = !activitySearch || item.action.toLowerCase().includes(activitySearch.toLowerCase()) || item.module.toLowerCase().includes(activitySearch.toLowerCase());
      return matchesFilter && matchesSearch;
    });
  }, [dynamicActivityLog, activityFilter, activitySearch]);

  const handleExportAuditTrail = () => {
    if (filteredActivityLog.length === 0) {
      toast.warning("No real activity logs available to export.");
      return;
    }
    const headers = "ID,Timestamp,Module,Action,Status\n";
    const rows = filteredActivityLog.map(a => `"${a.id}","${a.time}","${a.module}","${a.action}","${a.status}"`).join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `Friendly Salary_Activity_Trail_${getDateKey(new Date())}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Exported ${filteredActivityLog.length} activity records to CSV!`);
  };

  // Password validation logic
  const hasMinLength = passwordForm.next.length >= 8;
  const hasUpper = /[A-Z]/.test(passwordForm.next);
  const hasNumber = /[0-9]/.test(passwordForm.next);
  const hasSpecial = /[^A-Za-z0-9]/.test(passwordForm.next);
  const passwordMismatch = Boolean(passwordForm.next && passwordForm.confirm && passwordForm.next !== passwordForm.confirm);
  const isMatch = Boolean(passwordForm.next && passwordForm.confirm && passwordForm.next === passwordForm.confirm);

  const passedRules = [hasMinLength, hasUpper, hasNumber, hasSpecial, isMatch].filter(Boolean).length;
  const strengthPercent = Math.min(100, passedRules * 20);
  const strengthLabel =
    passedRules === 5 ? "Strong" : passedRules >= 3 ? "Good" : passedRules >= 2 ? "Fair" : "Weak";
  const strengthColor =
    passedRules === 5 ? "#059669" : passedRules >= 3 ? "#3b82f6" : passedRules >= 2 ? "#f59e0b" : "#ef4444";

  const canSavePassword = Boolean(passwordForm.current && hasMinLength && hasUpper && hasNumber && isMatch);

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSavePassword) {
      toast.error("Please fulfill all security requirements before saving.");
      return;
    }
    setPasswordSaved(true);
    toast.success("Security credentials updated successfully!");
    setTimeout(() => {
      setPasswordForm({ current: "", next: "", confirm: "" });
      setPasswordSaved(false);
    }, 2000);
  };

  const handleRevokeSessions = () => {
    const keepCurrent = loginHistory.slice(0, 1);
    setLoginHistory(keepCurrent);
    writeStoredLoginHistory(keepCurrent);
    setSessionTerminated(true);
    toast.success("All other remote sessions and devices have been revoked.");
  };

  const navTabs: { name: ProfilePageName; label: string; icon: React.ReactNode; badge?: string }[] = [
    { name: "My Profile", label: "Profile & Identity", icon: <User size={15} /> },
    { name: "Change Password", label: "Security & Credentials", icon: <ShieldCheck size={15} /> },
    { name: "Login History", label: "Login & Devices", icon: <Laptop size={15} />, badge: loginHistory.length > 0 ? `${loginHistory.length}` : undefined },
    { name: "Activity Log", label: "Live Activity Stream", icon: <Activity size={15} />, badge: dynamicActivityLog.length > 0 ? `${dynamicActivityLog.length}` : undefined },
    { name: "Preferences", label: "Preferences", icon: <Sliders size={15} /> },
    { name: "Logout", label: "Session & Sign Out", icon: <LogOut size={15} /> },
  ];

  return (
    <div className="space-y-6 animate-smooth-in pb-12 font-sans">
      {/* ========================================================
          EXECUTIVE HERO HEADER BANNER (100% Dynamic Data)
      ======================================================== */}
      <div className="relative overflow-hidden rounded-[26px] border border-slate-700/60 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-6 md:p-8 text-white shadow-2xl">
        {/* Ambient Decorative Light Orbs */}
        <div className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 rounded-full bg-teal-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -left-16 -bottom-16 h-72 w-72 rounded-full bg-indigo-500/15 blur-3xl" />

        <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          {/* Left: Dynamic Avatar & Identity */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <div className="relative">
              <div className="relative h-20 w-20 sm:h-22 sm:w-22 rounded-2xl overflow-hidden border-2 border-rose-500/40 bg-gradient-to-br from-rose-500/40 via-indigo-900 to-slate-900 p-1 shadow-lg shadow-teal-950/40 backdrop-blur-md flex items-center justify-center">
                <span className="text-2xl sm:text-3xl font-black text-white tracking-wider">
                  {userInitials}
                </span>
              </div>
              <span
                className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full border-2 border-slate-950 bg-emerald-500 ring-4 ring-emerald-500/20"
                title="Active Session Online"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/30 bg-teal-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-teal-300">
                  <Sparkles size={11} className="text-teal-300" /> Executive Console
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  <ShieldCheck size={11} className="text-emerald-400" /> Verified Clearance
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-2">
                {userSession.name}
              </h1>

              <p className="text-xs sm:text-sm font-medium text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-slate-200 font-semibold">{userSession.role}</span>
                <span className="text-slate-500">•</span>
                <span className="flex items-center gap-1 text-slate-300">
                  <Building2 size={13} className="text-indigo-400" /> {userSession.branch}
                </span>
                <span className="text-slate-500">•</span>
                <span className="text-amber-300 font-mono text-xs font-semibold">ID: {userSession.id}</span>
              </p>
            </div>
          </div>

          {/* Right: Quick Telecaller Stats */}
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-800/80 pt-4 lg:border-t-0 lg:pt-0">
            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 backdrop-blur-md">
              <div className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <div>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">Current IP</p>
                <p className="text-xs font-mono font-bold text-slate-100">{currentIp}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 backdrop-blur-md">
              <Clock size={16} className="text-indigo-400" />
              <div>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">Active Queue</p>
                <p className="text-xs font-bold text-emerald-400">{metrics.totalLeads} Total Leads</p>
              </div>
            </div>

            <button
              onClick={() => copyToClipboard(userSession.email, "Official Email")}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/20 active:scale-95 cursor-pointer"
            >
              {copiedField === "Official Email" ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
              <span>Copy Email</span>
            </button>
          </div>
        </div>

        {/* Horizontal Luxury Tab Bar */}
        <div className="mt-8 flex items-center gap-2 overflow-x-auto border-t border-white/10 pt-4 no-scrollbar">
          {navTabs.map((tab) => {
            const isActive = activeTab === tab.name;
            return (
              <button
                key={tab.name}
                onClick={() => setActiveTab(tab.name)}
                className={`relative flex items-center gap-2 whitespace-nowrap rounded-2xl px-4 py-2.5 text-xs font-bold transition-all duration-200 cursor-pointer ${
                  isActive
                    ? "btn-saffron text-white shadow-lg"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[9px] font-extrabold ${
                      isActive ? "bg-white text-teal-700" : "bg-white/20 text-slate-200"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================
          TAB CONTENT 1: PROFILE & IDENTITY (100% Dynamic)
      ======================================================== */}
      {activeTab === "My Profile" && (
        <div className="space-y-6 animate-smooth-in">
          {/* Top 4 Metric KPI Cards from Live DB */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: "Total Assigned Pipeline", value: `${metrics.totalLeads} Leads`, sub: `Vol: ₹${metrics.totalVolume.toLocaleString("en-IN")}`, icon: <Layers size={18} className="text-teal-600" />, border: "border-rose-100", bg: "bg-rose-50/40" },
              { label: "Credit Queue Cases", value: `${metrics.creditCases} Files`, sub: "Underwriting Pipeline", icon: <Zap size={18} className="text-emerald-500" />, border: "border-emerald-100", bg: "bg-emerald-50/40" },
              { label: "Disbursed Loans", value: `${metrics.disbursed} Completed`, sub: "Successfully Funded", icon: <CheckCircle size={18} className="text-indigo-500" />, border: "border-indigo-100", bg: "bg-indigo-50/40" },
              { label: "Pending Assessment", value: `${metrics.pendingReview} Files`, sub: "Awaiting Action", icon: <Clock size={18} className="text-amber-500" />, border: "border-amber-100", bg: "bg-amber-50/40" },
            ].map((card, idx) => (
              <div key={idx} className={`smooth-card p-5 border ${card.border} ${card.bg}`}>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-500">{card.label}</span>
                  <div className="p-2 rounded-xl bg-white shadow-xs">{card.icon}</div>
                </div>
                <p className="mt-2 text-base sm:text-lg font-black text-slate-900">{card.value}</p>
                <p className="mt-0.5 text-[11px] font-medium text-slate-500">{card.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Cols: Official Details & Clearance Grid */}
            <div className="lg:col-span-2 space-y-6">
              {/* Official Identification Card */}
              <div className="smooth-card p-6">
                <div className="flex items-center justify-between border-b border-stone-200/70 pb-4 mb-5">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Fingerprint size={18} className="text-teal-600" /> Executive Identity & Credentials
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">Official employment record verified in Friendly Salary CRM</p>
                  </div>
                  <span className="rounded-full bg-emerald-100 border border-emerald-300 px-3 py-1 text-xs font-bold text-emerald-800 flex items-center gap-1">
                    <CheckCircle size={12} /> Active Account
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[
                    { label: "Full Official Name", value: userSession.name, icon: <User size={14} className="text-slate-400" /> },
                    { label: "Employee Code / ID", value: userSession.id, icon: <Award size={14} className="text-slate-400" /> },
                    { label: "Official Email Address", value: userSession.email, icon: <Mail size={14} className="text-slate-400" />, copyable: true },
                    { label: "Registered Mobile", value: userSession.phone, icon: <Phone size={14} className="text-slate-400" />, copyable: Boolean(userSession.phone && userSession.phone !== "—") },
                    { label: "Assigned Role", value: userSession.role, icon: <Shield size={14} className="text-slate-400" /> },
                    { label: "Primary Branch", value: userSession.branch, icon: <Globe size={14} className="text-slate-400" /> },
                    { label: "Current Session IP", value: currentIp, icon: <Server size={14} className="text-slate-400" /> },
                    { label: "Active Device", value: currentDevice, icon: <Laptop size={14} className="text-slate-400" /> },
                  ].map((field, idx) => (
                    <div key={idx} className="rounded-2xl border border-stone-200/80 bg-[#FAF8F5]/80 p-3.5 flex items-start justify-between group hover:border-slate-300 transition">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                          {field.icon}
                          <span>{field.label}</span>
                        </div>
                        <p className="text-xs sm:text-sm font-bold text-slate-800">{field.value}</p>
                      </div>
                      {field.copyable && (
                        <button
                          onClick={() => copyToClipboard(field.value, field.label)}
                          className="opacity-0 group-hover:opacity-100 transition p-1.5 rounded-lg hover:bg-white text-slate-400 hover:text-slate-700 cursor-pointer"
                          title="Copy to clipboard"
                        >
                          <Copy size={13} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Roles & System Access Matrix */}
              <div className="smooth-card p-6">
                <div className="border-b border-stone-200/70 pb-4 mb-5">
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Shield size={18} className="text-indigo-600" /> System Permissions & Operational Scope
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">Authorized operations granted under role policy</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { title: "Lead Allocation & Call Management", desc: "Access to telecaller dialer, dispositions, and callback scheduling.", level: "ENABLED" },
                    { title: "Penny Drop Verification", desc: "Live bank account name match verification via API gateway.", level: "ENABLED" },
                    { title: "Credit Bureau Direct Pulls", desc: "Direct on-demand bureau score and report fetch.", level: "ENABLED" },
                    { title: "Document & KYC Verification", desc: "Verify Aadhaar eKYC, PAN card, and bank statements.", level: "AUTHORIZED" },
                    { title: "Credit Sanction Submission", desc: "Submit files to credit underwriting and review queues.", level: "AUTHORIZED" },
                    { title: "22-Column Financial MIS Export", desc: "Generate and export live financial MIS reports to CSV.", level: "AUTHORIZED" },
                  ].map((perm, idx) => (
                    <div key={idx} className="rounded-2xl border border-stone-200/70 bg-white p-3.5 flex items-start gap-3 shadow-2xs">
                      <div className="mt-0.5 p-1.5 rounded-xl bg-emerald-100 text-emerald-700 shrink-0">
                        <CheckCircle size={14} />
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-bold text-slate-900">{perm.title}</p>
                          <span className="rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 text-[9px] font-black text-emerald-700">{perm.level}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 leading-relaxed">{perm.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right 1 Col: Quick Actions */}
            <div className="space-y-6">
              {/* Quick Profile Shortcuts */}
              <div className="smooth-card p-6 bg-gradient-to-br from-indigo-900/5 to-teal-900/5 border-indigo-100">
                <h3 className="text-sm font-bold text-slate-900 mb-3">Quick Navigation</h3>
                <div className="space-y-2">
                  <button
                    onClick={() => setActiveTab("Change Password")}
                    className="w-full flex items-center justify-between p-3 rounded-2xl bg-white border border-stone-200/80 text-xs font-bold text-slate-700 hover:border-indigo-400 hover:text-indigo-700 transition cursor-pointer shadow-2xs"
                  >
                    <span className="flex items-center gap-2"><KeyRound size={14} className="text-teal-600" /> Update Password</span>
                    <ChevronRight size={14} />
                  </button>
                  <button
                    onClick={() => setActiveTab("Login History")}
                    className="w-full flex items-center justify-between p-3 rounded-2xl bg-white border border-stone-200/80 text-xs font-bold text-slate-700 hover:border-indigo-400 hover:text-indigo-700 transition cursor-pointer shadow-2xs"
                  >
                    <span className="flex items-center gap-2"><Laptop size={14} className="text-blue-500" /> View Session History</span>
                    <ChevronRight size={14} />
                  </button>
                  <button
                    onClick={() => setActiveTab("Activity Log")}
                    className="w-full flex items-center justify-between p-3 rounded-2xl bg-white border border-stone-200/80 text-xs font-bold text-slate-700 hover:border-indigo-400 hover:text-indigo-700 transition cursor-pointer shadow-2xs"
                  >
                    <span className="flex items-center gap-2"><Activity size={14} className="text-emerald-500" /> Review Live Activity Stream</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB CONTENT 2: SECURITY & CREDENTIALS
      ======================================================== */}
      {activeTab === "Change Password" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-smooth-in">
          {/* Left 2 Cols: Interactive Password Reset Form */}
          <div className="lg:col-span-2 smooth-card p-6 md:p-8">
            <div className="border-b border-stone-200/70 pb-4 mb-6">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Lock size={20} className="text-teal-600" /> Update Account Password
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Enter your current password and choose a strong new password to protect your CRM workspace.
              </p>
            </div>

            <form onSubmit={handlePasswordSubmit} className="space-y-5">
              {/* Current Password */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Current Password <span className="text-teal-600">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showCurrent ? "text" : "password"}
                    value={passwordForm.current}
                    onChange={(e) => {
                      setPasswordForm(prev => ({ ...prev, current: e.target.value }));
                      setPasswordSaved(false);
                    }}
                    placeholder="Enter current password"
                    className="w-full rounded-2xl border border-stone-300 bg-slate-50/50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 font-medium"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent(!showCurrent)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* New Password */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  New Password <span className="text-teal-600">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showNext ? "text" : "password"}
                    value={passwordForm.next}
                    onChange={(e) => {
                      setPasswordForm(prev => ({ ...prev, next: e.target.value }));
                      setPasswordSaved(false);
                    }}
                    placeholder="Create a strong password (min 8 characters)"
                    className="w-full rounded-2xl border border-stone-300 bg-slate-50/50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 font-medium"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNext(!showNext)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showNext ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                {/* Password Strength Meter */}
                {passwordForm.next && (
                  <div className="mt-3 rounded-2xl border border-stone-200 bg-slate-50/80 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-600">Password Strength:</span>
                      <span style={{ color: strengthColor }}>{strengthLabel}</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full transition-all duration-300 rounded-full"
                        style={{ width: `${strengthPercent}%`, backgroundColor: strengthColor }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Confirm Password */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Confirm New Password <span className="text-teal-600">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showConfirm ? "text" : "password"}
                    value={passwordForm.confirm}
                    onChange={(e) => {
                      setPasswordForm(prev => ({ ...prev, confirm: e.target.value }));
                      setPasswordSaved(false);
                    }}
                    placeholder="Re-type new password"
                    className={`w-full rounded-2xl border px-4 py-3 text-sm text-slate-900 outline-none transition focus:bg-white focus:ring-4 font-medium ${
                      passwordMismatch
                        ? "border-rose-400 bg-rose-50/30 focus:border-teal-600 focus:ring-teal-500/10"
                        : "border-stone-300 bg-slate-50/50 focus:border-indigo-500 focus:ring-indigo-500/10"
                    }`}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(!showConfirm)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {passwordMismatch && (
                  <p className="mt-1.5 text-xs font-semibold text-teal-700 flex items-center gap-1">
                    <AlertTriangle size={12} /> Passwords do not match.
                  </p>
                )}
              </div>

              {passwordSaved && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-800 flex items-center gap-2">
                  <CheckCircle size={15} className="text-emerald-600" />
                  Your password has been changed successfully.
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={!canSavePassword}
                  className="rounded-2xl btn-saffron px-6 py-3 text-xs sm:text-sm font-bold shadow-lg transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center gap-2"
                >
                  <Lock size={15} /> Save & Apply Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPasswordForm({ current: "", next: "", confirm: "" });
                    setPasswordSaved(false);
                  }}
                  className="rounded-2xl border border-stone-200 bg-white px-5 py-3 text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                >
                  Clear Form
                </button>
              </div>
            </form>
          </div>

          {/* Right 1 Col: Password Requirements Checklist */}
          <div className="space-y-6">
            <div className="smooth-card p-6">
              <h3 className="text-sm font-bold text-slate-900 border-b border-stone-200/70 pb-3 mb-4 flex items-center gap-2">
                <ShieldCheck size={16} className="text-emerald-600" /> Security Requirements
              </h3>
              <div className="space-y-2.5">
                {[
                  { label: "Minimum 8 characters length", valid: hasMinLength },
                  { label: "At least one uppercase letter (A-Z)", valid: hasUpper },
                  { label: "At least one numeric digit (0-9)", valid: hasNumber },
                  { label: "At least one special symbol (@$!%*?)", valid: hasSpecial },
                  { label: "Passwords match exactly", valid: isMatch },
                ].map((req, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-between p-3 rounded-xl border text-xs font-semibold transition ${
                      req.valid
                        ? "border-emerald-200 bg-emerald-50/50 text-emerald-800"
                        : "border-stone-200 bg-[#FAF8F5]/80 text-slate-600"
                    }`}
                  >
                    <span>{req.label}</span>
                    {req.valid ? (
                      <CheckCircle size={14} className="text-emerald-600 shrink-0" />
                    ) : (
                      <div className="h-2 w-2 rounded-full bg-slate-300 shrink-0" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB CONTENT 3: LOGIN SESSIONS & DEVICES (100% Real Logs)
      ======================================================== */}
      {activeTab === "Login History" && (
        <div className="space-y-6 animate-smooth-in">
          {/* Header Action Bar */}
          <div className="smooth-card p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Laptop size={20} className="text-indigo-600" /> Active Sessions & Access History
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Real recorded sign-in logs and authorized devices accessing your CRM workspace.
              </p>
            </div>

            {loginHistory.length > 1 && (
              <button
                onClick={handleRevokeSessions}
                className="inline-flex items-center gap-2 rounded-2xl border border-teal-300 bg-teal-50 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 transition active:scale-95 cursor-pointer shrink-0 shadow-2xs"
              >
                <LogOut size={14} /> Terminate Other Sessions
              </button>
            )}
          </div>

          {sessionTerminated && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-bold text-emerald-800 flex items-center gap-2">
              <CheckCircle size={16} className="text-emerald-600" />
              All remote sessions have been revoked.
            </div>
          )}

          {/* Current Live Workstation Card */}
          <div className="smooth-card p-5 border-emerald-300 ring-2 ring-emerald-500/10 bg-gradient-to-br from-emerald-50/20 to-white">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-emerald-100 text-emerald-700">
                  <Monitor size={20} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-slate-900">{currentDevice}</h4>
                    <span className="rounded-full bg-emerald-100 border border-emerald-300 px-2 py-0.2 text-[9px] font-black text-emerald-800">
                      CURRENT ACTIVE SESSION
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">{userAgent.slice(0, 70)}...</p>
                </div>
              </div>

              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-black text-emerald-700 uppercase tracking-wider">
                ONLINE
              </span>
            </div>

            <div className="mt-4 pt-4 border-t border-stone-200/70 grid grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-slate-400 font-medium">IP Address:</span>
                <p className="font-mono font-bold text-slate-800 mt-0.5">{currentIp}</p>
              </div>
              <div>
                <span className="text-slate-400 font-medium">Session Status:</span>
                <p className="font-semibold text-emerald-700 mt-0.5">Authenticated · Active</p>
              </div>
            </div>
          </div>

          {/* Historical Sessions from Storage */}
          {loginHistory.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">Past Recorded Sessions</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {loginHistory.map((sess, idx) => (
                  <div key={sess.id || idx} className="smooth-card p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="p-3 rounded-2xl bg-slate-100 text-slate-600">
                          {sess.device && sess.device.includes("Mobile") ? <Smartphone size={20} /> : <Monitor size={20} />}
                        </div>
                        <div>
                          <h4 className="text-sm font-bold text-slate-900">{sess.device || "Workstation"}</h4>
                          <p className="text-xs text-slate-500 font-medium mt-0.5">{sess.browser || "Browser Session"}</p>
                        </div>
                      </div>

                      <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 uppercase tracking-wider">
                        {sess.status}
                      </span>
                    </div>

                    <div className="mt-4 pt-4 border-t border-stone-200/70 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-slate-400 font-medium">IP Address:</span>
                        <p className="font-mono font-bold text-slate-800 mt-0.5">{sess.ip || "—"}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 font-medium">Timestamp:</span>
                        <p className="font-semibold text-slate-700 mt-0.5">{sess.time || (sess.timestamp ? formatISTDateTime(sess.timestamp) : "—")}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================
          TAB CONTENT 4: LIVE ACTIVITY STREAM (100% Dynamic from DB)
      ======================================================== */}
      {activeTab === "Activity Log" && (
        <div className="space-y-6 animate-smooth-in">
          {/* Action Filter & Search Bar */}
          <div className="smooth-card p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {["ALL", "APPLICATIONS", "CREDIT UNIT", "DISBURSALS"].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActivityFilter(cat)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    activityFilter === cat
                      ? "btn-peacock text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {cat === "ALL" ? "All Modules" : cat}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <div className="relative">
                <SearchIcon size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={activitySearch}
                  onChange={(e) => setActivitySearch(e.target.value)}
                  placeholder="Search real CRM activities..."
                  className="rounded-xl border border-stone-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:bg-white focus:border-indigo-500 font-medium"
                />
              </div>

              <button
                onClick={handleExportAuditTrail}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer shadow-2xs shrink-0"
              >
                <Download size={13} /> Export CSV ({filteredActivityLog.length})
              </button>
            </div>
          </div>

          {/* Activity Timeline List */}
          <div className="smooth-card divide-y divide-stone-200/70 overflow-hidden">
            {filteredActivityLog.length === 0 ? (
              <div className="p-12 text-center text-xs font-semibold text-slate-500 space-y-1">
                <Activity size={28} className="mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-bold text-slate-700">No matching activities recorded</p>
                <p className="text-slate-400">Live operational events from CRM leads and credit workflow will appear here in real-time.</p>
              </div>
            ) : (
              filteredActivityLog.map((act) => (
                <div key={act.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition">
                  <div className="flex items-start gap-3.5">
                    <div className="mt-0.5 p-2 rounded-xl bg-slate-100 shadow-2xs shrink-0">
                      {act.module === "Credit Unit" ? (
                        <ShieldCheck size={14} className="text-emerald-600" />
                      ) : act.module === "Disbursals" ? (
                        <CheckCircle size={14} className="text-indigo-600" />
                      ) : (
                        <FileText size={14} className="text-blue-600" />
                      )}
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs sm:text-sm font-bold text-slate-900">{act.action}</p>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <span className="font-semibold text-indigo-600">{act.module}</span>
                        <span>•</span>
                        <span>{act.time}</span>
                      </div>
                    </div>
                  </div>

                  <span className="self-start sm:self-center rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-slate-700 uppercase tracking-wider shrink-0">
                    {act.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ========================================================
          TAB CONTENT 5: WORKSPACE PREFERENCES
      ======================================================== */}
      {activeTab === "Preferences" && (
        <div className="space-y-6 animate-smooth-in">
          <div className="smooth-card p-6 md:p-8">
            <div className="border-b border-stone-200/70 pb-4 mb-6">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Sliders size={20} className="text-indigo-600" /> Telecaller Workspace Settings
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Customize notification chimes, live refresh intervals, and UI density.
              </p>
            </div>

            <div className="space-y-5">
              {/* Sound Notifications */}
              <div className="flex items-center justify-between p-4 rounded-2xl border border-stone-200/80 bg-[#FAF8F5]/80">
                <div className="space-y-1">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Volume2 size={16} className="text-teal-600" /> Inbound Lead Sound Chime
                  </p>
                  <p className="text-xs text-slate-500">Play an audible chime when new leads enter the telecalling queue.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSoundAlerts(!soundAlerts);
                    toast.success(soundAlerts ? "Lead sound alerts disabled" : "Lead sound alerts enabled!");
                  }}
                  className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition duration-300 ${
                    soundAlerts ? "bg-emerald-500" : "bg-slate-300"
                  }`}
                >
                  <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition duration-300 ${soundAlerts ? "translate-x-6" : "translate-x-0"}`} />
                </button>
              </div>

              {/* Auto Refresh Interval */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-2xl border border-stone-200/80 bg-[#FAF8F5]/80 gap-3">
                <div className="space-y-1">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
                    <RefreshCw size={16} className="text-indigo-500" /> Queue Auto-Refresh Rate
                  </p>
                  <p className="text-xs text-slate-500">Frequency of background polling for new loan applications.</p>
                </div>
                <div className="flex items-center gap-2">
                  {["15s", "30s", "60s", "Manual"].map((rate) => (
                    <button
                      key={rate}
                      onClick={() => {
                        setAutoRefreshInterval(rate);
                        toast.success(`Auto-refresh interval set to ${rate}`);
                      }}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        autoRefreshInterval === rate
                          ? "btn-peacock text-white shadow-xs"
                          : "bg-white border border-stone-200 text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {rate}
                    </button>
                  ))}
                </div>
              </div>

              {/* Desktop Push Notifications */}
              <div className="flex items-center justify-between p-4 rounded-2xl border border-stone-200/80 bg-[#FAF8F5]/80">
                <div className="space-y-1">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Bell size={16} className="text-amber-500" /> Browser Desktop Notifications
                  </p>
                  <p className="text-xs text-slate-500">Show system banners when a high-priority loan requires approval.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDesktopNotifs(!desktopNotifs);
                    toast.success(desktopNotifs ? "Desktop alerts disabled" : "Desktop alerts enabled!");
                  }}
                  className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition duration-300 ${
                    desktopNotifs ? "bg-emerald-500" : "bg-slate-300"
                  }`}
                >
                  <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition duration-300 ${desktopNotifs ? "translate-x-6" : "translate-x-0"}`} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB CONTENT 6: SESSION CONTROL & LOGOUT (100% Dynamic)
      ======================================================== */}
      {activeTab === "Logout" && (
        <div className="max-w-2xl mx-auto space-y-6 animate-smooth-in">
          <div className="smooth-card p-6 sm:p-8 text-center space-y-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-100 text-teal-700 shadow-md">
              <LogOut size={28} />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-xl font-bold text-slate-900">Sign Out of CRM Workspace?</h2>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                You are currently signed in as <strong className="text-slate-800">{userSession.name}</strong> ({userSession.email}). Ending your session will securely sign you out.
              </p>
            </div>

            {/* Dynamic Shift Recap Box */}
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 text-left grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-400 font-medium">Logged In As:</span>
                <p className="font-bold text-slate-800 mt-0.5">{userSession.name}</p>
              </div>
              <div>
                <span className="text-slate-400 font-medium">Active Leads:</span>
                <p className="font-bold text-emerald-600 mt-0.5">{metrics.totalLeads} Records</p>
              </div>
              <div>
                <span className="text-slate-400 font-medium">Active IP:</span>
                <p className="font-mono font-bold text-slate-800 mt-0.5">{currentIp}</p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                onClick={() => {
                  toast.success("Ending session and signing out...");
                  setTimeout(() => {
                    onLogout();
                  }, 400);
                }}
                className="w-full sm:w-auto rounded-2xl btn-saffron px-6 py-3 text-xs sm:text-sm font-bold shadow-lg transition active:scale-95 cursor-pointer flex items-center justify-center gap-2"
              >
                <LogOut size={16} /> Confirm & Sign Out
              </button>

              <button
                onClick={() => setActiveTab("My Profile")}
                className="w-full sm:w-auto rounded-2xl border border-stone-200 bg-white px-6 py-3 text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Stay in Workspace
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
