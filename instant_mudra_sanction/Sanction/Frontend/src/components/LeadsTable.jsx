import React from 'react';
import { Eye, ChevronRight, Clock } from 'lucide-react';
import { formatSanctionDateTimeParts } from '../utils/dateFormat';

const formatLeadDateTime = (rawVal) => {
  if (!rawVal || rawVal === 'N/A' || rawVal === 'Unknown') return '';
  const dt = new Date(rawVal);
  if (isNaN(dt.getTime())) return String(rawVal);
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const y = dt.getFullYear();
  const hours24 = dt.getHours();
  const ampm = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = String(hours24 % 12 || 12).padStart(2, '0');
  const mins = String(dt.getMinutes()).padStart(2, '0');
  return `${d}-${m}-${y}, ${hours12}:${mins} ${ampm}`;
};

export default function LeadsTable({ leads, onReview, currentTab, showSanctionStaff = false }) {
  const isRejectedTab = currentTab === 'rejected';
  const getStatusBadge = (lead) => {
    let status = lead.status;
    let stage = lead.stage;

    // Active loans page override as shown in screenshot 6
    if (currentTab === 'active_loans') {
      status = 'DISBURSED';
      stage = 'DISBURSED';
    }

    let badgeClass = 'bg-slate-100 text-slate-700 border border-slate-200';
    const sUpper = String(status || '').toUpperCase();
    if (sUpper.includes('HOLD')) {
      badgeClass = 'bg-amber-50 text-amber-700 border border-amber-200';
    } else if (sUpper.includes('REJECT') || sUpper.includes('DECLINE')) {
      badgeClass = 'bg-rose-50 text-rose-700 border border-rose-200';
    } else if (status === 'SENT TO ACCOUNT' || sUpper.includes('APPROV') || sUpper.includes('ACCOUNTS')) {
      badgeClass = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    } else if (status === 'DISBURSED' || sUpper.includes('DISBURS') || sUpper.includes('ACTIVE')) {
      badgeClass = 'bg-blue-50 text-blue-700 border border-blue-200';
    } else if (status === 'CLOSED' || sUpper.includes('CLOSE')) {
      badgeClass = 'bg-slate-100 text-slate-700 border border-slate-200';
    } else if (status === 'PENDING' || sUpper.includes('PENDING')) {
      badgeClass = 'bg-slate-100 text-slate-700 border border-slate-200';
    }

    const holdUntilVal = lead.hold_until || lead.holdUntil;
    const holdNotesVal = lead.hold_notes || lead.holdNotes || (sUpper.includes('HOLD') ? lead.notes : null);
    let isHoldDue = false;
    let holdFormatted = '';
    if (holdUntilVal) {
      const dt = new Date(holdUntilVal);
      if (!isNaN(dt.getTime())) {
        isHoldDue = Date.now() >= dt.getTime();
        const d = String(dt.getDate()).padStart(2, '0');
        const m = String(dt.getMonth() + 1).padStart(2, '0');
        const y = dt.getFullYear();
        const hh = String(dt.getHours()).padStart(2, '0');
        const mm = String(dt.getMinutes()).padStart(2, '0');
        holdFormatted = `${d}-${m}-${y} ${hh}:${mm}`;
      }
    }

    return (
      <div className="flex flex-col items-start gap-1">
        <span
          className={`px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${badgeClass}`}
        >
          {status}
        </span>
        {stage && (
          <div className="text-[10px] text-slate-500 font-semibold flex items-center gap-1">
            <span className="text-slate-400 font-normal">Stage:</span>
            <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 font-bold uppercase text-[9px] border border-slate-200">
              {stage}
            </span>
          </div>
        )}
        {holdFormatted && (
          <div className="mt-0.5 flex flex-col gap-0.5">
            <span
              className={`inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                isHoldDue
                  ? 'bg-rose-50 text-rose-700 border-rose-300 animate-pulse'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <Clock size={8.5} />
              <span>{isHoldDue ? 'Expired: ' : 'Hold: '} {holdFormatted}</span>
            </span>
            {holdNotesVal && (
              <span className="text-[9px] text-slate-500 max-w-[150px] truncate" title={holdNotesVal}>
                {holdNotesVal}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead
            style={{ backgroundColor: '#064e3b' }}
            className="text-white uppercase text-[10px] font-black tracking-wider"
          >
            <tr>
              <th className="px-4 py-3.5">Lead / Applicant</th>
              <th className="px-4 py-3.5">Contact Details</th>
              <th className="px-4 py-3.5">Location</th>
              <th className="px-4 py-3.5">Loan Amount</th>
              <th className="px-4 py-3.5">Tenure</th>
              <th className="px-4 py-3.5">CIBIL Score</th>
              {showSanctionStaff && <th className="px-4 py-3.5">Sanction Staff</th>}
              <th className="px-4 py-3.5">In Sanction</th>
              {isRejectedTab && <th className="px-4 py-3.5">Rejected By</th>}
              {isRejectedTab && <th className="px-4 py-3.5">Remarks</th>}
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {leads.map((lead, idx) => (
              <tr
                key={`${lead.id}-${idx}`}
                onClick={() => onReview(lead)}
                className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
              >
                {/* Lead / Applicant */}
                <td className="px-4 py-3.5">
                  <div className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                    {(lead.reloan_cycle || lead.reloanCycle || (lead.is_reloan || lead.isReloan ? (lead.reloan_badge?.match(/R\d+/i)?.[0] || 'R1') : null)) && (
                      <span className="bg-amber-100 text-amber-800 border border-amber-300 font-black text-[9.5px] px-1.5 py-0.2 rounded uppercase shrink-0">
                        [{lead.reloan_cycle || lead.reloanCycle || (lead.is_reloan || lead.isReloan ? (lead.reloan_badge?.match(/R\d+/i)?.[0] || 'R1') : 'R1')}]
                      </span>
                    )}
                    <span>{lead.name}</span>
                  </div>
                  <div className="font-mono text-[10px] font-bold text-slate-500 mt-0.5">
                    {lead.id}
                  </div>
                  {(() => {
                    const appearedFormatted = formatLeadDateTime(
                      lead.appeared_at || lead.appearedAt || lead.sanction_appeared_at || lead.created_at
                    );
                    if (!appearedFormatted) return null;
                    return (
                      <div
                        className="mt-1 inline-flex items-center gap-1 text-[9.5px] font-semibold text-teal-700 bg-teal-50/80 border border-teal-200/70 px-1.5 py-0.5 rounded"
                        title={`Lead appeared: ${appearedFormatted}`}
                      >
                        <Clock size={9} className="shrink-0" />
                        <span>{appearedFormatted}</span>
                      </div>
                    );
                  })()}
                </td>

                {/* Contact Details */}
                <td className="px-4 py-3.5">
                  <div className="font-medium text-slate-800">
                    {lead.mobile || '—'}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate max-w-[180px]">
                    {lead.email || '—'}
                  </div>
                </td>

                {/* Location & Branch */}
                <td className="px-4 py-3.5">
                  <div className="font-medium text-slate-800">
                    {lead.city || '—'}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {lead.state || ''}
                  </div>
                  {(lead.branch_name || lead.lead_branch_name || (lead.branch && lead.branch !== 'N/A')) && (
                    <div className="mt-0.5 inline-block text-[9.5px] font-bold text-teal-700 bg-teal-50 border border-teal-200 px-1.5 py-0.2 rounded">
                      {lead.branch_name || lead.lead_branch_name || lead.branch}
                    </div>
                  )}
                </td>

                {/* Loan Amount */}
                <td className="px-4 py-3.5 font-extrabold text-slate-900 text-sm">
                  {lead.amount || (lead.loanAmount ? `₹${Number(lead.loanAmount).toLocaleString('en-IN')}` : (lead.requested_amount ? `₹${Number(lead.requested_amount).toLocaleString('en-IN')}` : '—'))}
                </td>

                {/* Tenure */}
                <td className="px-4 py-3.5 font-medium text-slate-600">
                  {lead.tenure ? `${lead.tenure} Days` : '—'}
                </td>

                {/* CIBIL Score */}
                <td className="px-4 py-3.5">
                  {(() => {
                    const rawScore = lead.cibil_score ?? lead.score ?? lead.cibilScore ?? lead.crif_score ?? lead.experian_score ?? (lead.bureau && (lead.bureau.score || lead.bureau.cibil_score));
                    const numScore = Number(rawScore);
                    const hasValidScore = rawScore !== null && rawScore !== undefined && rawScore !== '' && rawScore !== 'N/A' && rawScore !== '—' && (!isNaN(numScore) ? numScore > 0 : true);

                    let badgeClass = 'border-slate-300 bg-slate-50 text-slate-700';
                    if (hasValidScore && !isNaN(numScore)) {
                      if (numScore >= 750) badgeClass = 'border-emerald-300 bg-emerald-50 text-emerald-700';
                      else if (numScore >= 650) badgeClass = 'border-teal-300 bg-teal-50 text-teal-700';
                      else if (numScore >= 550) badgeClass = 'border-amber-300 bg-amber-50 text-amber-700';
                      else badgeClass = 'border-rose-300 bg-rose-50 text-rose-700';
                    }

                    return (
                      <span className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold border ${badgeClass}`}>
                        {hasValidScore ? (numScore > 0 ? numScore : rawScore) : '—'}
                      </span>
                    );
                  })()}
                </td>

                {/* Sanction Staff (Sanction Head view) */}
                {showSanctionStaff && (
                  <td className="px-4 py-3.5">
                    {(() => {
                      const assignedName = lead.sanction_assigned_to_name || (lead.sanction_assigned_to || lead.sanction_manager_id ? lead.sanction_officer_name : null);
                      const workedByName = lead.sanction_worked_by_name || lead.sanctionWorkedBy || lead.officers?.sanction_worked_by_name;
                      return (
                        <div className="flex flex-col items-start gap-1">
                          {workedByName ? (
                            <span className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-extrabold whitespace-nowrap">
                              Worked: {workedByName}
                            </span>
                          ) : null}
                          <span className={`text-[10px] font-semibold whitespace-nowrap ${assignedName ? 'text-slate-700' : 'text-amber-600'}`}>
                            {assignedName ? `Assigned: ${assignedName}` : 'Unassigned'}
                          </span>
                        </div>
                      );
                    })()}
                  </td>
                )}

                {/* In Sanction Date & Time */}
                <td className="px-4 py-3.5">
                  {(() => {
                    const parts = formatSanctionDateTimeParts(
                      lead.sanction_received_at || lead.sanctionReceivedAt || lead.sanction_assigned_at
                    );
                    if (!parts) {
                      return <span className="text-[10px] font-semibold text-slate-400">—</span>;
                    }
                    return (
                      <div className="flex flex-col items-start whitespace-nowrap">
                        <span className="text-[11px] font-bold text-slate-800">{parts.date}</span>
                        <span className="text-[10px] font-semibold text-teal-700 inline-flex items-center gap-1 mt-0.5">
                          <Clock size={9.5} className="shrink-0" />
                          <span>{parts.time}</span>
                        </span>
                      </div>
                    );
                  })()}
                </td>
                {/* Rejected By & Remarks (Rejected Tab) */}
                {isRejectedTab && (
                  <td className="px-4 py-3.5">
                    {(() => {
                      const rejByRaw = lead.rejected_by || lead.rejectedBy || '';
                      const rejBy = String(rejByRaw).replace(/^REJECTED\s+BY\s+/i, '').trim() || 'System';
                      const rejRole = lead.rejected_by_role || lead.rejectedByRole || '';
                      const rejAt = formatLeadDateTime(lead.rejected_at || lead.rejectedAt);
                      return (
                        <div className="flex flex-col items-start gap-1">
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-extrabold whitespace-nowrap">
                            {rejBy}
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {rejRole && (
                              <span className="text-[9px] font-bold uppercase px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                {rejRole}
                              </span>
                            )}
                            {rejAt && (
                              <span className="text-[9px] font-medium text-slate-400 whitespace-nowrap">
                                {rejAt}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </td>
                )}
                {isRejectedTab && (
                  <td className="px-4 py-3.5 max-w-[240px]">
                    {(() => {
                      const remarks =
                        lead.rejection_remarks ||
                        lead.rejectionRemarks ||
                        (Array.isArray(lead.rejection_reasons)
                          ? lead.rejection_reasons.filter(Boolean).join('; ')
                          : lead.rejection_reasons) ||
                        'No remarks recorded';
                      return (
                        <div
                          className="text-[11px] font-medium text-slate-700 line-clamp-2 break-words"
                          title={remarks}
                        >
                          {remarks}
                        </div>
                      );
                    })()}
                  </td>
                )}

                {/* Status */}
                <td className="px-4 py-3.5">
                  {getStatusBadge(lead)}
                  {!isRejectedTab && (String(lead.status || '').toUpperCase().includes('REJECT') || String(lead.status || '').toUpperCase().includes('DECLINE')) && (lead.rejected_by || lead.rejection_remarks) && (
                    <div className="mt-1 text-[9.5px] text-rose-700 font-semibold max-w-[170px] truncate" title={`${lead.rejected_by || ''} ${lead.rejection_remarks ? `- ${lead.rejection_remarks}` : ''}`}>
                      {lead.rejected_by ? `By: ${String(lead.rejected_by).replace(/^REJECTED\s+BY\s+/i, '')}` : ''}
                    </div>
                  )}
                </td>

                {/* Action */}
                <td className="px-4 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onReview(lead);
                    }}
                    style={{
                      background: 'linear-gradient(135deg, #0d9488 0%, #0d9488 100%)',
                      color: '#ffffff',
                      padding: '5px 14px',
                      borderRadius: '9999px',
                      fontWeight: '700',
                      fontSize: '11px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      boxShadow: '0 2px 6px rgba(13, 148, 136, 0.35)',
                      border: 'none',
                      cursor: 'pointer'
                    }}
                    className="hover:brightness-110 active:scale-95 transition-all"
                  >
                    <Eye size={12} />
                    <span>Review</span>
                    <ChevronRight size={11} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
