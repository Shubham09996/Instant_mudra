import React, { useEffect, useRef, useState, Fragment } from "react";
import type { ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

export function CollapseSection({ title, bg, children }: { title: string; bg: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-2 overflow-hidden rounded-xl border border-slate-200/60 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.03)] transition-all">
      <button onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-2.5 text-white text-xs font-bold transition-all hover:brightness-105 cursor-pointer"
        style={{ backgroundColor: bg }}>
        <span>{title}</span>
        {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
      </button>
      {open && <div className="border-t border-slate-100 bg-white p-3">{children ?? <p className="text-xs text-slate-400">No records found.</p>}</div>}
    </div>
  );
}
