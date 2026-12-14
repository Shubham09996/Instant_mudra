import React from "react";
import type { ReactNode } from "react";

export function TwoColGrid({
  rows,
  singleCol
}: {
  rows: ({ label: string; value: React.ReactNode }[] | { label: string; value: React.ReactNode })[];
  singleCol?: boolean;
}) {
  if (!rows || rows.length === 0) return null;

  // If singleCol is explicitly requested or if rows is a flat 1D array of { label, value }
  const isFlat = !Array.isArray(rows[0]);
  if (singleCol || isFlat) {
    const flatItems: { label: string; value: React.ReactNode }[] = (rows as any[]).flat();
    return (
      <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden shadow-2xs">
        {flatItems.map((cell, idx) => (
          <div
            key={idx}
            className={`grid grid-cols-1 sm:grid-cols-[140px_1fr] md:grid-cols-[160px_1fr] gap-2 px-3.5 sm:px-4 py-2.5 sm:py-3 transition-colors ${
              idx % 2 === 0 ? "bg-white" : "bg-slate-50/50"
            } hover:bg-slate-50/80`}
          >
            <div className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center">
              {cell.label}
            </div>
            <div className="text-xs md:text-sm font-bold text-slate-900 break-words leading-snug">
              {cell.value || <span className="text-slate-400 font-normal">—</span>}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // 2D Array layout
  return (
    <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden shadow-2xs">
      {(rows as { label: string; value: React.ReactNode }[][]).map((pair, i) => {
        const isSingle = !Array.isArray(pair) || pair.length === 1;
        const cells = Array.isArray(pair) ? pair : [pair];
        return (
          <div
            key={i}
            className={`grid ${
              isSingle ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x"
            } divide-slate-100 ${i % 2 === 0 ? "bg-white" : "bg-slate-50/50"}`}
          >
            {cells.map((cell, j) => (
              <div
                key={j}
                className={`flex items-center min-w-0 overflow-hidden ${
                  isSingle ? "col-span-full" : ""
                }`}
              >
                <div className="w-28 sm:w-32 md:w-36 px-3.5 py-2.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider shrink-0 text-slate-500 bg-slate-50 border-r border-slate-100 truncate">
                  {cell.label}
                </div>
                <div className="flex-1 min-w-0 px-3.5 py-2.5 text-xs md:text-sm font-bold text-slate-900 break-words leading-snug">
                  {cell.value || <span className="text-slate-400 font-normal">—</span>}
                </div>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

