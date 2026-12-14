import React, { useState } from 'react';
import {
  X,
  UserCheck,
  Search,
  ShieldAlert,
  Check,
  PhoneCall,
  FileCheck2,
  BadgePercent,
  Wallet,
  Coins,
  Building2,
  Users
} from 'lucide-react';
import { TelecallerCaseloadItem } from '../../types/tl';
import { TelecallerLiveBadge } from './TelecallerLiveBadge';

export type TargetDepartment = 'ALL' | 'TELECALLER' | 'CREDIT' | 'SANCTION' | 'ACCOUNTS' | 'COLLECTION';

interface ReassignModalProps {
  isOpen: boolean;
  onClose: () => void;
  leadUserIds: number[];
  telecallers: TelecallerCaseloadItem[];
  onConfirm: (targetStaffId: number, reason: string) => Promise<void>;
  isSubmitting?: boolean;
  isCreditTL?: boolean;
}

export const ReassignModal: React.FC<ReassignModalProps> = ({
  isOpen,
  onClose,
  leadUserIds,
  telecallers = [],
  onConfirm,
  isSubmitting = false,
  isCreditTL = false
}) => {
  const [selectedStaffId, setSelectedStaffId] = useState<number | null>(null);
  const [selectedDepartment, setSelectedDepartment] = useState<TargetDepartment>(isCreditTL ? 'CREDIT' : 'ALL');
  const [reason, setReason] = useState(
    isCreditTL
      ? 'Assigned to Credit Underwriter for document verification & CAM assessment'
      : 'Reassigned by Team Leader on Floor Desk'
  );
  const [search, setSearch] = useState('');

  if (!isOpen) return null;

  const getStaffDepartment = (role?: string): TargetDepartment => {
    if (!role) return 'TELECALLER';
    const r = role.toUpperCase();
    if (r.includes('SANCTION')) return 'SANCTION';
    if (r.includes('CREDIT') || r.includes('UNDERWRITER')) return 'CREDIT';
    if (r.includes('ACCOUNT') || r.includes('DISBURS') || r.includes('OPERAT')) return 'ACCOUNTS';
    if (r.includes('COLLECT') || r.includes('FIELD') || r.includes('RECOV')) return 'COLLECTION';
    return 'TELECALLER';
  };

  const getRoleBadge = (role?: string) => {
    if (!role) return { label: 'Telecaller', color: 'bg-teal-50 text-teal-800 border-teal-200' };
    const r = role.toUpperCase();
    if (r.includes('SANCTION')) return { label: 'Sanction Desk', color: 'bg-purple-50 text-purple-800 border-purple-200' };
    if (r.includes('CREDIT') || r.includes('UNDERWRITER')) return { label: 'Credit Underwriter', color: 'bg-teal-50 text-teal-800 border-teal-200' };
    if (r.includes('ACCOUNT') || r.includes('DISBURS') || r.includes('OPERAT')) return { label: 'Disbursal Officer', color: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    if (r.includes('COLLECT') || r.includes('FIELD')) return { label: 'Collections Officer', color: 'bg-amber-50 text-amber-800 border-amber-200' };
    return { label: role, color: 'bg-slate-100 text-slate-700 border-slate-200' };
  };

  const handleDepartmentTab = (dept: TargetDepartment) => {
    setSelectedDepartment(dept);
    setSelectedStaffId(null);
    switch (dept) {
      case 'TELECALLER':
        setReason('Reassigned to Telecaller for immediate customer followup & counseling');
        break;
      case 'CREDIT':
        setReason('Forwarded to Credit Desk for document underwriting & CAM calculation');
        break;
      case 'SANCTION':
        setReason('Forwarded to Sanction Desk for sanction approval & offer generation');
        break;
      case 'ACCOUNTS':
        setReason('Forwarded to Accounts & Disbursal Desk for payout settlement');
        break;
      case 'COLLECTION':
        setReason('Assigned to Collection & Recovery Desk for payment followup');
        break;
      default:
        setReason('Reassigned by Team Leader on Floor Desk');
        break;
    }
  };

  const isStaffOnline = (s: TelecallerCaseloadItem) =>
    Boolean(s.activeNow || s.isOnline || s.liveStatus === 'ONLINE' || (s as any).live_status === 'ONLINE');
  const isStaffIdle = (s: TelecallerCaseloadItem) =>
    Boolean(s.liveStatus === 'IDLE' || (s as any).live_status === 'IDLE');

  const onlineStaffCount = telecallers.filter(isStaffOnline).length;

  const sortedStaffList = [...telecallers].sort((a, b) => {
    const aVal = isStaffOnline(a) ? 2 : isStaffIdle(a) ? 1 : 0;
    const bVal = isStaffOnline(b) ? 2 : isStaffIdle(b) ? 1 : 0;
    if (bVal !== aVal) return bVal - aVal;
    return a.name.localeCompare(b.name);
  });

  const departmentTabs: { id: TargetDepartment; label: string; icon: any; count: number }[] = [
    {
      id: 'ALL',
      label: 'All Panels',
      icon: Users,
      count: telecallers.length
    },
    {
      id: 'TELECALLER',
      label: 'Telecalling',
      icon: PhoneCall,
      count: telecallers.filter((s) => getStaffDepartment(s.role) === 'TELECALLER').length
    },
    {
      id: 'CREDIT',
      label: 'Credit',
      icon: FileCheck2,
      count: telecallers.filter((s) => getStaffDepartment(s.role) === 'CREDIT').length
    },
    {
      id: 'SANCTION',
      label: 'Sanction',
      icon: BadgePercent,
      count: telecallers.filter((s) => getStaffDepartment(s.role) === 'SANCTION').length
    },
    {
      id: 'ACCOUNTS',
      label: 'Disbursal',
      icon: Wallet,
      count: telecallers.filter((s) => getStaffDepartment(s.role) === 'ACCOUNTS').length
    },
    {
      id: 'COLLECTION',
      label: 'Collections',
      icon: Coins,
      count: telecallers.filter((s) => getStaffDepartment(s.role) === 'COLLECTION').length
    }
  ];

  const filteredStaff = sortedStaffList.filter((s) => {
    const matchesDept = selectedDepartment === 'ALL' || getStaffDepartment(s.role) === selectedDepartment;
    const q = search.toLowerCase().trim();
    const matchesSearch =
      !q ||
      s.name.toLowerCase().includes(q) ||
      (s.email && s.email.toLowerCase().includes(q)) ||
      (s.phone && s.phone.includes(q)) ||
      (s.role && s.role.toLowerCase().includes(q));
    return matchesDept && matchesSearch;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaffId) return;
    await onConfirm(selectedStaffId, reason);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/40 backdrop-blur-xs animate-fade-in text-slate-800">
      <div className="bg-white w-full max-w-xl max-h-[92vh] flex flex-col rounded-3xl border border-slate-200/90 shadow-2xl overflow-hidden animate-float-up">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/80 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-2xl bg-teal-50 text-teal-700 border border-teal-200 flex-shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="truncate">
              <h3 className="text-base font-extrabold text-slate-900 tracking-tight font-display truncate">
                {isCreditTL
                  ? (leadUserIds.length > 1
                      ? `Assign ${leadUserIds.length} Leads to Credit Underwriter`
                      : 'Assign Lead to Credit Underwriter')
                  : (leadUserIds.length > 1
                      ? `Reassign ${leadUserIds.length} Leads Across Panels`
                      : 'Reassign Lead Across Departments')}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 truncate font-medium">
                {isCreditTL
                  ? 'Allocate borrower files to supervised credit underwriting officers'
                  : 'Allocate leads to Telecaller, Credit, Sanction, Disbursal, or Collections officers'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Active Online Officers Banner */}
          <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-[11px] font-semibold">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5 flex-shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
              </span>
              <span>
                {isCreditTL ? 'Credit Underwriters Available' : 'Panel Officers Available'} ({onlineStaffCount} Online · {telecallers.length} Total)
              </span>
            </div>
            <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">
              Active online staff prioritized at top
            </span>
          </div>

          {/* Target Department Selection Tabs */}
          {!isCreditTL ? (
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-2 font-display">
                1. Choose Destination Panel / Department
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
                {departmentTabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = selectedDepartment === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleDepartmentTab(tab.id)}
                      className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                        isActive
                          ? 'bg-white text-teal-900 shadow-xs ring-1 ring-teal-500/20'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 mb-1 ${isActive ? 'text-teal-600' : 'text-slate-400'}`} />
                      <span className="truncate w-full text-center">{tab.label}</span>
                      <span className={`text-[9px] px-1 rounded-full mt-0.5 font-mono ${isActive ? 'bg-teal-50 text-teal-700' : 'text-slate-400'}`}>
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-2xl p-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-indigo-700" />
                <span className="text-xs font-bold text-indigo-950">Target Desk: Credit Underwriting Officers</span>
              </div>
              <span className="text-[10px] font-black uppercase tracking-wider bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-full border border-indigo-200">
                Credit Track
              </span>
            </div>
          )}

          {/* Search & Assignee Selection */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 font-display">
                2. Select Staff Member ({filteredStaff.length} available)
              </label>
              {selectedStaffId && (
                <span className="text-[11px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                  Officer Selected
                </span>
              )}
            </div>

            <div className="relative mb-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                placeholder="Search officer by name, role, email, or phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 shadow-2xs font-medium"
              />
            </div>

            {/* Staff Cards List */}
            <div className="max-h-52 overflow-y-auto space-y-2 pr-1 border border-slate-200/90 rounded-2xl p-2 bg-slate-50/40">
              {filteredStaff.length === 0 ? (
                <div className="text-center py-7 px-4 text-xs font-medium bg-slate-50/80 rounded-xl border border-dashed border-slate-200">
                  <Users className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                  <p className="font-bold text-slate-700">No Officers Available</p>
                  <p className="text-[11px] text-slate-400 mt-1 max-w-sm mx-auto">
                    {telecallers.length === 0
                      ? 'No staff members are currently configured on the platform.'
                      : 'No staff members in this department match your search query.'}
                  </p>
                </div>
              ) : (
                filteredStaff.map((staff) => {
                  const isSelected = selectedStaffId === staff.id;
                  const badge = getRoleBadge(staff.role);
                  const isOnline = isStaffOnline(staff);
                  const isIdle = isStaffIdle(staff);
                  return (
                    <div
                      key={staff.id}
                      onClick={() => setSelectedStaffId(staff.id)}
                      className={`flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all border ${
                        isSelected
                          ? 'bg-teal-50/80 border-teal-500 text-slate-900 ring-2 ring-teal-500/20 shadow-xs'
                          : 'bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors ${
                            isSelected
                              ? 'border-teal-600 bg-teal-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-2 truncate font-display">
                            <span className="truncate">{staff.name}</span>
                            <span className={`px-2 py-0.2 rounded-full text-[9px] font-extrabold uppercase border ${badge.color}`}>
                              {badge.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono truncate mt-0.5">
                            {staff.phone || staff.email}
                          </div>
                        </div>
                      </div>

                      <div className="text-right flex-shrink-0 ml-2">
                        <span className="inline-block text-[10px] font-bold text-slate-700 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono">
                          {staff.activeLeadsCount ?? staff.totalAssigned ?? 0} cases assigned
                        </span>
                        <div className="flex items-center justify-end gap-1 mt-1">
                          {isOnline ? (
                            <>
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              <span className="text-[10px] text-emerald-600 font-bold">Online Now</span>
                            </>
                          ) : isIdle ? (
                            <>
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                              <span className="text-[10px] text-amber-600 font-semibold">Idle</span>
                            </>
                          ) : (
                            <>
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                              <span className="text-[10px] text-slate-400 font-medium">Offline</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Reassignment Reason */}
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1 font-display">
              3. Transfer Reason / Supervisory Note
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="E.g., Reassigned for priority documentation & Credit Underwriting review..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 shadow-2xs font-medium"
            />
            <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5 text-teal-600" />
              Transfer is permanently timestamped in the Friendly Salary compliance log.
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedStaffId || isSubmitting}
              className="px-5 py-2 text-xs font-black uppercase tracking-wider text-white bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              {isSubmitting ? (
                <>
                  <span className="animate-spin h-3.5 w-3.5 border-2 border-white border-t-transparent rounded-full" />
                  <span>Reassigning...</span>
                </>
              ) : (
                <>
                  <UserCheck className="w-4 h-4" />
                  <span>Confirm Transfer ({leadUserIds.length})</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
