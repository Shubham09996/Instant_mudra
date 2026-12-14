import React, { useEffect, useRef, useState, Fragment } from "react";
import type { ReactNode } from "react";
import { detailStatusStyle } from "../../utils/constants";

export function DetailStatusBadge({ status }: { status: string }) {
  const style = detailStatusStyle(status);
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border whitespace-nowrap shadow-2xs"
      style={{ backgroundColor: style.bg, color: style.text, borderColor: style.border }}>
      <span className="w-2 h-2 rounded-full ring-2 ring-white/60" style={{ backgroundColor: style.dot }}></span>
      {status}
    </span>
  );
}
