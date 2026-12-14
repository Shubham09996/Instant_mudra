import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  X,
  UserCheck,
  Users,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ShieldAlert,
  Phone,
  Mail,
  RotateCcw
} from "lucide-react";
import { apiFetch } from "../../utils/api";
import { toast } from "sonner";

export interface TelecallerUser {
  id: number;
  name: string;
  email: string;
  phone?: string;
  role: string;
  status: string;
}

interface ReassignLeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  loan: any;
  onSuccess?: (updated: { assigned_to: number; assigned_agent_name: string }) => void;
}

const REASSIGN_REASONS = [
  "New Lead Allocation (TL)",
  "Workload balancing / high volume",
  "Language / Customer preferred dialect",
  "Telecaller shift handover / off-duty",
  "Customer requested specific telecaller",
  "Specialized follow-up / document pickup",
  "Other reason (specify in remarks)"
];

export function ReassignLeadModal({ isOpen, onClose, loan, onSuccess }: ReassignLeadModalProps) {
  const [telecallers, setTelecallers] = useState<TelecallerUser[]>([]);
  const [isLoadingTelecallers, setIsLoadingTelecallers] = useState(false);
  const [selectedTelecallerId, setSelectedTelecallerId] = useState<number | "">("");
  const [reasonPreset, setReasonPreset] = useState(REASSIGN_REASONS[0]);
  const [customRemarks, setCustomRemarks] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetchTelecallers();
      setSelectedTelecallerId("");
      setCustomRemarks("");
      setReasonPreset(REASSIGN_REASONS[0]);
    }
  }, [isOpen]);

  const fetchTelecallers = async () => {
    try {
      setIsLoadingTelecallers(true);
      const res = await apiFetch("/telecaller/list");
      const json = await res.json();
      if (json && json.status === "success" && Array.isArray(json.data)) {
        // Strictly filter telecaller role only
        const filtered = json.data.filter((u: any) => {
          const r = String(u.role || u.role_name || "").toUpperCase();
          return (r === "TELECALLER" || r === "TELLECALLER") && u.status === "ACTIVE";
        });
        setTelecallers(filtered);
      } else {
        toast.error("Could not fetch telecallers list");
      }
    } catch (err) {
      console.error("fetchTelecallers error:", err);
      toast.error("Failed to load telecaller team members");
    } finally {
      setIsLoadingTelecallers(false);
    }
  };

  if (!isOpen) return null;

  const currentOwnerName =
    loan?.assigned_agent_name ||
    loan?.rm ||
    loan?.rm_name ||
    loan?.assignedTo ||
    "Unassigned";

  const currentOwnerId = Number(loan?.assigned_to || 0);
  const isInitialAssignment = !currentOwnerId;

  const targetIdentifier =
    loan?.id ||
    loan?.leadId ||
    loan?.lead_number ||
    loan?.leadId;

  const handleReassign = async () => {
    if (!selectedTelecallerId) {
      toast.warning(`Please select a telecaller to ${isInitialAssignment ? "assign" : "reassign"} this lead to.`);
      return;
    }

    if (Number(selectedTelecallerId) === currentOwnerId) {
      toast.warning("This lead is already assigned to this telecaller.");
      return;
    }

    const selectedTelecaller = telecallers.find((t) => t.id === Number(selectedTelecallerId));
    if (!selectedTelecaller) {
      toast.error("Selected telecaller not found.");
      return;
    }

    const finalRemarks = customRemarks.trim()
      ? `${reasonPreset} - ${customRemarks.trim()}`
      : reasonPreset;

    try {
      setIsSubmitting(true);
      const res = await apiFetch(`/telecaller/lead/${targetIdentifier}/assign`, {
        method: "PUT",
        body: JSON.stringify({
          telecallerId: selectedTelecaller.id,
          remarks: finalRemarks
        })
      });

      const resJson = await res.json();
      if (resJson && resJson.status === "success") {
        toast.success(`Lead successfully ${isInitialAssignment ? "assigned" : "reassigned"} to ${selectedTelecaller.name}!`);

        if (onSuccess) {
          onSuccess({
            assigned_to: selectedTelecaller.id,
            assigned_agent_name: selectedTelecaller.name
          });
        }

        // Global dashboard refresh event
        window.dispatchEvent(new CustomEvent("refresh-leads"));
        onClose();
      } else {
        toast.error(resJson?.message || `Failed to ${isInitialAssignment ? "assign" : "reassign"} lead`);
      }
    } catch (err) {
      console.error("handleReassign error:", err);
      toast.error(`Error occurred while ${isInitialAssignment ? "assigning" : "reassigning"} lead`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999999] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 animate-in fade-in duration-200"
      style={{ zIndex: 9999999 }}
      onClick={onClose}
    >
      <div
        className="relative bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 bg-indigo-100 text-indigo-600">
            <UserCheck size={26} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                {isInitialAssignment ? "Assign Lead to Telecaller" : "Reassign Lead Internally"}
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer transition-all"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              {isInitialAssignment
                ? "Assign this incoming application to an active telecaller in your team. Ownership and follow-up responsibility will activate immediately."
                : "Transfer this lead to another active telecaller. Ownership and follow-up responsibility will update immediately."}
            </p>
          </div>
        </div>

        {/* Lead Context Card */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 font-medium">Applicant:</span>
            <span className="font-bold text-slate-900">{loan?.name || "Applicant"}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500 font-medium">Lead Identifier:</span>
            <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
              {loan?.lead_number || (loan?.id ? `LEAD-${loan.id}` : "—")}
            </span>
          </div>
          <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
            <span className="text-slate-500 font-medium">Current Owner:</span>
            <span className="inline-flex items-center gap-1 font-semibold text-slate-800 bg-white px-2 py-0.5 rounded-md border border-slate-200 shadow-2xs">
              <Users size={12} className="text-slate-400" />
              {currentOwnerName}
            </span>
          </div>
        </div>

        {/* Form Body */}
        <div className="space-y-3 pt-1">
          {/* Target Telecaller Selector */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              {isInitialAssignment ? "Select Telecaller" : "Select New Telecaller"} <span className="text-rose-500">*</span>
            </label>
            {isLoadingTelecallers ? (
              <div className="flex items-center gap-2 p-3 text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                <Loader2 size={14} className="animate-spin text-indigo-600" />
                <span>Loading active telecaller team...</span>
              </div>
            ) : (
              <div className="relative">
                <select
                  value={selectedTelecallerId}
                  onChange={(e) => setSelectedTelecallerId(e.target.value ? Number(e.target.value) : "")}
                  className="w-full text-xs font-semibold px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 focus:outline-hidden focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 cursor-pointer transition-all"
                >
                  <option value="">-- Choose Target Telecaller --</option>
                  {telecallers.map((t) => {
                    const isCurrent = t.id === currentOwnerId || t.name.toLowerCase() === currentOwnerName.toLowerCase();
                    return (
                      <option key={t.id} value={t.id} disabled={isCurrent}>
                        {t.name} (Telecaller #{t.id}) {isCurrent ? "— [Current Owner]" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}
            <p className="text-[11px] text-slate-400 mt-1">
              Strictly restricted to active Telecallers only.
            </p>
          </div>

          {/* Reason Presets */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Handover Reason
            </label>
            <select
              value={reasonPreset}
              onChange={(e) => setReasonPreset(e.target.value)}
              className="w-full text-xs font-medium px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 focus:outline-hidden focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 cursor-pointer transition-all"
            >
              {REASSIGN_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {/* Additional Notes */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Remarks / Notes for New Telecaller (Optional)
            </label>
            <textarea
              value={customRemarks}
              onChange={(e) => setCustomRemarks(e.target.value)}
              placeholder="e.g. Customer requested call after 4 PM, documents partially verified..."
              rows={2}
              className="w-full text-xs px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 focus:outline-hidden focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-none"
            />
          </div>

          {/* Policy Guard Badge */}
          <div className="rounded-xl bg-indigo-50 border border-indigo-200/80 p-2.5 text-[11px] text-indigo-800 flex items-start gap-2">
            <UserCheck size={15} className="shrink-0 mt-0.5 text-indigo-600" />
            <span>
              This lead will immediately show under the new telecaller's calling list and activity logs will record this internal handover.
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting || !selectedTelecallerId || isLoadingTelecallers}
            onClick={handleReassign}
            className="inline-flex items-center gap-1.5 px-4.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:brightness-110 rounded-xl shadow-md shadow-indigo-900/20 cursor-pointer transition-all disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>{isInitialAssignment ? "Assigning..." : "Reassigning..."}</span>
              </>
            ) : (
              <>
                <UserCheck size={14} />
                <span>{isInitialAssignment ? "Assign to Telecaller" : "Confirm Reassignment"}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

