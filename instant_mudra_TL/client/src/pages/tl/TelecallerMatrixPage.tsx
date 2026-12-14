import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Users,
  Search,
  PhoneCall,
  BadgePercent,
  Coins,
  Wallet,
  Clock,
  ArrowRight,
  ShieldCheck,
  Activity,
  LayoutGrid,
  List,
  Calendar,
  CalendarDays,
  TrendingUp,
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { StaffMember, StaffRole, LiveStatus, StaffFunnelSummary, StaffFunnelMetrics } from '../../types/tl';
import { tlApi } from '../../services/tlApi';

interface TelecallerMatrixPageProps {
  telecallers?: any[];
  staff?: StaffMember[];
  isLoading: boolean;
  onSelectTelecallerLeads: (telecallerId: number) => void;
  onNavigateTab?: (tab: string, filter?: any) => void;
}

type PeriodPreset = 'today' | 'yesterday' | 'week' | 'month' | 'year' | 'custom' | 'all';

export const TelecallerMatrixPage: React.FC<TelecallerMatrixPageProps> = ({
  telecallers = [],
  staff: explicitStaff,
  isLoading: isInitialLoading,
  onSelectTelecallerLeads,
  onNavigateTab
}) => {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  // Real-Time Date Funnel State
  const [period, setPeriod] = useState<PeriodPreset>('today');
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const d = new Date();
    d.setHours(d.getHours() + 5);
    d.setMinutes(d.getMinutes() + 30);
    return d.toISOString().split('T')[0];
  });
  const [customEndDate, setCustomEndDate] = useState<string>(() => {
    const d = new Date();
    d.setHours(d.getHours() + 5);
    d.setMinutes(d.getMinutes() + 30);
    return d.toISOString().split('T')[0];
  });

  // Dedicated dynamic query for staff performance and date-wise pipeline funnel
  const {
    data: dynamicStaff,
    isLoading: isDynamicLoading,
    isFetching,
    refetch
  } = useQuery({
    queryKey: ['tl-staff-matrix-funnel', period, customStartDate, customEndDate, roleFilter],
    queryFn: () =>
      tlApi.getStaffMatrix({
        period,
        startDate: period === 'custom' ? customStartDate : undefined,
        endDate: period === 'custom' ? customEndDate : undefined,
        department: roleFilter !== 'ALL' ? roleFilter : undefined
      }),
    refetchInterval: 25000
  });

  const isSupervisorRole = (role?: string) => {
    const r = String(role || '').toUpperCase();
    return r.includes('LEADER') || r === 'TL' || r === 'ADMIN' || r === 'SUPERADMIN' || r.includes('MANAGER');
  };

  // Normalize data whether passed as staff or telecallers, strictly excluding supervisors
  const staffList: StaffMember[] = useMemo(() => {
    const base = dynamicStaff && dynamicStaff.length > 0
      ? dynamicStaff
      : (explicitStaff && explicitStaff.length > 0 ? explicitStaff : telecallers);

    return base
      .filter((t: any) => !isSupervisorRole(t.role))
      .map((t: any) => ({
        id: t.id,
        name: t.name,
        email: t.email,
        phone: t.phone || '',
        role: (t.role || 'TELECALLER').toUpperCase() as StaffRole,
        status: t.status || 'ACTIVE',
        branchId: t.branchId || 1,
        branchName: t.branchName || 'Assigned Branch',
        branchCode: t.branchCode || 'BR',
        liveStatus: (t.liveStatus || 'OFFLINE') as any,
        activeBreak: t.activeBreak || null,
        funnel: t.funnel || {
          period,
          startStage: (t.role === 'CREDIT' || t.role === 'UNDERWRITER')
            ? 'CREDIT'
            : (String(t.role).includes('SANCTION') ? 'SANCTION' : 'RM'),
          rmCases: 0,
          creditCases: 0,
          sanctionCases: 0,
          approvedCases: 0,
          sentToCredit: 0,
          sentToSanction: 0,
          disbursed: 0,
          creditConversionRate: 0,
          sanctionConversionRate: 0,
          disbursedConversionRate: 0,
          approvedConversionRate: 0
        },
        lastLoginAt: t.lastLogin || t.lastLoginAt || null,
        lastSeenAt: t.lastSeenAt || null,
        session: {
          loginAt: t.session?.loginAt || t.currentSessionLogin || null,
          lastHeartbeatAt: t.session?.lastHeartbeatAt || null,
          activeMinutes: t.session?.activeMinutes ?? Math.round(Number(t.session?.active_seconds || 0) / 60),
          idleMinutes: t.session?.idleMinutes ?? Math.round(Number(t.session?.idle_seconds || 0) / 60),
          ipAddress: t.session?.ipAddress || '-',
          deviceInfo: t.session?.deviceInfo || '-'
        },
        metrics: t.metrics || {
          assignedLeads: t.assignedLeadsCount || 0,
          pendingLeads: t.untouchedLeadsCount || 0,
          convertedLeads: t.disbursedLeadsCount || 0,
          callsToday: t.followupsToday?.calls || 0,
          talktimeMinutes: t.talktimeMinutes || 0,
          verifiedCount: t.verifiedCount || 0,
          camsGenerated: t.camsGenerated || 0,
          recoveredCash: t.recoveredCash || 0
        }
      }));
  }, [dynamicStaff, explicitStaff, telecallers, period]);

  // Aggregate Funnel Summary across floor
  const funnelSummary: StaffFunnelSummary = useMemo(() => {
    if ((dynamicStaff as any)?.funnelSummary) {
      return (dynamicStaff as any).funnelSummary;
    }
    if ((explicitStaff as any)?.funnelSummary) {
      return (explicitStaff as any).funnelSummary;
    }

    const totalRmCases = staffList.reduce((acc, s) => acc + (s.funnel?.rmCases || 0), 0);
    const totalSentToCredit = staffList.reduce((acc, s) => acc + (s.funnel?.sentToCredit || 0), 0);
    const totalSentToSanction = staffList.reduce((acc, s) => acc + (s.funnel?.sentToSanction || 0), 0);
    const totalDisbursed = staffList.reduce((acc, s) => acc + (s.funnel?.disbursed || 0), 0);

    return {
      period,
      startDate: period === 'custom' ? customStartDate : null,
      endDate: period === 'custom' ? customEndDate : null,
      totalRmCases,
      totalSentToCredit,
      totalSentToSanction,
      totalDisbursed,
      overallConversionRate: totalRmCases > 0 ? Math.round((totalDisbursed / totalRmCases) * 100) : 0
    };
  }, [dynamicStaff, explicitStaff, staffList, period, customStartDate, customEndDate]);

  const filteredStaff = useMemo(() => {
    return staffList.filter((s) => {
      const matchSearch =
        s.name.toLowerCase().includes(search.toLowerCase()) ||
        s.email.toLowerCase().includes(search.toLowerCase()) ||
        s.phone.includes(search);

      const sRole = String(s.role);
      const matchRole =
        roleFilter === 'ALL' ||
        sRole === roleFilter ||
        (roleFilter === 'FIELD' && sRole === 'COLLECTION') ||
        (roleFilter === 'COLLECTION' && sRole === 'FIELD') ||
        (roleFilter === 'ACCOUNTANT' && (sRole === 'ACCOUNTS' || sRole === 'ACCOUNTANT')) ||
        (roleFilter === 'ACCOUNTS' && (sRole === 'ACCOUNTANT' || sRole === 'ACCOUNTS'));

      const matchStatus =
        statusFilter === 'ALL' || s.liveStatus === statusFilter;

      return matchSearch && matchRole && matchStatus;
    });
  }, [staffList, search, roleFilter, statusFilter]);

  const formatInr = (amount?: number | null) => {
    const valid = Number(amount);
    const safeAmount = isNaN(valid) ? 0 : valid;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(safeAmount);
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'TELECALLER':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200 flex items-center gap-1">
            <PhoneCall className="w-3 h-3 text-teal-600" /> Telecaller
          </span>
        );
      case 'CREDIT':
      case 'UNDERWRITER':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-emerald-600" /> Credit Underwriter
          </span>
        );
      case 'SANCTION':
      case 'SANCTION_OFFICER':
      case 'SANCTION_MANAGER':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 text-teal-900 border border-teal-300 flex items-center gap-1">
            <BadgePercent className="w-3 h-3 text-teal-700" /> Sanction Officer
          </span>
        );
      case 'FIELD':
      case 'COLLECTION':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
            <Coins className="w-3 h-3 text-amber-600" /> Collection Officer
          </span>
        );
      case 'ACCOUNTANT':
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1">
            <Wallet className="w-3 h-3 text-emerald-600" /> Accountant
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-50 text-slate-700 border border-slate-200">
            {role}
          </span>
        );
    }
  };

  const getLiveStatusBadge = (status: LiveStatus, activeBreak?: any) => {
    switch (status) {
      case 'ON_BREAK':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
            </span>
            ☕ ON BREAK{activeBreak?.break_type ? ` · ${activeBreak.break_type}` : ''}
          </span>
        );
      case 'ONLINE':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-300 shadow-2xs">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            Active Online
          </span>
        );
      case 'IDLE':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-300 shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
            Idle / Away
          </span>
        );
      case 'OFFLINE':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            Logged Out
          </span>
        );
    }
  };

  const counts = useMemo(() => {
    const total = staffList.length;
    const online = staffList.filter((s) => s.liveStatus === 'ONLINE').length;
    const onBreak = staffList.filter((s) => s.liveStatus === 'ON_BREAK').length;
    const idle = staffList.filter((s) => s.liveStatus === 'IDLE').length;
    const offline = staffList.filter((s) => s.liveStatus === 'OFFLINE').length;
    return { total, online, onBreak, idle, offline };
  }, [staffList]);

  const isLoadingData = isInitialLoading || isDynamicLoading;

  const renderFunnelPipeline = (staff: StaffMember, f: StaffFunnelMetrics) => {
    const sRole = String(staff.role).toUpperCase();
    const isCredit = sRole === 'CREDIT' || sRole === 'UNDERWRITER' || f.startStage === 'CREDIT';
    const isSanction = sRole.includes('SANCTION') || f.startStage === 'SANCTION';

    if (isCredit) {
      const creditCount = f.creditCases ?? f.sentToCredit ?? 0;
      return (
        <div className="space-y-1">
          <div className="flex items-center gap-1 font-mono text-[11px]">
            {/* Credit Start */}
            <span
              className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-300 font-extrabold shadow-2xs"
              title={`Total Credit Cases assigned to ${staff.name} in ${period.toUpperCase()}`}
            >
              🛡️ {creditCount} Credit
            </span>
            <span className="text-slate-300">➔</span>
            {/* Sent to Sanction */}
            <span
              className={`px-2 py-0.5 rounded border font-bold ${
                (f.sentToSanction || 0) > 0
                  ? 'bg-teal-50 text-teal-900 border-teal-300'
                  : 'bg-slate-50 text-slate-400 border-slate-200'
              }`}
              title={`Forwarded to Sanction Desk (${f.sanctionConversionRate}% of Credit)`}
            >
              🏦 {f.sentToSanction || 0} Sanction
            </span>
            <span className="text-slate-300">➔</span>
            {/* Disbursed */}
            <span
              className={`px-2 py-0.5 rounded border font-black ${
                (f.disbursed || 0) > 0
                  ? 'bg-green-100 text-green-900 border-green-300 shadow-2xs'
                  : 'bg-slate-50 text-slate-400 border-slate-200'
              }`}
              title={`Successfully Disbursed (${f.disbursedConversionRate}% of Credit)`}
            >
              💰 {f.disbursed || 0} Disbursed
            </span>
          </div>
          <div className="text-[10px] font-mono text-slate-500 flex items-center gap-2">
            <span>Disbursed: <strong className="text-emerald-700 font-bold">{f.disbursedConversionRate}%</strong></span>
            <span>·</span>
            <span>To Sanction: <span className="text-slate-700">{f.sanctionConversionRate}%</span></span>
          </div>
        </div>
      );
    }

    if (isSanction) {
      const sanctionCount = f.sanctionCases ?? f.sentToSanction ?? 0;
      const approvedCount = f.approvedCases ?? f.sentToSanction ?? 0;
      return (
        <div className="space-y-1">
          <div className="flex items-center gap-1 font-mono text-[11px]">
            {/* Sanction Start */}
            <span
              className="px-2 py-0.5 rounded bg-teal-50 text-teal-900 border border-teal-300 font-extrabold shadow-2xs"
              title={`Total Sanction Cases assigned to ${staff.name} in ${period.toUpperCase()}`}
            >
              🏦 {sanctionCount} Sanction
            </span>
            <span className="text-slate-300">➔</span>
            {/* Approved */}
            <span
              className={`px-2 py-0.5 rounded border font-bold ${
                approvedCount > 0
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : 'bg-slate-50 text-slate-400 border-slate-200'
              }`}
              title={`Approved / Pushed to Accounts (${f.approvedConversionRate ?? 100}% of Sanction)`}
            >
              🧾 {approvedCount} Approved
            </span>
            <span className="text-slate-300">➔</span>
            {/* Disbursed */}
            <span
              className={`px-2 py-0.5 rounded border font-black ${
                (f.disbursed || 0) > 0
                  ? 'bg-green-100 text-green-900 border-green-300 shadow-2xs'
                  : 'bg-slate-50 text-slate-400 border-slate-200'
              }`}
              title={`Successfully Disbursed (${f.disbursedConversionRate}% of Sanction)`}
            >
              💰 {f.disbursed || 0} Disbursed
            </span>
          </div>
          <div className="text-[10px] font-mono text-slate-500 flex items-center gap-2">
            <span>Disbursed: <strong className="text-emerald-700 font-bold">{f.disbursedConversionRate}%</strong></span>
            <span>·</span>
            <span>Approval Rate: <span className="text-slate-700">{f.approvedConversionRate ?? 100}%</span></span>
          </div>
        </div>
      );
    }

    // Default: Telecaller / RM
    return (
      <div className="space-y-1">
        <div className="flex items-center gap-1 font-mono text-[11px]">
          {/* RM Start */}
          <span
            className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 font-bold"
            title={`Total RM cases assigned to ${staff.name} in ${period.toUpperCase()}`}
          >
            📁 {f.rmCases || 0} RM
          </span>
          <span className="text-slate-300">➔</span>
          {/* Credit */}
          <span
            className={`px-2 py-0.5 rounded border font-bold ${
              (f.sentToCredit || 0) > 0
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                : 'bg-slate-50 text-slate-400 border-slate-200'
            }`}
            title={`Sent to Credit Underwriting (${f.creditConversionRate}% of RM)`}
          >
            🛡️ {f.sentToCredit || 0} Credit
          </span>
          <span className="text-slate-300">➔</span>
          {/* Sanction */}
          <span
            className={`px-2 py-0.5 rounded border font-bold ${
              (f.sentToSanction || 0) > 0
                ? 'bg-teal-50 text-teal-900 border-teal-300'
                : 'bg-slate-50 text-slate-400 border-slate-200'
            }`}
            title={`Sent to Sanction Desk (${f.sanctionConversionRate}% of RM)`}
          >
            🏦 {f.sentToSanction || 0} Sanction
          </span>
          <span className="text-slate-300">➔</span>
          {/* Disbursed */}
          <span
            className={`px-2 py-0.5 rounded border font-black ${
              (f.disbursed || 0) > 0
                ? 'bg-green-100 text-green-900 border-green-300 shadow-2xs'
                : 'bg-slate-50 text-slate-400 border-slate-200'
            }`}
            title={`Successfully Disbursed (${f.disbursedConversionRate}% of RM)`}
          >
            💰 {f.disbursed || 0} Disbursed
          </span>
        </div>
        <div className="text-[10px] font-mono text-slate-500 flex items-center gap-2">
          <span>Conv: <strong className="text-emerald-700 font-bold">{f.disbursedConversionRate}%</strong></span>
          <span>·</span>
          <span>Credit: <span className="text-slate-700">{f.creditConversionRate}%</span></span>
          <span>·</span>
          <span>Sanction: <span className="text-slate-700">{f.sanctionConversionRate}%</span></span>
        </div>
      </div>
    );
  };

  const renderFunnelCardBox = (staff: StaffMember, f: StaffFunnelMetrics) => {
    const sRole = String(staff.role).toUpperCase();
    const isCredit = sRole === 'CREDIT' || sRole === 'UNDERWRITER' || f.startStage === 'CREDIT';
    const isSanction = sRole.includes('SANCTION') || f.startStage === 'SANCTION';

    if (isCredit) {
      const creditCount = f.creditCases ?? f.sentToCredit ?? 0;
      return (
        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/90 mb-3 space-y-1.5">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center justify-between">
            <span className="text-emerald-700 font-bold">Credit Underwriting Funnel</span>
            <span className="text-emerald-700 font-black">{f.disbursedConversionRate}% Disbursed</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center font-mono">
            <div className="p-1.5 rounded-lg bg-emerald-50 border border-emerald-200" title="Cases in Credit Desk">
              <div className="text-[9px] text-emerald-700 font-bold">Credit Cases</div>
              <div className="text-xs font-black text-emerald-900">{creditCount}</div>
            </div>
            <div className="p-1.5 rounded-lg bg-teal-50 border border-teal-200" title="Sent to Sanction Desk">
              <div className="text-[9px] text-teal-700 font-bold">To Sanction</div>
              <div className="text-xs font-black text-teal-900">{f.sentToSanction || 0}</div>
            </div>
            <div className="p-1.5 rounded-lg bg-green-50 border border-green-200" title="Disbursed">
              <div className="text-[9px] text-green-700 font-bold">Disbursed</div>
              <div className="text-xs font-black text-green-900">{f.disbursed || 0}</div>
            </div>
          </div>
        </div>
      );
    }

    if (isSanction) {
      const sanctionCount = f.sanctionCases ?? f.sentToSanction ?? 0;
      const approvedCount = f.approvedCases ?? f.sentToSanction ?? 0;
      return (
        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/90 mb-3 space-y-1.5">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center justify-between">
            <span className="text-teal-800 font-bold">Sanction Desk Funnel</span>
            <span className="text-emerald-700 font-black">{f.disbursedConversionRate}% Disbursed</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center font-mono">
            <div className="p-1.5 rounded-lg bg-teal-50 border border-teal-200" title="Cases in Sanction Desk">
              <div className="text-[9px] text-teal-700 font-bold">Sanction Cases</div>
              <div className="text-xs font-black text-teal-900">{sanctionCount}</div>
            </div>
            <div className="p-1.5 rounded-lg bg-emerald-50 border border-emerald-200" title="Approved Cases">
              <div className="text-[9px] text-emerald-700 font-bold">Approved</div>
              <div className="text-xs font-black text-emerald-900">{approvedCount}</div>
            </div>
            <div className="p-1.5 rounded-lg bg-green-50 border border-green-200" title="Disbursed">
              <div className="text-[9px] text-green-700 font-bold">Disbursed</div>
              <div className="text-xs font-black text-green-900">{f.disbursed || 0}</div>
            </div>
          </div>
        </div>
      );
    }

    // Default: Telecaller / RM
    return (
      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/90 mb-3 space-y-1.5">
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center justify-between">
          <span className="text-blue-800 font-bold">RM Lead Pipeline Funnel</span>
          <span className="text-emerald-700 font-black">{f.disbursedConversionRate}% Disbursed</span>
        </div>
        <div className="grid grid-cols-4 gap-1 text-center font-mono">
          <div className="p-1 rounded-lg bg-blue-50 border border-blue-200" title="Cases in RM">
            <div className="text-[9px] text-blue-700 font-bold">RM</div>
            <div className="text-xs font-black text-blue-900">{f.rmCases || 0}</div>
          </div>
          <div className="p-1 rounded-lg bg-emerald-50 border border-emerald-200" title="Sent to Credit Underwriting">
            <div className="text-[9px] text-emerald-700 font-bold">Credit</div>
            <div className="text-xs font-black text-emerald-900">{f.sentToCredit || 0}</div>
          </div>
          <div className="p-1 rounded-lg bg-teal-50 border border-teal-200" title="Sent to Sanction Desk">
            <div className="text-[9px] text-teal-700 font-bold">Sanction</div>
            <div className="text-xs font-black text-teal-900">{f.sentToSanction || 0}</div>
          </div>
          <div className="p-1 rounded-lg bg-green-50 border border-green-200" title="Disbursed">
            <div className="text-[9px] text-green-700 font-bold">Disbursed</div>
            <div className="text-xs font-black text-green-900">{f.disbursed || 0}</div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12 select-none">
      {/* ── Control Header & Date Funnel Filter Strip ── */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-teal-50 text-teal-800 border border-teal-200 flex items-center gap-1">
                <Activity className="w-3 h-3 text-teal-600" /> Live Branch Floor Radar
              </span>
              {isFetching && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                  <RefreshCw className="w-2.5 h-2.5 animate-spin text-amber-600" /> Syncing Live DB
                </span>
              )}
            </div>
            <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2 font-display">
              <Users className="w-5 h-5 text-teal-600" />
              Staff Performance &amp; Case Funnel Matrix
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live status, session timers, and real-time case pipeline conversion (RM ➔ Credit ➔ Sanction ➔ Disbursed)
            </p>
          </div>

          <div className="flex items-center gap-2.5 w-full md:w-auto">
            {/* Search Box */}
            <div className="relative flex-1 md:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search staff name or email..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-500 font-medium"
              />
            </div>

            {/* View Mode Switcher */}
            <div className="flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 text-slate-600">
              <button
                onClick={() => setViewMode('table')}
                title="Table View"
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  viewMode === 'table' ? 'bg-white text-teal-700 shadow-xs' : 'hover:text-slate-900'
                }`}
              >
                <List className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('cards')}
                title="Cards View"
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  viewMode === 'cards' ? 'bg-white text-teal-700 shadow-xs' : 'hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* ── Date Funnel Presets Bar (Today, Yesterday, Week, Month, Year, Custom, All) ── */}
        <div className="p-3 bg-slate-50/80 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-black text-slate-700 flex items-center gap-1 mr-1">
              <CalendarDays className="w-4 h-4 text-teal-600" /> Date Filter:
            </span>
            {[
              { id: 'today', label: '⚡ Today' },
              { id: 'yesterday', label: '⏪ Yesterday' },
              { id: 'week', label: '📅 This Week' },
              { id: 'month', label: '🗓️ This Month' },
              { id: 'year', label: '🏛️ This Year' },
              { id: 'custom', label: '🛠️ Custom Date' },
              { id: 'all', label: '♾️ All Time' }
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => setPeriod(p.id as PeriodPreset)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer flex items-center gap-1 ${
                  period === p.id
                    ? 'bg-teal-600 text-white shadow-sm ring-2 ring-teal-500/20'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Custom Date Pickers */}
          {period === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-teal-300 shadow-2xs">
              <div className="flex items-center gap-1.5 text-xs text-slate-600">
                <span className="font-bold text-[11px] text-slate-500">From:</span>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-slate-200 text-xs font-mono font-medium focus:ring-1 focus:ring-teal-500"
                />
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-600">
                <span className="font-bold text-[11px] text-slate-500">To:</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-slate-200 text-xs font-mono font-medium focus:ring-1 focus:ring-teal-500"
                />
              </div>
              <button
                onClick={() => refetch()}
                className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-xs font-bold hover:bg-teal-700 transition cursor-pointer shadow-2xs"
              >
                Apply
              </button>
            </div>
          )}
        </div>

        {/* Status Counter Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100">
          <div
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-2 rounded-xl border flex items-center justify-between cursor-pointer transition ${
              statusFilter === 'ALL' ? 'bg-slate-200/80 border-slate-400 shadow-xs' : 'bg-slate-50 border-slate-200/80 hover:bg-slate-100'
            }`}
          >
            <span className="text-[11px] font-bold text-slate-600">Total Supervised</span>
            <span className="text-sm font-black text-slate-900 font-mono">{counts.total} Staff</span>
          </div>
          <div
            onClick={() => setStatusFilter(statusFilter === 'ONLINE' ? 'ALL' : 'ONLINE')}
            className={`px-3 py-2 rounded-xl border flex items-center justify-between cursor-pointer transition ${
              statusFilter === 'ONLINE' ? 'bg-emerald-100 border-emerald-400 shadow-xs' : 'bg-emerald-50/70 border-emerald-200 hover:bg-emerald-100/60'
            }`}
          >
            <span className="text-[11px] font-bold text-emerald-800 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Active Online
            </span>
            <span className="text-sm font-black text-emerald-900 font-mono">{counts.online} Staff</span>
          </div>
          <div
            onClick={() => setStatusFilter(statusFilter === 'ON_BREAK' ? 'ALL' : 'ON_BREAK')}
            className={`px-3 py-2 rounded-xl border flex items-center justify-between cursor-pointer transition ${
              statusFilter === 'ON_BREAK' ? 'bg-amber-100 border-amber-400 shadow-xs' : 'bg-amber-50/70 border-amber-200 hover:bg-amber-100/60'
            }`}
          >
            <span className="text-[11px] font-bold text-amber-900 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              ☕ On Break
            </span>
            <span className="text-sm font-black text-amber-950 font-mono">{counts.onBreak} Staff</span>
          </div>
          <div
            onClick={() => setStatusFilter(statusFilter === 'IDLE' ? 'ALL' : 'IDLE')}
            className={`px-3 py-2 rounded-xl border flex items-center justify-between cursor-pointer transition ${
              statusFilter === 'IDLE' ? 'bg-amber-100 border-amber-400 shadow-xs' : 'bg-amber-50/70 border-amber-200 hover:bg-amber-100/60'
            }`}
          >
            <span className="text-[11px] font-bold text-amber-800 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              Idle / Away
            </span>
            <span className="text-sm font-black text-amber-900 font-mono">{counts.idle} Staff</span>
          </div>
          <div
            onClick={() => setStatusFilter(statusFilter === 'OFFLINE' ? 'ALL' : 'OFFLINE')}
            className={`px-3 py-2 rounded-xl border flex items-center justify-between cursor-pointer transition ${
              statusFilter === 'OFFLINE' ? 'bg-slate-200 border-slate-400 shadow-xs' : 'bg-slate-100/70 border-slate-200 hover:bg-slate-200/60'
            }`}
          >
            <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
              Logged Out
            </span>
            <span className="text-sm font-black text-slate-600 font-mono">{counts.offline} Staff</span>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          {/* Department Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'ALL', label: 'All Departments' },
              { id: 'TELECALLER', label: '📞 Telecalling / RM' },
              { id: 'CREDIT', label: '🛡️ Credit Underwriting' },
              { id: 'SANCTION', label: '🏦 Sanction Desk' },
              { id: 'FIELD', label: '💰 Collections & Recovery' },
              { id: 'ACCOUNTANT', label: '🧾 Accounts & Payout' }
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setRoleFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  roleFilter === f.id
                    ? 'bg-teal-600 text-white shadow-xs font-bold'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-400 font-medium">Status:</span>
            {['ALL', 'ONLINE', 'ON_BREAK', 'IDLE', 'OFFLINE'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  statusFilter === st
                    ? 'bg-teal-900 text-white shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900 bg-slate-50'
                }`}
              >
                {st === 'ON_BREAK' ? '☕ On Break' : st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Floor Real-Time Case Lifecycle Summary Strip ── */}
      <div className="bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 rounded-3xl p-5 text-white border border-teal-500/30 shadow-lg">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/20 text-teal-300 border border-teal-500/40">
              <TrendingUp className="w-5 h-5 text-teal-300" />
            </div>
            <div>
              <h3 className="text-base font-black tracking-tight flex items-center gap-2">
                Floor Real-Time Case Pipeline Funnel
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-teal-500/30 text-teal-200 border border-teal-400/40 uppercase">
                  {period === 'custom' ? `${customStartDate} → ${customEndDate}` : period.toUpperCase()}
                </span>
                {isFetching && (
                  <RefreshCw className="w-3.5 h-3.5 text-teal-400 animate-spin" />
                )}
              </h3>
              <p className="text-xs text-teal-200/70">
                Live lifecycle metrics: RM Cases ➔ Sent to Credit ➔ Sent to Sanction ➔ Disbursed Payouts
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => refetch()}
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/20 text-white transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
              title="Refresh real-time funnel data from database"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              <span>Sync Live DB</span>
            </button>
          </div>
        </div>

        {/* 4 Funnel Stages + Conversion Rate */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {/* Stage 1: RM Cases */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-3 backdrop-blur-sm">
            <div className="text-[10px] font-extrabold text-blue-200 uppercase tracking-wider flex items-center justify-between">
              <span>1. Cases in RM</span>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-400/30">Total Pool</span>
            </div>
            <div className="text-2xl font-black text-white font-mono mt-1.5">
              {funnelSummary.totalRmCases}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Assigned to Telecallers / RMs</div>
          </div>

          {/* Stage 2: Sent to Credit */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-3 backdrop-blur-sm">
            <div className="text-[10px] font-extrabold text-emerald-200 uppercase tracking-wider flex items-center justify-between">
              <span>2. Sent to Credit</span>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 font-bold">
                {funnelSummary.totalRmCases > 0 ? `${Math.round((funnelSummary.totalSentToCredit / funnelSummary.totalRmCases) * 100)}%` : '0%'}
              </span>
            </div>
            <div className="text-2xl font-black text-emerald-300 font-mono mt-1.5">
              {funnelSummary.totalSentToCredit}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Pushed for Underwriting</div>
          </div>

          {/* Stage 3: Sent to Sanction */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-3 backdrop-blur-sm">
            <div className="text-[10px] font-extrabold text-teal-200 uppercase tracking-wider flex items-center justify-between">
              <span>3. Sent to Sanction</span>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-400/30 font-bold">
                {funnelSummary.totalRmCases > 0 ? `${Math.round((funnelSummary.totalSentToSanction / funnelSummary.totalRmCases) * 100)}%` : '0%'}
              </span>
            </div>
            <div className="text-2xl font-black text-teal-300 font-mono mt-1.5">
              {funnelSummary.totalSentToSanction}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Approved &amp; In Sanction Desk</div>
          </div>

          {/* Stage 4: Disbursed */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-3 backdrop-blur-sm">
            <div className="text-[10px] font-extrabold text-green-200 uppercase tracking-wider flex items-center justify-between">
              <span>4. Disbursed</span>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-green-500/20 text-green-300 border border-green-400/30 font-black">
                {funnelSummary.totalRmCases > 0 ? `${Math.round((funnelSummary.totalDisbursed / funnelSummary.totalRmCases) * 100)}%` : '0%'}
              </span>
            </div>
            <div className="text-2xl font-black text-green-400 font-mono mt-1.5">
              {funnelSummary.totalDisbursed}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">Completed Payout / Closed</div>
          </div>

          {/* Stage 5: Overall Floor Conversion */}
          <div className="bg-gradient-to-br from-teal-500/20 to-emerald-500/20 border border-teal-400/40 rounded-2xl p-3">
            <div className="text-[10px] font-extrabold text-teal-100 uppercase tracking-wider flex items-center justify-between">
              <span>Floor Conversion</span>
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            </div>
            <div className="text-2xl font-black text-amber-300 font-mono mt-1.5">
              {funnelSummary.overallConversionRate}%
            </div>
            <div className="text-[11px] text-teal-200/80 mt-0.5">Disbursal Velocity Rate</div>
          </div>
        </div>
      </div>

      {/* Staff View: Cards or Table */}
      {viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredStaff.map((staff) => {
            const m = staff.metrics || {};
            const f = staff.funnel;
            return (
              <div
                key={staff.id}
                className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs hover:border-teal-400 hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-teal-50 border border-teal-200 text-teal-800 font-bold flex items-center justify-center text-sm flex-shrink-0">
                        {staff.name.substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-extrabold text-slate-900 text-sm leading-tight">
                          {staff.name}
                        </div>
                        <div className="text-[11px] text-slate-500">{staff.email}</div>
                      </div>
                    </div>
                    {getLiveStatusBadge(staff.liveStatus, staff.activeBreak)}
                  </div>

                  <div className="mb-3">{getRoleBadge(staff.role)}</div>

                  {/* Active Break Callout */}
                  {staff.activeBreak && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-xs mb-3 space-y-1">
                      <div className="flex justify-between items-center text-amber-900 font-bold">
                        <span className="flex items-center gap-1">☕ {staff.activeBreak.break_type} Break</span>
                        <span className="font-mono text-[10px] bg-amber-200/80 px-2 py-0.5 rounded-md border border-amber-300">
                          {staff.activeBreak.elapsed_seconds ? `${Math.floor(staff.activeBreak.elapsed_seconds / 60)}m ${staff.activeBreak.elapsed_seconds % 60}s` : 'Active'}
                        </span>
                      </div>
                      {staff.activeBreak.reason && (
                        <p className="text-[11px] text-amber-800 italic truncate" title={staff.activeBreak.reason}>
                          "{staff.activeBreak.reason}"
                        </p>
                      )}
                    </div>
                  )}

                  {/* Real-time Department-Specific Pipeline Funnel Box */}
                  {f && renderFunnelCardBox(staff, f)}

                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1.5 mb-3 font-mono">
                    <div className="flex justify-between text-slate-600">
                      <span>Active Duration:</span>
                      <span className="font-bold text-slate-900">{staff.session?.activeMinutes || 0}m</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Idle Duration:</span>
                      <span className="font-bold text-amber-700">{staff.session?.idleMinutes || 0}m</span>
                    </div>
                    {staff.session?.loginAt && (
                      <div className="flex justify-between text-slate-500 text-[10px]">
                        <span>First Login:</span>
                        <span>{new Date(staff.session.loginAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => onSelectTelecallerLeads(staff.id)}
                  className="w-full py-2 rounded-xl text-xs font-bold bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200 transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>Inspect Leads Desk</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3.5 px-4">Officer Name &amp; Department</th>
                  <th className="py-3.5 px-3">Live Status</th>
                  <th className="py-3.5 px-3">Session Activity</th>
                  <th className="py-3.5 px-4">Pipeline Funnel (Role-Specific Conversion)</th>
                  <th className="py-3.5 px-4">Department Metrics</th>
                  <th className="py-3.5 px-3">IP &amp; Device</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoadingData ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 font-medium">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="w-6 h-6 text-teal-500 animate-spin" />
                        <span>Loading real-time staff matrix &amp; funnel data from database...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredStaff.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 font-medium">
                      No staff members match the selected filters under your branch.
                    </td>
                  </tr>
                ) : (
                  filteredStaff.map((staff) => {
                    const m = staff.metrics || {};
                    const f = staff.funnel;
                    return (
                      <tr
                        key={staff.id}
                        className={`transition-colors ${
                          staff.liveStatus === 'ON_BREAK'
                            ? 'bg-amber-50/40 hover:bg-amber-50/70 border-l-4 border-l-amber-500'
                            : 'hover:bg-teal-50/20'
                        }`}
                      >
                        {/* Name & Role */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 font-bold flex items-center justify-center text-xs flex-shrink-0">
                              {staff.name.substring(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-extrabold text-slate-900 text-sm leading-tight">
                                {staff.name}
                              </div>
                              <div className="text-[11px] text-slate-500">{staff.email}</div>
                              <div className="mt-1 flex items-center gap-1.5">
                                {getRoleBadge(staff.role)}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Live Status */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          {getLiveStatusBadge(staff.liveStatus, staff.activeBreak)}
                        </td>

                        {/* Session Activity Timers */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          {staff.activeBreak ? (
                            <div className="flex flex-col gap-0.5 font-mono">
                              <div className="flex items-center gap-1 text-[11px] font-bold text-amber-900 bg-amber-100/90 px-2 py-0.5 rounded border border-amber-300">
                                <span>☕ {staff.activeBreak.break_type}</span>
                                <span>· {staff.activeBreak.elapsed_seconds ? `${Math.floor(staff.activeBreak.elapsed_seconds / 60)}m ${staff.activeBreak.elapsed_seconds % 60}s` : 'Active'}</span>
                              </div>
                              {staff.activeBreak.reason && (
                                <div className="text-[10px] text-amber-800 italic truncate max-w-[150px]" title={staff.activeBreak.reason}>
                                  "{staff.activeBreak.reason}"
                                </div>
                              )}
                              <div className="text-[10px] text-slate-500 font-medium">
                                Active: {staff.session?.activeMinutes || 0}m
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-0.5 font-mono">
                              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                                <Clock className="w-3.5 h-3.5 text-teal-600" />
                                <span>Active: {staff.session?.activeMinutes || 0}m</span>
                              </div>
                              <div className="text-[10px] text-amber-700 font-medium">
                                Idle: {staff.session?.idleMinutes || 0}m
                              </div>
                              {staff.session?.loginAt && (
                                <div className="text-[10px] text-slate-500 font-medium">
                                  In: {new Date(staff.session.loginAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                                </div>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Pipeline Funnel (Role-Specific Conversion) */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {f ? (
                            renderFunnelPipeline(staff, f)
                          ) : (
                            <span className="text-slate-400 font-mono text-[11px]">-</span>
                          )}
                        </td>

                        {/* Department Performance Counters */}
                        <td className="py-3.5 px-4">
                          {staff.role === 'TELECALLER' && (
                            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                              <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-bold border border-teal-200">
                                {m.assignedLeads || 0} Assigned
                              </span>
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
                                {m.convertedLeads || 0} Converted
                              </span>
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                                {m.callsToday || 0} Calls ({m.talktimeMinutes || 0}m)
                              </span>
                            </div>
                          )}

                          {((staff.role as string) === 'CREDIT' || (staff.role as string) === 'UNDERWRITER') && (
                            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
                                {m.verifiedCount || 0} Verified
                              </span>
                              <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold border border-rose-200">
                                {m.flaggedFraud || 0} Fraud Flags
                              </span>
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                                Queue: {m.pendingQueue || 0} files
                              </span>
                            </div>
                          )}

                          {((staff.role as string) === 'SANCTION' || (staff.role as string) === 'SANCTION_OFFICER' || (staff.role as string) === 'SANCTION_MANAGER') && (
                            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                              <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-bold border border-teal-200">
                                {m.camsGenerated || 0} CAMs
                              </span>
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
                                {m.approvedCount || 0} Approved
                              </span>
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                                Vol: ₹{(m.sanctionAmount || 0).toLocaleString('en-IN')}
                              </span>
                            </div>
                          )}

                          {(staff.role === 'FIELD' || staff.role === 'COLLECTION') && (
                            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-bold border border-amber-200">
                                {m.assignedCases || 0} Cases
                              </span>
                              <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-bold border border-teal-200">
                                {formatInr(m.recoveredCash || 0)} Recovered
                              </span>
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                                {m.ptpToday || 0} PTP
                              </span>
                            </div>
                          )}

                          {staff.role === 'ACCOUNTANT' && (
                            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
                                {m.disbursedCount || 0} Disbursed
                              </span>
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                                Queue: {m.pendingPayouts || 0} pending
                              </span>
                            </div>
                          )}

                          {staff.role === 'TEAM_LEADER' && (
                            <span className="text-[11px] text-teal-800 font-semibold">
                              Branch Team Supervision &amp; Governance
                            </span>
                          )}
                        </td>

                        {/* Connection Details */}
                        <td className="py-3.5 px-3 whitespace-nowrap text-[11px] text-slate-500 font-mono">
                          <div>IP: {staff.session?.ipAddress || '127.0.0.1'}</div>
                          <div className="text-[10px] text-slate-400 truncate max-w-[130px]">
                            {staff.session?.deviceInfo || 'Chrome'}
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            onClick={() => onSelectTelecallerLeads(staff.id)}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200 transition cursor-pointer flex items-center gap-1.5 ml-auto shadow-2xs"
                          >
                            <span>Leads Desk</span>
                            <ArrowRight className="w-3.5 h-3.5 text-teal-600" />
                          </button>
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
    </div>
  );
};
