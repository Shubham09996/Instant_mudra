import React, { useState } from "react";
import { Modal } from "../common/Modal";
import authService, { AdminUser } from "../../services/authService";

interface AdminProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  adminUser: AdminUser | null;
  onLogout: () => void;
  onProfileUpdated?: (user: AdminUser) => void;
}

export function AdminProfileModal({
  isOpen,
  onClose,
  adminUser,
  onLogout,
  onProfileUpdated,
}: AdminProfileModalProps) {
  const [tab, setTab] = useState<"profile" | "security" | "permissions">("profile");

  // Profile Edit State
  const [name, setName] = useState(adminUser?.name || "Branch Manager");
  const [username, setUsername] = useState(adminUser?.username || "branchmanager");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passSaving, setPassSaving] = useState(false);
  const [passMsg, setPassMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  if (!isOpen) return null;

  const adminName = adminUser?.name || "Branch Manager";
  const adminEmail = adminUser?.email || "branchmanager@friendlysalary.com";
  const initials =
    adminName
      .split(" ")
      .map(w => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "BM";

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMsg(null);
    try {
      const res = await authService.updateProfile({ name, username });
      if (res.success) {
        setProfileMsg({ type: "success", text: "Profile details updated successfully!" });
        if (res.admin && onProfileUpdated) {
          onProfileUpdated(res.admin);
        }
      } else {
        setProfileMsg({ type: "error", text: res.message || "Failed to update profile." });
      }
    } catch (err: any) {
      setProfileMsg({ type: "error", text: err.message || "An error occurred." });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setPassMsg({ type: "error", text: "New password must be at least 6 characters long." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassMsg({ type: "error", text: "New password and confirmation do not match." });
      return;
    }

    setPassSaving(true);
    setPassMsg(null);
    try {
      const res = await authService.changePassword(currentPassword, newPassword);
      if (res.success) {
        setPassMsg({ type: "success", text: "Password changed successfully!" });
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        setPassMsg({ type: "error", text: res.message || "Failed to change password." });
      }
    } catch (err: any) {
      setPassMsg({ type: "error", text: err.message || "An error occurred." });
    } finally {
      setPassSaving(false);
    }
  };

  return (
    <Modal title="Branch Manager Profile & Security" onClose={onClose} maxWidth={560}>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {/* Profile Card Header Banner */}
        <div
          style={{
            background: "linear-gradient(135deg, #091024 0%, #0B132B 50%, #080E20 100%)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
            borderRadius: 12,
            padding: "16px 18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, flexWrap: "wrap" }}>
            <div
              style={{
                position: "relative",
                width: 44,
                height: 44,
                borderRadius: "50%",
                background: "linear-gradient(135deg, #4F46E5 0%, #4338CA 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                color: "#FFFFFF",
                fontSize: "1rem",
                boxShadow: "0 2px 10px rgba(79, 70, 229, 0.35)",
                border: "2px solid rgba(255,255,255,0.2)",
                flexShrink: 0,
              }}
            >
              {initials}
              <span
                style={{
                  position: "absolute",
                  bottom: 1,
                  right: 1,
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  background: "#10B981",
                  border: "2px solid #091024",
                }}
              />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ color: "#FFFFFF", fontWeight: 800, fontSize: "1rem" }}>
                  {adminName}
                </span>
                <span
                  style={{
                    background: "rgba(79, 70, 229, 0.15)",
                    color: "#A5B4FC",
                    border: "1px solid rgba(129, 140, 248, 0.3)",
                    fontSize: "0.625rem",
                    fontWeight: 800,
                    padding: "2px 6px",
                    borderRadius: 4,
                    textTransform: "uppercase",
                  }}
                >
                  {adminUser?.role ? adminUser.role.toUpperCase() : "MANAGER"}
                </span>
              </div>
              <div style={{ color: "#94A3B8", fontSize: "0.75rem", fontFamily: "var(--mono)", marginTop: 2, wordBreak: "break-all" }}>
                {adminEmail}
              </div>
            </div>
          </div>

          <button
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="btn btn-danger-soft btn-sm"
            style={{
              padding: "5px 11px",
              fontSize: "0.75rem",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 4,
              flexShrink: 0,
            }}
            title="Logout Manager Session"
          >
            <span>⎋</span>
            <span>Logout</span>
          </button>
        </div>

        {/* Tab Navigation */}
        <div
          className="tabs-scroll"
          style={{
            display: "flex",
            borderBottom: "1px solid #E2E8F0",
            background: "#F8FAFC",
            borderRadius: 8,
            padding: 3,
            gap: 4,
            overflowX: "auto",
          }}
        >
          <button
            type="button"
            className="tab"
            style={{
              flex: 1,
              padding: "7px 12px",
              borderRadius: 6,
              fontSize: "0.78125rem",
              fontWeight: 600,
              background: tab === "profile" ? "#FFFFFF" : "transparent",
              color: tab === "profile" ? "#4F46E5" : "#64748B",
              border: tab === "profile" ? "1px solid #C7D2FE" : "none",
              boxShadow: tab === "profile" ? "0 1px 2px rgba(0,0,0,0.04)" : "none",
              cursor: "pointer",
            }}
            onClick={() => setTab("profile")}
          >
            👤 Profile &amp; Account
          </button>
          <button
            type="button"
            className="tab"
            style={{
              flex: 1,
              padding: "7px 12px",
              borderRadius: 6,
              fontSize: "0.78125rem",
              fontWeight: 600,
              background: tab === "security" ? "#FFFFFF" : "transparent",
              color: tab === "security" ? "#4F46E5" : "#64748B",
              border: tab === "security" ? "1px solid #C7D2FE" : "none",
              boxShadow: tab === "security" ? "0 1px 2px rgba(0,0,0,0.04)" : "none",
              cursor: "pointer",
            }}
            onClick={() => setTab("security")}
          >
            🔒 Password &amp; Security
          </button>
          <button
            type="button"
            className="tab"
            style={{
              flex: 1,
              padding: "7px 12px",
              borderRadius: 6,
              fontSize: "0.78125rem",
              fontWeight: 600,
              background: tab === "permissions" ? "#FFFFFF" : "transparent",
              color: tab === "permissions" ? "#4F46E5" : "#64748B",
              border: tab === "permissions" ? "1px solid #C7D2FE" : "none",
              boxShadow: tab === "permissions" ? "0 1px 2px rgba(0,0,0,0.04)" : "none",
              cursor: "pointer",
            }}
            onClick={() => setTab("permissions")}
          >
            🛡️ Role Permissions
          </button>
        </div>

        {/* Tab 1: Profile & Account Details */}
        {tab === "profile" && (
          <form onSubmit={handleSaveProfile}>
            {profileMsg && (
              <div
                style={{
                  padding: "9px 12px",
                  borderRadius: 7,
                  fontSize: "0.78125rem",
                  fontWeight: 600,
                  marginBottom: 12,
                  background: profileMsg.type === "success" ? "#ECFDF5" : "#FEF2F2",
                  color: profileMsg.type === "success" ? "#059669" : "#DC2626",
                  border: `1px solid ${profileMsg.type === "success" ? "#A7F3D0" : "#FECACA"}`,
                }}
              >
                {profileMsg.type === "success" ? "✓ " : "✕ "}
                {profileMsg.text}
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 12, marginBottom: 12 }}>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#475569", marginBottom: 5 }}>
                  Display Name
                </label>
                <input
                  type="text"
                  className="input"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  required
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#475569", marginBottom: 5 }}>
                  Username
                </label>
                <input
                  type="text"
                  className="input mono"
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  required
                />
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#475569", marginBottom: 5 }}>
                Registered Email (Primary Identity)
              </label>
              <input
                type="email"
                className="input mono"
                value={adminEmail}
                disabled
              />
              <div style={{ fontSize: "0.7rem", color: "#94A3B8", marginTop: 4 }}>
                Email identifier is verified in the system authentication table.
              </div>
            </div>

            {/* Account Metadata Grid */}
            <div
              style={{
                background: "#F8FAFC",
                border: "1px solid #E2E8F0",
                borderRadius: 9,
                padding: "12px 14px",
                marginBottom: 14,
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))",
                gap: 10,
                fontSize: "0.78rem",
              }}
            >
              <div>
                <div style={{ color: "#64748B", fontSize: "0.6875rem", fontWeight: 700 }}>DATABASE ID</div>
                <div className="mono" style={{ fontWeight: 800, color: "#0F172A", marginTop: 2 }}>
                  MGR-#{adminUser?.id || 4}
                </div>
              </div>
              <div>
                <div style={{ color: "#64748B", fontSize: "0.6875rem", fontWeight: 700 }}>SYSTEM ROLE</div>
                <div style={{ fontWeight: 800, color: "#2563EB", marginTop: 2 }}>
                  {adminUser?.role ? adminUser.role.toUpperCase() : "MANAGER"}
                </div>
              </div>
              <div>
                <div style={{ color: "#64748B", fontSize: "0.6875rem", fontWeight: 700 }}>SESSION STATUS</div>
                <div style={{ fontWeight: 800, color: "#059669", marginTop: 2 }}>
                  ● Active &amp; Verified
                </div>
              </div>
              <div>
                <div style={{ color: "#64748B", fontSize: "0.6875rem", fontWeight: 700 }}>SECURITY LEVEL</div>
                <div style={{ fontWeight: 800, color: "#7C3AED", marginTop: 2 }}>
                  Tier 1 Master Key
                </div>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
                Close
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={profileSaving}
              >
                {profileSaving ? "Saving..." : "Save Profile Changes"}
              </button>
            </div>
          </form>
        )}

        {/* Tab 2: Password & Security */}
        {tab === "security" && (
          <form onSubmit={handleSavePassword}>
            {passMsg && (
              <div
                style={{
                  padding: "9px 12px",
                  borderRadius: 7,
                  fontSize: "0.78125rem",
                  fontWeight: 600,
                  marginBottom: 12,
                  background: passMsg.type === "success" ? "#ECFDF5" : "#FEF2F2",
                  color: passMsg.type === "success" ? "#059669" : "#DC2626",
                  border: `1px solid ${passMsg.type === "success" ? "#A7F3D0" : "#FECACA"}`,
                }}
              >
                {passMsg.type === "success" ? "✓ " : "✕ "}
                {passMsg.text}
              </div>
            )}

            <div style={{ marginBottom: 12 }}>
              <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#475569", marginBottom: 5 }}>
                Current Password
              </label>
              <input
                type="password"
                className="input"
                placeholder="Enter current password..."
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 12, marginBottom: 14 }}>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#475569", marginBottom: 5 }}>
                  New Password
                </label>
                <input
                  type="password"
                  className="input"
                  placeholder="Min 6 characters..."
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  required
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#475569", marginBottom: 5 }}>
                  Confirm New Password
                </label>
                <input
                  type="password"
                  className="input"
                  placeholder="Re-type new password..."
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <div
              style={{
                background: "#FEF2F2",
                border: "1px solid #FECACA",
                borderRadius: 8,
                padding: "9px 12px",
                marginBottom: 14,
                fontSize: "0.75rem",
                color: "#991B1B",
              }}
            >
              <strong>Security Notice:</strong> Changing your master password will update the encrypted bcrypt credential stored in your MySQL database for <strong>{adminEmail}</strong>.
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={passSaving}
              >
                {passSaving ? "Updating Password..." : "Update Master Password"}
              </button>
            </div>
          </form>
        )}

        {/* Tab 3: Permissions Matrix */}
        {tab === "permissions" && (
          <div>
            <div style={{ fontSize: "0.78rem", color: "#64748B", marginBottom: 10 }}>
              Privileges and authorization matrix currently enabled for your Manager session:
            </div>

            <div
              style={{
                background: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: 9,
                overflow: "hidden",
                fontSize: "0.78rem",
              }}
            >
              {[
                { module: "Calling Team (Telecaller)", level: "Full Access & Lead Controls", badge: "ALL" },
                { module: "Document Check (FCU)", level: "Check ID, Bank Statements & Fraud", badge: "ALL" },
                { module: "Field Visit Team", level: "Address Check & Staff Assign", badge: "ALL" },
                { module: "Loan Approvals (Credit)", level: "Approve Loans & Limit Changes", badge: "ALL" },
                { module: "Accounts & Payouts", level: "Send Money & Check UTR", badge: "ALL" },
                { module: "Staff & Team Management", level: "Add Staff & Reset Password", badge: "ALL" },
                { module: "Settings & System", level: "Full System & Database Control", badge: "ALL" },
              ].map((p, idx) => (
                <div
                  key={p.module}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "9px 12px",
                    borderBottom: idx < 6 ? "1px solid #F1F5F9" : "none",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ color: "#059669", fontWeight: 800 }}>✓</span>
                    <span style={{ fontWeight: 700, color: "#0F172A" }}>{p.module}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ color: "#64748B" }}>{p.level}</span>
                    <span
                      style={{
                        background: "#EFF6FF",
                        color: "#2563EB",
                        fontWeight: 700,
                        fontSize: "0.625rem",
                        padding: "2px 6px",
                        borderRadius: 4,
                        border: "1px solid #DBEAFE",
                      }}
                    >
                      {p.badge}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
