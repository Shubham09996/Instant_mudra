import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  ShieldCheck,
  Building,
  User,
  FileText,
  MapPin,
  ExternalLink,
  Edit3,
  Edit2,
  Send,
  RotateCw,
  Check,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Phone,
  Mail,
  CreditCard,
  Sparkles,
  Loader2,
  Info,
  Printer,
  Eye,
  Lock,
  Copy,
  Navigation,
} from 'lucide-react';
import DocumentsTab from './DocumentsTab';
import PersonalTab from './PersonalTab';
import AadhaarTab from './AadhaarTab';
import EkycTab from './EkycTab';
import CreditBureauTab from './CreditBureauTab';
import ActivityLogsTab from './ActivityLogsTab';
import LoanHistoryTab from './LoanHistoryTab';
import api from '../services/api';
import { logPanelAction } from '../utils/auditLogger';
import { playNotificationSound } from '../utils/soundNotification';

export default function ApplicationDetailView({ application, onBack }) {
  const [activeTab, setActiveTab] = useState('application'); // Matches screenshot: Application tab is active by default
  const [sanctionNotes, setSanctionNotes] = useState('');
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [toast, setToast] = useState(null); // Structured floating toast { type, title, badge, badgeClass, icon, gradient, border, message }
  const [actionLoading, setActionLoading] = useState(false);
  const [liveDetail, setLiveDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [currentStatus, setCurrentStatus] = useState(application?.status || null);

  useEffect(() => {
    if (application?.status) {
      setCurrentStatus(application.status);
    }
  }, [application?.status, application?.id, application?.dbId]);

  // Field Edit Modal state
  const [editModal, setEditModal] = useState(null); // { field, label, value, type }
  const [editInputVal, setEditInputVal] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Collapsible cards state
  const [collapseAppInfo, setCollapseAppInfo] = useState(false);
  const [collapseBorrowerInfo, setCollapseBorrowerInfo] = useState(false);
  const [hideMap, setHideMap] = useState(false);
  const [mapMode, setMapMode] = useState('m'); // 'm' = Roadmap, 'k' = Satellite, 'h' = Hybrid
  const [mapZoom, setMapZoom] = useState(16);
  const [copiedCoords, setCopiedCoords] = useState(false);

  // Rejection Modal state (45-Day vs Permanent with reason dropdown & custom remarks)
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectType, setRejectType] = useState('45_DAYS'); // '45_DAYS' or 'PERMANENT'
  const [rejectReasonCode, setRejectReasonCode] = useState('');
  const [rejectCustomRemarks, setRejectCustomRemarks] = useState('');

  // Hold Modal state
  const [showHoldModal, setShowHoldModal] = useState(false);
  const [holdReasonCode, setHoldReasonCode] = useState('Awaiting Customer Additional Documents / Proof');
  const [holdRemarks, setHoldRemarks] = useState('');

  // Follow-Up Reminder Modal state
  const [showFollowupModal, setShowFollowupModal] = useState(false);
  const [followupPurpose, setFollowupPurpose] = useState('Customer Callback Requested');
  const [followupCustomReason, setFollowupCustomReason] = useState('');
  const [followupTime, setFollowupTime] = useState('');
  const [followupRemarks, setFollowupRemarks] = useState('');
  const [followupPriority, setFollowupPriority] = useState('MEDIUM');
  const [followupSubmitting, setFollowupSubmitting] = useState(false);

  const FOLLOWUP_PURPOSES = [
    'Customer Callback Requested',
    'Awaiting Additional Bank Statement',
    'Salary Slip / Payslip Verification Pending',
    'Bank Statement Password Required',
    'Customer Phone Unreachable / Switched Off',
    'Reference Verification Pending',
    'Salary Credit Date Follow-up',
    'Customer Clarification / Loan Terms Discussion',
    'Custom Reason / Other (Specify below)',
  ];

  const formatDateTimeLocal = (d) => {
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const openFollowupModal = () => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    setFollowupTime(formatDateTimeLocal(d));
    setFollowupPurpose('Customer Callback Requested');
    setFollowupCustomReason('');
    setFollowupRemarks('');
    setFollowupPriority('MEDIUM');
    setShowFollowupModal(true);
  };

  const setQuickFollowupMinutes = (mins) => {
    const d = new Date(Date.now() + mins * 60 * 1000);
    setFollowupTime(formatDateTimeLocal(d));
  };

  const setSpecificFollowup = (daysAhead, hour, minute) => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    d.setHours(hour, minute, 0, 0);
    setFollowupTime(formatDateTimeLocal(d));
  };
  const HOLD_REASONS = [
    'Awaiting Customer Additional Documents / Proof',
    'Customer Phone Unreachable / Switched Off',
    'Bank Statement Password Required / Unlocked Copy Needed',
    'Salary Credit Date / Bank Verification Needed',
    'Employer / HR Employment Verification In Progress',
    'Awaiting Field Verification (FI) Report',
    'Title / Address Clarification Pending',
    'Underwriter Clarification / Investigation Pending',
  ];

  const REJECTION_REASONS = [
    'CIBIL / Bureau Score Below Benchmark (<650)',
    'High DPD / Active Delinquency / Past Overdue Record in Bureau',
    'Active Loan Write-off / Settlement / Restructured Facility',
    'Monthly Income / Inflow Inadequate for Requested Loan Amount',
    'Debt-to-Income (DTI / FOIR) Exceeded Benchmark (>60%)',
    'Document Forgery / Tampered Payslip or Bank Statement',
    'Employer / Company Unverifiable / Shell Company / Fake Address',
    'Residential Address Negative / Out of Service Area / Geo Risk',
    'Suspected Fraud / Identity Mismatch / Multi-account Activity',
    'Customer Verification Call Failed / Uncooperative / Unreachable',
    'Reference Verification Negative / Inaccurate References',
    'Penny Drop Failed / Bank Account Name Mismatch',
    'Customer Declined Loan Terms / Not Interested',
    'Other Credit Policy Violation',
  ];

  // Fetch full details of single lead dynamically from live backend
  const fetchSingleLead = async () => {
    const leadId = application?.dbId || application?.id || application?.leadId;
    if (!leadId) return;
    setLoadingDetail(true);
    try {
      const res = await api.get(`/leads/${leadId}`);
      if (res.data?.success && res.data?.data) {
        setLiveDetail(res.data.data);
        const freshStatus = res.data.data?.lead?.status || res.data.data?.rawLead?.status;
        if (freshStatus) {
          setCurrentStatus(freshStatus);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch full lead details:', err.message);
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    fetchSingleLead();
  }, [application?.id, application?.dbId, application?.leadId]);

  // Synchronize documents list and tab count dynamically across components
  useEffect(() => {
    const handleDocsUpdated = (e) => {
      if (e.detail?.documents && Array.isArray(e.detail.documents)) {
        setLiveDetail((prev) => (prev ? {
          ...prev,
          documents: e.detail.documents,
        } : prev));
      }
    };
    window.addEventListener('credit:documents-updated', handleDocsUpdated);
    return () => window.removeEventListener('credit:documents-updated', handleDocsUpdated);
  }, []);

  const rawLead = liveDetail?.lead || liveDetail?.rawLead || {};
  const officers = liveDetail?.officers || {};
  const logs = liveDetail?.logs || [];

  const rawClosedCount = Number(rawLead.closed_loans_count || 0);
  const isReloan = Boolean(
    rawLead.is_reloan === 1 ||
    rawLead.is_reloan === true ||
    rawLead.isReloan ||
    (rawLead.reloan_cycle && String(rawLead.reloan_cycle).trim() !== '' && rawLead.reloan_cycle !== 'R0') ||
    rawClosedCount > 0
  );
  const cycleNumber = rawLead.cycleNumber || (rawClosedCount > 0 ? rawClosedCount + 1 : (isReloan ? 2 : 1));

  const app = {
    id: application?.id || rawLead.id || null,
    dbId: application?.dbId || rawLead.id || null,
    userId: rawLead.user_id || application?.userId || null,
    leadId: typeof (application?.leadId || rawLead.leadId || rawLead.lead_number) === 'string'
      ? (application?.leadId || rawLead.leadId || rawLead.lead_number).replace(/^FL-+/i, '')
      : (rawLead.id ? `LEAD-${rawLead.id}` : '—'),
    name: application?.name || rawLead.name || '—',
    firstName: rawLead.firstName || (application?.name && application.name !== '—' ? application.name.split(' ')[0] : '—'),
    lastName: rawLead.lastName || (application?.name && application.name !== '—' && application.name.split(' ').length > 1 ? application.name.split(' ').slice(1).join(' ') : '—'),
    title: rawLead.title || ((rawLead.gender || '').toUpperCase() === 'FEMALE' ? 'MS.' : 'MR.'),
    pan: application?.pan || rawLead.pan || rawLead.pan_number || '—',
    amount: application?.amount || rawLead.amount || (rawLead.requested_amount ? `₹${Number(rawLead.requested_amount).toLocaleString('en-IN')}` : '—'),
    numericAmount: application?.numericAmount || Number(rawLead.requested_amount || rawLead.approved_amount || 0),
    risk: application?.risk || rawLead.risk || rawLead.priority || 'NORMAL',
    status: currentStatus || liveDetail?.lead?.status || rawLead.status || rawLead.credit_status || application?.status || 'Sent to Credit',
    city: application?.city || rawLead.city || rawLead.work_city || '—',
    state: rawLead.state || rawLead.res1State || '—',
    pincode: rawLead.pincode || '—',
    phone: application?.phone || rawLead.phone || (rawLead.mobile ? `+91 ${rawLead.mobile}` : '—'),
    email: application?.email || rawLead.email || '—',
    workEmail: rawLead.official_email || rawLead.workEmail || '—',
    dob: application?.dob || rawLead.dob || rawLead.dateOfBirth || rawLead.date_of_birth || '—',
    gender: (application?.gender || rawLead.gender || '—').toUpperCase(),
    aadhaar: application?.aadhaar || rawLead.aadhaar || rawLead.aadhaar_number || rawLead.aadhaarNumber || '—',
    address: application?.address || rawLead.currentAddress || rawLead.current_address || '—',
    addressLine1: rawLead.address || rawLead.currentAddress || '—',
    residenceType: rawLead.residence_type || rawLead.residenceType || '—',
    cityStatePin: [rawLead.city, rawLead.state, rawLead.pincode].filter(Boolean).join(', ') || '—',
    employer: application?.employer || rawLead.employer || rawLead.employer_name || '—',
    empType: application?.empType || rawLead.employmentType || rawLead.employment_type || '—',
    salary: application?.salary || rawLead.salary || (rawLead.monthly_income ? `₹${Number(rawLead.monthly_income).toLocaleString('en-IN')}` : '—'),
    experience: rawLead.experience || rawLead.work_experience || '—',
    deviceModel: rawLead.deviceModel || rawLead.device_model || '—',
    deviceType: rawLead.deviceType || rawLead.device_type || 'Mobile',
    platform: rawLead.channel || rawLead.source || 'WEB/CP',
    ip: rawLead.ip || rawLead.ip_address || '—',
    lat: (rawLead.lat && rawLead.lat !== '—') ? String(rawLead.lat).trim()
      : (rawLead.latitude ? String(rawLead.latitude).trim()
      : (liveDetail?.rawUser?.latitude ? String(liveDetail.rawUser.latitude).trim()
      : (application?.lat && application?.lat !== '—' ? String(application.lat).trim()
      : (application?.latitude ? String(application.latitude).trim()
      : (liveDetail?.fieldDetails?.visit?.latitude ? String(liveDetail.fieldDetails.visit.latitude).trim() : '—'))))),
    lng: (rawLead.lng && rawLead.lng !== '—') ? String(rawLead.lng).trim()
      : (rawLead.longitude ? String(rawLead.longitude).trim()
      : (liveDetail?.rawUser?.longitude ? String(liveDetail.rawUser.longitude).trim()
      : (application?.lng && application?.lng !== '—' ? String(application.lng).trim()
      : (application?.longitude ? String(application.longitude).trim()
      : (liveDetail?.fieldDetails?.visit?.longitude ? String(liveDetail.fieldDetails.visit.longitude).trim() : '—'))))),
    bankName: application?.bankName || rawLead.bank_name || rawLead.bankName || '—',
    accountNo: application?.accountNo || rawLead.account_number || rawLead.accountNo || '—',
    ifsc: application?.ifsc || rawLead.ifsc_code || rawLead.ifsc || '—',
    creditScore: rawLead.cibil_score || rawLead.cibilScore || rawLead.crif_score || 0,
    tenure: (rawLead.tenure_days || rawLead.tenureDays || rawLead.tenure || rawLead.camDetails?.tenureDays || rawLead.camDetails?.tenure_days || liveDetail?.lead?.tenure_days || liveDetail?.camDetails?.tenure_days)
      ? `${rawLead.tenure_days || rawLead.tenureDays || rawLead.tenure || rawLead.camDetails?.tenureDays || rawLead.camDetails?.tenure_days || liveDetail?.lead?.tenure_days || liveDetail?.camDetails?.tenure_days} Days`
      : '—',
    loanPurpose: rawLead.loan_purpose || rawLead.serviceLine || 'Personal',
    source: rawLead.source || '—',
    appliedDate: rawLead.date || (rawLead.created_at ? new Date(rawLead.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'),
    telecallerRemarks: rawLead.telecaller_remarks || rawLead.remarks || (rawLead.notes ? String(rawLead.notes).slice(0, 80) : '—'),
    religion: rawLead.religion || '—',
    maritalStatus: rawLead.marital_status || rawLead.maritalStatus || '—',
    fatherName: rawLead.father_name || rawLead.fatherName || '—',
    previousLoanSummary: rawLead.previousLoanSummary || null,
    // Custody officers from real database (dynamically synchronized with latest reassignments)
    officerRm: (officers.rm && officers.rm !== 'Unassigned' ? officers.rm : null) || rawLead.officerRm || rawLead.rm_name || (rawLead.assigned_to_name && /TELECALLER|TELLECALLER|CALLER|RELATIONSHIP|^RM$/i.test(String(rawLead.assigned_to_role || 'TELECALLER')) ? rawLead.assigned_to_name : null) || 'Unassigned',
    officerFi: officers.fi || rawLead.officerFi || rawLead.fi_assigned_to_name || 'Unassigned',
    officerCredit: officers.credit || rawLead.officerCredit || rawLead.credit_officer_name || rawLead.credit_assigned_to_name || 'Unassigned',
    officerSanction: officers.sanction || rawLead.officerSanction || rawLead.sanction_officer_name || 'Unassigned',
    officerAccounts: officers.accounts || rawLead.officerAccounts || 'Pending Disbursal',
    isReloan,
    cycleNumber,
  };

  const rawFollowups = Array.isArray(liveDetail?.followups)
    ? liveDetail.followups
    : Array.isArray(rawLead?.followups)
    ? rawLead.followups
    : [];
  const pendingFollowups = rawFollowups.filter((f) => (f.status || 'PENDING').toUpperCase() === 'PENDING');

  const applicantInitials = app.name && app.name !== '—'
    ? app.name.split(' ').filter(Boolean).map((n) => n[0]).slice(0, 2).join('').toUpperCase()
    : 'ID';

  const tabs = [
    { id: 'application', label: 'Application' },
    { id: 'loan_history', label: 'Loan History' },
    { id: 'documents', label: `Documents (${liveDetail?.documents?.length || 0})` },
    { id: 'personal', label: 'Personal [EDIT]' },
    { id: 'aadhaar', label: 'Aadhaar' },
    { id: 'ekyc', label: 'e-KYC' },
    { id: 'bureau', label: 'Credit Bureau' },
    { id: 'activity_logs', label: 'Activity Logs' },
  ];

  const showToast = ({ title, badge, badgeClass, icon, gradient, border, message }) => {
    if (message && /wallet|balance|recharge|insufficient/i.test(message)) {
      return;
    }
    setToast({
      title: title || 'Underwriting Action Notice',
      badge: badge || 'RECORDED',
      badgeClass: badgeClass || 'bg-emerald-400/30 text-emerald-100 border-emerald-300/30',
      icon: icon || '✓',
      gradient: gradient || 'from-[#004D40] to-[#0D9488]',
      border: border || 'border-teal-400/40',
      message: message || '',
    });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 5500);
  };

  const handleActionToast = (msg, isErr = false) => {
    if (msg && /wallet|balance|recharge|insufficient/i.test(msg)) {
      return;
    }
    if (isErr) {
      showToast({
        title: 'Underwriting Action Notice',
        badge: 'ACTION FAILED',
        badgeClass: 'bg-rose-400/30 text-rose-100 border-rose-300/30',
        icon: '⚠️',
        gradient: 'from-red-900 to-rose-950',
        border: 'border-rose-500/50',
        message: msg,
      });
    } else {
      showToast({
        title: 'Underwriting Action Recorded',
        badge: 'CONFIRMED',
        badgeClass: 'bg-emerald-400/30 text-emerald-100 border-emerald-300/30',
        icon: '✓',
        gradient: 'from-[#004D40] to-[#0D9488]',
        border: 'border-teal-400/40',
        message: msg,
      });
    }
  };

  // Log user clicks on underwriting tabs to panel_logs audit trail
  const handleTabChange = (tabId, tabLabel) => {
    setActiveTab(tabId);
    logPanelAction({
      leadId: app.dbId || app.id || rawLead.id,
      action: 'TAB_VIEW',
      remarks: `[CREDIT] Viewed ${tabLabel || tabId} Tab`,
      section: tabId,
    });
  };

  // Open single field editor modal
  const openFieldEditor = (field, label, value, type = 'text', options = null) => {
    setEditModal({ field, label, value, type, options });
    setEditInputVal(value && value !== '—' ? String(value) : '');
  };

  // Save single field directly to database
  const handleSaveField = async () => {
    if (!editModal) return;
    setIsSavingEdit(true);
    try {
      const targetId = app.dbId || app.id || rawLead.id || application?.id || application?.dbId;
      const res = await api.post(`/leads/${targetId}/update-field`, {
        field: editModal.field,
        value: editInputVal,
        dbId: targetId,
      });
      if (res.data?.success) {
        handleActionToast(`✓ Updated ${editModal.label} directly in database!`);
        setEditModal(null);
        if (res.data?.data?.detail) {
          setLiveDetail(res.data.data.detail);
        }
        await fetchSingleLead();
        window.dispatchEvent(new CustomEvent('credit:lead-updated', {
          detail: { leadId: app.leadId, dbId: app.dbId, field: editModal.field, value: editInputVal }
        }));
      } else {
        handleActionToast(res.data?.message || 'Failed to update field', true);
      }
    } catch (err) {
      handleActionToast(err.response?.data?.message || 'Error updating field', true);
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Helper to call either /take-action or /action route seamlessly
  const postLeadAction = async (payload) => {
    try {
      return await api.post(`/leads/${app.dbId || app.id}/take-action`, payload);
    } catch (err) {
      if (err.response?.status === 404) {
        return await api.post(`/leads/${app.dbId || app.id}/action`, payload);
      }
      throw err;
    }
  };

  // Take Action (Approve, Hold, Reject)
  const handleLeadAction = async (action, newStatus, successMsg) => {
    setActionLoading(true);
    try {
      const res = await postLeadAction({
        action,
        status: newStatus,
        remarks: sanctionNotes || `Action ${action} submitted by Credit Officer`,
      });
      if (res.data?.success) {
        if (action === 'FORWARD_TO_SANCTION' || action === 'SENT_TO_SANCTION' || action === 'APPROVE') {
          showToast({
            title: 'Sanction Team Notification',
            badge: 'DISPATCHED',
            badgeClass: 'bg-emerald-400/30 text-emerald-100 border-emerald-300/30',
            icon: '🚀',
            gradient: 'from-[#004D40] to-[#0D9488]',
            border: 'border-teal-400/40',
            message: `Application #${app.leadId || app.id} has been successfully approved and dispatched to the Sanction Team for sanction letter generation.`,
          });
        } else {
          handleActionToast(successMsg);
        }
        setShowApproveModal(false);
        const effectiveStatus = newStatus || res.data?.newStatus;
        if (effectiveStatus) setCurrentStatus(effectiveStatus);
        logPanelAction({
          leadId: app.dbId || app.id || rawLead.id,
          action,
          remarks: `[CREDIT] Submitted ${action} decision (New Status: ${effectiveStatus})`,
          section: 'Decision',
        });
        window.dispatchEvent(new CustomEvent('credit:lead-updated', { detail: { leadId: app.dbId || app.id || rawLead.id, newStatus: effectiveStatus } }));
        fetchSingleLead();
      } else {
        handleActionToast(res.data?.message || 'Action failed', true);
      }
    } catch (err) {
      handleActionToast(err.response?.data?.message || err.message || 'Error executing action', true);
    } finally {
      setActionLoading(false);
    }
  };

  // Resume assessment from Hold
  const handleResumeAssessment = async () => {
    setActionLoading(true);
    try {
      const res = await postLeadAction({
        action: 'SENT_TO_CREDIT',
        status: 'SENT_TO_CREDIT',
        remarks: 'Credit officer resumed assessment from Hold status',
      });
      if (res.data?.success) {
        showToast({
          title: 'Assessment Resumed',
          badge: 'ACTIVE UNDERWRITING',
          badgeClass: 'bg-emerald-400/30 text-emerald-100 border-emerald-300/30',
          icon: '▶',
          gradient: 'from-[#064E3B] to-[#047857]',
          border: 'border-emerald-400/40',
          message: `Application #${app.leadId || app.id} has been resumed from hold and restored to Active Credit Underwriting queue.`,
        });
        logPanelAction({
          leadId: app.dbId || rawLead.id || app.id,
          action: 'RESUME',
          remarks: '[CREDIT] Resumed assessment from hold status',
          section: 'Decision',
        });
        setCurrentStatus('SENT_TO_CREDIT');
        window.dispatchEvent(new CustomEvent('credit:lead-updated', { detail: { leadId: app.dbId || rawLead.id || app.id, newStatus: 'SENT_TO_CREDIT' } }));
        fetchSingleLead();
      } else {
        handleActionToast(res.data?.message || 'Failed to resume assessment', true);
      }
    } catch (err) {
      handleActionToast(err.response?.data?.message || err.message || 'Error resuming assessment', true);
    } finally {
      setActionLoading(false);
    }
  };

  // Save Notes / Remarks
  const handleSaveNotes = async () => {
    if (!sanctionNotes.trim()) return;
    setActionLoading(true);
    const noteContent = sanctionNotes.trim();
    const targetId = app.dbId || rawLead.id || app.id;
    try {
      const res = await api.post(`/leads/${targetId}/update-field`, {
        field: 'notes',
        value: noteContent,
        dbId: app.dbId || rawLead.id || null,
      });
      if (res.data?.success) {
        showToast({
          title: 'Underwriter Remarks Recorded',
          badge: 'SAVED TO DB',
          badgeClass: 'bg-cyan-400/30 text-cyan-100 border-cyan-300/30',
          icon: '📝',
          gradient: 'from-[#0F172A] via-[#1E293B] to-[#0D9488]',
          border: 'border-teal-400/40',
          message: `Underwriter remark saved to database audit log for Lead #${app.leadId || app.id}: "${noteContent.length > 50 ? noteContent.slice(0, 50) + '...' : noteContent}"`,
        });
        logPanelAction({
          leadId: targetId,
          action: 'ADD_NOTE',
          remarks: `[CREDIT] Recorded underwriter note: ${noteContent.slice(0, 120)}`,
          section: 'Notes',
        });
        setSanctionNotes('');
        fetchSingleLead();
      } else {
        handleActionToast(res.data?.message || 'Could not save notes to DB', true);
      }
    } catch (err) {
      handleActionToast(err.response?.data?.message || err.message || 'Could not save notes to DB', true);
    } finally {
      setActionLoading(false);
    }
  };

  // Open Rejection Dialog (45-Day or Permanent)
  const openRejectModal = (type = '45_DAYS') => {
    setRejectType(type);
    setRejectReasonCode('');
    setRejectCustomRemarks('');
    setShowRejectModal(true);
  };

  // Execute Rejection Action (45-Day Cool-off or Permanent Blacklist with Reason & Custom Remarks)
  const handleRejectSubmit = async () => {
    if (!rejectReasonCode) {
      handleActionToast('Please select a primary rejection reason from the list.', true);
      return;
    }
    setActionLoading(true);
    const actionName = rejectType === '45_DAYS' ? 'REJECT_45_DAYS' : 'PERMANENT_REJECT';
    try {
      const res = await postLeadAction({
        action: actionName,
        status: 'REJECTED',
        reasonCode: rejectReasonCode,
        remarks: rejectCustomRemarks.trim() || `Application rejected under ${rejectType === '45_DAYS' ? '45-Days Cool-Off' : 'Permanent Blacklist'} policy`,
        rejectionType: rejectType,
      });
      if (res.data?.success) {
        showToast({
          title: 'Application Rejected',
          badge: rejectType === '45_DAYS' ? '45-DAYS COOL-OFF' : 'PERMANENT REJECT',
          badgeClass: 'bg-rose-400/30 text-rose-100 border-rose-300/30',
          icon: '🛑',
          gradient: 'from-[#881337] to-[#9F1239]',
          border: 'border-rose-400/40',
          message: `Application #${app.leadId || app.id} marked as Rejected under ${rejectType === '45_DAYS' ? '45-Days Cool-Off' : 'Permanent Blacklist'} policy. Customer notification email queued.`,
        });
        logPanelAction({
          leadId: app.dbId || app.id || rawLead.id,
          action: actionName,
          remarks: `[CREDIT] Rejected application (${rejectType === '45_DAYS' ? '45-Days Cool-Off' : 'Permanent Blacklist'}): ${rejectReasonCode}${rejectCustomRemarks ? ` - ${rejectCustomRemarks}` : ''}`,
          section: 'Decision',
        });
        setShowRejectModal(false);
        setRejectReasonCode('');
        setRejectCustomRemarks('');
        const effectiveStatus = rejectType === 'PERMANENT' ? 'PERMANENT_REJECT' : 'REJECTED';
        setCurrentStatus(effectiveStatus);
        window.dispatchEvent(new CustomEvent('credit:lead-updated', { detail: { leadId: app.dbId || app.id || rawLead.id, newStatus: effectiveStatus } }));
        fetchSingleLead();
      } else {
        handleActionToast(res.data?.message || 'Failed to submit rejection', true);
      }
    } catch (err) {
      handleActionToast(err.response?.data?.message || err.message || 'Error executing rejection', true);
    } finally {
      setActionLoading(false);
    }
  };

  // Execute Hold Action with Selected Reason & Remarks
  const handleHoldSubmit = async () => {
    setActionLoading(true);
    const combinedRemarks = `${holdReasonCode}${holdRemarks.trim() ? ` — ${holdRemarks.trim()}` : ''}`;
    try {
      const res = await postLeadAction({
        action: 'HOLD',
        status: 'CREDIT_HOLD',
        remarks: combinedRemarks,
        reasonCode: holdReasonCode,
      });
      if (res.data?.success) {
        showToast({
          title: 'Application Placed On Hold / Pending',
          badge: 'STATUS: ON HOLD',
          badgeClass: 'bg-amber-400/30 text-amber-100 border-amber-300/30',
          icon: '⏸',
          gradient: 'from-[#78350F] to-[#B45309]',
          border: 'border-amber-400/40',
          message: `Application #${app.leadId || app.id} moved to Pending / Hold queue (${holdReasonCode}). Disbursal processing paused.`,
        });
        logPanelAction({
          leadId: app.dbId || app.id || rawLead.id,
          action: 'HOLD',
          remarks: `[CREDIT] Placed application On Hold: ${combinedRemarks}`,
          section: 'Decision',
        });
        setShowHoldModal(false);
        setHoldRemarks('');
        setCurrentStatus('CREDIT_HOLD');
        window.dispatchEvent(new CustomEvent('credit:lead-updated', { detail: { leadId: app.dbId || app.id || rawLead.id, newStatus: 'CREDIT_HOLD' } }));
        fetchSingleLead();
      } else {
        handleActionToast(res.data?.message || 'Failed to place application on hold', true);
      }
    } catch (err) {
      handleActionToast(err.response?.data?.message || err.message || 'Error executing hold action', true);
    } finally {
      setActionLoading(false);
    }
  };


  // Schedule Follow-Up & Callback Alarm
  const handleScheduleFollowup = async (e) => {
    e?.preventDefault();
    if (!followupTime) {
      handleActionToast('Please select a valid follow-up date and time.', true);
      return;
    }
    const finalPurpose =
      followupPurpose === 'Custom Reason / Other (Specify below)'
        ? (followupCustomReason.trim() || 'Custom Follow-up')
        : followupPurpose;

    if (!followupRemarks.trim()) {
      handleActionToast('Please enter follow-up remarks/notes.', true);
      return;
    }

    setFollowupSubmitting(true);
    try {
      const targetId = app.dbId || rawLead.id || app.id;
      const scheduledDate = new Date(followupTime);
      const res = await api.post(`/leads/${targetId}/followups`, {
        followup_time: scheduledDate.toISOString(),
        purpose: finalPurpose,
        remarks: followupRemarks.trim(),
        priority: followupPriority,
      });

      if (res.data?.success) {
        playNotificationSound('success');
        showToast({
          title: 'Follow-Up Scheduled Successfully',
          badge: 'ALARM SET',
          badgeClass: 'bg-teal-400/30 text-teal-100 border-teal-300/30',
          icon: '⏰',
          gradient: 'from-[#064E3B] to-[#047857]',
          border: 'border-emerald-400/40',
          message: `Follow-up set for ${new Date(followupTime).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}: ${finalPurpose}. Alarm will sound at scheduled time.`,
        });
        setShowFollowupModal(false);
        setFollowupRemarks('');
        setFollowupCustomReason('');
        fetchSingleLead();
        window.dispatchEvent(new CustomEvent('credit:followup-updated'));
      } else {
        handleActionToast(res.data?.message || 'Failed to schedule follow-up', true);
      }
    } catch (err) {
      handleActionToast(err.response?.data?.message || 'Failed to schedule follow-up', true);
    } finally {
      setFollowupSubmitting(false);
    }
  };

  // Mark Follow-up Completed
  const handleCompleteFollowup = async (followupId) => {
    try {
      await api.patch(`/leads/followups/${followupId}`, {
        status: 'COMPLETED',
        remarks: 'Marked completed by credit officer',
      });
      playNotificationSound('success');
      handleActionToast('Follow-up marked as completed!');
      fetchSingleLead();
      window.dispatchEvent(new CustomEvent('credit:followup-updated'));
    } catch (err) {
      handleActionToast('Failed to update follow-up', true);
    }
  };

  // Helper component for table row with edit pencil
  const InfoRow = ({ label, value, field, canEdit = true }) => (
    <tr className="border-b border-slate-100/80 hover:bg-slate-50/70 transition-colors">
      <td className="py-2.5 px-3 font-extrabold text-[11px] text-slate-500 uppercase tracking-wider w-[42%]">
        {label}
      </td>
      <td className="py-2.5 px-3 text-[12px] font-bold text-slate-800">
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate max-w-[280px]" title={String(value)}>
            {value || '—'}
          </span>
          {canEdit && (
            <button
              onClick={() => openFieldEditor(field, label, value)}
              className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
              title={`Edit ${label} in database`}
            >
              <Edit2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </td>
    </tr>
  );

  return (
    <div className="space-y-4">
      {/* ── Top Action & Breadcrumb Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12px] font-black text-slate-700 bg-white border border-slate-200/90 hover:bg-slate-50 transition-all shadow-2xs cursor-pointer active:scale-95"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Queue</span>
          </button>
          <button
            onClick={() => handleTabChange('activity_logs', 'Activity Logs')}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12px] font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-all shadow-2xs cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            <span>Audit Logs</span>
          </button>
          <button
            onClick={() => handleActionToast('Applicant tracking telemetry synced.')}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12px] font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-all shadow-2xs cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>Track Application</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <a
            href={`tel:${app.phone}`}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12px] font-black text-white bg-emerald-600 hover:bg-emerald-700 transition-all shadow-xs cursor-pointer"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Call Applicant</span>
          </a>
          <a
            href={`mailto:${app.email}`}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12px] font-black text-white bg-blue-600 hover:bg-blue-700 transition-all shadow-xs cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Email</span>
          </a>
          <button
            onClick={fetchSingleLead}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[12px] font-black text-white bg-indigo-600 hover:bg-indigo-700 transition-all shadow-xs cursor-pointer active:scale-95"
          >
            <RotateCw className={`w-3.5 h-3.5 ${loadingDetail ? 'animate-spin' : ''}`} />
            <span>Sync Data</span>
          </button>
        </div>
      </div>

      {/* ── Fixed Floating Action Toast Feedback (Always Visible on Screen) ── */}
      {toast && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[9999] max-w-lg w-[92%] sm:w-auto min-w-[380px] animate-in fade-in slide-in-from-top-4 duration-300 pointer-events-auto">
          <div className={`p-4 bg-gradient-to-r ${toast.gradient || 'from-[#004D40] to-[#0D9488]'} text-white rounded-2xl shadow-2xl border ${toast.border || 'border-teal-400/40'} flex items-start gap-3.5 backdrop-blur-md`}>
            <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-xs text-white flex items-center justify-center shrink-0 font-black text-xl shadow-sm border border-white/20">
              {toast.icon || '✓'}
            </div>
            <div className="flex-1 space-y-0.5 pr-2">
              <h5 className="font-black text-sm tracking-tight text-white flex items-center gap-2">
                <span>{toast.title}</span>
                {toast.badge && (
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${toast.badgeClass || 'bg-white/20 text-white border-white/30'}`}>
                    {toast.badge}
                  </span>
                )}
              </h5>
              <p className="text-xs text-white/95 font-medium leading-relaxed">
                {toast.message}
              </p>
            </div>
            <button
              onClick={() => setToast(null)}
              className="text-white/70 hover:text-white font-bold text-xs p-1 cursor-pointer rounded-lg hover:bg-white/10 transition-colors"
              title="Dismiss notification"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* ── 1. Applicant Hero Banner (Dark Navy #0A1628) ── */}
      <div className="bg-[#0A1628] rounded-3xl p-5 sm:p-6 text-white shadow-xl relative overflow-hidden border border-slate-800">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left: Pink/Purple Gradient Avatar + Identity */}
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#9333EA] to-[#DB2777] flex items-center justify-center font-black text-xl shadow-lg border border-white/20 text-white flex-shrink-0">
              {applicantInitials}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white uppercase">
                  {app.name}
                </h2>
                <span className="bg-amber-400 text-amber-950 font-black text-[10px] px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  {app.status}
                </span>
              </div>
              <div className="flex items-center gap-2.5 text-slate-300 text-xs mt-1.5 font-medium flex-wrap">
                <span className="font-mono text-slate-400">APP ID: #{app.dbId || app.id || '—'}</span>
                <span>•</span>
                <span className="font-mono text-slate-400">LEAD REF: {app.leadId}</span>
                <span>•</span>
                <span className="font-mono text-slate-400">PAN: {app.pan}</span>
                <span>•</span>
                <span>{app.phone}</span>
                <span>•</span>
                <span>{app.email}</span>
              </div>
            </div>
          </div>

          {/* Right: Requested Loan Amount & Badges */}
          <div className="flex flex-col items-start lg:items-end">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
              REQUESTED LOAN AMOUNT
            </span>
            <div className="text-2xl sm:text-3xl font-black font-mono text-white tracking-tight mt-0.5">
              {app.amount}
            </div>
            <div className="flex items-center gap-2 mt-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-950/60 border border-emerald-800/80 px-2.5 py-0.5 rounded-full">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Low Fraud Risk</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-400 bg-teal-950/60 border border-teal-800/80 px-2.5 py-0.5 rounded-full">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Clean DPD (0)</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── 2. Pre-screening FC & Stage Progression Cards ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: Pre-print FC and document checklist */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h4 className="text-[12.5px] font-black text-slate-900 tracking-tight">
              Pre-print FC and document checklist
            </h4>
            <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-md">
              Identity Verified
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-200/60">
              <span className="text-[9.5px] font-bold text-slate-400 uppercase block">PLATFORM</span>
              <span className="font-extrabold text-slate-800">{app.platform}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-200/60">
              <span className="text-[9.5px] font-bold text-slate-400 uppercase block">SOURCE</span>
              <span className="font-extrabold text-slate-800 truncate block" title={app.source}>
                {app.source}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-200/60">
              <span className="text-[9.5px] font-bold text-slate-400 uppercase block">DEVICE</span>
              <span className="font-extrabold text-slate-800 capitalize">{app.deviceType}</span>
            </div>
          </div>
        </div>

        {/* Right: Stage Progression Stepper */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs space-y-3 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
              STAGE PROGRESSION
            </span>
            <button
              onClick={() => handleTabChange('activity_logs', 'Activity Logs')}
              className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
            >
              View full audit trail
            </button>
          </div>

          {/* Stepper Steps */}
          <div className="grid grid-cols-5 gap-1 text-center">
            <div>
              <span className="text-[9px] font-bold text-slate-400 block truncate">Profile</span>
              <span className="text-[10px] font-black text-emerald-700">✓ Verified</span>
            </div>
            <div>
              <span className="text-[9px] font-bold text-slate-400 block truncate">Documents</span>
              <span className="text-[10px] font-black text-emerald-700">✓ Completed</span>
            </div>
            <div>
              <span className="text-[9px] font-bold text-slate-400 block truncate">E-KYC</span>
              <span className="text-[10px] font-black text-emerald-700">✓ Verified</span>
            </div>
            <div>
              <span className="text-[9px] font-bold text-slate-400 block truncate">Underwriting</span>
              <span className="text-[10px] font-black text-emerald-700">✓ Cleared</span>
            </div>
            <div>
              <span className="text-[9px] font-bold text-slate-400 block truncate">Credit Final</span>
              <span className="text-[10px] font-black text-blue-700 animate-pulse">● In Progress</span>
            </div>
          </div>

          <div className="p-2 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-[11px] font-medium flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-sky-600 flex-shrink-0" />
            <span>Application in Progress — Sent from E-KYC Asset Vault to Credit Underwriting queue.</span>
          </div>
        </div>
      </div>

      {/* ── 3. Lead Summary Badges Row (4 Boxes) ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
          <span className="text-[10px] font-bold text-slate-400 block uppercase">LEAD ID</span>
          <span className="font-extrabold text-slate-900 font-mono">{app.leadId}</span>
        </div>
        <div className="p-3 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
          <span className="text-[10px] font-bold text-slate-400 block uppercase">APPLICATION STATUS</span>
          <span className="font-extrabold text-teal-800 capitalize">{app.status}</span>
        </div>
        <div className="p-3 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
          <span className="text-[10px] font-bold text-slate-400 block uppercase">LOAN PURPOSE</span>
          <span className="font-extrabold text-slate-900">{app.loanPurpose}</span>
        </div>
        <div className="p-3 rounded-2xl bg-white border border-slate-200/90 shadow-2xs">
          <span className="text-[10px] font-bold text-slate-400 block uppercase">RM NAME</span>
          <span className="font-extrabold text-slate-900">{app.officerRm}</span>
        </div>
      </div>

      {/* ── 4A. Forward to Sanction Desk (Dedicated Card - Not Mixed) ── */}
      <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-white rounded-2xl p-4 sm:p-5 border-2 border-emerald-500/30 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black shadow-xs">
                🚀
              </div>
              <div>
                <h4 className="text-[13.5px] font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <span>Forward Application to Sanction Desk</span>
                  <span className="bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px] font-black px-2 py-0.5 rounded-md uppercase">
                    {app.status}
                  </span>
                </h4>
                <p className="text-[11px] text-slate-500 font-medium">
                  Credit appraisal clearance verified. Submit and forward this case directly to Sanction Officer for loan agreement and sanction letter.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {String(app.status || '').toUpperCase().includes('SANCTION') || String(app.status || '').toUpperCase().includes('APPROV') ? (
              <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black text-emerald-800 bg-emerald-100 border border-emerald-300 shadow-2xs">
                <span>✓ Application Cleared &amp; Dispatched to Sanction Desk</span>
              </div>
            ) : String(app.status || '').toUpperCase().includes('HOLD') ? (
              <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black text-amber-900 bg-amber-100 border border-amber-300 shadow-2xs">
                <span>⏸ Application On Hold (Resume in Underwriting Desk below)</span>
              </div>
            ) : String(app.status || '').toUpperCase().includes('REJECT') ? (
              <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black text-rose-800 bg-rose-100 border border-rose-300 shadow-2xs">
                <span>🛑 Application Rejected</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowApproveModal(true)}
                disabled={actionLoading}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black text-white bg-gradient-to-r from-[#004D40] to-[#0D9488] hover:from-[#00382E] hover:to-[#0A7A70] shadow-md hover:shadow-lg cursor-pointer active:scale-95 transition-all"
              >
                <Send className="w-4 h-4" />
                <span>Approve &amp; Send to Sanction Desk</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── 4B. Underwriting Decisions Desk (Hold, Rejection Center, Dispute & Remarks) ── */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2.5 border-b border-slate-100">
          <div>
            <h4 className="text-[13px] font-black text-slate-900 tracking-tight flex items-center gap-2">
              <span>Underwriting Desk &amp; Rejection Center</span>
            </h4>
            <p className="text-[11px] text-slate-400 font-medium">
              Take pool hold actions, dispute evaluations, or record 45-day temporary / permanent customer rejections.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Schedule Follow-Up & Callback Alarm Button */}
            <button
              type="button"
              onClick={openFollowupModal}
              disabled={actionLoading}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black text-teal-900 bg-teal-50 border border-teal-300 hover:bg-teal-100 cursor-pointer active:scale-95 transition-all shadow-2xs"
              title="Schedule customer follow-up reminder / callback"
            >
              <span>⏰</span>
              <span>Schedule Follow-Up</span>
            </button>

            {/* Status-aware Action Buttons: Approved vs Rejected vs Hold vs Active */}
            {String(currentStatus || rawLead?.status || app?.status || '').toUpperCase().includes('SANCTION') || String(currentStatus || rawLead?.status || app?.status || '').toUpperCase().includes('APPROV') ? (
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-black text-emerald-800 bg-emerald-50 border border-emerald-300 shadow-2xs">
                <span>✓ Application Approved &amp; Cleared for Sanction Desk</span>
              </div>
            ) : String(currentStatus || rawLead?.status || app?.status || '').toUpperCase().includes('REJECT') || String(currentStatus || rawLead?.status || app?.status || '').toUpperCase().includes('FRAUD') ? (
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-black text-rose-800 bg-rose-50 border border-rose-300 shadow-2xs">
                <span>🛑 Application Rejected:</span>
                <span className="font-semibold text-rose-900 max-w-md truncate">
                  {rawLead?.rejection_reason || app?.rejectionReason || 'Underwriting criteria not fulfilled'}
                </span>
              </div>
            ) : String(currentStatus || rawLead?.status || app?.status || '').toUpperCase().includes('HOLD') || String(currentStatus || rawLead?.status || app?.status || '').toUpperCase() === 'PENDING' ? (
              <div className="flex items-center gap-2.5 flex-wrap">
                <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-black text-amber-900 bg-amber-100 border border-amber-300 shadow-2xs">
                  <span>⏸ Application On Hold / Pending</span>
                  {(rawLead?.rejection_reason || rawLead?.notes) && (
                    <span className="font-semibold text-amber-950 max-w-xs truncate">
                      : {rawLead?.rejection_reason || rawLead?.notes}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleResumeAssessment}
                  disabled={actionLoading}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black text-teal-800 bg-teal-50 border border-teal-300 hover:bg-teal-100 cursor-pointer active:scale-95 transition-all shadow-2xs"
                  title="Resume active credit assessment"
                >
                  <span>▶</span>
                  <span>Resume Assessment</span>
                </button>
                <button
                  type="button"
                  onClick={() => openRejectModal('45_DAYS')}
                  disabled={actionLoading}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-rose-800 bg-rose-50 border border-rose-200 hover:bg-rose-100 cursor-pointer active:scale-95 transition-all"
                >
                  <span>Reject</span>
                </button>
              </div>
            ) : (
              <>
                {/* Hold Action Button */}
                <button
                  type="button"
                  onClick={() => setShowHoldModal(true)}
                  disabled={actionLoading}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black text-amber-900 bg-amber-50 border border-amber-300 hover:bg-amber-100 cursor-pointer active:scale-95 transition-all shadow-2xs"
                  title="Move application to Pending / On Hold queue"
                >
                  <span>⏸</span>
                  <span>Put On Hold / Pending</span>
                </button>

                {/* Reject (45 Days Cool-off) Button */}
                <button
                  type="button"
                  onClick={() => openRejectModal('45_DAYS')}
                  disabled={actionLoading}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black text-rose-800 bg-rose-50 border border-rose-300 hover:bg-rose-100 cursor-pointer active:scale-95 transition-all shadow-2xs"
                >
                  <span>⏳</span>
                  <span>Reject (45 Days)</span>
                </button>

                {/* Permanent Reject Button */}
                <button
                  type="button"
                  onClick={() => openRejectModal('PERMANENT')}
                  disabled={actionLoading}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black text-white bg-red-600 hover:bg-red-700 cursor-pointer active:scale-95 transition-all shadow-xs"
                >
                  <span>🛑</span>
                  <span>Permanent Reject</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Active Follow-Up & Callback Reminders */}
        {pendingFollowups.length > 0 && (
          <div className="p-3 bg-gradient-to-r from-teal-50 via-emerald-50 to-amber-50 border border-teal-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-2.5 w-2.5 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-teal-600"></span>
                </span>
                <span className="text-xs font-black uppercase text-teal-900 tracking-wider">
                  ⏰ Active Follow-Up / Callback Alarm ({pendingFollowups.length})
                </span>
              </div>
              <button
                type="button"
                onClick={openFollowupModal}
                className="text-[11px] font-bold text-teal-700 hover:text-teal-900 underline cursor-pointer"
              >
                + Add Another Follow-up
              </button>
            </div>

            <div className="space-y-1.5">
              {pendingFollowups.map((f) => {
                const isPastDue = new Date(f.followup_time).getTime() <= Date.now();
                return (
                  <div
                    key={f.id}
                    className={`p-2.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      isPastDue
                        ? 'bg-rose-50/90 border-rose-300 text-rose-950'
                        : 'bg-white/90 border-teal-200 text-slate-800'
                    }`}
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${
                            isPastDue
                              ? 'bg-rose-600 text-white animate-pulse'
                              : 'bg-teal-600 text-white'
                          }`}
                        >
                          {isPastDue ? 'DUE NOW / OVERDUE' : 'SCHEDULED'}
                        </span>
                        <span className="text-xs font-black">
                          {new Date(f.followup_time).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </span>
                        <span className="text-[11px] font-bold text-slate-600">
                          • {f.purpose}
                        </span>
                        {f.priority && (
                          <span
                            className={`text-[9.5px] font-extrabold px-1.5 py-0.2 rounded border ${
                              f.priority === 'URGENT'
                                ? 'bg-red-100 text-red-800 border-red-300'
                                : f.priority === 'HIGH'
                                ? 'bg-amber-100 text-amber-800 border-amber-300'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {f.priority}
                          </span>
                        )}
                      </div>
                      {f.remarks && (
                        <p className="text-xs text-slate-700 font-medium truncate max-w-xl">
                          {f.remarks}
                        </p>
                      )}
                      {f.officer_name && (
                        <p className="text-[10.5px] text-slate-400">
                          By {f.officer_name} ({f.officer_role || 'Credit Officer'})
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCompleteFollowup(f.id)}
                      className="self-end sm:self-center shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black text-emerald-800 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 cursor-pointer active:scale-95 transition-all"
                      title="Mark this follow-up as completed"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark Done</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Remarks Input & Submission */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={sanctionNotes}
            onChange={(e) => setSanctionNotes(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSaveNotes();
              }
            }}
            placeholder="Type underwriter remark / note and press Enter or Save Notes..."
            className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-teal-600 focus:bg-white"
          />
          <button
            type="button"
            onClick={handleSaveNotes}
            disabled={actionLoading || !sanctionNotes.trim()}
            className="px-4 py-2 rounded-xl bg-[#004D40] hover:bg-[#00382E] text-white font-bold text-xs cursor-pointer active:scale-95 transition-all whitespace-nowrap shadow-xs disabled:opacity-50"
          >
            {actionLoading ? 'Saving...' : 'Save Notes'}
          </button>
        </div>

        {/* Recorded Remarks & Notes Timeline / History */}
        {((liveDetail?.panelNotes && liveDetail.panelNotes.length > 0) || rawLead?.notes) && (
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <div className="text-[10.5px] font-black uppercase text-slate-400 tracking-wider flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <span>📝 Recorded Underwriting Remarks</span>
                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-md bg-teal-50 text-teal-700 border border-teal-200">
                  {(liveDetail?.panelNotes?.length) || 1}
                </span>
              </span>
              <span className="text-[9.5px] text-slate-400 font-medium">Synchronized across all panels</span>
            </div>
            <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1 divide-y divide-slate-100">
              {liveDetail?.panelNotes && liveDetail.panelNotes.length > 0 ? (
                liveDetail.panelNotes.slice(0, 6).map((pn, idx) => (
                  <div key={pn.id || idx} className="pt-1.5 first:pt-0 bg-slate-50/80 rounded-xl p-2.5 border border-slate-200/70 text-xs">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-1">
                      <span className="text-[#0D9488] font-black tracking-wide">
                        [{pn.panel_name || 'CREDIT'}] {pn.user_name || 'Credit Officer'}
                      </span>
                      <span className="text-slate-400 font-mono">
                        {pn.created_at ? new Date(pn.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Recent'}
                      </span>
                    </div>
                    <div className="text-slate-800 font-semibold text-[11.5px] leading-relaxed whitespace-pre-wrap">
                      {pn.note}
                    </div>
                  </div>
                ))
              ) : rawLead?.notes ? (
                <div className="bg-slate-50/80 rounded-xl p-2.5 border border-slate-200/70 text-xs">
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 mb-1">
                    <span className="text-[#0D9488] font-black">[CREDIT] Recorded Note</span>
                    <span className="text-slate-400 font-mono">Active</span>
                  </div>
                  <div className="text-slate-800 font-semibold text-[11.5px] leading-relaxed">
                    {rawLead.notes}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {/* ── 5. Lead Officer Custody Desk (5 Departments) ── */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="text-base">🏢</span>
            <span className="text-[12.5px] font-black uppercase tracking-wider text-slate-900">
              LEAD OFFICER CUSTODY DESK (5 DEPARTMENTS)
            </span>
            <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
              Interactive Custody Desk
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Active SLA Chain Sync</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          {/* RM / Telecaller Desk */}
          <div className={`p-3 rounded-xl flex flex-col justify-between transition-all ${
            String(app.status || '').toUpperCase().includes('ONBOARDING') || String(app.status || '').toUpperCase().includes('TELECALLER') || String(app.status || '').toUpperCase().includes('NEW')
              ? 'bg-blue-50/80 border-2 border-blue-400 ring-1 ring-blue-400/20 shadow-2xs'
              : 'bg-slate-50 border border-slate-200/70'
          }`}>
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[9.5px] font-bold uppercase">RM / TELECALLER ASSIGNED</span>
              <Phone className="w-3 h-3 text-slate-400" />
            </div>
            <span className="font-extrabold text-slate-900 truncate text-[12.5px]">{app.officerRm}</span>
            <div className="flex items-center justify-between mt-1 pt-1 border-t border-slate-200/60">
              <span className="text-[9.5px] text-slate-400">Calling Desk</span>
              {app.officerRm !== 'Unassigned' && (
                <span className="text-[9px] font-black text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                  ASSIGNED
                </span>
              )}
            </div>
          </div>

          {/* Field Verification (FI) Desk */}
          <div className={`p-3 rounded-xl flex flex-col justify-between transition-all ${
            String(app.status || '').toUpperCase().includes('FIELD') || String(app.status || '').toUpperCase().includes('FI_')
              ? 'bg-purple-50/80 border-2 border-purple-400 ring-1 ring-purple-400/20 shadow-2xs'
              : 'bg-slate-50 border border-slate-200/70'
          }`}>
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[9.5px] font-bold uppercase">FIELD VERIFICATION (FI)</span>
              <Phone className="w-3 h-3 text-slate-400" />
            </div>
            <span className="font-extrabold text-slate-900 truncate text-[12.5px]">{app.officerFi}</span>
            <div className="flex items-center justify-between mt-1 pt-1 border-t border-slate-200/60">
              <span className="text-[9.5px] text-slate-400">Field Appraisal</span>
              <span className={`text-[9px] font-black px-1.5 py-0.2 rounded border ${
                app.officerFi === 'Waived'
                  ? 'text-indigo-700 bg-indigo-50 border-indigo-200'
                  : app.officerFi !== 'Unassigned'
                  ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                  : 'text-slate-500 bg-slate-100 border-slate-200'
              }`}>
                {app.officerFi === 'Waived' ? 'WAIVED' : app.officerFi !== 'Unassigned' ? 'DISPATCHED' : 'PENDING'}
              </span>
            </div>
          </div>

          {/* Credit Underwriting Desk */}
          <div className="p-3 rounded-xl bg-amber-50/80 border-2 border-amber-300 ring-1 ring-amber-400/20 flex flex-col justify-between shadow-2xs">
            <div className="flex items-center justify-between text-amber-800 mb-1">
              <span className="text-[9.5px] font-black uppercase">CREDIT UNDERWRITING</span>
              <span className="text-xs">🔍</span>
            </div>
            <span className="font-extrabold text-amber-950 truncate text-[12.5px]">{app.officerCredit}</span>
            <div className="flex items-center justify-between mt-1 pt-1 border-t border-amber-200">
              <span className="text-[9.5px] font-bold text-amber-800">Status:</span>
              <span className="bg-blue-100 text-blue-900 border border-blue-200 text-[9.5px] font-black px-1.5 py-0.2 rounded uppercase">
                {app.status}
              </span>
            </div>
          </div>

          {/* Sanction Desk Lead */}
          <div className={`p-3 rounded-xl flex flex-col justify-between transition-all ${
            String(app.status || '').toUpperCase().includes('SANCTION') || String(app.status || '').toUpperCase().includes('AGREEMENT')
              ? 'bg-teal-50/80 border-2 border-teal-400 ring-1 ring-teal-400/20 shadow-2xs'
              : 'bg-slate-50 border border-slate-200/70'
          }`}>
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[9.5px] font-bold uppercase">SANCTION DESK LEAD</span>
              <Info className="w-3 h-3 text-slate-400" />
            </div>
            <span className="font-extrabold text-slate-900 truncate text-[12.5px]">{app.officerSanction}</span>
            <div className="flex items-center justify-between mt-1 pt-1 border-t border-slate-200/60">
              <span className="text-[9.5px] text-slate-400">Sanction Letter Desk</span>
              <span className={`text-[9px] font-black px-1.5 py-0.2 rounded border ${
                app.officerSanction !== 'Unassigned'
                  ? 'text-teal-800 bg-teal-50 border-teal-200'
                  : 'text-slate-500 bg-slate-100 border-slate-200'
              }`}>
                {app.officerSanction !== 'Unassigned' ? 'ACTIVE' : 'QUEUE'}
              </span>
            </div>
          </div>

          {/* Accounts & Disbursal */}
          <div className={`p-3 rounded-xl flex flex-col justify-between transition-all ${
            String(app.status || '').toUpperCase().includes('DISBURSE') || String(app.status || '').toUpperCase().includes('CLOSED')
              ? 'bg-emerald-50/80 border-2 border-emerald-400 ring-1 ring-emerald-400/20 shadow-2xs'
              : 'bg-slate-50 border border-slate-200/70'
          }`}>
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[9.5px] font-bold uppercase">ACCOUNTS &amp; DISBURSAL</span>
              <CreditCard className="w-3 h-3 text-slate-400" />
            </div>
            <span className="font-extrabold text-slate-900 truncate text-[12.5px]">{app.officerAccounts}</span>
            <div className="flex items-center justify-between mt-1 pt-1 border-t border-slate-200/60">
              <span className="text-[9.5px] text-slate-400">Payout Treasury</span>
              <span className={`text-[9px] font-black px-1.5 py-0.2 rounded border ${
                app.officerAccounts.includes('Disbursed') || app.officerAccounts.includes('Ready')
                  ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                  : 'text-slate-500 bg-slate-100 border-slate-200'
              }`}>
                {app.officerAccounts.includes('Disbursed') ? 'SETTLED' : app.officerAccounts.includes('Ready') ? 'READY' : 'PENDING'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── 6. Repeat / Reloan Applicant Notification Banner (Yellow Alert Box) ── */}
      {app.isReloan ? (
        <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50/80 to-amber-50/60 p-4 shadow-2xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-200/80">
            <div className="flex items-center gap-2">
              <span className="text-base">⚡</span>
              <h3 className="text-[13px] font-black text-amber-950 uppercase tracking-tight">
                REPEAT APPLICANT (CYCLE #{app.cycleNumber}) — DPD VERIFICATION ANALYZED
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300">
                Prior 100% Repayment
              </span>
            </div>
            <div className="px-2.5 py-0.5 rounded-lg text-[10.5px] font-black bg-white text-amber-900 border border-amber-300 shadow-2xs">
              Next Cycle: R{app.cycleNumber} (Upon Loan Clearance)
            </div>
          </div>

          <p className="text-[12px] text-amber-900 leading-relaxed font-medium">
            <span className="font-black text-rose-700 mr-1.5">⚠️ MANDATORY UNDERWRITER APPROVAL:</span>
            {app.previousLoanSummary || `Prior loan was repaid in full with zero DPD. Enhanced credit limit approved up to ${app.amount} based on verified repayment record. All prior loans settled without default. Re-appraised based on increased monthly income.`}
          </p>

          <div className="pt-2 border-t border-amber-200/70 flex flex-wrap items-center gap-2 text-[10.5px]">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white text-amber-900 font-bold border border-amber-200">
              <span>📍</span> Physical Residence Visit Required
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white text-amber-900 font-bold border border-amber-200">
              <span>🏢</span> Office / Employer Check Required
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white text-amber-900 font-bold border border-amber-200">
              <span>🤳</span> Mandatory Face-Match Verification
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white text-amber-900 font-bold border border-amber-200">
              <span>🚫</span> Zero Prior Clearance on File
            </span>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50/80 to-rose-50/60 p-4 shadow-2xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-amber-200/80">
            <div className="flex items-center gap-2">
              <span className="text-base">🛡️</span>
              <h3 className="text-[13px] font-black text-amber-950 uppercase tracking-tight">
                FRESH APPLICANT (CYCLE R0 - HIGH VERIFICATION SCRUTINY)
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300">
                First-Time Borrower
              </span>
            </div>
            <div className="px-2.5 py-0.5 rounded-lg text-[10.5px] font-black bg-white text-amber-900 border border-amber-300 shadow-2xs">
              Next Cycle: R1 (Upon Loan Clearance)
            </div>
          </div>

          <p className="text-[12px] text-amber-900 leading-relaxed font-medium">
            <span className="font-black text-rose-700 mr-1.5">⚠️ MANDATORY CREDIT APPRAISAL:</span>
            First-time borrower with zero prior loan clearance on record. Complete physical residence verification, official work address check, selfie face-match, and negative list checks are mandatory before approval.
          </p>

          <div className="pt-2 border-t border-amber-200/70 flex flex-wrap items-center gap-2 text-[10.5px]">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white text-amber-900 font-bold border border-amber-200">
              <span>📍</span> Physical Residence Visit Required
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white text-amber-900 font-bold border border-amber-200">
              <span>🏢</span> Office / Employer Check Required
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white text-amber-900 font-bold border border-amber-200">
              <span>🤳</span> Biometric Face-Match Verification
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white text-amber-900 font-bold border border-amber-200">
              <span>🚫</span> Zero Prior Clearance on File
            </span>
          </div>
        </div>
      )}

      {/* ── 7. Segmented Underwriting Navigation Tabs ── */}
      <div className="bg-white/90 p-1.5 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
        <button className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer rounded-lg hover:bg-slate-100 transition-colors">
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none py-0.5 flex-1 px-1">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id, tab.label)}
                className={`px-3.5 py-1.5 text-[12px] font-extrabold rounded-xl transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-gradient-to-r from-[#004D40] to-[#065F46] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button className="p-1.5 text-slate-400 hover:text-slate-600 cursor-pointer rounded-lg hover:bg-slate-100 transition-colors">
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* ── 8. Tab Content Views ── */}
      {activeTab === 'loan_history' ? (
        <LoanHistoryTab
          lead={app}
          rawLead={rawLead}
          liveDetail={liveDetail}
          onReload={fetchSingleLead}
          onEditField={openFieldEditor}
        />
      ) : activeTab === 'documents' ? (
        <DocumentsTab
          applicantName={app.name}
          leadId={app.leadId}
          dbId={app.dbId || rawLead.id || application?.dbId || application?.id}
          userId={app.userId || rawLead.user_id || application?.userId}
          amount={app.amount}
          pan={app.pan}
          customerEmail={
            app.email && app.email !== '—'
              ? app.email
              : rawLead?.email && rawLead.email !== '—'
              ? rawLead.email
              : liveDetail?.rawUser?.email || ''
          }
          customerMobile={
            app.phone && app.phone !== '—'
              ? app.phone
              : rawLead?.phone || rawLead?.mobile || ''
          }
          initialDocuments={liveDetail?.documents || []}
          onReload={fetchSingleLead}
        />
      ) : activeTab === 'personal' ? (
        <PersonalTab
          lead={app}
          rawLead={rawLead}
          liveDetail={liveDetail}
          documents={liveDetail?.documents || []}
          onReload={fetchSingleLead}
          onEditField={openFieldEditor}
        />
      ) : activeTab === 'aadhaar' ? (
        <AadhaarTab
          lead={app}
          rawLead={rawLead}
          liveDetail={liveDetail}
          documents={liveDetail?.documents || []}
          onReload={fetchSingleLead}
          onEditField={openFieldEditor}
        />
      ) : activeTab === 'ekyc' ? (
        <EkycTab
          lead={app}
          rawLead={rawLead}
          liveDetail={liveDetail}
          onReload={fetchSingleLead}
          onEditField={openFieldEditor}
        />
      ) : activeTab === 'bureau' ? (
        <CreditBureauTab
          lead={app}
          rawLead={rawLead}
          liveDetail={liveDetail}
          creditReport={liveDetail?.creditReport}
          onReload={fetchSingleLead}
          onEditField={openFieldEditor}
        />
      ) : activeTab === 'activity_logs' ? (
        <ActivityLogsTab
          lead={app}
          rawLead={rawLead}
          liveDetail={liveDetail}
          logs={liveDetail?.logs || logs}
          onReload={fetchSingleLead}
        />
      ) : (
        /* Default: Application Tab View (Matches Screenshot Pixel for Pixel) */
        <div className="space-y-4">
          {/* 4 Stat Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 block uppercase">LOAN AMOUNT</span>
              <div className="text-lg font-black text-slate-900 font-mono mt-0.5">{app.amount}</div>
              <span className="text-[9.5px] text-slate-400">Full Requested Principal</span>
            </div>
            <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 block uppercase">LEAD STATUS</span>
              <div className="text-lg font-black text-teal-800 capitalize mt-0.5">{app.status}</div>
              <span className="text-[9.5px] text-slate-400">Underwriting Queue Active</span>
            </div>
            <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-2xs relative group">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400 block uppercase">TENURE</span>
                {openFieldEditor && (
                  <button
                    type="button"
                    onClick={() => openFieldEditor('tenure_days', 'Loan Tenure (Days)', app.tenure !== '—' ? parseInt(app.tenure, 10) : '', 'number')}
                    className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-0.5 rounded cursor-pointer transition-colors"
                    title="Edit Tenure Days in database"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                )}
              </div>
              <div className="text-lg font-black text-slate-900 font-mono mt-0.5">{app.tenure}</div>
              <span className="text-[9.5px] text-slate-400">Flexible Repayment Schedule</span>
            </div>
            <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-2xs">
              <span className="text-[10px] font-bold text-slate-400 block uppercase">CREDIT SCORE / BUREAU</span>
              <div className="text-lg font-black text-slate-900 font-mono mt-0.5">
                {app.creditScore > 0 ? app.creditScore : '—'}
              </div>
              <span className="text-[9.5px] text-slate-400">Bureau Pulled &amp; Verified</span>
            </div>
          </div>

          {/* ── 2-Column Application & Borrower Information Tables ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left Column: Application Information */}
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-teal-700" />
                  <h3 className="font-black text-[13.5px] text-slate-900 uppercase tracking-tight">
                    Application Information
                  </h3>
                </div>
                <button
                  onClick={() => setCollapseAppInfo(!collapseAppInfo)}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 px-2 py-0.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  {collapseAppInfo ? 'Expand' : 'Collapse'}
                </button>
              </div>

              {!collapseAppInfo && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <tbody>
                      <InfoRow label="APPLICATION STATUS" value={app.status} field="status" />
                      <InfoRow label="LEAD REFERENCE ID" value={app.leadId} field="lead_number" />
                      <InfoRow label="ADMINISTRATION REF" value={`ADM-${app.id || '—'}`} field="id" canEdit={false} />
                      <InfoRow label="LOAN AMOUNT" value={app.amount} field="requested_amount" />
                      <InfoRow label="LOAN PURPOSE" value={app.loanPurpose} field="loan_purpose" />
                      <InfoRow label="TELECALLER REMARKS" value={app.telecallerRemarks} field="remarks" />
                      <InfoRow label="CITY" value={app.city} field="city" />
                      <InfoRow label="STATE" value={app.state} field="state" />
                      <InfoRow label="PINCODE" value={app.pincode} field="pincode" />
                      <InfoRow label="GENDER" value={app.gender} field="gender" />
                      <InfoRow label="ADDRESS LINE 1" value={app.addressLine1} field="address" />
                      <InfoRow label="RESIDENCE TYPE" value={app.residenceType} field="residence_type" />
                      <InfoRow label="EMAIL" value={app.email} field="email" />
                      <InfoRow label="ADDRESS" value={app.address} field="address" />
                      <InfoRow label="OFFICIAL EMAIL ID" value={app.workEmail} field="official_email" />
                      <InfoRow label="LEAD SOURCE" value={app.source} field="source" />
                      <InfoRow label="APPLIED DATE" value={app.appliedDate} field="applied_on" canEdit={false} />
                      <InfoRow label="STAGE" value={app.status} field="status" />
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Right Column: Borrower Information */}
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Building className="w-4 h-4 text-emerald-700" />
                  <h3 className="font-black text-[13.5px] text-slate-900 uppercase tracking-tight">
                    Borrower Information
                  </h3>
                </div>
                <button
                  onClick={() => setCollapseBorrowerInfo(!collapseBorrowerInfo)}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 px-2 py-0.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  {collapseBorrowerInfo ? 'Expand' : 'Collapse'}
                </button>
              </div>

              {!collapseBorrowerInfo && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <tbody>
                      <InfoRow label="FIRST NAME (AS PER PAN)" value={app.name} field="name" />
                      <InfoRow label="APPLICANT SURNAME" value={app.lastName} field="last_name" />
                      <InfoRow label="CIF NUMBER (ID)" value={app.userId || app.id || '—'} field="user_id" canEdit={false} />
                      <InfoRow label="TITLE" value={app.title} field="title" />
                      <InfoRow label="PAN NUMBER" value={app.pan} field="pan_number" />
                      <InfoRow label="AADHAAR NO" value={app.aadhaar} field="aadhaar_number" />
                      <InfoRow label="CURRENT RESIDENTIAL ADDRESS" value={app.address} field="address" />
                      <InfoRow label="CITY" value={app.city} field="city" />
                      <InfoRow label="RELIGION" value={app.religion} field="religion" />
                      <InfoRow label="MARITAL STATUS" value={app.maritalStatus} field="marital_status" />
                      <InfoRow label="FATHER'S NAME" value={app.fatherName} field="father_name" />
                      <InfoRow label="MOBILE NUMBER" value={app.phone} field="mobile" />
                      <InfoRow label="COMPANY / EMPLOYER" value={app.employer} field="employer_name" />
                      <InfoRow label="EXPERIENCE" value={app.experience} field="experience" />
                      <InfoRow label="DEVICE MODEL" value={app.deviceModel} field="device_model" />
                      <InfoRow label="DEVICE TYPE" value={app.deviceType} field="device_type" />
                      <InfoRow label="NET MONTHLY SALARY" value={app.salary} field="monthly_income" />
                      <InfoRow label="IP ADDRESS" value={app.ip} field="ip_address" />
                      <InfoRow label="STATUS" value={app.status} field="status" />
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* ── 9. Customer Location Maps Section ── */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs space-y-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-rose-600" />
                <div>
                  <h4 className="font-black text-[13.5px] text-slate-900">Customer Location Maps</h4>
                  <p className="text-[10.5px] text-slate-400 font-medium">
                    Interactive customer geo-location and registered address coordinates on Google Maps.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setHideMap(!hideMap)}
                  className="px-3 py-1 rounded-xl text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  {hideMap ? 'Show' : 'Hide'}
                </button>
                <a
                  href={app.lat !== '—' ? `https://www.google.com/maps?q=${app.lat},${app.lng}` : `https://www.google.com/maps?q=${encodeURIComponent(app.city && app.city !== '—' ? `${app.city}, India` : 'India')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 px-3 py-1 rounded-xl text-[11px] font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-2xs cursor-pointer"
                >
                  <span>Open in App</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            {!hideMap && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2">
                {/* Coordinates & Geocoded Address - 5 columns */}
                <div className="lg:col-span-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                      LOCATION COORDINATES
                    </span>
                    <span className={`${app.lat !== '—' && app.lng !== '—' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'} border text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1`}>
                      {app.lat !== '—' && app.lng !== '—' ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span>Verified GPS</span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-3 h-3 text-amber-600" />
                          <span>Pending Telemetry</span>
                        </>
                      )}
                    </span>
                  </div>

                  {/* Lat & Long Cards */}
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-blue-300 transition-colors relative group">
                      <div className="flex items-center justify-between">
                        <span className="text-[9.5px] text-slate-400 font-sans font-bold">LATITUDE</span>
                        <button
                          type="button"
                          onClick={() => openFieldEditor('latitude', 'Customer Latitude (GPS)', app.lat !== '—' ? app.lat : '', 'text')}
                          className="text-slate-400 hover:text-blue-600 p-0.5 cursor-pointer"
                          title="Edit Latitude directly in database"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="font-bold text-slate-800 text-[13px] block mt-0.5">{app.lat}</span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-blue-300 transition-colors relative group">
                      <div className="flex items-center justify-between">
                        <span className="text-[9.5px] text-slate-400 font-sans font-bold">LONGITUDE</span>
                        <button
                          type="button"
                          onClick={() => openFieldEditor('longitude', 'Customer Longitude (GPS)', app.lng !== '—' ? app.lng : '', 'text')}
                          className="text-slate-400 hover:text-blue-600 p-0.5 cursor-pointer"
                          title="Edit Longitude directly in database"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="font-bold text-slate-800 text-[13px] block mt-0.5">{app.lng}</span>
                    </div>
                  </div>

                  {/* Geocoded Address Card */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 font-medium leading-relaxed">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[9.5px] text-slate-400 font-bold uppercase">
                        GEOCODED ADDRESS
                      </span>
                      <button
                        type="button"
                        onClick={() => openFieldEditor('current_address', 'Residential Geocoded Address', app.address !== '—' ? app.address : '', 'textarea')}
                        className="text-slate-400 hover:text-blue-600 p-0.5 cursor-pointer flex items-center gap-1 text-[10px]"
                        title="Edit Address directly in database"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    </div>
                    <div className="text-[12px] font-semibold text-slate-800 break-words">
                      {app.address}
                    </div>
                  </div>

                  {/* Quick Coordinates Action Bar */}
                  {app.lat !== '—' && app.lng !== '—' && (
                    <div className="flex items-center gap-2 pt-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(`${app.lat}, ${app.lng}`);
                          setCopiedCoords(true);
                          setTimeout(() => setCopiedCoords(false), 2000);
                        }}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer transition-colors"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedCoords ? 'Copied!' : 'Copy Coords'}</span>
                      </button>
                      <a
                        href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${app.lat},${app.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold cursor-pointer transition-colors"
                      >
                        <Navigation className="w-3 h-3" />
                        <span>Street View 🧭</span>
                      </a>
                    </div>
                  )}
                </div>

                {/* Interactive Map Box - 7 columns */}
                <div className="lg:col-span-7 flex flex-col rounded-2xl border border-slate-300 overflow-hidden bg-slate-100 shadow-xs">
                  {/* Map Header Toolbar with Map View / Satellite View / Hybrid Switcher & Zoom */}
                  <div className="flex flex-wrap items-center justify-between px-3 py-2 bg-slate-900 text-white text-xs gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">VIEW:</span>
                      <button
                        type="button"
                        onClick={() => setMapMode('m')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                          mapMode === 'm'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        <span>🗺️ Map</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapMode('k')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                          mapMode === 'k'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        <span>🛰️ Satellite</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapMode('h')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                          mapMode === 'h'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        <span>🌐 Hybrid</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Zoom Controls */}
                      <div className="flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700">
                        <button
                          type="button"
                          onClick={() => setMapZoom((z) => Math.max(z - 1, 10))}
                          className="px-2 py-0.5 text-slate-300 hover:text-white font-bold cursor-pointer text-xs"
                          title="Zoom Out"
                        >
                          –
                        </button>
                        <span className="text-[10px] font-mono px-1.5 text-slate-300 font-bold">{mapZoom}z</span>
                        <button
                          type="button"
                          onClick={() => setMapZoom((z) => Math.min(z + 1, 20))}
                          className="px-2 py-0.5 text-slate-300 hover:text-white font-bold cursor-pointer text-xs"
                          title="Zoom In"
                        >
                          +
                        </button>
                      </div>

                      <a
                        href={app.lat !== '—' && app.lng !== '—' ? `https://www.google.com/maps?q=${app.lat},${app.lng}&t=${mapMode}&z=${mapZoom}` : `https://www.google.com/maps?q=${encodeURIComponent(app.city && app.city !== '—' ? `${app.city}, India` : 'India')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center gap-1 cursor-pointer"
                        title="Open full interactive map on Google Maps in new tab"
                      >
                        <span>External Maps</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    </div>
                  </div>

                  {/* Interactive Map Iframe Container */}
                  <div className="relative w-full h-72 sm:h-80 bg-slate-200">
                    <iframe
                      title="Customer Google Location Map"
                      className="w-full h-full border-0"
                      src={`https://maps.google.com/maps?q=${
                        app.lat !== '—' && app.lng !== '—'
                          ? `${app.lat},${app.lng}`
                          : encodeURIComponent(
                              (app.address && app.address !== '—' ? `${app.address}, ` : '') +
                                (app.city && app.city !== '—' ? `${app.city}, ` : '') +
                                'India'
                            )
                      }&t=${mapMode}&z=${mapZoom}&output=embed`}
                      loading="lazy"
                      allowFullScreen
                    />
                  </div>

                  {/* Bottom Map Status Bar */}
                  <div className="px-3 py-1.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between text-[10.5px] text-slate-500 font-medium">
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
                      <span>
                        Active Mode:{' '}
                        <strong className="text-slate-800">
                          {mapMode === 'm' ? 'Roadmap (Standard)' : mapMode === 'k' ? 'Satellite (Aerial Photography)' : 'Hybrid (Satellite + Street Labels)'}
                        </strong>
                      </span>
                    </span>
                    <span>
                      Pin: <strong className="font-mono text-slate-700">{app.lat !== '—' && app.lng !== '—' ? `${app.lat}, ${app.lng}` : (app.city || 'India')}</strong>
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ── 10. Application Log History Section ── */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-2xs space-y-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-700" />
                <h4 className="font-black text-[13.5px] text-slate-900 uppercase tracking-tight">
                  Application Log History
                </h4>
                <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  {logs.length} logs
                </span>
              </div>
              <button
                onClick={() => window.print()}
                className="px-3 py-1 rounded-xl text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer flex items-center gap-1"
              >
                <Printer className="w-3 h-3" />
                <span>Print</span>
              </button>
            </div>

            {logs.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                No audit logs recorded for this application yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-400 font-black uppercase bg-slate-50">
                      <th className="py-2.5 px-3">LOG DATE</th>
                      <th className="py-2.5 px-3">ACTION</th>
                      <th className="py-2.5 px-3">PERFORMED BY</th>
                      <th className="py-2.5 px-3">STATUS</th>
                      <th className="py-2.5 px-3">DETAILS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((l, idx) => (
                      <tr key={l.id || idx} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2.5 px-3 font-mono font-medium text-slate-600 whitespace-nowrap">
                          {l.created_at ? new Date(l.created_at).toLocaleString('en-IN') : '—'}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          <span className="flex items-center gap-1.5">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                l.action === 'APPROVE' || l.action === 'CREDIT_APPROVE'
                                  ? 'bg-emerald-500'
                                  : l.action === 'REJECT'
                                  ? 'bg-rose-500'
                                  : 'bg-blue-600'
                              }`}
                            ></span>
                            <span>{l.action || '—'}</span>
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-black uppercase border mr-1.5 ${
                              String(l.panel_name || '').toUpperCase() === 'TELECALLER'
                                ? 'bg-amber-100 text-amber-900 border-amber-200'
                                : String(l.panel_name || '').toUpperCase() === 'SANCTION'
                                ? 'bg-purple-100 text-purple-900 border-purple-200'
                                : String(l.panel_name || '').toUpperCase() === 'ADMIN'
                                ? 'bg-rose-100 text-rose-900 border-rose-200'
                                : String(l.panel_name || '').toUpperCase() === 'FIELD'
                                ? 'bg-blue-100 text-blue-900 border-blue-200'
                                : 'bg-teal-100 text-teal-900 border-teal-200'
                            }`}
                          >
                            {l.panel_name || 'CREDIT'}
                          </span>
                          <span className="font-bold text-slate-800">{l.user_name || 'Officer'}</span>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-600">
                          {l.new_status || 'COMPLETED'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 font-medium">
                          {l.remarks || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Single Field Inline Edit Modal ── */}
      {editModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-teal-100 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-black text-sm text-slate-900 uppercase tracking-tight">
                Edit {editModal.label}
              </h3>
              <button
                onClick={() => setEditModal(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                {editModal.label} Value
              </label>
              {editModal.type === 'textarea' ? (
                <textarea
                  value={editInputVal}
                  onChange={(e) => setEditInputVal(e.target.value)}
                  rows={3}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 font-bold focus:border-teal-600 outline-none resize-none"
                  autoFocus
                />
              ) : editModal.options && Array.isArray(editModal.options) ? (
                <select
                  value={editInputVal}
                  onChange={(e) => setEditInputVal(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 font-bold focus:border-teal-600 outline-none bg-white cursor-pointer"
                  autoFocus
                >
                  <option value="">Select {editModal.label}...</option>
                  {editModal.options.map((opt) => {
                    const val = typeof opt === 'object' ? opt.value : opt;
                    const lbl = typeof opt === 'object' ? opt.label : opt;
                    return (
                      <option key={val} value={val}>
                        {lbl}
                      </option>
                    );
                  })}
                </select>
              ) : (
                <input
                  type={editModal.type || 'text'}
                  value={editInputVal}
                  onChange={(e) => setEditInputVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveField();
                  }}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 font-bold focus:border-teal-600 outline-none"
                  autoFocus
                />
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setEditModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveField}
                disabled={isSavingEdit}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#004D40] hover:bg-[#00382E] shadow-sm cursor-pointer disabled:opacity-50"
              >
                {isSavingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save to Database</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Confirmation Modal for Approval ── */}
      {showApproveModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl border border-teal-100 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-black text-lg text-slate-900">
                Confirm Credit Approval &amp; Forward
              </h3>
              <button
                onClick={() => setShowApproveModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-600">
              You are approving loan case <b className="text-slate-900">{app.leadId}</b> ({app.name}) for{' '}
              <b className="text-emerald-700">{app.amount}</b>. The case will be immediately forwarded to the Sanction Officer.
            </p>

            <div>
              <label className="block text-[10.5px] font-bold text-slate-600 uppercase mb-1">
                Underwriter Clearance Notes
              </label>
              <textarea
                rows={3}
                value={sanctionNotes}
                onChange={(e) => setSanctionNotes(e.target.value)}
                placeholder="Enter underwriter clearance notes..."
                className="w-full border border-slate-200 rounded-xl p-2.5 text-xs text-slate-800 outline-none focus:border-teal-600"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowApproveModal(false)}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleLeadAction(
                    'CREDIT_APPROVE',
                    'SENT_TO_SANCTION',
                    `Application #${app.leadId} has been successfully approved and dispatched to the Sanction Team for sanction letter generation.`
                  )
                }
                disabled={actionLoading}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#004D40] hover:bg-[#00382E] shadow-sm cursor-pointer disabled:opacity-50"
              >
                {actionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Approval &amp; Forward →</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Rejection Modal (45 Days vs Permanent with Reason Selector & Custom Remarks) ── */}
      {showRejectModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl border border-rose-100 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="text-xl">⛔</span>
                <div>
                  <h3 className="font-black text-base text-slate-900">
                    Reject Loan Application — #{app.leadId}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-medium">
                    Applicant: <strong className="text-slate-700">{app.name}</strong> • Requested Amount: <strong className="text-slate-700">{app.amount}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer text-base font-bold p-1"
              >
                ✕
              </button>
            </div>

            {/* Rejection Type Switcher (45 Days vs Permanent) */}
            <div>
              <label className="block text-[10.5px] font-black uppercase text-slate-400 tracking-wider mb-1.5">
                SELECT REJECTION SEVERITY TYPE *
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRejectType('45_DAYS')}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    rejectType === '45_DAYS'
                      ? 'border-amber-400 bg-amber-50/80 ring-2 ring-amber-400/30'
                      : 'border-slate-200 bg-slate-50 hover:bg-slate-100/80'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-black text-amber-950">
                    <span>⏳</span>
                    <span>45 Days Cool-Off</span>
                  </div>
                  <p className="text-[10.5px] text-amber-800 font-medium mt-1 leading-tight">
                    Temporary rejection. Customer will be eligible to re-apply after 45 days.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setRejectType('PERMANENT')}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    rejectType === 'PERMANENT'
                      ? 'border-red-500 bg-red-50/80 ring-2 ring-red-500/30'
                      : 'border-slate-200 bg-slate-50 hover:bg-slate-100/80'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-black text-red-950">
                    <span>🛑</span>
                    <span>Permanent Reject</span>
                  </div>
                  <p className="text-[10.5px] text-red-800 font-medium mt-1 leading-tight">
                    Permanent blacklist. Blocks applicant permanently due to fraud or severe policy breach.
                  </p>
                </button>
              </div>
            </div>

            {/* Predefined Reason Dropdown */}
            <div>
              <label className="block text-[10.5px] font-black uppercase text-slate-400 tracking-wider mb-1">
                PRIMARY REJECTION REASON *
              </label>
              <select
                value={rejectReasonCode}
                onChange={(e) => setRejectReasonCode(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-red-500 focus:bg-white"
              >
                <option value="">-- Choose Rejection Reason --</option>
                {REJECTION_REASONS.map((reason, idx) => (
                  <option key={idx} value={reason}>
                    {reason}
                  </option>
                ))}
              </select>
            </div>

            {/* Custom Remarks */}
            <div>
              <label className="block text-[10.5px] font-black uppercase text-slate-400 tracking-wider mb-1">
                CUSTOM UNDERWRITING REMARKS (AUDIT LOG ENTRY)
              </label>
              <textarea
                value={rejectCustomRemarks}
                onChange={(e) => setRejectCustomRemarks(e.target.value)}
                placeholder="Enter detailed reason / observations for rejecting this application (e.g. DTI ratio exceeded 70%, payslip tampered, employer unverifiable on MCA)..."
                rows={3}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs text-slate-800 outline-none focus:border-red-500 focus:bg-white leading-relaxed"
              />
            </div>

            {/* Warning banner */}
            <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                This decision will update the live status to <b>REJECTED</b> and log an immutable entry in the audit history under your officer account.
              </div>
            </div>

            {/* Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRejectSubmit}
                disabled={actionLoading || !rejectReasonCode}
                className={`flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-black text-white cursor-pointer transition-all shadow-sm disabled:opacity-50 ${
                  rejectType === '45_DAYS'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {actionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {rejectType === '45_DAYS' ? 'Confirm 45-Days Rejection' : 'Confirm Permanent Rejection'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ── Hold / Pending Modal (Reason Selector & Underwriter Remarks) ── */}
      {showHoldModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-lg w-full shadow-2xl border border-amber-100 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="text-xl">⏸</span>
                <div>
                  <h3 className="font-black text-base text-slate-900">
                    Put Application On Hold / Pending — #{app.leadId}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-medium">
                    Applicant: <strong className="text-slate-700">{app.name}</strong> • Amount: <strong className="text-slate-700">{app.amount}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHoldModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer text-base font-bold p-1"
              >
                ✕
              </button>
            </div>

            {/* Hold Reason Dropdown */}
            <div>
              <label className="block text-[10.5px] font-black uppercase text-slate-400 tracking-wider mb-1.5">
                PRIMARY REASON FOR HOLD *
              </label>
              <select
                value={holdReasonCode}
                onChange={(e) => setHoldReasonCode(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800 font-bold outline-none focus:border-amber-600 focus:bg-white"
              >
                {HOLD_REASONS.map((r, i) => (
                  <option key={i} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            {/* Hold Custom Remarks */}
            <div>
              <label className="block text-[10.5px] font-black uppercase text-slate-400 tracking-wider mb-1.5">
                CUSTOM UNDERWRITING REMARKS (AUDIT LOG ENTRY)
              </label>
              <textarea
                value={holdRemarks}
                onChange={(e) => setHoldRemarks(e.target.value)}
                placeholder="Enter remarks explaining what customer or officer needs to provide before resuming (e.g. Awaiting 3-month salary slip from customer, called at 2 PM)..."
                rows={3}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs text-slate-800 outline-none focus:border-amber-500 focus:bg-white leading-relaxed"
              />
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-2.5 text-amber-900 text-xs">
              <span className="text-base shrink-0">⚠️</span>
              <div>
                This decision will move the application to the <b>Pending / Hold</b> queue and record an immutable audit log entry.
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowHoldModal(false)}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleHoldSubmit}
                disabled={actionLoading}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-black text-white bg-amber-600 hover:bg-amber-700 cursor-pointer transition-all shadow-sm disabled:opacity-50"
              >
                {actionLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Put On Hold</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Follow-Up & Callback Alarm Modal ── */}
      {showFollowupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center text-lg shadow-2xs">
                  ⏰
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">
                    Schedule Customer Follow-Up &amp; Callback Alarm
                  </h3>
                  <p className="text-[11px] text-slate-400 font-semibold">
                    Lead: {app.leadId} • {app.name} ({app.phone})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowFollowupModal(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleScheduleFollowup} className="space-y-3.5">
              {/* Follow-up Purpose / Reason */}
              <div>
                <label className="block text-[10.5px] font-black uppercase text-slate-500 tracking-wider mb-1">
                  Follow-Up Purpose / Reason *
                </label>
                <select
                  value={followupPurpose}
                  onChange={(e) => setFollowupPurpose(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-teal-600 focus:bg-white cursor-pointer"
                >
                  {FOLLOWUP_PURPOSES.map((p, idx) => (
                    <option key={idx} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              {/* Custom Reason Field if "Custom Reason / Other" selected */}
              {followupPurpose === 'Custom Reason / Other (Specify below)' && (
                <div>
                  <label className="block text-[10.5px] font-black uppercase text-teal-700 tracking-wider mb-1">
                    Specify Custom Follow-up Reason *
                  </label>
                  <input
                    type="text"
                    required
                    value={followupCustomReason}
                    onChange={(e) => setFollowupCustomReason(e.target.value)}
                    placeholder="Enter custom callback reason (e.g. Salary credited on 7th, call back at 4 PM)..."
                    className="w-full bg-teal-50/50 border border-teal-300 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
                  />
                </div>
              )}

              {/* Quick Time Selection Chips */}
              <div>
                <label className="block text-[10.5px] font-black uppercase text-slate-500 tracking-wider mb-1.5">
                  Quick Time Selection
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setQuickFollowupMinutes(30)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 cursor-pointer active:scale-95 transition-all"
                  >
                    +30 Mins
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickFollowupMinutes(60)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 cursor-pointer active:scale-95 transition-all"
                  >
                    +1 Hour
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickFollowupMinutes(120)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 cursor-pointer active:scale-95 transition-all"
                  >
                    +2 Hours
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickFollowupMinutes(240)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 cursor-pointer active:scale-95 transition-all"
                  >
                    +4 Hours
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpecificFollowup(1, 11, 0)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 cursor-pointer active:scale-95 transition-all"
                  >
                    Tomorrow 11 AM
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpecificFollowup(1, 15, 0)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 cursor-pointer active:scale-95 transition-all"
                  >
                    Tomorrow 3 PM
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpecificFollowup(2, 11, 0)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 cursor-pointer active:scale-95 transition-all"
                  >
                    Day After 11 AM
                  </button>
                </div>
              </div>

              {/* Exact Follow-up Date & Time */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10.5px] font-black uppercase text-slate-500 tracking-wider mb-1">
                    Follow-Up Date &amp; Time *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={followupTime}
                    onChange={(e) => setFollowupTime(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-black uppercase text-slate-500 tracking-wider mb-1">
                    Priority Level
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    {['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((pri) => (
                      <button
                        key={pri}
                        type="button"
                        onClick={() => setFollowupPriority(pri)}
                        className={`py-2 rounded-xl text-[10px] font-black transition-all cursor-pointer border ${
                          followupPriority === pri
                            ? pri === 'URGENT'
                              ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                              : pri === 'HIGH'
                              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                              : 'bg-teal-600 text-white border-teal-600 shadow-xs'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {pri}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Follow-up Remarks */}
              <div>
                <label className="block text-[10.5px] font-black uppercase text-slate-500 tracking-wider mb-1">
                  Follow-Up Remarks &amp; Notes *
                </label>
                <textarea
                  required
                  value={followupRemarks}
                  onChange={(e) => setFollowupRemarks(e.target.value)}
                  placeholder="Detail why callback is needed (e.g. Customer stated salary credits on 5th, call back to collect latest bank statement)..."
                  rows={3}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs text-slate-800 outline-none focus:border-teal-600 focus:bg-white leading-relaxed"
                />
              </div>

              <div className="p-3 bg-teal-50 border border-teal-200 rounded-2xl flex items-start gap-2.5 text-teal-900 text-xs">
                <span className="text-base shrink-0">🔔</span>
                <div>
                  When this follow-up becomes due, a <b>chime sound alert</b> and real-time alarm notification will ring for credit officers.
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowFollowupModal(false)}
                  disabled={followupSubmitting}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={followupSubmitting}
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-black text-white bg-teal-600 hover:bg-teal-700 cursor-pointer transition-all shadow-sm disabled:opacity-50"
                >
                  {followupSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Set Follow-Up &amp; Alarm</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
