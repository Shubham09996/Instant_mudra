import React, { useState, useEffect } from 'react';
import logoDark from '../../assets/friendlysalary-logo-darktext.png';
import logoIcon from '../../assets/apple-touch-icon.png';
import {
  Menu,
  RefreshCw,
  Bell,
  Building2,
  Calendar,
  LogOut,
  Trophy,
  AlertTriangle,
  Radio,
  Activity,
  ShieldCheck,
  Sparkles,
  Coffee,
  Timer
} from 'lucide-react';
import { DateRange } from './DateRangePicker';
import { format } from 'date-fns';

export type TlTab =
  | 'overview'
  | 'matrix'
  | 'telecallers'
  | 'leads'
  | 'onboarding'
  | 'onboarding_pending'
  | 'credit'
  | 'sanction'
  | 'accounts'
  | 'collections'
  | 'team'
  | 'history'
  | 'leaderboard'
  | 'inactivity';

interface TlNavbarProps {
  activeTab: TlTab;
  onTabChange: (tab: TlTab) => void;
  dateRange: DateRange;
  onDateRangeChange: (range: DateRange) => void;
  onRefresh: () => void;
  isFetching?: boolean;
  onLogout?: () => void;
  user?: {
    id?: number;
    name: string;
    email: string;
    role: string;
    branch_id?: number | null;
    branch_name?: string | null;
    branch_code?: string | null;
  } | null;
  onOpenLeaderboard?: () => void;
  onOpenWatchdog?: () => void;
  idleAlertCount?: number;
  sseConnected?: boolean;
  onOpenMobileMenu?: () => void;
  activeBreak?: any;
  onOpenBreakModal?: () => void;
}

export const TlNavbar: React.FC<TlNavbarProps> = ({
  activeTab,
  onRefresh,
  isFetching = false,
  user,
  onOpenLeaderboard,
  onOpenWatchdog,
  idleAlertCount = 0,
  sseConnected = true,
  onOpenMobileMenu,
  activeBreak,
  onOpenBreakModal
}) => {
  const [currentDateTime, setCurrentDateTime] = useState('');
  const [breakElapsedSeconds, setBreakElapsedSeconds] = useState(0);

  useEffect(() => {
    let t: any = null;
    if (activeBreak?.start_time) {
      const startMs = new Date(activeBreak.start_time).getTime();
      const tick = () => {
        setBreakElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
      };
      tick();
      t = setInterval(tick, 1000);
    } else {
      setBreakElapsedSeconds(0);
    }
    return () => {
      if (t) clearInterval(t);
    };
  }, [activeBreak]);

  const formatBreakTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const datePart = format(now, 'dd MMM yyyy');
      const timePart = format(now, 'hh:mm:ss a');
      setCurrentDateTime(`${datePart} · ${timePart} IST`);
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const isCreditTL = Boolean(user?.role?.toUpperCase().includes('CREDIT'));

  const getTabHeader = () => {
    if (isCreditTL) {
      switch (activeTab) {
        case 'overview':
          return {
            title: 'Credit Operations Hub',
            subtitle: 'Live credit pipeline monitoring, underwriting TAT and underwriter caseload'
          };
        case 'matrix':
          return {
            title: 'Credit Underwriter Matrix',
            subtitle: 'Real-time performance and active caseload per Credit Underwriter'
          };
        case 'telecallers':
          return {
            title: 'Underwriter Attendance & Activity',
            subtitle: 'Credit officer session durations, login status and activity monitoring'
          };
        case 'leads':
          return {
            title: 'Credit Underwriting Caseload Desk',
            subtitle: 'Real-time sync of branch borrower files, assigned underwriters & TAT'
          };
        case 'credit':
          return {
            title: 'Credit Underwriting Desk',
            subtitle: 'Aadhaar, PAN & Bank validations, CAM calculation and review'
          };
        case 'sanction':
          return {
            title: 'Sanction Desk Monitor',
            subtitle: 'Credit approved cases forwarded to sanction officers'
          };
        case 'team':
          return {
            title: 'Credit Underwriting Team',
            subtitle: 'Complete roster of credit officers under your direct supervision'
          };
        case 'history':
          return {
            title: 'Credit Action Audit Logs',
            subtitle: 'Timestamped trail of all credit reassignments, approvals and rejections'
          };
        case 'leaderboard':
          return {
            title: 'Credit Leaderboard',
            subtitle: 'Underwriter assessment speed, approval ratios and operational TAT score'
          };
        case 'inactivity':
          return {
            title: 'Credit Inactivity Watchdog',
            subtitle: 'Real-time alerts for underwriters exceeding review TAT thresholds'
          };
        default:
          return {
            title: 'Friendly Salary · Credit TL Portal',
            subtitle: 'Official Credit Underwriting Operations Management'
          };
      }
    }

    switch (activeTab) {
      case 'overview':
        return {
          title: 'Operations Hub',
          subtitle: 'Live floor monitoring and performance overview'
        };
      case 'matrix':
        return {
          title: 'Live Staff Matrix',
          subtitle: 'Real-time multi-department monitoring across active staff'
        };
      case 'telecallers':
        return {
          title: 'Attendance & Activity',
          subtitle: 'Live session durations, first login and idle monitoring'
        };
      case 'leads':
        return {
          title: 'Reassign Leads Desk',
          subtitle: 'Instant single & bulk reassignment of branch leads'
        };
      case 'onboarding':
        return {
          title: 'Fresh Onboarded Leads',
          subtitle: 'Incoming applications awaiting TL allocation to telecallers'
        };
      case 'onboarding_pending':
        return {
          title: 'Onboarding Pending Desk',
          subtitle: 'Track borrower application drop-offs and allocate to team'
        };
      case 'credit':
        return {
          title: 'Credit Underwriting Desk',
          subtitle: 'Aadhaar, PAN & Bank validations, CAM calculation and review'
        };
      case 'sanction':
        return {
          title: 'Sanction Desk Monitor',
          subtitle: 'Salary assessment, CAM appraisal memos & loan approvals'
        };
      case 'accounts':
        return {
          title: 'Disbursal Settlement Desk',
          subtitle: 'Loan payout queue, bank account validation, and UTR updates'
        };
      case 'collections':
        return {
          title: 'Collection Buckets',
          subtitle: '1-30, 31-60, 60+ DPD buckets, PTP commitments & recovery'
        };
      case 'team':
        return {
          title: 'Branch Staff Directory',
          subtitle: 'Complete roster of officers under your direct branch supervision'
        };
      case 'history':
        return {
          title: 'Staff Audit Logs',
          subtitle: 'Timestamped trail of all lead reassignments and actions'
        };
      case 'leaderboard':
        return {
          title: 'Floor Leaderboard',
          subtitle: 'Department-wise conversion rates and operational TAT score'
        };
      case 'inactivity':
        return {
          title: 'Inactivity Watchdog',
          subtitle: 'Real-time alerts for loan officers exceeding touch thresholds'
        };
      default:
        return {
          title: 'Friendly Salary · TL Portal',
          subtitle: 'Official Branch Operations Management'
        };
    }
  };

  const header = getTabHeader();

  return (
    <header className="bg-white border-b border-slate-200/90 px-4 md:px-6 py-2.5 flex items-center justify-between gap-3 sticky top-0 z-20 shadow-xs">
      {/* Left: Mobile Toggle & Tab Title */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 overflow-hidden">
        <button
          onClick={onOpenMobileMenu}
          className="md:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Mobile only brand mark when sidebar drawer is closed */}
        <img
          src={logoIcon}
          alt="Friendly Salary"
          className="md:hidden h-7 w-7 object-contain rounded-lg shadow-2xs shrink-0"
        />

        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-sm sm:text-base md:text-[17px] font-black text-slate-900 tracking-tight font-display truncate max-w-[170px] sm:max-w-xs md:max-w-sm lg:max-w-md xl:max-w-lg">
              {header.title}
            </h1>
            {user?.branch_code && (
              <span className="inline-flex px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-teal-50 text-teal-800 border border-teal-200/80 font-mono shrink-0">
                {user.branch_code}
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 font-medium truncate max-w-sm lg:max-w-md hidden md:block" title={header.subtitle}>
            {header.subtitle}
          </p>
        </div>
      </div>

      {/* Right: Actions, Live Clock, Branch Pill, Profile */}
      <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
        {/* Real-time SSE Sync Pill with Radar Beacon */}
        <div
          title={sseConnected ? 'Real-Time Telemetry Live (Auto-Sync 15s)' : 'Connecting to Live Telemetry...'}
          className={`flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-bold border shadow-2xs transition-all ${
            sseConnected
              ? 'bg-emerald-50/90 text-emerald-800 border-emerald-300/80 shadow-emerald-500/10'
              : 'bg-amber-50 text-amber-700 border-amber-200 animate-pulse'
          }`}
        >
          <span className="relative flex h-2 w-2">
            {sseConnected && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            )}
            <span
              className={`relative inline-flex rounded-full h-2 w-2 ${
                sseConnected ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
          </span>
          <span className="tracking-tight uppercase text-[9px] sm:text-[10px] font-black hidden sm:inline">
            {sseConnected ? 'Live' : 'Reconnecting...'}
          </span>
        </div>

        {/* Live IST Clock (visible on 2xl to preserve horizontal space) */}
        <div className="hidden 2xl:flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 font-semibold font-mono">
          <Calendar className="w-3.5 h-3.5 text-teal-600" />
          <span>{currentDateTime}</span>
        </div>

        {/* Quick Floor Leaderboard shortcut */}
        <button
          onClick={onOpenLeaderboard}
          title="Floor Leaderboard"
          className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold transition cursor-pointer"
        >
          <Trophy className="w-3.5 h-3.5 text-amber-500" />
          <span className="text-[11px]">Leaderboard</span>
        </button>

        {/* Quick Idle Watchdog Warning Button */}
        {idleAlertCount > 0 && (
          <button
            onClick={onOpenWatchdog}
            title={`${idleAlertCount} staff member(s) currently idle`}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold hover:bg-rose-100 transition cursor-pointer animate-pulse shadow-xs"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
            <span className="text-[11px] font-black">{idleAlertCount} Idle</span>
          </button>
        )}

        {/* Manual Refresh Button */}
        <button
          onClick={onRefresh}
          disabled={isFetching}
          title="Refresh All Operations Data"
          className="p-2 rounded-xl text-slate-600 hover:text-teal-700 hover:bg-teal-50 border border-slate-200 hover:border-teal-300 transition cursor-pointer shadow-2xs"
        >
          <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin text-teal-600' : ''}`} />
        </button>

        {/* Branch Badge (visible on 2xl - branch is already prominently shown in the sidebar) */}
        {user?.branch_name && (
          <div className="hidden 2xl:flex items-center gap-1.5 px-3 py-1 rounded-xl bg-teal-50/80 text-teal-900 border border-teal-200/80 text-xs font-semibold shrink-0">
            <Building2 className="w-3.5 h-3.5 text-teal-600" />
            <span className="truncate max-w-[180px] font-medium" title={user.branch_name}>{user.branch_name}</span>
          </div>
        )}

        {/* Staff Break System Button / Live Break Badge */}
        {activeBreak ? (
          <button
            onClick={onOpenBreakModal}
            title="You are currently on break. Click to view or end break."
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs shadow-md shadow-amber-500/20 border border-amber-600 transition cursor-pointer animate-pulse"
          >
            <Coffee className="w-3.5 h-3.5" />
            <span className="text-[11px] font-black tracking-tight">
              ☕ On Break: {activeBreak.break_type || 'Active'} ({formatBreakTimer(breakElapsedSeconds)})
            </span>
          </button>
        ) : (
          <button
            onClick={onOpenBreakModal}
            title="Take Break (Staff Break System)"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-bold transition cursor-pointer shadow-2xs hover:border-amber-300"
          >
            <Coffee className="w-3.5 h-3.5 text-amber-600" />
            <span className="text-[11px] font-black">☕ Take Break</span>
          </button>
        )}

        {/* User Chip */}
        <div className="flex items-center gap-2 sm:gap-2.5 pl-2 sm:pl-2.5 border-l border-slate-200">
          <div className="relative">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-teal-600 to-emerald-500 text-white font-bold text-xs flex items-center justify-center shadow-xs ring-2 ring-emerald-500/20">
              {(user?.name || 'TL').substring(0, 2).toUpperCase()}
            </div>
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
          </div>
          <div className="hidden lg:flex flex-col text-left">
            <span className="text-xs font-bold text-slate-800 leading-tight truncate max-w-[120px]" title={user?.name}>
              {user?.name || 'Team Leader'}
            </span>
            <span className="text-[10px] text-teal-700 font-extrabold uppercase tracking-wider">
              {user?.role || 'TEAM_LEADER'}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};
