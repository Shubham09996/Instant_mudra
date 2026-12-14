import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Users,
  Search,
  Building2,
  Mail,
  Phone,
  ShieldCheck,
  CheckCircle2,
  FileCheck2,
  Activity,
  ArrowRight,
  Eye,
  Clock,
  Sparkles
} from 'lucide-react';
import { tlApi } from '../../services/tlApi';
import { StaffMember } from '../../types/tl';

interface TeamDirectoryPageProps {
  isCreditTL?: boolean;
  onNavigateTab?: (tab: string, filter?: any) => void;
}

export const TeamDirectoryPage: React.FC<TeamDirectoryPageProps> = ({
  isCreditTL = false,
  onNavigateTab
}) => {
  const [search, setSearch] = useState('');
  const { data: staff = [], isLoading } = useQuery({
    queryKey: ['tl-staff-directory'],
    queryFn: () => tlApi.getStaffMatrix()
  });

  const isSupervisor = (role?: string) => {
    const r = String(role || '').toUpperCase();
    return r.includes('LEADER') || r === 'TL' || r === 'ADMIN' || r === 'SUPERADMIN' || r.includes('MANAGER');
  };

  const filtered = staff
    .filter((s: StaffMember) => !isSupervisor(s.role))
    .filter((s: StaffMember) =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.email.toLowerCase().includes(search.toLowerCase()) ||
      s.role.toLowerCase().includes(search.toLowerCase()) ||
      s.phone.includes(search)
    );

  const onlineCount = filtered.filter((s) => s.liveStatus === 'ONLINE').length;
  const idleCount = filtered.filter((s) => s.liveStatus === 'IDLE').length;
  const totalAssignedCases = filtered.reduce((acc, s) => acc + (s.metrics?.pendingQueue ?? s.funnel?.creditCases ?? s.metrics?.assignedLeads ?? 0), 0);
  const totalVerifiedFiles = filtered.reduce((acc, s) => acc + (s.metrics?.clearedCases ?? s.metrics?.verifiedCount ?? s.funnel?.sentToSanction ?? 0), 0);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12 select-none">
      {/* Header Banner */}
      <div className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-teal-50 text-teal-800 border border-teal-200 flex items-center gap-1 font-mono">
              <ShieldCheck className="w-3 h-3 text-teal-600" />
              {isCreditTL ? 'Credit Underwriters Roster' : 'Assigned Staff Directory'}
            </span>
          </div>
          <h2 className="text-lg md:text-xl font-black text-slate-900 tracking-tight flex items-center gap-2 font-display">
            <Users className="w-5 h-5 text-teal-600" />
            {isCreditTL ? 'Credit Underwriters Team Directory' : 'My Team Members & Department Officers'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 font-medium">
            {isCreditTL
              ? 'Supervised credit underwriting staff • contact cards, live caseloads & verification metrics'
              : 'Full contact cards and assignment hierarchy of staff working directly under your Team Leader supervision'}
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isCreditTL ? 'Search credit underwriter...' : 'Search team member...'}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/30 bg-white font-medium"
          />
        </div>
      </div>

      {/* Summary Stats Row for Credit TL */}
      {isCreditTL && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
              Supervised Underwriters
            </span>
            <div className="text-2xl font-black text-slate-900 font-display">
              {filtered.length} <span className="text-xs font-semibold text-slate-500">Officers</span>
            </div>
            <p className="text-[11px] text-teal-600 font-semibold mt-0.5">
              100% Credit Track Assigned
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
              Currently on Shift
            </span>
            <div className="text-2xl font-black text-emerald-600 font-display flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              {onlineCount} <span className="text-xs font-semibold text-slate-500">Online</span>
              {idleCount > 0 && (
                <span className="text-xs font-bold text-amber-600 font-mono">({idleCount} Idle)</span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 font-medium mt-0.5">
              Real-time floor heartbeat
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
              Active Files Caseload
            </span>
            <div className="text-2xl font-black text-slate-900 font-display">
              {totalAssignedCases} <span className="text-xs font-semibold text-slate-500">Files</span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium mt-0.5">
              In underwriter review
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
              {isCreditTL ? 'Total Cleared Cases' : 'Total Verified Files'}
            </span>
            <div className="text-2xl font-black text-teal-700 font-display">
              {totalVerifiedFiles} <span className="text-xs font-semibold text-slate-500">Cleared</span>
            </div>
            <p className="text-[11px] text-emerald-600 font-semibold mt-0.5">
              Approved &amp; sent forward
            </p>
          </div>
        </div>
      )}

      {/* Underwriter Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading ? (
          <div className="col-span-full py-12 text-center text-slate-400">
            <Activity className="w-6 h-6 animate-spin mx-auto mb-2 text-teal-600" />
            <p className="text-xs font-bold">Loading team roster...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="col-span-full py-12 text-center text-slate-400 bg-white rounded-2xl border border-slate-200">
            <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-700">No underwriters matching your search</p>
            <p className="text-xs text-slate-400 mt-1">Try searching by name, email, or mobile number</p>
          </div>
        ) : (
          filtered.map((member: StaffMember) => {
            const assignedCount = member.metrics?.pendingQueue ?? member.funnel?.creditCases ?? member.metrics?.assignedLeads ?? 0;
            const clearedCount = member.metrics?.clearedCases ?? member.metrics?.verifiedCount ?? member.funnel?.sentToSanction ?? 0;
            const avgTat = member.metrics?.avgTatMinutes;

            return (
              <div
                key={member.id}
                className="bg-white rounded-3xl p-5 border border-slate-200 shadow-2xs hover:border-teal-500/50 hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-teal-50 border border-teal-200 text-teal-800 font-black flex items-center justify-center text-sm shadow-2xs font-display">
                        {member.name.substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <h3 className="font-extrabold text-sm text-slate-900 leading-tight">
                          {member.name}
                        </h3>
                        <span className="text-[10px] font-bold text-teal-700 uppercase tracking-wider mt-0.5 block">
                          {member.role === 'CREDIT' ? 'Credit Underwriter' : member.role}
                        </span>
                      </div>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold flex items-center gap-1.5 ${
                      member.liveStatus === 'ONLINE'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : member.liveStatus === 'IDLE'
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        member.liveStatus === 'ONLINE' ? 'bg-emerald-500' : member.liveStatus === 'IDLE' ? 'bg-amber-500' : 'bg-slate-400'
                      }`} />
                      {member.liveStatus}
                    </span>
                  </div>

                  {/* Underwriter Metrics Capsule */}
                  {isCreditTL && (
                    <div className="grid grid-cols-3 gap-2 mt-4 p-2.5 bg-slate-50/80 rounded-2xl border border-slate-100 text-center">
                      <div className="p-1">
                        <span className="text-[9px] font-extrabold text-slate-400 uppercase block">Active Files</span>
                        <span className="text-sm font-black text-slate-900 font-mono">{assignedCount}</span>
                      </div>
                      <div className="p-1 border-x border-slate-200/80">
                        <span className="text-[9px] font-extrabold text-slate-400 uppercase block">Cleared</span>
                        <span className="text-sm font-black text-emerald-700 font-mono">{clearedCount}</span>
                      </div>
                      <div className="p-1">
                        <span className="text-[9px] font-extrabold text-slate-400 uppercase block">Avg TAT</span>
                        <span className="text-sm font-black text-teal-700 font-mono">
                          {avgTat && avgTat > 0 ? `${avgTat}m` : '—'}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Contact Info */}
                  <div className="mt-3.5 space-y-1.5 text-xs text-slate-600 pt-3 border-t border-slate-100 font-medium">
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{member.email}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-mono">{member.phone || '—'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{member.branchName || 'Ranchi Central Branch'}</span>
                    </div>
                  </div>
                </div>

                {/* Card Footer with Inspect Files Button */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono font-semibold text-slate-400">
                    ID: #{member.id}
                  </span>
                  {onNavigateTab ? (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('leads', { assigned_to: member.id })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-600 text-teal-800 hover:text-white border border-teal-200 hover:border-teal-600 font-bold text-xs transition-all shadow-2xs cursor-pointer active:scale-95"
                      title={`Inspect loan files assigned to ${member.name}`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Inspect Files</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  ) : (
                    <span className="font-semibold text-emerald-600 text-[11px]">Active Duty</span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};


