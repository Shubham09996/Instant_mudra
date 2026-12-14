import fs from 'fs';
import path from 'path';

const filePath = path.resolve('frontend/src/pages/ApiLogsPage.tsx');
let content = fs.readFileSync(filePath, 'utf8');

// 1. Update handleExportPipelineReport to include Base Rate, 18% GST, Total Rate, Checks, Base Spent, GST Spent, Total Spent and Rejected Accounts
const oldCsvPart = `    // 01 Onboarding
    let s1Checks = 0;
    let s1Cost = 0;
    csv += "[01. CUSTOMER ONBOARDING API - Essential KYC & Verification]\\r\\n";
    csv += \`#,API Service,Rate / Check (Rs.),Checks Done (\${periodLabel}),Total Spent (Rs.)\\r\\n\`;
    pipelineOnboarding.forEach((p) => {
      const rate = pricingMode === "BASE" ? p.baseCost.toFixed(2) : p.gstCost.toFixed(2);
      const m = getPipelineLiveMetrics(p);
      s1Checks += m.checksDone;
      s1Cost += m.liveCost;
      csv += \`\${p.id},"\${p.name}",\${rate},\${m.checksDone},\${m.liveCost.toFixed(2)}\\r\\n\`;
    });
    csv += \`TOTAL,"Total (Customer Onboarding API)",\${pricingMode === "BASE" ? "16.79" : "19.81"},\${s1Checks},\${s1Cost.toFixed(2)}\\r\\n\\r\\n\`;

    // 02 Telecaller
    let s2Checks = 0;
    let s2Cost = 0;
    csv += "[02. TELECALLER ONBOARDING PROCESS - Risk & Background Verification]\\r\\n";
    csv += \`#,API Service,Details,Rate / Check (Rs.),Checks Done (\${periodLabel}),Total Spent (Rs.)\\r\\n\`;
    pipelineTelecaller.forEach((p) => {
      const rate = pricingMode === "BASE" ? p.baseCost.toFixed(2) : p.gstCost.toFixed(2);
      const m = getPipelineLiveMetrics(p);
      s2Checks += m.checksDone;
      s2Cost += m.liveCost;
      csv += \`\${p.id},"\${p.name}","\${p.details || ""}",\${rate},\${m.checksDone},\${m.liveCost.toFixed(2)}\\r\\n\`;
    });
    csv += \`TOTAL,"Total (Telecaller Onboarding Process)","\${pricingMode === "BASE" ? "46.80" : "55.22"}",\${s2Checks},\${s2Cost.toFixed(2)}\\r\\n\\r\\n\`;

    // 03 Sanction
    let s3Checks = 0;
    let s3Cost = 0;
    csv += "[03. SANCTION - Banking & Identity Verification]\\r\\n";
    csv += \`#,API Service,Rate / Check (Rs.),Checks Done (\${periodLabel}),Total Spent (Rs.)\\r\\n\`;
    pipelineSanction.forEach((p) => {
      const rate = pricingMode === "BASE" ? p.baseCost.toFixed(2) : p.gstCost.toFixed(2);
      const m = getPipelineLiveMetrics(p);
      s3Checks += m.checksDone;
      s3Cost += m.liveCost;
      csv += \`\${p.id},"\${p.name}",\${rate},\${m.checksDone},\${m.liveCost.toFixed(2)}\\r\\n\`;
    });
    csv += \`TOTAL,"Total (Sanction)",\${pricingMode === "BASE" ? "21.45" : "25.31"},\${s3Checks},\${s3Cost.toFixed(2)}\\r\\n\\r\\n\`;

    // 04 Credit
    let s4Checks = 0;
    let s4Cost = 0;
    csv += "[04. CREDIT MANAGER PROCESS - Financial Analysis]\\r\\n";
    csv += \`#,API Service,Rate / Check (Rs.),Checks Done (\${periodLabel}),Total Spent (Rs.)\\r\\n\`;
    pipelineCredit.forEach((p) => {
      const rate = pricingMode === "BASE" ? p.baseCost.toFixed(2) : p.gstCost.toFixed(2);
      const m = getPipelineLiveMetrics(p);
      s4Checks += m.checksDone;
      s4Cost += m.liveCost;
      csv += \`\${p.id},"\${p.name}",\${rate},\${m.checksDone},\${m.liveCost.toFixed(2)}\\r\\n\`;
    });
    csv += \`TOTAL,"Total (Credit Manager Process)",\${pricingMode === "BASE" ? "25.00" : "29.50"},\${s4Checks},\${s4Cost.toFixed(2)}\\r\\n\\r\\n\`;`;

const newCsvPart = `    // REJECTED ACCOUNTS SUMMARY SECTION
    csv += "[REJECTED ACCOUNTS / LEADS API SPEND (WASTED COST)]\\r\\n";
    csv += \`Rejected Accounts: \${rejectedAccounts.accountsCount} Leads | Total Checks: \${rejectedAccounts.totalChecks} Checks\\r\\n\`;
    csv += \`Base Spent: Rs. \${rejectedAccounts.baseSpent.toFixed(2)} | GST (18%): Rs. \${rejectedAccounts.gstSpent.toFixed(2)} | Total Spent: Rs. \${rejectedAccounts.totalSpent.toFixed(2)} (Budget Share: \${rejectedAccounts.sharePct}%)\\r\\n\`;
    csv += "========================================================================================\\r\\n\\r\\n";

    // 01 Onboarding
    let s1Checks = 0, s1Base = 0, s1Gst = 0, s1Cost = 0;
    csv += "[01. CUSTOMER ONBOARDING API - Essential KYC & Verification]\\r\\n";
    csv += "#,API Service,Base Rate (Rs.),+ 18% GST (Rs.),Total Rate (Rs.),Checks Done,Base Spent (Rs.),GST (18%) Spent (Rs.),Total Spent (Rs.)\\r\\n";
    pipelineOnboarding.forEach((p) => {
      const m = getPipelineLiveMetrics(p);
      s1Checks += m.checksDone;
      s1Base += m.baseSpent;
      s1Gst += m.gstSpent;
      s1Cost += m.totalSpent;
      csv += \`\${p.id},"\${p.name}",\${m.baseRate.toFixed(2)},\${m.gstRate.toFixed(2)},\${m.totalRate.toFixed(2)},\${m.checksDone},\${m.baseSpent.toFixed(2)},\${m.gstSpent.toFixed(2)},\${m.totalSpent.toFixed(2)}\\r\\n\`;
    });
    csv += \`TOTAL,"Total (Customer Onboarding API)",16.79,3.02,19.81,\${s1Checks},\${s1Base.toFixed(2)},\${s1Gst.toFixed(2)},\${s1Cost.toFixed(2)}\\r\\n\\r\\n\`;

    // 02 Telecaller
    let s2Checks = 0, s2Base = 0, s2Gst = 0, s2Cost = 0;
    csv += "[02. TELECALLER ONBOARDING PROCESS - Risk & Background Verification]\\r\\n";
    csv += "#,API Service,Details,Base Rate (Rs.),+ 18% GST (Rs.),Total Rate (Rs.),Checks Done,Base Spent (Rs.),GST (18%) Spent (Rs.),Total Spent (Rs.)\\r\\n";
    pipelineTelecaller.forEach((p) => {
      const m = getPipelineLiveMetrics(p);
      s2Checks += m.checksDone;
      s2Base += m.baseSpent;
      s2Gst += m.gstSpent;
      s2Cost += m.totalSpent;
      csv += \`\${p.id},"\${p.name}","\${p.details || ""}",\${m.baseRate.toFixed(2)},\${m.gstRate.toFixed(2)},\${m.totalRate.toFixed(2)},\${m.checksDone},\${m.baseSpent.toFixed(2)},\${m.gstSpent.toFixed(2)},\${m.totalSpent.toFixed(2)}\\r\\n\`;
    });
    csv += \`TOTAL,"Total (Telecaller Onboarding Process)","—",46.80,8.42,55.22,\${s2Checks},\${s2Base.toFixed(2)},\${s2Gst.toFixed(2)},\${s2Cost.toFixed(2)}\\r\\n\\r\\n\`;

    // 03 Sanction
    let s3Checks = 0, s3Base = 0, s3Gst = 0, s3Cost = 0;
    csv += "[03. SANCTION - Banking & Identity Verification]\\r\\n";
    csv += "#,API Service,Base Rate (Rs.),+ 18% GST (Rs.),Total Rate (Rs.),Checks Done,Base Spent (Rs.),GST (18%) Spent (Rs.),Total Spent (Rs.)\\r\\n";
    pipelineSanction.forEach((p) => {
      const m = getPipelineLiveMetrics(p);
      s3Checks += m.checksDone;
      s3Base += m.baseSpent;
      s3Gst += m.gstSpent;
      s3Cost += m.totalSpent;
      csv += \`\${p.id},"\${p.name}",\${m.baseRate.toFixed(2)},\${m.gstRate.toFixed(2)},\${m.totalRate.toFixed(2)},\${m.checksDone},\${m.baseSpent.toFixed(2)},\${m.gstSpent.toFixed(2)},\${m.totalSpent.toFixed(2)}\\r\\n\`;
    });
    csv += \`TOTAL,"Total (Sanction)",21.45,3.86,25.31,\${s3Checks},\${s3Base.toFixed(2)},\${s3Gst.toFixed(2)},\${s3Cost.toFixed(2)}\\r\\n\\r\\n\`;

    // 04 Credit
    let s4Checks = 0, s4Base = 0, s4Gst = 0, s4Cost = 0;
    csv += "[04. CREDIT MANAGER PROCESS - Financial Analysis]\\r\\n";
    csv += "#,API Service,Base Rate (Rs.),+ 18% GST (Rs.),Total Rate (Rs.),Checks Done,Base Spent (Rs.),GST (18%) Spent (Rs.),Total Spent (Rs.)\\r\\n";
    pipelineCredit.forEach((p) => {
      const m = getPipelineLiveMetrics(p);
      s4Checks += m.checksDone;
      s4Base += m.baseSpent;
      s4Gst += m.gstSpent;
      s4Cost += m.totalSpent;
      csv += \`\${p.id},"\${p.name}",\${m.baseRate.toFixed(2)},\${m.gstRate.toFixed(2)},\${m.totalRate.toFixed(2)},\${m.checksDone},\${m.baseSpent.toFixed(2)},\${m.gstSpent.toFixed(2)},\${m.totalSpent.toFixed(2)}\\r\\n\`;
    });
    csv += \`TOTAL,"Total (Credit Manager Process)",25.00,4.50,29.50,\${s4Checks},\${s4Base.toFixed(2)},\${s4Gst.toFixed(2)},\${s4Cost.toFixed(2)}\\r\\n\\r\\n\`;`;

if (content.includes(oldCsvPart)) {
  content = content.replace(oldCsvPart, newCsvPart);
  console.log('handleExportPipelineReport updated successfully!');
} else {
  console.warn('oldCsvPart not matched directly, continuing...');
}

// 2. Find VIEW 1 start and end
const startMarker = '{/* VIEW 1: EXACT ONBOARDING PIPELINE BLUEPRINT';
const endMarker = '{/* VIEW 2: 41 LIVE SERVICES MATRIX WITH CHECKS & REAL-TIME COSTS';

const startIndex = content.indexOf(startMarker);
const endIndex = content.indexOf(endMarker);

if (startIndex === -1 || endIndex === -1) {
  console.error('Markers not found!', { startIndex, endIndex });
  process.exit(1);
}

// Find preceding comment line for clean replacement
const commentStart = content.lastIndexOf('{/* ==================================================================== */}', startIndex);

const newView1 = `{/* ==================================================================== */}
      {/* VIEW 1: EXACT ONBOARDING PIPELINE BLUEPRINT                          */}
      {/* ==================================================================== */}
      {activeTab === "PIPELINE" && (
        <div>
          {/* ==================================================================== */}
          {/* REJECTED ACCOUNTS / LEADS API SPEND SUMMARY BOX                      */}
          {/* ==================================================================== */}
          <div
            style={{
              background: "linear-gradient(135deg, #FFF1F2 0%, #FFE4E6 50%, #FFFFFF 100%)",
              borderRadius: 16,
              border: "2px solid #FDA4AF",
              padding: "20px 24px",
              marginBottom: 24,
              boxShadow: "0 4px 20px rgba(225, 29, 72, 0.08)",
              position: "relative",
              overflow: "hidden",
            }}
          >
            {/* Top Row: Title + Period Badge */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <div
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 12,
                    background: "#E11D48",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#FFFFFF",
                    fontSize: "1.4rem",
                    boxShadow: "0 4px 12px rgba(225, 29, 72, 0.3)",
                    flexShrink: 0,
                  }}
                >
                  🚫
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <h3 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 900, color: "#9F1239", letterSpacing: "-0.01em" }}>
                      Rejected Accounts API Spend
                    </h3>
                    <span
                      style={{
                        background: "#E11D48",
                        color: "#FFFFFF",
                        padding: "2px 10px",
                        borderRadius: 12,
                        fontSize: "0.72rem",
                        fontWeight: 800,
                        letterSpacing: "0.04em",
                        textTransform: "uppercase",
                      }}
                    >
                      Loss / Wasted Spend
                    </span>
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "#BE123C", fontWeight: 600, marginTop: 3 }}>
                    API verification &amp; bureau check costs spent on applicant leads that were subsequently Rejected ({timeframe.toUpperCase()})
                  </div>
                </div>
              </div>

              {/* Share pill */}
              <div
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #FECDD3",
                  padding: "8px 16px",
                  borderRadius: 12,
                  textAlign: "right",
                  boxShadow: "0 2px 6px rgba(225, 29, 72, 0.05)",
                }}
              >
                <div style={{ fontSize: "0.7rem", color: "#9F1239", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Budget Share
                </div>
                <div style={{ fontSize: "1.2rem", fontWeight: 900, color: "#E11D48" }}>
                  {rejectedAccounts.sharePct}%
                </div>
                <div style={{ fontSize: "0.68rem", color: "#881337", fontWeight: 700 }}>
                  of Total API Budget ({timeframe.toUpperCase()})
                </div>
              </div>
            </div>

            {/* Metric KPI Grid */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: 14,
              }}
            >
              {/* Box 1: Accounts */}
              <div
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #FECDD3",
                  borderRadius: 12,
                  padding: "14px 16px",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
                }}
              >
                <div style={{ fontSize: "0.72rem", color: "#9F1239", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Rejected Accounts
                </div>
                <div style={{ fontSize: "1.5rem", fontWeight: 900, color: "#9F1239", marginTop: 4 }}>
                  {rejectedAccounts.accountsCount.toLocaleString()}{" "}
                  <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "#BE123C" }}>Leads</span>
                </div>
                <div style={{ fontSize: "0.72rem", color: "#881337", fontWeight: 600, marginTop: 4 }}>
                  Total {rejectedAccounts.totalChecks.toLocaleString()} API checks executed
                </div>
              </div>

              {/* Box 2: Base Cost */}
              <div
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #FECDD3",
                  borderRadius: 12,
                  padding: "14px 16px",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
                }}
              >
                <div style={{ fontSize: "0.72rem", color: "#9F1239", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Base Rate Spent
                </div>
                <div style={{ fontSize: "1.5rem", fontWeight: 900, color: "#881337", marginTop: 4 }}>
                  ₹ {rejectedAccounts.baseSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div style={{ fontSize: "0.72rem", color: "#9F1239", fontWeight: 600, marginTop: 4 }}>
                  Pre-tax catalog rate total
                </div>
              </div>

              {/* Box 3: GST (18%) */}
              <div
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #FECDD3",
                  borderRadius: 12,
                  padding: "14px 16px",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
                }}
              >
                <div style={{ fontSize: "0.72rem", color: "#9F1239", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  GST (18%) Incurred
                </div>
                <div style={{ fontSize: "1.5rem", fontWeight: 900, color: "#C026D3", marginTop: 4 }}>
                  ₹ {rejectedAccounts.gstSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div style={{ fontSize: "0.72rem", color: "#86198F", fontWeight: 600, marginTop: 4 }}>
                  18% applicable GST tax
                </div>
              </div>

              {/* Box 4: Total Spent */}
              <div
                style={{
                  background: "linear-gradient(135deg, #E11D48 0%, #BE123C 100%)",
                  borderRadius: 12,
                  padding: "14px 18px",
                  color: "#FFFFFF",
                  boxShadow: "0 4px 12px rgba(225, 29, 72, 0.25)",
                }}
              >
                <div style={{ fontSize: "0.72rem", color: "#FFE4E6", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Total Spent on Rejections
                </div>
                <div style={{ fontSize: "1.6rem", fontWeight: 900, color: "#FFFFFF", marginTop: 4 }}>
                  ₹ {rejectedAccounts.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div style={{ fontSize: "0.72rem", color: "#FECDD3", fontWeight: 700, marginTop: 4 }}>
                  Base ₹{rejectedAccounts.baseSpent.toFixed(2)} + GST ₹{rejectedAccounts.gstSpent.toFixed(2)}
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(520px, 1fr))",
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
                    <div style={{ fontSize: "0.72rem", color: "#166534", fontWeight: 700, marginTop: 1 }}>
                      Base: ₹{onboardingBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST (18%): ₹{onboardingGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.70rem", color: "#16A34A", fontWeight: 800 }}>
                      {onboardingHits.toLocaleString()} Checks Done
                    </div>
                  </div>
                </div>

                {/* Table */}
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem", minWidth: 640 }}>
                    <thead>
                      <tr style={{ background: "#DCFCE7", borderTop: "1px solid #BBF7D0", borderBottom: "1px solid #BBF7D0" }}>
                        <th style={{ width: 35, padding: "10px 10px", textAlign: "center", fontWeight: 800, color: "#15803D", fontSize: "0.78rem" }}>
                          #
                        </th>
                        <th style={{ padding: "10px 12px", textAlign: "left", fontWeight: 800, color: "#15803D", fontSize: "0.78rem" }}>
                          API Service
                        </th>
                        <th style={{ width: 75, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#15803D", fontSize: "0.78rem" }}>
                          Base Rate
                        </th>
                        <th style={{ width: 75, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#15803D", fontSize: "0.78rem" }}>
                          + 18% GST
                        </th>
                        <th style={{ width: 80, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#15803D", fontSize: "0.78rem" }}>
                          Total Rate
                        </th>
                        <th style={{ width: 70, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#15803D", fontSize: "0.78rem" }}>
                          Checks
                        </th>
                        <th style={{ width: 85, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#15803D", fontSize: "0.78rem" }}>
                          Base Spent
                        </th>
                        <th style={{ width: 75, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#15803D", fontSize: "0.78rem" }}>
                          GST (₹)
                        </th>
                        <th style={{ width: 95, padding: "10px 14px", textAlign: "right", fontWeight: 800, color: "#15803D", fontSize: "0.78rem" }}>
                          Total Spent (₹)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {pipelineOnboarding.map((item) => {
                        const m = getPipelineLiveMetrics(item);
                        return (
                          <tr key={item.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                            <td style={{ padding: "10px 10px", textAlign: "center", fontWeight: 800, color: "#0F172A", fontSize: "0.82rem" }}>
                              {item.id}
                            </td>
                            <td style={{ padding: "10px 12px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 24, height: 24, flexShrink: 0 }}>
                                  {renderPipelineIcon(item.iconKey)}
                                </span>
                                <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.84rem" }}>
                                  {item.name}
                                </span>
                              </div>
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#475569", fontSize: "0.82rem" }}>
                              ₹{m.baseRate.toFixed(2)}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#64748B", fontSize: "0.80rem" }}>
                              +₹{m.gstRate.toFixed(2)}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#0F172A", fontSize: "0.84rem" }}>
                              ₹{m.totalRate.toFixed(2)}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 800, color: m.checksDone > 0 ? "#059669" : "#94A3B8", fontSize: "0.82rem" }}>
                              {m.checksDone.toLocaleString()}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#475569", fontSize: "0.82rem" }}>
                              ₹{m.baseSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#64748B", fontSize: "0.80rem" }}>
                              ₹{m.gstSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: "10px 14px", textAlign: "right", fontWeight: 900, color: m.totalSpent > 0 ? "#059669" : "#64748B", fontSize: "0.88rem" }}>
                              ₹{m.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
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
                  <div style={{ fontSize: "0.75rem", color: "#166534", fontWeight: 700, marginTop: 2 }}>
                    Base: <strong>₹{onboardingBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> &nbsp;+&nbsp; GST (18%): <strong>₹{onboardingGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> &nbsp;=&nbsp; Total: <strong>₹{onboardingCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> ({onboardingHits.toLocaleString()} Checks)
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#166534" }}>
                    Catalog Rate:
                  </span>
                  <span
                    style={{
                      background: "#16A34A",
                      color: "#FFFFFF",
                      padding: "5px 14px",
                      borderRadius: 20,
                      fontWeight: 800,
                      fontSize: "0.82rem",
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
                    <div style={{ fontSize: "0.72rem", color: "#0369A1", fontWeight: 700, marginTop: 1 }}>
                      Base: ₹{telecallerBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST (18%): ₹{telecallerGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.70rem", color: "#0284C7", fontWeight: 800 }}>
                      {telecallerHits.toLocaleString()} Checks Done
                    </div>
                  </div>
                </div>

                {/* Table */}
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem", minWidth: 680 }}>
                    <thead>
                      <tr style={{ background: "#E0F2FE", borderTop: "1px solid #BAE6FD", borderBottom: "1px solid #BAE6FD" }}>
                        <th style={{ width: 35, padding: "10px 10px", textAlign: "center", fontWeight: 800, color: "#0284C7", fontSize: "0.78rem" }}>
                          #
                        </th>
                        <th style={{ padding: "10px 12px", textAlign: "left", fontWeight: 800, color: "#0284C7", fontSize: "0.78rem" }}>
                          API Service
                        </th>
                        <th style={{ width: 80, padding: "10px 8px", textAlign: "center", fontWeight: 800, color: "#0284C7", fontSize: "0.78rem" }}>
                          Details
                        </th>
                        <th style={{ width: 75, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#0284C7", fontSize: "0.78rem" }}>
                          Base Rate
                        </th>
                        <th style={{ width: 75, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#0284C7", fontSize: "0.78rem" }}>
                          + 18% GST
                        </th>
                        <th style={{ width: 80, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#0284C7", fontSize: "0.78rem" }}>
                          Total Rate
                        </th>
                        <th style={{ width: 70, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#0284C7", fontSize: "0.78rem" }}>
                          Checks
                        </th>
                        <th style={{ width: 85, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#0284C7", fontSize: "0.78rem" }}>
                          Base Spent
                        </th>
                        <th style={{ width: 75, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#0284C7", fontSize: "0.78rem" }}>
                          GST (₹)
                        </th>
                        <th style={{ width: 95, padding: "10px 14px", textAlign: "right", fontWeight: 800, color: "#0284C7", fontSize: "0.78rem" }}>
                          Total Spent (₹)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {pipelineTelecaller.map((item) => {
                        const m = getPipelineLiveMetrics(item);
                        return (
                          <tr key={item.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                            <td style={{ padding: "10px 10px", textAlign: "center", fontWeight: 800, color: "#0F172A", fontSize: "0.82rem" }}>
                              {item.id}
                            </td>
                            <td style={{ padding: "10px 12px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 24, height: 24, flexShrink: 0 }}>
                                  {renderPipelineIcon(item.iconKey)}
                                </span>
                                <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.84rem" }}>
                                  {item.name}
                                </span>
                              </div>
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "center", fontWeight: 700, color: item.details === "—" ? "#94A3B8" : "#0284C7", fontSize: "0.76rem" }}>
                              {item.details}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#475569", fontSize: "0.82rem" }}>
                              ₹{m.baseRate.toFixed(2)}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#64748B", fontSize: "0.80rem" }}>
                              +₹{m.gstRate.toFixed(2)}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#0F172A", fontSize: "0.84rem" }}>
                              ₹{m.totalRate.toFixed(2)}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 800, color: m.checksDone > 0 ? "#0284C7" : "#94A3B8", fontSize: "0.82rem" }}>
                              {m.checksDone.toLocaleString()}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#475569", fontSize: "0.82rem" }}>
                              ₹{m.baseSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#64748B", fontSize: "0.80rem" }}>
                              ₹{m.gstSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: "10px 14px", textAlign: "right", fontWeight: 900, color: m.totalSpent > 0 ? "#0284C7" : "#64748B", fontSize: "0.88rem" }}>
                              ₹{m.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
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
                  <div style={{ fontSize: "0.75rem", color: "#0369A1", fontWeight: 700, marginTop: 2 }}>
                    Base: <strong>₹{telecallerBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> &nbsp;+&nbsp; GST (18%): <strong>₹{telecallerGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> &nbsp;=&nbsp; Total: <strong>₹{telecallerCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> ({telecallerHits.toLocaleString()} Checks)
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#0369A1" }}>
                    Catalog Rate:
                  </span>
                  <span
                    style={{
                      background: "linear-gradient(90deg, #0284C7 0%, #0084FF 100%)",
                      color: "#FFFFFF",
                      padding: "5px 14px",
                      borderRadius: 20,
                      fontWeight: 800,
                      fontSize: "0.82rem",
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
                    <div style={{ fontSize: "0.72rem", color: "#92400E", fontWeight: 700, marginTop: 1 }}>
                      Base: ₹{sanctionBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST (18%): ₹{sanctionGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.70rem", color: "#B45309", fontWeight: 800 }}>
                      {sanctionHits.toLocaleString()} Checks Done
                    </div>
                  </div>
                </div>

                {/* Table */}
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem", minWidth: 640 }}>
                    <thead>
                      <tr style={{ background: "#FEF3C7", borderTop: "1px solid #FDE68A", borderBottom: "1px solid #FDE68A" }}>
                        <th style={{ width: 35, padding: "10px 10px", textAlign: "center", fontWeight: 800, color: "#B45309", fontSize: "0.78rem" }}>
                          #
                        </th>
                        <th style={{ padding: "10px 12px", textAlign: "left", fontWeight: 800, color: "#B45309", fontSize: "0.78rem" }}>
                          API Service
                        </th>
                        <th style={{ width: 75, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#B45309", fontSize: "0.78rem" }}>
                          Base Rate
                        </th>
                        <th style={{ width: 75, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#B45309", fontSize: "0.78rem" }}>
                          + 18% GST
                        </th>
                        <th style={{ width: 80, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#B45309", fontSize: "0.78rem" }}>
                          Total Rate
                        </th>
                        <th style={{ width: 70, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#B45309", fontSize: "0.78rem" }}>
                          Checks
                        </th>
                        <th style={{ width: 85, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#B45309", fontSize: "0.78rem" }}>
                          Base Spent
                        </th>
                        <th style={{ width: 75, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#B45309", fontSize: "0.78rem" }}>
                          GST (₹)
                        </th>
                        <th style={{ width: 95, padding: "10px 14px", textAlign: "right", fontWeight: 800, color: "#B45309", fontSize: "0.78rem" }}>
                          Total Spent (₹)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {pipelineSanction.map((item) => {
                        const m = getPipelineLiveMetrics(item);
                        return (
                          <tr key={item.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                            <td style={{ padding: "10px 10px", textAlign: "center", fontWeight: 800, color: "#0F172A", fontSize: "0.82rem" }}>
                              {item.id}
                            </td>
                            <td style={{ padding: "10px 12px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 24, height: 24, flexShrink: 0 }}>
                                  {renderPipelineIcon(item.iconKey)}
                                </span>
                                <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.84rem" }}>
                                  {item.name}
                                </span>
                              </div>
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#475569", fontSize: "0.82rem" }}>
                              ₹{m.baseRate.toFixed(2)}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#64748B", fontSize: "0.80rem" }}>
                              +₹{m.gstRate.toFixed(2)}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#0F172A", fontSize: "0.84rem" }}>
                              ₹{m.totalRate.toFixed(2)}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 800, color: m.checksDone > 0 ? "#D97706" : "#94A3B8", fontSize: "0.82rem" }}>
                              {m.checksDone.toLocaleString()}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#475569", fontSize: "0.82rem" }}>
                              ₹{m.baseSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#64748B", fontSize: "0.80rem" }}>
                              ₹{m.gstSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: "10px 14px", textAlign: "right", fontWeight: 900, color: m.totalSpent > 0 ? "#D97706" : "#64748B", fontSize: "0.88rem" }}>
                              ₹{m.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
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
                  <div style={{ fontSize: "0.75rem", color: "#92400E", fontWeight: 700, marginTop: 2 }}>
                    Base: <strong>₹{sanctionBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> &nbsp;+&nbsp; GST (18%): <strong>₹{sanctionGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> &nbsp;=&nbsp; Total: <strong>₹{sanctionCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> ({sanctionHits.toLocaleString()} Checks)
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#92400E" }}>
                    Catalog Rate:
                  </span>
                  <span
                    style={{
                      background: "#D97706",
                      color: "#FFFFFF",
                      padding: "5px 14px",
                      borderRadius: 20,
                      fontWeight: 800,
                      fontSize: "0.82rem",
                      boxShadow: "0 2px 6px rgba(217, 119, 6, 0.3)",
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
                    <div style={{ fontSize: "0.72rem", color: "#6D28D9", fontWeight: 700, marginTop: 1 }}>
                      Base: ₹{creditBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + GST (18%): ₹{creditGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                    <div style={{ fontSize: "0.70rem", color: "#6D28D9", fontWeight: 800 }}>
                      {creditHits.toLocaleString()} Checks Done
                    </div>
                  </div>
                </div>

                {/* Table */}
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem", minWidth: 640 }}>
                    <thead>
                      <tr style={{ background: "#F5F3FF", borderTop: "1px solid #DDD6FE", borderBottom: "1px solid #DDD6FE" }}>
                        <th style={{ width: 35, padding: "10px 10px", textAlign: "center", fontWeight: 800, color: "#6D28D9", fontSize: "0.78rem" }}>
                          #
                        </th>
                        <th style={{ padding: "10px 12px", textAlign: "left", fontWeight: 800, color: "#6D28D9", fontSize: "0.78rem" }}>
                          API Service
                        </th>
                        <th style={{ width: 75, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#6D28D9", fontSize: "0.78rem" }}>
                          Base Rate
                        </th>
                        <th style={{ width: 75, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#6D28D9", fontSize: "0.78rem" }}>
                          + 18% GST
                        </th>
                        <th style={{ width: 80, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#6D28D9", fontSize: "0.78rem" }}>
                          Total Rate
                        </th>
                        <th style={{ width: 70, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#6D28D9", fontSize: "0.78rem" }}>
                          Checks
                        </th>
                        <th style={{ width: 85, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#6D28D9", fontSize: "0.78rem" }}>
                          Base Spent
                        </th>
                        <th style={{ width: 75, padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#6D28D9", fontSize: "0.78rem" }}>
                          GST (₹)
                        </th>
                        <th style={{ width: 95, padding: "10px 14px", textAlign: "right", fontWeight: 800, color: "#6D28D9", fontSize: "0.78rem" }}>
                          Total Spent (₹)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {pipelineCredit.map((item) => {
                        const m = getPipelineLiveMetrics(item);
                        return (
                          <tr key={item.id} style={{ borderBottom: "1px solid #F1F5F9" }}>
                            <td style={{ padding: "10px 10px", textAlign: "center", fontWeight: 800, color: "#0F172A", fontSize: "0.82rem" }}>
                              {item.id}
                            </td>
                            <td style={{ padding: "10px 12px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 24, height: 24, flexShrink: 0 }}>
                                  {renderPipelineIcon(item.iconKey)}
                                </span>
                                <span style={{ fontWeight: 800, color: "#0F172A", fontSize: "0.84rem" }}>
                                  {item.name}
                                </span>
                              </div>
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#475569", fontSize: "0.82rem" }}>
                              ₹{m.baseRate.toFixed(2)}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#64748B", fontSize: "0.80rem" }}>
                              +₹{m.gstRate.toFixed(2)}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 800, color: "#0F172A", fontSize: "0.84rem" }}>
                              ₹{m.totalRate.toFixed(2)}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 800, color: m.checksDone > 0 ? "#7C3AED" : "#94A3B8", fontSize: "0.82rem" }}>
                              {m.checksDone.toLocaleString()}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#475569", fontSize: "0.82rem" }}>
                              ₹{m.baseSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: 700, color: "#64748B", fontSize: "0.80rem" }}>
                              ₹{m.gstSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: "10px 14px", textAlign: "right", fontWeight: 900, color: m.totalSpent > 0 ? "#7C3AED" : "#64748B", fontSize: "0.88rem" }}>
                              ₹{m.totalSpent.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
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
                  <div style={{ fontSize: "0.75rem", color: "#5B21B6", fontWeight: 700, marginTop: 2 }}>
                    Base: <strong>₹{creditBase.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> &nbsp;+&nbsp; GST (18%): <strong>₹{creditGst.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> &nbsp;=&nbsp; Total: <strong>₹{creditCost.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> ({creditHits.toLocaleString()} Checks)
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#5B21B6" }}>
                    Catalog Rate:
                  </span>
                  <span
                    style={{
                      background: "linear-gradient(90deg, #7C3AED 0%, #6D28D9 100%)",
                      color: "#FFFFFF",
                      padding: "5px 14px",
                      borderRadius: 20,
                      fontWeight: 800,
                      fontSize: "0.82rem",
                      boxShadow: "0 2px 6px rgba(124, 58, 237, 0.3)",
                    }}
                  >
                    Base ₹25.00 + 18% GST (₹4.50) = ₹29.50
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
console.log('ApiLogsPage.tsx successfully updated with Rejected Accounts and Base + GST + Total columns!');
