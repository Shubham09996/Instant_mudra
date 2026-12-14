import React, { useState, useEffect, useCallback } from 'react';
import {
  CreditCard,
  Building,
  CheckCircle,
  Send,
  RefreshCw,
  Search,
  Users,
  ExternalLink,
  Check,
  X,
  Phone,
  Info,
  Copy,
  Plus,
  Trash2,
  Link2,
  Loader2,
  Lock
} from 'lucide-react';
import {
  fetchCustomerContacts,
  fetchEnachDetails,
  syncEnachStatus,
  createEnachMandate,
  resendEnachNotification,
  cancelEnachSubscription,
  addEnachBankAccount,
  deleteEnachBankAccount,
  updateLeadStatus
} from '../services/api';
import { isLeadReadOnly } from '../utils/leadLock';
import { useLeads } from '../context/LeadsContext';
import { isSanctionHead } from '../utils/permissions';

const NACH_MODE_OPTIONS = [
  { value: 'ENACH_NETBANKING', label: 'eNACH — NetBanking Authentication', desc: 'Instant NPCI e-Mandate via NetBanking' },
  { value: 'ENACH_DEBIT_CARD', label: 'eNACH — Debit Card OTP Verification', desc: 'Debit Card + ATM PIN / OTP mandate setup' },
  { value: 'ENACH_AADHAAR', label: 'Aadhaar eNACH (NPCI eSign)', desc: 'Aadhaar VID + OTP based e-Mandate' },
  { value: 'UPI_AUTOPAY', label: 'UPI AutoPay Mandate', desc: 'Recurring mandate via customer UPI handle/app' },
  { value: 'ALL_MODES', label: 'Customer Choice (All NACH Modes)', desc: 'Allows eNACH NetBanking / Debit Card / UPI AutoPay' }
];

export default function EnachView({ leadData, onSendToAccounts, onRefreshLead, isReadOnly: isReadOnlyProp }) {
  const { currentUser } = useLeads();
  const canSendToAccounts = isSanctionHead(currentUser);
  const resolveInitialMandateStatus = (data) => {
    if (!data) return 'NOT INITIATED';
    const rawSt = String(data.status || data.lead_table_status || '').toUpperCase();
    const creditSt = String(data.credit_status || data.credit_workflow_status || '').toUpperCase();
    const currentStage = String(data.current_stage || '').toUpperCase();
    const isEnachLiveActive = Boolean(
      data.is_enach_active ||
      data.isEnachActive ||
      String(data.enach_status || '').toUpperCase() === 'ACTIVE' ||
      ['SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'DISBURSED', 'CLOSED', 'ENACH_ACTIVE'].includes(rawSt) ||
      ['SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'APPROVED', 'DISBURSED', 'CLOSED'].includes(creditSt) ||
      ['ACCOUNTS', 'DISBURSAL'].includes(currentStage)
    );
    const rawEnachSt = String(data.enach_status || '').toUpperCase();
    if (isEnachLiveActive) return 'ACTIVE';
    if (rawEnachSt === 'BANK_APPROVAL_PENDING') return 'BANK_APPROVAL_PENDING';
    if (rawEnachSt === 'INITIATED' || rawEnachSt === 'PENDING_AUTH' || rawSt === 'ENACH_PENDING') return 'INITIATED';
    return 'NOT INITIATED';
  };

  const [enachDetails, setEnachDetails] = useState(null);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [selectedAccountIds, setSelectedAccountIds] = useState([]);
  const [setupScope, setSetupScope] = useState('SELECTED'); // 'SINGLE' | 'SELECTED' | 'ALL'
  const [modalTargetAccountId, setModalTargetAccountId] = useState(null);
  const [selectedNachMode, setSelectedNachMode] = useState('ENACH_NETBANKING');
  const [useUpiCap15k, setUseUpiCap15k] = useState(false);
  const [mandateStatus, setMandateStatus] = useState(() => resolveInitialMandateStatus(leadData));
  const [showInitiateModal, setShowInitiateModal] = useState(false);
  const [showAddBankModal, setShowAddBankModal] = useState(false);
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [isInitiating, setIsInitiating] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [addingBank, setAddingBank] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const [toastType, setToastType] = useState('success');
  const [copiedId, setCopiedId] = useState(null);
  const [cashfreeWarning, setCashfreeWarning] = useState(null);
  const [searchContact, setSearchContact] = useState('');
  const [contactsCount, setContactsCount] = useState(0);
  const [contactsList, setContactsList] = useState([]);
  const [newBankForm, setNewBankForm] = useState({
    bankName: '',
    accountNumber: '',
    ifscCode: '',
    accountHolderName: leadData?.name || '',
    accountType: 'SAVINGS',
    remark: ''
  });

  // Customer & Loan Details
  const targetId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadData?.userId || leadData?.user_id || 'N/A';
  const numericUserId = leadData?.id || leadData?.userId || leadData?.user_id || 'N/A';
  const leadId = leadData?.lead_number || leadData?.leadId || 'LEAD';
  const applicantName = enachDetails?.customer?.name || leadData?.name || 'Applicant';
  const registeredMobile = enachDetails?.customer?.mobile || leadData?.mobile || 'N/A';

  const primaryAccount = bankAccounts.find(a => a.isPrimary) || bankAccounts[0] || null;
  const bankName = primaryAccount?.bankName || enachDetails?.banking?.bankName || leadData?.bank_name || 'Bank';
  const accountNumber = primaryAccount?.accountNumber || enachDetails?.banking?.accountNumber || leadData?.bank_account_number || leadData?.account_number || 'N/A';
  const ifscCode = primaryAccount?.ifscCode || enachDetails?.banking?.ifscCode || leadData?.bank_ifsc_code || leadData?.ifsc_code || 'N/A';

  const rawSanctionedAmount = Number(
    enachDetails?.loanDetails?.sanctionedAmount ||
    leadData?.approved_amount ||
    leadData?.loanAmount ||
    leadData?.loan_amount ||
    leadData?.requested_amount ||
    0
  );
  const rawMaxNachLimit = Math.round(rawSanctionedAmount * 2);
  const effectiveSetupMaxLimit = (useUpiCap15k && rawMaxNachLimit > 15000) ? 15000 : rawMaxNachLimit;
  const sanctionAmount = rawSanctionedAmount ? rawSanctionedAmount.toLocaleString('en-IN') : '0';
  const maxNachLimit = rawMaxNachLimit ? rawMaxNachLimit.toLocaleString('en-IN') : '0';
  const effectiveSetupMaxDisplay = effectiveSetupMaxLimit ? effectiveSetupMaxLimit.toLocaleString('en-IN') : '0';

  const rawEnachCycle = String(leadData?.reloan_cycle || '').trim().toUpperCase();
  const hasEnachPositiveCycle = rawEnachCycle !== '' && rawEnachCycle !== '0' && rawEnachCycle !== 'R0' && rawEnachCycle !== 'FRESH';
  const isReloan = Boolean(
    leadData?.is_reloan === 1 ||
    leadData?.is_reloan === true ||
    leadData?.isReloan === true ||
    hasEnachPositiveCycle ||
    String(leadData?.loan_purpose || leadData?.purpose || '').toLowerCase().includes('reloan') ||
    String(leadData?.loan_purpose || leadData?.purpose || '').toLowerCase().includes('re-loan')
  );

  const isStatementAnalyzed = Boolean(
    leadData?.statement_analyzed ||
    leadData?.bsa_status === 'COMPLETED' ||
    leadData?.bank_statement_analysis?.status === 'COMPLETED' ||
    (leadData?.bank_statement_analysis && leadData?.bank_statement_analysis?.analysis_data)
  );

  const isReloanStatementPending = isReloan && !leadData?.is_cycle_r0_view && !isStatementAnalyzed;
  const isClosedCycle = Boolean(
    isReadOnlyProp ||
    isLeadReadOnly(leadData) ||
    leadData?.is_cycle_r0_view ||
    ['CLOSED', 'SETTLED', 'REPAID', 'LOAN_CLOSED', 'DISBURSED', 'REJECTED'].includes(String(leadData?.status || '').toUpperCase())
  );

  const isEnachLiveActive = mandateStatus === 'ACTIVE';

  const showToast = (msg, type = 'success') => {
    setToastType(type);
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4500);
  };

  const loadEnachData = useCallback(async () => {
    if (!targetId || targetId === 'N/A') return;
    try {
      const details = await fetchEnachDetails(targetId);
      if (details) {
        setEnachDetails(details);
        const accounts = Array.isArray(details.bankAccounts) ? details.bankAccounts : [];
        setBankAccounts(accounts);

        if (accounts.length > 0) {
          setSelectedAccountIds(prev => {
            const validPrev = prev.filter(id => accounts.some(a => a.id === id));
            if (validPrev.length > 0) return validPrev;
            const first = accounts.find(a => a.isPrimary) || accounts[0];
            return first?.id ? [first.id] : [];
          });
        }

        const hasActiveAcc = accounts.some(a => !a.enach?.isPreviousCycle && String(a.enach?.status || '').toUpperCase() === 'ACTIVE');
        const hasBankPendingAcc = accounts.some(
          a => !a.enach?.isPreviousCycle && (String(a.enach?.status || '').toUpperCase() === 'BANK_APPROVAL_PENDING' || a.enach?.acceptedByCustomer === true)
        );
        const hasPendingAcc = accounts.some(a => !a.enach?.isPreviousCycle && ['PENDING_AUTH', 'INITIATED', 'PENDING'].includes(String(a.enach?.status || '').toUpperCase()));
        const topMandateStatus = String(details.mandate?.status || '').toUpperCase();

        if (hasActiveAcc || topMandateStatus === 'ACTIVE') {
          setMandateStatus('ACTIVE');
        } else if (hasBankPendingAcc || topMandateStatus === 'BANK_APPROVAL_PENDING') {
          setMandateStatus('BANK_APPROVAL_PENDING');
        } else if (hasPendingAcc || ['PENDING_AUTH', 'INITIATED', 'PENDING'].includes(topMandateStatus)) {
          setMandateStatus('INITIATED');
        } else {
          setMandateStatus(resolveInitialMandateStatus(leadData));
        }

        if (details.mandate?.cashfree_warning) {
          setCashfreeWarning(details.mandate.cashfree_warning);
        }
        if (Array.isArray(details.customerContacts)) {
          setContactsList(details.customerContacts);
          setContactsCount(details.customerContacts.length);
        }
      }
    } catch (e) {
      console.warn('[EnachView] loadEnachData:', e);
    }
  }, [targetId, leadData]);

  useEffect(() => {
    setMandateStatus(resolveInitialMandateStatus(leadData));
    loadEnachData();
  }, [leadData, loadEnachData]);

  useEffect(() => {
    async function loadContacts() {
      try {
        const contacts = await fetchCustomerContacts(targetId);
        if (Array.isArray(contacts)) {
          setContactsList(contacts);
          setContactsCount(contacts.length);
        }
      } catch (e) {
        console.warn('[EnachView] contacts fetch:', e);
      }
    }
    if (targetId && targetId !== 'N/A') {
      loadContacts();
    }
  }, [targetId]);

  const handleCopyLink = async (link, id) => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
      showToast('NACH Authorization link copied to clipboard!');
    } catch {
      showToast('Unable to copy automatically — please copy the link manually.', 'error');
    }
  };

  const toggleAccountSelection = (accId) => {
    setSelectedAccountIds(prev =>
      prev.includes(accId) ? prev.filter(id => id !== accId) : [...prev, accId]
    );
  };

  const openInitiateForAccount = (accountId = null, scope = 'SINGLE') => {
    setModalTargetAccountId(accountId);
    setSetupScope(scope);
    if (accountId && !selectedAccountIds.includes(accountId)) {
      setSelectedAccountIds([accountId]);
    }
    setShowInitiateModal(true);
  };

  const handleInitiateMandate = async () => {
    if (isClosedCycle) {
      showToast('Case is already disbursed/closed (read-only).', 'error');
      return;
    }
    setIsInitiating(true);
    try {
      const payload = {
        amount: rawSanctionedAmount,
        mandateAmount: rawSanctionedAmount,
        maxAmount: effectiveSetupMaxLimit,
        nachType: selectedNachMode,
        authMode: selectedNachMode,
        planType: 'ON_DEMAND'
      };

      if (setupScope === 'ALL') {
        payload.setupAll = true;
      } else if (setupScope === 'SINGLE' && modalTargetAccountId) {
        payload.bankAccountId = modalTargetAccountId;
      } else if (selectedAccountIds.length > 1) {
        payload.bankAccountIds = selectedAccountIds;
      } else if (selectedAccountIds.length === 1) {
        payload.bankAccountId = selectedAccountIds[0];
      }

      const res = await createEnachMandate(targetId, payload);
      if (!res?.success || res?.data?.status === 'error') {
        throw new Error(res?.error || res?.data?.message || 'Failed to initiate Cashfree eNACH mandate');
      }

      const count = Array.isArray(res?.data?.data?.mandates) ? res?.data?.data?.mandates.length : 1;
      const planId = res?.data?.data?.planId;
      const warning = res?.data?.data?.cashfreeWarning || null;
      setCashfreeWarning(warning);
      setShowInitiateModal(false);
      setMandateStatus('INITIATED');
      showToast(
        warning
          ? warning
          : (res?.data?.message || `Cashfree Plan (${planId || 'Created'}) & eNACH link generated for ${count} account(s)!`),
        warning ? 'error' : 'success'
      );
      await loadEnachData();
      if (onRefreshLead) onRefreshLead();
    } catch (e) {
      console.warn('[EnachView] initiate:', e);
      showToast(e.message || 'Cashfree eNACH initiation failed', 'error');
    } finally {
      setIsInitiating(false);
    }
  };

  const handleSyncStatus = async () => {
    if (isClosedCycle) {
      showToast('Disbursed/Closed cases cannot be modified.', 'error');
      return;
    }
    setIsSyncing(true);
    try {
      const res = await syncEnachStatus(targetId);
      await loadEnachData();
      if (onRefreshLead) onRefreshLead();
      if (res?.success) {
        showToast(res?.data?.message || 'Cashfree Live Sync complete: Mandate statuses updated.');
      } else {
        showToast(res?.error || 'Unable to sync with Cashfree gateway.', 'error');
      }
    } catch (e) {
      console.warn('[EnachView] sync:', e);
      showToast('Cashfree sync error: ' + (e.message || 'Unknown error'), 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleResendLink = async (acc) => {
    if (isClosedCycle) return;
    try {
      const res = await resendEnachNotification(targetId, { bankAccountId: acc.id });
      if (res?.success) {
        showToast(res?.data?.message || `NACH link resent for ${acc.bankName} (...${String(acc.accountNumber).slice(-4)})!`);
      } else {
        showToast(res?.error || 'Failed to resend link', 'error');
      }
    } catch (e) {
      showToast(e.message || 'Failed to resend link', 'error');
    }
  };

  const handleCancelSubscription = async (acc) => {
    if (isClosedCycle) return;
    try {
      const res = await cancelEnachSubscription(targetId, {
        bankAccountId: acc.id,
        subscriptionId: acc.enach?.subscriptionId
      });
      if (res?.success) {
        showToast(`Mandate cancelled for ${acc.bankName} (...${String(acc.accountNumber).slice(-4)}).`);
        await loadEnachData();
        if (onRefreshLead) onRefreshLead();
      } else {
        showToast(res?.error || 'Failed to cancel mandate', 'error');
      }
    } catch (e) {
      showToast(e.message || 'Failed to cancel mandate', 'error');
    }
  };

  const handleAddBankAccount = async (e) => {
    e.preventDefault();
    if (isClosedCycle) return;
    if (!newBankForm.bankName.trim() || !newBankForm.accountNumber.trim() || !newBankForm.ifscCode.trim()) {
      showToast('Please enter Bank Name, Account Number, and IFSC Code.', 'error');
      return;
    }
    setAddingBank(true);
    try {
      const res = await addEnachBankAccount(targetId, newBankForm);
      if (!res?.success || res?.data?.status === 'error') {
        throw new Error(res?.error || res?.data?.message || 'Failed to add bank account');
      }
      setShowAddBankModal(false);
      setNewBankForm({
        bankName: '',
        accountNumber: '',
        ifscCode: '',
        accountHolderName: applicantName,
        accountType: 'SAVINGS',
        remark: ''
      });
      showToast(`Bank account ${newBankForm.bankName} added successfully!`);
      await loadEnachData();
    } catch (err) {
      showToast(err.message || 'Could not add bank account', 'error');
    } finally {
      setAddingBank(false);
    }
  };

  const handleDeleteBankAccount = async (acc) => {
    if (isClosedCycle) return;
    try {
      const res = await deleteEnachBankAccount(targetId, acc.id);
      if (res?.success) {
        showToast(`Removed bank account ${acc.bankName} (...${String(acc.accountNumber).slice(-4)}).`);
        await loadEnachData();
      } else {
        showToast(res?.error || 'Cannot delete bank account', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Error deleting bank account', 'error');
    }
  };

  const handleRefreshContacts = async () => {
    showToast('Syncing contacts from Android device permissions table...');
    try {
      const contacts = await fetchCustomerContacts(targetId);
      if (Array.isArray(contacts)) {
        setContactsList(contacts);
        setContactsCount(contacts.length);
        showToast(`Contacts refreshed: ${contacts.length} records loaded.`);
      }
    } catch {
      showToast(`Contacts refresh failed for User ID ${numericUserId}.`, 'error');
    }
  };

  // All current-cycle mandates/links created across bank accounts
  const accountsWithLinks = bankAccounts.filter(
    a => !a.enach?.isPreviousCycle && a.enach?.authLink && String(a.enach?.status || '').toUpperCase() !== 'CANCELLED'
  );

  const filteredContacts = contactsList.filter(c => {
    if (!searchContact.trim()) return true;
    const q = searchContact.toLowerCase();
    return (
      String(c.contactName || c.contact_name || '').toLowerCase().includes(q) ||
      String(c.contactNumber || c.contact_number || c.contact_phone || '').toLowerCase().includes(q)
    );
  });

  const allAccountIds = bankAccounts.map(a => a.id).filter(Boolean);
  const areAllSelected = allAccountIds.length > 0 && allAccountIds.every(id => selectedAccountIds.includes(id));

  return (
    <div className="space-y-4">
      {/* Toast Alert */}
      {toastMessage && (
        <div
          className={`p-3 rounded-xl text-xs font-bold flex items-center justify-between shadow-sm border ${
            toastType === 'error'
              ? 'bg-rose-50 border-rose-300 text-rose-900'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle size={15} className={`${toastType === 'error' ? 'text-rose-600' : 'text-emerald-600'} shrink-0`} />
            <span>{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="hover:opacity-75 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Cashfree Merchant Mode Activation Warning */}
      {cashfreeWarning && (
        <div className="p-3.5 bg-amber-50 border border-amber-300 text-amber-950 rounded-xl text-xs font-semibold flex items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <Info size={16} className="text-amber-700 shrink-0 mt-0.5" />
            <span>{cashfreeWarning}</span>
          </div>
          <button type="button" onClick={() => setCashfreeWarning(null)} className="text-amber-700 hover:text-amber-950 cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {/* 1. Top Banner: eNACH / e-Mandate Management */}
      <div className="bg-[#0c1322] rounded-2xl border border-slate-800 p-4 sm:p-5 shadow-sm text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-950 border border-indigo-800/80 text-indigo-400 flex items-center justify-center shrink-0 shadow-inner">
            <CreditCard size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-black tracking-tight text-white">
                eNACH / e-Mandate Management
              </h3>
              <span className="bg-[#0d9488]/20 text-[#2dd4bf] border border-[#0d9488]/50 px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider">
                NPCI / CASHFREE PG
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Cashfree Plan-first NACH setup (2x Sanction Limit: ₹{maxNachLimit}) linked across single or multiple borrower bank accounts
            </p>
          </div>
        </div>

        <div className="self-start sm:self-auto shrink-0">
          <span
            className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
              mandateStatus === 'ACTIVE'
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : mandateStatus === 'BANK_APPROVAL_PENDING'
                ? 'bg-teal-500/20 text-teal-200 border-teal-400/50'
                : mandateStatus === 'INITIATED'
                ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                : 'bg-slate-800/90 text-slate-300 border-slate-700'
            }`}
          >
            {mandateStatus === 'ACTIVE'
              ? 'NACH ACCEPTED & ACTIVE'
              : mandateStatus === 'BANK_APPROVAL_PENDING'
              ? 'CUSTOMER ACCEPTED • BANK APPROVAL PENDING'
              : mandateStatus === 'INITIATED'
              ? 'PENDING CUSTOMER AUTH'
              : 'NOT INITIATED'}
          </span>
        </div>
      </div>

      {/* 2. Middle Grid: Left Info & Right Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column (8 cols): Bank Status & Mandate Specification */}
        <div className="lg:col-span-8 space-y-4">
          {/* Card A: Customer Bank Accounts & Multi-Bank eNACH Status */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                  CUSTOMER BANK ACCOUNTS & MULTI-BANK ENACH STATUS
                </h4>
                <span className="bg-slate-100 text-slate-600 border border-slate-200 px-2.5 py-0.5 rounded-full text-[10px] font-bold">
                  Total Linked Banks: {bankAccounts.length || 1}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {bankAccounts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setSelectedAccountIds(areAllSelected ? [] : allAccountIds)}
                    className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 px-2 py-1 rounded-lg bg-indigo-50 cursor-pointer"
                  >
                    {areAllSelected ? 'Unselect All' : 'Select All Accounts'}
                  </button>
                )}
                {!isClosedCycle && (
                  <button
                    type="button"
                    onClick={() => setShowAddBankModal(true)}
                    className="bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={12} />
                    <span>Add Bank Account</span>
                  </button>
                )}
              </div>
            </div>

            {bankAccounts.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Building size={15} className="text-slate-600" />
                      <span className="text-xs font-black text-slate-900">{bankName}</span>
                      <span className="bg-[#ecfdf5] text-[#059669] border border-[#a7f3d0] font-bold text-[9px] px-2 rounded">
                        PRIMARY
                      </span>
                    </div>
                    <div className="text-xs font-mono text-slate-600 pl-6">
                      A/C: <span className="font-bold text-slate-900">{accountNumber}</span> (IFSC:{' '}
                      <span className="font-bold text-slate-900">{ifscCode}</span>)
                    </div>
                  </div>
                  <div className="text-[11px] font-bold text-slate-500">
                    {mandateStatus === 'ACTIVE' ? (
                      <span className="text-emerald-600">Active Mandate</span>
                    ) : mandateStatus === 'INITIATED' ? (
                      <span className="text-blue-600">Link Dispatched</span>
                    ) : (
                      'Not Initiated'
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {bankAccounts.map((acc) => {
                  const st = acc.enach?.isPreviousCycle ? 'NOT_INITIATED' : String(acc.enach?.status || 'NOT_INITIATED').toUpperCase();
                  const isChecked = selectedAccountIds.includes(acc.id);
                  const hasLink = !acc.enach?.isPreviousCycle && acc.enach?.authLink && st !== 'CANCELLED';

                  return (
                    <div
                      key={acc.id || acc.accountNumber}
                      className={`rounded-xl border p-3.5 transition-colors space-y-2.5 ${
                        isChecked ? 'border-indigo-300 bg-indigo-50/20' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleAccountSelection(acc.id)}
                            className="mt-1 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                            title="Select account for Cashfree NACH setup"
                          />
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <Building size={15} className="text-slate-600" />
                              <span className="text-xs font-black text-slate-900">{acc.bankName}</span>
                              {acc.isPrimary ? (
                                <span className="bg-[#ecfdf5] text-[#059669] border border-[#a7f3d0] font-bold text-[9px] px-2 rounded">
                                  PRIMARY
                                </span>
                              ) : (
                                <span className="bg-slate-100 text-slate-600 border border-slate-200 font-bold text-[9px] px-2 rounded">
                                  ADDITIONAL
                                </span>
                              )}
                              {acc.enach?.planId && !acc.enach?.isPreviousCycle && (
                                <span className="bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono font-bold text-[9px] px-1.5 py-0.5 rounded">
                                  Plan: {acc.enach.planId}
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-mono text-slate-600">
                              A/C: <span className="font-bold text-slate-900">{acc.accountNumber}</span> • IFSC:{' '}
                              <span className="font-bold text-slate-900">{acc.ifscCode}</span>
                              {acc.enach?.authMode && st !== 'NOT_INITIATED' && (
                                <span className="ml-2 text-[10px] font-sans font-bold text-slate-500">
                                  • Mode: {acc.enach.authMode}
                                </span>
                              )}
                            </div>
                            {acc.remark && (
                              <div className="inline-flex items-center gap-1 bg-amber-50 border border-amber-200 text-amber-900 px-2 py-0.5 rounded text-[10.5px] font-bold">
                                <span className="text-[9.5px] uppercase text-amber-700">Remark:</span>
                                <span>{acc.remark}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pl-6 sm:pl-0">
                          <span
                            className={`text-[10px] font-black px-2.5 py-1 rounded-full border ${
                              st === 'ACTIVE'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : st === 'BANK_APPROVAL_PENDING' || acc.enach?.acceptedByCustomer
                                ? 'bg-teal-50 text-teal-800 border-teal-300'
                                : st === 'PENDING_AUTH' || st === 'INITIATED'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : st === 'CANCELLED' || st === 'FAILED'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {st === 'ACTIVE'
                              ? '✓ Accepted & Active'
                              : st === 'BANK_APPROVAL_PENDING' || acc.enach?.acceptedByCustomer
                              ? '✓ Customer Accepted (Bank Pending)'
                              : st === 'PENDING_AUTH' || st === 'INITIATED'
                              ? 'Pending Customer Auth'
                              : st === 'CANCELLED'
                              ? 'Cancelled'
                              : st === 'FAILED'
                              ? 'Rejected / Failed'
                              : 'Not Initiated'}
                          </span>

                          {!isClosedCycle && (
                            <button
                              type="button"
                              onClick={() => openInitiateForAccount(acc.id, 'SINGLE')}
                              className="bg-indigo-600 hover:bg-indigo-700 text-white text-[10.5px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                            >
                              <Send size={11} />
                              <span>{st === 'NOT_INITIATED' || st === 'CANCELLED' || st === 'FAILED' ? 'Setup NACH' : 'Re-Setup NACH'}</span>
                            </button>
                          )}

                          {!isClosedCycle && !acc.isPrimary && (
                            <button
                              type="button"
                              onClick={() => handleDeleteBankAccount(acc)}
                              className="text-rose-500 hover:text-rose-700 p-1 rounded-lg hover:bg-rose-50 cursor-pointer"
                              title="Remove Additional Bank Account"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Mandate ID / UMRN & Acceptance Details Badge */}
                      {!acc.enach?.isPreviousCycle && (acc.enach?.urn || acc.enach?.cfSubscriptionId || st === 'ACTIVE' || st === 'BANK_APPROVAL_PENDING' || acc.enach?.acceptedByCustomer) && (
                        <div className={`ml-6 px-3 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                          st === 'ACTIVE'
                            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                            : 'bg-teal-50/70 border-teal-200 text-teal-900'
                        }`}>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                            <div>
                              <span className="text-[10px] font-bold uppercase opacity-75">Mandate ID / UMRN / Auth Ref: </span>
                              <span className="font-mono font-black">
                                {acc.enach?.umrn || acc.enach?.urn || acc.enach?.authorizationReference || acc.enach?.cfSubscriptionId || 'Pending NPCI UMRN'}
                              </span>
                            </div>
                            {acc.enach?.cfSubscriptionId && (
                              <div>
                                <span className="text-[10px] font-bold uppercase opacity-75">Cashfree Ref ID: </span>
                                <span className="font-mono font-bold">{acc.enach.cfSubscriptionId}</span>
                              </div>
                            )}
                            {acc.enach?.authorizedAuthMode && (
                              <div>
                                <span className="text-[10px] font-bold uppercase opacity-75">Authorized Via: </span>
                                <span className="font-bold">{acc.enach.authorizedAuthMode}</span>
                              </div>
                            )}
                          </div>
                          {(acc.enach?.urn || acc.enach?.cfSubscriptionId) && (
                            <button
                              type="button"
                              onClick={() => handleCopyLink(acc.enach?.umrn || acc.enach?.urn || acc.enach?.cfSubscriptionId, `urn-${acc.id}`)}
                              className="px-2 py-0.5 bg-white border border-current/20 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Copy size={10} />
                              <span>{copiedId === `urn-${acc.id}` ? 'Copied ID' : 'Copy Mandate ID'}</span>
                            </button>
                          )}
                        </div>
                      )}

                      {/* Account NACH Authorization Link Row */}
                      {hasLink && (
                        <div className="ml-6 p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px]">
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 font-bold text-slate-700">
                              <Link2 size={12} className="text-indigo-600 shrink-0" />
                              <span>Cashfree NACH Link ({acc.bankName} ...{String(acc.accountNumber).slice(-4)}):</span>
                              {acc.enach?.subscriptionId && (
                                <span className="font-mono text-[10px] text-slate-500">[{acc.enach.subscriptionId}]</span>
                              )}
                            </div>
                            <a
                              href={acc.enach.authLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block truncate font-mono text-[10.5px] text-indigo-700 hover:underline"
                            >
                              {acc.enach.authLink}
                            </a>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopyLink(acc.enach.authLink, acc.id)}
                              className="px-2 py-1 bg-white border border-slate-200 hover:bg-slate-100 rounded text-[10px] font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
                            >
                              <Copy size={11} />
                              <span>{copiedId === acc.id ? 'Copied' : 'Copy'}</span>
                            </button>
                            <a
                              href={acc.enach.authLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-1 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded text-[10px] font-bold text-indigo-700 flex items-center gap-1"
                            >
                              <ExternalLink size={11} />
                              <span>Open</span>
                            </a>
                            {!isClosedCycle && (
                              <button
                                type="button"
                                onClick={() => handleResendLink(acc)}
                                className="px-2 py-1 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded text-[10px] font-bold text-emerald-700 cursor-pointer"
                              >
                                Resend
                              </button>
                            )}
                            {!isClosedCycle && st !== 'ACTIVE' && (
                              <button
                                type="button"
                                onClick={() => handleCancelSubscription(acc)}
                                className="px-2 py-1 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded text-[10px] font-bold text-rose-700 cursor-pointer"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Dedicated Multi-Account NACH Links Summary Box */}
            {accountsWithLinks.length > 0 && (
              <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <h5 className="text-[11px] font-black uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
                    <Link2 size={13} className="text-indigo-600" />
                    <span>Generated Cashfree NACH Links ({accountsWithLinks.length} Account{accountsWithLinks.length > 1 ? 's' : ''})</span>
                  </h5>
                  <span className="text-[10px] font-bold text-indigo-700">2x Mandate Limit: ₹{maxNachLimit}</span>
                </div>
                <div className="space-y-1.5">
                  {accountsWithLinks.map((acc) => (
                    <div
                      key={`link-${acc.id || acc.accountNumber}`}
                      className="bg-white border border-indigo-100 rounded-lg px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-800">
                          {acc.bankName} • A/C ...{String(acc.accountNumber).slice(-4)}{' '}
                          <span className="font-mono text-[10px] text-slate-500">({acc.enach?.status})</span>
                        </div>
                        <div className="font-mono text-[10.5px] text-indigo-700 truncate">
                          {acc.enach.authLink}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyLink(acc.enach.authLink, `summary-${acc.id}`)}
                          className="px-2.5 py-1 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded text-[10px] font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
                        >
                          <Copy size={11} />
                          <span>{copiedId === `summary-${acc.id}` ? 'Copied' : 'Copy Link'}</span>
                        </button>
                        <a
                          href={acc.enach.authLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[10px] font-bold flex items-center gap-1"
                        >
                          <ExternalLink size={11} />
                          <span>Open Link</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Card B: Mandate Specification & Account Binding */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 border-b border-slate-100 pb-3">
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                  MANDATE SPECIFICATION & ACCOUNT BINDING
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Pre-authorized Cashfree Plan + eNACH mandate mapped to borrower verified bank account(s)
                </p>
              </div>
              <span className="bg-blue-50 text-blue-600 border border-blue-200 px-2.5 py-0.5 rounded-full text-[9.5px] font-bold shrink-0 self-start sm:self-auto">
                Cashfree e-Mandate
              </span>
            </div>

            {/* 6 Grid Metric Boxes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200/70">
                <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  ACCOUNT HOLDER NAME
                </span>
                <div className="text-xs font-black text-slate-900">{applicantName}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">Applicant Name</div>
              </div>

              <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200/70">
                <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  DESTINATION BANK
                </span>
                <div className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                  <Building size={13} className="text-slate-500" />
                  <span>{bankName}</span>
                </div>
                <div className="text-[10px] font-mono text-slate-500 mt-0.5">IFSC: {ifscCode}</div>
              </div>

              <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200/70">
                <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  BANK ACCOUNT NUMBER
                </span>
                <div className="text-xs font-mono font-black text-slate-900">{accountNumber}</div>
                <div className="text-[10px] font-bold text-emerald-600 mt-0.5 flex items-center gap-1">
                  <span>✓ Verified Account</span>
                </div>
              </div>

              <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200/70">
                <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  MAXIMUM NACH MANDATE LIMIT
                </span>
                <div className="text-sm font-black text-slate-900">₹{maxNachLimit}</div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  200% NACH Mandate Rule (2x Sanction Limit)
                </div>
              </div>

              <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200/70">
                <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  RECURRING EMI / SANCTION AMOUNT
                </span>
                <div className="text-xs font-black text-slate-900">₹{sanctionAmount}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">Standard Bullet / Monthly</div>
              </div>

              <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200/70">
                <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  MANDATE ID / UMRN & NACH ACCEPTANCE
                </span>
                <div className="text-xs font-mono font-black text-slate-900 break-all">
                  {enachDetails?.mandate?.umrn || enachDetails?.mandate?.urn || enachDetails?.mandate?.authorizationReference || primaryAccount?.enach?.umrn || primaryAccount?.enach?.urn || primaryAccount?.enach?.cfSubscriptionId || 'Awaiting Customer Authorization'}
                </div>
                <div className="text-[10px] font-bold mt-0.5 flex flex-wrap items-center gap-2">
                  <span className={
                    mandateStatus === 'ACTIVE'
                      ? 'text-emerald-600'
                      : mandateStatus === 'BANK_APPROVAL_PENDING'
                      ? 'text-teal-700'
                      : 'text-slate-500'
                  }>
                    {mandateStatus === 'ACTIVE'
                      ? '✓ NACH Accepted & Active'
                      : mandateStatus === 'BANK_APPROVAL_PENDING'
                      ? '✓ Customer Accepted (Bank Approval Pending)'
                      : mandateStatus === 'INITIATED'
                      ? 'Pending Customer Acceptance'
                      : 'Not Accepted Yet'}
                  </span>
                  {(enachDetails?.mandate?.cfSubscriptionId || primaryAccount?.enach?.cfSubscriptionId) && (
                    <span className="font-mono text-slate-500">
                      CF ID: {enachDetails?.mandate?.cfSubscriptionId || primaryAccount?.enach?.cfSubscriptionId}
                    </span>
                  )}
                </div>
              </div>

              <div className="bg-slate-50/70 p-3 rounded-xl border border-slate-200/70">
                <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  MANDATE FREQUENCY & PLAN FLOW
                </span>
                <div className="text-xs font-bold text-slate-800">ON_DEMAND (As & When Presented)</div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {enachDetails?.mandate?.planId || primaryAccount?.enach?.planId
                    ? `Active Plan ID: ${enachDetails?.mandate?.planId || primaryAccount?.enach?.planId}`
                    : 'Plan ID auto-created before subscription'}
                </div>
              </div>
            </div>

            {/* Info Notice Box */}
            <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 flex items-start gap-2.5">
              <Info size={16} className="text-slate-500 shrink-0 mt-0.5" />
              <div className="text-xs space-y-0.5">
                <h5 className="font-black text-slate-800">
                  {mandateStatus === 'ACTIVE'
                    ? 'Cashfree eNACH Mandate Registered & Active'
                    : mandateStatus === 'BANK_APPROVAL_PENDING'
                    ? 'Customer Accepted eNACH — Bank Approval Pending'
                    : mandateStatus === 'INITIATED'
                    ? 'Cashfree eNACH Authorization Link Pending Customer Action'
                    : 'No eNACH Mandate Initiated Yet'}
                </h5>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {mandateStatus === 'ACTIVE'
                    ? `Automated repayment mandate is successfully active on NPCI network via Cashfree for 2x sanction limit ₹${maxNachLimit}.`
                    : mandateStatus === 'BANK_APPROVAL_PENDING'
                    ? `Customer completed NACH authorization (Ref: ${enachDetails?.mandate?.urn || enachDetails?.mandate?.authorizationReference || primaryAccount?.enach?.urn || 'Recorded'}). Bank finality is in progress; NPCI UMRN activates automatically once approved.`
                    : mandateStatus === 'INITIATED'
                    ? `Cashfree Plan ID created and NACH link sent to customer (${registeredMobile}). Awaiting customer authentication.`
                    : 'Select which NACH type and which bank account(s) (single or all accounts) to initiate. Cashfree creates the 2x Plan ID first, then initiates subscription links.'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (4 cols): Mandate Actions Console */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-3.5">
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                CASHFREE NACH SETUP
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Step 1: Choose NACH type • Step 2: Select account(s)
              </p>
            </div>

            {!isClosedCycle ? (
              <>
                {/* NACH Mode Selector */}
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-slate-500 block">
                    Select NACH Type
                  </label>
                  <select
                    value={selectedNachMode}
                    onChange={(e) => setSelectedNachMode(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {NACH_MODE_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                {rawMaxNachLimit > 15000 && (
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-slate-500 block">
                      Plan Max Mandate Limit
                    </label>
                    <select
                      value={useUpiCap15k ? 'UPI_15000' : 'TWO_X'}
                      onChange={(e) => {
                        const is15k = e.target.value === 'UPI_15000';
                        setUseUpiCap15k(is15k);
                        if (is15k && selectedNachMode !== 'UPI_AUTOPAY' && selectedNachMode !== 'ALL_MODES') {
                          setSelectedNachMode('UPI_AUTOPAY');
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="TWO_X">2x Sanction Limit (₹{maxNachLimit} — Full eNACH)</option>
                      <option value="UPI_15000">₹15,000 (UPI AutoPay Active Cap)</option>
                    </select>
                    <p className="text-[10px] text-slate-500">
                      Selected Plan Cap: <span className="font-bold text-slate-700">₹{effectiveSetupMaxDisplay}</span>
                    </p>
                  </div>
                )}

                {/* Action 1: Initiate Selected Account(s) */}
                <button
                  type="button"
                  onClick={() => openInitiateForAccount(null, 'SELECTED')}
                  className="w-full bg-[#4f46e5] hover:bg-[#4338ca] text-white text-xs font-black py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                >
                  <Send size={14} />
                  <span>
                    {selectedAccountIds.length > 1
                      ? `Setup NACH on Selected (${selectedAccountIds.length} Accounts)`
                      : 'Setup Cashfree eNACH Mandate'}
                  </span>
                </button>

                {/* Quick Action: All Accounts Setup when multiple exist */}
                {bankAccounts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => openInitiateForAccount(null, 'ALL')}
                    className="w-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-black py-2 px-4 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <Link2 size={14} />
                    <span>Setup NACH on All Accounts ({bankAccounts.length})</span>
                  </button>
                )}

                {/* Action 2: Sync Cashfree Status */}
                <button
                  type="button"
                  onClick={handleSyncStatus}
                  disabled={isSyncing}
                  className="w-full bg-[#0d9488] hover:bg-[#0f766e] disabled:opacity-75 text-white text-xs font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                >
                  <RefreshCw size={13} className={isSyncing ? 'animate-spin' : ''} />
                  <span>Sync Cashfree Status (Live Check)</span>
                </button>
              </>
            ) : (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 font-bold">
                Disbursed / Closed Case — eNACH setup, re-initiation, and mandate modifications are locked in read-only mode.
              </div>
            )}

            {/* Action 3: Ready for Disbursal - Forward to Accounts */}
            <div className="bg-slate-50/60 rounded-xl p-3.5 border border-slate-200/80 space-y-2.5">
              <div className="flex items-start gap-2">
                <div className="w-4 h-4 rounded-full border border-slate-300 flex items-center justify-center text-slate-600 shrink-0 mt-0.5">
                  <Check size={11} className="stroke-[3]" />
                </div>
                <div>
                  <h5 className="text-xs font-black text-slate-800">
                    Ready for Disbursal — Forward to Accounts
                  </h5>
                  <p className="text-[10.5px] text-slate-500 mt-0.5 leading-tight">
                    Credit assessment & compliance are complete. Forward this lead to Accounts for disbursal.
                  </p>
                </div>
              </div>

              {!canSendToAccounts && !isClosedCycle && !(String(leadData?.status || '').toUpperCase().includes('ACCOUNTS') || String(leadData?.status || '').toUpperCase().includes('APPROV')) ? (
                <div className="w-full py-2.5 px-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold flex items-center justify-center gap-1.5">
                  <Lock size={13} className="text-amber-600 shrink-0" />
                  <span>Only Sanction Head (Joti Jaipal) can Send to Accounts</span>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={
                    isClosedCycle ||
                    isReloanStatementPending ||
                    (isEnachLiveActive && (String(leadData?.status || '').toUpperCase().includes('ACCOUNTS') || String(leadData?.status || '').toUpperCase().includes('APPROV')))
                  }
                  onClick={async () => {
                    if (!canSendToAccounts || isClosedCycle || isReloanStatementPending) return;
                    if (onSendToAccounts) {
                      await onSendToAccounts();
                    } else {
                      setShowApproveModal(true);
                    }
                  }}
                  className={`w-full text-xs font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition-all ${
                    isClosedCycle || isReloanStatementPending
                      ? 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed shadow-none'
                      : 'bg-[#059669] hover:bg-[#047857] text-white cursor-pointer disabled:opacity-50'
                  }`}
                >
                  <Check size={14} className="stroke-[3]" />
                  <span>
                    {isClosedCycle
                      ? 'Cycle Closed (Disbursed & Repaid)'
                      : (String(leadData?.status || '').toUpperCase().includes('ACCOUNTS') || String(leadData?.status || '').toUpperCase().includes('APPROV'))
                      ? 'Forwarded to Accounts'
                      : 'Final Approve Lead (Send to Accounts)'}
                  </span>
                </button>
              )}
            </div>

            {/* Info Box */}
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 text-[11px] text-slate-600 space-y-1">
              <div className="font-black text-slate-700">Cashfree Flow (2x Sanction = ₹{maxNachLimit}):</div>
              <ul className="space-y-0.5 text-slate-500 pl-1">
                <li>1. Creates ON_DEMAND Plan ID first (2x amount)</li>
                <li>2. Initiates Subscription per selected bank account</li>
                <li>3. Generates trackable link(s) for NetBanking / Debit Card / Aadhaar / UPI</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Bottom Full Width Card: Customer Phone Contacts */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Phone size={17} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-xs font-black uppercase text-slate-800 tracking-tight">
                  Customer Phone Contacts (Call & Device Permissions)
                </h4>
                <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full text-[10px] font-bold">
                  {contactsCount} Contacts Captured
                </span>
                <span className="bg-slate-100 text-slate-600 border border-slate-200 px-2 py-0.5 rounded-full text-[10px] font-mono">
                  User ID: {numericUserId}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Fetched from <span className="font-mono text-slate-600">customer_contacts</span> table
                for Lead #{leadId} • Registered Mobile: {registeredMobile}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRefreshContacts}
            className="self-start sm:self-auto bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <RefreshCw size={12} />
            <span>Refresh Contacts</span>
          </button>
        </div>

        <div>
          <div className="relative">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchContact}
              onChange={(e) => setSearchContact(e.target.value)}
              placeholder="Search contact name or phone number..."
              className="w-full pl-9 pr-4 py-2 bg-slate-50/80 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:ring-1 focus:ring-teal-600"
            />
          </div>
        </div>

        {filteredContacts.length === 0 ? (
          <div className="py-10 px-4 rounded-xl border border-dashed border-slate-200 flex flex-col items-center justify-center text-center">
            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-2.5">
              <Users size={22} />
            </div>
            <h5 className="text-xs font-black text-slate-700">No Customer Contacts Captured</h5>
            <p className="text-[11px] text-slate-400 mt-1 max-w-sm">
              No matching phonebook contacts found for Lead #{leadId}.
            </p>
          </div>
        ) : (
          <div className="max-h-64 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredContacts.slice(0, 150).map((c, idx) => (
              <div key={c.id || idx} className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-slate-800 truncate">{c.contactName || c.contact_name || 'Contact'}</div>
                  <div className="font-mono text-[11px] text-slate-600">{c.contactNumber || c.contact_number || c.contact_phone}</div>
                </div>
                <span className="text-[9.5px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-500">
                  {c.source || c.captureStage || 'APP'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal 1: Initiate Cashfree eNACH Mandate */}
      {showInitiateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <CreditCard size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800">
                    Initiate Cashfree eNACH Mandate
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Lead #{leadId} • {applicantName} • Creates Plan ID First (2x Sanction)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInitiateModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl space-y-1.5 border border-slate-200/80">
                <div className="flex justify-between">
                  <span className="text-slate-500">Sanctioned Amount:</span>
                  <span className="font-bold text-slate-900">₹{sanctionAmount}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200/80 pt-1.5">
                  <span className="text-slate-500">NACH Plan Max Limit (2x):</span>
                  <span className="font-black text-indigo-700">₹{maxNachLimit}</span>
                </div>
              </div>

              {/* Target Bank Account Selection Scope */}
              {bankAccounts.length > 0 && (
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1.5">
                    Which Bank Account(s) Want to Setup?
                  </label>
                  <div className="grid grid-cols-2 gap-2 mb-2">
                    <button
                      type="button"
                      onClick={() => setSetupScope('SELECTED')}
                      className={`py-1.5 px-3 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        setupScope !== 'ALL'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      Selected Account(s) ({setupScope === 'SINGLE' && modalTargetAccountId ? 1 : selectedAccountIds.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSetupScope('ALL')}
                      className={`py-1.5 px-3 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        setupScope === 'ALL'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      All Bank Accounts ({bankAccounts.length})
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {bankAccounts.map((acc) => {
                      const activeChecked =
                        setupScope === 'ALL' ||
                        (setupScope === 'SINGLE' && modalTargetAccountId === acc.id) ||
                        (setupScope !== 'SINGLE' && selectedAccountIds.includes(acc.id));

                      return (
                        <label
                          key={acc.id || acc.accountNumber}
                          className="flex items-center justify-between p-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={activeChecked}
                              disabled={setupScope === 'ALL'}
                              onChange={() => {
                                setSetupScope('SELECTED');
                                toggleAccountSelection(acc.id);
                              }}
                              className="text-indigo-600 rounded focus:ring-indigo-500"
                            />
                            <div>
                              <span className="font-bold text-slate-800">{acc.bankName}</span>
                              <span className="ml-1.5 font-mono text-[11px] text-slate-500">
                                ({acc.accountNumber} • {acc.ifscCode})
                              </span>
                            </div>
                          </div>
                          {acc.isPrimary && (
                            <span className="text-[9px] font-black text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                              PRIMARY
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Which NACH Mode Selection */}
              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1.5">
                  Which NACH Type Want to Setup?
                </label>
                <div className="space-y-1.5">
                  {NACH_MODE_OPTIONS.map((mode) => (
                    <label
                      key={mode.value}
                      className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer ${
                        selectedNachMode === mode.value
                          ? 'border-indigo-400 bg-indigo-50/50'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="nachMode"
                        checked={selectedNachMode === mode.value}
                        onChange={() => setSelectedNachMode(mode.value)}
                        className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-800">{mode.label}</div>
                        <div className="text-[10px] text-slate-500">{mode.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-xl text-[11px] text-indigo-900 leading-relaxed">
                Cashfree will <strong>create the Plan ID first (2x limit: ₹{maxNachLimit})</strong>, then initiate NACH subscription(s) and display all generated authorization links right in this panel.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowInitiateModal(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isInitiating || (bankAccounts.length > 0 && setupScope === 'SELECTED' && selectedAccountIds.length === 0)}
                onClick={handleInitiateMandate}
                className="px-5 py-2 bg-[#4f46e5] hover:bg-[#4338ca] disabled:opacity-50 text-white text-xs font-black rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                {isInitiating ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                <span>{isInitiating ? 'Creating Plan & NACH...' : 'Create Plan & Send NACH Link'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Add Bank Account */}
      {showAddBankModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleAddBankAccount} className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-800">Add Bank Account for Multi-Bank NACH</h3>
              <button type="button" onClick={() => setShowAddBankModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Bank Name *</label>
                <input
                  type="text"
                  required
                  value={newBankForm.bankName}
                  onChange={(e) => setNewBankForm(p => ({ ...p, bankName: e.target.value }))}
                  placeholder="e.g., HDFC Bank"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Account Number *</label>
                <input
                  type="text"
                  required
                  value={newBankForm.accountNumber}
                  onChange={(e) => setNewBankForm(p => ({ ...p, accountNumber: e.target.value }))}
                  placeholder="Enter bank account number"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">IFSC Code *</label>
                  <input
                    type="text"
                    required
                    value={newBankForm.ifscCode}
                    onChange={(e) => setNewBankForm(p => ({ ...p, ifscCode: e.target.value.toUpperCase() }))}
                    placeholder="e.g., HDFC0001234"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Account Type</label>
                  <select
                    value={newBankForm.accountType}
                    onChange={(e) => setNewBankForm(p => ({ ...p, accountType: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                  >
                    <option value="SAVINGS">SAVINGS</option>
                    <option value="CURRENT">CURRENT</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Account Holder Name</label>
                <input
                  type="text"
                  value={newBankForm.accountHolderName}
                  onChange={(e) => setNewBankForm(p => ({ ...p, accountHolderName: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Remark / Purpose</label>
                <input
                  type="text"
                  maxLength={300}
                  value={newBankForm.remark}
                  onChange={(e) => setNewBankForm(p => ({ ...p, remark: e.target.value }))}
                  placeholder="e.g., Repayment / eNACH backup, Alternate salary account"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddBankModal(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addingBank}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
              >
                {addingBank ? 'Saving...' : 'Save Bank Account'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 3: Final Approve Lead (Send to Accounts) */}
      {showApproveModal && canSendToAccounts && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CheckCircle size={18} />
                </div>
                <h3 className="text-sm font-black text-slate-800">
                  Forward Lead to Accounts
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowApproveModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to finalize and forward <strong>Lead #{leadId} ({applicantName})</strong> with approved amount <strong>₹{sanctionAmount}</strong> to the <strong>Accounts & Disbursal Queue</strong>?
            </p>

            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
              ✓ All underwriting, CAM, sanction, and e-mandate verifications will be locked and handed off to Accounts.
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowApproveModal(false)}
                className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (isReloanStatementPending) {
                    showToast('Bank statement analysis is mandatory for reloan applications before sending to Accounts!', 'error');
                    setShowApproveModal(false);
                    return;
                  }
                  setShowApproveModal(false);
                  if (onSendToAccounts) {
                    await onSendToAccounts();
                  } else {
                    const fwdId = leadData?.id || leadData?.lead_id || leadId;
                    const res = await updateLeadStatus(
                      fwdId,
                      'sent_to_accounts',
                      'Final Approval from eNACH by Sanction Desk'
                    );
                    if (res && (res.status === 'success' || res.success || !res.error)) {
                      showToast(`Lead #${fwdId} forwarded to Accounts & Disbursal queue successfully!`);
                      if (onRefreshLead) onRefreshLead();
                    } else {
                      showToast(res?.message || 'Failed to forward lead to Accounts', 'error');
                    }
                  }
                }}
                className="px-5 py-2 bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Check size={14} className="stroke-[3]" />
                <span>Confirm & Forward</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
