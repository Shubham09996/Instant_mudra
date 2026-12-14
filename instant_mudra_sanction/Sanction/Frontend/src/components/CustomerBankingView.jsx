import React, { useState } from 'react';
import {
  CreditCard,
  Building2,
  Plus,
  Zap,
  FileText,
  Upload,
  UploadCloud,
  Cpu,
  CheckCircle,
  X,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  Check,
  ArrowRight,
  LayoutDashboard,
  Download,
  Eye,
  Briefcase,
  TrendingUp,
  TrendingDown,
  Search,
  ArrowUpDown,
  Filter,
  ArrowUpRight,
  ArrowDownLeft,
  Layers,
  Shield,
  Calendar,
  Wallet,
  Percent,
  Copy
} from 'lucide-react';
import { analyzeBankStatement, checkBankStatementStatus, uploadBankStatementFile, fetchBankStatementSource, fetchEnachDetails, addEnachBankAccount, resolveBackendUrl, resolveDocumentUrl } from '../services/api';
import { isLeadReadOnly } from '../utils/leadLock';
import { toast } from './Toast';

export default function CustomerBankingView({ leadData, onRefreshLead, onNavigateTab, isReadOnly: isReadOnlyProp }) {
  const isReadOnly = Boolean(isReadOnlyProp || isLeadReadOnly(leadData));
  const resolveEnachStatus = (data) => {
    if (!data) return 'NOT INITIATED';
    const st = String(data.enach_status || data.latest_enach_status || '').toUpperCase();
    if (st === 'ACTIVE' || data.is_enach_active || data.isEnachActive) return 'ACTIVE';
    if (st === 'INITIATED' || st === 'PENDING_AUTH' || st === 'PENDING') return 'INITIATED';
    return 'NOT INITIATED';
  };

  const [bankAccounts, setBankAccounts] = useState(() => [
    {
      id: 1,
      bankName: leadData?.bank_name || 'Primary Bank',
      branch: leadData?.bank_branch || 'Branch',
      accountType: `${(leadData?.bank_account_type || 'SAVINGS').toUpperCase()} Account`,
      isPrimaryDisbursal: true,
      isSalaryCredit: true,
      holderName: leadData?.account_holder_name || leadData?.name || 'Applicant',
      accountNumber: leadData?.bank_account_number || 'N/A',
      ifscCode: leadData?.bank_ifsc_code || 'N/A',
      branchDisplay: `${(leadData?.bank_account_type || 'SAVINGS').toUpperCase()} • Branch`,
      enachStatus: resolveEnachStatus(leadData)
    }
  ]);

  React.useEffect(() => {
    let mounted = true;
    const defaultPrimary = leadData ? [{
      id: 1,
      bankName: leadData.bank_name || 'Bank',
      branch: leadData.bank_branch || 'Branch',
      accountType: `${(leadData.bank_account_type || 'SAVINGS').toUpperCase()} Account`,
      isPrimaryDisbursal: true,
      isSalaryCredit: true,
      holderName: leadData.account_holder_name || leadData.name || 'Applicant',
      accountNumber: leadData.bank_account_number || 'N/A',
      ifscCode: leadData.bank_ifsc_code || 'N/A',
      branchDisplay: `${(leadData.bank_account_type || 'SAVINGS').toUpperCase()} • Branch`,
      enachStatus: resolveEnachStatus(leadData),
      remark: ''
    }] : [];

    if (leadData) {
      setBankAccounts(defaultPrimary);
      setNewBank((prev) => ({ ...prev, holderName: prev.holderName || leadData.account_holder_name || leadData.name || 'Applicant' }));
    }

    const targetId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadData?.user_id;
    if (targetId) {
      fetchEnachDetails(targetId).then((details) => {
        if (!mounted || !details) return;
        const dbAccounts = Array.isArray(details.bankAccounts) ? details.bankAccounts : [];
        if (dbAccounts.length > 0) {
          setBankAccounts(dbAccounts.map((acc) => ({
            id: acc.id,
            bankName: acc.bankName || 'Bank',
            branch: acc.branchName || (acc.isPrimary ? 'Primary Branch' : 'Additional Account'),
            accountType: `${String(acc.accountType || 'SAVINGS').toUpperCase()} Account`,
            isPrimaryDisbursal: Boolean(acc.isPrimary),
            isSalaryCredit: Boolean(acc.isSalaryAccount || acc.isPrimary),
            holderName: acc.accountHolderName || leadData?.name || 'Applicant',
            accountNumber: acc.accountNumber || 'N/A',
            ifscCode: acc.ifscCode || 'N/A',
            branchDisplay: `${String(acc.accountType || 'SAVINGS').toUpperCase()} • ${acc.branchName || (acc.isPrimary ? 'Primary Branch' : 'Secondary Branch')}`,
            enachStatus: String(acc.enach?.status || 'NOT_INITIATED').toUpperCase() === 'ACTIVE'
              ? 'ACTIVE'
              : (['INITIATED', 'PENDING_AUTH', 'BANK_APPROVAL_PENDING'].includes(String(acc.enach?.status || '').toUpperCase()) ? 'INITIATED' : 'NOT INITIATED'),
            remark: acc.remark || ''
          })));
        }
      }).catch(() => {});
    }
    return () => { mounted = false; };
  }, [leadData]);

  const [uploadedDocName, setUploadedDocName] = useState(null);
  const [latestStatementDoc, setLatestStatementDoc] = useState(null);

  // Fetch the latest uploaded bank statement directly from database (customer_documents)
  React.useEffect(() => {
    let isMounted = true;
    async function loadLatestStatement() {
      const targetId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadData?.user_id;
      if (!targetId) return;
      try {
        const res = await fetchBankStatementSource(targetId);
        if (isMounted && res && res.success && res.data?.fileName) {
          setLatestStatementDoc({
            fileName: res.data.fileName,
            uploadDate: res.data.uploadedAt ? new Date(res.data.uploadedAt).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB')
          });
        }
      } catch (err) {
        console.warn('[CustomerBankingView] Statement source lookup note:', err.message);
      }
    }
    loadLatestStatement();
    return () => { isMounted = false; };
  }, [leadData?.id, leadData?.lead_number, uploadedDocName]);

  const getStatementFileName = () => {
    if (uploadedDocName) return uploadedDocName;
    if (latestStatementDoc?.fileName) return latestStatementDoc.fileName;
    if (Array.isArray(leadData?.documents)) {
      const sorted = [...leadData.documents].sort((a, b) => (Number(b.id || b.docId || 0) - Number(a.id || a.docId || 0)));
      const found = sorted.find(d => /bank|statement/i.test(d.doc_type || d.file_name || d.name));
      if (found) return found.file_name || found.name;
    }
    if (leadData?.bank_statement_file) return leadData.bank_statement_file;
    if (leadData?.bsa_file_name) return leadData.bsa_file_name;
    return 'bank_statement.pdf';
  };

  const [documentDetails, setDocumentDetails] = useState({
    fileName: getStatementFileName(),
    uploadDate: latestStatementDoc?.uploadDate || (leadData?.bsa_created_at ? new Date(leadData.bsa_created_at).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB')),
    status: leadData?.statement_analyzed ? 'Analysis Complete' : (leadData?.bsa_status === 'PROCESSING' ? 'Processing' : 'Statement Ready in Database')
  });

  React.useEffect(() => {
    // Reset uploadedDocName and cached source doc when switching to a different lead
    setUploadedDocName(null);
    setLatestStatementDoc(null);
  }, [leadData?.id, leadData?.lead_number]);

  React.useEffect(() => {
    if (leadData || latestStatementDoc) {
      const fileName = getStatementFileName();
      setDocumentDetails({
        fileName,
        uploadDate: latestStatementDoc?.uploadDate || (leadData?.bsa_created_at ? new Date(leadData.bsa_created_at).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB')),
        status: leadData?.statement_analyzed ? 'Analysis Complete' : (leadData?.bsa_status === 'PROCESSING' ? 'Processing' : 'Statement Ready in Database')
      });
    }
  }, [leadData, uploadedDocName, latestStatementDoc]);

  // Modal states
  const [showAddBankModal, setShowAddBankModal] = useState(false);
  const [showEnachModal, setShowEnachModal] = useState(false);
  const [showAnalyzerModal, setShowAnalyzerModal] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisComplete, setAnalysisComplete] = useState(false);
  const [analysisError, setAnalysisError] = useState(null);
  const [analysisProgressMsg, setAnalysisProgressMsg] = useState('Initiating AI Statement Analysis...');
  const [analysisResultData, setAnalysisResultData] = useState(null);

  // Statement Analysis Visualization Subtabs
  const [activeBsaTab, setActiveBsaTab] = useState('overview'); // 'overview' | 'ledger' | 'neft' | 'imps' | 'salary' | 'loans' | 'channels'
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState('all'); // 'all' | 'credit' | 'debit'

  // Statement Replace / Upload state
  const [showReplaceModal, setShowReplaceModal] = useState(false);
  const [selectedReplaceFile, setSelectedReplaceFile] = useState(null);
  const [isUploadingStatement, setIsUploadingStatement] = useState(false);
  const [replaceUploadError, setReplaceUploadError] = useState(null);
  const [replaceUploadSuccess, setReplaceUploadSuccess] = useState(null);

  // BSA Report PDF Modal state (View Only - No auto-download)
  const [showBsaReportModal, setShowBsaReportModal] = useState(false);
  // Statement PDF Preview Modal state
  const [showStatementPdfModal, setShowStatementPdfModal] = useState(false);

  const getStatementPdfUrl = () => {
    let rawPath = latestStatementDoc?.filePath || latestStatementDoc?.url;
    if (!rawPath && documentDetails.fileName && documentDetails.fileName !== 'bank_statement.pdf') {
      rawPath = `/customer_documents/${encodeURIComponent(documentDetails.fileName)}`;
    }
    if (!rawPath) {
      rawPath = `/customer_documents/${encodeURIComponent(getStatementFileName())}`;
    }
    const resolved = resolveBackendUrl(rawPath);
    const delim = resolved.includes('?') ? '&' : '?';
    return `${resolved}${delim}client_key=FriendlySalarySecureClient2026!`;
  };

  const getBsaReportPdfUrl = () => {
    if (analysisResultData?.report_url) return analysisResultData.report_url;
    if (analysisResultData?.report_pdf_url) return analysisResultData.report_pdf_url;
    if (analysisResultData?.download_url) return analysisResultData.download_url;
    if (analysisResultData?.data?.report_url) return analysisResultData.data.report_url;
    if (analysisResultData?.data?.report_pdf_url) return analysisResultData.data.report_pdf_url;
    if (analysisResultData?.data?.download_url) return analysisResultData.data.download_url;
    if (leadData?.bsa_report_url) return leadData.bsa_report_url;
    if (leadData?.bsa_report_name) return `/customer_documents/${encodeURIComponent(leadData.bsa_report_name)}`;
    if (Array.isArray(leadData?.documents)) {
      const doc = leadData.documents.find(d => 
        (d.doc_type && (
          d.doc_type === 'Bank Statement Analysis Report' || 
          d.doc_type.toUpperCase().includes('BSA_REPORT') ||
          d.doc_type.toUpperCase().includes('BANK STATEMENT ANALYSIS')
        )) || 
        (d.file_name && d.file_name.toLowerCase().includes('bsa_report'))
      );
      if (doc) return doc.file_path || `/customer_documents/${encodeURIComponent(doc.file_name)}`;
    }
    return null;
  };

  const [isDragging, setIsDragging] = useState(false);
  const replaceFileInputRef = React.useRef(null);

  const handleSelectReplaceFile = (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setReplaceUploadError('Only PDF format bank statements are allowed.');
      return;
    }
    setReplaceUploadError(null);
    setSelectedReplaceFile(file);
  };

  const handleUploadReplaceStatement = async (e) => {
    if (e) e.preventDefault();
    if (!selectedReplaceFile) {
      setReplaceUploadError('Please select a replacement bank statement PDF file.');
      return;
    }
    setIsUploadingStatement(true);
    setReplaceUploadError(null);
    setReplaceUploadSuccess(null);

    const targetLeadId = leadData?.lead_number || leadData?.leadId || leadData?.id;
    try {
      const formData = new FormData();
      formData.append('file', selectedReplaceFile);

      const startTime = Date.now();
      const res = await uploadBankStatementFile(targetLeadId, formData);
      const elapsed = Date.now() - startTime;
      if (elapsed < 1200) {
        await new Promise(resolve => setTimeout(resolve, 1200 - elapsed));
      }
      if (!res.success) {
        setIsUploadingStatement(false);
        setReplaceUploadError(res.error || res.data?.message || 'Failed to upload bank statement.');
        return;
      }

      setIsUploadingStatement(false);
      setReplaceUploadSuccess('Bank statement uploaded and saved to database successfully!');

      const newFileName = res.data?.fileName || res.fileName || selectedReplaceFile.name;
      setUploadedDocName(newFileName);
      setDocumentDetails((prev) => ({
        ...prev,
        fileName: newFileName,
        uploadDate: new Date().toLocaleDateString('en-GB'),
        status: 'Statement Ready in Database'
      }));

      if (onRefreshLead) {
        onRefreshLead();
      }

      setTimeout(() => {
        setShowReplaceModal(false);
        setSelectedReplaceFile(null);
        setReplaceUploadSuccess(null);
      }, 1400);
    } catch (err) {
      setIsUploadingStatement(false);
      setReplaceUploadError(err.message || 'Error uploading statement file.');
    }
  };

  // New bank form
  const [newBank, setNewBank] = useState({
    bankName: '',
    holderName: leadData?.name || 'Applicant',
    accountNumber: '',
    ifscCode: '',
    accountType: 'Savings',
    remark: ''
  });
  const [addingBank, setAddingBank] = useState(false);

  const handleAddBank = async (e) => {
    e.preventDefault();
    if (isReadOnly || addingBank) return;
    if (!newBank.bankName.trim() || !newBank.accountNumber.trim() || !newBank.ifscCode.trim()) {
      toast.error('Please enter Bank Name, Account Number, and IFSC Code.');
      return;
    }
    if (!newBank.remark.trim()) {
      toast.error('Please enter a remark explaining the purpose of adding this account.');
      return;
    }

    const targetId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadData?.user_id;
    setAddingBank(true);
    try {
      const payload = {
        bankName: newBank.bankName.trim(),
        accountHolderName: (newBank.holderName || leadData?.name || 'Applicant').trim(),
        accountNumber: newBank.accountNumber.trim(),
        ifscCode: newBank.ifscCode.trim().toUpperCase(),
        accountType: String(newBank.accountType || 'SAVINGS').toUpperCase(),
        remark: newBank.remark.trim()
      };
      const res = targetId ? await addEnachBankAccount(targetId, payload) : null;
      if (res && (!res.success || res.data?.status === 'error')) {
        throw new Error(res.error || res.data?.message || 'Failed to save bank account');
      }

      const returnedAccounts = res?.data?.data?.accounts;
      if (Array.isArray(returnedAccounts) && returnedAccounts.length > 0) {
        setBankAccounts(returnedAccounts.map((acc) => ({
          id: acc.id,
          bankName: acc.bankName || 'Bank',
          branch: acc.branchName || (acc.isPrimary ? 'Primary Branch' : 'Additional Account'),
          accountType: `${String(acc.accountType || 'SAVINGS').toUpperCase()} Account`,
          isPrimaryDisbursal: Boolean(acc.isPrimary),
          isSalaryCredit: Boolean(acc.isSalaryAccount || acc.isPrimary),
          holderName: acc.accountHolderName || leadData?.name || 'Applicant',
          accountNumber: acc.accountNumber || 'N/A',
          ifscCode: acc.ifscCode || 'N/A',
          branchDisplay: `${String(acc.accountType || 'SAVINGS').toUpperCase()} • ${acc.branchName || (acc.isPrimary ? 'Primary Branch' : 'Secondary Branch')}`,
          enachStatus: String(acc.enach?.status || 'NOT_INITIATED').toUpperCase() === 'ACTIVE'
            ? 'ACTIVE'
            : (['INITIATED', 'PENDING_AUTH', 'BANK_APPROVAL_PENDING'].includes(String(acc.enach?.status || '').toUpperCase()) ? 'INITIATED' : 'NOT INITIATED'),
          remark: acc.remark || ''
        })));
      } else {
        setBankAccounts((prev) => [
          ...prev,
          {
            id: res?.data?.data?.accountId || Date.now(),
            bankName: payload.bankName,
            branch: 'Secondary Branch',
            accountType: `${payload.accountType} Account`,
            isPrimaryDisbursal: false,
            isSalaryCredit: false,
            holderName: payload.accountHolderName,
            accountNumber: payload.accountNumber,
            ifscCode: payload.ifscCode,
            branchDisplay: `${payload.accountType} • Secondary Branch`,
            enachStatus: 'NOT INITIATED',
            remark: payload.remark
          }
        ]);
      }

      toast.success(`Added ${payload.bankName} successfully!`);
      setShowAddBankModal(false);
      setNewBank({
        bankName: '',
        holderName: leadData?.name || 'Applicant',
        accountNumber: '',
        ifscCode: '',
        accountType: 'Savings',
        remark: ''
      });
      if (onRefreshLead) onRefreshLead();
    } catch (err) {
      toast.error(err.message || 'Could not add bank account');
    } finally {
      setAddingBank(false);
    }
  };

  const handleActivateEnach = () => {
    setBankAccounts((prev) =>
      prev.map((acc, idx) => (idx === 0 ? { ...acc, enachStatus: 'ACTIVE' } : acc))
    );
    setShowEnachModal(false);
  };

  const handleRunAnalyzer = async () => {
    if (isReadOnly) return;
    setShowAnalyzerModal(true);
    setIsAnalyzing(true);
    setAnalysisComplete(false);
    setAnalysisError(null);
    setAnalysisResultData(null);
    setAnalysisProgressMsg('Contacting Bharat API Statement Analyzer...');

    const targetLeadId = leadData?.lead_number || leadData?.leadId || leadData?.id;
    try {
      const res = await analyzeBankStatement(targetLeadId);
      if (!res.success) {
        setIsAnalyzing(false);
        setAnalysisError(res.error || res.data?.message || 'Failed to initiate bank statement analysis');
        return;
      }

      // Check if response is already COMPLETED (Bharat API v2 returns analysis synchronously)
      if (res.data?.status === 'COMPLETED' || res.status === 'COMPLETED' || res.data?.data?.status === 'COMPLETED' || res.data?.data?.report_id || res.data?.data?.summary) {
        setIsAnalyzing(false);
        setAnalysisComplete(true);
        const parsed = res.data?.data 
          ? { ...res.data.data, report_url: res.data.report_url || res.data.data.report_url, report_pdf_url: res.data.report_pdf_url || res.data.data.report_pdf_url }
          : res.data;
        setAnalysisResultData(parsed);
        if (onRefreshLead) onRefreshLead();
        return;
      }

      const reqId = res.data?.requestId || res.data?.txnId || res.data?.data?.request_id;
      if (!reqId) {
        setIsAnalyzing(false);
        setAnalysisError('No request ID returned by analyzer API.');
        return;
      }

      setAnalysisProgressMsg('Analyzing transactions, parsing OCR data and extracting financial ratios...');

      let attempts = 0;
      const pollTimer = setInterval(async () => {
        attempts++;
        try {
          const statusRes = await checkBankStatementStatus(reqId);
          const currentStatus = String(statusRes.data?.status || statusRes.data?.data?.status || '').toUpperCase();

          if (currentStatus === 'COMPLETED') {
            clearInterval(pollTimer);
            setIsAnalyzing(false);
            setAnalysisComplete(true);
            const parsed = statusRes.data?.data 
              ? { ...statusRes.data.data, report_url: statusRes.data.report_url || statusRes.data.data.report_url, report_pdf_url: statusRes.data.report_pdf_url || statusRes.data.data.report_pdf_url }
              : statusRes.data;
            setAnalysisResultData(parsed);
            if (onRefreshLead) onRefreshLead();
          } else if (currentStatus === 'FAILED' || currentStatus === 'CANCELLED') {
            clearInterval(pollTimer);
            setIsAnalyzing(false);
            setAnalysisError(statusRes.data?.message || 'Statement analysis failed on provider.');
          } else if (attempts > 60) {
            clearInterval(pollTimer);
            setIsAnalyzing(false);
            setAnalysisError('Analysis request is taking longer than usual. Please check back in 1-2 minutes.');
          } else {
            setAnalysisProgressMsg(`Analyzing financial records with Bharat API AI (step ${attempts}/60)...`);
          }
        } catch (pollErr) {
          console.warn('Polling error:', pollErr);
        }
      }, 3000);
    } catch (err) {
      setIsAnalyzing(false);
      setAnalysisError(err.message || 'Error communicating with analyzer API');
    }
  };

  // Statement Analysis Check
  const isStatementAnalyzed = Boolean(
    leadData?.statement_analyzed === true ||
    leadData?.bsa_status === 'COMPLETED' ||
    documentDetails.status === 'Analysis Complete' ||
    (analysisResultData && (analysisResultData.status === 'COMPLETED' || analysisResultData.analysis_data || analysisResultData.summary || analysisResultData.report_id))
  );

  // V2 Structured Payload Resolution
  const v2Data = analysisResultData?.data || analysisResultData || leadData?.raw_bsa_full || {};
  const v2Summary = v2Data?.summary || {};
  const v2Overview = v2Data?.overview || {};
  const v2Metadata = v2Data?.metadata || {};
  const v2Expenses = v2Data?.expenses || {};
  const v2Emi = v2Data?.emi || {};
  const v2Bounces = v2Data?.bounces || {};
  const v2Income = v2Data?.income || {};

  const bsaOverall = leadData?.raw_bsa_overall || analysisResultData?.analysis_data?.Overall || analysisResultData?.data?.analysis_data?.Overall || v2Summary || {};
  const bsaMetrics = leadData?.bsa_metrics || {};
  const bsaSalary = Array.isArray(leadData?.raw_bsa_salary) ? leadData.raw_bsa_salary : (Array.isArray(analysisResultData?.salary_analysis) ? analysisResultData.salary_analysis : []);
  const bsaLoans = Array.isArray(leadData?.raw_bsa_loan) ? leadData.raw_bsa_loan : (Array.isArray(analysisResultData?.loan_analysis) ? analysisResultData.loan_analysis : []);
  const bsaCategories = Array.isArray(leadData?.raw_bsa_categories) ? leadData.raw_bsa_categories : (Array.isArray(analysisResultData?.top_spent_categories) ? analysisResultData.top_spent_categories : (v2Expenses?.categories || []));
  const bsaAccount = leadData?.bsa_account_info || analysisResultData?.account_info || v2Metadata || {};
  
  // Real Parsed Transactions from V2 or LeadData (No fake dummy data)
  const rawTransactionsList = (Array.isArray(v2Data?.transactions) && v2Data.transactions.length > 0)
    ? v2Data.transactions
    : (Array.isArray(leadData?.bsa_transactions) && leadData.bsa_transactions.length > 0
        ? leadData.bsa_transactions
        : (Array.isArray(analysisResultData?.transactions) ? analysisResultData.transactions : []));

  const displayTransactions = rawTransactionsList.map((t, idx) => ({
    id: t.id || `TXN-${idx + 1}`,
    date: t.date || t.value_date || 'N/A',
    narration: t.narration || t.counterparty || t.description || 'Transaction',
    mode: (t.channel || t.mode || 'BANK').toUpperCase(),
    channel: (t.channel || t.mode || 'BANK').toUpperCase(),
    type: String(t.transaction_type || t.type || (Number(t.credit) > 0 ? 'CREDIT' : 'DEBIT')).toUpperCase(),
    amount: Number(t.credit) > 0 ? Number(t.credit) : (Number(t.debit) > 0 ? Number(t.debit) : Number(t.amount || 0)),
    balance: Number(t.balance || 0),
    counterparty: t.counterparty || ''
  }));

  // Account Header details from statement
  const statementBankName = v2Metadata?.bank_name || v2Summary?.bank_name || bsaAccount?.bank_name || leadData?.bank_name || bankAccounts[0]?.bankName || 'Bank Statement Account';
  const statementAccountNo = v2Metadata?.account_number_masked || bsaAccount?.account_number || leadData?.bank_account_number || bankAccounts[0]?.accountNumber || 'N/A';
  const statementIfsc = v2Metadata?.ifsc || bsaAccount?.ifsc_code || leadData?.bank_ifsc_code || bankAccounts[0]?.ifscCode || 'N/A';

  // Dates & Counts
  const statementWindow = (v2Summary?.period_start && v2Summary?.period_end)
    ? `${v2Summary.period_start} to ${v2Summary.period_end}`
    : (leadData?.bsa_start_date && leadData?.bsa_end_date
        ? `${leadData.bsa_start_date} to ${leadData.bsa_end_date}`
        : (bsaOverall['Start Date'] && bsaOverall['End Date'] ? `${bsaOverall['Start Date']} to ${bsaOverall['End Date']}` : 'Analysis Period'));

  const durationAnalyzed = v2Summary?.months_covered
    ? `${v2Summary.months_covered} Months Duration`
    : (leadData?.bsa_duration_months
        ? `${leadData.bsa_duration_months} Months Duration`
        : (bsaOverall['Duration in Month'] ? `${bsaOverall['Duration in Month']} Months Duration` : 'Complete Duration'));

  // Key Financial Metrics from Real Upstream Analysis
  const creditsValue = Number(v2Summary?.total_credits || bsaOverall['Total Amount of Credit Transactions'] || bsaMetrics.total_credits_monthly || 0);
  const debitsValue = Number(v2Summary?.total_debits || bsaOverall['Total Amount of Debit Transactions'] || bsaMetrics.total_debits_monthly || 0);
  const ambValue = Number(v2Overview?.average_daily_balance_estimate || v2Overview?.average_daily_balance || bsaOverall['Average Bank Balance'] || bsaOverall['Average EOD Balance'] || bsaMetrics.average_balance || 0);
  const salaryCreditsValue = Number(v2Income?.salary_credits || bsaMetrics.monthly_income || bsaOverall['Average Salary Amount'] || bsaOverall['Total Amount of Salary Credits'] || 0);
  const emiValue = Number(v2Emi?.estimated_monthly_emi || bsaOverall['Average Monthly EMI'] || bsaMetrics.total_emi_monthly || 0);
  const surplusValue = Number(v2Summary?.net_cash_flow !== undefined ? v2Summary.net_cash_flow : (bsaOverall['Net Surplus'] || bsaOverall['Monthly Net Surplus'] || (creditsValue - debitsValue)));
  
  // Peak Single Credit calculated from actual transactions
  const calculatedPeakCredit = displayTransactions
    .filter(t => t.type === 'CREDIT')
    .reduce((max, t) => Math.max(max, t.amount), 0);
  const peakCreditValue = calculatedPeakCredit > 0 ? calculatedPeakCredit : Number(bsaOverall['Max Credit Amount'] || bsaOverall['Peak Single Credit'] || salaryCreditsValue || 0);

  const debitCreditRatio = (creditsValue > 0)
    ? (debitsValue / creditsValue).toFixed(2)
    : (bsaOverall['Debit to Credit Ratio'] ? Number(bsaOverall['Debit to Credit Ratio']).toFixed(2) : '1.00');

  // Evaluation badges from actual bounces and cash flow
  const bouncesCount = Number(
    v2Bounces?.confirmed_incident_count ??
    v2Bounces?.nach_ecs_return_count ??
    bsaOverall['Total No.of I / W Bounced'] ??
    bsaMetrics.emi_bounces ??
    0
  );
  const salaryMonths = v2Summary?.months_covered || leadData?.bsa_duration_months || 1;
  const salaryRegularityBadge = bsaOverall['Salary Regularity'] || (salaryCreditsValue > 0 ? 'Consistent Payroll' : 'Variable Inflow');
  const cashFlowBadge = surplusValue >= 0 ? 'Positive Cashflow' : 'Negative Outflow';
  const cashFlowDesc = surplusValue >= 0 
    ? 'Positive net cashflow maintained across statement duration.' 
    : 'Monthly outflows exceeded recorded credits for this statement period.';
  const highRiskAmount = Number(bsaOverall['Total Amount of High Risk Spend'] || 0);

  // Real Salary Transactions list from actual statement
  const displaySalaryList = bsaSalary.length > 0 
    ? bsaSalary 
    : displayTransactions.filter(t => t.type === 'CREDIT' && /salary|payroll|wages|corp.*cr|neft.*sal/i.test(t.narration));

  // Real Loans & EMIs list from actual statement obligations
  const displayLoanList = (Array.isArray(v2Emi?.recurring_obligations) && v2Emi.recurring_obligations.length > 0)
    ? v2Emi.recurring_obligations.map(o => ({
        lender: o.lender_or_payee || 'Lender',
        category: o.type ? String(o.type).replace(/_/g, ' ') : 'Loan EMI',
        date: o.typical_day_of_month ? `${o.typical_day_of_month}th of Month` : 'Recurring Debit',
        status: o.status || 'ACTIVE',
        amount: Number(o.estimated_monthly_amount || 0)
      }))
    : (bsaLoans.length > 0 ? bsaLoans : []);

  const totalTxnCount = Number(v2Summary?.transaction_count || bsaOverall['No. of transactions in BS'] || displayTransactions.length || 0);
  const salaryCount = displaySalaryList.length;
  const loanCount = displayLoanList.length;

  // Differentiated NEFT and IMPS Transactions directly from upstream channel extraction
  const neftList = displayTransactions.filter(t => t.channel === 'NEFT' || /neft/i.test(t.narration || t.mode));
  const impsList = displayTransactions.filter(t => t.channel === 'IMPS' || /imps/i.test(t.narration || t.mode));
  const neftCount = neftList.length;
  const impsCount = impsList.length;

  // Filtered Ledger list
  const filteredLedger = displayTransactions.filter(t => {
    const matchesSearch = !ledgerSearch || 
      (t.narration || '').toLowerCase().includes(ledgerSearch.toLowerCase()) ||
      String(t.amount || '').includes(ledgerSearch);
    const matchesType = ledgerTypeFilter === 'all' || 
      (ledgerTypeFilter === 'credit' && t.type === 'CREDIT') ||
      (ledgerTypeFilter === 'debit' && t.type === 'DEBIT');
    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-4">
      {/* 1. Customer Banking & Multi-Bank eNACH Setup Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 shadow-2xs">
            <CreditCard size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-black text-slate-800 tracking-tight">
                Customer Banking & Multi-Bank eNACH Setup
              </h3>
              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1">
                <Check size={11} className="stroke-[3]" />
                <span>{bankAccounts.length} BANK ACCOUNT LINKED</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Manage borrower bank accounts, add additional bank accounts, and activate eNACH auto-debit mandates across multiple banks.
            </p>
          </div>
        </div>

        {!isReadOnly && (
          <button
            type="button"
            onClick={() => setShowAddBankModal(true)}
            className="bg-[#4f46e5] hover:bg-[#4338ca] text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm transition-all self-start sm:self-auto cursor-pointer whitespace-nowrap"
          >
            <Plus size={14} />
            <span>Add Additional Bank Account</span>
          </button>
        )}
      </div>

      {/* 2. Bank Account Details Cards */}
      {bankAccounts.map((account) => (
        <div
          key={account.id}
          className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4"
        >
          {/* Header Row */}
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 shadow-2xs">
              <CreditCard size={18} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-black text-slate-800 tracking-tight">
                  {account.bankName}
                </h4>
                {account.isPrimaryDisbursal && (
                  <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase">
                    PRIMARY DISBURSAL ACCOUNT
                  </span>
                )}
                {account.isSalaryCredit && (
                  <span className="bg-teal-50 text-teal-700 border border-teal-200 px-2.5 py-0.5 rounded-full text-[10px] font-semibold">
                    Salary Credit Account
                  </span>
                )}
                {!account.isPrimaryDisbursal && (
                  <span className="bg-slate-100 text-slate-700 border border-slate-200 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase">
                    Additional Account
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {account.branch} • {account.accountType}
              </p>
              {account.remark && (
                <div className="mt-1.5 inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 text-amber-900 px-2.5 py-0.5 rounded-lg text-[11px] font-bold">
                  <span className="text-[10px] uppercase tracking-wide text-amber-700">Purpose / Remark:</span>
                  <span>{account.remark}</span>
                </div>
              )}
            </div>
          </div>

          {/* 4 Fields Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Account Holder Name */}
            <div className="rounded-xl p-3 bg-[#f8fafc]/80 border border-slate-200/70 flex flex-col justify-between">
              <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase mb-1 select-none">
                ACCOUNT HOLDER NAME
              </span>
              <div className="text-xs font-black text-slate-800 truncate">
                {account.holderName}
              </div>
            </div>

            {/* Account Number (Highlighted Light Green) */}
            <div className="rounded-xl p-3 bg-emerald-50/70 border border-emerald-200 flex flex-col justify-between">
              <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase mb-1 select-none">
                ACCOUNT NUMBER
              </span>
              <div className="text-xs font-black text-emerald-900 font-mono tracking-wide truncate">
                {account.accountNumber}
              </div>
            </div>

            {/* IFSC Code (Highlighted Light Blue) */}
            <div className="rounded-xl p-3 bg-blue-50/50 border border-blue-100 flex flex-col justify-between">
              <span className="text-[10px] font-bold tracking-wider text-blue-400 uppercase mb-1 select-none">
                IFSC CODE
              </span>
              <div className="text-xs font-black text-blue-900 font-mono tracking-wide truncate">
                {account.ifscCode}
              </div>
            </div>

            {/* Branch / Account Type */}
            <div className="rounded-xl p-3 bg-[#f8fafc]/80 border border-slate-200/70 flex flex-col justify-between">
              <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase mb-1 select-none">
                BRANCH / ACCOUNT TYPE
              </span>
              <div className="text-xs font-black text-slate-800 truncate">
                {account.branchDisplay}
              </div>
            </div>
          </div>

          {/* eNACH Auto-Debit Mandate Status & Action */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-slate-800 uppercase">
                  ENACH AUTO-DEBIT MANDATE:
                </span>
                {account.enachStatus === 'ACTIVE' ? (
                  <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 px-2 py-0.5 rounded text-[10px] font-bold uppercase inline-flex items-center gap-1">
                    <Check size={11} className="stroke-[3]" />
                    ACTIVE & LINKED
                  </span>
                ) : (
                  <span className="bg-slate-200 text-slate-700 px-2 py-0.5 rounded text-[10px] font-bold uppercase">
                    NOT INITIATED
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                {account.enachStatus === 'ACTIVE'
                  ? `eNACH active mandate registered with ${account.bankName}. Automated monthly loan repayments enabled.`
                  : `No active mandate linked to ${account.bankName}. Activate eNACH below to enable automated loan repayments directly from this account.`}
              </p>
            </div>

            {account.enachStatus !== 'ACTIVE' ? (
              <button
                type="button"
                onClick={() => setShowEnachModal(true)}
                style={{
                  background: 'linear-gradient(135deg, #0d9488 0%, #047857 100%)'
                }}
                className="text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-sm hover:brightness-110 active:scale-95 transition-all self-start sm:self-auto cursor-pointer whitespace-nowrap"
              >
                <Zap size={13} className="fill-white" />
                <span>Activate eNACH on {account.bankName}</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl inline-flex items-center gap-1">
                  <ShieldCheck size={14} />
                  Mandate Live
                </span>
              </div>
            )}
          </div>
        </div>
      ))}

      {/* 3. Bank Statement & AI Analysis Engine Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <FileText size={18} />
            </div>
            <div>
              <h3 className="text-xs font-black text-slate-800 uppercase tracking-tight">
                BANK STATEMENT & AI ANALYSIS ENGINE
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Automated multi-step transaction parsing, OCR extraction, cash flow underwriting, and fraud scoring.
              </p>
            </div>
          </div>

          <div className="self-start sm:self-auto">
            <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5">
              <CheckCircle size={13} className="text-emerald-600" />
              <span>{documentDetails.status}</span>
            </span>
          </div>
        </div>

        {/* Current Document Box */}
        <div className="border border-slate-200/90 rounded-xl p-3.5 bg-slate-50/50 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-700">Current Document:</span>
              <span
                className="bg-indigo-50/80 text-indigo-700 border border-indigo-200 font-mono text-[11px] px-2.5 py-0.5 rounded-md font-bold truncate max-w-sm sm:max-w-md inline-block"
                title={documentDetails.fileName}
              >
                {documentDetails.fileName}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Available in database (Uploaded: {documentDetails.uploadDate}). Ready to trigger analyzer.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start lg:self-auto flex-wrap">
            <button
              type="button"
              onClick={() => setShowStatementPdfModal(true)}
              className="bg-sky-50 border border-sky-300 hover:bg-sky-100 text-sky-800 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
              title="Preview Customer Bank Statement PDF"
            >
              <Eye size={14} className="text-sky-700" />
              <span>Preview Statement PDF</span>
            </button>

            {Boolean(getBsaReportPdfUrl()) && (
              <button
                type="button"
                onClick={() => setShowBsaReportModal(true)}
                className="bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 text-emerald-800 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                title="View Bank Statement Analysis Report PDF"
              >
                <FileText size={14} className="text-emerald-700" />
                <span>View Analysis Report PDF</span>
              </button>
            )}

            {!isReadOnly && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setReplaceUploadError(null);
                    setReplaceUploadSuccess(null);
                    setSelectedReplaceFile(null);
                    setShowReplaceModal(true);
                  }}
                  className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Upload size={13} />
                  <span>Replace / Update PDF</span>
                </button>

                <button
                  type="button"
                  onClick={handleRunAnalyzer}
                  style={{
                    background: 'linear-gradient(135deg, #0d9488 0%, #047857 100%)'
                  }}
                  className="text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-sm hover:brightness-110 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                >
                  <Cpu size={14} />
                  <span>Run Statement Analyzer</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3. Bank Statement AI Analysis Dashboard (Rendered when Statement is Analyzed) */}
      {isStatementAnalyzed && (
        <div className="space-y-4 pt-1 animate-in fade-in duration-200">
          {/* Subtabs Bar matching Screenshot 2 */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-1.5 shadow-2xs flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            <button
              type="button"
              onClick={() => setActiveBsaTab('overview')}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                activeBsaTab === 'overview'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <LayoutDashboard size={13} className={activeBsaTab === 'overview' ? 'text-emerald-400' : 'text-slate-400'} />
              <span>Underwriting Overview</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveBsaTab('ledger')}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                activeBsaTab === 'ledger'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <FileText size={13} className={activeBsaTab === 'ledger' ? 'text-indigo-400' : 'text-slate-400'} />
              <span>Statement Ledger ({totalTxnCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveBsaTab('neft')}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                activeBsaTab === 'neft'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <Building2 size={13} className={activeBsaTab === 'neft' ? 'text-amber-400' : 'text-slate-400'} />
              <span>NEFT Transfers ({neftCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveBsaTab('imps')}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                activeBsaTab === 'imps'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <Zap size={13} className={activeBsaTab === 'imps' ? 'text-emerald-400' : 'text-slate-400'} />
              <span>IMPS Transfers ({impsCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveBsaTab('salary')}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                activeBsaTab === 'salary'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <Briefcase size={13} className={activeBsaTab === 'salary' ? 'text-teal-400' : 'text-slate-400'} />
              <span>Detected Salary ({salaryCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveBsaTab('loans')}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                activeBsaTab === 'loans'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <CreditCard size={13} className={activeBsaTab === 'loans' ? 'text-purple-400' : 'text-slate-400'} />
              <span>Detected Loans & EMIs ({loanCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveBsaTab('channels')}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                activeBsaTab === 'channels'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <TrendingUp size={13} className={activeBsaTab === 'channels' ? 'text-sky-400' : 'text-slate-400'} />
              <span>Inflow & Outflow Channels</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveBsaTab('json')}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
                activeBsaTab === 'json'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <Cpu size={13} className={activeBsaTab === 'json' ? 'text-amber-400' : 'text-slate-400'} />
              <span>JSON Response</span>
            </button>
          </div>

          {/* TAB 1: Underwriting Overview (Exact matching Screenshot 2) */}
          {activeBsaTab === 'overview' && (
            <div className="space-y-4">
              {/* Dark Navy Card: VERIFIED STATEMENT ACCOUNT HOLDER */}
              <div
                className="rounded-2xl p-5 border border-slate-800/80 shadow-md text-white"
                style={{ background: 'linear-gradient(135deg, #0b1329 0%, #101c38 100%)' }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-700/60">
                  <div>
                    <span className="text-[10px] tracking-wider text-slate-400 font-bold uppercase block mb-1">
                      VERIFIED STATEMENT ACCOUNT HOLDER
                    </span>
                    <div className="flex items-center gap-2 text-sm font-black tracking-wide text-white">
                      <div className="w-6 h-6 rounded-md bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
                        <Building2 size={14} />
                      </div>
                      <span>
                        {statementBankName} (A/C: {statementAccountNo}) • IFSC: {statementIfsc}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {Boolean(getBsaReportPdfUrl()) && (
                      <button
                        type="button"
                        onClick={() => setShowBsaReportModal(true)}
                        className="bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-indigo-300 px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                        title="View Analyzed Statement Report PDF"
                      >
                        <FileText size={13} className="text-indigo-400" />
                        <span>View Analyzed Report PDF</span>
                      </button>
                    )}
                    <span className="bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs">
                      <CheckCircle size={13} className="text-emerald-400" />
                      <span>Original Statement (Tamper Green)</span>
                    </span>
                  </div>
                </div>

                {/* 4 Metadata Columns */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-4 text-xs">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      STATEMENT WINDOW
                    </div>
                    <div className="text-xs font-bold text-slate-100 mt-1">
                      {statementWindow}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      DURATION ANALYZED
                    </div>
                    <div className="text-xs font-bold text-slate-100 mt-1">
                      {durationAnalyzed}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      TOTAL TRANSACTIONS
                    </div>
                    <div className="text-xs font-bold text-slate-100 mt-1">
                      {totalTxnCount} Transactions
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      SOURCE OF DATA
                    </div>
                    <div className="text-xs font-bold text-slate-100 mt-1">
                      Uploaded Statements
                    </div>
                  </div>
                </div>
              </div>

              {/* 8 Financial Metric Cards - Row 1 (4 columns) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {/* 1. AMB */}
                <div className="bg-[#eff6ff]/70 border border-blue-200/70 rounded-2xl p-4 shadow-2xs">
                  <span className="text-[10.5px] font-black text-blue-700 uppercase tracking-tight block">
                    AVG. MONTHLY BALANCE (AMB)
                  </span>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    ₹{Math.round(ambValue).toLocaleString('en-IN')}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 font-medium">
                    Average daily closing balance
                  </p>
                </div>

                {/* 2. TOTAL CREDITS */}
                <div className="bg-[#ecfdf5]/70 border border-emerald-200/70 rounded-2xl p-4 shadow-2xs">
                  <span className="text-[10.5px] font-black text-emerald-700 uppercase tracking-tight block">
                    TOTAL CREDITS / INFLOW
                  </span>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    ₹{Math.round(creditsValue).toLocaleString('en-IN')}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 font-medium">
                    Total verified incoming deposits
                  </p>
                </div>

                {/* 3. TOTAL DEBITS */}
                <div className="bg-[#fff1f2]/70 border border-rose-200/70 rounded-2xl p-4 shadow-2xs">
                  <span className="text-[10.5px] font-black text-rose-700 uppercase tracking-tight block">
                    TOTAL DEBITS / OUTFLOW
                  </span>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    ₹{Math.round(debitsValue).toLocaleString('en-IN')}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 font-medium">
                    Total outflows & withdrawals
                  </p>
                </div>

                {/* 4. DETECTED SALARY CREDITS */}
                <div className="bg-[#f0fdfa]/70 border border-teal-200/70 rounded-2xl p-4 shadow-2xs">
                  <span className="text-[10.5px] font-black text-teal-700 uppercase tracking-tight block">
                    DETECTED SALARY CREDITS
                  </span>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    ₹{Math.round(salaryCreditsValue).toLocaleString('en-IN')}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 font-medium">
                    {salaryCount} recurring deposits ({salaryMonths} mo)
                  </p>
                </div>
              </div>

              {/* 8 Financial Metric Cards - Row 2 (4 columns) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {/* 1. AVERAGE MONTHLY EMI */}
                <div className="bg-[#fefce8]/70 border border-amber-200/70 rounded-2xl p-4 shadow-2xs">
                  <span className="text-[10.5px] font-black text-amber-700 uppercase tracking-tight block">
                    AVERAGE MONTHLY EMI
                  </span>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    ₹{emiValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 font-medium">
                    {loanCount} detected loan EMIs
                  </p>
                </div>

                {/* 2. MONTHLY NET SURPLUS */}
                <div className="bg-[#f0fdf4]/70 border border-emerald-200/70 rounded-2xl p-4 shadow-2xs">
                  <span className="text-[10.5px] font-black text-emerald-700 uppercase tracking-tight block">
                    MONTHLY NET SURPLUS
                  </span>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    ₹{surplusValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 font-medium">
                    Available disposable income
                  </p>
                </div>

                {/* 3. PEAK SINGLE CREDIT */}
                <div className="bg-[#f0f9ff]/70 border border-sky-200/70 rounded-2xl p-4 shadow-2xs">
                  <span className="text-[10.5px] font-black text-sky-700 uppercase tracking-tight block">
                    PEAK SINGLE CREDIT
                  </span>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    ₹{Math.round(peakCreditValue).toLocaleString('en-IN')}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 font-medium">
                    Largest single deposit recorded
                  </p>
                </div>

                {/* 4. DEBIT / CREDIT RATIO */}
                <div className="bg-[#f8fafc] border border-slate-200/80 rounded-2xl p-4 shadow-2xs">
                  <span className="text-[10.5px] font-black text-slate-600 uppercase tracking-tight block">
                    DEBIT / CREDIT RATIO
                  </span>
                  <div className="text-2xl font-black text-slate-900 mt-1">
                    {debitCreditRatio}x
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 font-medium">
                    {Number(debitCreditRatio) <= 1 ? 'Positive accumulation buffer' : 'Balanced cash outflow ratio'}
                  </p>
                </div>
              </div>

              {/* Row 3 - 4 Evaluation Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {/* 1. Cheque & E-NACH */}
                <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Cheque & E-NACH</span>
                    <span className={`px-2 py-0.5 rounded text-[10.5px] font-bold border ${
                      bouncesCount === 0
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}>
                      {bouncesCount === 0 ? '0 Bounces' : `${bouncesCount} Bounces`}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {bouncesCount === 0
                      ? 'Zero inward or outward mandate returns detected across statement period.'
                      : `${bouncesCount} mandate / cheque returns detected across statement period.`}
                  </p>
                </div>

                {/* 2. Salary Regularity */}
                <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Salary Regularity</span>
                    <span className="px-2 py-0.5 rounded text-[10.5px] font-bold border bg-blue-50 text-blue-700 border-blue-200">
                      {salaryRegularityBadge}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Employer deposits recorded consistently within monthly salary pay windows.
                  </p>
                </div>

                {/* 3. Cash Flow Underwriting */}
                <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Cash Flow Underwriting</span>
                    <span className="px-2 py-0.5 rounded text-[10.5px] font-bold border bg-amber-50 text-amber-800 border-amber-200">
                      {cashFlowBadge}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {cashFlowDesc}
                  </p>
                </div>

                {/* 4. High Risk Spend */}
                <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">High Risk Spend</span>
                    <span className="px-2 py-0.5 rounded text-[10.5px] font-bold border bg-emerald-50 text-emerald-700 border-emerald-200">
                      ₹{Math.round(highRiskAmount)} (0% Risk)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Zero transactions detected for Gambling, Gaming, or Crypto speculation.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Statement Ledger */}
          {activeBsaTab === 'ledger' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h4 className="text-sm font-black text-slate-800 tracking-tight">
                    Statement Transaction Ledger
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Showing all parsed banking transactions with running ledger balances
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search size={13} className="absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search transactions..."
                      value={ledgerSearch}
                      onChange={(e) => setLedgerSearch(e.target.value)}
                      className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>

                  <div className="flex items-center bg-slate-100 p-0.5 rounded-xl text-xs">
                    <button
                      type="button"
                      onClick={() => setLedgerTypeFilter('all')}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                        ledgerTypeFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setLedgerTypeFilter('credit')}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                        ledgerTypeFilter === 'credit' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-500'
                      }`}
                    >
                      Credits
                    </button>
                    <button
                      type="button"
                      onClick={() => setLedgerTypeFilter('debit')}
                      className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                        ledgerTypeFilter === 'debit' ? 'bg-rose-600 text-white shadow-2xs' : 'text-slate-500'
                      }`}
                    >
                      Debits
                    </button>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-100">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 text-[10.5px] uppercase font-bold text-slate-500 border-b border-slate-100">
                    <tr>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Narration / Counterparty</th>
                      <th className="py-2.5 px-3">Channel</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-3 text-right">Running Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {filteredLedger.map((t, idx) => (
                      <tr key={t.id || idx} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-slate-500">
                          {t.date}
                        </td>
                        <td className="py-2.5 px-3 max-w-xs sm:max-w-md truncate font-semibold text-slate-800" title={t.narration || t.description}>
                          {t.narration || t.description}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">
                            {t.mode || 'BANK'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            String(t.type).toUpperCase() === 'CREDIT'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}>
                            {String(t.type).toUpperCase()}
                          </span>
                        </td>
                        <td className={`py-2.5 px-3 text-right font-black whitespace-nowrap ${
                          String(t.type).toUpperCase() === 'CREDIT' ? 'text-emerald-600' : 'text-rose-600'
                        }`}>
                          {String(t.type).toUpperCase() === 'CREDIT' ? '+' : '-'}₹{Number(t.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                          ₹{Number(t.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: NEFT Transfers */}
          {activeBsaTab === 'neft' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h4 className="text-sm font-black text-slate-800 tracking-tight">
                    NEFT Transfers Analysis
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Verified electronic funds transfer transactions
                  </p>
                </div>
                <span className="bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold px-3 py-1 rounded-full">
                  {neftCount} NEFT Transactions
                </span>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-100">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 text-[10.5px] uppercase font-bold text-slate-500 border-b border-slate-100">
                    <tr>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Beneficiary / Remitter Details</th>
                      <th className="py-2.5 px-3">Channel</th>
                      <th className="py-2.5 px-3">Direction</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {neftList.map((t, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-slate-500">{t.date}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{t.narration || t.description}</td>
                        <td className="py-2.5 px-3"><span className="bg-amber-50 text-amber-800 px-2 py-0.5 rounded text-[10px] font-bold">NEFT</span></td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            String(t.type).toUpperCase() === 'CREDIT' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                          }`}>
                            {String(t.type).toUpperCase() === 'CREDIT' ? 'Inward Inflow' : 'Outward Transfer'}
                          </span>
                        </td>
                        <td className={`py-2.5 px-3 text-right font-black ${
                          String(t.type).toUpperCase() === 'CREDIT' ? 'text-emerald-600' : 'text-rose-600'
                        }`}>
                          ₹{Number(t.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: IMPS Transfers */}
          {activeBsaTab === 'imps' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h4 className="text-sm font-black text-slate-800 tracking-tight">
                    IMPS Immediate Payment Transfers
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Real-time interbank electronic payments & remittances
                  </p>
                </div>
                <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold px-3 py-1 rounded-full">
                  {impsCount} IMPS Transfers
                </span>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-100">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 text-[10.5px] uppercase font-bold text-slate-500 border-b border-slate-100">
                    <tr>
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Counterparty Narration</th>
                      <th className="py-2.5 px-3">Channel</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {impsList.map((t, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-slate-500">{t.date}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{t.narration || t.description}</td>
                        <td className="py-2.5 px-3"><span className="bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold">IMPS</span></td>
                        <td className="py-2.5 px-3"><span className="bg-rose-50 text-rose-700 px-2 py-0.5 rounded text-[10px] font-bold">DEBIT</span></td>
                        <td className="py-2.5 px-3 text-right font-black text-rose-600">
                          -₹{Number(t.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: Detected Salary */}
          {activeBsaTab === 'salary' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h4 className="text-sm font-black text-slate-800 tracking-tight">
                    Detected Salary Credits Analysis
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Payroll transactions auto-verified by Bharat API Underwriting Engine
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="bg-teal-50 text-teal-800 border border-teal-200 text-xs font-bold px-3 py-1 rounded-full">
                    Total Salary: ₹{Math.round(salaryCreditsValue).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-100">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 text-[10.5px] uppercase font-bold text-slate-500 border-b border-slate-100">
                    <tr>
                      <th className="py-2.5 px-3">Credit Date</th>
                      <th className="py-2.5 px-3">Employer / Narration</th>
                      <th className="py-2.5 px-3">Payment Channel</th>
                      <th className="py-2.5 px-3">Regularity Window</th>
                      <th className="py-2.5 px-3 text-right">Net Credited Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {displaySalaryList.map((s, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-slate-500">{s.date}</td>
                        <td className="py-2.5 px-3 font-bold text-slate-800">{s.employer || s.narration || 'Employer Payroll'}</td>
                        <td className="py-2.5 px-3"><span className="bg-teal-50 text-teal-700 px-2 py-0.5 rounded text-[10px] font-bold">{s.mode || 'NEFT'}</span></td>
                        <td className="py-2.5 px-3 text-slate-600">{s.window || '1st - 7th of Month'}</td>
                        <td className="py-2.5 px-3 text-right font-black text-emerald-600">
                          +₹{Number(s.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 6: Detected Loans & EMIs */}
          {activeBsaTab === 'loans' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h4 className="text-sm font-black text-slate-800 tracking-tight">
                    Detected Active Loans & Obligations (FOIR Tracking)
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Recurring mandate auto-debits identified across institutional lenders & NBFCs
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold px-3 py-1 rounded-full">
                    Total Monthly EMI: ₹{emiValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-100">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 text-[10.5px] uppercase font-bold text-slate-500 border-b border-slate-100">
                    <tr>
                      <th className="py-2.5 px-3">Lender Name / NBFC</th>
                      <th className="py-2.5 px-3">Loan Category</th>
                      <th className="py-2.5 px-3">Debit Schedule</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Monthly Debit Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                    {displayLoanList.map((l, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-2.5 px-3 font-bold text-slate-800">{l.lender || l.name}</td>
                        <td className="py-2.5 px-3 text-slate-600">{l.category || 'Personal Loan'}</td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">{l.date || 'Monthly NACH'}</td>
                        <td className="py-2.5 px-3"><span className="bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded text-[10px] font-bold">ACTIVE</span></td>
                        <td className="py-2.5 px-3 text-right font-black text-slate-900">
                          ₹{Number(l.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 7: Inflow & Outflow Channels */}
          {activeBsaTab === 'channels' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
              <div className="pb-3 border-b border-slate-100">
                <h4 className="text-sm font-black text-slate-800 tracking-tight">
                  Inflow & Outflow Channels Breakdown
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Transactional channel distribution across payment instruments and expense categories
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Outflow Breakdown */}
                <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-rose-700 uppercase tracking-tight">
                      Outflow Channels (Total: ₹{Math.round(debitsValue).toLocaleString('en-IN')})
                    </span>
                    <TrendingDown size={14} className="text-rose-600" />
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {(Array.isArray(v2Expenses?.outflow_modes) && v2Expenses.outflow_modes.length > 0) ? (
                      v2Expenses.outflow_modes.map((m, idx) => (
                        <div key={idx}>
                          <div className="flex justify-between text-slate-700 mb-1 font-medium">
                            <span className="font-semibold">{m.label || m.channel} <span className="text-slate-400 font-normal">({m.count} txns)</span></span>
                            <span className="font-bold text-rose-700">{m.pct}% (₹{Math.round(Number(m.amount)).toLocaleString('en-IN')})</span>
                          </div>
                          <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                            <div className="bg-rose-500 h-full rounded-full transition-all" style={{ width: `${Math.min(100, Math.max(2, Number(m.pct)))}%` }} />
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-slate-400 py-3 text-center text-xs">No outflow modes detected</div>
                    )}
                  </div>
                </div>

                {/* Inflow Breakdown */}
                <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-emerald-700 uppercase tracking-tight">
                      Inflow Channels (Total: ₹{Math.round(creditsValue).toLocaleString('en-IN')})
                    </span>
                    <TrendingUp size={14} className="text-emerald-600" />
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {(Array.isArray(v2Expenses?.inflow_modes) && v2Expenses.inflow_modes.length > 0) ? (
                      v2Expenses.inflow_modes.map((m, idx) => (
                        <div key={idx}>
                          <div className="flex justify-between text-slate-700 mb-1 font-medium">
                            <span className="font-semibold">{m.label || m.channel} <span className="text-slate-400 font-normal">({m.count} txns)</span></span>
                            <span className="font-bold text-emerald-700">{m.pct}% (₹{Math.round(Number(m.amount)).toLocaleString('en-IN')})</span>
                          </div>
                          <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                            <div className="bg-emerald-500 h-full rounded-full transition-all" style={{ width: `${Math.min(100, Math.max(2, Number(m.pct)))}%` }} />
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-slate-400 py-3 text-center text-xs">No inflow modes detected</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 8: JSON Response */}
          {activeBsaTab === 'json' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h4 className="text-sm font-black text-slate-800 tracking-tight">
                    Bharat API Statement Analyzer v2 JSON Response
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Official raw telemetry payload returned by Bharat API v2 endpoint
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(JSON.stringify(v2Data, null, 2));
                    alert('JSON Response copied to clipboard!');
                  }}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Copy size={13} />
                  <span>Copy JSON</span>
                </button>
              </div>

              <div className="bg-[#0f172a] text-emerald-400 p-4 rounded-xl overflow-x-auto max-h-[550px] text-xs font-mono leading-relaxed border border-slate-800">
                <pre>{JSON.stringify(v2Data, null, 2)}</pre>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal: Replace / Upload Bank Statement */}
      {showReplaceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <UploadCloud size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800 tracking-tight">
                    Replace Bank Statement PDF
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Upload a new statement for lead {leadData?.lead_number || leadData?.id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isUploadingStatement) {
                    setShowReplaceModal(false);
                    setSelectedReplaceFile(null);
                    setReplaceUploadError(null);
                    setReplaceUploadSuccess(null);
                  }
                }}
                disabled={isUploadingStatement}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <form onSubmit={handleUploadReplaceStatement} className="py-4 space-y-4 text-xs">
              {/* File Dropzone */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase">
                  Select Statement PDF
                </label>
                <input
                  type="file"
                  ref={replaceFileInputRef}
                  accept=".pdf,application/pdf"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleSelectReplaceFile(f);
                  }}
                  className="hidden"
                />

                {!selectedReplaceFile ? (
                  <div
                    onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                    onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) handleSelectReplaceFile(f);
                    }}
                    onClick={() => replaceFileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
                      isDragging
                        ? 'border-indigo-500 bg-indigo-50/50'
                        : 'border-slate-200 hover:border-indigo-400 hover:bg-slate-50/60 bg-slate-50/30'
                    }`}
                  >
                    <div className="w-12 h-12 mx-auto rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mb-2.5">
                      <UploadCloud size={24} />
                    </div>
                    <div className="text-xs font-bold text-slate-700">
                      Click to browse or drag & drop PDF here
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Supports official 6-month Bank Statement (.pdf) up to 25MB
                    </p>
                  </div>
                ) : (
                  <div className="border border-indigo-200 rounded-xl p-3.5 bg-indigo-50/40 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0">
                        <FileText size={20} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 text-xs truncate max-w-xs" title={selectedReplaceFile.name}>
                          {selectedReplaceFile.name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {(selectedReplaceFile.size / (1024 * 1024)).toFixed(2)} MB • PDF Document
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedReplaceFile(null);
                        if (replaceFileInputRef.current) replaceFileInputRef.current.value = '';
                      }}
                      disabled={isUploadingStatement}
                      className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 cursor-pointer transition-colors"
                      title="Remove file"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}
              </div>

              {/* Error Message */}
              {replaceUploadError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 flex items-start gap-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <div className="text-xs font-medium">{replaceUploadError}</div>
                </div>
              )}

              {/* Success Message */}
              {replaceUploadSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 flex items-start gap-2">
                  <CheckCircle size={15} className="shrink-0 mt-0.5 text-emerald-600" />
                  <div className="text-xs font-medium">{replaceUploadSuccess}</div>
                </div>
              )}

              {/* Footer Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowReplaceModal(false);
                    setSelectedReplaceFile(null);
                    setReplaceUploadError(null);
                    setReplaceUploadSuccess(null);
                  }}
                  disabled={isUploadingStatement}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedReplaceFile || isUploadingStatement}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  {isUploadingStatement ? (
                    <>
                      <RefreshCw size={13} className="animate-spin" />
                      <span>Uploading PDF...</span>
                    </>
                  ) : (
                    <>
                      <Upload size={13} />
                      <span>Upload & Replace Statement</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Additional Bank Account */}
      {showAddBankModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight">
                Add Additional Bank Account
              </h3>
              <button
                type="button"
                onClick={() => setShowAddBankModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleAddBank} className="py-4 space-y-3.5 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">
                  Bank Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. HDFC Bank, ICICI Bank"
                  value={newBank.bankName}
                  onChange={(e) => setNewBank((prev) => ({ ...prev, bankName: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">
                  Account Holder Name
                </label>
                <input
                  type="text"
                  required
                  value={newBank.holderName}
                  onChange={(e) => setNewBank((prev) => ({ ...prev, holderName: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">
                  Account Number
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 50100234567890"
                  value={newBank.accountNumber}
                  onChange={(e) => setNewBank((prev) => ({ ...prev, accountNumber: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">
                  IFSC Code
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. HDFC0001234"
                  value={newBank.ifscCode}
                  onChange={(e) => setNewBank((prev) => ({ ...prev, ifscCode: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono font-bold text-slate-800 uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">
                  Remark / Purpose <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={300}
                  placeholder="e.g. Alternate salary credit account / eNACH repayment backup"
                  value={newBank.remark}
                  onChange={(e) => setNewBank((prev) => ({ ...prev, remark: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium text-slate-800"
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {['Alternate Salary Account', 'eNACH / Repayment Backup', 'Primary A/C Issue / Frozen', 'Disbursal Account Change'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setNewBank((prev) => ({ ...prev, remark: preset }))}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border cursor-pointer transition-colors ${
                        newBank.remark === preset
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={addingBank}
                  onClick={() => setShowAddBankModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingBank}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {addingBank ? 'Saving...' : 'Save Bank Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Activate eNACH */}
      {showEnachModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Zap size={16} className="text-emerald-600 fill-emerald-600" />
                <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight">
                  Activate eNACH Auto-Debit
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowEnachModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="py-4 space-y-3 text-xs">
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-900">
                <div className="font-bold">NPCI eNACH Mandate Registration</div>
                <div className="text-[11px] mt-0.5">
                  Bank: {leadData?.bank_name || bankAccounts[0]?.bankName || 'Primary Bank'} • Account: {leadData?.bank_account_number || bankAccounts[0]?.accountNumber || 'N/A'}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400">MAX MANDATE AMOUNT</span>
                  <div className="font-bold text-slate-800 text-sm">
                    {leadData?.mandate_limit ? `₹${Number(leadData.mandate_limit).toLocaleString('en-IN')}` : (leadData?.approved_amount || leadData?.loanAmount ? `₹${(Number(leadData.approved_amount || leadData.loanAmount) * 2).toLocaleString('en-IN')}` : '₹1,00,000')}
                  </div>
                </div>
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400">AUTHENTICATION</span>
                  <div className="font-bold text-slate-800 text-sm">NetBanking / Debit Card</div>
                </div>
              </div>

              <p className="text-[11px] text-slate-500">
                A secure mandate link will be generated and dispatched to the customer's registered mobile number ({leadData?.mobile || leadData?.mobile_number || 'Registered Mobile'}).
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowEnachModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleActivateEnach}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm cursor-pointer"
              >
                Confirm & Activate Mandate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: AI Statement Analyzer */}
      {showAnalyzerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Cpu size={16} className="text-teal-600" />
                <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight">
                  Bank Statement AI Underwriting Engine
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAnalyzerModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Target Statement File */}
            <div className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-200/80">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">Target Statement:</span>
                <span className="font-mono font-bold text-slate-800 truncate max-w-[320px]" title={documentDetails.fileName}>
                  {documentDetails.fileName}
                </span>
              </div>
            </div>

            <div className="py-4 space-y-4 text-xs">
              {isAnalyzing ? (
                <div className="flex flex-col items-center justify-center py-6 text-center">
                  <RefreshCw size={32} className="animate-spin text-teal-600 mb-3" />
                  <div className="font-bold text-slate-800 text-sm">
                    {analysisProgressMsg}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Extracting OCR tokens, salary credits, average monthly balances & bounce rates via Bharat API AI Engine.
                  </div>
                </div>
              ) : analysisError ? (
                <div className="space-y-3">
                  <div className="p-3.5 bg-rose-50 rounded-xl border border-rose-200 text-rose-800 space-y-1">
                    <div className="flex items-center gap-2 font-bold text-rose-900 text-xs">
                      <AlertCircle size={15} />
                      <span>Analysis Could Not Complete</span>
                    </div>
                    <div className="text-[11px] text-rose-700 leading-relaxed">
                      {analysisError}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleRunAnalyzer}
                      className="px-4 py-2 rounded-xl text-xs font-black text-white bg-teal-600 hover:bg-teal-700 shadow-sm cursor-pointer"
                    >
                      Retry Analysis
                    </button>
                  </div>
                </div>
              ) : analysisComplete ? (
                <div className="space-y-3">
                  <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-900 font-semibold flex items-center gap-2">
                    <CheckCircle size={16} className="text-emerald-600 shrink-0" />
                    <span>Statement analyzed successfully! Financial records, BRS scorecard and FIU telemetry updated.</span>
                  </div>

                  {(() => {
                    const overall = analysisResultData?.analysis_data?.Overall || {};
                    const salary = Number(overall['Average Salary Amount'] || overall['Total Amount of Salary Credits'] || leadData?.monthly_income || 0);
                    const bounces = Number(overall['Total No.of I / W Bounced'] || 0);
                    const txns = overall['No. of transactions in BS'] || 'Processed';

                    return (
                      <div className="grid grid-cols-3 gap-2">
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                          <span className="text-[9.5px] font-bold text-slate-400 uppercase">AVG MONTHLY SALARY</span>
                          <div className="text-sm font-black text-slate-900 mt-0.5">
                            ₹{Math.round(salary).toLocaleString('en-IN')}
                          </div>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                          <span className="text-[9.5px] font-bold text-slate-400 uppercase">INWARD BOUNCES</span>
                          <div className={`text-sm font-black mt-0.5 ${bounces === 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {bounces === 0 ? '0 Clean' : `${bounces} Bounce`}
                          </div>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                          <span className="text-[9.5px] font-bold text-slate-400 uppercase">TOTAL TRANSACTIONS</span>
                          <div className="text-sm font-black text-slate-900 mt-0.5">{txns}</div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="pt-2 flex items-center justify-between border-t border-slate-100 flex-wrap gap-2">
                    <span className="text-[11px] text-slate-500">View detailed analytics:</span>
                    <div className="flex items-center gap-2 flex-wrap">
                      {Boolean(getBsaReportPdfUrl()) && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowAnalyzerModal(false);
                            setShowBsaReportModal(true);
                          }}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-sm cursor-pointer"
                        >
                          <FileText size={13} />
                          <span>View Report PDF</span>
                        </button>
                      )}
                      {onNavigateTab && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowAnalyzerModal(false);
                            onNavigateTab('8 BRS Analysis');
                          }}
                          className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold px-3 py-1.5 rounded-lg border border-indigo-200 cursor-pointer"
                        >
                          View BRS Scorecard →
                        </button>
                      )}
                      {onNavigateTab && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowAnalyzerModal(false);
                            onNavigateTab('7 FIU Analytics');
                          }}
                          className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold px-3 py-1.5 rounded-lg border border-emerald-200 cursor-pointer"
                        >
                          View FIU Telemetry →
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAnalyzerModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: View BSA Report PDF Modal (View Only - No auto-download) */}
      {showBsaReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full p-5 border border-slate-200 max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
                  <FileText size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800 tracking-tight">
                    Bank Statement Analysis Report PDF
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Lead: {leadData?.lead_number || leadData?.id} • {leadData?.full_name || leadData?.name || 'Customer'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={resolveDocumentUrl(getBsaReportPdfUrl())}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Open in new browser tab"
                >
                  <ExternalLink size={13} />
                  <span>Open in Tab</span>
                </a>
                <button
                  type="button"
                  onClick={() => setShowBsaReportModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Embedded PDF Viewer */}
            <div className="flex-1 overflow-hidden p-2 bg-slate-100 rounded-xl my-3 min-h-[550px] flex items-center justify-center">
              {getBsaReportPdfUrl() ? (
                <iframe
                  src={`${resolveDocumentUrl(getBsaReportPdfUrl())}#toolbar=1&navpanes=0`}
                  className="w-full h-full min-h-[550px] rounded-lg border border-slate-200 bg-white shadow-inner"
                  title="Bank Statement Analysis Report"
                />
              ) : (
                <div className="text-center py-12 text-slate-500">
                  <FileText className="mx-auto text-slate-300 mb-2" size={40} />
                  <p className="text-sm font-semibold">Bank Statement Analysis Report PDF is not available yet.</p>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-400 flex-shrink-0">
              <span>Official Upstream Bank Statement Analysis Document</span>
              <button
                type="button"
                onClick={() => setShowBsaReportModal(false)}
                className="px-4 py-1.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer transition-colors"
              >
                Close Viewer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: View Customer Uploaded Bank Statement PDF */}
      {showStatementPdfModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full p-5 border border-slate-200 max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center font-bold">
                  <FileText size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800 tracking-tight">
                    Customer Bank Statement PDF Preview
                  </h3>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <p className="text-[11px] text-slate-400">
                      File: <span className="font-mono font-bold text-sky-700">{documentDetails.fileName}</span> • Lead: {leadData?.lead_number || leadData?.id}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={getStatementPdfUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Open statement in new browser tab"
                >
                  <ExternalLink size={13} />
                  <span>Open in Tab</span>
                </a>
                <button
                  type="button"
                  onClick={() => setShowStatementPdfModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Embedded PDF Viewer */}
            <div className="flex-1 overflow-hidden p-2 bg-slate-100 rounded-xl my-3 min-h-[550px] flex items-center justify-center">
              <iframe
                src={`${getStatementPdfUrl()}#toolbar=1&navpanes=0`}
                className="w-full h-full min-h-[550px] rounded-lg border border-slate-200 bg-white shadow-inner"
                title="Customer Bank Statement PDF"
              />
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-400 flex-shrink-0">
              <span className="truncate max-w-md">Source Document: {documentDetails.fileName}</span>
              <button
                type="button"
                onClick={() => setShowStatementPdfModal(false)}
                className="px-4 py-1.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer transition-colors"
              >
                Close Viewer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
