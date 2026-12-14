import React, { useState, useEffect } from "react";
import { usePWA } from "../../hooks/usePWA";

interface PwaMobileSimulatorProps {
  isOpen: boolean;
  onClose: () => void;
  onToggleExpand?: () => void;
  isExpanded?: boolean;
}

export function PwaMobileSimulator({
  isOpen,
  onClose,
  onToggleExpand,
  isExpanded = false,
}: PwaMobileSimulatorProps) {
  const { isInstallable, isInstalled, isOnline, installApp, cacheInfo } = usePWA();
  
  // Mobile Simulator State
  const [activeTab, setActiveTab] = useState<"home" | "loans" | "calc" | "teams" | "pwa">("home");
  const [deviceModel, setDeviceModel] = useState<"iphone" | "samsung" | "frameless">("iphone");
  const [isSimulatedOffline, setIsSimulatedOffline] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [notificationCount, setNotificationCount] = useState(3);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  // Time for mobile status bar
  const [mobileTime, setMobileTime] = useState("09:41");
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setMobileTime(now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }));
    };
    updateTime();
    const interval = setInterval(updateTime, 10000);
    return () => clearInterval(interval);
  }, []);

  // Quick Loan Calculator State
  const [calcAmount, setCalcAmount] = useState(25000);
  const [calcDays, setCalcDays] = useState(30);
  const [calcRate, setCalcRate] = useState(0.15); // 0.15% per day

  const totalInterest = Math.round(calcAmount * (calcRate / 100) * calcDays);
  const processingFee = Math.round(calcAmount * 0.035);
  const gstOnFee = Math.round(processingFee * 0.18);
  const netDisbursal = calcAmount - processingFee - gstOnFee;
  const totalRepayment = calcAmount + totalInterest;

  // Mock pending loans for quick approval
  const [pendingLoans, setPendingLoans] = useState([
    { id: "FL-LN-9041", name: "Vikramaditya Sharma", amount: 45000, days: 30, cibil: 768, risk: "LOW", status: "PENDING" },
    { id: "FL-LN-9042", name: "Pooja Deshmukh", amount: 20000, days: 15, cibil: 712, risk: "MED", status: "PENDING" },
    { id: "FL-LN-9043", name: "Rajeshwar Verma", amount: 60000, days: 45, cibil: 795, risk: "LOW", status: "PENDING" },
    { id: "FL-LN-9044", name: "Ananya Iyer", amount: 15000, days: 14, cibil: 640, risk: "HIGH", status: "PENDING" },
  ]);

  // Borrower Lookup state
  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupResult, setLookupResult] = useState<any | null>(null);

  const handleAction = (msg: string) => {
    setActionFeedback(msg);
    setTimeout(() => setActionFeedback(null), 3000);
  };

  const handleApproveLoan = (id: string, name: string) => {
    setPendingLoans(prev => prev.filter(l => l.id !== id));
    handleAction(`✅ Loan ${id} for ${name} Approved! Disbursal Awaiting.`);
  };

  const handleRejectLoan = (id: string, name: string) => {
    setPendingLoans(prev => prev.filter(l => l.id !== id));
    handleAction(`❌ Loan ${id} for ${name} Rejected.`);
  };

  const handleLookup = () => {
    if (!lookupQuery.trim()) return;
    setLookupResult({
      name: "Suresh Kumar",
      pan: lookupQuery.toUpperCase(),
      cibil: 742,
      activeLoans: 1,
      totalBorrowing: "₹35,000",
      repaymentScore: "98% On-time",
      kycVerified: true,
      dsaAgent: "Aakash Financial (DSA-019)",
    });
  };

  if (!isOpen) return null;

  const currentUrl = typeof window !== "undefined" ? window.location.href : "http://localhost:8443";

  return (
    <div
      style={{
        width: isExpanded ? 480 : 410,
        height: "100%",
        background: "linear-gradient(180deg, #070D18 0%, #0B1528 50%, #060B14 100%)",
        borderLeft: "1px solid rgba(255, 255, 255, 0.1)",
        display: "flex",
        flexDirection: "column",
        position: "relative",
        boxShadow: "-8px 0 32px rgba(0, 0, 0, 0.35)",
        flexShrink: 0,
        zIndex: 90,
        transition: "width 0.24s cubic-bezier(0.16, 1, 0.3, 1)",
      }}
    >
      {/* ── Top Simulator Controls Header ── */}
      <div
        style={{
          padding: "10px 14px",
          background: "rgba(0, 0, 0, 0.4)",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div
            style={{
              width: 24,
              height: 24,
              borderRadius: 6,
              background: "linear-gradient(135deg, #0d9488 0%, #0f766e 60%, #042f2e 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#fff",
              fontSize: "0.75rem",
              fontWeight: 900,
              boxShadow: "0 0 10px rgba(0, 67, 192,0.6)",
            }}
          >
            📱
          </div>
          <div>
            <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "#FFFFFF", display: "flex", alignItems: "center", gap: 6 }}>
              PWA Companion
              <span
                style={{
                  fontSize: "0.58rem",
                  padding: "1px 5px",
                  borderRadius: 4,
                  fontWeight: 700,
                  background: isSimulatedOffline || !isOnline ? "#EF4444" : "#10B981",
                  color: "#FFFFFF",
                }}
              >
                {isSimulatedOffline || !isOnline ? "OFFLINE" : "LIVE PWA"}
              </span>
            </div>
          </div>
        </div>

        {/* Action Controls (QR Code, Device Switcher, Expand, Close) */}
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {/* QR Code trigger */}
          <button
            onClick={() => setShowQrModal(true)}
            title="Scan QR Code to open on physical phone"
            style={{
              background: "rgba(255, 255, 255, 0.08)",
              border: "1px solid rgba(255, 255, 255, 0.12)",
              color: "#94A3B8",
              borderRadius: 6,
              padding: "4px 8px",
              fontSize: "0.7rem",
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 4,
              transition: "all 0.15s ease",
            }}
            onMouseEnter={e => { e.currentTarget.style.color = "#FFFFFF"; e.currentTarget.style.background = "rgba(255, 255, 255, 0.16)"; }}
            onMouseLeave={e => { e.currentTarget.style.color = "#94A3B8"; e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)"; }}
          >
            <span>📷</span> QR
          </button>

          {/* Device Model Switcher */}
          <button
            onClick={() => {
              if (deviceModel === "iphone") setDeviceModel("samsung");
              else if (deviceModel === "samsung") setDeviceModel("frameless");
              else setDeviceModel("iphone");
            }}
            title="Switch Smartphone Chassis"
            style={{
              background: "rgba(255, 255, 255, 0.08)",
              border: "1px solid rgba(255, 255, 255, 0.12)",
              color: "#94A3B8",
              borderRadius: 6,
              padding: "4px 7px",
              fontSize: "0.68rem",
              fontWeight: 600,
              cursor: "pointer",
              textTransform: "uppercase",
            }}
          >
            {deviceModel === "iphone" ? " iOS" : deviceModel === "samsung" ? "🤖 Galaxy" : "🔲 Clean"}
          </button>

          {/* Expand Toggle */}
          {onToggleExpand && (
            <button
              onClick={onToggleExpand}
              title={isExpanded ? "Collapse width" : "Expand width"}
              style={{
                background: "transparent",
                border: "none",
                color: "#94A3B8",
                padding: 4,
                cursor: "pointer",
                fontSize: "0.8rem",
              }}
            >
              {isExpanded ? "⇥" : "⇤"}
            </button>
          )}

          {/* Close Panel */}
          <button
            onClick={onClose}
            title="Close PWA Simulator"
            style={{
              background: "transparent",
              border: "none",
              color: "#94A3B8",
              padding: "4px 6px",
              cursor: "pointer",
              fontSize: "0.85rem",
              fontWeight: 700,
            }}
            onMouseEnter={e => e.currentTarget.style.color = "#EF4444"}
            onMouseLeave={e => e.currentTarget.style.color = "#94A3B8"}
          >
            ✕
          </button>
        </div>
      </div>

      {/* ── Action Notification Toast inside simulator ── */}
      {actionFeedback && (
        <div
          style={{
            position: "absolute",
            top: 50,
            left: 14,
            right: 14,
            background: "#1E293B",
            border: "1px solid #8B5CF6",
            color: "#FFFFFF",
            padding: "8px 12px",
            borderRadius: 8,
            fontSize: "0.72rem",
            fontWeight: 600,
            zIndex: 150,
            boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
            animation: "fadeIn 0.2s ease-out",
          }}
        >
          {actionFeedback}
        </div>
      )}

      {/* ── Smartphone Chassis Container ── */}
      <div
        style={{
          flex: 1,
          padding: deviceModel === "frameless" ? "6px" : "12px 14px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 380,
            height: "100%",
            maxHeight: 740,
            background: "#090E17",
            borderRadius: deviceModel === "frameless" ? 14 : deviceModel === "iphone" ? 44 : 32,
            border: deviceModel === "frameless" ? "1px solid #334155" : deviceModel === "iphone" ? "6px solid #222B38" : "5px solid #1E293B",
            boxShadow: "0 20px 50px rgba(0, 0, 0, 0.8), inset 0 0 0 1.5px rgba(255, 255, 255, 0.12)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            position: "relative",
          }}
        >
          {/* ── Smartphone Status Bar & Dynamic Island (iOS Style) ── */}
          <div
            style={{
              height: deviceModel === "iphone" ? 38 : 28,
              background: "#090E17",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0 18px",
              color: "#FFFFFF",
              fontSize: "0.7rem",
              fontWeight: 700,
              flexShrink: 0,
              position: "relative",
              zIndex: 10,
            }}
          >
            <span>{mobileTime}</span>

            {/* Dynamic Island Pill */}
            {deviceModel === "iphone" && (
              <div
                style={{
                  width: 96,
                  height: 20,
                  background: "#000000",
                  borderRadius: 20,
                  position: "absolute",
                  left: "50%",
                  top: 6,
                  transform: "translateX(-50%)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "0 7px",
                  border: "1px solid rgba(255, 255, 255, 0.08)",
                }}
              >
                <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#10B981" }} />
                <span style={{ fontSize: "0.55rem", color: "#A855F7", fontWeight: 800 }}>Friendly Salary</span>
                <span style={{ width: 5, height: 5, borderRadius: "50%", background: "#38BDF8" }} />
              </div>
            )}

            <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "0.68rem" }}>
              <span>5G</span>
              <span>📶</span>
              <span>🔋 100%</span>
            </div>
          </div>

          {/* ── Mobile App Top Brand Bar ── */}
          <div
            style={{
              padding: "8px 14px",
              background: "linear-gradient(180deg, #0D1626 0%, #0A111E 100%)",
              borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexShrink: 0,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 7,
                  background: "linear-gradient(135deg, #0d9488 0%, #0f766e 60%, #042f2e 100%)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#FFFFFF",
                  fontWeight: 900,
                  fontSize: "0.85rem",
                  boxShadow: "0 2px 8px rgba(0, 67, 192,0.5)",
                }}
              >
                FL
              </div>
              <div>
                <div style={{ fontSize: "0.8125rem", fontWeight: 800, color: "#FFFFFF", letterSpacing: "-0.01em" }}>
                  Friendly Salary <span style={{ fontSize: "0.55rem", color: "#38BDF8", fontWeight: 800, background: "rgba(56, 189, 248, 0.15)", padding: "1px 4px", borderRadius: 3 }}>PWA</span>
                </div>
                <div style={{ fontSize: "0.58rem", color: "#94A3B8" }}>
                  Operations & Field Mobile
                </div>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {/* Install PWA Prompt Button */}
              {isInstallable && (
                <button
                  onClick={installApp}
                  title="Install Friendly Salary to Phone/Desktop"
                  style={{
                    background: "linear-gradient(135deg, #0d9488 0%, #153EAE 100%)",
                    border: "none",
                    color: "#FFFFFF",
                    fontSize: "0.625rem",
                    fontWeight: 700,
                    padding: "3px 8px",
                    borderRadius: 6,
                    cursor: "pointer",
                    boxShadow: "0 2px 6px rgba(0, 67, 192,0.4)",
                  }}
                >
                  📥 Install
                </button>
              )}

              {/* Notification Bell */}
              <div style={{ position: "relative" }}>
                <button
                  onClick={() => setNotificationCount(0)}
                  style={{
                    background: "rgba(255, 255, 255, 0.08)",
                    border: "none",
                    color: "#FFFFFF",
                    width: 26,
                    height: 26,
                    borderRadius: 6,
                    cursor: "pointer",
                    fontSize: "0.75rem",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  🔔
                </button>
                {notificationCount > 0 && (
                  <span
                    style={{
                      position: "absolute",
                      top: -3,
                      right: -3,
                      width: 13,
                      height: 13,
                      background: "#EF4444",
                      color: "#fff",
                      fontSize: "0.55rem",
                      fontWeight: 800,
                      borderRadius: "50%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {notificationCount}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* ── Scrollable Mobile Content Area ── */}
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: "12px",
              background: "#080D17",
              color: "#F1F5F9",
            }}
            className="no-scrollbar"
          >
            {/* ──── TAB 1: HOME / OVERVIEW ──── */}
            {activeTab === "home" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {/* Real-time KPI Glance */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  <div
                    style={{
                      background: "linear-gradient(135deg, rgba(0, 67, 192, 0.15) 0%, rgba(15, 23, 42, 0.6) 100%)",
                      border: "1px solid rgba(139, 92, 246, 0.25)",
                      borderRadius: 10,
                      padding: "10px",
                    }}
                  >
                    <div style={{ fontSize: "0.625rem", color: "#94A3B8", fontWeight: 600 }}>TODAY DISBURSED</div>
                    <div style={{ fontSize: "1.05rem", fontWeight: 800, color: "#FFFFFF", marginTop: 2 }}>₹14.85 L</div>
                    <div style={{ fontSize: "0.6rem", color: "#10B981", fontWeight: 700, marginTop: 2 }}>▲ +18.4% vs yday</div>
                  </div>

                  <div
                    style={{
                      background: "linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(15, 23, 42, 0.6) 100%)",
                      border: "1px solid rgba(16, 185, 129, 0.25)",
                      borderRadius: 10,
                      padding: "10px",
                    }}
                  >
                    <div style={{ fontSize: "0.625rem", color: "#94A3B8", fontWeight: 600 }}>COLLECTION RATE</div>
                    <div style={{ fontSize: "1.05rem", fontWeight: 800, color: "#FFFFFF", marginTop: 2 }}>94.6%</div>
                    <div style={{ fontSize: "0.6rem", color: "#38BDF8", fontWeight: 700, marginTop: 2 }}>₹9.40 L collected</div>
                  </div>

                  <div
                    style={{
                      background: "linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(15, 23, 42, 0.6) 100%)",
                      border: "1px solid rgba(245, 158, 11, 0.25)",
                      borderRadius: 10,
                      padding: "10px",
                    }}
                  >
                    <div style={{ fontSize: "0.625rem", color: "#94A3B8", fontWeight: 600 }}>PENDING APPS</div>
                    <div style={{ fontSize: "1.05rem", fontWeight: 800, color: "#FBBF24", marginTop: 2 }}>{pendingLoans.length} Leads</div>
                    <div style={{ fontSize: "0.6rem", color: "#FCD34D", fontWeight: 600, marginTop: 2 }}>Fast action needed</div>
                  </div>

                  <div
                    style={{
                      background: "linear-gradient(135deg, rgba(239, 68, 68, 0.12) 0%, rgba(15, 23, 42, 0.6) 100%)",
                      border: "1px solid rgba(239, 68, 68, 0.25)",
                      borderRadius: 10,
                      padding: "10px",
                    }}
                  >
                    <div style={{ fontSize: "0.625rem", color: "#94A3B8", fontWeight: 600 }}>NPA / OVERDUE</div>
                    <div style={{ fontSize: "1.05rem", fontWeight: 800, color: "#F87171", marginTop: 2 }}>2.1%</div>
                    <div style={{ fontSize: "0.6rem", color: "#FCA5A5", fontWeight: 600, marginTop: 2 }}>Strict FCU active</div>
                  </div>
                </div>

                {/* Mobile Quick Action Buttons Grid */}
                <div
                  style={{
                    background: "rgba(15, 23, 42, 0.7)",
                    borderRadius: 12,
                    border: "1px solid rgba(255, 255, 255, 0.08)",
                    padding: "10px",
                  }}
                >
                  <div style={{ fontSize: "0.68rem", fontWeight: 700, color: "#94A3B8", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>
                    Mobile Quick Operations
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
                    <button
                      onClick={() => setActiveTab("loans")}
                      style={{
                        background: "rgba(255, 255, 255, 0.04)",
                        border: "1px solid rgba(255, 255, 255, 0.08)",
                        borderRadius: 8,
                        padding: "8px 4px",
                        color: "#FFFFFF",
                        cursor: "pointer",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <span style={{ fontSize: "1.1rem" }}>📋</span>
                      <span style={{ fontSize: "0.58rem", fontWeight: 600 }}>Approve</span>
                    </button>

                    <button
                      onClick={() => setActiveTab("calc")}
                      style={{
                        background: "rgba(255, 255, 255, 0.04)",
                        border: "1px solid rgba(255, 255, 255, 0.08)",
                        borderRadius: 8,
                        padding: "8px 4px",
                        color: "#FFFFFF",
                        cursor: "pointer",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <span style={{ fontSize: "1.1rem" }}>⚡</span>
                      <span style={{ fontSize: "0.58rem", fontWeight: 600 }}>EMI Calc</span>
                    </button>

                    <button
                      onClick={() => setActiveTab("teams")}
                      style={{
                        background: "rgba(255, 255, 255, 0.04)",
                        border: "1px solid rgba(255, 255, 255, 0.08)",
                        borderRadius: 8,
                        padding: "8px 4px",
                        color: "#FFFFFF",
                        cursor: "pointer",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <span style={{ fontSize: "1.1rem" }}>📍</span>
                      <span style={{ fontSize: "0.58rem", fontWeight: 600 }}>Field Desk</span>
                    </button>

                    <button
                      onClick={() => setShowQrModal(true)}
                      style={{
                        background: "rgba(255, 255, 255, 0.04)",
                        border: "1px solid rgba(255, 255, 255, 0.08)",
                        borderRadius: 8,
                        padding: "8px 4px",
                        color: "#FFFFFF",
                        cursor: "pointer",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <span style={{ fontSize: "1.1rem" }}>📲</span>
                      <span style={{ fontSize: "0.58rem", fontWeight: 600 }}>Phone App</span>
                    </button>
                  </div>
                </div>

                {/* Priority Approvals Feed */}
                <div
                  style={{
                    background: "rgba(15, 23, 42, 0.7)",
                    borderRadius: 12,
                    border: "1px solid rgba(255, 255, 255, 0.08)",
                    padding: "10px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <span style={{ fontSize: "0.68rem", fontWeight: 700, color: "#94A3B8", textTransform: "uppercase" }}>
                      High Priority Awaiting
                    </span>
                    <button
                      onClick={() => setActiveTab("loans")}
                      style={{ background: "none", border: "none", color: "#A855F7", fontSize: "0.625rem", cursor: "pointer", fontWeight: 700 }}
                    >
                      View All ({pendingLoans.length}) →
                    </button>
                  </div>

                  {pendingLoans.slice(0, 2).map(loan => (
                    <div
                      key={loan.id}
                      style={{
                        background: "rgba(255, 255, 255, 0.03)",
                        border: "1px solid rgba(255, 255, 255, 0.06)",
                        borderRadius: 8,
                        padding: "8px 10px",
                        marginBottom: 6,
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <div>
                        <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#FFFFFF" }}>{loan.name}</div>
                        <div style={{ fontSize: "0.625rem", color: "#94A3B8", marginTop: 1 }}>
                          {loan.id} · <span style={{ color: "#38BDF8", fontWeight: 700 }}>₹{loan.amount.toLocaleString()}</span> · {loan.days}d
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 4 }}>
                        <button
                          onClick={() => handleApproveLoan(loan.id, loan.name)}
                          style={{
                            background: "#059669",
                            border: "none",
                            color: "#fff",
                            padding: "4px 8px",
                            borderRadius: 5,
                            fontSize: "0.625rem",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          ✓ OK
                        </button>
                        <button
                          onClick={() => handleRejectLoan(loan.id, loan.name)}
                          style={{
                            background: "#DC2626",
                            border: "none",
                            color: "#fff",
                            padding: "4px 7px",
                            borderRadius: 5,
                            fontSize: "0.625rem",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ──── TAB 2: LOAN APPROVALS DESK ──── */}
            {activeTab === "loans" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "#FFFFFF" }}>
                    Loan Review Awaiting ({pendingLoans.length})
                  </div>
                  <span style={{ fontSize: "0.625rem", color: "#10B981", fontWeight: 700 }}>
                    ⚡ Instant Decisioning
                  </span>
                </div>

                {pendingLoans.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "30px 10px", color: "#94A3B8" }}>
                    <div style={{ fontSize: "2rem", marginBottom: 6 }}>🎉</div>
                    <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "#FFFFFF" }}>Awaiting Clear!</div>
                    <div style={{ fontSize: "0.68rem", marginTop: 2 }}>All pending applications have been processed.</div>
                    <button
                      onClick={() => setPendingLoans([
                        { id: "FL-LN-9045", name: "Kavita Rao", amount: 35000, days: 30, cibil: 755, risk: "LOW", status: "PENDING" },
                        { id: "FL-LN-9046", name: "Manoj Tiwari", amount: 50000, days: 45, cibil: 720, risk: "MED", status: "PENDING" },
                      ])}
                      style={{
                        marginTop: 12,
                        background: "#0d9488",
                        border: "none",
                        color: "#fff",
                        padding: "6px 14px",
                        borderRadius: 6,
                        fontSize: "0.7rem",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      Reload Demo Leads
                    </button>
                  </div>
                ) : (
                  pendingLoans.map(loan => (
                    <div
                      key={loan.id}
                      style={{
                        background: "linear-gradient(135deg, rgba(30, 41, 59, 0.6) 0%, rgba(15, 23, 42, 0.8) 100%)",
                        border: "1px solid rgba(255, 255, 255, 0.1)",
                        borderRadius: 12,
                        padding: "12px",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                        <div>
                          <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "#FFFFFF" }}>{loan.name}</div>
                          <div style={{ fontSize: "0.65rem", color: "#94A3B8", marginTop: 2 }}>App ID: {loan.id}</div>
                        </div>
                        <span
                          style={{
                            fontSize: "0.6rem",
                            fontWeight: 800,
                            padding: "2px 6px",
                            borderRadius: 4,
                            background: loan.risk === "LOW" ? "rgba(16, 185, 129, 0.2)" : loan.risk === "MED" ? "rgba(245, 158, 11, 0.2)" : "rgba(239, 68, 68, 0.2)",
                            color: loan.risk === "LOW" ? "#34D399" : loan.risk === "MED" ? "#FBBF24" : "#F87171",
                            border: `1px solid ${loan.risk === "LOW" ? "#059669" : loan.risk === "MED" ? "#D97706" : "#DC2626"}`,
                          }}
                        >
                          {loan.risk} RISK · CIBIL {loan.cibil}
                        </span>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, margin: "10px 0", padding: "8px", background: "rgba(0,0,0,0.25)", borderRadius: 6 }}>
                        <div>
                          <span style={{ fontSize: "0.58rem", color: "#64748B" }}>REQUESTED:</span>
                          <div style={{ fontSize: "0.85rem", fontWeight: 800, color: "#38BDF8" }}>₹{loan.amount.toLocaleString()}</div>
                        </div>
                        <div>
                          <span style={{ fontSize: "0.58rem", color: "#64748B" }}>TENOR / DURATION:</span>
                          <div style={{ fontSize: "0.85rem", fontWeight: 800, color: "#FFFFFF" }}>{loan.days} Days Payday</div>
                        </div>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
                        <button
                          onClick={() => handleApproveLoan(loan.id, loan.name)}
                          style={{
                            background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                            border: "none",
                            color: "#FFFFFF",
                            padding: "6px 0",
                            borderRadius: 6,
                            fontSize: "0.68rem",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          ✓ Approve
                        </button>
                        <button
                          onClick={() => handleAction(`🔍 Loan ${loan.id} sent to FCU Desk for physical verification.`)}
                          style={{
                            background: "rgba(255, 255, 255, 0.08)",
                            border: "1px solid rgba(255, 255, 255, 0.15)",
                            color: "#E2E8F0",
                            padding: "6px 0",
                            borderRadius: 6,
                            fontSize: "0.68rem",
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                        >
                          🔍 FCU Check
                        </button>
                        <button
                          onClick={() => handleRejectLoan(loan.id, loan.name)}
                          style={{
                            background: "linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)",
                            border: "none",
                            color: "#FFFFFF",
                            padding: "6px 0",
                            borderRadius: 6,
                            fontSize: "0.68rem",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          ✕ Reject
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* ──── TAB 3: QUICK TOOLS & EMI CALCULATOR ──── */}
            {activeTab === "calc" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "#FFFFFF" }}>
                  Instant Payday Loan & Fee Calculator
                </div>

                <div
                  style={{
                    background: "rgba(15, 23, 42, 0.8)",
                    border: "1px solid rgba(255, 255, 255, 0.08)",
                    borderRadius: 12,
                    padding: "12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  {/* Principal Slider */}
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.68rem", fontWeight: 700 }}>
                      <span style={{ color: "#94A3B8" }}>Principal Amount</span>
                      <span style={{ color: "#38BDF8" }}>₹{calcAmount.toLocaleString()}</span>
                    </div>
                    <input
                      type="range"
                      min="5000"
                      max="150000"
                      step="5000"
                      value={calcAmount}
                      onChange={e => setCalcAmount(Number(e.target.value))}
                      style={{ width: "100%", marginTop: 4, accentColor: "#0d9488" }}
                    />
                  </div>

                  {/* Tenor Slider */}
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.68rem", fontWeight: 700 }}>
                      <span style={{ color: "#94A3B8" }}>Tenor (Days)</span>
                      <span style={{ color: "#FBBF24" }}>{calcDays} Days</span>
                    </div>
                    <input
                      type="range"
                      min="7"
                      max="90"
                      step="1"
                      value={calcDays}
                      onChange={e => setCalcDays(Number(e.target.value))}
                      style={{ width: "100%", marginTop: 4, accentColor: "#F59E0B" }}
                    />
                  </div>

                  {/* Daily Rate Slider */}
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.68rem", fontWeight: 700 }}>
                      <span style={{ color: "#94A3B8" }}>Daily Rate (%)</span>
                      <span style={{ color: "#34D399" }}>{calcRate}% / day</span>
                    </div>
                    <input
                      type="range"
                      min="0.05"
                      max="0.5"
                      step="0.01"
                      value={calcRate}
                      onChange={e => setCalcRate(Number(e.target.value))}
                      style={{ width: "100%", marginTop: 4, accentColor: "#10B981" }}
                    />
                  </div>

                  {/* Calculation Breakdown Matrix */}
                  <div style={{ background: "rgba(0, 0, 0, 0.4)", borderRadius: 8, padding: "10px", marginTop: 4 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.65rem", padding: "2px 0" }}>
                      <span style={{ color: "#94A3B8" }}>Processing Fee (3.5% + GST):</span>
                      <span style={{ color: "#FFFFFF", fontWeight: 700 }}>₹{(processingFee + gstOnFee).toLocaleString()}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.65rem", padding: "2px 0" }}>
                      <span style={{ color: "#94A3B8" }}>Net Disbursed to Borrower:</span>
                      <span style={{ color: "#38BDF8", fontWeight: 800 }}>₹{netDisbursal.toLocaleString()}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.65rem", padding: "2px 0" }}>
                      <span style={{ color: "#94A3B8" }}>Accrued Payday Interest:</span>
                      <span style={{ color: "#FBBF24", fontWeight: 700 }}>₹{totalInterest.toLocaleString()}</span>
                    </div>
                    <div style={{ borderTop: "1px solid rgba(255, 255, 255, 0.1)", margin: "6px 0" }} />
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", fontWeight: 800 }}>
                      <span style={{ color: "#FFFFFF" }}>Total Repayment Due:</span>
                      <span style={{ color: "#10B981" }}>₹{totalRepayment.toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                {/* Instant Borrower PAN/Aadhaar Lookup */}
                <div
                  style={{
                    background: "rgba(15, 23, 42, 0.8)",
                    border: "1px solid rgba(255, 255, 255, 0.08)",
                    borderRadius: 12,
                    padding: "12px",
                  }}
                >
                  <div style={{ fontSize: "0.68rem", fontWeight: 700, color: "#94A3B8", marginBottom: 6 }}>
                    Instant Borrower Credit / PAN Lookup
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      type="text"
                      placeholder="Enter PAN or Mobile (e.g. ABCDE1234F)"
                      value={lookupQuery}
                      onChange={e => setLookupQuery(e.target.value)}
                      style={{
                        flex: 1,
                        background: "rgba(0, 0, 0, 0.4)",
                        border: "1px solid rgba(255, 255, 255, 0.15)",
                        borderRadius: 6,
                        padding: "6px 10px",
                        fontSize: "0.7rem",
                        color: "#fff",
                        outline: "none",
                      }}
                    />
                    <button
                      onClick={handleLookup}
                      style={{
                        background: "#0d9488",
                        border: "none",
                        color: "#fff",
                        padding: "6px 12px",
                        borderRadius: 6,
                        fontSize: "0.68rem",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      Search
                    </button>
                  </div>

                  {lookupResult && (
                    <div style={{ marginTop: 8, padding: "8px", background: "rgba(16, 185, 129, 0.08)", border: "1px solid #059669", borderRadius: 6 }}>
                      <div style={{ fontSize: "0.75rem", fontWeight: 800, color: "#34D399" }}>{lookupResult.name} ({lookupResult.pan})</div>
                      <div style={{ fontSize: "0.625rem", color: "#94A3B8", marginTop: 2 }}>
                        CIBIL: <strong style={{ color: "#fff" }}>{lookupResult.cibil}</strong> · Active: <strong style={{ color: "#38BDF8" }}>{lookupResult.totalBorrowing}</strong>
                      </div>
                      <div style={{ fontSize: "0.6rem", color: "#6EE7B7", marginTop: 2 }}>
                        ✓ KYC Verified · {lookupResult.repaymentScore}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ──── TAB 4: FIELD & OPERATIONAL TEAMS ──── */}
            {activeTab === "teams" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "#FFFFFF" }}>
                  Operational Team Desks
                </div>

                {[
                  { name: "Telecaller Desk", icon: "📞", active: 14, task: "76 calls pending today", color: "#8B5CF6" },
                  { name: "FCU Verification", icon: "🔍", active: 8, task: "12 fraud checks awaiting", color: "#F59E0B" },
                  { name: "Field Officers", icon: "📍", active: 22, task: "38 home visits active", color: "#10B981" },
                  { name: "Credit Underwriters", icon: "⚖️", active: 6, task: "5 high-ticket approvals", color: "#8B5CF6" },
                  { name: "DSA Partners", icon: "🤝", active: 64, task: "148 new leads sourced", color: "#EC4899" },
                  { name: "Accountant Desk", icon: "💰", active: 4, task: "₹18.4L payouts ready", color: "#06B6D4" },
                ].map(team => (
                  <div
                    key={team.name}
                    style={{
                      background: "rgba(15, 23, 42, 0.7)",
                      border: "1px solid rgba(255, 255, 255, 0.08)",
                      borderRadius: 10,
                      padding: "10px 12px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 8,
                          background: `rgba(${team.color === "#8B5CF6" ? "59,130,246" : team.color === "#10B981" ? "16,185,129" : "245,158,11"}, 0.15)`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "1rem",
                        }}
                      >
                        {team.icon}
                      </div>
                      <div>
                        <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#FFFFFF" }}>{team.name}</div>
                        <div style={{ fontSize: "0.625rem", color: "#94A3B8" }}>{team.task}</div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleAction(`⚡ Connected to ${team.name} real-time console.`)}
                      style={{
                        background: "rgba(255, 255, 255, 0.08)",
                        border: "1px solid rgba(255, 255, 255, 0.15)",
                        color: "#fff",
                        padding: "4px 8px",
                        borderRadius: 6,
                        fontSize: "0.625rem",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Connect
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* ──── TAB 5: PWA HUB & DIAGNOSTICS ──── */}
            {activeTab === "pwa" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ fontSize: "0.78rem", fontWeight: 800, color: "#FFFFFF" }}>
                  PWA Engine & Device Diagnostics
                </div>

                {/* PWA State Card */}
                <div
                  style={{
                    background: "rgba(15, 23, 42, 0.8)",
                    border: "1px solid rgba(255, 255, 255, 0.08)",
                    borderRadius: 12,
                    padding: "12px",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <span style={{ fontSize: "0.7rem", fontWeight: 700, color: "#FFFFFF" }}>Service Worker Status</span>
                    <span style={{ fontSize: "0.6rem", fontWeight: 800, color: "#34D399", background: "rgba(16, 185, 129, 0.15)", padding: "2px 6px", borderRadius: 4 }}>
                      ACTIVE & RUNNING
                    </span>
                  </div>

                  <div style={{ fontSize: "0.65rem", color: "#94A3B8", display: "flex", flexDirection: "column", gap: 4 }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>Cache Storage:</span>
                      <span style={{ color: "#FFFFFF", fontWeight: 700 }}>{cacheInfo ? `${cacheInfo.count} Assets Cached` : "Active (Offline Ready)"}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>Standalone Mode:</span>
                      <span style={{ color: isInstalled ? "#34D399" : "#FBBF24", fontWeight: 700 }}>
                        {isInstalled ? "Installed (Standalone)" : "Browser Preview"}
                      </span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>Network State:</span>
                      <span style={{ color: isOnline && !isSimulatedOffline ? "#34D399" : "#EF4444", fontWeight: 700 }}>
                        {isOnline && !isSimulatedOffline ? "Online (DB Synced)" : "Offline Mode"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Offline Simulation Toggle */}
                <div
                  style={{
                    background: "rgba(15, 23, 42, 0.8)",
                    border: "1px solid rgba(255, 255, 255, 0.08)",
                    borderRadius: 12,
                    padding: "12px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "#FFFFFF" }}>Test Offline Simulation</div>
                    <div style={{ fontSize: "0.6rem", color: "#94A3B8" }}>Simulate no-internet PWA caching</div>
                  </div>

                  <button
                    onClick={() => {
                      setIsSimulatedOffline(!isSimulatedOffline);
                      handleAction(isSimulatedOffline ? "🟢 Back Online" : "🔴 Offline mode active (Testing PWA fallback)");
                    }}
                    style={{
                      background: isSimulatedOffline ? "#EF4444" : "#0d9488",
                      border: "none",
                      color: "#FFFFFF",
                      padding: "6px 12px",
                      borderRadius: 6,
                      fontSize: "0.65rem",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {isSimulatedOffline ? "Go Online" : "Simulate Offline"}
                  </button>
                </div>

                {/* Install App Prompt Button */}
                <button
                  onClick={installApp}
                  style={{
                    background: "linear-gradient(135deg, #0d9488 0%, #0f766e 60%, #042f2e 100%)",
                    border: "1px solid rgba(255, 255, 255, 0.2)",
                    color: "#FFFFFF",
                    padding: "10px",
                    borderRadius: 10,
                    fontSize: "0.75rem",
                    fontWeight: 800,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    boxShadow: "0 4px 14px rgba(0, 67, 192, 0.4)",
                  }}
                >
                  <span>📲</span> Install Friendly Salary PWA to Device
                </button>

                {/* QR Code button */}
                <button
                  onClick={() => setShowQrModal(true)}
                  style={{
                    background: "rgba(255, 255, 255, 0.08)",
                    border: "1px solid rgba(255, 255, 255, 0.15)",
                    color: "#FFFFFF",
                    padding: "8px",
                    borderRadius: 10,
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                  }}
                >
                  <span>📷</span> Generate Mobile Pairing QR Code
                </button>
              </div>
            )}
          </div>

          {/* ── Mobile App Bottom Navigation Bar ── */}
          <div
            style={{
              height: 54,
              background: "#070C15",
              borderTop: "1px solid rgba(255, 255, 255, 0.08)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-around",
              flexShrink: 0,
              padding: "0 6px",
            }}
          >
            {[
              { id: "home", label: "Home", icon: "🏠" },
              { id: "loans", label: "Loans", icon: "📋", badge: pendingLoans.length },
              { id: "calc", label: "Calc", icon: "⚡" },
              { id: "teams", label: "Teams", icon: "👥" },
              { id: "pwa", label: "PWA Hub", icon: "📲" },
            ].map(tab => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: active ? "#38BDF8" : "#64748B",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 2,
                    cursor: "pointer",
                    padding: "4px 8px",
                    borderRadius: 8,
                    position: "relative",
                    transition: "all 0.15s ease",
                  }}
                >
                  <span style={{ fontSize: "1rem", filter: active ? "drop-shadow(0 0 6px rgba(56, 189, 248, 0.6))" : "none" }}>
                    {tab.icon}
                  </span>
                  <span style={{ fontSize: "0.58rem", fontWeight: active ? 800 : 500 }}>
                    {tab.label}
                  </span>
                  {tab.badge && tab.badge > 0 ? (
                    <span
                      style={{
                        position: "absolute",
                        top: 2,
                        right: 6,
                        width: 12,
                        height: 12,
                        borderRadius: "50%",
                        background: "#EF4444",
                        color: "#fff",
                        fontSize: "0.5rem",
                        fontWeight: 800,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* ── iOS Home Indicator Line ── */}
          {deviceModel === "iphone" && (
            <div
              style={{
                height: 16,
                background: "#070C15",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <div style={{ width: 110, height: 4, background: "rgba(255, 255, 255, 0.35)", borderRadius: 99 }} />
            </div>
          )}
        </div>
      </div>

      {/* ── QR Code Pairing Modal ── */}
      {showQrModal && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(7, 13, 24, 0.88)",
            backdropFilter: "blur(8px)",
            zIndex: 200,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <div
            style={{
              background: "#0F172A",
              border: "1px solid rgba(255, 255, 255, 0.15)",
              borderRadius: 16,
              padding: 20,
              maxWidth: 320,
              width: "100%",
              textAlign: "center",
              boxShadow: "0 20px 40px rgba(0,0,0,0.6)",
            }}
          >
            <div style={{ fontSize: "1rem", fontWeight: 800, color: "#FFFFFF", marginBottom: 4 }}>
              📱 Open on Your Phone
            </div>
            <div style={{ fontSize: "0.72rem", color: "#94A3B8", marginBottom: 14 }}>
              Scan this QR with your iPhone or Android camera to open and install the Friendly Salary PWA instantly!
            </div>

            {/* High Definition SVG QR Code Render */}
            <div
              style={{
                background: "#FFFFFF",
                padding: 12,
                borderRadius: 12,
                display: "inline-block",
                boxShadow: "0 4px 20px rgba(0,0,0,0.3)",
              }}
            >
              <svg width="180" height="180" viewBox="0 0 200 200">
                {/* QR Finder Patterns (Top-Left, Top-Right, Bottom-Left) */}
                {/* Top-Left */}
                <rect x="10" y="10" width="50" height="50" rx="6" fill="#0F172A" />
                <rect x="20" y="20" width="30" height="30" rx="3" fill="#FFFFFF" />
                <rect x="28" y="28" width="14" height="14" rx="2" fill="#0d9488" />

                {/* Top-Right */}
                <rect x="140" y="10" width="50" height="50" rx="6" fill="#0F172A" />
                <rect x="150" y="20" width="30" height="30" rx="3" fill="#FFFFFF" />
                <rect x="158" y="28" width="14" height="14" rx="2" fill="#0d9488" />

                {/* Bottom-Left */}
                <rect x="10" y="140" width="50" height="50" rx="6" fill="#0F172A" />
                <rect x="20" y="150" width="30" height="30" rx="3" fill="#FFFFFF" />
                <rect x="28" y="158" width="14" height="14" rx="2" fill="#0d9488" />

                {/* Data Matrix Dots Pattern */}
                <rect x="70" y="15" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="90" y="15" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="110" y="15" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="70" y="35" width="10" height="10" rx="2" fill="#0d9488" />
                <rect x="100" y="35" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="120" y="35" width="10" height="10" rx="2" fill="#0d9488" />

                <rect x="15" y="70" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="35" y="70" width="10" height="10" rx="2" fill="#0d9488" />
                <rect x="55" y="70" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="75" y="70" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="95" y="70" width="10" height="10" rx="2" fill="#0d9488" />
                <rect x="115" y="70" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="135" y="70" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="155" y="70" width="10" height="10" rx="2" fill="#0d9488" />
                <rect x="175" y="70" width="10" height="10" rx="2" fill="#0F172A" />

                <rect x="25" y="90" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="45" y="90" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="65" y="90" width="10" height="10" rx="2" fill="#0d9488" />
                <rect x="105" y="90" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="125" y="90" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="145" y="90" width="10" height="10" rx="2" fill="#0d9488" />
                <rect x="165" y="90" width="10" height="10" rx="2" fill="#0F172A" />

                {/* Center Brand Logo in QR */}
                <rect x="85" y="85" width="30" height="30" rx="8" fill="#0d9488" stroke="#FFFFFF" stroke-width="2" />
                <text x="100" y="105" fill="#FFFFFF" font-size="16" font-weight="900" text-anchor="middle" dominant-baseline="middle">G</text>

                <rect x="70" y="120" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="90" y="120" width="10" height="10" rx="2" fill="#0d9488" />
                <rect x="110" y="120" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="130" y="120" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="150" y="120" width="10" height="10" rx="2" fill="#0d9488" />
                <rect x="170" y="120" width="10" height="10" rx="2" fill="#0F172A" />

                <rect x="70" y="145" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="95" y="145" width="10" height="10" rx="2" fill="#0d9488" />
                <rect x="120" y="145" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="145" y="145" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="170" y="145" width="10" height="10" rx="2" fill="#0d9488" />

                <rect x="70" y="170" width="10" height="10" rx="2" fill="#0d9488" />
                <rect x="100" y="170" width="10" height="10" rx="2" fill="#0F172A" />
                <rect x="130" y="170" width="10" height="10" rx="2" fill="#0d9488" />
                <rect x="160" y="170" width="10" height="10" rx="2" fill="#0F172A" />
              </svg>
            </div>

            <div style={{ marginTop: 10, fontSize: "0.625rem", color: "#64748B", wordBreak: "break-all" }}>
              {currentUrl}
            </div>

            <button
              onClick={() => setShowQrModal(false)}
              style={{
                marginTop: 14,
                width: "100%",
                background: "linear-gradient(135deg, #0d9488 0%, #153EAE 100%)",
                border: "none",
                color: "#FFFFFF",
                padding: "8px",
                borderRadius: 8,
                fontSize: "0.75rem",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Done / Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default PwaMobileSimulator;
