import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Clock,
  Download,
  Calendar,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Radio,
  Laptop,
  Building2
} from 'lucide-react';
import { tlApi } from '../../services/tlApi';

interface AttendanceRegisterPageProps {
  isCreditTL?: boolean;
}

export const AttendanceRegisterPage: React.FC<AttendanceRegisterPageProps> = ({
  isCreditTL = false
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['tl-attendance', selectedDate],
    queryFn: () => tlApi.getAttendance(selectedDate),
    refetchInterval: 15000
  });

  const isSupervisor = (role?: string) => {
    const r = String(role || '').toUpperCase();
    return r.includes('LEADER') || r === 'TL' || r === 'ADMIN' || r === 'SUPERADMIN' || r.includes('MANAGER');
  };

  const records = (data?.records || []).filter((r: any) => !isSupervisor(r.role));

  const filteredRecords = records.filter((r) => {
    const matchSearch =
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      r.email.toLowerCase().includes(search.toLowerCase()) ||
      r.role.toLowerCase().includes(search.toLowerCase());

    const matchDept =
      deptFilter === 'ALL' ||
      r.role.toUpperCase() === deptFilter.toUpperCase() ||
      (deptFilter === 'COLLECTION' && (r.role === 'FIELD' || r.role === 'COLLECTION')) ||
      (deptFilter === 'ACCOUNTS' && (r.role === 'ACCOUNTANT' || r.role === 'ACCOUNTS'));

    const matchStatus =
      statusFilter === 'ALL' || r.sessionStatus.toUpperCase() === statusFilter.toUpperCase();

    return matchSearch && matchDept && matchStatus;
  });

  const formatIST = (dateStr?: string | null) => {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    } catch {
      return dateStr;
    }
  };

  const handleExportCsv = () => {
    const url = tlApi.getAttendanceExportUrl(selectedDate);
    window.open(url, '_blank');
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12 select-none">
      {/* Header Banner */}
      <div className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-teal-50 text-teal-800 border border-teal-200 flex items-center gap-1 font-mono">
              <Clock className="w-3 h-3 text-teal-600" /> {isCreditTL ? 'Live Underwriters Attendance & Session Register' : 'Live Workforce Attendance & Session Register'}
            </span>
          </div>
          <h2 className="text-lg md:text-xl font-black text-slate-900 tracking-tight flex items-center gap-2 font-display">
            <Clock className="w-5 h-5 text-teal-600" />
            {isCreditTL ? 'Credit Underwriters Attendance & Daily Shift Register' : 'Branch Staff Attendance & Daily Punch Register'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 font-medium">
            {isCreditTL
              ? 'Verified first login times (IST), heartbeat sessions, active duration, idle time, and underwriter activity audit trails'
              : 'Verified first login times (IST), heartbeat sessions, active duration, idle time, and IP audit trails'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500/30 font-medium"
          />
          <button
            onClick={handleExportCsv}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white shadow-xs transition flex items-center gap-1.5 cursor-pointer active:scale-95"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Attendance Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
            {isCreditTL ? 'Total Monitored Underwriters' : 'Total Monitored Staff'}
          </span>
          <div className="text-2xl font-black text-slate-900">
            {records.length} {isCreditTL ? 'Credit Officers' : 'Employees'}
          </div>
          <p className="text-[11px] text-teal-600 font-semibold mt-1">
            {isCreditTL ? 'Supervised in your Credit Team' : 'Assigned in your branch'}
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Currently Online
          </span>
          <div className="text-2xl font-black text-emerald-600 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            {records.filter(r => r.sessionStatus === 'ONLINE').length} Active
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1">
            Heartbeat active &lt; 15 mins
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-amber-200 bg-amber-50/30 shadow-2xs">
          <span className="text-[11px] font-bold text-amber-900 uppercase tracking-wider block mb-1">
            ☕ On Break
          </span>
          <div className="text-2xl font-black text-amber-700 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-ping" />
            {records.filter(r => r.sessionStatus === 'ON_BREAK').length} Staff
          </div>
          <p className="text-[11px] text-amber-800 font-medium mt-1">
            Break ticket active
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Idle / Away
          </span>
          <div className="text-2xl font-black text-amber-600 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            {records.filter(r => r.sessionStatus === 'IDLE').length} Away
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1">
            Inactivity threshold triggered
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Logged Out / Offline
          </span>
          <div className="text-2xl font-black text-slate-600">
            {records.filter(r => r.sessionStatus === 'OFFLINE').length} Offline
          </div>
          <p className="text-[11px] text-slate-500 font-medium mt-1">
            Shift completed or absent
          </p>
        </div>
      </div>

      {/* Register Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search staff name or email..."
                className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/30 bg-white"
              />
            </div>

            {/* Department Filter (Only for General/Admin TL; hidden for Credit TL) */}
            {!isCreditTL && (
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 bg-white focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Departments</option>
                <option value="TELECALLER">📞 Telecalling</option>
                <option value="CREDIT">🛡️ Credit Underwriting</option>
                <option value="SANCTION">🏦 Sanction Team</option>
                <option value="COLLECTION">💼 Collections / Field</option>
                <option value="ACCOUNTS">⚡ Accounts</option>
              </select>
            )}

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 bg-white focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Session States</option>
              <option value="ONLINE">🟢 Online / Active</option>
              <option value="ON_BREAK">☕ On Break</option>
              <option value="IDLE">🟡 Idle / Away</option>
              <option value="OFFLINE">⚪ Offline / Logged Out</option>
            </select>
          </div>

          <span className="text-xs text-slate-500 font-semibold whitespace-nowrap">
            Showing {filteredRecords.length} staff records for {selectedDate}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px] bg-slate-50/40">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-3">Role / Department</th>
                <th className="py-3 px-3">Live Status</th>
                <th className="py-3 px-3">First Login (IST)</th>
                <th className="py-3 px-3">Last Active (IST)</th>
                <th className="py-3 px-3">Breaks Today</th>
                <th className="py-3 px-3">Active Duration</th>
                <th className="py-3 px-3">Idle Time</th>
                <th className="py-3 px-4 text-right">Device & IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    Loading daily attendance register...
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    No attendance records found for this date.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((r: any) => (
                  <tr key={r.staffId} className={`transition ${r.sessionStatus === 'ON_BREAK' ? 'bg-amber-50/30 hover:bg-amber-50/60' : 'hover:bg-slate-50/70'}`}>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{r.name}</div>
                      <div className="text-[11px] text-slate-400">{r.email}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                        {r.role}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold flex items-center gap-1.5 w-fit ${
                        r.sessionStatus === 'ON_BREAK'
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : r.sessionStatus === 'ONLINE'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : r.sessionStatus === 'IDLE'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-slate-100 text-slate-600'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          r.sessionStatus === 'ON_BREAK' ? 'bg-amber-500 animate-ping' : r.sessionStatus === 'ONLINE' ? 'bg-emerald-500' : r.sessionStatus === 'IDLE' ? 'bg-amber-500' : 'bg-slate-400'
                        }`} />
                        {r.sessionStatus === 'ON_BREAK' ? `☕ ON BREAK ${r.activeBreak?.break_type ? `(${r.activeBreak.break_type})` : ''}` : r.sessionStatus}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-slate-800">
                      {formatIST(r.loginAt)}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-600">
                      {formatIST(r.lastActiveAt)}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs">
                      {r.breaksCount > 0 || r.activeBreak ? (
                        <div className="flex flex-col">
                          <span className="font-bold text-amber-900">{r.breaksCount || 0} breaks</span>
                          <span className="text-[10px] text-slate-500">{r.breaksMinutes || 0} mins</span>
                        </div>
                      ) : (
                        <span className="text-slate-400">0 breaks</span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-bold text-teal-700">
                      {r.activeMinutes} mins
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-500">
                      {r.idleMinutes} mins
                    </td>
                    <td className="py-3 px-4 text-right text-[11px] text-slate-500">
                      <div>IP: {r.ipAddress}</div>
                      <div className="text-[10px] text-slate-400 truncate max-w-[140px] ml-auto">
                        {r.deviceInfo}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

