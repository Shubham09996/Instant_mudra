import React from "react";
import type { ReactNode } from "react";

export function SectionCard({
  title,
  subtitle,
  icon,
  action,
  children,
  accent = "slate"
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  accent?: "slate" | "blue" | "green" | "purple" | "rose" | "saffron";
}) {
  const accentStyles: Record<string, { shell: string; border: string; icon: string }> = {
    slate: { shell: "from-slate-50/80 via-white to-white", border: "border-slate-200/60", icon: "bg-slate-100 text-slate-700 border-slate-200/70" },
    blue: { shell: "from-blue-50/80 via-white to-white", border: "border-blue-100/80", icon: "bg-blue-50 text-blue-700 border-blue-200/70" },
    green: { shell: "from-rose-50/80 via-white to-white", border: "border-rose-100/80", icon: "bg-teal-50 text-teal-700 border-teal-200/70" },
    purple: { shell: "from-purple-50/80 via-white to-white", border: "border-purple-100/80", icon: "bg-purple-50 text-purple-700 border-purple-200/70" },
    rose: { shell: "from-rose-50/80 via-white to-white", border: "border-rose-100/80", icon: "bg-rose-50 text-rose-600 border-rose-200/70" },
    saffron: { shell: "from-rose-50/80 via-pink-50/40 to-white", border: "border-rose-200/50", icon: "bg-gradient-to-br from-teal-600 to-emerald-700 text-white border-transparent shadow-xs" },
  };
  const style = accentStyles[accent] || accentStyles.slate;

  return (
    <div className={`overflow-hidden rounded-2xl border ${style.border} bg-white shadow-[0_2px_10px_-2px_rgba(15,23,42,0.03)] hover:shadow-[0_12px_28px_-6px_rgba(15,23,42,0.08)] hover:border-slate-300/80 transition-all duration-300`}>
      <div className={`border-b border-slate-100 bg-gradient-to-r ${style.shell} px-4 py-3.5`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {icon ? (
              <div className={`flex h-9 w-9 items-center justify-center rounded-xl border flex-shrink-0 ${style.icon}`}>
                {icon}
              </div>
            ) : null}
            <div>
              <h3 className="text-sm font-bold text-slate-900 tracking-tight">{title}</h3>
              {subtitle ? <p className="text-[11px] font-medium text-slate-500 mt-0.5">{subtitle}</p> : null}
            </div>
          </div>
          {action}
        </div>
      </div>
      <div className="p-4 md:p-5">{children}</div>
    </div>
  );
}

