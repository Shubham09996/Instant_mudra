import React, { useState, useEffect } from 'react';
import {
  Plus,
  Eye,
  Download,
  Lock,
  Copy,
  Check,
  X,
  FileText,
  Upload,
  CheckCircle,
  XCircle,
  Loader2,
  ExternalLink,
  Video
} from 'lucide-react';
import { fetchLeadDocuments, verifyLeadDocument, uploadLeadDocument, resolveBackendUrl, resolveDocumentUrl } from '../services/api';
import { toast } from './Toast';
import { isLeadReadOnly } from '../utils/leadLock';
import { useLeads } from '../context/LeadsContext';

const INVALID_PASS_VALUES = new Set([
  'null',
  'undefined',
  'none',
  'na',
  'n/a',
  '-',
  'no',
  'nil',
  'blank',
  'empty',
  'no password',
  'no_password',
  'no-password',
  'nopassword',
  'without password',
  'without_password',
  'not protected',
  'not_protected',
  'unprotected',
  'not applicable',
  'not_applicable'
]);

function normalizePasswordValue(val) {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  if (!s) return null;
  const normalized = s.toLowerCase().replace(/[\s_-]+/g, ' ').trim();
  if (INVALID_PASS_VALUES.has(s.toLowerCase()) || INVALID_PASS_VALUES.has(normalized)) {
    return null;
  }
  return s;
}

function extractDocPassword(doc) {
  if (!doc || typeof doc !== 'object') return null;
  let parsedMeta = {};
  if (doc.metadata && typeof doc.metadata === 'string') {
    try { parsedMeta = JSON.parse(doc.metadata); } catch {}
  } else if (doc.metadata && typeof doc.metadata === 'object') {
    parsedMeta = doc.metadata;
  }
  const direct =
    doc.password ??
    doc.filePassword ??
    doc.file_password ??
    doc.docPassword ??
    doc.statementPassword ??
    parsedMeta?.filePassword ??
    parsedMeta?.file_password ??
    parsedMeta?.password ??
    parsedMeta?.docPassword ??
    parsedMeta?.statementPassword ??
    null;
  const cleanDirect = normalizePasswordValue(direct);
  if (cleanDirect) {
    return cleanDirect;
  }
  const nameCandidates = [doc.name, doc.fullName, doc.displayName, doc.path, doc.url]
    .filter(Boolean)
    .map((v) => String(v));
  for (const cand of nameCandidates) {
    const m = cand.match(/_pass_([a-zA-Z0-9@#$!._-]+?)(?:_(?:\d+|reloan)|\.[a-z0-9]+(?:[?#]|$)|$)/i);
    const cleanedMatch = normalizePasswordValue(m?.[1]);
    if (cleanedMatch) {
      return cleanedMatch;
    }
  }
  return null;
}

export const initialDocuments = [];

export default function DocumentsView({ userId, leadData, isReadOnly: isReadOnlyProp }) {
  const { currentUser } = useLeads();
  const activeOfficerName = currentUser?.name || leadData?.sanction_officer_name || 'Sanction Officer';
  const isReadOnly = Boolean(isReadOnlyProp || isLeadReadOnly(leadData));
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [actionInProgress, setActionInProgress] = useState(false);
  const [uploadDocType, setUploadDocType] = useState('LAST 6 MONTHS BANK STATEMENT');
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadPassword, setUploadPassword] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docsReloadKey, setDocsReloadKey] = useState(0);

  const rawDocCycle = String(leadData?.reloan_cycle || '').trim().toUpperCase();
  const hasDocPositiveCycle = rawDocCycle !== '' && rawDocCycle !== '0' && rawDocCycle !== 'R0' && rawDocCycle !== 'FRESH';
  const isReloanLead = Boolean(
    leadData?.is_reloan === 1 ||
    leadData?.is_reloan === true ||
    leadData?.isReloan === true ||
    hasDocPositiveCycle ||
    (leadData?.loan_purpose && String(leadData.loan_purpose).toLowerCase().includes('reloan')) ||
    (leadData?.purpose && String(leadData.purpose).toLowerCase().includes('reloan'))
  );

  const resolveActiveCycle = () => {
    const raw = leadData?.reloan_cycle ?? leadData?.reloanCycle;
    if (raw !== null && raw !== undefined && String(raw).trim() !== '' && String(raw).trim() !== '0') {
      const s = String(raw).trim().toUpperCase();
      const res = s.startsWith('R') ? s : `R${s}`;
      if (res !== 'R0') return res;
    }
    return 'R1';
  };
  const activeReloanCycle = resolveActiveCycle();

  const activeUserId = leadData?.lead_number || leadData?.leadId || userId || leadData?.userId || leadData?.user_id || leadData?.id;

  useEffect(() => {
    let isMounted = true;
    async function loadDocs() {
      if (!activeUserId) {
        if (isMounted) setDocuments([]);
        return;
      }
      setLoading(true);
      setDocuments([]);
      try {
        const fetchedDocs = await fetchLeadDocuments(activeUserId);
        const leadFallbackDocs = Array.isArray(leadData?.documents) ? leadData.documents : [];
        const rawDocs = Array.isArray(fetchedDocs) && fetchedDocs.length > 0 ? fetchedDocs : leadFallbackDocs;
        if (isMounted && Array.isArray(rawDocs) && rawDocs.length > 0) {
          const mapped = rawDocs.map((doc, idx) => {
            const hasReloanMarker = Boolean(
              String(doc.name || '').toLowerCase().includes('reloan') ||
              String(doc.fullName || '').toLowerCase().includes('reloan') ||
              String(doc.displayName || '').toLowerCase().includes('reloan') ||
              String(doc.type || doc.document_type || '').toLowerCase().includes('reloan') ||
              String(doc.uploadedBy || '').toLowerCase().includes('reloan') ||
              String(doc.details || '').toLowerCase().includes('reloan') ||
              String(doc.path || '').toLowerCase().includes('reloan')
            );

            const isDocReloan = Boolean(
              hasReloanMarker ||
              doc.isReloanDoc ||
              (doc.cycle && String(doc.cycle).toUpperCase().startsWith('R') && doc.cycle !== 'R0') ||
              String(doc.name || '').toUpperCase().startsWith('R1') ||
              String(doc.name || '').toUpperCase().startsWith('R2') ||
              String(doc.name || '').toUpperCase().startsWith(activeReloanCycle) ||
              (isReloanLead && doc.cycle !== 'Fresh Loan' && (doc.isReloanDoc || String(doc.displayName || '').startsWith('R')))
            );
            const cycleTag = isDocReloan
              ? (doc.cycle && String(doc.cycle).toUpperCase().startsWith('R') && doc.cycle !== 'R0' ? doc.cycle : activeReloanCycle)
              : 'Fresh Loan';
            const cleanName = String(doc.name || 'document.pdf');
            const isSanctionDoc = Boolean(
              (doc.type || doc.document_type || '').toUpperCase().includes('SANCTION') ||
              cleanName.toLowerCase().includes('sanction')
            );
            const targetLeadRef = leadData?.lead_number || leadData?.leadId || activeUserId;
            const isSanctionAccepted = isSanctionDoc && Boolean(
              cleanName.includes('accepted') ||
              leadData?.sanction_status === 'ACCEPTED' ||
              leadData?.sanctionStatus === 'ACCEPTED' ||
              leadData?.status === 'SANCTION_ACCEPTED' ||
              leadData?.credit_status === 'SANCTION_ACCEPTED'
            );
            const resolvedDocStatus = isSanctionAccepted
              ? 'VERIFIED'
              : (doc.panelVerificationStatus || doc.panel_verification_status || doc.status || doc.verification_status || 'Pending');
            const resolvedDocPath = isSanctionDoc
              ? `/api/sanction-letter/view/${encodeURIComponent(targetLeadRef)}`
              : (doc.path || `/customer_documents/${cleanName}`);

            const rawDocTypeUpper = String(doc.type || doc.document_type || '').toUpperCase();
            const rawUploaderLower = String(doc.uploadedBy || '').toLowerCase();
            const fallbackSelfieLabel = (
              rawDocTypeUpper.includes('AADHAAR_PHOTO') ||
              rawDocTypeUpper.includes('AADHAR_PHOTO') ||
              rawDocTypeUpper.includes('AADHAAR_SELFIE') ||
              (rawUploaderLower === 'uidai' && (rawDocTypeUpper.includes('PHOTO') || rawDocTypeUpper.includes('SELFIE')))
            )
              ? 'Aadhaar Selfie'
              : (rawDocTypeUpper.includes('SELFIE') ? 'Customer Live Selfie' : null);

            const resolvedDisplayTitle = (doc.displayName && doc.displayName !== 'Customer Photo / Selfie')
              ? doc.displayName
              : (fallbackSelfieLabel || cleanName);

            const formattedDisplayName = isDocReloan && !String(resolvedDisplayTitle).toUpperCase().startsWith(cycleTag)
              ? `${cycleTag} - ${resolvedDisplayTitle}`
              : resolvedDisplayTitle;

            const fallbackMatch = !extractDocPassword(doc)
              ? leadFallbackDocs.find((ld) => (ld?.id && doc?.id && String(ld.id) === String(doc.id)) || (ld?.name && doc?.name && String(ld.name) === String(doc.name)))
              : null;
            const resolvedPassword = extractDocPassword(doc) || extractDocPassword(fallbackMatch);

            return {
              id: doc.id ? String(doc.id).replace('document-', 'document - ') : `document - ${doc.docId || idx}`,
              name: doc.name || 'document.pdf',
              fullName: doc.name || 'document.pdf',
              displayName: formattedDisplayName,
              cycle: cycleTag,
              isReloanDoc: isDocReloan,
              isSanction: isSanctionDoc,
              isAccepted: isSanctionAccepted,
              type: (doc.type || doc.document_type || 'DOCUMENT').toUpperCase(),
              password: resolvedPassword,
              isEncrypted: Boolean(doc.isEncrypted || doc.isPasswordProtected || resolvedPassword),
              uploadedBy: doc.uploadedBy || 'Customer',
              uploadedOn: doc.uploadedAt || doc.uploadedOn || (doc.created_at ? new Date(doc.created_at).toLocaleDateString('en-GB').replace(/\//g, '-') : '-'),
              fieldVerifier: (doc.fieldVerifier && doc.fieldVerifier !== 'Sanction Team' && doc.fieldVerifier !== 'Sanction Head')
                ? doc.fieldVerifier
                : (leadData?.sanction_officer_name || leadData?.officers?.sanction || activeOfficerName),
              actionBy: (doc.actionBy && doc.actionBy !== 'Sanction Team' && doc.actionBy !== 'Sanction Head' && doc.actionBy !== 'Pending panel approval')
                ? doc.actionBy
                : ((doc.panelVerifiedBy && doc.panelVerifiedBy !== 'Sanction Team' && doc.panelVerifiedBy !== 'Sanction Head' && doc.panelVerifiedBy !== 'Pending panel approval')
                  ? doc.panelVerifiedBy
                  : (leadData?.sanction_officer_name || leadData?.officers?.sanction || 'Pending action')),
              status: resolvedDocStatus,
              path: resolvedDocPath
            };
          });
          setDocuments(mapped);
        }
      } catch (err) {
        console.error('[DocumentsView] Error loading docs:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadDocs();
    return () => { isMounted = false; };
  }, [activeUserId, leadData, activeReloanCycle, isReloanLead, docsReloadKey]);

  const handleUploadNewDocument = async () => {
    if (isReadOnly || uploadingDoc) return;
    if (!uploadFile) {
      toast.error('Please select a file to upload.');
      return;
    }
    if (!activeUserId) {
      toast.error('Lead identifier is missing.');
      return;
    }
    setUploadingDoc(true);
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      formData.append('docType', uploadDocType);
      formData.append('type', uploadDocType);
      if (uploadPassword.trim()) {
        formData.append('password', uploadPassword.trim());
        formData.append('filePassword', uploadPassword.trim());
      }
      const res = await uploadLeadDocument(activeUserId, formData);
      if (!res?.success || res?.data?.status === 'error') {
        throw new Error(res?.error || res?.data?.message || 'Failed to upload document');
      }
      toast.success('Document uploaded successfully!');
      setIsUploadOpen(false);
      setUploadFile(null);
      setUploadPassword('');
      setDocsReloadKey((k) => k + 1);
    } catch (err) {
      toast.error(err.message || 'Failed to upload document');
    } finally {
      setUploadingDoc(false);
    }
  };

  const isFreshCycleView = Boolean(leadData?.is_cycle_r0_view);
  const isReloanCycleActive = Boolean(isReloanLead && !isFreshCycleView);

  const cycleFilteredDocuments = documents.filter(d => {
    if (isFreshCycleView) {
      // When Fresh Loan is selected, show only Fresh Loan documents
      return !d.isReloanDoc && (!d.cycle || !String(d.cycle).toUpperCase().startsWith('R') || d.cycle === 'Fresh Loan');
    }
    if (isReloanCycleActive) {
      // When Reloan cycle is selected, show only reloan documents
      return d.isReloanDoc || (d.cycle && String(d.cycle).toUpperCase().startsWith('R') && d.cycle !== 'R0');
    }
    return true;
  });
  const filteredDocuments = (isReloanCycleActive && cycleFilteredDocuments.length === 0)
    ? documents
    : cycleFilteredDocuments;

  const handleCopyPassword = (id, pass) => {
    navigator.clipboard?.writeText(pass);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">
            Uploaded documents
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Track uploaded files, verification ownership, and document timeline for the case. Rejecting a document marks only that file as rejected.
          </p>
          <p className="text-xs font-semibold text-[#0d9488] mt-1">
            Current Panel Officer: {activeOfficerName}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-shrink-0">
          <div className="rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1 text-xs font-extrabold text-slate-700">
            {filteredDocuments.length} records
          </div>

          {!isReadOnly && (
            <button
              type="button"
              onClick={() => setIsUploadOpen(true)}
              style={{
                background: 'linear-gradient(135deg, #0d9488 0%, #047857 100%)'
              }}
              className="px-3.5 py-1.5 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm hover:brightness-110 active:scale-95 transition-all cursor-pointer"
            >
              <Plus size={14} />
              <span>Upload Document</span>
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead
              style={{ backgroundColor: '#064e3b' }}
              className="text-white font-black text-[10px] uppercase tracking-wider"
            >
              <tr>
                <th className="px-3.5 py-3">DOC DETAILS</th>
                <th className="px-3.5 py-3">TYPE</th>
                <th className="px-3.5 py-3">PASSWORD</th>
                <th className="px-3.5 py-3">UPLOADED BY</th>
                <th className="px-3.5 py-3">FIELD VERIFIER</th>
                <th className="px-3.5 py-3">ACTION BY</th>
                <th className="px-3.5 py-3 text-center">STATUS</th>
                <th className="px-3.5 py-3 text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDocuments.map((doc, idx) => (
                <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                  {/* Doc Details */}
                  <td className="px-3.5 py-2.5">
                    <div className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5 truncate max-w-[240px]" title={doc.fullName}>
                      {doc.cycle && (
                        <span className={`text-[9px] font-black px-1.5 py-0.2 rounded uppercase border shrink-0 ${doc.cycle.startsWith('R')
                          ? 'bg-amber-100 text-amber-800 border-amber-300'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}>
                          {doc.cycle}
                        </span>
                      )}
                      <span className="truncate">{doc.displayName || doc.name}</span>
                    </div>
                    <div className="font-mono text-[10px] font-bold text-[#0d9488]">
                      {doc.id}
                    </div>
                  </td>

                  {/* Type */}
                  <td className="px-3.5 py-2.5">
                    <span className="bg-slate-50 border border-slate-300 text-slate-800 text-[9.5px] font-bold px-2 py-0.5 rounded uppercase">
                      {doc.type}
                    </span>
                  </td>

                  {/* Password */}
                  <td className="px-3.5 py-2.5 font-mono">
                    {doc.password ? (
                      <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 text-amber-900 px-2 py-0.5 rounded-md text-[11px] font-bold">
                        <Lock size={11} className="text-amber-600 flex-shrink-0" />
                        <span>{doc.password}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyPassword(doc.id, doc.password)}
                          className="text-slate-400 hover:text-amber-800 transition-colors p-0.5 rounded cursor-pointer"
                          title="Copy Password"
                        >
                          {copiedId === doc.id ? (
                            <Check size={11} className="text-emerald-600" />
                          ) : (
                            <Copy size={11} />
                          )}
                        </button>
                      </div>
                    ) : (
                      <span className="text-slate-400 text-xs">—</span>
                    )}
                  </td>

                  {/* Uploaded By */}
                  <td className="px-3.5 py-2.5">
                    <div className="font-bold text-slate-800">{doc.uploadedBy}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{doc.uploadedOn}</div>
                  </td>

                  {/* Field Verifier */}
                  <td className="px-3.5 py-2.5 font-semibold text-slate-700">
                    {doc.fieldVerifier}
                  </td>

                  {/* Action By */}
                  <td className="px-3.5 py-2.5 text-slate-400 italic text-[11px]">
                    {doc.actionBy}
                  </td>

                  {/* Status */}
                  <td className="px-3.5 py-2.5 text-center">
                    {String(doc.status || '').toUpperCase() === 'VERIFIED' || String(doc.status || '').toUpperCase() === 'APPROVED' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-300 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Verified
                      </span>
                    ) : String(doc.status || '').toUpperCase() === 'REJECTED' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-300 px-2.5 py-0.5 text-[10px] font-bold text-rose-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        Rejected
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-300 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                        Pending
                      </span>
                    )}
                  </td>

                  {/* Action */}
                  <td className="px-3.5 py-2.5 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedDoc(doc)}
                        style={{ backgroundColor: '#0d9488' }}
                        className="inline-flex items-center gap-1 hover:brightness-110 text-white px-2.5 py-1 text-xs font-bold rounded shadow-2xs transition-all cursor-pointer"
                      >
                        <Eye size={12} />
                        <span>View</span>
                      </button>

                      <a
                        href={doc.isSanction ? resolveBackendUrl(`/api/sanction-letter/download/${encodeURIComponent(leadData?.lead_number || leadData?.leadId || activeUserId)}`) : resolveDocumentUrl(doc.path || `/customer_documents/${encodeURIComponent(doc.name)}`)}
                        download={doc.name}
                        target="_blank"
                        rel="noopener"
                        className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer inline-flex items-center justify-center"
                        title="Download Document"
                      >
                        <Download size={12} />
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Document View Preview Modal */}
      {selectedDoc && (() => {
        const docName = String(selectedDoc.fullName || selectedDoc.name || '');
        const docType = String(selectedDoc.type || '').toUpperCase();
        const isPdf = /\.pdf$/i.test(docName);
        const isImage = /\.(jpe?g|png|webp|gif|svg)$/i.test(docName);
        const isVideo = /\.(mp4|webm|mov|mkv|avi|m4v)$/i.test(docName) || docType.includes('VIDEO') || docType.includes('VKYC');
        const isAudio = !isVideo && (/\.(mp3|wav|m4a|ogg|aac)$/i.test(docName) || docType.includes('RECORDING') || docType.includes('CALL'));
        const isSanctionDoc = Boolean(selectedDoc.isSanction || (selectedDoc.type || '').toUpperCase().includes('SANCTION') || String(selectedDoc.name || '').toLowerCase().includes('sanction'));
        const targetLeadRef = leadData?.lead_number || leadData?.leadId || activeUserId;
        const rawDocPath = isSanctionDoc
          ? `/api/sanction-letter/view/${encodeURIComponent(targetLeadRef)}`
          : (selectedDoc.path || `/customer_documents/${encodeURIComponent(selectedDoc.name)}`);
        // Customer document routes require the client key and logged-in token
        // that resolveDocumentUrl adds. resolveBackendUrl alone produced a
        // bare URL, so the image/PDF preview was rejected by protectStaticDocs.
        const baseDocUrl = resolveDocumentUrl(rawDocPath);
        const docUrl = baseDocUrl ? `${baseDocUrl}${baseDocUrl.includes('?') ? '&' : '?'}v=${Date.now()}` : '';
        const downloadUrl = isSanctionDoc
          ? resolveBackendUrl(`/api/sanction-letter/download/${encodeURIComponent(targetLeadRef)}`)
          : (docUrl || baseDocUrl);

        const isDocVerified = Boolean(
          String(selectedDoc.status || '').toUpperCase() === 'VERIFIED' ||
          String(selectedDoc.status || '').toUpperCase() === 'APPROVED' ||
          String(selectedDoc.status || '').toUpperCase() === 'ACCEPTED'
        );
        const isDocRejected = String(selectedDoc.status || '').toUpperCase() === 'REJECTED';

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-2 sm:p-4 backdrop-blur-xs">
            <div className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 bg-slate-50 flex-shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  {isVideo ? (
                    <Video size={18} className="text-teal-600 flex-shrink-0" />
                  ) : (
                    <FileText size={18} className="text-teal-600 flex-shrink-0" />
                  )}
                  <div className="min-w-0">
                    <h4 className="text-sm font-black text-slate-900 truncate max-w-[480px]" title={selectedDoc.fullName}>
                      {selectedDoc.fullName}
                    </h4>
                    <div className="text-[10px] text-slate-400 font-mono">
                      {selectedDoc.type} • {selectedDoc.id} • {selectedDoc.uploadedOn}
                      {(selectedDoc.type === 'SANCTION_LETTER' || String(selectedDoc.name).includes('sanction')) && (
                        <span className="ml-2 px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-800">
                          Digio eSigned
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <a
                    href={docUrl}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-teal-700 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors"
                    title="Open in new window"
                  >
                    <ExternalLink size={12} />
                    <span>Open in Tab</span>
                  </a>
                  <a
                    href={downloadUrl}
                    download={selectedDoc.name}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors"
                    title="Download document"
                  >
                    <Download size={12} />
                    <span>Download</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setSelectedDoc(null)}
                    className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Password Banner if protected */}
              {selectedDoc.password && (
                <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-amber-900 text-xs font-semibold flex items-center justify-between flex-shrink-0">
                  <div className="flex items-center gap-2">
                    <Lock size={14} className="text-amber-600" />
                    <span>File Password:</span>
                    <code className="bg-amber-100 px-2 py-0.5 rounded font-mono font-bold text-amber-950 text-xs tracking-wider">
                      {selectedDoc.password}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyPassword(selectedDoc.id, selectedDoc.password)}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-amber-200/80 hover:bg-amber-300 text-amber-900 text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    {copiedId === selectedDoc.id ? (
                      <>
                        <Check size={12} className="text-emerald-700" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy size={12} />
                        <span>Copy Password</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Real Document Content Area */}
              <div className="flex-1 overflow-auto p-4 bg-slate-100/60 min-h-[440px] max-h-[65vh] flex items-center justify-center">
                {isPdf ? (
                  <iframe
                    src={`${docUrl}#toolbar=1&navpanes=0`}
                    className="w-full h-full min-h-[500px] rounded-xl border border-slate-200 bg-white shadow-inner"
                    title={selectedDoc.fullName}
                  />
                ) : isImage ? (
                  <div className="w-full h-full flex items-center justify-center bg-white rounded-xl border border-slate-200 p-3 shadow-inner">
                    <img
                      src={docUrl}
                      alt={selectedDoc.fullName}
                      className="max-h-[500px] max-w-full object-contain rounded shadow-sm"
                    />
                  </div>
                ) : isVideo ? (
                  <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-slate-950 rounded-xl border border-slate-800 shadow-inner">
                    <video
                      controls
                      autoPlay
                      playsInline
                      src={docUrl}
                      className="max-h-[500px] max-w-full rounded-lg shadow-2xl bg-black"
                    />
                    <div className="text-center mt-3">
                      <div className="font-bold text-slate-200 text-xs">{selectedDoc.fullName}</div>
                      <div className="text-[11px] text-teal-400 mt-0.5">Customer Video KYC Verification Recording</div>
                    </div>
                  </div>
                ) : isAudio ? (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-white rounded-xl border border-slate-200 shadow-inner space-y-4">
                    <div className="w-16 h-16 rounded-full bg-teal-50 flex items-center justify-center text-teal-700">
                      <FileText size={32} />
                    </div>
                    <div className="text-center">
                      <div className="font-bold text-slate-800 text-sm">{selectedDoc.fullName}</div>
                      <div className="text-xs text-slate-500 mt-1">Referral / Voice Verification Call Recording</div>
                    </div>
                    <audio controls preload="metadata" src={docUrl} className="w-full max-w-md" />
                  </div>
                ) : (
                  <iframe
                    src={docUrl}
                    className="w-full h-full min-h-[500px] rounded-xl border border-slate-200 bg-white shadow-inner"
                    title={selectedDoc.fullName}
                  />
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100 bg-slate-50 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedDoc(null)}
                  className="px-4 py-1.5 border border-slate-200 text-slate-700 rounded-lg text-xs font-bold hover:bg-slate-200/70 cursor-pointer transition-colors"
                >
                  Close
                </button>

                {isDocVerified ? (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <CheckCircle size={14} className="text-emerald-600" />
                    <span>Document Verified</span>
                  </div>
                ) : isDocRejected ? (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                    <XCircle size={14} className="text-rose-600" />
                    <span>Document Rejected</span>
                  </div>
                ) : isReadOnly ? (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                    <Lock size={13} className="text-amber-700" />
                    <span>Read-Only (Disbursed)</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={actionInProgress}
                      onClick={async () => {
                        try {
                          setActionInProgress(true);
                          const docRawId = String(selectedDoc.id).replace('document - ', '').trim();
                          await verifyLeadDocument(activeUserId, docRawId, 'REJECTED', 'Rejected in sanction review', 'Sanction Officer');
                          setDocuments(prev => prev.map(d => d.id === selectedDoc.id ? { ...d, status: 'REJECTED' } : d));
                          toast.error(`Document "${selectedDoc.name}" rejected`);
                          setTimeout(() => {
                            setActionInProgress(false);
                            setSelectedDoc(null);
                          }, 500);
                        } catch (err) {
                          setActionInProgress(false);
                          toast.error('Failed to update document status: ' + err.message);
                        }
                      }}
                      className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 transition-all disabled:opacity-50"
                    >
                      {actionInProgress ? <Loader2 size={13} className="animate-spin" /> : <XCircle size={14} />}
                      <span>{actionInProgress ? 'Updating...' : 'Reject'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={actionInProgress}
                      onClick={async () => {
                        try {
                          setActionInProgress(true);
                          const docRawId = String(selectedDoc.id).replace('document - ', '').trim();
                          await verifyLeadDocument(activeUserId, docRawId, 'VERIFIED', 'Verified by Sanction Officer', 'Sanction Officer');
                          setDocuments(prev => prev.map(d => d.id === selectedDoc.id ? { ...d, status: 'VERIFIED' } : d));
                          toast.success(`Document "${selectedDoc.name}" approved successfully!`);
                          setTimeout(() => {
                            setActionInProgress(false);
                            setSelectedDoc(null);
                          }, 500);
                        } catch (err) {
                          setActionInProgress(false);
                          toast.error('Failed to update document status: ' + err.message);
                        }
                      }}
                      className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 transition-all disabled:opacity-50"
                    >
                      {actionInProgress ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle size={14} />}
                      <span>{actionInProgress ? 'Updating...' : 'Approve'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Upload Document Modal */}
      {isUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Upload size={16} className="text-teal-600" />
                Upload New Document
              </h4>
              <button
                type="button"
                onClick={() => setIsUploadOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Document Type
                </label>
                <select
                  value={uploadDocType}
                  onChange={(e) => setUploadDocType(e.target.value)}
                  disabled={uploadingDoc}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-600"
                >
                  <option value="CUSTOMER SELFIE">CUSTOMER LIVE SELFIE</option>
                  <option value="AADHAAR_PHOTO">AADHAAR SELFIE</option>
                  <option value="CANCELLED CHEQUE">CANCELLED CHEQUE</option>
                  <option value="COMPANY ID CARD">COMPANY ID CARD</option>
                  <option value="LATEST MONTH SALARY SLIP">LATEST MONTH SALARY SLIP</option>
                  <option value="LAST 6 MONTHS BANK STATEMENT">LAST 6 MONTHS BANK STATEMENT</option>
                  <option value="UTILITY BILL">UTILITY BILL</option>
                  <option value="AADHAAR_FRONT">AADHAAR_FRONT</option>
                  <option value="AADHAAR_BACK">AADHAAR_BACK</option>
                  <option value="PAN">PAN</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Select File (PDF, PNG, JPG)
                </label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  disabled={uploadingDoc}
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Password (Optional, if file is protected)
                </label>
                <input
                  type="text"
                  value={uploadPassword}
                  onChange={(e) => setUploadPassword(e.target.value)}
                  disabled={uploadingDoc}
                  placeholder="Enter file password if any"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={uploadingDoc}
                onClick={() => setIsUploadOpen(false)}
                className="px-3.5 py-1.5 border border-slate-200 text-slate-600 rounded-lg text-xs font-bold hover:bg-slate-100 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={uploadingDoc}
                onClick={handleUploadNewDocument}
                className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {uploadingDoc && <Loader2 size={13} className="animate-spin" />}
                <span>{uploadingDoc ? 'Uploading...' : 'Upload File'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
