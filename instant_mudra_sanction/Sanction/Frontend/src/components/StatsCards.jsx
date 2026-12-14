import React from 'react';
import {
  FileText,
  Clock,
  CheckCircle,
  CreditCard,
  XCircle,
  IndianRupee,
  Percent,
  TrendingUp,
  AlertCircle
} from 'lucide-react';

export default function StatsCards({ metrics = {}, loading = false }) {
  const cards = [
    {
      title: "TOTAL APPLICATIONS",
      value: metrics.totalApplications ?? 0,
      sub: metrics.totalSubtitle || "In Real Database",
      icon: <FileText size={16} />,
      bg: "bg-gradient-to-br from-slate-900 to-slate-800",
      text: "text-white",
      subText: "text-slate-300",
      iconBg: "bg-[#0d9488]/20 text-[#0d9488]",
      border: "border-slate-800"
    },
    {
      title: "PENDING REVIEWS",
      value: metrics.pendingReviews ?? 0,
      sub: "Awaiting Underwriter...",
      icon: <Clock size={16} />,
      bg: "bg-white",
      text: "text-[#0d9488]",
      subText: "text-slate-500",
      iconBg: "bg-[#f0fdfa]/80 text-[#0d9488]",
      border: "border-slate-200/80"
    },
    {
      title: "APPROVED LEADS",
      value: metrics.approvedLeads,
      sub: "Sanctioned / Ready",
      icon: <CheckCircle size={16} />,
      bg: "bg-white",
      text: "text-emerald-700",
      subText: "text-slate-500",
      iconBg: "bg-emerald-50 text-emerald-600",
      border: "border-slate-200/80"
    },
    {
      title: "DISBURSED",
      value: metrics.disbursed,
      sub: "Active Portfolio",
      icon: <CreditCard size={16} />,
      bg: "bg-white",
      text: "text-blue-700",
      subText: "text-slate-500",
      iconBg: "bg-blue-50 text-blue-600",
      border: "border-slate-200/80"
    },
    {
      title: "REJECTED / CLOSED",
      value: metrics.rejectedClosed,
      sub: "Declined Cases",
      icon: <XCircle size={16} />,
      bg: "bg-white",
      text: "text-rose-700",
      subText: "text-slate-500",
      iconBg: "bg-rose-50 text-rose-600",
      border: "border-slate-200/80"
    },
    {
      title: "AVG. TICKET SIZE",
      value: metrics.avgTicket,
      sub: "Per approved...",
      icon: <IndianRupee size={16} />,
      bg: "bg-white",
      text: "text-slate-900",
      subText: "text-slate-500",
      iconBg: "bg-[#f0fdfa]/80 text-[#0d9488]",
      border: "border-slate-200/80"
    },
    {
      title: "AVG. DAILY ROI",
      value: metrics.avgRoi,
      sub: "Standard PayDay Rate",
      icon: <Percent size={16} />,
      bg: "bg-white",
      text: "text-slate-900",
      subText: "text-slate-500",
      iconBg: "bg-teal-50 text-teal-600",
      border: "border-slate-200/80"
    },
    {
      title: "CONVERSION RATE",
      value: metrics.conversionRate,
      sub: "Disbursed / Total leads",
      icon: <TrendingUp size={16} />,
      bg: "bg-white",
      text: "text-emerald-700",
      subText: "text-slate-500",
      iconBg: "bg-emerald-50 text-emerald-600",
      border: "border-slate-200/80"
    },
    {
      title: "REJECTION RATE",
      value: metrics.rejectionRate,
      sub: "Declined / Total leads",
      icon: <AlertCircle size={16} />,
      bg: "bg-white",
      text: "text-rose-700",
      subText: "text-slate-500",
      iconBg: "bg-rose-50 text-rose-600",
      border: "border-slate-200/80"
    }
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-9 gap-3 mb-6">
      {cards.map((card, idx) => (
        <div
          key={idx}
          className={`${card.bg} rounded-2xl border ${card.border} p-3.5 shadow-xs flex flex-col justify-between transition-all hover:shadow-sm`}
        >
          <div className="flex items-center justify-between gap-1 mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 line-clamp-1">
              {card.title}
            </span>
            <span className={`p-1 rounded-lg ${card.iconBg} flex-shrink-0`}>
              {card.icon}
            </span>
          </div>
          <div>
            {loading ? (
              <div className="h-6 w-16 bg-slate-200/80 animate-pulse rounded-md my-0.5" />
            ) : (
              <div className={`text-xl font-black ${card.text} tracking-tight`}>
                {card.value}
              </div>
            )}
            <div className={`text-[10px] ${card.subText} mt-0.5 font-medium line-clamp-1`}>
              {card.sub}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
