import React, { useEffect, useRef, useState, Fragment } from "react";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import {
  MessageSquare,
  FileText,
  RefreshCw,
  UserPlus,
  X,
  User,
  Phone,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  UsersRound,
  ShieldCheck,
  Edit3,
  Sparkles,
  UserCheck,
  PhoneCall,
  MapPin,
  Building2,
  Copy,
  Briefcase
} from "lucide-react";
import { BLUE, GREEN } from "../../app/data";
import { TwoColGrid } from "../../components/ui/TwoColGrid";
import { SectionCard } from "../../components/ui/SectionCard";
import { InlineEditGrid, InlineEditTrigger, type InlineFieldConfig } from "../../components/ui/InlineEditGrid";
import { cleanDisplayValue, extractChangedFields, normalizeDateForInput, resolveEditableLeadId, saveLeadFields } from "../../utils/leadEdit";
import { API_BASE_URL, apiFetch } from "../../utils/api";
import { DomainAgeBadge } from "./DomainAgeBadge";
import { isRejectedLeadLocked } from "../../utils/helpers";
import { toast } from "sonner";

// Work Email Caching Helper
const getCachedWorkEmail = (emailStr?: string) => {
  if (!emailStr || typeof emailStr !== 'string') return null;
  try {
    const clean = emailStr.trim().toLowerCase();
    const stored = localStorage.getItem(`work_email_res_${clean}`);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (_) {}
  return null;
};

export function PersonalSubTab({ loan: rawLoan, onReload }: { loan?: any; onReload?: () => void }) {
  const [localLoan, setLocalLoan] = useState<any>(rawLoan);
  useEffect(() => {
    setLocalLoan(rawLoan);
  }, [rawLoan]);
  const loan = localLoan || rawLoan;
  const isLeadLocked = isRejectedLeadLocked(loan);

  const [editingSection, setEditingSection] = useState<
    null | "basic" | "aadhaarResidence" | "currentResidence" | "officeResidence" | "employment"
  >(null);
  const [sectionForm, setSectionForm] = useState<Record<string, string>>({});
  const [initialSectionForm, setInitialSectionForm] = useState<Record<string, string>>({});
  const [isSavingSection, setIsSavingSection] = useState(false);

  const [editingRefKey, setEditingRefKey] = useState<string | null>(null);
  const [editingRefMeta, setEditingRefMeta] = useState<any>(null);
  const [refForm, setRefForm] = useState<Record<string, string>>({});
  const [isSavingRef, setIsSavingRef] = useState(false);

  const officeEmailStr = loan?.official_email || loan?.corporateEmail || (loan as any)?.work_email || (loan as any)?.officialEmail || "";
  const cachedInitial = getCachedWorkEmail(officeEmailStr);
  const initialEmailStatus = cachedInitial?.status || cachedInitial?.result
    || ((loan?.corporate_email_status && loan.corporate_email_status !== 'UNKNOWN') ? loan.corporate_email_status : null);

  const [isVerifyingEmail, setIsVerifyingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState<string | null>(initialEmailStatus);
  const [emailDetails, setEmailDetails] = useState<any | null>(cachedInitial);

  // Reference management state
  const [showAddRefModal, setShowAddRefModal] = useState(false);
  const [isSubmittingRef, setIsSubmittingRef] = useState(false);
  const [attemptedRefKeys, setAttemptedRefKeys] = useState<Set<string>>(() => new Set());
  const [refError, setRefError] = useState("");
  const [refSuccess, setRefSuccess] = useState("");
  const [newRef, setNewRef] = useState({
    name: "",
    mobile: "",
    relationship: "",
    address: "",
    notes: ""
  });

  // Sync state if loan or cached data changes
  useEffect(() => {
    if (officeEmailStr) {
      const cached = getCachedWorkEmail(officeEmailStr);
      if (cached) {
        setEmailStatus(cached.status || cached.result || 'VALID');
        setEmailDetails(cached);
      } else if (loan?.corporate_email_status && loan.corporate_email_status !== 'UNKNOWN') {
        setEmailStatus(loan.corporate_email_status);
      }
    }
  }, [officeEmailStr, loan?.corporate_email_status]);

  // Lock body scroll and handle Escape key when modal is open
  useEffect(() => {
    if (showAddRefModal) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape" && !isSubmittingRef) setShowAddRefModal(false);
      };
      window.addEventListener("keydown", handleKeyDown);
      return () => {
        document.body.style.overflow = originalOverflow;
        window.removeEventListener("keydown", handleKeyDown);
      };
    }
  }, [showAddRefModal, isSubmittingRef]);

  const handleVerifyEmail = async (email: string, force: boolean = false) => {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Email verification API is locked.");
      return;
    }
    if (!email) return;
    const cleanEmail = email.trim().toLowerCase();

    if (!force) {
      const cached = getCachedWorkEmail(cleanEmail);
      if (cached) {
        setEmailStatus(cached.status || cached.result || 'VALID');
        setEmailDetails(cached);
        toast.info("Loaded work email verification from cache.");
        return;
      }
    }

    setIsVerifyingEmail(true);
    toast.info("Verifying work email via Bharat API Cloud Gateway...");
    try {
      const token = sessionStorage.getItem('telecaller_token') || localStorage.getItem('telecaller_token');
      const res = await fetch(`${API_BASE_URL}/telecaller/verify-corporate-email`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ applicantId: loan?.id, leadId: loan?.id, email: cleanEmail })
      });
      const data = await res.json();
      const verData = data?.data || data?.result;
      if (data.success && verData) {
        const st = (verData.status || verData.result || 'VALID').toUpperCase();
        setEmailStatus(st);
        setEmailDetails(verData);
        try {
          localStorage.setItem(`work_email_res_${cleanEmail}`, JSON.stringify(verData));
        } catch (_) {}

        if (st === 'VALID' || st === 'DELIVERABLE') {
          toast.success("Work email verified: Deliverable mailbox!");
        } else if (st === 'CATCH_ALL' || st === 'RISKY') {
          toast.warning("Work email checked: Catch-all domain (Risky).");
        } else if (st === 'UNKNOWN') {
          toast.info("Work email checked: Server unknown/protected inbox.");
        } else {
          toast.error("Work email invalid: Mailbox does not exist.");
        }
        return;
      } else {
        throw new Error(data.message || 'Primary verification endpoint failed');
      }
    } catch (e) {
      console.warn('Telecaller endpoint failed, trying fallback /verify-corporate-email:', e);
      try {
        const res2 = await fetch(`${API_BASE_URL}/verify-corporate-email`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ applicantId: loan?.id, leadId: loan?.id, email: cleanEmail })
        });
        const data2 = await res2.json();
        const verData2 = data2?.data || data2?.result;
        if (data2.success && verData2) {
          const st2 = (verData2.status || verData2.result || 'VALID').toUpperCase();
          setEmailStatus(st2);
          setEmailDetails(verData2);
          try {
            localStorage.setItem(`work_email_res_${cleanEmail}`, JSON.stringify(verData2));
          } catch (_) {}
          toast.success("Work email verified successfully!");
          return;
        }
      } catch (e2) {
        console.error('Fallback verify failed:', e2);
      }
      setEmailStatus("INVALID");
      toast.error("Work email verification failed.");
    } finally {
      setIsVerifyingEmail(false);
    }
  };

  // Add Reference Handler
  const handleAddReference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLeadLocked) {
      toast.error("Lead is rejected. Adding references is locked.");
      return;
    }
    setRefError("");
    setRefSuccess("");

    const cleanName = newRef.name.trim();
    const cleanMobile = newRef.mobile.replace(/\D/g, "");

    if (!cleanName) {
      setRefError("Please enter reference full name.");
      toast.warning("Please enter reference full name.");
      return;
    }
    if (!cleanMobile || cleanMobile.length !== 10) {
      setRefError("Please enter a valid 10-digit mobile number.");
      toast.warning("Please enter a valid 10-digit mobile number.");
      return;
    }
    if (!newRef.relationship) {
      setRefError("Please select a relationship.");
      toast.warning("Please select a relationship.");
      return;
    }

    const leadId = loan?.id;
    if (!leadId) {
      setRefError("Lead ID not found.");
      toast.error("Lead ID not found.");
      return;
    }

    setIsSubmittingRef(true);
    toast.info("Saving reference contact to database...");
    try {
      const res = await apiFetch(`/telecaller/lead/${leadId}/reference`, {
        method: "POST",
        body: JSON.stringify({
          name: cleanName,
          mobile: cleanMobile,
          relationship: newRef.relationship,
          address: newRef.address.trim(),
          notes: newRef.notes.trim()
        })
      });

      const data = await res.json();
      if (res.ok && (data.status === "success" || data.success)) {
        setRefSuccess("Reference added successfully to database!");
        toast.success("Reference contact added successfully!");
        setNewRef({ name: "", mobile: "", relationship: "Friend", address: "", notes: "" });
        setTimeout(() => {
          setShowAddRefModal(false);
          setRefSuccess("");
          onReload?.();
        }, 1000);
      } else {
        setRefError(data.message || "Failed to add reference");
        toast.error(data.message || "Failed to add reference");
      }
    } catch (err: any) {
      console.error("Add reference error:", err);
      // Direct fetch fallback
      try {
        const token = sessionStorage.getItem('telecaller_token') || localStorage.getItem('telecaller_token');
        const fallbackRes = await fetch(`${API_BASE_URL}/telecaller/lead/${leadId}/reference`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { "Authorization": `Bearer ${token}` } : {})
          },
          body: JSON.stringify({
            name: cleanName,
            mobile: cleanMobile,
            relationship: newRef.relationship,
            address: newRef.address.trim(),
            notes: newRef.notes.trim()
          })
        });
        const fallbackData = await fallbackRes.json();
        if (fallbackRes.ok && (fallbackData.status === "success" || fallbackData.success)) {
          setRefSuccess("Reference added successfully to database!");
          toast.success("Reference contact added successfully!");
          setNewRef({ name: "", mobile: "", relationship: "Friend", address: "", notes: "" });
          setTimeout(() => {
            setShowAddRefModal(false);
            setRefSuccess("");
            onReload?.();
          }, 1000);
          return;
        }
      } catch (fbErr) {
        console.error("Fallback add reference failed:", fbErr);
      }
      setRefError(err?.message || "Failed to connect to server. Please try again.");
      toast.error(err?.message || "Failed to connect to server.");
    } finally {
      setIsSubmittingRef(false);
    }
  };

  const [enrichingSlot, setEnrichingSlot] = useState<number | null>(null);

  const handleEnrichReference = async (slotIdx: number, phone: string, name?: string, rel?: string) => {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Reference enrichment API is locked.");
      return;
    }
    if (!phone || !loan?.id) return;
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (!cleanPhone || cleanPhone.length !== 10) return;

    const attemptKey = `${loan.id}_${cleanPhone}`;
    setEnrichingSlot(slotIdx);
    try {
      const res = await apiFetch(`/telecaller/lead/${loan.id}/reference/prefill`, {
        method: "POST",
        body: JSON.stringify({
          slot: slotIdx,
          mobile: cleanPhone,
          name: name || 'Reference',
          relationship: rel || 'Friend'
        })
      });
      const data = await res.json();
      if (res.ok && (data.status === "success" || data.success)) {
        toast.success(`Enriched details for ${name || 'reference'}!`);
        onReload?.();
      } else {
        setAttemptedRefKeys((prev) => {
          const next = new Set(prev);
          next.add(attemptKey);
          return next;
        });
        setLocalLoan((prev: any) => {
          if (!prev || !Array.isArray(prev.references)) return prev;
          return {
            ...prev,
            references: prev.references.map((ref: any) => {
              const rMob = String(ref?.mobile || ref?.mobile_number || ref?.phone || '').replace(/\D/g, '').slice(-10);
              if (rMob === cleanPhone || Number(ref?.slot_index || ref?.sr) === Number(slotIdx)) {
                return { ...ref, status: 'FAILED', prefill_attempted: true };
              }
              return ref;
            })
          };
        });
        const errMsg = data?.message || (data?.isServiceDown
          ? "Mobile Intelligence verification server is temporarily down / busy. Fetch is now locked for this reference."
          : "No details found for this reference number. Fetch is now locked.");
        toast.error(errMsg);
        onReload?.();
      }
    } catch (e) {
      console.error('Enrich reference failed:', e);
      setAttemptedRefKeys((prev) => {
        const next = new Set(prev);
        next.add(attemptKey);
        return next;
      });
      toast.error("Mobile Intelligence verification server is temporarily down / busy. Please try again later.");
      onReload?.();
    } finally {
      setEnrichingSlot(null);
    }
  };
  const verifiedName = loan?.name || loan?.ekyc?.pan?.name || loan?.ekyc?.aadhaar?.name || (loan as any)?.aadhaar_name || "";
  const nameParts = verifiedName ? verifiedName.trim().split(/\s+/) : [];
  const firstName = loan?.first_name || nameParts[0] || "—";
  const surname = loan?.last_name || (nameParts.length > 1 ? nameParts[nameParts.length - 1] : "—");
  const middleName = nameParts.length > 2 ? nameParts.slice(1, -1).join(" ") : "—";
  const panNumberVal = loan?.pan_number || loan?.pan || loan?.ekyc?.pan?.number || (loan as any)?.panNumber || "—";
  const rawDobVal = loan?.dob || loan?.date_of_birth || loan?.ekyc?.aadhaar?.dob || loan?.ekyc?.pan?.dob || "";
  let dobVal = "—";
  if (rawDobVal) {
    if (typeof rawDobVal === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rawDobVal)) {
      const [y, m, d] = rawDobVal.split('T')[0].split('-');
      dobVal = `${d}-${m}-${y}`;
    } else if (rawDobVal instanceof Date) {
      const d = String(rawDobVal.getDate()).padStart(2, '0');
      const m = String(rawDobVal.getMonth() + 1).padStart(2, '0');
      const y = rawDobVal.getFullYear();
      dobVal = `${d}-${m}-${y}`;
    } else {
      dobVal = String(rawDobVal);
    }
  }
  const rawGender = loan?.gender || loan?.ekyc?.aadhaar?.gender || loan?.ekyc?.pan?.gender || "";
  const genderVal = rawGender ? (String(rawGender).toUpperCase() === 'M' || String(rawGender).toUpperCase() === 'MALE' ? 'MALE' : String(rawGender).toUpperCase() === 'F' || String(rawGender).toUpperCase() === 'FEMALE' ? 'FEMALE' : String(rawGender).toUpperCase()) : "—";
  const fatherNameVal = loan?.father_name || loan?.fatherName || (loan as any)?.father || "—";
  const motherNameVal = loan?.mother_name || loan?.motherName || (loan as any)?.mother || "—";
  const maritalStatusVal = loan?.marital_status || loan?.maritalStatus || (loan as any)?.marital || "—";
  const religionVal = loan?.religion || (loan as any)?.religion || "—";
  const educationVal = loan?.education || (loan as any)?.qualification || "—";
  const personalEmailVal = loan?.email || (loan as any)?.personal_email || (loan as any)?.personalEmail || (loan as any)?.user_email || "";

  const basic = [
    [{ label: "First Name", value: firstName?.toUpperCase() }, { label: "Middle Name", value: middleName?.toUpperCase() }],
    [{ label: "Surname", value: surname?.toUpperCase() }, { label: "Gender", value: genderVal }],
    [{ label: "DOB", value: dobVal }, { label: "PAN", value: panNumberVal }],
    [{ label: "Father Name", value: String(fatherNameVal).toUpperCase() }, { label: "Mother Name", value: String(motherNameVal).toUpperCase() }],
    [{ label: "Marital Status", value: String(maritalStatusVal).toUpperCase() }, { label: "Religion", value: String(religionVal).toUpperCase() }],
    [{ label: "Education", value: String(educationVal).toUpperCase() }, { label: "Mobile", value: loan?.mobile || (loan as any)?.phone || "—" }],
    [{ label: "Alternate Mobile", value: (loan as any)?.alternateMobile || (loan as any)?.alternate_mobile || "—" }, { label: "Email Personal", value: personalEmailVal?.toUpperCase() || "—" }],
    [{
      label: "Email Office", value: (() => {
        const officeEmail = loan?.official_email || loan?.corporateEmail || (loan as any)?.work_email || (loan as any)?.officialEmail;
        if (!officeEmail) return "—";
        const normalized = (emailStatus || '').toUpperCase();
        return (
          <div className="flex flex-col gap-2">
            <span className="break-all font-semibold">{officeEmail.toUpperCase()}</span>
            <div className="flex items-center gap-2 flex-wrap">
              {!emailStatus ? (
                !isLeadLocked && (
                <button
                  onClick={() => handleVerifyEmail(officeEmail, false)}
                  disabled={isVerifyingEmail}
                  className="text-[10px] uppercase font-bold tracking-wider px-2.5 py-1 rounded-md bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 transition-all cursor-pointer flex items-center gap-1"
                >
                  <ShieldCheck size={11} className="text-blue-500" />
                  {isVerifyingEmail ? "Verifying..." : "Verify Email"}
                </button>
                )
              ) : (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={`text-[10px] uppercase font-bold tracking-wider px-2.5 py-1 rounded-md border flex items-center gap-1 shadow-2xs ${
                    normalized === 'VALID' || normalized === 'DELIVERABLE' || normalized === 'VERIFIED' || normalized === 'ACTIVE'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                      : normalized === 'CATCH_ALL' || normalized === 'RISKY'
                        ? 'bg-amber-50 text-amber-700 border-amber-300'
                        : normalized === 'UNKNOWN'
                          ? 'bg-slate-100 text-slate-700 border-slate-300'
                          : 'bg-rose-50 text-rose-700 border-rose-300'
                  }`}>
                    {normalized === 'VALID' || normalized === 'DELIVERABLE' || normalized === 'VERIFIED' || normalized === 'ACTIVE'
                      ? '✓ DELIVERABLE (Verified)'
                      : normalized === 'CATCH_ALL' || normalized === 'RISKY'
                        ? '⚠️ RISKY (Catch-All Domain)'
                        : normalized === 'UNKNOWN'
                          ? 'ℹ UNKNOWN (Server Protected)'
                          : '❌ UNDELIVERABLE (Mailbox Not Found)'}
                  </span>
                  {!isLeadLocked && (
                  <button
                    onClick={() => handleVerifyEmail(officeEmail, true)}
                    disabled={isVerifyingEmail}
                    className="text-[10px] text-slate-500 hover:text-blue-600 underline cursor-pointer ml-1"
                    title="Force re-verify email via Gateway"
                  >
                    {isVerifyingEmail ? "..." : "Re-check"}
                  </button>
                  )}
                </div>
              )}
            </div>
            <DomainAgeBadge emailOrDomain={officeEmail} loan={loan} />
          </div>
        );
      })()
    }],
    [{ label: "Screened By", value: ((loan as any)?.assigned_agent_name || loan?.rm || (loan as any)?.rm_name || (loan as any)?.rmName || (loan as any)?.assignedTo || "—").toUpperCase() }, { label: "Screened On", value: loan?.appliedOn || loan?.receivedOn || (loan?.created_at ? new Date(loan.created_at).toLocaleDateString('en-IN') : "—") }],
  ];

  // 1. LEFT CARD: Aadhaar KYC Data (Official Government Identity Record strictly from Aadhaar)
  const aadhaarData = loan?.ekyc?.aadhaar;
  const rawAadhaarData = (typeof aadhaarData?.rawData === 'string'
    ? (() => { try { return JSON.parse(aadhaarData.rawData); } catch { return null; } })()
    : aadhaarData?.rawData) ||
    (typeof (loan as any)?.aadhaar_data === 'string'
      ? (() => { try { return JSON.parse((loan as any).aadhaar_data); } catch { return null; } })()
      : (loan as any)?.aadhaar_data);

  const xmlData = rawAadhaarData?.aadhaar_xml_data || rawAadhaarData?.data?.aadhaar_xml_data || rawAadhaarData?.data || rawAadhaarData?.digilocker_metadata || {};
  const digiMeta = rawAadhaarData?.digilocker_metadata || rawAadhaarData?.data?.digilocker_metadata || {};
  const rawAddrCandidate = xmlData.address || xmlData.split_address || digiMeta.address || digiMeta.split_address || rawAadhaarData?.split_address || rawAadhaarData?.address;
  const xmlAddr = rawAddrCandidate && typeof rawAddrCandidate === 'object' ? rawAddrCandidate : {};
  const assembledXmlAddr = [
    xmlAddr.house || xmlAddr.house_no,
    xmlAddr.street,
    xmlAddr.landmark,
    xmlAddr.loc || xmlAddr.locality,
    xmlAddr.vtc,
    xmlAddr.po || xmlAddr.post_office,
    xmlAddr.subdist || xmlAddr.sub_district,
    xmlAddr.dist || xmlAddr.district,
    xmlAddr.state,
    xmlData.zip || xmlAddr.pincode || xmlAddr.postal_code || xmlAddr.pc || digiMeta.pincode
  ].filter(Boolean).join(', ');

  const resolvedAadhaarAddr = (aadhaarData?.address && aadhaarData.address !== '—' ? aadhaarData.address : null) ||
    xmlData.full_address || digiMeta.full_address || rawAadhaarData?.full_address || rawAadhaarData?.permanent_address ||
    (typeof xmlData.address === 'string' ? xmlData.address : '') ||
    (typeof digiMeta.address === 'string' ? digiMeta.address : '') ||
    (typeof rawAadhaarData?.address === 'string' ? rawAadhaarData.address : '') ||
    assembledXmlAddr || "";

  const aadhaarAddress = resolvedAadhaarAddr || "—";

  const parsedPinFromAadhaar = resolvedAadhaarAddr ? (String(resolvedAadhaarAddr).match(/\b(\d{6})\b\s*$/)?.[1] || String(resolvedAadhaarAddr).match(/\b(\d{6})\b/)?.[1] || '') : '';
  const parsedDistFromAadhaar = resolvedAadhaarAddr ? (String(resolvedAadhaarAddr).match(/\bDIST(?:RICT)?\s*[:\-]\s*([^,\-\d]+)/i)?.[1]?.trim() || '') : '';
  const parsedStateFromAadhaar = resolvedAadhaarAddr ? (String(resolvedAadhaarAddr).match(/,\s*([A-Za-z][A-Za-z\s&]+?)\s*(?:[-–,]\s*\d{6}\b|\b\d{6}\b)\s*$/)?.[1]?.trim() || '') : '';

  const aadhaarDistrict = (aadhaarData?.district && aadhaarData.district !== '—' ? aadhaarData.district : null) ||
    xmlAddr.dist || xmlAddr.district || xmlAddr.city || xmlAddr.vtc || xmlData.dist || xmlData.district || digiMeta.district || rawAadhaarData?.district || parsedDistFromAadhaar || "—";

  const aadhaarState = (aadhaarData?.state && aadhaarData.state !== '—' ? aadhaarData.state : null) ||
    xmlAddr.state || xmlData.state || digiMeta.state || rawAadhaarData?.state || parsedStateFromAadhaar || "—";

  const aadhaarPincode = (aadhaarData?.pincode && aadhaarData.pincode !== '—' ? aadhaarData.pincode : null) ||
    xmlData.zip || xmlData.pincode || digiMeta.pincode || xmlAddr.pincode || xmlAddr.postal_code || xmlAddr.zip || xmlAddr.pc || rawAadhaarData?.pincode || parsedPinFromAadhaar || "—";

  const aadhaarResidence = [
    { label: "Address", value: String(aadhaarAddress || "—").toUpperCase() },
    { label: "District", value: String(aadhaarDistrict || "—").toUpperCase() },
    { label: "State", value: String(aadhaarState || "—").toUpperCase() },
    { label: "Pincode", value: String(aadhaarPincode || "—") },
    { label: "Address Type", value: String(aadhaarData?.address_type || xmlData?.address_type || "RESIDENTIAL").toUpperCase() },
  ];

  // 2. RIGHT CARD: User Declared Data strictly from Signup / Onboarding
  const rawDeclaredType = ((loan as any)?.residence_type || (loan as any)?.residenceType || (loan as any)?.address_type || loan?.residence_type || "");
  const userDeclaredResType = rawDeclaredType ? String(rawDeclaredType).trim() : "—";
  const isRented = /rent/i.test(userDeclaredResType);

  const userAddressLine1 = loan?.current_address || loan?.address || (loan as any)?.rented_address || (loan as any)?.rentedAddress || (loan as any)?.address1 || (loan as any)?.address_line1 || "—";
  const userAddressLine2 = (loan as any)?.address_line2 || (loan as any)?.address_line_2 || (loan?.city ? `${loan.city}, ${loan.state || 'India'}` : "—");
  const userCity = loan?.city || (loan as any)?.residence_city || (loan as any)?.residenceCity || "—";
  const userState = loan?.state || (loan as any)?.residence_state || (loan as any)?.residenceState || "—";
  const userPincode = loan?.pincode || (loan as any)?.residence_pincode || (loan as any)?.residencePincode || "—";

  const userResidenceSince = (loan as any)?.residence_since || (loan as any)?.residenceSince || (loan as any)?.residing_since || "";

  const currentResidence = [
    { label: "Address Line 1", value: String(userAddressLine1 || "—").toUpperCase() },
    { label: "Address Line 2", value: String(userAddressLine2 || "—").toUpperCase() },
    { label: "City", value: String(userCity || "—").toUpperCase() },
    { label: "State", value: String(userState || "—").toUpperCase() },
    { label: "Pincode", value: String(userPincode || "—") },
    { label: "Residence Type", value: userDeclaredResType.toUpperCase() },
    { label: "Residence Since", value: userResidenceSince ? String(userResidenceSince).toUpperCase() : "—" },
    { label: "Ownership Status", value: userDeclaredResType.toUpperCase() },
  ];

  // 3. THIRD CARD: Office / Workplace Address (User Declared from Step 6 of onboarding or RM Edit)
  const officeAddressFull = (loan as any)?.work_address || (loan as any)?.office_address || (loan as any)?.workplace_address || (loan as any)?.employer_address || (loan as any)?.workAddress || (loan as any)?.officeAddress || (loan as any)?.employment?.workAddress || (loan as any)?.employment?.work_address || "";
  const officeCity = (loan as any)?.work_city || (loan as any)?.office_city || (loan as any)?.workCity || (loan as any)?.officeCity || (loan as any)?.employment?.workCity || (loan as any)?.employment?.work_city || "";
  const officeState = (loan as any)?.work_state || (loan as any)?.office_state || (loan as any)?.workState || (loan as any)?.officeState || (loan as any)?.employment?.workState || (loan as any)?.employment?.work_state || "";
  const officePincode = (loan as any)?.work_pincode || (loan as any)?.office_pincode || (loan as any)?.workPincode || (loan as any)?.officePincode || (loan as any)?.employment?.workPincode || (loan as any)?.employment?.work_pincode || "";
  const officeEmployer = (loan as any)?.employer_name || (loan as any)?.company_name || (loan as any)?.employerName || (loan as any)?.employment?.employerName || (loan as any)?.employment?.companyName || (loan as any)?.company || loan?.ekyc?.uan?.employer || "";
  const officeDesignation = (loan as any)?.designation || (loan as any)?.employment?.designation || (loan as any)?.role || loan?.ekyc?.uan?.designation || "";
  const officeEmailVal = loan?.official_email || loan?.corporateEmail || (loan as any)?.work_email || (loan as any)?.employment?.officialEmail || (loan as any)?.employment?.corporateEmail || "";

  const officeResidence = [
    { label: "Employer / Company", value: officeEmployer ? String(officeEmployer).toUpperCase() : "—" },
    { label: "Designation", value: officeDesignation ? String(officeDesignation).toUpperCase() : "—" },
    { label: "Office Address", value: officeAddressFull ? String(officeAddressFull).toUpperCase() : "—" },
    { label: "City", value: officeCity ? String(officeCity).toUpperCase() : "—" },
    { label: "State", value: officeState ? String(officeState).toUpperCase() : "—" },
    { label: "Pincode", value: officePincode ? String(officePincode).toUpperCase() : "—" },
    { label: "Corporate Email", value: officeEmailVal ? String(officeEmailVal).toUpperCase() : "—" },
    { label: "Address Type", value: "OFFICE / WORKPLACE" },
  ];

  const incomeVal = (loan as any)?.monthly_income || (loan as any)?.monthlyIncome || (loan as any)?.salary || (loan as any)?.income || (loan as any)?.netSalary || (loan as any)?.employment?.monthlyIncome;
  const formattedIncome = incomeVal && !isNaN(Number(incomeVal)) && Number(incomeVal) > 0
    ? `₹ ${Number(incomeVal).toLocaleString('en-IN')}`
    : (incomeVal && incomeVal !== '0' && incomeVal !== 0 ? `₹ ${incomeVal}` : "—");

  const BASIC_FIELDS: InlineFieldConfig[] = [
    { key: "first_name", label: "First Name" },
    { key: "last_name", label: "Surname / Last Name" },
    { key: "gender", label: "Gender", type: "select", options: ["Male", "Female", "Other"] },
    { key: "dob", label: "Date of Birth", type: "date" },
    { key: "pan_number", label: "PAN Card Number", uppercase: true, mono: true, maxLength: 10 },
    { key: "father_name", label: "Father Name" },
    { key: "mother_name", label: "Mother Name" },
    { key: "marital_status", label: "Marital Status", type: "select", options: ["Single", "Married", "Divorced", "Widowed"] },
    { key: "religion", label: "Religion", type: "select", options: ["Hindu", "Muslim", "Sikh", "Christian", "Jain", "Buddhist", "Other"] },
    { key: "education", label: "Education", type: "select", options: ["Graduate", "Post Graduate", "12th / High School", "10th", "Diploma", "Doctorate", "Other"] },
    { key: "mobile", label: "Primary Mobile", type: "tel", maxLength: 10, transform: (v) => v.replace(/\D/g, "") },
    { key: "alternate_mobile", label: "Alternate Mobile", type: "tel", maxLength: 10, transform: (v) => v.replace(/\D/g, "") },
    { key: "email", label: "Email Personal", type: "email" },
    { key: "official_email", label: "Email Office", type: "email" },
  ];

  const AADHAAR_RES_FIELDS: InlineFieldConfig[] = [
    { key: "aadhaar_address", label: "Address", type: "textarea", colSpan2: true },
    { key: "aadhaar_district", label: "District" },
    { key: "aadhaar_state", label: "State" },
    { key: "aadhaar_pincode", label: "Pincode", maxLength: 6, mono: true, transform: (v) => v.replace(/\D/g, "") },
  ];

  const CURRENT_RES_FIELDS: InlineFieldConfig[] = [
    { key: "current_address", label: "Address Line 1", type: "textarea", colSpan2: true },
    { key: "address_line2", label: "Address Line 2", colSpan2: true },
    { key: "city", label: "City" },
    { key: "state", label: "State" },
    { key: "pincode", label: "Pincode", maxLength: 6, mono: true, transform: (v) => v.replace(/\D/g, "") },
    { key: "residence_type", label: "Residence Type", type: "select", options: ["Owned", "Rented", "Parental", "Company Provided", "PG / Hostel", "Other"] },
    { key: "residence_since", label: "Residence Since", placeholder: "e.g. 2021 or 3 Years" },
  ];

  const OFFICE_RES_FIELDS: InlineFieldConfig[] = [
    { key: "employer_name", label: "Employer / Company" },
    { key: "designation", label: "Designation" },
    { key: "work_address", label: "Office Address", type: "textarea", colSpan2: true },
    { key: "work_city", label: "City" },
    { key: "work_state", label: "State" },
    { key: "work_pincode", label: "Pincode", maxLength: 6, mono: true, transform: (v) => v.replace(/\D/g, "") },
    { key: "official_email", label: "Corporate Email", type: "email" },
  ];

  const EMPLOYMENT_FIELDS: InlineFieldConfig[] = [
    { key: "employer_name", label: "Employer Name" },
    { key: "employment_type", label: "Employer Type", type: "select", options: ["Salaried", "Self-Employed", "Business", "Freelancer"] },
    { key: "work_address", label: "Office Address Line", type: "textarea", colSpan2: true },
    { key: "work_city", label: "City" },
    { key: "work_state", label: "State" },
    { key: "work_pincode", label: "Pincode", maxLength: 6, mono: true, transform: (v) => v.replace(/\D/g, "") },
    { key: "designation", label: "Designation" },
    { key: "employed_since", label: "Employed Since", placeholder: "e.g. Jan 2022 or 3 Years" },
    { key: "official_email", label: "Corporate Email", type: "email" },
    { key: "monthly_income", label: "Monthly Income (₹)", type: "number" },
    { key: "salary_date", label: "Salary Date", placeholder: "e.g. 1st / 7th" },
    { key: "salary_mode", label: "Salary Mode", type: "select", options: ["Bank Transfer", "NEFT/IMPS", "UPI", "Cash", "Cheque"] },
    { key: "company_type", label: "Company Type", placeholder: "e.g. Private Ltd / MNC" },
    { key: "industry", label: "Industry", placeholder: "e.g. IT / BFSI" },
  ];

  const REF_INLINE_FIELDS: InlineFieldConfig[] = [
    { key: "name", label: "Reference Name" },
    { key: "relationship", label: "Relation", type: "select", options: ["Friend", "Brother", "Sister", "Father", "Mother", "Spouse", "Colleague", "Relative", "Neighbour", "Other"] },
    { key: "mobile", label: "Mobile Number", type: "tel", maxLength: 10, mono: true, transform: (v) => v.replace(/\D/g, "") },
    { key: "address", label: "Address / City", colSpan2: true },
  ];

  const openSectionEditor = (
    sec: "basic" | "aadhaarResidence" | "currentResidence" | "officeResidence" | "employment"
  ) => {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Editing details is locked.");
      return;
    }
    if (editingSection === sec) {
      setEditingSection(null);
      return;
    }
    let nextForm: Record<string, string> = {};
    if (sec === "basic") {
      nextForm = {
        first_name: cleanDisplayValue(firstName),
        last_name: cleanDisplayValue(surname),
        gender: cleanDisplayValue(genderVal),
        dob: normalizeDateForInput(rawDobVal),
        pan_number: cleanDisplayValue(panNumberVal).toUpperCase(),
        father_name: cleanDisplayValue(fatherNameVal),
        mother_name: cleanDisplayValue(motherNameVal),
        marital_status: cleanDisplayValue(maritalStatusVal),
        religion: cleanDisplayValue(religionVal),
        education: cleanDisplayValue(educationVal),
        mobile: cleanDisplayValue(loan?.mobile || (loan as any)?.phone),
        alternate_mobile: cleanDisplayValue((loan as any)?.alternateMobile || (loan as any)?.alternate_mobile),
        email: cleanDisplayValue(personalEmailVal),
        official_email: cleanDisplayValue(officeEmailVal),
      };
    } else if (sec === "aadhaarResidence") {
      nextForm = {
        aadhaar_address: cleanDisplayValue(aadhaarAddress),
        aadhaar_district: cleanDisplayValue(aadhaarDistrict),
        aadhaar_state: cleanDisplayValue(aadhaarState),
        aadhaar_pincode: cleanDisplayValue(aadhaarPincode),
      };
    } else if (sec === "currentResidence") {
      nextForm = {
        current_address: cleanDisplayValue(userAddressLine1),
        address_line2: cleanDisplayValue((loan as any)?.address_line2 || (loan as any)?.address_line_2),
        city: cleanDisplayValue(userCity),
        state: cleanDisplayValue(userState),
        pincode: cleanDisplayValue(userPincode),
        residence_type: cleanDisplayValue(userDeclaredResType),
        residence_since: cleanDisplayValue(userResidenceSince),
      };
    } else if (sec === "officeResidence") {
      nextForm = {
        employer_name: cleanDisplayValue(officeEmployer),
        designation: cleanDisplayValue(officeDesignation),
        work_address: cleanDisplayValue(officeAddressFull),
        work_city: cleanDisplayValue(officeCity),
        work_state: cleanDisplayValue(officeState),
        work_pincode: cleanDisplayValue(officePincode),
        official_email: cleanDisplayValue(officeEmailVal),
      };
    } else {
      nextForm = {
        employer_name: cleanDisplayValue(officeEmployer),
        employment_type: cleanDisplayValue((loan as any)?.employment_type || (loan as any)?.employment?.employmentType),
        work_address: cleanDisplayValue(officeAddressFull),
        work_city: cleanDisplayValue(officeCity),
        work_state: cleanDisplayValue(officeState),
        work_pincode: cleanDisplayValue(officePincode),
        designation: cleanDisplayValue(officeDesignation),
        employed_since: cleanDisplayValue((loan as any)?.employed_since || (loan as any)?.employedSince || loan?.ekyc?.uan?.joinedOn),
        official_email: cleanDisplayValue(officeEmailVal),
        monthly_income: cleanDisplayValue(incomeVal),
        salary_date: cleanDisplayValue((loan as any)?.salary_date || (loan as any)?.employment?.salaryDate),
        salary_mode: cleanDisplayValue((loan as any)?.salary_mode || (loan as any)?.employment?.salaryMode),
        company_type: cleanDisplayValue((loan as any)?.company_type || (loan as any)?.employment?.companyType),
        industry: cleanDisplayValue((loan as any)?.industry || (loan as any)?.employment?.industry),
      };
    }
    setSectionForm(nextForm);
    setInitialSectionForm(nextForm);
    setEditingSection(sec);
  };

  const getSectionFields = (sec: typeof editingSection): InlineFieldConfig[] => {
    switch (sec) {
      case "basic": return BASIC_FIELDS;
      case "aadhaarResidence": return AADHAAR_RES_FIELDS;
      case "currentResidence": return CURRENT_RES_FIELDS;
      case "officeResidence": return OFFICE_RES_FIELDS;
      case "employment": return EMPLOYMENT_FIELDS;
      default: return [];
    }
  };

  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSection) return;
    const fields = getSectionFields(editingSection);
    const { changedKeys, payload } = extractChangedFields(
      sectionForm,
      initialSectionForm,
      fields.map((f) => f.key)
    );
    if (changedKeys.length === 0) {
      toast.info("No changes made");
      setEditingSection(null);
      return;
    }
    if (editingSection === "basic") {
      if (changedKeys.includes("first_name") || changedKeys.includes("last_name")) {
        const combinedName = `${sectionForm.first_name || ""} ${sectionForm.last_name || ""}`.trim();
        if (combinedName) payload.name = combinedName;
      }
      if (payload.pan_number) payload.pan = String(payload.pan_number).toUpperCase();
    }
    setIsSavingSection(true);
    try {
      const result = await saveLeadFields(resolveEditableLeadId(loan, rawLoan), payload, {
        changedFields: changedKeys,
        successMessage: "Personal / address details updated!",
        onSuccessData: (updated) => {
          if (updated) setLocalLoan(updated);
          else setLocalLoan((prev: any) => ({ ...prev, ...payload }));
        },
        onReload,
      });
      if (result.ok) setEditingSection(null);
    } finally {
      setIsSavingSection(false);
    }
  };

  const openRefEditor = (refItem: any, idx: number) => {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Editing references is locked.");
      return;
    }
    const key = String(refItem.id || refItem.sr || idx);
    if (editingRefKey === key) {
      setEditingRefKey(null);
      return;
    }
    setEditingRefMeta(refItem);
    setRefForm({
      name: cleanDisplayValue(refItem.name),
      relationship: cleanDisplayValue(refItem.reference || refItem.relationship) || "Friend",
      mobile: cleanDisplayValue(refItem.mobile).replace(/\D/g, "").slice(-10),
      address: cleanDisplayValue(refItem.address),
    });
    setEditingRefKey(key);
  };

  const handleSaveRefRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRefMeta) return;
    const slot = Number(editingRefMeta.slot_index || editingRefMeta.sr || 1);
    const cleanMob = (refForm.mobile || "").replace(/\D/g, "").slice(-10);
    const payload: Record<string, any> = {
      [`reference${slot}_name`]: (refForm.name || "").trim(),
      [`reference${slot}_phone`]: cleanMob,
      [`reference${slot}_relation`]: (refForm.relationship || "").trim(),
      [`reference${slot}_address`]: (refForm.address || "").trim(),
      references: [
        {
          id: editingRefMeta.id,
          slot,
          name: (refForm.name || "").trim(),
          mobile: cleanMob,
          relationship: (refForm.relationship || "").trim(),
          address: (refForm.address || "").trim(),
        },
      ],
    };
    setIsSavingRef(true);
    try {
      const result = await saveLeadFields(resolveEditableLeadId(loan, rawLoan), payload, {
        changedFields: [`reference${slot}_name`, `reference${slot}_phone`, `reference${slot}_relation`, `reference${slot}_address`],
        successMessage: `Reference #${slot} updated!`,
        onSuccessData: (updated) => {
          if (updated) setLocalLoan(updated);
        },
        onReload,
      });
      if (result.ok) setEditingRefKey(null);
    } finally {
      setIsSavingRef(false);
    }
  };

  const employment = [
    { label: "Employer Name", value: officeEmployer ? String(officeEmployer).toUpperCase() : "—" },
    { label: "Office Address Line", value: officeAddressFull ? String(officeAddressFull).toUpperCase() : (loan?.ekyc?.uan?.officeLocation?.toUpperCase() || "—") },
    { label: "City", value: officeCity ? String(officeCity).toUpperCase() : "—" },
    { label: "State", value: officeState ? String(officeState).toUpperCase() : "—" },
    { label: "Pincode", value: officePincode ? String(officePincode).toUpperCase() : "—" },
    { label: "Employer Type", value: (loan as any)?.employment_type?.toUpperCase() || (loan as any)?.employment?.employmentType?.toUpperCase() || (loan as any)?.employerType || loan?.ekyc?.uan?.employmentType?.toUpperCase() || "—" },
    { label: "Designation", value: officeDesignation ? String(officeDesignation).toUpperCase() : "—" },
    { label: "Employed Since", value: (loan as any)?.employed_since || (loan as any)?.employedSince || loan?.ekyc?.uan?.joinedOn || (loan as any)?.experience_years || "—" },
    { label: "Corporate Email", value: officeEmailVal ? String(officeEmailVal).toUpperCase() : "—" },
    { label: "Monthly Income", value: formattedIncome },
  ];

  const [expandedRefs, setExpandedRefs] = useState<number[]>([]);
  const toggleRef = (idx: number) => {
    setExpandedRefs(prev => prev.includes(idx) ? prev.filter(i => i !== idx) : [...prev, idx]);
  };

  const getRefVal = (...vals: any[]) => {
    for (const v of vals) {
      if (v !== undefined && v !== null && v !== "" && v !== "—" && v !== "null" && v !== "undefined") {
        return typeof v === "string" ? v.trim() : v;
      }
    }
    return "—";
  };

  const isHiddenBureauOrPrefillRef = (r: any) => {
    if (!r) return true;
    const idStr = String(r.id || '').trim();
    const rel = String(r.relationship || r.reference || r.relation || '').trim();
    const nm = String(r.name || r.reference_name || '').trim();
    if (/^(bureau_|prefill_)/i.test(idStr)) return true;
    if (/(crif|cibil|experian|bureau)\s*contact/i.test(rel)) return true;
    if (/^(discovered\s*(contact|mobile(\s*record)?)|alternate\s*contact)$/i.test(rel)) return true;
    if (/\((CRIF|CIBIL|EXPERIAN|Bureau)\)\s*$/i.test(nm)) return true;
    return false;
  };

  const rawRefsList = Array.isArray((loan as any)?.references)
    ? (loan as any).references.filter((r: any) => !isHiddenBureauOrPrefillRef(r))
    : [];

  const refs = rawRefsList.map((r: any, idx: number) => {
    let apiData: any = null;
    if (r.api_response) {
      try {
        apiData = typeof r.api_response === 'string' ? JSON.parse(r.api_response) : r.api_response;
      } catch (e) { }
    }
    const rawData = apiData?.data || apiData?.result || apiData || {};
    const primary = rawData?.primary_result || (Array.isArray(rawData?.results) && rawData.results[0]) || (Array.isArray(rawData?.records) && rawData.records[0]) || rawData;
    const allRecords: any[] = Array.isArray(rawData?.results) ? rawData.results : (Array.isArray(rawData?.records) ? rawData.records : (Array.isArray(apiData?.records) ? apiData.records : []));

    // Address extraction & multiple address splitting
    let apiAddr: string | null = null;
    const rawAddr = primary?.address || rawData?.address || apiData?.address;
    if (typeof rawAddr === 'string' && rawAddr.trim()) {
      apiAddr = rawAddr.trim();
    } else if (Array.isArray(rawAddr) && rawAddr.length > 0) {
      const first = rawAddr[0];
      if (typeof first === 'object' && first !== null) {
        apiAddr = [
          first.first_line_of_address || first.line1,
          first.second_line_of_address || first.line2,
          first.third_line_of_address,
          first.city,
          first.state,
          first.postal_code || first.pincode
        ].filter(Boolean).join(', ');
      } else if (typeof first === 'string') {
        apiAddr = first;
      }
    } else if (typeof rawAddr === 'object' && rawAddr !== null) {
      apiAddr = [
        rawAddr.first_line_of_address || rawAddr.line1,
        rawAddr.second_line_of_address || rawAddr.line2,
        rawAddr.city,
        rawAddr.state,
        rawAddr.postal_code || rawAddr.pincode
      ].filter(Boolean).join(', ');
    }

    const fullAddress = getRefVal(r.selected_address, r.address, apiAddr);
    const addressList: string[] = fullAddress && fullAddress !== "—"
      ? fullAddress.split('|').map((s: string) => s.trim()).filter(Boolean)
      : [];

    const verifiedName = getRefVal(primary?.name, rawData?.name, apiData?.name, r.verified_name);
    const applicantName = getRefVal(r.reference_name, r.name);
    const fatherName = getRefVal(primary?.fname, rawData?.fname, primary?.father_name, rawData?.father_name, r.father_name);
    const altPhone = getRefVal(primary?.alt, primary?.alt_mobile, rawData?.alt, rawData?.alt_mobile, r.alt_phone);
    const govId = getRefVal(primary?.id, rawData?.id, r.gov_id);
    const circle = getRefVal(primary?.circle, rawData?.circle, r.circle);
    const country = getRefVal(primary?.country, rawData?.country, r.country, "India 🇮🇳 (+91)");
    const matchScore = getRefVal(primary?.match_score, rawData?.match_score, r.match_score, r.score);
    const dob = getRefVal(r.dob, r.date_of_birth, rawData?.dob, primary?.dob);
    const age = getRefVal(r.age, rawData?.age, primary?.age);
    const gender = getRefVal(r.gender, rawData?.gender, primary?.gender);
    const pan = getRefVal(r.pan, r.pan_number, rawData?.pan, (govId && /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i.test(String(govId).trim()) ? String(govId).trim().toUpperCase() : null));
    const email = getRefVal(r.email, rawData?.email, primary?.email);
    const confidence = primary?.confidence !== undefined ? primary.confidence : rawData?.confidence;
    const totalRecords = rawData?.total_records || rawData?.records_count || (allRecords.length > 0 ? allRecords.length : 1);

    const isErrorResponse = Boolean(
      apiData && (
        apiData.status === 'error' ||
        apiData.status_message === 'failed' ||
        apiData.isServiceDown ||
        (apiData.http_response_code && apiData.http_response_code >= 400) ||
        (typeof apiData.message === 'string' && /unauthorized|api key|failed|server error/i.test(apiData.message)) ||
        (typeof apiData.error === 'string' && /unauthorized|api key|failed|server error/i.test(apiData.error))
      )
    );

    const hasApiMeaningfulData = Boolean(
      apiData &&
      !isErrorResponse &&
      (
        (verifiedName && verifiedName !== '—') ||
        (fatherName && fatherName !== '—') ||
        (govId && govId !== '—') ||
        (fullAddress && fullAddress !== '—') ||
        (pan && pan !== '—') ||
        (dob && dob !== '—') ||
        allRecords.length > 0
      )
    );

    const isEnriched = !isErrorResponse && Boolean(
      hasApiMeaningfulData ||
      (verifiedName && verifiedName !== '—' && verifiedName.toLowerCase() !== applicantName.toLowerCase()) ||
      (fatherName && fatherName !== '—') ||
      (govId && govId !== '—') ||
      (fullAddress && fullAddress !== '—') ||
      (pan && pan !== '—') ||
      (dob && dob !== '—')
    );

    const resolvedMobileStr = getRefVal(r.mobile_number, r.mobile, r.phone, primary?.mobile, rawData?.mobile, rawData?.phone);
    const cleanRefMobile = String(resolvedMobileStr || '').replace(/\D/g, '').slice(-10);
    const refAttemptKey = loan?.id && cleanRefMobile ? `${loan.id}_${cleanRefMobile}` : '';
    const statusUpper = String(r.status || '').toUpperCase();
    const isAttemptLocked = Boolean(
      r.prefill_attempted ||
      (refAttemptKey && attemptedRefKeys.has(refAttemptKey)) ||
      ['FAILED', 'LOCKED', 'ATTEMPTED', 'NOT_FOUND'].includes(statusUpper) ||
      (!isEnriched && !isErrorResponse && (statusUpper === 'VERIFIED' || Boolean(apiData)))
    );

    return {
      ...r,
      sr: idx + 1,
      id: r.id || idx + 1,
      name: applicantName !== "—" ? applicantName : (verifiedName !== "—" ? verifiedName : `Reference ${idx + 1}`),
      applicant_name: applicantName,
      verified_name: verifiedName,
      reference: getRefVal(r.relationship, r.reference, r.relation, 'Reference'),
      mobile: resolvedMobileStr,
      cleanMobile: cleanRefMobile,
      loanId: getRefVal(r.loanId, r.leadId, r.loan_id, r.lead_id),
      status: isEnriched ? 'VERIFIED' : (isErrorResponse ? 'SERVER_DOWN' : (isAttemptLocked ? 'FAILED' : getRefVal(r.status === 'VERIFIED' ? null : r.status, 'PENDING'))),
      notes: getRefVal(r.notes),
      dob,
      age,
      gender,
      pan,
      email,
      score: matchScore,
      match_score: matchScore,
      confidence,
      father_name: fatherName,
      alt_phone: altPhone,
      gov_id: govId,
      circle,
      country,
      selected_address: fullAddress,
      address_list: addressList,
      records: allRecords,
      total_records: totalRecords,
      isEnriched,
      isAttemptLocked,
      isErrorResponse,
      apiData
    };
  });

  return (
    <div className="space-y-3">
      {/* Basic profile */}
      <SectionCard
        title="Basic profile"
        subtitle="Applicant identity, screening, and contact information"
        icon={<FileText size={15} />}
        action={
          <div className="flex items-center gap-2">
            {!isLeadLocked && (
              <InlineEditTrigger
                isEditing={editingSection === "basic"}
                onClick={() => openSectionEditor("basic")}
                label="Edit Profile"
              />
            )}
            {onReload && (
              <button
                type="button"
                onClick={onReload}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition-all cursor-pointer"
                title="Reload Personal Data"
              >
                <RefreshCw size={11} className="text-slate-500" />
                <span>Reload</span>
              </button>
            )}
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">14 fields</span>
          </div>
        }
        accent="blue"
      >
        {editingSection === "basic" ? (
          <InlineEditGrid
            fields={BASIC_FIELDS}
            values={sectionForm}
            onChange={(k, v) => setSectionForm((prev) => ({ ...prev, [k]: v }))}
            onSubmit={handleSaveSection}
            onCancel={() => setEditingSection(null)}
            isSaving={isSavingSection}
            saveLabel="Save Profile"
          />
        ) : (
          <TwoColGrid rows={basic} />
        )}
      </SectionCard>

      <div className="grid gap-3.5 lg:grid-cols-2">
        <SectionCard
          title="Residence (Owned)"
          subtitle="Residential verification details (From Aadhaar KYC)"
          icon={<FileText size={15} />}
          action={
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">Aadhaar KYC</span>
              {!isLeadLocked && (
                <InlineEditTrigger
                  isEditing={editingSection === "aadhaarResidence"}
                  onClick={() => openSectionEditor("aadhaarResidence")}
                  label="Edit Address"
                />
              )}
            </div>
          }
          accent="green"
        >
          {editingSection === "aadhaarResidence" ? (
            <InlineEditGrid
              fields={AADHAAR_RES_FIELDS}
              values={sectionForm}
              onChange={(k, v) => setSectionForm((prev) => ({ ...prev, [k]: v }))}
              onSubmit={handleSaveSection}
              onCancel={() => setEditingSection(null)}
              isSaving={isSavingSection}
              saveLabel="Save Aadhaar Address"
            />
          ) : (
            <TwoColGrid rows={aadhaarResidence} />
          )}
        </SectionCard>
        <SectionCard
          title={`Residence (${isRented ? 'Rented' : 'Declared'})`}
          subtitle="Secondary residency evidence (Signup / Declared)"
          icon={<FileText size={15} />}
          action={
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">{userDeclaredResType.toUpperCase()}</span>
              {!isLeadLocked && (
                <InlineEditTrigger
                  isEditing={editingSection === "currentResidence"}
                  onClick={() => openSectionEditor("currentResidence")}
                  label="Edit Address"
                />
              )}
            </div>
          }
          accent="blue"
        >
          {editingSection === "currentResidence" ? (
            <InlineEditGrid
              fields={CURRENT_RES_FIELDS}
              values={sectionForm}
              onChange={(k, v) => setSectionForm((prev) => ({ ...prev, [k]: v }))}
              onSubmit={handleSaveSection}
              onCancel={() => setEditingSection(null)}
              isSaving={isSavingSection}
              saveLabel="Save Residence"
            />
          ) : (
            <TwoColGrid rows={currentResidence} />
          )}
        </SectionCard>
      </div>

      <div className="grid gap-3.5 lg:grid-cols-2">
        <SectionCard
          title="Office / Workplace Address"
          subtitle="Corporate premise & work address (User Declared)"
          icon={<Building2 size={15} className="text-purple-600" />}
          action={
            <div className="flex items-center gap-1.5">
              {officeAddressFull && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(officeAddressFull);
                    toast.success("Office address copied to clipboard!");
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold shadow-2xs transition active:scale-95 cursor-pointer"
                  title="Copy full office address"
                >
                  <Copy size={11} />
                  <span>Copy Address</span>
                </button>
              )}
              {!isLeadLocked && (
                <InlineEditTrigger
                  isEditing={editingSection === "officeResidence"}
                  onClick={() => openSectionEditor("officeResidence")}
                  label="Edit Office"
                />
              )}
            </div>
          }
          accent="purple"
        >
          {editingSection === "officeResidence" ? (
            <InlineEditGrid
              fields={OFFICE_RES_FIELDS}
              values={sectionForm}
              onChange={(k, v) => setSectionForm((prev) => ({ ...prev, [k]: v }))}
              onSubmit={handleSaveSection}
              onCancel={() => setEditingSection(null)}
              isSaving={isSavingSection}
              saveLabel="Save Office Address"
            />
          ) : (
            <TwoColGrid rows={officeResidence} />
          )}
        </SectionCard>

        <SectionCard
          title="Employment"
          subtitle="Workplace, designation, and employer details"
          icon={<Briefcase size={15} />}
          action={
            <div className="flex items-center gap-2">
              {!isLeadLocked && (
                <InlineEditTrigger
                  isEditing={editingSection === "employment"}
                  onClick={() => openSectionEditor("employment")}
                  label="Edit Employment"
                />
              )}
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">10 fields</span>
            </div>
          }
          accent="green"
        >
          {editingSection === "employment" ? (
            <InlineEditGrid
              fields={EMPLOYMENT_FIELDS}
              values={sectionForm}
              onChange={(k, v) => setSectionForm((prev) => ({ ...prev, [k]: v }))}
              onSubmit={handleSaveSection}
              onCancel={() => setEditingSection(null)}
              isSaving={isSavingSection}
              saveLabel="Save Employment"
            />
          ) : (
            <TwoColGrid rows={employment} />
          )}

          {(loan?.official_email || loan?.corporateEmail || (loan as any)?.work_email || (loan as any)?.company_email || loan?.company_name) && (
            <div className="mt-3">
              <DomainAgeBadge emailOrDomain={loan?.official_email || loan?.corporateEmail || (loan as any)?.work_email || (loan as any)?.company_email || loan?.company_name} loan={loan} />
            </div>
          )}
        </SectionCard>
      </div>

      {/* References Section */}
      <SectionCard
        title="References"
        subtitle="Reference contacts and linked loan or lead records in database (2 Primary + up to 6 Extra Contacts)"
        icon={<UsersRound size={16} />}
        action={
          !isLeadLocked ? (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('open-lead-edit', { detail: { tab: 5 } }))}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-teal-200 bg-teal-50 hover:bg-rose-100 text-rose-700 text-xs font-bold shadow-2xs transition-all cursor-pointer active:scale-95"
              title="Edit Reference Contacts directly in DB"
            >
              <Edit3 size={11} className="text-rose-600" />
              <span>Edit References</span>
            </button>
            <button
              type="button"
              disabled={refs.length >= 8}
              onClick={() => {
                if (refs.length >= 8) return;
                setNewRef({ name: "", mobile: "", relationship: "Friend", address: "", notes: "" });
                setRefError("");
                setRefSuccess("");
                setShowAddRefModal(true);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-bold shadow-md shadow-teal-900/20 transition-all ${
                refs.length >= 8
                  ? "bg-slate-400 cursor-not-allowed opacity-75"
                  : "bg-gradient-to-r from-[#0d9488] via-[#0f766e] to-[#042f2e] hover:brightness-110 active:scale-95 cursor-pointer"
              }`}
              title={refs.length >= 8 ? "Maximum 8 references reached (2 primary + 6 extra)" : "Add an additional reference contact for this user (up to 8 total)"}
            >
              <UserPlus size={13} />
              <span>{refs.length >= 8 ? "Max 8 Added" : "+ Add Reference"}</span>
            </button>
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">
              {refs.length}/8 contacts
            </span>
          </div>
          ) : (
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">
              {refs.length}/8 contacts
            </span>
          )
        }
        accent="blue"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[620px]">
            <thead>
              <tr style={{ backgroundColor: BLUE }} className="text-white">
                {["SR. NO.", "NAME", "RELATION", "MOBILE", "LOAN / LEAD ID", "PREFILL STATUS", ""].map(h => (
                  <th key={h} className="px-4 py-2.5 text-left font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {refs.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                    <div className="flex flex-col items-center justify-center gap-3 max-w-md mx-auto">
                      <div className="h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 border border-slate-200">
                        <UsersRound className="w-6 h-6 text-slate-400" />
                      </div>
                      <div>
                        <p className="font-bold text-sm text-slate-800">No Reference Contacts Found in Database</p>
                        <p className="text-xs text-slate-500 mt-1">
                          Applicant did not submit references during signup. You can add reference contacts manually.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 mt-1 flex-wrap justify-center">
                        <button
                          type="button"
                          onClick={() => {
                            setNewRef({ name: "", mobile: "", relationship: "Friend", address: "", notes: "" });
                            setShowAddRefModal(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-2xs cursor-pointer active:scale-95"
                        >
                          <UserPlus size={13} />
                          <span>+ Add Reference</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => window.dispatchEvent(new CustomEvent('open-lead-edit', { detail: { tab: 5 } }))}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-rose-100 text-rose-700 text-xs font-bold shadow-2xs cursor-pointer active:scale-95"
                        >
                          <Edit3 size={12} className="text-rose-600" />
                          <span>Edit in DB</span>
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
              {refs.map((r: any, i: number) => {
                const targetSlot = r.slot_index || r.sr;
                const isCurrentEnriching = enrichingSlot === targetSlot;
                return (
                  <Fragment key={r.id || i}>
                    <tr
                      className={`border-b border-gray-100 ${i % 2 === 0 ? "bg-white" : "bg-blue-50/30"} cursor-pointer hover:bg-slate-100 transition-colors`}
                      onClick={() => toggleRef(i)}
                    >
                      <td className="px-4 py-2.5 text-gray-600 font-mono font-bold">{r.sr}</td>
                      <td className="px-4 py-2.5 font-bold text-gray-800">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <User size={13} className="text-slate-400 shrink-0" />
                            <span className="text-slate-900 text-xs font-bold">{r.name}</span>
                          </div>
                          {r.verified_name && r.verified_name !== '—' && r.verified_name.toLowerCase() !== r.name.toLowerCase() && (
                            <div className="flex items-center gap-1 mt-0.5" title="Gateway Verified Name from Mobile Intelligence API">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <ShieldCheck size={10} className="text-emerald-600 shrink-0" />
                                <span>✓ Verified: {r.verified_name}</span>
                              </span>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-gray-700">
                        <div className="flex flex-col gap-1 items-start">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                            {r.reference}
                          </span>
                          {r.circle && r.circle !== '—' && (
                            <span className="text-[10px] text-slate-500 font-medium truncate max-w-[140px]" title={r.circle}>
                              {r.circle.split('-')[0].trim()}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-col gap-0.5 font-mono text-slate-800">
                          <div className="flex items-center gap-1.5 font-medium">
                            <MessageSquare size={13} style={{ color: GREEN }} className="shrink-0" />
                            <span>{r.mobile}</span>
                          </div>
                          {r.alt_phone && r.alt_phone !== '—' && (
                            <span className="text-[10px] text-blue-600 font-mono" title={`Alternate Mobile: ${r.alt_phone}`}>
                              Alt: {r.alt_phone.split(',')[0].trim()}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-gray-700 font-semibold">
                        {r.loanId && r.loanId !== "—" ? (
                          (() => {
                            const id = r.loanId as string;
                            const isApp = id.toUpperCase().startsWith("APP");
                            const href = isApp ? `?app=${encodeURIComponent(id)}` : `?lead=${encodeURIComponent(id)}`;
                            return (
                              <div className="flex items-center gap-2">
                                <span className="font-semibold">{id}</span>
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs font-semibold px-2 py-0.5 rounded-md shadow-xs transition-opacity hover:opacity-90 cursor-pointer"
                                  style={{ backgroundColor: BLUE, color: "white" }}
                                  onClick={e => e.stopPropagation()}
                                >
                                  View
                                </a>
                              </div>
                            );
                          })()
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-2">
                          {r.isEnriched ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                              <CheckCircle2 size={11} className="text-emerald-600 shrink-0" />
                              <span>✓ Enriched</span>
                            </span>
                          ) : r.isAttemptLocked ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                              <span>No Data (Locked)</span>
                            </span>
                          ) : !isLeadLocked && /^[6-9]\d{9}$/.test(r.cleanMobile || '') ? (
                            <button
                              type="button"
                              onClick={() => handleEnrichReference(targetSlot, r.mobile, r.name, r.reference)}
                              disabled={isCurrentEnriching}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 transition-all cursor-pointer shadow-2xs"
                              title="Fetch Mobile Intelligence prefill once for this reference mobile"
                            >
                              {isCurrentEnriching ? "Enriching..." : "⚡ Fetch Prefill"}
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-center text-gray-400 font-bold">
                        <div className="flex items-center justify-end gap-2">
                          {!isLeadLocked && (
                            <InlineEditTrigger
                              isEditing={editingRefKey === String(r.id || r.sr || i)}
                              onClick={() => openRefEditor(r, i)}
                              label="Edit"
                            />
                          )}
                          <span>{expandedRefs.includes(i) ? "▲" : "▼"}</span>
                        </div>
                      </td>
                    </tr>
                    {editingRefKey === String(r.id || r.sr || i) && (
                      <tr className="bg-blue-50/40 border-b border-blue-200">
                        <td colSpan={7} className="px-5 py-3">
                          <InlineEditGrid
                            fields={REF_INLINE_FIELDS}
                            values={refForm}
                            onChange={(k, v) => setRefForm((prev) => ({ ...prev, [k]: v }))}
                            onSubmit={handleSaveRefRow}
                            onCancel={() => setEditingRefKey(null)}
                            isSaving={isSavingRef}
                            saveLabel={`Save Reference #${r.slot_index || r.sr}`}
                          />
                        </td>
                      </tr>
                    )}
                    {expandedRefs.includes(i) && (
                      <tr className="bg-slate-50/80 border-b border-gray-200">
                        <td colSpan={7} className="px-5 py-4">
                          <div className="space-y-3.5">
                            {/* Card Top Header Banner */}
                            <div className="flex items-center justify-between pb-2 border-b border-slate-200 flex-wrap gap-2">
                              <div className="flex items-center gap-2">
                                <div className="p-1 rounded-lg bg-purple-100 text-purple-700">
                                  <Sparkles size={13} />
                                </div>
                                <span className="text-xs font-bold text-slate-800">Mobile Intelligence & KYC Verification</span>
                                <span className="text-[11px] text-slate-500 font-mono">Slot #{r.sr} • {r.reference}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                {r.match_score && r.match_score !== '—' && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 shadow-2xs">
                                    🎯 {r.match_score}
                                  </span>
                                )}
                                {r.isEnriched ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                                    ✓ VERIFIED
                                  </span>
                                ) : r.isErrorResponse ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 shadow-2xs">
                                    ⚠️ SERVICE DOWN
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 shadow-2xs">
                                    ⏳ PENDING
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Service down or not yet enriched helper notice */}
                            {!r.isEnriched && (
                              <div className="flex items-center justify-between gap-3 p-3 bg-gradient-to-r from-amber-50 via-orange-50/40 to-slate-50 border border-amber-200/90 rounded-xl text-xs text-amber-900 shadow-2xs">
                                <div className="flex items-center gap-2.5">
                                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-700 shrink-0">
                                    <AlertTriangle size={15} />
                                  </div>
                                  <div>
                                    <span className="font-bold block text-slate-800 text-[11px]">
                                      {r.isAttemptLocked
                                        ? "Mobile Intelligence Already Attempted — No Data Found"
                                        : (r.isErrorResponse ? "Telecom & Intelligence Service Temporarily Down" : "Contact Details Not Yet Enriched")}
                                    </span>
                                    <span className="text-[11px] text-slate-600 leading-snug">
                                      {r.isAttemptLocked
                                        ? "A manual Mobile Intelligence fetch has already been attempted for this reference and returned no details. Further retries are disabled."
                                        : (r.isErrorResponse
                                          ? "The external verification gateway was unavailable during onboarding. You have 1 manual attempt available to fetch details."
                                          : "Live telecom and identity records have not been retrieved for this reference yet. Click 'Fetch Prefill' to query once.")}
                                    </span>
                                  </div>
                                </div>
                                {!r.isAttemptLocked && /^[6-9]\d{9}$/.test(r.cleanMobile || '') && (
                                  <button
                                    type="button"
                                    onClick={() => handleEnrichReference(targetSlot, r.mobile, r.name, r.reference)}
                                    disabled={isCurrentEnriching}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs shrink-0 cursor-pointer disabled:opacity-50 transition-all"
                                  >
                                    {isCurrentEnriching ? (
                                      <>
                                        <Loader2 size={12} className="animate-spin text-white" />
                                        <span>Fetching...</span>
                                      </>
                                    ) : (
                                      <>
                                        <RefreshCw size={12} />
                                        <span>⚡ Fetch Prefill</span>
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                            )}

                            {/* 3-Column Structured Information Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
                              {/* 1. Identity & KYC Details */}
                              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-2.5">
                                <div className="flex items-center gap-1.5 text-slate-800 font-bold text-[11px] border-b border-slate-100 pb-1.5">
                                  <UserCheck size={13} className="text-indigo-600" />
                                  <span>Identity & KYC Details</span>
                                </div>
                                <div className="space-y-2">
                                  <div>
                                    <span className="text-slate-400 block text-[10px] uppercase font-semibold">Gateway Verified Full Name</span>
                                    <span className="font-bold text-slate-900 text-xs flex items-center gap-1">
                                      {r.verified_name && r.verified_name !== '—' ? (
                                        <>
                                          <CheckCircle2 size={12} className="text-emerald-600 shrink-0" />
                                          <span>{r.verified_name}</span>
                                        </>
                                      ) : (
                                        <span>{r.applicant_name || r.name || '—'}</span>
                                      )}
                                    </span>
                                    {r.applicant_name && r.verified_name && r.applicant_name.toLowerCase() !== r.verified_name.toLowerCase() && (
                                      <span className="text-[10px] text-slate-500 block mt-0.5">
                                        Entered by applicant: <b className="text-slate-700">{r.applicant_name}</b>
                                      </span>
                                    )}
                                  </div>

                                  <div>
                                    <span className="text-slate-400 block text-[10px] uppercase font-semibold">Father / Guardian Name</span>
                                    <span className="font-semibold text-slate-800">{r.father_name && r.father_name !== '—' ? r.father_name : "—"}</span>
                                  </div>

                                  <div>
                                    <span className="text-slate-400 block text-[10px] uppercase font-semibold">Government / Identity ID</span>
                                    <span className="font-semibold text-slate-800 font-mono">{r.gov_id && r.gov_id !== '—' ? r.gov_id : "—"}</span>
                                  </div>

                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Date of Birth</span>
                                      <span className="font-semibold text-slate-800">{r.dob && r.dob !== '—' ? r.dob : "—"}</span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Age / Gender</span>
                                      <span className="font-semibold text-slate-800">
                                        {[r.age && r.age !== '—' ? `${r.age} Yrs` : null, r.gender && r.gender !== '—' ? r.gender : null].filter(Boolean).join(' • ') || "—"}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">PAN Number</span>
                                      <span className="font-semibold text-slate-800 font-mono">{r.pan && r.pan !== '—' ? r.pan : "—"}</span>
                                    </div>
                                    <div>
                                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Country</span>
                                      <span className="font-semibold text-slate-800">{r.country || "India 🇮🇳 (+91)"}</span>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* 2. Telecom & Contact Intel */}
                              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-2.5">
                                <div className="flex items-center gap-1.5 text-slate-800 font-bold text-[11px] border-b border-slate-100 pb-1.5">
                                  <PhoneCall size={13} className="text-blue-600" />
                                  <span>Telecom & Contact Intel</span>
                                </div>
                                <div className="space-y-2">
                                  <div>
                                    <span className="text-slate-400 block text-[10px] uppercase font-semibold">Primary Contact Mobile</span>
                                    <span className="font-bold text-slate-900 font-mono flex items-center gap-1.5">
                                      <Phone size={11} className="text-emerald-600" />
                                      <span>{r.mobile}</span>
                                    </span>
                                  </div>

                                  <div>
                                    <span className="text-slate-400 block text-[10px] uppercase font-semibold">Alternate Mobile(s)</span>
                                    {r.alt_phone && r.alt_phone !== '—' ? (
                                      <div className="flex flex-wrap gap-1 mt-0.5">
                                        {r.alt_phone.split(',').map((p: string, pIdx: number) => (
                                          <span key={pIdx} className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-mono text-[11px] border border-blue-200">
                                            {p.trim()}
                                          </span>
                                        ))}
                                      </div>
                                    ) : (
                                      <span className="font-semibold text-slate-400">—</span>
                                    )}
                                  </div>

                                  <div>
                                    <span className="text-slate-400 block text-[10px] uppercase font-semibold">Email Address</span>
                                    <span className="font-semibold text-slate-800 break-all">{r.email && r.email !== '—' ? r.email : "—"}</span>
                                  </div>

                                  <div>
                                    <span className="text-slate-400 block text-[10px] uppercase font-semibold">Operator / Circle</span>
                                    <span className="font-semibold text-slate-800">{r.circle && r.circle !== '—' ? r.circle : "—"}</span>
                                  </div>

                                  <div>
                                    <span className="text-slate-400 block text-[10px] uppercase font-semibold">Linked SIM / Records Count</span>
                                    <span className="font-semibold text-slate-800">{r.total_records || (r.records?.length || 1)} Linked Record(s)</span>
                                  </div>
                                </div>
                              </div>

                              {/* 3. Address & Location Details */}
                              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-2.5">
                                <div className="flex items-center gap-1.5 text-slate-800 font-bold text-[11px] border-b border-slate-100 pb-1.5">
                                  <MapPin size={13} className="text-rose-600" />
                                  <span>Registered Address(es)</span>
                                </div>
                                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                                  {r.address_list && r.address_list.length > 0 ? (
                                    r.address_list.map((addr: string, aIdx: number) => (
                                      <div key={aIdx} className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] leading-relaxed">
                                        <div className="flex items-center gap-1 font-semibold text-slate-700 mb-0.5">
                                          <MapPin size={10} className="text-rose-500" />
                                          <span>Address {r.address_list.length > 1 ? `#${aIdx + 1}` : ''}</span>
                                        </div>
                                        <span className="text-slate-800 font-medium">{addr}</span>
                                      </div>
                                    ))
                                  ) : (
                                    <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 font-medium">
                                      {r.selected_address && r.selected_address !== '—' ? r.selected_address : (r.address && r.address !== '—' ? r.address : "No address record available")}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Multiple Matched Records Section if more than 1 record found */}
                            {r.records && r.records.length > 1 && (
                              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
                                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                    <UsersRound size={13} className="text-indigo-600" />
                                    <span>All Discovered Associated Records ({r.records.length})</span>
                                  </span>
                                  <span className="text-[10px] text-slate-500">Cross-matched SIM & identity records found for this profile</span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                  {r.records.slice(0, 4).map((rec: any, rIdx: number) => (
                                    <div key={rIdx} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] space-y-1">
                                      <div className="flex items-center justify-between font-bold text-slate-800">
                                        <span>{rec.name || rec.fname || `Record #${rIdx + 1}`}</span>
                                        <span className="font-mono text-slate-600">{rec.mobile || rec.phone || ''}</span>
                                      </div>
                                      {rec.fname && <p className="text-slate-600">Father: <span className="font-medium text-slate-800">{rec.fname}</span></p>}
                                      {rec.id && <p className="text-slate-600">ID: <span className="font-mono font-medium text-slate-800">{rec.id}</span></p>}
                                      {rec.address && <p className="text-slate-500 text-[10px] line-clamp-2">{rec.address}</p>}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Add Reference Modal Dialog mounted via Portal */}
      {showAddRefModal && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999999] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          onClick={() => !isSubmittingRef && setShowAddRefModal(false)}
          style={{ zIndex: 9999999 }}
        >
          <div
            className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-200 my-auto"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-4 bg-slate-900 text-white">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-blue-600 rounded-xl">
                  <UserPlus size={16} className="text-white" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">Add Additional Reference</h3>
                  <p className="text-[11px] text-slate-300">Enter reference contact to store in DB</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddRefModal(false)}
                disabled={isSubmittingRef}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleAddReference} className="p-5 space-y-4">
              {refError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-rose-700 text-xs font-semibold">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{refError}</span>
                </div>
              )}

              {refSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-emerald-700 text-xs font-semibold">
                  <CheckCircle2 size={15} className="shrink-0" />
                  <span>{refSuccess}</span>
                </div>
              )}

              {/* Reference Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={newRef.name}
                    onChange={e => setNewRef({ ...newRef, name: e.target.value })}
                    placeholder="e.g. Ramesh Kumar"
                    className="w-full text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Mobile Number */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Mobile Number <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={newRef.mobile}
                    onChange={e => setNewRef({ ...newRef, mobile: e.target.value.replace(/\D/g, "") })}
                    placeholder="10-digit mobile number"
                    className="w-full text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono"
                  />
                </div>
              </div>

              {/* Relationship */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Relationship <span className="text-rose-500">*</span>
                </label>
                <select
                  value={newRef.relationship}
                  onChange={e => setNewRef({ ...newRef, relationship: e.target.value })}
                  className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                >
                  <option value="">Select Relationship</option>
                  <option value="Friend">Friend</option>
                  <option value="Colleague">Colleague / Workmate</option>
                  <option value="Parent">Parent (Father / Mother)</option>
                  <option value="Sibling">Sibling (Brother / Sister)</option>
                  <option value="Spouse">Spouse</option>
                  <option value="Relative">Relative</option>
                  <option value="Neighbor">Neighbor</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              {/* Address / Location */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Address / City <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={newRef.address}
                  onChange={e => setNewRef({ ...newRef, address: e.target.value })}
                  placeholder="e.g. Sector 18, Noida / Delhi"
                  className="w-full text-xs px-3 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddRefModal(false)}
                  disabled={isSubmittingRef}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRef}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-[#0d9488] via-[#0f766e] to-[#042f2e] hover:brightness-110 active:scale-95 text-white transition-all shadow-md shadow-teal-900/20 cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingRef ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Saving to DB...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={13} />
                      <span>Save Reference</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
