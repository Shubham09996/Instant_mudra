import React, { useState, useMemo, useEffect } from 'react';
import {
  AlertTriangle,
  Clock,
  Search,
  RefreshCw,
  Eye,
  CheckCircle2,
  AlertCircle,
  Phone,
  User,
  Activity,
  ArrowRight,
  Filter,
  ShieldAlert,
  Radio,
  Wifi,
  WifiOff
} from 'lucide-react';
import { format } from 'date-fns';
import { InactivityWatchdogCaller } from '../../types/tl';
import { TelecallerLiveBadge } from '../../components/tl/TelecallerLiveBadge';

interface InactivityTrackerPageProps {
  callers: InactivityWatchdogCaller[];
  idleAlertCount: number;
  isLoading: boolean;
  isFetching?: boolean;
  lastSyncedAt?: number;
  sseConnected?: boolean;
  onRefresh?: () => void;
  onInspectCaller: (telecallerId: number) => void;
  onReassignCallerLeads?: (telecallerId: number) => void;
  isCreditTL?: boolean;
}

const formatInactivity = (mins: number) => {
  if (mins <= 0) return '0m';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
};

export const InactivityTrackerPage: React.FC<InactivityTrackerPageProps> = ({
  callers = [],
  idleAlertCount = 0,
  isLoading = false,
  isFetching = false,
  lastSyncedAt,
  sseConnected = true,
  onRefresh,
  onInspectCaller,
  onReassignCallerLeads,
  isCreditTL = false
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'CRITICAL' | 'WARNING' | 'ONLINE' | 'OFFLINE'>('ALL');
  const [now, setNow] = useState(Date.now());

  // Second-by-second live ticker for real-time elapsed counter
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const elapsedSeconds = lastSyncedAt ? Math.max(0, Math.floor((now - lastSyncedAt) / 1000)) : 0;

  // Sanitize, deduplicate, and exclude TL/Admin supervisors
  const cleanCallers = useMemo(() => {
    const map = new Map<number, InactivityWatchdogCaller>();
    for (const c of callers) {
      if (!c || !c.id) continue;
      const role = String(c.role || '').toUpperCase();
      if (role.includes('LEADER') || role === 'TL' || role === 'ADMIN' || role === 'SUPERADMIN' || role.includes('MANAGER')) {
        continue;
      }
      if (!map.has(c.id)) {
        const idleMins = Math.max(0, Number(c.idleMinutes ?? c.minutes_since_touch ?? (c.idle_seconds ? Math.round(c.idle_seconds / 60) : 0)));
        map.set(c.id, {
          ...c,
          idleMinutes: idleMins,
          liveStatus: c.liveStatus || (c.status === 'ONLINE' ? 'ONLINE' : c.status === 'IDLE' ? 'IDLE' : 'OFFLINE')
        });
      }
    }
    return Array.from(map.values());
  }, [callers]);

  // Real-time Metrics breakdown
  const metrics = useMemo(() => {
    const total = cleanCallers.length;
    const online = cleanCallers.filter((c) => c.liveStatus === 'ONLINE').length;
    const idle = cleanCallers.filter((c) => c.liveStatus === 'IDLE').length;
    const offline = cleanCallers.filter((c) => c.liveStatus === 'OFFLINE').length;
    const critical = cleanCallers.filter((c) => c.isIdleAlert || (c.liveStatus !== 'OFFLINE' && c.idleMinutes >= 45)).length;
    const warning = cleanCallers.filter((c) => c.liveStatus !== 'OFFLINE' && c.idleMinutes >= 30 && c.idleMinutes < 45).length;
    return { total, online, idle, offline, critical, warning };
  }, [cleanCallers]);

  // Filtered callers
  const filteredCallers = useMemo(() => {
    return cleanCallers.filter((c) => {
      const q = search.toLowerCase().trim();
      const matchSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        String(c.id).includes(q) ||
        (c.phone && c.phone.includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q));

      if (!matchSearch) return false;

      if (statusFilter === 'CRITICAL') return c.isIdleAlert || (c.liveStatus !== 'OFFLINE' && c.idleMinutes >= 45);
      if (statusFilter === 'WARNING') return c.liveStatus !== 'OFFLINE' && c.idleMinutes >= 30 && c.idleMinutes < 45;
      if (statusFilter === 'ONLINE') return c.liveStatus === 'ONLINE';
      if (statusFilter === 'OFFLINE') return c.liveStatus === 'OFFLINE';

      return true;
    });
  }, [cleanCallers, search, statusFilter]);

  const formatTimeStr = (isoStr: string | null | undefined): string => {
    if (!isoStr) return '';
    try {
      const d = new Date(isoStr);
      if (isNaN(d.getTime())) return isoStr;
      return format(d, 'hh:mm a');
    } catch {
      return isoStr;
    }
  };

  return (
    <div className="space-y-6 pb-20 animate-fade-in text-slate-800">
      {/* Page Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200/80 shadow-2xs">
              <ShieldAlert className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl font-extrabold text-slate-900 tracking-tight font-display">
                  {isCreditTL ? 'Credit Underwriter Inactivity Watchdog' : 'Floor Inactivity & Response Watchdog'}
                </h1>
                {idleAlertCount > 0 ? (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-rose-500 text-white shadow-xs animate-pulse">
                    {idleAlertCount} Officer{idleAlertCount > 1 ? 's' : ''} Inactive &gt; 45m
                  </span>
                ) : (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    All On-Duty Officers Active
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 font-medium mt-1">
                {isCreditTL
                  ? 'Real-time surveillance of credit underwriter file assessment TAT, active touches, and queue review.'
                  : 'Real-time surveillance of telecaller response times, active CRM touches, and stagnant desk monitoring.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto flex-wrap">
            {/* Live Database Sync Indicator */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold shadow-2xs">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="tracking-wide">Real-time DB Sync</span>
              <span className="text-emerald-700/80 font-normal text-[11px]">
                · {elapsedSeconds <= 1 ? 'Just now' : `${elapsedSeconds}s ago`}
              </span>
            </div>

            {onRefresh && (
              <button
                onClick={onRefresh}
                disabled={isLoading || isFetching}
                className="inline-flex items-center gap-2 px-4 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 transition-colors shadow-2xs cursor-pointer active:scale-95"
                title="Force refresh database records now"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isFetching || isLoading ? 'animate-spin text-teal-600' : 'text-slate-500'}`} />
                <span>Sync Now</span>
              </button>
            )}
          </div>
        </div>

        {/* Executive Stats Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mt-6">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Officers</div>
            <div className="text-2xl font-black text-slate-900 mt-1 font-display">{metrics.total}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Registered on CRM floor</div>
          </div>

          <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200/80">
            <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">Online On-Duty</div>
            <div className="text-2xl font-black text-emerald-700 mt-1 font-display">{metrics.online}</div>
            <div className="text-[11px] text-emerald-600 mt-0.5">Active heartbeat &lt; 5m</div>
          </div>

          <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/80">
            <div className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">Idle 30–45m</div>
            <div className="text-2xl font-black text-amber-700 mt-1 font-display">{metrics.warning}</div>
            <div className="text-[11px] text-amber-600 mt-0.5">Response delay warning</div>
          </div>

          <div className="p-4 rounded-xl bg-rose-50/60 border border-rose-200/80">
            <div className="text-[11px] font-bold text-rose-700 uppercase tracking-wider flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
              Critical Alerts &gt;45m
            </div>
            <div className="text-2xl font-black text-rose-700 mt-1 font-display">{metrics.critical}</div>
            <div className="text-[11px] text-rose-600 mt-0.5">Requires immediate floor check</div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3 pointer-events-none" />
          <input
            type="text"
            placeholder="Search officer by name, ID, phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-slate-50 hover:bg-slate-100/80 focus:bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all shadow-2xs font-medium"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              statusFilter === 'ALL'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            All Officers ({callers.length})
          </button>

          <button
            onClick={() => setStatusFilter('CRITICAL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1 ${
              statusFilter === 'CRITICAL'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
            }`}
          >
            <AlertTriangle className="w-3 h-3" />
            Critical Alerts ({metrics.critical})
          </button>

          <button
            onClick={() => setStatusFilter('WARNING')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              statusFilter === 'WARNING'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100'
            }`}
          >
            Warning 30–45m ({metrics.warning})
          </button>

          <button
            onClick={() => setStatusFilter('ONLINE')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              statusFilter === 'ONLINE'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            Online Now ({metrics.online})
          </button>

          <button
            onClick={() => setStatusFilter('OFFLINE')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              statusFilter === 'OFFLINE'
                ? 'bg-slate-700 text-white shadow-xs'
                : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            Offline ({metrics.offline})
          </button>
        </div>
      </div>

      {/* Officers List / Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="p-8 space-y-4 animate-pulse">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-16 bg-slate-100 rounded-xl" />
            ))}
          </div>
        ) : filteredCallers.length === 0 ? (
          <div className="text-center py-16 px-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <User className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-800">No loan officers match this view</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {search
                ? `No officers found matching "${search}". Try clearing your search query.`
                : 'All floor officers are accounted for.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredCallers.map((tc) => {
              const isOffline = tc.liveStatus === 'OFFLINE';
              const isCritical = tc.isIdleAlert;
              const isWarning = !isOffline && tc.idleMinutes >= 30 && tc.idleMinutes < 45;
              const completedCount = tc.leadsCompletedToday ?? tc.completedCallsToday ?? 0;

              return (
                <div
                  key={tc.id}
                  className={`p-4 sm:p-5 transition-all flex flex-col md:flex-row md:items-center justify-between gap-3.5 sm:gap-4 ${
                    isCritical
                      ? 'bg-rose-50/40 hover:bg-rose-50/70 border-l-4 border-l-rose-500'
                      : isWarning
                      ? 'bg-amber-50/30 hover:bg-amber-50/60 border-l-4 border-l-amber-500'
                      : isOffline
                      ? 'bg-slate-50/40 hover:bg-slate-50/70 border-l-4 border-l-slate-300 opacity-80'
                      : 'hover:bg-slate-50/80 border-l-4 border-l-emerald-500'
                  }`}
                >
                  {/* Left: Officer Info */}
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
                      <span className="font-extrabold text-slate-900 text-sm font-display">{tc.name}</span>
                      <TelecallerLiveBadge status={tc.liveStatus} />
                      <span className="text-[11px] font-mono font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                        ID: {tc.id}
                      </span>
                    </div>

                    <div className="text-xs text-slate-500 flex items-center gap-2 sm:gap-3 flex-wrap">
                      <span className="flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        {tc.phone || '—'}
                      </span>
                      <span>•</span>
                      <span>
                        Leads Completed Today:{' '}
                        <strong className="text-slate-900 font-bold">{completedCount}</strong>
                      </span>
                      {tc.sessionLoginAt && (
                        <>
                          <span className="hidden xs:inline">•</span>
                          <span className="hidden xs:inline">
                            Session Login:{' '}
                            <strong className="text-slate-700">{formatTimeStr(tc.sessionLoginAt)}</strong>
                          </span>
                        </>
                      )}
                    </div>

                    {tc.lastNote ? (
                      <div className="text-xs text-slate-600 bg-white/90 px-3 py-1.5 rounded-lg border border-slate-200 mt-2 max-w-2xl truncate shadow-2xs">
                        <span className="font-bold text-slate-700">Last Lead Note {tc.lastMode ? `(${tc.lastMode})` : ''}:</span>{' '}
                        <span className="text-slate-600 italic font-medium">{tc.lastNote}</span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 italic">No lead notes logged today yet</div>
                    )}
                  </div>

                  {/* Right: Idle Badge & Action Button */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between sm:justify-end gap-2.5 sm:gap-3 w-full md:w-auto pt-2.5 sm:pt-0 border-t sm:border-t-0 border-slate-100 flex-shrink-0">
                    <div className="text-left sm:text-right">
                      <div className="flex items-center gap-1.5 justify-start sm:justify-end">
                        <Clock
                          className={`w-3.5 h-3.5 ${
                            isCritical
                              ? 'text-rose-600 animate-spin'
                              : isWarning
                              ? 'text-amber-600'
                              : isOffline
                              ? 'text-slate-400'
                              : 'text-emerald-500'
                          }`}
                        />
                        <span
                          className={`text-xs font-extrabold tabular-nums ${
                            isCritical
                              ? 'text-rose-700'
                              : isWarning
                              ? 'text-amber-700'
                              : isOffline
                              ? 'text-slate-500'
                              : 'text-slate-800'
                          }`}
                        >
                          {isOffline
                            ? tc.idleMinutes > 0
                              ? `Last active ${formatInactivity(tc.idleMinutes)} ago`
                              : 'Offline'
                            : tc.idleMinutes > 0
                            ? `${formatInactivity(tc.idleMinutes)} since last CRM touch`
                            : 'Active just now'}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-medium">
                        {isCritical
                          ? 'Inactive > 45 mins · Floor check needed'
                          : isWarning
                          ? 'Response delayed (30–45m)'
                          : isOffline
                          ? 'Shift ended / Logged off'
                          : 'Normal response rate'}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onInspectCaller(tc.id)}
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                        title="Inspect officer active desk and leads"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Inspect Leads</span>
                      </button>

                      {isCritical && onReassignCallerLeads && (
                        <button
                          onClick={() => onReassignCallerLeads(tc.id)}
                          className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                          title="Reassign pending leads from this inactive officer"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                          <span>Reassign Inactive Leads</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
