import React, { useState, useMemo } from 'react';
import { DOC_BASE_URL } from '../services/api';
import { logPanelAction } from '../utils/auditLogger';
import {
  FileSpreadsheet,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Search,
  Building2,
  Calendar,
  CreditCard,
  TrendingDown,
  Layers,
  Clock,
  ShieldAlert,
  HelpCircle,
  ArrowUpRight,
  Filter,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Edit2,
  Code2,
  X,
  Copy,
  Download,
} from 'lucide-react';

export default function CreditBureauTab({
  lead = {},
  rawLead = {},
  liveDetail = {},
  creditReport = null,
  onReload,
  onEditField,
}) {
  const [activeBureau, setActiveBureau] = useState('crif');
  const [activeFacilityTab, setActiveFacilityTab] = useState('active'); // 'active' | 'closed' | 'inquiries'

  // Last 06 Months DPD Track State (Exact Telecaller Parity)
  const [historyTab, setHistoryTab] = useState('all'); // 'all' | 'delinquent'
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 20;

  // Search query & filters for bottom tradelines explorer
  const [tradelineSearchQuery, setTradelineSearchQuery] = useState('');
  const [selectedFacilityFilter, setSelectedFacilityFilter] = useState('ALL');
  const [tradelinePage, setTradelinePage] = useState(1);
  const [showJsonModal, setShowJsonModal] = useState(false);

  // 1. Resolve raw datasets from live backend (MUST be declared before parsedRawJson)
  const effectiveReport = useMemo(() => {
    return (
      creditReport ||
      liveDetail?.creditReport ||
      liveDetail?.credit_report ||
      liveDetail?.lead?.creditReport ||
      rawLead?.creditReport ||
      lead?.creditReport ||
      {}
    );
  }, [creditReport, liveDetail, rawLead, lead]);

  const effectiveLead = useMemo(() => {
    return liveDetail?.lead || rawLead || lead || {};
  }, [liveDetail, rawLead, lead]);

  const parsedRawJson = useMemo(() => {
    const rawCandidate =
      activeBureau === 'crif'
        ? (
            effectiveReport?.crif_data ||
            effectiveLead?.crif_data ||
            liveDetail?.creditReport?.crif_data ||
            liveDetail?.credit_report?.crif_data ||
            liveDetail?.lead?.crif_data ||
            rawLead?.crif_data
          )
        : activeBureau === 'experian'
        ? (effectiveReport?.experian_data || effectiveLead?.experian_data)
        : (effectiveReport?.report_data || effectiveReport?.cibil_data || effectiveLead?.report_data);
    if (!rawCandidate) return null;
    let obj = rawCandidate;
    if (typeof rawCandidate === 'string') {
      try { obj = JSON.parse(rawCandidate); } catch { return null; }
    }
    const hasCrifPayload = Boolean(
      obj?.data?.result ||
      obj?.response?.data?.result ||
      obj?.result?.RESPONSES ||
      obj?.result?.SCORES ||
      obj?.['B2C-REPORT'] ||
      obj?.data?.result_json?.parsed_data?.['B2C-REPORT'] ||
      obj?.response?.data?.result_json?.parsed_data?.['B2C-REPORT']
    );
    if (obj && typeof obj === 'object' && (obj.status === false || Number(obj.result_code) === 102) && !hasCrifPayload) {
      return null;
    }
    return obj;
  }, [activeBureau, effectiveReport, effectiveLead, liveDetail, rawLead]);

  // Bureau Names Map
  const bureauNames = {
    crif: 'CRIF High Mark',
    transunion: 'TransUnion CIBIL',
    experian: 'Experian',
  };
  const currentBureauName = bureauNames[activeBureau] || 'Credit Bureau';

  // 2. Fully Dynamic Bureau Data Isolation (0 Fallback + Client-Side CRIF JSON Fallback Parser)
  const activeBureauData = useMemo(() => {
    if (activeBureau === 'crif') {
      const crifObj = effectiveReport?.crif || effectiveReport?.CRIF || {};
      let score =
        crifObj.score ??
        crifObj.crif_score ??
        effectiveReport?.crif_score ??
        effectiveLead?.crif_score ??
        (effectiveLead?.creditScore > 0 ? effectiveLead.creditScore : null);

      const asArray = (val) => {
        if (Array.isArray(val)) return val;
        if (typeof val === 'string' && val.trim().startsWith('[')) {
          try {
            const p = JSON.parse(val);
            return Array.isArray(p) ? p : [];
          } catch { return []; }
        }
        return [];
      };

      const crifActiveArr = asArray(effectiveReport?.crif_active_loans);
      const aiActiveArr = asArray(effectiveReport?.ai_active_loans);
      const leadActiveArr = asArray(effectiveLead?.crif_active_loans);
      let activeLoans = crifActiveArr.length > 0 ? crifActiveArr : (aiActiveArr.length > 0 ? aiActiveArr : leadActiveArr);

      const crifClosedArr = asArray(effectiveReport?.crif_closed_loans);
      const aiClosedArr = asArray(effectiveReport?.ai_closed_loans);
      const leadClosedArr = asArray(effectiveLead?.crif_closed_loans);
      let closedLoans = crifClosedArr.length > 0 ? crifClosedArr : (aiClosedArr.length > 0 ? aiClosedArr : leadClosedArr);

      const repInq = asArray(effectiveReport?.crif_inquiries);
      const leadInq = asArray(effectiveLead?.crif_inquiries);
      let inquiries = repInq.length > 0 ? repInq : leadInq;

      const repDpd = asArray(effectiveReport?.dpd_history_6m);
      const leadDpd = asArray(effectiveLead?.dpd_history_6m);
      const dpdHistory = repDpd.length > 0 ? repDpd : leadDpd;

      let totalAccounts = Number(effectiveReport?.crif_total_accounts ?? effectiveReport?.total_accounts ?? (activeLoans.length + closedLoans.length));
      let activeAccounts = Number(effectiveReport?.crif_active_accounts ?? effectiveReport?.active_accounts ?? activeLoans.length);
      let closedAccounts = Number(effectiveReport?.crif_closed_accounts ?? effectiveReport?.closed_accounts ?? closedLoans.length);
      let securedAccounts = Number(effectiveReport?.crif_secured_accounts ?? 0);
      let unsecuredAccounts = Number(effectiveReport?.crif_unsecured_accounts ?? 0);
      let totalSanctioned = Number(effectiveReport?.crif_sanctioned_amt ?? 0);
      let totalBalance = Number(effectiveReport?.crif_total_balance ?? 0);
      let securedBalance = Number(effectiveReport?.crif_secured_balance ?? 0);
      let unsecuredBalance = Number(effectiveReport?.crif_unsecured_balance ?? 0);
      let totalOverdue = Number(effectiveReport?.crif_overdue_amt ?? 0);
      let pdfUrl = effectiveReport?.crif_pdf_url || effectiveReport?.report_url || effectiveLead?.crif_pdf_url || null;
      let reportDate = effectiveReport?.crif_report_date || effectiveReport?.report_date || effectiveLead?.crif_report_date || null;

      // Client-side CRIF JSON parser fallback (supports both data.result and B2C-REPORT if backend returned raw crif_data only)
      if ((activeLoans.length === 0 && closedLoans.length === 0) && parsedRawJson && typeof parsedRawJson === 'object') {
        const resultObj = parsedRawJson?.data?.result || parsedRawJson?.response?.data?.result || parsedRawJson?.result || null;
        const b2c = parsedRawJson?.data?.result_json?.parsed_data?.['B2C-REPORT']
          || parsedRawJson?.response?.data?.result_json?.parsed_data?.['B2C-REPORT']
          || parsedRawJson?.result_json?.parsed_data?.['B2C-REPORT']
          || parsedRawJson?.['B2C-REPORT']
          || null;
        const repData = b2c?.['REPORT-DATA'] || null;
        const stdData = repData?.['STANDARD-DATA'] || null;
        const header = b2c?.['HEADER-SEGMENT'] || resultObj?.['HEADER'] || null;
        const primarySummary = repData?.['ACCOUNTS-SUMMARY']?.['PRIMARY-ACCOUNTS-SUMMARY']
          || repData?.['PRIMARY-ACCOUNTS-SUMMARY']
          || resultObj?.['ACCOUNTS-SUMMARY']?.['PRIMARY-ACCOUNTS-SUMMARY']
          || null;

        const parseNum = (v) => {
          if (v === undefined || v === null || v === '' || v === '—') return 0;
          const n = Number(String(v).replace(/,/g, '').trim());
          return isNaN(n) ? 0 : n;
        };

        if (!score) {
          const sNode = stdData?.['SCORE'] || stdData?.['SCORES'] || resultObj?.['SCORES']?.['SCORE'];
          const sItem = Array.isArray(sNode) ? sNode[0] : sNode;
          const sVal = sItem?.['SCORE-VALUE'] || sItem?.['SCORE'] || sItem?.value;
          if (sVal !== undefined && sVal !== null && sVal !== '') score = Number(sVal) || sVal;
        }

        if (primarySummary) {
          if (!totalAccounts) totalAccounts = parseNum(primarySummary['NUMBER-OF-ACCOUNTS'] ?? primarySummary['PRIMARY-NUMBER-OF-ACCOUNTS']);
          if (!activeAccounts) activeAccounts = parseNum(primarySummary['ACTIVE-ACCOUNTS'] ?? primarySummary['PRIMARY-ACTIVE-NUMBER-OF-ACCOUNTS']);
          if (!closedAccounts) closedAccounts = Math.max(0, totalAccounts - activeAccounts);
          if (!securedAccounts) securedAccounts = parseNum(primarySummary['SECURED-ACCOUNTS'] ?? primarySummary['PRIMARY-SECURED-NUMBER-OF-ACCOUNTS']);
          if (!unsecuredAccounts) unsecuredAccounts = parseNum(primarySummary['UNSECURED-ACCOUNTS'] ?? primarySummary['PRIMARY-UNSECURED-NUMBER-OF-ACCOUNTS']);
          if (!totalSanctioned) totalSanctioned = parseNum(primarySummary['TOTAL-SANCTIONED-AMT'] ?? primarySummary['PRIMARY-SANCTIONED-AMOUNT']);
          if (!totalBalance) totalBalance = parseNum(primarySummary['TOTAL-CURRENT-BALANCE'] ?? primarySummary['PRIMARY-CURRENT-BALANCE']);
          if (!totalOverdue) totalOverdue = parseNum(primarySummary['TOTAL-AMT-OVERDUE'] ?? primarySummary['PRIMARY-OVERDUE-AMOUNT'] ?? primarySummary['PRIMARY-TOTAL-AMT-OVERDUE']);
        }

        let rawTradelines = stdData?.['TRADELINES'] || repData?.['TRADELINES'] || [];
        if (!Array.isArray(rawTradelines) || rawTradelines.length === 0) {
          const respNode = resultObj?.['RESPONSES']?.['RESPONSE'] || b2c?.['RESPONSES']?.['RESPONSE'] || repData?.['RESPONSES']?.['RESPONSE'];
          if (respNode) {
            const respList = Array.isArray(respNode) ? respNode : [respNode];
            rawTradelines = respList.map((r) => r?.['LOAN-DETAILS'] || r).filter(Boolean);
          }
        }

        if (Array.isArray(rawTradelines) && rawTradelines.length > 0) {
          const parsedActive = [];
          const parsedClosed = [];
          for (const tl of rawTradelines) {
            const statusStr = String(tl['ACCOUNT-STATUS'] || tl['STATUS'] || '').toUpperCase();
            const isClosed = statusStr.includes('CLOSED') || statusStr.includes('SETTLED') || statusStr.includes('WRITTEN OFF') || Boolean(tl['CLOSED-DT']) || Boolean(tl['CLOSED-DATE']);
            const overdueAmt = parseNum(tl['OVERDUE-AMT'] || tl['AMOUNT-OVERDUE'] || 0);
            const sanctionedAmt = parseNum(tl['DISBURSED-AMT'] || tl['SANCTIONED-AMOUNT'] || tl['HIGH-CREDIT'] || tl['CREDIT-LIMIT'] || 0);
            const currentBal = parseNum(tl['CURRENT-BAL'] || tl['CURRENT-BALANCE'] || tl['BALANCE'] || 0);
            const bankName = tl['CREDIT-GRANTOR'] || tl['CREDIT-GUARANTOR'] || tl['CREDIT-GRANTOR-NAME'] || tl['SUBSCRIBER-NAME'] || tl['LENDER-NAME'] || tl['CREDIT-GRANTOR-GROUP'] || 'Lending Institution';
            const facilityType = tl['ACCT-TYPE'] || tl['CREDIT-FACILITY-TYPE'] || tl['ACCOUNT-TYPE'] || 'Personal Loan';
            const acctNo = tl['ACCT-NUMBER'] || tl['ACCOUNT-NUMBER'] || '—';
            const disbursedDt = tl['DISBURSED-DT'] || tl['OPEN-DATE'] || tl['DISBURSED-DATE'] || '—';
            const closedDt = tl['CLOSED-DT'] || tl['CLOSED-DATE'] || '—';
            const rawHistory = Array.isArray(tl.HISTORY)
              ? (tl.HISTORY.find((h) => h.NAME === 'COMBINED-PAYMENT-HISTORY' || h.NAME === 'PAYMENT-HISTORY')?.VALUES || '')
              : (tl.HISTORY?.VALUES || tl['COMBINED-PAYMENT-HISTORY'] || tl['PAYMENT-HISTORY'] || '');
            const historyTokens = String(rawHistory).split('|').filter(Boolean);
            let maxDpdFound = 0;
            for (const rawTok of historyTokens) {
              const vp = rawTok.includes(',') ? rawTok.split(',').slice(1).join(',').trim() : rawTok.trim();
              const dn = parseInt(vp.split('/')[0].trim(), 10);
              if (!isNaN(dn) && dn > maxDpdFound) maxDpdFound = dn;
            }
            const displayDpd = overdueAmt > 0 ? `Overdue: ₹${overdueAmt.toLocaleString('en-IN')}` : (maxDpdFound > 0 ? `DPD: ${maxDpdFound}` : 'Standard / 0 DPD');
            const item = {
              id: parsedActive.length + parsedClosed.length + 1,
              bank: bankName,
              lender: bankName,
              type: facilityType,
              facilityType,
              accountNumber: acctNo,
              sanctioned: sanctionedAmt,
              sanctionedAmount: sanctionedAmt,
              balance: currentBal,
              balanceAmount: currentBal,
              overdueAmount: overdueAmt,
              isOverdue: overdueAmt > 0,
              status: isClosed ? 'Closed' : (overdueAmt > 0 ? 'Overdue' : 'Active'),
              date: disbursedDt !== '—' ? disbursedDt : closedDt,
              disbursedDate: disbursedDt,
              closedDate: closedDt,
              dpd: displayDpd,
              historyTokens,
            };
            if (isClosed) parsedClosed.push(item);
            else parsedActive.push(item);
          }
          activeLoans = parsedActive;
          closedLoans = parsedClosed;
          if (!totalAccounts) totalAccounts = parsedActive.length + parsedClosed.length;
          if (!activeAccounts) activeAccounts = parsedActive.length;
          if (!closedAccounts) closedAccounts = parsedClosed.length;
        }

        if (inquiries.length === 0) {
          let rawInq = stdData?.['INQUIRY-HISTORY'] || repData?.['INQUIRY-HISTORY'] || b2c?.['INQUIRY-HISTORY'] || resultObj?.['INQUIRY-HISTORY']?.['HISTORY'] || [];
          if (rawInq && !Array.isArray(rawInq) && Array.isArray(rawInq.HISTORY)) rawInq = rawInq.HISTORY;
          if (Array.isArray(rawInq)) inquiries = rawInq;
        }
        if (!pdfUrl && resultObj?.credit_report_link) pdfUrl = resultObj.credit_report_link;
        if (!reportDate && header) reportDate = header['DATE-OF-ISSUE'] || header['DATE-OF-REQUEST'] || reportDate;
      }

      // Secondary fallback: if dpdHistory exists (e.g. legacy row) while tradelines arrays are still empty, group by facility
      if (activeLoans.length === 0 && closedLoans.length === 0 && dpdHistory.length > 0) {
        const seen = new Map();
        for (const h of dpdHistory) {
          const key = `${h.lender || 'Lender'}::${h.account_number || h.facility_type || ''}`;
          if (!seen.has(key)) {
            seen.set(key, {
              id: seen.size + 1,
              bank: h.lender || 'Lending Institution',
              lender: h.lender || 'Lending Institution',
              type: h.facility_type || 'Personal Loan',
              facilityType: h.facility_type || 'Personal Loan',
              accountNumber: h.account_number || '—',
              sanctioned: Number(String(h.loan_amount || 0).replace(/[^\d.]/g, '')) || 0,
              balance: 0,
              overdueAmount: h.is_overdue ? 1 : 0,
              isOverdue: Boolean(h.is_overdue),
              status: h.is_overdue ? 'Overdue' : 'Active',
              date: h.month || '—',
              disbursedDate: h.month || '—',
              closedDate: '—',
              dpd: h.dpd || 'Standard / 0 DPD',
            });
          } else if (h.is_overdue) {
            const cur = seen.get(key);
            cur.isOverdue = true;
            cur.status = 'Overdue';
            cur.dpd = h.dpd || cur.dpd;
          }
        }
        activeLoans = Array.from(seen.values());
      }

      return {
        score,
        scoreDesc: effectiveReport?.crif_score_desc || null,
        totalAccounts,
        activeAccounts,
        closedAccounts,
        securedAccounts,
        unsecuredAccounts,
        totalSanctioned,
        totalBalance,
        securedBalance,
        unsecuredBalance,
        totalOverdue,
        pdfUrl,
        reportDate,
        activeLoans,
        closedLoans,
        inquiries,
        dpdHistory,
      };
    } else if (activeBureau === 'transunion') {
      const cibilObj = effectiveReport?.cibil || effectiveReport?.CIBIL || effectiveReport?.transunion || {};
      const score =
        cibilObj.score ??
        cibilObj.cibil_score ??
        effectiveReport?.cibil_score ??
        effectiveLead?.cibil_score ??
        effectiveLead?.cibilScore ??
        null;

      const activeLoans = Array.isArray(effectiveReport?.cibil_active_loans) ? effectiveReport.cibil_active_loans : [];
      const closedLoans = Array.isArray(effectiveReport?.cibil_closed_loans) ? effectiveReport.cibil_closed_loans : [];
      const inquiries = Array.isArray(effectiveReport?.cibil_inquiries) ? effectiveReport.cibil_inquiries : [];
      const dpdHistory = Array.isArray(effectiveReport?.cibil_dpd_history_6m) ? effectiveReport.cibil_dpd_history_6m : [];

      return {
        score,
        scoreDesc: effectiveReport?.cibil_score_desc || null,
        totalAccounts: Number(effectiveReport?.cibil_total_accounts ?? effectiveReport?.total_accounts ?? (activeLoans.length + closedLoans.length)),
        activeAccounts: Number(effectiveReport?.cibil_active_accounts ?? effectiveReport?.active_accounts ?? activeLoans.length),
        closedAccounts: Number(effectiveReport?.cibil_closed_accounts ?? effectiveReport?.closed_accounts ?? closedLoans.length),
        securedAccounts: Number(effectiveReport?.cibil_secured_accounts ?? 0),
        unsecuredAccounts: Number(effectiveReport?.cibil_unsecured_accounts ?? 0),
        totalSanctioned: Number(effectiveReport?.cibil_sanctioned_amt ?? 0),
        totalBalance: Number(effectiveReport?.cibil_total_balance ?? 0),
        securedBalance: Number(effectiveReport?.cibil_secured_balance ?? 0),
        unsecuredBalance: Number(effectiveReport?.cibil_unsecured_balance ?? 0),
        totalOverdue: Number(effectiveReport?.cibil_overdue_amt ?? 0),
        pdfUrl: effectiveReport?.cibil_pdf_url || effectiveReport?.report_url || effectiveLead?.cibil_pdf_url || null,
        reportDate: effectiveReport?.cibil_report_date || effectiveReport?.report_date || effectiveLead?.cibil_report_date || null,
        activeLoans,
        closedLoans,
        inquiries,
        dpdHistory,
      };
    } else {
      const expObj = effectiveReport?.experian || effectiveReport?.EXPERIAN || {};
      const score =
        expObj.score ??
        expObj.experian_score ??
        effectiveReport?.experian_score ??
        effectiveLead?.experian_score ??
        null;

      const activeLoans = Array.isArray(effectiveReport?.experian_active_loans) ? effectiveReport.experian_active_loans : [];
      const closedLoans = Array.isArray(effectiveReport?.experian_closed_loans) ? effectiveReport.experian_closed_loans : [];
      const inquiries = Array.isArray(effectiveReport?.experian_inquiries) ? effectiveReport.experian_inquiries : [];
      const dpdHistory = Array.isArray(effectiveReport?.experian_dpd_history_6m) ? effectiveReport.experian_dpd_history_6m : [];

      return {
        score,
        scoreDesc: effectiveReport?.experian_score_desc || null,
        totalAccounts: Number(effectiveReport?.experian_total_accounts ?? effectiveReport?.total_accounts ?? (activeLoans.length + closedLoans.length)),
        activeAccounts: Number(effectiveReport?.experian_active_accounts ?? effectiveReport?.active_accounts ?? activeLoans.length),
        closedAccounts: Number(effectiveReport?.experian_closed_accounts ?? effectiveReport?.closed_accounts ?? closedLoans.length),
        securedAccounts: Number(effectiveReport?.experian_secured_accounts ?? 0),
        unsecuredAccounts: Number(effectiveReport?.experian_unsecured_accounts ?? 0),
        totalSanctioned: Number(effectiveReport?.experian_sanctioned_amt ?? 0),
        totalBalance: Number(effectiveReport?.experian_total_balance ?? 0),
        securedBalance: 0,
        unsecuredBalance: 0,
        totalOverdue: Number(effectiveReport?.experian_overdue_amt ?? 0),
        pdfUrl: effectiveReport?.experian_pdf_url || effectiveReport?.report_url || null,
        reportDate: effectiveReport?.experian_report_date || effectiveReport?.report_date || null,
        activeLoans,
        closedLoans,
        inquiries,
        dpdHistory,
      };
    }
  }, [activeBureau, effectiveReport, effectiveLead, parsedRawJson]);

  // Derived tradelines and records
  const activeLoans = activeBureauData.activeLoans;
  const closedLoans = activeBureauData.closedLoans;
  const inquiries = activeBureauData.inquiries;

  const totalAccounts = activeBureauData.totalAccounts;
  const activeAccounts = activeBureauData.activeAccounts;
  const closedAccounts = activeBureauData.closedAccounts;
  const securedAccounts = activeBureauData.securedAccounts;
  const unsecuredAccounts = activeBureauData.unsecuredAccounts;

  // Fully Dynamic Financial Exposure Totals (0 Hardcoding, computed directly from records)
  const totalSanctionedAmt = useMemo(() => {
    if (activeBureauData.totalSanctioned > 0) return activeBureauData.totalSanctioned;
    return [...activeLoans, ...closedLoans].reduce((sum, tl) => {
      const val = Number(tl.sanctioned || tl.sanctionedAmount || tl.amount || 0);
      return sum + (isNaN(val) ? 0 : val);
    }, 0);
  }, [activeBureauData.totalSanctioned, activeLoans, closedLoans]);

  const totalBalanceAmt = useMemo(() => {
    if (activeBureauData.totalBalance > 0) return activeBureauData.totalBalance;
    return activeLoans.reduce((sum, tl) => {
      const val = Number(tl.balance || tl.balanceAmount || 0);
      return sum + (isNaN(val) ? 0 : val);
    }, 0);
  }, [activeBureauData.totalBalance, activeLoans]);

  const totalOverdueAmt = useMemo(() => {
    if (activeBureauData.totalOverdue > 0) return activeBureauData.totalOverdue;
    return activeLoans.reduce((sum, tl) => {
      const val = Number(tl.overdueAmount || tl.overdue || 0);
      return sum + (isNaN(val) ? 0 : val);
    }, 0);
  }, [activeBureauData.totalOverdue, activeLoans]);

  const securedBalanceAmt = activeBureauData.securedBalance;
  const unsecuredBalanceAmt = activeBureauData.unsecuredBalance;

  // Report Date Formatter
  const reportDate = useMemo(() => {
    const d = activeBureauData.reportDate || effectiveLead?.created_at;
    if (!d || d === '—') return 'Verified';
    try {
      const dt = new Date(d);
      if (!isNaN(dt.getTime())) {
        return dt.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
      }
      return String(d).split('T')[0];
    } catch {
      return String(d);
    }
  }, [activeBureauData.reportDate, effectiveLead?.created_at]);

  // Document URL Resolver & Sanitizer (Filters out expired vendor links)
  const resolveDocUrl = (urlOrDoc) => {
    if (!urlOrDoc) return null;
    let url = typeof urlOrDoc === 'string' ? urlOrDoc : (urlOrDoc.url || urlOrDoc.directUrl || urlOrDoc.streamUrl || urlOrDoc.file_path || urlOrDoc.filePath);
    const fn = typeof urlOrDoc === 'object' ? (urlOrDoc.fileName || urlOrDoc.file_name) : (url && !url.startsWith('data:') && !url.includes('?') ? url.split('/').pop() : null);

    // Discard expired temporary vendor web tokens
    if (url && url.includes('hostingersite.com')) {
      url = null;
    }

    if (!url && fn) {
      url = `${DOC_BASE_URL}/customer_documents/${encodeURIComponent(fn)}`;
    } else if (url && !url.startsWith('http')) {
      const cleanPath = url.startsWith('/') ? url : `/${url}`;
      url = `${DOC_BASE_URL}${cleanPath}`;
    }
    return url;
  };

  // Find CRIF Document directly from customer_documents list if present
  const crifDocFromList = useMemo(() => {
    const docs = liveDetail?.documents || [];
    return docs.find((d) => {
      const type = String(d.docType || d.doc_type || d.name || '').toUpperCase();
      const fn = String(d.fileName || d.file_name || '').toUpperCase();
      return type.includes('CRIF') || fn.includes('CRIF');
    });
  }, [liveDetail?.documents]);

  const pdfUrl = useMemo(() => {
    if (activeBureau === 'crif') {
      const direct = resolveDocUrl(activeBureauData.pdfUrl);
      if (direct) return direct;
      if (crifDocFromList) return resolveDocUrl(crifDocFromList);
      return null;
    } else if (activeBureau === 'transunion') {
      return resolveDocUrl(activeBureauData.pdfUrl);
    } else {
      return resolveDocUrl(activeBureauData.pdfUrl);
    }
  }, [activeBureau, activeBureauData.pdfUrl, crifDocFromList]);

  // Score Evaluation
  const scoreNum = Number(activeBureauData.score);
  const isCrifScore11 = activeBureau === 'crif' && scoreNum === 11;
  const isStandardScore = !isNaN(scoreNum) && scoreNum >= 300 && scoreNum <= 900;
  const isNtc = String(activeBureauData.score).toUpperCase() === 'NTC';
  const hasBureauReport = Boolean(
    isCrifScore11 ||
    isStandardScore ||
    isNtc ||
    totalAccounts > 0 ||
    pdfUrl ||
    (activeBureauData.reportDate && activeBureauData.reportDate !== '—')
  );

  let displayScore = 'N/A';
  let scoreSubtitle = 'NO SCORE';
  let riskLabel = 'NOT POLLED';
  let riskColor = 'bg-slate-100 text-slate-600 border-slate-200';
  let normalizedPercentage = 0;
  let scoreCategoryDesc = 'No Score Available';
  let interpretationText = `${currentBureauName} report has not been queried yet for this lead.`;

  if (isCrifScore11) {
    displayScore = '11';
    scoreSubtitle = 'Active Facilities > 50';
    riskLabel = 'HIGH EXPOSURE';
    riskColor = 'bg-amber-50 text-amber-900 border-amber-300';
    normalizedPercentage = 0.82;
    scoreCategoryDesc = 'Score 11 (High Volume Tradelines)';
    interpretationText =
      activeBureauData.scoreDesc ||
      `Score 11 recorded: CRIF High Mark indicates more than 50 active facilities found (${activeAccounts} running facilities, ${totalAccounts} total tradelines). Extensive credit footprint on record.`;
  } else if (isStandardScore) {
    displayScore = String(scoreNum);
    normalizedPercentage = Math.min(Math.max((scoreNum - 300) / 600, 0), 1);
    if (scoreNum >= 750) {
      riskLabel = 'LOW RISK';
      scoreSubtitle = 'EXCELLENT';
      riskColor = 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]';
      scoreCategoryDesc = `${scoreNum} Points (Prime Grade)`;
    } else if (scoreNum >= 650) {
      riskLabel = 'MEDIUM RISK';
      scoreSubtitle = 'GOOD / MODERATE';
      riskColor = 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]';
      scoreCategoryDesc = `${scoreNum} Points (Standard)`;
    } else {
      riskLabel = 'HIGH RISK';
      scoreSubtitle = 'CAUTION';
      riskColor = 'bg-[#FFF1F2] text-[#9F1239] border-[#FECDD3]';
      scoreCategoryDesc = `${scoreNum} Points (Sub-Prime)`;
    }
    interpretationText =
      activeBureauData.scoreDesc ||
      `Score ${scoreNum} verified from ${currentBureauName}. Delinquency risk classified as ${riskLabel}.`;
  } else if (isNtc) {
    displayScore = 'NTC';
    scoreSubtitle = 'NEW TO CREDIT';
    riskLabel = 'NEW TO CREDIT';
    riskColor = 'bg-blue-50 text-blue-800 border-blue-200';
    normalizedPercentage = 0.2;
    scoreCategoryDesc = 'New To Credit (Zero Retail Inquiries)';
    interpretationText =
      activeBureauData.scoreDesc ||
      'New To Credit applicant: Zero prior active trade facilities or delinquency records found.';
  } else if (hasBureauReport) {
    displayScore = activeBureauData.score ? String(activeBureauData.score) : 'Active';
    scoreSubtitle = `${totalAccounts} Tradelines`;
    riskLabel = 'VERIFIED';
    riskColor = 'bg-emerald-50 text-emerald-800 border-emerald-200';
    normalizedPercentage = 0.5;
    scoreCategoryDesc = 'Report Active on File';
    interpretationText = `${currentBureauName} investigation report loaded with ${totalAccounts} total accounts on file.`;
  }

  const gaugeArcLength = 235.62;
  const strokeDashoffset = hasBureauReport
    ? gaugeArcLength * (1 - Math.max(0, Math.min(1, normalizedPercentage)))
    : gaugeArcLength;

  // Dynamic DPD Summary Metrics (strictly live from report)
  const dpd30 = effectiveReport?.dpd_30_days ?? effectiveLead.dpd_30_days ?? '0 DPD';
  const dpd60 = effectiveReport?.dpd_60_days ?? effectiveLead.dpd_60_days ?? '0 DPD';
  const dpd90 = effectiveReport?.dpd_90_days ?? effectiveLead.dpd_90_days ?? '0 DPD';
  const dpd180 = effectiveReport?.dpd_120_days ?? effectiveLead.dpd_120_days ?? '0 DPD';
  const dpdOverall =
    effectiveReport?.dpd_overall ??
    effectiveLead.dpd_overall ??
    (hasBureauReport ? (totalOverdueAmt > 0 ? `Overdue: ₹${totalOverdueAmt.toLocaleString('en-IN')}` : '0 DPD (Clean)') : 'Not Queried');

  const delinquencySummary = hasBureauReport
    ? effectiveReport?.dpd_overall
      ? `Delinquency Summary: ${effectiveReport.dpd_overall} recorded across active facilities.`
      : totalOverdueAmt > 0
      ? `Delinquency Summary: Overdue balance of ₹${totalOverdueAmt.toLocaleString('en-IN')} recorded.`
      : 'Delinquency Summary: 0 DPD recorded across active tradelines. Clean repayment track.'
    : 'Delinquency Summary: No bureau DPD records reported.';

  // 3. Dynamic Resolution of Full 6-Month DPD History
  // Uses backend pre-flattened 1080 history list if available, or dynamically derives from tradelines tokens
  const dpdHistory = useMemo(() => {
    if (activeBureauData.dpdHistory && activeBureauData.dpdHistory.length > 0) {
      return activeBureauData.dpdHistory;
    }

    const allLoans = [...activeLoans, ...closedLoans];
    if (allLoans.length === 0) return [];

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const now = new Date();
    const list = [];
    let seq = 1;

    for (const tl of allLoans) {
      const tokens = Array.isArray(tl.historyTokens) ? tl.historyTokens : [];
      for (let mIdx = 0; mIdx < 6; mIdx++) {
        const targetDate = new Date(now.getFullYear(), now.getMonth() - mIdx, 1);
        let monthLabel = `${monthNames[targetDate.getMonth()]} ${targetDate.getFullYear()}`;
        let tokenDpd = '000';

        if (tokens[mIdx]) {
          const rawPart = String(tokens[mIdx]).trim();
          let valPart = rawPart;
          if (rawPart.includes(',')) {
            const commaIdx = rawPart.indexOf(',');
            const dtLabel = rawPart.slice(0, commaIdx).trim();
            valPart = rawPart.slice(commaIdx + 1).trim();
            if (dtLabel) monthLabel = dtLabel.replace(':', ' ');
          }
          tokenDpd = valPart.split('/')[0].trim();
          const monthPart = valPart.split('/')[1];
          if (!rawPart.includes(',') && monthPart && monthPart.length === 6) {
            const y = monthPart.slice(0, 4);
            const m = parseInt(monthPart.slice(4, 6), 10) - 1;
            if (m >= 0 && m < 12) {
              monthLabel = `${monthNames[m]} ${y}`;
            }
          }
        } else if (mIdx === 0 && tl.overdueAmount > 0) {
          tokenDpd = `Overdue: ₹${Number(tl.overdueAmount).toLocaleString('en-IN')}`;
        }

        const isDelinq =
          (mIdx === 0 && tl.overdueAmount > 0) ||
          (tokenDpd !== '000' && tokenDpd !== '0' && tokenDpd !== 'XXX' && tokenDpd !== '—' && tokenDpd !== '' && !tokenDpd.includes('0 DPD') && !tokenDpd.includes('Clean'));

        list.push({
          id: seq++,
          lender: tl.lender || tl.bank || 'Financial Institution',
          loan_amount: tl.sanctioned || tl.balance || tl.amount || 0,
          facility_type: tl.facilityType || tl.type || 'Personal Loan',
          month: monthLabel,
          dpd: isDelinq ? (tokenDpd.startsWith('Overdue') ? tokenDpd : Number(tokenDpd) > 0 ? `${Number(tokenDpd)} DPD` : `DPD: ${tokenDpd}`) : '0 DPD (On-time)',
          status_code: isDelinq ? tokenDpd : '000',
          is_overdue: isDelinq,
          account_number: tl.accountNumber || '—',
        });
      }
    }
    return list;
  }, [activeBureauData.dpdHistory, activeLoans, closedLoans]);

  // Delinquency Checker
  const isItemDelinquent = (item) => {
    if (item.is_overdue) return true;
    const sc = String(item.status_code || '').trim();
    if (sc && sc !== '000' && sc !== '0' && sc !== 'XXX' && sc !== 'STD' && sc !== '—') {
      const n = parseInt(sc, 10);
      if (!isNaN(n) && n > 0) return true;
    }
    const dStr = String(item.dpd || '');
    if (dStr.startsWith('Overdue') || (dStr.includes('DPD:') && !dStr.includes('0 DPD') && !dStr.includes('000'))) {
      return true;
    }
    return false;
  };

  const delinquentCount = useMemo(() => {
    return dpdHistory.filter(isItemDelinquent).length;
  }, [dpdHistory]);

  // Filtered 6M DPD History based on active tab and search query
  const filteredHistory = useMemo(() => {
    return dpdHistory.filter((item) => {
      if (historyTab === 'delinquent' && !isItemDelinquent(item)) return false;

      if (!historySearchQuery.trim()) return true;
      const q = historySearchQuery.toLowerCase();
      return (
        (item.lender && item.lender.toLowerCase().includes(q)) ||
        (item.facility_type && item.facility_type.toLowerCase().includes(q)) ||
        (item.month && item.month.toLowerCase().includes(q)) ||
        (item.account_number && String(item.account_number).toLowerCase().includes(q)) ||
        (item.dpd && item.dpd.toLowerCase().includes(q)) ||
        (item.loan_amount && String(item.loan_amount).includes(q))
      );
    });
  }, [dpdHistory, historyTab, historySearchQuery]);

  // Pagination calculations
  const totalPages = Math.max(1, Math.ceil(filteredHistory.length / pageSize));
  const paginatedHistory = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredHistory.slice(start, start + pageSize);
  }, [filteredHistory, currentPage, pageSize]);

  const startEntry = filteredHistory.length > 0 ? (currentPage - 1) * pageSize + 1 : 0;
  const endEntry = Math.min(currentPage * pageSize, filteredHistory.length);

  const getPageNumbers = () => {
    const pages = [];
    const maxVisible = 5;
    let start = Math.max(1, currentPage - 2);
    let end = Math.min(totalPages, start + maxVisible - 1);
    if (end - start < maxVisible - 1) {
      start = Math.max(1, end - maxVisible + 1);
    }
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  };

  // Combined tradelines, facility facets, and filtered/paginated explorer lists (Telecaller parity)
  const allTradelines = useMemo(() => {
    const act = activeLoans.map((tl) => ({ ...tl, _isClosed: false }));
    const cls = closedLoans.map((tl) => ({ ...tl, _isClosed: true }));
    return [...act, ...cls];
  }, [activeLoans, closedLoans]);

  const availableFacilities = useMemo(() => {
    const counts = new Map();
    for (const tl of allTradelines) {
      const fName = String(tl.facilityType || tl.type || 'Personal Loan').trim() || 'Personal Loan';
      counts.set(fName, (counts.get(fName) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allTradelines]);

  const filterTradelinesList = (list) => {
    const q = tradelineSearchQuery.trim().toLowerCase();
    return list.filter((tl) => {
      if (selectedFacilityFilter !== 'ALL') {
        const fName = String(tl.facilityType || tl.type || 'Personal Loan').trim().toLowerCase();
        if (fName !== selectedFacilityFilter.toLowerCase()) return false;
      }
      if (!q) return true;
      return (
        (tl.bank && tl.bank.toLowerCase().includes(q)) ||
        (tl.lender && tl.lender.toLowerCase().includes(q)) ||
        (tl.facilityType && tl.facilityType.toLowerCase().includes(q)) ||
        (tl.type && tl.type.toLowerCase().includes(q)) ||
        (tl.accountNumber && String(tl.accountNumber).toLowerCase().includes(q)) ||
        (tl.dpd && String(tl.dpd).toLowerCase().includes(q))
      );
    });
  };

  const filteredActiveTradelines = useMemo(
    () => filterTradelinesList(activeLoans),
    [activeLoans, tradelineSearchQuery, selectedFacilityFilter]
  );

  const filteredClosedTradelines = useMemo(
    () => filterTradelinesList(closedLoans),
    [closedLoans, tradelineSearchQuery, selectedFacilityFilter]
  );

  const filteredAllTradelines = useMemo(
    () => filterTradelinesList(allTradelines),
    [allTradelines, tradelineSearchQuery, selectedFacilityFilter]
  );

  const activeExplorerList = useMemo(() => {
    if (activeFacilityTab === 'active') return filteredActiveTradelines;
    if (activeFacilityTab === 'closed') return filteredClosedTradelines;
    if (activeFacilityTab === 'all') return filteredAllTradelines;
    return [];
  }, [activeFacilityTab, filteredActiveTradelines, filteredClosedTradelines, filteredAllTradelines]);

  const tradelineTotalPages = Math.max(1, Math.ceil(activeExplorerList.length / pageSize));
  const safeTradelinePage = Math.min(tradelinePage, tradelineTotalPages);
  const paginatedTradelines = useMemo(() => {
    const start = (safeTradelinePage - 1) * pageSize;
    return activeExplorerList.slice(start, start + pageSize);
  }, [activeExplorerList, safeTradelinePage, pageSize]);

  const filteredInquiries = useMemo(() => {
    if (!tradelineSearchQuery.trim()) return inquiries;
    const q = tradelineSearchQuery.toLowerCase();
    return inquiries.filter(
      (inq) =>
        ((inq['LENDER-NAME'] || inq['MEMBER-NAME'] || '') && String(inq['LENDER-NAME'] || inq['MEMBER-NAME']).toLowerCase().includes(q)) ||
        ((inq['CREDIT-INQ-PURPS-TYPE'] || inq['PURPOSE'] || '') && String(inq['CREDIT-INQ-PURPS-TYPE'] || inq['PURPOSE']).toLowerCase().includes(q)) ||
        (inq['AMOUNT'] && String(inq['AMOUNT']).toLowerCase().includes(q))
    );
  }, [inquiries, tradelineSearchQuery]);

  return (
    <div className="space-y-4">
      {/* ── 1. BUREAU SELECTOR ROW ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-extrabold text-[14px] text-slate-900 tracking-tight">
              Credit Bureau Investigation (Telecaller Bureau Selection)
            </h3>
            <p className="text-[11px] text-slate-500">
              Real-time bureau investigation across CRIF High Mark, TransUnion CIBIL, and Experian.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {parsedRawJson && (
              <button
                type="button"
                onClick={() => setShowJsonModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 font-extrabold text-[11px] hover:bg-indigo-100 transition-all shadow-xs cursor-pointer"
                title={`View raw ${currentBureauName} JSON payload`}
              >
                <Code2 className="w-3.5 h-3.5 text-indigo-600" />
                <span>View JSON</span>
              </button>
            )}
            {pdfUrl && (
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white font-extrabold text-[11px] hover:bg-slate-800 transition-all shadow-xs"
                title="Open full official bureau report PDF"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Official Bureau PDF</span>
                <ExternalLink className="w-3 h-3 text-slate-300" />
              </a>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* CRIF High Mark */}
          <div
            onClick={() => {
              setActiveBureau('crif');
              setCurrentPage(1);
              logPanelAction({
                leadId: effectiveLead?.id,
                action: 'BUREAU_SWITCH',
                remarks: `[CREDIT] Switched Credit Bureau view to CRIF High Mark`,
                section: 'Credit Bureau',
              });
            }}
            className={`border rounded-xl p-3.5 cursor-pointer transition-all ${
              activeBureau === 'crif'
                ? 'border-slate-800 bg-slate-50/80 shadow-xs ring-1 ring-slate-800'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-xs text-slate-900">CRIF High Mark</span>
                <span className="bg-slate-200 text-slate-700 text-[9px] font-bold px-1.5 py-0.2 rounded">
                  Default
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-bold text-slate-800">
                  {effectiveReport?.crif_score || effectiveReport?.crif?.score || effectiveLead?.crif_score || (effectiveLead?.creditScore > 0 ? effectiveLead.creditScore : 'N/A')}
                </span>
                {onEditField && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditField('crif_score', 'CRIF Score', effectiveReport?.crif_score || effectiveLead?.crif_score || '', 'number');
                    }}
                    className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                    title="Edit CRIF Score in database"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <p className="text-[10px] text-slate-500 mt-1">CRIF Retail Consumer Engine</p>
          </div>

          {/* TransUnion CIBIL */}
          <div
            onClick={() => {
              setActiveBureau('transunion');
              setCurrentPage(1);
              logPanelAction({
                leadId: effectiveLead?.id,
                action: 'BUREAU_SWITCH',
                remarks: `[CREDIT] Switched Credit Bureau view to TransUnion CIBIL`,
                section: 'Credit Bureau',
              });
            }}
            className={`border rounded-xl p-3.5 cursor-pointer transition-all ${
              activeBureau === 'transunion'
                ? 'border-slate-800 bg-slate-50/80 shadow-xs ring-1 ring-slate-800'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-xs text-slate-700">TransUnion CIBIL</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-bold text-slate-700">
                  {effectiveReport?.cibil_score || effectiveReport?.cibil?.score || effectiveLead?.cibil_score || effectiveLead?.cibilScore || 'N/A'}
                </span>
                {onEditField && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditField('cibil_score', 'CIBIL Score', effectiveReport?.cibil_score || effectiveLead?.cibil_score || '', 'number');
                    }}
                    className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                    title="Edit CIBIL Score in database"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <p className="text-[10px] text-slate-400 mt-1">Primary Bureau Query</p>
          </div>

          {/* Experian */}
          <div
            onClick={() => {
              setActiveBureau('experian');
              setCurrentPage(1);
              logPanelAction({
                leadId: effectiveLead?.id,
                action: 'BUREAU_SWITCH',
                remarks: `[CREDIT] Switched Credit Bureau view to Experian`,
                section: 'Credit Bureau',
              });
            }}
            className={`border rounded-xl p-3.5 cursor-pointer transition-all ${
              activeBureau === 'experian'
                ? 'border-slate-800 bg-slate-50/80 shadow-xs ring-1 ring-slate-800'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-xs text-slate-700">Experian</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-bold text-slate-700">
                  {effectiveReport?.experian_score || effectiveReport?.experian?.score || effectiveLead?.experian_score || 'N/A'}
                </span>
                {onEditField && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditField('experian_score', 'Experian Score', effectiveReport?.experian_score || effectiveLead?.experian_score || '', 'number');
                    }}
                    className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                    title="Edit Experian Score in database"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <p className="text-[10px] text-slate-400 mt-1">Secondary Bureau Engine</p>
          </div>
        </div>
      </div>

      {/* ── 2. SCORE GAUGE & 6 METRICS GRID ── */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-xs text-center space-y-4">
        <div className="flex items-center justify-between text-left pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded bg-emerald-600 text-white font-bold text-[10px] flex items-center justify-center">
              {activeBureau.slice(0, 4).toUpperCase()}
            </span>
            <div>
              <h4 className="font-extrabold text-xs text-slate-900">
                {currentBureauName} Credit Score
              </h4>
              <p className="text-[10px] text-slate-400">Retail Consumer Bureau Engine</p>
            </div>
          </div>
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
            hasBureauReport
              ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
              : 'bg-slate-100 text-slate-500'
          }`}>
            {hasBureauReport ? 'Verified Score' : 'Not Polled'}
          </span>
        </div>

        {/* Semi-Circle Score Gauge */}
        <div className="flex flex-col items-center justify-center py-2">
          <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest block mb-1">
            {currentBureauName} SCORE
          </span>

          <div className="relative w-64 h-36 flex items-end justify-center">
            <svg className="w-full h-full" viewBox="0 0 200 115">
              <defs>
                <linearGradient id="scoreGaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#EF4444" />
                  <stop offset="25%" stopColor="#F97316" />
                  <stop offset="50%" stopColor="#F59E0B" />
                  <stop offset="75%" stopColor="#10B981" />
                  <stop offset="100%" stopColor="#059669" />
                </linearGradient>
              </defs>

              {/* Background Track Arc */}
              <path
                d="M 25 100 A 75 75 0 0 1 175 100"
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="14"
                strokeLinecap="round"
              />

              {/* Dynamic Active Score Arc */}
              <path
                d="M 25 100 A 75 75 0 0 1 175 100"
                fill="none"
                stroke="url(#scoreGaugeGrad)"
                strokeWidth="14"
                strokeLinecap="round"
                strokeDasharray="235.62"
                strokeDashoffset={strokeDashoffset}
                className="transition-all duration-1000 ease-out"
              />
            </svg>

            {/* Score & Subtitle in Center of Arch */}
            <div className="absolute inset-0 flex flex-col items-center justify-end pb-1 pointer-events-none">
              <span className="text-3xl font-black text-slate-800 tracking-tight leading-none">
                {displayScore}
              </span>
              <span className={`text-[10px] font-black uppercase tracking-wider mt-1.5 px-2.5 py-0.5 rounded-full border shadow-2xs ${riskColor}`}>
                {scoreSubtitle}
              </span>
            </div>
          </div>

          {/* Min / Max / Mid Scale Ticks */}
          <div className="flex items-center justify-between w-60 text-[10px] font-bold text-slate-400 mt-2 px-1">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 inline-block" />
              300 (Min)
            </span>
            <span className="text-slate-400 font-semibold">600 (Avg)</span>
            <span className="flex items-center gap-1">
              900 (Max)
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
            </span>
          </div>
        </div>

        {/* 6 Metrics Grid (Direct DB values) */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2 text-left pt-2 border-t border-slate-100">
          <div className="p-2.5 bg-slate-50/60 rounded-xl relative group">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-extrabold text-slate-400 uppercase block">
                BUREAU SCORE
              </span>
              {onEditField && (
                <button
                  type="button"
                  onClick={() => {
                    const scoreKey = activeBureau === 'crif' ? 'crif_score' : activeBureau === 'transunion' ? 'cibil_score' : 'experian_score';
                    onEditField(scoreKey, `${currentBureauName} Score`, displayScore !== 'N/A' && displayScore !== 'NTC' ? displayScore : '', 'number');
                  }}
                  className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-0.5 rounded cursor-pointer transition-colors"
                  title={`Edit ${currentBureauName} Score in database`}
                >
                  <Edit2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
            <span className="font-black text-sm text-slate-800">{displayScore}</span>
            <span className="text-[9px] text-slate-400 block">{currentBureauName}</span>
          </div>

          <div className="p-2.5 bg-slate-50/60 rounded-xl relative group">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-extrabold text-slate-400 uppercase block">
                TOTAL ACCOUNTS
              </span>
              {onEditField && (
                <button
                  type="button"
                  onClick={() => onEditField('total_accounts', 'Total Accounts', totalAccounts, 'number')}
                  className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-0.5 rounded cursor-pointer transition-colors"
                  title="Edit Total Accounts in database"
                >
                  <Edit2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
            <span className="font-black text-sm text-slate-800">{totalAccounts}</span>
            <span className="text-[9px] text-slate-400 block">Tradelines</span>
          </div>

          <div className="p-2.5 bg-slate-50/60 rounded-xl relative group">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-extrabold text-slate-400 uppercase block">
                ACTIVE ACCOUNTS
              </span>
              {onEditField && (
                <button
                  type="button"
                  onClick={() => onEditField('active_accounts', 'Active Accounts', activeAccounts, 'number')}
                  className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-0.5 rounded cursor-pointer transition-colors"
                  title="Edit Active Accounts in database"
                >
                  <Edit2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
            <span className="font-black text-sm text-slate-800">{activeAccounts}</span>
            <span className="text-[9px] text-slate-400 block">Running Facilities</span>
          </div>

          <div className="p-2.5 bg-slate-50/60 rounded-xl relative group">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-extrabold text-slate-400 uppercase block">
                CLOSED ACCOUNTS
              </span>
              {onEditField && (
                <button
                  type="button"
                  onClick={() => onEditField('closed_accounts', 'Closed Accounts', closedAccounts, 'number')}
                  className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-0.5 rounded cursor-pointer transition-colors"
                  title="Edit Closed Accounts in database"
                >
                  <Edit2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
            <span className="font-black text-sm text-slate-800">{closedAccounts}</span>
            <span className="text-[9px] text-slate-400 block">Settled / Closed</span>
          </div>

          <div className="p-2.5 bg-slate-50/60 rounded-xl">
            <span className="text-[9px] font-extrabold text-slate-400 uppercase block">
              REPORT DATE
            </span>
            <span className="font-bold text-sm text-slate-800">{reportDate}</span>
            <span className="text-[9px] text-slate-400 block">Query Timestamp</span>
          </div>

          <div className="p-2.5 bg-slate-50/60 rounded-xl">
            <span className="text-[9px] font-extrabold text-slate-400 uppercase block">
              BUREAU STATUS
            </span>
            <span className="font-bold text-xs text-slate-700">
              {hasBureauReport ? 'Report Active' : 'Not Queried'}
            </span>
            <span className="text-[9px] text-slate-400 block">
              Status: {hasBureauReport ? 'Verified' : 'Pipeline'}
            </span>
          </div>
        </div>
      </div>

      {/* ── 3. DPD & DELINQUENCY ANALYSIS ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Box 1: Factors & Interpretation */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-extrabold text-xs text-slate-900">
              {currentBureauName} Factors &amp; Interpretation
            </h4>
            <div className="flex items-center gap-2">
              {parsedRawJson && (
                <button
                  type="button"
                  onClick={() => setShowJsonModal(true)}
                  className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 px-2 py-0.5 rounded-md flex items-center gap-1 cursor-pointer"
                >
                  <Code2 className="w-3 h-3" />
                  <span>View JSON</span>
                </button>
              )}
              {pdfUrl && (
                <a
                  href={pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-0.5"
                >
                  <span>View PDF</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">{interpretationText}</p>

          <div className="flex items-center gap-4 pt-2">
            <div>
              <span className="text-[9px] font-bold text-slate-400 uppercase block">
                SCORE CATEGORY
              </span>
              <span className="font-bold text-xs text-slate-800">{scoreCategoryDesc}</span>
            </div>
            <div>
              <span className="text-[9px] font-bold text-slate-400 uppercase block">
                RISK ASSESSMENT
              </span>
              <span className={`text-[10px] font-black px-2 py-0.5 rounded border ${riskColor}`}>
                {riskLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Box 2: DPD & Delinquency Analysis */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-extrabold text-xs text-slate-900">
              DPD &amp; Delinquency Analysis ({currentBureauName})
            </h4>
            <span
              className={`text-[9.5px] font-bold px-2 py-0.5 rounded ${
                hasBureauReport
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-400'
              }`}
            >
              {hasBureauReport ? 'Queried & Verified' : 'Not Queried'}
            </span>
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">{delinquencySummary}</p>

          <div className="pt-2 flex items-center gap-2 text-[10.5px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Delinquency status synchronized from official Bureau tradelines data</span>
          </div>
        </div>
      </div>

      {/* ── 4. DPD COUNTS ROW (5 CARDS DYNAMICALLY BOUND TO DB) ── */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="p-2.5 border border-slate-100 rounded-xl bg-slate-50/50">
          <span className="text-[9.5px] font-extrabold text-slate-500 uppercase block">
            LAST 30 DAYS DPD
          </span>
          <span className="font-black text-sm text-slate-900">{dpd30}</span>
          <span className="text-[9px] text-slate-400 block">30 Days Overdue</span>
        </div>

        <div className="p-2.5 border border-slate-100 rounded-xl bg-slate-50/50">
          <span className="text-[9.5px] font-extrabold text-slate-500 uppercase block">
            LAST 60 DAYS DPD
          </span>
          <span className="font-black text-sm text-slate-900">{dpd60}</span>
          <span className="text-[9px] text-slate-400 block">60 Days Overdue</span>
        </div>

        <div className="p-2.5 border border-slate-100 rounded-xl bg-slate-50/50">
          <span className="text-[9.5px] font-extrabold text-slate-500 uppercase block">
            LAST 90 DAYS DPD
          </span>
          <span className="font-black text-sm text-slate-900">{dpd90}</span>
          <span className="text-[9px] text-slate-400 block">90 Days Overdue</span>
        </div>

        <div className="p-2.5 border border-slate-100 rounded-xl bg-slate-50/50">
          <span className="text-[9.5px] font-extrabold text-slate-500 uppercase block">
            180+ DAYS DPD
          </span>
          <span className="font-black text-sm text-slate-900">{dpd180}</span>
          <span className="text-[9px] text-slate-400 block">180+ Days Overdue</span>
        </div>

        <div className={`p-2.5 border rounded-xl col-span-2 sm:col-span-1 ${
          dpdOverall.includes('Clean') || dpdOverall === '0 DPD'
            ? 'border-emerald-200 bg-[#ECFDF5]'
            : 'border-rose-200 bg-[#FFF1F2]'
        }`}>
          <span className={`text-[9.5px] font-extrabold uppercase block ${
            dpdOverall.includes('Clean') || dpdOverall === '0 DPD' ? 'text-[#065F46]' : 'text-rose-800'
          }`}>
            PORTFOLIO DPD TRACK
          </span>
          <span className={`font-black text-sm ${
            dpdOverall.includes('Clean') || dpdOverall === '0 DPD' ? 'text-[#065F46]' : 'text-rose-900'
          }`}>
            {dpdOverall}
          </span>
          <span className={`text-[9px] block ${
            dpdOverall.includes('Clean') || dpdOverall === '0 DPD' ? 'text-[#047857]' : 'text-rose-700'
          }`}>
            Overall Bureau Status
          </span>
        </div>
      </div>

      {/* ── 5. PORTFOLIO FINANCIAL EXPOSURE & LIABILITY SUMMARY CARDS (100% DYNAMIC) ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div>
            <h4 className="font-extrabold text-[13.5px] text-slate-900 tracking-tight flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-600" />
              <span>Portfolio Exposure &amp; Financial Liability Summary</span>
            </h4>
            <p className="text-[11px] text-slate-500">
              Aggregated credit limits, active outstanding balances, and delinquency exposure from {currentBureauName}.
            </p>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 self-start sm:self-auto">
            {totalAccounts} Accounts Analyzed
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Card 1: Total Sanctioned / High Credit */}
          <div className="p-3.5 bg-slate-50/70 border border-slate-200/80 rounded-xl space-y-1">
            <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
              TOTAL SANCTIONED EXPOSURE
            </span>
            <div className="text-base font-black text-slate-900 font-mono">
              ₹{totalSanctionedAmt.toLocaleString('en-IN')}
            </div>
            <p className="text-[10px] text-slate-500">
              Cumulative credit limit &amp; loans approved
            </p>
          </div>

          {/* Card 2: Current Outstanding Balance */}
          <div className="p-3.5 bg-slate-50/70 border border-slate-200/80 rounded-xl space-y-1">
            <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
              TOTAL OUTSTANDING BALANCE
            </span>
            <div className="text-base font-black text-indigo-700 font-mono">
              ₹{totalBalanceAmt.toLocaleString('en-IN')}
            </div>
            <p className="text-[10px] text-slate-500">
              {securedBalanceAmt > 0 || unsecuredBalanceAmt > 0
                ? `Secured: ₹${securedBalanceAmt.toLocaleString('en-IN')} | Unsec: ₹${unsecuredBalanceAmt.toLocaleString('en-IN')}`
                : `Across ${activeAccounts} running facilities`}
            </p>
          </div>

          {/* Card 3: Total Overdue Balance */}
          <div className="p-3.5 bg-rose-50/60 border border-rose-200/80 rounded-xl space-y-1 relative group">
            <div className="flex items-center justify-between">
              <span className="text-[9.5px] font-extrabold text-rose-800 uppercase tracking-wider block">
                TOTAL OVERDUE AMOUNT
              </span>
              {onEditField && (
                <button
                  type="button"
                  onClick={() => onEditField('overdue_amount', 'Total Overdue Amount', totalOverdueAmt, 'number')}
                  className="text-rose-400 hover:text-rose-700 hover:bg-rose-100 p-0.5 rounded cursor-pointer transition-colors"
                  title="Edit Overdue Amount in database"
                >
                  <Edit2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
            <div className="text-base font-black text-rose-700 font-mono">
              ₹{totalOverdueAmt.toLocaleString('en-IN')}
            </div>
            <p className="text-[10px] text-rose-600">
              {delinquentCount > 0
                ? `Across ${delinquentCount} delinquent record${delinquentCount > 1 ? 's' : ''}`
                : 'Zero overdue recorded across facilities'}
            </p>
          </div>

          {/* Card 4: Retail Enquiries & Account Mix */}
          <div className="p-3.5 bg-slate-50/70 border border-slate-200/80 rounded-xl space-y-1">
            <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
              RETAIL ENQUIRIES &amp; MIX
            </span>
            <div className="text-base font-black text-slate-900 font-mono">
              {inquiries.length} Enquiries
            </div>
            <p className="text-[10px] text-slate-500">
              {securedAccounts > 0 || unsecuredAccounts > 0
                ? `${securedAccounts} Secured / ${unsecuredAccounts} Unsecured Tradelines`
                : `${totalAccounts} Total Tradelines on File`}
            </p>
          </div>
        </div>
      </div>

      {/* ── 6. DEDICATED SECTION: LAST 06 MONTHS DPD TRACK (LENDERS, LOAN AMOUNT & MONTH-WISE) ── */}
      {/* 100% TELECALLER PORTAL DESIGN MATCH WITH COMPLETE 1080 MONTHLY ENTRIES & DELINQUENT TOGGLE */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/90 shadow-xs space-y-4">
        {/* Header with Title and Filter Buttons */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0 mt-0.5">
              <Calendar className="w-4 h-4 text-blue-600" />
            </div>
            <div>
              <h4 className="font-extrabold text-[13.5px] text-slate-800 tracking-tight">
                Last 06 Months DPD Track (Lenders, Loan Amount &amp; Month-wise)
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Itemised month-by-month repayment track for past 6 months across all institutional lenders.
              </p>
            </div>
          </div>

          {/* Filter Pills: All Records vs Delinquent Only */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              onClick={() => {
                setHistoryTab('all');
                setCurrentPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                historyTab === 'all'
                  ? 'border border-blue-600 text-blue-600 bg-blue-50/50 shadow-xs ring-1 ring-blue-600/30'
                  : 'border border-slate-200 text-slate-600 hover:border-slate-300'
              }`}
            >
              All Records ({dpdHistory.length})
            </button>
            <button
              onClick={() => {
                setHistoryTab('delinquent');
                setCurrentPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                historyTab === 'delinquent'
                  ? 'border border-rose-600 text-rose-700 bg-rose-50 shadow-xs ring-1 ring-rose-600/30'
                  : 'border border-slate-200 text-slate-600 hover:border-slate-300'
              }`}
            >
              Delinquent Only ({delinquentCount})
            </button>
          </div>
        </div>

        {/* Search Bar & Entry Count Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search 6M history by lender, month, or facility..."
              value={historySearchQuery}
              onChange={(e) => {
                setHistorySearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-slate-200 rounded-full focus:outline-hidden focus:ring-1 focus:ring-blue-400 text-slate-800 placeholder-slate-400 shadow-2xs"
            />
          </div>

          <div className="text-xs font-semibold text-slate-500">
            Showing {startEntry}-{endEntry} of {filteredHistory.length} monthly entries
          </div>
        </div>

        {/* Full Itemised Table */}
        <div className="overflow-x-auto border border-slate-200/90 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50/70 border-b border-slate-200 text-slate-500 font-extrabold text-[11px]">
              <tr>
                <th className="py-3 px-3 w-12 text-center">#</th>
                <th className="py-3 px-4 min-w-[240px]">LENDER / FINANCIAL INSTITUTION</th>
                <th className="py-3 px-3 min-w-[130px]">FACILITY TYPE</th>
                <th className="py-3 px-4 min-w-[110px]">LOAN AMOUNT</th>
                <th className="py-3 px-3 min-w-[110px]">MONTH / PERIOD</th>
                <th className="py-3 px-4 min-w-[150px]">DPD STATUS</th>
                <th className="py-3 px-3 min-w-[110px] text-center">TRACK STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {paginatedHistory.length > 0 ? (
                paginatedHistory.map((item, idx) => {
                  const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                  const isDelinq = isItemDelinquent(item);

                  return (
                    <tr
                      key={item.id || idx}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        isDelinq ? 'bg-rose-50/30' : ''
                      }`}
                    >
                      {/* # Number */}
                      <td className="py-3 px-3 text-center text-slate-400 font-mono text-xs">
                        {globalIdx}
                      </td>

                      {/* Lender & Account Number */}
                      <td className="py-3 px-4">
                        <div className="font-extrabold text-slate-800 text-xs tracking-tight">
                          {item.lender || 'Financial Institution'}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                          A/C: {item.account_number || '—'}
                        </div>
                      </td>

                      {/* Facility Type Capsule */}
                      <td className="py-3 px-3">
                        <span className="px-2.5 py-1 rounded-md text-[10.5px] font-semibold bg-slate-100 text-slate-600 border border-slate-200/60 inline-block">
                          {item.facility_type || 'Personal Loan'}
                        </span>
                      </td>

                      {/* Loan Amount */}
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 text-xs">
                        {item.loan_amount && item.loan_amount !== '—' && Number(item.loan_amount) > 0
                          ? `₹${Number(item.loan_amount).toLocaleString('en-IN')}`
                          : '—'}
                      </td>

                      {/* Month / Period */}
                      <td className="py-3 px-3">
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 font-medium">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>{item.month}</span>
                        </span>
                      </td>

                      {/* DPD Status */}
                      <td className="py-3 px-4">
                        {isDelinq ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-rose-600 font-bold">
                            <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            <span>{item.dpd}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 font-medium">
                            <span className="w-3.5 h-3.5 rounded-full border border-slate-300 text-slate-400 flex items-center justify-center text-[8px] font-bold">
                              ⊘
                            </span>
                            <span>{item.dpd || '0 DPD (On-time)'}</span>
                          </span>
                        )}
                      </td>

                      {/* Track Status Badge */}
                      <td className="py-3 px-3 text-center">
                        {isDelinq ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 inline-flex items-center gap-1 shadow-2xs">
                            <AlertCircle className="w-3 h-3 text-rose-600" />
                            <span>DELINQUENT</span>
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1 shadow-2xs">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>ON-TIME</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 text-xs">
                    No 6-month DPD repayment entries found matching current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        {filteredHistory.length > pageSize && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs text-slate-500">
            <div>
              Showing <span className="font-bold text-slate-800">{startEntry}</span> to{' '}
              <span className="font-bold text-slate-800">{endEntry}</span> of{' '}
              <span className="font-bold text-slate-800">{filteredHistory.length}</span> monthly entries
            </div>

            <div className="flex items-center gap-1">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(1)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-xs font-semibold"
                title="First page"
              >
                <ChevronsLeft className="w-3.5 h-3.5" />
              </button>
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-xs font-semibold"
                title="Previous page"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {getPageNumbers().map((pageNum) => (
                <button
                  key={pageNum}
                  onClick={() => setCurrentPage(pageNum)}
                  className={`w-7 h-7 rounded-lg text-xs font-bold transition-all ${
                    currentPage === pageNum
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {pageNum}
                </button>
              ))}

              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-xs font-semibold"
                title="Next page"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(totalPages)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-xs font-semibold"
                title="Last page"
              >
                <ChevronsRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── 7. BUREAU TRADELINES & FACILITIES EXPLORER (ACTIVE, CLOSED, ALL & INQUIRIES) ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h4 className="font-extrabold text-[13.5px] text-slate-900 tracking-tight flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              <span>Credit Facility Portfolio &amp; Tradelines ({currentBureauName})</span>
            </h4>
            <p className="text-[11px] text-slate-500">
              Itemised active running loans, closed/settled facilities, and institutional retail credit searches.
            </p>
          </div>

          {/* Sub-tab switchers (Telecaller Parity + Inquiries) */}
          <div className="flex flex-wrap items-center gap-1.5 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => { setActiveFacilityTab('active'); setTradelinePage(1); }}
              className={`px-3 py-1.5 text-[11px] font-bold rounded-xl border transition-all cursor-pointer ${
                activeFacilityTab === 'active'
                  ? 'border-rose-500 bg-rose-50 text-rose-700 shadow-2xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Active Loans ({activeLoans.length})
            </button>
            <button
              type="button"
              onClick={() => { setActiveFacilityTab('closed'); setTradelinePage(1); }}
              className={`px-3 py-1.5 text-[11px] font-bold rounded-xl border transition-all cursor-pointer ${
                activeFacilityTab === 'closed'
                  ? 'border-purple-500 bg-purple-50 text-purple-700 shadow-2xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Closed Accounts ({closedLoans.length})
            </button>
            <button
              type="button"
              onClick={() => { setActiveFacilityTab('all'); setTradelinePage(1); }}
              className={`px-3 py-1.5 text-[11px] font-bold rounded-xl border transition-all cursor-pointer ${
                activeFacilityTab === 'all'
                  ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-2xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              All Tradelines ({allTradelines.length})
            </button>
            <button
              type="button"
              onClick={() => { setActiveFacilityTab('inquiries'); setTradelinePage(1); }}
              className={`px-3 py-1.5 text-[11px] font-bold rounded-xl border transition-all cursor-pointer ${
                activeFacilityTab === 'inquiries'
                  ? 'border-indigo-500 bg-indigo-50 text-indigo-700 shadow-2xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Credit Enquiries ({inquiries.length})
            </button>
          </div>
        </div>

        {/* Search Bar + Facility Dropdown + Showing Count */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder={
                  activeFacilityTab === 'inquiries'
                    ? 'Search inquiries by lender name, purpose, amount...'
                    : 'Search by lender, loan type, status, A/C number, or DPD...'
                }
                value={tradelineSearchQuery}
                onChange={(e) => { setTradelineSearchQuery(e.target.value); setTradelinePage(1); }}
                className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-teal-500 text-slate-800 placeholder-slate-400"
              />
            </div>

            {activeFacilityTab !== 'inquiries' && availableFacilities.length > 0 && (
              <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-2xs shrink-0">
                <Filter className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                <span className="text-[10px] font-bold uppercase text-slate-400">Facility:</span>
                <select
                  value={selectedFacilityFilter}
                  onChange={(e) => { setSelectedFacilityFilter(e.target.value); setTradelinePage(1); }}
                  className="bg-transparent font-bold text-slate-800 outline-none text-xs cursor-pointer max-w-[190px] truncate"
                >
                  <option value="ALL">All Facilities ({allTradelines.length})</option>
                  {availableFacilities.map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name} ({f.count})
                    </option>
                  ))}
                </select>
                {selectedFacilityFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => { setSelectedFacilityFilter('ALL'); setTradelinePage(1); }}
                    className="ml-1 text-[10px] font-black text-rose-600 hover:text-rose-800 cursor-pointer"
                    title="Clear facility filter"
                  >
                    ✕
                  </button>
                )}
              </div>
            )}
          </div>

          {activeFacilityTab !== 'inquiries' && (
            <div className="text-xs font-semibold text-slate-500 shrink-0">
              {activeExplorerList.length > 0 ? (
                <>
                  Showing <span className="font-bold text-slate-800">{(safeTradelinePage - 1) * pageSize + 1}–{Math.min(safeTradelinePage * pageSize, activeExplorerList.length)}</span> of <span className="font-bold text-slate-800">{activeExplorerList.length}</span> facilities
                </>
              ) : (
                'Showing 0 facilities'
              )}
            </div>
          )}
        </div>

        {/* Quick Facility Filter Chips Bar */}
        {activeFacilityTab !== 'inquiries' && availableFacilities.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            <span className="text-[10px] font-bold text-slate-400 uppercase shrink-0 mr-1 flex items-center gap-1">
              <CreditCard className="w-3 h-3 text-slate-400" /> Quick Facility:
            </span>
            <button
              type="button"
              onClick={() => { setSelectedFacilityFilter('ALL'); setTradelinePage(1); }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all shrink-0 cursor-pointer ${
                selectedFacilityFilter === 'ALL'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              All ({allTradelines.length})
            </button>
            {availableFacilities.map((f) => (
              <button
                key={f.name}
                type="button"
                onClick={() => {
                  setSelectedFacilityFilter(f.name === selectedFacilityFilter ? 'ALL' : f.name);
                  setTradelinePage(1);
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1 ${
                  selectedFacilityFilter.toLowerCase() === f.name.toLowerCase()
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-teal-50 hover:text-teal-800'
                }`}
              >
                <span>{f.name}</span>
                <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-black ${
                  selectedFacilityFilter.toLowerCase() === f.name.toLowerCase() ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}>
                  {f.count}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Tradelines / Inquiries Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          {activeFacilityTab !== 'inquiries' ? (
            <table className="w-full text-left text-xs border-collapse min-w-[760px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-extrabold text-[10.5px] uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3 w-10">#</th>
                  <th className="py-2.5 px-3">Lender / Financial Institution</th>
                  <th className="py-2.5 px-3">Facility Type</th>
                  <th className="py-2.5 px-3 text-right">Sanctioned / Bal</th>
                  <th className="py-2.5 px-3 text-right text-rose-700">Overdue Amt</th>
                  <th className="py-2.5 px-3 text-center">Reported / Date</th>
                  <th className="py-2.5 px-3 text-center">Repayment / DPD</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {paginatedTradelines.length > 0 ? (
                  paginatedTradelines.map((tl, idx) => {
                    const rowNum = (safeTradelinePage - 1) * pageSize + idx + 1;
                    const isClosedRow = Boolean(tl._isClosed || String(tl.status || '').toLowerCase().includes('closed'));
                    const isOverdueRow = Number(tl.overdueAmount || 0) > 0;
                    const sancVal = Number(tl.sanctioned || tl.sanctionedAmount || 0);
                    const balVal = Number(tl.balance || tl.balanceAmount || 0);
                    return (
                      <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">{rowNum}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-extrabold text-slate-800">{tl.lender || tl.bank || 'Lending Institution'}</div>
                          {tl.accountNumber && tl.accountNumber !== '—' && (
                            <div className="text-[10px] text-slate-400 font-mono">A/C: {tl.accountNumber}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200/70 text-[10.5px] font-semibold">
                            {tl.facilityType || tl.type || 'Personal Loan'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          <div className="font-bold text-slate-900">
                            {sancVal > 0 ? `₹${sancVal.toLocaleString('en-IN')}` : '—'}
                          </div>
                          {balVal > 0 && (
                            <div className="text-[10px] text-slate-400">Bal: ₹{balVal.toLocaleString('en-IN')}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {isOverdueRow ? (
                            <span className="text-rose-700 font-bold">₹{Number(tl.overdueAmount).toLocaleString('en-IN')}</span>
                          ) : (
                            <span className="text-slate-400">₹0</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-500 font-mono text-[11px]">
                          {isClosedRow
                            ? (tl.closedDate && tl.closedDate !== '—' ? tl.closedDate : (tl.disbursedDate || tl.date || '—'))
                            : (tl.disbursedDate || tl.date || '—')}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isOverdueRow
                                ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                : 'bg-rose-50/40 text-rose-700 border border-rose-100'
                            }`}
                          >
                            {tl.dpd || (isOverdueRow ? 'Overdue' : 'Standard / 0 DPD')}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {isClosedRow ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              CLOSED
                            </span>
                          ) : isOverdueRow ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                              OVERDUE
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              ✓ ACTIVE
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan="8" className="py-6 text-center text-slate-400 text-xs">
                      No tradeline facilities matching current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-extrabold sticky top-0 z-10">
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Inquiring Lender / Institution</th>
                  <th className="py-2.5 px-3">Loan Purpose</th>
                  <th className="py-2.5 px-3">Inquiry Date</th>
                  <th className="py-2.5 px-3">Amount</th>
                  <th className="py-2.5 px-3">Ownership</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredInquiries.length > 0 ? (
                  filteredInquiries.map((inq, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 text-slate-400 font-mono text-[11px]">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-extrabold text-slate-800">
                        {inq['LENDER-NAME'] || inq['MEMBER-NAME'] || inq.lender || 'Financial Institution'}
                      </td>
                      <td className="py-2.5 px-3 text-indigo-700 font-bold">
                        {inq['CREDIT-INQ-PURPS-TYPE'] || inq['PURPOSE'] || inq.purpose || 'Retail Loan'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">
                        {inq['INQUIRY-DT'] || inq['INQUIRY-DATE'] || inq.date || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                        {inq['AMOUNT'] && inq['AMOUNT'] !== '0'
                          ? `₹${inq['AMOUNT']}`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 text-[11px]">
                        {inq['OWNERSHIP-TYPE'] || 'PRIMARY'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="6" className="py-6 text-center text-slate-400 text-xs">
                      No institutional credit inquiries found matching query.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Tradelines Pagination Controls */}
        {activeFacilityTab !== 'inquiries' && activeExplorerList.length > pageSize && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs text-slate-500">
            <div>
              Page <span className="font-bold text-slate-800">{safeTradelinePage}</span> of{' '}
              <span className="font-bold text-slate-800">{tradelineTotalPages}</span> ({activeExplorerList.length} facilities)
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safeTradelinePage === 1}
                onClick={() => setTradelinePage(1)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-xs font-semibold cursor-pointer"
              >
                <ChevronsLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={safeTradelinePage === 1}
                onClick={() => setTradelinePage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-xs font-semibold cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={safeTradelinePage === tradelineTotalPages}
                onClick={() => setTradelinePage((p) => Math.min(tradelineTotalPages, p + 1))}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-xs font-semibold cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={safeTradelinePage === tradelineTotalPages}
                onClick={() => setTradelinePage(tradelineTotalPages)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed text-xs font-semibold cursor-pointer"
              >
                <ChevronsRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Raw JSON Inspection Modal */}
      {showJsonModal && parsedRawJson && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => setShowJsonModal(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-indigo-600" />
                <h4 className="font-extrabold text-xs sm:text-sm text-slate-900">
                  {currentBureauName} Raw JSON Payload
                </h4>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      navigator.clipboard.writeText(JSON.stringify(parsedRawJson, null, 2));
                    } catch (_) {}
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([JSON.stringify(parsedRawJson, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${activeBureau}_lead_${effectiveLead?.id || 'report'}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowJsonModal(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 overflow-auto bg-slate-950 text-emerald-300 font-mono text-[11px] leading-relaxed">
              <pre className="whitespace-pre-wrap break-words">{JSON.stringify(parsedRawJson, null, 2)}</pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
