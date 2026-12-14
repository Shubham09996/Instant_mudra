import React, { useState, useEffect, useCallback, useRef } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line } from "recharts";
import { TrendingUp, Users, IndianRupee, Clock, CheckCircle, AlertCircle, Activity, FileText, Bell, PhoneCall, CalendarClock, FileCheck2, BarChart3, Link2, Share2, RefreshCw, Radio, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { BLUE, GREEN, BLUE_DARK, GREEN_DARK } from "./data";
import type { Loan } from "./data";
import { ReferralLinkModal } from "../components/ui/ReferralLinkModal";
import { apiFetch } from "../utils/api";

function fmt(n: number | string | undefined | null) {
  const num = typeof n === "number" ? n : parseFloat(String(n || 0)) || 0;
  if (num === 0) return "₹0";
  return num >= 100000 ? `₹${(num / 100000).toFixed(1)}L` : `₹${num.toLocaleString("en-IN")}`;
}

function StatCard({ icon, label, value, sub, accent }: { icon: React.ReactNode; label: string; value: string; sub?: string; accent: string }) {
  return (
    <div className="bg-white/95 rounded-2xl border border-[#e8e3da]/80 p-4 flex items-start gap-3.5 shadow-[0_2px_12px_-3px_rgba(44,38,28,0.035)] hover:shadow-[0_16px_36px_-8px_rgba(44,38,28,0.075)] hover:border-[#d6cebf] transition-all duration-300 min-h-[104px] relative overflow-hidden group hover:-translate-y-1.5 cursor-default">
      {/* Gentle warm ambient glow matching accent on hover */}
      <div className="absolute -right-8 -top-8 w-24 h-24 rounded-full blur-2xl opacity-0 group-hover:opacity-40 transition-opacity duration-500 pointer-events-none" style={{ backgroundColor: accent }} />
      <div className="p-2.5 rounded-xl flex-shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-1 relative z-10" style={{ backgroundColor: accent + "12", border: `1px solid ${accent}22` }}>
        <div style={{ color: accent }}>{icon}</div>
      </div>
      <div className="min-w-0 flex-1 relative z-10">
        <p className="text-[11px] text-stone-500 font-extrabold uppercase tracking-wider truncate">{label}</p>
        <p className="text-2xl font-black mt-1 text-stone-900 tracking-tight">{value}</p>
        {sub && <p className="text-xs text-stone-400 mt-1 font-medium truncate">{sub}</p>}
      </div>
    </div>
  );
}

function StatusProgress({ label, count, percent, color }: { label: string; count: number; percent: number; color: string }) {
  const safePercent = isNaN(percent) ? 0 : Math.min(100, Math.max(0, percent));
  return (
    <div className="bg-white/95 border border-[#e8e3da]/80 rounded-2xl p-4.5 shadow-[0_2px_12px_-3px_rgba(44,38,28,0.035)] hover:shadow-[0_16px_36px_-8px_rgba(44,38,28,0.075)] hover:border-[#d6cebf] hover:-translate-y-1 transition-all duration-300 group cursor-default">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-stone-600 font-extrabold uppercase tracking-wider">{label}</p>
        <p className="text-base font-black transition-transform duration-300 group-hover:scale-105" style={{ color }}>{count}</p>
      </div>
      <div className="mt-3.5 h-2 rounded-full bg-[#f4f0e8] overflow-hidden p-0.5">
        <div className="h-full rounded-full transition-all duration-700 ease-out shadow-xs" style={{ width: `${safePercent}%`, backgroundColor: color }} />
      </div>
      <div className="mt-2.5 flex items-center justify-between">
        <span className="text-[11px] font-semibold text-stone-400">{safePercent.toFixed(0)}% of total applications</span>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#faf7f2] text-stone-600 border border-[#e8e3da]">Live status</span>
      </div>
    </div>
  );
}

export default function DashboardPage({ onViewLoan }: { onViewLoan: (loan: Loan) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [referralModalOpen, setReferralModalOpen] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  const tcReferralCode = data?.referralInfo?.referralCode || (() => {
    try {
      const raw = sessionStorage.getItem("telecaller_user") || localStorage.getItem("telecaller_user");
      if (raw) {
        const u = JSON.parse(raw);
        return u.referralCode || u.referral_code || `TC-${(u.name || "TC").replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 4)}${u.id || ""}`;
      }
    } catch (_) {}
    return "TC-AGENT";
  })();

  const isFetchingRef = useRef(false);

  const fetchData = useCallback(async (isManual = false) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    if (isManual) setRefreshing(true);
    try {
      const res = await apiFetch('/telecaller/dashboard');
      const json = await res.json();
      if (json.status === 'success' && json.data) {
        setData(json.data);
        setLastUpdated(new Date());
      }
    } catch (err) {
      console.error("Failed to fetch dynamic dashboard data", err);
    } finally {
      isFetchingRef.current = false;
      setLoading(false);
      if (isManual) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();

    // Live background polling debounced to 60s with mutex guard and hidden-tab skip
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchData(false);
    }, 60000);

    return () => clearInterval(interval);
  }, [fetchData]);

  if (loading && !data) {
    return (
      <div className="p-8 space-y-6 animate-pulse">
        <div className="flex items-center justify-between pb-2 border-b border-[#e8e3da]/80">
          <div className="space-y-2">
            <div className="h-7 w-64 bg-stone-200/80 rounded-xl"></div>
            <div className="h-4 w-44 bg-stone-200/60 rounded-lg"></div>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-9 w-28 bg-stone-200/80 rounded-xl"></div>
            <div className="h-9 w-32 bg-stone-200/80 rounded-xl"></div>
          </div>
        </div>

        {/* 8 Metric Cards Skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="bg-white/95 rounded-2xl border border-[#e8e3da]/80 p-4 min-h-[104px] flex items-start gap-3.5 shadow-sm">
              <div className="w-11 h-11 rounded-xl bg-stone-200/70 flex-shrink-0"></div>
              <div className="flex-1 space-y-2">
                <div className="h-3 w-20 bg-stone-200/60 rounded"></div>
                <div className="h-6 w-24 bg-stone-200/80 rounded"></div>
                <div className="h-2.5 w-16 bg-stone-200/50 rounded"></div>
              </div>
            </div>
          ))}
        </div>

        {/* Charts Grid Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white/95 rounded-2xl border border-[#e8e3da]/80 p-6 min-h-[320px] shadow-sm">
            <div className="h-5 w-48 bg-stone-200/70 rounded mb-6"></div>
            <div className="h-56 bg-stone-100 rounded-xl flex items-center justify-center">
              <RefreshCw size={24} className="animate-spin text-teal-600/60" />
            </div>
          </div>
          <div className="bg-white/95 rounded-2xl border border-[#e8e3da]/80 p-6 min-h-[320px] shadow-sm">
            <div className="h-5 w-36 bg-stone-200/70 rounded mb-6"></div>
            <div className="h-56 bg-stone-100 rounded-xl flex items-center justify-center">
              <div className="w-24 h-24 rounded-full border-4 border-stone-200 border-t-teal-600 animate-spin"></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const leadStats = data?.leadStats || {};
  const appStats = data?.appStats || {};
  const charts = data?.charts || {
    monthlyDisbursement: data?.monthlyDisbursement || [],
    statusPieData: [
      { name: "Approved / Credit", value: Number(appStats.approved) || 0, color: "#16a34a" },
      { name: "Disbursed", value: Number(appStats.disbursed) || 0, color: "#2563eb" },
      { name: "Pending", value: Number(appStats.pending) || 0, color: "#eab308" },
      { name: "Rejected", value: Number(appStats.rejected) || 0, color: "#dc2626" }
    ],
    collectionTrend: data?.collectionTrend || []
  };
  const distributions = data?.distributions || {
    purposeDistribution: data?.purposeDistribution || [],
    topBranches: data?.topBranches || [],
    todaysAlerts: []
  };

  const todayLeads = Number(leadStats.todayLeads) || 0;
  const yesterdayLeads = Number(leadStats.yesterdayLeads) || 0;
  const thisWeekLeads = Number(leadStats.thisWeekLeads) || 0;
  const thisMonthLeads = Number(leadStats.thisMonthLeads) || 0;
  const totalLeads = Number(leadStats.totalLeads) || 0;

  const total = Number(appStats.total) || 0;
  const pending = Number(appStats.pending) || 0;
  const approved = Number(appStats.approved) || 0;
  const disbursed = Number(appStats.disbursed) || 0;
  const totalDisbAmt = Number(appStats.totalDisbAmt) || 0;
  const totalOutstanding = Number(appStats.totalOutstanding) || 0;

  const recent = data?.recentApplications || [];

  const m = data?.telecallerMetrics || {
    totalLeads: totalLeads,
    newLeads: thisWeekLeads || todayLeads,
    todaysFollowups: Number(data?.activity?.followupsPending) || 0,
    connectedCalls: Number(data?.activity?.connectedCalls) || 0,
    pendingDocuments: Number(data?.activity?.documentsPending) || 0,
    approvedFiles: approved,
    rejectedFiles: Number(appStats.rejected) || 0,
    todaysDisbursement: Number(data?.disbursement?.todaysDisbursement) || 0,
    collectionRate: data?.collection?.collectionRate || "100%",
    currentMonthYear: "Active",
    tasksPending: "0",
    tasksDueToday: 0
  };

  const telecallerMetrics = [
    { label: "Total Leads", value: String(m.totalLeads ?? totalLeads), sub: "Live leads", accent: BLUE },
    { label: "New Leads", value: String(m.newLeads ?? thisWeekLeads), sub: "This week", accent: GREEN },
    { label: "Today's Follow-ups", value: String(m.todaysFollowups ?? 0), sub: "Scheduled calls", accent: "#6b7280" },
    { label: "Connected Calls", value: String(m.connectedCalls ?? 0), sub: "Successful connects", accent: BLUE_DARK },
    { label: "Pending Documents", value: String(m.pendingDocuments ?? 0), sub: "Awaiting upload", accent: "#9ca3af" },
    { label: "Sent to Credit Files", value: String(m.approvedFiles ?? approved), sub: "Underwriting review", accent: GREEN_DARK },
    { label: "Rejected Files", value: String(m.rejectedFiles ?? (appStats.rejected || 0)), sub: "Need review", accent: "#475569" },
    { label: "Today's Disbursement", value: fmt(m.todaysDisbursement), sub: "Processed today", accent: "#cbd5e1" },
  ];

  const followUpItems = data?.followUpItems || [];
  const notificationItems = data?.notificationItems || [];
  const reportItems = data?.reportItems || [];

  const monthlyDisbursement = charts.monthlyDisbursement || [];
  const statusPieData = charts.statusPieData || [];
  const collectionTrend = charts.collectionTrend || [];

  return (
    <div className="space-y-5">

      {/* Live Sync Status Bar */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <span className="flex h-2.5 w-2.5 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
          </span>
          <span className="text-xs font-bold text-stone-600 uppercase tracking-wider">
            Live Telecaller Pipeline
          </span>
          <span className="text-[11px] text-stone-400 font-medium hidden sm:inline">
            • Auto-syncing real-time leads
          </span>
        </div>

        <button
          type="button"
          onClick={() => fetchData(true)}
          disabled={refreshing}
          className="flex items-center gap-1.5 px-3 py-1 bg-white border border-[#e8e3da] hover:border-[#d6cebf] rounded-xl text-xs font-bold text-stone-700 shadow-2xs hover:shadow-xs transition cursor-pointer"
        >
          <RefreshCw size={12} className={refreshing ? "animate-spin text-teal-600" : "text-stone-500"} />
          <span>{refreshing ? "Refreshing..." : "Refresh Data"}</span>
          <span className="text-[10px] text-stone-400 font-mono hidden md:inline">
            ({lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })})
          </span>
        </button>
      </div>

      {/* Telecaller Exclusive Referral Link Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-950 via-[#042f2e] to-slate-950 p-5 md:p-6 text-white border border-rose-500/20 shadow-xl shadow-teal-950/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="absolute top-0 right-0 w-80 h-80 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex items-start gap-4 relative z-10">
          <div className="p-3 bg-gradient-to-br from-teal-600 to-emerald-600 rounded-xl shadow-lg shadow-teal-950/40 shrink-0">
            <Link2 size={24} className="text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base md:text-lg font-black tracking-tight text-white">
                Generate Your Direct Customer Referral Link
              </h2>
              <span className="text-[10px] uppercase font-black px-2 py-0.5 rounded-full bg-rose-500/20 text-teal-300 border border-rose-400/30">
                100% Exclusively Assigned
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Share your personal agent link with customers. Any applicant who joins through your link will be routed <strong className="text-white font-bold">100% exclusively</strong> to your dashboard and cannot be accessed by other telecallers.
            </p>

            <div className="flex items-center gap-2.5 mt-3 flex-wrap">
              <span className="text-xs font-semibold text-slate-300">My Referral ID:</span>
              <span className="px-3 py-1 bg-gradient-to-r from-teal-500/30 to-emerald-500/30 border border-teal-400/50 rounded-xl font-mono font-black text-teal-200 text-xs tracking-wider shadow-inner">
                {tcReferralCode}
              </span>
              <button
                type="button"
                onClick={() => {
                  const baseSite = (import.meta as any).env?.VITE_PUBLIC_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '');
                  const url = data?.referralInfo?.applyLink || `${baseSite}/apply?ref=${tcReferralCode}`;
                  navigator.clipboard.writeText(url);
                  setCopiedRef(true);
                  toast.success(`Referral Link copied! (ID: ${tcReferralCode})`);
                  setTimeout(() => setCopiedRef(false), 2500);
                }}
                className="px-3 py-1 bg-white/10 hover:bg-white/20 active:scale-95 text-white font-bold text-xs rounded-xl transition border border-white/20 flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                {copiedRef ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                <span>{copiedRef ? "Copied Link!" : "Copy Link"}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 relative z-10 flex-wrap">
          <button
            type="button"
            onClick={() => {
              const baseSite = (import.meta as any).env?.VITE_PUBLIC_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '');
              const url = data?.referralInfo?.applyLink || `${baseSite}/apply?ref=${tcReferralCode}`;
              const text = encodeURIComponent(`Apply for an instant Personal Loan on Friendly Salary using my official agent referral link:\n${url}\n\nFast approval & instant disbursal!`);
              window.open(`https://wa.me/?text=${text}`, "_blank");
            }}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs rounded-xl shadow-lg transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Share2 size={14} /> WhatsApp
          </button>
          <button
            type="button"
            onClick={() => setReferralModalOpen(true)}
            className="px-4 py-2.5 bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 active:scale-95 text-white font-bold text-xs rounded-xl shadow-lg transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Link2 size={15} /> Referral Stats
          </button>
        </div>
      </div>

      <ReferralLinkModal isOpen={referralModalOpen} onClose={() => setReferralModalOpen(false)} />

      {/* Lead Summary Cards (Row 1) */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard icon={<Users size={18} />} label="Today Lead" value={String(todayLeads)} sub="Leads added today" accent={BLUE} />
        <StatCard icon={<CalendarClock size={18} />} label="Yesterday Lead" value={String(yesterdayLeads)} sub="Leads added yesterday" accent={GREEN} />
        <StatCard icon={<TrendingUp size={18} />} label="This Week Lead" value={String(thisWeekLeads)} sub="Leads this week" accent={BLUE_DARK} />
        <StatCard icon={<BarChart3 size={18} />} label="This Month Lead" value={String(thisMonthLeads)} sub="Leads this month" accent={GREEN_DARK} />
        <StatCard icon={<FileText size={18} />} label="Total Lead" value={String(totalLeads)} sub="All-time leads" accent="#6b7280" />
      </div>

      {/* Application Stat Cards (Row 2) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard icon={<Users size={18} />} label="Total Applications" value={String(total)} sub="All time" accent={BLUE} />
        <StatCard icon={<Clock size={18} />} label="Pending Review" value={String(pending)} sub="Needs attention" accent="#f59e0b" />
        <StatCard icon={<CheckCircle size={18} />} label="Disbursed Loans" value={String(disbursed)} sub={fmt(totalDisbAmt)} accent={GREEN} />
        <StatCard icon={<IndianRupee size={18} />} label="Outstanding Book" value={fmt(totalOutstanding)} sub="Active portfolio" accent={BLUE_DARK} />
      </div>

      {/* Live Status Progress (Row 3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <StatusProgress label="Pending" count={pending} percent={total > 0 ? (pending / total) * 100 : 0} color="#f59e0b" />
        <StatusProgress label="Sent to Credit" count={approved} percent={total > 0 ? (approved / total) * 100 : 0} color={BLUE} />
        <StatusProgress label="Disbursed" count={disbursed} percent={total > 0 ? (disbursed / total) * 100 : 0} color={GREEN} />
      </div>

      {/* Key Operational KPI Stat Cards (Row 4) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard icon={<CheckCircle size={18} />} label="Sent to Credit" value={String(approved)} sub="Underwriting review" accent={BLUE} />
        <StatCard icon={<AlertCircle size={18} />} label="Rejected" value={String(appStats.rejected || 0)} sub="All time" accent="#475569" />
        <StatCard icon={<Activity size={18} />} label="Collection Rate" value={m.collectionRate || "100%"} sub={m.currentMonthYear || "Active"} accent={GREEN_DARK} />
        <StatCard icon={<FileText size={18} />} label="Tasks Pending" value={String(m.tasksPending || "0")} sub={`Due today: ${m.tasksDueToday || 0}`} accent="#9ca3af" />
      </div>

      {/* Extended Telecaller Operational Metrics (Row 5) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {telecallerMetrics.map(metric => (
          <StatCard key={metric.label} icon={
            metric.label === "Total Leads" ? <Users size={18} /> :
              metric.label === "New Leads" ? <FileText size={18} /> :
                metric.label === "Today's Follow-ups" ? <CalendarClock size={18} /> :
                  metric.label === "Connected Calls" ? <PhoneCall size={18} /> :
                    metric.label === "Pending Documents" ? <FileCheck2 size={18} /> :
                      metric.label === "Sent to Credit Files" ? <CheckCircle size={18} /> :
                        metric.label === "Rejected Files" ? <AlertCircle size={18} /> :
                          <IndianRupee size={18} />
          } label={metric.label} value={metric.value} sub={metric.sub} accent={metric.accent} />
        ))}
      </div>

      {/* Follow-up Management, Notifications & Reports (Row 6) */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="bg-white/95 border border-[#e8e3da]/80 rounded-2xl p-5 shadow-[0_2px_12px_-3px_rgba(44,38,28,0.035)] hover:shadow-[0_16px_36px_-8px_rgba(44,38,28,0.075)] hover:border-[#d6cebf] hover:-translate-y-1 transition-all duration-300">
          <div className="flex items-center gap-2 mb-3.5">
            <div className="p-1.5 rounded-lg bg-teal-50 border border-teal-100/80 text-teal-600">
              <CalendarClock size={16} />
            </div>
            <h3 className="text-sm font-extrabold text-stone-900">Follow-up Management</h3>
          </div>
          <div className="space-y-2">
            {followUpItems.map((item: any) => (
              <div key={item.label} className="flex items-center justify-between rounded-xl border border-[#ece7de] bg-[#fbf9f5]/80 px-3.5 py-2.5 hover:bg-[#f5f1e8] hover:border-[#dcd5c7] hover:translate-x-0.5 transition-all duration-200 cursor-default">
                <div>
                  <p className="text-xs font-bold text-stone-800">{item.label}</p>
                  <p className="text-[11px] text-stone-400 font-medium">{item.note}</p>
                </div>
                <span className="text-sm font-black text-teal-600">{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white/95 border border-[#e8e3da]/80 rounded-2xl p-5 shadow-[0_2px_12px_-3px_rgba(44,38,28,0.035)] hover:shadow-[0_16px_36px_-8px_rgba(44,38,28,0.075)] hover:border-[#d6cebf] hover:-translate-y-1 transition-all duration-300">
          <div className="flex items-center gap-2 mb-3.5">
            <div className="p-1.5 rounded-lg bg-amber-50 border border-amber-100/80 text-amber-600">
              <Bell size={16} />
            </div>
            <h3 className="text-sm font-extrabold text-stone-900">Notifications</h3>
          </div>
          <div className="space-y-2">
            {notificationItems.map((item: any, idx: number) => (
              <div key={idx} className="rounded-xl border border-[#ece7de] bg-[#fbf9f5]/80 px-3.5 py-2.5 hover:bg-[#f5f1e8] hover:border-[#dcd5c7] hover:translate-x-0.5 transition-all duration-200 cursor-default">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-stone-800">{item.title}</p>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white shadow-2xs" style={{ backgroundColor: item.tag === "Rejected" ? "#0d9488" : (item.tag === "Sent to Credit" || item.tag === "Sent to Sanction") ? "#059669" : item.tag === "New" ? "#1e1b4b" : "#64748b" }}>{item.tag}</span>
                </div>
                <p className="text-[11px] text-stone-400 font-medium mt-1">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white/95 border border-[#e8e3da]/80 rounded-2xl p-5 shadow-[0_2px_12px_-3px_rgba(44,38,28,0.035)] hover:shadow-[0_16px_36px_-8px_rgba(44,38,28,0.075)] hover:border-[#d6cebf] hover:-translate-y-1 transition-all duration-300">
          <div className="flex items-center gap-2 mb-3.5">
            <div className="p-1.5 rounded-lg bg-indigo-50 border border-indigo-100/80 text-indigo-600">
              <BarChart3 size={16} />
            </div>
            <h3 className="text-sm font-extrabold text-stone-900">Telecaller Reports</h3>
          </div>
          <div className="space-y-2">
            {reportItems.map((item: any, idx: number) => (
              <div key={idx} className="flex items-center justify-between rounded-xl border border-[#ece7de] bg-[#fbf9f5]/80 px-3.5 py-2.5 hover:bg-[#f5f1e8] hover:border-[#dcd5c7] hover:translate-x-0.5 transition-all duration-200 cursor-default">
                <div>
                  <p className="text-xs font-bold text-stone-800">{item.title}</p>
                  <p className="text-[11px] text-stone-400 font-medium">{item.detail}</p>
                </div>
                <CheckCircle size={14} className="text-emerald-600" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Dynamic Charts Row (Row 7) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

        {/* Bar Chart - Monthly Disbursement */}
        <div className="md:col-span-2 bg-white/95 border border-[#e8e3da]/80 rounded-2xl p-5 shadow-[0_2px_12px_-3px_rgba(44,38,28,0.035)] hover:shadow-[0_16px_36px_-8px_rgba(44,38,28,0.075)] hover:border-[#d6cebf] transition-all duration-300">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-extrabold text-stone-900">Monthly Disbursement (₹ Lakhs)</h3>
            <span className="text-xs text-teal-700 font-bold bg-teal-50 border border-teal-200/80 px-2.5 py-0.5 rounded-full">Last 6 Months</span>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={monthlyDisbursement} barSize={28}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f2ede4" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#78716c' }} axisLine={{ stroke: '#e8e3da' }} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#78716c' }} axisLine={{ stroke: '#e8e3da' }} tickLine={false} />
              <Tooltip
                cursor={{ fill: 'rgba(225, 29, 72, 0.04)', radius: 6 }}
                contentStyle={{ borderRadius: '14px', border: '1px solid #e8e3da', backgroundColor: '#ffffff', boxShadow: '0 12px 28px -6px rgba(44, 38, 28, 0.12)' }}
                formatter={(v: any) => [`₹${v}L`, "Disbursed"]}
              />
              <Bar dataKey="amount" fill="#0d9488" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Pie Chart - Status Distribution */}
        <div className="bg-white/95 border border-[#e8e3da]/80 rounded-2xl p-5 shadow-[0_2px_12px_-3px_rgba(44,38,28,0.035)] hover:shadow-[0_16px_36px_-8px_rgba(44,38,28,0.075)] hover:border-[#d6cebf] transition-all duration-300">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-extrabold text-stone-900">Loan Status Mix</h3>
            <span className="text-xs text-stone-500 font-bold bg-[#faf7f2] border border-[#e8e3da] px-2 py-0.5 rounded-full">{total} Total</span>
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie data={statusPieData} cx="50%" cy="50%" innerRadius={48} outerRadius={70} dataKey="value" paddingAngle={3}>
                {statusPieData.map((entry: any, i: number) => <Cell key={i} fill={entry.color} stroke="#ffffff" strokeWidth={2} />)}
              </Pie>
              <Tooltip
                contentStyle={{ borderRadius: '14px', border: '1px solid #e8e3da', backgroundColor: '#ffffff', boxShadow: '0 12px 28px -6px rgba(44, 38, 28, 0.12)' }}
                formatter={(v: any) => [v, "Applications"]}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 mt-2">
            {statusPieData.map((d: any) => (
              <div key={d.name} className="flex items-center gap-1.5 bg-[#faf7f2] border border-[#f0ece3] px-2 py-1 rounded-lg">
                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: d.color }} />
                <span className="text-[11px] font-semibold text-stone-700 truncate">{d.name} ({d.value})</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Collection Trend (Row 8) */}
      <div className="bg-white/95 border border-[#e8e3da]/80 rounded-2xl p-5 shadow-[0_2px_12px_-3px_rgba(44,38,28,0.035)] hover:shadow-[0_16px_36px_-8px_rgba(44,38,28,0.075)] hover:border-[#d6cebf] transition-all duration-300">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-extrabold text-stone-900">Collection Rate Trend — {charts.currentMonthLong || charts.currentMonthYear || "Monthly"} (%)</h3>
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Live Recovery</span>
        </div>
        <ResponsiveContainer width="100%" height={160}>
          <LineChart data={collectionTrend}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f2ede4" />
            <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#78716c' }} axisLine={{ stroke: '#e8e3da' }} tickLine={false} />
            <YAxis domain={[60, 100]} tick={{ fontSize: 11, fill: '#78716c' }} axisLine={{ stroke: '#e8e3da' }} tickLine={false} />
            <Tooltip
              contentStyle={{ borderRadius: '14px', border: '1px solid #e8e3da', backgroundColor: '#ffffff', boxShadow: '0 12px 28px -6px rgba(44, 38, 28, 0.12)' }}
              formatter={(v: any) => [`${v}%`, "Collection Rate"]}
            />
            <Line type="monotone" dataKey="rate" stroke="#059669" strokeWidth={2.5} dot={{ r: 3.5, fill: '#059669', stroke: '#ffffff', strokeWidth: 1.5 }} activeDot={{ r: 5 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Recent Applications Table (Row 9) */}
      <div className="bg-white/95 border border-[#e8e3da]/80 rounded-2xl overflow-hidden shadow-[0_2px_12px_-3px_rgba(44,38,28,0.035)] hover:shadow-[0_16px_36px_-8px_rgba(44,38,28,0.075)] hover:border-[#d6cebf] transition-all duration-300">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#ece7de] bg-[#fbf9f5]/70">
          <h3 className="text-sm font-extrabold text-stone-900">Recent Applications</h3>
          <span className="text-xs font-semibold text-stone-500 bg-white px-2.5 py-0.5 rounded-full border border-[#e8e3da]">
            {recent.length} Applications Listed
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[600px]">
            <thead>
              <tr className="bg-[#f8f6f0]/80 border-b border-[#ece7de]">
                {["Application No", "Borrower", "Mobile", "Amount", "Status", "Applied On", "Action"].map(h => (
                  <th key={h} className="px-4 py-3 text-left font-bold text-stone-600 uppercase tracking-wider text-[11px] whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recent.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-stone-400 font-medium">
                    No applications recorded yet. Leads will appear dynamically.
                  </td>
                </tr>
              ) : (
                recent.map((loan: any, i: number) => (
                  <tr key={loan.id || i} className={`border-b border-[#f2ede4] hover:bg-[#faf7f2] transition-colors duration-150 ${i % 2 === 0 ? "bg-white" : "bg-[#fcfbf9]"}`}>
                    <td className="px-4 py-3 font-bold text-teal-600">{loan.id}</td>
                    <td className="px-4 py-3 font-bold text-stone-900">{loan.name}</td>
                    <td className="px-4 py-3 text-stone-600">{loan.mobile}</td>
                    <td className="px-4 py-3 text-stone-900 font-black">₹{Number(loan.loanAmount).toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3"><StatusBadge status={loan.status} /></td>
                    <td className="px-4 py-3 text-stone-500 whitespace-nowrap">{loan.appliedOn}</td>
                    <td className="px-4 py-3">
                      <button onClick={() => onViewLoan(loan)} className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 shadow-xs cursor-pointer hover:-translate-y-0.5 active:scale-95 transition-all duration-200">
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Purpose Distribution, Top Branches, Alerts (Row 10) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white/95 border border-[#e8e3da]/80 rounded-2xl p-5 shadow-[0_2px_12px_-3px_rgba(44,38,28,0.035)] hover:shadow-[0_16px_36px_-8px_rgba(44,38,28,0.075)] hover:border-[#d6cebf] hover:-translate-y-1 transition-all duration-300">
          <h3 className="text-sm font-extrabold mb-3 text-stone-900">Purpose Distribution</h3>
          {distributions.purposeDistribution.length === 0 ? (
            <p className="text-xs text-stone-400 py-3">No loan purpose data recorded</p>
          ) : (
            distributions.purposeDistribution.map((p: any) => (
              <div key={p.label} className="mb-2.5">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-stone-600 font-medium">{p.label}</span>
                  <span className="font-bold text-stone-900">{p.pct}%</span>
                </div>
                <div className="h-1.5 bg-[#f4f0e8] rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-all duration-500" style={{ width: `${p.pct}%`, backgroundColor: p.color || "#0d9488" }} />
                </div>
              </div>
            ))
          )}
        </div>

        <div className="bg-white/95 border border-[#e8e3da]/80 rounded-2xl p-5 shadow-[0_2px_12px_-3px_rgba(44,38,28,0.035)] hover:shadow-[0_16px_36px_-8px_rgba(44,38,28,0.075)] hover:border-[#d6cebf] hover:-translate-y-1 transition-all duration-300">
          <h3 className="text-sm font-extrabold mb-3 text-stone-900">Top Geographic Sources</h3>
          {distributions.topBranches.length === 0 ? (
            <p className="text-xs text-stone-400 py-3">No branch/city data recorded</p>
          ) : (
            distributions.topBranches.map((b: any, i: number) => (
              <div key={i} className="flex items-center justify-between py-2 border-b border-[#f2ede4] last:border-0 hover:bg-[#faf7f2] px-1 rounded-lg transition-colors">
                <div>
                  <p className="text-xs font-bold text-stone-800">{b.branch}</p>
                  <p className="text-[11px] text-stone-400 font-medium">{b.count} lead{b.count !== 1 ? 's' : ''}</p>
                </div>
                <span className="text-xs font-black text-teal-600">{b.amount}</span>
              </div>
            ))
          )}
        </div>

        <div className="bg-white/95 border border-[#e8e3da]/80 rounded-2xl p-5 shadow-[0_2px_12px_-3px_rgba(44,38,28,0.035)] hover:shadow-[0_16px_36px_-8px_rgba(44,38,28,0.075)] hover:border-[#d6cebf] hover:-translate-y-1 transition-all duration-300">
          <h3 className="text-sm font-extrabold mb-3 text-stone-900">Live System Alerts</h3>
          {distributions.todaysAlerts.length === 0 ? (
            <p className="text-xs text-stone-400 py-3">No active alerts</p>
          ) : (
            distributions.todaysAlerts.map((a: any, i: number) => (
              <div key={i} className="flex items-start gap-2.5 py-2 border-b border-[#f2ede4] last:border-0 hover:bg-[#faf7f2] px-1 rounded-lg transition-colors">
                <span className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0" style={{
                  backgroundColor: a.type === "error" ? "#0d9488" : a.type === "warn" ? "#f59e0b" : "#1e1b4b"
                }} />
                <p className="text-xs text-stone-700 font-medium">{a.msg}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; text: string; border: string }> = {
    "PENDING": { bg: "#fef3c7", text: "#d97706", border: "#fde68a" },
    "FOLLOW UP": { bg: "#eff6ff", text: "#2563eb", border: "#bfdbfe" },
    "SENT TO CREDIT": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe" },
    "SENT_TO_CREDIT": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe" },
    "CREDIT_IN_PROGRESS": { bg: "#eff6ff", text: "#1d4ed8", border: "#bfdbfe" },
    "CREDIT_APPROVED": { bg: "#f0fdf4", text: "#15803d", border: "#bbf7d0" },
    "SENT TO SANCTION": { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0" },
    "SENT_TO_SANCTION": { bg: "#ecfdf5", text: "#047857", border: "#a7f3d0" },
    "SANCTION_HOLD": { bg: "#fff7ed", text: "#c2410c", border: "#fed7aa" },
    "SANCTION HOLD": { bg: "#fff7ed", text: "#c2410c", border: "#fed7aa" },
    "DISBURSED": { bg: "#f0fdf4", text: "#16a34a", border: "#bbf7d0" },
    "REJECTED": { bg: "#fef2f2", text: "#dc2626", border: "#fecaca" },
    "CLOSED": { bg: "#f8fafc", text: "#475569", border: "#e2e8f0" },
    "DOCUMENT PENDING": { bg: "#fff7ed", text: "#ea580c", border: "#fed7aa" },
    "UNDER REVIEW": { bg: "#faf5ff", text: "#7c3aed", border: "#e9d5ff" },
    "SANCTIONED": { bg: "#f0f9ff", text: "#0284c7", border: "#bae6fd" },
    "SUBMITTED TO REVIEW": { bg: "#eef2ff", text: "#4f46e5", border: "#c7d2fe" },
    "COMPLETED": { bg: "#ecfdf5", text: "#059669", border: "#a7f3d0" },
    "TELECALLER_COMPLETED": { bg: "#ecfdf5", text: "#059669", border: "#a7f3d0" },
  };
  const normalized = String(status || '').trim().toUpperCase();
  const label = normalized && normalized !== 'NULL' && normalized !== 'UNDEFINED' ? normalized : 'FOLLOW UP';
  const style = map[label] || { bg: "#eff6ff", text: "#2563eb", border: "#bfdbfe" };

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase whitespace-nowrap border shadow-2xs"
      style={{ backgroundColor: style.bg, color: style.text, borderColor: style.border }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: style.text }} />
      {label}
    </span>
  );
}
