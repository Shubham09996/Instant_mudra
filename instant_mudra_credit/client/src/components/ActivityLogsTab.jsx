import React, { useState, useMemo } from 'react';
import {
  Clock,
  Search,
  User,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Globe,
  Layers,
  Terminal,
} from 'lucide-react';

export default function ActivityLogsTab({ lead, rawLead, liveDetail, logs: propLogs = [], onReload }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPanel, setSelectedPanel] = useState('ALL');
  const [expandedDetails, setExpandedDetails] = useState({});

  // Strict panel_logs from liveDetail or props
  const allLogs = useMemo(() => {
    const raw = (liveDetail?.logs && liveDetail.logs.length > 0)
      ? liveDetail.logs
      : (propLogs && propLogs.length > 0)
      ? propLogs
      : (lead?.logs || []);

    return Array.isArray(raw) ? raw : [];
  }, [liveDetail?.logs, propLogs, lead?.logs]);

  // Toggle JSON details expandable
  const toggleDetails = (logId) => {
    setExpandedDetails((prev) => ({
      ...prev,
      [logId]: !prev[logId],
    }));
  };

  // Helper to normalize panel names: In FriendlySalary workflow, FCU is strictly Credit Desk
  const normalizePanel = (p) => {
    const upper = String(p || 'PANEL').toUpperCase().trim();
    if (upper === 'FCU' || upper.includes('FCU')) return 'CREDIT';
    return upper;
  };

  // Dynamic count of each panel_name directly from panel_logs (strictly grouping FCU under CREDIT)
  const panelCounts = useMemo(() => {
    const counts = { ALL: allLogs.length };
    for (const log of allLogs) {
      const p = normalizePanel(log.panel_name);
      counts[p] = (counts[p] || 0) + 1;
    }
    // Ensure no residual FCU key exists in counts
    if (counts['FCU']) {
      counts['CREDIT'] = (counts['CREDIT'] || 0) + counts['FCU'];
      delete counts['FCU'];
    }
    return counts;
  }, [allLogs]);

  // Preferred sequential order reflecting company pipeline:
  // TELECALLER -> TEAM LEADER -> CREDIT -> SANCTION -> ADMIN -> DISTRIBUTION -> Others
  const PREFERRED_ORDER = [
    'TELECALLER',
    'TEAM_LEADER_DESK',
    'TEAM_LEADER',
    'CREDIT',
    'SANCTION',
    'ADMIN',
    'DISTRIBUTION',
    'COLLECTION',
    'OPERATIONS',
  ];

  const uniquePanels = useMemo(() => {
    const keys = Object.keys(panelCounts).filter((k) => k !== 'ALL' && !k.includes('FCU'));
    keys.sort((a, b) => {
      const idxA = PREFERRED_ORDER.indexOf(a);
      const idxB = PREFERRED_ORDER.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });
    return ['ALL', ...keys];
  }, [panelCounts]);

  // Badge styling per panel_name
  const getPanelBadgeStyle = (panelName) => {
    const p = normalizePanel(panelName);
    if (p.includes('TELECALLER')) return 'bg-blue-100 text-blue-900 border-blue-300';
    if (p.includes('CREDIT')) return 'bg-amber-100 text-amber-900 border-amber-300';
    if (p.includes('TEAM_LEADER') || p.includes('DESK')) return 'bg-purple-100 text-purple-900 border-purple-300';
    if (p.includes('SANCTION')) return 'bg-emerald-100 text-emerald-900 border-emerald-300';
    if (p.includes('ADMIN')) return 'bg-slate-100 text-slate-900 border-slate-300';
    if (p.includes('DISTRIBUTION')) return 'bg-teal-100 text-teal-900 border-teal-300';
    return 'bg-slate-100 text-slate-800 border-slate-200';
  };

  // Card border style per panel_name
  const getCardBorderStyle = (panelName) => {
    const p = normalizePanel(panelName);
    if (p.includes('TELECALLER')) return 'border-l-4 border-l-blue-500';
    if (p.includes('CREDIT')) return 'border-l-4 border-l-amber-500';
    if (p.includes('TEAM_LEADER') || p.includes('DESK')) return 'border-l-4 border-l-purple-500';
    if (p.includes('SANCTION')) return 'border-l-4 border-l-emerald-500';
    if (p.includes('ADMIN')) return 'border-l-4 border-l-slate-600';
    if (p.includes('DISTRIBUTION')) return 'border-l-4 border-l-teal-500';
    return 'border-l-4 border-l-slate-300';
  };

  // Filter logs based on search and selected panel_name
  const filteredLogs = useMemo(() => {
    return allLogs.filter((log) => {
      const p = normalizePanel(log.panel_name);
      if (selectedPanel !== 'ALL' && p !== selectedPanel) {
        return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();

      const act = String(log.action || '').toLowerCase();
      const rem = String(log.remarks || '').toLowerCase();
      const user = String(log.user_name || '').toLowerCase();
      const panel = String(log.panel_name || '').toLowerCase();
      const ip = String(log.ip_address || '').toLowerCase();
      const oldSt = String(log.old_status || '').toLowerCase();
      const newSt = String(log.new_status || '').toLowerCase();

      let detailsStr = '';
      if (log.details) {
        try {
          detailsStr = (typeof log.details === 'object' ? JSON.stringify(log.details) : String(log.details)).toLowerCase();
        } catch {}
      }

      return (
        act.includes(q) ||
        rem.includes(q) ||
        user.includes(q) ||
        panel.includes(q) ||
        ip.includes(q) ||
        oldSt.includes(q) ||
        newSt.includes(q) ||
        detailsStr.includes(q)
      );
    });
  }, [allLogs, selectedPanel, searchQuery]);

  // Date formatter
  const formatDateTime = (dateStr) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return String(dateStr);
      return d.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
    } catch {
      return String(dateStr);
    }
  };

  return (
    <div className="space-y-4">
      {/* ── 1. HEADER & SEARCH / FILTER TOOLBAR ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-sm">
                📋
              </span>
              <div>
                <h3 className="font-extrabold text-[15px] text-slate-900 tracking-tight flex items-center gap-2">
                  <span>Panel Logs Audit Trail</span>
                  <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    panel_logs table
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Full chronological audit history of all recorded actions in panel_logs for Lead #{lead.leadId || lead.id}.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="text-[11px] font-bold text-slate-700 bg-slate-100 px-3 py-1 rounded-full border border-slate-200">
              {allLogs.length} Panel Logs
            </span>
            {onReload && (
              <button
                onClick={onReload}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-all cursor-pointer"
                title="Refresh Panel Logs"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Dynamic Panel Filter Pills directly from panel_logs (ordered by pipeline) */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {uniquePanels.map((pName) => {
            let label = pName;
            if (pName === 'ALL') label = 'All Panel Logs';
            else if (pName === 'CREDIT' || pName.includes('FCU')) label = 'CREDIT';

            return (
              <button
                key={pName}
                onClick={() => setSelectedPanel(pName)}
                className={`px-3 py-1 rounded-xl font-bold transition-all flex items-center gap-1.5 cursor-pointer text-[11px] ${
                  selectedPanel === pName
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200/80'
                }`}
              >
                <span>{label}</span>
                <span
                  className={`text-[9.5px] px-1.5 py-0.2 rounded-full font-black ${
                    selectedPanel === pName ? 'bg-slate-800 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {panelCounts[pName]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search panel_logs by user name, action, remarks, IP address, status, or payload details..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              CLEAR
            </button>
          )}
        </div>
      </div>

      {/* ── 2. LOGS TIMELINE LIST ── */}
      {filteredLogs.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 border border-slate-200/90 shadow-xs text-center space-y-2">
          <span className="text-3xl block">🔍</span>
          <h4 className="font-extrabold text-sm text-slate-800">No Panel Logs Found</h4>
          <p className="text-xs text-slate-500">
            {searchQuery
              ? `No logs match "${searchQuery}" under ${selectedPanel} filter in panel_logs.`
              : `No panel logs recorded under ${selectedPanel} for this lead.`}
          </p>
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedPanel('ALL');
              }}
              className="mt-2 px-3 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-700 cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredLogs.map((log, idx) => {
            const cardBorder = getCardBorderStyle(log.panel_name);
            const badgeStyle = getPanelBadgeStyle(log.panel_name);
            const isExpanded = Boolean(expandedDetails[log.id || idx]);

            let parsedDetails = null;
            if (log.details) {
              if (typeof log.details === 'object') {
                parsedDetails = log.details;
              } else if (typeof log.details === 'string') {
                try {
                  parsedDetails = JSON.parse(log.details);
                } catch {
                  parsedDetails = log.details;
                }
              }
            }

            return (
              <div
                key={log.id || `panel-log-${idx}`}
                className={`bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs transition-all space-y-2 ${cardBorder}`}
              >
                {/* Log Item Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* Log ID */}
                    <span className="text-[9px] font-mono text-slate-400 font-bold bg-slate-100 px-1.5 py-0.2 rounded">
                      #{log.id}
                    </span>

                    {/* Panel Name Badge */}
                    <span
                      className={`text-[9.5px] font-black uppercase px-2 py-0.5 rounded border tracking-wider ${badgeStyle}`}
                    >
                      {normalizePanel(log.panel_name)}
                    </span>

                    {/* Action Title Badge */}
                    <span className="text-[10px] font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200/80 font-mono">
                      {log.action || log.title || 'ACTION'}
                    </span>

                    {/* Staff / User Name */}
                    {log.user_name && (
                      <span className="text-[11px] font-extrabold text-slate-900 inline-flex items-center gap-1">
                        <User className="w-3 h-3 text-slate-400" />
                        <span>{log.user_name}</span>
                      </span>
                    )}

                    {/* Status Transition if present */}
                    {(log.old_status || log.new_status) && (
                      <span className="text-[10px] text-slate-500 font-semibold inline-flex items-center gap-1 bg-slate-50 px-1.5 py-0.2 rounded border border-slate-200">
                        {log.old_status && <span>{log.old_status}</span>}
                        {log.old_status && log.new_status && <ArrowRight className="w-2.5 h-2.5 text-slate-400" />}
                        {log.new_status && <span className="font-bold text-slate-700">{log.new_status}</span>}
                      </span>
                    )}
                  </div>

                  {/* Timestamp & IP */}
                  <div className="flex items-center gap-2 text-[10.5px] text-slate-400 font-mono self-start sm:self-auto">
                    {log.ip_address && (
                      <span className="inline-flex items-center gap-0.5 text-slate-400">
                        <Globe className="w-3 h-3 text-slate-400" />
                        <span>{log.ip_address}</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>{formatDateTime(log.created_at)}</span>
                    </span>
                  </div>
                </div>

                {/* Log Remarks / Message */}
                {log.remarks && (
                  <p className="text-[12px] text-slate-700 leading-relaxed font-medium bg-slate-50/70 p-2.5 rounded-lg border border-slate-100">
                    {String(log.remarks).replace(/\bFCU\b/gi, 'Credit')}
                  </p>
                )}

                {/* Structured JSON Payload details if present */}
                {parsedDetails && (
                  <div>
                    <button
                      onClick={() => toggleDetails(log.id || idx)}
                      className="text-[10.5px] font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1 transition-all cursor-pointer"
                    >
                      <span>{isExpanded ? 'Hide Payload Details' : 'View Audit Details / Coordinates'}</span>
                      {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>

                    {isExpanded && (
                      <div className="mt-2 p-3 bg-slate-900 text-slate-100 rounded-xl text-[11px] font-mono overflow-x-auto shadow-inner">
                        <pre className="whitespace-pre-wrap">
                          {typeof parsedDetails === 'object'
                            ? JSON.stringify(parsedDetails, null, 2)
                            : String(parsedDetails)}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
