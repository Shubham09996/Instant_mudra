import React from 'react';
import {
  FileText,
  Hourglass,
  CheckCircle,
  Clock,
  Folder,
  Check,
  X,
  Flag,
} from 'lucide-react';

export default function MetricCards({ metrics = {}, loading = false }) {
  const data = {
    dailyAssigned: metrics.dailyAssigned ?? 0,
    dailyAssignedSub: metrics.dailyAssignedSub || 'Cumulative cases in period',
    pendingVerification: metrics.pendingVerification ?? 0,
    pendingSub: metrics.pendingSub || 'Awaiting Credit specialist review',
    completedVerification: metrics.completedVerification ?? 0,
    completedSub: metrics.completedSub || 'Workflow clearance verified',
    avgTat: metrics.avgTat ?? '—',
    avgTatSub: metrics.avgTatSub || 'Turnaround time (avg)',
    totalCasesMtd: metrics.totalCasesMtd ?? 0,
    totalCasesMtdSub: metrics.totalCasesMtdSub || 'Logged in period',
    approvalRatio: metrics.approvalRatio ?? 0,
    approvedCount: metrics.approvedCount ?? 0,
    approvalSub: metrics.approvalSub,
    approvalDelta: metrics.approvalDelta,
    approvalPositive: metrics.approvalPositive !== false,
    rejectionRatio: metrics.rejectionRatio ?? 0,
    rejectedCount: metrics.rejectedCount ?? 0,
    rejectionSub: metrics.rejectionSub,
    rejectionDelta: metrics.rejectionDelta,
    rejectionPositive: metrics.rejectionPositive !== false,
    fraudDetected: metrics.fraudDetected ?? 0,
    fraudDetectedSub: metrics.fraudDetectedSub || 'Active confirmed threats',
    ingested: metrics.ingested ?? 0,
    cleared: metrics.cleared ?? 0,
    fraudFlags: metrics.fraudFlags ?? 0,
    slaTat: metrics.slaTat ?? '—',
  };

  // Clean TAT value & unit so no duplicate "days days" can ever appear
  const tatStr = String(data.avgTat || '').trim();
  let tatValueNode;
  if (!tatStr || tatStr === '—' || tatStr === '0' || tatStr === '0d') {
    tatValueNode = <span>0</span>;
  } else if (tatStr.toLowerCase().endsWith('h')) {
    const hours = tatStr.replace(/[^0-9.]/g, '') || '1';
    tatValueNode = (
      <span className="flex items-baseline gap-1.5">
        <span className="text-3xl font-black text-slate-900">{hours}</span>
        <span className="text-[17px] font-bold text-slate-600">hrs</span>
      </span>
    );
  } else {
    const days = tatStr.replace(/[^0-9.]/g, '') || '0';
    const unitLabel = Number(days) === 1 ? 'day' : 'days';
    tatValueNode = (
      <span className="flex items-baseline gap-1.5">
        <span className="text-3xl font-black text-slate-900">{days}</span>
        <span className="text-[17px] font-bold text-slate-600">{unitLabel}</span>
      </span>
    );
  }

  // Clean ratios so no duplicate "%%" can ever appear
  const cleanApproval = String(data.approvalRatio ?? 0).replace(/%/g, '').trim();
  const cleanRejection = String(data.rejectionRatio ?? 0).replace(/%/g, '').trim();

  const cards = [
    {
      title: 'DAILY CASES ASSIGNED',
      value: data.dailyAssigned,
      subtitle: data.dailyAssignedSub,
      icon: <FileText className="w-4 h-4 text-orange-600" />,
      iconBg: 'bg-[#FFF7ED]',
    },
    {
      title: 'PENDING VERIFICATION',
      value: data.pendingVerification,
      subtitle: data.pendingSub,
      icon: <Hourglass className="w-4 h-4 text-amber-600" />,
      iconBg: 'bg-[#FFFBEB]',
    },
    {
      title: 'COMPLETED VERIFICATION',
      value: data.completedVerification,
      subtitle: data.completedSub,
      icon: <CheckCircle className="w-4 h-4 text-emerald-600" />,
      iconBg: 'bg-[#ECFDF5]',
    },
    {
      title: 'AVERAGE TAT',
      value: tatValueNode,
      subtitle: data.avgTatSub,
      icon: <Clock className="w-4 h-4 text-blue-600" />,
      iconBg: 'bg-[#EFF6FF]',
    },
    {
      title: 'TOTAL CASES (MTD)',
      value: data.totalCasesMtd,
      subtitle: data.totalCasesMtdSub,
      icon: <Folder className="w-4 h-4 text-indigo-600" />,
      iconBg: 'bg-[#EEF2FF]',
    },
    {
      title: 'APPROVAL RATIO',
      value: `${cleanApproval}%`,
      subtitle: data.approvalSub || `${data.approvedCount} applications approved`,
      badge: data.approvalDelta ? `▲ ${data.approvalDelta}` : null,
      badgePositive: data.approvalPositive,
      icon: <Check className="w-4 h-4 text-emerald-600" />,
      iconBg: 'bg-[#ECFDF5]',
    },
    {
      title: 'REJECTION RATIO',
      value: `${cleanRejection}%`,
      subtitle: data.rejectionSub || `${data.rejectedCount} applications rejected`,
      badge: data.rejectionDelta ? `▲ ${data.rejectionDelta}` : null,
      badgePositive: data.rejectionPositive,
      icon: <X className="w-4 h-4 text-rose-600" />,
      iconBg: 'bg-[#FFF1F2]',
    },
    {
      title: 'FRAUD DETECTED',
      value: data.fraudDetected,
      subtitle: data.fraudDetectedSub,
      icon: <Flag className="w-4 h-4 text-rose-600" />,
      iconBg: 'bg-[#FFF1F2]',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Title & Status Pills Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-black text-[#0B3B34] tracking-tight">
            Credit Panel
          </h2>
          <p className="text-[12px] font-medium text-slate-500 mt-0.5">
            Credit Operations — Direct Underwriting Pipeline from RM to Sanction
          </p>
        </div>

        {/* Top Badges */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[11px] font-black px-2.5 py-1 rounded-lg">
            {data.ingested} Ingested
          </span>
          <span className="bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-[11px] font-black px-2.5 py-1 rounded-lg">
            {data.cleared} Cleared
          </span>
          <span className="bg-[#FFF1F2] text-[#9F1239] border border-[#FECDD3] text-[11px] font-black px-2.5 py-1 rounded-lg">
            {data.fraudFlags} Fraud Flags
          </span>
          <span className="bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A] text-[11px] font-black px-2.5 py-1 rounded-lg">
            {data.slaTat} SLA TAT
          </span>
        </div>
      </div>

      {/* 8 Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {cards.map((c, idx) => (
          <div
            key={idx}
            className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.02)] hover:shadow-md transition-all flex flex-col justify-between"
          >
            {/* Card Header: Title & Icon */}
            <div className="flex items-start justify-between gap-2 mb-2">
              <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">
                {c.title}
              </span>
              <div
                className={`w-7 h-7 rounded-xl ${c.iconBg} flex items-center justify-center flex-shrink-0 shadow-xs`}
              >
                {c.icon}
              </div>
            </div>

            {/* Big Value */}
            <div className="text-3xl font-black text-slate-900 tracking-tight my-1">
              {loading && !metrics.dailyAssigned && metrics.dailyAssigned !== 0 ? (
                <div className="h-9 w-20 bg-slate-100 animate-pulse rounded-lg my-1"></div>
              ) : (
                c.value
              )}
            </div>

            {/* Subtitle & Optional Growth Badge */}
            <div className="mt-1 space-y-1">
              <p className="text-[11px] font-medium text-slate-400 leading-snug">
                {c.subtitle}
              </p>
              {c.badge && (
                <div>
                  <span
                    className={`inline-flex items-center text-[10px] font-black px-2 py-0.5 rounded-full ${
                      c.badgePositive
                        ? 'bg-[#ECFDF5] text-[#065F46]'
                        : 'bg-[#FFF1F2] text-[#9F1239]'
                    }`}
                  >
                    {c.badge}
                  </span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
