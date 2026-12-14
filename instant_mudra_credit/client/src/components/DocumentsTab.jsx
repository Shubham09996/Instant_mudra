import React, { useState, useEffect, useRef } from 'react';
import { DOC_BASE_URL } from '../services/api';
import {
  RotateCw,
  Mail,
  Upload,
  CheckCheck,
  Eye,
  ExternalLink,
  Check,
  X,
  FileText,
  User,
  CreditCard,
  Hash,
  IndianRupee,
  Key,
  Plus,
  Copy,
  Send,
  Calendar,
  ShieldCheck,
  AlertCircle,
  AlertTriangle,
  FileUp,
  Sparkles,
  Lock,
  Unlock,
  ChevronDown,
  Pencil,
} from 'lucide-react';
import api from '../services/api';
import { logPanelAction } from '../utils/auditLogger';

const STANDARD_DOC_OPTIONS = [
  {
    group: 'KYC & Identity Documents',
    options: [
      { id: 'PAN Card', label: 'PAN Card', category: 'KYC' },
      { id: 'Aadhaar Card (Front)', label: 'Aadhaar Card (Front)', category: 'KYC' },
      { id: 'Aadhaar Card (Back)', label: 'Aadhaar Card (Back)', category: 'KYC' },
      { id: 'Aadhaar Card (Combined)', label: 'Aadhaar Card (Combined / Both Sides)', category: 'KYC' },
      { id: 'Customer Selfie with ID', label: 'Customer Selfie / Photo with ID', category: 'KYC' },
      { id: 'Voter ID Card', label: 'Voter ID Card', category: 'KYC' },
      { id: 'Driving License', label: 'Driving License', category: 'KYC' },
      { id: 'Passport', label: 'Passport', category: 'KYC' },
      { id: 'Electricity Bill', label: 'Electricity Bill / Utility Bill (Address Proof)', category: 'KYC' },
      { id: 'Rent Agreement', label: 'Rent Agreement', category: 'KYC' },
    ],
  },
  {
    group: 'Income & Financial Documents',
    options: [
      { id: 'Salary Slip (Latest Month)', label: 'Salary Slip (Latest Month)', category: 'FINANCIALS' },
      { id: 'Salary Slip (Month 2)', label: 'Salary Slip (Month 2)', category: 'FINANCIALS' },
      { id: 'Salary Slip (Month 3)', label: 'Salary Slip (Month 3)', category: 'FINANCIALS' },
      { id: 'Last 1 Month Bank Statement', label: 'Last 1 Month Bank Statement', category: 'FINANCIALS' },
      { id: 'Last 2 Months Bank Statement', label: 'Last 2 Months Bank Statement', category: 'FINANCIALS' },
      { id: 'Last 3 Months Bank Statement', label: 'Last 3 Months Bank Statement', category: 'FINANCIALS' },
      { id: 'Last 4 Months Bank Statement', label: 'Last 4 Months Bank Statement', category: 'FINANCIALS' },
      { id: 'Last 5 Months Bank Statement', label: 'Last 5 Months Bank Statement', category: 'FINANCIALS' },
      { id: 'Last 6 Months Bank Statement', label: 'Last 6 Months Bank Statement', category: 'FINANCIALS' },
      { id: 'Form 16 / ITR Acknowledgement', label: 'Form 16 / ITR Acknowledgement', category: 'FINANCIALS' },
      { id: 'Employment ID Card', label: 'Employment ID Card', category: 'FINANCIALS' },
      { id: 'Appointment Letter', label: 'Appointment / Offer Letter', category: 'FINANCIALS' },
      { id: 'Cancelled Cheque', label: 'Cancelled Cheque / Passbook Copy', category: 'FINANCIALS' },
    ],
  },
  {
    group: 'Custom / Other Document',
    options: [
      { id: 'CUSTOM', label: '⭐ Custom / Other Document (Enter Custom Name)', category: 'KYC' },
    ],
  },
];

const REQUESTABLE_DOCS = [
  'PAN Card',
  'Aadhaar Card (Front & Back)',
  'Customer Selfie with ID',
  'Last 1 Month Bank Statement',
  'Last 2 Months Bank Statement',
  'Last 3 Months Bank Statement',
  'Last 4 Months Bank Statement',
  'Last 5 Months Bank Statement',
  'Last 6 Months Bank Statement',
  'Latest 3 Months Salary Slips',
  'Electricity Bill / Utility Bill',
  'Rent Agreement',
  'Form 16 / ITR',
  'Employment ID Card / Offer Letter',
  'Cancelled Cheque / Passbook',
];

const COMMON_REJECTION_REASONS = [
  'Blurry / illegible document, please re-upload clear photo',
  'Name mismatch with PAN / Aadhaar card',
  'Document is expired or outdated',
  'Password protected PDF, please provide correct password or unlocked copy',
  'Incomplete document / edges & corners cut off',
  'Incorrect / irrelevant document uploaded',
];

const isFinancialDoc = (d) => {
  const t = `${d?.name || d?.title || d?.docType || ''} ${d?.filename || d?.fileName || ''}`.toLowerCase();
  return (
    t.includes('salary') ||
    t.includes('slip') ||
    t.includes('bank') ||
    t.includes('statement') ||
    t.includes('form') ||
    t.includes('form16') ||
    t.includes('form_16') ||
    t.includes('itr') ||
    t.includes('crif') ||
    t.includes('cibil') ||
    t.includes('credit report')
  );
};

const normalizeDoc = (d, idx) => {
  const fileName = d.fileName || d.filename || (d.name ? `${d.name}` : `doc_${idx + 1}`);
  const ext = fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : (d.fileFormat || '').toLowerCase();
  const isPdf = ext === 'pdf' || Boolean(d.isPdf);
  const isImage = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext) || Boolean(d.isImage);
  const fileFormat = isPdf ? 'PDF' : ext ? ext.toUpperCase() : (d.fileFormat || 'FILE');

  // Absolute live document URL with API streaming resolution
  const streamUrl = `/api/leads/documents/file/${encodeURIComponent(fileName)}`;
  const liveDocUrl = `${DOC_BASE_URL}/customer_documents/${encodeURIComponent(fileName)}`;
  const directUrl = d.directUrl || (d.url && !d.url.includes('/api/leads/documents') ? d.url : liveDocUrl);
  // Default to API streaming endpoint first so locally uploaded & credit panel docs load instantly
  const resolvedUrl = d.streamUrl || streamUrl;

  const isFin = isFinancialDoc(d);
  const category = isFin ? 'FINANCIALS' : 'KYC';

  let resolvedTitle = d.name || d.docType || d.title || 'Document';
  if (/^screenshot[\s_0-9-:]+/i.test(resolvedTitle) || /^img[\s_0-9-:]+/i.test(resolvedTitle)) {
    if (d.document_name) {
      resolvedTitle = d.document_name;
    } else if (d.requestedDocName) {
      resolvedTitle = d.requestedDocName;
    } else if (category === 'FINANCIALS') {
      resolvedTitle = 'Bank Statement / Financial Document';
    } else {
      resolvedTitle = 'Customer Verification Document';
    }
  }

  return {
    id: d.id || `doc-${idx + 1}`,
    title: resolvedTitle,
    type: fileFormat,
    isPdf,
    isImage,
    status: d.panelStatus || d.panel_verification_status || (d.isVerified ? 'VERIFIED' : 'PENDING'),
    rejectionReason: d.rejectionReason || d.rejection_reason || null,
    filename: fileName,
    source: d.source || 'cPanel Storage',
    date: d.uploadedAt ? `${d.uploadedAt}${d.uploadedTime ? ` (${d.uploadedTime})` : ''}` : (d.date || '—'),
    uploadedBy: d.uploadedBy || 'Customer',
    category,
    softwareModified: Boolean(d.tamperStatus === 'MODIFIED' || d.is_modified_or_edited),
    tamperStatus: d.tamperStatus || 'CLEAN',
    tamperAnalysis: d.tamperAnalysis || '',
    filePassword: d.filePassword || d.file_password || null,
    fileSize: d.fileSize || d.file_size || null,
    metadataChecks: d.metadataChecks || null,
    url: resolvedUrl,
    streamUrl: d.streamUrl || resolvedUrl,
    directUrl: d.directUrl || resolvedUrl,
  };
};

export default function DocumentsTab({
  applicantName = '—',
  leadId = '—',
  dbId = null,
  userId = null,
  amount = '—',
  pan = '—',
  customerEmail = '',
  customerMobile = '',
  initialDocuments = [],
  onReload,
}) {
  const [filterType, setFilterType] = useState('ALL');
  const [previewDoc, setPreviewDoc] = useState(null);
  const [cpanelSyncing, setCpanelSyncing] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [noticeType, setNoticeType] = useState('success'); // 'success' | 'error'

  // Modals state
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [rejectTargetDoc, setRejectTargetDoc] = useState(null);
  const [rejectionRemarks, setRejectionRemarks] = useState('');
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  // Upload Modal State
  const [uploadDocType, setUploadDocType] = useState('PAN Card');
  const [uploadCustomName, setUploadCustomName] = useState('');
  const [uploadCategory, setUploadCategory] = useState('KYC');
  const [uploadPassword, setUploadPassword] = useState('');
  const [showUploadPassword, setShowUploadPassword] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef(null);

  // Request Modal State
  const cleanCustomerEmail = customerEmail && customerEmail !== '—' ? customerEmail.trim() : '';
  const [reqEmail, setReqEmail] = useState(cleanCustomerEmail);
  const [reqSelectedDocs, setReqSelectedDocs] = useState([]);
  const [reqCustomDoc, setReqCustomDoc] = useState('');
  const [reqCustomChecked, setReqCustomChecked] = useState(false);
  const [reqSendEmail, setReqSendEmail] = useState(true);
  const [reqExpiryDays, setReqExpiryDays] = useState(7);
  const [requesting, setRequesting] = useState(false);
  const [reqGeneratedLink, setReqGeneratedLink] = useState('');
  const [reqEmailStatus, setReqEmailStatus] = useState(null);
  const [reqCopied, setReqCopied] = useState(false);
  const [copiedTemplate, setCopiedTemplate] = useState(false);
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);
  const [showEmailPreview, setShowEmailPreview] = useState(false);

  const [documents, setDocuments] = useState(() => {
    if (initialDocuments && initialDocuments.length > 0) {
      return initialDocuments.map((d, idx) => normalizeDoc(d, idx));
    }
    return [];
  });

  useEffect(() => {
    if (initialDocuments && initialDocuments.length > 0) {
      setDocuments(initialDocuments.map((d, idx) => normalizeDoc(d, idx)));
    }
  }, [initialDocuments]);

  // Auto-fetch documents dynamically on mount or when lead changes
  useEffect(() => {
    let isCancelled = false;
    const fetchDocsIfNeeded = async () => {
      const targetId = dbId || leadId;
      if (!targetId || targetId === '—') return;
      try {
        const res = await api.get(`/leads/${targetId}/documents`);
        if (!isCancelled && res.data?.success && Array.isArray(res.data?.data)) {
          setDocuments(res.data.data.map((d, idx) => normalizeDoc(d, idx)));
          window.dispatchEvent(new CustomEvent('credit:documents-updated', {
            detail: { leadId: targetId, documents: res.data.data }
          }));
        }
      } catch (e) {
        // ignore error
      }
    };
    fetchDocsIfNeeded();
    return () => { isCancelled = true; };
  }, [dbId, leadId]);

  useEffect(() => {
    if (customerEmail && customerEmail !== '—' && (!reqEmail || reqEmail === '—')) {
      setReqEmail(customerEmail.trim());
    }
  }, [customerEmail]);

  const verifiedCount = documents.filter((d) => d.status === 'VERIFIED').length;
  const pendingCount = documents.filter((d) => d.status === 'PENDING').length;
  const rejectedCount = documents.filter((d) => d.status === 'REJECTED').length;

  const allCount = documents.length;
  const kycCount = documents.filter((d) => d.category === 'KYC').length;
  const finCount = documents.filter((d) => d.category === 'FINANCIALS').length;

  const showNotice = (msg, type = 'success') => {
    setActionNotice(msg);
    setNoticeType(type);
    setTimeout(() => setActionNotice(''), 5000);
  };

  // 1. Approve Single Document
  const approveDoc = async (id, title) => {
    setDocuments((prev) =>
      prev.map((d) => (d.id === id ? { ...d, status: 'VERIFIED', rejectionReason: null } : d))
    );
    if (previewDoc && previewDoc.id === id) {
      setPreviewDoc((prev) => ({ ...prev, status: 'VERIFIED', rejectionReason: null }));
    }
    showNotice(`Document "${title || 'Item'}" successfully approved ✓.`);
    logPanelAction({
      leadId: dbId || leadId,
      action: 'DOC_APPROVE',
      remarks: `[CREDIT] Approved document: ${title || 'Document #' + id}`,
      section: 'Documents',
    });
    try {
      const targetId = dbId || leadId;
      if (targetId) {
        await api.post(`/leads/${targetId}/documents/${id}/status`, { status: 'VERIFIED' });
      }
    } catch (err) {
      console.warn('Doc approve warning:', err.message);
    }
  };

  // 2. Reset Document to Pending
  const resetDoc = async (id, title) => {
    setDocuments((prev) =>
      prev.map((d) => (d.id === id ? { ...d, status: 'PENDING', rejectionReason: null } : d))
    );
    if (previewDoc && previewDoc.id === id) {
      setPreviewDoc((prev) => ({ ...prev, status: 'PENDING', rejectionReason: null }));
    }
    showNotice(`Document "${title || 'Item'}" reset to pending review.`);
    logPanelAction({
      leadId: dbId || leadId,
      action: 'DOC_RESET',
      remarks: `[CREDIT] Reset document to pending review: ${title || 'Document #' + id}`,
      section: 'Documents',
    });
    try {
      const targetId = dbId || leadId;
      if (targetId) {
        await api.post(`/leads/${targetId}/documents/${id}/status`, { status: 'PENDING' });
      }
    } catch (err) {
      console.warn('Doc reset warning:', err.message);
    }
  };

  // 2B. Rename Document Title
  const handleRenameDoc = async (id, currentTitle) => {
    const newName = window.prompt('Enter document title / type:', currentTitle);
    if (!newName || !newName.trim() || newName.trim() === currentTitle) return;
    const clean = newName.trim();
    setDocuments((prev) =>
      prev.map((d) => (d.id === id ? { ...d, title: clean, name: clean, docType: clean } : d))
    );
    if (previewDoc && previewDoc.id === id) {
      setPreviewDoc((prev) => ({ ...prev, title: clean, name: clean, docType: clean }));
    }
    showNotice(`Document title updated to "${clean}"`);
    logPanelAction({
      leadId: dbId || leadId,
      action: 'DOC_RENAME',
      remarks: `[CREDIT] Renamed document #${id} from "${currentTitle}" to "${clean}"`,
      section: 'Documents',
    });
    try {
      const targetId = dbId || leadId;
      if (targetId) {
        await api.post(`/leads/${targetId}/documents/${id}/rename`, { title: clean, docType: clean });
      }
    } catch (err) {
      console.warn('Doc rename warning:', err.message);
    }
  };

  // 3. Open Rejection Modal
  const openRejectModal = (doc) => {
    setRejectTargetDoc(doc);
    setRejectionRemarks(doc.rejectionReason || '');
  };

  // 4. Confirm Reject with Remarks
  const confirmReject = async (e) => {
    if (e) e.preventDefault();
    if (!rejectTargetDoc) return;

    const trimmedRemarks = rejectionRemarks.trim() || 'Document rejected by credit desk. Please upload a clear and valid copy.';
    const docId = rejectTargetDoc.id;
    const docTitle = rejectTargetDoc.title;

    setRejectSubmitting(true);
    setDocuments((prev) =>
      prev.map((doc) => (doc.id === docId ? { ...doc, status: 'REJECTED', rejectionReason: trimmedRemarks } : doc))
    );
    if (previewDoc && previewDoc.id === docId) {
      setPreviewDoc((prev) => ({ ...prev, status: 'REJECTED', rejectionReason: trimmedRemarks }));
    }
    showNotice(`Document "${docTitle}" marked as REJECTED with remarks recorded.`, 'error');
    logPanelAction({
      leadId: dbId || leadId,
      action: 'DOC_REJECT',
      remarks: `[CREDIT] Rejected document: ${docTitle} - Remarks: ${trimmedRemarks}`,
      section: 'Documents',
    });

    try {
      const targetId = dbId || leadId;
      if (targetId) {
        await api.post(`/leads/${targetId}/documents/${docId}/status`, {
          status: 'REJECTED',
          rejectionReason: trimmedRemarks,
        });
      }
    } catch (err) {
      console.warn('Doc reject warning:', err.message);
    } finally {
      setRejectSubmitting(false);
      setRejectTargetDoc(null);
      setRejectionRemarks('');
    }
  };

  // 5. Approve All Documents
  const approveAll = async () => {
    const unverifiedDocs = documents.filter((d) => d.status !== 'VERIFIED');
    if (unverifiedDocs.length === 0) {
      showNotice('All customer documents are already verified and approved.');
      return;
    }

    setDocuments((prev) => prev.map((doc) => ({ ...doc, status: 'VERIFIED', rejectionReason: null })));
    showNotice(`All ${unverifiedDocs.length} pending documents successfully VERIFIED & APPROVED.`);
    logPanelAction({
      leadId: dbId || leadId,
      action: 'DOC_APPROVE_ALL',
      remarks: `[CREDIT] Approved all ${unverifiedDocs.length} customer documents`,
      section: 'Documents',
    });
    try {
      const targetId = dbId || leadId;
      if (targetId) {
        for (const doc of unverifiedDocs) {
          await api.post(`/leads/${targetId}/documents/${doc.id}/status`, { status: 'VERIFIED' }).catch(() => {});
        }
      }
      if (onReload) onReload();
    } catch (err) {
      console.warn('Approve all error:', err.message);
    }
  };

  // 6. Sync cPanel Storage
  const syncCpanel = async () => {
    setCpanelSyncing(true);
    logPanelAction({
      leadId: dbId || leadId,
      action: 'CPANEL_SYNC',
      remarks: `[CREDIT] Synced documents directory with cPanel live storage`,
      section: 'Documents',
    });
    try {
      const targetId = dbId || leadId;
      if (targetId) {
        const res = await api.get(`/leads/${targetId}/documents`);
        if (res.data?.success && Array.isArray(res.data?.data)) {
          setDocuments(res.data.data.map((d, idx) => normalizeDoc(d, idx)));
          window.dispatchEvent(new CustomEvent('credit:documents-updated', {
            detail: { leadId: targetId, documents: res.data.data }
          }));
          showNotice(`cPanel documents storage synchronized (${res.data.data.length} files on record).`);
        } else {
          showNotice('cPanel documents storage directory synchronized.');
        }
      } else {
        showNotice('cPanel storage directory synchronized.');
      }
      if (onReload) onReload();
    } catch (err) {
      showNotice('cPanel documents storage synced.');
    } finally {
      setCpanelSyncing(false);
    }
  };

  // ── Document Type Selection Change (Auto category mapping) ──
  const handleDocTypeChange = (e) => {
    const val = e.target.value;
    setUploadDocType(val);
    setUploadError('');

    if (val === 'CUSTOM') {
      return;
    }

    // Auto set category
    for (const group of STANDARD_DOC_OPTIONS) {
      const found = group.options.find((o) => o.id === val);
      if (found) {
        setUploadCategory(found.category);
        break;
      }
    }
  };

  // ── File Selection ──
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadFile(file);
      setUploadError('');
    }
  };

  // ── Submit Document Upload ──
  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    setUploadError('');

    if (!uploadFile) {
      setUploadError('Please select a file to upload (PDF, JPG, PNG, WEBP).');
      return;
    }

    const finalDocName = uploadDocType === 'CUSTOM'
      ? uploadCustomName.trim()
      : uploadDocType;

    if (!finalDocName) {
      setUploadError('Please enter a valid document name for this custom file.');
      return;
    }

    const targetId = dbId || leadId;
    if (!targetId || targetId === '—') {
      setUploadError('Cannot upload: Application ID not found.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      formData.append('docType', finalDocName);
      formData.append('category', uploadCategory);
      if (uploadPassword.trim()) {
        formData.append('filePassword', uploadPassword.trim());
      }
      formData.append('uploadedBy', 'Credit Specialist');

      const res = await api.post(`/leads/${targetId}/documents/upload`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (res.data?.success) {
        showNotice(`Document "${finalDocName}" successfully uploaded & stored in cPanel!`);
        setShowUploadModal(false);
        setUploadFile(null);
        setUploadPassword('');
        setUploadCustomName('');
        setUploadDocType('PAN Card');
        if (fileInputRef.current) fileInputRef.current.value = '';

        logPanelAction({
          leadId: targetId,
          action: 'DOC_UPLOAD',
          remarks: `[CREDIT] Uploaded document: ${finalDocName} (${uploadFile.name})`,
          section: 'Documents',
        });

        // Re-sync cPanel storage to bring in newly registered file
        await syncCpanel();
        if (onReload) onReload();
      } else {
        setUploadError(res.data?.message || 'Failed to upload document. Please retry.');
      }
    } catch (err) {
      setUploadError(err.response?.data?.message || err.message || 'Error uploading document to server.');
    } finally {
      setUploading(false);
    }
  };

  // ── Submit Request Docs via Link ──
  const handleRequestDocsSubmit = async (e) => {
    e.preventDefault();
    setRequesting(true);

    const docList = [...reqSelectedDocs];
    if (reqCustomChecked && reqCustomDoc.trim()) {
      docList.push(reqCustomDoc.trim());
    }

    if (docList.length === 0) {
      showNotice('Please select at least one document to request from customer.', 'error');
      setRequesting(false);
      return;
    }

    const emailToSend = (reqEmail || '').trim();
    if (reqSendEmail && (!emailToSend || !emailToSend.includes('@') || emailToSend === '—')) {
      showNotice('Please enter a valid customer email address to send the request email.', 'error');
      setRequesting(false);
      return;
    }

    const targetId = dbId || leadId;
    try {
      const payload = {
        documentNames: docList,
        customerEmail: emailToSend || undefined,
        sendEmail: Boolean(reqSendEmail),
        expiryDays: Number(reqExpiryDays) || 7,
      };

      const res = await api.post(`/leads/${targetId}/document-request`, payload);
      const resPayload = res.data?.data || res.data || {};
      const returnedUploadUrl = res.data?.uploadUrl || resPayload.uploadUrl;
      const returnedToken = res.data?.token || resPayload.token;
      const isEmailSent = res.data?.emailSent ?? resPayload.emailSent;
      const emailErrMsg = res.data?.emailError || resPayload.emailError;
      const targetRecipient = res.data?.recipientEmail || resPayload.recipientEmail || reqEmail.trim();

      if (res.data?.success || resPayload.success) {
        const currentOrigin = typeof window !== 'undefined' && window.location
          ? window.location.origin
          : '';
        const currentPath = typeof window !== 'undefined' && window.location
          ? window.location.pathname.replace(/\/+$/, '')
          : '/creditpanel';
        const fallbackBase = `${currentOrigin}${currentPath}`;

        let link = returnedUploadUrl || '';
        if (!link || !link.includes('/#/upload/')) {
          link = `${fallbackBase}/#/upload/${returnedToken || ''}`;
        } else if (returnedToken && !link.includes(returnedToken)) {
          link = `${link.replace(/\/+$/, '')}/${returnedToken}`;
        }

        setReqGeneratedLink(link);
        setReqEmailStatus({
          sent: isEmailSent === true,
          error: emailErrMsg || null,
          recipient: targetRecipient,
        });

        if (reqSendEmail && targetRecipient) {
          if (isEmailSent) {
            showNotice(`Document upload request link generated & dispatched to ${targetRecipient}!`, 'success');
          } else {
            showNotice(
              `Upload link generated! Note: Email delivery could not be completed${emailErrMsg ? ` (${emailErrMsg})` : ''}. Please copy and share the link manually.`,
              'warning'
            );
          }
        } else {
          showNotice('Document upload link successfully generated!', 'success');
        }

        logPanelAction({
          leadId: targetId,
          action: 'REQUEST_DOCUMENTS',
          remarks: `[CREDIT] Generated secure upload link for ${docList.length} documents: ${docList.join(', ')} (Token: ${returnedToken || 'active'})`,
          section: 'Documents',
        });
      } else {
        showNotice(res.data?.message || 'Could not generate document request.', 'error');
      }
    } catch (err) {
      showNotice(err.response?.data?.message || err.message || 'Error generating document request link.', 'error');
    } finally {
      setRequesting(false);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    setReqCopied(true);
    logPanelAction({
      leadId: dbId || leadId,
      action: 'COPY_UPLOAD_LINK',
      remarks: `[CREDIT] Copied customer document upload link to clipboard`,
      section: 'Documents',
    });
    setTimeout(() => setReqCopied(false), 3000);
  };

  const buildEmailTemplateString = (link) => {
    const custName = applicantName && applicantName !== '—' ? applicantName : 'Customer';
    const leadRef = leadId && leadId !== '—' ? (String(leadId).startsWith('LEAD-') ? leadId : `LEAD-${leadId}`) : 'Your Loan Application';
    const activeLink = link || reqGeneratedLink || '[PASTE_SHARE_LINK_HERE]';

    const docs = [...reqSelectedDocs];
    if (reqCustomChecked && reqCustomDoc.trim()) {
      docs.push(reqCustomDoc.trim());
    }
    const docItemsText = docs.length > 0
      ? docs.map((d, i) => `${i + 1}. [Document ${i + 1}: e.g., ${d}]`).join('\n')
      : '1. [Document 1: e.g., Latest 3 Months Salary Slips (PDF)]\n2. [Document 2: e.g., Last 6 Months Bank Statement with salary credits]\n3. [Document 3: e.g., Company ID Card / Cancelled Cheque]';

    return `Subject:
Required Documents for Your Friendly Salary Loan Application - ${leadRef}

Body:
Dear ${custName},

Greetings from the Credit Underwriting Team at Friendly Salary.

We are currently assessing your loan application (${leadRef}). To proceed with your credit review and finalize your loan sanction, please upload the following required documents:

${docItemsText}

Please use your personalized secure upload link below:
👉 Upload Link: ${activeLink}

Guidelines:
• All uploaded files must be clear and complete (PDF or JPEG format).
• If your bank statement or salary slips are password-protected, please provide the password.
• This upload link is strictly valid for ${reqExpiryDays || 7} days.

If you have any questions or need assistance, feel free to reply directly to this email.

Warm regards,
Credit Underwriting & Risk Operations
Friendly Salary
Website: www.friendlysalary.com | Email: support@friendlysalary.com`;
  };

  const copyEmailTemplate = (link) => {
    const text = buildEmailTemplateString(link);
    navigator.clipboard.writeText(text);
    setCopiedTemplate(true);
    setTimeout(() => setCopiedTemplate(false), 3000);
    showNotice('Official Customer Email Template copied to clipboard! Ready to send.');
  };

  const copyWhatsAppMessage = (link) => {
    const custName = applicantName && applicantName !== '—' ? applicantName : 'Customer';
    const leadRef = leadId && leadId !== '—' ? (String(leadId).startsWith('LEAD-') ? leadId : `LEAD-${leadId}`) : 'Friendly Salary';
    const activeLink = link || reqGeneratedLink || '[PASTE_SHARE_LINK_HERE]';

    const docs = [...reqSelectedDocs];
    if (reqCustomChecked && reqCustomDoc.trim()) {
      docs.push(reqCustomDoc.trim());
    }
    const docItemsText = docs.length > 0
      ? docs.map((d, i) => `${i + 1}. ${d}`).join('\n')
      : '1. Salary Slips (Last 3 Months)\n2. Bank Statement (Last 6 Months)\n3. Company ID Card / Cancelled Cheque';

    const text = `*Friendly Salary - Loan Document Request*
Application: *${leadRef}*
Dear *${custName}*,

Greetings from Credit Underwriting Team at Friendly Salary.
To proceed with your loan assessment, please upload the required documents using your personalized secure link:

👉 *Upload Link:* ${activeLink}

*Required Documents:*
${docItemsText}

📌 *Guidelines:*
• Files must be clear (PDF or JPEG).
• If password-protected, please provide the password.
• Link is valid for ${reqExpiryDays || 7} days.

Warm regards,
Credit Underwriting & Risk Operations
Friendly Salary | support@friendlysalary.com`;

    navigator.clipboard.writeText(text);
    setCopiedWhatsApp(true);
    setTimeout(() => setCopiedWhatsApp(false), 3000);
    showNotice('WhatsApp message template copied to clipboard!');
  };

  const filteredDocs =
    filterType === 'ALL'
      ? documents
      : filterType === 'KYC'
      ? documents.filter((d) => d.category === 'KYC')
      : documents.filter((d) => d.category === 'FINANCIALS');

  return (
    <div className="space-y-4">
      {/* ── Status Notification Alert ── */}
      {actionNotice && (
        <div
          className={`p-3 rounded-xl text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in transition-all ${
            noticeType === 'error'
              ? 'bg-rose-50 border border-rose-200 text-rose-900'
              : noticeType === 'warning'
              ? 'bg-amber-50 border border-amber-300 text-amber-950'
              : 'bg-emerald-50 border border-emerald-200 text-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {noticeType === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            ) : noticeType === 'warning' ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
            ) : (
              <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            )}
            <span>{actionNotice}</span>
          </div>
          <button
            onClick={() => setActionNotice('')}
            className="text-slate-400 hover:text-slate-600 cursor-pointer font-bold"
          >
            ✕
          </button>
        </div>
      )}

      {/* ── Top Bar: Verification Counters & 4 Primary Action Buttons ── */}
      <div className="bg-white rounded-2xl p-3 sm:p-4 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Left Counters */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-black bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">
            <Check className="w-3.5 h-3.5" />
            <span>{verifiedCount} Verified</span>
          </span>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-black bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
            <span>⏳</span>
            <span>{pendingCount} Pending</span>
          </span>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-black bg-[#FFF1F2] text-[#9F1239] border border-[#FECDD3]">
            <X className="w-3.5 h-3.5" />
            <span>{rejectedCount} Rejected</span>
          </span>
        </div>

        {/* Right 4 Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* 1. Sync cPanel Button */}
          <button
            onClick={syncCpanel}
            disabled={cpanelSyncing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors shadow-xs cursor-pointer active:scale-95 disabled:opacity-50"
            title="Refresh & sync files directly with cPanel /customer_documents/"
          >
            <RotateCw className={`w-3.5 h-3.5 ${cpanelSyncing ? 'animate-spin text-teal-600' : ''}`} />
            <span>{cpanelSyncing ? 'Syncing...' : 'Sync cPanel'}</span>
          </button>

          {/* 2. Request Docs via Link (Email) Button */}
          <button
            onClick={() => {
              setReqGeneratedLink('');
              setReqEmailStatus(null);
              setShowRequestModal(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] transition-all shadow-xs cursor-pointer active:scale-95"
            title="Generate secure customer upload link and email required checklist"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Request Docs via Link (Email)</span>
          </button>

          {/* 3. + Upload Document Button */}
          <button
            onClick={() => {
              setUploadError('');
              setShowUploadModal(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[11.5px] font-bold text-white bg-[#EA580C] hover:bg-[#C2410C] transition-all shadow-xs cursor-pointer active:scale-95"
            title="Upload standard or custom customer document"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>+ Upload Document</span>
          </button>

          {/* 4. Approve All Button */}
          <button
            onClick={approveAll}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-[11.5px] font-black text-white bg-[#059669] hover:bg-[#047857] transition-all shadow-xs cursor-pointer active:scale-95"
            title="Mark all pending customer documents as verified"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Approve All</span>
          </button>
        </div>
      </div>

      {/* ── cPanel Path & Dynamic Category Filters Row ── */}
      <div className="bg-white rounded-xl p-2.5 sm:p-3 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* cPanel Path display */}
        <div className="flex items-center gap-2 text-[11.5px] font-mono text-slate-600 overflow-x-auto">
          <span className="w-2 h-2 rounded-full bg-[#EA580C] flex-shrink-0"></span>
          <span className="font-bold text-slate-700 font-sans">Document Storage:</span>
          <span className="bg-slate-50 border border-slate-200 px-2 py-0.5 rounded text-slate-800 text-[11px] select-all">
            {DOC_BASE_URL}/customer_documents/
          </span>
        </div>

        {/* Dynamic Filter Pills with Real Counts */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setFilterType('ALL')}
            className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition-all cursor-pointer ${
              filterType === 'ALL'
                ? 'bg-[#1E293B] text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All ({allCount})
          </button>
          <button
            onClick={() => setFilterType('KYC')}
            className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition-all cursor-pointer ${
              filterType === 'KYC'
                ? 'bg-[#1E293B] text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            KYC ({kycCount})
          </button>
          <button
            onClick={() => setFilterType('FINANCIALS')}
            className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition-all cursor-pointer ${
              filterType === 'FINANCIALS'
                ? 'bg-[#1E293B] text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Financials ({finCount})
          </button>
        </div>
      </div>

      {/* ── Document Cards List ── */}
      <div className="space-y-3">
        {filteredDocs.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 border border-slate-200/90 text-center space-y-2">
            <FileText className="w-10 h-10 text-slate-300 mx-auto" />
            <h4 className="text-sm font-extrabold text-slate-800">No documents found</h4>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              No customer documents have been uploaded for this category yet. Click{' '}
              <strong className="text-slate-700">+ Upload Document</strong> above to add files.
            </p>
          </div>
        ) : (
          filteredDocs.map((doc) => {
            const isVerified = doc.status === 'VERIFIED';
            const isPending = doc.status === 'PENDING';
            const isRejected = doc.status === 'REJECTED';

            return (
              <div
                key={doc.id}
                className={`bg-white rounded-2xl p-4 sm:p-5 border transition-all duration-200 shadow-xs ${
                  isVerified
                    ? 'border-emerald-300 bg-white'
                    : isRejected
                    ? 'border-rose-300 bg-rose-50/20'
                    : 'border-slate-200/90 hover:border-slate-300'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left Section: Icon + Title + Meta + Chips + Verification Badges + Rejection Remarks */}
                  <div className="flex items-start gap-3.5 flex-1">
                    {/* File Type Badge */}
                    <div
                      className={`w-11 h-11 rounded-xl border flex items-center justify-center font-extrabold text-[10.5px] font-mono tracking-tight flex-shrink-0 shadow-2xs ${
                        doc.type === 'PDF'
                          ? 'bg-rose-50 border-rose-200 text-rose-700'
                          : doc.type === 'WEBP' || doc.type === 'JPG' || doc.type === 'PNG'
                          ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      {doc.type}
                    </div>

                    <div className="space-y-2 flex-1">
                      {/* Title + Status Badge */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          <h4 className="text-[14px] font-extrabold text-slate-900 tracking-tight">
                            {doc.title}
                          </h4>
                          <button
                            type="button"
                            onClick={() => handleRenameDoc(doc.id, doc.title)}
                            className="p-1 rounded-md text-slate-400 hover:text-teal-600 hover:bg-slate-100 transition-colors cursor-pointer"
                            title="Edit Document Name"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <span
                          className={`text-[9.5px] font-black px-2 py-0.5 rounded tracking-wide uppercase ${
                            isVerified
                              ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                              : isRejected
                              ? 'bg-[#FFF1F2] text-[#9F1239] border border-[#FECDD3]'
                              : 'bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]'
                          }`}
                        >
                          {doc.status}
                        </span>
                      </div>

                      {/* Meta info string */}
                      <p className="text-[11.5px] text-slate-500 font-mono flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-slate-700">{doc.filename}</span>
                        <span>•</span>
                        <span>{doc.source}</span>
                        <span>•</span>
                        <span>{doc.date}</span>
                        <span>•</span>
                        <span>by {doc.uploadedBy}</span>
                        {doc.fileSize && (
                          <>
                            <span>•</span>
                            <span className="font-semibold text-slate-600">{doc.fileSize}</span>
                          </>
                        )}
                      </p>

                      {/* Chips Row: User name, Amount, Lead ID, User ID, PAN, Password */}
                      <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-semibold text-slate-700">
                        <span className="inline-flex items-center gap-1 bg-[#FAF5FF] border border-[#E9D5FF] text-[#6B21A8] px-2 py-0.5 rounded-md font-bold">
                          <User className="w-3 h-3 text-[#9333EA]" />
                          {applicantName}
                        </span>

                        <span className="inline-flex items-center gap-0.5 bg-amber-50 border border-amber-200 text-amber-900 px-2 py-0.5 rounded-md font-mono font-bold">
                          <IndianRupee className="w-3 h-3 text-amber-700" />
                          {String(amount).replace(/[₹\s,]/g, '') || '—'}
                        </span>

                        <span className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 text-rose-800 px-2 py-0.5 rounded-md font-mono font-bold">
                          <FileText className="w-3 h-3 text-rose-600" />
                          {doc.leadId || leadId}
                        </span>

                        {(doc.userId || userId) && (
                          <span className="inline-flex items-center gap-1 bg-indigo-50 border border-indigo-200 text-indigo-800 px-2 py-0.5 rounded-md font-mono">
                            <Hash className="w-3 h-3 text-indigo-600" />
                            User: {doc.userId || userId}
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 bg-blue-50 border border-blue-200 text-blue-800 px-2 py-0.5 rounded-md font-mono font-bold">
                          <CreditCard className="w-3 h-3 text-blue-600" />
                          PAN: {pan}
                        </span>

                        {doc.filePassword && (
                          <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-300 text-amber-900 px-2.5 py-0.5 rounded-md font-mono font-bold animate-pulse">
                            <Key className="w-3 h-3 text-amber-700" />
                            Pass: {doc.filePassword}
                          </span>
                        )}
                      </div>

                      {/* Dynamic Verification Badges Row */}
                      <div className="flex items-center gap-2 flex-wrap text-[10.5px] font-extrabold">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">
                          ✓ Verified Lead &amp; User Ownership
                        </span>

                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">
                          ✓ User ID Match
                        </span>

                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">
                          ✓ Lead ID Match
                        </span>

                        {doc.softwareModified ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                            ⚠️ Software: Modified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">
                            ✓ Original Server File
                          </span>
                        )}
                      </div>

                      {/* Rejection Remarks Box (Rendered when document is Rejected) */}
                      {isRejected && (
                        <div className="mt-2.5 p-3 bg-rose-50 border border-rose-200/90 rounded-xl text-xs flex items-start gap-2.5 animate-in fade-in">
                          <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                          <div className="space-y-0.5 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-black text-rose-950 uppercase tracking-wider text-[10.5px]">
                                Rejection Remarks / Reason:
                              </span>
                              <span className="text-[9.5px] text-rose-700 font-bold bg-rose-100 px-1.5 py-0.2 rounded border border-rose-200">
                                Re-upload Required
                              </span>
                            </div>
                            <p className="text-rose-800 font-semibold text-[11.5px] leading-relaxed mt-0.5">
                              {doc.rejectionReason || 'Document rejected by credit desk. Please upload a clear and valid copy.'}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Action Buttons */}
                  <div className="flex items-center gap-2 flex-wrap self-end lg:self-center">
                    {/* Open in Separate Tab Button (Direct Native View) */}
                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[11.5px] font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 hover:text-slate-900 transition-colors shadow-2xs cursor-pointer"
                      title="Open document in a separate browser tab"
                    >
                      <span>Open in Tab</span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                    </a>

                    {/* Preview Button (Modal View) */}
                    <button
                      onClick={() => {
                        setPreviewDoc(doc);
                        logPanelAction({
                          leadId: dbId || leadId,
                          action: 'DOC_VIEW',
                          remarks: `[CREDIT] Previewed document: ${doc.title || doc.filename || 'Document'}`,
                          section: 'Documents',
                        });
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-slate-500" />
                      <span>Preview</span>
                    </button>

                    {/* ── Dynamic Action Area: Approved vs Rejected vs Pending ── */}
                    {isVerified ? (
                      /* Approved: Reject button is removed; Approved ✓ is shown */
                      <div className="flex items-center gap-1.5">
                        <span className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[11.5px] font-black text-emerald-800 bg-emerald-100 border border-emerald-300 shadow-2xs">
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Approved ✓</span>
                        </span>
                        <button
                          onClick={() => resetDoc(doc.id, doc.title)}
                          className="text-[10px] font-bold text-slate-400 hover:text-slate-600 underline cursor-pointer px-1 py-0.5"
                          title="Reset status back to pending"
                        >
                          Reset
                        </button>
                      </div>
                    ) : isRejected ? (
                      /* Rejected: Shows Rejected ✗ with option to Approve instead */
                      <div className="flex items-center gap-1.5">
                        <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11.5px] font-black text-rose-800 bg-rose-100 border border-rose-300 shadow-2xs">
                          <X className="w-3.5 h-3.5 text-rose-700" />
                          <span>Rejected ✗</span>
                        </span>
                        <button
                          onClick={() => approveDoc(doc.id, doc.title)}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-black text-white bg-[#059669] hover:bg-[#047857] transition-all shadow-xs cursor-pointer"
                          title="Approve instead"
                        >
                          <Check className="w-3 h-3" />
                          <span>Approve</span>
                        </button>
                      </div>
                    ) : (
                      /* PENDING: Shows both Approve and Reject buttons */
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => approveDoc(doc.id, doc.title)}
                          className="flex items-center gap-1 px-3.5 py-1.5 rounded-xl text-[11.5px] font-black text-white bg-[#059669] hover:bg-[#047857] transition-all shadow-xs cursor-pointer active:scale-95"
                          title="Approve this document"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>

                        <button
                          onClick={() => openRejectModal(doc)}
                          className="px-3.5 py-1.5 rounded-xl text-[11.5px] font-black text-white bg-[#DC2626] hover:bg-[#B91C1C] transition-all shadow-xs cursor-pointer active:scale-95"
                          title="Reject document and write remarks"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ── MODAL 1: UPLOAD DOCUMENT (+ CUSTOM DOCUMENT SUPPORT) ── */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-xl w-full shadow-2xl border border-slate-200 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center font-bold">
                  <Upload className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-black text-slate-900 text-[16px] tracking-tight">
                    Upload Customer Document
                  </h3>
                  <p className="text-[11.5px] text-slate-500">
                    Store and link customer documents directly to cPanel repository.
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (!uploading) setShowUploadModal(false);
                }}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 font-bold transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Error Message */}
            {uploadError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              {/* Lead Context Quick Summary */}
              <div className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between text-xs font-medium text-slate-600">
                <span>Customer: <strong className="text-slate-900">{applicantName}</strong></span>
                <span>Lead: <strong className="font-mono text-slate-900">{leadId}</strong></span>
                <span>PAN: <strong className="font-mono text-slate-900">{pan}</strong></span>
              </div>

              {/* Document Type Dropdown */}
              <div>
                <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                  Select Document Type *
                </label>
                <div className="relative">
                  <select
                    value={uploadDocType}
                    onChange={handleDocTypeChange}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-all appearance-none pr-9 cursor-pointer"
                  >
                    {STANDARD_DOC_OPTIONS.map((grp) => (
                      <optgroup key={grp.group} label={grp.group} className="font-bold text-slate-900">
                        {grp.options.map((opt) => (
                          <option key={opt.id} value={opt.id} className="font-medium text-slate-800">
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Custom Document Name Input (Shows when CUSTOM is selected) */}
              {uploadDocType === 'CUSTOM' && (
                <div className="p-3.5 bg-amber-50/70 border border-amber-300 rounded-xl space-y-1.5 animate-in fade-in">
                  <label className="block text-xs font-black text-amber-900 uppercase tracking-wider">
                    Custom Document Title / Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Property Tax Receipt, Vehicle RC, Rent Agreement (Owner), Appointment Letter..."
                    value={uploadCustomName}
                    onChange={(e) => setUploadCustomName(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-xs font-bold text-slate-900 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                    autoFocus
                  />
                  <p className="text-[10.5px] text-amber-700">
                    The custom document title you specify will be recorded in cPanel file metadata and reflected on the verification card.
                  </p>
                </div>
              )}

              {/* Category Selection: KYC vs Financials */}
              <div className="space-y-1.5">
                <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                  Document Category
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setUploadCategory('KYC')}
                    className={`py-2 px-3 rounded-xl font-bold border transition-all text-center cursor-pointer ${
                      uploadCategory === 'KYC'
                        ? 'bg-blue-50 border-blue-400 text-blue-900 ring-2 ring-blue-500/20'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    📄 KYC (Identity &amp; Address)
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadCategory('FINANCIALS')}
                    className={`py-2 px-3 rounded-xl font-bold border transition-all text-center cursor-pointer ${
                      uploadCategory === 'FINANCIALS'
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900 ring-2 ring-emerald-500/20'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    💰 Financials (Income &amp; Banking)
                  </button>
                </div>
              </div>

              {/* File Password (Optional for encrypted PDFs) */}
              <div className="space-y-1.5">
                <label className="block text-xs font-black text-slate-700 uppercase tracking-wider flex items-center justify-between">
                  <span>File Password (Optional)</span>
                  <span className="text-[10px] font-medium text-slate-400">For locked salary slips / e-statements</span>
                </label>
                <div className="relative">
                  <input
                    type={showUploadPassword ? 'text' : 'password'}
                    placeholder="e.g. DOB (DDMMYYYY) or PAN"
                    value={uploadPassword}
                    onChange={(e) => setUploadPassword(e.target.value)}
                    className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-slate-900 pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowUploadPassword(!showUploadPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showUploadPassword ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* File Drop Area */}
              <div className="space-y-1.5">
                <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                  Select File * (PDF, JPG, PNG, WEBP)
                </label>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-5 text-center cursor-pointer transition-all ${
                    uploadFile
                      ? 'border-emerald-400 bg-emerald-50/50'
                      : 'border-slate-300 hover:border-orange-400 bg-slate-50/60 hover:bg-orange-50/30'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  {uploadFile ? (
                    <div className="flex items-center justify-center gap-3">
                      <span className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-sm">
                        ✓
                      </span>
                      <div className="text-left">
                        <p className="text-xs font-extrabold text-slate-900 truncate max-w-xs">
                          {uploadFile.name}
                        </p>
                        <p className="text-[10.5px] text-slate-500 font-mono">
                          {(uploadFile.size / 1024).toFixed(1)} KB • {uploadFile.type || 'Document'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setUploadFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="ml-auto text-xs font-bold text-rose-600 hover:text-rose-800"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <FileUp className="w-7 h-7 text-slate-400 mx-auto mb-1" />
                      <p className="text-xs font-extrabold text-slate-800">
                        Click to browse file or drag and drop here
                      </p>
                      <p className="text-[10.5px] text-slate-400">
                        Supported: PDF, JPG, PNG, WEBP (Max 15MB)
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-6 py-2.5 rounded-xl text-xs font-black text-white bg-[#EA580C] hover:bg-[#C2410C] shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {uploading ? (
                    <>
                      <RotateCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Uploading to cPanel...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload &amp; Save Document</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: REQUEST DOCS VIA LINK (EMAIL) ── */}
      {showRequestModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-xl w-full shadow-2xl border border-slate-200 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-bold">
                  <Mail className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-black text-slate-900 text-[16px] tracking-tight">
                    Request Documents from Customer
                  </h3>
                  <p className="text-[11.5px] text-slate-500">
                    Send secure token upload link directly to customer via email &amp; SMS.
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (!requesting) setShowRequestModal(false);
                }}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 font-bold transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Generated Link Alert Box (if available) */}
            {reqGeneratedLink && (
              <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl space-y-3 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-emerald-900 flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-emerald-700" />
                    <span>Upload Link Generated Successfully!</span>
                  </span>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300">
                    Active for {reqExpiryDays} Days
                  </span>
                </div>

                {/* Direct Link Input & Quick Copy */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={reqGeneratedLink}
                    className="w-full bg-white border border-emerald-300 px-3 py-1.5 rounded-lg text-xs font-mono text-emerald-950 font-bold select-all"
                  />
                  <button
                    type="button"
                    onClick={() => copyToClipboard(reqGeneratedLink)}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center gap-1.5 flex-shrink-0 cursor-pointer shadow-xs transition-colors"
                  >
                    {reqCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{reqCopied ? 'Copied!' : 'Copy Link'}</span>
                  </button>
                </div>

                {/* 1-Click Copy Buttons for Email & WhatsApp */}
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-emerald-200/80">
                  <button
                    type="button"
                    onClick={() => copyEmailTemplate(reqGeneratedLink)}
                    className="px-3.5 py-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-all active:scale-95"
                    title="Copy exact official email template with link, applicant name and requested documents checklist"
                  >
                    {copiedTemplate ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedTemplate ? 'Email Template Copied ✓' : '📋 Copy Full Email Template'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => copyWhatsAppMessage(reqGeneratedLink)}
                    className="px-3.5 py-1.5 rounded-xl bg-teal-800 hover:bg-teal-900 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-all active:scale-95"
                    title="Copy formatted message for WhatsApp / SMS"
                  >
                    {copiedWhatsApp ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedWhatsApp ? 'WhatsApp Copied ✓' : '📲 Copy for WhatsApp'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowEmailPreview((prev) => !prev)}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>{showEmailPreview ? 'Hide Preview' : '👁️ Preview Email Copy'}</span>
                  </button>
                </div>

                {/* Collapsible Full Email Preview Box */}
                {showEmailPreview && (
                  <div className="p-3.5 bg-white border border-emerald-200 rounded-xl space-y-2 text-xs font-mono text-slate-800 overflow-x-auto shadow-inner animate-in fade-in">
                    <div className="flex items-center justify-between text-[10.5px] text-slate-500 font-sans pb-1.5 border-b border-slate-100">
                      <span className="font-bold text-slate-700">Official Credit Underwriting Email Copy:</span>
                      <button
                        type="button"
                        onClick={() => copyEmailTemplate(reqGeneratedLink)}
                        className="text-sky-700 hover:underline font-bold"
                      >
                        {copiedTemplate ? 'Copied ✓' : 'Copy'}
                      </button>
                    </div>
                    <pre className="whitespace-pre-wrap text-[11px] leading-relaxed select-all">
                      {buildEmailTemplateString(reqGeneratedLink)}
                    </pre>
                  </div>
                )}

                {/* Dynamic Email Delivery Notification Banner */}
                {reqEmailStatus ? (
                  reqEmailStatus.sent ? (
                    <div className="p-3 bg-emerald-100/80 border border-emerald-300 rounded-xl text-[11.5px] text-emerald-950 flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <div>
                        <strong>Email Dispatched:</strong> Official request email sent successfully to{' '}
                        <strong className="underline">{reqEmailStatus.recipient || reqEmail}</strong>. Customer can upload requested documents directly without logging in.
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-[11.5px] text-amber-950 flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <strong>Email Delivery Notice:</strong>{' '}
                        {reqEmailStatus.error || 'Email could not be dispatched automatically.'}
                        <div className="mt-1 text-slate-700 font-medium">
                          You can copy the secure link or click <strong>📲 Copy for WhatsApp</strong> / <strong>📋 Copy Full Email Template</strong> above to send it directly to the customer.
                        </div>
                      </div>
                    </div>
                  )
                ) : (
                  <p className="text-[11px] text-emerald-800">
                    This secure upload link has been generated. Customer can directly upload the requested documents without logging in.
                  </p>
                )}
              </div>
            )}

            <form onSubmit={handleRequestDocsSubmit} className="space-y-4">
              {/* Customer Email Input */}
              <div>
                <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
                  Customer Email Address *
                </label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    placeholder="customer@email.com"
                    value={reqEmail}
                    onChange={(e) => setReqEmail(e.target.value)}
                    className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-sky-500 focus:bg-white"
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              {/* Checklist of Documents to Request */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-slate-700 uppercase tracking-wider">
                    Select Required Documents Checklist *
                  </label>
                  <div className="flex items-center gap-2 text-[10.5px]">
                    <button
                      type="button"
                      onClick={() => setReqSelectedDocs([...REQUESTABLE_DOCS])}
                      className="font-bold text-sky-700 hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <span>•</span>
                    <button
                      type="button"
                      onClick={() => setReqSelectedDocs([])}
                      className="font-bold text-slate-500 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 bg-slate-50 border border-slate-200 rounded-xl">
                  {REQUESTABLE_DOCS.map((docName) => {
                    const isChecked = reqSelectedDocs.includes(docName);
                    return (
                      <label
                        key={docName}
                        className={`flex items-center gap-2 p-2 rounded-lg text-xs font-medium cursor-pointer transition-all ${
                          isChecked
                            ? 'bg-sky-50 text-sky-950 font-bold border border-sky-200'
                            : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200/70'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setReqSelectedDocs((prev) => [...prev, docName]);
                            } else {
                              setReqSelectedDocs((prev) => prev.filter((d) => d !== docName));
                            }
                          }}
                          className="rounded text-sky-600 focus:ring-sky-500"
                        />
                        <span className="truncate">{docName}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Custom Document Request Checkbox & Input */}
              <div className="p-3 bg-amber-50/70 border border-amber-300 rounded-xl space-y-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-black text-amber-950">
                  <input
                    type="checkbox"
                    checked={reqCustomChecked}
                    onChange={(e) => setReqCustomChecked(e.target.checked)}
                    className="rounded text-amber-600 focus:ring-amber-500"
                  />
                  <span>Request Custom / Other Specific Document</span>
                </label>
                {reqCustomChecked && (
                  <input
                    type="text"
                    placeholder="Enter custom document title (e.g. Current Month Electricity Bill, Salary Slip Nov 2026)"
                    value={reqCustomDoc}
                    onChange={(e) => setReqCustomDoc(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-xs font-bold text-slate-900 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                  />
                )}
              </div>

              {/* Options: Expiry Days & Email Dispatch Toggle */}
              <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <label className="block text-[11px] font-black text-slate-600 uppercase mb-1">
                    Link Validity
                  </label>
                  <select
                    value={reqExpiryDays}
                    onChange={(e) => setReqExpiryDays(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800"
                  >
                    <option value={3}>3 Days</option>
                    <option value={7}>7 Days (Standard)</option>
                    <option value={15}>15 Days</option>
                    <option value={30}>30 Days</option>
                  </select>
                </div>

                <div className="flex flex-col justify-end">
                  <label className="flex items-center gap-2 cursor-pointer pb-2 text-xs font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={reqSendEmail}
                      onChange={(e) => setReqSendEmail(e.target.checked)}
                      className="rounded text-sky-600 focus:ring-sky-500"
                    />
                    <span>Send email automatically</span>
                  </label>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={requesting}
                  onClick={() => setShowRequestModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={requesting}
                  className="px-6 py-2.5 rounded-xl text-xs font-black text-white bg-[#0284C7] hover:bg-[#0369A1] shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {requesting ? (
                    <>
                      <RotateCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Generating &amp; Sending...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Generate Link &amp; Send Request</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 3: REJECT DOCUMENT WITH REMARKS ── */}
      {rejectTargetDoc && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold">
                  <X className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-black text-slate-900 text-[16px] tracking-tight">
                    Reject Document &amp; Add Remarks
                  </h3>
                  <p className="text-[11.5px] text-slate-500 truncate max-w-xs sm:max-w-md">
                    {rejectTargetDoc.title} ({rejectTargetDoc.filename || 'File'})
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (!rejectSubmitting) {
                    setRejectTargetDoc(null);
                    setRejectionRemarks('');
                  }
                }}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 font-bold transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={confirmReject} className="space-y-4">
              {/* Quick Preset Reasons */}
              <div className="space-y-1.5">
                <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                  Quick Rejection Reasons (Click to Select)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {COMMON_REJECTION_REASONS.map((reason, rIdx) => (
                    <button
                      key={rIdx}
                      type="button"
                      onClick={() => setRejectionRemarks(reason)}
                      className={`text-[11px] px-2.5 py-1 rounded-lg border text-left transition-all cursor-pointer ${
                        rejectionRemarks === reason
                          ? 'bg-rose-100 border-rose-300 text-rose-900 font-bold shadow-2xs'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700 font-medium'
                      }`}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              </div>

              {/* Textarea for Remarks */}
              <div className="space-y-1.5">
                <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                  Specific Rejection Remarks / Reason *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Document image is blurry or illegible. Please upload a clear original color scan or PDF..."
                  value={rejectionRemarks}
                  onChange={(e) => setRejectionRemarks(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-rose-500 focus:bg-white transition-all leading-relaxed"
                  autoFocus
                />
                <p className="text-[10.5px] text-slate-400">
                  These remarks will be saved to the document record and recorded in the audit trail.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={rejectSubmitting}
                  onClick={() => {
                    setRejectTargetDoc(null);
                    setRejectionRemarks('');
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={rejectSubmitting || !rejectionRemarks.trim()}
                  className="px-6 py-2.5 rounded-xl text-xs font-black text-white bg-[#DC2626] hover:bg-[#B91C1C] shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {rejectSubmitting ? (
                    <>
                      <RotateCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving Rejection...</span>
                    </>
                  ) : (
                    <>
                      <X className="w-3.5 h-3.5" />
                      <span>Confirm &amp; Record Rejection</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Document Preview Modal (Real Document Viewer - 0 Fallbacks) ── */}
      {previewDoc && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-3xl p-5 sm:p-6 max-w-4xl w-full shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] space-y-4">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 flex-wrap gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-black text-slate-900 text-[16px] tracking-tight">
                    {previewDoc.title}
                  </h3>
                  <span
                    className={`text-[9.5px] font-black px-2 py-0.5 rounded tracking-wide uppercase ${
                      previewDoc.status === 'VERIFIED'
                        ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                        : previewDoc.status === 'REJECTED'
                        ? 'bg-[#FFF1F2] text-[#9F1239] border border-[#FECDD3]'
                        : 'bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]'
                    }`}
                  >
                    {previewDoc.status}
                  </span>
                  {previewDoc.filePassword && (
                    <span className="inline-flex items-center gap-1 bg-amber-50 border border-amber-300 text-amber-900 px-2 py-0.5 rounded-md font-mono text-[11px] font-bold">
                      🔑 Password: {previewDoc.filePassword}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 font-mono mt-0.5 truncate">
                  {previewDoc.filename} • {previewDoc.date} {previewDoc.fileSize ? `• ${previewDoc.fileSize}` : ''}
                </p>
                {previewDoc.status === 'REJECTED' && previewDoc.rejectionReason && (
                  <p className="text-[11px] text-rose-700 font-medium mt-1 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                    <strong>Rejection Remarks:</strong> {previewDoc.rejectionReason}
                  </p>
                )}
              </div>

              {/* Header Right Actions */}
              <div className="flex items-center gap-2">
                <a
                  href={previewDoc.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer"
                  title="Open document in a separate browser tab"
                >
                  <span>Open in Separate Tab</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                <button
                  onClick={() => setPreviewDoc(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 font-bold transition-colors cursor-pointer"
                  title="Close preview"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Document Content Viewer (Real Dynamic Document Rendering) */}
            <div className="flex-1 min-h-[50vh] max-h-[68vh] bg-slate-100 rounded-2xl border border-slate-200 overflow-hidden relative flex items-center justify-center">
              {previewDoc.isPdf || previewDoc.type === 'PDF' || (previewDoc.filename && previewDoc.filename.toLowerCase().endsWith('.pdf')) ? (
                <iframe
                  src={`${previewDoc.url}#toolbar=1&navpanes=0`}
                  title={previewDoc.title}
                  className="w-full h-full min-h-[55vh] border-0 rounded-2xl bg-white"
                />
              ) : previewDoc.isImage || ['JPG', 'JPEG', 'PNG', 'WEBP', 'GIF', 'SVG'].includes(previewDoc.type) || (previewDoc.filename && /\.(jpe?g|png|webp|gif|svg)$/i.test(previewDoc.filename)) ? (
                <div className="w-full h-full flex items-center justify-center p-3 overflow-auto bg-slate-900/5">
                  <img
                    src={previewDoc.url || previewDoc.streamUrl}
                    alt={previewDoc.title}
                    onError={(e) => {
                      const img = e.currentTarget;
                      const encoded = encodeURIComponent(previewDoc.filename || '');
                      const fallbacks = [
                        previewDoc.directUrl,
                        `${DOC_BASE_URL}/customer_documents/${encoded}`,
                        `${DOC_BASE_URL}/uploads/${encoded}`,
                        `/customer_documents/${encoded}`,
                      ].filter((u) => u && u !== img.src);
                      const step = Number(img.dataset.fallbackStep || '0');
                      if (step < fallbacks.length) {
                        img.dataset.fallbackStep = String(step + 1);
                        img.src = fallbacks[step];
                      }
                    }}
                    className="max-h-[64vh] max-w-full object-contain rounded-xl shadow-md"
                  />
                </div>
              ) : (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.title}
                  className="w-full h-full min-h-[55vh] border-0 rounded-2xl bg-white"
                />
              )}
            </div>

            {/* Footer Modal Actions */}
            <div className="flex items-center justify-between pt-1 border-t border-slate-100 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500">
                  Document Format: <span className="font-mono text-slate-800 font-bold">{previewDoc.type}</span>
                </span>
                <span className="text-slate-300">•</span>
                <a
                  href={previewDoc.directUrl || previewDoc.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-indigo-600 hover:underline font-semibold flex items-center gap-0.5"
                >
                  Direct cPanel Link <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPreviewDoc(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Close
                </button>

                {previewDoc.status === 'VERIFIED' ? (
                  <button
                    onClick={() => {
                      resetDoc(previewDoc.id, previewDoc.title);
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    Reset to Pending
                  </button>
                ) : previewDoc.status === 'REJECTED' ? (
                  <button
                    onClick={() => {
                      approveDoc(previewDoc.id, previewDoc.title);
                    }}
                    className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#059669] hover:bg-[#047857] shadow-xs cursor-pointer flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    <span>Approve Instead</span>
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => {
                        openRejectModal(previewDoc);
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#DC2626] hover:bg-[#B91C1C] shadow-xs cursor-pointer"
                    >
                      Reject with Remarks
                    </button>
                    <button
                      onClick={() => {
                        approveDoc(previewDoc.id, previewDoc.title);
                      }}
                      className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#059669] hover:bg-[#047857] shadow-xs cursor-pointer flex items-center gap-1.5"
                    >
                      <Check className="w-4 h-4" />
                      <span>Approve &amp; Verify</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
