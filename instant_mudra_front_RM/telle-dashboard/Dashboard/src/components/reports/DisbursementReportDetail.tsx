import React, { useEffect, useRef, useState, Fragment } from "react";
import type { ReactNode } from "react";
import { BLUE, GREEN, GREEN_DARK, DisbursementData } from "../../app/data";
import type { Loan } from "../../app/data";

export function DisbursementReportDetail() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total Disbursed", value: "₹35.2L", color: GREEN_DARK },
          { label: "Pending", value: "₹4L", color: "#f59e0b" },
          { label: "Count Disbursed", value: "5", color: BLUE },
          { label: "Avg Loan Size", value: "₹7.04L", color: "#8b5cf6" },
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
              {["App ID", "Borrower", "Amount", "Date", "Status", "RM"].map(h => (
                <th key={h} className="px-3 py-2 text-left font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DisbursementData.map((row: any, i: number) => (
              <tr key={i} className={`border-b border-gray-100 ${i % 2 === 0 ? "bg-white" : "bg-blue-50/20"}`}>
                <td className="px-3 py-2 font-medium" style={{ color: BLUE }}>{row.appId}</td>
                <td className="px-3 py-2 text-gray-800">{row.borrower}</td>
                <td className="px-3 py-2 font-semibold text-gray-800">₹{(row.amount / 100000).toFixed(1)}L</td>
                <td className="px-3 py-2 text-gray-600">{row.date}</td>
                <td className="px-3 py-2"><span className="px-2 py-0.5 rounded text-[10px] font-medium text-white" style={{ backgroundColor: row.status === "DISBURSED" ? GREEN : "#f59e0b" }}>{row.status}</span></td>
                <td className="px-3 py-2 text-gray-700">{row.rm}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
