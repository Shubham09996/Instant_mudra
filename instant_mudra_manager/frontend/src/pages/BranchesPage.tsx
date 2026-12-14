import { useState, useEffect } from "react";
import { KPI } from "../components/common/KPI";
import { Bdg } from "../components/common/Badge";
import branchService, { Branch } from "../services/branchService";

export function BranchesPage() {
  const [loading, setLoading] = useState(true);
  const [branch, setBranch] = useState<Branch | null>(null);
  const [allBranches, setAllBranches] = useState<Branch[]>([]);
  const [hasSpecificBranch, setHasSpecificBranch] = useState(true);
  const [activeTab, setActiveTab] = useState<"overview" | "tls" | "staff">("overview");

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await branchService.getMyBranch();
      if (res.success) {
        setHasSpecificBranch(res.hasSpecificBranch);
        if (res.branch) {
          setBranch(res.branch);
        }
        if (res.branches) {
          setAllBranches(res.branches);
        }
      }
    } catch (e) {
      console.error("Failed to load branch details:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const tls = branch?.team_leaders || [];
  const staff = branch?.staff_members || [];

  return (
    <div className="page-body" style={{ padding: "18px 24px" }}>
      {/* Branch Header Banner */}
      <div
        className="card"
        style={{
          padding: "20px 24px",
          marginBottom: 20,
          background: "linear-gradient(135deg, #042f2e 0%, #0f766e 100%)",
          color: "#FFFFFF",
          borderRadius: 12,
          boxShadow: "0 4px 16px rgba(15, 118, 110, 0.15)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: "1.75rem" }}>🏢</span>
            <h1 style={{ fontSize: "1.375rem", fontWeight: 800, margin: 0, letterSpacing: "-0.01em" }}>
              {branch?.name || "Operations Branch Desk"}
            </h1>
            {branch?.code && (
              <span
                style={{
                  fontSize: "0.75rem",
                  fontWeight: 800,
                  background: "rgba(255, 255, 255, 0.18)",
                  border: "1px solid rgba(255, 255, 255, 0.3)",
                  padding: "2px 8px",
                  borderRadius: 6,
                  letterSpacing: "0.05em"
                }}
              >
                {branch.code}
              </span>
            )}
            <span
              style={{
                fontSize: "0.7rem",
                fontWeight: 700,
                background: "#10B981",
                color: "#FFFFFF",
                padding: "2px 8px",
                borderRadius: 99,
              }}
            >
              ● {branch?.status || "ACTIVE"}
            </span>
          </div>
          <div style={{ fontSize: "0.825rem", color: "rgba(255,255,255,0.85)", marginTop: 6, display: "flex", gap: 16, flexWrap: "wrap" }}>
            <span>📍 {branch?.city || "Local Branch"}, {branch?.state || "India"}</span>
            {branch?.address && <span>🏛️ {branch.address}</span>}
            {branch?.manager_name && <span>👔 Branch Manager: <strong>{branch.manager_name}</strong></span>}
            {branch?.email && <span>✉️ {branch.email}</span>}
          </div>
        </div>

        <button
          className="btn btn-secondary btn-sm"
          onClick={loadData}
          disabled={loading}
          style={{
            background: "rgba(255,255,255,0.15)",
            border: "1px solid rgba(255,255,255,0.25)",
            color: "#FFFFFF",
            display: "flex",
            alignItems: "center",
            gap: 6
          }}
        >
          {loading ? "Refreshing..." : "↻ Refresh Branch Data"}
        </button>
      </div>

      {/* KPI Cards Row */}
      <div className="grid-5" style={{ gap: 14, marginBottom: 20 }}>
        <KPI
          label="Assigned Lead Quota"
          val={`${Number(branch?.lead_percentage || 0).toFixed(1)}%`}
          sub="Live Distribution Share"
          icon="📊"
          color="#0f766e"
          bg="#f0fdfa"
        />
        <KPI
          label="Today's Leads Received"
          val={branch?.today_leads ?? 0}
          sub={`Out of ${branch?.today_total_leads ?? 0} total leads`}
          icon="⚡"
          color="#0d9488"
          bg="#f0fdfa"
        />
        <KPI
          label="Today's Target Achieved"
          val={`${Number(branch?.today_achieved_pct || 0).toFixed(1)}%`}
          sub={Number(branch?.today_achieved_pct || 0) >= Number(branch?.lead_percentage || 0) ? "On Target" : "Distributing"}
          icon="🎯"
          color="#059669"
          bg="#f0fdf4"
        />
        <KPI
          label="Branch Team Leaders"
          val={branch?.team_leaders_count ?? tls.length}
          sub="Supervisory hierarchy"
          icon="👥"
          color="#8b5cf6"
          bg="#f5f3ff"
        />
        <KPI
          label="Total Branch Staff"
          val={branch?.staff_count ?? staff.length}
          sub="Telecallers & Field Execs"
          icon="🧑‍💼"
          color="#ea580c"
          bg="#fff7ed"
        />
      </div>

      {/* Navigation Tabs */}
      <div style={{ display: "flex", gap: 10, marginBottom: 16, borderBottom: "1px solid #E2E8F0", paddingBottom: 10 }}>
        <button
          className={`btn btn-sm ${activeTab === "overview" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setActiveTab("overview")}
          style={{ fontWeight: 700 }}
        >
          🏢 Branch Details & Metrics
        </button>
        <button
          className={`btn btn-sm ${activeTab === "tls" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setActiveTab("tls")}
          style={{ fontWeight: 700 }}
        >
          👥 Team Leaders ({tls.length})
        </button>
        <button
          className={`btn btn-sm ${activeTab === "staff" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setActiveTab("staff")}
          style={{ fontWeight: 700 }}
        >
          🧑‍💼 Branch Staff ({staff.length})
        </button>
      </div>

      {/* Tab 1: Overview */}
      {activeTab === "overview" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
          <div className="card" style={{ padding: 20 }}>
            <h3 style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0F172A", marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
              🏛️ Branch Operational Profile
            </h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: "0.825rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8 }}>
                <span style={{ color: "#64748B" }}>Branch Full Name:</span>
                <span style={{ fontWeight: 700, color: "#0F172A" }}>{branch?.name || "—"}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8 }}>
                <span style={{ color: "#64748B" }}>Branch System Code:</span>
                <span className="mono" style={{ fontWeight: 800, color: "#0f766e" }}>{branch?.code || "—"}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8 }}>
                <span style={{ color: "#64748B" }}>Assigned Region:</span>
                <span style={{ fontWeight: 600 }}>{branch?.city || "—"}, {branch?.state || "—"}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8 }}>
                <span style={{ color: "#64748B" }}>Branch Office Address:</span>
                <span style={{ fontWeight: 600, maxWidth: 280, textAlign: "right" }}>{branch?.address || "Official Branch Premises"}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8 }}>
                <span style={{ color: "#64748B" }}>Branch Official Contact:</span>
                <span style={{ fontWeight: 600 }}>{branch?.phone || "+91 11 4567 8900"}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", paddingBottom: 4 }}>
                <span style={{ color: "#64748B" }}>Lead Auto-Distribution:</span>
                <span style={{ fontWeight: 700, color: branch?.auto_distribution_enabled ? "#059669" : "#DC2626" }}>
                  {branch?.auto_distribution_enabled ? "✓ ENABLED & RUNNING" : "✕ PAUSED"}
                </span>
              </div>
            </div>
          </div>

          <div className="card" style={{ padding: 20 }}>
            <h3 style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0F172A", marginBottom: 14, display: "flex", alignItems: "center", gap: 8 }}>
              📈 Lead Distribution & Quota Performance
            </h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 14, fontSize: "0.825rem" }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                  <span style={{ color: "#64748B", fontWeight: 600 }}>Today's Lead Volume Share:</span>
                  <span style={{ fontWeight: 800, color: "#0f766e" }}>
                    {branch?.today_leads ?? 0} leads ({Number(branch?.today_achieved_pct || 0).toFixed(1)}%)
                  </span>
                </div>
                <div style={{ height: 8, background: "#E2E8F0", borderRadius: 99, overflow: "hidden" }}>
                  <div
                    style={{
                      height: "100%",
                      width: `${Math.min(100, Math.max(5, Number(branch?.today_achieved_pct || 0)))}%`,
                      background: "linear-gradient(90deg, #0d9488 0%, #0f766e 100%)",
                      borderRadius: 99
                    }}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8, marginTop: 4 }}>
                <span style={{ color: "#64748B" }}>Configured Target Lead %:</span>
                <span style={{ fontWeight: 800, color: "#0F172A" }}>{Number(branch?.lead_percentage || 0).toFixed(2)}%</span>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8 }}>
                <span style={{ color: "#64748B" }}>All-Time Leads Received:</span>
                <span style={{ fontWeight: 800, color: "#0F172A" }}>{branch?.all_time_leads ?? 0}</span>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #F1F5F9", paddingBottom: 8 }}>
                <span style={{ color: "#64748B" }}>Supervisory Team Leaders:</span>
                <span style={{ fontWeight: 700, color: "#8b5cf6" }}>{tls.length} Assigned</span>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "#64748B" }}>Branch Calling & Field Personnel:</span>
                <span style={{ fontWeight: 700, color: "#ea580c" }}>{staff.length} Active Staff</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Team Leaders */}
      {activeTab === "tls" && (
        <div className="card" style={{ overflow: "hidden" }}>
          <div className="table-responsive">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>TL Name</th>
                  <th>Contact Info</th>
                  <th>Role</th>
                  <th>Assigned Calling Team Members</th>
                  <th>Leads Routed via TL</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {tls.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", padding: "36px 16px", color: "#64748B" }}>
                      <div style={{ fontSize: "1.5rem", marginBottom: 6 }}>👥</div>
                      <div style={{ fontWeight: 700, color: "#1E293B" }}>No Team Leaders found for this branch</div>
                      <div style={{ fontSize: "0.8rem", marginTop: 4 }}>
                        Team leaders assigned to this branch will appear here.
                      </div>
                    </td>
                  </tr>
                ) : (
                  tls.map((tl: any) => (
                    <tr key={tl.id}>
                      <td style={{ fontWeight: 700, color: "#0F172A" }}>
                        <div>{tl.name}</div>
                        <div style={{ fontSize: "0.68rem", color: "#64748B" }}>ID: #{tl.id}</div>
                      </td>
                      <td style={{ fontSize: "0.75rem" }}>
                        <div>📞 {tl.phone || "—"}</div>
                        {tl.email && <div style={{ color: "#64748B" }}>✉️ {tl.email}</div>}
                      </td>
                      <td>
                        <Bdg color="blue">TEAM LEADER</Bdg>
                      </td>
                      <td style={{ fontWeight: 700, color: "#8b5cf6" }}>
                        👥 {tl.team_member_count || 0} Staff Members
                      </td>
                      <td style={{ fontWeight: 700, color: "#0f766e" }}>
                        ⚡ {tl.total_leads_routed || 0} Leads
                      </td>
                      <td>
                        <Bdg color={tl.status === "ACTIVE" ? "green" : "gray"}>
                          {tl.status || "ACTIVE"}
                        </Bdg>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Branch Staff */}
      {activeTab === "staff" && (
        <div className="card" style={{ overflow: "hidden" }}>
          <div className="table-responsive">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Staff Member</th>
                  <th>Contact Info</th>
                  <th>Department / Role</th>
                  <th>Reporting Team Leader</th>
                  <th>Leads Assigned</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {staff.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", padding: "36px 16px", color: "#64748B" }}>
                      <div style={{ fontSize: "1.5rem", marginBottom: 6 }}>🧑‍💼</div>
                      <div style={{ fontWeight: 700, color: "#1E293B" }}>No staff members found for this branch</div>
                      <div style={{ fontSize: "0.8rem", marginTop: 4 }}>
                        Telecallers, FCU, and field executives assigned to this branch will appear here.
                      </div>
                    </td>
                  </tr>
                ) : (
                  staff.map((m: any) => (
                    <tr key={m.id}>
                      <td style={{ fontWeight: 700, color: "#0F172A" }}>
                        <div>{m.name}</div>
                        <div style={{ fontSize: "0.68rem", color: "#64748B" }}>ID: #{m.id}</div>
                      </td>
                      <td style={{ fontSize: "0.75rem" }}>
                        <div>📞 {m.phone || "—"}</div>
                        {m.email && <div style={{ color: "#64748B" }}>✉️ {m.email}</div>}
                      </td>
                      <td>
                        <Bdg color="teal">{m.role || "TELECALLER"}</Bdg>
                      </td>
                      <td style={{ fontWeight: 600, color: "#334155" }}>
                        {m.team_leader_name ? `👔 ${m.team_leader_name}` : "—"}
                      </td>
                      <td style={{ fontWeight: 700, color: "#0f766e" }}>
                        ⚡ {m.total_leads_assigned || 0} Leads
                      </td>
                      <td>
                        <Bdg color={m.status === "ACTIVE" ? "green" : "gray"}>
                          {m.status || "ACTIVE"}
                        </Bdg>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default BranchesPage;

