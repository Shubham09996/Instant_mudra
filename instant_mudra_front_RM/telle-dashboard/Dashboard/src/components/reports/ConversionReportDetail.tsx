import React, { useEffect, useRef, useState, Fragment } from "react";
import type { ReactNode } from "react";
import { BLUE, GREEN, BLUE_DARK, GREEN_DARK, ConversionData } from "../../app/data";

export function ConversionReportDetail() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total Leads", value: "148", color: BLUE },
          { label: "Final Conversions", value: "72", color: GREEN },
          { label: "Overall Rate", value: "49%", color: GREEN_DARK },
          { label: "Conversion Loss", value: "76", color: "#9ca3af" },
        ].map(s => (
          <div key={s.label} className="bg-white border border-gray-200 rounded-lg px-3 py-2">
            <p className="text-xs text-gray-500">{s.label}</p>
            <p className="text-lg font-bold mt-0.5" style={{ color: s.color }}>{s.value}</p>
          </div>
        ))}
      </div>
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <h3 className="text-sm font-bold mb-3" style={{ color: BLUE_DARK }}>Conversion Funnel</h3>
        <div className="space-y-2">
          {ConversionData.map(stage => (
            <div key={stage.stage} className="flex items-center gap-3">
              <div className="w-32 text-xs font-medium text-gray-700">{stage.stage}</div>
              <div className="flex-1 bg-gray-200 rounded-full h-2 overflow-hidden">
                <div className="h-full" style={{ width: stage.percentage + "%", backgroundColor: BLUE }}></div>
              </div>
              <div className="text-xs font-semibold text-gray-700 w-20 text-right">{stage.count} ({stage.percentage}%)</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
