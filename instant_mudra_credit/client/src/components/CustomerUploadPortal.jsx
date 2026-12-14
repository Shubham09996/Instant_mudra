import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  UploadCloud,
  FileText,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  X,
  ArrowRight,
} from 'lucide-react';

// Safe check for localhost environment
const checkIsLocal = () =>
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

export default function CustomerUploadPortal({ token: propToken, onBackToPanel, isPreview = false }) {
  // Extract token from prop or URL
  const resolvedToken = React.useMemo(() => {
    if (propToken) return propToken;
    if (typeof window === 'undefined') return '';
    const hash = window.location.hash || '';
    const hashMatch = hash.match(/#\/upload\/([a-zA-Z0-9_-]+)/);
    if (hashMatch && hashMatch[1]) return hashMatch[1];
    const pathMatch = window.location.pathname.match(/\/upload\/([a-zA-Z0-9_-]+)/);
    if (pathMatch && pathMatch[1]) return pathMatch[1];
    const params = new URLSearchParams(window.location.search);
    return params.get('token') || params.get('uploadToken') || '';
  }, [propToken]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [requestData, setRequestData] = useState(null);
  const [selectedFiles, setSelectedFiles] = useState({});
  const [passwords, setPasswords] = useState({});
  const [showPassword, setShowPassword] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [uploadedNames, setUploadedNames] = useState([]);

  // Check if running on localhost development environment
  const isLocal = checkIsLocal();
  const requestedDocs = requestData?.requestedDocuments || requestData?.documents || [];

  // Fetch document request details
  useEffect(() => {
    let isMounted = true;

    async function fetchRequest() {
      if (!resolvedToken) {
        setError('No upload verification token provided in URL.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      // Candidate API endpoints to try (configured API_BASE_URL first, then production Render, then relative)
      const apiRoot = (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '').replace(/\/+$/, '').replace(/\/api$/i, '');
      const candidates = Array.from(new Set([
        apiRoot ? `${apiRoot}/api/leads/public-upload/${resolvedToken}` : '',
        !isLocal ? `https://instant-mudra-2.onrender.com/api/leads/public-upload/${resolvedToken}` : '',
        `/api/leads/public-upload/${resolvedToken}`,
        isLocal ? `http://localhost:5002/api/leads/public-upload/${resolvedToken}` : '',
      ].filter(Boolean)));

      let lastError = null;
      let loadedData = null;

      for (const endpoint of candidates) {
        try {
          const res = await fetch(endpoint, {
            method: 'GET',
            headers: { Accept: 'application/json' },
          });
          const json = await res.json();
          if (res.ok && json.success && json.data) {
            loadedData = json.data;
            break;
          } else if (json.message) {
            lastError = json.message;
            if (res.status === 404 || res.status === 410) {
              // Valid response from server indicating invalid/expired
              lastError = json.message;
            }
          }
        } catch (fetchErr) {
          lastError = fetchErr.message;
        }
      }

      if (!isMounted) return;

      if (loadedData) {
        setRequestData(loadedData);
      } else {
        setError(lastError || 'Invalid or expired document upload link');
      }
      setLoading(false);
    }

    fetchRequest();

    return () => {
      isMounted = false;
    };
  }, [resolvedToken]);

  // File selection
  const handleFileChange = (docId, file) => {
    setSelectedFiles((prev) => {
      const updated = { ...prev };
      if (!file) {
        delete updated[String(docId)];
      } else {
        updated[String(docId)] = file;
      }
      return updated;
    });
  };

  const handlePasswordChange = (docId, val) => {
    setPasswords((prev) => ({
      ...prev,
      [String(docId)]: val,
    }));
  };

  const togglePasswordVisibility = (docId) => {
    setShowPassword((prev) => ({
      ...prev,
      [String(docId)]: !prev[String(docId)],
    }));
  };

  // Submit uploads
  const handleSubmit = async (e) => {
    e.preventDefault();
    const fileEntries = Object.entries(selectedFiles);
    if (fileEntries.length === 0) {
      alert('Please select at least one document file to upload.');
      return;
    }

    try {
      setSubmitting(true);
      const formData = new FormData();
      fileEntries.forEach(([docId, file]) => {
        formData.append(`doc_${docId}`, file);
        const matchDoc = requestedDocs.find((d) => String(d.id) === String(docId));
        if (matchDoc) {
          formData.append(`name_${docId}`, matchDoc.document_name || matchDoc.name || '');
        }
      });
      formData.append('passwords', JSON.stringify(passwords));

      // Try uploading to configured API endpoint, production Render, or relative endpoint
      const uploadApiRoot = (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '').replace(/\/+$/, '').replace(/\/api$/i, '');
      const uploadCandidates = Array.from(new Set([
        uploadApiRoot ? `${uploadApiRoot}/api/leads/public-upload/${resolvedToken}` : '',
        !isLocal ? `https://instant-mudra-2.onrender.com/api/leads/public-upload/${resolvedToken}` : '',
        `/api/leads/public-upload/${resolvedToken}`,
        isLocal ? `http://localhost:5002/api/leads/public-upload/${resolvedToken}` : '',
      ].filter(Boolean)));

      let uploadSuccess = false;
      let uploadResData = null;
      let uploadErr = null;

      for (const endpoint of uploadCandidates) {
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            body: formData,
          });
          const json = await res.json();
          if (res.ok && json.success) {
            uploadSuccess = true;
            uploadResData = json;
            break;
          } else {
            uploadErr = json.message || 'Upload failed';
          }
        } catch (err) {
          uploadErr = err.message;
        }
      }

      if (uploadSuccess) {
        setSubmitted(true);
        setUploadedNames(
          uploadResData?.data?.uploadedDocuments || fileEntries.map(([, f]) => f.name)
        );
      } else {
        alert(uploadErr || 'Failed to upload documents. Please try again.');
      }
    } catch (err) {
      alert(err.message || 'Failed to upload documents. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── 1. Loading State ──
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F0FDFA] flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-3xl border border-[#CCFBF1] p-8 max-w-md w-full text-center shadow-lg space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center mx-auto shadow-inner">
            <Loader2 className="w-7 h-7 text-[#0D9488] animate-spin" />
          </div>
          <div className="space-y-1">
            <h2 className="text-[17px] font-black text-[#042F2E]">
              Friendly Salary Verification Portal
            </h2>
            <p className="text-[12px] text-slate-500 font-medium">
              Validating secure document upload link...
            </p>
          </div>
          <div className="w-40 h-1.5 bg-teal-50 rounded-full overflow-hidden mx-auto">
            <div className="h-full bg-gradient-to-r from-[#0D9488] via-[#0F766E] to-[#059669] rounded-full animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  // ── 2. Error / Expired State ──
  if (error || !requestData) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-3xl border border-[#FECACA] p-8 max-w-md w-full text-center shadow-lg space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 font-black text-2xl flex items-center justify-center mx-auto">
            <AlertTriangle className="w-8 h-8 text-rose-600" />
          </div>
          <div className="space-y-1">
            <h2 className="text-[18px] font-black text-slate-900">
              Link Inactive or Expired
            </h2>
            <p className="text-[12px] text-slate-600 font-medium">
              {error || 'This document upload link is either expired, already completed, or invalid.'}
            </p>
          </div>
          <p className="text-[11px] text-slate-400">
            Please reach out to your Friendly Salary loan executive to generate a fresh verification link.
          </p>
          {isPreview && onBackToPanel ? (
            <button
              onClick={onBackToPanel}
              className="mt-2 px-4 py-2 rounded-xl text-[12px] font-bold text-slate-700 bg-[#FAF7F2] border border-[#DECFC0] hover:bg-white cursor-pointer transition-all"
            >
              Close Preview & Return to Panel
            </button>
          ) : (
            <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
              Need assistance? Please contact your Friendly Salary loan manager or support team at support@friendlysalary.com.
            </div>
          )}
        </div>
      </div>
    );
  }

  const { lead = {} } = requestData || {};
  const requestedDocuments = requestedDocs;
  const pendingDocs = requestedDocuments.filter((d) => d.status === 'PENDING');

  // ── 3. Submission Complete State ──
  if (submitted) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center p-4">
        <div className="bg-white rounded-3xl border border-[#A7F3D0] p-8 sm:p-10 max-w-md w-full text-center shadow-xl space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-[#059669] flex items-center justify-center mx-auto shadow-inner">
            <CheckCircle2 className="w-10 h-10 text-[#059669]" />
          </div>
          <div className="space-y-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-[#059669] bg-[#ECFDF5] px-2.5 py-0.5 rounded-full border border-[#A7F3D0]">
              Submission Complete
            </span>
            <h2 className="text-[20px] font-black text-slate-900 pt-1">
              Documents Received!
            </h2>
            <p className="text-[12px] text-slate-600 font-medium leading-relaxed">
              Thank you, <strong>{lead.name || 'Customer'}</strong>. Your verification documents have been securely uploaded to our server and attached to Loan Application{' '}
              <strong>{lead.leadId || `LEAD-${lead.id}`}</strong>.
            </p>
          </div>

          {uploadedNames.length > 0 && (
            <div className="p-3.5 bg-[#FAF7F2] rounded-2xl border border-[#EBE4D8] text-left space-y-2 text-[12px]">
              <span className="text-[11px] font-bold text-slate-500 uppercase">
                Uploaded Files:
              </span>
              <ul className="space-y-1 text-slate-800 font-bold">
                {uploadedNames.map((name, idx) => (
                  <li className="flex items-center gap-2" key={idx}>
                    <span className="text-emerald-600">✓</span>
                    <span>{name}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-[11px] text-slate-500 font-medium">
            Our Verification & Underwriting team will review your file shortly. You may safely close this window.
          </p>

          {isPreview && onBackToPanel ? (
            <button
              onClick={onBackToPanel}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-[12px] font-bold hover:bg-black transition-all cursor-pointer"
            >
              Close Preview & Return to Credit Workspace
            </button>
          ) : (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  window.close();
                  setTimeout(() => {
                    alert('Submission complete! You may now safely close this browser tab.');
                  }, 150);
                }}
                className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-[12px] font-bold hover:bg-slate-800 transition-all cursor-pointer shadow-xs flex items-center justify-center gap-2"
              >
                <X className="w-4 h-4" />
                <span>Close Window</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── 4. Main Upload Form ──
  const selectedCount = Object.keys(selectedFiles).length;

  return (
    <div className="min-h-screen bg-[#F0FDFA] py-8 px-4 sm:px-6 lg:px-8 selection:bg-[#0D9488]/20 selection:text-[#0D9488]">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Header Card */}
        <div className="bg-white rounded-3xl border border-[#CCFBF1] p-6 sm:p-7 shadow-xs space-y-4">
          {isPreview && (
            <div className="p-2.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-[11px] font-bold flex items-center justify-between">
              <span>👁️ Officer Live Preview Mode (This is exactly what the customer sees)</span>
              {onBackToPanel && (
                <button
                  onClick={onBackToPanel}
                  className="px-2 py-0.5 rounded bg-white text-slate-800 border border-teal-300 hover:bg-teal-50 cursor-pointer"
                >
                  Close Preview
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white font-black text-xl flex items-center justify-center shadow-md shadow-teal-900/20 flex-none">
                FS
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-[17px] font-black text-[#042F2E]">
                    Friendly Salary Verification Portal
                  </h1>
                  <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0] flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-[#059669]" />
                    <span>256-Bit SSL</span>
                  </span>
                </div>
                <p className="text-[12px] text-slate-500 font-medium mt-0.5">
                  Official Friendly Salary Loan Verification & Document Upload Portal
                </p>
              </div>
            </div>

            <div className="text-right">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                APPLICATION REF
              </span>
              <span className="text-[13px] font-black font-mono text-[#042F2E]">
                {lead.leadId || `LEAD-${lead.id}`}
              </span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#F0FDFA] border border-[#99F6E4] flex items-center justify-between gap-4">
            <div>
              <span className="text-[10px] uppercase font-extrabold text-[#0F766E] block tracking-wider">
                APPLICANT
              </span>
              <span className="text-[15px] font-black text-[#042F2E]">
                {lead.name || 'Customer'}
              </span>
            </div>
            <div className="text-right">
              <span className="text-[10px] uppercase font-extrabold text-[#0F766E] block tracking-wider">
                DOCUMENTS NEEDED
              </span>
              <span className="text-[15px] font-black text-[#0D9488] font-mono">
                {pendingDocs.length} Pending
              </span>
            </div>
          </div>
        </div>

        {/* Upload Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-xs space-y-6">
            <div>
              <h2 className="text-[15px] font-black text-slate-900">
                Requested Documents Checklist ({requestedDocuments.length})
              </h2>
              <p className="text-[12px] text-slate-500 font-medium mt-0.5">
                Please upload clear copies (PDF, JPG, PNG, WEBP). If your file is password-protected (such as a bank e-statement or payslip), enter the password below.
              </p>
            </div>

            <div className="space-y-4">
              {requestedDocuments.map((doc, idx) => {
                const docId = String(doc.id);
                const isSelected = Boolean(selectedFiles[docId]);
                const isUploaded = doc.status === 'UPLOADED';

                return (
                  <div
                    key={doc.id || idx}
                    className={`p-4 rounded-2xl border transition-all ${
                      isUploaded
                        ? 'bg-slate-50 border-slate-200 opacity-80'
                        : isSelected
                        ? 'bg-emerald-50/60 border-emerald-300 ring-1 ring-emerald-300'
                        : 'bg-[#FAF7F2] border-[#EBE4D8] hover:border-[#DECFC0]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-7 h-7 rounded-xl flex items-center justify-center font-black text-[12px] flex-none ${
                            isUploaded
                              ? 'bg-emerald-100 text-emerald-700'
                              : isSelected
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white text-slate-700 border border-[#DECFC0]'
                          }`}
                        >
                          {isUploaded ? '✓' : idx + 1}
                        </div>
                        <div>
                          <h3 className="text-[14px] font-black text-slate-900">
                            {doc.document_name}
                          </h3>
                          <span className="text-[10px] font-semibold text-slate-500">
                            {isUploaded
                              ? 'Uploaded on server ✓'
                              : isSelected
                              ? 'File selected ✓'
                              : 'Upload required'}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border self-start sm:self-auto ${
                          isUploaded
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : isSelected
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {isUploaded
                          ? 'Already Submitted'
                          : isSelected
                          ? 'Ready to Upload'
                          : 'Pending'}
                      </span>
                    </div>

                    {!isUploaded && (
                      <div className="space-y-3 pt-2 border-t border-slate-200/60">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                          <label className="px-3.5 py-2 rounded-xl bg-white border border-[#DECFC0] hover:bg-[#FAF7F2] text-slate-800 text-[12px] font-extrabold cursor-pointer transition-all shadow-2xs inline-flex items-center gap-2 flex-none">
                            <UploadCloud className="w-4 h-4 text-[#0D9488]" />
                            <span>
                              {isSelected ? 'Change File' : 'Choose Document File'}
                            </span>
                            <input
                              type="file"
                              accept=".pdf,.jpg,.jpeg,.png,.webp"
                              onChange={(e) =>
                                handleFileChange(docId, e.target.files?.[0] || null)
                              }
                              className="hidden"
                            />
                          </label>

                          {isSelected ? (
                            <div className="flex items-center gap-2 text-[12px] text-slate-700 font-bold overflow-hidden">
                              <span className="truncate max-w-xs">
                                {selectedFiles[docId].name}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400 flex-none">
                                ({(selectedFiles[docId].size / 1024 / 1024).toFixed(2)} MB)
                              </span>
                              <button
                                type="button"
                                onClick={() => handleFileChange(docId, null)}
                                className="text-rose-500 hover:text-rose-700 text-[11px] font-bold cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-medium text-slate-400">
                              PDF, JPG, PNG or WEBP (Max 25MB)
                            </span>
                          )}
                        </div>

                        {/* Optional PDF password input */}
                        <div className="pt-2">
                          <div className="flex items-center gap-1.5 mb-1">
                            <Lock className="w-3 h-3 text-slate-400" />
                            <span className="text-[11px] font-bold text-slate-600">
                              PDF Password (if file is password locked):
                            </span>
                          </div>
                          <div className="relative max-w-xs">
                            <input
                              type={showPassword[docId] ? 'text' : 'password'}
                              value={passwords[docId] || ''}
                              onChange={(e) => handlePasswordChange(docId, e.target.value)}
                              placeholder="e.g. 7530980 or DDMMYYYY"
                              className="w-full px-3 py-1.5 text-[12px] rounded-xl border border-[#DECFC0] bg-white text-slate-900 placeholder:text-slate-300 focus:outline-hidden focus:border-[#0F766E]"
                            />
                            <button
                              type="button"
                              onClick={() => togglePasswordVisibility(docId)}
                              className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              {showPassword[docId] ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-[#EBE4D8] flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-[12px] font-semibold text-slate-500">
                Selected: <strong className="text-slate-900">{selectedCount}</strong> of{' '}
                {pendingDocs.length} files
              </span>

              <button
                type="submit"
                disabled={submitting || selectedCount === 0}
                className="w-full sm:w-auto px-7 py-3 rounded-2xl bg-gradient-to-r from-[#0D9488] via-[#0F766E] to-[#042F2E] hover:opacity-95 active:scale-95 disabled:opacity-50 text-white font-black text-[13px] shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Uploading Documents to Server...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-4 h-4" />
                    <span>Submit & Upload Documents</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
