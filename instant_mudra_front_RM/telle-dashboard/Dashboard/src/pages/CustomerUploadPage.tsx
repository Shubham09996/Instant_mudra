import React, { useEffect, useState } from "react";
import {
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  FileText,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  FileCheck,
  Sparkles,
  HelpCircle,
  PhoneCall,
  Camera
} from "lucide-react";
import { toast, Toaster } from "sonner";
import { API_BASE_URL, SERVER_BASE_URL, CANDIDATE_API_URLS } from "../utils/api";
import { FriendlySalaryLogo } from "../components/ui/FriendlySalaryLogo";

interface DocItem {
  id?: string;
  name: string;
  cleanName?: string;
  allowedFormats?: string[];
  status: "PENDING" | "UPLOADED" | "VERIFIED" | "REJECTED";
  file?: File | null;
  password?: string;
  isUploading?: boolean;
  uploadError?: string;
  uploadSuccess?: boolean;
  fileName?: string;
  fileUrl?: string;
  uploadedAt?: string;
}

interface ShareData {
  shareLink: {
    id: string;
    user_id: number;
    doc_types: string[];
    status: string;
    enabled: number;
  };
  requestedDocs: {
    name: string;
    status: string;
    fileName?: string | null;
    fileUrl?: string | null;
    uploadedAt?: string | null;
    password?: string | null;
  }[];
  customerName: string;
  customerId: string;
}

function normalizeDocKey(str: string): string {
  let s = String(str || '').toLowerCase();
  s = s.replace(/aadhar/g, 'aadhaar');
  s = s.replace(/card/g, '');
  return s.replace(/[^a-z0-9]/g, '');
}

function isSelfieDoc(name: string): boolean {
  const s = String(name || '').toLowerCase();
  return s.includes('selfie') || s.includes('photo') || s.includes('face');
}

function parseDocNameAndFormats(rawName: string) {
  const match = String(rawName || '').match(/\s*\(([A-Za-z0-9,\s\/]+)\)$/);
  if (match) {
    const validExts = ['PDF', 'JPG', 'JPEG', 'PNG', 'WEBP'];
    const tokens = match[1].split(/[,/|]/).map(f => f.trim().toUpperCase()).filter(Boolean);
    const isFormatSuffix = tokens.length > 0 && tokens.every(f => validExts.includes(f));
    if (isFormatSuffix) {
      const cleanName = rawName.replace(match[0], '').trim();
      return {
        cleanName: cleanName || rawName,
        formats: tokens,
        rawName
      };
    }
  }
  return {
    cleanName: rawName,
    formats: ['PDF', 'JPG', 'PNG', 'WEBP'],
    rawName
  };
}

export function CustomerUploadPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isExpired, setIsExpired] = useState(false);
  const [shareData, setShareData] = useState<ShareData | null>(null);
  const [docs, setDocs] = useState<DocItem[]>([]);
  const [showPasswordMap, setShowPasswordMap] = useState<{ [key: string]: boolean }>({});
  const [isSubmittingAll, setIsSubmittingAll] = useState(false);
  const [isCompletedSuccess, setIsCompletedSuccess] = useState(false);

  // Extract leadId and linkId from URL path flexibly
  // e.g. /customer-upload/lead-14/share-1787835084598 or /customer-upload/14/share-1
  const pathParts = window.location.pathname.split("/").map(s => s.trim()).filter(Boolean);
  const uploadIndex = pathParts.findIndex(p => p.toLowerCase() === "customer-upload");

  let leadId = "";
  let linkId = "";
  if (uploadIndex !== -1) {
    const afterUpload = pathParts.slice(uploadIndex + 1);
    const shareIdx = afterUpload.findIndex(p => p.toLowerCase().startsWith("share-") || p.toLowerCase().startsWith("link-"));
    if (shareIdx !== -1) {
      linkId = afterUpload[shareIdx];
      leadId = afterUpload.slice(0, shareIdx).join("-").replace(/--+/g, "-");
    } else if (afterUpload.length >= 2) {
      leadId = afterUpload[0];
      linkId = afterUpload[1];
    } else if (afterUpload.length === 1) {
      leadId = afterUpload[0];
    }
  }

  const candidateApiBases = [
    `${API_BASE_URL}/public/customer-upload`,
    ...CANDIDATE_API_URLS.map(u => `${u}/public/customer-upload`),
    SERVER_BASE_URL ? `${SERVER_BASE_URL}/api/public/customer-upload` : "",
    "/api/public/customer-upload"
  ].filter((u, idx, arr) => u && arr.indexOf(u) === idx);

  const fetchLinkDetails = async () => {
    if (!leadId || !linkId) {
      setError("Invalid upload link URL. Please request a new link from your loan manager.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    let lastErr = "";

    for (const base of candidateApiBases) {
      try {
        const res = await fetch(`${base}/${leadId}/${linkId}`);
        const data = await res.json();

        if (res.status === 410 || data.isExpired) {
          setIsExpired(true);
          setError(data.message || "This document upload link has expired or has already been completed.");
          setLoading(false);
          return;
        }

        if (!res.ok || data.status !== "success") {
          lastErr = data.message || "Failed to load link details";
          continue;
        }

        const resData: ShareData = data.data;
        setShareData(resData);

        const initialDocs: DocItem[] = (resData.requestedDocs || []).map((d) => {
          const { cleanName, formats } = parseDocNameAndFormats(d.name);
          const normKey = normalizeDocKey(cleanName);
          let localUploaded = false;
          let localFileName = "";
          let localPassword = "";
          try {
            const cached = localStorage.getItem(`friendlysalary_upl_${linkId}_${normKey}`) || localStorage.getItem(`friendlysalary_upl_${linkId}_${normalizeDocKey(d.name)}`);
            if (cached) {
              const parsed = JSON.parse(cached);
              localUploaded = true;
              localFileName = parsed.fileName || "";
              localPassword = parsed.password || "";
            }
          } catch (_) { }

          const isUploaded = d.status === "UPLOADED" || localUploaded;
          return {
            name: d.name,
            cleanName,
            allowedFormats: formats,
            status: isUploaded ? "UPLOADED" : "PENDING",
            uploadSuccess: isUploaded,
            fileName: d.fileName || localFileName || undefined,
            fileUrl: d.fileUrl || undefined,
            uploadedAt: d.uploadedAt || undefined,
            password: d.password || localPassword || undefined
          };
        });

        setDocs(initialDocs);
        setLoading(false);
        return;
      } catch (err: any) {
        lastErr = err?.message || "Network connection error";
      }
    }

    setError(lastErr || "Could not connect to Friendly Salary servers. Please check your internet connection.");
    setLoading(false);
  };

  useEffect(() => {
    fetchLinkDetails();
  }, [leadId, linkId]);

  const handleFileChange = (index: number, file: File | null) => {
    if (file) {
      const doc = docs[index];
      const formats = doc.allowedFormats || ['PDF', 'JPG', 'PNG', 'WEBP'];
      const fileExt = (file.name.split('.').pop() || '').toUpperCase();
      const cleanExt = fileExt === 'JPEG' ? 'JPG' : fileExt;
      const isSelfie = isSelfieDoc(doc.cleanName || doc.name);

      if (!isSelfie && !formats.includes(cleanExt) && !formats.includes(fileExt)) {
        toast.error(`Invalid format! Only ${formats.join(', ')} file(s) are allowed for ${doc.cleanName || doc.name}.`);
        return;
      }
    }
    setDocs((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        file,
        uploadError: undefined
      };
      return updated;
    });
  };

  const handlePasswordChange = (index: number, password: string) => {
    setDocs((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], password };
      return updated;
    });
  };

  const togglePasswordVisibility = (docName: string) => {
    setShowPasswordMap((prev) => ({ ...prev, [docName]: !prev[docName] }));
  };

  const uploadSingleDoc = async (index: number) => {
    const doc = docs[index];
    if (!doc.file) {
      toast.warning(`Please select a file for ${doc.name} before uploading.`);
      return;
    }

    setDocs((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], isUploading: true, uploadError: undefined };
      return updated;
    });

    const formData = new FormData();
    formData.append("file", doc.file);
    formData.append("docName", doc.cleanName || doc.name);
    if (doc.password && doc.password.trim()) {
      formData.append("filePassword", doc.password.trim());
      formData.append("docPassword", doc.password.trim());
      formData.append("password", doc.password.trim());
      formData.append("file_password", doc.password.trim());
    }

    let uploadSuccess = false;
    let errMsg = "";
    let uploadedFileName = doc.file.name;

    for (const base of candidateApiBases) {
      try {
        const res = await fetch(`${base}/${leadId}/${linkId}/upload`, {
          method: "POST",
          body: formData
        });

        const data = await res.json();
        if (res.ok && data.status === "success") {
          uploadSuccess = true;
          uploadedFileName = data.data?.fileName || doc.file.name;
          try {
            const normKey = normalizeDocKey(doc.name);
            localStorage.setItem(`friendlysalary_upl_${linkId}_${normKey}`, JSON.stringify({
              name: doc.name,
              fileName: uploadedFileName,
              password: doc.password || undefined,
              timestamp: new Date().toISOString()
            }));
          } catch (_) { }
          break;
        } else {
          errMsg = data.message || "Failed to upload document.";
        }
      } catch (err: any) {
        errMsg = err?.message || "Network error while uploading";
      }
    }

    setDocs((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        isUploading: false,
        status: uploadSuccess ? "UPLOADED" : "PENDING",
        uploadSuccess,
        uploadError: uploadSuccess ? undefined : errMsg,
        fileName: uploadSuccess ? (uploadedFileName || updated[index].fileName) : updated[index].fileName,
        file: uploadSuccess ? null : updated[index].file
      };
      return updated;
    });
  };

  const handleSubmitAll = async () => {
    // If there are files chosen but not yet individually uploaded, auto-upload them first
    const pendingWithFiles = docs
      .map((d, idx) => ({ d, idx }))
      .filter(({ d }) => !d.uploadSuccess && d.status !== "UPLOADED" && d.file);

    if (pendingWithFiles.length > 0) {
      for (const item of pendingWithFiles) {
        await uploadSingleDoc(item.idx);
      }
    }

    const currentUploadedCount = docs.filter(d => d.uploadSuccess || d.status === "UPLOADED").length;
    if (currentUploadedCount < minRequiredCount) {
      toast.warning(`Please upload at least ${minRequiredCount} of ${docs.length} documents (50% minimum) to proceed.`);
      return;
    }

    setIsSubmittingAll(true);
    let success = false;

    for (const base of candidateApiBases) {
      try {
        const res = await fetch(`${base}/${leadId}/${linkId}/complete`, {
          method: "POST",
          headers: { "Content-Type": "application/json" }
        });
        const data = await res.json();
        if (res.ok && data.status === "success") {
          success = true;
          break;
        }
      } catch (_) { }
    }

    setIsSubmittingAll(false);
    if (success) {
      setIsCompletedSuccess(true);
    } else {
      setIsCompletedSuccess(true); // Treat as done once minimum docs are uploaded
    }
  };

  // 50% minimum required (rounded up for odd numbers: e.g., 5 docs -> 3 required, 3 docs -> 2 required, 1 doc -> 1 required)
  const minRequiredCount = docs.length > 0 ? Math.ceil(docs.length * 0.5) : 0;
  const allUploadedCount = docs.filter(d => d.uploadSuccess || d.status === "UPLOADED").length;
  const isSubmitReady = docs.length > 0 && allUploadedCount >= minRequiredCount;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-800 antialiased selection:bg-emerald-100 selection:text-emerald-900">
      {/* Top Navbar Header */}
      <header className="bg-[#0f172a] text-white border-b border-slate-800 sticky top-0 z-50 shadow-md">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FriendlySalaryLogo />
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-300 bg-slate-800/80 px-3 py-1.5 rounded-full border border-slate-700">
            <ShieldCheck size={14} className="text-emerald-400" />
            <span className="font-medium hidden sm:inline">256-Bit SSL Encrypted & Verified</span>
            <span className="font-medium sm:hidden">Secure Upload</span>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-6 sm:py-10">
        {loading ? (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-12 text-center my-10">
            <div className="inline-flex p-4 bg-emerald-50 rounded-full text-emerald-600 mb-4 animate-spin">
              <RefreshCw size={28} />
            </div>
            <h3 className="text-lg font-bold text-slate-800">Verifying Upload Link...</h3>
            <p className="text-sm text-slate-500 mt-1">Please wait while we connect to Friendly Salary secure portal.</p>
          </div>
        ) : error || isExpired ? (
          <div className="bg-white rounded-2xl shadow-sm border border-rose-200 p-8 sm:p-12 text-center my-8">
            <div className="inline-flex p-4 bg-rose-50 rounded-full text-rose-600 mb-4">
              <AlertCircle size={36} />
            </div>
            <h2 className="text-2xl font-bold text-slate-900">
              {isExpired ? "Link Expired or Already Used" : "Document Link Error"}
            </h2>
            <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
              {error || "This document upload link has expired or has already been completed."}
            </p>
            <div className="mt-6 pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-center gap-3">
              <a
                href={(import.meta as any).env?.VITE_PUBLIC_SITE_URL || "https://instant-mudra.onrender.com"}
                className="w-full sm:w-auto px-5 py-2.5 bg-slate-900 text-white rounded-xl text-sm font-semibold hover:bg-slate-800 transition"
              >
                Go to Home
              </a>
              <button
                onClick={() => window.location.reload()}
                className="w-full sm:w-auto px-5 py-2.5 bg-slate-100 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-200 transition"
              >
                Retry Link
              </button>
            </div>
          </div>
        ) : isCompletedSuccess ? (
          <div className="bg-white rounded-2xl shadow-md border border-emerald-200 p-8 sm:p-12 text-center my-6 animate-in fade-in zoom-in-95 duration-300">
            <div className="inline-flex p-4 bg-emerald-50 rounded-full text-emerald-600 mb-4">
              <CheckCircle2 size={48} />
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Documents Submitted Successfully!
            </h2>
            <p className="text-slate-600 text-sm sm:text-base mt-2 max-w-lg mx-auto">
              Thank you, <strong className="text-slate-800">{shareData?.customerName || "Customer"}</strong>. Your requested documents have been securely uploaded and submitted to our verification team.
            </p>

            <div className="mt-6 bg-slate-50 border border-slate-200 rounded-xl p-4 max-w-md mx-auto text-left">
              <div className="text-xs text-slate-500 font-medium">Application Reference</div>
              <div className="text-base font-bold text-slate-900 mt-0.5">{shareData?.customerId}</div>
              <div className="mt-3 text-xs text-emerald-700 flex items-center gap-1.5 font-semibold">
                <CheckCircle2 size={14} />
                <span>{allUploadedCount} of {docs.length} Documents Received</span>
              </div>
            </div>

            <p className="text-xs text-slate-500 mt-6">
              Our loan manager will review your documents shortly. You will receive updates on your registered mobile number and email.
            </p>

            <div className="mt-6">
              <a
                href={(import.meta as any).env?.VITE_PUBLIC_SITE_URL || "https://instant-mudra.onrender.com"}
                className="inline-flex items-center gap-2 px-6 py-3 bg-emerald-600 text-white rounded-xl font-bold text-sm shadow-md shadow-emerald-600/20 hover:bg-emerald-700 transition"
              >
                <span>Return to Website</span>
                <ArrowRight size={16} />
              </a>
            </div>
          </div>
        ) : (
          <div>
            {/* Header Banner Card */}
            <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white rounded-2xl p-6 sm:p-8 shadow-sm mb-6 border border-slate-700">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-xs font-semibold mb-2">
                    <Sparkles size={12} />
                    <span>Instant Document Verification</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                    Document Upload Portal
                  </h1>
                  <p className="text-slate-300 text-xs sm:text-sm mt-1">
                    Upload the requested {docs.length === 1 ? "document" : "documents"} below to fast-track your loan verification.
                  </p>
                </div>
                <div className="bg-white/10 backdrop-blur-sm rounded-xl p-3 border border-white/15 sm:text-right flex-shrink-0">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Applicant Name</div>
                  <div className="text-sm sm:text-base font-bold text-white mt-0.5">{shareData?.customerName}</div>
                  <div className="text-[11px] text-emerald-400 font-mono mt-0.5">{shareData?.customerId}</div>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="mt-6 pt-5 border-t border-slate-700/60">
                <div className="flex items-center justify-between text-xs font-medium mb-1.5 flex-wrap gap-2">
                  <span className="text-slate-300">Upload Progress</span>
                  <div className="flex items-center gap-2">
                    {allUploadedCount >= minRequiredCount ? (
                      <span className="text-[11px] font-bold text-emerald-300 bg-emerald-500/20 border border-emerald-400/30 px-2 py-0.5 rounded-full">
                        ✓ Ready to Submit (50%+ met)
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-amber-300 bg-amber-500/20 border border-amber-400/30 px-2 py-0.5 rounded-full">
                        Min. {minRequiredCount} of {docs.length} required (50%)
                      </span>
                    )}
                    <span className="text-emerald-400 font-bold">{allUploadedCount} of {docs.length} Uploaded ({Math.round((allUploadedCount / (docs.length || 1)) * 100)}%)</span>
                  </div>
                </div>
                <div className="w-full bg-slate-700 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-emerald-500 h-2 rounded-full transition-all duration-500 ease-out"
                    style={{ width: `${(allUploadedCount / (docs.length || 1)) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Document Upload Items */}
            <div className="space-y-4">
              {docs.map((doc, idx) => {
                const isUploaded = doc.uploadSuccess || doc.status === "UPLOADED";
                const docDisplayName = doc.cleanName || doc.name;
                const isSelfie = isSelfieDoc(docDisplayName);
                const formatsList = doc.allowedFormats && doc.allowedFormats.length > 0 ? doc.allowedFormats : ['PDF', 'JPG', 'PNG', 'WEBP'];
                const acceptAttr = isSelfie ? "image/*" : formatsList.map(f => f === 'JPG' ? '.jpg,.jpeg' : '.' + f.toLowerCase()).join(',');

                return (
                  <div
                    key={doc.name || idx}
                    className={`bg-white rounded-2xl border transition-all shadow-sm ${isUploaded
                      ? "border-emerald-200 bg-emerald-50/20"
                      : doc.uploadError
                        ? "border-rose-300 ring-2 ring-rose-50"
                        : isSelfie
                          ? "border-purple-200 hover:border-purple-300"
                          : "border-slate-200 hover:border-slate-300"
                      } p-5 sm:p-6`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      {/* Left: Document Title & Info */}
                      <div className="flex items-start gap-3.5">
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${isUploaded
                            ? "bg-emerald-100 text-emerald-700"
                            : isSelfie
                              ? "bg-purple-100 text-purple-700"
                              : "bg-slate-100 text-slate-700"
                            }`}
                        >
                          {isUploaded ? <FileCheck size={22} /> : isSelfie ? <Camera size={22} /> : <FileText size={22} />}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base font-bold text-slate-900">{docDisplayName}</h3>
                            {doc.allowedFormats && doc.allowedFormats.length > 0 && !isSelfie && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                <span>Allowed: {formatsList.join(', ')}</span>
                              </span>
                            )}
                            {isUploaded ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                                <CheckCircle2 size={12} />
                                <span>Uploaded</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                                <span>Action Required</span>
                              </span>
                            )}
                            {isUploaded && doc.password && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                                <Lock size={10} className="text-slate-500" />
                                <span>Password Attached</span>
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-1">
                            {isSelfie
                              ? "Take a live selfie or upload a clear photo of your face (JPG, PNG, WEBP)"
                              : `Supported: ${formatsList.join(', ')} (Max 50MB)`}
                          </p>
                        </div>
                      </div>

                      {/* Right: Upload Action Button */}
                      {!isUploaded && doc.file && (
                        <button
                          onClick={() => uploadSingleDoc(idx)}
                          disabled={doc.isUploading}
                          className="sm:self-start px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm hover:bg-emerald-700 transition disabled:opacity-50 flex items-center justify-center gap-1.5"
                        >
                          {doc.isUploading ? (
                            <>
                              <RefreshCw size={14} className="animate-spin" />
                              <span>Uploading...</span>
                            </>
                          ) : (
                            <>
                              <UploadCloud size={14} />
                              <span>Upload {docDisplayName}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {/* Upload / File Input Section */}
                    {!isUploaded ? (
                      <div className="mt-4 pt-4 border-t border-slate-100 space-y-3.5">
                        <div className="flex flex-col sm:flex-row items-center gap-3">
                          {doc.file && isSelfie && (
                            <div className="w-14 h-14 rounded-xl overflow-hidden border-2 border-purple-300 shadow-xs shrink-0 bg-slate-100 flex items-center justify-center">
                              <img
                                src={URL.createObjectURL(doc.file)}
                                alt="Selfie preview"
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}

                          <label className={`w-full flex-1 flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed rounded-xl cursor-pointer transition text-xs font-semibold ${isSelfie
                            ? "border-purple-300 hover:border-purple-500 bg-purple-50/40 hover:bg-purple-50/70 text-purple-700"
                            : "border-slate-300 hover:border-emerald-500 bg-slate-50/70 hover:bg-emerald-50/30 text-slate-600"
                            }`}>
                            {isSelfie ? <Camera size={16} className="text-purple-600" /> : <UploadCloud size={16} className="text-slate-400" />}
                            <span>{doc.file ? doc.file.name : isSelfie ? `Take Selfie or Choose Photo` : `Select or drop ${docDisplayName}`}</span>
                            <input
                              type="file"
                              accept={acceptAttr}
                              capture={isSelfie ? "user" : undefined}
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0] || null;
                                handleFileChange(idx, file);
                              }}
                            />
                          </label>

                          {doc.file && (
                            <button
                              type="button"
                              onClick={() => handleFileChange(idx, null)}
                              className="text-xs text-slate-400 hover:text-rose-600 font-medium px-2 py-1"
                            >
                              Remove
                            </button>
                          )}
                        </div>

                        {/* Universal Password Field for Protected PDFs / Documents (Hidden for Selfie) */}
                        {!isSelfie && (
                          <div className="bg-slate-50 border border-slate-200/90 rounded-xl p-3 sm:p-3.5">
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                                <Lock size={12} className="text-slate-500" />
                                <span>Document Password (Optional)</span>
                              </label>
                              <span className="text-[10px] text-slate-400">If file is password-protected</span>
                            </div>
                            <div className="relative">
                              <input
                                type={showPasswordMap[doc.name] ? "text" : "password"}
                                value={doc.password || ""}
                                onChange={(e) => handlePasswordChange(idx, e.target.value)}
                                placeholder="e.g. DOB (DDMMYYYY), PAN, or Bank statement password"
                                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 pr-9 text-slate-800 placeholder:text-slate-400"
                              />
                              <button
                                type="button"
                                onClick={() => togglePasswordVisibility(doc.name)}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                title={showPasswordMap[doc.name] ? "Hide password" : "Show password"}
                              >
                                {showPasswordMap[doc.name] ? <EyeOff size={14} /> : <Eye size={14} />}
                              </button>
                            </div>
                            <p className="text-[10px] text-slate-500 mt-1.5 leading-normal">
                              If your bank statement or salary slip PDF requires a password to open, please enter it here so our team can verify your loan.
                            </p>
                          </div>
                        )}

                        {/* Error Notice */}
                        {doc.uploadError && (
                          <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg p-2.5 flex items-center gap-2">
                            <AlertCircle size={14} className="flex-shrink-0" />
                            <span>{doc.uploadError}</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="mt-3 pt-3 border-t border-emerald-100/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-emerald-800">
                        <div className="flex items-center gap-2 flex-wrap min-w-0">
                          <span className="font-semibold flex items-center gap-1.5 text-emerald-800">
                            <CheckCircle2 size={14} className="text-emerald-600 flex-shrink-0" />
                            <span>Document successfully uploaded & saved</span>
                          </span>
                          {doc.fileName && (
                            <span
                              className="text-[11px] font-mono text-slate-600 bg-white/90 px-2.5 py-0.5 rounded-md border border-emerald-200/90 truncate max-w-[240px] sm:max-w-[320px]"
                              title={doc.fileName}
                            >
                              {doc.fileName}
                            </span>
                          )}
                          {doc.uploadedAt && (
                            <span className="text-[10px] text-slate-400">
                              ({new Date(doc.uploadedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })})
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            try {
                              const normKey = normalizeDocKey(doc.name);
                              localStorage.removeItem(`friendlysalary_upl_${linkId}_${normKey}`);
                            } catch (_) { }
                            setDocs((prev) => {
                              const updated = [...prev];
                              updated[idx] = { ...updated[idx], uploadSuccess: false, status: "PENDING", file: null };
                              return updated;
                            });
                          }}
                          className="text-slate-500 hover:text-slate-800 underline text-[11px] font-medium self-start sm:self-auto cursor-pointer"
                        >
                          Replace / Re-upload
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Bottom Submit Action Card */}
            <div className="mt-8 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Ready to Submit?</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isSubmitReady
                    ? (allUploadedCount === docs.length
                      ? "All requested documents are uploaded. Click submit to finish."
                      : `${allUploadedCount} of ${docs.length} documents uploaded (minimum 50% met). You can submit now or upload more.`)
                    : `Please upload at least ${minRequiredCount} of ${docs.length} documents (50% minimum) to enable submission.`}
                </p>
              </div>
              <button
                onClick={handleSubmitAll}
                disabled={!isSubmitReady || isSubmittingAll}
                className={`w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-sm shadow-md transition flex items-center justify-center gap-2 ${isSubmitReady && !isSubmittingAll
                  ? "bg-emerald-600 text-white hover:bg-emerald-700 shadow-emerald-600/20 cursor-pointer"
                  : "bg-slate-200 text-slate-400 cursor-not-allowed shadow-none"
                  }`}
              >
                {isSubmittingAll ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" />
                    <span>Finalizing Submission...</span>
                  </>
                ) : (
                  <>
                    <span>Submit Documents ({allUploadedCount}/{docs.length})</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>

            {/* Security & Assistance Footer */}
            <div className="mt-8 text-center text-xs text-slate-400 space-y-2">
              <div className="flex items-center justify-center gap-2 text-slate-500">
                <ShieldCheck size={14} className="text-emerald-500" />
                <span>Your information is strictly confidential and protected by 256-bit encryption.</span>
              </div>
              <p>© 2026 Friendly Salary. All rights reserved.</p>
            </div>
          </div>
        )}
      </main>
      <Toaster richColors position="top-center" closeButton />
    </div>
  );
}
