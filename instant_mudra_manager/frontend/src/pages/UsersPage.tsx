import { useState, useEffect } from "react";
import { KPI } from "../components/common/KPI";
import { Bdg } from "../components/common/Badge";
import { Modal } from "../components/common/Modal";
import { TeamMember } from "../types";
import staffService from "../services/staffService";
import branchService, { Branch, BranchTL } from "../services/branchService";

export function UsersPage() {
  const [members, setMembers] = useState<(TeamMember & { panel: string })[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [createModal, setCreateModal] = useState(false);
  const [editM, setEditM] = useState<(TeamMember & { panel: string }) | null>(null);
  const [editForm, setEditForm] = useState({ name: "", email: "", phone: "", role: "TELECALLER", branch_id: "", team_leader_id: "" });
  const [editBranchTLs, setEditBranchTLs] = useState<BranchTL[]>([]);
  const [loadingEditTLs, setLoadingEditTLs] = useState(false);

  // Password Reset Modal State
  const [resetPassM, setResetPassM] = useState<(TeamMember & { panel: string }) | null>(null);
  const [newPass, setNewPass] = useState(`FriendlySalary@${new Date().getFullYear()}`);

  // Delete Confirmation Modal State
  const [deleteM, setDeleteM] = useState<(TeamMember & { panel: string }) | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Search & Filters
  const [search, setSearch] = useState("");
  const [pf, setPf] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");

  // Form State with Strict Hierarchy
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    role: "TELECALLER",
    branch_id: "",
    team_leader_id: "",
    password: `FriendlySalary@${new Date().getFullYear()}`
  });
  const [branchTLs, setBranchTLs] = useState<BranchTL[]>([]);
  const [loadingTLs, setLoadingTLs] = useState(false);

  const [loading, setLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleConfirmDelete = async () => {
    if (!deleteM) return;
    setDeleting(true);
    const res = await staffService.deleteEmployee(deleteM.panel, deleteM.id);
    if (res.success) {
      showToast(`✅ ${deleteM.name} (${deleteM.id}) permanently deleted.`);
      setDeleteM(null);
      await loadStaff();
    } else {
      showToast(`❌ ${res.message || "Failed to delete employee"}`);
    }
    setDeleting(false);
  };

  const loadStaff = async () => {
    setLoading(true);
    try {
      const [res, branchRes] = await Promise.all([
        staffService.getAllStaff(),
        branchService.getBranches()
      ]);
      if (Array.isArray(res)) {
        setMembers(res);
      }
      if (branchRes.success && Array.isArray(branchRes.data)) {
        setBranches(branchRes.data);
      }
    } catch (err) {
      console.warn("Failed to load staff / branch data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStaff();
  }, []);

  const PLABEL: Record<string, string> = {
    branch_manager: "Branch Manager (BM)",
    team_leader: "All Team Leaders (TL)",
    rm_tl: "Telecaller / RM Team Leader",
    collection_tl: "Collection Team Leader",
    credit_tl: "Credit Underwriting Team Leader",
    telecaller: "Telecaller Team",
    credit: "Credit Underwriting",
    sanction: "Sanction Team",
    field: "Field Officer Team",
    accountant: "Accounts & Disbursal",
    collection: "Collection Team",
    collection_manager: "Collection Manager",
    dsa: "DSA Agent Team",
  };
  const PANELS = Object.keys(PLABEL);

  const isTLRole = (r?: string) => {
    if (!r) return false;
    const clean = String(r).toUpperCase().trim();
    return clean === "TEAM_LEADER" ||
           clean === "TL" ||
           clean === "COLLECTION_TEAM_LEADER" ||
           clean === "COLLECTION_TL" ||
           clean === "CREDIT_TEAM_LEADER" ||
           clean === "CREDIT_TL" ||
           clean === "SANCTION_TEAM_LEADER" ||
           clean === "SANCTION_TL" ||
           clean.includes("TEAM_LEADER") ||
           clean.endsWith("_TL");
  };

  const ROLE_OPTIONS = [
    { value: "BRANCH_MANAGER", label: "👑 Branch Manager (BM)", isBM: true },
    { value: "TEAM_LEADER", label: "🛡️ Telecaller / RM Team Leader (TL)", isTL: true, tlDept: "TELECALLER" },
    { value: "COLLECTION_TEAM_LEADER", label: "⚖️ Collection Team Leader (TL)", isTL: true, tlDept: "COLLECTION" },
    { value: "CREDIT_TEAM_LEADER", label: "🔍 Credit Underwriting Team Leader (TL)", isTL: true, tlDept: "CREDIT" },
    { value: "TELECALLER", label: "📞 Telecaller (RM)", panel: "telecaller" },
    { value: "CREDIT", label: "🔍 Credit Underwriting", panel: "credit" },
    { value: "SANCTION", label: "🏦 Sanction Team", panel: "sanction" },
    { value: "FIELD", label: "📍 Field Officer", panel: "field" },
    { value: "ACCOUNTANT", label: "💰 Accounts & Disbursal", panel: "accountant" },
    { value: "COLLECTION", label: "⚖️ Collection Officer", panel: "collection" },
    { value: "DSA", label: "🤝 DSA Desk", panel: "dsa" },
  ];

  const handleBranchSelectInModal = async (branchIdStr: string) => {
    setForm(f => ({ ...f, branch_id: branchIdStr, team_leader_id: "" }));
    if (branchIdStr) {
      setLoadingTLs(true);
      try {
        const tls = await branchService.getBranchTLs(branchIdStr);
        setBranchTLs(tls);
      } catch (err) {
        console.error("Failed to load TLs for branch:", err);
        setBranchTLs([]);
      } finally {
        setLoadingTLs(false);
      }
    } else {
      setBranchTLs([]);
    }
  };

  const handleRoleSelectInModal = (roleStr: string) => {
    setForm(f => ({ ...f, role: roleStr, team_leader_id: "" }));
    if (form.branch_id && roleStr !== "BRANCH_MANAGER" && !isTLRole(roleStr)) {
      handleBranchSelectInModal(form.branch_id);
    }
  };

  const filtered = members.filter(m => {
    const q = search.toLowerCase();
    const matchesSearch =
      m.name.toLowerCase().includes(q) ||
      m.id.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      (m.branch_name && m.branch_name.toLowerCase().includes(q));
    const matchesPanel =
      pf === "all" ||
      m.panel === pf ||
      (m.role && m.role.toLowerCase() === pf.toLowerCase()) ||
      (pf === "team_leader" && (isTLRole(m.role) || isTLRole(m.panel))) ||
      (pf === "rm_tl" && (m.role === "TEAM_LEADER" || m.panel === "rm_tl" || (isTLRole(m.role) && !m.role.includes("COLLECTION") && !m.role.includes("CREDIT")))) ||
      (pf === "collection_tl" && (m.role === "COLLECTION_TEAM_LEADER" || m.panel === "collection_tl")) ||
      (pf === "credit_tl" && (m.role === "CREDIT_TEAM_LEADER" || m.panel === "credit_tl"));
    const matchesBranch = branchFilter === "all" || String(m.branch_id) === String(branchFilter);
    return matchesSearch && matchesPanel && matchesBranch;
  });

  const toggle = async (m: typeof members[0], st: "Active" | "Locked" | "Disabled") => {
    setMembers(p => p.map(item => (item.id === m.id ? { ...item, status: st } : item)));
    const ok = await staffService.updateStatus(m.panel, m.id, st);
    if (ok) {
      showToast(`${m.name} (${m.id}) status set to ${st}`);
    } else {
      showToast(`Failed to update status for ${m.name}`);
      loadStaff();
    }
  };

  const handleOpenEdit = async (m: typeof members[0]) => {
    setEditM(m);
    const initialBranchId = m.branch_id ? String(m.branch_id) : "";
    let initialRole = m.role || "TELECALLER";
    if (m.panel === "collection_tl") initialRole = "COLLECTION_TEAM_LEADER";
    else if (m.panel === "credit_tl") initialRole = "CREDIT_TEAM_LEADER";
    else if (m.panel === "rm_tl") initialRole = "TEAM_LEADER";

    setEditForm({
      name: m.name || "",
      email: m.email || "",
      phone: m.phone === "—" ? "" : m.phone || "",
      role: initialRole,
      branch_id: initialBranchId,
      team_leader_id: m.team_leader_id ? String(m.team_leader_id) : ""
    });

    if (initialBranchId) {
      setLoadingEditTLs(true);
      try {
        const tls = await branchService.getBranchTLs(initialBranchId);
        setEditBranchTLs(tls.filter(t => String(t.id) !== String(m.dbId || m.id)));
      } catch (err) {
        console.error("Failed to load edit TLs:", err);
      } finally {
        setLoadingEditTLs(false);
      }
    } else {
      setEditBranchTLs([]);
    }
  };

  const handleEditBranchSelect = async (bIdStr: string) => {
    setEditForm(f => ({ ...f, branch_id: bIdStr, team_leader_id: "" }));
    if (bIdStr) {
      setLoadingEditTLs(true);
      try {
        const tls = await branchService.getBranchTLs(bIdStr);
        setEditBranchTLs(tls.filter(t => String(t.id) !== String(editM?.dbId || editM?.id)));
      } catch (err) {
        console.error("Failed to load edit TLs:", err);
      } finally {
        setLoadingEditTLs(false);
      }
    } else {
      setEditBranchTLs([]);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editM) return;
    setLoading(true);
    const ok = await staffService.updateProfile(editM.panel, editM.id, {
      name: editForm.name.trim(),
      email: editForm.email.trim(),
      phone: editForm.phone.trim(),
      role: editForm.role,
      branch_id: editForm.branch_id ? Number(editForm.branch_id) : undefined,
      team_leader_id: editForm.team_leader_id ? Number(editForm.team_leader_id) : null
    });
    if (ok) {
      showToast(`Profile updated successfully for ${editForm.name}`);
      setEditM(null);
      await loadStaff();
    } else {
      showToast(`Failed to update profile`);
    }
    setLoading(false);
  };

  // Password Reset (Any Officer)
  const handleOpenResetPass = (m: typeof members[0]) => {
    setResetPassM(m);
    setNewPass(`FriendlySalary@${new Date().getFullYear()}`);
  };

  const handleConfirmResetPass = async () => {
    if (!resetPassM) return;
    if (!newPass.trim()) {
      showToast("Password cannot be empty");
      return;
    }
    setLoading(true);
    const ok = await staffService.resetPassword(resetPassM.panel, resetPassM.id, { password: newPass.trim() });
    if (ok) {
      showToast(`Password reset to '${newPass.trim()}' for ${resetPassM.name}`);
      setResetPassM(null);
    } else {
      showToast(`Failed to reset password for ${resetPassM.name}`);
    }
    setLoading(false);
  };

  const isSelectedRoleBM = form.role === "BRANCH_MANAGER";
  const isSelectedRoleTL = isTLRole(form.role);
  const isStaffRole = !isSelectedRoleBM && !isSelectedRoleTL;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.password.trim()) {
      showToast("Password cannot be empty");
      return;
    }
    if (!form.branch_id) {
      showToast("❌ Please select an Operating Branch first");
      return;
    }
    if (isStaffRole && !form.team_leader_id) {
      showToast("❌ Staff members must be assigned to an active Team Leader in this branch");
      return;
    }

    setLoading(true);
    const selectedBranch = branches.find(b => String(b.id) === String(form.branch_id));
    let targetPanel = "telecaller";
    if (isSelectedRoleBM) targetPanel = "branch_manager";
    else if (form.role === "COLLECTION_TEAM_LEADER") targetPanel = "collection_tl";
    else if (form.role === "CREDIT_TEAM_LEADER") targetPanel = "credit_tl";
    else if (isSelectedRoleTL) targetPanel = "rm_tl";
    else targetPanel = form.role.toLowerCase();

    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      role: form.role,
      panel: targetPanel,
      branch_id: Number(form.branch_id),
      team_leader_id: form.team_leader_id ? Number(form.team_leader_id) : null,
      branch_manager_id: selectedBranch?.manager_id || null,
      password: form.password.trim()
    };

    const res = await staffService.createEmployee(payload);
    if (res.success) {
      await loadStaff();
      setCreateModal(false);
      showToast(`✅ ${form.name} provisioned successfully in ${selectedBranch?.name || "Branch"}`);
      setForm({
        name: "",
        email: "",
        phone: "",
        role: "TELECALLER",
        branch_id: "",
        team_leader_id: "",
        password: `FriendlySalary@${new Date().getFullYear()}`
      });
      setBranchTLs([]);
    } else {
      showToast(`❌ ${res.message || "Failed to provision employee"}`);
    }
    setLoading(false);
  };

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
            padding: "10px 18px",
            borderRadius: 8,
            fontSize: "0.8125rem",
            fontWeight: 600,
            boxShadow: "0 10px 25px rgba(0,0,0,0.25)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            gap: 8,
            animation: "fadeIn 0.2s ease-out"
          }}
        >
          <span>✓</span>
          <span>{toastMsg}</span>
        </div>
      )}

      {/* KPI Stats */}
      <div className="kpi-grid-4" style={{ marginBottom: 16 }}>
        <KPI label="Total Personnel" value={String(members.length)} icon="👥" color="#0f766e" />
        <KPI label="Active Staff" value={String(members.filter(m => m.status === "Active").length)} icon="✅" color="#059669" />
        <KPI label="Operating Branches" value={String(branches.length)} icon="🏢" color="#2563EB" />
        <KPI 
          label="Team Leaders & BMs" 
          value={String(members.filter(m => m.role === "BRANCH_MANAGER" || m.role === "TEAM_LEADER").length)} 
          icon="🛡️" 
          color="#7C3AED" 
        />
      </div>

      {/* Filter and Action Bar */}
      <div
        className="card"
        style={{
          padding: "12px 16px",
          marginBottom: 16,
          display: "flex",
          gap: 10,
          alignItems: "center",
          flexWrap: "wrap",
          background: "#FFFFFF",
        }}
      >
        <div style={{ position: "relative", flex: "1 1 220px", minWidth: 0 }}>
          <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94A3B8", fontSize: "0.85rem" }}>🔍</span>
          <input
            className="input"
            style={{ paddingLeft: 30 }}
            placeholder="Search by name, ID, email, branch…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        {/* Filter by Branch */}
        <select
          className="select"
          style={{ width: "auto", minWidth: 160, flex: "1 1 160px" }}
          value={branchFilter}
          onChange={e => setBranchFilter(e.target.value)}
        >
          <option value="all">All Branches (5 Units)</option>
          {branches.map(b => (
            <option key={b.id} value={b.id}>
              {b.name} [{b.code}]
            </option>
          ))}
        </select>

        {/* Filter by Role / Panel */}
        <select
          className="select"
          style={{ width: "auto", minWidth: 150, flex: "1 1 150px" }}
          value={pf}
          onChange={e => setPf(e.target.value)}
        >
          <option value="all">All Roles & Units</option>
          {PANELS.map(p => (
            <option key={p} value={p}>
              {PLABEL[p]}
            </option>
          ))}
        </select>

        <button
          className="btn btn-primary btn-md"
          style={{ padding: "8px 16px" }}
          onClick={() => {
            setCreateModal(true);
            if (branches.length > 0 && !form.branch_id) {
              handleBranchSelectInModal(String(branches[0].id));
            }
          }}
        >
          ＋ Add New Staff
        </button>
      </div>

      {/* Employee Master Table */}
      <div className="card" style={{ overflow: "hidden" }}>
        <div className="table-responsive">
          <table className="admin-table">
            <thead>
              <tr>
                <th style={{ width: 100 }}>Staff ID</th>
                <th style={{ width: 150 }}>Staff Name</th>
                <th style={{ width: 130 }}>Branch</th>
                <th style={{ width: 120 }}>Role / Unit</th>
                <th style={{ width: 140 }}>Reporting TL / BM</th>
                <th style={{ minWidth: 180 }}>Email & Phone</th>
                <th style={{ width: 85, textAlign: "center" }}>Leads</th>
                <th style={{ width: 85, textAlign: "center" }}>Done</th>
                <th style={{ width: 85 }}>Status</th>
                <th style={{ textAlign: "right", minWidth: 230, paddingRight: 16 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(m => {
                const isBM = m.role === "BRANCH_MANAGER";
                const isTL = isTLRole(m.role) || isTLRole(m.panel);
                const isCollectionTL = m.role === "COLLECTION_TEAM_LEADER" || m.panel === "collection_tl";
                const isCreditTL = m.role === "CREDIT_TEAM_LEADER" || m.panel === "credit_tl";
                const isSanctionTL = m.role === "SANCTION_TEAM_LEADER" || m.panel === "sanction_tl";
                const isRMTL = isTL && !isCollectionTL && !isCreditTL && !isSanctionTL;

                let roleLabel = PLABEL[m.panel] || m.role || m.panel;
                if (isCollectionTL) roleLabel = "⚖️ Collection TL";
                else if (isCreditTL) roleLabel = "🔍 Credit TL";
                else if (isSanctionTL) roleLabel = "🏛️ Sanction TL";
                else if (isRMTL) roleLabel = "🛡️ Telecaller TL";
                return (
                  <tr key={m.id}>
                    <td>
                      <span
                        className="mono"
                        style={{
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          color: isBM ? "#7C3AED" : isTL ? "#2563EB" : "#0f766e",
                          background: isBM ? "#F5F3FF" : isTL ? "#EFF6FF" : "#f0fdfa",
                          padding: "3px 6px",
                          borderRadius: 6,
                          border: isBM ? "1px solid #DDD6FE" : isTL ? "1px solid #BFDBFE" : "1px solid #99f6e4",
                          whiteSpace: "nowrap"
                        }}
                      >
                        {m.id}
                      </span>
                    </td>
                    <td>
                      <div style={{ fontWeight: 700, color: "#0F172A", whiteSpace: "nowrap" }}>
                        {isBM && "👑 "}
                        {isCollectionTL && "⚖️ "}
                        {isCreditTL && "🔍 "}
                        {isSanctionTL && "🏛️ "}
                        {isRMTL && "🛡️ "}
                        {m.name}
                      </div>
                      <div style={{ fontSize: "0.6875rem", color: "#94A3B8", whiteSpace: "nowrap" }}>Joined: {m.joined}</div>
                    </td>
                    <td>
                      {m.branch_name ? (
                        <div>
                          <div style={{ fontWeight: 700, fontSize: "0.78rem", color: "#0F172A", whiteSpace: "nowrap" }}>
                            {m.branch_name}
                          </div>
                          <span
                            className="mono"
                            style={{
                              fontSize: "0.6875rem",
                              fontWeight: 700,
                              color: "#0F766E",
                              background: "#F0FDFA",
                              padding: "1px 5px",
                              borderRadius: 4
                            }}
                          >
                            {m.branch_code || "—"}
                          </span>
                        </div>
                      ) : (
                        <span style={{ fontSize: "0.72rem", color: "#94A3B8" }}>Unassigned</span>
                      )}
                    </td>
                    <td>
                      <span
                        style={{
                          fontSize: "0.72rem",
                          fontWeight: 700,
                          color: isBM ? "#6D28D9" : isTL ? "#1D4ED8" : "#334155",
                          background: isBM ? "#EDE9FE" : isTL ? "#DBEAFE" : "#F1F5F9",
                          padding: "3px 8px",
                          borderRadius: 5,
                          whiteSpace: "nowrap"
                        }}
                      >
                        {roleLabel}
                      </span>
                    </td>
                    <td>
                      {isBM ? (
                        <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#7C3AED" }}>
                          Branch Head
                        </span>
                      ) : isTL ? (
                        <div>
                          <div style={{ fontSize: "0.72rem", color: "#64748B" }}>BM:</div>
                          <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#0F172A" }}>
                            {m.branch_manager_name || "—"}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div style={{ fontSize: "0.72rem", color: "#64748B" }}>TL:</div>
                          <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "#2563EB" }}>
                            {m.team_leader_name || "—"}
                          </div>
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ fontSize: "0.78125rem", color: "#1E293B", wordBreak: "break-all" }}>{m.email}</div>
                      <div className="mono" style={{ fontSize: "0.7rem", color: "#64748B", whiteSpace: "nowrap" }}>
                        📞 {m.phone}
                      </div>
                    </td>
                    <td style={{ textAlign: "center", fontWeight: 700 }} className="mono">
                      {m.cases}
                    </td>
                    <td style={{ textAlign: "center", fontWeight: 700, color: "#059669" }} className="mono">
                      {m.closed}
                    </td>
                    <td>
                      <Bdg t={m.status} />
                    </td>
                    <td style={{ textAlign: "right", paddingRight: 16 }}>
                      <div style={{ display: "inline-flex", gap: 5, justifyContent: "flex-end", alignItems: "center", whiteSpace: "nowrap" }}>
                        {m.status === "Active" ? (
                          <button
                            className="btn btn-ghost btn-xs"
                            style={{ color: "#D97706", fontWeight: 600, background: "#FFFBEB", border: "1px solid #FDE68A" }}
                            onClick={() => toggle(m, "Locked")}
                            title="Block Staff Access"
                          >
                            🔒 Block
                          </button>
                        ) : (
                          <button
                            className="btn btn-ghost btn-xs"
                            style={{ color: "#059669", fontWeight: 600, background: "#ECFDF5", border: "1px solid #A7F3D0" }}
                            onClick={() => toggle(m, "Active")}
                            title="Unblock Staff"
                          >
                            ✓ Unblock
                          </button>
                        )}
                        <button
                          className="btn btn-ghost btn-xs"
                          style={{ color: "#0f766e", fontWeight: 600, background: "#f0fdfa", border: "1px solid #99f6e4" }}
                          onClick={() => handleOpenEdit(m)}
                          title="Edit Staff Profile"
                        >
                          ✏️ Edit
                        </button>
                        <button
                          className="btn btn-ghost btn-xs"
                          style={{
                            color: "#475569",
                            fontWeight: 600,
                            background: "#F8FAFC",
                            border: "1px solid #E2E8F0"
                          }}
                          onClick={() => handleOpenResetPass(m)}
                          title="Change Login Password"
                        >
                          🔑 Pass
                        </button>
                        <button
                          className="btn btn-ghost btn-xs"
                          style={{
                            color: "#DC2626",
                            fontWeight: 600,
                            background: "#FEF2F2",
                            border: "1px solid #FECACA",
                          }}
                          onClick={() => setDeleteM(m)}
                          title="Delete Staff Member"
                        >
                          🗑️ Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Provision Modal with Strict Hierarchical Assignment */}
      {createModal && (
        <Modal title="Provision New Personnel (Branch Hierarchy)" onClose={() => setCreateModal(false)} w="520px">
          <form onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Full Name *</label>
              <input
                className="input"
                required
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Ramesh Kumar"
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div className="form-group">
                <label className="form-label">Email Address *</label>
                <input
                  className="input"
                  type="email"
                  required
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  placeholder="ramesh@friendlysalary.com"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Phone Number *</label>
                <input
                  className="input"
                  type="tel"
                  required
                  value={form.phone}
                  onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                  placeholder="9876543210"
                />
              </div>
            </div>

            {/* Role Selection */}
            <div className="form-group">
              <label className="form-label">Select Role / Position *</label>
              <select
                className="select"
                value={form.role}
                onChange={e => handleRoleSelectInModal(e.target.value)}
              >
                {ROLE_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Team Leader Department / Function Selector */}
            {isSelectedRoleTL && (
              <div className="form-group" style={{ background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 8, padding: "10px 12px" }}>
                <label className="form-label" style={{ color: "#166534", fontWeight: 700, marginBottom: 6 }}>
                  Select Team Leader Track / Department *
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                  {[
                    { id: "TEAM_LEADER", label: "🛡️ Telecaller / RM TL", desc: "Sourcing & Calling" },
                    { id: "COLLECTION_TEAM_LEADER", label: "⚖️ Collection TL", desc: "Recovery & Calls" },
                    { id: "CREDIT_TEAM_LEADER", label: "🔍 Credit TL", desc: "Underwriting & FCU" },
                  ].map(tlOpt => {
                    const active = form.role === tlOpt.id;
                    return (
                      <button
                        key={tlOpt.id}
                        type="button"
                        onClick={() => setForm(f => ({ ...f, role: tlOpt.id }))}
                        style={{
                          padding: "8px 6px",
                          borderRadius: 6,
                          border: active ? "2px solid #16A34A" : "1px solid #CBD5E1",
                          background: active ? "#DCFCE7" : "#FFFFFF",
                          color: active ? "#14532D" : "#334155",
                          fontWeight: active ? 700 : 500,
                          fontSize: "0.75rem",
                          cursor: "pointer",
                          textAlign: "center"
                        }}
                      >
                        <div>{tlOpt.label}</div>
                        <div style={{ fontSize: "0.65rem", color: active ? "#15803D" : "#64748B", marginTop: 2 }}>{tlOpt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 1: Branch Selection */}
            <div className="form-group">
              <label className="form-label">
                Step 1: Select Operating Branch *
              </label>
              <select
                className="select"
                required
                value={form.branch_id}
                onChange={e => handleBranchSelectInModal(e.target.value)}
              >
                <option value="">-- Choose Branch --</option>
                {branches.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.name} [{b.code}] — {b.city} (Manager: {b.manager_name || "None"})
                  </option>
                ))}
              </select>
            </div>

            {/* Step 2: Team Leader Selection for Staff */}
            {isStaffRole && (
              <div className="form-group">
                <label className="form-label">
                  Step 2: Assign Reporting Team Leader (TL) *
                </label>
                {loadingTLs ? (
                  <div style={{ fontSize: "0.78rem", color: "#64748B", padding: "6px 0" }}>
                    Loading Team Leaders for this branch…
                  </div>
                ) : branchTLs.length === 0 ? (
                  <div
                    style={{
                      background: "#FFFBEB",
                      border: "1px solid #FDE68A",
                      borderRadius: 6,
                      padding: "8px 12px",
                      fontSize: "0.78rem",
                      color: "#B45309"
                    }}
                  >
                    ⚠️ No Team Leaders found in this branch! Please create a <strong>Team Leader</strong> for this branch first before adding staff members.
                  </div>
                ) : (
                  <select
                    className="select"
                    required
                    value={form.team_leader_id}
                    onChange={e => setForm(f => ({ ...f, team_leader_id: e.target.value }))}
                  >
                    <option value="">-- Choose Assigned Team Leader --</option>
                    {branchTLs.map(tl => {
                      const isCol = tl.role === "COLLECTION_TEAM_LEADER";
                      const isCred = tl.role === "CREDIT_TEAM_LEADER";
                      const deptTag = isCol ? "[Collection TL]" : isCred ? "[Credit TL]" : "[RM/Telecaller TL]";
                      return (
                        <option key={tl.id} value={tl.id}>
                          {isCol ? "⚖️" : isCred ? "🔍" : "🛡️"} {tl.name} ({tl.email}) — {deptTag}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
            )}

            {/* Informative Note for BM */}
            {isSelectedRoleBM && (
              <div
                style={{
                  background: "#F5F3FF",
                  border: "1px solid #DDD6FE",
                  borderRadius: 6,
                  padding: "8px 12px",
                  fontSize: "0.78rem",
                  color: "#6D28D9"
                }}
              >
                👑 <strong>Branch Manager Authority:</strong> This user will be designated as the Branch Manager for the selected branch. All TLs and staff in this branch will operate under this BM.
              </div>
            )}

            {/* Informative Note for TL */}
            {isSelectedRoleTL && (
              <div
                style={{
                  background: "#EFF6FF",
                  border: "1px solid #BFDBFE",
                  borderRadius: 6,
                  padding: "8px 12px",
                  fontSize: "0.78rem",
                  color: "#1E40AF"
                }}
              >
                🛡️ <strong>Team Leader Hierarchy:</strong> This TL will automatically be linked to the Branch Manager of the selected branch. Subordinate telecallers and staff can then be created under this TL.
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Initial Login Password *</label>
              <input
                className="input mono"
                required
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                placeholder="e.g. FriendlySalary@2026"
              />
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 4 }}>
                <span style={{ fontSize: "0.72rem", color: "#64748B" }}>Presets:</span>
                {[`FriendlySalary@${new Date().getFullYear()}`, "Admin@123", "Pass@123456"].map(p => (
                  <button
                    key={p}
                    type="button"
                    className="btn btn-ghost btn-xs mono"
                    style={{ padding: "1px 6px", fontSize: "0.6875rem" }}
                    onClick={() => setForm(f => ({ ...f, password: p }))}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCreateModal(false)}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={loading || (isStaffRole && (!form.team_leader_id || branchTLs.length === 0))}
              >
                {loading ? "Creating…" : "Save Personnel"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Profile Modal */}
      {editM && (
        <Modal title={`Edit Staff Details — ${editM.name}`} onClose={() => setEditM(null)} w="520px">
          <form onSubmit={handleSaveEdit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input
                className="input"
                required
                value={editForm.name}
                onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))}
                placeholder="Official Name"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Email Address</label>
              <input
                className="input"
                type="email"
                required
                value={editForm.email}
                onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))}
                placeholder="Official Email"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Phone Number</label>
              <input
                className="input"
                value={editForm.phone}
                onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))}
                placeholder="Phone Number"
              />
            </div>

            {/* Edit Role */}
            <div className="form-group">
              <label className="form-label">Designated Role / Position</label>
              <select
                className="select"
                value={editForm.role}
                onChange={e => setEditForm(f => ({ ...f, role: e.target.value }))}
              >
                {ROLE_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Edit TL Track if TL */}
            {isTLRole(editForm.role) && (
              <div className="form-group" style={{ background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: 8, padding: "10px 12px" }}>
                <label className="form-label" style={{ color: "#166534", fontWeight: 700, marginBottom: 6 }}>
                  Select Team Leader Track / Department *
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
                  {[
                    { id: "TEAM_LEADER", label: "🛡️ Telecaller / RM TL", desc: "Sourcing & Calling" },
                    { id: "COLLECTION_TEAM_LEADER", label: "⚖️ Collection TL", desc: "Recovery & Calls" },
                    { id: "CREDIT_TEAM_LEADER", label: "🔍 Credit TL", desc: "Underwriting & FCU" },
                  ].map(tlOpt => {
                    const active = editForm.role === tlOpt.id;
                    return (
                      <button
                        key={tlOpt.id}
                        type="button"
                        onClick={() => setEditForm(f => ({ ...f, role: tlOpt.id }))}
                        style={{
                          padding: "8px 6px",
                          borderRadius: 6,
                          border: active ? "2px solid #16A34A" : "1px solid #CBD5E1",
                          background: active ? "#DCFCE7" : "#FFFFFF",
                          color: active ? "#14532D" : "#334155",
                          fontWeight: active ? 700 : 500,
                          fontSize: "0.75rem",
                          cursor: "pointer",
                          textAlign: "center"
                        }}
                      >
                        <div>{tlOpt.label}</div>
                        <div style={{ fontSize: "0.65rem", color: active ? "#15803D" : "#64748B", marginTop: 2 }}>{tlOpt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Edit Branch */}
            <div className="form-group">
              <label className="form-label">Assigned Branch</label>
              <select
                className="select"
                value={editForm.branch_id}
                onChange={e => handleEditBranchSelect(e.target.value)}
              >
                <option value="">-- No Branch Assigned --</option>
                {branches.map(b => (
                  <option key={b.id} value={b.id}>
                    {b.name} [{b.code}] — {b.city}
                  </option>
                ))}
              </select>
            </div>

            {/* Edit Reporting TL (for non-BM & non-TL) */}
            {editForm.role !== "BRANCH_MANAGER" && !isTLRole(editForm.role) && (
              <div className="form-group">
                <label className="form-label">Reporting Team Leader (TL)</label>
                {loadingEditTLs ? (
                  <div style={{ fontSize: "0.78rem", color: "#64748B" }}>Loading TLs…</div>
                ) : (
                  <select
                    className="select"
                    value={editForm.team_leader_id}
                    onChange={e => setEditForm(f => ({ ...f, team_leader_id: e.target.value }))}
                  >
                    <option value="">-- No Team Leader Assigned --</option>
                    {editBranchTLs.map(tl => {
                      const isCol = tl.role === "COLLECTION_TEAM_LEADER";
                      const isCred = tl.role === "CREDIT_TEAM_LEADER";
                      const deptTag = isCol ? "[Collection TL]" : isCred ? "[Credit TL]" : "[RM/Telecaller TL]";
                      return (
                        <option key={tl.id} value={tl.id}>
                          {isCol ? "⚖️" : isCred ? "🔍" : "🛡️"} {tl.name} ({tl.email}) — {deptTag}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
            )}

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditM(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
                {loading ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Reset Password Modal */}
      {resetPassM && (
        <Modal
          title={`Change Password — ${resetPassM.name}`}
          onClose={() => setResetPassM(null)}
          w="450px"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={{ color: "#475569", fontSize: "0.8125rem", margin: 0 }}>
              Enter a new login password for <strong>{resetPassM.name}</strong> ({resetPassM.email}).
            </p>

            <div className="form-group">
              <label className="form-label">New Password</label>
              <input
                className="input mono"
                type="text"
                value={newPass}
                onChange={e => setNewPass(e.target.value)}
                placeholder="e.g. FriendlySalary@2026"
                required
              />
            </div>

            <div style={{ display: "flex", gap: 5, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: "0.72rem", color: "#64748B" }}>Presets:</span>
              {[`FriendlySalary@${new Date().getFullYear()}`, "Admin@123", "Pass@123456"].map(p => (
                <button
                  key={p}
                  type="button"
                  className="btn btn-ghost btn-xs mono"
                  style={{ padding: "1px 6px", fontSize: "0.6875rem" }}
                  onClick={() => setNewPass(p)}
                >
                  {p}
                </button>
              ))}
            </div>

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setResetPassM(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={loading || !newPass.trim()}
                onClick={handleConfirmResetPass}
              >
                {loading ? "Updating…" : "Save New Password"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {deleteM && (
        <Modal
          title={`Delete Staff Member — ${deleteM.name}`}
          onClose={() => !deleting && setDeleteM(null)}
          w="480px"
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div
              style={{
                background: "#FEF2F2",
                border: "1px solid #FECACA",
                borderRadius: 8,
                padding: "10px 14px",
                display: "flex",
                alignItems: "flex-start",
                gap: 10,
                color: "#991B1B",
                fontSize: "0.8125rem",
              }}
            >
              <span style={{ fontSize: "1.2rem" }}>⚠️</span>
              <div>
                <strong>Warning: Permanent Deletion</strong>
                <p style={{ margin: "2px 0 0", fontSize: "0.75rem", color: "#B91C1C", lineHeight: 1.4 }}>
                  This will permanently delete <strong>{deleteM.name}</strong> from the{" "}
                  <strong>{PLABEL[deleteM.panel] || deleteM.panel}</strong> team. Their login access
                  will be removed immediately.
                </p>
              </div>
            </div>

            <div
              style={{
                background: "#F8FAFC",
                border: "1px solid #E2E8F0",
                borderRadius: 8,
                padding: "10px 12px",
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
                fontSize: "0.78rem",
              }}
            >
              <div>
                <span style={{ color: "#64748B" }}>Staff ID:</span>
                <div style={{ fontWeight: 800, color: "#0F172A", marginTop: 1 }}>{deleteM.id}</div>
              </div>
              <div>
                <span style={{ color: "#64748B" }}>Branch:</span>
                <div style={{ fontWeight: 800, color: "#0f766e", marginTop: 1 }}>
                  {deleteM.branch_name || "Unassigned"}
                </div>
              </div>
              <div>
                <span style={{ color: "#64748B" }}>Email Address:</span>
                <div style={{ fontWeight: 700, color: "#0F172A", marginTop: 1, wordBreak: "break-all" }}>
                  {deleteM.email}
                </div>
              </div>
              <div>
                <span style={{ color: "#64748B" }}>Phone Number:</span>
                <div style={{ fontWeight: 700, color: "#0F172A", marginTop: 1 }}>{deleteM.phone}</div>
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 6 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={deleting}
                onClick={() => setDeleteM(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={deleting}
                onClick={handleConfirmDelete}
                style={{
                  background: "#DC2626",
                  color: "#FFFFFF",
                  fontWeight: 700,
                  border: "none",
                  boxShadow: "0 2px 6px rgba(220, 38, 38, 0.25)",
                  cursor: deleting ? "not-allowed" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                {deleting ? "Deleting…" : "🗑️ Yes, Delete Staff"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default UsersPage;
