// Live Dynamic Sanction Panel Configuration
// Hardcoded mock dummy records removed - Data is loaded directly from Friendly Salary MySQL Server

export const mockLeads = [];

export const pageConfig = {
  dashboard: {
    title: "Sanction Underwriting Dashboard",
    tableTitle: "LIVE SANCTION PIPELINE",
    hasCharts: true
  },
  all_leads: {
    title: "All Leads (Master Repository)",
    tableTitle: "ALL REGISTERED APPLICANTS",
    hasCharts: false
  },
  leads: {
    title: "Pending Leads",
    tableTitle: "PENDING LEADS",
    hasCharts: false
  },
  applications: {
    title: "All Applications",
    tableTitle: "ALL APPLICATIONS",
    hasCharts: false
  },
  approved: {
    title: "Approved Applications",
    tableTitle: "APPROVED APPLICATIONS",
    hasCharts: false
  },
  active_loans: {
    title: "Active Loans",
    tableTitle: "ACTIVE LOANS",
    hasCharts: false
  },
  closed_loans: {
    title: "Closed Loans",
    tableTitle: "CLOSED LOANS",
    hasCharts: false
  },
  rejected: {
    title: "Rejected / Closed Applications",
    tableTitle: "REJECTED / CLOSED APPLICATIONS",
    hasCharts: false
  },
  hold: {
    title: "Sanction Hold Applications",
    tableTitle: "SANCTION HOLD APPLICATIONS",
    hasCharts: false
  }
};

export const tabItems = [
  { id: "dashboard", label: "Dashboard", countKey: null },
  { id: "leads", label: "Leads", countKey: 0 },
  { id: "applications", label: "Applications", countKey: 0 },
  { id: "approved", label: "Approved", countKey: 0 },
  { id: "active_loans", label: "Active Loans", countKey: 0 },
  { id: "closed_loans", label: "Closed Loans", countKey: 0 },
  { id: "rejected", label: "Rejected", countKey: 0 },
  { id: "hold", label: "Hold", countKey: 0 }
];

export const pieData = [];
export const barData = [];
