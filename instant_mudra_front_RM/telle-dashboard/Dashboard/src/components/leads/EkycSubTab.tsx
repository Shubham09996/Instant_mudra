import React, { useEffect, useRef, useState, Fragment } from "react";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { X, FileText, Sparkles, RefreshCw, CheckCircle2, AlertTriangle, XCircle, ShieldCheck, Loader2, Phone, User, MapPin, Copy, Layers, Eye, EyeOff, Hash, Check, Edit3, Save } from "lucide-react";
import { formatMobileWithPrefix, isRejectedLeadLocked } from "../../utils/helpers";
import { TwoColGrid } from "../../components/ui/TwoColGrid";
import { SectionCard } from "../../components/ui/SectionCard";
import { API_BASE_URL, getFileUrl, apiFetch } from "../../utils/api";
import { InlineEditGrid, InlineEditTrigger, type InlineFieldConfig } from "../../components/ui/InlineEditGrid";
import { cleanDisplayValue, extractChangedFields, parseJsonSafely, resolveEditableLeadId, saveLeadFields, submitLeadEdit } from "../../utils/leadEdit";
import { toast } from "sonner";

export function EkycSubTab({ loan, onReload }: { loan?: any; onReload?: () => void }) {
  const [localLoan, setLocalLoan] = useState(loan);
  const isLeadLocked = isRejectedLeadLocked(localLoan || loan);
  const [showUanModal, setShowUanModal] = useState(false);
  const [uanInput, setUanInput] = useState("");
  const [isFetchingUan, setIsFetchingUan] = useState(false);
  const [isAnalyzingFaceMatch, setIsAnalyzingFaceMatch] = useState(false);
  const [isFetchingMobileIntel, setIsFetchingMobileIntel] = useState(false);
  const [showAllIntelRecords, setShowAllIntelRecords] = useState(false);
  const [selectedIntelRecordIdx, setSelectedIntelRecordIdx] = useState(0);
  const [showRawIntelJson, setShowRawIntelJson] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isEditingPan, setIsEditingPan] = useState(false);
  const [isSavingPan, setIsSavingPan] = useState(false);
  const [panForm, setPanForm] = useState({
    pan_number: "",
    pan_name: "",
    pan_dob: "",
    father_name: ""
  });
  const [isEditingAadhaar, setIsEditingAadhaar] = useState(false);
  const [isSavingAadhaar, setIsSavingAadhaar] = useState(false);
  const [aadhaarForm, setAadhaarForm] = useState({
    aadhaar_number: "",
    aadhaar_name: "",
    care_of: "",
    gender: "",
    dob: "",
    pan_number: ""
  });
  const [editingExtraCard, setEditingExtraCard] = useState<null | "aadhaarAddress" | "uanDetails" | "uanEmployment">(null);
  const [extraForm, setExtraForm] = useState<Record<string, string>>({});
  const [initialExtraForm, setInitialExtraForm] = useState<Record<string, string>>({});
  const [isSavingExtraCard, setIsSavingExtraCard] = useState(false);

  const copyToClipboard = (text: string, fieldName: string) => {
    if (!text || text === '—') return;
    navigator.clipboard?.writeText(text);
    setCopiedField(fieldName);
    toast.success(`Copied ${fieldName} to clipboard!`);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleFetchMobileIntelligence = async () => {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Mobile Intelligence API is locked.");
      return;
    }
    const leadId = loan?.id || localLoan?.id;
    if (!leadId) return;

    setIsFetchingMobileIntel(true);
    try {
      const res = await apiFetch(`/telecaller/lead/${leadId}/mobile-intelligence`, {
        method: 'POST'
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        toast.success("Mobile Intelligence fetched successfully!");
        if (data.raw) {
          setLocalLoan((prev: any) => ({
            ...prev,
            mobile_prefill_data: data.raw
          }));
        }
        onReload?.();
      } else {
        const isDown = !res.ok && (res.status === 502 || res.status === 503 || res.status === 504 || data?.isServiceDown);
        const errMsg = isDown || (typeof data?.message === 'string' && /unauthorized|api key|down|server error/i.test(data.message))
          ? "Mobile Intelligence verification server is temporarily down / busy. Please try again later."
          : (data?.message || "Failed to fetch mobile intelligence");
        toast.error(errMsg);
      }
    } catch (e: any) {
      console.error("handleFetchMobileIntelligence error:", e);
      toast.error("Mobile Intelligence verification server is temporarily down / busy. Please try again later.");
    } finally {
      setIsFetchingMobileIntel(false);
    }
  };

  // Sync if parent loan changes
  useEffect(() => { setLocalLoan(loan); }, [loan]);

  // Lock body scroll and handle Escape key when UAN modal is open
  useEffect(() => {
    if (showUanModal) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") setShowUanModal(false);
      };
      window.addEventListener("keydown", handleKeyDown);
      return () => {
        document.body.style.overflow = originalOverflow;
        window.removeEventListener("keydown", handleKeyDown);
      };
    }
  }, [showUanModal]);

  const handleAnalyzeFaceMatch = async () => {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Face Match AI API is locked.");
      return;
    }
    const leadId = loan?.id || localLoan?.id;
    if (!leadId) return;

    setIsAnalyzingFaceMatch(true);
    try {
      const res = await apiFetch(`/telecaller/lead/${leadId}/analyze-face-match`, {
        method: 'POST',
        body: JSON.stringify({
          selfie: rawSelfie,
          aadhaarPhoto: rawAadhaarPhoto
        })
      });
      const data = await res.json();
      if (data.status === 'success' && data.data) {
        const result = data.data;
        setLocalLoan((prev: any) => ({
          ...prev,
          ekyc: {
            ...prev?.ekyc,
            faceMatchScore: result.match_score,
            faceMatchStatus: result.match_status,
            faceMatchConfidence: result.confidence,
            faceMatchDetails: result
          }
        }));
        toast.success(`Face Match analysis completed: ${result.match_score}% match score!`);
      } else {
        toast.error(data.message || "Failed to analyze face match");
      }
    } catch (e: any) {
      console.error("handleAnalyzeFaceMatch error:", e);
      toast.error("Error triggering AI Face Match analysis");
    } finally {
      setIsAnalyzingFaceMatch(false);
    }
  };

  const handleFetchUan = async () => {
    if (isLeadLocked) {
      toast.error("Lead is rejected. UAN API fetch is locked.");
      return;
    }
    const cleanUan = String(uanInput || '').replace(/\D/g, '');
    if (!cleanUan || cleanUan.length !== 12) {
      toast.warning("Please enter a valid 12-digit UAN.");
      return;
    }
    const leadId = loan?.id || loan?.lead_id || loan?.leadId || loan?.lead_number || localLoan?.id || localLoan?.lead_id;
    if (!leadId) {
      toast.error("Lead ID missing");
      return;
    }
    setIsFetchingUan(true);
    try {
      const res = await apiFetch(`/telecaller/lead/${leadId}/fetch-uan`, {
        method: 'POST',
        body: JSON.stringify({ uan: cleanUan })
      });
      const data = await parseJsonSafely(res);
      if (!data) {
        toast.error(`Server returned an unexpected response (${res.status || 'network error'}). Please try again.`);
        return;
      }
      if (res.ok && data.status === 'success') {
        setShowUanModal(false);
        if (onReload) onReload();
        toast.success("EPFO UAN profile fetched successfully!");
      } else {
        toast.error(data.message || "Failed to fetch UAN details");
      }
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || "Error triggering UAN fetch");
    } finally {
      setIsFetchingUan(false);
    }
  };

  // Extract parsed Aadhaar data safely from localLoan
  const parsedAadhaar = typeof localLoan?.aadhaar_data === 'string'
    ? (() => { try { return JSON.parse(localLoan.aadhaar_data); } catch { return null; } })()
    : (localLoan?.aadhaar_data || localLoan?.ekyc?.aadhaar?.rawData || localLoan?.ekyc?.aadhaar);

  const aadhaarXml = parsedAadhaar?.aadhaar_xml_data || parsedAadhaar?.data?.aadhaar_xml_data || parsedAadhaar?.data || parsedAadhaar;
  const digiMeta = parsedAadhaar?.digilocker_metadata || {};

  // Aadhar UIDAI Selfie strictly from UIDAI Aadhaar JSON (profile_image/photo) or verified UIDAI photo doc — NO fallback to full Aadhaar card/front/back
  const isStrictUidaiSelfie = (val: any): val is string => {
    if (!val || typeof val !== 'string') return false;
    const trimmed = val.trim();
    if (!trimmed) return false;
    if (trimmed.startsWith('data:image/')) return true;
    const lower = trimmed.toLowerCase();
    return (
      !lower.includes('front') &&
      !lower.includes('back') &&
      !lower.includes('aadhaar_card') &&
      !lower.includes('aadhar_card') &&
      !lower.includes('card') &&
      !lower.endsWith('.pdf') &&
      !lower.includes('.pdf?')
    );
  };

  const uidaiPhotoDoc = localLoan?.documents?.find((d: any) => {
    const dt = String(d.docType || d.doc_type || d.type || d.documentType || d.fileName || d.file_name || '').toUpperCase();
    const fp = String(d.filePath || d.file_path || d.url || '').toUpperCase();
    const up = String(d.uploadedBy || d.uploaded_by || '').toUpperCase();
    const combined = `${dt} ${fp}`;
    if (combined.includes('FRONT') || combined.includes('BACK') || combined.includes('CARD') || combined.endsWith('.PDF')) return false;
    return dt === 'AADHAAR_PHOTO' || dt === 'AADHAAR PHOTO' || dt === 'AADHAR UIDAI SELFIE' || dt === 'AADHAAR PHOTO (UIDAI)' || up === 'UIDAI';
  });

  const rawPhotoCandidates = [
    aadhaarXml?.profile_image,
    aadhaarXml?.photo,
    aadhaarXml?.image,
    digiMeta?.profile_image,
    digiMeta?.photo,
    digiMeta?.image,
    parsedAadhaar?.profile_image,
    parsedAadhaar?.photo,
    parsedAadhaar?.image,
    localLoan?.aadhaar_profile_image,
    localLoan?.aadhaar_photo_url,
    localLoan?.ekyc?.aadhaar?.profileImage,
    localLoan?.ekyc?.aadhaar?.profile_image,
    localLoan?.ekyc?.aadhaar?.image,
    localLoan?.ekyc?.aadhaar?.photo,
    uidaiPhotoDoc?.filePath,
    uidaiPhotoDoc?.file_path,
  ];
  const rawAadhaarPhoto = rawPhotoCandidates.find(isStrictUidaiSelfie) || null;

  const aadhaarPhotoSrc = rawAadhaarPhoto
    ? (rawAadhaarPhoto.startsWith('data:') || rawAadhaarPhoto.startsWith('http')
        ? rawAadhaarPhoto
        : (rawAadhaarPhoto.startsWith('/') && !rawAadhaarPhoto.startsWith('/9j'))
          ? getFileUrl(rawAadhaarPhoto)
          : `data:image/jpeg;base64,${rawAadhaarPhoto.replace(/^data:image\/[a-z]+;base64,/, '')}`)
    : null;

  const rawAadhaarNum = localLoan?.aadhaar_number || localLoan?.ekyc?.aadhaar?.number;
  const maskedAadhaarDisplay = aadhaarXml?.masked_aadhaar 
    || (rawAadhaarNum && String(rawAadhaarNum).length >= 4 ? `XXXX-XXXX-${String(rawAadhaarNum).slice(-4)}` : "—");

  const aadhaarDetails = [
    [
      { label: "eAadhaar Number", value: maskedAadhaarDisplay }, 
      { label: "eAadhaar Status", value: localLoan?.ekyc?.aadhaar?.verified || localLoan?.aadhaar_data || localLoan?.aadhaar_number ? "Verified" : "Unverified" }
    ],
    [
      { label: "Name on Aadhaar", value: aadhaarXml?.full_name || digiMeta?.name || localLoan?.aadhaar_name || localLoan?.ekyc?.aadhaar?.name || localLoan?.name || "—" }, 
      { label: "DOB", value: aadhaarXml?.dob || digiMeta?.dob || localLoan?.dob || localLoan?.ekyc?.aadhaar?.dob || "—" }
    ],
    [
      { label: "Gender", value: aadhaarXml?.gender || digiMeta?.gender || localLoan?.gender || localLoan?.ekyc?.aadhaar?.gender || "—" }, 
      { label: "Issued By", value: "UIDAI" }
    ],
    [
      { label: "Verified On", value: aadhaarXml?.verified_on || aadhaarXml?.generated_date || aadhaarXml?.auth_date || digiMeta?.verified_on || (localLoan?.ekyc?.aadhaar?.verifiedOn && localLoan.ekyc.aadhaar.verifiedOn !== "—" ? localLoan.ekyc.aadhaar.verifiedOn : "—") }, 
      { label: "Address Type", value: aadhaarXml?.address_type || "Residential" }
    ],
  ];

  const aadhaarAddressStr =
    aadhaarXml?.full_address ||
    (typeof aadhaarXml?.address === 'string' ? aadhaarXml.address : '') ||
    (localLoan?.ekyc?.aadhaar?.address && localLoan.ekyc.aadhaar.address !== '—' ? localLoan.ekyc.aadhaar.address : '') ||
    '';
  const parsedAadhaarPin = aadhaarAddressStr ? (String(aadhaarAddressStr).match(/\b(\d{6})\b\s*$/)?.[1] || String(aadhaarAddressStr).match(/\b(\d{6})\b/)?.[1] || '') : '';
  const parsedAadhaarDist = aadhaarAddressStr ? (String(aadhaarAddressStr).match(/\bDIST(?:RICT)?\s*[:\-]\s*([^,\-\d]+)/i)?.[1]?.trim() || '') : '';
  const parsedAadhaarState = aadhaarAddressStr ? (String(aadhaarAddressStr).match(/,\s*([A-Za-z][A-Za-z\s&]+?)\s*(?:[-–,]\s*\d{6}\b|\b\d{6}\b)\s*$/)?.[1]?.trim() || '') : '';

  const resolvedAadhaarDistDisplay =
    aadhaarXml?.address?.dist ||
    aadhaarXml?.address?.city ||
    (localLoan?.ekyc?.aadhaar?.district && localLoan.ekyc.aadhaar.district !== '—' ? localLoan.ekyc.aadhaar.district : '') ||
    parsedAadhaarDist ||
    "";
  const resolvedAadhaarStateDisplay =
    aadhaarXml?.address?.state ||
    (localLoan?.ekyc?.aadhaar?.state && localLoan.ekyc.aadhaar.state !== '—' ? localLoan.ekyc.aadhaar.state : '') ||
    parsedAadhaarState ||
    "";
  const resolvedAadhaarPinDisplay =
    aadhaarXml?.zip ||
    aadhaarXml?.pincode ||
    aadhaarXml?.address?.pincode ||
    (localLoan?.ekyc?.aadhaar?.pincode && localLoan.ekyc.aadhaar.pincode !== '—' ? localLoan.ekyc.aadhaar.pincode : '') ||
    parsedAadhaarPin ||
    "";

  const aadhaarAddress = [
    [
      { label: "Address Line 1", value: aadhaarAddressStr || "—" }, 
      { label: "Address Line 2", value: aadhaarXml?.address?.dist || aadhaarXml?.address?.vtc || resolvedAadhaarDistDisplay || "—" }
    ],
    [
      { label: "City / District", value: resolvedAadhaarDistDisplay || "—" }, 
      { label: "State", value: resolvedAadhaarStateDisplay || "—" }
    ],
    [
      { label: "Pincode", value: resolvedAadhaarPinDisplay || "—" }, 
      { label: "Country", value: "India" }
    ],
  ];

  // Extract parsed PAN data safely (Gateway Plus Response)
  const parsedPan = typeof localLoan?.pan_data === 'string'
    ? (() => { try { return JSON.parse(localLoan.pan_data); } catch { return null; } })()
    : (localLoan?.pan_data || localLoan?.ekyc?.pan?.rawData || localLoan?.ekyc?.pan);

  const panDataObj = parsedPan?.data || parsedPan?.result || parsedPan?.rawApiResponse?.data || parsedPan || {};
  const rawPanNumber = (localLoan?.pan_number && String(localLoan.pan_number).trim()) || (localLoan?.pan && String(localLoan.pan).trim()) || localLoan?.ekyc?.pan?.number || localLoan?.ekyc?.pan?.panNumber || panDataObj?.pan || panDataObj?.pan_number || panDataObj?.panNumber || panDataObj?.pan_no || panDataObj?.id_number || null;
  const rawNameOnPan = panDataObj?.fullname || panDataObj?.fullName || panDataObj?.full_name || panDataObj?.name || panDataObj?.pan_name || (panDataObj?.first_name ? `${panDataObj.first_name} ${panDataObj.last_name || ''}`.trim() : '') || localLoan?.ekyc?.pan?.name || null;
  const rawPanStatus = panDataObj?.pan_status || panDataObj?.status || localLoan?.ekyc?.pan?.panStatus || localLoan?.ekyc?.pan?.pan_status || (rawPanNumber ? 'Active and operative' : null);
  const rawPanAllotmentDate = panDataObj?.pan_allotment_date || panDataObj?.allotment_date || panDataObj?.issue_date || panDataObj?.pan_issue_date || panDataObj?.date_of_issue || localLoan?.ekyc?.pan?.allotmentDate || localLoan?.ekyc?.pan?.panAllotmentDate || null;
  const rawPanDob = panDataObj?.dob || panDataObj?.date_of_birth || localLoan?.ekyc?.pan?.dob || null;
  const rawPanCategory = panDataObj?.pan_type || panDataObj?.category || panDataObj?.type || localLoan?.ekyc?.pan?.panType || localLoan?.ekyc?.pan?.category || null;
  const rawIsSalaried = panDataObj?.is_salaried || panDataObj?.salaried_status || panDataObj?.salaried || localLoan?.ekyc?.pan?.isSalaried || localLoan?.ekyc?.pan?.is_salaried || null;

  // Aadhaar Linkage status
  const rawAadhaarLinked = panDataObj?.aadhaar_linked !== undefined && panDataObj?.aadhaar_linked !== null
    ? panDataObj.aadhaar_linked 
    : (panDataObj?.is_aadhaar_linked !== undefined && panDataObj?.is_aadhaar_linked !== null
        ? panDataObj.is_aadhaar_linked 
        : (panDataObj?.aadhaar_linkage !== undefined && panDataObj?.aadhaar_linkage !== null
            ? panDataObj.aadhaar_linkage 
            : (localLoan?.ekyc?.pan?.aadhaarLinked !== undefined && localLoan?.ekyc?.pan?.aadhaarLinked !== null
                ? localLoan.ekyc.pan.aadhaarLinked 
                : (localLoan?.ekyc?.pan?.aadhaar_linked !== undefined && localLoan?.ekyc?.pan?.aadhaar_linked !== null ? localLoan.ekyc.pan.aadhaar_linked : null))));

  // Father's Name directly from PAN API JSON response ONLY (Strictly No Fallback)
  const rawPanFather = panDataObj?.father_name || panDataObj?.father_full_name || panDataObj?.fatherName || localLoan?.ekyc?.pan?.fatherName || localLoan?.ekyc?.pan?.father_name;
  const resolvedFatherName = (rawPanFather && typeof rawPanFather === 'string' && !['n/a', 'na', 'null', 'undefined', '—', '-', ''].includes(rawPanFather.trim().toLowerCase()))
    ? rawPanFather.trim()
    : null;

  // Helper to validate field strictly (Strict Dynamic Filtering: "Jo JSON me nahi hai, wo UI me na aaye")
  const isStrictValid = (val: any): boolean => {
    if (val === null || val === undefined) return false;
    if (typeof val === 'string') {
      const trimmed = val.trim().toLowerCase();
      if (!trimmed || trimmed === 'n/a' || trimmed === 'na' || trimmed === 'null' || trimmed === 'undefined' || trimmed === '—' || trimmed === '-') {
        return false;
      }
    }
    return true;
  };

  // Build dynamic PAN field candidates (PAN Number is always visible so missing PAN can be spotted & edited)
  const panFieldCandidates: { label: string; value: React.ReactNode }[] = [
    {
      label: "PAN Number",
      value: isStrictValid(rawPanNumber) ? (
        <span className="font-mono font-bold text-slate-900 tracking-wide">{String(rawPanNumber).toUpperCase()}</span>
      ) : (
        <span className="text-amber-700 font-semibold text-xs">Not Provided (Click Edit PAN to add)</span>
      )
    }
  ];
  if (isStrictValid(rawNameOnPan)) {
    panFieldCandidates.push({ label: "Name on PAN", value: String(rawNameOnPan).toUpperCase() });
  }
  if (isStrictValid(rawPanStatus)) {
    const isOperative = String(rawPanStatus).toLowerCase().includes('active') || String(rawPanStatus).toLowerCase().includes('valid') || String(rawPanStatus).toLowerCase().includes('operative');
    panFieldCandidates.push({
      label: "PAN Status",
      value: isOperative ? (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 size={12} className="text-emerald-600" />
          {String(rawPanStatus)}
        </span>
      ) : (
        <span className="font-semibold text-slate-800">{String(rawPanStatus)}</span>
      )
    });
  }
  if (isStrictValid(rawPanAllotmentDate)) {
    panFieldCandidates.push({ label: "PAN Allotment / Issue Date", value: String(rawPanAllotmentDate) });
  }
  if (rawAadhaarLinked !== null && rawAadhaarLinked !== undefined && rawAadhaarLinked !== "") {
    const isLinked = rawAadhaarLinked === true || String(rawAadhaarLinked).toLowerCase() === 'true' || String(rawAadhaarLinked).toLowerCase() === 'y' || String(rawAadhaarLinked).toLowerCase() === 'yes';
    const isExplicitlyNotLinked = rawAadhaarLinked === false || String(rawAadhaarLinked).toLowerCase() === 'false' || String(rawAadhaarLinked).toLowerCase() === 'n' || String(rawAadhaarLinked).toLowerCase() === 'no';
    if (isLinked) {
      panFieldCandidates.push({
        label: "Aadhaar Linkage",
        value: (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 size={12} className="text-emerald-600" />
            Linked (Yes) ✓
          </span>
        )
      });
    } else if (isExplicitlyNotLinked) {
      panFieldCandidates.push({
        label: "Aadhaar Linkage",
        value: (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <AlertTriangle size={12} className="text-amber-600" />
            Not Linked (No)
          </span>
        )
      });
    }
  }
  if (isStrictValid(rawPanDob)) {
    panFieldCandidates.push({ label: "Date of Birth", value: String(rawPanDob) });
  }
  if (isStrictValid(rawPanCategory)) {
    panFieldCandidates.push({ label: "PAN Category / Type", value: String(rawPanCategory) });
  }
  if (isStrictValid(resolvedFatherName)) {
    panFieldCandidates.push({ label: "Father's Name", value: String(resolvedFatherName).toUpperCase() });
  }
  if (isStrictValid(rawIsSalaried)) {
    const salariedStr = String(rawIsSalaried).toUpperCase() === 'Y' || String(rawIsSalaried).toLowerCase() === 'yes'
      ? 'Salaried (Y)' 
      : (String(rawIsSalaried).toUpperCase() === 'N' || String(rawIsSalaried).toLowerCase() === 'no' ? 'Non-Salaried (N)' : String(rawIsSalaried));
    panFieldCandidates.push({ label: "Salaried Status", value: salariedStr });
  }

  // Pair into 2-column grid rows
  const panDetails: { label: string; value: React.ReactNode }[][] = [];
  for (let i = 0; i < panFieldCandidates.length; i += 2) {
    const row = [panFieldCandidates[i]];
    if (i + 1 < panFieldCandidates.length) {
      row.push(panFieldCandidates[i + 1]);
    }
    panDetails.push(row);
  }

  // PAN Registered Address Section - Check direct address fields
  const rawPanAddress = panDataObj?.address || localLoan?.ekyc?.pan?.address || null;
  const panAddrBuilding = rawPanAddress?.building_name || panDataObj?.building_name || null;
  const panAddrStreet = rawPanAddress?.street_name || panDataObj?.street_name || null;
  const panAddrLocality = rawPanAddress?.locality || panDataObj?.locality || null;
  const panAddrCity = rawPanAddress?.city || panDataObj?.city || null;
  const panAddrState = rawPanAddress?.state || panDataObj?.state || null;
  const panAddrPincode = rawPanAddress?.pincode || panDataObj?.pincode || null;

  const panAddressCandidates: { label: string; value: React.ReactNode }[] = [];
  if (isStrictValid(panAddrBuilding)) panAddressCandidates.push({ label: "Building / Flat", value: String(panAddrBuilding) });
  if (isStrictValid(panAddrStreet)) panAddressCandidates.push({ label: "Street Name", value: String(panAddrStreet) });
  if (isStrictValid(panAddrLocality)) panAddressCandidates.push({ label: "Locality / Area", value: String(panAddrLocality) });
  if (isStrictValid(panAddrCity)) panAddressCandidates.push({ label: "City", value: String(panAddrCity) });
  if (isStrictValid(panAddrState)) panAddressCandidates.push({ label: "State", value: String(panAddrState) });
  if (isStrictValid(panAddrPincode)) panAddressCandidates.push({ label: "Pincode", value: String(panAddrPincode) });

  const hasPanAddress = panAddressCandidates.length > 0;
  const panAddressRows: { label: string; value: React.ReactNode }[][] = [];
  for (let i = 0; i < panAddressCandidates.length; i += 2) {
    const row = [panAddressCandidates[i]];
    if (i + 1 < panAddressCandidates.length) {
      row.push(panAddressCandidates[i + 1]);
    }
    panAddressRows.push(row);
  }

  let ckycPrefillRows: { label: string; value: string }[][] = [];
  const prefillObj = typeof localLoan?.mobile_prefill_data === 'string'
    ? (() => { try { return JSON.parse(localLoan.mobile_prefill_data); } catch { return null; } })()
    : localLoan?.mobile_prefill_data;

  const isIntelError = Boolean(
    prefillObj && (
      prefillObj.status === 'error' ||
      prefillObj.status_message === 'failed' ||
      prefillObj.isServiceDown ||
      (prefillObj.http_response_code && prefillObj.http_response_code >= 400) ||
      (typeof prefillObj.message === 'string' && /unauthorized|api key|internal error|gateway|failed|service unavailable/i.test(prefillObj.message)) ||
      (typeof prefillObj.error === 'string' && /unauthorized|api key|internal error|gateway|failed|service unavailable/i.test(prefillObj.error))
    )
  );

  const intelData = (!isIntelError && (prefillObj?.data || prefillObj?.result || prefillObj)) || null;
  const isMobileIntel = Boolean(
    !isIntelError &&
    intelData && (
      intelData.primary_result ||
      intelData.results ||
      intelData.total_records !== undefined ||
      intelData.query ||
      intelData.phone
    )
  );

  const primaryIntel = intelData?.primary_result || (Array.isArray(intelData?.results) && intelData.results[0]) || null;
  const intelResults: any[] = Array.isArray(intelData?.results) ? intelData.results : (primaryIntel ? [primaryIntel] : []);
  const totalIntelRecords = intelData?.total_records !== undefined ? Number(intelData.total_records) : intelResults.length;
  const targetPhone = intelData?.phone || intelData?.query || localLoan?.mobile || localLoan?.phone || '';
  const activeRecord = intelResults[selectedIntelRecordIdx] || primaryIntel || {};

  // Clean JSON for raw viewer (exclude technical status codes / request IDs)
  const cleanIntelJson = (() => {
    if (!intelData) return null;
    try {
      const clone = JSON.parse(JSON.stringify(intelData));
      delete clone.http_response_code;
      delete clone.status_code;
      delete clone.result_code;
      delete clone.request_id;
      delete clone.client_ref_num;
      delete clone.status;
      delete clone.status_message;
      delete clone.time_ms;
      return clone;
    } catch {
      return intelData;
    }
  })();

  if (prefillObj && !isMobileIntel && !isIntelError) {
    const rawData = prefillObj.data || prefillObj;
    const technicalKeys = new Set([
      'status', 'status_code', 'http_response_code', 'result_code', 
      'request_id', 'client_ref_num', 'time_ms', '_id', 'status_message', 'message', 'error'
    ]);
    const entries: [string, any][] = [];

    Object.entries(rawData).forEach(([k, v]) => {
      const lower = k.toLowerCase();
      if (!technicalKeys.has(lower) && !lower.includes('code') && !lower.includes('request_id') && v !== null && v !== undefined && String(v).trim() !== '' && typeof v !== 'object') {
        entries.push([k, v]);
      }
    });

    if (Array.isArray(rawData.address) && rawData.address.length > 0) {
      rawData.address.forEach((addr: any, idx: number) => {
        if (typeof addr === 'object' && addr !== null) {
          const addrParts = [
            addr.first_line_of_address,
            addr.second_line_of_address,
            addr.third_line_of_address,
            addr.city,
            addr.state,
            addr.postal_code
          ].filter(Boolean).join(', ');
          if (addrParts) {
            entries.push([`ADDRESS ${idx + 1}`, addrParts]);
          }
        }
      });
    }

    for (let i = 0; i < entries.length; i += 2) {
      const row = [];
      row.push({ label: entries[i][0].replace(/_/g, ' ').toUpperCase(), value: String(entries[i][1]) });
      if (i + 1 < entries.length) {
        row.push({ label: entries[i + 1][0].replace(/_/g, ' ').toUpperCase(), value: String(entries[i + 1][1]) });
      }
      ckycPrefillRows.push(row);
    }
  }

  const ckycDetails = [
    [{ label: "CKYC Number", value: "—" }, { label: "CKYC Status", value: "Unverified" }],
    [{ label: "CKYC Registered On", value: "—" }, { label: "Issuer", value: "CERSAI" }],
    [{ label: "Proof Type", value: "AADHAAR" }, { label: "Matching Status", value: "—" }],
  ];
  // Extract UAN data safely with complete fallbacks
  const parsedUanRaw = typeof localLoan?.uan_data === 'string'
    ? (() => { try { return JSON.parse(localLoan.uan_data); } catch { return null; } })()
    : (localLoan?.uan_data || localLoan?.ekyc?.uan?.rawData);

  const uanDataObj = parsedUanRaw?.data || parsedUanRaw?.result || parsedUanRaw || {};
  const uanSummary = uanDataObj?.summary || {};
  const uanRecentEmp = uanSummary?.recent_employer_data || {};
  const allUanDetailsMap = uanDataObj?.uan_details || {};
  const primaryUan = localLoan?.uan || localLoan?.ekyc?.uan?.number || Object.keys(allUanDetailsMap)[0] || (Array.isArray(uanDataObj.uan) ? uanDataObj.uan[0] : null);
  const matchedUanDetail = (primaryUan && allUanDetailsMap[primaryUan]) ? allUanDetailsMap[primaryUan] : (Object.values(allUanDetailsMap)[0] || {});
  const uanBasic = matchedUanDetail?.basic_details || {};
  const uanEmp = matchedUanDetail?.employment_details || {};

  const resolvedUanNumber = localLoan?.ekyc?.uan?.number || localLoan?.uan || primaryUan || "—";
  const resolvedUanEmployer = localLoan?.ekyc?.uan?.employer && localLoan.ekyc.uan.employer !== "—"
    ? localLoan.ekyc.uan.employer
    : (uanRecentEmp.establishment_name || uanEmp.establishment_name || localLoan?.company_name || localLoan?.employer_name || "—");
  const resolvedNameInUan = localLoan?.ekyc?.uan?.nameInUan && localLoan.ekyc.uan.nameInUan !== "—"
    ? localLoan.ekyc.uan.nameInUan
    : (uanBasic.name || localLoan?.name || "—");
  const resolvedMobileInUan = localLoan?.ekyc?.uan?.mobileInUan && localLoan.ekyc.uan.mobileInUan !== "—"
    ? localLoan.ekyc.uan.mobileInUan
    : (uanBasic.mobile || localLoan?.mobile || "—");
  const resolvedGenderInUan = localLoan?.ekyc?.uan?.gender && localLoan.ekyc.uan.gender !== "—"
    ? localLoan.ekyc.uan.gender
    : (uanBasic.gender || localLoan?.gender || "—");
  const resolvedDobInUan = localLoan?.ekyc?.uan?.dateOfBirth && localLoan.ekyc.uan.dateOfBirth !== "—"
    ? localLoan.ekyc.uan.dateOfBirth
    : (uanBasic.date_of_birth || localLoan?.dob || "—");
  const resolvedAadhaarVer = localLoan?.ekyc?.uan?.aadhaarVerificationStatus !== undefined && localLoan?.ekyc?.uan?.aadhaarVerificationStatus !== null && localLoan?.ekyc?.uan?.aadhaarVerificationStatus !== "—"
    ? localLoan.ekyc.uan.aadhaarVerificationStatus
    : (uanBasic.aadhaar_verification_status !== undefined ? (uanBasic.aadhaar_verification_status ? "Verified" : "Unverified") : (localLoan?.aadhaar_number ? "Verified" : "—"));
  const resolvedUanCount = localLoan?.ekyc?.uan?.uanCount !== undefined && localLoan?.ekyc?.uan?.uanCount !== "—"
    ? localLoan.ekyc.uan.uanCount
    : (uanSummary.uan_count !== undefined ? uanSummary.uan_count : (Array.isArray(uanDataObj.uan) ? uanDataObj.uan.length : "—"));
  const resolvedIsEmployed = localLoan?.ekyc?.uan?.isEmployed !== undefined
    ? (localLoan.ekyc.uan.isEmployed ? "Yes" : "No")
    : (uanSummary.is_employed !== undefined ? (uanSummary.is_employed ? "Yes" : "No") : "—");
  const resolvedJoinedOn = localLoan?.ekyc?.uan?.joinedOn && localLoan.ekyc.uan.joinedOn !== "—"
    ? localLoan.ekyc.uan.joinedOn
    : (uanRecentEmp.date_of_joining || uanEmp.date_of_joining || localLoan?.employedSince || "—");
  const resolvedDateOfExit = localLoan?.ekyc?.uan?.dateOfExit && localLoan.ekyc.uan.dateOfExit !== "—"
    ? localLoan.ekyc.uan.dateOfExit
    : (uanRecentEmp.date_of_exit || uanEmp.date_of_exit || "—");
  const resolvedDateOfExitMarked = localLoan?.ekyc?.uan?.dateOfExitMarked !== undefined
    ? (localLoan.ekyc.uan.dateOfExitMarked ? "Yes" : "No")
    : (uanSummary.date_of_exit_marked !== undefined ? (uanSummary.date_of_exit_marked ? "Yes" : "No") : (resolvedDateOfExit !== "—" ? "Yes" : "No"));
  const resolvedOfficeLoc = localLoan?.ekyc?.uan?.officeLocation && localLoan.ekyc.uan.officeLocation !== "—"
    ? localLoan.ekyc.uan.officeLocation
    : (uanRecentEmp.establishment_address || uanEmp.establishment_address || "—");
  const resolvedMemberId = localLoan?.ekyc?.uan?.memberId && localLoan.ekyc.uan.memberId !== "—"
    ? localLoan.ekyc.uan.memberId
    : (uanRecentEmp.member_id || uanEmp.member_id || "—");
  const resolvedEstId = localLoan?.ekyc?.uan?.establishmentId && localLoan.ekyc.uan.establishmentId !== "—"
    ? localLoan.ekyc.uan.establishmentId
    : (uanRecentEmp.establishment_id || uanEmp.establishment_id || "—");
  const resolvedLeaveReason = localLoan?.ekyc?.uan?.leaveReason && localLoan.ekyc.uan.leaveReason !== "—"
    ? localLoan.ekyc.uan.leaveReason
    : (uanRecentEmp.leave_reason || uanEmp.leave_reason || "—");

  const uanDetails = [
    [{ label: "UAN Number", value: resolvedUanNumber }, { label: "UAN Status", value: resolvedUanNumber !== "—" ? "Verified" : "Unverified" }],
    [{ label: "UAN Verified On", value: localLoan?.ekyc?.uan?.verifiedOn || "—" }, { label: "Employer Name", value: resolvedUanEmployer }],
    [{ label: "Name in UAN", value: resolvedNameInUan }, { label: "UAN Mobile", value: resolvedMobileInUan }],
    [{ label: "Gender (UAN)", value: resolvedGenderInUan }, { label: "DOB (UAN)", value: resolvedDobInUan }],
    [{ label: "Aadhaar Ver. Status", value: resolvedAadhaarVer }, { label: "UAN Count", value: String(resolvedUanCount) }],
  ];
  const employmentDetails = [
    [{ label: "UAN Employment Type", value: localLoan?.ekyc?.uan?.employmentType || localLoan?.incomeType || "—" }, { label: "Designation", value: localLoan?.ekyc?.uan?.designation || localLoan?.designation || "—" }],
    [{ label: "Is Employed", value: resolvedIsEmployed }, { label: "Joined On", value: resolvedJoinedOn }],
    [{ label: "Date of Exit", value: resolvedDateOfExit }, { label: "Date of Exit Marked", value: resolvedDateOfExitMarked }],
    [{ label: "Office Location", value: resolvedOfficeLoc }, { label: "Employee Status", value: resolvedIsEmployed === "Yes" ? "Active" : "Exited" }],
    [{ label: "Member ID", value: resolvedMemberId }, { label: "Establishment ID", value: resolvedEstId }],
    [{ label: "Leave Reason", value: resolvedLeaveReason }, { label: "Previous Employer", value: "—" }],
  ];

  // Extract Face Match details with complete backward-compatibility for flat and nested DB fields
  const rawFaceMatchScore = localLoan?.face_match_score ?? localLoan?.ekyc?.faceMatchScore ?? null;
  const rawFaceMatchStatus = localLoan?.face_match_status ?? localLoan?.ekyc?.faceMatchStatus ?? null;
  const rawFaceMatchConfidence = localLoan?.face_match_confidence ?? localLoan?.ekyc?.faceMatchConfidence ?? null;
  
  let rawFaceMatchDetails = localLoan?.face_match_details ?? localLoan?.ekyc?.faceMatchDetails ?? null;
  if (typeof rawFaceMatchDetails === 'string') {
    try { rawFaceMatchDetails = JSON.parse(rawFaceMatchDetails); } catch (_) {}
  }

  const faceMatchScore = rawFaceMatchScore !== null && rawFaceMatchScore !== undefined && String(rawFaceMatchScore).trim() !== '' 
    ? Number(rawFaceMatchScore) 
    : (rawFaceMatchDetails?.match_score !== undefined ? Number(rawFaceMatchDetails.match_score) : null);

  const faceMatchStatus = rawFaceMatchStatus || rawFaceMatchDetails?.match_status || (faceMatchScore !== null ? (faceMatchScore >= 80 ? 'MATCH' : faceMatchScore >= 70 ? 'REVIEW' : 'NO_MATCH') : null);
  const faceMatchConfidence = rawFaceMatchConfidence || rawFaceMatchDetails?.confidence || (faceMatchScore !== null ? (faceMatchScore >= 80 ? 'HIGH' : faceMatchScore >= 70 ? 'MODERATE' : 'LOW') : null);
  const faceMatchDetails = rawFaceMatchDetails || (faceMatchScore !== null ? { match_score: faceMatchScore, match_status: faceMatchStatus, confidence: faceMatchConfidence } : null);

  const docSelfie = localLoan?.documents?.find((d: any) =>
    d.documentType === 'SELFIE' ||
    (d.docType && String(d.docType).toUpperCase().includes('SELFIE')) ||
    (d.type && String(d.type).toUpperCase().includes('SELFIE'))
  )?.filePath || localLoan?.documents?.find((d: any) =>
    d.documentType === 'SELFIE' ||
    (d.docType && String(d.docType).toUpperCase().includes('SELFIE'))
  )?.path;

  const rawSelfie = localLoan?.selfie_url || localLoan?.selfie_path || localLoan?.selfie || localLoan?.ekyc?.selfie || docSelfie || null;

  const AADHAAR_ADDR_FIELDS: InlineFieldConfig[] = [
    { key: "aadhaar_address", label: "Aadhaar Address Line 1", type: "textarea", colSpan2: true },
    { key: "aadhaar_district", label: "City / District" },
    { key: "aadhaar_state", label: "State" },
    { key: "aadhaar_pincode", label: "Pincode", maxLength: 6, mono: true, transform: (v) => v.replace(/\D/g, "") },
  ];

  const UAN_DETAILS_FIELDS: InlineFieldConfig[] = [
    { key: "uan", label: "UAN Number (12 Digits)", maxLength: 12, mono: true, transform: (v) => v.replace(/\D/g, "") },
    { key: "uan_verified_on", label: "UAN Verified On" },
    { key: "uan_employer", label: "Employer Name" },
    { key: "uan_name", label: "Name in UAN" },
    { key: "uan_mobile", label: "UAN Mobile", type: "tel", maxLength: 10, transform: (v) => v.replace(/\D/g, "") },
    { key: "uan_gender", label: "Gender (UAN)", type: "select", options: ["Male", "Female", "Other"] },
    { key: "uan_dob", label: "DOB (UAN)" },
    { key: "uan_count", label: "UAN Count", type: "number" },
  ];

  const UAN_EMPLOYMENT_FIELDS: InlineFieldConfig[] = [
    { key: "uan_employment_type", label: "UAN Employment Type", type: "select", options: ["Salaried", "Self-Employed", "Business", "Contract"] },
    { key: "uan_designation", label: "Designation" },
    { key: "uan_is_employed", label: "Is Employed", type: "select", options: ["Yes", "No"] },
    { key: "uan_joined_on", label: "Joined On", placeholder: "DD-MM-YYYY or YYYY-MM-DD" },
    { key: "uan_exit_date", label: "Date of Exit", placeholder: "DD-MM-YYYY or N/A" },
    { key: "uan_date_of_exit_marked", label: "Date of Exit Marked", type: "select", options: ["No", "Yes"] },
    { key: "uan_office_location", label: "Office Location", colSpan2: true },
    { key: "uan_member_id", label: "Member ID", mono: true },
    { key: "uan_establishment_id", label: "Establishment ID", mono: true },
    { key: "uan_leave_reason", label: "Leave Reason" },
    { key: "uan_previous_employer", label: "Previous Employer" },
  ];

  const openExtraCardEditor = (card: "aadhaarAddress" | "uanDetails" | "uanEmployment") => {
    if (editingExtraCard === card) {
      setEditingExtraCard(null);
      return;
    }
    let nextExtra: Record<string, string> = {};
    if (card === "aadhaarAddress") {
      nextExtra = {
        aadhaar_address: cleanDisplayValue(aadhaarAddressStr),
        aadhaar_district: cleanDisplayValue(resolvedAadhaarDistDisplay),
        aadhaar_state: cleanDisplayValue(resolvedAadhaarStateDisplay),
        aadhaar_pincode: cleanDisplayValue(resolvedAadhaarPinDisplay),
      };
    } else if (card === "uanDetails") {
      nextExtra = {
        uan: cleanDisplayValue(resolvedUanNumber),
        uan_verified_on: cleanDisplayValue(localLoan?.ekyc?.uan?.verifiedOn),
        uan_employer: cleanDisplayValue(resolvedUanEmployer),
        uan_name: cleanDisplayValue(resolvedNameInUan),
        uan_mobile: cleanDisplayValue(resolvedMobileInUan),
        uan_gender: cleanDisplayValue(resolvedGenderInUan),
        uan_dob: cleanDisplayValue(resolvedDobInUan),
        uan_count: cleanDisplayValue(resolvedUanCount),
      };
    } else {
      nextExtra = {
        uan_employment_type: cleanDisplayValue(localLoan?.ekyc?.uan?.employmentType || localLoan?.incomeType) || "Salaried",
        uan_designation: cleanDisplayValue(localLoan?.ekyc?.uan?.designation || localLoan?.designation),
        uan_is_employed: cleanDisplayValue(resolvedIsEmployed) || "Yes",
        uan_joined_on: cleanDisplayValue(resolvedJoinedOn),
        uan_exit_date: cleanDisplayValue(resolvedDateOfExit),
        uan_date_of_exit_marked: cleanDisplayValue(resolvedDateOfExitMarked) || "No",
        uan_office_location: cleanDisplayValue(resolvedOfficeLoc),
        uan_member_id: cleanDisplayValue(resolvedMemberId),
        uan_establishment_id: cleanDisplayValue(resolvedEstId),
        uan_leave_reason: cleanDisplayValue(resolvedLeaveReason),
        uan_previous_employer: cleanDisplayValue(localLoan?.ekyc?.uan?.previousEmployer),
      };
    }
    setExtraForm(nextExtra);
    setInitialExtraForm(nextExtra);
    setEditingExtraCard(card);
  };

  const handleSaveExtraCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExtraCard) return;
    if (isLeadLocked) {
      toast.error("Lead is rejected. Editing KYC/UAN details is locked.");
      return;
    }
    const activeFields =
      editingExtraCard === "aadhaarAddress"
        ? AADHAAR_ADDR_FIELDS
        : editingExtraCard === "uanDetails"
        ? UAN_DETAILS_FIELDS
        : UAN_EMPLOYMENT_FIELDS;
    const { changedKeys, payload } = extractChangedFields(
      extraForm,
      initialExtraForm,
      activeFields.map((f) => f.key)
    );
    if (changedKeys.length === 0) {
      toast.info("No changes made");
      setEditingExtraCard(null);
      return;
    }
    setIsSavingExtraCard(true);
    try {
      const result = await saveLeadFields(resolveEditableLeadId(loan, localLoan), payload, {
        changedFields: changedKeys,
        successMessage: "KYC / UAN record updated!",
        onSuccessData: (updated) => {
          if (updated) setLocalLoan(updated);
        },
        onReload,
      });
      if (result.ok) setEditingExtraCard(null);
    } finally {
      setIsSavingExtraCard(false);
    }
  };

  const openPanEditor = () => {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Editing PAN details is locked.");
      return;
    }
    setPanForm({
      pan_number: isStrictValid(rawPanNumber) ? String(rawPanNumber).toUpperCase() : "",
      pan_name: isStrictValid(rawNameOnPan) ? String(rawNameOnPan).toUpperCase() : "",
      pan_dob: isStrictValid(rawPanDob) ? String(rawPanDob) : (localLoan?.dob ? String(localLoan.dob) : ""),
      father_name: isStrictValid(resolvedFatherName) ? String(resolvedFatherName).toUpperCase() : (localLoan?.father_name ? String(localLoan.father_name).toUpperCase() : "")
    });
    setIsEditingPan(true);
  };

  const handleSavePanDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const leadId = loan?.id || loan?.lead_id || loan?.leadId || loan?.lead_number || localLoan?.id || localLoan?.lead_id;
    if (!leadId) {
      toast.error("Lead ID missing");
      return;
    }
    const cleanPan = panForm.pan_number.trim().toUpperCase();
    if (!cleanPan && !isStrictValid(rawPanNumber)) {
      toast.error("Please enter a valid 10-character PAN number (e.g. ABCDE1234F).");
      return;
    }
    if (cleanPan && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(cleanPan)) {
      toast.error("Invalid PAN format. Expected 10 characters like ABCDE1234F.");
      return;
    }
    setIsSavingPan(true);
    try {
      const payload: any = {
        _changedFields: [
          ...(cleanPan ? ['pan_number'] : []),
          'pan_name',
          'pan_dob',
          'father_name'
        ]
      };
      if (cleanPan) {
        payload.pan_number = cleanPan;
        payload.pan = cleanPan;
      }
      if (panForm.pan_name.trim()) payload.pan_name = panForm.pan_name.trim().toUpperCase();
      if (panForm.pan_dob.trim()) payload.pan_dob = panForm.pan_dob.trim();
      if (panForm.father_name.trim()) payload.father_name = panForm.father_name.trim().toUpperCase();

      const res = await submitLeadEdit(leadId, payload);
      const json = await parseJsonSafely(res);
      if (res.ok && json?.status === 'success') {
        toast.success("PAN card details updated!");
        setLocalLoan((prev: any) => {
          const base = json.data ? { ...json.data } : { ...prev };
          const resolvedSavedPan = cleanPan || base?.pan_number || base?.pan || base?.ekyc?.pan?.number || prev?.pan_number || prev?.pan;
          return {
            ...base,
            ...(resolvedSavedPan ? { pan_number: resolvedSavedPan, pan: resolvedSavedPan } : {}),
            ...(payload.father_name ? { father_name: payload.father_name } : {}),
            ekyc: {
              ...base?.ekyc,
              pan: {
                ...base?.ekyc?.pan,
                ...(resolvedSavedPan ? { number: resolvedSavedPan, pan: resolvedSavedPan, panNumber: resolvedSavedPan, verified: true } : {}),
                ...(payload.pan_name ? { name: payload.pan_name, fullname: payload.pan_name } : {}),
                ...(payload.pan_dob ? { dob: payload.pan_dob } : {}),
                ...(payload.father_name ? { fatherName: payload.father_name } : {})
              }
            }
          };
        });
        setIsEditingPan(false);
        onReload?.();
        window.dispatchEvent(new CustomEvent('refresh-leads'));
      } else {
        toast.error(json?.message || "Failed to update PAN details");
      }
    } catch (err: any) {
      toast.error(err?.message || "Error saving PAN details");
    } finally {
      setIsSavingPan(false);
    }
  };

  const openAadhaarEditor = () => {
    setAadhaarForm({
      aadhaar_number: rawAadhaarNum ? String(rawAadhaarNum).replace(/\D/g, '').slice(0, 12) : "",
      aadhaar_name: aadhaarXml?.full_name || digiMeta?.name || localLoan?.aadhaar_name || localLoan?.ekyc?.aadhaar?.name || localLoan?.name || "",
      care_of: localLoan?.care_of || localLoan?.ekyc?.aadhaar?.careOf || "",
      gender: aadhaarXml?.gender || digiMeta?.gender || localLoan?.gender || localLoan?.ekyc?.aadhaar?.gender || "",
      dob: aadhaarXml?.dob || digiMeta?.dob || localLoan?.dob || localLoan?.ekyc?.aadhaar?.dob || "",
      pan_number: isStrictValid(rawPanNumber) ? String(rawPanNumber).toUpperCase() : ""
    });
    setIsEditingAadhaar(true);
  };

  const handleSaveAadhaarDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const leadId = loan?.id || loan?.lead_id || loan?.leadId || loan?.lead_number || localLoan?.id || localLoan?.lead_id;
    if (!leadId) {
      toast.error("Lead ID missing");
      return;
    }
    const cleanAadhaar = aadhaarForm.aadhaar_number.replace(/\D/g, '');
    if (cleanAadhaar && cleanAadhaar.length !== 12) {
      toast.error("Aadhaar number must be 12 digits.");
      return;
    }
    const cleanPan = aadhaarForm.pan_number.trim().toUpperCase();
    if (cleanPan && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(cleanPan)) {
      toast.error("Invalid PAN format. Expected 10 characters like ABCDE1234F.");
      return;
    }
    setIsSavingAadhaar(true);
    try {
      const payload: any = {
        _changedFields: ['aadhaar_number', 'aadhaar_name', 'care_of', 'gender', 'dob', ...(cleanPan ? ['pan_number'] : [])]
      };
      if (cleanAadhaar) payload.aadhaar_number = cleanAadhaar;
      if (aadhaarForm.aadhaar_name.trim()) payload.aadhaar_name = aadhaarForm.aadhaar_name.trim();
      if (aadhaarForm.care_of.trim()) payload.care_of = aadhaarForm.care_of.trim();
      if (aadhaarForm.gender.trim()) payload.gender = aadhaarForm.gender.trim();
      if (aadhaarForm.dob.trim()) payload.dob = aadhaarForm.dob.trim();
      if (cleanPan) {
        payload.pan_number = cleanPan;
        payload.pan = cleanPan;
      }

      const res = await submitLeadEdit(leadId, payload);
      const json = await parseJsonSafely(res);
      if (res.ok && json?.status === 'success') {
        toast.success("eKYC details updated!");
        if (json.data) {
          setLocalLoan(json.data);
        } else {
          setLocalLoan((prev: any) => ({
            ...prev,
            aadhaar_number: cleanAadhaar || prev?.aadhaar_number,
            aadhaar_name: payload.aadhaar_name || prev?.aadhaar_name,
            care_of: payload.care_of || prev?.care_of,
            gender: payload.gender || prev?.gender,
            dob: payload.dob || prev?.dob,
            ...(cleanPan ? { pan_number: cleanPan, pan: cleanPan } : {})
          }));
        }
        setIsEditingAadhaar(false);
        onReload?.();
        window.dispatchEvent(new CustomEvent('refresh-leads'));
      } else {
        toast.error(json?.message || "Failed to update eKYC details");
      }
    } catch (err: any) {
      toast.error(err?.message || "Error saving eKYC details");
    } finally {
      setIsSavingAadhaar(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className={aadhaarPhotoSrc ? "grid gap-4 lg:grid-cols-[1fr_280px]" : "grid gap-4 grid-cols-1"}>
        <SectionCard
          title="E-Aadhaar details"
          subtitle="Core eKYC identity and verification information"
          icon={<FileText size={15} />}
          action={
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                {localLoan?.ekyc?.aadhaar?.verified || localLoan?.aadhaar_data || localLoan?.aadhaar_number ? "Verified" : "Pending"}
              </span>
              {!isLeadLocked && (
              <button
                type="button"
                onClick={() => isEditingAadhaar ? setIsEditingAadhaar(false) : openAadhaarEditor()}
                className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-blue-700 cursor-pointer transition"
              >
                <Edit3 size={11} />
                <span>{isEditingAadhaar ? "Cancel" : "Edit KYC"}</span>
              </button>
              )}
            </div>
          }
          accent="blue"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-blue-100 bg-blue-50/80 px-3 py-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-blue-700">Linked Mobile</span>
              <span className="text-sm font-semibold text-gray-900">{formatMobileWithPrefix(localLoan?.mobile)}</span>
            </div>
            {isEditingAadhaar ? (
              <form onSubmit={handleSaveAadhaarDetails} className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Aadhaar Number (12 Digits)</label>
                  <input
                    type="text"
                    maxLength={12}
                    value={aadhaarForm.aadhaar_number}
                    onChange={(e) => setAadhaarForm(f => ({ ...f, aadhaar_number: e.target.value.replace(/\D/g, '') }))}
                    placeholder="123456789012"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Name on Aadhaar</label>
                  <input
                    type="text"
                    value={aadhaarForm.aadhaar_name}
                    onChange={(e) => setAadhaarForm(f => ({ ...f, aadhaar_name: e.target.value }))}
                    placeholder="Name as on Aadhaar"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Care Of (C/O)</label>
                  <input
                    type="text"
                    value={aadhaarForm.care_of}
                    onChange={(e) => setAadhaarForm(f => ({ ...f, care_of: e.target.value }))}
                    placeholder="S/O or D/O Name"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Gender</label>
                  <select
                    value={aadhaarForm.gender}
                    onChange={(e) => setAadhaarForm(f => ({ ...f, gender: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 outline-none focus:border-blue-500"
                  >
                    <option value="">Select Gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Date of Birth</label>
                  <input
                    type="text"
                    value={aadhaarForm.dob}
                    onChange={(e) => setAadhaarForm(f => ({ ...f, dob: e.target.value }))}
                    placeholder="YYYY-MM-DD or DD-MM-YYYY"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">PAN Card Number</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={aadhaarForm.pan_number}
                    onChange={(e) => setAadhaarForm(f => ({ ...f, pan_number: e.target.value.toUpperCase() }))}
                    placeholder="ABCDE1234F"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900 uppercase outline-none focus:border-blue-500"
                  />
                </div>
                <div className="md:col-span-2 flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsEditingAadhaar(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingAadhaar}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {isSavingAadhaar ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                    <span>{isSavingAadhaar ? "Saving..." : "Save KYC"}</span>
                  </button>
                </div>
              </form>
            ) : (
              <TwoColGrid rows={aadhaarDetails} />
            )}
          </div>
        </SectionCard>
        {aadhaarPhotoSrc && (
          <SectionCard title="Aadhar UIDAI Selfie" subtitle="Extracted directly from UIDAI eKYC" icon={<FileText size={15} />} action={<span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">UIDAI</span>} accent="slate">
            <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="w-full max-w-[220px] rounded-3xl border border-gray-200 bg-white p-4 shadow-sm">
                <div className="h-52 rounded-2xl overflow-hidden bg-gray-100 flex items-center justify-center border border-gray-200 shadow-inner">
                  <img 
                    src={aadhaarPhotoSrc} 
                    alt="Aadhar UIDAI Selfie" 
                    className="w-full h-full object-cover" 
                    onError={(e) => {
                      const card = (e.currentTarget as HTMLElement).closest('section') || e.currentTarget.parentElement;
                      if (card) (card as HTMLElement).style.display = 'none';
                    }}
                  />
                </div>
                <p className="mt-3 text-sm font-semibold text-gray-900">Aadhar UIDAI Selfie</p>
                <p className="text-xs text-gray-500 mt-1">Official portrait photograph extracted from Aadhaar UIDAI eKYC record.</p>
              </div>
            </div>
          </SectionCard>
        )}
      </div>

      <SectionCard
        title="Aadhaar address"
        subtitle="Address verification captured from eKYC records"
        icon={<FileText size={15} />}
        action={
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">Address</span>
            {!isLeadLocked && (
              <InlineEditTrigger
                isEditing={editingExtraCard === "aadhaarAddress"}
                onClick={() => openExtraCardEditor("aadhaarAddress")}
                label="Edit Address"
              />
            )}
          </div>
        }
        accent="green"
      >
        {editingExtraCard === "aadhaarAddress" ? (
          <InlineEditGrid
            fields={AADHAAR_ADDR_FIELDS}
            values={extraForm}
            onChange={(k, v) => setExtraForm((prev) => ({ ...prev, [k]: v }))}
            onSubmit={handleSaveExtraCard}
            onCancel={() => setEditingExtraCard(null)}
            isSaving={isSavingExtraCard}
            saveLabel="Save Aadhaar Address"
          />
        ) : (
          <TwoColGrid rows={aadhaarAddress} />
        )}
      </SectionCard>

      {/* PAN Card Details - Always visible with inline Edit PAN support */}
      <SectionCard
        title="PAN card details"
        subtitle="PAN verification and identity matching"
        icon={<FileText size={15} />}
        action={
          <div className="flex items-center gap-2">
            {isStrictValid(rawPanNumber) ? (
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                Verified
              </span>
            ) : (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                PAN Missing
              </span>
            )}
            {!isLeadLocked && (
              <button
                type="button"
                onClick={() => isEditingPan ? setIsEditingPan(false) : openPanEditor()}
                className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-blue-700 cursor-pointer transition"
              >
                <Edit3 size={11} />
                <span>{isEditingPan ? "Cancel" : (isStrictValid(rawPanNumber) ? "Edit PAN" : "Add PAN")}</span>
              </button>
            )}
          </div>
        }
        accent="blue"
      >
        {isEditingPan ? (
          <form onSubmit={handleSavePanDetails} className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">PAN Card Number</label>
              <input
                type="text"
                maxLength={10}
                value={panForm.pan_number}
                onChange={(e) => setPanForm(f => ({ ...f, pan_number: e.target.value.toUpperCase() }))}
                placeholder="e.g. ABCDE1234F"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900 uppercase outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Name on PAN Card</label>
              <input
                type="text"
                value={panForm.pan_name}
                onChange={(e) => setPanForm(f => ({ ...f, pan_name: e.target.value.toUpperCase() }))}
                placeholder="Full name as printed on PAN"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 uppercase outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Date of Birth (on PAN)</label>
              <input
                type="text"
                value={panForm.pan_dob}
                onChange={(e) => setPanForm(f => ({ ...f, pan_dob: e.target.value }))}
                placeholder="DD-MM-YYYY or YYYY-MM-DD"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Father's Name</label>
              <input
                type="text"
                value={panForm.father_name}
                onChange={(e) => setPanForm(f => ({ ...f, father_name: e.target.value.toUpperCase() }))}
                placeholder="Father's full name"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 uppercase outline-none focus:border-blue-500"
              />
            </div>
            <div className="md:col-span-2 flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsEditingPan(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingPan}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {isSavingPan ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                <span>{isSavingPan ? "Saving..." : "Save PAN Details"}</span>
              </button>
            </div>
          </form>
        ) : (
          <TwoColGrid rows={panDetails} />
        )}
      </SectionCard>

      {/* PAN Registered Address - Strictly completely HIDDEN if no address is returned in PAN API response */}
      {hasPanAddress && (
        <SectionCard
          title="PAN registered address"
          subtitle="Official address from Income Tax PAN database"
          icon={<FileText size={15} />}
          action={<span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">PAN Address</span>}
          accent="blue"
        >
          <TwoColGrid rows={panAddressRows} />
        </SectionCard>
      )}

      <SectionCard 
        title="Mobile Intelligence & Identity Prefill" 
        subtitle={
          isMobileIntel && totalIntelRecords > 0
            ? `Verified telecom & intelligence records (${totalIntelRecords} records found for ${targetPhone ? formatMobileWithPrefix(targetPhone) : 'applicant'})`
            : isIntelError
              ? "External verification server temporarily unavailable"
              : "Live telecom and historical identity records for applicant mobile"
        } 
        icon={<Phone size={15} className="text-blue-600" />} 
        action={
          <div className="flex items-center gap-2 flex-wrap justify-end">
            {isMobileIntel && totalIntelRecords > 0 && (
              <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700 shadow-2xs">
                {totalIntelRecords} {totalIntelRecords === 1 ? 'Record' : 'Records'}
              </span>
            )}
            {isIntelError && (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700 shadow-2xs">
                Server Busy
              </span>
            )}
            {!isLeadLocked && (
              <button
                type="button"
                onClick={handleFetchMobileIntelligence}
                disabled={isFetchingMobileIntel}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 disabled:opacity-50 transition-all cursor-pointer"
                title="Fetch live Mobile Intelligence & Identity records"
              >
                {isFetchingMobileIntel ? (
                  <>
                    <Loader2 size={12} className="animate-spin text-blue-600" />
                    <span>Fetching...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw size={12} className="text-blue-600" />
                    <span>{localLoan?.mobile_prefill_data && !isIntelError ? "Re-fetch Intel" : "⚡ Fetch Intel"}</span>
                  </>
                )}
              </button>
            )}
          </div>
        } 
        accent="blue"
      >
        {isMobileIntel && primaryIntel ? (
          <div className="space-y-4">
            {/* Top Query Summary Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-slate-50 rounded-xl border border-blue-100">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
                  <Phone size={15} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 tracking-tight">
                      Target Mobile: {targetPhone ? formatMobileWithPrefix(targetPhone) : '—'}
                    </span>
                    {targetPhone && (
                      <button
                        type="button"
                        onClick={() => copyToClipboard(targetPhone, 'Phone')}
                        className="text-slate-400 hover:text-blue-600 p-0.5 rounded cursor-pointer"
                        title="Copy phone"
                      >
                        {copiedField === 'Phone' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Live Bharat Mobile Intelligence & Verification
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {totalIntelRecords > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-100/80 px-2.5 py-0.5 text-[11px] font-bold text-blue-800 border border-blue-200">
                    <Layers size={11} /> {totalIntelRecords} Records Found
                  </span>
                )}
                {(activeRecord?.match_score || primaryIntel?.match_score) && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/80 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 border border-emerald-200">
                    <CheckCircle2 size={11} /> {activeRecord?.match_score || primaryIntel?.match_score}
                  </span>
                )}
                {activeRecord?.confidence !== undefined && Number(activeRecord.confidence) > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-purple-100/80 px-2 py-0.5 text-[10px] font-bold text-purple-800 border border-purple-200">
                    Confidence: {activeRecord.confidence}%
                  </span>
                )}
              </div>
            </div>

            {/* Record Selector Tabs (if multiple records found) */}
            {intelResults.length > 1 && (
              <div className="flex items-center justify-between gap-2 pt-1 border-b border-slate-200 pb-2 overflow-x-auto">
                <div className="flex items-center gap-1.5 flex-nowrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1 flex items-center gap-1">
                    <Layers size={11} /> Records:
                  </span>
                  {intelResults.map((rec: any, idx: number) => {
                    const isSelected = selectedIntelRecordIdx === idx;
                    const isPrimary = idx === 0;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedIntelRecordIdx(idx)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                          isSelected
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {isPrimary ? '⭐ Match #1 (Primary)' : `Match #${idx + 1}`}
                        {rec.name && rec.name !== '—' && (
                          <span className={`text-[10px] font-normal truncate max-w-[90px] ${isSelected ? 'text-blue-100' : 'text-slate-500'}`}>
                            ({rec.name})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setShowAllIntelRecords(!showAllIntelRecords)}
                  className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 cursor-pointer whitespace-nowrap pl-2 flex items-center gap-1"
                >
                  {showAllIntelRecords ? "Collapse List" : `View All ${intelResults.length} Records`}
                </button>
              </div>
            )}

            {/* Single Active Record Detailed Card */}
            {!showAllIntelRecords && (
              <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs space-y-3.5">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700 border border-blue-200">
                      {selectedIntelRecordIdx === 0 ? "⭐ Primary Verified Record" : `Record #${selectedIntelRecordIdx + 1}`}
                    </span>
                    {activeRecord?.country && (
                      <span className="text-[11px] font-medium text-slate-500">
                        {activeRecord.country}
                      </span>
                    )}
                  </div>
                  {activeRecord?.match_score && (
                    <span className="text-[11px] font-bold text-emerald-600">
                      {activeRecord.match_score}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
                  {/* Name */}
                  <div className="p-2.5 rounded-lg bg-slate-50/70 border border-slate-100">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Verified Full Name
                    </span>
                    <span className="font-bold text-slate-900 text-sm flex items-center justify-between gap-1">
                      <span>{activeRecord?.name || '—'}</span>
                      {activeRecord?.name && (
                        <button
                          type="button"
                          onClick={() => copyToClipboard(activeRecord.name, 'Name')}
                          className="text-slate-400 hover:text-blue-600 cursor-pointer"
                          title="Copy name"
                        >
                          {copiedField === 'Name' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                        </button>
                      )}
                    </span>
                  </div>

                  {/* Father / Relative Name */}
                  <div className="p-2.5 rounded-lg bg-slate-50/70 border border-slate-100">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Father / Guardian / Relative
                    </span>
                    <span className="font-semibold text-slate-800 text-xs">
                      {activeRecord?.fname || '—'}
                    </span>
                  </div>

                  {/* Phone Number */}
                  <div className="p-2.5 rounded-lg bg-slate-50/70 border border-slate-100">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Registered Phone
                    </span>
                    <span className="font-mono font-bold text-slate-900 flex items-center justify-between gap-1">
                      <span>{activeRecord?.mobile ? formatMobileWithPrefix(activeRecord.mobile) : '—'}</span>
                      {activeRecord?.mobile && (
                        <button
                          type="button"
                          onClick={() => copyToClipboard(activeRecord.mobile, 'Registered Phone')}
                          className="text-slate-400 hover:text-blue-600 cursor-pointer"
                          title="Copy phone"
                        >
                          {copiedField === 'Registered Phone' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                        </button>
                      )}
                    </span>
                  </div>

                  {/* Alternate Mobile */}
                  <div className="p-2.5 rounded-lg bg-purple-50/50 border border-purple-100">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 block mb-0.5">
                      Alternate Contact Number
                    </span>
                    <span className="font-mono font-bold text-purple-900 flex items-center justify-between gap-1">
                      <span>{activeRecord?.alt ? formatMobileWithPrefix(activeRecord.alt) : '—'}</span>
                      {activeRecord?.alt && (
                        <button
                          type="button"
                          onClick={() => copyToClipboard(activeRecord.alt, 'Alternate Phone')}
                          className="text-purple-400 hover:text-purple-700 cursor-pointer"
                          title="Copy alternate phone"
                        >
                          {copiedField === 'Alternate Phone' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                        </button>
                      )}
                    </span>
                  </div>

                  {/* Govt / Identity ID */}
                  <div className="p-2.5 rounded-lg bg-slate-50/70 border border-slate-100">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Identity Proof / Govt ID
                    </span>
                    <span className="font-mono font-bold text-slate-800 flex items-center justify-between gap-1">
                      <span>{activeRecord?.id || '—'}</span>
                      {activeRecord?.id && (
                        <button
                          type="button"
                          onClick={() => copyToClipboard(activeRecord.id, 'Govt ID')}
                          className="text-slate-400 hover:text-blue-600 cursor-pointer"
                          title="Copy ID"
                        >
                          {copiedField === 'Govt ID' ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                        </button>
                      )}
                    </span>
                  </div>

                  {/* Confidence / Match */}
                  <div className="p-2.5 rounded-lg bg-slate-50/70 border border-slate-100">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                      Verification Confidence
                    </span>
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-emerald-600" />
                      <span>{activeRecord?.match_score || (activeRecord?.confidence !== undefined ? `${activeRecord.confidence}% Match` : 'Verified')}</span>
                    </span>
                  </div>

                  {/* Address (Spans Full Width) */}
                  <div className="col-span-1 md:col-span-2 lg:col-span-3 p-3 rounded-lg bg-slate-50/80 border border-slate-100">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                        <MapPin size={11} className="text-slate-500" /> Registered / Bureau Past Address
                      </span>
                      {activeRecord?.address && (
                        <button
                          type="button"
                          onClick={() => copyToClipboard(activeRecord.address, 'Address')}
                          className="text-slate-400 hover:text-blue-600 text-[11px] flex items-center gap-1 cursor-pointer"
                          title="Copy address"
                        >
                          {copiedField === 'Address' ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
                          <span>Copy Address</span>
                        </button>
                      )}
                    </div>
                    <p className="font-semibold text-slate-800 text-xs leading-relaxed">
                      {activeRecord?.address || '—'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* All Records Table/Cards View (when toggled on) */}
            {showAllIntelRecords && (
              <div className="space-y-3">
                {intelResults.map((rec: any, idx: number) => (
                  <div
                    key={idx}
                    className={`p-3.5 rounded-xl border transition-all ${
                      idx === selectedIntelRecordIdx
                        ? 'border-blue-300 bg-blue-50/20 shadow-2xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          {idx === 0 ? "⭐ Record #1 (Primary Match)" : `Record #${idx + 1}`}
                        </span>
                        {rec.country && <span className="text-[10px] text-slate-500">{rec.country}</span>}
                      </div>
                      {rec.match_score && (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          {rec.match_score}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Name</span>
                        <span className="font-bold text-slate-800">{rec.name || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Father / Guardian</span>
                        <span className="font-semibold text-slate-700">{rec.fname || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Mobile</span>
                        <span className="font-mono font-semibold text-slate-800">{rec.mobile ? formatMobileWithPrefix(rec.mobile) : '—'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-purple-600 uppercase tracking-wider block">Alternate</span>
                        <span className="font-mono font-bold text-purple-800">{rec.alt ? formatMobileWithPrefix(rec.alt) : '—'}</span>
                      </div>
                      {rec.id && (
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Govt / ID</span>
                          <span className="font-mono font-semibold text-slate-800">{rec.id}</span>
                        </div>
                      )}
                      <div className={rec.id ? "col-span-1 md:col-span-2 lg:col-span-3" : "col-span-1 md:col-span-2 lg:col-span-4"}>
                        <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Address</span>
                        <span className="font-medium text-slate-700 leading-snug">{rec.address || '—'}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Collapsible Clean Raw JSON viewer (status codes removed) */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowRawIntelJson(!showRawIntelJson)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 cursor-pointer"
              >
                {showRawIntelJson ? <EyeOff size={13} /> : <Eye size={13} />}
                <span>{showRawIntelJson ? "Hide Raw Response Payload" : "{ } View Complete Intelligence JSON"}</span>
              </button>
              {showRawIntelJson && (
                <div className="mt-2 rounded-xl bg-slate-900 p-3.5 text-[11px] font-mono text-emerald-300 overflow-x-auto max-h-80 border border-slate-800 shadow-inner">
                  <pre>{JSON.stringify(cleanIntelJson, null, 2)}</pre>
                </div>
              )}
            </div>
          </div>
        ) : isIntelError ? (
          <div className="py-7 px-5 text-center space-y-3 bg-gradient-to-b from-amber-50/50 to-orange-50/30 rounded-xl border border-amber-200 shadow-2xs">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-700 shadow-2xs">
              <AlertTriangle size={22} />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-800">Mobile Intelligence Verification Server Temporarily Down</p>
              <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                The external telecom intelligence verification service is temporarily busy or undergoing maintenance. Historical identity and telecom records cannot be fetched right now.
              </p>
            </div>
            {!isLeadLocked && (
            <div className="pt-1 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleFetchMobileIntelligence}
                disabled={isFetchingMobileIntel}
                className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 text-xs font-semibold shadow-xs disabled:opacity-50 transition-all cursor-pointer"
              >
                {isFetchingMobileIntel ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                <span>Re-fetch Intel</span>
              </button>
            </div>
            )}
          </div>
        ) : localLoan?.mobile_prefill_data && ckycPrefillRows.length > 0 ? (
          <TwoColGrid rows={ckycPrefillRows} />
        ) : (
          <div className="py-6 px-4 text-center space-y-3">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <Phone size={20} />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800">No Mobile Intelligence Retrieved Yet</p>
              <p className="text-[11px] text-slate-500 mt-0.5 max-w-sm mx-auto">
                Retrieve live telecom intelligence, verified primary names, alternate contact numbers, government IDs, and past registered addresses for this applicant.
              </p>
            </div>
            {!isLeadLocked && (
              <button
                type="button"
                onClick={handleFetchMobileIntelligence}
                disabled={isFetchingMobileIntel}
                className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 text-xs font-semibold shadow-xs disabled:opacity-50 transition-all cursor-pointer"
              >
                {isFetchingMobileIntel ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                <span>⚡ Fetch Live Mobile Intelligence</span>
              </button>
            )}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="UAN details"
        subtitle="Employment and EPFO-linked profile status"
        icon={<FileText size={15} />}
        action={
          <div className="flex items-center gap-2">
            {localLoan?.ekyc?.uan?.number ? (
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">UAN</span>
            ) : !isLeadLocked ? (
              <button onClick={() => setShowUanModal(true)} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors">Enter UAN</button>
            ) : null}
            {!isLeadLocked && (
              <InlineEditTrigger
                isEditing={editingExtraCard === "uanDetails"}
                onClick={() => openExtraCardEditor("uanDetails")}
                label="Edit UAN"
              />
            )}
          </div>
        }
        accent="green"
      >
        {editingExtraCard === "uanDetails" ? (
          <InlineEditGrid
            fields={UAN_DETAILS_FIELDS}
            values={extraForm}
            onChange={(k, v) => setExtraForm((prev) => ({ ...prev, [k]: v }))}
            onSubmit={handleSaveExtraCard}
            onCancel={() => setEditingExtraCard(null)}
            isSaving={isSavingExtraCard}
            saveLabel="Save UAN Details"
          />
        ) : (
          <TwoColGrid rows={uanDetails} />
        )}
      </SectionCard>

      <SectionCard
        title="UAN employment details"
        subtitle="Work profile and employment continuity"
        icon={<FileText size={15} />}
        action={
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">Employment</span>
            {!isLeadLocked && (
              <InlineEditTrigger
                isEditing={editingExtraCard === "uanEmployment"}
                onClick={() => openExtraCardEditor("uanEmployment")}
                label="Edit Employment"
              />
            )}
          </div>
        }
        accent="blue"
      >
        {editingExtraCard === "uanEmployment" ? (
          <InlineEditGrid
            fields={UAN_EMPLOYMENT_FIELDS}
            values={extraForm}
            onChange={(k, v) => setExtraForm((prev) => ({ ...prev, [k]: v }))}
            onSubmit={handleSaveExtraCard}
            onCancel={() => setEditingExtraCard(null)}
            isSaving={isSavingExtraCard}
            saveLabel="Save UAN Employment"
          />
        ) : (
          <TwoColGrid rows={employmentDetails} />
        )}
      </SectionCard>

      {/* Face Match & Selfie Comparison Section */}
      <SectionCard 
        title="Live Selfie & Aadhaar Face Verification" 
        subtitle="AI multi-modal facial biometric comparison & analysis" 
        icon={<Sparkles size={15} className="text-purple-600" />} 
        action={
          <div className="flex items-center gap-2 flex-wrap justify-end">
            {!isLeadLocked && (
              <button
                onClick={handleAnalyzeFaceMatch}
                disabled={isAnalyzingFaceMatch || !rawSelfie || !aadhaarPhotoSrc}
                title={!rawSelfie ? "Selfie not uploaded" : !aadhaarPhotoSrc ? "Aadhaar document not found" : "Analyze Face Match with AI"}
                className="inline-flex items-center gap-1.5 rounded-full border border-purple-300 bg-gradient-to-r from-purple-50 to-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-purple-700 shadow-xs hover:from-purple-100 hover:to-indigo-100 disabled:opacity-50 transition-all cursor-pointer"
              >
                {isAnalyzingFaceMatch ? (
                  <>
                    <RefreshCw size={13} className="animate-spin text-purple-600" />
                    <span>Analyzing with AI...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={13} className="text-purple-600" />
                    <span>✨ AI Analyze Face Match</span>
                  </>
                )}
              </button>
            )}

            {faceMatchScore !== null && faceMatchScore !== undefined ? (
              <span className={`rounded-full border px-3 py-1 text-xs font-bold shadow-xs flex items-center gap-1.5 ${
                faceMatchScore >= 80 || faceMatchStatus === 'MATCH'
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : faceMatchScore >= 70 || faceMatchStatus === 'REVIEW'
                    ? "border-amber-300 bg-amber-50 text-amber-700"
                    : "border-rose-300 bg-rose-50 text-rose-700"
              }`}>
                <span className={`w-2 h-2 rounded-full animate-pulse ${
                  faceMatchScore >= 80 || faceMatchStatus === 'MATCH' ? "bg-emerald-500" : faceMatchScore >= 70 || faceMatchStatus === 'REVIEW' ? "bg-amber-500" : "bg-rose-500"
                }`} />
                {faceMatchScore}% {faceMatchStatus || 'Match'}
              </span>
            ) : (
              <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${rawSelfie ? 'border-green-200 bg-green-50 text-green-700' : 'border-slate-200 bg-white text-slate-600'}`}>
                {rawSelfie ? 'Selfie Uploaded' : 'Unverified'}
              </span>
            )}
          </div>
        } 
        accent="slate"
      >
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
          <div className={aadhaarPhotoSrc ? "grid grid-cols-1 md:grid-cols-2 gap-6 items-center" : "grid grid-cols-1 max-w-md mx-auto gap-6 items-center"}>
            
            {/* 1. Live Captured Selfie */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col items-center">
              <div className="w-full flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  📸 Image 2: Live Customer Selfie
                </span>
                <span className="text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                  Live Camera
                </span>
              </div>
              
              <div className="w-48 h-56 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 shadow-inner flex items-center justify-center relative group">
                {rawSelfie ? (
                  <img
                    src={getFileUrl(rawSelfie)}
                    alt="Live Selfie"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    onError={(e) => {
                      const target = e.currentTarget;
                      const step = Number(target.dataset.fallbackStep || 0);
                      const cleanName = String(rawSelfie).replace(/^.*[\\\/]/, '');
                      const docBase = ((import.meta as any).env?.VITE_SERVER_URL || (import.meta as any).env?.VITE_API_URL || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') ? 'http://localhost:5000' : 'https://instant-mudra-1.onrender.com')).replace(/\/api$/i, '').replace(/\/+$/, '');
                      if (step === 0 && docBase) {
                        target.dataset.fallbackStep = '1';
                        target.src = `${docBase}/customer_documents/${cleanName}`;
                      } else if (step <= 1) {
                        target.dataset.fallbackStep = '2';
                        target.src = `/customer_documents/${cleanName}`;
                      }
                    }}
                  />
                ) : (
                  <div className="text-center text-slate-400 p-4">
                    <div className="text-4xl mb-1">👤</div>
                    <p className="text-xs font-medium">Selfie not uploaded</p>
                  </div>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-2 font-medium">Captured via Mobile Web Camera</p>
            </div>

            {/* 2. Aadhar UIDAI Selfie (shown ONLY when extracted from UIDAI — zero fallback) */}
            {aadhaarPhotoSrc && (
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col items-center">
                <div className="w-full flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    🪪 Image 1: Aadhar UIDAI Selfie
                  </span>
                  <span className="text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full">
                    UIDAI Selfie
                  </span>
                </div>
                
                <div className="w-48 h-56 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 shadow-inner flex items-center justify-center relative group">
                  <img
                    src={aadhaarPhotoSrc}
                    alt="Aadhar UIDAI Selfie"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    onError={(e) => {
                      const box = e.currentTarget.closest('.bg-white.rounded-2xl');
                      if (box) (box as HTMLElement).style.display = 'none';
                    }}
                  />
                </div>
                <p className="text-xs text-slate-500 mt-2 font-medium">Extracted from UIDAI eKYC Identity Record</p>
              </div>
            )}

          </div>

          {/* AI Face Match Analysis Results Banner & 6-Factor Grid */}
          {faceMatchScore !== null && faceMatchScore !== undefined ? (
            <div className="mt-5 space-y-4">
              
              {/* Primary Match Overview Banner */}
              <div className={`bg-white rounded-xl p-4 shadow-xs border ${
                faceMatchScore >= 80 || faceMatchStatus === 'MATCH'
                  ? "border-emerald-200"
                  : faceMatchScore >= 70 || faceMatchStatus === 'REVIEW'
                    ? "border-amber-200"
                    : "border-rose-200"
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center font-black text-base shadow-xs border ${
                      faceMatchScore >= 80 || faceMatchStatus === 'MATCH'
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : faceMatchScore >= 70 || faceMatchStatus === 'REVIEW'
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : "bg-teal-50 text-teal-700 border-teal-200"
                    }`}>
                      {faceMatchScore}%
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-slate-900">
                          {faceMatchDetails?.result || (faceMatchScore >= 80 ? "Face Match Confirmed" : faceMatchScore >= 70 ? "Face Verification Review" : "No Face Match")}
                        </p>
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                          faceMatchScore >= 80 || faceMatchStatus === 'MATCH'
                            ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                            : faceMatchScore >= 70 || faceMatchStatus === 'REVIEW'
                              ? "bg-amber-100 text-amber-800 border-amber-300"
                              : "bg-rose-100 text-rose-800 border-rose-300"
                        }`}>
                          {faceMatchConfidence ? `${faceMatchConfidence} CONFIDENCE` : (faceMatchScore >= 80 ? "HIGH CONFIDENCE" : "LOW CONFIDENCE")}
                        </span>
                        {faceMatchDetails?.verification_quality && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                            Quality: {faceMatchDetails.verification_quality}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {faceMatchDetails?.message || (faceMatchScore >= 80
                          ? "Facial features, bone geometry, and eye-nose-lip proportions between Live Selfie and Aadhaar photo match successfully."
                          : faceMatchScore >= 70
                            ? "Facial features show moderate similarity. Manual telecaller review recommended."
                            : "Facial structure differs significantly between Live Selfie and Aadhaar Photo. Verification review advised.")}
                      </p>
                    </div>
                  </div>

                  <span className="text-[10px] text-purple-700 bg-purple-50 border border-purple-200 px-2.5 py-1 rounded-lg self-start sm:self-center font-semibold shrink-0 flex items-center gap-1">
                    <Sparkles size={11} /> AI Facial Analysis
                  </span>
                </div>
              </div>

              {/* 6-Factor AI Facial Analysis Breakdown Grid */}
              {faceMatchDetails?.analysis && (
                <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
                  <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100">
                    <ShieldCheck size={16} className="text-indigo-600" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Detailed 6-Factor AI Facial Geometry Breakdown
                    </h4>
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    
                    {/* 1. Facial Structure */}
                    <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                      <div className="text-[11px] font-semibold text-slate-500 mb-1">1. Facial Structure &amp; Geometry</div>
                      <div className="text-xs font-bold text-slate-800">
                        {faceMatchDetails.analysis.facial_structure || "Analyzed"}
                      </div>
                    </div>

                    {/* 2. Eyes Distance & Proportion */}
                    <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                      <div className="text-[11px] font-semibold text-slate-500 mb-1">2. Eyes Distance &amp; Proportion</div>
                      <div className="text-xs font-bold text-slate-800">
                        {faceMatchDetails.analysis.eyes || "Analyzed"}
                      </div>
                    </div>

                    {/* 3. Nose Shape & Position */}
                    <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                      <div className="text-[11px] font-semibold text-slate-500 mb-1">3. Nose Shape &amp; Position</div>
                      <div className="text-xs font-bold text-slate-800">
                        {faceMatchDetails.analysis.nose || "Analyzed"}
                      </div>
                    </div>

                    {/* 4. Mouth & Lip Structure */}
                    <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                      <div className="text-[11px] font-semibold text-slate-500 mb-1">4. Mouth &amp; Lip Structure</div>
                      <div className="text-xs font-bold text-slate-800">
                        {faceMatchDetails.analysis.mouth || "Analyzed"}
                      </div>
                    </div>

                    {/* 5. Jawline & Chin */}
                    <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                      <div className="text-[11px] font-semibold text-slate-500 mb-1">5. Jawline &amp; Chin Contours</div>
                      <div className="text-xs font-bold text-slate-800">
                        {faceMatchDetails.analysis.jawline_chin || "Analyzed"}
                      </div>
                    </div>

                    {/* 6. Overall Feature Similarity */}
                    <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                      <div className="text-[11px] font-semibold text-slate-500 mb-1">6. Overall Facial Similarity</div>
                      <div className="text-xs font-bold text-slate-800">
                        {faceMatchDetails.analysis.overall_similarity || "Analyzed"}
                      </div>
                    </div>

                  </div>
                </div>
              )}

              {/* Liveness, Anti-Spoofing & Invariant Tolerance Cards */}
              {(faceMatchDetails?.liveness_assessment || faceMatchDetails?.identified_variations || faceMatchDetails?.age_delta_assessment) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Liveness Check */}
                  {faceMatchDetails.liveness_assessment && (
                    <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-xs flex items-start gap-3">
                      <div className={`p-2 rounded-lg shrink-0 ${
                        faceMatchDetails.liveness_assessment.status === 'PASS'
                          ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                          : 'bg-amber-50 text-amber-600 border border-amber-200'
                      }`}>
                        <ShieldCheck size={18} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-800">3D Liveness &amp; Anti-Spoofing</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            faceMatchDetails.liveness_assessment.status === 'PASS'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {faceMatchDetails.liveness_assessment.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                          {faceMatchDetails.liveness_assessment.details}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Age Delta & Calibrated Variations */}
                  <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-xs flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-200 shrink-0">
                      <Sparkles size={18} />
                    </div>
                    <div className="w-full">
                      <span className="text-xs font-bold text-slate-800">Forensic Identity Calibration</span>
                      {faceMatchDetails.age_delta_assessment && faceMatchDetails.age_delta_assessment !== 'N/A' && (
                        <p className="text-xs text-slate-600 mt-0.5">
                          <span className="font-semibold text-slate-700">Age Delta:</span> {faceMatchDetails.age_delta_assessment}
                        </p>
                      )}
                      {Array.isArray(faceMatchDetails.identified_variations) && faceMatchDetails.identified_variations.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {faceMatchDetails.identified_variations.map((v: string, i: number) => (
                            <span key={i} className="text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-md">
                              ✓ {v}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

            </div>
          ) : (
            <div className="mt-5 bg-white border border-dashed border-slate-300 rounded-xl p-4 shadow-xs text-center">
              <p className="text-xs text-slate-600 font-medium">
                Click <span className="font-bold text-purple-700">"✨ AI Analyze Face Match"</span> above to trigger multi-modal AI biometric comparison between Live Selfie and Aadhaar Photo.
              </p>
            </div>
          )}

        </div>
      </SectionCard>

      {showUanModal && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999999] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          onClick={() => setShowUanModal(false)}
          style={{ zIndex: 9999999 }}
        >
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center px-6 py-4 border-b border-gray-100 bg-slate-50">
              <h3 className="font-bold text-gray-800">Fetch UAN Details</h3>
              <button onClick={() => setShowUanModal(false)} className="text-gray-400 hover:text-gray-600 transition-colors cursor-pointer">
                <X size={20} />
              </button>
            </div>
            <div className="p-6">
              <label className="block text-sm font-semibold text-gray-700 mb-2">Enter 12-digit UAN</label>
              <input
                type="text"
                maxLength={12}
                placeholder="e.g. 101610621681"
                value={uanInput}
                onChange={(e) => setUanInput(e.target.value.replace(/\D/g, ''))}
                className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors mb-6"
              />
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShowUanModal(false)}
                  className="rounded-xl px-5 py-2.5 text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleFetchUan}
                  disabled={isFetchingUan || uanInput.length !== 12}
                  className="rounded-xl px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition-colors flex items-center gap-2 cursor-pointer"
                >
                  {isFetchingUan && <Loader2 size={14} className="animate-spin" />}
                  <span>{isFetchingUan ? "Fetching..." : "Submit UAN"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
