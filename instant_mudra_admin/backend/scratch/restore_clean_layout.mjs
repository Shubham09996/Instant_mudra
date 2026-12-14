import fs from 'fs';
import path from 'path';

const filePath = path.resolve('frontend/src/pages/ApiLogsPage.tsx');
let content = fs.readFileSync(filePath, 'utf8');

// 1. Add helper function getIconKeyForApi if not present
if (!content.includes('const getIconKeyForApi =')) {
  const helperCode = `
  const getIconKeyForApi = (apiName: string): string => {
    const n = (apiName || "").toLowerCase();
    if (n.includes("pan")) return "pan";
    if (n.includes("aadhaar") || n.includes("aadhar") || n.includes("digilocker")) return "aadhaar";
    if (n.includes("cibil") || n.includes("crif")) return "crif";
    if (n.includes("ip lookup") || n.includes("iplookup")) return "ip";
    if (n.includes("geocoding")) return "geocoding";
    if (n.includes("uan history") || n.includes("employeement")) return "uan_history";
    if (n.includes("uan")) return "uan";
    if (n.includes("domain")) return "domain";
    if (n.includes("email")) return "email";
    if (n.includes("statement") || n.includes("analyzer")) return "statement_ai";
    if (n.includes("penny") || n.includes("bank acc") || n.includes("account")) return "bank_acc";
    if (n.includes("vpa") || n.includes("upi")) return "upi";
    if (n.includes("sanction")) return "sanction_check";
    return "mobile";
  };
`;
  content = content.replace('const renderPipelineIcon =', helperCode + '\n  const renderPipelineIcon =');
  console.log('Added getIconKeyForApi helper');
}

// 2. Find start of activeTab === "PIPELINE"
const startMarker = '{/* VIEW 1: EXACT ONBOARDING PIPELINE BLUEPRINT';
const endMarker = '{/* VIEW 2: 41 LIVE SERVICES MATRIX WITH CHECKS & REAL-TIME COSTS';

const startIndex = content.indexOf(startMarker);
const endIndex = content.indexOf(endMarker);

if (startIndex === -1 || endIndex === -1) {
  console.error('Markers not found!', { startIndex, endIndex });
  process.exit(1);
}

const commentStart = content.lastIndexOf('{/* ==================================================================== */}', startIndex);

const newView1 = `{/* ==================================================================== */}
      {/* VIEW 1: EXACT ONBOARDING PIPELINE BLUEPRINT (WITH 5 LIVE CARDS)      */}
      {/* ==================================================================== */}
      {activeTab === "PIPELINE" && (
        <div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(480px, 1fr))",
              gap: 20,
              marginBottom: 20,
            }}
          >
            {/* CARD 1: Customer Onboarding API */}
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 14,
                border: "2px solid #86EFAC",
                overflow: "hidden",
                boxShadow: "0 4px 16px rgba(16, 185, 129, 0.08)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div>
                {/* Header */}
                <div style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, background: "#FFFFFF", borderBottom: "1px solid #F1F5F9" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 10,
                        background: "#16A34A",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#FFFFFF",
                        flexShrink: 0,
                        boxShadow: "0 2px 8px rgba(22, 163, 74, 0.25)",
                      }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <path d="M14 2H6C4.9 2 4 2.9 4 4V20C4 21.1 4.9 22 6 22H18C19.1 22 20 21.1 20 20V8L14 2Z" fill="#FFFFFF" />
                        <path d="M14 2V8H20" fill="#BBF7D0" />
                        <path d="M9 13.5L11 15.5L15 11.5" stroke="#16A34A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 900, color: "#0F172A", letterSpacing: "-0.01em" }}>
                        Customer Onboarding API
                      </h3>
                      <div style={{ fontSize: "0.84rem", fontWeight: 800, color: "#0284C7", marginTop: 2 }}>
                        Essential KYC &amp; Verification
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748B", fontWeight: 800 }}>
                      Live Spend ({timeframe.toUpperCase()})
                    </div>
                    <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#059669" }}>
                      ₹{onboardingCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.72rem", color: "#166534", fontWeight: 700 }}>
                      Base: ₹{onboardingBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST: ₹{onboardingGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.70rem", color: "#16A34A", fontWeight: 800 }}>
                      {onboardingHits.toLocaleString()} Checks Done
                    </div>
                  </div>
                </div>

                {/* Table */}
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                  <thead>
                    <tr style={{ background: "#DCFCE7", borderTop: "1px solid #BBF7D0", borderBottom: "1px solid #BBF7D0" }}>
                      <th style={{ width: 45, padding: "10px 14px", textAlign: "center", fontWeight: 800, color: "#15803D", fontSize: "0.82rem" }}>
                        #
                      </th>
                      <th style={{ padding: "10px 14px", textAlign: "left", fontWeight: 800, color: "#15803D", fontSize: "0.82rem" }}>
                        API Service
                      </th>
                      <th style={{ width: 110, padding: "10px 14px", textAlign: "right", fontWeight: 800, color: "#15803D", fontSize: "0.82rem" }}>
                        Rate / Check
                      </th>
                      <th style={{ width: 95, padding: "10px 12px", textAlign: "right", fontWeight: 800, color: "#15803D", fontSize: "0.82rem" }}>
                        Checks Done
                      </th>
                      <th style={{ width: 125, padding: "10px 18px", textAlign: "right", fontWeight: 800, color: "#15803D", fontSize: "0.82rem" }}>
                        Total Spent (₹)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pipelineOnboarding.map((item) => {
                      const m = getPipelineLiveMetrics(item);
                      return (
                        <tr key={item.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                          <td style={{ padding: "11px 14px", textAlign: "center", fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                            {item.id}
                          </td>
                          <td style={{ padding: "11px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28 }}>
                                {renderPipelineIcon(item.iconKey)}
                              </span>
                              <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                                {item.name}
                              </span>
                            </div>
                          </td>
                          <td style={{ padding: "11px 14px", textAlign: "right" }}>
                            <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.86rem" }}>
                              ₹ {m.totalRate.toFixed(2)}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              ₹{m.baseRate.toFixed(2)} + ₹{m.gstRate.toFixed(2)} GST
                            </div>
                          </td>
                          <td style={{ padding: "11px 12px", textAlign: "right", fontWeight: 800, color: m.checksDone > 0 ? "#059669" : "#94A3B8", fontSize: "0.86rem" }}>
                            {m.checksDone.toLocaleString()}
                          </td>
                          <td style={{ padding: "11px 18px", textAlign: "right" }}>
                            <div style={{ fontWeight: 900, color: m.totalSpent > 0 ? "#059669" : "#64748B", fontSize: "0.95rem" }}>
                              ₹ {m.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              Base: ₹{m.baseSpent.toFixed(2)} + GST: ₹{m.gstSpent.toFixed(2)}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Total Bar */}
              <div
                style={{
                  padding: "12px 18px",
                  background: "#DCFCE7",
                  borderTop: "1px solid #BBF7D0",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.92rem", fontWeight: 900, color: "#0F172A" }}>
                    Total (Customer Onboarding API)
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#166534", fontWeight: 700 }}>
                    Live Spend: ₹ {onboardingCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Base: ₹{onboardingBase.toFixed(2)} + GST: ₹{onboardingGst.toFixed(2)}) • {onboardingHits.toLocaleString()} Checks Done
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "#166534" }}>
                    Catalog Rate:
                  </span>
                  <span
                    style={{
                      background: "#16A34A",
                      color: "#FFFFFF",
                      padding: "6px 16px",
                      borderRadius: 20,
                      fontWeight: 900,
                      fontSize: "0.85rem",
                      boxShadow: "0 2px 6px rgba(22, 163, 74, 0.3)",
                    }}
                  >
                    Base ₹16.79 + 18% GST (₹3.02) = ₹19.81
                  </span>
                </div>
              </div>
            </div>

            {/* CARD 2: Telecaller Onboarding Process */}
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 14,
                border: "2px solid #93C5FD",
                overflow: "hidden",
                boxShadow: "0 4px 16px rgba(2, 132, 199, 0.08)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div>
                {/* Header */}
                <div style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, background: "#FFFFFF", borderBottom: "1px solid #F1F5F9" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 10,
                        background: "#0284C7",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#FFFFFF",
                        flexShrink: 0,
                        boxShadow: "0 2px 8px rgba(2, 132, 199, 0.25)",
                      }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <path d="M3 13C3 8.03 7.03 4 12 4C16.97 4 21 8.03 21 13V18C21 19.66 19.66 21 18 21H17V15H20V13C20 8.58 16.42 5 12 5C7.58 5 4 8.58 4 13V15H7V21H6C4.34 21 3 19.66 3 18V13Z" fill="#FFFFFF" />
                      </svg>
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 900, color: "#0F172A", letterSpacing: "-0.01em" }}>
                        Telecaller Onboarding Process
                      </h3>
                      <div style={{ fontSize: "0.84rem", fontWeight: 800, color: "#0284C7", marginTop: 2 }}>
                        Risk &amp; Background Verification
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748B", fontWeight: 800 }}>
                      Live Spend ({timeframe.toUpperCase()})
                    </div>
                    <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#0284C7" }}>
                      ₹{telecallerCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.72rem", color: "#0369A1", fontWeight: 700 }}>
                      Base: ₹{telecallerBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST: ₹{telecallerGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.70rem", color: "#0284C7", fontWeight: 800 }}>
                      {telecallerHits.toLocaleString()} Checks Done
                    </div>
                  </div>
                </div>

                {/* Table */}
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                  <thead>
                    <tr style={{ background: "#E0F2FE", borderTop: "1px solid #BAE6FD", borderBottom: "1px solid #BAE6FD" }}>
                      <th style={{ width: 45, padding: "10px 14px", textAlign: "center", fontWeight: 800, color: "#0284C7", fontSize: "0.82rem" }}>
                        #
                      </th>
                      <th style={{ padding: "10px 14px", textAlign: "left", fontWeight: 800, color: "#0284C7", fontSize: "0.82rem" }}>
                        API Service
                      </th>
                      <th style={{ width: 110, padding: "10px 12px", textAlign: "center", fontWeight: 800, color: "#0284C7", fontSize: "0.82rem" }}>
                        Details
                      </th>
                      <th style={{ width: 110, padding: "10px 12px", textAlign: "right", fontWeight: 800, color: "#0284C7", fontSize: "0.82rem" }}>
                        Rate / Check
                      </th>
                      <th style={{ width: 90, padding: "10px 12px", textAlign: "right", fontWeight: 800, color: "#0284C7", fontSize: "0.82rem" }}>
                        Checks Done
                      </th>
                      <th style={{ width: 125, padding: "10px 18px", textAlign: "right", fontWeight: 800, color: "#0284C7", fontSize: "0.82rem" }}>
                        Total Spent (₹)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pipelineTelecaller.map((item) => {
                      const m = getPipelineLiveMetrics(item);
                      return (
                        <tr key={item.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                          <td style={{ padding: "11px 14px", textAlign: "center", fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                            {item.id}
                          </td>
                          <td style={{ padding: "11px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28 }}>
                                {renderPipelineIcon(item.iconKey)}
                              </span>
                              <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                                {item.name}
                              </span>
                            </div>
                          </td>
                          <td style={{ padding: "11px 12px", textAlign: "center", fontWeight: 700, color: item.details === "—" ? "#64748B" : "#0F172A", fontSize: "0.8rem" }}>
                            {item.details}
                          </td>
                          <td style={{ padding: "11px 12px", textAlign: "right" }}>
                            <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.86rem" }}>
                              ₹ {m.totalRate.toFixed(2)}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              ₹{m.baseRate.toFixed(2)} + ₹{m.gstRate.toFixed(2)} GST
                            </div>
                          </td>
                          <td style={{ padding: "11px 12px", textAlign: "right", fontWeight: 800, color: m.checksDone > 0 ? "#0284C7" : "#94A3B8", fontSize: "0.86rem" }}>
                            {m.checksDone.toLocaleString()}
                          </td>
                          <td style={{ padding: "11px 18px", textAlign: "right" }}>
                            <div style={{ fontWeight: 900, color: m.totalSpent > 0 ? "#0284C7" : "#64748B", fontSize: "0.95rem" }}>
                              ₹ {m.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              Base: ₹{m.baseSpent.toFixed(2)} + GST: ₹{m.gstSpent.toFixed(2)}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Total Bar */}
              <div
                style={{
                  padding: "12px 18px",
                  background: "#E0F2FE",
                  borderTop: "1px solid #BAE6FD",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.92rem", fontWeight: 900, color: "#0F172A" }}>
                    Total (Telecaller Onboarding Process)
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#0369A1", fontWeight: 700 }}>
                    Live Spend: ₹ {telecallerCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Base: ₹{telecallerBase.toFixed(2)} + GST: ₹{telecallerGst.toFixed(2)}) • {telecallerHits.toLocaleString()} Checks Done
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "#0369A1" }}>
                    Catalog Rate:
                  </span>
                  <span
                    style={{
                      background: "linear-gradient(90deg, #0284C7 0%, #0084FF 100%)",
                      color: "#FFFFFF",
                      padding: "6px 16px",
                      borderRadius: 20,
                      fontWeight: 900,
                      fontSize: "0.85rem",
                      boxShadow: "0 2px 6px rgba(2, 132, 199, 0.3)",
                    }}
                  >
                    Base ₹46.80 + 18% GST (₹8.42) = ₹55.22
                  </span>
                </div>
              </div>
            </div>

            {/* CARD 3: Sanction */}
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 14,
                border: "2px solid #FDE68A",
                overflow: "hidden",
                boxShadow: "0 4px 16px rgba(217, 119, 6, 0.08)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div>
                {/* Header */}
                <div style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, background: "#FFFFFF", borderBottom: "1px solid #F1F5F9" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 10,
                        background: "linear-gradient(135deg, #F97316 0%, #EA580C 100%)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#FFFFFF",
                        flexShrink: 0,
                        boxShadow: "0 2px 8px rgba(249, 115, 22, 0.25)",
                      }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <path d="M2 8.5L12 3L22 8.5V9.5H2V8.5Z" fill="#FFFFFF" />
                        <rect x="4" y="10.5" width="2.5" height="7" rx="0.5" fill="#FFFFFF" />
                        <rect x="9" y="10.5" width="2.5" height="7" rx="0.5" fill="#FFFFFF" />
                        <rect x="14" y="10.5" width="2.5" height="7" rx="0.5" fill="#FFFFFF" />
                        <rect x="19" y="10.5" width="2.5" height="7" rx="0.5" fill="#FFFFFF" />
                        <rect x="2" y="18.5" width="20" height="2.5" rx="0.5" fill="#FFFFFF" />
                      </svg>
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 900, color: "#0F172A", letterSpacing: "-0.01em" }}>
                        Sanction
                      </h3>
                      <div style={{ fontSize: "0.84rem", fontWeight: 800, color: "#0284C7", marginTop: 2 }}>
                        Banking &amp; Identity Verification
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748B", fontWeight: 800 }}>
                      Live Spend ({timeframe.toUpperCase()})
                    </div>
                    <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#D97706" }}>
                      ₹{sanctionCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.72rem", color: "#B45309", fontWeight: 700 }}>
                      Base: ₹{sanctionBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST: ₹{sanctionGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.70rem", color: "#B45309", fontWeight: 800 }}>
                      {sanctionHits.toLocaleString()} Checks Done
                    </div>
                  </div>
                </div>

                {/* Table */}
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                  <thead>
                    <tr style={{ background: "#FEF3C7", borderTop: "1px solid #FDE68A", borderBottom: "1px solid #FDE68A" }}>
                      <th style={{ width: 45, padding: "10px 14px", textAlign: "center", fontWeight: 800, color: "#B45309", fontSize: "0.82rem" }}>
                        #
                      </th>
                      <th style={{ padding: "10px 14px", textAlign: "left", fontWeight: 800, color: "#B45309", fontSize: "0.82rem" }}>
                        API Service
                      </th>
                      <th style={{ width: 110, padding: "10px 14px", textAlign: "right", fontWeight: 800, color: "#B45309", fontSize: "0.82rem" }}>
                        Rate / Check
                      </th>
                      <th style={{ width: 95, padding: "10px 12px", textAlign: "right", fontWeight: 800, color: "#B45309", fontSize: "0.82rem" }}>
                        Checks Done
                      </th>
                      <th style={{ width: 125, padding: "10px 18px", textAlign: "right", fontWeight: 800, color: "#B45309", fontSize: "0.82rem" }}>
                        Total Spent (₹)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pipelineSanction.map((item) => {
                      const m = getPipelineLiveMetrics(item);
                      return (
                        <tr key={item.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                          <td style={{ padding: "11px 14px", textAlign: "center", fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                            {item.id}
                          </td>
                          <td style={{ padding: "11px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28 }}>
                                {renderPipelineIcon(item.iconKey)}
                              </span>
                              <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                                {item.name}
                              </span>
                            </div>
                          </td>
                          <td style={{ padding: "11px 14px", textAlign: "right" }}>
                            <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.86rem" }}>
                              ₹ {m.totalRate.toFixed(2)}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              ₹{m.baseRate.toFixed(2)} + ₹{m.gstRate.toFixed(2)} GST
                            </div>
                          </td>
                          <td style={{ padding: "11px 12px", textAlign: "right", fontWeight: 800, color: m.checksDone > 0 ? "#D97706" : "#94A3B8", fontSize: "0.86rem" }}>
                            {m.checksDone.toLocaleString()}
                          </td>
                          <td style={{ padding: "11px 18px", textAlign: "right" }}>
                            <div style={{ fontWeight: 900, color: m.totalSpent > 0 ? "#D97706" : "#64748B", fontSize: "0.95rem" }}>
                              ₹ {m.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              Base: ₹{m.baseSpent.toFixed(2)} + GST: ₹{m.gstSpent.toFixed(2)}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Total Bar */}
              <div
                style={{
                  padding: "12px 18px",
                  background: "#FEF3C7",
                  borderTop: "1px solid #FDE68A",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.92rem", fontWeight: 900, color: "#B45309" }}>
                    Total (Sanction)
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#92400E", fontWeight: 700 }}>
                    Live Spend: ₹ {sanctionCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Base: ₹{sanctionBase.toFixed(2)} + GST: ₹{sanctionGst.toFixed(2)}) • {sanctionHits.toLocaleString()} Checks Done
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "#92400E" }}>
                    Catalog Rate:
                  </span>
                  <span
                    style={{
                      background: "linear-gradient(90deg, #F97316 0%, #EA580C 100%)",
                      color: "#FFFFFF",
                      padding: "6px 16px",
                      borderRadius: 20,
                      fontWeight: 900,
                      fontSize: "0.85rem",
                      boxShadow: "0 2px 6px rgba(249, 115, 22, 0.3)",
                    }}
                  >
                    Base ₹21.45 + 18% GST (₹3.86) = ₹25.31
                  </span>
                </div>
              </div>
            </div>

            {/* CARD 4: Credit Manager Process */}
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 14,
                border: "2px solid #DDD6FE",
                overflow: "hidden",
                boxShadow: "0 4px 16px rgba(124, 58, 237, 0.08)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div>
                {/* Header */}
                <div style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, background: "#FFFFFF", borderBottom: "1px solid #F1F5F9" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 10,
                        background: "linear-gradient(135deg, #8B5CF6 0%, #7C3AED 100%)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#FFFFFF",
                        flexShrink: 0,
                        boxShadow: "0 2px 8px rgba(124, 58, 237, 0.25)",
                      }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <rect x="4" y="14" width="3" height="7" rx="1" fill="#FFFFFF" />
                        <rect x="10" y="9" width="3" height="12" rx="1" fill="#FFFFFF" />
                        <rect x="16" y="4" width="3" height="17" rx="1" fill="#FFFFFF" />
                        <path d="M4 11L10 6L14 9L20 3" stroke="#DDD6FE" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 900, color: "#0F172A", letterSpacing: "-0.01em" }}>
                        Credit Manager Process
                      </h3>
                      <div style={{ fontSize: "0.84rem", fontWeight: 800, color: "#0284C7", marginTop: 2 }}>
                        Financial Analysis
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748B", fontWeight: 800 }}>
                      Live Spend ({timeframe.toUpperCase()})
                    </div>
                    <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#7C3AED" }}>
                      ₹{creditCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.72rem", color: "#6D28D9", fontWeight: 700 }}>
                      Base: ₹{creditBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST: ₹{creditGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.70rem", color: "#6D28D9", fontWeight: 800 }}>
                      {creditHits.toLocaleString()} Checks Done
                    </div>
                  </div>
                </div>

                {/* Table */}
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                  <thead>
                    <tr style={{ background: "#F5F3FF", borderTop: "1px solid #DDD6FE", borderBottom: "1px solid #DDD6FE" }}>
                      <th style={{ width: 45, padding: "10px 14px", textAlign: "center", fontWeight: 800, color: "#6D28D9", fontSize: "0.82rem" }}>
                        #
                      </th>
                      <th style={{ padding: "10px 14px", textAlign: "left", fontWeight: 800, color: "#6D28D9", fontSize: "0.82rem" }}>
                        API Service
                      </th>
                      <th style={{ width: 110, padding: "10px 14px", textAlign: "right", fontWeight: 800, color: "#6D28D9", fontSize: "0.82rem" }}>
                        Rate / Check
                      </th>
                      <th style={{ width: 95, padding: "10px 12px", textAlign: "right", fontWeight: 800, color: "#6D28D9", fontSize: "0.82rem" }}>
                        Checks Done
                      </th>
                      <th style={{ width: 125, padding: "10px 18px", textAlign: "right", fontWeight: 800, color: "#6D28D9", fontSize: "0.82rem" }}>
                        Total Spent (₹)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pipelineCredit.map((item) => {
                      const m = getPipelineLiveMetrics(item);
                      return (
                        <tr key={item.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                          <td style={{ padding: "11px 14px", textAlign: "center", fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                            {item.id}
                          </td>
                          <td style={{ padding: "11px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28 }}>
                                {renderPipelineIcon(item.iconKey)}
                              </span>
                              <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                                {item.name}
                              </span>
                            </div>
                          </td>
                          <td style={{ padding: "11px 14px", textAlign: "right" }}>
                            <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.86rem" }}>
                              ₹ {m.totalRate.toFixed(2)}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              ₹{m.baseRate.toFixed(2)} + ₹{m.gstRate.toFixed(2)} GST
                            </div>
                          </td>
                          <td style={{ padding: "11px 12px", textAlign: "right", fontWeight: 800, color: m.checksDone > 0 ? "#7C3AED" : "#94A3B8", fontSize: "0.86rem" }}>
                            {m.checksDone.toLocaleString()}
                          </td>
                          <td style={{ padding: "11px 18px", textAlign: "right" }}>
                            <div style={{ fontWeight: 900, color: m.totalSpent > 0 ? "#7C3AED" : "#64748B", fontSize: "0.95rem" }}>
                              ₹ {m.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              Base: ₹{m.baseSpent.toFixed(2)} + GST: ₹{m.gstSpent.toFixed(2)}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Total Bar */}
              <div
                style={{
                  padding: "12px 18px",
                  background: "#F5F3FF",
                  borderTop: "1px solid #DDD6FE",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.92rem", fontWeight: 900, color: "#6D28D9" }}>
                    Total (Credit Manager Process)
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#5B21B6", fontWeight: 700 }}>
                    Live Spend: ₹ {creditCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Base: ₹{creditBase.toFixed(2)} + GST: ₹{creditGst.toFixed(2)}) • {creditHits.toLocaleString()} Checks Done
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "#5B21B6" }}>
                    Catalog Rate:
                  </span>
                  <span
                    style={{
                      background: "linear-gradient(90deg, #7C3AED 0%, #6D28D9 100%)",
                      color: "#FFFFFF",
                      padding: "6px 16px",
                      borderRadius: 20,
                      fontWeight: 900,
                      fontSize: "0.85rem",
                      boxShadow: "0 2px 6px rgba(124, 58, 237, 0.3)",
                    }}
                  >
                    Base ₹25.00 + 18% GST (₹4.50) = ₹29.50
                  </span>
                </div>
              </div>
            </div>

            {/* CARD 5: REJECTED ACCOUNTS API SPEND (EXACT SAME BOX DESIGN) */}
            <div
              style={{
                background: "#FFFFFF",
                borderRadius: 14,
                border: "2px solid #FCA5A5",
                overflow: "hidden",
                boxShadow: "0 4px 16px rgba(239, 68, 68, 0.08)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div>
                {/* Header */}
                <div style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, background: "#FFFFFF", borderBottom: "1px solid #F1F5F9" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 10,
                        background: "linear-gradient(135deg, #EF4444 0%, #DC2626 100%)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#FFFFFF",
                        flexShrink: 0,
                        boxShadow: "0 2px 8px rgba(239, 68, 68, 0.25)",
                      }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <circle cx="12" cy="12" r="10" stroke="#FFFFFF" strokeWidth="2" fill="none" />
                        <line x1="5" y1="5" x2="19" y2="19" stroke="#FFFFFF" strokeWidth="2" />
                      </svg>
                    </div>
                    <div>
                      <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 900, color: "#0F172A", letterSpacing: "-0.01em" }}>
                        Rejected Accounts API Spend
                      </h3>
                      <div style={{ fontSize: "0.84rem", fontWeight: 800, color: "#DC2626", marginTop: 2 }}>
                        Cost Incurred on Rejected Leads &amp; KYC
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#64748B", fontWeight: 800 }}>
                      Live Spend ({timeframe.toUpperCase()})
                    </div>
                    <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#DC2626" }}>
                      ₹{rejectedAccounts.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.72rem", color: "#991B1B", fontWeight: 700 }}>
                      Base: ₹{rejectedAccounts.baseSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST: ₹{rejectedAccounts.gstSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.70rem", color: "#DC2626", fontWeight: 800 }}>
                      {rejectedAccounts.totalChecks.toLocaleString()} Checks • {rejectedAccounts.accountsCount.toLocaleString()} Leads
                    </div>
                  </div>
                </div>

                {/* Table */}
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
                  <thead>
                    <tr style={{ background: "#FEE2E2", borderTop: "1px solid #FECDD3", borderBottom: "1px solid #FECDD3" }}>
                      <th style={{ width: 45, padding: "10px 14px", textAlign: "center", fontWeight: 800, color: "#991B1B", fontSize: "0.82rem" }}>
                        #
                      </th>
                      <th style={{ padding: "10px 14px", textAlign: "left", fontWeight: 800, color: "#991B1B", fontSize: "0.82rem" }}>
                        API Service
                      </th>
                      <th style={{ width: 110, padding: "10px 14px", textAlign: "right", fontWeight: 800, color: "#991B1B", fontSize: "0.82rem" }}>
                        Rate / Check
                      </th>
                      <th style={{ width: 95, padding: "10px 12px", textAlign: "right", fontWeight: 800, color: "#991B1B", fontSize: "0.82rem" }}>
                        Checks Done
                      </th>
                      <th style={{ width: 125, padding: "10px 18px", textAlign: "right", fontWeight: 800, color: "#991B1B", fontSize: "0.82rem" }}>
                        Total Spent (₹)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(rejectedAccounts.services && rejectedAccounts.services.length > 0) ? (
                      rejectedAccounts.services.map((item, idx) => (
                        <tr key={idx} style={{ borderBottom: "1px solid #F1F5F9" }}>
                          <td style={{ padding: "11px 14px", textAlign: "center", fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                            {idx + 1}
                          </td>
                          <td style={{ padding: "11px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                              <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28 }}>
                                {renderPipelineIcon(getIconKeyForApi(item.apiName))}
                              </span>
                              <div>
                                <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.88rem" }}>
                                  {item.apiName}
                                </span>
                                <span style={{ marginLeft: 6, fontSize: "0.68rem", fontWeight: 700, color: "#DC2626", background: "#FEE2E2", padding: "1px 6px", borderRadius: 4 }}>
                                  {item.moduleStage}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td style={{ padding: "11px 14px", textAlign: "right" }}>
                            <div style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.86rem" }}>
                              ₹ {item.totalRate.toFixed(2)}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              ₹{item.baseRate.toFixed(2)} + ₹{item.gstRate.toFixed(2)} GST
                            </div>
                          </td>
                          <td style={{ padding: "11px 12px", textAlign: "right", fontWeight: 800, color: item.checksDone > 0 ? "#DC2626" : "#94A3B8", fontSize: "0.86rem" }}>
                            {item.checksDone.toLocaleString()}
                          </td>
                          <td style={{ padding: "11px 18px", textAlign: "right" }}>
                            <div style={{ fontWeight: 900, color: item.totalSpent > 0 ? "#DC2626" : "#64748B", fontSize: "0.95rem" }}>
                              ₹ {item.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <div style={{ fontSize: "0.70rem", color: "#64748B", fontWeight: 600 }}>
                              Base: ₹{item.baseSpent.toFixed(2)} + GST: ₹{item.gstSpent.toFixed(2)}
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} style={{ padding: "24px", textAlign: "center", color: "#94A3B8", fontWeight: 700 }}>
                          No API checks recorded on rejected leads in this period.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Total Bar */}
              <div
                style={{
                  padding: "12px 18px",
                  background: "#FEE2E2",
                  borderTop: "1px solid #FECDD3",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontSize: "0.92rem", fontWeight: 900, color: "#991B1B" }}>
                    Total (Rejected Accounts API Spend)
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#B91C1C", fontWeight: 700 }}>
                    Live Spend: ₹ {rejectedAccounts.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (Base: ₹{rejectedAccounts.baseSpent.toFixed(2)} + GST: ₹{rejectedAccounts.gstSpent.toFixed(2)}) • {rejectedAccounts.totalChecks.toLocaleString()} Checks Done
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "#991B1B" }}>
                    Budget Loss Share:
                  </span>
                  <span
                    style={{
                      background: "#DC2626",
                      color: "#FFFFFF",
                      padding: "6px 16px",
                      borderRadius: 20,
                      fontWeight: 900,
                      fontSize: "0.85rem",
                      boxShadow: "0 2px 6px rgba(220, 38, 38, 0.3)",
                    }}
                  >
                    {rejectedAccounts.sharePct}% of Total Spend
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* GRAND TOTAL SUMMARY BOX */}
          <div
            style={{
              background: "linear-gradient(135deg, #0F172A 0%, #1E293B 100%)",
              borderRadius: 14,
              padding: "20px 24px",
              color: "#FFFFFF",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 16,
              boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.3)",
              border: "1px solid #334155",
            }}
          >
            <div>
              <div style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "#94A3B8", fontWeight: 800 }}>
                Live Spend Breakdown ({currentMeta.costLabel.replace(" TOTAL COST", "").trim()})
              </div>
              <div style={{ fontSize: "1.55rem", fontWeight: 900, color: "#FFFFFF", marginTop: 2 }}>
                Live Spend Recorded: <span style={{ color: "#38BDF8" }}>₹ {filteredCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "#94A3B8", marginLeft: 8 }}>
                  ({filteredHits.toLocaleString()} Total Checks)
                </span>
              </div>
              <div style={{ fontSize: "0.82rem", color: "#38BDF8", fontWeight: 700, marginTop: 4 }}>
                Base Spent: ₹{filteredBaseCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} &nbsp;+&nbsp; 18% GST: ₹{filteredGstCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div style={{ fontSize: "0.78rem", color: "#94A3B8", marginTop: 6, display: "flex", gap: 12, flexWrap: "wrap" }}>
                <span>✅ Onboarding: ₹{onboardingCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                <span>✅ Telecaller: ₹{telecallerCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                <span>✅ Sanction: ₹{sanctionCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                <span>✅ Credit: ₹{creditCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                <span>🚫 Rejected: ₹{rejectedAccounts.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
              <div style={{ textAlign: "right", paddingRight: 16, borderRight: "1px solid rgba(255,255,255,0.15)" }}>
                <div style={{ fontSize: "0.7rem", color: "#94A3B8", fontWeight: 700 }}>Catalog Base Rate</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#F8FAFC" }}>₹ 110.04</div>
              </div>
              <div style={{ textAlign: "right", paddingRight: 16, borderRight: "1px solid rgba(255,255,255,0.15)" }}>
                <div style={{ fontSize: "0.7rem", color: "#94A3B8", fontWeight: 700 }}>18% GST Amount</div>
                <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#FBBF24" }}>+ ₹ 19.80</div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: "0.7rem", color: "#34D399", fontWeight: 800 }}>Catalog Rate / Customer</div>
                <div style={{ fontSize: "1.5rem", fontWeight: 900, color: "#34D399" }}>₹ 129.84</div>
              </div>
            </div>
          </div>
        </div>
      )}

      `;

content = content.slice(0, commentStart) + newView1 + content.slice(endIndex);
fs.writeFileSync(filePath, content, 'utf8');
console.log('Restored clean 5-column layout and added 5th Rejected Accounts Box successfully!');
