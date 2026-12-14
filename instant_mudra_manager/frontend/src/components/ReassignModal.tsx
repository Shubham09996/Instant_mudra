import React, { useState } from 'react';
import { StaffMember, ReassignModalData } from '../types';
import api from '../services/api';

export function ReassignModal({
  data,
  staffList,
  onClose,
  onSuccess,
}: {
  data: ReassignModalData;
  staffList: StaffMember[];
  onClose: () => void;
  onSuccess: (msg: string) => void;
}) {
  const [selectedOfficerId, setSelectedOfficerId] = useState<string>("");
  const [reason, setReason] = useState<string>("Load balancing & queue reallocation");
  const [submitting, setSubmitting] = useState(false);

  if (!data.isOpen) return null;

  const filteredStaff = staffList.filter(s => s.panel === data.panel);

  const getPanelLabel = () => {
    switch (data.panel) {
      case "telecaller": return "Telecaller";
      case "fcu": return "FCU Verification Officer";
      case "credit": return "Credit Underwriter";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOfficerId) {
      alert("Please select a destination officer to assign.");
      return;
    }

    setSubmitting(true);
    try {
      const targetOfficer = filteredStaff.find(s => s.id === selectedOfficerId || String(s.dbId) === selectedOfficerId) || selectedOfficerId;
      const res = await api.reassign(data.panel, {
        fromOfficer: data.currentOfficerId || data.currentOfficerName || "Current",
        toOfficer: targetOfficer,
        justification: reason,
        caseId: data.caseId || null,
      });

      if (res.success) {
        onSuccess(data.caseId ? `✅ Lead / Case #${data.caseId} successfully reassigned!` : `✅ Queue successfully reassigned!`);
        onClose();
      } else {
        alert("Failed to reassign. Please check connection.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const quickReasons = [
    "Load balancing & queue reallocation",
    "Assigned officer on leave / unavailable",
    "High priority case fast-track",
    "Customer requested language reassignment",
  ];

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid #E2E8F0",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 18 }}>👤</span>
            <div>
              <div style={{ fontSize: "0.9375rem", fontWeight: 800, color: "#0F172A" }}>
                {data.caseId ? `Reassign Case: ${data.caseTitle || data.caseId}` : `Reassign ${getPanelLabel()} Queue`}
              </div>
              <div style={{ fontSize: "0.72rem", color: "#64748B" }}>
                Manager Assignment Override
              </div>
            </div>
          </div>
          <button onClick={onClose} className="btn btn-ghost btn-sm" style={{ width: 28, height: 28, padding: 0, borderRadius: "50%" }}>
            ✕
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} style={{ padding: 20 }}>
          {data.caseId && (
            <div
              style={{
                background: "#EFF6FF",
                border: "1px solid #DBEAFE",
                borderRadius: 8,
                padding: "10px 14px",
                marginBottom: 16,
                fontSize: "0.78125rem",
                color: "#1E40AF",
              }}
            >
              <div>Target Case: <strong>#{data.caseId}</strong> {data.caseTitle && `(${data.caseTitle})`}</div>
              <div style={{ marginTop: 2, fontSize: "0.72rem", color: "#3B82F6" }}>
                Current Assigned Officer: <strong>{data.currentOfficerName || "Unassigned"}</strong>
              </div>
            </div>
          )}

          <div style={{ marginBottom: 16 }}>
            <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 6 }}>
              Select Destination {getPanelLabel()} <span style={{ color: "#DC2626" }}>*</span>
            </label>
            <select
              className="input"
              value={selectedOfficerId}
              onChange={e => setSelectedOfficerId(e.target.value)}
              required
              style={{ height: 40, fontSize: "0.8125rem", background: "#FFFFFF" }}
            >
              <option value="">-- Select Officer --</option>
              {filteredStaff.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.id}) — {s.isOnline ? "🟢 Online" : "⚪ Offline"} ({s.cases} active cases)
                </option>
              ))}
            </select>
          </div>

          <div style={{ marginBottom: 18 }}>
            <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#334155", marginBottom: 6 }}>
              Reason for Reassignment <span style={{ color: "#DC2626" }}>*</span>
            </label>
            <textarea
              className="input"
              rows={3}
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="Enter justification for audit log..."
              required
              style={{ resize: "none" }}
            />

            {/* Quick Reason Chips */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
              {quickReasons.map((r, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setReason(r)}
                  style={{
                    fontSize: "0.6875rem",
                    padding: "3px 8px",
                    borderRadius: 5,
                    background: reason === r ? "#EFF6FF" : "#F8FAFC",
                    border: reason === r ? "1px solid #BFDBFE" : "1px solid #E2E8F0",
                    color: reason === r ? "#2563EB" : "#64748B",
                    cursor: "pointer",
                  }}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, borderTop: "1px solid #E2E8F0", paddingTop: 14 }}>
            <button type="button" onClick={onClose} className="btn btn-ghost" disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Reassigning..." : "Confirm & Reassign"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
