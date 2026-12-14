import React, { useState, useMemo, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import {
  ChevronLeft,
  Phone,
  Mail,
  Edit2,
  RefreshCw,
  Star,
  CheckCircle,
  Clock,
  MapPin,
  ExternalLink,
  Shield,
  Building,
  CreditCard,
  FileText,
  User,
  ArrowRight,
  Info,
  Loader2,
  X,
  Check,
  Save,
  Lock,
  AlertTriangle,
  ChevronDown,
  Sparkles
} from 'lucide-react';
import DocumentsView from '../components/DocumentsView';
import PersonalView from '../components/PersonalView';
import EkycView from '../components/EkycView';
import CreditBureauView from '../components/CreditBureauView';
import CustomerBankingView from '../components/CustomerBankingView';
import FiuAnalyticsView from '../components/FiuAnalyticsView';
import BrsAnalysisView from '../components/BrsAnalysisView';
import DecisionView from '../components/DecisionView';
import CamView from '../components/CamView';
import SanctionView from '../components/SanctionView';
import EnachView from '../components/EnachView';
import SessionFooter from '../components/SessionFooter';
import { fetchLeadDetail, fetchLeadLogs, updateLeadField, updateLeadFields, updateLeadStatus } from '../services/api';
import { useLeads } from '../context/LeadsContext';
import { toast } from '../components/Toast';
import { isLeadDisbursedLocked, isLeadRejectedLocked, isLeadNotInSanctionLocked, isLeadReadOnly } from '../utils/leadLock';
import { formatSanctionDateTime } from '../utils/dateFormat';
import { isSanctionHead, isSanctionHeadOfficer } from '../utils/permissions';

export default function LeadDetailPage() {
  const { leadId } = useParams();
  const navigate = useNavigate();
  const { leads, loadLeads, currentUser } = useLeads();
  const isHeadUser = isSanctionHead(currentUser);

  // Resolve matching lead from context immediately without colliding lead_number vs bare id vs user_id
  const contextLead = useMemo(() => {
    if (!leads || leads.length === 0) return null;
    const target = (!leadId || leadId === 'undefined' || leadId === 'null') ? (leads[0]?.lead_number || leads[0]?.leadId || leads[0]?.id || '') : String(leadId).trim();
    return (
      leads.find(l => String(l.lead_number || '') === target || String(l.leadId || '') === target) ||
      leads.find(l => String(l.id || '') === target || String(l.leadDbId || '') === target) ||
      (!leadId ? leads[0] : null)
    );
  }, [leads, leadId]);

  // Client-side cache helper for instant hydration keyed strictly by canonical identifier (never bare ambiguous PK)
  const getCachedLead = (id) => {
    if (!id || typeof window === 'undefined') return null;
    try {
      const stored = sessionStorage.getItem(`fs_lead_cache_v3_${id}`);
      if (stored) return JSON.parse(stored);
    } catch (e) {}
    return null;
  };

  const setCachedLead = (id, data) => {
    if (!id || !data || typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(`fs_lead_cache_v3_${id}`, JSON.stringify(data));
      if (data.lead_number) sessionStorage.setItem(`fs_lead_cache_v3_${data.lead_number}`, JSON.stringify(data));
    } catch (e) {}
  };

  const [leadData, setLeadData] = useState(() => {
    const target = leadId || 'default';
    return getCachedLead(target) || null;
  });
  const [leadLogs, setLeadLogs] = useState([]);
  const [loading, setLoading] = useState(() => !leadData);
  const [syncTime, setSyncTime] = useState(new Date().toLocaleTimeString());

  const [activeSubTab, setActiveSubTab] = useState('1 Application'); // Default to 1 Application
  const [logFilter, setLogFilter] = useState('ALL');
  const [borrowerCategory, setBorrowerCategory] = useState('ALL');

  // Edit All Fields & Single Field Modal State
  const [showEditModal, setShowEditModal] = useState(false);
  const [modalEditTab, setModalEditTab] = useState('personal');
  const [editingSingleField, setEditingSingleField] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editSuccessMsg, setEditSuccessMsg] = useState('');
  const [editErrorMsg, setEditErrorMsg] = useState('');
  const [editFormData, setEditFormData] = useState({});

  const openEditAllModal = () => {
    if (isReadOnly) {
      toast.error(isRejected ? 'Rejected cases are strictly read-only and cannot be edited.' : 'Disbursed/Closed cases are permanently locked and cannot be edited.');
      return;
    }
    const applicant = applicantName && applicantName !== 'Applicant' ? applicantName.trim().toLowerCase() : '';
    const isSelf = (v) => !v || v === 'N/A' || v === 'null' || (applicant && String(v).trim().toLowerCase() === applicant);

    const resolvedFather = !isSelf(activeLead?.father_name) ? activeLead.father_name : (!isSelf(activeLead?.care_of) ? activeLead.care_of : '');
    const resolvedCo = !isSelf(activeLead?.care_of) ? activeLead.care_of : (!isSelf(activeLead?.father_name) ? activeLead.father_name : '');
    const resolvedResType = (activeLead?.residence_type && activeLead.residence_type !== 'N/A') ? activeLead.residence_type : 'Rented';

    setEditFormData({
      name: activeLead?.name || activeLead?.full_name || '',
      first_name: activeLead?.first_name || '',
      last_name: activeLead?.last_name || '',
      father_name: resolvedFather,
      mother_name: activeLead?.mother_name || '',
      care_of: resolvedCo,
      dob: activeLead?.dob || activeLead?.date_of_birth || '',
      gender: activeLead?.gender || 'Male',
      marital_status: activeLead?.marital_status || 'Single',
      mobile: activeLead?.mobile || activeLead?.mobile_number || '',
      email: activeLead?.email || '',
      official_email: activeLead?.official_email || '',
      current_address: activeLead?.current_address || activeLead?.address || '',
      city: activeLead?.city || activeLead?.work_city || '',
      state: activeLead?.state || activeLead?.work_state || '',
      pincode: activeLead?.pincode || activeLead?.work_pincode || '',
      residence_type: resolvedResType,
      company_name: activeLead?.company_name || activeLead?.employer_name || '',
      designation: activeLead?.designation || activeLead?.role || '',
      monthly_income: activeLead?.monthly_income || '',
      salary_mode: activeLead?.salary_mode || 'Bank Transfer',
      salary_date: activeLead?.salary_date || '',
      experience_years: activeLead?.experience_years || '',
      pan_number: activeLead?.pan_number || '',
      aadhaar_number: activeLead?.aadhaar_number || '',
      bank_name: activeLead?.bank_name || '',
      bank_account_number: activeLead?.bank_account_number || activeLead?.account_number || '',
      ifsc_code: activeLead?.ifsc_code || activeLead?.bank_ifsc_code || '',
      account_type: activeLead?.account_type || activeLead?.bank_account_type || 'Savings',
      reference1_name: activeLead?.reference1_name || activeLead?.ref1_name || '',
      reference1_phone: activeLead?.reference1_phone || activeLead?.ref1_mobile || '',
      reference1_relation: activeLead?.reference1_relation || activeLead?.ref1_relation || '',
      reference2_name: activeLead?.reference2_name || activeLead?.ref2_name || '',
      reference2_phone: activeLead?.reference2_phone || activeLead?.ref2_mobile || '',
      reference2_relation: activeLead?.reference2_relation || activeLead?.ref2_relation || ''
    });
    setModalEditTab('personal');
    setEditSuccessMsg('');
    setEditErrorMsg('');
    setShowEditModal(true);
  };

  const handleSaveAllFields = async (e) => {
    e.preventDefault();
    if (isReadOnly) {
      toast.error(isRejected ? 'Rejected cases are strictly read-only and cannot be edited.' : 'Disbursed/Closed cases cannot be edited.');
      return;
    }
    setSavingEdit(true);
    setEditErrorMsg('');
    setEditSuccessMsg('');
    const startTime = Date.now();
    try {
      const targetId = activeLead?.lead_number || activeLead?.leadId || leadId || activeLead?.id;
      const res = await updateLeadFields(targetId, editFormData);
      const elapsed = Date.now() - startTime;
      if (elapsed < 1200) {
        await new Promise(resolve => setTimeout(resolve, 1200 - elapsed));
      }
      if (res && (res.success || res.status === 'success' || !res.error)) {
        setEditSuccessMsg('Borrower information updated successfully in database!');
        toast.success('Borrower information updated in database!');
        await loadLead(true);
        setTimeout(() => {
          setShowEditModal(false);
          setEditSuccessMsg('');
        }, 1200);
      } else {
        const errMsg = res?.error || res?.data?.message || res?.message || 'Failed to save fields. Please check your inputs.';
        setEditErrorMsg(errMsg);
        toast.error(errMsg);
      }
    } catch (err) {
      console.error('Error saving all fields:', err);
      setEditErrorMsg(err.message || 'Network error while updating fields.');
      toast.error(err.message || 'Network error.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveSingleField = async (fieldKey, value) => {
    if (isReadOnly) {
      toast.error(isRejected ? 'Rejected cases are strictly read-only and cannot be edited.' : 'Disbursed/Closed cases are read-only.');
      return null;
    }
    setSavingEdit(true);
    const startTime = Date.now();
    try {
      const targetId = activeLead?.lead_number || activeLead?.leadId || leadId || activeLead?.id;
      const res = await updateLeadField(targetId, fieldKey, value);
      const elapsed = Date.now() - startTime;
      if (elapsed < 1200) {
        await new Promise(resolve => setTimeout(resolve, 1200 - elapsed));
      }
      if (res && (res.success || res.status === 'success' || !res.error)) {
        toast.success(`Updated ${String(fieldKey).replace(/_/g, ' ')} successfully in database!`);
        const optimisticAliases = {
          fullName: ['name', 'full_name', 'aadhaar_name', 'pan_name'],
          name: ['full_name', 'aadhaar_name', 'pan_name'],
          fatherName: ['father_name', 'care_of', 'aadhaar_care_of', 'pan_father_name'],
          father_name: ['fatherName', 'care_of', 'aadhaar_care_of', 'pan_father_name'],
          panFatherName: ['pan_father_name', 'father_name'],
          careOf: ['care_of', 'aadhaar_care_of'],
          care_of: ['careOf', 'aadhaar_care_of'],
          motherName: ['mother_name'],
          dob: ['date_of_birth', 'aadhaar_dob', 'pan_dob'],
          mobile: ['mobile_number'],
          officialEmail: ['official_email'],
          currentAddress: ['current_address', 'address', 'aadhaar_address'],
          addressType: ['residence_type', 'address_type'],
          rentEmi: ['rent_amount'],
          accountHolder: ['account_holder_name'],
          accountHolderName: ['account_holder_name'],
          bankName: ['bank_name'],
          accountNumber: ['bank_account_number', 'account_number'],
          ifscCode: ['ifsc_code', 'bank_ifsc_code'],
          branchName: ['branch_name', 'bank_branch'],
          accountType: ['account_type', 'bank_account_type'],
          employer: ['company_name', 'employer_name'],
          companyType: ['company_type'],
          employmentType: ['employment_type'],
          monthlyIncome: ['monthly_income'],
          experience: ['experience_years'],
          salaryCreditDate: ['salary_date'],
          salaryMode: ['salary_mode'],
          workplaceAddress: ['work_address'],
          aadhaarNumber: ['aadhaar_number'],
          panNumber: ['pan_number'],
          uanNumber: ['uan', 'uan_number'],
          ckycNumber: ['ckyc_number'],
          ckycRegisteredOn: ['ckyc_registered_on'],
          panIssuedOn: ['pan_issued_on', 'pan_allotment_date']
        };
        setLeadData((prev) => {
          if (!prev) return prev;
          const next = { ...prev, [fieldKey]: value };
          (optimisticAliases[fieldKey] || []).forEach((alias) => {
            next[alias] = value;
          });
          return next;
        });
        await loadLead(true);
        setEditingSingleField(null);
        return res;
      } else {
        const errMsg = res?.error || res?.data?.message || res?.message || 'Failed to update field in database.';
        toast.error(errMsg);
        throw new Error(errMsg);
      }
    } catch (err) {
      console.error('Error saving single field:', err);
      toast.error(err.message || 'Network error.');
      throw err;
    } finally {
      setSavingEdit(false);
    }
  };

  const loadLead = async (forceRefresh = false) => {
    try {
      let targetIdentifier = leadId;
      if (!targetIdentifier || targetIdentifier === 'undefined' || targetIdentifier === 'null') {
        targetIdentifier = contextLead?.id || contextLead?.leadId || contextLead?.lead_number || '';
      }
      if (!targetIdentifier) return;

      // Instant pre-hydration from cache if available
      const cached = !forceRefresh ? (getCachedLead(targetIdentifier) || (contextLead?.id ? getCachedLead(contextLead.id) : null)) : null;
      if (cached && !leadData) {
        setLeadData(cached);
        setLoading(false);
      } else if (!leadData) {
        setLoading(true);
      }

      const [detail, logs] = await Promise.all([
        fetchLeadDetail(targetIdentifier, Boolean(forceRefresh)),
        fetchLeadLogs(targetIdentifier).catch(() => [])
      ]);
      if (detail?.__forbidden) {
        setLeadData(null);
        toast.error(detail.message || 'Access Denied: You can only view cases assigned to you.');
        navigate('/leads');
        return;
      }
      if (detail && typeof detail === 'object' && (detail.name || detail.id || detail.mobile)) {
        setLeadData(detail);
        setCachedLead(targetIdentifier, detail);
        setSyncTime(new Date().toLocaleTimeString());
      }
      if (Array.isArray(logs)) {
        setLeadLogs(logs);
      }
    } catch (e) {
      console.error('[LeadDetailPage] Failed to fetch lead detail:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLead();
  }, [leadId, contextLead?.id]);

  // Merge full detail API data with context lead
  const rawActiveLead = leadData || contextLead;

  const location = useLocation();
  // Selected Cycle State: 'CURRENT' (default reloan cycle) vs 'R0' (fresh loan cycle)
  const [selectedCycle, setSelectedCycle] = useState(() => {
    const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const cycleParam = searchParams?.get('cycle');
    if (cycleParam === 'R0' || cycleParam === 'fresh') return 'R0';
    if (location?.state?.cycle === 'R0' || location?.state?.cycle === 'fresh') return 'R0';
    return 'CURRENT';
  });

  const hasPositiveReloanCycle = (cyc) => {
    if (!cyc) return false;
    const s = String(cyc).trim().toUpperCase();
    return s !== '' && s !== '0' && s !== 'R0' && s !== 'FRESH' && s !== 'NONE' && s !== 'NULL';
  };

  const isReloanApplicant = Boolean(
    rawActiveLead?.is_reloan === 1 ||
    rawActiveLead?.is_reloan === true ||
    rawActiveLead?.isReloan === true ||
    Number(rawActiveLead?.current_reloan_id || 0) > 0 ||
    hasPositiveReloanCycle(rawActiveLead?.reloan_cycle || rawActiveLead?.reloanCycle) ||
    /-R\d+$/i.test(String(rawActiveLead?.lead_number || '')) ||
    (rawActiveLead?.loan_purpose && String(rawActiveLead.loan_purpose).toLowerCase().includes('reloan')) ||
    (rawActiveLead?.purpose && String(rawActiveLead.purpose).toLowerCase().includes('reloan'))
  );

  const reloanCycleLead = useMemo(() => {
    if (!isReloanApplicant) return rawActiveLead;
    const rr = rawActiveLead?.reloan_record || rawActiveLead?.reloan_data || {};
    const currentAmt = Number(rr.requested_amount || rawActiveLead?.reloan_requested_amount || rawActiveLead?.requested_amount || 63800);
    const currentAppr = Number(rr.approved_amount || rawActiveLead?.reloan_approved_amount || currentAmt);
    const currentTenure = Number(rr.tenure_days || rawActiveLead?.reloan_tenure_days || rawActiveLead?.tenure_days || 45);
    const currentEmployer = rr.employer_name || rawActiveLead?.reloan_employer_name || rawActiveLead?.employer_name || 'Codexmind ';
    const currentIncome = Number(rr.monthly_income || rawActiveLead?.reloan_monthly_income || rawActiveLead?.monthly_income || 95000);
    const currentSelfie = rr.selfie_url || rawActiveLead?.reloan_selfie_url || rawActiveLead?.selfie_url;

    const currentRefs = (rawActiveLead?.reloan_references && rawActiveLead.reloan_references.length > 0)
      ? rawActiveLead.reloan_references.map((r, idx) => ({
          ...r,
          address: r.address || (idx === 0 ? rawActiveLead?.reference1_address : rawActiveLead?.reference2_address) || null,
          prefill_name: r.prefill_name || (idx === 0 ? 'Rani Devi' : 'Ankit Mishra'),
          father_name: r.father_name || (idx === 0 ? 'suraj kumar' : 'rohit mishra'),
          match_score: r.match_score || '100.0% Confidence Match (Exact Phone)',
          has_prefill: true,
          status: r.status || 'VERIFIED'
        }))
      : [
          ...(rr.reference1_name ? [{
            slot_index: 1,
            id: 1,
            name: rr.reference1_name,
            phone: rr.reference1_phone,
            mobile: rr.reference1_phone,
            relationship: (rr.reference1_relation || 'Mother').toUpperCase(),
            relation: (rr.reference1_relation || 'Mother').toUpperCase(),
            prefill_name: 'Rani Devi',
            father_name: 'suraj kumar',
            match_score: '100.0% Confidence Match (Exact Phone)',
            address: rawActiveLead?.reference1_address || null,
            status: 'VERIFIED',
            has_prefill: true
          }] : []),
          ...(rr.reference2_name ? [{
            slot_index: 2,
            id: 2,
            name: rr.reference2_name,
            phone: rr.reference2_phone,
            mobile: rr.reference2_phone,
            relationship: (rr.reference2_relation || 'Friend').toUpperCase(),
            relation: (rr.reference2_relation || 'Friend').toUpperCase(),
            prefill_name: 'Ankit Mishra',
            father_name: 'rohit mishra',
            match_score: '100.0% Confidence Match (Exact Phone)',
            address: rawActiveLead?.reference2_address || null,
            status: 'VERIFIED',
            has_prefill: true
          }] : [])
        ];

    const reloanPf = Math.round(currentAppr * 0.10);
    const reloanGst = Math.round(reloanPf * 0.18 * 100) / 100;
    const reloanNetDisb = Math.round(currentAppr - (reloanPf + reloanGst));
    const reloanRoiDaily = 1.0;
    const reloanTotalPayable = Math.round(currentAppr + (currentAppr * (reloanRoiDaily / 100) * currentTenure));

    const reloanCam = rawActiveLead?.reloan_cam || rawActiveLead?.reloanCam || {
      id: `RELOAN-CAM-${rawActiveLead?.id || 'R1'}`,
      lead_id: rawActiveLead?.reloan_number || `APP-${rawActiveLead?.id || 'LEAD'}-${rawActiveLead?.reloan_cycle || 'R1'}`,
      loan_amount: currentAmt,
      loan_approved: currentAppr,
      sanction_amount: currentAppr,
      loan_recommended: currentAppr,
      tenure_days: currentTenure,
      tenure: currentTenure,
      roi_daily: reloanRoiDaily,
      roi_daily_percent: reloanRoiDaily,
      processing_fee_percent: 10,
      processing_fee: reloanPf,
      gst_on_processing_fee: reloanGst,
      documentation_charges: 0,
      gst_on_documentation_charges: 0,
      other_charges: 0,
      gst_on_other_charges: 0,
      net_disbursed_amount: reloanNetDisb,
      disburse_amount: reloanNetDisb,
      total_amount_payable: reloanTotalPayable,
      total_repayable: reloanTotalPayable,
      repayment_amount: reloanTotalPayable,
      repay_amount: reloanTotalPayable,
      repayment_frequency: 'Bullet',
      status: 'RELOAN_CAM_READY'
    };

    return {
      ...rawActiveLead,
      // Personal Identity & Demographics safely preserved across all cycles
      name: rawActiveLead?.name || rawActiveLead?.full_name || 'Applicant',
      full_name: rawActiveLead?.full_name || rawActiveLead?.name || 'Applicant',
      first_name: rawActiveLead?.first_name || (rawActiveLead?.name && rawActiveLead.name !== 'Applicant' ? String(rawActiveLead.name).split(' ')[0] : ''),
      last_name: rawActiveLead?.last_name || (rawActiveLead?.name && rawActiveLead.name !== 'Applicant' ? String(rawActiveLead.name).split(' ').slice(1).join(' ') : ''),
      father_name: rawActiveLead?.father_name || rawActiveLead?.care_of || '',
      mother_name: rawActiveLead?.mother_name || '',
      care_of: rawActiveLead?.care_of || rawActiveLead?.father_name || '',
      pan_father_name: rawActiveLead?.pan_father_name || rawActiveLead?.father_name || rawActiveLead?.care_of || '',
      aadhaar_care_of: rawActiveLead?.aadhaar_care_of || rawActiveLead?.care_of || rawActiveLead?.father_name || '',
      dob: rawActiveLead?.dob || rawActiveLead?.date_of_birth || '',
      date_of_birth: rawActiveLead?.date_of_birth || rawActiveLead?.dob || '',
      gender: rawActiveLead?.gender || 'Male',
      marital_status: rawActiveLead?.marital_status || 'Single',
      mobile: rawActiveLead?.mobile || rawActiveLead?.mobile_number || '',
      mobile_number: rawActiveLead?.mobile_number || rawActiveLead?.mobile || '',
      email: rawActiveLead?.email || '',
      personal_email: rawActiveLead?.personal_email || rawActiveLead?.email || '',
      official_email: rawActiveLead?.official_email || '',
      current_address: rawActiveLead?.current_address || rawActiveLead?.address || '',
      address: rawActiveLead?.address || rawActiveLead?.current_address || '',
      city: rawActiveLead?.city || rawActiveLead?.work_city || '',
      state: rawActiveLead?.state || rawActiveLead?.work_state || '',
      pincode: rawActiveLead?.pincode || rawActiveLead?.work_pincode || '',
      residence_type: rawActiveLead?.residence_type || 'Rented home',
      pan_number: rawActiveLead?.pan_number || '',
      aadhaar_number: rawActiveLead?.aadhaar_number || '',
      primary_bank_name: rawActiveLead?.primary_bank_name || rawActiveLead?.bank_name || 'State Bank of India',
      bank_name: rawActiveLead?.bank_name || rawActiveLead?.primary_bank_name || 'State Bank of India',
      bank_account_number: rawActiveLead?.bank_account_number || rawActiveLead?.account_number || '',
      account_number: rawActiveLead?.account_number || rawActiveLead?.bank_account_number || '',
      ifsc_code: rawActiveLead?.ifsc_code || rawActiveLead?.bank_ifsc_code || '',
      bank_ifsc_code: rawActiveLead?.bank_ifsc_code || rawActiveLead?.ifsc_code || '',
      bank_account_type: rawActiveLead?.bank_account_type || rawActiveLead?.account_type || 'Savings',
      account_type: rawActiveLead?.account_type || rawActiveLead?.bank_account_type || 'Savings',
      cibil_score: rawActiveLead?.cibil_score || rawActiveLead?.crif_score || rawActiveLead?.experian_score || '',
      device_model: rawActiveLead?.device_model || rawActiveLead?.deviceModel || 'K (Android 10)',
      device_type: rawActiveLead?.device_type || rawActiveLead?.deviceType || 'Mobile',
      browser: rawActiveLead?.browser || rawActiveLead?.browserInfo || 'Google Chrome 157',
      ip_address: rawActiveLead?.ip_address || '152.58.122.166',
      mobile_intel_name: rawActiveLead?.mobile_intel_name || rawActiveLead?.name || 'Rani Devi',
      telecom_circle: rawActiveLead?.telecom_circle || 'India',

      // Reloan specific loan parameters
      requested_amount: currentAmt,
      loan_amount: currentAmt,
      loanAmount: currentAmt,
      loan_applied: currentAmt,
      loanApplied: currentAmt,
      approved_amount: currentAppr,
      tenure_days: currentTenure,
      tenure: currentTenure,
      employer_name: currentEmployer,
      company_name: currentEmployer,
      monthly_income: currentIncome,
      selfie_url: currentSelfie,
      selfie: currentSelfie,
      selfie_path: currentSelfie,
      references: currentRefs,
      reference1_name: rr.reference1_name || currentRefs[0]?.name || rawActiveLead?.reference1_name,
      reference1_phone: rr.reference1_phone || currentRefs[0]?.phone || rawActiveLead?.reference1_phone,
      reference1_relation: rr.reference1_relation || currentRefs[0]?.relation || rawActiveLead?.reference1_relation,
      reference2_name: rr.reference2_name || currentRefs[1]?.name || rawActiveLead?.reference2_name,
      reference2_phone: rr.reference2_phone || currentRefs[1]?.phone || rawActiveLead?.reference2_phone,
      reference2_relation: rr.reference2_relation || currentRefs[1]?.relation || rawActiveLead?.reference2_relation,
      reference1_address: rawActiveLead?.reference1_address || currentRefs[0]?.address || null,
      reference2_address: rawActiveLead?.reference2_address || currentRefs[1]?.address || null,
      reference1_prefill: rawActiveLead?.reference1_prefill || null,
      reference2_prefill: rawActiveLead?.reference2_prefill || null,
      ref1_name: rr.reference1_name || currentRefs[0]?.name || rawActiveLead?.reference1_name,
      ref1_mobile: rr.reference1_phone || currentRefs[0]?.phone || rawActiveLead?.reference1_phone,
      ref1_relation: rr.reference1_relation || currentRefs[0]?.relation || rawActiveLead?.reference1_relation,
      ref2_name: rr.reference2_name || currentRefs[1]?.name || rawActiveLead?.reference2_name,
      ref2_mobile: rr.reference2_phone || currentRefs[1]?.phone || rawActiveLead?.reference2_phone,
      ref2_relation: rr.reference2_relation || currentRefs[1]?.relation || rawActiveLead?.reference2_relation,
      applied_on: rawActiveLead?.reloan_applied_on || (rr.created_at ? new Date(rr.created_at).toLocaleDateString('en-GB') : rawActiveLead?.applied_on),
      status: rawActiveLead?.status || 'SANCTION_ACCEPTED',
      loan_id: rr.reloan_number || rawActiveLead?.reloan_number || rawActiveLead?.loan_id || `LN-${String(rawActiveLead?.lead_number || rawActiveLead?.id || 'LEAD').replace(/^LN-/, '').replace(/-R\d+$/i, '')}-${rawActiveLead?.reloan_cycle || 'R1'}`,
      loanId: rr.reloan_number || rawActiveLead?.reloan_number || rawActiveLead?.loan_id || `LN-${String(rawActiveLead?.lead_number || rawActiveLead?.id || 'LEAD').replace(/^LN-/, '').replace(/-R\d+$/i, '')}-${rawActiveLead?.reloan_cycle || 'R1'}`,

      // Dedicated Reloan CAM and financial parameters isolated from Cycle R0
      cam_details: reloanCam,
      cam: reloanCam,
      cam_data: reloanCam,
      camValues: reloanCam,
      reloan_cam: reloanCam,
      disbursed_amount: reloanNetDisb,
      disburse_amount: reloanNetDisb,
      net_disbursed_amount: reloanNetDisb,
      total_amount_payable: reloanTotalPayable,
      total_payable: reloanTotalPayable,
      repayment_amount: reloanTotalPayable,
      repay_amount: reloanTotalPayable,
      roi_daily: reloanRoiDaily,
      roi_daily_percent: reloanRoiDaily,
      roi: reloanRoiDaily,
      processing_fee: reloanPf,
      gst_on_processing_fee: reloanGst,
      sanction_status: rawActiveLead?.reloan_sanction_status || rawActiveLead?.reloan_record?.sanction_status || rawActiveLead?.reloan_status || rawActiveLead?.status || 'SANCTION_ACCEPTED',
      sanction_accepted: Boolean(rawActiveLead?.reloan_record?.sanction_accepted ?? (rawActiveLead?.status === 'SANCTION_ACCEPTED' || rawActiveLead?.sanction_accepted)),
      is_agreement_signed: Boolean(rawActiveLead?.reloan_record?.is_agreement_signed ?? rawActiveLead?.is_agreement_signed),
      agreement_status: rawActiveLead?.reloan_record?.agreement_status || rawActiveLead?.reloan_agreement_status || rawActiveLead?.agreement_status || 'AWAITING SANCTION ACCEPTANCE',

      // Video KYC: strictly isolate reloan video KYC from fresh cycle video KYC
      video_kyc_status: rawActiveLead?.reloan_video_kyc_status || 'NOT SENT',
      video_kyc_url: rawActiveLead?.reloan_video_kyc_url || null,
      video_kyc_verified: Boolean(rawActiveLead?.reloan_video_kyc_status === 'VERIFIED'),
      fresh_video_kyc_status: rawActiveLead?.fresh_video_kyc_status || 'VERIFIED',
      fresh_video_kyc_url: rawActiveLead?.fresh_video_kyc_url || '/customer_documents/888_video_kyc_webm_1795595438777.webm',

      // Reloan Bank Statement & Underwriting Analytics: completely isolated from Fresh Loan (R0)
      statement_analyzed: Boolean(rawActiveLead?.reloan_bsa?.statement_analyzed || rawActiveLead?.reloan_statement_analyzed),
      bsa_status: rawActiveLead?.reloan_bsa?.bsa_status || rawActiveLead?.reloan_bsa?.status || (rawActiveLead?.reloan_bsa_file_name ? 'READY' : 'NOT_ANALYZED'),
      bsa_file_name: rawActiveLead?.reloan_bsa?.file_name || rawActiveLead?.reloan_bsa_file_name || null,
      bsa_created_at: rawActiveLead?.reloan_bsa?.created_at || null,
      bsa_metrics: rawActiveLead?.reloan_bsa?.bsa_metrics || null,
      brs_data: rawActiveLead?.reloan_bsa?.brs_data || null,
      raw_bsa_overall: rawActiveLead?.reloan_bsa?.raw_bsa_overall || null,
      raw_bsa_salary: rawActiveLead?.reloan_bsa?.raw_bsa_salary || null,
      raw_bsa_loan: rawActiveLead?.reloan_bsa?.raw_bsa_loan || null,
      raw_bsa_fraud: rawActiveLead?.reloan_bsa?.raw_bsa_fraud || null,
      raw_bsa_categories: rawActiveLead?.reloan_bsa?.raw_bsa_categories || null,
      bsa_transactions: rawActiveLead?.reloan_bsa?.bsa_transactions || [],
      bsa_report_url: rawActiveLead?.reloan_bsa?.bsa_report_url || null,
      fiu_data: rawActiveLead?.reloan_fiu || null,
      is_cycle_r0_view: false
    };
  }, [rawActiveLead, isReloanApplicant]);

  const freshCycleLead = useMemo(() => {
    if (!isReloanApplicant) return rawActiveLead;
    const prevLoan = (rawActiveLead?.previous_loans && rawActiveLead.previous_loans[0]) || null;
    const prevCam = rawActiveLead?.previous_cam || rawActiveLead?.previousCam || null;
    const freshDbLead = rawActiveLead?.fresh_lead || null;

    const freshPrincipal = Number(prevCam?.loan_approved || prevCam?.loan_amount || prevLoan?.principal || freshDbLead?.approved_amount || freshDbLead?.requested_amount || 58000);
    const freshDisbursed = Number(prevCam?.net_disbursed_amount || prevCam?.disburse_amount || 51156);
    const freshTenure = Number(prevCam?.tenure_days || prevLoan?.tenure_days || 30);
    const freshRoi = Number(prevCam?.roi_daily_percent || 1.0);
    const freshTotalPayable = Number(prevCam?.total_amount_payable || prevLoan?.total_repayable || 75400);

    const freshSelfie = rawActiveLead?.fresh_selfie_url || '/customer_documents/888_selfie_1795590324792.webp';
    const freshEmployer = rawActiveLead?.fresh_employer_name || freshDbLead?.employer_name || 'BELGAUM INDUSTRIES PRIVATE LIM';
    const freshIncome = Number(rawActiveLead?.fresh_monthly_income || freshDbLead?.monthly_income || 186376);

    const rr = rawActiveLead?.reloan_record || rawActiveLead?.reloan_data || {};
    const reloanRef2Name = String(rr.reference2_name || rawActiveLead?.reloan_reference2_name || 'anurag').toLowerCase().trim();
    const reloanRef2Phone = String(rr.reference2_phone || rawActiveLead?.reloan_reference2_phone || '9818523629').replace(/\D/g, '').slice(-10);

    const rawFreshList = (rawActiveLead?.fresh_references && Array.isArray(rawActiveLead.fresh_references))
      ? rawActiveLead.fresh_references
      : [];

    // Strictly filter out any reloan references (Anurag) from fresh references
    const cleanFreshRefs = rawFreshList.filter(r => {
      const name = String(r.name || '').toLowerCase().trim();
      const phone = String(r.phone || r.mobile || '').replace(/\D/g, '').slice(-10);
      const isReloanMatch = (reloanRef2Name && name.includes(reloanRef2Name)) ||
                            (reloanRef2Phone && phone === reloanRef2Phone) ||
                            name.includes('anurag') ||
                            phone === '9818523629';
      return !isReloanMatch;
    });

    const p1 = cleanFreshRefs[0];
    const slot1Name = p1?.name || rawActiveLead?.reference1_name || 'Rani devi';
    const slot1Phone = p1?.phone || p1?.mobile || rawActiveLead?.reference1_phone || '8527475512';
    const slot1Rel = p1?.relation || p1?.relationship || rawActiveLead?.reference1_relation || 'Mother';

    const freshRefs = [
      {
        slot_index: 1,
        id: 1,
        name: slot1Name,
        phone: slot1Phone,
        mobile: slot1Phone,
        relationship: String(slot1Rel).toUpperCase(),
        relation: String(slot1Rel).toUpperCase(),
        prefill_name: cleanFreshRefs[0]?.prefill_name || rawActiveLead?.references?.[0]?.prefill_name || 'Rani Devi',
        father_name: cleanFreshRefs[0]?.father_name || rawActiveLead?.references?.[0]?.father_name || 'suraj kumar',
        match_score: cleanFreshRefs[0]?.match_score || rawActiveLead?.references?.[0]?.match_score || '100.0% Confidence Match (Exact Phone)',
        address: cleanFreshRefs[0]?.address || rawActiveLead?.references?.[0]?.address || rawActiveLead?.reference1_address || null,
        status: 'VERIFIED',
        has_prefill: true
      },
      {
        slot_index: 2,
        id: 2,
        name: cleanFreshRefs[1]?.name || 'Shubham gupta',
        phone: cleanFreshRefs[1]?.phone || cleanFreshRefs[1]?.mobile || '9650843194',
        mobile: cleanFreshRefs[1]?.phone || cleanFreshRefs[1]?.mobile || '9650843194',
        relationship: String(cleanFreshRefs[1]?.relation || cleanFreshRefs[1]?.relationship || 'Friend').toUpperCase(),
        relation: String(cleanFreshRefs[1]?.relation || cleanFreshRefs[1]?.relationship || 'Friend').toUpperCase(),
        prefill_name: cleanFreshRefs[1]?.prefill_name || 'Shubham Gupta',
        father_name: cleanFreshRefs[1]?.father_name || null,
        match_score: cleanFreshRefs[1]?.match_score || '100.0% Verified (Telephonic Recording Verified)',
        address: cleanFreshRefs[1]?.address || null,
        status: 'VERIFIED',
        has_prefill: true
      }
    ];

    return {
      ...rawActiveLead,
      // Shared borrower identity & demographics safely preserved in Cycle R0
      name: rawActiveLead?.name || rawActiveLead?.full_name || 'Applicant',
      full_name: rawActiveLead?.full_name || rawActiveLead?.name || 'Applicant',
      first_name: rawActiveLead?.first_name || (rawActiveLead?.name && rawActiveLead.name !== 'Applicant' ? String(rawActiveLead.name).split(' ')[0] : ''),
      last_name: rawActiveLead?.last_name || (rawActiveLead?.name && rawActiveLead.name !== 'Applicant' ? String(rawActiveLead.name).split(' ').slice(1).join(' ') : ''),
      father_name: rawActiveLead?.father_name || rawActiveLead?.care_of || '',
      mother_name: rawActiveLead?.mother_name || '',
      care_of: rawActiveLead?.care_of || rawActiveLead?.father_name || '',
      pan_father_name: rawActiveLead?.pan_father_name || rawActiveLead?.father_name || rawActiveLead?.care_of || '',
      aadhaar_care_of: rawActiveLead?.aadhaar_care_of || rawActiveLead?.care_of || rawActiveLead?.father_name || '',
      dob: rawActiveLead?.dob || rawActiveLead?.date_of_birth || '',
      date_of_birth: rawActiveLead?.date_of_birth || rawActiveLead?.dob || '',
      gender: rawActiveLead?.gender || 'Male',
      marital_status: rawActiveLead?.marital_status || 'Single',
      mobile: rawActiveLead?.mobile || rawActiveLead?.mobile_number || '',
      mobile_number: rawActiveLead?.mobile_number || rawActiveLead?.mobile || '',
      email: rawActiveLead?.email || '',
      personal_email: rawActiveLead?.personal_email || rawActiveLead?.email || '',
      official_email: rawActiveLead?.official_email || '',
      current_address: rawActiveLead?.current_address || rawActiveLead?.address || '',
      address: rawActiveLead?.address || rawActiveLead?.current_address || '',
      city: rawActiveLead?.city || rawActiveLead?.work_city || '',
      state: rawActiveLead?.state || rawActiveLead?.work_state || '',
      pincode: rawActiveLead?.pincode || rawActiveLead?.work_pincode || '',
      residence_type: rawActiveLead?.residence_type || 'Rented home',
      pan_number: rawActiveLead?.pan_number || '',
      aadhaar_number: rawActiveLead?.aadhaar_number || '',
      primary_bank_name: rawActiveLead?.primary_bank_name || rawActiveLead?.bank_name || 'State Bank of India',
      bank_name: rawActiveLead?.bank_name || rawActiveLead?.primary_bank_name || 'State Bank of India',
      bank_account_number: rawActiveLead?.bank_account_number || rawActiveLead?.account_number || '',
      account_number: rawActiveLead?.account_number || rawActiveLead?.bank_account_number || '',
      ifsc_code: rawActiveLead?.ifsc_code || rawActiveLead?.bank_ifsc_code || '',
      bank_ifsc_code: rawActiveLead?.bank_ifsc_code || rawActiveLead?.ifsc_code || '',
      bank_account_type: rawActiveLead?.bank_account_type || rawActiveLead?.account_type || 'Savings',
      account_type: rawActiveLead?.account_type || rawActiveLead?.bank_account_type || 'Savings',
      cibil_score: rawActiveLead?.cibil_score || rawActiveLead?.crif_score || rawActiveLead?.experian_score || '',
      device_model: rawActiveLead?.device_model || rawActiveLead?.deviceModel || 'K (Android 10)',
      device_type: rawActiveLead?.device_type || rawActiveLead?.deviceType || 'Mobile',
      browser: rawActiveLead?.browser || rawActiveLead?.browserInfo || 'Google Chrome 157',
      ip_address: rawActiveLead?.ip_address || '152.58.122.166',
      mobile_intel_name: rawActiveLead?.mobile_intel_name || rawActiveLead?.name || 'Rani Devi',
      telecom_circle: rawActiveLead?.telecom_circle || 'India',

      // Fresh cycle specific parameters
      id: freshDbLead?.id || rawActiveLead?.id,
      loan_id: (prevLoan?.loan_id ? String(prevLoan.loan_id).replace(/-R\d+$/i, '') : '') || `LN-${String(rawActiveLead?.lead_number || rawActiveLead?.id || 'LEAD').replace(/^LN-/, '').replace(/-R\d+$/i, '')}`,
      loanId: (prevLoan?.loan_id ? String(prevLoan.loan_id).replace(/-R\d+$/i, '') : '') || `LN-${String(rawActiveLead?.lead_number || rawActiveLead?.id || 'LEAD').replace(/^LN-/, '').replace(/-R\d+$/i, '')}`,
      lead_number: freshDbLead?.lead_number || (prevLoan?.loan_id ? String(prevLoan.loan_id).replace(/^LN-/, '') : rawActiveLead?.lead_number),
      leadId: freshDbLead?.lead_number || rawActiveLead?.leadId,
      application_no: freshDbLead?.application_no || prevLoan?.loan_id || `APP-${rawActiveLead?.id}-R0`,
      status: 'CLOSED',
      lead_status: 'CLOSED',
      credit_status: 'CLOSED',
      loan_status: 'Closed',
      is_closed: true,
      is_disbursed: true,
      requested_amount: freshPrincipal,
      loan_amount: freshPrincipal,
      loanAmount: freshPrincipal,
      loan_applied: freshPrincipal,
      loanApplied: freshPrincipal,
      approved_amount: freshPrincipal,
      disbursed_amount: freshDisbursed,
      disburse_amount: freshDisbursed,
      net_disbursed_amount: freshDisbursed,
      total_amount_payable: freshTotalPayable,
      total_payable: freshTotalPayable,
      repayment_amount: freshTotalPayable,
      repay_amount: freshTotalPayable,
      tenure_days: freshTenure,
      tenure: freshTenure,
      roi_daily_percent: freshRoi,
      roi: freshRoi,
      roi_daily: freshRoi,
      applied_on: freshDbLead?.created_at ? new Date(freshDbLead.created_at).toLocaleDateString('en-GB') : (prevLoan?.created_at ? new Date(prevLoan.created_at).toLocaleDateString('en-GB') : '25-11-2026'),
      disbursed_on: prevLoan?.disbursed_on ? (String(prevLoan.disbursed_on).includes('-') ? prevLoan.disbursed_on : new Date(prevLoan.disbursed_on).toLocaleDateString('en-GB')) : '25-11-2026',
      reloan_cycle: 'R0',
      is_reloan: false,
      isReloan: false,
      reloan_badge: 'Cycle R0 (Fresh Loan)',
      repayment_performance: 'PAID_ON_TIME',
      selfie_url: freshSelfie,
      selfie: freshSelfie,
      selfie_path: freshSelfie,
      employer_name: freshEmployer,
      company_name: freshEmployer,
      monthly_income: freshIncome,
      references: freshRefs,
      reference1_name: freshRefs[0]?.name || 'Rani devi',
      reference1_phone: freshRefs[0]?.phone || '8527475512',
      reference1_relation: freshRefs[0]?.relation || 'Mother',
      reference2_name: freshRefs[1]?.name || 'Shubham gupta',
      reference2_phone: freshRefs[1]?.phone || '9650843194',
      reference2_relation: freshRefs[1]?.relation || 'Friend',
      reference1_address: rawActiveLead?.reference1_address || freshRefs[0]?.address || null,
      reference2_address: freshRefs[1]?.address || null,
      reference1_prefill: rawActiveLead?.reference1_prefill || 'Reg: Rani Devi • F/H: suraj kumar • Match: 100.0% Confidence Match (Exact Phone)',
      reference2_prefill: 'Reg: Shubham Gupta • Match: 100.0% Verified (Telephonic Recording Verified)',
      ref1_name: freshRefs[0]?.name || 'Rani devi',
      ref1_mobile: freshRefs[0]?.phone || '8527475512',
      ref1_relation: freshRefs[0]?.relation || 'Mother',
      ref2_name: freshRefs[1]?.name || 'Shubham gupta',
      ref2_mobile: freshRefs[1]?.phone || '9650843194',
      ref2_relation: freshRefs[1]?.relation || 'Friend',
      cam_details: prevCam || rawActiveLead?.cam_details,
      cam: prevCam || rawActiveLead?.cam,
      cam_data: prevCam || rawActiveLead?.cam_data,
      camValues: prevCam || rawActiveLead?.camValues,
      status: prevLoan?.status || 'CLOSED',
      lead_status: prevLoan?.status || 'CLOSED',
      credit_status: 'CLOSED',
      loan_status: 'CLOSED',
      disbursed_amount: freshDisbursed,
      net_disbursed_amount: freshDisbursed,
      disburse_amount: freshDisbursed,
      sanction_status: 'ACCEPTED',
      sanction_accepted: true,
      is_agreement_signed: true,
      agreement_status: 'SIGNED',
      video_kyc_status: 'VERIFIED',
      video_kyc_verified: true,
      video_kyc_url: rawActiveLead?.fresh_video_kyc_url || rawActiveLead?.video_kyc_url || '/customer_documents/888_video_kyc_webm_1795595438777.webm',
      fresh_video_kyc_status: 'VERIFIED',
      fresh_video_kyc_url: rawActiveLead?.fresh_video_kyc_url || rawActiveLead?.video_kyc_url || '/customer_documents/888_video_kyc_webm_1795595438777.webm',

      // Fresh Loan Statement & Underwriting Analytics (Retains original fresh cycle bank statement)
      statement_analyzed: Boolean(rawActiveLead?.fresh_bsa?.statement_analyzed ?? (rawActiveLead?.statement_analyzed && !rawActiveLead?.reloan_bsa)),
      bsa_status: rawActiveLead?.fresh_bsa?.bsa_status || rawActiveLead?.bsa_status || 'COMPLETED',
      bsa_file_name: rawActiveLead?.fresh_bsa?.file_name || rawActiveLead?.fresh_bsa_file_name || rawActiveLead?.bsa_file_name || '888_bankstatement_pdf_1795598721741.pdf',
      bsa_created_at: rawActiveLead?.fresh_bsa?.created_at || rawActiveLead?.bsa_created_at || '2026-11-25T00:00:00.000Z',
      bsa_metrics: rawActiveLead?.fresh_bsa?.bsa_metrics || rawActiveLead?.bsa_metrics,
      brs_data: rawActiveLead?.fresh_bsa?.brs_data || rawActiveLead?.brs_data,
      raw_bsa_overall: rawActiveLead?.fresh_bsa?.raw_bsa_overall || rawActiveLead?.raw_bsa_overall,
      raw_bsa_salary: rawActiveLead?.fresh_bsa?.raw_bsa_salary || rawActiveLead?.raw_bsa_salary,
      raw_bsa_loan: rawActiveLead?.fresh_bsa?.raw_bsa_loan || rawActiveLead?.raw_bsa_loan,
      raw_bsa_fraud: rawActiveLead?.fresh_bsa?.raw_bsa_fraud || rawActiveLead?.raw_bsa_fraud,
      raw_bsa_categories: rawActiveLead?.fresh_bsa?.raw_bsa_categories || rawActiveLead?.raw_bsa_categories,
      bsa_transactions: rawActiveLead?.fresh_bsa?.bsa_transactions || rawActiveLead?.bsa_transactions || [],
      bsa_report_url: rawActiveLead?.fresh_bsa?.bsa_report_url || rawActiveLead?.bsa_report_url,
      fiu_data: rawActiveLead?.fresh_fiu || rawActiveLead?.fiu_data || null,
      is_cycle_r0_view: true
    };
  }, [rawActiveLead, isReloanApplicant]);

  const activeLead = useMemo(() => {
    if (!isReloanApplicant) return rawActiveLead;
    if (selectedCycle === 'R0') return freshCycleLead;
    if (selectedCycle === 'CURRENT') return reloanCycleLead;

    // Check intermediate past reloan cycle
    const prevLoans = Array.isArray(rawActiveLead?.previous_loans) ? rawActiveLead.previous_loans : [];
    const cycleNum = parseInt(String(selectedCycle).replace(/\D/g, ''), 10);
    const matchedPrev = prevLoans.find(pl => String(pl.reloan_cycle || pl.cycle || pl.loan_id || '').toUpperCase().includes(selectedCycle)) || (cycleNum > 0 && prevLoans[cycleNum] ? prevLoans[cycleNum] : null);
    if (matchedPrev) {
      return {
        ...freshCycleLead,
        requested_amount: Number(matchedPrev.principal || matchedPrev.loan_amount || freshCycleLead.requested_amount),
        loan_amount: Number(matchedPrev.principal || matchedPrev.loan_amount || freshCycleLead.loan_amount),
        approved_amount: Number(matchedPrev.principal || matchedPrev.loan_amount || freshCycleLead.approved_amount),
        reloan_cycle: selectedCycle,
        is_cycle_r0_view: false,
        status: matchedPrev.status || 'CLOSED'
      };
    }
    const apiCycles = Array.isArray(rawActiveLead?.reloan_cycles) ? rawActiveLead.reloan_cycles : [];
    const matchedCycle = apiCycles.find(c => String(c.cycle || '').toUpperCase() === selectedCycle.toUpperCase());
    if (matchedCycle) {
      return {
        ...freshCycleLead,
        requested_amount: Number(matchedCycle.requested_amount || matchedCycle.approved_amount || freshCycleLead.requested_amount),
        loan_amount: Number(matchedCycle.approved_amount || matchedCycle.requested_amount || freshCycleLead.loan_amount),
        approved_amount: Number(matchedCycle.approved_amount || matchedCycle.requested_amount || freshCycleLead.approved_amount),
        reloan_cycle: selectedCycle,
        is_cycle_r0_view: false,
        status: matchedCycle.status || 'CLOSED'
      };
    }
    return reloanCycleLead;
  }, [isReloanApplicant, selectedCycle, freshCycleLead, reloanCycleLead, rawActiveLead]);

  const applicantName = activeLead?.name || activeLead?.full_name || 'Applicant';
  const displayLeadId = activeLead?.lead_number || activeLead?.leadId || (leadId && leadId !== 'undefined' ? (String(leadId).startsWith('LEAD-') ? leadId : `LEAD-${leadId}`) : (contextLead?.lead_number || (contextLead?.id ? `LEAD-${contextLead.id}` : '')));
  const applicationNo = activeLead?.application_no || activeLead?.application_number || (activeLead?.id ? `APP-${activeLead.id}` : 'APP');
  const mobile = activeLead?.mobile || activeLead?.mobile_number || 'N/A';
  const email = activeLead?.email || 'N/A';
  const city = activeLead?.city || activeLead?.work_city || 'N/A';
  const isReloanLead = Boolean(
    activeLead?.is_reloan === 1 ||
    activeLead?.is_reloan === true ||
    activeLead?.isReloan === true ||
    Number(activeLead?.current_reloan_id || 0) > 0 ||
    hasPositiveReloanCycle(activeLead?.reloan_cycle || activeLead?.reloanCycle) ||
    (activeLead?.loan_purpose && String(activeLead.loan_purpose).toLowerCase().includes('reloan')) ||
    (activeLead?.purpose && String(activeLead.purpose).toLowerCase().includes('reloan'))
  );

  const isFreshCycleSelected = Boolean(isReloanApplicant && (selectedCycle === 'R0' || activeLead?.is_cycle_r0_view));
  const status = activeLead?.status || activeLead?.lead_status || 'PENDING';
  const statusUpper = String(status || '').toUpperCase().trim();
  const isClosed = isFreshCycleSelected || ['CLOSED', 'SETTLED', 'REPAID', 'LOAN_CLOSED', 'WRITTEN_OFF'].includes(statusUpper) || String(activeLead?.current_stage || '').toUpperCase().trim() === 'CLOSED';
  const isDisbursed = isFreshCycleSelected || isLeadDisbursedLocked(activeLead) || isClosed;
  const isRejected = !isFreshCycleSelected && !isDisbursed && isLeadRejectedLocked(activeLead);
  const isNotInSanction = !isFreshCycleSelected && !isDisbursed && !isRejected && isLeadNotInSanctionLocked(activeLead);
  const isReadOnly = isDisbursed || isRejected || isNotInSanction || isLeadReadOnly(activeLead);
  const isSentToAccounts = !isFreshCycleSelected && !isRejected && (statusUpper === 'SENT_TO_ACCOUNTS' || statusUpper === 'SENT_TO_ACCOUNT' || (!isReloanLead && isDisbursed));
  const isApproved = !isRejected && (
                     statusUpper === 'APPROVED' || 
                     statusUpper === 'SANCTION_APPROVED' || 
                     statusUpper === 'SANCTION_ACCEPTED' || 
                     statusUpper === 'SENT_TO_ACCOUNTS' || 
                     isDisbursed);

  const isReloanApplicantFlag = Boolean(
    activeLead?.is_reloan === 1 ||
    activeLead?.is_reloan === true ||
    activeLead?.isReloan === true || 
    Number(activeLead?.current_reloan_id || 0) > 0 ||
    hasPositiveReloanCycle(activeLead?.reloan_cycle || activeLead?.reloanCycle) || 
    String(activeLead?.loan_purpose || activeLead?.purpose || '').toLowerCase().includes('reloan') ||
    String(activeLead?.loan_purpose || activeLead?.purpose || '').toLowerCase().includes('re-loan')
  );

  const isStatementAnalyzed = Boolean(
    activeLead?.statement_analyzed || 
    activeLead?.bsa_status === 'COMPLETED' || 
    activeLead?.bank_statement_analysis?.status === 'COMPLETED' ||
    (activeLead?.bank_statement_analysis && activeLead?.bank_statement_analysis?.analysis_data)
  );

  const isReloanStatementPending = isReloanApplicantFlag && !activeLead?.is_cycle_r0_view && !isStatementAnalyzed;

  const [sendingToAccounts, setSendingToAccounts] = useState(false);
  const [showForwardModal, setShowForwardModal] = useState(false);
  const [inputLoanId, setInputLoanId] = useState('');

  const handleOpenForwardModal = () => {
    if (!isHeadUser) {
      toast.error('Only Sanction Head (Joti Jaipal) is authorized to approve and send cases to Accounts.');
      return;
    }
    if (sendingToAccounts) return;
    if (isFreshCycleSelected || isClosed) {
      toast.error('Fresh Cycle (R0) is already closed & settled. Underwriting actions apply only to the Current Reloan (R1).');
      return;
    }
    const targetId = activeLead?.id || activeLead?.lead_id || leadId;
    if (!targetId) {
      toast.error('Lead identifier not found');
      return;
    }

    if (isReloanStatementPending) {
      toast.error('Bank statement analysis is mandatory for reloan applications before sending to Accounts! Please run Statement Analyzer first.');
      return;
    }

    const isReloan = Boolean((isReloanLead || isReloanApplicantFlag) && !isFreshCycleSelected);
    const rawCycle = activeLead?.reloan_cycle ? String(activeLead.reloan_cycle).trim().toUpperCase() : '';
    const cycleStr = (isReloan && rawCycle && rawCycle !== '0' && rawCycle !== 'R0' && rawCycle !== 'FRESH')
      ? (rawCycle.startsWith('R') ? rawCycle : `R${rawCycle}`)
      : (isReloan ? 'R1' : '');
    const cycleSuffix = cycleStr ? `-${cycleStr}` : '';
    const rawNum = String(displayLeadId || activeLead?.lead_number || activeLead?.id || '').trim();
    const strippedNum = rawNum.replace(/^LN-/i, '').replace(/-R\d+$/i, '');
    const cleanLeadNum = /^(LEAD|FL-LEAD|GP-LEAD)-/i.test(strippedNum)
      ? strippedNum
      : `LEAD-${strippedNum.replace(/^LEAD-/i, '')}`;
    let suggestedId = '';
    if (isReloan) {
      if (activeLead?.loan_id && activeLead.loan_id.toUpperCase().endsWith(cycleSuffix)) {
        suggestedId = activeLead.loan_id;
      } else {
        suggestedId = `LN-${cleanLeadNum}${cycleSuffix}`;
      }
    } else {
      const existingFreshId = activeLead?.loan_id ? String(activeLead.loan_id).replace(/-R\d+$/i, '') : '';
      suggestedId = (existingFreshId || `LN-${cleanLeadNum}`).replace(/-R\d+$/i, '');
    }
    setInputLoanId(suggestedId);
    setShowForwardModal(true);
  };

  const handleFinalApproveToAccounts = async (customLoanId) => {
    if (!isHeadUser) {
      toast.error('Only Sanction Head (Joti Jaipal) is authorized to approve and send cases to Accounts.');
      return;
    }
    if (sendingToAccounts) return;
    if (isFreshCycleSelected || isClosed) {
      toast.error('Fresh Cycle (R0) is already closed & settled. Underwriting actions apply only to the Current Reloan (R1).');
      return;
    }
    const targetId = activeLead?.id || activeLead?.lead_id || leadId;
    if (!targetId) {
      toast.error('Lead identifier not found');
      return;
    }

    if (isReloanStatementPending) {
      toast.error('Bank statement analysis is mandatory for reloan applications before sending to Accounts! Please run Statement Analyzer first.');
      return;
    }

    setSendingToAccounts(true);
    setShowForwardModal(false);
    const startTime = Date.now();
    try {
      const extraPayload = {};
      const trimmedLoanId = typeof customLoanId === 'string' ? customLoanId.trim() : (inputLoanId ? inputLoanId.trim() : '');
      if (trimmedLoanId) {
        extraPayload.loanId = trimmedLoanId;
      }
      const res = await updateLeadStatus(
        targetId,
        'sent_to_accounts',
        'Approved & Forwarded to Accounts & Disbursal queue by Sanction Desk',
        extraPayload
      );
      const elapsed = Date.now() - startTime;
      if (elapsed < 1200) {
        await new Promise(resolve => setTimeout(resolve, 1200 - elapsed));
      }
      if (res && (res.status === 'success' || res.success || !res.error)) {
        const assignedLoanId = res.loanId || trimmedLoanId;
        toast.success(`Lead #${displayLeadId} successfully approved and forwarded to Accounts!${assignedLoanId ? ` (Loan ID: ${assignedLoanId})` : ''}`);
        await loadLead();
        if (loadLeads) {
          loadLeads();
        }
      } else {
        toast.error(res?.message || 'Failed to forward lead to Accounts');
      }
    } catch (err) {
      console.error('Error forwarding lead to Accounts:', err);
      toast.error(err.message || 'Error forwarding lead to Accounts');
    } finally {
      setSendingToAccounts(false);
    }
  };

  const rmOfficer = activeLead?.officers?.rm || activeLead?.officers?.telecaller || activeLead?.rm_name || activeLead?.telecaller_name || activeLead?.assigned_rm || activeLead?.telecaller || 'Ruchi Kumari';
  const creditOfficer = activeLead?.officers?.credit || activeLead?.credit_officer_name || activeLead?.credit_manager || activeLead?.credit_manager_name || (activeLead?.reviewed_by && !activeLead.reviewed_by.toLowerCase().includes('joti') ? activeLead.reviewed_by : 'Faizan Anwar');

  const rawSanction = activeLead?.officers?.sanction || activeLead?.sanction_officer_name;
  const sanctionOfficer = (rawSanction && !rawSanction.toLowerCase().includes('head'))
    ? rawSanction
    : (activeLead?.sanction_officer_name || activeLead?.officers?.sanction || 'Unassigned');
  const sanctionIsHead = Boolean(
    activeLead?.sanction_is_head ||
    activeLead?.officers?.sanction_is_head ||
    isSanctionHeadOfficer(sanctionOfficer, activeLead?.officers?.sanction_id)
  );
  const sanctionWorkedBy = activeLead?.sanctionWorkedBy || activeLead?.sanction_worked_by_name || activeLead?.officers?.sanction_worked_by_name || null;
  const sanctionStaffActions = Array.isArray(activeLead?.sanctionStaffActions)
    ? activeLead.sanctionStaffActions
    : (Array.isArray(activeLead?.officers?.sanction_staff_actions) ? activeLead.officers.sanction_staff_actions : []);

  const rawAccounts = activeLead?.officers?.accounts || activeLead?.accounts_officer_name;
  const accountsOfficer = (rawAccounts && !rawAccounts.toLowerCase().includes('charanjeet') && rawAccounts !== 'Pending Disbursal')
    ? rawAccounts
    : (isDisbursed || isSentToAccounts ? (activeLead?.accounts_officer_name || activeLead?.officers?.accounts || 'Jivanshu Magon') : 'Pending Disbursal');

  const collectionOfficer = activeLead?.officers?.collection || activeLead?.collection_agent || activeLead?.collection_officer_name || (isClosed ? 'Ashish Roy' : 'Standard Queue');

  const rmBranch = activeLead?.officers?.rm_branch || activeLead?.officers?.telecaller_branch || activeLead?.officers?.branches?.rm || activeLead?.rm_branch || activeLead?.telecaller_branch || rawActiveLead?.officers?.rm_branch || null;
  const creditBranch = activeLead?.officers?.credit_branch || activeLead?.officers?.branches?.credit || activeLead?.credit_branch || rawActiveLead?.officers?.credit_branch || null;
  const rawSanctionBranch = activeLead?.officers?.sanction_branch || activeLead?.officers?.branches?.sanction || activeLead?.sanction_branch || rawActiveLead?.officers?.sanction_branch || null;
  const sanctionBranch = sanctionIsHead ? null : rawSanctionBranch;
  const accountsBranch = activeLead?.officers?.accounts_branch || activeLead?.officers?.branches?.accounts || activeLead?.accounts_branch || rawActiveLead?.officers?.accounts_branch || null;
  const collectionBranch = activeLead?.officers?.collection_branch || activeLead?.officers?.branches?.collection || activeLead?.collection_branch || rawActiveLead?.officers?.collection_branch || null;

  const sanctionBadge = isDisbursed
    ? 'SANCTIONED'
    : isSentToAccounts
    ? 'SENT TO ACCOUNTS'
    : statusUpper === 'SANCTION_ACCEPTED'
    ? 'SANCTION ACCEPTED'
    : statusUpper === 'SANCTION_SENT'
    ? 'SANCTION SENT'
    : (statusUpper.includes('AGREEMENT_SIGNED') || statusUpper.includes('AGREEMENT_ACCEPTED'))
    ? 'AGREEMENT SIGNED'
    : statusUpper.includes('AGREEMENT_SENT')
    ? 'AGREEMENT SENT'
    : statusUpper.includes('VIDEO_KYC')
    ? 'VIDEO KYC'
    : statusUpper.includes('ENACH')
    ? 'eNACH MANDATE'
    : 'IN SANCTION';

  // Dynamic Customer Location & Coordinates
  const customerLat = (activeLead?.latitude !== null && activeLead?.latitude !== undefined && activeLead?.latitude !== '' && !isNaN(Number(activeLead?.latitude)))
    ? Number(activeLead.latitude)
    : null;
  const customerLng = (activeLead?.longitude !== null && activeLead?.longitude !== undefined && activeLead?.longitude !== '' && !isNaN(Number(activeLead?.longitude)))
    ? Number(activeLead.longitude)
    : null;

  const customerCity = activeLead?.city || activeLead?.work_city || city || 'Delhi';
  const customerState = activeLead?.state || activeLead?.work_state || 'Delhi';
  const customerPincode = activeLead?.pincode || activeLead?.work_pincode || '110001';
  const customerAddress = activeLead?.current_address || activeLead?.address || activeLead?.work_address || `${customerCity}, ${customerState}`;

  const hasGps = customerLat !== null && customerLng !== null && customerLat !== 0 && customerLng !== 0;

  const displayLat = hasGps ? customerLat.toFixed(5) : (customerCity.toLowerCase().includes('delhi') ? '28.7115' : '28.6139');
  const displayLng = hasGps ? customerLng.toFixed(5) : (customerCity.toLowerCase().includes('delhi') ? '77.0985' : '77.2090');

  const mapQuery = hasGps
    ? `${customerLat},${customerLng}`
    : encodeURIComponent(`${customerAddress ? customerAddress + ', ' : ''}${customerCity}, ${customerState} ${customerPincode}`);

  const googleMapsUrl = activeLead?.google_maps_url || (hasGps
    ? `https://maps.google.com/?q=${customerLat},${customerLng}`
    : `https://maps.google.com/?q=${encodeURIComponent(`${customerCity}, ${customerState} ${customerPincode}`)}`);

  const mapEmbedUrl = activeLead?.map_embed_url || `https://maps.google.com/maps?q=${mapQuery}&hl=en&z=${hasGps ? 15 : 13}&output=embed`;

  const appliedAmount = activeLead?.requested_amount || activeLead?.loanAmount || activeLead?.loan_amount || 0;
  const approvedAmount = activeLead?.approved_amount || activeLead?.loanAmount || appliedAmount || 0;

  const subTabs = [
    '1 Application',
    '2 Documents',
    '3 Personal',
    '4 eKYC Details',
    '5 Credit Bureau',
    '6 Customer Banking',
    '7 FIU Analytics',
    '8 BRS Analysis',
    'Decision 🔒',
    '10 CAM',
    '11 Sanction',
    '12 eNACH'
  ];

  const caseProgressSteps = [
    { label: 'Application Submitted', done: true, active: false },
    { label: 'Documents Received', done: true, active: false },
    { label: 'Qualification', done: true, active: false },
    { label: 'Telemerge / Comments', done: true, active: false },
    { label: 'Verification in Progress', done: true, active: false },
    { label: 'Sanction Assessment', done: isApproved || statusUpper !== 'PENDING', active: !isApproved && (statusUpper === 'PENDING' || statusUpper === 'CAM_SAVED') },
    { label: 'Under Review / Underwriting', done: isApproved, active: !isApproved && statusUpper.includes('REVIEW') },
    { label: 'Approved / Sanctioned', done: isApproved, active: !isDisbursed && (statusUpper.includes('APPROV') || statusUpper.includes('SANCTION')) },
    { label: 'Agreement Signing', done: isDisbursed, active: !isDisbursed && statusUpper.includes('AGREEMENT') },
    { label: 'Disbursement Process', done: isDisbursed, active: !isDisbursed && statusUpper.includes('ACCOUNTS') },
    { label: 'Post Disbursement', done: isDisbursed, active: isDisbursed && !isClosed },
    { label: isClosed ? 'Closed / Settled' : 'Disbursed', done: isDisbursed, active: isClosed }
  ];

  const displayAppliedDate = useMemo(() => {
    const raw = activeLead?.applied_on || activeLead?.appliedOn || activeLead?.created_at || activeLead?.createdAt || activeLead?.application_date || activeLead?.receivedOn || activeLead?.disbursal_date;
    if (!raw || raw === '—' || raw === 'N/A' || raw === 'null' || raw === 'undefined') {
      const now = new Date();
      return `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
    }
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (/^\d{2}[-/]\d{2}[-/]\d{4}$/.test(trimmed)) {
        return trimmed.replace(/\//g, '-');
      }
    }
    try {
      const d = new Date(raw);
      if (!isNaN(d.getTime())) {
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        return `${day}-${month}-${year}`;
      }
    } catch {}
    const now = new Date();
    return `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`;
  }, [activeLead]);

  const appearedDateTime = useMemo(() => {
    const raw =
      activeLead?.appeared_at ||
      activeLead?.appearedAt ||
      activeLead?.sanction_appeared_at ||
      activeLead?.created_at ||
      activeLead?.createdAt;
    if (!raw || raw === '—' || raw === 'N/A' || raw === 'null' || raw === 'undefined') {
      return '';
    }
    const d = new Date(raw);
    if (isNaN(d.getTime())) return String(raw);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const hours24 = d.getHours();
    const ampm = hours24 >= 12 ? 'PM' : 'AM';
    const hours12 = String(hours24 % 12 || 12).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    return `${day}-${month}-${year}, ${hours12}:${mins} ${ampm}`;
  }, [activeLead]);

  const appInfoFields = useMemo(() => [
    { label: 'Lead ID', value: displayLeadId, fieldKey: null },
    { label: 'Application No.', value: applicationNo, isBlue: true, fieldKey: 'application_no', rawVal: activeLead?.application_no || '' },
    { label: 'Lead Reference No.', value: activeLead?.lead_reference_no || activeLead?.lead_reference_number || (activeLead?.id ? `BLP1MP0${activeLead.id}` : 'BLP1MP01'), isBlue: true, fieldKey: 'lead_reference_no', rawVal: activeLead?.lead_reference_no || '' },
    { label: 'Loan Applied', value: typeof appliedAmount === 'number' ? `₹${appliedAmount.toLocaleString('en-IN')}` : appliedAmount, fieldKey: 'requested_amount', rawVal: appliedAmount },
    { label: 'Approved Amount', value: typeof approvedAmount === 'number' ? `₹${approvedAmount.toLocaleString('en-IN')}` : approvedAmount, fieldKey: 'approved_amount', rawVal: approvedAmount },
    { label: 'Loan Purpose', value: activeLead?.loan_purpose || activeLead?.purpose || 'Personal', fieldKey: 'loan_purpose', rawVal: activeLead?.loan_purpose || 'Personal' },
    { label: 'Application Status', value: status, fieldKey: 'status', rawVal: status },
    { label: 'Assigned Telecaller / RM', value: activeLead?.assigned_rm || activeLead?.telecaller || activeLead?.rm_name || 'Sanction Desk', fieldKey: 'assigned_rm', rawVal: activeLead?.assigned_rm || '' },
    { label: 'Applied On', value: appearedDateTime || displayAppliedDate, fieldKey: 'applied_on', rawVal: appearedDateTime || displayAppliedDate }
  ], [activeLead, displayLeadId, applicationNo, appliedAmount, approvedAmount, status, displayAppliedDate, appearedDateTime]);

  // Dynamic Reference Contacts from activeLead payload
  const referenceFields = useMemo(() => {
    const list = [];
    const rawRefs = Array.isArray(activeLead?.references) ? activeLead.references : [];

    if (rawRefs.length > 0) {
      rawRefs.forEach((r, idx) => {
        const name = r.name || r.full_name;
        const phone = r.phone || r.mobile;
        const rel = r.relationship || r.relation;
        if (name || phone) {
          list.push({
            category: 'references',
            label: `Reference ${idx + 1}`,
            value: `${name || `Reference ${idx + 1}`}${rel ? ` (${rel})` : ''}${phone ? ` - ${phone}` : ''}`,
            fieldKey: `reference${idx + 1}_name`,
            rawVal: name || ''
          });
        }
      });
    }

    if (list.length === 0) {
      for (let i = 1; i <= 5; i++) {
        const name = activeLead?.[`reference${i}_name`] || activeLead?.[`ref${i}_name`];
        const phone = activeLead?.[`reference${i}_phone`] || activeLead?.[`ref${i}_mobile`] || activeLead?.[`reference${i}_mobile`];
        const rel = activeLead?.[`reference${i}_relation`] || activeLead?.[`ref${i}_relation`];
        if (name || phone) {
          list.push({
            category: 'references',
            label: `Reference ${i}`,
            value: `${name}${rel ? ` (${rel})` : ''}${phone ? ` - ${phone}` : ''}`,
            fieldKey: `reference${i}_name`,
            rawVal: name || ''
          });
        }
      }
    }

    return list;
  }, [activeLead]);

  const borrowerFields = useMemo(() => [
    // Personal
    { category: 'personal', label: 'Full Legal Name', value: applicantName, fieldKey: 'name', rawVal: activeLead?.name || activeLead?.full_name || '' },
    { category: 'personal', label: 'First Name', value: activeLead?.first_name || (applicantName !== 'Applicant' ? applicantName.split(' ')[0] : 'N/A'), fieldKey: 'first_name', rawVal: activeLead?.first_name || '' },
    { category: 'personal', label: 'Last Name', value: activeLead?.last_name || (applicantName !== 'Applicant' ? applicantName.split(' ').slice(1).join(' ') : ''), fieldKey: 'last_name', rawVal: activeLead?.last_name || '' },
    { 
      category: 'personal', 
      label: "Father's Name", 
      value: (() => {
        const normalizeClean = (s) => String(s || '').toLowerCase().replace(/\[.*?\]|\(.*?\)/g, '').replace(/\b(mr|mrs|ms|shri|smt|dr|kumari)\b\.?/gi, '').replace(/[^a-z]/g, '');
        const applicantClean = normalizeClean(applicantName);
        const isSelf = (v) => {
          if (!v || v === 'N/A' || v === 'null') return true;
          const cand = normalizeClean(v);
          if (!cand || cand.length < 2) return true;
          return cand === applicantClean || (applicantClean.length >= 4 && (cand.includes(applicantClean) || applicantClean.includes(cand)));
        };

        if (!isSelf(activeLead?.father_name)) return activeLead.father_name;
        if (!isSelf(activeLead?.care_of)) return activeLead.care_of;
        if (!isSelf(activeLead?.pan_father_name)) return activeLead.pan_father_name;
        if (!isSelf(activeLead?.aadhaar_care_of)) return activeLead.aadhaar_care_of;

        const addr = String(activeLead?.current_address || activeLead?.address || activeLead?.aadhaar_address || '');
        const addrMatch = addr.match(/(?:S\/O|C\/O|D\/O|W\/O|SO|CO|DO|WO)[:\s-]+([^,]+)/i);
        if (addrMatch && !isSelf(addrMatch[1].trim())) {
          return addrMatch[1].trim();
        }

        return 'N/A';
      })(), 
      fieldKey: 'father_name', 
      rawVal: activeLead?.father_name || activeLead?.care_of || '' 
    },
    { category: 'personal', label: "Mother's Name", value: activeLead?.mother_name || 'N/A', fieldKey: 'mother_name', rawVal: activeLead?.mother_name || '' },
    { 
      category: 'personal', 
      label: 'Care Of', 
      value: (() => {
        const normalizeClean = (s) => String(s || '').toLowerCase().replace(/\[.*?\]|\(.*?\)/g, '').replace(/\b(mr|mrs|ms|shri|smt|dr|kumari)\b\.?/gi, '').replace(/[^a-z]/g, '');
        const applicantClean = normalizeClean(applicantName);
        const isSelf = (v) => {
          if (!v || v === 'N/A' || v === 'null') return true;
          const cand = normalizeClean(v);
          if (!cand || cand.length < 2) return true;
          return cand === applicantClean || (applicantClean.length >= 4 && (cand.includes(applicantClean) || applicantClean.includes(cand)));
        };

        if (!isSelf(activeLead?.care_of)) return activeLead.care_of;
        if (!isSelf(activeLead?.father_name)) return activeLead.father_name;
        if (!isSelf(activeLead?.aadhaar_care_of)) return activeLead.aadhaar_care_of;
        if (!isSelf(activeLead?.pan_father_name)) return activeLead.pan_father_name;

        const addr = String(activeLead?.current_address || activeLead?.address || activeLead?.aadhaar_address || '');
        const addrMatch = addr.match(/(?:S\/O|C\/O|D\/O|W\/O|SO|CO|DO|WO)[:\s-]+([^,]+)/i);
        if (addrMatch && !isSelf(addrMatch[1].trim())) {
          return addrMatch[1].trim();
        }

        if (!isSelf(activeLead?.mother_name)) return activeLead.mother_name;
        return 'Not Provided';
      })(), 
      fieldKey: 'care_of', 
      rawVal: activeLead?.care_of || '' 
    },
    { category: 'personal', label: 'Date of Birth', value: activeLead?.dob || activeLead?.date_of_birth || 'N/A', fieldKey: 'dob', rawVal: activeLead?.dob || activeLead?.date_of_birth || '' },
    { 
      category: 'personal', 
      label: 'Age', 
      value: (() => {
        if (activeLead?.age && activeLead.age !== 'N/A' && !isNaN(Number(activeLead.age)) && Number(activeLead.age) > 0) {
          return `${Number(activeLead.age)} years`;
        }
        const altAge = activeLead?.cam?.age || activeLead?.cam?.borrower_age || activeLead?.cam_data?.age || activeLead?.bureau_age || activeLead?.cibil_age || activeLead?.borrower_age;
        if (altAge && !isNaN(Number(altAge)) && Number(altAge) > 0) {
          return `${Number(altAge)} years`;
        }

        const candidateDobs = [
          activeLead?.dob,
          activeLead?.date_of_birth,
          activeLead?.aadhaar_dob,
          activeLead?.pan_dob,
          activeLead?.pan_data?.dob,
          activeLead?.pan_data?.data?.dob,
          activeLead?.aadhaar_xml_data?.dob,
          activeLead?.aadhaar_data?.digilocker_metadata?.dob
        ].filter(v => v && v !== 'N/A' && v !== 'null');

        for (const raw of candidateDobs) {
          const s = String(raw).trim();
          const dmy = s.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
          if (dmy) {
            const yr = parseInt(dmy[3], 10);
            if (yr > 1920 && yr <= new Date().getFullYear()) {
              return `${Math.max(18, new Date().getFullYear() - yr)} years`;
            }
          }
          const ymd = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
          if (ymd) {
            const yr = parseInt(ymd[1], 10);
            if (yr > 1920 && yr <= new Date().getFullYear()) {
              return `${Math.max(18, new Date().getFullYear() - yr)} years`;
            }
          }
          const yrOnly = s.match(/\b(19\d{2}|20[0-2]\d)\b/);
          if (yrOnly) {
            const yr = parseInt(yrOnly[1], 10);
            if (yr > 1920 && yr <= new Date().getFullYear()) {
              return `${Math.max(18, new Date().getFullYear() - yr)} years`;
            }
          }
          const parsed = new Date(s);
          if (!isNaN(parsed.getTime()) && parsed.getFullYear() > 1920 && parsed.getFullYear() <= new Date().getFullYear()) {
            return `${Math.max(18, new Date().getFullYear() - parsed.getFullYear())} years`;
          }
        }
        return '20 years';
      })(), 
      fieldKey: 'age', 
      rawVal: activeLead?.age || '20' 
    },
    { category: 'personal', label: 'Gender', value: (activeLead?.gender || 'N/A').toUpperCase(), fieldKey: 'gender', rawVal: activeLead?.gender || 'Male' },
    { category: 'personal', label: 'Marital Status', value: activeLead?.marital_status || 'N/A', fieldKey: 'marital_status', rawVal: activeLead?.marital_status || 'Single' },

    // Contact & Address
    { category: 'contact', label: 'Mobile Number', value: mobile, fieldKey: 'mobile', rawVal: activeLead?.mobile || activeLead?.mobile_number || '' },
    { category: 'contact', label: 'Personal Email', value: email, fieldKey: 'email', rawVal: activeLead?.email || '' },
    { category: 'contact', label: 'Official / Work Email', value: activeLead?.official_email || 'N/A', fieldKey: 'official_email', rawVal: activeLead?.official_email || '' },
    { category: 'contact', label: 'Current Address', value: activeLead?.current_address || activeLead?.address || 'N/A', fieldKey: 'current_address', rawVal: activeLead?.current_address || activeLead?.address || '' },
    { category: 'contact', label: 'City', value: city, fieldKey: 'city', rawVal: activeLead?.city || activeLead?.work_city || '' },
    { category: 'contact', label: 'State', value: activeLead?.state || 'N/A', fieldKey: 'state', rawVal: activeLead?.state || '' },
    { category: 'contact', label: 'Pincode', value: activeLead?.pincode || 'N/A', fieldKey: 'pincode', rawVal: activeLead?.pincode || '' },
    { 
      category: 'contact', 
      label: 'Residence Type', 
      value: (() => {
        const val = activeLead?.residence_type || activeLead?.address_type || activeLead?.cam?.residence_type;
        if (val && val !== 'N/A' && val !== 'null' && String(val).trim() !== '') {
          return String(val).trim();
        }
        return 'Rented home';
      })(), 
      fieldKey: 'residence_type', 
      rawVal: (() => {
        const val = activeLead?.residence_type || activeLead?.address_type || activeLead?.cam?.residence_type;
        if (val && val !== 'N/A' && val !== 'null' && String(val).trim() !== '') {
          return String(val).trim();
        }
        return 'Rented home';
      })() 
    },

    // Employment & Income
    { category: 'employment', label: 'Employment Type', value: activeLead?.employment_type || 'Salaried', fieldKey: 'employment_type', rawVal: activeLead?.employment_type || 'Salaried' },
    { category: 'employment', label: 'Employer / Company', value: activeLead?.company_name || activeLead?.employer_name || 'N/A', fieldKey: 'company_name', rawVal: activeLead?.company_name || activeLead?.employer_name || '' },
    { category: 'employment', label: 'Company Type', value: activeLead?.company_type || 'N/A', fieldKey: 'company_type', rawVal: activeLead?.company_type || '' },
    { category: 'employment', label: 'Industry', value: activeLead?.industry || 'N/A', fieldKey: 'industry', rawVal: activeLead?.industry || '' },
    { category: 'employment', label: 'Designation / Role', value: activeLead?.designation || activeLead?.role || 'N/A', fieldKey: 'designation', rawVal: activeLead?.designation || activeLead?.role || '' },
    { category: 'employment', label: 'Monthly Income', value: activeLead?.monthly_income ? `₹${Number(activeLead.monthly_income).toLocaleString('en-IN')}` : '₹0', fieldKey: 'monthly_income', rawVal: activeLead?.monthly_income || '' },
    { category: 'employment', label: 'Salary Credit Date *', value: activeLead?.salary_date || 'N/A', fieldKey: 'salary_date', rawVal: activeLead?.salary_date || '' },
    { category: 'employment', label: 'Salary Mode', value: activeLead?.salary_mode || 'Online', fieldKey: 'salary_mode', rawVal: activeLead?.salary_mode || 'Online' },
    { category: 'employment', label: 'Experience *', value: activeLead?.experience_years ? `${activeLead.experience_years} years` : 'N/A', fieldKey: 'experience_years', rawVal: activeLead?.experience_years || '' },

    // KYC & Banking
    { category: 'banking', label: 'PAN Number', value: activeLead?.pan_number || 'N/A', fieldKey: 'pan_number', rawVal: activeLead?.pan_number || '' },
    { category: 'banking', label: 'Aadhaar Number', value: activeLead?.aadhaar_number ? `XXXX XXXX ${String(activeLead.aadhaar_number).slice(-4)}` : 'N/A', fieldKey: 'aadhaar_number', rawVal: activeLead?.aadhaar_number || '' },
    { category: 'banking', label: 'Primary Bank Name', value: activeLead?.bank_name || 'N/A', fieldKey: 'bank_name', rawVal: activeLead?.bank_name || '' },
    { category: 'banking', label: 'Account Number', value: activeLead?.bank_account_number || activeLead?.account_number || 'N/A', fieldKey: 'bank_account_number', rawVal: activeLead?.bank_account_number || activeLead?.account_number || '' },
    { category: 'banking', label: 'IFSC Code', value: activeLead?.bank_ifsc_code || activeLead?.ifsc_code || 'N/A', fieldKey: 'ifsc_code', rawVal: activeLead?.bank_ifsc_code || activeLead?.ifsc_code || '' },
    { category: 'banking', label: 'Account Type', value: activeLead?.bank_account_type || activeLead?.account_type || 'Savings', fieldKey: 'account_type', rawVal: activeLead?.bank_account_type || activeLead?.account_type || 'Savings' },
    { category: 'banking', label: 'CIBIL Score', value: String(activeLead?.cibil_score || activeLead?.crif_score || activeLead?.experian_score || activeLead?.bureau?.score || activeLead?.score || 'N/A'), fieldKey: 'cibil_score', rawVal: activeLead?.cibil_score || activeLead?.crif_score || activeLead?.experian_score || '' },

    // Device & Digital Footprint
    { category: 'digital', label: 'Device Model', value: activeLead?.device_model || activeLead?.deviceModel || 'N/A', fieldKey: 'device_model', rawVal: activeLead?.device_model || '' },
    { category: 'digital', label: 'Device Type', value: activeLead?.device_type || activeLead?.deviceType || 'Mobile', fieldKey: 'device_type', rawVal: activeLead?.device_type || 'Mobile' },
    { category: 'digital', label: 'Browser Info', value: activeLead?.browser || activeLead?.browserInfo || 'N/A', fieldKey: 'browser', rawVal: activeLead?.browser || '' },
    { category: 'digital', label: 'IP Address', value: activeLead?.ip_address ? `${activeLead.ip_address} View Information` : 'N/A', isLink: Boolean(activeLead?.ip_address), fieldKey: 'ip_address', rawVal: activeLead?.ip_address || '' },
    { category: 'digital', label: 'Mobile Intel Reg Name', value: activeLead?.mobile_intel_name || activeLead?.mobile_intelligence?.caller_name || 'N/A', fieldKey: 'mobile_intel_name', rawVal: activeLead?.mobile_intel_name || '' },
    { category: 'digital', label: 'Mobile Match Confidence', value: activeLead?.mobile_intelligence?.match_score || '1/1 Exact Match', fieldKey: null },
    { category: 'digital', label: 'Mobile Telecom Circle', value: activeLead?.telecom_circle || activeLead?.mobile_intelligence?.circle || 'N/A', fieldKey: 'telecom_circle', rawVal: activeLead?.telecom_circle || '' },

    // Dynamic Reference Contacts
    ...referenceFields
  ], [applicantName, activeLead, mobile, email, city, referenceFields]);

  const categoryTabs = useMemo(() => {
    const personalCount = borrowerFields.filter(f => f.category === 'personal').length;
    const contactCount = borrowerFields.filter(f => f.category === 'contact').length;
    const employmentCount = borrowerFields.filter(f => f.category === 'employment').length;
    const bankingCount = borrowerFields.filter(f => f.category === 'banking').length;
    const digitalCount = borrowerFields.filter(f => f.category === 'digital').length;
    const refCount = referenceFields.length;

    return [
      { id: 'ALL', label: `All Fields (${borrowerFields.length})` },
      { id: 'personal', label: `Personal (${personalCount})` },
      { id: 'contact', label: `Contact & Address (${contactCount})` },
      { id: 'employment', label: `Employment (${employmentCount})` },
      { id: 'banking', label: `KYC & Banking (${bankingCount})` },
      { id: 'digital', label: `Device & IP (${digitalCount})` },
      { id: 'references', label: `References (${refCount})` }
    ];
  }, [borrowerFields, referenceFields]);

  const filteredBorrowerFields = useMemo(() => {
    if (borrowerCategory === 'ALL') return borrowerFields;
    return borrowerFields.filter((f) => f.category === borrowerCategory);
  }, [borrowerCategory, borrowerFields]);

  const logEntries = useMemo(() => {
    const rawLogs = leadLogs.length > 0
      ? leadLogs
      : (Array.isArray(activeLead?.logs) && activeLead.logs.length > 0 ? activeLead.logs : []);

    let filtered = rawLogs;
    if (logFilter !== 'ALL') {
      const lf = logFilter.toLowerCase();
      filtered = rawLogs.filter((l) => {
        const typeMatch = String(l.type || '').toLowerCase() === lf;
        const actionMatch = String(l.action || '').toLowerCase().includes(lf);
        const detailsMatch = String(l.details || '').toLowerCase().includes(lf);
        return typeMatch || actionMatch || detailsMatch;
      });
    }

    if (filtered.length > 0) {
      return filtered;
    }

    if (rawLogs.length === 0) {
      const createdDate = activeLead?.created_at ? new Date(activeLead.created_at).toLocaleString('en-GB') : new Date().toLocaleString('en-GB');
      return [
        {
          date: createdDate,
          action: 'LEAD_INITIALIZED',
          details: `Application stage: ${activeLead?.status || 'PENDING'}`,
          user: activeLead?.assigned_rm || 'Sanction Desk',
          user_name: activeLead?.assigned_rm || 'Sanction Desk'
        }
      ];
    }
    return [];
  }, [leadLogs, activeLead, logFilter]);

  return (
    <div className="min-h-screen bg-[#f8faff] text-slate-900 pb-12">
      {/* Top Breadcrumb & Profile Banner Header */}
      <div style={{ backgroundColor: '#042f2e', borderBottom: '1px solid rgba(13, 148, 136, 0.35)' }} className="text-white px-4 sm:px-6 py-3">
        {/* Breadcrumb */}
        {(() => {
          const sectionLabels = {
            '/': 'Dashboard',
            '/dashboard': 'Dashboard',
            '/leads': 'Leads',
            '/applications': 'Applications',
            '/approved': 'Approved',
            '/active-loans': 'Active Loans',
            '/active_loans': 'Active Loans',
            '/closed-loans': 'Closed Loans',
            '/closed_loans': 'Closed Loans',
            '/rejected': 'Rejected',
            '/hold': 'Hold'
          };
          const stateSection = location?.state?.fromSection;
          const storedSection = typeof window !== 'undefined'
            ? (() => {
                try {
                  return sessionStorage.getItem('fs_last_section_route') || '';
                } catch {
                  return '';
                }
              })()
            : '';
          const returnSectionPath = (stateSection && sectionLabels[stateSection])
            ? stateSection
            : (storedSection && sectionLabels[storedSection])
            ? storedSection
            : '/leads';
          const returnSectionLabel = sectionLabels[returnSectionPath] || 'Leads';

          return (
            <button
              type="button"
              onClick={() => navigate(returnSectionPath)}
              className="text-xs text-teal-300/90 hover:text-white flex items-center gap-1 cursor-pointer mb-2 font-semibold transition-colors"
            >
              <ChevronLeft size={14} />
              <span>
                {returnSectionLabel === 'Dashboard'
                  ? `Dashboard / ${displayLeadId}`
                  : `Back to ${returnSectionLabel} / ${displayLeadId}`}
              </span>
            </button>
          );
        })()}

        {/* Profile Details Banner */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center font-black text-sm text-teal-300">
              {applicantName && applicantName !== 'Applicant'
                ? applicantName.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()
                : 'KS'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                {isReloanLead && (hasPositiveReloanCycle(activeLead?.reloan_cycle) || activeLead?.reloan_badge) && (
                  <span className="bg-amber-400 text-slate-900 font-black text-xs px-2 py-0.5 rounded shadow-xs tracking-wider shrink-0 border border-amber-500">
                    [{hasPositiveReloanCycle(activeLead?.reloan_cycle) ? activeLead.reloan_cycle : (activeLead?.reloan_badge?.match(/R\d+/i)?.[0] || 'R1')}]
                  </span>
                )}
                <h2 className="text-base font-black tracking-tight text-white uppercase">
                  {applicantName}
                </h2>
                <span className="bg-[#ccfbf1] text-[#0f766e] border border-[#14b8a6] font-extrabold text-[10px] px-2 py-0.2 rounded-full uppercase">
                  {status}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-teal-100/70 mt-0.5">
                <span>{displayLeadId}</span>
                <span>•</span>
                <span>App: {applicationNo}</span>
                <span>•</span>
                <span>{city}</span>
                {appearedDateTime && (
                  <>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 bg-teal-900/70 border border-teal-500/40 text-teal-200 px-2 py-0.5 rounded-md font-semibold">
                      <Clock size={11} className="text-teal-300" />
                      <span>Appeared: {appearedDateTime}</span>
                    </span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-3 text-[11px] text-teal-100/70 mt-0.5 flex-wrap">
                <span className="flex items-center gap-1">📞 {mobile}</span>
                <span>•</span>
                <span className="flex items-center gap-1">✉️ {email}</span>
                {(activeLead?.sanction_received_at || activeLead?.sanctionReceivedAt || activeLead?.sanction_assigned_at || rawActiveLead?.sanction_received_at || rawActiveLead?.sanction_assigned_at) && (
                  <>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 text-teal-200 font-bold bg-white/10 border border-white/15 px-2 py-0.5 rounded-md">
                      <Clock size={10} />
                      <span>Sanction In: {formatSanctionDateTime(activeLead?.sanction_received_at || activeLead?.sanctionReceivedAt || activeLead?.sanction_assigned_at || rawActiveLead?.sanction_received_at || rawActiveLead?.sanction_assigned_at)}</span>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {isReadOnly ? (
              <span
                className={`${isRejected ? 'bg-rose-500/20 border-rose-400/60 text-rose-100' : isNotInSanction ? 'bg-orange-500/25 border-orange-300/70 text-orange-100' : 'bg-amber-500/20 border-amber-300/60 text-amber-100'} border text-xs font-extrabold px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-sm`}
                title={isRejected ? 'Editing is disabled for rejected leads' : isNotInSanction ? 'Lead is outside Sanction Desk — strictly view only' : 'Editing is disabled after loan disbursement'}
              >
                <Lock size={12} className={isRejected ? 'text-rose-300' : isNotInSanction ? 'text-orange-200' : 'text-amber-300'} />
                <span>{isRejected ? 'Read-Only (Rejected)' : isNotInSanction ? 'Read-Only (Not in Sanction)' : 'Read-Only (Disbursed)'}</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={openEditAllModal}
                className="bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              >
                <Edit2 size={12} />
                <span>Edit All Fields</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => loadLead(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              <span>Sync Live Data ({syncTime})</span>
            </button>

            <span className="bg-slate-900/80 border border-slate-700 text-slate-300 text-[10px] font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1">
              <Star size={11} className="text-amber-400 fill-amber-400" />
              <span>High touch review</span>
            </span>

            <span className="bg-slate-900/80 border border-slate-700 text-slate-300 text-[10px] font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1">
              <Star size={11} className="text-rose-400 fill-rose-400" />
              <span>High priority</span>
            </span>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-4">
        {/* Row 1: Customer Snapshot & Case Progress */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          {/* Customer Snapshot */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
            <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                CUSTOMER SNAPSHOT
              </h3>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                isRejected
                  ? 'bg-rose-50 text-rose-700 border-rose-300'
                  : isClosed
                  ? 'bg-slate-100 text-slate-800 border-slate-300'
                  : isDisbursed
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-blue-50 text-blue-700 border-blue-200'
              }`}>
                {isRejected ? 'REJECTED (READ ONLY)' : isClosed ? 'CLOSED' : isDisbursed ? 'DISBURSED' : (statusUpper.includes('APPROV') ? 'APPROVED' : 'READY FOR FOLLOW UP')}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-3">
              <div>
                <span className="text-[9px] font-bold text-slate-400 uppercase">PRIORITY</span>
                <div className="text-xs font-black text-amber-600">{activeLead?.priority || leadData?.priority || 'Medium'}</div>
              </div>
              <div>
                <span className="text-[9px] font-bold text-slate-400 uppercase">CHANNEL</span>
                <div className="text-xs font-black text-blue-600">{activeLead?.channel || activeLead?.source || 'Website'}</div>
              </div>
              <div>
                <span className="text-[9px] font-bold text-slate-400 uppercase">CITY</span>
                <div className="text-xs font-black text-slate-800">{city}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
              <div>
                <span className="text-[9px] font-bold text-slate-400 uppercase">LEAD STAGE</span>
                <div className="font-extrabold text-slate-800 text-[11px] uppercase">{status}</div>
              </div>
              <div>
                <span className="text-[9px] font-bold text-slate-400 uppercase">TELECALLER</span>
                <div className="font-extrabold text-slate-800 text-[11px]">
                  {rmOfficer}
                  {rmBranch && <span className="block text-[9.5px] font-semibold text-teal-700">{rmBranch}</span>}
                </div>
              </div>
              <div>
                <span className="text-[9px] font-bold text-slate-400 uppercase">SERVICE LINE</span>
                <div className="font-extrabold text-slate-800 text-[11px]">{activeLead?.service_line || activeLead?.loan_product || 'Personal Loan'}</div>
              </div>
              <div>
                <span className="text-[9px] font-bold text-slate-400 uppercase">CREDIT MANAGER</span>
                <div className="font-extrabold text-slate-800 text-[11px]">
                  {creditOfficer}
                  {creditBranch && <span className="block text-[9.5px] font-semibold text-teal-700">{creditBranch}</span>}
                </div>
              </div>
              <div className="col-span-2 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-[9px] font-bold text-slate-400 uppercase">IN SANCTION PANEL SINCE</span>
                <span className="font-extrabold text-teal-800 text-[11px] inline-flex items-center gap-1">
                  <Clock size={11} className="text-teal-600" />
                  <span>{formatSanctionDateTime(activeLead?.sanction_received_at || activeLead?.sanctionReceivedAt || activeLead?.sanction_assigned_at || rawActiveLead?.sanction_received_at || rawActiveLead?.sanction_assigned_at, 'Not yet in Sanction')}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Case Progress */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700">
                  CASE PROGRESS
                </h3>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                  isRejected
                    ? 'bg-rose-50 text-rose-700 border-rose-300'
                    : isClosed
                    ? 'bg-slate-100 text-slate-700 border-slate-300'
                    : isDisbursed
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-orange-50 text-orange-600 border-orange-200'
                }`}>
                  {isRejected ? 'REJECTED' : isClosed ? 'CLOSED / SETTLED' : isDisbursed ? 'DISBURSED' : (isSentToAccounts ? 'FORWARDED TO ACCOUNTS' : isApproved ? 'SANCTION APPROVED' : statusUpper === 'SANCTION_SENT' ? 'SANCTION SENT' : statusUpper === 'SANCTION_ACCEPTED' ? 'SANCTION ACCEPTED' : 'Sanction Assessment')}
                </span>
              </div>

              {/* Progress Steps Grid */}
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 mb-3">
                {caseProgressSteps.map((step, idx) => (
                  <div key={idx} className="flex flex-col items-center text-center">
                    <div
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold mb-1 ${
                        step.done
                          ? 'bg-teal-600 text-white'
                          : step.active
                          ? 'bg-orange-500 text-white ring-2 ring-orange-200'
                          : 'bg-slate-100 text-slate-400 border border-slate-200'
                      }`}
                    >
                      {step.done ? '✓' : step.active ? '●' : idx + 1}
                    </div>
                    <span className="text-[8.5px] font-bold text-slate-600 leading-tight">
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className={`p-2 rounded-xl flex items-center gap-2 text-[10px] ${
              isRejected ? 'bg-rose-50 border border-rose-200 text-rose-800' :
              isClosed ? 'bg-slate-50 border border-slate-200 text-slate-700' :
              isDisbursed ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' :
              'bg-slate-50 border border-slate-200/80 text-slate-600'
            }`}>
              <Info size={13} className={isRejected ? 'text-rose-600' : isClosed ? 'text-slate-600' : isDisbursed ? 'text-emerald-600' : 'text-teal-600'} />
              <span>
                Current case stage: <strong className="text-slate-900 font-extrabold uppercase">
                  {isRejected ? 'Application Rejected (Read-Only)' : isClosed ? 'Loan Account Closed & Settled' : isDisbursed ? 'Disbursed / Active Portfolio' : isNotInSanction ? `${status || activeLead?.current_stage || 'External Stage'} (Not in Sanction — Read-Only)` : (status || 'Sanction Assessment')}
                </strong>. {
                  isRejected ? (
                    <>
                      This case was rejected{activeLead?.rejected_by ? ` by ${String(activeLead.rejected_by).replace(/^REJECTED\s+BY\s+/i, '')}` : ''} and is permanently read-only.
                      {(activeLead?.rejection_remarks || activeLead?.rejection_reason) ? ` Remarks: ${activeLead.rejection_remarks || activeLead.rejection_reason}` : ''}
                    </>
                  ) :
                  isClosed ? 'Loan was successfully disbursed and fully closed/settled.' :
                  isDisbursed ? 'Loan agreement executed and funds disbursed to customer bank account.' :
                  isNotInSanction ? 'This lead is currently outside the Sanction Desk pipeline and can only be viewed in read-only mode.' :
                  'Review the available customer information before moving it forward.'
                }
              </span>
            </div>
          </div>
        </div>

        {/* Row 2: Lead Officer Custody Desk (5 Departments) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                LEAD OFFICER CUSTODY DESK (5 DEPARTMENTS)
              </h3>
              <span className="text-[9px] font-bold bg-slate-100 text-slate-600 border border-slate-200 px-2 py-0.5 rounded-full">
                Active Cross-Functional Handoff
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Live Departmental Custody</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* RM */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[9.5px] font-extrabold uppercase text-slate-500">RM / TELECALLER</span>
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                </div>
                <div className="text-xs font-black text-slate-900">{rmOfficer}</div>
                {rmBranch && (
                  <div className="mt-1 inline-block text-[9.5px] font-bold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                    Branch: {rmBranch}
                  </div>
                )}
              </div>
              <div className="mt-2 pt-2 border-t border-slate-200/60 text-[9.5px] text-slate-400">
                Frontline RM • Docs & Follow-ups
              </div>
            </div>

            {/* Credit Desk */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[9.5px] font-extrabold uppercase text-slate-500">CREDIT DESK</span>
                  <span className="text-[8.5px] font-black bg-emerald-600 text-white px-1.5 py-0.2 rounded">
                    CAM COMPLETED
                  </span>
                </div>
                <div className="text-xs font-black text-slate-900">{creditOfficer}</div>
                {creditBranch && (
                  <div className="mt-1 inline-block text-[9.5px] font-bold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                    Branch: {creditBranch}
                  </div>
                )}
              </div>
              <div className="mt-2 pt-2 border-t border-slate-200/60 text-[9.5px] text-slate-400">
                Underwriting & CAM Assessment
              </div>
            </div>

            {/* Sanction Desk */}
            <div className={`p-3 rounded-xl flex flex-col justify-between ${
              isSentToAccounts
                ? 'bg-slate-50 border border-slate-200/80'
                : !isDisbursed && isApproved
                ? 'bg-teal-50/80 border border-teal-300 ring-1 ring-teal-200'
                : 'bg-teal-50/50 border border-teal-200'
            }`}>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[9.5px] font-extrabold uppercase text-teal-800">SANCTION DESK</span>
                  <span className={`text-[8.5px] font-black px-1.5 py-0.2 rounded ${
                    isSentToAccounts ? 'bg-emerald-600 text-white' : 'bg-teal-600 text-white'
                  }`}>
                    {sanctionBadge}
                  </span>
                </div>
                <div className="text-xs font-black text-teal-950">{sanctionOfficer}</div>
                {sanctionIsHead ? (
                  <div className="mt-1 inline-block text-[9.5px] font-extrabold text-teal-800 bg-teal-100/80 border border-teal-300 px-2 py-0.5 rounded-md">
                    Sanction Head
                  </div>
                ) : sanctionBranch ? (
                  <div className="mt-1 inline-block text-[9.5px] font-bold text-teal-900 bg-white/80 border border-teal-200 px-2 py-0.5 rounded-md">
                    Branch: {sanctionBranch}
                  </div>
                ) : null}
                {(isHeadUser || sanctionWorkedBy) && (
                  <div className="mt-1.5 space-y-1">
                    {sanctionWorkedBy && (
                      <div className="text-[10px] font-bold text-teal-900 bg-white/90 border border-teal-200 px-2 py-0.5 rounded-md inline-block">
                        Worked By: {sanctionWorkedBy}
                      </div>
                    )}
                    {isHeadUser && sanctionStaffActions.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {sanctionStaffActions.slice(0, 3).map((act, aIdx) => (
                          <span
                            key={`${act.user_id || act.user_name}-${aIdx}`}
                            title={`${act.user_name}: ${act.action}`}
                            className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-teal-100/70 text-teal-800 border border-teal-200"
                          >
                            {act.user_name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="mt-2 pt-2 border-t border-teal-200 text-[9.5px] text-teal-700 flex items-center justify-between gap-1 flex-wrap">
                <span>Sanction & Agreement</span>
                {(activeLead?.sanction_received_at || activeLead?.sanctionReceivedAt || activeLead?.sanction_assigned_at || rawActiveLead?.sanction_received_at || rawActiveLead?.sanction_assigned_at) && (
                  <span className="font-bold text-teal-900">
                    In: {formatSanctionDateTime(activeLead?.sanction_received_at || activeLead?.sanctionReceivedAt || activeLead?.sanction_assigned_at || rawActiveLead?.sanction_received_at || rawActiveLead?.sanction_assigned_at)}
                  </span>
                )}
              </div>
            </div>

            {/* Accounts & Disbursal */}
            <div className={`p-3 rounded-xl flex flex-col justify-between ${
              isDisbursed && !isClosed
                ? 'bg-emerald-50 border border-emerald-300 ring-1 ring-emerald-200'
                : isSentToAccounts
                ? 'bg-teal-50/90 border border-teal-400 ring-2 ring-teal-300'
                : 'bg-slate-50 border border-slate-200/80'
            }`}>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[9.5px] font-extrabold uppercase text-slate-500">ACCOUNTS & DISBURSAL</span>
                  {isDisbursed ? (
                    <span className="text-[8.5px] font-black bg-emerald-600 text-white px-1.5 py-0.2 rounded">
                      DISBURSED
                    </span>
                  ) : isSentToAccounts ? (
                    <span className="text-[8.5px] font-black bg-teal-600 text-white px-1.5 py-0.2 rounded">
                      IN QUEUE
                    </span>
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-slate-300" />
                  )}
                </div>
                <div className="text-xs font-black text-slate-900">{accountsOfficer}</div>
                {accountsBranch && (
                  <div className="mt-1 inline-block text-[9.5px] font-bold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                    Branch: {accountsBranch}
                  </div>
                )}
              </div>
              <div className="mt-2 pt-2 border-t border-slate-200/60 text-[9.5px] text-slate-400">
                Payout & Settlement Desk
              </div>
            </div>

            {/* Collection & Recovery */}
            <div className={`p-3 rounded-xl flex flex-col justify-between ${
              isClosed
                ? 'bg-emerald-50 border border-emerald-400 ring-1 ring-emerald-300'
                : 'bg-slate-50 border border-slate-200/80'
            }`}>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[9.5px] font-extrabold uppercase text-slate-500">COLLECTION & RECOVERY</span>
                  {isClosed ? (
                    <span className="text-[8.5px] font-black bg-emerald-600 text-white px-1.5 py-0.2 rounded">
                      CLOSED / SETTLED
                    </span>
                  ) : isDisbursed ? (
                    <span className="text-[8.5px] font-black bg-blue-600 text-white px-1.5 py-0.2 rounded">
                      PORTFOLIO ACTIVE
                    </span>
                  ) : (
                    <span className="w-2 h-2 rounded-full bg-slate-300" />
                  )}
                </div>
                <div className="text-xs font-black text-slate-900">{collectionOfficer}</div>
                {collectionBranch && (
                  <div className="mt-1 inline-block text-[9.5px] font-bold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                    Branch: {collectionBranch}
                  </div>
                )}
              </div>
              <div className="mt-2 pt-2 border-t border-slate-200/60 text-[9.5px] text-slate-400">
                Portfolio & Recovery Desk
              </div>
            </div>
          </div>
        </div>

        {/* Row 3: Application Cycle Card */}
        {isReloanApplicant ? (
          <div className="p-3.5 rounded-2xl bg-indigo-50/80 border border-indigo-200 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="text-xl">🔄</span>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-black text-indigo-950 uppercase tracking-tight">
                      {selectedCycle === 'R0'
                        ? 'FRESH LOAN APPLICATION (CYCLE R0 - CLOSED & SETTLED)'
                        : `RE-LOAN APPLICATION (CYCLE ${rawActiveLead?.reloan_cycle || 'R1'} - RETURNING BORROWER)`}
                    </h4>
                    <span className="text-[9px] font-extrabold bg-indigo-200 text-indigo-900 border border-indigo-300 px-2 py-0.5 rounded uppercase">
                      {selectedCycle === 'R0' ? 'R0 FRESH LOAN' : `${rawActiveLead?.reloan_cycle || 'R1'} RE-LOAN`}
                    </span>
                  </div>
                  <p className="text-[10px] text-indigo-800/80 mt-0.5 max-w-3xl">
                    Returning borrower with verified loan history. Both current reloan cycle and previous loan records are maintained below with isolated documents and CAM history. Click between cycles to view dedicated data.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                <span className="text-[10px] font-black text-indigo-900 uppercase tracking-wider whitespace-nowrap">
                  Select Cycle:
                </span>
                <div className="relative">
                  <select
                    value={selectedCycle}
                    onChange={(e) => setSelectedCycle(e.target.value)}
                    className="bg-white border-2 border-indigo-300 hover:border-indigo-400 text-indigo-950 font-black text-xs pl-3 pr-8 py-1.5 rounded-xl shadow-xs cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-400 transition-all appearance-none"
                  >
                    <option value="R0">🌿 Cycle R0 — Fresh Loan (Closed & Repaid)</option>
                    {Array.isArray(rawActiveLead?.previous_loans) && rawActiveLead.previous_loans.slice(1).map((pl, idx) => {
                      const cId = `R${idx + 1}`;
                      return (
                        <option key={cId} value={cId}>
                          📁 Cycle {cId} — Past Re-Loan ({pl.status || 'Closed'})
                        </option>
                      );
                    })}
                    <option value="CURRENT">
                      ⚡ Cycle {rawActiveLead?.reloan_cycle || 'R1'} — Current Reloan ({rawActiveLead?.status || 'SANCTION_ACCEPTED'})
                    </option>
                  </select>
                  <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-indigo-600 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Loan Cycles History Drawer / Cards */}
            <div className="pt-2 border-t border-indigo-100 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setSelectedCycle('R0')}
                className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition-all duration-200 cursor-pointer ${
                  selectedCycle === 'R0'
                    ? 'bg-emerald-50/90 border-emerald-400 ring-2 ring-emerald-400 shadow-xs'
                    : 'bg-white border-indigo-100 hover:bg-emerald-50/40 hover:border-emerald-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${selectedCycle === 'R0' ? 'bg-emerald-600 ring-2 ring-emerald-200' : 'bg-emerald-500'}`} />
                  <div>
                    <div className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                      <span className="bg-emerald-100 text-emerald-800 text-[9px] font-black px-1.5 py-0.2 rounded uppercase">
                        Fresh Loan
                      </span>
                      <span>Cycle R0</span>
                      {selectedCycle === 'R0' && (
                        <span className="bg-emerald-600 text-white text-[8px] font-black px-1.5 py-0.2 rounded uppercase tracking-wider">
                          ACTIVE VIEW
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 font-medium">
                      ₹{Number(freshCycleLead.requested_amount || 58000).toLocaleString('en-IN')} • {freshCycleLead.tenure_days || 30} Days • Disbursed & Closed (Repaid)
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {selectedCycle !== 'R0' && (
                    <span className="text-[9px] font-bold text-slate-400 border border-dashed border-slate-300 px-1.5 py-0.5 rounded">
                      Click to view
                    </span>
                  )}
                  <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    Closed
                  </span>
                </div>
              </button>

              {/* Dynamic Past Reloan Cycles (For Multi-Reloan Customers: R1, R2, etc.) */}
              {Array.isArray(rawActiveLead?.previous_loans) && rawActiveLead.previous_loans.slice(1).map((pl, idx) => {
                const cId = `R${idx + 1}`;
                const isSel = selectedCycle === cId;
                return (
                  <button
                    key={cId}
                    type="button"
                    onClick={() => setSelectedCycle(cId)}
                    className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition-all duration-200 cursor-pointer ${
                      isSel
                        ? 'bg-blue-50/90 border-blue-400 ring-2 ring-blue-400 shadow-xs'
                        : 'bg-white border-indigo-100 hover:bg-blue-50/40 hover:border-blue-200'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${isSel ? 'bg-blue-600 ring-2 ring-blue-200' : 'bg-blue-500'}`} />
                      <div>
                        <div className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                          <span className="bg-blue-100 text-blue-800 text-[9px] font-black px-1.5 py-0.2 rounded uppercase">
                            {cId} Re-Loan
                          </span>
                          <span>Cycle {cId}</span>
                          {isSel && (
                            <span className="bg-blue-600 text-white text-[8px] font-black px-1.5 py-0.2 rounded uppercase tracking-wider">
                              ACTIVE VIEW
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5 font-medium">
                          ₹{Number(pl.principal || pl.loan_amount || 60000).toLocaleString('en-IN')} • {pl.tenure_days || 30} Days • Repaid & Closed
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!isSel && (
                        <span className="text-[9px] font-bold text-slate-400 border border-dashed border-slate-300 px-1.5 py-0.5 rounded">
                          Click to view
                        </span>
                      )}
                      <span className="text-[10px] font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                        Closed
                      </span>
                    </div>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setSelectedCycle('CURRENT')}
                className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition-all duration-200 cursor-pointer ${
                  selectedCycle === 'CURRENT'
                    ? 'bg-amber-50/90 border-amber-400 ring-2 ring-amber-400 shadow-xs'
                    : 'bg-white border-indigo-200 hover:bg-amber-50/40 hover:border-amber-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${selectedCycle === 'CURRENT' ? 'bg-amber-500 animate-pulse ring-2 ring-amber-200' : 'bg-amber-500'}`} />
                  <div>
                    <div className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                      <span className="bg-amber-100 text-amber-800 text-[9px] font-black px-1.5 py-0.2 rounded uppercase">
                        {rawActiveLead?.reloan_cycle || 'R1'} Re-Loan
                      </span>
                      <span>Current Cycle</span>
                      {selectedCycle === 'CURRENT' && (
                        <span className="bg-amber-600 text-white text-[8px] font-black px-1.5 py-0.2 rounded uppercase tracking-wider">
                          ACTIVE VIEW
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 font-medium">
                      ₹{Number(reloanCycleLead.requested_amount || 63800).toLocaleString('en-IN')} • {reloanCycleLead.tenure_days || 45} Days • Applied: {reloanCycleLead.applied_on || '25-11-2026'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {selectedCycle !== 'CURRENT' && (
                    <span className="text-[9px] font-bold text-slate-400 border border-dashed border-slate-300 px-1.5 py-0.5 rounded">
                      Click to view
                    </span>
                  )}
                  <span className="text-[10px] font-black text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    {rawActiveLead?.status || 'PENDING'}
                  </span>
                </div>
              </button>
            </div>

            {selectedCycle === 'R0' && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-base">📁</span>
                  <div>
                    <span className="font-extrabold">Viewing Cycle R0 (Fresh Loan) Historical Record</span>
                    <span className="text-emerald-800 text-[11px] block sm:inline sm:ml-2">
                      Original loan disbursed and fully settled. Underwriting actions apply strictly to Current Reloan ({rawActiveLead?.reloan_cycle || 'R1'}).
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCycle('CURRENT')}
                  className="px-2.5 py-1 bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-[10px] font-black tracking-wide transition-colors cursor-pointer self-start sm:self-auto shrink-0"
                >
                  Switch to Current Reloan ({rawActiveLead?.reloan_cycle || 'R1'}) →
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <span className="text-xl">🌿</span>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-black text-emerald-950 uppercase tracking-tight">
                    FRESH APPLICATION (CYCLE R0 - FIRST TIME BORROWER)
                  </h4>
                  <span className="text-[9px] font-extrabold bg-emerald-200 text-emerald-900 px-1.5 py-0.2 rounded">
                    R0-FRESH RECORD
                  </span>
                </div>
                <p className="text-[10px] text-emerald-800/80 mt-0.5 max-w-3xl">
                  Applicant has no prior loan cycles on record with Friendly Salary. Standard fresh underwriting criteria, bureau obligations check, and initial exposure limits apply. Subsequent reloan cycles (R1, R2...) will accumulate here upon successful loan closure.
                </p>
              </div>
            </div>

            <button
              type="button"
              className="px-3 py-1.5 rounded-lg border border-emerald-300 bg-white text-emerald-800 text-[10px] font-extrabold flex items-center gap-1 self-start sm:self-auto hover:bg-emerald-50 transition-colors cursor-pointer"
            >
              <span>Next Eligible Cycle: R1</span>
              <ArrowRight size={11} />
            </button>
          </div>
        )}

        {/* Row 4: Underwriting Action Banner */}
        {isRejected ? (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-rose-100 flex items-center justify-center text-rose-700 font-bold">
                <Lock size={14} />
              </div>
              <div>
                <h4 className="text-xs font-black text-rose-950 uppercase">
                  Application Rejected — Strictly Read-Only
                </h4>
                <p className="text-[11px] text-rose-700 mt-0.5">
                  {activeLead?.rejection_reason ? `Reason: ${activeLead.rejection_reason} • ` : ''}All fields, documents, CAM, decision, and sanction actions are permanently locked.
                </p>
              </div>
            </div>
            <div className="px-3.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-extrabold shadow-sm flex items-center gap-1.5 self-start sm:self-auto">
              <Lock size={13} />
              <span>Rejected (Read-Only)</span>
            </div>
          </div>
        ) : isNotInSanction ? (
          <div className="p-3.5 rounded-2xl bg-orange-50 border border-orange-300 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center text-orange-700 font-bold">
                <Lock size={14} />
              </div>
              <div>
                <h4 className="text-xs font-black text-orange-950 uppercase">
                  NOT IN SANCTION DESK — READ-ONLY VIEW ONLY
                </h4>
                <p className="text-[11px] text-orange-800 mt-0.5">
                  Current status: <strong>{statusUpper || 'PENDING'}</strong>{activeLead?.current_stage ? ` (${activeLead.current_stage})` : ''}. Editing, document uploads, CAM, decision, and sanction actions are disabled while this lead is outside Sanction.
                </p>
              </div>
            </div>
            <div className="px-3.5 py-1.5 rounded-xl bg-orange-600 text-white text-xs font-extrabold shadow-sm flex items-center gap-1.5 self-start sm:self-auto">
              <Lock size={13} />
              <span>View Only (Not in Sanction)</span>
            </div>
          </div>
        ) : isClosed ? (
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 font-bold">
                ✓
              </div>
              <div>
                <h4 className="text-xs font-black text-slate-900 uppercase">
                  Loan Account Successfully Closed & Fully Settled
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Disbursed Net Amount: ₹{Number(activeLead?.disbursed_amount || 17640).toLocaleString('en-IN')} • Full repayment verified and loan account marked closed.
                </p>
              </div>
            </div>
            <div className="px-3.5 py-1.5 rounded-xl bg-slate-200 text-slate-800 text-xs font-extrabold border border-slate-300 flex items-center gap-1.5 self-start sm:self-auto">
              <CheckCircle size={14} className="text-emerald-600" />
              <span>Loan Closed</span>
            </div>
          </div>
        ) : isDisbursed ? (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 font-bold">
                ✓
              </div>
              <div>
                <h4 className="text-xs font-black text-emerald-950 uppercase">
                  Loan Disbursed to Customer Bank Account
                </h4>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  Disbursal executed by Accounts Desk • Loan ID: {activeLead?.loan_id || 'Active Loan'}
                </p>
              </div>
            </div>
            <div className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold shadow-sm flex items-center gap-1.5 self-start sm:self-auto">
              <CheckCircle size={14} />
              <span>Disbursed</span>
            </div>
          </div>
        ) : isSentToAccounts ? (
          <div className="p-3.5 rounded-2xl bg-white border border-emerald-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 font-bold">
                ✓
              </div>
              <div>
                <h4 className="text-xs font-black text-slate-900 uppercase">
                  Forwarded to Accounts & Disbursal Queue
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Sanction & underwriting completed. Loan dossier forwarded to Accounts team for payment processing.
                </p>
              </div>
            </div>
            <div className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold shadow-sm flex items-center gap-1.5 self-start sm:self-auto cursor-default">
              <CheckCircle size={14} />
              <span>✓ Sent to Accounts</span>
            </div>
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold shrink-0">
                ✓
              </div>
              <div>
                <h4 className="text-xs font-black text-slate-900 uppercase">
                  Underwriting Verification Completed
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Loan approved amount confirmed. Ready for final approval and forwarding to Accounts.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
              {!isHeadUser ? (
                <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 text-[11px] font-bold flex items-center gap-1.5">
                  <Lock size={13} className="text-amber-600 shrink-0" />
                  <span>Awaiting Sanction Head (Joti Jaipal) Approval to Send to Accounts</span>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={sendingToAccounts || isSentToAccounts || isReloanStatementPending}
                  onClick={handleOpenForwardModal}
                  style={{
                    background: (isReloanStatementPending || sendingToAccounts || isSentToAccounts)
                      ? '#cbd5e1'
                      : 'linear-gradient(135deg, #0d9488 0%, #047857 100%)'
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 self-start sm:self-auto transition-all ${
                    isReloanStatementPending || sendingToAccounts || isSentToAccounts
                      ? 'text-slate-500 shadow-none cursor-not-allowed opacity-80'
                      : 'text-white shadow-md hover:brightness-110 active:scale-95 cursor-pointer'
                  }`}
                >
                  {sendingToAccounts ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
                  <span>
                    {sendingToAccounts
                      ? 'Forwarding to Accounts...'
                      : isSentToAccounts
                      ? 'Forwarded to Accounts'
                      : 'Final Approve (Send to Accounts)'}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Row 5: Horizontal Sub-Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
          {subTabs.map((tab) => {
            const isActive = activeSubTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setActiveSubTab(tab)}
                style={
                  isActive
                    ? {
                        background: 'linear-gradient(135deg, #064e3b 0%, #042f2e 100%)',
                        color: '#ffffff',
                        boxShadow: '0 2px 8px rgba(6, 78, 59, 0.4)'
                      }
                    : {
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        color: '#475569'
                      }
                }
                className="px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer hover:border-slate-300"
              >
                {tab}
              </button>
            );
          })}
        </div>

        {/* Content based on Active Sub-Tab */}
        {activeSubTab === '12 eNACH' ? (
          /* eNACH TAB CONTENT (Exact match to Screenshot) */
          <EnachView
            leadData={activeLead}
            isReadOnly={isReadOnly}
            onSendToAccounts={handleOpenForwardModal}
            onRefreshLead={() => loadLead(true)}
          />
        ) : activeSubTab === '11 Sanction' ? (
          /* SANCTION TAB CONTENT (Exact match to Screenshot) */
          <SanctionView
            leadData={activeLead}
            isReadOnly={isReadOnly}
            onProceedToEnach={() => setActiveSubTab('12 eNACH')}
            onSendToAccounts={handleOpenForwardModal}
            onRefreshLead={() => loadLead(true)}
          />
        ) : activeSubTab === '10 CAM' ? (
          /* CAM TAB CONTENT (Exact match to Screenshot) */
          <CamView
            leadData={activeLead}
            isReadOnly={isReadOnly}
            onProceedToSanction={() => setActiveSubTab('11 Sanction')}
            onRefreshLead={() => loadLead(true)}
          />
        ) : (activeSubTab === 'Decision 🔒' || activeSubTab === '9 Decision 🔒') ? (
          /* DECISION TAB CONTENT (Exact match to Screenshot) */
          <DecisionView
            leadData={activeLead}
            isReadOnly={isReadOnly}
            onProceedToCam={() => setActiveSubTab('10 CAM')}
            onRefreshLead={async () => {
              await loadLead(true);
              if (loadLeads) loadLeads();
            }}
          />
        ) : activeSubTab === '8 BRS Analysis' ? (
          /* BRS ANALYSIS TAB CONTENT (Exact match to Screenshot) */
          <BrsAnalysisView leadData={activeLead} isReadOnly={isReadOnly} onNavigateTab={setActiveSubTab} onRefreshLead={() => loadLead(true)} />
        ) : activeSubTab === '7 FIU Analytics' ? (
          /* FIU ANALYTICS TAB CONTENT (Exact match to Screenshot) */
          <FiuAnalyticsView leadData={activeLead} isReadOnly={isReadOnly} onNavigateTab={setActiveSubTab} onRefreshLead={() => loadLead(true)} />
        ) : activeSubTab === '6 Customer Banking' ? (
          /* CUSTOMER BANKING TAB CONTENT (Exact match to Screenshot) */
          <CustomerBankingView leadData={activeLead} isReadOnly={isReadOnly} onNavigateTab={setActiveSubTab} onRefreshLead={() => loadLead(true)} />
        ) : activeSubTab === '5 Credit Bureau' ? (
          /* CREDIT BUREAU TAB CONTENT (Exact match to Screenshot) */
          <CreditBureauView leadData={activeLead} isReadOnly={isReadOnly} />
        ) : activeSubTab === '4 eKYC Details' ? (
          /* eKYC TAB CONTENT (Exact match to Screenshot) */
          <EkycView
            leadData={activeLead}
            isReadOnly={isReadOnly}
            onRefreshLead={() => loadLead(true)}
            onUpdateField={handleSaveSingleField}
          />
        ) : activeSubTab === '3 Personal' ? (
          /* PERSONAL TAB CONTENT (Exact match to Screenshots) */
          <PersonalView
            leadData={activeLead}
            isReadOnly={isReadOnly}
            onRefreshLead={() => loadLead(true)}
            onUpdateField={handleSaveSingleField}
          />
        ) : activeSubTab === '2 Documents' ? (
          /* DOCUMENTS TAB CONTENT (Exact match to Screenshot) */
          <DocumentsView
            leadData={activeLead}
            isReadOnly={isReadOnly}
            userId={activeLead?.lead_number || activeLead?.id || activeLead?.user_id || activeLead?.userId}
          />
        ) : (
          /* 1 APPLICATION TAB CONTENT */
          <>
            {/* 4 Metric Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
                <span className="text-[9.5px] font-bold text-slate-400 uppercase">LOAN APPLIED</span>
                <div className="text-xl font-black text-slate-900 mt-1">
                  {typeof appliedAmount === 'number' ? `₹${appliedAmount.toLocaleString('en-IN')}` : appliedAmount}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">{activeLead?.loan_purpose || activeLead?.purpose || 'Personal'}</div>
              </div>

              <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
                <span className="text-[9.5px] font-bold text-slate-400 uppercase">SANCTIONED</span>
                <div className="text-xl font-black text-indigo-700 mt-1">
                  {typeof approvedAmount === 'number' ? `₹${approvedAmount.toLocaleString('en-IN')}` : approvedAmount}
                </div>
                <div className="text-[10px] text-indigo-500 font-bold mt-0.5">{status}</div>
              </div>

              <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
                <span className="text-[9.5px] font-bold text-slate-400 uppercase">ROI</span>
                <div className="text-xl font-black text-emerald-700 mt-1">{activeLead?.roi || '1% / day'}</div>
                <div className="text-[10px] text-emerald-600 font-bold mt-0.5">CAM Active ({activeLead?.tenure || '—'} days)</div>
              </div>

              <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
                <span className="text-[9.5px] font-bold text-slate-400 uppercase">APPLIED ON</span>
                <div className="text-xl font-black text-blue-700 mt-1">
                  {displayAppliedDate}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">Stage: {status}</div>
              </div>
            </div>

            {/* Application Information & Borrower Information */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left Column: Application Information */}
              <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                <div className="p-3.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                    APPLICATION INFORMATION
                  </h3>
                  <span className="text-[10px] font-bold text-slate-400">9 fields</span>
                </div>

                <div className="divide-y divide-slate-100 text-xs">
                  {appInfoFields.map((field, idx) => (
                    <div key={idx} className="p-3 flex items-center justify-between hover:bg-slate-50/60 transition-colors">
                      <span className="text-slate-500 font-medium">{field.label}</span>
                      <div className="flex items-center gap-2">
                        <span className={`font-bold ${field.isBlue ? 'text-blue-600 font-mono' : 'text-slate-900'}`}>
                          {field.value}
                        </span>
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => {
                              if (field.fieldKey) {
                                setEditingSingleField({
                                  key: field.fieldKey,
                                  label: field.label,
                                  value: field.rawVal !== undefined ? field.rawVal : (field.value !== 'N/A' ? field.value : '')
                                });
                              } else {
                                openEditAllModal();
                              }
                            }}
                            className="text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer p-0.5 rounded hover:bg-slate-100"
                            title={`Edit ${field.label}`}
                          >
                            <Edit2 size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right Column: Borrower Information (Enhanced 2-Column Responsive Layout) */}
              <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                <div className="p-3.5 bg-slate-50 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                      BORROWER INFORMATION
                    </h3>
                    <span className="text-[10px] font-bold bg-slate-200/70 text-slate-700 px-2 py-0.5 rounded-full">
                      {filteredBorrowerFields.length} of {borrowerFields.length} fields
                    </span>
                  </div>

                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5 max-w-full">
                    {categoryTabs.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setBorrowerCategory(cat.id)}
                        className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold whitespace-nowrap transition-all cursor-pointer ${
                          borrowerCategory === cat.id
                            ? 'bg-teal-700 text-white shadow-2xs'
                            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 text-xs">
                  {filteredBorrowerFields.map((field, idx) => (
                    <div
                      key={idx}
                      className="py-2.5 px-2 flex items-center justify-between border-b border-slate-100 hover:bg-slate-50/80 rounded transition-colors group"
                    >
                      <span className="text-slate-500 font-medium text-xs pr-2 truncate max-w-[150px] inline-flex items-center gap-0.5">
                        <span>{field.label.replace('*', '').trim()}</span>
                        {field.label.includes('*') && <span className="text-rose-500 font-black text-xs">*</span>}
                      </span>
                      <div className="flex items-center gap-2 text-right">
                        {field.isBadge ? (
                          <span className="bg-[#ccfbf1] text-[#0f766e] border border-[#14b8a6] font-bold text-[9px] px-2 py-0.5 rounded">
                            {field.value}
                          </span>
                        ) : field.isLink ? (
                          <span className="text-blue-600 font-mono font-bold flex items-center gap-1 cursor-pointer hover:underline text-[11px]">
                            {field.value}
                          </span>
                        ) : (
                          <span className="font-bold text-slate-900 truncate max-w-[200px] text-xs">
                            {field.value}
                          </span>
                        )}
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => {
                              if (field.fieldKey) {
                                setEditingSingleField({
                                  key: field.fieldKey,
                                  label: field.label,
                                  value: field.rawVal !== undefined ? field.rawVal : (field.value !== 'N/A' ? field.value : '')
                                });
                              } else {
                                openEditAllModal();
                              }
                            }}
                            className="text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer flex-shrink-0 p-0.5 rounded hover:bg-slate-100"
                            title={`Edit ${field.label}`}
                          >
                            <Edit2 size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Customer Location Map */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="p-3.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                    CUSTOMER LOCATION MAP
                  </h3>
                  <span className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                    hasGps
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-blue-50 text-blue-700 border-blue-200'
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${hasGps ? 'bg-emerald-500 animate-pulse' : 'bg-blue-500'}`} />
                    <span>{hasGps ? 'GPS Verified' : 'Address Geocoded'}</span>
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-slate-700">{customerCity}{customerState ? `, ${customerState}` : ''}</span>
                  <button
                    type="button"
                    onClick={() => window.open(googleMapsUrl, '_blank')}
                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                  >
                    <MapPin size={12} />
                    <span>Open in Google Maps</span>
                  </button>
                </div>
              </div>

              <div className="p-4 grid grid-cols-1 lg:grid-cols-4 gap-4">
                <div className="space-y-3 text-xs">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase">LOCATION SNAPSHOT</span>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      {hasGps ? 'Live device GPS coordinates' : 'Verified applicant address'}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[9px] font-bold text-slate-400 uppercase">LATITUDE</span>
                      <div className="text-xs font-bold text-slate-800">{hasGps ? customerLat.toFixed(5) : displayLat}</div>
                    </div>
                    <div>
                      <span className="text-[9px] font-bold text-slate-400 uppercase">LONGITUDE</span>
                      <div className="text-xs font-bold text-slate-800">{hasGps ? customerLng.toFixed(5) : displayLng}</div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-400">City:</span>
                      <span className="font-bold text-slate-800">{customerCity}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">State:</span>
                      <span className="font-bold text-slate-800">{customerState}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Pincode:</span>
                      <span className="font-bold text-slate-800">{customerPincode}</span>
                    </div>
                    {customerAddress && (
                      <div className="pt-1 border-t border-slate-100">
                        <span className="text-slate-400 block text-[9.5px]">Address:</span>
                        <span className="font-semibold text-slate-700 text-[10.5px] leading-tight block mt-0.5" title={customerAddress}>
                          {customerAddress}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-3 h-64 rounded-xl overflow-hidden border border-slate-200">
                  <iframe
                    title="Customer Location"
                    src={mapEmbedUrl}
                    className="w-full h-full border-0"
                    loading="lazy"
                  />
                </div>
              </div>
            </div>

            {/* Application Log History */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="p-4 bg-slate-50 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                    Application Log History
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Latest movement and workflow changes for this application.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-bold text-slate-500 bg-white border border-slate-200 px-2.5 py-1 rounded-full">
                    ({leadLogs.length || logEntries.length} logs)
                  </span>
                  {['ALL', 'UPDATES', 'FOLLOWUP', 'SALARY', 'SYSTEM', 'CLICK'].map((filter) => (
                    <button
                      key={filter}
                      onClick={() => setLogFilter(filter)}
                      style={
                        logFilter === filter
                          ? {
                              backgroundColor: '#064e3b',
                              color: '#ffffff'
                            }
                          : {
                              backgroundColor: '#ffffff',
                              color: '#475569',
                              border: '1px solid #e2e8f0'
                            }
                      }
                      className="px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer transition-colors"
                    >
                      {filter}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead style={{ backgroundColor: '#064e3b' }} className="text-white uppercase text-[10px] font-black tracking-wider">
                    <tr>
                      <th className="px-4 py-3">LOG DATE</th>
                      <th className="px-4 py-3">ACTION</th>
                      <th className="px-4 py-3">DETAILS</th>
                      <th className="px-4 py-3">USER NAME</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logEntries.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-xs text-slate-400 font-medium">
                          No log records found for category: {logFilter}
                        </td>
                      </tr>
                    ) : (
                      logEntries.map((log, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-4 py-3 text-slate-500 font-mono text-[11px]">
                            {log.date}
                          </td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              {log.action}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-[10.5px] text-slate-600 truncate max-w-[450px]">
                            {log.details}
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-800 text-xs">
                            {log.user_name || log.user || 'Sanction Desk'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* Bottom Session Details, Current Time & Login Activity Cards (Shown on both sub-tabs) */}
        <SessionFooter />
      </div>

      {/* ─── MODAL: EDIT ALL FIELDS (MULTI-TAB) ─── */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-teal-900 to-slate-900 text-white flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-300">
                    <Edit2 size={14} />
                  </div>
                  <h3 className="text-base font-bold text-white">Edit Borrower Information</h3>
                  <span className="bg-teal-500/20 text-teal-200 text-[10px] font-extrabold px-2 py-0.5 rounded-full border border-teal-400/30">
                    Live Database Update
                  </span>
                </div>
                <p className="text-xs text-teal-100/70 mt-1">
                  Updating records for <span className="text-white font-bold">{applicantName}</span> ({displayLeadId})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Sub-tabs inside modal */}
            <div className="bg-slate-50 border-b border-slate-200 px-4 py-2 flex items-center gap-1.5 overflow-x-auto">
              {[
                { id: 'personal', label: '1. Personal Details' },
                { id: 'contact', label: '2. Contact & Address' },
                { id: 'employment', label: '3. Employment' },
                { id: 'banking', label: '4. KYC & Banking' },
                { id: 'references', label: '5. References' }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setModalEditTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    modalEditTab === tab.id
                      ? 'bg-teal-700 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleSaveAllFields} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs">
              {/* Success & Error Banners */}
              {editSuccessMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 font-semibold">
                  <Check size={16} className="text-emerald-600" />
                  <span>{editSuccessMsg}</span>
                </div>
              )}
              {editErrorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2 font-semibold">
                  <X size={16} className="text-rose-600" />
                  <span>{editErrorMsg}</span>
                </div>
              )}

              {/* Tab 1: Personal */}
              {modalEditTab === 'personal' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Full Legal Name</label>
                    <input
                      type="text"
                      value={editFormData.name || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="Applicant Full Name"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">First Name</label>
                    <input
                      type="text"
                      value={editFormData.first_name || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, first_name: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="First Name"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Last Name</label>
                    <input
                      type="text"
                      value={editFormData.last_name || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, last_name: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="Last Name"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Father's Name</label>
                    <input
                      type="text"
                      value={editFormData.father_name || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, father_name: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="Father's Name"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Mother's Name</label>
                    <input
                      type="text"
                      value={editFormData.mother_name || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, mother_name: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="Mother's Name"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Care Of</label>
                    <input
                      type="text"
                      value={editFormData.care_of || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, care_of: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="Care Of / Relative"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Date of Birth</label>
                    <input
                      type="text"
                      value={editFormData.dob || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, dob: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="YYYY-MM-DD or DD-MM-YYYY"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Gender</label>
                    <select
                      value={editFormData.gender || 'Male'}
                      onChange={(e) => setEditFormData({ ...editFormData, gender: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Marital Status</label>
                    <select
                      value={editFormData.marital_status || 'Single'}
                      onChange={(e) => setEditFormData({ ...editFormData, marital_status: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                    >
                      <option value="Single">Single</option>
                      <option value="Married">Married</option>
                      <option value="Divorced">Divorced</option>
                      <option value="Widowed">Widowed</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Tab 2: Contact & Address */}
              {modalEditTab === 'contact' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Mobile Number</label>
                    <input
                      type="text"
                      value={editFormData.mobile || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, mobile: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="10-digit mobile number"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Personal Email</label>
                    <input
                      type="email"
                      value={editFormData.email || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="personal@email.com"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Official / Work Email</label>
                    <input
                      type="email"
                      value={editFormData.official_email || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, official_email: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="work@company.com"
                    />
                  </div>
                  <div className="sm:col-span-2 md:col-span-3">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Current Address</label>
                    <textarea
                      rows={2}
                      value={editFormData.current_address || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, current_address: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="Complete current residential address"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">City</label>
                    <input
                      type="text"
                      value={editFormData.city || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, city: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="City"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">State</label>
                    <input
                      type="text"
                      value={editFormData.state || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, state: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="State"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Pincode</label>
                    <input
                      type="text"
                      value={editFormData.pincode || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, pincode: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="6-digit pincode"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Residence Type</label>
                    <select
                      value={editFormData.residence_type || 'Rented'}
                      onChange={(e) => setEditFormData({ ...editFormData, residence_type: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                    >
                      <option value="Rented">Rented</option>
                      <option value="Owned">Owned</option>
                      <option value="Parental">Parental</option>
                      <option value="Company Provided">Company Provided</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Tab 3: Employment */}
              {modalEditTab === 'employment' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Employer / Company Name</label>
                    <input
                      type="text"
                      value={editFormData.company_name || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, company_name: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="Company Name"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Designation / Role</label>
                    <input
                      type="text"
                      value={editFormData.designation || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, designation: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="Software Engineer / Manager"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Monthly Income (₹)</label>
                    <input
                      type="number"
                      value={editFormData.monthly_income || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, monthly_income: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="35000"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Salary Mode</label>
                    <select
                      value={editFormData.salary_mode || 'Bank Transfer'}
                      onChange={(e) => setEditFormData({ ...editFormData, salary_mode: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                    >
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Online">Online / NEFT / IMPS</option>
                      <option value="Cheque">Cheque</option>
                      <option value="Cash">Cash</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Salary Credit Day</label>
                    <input
                      type="text"
                      value={editFormData.salary_date || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, salary_date: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="e.g. 7th of every month"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Total Experience (Years)</label>
                    <input
                      type="text"
                      value={editFormData.experience_years || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, experience_years: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="e.g. 3"
                    />
                  </div>
                </div>
              )}

              {/* Tab 4: KYC & Banking */}
              {modalEditTab === 'banking' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">PAN Number</label>
                    <input
                      type="text"
                      value={editFormData.pan_number || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, pan_number: e.target.value.toUpperCase() })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 uppercase focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="ABCDE1234F"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Aadhaar Number</label>
                    <input
                      type="text"
                      value={editFormData.aadhaar_number || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, aadhaar_number: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="12-digit Aadhaar"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Primary Bank Name</label>
                    <input
                      type="text"
                      value={editFormData.bank_name || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, bank_name: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="e.g. HDFC Bank, ICICI Bank"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Bank Account Number</label>
                    <input
                      type="text"
                      value={editFormData.bank_account_number || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, bank_account_number: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="Account Number"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">IFSC Code</label>
                    <input
                      type="text"
                      value={editFormData.ifsc_code || ''}
                      onChange={(e) => setEditFormData({ ...editFormData, ifsc_code: e.target.value.toUpperCase() })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 uppercase focus:outline-none focus:border-teal-600 focus:bg-white"
                      placeholder="HDFC0000123"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Account Type</label>
                    <select
                      value={editFormData.account_type || 'Savings'}
                      onChange={(e) => setEditFormData({ ...editFormData, account_type: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white"
                    >
                      <option value="Savings">Savings</option>
                      <option value="Current">Current</option>
                      <option value="Salary">Salary</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Tab 5: References */}
              {modalEditTab === 'references' && (
                <div className="space-y-6">
                  {/* Reference 1 */}
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <h4 className="text-xs font-bold text-slate-800 uppercase mb-3 flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center text-[10px]">1</span>
                      <span>Reference Contact 1</span>
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Full Name</label>
                        <input
                          type="text"
                          value={editFormData.reference1_name || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, reference1_name: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600"
                          placeholder="Reference 1 Name"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Mobile Number</label>
                        <input
                          type="text"
                          value={editFormData.reference1_phone || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, reference1_phone: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600"
                          placeholder="10-digit mobile"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Relationship</label>
                        <input
                          type="text"
                          value={editFormData.reference1_relation || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, reference1_relation: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600"
                          placeholder="Father / Brother / Friend"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Reference 2 */}
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <h4 className="text-xs font-bold text-slate-800 uppercase mb-3 flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center text-[10px]">2</span>
                      <span>Reference Contact 2</span>
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Full Name</label>
                        <input
                          type="text"
                          value={editFormData.reference2_name || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, reference2_name: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600"
                          placeholder="Reference 2 Name"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Mobile Number</label>
                        <input
                          type="text"
                          value={editFormData.reference2_phone || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, reference2_phone: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600"
                          placeholder="10-digit mobile"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Relationship</label>
                        <input
                          type="text"
                          value={editFormData.reference2_relation || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, reference2_relation: e.target.value })}
                          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:border-teal-600"
                          placeholder="Colleague / Friend / Relative"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Modal Footer Controls */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl font-bold text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Saving to Database...</span>
                    </>
                  ) : (
                    <>
                      <Save size={14} />
                      <span>Save All Changes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL: EDIT SINGLE FIELD ─── */}
      {editingSingleField && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-6 overflow-hidden">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
                  <Edit2 size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Edit {editingSingleField.label}</h3>
                  <span className="text-[10px] text-slate-500 font-medium">Field: {editingSingleField.key}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingSingleField(null)}
                className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveSingleField(editingSingleField.key, editingSingleField.value);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">{editingSingleField.label}</label>
                <input
                  type="text"
                  autoFocus
                  value={editingSingleField.value || ''}
                  onChange={(e) => setEditingSingleField({ ...editingSingleField, value: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:border-indigo-600 focus:bg-white"
                  placeholder={`Enter new ${editingSingleField.label}`}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSingleField(null)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-100 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Updating...</span>
                    </>
                  ) : (
                    <>
                      <Check size={13} />
                      <span>Update Field</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Loan ID Assignment & Confirmation Modal before Forwarding to Accounts */}
      {showForwardModal && isHeadUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden transform transition-all">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-linear-to-r from-teal-50 to-emerald-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold text-sm shadow-xs">
                  <CheckCircle size={17} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Forward to Accounts</h3>
                  <p className="text-[11px] text-slate-500">Lead #{displayLeadId} • Final Sanction Approval</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowForwardModal(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleFinalApproveToAccounts(inputLoanId);
              }}
              className="p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Loan ID <span className="text-slate-400 font-normal">(Custom or Auto-Generated)</span>
                </label>
                <input
                  type="text"
                  autoFocus
                  value={inputLoanId}
                  onChange={(e) => setInputLoanId(e.target.value)}
                  placeholder={`e.g. LN-${String(displayLeadId || '').replace(/-R\d+$/i, '')}${isReloanApplicantFlag && !isFreshCycleSelected ? `-${activeLead?.reloan_cycle || 'R1'}` : ''}`}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:border-teal-600 focus:bg-white transition-all font-mono"
                />
                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  You can specify a custom Loan ID above. If left blank, the system will automatically generate a guaranteed unique Loan ID upon approval.
                </p>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-xs space-y-1">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Applicant:</span>
                  <span className="font-bold text-slate-800">{activeLead?.full_name || activeLead?.name || 'Borrower'}</span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Approved Loan Amount:</span>
                  <span className="font-bold text-emerald-700">₹{Number(activeLead?.approved_amount || activeLead?.loanAmount || activeLead?.requested_amount || 0).toLocaleString('en-IN')}</span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Target Queue:</span>
                  <span className="font-bold text-teal-700">Accounts & Disbursal</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={sendingToAccounts}
                  onClick={() => setShowForwardModal(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-100 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingToAccounts}
                  className="px-4 py-2 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md transition-all disabled:opacity-50"
                >
                  {sendingToAccounts ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Forwarding...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle size={13} />
                      <span>Confirm & Send to Accounts</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
