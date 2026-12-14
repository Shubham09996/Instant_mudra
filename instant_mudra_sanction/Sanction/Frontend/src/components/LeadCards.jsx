import React from 'react';
import { User, Phone, MapPin, Eye, ChevronRight, Clock } from 'lucide-react';
import { useLeads } from '../context/LeadsContext';
import { formatSanctionDateTime } from '../utils/dateFormat';

export default function LeadCards({ leads, onReview, currentTab }) {
  const { isSanctionHead } = useLeads();
  const getStatusBadge = (lead) => {
    let status = lead.status;
    let stage = lead.stage;

    if (currentTab === 'active_loans') {
      status = 'DISBURSED';
      stage = 'DISBURSED';
    }

    let badgeClass = 'bg-slate-100 text-slate-700 border border-slate-200';
    if (status === 'SENT TO ACCOUNT') {
      badgeClass = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    } else if (status === 'DISBURSED') {
      badgeClass = 'bg-blue-50 text-blue-700 border border-blue-200';
    } else if (status === 'CLOSED') {
      badgeClass = 'bg-slate-100 text-slate-700 border border-slate-200';
    }

    return (
      <div className="flex flex-col items-end gap-1 flex-shrink-0">
        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${badgeClass}`}>
          {status}
        </span>
        {stage && (
          <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-bold uppercase border border-slate-200">
            Stage: {stage}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      {leads.map((lead, idx) => (
        <div
          key={`${lead.id}-${idx}`}
          onClick={() => onReview(lead)}
          className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group"
        >
          <div>
            {/* Header info */}
            <div className="flex items-start justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 font-bold text-xs flex-shrink-0">
                  <User size={14} />
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-900 text-xs line-clamp-1 group-hover:text-[#0d9488] transition-colors flex items-center gap-1.5">
                    {(lead.reloan_cycle || lead.reloanCycle || (lead.is_reloan || lead.isReloan ? (lead.reloan_badge?.match(/R\d+/i)?.[0] || 'R1') : null)) && (
                      <span className="bg-amber-100 text-amber-800 border border-amber-300 font-black text-[9px] px-1.5 py-0.2 rounded uppercase shrink-0">
                        [{lead.reloan_cycle || lead.reloanCycle || (lead.is_reloan || lead.isReloan ? (lead.reloan_badge?.match(/R\d+/i)?.[0] || 'R1') : 'R1')}]
                      </span>
                    )}
                    <span>{lead.name}</span>
                  </h4>
                  <span className="font-mono text-[10px] font-bold text-[#0d9488]">
                    {lead.id}
                  </span>
                </div>
              </div>

              {getStatusBadge(lead)}
            </div>

            {/* Loan Amount & Tenure Box */}
            <div className="bg-slate-50 rounded-xl p-2.5 mb-3 flex items-center justify-between">
              <div>
                <div className="text-[9px] uppercase font-bold text-slate-400">
                  Loan Amount
                </div>
                <div className="text-base font-black text-slate-900">
                  {lead.amount}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[9px] uppercase font-bold text-slate-400">
                  Tenure
                </div>
                <div className="text-xs font-bold text-slate-700">
                  {lead.tenure} Days
                </div>
              </div>
            </div>

            {/* Details */}
            <div className="space-y-1.5 text-[11px] text-slate-600 mb-4">
              <div className="flex items-center gap-1.5">
                <Phone size={12} className="text-slate-400 flex-shrink-0" />
                <span className="truncate">{lead.mobile || '—'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <MapPin size={12} className="text-slate-400 flex-shrink-0" />
                <span className="truncate">
                  {lead.city ? `${lead.city}, ${lead.state}` : 'Location N/A'}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                <span className="text-[10px] text-slate-400 font-bold uppercase">
                  CIBIL Score
                </span>
                {(() => {
                  const rawScore = lead.cibil_score ?? lead.score ?? lead.cibilScore ?? lead.crif_score ?? lead.experian_score ?? (lead.bureau && (lead.bureau.score || lead.bureau.cibil_score));
                  const numScore = Number(rawScore);
                  const hasValidScore = rawScore !== null && rawScore !== undefined && rawScore !== '' && rawScore !== 'N/A' && rawScore !== '—' && (!isNaN(numScore) ? numScore > 0 : true);
                  return (
                    <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${
                      hasValidScore
                        ? (!isNaN(numScore) && numScore >= 650 ? 'border-teal-300 bg-teal-50 text-teal-700' : 'border-amber-300 bg-amber-50 text-amber-700')
                        : 'border-slate-300 bg-slate-50 text-slate-500'
                    }`}>
                      {hasValidScore ? (numScore > 0 ? numScore : rawScore) : 'N/A'}
                    </span>
                  );
                })()}
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                <span className="text-[10px] text-slate-400 font-bold uppercase flex items-center gap-1">
                  <Clock size={10} />
                  <span>In Sanction</span>
                </span>
                <span className="text-[10.5px] font-bold text-teal-700">
                  {formatSanctionDateTime(lead.sanction_received_at || lead.sanctionReceivedAt || lead.sanction_assigned_at)}
                </span>
              </div>
            </div>
          </div>

          {/* Card Footer */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-500 font-semibold truncate max-w-[145px]">
              {isSanctionHead
                ? `Sanction: ${lead.sanction_worked_by_name || lead.sanction_assigned_to_name || lead.sanction_officer_name || 'Unassigned'}`
                : lead.officer}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onReview(lead);
              }}
              style={{
                background: 'linear-gradient(135deg, #0d9488 0%, #0d9488 100%)',
                color: '#ffffff',
                padding: '4px 12px',
                borderRadius: '6px',
                fontWeight: '700',
                fontSize: '11px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                boxShadow: '0 2px 6px rgba(13, 148, 136, 0.35)',
                border: 'none',
                cursor: 'pointer'
              }}
              className="hover:brightness-110 active:scale-95 transition-all"
            >
              <Eye size={11} />
              <span>Review</span>
              <ChevronRight size={11} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
