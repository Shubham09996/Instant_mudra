import React, { useState } from "react";
import { createPortal } from "react-dom";
import { X, Eye, FileText, CheckCircle2, XCircle, Clock, ShieldCheck, User, Headphones, Briefcase, AlertTriangle, Cpu, Key, Lock, Copy, Check, ExternalLink, RefreshCw, Loader2, ZoomIn, ZoomOut, RotateCw } from "lucide-react";
import { BLUE, GREEN_DARK } from "../../app/data";
import { logUserAction, isRejectedLeadLocked } from "../../utils/helpers";
import { SectionCard } from "../../components/ui/SectionCard";
import { API_BASE_URL, getFileUrl, getFilePreviewUrl } from "../../utils/api";
import { openSecureExternalViewer, sanitizeDocumentTitle } from "../../utils/secureViewer";
import { toast } from "sonner";

export function formatDocumentType(rawType?: string, fileName?: string): string {
  const t = (rawType || '').trim();
  const f = (fileName || '').trim();
  const combined = `${t} ${f}`.toLowerCase();
  const cleanName = f
    .replace(/^https?:\/\/[^\/]+\//, '')
    .replace(/^customer_documents\//, '')
    .replace(/^uploads\//, '')
    .replace(/\.[a-zA-Z0-9]+$/, ''); // remove extension

  // 1. Aadhaar variants
  if (combined.includes('aadhaar_photo') || combined.includes('aadhar_photo') || combined.includes('uidai_photo') || combined.includes('uidai_selfie') || combined.includes('aadhar uidai selfie') || combined.includes('aadhaar uidai selfie')) {
    return 'Aadhar UIDAI Selfie';
  }
  if (
    combined.includes('aadhaar_card_front') ||
    combined.includes('aadhaar_front') ||
    combined.includes('aadhar_front') ||
    combined.includes('aadhar_card_front') ||
    combined.includes('aadhaar front') ||
    combined.includes('aadhar front') ||
    ((combined.includes('aadhaar') || combined.includes('aadhar')) && combined.includes('front'))
  ) {
    return 'Aadhaar Card Front';
  }
  if (
    combined.includes('aadhaar_card_back') ||
    combined.includes('aadhaar_back') ||
    combined.includes('aadhar_back') ||
    combined.includes('aadhar_card_back') ||
    combined.includes('aadhaar back') ||
    combined.includes('aadhar back') ||
    ((combined.includes('aadhaar') || combined.includes('aadhar')) && combined.includes('back'))
  ) {
    return 'Aadhaar Card Back';
  }
  if (combined.includes('aadhaar_card') || combined.includes('aadhar_card') || combined.includes('aadhaar') || combined.includes('aadhar')) {
    return 'Aadhaar Card';
  }

  // 2. PAN Card
  if (combined.includes('pan_card') || combined.includes('pancard') || (combined.includes('pan') && !combined.includes('company') && !combined.includes('panel'))) {
    return 'PAN Card';
  }

  // 3. Driving License
  if (
    combined.includes('driving_license') ||
    combined.includes('driving_licence') ||
    combined.includes('driving-license') ||
    combined.includes('driving-licence') ||
    combined.includes('drivinglicense') ||
    combined.includes('drivinglicence') ||
    combined.includes('driving') ||
    combined.includes('license') ||
    combined.includes('licence') ||
    combined.includes('_dl_') ||
    combined.includes('_dl.') ||
    combined.includes('dl_front') ||
    combined.includes('dl_back')
  ) {
    return 'Driving License';
  }

  // 4. Passport
  if (combined.includes('passport')) {
    return 'Passport';
  }

  // 5. Voter ID Card
  if (
    combined.includes('voter_id') ||
    combined.includes('voter_card') ||
    combined.includes('votercard') ||
    combined.includes('voterid') ||
    combined.includes('voter') ||
    combined.includes('epic')
  ) {
    return 'Voter ID';
  }

  // 6. Live Selfie / Photo
  if (combined.includes('reloan_selfie') || combined.includes('reloan_live_selfie')) {
    return 'Reloan Live Selfie / Photo';
  }
  if (
    combined.includes('selfie') ||
    combined.includes('live_photo') ||
    combined.includes('live_selfie') ||
    combined.includes('face_match') ||
    combined.includes('customer_photo')
  ) {
    return 'Customer Live Selfie / Photo';
  }

  // 7. Salary Slips & Certificates
  if (
    combined.includes('last_3_months_salary') ||
    combined.includes('last 3 months salary') ||
    combined.includes('last_3_month_salary') ||
    combined.includes('last 3 month salary') ||
    combined.includes('3_month_salary') ||
    combined.includes('3 month salary') ||
    combined.includes('three_month_salary')
  ) {
    return 'Last 3 Months Salary Slip';
  }
  if (
    combined.includes('latest_month_salary') ||
    combined.includes('latest month salary') ||
    combined.includes('current_month_salary') ||
    combined.includes('current month salary')
  ) {
    return 'Latest Month Salary Slip';
  }
  if (combined.includes('previous_month_salary') || combined.includes('previous month salary')) {
    return 'Previous Month Salary Slip';
  }
  if (combined.includes('salary_slip_for_month_before_last') || combined.includes('month before last') || combined.includes('month_before_last')) {
    return 'Salary Slip (Month Before Last)';
  }
  if (combined.includes('salary_certificate') || combined.includes('salary certificate')) {
    return 'Salary Certificate';
  }
  if (combined.includes('salary') || combined.includes('payslip') || combined.includes('pay_slip') || combined.includes('salary_slip') || combined.includes('salaryslip')) {
    return 'Salary Slip';
  }

  // 8. Bank Statements (Month-specific & General)
  if (combined.includes('1_month') || combined.includes('1 month') || combined.includes('1month') || combined.includes('one_month')) {
    if (combined.includes('bank') || combined.includes('statement') || combined.includes('stmt') || combined.includes('passbook')) {
      return 'Last 1 Month Bank Statement';
    }
  }
  if (combined.includes('2_month') || combined.includes('2 month') || combined.includes('2month') || combined.includes('two_month')) {
    if (combined.includes('bank') || combined.includes('statement') || combined.includes('stmt') || combined.includes('passbook')) {
      return 'Last 2 Months Bank Statement';
    }
  }
  if (combined.includes('3_month') || combined.includes('3 month') || combined.includes('3month') || combined.includes('three_month')) {
    if (combined.includes('bank') || combined.includes('statement') || combined.includes('stmt') || combined.includes('passbook')) {
      return 'Last 3 Months Bank Statement';
    }
  }
  if (combined.includes('4_month') || combined.includes('4 month') || combined.includes('4month') || combined.includes('four_month')) {
    if (combined.includes('bank') || combined.includes('statement') || combined.includes('stmt') || combined.includes('passbook')) {
      return 'Last 4 Months Bank Statement';
    }
  }
  if (combined.includes('5_month') || combined.includes('5 month') || combined.includes('5month') || combined.includes('five_month')) {
    if (combined.includes('bank') || combined.includes('statement') || combined.includes('stmt') || combined.includes('passbook')) {
      return 'Last 5 Months Bank Statement';
    }
  }
  if (
    combined.includes('last_6_months_bank_statement') ||
    combined.includes('last 6 months bank statement') ||
    combined.includes('last_6_month_bank_statement') ||
    combined.includes('last 6 month bank statement') ||
    combined.includes('last_6_month') ||
    combined.includes('last 6 month') ||
    combined.includes('6_month') ||
    combined.includes('6 month') ||
    combined.includes('6month') ||
    combined.includes('six_month')
  ) {
    if (combined.includes('bank') || combined.includes('statement') || combined.includes('stmt') || combined.includes('passbook')) {
      return 'Last 6 Months Bank Statement';
    }
  }
  if (combined.includes('bank_statement') || combined.includes('bank statement') || combined.includes('statement') || combined.includes('bank_stmt') || combined.includes('passbook') || combined.includes('bankstatement')) {
    return 'Bank Statement';
  }

  // 9. Utility, Ownership Proof & Rent
  if (combined.includes('ownership') && (combined.includes('wifi') || combined.includes('electric') || combined.includes('water') || combined.includes('gas') || combined.includes('proof'))) {
    return 'Ownership Proof (Utility / WIFI Bill)';
  }
  if (combined.includes('wifi') || combined.includes('wi-fi') || combined.includes('broadband') || combined.includes('internet_bill') || combined.includes('internet bill')) {
    return 'WIFI Bill';
  }
  if (combined.includes('electricity') || combined.includes('electric_bill') || combined.includes('power_bill') || combined.includes('light_bill')) {
    return 'Electricity Bill';
  }
  if (combined.includes('water_bill') || combined.includes('water bill')) {
    return 'Water Bill';
  }
  if (combined.includes('gas_bill') || combined.includes('gas bill')) {
    return 'Gas Bill';
  }
  if (combined.includes('utility') || combined.includes('utility_bill') || combined.includes('utility bill')) {
    return 'Utility Bill (Electricity/Water/Gas)';
  }
  if (combined.includes('rental') || combined.includes('rent_agreement') || combined.includes('rental_agreement') || combined.includes('rent agreement') || combined.includes('lease')) {
    return 'Rental Agreement';
  }

  // 10. Form 16 / Tax
  if (combined.includes('latest_form_16') || combined.includes('latest form 16') || combined.includes('latest_form16')) {
    return 'Latest Form 16';
  }
  if (combined.includes('form_16') || combined.includes('form16') || combined.includes('form 16') || combined.includes('form-16')) {
    return 'Form 16';
  }
  if (combined.includes('itr') || combined.includes('income_tax') || combined.includes('tax_return') || combined.includes('income tax')) {
    return 'ITR / Tax Return';
  }

  // 11. Cheque & NOC
  if (combined.includes('cancelled_cheque') || combined.includes('canceled_cheque') || combined.includes('cancel_cheque') || combined.includes('cancel cheque') || combined.includes('cheque') || combined.includes('check_leaf')) {
    return 'Cancelled Cheque';
  }
  if (combined.includes('noc')) {
    return 'NOC';
  }

  // 12. Employment, Company ID & Official Mail
  if (combined.includes('offer') && (combined.includes('company_id') || combined.includes('company id'))) {
    return 'Offer Letter / Company ID Card';
  }
  if (combined.includes('company_id') || combined.includes('employee_id') || combined.includes('office_id') || combined.includes('id_card')) {
    return 'Company ID Card';
  }
  if (combined.includes('joining_letter') || combined.includes('employment_letter') || combined.includes('offer_letter') || combined.includes('offer letter') || combined.includes('appointment_letter')) {
    return 'Offer Letter / Employment Letter';
  }
  if (combined.includes('official') && (combined.includes('mail') || combined.includes('email'))) {
    return 'Official Mail ID';
  }

  // 13. Bureau & Credit Reports
  if (combined.includes('reloan_cibil')) {
    return 'Reloan CIBIL Report (Fresh)';
  }
  if (combined.includes('cibil') || combined.includes('transunion')) {
    return 'CIBIL Report';
  }
  if (combined.includes('crif') || combined.includes('highmark')) {
    return 'CRIF High Mark Report';
  }
  if (combined.includes('experian')) {
    return 'Experian Credit Report';
  }
  if (combined.includes('equifax')) {
    return 'Equifax Credit Report';
  }

  // 14. Loan Lifecycle
  if (combined.includes('sanction')) {
    return 'Sanction Letter';
  }
  if (combined.includes('loan_agreement') || combined.includes('loan agreement') || combined.includes('agreement')) {
    return 'Loan Agreement';
  }
  if (combined.includes('cam')) {
    return 'CAM / Approval Document';
  }

  // 15. If rawType is an explicit non-generic string
  const cleanRaw = t.toLowerCase().replace(/^_+|_+$/g, '');
  if (cleanRaw && !['document', 'other', 'file', 'customer_document', 'doc', 'customer document'].includes(cleanRaw)) {
    return t.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  // 16. Fallback: Parse meaningful name from file name
  if (cleanName) {
    const stripped = cleanName
      .replace(/^([a-zA-Z]+-)?\d+_/g, '') // remove 344_ or GP-LEAD-344_ prefix
      .replace(/_pass_[a-zA-Z0-9@#$&*_-]+/g, '') // remove password token
      .replace(/_\d{9,15}$/g, '') // remove timestamp suffix
      .replace(/[_-]+/g, ' ')
      .trim();

    if (stripped && !['document', 'doc', 'file'].includes(stripped.toLowerCase())) {
      return stripped.replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }

  return 'Document';
}

export function formatDocTimestamp(doc: any): string {
  if (!doc) return "—";

  // 1. Try explicit createdAt / created_at / uploadedAt / uploaded_at
  const rawDate = doc.createdAt || doc.created_at || doc.uploadedAt || doc.uploaded_at;
  if (rawDate) {
    try {
      const d = new Date(rawDate);
      if (!isNaN(d.getTime())) {
        return d.toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true
        });
      }
    } catch (_) {}
  }

  // 2. Try extracting unix timestamp from fileName or path (e.g. 123_pan_card_1763620680.pdf or 1763620680000)
  const nameCandidate = doc.fileName || doc.file_name || doc.name || doc.filePath || doc.file_path || "";
  const match = String(nameCandidate).match(/_(\d{10,13})\.[a-zA-Z0-9]+$/);
  if (match) {
    try {
      const tsNum = parseInt(match[1], 10);
      const d = new Date(tsNum < 10000000000 ? tsNum * 1000 : tsNum);
      if (!isNaN(d.getTime())) {
        return d.toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true
        });
      }
    } catch (_) {}
  }

  // 3. If doc.uploadedOn exists
  if (doc.uploadedOn && typeof doc.uploadedOn === "string" && doc.uploadedOn !== "—" && doc.uploadedOn !== "Pending Upload") {
    // If it's an ISO or date-like string
    if (doc.uploadedOn.includes("T") || doc.uploadedOn.includes("-") || doc.uploadedOn.includes("/")) {
      const d = new Date(doc.uploadedOn);
      if (!isNaN(d.getTime())) {
        return d.toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true
        });
      }
    }
    return doc.uploadedOn;
  }

  return "—";
}

export function DocumentsSubTab({ loan, onReload }: { loan?: any; onReload?: () => void }) {
  const [previewDoc, setPreviewDoc] = useState<any>(null);
  const [imgZoom, setImgZoom] = useState(100);
  const [imgRotate, setImgRotate] = useState(0);
  const [imgError, setImgError] = useState(false);
  const [modalBlobUrl, setModalBlobUrl] = useState<string | null>(null);
  const [isModalLoadingBlob, setIsModalLoadingBlob] = useState(false);
  const [rejectingDocId, setRejectingDocId] = useState<number | string | null>(null);
  const [rejectingDocName, setRejectingDocName] = useState<string>("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingDocId, setProcessingDocId] = useState<number | string | null>(null);
  const [copiedPassDocId, setCopiedPassDocId] = useState<number | string | null>(null);
  const [docsList, setDocsList] = useState<any[]>(loan?.customer_documents || []);
  const [isFetchingDocs, setIsFetchingDocs] = useState(false);
  const isLeadLocked = isRejectedLeadLocked(loan);

  const fetchFreshDocs = async () => {
    const leadIdentifier = loan?.lead_number || loan?.leadId || loan?.id;
    if (!leadIdentifier) return;
    setIsFetchingDocs(true);
    try {
      const token = sessionStorage.getItem('telecaller_token') || localStorage.getItem('telecaller_token');
      // 1. Try dedicated disk-scanned documents endpoint
      const res = await fetch(`${API_BASE_URL}/telecaller/lead/${leadIdentifier}/documents`, {
        headers: { 'Authorization': `Bearer ${token}` },
        credentials: 'include'
      });
      const data = await res.json();
      if (data?.status === 'success' && Array.isArray(data.data)) {
        setDocsList(data.data);
        toast.success("Documents refreshed successfully!");
        return;
      }

      // 2. Fallback to lead endpoint
      const resFallback = await fetch(`${API_BASE_URL}/telecaller/lead/${leadIdentifier}`, {
        headers: { 'Authorization': `Bearer ${token}` },
        credentials: 'include'
      });
      const dataFallback = await resFallback.json();
      if (dataFallback?.status === 'success' && dataFallback.data?.customer_documents) {
        setDocsList(dataFallback.data.customer_documents);
        toast.success("Documents refreshed successfully!");
      }
    } catch (e) {
      console.error('Error reloading documents:', e);
      toast.error("Failed to refresh documents");
    } finally {
      setIsFetchingDocs(false);
    }
  };

  React.useEffect(() => {
    if (loan?.customer_documents && Array.isArray(loan.customer_documents) && loan.customer_documents.length > 0) {
      setDocsList(loan.customer_documents);
    } else if (loan?.user_id || loan?.id) {
      fetchFreshDocs();
    }
  }, [loan?.customer_documents, loan?.id, loan?.user_id]);

  React.useEffect(() => {
    const handleRefresh = () => {
      fetchFreshDocs();
    };
    window.addEventListener('refresh-subtab', handleRefresh);
    return () => window.removeEventListener('refresh-subtab', handleRefresh);
  }, [loan?.id, loan?.user_id]);

  // Lock body scroll and handle Escape key when document preview or reject modal is open
  React.useEffect(() => {
    if (previewDoc || rejectingDocId) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      if (previewDoc) {
        setImgZoom(100);
        setImgRotate(0);
        setImgError(false);
      }
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          setPreviewDoc(null);
          setRejectingDocId(null);
        }
      };
      window.addEventListener("keydown", handleKeyDown);
      return () => {
        document.body.style.overflow = originalOverflow;
        window.removeEventListener("keydown", handleKeyDown);
      };
    }
  }, [previewDoc, rejectingDocId]);

  // Stream preview document into in-memory blob with authenticated headers
  React.useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (previewDoc) {
      const docUrl = previewDoc.previewUrl || previewDoc.url;
      const fileNameLower = (previewDoc.name || '').toLowerCase();
      const docUrlLower = (docUrl || '').toLowerCase();
      const isPdf = fileNameLower.endsWith('.pdf') || docUrlLower.endsWith('.pdf') || (previewDoc.type || '').toLowerCase().includes('pdf');

      if (docUrl && !docUrl.startsWith('data:')) {
        setIsModalLoadingBlob(true);
        const token = sessionStorage.getItem('telecaller_token') || localStorage.getItem('telecaller_token');
        fetch(docUrl, {
          headers: token ? { 'Authorization': `Bearer ${token}`, 'x-telecaller-token': token } : {},
          credentials: 'include'
        })
          .then(res => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.blob();
          })
          .then(blob => {
            if (active) {
              createdUrl = URL.createObjectURL(blob);
              setModalBlobUrl(createdUrl);
              setImgError(false);
            }
          })
          .catch(err => {
            console.warn('[DocumentsSubTab] In-memory blob stream error, fallback to docUrl:', err);
            if (active) {
              setModalBlobUrl(docUrl);
            }
          })
          .finally(() => {
            if (active) setIsModalLoadingBlob(false);
          });
      } else {
        setModalBlobUrl(docUrl);
        setIsModalLoadingBlob(false);
      }
    } else {
      setModalBlobUrl(null);
      setIsModalLoadingBlob(false);
    }

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [previewDoc]);

  const isBrokenGatewayRef = (p?: string | null) => {
    if (!p || typeof p !== 'string') return false;
    const lower = p.toLowerCase();
    return lower.includes('apiuser.idspay.in') ||
           lower.includes('javabackend.idspay.in') ||
           lower.includes('idspay.in/credit-report-pdf') ||
           lower.includes('transunion_live_report') ||
           lower.includes('type=svc0259');
  };

  // Map database customer_documents with complete forensic metadata and password
  const customerDocsMapped = (Array.isArray(docsList) ? docsList : [])
    .filter((doc: any) => {
      const p = doc.filePath || doc.file_path || doc.url || doc.path || doc.fileName || doc.file_name;
      return !isBrokenGatewayRef(p);
    })
    .map((doc: any, index: number) => {
    const fileName = doc.fileName || doc.file_name || doc.name || `doc_${index + 1}`;
    const rawPath = (doc.filePath && doc.filePath.startsWith('http'))
      ? doc.filePath
      : (doc.file_path && doc.file_path.startsWith('http'))
        ? doc.file_path
        : (doc.url && doc.url.startsWith('http'))
          ? doc.url
          : (doc.filePath || doc.file_path || doc.url || fileName);
    const directFileUrl = getFileUrl(rawPath);
    const directPreviewUrl = getFilePreviewUrl(rawPath);

    const formattedDate = formatDocTimestamp(doc);

    const displayDocType = formatDocumentType(doc.type || doc.docType || doc.doc_type, fileName);
    let uploader = doc.uploadedBy || doc.uploaded_by;

    if (!uploader) {
      uploader = fileName.toLowerCase().includes('telecaller') ? 'Telecaller' : (displayDocType?.includes('UIDAI') ? 'UIDAI' : 'Customer');
    }

    const docStatus = (doc.panelVerificationStatus || doc.panel_verification_status || doc.status || "PENDING").toUpperCase();
    const finalStatus = (docStatus === "VERIFIED" || docStatus === "APPROVED") ? "VERIFIED" : (docStatus === "REJECTED" ? "REJECTED" : "PENDING");

    return {
      id: doc.id || index + 1,
      leadId: doc.leadId || doc.lead_id || loan?.leadId || loan?.id || "N/A",
      docId: doc.docId || `CD-${doc.id || index + 1}`,
      type: displayDocType,
      name: fileName,
      path: doc.path || doc.filePath || doc.file_path || `/customer_documents/${fileName}`,
      filePassword: doc.filePassword || doc.file_password || null,
      uploadedBy: uploader,
      uploadedOn: formattedDate,
      status: finalStatus,
      panelVerificationStatus: finalStatus,
      panel_verification_status: finalStatus,
      verifiedBy: doc.verifiedBy || doc.verified_by || (displayDocType?.includes('UIDAI') ? 'UIDAI Verified' : (finalStatus === 'VERIFIED' ? 'Verified' : 'System')),
      rejectionReason: doc.rejectionReason || doc.rejection_reason || null,
      metaCreator: doc.metaCreator || doc.meta_creator || (uploader?.toLowerCase().includes('telecaller') ? 'Telecaller Portal' : (displayDocType?.includes('UIDAI') ? 'UIDAI e-KYC Service' : 'Customer Upload Portal')),
      metaProducer: doc.metaProducer || doc.meta_producer || '/home/friendlysalary/customer_documents',
      metaCreationDate: doc.metaCreationDate || doc.meta_creation_date || formattedDate,
      metaModDate: doc.metaModDate || doc.meta_mod_date || formattedDate,
      metaSoftware: doc.metaSoftware || doc.meta_software || 'Direct Server Storage',
      isModifiedOrEdited: doc.isModifiedOrEdited ?? doc.is_modified_or_edited ?? 0,
      tamperStatus: doc.tamperStatus || doc.tamper_status || 'CLEAN',
      tamperAnalysis: doc.tamperAnalysis || doc.tamper_analysis || 'Authentic original file on server',
      url: directFileUrl,
      previewUrl: directPreviewUrl,
      downloadUrl: doc.downloadUrl || directFileUrl
    };
  });

  // Deduplicate singleton UIDAI Aadhaar Selfie rows (keep only the latest record without reordering other docs)
  const isUidaiDocRow = (doc: any) =>
    doc.type === 'Aadhar UIDAI Selfie' ||
    doc.type === 'Aadhaar Photo (UIDAI)' ||
    (String(doc.uploadedBy || '').toUpperCase() === 'UIDAI' && !String(doc.name || '').toLowerCase().includes('front') && !String(doc.name || '').toLowerCase().includes('back') && !String(doc.name || '').toLowerCase().includes('card')) ||
    String(doc.name || '').toLowerCase().includes('aadhaar_photo');
  const latestUidaiDocId = customerDocsMapped.reduce((best: any, doc: any) => {
    if (!isUidaiDocRow(doc)) return best;
    return best === null || Number(doc.id || 0) > Number(best) ? doc.id : best;
  }, null as any);
  let keptUidaiRow = false;
  const allDisplayDocs = customerDocsMapped.filter((doc) => {
    if (!isUidaiDocRow(doc)) return true;
    if (latestUidaiDocId !== null && doc.id !== latestUidaiDocId) return false;
    if (keptUidaiRow) return false;
    keptUidaiRow = true;
    return true;
  });

  const handleVerifyDocument = async (docId: any, status: 'VERIFIED' | 'REJECTED', reason?: string, fileName?: string) => {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Document verification actions are locked.");
      return;
    }
    setIsProcessing(true);
    setProcessingDocId(docId);
    try {
      const token = sessionStorage.getItem('telecaller_token');
      const targetFileName = fileName || (typeof docId === 'string' && docId.includes('.') ? docId : '');
      const res = await fetch(`${API_BASE_URL}/telecaller/doc/${encodeURIComponent(docId)}/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ 
          docId, 
          fileName: targetFileName,
          status, 
          rejectionReason: reason 
        }),
        credentials: 'include'
      });
      const data = await res.json();
      if (data.status === 'success') {
        setDocsList(prev => prev.map(d => {
          const isMatch = d.id === docId || String(d.id) === String(docId) || d.docId === docId || `CD-${d.id}` === String(docId) || (targetFileName && (d.fileName === targetFileName || d.name === targetFileName));
          if (isMatch) {
            return {
              ...d,
              status: status,
              panelVerificationStatus: status,
              panel_verification_status: status,
              rejectionReason: reason || null,
              rejection_reason: reason || null
            };
          }
          return d;
        }));
        setRejectingDocId(null);
        setRejectingDocName("");
        setRejectionReason("");
        if (status === 'VERIFIED') {
          toast.success("Document marked as Verified!");
        } else {
          toast.error("Document rejected with specified remarks.");
        }
      } else {
        toast.error(data.message || 'Failed to update document status');
      }
    } catch (e) {
      console.error(e);
      toast.error('Error updating document status');
    } finally {
      setIsProcessing(false);
      setProcessingDocId(null);
    }
  };

  const handleViewDocument = (doc: any) => {
    const loanIdElement = document.querySelector('[data-loan-id]');
    const lId = loanIdElement?.getAttribute('data-loan-id') || '';
    if (lId) logUserAction(lId, `VIEWED ${doc.type}`);

    if (doc.url) {
      setPreviewDoc(doc);
      return;
    }

    const tab = window.open();
    if (tab) {
      tab.document.write(`
        <html>
          <head>
            <title>${doc.name}</title>
            <style>
              body { font-family: sans-serif; margin: 20px; background: #f8fafc; }
              .header { background: #1e293b; color: white; padding: 15px; border-radius: 8px; margin-bottom: 20px; }
              .content { background: white; padding: 20px; border-radius: 8px; box-shadow: 0 4px 6px rgba(0,0,0,0.05); }
              .info { display: grid; grid-template-columns: 150px 1fr; gap: 10px; border-bottom: 1px solid #e2e8f0; padding-bottom: 15px; }
              .info-label { font-weight: bold; color: #475569; }
            </style>
          </head>
          <body>
            <div class="header"><h2>${doc.name}</h2></div>
            <div class="content">
              <div class="info">
                <div class="info-label">Doc Type:</div><div>${doc.type}</div>
                <div class="info-label">Uploaded By:</div><div>${doc.uploadedBy || "Customer"}</div>
                <div class="info-label">Uploaded On:</div><div>${doc.uploadedOn}</div>
                <div class="info-label">Status:</div><div>${doc.status}</div>
              </div>
            </div>
          </body>
        </html>
      `);
      tab.document.close();
    }
  };

  const getUploaderBadge = (uploader: string) => {
    const lower = (uploader || "").toLowerCase();
    if (lower.includes("uidai")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300">
          <ShieldCheck size={11} className="text-amber-700" /> UIDAI (e-KYC)
        </span>
      );
    }
    if (lower.includes("customer") || lower.includes("user")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
          <User size={11} /> {uploader}
        </span>
      );
    }
    if (lower.includes("telecaller")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
          <Headphones size={11} /> {uploader}
        </span>
      );
    }
    if (lower.includes("credit") || lower.includes("manager")) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
          <Briefcase size={11} /> {uploader}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
        <ShieldCheck size={11} /> {uploader || "System"}
      </span>
    );
  };

  const getStatusBadge = (status: string, reason?: string) => {
    const s = (status || "PENDING").toUpperCase();
    if (s === "VERIFIED" || s === "APPROVED") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 size={11} /> Verified
        </span>
      );
    }
    if (s === "REJECTED") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200" title={reason || ""}>
          <XCircle size={11} /> Rejected
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
        <Clock size={11} /> Pending
      </span>
    );
  };

  const getIntegrityBadge = (doc: any) => {
    const isModified = doc.isModifiedOrEdited === 1 || doc.isModifiedOrEdited === true || doc.tamperStatus === 'MODIFIED' || doc.tamperStatus === 'SUSPICIOUS';

    if (isModified) {
      return (
        <div className="flex flex-col gap-1 max-w-[210px]">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 w-fit">
            <AlertTriangle size={11} className="text-rose-600 shrink-0" />
            {doc.tamperStatus === 'MODIFIED' ? '⚠️ Edited / Modified' : '⚠️ Edited Timestamps'}
          </span>
          <div className="text-[10px] text-slate-500 leading-tight space-y-0.5">
            {doc.metaSoftware && (
              <p className="truncate" title={doc.metaSoftware}>
                <span className="font-semibold text-slate-700">Tool:</span> {doc.metaSoftware.replace('https://github.com/Hopding/pdf-lib', 'PDF-Lib Editor')}
              </p>
            )}
            {doc.metaCreationDate && (
              <p><span className="font-semibold text-slate-700">Created:</span> {doc.metaCreationDate}</p>
            )}
            {doc.metaModDate && doc.metaModDate !== doc.metaCreationDate && (
              <p className="text-rose-600 font-semibold"><span className="text-slate-600">Modified:</span> {doc.metaModDate}</p>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-1 max-w-[210px]">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 w-fit">
          <ShieldCheck size={11} className="text-emerald-600 shrink-0" />
          🟢 Original / Clean
        </span>
        <div className="text-[10px] text-slate-500 leading-tight space-y-0.5">
          {doc.metaCreationDate && (
            <p><span className="font-semibold text-slate-700">Created:</span> {doc.metaCreationDate}</p>
          )}
          <p className="text-slate-600 truncate" title={doc.tamperAnalysis || 'Authentic original'}>
            {doc.tamperAnalysis || 'Authentic original file'}
          </p>
        </div>
      </div>
    );
  };

  return (
    <SectionCard
      title="Customer & Panel Uploaded Documents"
      subtitle="Complete ledger of all documents uploaded by Customer, Telecaller, or Credit Manager with forensic metadata & tampering verification."
      icon={<FileText size={16} />}
      action={
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isFetchingDocs}
            onClick={() => {
              fetchFreshDocs();
              if (onReload) onReload();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-2xs transition-all cursor-pointer disabled:opacity-50"
            title="Fetch latest customer documents from server"
          >
            <RefreshCw size={12} className={isFetchingDocs ? "animate-spin text-blue-600" : "text-slate-500"} />
            <span>{isFetchingDocs ? "Refreshing..." : "Reload Files"}</span>
          </button>
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-700 shadow-2xs">{allDisplayDocs.length} Total Files</span>
        </div>
      }
      accent="green"
    >
      <div className="overflow-x-auto">
        <table className="w-full text-xs min-w-[850px] border-collapse">
          <thead>
            <tr className="bg-slate-900 text-white">
              <th className="px-3.5 py-2.5 text-left font-semibold">LEAD ID</th>
              <th className="px-3.5 py-2.5 text-left font-semibold">DOC ID</th>
              <th className="px-3.5 py-2.5 text-left font-semibold">DOC TYPE</th>
              <th className="px-3.5 py-2.5 text-left font-semibold">FILE NAME</th>
              <th className="px-3.5 py-2.5 text-left font-semibold">META & INTEGRITY</th>
              <th className="px-3.5 py-2.5 text-left font-semibold">UPLOADED BY</th>
              <th className="px-3.5 py-2.5 text-left font-semibold">UPLOADED ON</th>
              <th className="px-3.5 py-2.5 text-left font-semibold">STATUS</th>
              <th className="px-3.5 py-2.5 text-right font-semibold">ACTION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {allDisplayDocs.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                  No documents uploaded yet for this customer.
                </td>
              </tr>
            ) : (
              allDisplayDocs.map((doc, i) => (
                <tr key={doc.docId || i} className={`hover:bg-slate-50/80 transition-colors ${i % 2 === 0 ? "bg-white" : "bg-slate-50/30"}`}>
                  <td className="px-3.5 py-3 font-semibold text-slate-700">
                    <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md border border-slate-200 font-mono text-[11px]">
                      {doc.leadId}
                    </span>
                  </td>
                  <td className="px-3.5 py-3 font-semibold text-blue-600">{doc.docId}</td>
                  <td className="px-3.5 py-3 font-bold text-slate-800">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-1.5">
                        <span>{doc.type}</span>
                        {doc.type?.toLowerCase().includes('selfie') && loan?.ekyc?.faceMatchScore !== null && loan?.ekyc?.faceMatchScore !== undefined && (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shadow-2xs border ${loan.ekyc.faceMatchScore >= 70
                            ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                            : loan.ekyc.faceMatchScore >= 50
                              ? "bg-amber-50 text-amber-700 border-amber-300"
                              : "bg-rose-50 text-rose-700 border-rose-300"
                            }`}>
                            🎯 {loan.ekyc.faceMatchScore}% Match
                          </span>
                        )}
                      </div>
                      {doc.filePassword && (
                        <div className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 text-amber-900 px-2 py-0.5 rounded-md text-[10px] w-fit font-mono font-bold">
                          <Key size={10} className="text-amber-700" />
                          <span>Pass: {doc.filePassword}</span>
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-3.5 py-3 text-slate-700 max-w-[200px] truncate font-medium text-[11px]" title={sanitizeDocumentTitle(doc.name, doc.type)}>
                    {sanitizeDocumentTitle(doc.name, doc.type)}
                  </td>
                  <td className="px-3.5 py-3">{getIntegrityBadge(doc)}</td>
                  <td className="px-3.5 py-3">{getUploaderBadge(doc.uploadedBy)}</td>
                  <td className="px-3.5 py-3 text-slate-500 whitespace-nowrap">{doc.uploadedOn}</td>
                  <td className="px-3.5 py-3">{getStatusBadge(doc.status, doc.rejectionReason)}</td>
                  <td className="px-3.5 py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {doc.url && (
                        <button
                          onClick={() => handleViewDocument(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-blue-600 font-semibold transition-colors cursor-pointer shadow-2xs"
                          title="Preview document"
                        >
                          <Eye size={13} /> View
                        </button>
                      )}

                      {/* Verification Controls for Telecaller:
                          1. Available on ALL documents (Customer, Telecaller, UIDAI, etc.).
                          2. When Pending, both Verify and Reject are available.
                          3. When Verified, Reject is still accessible if needed.
                          4. When Rejected, Verify is accessible if accepted.
                          5. Rejecting a document does NOT reject the whole lead.
                      */}
                      {(() => {
                        const statusUpper = (doc.status || '').toUpperCase();
                        const isVerified = statusUpper === 'VERIFIED' || statusUpper === 'APPROVED';
                        const isRejected = statusUpper === 'REJECTED';
                        const targetDocId = doc.id;

                        if (!targetDocId || isLeadLocked) return null;

                        return (
                          <>
                            {!isVerified && (
                              <button
                                onClick={() => handleVerifyDocument(targetDocId, 'VERIFIED', undefined, doc.name)}
                                disabled={isProcessing && processingDocId === targetDocId}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold transition-colors cursor-pointer shadow-2xs text-[11px]"
                                title="Verify Document"
                              >
                                {processingDocId === targetDocId ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                                <span>{processingDocId === targetDocId ? "Verifying..." : "Verify"}</span>
                              </button>
                            )}

                            {!isRejected && (
                              <button
                                onClick={() => {
                                  setRejectingDocId(targetDocId);
                                  setRejectingDocName(doc.name);
                                }}
                                disabled={isProcessing && processingDocId === targetDocId}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 bg-white hover:bg-red-50 disabled:opacity-50 text-red-600 font-semibold transition-colors cursor-pointer shadow-2xs text-[11px]"
                                title="Reject Document"
                              >
                                <XCircle size={12} /> Reject
                              </button>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Reject Reason Modal mounted via Portal */}
      {rejectingDocId && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999999] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 animate-in fade-in duration-150" 
          onClick={() => {
            setRejectingDocId(null);
            setRejectingDocName("");
          }}
          style={{ zIndex: 9999999 }}
        >
          <div className="relative max-w-md w-full rounded-2xl bg-white p-5 shadow-2xl animate-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <XCircle size={16} className="text-red-600" />
                Reject Document
              </h3>
              <button onClick={() => { setRejectingDocId(null); setRejectingDocName(""); }} className="rounded-full p-1 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            {rejectingDocName && (
              <div className="mt-2.5 text-[11px] font-mono text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-200 truncate">
                File: {rejectingDocName}
              </div>
            )}
            <div className="mt-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reason for Rejection</label>
              <textarea
                value={rejectionReason}
                onChange={e => setRejectionReason(e.target.value)}
                placeholder="e.g. Blur image, wrong bank account, expired salary slip..."
                rows={3}
                className="w-full text-xs p-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-1 focus:ring-red-500"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => { setRejectingDocId(null); setRejectingDocName(""); }}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleVerifyDocument(rejectingDocId, 'REJECTED', rejectionReason, rejectingDocName)}
                disabled={isProcessing}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold rounded-xl bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isProcessing && <Loader2 size={12} className="animate-spin" />}
                <span>{isProcessing ? "Rejecting..." : "Confirm Reject"}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Preview Modal mounted via Portal directly to body */}
      {previewDoc && typeof document !== 'undefined' && createPortal(
        <div 
          className="fixed inset-0 z-[9999999] flex flex-col items-center justify-center bg-black/80 backdrop-blur-xs p-4 sm:p-6 md:p-8 animate-in fade-in duration-150" 
          onClick={() => setPreviewDoc(null)}
          style={{ zIndex: 9999999 }}
        >
          <div 
            className="relative w-full max-w-5xl h-[86vh] max-h-[86vh] rounded-2xl bg-white shadow-2xl flex flex-col border border-slate-200 overflow-hidden my-auto select-none" 
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-white shrink-0 gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="px-2.5 py-1 rounded-md bg-blue-100 text-blue-800 text-[11px] font-bold uppercase tracking-wider shrink-0">
                  {previewDoc.type || "Document"}
                </span>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 text-sm md:text-base tracking-tight truncate max-w-xs sm:max-w-md" title={sanitizeDocumentTitle(previewDoc.name, previewDoc.type)}>
                    {sanitizeDocumentTitle(previewDoc.name, previewDoc.type)}
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    Uploaded by {previewDoc.uploadedBy} • {previewDoc.uploadedOn}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Protected Document Password Quick Copy Badge */}
                {previewDoc.filePassword && (
                  <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 border border-amber-300 rounded-lg text-xs shadow-xs">
                    <Key size={13} className="text-amber-700" />
                    <span className="text-[11px] font-semibold text-amber-900">Pass:</span>
                    <span className="font-mono font-black text-xs text-slate-900 bg-white px-2 py-0.5 rounded border border-amber-300 select-all">
                      {previewDoc.filePassword}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(previewDoc.filePassword);
                        setCopiedPassDocId(previewDoc.id);
                        toast.success("Password copied!");
                        setTimeout(() => setCopiedPassDocId(null), 2000);
                      }}
                      className="p-1 rounded bg-amber-600 hover:bg-amber-700 text-white transition-colors cursor-pointer"
                      title="Copy Password"
                    >
                      {copiedPassDocId === previewDoc.id ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => openSecureExternalViewer({
                    id: previewDoc.id,
                    name: sanitizeDocumentTitle(previewDoc.name, previewDoc.type),
                    url: previewDoc.previewUrl || previewDoc.url,
                    fileName: sanitizeDocumentTitle(previewDoc.fileName || previewDoc.name, previewDoc.type),
                    defaultPassword: previewDoc.filePassword,
                    type: previewDoc.type,
                    uploadedBy: previewDoc.uploadedBy,
                    uploadedOn: previewDoc.uploadedOn,
                    isModifiedOrEdited: previewDoc.isModifiedOrEdited,
                    metaSoftware: previewDoc.metaSoftware,
                    metaCreator: previewDoc.metaCreator
                  })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                  title="Open in secure masked tab"
                >
                  <ExternalLink size={13} />
                  <span className="hidden sm:inline">Open Tab</span>
                </button>

                <button 
                  onClick={() => setPreviewDoc(null)} 
                  className="rounded-lg p-1.5 hover:bg-red-50 hover:text-red-600 text-slate-400 transition-colors cursor-pointer"
                  title="Close (Esc)"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Mobile Password Alert Banner if exists */}
            {previewDoc.filePassword && (
              <div className="sm:hidden px-4 py-2 bg-amber-50 border-b border-amber-200 flex items-center justify-between text-xs shrink-0">
                <div className="flex items-center gap-1.5">
                  <Key size={13} className="text-amber-700" />
                  <span className="font-semibold text-amber-900">Pass:</span>
                  <span className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-amber-300">
                    {previewDoc.filePassword}
                  </span>
                </div>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(previewDoc.filePassword);
                    setCopiedPassDocId(previewDoc.id);
                    toast.success("Password copied!");
                    setTimeout(() => setCopiedPassDocId(null), 2000);
                  }}
                  className="px-2 py-0.5 rounded bg-amber-600 text-white text-[11px] font-bold"
                >
                  {copiedPassDocId === previewDoc.id ? "Copied" : "Copy"}
                </button>
              </div>
            )}

            {/* Controls & Metadata Ribbon */}
            {(() => {
              const docUrl = previewDoc.previewUrl || previewDoc.url;
              const fileNameLower = (previewDoc.name || '').toLowerCase();
              const docUrlLower = (docUrl || '').toLowerCase();
              const docTypeLower = (previewDoc.type || previewDoc.docType || '').toLowerCase();

              const isPdf =
                fileNameLower.endsWith('.pdf') ||
                fileNameLower.includes('.pdf') ||
                docUrlLower.endsWith('.pdf') ||
                docUrlLower.includes('.pdf') ||
                docTypeLower.includes('pdf') ||
                docTypeLower.includes('statement') ||
                docTypeLower.includes('slip') ||
                docTypeLower.includes('agreement') ||
                docTypeLower.includes('sanction') ||
                docTypeLower.includes('report');

              return (
                <div className="flex flex-wrap items-center justify-between px-5 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-600 gap-2 shrink-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {previewDoc.isModifiedOrEdited ? (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold border border-rose-300 flex items-center gap-1 text-[11px]">
                        <AlertTriangle size={11} /> TAMPERING DETECTED
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold border border-emerald-300 flex items-center gap-1 text-[11px]">
                        <ShieldCheck size={11} /> ORIGINAL
                      </span>
                    )}
                    <span className="text-slate-500 text-[11px] hidden sm:inline">
                      Tool: {previewDoc.metaSoftware || 'Direct Storage'} • Creator: {previewDoc.metaCreator || 'Upload Portal'}
                    </span>
                  </div>

                  {!isPdf && (
                    <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-300 shadow-xs">
                      <button
                        type="button"
                        onClick={() => setImgZoom(z => Math.max(z - 25, 25))}
                        disabled={imgZoom <= 25}
                        className="p-1 hover:bg-slate-100 rounded text-slate-700 disabled:opacity-40 cursor-pointer"
                        title="Zoom Out"
                      >
                        <ZoomOut size={14} />
                      </button>
                      <span className="text-[11px] font-bold text-slate-800 px-1.5 min-w-[44px] text-center select-none">
                        {imgZoom}%
                      </span>
                      <button
                        type="button"
                        onClick={() => setImgZoom(z => Math.min(z + 25, 400))}
                        disabled={imgZoom >= 400}
                        className="p-1 hover:bg-slate-100 rounded text-slate-700 disabled:opacity-40 cursor-pointer"
                        title="Zoom In"
                      >
                        <ZoomIn size={14} />
                      </button>
                      <div className="h-4 w-px bg-slate-200 mx-0.5" />
                      <button
                        type="button"
                        onClick={() => setImgRotate(r => (r + 90) % 360)}
                        className="p-1 hover:bg-slate-100 rounded text-slate-700 cursor-pointer"
                        title="Rotate 90°"
                      >
                        <RotateCw size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => { setImgZoom(100); setImgRotate(0); }}
                        className="px-1.5 py-0.5 hover:bg-slate-100 rounded text-[10px] font-bold text-slate-600 cursor-pointer"
                        title="Reset Zoom"
                      >
                        Reset
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}


            {/* Main Preview Viewport */}
            <div className="flex-1 min-h-0 w-full bg-slate-900 relative overflow-hidden flex flex-col items-center justify-center">
              {(() => {
                const docUrl = previewDoc.previewUrl || previewDoc.url;
                const fileNameLower = (previewDoc.name || '').toLowerCase();
                const docUrlLower = (docUrl || '').toLowerCase();
                const docTypeLower = (previewDoc.type || previewDoc.docType || '').toLowerCase();

                const isPdf =
                  fileNameLower.endsWith('.pdf') ||
                  fileNameLower.includes('.pdf') ||
                  docUrlLower.endsWith('.pdf') ||
                  docUrlLower.includes('.pdf') ||
                  docTypeLower.includes('pdf') ||
                  docTypeLower.includes('statement') ||
                  docTypeLower.includes('slip') ||
                  docTypeLower.includes('agreement') ||
                  docTypeLower.includes('sanction') ||
                  docTypeLower.includes('report');

                if (isPdf) {
                  return (
                    <div className="w-full h-full min-h-0 relative bg-slate-100">
                      <iframe
                        src={`${modalBlobUrl || docUrl}#toolbar=1&navpanes=0`}
                        title="Secure Document Preview"
                        className="w-full h-full min-h-0 border-0 bg-white"
                      />
                    </div>
                  );
                }

                if (imgError) {
                  return (
                    <div className="flex flex-col items-center justify-center p-8 text-center text-slate-300 max-w-md">
                      <FileText size={48} className="text-slate-400 mb-3" />
                      <h4 className="font-bold text-white text-base mb-1">{sanitizeDocumentTitle(previewDoc.name, previewDoc.type)}</h4>
                      <p className="text-xs text-slate-400 mb-4">
                        Document image could not be rendered directly in browser preview.
                      </p>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openSecureExternalViewer({
                            id: previewDoc.id,
                            name: sanitizeDocumentTitle(previewDoc.name, previewDoc.type),
                            url: docUrl,
                            fileName: sanitizeDocumentTitle(previewDoc.fileName || previewDoc.name, previewDoc.type),
                            defaultPassword: previewDoc.filePassword,
                            type: previewDoc.type,
                            uploadedBy: previewDoc.uploadedBy,
                            uploadedOn: previewDoc.uploadedOn,
                            isModifiedOrEdited: previewDoc.isModifiedOrEdited,
                            metaSoftware: previewDoc.metaSoftware,
                            metaCreator: previewDoc.metaCreator
                          })}
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                        >
                          <ExternalLink size={13} /> Open in Secure Viewer
                        </button>
                      </div>
                    </div>
                  );
                }

                if (isModalLoadingBlob) {
                  return (
                    <div className="flex flex-col items-center justify-center p-12 text-slate-400">
                      <Loader2 size={32} className="animate-spin text-blue-500 mb-2" />
                      <span className="text-xs font-medium">Decrypting in-memory stream...</span>
                    </div>
                  );
                }

                return (
                  <div 
                    className="w-full h-full min-h-0 overflow-auto flex items-center justify-center p-6 bg-slate-900 select-none"
                    onWheel={(e) => {
                      if (e.ctrlKey) {
                        e.preventDefault();
                        if (e.deltaY < 0) {
                          setImgZoom(z => Math.min(z + 20, 400));
                        } else {
                          setImgZoom(z => Math.max(z - 20, 25));
                        }
                      }
                    }}
                  >
                    <div 
                      className="inline-flex items-center justify-center min-w-full min-h-full transition-all duration-100 ease-out"
                      style={{
                        transform: `scale(${imgZoom / 100}) rotate(${imgRotate}deg)`,
                        transformOrigin: 'center center'
                      }}
                    >
                      <img
                        src={modalBlobUrl || docUrl}
                        alt={previewDoc.name}
                        onError={() => setImgError(true)}
                        className="max-w-[80vw] max-h-[68vh] object-contain rounded-lg shadow-2xl bg-white border border-slate-700/60"
                      />
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>,
        document.body
      )}
    </SectionCard>
  );
}
