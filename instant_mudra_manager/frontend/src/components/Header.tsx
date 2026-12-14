import React from 'react';
import { ManagerTab } from '../types';

export function Header({
  activeTab,
  onRefresh,
  isRefreshing,
  searchQuery,
  onSearchChange,
}: {
  activeTab: ManagerTab;
  onRefresh: () => void;
  isRefreshing: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
}) {
  const getTabTitle = () => {
    switch (activeTab) {
      case "overview":
        return { title: "Manager Dashboard", sub: "Live Operations Overview & Real-time KPI Feed" };
      case "telecaller":
        return { title: "Telecalling & Leads Panel", sub: "Customer calling list, staff work status & lead assignments" };
      case "fcu":
        return { title: "FCU Document Verification", sub: "KYC verification (Aadhaar/PAN), bank checks & fraud verification" };
      case "credit":
        return { title: "Credit Underwriting Panel", sub: "Salary assessment, CIBIL check, CAM calculation & sanction approval" };
    }
  };

  const { title, sub } = getTabTitle();

  return (
    <header className="header">
      <div>
        <div style={{ fontSize: "1.0625rem", fontWeight: 800, color: "#0F172A", letterSpacing: "-0.015em" }}>
          {title}
        </div>
        <div style={{ fontSize: "0.72rem", color: "#64748B", marginTop: 1 }}>
          {sub}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {/* Global Search */}
        <div style={{ position: "relative", width: 260 }}>
          <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", fontSize: 13, color: "#94A3B8" }}>
            🔍
          </span>
          <input
            type="text"
            className="input"
            style={{ paddingLeft: 30, fontSize: "0.75rem", height: 34 }}
            placeholder="Search leads, mobile, name..."
            value={searchQuery}
            onChange={e => onSearchChange(e.target.value)}
          />
        </div>

        {/* Refresh button */}
        <button
          onClick={onRefresh}
          disabled={isRefreshing}
          className="btn btn-secondary btn-sm"
          style={{ height: 34, gap: 6 }}
        >
          <span
            style={{
              display: "inline-block",
              transform: isRefreshing ? "rotate(360deg)" : "none",
              transition: isRefreshing ? "transform 0.6s linear" : "none",
              fontSize: 13,
            }}
          >
            ⟳
          </span>
          <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
        </button>
      </div>
    </header>
  );
}
