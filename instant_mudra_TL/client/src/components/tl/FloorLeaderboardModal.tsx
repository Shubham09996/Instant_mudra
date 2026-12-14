import React, { useState, useMemo } from 'react';
import {
  X,
  Trophy,
  Medal,
  ShieldCheck,
  Zap,
  PhoneCall,
  FileCheck2,
  BadgePercent,
  Wallet,
  Building2,
  Award,
  Sparkles,
  ArrowRight
} from 'lucide-react';
import { FloorLeaderboardResponse, LeaderboardItem } from '../../types/tl';

export type DeptFilterTab = 'all' | 'telecalling' | 'credit' | 'sanction' | 'collection' | 'accounts';

interface FloorLeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: FloorLeaderboardResponse | undefined;
  isLoading: boolean;
  isCreditTL?: boolean;
}

export const FloorLeaderboardModal: React.FC<FloorLeaderboardModalProps> = ({
  isOpen,
  onClose,
  data,
  isLoading,
  isCreditTL = false
}) => {
  if (!isOpen) return null;

  const [selectedDept, setSelectedDept] = useState<DeptFilterTab>(isCreditTL ? 'credit' : 'all');

  const formatInr = (amount?: number | null) => {
    const valid = Number(amount);
    const safeAmount = isNaN(valid) ? 0 : valid;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(safeAmount);
  };

  const champions = data?.champions || {};

  const departmentsData = useMemo(() => {
    const rawAll = data?.departments?.all || data?.leaderboard || data?.data || [];
    return {
      all: rawAll,
      telecalling: data?.departments?.telecalling || rawAll.filter((r) => r.role === 'TELECALLER' || r.department === 'telecalling'),
      credit: data?.departments?.credit || rawAll.filter((r) => r.role === 'CREDIT' || r.department === 'credit' || r.role === 'UNDERWRITER'),
      sanction: data?.departments?.sanction || rawAll.filter((r) => r.role === 'SANCTION' || r.department === 'sanction'),
      collection: data?.departments?.collection || rawAll.filter((r) => r.role === 'FIELD' || r.role === 'COLLECTION' || r.department === 'collection'),
      accounts: data?.departments?.accounts || rawAll.filter((r) => r.role === 'ACCOUNTANT' || r.role === 'ACCOUNTS' || r.department === 'accounts')
    };
  }, [data]);

  const activeList = departmentsData[selectedDept] || [];

  const deptTabs: { id: DeptFilterTab; label: string; count: number; icon: any }[] = isCreditTL
    ? [
        { id: 'credit', label: 'Credit Underwriting', count: departmentsData.credit.length, icon: ShieldCheck }
      ]
    : [
        { id: 'all', label: 'All Staff', count: departmentsData.all.length, icon: Trophy },
        { id: 'telecalling', label: 'Telecalling', count: departmentsData.telecalling.length, icon: PhoneCall },
        { id: 'credit', label: 'Credit Underwriting', count: departmentsData.credit.length, icon: ShieldCheck },
        { id: 'sanction', label: 'Sanction Team', count: departmentsData.sanction.length, icon: BadgePercent },
        { id: 'collection', label: 'Collections', count: departmentsData.collection.length, icon: Wallet },
        { id: 'accounts', label: 'Accounts', count: departmentsData.accounts.length, icon: Building2 }
      ];

  const getRankBadge = (rank: number) => {
    if (rank === 1) return <span className="text-amber-500 font-black text-sm">🥇 #1</span>;
    if (rank === 2) return <span className="text-slate-600 font-bold text-sm">🥈 #2</span>;
    if (rank === 3) return <span className="text-amber-700 font-bold text-sm">🥉 #3</span>;
    return <span className="text-slate-500 font-medium text-xs">#{rank}</span>;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/40 backdrop-blur-xs animate-fade-in text-slate-800">
      <div className="bg-white w-full max-w-4xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden animate-float-up max-h-[92vh] sm:max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-100 bg-slate-50/80 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-2xl bg-teal-50 text-teal-600 border border-teal-200 flex-shrink-0">
              <Trophy className="w-5 h-5 animate-bounce" />
            </div>
            <div className="truncate">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2 font-display truncate">
                <span>Department-Wise Performance Leaderboard</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                  Live Friendly Salary CRM
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 truncate hidden sm:block">
                Real-time performance rankings across all monitored branch departments
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {isLoading ? (
            <div className="space-y-4 animate-pulse">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-24 bg-slate-100 rounded-xl" />
                ))}
              </div>
              <div className="h-64 bg-slate-100 rounded-xl" />
            </div>
          ) : (
            <>
              {/* Category Champions */}
              {isCreditTL ? (
                <div className="grid grid-cols-1 max-w-sm">
                  {/* Credit Underwriting Champion */}
                  <div className="p-4 rounded-2xl bg-emerald-50/90 border border-emerald-300 shadow-sm">
                    <span className="text-[10px] font-black text-emerald-800 uppercase tracking-wider block mb-1">
                      🛡️ Credit Sleuth (Top Underwriter)
                    </span>
                    <div className="text-sm font-black text-slate-900 truncate">
                      {champions.creditChampion?.name || 'Awaiting Activity'}
                    </div>
                    <div className="text-xs font-black text-emerald-800 mt-1 font-mono">
                      {champions.creditChampion?.metrics?.primaryStatValue || `${champions.creditChampion?.completedCases ?? 0} Files Clear`}
                    </div>
                    <div className="text-[11px] text-slate-600 font-semibold mt-0.5 font-mono">
                      Files: {champions.creditChampion?.completedCases ?? 0}/{champions.creditChampion?.totalCases ?? 0} ({champions.creditChampion?.completionRate ?? 0}%)
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  {/* 1. Telecalling */}
                  <div className="p-3 rounded-2xl bg-teal-50/70 border border-teal-200 shadow-2xs">
                    <span className="text-[10px] font-bold text-teal-800 uppercase tracking-wider block mb-1">
                      📞 Top Caller
                    </span>
                    <div className="text-xs font-black text-slate-900 truncate">
                      {champions.callChampion?.name || 'Awaiting Activity'}
                    </div>
                    <div className="text-[11px] font-extrabold text-teal-800 mt-1 font-mono">
                      {champions.callChampion?.metrics?.primaryStatValue || `${champions.callChampion?.completedCases ?? 0} Converted`}
                    </div>
                    <div className="text-[10px] text-slate-600 font-semibold mt-0.5 font-mono">
                      Cases: {champions.callChampion?.completedCases ?? 0}/{champions.callChampion?.totalCases ?? 0} ({champions.callChampion?.completionRate ?? 0}%)
                    </div>
                  </div>

                  {/* 2. Credit Underwriting */}
                  <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 shadow-2xs">
                    <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block mb-1">
                      🛡️ Credit Sleuth
                    </span>
                    <div className="text-xs font-black text-slate-900 truncate">
                      {champions.creditChampion?.name || 'Awaiting Activity'}
                    </div>
                    <div className="text-[11px] font-extrabold text-emerald-800 mt-1 font-mono">
                      {champions.creditChampion?.metrics?.primaryStatValue || `${champions.creditChampion?.completedCases ?? 0} Files Clear`}
                    </div>
                    <div className="text-[10px] text-slate-600 font-semibold mt-0.5 font-mono">
                      Files: {champions.creditChampion?.completedCases ?? 0}/{champions.creditChampion?.totalCases ?? 0} ({champions.creditChampion?.completionRate ?? 0}%)
                    </div>
                  </div>

                  {/* 3. Sanction Team */}
                  <div className="p-3 rounded-2xl bg-teal-50/70 border border-teal-300 shadow-2xs">
                    <span className="text-[10px] font-bold text-teal-900 uppercase tracking-wider block mb-1">
                      🏦 Sanction Maestro
                    </span>
                    <div className="text-xs font-black text-slate-900 truncate">
                      {champions.sanctionChampion?.name || 'Awaiting Activity'}
                    </div>
                    <div className="text-[11px] font-extrabold text-teal-900 mt-1 font-mono">
                      {champions.sanctionChampion?.metrics?.primaryStatValue || champions.sanctionChampion?.metrics?.secondaryStatValue || '₹0'}
                    </div>
                    <div className="text-[10px] text-slate-600 font-semibold mt-0.5 font-mono">
                      Cases: {champions.sanctionChampion?.completedCases ?? 0}/{champions.sanctionChampion?.totalCases ?? 0} ({champions.sanctionChampion?.completionRate ?? 0}%)
                    </div>
                  </div>

                  {/* 4. Collection */}
                  <div className="p-3 rounded-2xl bg-orange-50/50 border border-orange-200">
                    <span className="text-[10px] font-bold text-orange-700 uppercase tracking-wider block mb-1">
                      💼 Recovery King
                    </span>
                    <div className="text-xs font-black text-slate-900 truncate">
                      {champions.collectionChampion?.name || 'Awaiting Activity'}
                    </div>
                    <div className="text-[11px] font-extrabold text-orange-700 mt-1 font-mono">
                      {champions.collectionChampion?.metrics?.primaryStatValue || '₹0'}
                    </div>
                    <div className="text-[10px] text-slate-600 font-semibold mt-0.5 font-mono">
                      Accounts: {champions.collectionChampion?.completedCases ?? 0}/{champions.collectionChampion?.totalCases ?? 0} ({champions.collectionChampion?.completionRate ?? 0}%)
                    </div>
                  </div>

                  {/* 5. Accounts */}
                  <div className="p-3 rounded-2xl bg-emerald-50/50 border border-emerald-200 col-span-2 sm:col-span-1">
                    <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block mb-1">
                      ⚡ Disbursal Dynamo
                    </span>
                    <div className="text-xs font-black text-slate-900 truncate">
                      {champions.accountsChampion?.name || 'Awaiting Activity'}
                    </div>
                    <div className="text-[11px] font-extrabold text-emerald-700 mt-1 font-mono">
                      {champions.accountsChampion?.metrics?.primaryStatValue || '2 Payouts'}
                    </div>
                    <div className="text-[10px] text-slate-600 font-semibold mt-0.5 font-mono">
                      Payouts: {champions.accountsChampion?.completedCases ?? 0}/{champions.accountsChampion?.totalCases ?? 0} ({champions.accountsChampion?.completionRate ?? 0}%)
                    </div>
                  </div>
                </div>
              )}

              {/* Department Selector Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                {deptTabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = selectedDept === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setSelectedDept(tab.id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                      <span className="text-[10px] opacity-80">({tab.count})</span>
                    </button>
                  );
                })}
              </div>

              {/* Leaderboard Table */}
              <div className="border border-slate-200 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-3 text-center w-12">#</th>
                      <th className="py-2.5 px-3">Officer</th>
                      <th className="py-2.5 px-3">Department</th>
                      <th className="py-2.5 px-3 text-center">Total Cases</th>
                      <th className="py-2.5 px-3 text-center">Completed</th>
                      <th className="py-2.5 px-3 text-center">Completion Rate</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeList.map((officer, idx) => {
                      const totalCases = officer.totalCases ?? officer.casesTotal ?? officer.metrics?.leadsAssigned ?? officer.metrics?.filesAssigned ?? officer.leadsProcessed ?? 0;
                      const completed = officer.completedCases ?? officer.casesCompleted ?? officer.conversions ?? officer.metrics?.conversions ?? officer.metrics?.verifiedCount ?? 0;
                      const rate = officer.completionRate ?? (totalCases > 0 ? Number(((completed / totalCases) * 100).toFixed(1)) : 0);

                      return (
                        <tr key={officer.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-3 text-center">
                            {getRankBadge(selectedDept === 'all' ? (officer.rank || idx + 1) : (officer.deptRank || idx + 1))}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">
                            {officer.name}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 font-medium">
                            {officer.departmentName || officer.role}
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold text-slate-800 font-mono">
                            {totalCases} Cases
                          </td>
                          <td className="py-2.5 px-3 text-center font-black text-emerald-700 font-mono">
                            {completed} Completed
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                              rate >= 70 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                              rate >= 30 ? 'bg-teal-50 text-teal-700 border border-teal-200' :
                              'bg-slate-100 text-slate-600'
                            }`}>
                              {completed}/{totalCases} ({rate}%)
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                officer.liveStatus === 'ONLINE'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : officer.liveStatus === 'IDLE'
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {officer.liveStatus || 'OFFLINE'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
