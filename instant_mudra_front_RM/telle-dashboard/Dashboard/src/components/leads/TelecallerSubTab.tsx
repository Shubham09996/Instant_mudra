import React, { useEffect, useRef, useState, Fragment } from "react";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import {
  X, FileText, CalendarDays, Link2, Upload, CheckCircle, Copy, Share2, Mail,
  UploadCloud, CheckCircle2, ShieldCheck, Sparkles, AlertCircle, FileCheck,
  ArrowUpRight, RefreshCw, FileUp, Eye, Check, Key, Lock, Loader2, Ban, AlertOctagon, XCircle,
  Plus, Trash2, FilePlus
} from "lucide-react";
import { BLUE, GREEN_DARK } from "../../app/data";
import type { Loan } from "../../app/data";
import { LEAD_STAGES } from "../../utils/constants";
import { SectionCard } from "../../components/ui/SectionCard";
import { API_BASE_URL, getCustomerUploadShareUrl, normalizeCustomerUploadShareUrl, apiFetch } from "../../utils/api";
import { isRejectedLeadLocked } from "../../utils/helpers";
import { playFollowUpChime, sendDesktopNotification } from "../../utils/soundEffects";
import { toast } from "sonner";

export function TelecallerSubTab({ loan, onReload }: { loan: Loan; onReload?: () => void }) {
  const isLeadLocked = isRejectedLeadLocked(loan);
  type FileStageType = "NEW" | "IN PROGRESS" | "COMPLETED" | "ON HOLD" | "SUBMITTED TO REVIEW" | "REJECTED";
  const documentOptions = [
    "Aadhaar Front", "Aadhaar Back", "PAN Card",
    "Last 3 Months Salary Slip",
    "Latest Month Salary Slip", "Previous Month Salary Slip", "Salary Slip (Month Before Last)",
    "Last 6 Months Bank Statement",
    "Last 5 Months Bank Statement",
    "Last 4 Months Bank Statement",
    "Last 3 Months Bank Statement",
    "Last 2 Months Bank Statement",
    "Last 1 Month Bank Statement",
    "Ownership Proof (Electricity/Water/Gas/WIFI Bill)",
    "Electricity Bill", "Water Bill", "Gas Bill", "WIFI Bill",
    "Rental Agreement",
    "Offer Letter / Company ID Card",
    "Company ID Card", "Employment/Joining Letter",
    "Cancelled Cheque",
    "Official Mail ID",
    "Customer Selfie", "Aadhaar Card", "Passport", "Voter ID", "Driving License",
    "Salary Certificate", "Latest Form 16", "Noc"
  ];

  const normalizeDocKey = (str: string): string => {
    let s = String(str || '').toLowerCase();
    s = s.replace(/aadhar/g, 'aadhaar');
    s = s.replace(/card/g, '');
    return s.replace(/[^a-z0-9]/g, '');
  };

  const matchesDocType = (targetDocType: string, doc: any): boolean => {
    if (!targetDocType || !doc) return false;
    const cleanTarget = String(targetDocType).replace(/\s*\([A-Za-z0-9,\s\/]+\)$/, '').trim();
    const target = cleanTarget.toLowerCase();
    const rawType = String(doc.docType || doc.doc_type || doc.type || '').replace(/\s*\([A-Za-z0-9,\s\/]+\)$/, '').toLowerCase().trim();
    const dName = String(doc.name || '').toLowerCase().trim();
    const fName = String(doc.fileName || doc.file_name || doc.storedFilename || doc.stored_filename || '').toLowerCase().trim();
    const combined = (rawType + ' ' + dName + ' ' + fName).toLowerCase();

    const reqNorm = normalizeDocKey(cleanTarget);
    const docNorm = normalizeDocKey(rawType);
    const fnNorm = normalizeDocKey(fName);

    // Exact normalized match
    if (reqNorm && (reqNorm === docNorm || reqNorm === fnNorm || combined.includes(reqNorm))) return true;

    // Aadhaar Front specific
    const isTargetFront = (target.includes('aadhaar') || target.includes('aadhar')) && target.includes('front');
    if (isTargetFront) {
      return (combined.includes('aadhaar') || combined.includes('aadhar')) && combined.includes('front');
    }

    // Aadhaar Back specific
    const isTargetBack = (target.includes('aadhaar') || target.includes('aadhar')) && target.includes('back');
    if (isTargetBack) {
      return (combined.includes('aadhaar') || combined.includes('aadhar')) && combined.includes('back');
    }

    // General Aadhaar (only when target is neither front nor back)
    const isTargetGeneralAadhaar = (target.includes('aadhaar') || target.includes('aadhar')) && !target.includes('front') && !target.includes('back');
    if (isTargetGeneralAadhaar) {
      if (combined.includes('front') || combined.includes('back')) return false;
      return combined.includes('aadhaar') || combined.includes('aadhar');
    }

    // PAN Card
    if (target.includes('pan') && !target.includes('company')) {
      return combined.includes('pan') && !combined.includes('company') && !combined.includes('panel');
    }

    // Bank Statement (Month-specific or General)
    if (target.includes('bank') && (target.includes('statement') || target.includes('stmt') || target.includes('passbook'))) {
      const isBankDoc = combined.includes('bank') && (combined.includes('statement') || combined.includes('stmt') || combined.includes('passbook'));
      if (!isBankDoc) return false;
      let requestedMonth: number | null = null;
      for (let m = 1; m <= 6; m++) {
        if (target.includes(`${m} month`) || target.includes(`${m}_month`) || target.includes(`${m}m`)) {
          requestedMonth = m;
          break;
        }
      }
      if (requestedMonth !== null) {
        return combined.includes(`${requestedMonth} month`) || combined.includes(`${requestedMonth}_month`) || combined.includes(`${requestedMonth}m`) || combined.includes(`${requestedMonth}month`) || combined.includes(`last ${requestedMonth}`) || combined.includes(`last_${requestedMonth}`);
      }
      return true;
    }

    // Salary Slips
    if (target.includes('salary') || target.includes('payslip') || target.includes('pay_slip')) {
      if (target.includes('3 month') || target.includes('3_month') || target.includes('3month') || target.includes('three month')) {
        return (combined.includes('salary') || combined.includes('payslip') || combined.includes('pay_slip')) &&
          (combined.includes('3 month') || combined.includes('3_month') || combined.includes('3month') || combined.includes('three month') || combined.includes('last 3') || combined.includes('last_3'));
      }
      if (target.includes('latest') || target.includes('current')) {
        return combined.includes('latest') || combined.includes('current');
      }
      if (target.includes('previous') || target.includes('before last') || target.includes('before_last')) {
        return combined.includes('previous') || combined.includes('before');
      }
      return combined.includes('salary') || combined.includes('payslip');
    }

    // Ownership Proof / Utility Bill (Electricity / Water / Gas / WIFI Bill)
    if (target.includes('ownership') || target.includes('utility') || target.includes('electric') || target.includes('water') || target.includes('gas') || target.includes('wifi') || target.includes('wi-fi') || target.includes('broadband') || target.includes('power_bill') || target.includes('light_bill')) {
      return combined.includes('ownership') || combined.includes('utility') || combined.includes('electric') || combined.includes('water') || combined.includes('gas') || combined.includes('wifi') || combined.includes('wi-fi') || combined.includes('broadband') || combined.includes('internet_bill') || combined.includes('internet bill') || combined.includes('power_bill') || combined.includes('light_bill');
    }

    // Rental Agreement
    if (target.includes('rent') || target.includes('lease')) {
      return combined.includes('rent') || combined.includes('lease');
    }

    // Offer Letter / Company ID Card
    if (target.includes('offer') && (target.includes('company') || target.includes('id'))) {
      return combined.includes('offer') || combined.includes('joining') || combined.includes('employment') || combined.includes('appointment') || combined.includes('company') || combined.includes('employee') || combined.includes('office_id') || combined.includes('id_card');
    }

    // Company ID / Employee ID
    if (target.includes('company') || target.includes('employee_id') || target.includes('id_card')) {
      return combined.includes('company') || combined.includes('employee') || combined.includes('office_id') || combined.includes('id_card');
    }

    // Employment / Joining / Offer Letter
    if (target.includes('joining') || target.includes('employment_letter') || target.includes('offer_letter') || target.includes('offer')) {
      return combined.includes('joining') || combined.includes('employment') || combined.includes('offer') || combined.includes('appointment');
    }

    // Cancelled Cheque
    if (target.includes('cheque') || target.includes('check_leaf')) {
      return combined.includes('cheque') || combined.includes('check_leaf');
    }

    // Official Mail ID
    if (target.includes('official') && (target.includes('mail') || target.includes('email'))) {
      return combined.includes('official') && (combined.includes('mail') || combined.includes('email'));
    }

    // Voter ID
    if (target.includes('voter') || target.includes('epic')) {
      return combined.includes('voter') || combined.includes('epic');
    }

    // Driving License
    if (target.includes('driving') || target.includes('license') || target.includes('licence') || target.includes('_dl')) {
      return combined.includes('driving') || combined.includes('license') || combined.includes('licence') || combined.includes('_dl');
    }

    // Customer Selfie / Live Photo
    if (target.includes('selfie') || target.includes('photo') || target.includes('face')) {
      return combined.includes('selfie') || combined.includes('photo') || combined.includes('face');
    }

    return false;
  };


  const normalizeFileStage = (st: string): FileStageType => {
    if (!st) return "NEW";
    const s = String(st).toUpperCase().replace(/_/g, " ").trim();
    if (s.includes("PROGRESS")) return "IN PROGRESS";
    if (s.includes("COMPLETED")) return "COMPLETED";
    if (s.includes("HOLD") || s.includes("PENDING")) return "ON HOLD";
    if (s.includes("REVIEW") || s.includes("CREDIT")) return "SUBMITTED TO REVIEW";
    if (s.includes("REJECT")) return "REJECTED";
    if (s.includes("NEW")) return "NEW";
    return "NEW";
  };

  const [loading, setLoading] = useState(true);
  const [fileStage, setFileStage] = useState<FileStageType>("NEW");
  type FollowUp = { id: number; scheduledOn: string; initiatedOn: string; followedBy: string; mode: string; note: string; status: string; nextAction: string };
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [followUpForm, setFollowUpForm] = useState({ scheduledOn: new Date().toLocaleDateString("en-CA"), scheduledTime: "10:00", stage: "Follow Up", mode: "CALL", note: "" });
  interface CustomDocEntry {
    id: string;
    name: string;
    formats: string[];
  }
  const AVAILABLE_DOC_FORMATS = ['PDF', 'JPG', 'PNG', 'WEBP'];

  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [customDocs, setCustomDocs] = useState<CustomDocEntry[]>([]);

  const addCustomDoc = () => {
    setCustomDocs(prev => [
      ...prev,
      { id: `cd-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`, name: "", formats: ["PDF", "JPG", "PNG"] }
    ]);
  };

  const removeCustomDoc = (id: string) => {
    setCustomDocs(prev => prev.filter(c => c.id !== id));
  };

  const updateCustomDocName = (id: string, name: string) => {
    setCustomDocs(prev => prev.map(c => c.id === id ? { ...c, name } : c));
  };

  const toggleCustomDocFormat = (id: string, format: string) => {
    setCustomDocs(prev => prev.map(c => {
      if (c.id !== id) return c;
      const exists = c.formats.includes(format);
      if (exists && c.formats.length === 1) {
        toast.warning("At least one format must be selected for the custom document.");
        return c;
      }
      const newFormats = exists ? c.formats.filter(f => f !== format) : [...c.formats, format];
      return { ...c, formats: newFormats };
    }));
  };
  const [shareLinks, setShareLinks] = useState<any[]>([]);
  const [selectedLinkId, setSelectedLinkId] = useState("");
  const [uploadFiles, setUploadFiles] = useState<{ [docName: string]: File | null }>({});
  const [uploadingDocs, setUploadingDocs] = useState<{ [docName: string]: boolean }>({});
  const [docPasswords, setDocPasswords] = useState<{ [docName: string]: string }>({});
  const [copyNotice, setCopyNotice] = useState("");
  const [missingDocs, setMissingDocs] = useState<any[]>([]);
  const [customerStatus, setCustomerStatus] = useState<string>("Not Contacted");
  const [lastContact, setLastContact] = useState<string>("Not contacted yet");
  const [notes, setNotes] = useState<any[]>([]);
  const [noteText, setNoteText] = useState("");
  const [salaryCredits, setSalaryCredits] = useState<any[]>([]);
  const [salaryForm, setSalaryForm] = useState({ date: "", amount: "" });
  const [salaryOnTime, setSalaryOnTime] = useState<boolean | string>("YES");
  const [delayInOtherLoans, setDelayInOtherLoans] = useState<boolean | string>("NO");
  const [salarySubmitStatus, setSalarySubmitStatus] = useState<string>("");
  const [recoveryHistory, setRecoveryHistory] = useState<any[]>([]);
  const [newPayments, setNewPayments] = useState<any[]>([]);
  const [isUpdatingStage, setIsUpdatingStage] = useState(false);
  const [isSavingFollowUp, setIsSavingFollowUp] = useState(false);
  const [isAddingSalary, setIsAddingSalary] = useState(false);
  const [isSubmittingSalary, setIsSubmittingSalary] = useState(false);
  const [isCreatingLink, setIsCreatingLink] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("Customer Not Interested / Declined");
  const [customRejectionReason, setCustomRejectionReason] = useState("");
  const [rejectionRemarks, setRejectionRemarks] = useState("");

  const salaryAverage = salaryCredits.length > 0
    ? Number((salaryCredits.reduce((sum, item) => sum + (Number(item.amount) || 0), 0) / salaryCredits.length).toFixed(0))
    : 0;
  const pendingDocCount = missingDocs.filter(doc => doc.status === "PENDING").length;
  const pendingFollowupCount = followUps.filter(item => item.status === "PENDING").length;
  const selectedLink = shareLinks.find(link => link.id === selectedLinkId) ?? null;

  const token = typeof window !== 'undefined' ? (sessionStorage.getItem('telecaller_token') || localStorage.getItem('telecaller_token') || localStorage.getItem('token') || '') : '';
  const authHeaders = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };

  useEffect(() => {
    let isCancelled = false;

    async function fetchData(isSilent = false) {
      if (!isSilent) setLoading(true);
      try {
        const res = await fetch(`${API_BASE_URL}/telecaller/lead/${loan.id}/telecaller-data`, { headers: authHeaders, credentials: 'include' });
        const json = await res.json();
        if (json.status === 'success' && !isCancelled) {
          const d = json.data;
          if (d.details) {
            const rawStage = d.details.file_stage || d.details.status || "";
            if (rawStage) setFileStage(normalizeFileStage(rawStage));
            if (d.details.customer_status) setCustomerStatus(d.details.customer_status);
            if (d.details.last_contact) setLastContact(d.details.last_contact);
            if (d.details.salary_on_time) setSalaryOnTime(d.details.salary_on_time as any);
            if (d.details.delay_in_other_loans) setDelayInOtherLoans(d.details.delay_in_other_loans as any);
            if (d.details.salary_submit_status) setSalarySubmitStatus(d.details.salary_submit_status);
          }

          setFollowUps(Array.isArray(d.followUps) ? d.followUps.map((f: any) => ({ ...f, scheduledOn: f.scheduled_on, initiatedOn: f.initiated_on, followedBy: f.followed_by, nextAction: f.next_action })) : []);
          const rawLinks = Array.isArray(d.shareLinks) ? d.shareLinks : [];
          const sanitizedShareLinks = rawLinks.map((l: any) => {
            let docTypes = l.docTypes ?? l.doc_types;
            if (typeof docTypes === 'string') {
              try {
                const parsed = JSON.parse(docTypes);
                docTypes = Array.isArray(parsed) ? parsed : docTypes.split(',').map((s: string) => s.trim()).filter(Boolean);
              } catch {
                docTypes = docTypes.split(',').map((s: string) => s.trim()).filter(Boolean);
              }
            } else if (!Array.isArray(docTypes)) {
              docTypes = [];
            }
            const cleanLink = normalizeCustomerUploadShareUrl(l.link || '');
            return {
              ...l,
              link: cleanLink || l.link,
              docTypes
            };
          });
          setShareLinks(sanitizedShareLinks);
          setSelectedLinkId(prev => {
            if (prev && sanitizedShareLinks.some((l: any) => l.id === prev)) {
              return prev; // Preserve current user selection!
            }
            return sanitizedShareLinks.length > 0 ? sanitizedShareLinks[0].id : "";
          });
          setMissingDocs(Array.isArray(d.missingDocs) ? d.missingDocs.map((m: any) => ({ ...m, requestedOn: m.requested_on, customerUpdate: m.customer_update })) : []);
          setNotes(Array.isArray(d.notes) ? d.notes
            .map((n: any) => {
              const noteContent = n.text || n.note || n.notes || '';
              const dateStr = n.createdOn || n.created_on || (n.created_at ? new Date(n.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
              const author = n.user_name || n.userName || n.author || n.panel_name || 'Telecaller';
              return {
                id: n.id || Math.random(),
                text: noteContent,
                note: noteContent,
                panelName: n.panel_name || n.panelName,
                userName: author,
                user_name: author,
                createdOn: dateStr,
                created_on: dateStr
              };
            })
            .filter((n: any) => {
              const txt = String(n.text || '').trim();
              if (!txt) return false;
              // Strictly exclude automated system logs & field edit summaries
              if (txt.startsWith('RM ') && txt.includes('updated lead fields:')) return false;
              if (txt.startsWith('Bank Account Details:')) return false;
              if (txt.startsWith('Assigned to staff') || txt.startsWith('Assigned lead')) return false;
              if (txt.includes('by Credit Manager from CAM')) return false;
              if (txt.startsWith('Automated verification')) return false;
              return true;
            })
          : []);
          setSalaryCredits(Array.isArray(d.salaryCredits) ? d.salaryCredits : []);
          setRecoveryHistory(Array.isArray(d.recoveryHistory) ? d.recoveryHistory : []);
          setNewPayments(Array.isArray(d.newPayments) ? d.newPayments : []);
        }
      } catch (err) {
        if (!isSilent) console.error(err);
      } finally {
        if (!isSilent && !isCancelled) {
          setLoading(false);
        }
      }
    }

    fetchData(false);

    return () => {
      isCancelled = true;
    };
  }, [loan.id]);

  const updateDetails = async (updates: any): Promise<{ ok: boolean; message?: string }> => {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Updating telecaller details is locked.");
      return { ok: false, message: "Lead is rejected and locked." };
    }
    try {
      const res = await fetch(`${API_BASE_URL}/telecaller/lead/${loan.id}/details`, {
        method: 'PUT', headers: authHeaders, credentials: 'include', body: JSON.stringify(updates)
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || (json && json.status === 'error')) {
        return { ok: false, message: json?.message || 'Failed to update details' };
      }
      return { ok: true };
    } catch (e: any) {
      console.error('Failed to update details:', e);
      return { ok: false, message: e?.message || 'Failed to update details' };
    }
  };

  const handleRejectLoan = async () => {
    if (isLeadLocked) {
      toast.error("Lead is already rejected. All actions are locked.");
      return;
    }
    setIsUpdatingStage(true);
    try {
      const finalReason = rejectionReason === "Other (Specify Custom Reason)"
        ? (customRejectionReason.trim() || "Rejected by Telecaller")
        : (rejectionReason || "Rejected by Telecaller");
      const finalRemarks = rejectionRemarks.trim() || finalReason;

      const res = await apiFetch(`/telecaller/leads/${loan.id}/status`, {
        method: 'PUT',
        body: JSON.stringify({
          status: 'rejected by telecaller',
          file_stage: 'REJECTED',
          rejectionReason: finalReason,
          rejection_reason: finalReason,
          remarks: finalRemarks,
          panelName: 'telecaller'
        })
      });
      const resJson = await res.json();
      if (resJson.status === 'success') {
        setFileStage("REJECTED");
        setCustomerStatus("Rejected by Telecaller");
        await updateDetails({
          file_stage: "REJECTED",
          customer_status: "Rejected by Telecaller",
          rejection_reason: finalReason,
          remarks: finalRemarks,
          panelName: "telecaller"
        });
        setRejectModalOpen(false);
        window.dispatchEvent(new CustomEvent('refresh-leads'));
        toast.error(`Loan rejected (${finalReason}) and moved to Rejected/Closed tab.`);
        if (onReload) onReload();
      } else {
        toast.error(resJson.message || "Failed to reject loan");
      }
    } catch (err) {
      console.error('Failed to reject loan:', err);
      toast.error("Error rejecting loan");
    } finally {
      setIsUpdatingStage(false);
    }
  };

  async function addFollowUp() {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Adding follow-ups is locked.");
      return;
    }
    if (!followUpForm.note.trim()) {
      toast.warning("Please enter a follow-up note first.");
      return;
    }
    setIsSavingFollowUp(true);
    try {
      const newItem = {
        scheduled_on: followUpForm.scheduledOn || new Date().toLocaleDateString("en-CA"),
        scheduled_time: followUpForm.scheduledTime,
        stage: followUpForm.stage,
        mode: followUpForm.mode,
        note: followUpForm.note,
        status: "PENDING",
        initiated_on: new Date().toISOString(),
        followed_by: loan.name || "Agent",
        next_action: "",
      };
      const res = await fetch(`${API_BASE_URL}/telecaller/lead/${loan.id}/follow-up`, {
        method: 'POST', headers: authHeaders, credentials: 'include', body: JSON.stringify(newItem)
      });
      if (res.ok) {
        setFollowUps(prev => [{ ...newItem, id: Date.now(), scheduledOn: newItem.scheduled_on, initiatedOn: newItem.initiated_on, followedBy: newItem.followed_by, nextAction: newItem.next_action } as any, ...prev]);
        setFollowUpForm(prev => ({ ...prev, note: "" }));
        const lc = `${new Date().toLocaleDateString('en-GB')} • ${newItem.mode}`;
        setLastContact(lc);
        setFileStage("ON HOLD");
        setCustomerStatus("Follow Up Scheduled");
        updateDetails({ last_contact: lc, file_stage: "ON HOLD", customer_status: "Follow Up Scheduled" });
        try {
          await fetch(`${API_BASE_URL}/telecaller/leads/${loan.id}/status`, {
            method: 'PUT', headers: authHeaders, credentials: 'include', body: JSON.stringify({ status: 'pending' })
          });
        } catch (err) {
          console.error(err);
        }
        window.dispatchEvent(new CustomEvent('refresh-leads'));
        toast.success(`Follow-up scheduled for ${newItem.scheduled_on} ${newItem.scheduled_time}. You will be alerted with sound & notification when due.`);

        // Schedule alert for when the follow-up time actually arrives today
        try {
          const [h, m] = (newItem.scheduled_time || '10:00').split(':').map(Number);
          const targetDate = new Date(`${newItem.scheduled_on}T${String(h || 10).padStart(2, '0')}:${String(m || 0).padStart(2, '0')}:00`);
          const diffMs = targetDate.getTime() - Date.now();
          if (diffMs > 0 && diffMs < 86400000) {
            setTimeout(() => {
              playFollowUpChime();
              toast.info(`🔔 Follow-up Due Now: ${loan.name || 'Lead'}`, {
                description: newItem.note || `Scheduled follow-up at ${newItem.scheduled_time}`,
                duration: 12000,
                action: {
                  label: 'Open Lead',
                  onClick: () => {
                    window.dispatchEvent(new CustomEvent('open-lead-by-id', { detail: { id: loan.id } }));
                  }
                }
              });
              sendDesktopNotification({
                title: `🔔 Follow-up Due: ${loan.name || 'Lead'}`,
                body: newItem.note || `Scheduled follow-up time (${newItem.scheduled_time}) reached.`,
                leadId: loan.id
              });
            }, diffMs);
          }
        } catch (_) {}
      }
    } finally {
      setIsSavingFollowUp(false);
    }
  }

  async function createShareLink() {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Creating share links is locked.");
      return;
    }
    const validCustomDocs = customDocs.filter(c => c.name.trim().length > 0);
    const formattedCustomDocs = validCustomDocs.map(c => {
      const cleanName = c.name.trim();
      const fmts = c.formats && c.formats.length > 0 ? c.formats.join(', ') : 'PDF, JPG, PNG';
      return `${cleanName} (${fmts})`;
    });
    const allDocsToRequest = [...selectedDocs, ...formattedCustomDocs];

    if (allDocsToRequest.length === 0) {
      toast.warning("Please select at least one standard document or type a custom document name.");
      return;
    }
    setIsCreatingLink(true);
    try {
      const newId = `share-${Date.now()}`;
      const targetLeadId = String(loan.leadId || loan.id || '').toLowerCase();
      const istTimestamp = new Date().toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
      });
      const newLink = {
        id: newId,
        doc_types: allDocsToRequest,
        status: "PENDING",
        created_on: istTimestamp,
        link: getCustomerUploadShareUrl(targetLeadId, newId),
        enabled: true,
      };
      const res = await fetch(`${API_BASE_URL}/telecaller/lead/${loan.id}/share-link`, {
        method: 'POST', headers: authHeaders, credentials: 'include', body: JSON.stringify(newLink)
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        const serverLink = json?.data?.link ? normalizeCustomerUploadShareUrl(json.data.link) : '';
        const finalLink = { ...newLink, link: serverLink || newLink.link, docTypes: newLink.doc_types };
        setShareLinks(prev => [finalLink as any, ...prev]);
        setSelectedLinkId(newId);
        const missing = allDocsToRequest.map(doc => ({ id: `doc-${Date.now()}-${Math.random()}`, name: doc, status: "PENDING", requestedOn: newLink.created_on, customerUpdate: "" }));
        setMissingDocs(prev => [...missing, ...prev]);

        if (!(loan as any).documents) (loan as any).documents = [];
        const newRequestedDocs = allDocsToRequest.map((doc, idx) => ({
          docId: `REQ-${Date.now()}-${idx}`, type: doc.toUpperCase(), name: doc, uploadedBy: "Customer (Pending)", uploadedOn: "Pending Upload",
        }));
        (loan as any).documents.push(...newRequestedDocs);
        setSelectedDocs([]);
        setCustomDocs([]);

        if (json?.emailSent && json?.recipientEmail) {
          toast.success(`Document upload link created & emailed to ${json.recipientEmail}!`);
        } else if (json?.message) {
          toast.success(json.message);
        } else {
          toast.success("Document upload share link created successfully!");
        }
      } else {
        const errJson = await res.json().catch(() => null);
        toast.error(errJson?.message || "Failed to create document upload link.");
      }
    } catch (err: any) {
      toast.error(err.message || "Error creating share link");
    } finally {
      setIsCreatingLink(false);
    }
  }

  async function toggleLinkStatus(linkId: string) {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Share link actions are locked.");
      return;
    }
    const link = shareLinks.find(l => l.id === linkId);
    if (!link) return;
    const nextEnabled = !link.enabled;
    const res = await fetch(`${API_BASE_URL}/telecaller/lead/${loan.id}/share-link/${linkId}/status`, {
      method: 'PUT', headers: authHeaders, credentials: 'include', body: JSON.stringify({ enabled: nextEnabled, status: nextEnabled ? "PENDING" : "DISABLED" })
    });
    if (res.ok) {
      setShareLinks(prev => prev.map(l => l.id === linkId ? { ...l, enabled: nextEnabled, status: nextEnabled ? "PENDING" : "DISABLED" } : l));
      toast.info(nextEnabled ? "Share link enabled for customer uploads." : "Share link disabled.");
    }
  }

  async function uploadSingleDoc(docType: string) {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Uploading documents is locked.");
      return;
    }
    if (!selectedLink || !selectedLink.enabled) {
      toast.warning("Please enable this share link before uploading documents.");
      return;
    }
    const file = uploadFiles[docType];
    if (!file) {
      toast.warning("Please select a file to upload first.");
      return;
    }

    const cleanDocType = String(docType).replace(/\s*\([A-Za-z0-9,\s\/]+\)$/, '').trim() || docType;
    setUploadingDocs(prev => ({ ...prev, [docType]: true }));

    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        try {
          const base64String = reader.result as string;
          const res = await fetch(`${API_BASE_URL}/telecaller/lead/${loan.id}/upload-doc`, {
            method: 'POST',
            headers: authHeaders,
            credentials: 'include',
            body: JSON.stringify({
              linkId: selectedLink.id,
              docType: cleanDocType,
              fileName: file.name,
              imageBase64: base64String,
              filePassword: docPasswords[docType]?.trim() || undefined
            })
          });
          const json = await res.json().catch(() => null);
          if (res.ok) {
            const uploadedDocInfo = json?.data || {};

            const istNow = new Date().toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              hour12: true
            });

            const newDocEntry = {
              id: uploadedDocInfo.docId || `CD-${Date.now()}`,
              docType: cleanDocType,
              doc_type: cleanDocType,
              fileName: uploadedDocInfo.fileName || file.name,
              file_name: uploadedDocInfo.fileName || file.name,
              name: uploadedDocInfo.fileName || file.name,
              filePath: uploadedDocInfo.filePath || '',
              file_path: uploadedDocInfo.filePath || '',
              url: uploadedDocInfo.filePath || '',
              filePassword: docPasswords[docType]?.trim() || undefined,
              file_password: docPasswords[docType]?.trim() || undefined,
              uploadedBy: 'Telecaller',
              uploadedOn: istNow,
              status: 'PENDING',
              panelVerificationStatus: 'PENDING'
            };

            if (loan) {
              if (!loan.customer_documents) loan.customer_documents = [];
              const existingIdx = loan.customer_documents.findIndex((d: any) => matchesDocType(docType, d));
              if (existingIdx !== -1) {
                loan.customer_documents[existingIdx] = newDocEntry;
              } else {
                loan.customer_documents.push(newDocEntry);
              }
            }

            const currentCustDocs = loan?.customer_documents || [newDocEntry];
            const linkTypes = Array.isArray(selectedLink.docTypes) ? selectedLink.docTypes : [];
            const allTypesUploaded = linkTypes.length > 0 && linkTypes.every((dt: string) => 
              currentCustDocs.some((d: any) => matchesDocType(dt, d))
            );
            const newLinkStatus = allTypesUploaded ? "COMPLETED" : "PARTIAL";

            setShareLinks(prev => prev.map(item => item.id === selectedLink.id ? { ...item, status: newLinkStatus } : item));

            setMissingDocs(prev => prev.map(doc => matchesDocType(docType, doc) ? { ...doc, status: "UPLOADED", customerUpdate: "Uploaded by Telecaller" } : doc));

            if ((loan as any).documents) {
              (loan as any).documents.forEach((doc: any) => {
                if (matchesDocType(docType, doc) && (doc.uploadedOn === "Pending Upload" || !doc.uploadedOn)) {
                  doc.uploadedOn = istNow;
                  doc.uploadedBy = "Telecaller";
                }
              });
            }
            setUploadFiles(prev => ({ ...prev, [docType]: null }));
            setDocPasswords(prev => ({ ...prev, [docType]: "" }));
            
            toast.success(`✓ ${docType} Uploaded Successfully!`, {
              description: `${file.name} is now saved in documents repository.`,
              duration: 3500
            });

            window.dispatchEvent(new CustomEvent('refresh-leads'));
          } else {
            toast.error(json?.message || "Failed to upload document");
          }
        } catch (err: any) {
          console.error("Upload failed", err);
          toast.error("Error uploading document: " + err.message);
        } finally {
          setUploadingDocs(prev => ({ ...prev, [docType]: false }));
        }
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      setUploadingDocs(prev => ({ ...prev, [docType]: false }));
      toast.error("Error reading file: " + err.message);
    }
  }

  async function saveNote() {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Saving notes is locked.");
      return;
    }
    const cleanText = noteText.trim();
    if (!cleanText) {
      toast.warning("Please type a note first.");
      return;
    }
    setIsSavingNote(true);
    try {
      const dateStr = new Date().toLocaleString("en-IN", { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      const newNotePayload = { text: cleanText, note: cleanText, created_on: dateStr };
      const res = await fetch(`${API_BASE_URL}/telecaller/lead/${loan.id}/note`, {
        method: 'POST', headers: authHeaders, credentials: 'include', body: JSON.stringify(newNotePayload)
      });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        const addedNote = {
          id: data?.data?.id || Date.now(),
          text: cleanText,
          note: cleanText,
          createdOn: dateStr,
          created_on: dateStr,
          userName: data?.data?.userName || "Telecaller"
        };
        setNotes(prev => [addedNote as any, ...prev]);
        setNoteText("");
        toast.success("Telecaller note saved successfully!");
      } else {
        toast.error(data?.message || "Failed to save note");
      }
    } catch (e: any) {
      toast.error("Error saving note: " + (e?.message || "Network error"));
    } finally {
      setIsSavingNote(false);
    }
  }

  async function addNewSalaryCreditEntry() {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Editing salary credits is locked.");
      return;
    }
    if (!salaryForm.date || !salaryForm.amount) {
      toast.warning("Please fill in both date and amount for salary credit.");
      return;
    }
    const amountNum = Number(salaryForm.amount);
    const dateStr = salaryForm.date;

    setIsAddingSalary(true);
    try {
      const res = await fetch(`${API_BASE_URL}/telecaller/lead/${loan.id}/salary-credit`, {
        method: 'POST',
        headers: authHeaders,
        credentials: 'include',
        body: JSON.stringify({ date: dateStr, amount: amountNum })
      });
      if (res.ok) {
        setSalaryCredits(prev => [...prev, { id: Date.now(), date: dateStr, amount: amountNum }]);
        setSalaryForm({ date: "", amount: "" });
        setSalarySubmitStatus("Salary entry added successfully!");
        toast.success(`Salary credit entry of ₹${amountNum.toLocaleString('en-IN')} added!`);
        setTimeout(() => setSalarySubmitStatus(""), 3000);
      } else {
        const err = await res.json();
        toast.error(err.message || "Failed to add salary credit");
      }
    } catch (err: any) {
      console.error(err);
      toast.error("Error adding salary credit: " + err.message);
    } finally {
      setIsAddingSalary(false);
    }
  }

  async function submitSalaryInfo() {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Updating salary info is locked.");
      return;
    }
    setIsSubmittingSalary(true);
    try {
      await updateDetails({
        salary_on_time: salaryOnTime,
        delay_in_other_loans: delayInOtherLoans,
        salary_submit_status: "Salary information submitted successfully."
      });
      setSalarySubmitStatus("Salary information submitted successfully.");
      toast.success("Salary information updated successfully!");
      setTimeout(() => setSalarySubmitStatus(""), 4000);
    } finally {
      setIsSubmittingSalary(false);
    }
  }

  async function deleteSalaryCreditEntry(creditId: string | number) {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Deleting salary credits is locked.");
      return;
    }
    try {
      await fetch(`${API_BASE_URL}/telecaller/lead/${loan.id}/salary-credit/${creditId}`, {
        method: 'DELETE', headers: authHeaders, credentials: 'include'
      });
      setSalaryCredits(prev => prev.filter(c => c.id !== creditId));
      toast.info("Salary credit entry removed");
    } catch (e) {
      console.error(e);
      toast.error("Failed to remove salary entry");
    }
  }

  function toggleDoc(doc: string) { setSelectedDocs(prev => prev.includes(doc) ? prev.filter(item => item !== doc) : [...prev, doc]); }

  async function copyLink(link: string) {
    const normalized = normalizeCustomerUploadShareUrl(link) || link;
    try {
      await navigator.clipboard.writeText(normalized);
      setCopyNotice("Link copied to clipboard");
      toast.success("Document upload link copied to clipboard!");
      window.setTimeout(() => setCopyNotice(""), 2000);
    }
    catch {
      setCopyNotice("Copy failed");
      toast.error("Failed to copy link to clipboard");
      window.setTimeout(() => setCopyNotice(""), 2000);
    }
  }

  async function shareLinkURL(link: string, linkId?: string) {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Sharing links is locked.");
      return;
    }
    const normalizedLink = normalizeCustomerUploadShareUrl(link) || link;
    if (linkId) {
      setIsSendingEmail(true);
      try {
        const res = await fetch(`${API_BASE_URL}/telecaller/lead/${loan.id}/share-link/${linkId}/send`, {
          method: 'POST',
          headers: authHeaders,
          credentials: 'include'
        });
        if (res.ok) {
          setCopyNotice("Email sent to customer");
          toast.success("Document upload request sent to customer email!");
          setTimeout(() => setCopyNotice(""), 2000);
          return;
        } else {
          setCopyNotice("Failed to send email");
          toast.error("Failed to send email to customer");
          setTimeout(() => setCopyNotice(""), 2000);
        }
      } catch (err) {
        console.error(err);
        toast.error("Error sending email");
      } finally {
        setIsSendingEmail(false);
      }
    }

    if (navigator.share) {
      try {
        await navigator.share({ title: "Loan document request", text: "Please upload the requested documents", url: normalizedLink });
        toast.success("Link shared successfully!");
      }
      catch { await copyLink(normalizedLink); }
    } else { await copyLink(normalizedLink); }
  }

  const recCols = ["Date", "Description", "Amount", "Status", "Type"];

  // Evaluate mandatory documents required before forwarding case to Credit Panel
  const creditDocChecklist = (() => {
    const validDocs = (Array.isArray(loan?.customer_documents) ? loan.customer_documents : []).filter((d: any) => {
      const st = String(d?.panel_verification_status || d?.panelVerificationStatus || d?.status || '').toUpperCase().trim();
      return st !== 'REJECTED';
    });
    const docText = (d: any) =>
      `${d?.docType || d?.doc_type || d?.type || ''} ${d?.name || ''} ${d?.fileName || d?.file_name || ''} ${d?.storedFilename || d?.stored_filename || ''} ${d?.filePath || d?.file_path || ''}`.toLowerCase();

    const hasAadhaarFront = validDocs.some((d: any) => { const t = docText(d); return (t.includes('aadhaar') || t.includes('aadhar')) && t.includes('front'); });
    const hasAadhaarBack = validDocs.some((d: any) => { const t = docText(d); return (t.includes('aadhaar') || t.includes('aadhar')) && t.includes('back'); });
    const panStr = String((loan as any)?.pan_number || (loan as any)?.pan || (loan as any)?.ekyc?.pan?.panNumber || (loan as any)?.ekyc?.pan?.number || '').trim().toUpperCase();
    const hasPanDoc = validDocs.some((d: any) => { const t = docText(d); return t.includes('pan') && !t.includes('company') && !t.includes('panel'); });
    const hasValidPan = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(panStr);
    const hasExplicit3MoSal = validDocs.some((d: any) => {
      const t = docText(d);
      return (t.includes('salary') || t.includes('payslip') || t.includes('pay_slip')) &&
        (t.includes('3 month') || t.includes('3_month') || t.includes('3month') || t.includes('three month') || t.includes('last 3') || t.includes('last_3'));
    });
    const indivSalaryCount = validDocs.filter((d: any) => {
      const t = docText(d);
      return (t.includes('salary') || t.includes('payslip') || t.includes('pay_slip')) &&
        !t.includes('salary_certificate') && !t.includes('salary certificate');
    }).length;
    const has3MonthsSalary = hasExplicit3MoSal || indivSalaryCount >= 3;
    const has6MonthsBank = validDocs.some((d: any) => {
      const t = docText(d);
      const isBank = t.includes('bank') || t.includes('statement') || t.includes('stmt') || t.includes('passbook');
      return isBank && (t.includes('6 month') || t.includes('6_month') || t.includes('6month') || t.includes('six month') || t.includes('last 6') || t.includes('last_6') || t.includes('last6'));
    });

    const resTypeStr = String((loan as any)?.residence_type || (loan as any)?.residenceType || (loan as any)?.address_type || '').trim();
    const isRentedProfile = /rent/i.test(resTypeStr);
    const hasOwnershipProof = validDocs.some((d: any) => {
      const t = docText(d);
      return t.includes('ownership') || t.includes('utility') || t.includes('electric') ||
        t.includes('water') || t.includes('gas') || t.includes('wifi') || t.includes('wi-fi') ||
        t.includes('broadband') || t.includes('internet_bill') || t.includes('internet bill') ||
        t.includes('power_bill') || t.includes('light_bill');
    });
    const hasRentAgreement = validDocs.some((d: any) => {
      const t = docText(d);
      return t.includes('rent') || t.includes('lease');
    });
    const hasOfferOrId = validDocs.some((d: any) => {
      const t = docText(d);
      return t.includes('offer') || t.includes('joining') || t.includes('employment_letter') ||
        t.includes('employment letter') || t.includes('appointment') ||
        t.includes('company_id') || t.includes('company id') ||
        t.includes('employee_id') || t.includes('employee id') ||
        t.includes('office_id') || t.includes('office id') ||
        t.includes('id_card') || t.includes('id card');
    });
    const hasCancelledCheque = validDocs.some((d: any) => {
      const t = docText(d);
      return t.includes('cancelled_cheque') || t.includes('canceled_cheque') ||
        t.includes('cancel_cheque') || t.includes('cancel cheque') ||
        t.includes('cheque') || t.includes('check_leaf');
    });
    const officialEmailStr = String((loan as any)?.official_email || (loan as any)?.corporateEmail || (loan as any)?.work_email || (loan as any)?.employment?.officialEmail || (loan as any)?.employment?.corporateEmail || '').trim();
    const hasOfficialEmailDoc = validDocs.some((d: any) => {
      const t = docText(d);
      return t.includes('official') && (t.includes('mail') || t.includes('email'));
    });
    const hasOfficialEmail = (officialEmailStr && officialEmailStr !== '—' && officialEmailStr.toUpperCase() !== 'N/A' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(officialEmailStr)) || hasOfficialEmailDoc;

    return [
      { key: 'aadhaar_front', label: 'KYC Aadhaar Front', ok: hasAadhaarFront, docOption: 'Aadhaar Front' },
      { key: 'aadhaar_back', label: 'KYC Aadhaar Back', ok: hasAadhaarBack, docOption: 'Aadhaar Back' },
      { key: 'pan_card', label: 'PAN Card (Doc + Number)', ok: hasPanDoc && hasValidPan, docOption: 'PAN Card' },
      { key: 'salary_3m', label: 'Last 3 Months Salary Slip', ok: has3MonthsSalary, docOption: 'Last 3 Months Salary Slip' },
      { key: 'bank_6m', label: 'Last 6 Months Bank Statement', ok: has6MonthsBank, docOption: 'Last 6 Months Bank Statement' },
      isRentedProfile
        ? { key: 'rent_agreement', label: 'Rent Agreement (Rented Profile)', ok: hasRentAgreement, docOption: 'Rental Agreement' }
        : { key: 'ownership_proof', label: 'Ownership Proof (Electricity/Water/Gas/WIFI Bill)', ok: hasOwnershipProof, docOption: 'Ownership Proof (Electricity/Water/Gas/WIFI Bill)' },
      { key: 'offer_or_id', label: 'Offer Letter / Company ID Card', ok: hasOfferOrId, docOption: 'Offer Letter / Company ID Card' },
      { key: 'cancelled_cheque', label: 'Cancelled Cheque', ok: hasCancelledCheque, docOption: 'Cancelled Cheque' },
      { key: 'official_email', label: 'Official Mail ID', ok: hasOfficialEmail, docOption: 'Official Mail ID' },
    ];
  })();

  const missingCreditItems = creditDocChecklist.filter(c => !c.ok);
  const canMoveToCredit = missingCreditItems.length === 0;

  if (loading) return <div className="p-4 text-center text-sm text-gray-500">Loading telecaller data...</div>;

  return (
    <div className="space-y-3">
      <SectionCard
        title="Telecaller workflow"
        subtitle="Track file progress, schedule follow-ups and request missing documents from the customer."
        icon={<FileText size={15} />}
        action={
          <div className="flex items-center gap-2">
            {onReload && (
              <button
                type="button"
                onClick={onReload}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                title="Reload Telecaller Subtab"
              >
                <RefreshCw size={11} className="text-slate-500" />
                <span>Reload</span>
              </button>
            )}
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">Live</span>
          </div>
        }
        accent="blue"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded border border-gray-200 p-3">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle size={14} style={{ color: GREEN_DARK }} />
              <p className="text-sm font-semibold text-gray-800">File processing</p>
            </div>
            <label className="text-xs text-gray-600">Current stage</label>
            <select
              value={fileStage}
              disabled={isLeadLocked}
              onChange={async (e) => {
                if (isLeadLocked) {
                  toast.error("Lead is rejected. Stage updates are locked.");
                  return;
                }
                const newStage = e.target.value as FileStageType;
                if (newStage === "SUBMITTED TO REVIEW" && !canMoveToCredit) {
                  toast.error(`Cannot move case to Credit! Missing: ${missingCreditItems.map(m => m.label).join(', ')}`, { duration: 6000 });
                  return;
                }
                const prevStage = fileStage;
                const prevCustStatus = customerStatus;
                setFileStage(newStage);
                let newCustomerStatus = "NEW_LEAD";
                if (newStage === "IN PROGRESS") newCustomerStatus = "In Progress";
                else if (newStage === "COMPLETED") newCustomerStatus = "Completed";
                else if (newStage === "ON HOLD") newCustomerStatus = "On Hold";
                else if (newStage === "SUBMITTED TO REVIEW") newCustomerStatus = "Submitted to Review";
                else if (newStage === "REJECTED") {
                  newCustomerStatus = "Rejected by Telecaller";
                  setCustomerStatus(newCustomerStatus);
                  setRejectModalOpen(true);
                  return;
                }
                setCustomerStatus(newCustomerStatus);
                const statusPayload = newStage === "COMPLETED"
                  ? "TELECALLER_COMPLETED"
                  : (newStage === "IN PROGRESS"
                    ? "TELECALLER_IN_PROGRESS"
                    : (newStage === "ON HOLD"
                      ? "TELECALLER_PENDING"
                      : (newStage === "SUBMITTED TO REVIEW" ? "SENT_TO_CREDIT" : "NEW_LEAD")));
                const detailRes = await updateDetails({ file_stage: newStage, customer_status: newCustomerStatus, status: statusPayload });
                if (!detailRes.ok) {
                  setFileStage(prevStage);
                  setCustomerStatus(prevCustStatus);
                  toast.error(detailRes.message || "Failed to update stage", { duration: 6000 });
                  return;
                }
                window.dispatchEvent(new CustomEvent('refresh-leads'));
                if (newStage === "COMPLETED") {
                  toast.success("File stage updated to Completed. Click 'Submit to Credit' to send to credit team.");
                }
              }}
              className="mt-1 w-full border border-gray-200 rounded px-2 py-2 text-sm text-gray-700 outline-none"
            >
              <option value="NEW">New</option>
              <option value="IN PROGRESS">In progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="ON HOLD">On hold</option>
              <option value="SUBMITTED TO REVIEW" disabled={!canMoveToCredit}>
                {canMoveToCredit ? "Submitted to review" : `Submitted to review (${missingCreditItems.length} docs missing)`}
              </option>
              <option value="REJECTED">Rejected</option>
            </select>

            {/* Credit Submission Mandatory Document Checklist */}
            <div className={`mt-3 rounded-xl border p-3 text-xs ${canMoveToCredit ? 'border-emerald-200 bg-emerald-50/40' : 'border-amber-200 bg-amber-50/50'}`}>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className={`font-bold flex items-center gap-1.5 ${canMoveToCredit ? 'text-emerald-800' : 'text-amber-900'}`}>
                  {canMoveToCredit ? <CheckCircle2 size={14} className="text-emerald-600" /> : <AlertCircle size={14} className="text-amber-600" />}
                  Credit Mandatory Docs ({creditDocChecklist.length - missingCreditItems.length}/{creditDocChecklist.length})
                </span>
                {!canMoveToCredit && (
                  <button
                    type="button"
                    onClick={() => {
                      const opts = missingCreditItems.map(m => m.docOption).filter(Boolean);
                      setSelectedDocs(prev => Array.from(new Set([...prev, ...opts])));
                      toast.info(`Selected ${opts.length} missing document(s) in Request Link below.`);
                    }}
                    className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 cursor-pointer transition"
                  >
                    + Select Missing Docs
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {creditDocChecklist.map((item) => (
                  <div
                    key={item.key}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-medium ${item.ok
                      ? 'bg-white/80 border-emerald-200 text-emerald-800'
                      : 'bg-white border-rose-200 text-rose-700'
                    }`}
                  >
                    {item.ok ? <CheckCircle2 size={12} className="text-emerald-600 shrink-0" /> : <XCircle size={12} className="text-rose-500 shrink-0" />}
                    <span className="truncate" title={item.label}>{item.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {isLeadLocked ? (
                <span className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold bg-rose-50 border border-rose-200 text-rose-700">
                  <Lock size={13} />
                  <span>Lead Rejected — Stage &amp; Telecaller Actions Locked</span>
                </span>
              ) : (
              <>
              {/* Dynamic Primary Action Button according to current stage */}
              {fileStage === "COMPLETED" ? (
                <button
                  type="button"
                  disabled={isUpdatingStage}
                  onClick={async () => {
                    if (!canMoveToCredit) {
                      toast.error(`Cannot send case to Credit! Missing: ${missingCreditItems.map(m => m.label).join(', ')}`, { duration: 6000 });
                      return;
                    }
                    setIsUpdatingStage(true);
                    try {
                      const res = await apiFetch(`/telecaller/leads/${loan.id}/status`, {
                        method: 'PUT',
                        body: JSON.stringify({ status: 'sent to credit' })
                      });
                      const resJson = await res.json();
                      if (resJson.status === 'success') {
                        setFileStage("SUBMITTED TO REVIEW");
                        setCustomerStatus("Sent to Credit");
                        await updateDetails({ file_stage: "SUBMITTED TO REVIEW", customer_status: "Sent to Credit" });
                        window.dispatchEvent(new CustomEvent('refresh-leads'));
                        toast.success("Application sent to Credit Panel for credit limit & underwriting assessment (Approved tab).");
                      } else {
                        toast.error(resJson.message || "Failed to send to Credit Panel", { duration: 6000 });
                      }
                    } catch (err) {
                      console.error("Failed to send to Credit Panel", err);
                      toast.error("Error sending to Credit Panel");
                    } finally {
                      setIsUpdatingStage(false);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition-all shadow-md cursor-pointer disabled:opacity-50 ${canMoveToCredit ? 'bg-gradient-to-r from-[#0d9488] via-[#0f766e] to-[#042f2e] hover:brightness-110 active:scale-95 shadow-teal-900/20' : 'bg-slate-400 hover:bg-slate-500 shadow-slate-900/10'}`}
                  title={canMoveToCredit ? "Submit completed file to Credit Panel (Approved tab)" : `Blocked: Missing ${missingCreditItems.map(m => m.label).join(', ')}`}
                >
                  {isUpdatingStage && <Loader2 size={12} className="animate-spin" />}
                  {!canMoveToCredit && <Lock size={12} />}
                  <span>Submit to Credit</span>
                </button>
              ) : fileStage === "ON HOLD" ? (
                <button
                  type="button"
                  disabled={isUpdatingStage}
                  onClick={async () => {
                    setIsUpdatingStage(true);
                    try {
                      const res = await apiFetch(`/telecaller/leads/${loan.id}/status`, {
                        method: 'PUT',
                        body: JSON.stringify({ status: 'pending' })
                      });
                      const resJson = await res.json();
                      if (resJson.status === 'success') {
                        setFileStage("ON HOLD");
                        setCustomerStatus("Case on Hold");
                        await updateDetails({ file_stage: "ON HOLD", customer_status: "Case on Hold" });
                        window.dispatchEvent(new CustomEvent('refresh-leads'));
                        toast.success("Case put on hold and moved to Pending tab.");
                      } else {
                        toast.error(resJson.message || "Failed to put case on hold");
                      }
                    } catch (err) {
                      console.error('Failed to hold case:', err);
                      toast.error("Error holding case");
                    } finally {
                      setIsUpdatingStage(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-amber-500 via-rose-500 to-pink-600 hover:brightness-110 active:scale-95 transition-all shadow-md shadow-amber-900/20 cursor-pointer disabled:opacity-50"
                  title="Hold case and move to Pending tab"
                >
                  {isUpdatingStage && <Loader2 size={12} className="animate-spin" />}
                  <span>Hold case (Move to Pending)</span>
                </button>
              ) : fileStage === "SUBMITTED TO REVIEW" ? (
                <button
                  type="button"
                  disabled={isUpdatingStage}
                  onClick={async () => {
                    setIsUpdatingStage(true);
                    try {
                      const res = await apiFetch(`/telecaller/leads/${loan.id}/status`, {
                        method: 'PUT',
                        body: JSON.stringify({ status: 'sent to credit' })
                      });
                      const resJson = await res.json();
                      if (resJson.status === 'success') {
                        setCustomerStatus("Sent to Credit");
                        await updateDetails({ file_stage: "SUBMITTED TO REVIEW", customer_status: "Sent to Credit" });
                        window.dispatchEvent(new CustomEvent('refresh-leads'));
                        toast.info("Application is in Credit Panel (Approved tab).");
                      }
                    } catch (err) {
                      console.error(err);
                    } finally {
                      setIsUpdatingStage(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-rose-500 via-pink-600 to-indigo-600 hover:brightness-110 active:scale-95 transition-all shadow-md shadow-teal-900/20 cursor-pointer disabled:opacity-50"
                  title="Application already in Credit Panel (Approved tab)"
                >
                  {isUpdatingStage && <Loader2 size={12} className="animate-spin" />}
                  <span>Submitted to Credit (In Approved)</span>
                </button>
              ) : fileStage === "REJECTED" ? (
                <button
                  type="button"
                  disabled={isUpdatingStage}
                  onClick={() => setRejectModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-rose-600 to-red-700 hover:brightness-110 active:scale-95 transition-all shadow-md shadow-teal-900/20 cursor-pointer disabled:opacity-50"
                  title="Reject loan and move to Rejected/Closed tab"
                >
                  {isUpdatingStage && <Loader2 size={12} className="animate-spin" />}
                  <Ban size={13} />
                  <span>Reject Loan (Move to Rejected/Closed)</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isUpdatingStage}
                  onClick={async () => {
                    setIsUpdatingStage(true);
                    try {
                      const res = await apiFetch(`/telecaller/leads/${loan.id}/status`, {
                        method: 'PUT',
                        body: JSON.stringify({ status: 'pending' })
                      });
                      const resJson = await res.json();
                      if (resJson.status === 'success') {
                        const cs = fileStage === "IN PROGRESS" ? "In Progress" : "New Lead";
                        setCustomerStatus(cs);
                        await updateDetails({ file_stage: fileStage, customer_status: cs });
                        window.dispatchEvent(new CustomEvent('refresh-leads'));
                        toast.success(`Case marked as ${fileStage} and moved to Pending tab.`);
                      } else {
                        toast.error(resJson.message || "Failed to update status");
                      }
                    } catch (err) {
                      console.error('Failed to mark as pending:', err);
                      toast.error("Error updating status");
                    } finally {
                      setIsUpdatingStage(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-indigo-600 via-rose-500 to-pink-600 hover:brightness-110 active:scale-95 transition-all shadow-md shadow-teal-900/20 cursor-pointer disabled:opacity-50"
                  title="Mark case as Pending and move to Pending tab"
                >
                  {isUpdatingStage && <Loader2 size={12} className="animate-spin" />}
                  <span>Mark as Pending</span>
                </button>
              )}

              {/* Quick Reject Action Button */}
              {fileStage !== "REJECTED" && (
                <button
                  type="button"
                  disabled={isUpdatingStage}
                  onClick={() => setRejectModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-rose-600 to-red-700 hover:brightness-110 active:scale-95 transition-all shadow-md shadow-teal-900/20 cursor-pointer disabled:opacity-50"
                  title="Reject loan and move to Rejected/Closed tab"
                >
                  {isUpdatingStage && <Loader2 size={12} className="animate-spin" />}
                  <Ban size={13} />
                  <span>Reject loan</span>
                </button>
              )}
              </>
              )}
            </div>
            <div className="mt-3 rounded bg-gray-50 p-2 text-xs text-gray-600">
              <p className="font-semibold text-gray-700">Customer status: <span className="font-normal">{customerStatus}</span></p>
              <p>{fileStage === "COMPLETED" && "All telecaller checks are complete and the file is ready for the next team."}</p>
              <p>{fileStage === "IN PROGRESS" && "The file is being reviewed for missing documents and customer follow-up."}</p>
              <p>{fileStage === "NEW" && "Fresh application received. Please start the document and follow-up workflow."}</p>
              <p>{fileStage === "ON HOLD" && "The case is temporarily on hold and needs follow-up."}</p>
              <p>{fileStage === "SUBMITTED TO REVIEW" && "The case has been routed for review."}</p>
              <p>{fileStage === "REJECTED" && "The application has been rejected."}</p>
              <p className="mt-2">Last contact: <span className="font-semibold text-gray-800">{lastContact}</span></p>
            </div>
          </div>

          <div className="rounded border border-gray-200 p-3">
            <div className="flex items-center gap-2 mb-2">
              <CalendarDays size={14} style={{ color: BLUE }} />
              <p className="text-sm font-semibold text-gray-800">Set follow-up</p>
            </div>
            <div className="space-y-2">
              <div className="flex gap-2">
                <input type="date" value={followUpForm.scheduledOn} onChange={e => setFollowUpForm(prev => ({ ...prev, scheduledOn: e.target.value }))} className="w-full border border-gray-200 rounded px-2 py-2 text-sm text-gray-700 outline-none" />
                <input type="time" value={followUpForm.scheduledTime} onChange={e => setFollowUpForm(prev => ({ ...prev, scheduledTime: e.target.value }))} className="w-full border border-gray-200 rounded px-2 py-2 text-sm text-gray-700 outline-none" />
              </div>
              <select value={followUpForm.stage} onChange={e => setFollowUpForm(prev => ({ ...prev, stage: e.target.value }))} className="w-full border border-gray-200 rounded px-2 py-2 text-sm text-gray-700 outline-none">
                {LEAD_STAGES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <select value={followUpForm.mode} onChange={e => setFollowUpForm(prev => ({ ...prev, mode: e.target.value }))} className="w-full border border-gray-200 rounded px-2 py-2 text-sm text-gray-700 outline-none">
                <option value="CALL">Call</option><option value="EMAIL">Email</option><option value="SMS">SMS</option><option value="VISIT">Visit</option>
              </select>
              <textarea value={followUpForm.note} onChange={e => setFollowUpForm(prev => ({ ...prev, note: e.target.value }))} rows={3} placeholder="Add follow-up note" className="w-full border border-gray-200 rounded px-2 py-2 text-sm text-gray-700 outline-none" />
              <button
                onClick={addFollowUp}
                disabled={isLeadLocked || isSavingFollowUp}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0d9488] via-[#0f766e] to-[#042f2e] hover:brightness-110 active:scale-95 transition-all shadow-md shadow-teal-900/20 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSavingFollowUp ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Saving follow-up...</span>
                  </>
                ) : (
                  "Save follow-up"
                )}
              </button>
            </div>
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Salary credit details" subtitle="Review salary flow and credit consistency for the borrower." icon={<FileText size={15} />} action={<span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">Income</span>} accent="green">
        <div className="grid gap-3">
          <div className="grid gap-3 md:grid-cols-3">
            {salaryCredits.map((entry, index) => (
              <div key={entry.id || `credit-${index}`} className="rounded-lg border border-gray-200 p-3 relative">
                <button type="button" onClick={() => deleteSalaryCreditEntry(entry.id)} className="absolute top-2 right-2 text-gray-400 hover:text-red-500"><X size={14} /></button>
                <p className="text-[11px] uppercase tracking-[0.18em] text-gray-500">Salary credit {index + 1}</p>
                <label className="text-[11px] text-gray-600">Date</label>
                <input type="date" value={entry.date || ""} onChange={(e) => {
                  const newDate = e.target.value;
                  setSalaryCredits(prev => prev.map(item => item.id === entry.id ? { ...item, date: newDate } : item));
                }} className="mt-1 w-full rounded border border-gray-200 bg-white px-2 py-2 text-sm text-gray-700 outline-none" />
                <label className="text-[11px] text-gray-600 mt-2">Amount</label>
                <input type="number" value={entry.amount || ""} onChange={(e) => {
                  const newAmount = Number(e.target.value);
                  setSalaryCredits(prev => prev.map(item => item.id === entry.id ? { ...item, amount: newAmount } : item));
                }} className="mt-1 w-full rounded border border-gray-200 bg-white px-2 py-2 text-sm text-gray-700 outline-none" placeholder="Salary amount" />
              </div>
            ))}
            <div className="rounded-lg border border-gray-200 border-dashed p-3 flex flex-col justify-center">
              <label className="text-[11px] text-gray-600">New Date</label>
              <input type="date" value={salaryForm.date} onChange={(e) => setSalaryForm(prev => ({ ...prev, date: e.target.value }))} className="mt-1 w-full rounded border border-gray-200 bg-white px-2 py-2 text-sm text-gray-700 outline-none" />
              <label className="text-[11px] text-gray-600 mt-2">Amount</label>
              <input type="number" value={salaryForm.amount} onChange={(e) => setSalaryForm(prev => ({ ...prev, amount: e.target.value }))} className="mt-1 w-full rounded border border-gray-200 bg-white px-2 py-2 text-sm text-gray-700 outline-none" placeholder="Amount" />
              <button
                type="button"
                onClick={addNewSalaryCreditEntry}
                disabled={isLeadLocked || isAddingSalary}
                className="mt-2 w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold text-white bg-gradient-to-r from-[#0d9488] to-[#042f2e] hover:brightness-110 disabled:opacity-50 shadow-xs cursor-pointer"
              >
                {isAddingSalary && <Loader2 size={12} className="animate-spin" />}
                <span>Add Entry</span>
              </button>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="grid gap-1 text-xs text-gray-600">
              Salary on time
              <select
                value={String(salaryOnTime).toUpperCase()}
                onChange={(e) => {
                  const val = e.target.value;
                  setSalaryOnTime(val);
                  updateDetails({ salary_on_time: val });
                }}
                className="w-full rounded border border-gray-200 bg-white px-2 py-2 text-sm text-gray-700 outline-none"
              >
                <option value="YES">YES</option>
                <option value="NO">NO</option>
                <option value="HIGH">HIGH</option>
                <option value="LOW">LOW</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs text-gray-600">
              Delay in other loans in last 30 days
              <select
                value={String(delayInOtherLoans).toUpperCase()}
                onChange={(e) => {
                  const val = e.target.value;
                  setDelayInOtherLoans(val);
                  updateDetails({ delay_in_other_loans: val });
                }}
                className="w-full rounded border border-gray-200 bg-white px-2 py-2 text-sm text-gray-700 outline-none"
              >
                <option value="NO">NO</option>
                <option value="YES">YES</option>
              </select>
            </label>
          </div>
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
            <div className="flex items-center justify-between"><span className="font-semibold">Average salary</span><span className="text-gray-900 font-bold">₹{salaryAverage.toLocaleString('en-IN')}</span></div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={submitSalaryInfo}
              disabled={isLeadLocked || isSubmittingSalary}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0d9488] via-[#0f766e] to-[#042f2e] hover:brightness-110 active:scale-95 transition-all shadow-md shadow-teal-900/20 disabled:opacity-50 cursor-pointer"
            >
              {isSubmittingSalary && <Loader2 size={14} className="animate-spin" />}
              <span>Submit salary info</span>
            </button>
            {salarySubmitStatus && <span className="text-sm text-emerald-400">{salarySubmitStatus}</span>}
          </div>
        </div>
      </SectionCard>

      <SectionCard title="Missing documents" subtitle="Track documents requested from the customer and current upload state." icon={<FileText size={15} />} action={<span className="rounded-full bg-amber-100 px-3 py-1 text-[11px] font-semibold text-amber-700">{pendingDocCount} pending</span>} accent="slate">
        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[620px]">
            <thead><tr className="bg-slate-50 text-left text-gray-600">{['Document', 'Status', 'Requested On', 'Customer update'].map(h => <th key={h} className="px-3 py-2 text-left font-semibold uppercase tracking-[0.04em]">{h}</th>)}</tr></thead>
            <tbody>
              {missingDocs.map(doc => (
                <tr key={doc.id} className="border-t border-gray-100">
                  <td className="px-3 py-2 text-gray-700">{doc.name}</td>
                  <td className="px-3 py-2"><span className={`inline-flex items-center px-2 py-1 rounded-full text-[11px] font-semibold ${doc.status === 'PENDING' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>{doc.status}</span></td>
                  <td className="px-3 py-2 text-gray-700">{doc.requestedOn}</td>
                  <td className="px-3 py-2 text-gray-700">{doc.customerUpdate}</td>
                </tr>
              ))}
              {missingDocs.length === 0 && <tr><td colSpan={4} className="px-3 py-4 text-center text-gray-400">No missing documents.</td></tr>}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="Follow-up schedule" subtitle="Upcoming action points and owner tracking" icon={<FileText size={15} />} action={<span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">{followUps.length} items</span>} accent="blue">
        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[720px]">
            <thead><tr style={{ backgroundColor: "#eff6ff" }}>{['Date', 'Initiated', 'Agent', 'Mode', 'Note', 'Next action', 'Status'].map(h => <th key={h} className="px-3 py-2 text-left font-semibold" style={{ color: BLUE }}>{h}</th>)}</tr></thead>
            <tbody>
              {followUps.map(item => (
                <tr key={item.id} className="border-b border-gray-100">
                  <td className="px-3 py-2 text-gray-700">{item.scheduledOn}</td>
                  <td className="px-3 py-2 text-gray-700">{item.initiatedOn}</td>
                  <td className="px-3 py-2 text-gray-700">{item.followedBy}</td>
                  <td className="px-3 py-2 text-gray-700">{item.mode}</td>
                  <td className="px-3 py-2 text-gray-700">{item.note}</td>
                  <td className="px-3 py-2 text-gray-700">{item.nextAction}</td>
                  <td className="px-3 py-2"><span className="rounded-full px-2 py-0.5 text-xs font-semibold" style={{ backgroundColor: item.status === "PENDING" ? "#fef3c7" : "#dcfce7", color: item.status === "PENDING" ? "#b45309" : GREEN_DARK }}>{item.status}</span></td>
                </tr>
              ))}
              {followUps.length === 0 && <tr><td colSpan={7} className="px-3 py-4 text-center text-gray-400">No follow-ups found.</td></tr>}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="Telecaller notes" subtitle="Internal observations and customer commitments" icon={<FileText size={15} />} action={<span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">{notes.length} notes</span>} accent="slate">
        <textarea value={noteText} disabled={isLeadLocked} onChange={e => setNoteText(e.target.value)} rows={3} placeholder="Add call outcome, customer promise, or internal note" className="w-full border border-gray-200 rounded px-2 py-2 text-sm text-gray-700 outline-none disabled:bg-gray-100 disabled:cursor-not-allowed" />
        <button
          onClick={saveNote}
          disabled={isLeadLocked || isSavingNote}
          className="mt-2 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0d9488] to-[#042f2e] hover:brightness-110 active:scale-95 transition-all shadow-md shadow-teal-900/20 disabled:opacity-50 cursor-pointer"
        >
          {isSavingNote && <Loader2 size={14} className="animate-spin" />}
          <span>Save note</span>
        </button>
        <div className="mt-3 space-y-2">
          {notes.map(note => {
            const displayContent = note.text || note.note || '';
            const displayDate = note.createdOn || note.created_on || '—';
            const author = note.userName || note.user_name;
            return (
              <div key={note.id} className="rounded-xl border border-gray-200 bg-gray-50/90 p-3 text-xs text-gray-700 shadow-xs">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-semibold text-slate-800 text-xs">{author ? `${author}` : 'Telecaller Note'}</span>
                  <span className="text-[11px] text-slate-400 font-medium">{displayDate}</span>
                </div>
                <div className="text-gray-800 font-medium leading-relaxed whitespace-pre-wrap">{displayContent}</div>
              </div>
            );
          })}
          {notes.length === 0 && (
            <div className="rounded-xl border border-dashed border-gray-200 p-4 text-center text-xs text-gray-400">
              No telecaller notes recorded yet.
            </div>
          )}
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">

        {/* 1. Document Request Link Section */}
        <SectionCard
          title="Document request link"
          subtitle="Create shareable requests for customer uploads"
          icon={<Link2 size={15} className="text-rose-600" />}
          action={<span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700">Shareable</span>}
          accent="blue"
        >
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-3.5 text-xs shadow-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-amber-900">Pending Docs</span>
                <AlertCircle size={14} className="text-amber-600" />
              </div>
              <p className="mt-1.5 text-xl font-black text-amber-700">{pendingDocCount}</p>
              <span className="text-[10px] text-amber-600 font-medium">Awaiting upload</span>
            </div>
            <div className="rounded-xl bg-blue-50/70 border border-blue-200/80 p-3.5 text-xs shadow-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-blue-900">Follow-ups</span>
                <CalendarDays size={14} className="text-blue-600" />
              </div>
              <p className="mt-1.5 text-xl font-black text-blue-700">{pendingFollowupCount}</p>
              <span className="text-[10px] text-blue-600 font-medium">Scheduled</span>
            </div>
          </div>

          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700">Select required loan document(s)</label>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400">{selectedDocs.length + customDocs.filter(c => c.name.trim()).length} selected</span>
              <button
                type="button"
                onClick={addCustomDoc}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 hover:border-rose-600 px-2 py-0.5 rounded-lg transition-all cursor-pointer active:scale-95 shadow-2xs"
                title="Add custom document"
              >
                <Plus size={11} />
                <span>+ Custom Doc</span>
              </button>
            </div>
          </div>

          <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 space-y-1.5 divide-y divide-slate-100">
            {documentOptions.map(option => {
              const isChecked = selectedDocs.includes(option);
              return (
                <label
                  key={option}
                  className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-all ${isChecked ? 'bg-rose-50 text-rose-900 font-semibold' : 'text-slate-700 hover:bg-white'
                    }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleDoc(option)}
                    className="rounded text-rose-600 focus:ring-teal-500 w-3.5 h-3.5"
                  />
                  <span className="flex-1">{option}</span>
                  {isChecked && <Check size={12} className="text-rose-600 shrink-0" />}
                </label>
              );
            })}
            <div className="pt-2">
              <button
                type="button"
                onClick={addCustomDoc}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100/80 rounded-lg transition-colors border border-dashed border-rose-300 cursor-pointer"
              >
                <Plus size={12} />
                <span>+ Add Custom Document (Type Name & Formats)</span>
              </button>
            </div>
          </div>

          {/* Custom Document Option Section */}
          <div className="mt-4 pt-3 border-t border-slate-200/80">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <FilePlus size={14} className="text-rose-600" />
                <span className="text-xs font-bold text-slate-800">Custom Document(s)</span>
                <span className="text-[10px] bg-rose-50 text-rose-700 border border-rose-200 px-1.5 py-0.2 rounded-full font-semibold">
                  Custom
                </span>
              </div>
              <button
                type="button"
                onClick={addCustomDoc}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 hover:border-rose-600 px-2.5 py-1 rounded-lg transition-all cursor-pointer active:scale-95 shadow-2xs"
                title="Add custom document"
              >
                <Plus size={12} />
                <span>Add Custom Doc</span>
              </button>
            </div>

            {customDocs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-3 text-center">
                <p className="text-[11px] text-slate-500">
                  Need other documents? Click <strong className="text-rose-600 font-bold">+ Add Custom Doc</strong> to type a custom name and choose allowed formats.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {customDocs.map((cDoc, idx) => (
                  <div key={cDoc.id} className="rounded-xl border border-rose-200/80 bg-white p-2.5 shadow-2xs space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold font-mono text-slate-400 w-4 shrink-0 text-center">#{idx + 1}</span>
                      <input
                        type="text"
                        value={cDoc.name}
                        onChange={(e) => updateCustomDocName(cDoc.id, e.target.value)}
                        placeholder="Type doc name (e.g. Electricity Bill, Form 26AS, Cheque Leaf)..."
                        className="flex-1 text-xs px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:border-rose-400 focus:bg-white transition"
                      />
                      <button
                        type="button"
                        onClick={() => removeCustomDoc(cDoc.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer shrink-0"
                        title="Remove this custom doc"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 pl-6 flex-wrap">
                      <span className="text-[10px] font-semibold text-slate-500">Allowed Formats:</span>
                      <div className="flex items-center gap-1">
                        {AVAILABLE_DOC_FORMATS.map(fmt => {
                          const isSel = cDoc.formats.includes(fmt);
                          return (
                            <button
                              key={fmt}
                              type="button"
                              onClick={() => toggleCustomDocFormat(cDoc.id, fmt)}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                                isSel
                                  ? "bg-rose-600 text-white shadow-2xs"
                                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                              }`}
                            >
                              {fmt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={addCustomDoc}
                  className="w-full py-1.5 text-center text-[11px] font-bold text-rose-600 hover:text-rose-700 bg-rose-50/60 hover:bg-rose-50 border border-dashed border-rose-300 rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1"
                >
                  <Plus size={12} /> Add Another Custom Doc
                </button>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              onClick={createShareLink}
              disabled={isLeadLocked || (selectedDocs.length === 0 && customDocs.filter(c => c.name.trim()).length === 0) || isCreatingLink}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0d9488] via-[#0f766e] to-[#042f2e] hover:brightness-110 active:scale-95 disabled:opacity-50 transition-all shadow-md shadow-teal-900/20 cursor-pointer"
            >
              {isCreatingLink ? <Loader2 size={13} className="animate-spin" /> : <Link2 size={13} />}
              <span>{isCreatingLink ? "Creating Link..." : "Create Share Link"}</span>
            </button>
            <button
              onClick={() => selectedLink && shareLinkURL(selectedLink.link, selectedLink.id)}
              disabled={isLeadLocked || !selectedLink || !selectedLink.enabled || isSendingEmail}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-teal-600 to-emerald-700 hover:brightness-110 disabled:opacity-50 transition-all shadow-md shadow-teal-900/20 cursor-pointer"
            >
              {isSendingEmail ? <Loader2 size={13} className="animate-spin" /> : <Mail size={13} />}
              <span>{isSendingEmail ? "Sending..." : "Send Email"}</span>
            </button>
            <button
              onClick={() => {
                if (!selectedLink || !selectedLink.link) return;
                const mobile = String(loan?.mobile || loan?.phone || '').replace(/\D/g, '').slice(-10);
                const custName = loan?.name || loan?.first_name || 'Customer';
                const linkTypes = Array.isArray(selectedLink.docTypes) ? selectedLink.docTypes.join(", ") : (selectedLink.docTypes || "Documents");
                const normalizedLink = normalizeCustomerUploadShareUrl(selectedLink.link) || selectedLink.link;
                const msg = encodeURIComponent(`Hello ${custName},\n\nPlease upload your requested document(s) [${linkTypes}] on our secure portal using this link:\n${normalizedLink}\n\nFriendly Salary Team`);
                const waUrl = mobile ? `https://api.whatsapp.com/send?phone=91${mobile}&text=${msg}` : `https://api.whatsapp.com/send?text=${msg}`;
                window.open(waUrl, '_blank');
                toast.success("Opening WhatsApp to send document request link!");
              }}
              disabled={!selectedLink || !selectedLink.enabled}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-95 disabled:opacity-50 transition-all shadow-md shadow-emerald-900/20 cursor-pointer"
              title="Share document link via WhatsApp"
            >
              <Share2 size={13} />
              <span>WhatsApp</span>
            </button>
            <button
              onClick={() => selectedLink && copyLink(selectedLink.link)}
              disabled={!selectedLink || !selectedLink.enabled}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 transition-all shadow-xs cursor-pointer"
            >
              <Copy size={13} />
              <span>Copy</span>
            </button>
          </div>

          {copyNotice && (
            <p className="mt-2 text-xs font-bold text-rose-600 flex items-center gap-1">
              <CheckCircle2 size={13} /> {copyNotice}
            </p>
          )}

          {selectedLink && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-gradient-to-br from-rose-50/60 to-pink-50/40 p-3.5 text-xs text-slate-700 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-2 pb-2 border-b border-rose-200/60">
                <div className="flex items-center gap-1.5">
                  <Link2 size={14} className="text-rose-600" />
                  <span className="font-bold text-slate-900">Active Share Link</span>
                </div>
                <button
                  onClick={() => toggleLinkStatus(selectedLink.id)}
                  disabled={isLeadLocked}
                  className={`rounded-full px-2.5 py-1 text-[10px] font-bold text-white transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${selectedLink.enabled ? "bg-teal-600 hover:bg-teal-700" : "bg-gradient-to-r from-teal-600 to-emerald-700 hover:brightness-110"
                    }`}
                >
                  {selectedLink.enabled ? "Disable Link" : "Enable Link"}
                </button>
              </div>

              <div className="bg-white rounded-lg p-2 border border-blue-100 flex items-center justify-between gap-2">
                <a
                  href={normalizeCustomerUploadShareUrl(selectedLink.link) || selectedLink.link}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-[11px] text-blue-700 hover:underline truncate"
                >
                  {normalizeCustomerUploadShareUrl(selectedLink.link) || selectedLink.link}
                </a>
                <a
                  href={normalizeCustomerUploadShareUrl(selectedLink.link) || selectedLink.link}
                  target="_blank"
                  rel="noreferrer"
                  className="p-1 rounded text-slate-400 hover:text-blue-600 transition-colors shrink-0"
                >
                  <ArrowUpRight size={14} />
                </a>
              </div>

              <div className="mt-2.5 flex items-center justify-between flex-wrap gap-2 text-[11px] text-slate-500">
                <span><strong>Docs:</strong> {Array.isArray(selectedLink.docTypes) ? selectedLink.docTypes.join(", ") : (selectedLink.docTypes || "None")}</span>
                <span className={`font-bold px-2 py-0.5 rounded-full text-[10px] border ${selectedLink.enabled
                    ? "bg-teal-50 text-teal-700 border-teal-200"
                    : "bg-slate-100 text-slate-600 border-slate-200"
                  }`}>
                  {selectedLink.enabled ? "● READY FOR CUSTOMER" : "● DISABLED"}
                </span>
              </div>
            </div>
          )}
        </SectionCard>

        {/* 2. Customer Upload Portal Section */}
        <SectionCard
          title="Customer upload portal"
          subtitle="Monitor upload activity, inspect files and upload missing documents"
          icon={<UploadCloud size={15} className="text-blue-600" />}
          action={
            selectedLink ? (
              <a
                href={normalizeCustomerUploadShareUrl(selectedLink.link) || selectedLink.link}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-blue-300 bg-blue-50 hover:bg-blue-100 px-3 py-1 text-[11px] font-bold text-blue-700 transition-colors shadow-2xs cursor-pointer"
              >
                <ArrowUpRight size={12} /> Open Portal ({Array.isArray(selectedLink.docTypes) ? selectedLink.docTypes.join(", ") : (selectedLink.docTypes || "")})
              </a>
            ) : (
              <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">Upload Portal</span>
            )
          }
          accent="blue"
        >
          {/* Link Selection Pill Bar */}
          <div className="flex flex-wrap gap-2 mb-4 pb-3 border-b border-slate-100">
            {shareLinks.map(link => {
              const isSelected = selectedLinkId === link.id;
              const linkDocTypesText = Array.isArray(link.docTypes) ? link.docTypes.join(", ") : (link.docTypes || "Documents");
              return (
                <button
                  key={link.id}
                  onClick={() => setSelectedLinkId(link.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border transition-all cursor-pointer shadow-xs ${isSelected
                      ? "border-rose-500 bg-gradient-to-r from-[#0d9488] to-[#042f2e] text-white shadow-teal-900/20"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                >
                  <span className={`w-2 h-2 rounded-full ${link.enabled ? (isSelected ? 'bg-rose-300' : 'bg-rose-500') : 'bg-slate-400'}`} />
                  <span>{linkDocTypesText}</span>
                  <span className={`text-[10px] uppercase px-1.5 py-0.2 rounded-full font-bold ${isSelected ? 'bg-black/30 text-rose-100' : 'bg-slate-100 text-slate-600'
                    }`}>
                    {link.enabled ? "ACTIVE" : "DISABLED"}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedLink ? (
            <div className="space-y-4">

              {/* Portal Header Summary Banner */}
              <div className="rounded-xl border border-slate-200 bg-gradient-to-r from-slate-50 to-blue-50/30 p-3.5 flex items-center justify-between gap-3 shadow-xs">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <FileCheck size={14} className="text-blue-600" />
                    Requested Document Uploads
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Upload clear scanned copies or photos (PDF, PNG, JPG up to 10MB).
                  </p>
                </div>
                <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${selectedLink.enabled
                    ? "bg-teal-50 text-teal-700 border-teal-200"
                    : "bg-teal-50 text-teal-700 border-teal-200"
                  }`}>
                  {selectedLink.enabled ? "Link Active" : "Link Disabled"}
                </span>
              </div>

              {/* Document Cards List */}
              <div className="space-y-3">
                {(Array.isArray(selectedLink.docTypes) ? selectedLink.docTypes : []).map((rawDocType: string) => {
                  const matchFmt = String(rawDocType || '').match(/\s*\(([A-Za-z0-9,\s\/]+)\)$/);
                  const parsedTokens = matchFmt ? matchFmt[1].split(/[,/|]/).map(f => f.trim().toUpperCase()).filter(Boolean) : [];
                  const validFileExts = ['PDF', 'JPG', 'JPEG', 'PNG', 'WEBP'];
                  const isFormatList = parsedTokens.length > 0 && parsedTokens.every(f => validFileExts.includes(f));
                  const displayDocName = isFormatList && matchFmt ? rawDocType.replace(matchFmt[0], '').trim() : rawDocType;
                  const formatBadges = isFormatList ? parsedTokens : null;
                  const acceptAttr = formatBadges ? formatBadges.map(f => f === 'JPG' ? '.jpg,.jpeg' : '.' + f.toLowerCase()).join(',') : ".pdf,.jpg,.jpeg,.png,.webp";
                  const docType = rawDocType;

                  const matchingDoc = (loan?.customer_documents || []).find((d: any) => matchesDocType(docType, d)) ||
                    (docType.toLowerCase().includes('selfie') && (loan?.selfie_url || loan?.selfie_path || (loan as any)?.ekyc?.selfie) ? {
                      docType: 'Customer Live Selfie / Photo',
                      filePath: loan?.selfie_url || loan?.selfie_path || (loan as any)?.ekyc?.selfie,
                      fileName: 'selfie.jpg',
                      uploadedBy: 'Customer'
                    } : null);
                  const isUploaded = Boolean(matchingDoc);
                  const currentFile = uploadFiles[docType];
                  const isUploading = uploadingDocs[docType];
                  const inputId = `file-input-${docType.replace(/\s+/g, '-').toLowerCase()}`;

                  return (
                    <div
                      key={docType}
                      className={`rounded-2xl border transition-all p-4 shadow-xs ${isUploaded && !currentFile
                          ? "border-teal-200 bg-teal-50/30"
                          : "border-slate-200 bg-white hover:border-blue-300"
                        }`}
                    >
                      {/* Top Header of Document Card */}
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-xs border ${isUploaded && !currentFile
                              ? "bg-rose-100 text-rose-700 border-rose-200"
                              : "bg-blue-50 text-blue-600 border-blue-200"
                            }`}>
                            {isUploaded && !currentFile ? <CheckCircle2 size={18} /> : <FileText size={18} />}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-xs text-slate-900 block">{displayDocName}</span>
                              {formatBadges && (
                                <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                  {formatBadges.join(', ')}
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 font-medium">
                              {formatBadges ? `Allowed Formats: ${formatBadges.join(', ')}` : "Standard Identity & Financial Verification"}
                            </span>
                          </div>
                        </div>

                        {isUploaded && !currentFile ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-800 border border-rose-300 px-2.5 py-0.5 text-[10px] font-bold shadow-xs">
                            <CheckCircle2 size={11} /> UPLOADED
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold">
                            <AlertCircle size={11} /> {currentFile ? "READY TO UPLOAD" : "PENDING"}
                          </span>
                        )}
                      </div>

                      {/* Upload Controls or Uploaded State */}
                      {isUploaded && !currentFile ? (
                        <div className="mt-2 space-y-2">
                          <div className="flex items-center justify-between bg-rose-50/80 border border-rose-200/80 rounded-xl px-3 py-2 text-xs">
                            <span className="text-rose-800 font-medium flex items-center gap-1.5">
                              <ShieldCheck size={14} className="text-rose-600" />
                              Document uploaded &amp; available in customer repository
                            </span>
                            <label
                              htmlFor={inputId}
                              className="text-[11px] font-bold text-rose-700 hover:text-rose-900 cursor-pointer underline flex items-center gap-1"
                            >
                              <UploadCloud size={12} />
                              Re-upload / Replace
                            </label>
                            <input
                              type="file"
                              id={inputId}
                              onChange={e => {
                                const file = e.target.files?.[0];
                                setUploadFiles(prev => ({ ...prev, [docType]: file || null }));
                              }}
                              className="hidden"
                              accept={docType.toLowerCase().includes('selfie') ? "image/*" : acceptAttr}
                            />
                          </div>

                          {/* Forensic Metadata, Password & Tampering Analysis Badge */}
                          {(() => {
                            if (!matchingDoc) return null;
                            const isTampered = matchingDoc.isModifiedOrEdited === 1 ||
                              matchingDoc.is_modified_or_edited === 1 ||
                              matchingDoc.tamperStatus === 'MODIFIED' ||
                              matchingDoc.tamper_status === 'MODIFIED' ||
                              matchingDoc.tamperStatus === 'SUSPICIOUS' ||
                              matchingDoc.tamper_status === 'SUSPICIOUS';
                            const analysisText = matchingDoc.tamperAnalysis || matchingDoc.tamper_analysis || (isTampered ? '⚠️ Image modified / edited' : 'Authentic original image');
                            const toolName = matchingDoc.metaSoftware || matchingDoc.meta_software || '';
                            const docPass = matchingDoc.filePassword || matchingDoc.file_password;

                            return (
                              <div className="space-y-1.5">
                                <div className={`p-2.5 rounded-xl border flex items-center justify-between text-xs gap-2 ${isTampered ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-slate-50 border-slate-200 text-slate-700'
                                  }`}>
                                  <div className="flex items-center gap-2 min-w-0">
                                    {isTampered ? (
                                      <AlertCircle size={15} className="text-rose-600 shrink-0" />
                                    ) : (
                                      <ShieldCheck size={15} className="text-rose-600 shrink-0" />
                                    )}
                                    <div className="min-w-0">
                                      <span className="font-bold block truncate">
                                        {isTampered ? `⚠️ Tampered / Edited Image Detected` : `🟢 Authentic Original Image`}
                                      </span>
                                      <span className="text-[10px] opacity-80 block truncate">
                                        {analysisText} {toolName ? `• Tool: ${toolName}` : ''}
                                      </span>
                                    </div>
                                  </div>
                                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase border shrink-0 ${isTampered ? 'bg-rose-100 text-rose-800 border-rose-300' : 'bg-rose-100 text-rose-800 border-rose-300'
                                    }`}>
                                    {isTampered ? 'TAMPERED' : 'CLEAN'}
                                  </span>
                                </div>

                                {docPass && (
                                  <div className="flex items-center justify-between bg-amber-50/90 border border-amber-200/90 rounded-xl px-3 py-1.5 text-xs text-amber-900">
                                    <span className="flex items-center gap-1.5 font-medium">
                                      <Key size={13} className="text-amber-700" />
                                      Document Password: <span className="font-mono font-bold bg-amber-100/80 px-2 py-0.5 rounded border border-amber-300 select-all">{docPass}</span>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(docPass);
                                        toast.success("Document password copied to clipboard!");
                                      }}
                                      className="text-[10px] font-bold text-amber-800 hover:text-amber-950 underline cursor-pointer"
                                    >
                                      Copy
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      ) : (
                        <div className="mt-2 space-y-2.5">
                          {/* File Selector Dropzone */}
                          <input
                            type="file"
                            id={inputId}
                            onChange={e => {
                              const file = e.target.files?.[0];
                              setUploadFiles(prev => ({ ...prev, [docType]: file || null }));
                            }}
                            className="hidden"
                            accept={docType.toLowerCase().includes('selfie') ? "image/*" : acceptAttr}
                            capture={docType.toLowerCase().includes('selfie') ? "user" : undefined}
                          />

                          {!currentFile ? (
                            <label
                              htmlFor={inputId}
                              className="border-2 border-dashed border-slate-200 hover:border-blue-400 bg-slate-50/60 hover:bg-blue-50/40 rounded-xl p-3 text-center cursor-pointer flex flex-col items-center justify-center transition-all group"
                            >
                              <UploadCloud size={20} className="text-slate-400 group-hover:text-blue-600 transition-colors mb-1" />
                              <span className="text-xs font-semibold text-slate-700 group-hover:text-blue-700">
                                {docType.toLowerCase().includes('selfie') ? "Take Selfie or Choose Photo" : `Click to choose ${docType}`}
                              </span>
                              <span className="text-[10px] text-slate-400 mt-0.5">
                                {docType.toLowerCase().includes('selfie') ? "Supports JPG, PNG, WEBP camera capture" : "Supports PDF, JPG, PNG up to 10MB"}
                              </span>
                            </label>
                          ) : (
                            <div className="flex items-center justify-between p-2.5 bg-blue-50/80 border border-blue-200 rounded-xl">
                              <div className="flex items-center gap-2 min-w-0">
                                <FileUp size={16} className="text-blue-600 shrink-0" />
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-800 truncate">{currentFile.name}</p>
                                  <p className="text-[10px] text-slate-500 font-medium">
                                    {(currentFile.size / 1024).toFixed(1)} KB • Ready to upload
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setUploadFiles(prev => ({ ...prev, [docType]: null }))}
                                className="p-1 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-50 transition-colors cursor-pointer"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          )}

                          {/* Always-visible Password input for password protected files (Bank Statement / Salary Slips / ITR / etc.) */}
                          {!docType.toLowerCase().includes('selfie') && (
                            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 focus-within:border-blue-500 focus-within:bg-white transition-all">
                              <Key size={14} className="text-amber-600 shrink-0" />
                              <input
                                type="text"
                                value={docPasswords[docType] || ""}
                                onChange={e => setDocPasswords(prev => ({ ...prev, [docType]: e.target.value }))}
                                placeholder="PDF Password (optional - if password-protected e.g. DOB/PAN)"
                                className="w-full text-xs bg-transparent outline-none text-slate-800 placeholder:text-slate-400 font-medium"
                              />
                              {docPasswords[docType] && (
                                <button
                                  type="button"
                                  onClick={() => setDocPasswords(prev => ({ ...prev, [docType]: "" }))}
                                  className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                                >
                                  <X size={12} />
                                </button>
                              )}
                            </div>
                          )}

                          {/* Upload Action Button */}
                          <button
                            onClick={() => uploadSingleDoc(docType)}
                            disabled={!currentFile || !selectedLink.enabled || isUploading}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl py-2.5 px-4 text-xs font-bold text-white bg-gradient-to-r from-[#0d9488] via-[#0f766e] to-[#042f2e] hover:brightness-110 active:scale-95 disabled:opacity-40 transition-all shadow-md shadow-teal-900/20 cursor-pointer"
                          >
                            {isUploading ? (
                              <>
                                <RefreshCw size={14} className="animate-spin text-white" />
                                <span>Uploading Document...</span>
                              </>
                            ) : (
                              <>
                                <UploadCloud size={14} />
                                <span>Upload {docType}</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {/* If user selected a replacement file for an already uploaded doc */}
                      {isUploaded && currentFile && (
                        <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-amber-900 truncate">New file: {currentFile.name}</span>
                            <button onClick={() => setUploadFiles(prev => ({ ...prev, [docType]: null }))} className="text-slate-400 hover:text-rose-600"><X size={13} /></button>
                          </div>

                          <div className="flex items-center gap-2 bg-white border border-amber-200 rounded-lg px-2.5 py-1.5">
                            <Key size={13} className="text-amber-500 shrink-0" />
                            <input
                              type="text"
                              value={docPasswords[docType] || ""}
                              onChange={e => setDocPasswords(prev => ({ ...prev, [docType]: e.target.value }))}
                              placeholder="Document Password (if PDF is password-protected)"
                              className="w-full text-xs bg-transparent outline-none text-slate-800 placeholder:text-slate-400"
                            />
                          </div>

                          <button
                            onClick={() => uploadSingleDoc(docType)}
                            disabled={isUploading}
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#0d9488] to-[#042f2e] hover:brightness-110 transition-all cursor-pointer shadow-xs"
                          >
                            {isUploading ? <RefreshCw size={13} className="animate-spin" /> : <UploadCloud size={13} />}
                            <span>Confirm &amp; Replace Document</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center bg-slate-50/50">
              <UploadCloud size={32} className="text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-600">No customer upload links created yet.</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Select documents on the left and click "Create Share Link" to generate an upload link.</p>
            </div>
          )}
        </SectionCard>
      </div>

      <div className="bg-white border border-gray-200 rounded overflow-hidden mt-3">
        <div className="px-3 py-2 text-white text-xs font-semibold" style={{ backgroundColor: GREEN_DARK }}>RECOVERY HISTORY</div>
        <div className="overflow-x-auto"><table className="text-xs w-full min-w-[600px]"><thead><tr style={{ backgroundColor: BLUE }} className="text-white">{recCols.map(h => <th key={h} className="px-3 py-2 text-left font-semibold whitespace-nowrap">{h}</th>)}</tr></thead><tbody>{recoveryHistory.length === 0 ? <tr><td colSpan={recCols.length} className="px-4 py-4 text-center text-gray-400">No records found.</td></tr> : recoveryHistory.map(row => <tr key={row.id}><td>{row.date}</td><td>{row.description}</td><td>{row.amount}</td><td>{row.status}</td><td>{row.type}</td></tr>)}</tbody></table></div>
      </div>
      <div className="bg-white border border-gray-200 rounded overflow-hidden mt-3">
        <div className="px-3 py-2 text-white text-xs font-semibold" style={{ backgroundColor: GREEN_DARK }}>NEW PAYMENT RECEIVED</div>
        <div className="px-4 py-4 text-xs text-gray-400 text-center">{newPayments.length === 0 ? "No records found." : newPayments.map(row => <div key={row.id}>{row.date} - {row.amount} ({row.method})</div>)}</div>
      </div>

      {/* Telecaller Loan Rejection Modal */}
      {rejectModalOpen && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999999] flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 animate-in fade-in duration-200"
          style={{ zIndex: 9999999 }}
          onClick={() => setRejectModalOpen(false)}
        >
          <div 
            className="relative bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 animate-in zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 bg-rose-100 text-rose-600">
                <AlertOctagon size={26} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    Reject Loan Application
                  </h3>
                  <button
                    type="button"
                    onClick={() => setRejectModalOpen(false)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer transition-all"
                  >
                    <X size={16} />
                  </button>
                </div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Rejecting application for <strong className="text-slate-800">{loan.name || "Customer"}</strong> ({loan.lead_number || loan.id}). This case will be moved to the <strong>Rejected / Closed</strong> tab and recorded in logs.
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Rejection Reason <span className="text-rose-500">*</span>
                </label>
                <select
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="w-full text-xs font-semibold px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 focus:outline-hidden focus:bg-white focus:ring-1 focus:ring-teal-500 focus:border-teal-600 cursor-pointer"
                >
                  <option value="Customer Not Interested / Declined">Customer Not Interested / Declined</option>
                  <option value="Fraud / Fake Documents / Impersonation">Fraud / Fake Documents / Impersonation</option>
                  <option value="Low CIBIL / Default History / Overdue Loans">Low CIBIL / Default History / Overdue Loans</option>
                  <option value="Salary / Income Below Policy Threshold">Salary / Income Below Policy Threshold</option>
                  <option value="Unreachable / Invalid Mobile / Wrong Number">Unreachable / Invalid Mobile / Wrong Number</option>
                  <option value="Customer Requested Cancellation">Customer Requested Cancellation</option>
                  <option value="Duplicate Application">Duplicate Application</option>
                  <option value="Out of Area / Negative Pincode">Out of Area / Negative Pincode</option>
                  <option value="Other (Specify Custom Reason)">Other (Specify Custom Reason)</option>
                </select>
              </div>

              {rejectionReason === "Other (Specify Custom Reason)" && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Specific Reason <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={customRejectionReason}
                    onChange={(e) => setCustomRejectionReason(e.target.value)}
                    placeholder="Enter custom rejection reason..."
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 focus:outline-hidden focus:bg-white focus:ring-1 focus:ring-teal-500 focus:border-teal-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Remarks / Telecaller Notes (Optional)
                </label>
                <textarea
                  value={rejectionRemarks}
                  onChange={(e) => setRejectionRemarks(e.target.value)}
                  placeholder="e.g. Discussed with customer, customer refused to provide bank statement, or salary criteria not matched..."
                  rows={3}
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-800 focus:outline-hidden focus:bg-white focus:ring-1 focus:ring-teal-500 focus:border-teal-600 resize-none"
                />
              </div>

              <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-[11px] text-rose-700 flex items-start gap-2">
                <Ban size={15} className="shrink-0 mt-0.5 text-rose-600" />
                <span>
                  Confirming will update lead status to <strong>REJECTED</strong>, save the rejection reason, and move it out of the active telecaller queue.
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isUpdatingStage}
                onClick={() => setRejectModalOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUpdatingStage}
                onClick={handleRejectLoan}
                className="inline-flex items-center gap-1.5 px-4.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-rose-600 to-red-700 hover:brightness-110 rounded-xl shadow-md shadow-teal-900/20 cursor-pointer transition-all disabled:opacity-50"
              >
                {isUpdatingStage ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Processing Rejection...</span>
                  </>
                ) : (
                  <>
                    <Ban size={13} />
                    <span>Confirm &amp; Reject Loan</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
