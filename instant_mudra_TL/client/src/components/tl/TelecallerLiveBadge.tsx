import React from 'react';

interface TelecallerLiveBadgeProps {
  status: 'ONLINE' | 'IDLE' | 'OFFLINE' | string;
  showText?: boolean;
  className?: string;
}

export const TelecallerLiveBadge: React.FC<TelecallerLiveBadgeProps> = ({
  status,
  showText = true,
  className = ''
}) => {
  const normalized = (status || 'OFFLINE').toUpperCase();

  if (normalized === 'ONLINE') {
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs ${className}`}>
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
        </span>
        {showText && <span className="tracking-wide">ONLINE</span>}
      </span>
    );
  }

  if (normalized === 'IDLE') {
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 shadow-2xs ${className}`}>
        <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse"></span>
        {showText && <span className="tracking-wide">IDLE</span>}
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500 border border-slate-200 ${className}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-slate-400"></span>
      {showText && <span className="tracking-wide">OFFLINE</span>}
    </span>
  );
};
