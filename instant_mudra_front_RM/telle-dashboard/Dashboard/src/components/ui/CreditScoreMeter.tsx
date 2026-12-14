import React, { useEffect, useRef, useState, Fragment } from "react";
import type { ReactNode } from "react";

export function CreditScoreMeter({ score }: { score: number | string | null | undefined }) {
  const minScore = 300;
  const maxScore = 900;

  const rawNum = typeof score === 'number' ? score : (typeof score === 'string' && /^-?\d+$/.test(score.trim()) ? parseInt(score.trim(), 10) : null);
  const isThinFile = rawNum !== null && ((rawNum >= 1 && rawNum <= 5) || rawNum === -1 || rawNum === 0);
  const hasStandardScore = rawNum !== null && rawNum >= 300 && rawNum <= 900;
  const hasValidScore = hasStandardScore || isThinFile;

  const displayScore = hasValidScore ? rawNum : null;
  const normalizedScore = hasStandardScore ? Math.max(minScore, Math.min(maxScore, displayScore!)) : minScore;
  const percentage = hasStandardScore ? (normalizedScore - minScore) / (maxScore - minScore) : (isThinFile ? 0.1 : 0);

  const targetRotation = hasValidScore ? -90 + (percentage * 180) : -90;
  const [animatedRotation, setAnimatedRotation] = useState(-90);

  useEffect(() => {
    if (hasValidScore) {
      setAnimatedRotation(-90);
      const timer1 = setTimeout(() => setAnimatedRotation(90), 50);
      const timer2 = setTimeout(() => setAnimatedRotation(targetRotation), 800);
      return () => { clearTimeout(timer1); clearTimeout(timer2); };
    } else {
      setAnimatedRotation(-90);
    }
  }, [hasValidScore, targetRotation]);

  // Constants for the 5-segment gauge
  const radius = 80;
  const circum = Math.PI * radius;
  const segmentLength = circum / 5;

  const dashArray = `${segmentLength - 1.5} 1000`;

  const getScoreDescription = (s: number | null | undefined) => {
    if (s === null || s === undefined) return "NOT CHECKED";
    if (s >= 1 && s <= 5) return "NEW TO CREDIT (1-5)";
    if (s === -1 || s === 0) return "NO BUREAU HISTORY (-1)";
    if (s >= 780) return "EXCELLENT";
    if (s >= 660) return "GOOD";
    if (s >= 540) return "FAIR";
    if (s >= 420) return "AVERAGE";
    if (s >= 300) return "POOR";
    return "VERIFIED";
  };

  const getScoreColor = (s: number | null | undefined) => {
    if (s === null || s === undefined) return "#94a3b8";
    if (s >= 1 && s <= 5) return "#0284c7";
    if (s === -1 || s === 0) return "#64748b";
    if (s >= 780) return "#22c55e";
    if (s >= 660) return "#84cc16";
    if (s >= 540) return "#eab308";
    if (s >= 420) return "#f97316";
    return "#ef4444";
  };

  return (
    <div className="relative flex flex-col items-center justify-center w-[340px] h-[190px] mt-8 mb-4">
      <div className="absolute top-[-35px] flex flex-col items-center w-full">
        <span className="text-2xl font-black text-slate-800 tracking-tight">CREDIT SCORE</span>
      </div>

      <svg viewBox="0 0 200 120" className="w-full h-full overflow-visible drop-shadow-sm">
        <circle cx="100" cy="100" r={radius} fill="none" stroke="#f1f5f9" strokeWidth="25" strokeDasharray={dashArray} strokeDashoffset={0} transform="rotate(180 100 100)" />
        <circle cx="100" cy="100" r={radius} fill="none" stroke="#ef4444" strokeWidth="25" strokeDasharray={dashArray} strokeDashoffset={0} transform="rotate(180 100 100)" />
        <circle cx="100" cy="100" r={radius} fill="none" stroke="#f97316" strokeWidth="25" strokeDasharray={dashArray} strokeDashoffset={-(segmentLength * 1)} transform="rotate(180 100 100)" />
        <circle cx="100" cy="100" r={radius} fill="none" stroke="#eab308" strokeWidth="25" strokeDasharray={dashArray} strokeDashoffset={-(segmentLength * 2)} transform="rotate(180 100 100)" />
        <circle cx="100" cy="100" r={radius} fill="none" stroke="#84cc16" strokeWidth="25" strokeDasharray={dashArray} strokeDashoffset={-(segmentLength * 3)} transform="rotate(180 100 100)" />
        <circle cx="100" cy="100" r={radius} fill="none" stroke="#22c55e" strokeWidth="25" strokeDasharray={dashArray} strokeDashoffset={-(segmentLength * 4)} transform="rotate(180 100 100)" />

        <g
          style={{
            transform: `rotate(${animatedRotation}deg)`,
            transformOrigin: '100px 100px',
            transition: 'transform 0.8s cubic-bezier(0.34, 1.56, 0.64, 1)'
          }}
        >
          <polygon points="97,100 103,100 101,25 99,25" fill="#1e293b" />
          <circle cx="100" cy="100" r="10" fill="#334155" />
          <circle cx="100" cy="100" r="4" fill="#94a3b8" />
        </g>
      </svg>

      <div className="absolute bottom-[0px] flex flex-col items-center bg-white px-8 pt-4 rounded-t-full border-t-4 border-slate-50 z-10" style={{ paddingBottom: '10px' }}>
        <span className="text-4xl font-black tracking-tighter" style={{ color: hasValidScore ? getScoreColor(displayScore) : '#94a3b8' }}>
          {hasValidScore ? `${displayScore}` : '—'}
        </span>
        <span className="text-[11px] font-bold tracking-widest text-slate-400 mt-[-2px]">
          {hasValidScore ? getScoreDescription(displayScore) : 'NOT VERIFIED'}
        </span>
      </div>
    </div>
  );
}
