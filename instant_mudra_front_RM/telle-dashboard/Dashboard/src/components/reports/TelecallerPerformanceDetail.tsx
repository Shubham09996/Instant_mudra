import React, { useEffect, useRef, useState, Fragment } from "react";
import type { ReactNode } from "react";
import { BLUE, GREEN, GREEN_DARK, TelecallerPerfData } from "../../app/data";

export function TelecallerPerformanceDetail() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Team Members", value: "5", color: BLUE },
          { label: "Avg Calls/Day", value: "24.6", color: GREEN },
          { label: "Avg Efficiency", value: "85%", color: GREEN_DARK },
          { label: "Total Conversions", value: "65", color: "#8b5cf6" },
        ].map(s => (
          <div key={s.label} className="bg-white border border-gray-200 rounded-lg px-3 py-2">
            <p className="text-xs text-gray-500">{s.label}</p>
            <p className="text-lg font-bold mt-0.5" style={{ color: s.color }}>{s.value}</p>
          </div>
        ))}
      </div>
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-xs">
          <thead>
            <tr style={{ backgroundColor: BLUE }} className="text-white">
              {["Name", "Calls", "Follow-ups", "Conversions", "Efficiency", "Status"].map(h => (
                <th key={h} className="px-3 py-2 text-left font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TelecallerPerfData.map((row, i) => (
              <tr key={i} className={`border-b border-gray-100 ${i % 2 === 0 ? "bg-white" : "bg-blue-50/20"}`}>
                <td className="px-3 py-2 font-medium text-gray-800">{row.name}</td>
                <td className="px-3 py-2 text-gray-600">{row.calls}</td>
                <td className="px-3 py-2 text-gray-600">{row.followups}</td>
                <td className="px-3 py-2 font-semibold" style={{ color: GREEN }}>{row.conversions}</td>
                <td className="px-3 py-2 font-semibold" style={{ color: row.efficiency >= "85%" ? GREEN : BLUE }}>{row.efficiency}</td>
                <td className="px-3 py-2"><span className="px-2 py-0.5 rounded text-[10px] font-medium text-white" style={{ backgroundColor: GREEN }}>{row.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
