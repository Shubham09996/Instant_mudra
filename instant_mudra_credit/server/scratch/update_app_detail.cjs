const fs = require('fs');

// 1. Update ApplicationDetailView.jsx
let appDetail = fs.readFileSync('client/src/components/ApplicationDetailView.jsx', 'utf8');

// A. Insert rawFollowups / pendingFollowups right after app definition
const targetAppDef = '    cycleNumber,\n  };';
if (appDetail.includes(targetAppDef) && !appDetail.includes('const pendingFollowups =')) {
  const replacementAppDef = `    cycleNumber,
  };

  const rawFollowups = Array.isArray(liveDetail?.followups)
    ? liveDetail.followups
    : Array.isArray(rawLead?.followups)
    ? rawLead.followups
    : [];
  const pendingFollowups = rawFollowups.filter((f) => (f.status || 'PENDING').toUpperCase() === 'PENDING');`;
  appDetail = appDetail.replace(targetAppDef, replacementAppDef);
  console.log('App definition updated with pendingFollowups');
} else {
  console.log('pendingFollowups already present or app def not found');
}

// B. Add Schedule Follow-Up button in Underwriting Desk action buttons
const targetButtons = `<div className="flex items-center gap-2 flex-wrap">
            {/* Status-aware Action Buttons:`;
const replacementButtons = `<div className="flex items-center gap-2 flex-wrap">
            {/* Schedule Follow-Up & Callback Alarm Button */}
            <button
              type="button"
              onClick={openFollowupModal}
              disabled={actionLoading}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black text-teal-900 bg-teal-50 border border-teal-300 hover:bg-teal-100 cursor-pointer active:scale-95 transition-all shadow-2xs"
              title="Schedule customer follow-up reminder / callback"
            >
              <span>⏰</span>
              <span>Schedule Follow-Up</span>
            </button>

            {/* Status-aware Action Buttons:`;

if (appDetail.includes(targetButtons) && !appDetail.includes('title="Schedule customer follow-up reminder / callback"')) {
  appDetail = appDetail.replace(targetButtons, replacementButtons);
  console.log('Added Schedule Follow-Up button to action bar');
} else {
  console.log('Schedule Follow-Up button already present or target not found');
}

// C. Add Active Follow-Up Reminder Banner above Remarks Input
const targetRemarks = '        {/* Remarks Input & Submission */}';
const followupBanner = `        {/* Active Follow-Up & Callback Reminders */}
        {pendingFollowups.length > 0 && (
          <div className="p-3 bg-gradient-to-r from-teal-50 via-emerald-50 to-amber-50 border border-teal-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-2.5 w-2.5 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-teal-600"></span>
                </span>
                <span className="text-xs font-black uppercase text-teal-900 tracking-wider">
                  ⏰ Active Follow-Up / Callback Alarm ({pendingFollowups.length})
                </span>
              </div>
              <button
                type="button"
                onClick={openFollowupModal}
                className="text-[11px] font-bold text-teal-700 hover:text-teal-900 underline cursor-pointer"
              >
                + Add Another Follow-up
              </button>
            </div>

            <div className="space-y-1.5">
              {pendingFollowups.map((f) => {
                const isPastDue = new Date(f.followup_time).getTime() <= Date.now();
                return (
                  <div
                    key={f.id}
                    className={\`p-2.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2 \${
                      isPastDue
                        ? 'bg-rose-50/90 border-rose-300 text-rose-950'
                        : 'bg-white/90 border-teal-200 text-slate-800'
                    }\`}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={\`text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider \${
                            isPastDue
                              ? 'bg-rose-600 text-white animate-pulse'
                              : 'bg-teal-600 text-white'
                          }\`}
                        >
                          {isPastDue ? 'DUE NOW / OVERDUE' : 'SCHEDULED'}
                        </span>
                        <span className="text-xs font-black">
                          {new Date(f.followup_time).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </span>
                        <span className="text-[11px] font-bold text-slate-600">
                          • {f.purpose}
                        </span>
                        {f.priority && (
                          <span
                            className={\`text-[9.5px] font-extrabold px-1.5 py-0.2 rounded border \${
                              f.priority === 'URGENT'
                                ? 'bg-red-100 text-red-800 border-red-300'
                                : f.priority === 'HIGH'
                                ? 'bg-amber-100 text-amber-800 border-amber-300'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }\`}
                          >
                            {f.priority}
                          </span>
                        )}
                      </div>
                      {f.remarks && (
                        <p className="text-xs text-slate-700 font-medium truncate max-w-xl">
                          {f.remarks}
                        </p>
                      )}
                      {f.officer_name && (
                        <p className="text-[10.5px] text-slate-400">
                          By {f.officer_name} ({f.officer_role || 'Credit Officer'})
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCompleteFollowup(f.id)}
                      className="self-end sm:self-center shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black text-emerald-800 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 cursor-pointer active:scale-95 transition-all"
                      title="Mark this follow-up as completed"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark Done</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}\n\n` + targetRemarks;

if (appDetail.includes(targetRemarks) && !appDetail.includes('Active Follow-Up / Callback Alarm')) {
  appDetail = appDetail.replace(targetRemarks, followupBanner);
  console.log('Added Active Follow-Up banner above Remarks');
} else {
  console.log('Follow-up banner already present or targetRemarks not found');
}

// D. Add Follow-Up Modal before the end of the file
const targetModalEnd = '      )}\n    </div>\n  );\n}';
const followupModal = `      )}

      {/* ── Follow-Up & Callback Alarm Modal ── */}
      {showFollowupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center text-lg shadow-2xs">
                  ⏰
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">
                    Schedule Customer Follow-Up &amp; Callback Alarm
                  </h3>
                  <p className="text-[11px] text-slate-400 font-semibold">
                    Lead: {app.leadId} • {app.name} ({app.phone})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowFollowupModal(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleScheduleFollowup} className="space-y-3.5">
              {/* Follow-up Purpose / Reason */}
              <div>
                <label className="block text-[10.5px] font-black uppercase text-slate-500 tracking-wider mb-1">
                  Follow-Up Purpose / Reason *
                </label>
                <select
                  value={followupPurpose}
                  onChange={(e) => setFollowupPurpose(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-teal-600 focus:bg-white cursor-pointer"
                >
                  {FOLLOWUP_PURPOSES.map((p, idx) => (
                    <option key={idx} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              {/* Custom Reason Field if "Custom Reason / Other" selected */}
              {followupPurpose === 'Custom Reason / Other (Specify below)' && (
                <div>
                  <label className="block text-[10.5px] font-black uppercase text-teal-700 tracking-wider mb-1">
                    Specify Custom Follow-up Reason *
                  </label>
                  <input
                    type="text"
                    required
                    value={followupCustomReason}
                    onChange={(e) => setFollowupCustomReason(e.target.value)}
                    placeholder="Enter custom callback reason (e.g. Salary credited on 7th, call back at 4 PM)..."
                    className="w-full bg-teal-50/50 border border-teal-300 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
                  />
                </div>
              )}

              {/* Quick Time Selection Chips */}
              <div>
                <label className="block text-[10.5px] font-black uppercase text-slate-500 tracking-wider mb-1.5">
                  Quick Time Selection
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setQuickFollowupMinutes(30)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 cursor-pointer active:scale-95 transition-all"
                  >
                    +30 Mins
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickFollowupMinutes(60)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 cursor-pointer active:scale-95 transition-all"
                  >
                    +1 Hour
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickFollowupMinutes(120)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 cursor-pointer active:scale-95 transition-all"
                  >
                    +2 Hours
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickFollowupMinutes(240)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 cursor-pointer active:scale-95 transition-all"
                  >
                    +4 Hours
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpecificFollowup(1, 11, 0)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 cursor-pointer active:scale-95 transition-all"
                  >
                    Tomorrow 11 AM
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpecificFollowup(1, 15, 0)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 cursor-pointer active:scale-95 transition-all"
                  >
                    Tomorrow 3 PM
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpecificFollowup(2, 11, 0)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 cursor-pointer active:scale-95 transition-all"
                  >
                    Day After 11 AM
                  </button>
                </div>
              </div>

              {/* Exact Follow-up Date & Time */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10.5px] font-black uppercase text-slate-500 tracking-wider mb-1">
                    Follow-Up Date &amp; Time *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={followupTime}
                    onChange={(e) => setFollowupTime(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-black uppercase text-slate-500 tracking-wider mb-1">
                    Priority Level
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    {['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((pri) => (
                      <button
                        key={pri}
                        type="button"
                        onClick={() => setFollowupPriority(pri)}
                        className={\`py-2 rounded-xl text-[10px] font-black transition-all cursor-pointer border \${
                          followupPriority === pri
                            ? pri === 'URGENT'
                              ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                              : pri === 'HIGH'
                              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                              : 'bg-teal-600 text-white border-teal-600 shadow-xs'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }\`}
                      >
                        {pri}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Follow-up Remarks */}
              <div>
                <label className="block text-[10.5px] font-black uppercase text-slate-500 tracking-wider mb-1">
                  Follow-Up Remarks &amp; Notes *
                </label>
                <textarea
                  required
                  value={followupRemarks}
                  onChange={(e) => setFollowupRemarks(e.target.value)}
                  placeholder="Detail why callback is needed (e.g. Customer stated salary credits on 5th, call back to collect latest bank statement)..."
                  rows={3}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs text-slate-800 outline-none focus:border-teal-600 focus:bg-white leading-relaxed"
                />
              </div>

              <div className="p-3 bg-teal-50 border border-teal-200 rounded-2xl flex items-start gap-2.5 text-teal-900 text-xs">
                <span className="text-base shrink-0">🔔</span>
                <div>
                  When this follow-up becomes due, a <b>chime sound alert</b> and real-time alarm notification will ring for credit officers.
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowFollowupModal(false)}
                  disabled={followupSubmitting}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={followupSubmitting}
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-black text-white bg-teal-600 hover:bg-teal-700 cursor-pointer transition-all shadow-sm disabled:opacity-50"
                >
                  {followupSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Set Follow-Up &amp; Alarm</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}\n    </div>\n  );\n}`;

if (appDetail.includes(targetModalEnd) && !appDetail.includes('Schedule Customer Follow-Up &amp; Callback Alarm')) {
  appDetail = appDetail.replace(targetModalEnd, followupModal);
  console.log('Added Follow-Up Modal');
} else {
  console.log('Follow-Up Modal already present or targetModalEnd not found');
}

fs.writeFileSync('client/src/components/ApplicationDetailView.jsx', appDetail, 'utf8');
console.log('ApplicationDetailView.jsx successfully saved');
