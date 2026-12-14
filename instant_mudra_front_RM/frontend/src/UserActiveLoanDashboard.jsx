import React, { useState, useEffect } from 'react';
import {
  Banknote,
  Calendar,
  CreditCard,
  CheckCircle2,
  AlertCircle,
  Copy,
  Download,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  ArrowUpRight,
  TrendingUp,
  Clock,
  QrCode,
  Smartphone,
  Landmark,
  FileText,
  HelpCircle,
  PhoneCall,
  MessageCircle,
  ChevronRight,
  RefreshCw,
  Zap,
  Percent,
  Check,
  Lock,
  ArrowRight,
  Eye,
  FileCheck,
  Receipt,
  UserCheck,
  Bell,
  X,
  Send,
  CheckCheck,
  Shield,
  Award,
  ChevronDown,
  Info,
  Sliders,
  Printer,
  ChevronUp,
  Share2
} from 'lucide-react';
import BankLogo from './BankLogo';
import ReloanFlowModal from './components/ReloanFlowModal';

export default function UserActiveLoanDashboard({ 
  data, 
  onRefresh, 
  onViewApplicationTracker 
}) {
  const [activeTab, setActiveTab] = useState('overview'); // overview, repayments, documents, credit, bank, support
  const [showReloanModal, setShowReloanModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentAmountType, setPaymentAmountType] = useState('full'); // full, custom
  const [customPayAmount, setCustomPayAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('upi'); // upi, qr, netbanking, card
  const [selectedUpiApp, setSelectedUpiApp] = useState('gpay');
  const [upiIdInput, setUpiIdInput] = useState('');
  const [selectedBank, setSelectedBank] = useState('hdfc');
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [paymentSuccessData, setPaymentSuccessData] = useState(null);
  const [gatewayKeyId, setGatewayKeyId] = useState('rzp_live_Tstgvc7J9mCLSZ');
  const [copiedAcc, setCopiedAcc] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedUmrn, setCopiedUmrn] = useState(false);
  const [copiedReloanId, setCopiedReloanId] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [showSanctionModal, setShowSanctionModal] = useState(false);
  const [sanctionAgreed, setSanctionAgreed] = useState(false);
  const [sanctionAcceptedSuccess, setSanctionAcceptedSuccess] = useState(false);
  const [supportTicket, setSupportTicket] = useState({ category: 'Repayment', message: '', submitted: false });
  const [showNotificationDrawer, setShowNotificationDrawer] = useState(false);
  const [receiptModal, setReceiptModal] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  
  // Interactive Foreclosure Slider state
  const [foreclosureDays, setForeclosureDays] = useState(0); // 0 = today, up to daysRemaining

  const customer = data?.customer || {};
  const app = data?.application || {};
  const loan = data?.loan || {};
  const repaymentSchedule = data?.repaymentSchedule || [];
  const rawPayments = Array.isArray(data?.payments) ? data.payments : [];
  const bankDetails = data?.bankDetails || {};
  const creditReport = data?.creditReport || {};
  const rawDocs = Array.isArray(data?.documents) ? data.documents : (Array.isArray(data?.customer_documents) ? data.customer_documents : []);

  // 1-Hour Waiver Extraction & Dynamic Realtime Countdown Timer
  const rawWaiverData = data?.waiver || data?.activeWaiver || loan?.waiver_info || null;
  const rawWaiverAmount = Number(
    rawWaiverData?.amount || 
    rawWaiverData?.waiver_amount || 
    rawWaiverData?.original_waiver_amount ||
    loan?.waiver_amount || 
    loan?.discount_amount || 
    app?.waiver_amount || 
    0
  );
  const rawWaiverExpiresAt = (
    rawWaiverData?.expires_at || 
    rawWaiverData?.waiver_expires_at || 
    loan?.waiver_expires_at || 
    app?.waiver_expires_at || 
    null
  );
  const rawWaiverUpdatedAt = (
    loan?.updated_at || 
    app?.updated_at || 
    null
  );

  const [waiverSecondsLeft, setWaiverSecondsLeft] = useState(() => {
    if (rawWaiverAmount <= 0) return 0;
    if (typeof rawWaiverData?.remaining_seconds === 'number' && rawWaiverData.remaining_seconds > 0) {
      return rawWaiverData.remaining_seconds;
    }
    const expiryTime = rawWaiverExpiresAt 
      ? new Date(rawWaiverExpiresAt).getTime() 
      : (rawWaiverUpdatedAt ? new Date(rawWaiverUpdatedAt).getTime() + 60 * 60 * 1000 : Date.now() + 60 * 60 * 1000);
    return Math.max(0, Math.floor((expiryTime - Date.now()) / 1000));
  });

  useEffect(() => {
    if (rawWaiverAmount <= 0) {
      setWaiverSecondsLeft(0);
      return;
    }
    const calculateRemaining = () => {
      if (rawWaiverExpiresAt) {
        const exp = new Date(rawWaiverExpiresAt).getTime();
        if (!isNaN(exp)) {
          return Math.max(0, Math.floor((exp - Date.now()) / 1000));
        }
      }
      if (typeof rawWaiverData?.remaining_seconds === 'number' && rawWaiverData.remaining_seconds > 0) {
        return rawWaiverData.remaining_seconds;
      }
      const expiryTime = rawWaiverUpdatedAt ? new Date(rawWaiverUpdatedAt).getTime() + 60 * 60 * 1000 : Date.now() + 60 * 60 * 1000;
      return Math.max(0, Math.floor((expiryTime - Date.now()) / 1000));
    };

    setWaiverSecondsLeft(calculateRemaining());

    const timer = setInterval(() => {
      setWaiverSecondsLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [rawWaiverAmount, rawWaiverExpiresAt, rawWaiverUpdatedAt, rawWaiverData?.remaining_seconds]);

  const formatWaiverTimer = (totalSeconds) => {
    if (totalSeconds <= 0) return '00m 00s';
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (hours > 0) {
      return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
    }
    return `${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
  };

  // Deduplicate documents, prioritize binary PDF/Images over JSON, and ensure PAN e-KYC is present
  const documents = React.useMemo(() => {
    const seenCategories = new Set();
    const cleanList = [];

    for (const d of rawDocs) {
      const fn = String(d.fileName || d.name || '').toLowerCase();
      const dt = String(d.docType || d.type || '').toLowerCase();

      // Only allow 1 selfie (the latest one)
      if (dt.includes('selfie') || fn.includes('selfie')) {
        if (seenCategories.has('selfie')) continue;
        seenCategories.add('selfie');
      }

      // If Aadhaar is a .json file and a real PDF/image Aadhaar exists, skip raw json
      if ((dt.includes('aadhaar') || fn.includes('aadhaar')) && fn.endsWith('.json')) {
        const hasRealAadhaar = rawDocs.some(x => {
          const xfn = String(x.fileName || x.name || '').toLowerCase();
          return xfn.includes('aadhaar') && (xfn.endsWith('.pdf') || xfn.endsWith('.jpg') || xfn.endsWith('.png') || xfn.endsWith('.webp'));
        });
        if (hasRealAadhaar) continue;
      }

      cleanList.push(d);
    }

    // If customer has PAN in record but no PAN doc in list, ensure PAN Card is available
    const userPan = customer?.pan_number || app?.pan_number;
    const hasPanDoc = cleanList.some(d => String(d.docType || d.type || d.fileName || '').toLowerCase().includes('pan'));
    if (!hasPanDoc && userPan) {
      cleanList.push({
        id: 'pan-ekyc',
        docId: 'CD-PAN-EKYC',
        docType: 'PAN Card',
        type: 'PAN Card',
        name: `PAN_${userPan}.json`,
        fileName: `PAN_${userPan}.json`,
        filePath: `/customer_documents/PAN_${customer?.id || '6'}.json`,
        status: 'VERIFIED',
        panelVerificationStatus: 'VERIFIED',
        uploadedOn: 'e-KYC Verified',
        isEkyc: true
      });
    }

    return cleanList;
  }, [rawDocs, customer, app]);

  const getDocIcon = (docType) => {
    const t = String(docType || '').toLowerCase();
    if (t.includes('pan')) return Award;
    if (t.includes('aadhaar')) return ShieldCheck;
    if (t.includes('bank') || t.includes('statement')) return Landmark;
    if (t.includes('salary') || t.includes('income') || t.includes('slip')) return Banknote;
    if (t.includes('selfie') || t.includes('photo')) return UserCheck;
    if (t.includes('cheque')) return CreditCard;
    if (t.includes('agreement') || t.includes('contract')) return FileCheck;
    if (t.includes('sanction')) return Award;
    return FileText;
  };

  const getDocCategory = (docType) => {
    const t = String(docType || '').toLowerCase();
    if (t.includes('pan') || t.includes('aadhaar') || t.includes('selfie')) return 'KYC Identity';
    if (t.includes('bank') || t.includes('statement') || t.includes('cheque')) return 'Banking';
    if (t.includes('salary') || t.includes('income') || t.includes('slip')) return 'Income Proof';
    if (t.includes('agreement') || t.includes('sanction')) return 'NBFC Legal';
    return 'Document';
  };

  const resolveDocUrl = (doc) => {
    if (!doc) return '#';
    if (doc.url && typeof doc.url === 'string' && doc.url.startsWith('http')) return doc.url;
    if (doc.filePath && typeof doc.filePath === 'string' && doc.filePath.startsWith('http')) return doc.filePath;
    if (doc.previewUrl && typeof doc.previewUrl === 'string' && doc.previewUrl.startsWith('http')) return doc.previewUrl;
    if (doc.downloadUrl && typeof doc.downloadUrl === 'string' && doc.downloadUrl.startsWith('http')) return doc.downloadUrl;
    const p = doc.filePath || doc.url || doc.path || (doc.fileName ? `/customer_documents/${doc.fileName}` : '');
    if (!p) return '#';
    if (p.startsWith('http')) return p;
    return p.startsWith('/') ? p : `/${p}`;
  };

  const isImageDoc = (fileName, mimeType) => {
    const fn = String(fileName || '').toLowerCase();
    const mt = String(mimeType || '').toLowerCase();
    return fn.endsWith('.jpg') || fn.endsWith('.jpeg') || fn.endsWith('.png') || fn.endsWith('.webp') || mt.startsWith('image/');
  };

  const isPdfDoc = (fileName, mimeType) => {
    const fn = String(fileName || '').toLowerCase();
    const mt = String(mimeType || '').toLowerCase();
    return fn.endsWith('.pdf') || mt.includes('pdf');
  };

  // Financial figures (100% Dynamic based on elapsed days)
  const principalAmount = Number(loan.principal_amount || app.approved_amount || app.loan_amount || app.requested_amount || 50000);
  const tenureDays = Number(loan.tenure_days || app.tenure_days || app.approved_tenure_days || 30);
  
  // Rate calculation (handles 0.01, 1.0, 365, etc.)
  const rawDailyRoi = Number(loan.daily_roi || loan.interest_rate || app.daily_roi || 0.01);
  const dailyRate = rawDailyRoi > 0.05 
    ? (rawDailyRoi >= 10 ? (rawDailyRoi / 365) / 100 : rawDailyRoi / 100) 
    : (rawDailyRoi || 0.01);
  const dailyRoiPercent = Number((dailyRate * 100).toFixed(2));
  const dailyRoiDisplay = `${dailyRoiPercent.toString().replace(/\.00$/, '')}% / day`;

  // Full 30-Day Term Totals (for maturity date reference)
  const calculatedTotalTermInterest = Math.round(principalAmount * dailyRate * tenureDays * 100) / 100;
  const totalMaturityPayable = Number(loan.total_payable || (principalAmount + calculatedTotalTermInterest));
  const totalPayable = totalMaturityPayable;
  const totalTermInterestAmount = Number(loan.interest_amount || calculatedTotalTermInterest);
  const interestAmount = totalTermInterestAmount;
  
  // Dynamic Applicant, Loan & Bank variables (Strictly no fake fallbacks)
  const applicantName = customer.name || `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || app.name || 'Valued Customer';
  const customerIdDisplay = customer.id || app.customer_id || app.user_id || '—';
  const applicantMobile = customer.mobile || customer.mobile_number || customer.phone || app.mobile || '—';

  const rawBankAcc = bankDetails.account_number || customer.account_number || app.account_number || '';
  const bankAccountLast4 = rawBankAcc ? String(rawBankAcc).slice(-4) : '••••';
  const bankAccountMasked = rawBankAcc ? `•••• •••• ${bankAccountLast4}` : '•••• ••••';
  const bankNameDisplay = bankDetails.bank_name || customer.bank_name || app.bank_name || 'Linked Bank Account';
  const bankIfscDisplay = bankDetails.ifsc_code || customer.ifsc_code || app.ifsc_code || '—';
  const bankHolderDisplay = bankDetails.account_holder_name || customer.account_holder_name || customer.name || applicantName;

  const loanAccountNo = loan.loan_account_number || loan.loan_id || app.loan_id || null;
  const umrnNumber = (app.id || loan.id) ? `UMRN-FL${String(app.id || loan.id).padStart(8, '0')}` : 'UMRN-FL00000000';
  
  const isBankVerified = Boolean(
    loan.status === 'ACTIVE' || 
    loan.disbursement_date || 
    customer.bank_verification_status === 'VERIFIED' || 
    customer.bank_verified === 1 ||
    customer.bank_verified === true ||
    bankDetails.status === 'VERIFIED' || 
    bankDetails.is_verified || 
    app.bank_verified === 1 ||
    app.bank_verified === true ||
    app.bank_verification_status === 'VERIFIED' ||
    app.current_status === 'DISBURSED' ||
    app.current_status === 'APPROVED'
  );
  
  // Paid & Outstanding
  const totalPaid = (
    rawPayments.length > 0 
      ? rawPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
      : (data?.closedLoan ? Number(data.closedLoan.amount_paid || data.closedLoan.total_payable || data.closedLoan.principal_amount || 0) : 0)
  );

  // Helper to parse dates strictly into local midnight dates
  const parseLocalDate = (dateInput) => {
    if (!dateInput) {
      const now = new Date();
      return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }
    if (dateInput instanceof Date) {
      return new Date(dateInput.getFullYear(), dateInput.getMonth(), dateInput.getDate());
    }
    const str = String(dateInput).trim();
    const match = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (match) {
      const year = parseInt(match[1], 10);
      const month = parseInt(match[2], 10) - 1;
      const day = parseInt(match[3], 10);
      return new Date(year, month, day);
    }
    const d = new Date(str);
    return isNaN(d.getTime()) 
      ? new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) 
      : new Date(d.getFullYear(), d.getMonth(), d.getDate());
  };

  // Dates (100% Dynamic)
  const disbursalDateRaw = loan.disbursement_date || app.disbursed_at || loan.created_at || app.created_at || new Date().toISOString();
  const disbursalDateOnly = parseLocalDate(disbursalDateRaw);
  const disbursalDateStr = disbursalDateOnly.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        
  const dueDateOnly = loan.maturity_date 
    ? parseLocalDate(loan.maturity_date) 
    : new Date(disbursalDateOnly.getTime() + tenureDays * 24 * 60 * 60 * 1000);
  const dueDateStr = dueDateOnly.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  
  const today = new Date();
  const todayDateOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  
  const rawDiffDays = Math.floor((todayDateOnly.getTime() - disbursalDateOnly.getTime()) / (1000 * 60 * 60 * 24));
  
  const isOverdue = todayDateOnly.getTime() > dueDateOnly.getTime() && (principalAmount + calculatedTotalTermInterest - totalPaid) > 0;
  const overdueDays = isOverdue ? Math.max(1, Math.floor((todayDateOnly.getTime() - dueDateOnly.getTime()) / (1000 * 60 * 60 * 24))) : 0;
  const penalFee = overdueDays > 0 ? Math.round(principalAmount * 0.02 * overdueDays) : 0;

  // Elapsed days for standard 1% ROI (0 on disbursal day, capped at tenureDays if overdue)
  const elapsedDays = isOverdue ? tenureDays : Math.max(0, Math.min(tenureDays, rawDiffDays));
  
  // Daily interest in rupees (1% per day standard ROI) & Accrued Interest till today
  const dailyInterestRupees = Math.round((principalAmount * dailyRate) * 100) / 100;
  const accruedInterestTillToday = Math.round((dailyInterestRupees * elapsedDays) * 100) / 100;

  const diffTime = dueDateOnly.getTime() - todayDateOnly.getTime();
  const daysRemaining = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));

  // Dynamic Outstanding Amount (Standard without waiver discount)
  const originalOutstandingAmount = isOverdue
    ? Math.max(0, Math.round((principalAmount + calculatedTotalTermInterest + penalFee - totalPaid) * 100) / 100)
    : Math.max(0, Math.round((principalAmount + accruedInterestTillToday - totalPaid) * 100) / 100);

  // Active 1-Hour Waiver Status & Discounted Final Payable Amount
  const isWaiverActive = rawWaiverAmount > 0 && (
    waiverSecondsLeft > 0 || 
    rawWaiverData?.is_active === true || 
    loan?.is_waiver_active === true ||
    (!rawWaiverExpiresAt && rawWaiverAmount > 0)
  );
  const activeWaiverAmount = isWaiverActive ? rawWaiverAmount : 0;
  const isWaiverExpired = rawWaiverAmount > 0 && !isWaiverActive;

  // Final Net Amount user must pay (waiver subtracted if active)
  const finalPayableNow = isWaiverActive
    ? Math.max(0, Math.round((originalOutstandingAmount - activeWaiverAmount) * 100) / 100)
    : originalOutstandingAmount;

  const outstandingAmount = finalPayableNow;

  // Previous settled loan principal or current principal base
  const previousSettledPrincipal = Number(
    data?.closedLoan?.principal_amount ||
    data?.closedLoan?.approved_amount ||
    data?.closedLoan?.principal ||
    loan.principal_amount ||
    loan.principal ||
    app.approved_amount ||
    app.loan_amount ||
    0
  );

  // Next pre-approved credit limit for borrower (Strictly 10% increase on previous settled principal)
  const preApprovedReloanLimit = Number(
    previousSettledPrincipal > 0
      ? Math.round(previousSettledPrincipal * 1.10)
      : (
        data?.closedLoan?.next_loan_limit ||
        loan.next_loan_limit ||
        app.next_loan_limit ||
        data?.preApprovedReloanLimit ||
        data?.nextLoanLimit ||
        (principalAmount > 0 ? Math.round(principalAmount * 1.10) : 10000)
      )
  );
  const nextLoanLimit = preApprovedReloanLimit;
  const limitIncreaseAmount = Math.max(0, nextLoanLimit - (previousSettledPrincipal || principalAmount));

  // Reloan detection & live application tracking
  const reloanApp = data?.reloanApplication || null;
  const isReloanCase = Boolean(
    app.is_reloan === 1 || 
    app.is_reloan === true || 
    app.is_reloan === '1' || 
    Boolean(app.reloan_cycle) || 
    Boolean(app.previous_loan_id) || 
    Boolean(app.current_reloan_id) || 
    Boolean(data?.isReloan) || 
    Boolean(data?.is_reloan) || 
    Boolean(reloanApp) ||
    Boolean(data?.closedLoan) ||
    Boolean(data?.isEligibleForReloan)
  );

  const reloanCycle = data?.reloanCycle || app.reloan_cycle || reloanApp?.reloan_cycle || (loan.reloan_cycle ? `R${(Number(String(loan.reloan_cycle).replace(/\D/g, '')) || 1) + 1}` : 'R1');

  const reloanRawStatus = String(reloanApp?.status || app.status || app.current_status || app.lead_status || data?.applicationStatus || '').toUpperCase();
  const hasPendingReloan = Boolean(
    isReloanCase && 
    reloanRawStatus && 
    !['DISBURSED', 'FUNDS_TRANSFERRED', 'CLOSED'].includes(reloanRawStatus.replace(/[\s_-]+/g, '_')) &&
    (Boolean(reloanApp) || Boolean(app.is_reloan) || Boolean(app.reloan_cycle) || Boolean(data?.isReloan) || ['SENT_TO_CREDIT', 'CREDIT_REVIEW_1', 'CREDIT_EVALUATION', 'SENT_TO_FCU', 'CAM_SAVED', 'PROCEED_TO_CAM', 'SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'APPROVED', 'SANCTIONED'].some(s => reloanRawStatus.includes(s)))
  );

  // Check if a truly active disbursed loan facility is ongoing
  const hasActiveDisbursedLoan = Boolean(
    loan &&
    loan.id &&
    (loan.status === 'ACTIVE' || app.status === 'DISBURSED' || app.current_status === 'DISBURSED') &&
    loan.status !== 'CLOSED' &&
    app.status !== 'CLOSED' &&
    !hasPendingReloan &&
    finalPayableNow > 0
  );

  // Closed loan detection
  const isLoanClosed = Boolean(
    !hasActiveDisbursedLoan && (
      loan.status === 'CLOSED' || 
      loan.loan_status === 'CLOSED' ||
      app.status === 'CLOSED' || 
      app.current_status === 'CLOSED' || 
      data?.closedLoan || 
      data?.isEligibleForReloan || 
      hasPendingReloan ||
      (totalPaid > 0 && finalPayableNow <= 0)
    )
  );

  // Closed loan details helper (Full A to Z lifecycle data)
  const closedLoan = data?.closedLoan || (isLoanClosed ? loan : null);
  const closedPrincipal = Number(closedLoan?.principal_amount || closedLoan?.approved_amount || closedLoan?.loan_amount || loan?.principal_amount || 0);
  const closedTenureDays = Number(closedLoan?.tenure_days || loan?.tenure_days || 30);
  const closedDailyRoi = Number(closedLoan?.daily_roi || closedLoan?.interest_rate || loan?.daily_roi || 1.0);
  const closedDailyRate = closedDailyRoi > 0.05 ? (closedDailyRoi >= 10 ? (closedDailyRoi / 365) / 100 : closedDailyRoi / 100) : (closedDailyRoi || 0.01);
  const closedRoiPercent = Number((closedDailyRate * 100).toFixed(2));
  const closedRoiDisplay = `${closedRoiPercent.toString().replace(/\.00$/, '')}% / day`;

  const closedDisbursedDateRaw = closedLoan?.disbursement_date || closedLoan?.disbursal_date || closedLoan?.bank_disbursed_on || closedLoan?.disbursed_on || null;
  const closedDisbursedDateOnly = parseLocalDate(closedDisbursedDateRaw);
  const closedDisbursedDate = closedDisbursedDateRaw ? closedDisbursedDateOnly.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

  const closedDueDateRaw = closedLoan?.maturity_date || closedLoan?.due_date || (closedDisbursedDateRaw ? new Date(closedDisbursedDateOnly.getTime() + closedTenureDays * 24 * 60 * 60 * 1000).toISOString() : null);
  const closedDueDateOnly = parseLocalDate(closedDueDateRaw);
  const closedDueDate = closedDueDateRaw ? closedDueDateOnly.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

  const closedPaymentDateRaw = closedLoan?.closed_at || closedLoan?.settled_at || closedLoan?.closure_date || closedLoan?.updated_at || rawPayments[0]?.payment_date || null;
  const closedPaymentDateOnly = parseLocalDate(closedPaymentDateRaw);
  const closedDate = closedPaymentDateRaw ? closedPaymentDateOnly.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

  const closedDaysElapsed = (closedDisbursedDateRaw && closedPaymentDateRaw)
    ? Math.max(0, Math.min(closedTenureDays, Math.floor((closedPaymentDateOnly.getTime() - closedDisbursedDateOnly.getTime()) / (1000 * 60 * 60 * 24))))
    : 0;

  const closedTotalTermInterest = Math.round(closedPrincipal * closedDailyRate * closedTenureDays * 100) / 100;
  const closedTotalScheduledPayable = closedPrincipal + closedTotalTermInterest;
  const closedAccruedInterestAtPayment = Math.round(closedPrincipal * closedDailyRate * closedDaysElapsed * 100) / 100;

  const closedOverdueDays = Number(closedLoan?.overdue_days || ((closedPaymentDateRaw && closedDueDateRaw && closedPaymentDateOnly.getTime() > closedDueDateOnly.getTime()) ? Math.floor((closedPaymentDateOnly.getTime() - closedDueDateOnly.getTime()) / (1000 * 60 * 60 * 24)) : 0));
  const closedPenalCharge = closedOverdueDays > 0 ? Math.round(closedPrincipal * 0.02 * closedOverdueDays) : 0;

  // Base current due on actual payment/settlement date (NOT 30-day/contractual maturity total)
  const closedCurrentDueAtPayment = (closedDaysElapsed === 0 || !closedPaymentDateRaw)
    ? closedPrincipal
    : (closedPaymentDateOnly <= closedDueDateOnly
        ? Math.max(0, closedPrincipal + closedAccruedInterestAtPayment)
        : Math.max(0, closedPrincipal + closedTotalTermInterest + closedPenalCharge));

  const rawWaiver = Number(closedLoan?.waiver_amount || closedLoan?.discount_amount || 0);
  const rawPaid = Number(closedLoan?.amount_paid || closedLoan?.total_paid || (rawPayments.length > 0 ? rawPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0) : 0));

  // Waiver deducted from CURRENT DUE at payment time
  const closedWaiverAmount = rawWaiver > 0 
    ? rawWaiver 
    : ((rawPaid > 0 && closedCurrentDueAtPayment > rawPaid) ? Math.max(0, closedCurrentDueAtPayment - rawPaid) : 0);

  const closedTotalPaid = (rawPaid > 0 && rawPaid <= closedCurrentDueAtPayment)
    ? rawPaid
    : (closedWaiverAmount > 0
        ? Math.max(0, Math.round((closedCurrentDueAtPayment - closedWaiverAmount) * 100) / 100)
        : (rawPaid > 0 ? rawPaid : closedCurrentDueAtPayment));

  const closedAccountNo = closedLoan?.loan_account_number || closedLoan?.loan_id || app.loan_id || (closedLoan?.id ? `FL-LN-${closedLoan.id}` : null);
  const closedUtr = rawPayments[0]?.transaction_reference || rawPayments[0]?.reference_id || rawPayments[0]?.razorpay_payment_id || (closedAccountNo ? `SETTLE-${closedAccountNo}` : 'FL-SETTLE-PAID');

  // Real or payment history for ledger
  const paymentsHistory = (rawPayments.length === 0 && closedLoan)
    ? [{
        id: closedLoan?.id || 1,
        loan_id: closedLoan?.id,
        lead_id: closedLoan?.lead_id || app?.id,
        amount: closedTotalPaid || closedPrincipal,
        payment_method: 'Online Gateway / UPI',
        transaction_reference: closedUtr,
        payment_date: closedPaymentDateRaw,
        status: 'SUCCESS'
      }]
    : rawPayments;

  const reloanReqAmount = Number(reloanApp?.requested_amount || app.reloan_amount || app.requested_amount || app.loan_amount || preApprovedReloanLimit || 0);
  const reloanAppAmount = reloanApp?.approved_amount ? Number(reloanApp.approved_amount) : (app.approved_amount ? Number(app.approved_amount) : null);
  const applicationRef = app.lead_number || app.application_no || reloanApp?.reloan_number || (app.id ? `APP-${app.id}` : (app.lead_id ? `APP-${app.lead_id}` : '—'));
  const reloanAppId = applicationRef;
  const reloanAppliedDate = reloanApp?.created_at || app.created_at ? new Date(reloanApp?.created_at || app.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Recent';

  // Reloan Stage Breakdown
  const getReloanStageDetails = (status) => {
    const s = String(status || '').toUpperCase().replace(/[\s_-]+/g, '_');
    if (['DISBURSED', 'FUNDS_TRANSFERRED', 'COMPLETED'].some(x => s.includes(x))) {
      return {
        stageIndex: 3,
        stepNumber: 4,
        title: 'Reloan Disbursed to Bank Account',
        department: 'Banking Operations (IMPS)',
        desc: 'Reloan amount has been directly credited to your verified bank account via instant IMPS.',
        progress: 100,
        badge: 'FUNDS DISBURSED',
        badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
      };
    }
    if (['APPROVED', 'OFFER_GENERATED', 'SANCTIONED', 'READY_FOR_DISBURSAL'].some(x => s.includes(x))) {
      return {
        stageIndex: 3,
        stepNumber: 4,
        title: 'Reloan Approved & Queued for Disbursal',
        department: 'Banking Disbursal Queue',
        desc: 'Loan agreement accepted. Your reloan has been approved and is queued for instant automated IMPS transfer.',
        progress: 90,
        badge: 'APPROVED',
        badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
      };
    }
    if (['SANCTION_SENT', 'SANCTION_ACCEPTED', 'AGREEMENT_SENT', 'AGREEMENT_ACCEPTED', 'SANCTION_LETTER_ISSUED', 'ACCOUNTS_REVIEW'].some(x => s.includes(x))) {
      return {
        stageIndex: 2,
        stepNumber: 3,
        title: 'Sanction Letter Issued & Loan Agreement Ready',
        department: 'Sanction Team',
        desc: 'Your formal sanction letter has been generated. Please review approved terms and accept digital agreement to proceed to instant disbursal.',
        progress: 75,
        badge: 'SANCTION READY',
        badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30'
      };
    }
    if (['SENT_TO_CREDIT', 'SENT_TO_CREDIT_BY_FCU', 'CREDIT_REVIEW_1', 'CREDIT_EVALUATION', 'CREDIT_CHECK', 'CREDIT_REVIEW', 'PROCEED_TO_CAM', 'CAM_SAVED', 'SENT_TO_FCU', 'FCU_APPROVED', 'RISK_COMPLIANCE_CHECK'].some(x => s.includes(x))) {
      return {
        stageIndex: 1,
        stepNumber: 2,
        title: 'Credit Limit & Capacity Assessment',
        department: 'Credit Underwriting Team',
        desc: 'Currently undergoing: Fast-track credit assessment (Credit Team). Your repayment track record is being evaluated. Telecaller screening and physical KYC are waived.',
        progress: 40,
        badge: 'CREDIT REVIEW',
        badgeColor: 'bg-teal-500/20 text-purple-300 border-purple-500/30'
      };
    }
    return {
      stageIndex: 0,
      stepNumber: 1,
      title: 'Reloan Application Received',
      department: 'Fast-Track Queue',
      desc: 'Application and updated income details received. Fast-track underwriting initiated.',
      progress: 20,
      badge: 'RECEIVED',
      badgeColor: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
    };
  };

  const reloanStageInfo = getReloanStageDetails(reloanRawStatus);

  const RELOAN_JOURNEY_STEPS = [
    {
      id: 'step_1',
      title: 'Application Intake',
      subtitle: 'KYC Re-used',
      desc: 'Reloan application & references submitted in system.'
    },
    {
      id: 'step_2',
      title: 'Credit Assessment',
      subtitle: 'Underwriting Desk',
      desc: 'Credit team reviews bureau record & approves limit.'
    },
    {
      id: 'step_3',
      title: 'Sanction & E-Sign',
      subtitle: 'Digital Agreement',
      desc: 'Digital sanction letter generated with approved terms.'
    },
    {
      id: 'step_4',
      title: 'IMPS Disbursal',
      subtitle: 'Direct to Bank',
      desc: 'Funds transferred directly to your bank account.'
    }
  ];

  // Credit score & dial angle (Dynamic from DB; if not present, display '—' without fake numbers)
  const rawCibil = Number(creditReport?.cibil_score || customer?.cibil_score || app?.cibil_score);
  const cibilScore = rawCibil && !isNaN(rawCibil) && rawCibil >= 300 && rawCibil <= 900 ? rawCibil : null;
  const hasCibilScore = Boolean(cibilScore);
  const displayCibilScore = hasCibilScore ? cibilScore : '—';
  const scoreCategory = hasCibilScore 
    ? (cibilScore >= 750 ? 'Excellent' : cibilScore >= 700 ? 'Good' : cibilScore >= 650 ? 'Fair' : 'Needs Attention') 
    : 'Score Pending';
  const scoreColor = hasCibilScore 
    ? (cibilScore >= 750 ? 'text-emerald-400' : cibilScore >= 700 ? 'text-indigo-300' : cibilScore >= 650 ? 'text-amber-300' : 'text-rose-400') 
    : 'text-slate-400';
  const scoreBg = hasCibilScore 
    ? (cibilScore >= 750 ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : cibilScore >= 700 ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300' : 'bg-amber-500/15 border-amber-500/30 text-amber-300') 
    : 'bg-slate-500/15 border-slate-500/30 text-slate-300';

  // Foreclosure savings calculations for slider
  const savedDays = Math.max(0, daysRemaining - foreclosureDays);
  const dynamicSavings = Math.max(0, Math.round(savedDays * dailyInterestRupees * 100) / 100);
  const dynamicPayableAmount = Math.max(
    0, 
    Math.round((originalOutstandingAmount - dynamicSavings - activeWaiverAmount + penalFee) * 100) / 100
  );

  const handleCopy = (text, type) => {
    navigator.clipboard.writeText(text);
    if (type === 'acc') {
      setCopiedAcc(true);
      setTimeout(() => setCopiedAcc(false), 2000);
    } else if (type === 'umrn') {
      setCopiedUmrn(true);
      setTimeout(() => setCopiedUmrn(false), 2000);
    } else if (type === 'reloan') {
      setCopiedReloanId(true);
      setTimeout(() => setCopiedReloanId(false), 2000);
    } else {
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    }
  };

  const isClientLocal = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  const injectedApi = (typeof window !== 'undefined' && window.__BACKEND_API_URL__) ? String(window.__BACKEND_API_URL__).replace(/\/+$/, '') : '';
  const API_BASE_URL = injectedApi || (isClientLocal ? 'http://localhost:5000/api' : '/api');
  const CANDIDATE_API_BASES = [API_BASE_URL];

  const apiPaymentCall = async (endpoint, payload) => {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    let lastError = null;

    for (const base of CANDIDATE_API_BASES) {
      try {
        const url = `${base}${cleanEndpoint}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify(payload)
        });

        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const json = await res.json();
          if (res.ok && (json.status === 'success' || json.data)) {
            return json;
          }
          if (json && json.message) {
            lastError = new Error(json.message);
            // Server returned explicit error payload, stop falling through to avoid misleading network errors
            break;
          }
        } else {
          const text = await res.text();
          console.warn(`[apiPaymentCall] Non-JSON response from ${url}:`, text ? text.slice(0, 80) : 'empty');
          continue;
        }
      } catch (err) {
        if (!lastError) {
          lastError = err;
        }
        console.warn(`[apiPaymentCall] Notice on ${base}${cleanEndpoint}:`, err?.message || err);
      }
    }

    throw lastError || new Error('Could not connect to payment server. Please check your network connection.');
  };

  const loadCashfreeScript = () => {
    return new Promise((resolve) => {
      if (typeof window === 'undefined') return resolve(false);
      if (window.Cashfree) return resolve(true);
      const existingScript = document.getElementById('cashfree-js-sdk');
      if (existingScript) {
        existingScript.addEventListener('load', () => resolve(true));
        existingScript.addEventListener('error', () => resolve(false));
        return;
      }
      const script = document.createElement('script');
      script.id = 'cashfree-js-sdk';
      script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const verifyCashfreeOrderOnBackend = async (orderIdToVerify, targetLoanId, expectedAmount, methodHint = 'Cashfree Online') => {
    const verifyJson = await apiPaymentCall('/payments/verify-order', {
      loanId: targetLoanId,
      orderId: orderIdToVerify,
      amount: expectedAmount,
      paymentMethod: methodHint
    });
    setPaymentSuccessData({
      paymentId: verifyJson?.data?.transactionReference || orderIdToVerify,
      orderId: verifyJson?.data?.orderId || orderIdToVerify,
      amount: verifyJson?.data?.amount || expectedAmount,
      paymentDate: verifyJson?.data?.paymentDate || new Date().toISOString(),
      method: verifyJson?.data?.paymentMethod || 'Cashfree Payment Gateway',
      loanStatus: verifyJson?.data?.loanStatus || (expectedAmount >= finalPayableNow ? 'CLOSED' : 'ACTIVE')
    });
    setPaymentSuccess(true);
    setShowPaymentModal(true);
    if (onRefresh) onRefresh();
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const returnedOrderId = params.get('order_id');
    const finalLoanId = loan?.id || loan?.loanId || app?.loan_id || null;
    if (!returnedOrderId || !finalLoanId) return;

    params.delete('order_id');
    const cleanSearch = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}`);

    setPaymentProcessing(true);
    verifyCashfreeOrderOnBackend(returnedOrderId, finalLoanId, finalPayableNow, 'Cashfree Return Redirect')
      .catch((err) => {
        setPaymentError(err?.message || 'Payment verification pending or cancelled.');
        setShowPaymentModal(true);
      })
      .finally(() => {
        setPaymentProcessing(false);
      });
  }, [loan?.id, loan?.loanId, app?.loan_id]);

  const handleInitiateCashfreePayment = async (targetAmount = null, paymentType = 'full') => {
    const rawPayAmount = targetAmount !== null && targetAmount !== undefined
      ? Number(targetAmount)
      : (paymentAmountType === 'full' ? finalPayableNow : Number(customPayAmount || finalPayableNow));
    const payAmount = Math.max(1, Math.round(Number(rawPayAmount)));

    if (!payAmount || isNaN(payAmount) || payAmount < 1) {
      setPaymentError('Please enter a valid repayment amount of at least ₹1');
      setShowPaymentModal(true);
      return;
    }

    setPaymentProcessing(true);
    setPaymentError('');

    try {
      const isLoaded = await loadCashfreeScript();
      if (!isLoaded || !window.Cashfree) {
        throw new Error('Could not load Cashfree payment gateway checkout library. Please check your internet connection and try again.');
      }

      const finalLoanId = loan?.id || loan?.loanId || app?.loan_id || null;
      if (!finalLoanId || !loanAccountNo || loanAccountNo === '—') {
        throw new Error('Active Loan ID has not been assigned yet. A Loan ID must be manually assigned to your account before making a repayment.');
      }

      const json = await apiPaymentCall('/payments/create-order', {
        loanId: finalLoanId,
        identifier: loanAccountNo || applicantMobile || customer?.mobile || '',
        amount: payAmount,
        customerName: applicantName,
        customerMobile: applicantMobile,
        customerEmail: customer?.email || app?.email || 'customer@friendlysalary.com',
        returnUrl: `${window.location.origin}/loan-dashboard?order_id={order_id}`
      });

      if (!json || json.status !== 'success' || !json.data?.paymentSessionId) {
        throw new Error(json?.message || 'Failed to initialize Cashfree payment order');
      }

      const orderData = json.data;
      const cashfree = window.Cashfree({
        mode: orderData.mode === 'sandbox' ? 'sandbox' : 'production'
      });

      const checkoutResult = await cashfree.checkout({
        paymentSessionId: orderData.paymentSessionId,
        redirectTarget: '_modal'
      });

      if (checkoutResult?.error) {
        setPaymentError(checkoutResult.error?.message || 'Payment cancelled or could not be completed.');
        setShowPaymentModal(true);
        return;
      }

      if (checkoutResult?.paymentDetails || checkoutResult?.redirect === undefined) {
        await verifyCashfreeOrderOnBackend(orderData.orderId, finalLoanId, payAmount, `Cashfree ${paymentType || 'full'}`);
      }
    } catch (err) {
      console.error('Initiate Cashfree payment error:', err);
      setPaymentError(err.message || 'Failed to open Cashfree payment gateway');
      setShowPaymentModal(true);
    } finally {
      setPaymentProcessing(false);
    }
  };

  const handleClosePaymentModal = () => {
    setShowPaymentModal(false);
    setPaymentSuccess(false);
    setPaymentProcessing(false);
    setPaymentError('');
  };

  const handlePrintOfficialReceipt = (receipt) => {
    const printWin = window.open('', '_blank', 'width=800,height=900');
    if (!printWin) {
      alert('Please allow popups to view and print the official receipt.');
      return;
    }
    const rAmt = Number(receipt.amount || 0).toLocaleString('en-IN');
    const rDate = receipt.payment_date || receipt.paymentDate ? new Date(receipt.payment_date || receipt.paymentDate).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : new Date().toLocaleString('en-IN');
    const rRef = receipt.transaction_reference || receipt.paymentId || `TXN-${receipt.id || Date.now()}`;
    const rMode = receipt.payment_method || receipt.method || 'Cashfree Payment Gateway';

    const html = `<!DOCTYPE html>
<html>
<head>
  <title>Friendly Salary Repayment Receipt - ${rRef}</title>
  <style>
    body { font-family: 'Helvetica Neue', Arial, sans-serif; padding: 40px; color: #0f172a; background: #fff; line-height: 1.5; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0d9488; padding-bottom: 20px; }
    .logo-text { font-size: 26px; font-weight: 900; color: #0d9488; }
    .sub-text { font-size: 11px; color: #64748b; }
    .title-box { background: #fdf2f9; border: 1px solid #f7cde9; border-radius: 12px; padding: 16px; margin: 24px 0; text-align: center; }
    .title { font-size: 18px; font-weight: bold; color: #115e59; margin: 0; }
    .table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    .table td { padding: 12px 14px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
    .table td:first-child { color: #64748b; width: 40%; font-weight: 600; }
    .table td:last-child { font-weight: bold; color: #0f172a; }
    .amount-row td { background: #f8fafc; font-size: 16px; color: #059669 !important; }
    .footer { margin-top: 40px; border-top: 1px dashed #cbd5e1; padding-top: 20px; font-size: 11px; color: #64748b; text-align: center; }
    .badge { display: inline-block; background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; padding: 4px 12px; border-radius: 9999px; font-weight: bold; font-size: 12px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="logo-text">Friendly Salary</div>
      <div class="sub-text">Digital Lending Platform &bull; Friendly Salary Finance</div>
    </div>
    <div style="text-align: right;">
      <span class="badge">✓ PAYMENT VERIFIED</span>
      <div class="sub-text" style="margin-top: 6px;">Receipt #${rRef.slice(-8)}</div>
    </div>
  </div>

  <div class="title-box">
    <h1 class="title">OFFICIAL LOAN REPAYMENT RECEIPT</h1>
    <div class="sub-text" style="margin-top: 4px;">Electronic Confirmation of Direct Settlement</div>
  </div>

  <table class="table">
    <tr>
      <td>Borrower Name</td>
      <td>${applicantName}</td>
    </tr>
    <tr>
      <td>Loan Account Number</td>
      <td>${loanAccountNo}</td>
    </tr>
    <tr>
      <td>Registered Mobile Number</td>
      <td>+91 ${applicantMobile}</td>
    </tr>
    <tr>
      <td>Payment Reference (Gateway ID)</td>
      <td style="font-family: monospace;">${rRef}</td>
    </tr>
    <tr>
      <td>Payment Date &amp; Time</td>
      <td>${rDate}</td>
    </tr>
    <tr>
      <td>Payment Mode</td>
      <td>${rMode}</td>
    </tr>
    <tr class="amount-row">
      <td><strong>Amount Paid (INR)</strong></td>
      <td><strong>₹${rAmt}</strong></td>
    </tr>
    <tr>
      <td>Payment Status</td>
      <td style="color: #059669;">SUCCESS &bull; SETTLED</td>
    </tr>
  </table>

  <div style="margin: 30px 0; padding: 14px; background: #f1f5f9; border-radius: 10px; font-size: 11px; color: #475569;">
    <strong>Credit Bureau Reporting Notice:</strong> This repayment has been logged in Friendly Salary's core ledger and will be reported to TransUnion CIBIL, Experian, and CRIF High Mark in the subsequent reporting cycle to positively boost your credit rating.
  </div>

  <div class="footer">
    <p>This is a computer-generated official receipt and requires no physical signature.<br/>Friendly Salary &bull; Support: support@friendlysalary.com &bull; Helpline: +91 7669100120</p>
    <button class="no-print" onclick="window.print()" style="margin-top: 15px; padding: 10px 24px; background: #0f172a; color: white; border: none; border-radius: 8px; font-weight: bold; cursor: pointer;">Print / Save as PDF</button>
  </div>
</body>
</html>`;
    printWin.document.write(html);
    printWin.document.close();
  };

  const handlePrintSanctionLetter = () => {
    const printWin = window.open('', '_blank', 'width=850,height=950');
    if (!printWin) {
      alert('Please allow popups to view and print your Official Sanction Letter.');
      return;
    }
    const sanctionAmt = (reloanAppAmount > 0 ? reloanAppAmount : reloanReqAmount).toLocaleString('en-IN');
    const html = `<!DOCTYPE html>
<html>
<head>
  <title>Friendly Salary - Loan Sanction Letter (${reloanAppId})</title>
  <style>
    body { font-family: 'Helvetica Neue', Arial, sans-serif; padding: 45px; color: #0f172a; background: #fff; line-height: 1.6; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0d9488; padding-bottom: 20px; }
    .logo-text { font-size: 26px; font-weight: 900; color: #0d9488; }
    .sub-text { font-size: 11px; color: #64748b; }
    .badge-sanc { background: #fdf2f9; color: #115e59; border: 1.5px solid #f7cde9; padding: 6px 14px; border-radius: 9999px; font-weight: 800; font-size: 12px; }
    .title-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 20px; margin: 28px 0; text-align: center; }
    .title { font-size: 20px; font-weight: 900; color: #0f172a; margin: 0; }
    .table { width: 100%; border-collapse: collapse; margin: 24px 0; }
    .table td { padding: 12px 16px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
    .table td:first-child { color: #64748b; width: 45%; font-weight: 600; }
    .table td:last-child { font-weight: bold; color: #0f172a; }
    .footer { margin-top: 40px; border-top: 1px dashed #cbd5e1; padding-top: 24px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; align-items: flex-end; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="logo-text">Friendly Salary</div>
      <div class="sub-text">Friendly Salary &bull; Digital Lending</div>
    </div>
    <div>
      <span class="badge-sanc">OFFICIAL SANCTION LETTER</span>
    </div>
  </div>

  <div class="title-box">
    <h1 class="title">IN-PRINCIPLE LOAN SANCTION APPROVAL</h1>
    <div class="sub-text" style="margin-top: 6px;">Application Ref: ${reloanAppId} &bull; Cycle: ${reloanCycle}</div>
  </div>

  <p style="font-size: 13px; color: #334155; margin-bottom: 16px;">
    Dear <strong>${applicantName}</strong>,<br/><br/>
    We are pleased to inform you that your short-term personal loan facility under <strong>Fast-Track Repeat Reloan Policy (${reloanCycle})</strong> has been sanctioned in-principle, subject to the terms and conditions outlined below:
  </p>

  <table class="table">
    <tr><td>Borrower Name</td><td>${applicantName}</td></tr>
    <tr><td>Application Number</td><td>${reloanAppId}</td></tr>
    <tr><td>Sanctioned Loan Amount</td><td style="color: #059669; font-size: 16px;">₹${sanctionAmt}</td></tr>
    <tr><td>Loan Tenure</td><td>${tenureDays} Days Bullet Repayment</td></tr>
    <tr><td>Interest Rate (ROI)</td><td>${dailyRoiDisplay} (0% Prepayment / Foreclosure Penalty)</td></tr>
    <tr><td>Disbursement Account</td><td>${bankNameDisplay} (${bankAccountMasked})</td></tr>
    <tr><td>Disbursement Mode</td><td>Instant Direct IMPS Bank Transfer</td></tr>
  </table>

  <div class="footer">
    <div>
      <p>Authorized Sanctioning Desk<br/>Friendly Salary Finance<br/>Digital Lending Operations</p>
    </div>
    <div style="text-align: right;">
      <button class="no-print" onclick="window.print()" style="padding: 10px 24px; background: #0f172a; color: white; border: none; border-radius: 8px; font-weight: bold; cursor: pointer;">Print / Save PDF</button>
    </div>
  </div>
</body>
</html>`;
    printWin.document.write(html);
    printWin.document.close();
  };

  const handlePrintSettlementLetter = () => {
    const printWin = window.open('', '_blank', 'width=850,height=950');
    if (!printWin) {
      alert('Please allow popups to view and print your Official Settlement Letter & NOC.');
      return;
    }
    const html = `<!DOCTYPE html>
<html>
<head>
  <title>Friendly Salary - Loan Closure & Settlement Certificate (${closedAccountNo || applicantName})</title>
  <style>
    body { font-family: 'Helvetica Neue', Arial, sans-serif; padding: 40px; color: #0f172a; background: #fff; line-height: 1.6; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #059669; padding-bottom: 20px; }
    .logo-text { font-size: 26px; font-weight: 900; color: #059669; }
    .sub-text { font-size: 11px; color: #64748b; }
    .badge-settled { background: #ecfdf5; color: #065f46; border: 1.5px solid #a7f3d0; padding: 6px 14px; border-radius: 9999px; font-weight: 800; font-size: 12px; }
    .title-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 20px; margin: 24px 0; text-align: center; }
    .title { font-size: 18px; font-weight: 900; color: #0f172a; margin: 0; }
    .table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    .table td { padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-size: 12px; }
    .table td:first-child { color: #64748b; width: 45%; font-weight: 600; }
    .table td:last-child { font-weight: bold; color: #0f172a; }
    .footer { margin-top: 35px; border-top: 1px dashed #cbd5e1; padding-top: 20px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; align-items: flex-end; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="logo-text">Friendly Salary</div>
      <div class="sub-text">Friendly Salary &bull; Digital Lending</div>
    </div>
    <div>
      <span class="badge-settled">100% REPAID &bull; FULLY CLOSED</span>
    </div>
  </div>

  <div class="title-box">
    <h1 class="title">OFFICIAL LOAN CLOSURE &amp; FULL SETTLEMENT STATEMENT</h1>
    <div class="sub-text" style="margin-top: 6px;">Loan Account: ${closedAccountNo || 'FL-PREV-LOAN'} &bull; Settlement Date: ${closedDate}</div>
  </div>

  <p style="font-size: 12px; color: #334155; margin-bottom: 14px;">
    To Whom It May Concern,<br/><br/>
    This is to certify that borrower <strong>${applicantName}</strong> (Customer ID: <strong>FL-${customerIdDisplay}</strong>, Mobile: <strong>${applicantMobile}</strong>) has fully settled and cleared all financial obligations against the short-term credit facility detailed below. Zero outstanding dues remain.
  </p>

  <table class="table">
    <tr><td>Loan Account Number</td><td>${closedAccountNo || 'Settled Facility'}</td></tr>
    <tr><td>Original Disbursal Date</td><td>${closedDisbursedDate}</td></tr>
    <tr><td>Scheduled Maturity Date</td><td>${closedDueDate} (${closedTenureDays} Days Bullet Term)</td></tr>
    <tr><td>Disbursed Principal Amount</td><td>₹${closedPrincipal.toLocaleString('en-IN')}</td></tr>
    <tr><td>Applicable ROI Rate</td><td>${closedRoiDisplay}</td></tr>
    <tr><td>Standard Term Interest Due</td><td>₹${closedTotalTermInterest.toLocaleString('en-IN')}</td></tr>
    <tr><td>Total Scheduled Amount on Maturity</td><td>₹${closedTotalScheduledPayable.toLocaleString('en-IN')}</td></tr>
    <tr><td>Actual Settlement / Payment Date</td><td>${closedDate} (${closedDaysElapsed} Active Days Elapsed)</td></tr>
    <tr><td>Interest Accrued till Pay Date</td><td>₹${closedAccruedInterestAtPayment.toLocaleString('en-IN')}</td></tr>
    <tr><td>Overdue Penalties / Late Charges</td><td>₹${closedPenalCharge.toLocaleString('en-IN')} (${closedOverdueDays} Overdue Days)</td></tr>
    <tr><td>Foreclosure Rebate / Waiver Received</td><td style="color: #059669;">₹${closedWaiverAmount.toLocaleString('en-IN')} (0% Foreclosure Penalty)</td></tr>
    <tr><td>Total Net Amount Paid</td><td style="color: #059669; font-size: 14px;">₹${closedTotalPaid.toLocaleString('en-IN')}</td></tr>
    <tr><td>Payment Method &amp; Reference</td><td>${paymentsHistory[0]?.payment_method || 'Online Gateway / UPI'} &bull; Ref: ${closedUtr}</td></tr>
    <tr><td>Remaining Active Balance Due</td><td style="color: #059669; font-size: 14px;">₹0.00 (Zero Active Balance)</td></tr>
    <tr><td>Credit Bureau Status</td><td>CLEARED &bull; Reported to CIBIL / Experian / CRIF</td></tr>
  </table>

  <div class="footer">
    <div>
      <p>Authorized Signatory Desk<br/>Loan Operations &amp; Recovery Management<br/>Friendly Salary Finance</p>
    </div>
    <div style="text-align: right;">
      <button class="no-print" onclick="window.print()" style="padding: 9px 20px; background: #059669; color: white; border: none; border-radius: 8px; font-weight: bold; cursor: pointer;">Print / Save PDF</button>
    </div>
  </div>
</body>
</html>`;
    printWin.document.write(html);
    printWin.document.close();
  };

  const whatsappUrl = `https://api.whatsapp.com/send?phone=919876543210&text=${encodeURIComponent(`Hello Friendly Salary Support, I need assistance regarding my ${hasPendingReloan ? `Application (${applicationRef})` : (loanAccountNo ? `Loan Account (${loanAccountNo})` : (closedAccountNo ? `Settled Account (${closedAccountNo})` : `Account`))} (Name: ${applicantName}).`)}`;

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 pb-28 selection:bg-[#0d9488]/20 selection:text-[#0d9488]">
      
      {/* 1. TOP LIVE TICKER / NBFC BADGE */}
      <div className={`text-white px-4 py-2.5 text-xs shadow-md border-b border-white/10 ${
        hasPendingReloan
          ? 'bg-gradient-to-r from-[#170830] via-[#2f0d46] to-[#0c0419]'
          : isLoanClosed 
          ? 'bg-gradient-to-r from-[#032b18] via-[#093d25] to-[#047857]' 
          : 'bg-gradient-to-r from-[#040b29] via-[#1a0833] to-[#0d9488]'
      }`}>
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-2.5 w-2.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400"></span>
            </span>
            <span className="font-semibold tracking-wide">
              {hasPendingReloan ? (
                <>⚡ Fast-Track Reloan in Underwriting ({reloanCycle}) &bull; Requested: <strong className="font-mono text-emerald-300">₹{reloanReqAmount.toLocaleString('en-IN')}</strong> &bull; Status: <strong className="text-amber-300 font-bold">{reloanStageInfo.title}</strong></>
              ) : isLoanClosed ? (
                <>🎉 Previous Loan Fully Settled &bull; Pre-Approved Reloan Ready: <strong className="font-mono text-emerald-300">₹{preApprovedReloanLimit.toLocaleString('en-IN')}</strong> ({reloanCycle} Cycle)</>
              ) : (
                <>Active Disbursed Loan &bull; Disbursed to <strong className="font-mono text-emerald-300">{bankAccountMasked}</strong> ({bankNameDisplay})</>
              )}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {isLoanClosed && !hasPendingReloan && (
              <button
                onClick={() => setShowReloanModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display text-[11px] font-black transition-all shadow-md cursor-pointer animate-pulse"
              >
                <Sparkles className="w-3.5 h-3.5 fill-slate-950" />
                <span>Apply Instant Reloan ({reloanCycle})</span>
              </button>
            )}
            {onRefresh && (
              <button
                onClick={() => onRefresh()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white font-display text-[11px] font-bold transition-all backdrop-blur-md cursor-pointer border border-white/15"
                title="Refresh Live Status"
              >
                <RefreshCw className="w-3.5 h-3.5 text-purple-300" />
                <span>Refresh Status</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">

        {/* 2. TOP PROFILE HEADER & ACTIONS */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-200/80">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 font-heading tracking-tight">
                Hello, {applicantName}
              </h1>
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-700 border border-emerald-500/20 font-display">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                KYC VERIFIED
              </span>
              {hasPendingReloan && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-teal-500/10 text-purple-700 border border-purple-500/30 font-display">
                  <Zap className="w-3.5 h-3.5 text-purple-600" />
                  RELOAN {reloanCycle} ACTIVE
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-2 flex items-center gap-2.5 flex-wrap font-medium">
              <span>Customer ID: <strong className="font-mono text-slate-800">FL-{customerIdDisplay}</strong></span>
              <span>&bull;</span>
              <span>Mobile: <strong className="font-num text-slate-800">{applicantMobile}</strong></span>
              <span>&bull;</span>
              <span>Lender: <strong className="text-brand-700 font-bold">Friendly Salary Finance NBFC (RBI Regulated)</strong></span>
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            
            {/* Account / Application Number Pill */}
            <div className="flex items-center bg-white border border-slate-200 rounded-2xl px-4 py-2 shadow-xs hover:border-slate-300 transition-colors">
              <div className="text-left pr-3.5 border-r border-slate-200">
                <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block leading-tight font-display">
                  {hasPendingReloan ? 'Application Ref' : (hasActiveDisbursedLoan ? 'Loan Account' : (closedAccountNo ? 'Settled Account' : 'Account Status'))}
                </span>
                <span className="text-xs font-black text-slate-900 tracking-wider font-mono">
                  {hasPendingReloan ? applicationRef : (hasActiveDisbursedLoan ? (loanAccountNo || '—') : (closedAccountNo || 'Zero Active Dues'))}
                </span>
              </div>
              <button
                onClick={() => handleCopy(hasPendingReloan ? applicationRef : (hasActiveDisbursedLoan ? (loanAccountNo || '') : (closedAccountNo || 'Zero Active Dues')), hasPendingReloan ? 'reloan' : 'acc')}
                className="pl-3 text-slate-400 hover:text-brand-600 transition-colors cursor-pointer"
                title="Copy ID"
              >
                {(hasPendingReloan ? copiedReloanId : copiedAcc) ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setShowNotificationDrawer(!showNotificationDrawer)}
                className="w-11 h-11 rounded-2xl bg-white border border-slate-200 hover:border-slate-300 flex items-center justify-center text-slate-700 shadow-xs relative transition-all cursor-pointer"
                title="Alerts & Notifications"
              >
                <Bell className="w-4 h-4" />
                <span className="w-2.5 h-2.5 rounded-full bg-brand-500 ring-2 ring-white absolute top-2.5 right-2.5"></span>
              </button>

              {showNotificationDrawer && (
                <div className="absolute right-0 top-14 w-84 bg-white rounded-3xl shadow-2xl border border-slate-200 p-5 z-50 animate-in fade-in zoom-in-95">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-brand-500" />
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 font-display">Account Updates</h4>
                    </div>
                    <button onClick={() => setShowNotificationDrawer(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="mt-3.5 space-y-3 text-xs">
                    {hasPendingReloan ? (
                      <div className="p-3.5 rounded-2xl bg-teal-50 border border-teal-200/60 text-purple-950">
                        <div className="font-bold flex items-center gap-1.5 font-display">
                          <Zap className="w-4 h-4 text-purple-600 shrink-0" />
                          Reloan Fast-Track Underwriting
                        </div>
                        <p className="text-[11px] text-purple-800 mt-1 leading-relaxed">
                          Your reloan request of ₹{reloanReqAmount.toLocaleString('en-IN')} is under active credit assessment.
                        </p>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200/60 text-emerald-950">
                        <div className="font-bold flex items-center gap-1.5 font-display">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          Loan Status Synchronized
                        </div>
                        <p className="text-[11px] text-emerald-800 mt-1 leading-relaxed">
                          Account in good standing with RBI registered NBFC lender.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Direct Action CTA */}
            {hasPendingReloan ? (
              <button
                onClick={() => onRefresh ? onRefresh() : null}
                className="px-6 py-3 rounded-2xl font-black text-xs uppercase tracking-wider text-white bg-gradient-to-r from-purple-700 via-indigo-600 to-slate-900 hover:opacity-95 shadow-lg shadow-purple-500/25 transition-all flex items-center gap-2 cursor-pointer font-display"
              >
                <RefreshCw className="w-4 h-4 text-purple-200" />
                <span>Underwriting Active &bull; Cycle {reloanCycle}</span>
              </button>
            ) : isLoanClosed ? (
              <button
                onClick={() => setShowReloanModal(true)}
                className="px-6 py-3 rounded-2xl font-black text-xs uppercase tracking-wider text-white bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-700 hover:opacity-95 shadow-lg shadow-emerald-500/25 transition-all flex items-center gap-2 cursor-pointer font-display"
              >
                <Sparkles className="w-4 h-4 fill-amber-300 text-amber-300" />
                <span>Apply Reloan ({reloanCycle}) &bull; ₹{preApprovedReloanLimit.toLocaleString('en-IN')}</span>
              </button>
            ) : (
              <button
                onClick={() => handleInitiateCashfreePayment(finalPayableNow)}
                disabled={paymentProcessing}
                className="px-6 py-3 rounded-2xl font-black text-xs uppercase tracking-wider text-white bg-gradient-to-r from-brand-600 via-brand-500 to-navy-900 hover:opacity-95 shadow-lg shadow-brand-500/25 transition-all flex items-center gap-2 cursor-pointer font-display disabled:opacity-60"
              >
                {paymentProcessing ? <RefreshCw className="w-4 h-4 animate-spin text-white" /> : <Zap className="w-4 h-4 fill-white" />}
                <span>Pay Total Due &bull; ₹{finalPayableNow.toLocaleString('en-IN')}</span>
              </button>
            )}
          </div>
        </div>

        {/* 3. SLEEK MODERN NAVIGATION TABS */}
        <div className="flex items-center gap-2 overflow-x-auto py-5 scrollbar-none">
          {[
            { id: 'overview', label: 'Loan Overview', icon: Banknote },
            { id: 'repayments', label: 'Repayment & Foreclosure Calculator', icon: Calendar },
            { id: 'credit', label: 'Credit Health & CIBIL', icon: TrendingUp },
            { id: 'bank', label: 'Bank & e-NACH Mandate', icon: Landmark },
            { id: 'support', label: '24/7 Relationship Desk', icon: PhoneCall }
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer font-display ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-md shadow-slate-900/15'
                    : 'bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-brand-300' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* 4. TAB PANELS */}

        {/* ========================================================================= */}
        {/* --- TAB 1: OVERVIEW                                                       */}
        {/* ========================================================================= */}
        {activeTab === 'overview' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            
            {/* 0. PROMINENT 1-HOUR APPROVED WAIVER / CONCESSION OFFER BANNER */}
            {isWaiverActive && activeWaiverAmount > 0 && hasActiveDisbursedLoan && (
              <div className="relative overflow-hidden rounded-[2.25rem] bg-gradient-to-br from-[#022415] via-[#053d26] to-[#0f1f14] text-white p-7 sm:p-8 shadow-2xl border-2 border-emerald-400/60 animate-in fade-in slide-in-from-top-4 duration-500">
                {/* Radial ambient glow pulses */}
                <div className="absolute top-0 right-0 w-[450px] h-[450px] bg-emerald-400/20 rounded-full blur-[110px] pointer-events-none -mr-20 -mt-20 animate-pulse"></div>
                <div className="absolute bottom-0 left-0 w-[350px] h-[350px] bg-teal-500/15 rounded-full blur-[90px] pointer-events-none -ml-20 -mb-20"></div>

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  {/* Left Column: Waiver Details & Countdown */}
                  <div className="space-y-3 max-w-2xl">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-emerald-400 text-slate-950 font-display shadow-md shadow-emerald-400/30">
                        <Sparkles className="w-3.5 h-3.5 fill-slate-950" />
                        Special Approved Waiver (1-Hour Validity)
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-black border bg-black/50 text-amber-300 border-amber-400/50 shadow-sm">
                        <Clock className="w-3.5 h-3.5 text-amber-400 animate-spin" style={{ animationDuration: '3s' }} />
                        Expires in: {formatWaiverTimer(waiverSecondsLeft)}
                      </span>
                    </div>

                    <div>
                      <h2 className="text-2xl sm:text-3xl font-black text-white font-heading tracking-tight flex items-center gap-2">
                        <span>Save ₹{activeWaiverAmount.toLocaleString('en-IN')} on Full Settlement!</span>
                      </h2>
                      <p className="text-xs sm:text-sm text-emerald-100/90 font-medium mt-1 leading-relaxed">
                        A special settlement waiver of <strong className="text-emerald-300 font-bold">₹{activeWaiverAmount.toLocaleString('en-IN')}</strong> has been granted for your account. This exclusive discount is valid for <strong className="text-amber-300">1 hour only</strong>. Pay the discounted balance to get 100% loan closure and instant NOC.
                      </p>
                    </div>

                    {/* Breakdown Pill */}
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <div className="bg-black/40 backdrop-blur-md rounded-xl px-3.5 py-2 border border-white/10 text-xs">
                        <span className="text-slate-300 font-medium">Original Due: </span>
                        <span className="line-through font-bold text-slate-400 font-num">₹{originalOutstandingAmount.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="bg-emerald-500/20 backdrop-blur-md rounded-xl px-3.5 py-2 border border-emerald-400/40 text-xs">
                        <span className="text-emerald-300 font-medium">Waiver Applied: </span>
                        <span className="font-black text-emerald-300 font-num">-₹{activeWaiverAmount.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="bg-emerald-400/30 backdrop-blur-md rounded-xl px-3.5 py-2 border border-emerald-300/50 text-xs">
                        <span className="text-white font-bold font-display">Net Payable: </span>
                        <span className="font-black text-emerald-200 text-sm font-num">₹{finalPayableNow.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Instant Action Card */}
                  <div className="bg-black/40 backdrop-blur-xl rounded-3xl p-6 border border-emerald-400/40 text-center shrink-0 w-full lg:w-72 shadow-2xl flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-extrabold tracking-wider uppercase text-emerald-300 block font-display">
                        Discounted Total Due
                      </span>
                      <div className="text-3xl sm:text-4xl font-black text-white font-num mt-1 tracking-tight">
                        ₹{finalPayableNow.toLocaleString('en-IN')}
                      </div>
                      <div className="mt-1.5 text-[11px] font-mono text-emerald-400 font-bold bg-emerald-950/80 py-1 px-3 rounded-full border border-emerald-500/30 inline-block">
                        Instant Savings: ₹{activeWaiverAmount.toLocaleString('en-IN')}
                      </div>
                    </div>

                    <div className="mt-5 space-y-2">
                      <button
                        onClick={() => handleInitiateCashfreePayment(finalPayableNow)}
                        disabled={paymentProcessing}
                        className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-300 to-emerald-400 hover:opacity-95 text-slate-950 font-black text-xs uppercase tracking-wider transition-all shadow-lg shadow-emerald-400/25 cursor-pointer font-display disabled:opacity-60 flex items-center justify-center gap-2"
                      >
                        {paymentProcessing ? <RefreshCw className="w-4 h-4 animate-spin text-slate-950" /> : <Zap className="w-4 h-4 fill-slate-950" />}
                        <span>Pay ₹{finalPayableNow.toLocaleString('en-IN')} &amp; Close</span>
                      </button>
                      <p className="text-[10px] text-emerald-200/80 font-medium">
                        100% Full Closure &bull; Instant CIBIL Cleared
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 1. FAST-TRACK RELOAN LIVE UNDERWRITING & STATUS HUB */}
            {hasPendingReloan && (
              <div className="relative overflow-hidden rounded-[2.25rem] bg-gradient-to-br from-[#060a28] via-[#120f38] to-[#240c42] text-white p-7 sm:p-9 shadow-2xl border border-purple-500/30">
                {/* Radial ambient glow orbs */}
                <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-teal-500/20 rounded-full blur-[120px] pointer-events-none -mr-32 -mt-32"></div>
                <div className="absolute bottom-0 left-0 w-[450px] h-[450px] bg-indigo-500/15 rounded-full blur-[100px] pointer-events-none -ml-28 -mb-28"></div>

                <div className="relative z-10">
                  {/* Card Top Row: Fast-Track Reloan Badges & Stage Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/10">
                    <div className="flex items-center gap-4">
                      {/* Fast-Track Lightning Badge */}
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-purple-600 flex items-center justify-center p-2.5 shadow-lg shadow-amber-500/20 shrink-0">
                        <Zap className="w-6 h-6 text-slate-950 fill-slate-950" />
                      </div>

                      <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-black border backdrop-blur-md bg-teal-500/20 text-purple-200 border-purple-400/40 font-display">
                            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
                            FAST-TRACK RELOAN IN PROGRESS ({reloanCycle})
                          </span>
                          <span className="text-xs font-mono font-bold text-slate-300 tracking-wider">App Ref: {applicationRef}</span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black border ${reloanStageInfo.badgeColor}`}>
                            {reloanStageInfo.badge}
                          </span>
                        </div>
                        <h2 className="text-xl sm:text-2xl font-black text-white font-heading mt-1 tracking-tight">
                          {reloanStageInfo.title}
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl leading-relaxed font-medium">
                          {reloanStageInfo.desc}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-start sm:self-auto">
                      <button
                        onClick={() => onRefresh ? onRefresh() : null}
                        className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs transition-all border border-white/15 cursor-pointer font-display flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-purple-300" />
                        <span>Refresh Stage</span>
                      </button>
                    </div>
                  </div>

                  {/* Core Metric Badges for Reloan */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 mt-7">
                    
                    {/* 1. Requested Amount */}
                    <div className="bg-white/[0.07] backdrop-blur-md rounded-2xl p-5 border border-white/10 hover:border-white/20 transition-all">
                      <span className="text-[11px] font-extrabold tracking-wider uppercase text-slate-300 block font-display">Requested Reloan Amount</span>
                      <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white font-num mt-1 tracking-tight">
                        ₹{reloanReqAmount.toLocaleString('en-IN')}
                      </div>
                      <span className="text-[11px] text-purple-300 font-semibold mt-1.5 inline-flex items-center gap-1">
                        <Banknote className="w-3.5 h-3.5" /> Applied on {reloanAppliedDate}
                      </span>
                    </div>

                    {/* 2. Sanction / Underwriting Limit */}
                    <div className="bg-white/[0.07] backdrop-blur-md rounded-2xl p-5 border border-white/10 hover:border-white/20 transition-all">
                      <span className="text-[11px] font-extrabold tracking-wider uppercase text-slate-300 block font-display">Approved Sanction Limit</span>
                      <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-emerald-300 font-num mt-1 tracking-tight">
                        {reloanAppAmount > 0 ? `₹${reloanAppAmount.toLocaleString('en-IN')}` : (reloanStageInfo.stageIndex >= 2 ? `₹${reloanReqAmount.toLocaleString('en-IN')}` : 'Evaluating')}
                      </div>
                      <span className="text-[11px] text-emerald-400 font-semibold mt-1.5 inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" /> {reloanAppAmount > 0 ? 'Approved by Credit Team' : 'Underwriting in Progress'}
                      </span>
                    </div>

                    {/* 3. Underwriting Department */}
                    <div className="bg-white/[0.07] backdrop-blur-md rounded-2xl p-5 border border-white/10 hover:border-white/20 transition-all">
                      <span className="text-[11px] font-extrabold tracking-wider uppercase text-slate-300 block font-display">Handling Department</span>
                      <div className="text-lg sm:text-xl font-black text-amber-300 font-heading mt-1 tracking-tight truncate">
                        {reloanStageInfo.department}
                      </div>
                      <span className="text-[11px] text-amber-200 font-bold mt-1.5 inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" /> Fast-Track Queue Active
                      </span>
                    </div>

                    {/* 4. Target Bank Account */}
                    <div className="bg-white/[0.07] backdrop-blur-md rounded-2xl p-5 border border-white/10 hover:border-white/20 transition-all">
                      <span className="text-[11px] font-extrabold tracking-wider uppercase text-slate-300 block font-display">Disbursement Bank Account</span>
                      <div className="text-lg sm:text-xl font-black text-white font-mono mt-1 tracking-tight">
                        {bankAccountMasked}
                      </div>
                      <span className="text-[11px] text-slate-300 font-semibold mt-1.5 inline-flex items-center gap-1">
                        <Landmark className="w-3.5 h-3.5" /> {bankNameDisplay}
                      </span>
                    </div>

                  </div>

                  {/* Fast-Track 4-Stage Reloan Stepper */}
                  <div className="mt-8 pt-7 border-t border-white/10">
                    <div className="flex items-center justify-between text-xs text-slate-300 mb-4 font-medium">
                      <span className="flex items-center gap-1.5 font-display text-white font-bold">
                        <Sparkles className="w-4 h-4 text-amber-400" />
                        Fast-Track Reloan Workflow (Stage {reloanStageInfo.stepNumber} of 4)
                      </span>
                      <span className="font-bold text-emerald-300 font-num">{reloanStageInfo.progress}% Completed</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {RELOAN_JOURNEY_STEPS.map((step, sIdx) => {
                        const isDone = sIdx < reloanStageInfo.stageIndex;
                        const isCurrent = sIdx === reloanStageInfo.stageIndex;
                        const isUpcoming = sIdx > reloanStageInfo.stageIndex;

                        return (
                          <div 
                            key={step.id}
                            className={`p-4 rounded-2xl border transition-all ${
                              isCurrent
                                ? 'bg-gradient-to-b from-purple-500/20 to-white/10 border-purple-400/50 shadow-lg ring-2 ring-purple-500/20'
                                : isDone
                                ? 'bg-white/[0.06] border-emerald-500/30 text-slate-200'
                                : 'bg-white/[0.03] border-white/10 opacity-60 text-slate-400'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-2">
                              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black ${
                                isDone 
                                  ? 'bg-emerald-400 text-slate-950' 
                                  : isCurrent 
                                  ? 'bg-amber-400 text-slate-950 animate-pulse' 
                                  : 'bg-white/15 text-slate-300'
                              }`}>
                                {isDone ? '✓' : sIdx + 1}
                              </span>
                              <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full font-display ${
                                isDone 
                                  ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/30' 
                                  : isCurrent 
                                  ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30' 
                                  : 'bg-white/10 text-slate-400'
                              }`}>
                                {isDone ? 'Completed' : isCurrent ? 'Under Review' : 'Upcoming'}
                              </span>
                            </div>
                            <h4 className="text-sm font-black text-white font-heading">{step.title}</h4>
                            <p className="text-[11px] text-purple-200 font-medium mt-0.5">{step.subtitle}</p>
                            <p className="text-[10px] text-slate-300 mt-1.5 leading-relaxed font-normal">{step.desc}</p>
                          </div>
                        );
                      })}
                    </div>


                    {/* Repeat Borrower Fast-Track Guarantee Pill */}
                    <div className="mt-6 p-3.5 rounded-2xl bg-white/[0.05] border border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 text-slate-300">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span><strong>Fast-Track Repeat Borrower Policy:</strong> Telecaller calls &amp; physical verification waived. Pre-verified KYC &amp; bank details re-used.</span>
                      </div>
                      <span className="text-[11px] font-mono text-amber-300 font-bold">Estimated Underwriting: &lt; 2 Hours</span>
                    </div>
                  </div>

                </div>
              </div>
            )}

            {/* 2. PREVIOUS LOAN SETTLEMENT SUMMARY (If borrower had a past closed loan or current reloan cycle) */}
            {(closedLoan || isLoanClosed || isReloanCase) && (
              <div className="rounded-[2rem] bg-white p-6 sm:p-7 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0 shadow-sm">
                    <ShieldCheck className="w-6 h-6 text-emerald-600" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase tracking-wider font-display">
                        100% Repaid &bull; Fully Settled &bull; Zero Active Dues
                      </span>
                      <span className="text-xs font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200">
                        Loan ID: <strong className="text-slate-900">{closedAccountNo || (closedLoan?.id ? `FL-LN-${closedLoan.id}` : 'FL-PREV-LOAN')}</strong>
                      </span>
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-slate-900 mt-1 font-heading">
                      Previous Loan Facility Settled in Full
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 mt-1 text-xs text-slate-600 font-medium">
                      <span>Principal: <strong className="text-slate-900 font-num">₹{closedPrincipal.toLocaleString('en-IN')}</strong></span>
                      <span>&bull;</span>
                      <span>Disbursed: <strong className="text-slate-800">{closedDisbursedDate}</strong></span>
                      <span>&bull;</span>
                      <span>Matured: <strong className="text-slate-800">{closedDueDate}</strong></span>
                      <span>&bull;</span>
                      <span>Paid: <strong className="text-emerald-700 font-num font-bold">₹{closedTotalPaid.toLocaleString('en-IN')}</strong></span>
                      <span>&bull;</span>
                      <span>Settled: <strong className="text-slate-900">{closedDate}</strong></span>
                      <span>&bull;</span>
                      <span className="text-emerald-700 font-bold">CIBIL Cleared</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
                  <button
                    onClick={() => setActiveTab('repayments')}
                    className="px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs transition-colors cursor-pointer font-display flex items-center gap-1.5"
                  >
                    <Receipt className="w-4 h-4 text-emerald-600" />
                    <span>View Full Ledger</span>
                  </button>
                </div>
              </div>
            )}

            {/* 3. HERO ACTIVE LOAN CARD (Only when active disbursed loan facility is actively running) */}
            {hasActiveDisbursedLoan && (
              <div className="relative overflow-hidden rounded-[2.25rem] bg-gradient-to-br from-[#040b29] via-[#0d163d] to-[#1f0e38] text-white p-7 sm:p-9 shadow-2xl border border-white/12">
                
                {/* Radial ambient glow orbs */}
                <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-brand-500/20 rounded-full blur-[120px] pointer-events-none -mr-32 -mt-32"></div>
                <div className="absolute bottom-0 left-0 w-[450px] h-[450px] bg-indigo-500/15 rounded-full blur-[100px] pointer-events-none -ml-28 -mb-28"></div>

                <div className="relative z-10">
                  
                  {/* Card Top Row: EMV Chip & Contactless Pay & Badges */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/10">
                    <div className="flex items-center gap-4">
                      {/* Gold EMV Chip graphic */}
                      <div className="w-12 h-9 rounded-lg chip-gold flex items-center justify-center p-1 relative shadow-md">
                        <div className="w-full h-full border border-amber-900/40 rounded-sm grid grid-cols-2 gap-0.5 opacity-60"></div>
                        <span className="absolute right-1 text-[8px] font-mono text-amber-950 font-bold">EMV</span>
                      </div>

                      <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-black border backdrop-blur-md bg-emerald-400/20 text-emerald-300 border-emerald-400/30 font-display">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                            ACTIVE LOAN ACCOUNT
                          </span>
                          <span className="text-xs font-mono font-bold text-slate-300 tracking-wider">#{loanAccountNo}</span>
                          {loan.reloan_cycle && (
                            <span className="px-2 py-0.5 rounded-md bg-teal-500/30 text-purple-200 text-[10px] font-mono font-bold border border-purple-400/30">
                              {loan.reloan_cycle}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-300 mt-1.5 font-medium">
                          Disbursed on {disbursalDateStr} &bull; Bullet Repayment &bull; 0% Foreclosure Penalty
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => handleInitiateCashfreePayment(finalPayableNow)}
                        disabled={paymentProcessing}
                        className="px-6 py-3 rounded-2xl font-black text-xs uppercase tracking-wider text-slate-950 bg-gradient-to-r from-emerald-400 via-teal-300 to-emerald-400 hover:opacity-95 shadow-lg shadow-emerald-400/20 transition-all flex items-center gap-2 cursor-pointer font-display disabled:opacity-60"
                      >
                        {paymentProcessing ? <RefreshCw className="w-4 h-4 animate-spin text-slate-950" /> : <Zap className="w-4 h-4 fill-slate-950" />}
                        <span>Pay Now &bull; ₹{finalPayableNow.toLocaleString('en-IN')}</span>
                      </button>
                    </div>
                  </div>

                  {/* Core Metrics Grid */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 mt-7">
                    
                    {/* 1. Total Outstanding */}
                    <div className="bg-white/[0.07] backdrop-blur-md rounded-2xl p-5 border border-white/10 hover:border-white/20 transition-all">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold tracking-wider uppercase text-slate-300 block font-display">Total Outstanding</span>
                        {isWaiverActive && (
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-emerald-400 text-slate-950 font-display">
                            -₹{activeWaiverAmount.toLocaleString('en-IN')} Waiver
                          </span>
                        )}
                      </div>
                      <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white font-num mt-1 tracking-tight flex items-baseline gap-2 flex-wrap">
                        <span>₹{finalPayableNow.toLocaleString('en-IN')}</span>
                        {isWaiverActive && (
                          <span className="text-sm sm:text-base font-bold text-slate-400 line-through font-num">
                            ₹{originalOutstandingAmount.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-emerald-400 font-semibold mt-1.5 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isWaiverActive
                          ? `1-Hr Waiver Active (Expires in ${formatWaiverTimer(waiverSecondsLeft)})`
                          : (elapsedDays === 0
                            ? `₹${principalAmount.toLocaleString('en-IN')} Principal (Disbursal Day • 0% ROI)`
                            : `₹${principalAmount.toLocaleString('en-IN')} Principal + ₹${accruedInterestTillToday.toLocaleString('en-IN')} ROI (Day ${elapsedDays} of ${tenureDays})`)}
                      </span>
                    </div>

                    {/* 2. Disbursed Principal */}
                    <div className="bg-white/[0.07] backdrop-blur-md rounded-2xl p-5 border border-white/10 hover:border-white/20 transition-all">
                      <span className="text-[11px] font-extrabold tracking-wider uppercase text-slate-300 block font-display">Disbursed Principal</span>
                      <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white font-num mt-1 tracking-tight">
                        ₹{principalAmount.toLocaleString('en-IN')}
                      </div>
                      <span className="text-[11px] text-purple-300 font-semibold mt-1.5 inline-flex items-center gap-1">
                        <Landmark className="w-3.5 h-3.5" /> Credited to Bank
                      </span>
                    </div>

                    {/* 3. Due Date & Countdown */}
                    <div className="bg-white/[0.07] backdrop-blur-md rounded-2xl p-5 border border-white/10 hover:border-white/20 transition-all">
                      <span className="text-[11px] font-extrabold tracking-wider uppercase text-slate-300 block font-display">Repayment Due Date</span>
                      <div className="text-xl sm:text-2xl lg:text-3xl font-black text-amber-300 font-num mt-1 tracking-tight">
                        {dueDateStr}
                      </div>
                      <span className="text-[11px] font-bold text-amber-200 mt-1.5 inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {isOverdue ? `Overdue by ${overdueDays} days` : `Due in ${daysRemaining} days`}
                      </span>
                    </div>

                    {/* 4. Daily ROI & Term */}
                    <div className="bg-white/[0.07] backdrop-blur-md rounded-2xl p-5 border border-white/10 hover:border-white/20 transition-all">
                      <span className="text-[11px] font-extrabold tracking-wider uppercase text-slate-300 block font-display">Daily ROI &amp; Term</span>
                      <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-purple-300 font-num mt-1 tracking-tight">
                        {dailyRoiDisplay}
                      </div>
                      <span className="text-[11px] text-slate-300 font-semibold mt-1.5 inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {tenureDays} Days Bullet Term
                      </span>
                    </div>

                  </div>

                  {/* Repayment Progress Bar */}
                  <div className="mt-7 pt-6 border-t border-white/10">
                    <div className="flex items-center justify-between text-xs text-slate-300 mb-2.5 font-medium">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-brand-400" />
                        Repayment Status
                      </span>
                      <span className="font-bold text-white font-num">
                        {totalPaid > 0 ? `₹${totalPaid.toLocaleString('en-IN')} Paid of ₹${totalPayable.toLocaleString('en-IN')}` : 'Upcoming Bullet Repayment'}
                      </span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-white/10 overflow-hidden p-0.5 border border-white/5">
                      <div 
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-brand-500 to-purple-400 transition-all duration-500"
                        style={{ width: `${Math.min(100, Math.max(12, (totalPaid / totalPayable) * 100))}%` }}
                      ></div>
                    </div>
                  </div>

                </div>
              </div>
            )}

            {/* Limit Booster & Credit Speedometer */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Pre-Approved Limit Booster Banner or Reloan In-Underwriting Banner */}
              {hasPendingReloan ? (
                <div className="lg:col-span-2 rounded-[2rem] p-7 bg-gradient-to-r from-[#170830] via-[#2f0d46] to-[#0c0419] text-white shadow-xl relative overflow-hidden flex flex-col justify-between border border-purple-500/30">
                  <div className="absolute -right-12 -bottom-12 w-64 h-64 bg-teal-500/20 rounded-full blur-3xl pointer-events-none"></div>
                  
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <span className="px-3 py-1 rounded-full bg-purple-400/20 text-purple-200 border border-purple-400/30 text-[10px] font-black uppercase tracking-wider font-display flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
                        Fast-Track Reloan In Underwriting ({reloanCycle})
                      </span>
                      <span className="text-xs font-mono font-bold text-purple-200">
                        App Ref: {applicationRef}
                      </span>
                    </div>
                    <h3 className="text-xl sm:text-2xl lg:text-3xl font-black text-white font-heading tracking-tight">
                      Application Under Fast-Track Credit Review
                    </h3>
                    <p className="text-xs sm:text-sm text-purple-100/90 mt-2 max-w-xl leading-relaxed font-medium">
                      {reloanStageInfo.desc} Telecaller screening and physical KYC verification are waived as a VIP repeat borrower.
                    </p>
                  </div>

                  <div className="flex items-center gap-3 mt-6 flex-wrap">
                    <div className="px-4 py-2.5 rounded-xl bg-white/10 border border-white/15 text-white font-display text-xs font-bold flex items-center gap-2">
                      <span>Requested Limit: <strong className="text-emerald-300 font-mono">₹{reloanReqAmount.toLocaleString('en-IN')}</strong></span>
                    </div>
                    <div className="px-4 py-2.5 rounded-xl bg-teal-500/20 border border-purple-400/30 text-purple-200 font-display text-xs font-bold flex items-center gap-2">
                      <span>Department: <strong className="text-amber-300">{reloanStageInfo.department}</strong></span>
                    </div>
                    {onRefresh && (
                      <button
                        onClick={() => onRefresh()}
                        className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white font-display text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-purple-300" />
                        <span>Refresh Stage</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : isLoanClosed ? (
                <div className="lg:col-span-2 rounded-[2rem] p-7 bg-gradient-to-r from-[#15052b] via-[#2d0943] to-[#0d031c] text-white shadow-xl relative overflow-hidden flex flex-col justify-between border border-purple-500/20">
                  <div className="absolute -right-12 -bottom-12 w-64 h-64 bg-brand-500/20 rounded-full blur-3xl pointer-events-none"></div>
                  
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow-sm font-display">
                        ⭐ VIP Repeat Borrower
                      </span>
                      <span className="text-xs text-purple-200 font-bold font-display">
                        Reloan Cycle {reloanCycle} Unlocked
                      </span>
                    </div>
                    <h3 className="text-xl sm:text-2xl lg:text-3xl font-black text-white font-heading tracking-tight">
                      Pre-Approved Reloan Ready: ₹{preApprovedReloanLimit.toLocaleString('en-IN')}
                    </h3>
                    <p className="text-xs sm:text-sm text-purple-100/90 mt-2 max-w-xl leading-relaxed font-medium">
                      Your previous loan has been 100% settled. Apply for your instant Reloan ({reloanCycle}) now — all your verified KYC documents are saved, requiring only your desired amount, employment confirmation, 2 emergency references, and live selfie for instant Credit approval!
                    </p>
                  </div>

                  <div className="flex items-center gap-3 mt-6 flex-wrap">
                    <button
                      onClick={() => setShowReloanModal(true)}
                      className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-300 text-slate-950 font-black text-xs hover:opacity-95 transition-all shadow-md cursor-pointer font-display flex items-center gap-2"
                    >
                      <Sparkles className="w-4 h-4 fill-slate-950" />
                      <span>Claim ₹{preApprovedReloanLimit.toLocaleString('en-IN')} Reloan ({reloanCycle}) Now →</span>
                    </button>
                    <span className="text-xs text-purple-200 font-medium">&bull; Instant 60-second reloan activation</span>
                  </div>
                </div>
              ) : (
                <div className="lg:col-span-2 rounded-[2rem] p-7 bg-gradient-to-r from-[#15052b] via-[#2d0943] to-[#0d031c] text-white shadow-xl relative overflow-hidden flex flex-col justify-between border border-purple-500/20">
                  <div className="absolute -right-12 -bottom-12 w-64 h-64 bg-brand-500/20 rounded-full blur-3xl pointer-events-none"></div>
                  
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow-sm font-display">
                        ⭐ VIP Repeat Borrower
                      </span>
                      <span className="text-xs text-purple-200 font-bold font-display">
                        Higher Limit Upgrade Unlocked
                      </span>
                    </div>
                    <h3 className="text-xl sm:text-2xl lg:text-3xl font-black text-white font-heading tracking-tight">
                      Upgrade to ₹{nextLoanLimit.toLocaleString('en-IN')} Instant Loan Limit
                    </h3>
                    <p className="text-xs sm:text-sm text-purple-100/90 mt-2 max-w-xl leading-relaxed font-medium">
                      Repay your current loan on or before {dueDateStr} to automatically unlock a pre-approved loan limit of ₹{nextLoanLimit.toLocaleString('en-IN')} with zero fresh KYC verification and instant disbursal.
                    </p>
                  </div>

                  <div className="flex items-center gap-3 mt-6 flex-wrap">
                    <button
                      onClick={() => setActiveTab('repayments')}
                      className="px-5 py-2.5 rounded-xl bg-white text-brand-700 font-black text-xs hover:bg-teal-50 transition-colors shadow-md cursor-pointer font-display"
                    >
                      Calculate Foreclosure Savings (Save ₹{dynamicSavings.toLocaleString('en-IN')})
                    </button>
                    <span className="text-xs text-purple-200 font-medium">&bull; Instant 60-second reloan activation</span>
                  </div>
                </div>
              )}

              {/* Credit Score Speedometer Widget */}
              <div className="rounded-[2rem] p-6 bg-white border border-slate-200 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 font-display">
                      <TrendingUp className="w-4 h-4 text-brand-600" />
                      Bureau Score
                    </span>
                    <span className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full font-display ${
                      hasCibilScore ? 'text-emerald-700 bg-emerald-50 border border-emerald-200' : 'text-slate-600 bg-slate-100 border border-slate-200'
                    }`}>
                      {hasCibilScore ? 'CIBIL Live' : 'Bureau Linked'}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 mt-5">
                    <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-slate-900 to-purple-950 text-white flex flex-col items-center justify-center font-black shadow-md shrink-0 border border-purple-500/20">
                      <span className="text-2xl font-num font-black leading-none">{displayCibilScore}</span>
                      <span className="text-[10px] text-emerald-300 font-bold uppercase tracking-wider mt-1 font-display">CIBIL</span>
                    </div>
                    <div>
                      <div className="text-base font-black text-slate-900 font-heading">{scoreCategory}</div>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed font-medium">
                        {hasCibilScore
                          ? 'On-time repayments are directly reported to TransUnion CIBIL, Equifax, and Experian.'
                          : 'Live reporting active. On-time repayments directly build and boost your CIBIL score.'}
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => setActiveTab('credit')}
                  className="mt-5 w-full py-2.5 rounded-xl text-xs font-bold text-brand-700 bg-teal-50 hover:bg-purple-100 transition-colors flex items-center justify-center gap-1 cursor-pointer font-display"
                >
                  <span>Detailed Bureau Report Analysis</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

            </div>

            {/* 2-COLUMN CARDS: Bank Account & Support Desk */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* 1. Linked Bank Account */}
              <div className="rounded-[2rem] bg-white p-6 border border-slate-200 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 font-display">
                      <BankLogo bankName={bankNameDisplay} ifscCode={bankIfscDisplay} variant="icon" />
                      Disbursement Bank
                    </span>
                    <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border font-display ${
                      isBankVerified 
                        ? 'text-emerald-700 bg-emerald-50 border-emerald-200' 
                        : 'text-amber-700 bg-amber-50 border-amber-200'
                    }`}>
                      {isBankVerified ? 'Verified' : 'Verification in Progress'}
                    </span>
                  </div>

                  <div className="mt-4 space-y-2.5 text-xs">
                    <div className="flex justify-between items-center py-1 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">Bank Name</span>
                      <div className="flex items-center gap-2">
                        <BankLogo bankName={bankNameDisplay} ifscCode={bankIfscDisplay} variant="icon" />
                        <span className="font-bold text-slate-900">{bankNameDisplay}</span>
                      </div>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">Account Number</span>
                      <span className="font-bold text-slate-900 font-mono">{bankAccountMasked}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">IFSC Code</span>
                      <span className="font-bold text-slate-900 font-mono">{bankIfscDisplay}</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-slate-500 font-medium">Account Holder</span>
                      <span className="font-bold text-slate-900">{bankHolderDisplay}</span>
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => setActiveTab('bank')}
                  className="mt-5 w-full py-2.5 rounded-xl text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors text-center cursor-pointer font-display"
                >
                  Manage Auto-Debit (e-Mandate)
                </button>
              </div>

              {/* 2. 24/7 Relationship Desk */}
              <div className="rounded-[2rem] bg-white p-6 border border-slate-200 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 font-display">
                      <PhoneCall className="w-4 h-4 text-emerald-600" />
                      Borrower Support
                    </span>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1 font-display">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Online
                    </span>
                  </div>

                  <div className="mt-4 flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#042f2e] to-[#0d9488] text-white flex items-center justify-center font-black text-base shadow-sm font-heading">
                      FL
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">Friendly Salary Priority Support</h4>
                      <p className="text-[11px] text-slate-500">Dedicated Loan Relationship Manager</p>
                      <p className="text-[10px] text-emerald-600 font-semibold mt-0.5">Mon - Sun &bull; 10:00 AM - 07:00 PM</p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mt-5">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="py-2.5 px-3 rounded-xl text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 transition-colors flex items-center justify-center gap-1.5 cursor-pointer font-display"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-600" />
                    <span>WhatsApp</span>
                  </a>
                  <button
                    onClick={() => setShowSupportModal(true)}
                    className="py-2.5 px-3 rounded-xl text-xs font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 transition-colors flex items-center justify-center gap-1 cursor-pointer font-display"
                  >
                    <span>Raise Query</span>
                  </button>
                </div>
              </div>

            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* --- TAB 2: REPAYMENTS & FORECLOSURE CALCULATOR                             */}
        {/* ========================================================================= */}
        {activeTab === 'repayments' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            
            {hasActiveDisbursedLoan ? (
              <>
                {/* Interactive Early Foreclosure Calculator */}
                <div className="rounded-[2.25rem] p-7 bg-gradient-to-br from-emerald-950 via-teal-900 to-slate-950 text-white shadow-2xl border border-emerald-500/30 relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-500/10 rounded-full blur-[90px] pointer-events-none"></div>

                  <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
                    <div className="space-y-3 max-w-xl">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-400/20 text-emerald-300 text-xs font-bold border border-emerald-400/30 font-display">
                        <Percent className="w-3.5 h-3.5" />
                        <span>INTERACTIVE FORECLOSURE SAVINGS CALCULATOR</span>
                      </div>
                      <h3 className="text-2xl sm:text-3xl font-black font-heading text-white tracking-tight">
                        Pre-Close Early &amp; Save ₹{dynamicSavings.toLocaleString('en-IN')} in Daily ROI
                      </h3>
                      <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed font-medium">
                        Friendly Salary charges daily interest only for the exact days you use the funds. Move the slider below to see how much you save by settling earlier!
                      </p>

                      {/* Interactive Slider */}
                      <div className="pt-4">
                        <div className="flex items-center justify-between text-xs font-bold text-emerald-200 mb-2 font-display">
                          <span>Repay Today ({daysRemaining} days early)</span>
                          <span>Repay on Maturity ({dueDateStr})</span>
                        </div>
                        <input 
                          type="range"
                          min="0"
                          max={daysRemaining}
                          value={foreclosureDays}
                          onChange={(e) => setForeclosureDays(Number(e.target.value))}
                          className="w-full h-2.5 bg-white/20 rounded-lg appearance-none cursor-pointer accent-emerald-400"
                        />
                        <div className="flex items-center justify-between text-[11px] text-slate-300 mt-2 font-mono">
                          <span>Foreclose in: <strong>{foreclosureDays === 0 ? 'Today' : `${foreclosureDays} Days`}</strong></span>
                          <span>Days Saved: <strong>{savedDays} Days</strong></span>
                        </div>
                      </div>
                    </div>

                    {/* Live Calculated Foreclosure Card */}
                    <div className="bg-white/10 backdrop-blur-xl rounded-3xl p-6 border border-white/20 text-center shrink-0 w-full lg:w-72 shadow-xl">
                      <span className="text-[10px] font-extrabold tracking-wider uppercase text-emerald-300 block font-display">Settlement Amount</span>
                      <div className="text-3xl font-black text-white font-num mt-1">
                        ₹{dynamicPayableAmount.toLocaleString('en-IN')}
                      </div>
                      <div className="mt-2 text-xs font-bold text-emerald-400 bg-emerald-400/10 py-1 px-3 rounded-full inline-block font-display">
                        You Save ₹{dynamicSavings.toLocaleString('en-IN')}
                      </div>

                      <button
                        onClick={() => handleInitiateCashfreePayment(dynamicPayableAmount, 'foreclosure')}
                        disabled={paymentProcessing}
                        className="mt-5 w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-300 text-slate-950 font-black text-xs uppercase tracking-wider hover:opacity-95 transition-all shadow-lg cursor-pointer font-display disabled:opacity-60 flex items-center justify-center gap-2"
                      >
                        {paymentProcessing ? <RefreshCw className="w-4 h-4 animate-spin text-slate-950" /> : <Lock className="w-4 h-4" />}
                        <span>Pay ₹{dynamicPayableAmount.toLocaleString('en-IN')} via Cashfree</span>
                      </button>
                      <p className="text-[10px] text-slate-300 mt-2 font-medium">0% Prepayment Penalty Guaranteed</p>
                    </div>
                  </div>
                </div>

                {/* Custom Partial Repayment Card */}
                <div className="rounded-[2rem] bg-white p-6 sm:p-7 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#0d9488] bg-teal-50 px-3 py-1 rounded-full border border-teal-200">
                      Partial Installment Payment
                    </span>
                    <h3 className="text-base font-black text-slate-900 mt-2 font-heading">
                      Make a Custom Partial Repayment
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 font-medium">
                      Enter any amount to directly reduce your outstanding balance via Cashfree PG.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto">
                    <div className="relative flex-1 sm:w-56">
                      <span className="absolute left-4 top-3 text-slate-400 font-bold text-sm">₹</span>
                      <input
                        type="number"
                        placeholder="Enter amount (Min ₹1)"
                        value={customPayAmount}
                        onChange={(e) => setCustomPayAmount(e.target.value)}
                        className="w-full pl-9 pr-4 py-2.5 text-sm font-bold rounded-2xl border border-slate-300 focus:border-[#0d9488] focus:ring-2 focus:ring-[#0d9488]/20 outline-none font-num"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={paymentProcessing || !customPayAmount || Number(customPayAmount) < 1}
                      onClick={() => handleInitiateCashfreePayment(Number(customPayAmount), 'custom_partial')}
                      className="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-[#0d9488] text-white font-extrabold text-xs uppercase tracking-wider hover:opacity-95 transition-all shadow-md shadow-[#0d9488]/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 font-display shrink-0"
                    >
                      {paymentProcessing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                      <span>Pay via Cashfree</span>
                    </button>
                  </div>
                </div>

                {/* Active Installment Dues Table */}
                <div className="rounded-[2rem] bg-white p-6 sm:p-7 border border-slate-200 shadow-xs">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2 font-display">
                      <Calendar className="w-4 h-4 text-brand-600" />
                      Active Installment Schedule
                    </h3>
                    <span className="text-xs font-extrabold text-amber-800 bg-amber-50 border border-amber-200 px-3.5 py-1 rounded-full font-display">
                      Due in {daysRemaining} Days
                    </span>
                  </div>

                  <div className="mt-5 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] font-extrabold text-slate-400 uppercase tracking-wider font-display">
                          <th className="pb-3.5">Installment</th>
                          <th className="pb-3.5">Due Date</th>
                          <th className="pb-3.5">Principal Due</th>
                          <th className="pb-3.5">Accrued ROI ({dailyRoiDisplay})</th>
                          <th className="pb-3.5">Overdue Penalties</th>
                          <th className="pb-3.5">Current Payable</th>
                          <th className="pb-3.5">Status</th>
                          <th className="pb-3.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <tr className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-4 font-bold text-slate-900">Installment #1 (Bullet)</td>
                          <td className="py-4 font-semibold text-slate-700">{dueDateStr}</td>
                          <td className="py-4 font-semibold text-slate-700 font-num">₹{principalAmount.toLocaleString('en-IN')}</td>
                          <td className="py-4 font-semibold text-slate-700 font-num">
                            ₹{accruedInterestTillToday.toLocaleString('en-IN')}{' '}
                            <span className="text-[10px] text-slate-400 font-normal">
                              {elapsedDays === 0 ? '(Disbursal Day)' : `(${elapsedDays}d)`}
                            </span>
                          </td>
                          <td className="py-4 font-semibold text-slate-700 font-num">{penalFee > 0 ? `₹${penalFee.toLocaleString('en-IN')}` : '₹0'}</td>
                          <td className="py-4 font-black text-slate-900 text-sm font-num">₹{finalPayableNow.toLocaleString('en-IN')}</td>
                          <td className="py-4">
                            <span className={`inline-flex items-center px-3 py-1 rounded-full text-[10px] font-extrabold font-display ${
                              isOverdue ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {isOverdue ? 'OVERDUE' : 'ACTIVE'}
                            </span>
                          </td>
                          <td className="py-4 text-right">
                            <button
                              onClick={() => handleInitiateCashfreePayment(finalPayableNow)}
                              disabled={paymentProcessing}
                              className="px-4 py-2 rounded-xl text-xs font-black text-white bg-brand-600 hover:bg-brand-700 transition-colors cursor-pointer shadow-xs font-display disabled:opacity-60 flex items-center gap-1.5"
                            >
                              {paymentProcessing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                              <span>Pay EMI Now</span>
                            </button>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Comprehensive Previous Loan Facility Settlement Statement & Zero Active Dues Ledger (Friendly Salary Brand Theme) */}
                <div className="rounded-[2.25rem] p-6 sm:p-8 bg-gradient-to-br from-[#0c1017] via-[#1a0f2e] to-[#2a0b38] text-white shadow-2xl border border-purple-500/30 relative overflow-hidden space-y-6">
                  {/* Friendly Salary Ambient Glow Orbs */}
                  <div className="absolute top-0 right-0 w-96 h-96 bg-brand-500/15 rounded-full blur-[110px] pointer-events-none"></div>
                  <div className="absolute bottom-0 left-0 w-80 h-80 bg-indigo-500/10 rounded-full blur-[90px] pointer-events-none"></div>

                  <div className="relative z-10 space-y-6">
                    {/* Header Row */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-white/10">
                      <div className="flex items-center gap-4">
                        <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-purple-500/25 to-brand-500/25 border border-purple-400/40 text-purple-200 flex items-center justify-center shrink-0 shadow-lg shadow-purple-950/50">
                          <ShieldCheck className="w-7 h-7 text-emerald-400" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-3 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 text-[10px] font-black uppercase tracking-wider font-display border border-emerald-400/30">
                              100% Fully Settled &bull; Closed
                            </span>
                            <span className="text-xs font-mono font-bold text-slate-200 flex items-center gap-1.5 bg-white/10 px-2.5 py-0.5 rounded-lg border border-white/15">
                              <span>Loan ID:</span>
                              <strong className="text-white font-mono">{closedAccountNo || (closedLoan?.id ? `FL-LN-${closedLoan.id}` : 'FL-PREV-LOAN')}</strong>
                              <button
                                onClick={() => handleCopy(closedAccountNo || (closedLoan?.id ? `FL-LN-${closedLoan.id}` : 'FL-PREV-LOAN'), 'acc')}
                                className="text-slate-400 hover:text-purple-300 transition-colors cursor-pointer ml-0.5"
                                title="Copy Loan ID"
                              >
                                {copiedAcc ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                              </button>
                            </span>
                          </div>
                          <h3 className="text-xl sm:text-2xl lg:text-3xl font-black text-white mt-1.5 font-heading tracking-tight">
                            Previous Loan Facility Settled in Full
                          </h3>
                          <p className="text-xs text-slate-300 mt-1 font-medium">
                            Disbursed on <strong className="text-white">{closedDisbursedDate}</strong> &bull; Matured on <strong className="text-white">{closedDueDate}</strong> &bull; Cleared on <strong className="text-emerald-300">{closedDate}</strong>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-start lg:self-auto flex-wrap">
                        <div className="px-4.5 py-2 rounded-2xl bg-black/40 backdrop-blur-md border border-white/15 text-right shrink-0">
                          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block font-display">Active Balance Due</span>
                          <span className="text-2xl font-black text-emerald-400 font-num">₹0.00</span>
                        </div>
                      </div>
                    </div>

                    {/* 4 Core Lifecycle & Financial Metric Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                      {/* Card 1: Origination & Disbursal */}
                      <div className="bg-white/[0.04] hover:bg-white/[0.07] backdrop-blur-md rounded-2xl p-4 border border-white/10 hover:border-purple-400/30 transition-all flex flex-col justify-between">
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-purple-300 block font-display">1. Disbursed Principal</span>
                          <div className="text-2xl font-black text-white font-num mt-1">₹{closedPrincipal.toLocaleString('en-IN')}</div>
                        </div>
                        <div className="mt-2.5 pt-2 border-t border-white/10 text-[11px] text-slate-300 space-y-0.5">
                          <div className="flex justify-between">
                            <span>Disbursed On:</span>
                            <strong className="text-white">{closedDisbursedDate}</strong>
                          </div>
                          <div className="flex justify-between text-[10px] text-slate-400">
                            <span>Tenure &amp; ROI:</span>
                            <span>{closedTenureDays}D &bull; {closedRoiDisplay}</span>
                          </div>
                        </div>
                      </div>

                      {/* Card 2: Scheduled Maturity & Contractual Due */}
                      <div className="bg-white/[0.04] hover:bg-white/[0.07] backdrop-blur-md rounded-2xl p-4 border border-white/10 hover:border-purple-400/30 transition-all flex flex-col justify-between">
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 block font-display">2. Due on Maturity Date</span>
                          <div className="text-2xl font-black text-white font-num mt-1">₹{closedTotalScheduledPayable.toLocaleString('en-IN')}</div>
                        </div>
                        <div className="mt-2.5 pt-2 border-t border-white/10 text-[11px] text-slate-300 space-y-0.5">
                          <div className="flex justify-between">
                            <span>Maturity Date:</span>
                            <strong className="text-amber-300">{closedDueDate}</strong>
                          </div>
                          <div className="flex justify-between text-[10px] text-slate-400">
                            <span>30-Day Interest:</span>
                            <span>₹{closedTotalTermInterest.toLocaleString('en-IN')}</span>
                          </div>
                        </div>
                      </div>

                      {/* Card 3: Pay Date Accrual & Duration */}
                      <div className="bg-white/[0.04] hover:bg-white/[0.07] backdrop-blur-md rounded-2xl p-4 border border-white/10 hover:border-purple-400/30 transition-all flex flex-col justify-between">
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-teal-300 block font-display">3. Settlement &amp; Accrual</span>
                          <div className="text-2xl font-black text-emerald-300 font-num mt-1">{closedDate}</div>
                        </div>
                        <div className="mt-2.5 pt-2 border-t border-white/10 text-[11px] text-slate-300 space-y-0.5">
                          <div className="flex justify-between">
                            <span>Duration Elapsed:</span>
                            <strong className="text-emerald-300">{closedDaysElapsed === 0 ? '0 Days (Same Day)' : `${closedDaysElapsed} ${closedDaysElapsed === 1 ? 'Day' : 'Days'}`}</strong>
                          </div>
                          <div className="flex justify-between text-[10px] text-slate-400">
                            <span>Accrued Interest:</span>
                            <span>₹{closedAccruedInterestAtPayment.toLocaleString('en-IN')} (Next-day rule)</span>
                          </div>
                        </div>
                      </div>

                      {/* Card 4: Waiver & Final Settlement Paid */}
                      <div className="bg-white/[0.04] hover:bg-white/[0.07] backdrop-blur-md rounded-2xl p-4 border border-white/10 hover:border-purple-400/30 transition-all flex flex-col justify-between">
                        <div>
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-300 block font-display">4. Total Amount Paid</span>
                          <div className="text-2xl font-black text-emerald-400 font-num mt-1">₹{closedTotalPaid.toLocaleString('en-IN')}</div>
                        </div>
                        <div className="mt-2.5 pt-2 border-t border-white/10 text-[11px] text-slate-300 space-y-0.5">
                          <div className="flex justify-between">
                            <span>Rebate / Waiver:</span>
                            <strong className="text-emerald-300">{closedWaiverAmount > 0 ? `₹${closedWaiverAmount.toLocaleString('en-IN')}` : '₹0 (0% Penalty)'}</strong>
                          </div>
                          <div className="flex justify-between text-[10px] text-slate-400">
                            <span>Credit Bureau:</span>
                            <span className="text-emerald-300 font-bold">CLEARED (CIBIL)</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Pixel-Perfect Aligned 2-Column Responsive Statement Breakdown */}
                    <div className="bg-black/35 backdrop-blur-md rounded-2xl p-5 border border-white/10 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/10">
                        <div className="flex items-center gap-2">
                          <Receipt className="w-4 h-4 text-brand-400" />
                          <h4 className="text-xs font-black uppercase tracking-wider text-white font-display">
                            Detailed A-to-Z Closed Facility Statement &amp; Ledger
                          </h4>
                        </div>
                        <span className="text-[11px] font-mono text-emerald-300 font-bold bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                          100% Repaid &bull; Zero Outstanding
                        </span>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* Section 1: Facility Terms & Contractual Schedule */}
                        <div className="bg-white/[0.03] rounded-xl border border-white/10 divide-y divide-white/10 overflow-hidden">
                          <div className="px-4 py-2.5 bg-white/[0.04] text-[11px] font-bold uppercase tracking-wider text-purple-300 font-display flex items-center justify-between">
                            <span>1. Facility Terms &amp; Schedule</span>
                            <span className="text-[10px] text-slate-400 font-normal">Origination &bull; Maturity</span>
                          </div>
                          <div className="flex items-center justify-between px-4 py-2.5 hover:bg-white/[0.02] text-xs">
                            <span className="text-slate-400 font-medium">Loan Account Number</span>
                            <span className="font-mono font-bold text-white tracking-wide">{closedAccountNo || (closedLoan?.id ? `FL-LN-${closedLoan.id}` : 'FL-PREV-LOAN')}</span>
                          </div>
                          <div className="flex items-center justify-between px-4 py-2.5 hover:bg-white/[0.02] text-xs">
                            <span className="text-slate-400 font-medium">Disbursed Principal</span>
                            <span className="font-num font-bold text-white text-sm">₹{closedPrincipal.toLocaleString('en-IN')}</span>
                          </div>
                          <div className="flex items-center justify-between px-4 py-2.5 hover:bg-white/[0.02] text-xs">
                            <span className="text-slate-400 font-medium">Disbursal Date (Start)</span>
                            <span className="font-medium text-white">{closedDisbursedDate}</span>
                          </div>
                          <div className="flex items-center justify-between px-4 py-2.5 hover:bg-white/[0.02] text-xs">
                            <span className="text-slate-400 font-medium">Scheduled Maturity (Due Date)</span>
                            <span className="font-medium text-white">{closedDueDate} ({closedTenureDays} Days Bullet Term)</span>
                          </div>
                          <div className="flex items-center justify-between px-4 py-2.5 hover:bg-white/[0.02] text-xs">
                            <span className="text-slate-400 font-medium">Daily Interest Rate (ROI)</span>
                            <span className="font-bold text-amber-300">{closedRoiDisplay} (30% / month)</span>
                          </div>
                          <div className="flex items-center justify-between px-4 py-2.5 hover:bg-white/[0.02] text-xs">
                            <span className="text-slate-400 font-medium">Total Contractual Due (at Maturity)</span>
                            <span className="font-num font-bold text-white text-sm">₹{closedTotalScheduledPayable.toLocaleString('en-IN')}</span>
                          </div>
                        </div>

                        {/* Section 2: Settlement & Clearance Ledger */}
                        <div className="bg-white/[0.03] rounded-xl border border-white/10 divide-y divide-white/10 overflow-hidden">
                          <div className="px-4 py-2.5 bg-white/[0.04] text-[11px] font-bold uppercase tracking-wider text-emerald-300 font-display flex items-center justify-between">
                            <span>2. Settlement &amp; Clearance Ledger</span>
                            <span className="text-[10px] text-emerald-400 font-normal">Next-day ROI &bull; 0% Penalty</span>
                          </div>
                          <div className="flex items-center justify-between px-4 py-2.5 hover:bg-white/[0.02] text-xs">
                            <span className="text-slate-400 font-medium">Actual Payment &amp; Closure Date</span>
                            <span className="font-bold text-emerald-300">{closedDate} ({closedDaysElapsed === 0 ? '0 Days Elapsed • Same Day' : `${closedDaysElapsed} ${closedDaysElapsed === 1 ? 'Day' : 'Days'} Elapsed`})</span>
                          </div>
                          <div className="flex items-center justify-between px-4 py-2.5 hover:bg-white/[0.02] text-xs">
                            <span className="text-slate-400 font-medium">Accrued Interest till Pay Date</span>
                            <span className="font-num font-bold text-white">₹{closedAccruedInterestAtPayment.toLocaleString('en-IN')}</span>
                          </div>
                          <div className="flex items-center justify-between px-4 py-2.5 hover:bg-white/[0.02] text-xs">
                            <span className="text-slate-400 font-medium">Overdue Days &amp; Penal Charges</span>
                            <span className="font-medium text-emerald-300">₹{closedPenalCharge.toLocaleString('en-IN')} ({closedOverdueDays} Days Overdue)</span>
                          </div>
                          <div className="flex items-center justify-between px-4 py-2.5 hover:bg-white/[0.02] text-xs">
                            <span className="text-slate-400 font-medium">Early Closure Rebate / Waiver</span>
                            <span className="font-bold text-emerald-400">{closedWaiverAmount > 0 ? `₹${closedWaiverAmount.toLocaleString('en-IN')}` : '0% Foreclosure Penalty (₹0)'}</span>
                          </div>
                          <div className="flex items-center justify-between px-4 py-2.5 hover:bg-white/[0.02] text-xs">
                            <span className="text-slate-400 font-medium">Repayment Mode &amp; Reference</span>
                            <span className="font-mono text-[11px] text-slate-300 truncate max-w-[200px]" title={closedUtr}>{paymentsHistory[0]?.payment_method || 'Online Gateway / UPI'} &bull; {closedUtr}</span>
                          </div>
                          <div className="flex items-center justify-between px-4 py-2.5 bg-emerald-500/10 hover:bg-emerald-500/15 text-xs">
                            <span className="text-emerald-200 font-bold">Total Net Amount Repaid</span>
                            <span className="font-num font-black text-emerald-300 text-base">₹{closedTotalPaid.toLocaleString('en-IN')}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Reloan Underwriting Notice or Apply CTA */}
                    <div className="pt-2 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      {hasPendingReloan ? (
                        <div className="flex items-center gap-2.5 text-xs text-purple-200 font-medium">
                          <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>
                            ⚡ Fast-track Reloan Application <strong className="text-white font-mono">{applicationRef}</strong> is currently undergoing Credit Underwriting. Loan Account number and active repayment schedule will be assigned upon disbursal.
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2.5 text-xs text-emerald-200 font-medium">
                          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span>
                            You have zero pending dues. Pre-approved limit of <strong className="text-white font-mono">₹{preApprovedReloanLimit.toLocaleString('en-IN')}</strong> is unlocked for your next Reloan.
                          </span>
                        </div>
                      )}

                      {!hasPendingReloan && (
                        <button
                          onClick={() => setShowReloanModal(true)}
                          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 via-brand-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black text-xs hover:opacity-95 transition-all shadow-md cursor-pointer font-display shrink-0 flex items-center gap-1.5"
                        >
                          <Sparkles className="w-4 h-4 text-amber-300 fill-amber-300" />
                          <span>Apply Reloan ({reloanCycle})</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* Past Transaction History Table */}
            <div className="rounded-[2rem] bg-white p-6 sm:p-7 border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-2 font-display">
                  <Receipt className="w-4 h-4 text-emerald-600" />
                  Transaction &amp; Repayment History
                </h3>
                <span className="text-xs text-slate-500 font-medium">Cashfree Automated Settlement</span>
              </div>

              {paymentsHistory.length === 0 ? (
                <div className="py-14 text-center">
                  <Receipt className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                  <h4 className="text-sm font-bold text-slate-700 font-heading">No Past Repayments Recorded Yet</h4>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto font-medium">
                    Once you make an EMI or full prepayment via UPI or Net Banking, your receipt and transaction ledger will appear here.
                  </p>
                  <button
                    onClick={() => handleInitiateCashfreePayment(finalPayableNow)}
                    disabled={paymentProcessing}
                    className="mt-5 px-5 py-2.5 rounded-xl text-xs font-bold text-brand-600 bg-teal-50 hover:bg-purple-100 transition-colors cursor-pointer font-display disabled:opacity-60 flex items-center gap-1.5 mx-auto"
                  >
                    {paymentProcessing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                    <span>Make First Payment</span>
                  </button>
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-extrabold text-slate-400 uppercase tracking-wider font-display">
                        <th className="pb-3.5">Payment Date</th>
                        <th className="pb-3.5">Reference ID</th>
                        <th className="pb-3.5">Mode</th>
                        <th className="pb-3.5">Amount Paid</th>
                        <th className="pb-3.5">Status</th>
                        <th className="pb-3.5 text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {paymentsHistory.map((p, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-4 font-medium text-slate-700">
                            {p.payment_date ? new Date(p.payment_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Recent'}
                          </td>
                          <td className="py-4 font-mono text-slate-600">{p.transaction_reference || `TXN-${p.id || '98214'}`}</td>
                          <td className="py-4 font-semibold text-slate-700">{p.payment_method || 'UPI'}</td>
                          <td className="py-4 font-black text-emerald-700 text-sm font-num">₹{Number(p.amount).toLocaleString('en-IN')}</td>
                          <td className="py-4">
                            <span className="px-3 py-1 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 font-display">
                              SUCCESS
                            </span>
                          </td>
                          <td className="py-4 text-right">
                            <button
                              onClick={() => setReceiptModal(p)}
                              className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 hover:text-brand-600 bg-slate-100 hover:bg-teal-50 transition-colors cursor-pointer font-display"
                            >
                              View Receipt
                            </button>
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



        {/* ========================================================================= */}
        {/* --- TAB 4: CREDIT HEALTH & SCORE                                          */}
        {/* ========================================================================= */}
        {activeTab === 'credit' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="rounded-[2.25rem] bg-white p-6 sm:p-8 border border-slate-200 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-black text-slate-900 font-heading">Live Credit Bureau Health Monitor</h3>
                  <p className="text-xs text-slate-500 mt-1 font-medium">Direct reporting to TransUnion CIBIL, Equifax, Experian, and CRIF High Mark.</p>
                </div>
                <span className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border self-start sm:self-center font-display ${
                  hasCibilScore ? 'bg-teal-50 text-brand-700 border-teal-200' : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}>
                  {hasCibilScore ? 'Live Synced for Active Cycle' : 'Bureau Sync Active'}
                </span>
              </div>

              {/* Speedometer dial & breakdown */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-7 items-center">
                
                {/* SVG Speedometer Dial */}
                <div className="p-7 rounded-[2rem] bg-gradient-to-br from-[#060e2c] via-[#10193c] to-[#1c1236] text-white flex flex-col items-center justify-center text-center shadow-xl border border-white/10">
                  <div className="relative w-44 h-28 flex flex-col items-center justify-end overflow-hidden mb-2">
                    <svg className="w-40 h-40 transform -rotate-90" viewBox="0 0 100 100">
                      <circle
                        cx="50"
                        cy="50"
                        r="40"
                        stroke="rgba(255, 255, 255, 0.15)"
                        strokeWidth="10"
                        fill="transparent"
                        strokeDasharray="251.2"
                        strokeDashoffset="125.6"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r="40"
                        stroke="url(#scoreGradient)"
                        strokeWidth="10"
                        fill="transparent"
                        strokeDasharray="251.2"
                        strokeDashoffset={hasCibilScore ? (251.2 - ((cibilScore - 300) / 600) * 125.6) : 251.2}
                        strokeLinecap="round"
                      />
                      <defs>
                        <linearGradient id="scoreGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor="#f43f5e" />
                          <stop offset="50%" stopColor="#f59e0b" />
                          <stop offset="100%" stopColor="#10b981" />
                        </linearGradient>
                      </defs>
                    </svg>
                    <div className="absolute bottom-0 flex flex-col items-center">
                      <span className="text-3xl font-black text-white font-num leading-none">{displayCibilScore}</span>
                      <span className="text-[10px] text-emerald-300 font-extrabold uppercase tracking-wider mt-0.5 font-display">CIBIL SCORE</span>
                    </div>
                  </div>

                  <h4 className="text-lg font-black text-white mt-2 font-heading">{scoreCategory}</h4>
                  <p className="text-xs text-slate-300 mt-1 font-medium">
                    {hasCibilScore 
                      ? 'Prime eligibility for low-interest credit lines & pre-approved cards'
                      : 'Live credit reporting in progress. Repay on time to establish an excellent score.'}
                  </p>
                </div>

                {/* Factors list */}
                <div className="md:col-span-2 space-y-3.5 text-xs">
                  <div className="p-4.5 rounded-2xl border border-slate-100 bg-slate-50">
                    <div className="flex items-center justify-between mb-1.5 font-bold">
                      <span className="text-slate-900 font-heading text-sm">1. On-Time Repayment Record</span>
                      <span className="text-emerald-700 font-extrabold font-display">100% Impact &bull; High</span>
                    </div>
                    <p className="text-slate-600 text-xs leading-relaxed font-medium">
                      Making payments on or before your due date ({dueDateStr}) adds a verified positive repayment mark to your credit bureau report.
                    </p>
                  </div>

                  <div className="p-4.5 rounded-2xl border border-slate-100 bg-slate-50">
                    <div className="flex items-center justify-between mb-1.5 font-bold">
                      <span className="text-slate-900 font-heading text-sm">2. Credit Utilization Ratio</span>
                      <span className="text-brand-700 font-extrabold font-display">Optimal (Healthy)</span>
                    </div>
                    <p className="text-slate-600 text-xs leading-relaxed font-medium">
                      Maintaining short term loans responsibly demonstrates discipline to future prime lenders and banks.
                    </p>
                  </div>

                  <div className="p-4.5 rounded-2xl border border-slate-100 bg-slate-50">
                    <div className="flex items-center justify-between mb-1.5 font-bold">
                      <span className="text-slate-900 font-heading text-sm">3. Bureau Inquiry Frequency</span>
                      <span className="text-blue-700 font-extrabold font-display">Low Impact (Clean)</span>
                    </div>
                    <p className="text-slate-600 text-xs leading-relaxed font-medium">
                      Soft eligibility checks through Friendly Salary do not damage your score rating.
                    </p>
                  </div>
                </div>

              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* --- TAB 5: BANK & E-NACH AUTO-DEBIT                                       */}
        {/* ========================================================================= */}
        {activeTab === 'bank' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="rounded-[2.25rem] bg-white p-6 sm:p-8 border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-black text-slate-900 flex items-center gap-2 font-heading">
                    <Landmark className="w-5 h-5 text-blue-600" />
                    Disbursement &amp; Auto-Debit (e-NACH Mandate)
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 font-medium">Direct link with NPCI e-Mandate gateway for automated payments.</p>
                </div>
                <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3.5 py-1 rounded-full font-display">
                  e-NACH Active
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-7">
                
                {/* 3D Physical Bank Card Design */}
                <div className="p-7 rounded-[2.25rem] bg-gradient-to-br from-[#060e2c] via-[#0f2157] to-[#040817] text-white shadow-xl relative overflow-hidden border border-white/12 group">
                  <div className="flex items-center justify-between mb-8 relative z-10">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-8 rounded-lg chip-gold flex items-center justify-center p-1 relative shadow-md">
                        <div className="w-full h-full border border-amber-900/40 rounded-sm grid grid-cols-2 gap-0.5 opacity-60"></div>
                        <span className="absolute right-1 text-[7px] font-mono text-amber-950 font-bold">EMV</span>
                      </div>
                      <svg className="w-4 h-4 text-white/40 rotate-90" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M5 12.55a11 11 0 0 1 14.08 0"></path>
                        <path d="M1.42 9a16 16 0 0 1 21.16 0"></path>
                        <path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path>
                      </svg>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <BankLogo 
                        bankName={bankNameDisplay} 
                        ifscCode={bankIfscDisplay} 
                        variant="card-badge"
                      />
                      <span className="text-[10px] font-black uppercase tracking-widest bg-emerald-400/15 px-3 py-1 rounded-full text-emerald-300 border border-emerald-400/30 font-display">
                        Primary Disbursement A/C
                      </span>
                    </div>
                  </div>
                  
                  <div className="text-xl sm:text-2xl font-mono tracking-widest font-bold mb-6 text-slate-100 flex items-center justify-between relative z-10">
                    <span>{bankAccountMasked}</span>
                    <BankLogo 
                      bankName={bankNameDisplay} 
                      ifscCode={bankIfscDisplay} 
                      variant="watermark"
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-300 pt-4 border-t border-white/10 font-display relative z-10">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">Account Holder</span>
                      <span className="font-bold text-white text-sm tracking-wide">{bankHolderDisplay}</span>
                    </div>
                    <div className="text-right flex flex-col items-end">
                      <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">Bank &amp; IFSC</span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <BankLogo 
                          bankName={bankNameDisplay} 
                          ifscCode={bankIfscDisplay} 
                          variant="icon"
                        />
                        <span className="font-bold text-white text-sm">{bankNameDisplay} &bull; <span className="font-mono">{bankIfscDisplay}</span></span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* e-Mandate Info */}
                <div className="p-7 rounded-3xl border border-slate-200 bg-slate-50/80 flex flex-col justify-between text-xs">
                  <div>
                    <h4 className="text-sm font-black text-slate-900 mb-2 font-heading">Auto-Debit Safeguard Details</h4>
                    <p className="text-slate-600 leading-relaxed font-medium">
                      {hasActiveDisbursedLoan
                        ? `Your auto-debit mandate is scheduled for ${dueDateStr} for ₹${finalPayableNow.toLocaleString('en-IN')}. Please maintain sufficient balance on the due date to ensure smooth automated clearance.`
                        : `Your e-NACH mandate registration is securely linked with your verified account for instant disbursal and automated repayments. Auto-debit schedule will activate upon disbursal of your next loan.`}
                    </p>
                    <div className="mt-5 space-y-2.5">
                      <div className="flex justify-between py-1 border-b border-slate-200">
                        <span className="text-slate-500 font-medium">UMRN Mandate ID</span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-900">{umrnNumber}</span>
                          <button onClick={() => handleCopy(umrnNumber, 'umrn')} className="text-slate-400 hover:text-brand-600 cursor-pointer">
                            {copiedUmrn ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-200">
                        <span className="text-slate-500 font-medium">Auto-Debit Gateway</span>
                        <span className="font-bold text-slate-900">NPCI e-NACH Mandate</span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="text-slate-500 font-medium">Max Cap Limit</span>
                        <span className="font-bold text-slate-900 font-num">₹{nextLoanLimit.toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-between">
                    <span className={`text-xs font-bold flex items-center gap-1.5 font-display ${
                      isBankVerified ? 'text-emerald-700' : 'text-amber-700'
                    }`}>
                      {isBankVerified ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Mandate Active &amp; Verified
                        </>
                      ) : (
                        <>
                          <Clock className="w-4 h-4 text-amber-600" /> Mandate Setup in Progress
                        </>
                      )}
                    </span>
                    {hasActiveDisbursedLoan ? (
                      <button
                        onClick={() => setShowPaymentModal(true)}
                        className="px-4 py-2 rounded-xl text-xs font-bold text-brand-700 bg-purple-100 hover:bg-purple-200 transition-colors cursor-pointer font-display"
                      >
                        Pay Manually Now
                      </button>
                    ) : (
                      <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 font-display">
                        Zero Dues
                      </span>
                    )}
                  </div>
                </div>

              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* --- TAB 6: 24/7 SUPPORT & RELATIONSHIP DESK                               */}
        {/* ========================================================================= */}
        {activeTab === 'support' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="rounded-[2.25rem] bg-white p-6 sm:p-8 border border-slate-200 shadow-xs">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-black text-slate-900 flex items-center gap-2 font-heading">
                    <PhoneCall className="w-5 h-5 text-emerald-600" />
                    Dedicated Borrower Support &amp; Relationship Desk
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 font-medium">Reach out to your dedicated loan manager or submit a query ticket.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-7">
                
                {/* 1. Direct WhatsApp Support */}
                <div className="p-7 rounded-3xl bg-emerald-50/80 border border-emerald-200 flex flex-col justify-between">
                  <div>
                    <MessageCircle className="w-9 h-9 text-emerald-600 mb-3" />
                    <h4 className="text-base font-bold text-emerald-950 font-heading">WhatsApp Priority Desk</h4>
                    <p className="text-xs text-emerald-800 mt-1 leading-relaxed font-medium">
                      Chat directly with our verification &amp; loan assistance team for immediate answers regarding repayments, receipts, and loan queries.
                    </p>
                  </div>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-6 w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md font-display"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Open WhatsApp Chat</span>
                  </a>
                </div>

                {/* 2. Raise Query Ticket */}
                <div className="p-7 rounded-3xl bg-teal-50/80 border border-teal-200 flex flex-col justify-between">
                  <div>
                    <Send className="w-9 h-9 text-brand-600 mb-3" />
                    <h4 className="text-base font-bold text-purple-950 font-heading">Submit Support Ticket</h4>
                    <p className="text-xs text-purple-800 mt-1 leading-relaxed font-medium">
                      Need clarification on interest calculation, bank update, or receipt dispute? Create a formal ticket with resolution within 4 hours.
                    </p>
                  </div>
                  <button
                    onClick={() => setShowSupportModal(true)}
                    className="mt-6 w-full py-3 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md font-display"
                  >
                    <span>Create Support Ticket</span>
                  </button>
                </div>

                {/* 3. Emergency Phone Hotline */}
                <div className="p-7 rounded-3xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
                  <div>
                    <PhoneCall className="w-9 h-9 text-slate-700 mb-3" />
                    <h4 className="text-base font-bold text-slate-900 font-heading">Toll-Free NBFC Help Desk</h4>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed font-medium">
                      Available Monday to Saturday from 10:00 AM to 07:00 PM (Monday to Sunday) for priority borrower support and assistance.
                    </p>
                  </div>
                  <a
                    href="tel:18001234567"
                    className="mt-6 w-full py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer font-display"
                  >
                    <PhoneCall className="w-4 h-4" />
                    <span>Call 1800-123-4567</span>
                  </a>
                </div>

              </div>

              {/* FAQs Accordion */}
              <div className="mt-9 pt-7 border-t border-slate-200">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 mb-4 font-display">Frequently Asked Questions</h4>
                <div className="space-y-3.5 text-xs">
                  <div className="p-4.5 rounded-2xl bg-slate-50/90 border border-slate-200/80">
                    <h5 className="font-bold text-slate-900 font-heading text-sm">How do I get my repayment receipt after paying?</h5>
                    <p className="text-slate-600 mt-1.5 leading-relaxed font-medium">
                      Your official payment receipt is generated immediately once full payment is recorded. You can view or download it directly from the <strong>Repayments</strong> tab.
                    </p>
                  </div>

                  <div className="p-4.5 rounded-2xl bg-slate-50/90 border border-slate-200/80">
                    <h5 className="font-bold text-slate-900 font-heading text-sm">Can I repay my loan early before the due date?</h5>
                    <p className="text-slate-600 mt-1.5 leading-relaxed font-medium">
                      Yes! Friendly Salary encourages early repayments with <strong>zero prepayment or foreclosure charges</strong>. You only pay daily interest up to the date of repayment, saving you remaining interest.
                    </p>
                  </div>

                  <div className="p-4.5 rounded-2xl bg-slate-50/90 border border-slate-200/80">
                    <h5 className="font-bold text-slate-900 font-heading text-sm">When will my next higher loan limit unlock?</h5>
                    <p className="text-slate-600 mt-1.5 leading-relaxed font-medium">
                      Upon successful on-time closure of your current loan, a pre-approved higher limit of ₹{nextLoanLimit.toLocaleString('en-IN')} is instantly unlocked on your dashboard without needing fresh document uploads.
                    </p>
                  </div>
                </div>
              </div>

            </div>
          </div>
        )}

      </div>

      {/* ========================================================================= */}
      {/* 5. MODAL: PAYMENT CONFIRMATION & RECEIPT DIALOG                           */}
      {/* ========================================================================= */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-[2.25rem] border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden my-auto animate-in zoom-in-95">
            <div className="px-7 py-5 bg-gradient-to-r from-[#040b29] to-[#0d9488] text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center">
                  <Zap className="w-5 h-5 text-emerald-300" />
                </div>
                <div>
                  <h3 className="text-sm font-black font-heading">
                    {paymentSuccess ? 'Repayment Successful' : (paymentError ? 'Payment Status' : 'Cashfree Payment Gateway')}
                  </h3>
                  <p className="text-[10px] text-purple-200 font-medium">NPCI / BBPS Verified Cashfree PG</p>
                </div>
              </div>
              <button
                onClick={handleClosePaymentModal}
                className="text-white/70 hover:text-white p-1 rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {paymentSuccess ? (
              <div className="p-8 text-center">
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4 animate-bounce">
                  <CheckCheck className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-black text-slate-900 font-heading">Payment Completed Successfully!</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Cashfree Payment Reference: <strong className="font-mono text-slate-800">{paymentSuccessData?.paymentId || paymentSuccessData?.orderId}</strong>
                </p>
                <div className="mt-6 p-4.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-left text-xs space-y-2.5">
                  <div className="flex justify-between">
                    <span className="text-slate-600 font-medium">Amount Paid</span>
                    <span className="font-black text-slate-900 font-num text-sm">₹{Number(paymentSuccessData?.amount || finalPayableNow).toLocaleString('en-IN')}</span>
                  </div>
                  {activeWaiverAmount > 0 && (
                    <div className="flex justify-between">
                      <span className="text-emerald-700 font-semibold">Special Waiver Applied</span>
                      <span className="font-black text-emerald-700 font-num">₹{activeWaiverAmount.toLocaleString('en-IN')} (1-Hr Offer)</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-600 font-medium">Loan Account</span>
                    <span className="font-mono font-bold text-slate-900">{loanAccountNo}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 font-medium">Payment Mode</span>
                    <span className="font-bold text-slate-800">{paymentSuccessData?.method || 'Cashfree Payment Gateway'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 font-medium">Status</span>
                    <span className="font-bold text-emerald-700">100% Fully Settled &bull; CIBIL Updated</span>
                  </div>
                </div>
                <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
                  <button
                    onClick={() => {
                      handlePrintOfficialReceipt({
                        amount: paymentSuccessData?.amount || finalPayableNow,
                        waiver_amount: activeWaiverAmount,
                        payment_date: paymentSuccessData?.paymentDate || new Date().toISOString(),
                        transaction_reference: paymentSuccessData?.paymentId || paymentSuccessData?.orderId || `FL-TXN-${Date.now().toString().slice(-8)}`,
                        payment_method: paymentSuccessData?.method || 'Cashfree Payment Gateway'
                      });
                    }}
                    className="flex-1 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer font-display shadow-md shadow-emerald-600/20"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Print Official Receipt</span>
                  </button>
                  <button
                    onClick={handleClosePaymentModal}
                    className="flex-1 py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-colors cursor-pointer font-display"
                  >
                    Back to Dashboard
                  </button>
                </div>
              </div>
            ) : paymentProcessing ? (
              <div className="p-8 text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-purple-100 text-[#0d9488] flex items-center justify-center mx-auto animate-spin">
                  <RefreshCw className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-black text-slate-900 font-heading">Connecting to Cashfree Gateway...</h3>
                <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                  Please complete your payment in the secure Cashfree Checkout popup window.
                </p>
                <button
                  onClick={handleClosePaymentModal}
                  className="mt-4 px-5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer font-display"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="p-7 space-y-5">
                {isWaiverActive && (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs space-y-2">
                    <div className="flex items-center justify-between font-bold">
                      <span className="flex items-center gap-1.5 text-emerald-800 font-display">
                        <Sparkles className="w-4 h-4 text-emerald-600" />
                        1-Hour Waiver Active
                      </span>
                      <span className="font-mono text-amber-700 bg-amber-100 px-2 py-0.5 rounded-md text-[11px]">
                        ⏳ {formatWaiverTimer(waiverSecondsLeft)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600 pt-1 border-t border-emerald-200/60">
                      <span>Standard Outstanding:</span>
                      <span className="line-through font-bold text-slate-500 font-num">₹{originalOutstandingAmount.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Waiver Discount:</span>
                      <span className="font-black font-num">-₹{activeWaiverAmount.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-slate-900 font-extrabold text-sm pt-1 border-t border-emerald-200/60 font-display">
                      <span>Amount To Pay Now:</span>
                      <span className="text-emerald-700 font-num">₹{finalPayableNow.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                )}
                {paymentError && (
                  <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="font-bold">Payment Notice</p>
                      <p className="mt-0.5 text-rose-700 font-medium">{paymentError}</p>
                    </div>
                  </div>
                )}
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => handleInitiateCashfreePayment(finalPayableNow)}
                    className="flex-1 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-[#0d9488] text-white font-black text-xs uppercase tracking-wider hover:opacity-95 transition-all shadow-md shadow-[#0d9488]/20 flex items-center justify-center gap-2 cursor-pointer font-display"
                  >
                    <Lock className="w-4 h-4" />
                    <span>Pay ₹{finalPayableNow.toLocaleString('en-IN')} via Cashfree</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClosePaymentModal}
                    className="px-5 py-3.5 rounded-2xl border border-slate-300 font-bold text-xs text-slate-700 hover:bg-slate-50 cursor-pointer font-display"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. MODAL: REAL DOCUMENT PREVIEW MODAL                                     */}
      {/* ========================================================================= */}
      {previewDoc && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-[2.25rem] border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden my-auto animate-in zoom-in-95">
            
            {/* Modal Header */}
            <div className="px-7 py-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-3 min-w-0 pr-3">
                <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-brand-400" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black font-heading truncate">
                    {previewDoc.docType || previewDoc.type || previewDoc.name || 'Verified Customer Document'}
                  </h3>
                  <p className="text-[10px] text-slate-400 font-mono truncate">
                    {previewDoc.fileName || previewDoc.name || 'document'} &bull; Customer FL-{customerIdDisplay}
                  </p>
                </div>
              </div>
              <button onClick={() => setPreviewDoc(null)} className="text-slate-400 hover:text-white cursor-pointer shrink-0 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Document Content View */}
            <div className="p-6 overflow-y-auto flex-1 bg-slate-50 flex flex-col items-center justify-center min-h-[300px]">
              {(() => {
                const docUrl = resolveDocUrl(previewDoc);
                const isImg = isImageDoc(previewDoc.fileName || previewDoc.name, previewDoc.mimeType);
                const isPdf = isPdfDoc(previewDoc.fileName || previewDoc.name, previewDoc.mimeType);

                if (isImg) {
                  return (
                    <div className="text-center w-full">
                      <img 
                        src={docUrl} 
                        alt={previewDoc.name || 'Document'} 
                        className="max-h-[60vh] max-w-full mx-auto rounded-2xl object-contain shadow-lg border border-slate-200 bg-white p-2"
                        onError={(e) => {
                          e.target.style.display = 'none';
                          if (e.target.nextSibling) e.target.nextSibling.style.display = 'block';
                        }}
                      />
                      <div style={{ display: 'none' }} className="p-8 text-center bg-white rounded-2xl border border-slate-200">
                        <FileText className="w-12 h-12 text-slate-400 mx-auto mb-2" />
                        <p className="text-xs font-bold text-slate-700">Preview not available in frame</p>
                        <a 
                          href={docUrl} 
                          target="_blank" 
                          rel="noreferrer" 
                          className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 bg-brand-600 text-white rounded-xl text-xs font-bold font-display"
                        >
                          <ExternalLink className="w-4 h-4" /> Open File in New Tab
                        </a>
                      </div>
                    </div>
                  );
                }

                if (isPdf) {
                  return (
                    <div className="w-full h-full min-h-[60vh] flex flex-col">
                      <iframe 
                        src={`${docUrl}#toolbar=0`} 
                        className="w-full h-[60vh] rounded-2xl border border-slate-200 bg-white shadow-inner"
                        title={previewDoc.name || 'PDF Document'}
                      />
                    </div>
                  );
                }

                // e-PAN / PAN Card e-KYC Certificate Preview
                const isPanDoc = String(previewDoc.docType || previewDoc.name || '').toLowerCase().includes('pan');
                if (isPanDoc) {
                  const panNum = customer.pan_number || app.pan_number || '';
                  const panName = customer.name || customer.aadhaar_name || applicantName || '';
                  const rawCareOf = customer.care_of || app.care_of || '';
                  const cleanedCareOf = rawCareOf ? String(rawCareOf).replace(/^(s\/o|d\/o|w\/o|c\/o|s\/o:|d\/o:|w\/o:|c\/o:|son\s+of|daughter\s+of|wife\s+of|care\s+of)\s*[:\-\s]*/i, '').trim() : '';
                  const panFather = customer.father_name || customer.fatherName || app.father_name || (cleanedCareOf && !['n/a', 'na', 'null', 'undefined', '—', '-'].includes(cleanedCareOf.toLowerCase()) ? cleanedCareOf : '');
                  const panDob = customer.date_of_birth ? new Date(customer.date_of_birth).toLocaleDateString('en-GB') : (customer.dob || '');
                  return (
                    <div className="w-full max-w-md my-auto animate-in zoom-in-95">
                      {/* Official PAN Card Graphic Card */}
                      <div className="rounded-[1.75rem] bg-gradient-to-br from-[#eff6ff] via-[#f0f9ff] to-[#e0e7ff] border-2 border-indigo-200/80 p-6 shadow-xl relative overflow-hidden text-slate-800">
                        {/* Watermark Emblem background */}
                        <div className="absolute right-3 bottom-3 opacity-10 pointer-events-none">
                          <Shield className="w-48 h-48 text-indigo-900" />
                        </div>

                        {/* Top Row: Government Header */}
                        <div className="flex items-center justify-between pb-3 border-b border-indigo-200/70">
                          <div>
                            <span className="text-[10px] font-bold text-slate-500 block leading-tight">भारत सरकार / GOVT. OF INDIA</span>
                            <span className="text-xs font-black text-indigo-950 font-heading">आयकर विभाग / INCOME TAX DEPARTMENT</span>
                          </div>
                          <div className="w-8 h-8 rounded-full bg-indigo-900 text-amber-300 flex items-center justify-center text-[10px] font-bold font-heading shadow-xs">
                            IN
                          </div>
                        </div>

                        {/* Middle Row: Details & EMV Chip / QR */}
                        <div className="mt-4 flex items-start justify-between gap-4">
                          <div className="space-y-2 text-xs flex-1">
                            {panName && (
                              <div>
                                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block font-display">नाम / Name</span>
                                <span className="font-black text-slate-900 font-heading text-sm uppercase">{panName}</span>
                              </div>
                            )}
                            {panFather && (
                              <div>
                                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block font-display">पिता का नाम / Father's Name</span>
                                <span className="font-bold text-slate-800 uppercase">{panFather}</span>
                              </div>
                            )}
                            {panDob && (
                              <div>
                                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block font-display">जन्म तिथि / Date of Birth</span>
                                <span className="font-bold text-slate-800 font-mono">{panDob}</span>
                              </div>
                            )}
                          </div>

                          {/* Hologram / QR Code Placeholder */}
                          <div className="w-20 h-20 rounded-2xl bg-white border border-indigo-200 shadow-sm flex flex-col items-center justify-center p-1 text-center shrink-0">
                            <QrCode className="w-12 h-12 text-indigo-900" />
                            <span className="text-[7px] font-bold text-indigo-700 mt-0.5">e-KYC QR</span>
                          </div>
                        </div>

                        {/* PAN Number Footer Banner */}
                        {panNum && (
                          <div className="mt-5 p-3 rounded-xl bg-gradient-to-r from-indigo-900 via-slate-900 to-indigo-950 text-white flex items-center justify-between shadow-md">
                            <div>
                              <span className="text-[8px] font-bold text-indigo-300 uppercase tracking-wider block">Permanent Account Number (PAN)</span>
                              <span className="text-base font-black font-mono tracking-widest text-amber-300">{panNum}</span>
                            </div>
                            <span className="px-2.5 py-1 rounded-full text-[9px] font-black bg-emerald-400/20 text-emerald-300 border border-emerald-400/30">
                              VERIFIED
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-2.5 text-xs text-emerald-900">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Directly verified with Income Tax Department e-Filing database &amp; seeded with Aadhaar.</span>
                      </div>
                    </div>
                  );
                }

                // Default Fallback Record
                return (
                  <div className="text-center p-8 bg-white rounded-3xl border border-slate-200 shadow-xs max-w-md w-full">
                    <div className="w-16 h-16 rounded-2xl bg-teal-50 text-brand-600 flex items-center justify-center mx-auto mb-3">
                      <FileCheck className="w-8 h-8" />
                    </div>
                    <h4 className="text-sm font-black text-slate-900 font-heading">
                      {previewDoc.docType || previewDoc.name || 'Verified Record'}
                    </h4>
                    <p className="text-xs text-slate-500 font-mono mt-1">{previewDoc.fileName || 'customer_record'}</p>
                    {previewDoc.filePassword && (
                      <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200 rounded-xl text-xs font-mono font-bold text-amber-900">
                        <Lock className="w-3.5 h-3.5 text-amber-700" /> Password: {previewDoc.filePassword}
                      </div>
                    )}
                    <div className="mt-5">
                      <a
                        href={docUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs font-display shadow-md transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Open / Download File</span>
                      </a>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Modal Footer Actions */}
            <div className="p-5 bg-white border-t border-slate-200 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-500 font-mono">
                Status: <strong className="text-emerald-700">{String(previewDoc.status || 'VERIFIED').toUpperCase()}</strong>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setPreviewDoc(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 font-bold text-xs text-slate-700 hover:bg-slate-100 cursor-pointer font-display"
                >
                  Close
                </button>
                <a
                  href={resolveDocUrl(previewDoc)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-teal-50 hover:bg-purple-100 text-brand-700 border border-teal-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer font-display"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in Tab</span>
                </a>
                <a
                  href={resolveDocUrl(previewDoc)}
                  download={previewDoc.fileName || 'document'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center gap-1.5 hover:bg-slate-800 cursor-pointer font-display shadow-md"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. MODAL: SUPPORT / QUERY TICKET                                          */}
      {/* ========================================================================= */}
      {showSupportModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-[2.25rem] border border-slate-200 shadow-2xl max-w-md w-full p-7 space-y-4 my-auto animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2 font-heading">
                <Send className="w-4 h-4 text-brand-600" />
                Raise a Support Query
              </h3>
              <button onClick={() => setShowSupportModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {supportTicket.submitted ? (
              <div className="py-7 text-center">
                <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto mb-2.5 animate-bounce" />
                <h4 className="text-base font-black text-slate-900 font-heading">Query Ticket Created!</h4>
                <p className="text-xs text-slate-500 mt-1">Ticket #FL-TKT-{Math.floor(100000 + Math.random() * 900000)} has been assigned to your dedicated loan manager.</p>
                <button
                  onClick={() => {
                    setSupportTicket({ category: 'Repayment', message: '', submitted: false });
                    setShowSupportModal(false);
                  }}
                  className="mt-6 w-full py-3 rounded-2xl bg-slate-900 text-white font-bold text-xs font-display"
                >
                  Done
                </button>
              </div>
            ) : (
              <div className="space-y-3.5 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1.5 font-display">Query Category</label>
                  <select
                    value={supportTicket.category}
                    onChange={e => setSupportTicket({ ...supportTicket, category: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-medium outline-none"
                  >
                    <option value="Repayment">Repayment / Payment Issue</option>
                    <option value="Closure">Loan Closure &amp; Settlement Confirmation</option>
                    <option value="Bank">Bank Account / Auto-Debit Update</option>
                    <option value="CIBIL">Credit Bureau Score Inquiry</option>
                    <option value="Topup">Higher Limit / Top-up Loan</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1.5 font-display">Your Message / Question</label>
                  <textarea
                    rows={4}
                    placeholder="Describe your query in detail..."
                    value={supportTicket.message}
                    onChange={e => setSupportTicket({ ...supportTicket, message: e.target.value })}
                    className="w-full p-3.5 rounded-2xl border border-slate-300 outline-none focus:border-brand-600 font-sans"
                  />
                </div>

                <button
                  onClick={() => setSupportTicket({ ...supportTicket, submitted: true })}
                  className="w-full py-3.5 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs transition-colors cursor-pointer font-display shadow-md"
                >
                  Submit Query Ticket
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 8. MODAL: RECEIPT PREVIEW                                                 */}
      {/* ========================================================================= */}
      {receiptModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-[2.25rem] border border-slate-200 shadow-2xl max-w-md w-full p-7 space-y-4 my-auto animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2 font-heading">
                <Receipt className="w-4 h-4 text-emerald-600" />
                Official Repayment Receipt
              </h3>
              <button onClick={() => setReceiptModal(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Transaction Reference</span>
                <span className="font-mono font-bold text-slate-900">{receiptModal.transaction_reference || `TXN-${receiptModal.id}`}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Loan Account</span>
                <span className="font-mono font-bold text-slate-900">{loanAccountNo}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Payment Date</span>
                <span className="font-bold text-slate-900">
                  {receiptModal.payment_date ? new Date(receiptModal.payment_date).toLocaleDateString('en-IN') : 'Recent'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Mode of Payment</span>
                <span className="font-bold text-slate-900">{receiptModal.payment_method || 'UPI'}</span>
              </div>
              <div className="flex justify-between pt-3 border-t border-slate-200 text-sm">
                <span className="font-bold text-slate-900 font-heading">Total Amount Paid</span>
                <span className="font-black text-emerald-700 font-num">₹{Number(receiptModal.amount).toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                onClick={() => handlePrintOfficialReceipt(receiptModal)}
                className="flex-1 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer font-display shadow-md shadow-emerald-600/20"
              >
                <Printer className="w-4 h-4" />
                <span>Print Official Receipt</span>
              </button>
              <button
                onClick={() => handlePrintOfficialReceipt(receiptModal)}
                className="flex-1 py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer font-display"
              >
                <Download className="w-4 h-4" />
                <span>Save PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 9. MODAL: SANCTION LETTER & DIGITAL ACCEPTANCE                             */}
      {/* ========================================================================= */}
      {showSanctionModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-[2.25rem] border border-slate-200 shadow-2xl max-w-lg w-full p-7 space-y-5 my-auto animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-purple-600" />
                <h3 className="text-sm font-black text-slate-900 font-heading">
                  In-Principle Sanction Letter ({reloanCycle})
                </h3>
              </div>
              <button onClick={() => setShowSanctionModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 rounded-2xl bg-teal-50/70 border border-teal-200/80 space-y-3 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Borrower Name</span>
                <span className="font-bold text-slate-900">{applicantName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Application Ref</span>
                <span className="font-mono font-bold text-purple-900">{reloanAppId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Sanctioned Amount</span>
                <span className="font-black text-emerald-700 font-num text-sm">₹{(reloanAppAmount > 0 ? reloanAppAmount : reloanReqAmount).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Interest Rate (Daily ROI)</span>
                <span className="font-bold text-purple-900">{dailyRoiDisplay}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Tenure</span>
                <span className="font-bold text-slate-900">{tenureDays} Days Bullet Term</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Disbursal Mode</span>
                <span className="font-bold text-slate-900">Instant IMPS to {bankNameDisplay}</span>
              </div>
            </div>

            {sanctionAcceptedSuccess ? (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-1 animate-bounce" />
                <p className="text-xs font-bold text-emerald-950 font-heading">Loan Agreement E-Signed &amp; Accepted!</p>
                <p className="text-[11px] text-emerald-800 mt-0.5">Your reloan has been queued for instant IMPS transfer to your verified bank account.</p>
              </div>
            ) : (
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sanctionAgreed}
                  onChange={(e) => setSanctionAgreed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-brand-600 focus:ring-brand-500 cursor-pointer"
                />
                <span className="text-[11px] text-slate-600 leading-tight">
                  I hereby confirm and digitally accept the above sanction terms and loan agreement schedule for disbursement.
                </span>
              </label>
            )}

            <div className="flex gap-2.5">
              {!sanctionAcceptedSuccess && (
                <button
                  disabled={!sanctionAgreed}
                  onClick={() => {
                    setSanctionAcceptedSuccess(true);
                    if (onRefresh) setTimeout(() => onRefresh(), 1500);
                  }}
                  className="flex-1 py-3.5 rounded-2xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer font-display shadow-md shadow-brand-600/20"
                >
                  <Check className="w-4 h-4" />
                  <span>Accept Agreement</span>
                </button>
              )}
              <button
                onClick={handlePrintSanctionLetter}
                className="flex-1 py-3.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer font-display"
              >
                <Printer className="w-4 h-4" />
                <span>Print Sanction PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 10. MODAL: RELOAN APPLICATION WIZARD (Direct to Credit)                  */}
      {/* ========================================================================= */}
      <ReloanFlowModal
        isOpen={showReloanModal}
        onClose={() => setShowReloanModal(false)}
        data={data}
        onSuccess={() => {
          if (onRefresh) onRefresh();
        }}
      />

    </div>
  );
}
