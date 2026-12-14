import React, { useEffect, useRef, useState, Fragment } from "react";
import type { ReactNode } from "react";
import { BLUE, GREEN, GREEN_DARK, SourceData } from "../../app/data";

export function SourcewiseReportDetail() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total Leads", value: "175", color: BLUE },
          { label: "Applications", value: "151", color: GREEN },
          { label: "Conversions", value: "95", color: GREEN_DARK },
          { label: "Avg Rate", value: "63%", color: "#6b7280" },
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
              {["Source", "Leads", "Applications", "Conversions", "Rate"].map(h => (
                <th key={h} className="px-3 py-2 text-left font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SourceData.map((row, i) => (
              <tr key={i} className={`border-b border-gray-100 ${i % 2 === 0 ? "bg-white" : "bg-blue-50/20"}`}>
                <td className="px-3 py-2 font-medium text-gray-800">{row.source}</td>
                <td className="px-3 py-2 text-gray-600">{row.leads}</td>
                <td className="px-3 py-2 text-gray-600">{row.applications}</td>
                <td className="px-3 py-2 font-semibold" style={{ color: GREEN }}>{row.conversions}</td>
                <td className="px-3 py-2 font-semibold" style={{ color: row.rate >= "60%" ? GREEN : BLUE }}>{row.rate}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
