import React, { useEffect, useRef, useState, Fragment } from "react";
import type { ReactNode } from "react";
import { BLUE, GREEN, GREEN_DARK, DailyReportData } from "../../app/data";

export function DailyReportDetail() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total Calls", value: "6", color: BLUE },
          { label: "Follow-ups", value: "2", color: GREEN },
          { label: "Completed", value: "5", color: GREEN_DARK },
          { label: "Pending", value: "1", color: "#6b7280" },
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
              {["Time", "Type", "Borrower", "Duration", "Status", "Notes"].map(h => (
                <th key={h} className="px-3 py-2 text-left font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DailyReportData.map((row, i) => (
              <tr key={i} className={`border-b border-gray-100 ${i % 2 === 0 ? "bg-white" : "bg-blue-50/20"}`}>
                <td className="px-3 py-2 text-gray-600">{row.time}</td>
                <td className="px-3 py-2"><span className="px-2 py-0.5 rounded text-[10px] font-medium text-white" style={{ backgroundColor: row.type === "CALL" ? '#334155' : row.type === "FOLLOW-UP" ? '#475569' : "#6b7280" }}>{row.type}</span></td>
                <td className="px-3 py-2 font-medium text-gray-800">{row.borrower}</td>
                <td className="px-3 py-2 text-gray-600">{row.duration}</td>
                <td className="px-3 py-2"><span className="px-2 py-0.5 rounded text-[10px] font-medium text-white" style={{ backgroundColor: row.status === "COMPLETED" ? '#475569' : row.status === "MISSED" ? "#475569" : "#9ca3af" }}>{row.status}</span></td>
                <td className="px-3 py-2 text-gray-600">{row.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
