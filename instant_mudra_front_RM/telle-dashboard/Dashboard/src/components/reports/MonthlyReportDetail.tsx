import React, { useEffect, useRef, useState, Fragment } from "react";
import type { ReactNode } from "react";
import { BLUE, GREEN, BLUE_DARK, GREEN_DARK } from "../../app/data";

export function MonthlyReportDetail() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total Calls", value: "156", color: BLUE },
          { label: "Follow-ups", value: "98", color: GREEN },
          { label: "Conversions", value: "72", color: GREEN_DARK },
          { label: "Success Rate", value: "46%", color: "#8b5cf6" },
        ].map(s => (
          <div key={s.label} className="bg-white border border-gray-200 rounded-lg px-3 py-2">
            <p className="text-xs text-gray-500">{s.label}</p>
            <p className="text-lg font-bold mt-0.5" style={{ color: s.color }}>{s.value}</p>
          </div>
        ))}
      </div>
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <h3 className="text-sm font-bold mb-3" style={{ color: BLUE_DARK }}>Weekly Breakdown</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {[
            { week: "Week 1", calls: 36, rate: "42%" },
            { week: "Week 2", calls: 38, rate: "48%" },
            { week: "Week 3", calls: 40, rate: "50%" },
            { week: "Week 4", calls: 42, rate: "48%" },
          ].map(w => (
            <div key={w.week} className="border border-gray-200 rounded p-3 text-center">
              <p className="text-xs font-semibold text-gray-700">{w.week}</p>
              <p className="text-lg font-bold mt-1" style={{ color: BLUE }}>{w.calls}</p>
              <p className="text-xs text-gray-500 mt-1">Rate: {w.rate}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
