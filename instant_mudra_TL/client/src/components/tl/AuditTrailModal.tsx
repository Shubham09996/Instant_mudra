import React, { useState } from 'react';
import {
  X,
  ShieldCheck,
  Search,
  Calendar,
  ChevronLeft,
  ChevronRight,
  UserCheck,
  FileText
} from 'lucide-react';
import { ReassignmentAuditResponse } from '../../types/tl';

interface AuditTrailModalProps {
  isOpen: boolean;
  onClose: () => void;
  auditData: ReassignmentAuditResponse | undefined;
  isLoading: boolean;
  page: number;
  onPageChange: (newPage: number) => void;
  search: string;
  onSearchChange: (newSearch: string) => void;
}

export const AuditTrailModal: React.FC<AuditTrailModalProps> = ({
  isOpen,
  onClose,
  auditData,
  isLoading,
  page,
  onPageChange,
  search,
  onSearchChange
}) => {
  if (!isOpen) return null;

  const logs = auditData?.logs || [];
  const pagination = auditData?.pagination || { totalCount: 0, totalPages: 1 };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/40 backdrop-blur-xs animate-fade-in text-slate-800">
      <div className="bg-white w-full max-w-4xl rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-float-up max-h-[92vh] sm:max-h-[88vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-100 bg-slate-50/80">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 sm:p-2.5 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex-shrink-0">
              <ShieldCheck className="w-4 sm:w-5 h-4 sm:h-5" />
            </div>
            <div className="truncate">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2 font-display truncate">
                <span>Transfer History</span>
                <span className="hidden xs:inline px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                  Audit Logs
                </span>
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate hidden sm:block">
                Track lead reassignments, destination loan officers, timestamps, and initiator details
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors flex-shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search */}
        <div className="px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-100 bg-slate-50/40 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by Lead ID or loan officer name..."
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 shadow-2xs font-medium"
            />
          </div>
          <div className="text-xs text-slate-500 font-medium self-end sm:self-auto">
            Total Records: <strong className="text-slate-800 font-bold">{pagination.totalCount}</strong>
          </div>
        </div>

        {/* Table Content */}
        <div className="p-3 sm:p-6 overflow-y-auto flex-1">
          {isLoading ? (
            <div className="space-y-3 animate-pulse">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-12 bg-slate-100 rounded-xl" />
              ))}
            </div>
          ) : logs.length === 0 ? (
            <div className="text-center py-12 text-slate-500 text-xs">
              No lead transfer audit logs recorded yet.
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 overflow-x-auto shadow-2xs">
              <table className="w-full text-left border-collapse text-xs whitespace-nowrap sm:whitespace-normal">
                <thead>
                  <tr className="bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                    <th className="py-3 px-4">Date &amp; Time</th>
                    <th className="py-3 px-4">Lead Ref</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Assigned To</th>
                    <th className="py-3 px-4">Transferred By</th>
                    <th className="py-3 px-4">Reason / Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-teal-50/20 transition-colors">
                      <td className="py-3 px-4 text-slate-500 font-mono whitespace-nowrap">
                        {log.createdAt || log.timestamp}
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-mono font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                          {log.leadId ? `ID-${log.leadId}` : `Log #${log.id}`}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-slate-600 font-medium">
                        {log.action || 'REASSIGN'}
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                          {log.targetTelecallerName}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {log.reassignedBy}
                      </td>

                      <td className="py-3 px-4 text-slate-600 italic max-w-xs truncate">
                        {log.reason || 'Team re-allocation'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer pagination */}
        <div className="px-6 py-3 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between text-xs text-slate-500">
          <div>
            Page <strong className="text-slate-800">{page}</strong> of <strong className="text-slate-800">{pagination.totalPages}</strong>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              className="p-1 rounded bg-white border border-slate-200 disabled:opacity-40 hover:bg-slate-100 shadow-2xs"
            >
              <ChevronLeft className="w-4 h-4 text-slate-600" />
            </button>
            <button
              onClick={() => onPageChange(page + 1)}
              disabled={page >= pagination.totalPages}
              className="p-1 rounded bg-white border border-slate-200 disabled:opacity-40 hover:bg-slate-100 shadow-2xs"
            >
              <ChevronRight className="w-4 h-4 text-slate-600" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
