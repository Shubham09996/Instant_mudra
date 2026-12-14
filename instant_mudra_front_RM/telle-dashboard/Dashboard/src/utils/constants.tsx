import React, { useEffect, useRef, useState, Fragment } from "react";
import type { ReactNode } from "react";
import { LayoutDashboard, Search as SearchIcon, Bell, FileText, Users, Clock, CheckCircle2, IndianRupee, XCircle, BarChart3, UserCheck, ShieldCheck, AlertOctagon } from "lucide-react";
import { BLUE, GREEN, BLUE_DARK, GREEN_DARK, SAFFRON, MARIGOLD } from "../app/data";

export const LEAD_STAGES = ["COMPLETED", "IN_REVIEW", "Follow Up", "Call Back", "Not Interested", "Wrong Number", "Busy", "Number Not Reachable", "APPROVED", "DISBURSED", "Duplicate", "Reject"];

export const TOP_NAV = [
  { label: "Dashboard", icon: <LayoutDashboard size={13} /> },
  { label: "Leads", icon: <Users size={13} /> },
  { label: "Applications", icon: <FileText size={13} /> },
  { label: "Pending", icon: <Clock size={13} /> },
  { label: "Approved", icon: <CheckCircle2 size={13} /> },
  { label: "Disbursed", icon: <IndianRupee size={13} /> },
  { label: "Rejected/Closed", icon: <XCircle size={13} /> },
  { label: "Reports", icon: <BarChart3 size={13} /> },
  { label: "Search", icon: <SearchIcon size={13} /> },
  { label: "Notifications", icon: <Bell size={13} /> },
  { label: "Credit Unit", icon: <ShieldCheck size={13} /> },
  { label: "Profile", icon: <UserCheck size={13} /> },
];

export function statusColor(s: string) {
  const v = String(s || "").toUpperCase();
  if (v.includes("DISBURSED")) return "#059669";
  if (v.includes("APPROV")) return "#059669";
  if (v.includes("PENDING")) return "#f59e0b";
  if (v.includes("SANCTION")) return "#0d9488";
  if (v.includes("REJECT") || v.includes("HOLD")) return "#0d9488";
  if (v.includes("NEW")) return "#1e1b4b";
  return "#64748b";
}

export function detailStatusStyle(status: string | undefined) {
  const value = String(status || "").toUpperCase();
  if (value.includes("DISBURSED")) return { bg: "#f0fdf4", text: "#047857", border: "#bbf7d0", dot: "#10b981" };
  if (value.includes("CREDIT") || value.includes("FCU")) return { bg: "#fffbeb", text: "#92400e", border: "#fde68a", dot: "#f59e0b" };
  if (value.includes("PENDING") || value.includes("FOLLOW")) return { bg: "#fffbeb", text: "#b45309", border: "#fde68a", dot: "#f59e0b" };
  if (value.includes("REJECT") || value.includes("FRAUD")) return { bg: "#f0fdfa", text: "#be123c", border: "#fecdd3", dot: "#0d9488" };
  if (value.includes("DOCUMENT")) return { bg: "#fff7ed", text: "#c2410c", border: "#fed7aa", dot: "#f97316" };
  if (value.includes("REVIEW")) return { bg: "#f0fdfa", text: "#86198f", border: "#f5d0fe", dot: "#d946ef" };
  if (value.includes("SANCTION")) return { bg: "#f0fdfa", text: "#0f766e", border: "#99f6e4", dot: "#14b8a6" };
  return { bg: "#f8fafc", text: "#475569", border: "#e2e8f0", dot: "#94a3b8" };
}


