import { useState, useEffect } from "react";
import { KPI } from "../components/common/KPI";
import { Bdg } from "../components/common/Badge";
import { Modal } from "../components/common/Modal";
import branchService, { Branch, BranchTL } from "../services/branchService";
import staffService from "../services/staffService";
import { TeamMember } from "../types";

export function BranchesPage() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(false);
  const [distributing, setDistributing] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Percentages editing state
  const [percentages, setPercentages] = useState<{ [branchId: number]: number }>({});
  const [hasPctChanges, setHasPctChanges] = useState(false);
  const [savingPct, setSavingPct] = useState(false);

  // Modals
  const [createModal, setCreateModal] = useState(false);
  const [editBranch, setEditBranch] = useState<Branch | null>(null);
  const [deleteModalBranch, setDeleteModalBranch] = useState<Branch | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [viewHierarchyBranch, setViewHierarchyBranch] = useState<Branch | null>(null);
  const [branchStaffList, setBranchStaffList] = useState<TeamMember[]>([]);
  const [branchTlsList, setBranchTlsList] = useState<BranchTL[]>([]);
  const [hierarchyLoading, setHierarchyLoading] = useState(false);

  // Form states
  const [newBranchForm, setNewBranchForm] = useState({
    name: "",
    code: "",
    city: "",
    state: "Delhi",
    address: "",
    phone: "",
    email: "",
    lead_percentage: 0
  });

  const [editForm, setEditForm] = useState({
    name: "",
    code: "",
    city: "",
    state: "",
    address: "",
    phone: "",
    email: "",
    status: "ACTIVE"
  });

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await branchService.getBranches();
      if (res.success && Array.isArray(res.data)) {
        setBranches(res.data);
        const initialPcts: { [id: number]: number } = {};
        res.data.forEach(b => {
          initialPcts[b.id] = Number(b.lead_percentage) || 0;
        });
        setPercentages(initialPcts);
        setHasPctChanges(false);
      }
    } catch (e) {
      console.error("Failed to load branches:", e);
      showToast("❌ Failed to load branch data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Compute total percentage from current input state
  const totalPercentage = Object.values(percentages).reduce((sum, val) => sum + (Number(val) || 0), 0);
  const isBalanced = Math.abs(totalPercentage - 100) < 0.01;

  const handlePercentageChange = (branchId: number, val: number) => {
    const cleanBId = Number(branchId);
    if (isNaN(cleanBId) || cleanBId <= 0) return;
    const clamped = isNaN(val) ? 0 : Math.max(0, Math.min(100, Math.round(val * 100) / 100));
    setPercentages(prev => ({
      ...prev,
      [cleanBId]: clamped
    }));
    setHasPctChanges(true);
  };

  const handleEqualSplit = () => {
    if (branches.length === 0) return;
    const split = Math.floor((100 / branches.length) * 100) / 100;
    const remainder = Math.round((100 - split * branches.length) * 100) / 100;
    const newPcts: { [id: number]: number } = {};
    branches.forEach((b, idx) => {
      newPcts[b.id] = idx === 0 ? Number((split + remainder).toFixed(2)) : split;
    });
    setPercentages(newPcts);
    setHasPctChanges(true);
  };

  const handleSavePercentages = async () => {
    if (!isBalanced) {
      showToast(`❌ Total percentage must be exactly 100% (currently ${totalPercentage.toFixed(2)}%)`);
      return;
    }
    setSavingPct(true);
    try {
      const allocations = Object.entries(percentages)
        .filter(([bId, pct]) => !isNaN(Number(bId)) && Number(bId) > 0 && !isNaN(Number(pct)))
        .map(([bId, pct]) => ({
          id: Number(bId),
          branch_id: Number(bId),
          lead_percentage: Number(pct),
          percentage: Number(pct)
        }));
      const res = await branchService.updatePercentages(allocations);
      if (res.success) {
        showToast("✅ Lead distribution percentages updated successfully!");
        setHasPctChanges(false);
        await loadData();
      } else {
        showToast(`❌ ${res.message || "Failed to update percentages"}`);
      }
    } catch (e: any) {
      showToast(`❌ Error saving percentages: ${e.message}`);
    } finally {
      setSavingPct(false);
    }
  };

  const handleToggleAutoDistribution = async (branch: Branch) => {
    const newStatus = !branch.auto_distribution_enabled;
    const ok = await branchService.toggleBranch(branch.id, { auto_distribution_enabled: newStatus });
    if (ok) {
      showToast(`✅ Auto-distribution for ${branch.name} ${newStatus ? "ENABLED" : "PAUSED"}`);
      loadData();
    } else {
      showToast(`❌ Failed to update status for ${branch.name}`);
    }
  };

  const handleManualDistributeNow = async () => {
    setDistributing(true);
    try {
      const res = await branchService.distributeNow(200);
      if (res.success) {
        showToast(`⚡ Lead Allocation Run: ${res.distributed} leads distributed across active branches!`);
        await loadData();
      } else {
        showToast(`❌ Distribution run failed: ${res.message}`);
      }
    } catch (e: any) {
      showToast(`❌ Error running distribution: ${e.message}`);
    } finally {
      setDistributing(false);
    }
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBranchForm.name.trim() || !newBranchForm.code.trim() || !newBranchForm.city.trim()) {
      showToast("❌ Branch name, unique code, and city are required");
      return;
    }
    setLoading(true);
    try {
      const res = await branchService.createBranch(newBranchForm);
      if (res.success) {
        showToast(`✅ Branch "${newBranchForm.name}" created successfully`);
        setCreateModal(false);
        setNewBranchForm({
          name: "",
          code: "",
          city: "",
          state: "Delhi",
          address: "",
          phone: "",
          email: "",
          lead_percentage: 0
        });
        await loadData();
      } else {
        showToast(`❌ ${res.message}`);
      }
    } catch (e: any) {
      showToast(`❌ ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenEdit = (branch: Branch) => {
    setEditBranch(branch);
    setEditForm({
      name: branch.name,
      code: branch.code,
      city: branch.city,
      state: branch.state,
      address: branch.address || "",
      phone: branch.phone || "",
      email: branch.email || "",
      status: branch.status
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editBranch) return;
    setLoading(true);
    try {
      const res = await branchService.updateBranch(editBranch.id, editForm);
      if (res.success) {
        showToast(`✅ Branch "${editForm.name}" updated successfully`);
        setEditBranch(null);
        await loadData();
      } else {
        showToast(`❌ ${res.message}`);
      }
    } catch (e: any) {
      showToast(`❌ ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmDeleteBranch = async () => {
    if (!deleteModalBranch) return;
    setDeleting(true);
    try {
      const res = await branchService.deleteBranch(deleteModalBranch.id);
      if (res.success) {
        showToast(`🗑️ ${res.message || "Branch deleted successfully."}`);
        setDeleteModalBranch(null);
        await loadData();
      } else {
        showToast(`❌ ${res.message || "Failed to delete branch"}`);
      }
    } catch (e: any) {
      showToast(`❌ ${e.message || "Error deleting branch"}`);
    } finally {
      setDeleting(false);
    }
  };

  const handleOpenHierarchy = async (branch: Branch) => {
    setViewHierarchyBranch(branch);
    setHierarchyLoading(true);
    try {
      const [tls, allStaff] = await Promise.all([
        branchService.getBranchTLs(branch.id),
        staffService.getAllStaff()
      ]);
      setBranchTlsList(tls);
      const staffInBranch = (allStaff || []).filter(
        (s: any) => Number(s.branch_id) === Number(branch.id)
      );
      setBranchStaffList(staffInBranch);
    } catch (e) {
      console.error("Failed to load branch hierarchy:", e);
    } finally {
      setHierarchyLoading(false);
    }
  };

  const totalTodayLeads = branches.reduce((sum, b) => sum + (Number(b.today_leads) || 0), 0);
  const totalAllTimeLeads = branches.reduce((sum, b) => sum + (Number(b.all_time_leads) || 0), 0);
  const totalStaffCount = branches.reduce((sum, b) => sum + (Number(b.total_staff) || 0), 0);
  const activeBranchesCount = branches.filter(b => b.status === "ACTIVE").length;

  return (
    <div className="page-container fade-in">
      {/* Toast Feedback */}
      {toastMsg && (
        <div
          style={{
            position: "fixed",
            bottom: 24,
            right: 24,
            background: "#0F172A",
            color: "#FFFFFF",
            padding: "12px 20px",
            borderRadius: 8,
            fontSize: "0.85rem",
            fontWeight: 600,
            boxShadow: "0 10px 25px rgba(0,0,0,0.3)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            gap: 10,
            animation: "fadeIn 0.2s ease-out"
          }}
        >
          <span>{toastMsg}</span>
        </div>
      )}

      {/* KPI Stats */}
      <div className="kpi-grid-4" style={{ marginBottom: 16 }}>
        <KPI 
          label="Active Branches" 
          value={`${activeBranchesCount} / ${branches.length}`} 
          icon="🏢" 
          color="#0f766e" 
        />
        <KPI 
          label="Today's Distributed Leads" 
          value={String(totalTodayLeads)} 
          icon="📥" 
          color="#2563EB" 
        />
        <KPI 
          label="All-Time Routed Leads" 
          value={String(totalAllTimeLeads)} 
          icon="📊" 
          color="#7C3AED" 
        />
        <KPI 
          label="Total Branch Staff" 
          value={String(totalStaffCount)} 
          icon="👥" 
          color="#059669" 
        />
      </div>

      {/* Admin Ratio Controller Panel */}
      <div 
        className="card" 
        style={{ 
          padding: "20px", 
          marginBottom: 20, 
          background: "#FFFFFF", 
          border: isBalanced ? "1px solid #E2E8F0" : "1px solid #FCA5A5",
          boxShadow: "0 2px 8px rgba(0,0,0,0.04)"
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 14, marginBottom: 16 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <h2 style={{ fontSize: "1.15rem", fontWeight: 800, color: "#0F172A", margin: 0 }}>
                ⚖️ Admin Lead Distribution Ratio Controller
              </h2>
              <span
                style={{
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  padding: "3px 10px",
                  borderRadius: 20,
                  background: isBalanced ? "#ECFDF5" : "#FEF2F2",
                  color: isBalanced ? "#065F46" : "#991B1B",
                  border: isBalanced ? "1px solid #A7F3D0" : "1px solid #FECACA"
                }}
              >
                {isBalanced ? "✓ BALANCED (100%)" : `⚠️ UNBALANCED (${totalPercentage.toFixed(2)}% / 100%)`}
              </span>
            </div>
            <p style={{ margin: "4px 0 0", fontSize: "0.8125rem", color: "#64748B" }}>
              Configure exact lead quota percentage for each branch. New applications are automatically distributed strictly according to these admin ratios with zero fallback.
            </p>
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <button
              className="btn btn-ghost btn-sm"
              onClick={handleEqualSplit}
              title="Split 100% equally across all branches"
              style={{ fontSize: "0.8rem", color: "#475569" }}
            >
              🔄 Equal Split
            </button>
            <button
              className="btn btn-secondary btn-sm"
              onClick={handleManualDistributeNow}
              disabled={distributing}
              style={{ fontSize: "0.8rem", fontWeight: 700 }}
            >
              {distributing ? "Routing Leads…" : "⚡ Distribute Pending Queue Now"}
            </button>
            <button
              className="btn btn-primary btn-sm"
              onClick={handleSavePercentages}
              disabled={savingPct || !hasPctChanges || !isBalanced}
              style={{
                fontSize: "0.8rem",
                fontWeight: 700,
                opacity: (!hasPctChanges || !isBalanced) ? 0.6 : 1,
                cursor: (!hasPctChanges || !isBalanced) ? "not-allowed" : "pointer"
              }}
            >
              {savingPct ? "Saving…" : "💾 Save Distribution Ratios"}
            </button>
          </div>
        </div>

        {/* Sliders and Percentage Inputs */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
          {branches.map(branch => {
            const currentVal = percentages[branch.id] !== undefined ? percentages[branch.id] : Number(branch.lead_percentage);
            const isAutoOn = Boolean(branch.auto_distribution_enabled);
            return (
              <div
                key={branch.id}
                style={{
                  background: isAutoOn ? "#F8FAFC" : "#F1F5F9",
                  padding: "14px",
                  borderRadius: 10,
                  border: "1px solid #E2E8F0",
                  opacity: isAutoOn ? 1 : 0.65
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <div>
                    <span style={{ fontWeight: 800, fontSize: "0.875rem", color: "#0F172A" }}>
                      {branch.name}
                    </span>
                    <span className="mono" style={{ fontSize: "0.7rem", color: "#0f766e", marginLeft: 6, fontWeight: 700 }}>
                      [{branch.code}]
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      className="input mono"
                      style={{
                        width: "60px",
                        padding: "4px 6px",
                        textAlign: "center",
                        fontSize: "0.85rem",
                        fontWeight: 700
                      }}
                      value={currentVal}
                      onChange={e => handlePercentageChange(branch.id, parseFloat(e.target.value) || 0)}
                    />
                    <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "#475569" }}>%</span>
                  </div>
                </div>

                {/* Range Slider */}
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={currentVal}
                  onChange={e => handlePercentageChange(branch.id, parseFloat(e.target.value) || 0)}
                  style={{ width: "100%", accentColor: "#0f766e", cursor: "pointer", marginBottom: 8 }}
                />

                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.72rem", color: "#64748B" }}>
                  <span>Today's Target: <strong>{currentVal}%</strong></span>
                  <span>Achieved: <strong style={{ color: "#0f766e" }}>{branch.today_achieved_pct}%</strong> ({branch.today_leads})</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Action Bar for Branches */}
      <div
        className="card"
        style={{
          padding: "12px 18px",
          marginBottom: 16,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          background: "#FFFFFF"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontWeight: 800, fontSize: "0.95rem", color: "#0F172A" }}>
            🏢 Branch Units & Operational Desks
          </span>
          <span style={{ fontSize: "0.75rem", color: "#64748B" }}>
            ({branches.length} Registered Locations)
          </span>
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-ghost btn-sm" onClick={loadData} disabled={loading}>
            🔄 Refresh
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => setCreateModal(true)}>
            ＋ Create New Branch
          </button>
        </div>
      </div>

      {/* Branch Cards Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
        {branches.map(branch => {
          const isAutoOn = Boolean(branch.auto_distribution_enabled);
          const hasManager = Boolean(branch.manager_name);
          return (
            <div
              key={branch.id}
              className="card"
              style={{
                padding: "18px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                background: "#FFFFFF",
                border: "1px solid #E2E8F0",
                boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
                transition: "transform 0.15s ease, box-shadow 0.15s ease"
              }}
            >
              <div>
                {/* Header */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 800, color: "#0F172A" }}>
                        {branch.name}
                      </h3>
                      <span
                        className="mono"
                        style={{
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          background: "#F0FDFA",
                          color: "#0F766E",
                          padding: "2px 6px",
                          borderRadius: 4,
                          border: "1px solid #99F6E4"
                        }}
                      >
                        {branch.code}
                      </span>
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "#64748B", marginTop: 3 }}>
                      📍 {branch.city}, {branch.state}
                    </div>
                  </div>

                  <span
                    style={{
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      padding: "3px 8px",
                      borderRadius: 12,
                      background: branch.status === "ACTIVE" ? "#ECFDF5" : "#F1F5F9",
                      color: branch.status === "ACTIVE" ? "#065F46" : "#64748B",
                      border: branch.status === "ACTIVE" ? "1px solid #A7F3D0" : "1px solid #CBD5E1"
                    }}
                  >
                    {branch.status}
                  </span>
                </div>

                {/* Branch Manager Box */}
                <div
                  style={{
                    background: hasManager ? "#F8FAFC" : "#FFFBEB",
                    border: hasManager ? "1px solid #E2E8F0" : "1px solid #FDE68A",
                    borderRadius: 8,
                    padding: "10px 12px",
                    marginBottom: 14,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between"
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: "1.1rem" }}>👤</span>
                    <div>
                      <div style={{ fontSize: "0.72rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>
                        Branch Manager (BM)
                      </div>
                      <div style={{ fontSize: "0.85rem", fontWeight: 700, color: hasManager ? "#0F172A" : "#B45309" }}>
                        {hasManager ? branch.manager_name : "⚠️ Not Assigned — Provision BM"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Metrics Grid */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr 1fr",
                    gap: 8,
                    background: "#F8FAFC",
                    padding: "10px",
                    borderRadius: 8,
                    marginBottom: 14,
                    textAlign: "center"
                  }}
                >
                  <div>
                    <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 600 }}>Target Ratio</div>
                    <div className="mono" style={{ fontSize: "1rem", fontWeight: 800, color: "#0F766E", marginTop: 2 }}>
                      {branch.lead_percentage}%
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 600 }}>Team Leaders</div>
                    <div className="mono" style={{ fontSize: "1rem", fontWeight: 800, color: "#2563EB", marginTop: 2 }}>
                      {branch.total_tls || 0}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: "0.6875rem", color: "#64748B", fontWeight: 600 }}>Total Staff</div>
                    <div className="mono" style={{ fontSize: "1rem", fontWeight: 800, color: "#059669", marginTop: 2 }}>
                      {branch.total_staff || 0}
                    </div>
                  </div>
                </div>

                {/* Pipeline Stats */}
                <div style={{ fontSize: "0.78rem", color: "#475569", display: "flex", flexDirection: "column", gap: 6, marginBottom: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Today's Dispatched Leads:</span>
                    <strong className="mono">{branch.today_leads} ({branch.today_achieved_pct}%)</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>All-Time Inflow:</span>
                    <strong className="mono">{branch.all_time_leads} leads ({branch.all_time_achieved_pct}%)</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Active Open Pipeline:</span>
                    <strong className="mono" style={{ color: "#D97706" }}>{branch.active_open_leads} cases</strong>
                  </div>
                </div>
              </div>

              {/* Bottom Actions */}
              <div style={{ borderTop: "1px solid #F1F5F9", paddingTop: 12, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <button
                  type="button"
                  onClick={() => handleToggleAutoDistribution(branch)}
                  className="btn btn-ghost btn-xs"
                  style={{
                    color: isAutoOn ? "#059669" : "#DC2626",
                    fontWeight: 700,
                    background: isAutoOn ? "#ECFDF5" : "#FEF2F2",
                    border: isAutoOn ? "1px solid #A7F3D0" : "1px solid #FECACA",
                    padding: "4px 10px"
                  }}
                >
                  {isAutoOn ? "● Auto-Distribute ON" : "○ Auto-Distribute PAUSED"}
                </button>

                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    className="btn btn-ghost btn-xs"
                    onClick={() => handleOpenHierarchy(branch)}
                    style={{ color: "#2563EB", fontWeight: 600 }}
                  >
                    👥 Team Hierarchy
                  </button>
                  <button
                    className="btn btn-ghost btn-xs"
                    onClick={() => handleOpenEdit(branch)}
                    style={{ color: "#475569", fontWeight: 600 }}
                  >
                    ✏️ Edit
                  </button>
                  <button
                    className="btn btn-ghost btn-xs"
                    onClick={() => setDeleteModalBranch(branch)}
                    style={{ color: "#DC2626", fontWeight: 600 }}
                    title={`Delete ${branch.name}`}
                  >
                    🗑️ Delete
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create Branch Modal */}
      {createModal && (
        <Modal title="Create New Operating Branch" onClose={() => setCreateModal(false)} w="500px">
          <form onSubmit={handleCreateBranch} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Branch Name *</label>
              <input
                className="input"
                required
                value={newBranchForm.name}
                onChange={e => setNewBranchForm(f => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Hyderabad Hitech Branch"
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div className="form-group">
                <label className="form-label">Branch Code *</label>
                <input
                  className="input mono"
                  required
                  value={newBranchForm.code}
                  onChange={e => setNewBranchForm(f => ({ ...f, code: e.target.value.toUpperCase() }))}
                  placeholder="e.g. HYD-01"
                />
              </div>

              <div className="form-group">
                <label className="form-label">City *</label>
                <input
                  className="input"
                  required
                  value={newBranchForm.city}
                  onChange={e => setNewBranchForm(f => ({ ...f, city: e.target.value }))}
                  placeholder="e.g. Hyderabad"
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">State</label>
              <input
                className="input"
                value={newBranchForm.state}
                onChange={e => setNewBranchForm(f => ({ ...f, state: e.target.value }))}
                placeholder="e.g. Telangana"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Physical Address</label>
              <textarea
                className="input"
                rows={2}
                value={newBranchForm.address}
                onChange={e => setNewBranchForm(f => ({ ...f, address: e.target.value }))}
                placeholder="Complete office address"
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div className="form-group">
                <label className="form-label">Phone</label>
                <input
                  className="input"
                  value={newBranchForm.phone}
                  onChange={e => setNewBranchForm(f => ({ ...f, phone: e.target.value }))}
                  placeholder="Contact number"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Official Email</label>
                <input
                  className="input"
                  type="email"
                  value={newBranchForm.email}
                  onChange={e => setNewBranchForm(f => ({ ...f, email: e.target.value }))}
                  placeholder="branch@friendlysalary.com"
                />
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCreateModal(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
                {loading ? "Creating…" : "Save New Branch"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Branch Modal */}
      {editBranch && (
        <Modal title={`Edit Branch — ${editBranch.name}`} onClose={() => setEditBranch(null)} w="500px">
          <form onSubmit={handleSaveEdit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Branch Name</label>
              <input
                className="input"
                required
                value={editForm.name}
                onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div className="form-group">
                <label className="form-label">Branch Code</label>
                <input
                  className="input mono"
                  required
                  value={editForm.code}
                  onChange={e => setEditForm(f => ({ ...f, code: e.target.value.toUpperCase() }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Status</label>
                <select
                  className="select"
                  value={editForm.status}
                  onChange={e => setEditForm(f => ({ ...f, status: e.target.value }))}
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div className="form-group">
                <label className="form-label">City</label>
                <input
                  className="input"
                  required
                  value={editForm.city}
                  onChange={e => setEditForm(f => ({ ...f, city: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">State</label>
                <input
                  className="input"
                  value={editForm.state}
                  onChange={e => setEditForm(f => ({ ...f, state: e.target.value }))}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Address</label>
              <textarea
                className="input"
                rows={2}
                value={editForm.address}
                onChange={e => setEditForm(f => ({ ...f, address: e.target.value }))}
              />
            </div>

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditBranch(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
                {loading ? "Saving…" : "Update Branch"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Team Hierarchy Modal */}
      {viewHierarchyBranch && (
        <Modal 
          title={`Team Hierarchy: ${viewHierarchyBranch.name} (${viewHierarchyBranch.code})`} 
          onClose={() => setViewHierarchyBranch(null)} 
          w="750px"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* BM Banner */}
            <div
              style={{
                background: "#F0FDFA",
                border: "1px solid #99F6E4",
                borderRadius: 8,
                padding: "12px 16px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center"
              }}
            >
              <div>
                <span style={{ fontSize: "0.72rem", color: "#0F766E", fontWeight: 800, textTransform: "uppercase" }}>
                  👑 Branch Manager
                </span>
                <div style={{ fontSize: "1rem", fontWeight: 800, color: "#0F172A", marginTop: 2 }}>
                  {viewHierarchyBranch.manager_name || "⚠️ No Branch Manager Assigned"}
                </div>
              </div>
              <span className="mono" style={{ fontSize: "0.75rem", color: "#0F766E", background: "#CCFBF1", padding: "3px 8px", borderRadius: 4 }}>
                Branch ID: #{viewHierarchyBranch.id}
              </span>
            </div>

            {/* Team Leaders Section */}
            <div>
              <h4 style={{ margin: "0 0 8px", fontSize: "0.875rem", fontWeight: 700, color: "#1E293B" }}>
                🛡️ Team Leaders in this Branch ({branchTlsList.length})
              </h4>
              {hierarchyLoading ? (
                <div style={{ padding: "20px", textAlign: "center", color: "#64748B" }}>Loading hierarchy…</div>
              ) : branchTlsList.length === 0 ? (
                <div style={{ padding: "14px", background: "#F8FAFC", borderRadius: 6, color: "#64748B", fontSize: "0.8rem", textAlign: "center" }}>
                  No Team Leaders registered yet. Go to Staff & Team Access to create a Team Leader under this branch.
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {branchTlsList.map(tl => (
                    <div
                      key={tl.id}
                      style={{
                        padding: "10px 12px",
                        background: "#EFF6FF",
                        border: "1px solid #BFDBFE",
                        borderRadius: 6,
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center"
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: "0.85rem", color: "#1E40AF" }}>{tl.name}</div>
                        <div style={{ fontSize: "0.72rem", color: "#60A5FA" }}>{tl.email}</div>
                      </div>
                      <span className="mono" style={{ fontSize: "0.7rem", background: "#DBEAFE", padding: "2px 6px", borderRadius: 4, color: "#1E40AF" }}>
                        TL #{tl.id}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Subordinate Staff Section */}
            <div>
              <h4 style={{ margin: "0 0 8px", fontSize: "0.875rem", fontWeight: 700, color: "#1E293B" }}>
                👥 Branch Staff Personnel ({branchStaffList.length})
              </h4>
              {hierarchyLoading ? (
                <div style={{ padding: "20px", textAlign: "center", color: "#64748B" }}>Loading staff…</div>
              ) : branchStaffList.length === 0 ? (
                <div style={{ padding: "14px", background: "#F8FAFC", borderRadius: 6, color: "#64748B", fontSize: "0.8rem", textAlign: "center" }}>
                  No staff members currently assigned to this branch.
                </div>
              ) : (
                <div style={{ maxHeight: 260, overflowY: "auto", border: "1px solid #E2E8F0", borderRadius: 6 }}>
                  <table className="admin-table" style={{ margin: 0 }}>
                    <thead>
                      <tr>
                        <th>Staff Name</th>
                        <th>Role / Panel</th>
                        <th>Assigned TL</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {branchStaffList.map(st => (
                        <tr key={st.id}>
                          <td>
                            <strong>{st.name}</strong>
                            <div style={{ fontSize: "0.7rem", color: "#64748B" }}>{st.email}</div>
                          </td>
                          <td>
                            <span style={{ fontSize: "0.75rem", fontWeight: 600, color: "#334155" }}>
                              {st.role || st.panel}
                            </span>
                          </td>
                          <td>
                            <span style={{ fontSize: "0.75rem", color: "#2563EB", fontWeight: 600 }}>
                              {st.team_leader_name || "—"}
                            </span>
                          </td>
                          <td>
                            <Bdg t={st.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setViewHierarchyBranch(null)}>
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Branch Confirmation Modal */}
      {deleteModalBranch && (
        <Modal
          title={`Delete Branch: ${deleteModalBranch.name}`}
          onClose={() => !deleting && setDeleteModalBranch(null)}
          w="480px"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: "50%",
                  background: "#FEE2E2",
                  color: "#DC2626",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.4rem",
                  flexShrink: 0
                }}
              >
                ⚠️
              </div>
              <div>
                <h4 style={{ margin: "0 0 6px 0", fontSize: "1rem", color: "#1E293B", fontWeight: 700 }}>
                  Permanently delete this branch?
                </h4>
                <p style={{ margin: 0, fontSize: "0.85rem", color: "#64748B", lineHeight: 1.5 }}>
                  Are you sure you want to delete <strong>{deleteModalBranch.name}</strong> ({deleteModalBranch.code})?
                  Any assigned leads or staff will be safely unlinked. This action cannot be undone.
                </p>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={deleting}
                onClick={() => setDeleteModalBranch(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={deleting}
                onClick={handleConfirmDeleteBranch}
                style={{
                  background: "#DC2626",
                  color: "#FFFFFF",
                  fontWeight: 700,
                  border: "none",
                  boxShadow: "0 2px 6px rgba(220, 38, 38, 0.25)",
                  cursor: deleting ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 6
                }}
              >
                {deleting ? "Deleting…" : "🗑️ Yes, Delete Branch"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
export default BranchesPage;

