import React, { useEffect, useRef, useState, useMemo } from "react";
import { 
  X, 
  Eye, 
  Download, 
  FileText, 
  Sparkles, 
  Calendar, 
  ShieldCheck, 
  CheckCircle2, 
  CreditCard, 
  Building2,
  Upload,
  AlertCircle,
  Plus,
  Trash2,
  FileUp,
  RefreshCw,
  UploadCloud,
  AlertTriangle,
  FileCheck,
  Check,
  TrendingUp,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Search,
  Lock,
  Zap,
  Info,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Edit3,
  Filter,
  Clock
} from "lucide-react";
import { API_BASE_URL, getFileUrl, apiFetch } from "../../utils/api";
import { InlineEditGrid, InlineEditTrigger, type InlineFieldConfig } from "../../components/ui/InlineEditGrid";
import { cleanDisplayValue, extractChangedFields, resolveEditableLeadId, saveLeadFields } from "../../utils/leadEdit";
import { isRejectedLeadLocked } from "../../utils/helpers";
import { toast } from "sonner";

// Format currency
function formatINR(val: string | number | undefined | null): string {
  if (val === undefined || val === null || val === '') return "0";
  const numStr = String(val).replace(/[^0-9.]/g, '');
  const num = Number(numStr);
  if (isNaN(num)) return String(val);
  return num.toLocaleString('en-IN');
}

export interface TradelineItem {
  id: number | string;
  lender: string;
  facilityType: string;
  sanctionedAmount: string | number;
  balanceAmount?: string | number;
  reportedDate: string;
  repaymentDpd: string;
  isOverdue: boolean;
  overdueAmount?: string | number;
  status: 'ACTIVE' | 'CLOSED' | 'SETTLED' | 'WRITTEN_OFF';
  accountNumber?: string;
}

export interface DpdHistoryItem {
  id?: number | string;
  lender: string;
  loan_amount: string | number;
  facility_type?: string;
  month: string;
  month_raw?: string;
  dpd: string;
  dpd_numeric?: number;
  status_code?: string;
  is_overdue?: boolean;
  account_number?: string;
}

export interface ParsedBureauDetails {
  bureauName: string;
  score: number | string;
  scoreCategory: string;
  riskAssessment: string;
  totalAccounts: number;
  activeAccounts: number;
  closedAccounts: number;
  overdueAccountsCount: number;
  totalOverdueAmount: number;
  delinquent24mCount: number;
  reportDate: string;
  telecallerStatus: string;
  keyFactors: string;
  delinquencySummary: string;
  tradelines: TradelineItem[];
  pdfUrl?: string | null;
  rawResponse?: any;
  dpd30Days: string;
  dpd60Days: string;
  dpd90Days: string;
  dpd120Days: string;
  dpdOverall: string;
  dpdHistory6m: DpdHistoryItem[];
  aiSummary?: string | null;
  aiScoreInterpretation?: string | null;
  aiRiskFlag?: string | null;
  aiKeyFactors?: string | null;
  aiDpdAnalysis?: string | null;
}

export const CIBIL_ACCOUNT_TYPE_MAP: Record<string, string> = {
  "00": "Other",
  "01": "Auto Loan (Personal)",
  "02": "Housing Loan",
  "03": "Property Loan",
  "04": "Loan Against Shares",
  "05": "Personal Loan",
  "06": "Consumer Loan",
  "07": "Gold Loan",
  "08": "Education Loan",
  "09": "Loan to Professional",
  "10": "Credit Card",
  "11": "Lease",
  "12": "Overdraft",
  "13": "Two-Wheeler Loan",
  "14": "Commercial Vehicle Loan",
  "15": "Commercial Equipment Loan",
  "16": "Used Car Loan",
  "17": "Construction Equipment Loan",
  "18": "Tractor Loan",
  "19": "Corporate Credit Card",
  "20": "Kisan Credit Card",
  "31": "Secured Credit Card",
  "32": "Used Commercial Vehicle Loan",
  "33": "Business Loan - General",
  "34": "Business Loan - Priority Sector",
  "35": "Business Loan - Agriculture",
  "36": "Business Loan - Others",
  "41": "Microfinance - Business",
  "42": "Microfinance - Personal",
  "43": "Microfinance - Housing",
  "44": "Microfinance - Other",
  "45": "P2P Personal Loan",
  "46": "P2P Business Loan",
  "50": "Business Loan Against Property",
  "51": "Business Loan Against Property",
  "52": "Business Loan (Unsecured)",
  "53": "Mudra Loan",
  "54": "Business Loan (Secured)",
  "55": "Microfinance - JLG",
  "56": "Microfinance - SHG",
  "57": "Secured Personal Loan",
  "58": "Short Term Personal Loan",
  "61": "Kisan Credit Card",
  "69": "Consumer Loan",
  "99": "Other"
};

// Pure JSON extraction engine
export function extractBureauData(loan: any, bureauType: 'CRIF' | 'EXPERIAN' | 'TRANSUNION', liveCrif?: any, liveExperian?: any, liveTu?: any): ParsedBureauDetails {
  let score: number | string = 'N/A';
  let reportDate = 'Not Available';
  let tradelines: TradelineItem[] = [];
  let pdfUrl: string | null = null;
  let rawApi: any = null;
  let isFetched = false;
  let explicitTotal = 0;
  let explicitActive = 0;
  let explicitClosed = 0;
  let explicitOverdue = 0;
  let explicitOverdueAmt = 0;

  const parseValidScore = (...candidates: any[]): number | null => {
    for (const c of candidates) {
      if (c === null || c === undefined || c === '' || c === 'N/A' || c === '—' || c === '-' || String(c).toLowerCase() === 'found') continue;
      const rawStr = String(c).trim();
      if (/^-\d+$/.test(rawStr)) continue;
      const num = typeof c === 'number' ? c : parseInt(rawStr.replace(/[^\d]/g, ''), 10);
      if (!isNaN(num) && ((num >= 300 && num <= 900) || num === 11 || num === 18)) {
        return num;
      }
    }
    return null;
  };

  const bureauTitle = bureauType === 'CRIF' ? 'CRIF High Mark' : bureauType === 'EXPERIAN' ? 'Experian' : 'TransUnion (CIBIL)';

  let b2cDpdHistory: DpdHistoryItem[] = [];
  let b2cDpd30Count = 0;
  let b2cDpd60Count = 0;
  let b2cDpd90Count = 0;
  let b2cDpd120Count = 0;

  if (bureauType === 'CRIF') {
    const parseIfJsonString = (val: any) => {
      if (typeof val === 'string') {
        try { return JSON.parse(val); } catch { return val; }
      }
      return val;
    };

    rawApi = liveCrif?.rawResponse || loan?.crif_api_response || loan?.crif_data || null;
    rawApi = parseIfJsonString(rawApi);
    if (rawApi && typeof rawApi === 'object' && (Array.isArray(rawApi?.steps) || Array.isArray(rawApi?.data?.steps) || rawApi?.GetCustomerAssetsResponse || rawApi?.TrueLinkCreditReport || rawApi?.INProfileResponse)) {
      rawApi = null;
    }

    const crifCustomerDoc = Array.isArray(loan?.customer_documents)
      ? loan.customer_documents.find((d: any) => {
          const type = String(d.docType || d.type || '').toLowerCase();
          const name = String(d.fileName || d.name || '').toLowerCase();
          return type.includes('crif') || name.includes('crif_report');
        })
      : null;

    const responseLayer = parseIfJsonString(rawApi?.response);
    const dataLayer = parseIfJsonString(responseLayer?.data || rawApi?.data);
    const resultJson = parseIfJsonString(
      dataLayer?.result_json ||
      responseLayer?.result_json ||
      rawApi?.result_json ||
      dataLayer ||
      responseLayer ||
      rawApi
    );
    const parsedDataLayer = parseIfJsonString(resultJson?.parsed_data);
    const crifResultObj = parseIfJsonString(dataLayer?.result || rawApi?.result || responseLayer?.data?.result);
    const hasCrifResultObj = Boolean(crifResultObj && (crifResultObj['RESPONSES'] || crifResultObj['SCORES'] || crifResultObj['HEADER'] || crifResultObj['ACCOUNTS-SUMMARY']));
    const b2c =
      parsedDataLayer?.['B2C-REPORT'] ||
      resultJson?.['B2C-REPORT'] ||
      dataLayer?.['B2C-REPORT'] ||
      responseLayer?.['B2C-REPORT'] ||
      rawApi?.['B2C-REPORT'];
    const creditReport =
      resultJson?.credit_report ||
      dataLayer?.credit_report ||
      responseLayer?.credit_report ||
      rawApi?.credit_report;

    const isCrifErrorPayload = Boolean(
      rawApi && (
        rawApi.status === false ||
        Number(rawApi.result_code) === 102 ||
        responseLayer?.status?.type === 'failed' ||
        rawApi?.status?.type === 'failed'
      ) && !b2c && !hasCrifResultObj && !creditReport
    );

    if (
      b2c ||
      hasCrifResultObj ||
      creditReport ||
      (!isCrifErrorPayload && (
        rawApi?.status?.code === 200 ||
        rawApi?.status?.type === 'success' ||
        responseLayer?.status?.code === 200 ||
        responseLayer?.status?.type === 'success' ||
        rawApi?.status === true ||
        dataLayer?.credit_score ||
        rawApi?.data?.credit_score ||
        loan?.crif_api_response ||
        (loan?.crif_data && !isCrifErrorPayload)
      )) ||
      (loan?.crif_score && Number(loan.crif_score) > 0) ||
      (!isCrifErrorPayload && (loan?.crif_pdf_url || crifCustomerDoc)) ||
      liveCrif
    ) {
      isFetched = true;
    }

    if (!isFetched) {
      return {
        bureauName: bureauTitle,
        score: 'N/A',
        scoreCategory: 'Not Available',
        riskAssessment: 'Not Available',
        totalAccounts: 0,
        activeAccounts: 0,
        closedAccounts: 0,
        overdueAccountsCount: 0,
        totalOverdueAmount: 0,
        delinquent24mCount: 0,
        reportDate: 'Not Available',
        telecallerStatus: 'Not Fetched',
        keyFactors: `${bureauTitle} report has not been generated for this applicant yet. Click "Fetch CRIF" to query.`,
        delinquencySummary: `No credit bureau records available. Query ${bureauTitle} to analyze live repayment history.`,
        tradelines: [],
        pdfUrl: null,
        rawResponse: null,
        dpd30Days: '0',
        dpd60Days: '0',
        dpd90Days: '0',
        dpd120Days: '0',
        dpdOverall: 'Not Available',
        dpdHistory6m: []
      };
    }

    if (b2c || hasCrifResultObj) {
      const reportData = b2c ? (b2c['REPORT-DATA'] || {}) : {};
      const stdData = b2c ? (reportData['STANDARD-DATA'] || {}) : {};
      const header = b2c ? (b2c['HEADER-SEGMENT'] || {}) : (crifResultObj?.['HEADER'] || {});
      const primarySum = (b2c ? reportData['ACCOUNTS-SUMMARY']?.['PRIMARY-ACCOUNTS-SUMMARY'] : crifResultObj?.['ACCOUNTS-SUMMARY']?.['PRIMARY-ACCOUNTS-SUMMARY']) || {};

      reportDate = liveCrif?.reportDate || loan?.crif_report_date || header['DATE-OF-ISSUE'] || header['DATE-OF-REQUEST'] || header['REPORT-DATE'] || new Date().toLocaleDateString('en-IN');
      
      const leadId = loan?.id || loan?.lead_id || loan?.lead_number || loan?.user_id;
      const storedCrifPath = crifCustomerDoc?.filePath || crifCustomerDoc?.file_path || crifCustomerDoc?.url || crifCustomerDoc?.path || liveCrif?.pdfUrl || loan?.crif_pdf_url || crifResultObj?.credit_report_link || dataLayer?.report_url || dataLayer?.pdf_url || rawApi?.data?.report_url || rawApi?.report_url || rawApi?.pdf_url;

      if (storedCrifPath && (storedCrifPath.includes('/customer_documents/') || storedCrifPath.endsWith('.pdf'))) {
        pdfUrl = getFileUrl(storedCrifPath);
      } else if (storedCrifPath && storedCrifPath.startsWith('http')) {
        pdfUrl = storedCrifPath;
      } else if (leadId && isFetched) {
        pdfUrl = `${API_BASE_URL}/telecaller/lead/${leadId}/crif-pdf`;
      } else {
        pdfUrl = null;
      }

      let scoreObj = stdData['SCORE'] || reportData['SCORE'] || b2c?.['SCORE'] || crifResultObj?.['SCORES']?.['SCORE'];
      if (Array.isArray(scoreObj) && scoreObj.length > 0) {
        scoreObj = scoreObj.find((s: any) =>
          String(s?.['NAME'] || s?.['SCORE-TYPE'] || '').toUpperCase().includes('PERFORM')
        ) || scoreObj[0];
      }
      const rawScoreVal = scoreObj?.['VALUE'] ?? scoreObj?.['SCORE-VALUE'] ?? scoreObj?.value;
      const scoreDescription = scoreObj?.['DESCRIPTION'] || scoreObj?.description || '';

      const detectedCrifScore = parseValidScore(
        liveCrif?.score,
        loan?.crif_score,
        rawScoreVal,
        dataLayer?.credit_score,
        dataLayer?.score,
        rawApi?.data?.credit_score,
        rawApi?.credit_score,
        rawApi?.score
      );

      if (detectedCrifScore !== null) {
        score = detectedCrifScore;
      } else if (scoreDescription && scoreDescription.length > 1) {
        score = scoreDescription;
      }

      explicitTotal = Number(primarySum['NUMBER-OF-ACCOUNTS'] ?? primarySum['PRIMARY-NUMBER-OF-ACCOUNTS'] ?? loan?.crif_total_accounts ?? 0);
      explicitActive = Number(primarySum['ACTIVE-ACCOUNTS'] ?? primarySum['PRIMARY-ACTIVE-NUMBER-OF-ACCOUNTS'] ?? loan?.crif_active_accounts ?? 0);
      explicitOverdue = Number(primarySum['OVERDUE-ACCOUNTS'] ?? primarySum['PRIMARY-OVERDUE-NUMBER-OF-ACCOUNTS'] ?? 0);
      explicitOverdueAmt = Number(String(primarySum['TOTAL-AMT-OVERDUE'] ?? primarySum['PRIMARY-TOTAL-AMT-OVERDUE'] ?? primarySum['PRIMARY-OVERDUE-AMOUNT'] ?? 0).replace(/[^\d.]/g, ''));

      let rawTrades = stdData['TRADELINES'] || reportData['TRADELINES'] || [];
      if ((!Array.isArray(rawTrades) || rawTrades.length === 0) && crifResultObj?.['RESPONSES']?.['RESPONSE']) {
        const respList = Array.isArray(crifResultObj['RESPONSES']['RESPONSE'])
          ? crifResultObj['RESPONSES']['RESPONSE']
          : [crifResultObj['RESPONSES']['RESPONSE']];
        rawTrades = respList.map((r: any) => r?.['LOAN-DETAILS'] || r).filter(Boolean);
      }
      if (rawTrades && !Array.isArray(rawTrades) && typeof rawTrades === 'object') {
        rawTrades = [rawTrades];
      }
      if (Array.isArray(rawTrades) && rawTrades.length > 0) {
        tradelines = rawTrades.map((acc: any, idx: number) => {
          const statusStr = String(acc['ACCOUNT-STATUS'] || acc.account_status || acc.status || '').toLowerCase();
          const isClosed = Boolean(acc['CLOSED-DT'] || acc['CLOSED-DATE'] || acc.closed_date) || statusStr.includes('closed') || statusStr.includes('settled') || statusStr.includes('written off');
          const overdue = Number(String(acc['OVERDUE-AMT'] || acc.overdue_amt || acc.overdue_amount || 0).replace(/[^\d.]/g, ''));
          const isOverdue = overdue > 0;
          const bal = acc['CURRENT-BAL'] ?? acc.current_bal ?? acc.current_balance ?? '0';
          const disbursed = acc['DISBURSED-AMT'] ?? acc.disbursed_amt ?? acc.disbursed_amount ?? acc['HIGH-CREDIT'] ?? bal;
          const lenderName = acc['CREDIT-GRANTOR'] || acc['CREDIT-GUARANTOR'] || acc['CREDIT-GRANTOR-GROUP'] || acc['SUBSCRIBER-NAME'] || acc.bank || 'Lender';
          const facilityType = acc['ACCT-TYPE'] || acc['ACCOUNT-TYPE'] || 'Personal Loan';
          const accountNumber = acc['ACCT-NUMBER'] || acc['ACCOUNT-NUMBER'] || 'N/A';

          let dpdStr = 'Standard / 0 DPD';
          if (isOverdue) {
            dpdStr = `Overdue: ₹${overdue.toLocaleString('en-IN')}`;
          }

          const pushDpdEntry = (rawDt: string, rawVal: string, mIdx: number) => {
            const parts = rawVal.split('/');
            const dpdCode = (parts[0] || '000').trim();
            const statusCode = (parts[1] || '').trim().toUpperCase();
            const numDpd = /^\d+$/.test(dpdCode) ? parseInt(dpdCode, 10) : 0;
            const isEntryDelinq =
              numDpd > 0 ||
              ['SUB', 'DBT', 'LSS', 'LOS', 'SMA', 'WRF', 'SET'].includes(statusCode) ||
              (dpdCode !== '000' && dpdCode !== '00' && dpdCode !== '0' && dpdCode !== 'XXX' && dpdCode !== '*' && dpdCode !== '');

            if (numDpd >= 120 || ['LSS', 'LOS', 'DBT'].includes(statusCode)) b2cDpd120Count++;
            else if (numDpd >= 90 || statusCode === 'SUB') b2cDpd90Count++;
            else if (numDpd >= 60) b2cDpd60Count++;
            else if (numDpd >= 30) b2cDpd30Count++;

            const formattedMonth = rawDt ? rawDt.replace(':', ' ') : (acc['REPORTED-DT'] || acc['DATE-REPORTED'] || 'Recent');
            b2cDpdHistory.push({
              id: b2cDpdHistory.length + 1,
              lender: lenderName,
              loan_amount: disbursed,
              facility_type: facilityType,
              month: formattedMonth,
              dpd: numDpd > 0
                ? `${numDpd} DPD${statusCode ? ` (${statusCode})` : ''}`
                : isEntryDelinq
                ? `${dpdCode}${statusCode ? `/${statusCode}` : ''} (Delinquent)`
                : isClosed
                ? 'Closed / Clean'
                : '0 DPD (On-time)',
              dpd_numeric: numDpd,
              status_code: rawVal,
              is_overdue: isEntryDelinq || (mIdx === 0 && isOverdue),
              account_number: accountNumber
            });
          };

          if (Array.isArray(acc['HISTORY'])) {
            const combHist = acc['HISTORY'].find((h: any) => h.NAME === 'COMBINED-PAYMENT-HISTORY' || h.name === 'COMBINED-PAYMENT-HISTORY');
            if (combHist && combHist.VALUES) {
              const dates = String(combHist.DATES || '').split('|').filter(Boolean);
              const vals = String(combHist.VALUES).split('|').filter(Boolean);

              if (!isOverdue) {
                const nonZero = vals.find((v: string) => {
                  const p = v.split('/')[0].trim();
                  return p !== '000' && p !== 'XXX' && p !== '00' && p !== '0' && p !== '*' && p !== '';
                });
                if (nonZero) {
                  dpdStr = `DPD: ${nonZero.split('/')[0].trim()}`;
                }
              }

              const limitMonths = Math.min(Math.max(dates.length, vals.length), 6);
              for (let mIdx = 0; mIdx < limitMonths; mIdx++) {
                pushDpdEntry((dates[mIdx] || '').trim(), (vals[mIdx] || '000').trim(), mIdx);
              }
            }
          } else if (typeof acc['COMBINED-PAYMENT-HISTORY'] === 'string' && acc['COMBINED-PAYMENT-HISTORY'].trim()) {
            const entries = String(acc['COMBINED-PAYMENT-HISTORY']).split('|').filter(Boolean);
            if (!isOverdue) {
              const nonZero = entries.find((e: string) => {
                const valPart = e.split(',')[1] || '';
                const p = valPart.split('/')[0].trim();
                return p !== '000' && p !== 'XXX' && p !== '00' && p !== '0' && p !== '*' && p !== '';
              });
              if (nonZero) {
                dpdStr = `DPD: ${(nonZero.split(',')[1] || '').split('/')[0].trim()}`;
              }
            }
            entries.slice(0, 6).forEach((entry: string, mIdx: number) => {
              const commaIdx = entry.indexOf(',');
              if (commaIdx > 0) {
                pushDpdEntry(entry.slice(0, commaIdx).trim(), entry.slice(commaIdx + 1).trim(), mIdx);
              }
            });
          }

          return {
            id: idx + 1,
            lender: lenderName,
            facilityType,
            sanctionedAmount: disbursed,
            balanceAmount: bal,
            reportedDate: acc['REPORTED-DT'] || acc['DATE-REPORTED'] || acc['DISBURSED-DT'] || acc['OPEN-DT'] || 'N/A',
            repaymentDpd: dpdStr,
            isOverdue,
            overdueAmount: overdue,
            status: isClosed ? 'CLOSED' : 'ACTIVE',
            accountNumber
          };
        });
      }
    } else {
      // Legacy CRIF response format
      const detectedLegacyCrifScore = parseValidScore(
        liveCrif?.score,
        loan?.crif_score,
        creditReport?.scores?.[0]?.score_value,
        rawApi?.data?.credit_score,
        rawApi?.credit_score
      );
      if (detectedLegacyCrifScore !== null) {
        score = detectedLegacyCrifScore;
      }

      reportDate = liveCrif?.reportDate || loan?.crif_report_date || creditReport?.employment_details?.date_reported || new Date().toLocaleDateString('en-IN');
      
      const leadId = loan?.id || loan?.lead_id || loan?.lead_number || loan?.user_id;
      const rawLegacyCrifPdf = crifCustomerDoc?.filePath || crifCustomerDoc?.file_path || crifCustomerDoc?.url || liveCrif?.pdfUrl || loan?.crif_pdf_url || rawApi?.data?.report_url || (creditReport?.printable_report?.content ? `data:application/pdf;base64,${creditReport.printable_report.content}` : null);
      if (rawLegacyCrifPdf && (rawLegacyCrifPdf.includes('/customer_documents/') || rawLegacyCrifPdf.endsWith('.pdf'))) {
        pdfUrl = getFileUrl(rawLegacyCrifPdf);
      } else if (rawLegacyCrifPdf && rawLegacyCrifPdf.startsWith('http')) {
        pdfUrl = rawLegacyCrifPdf;
      } else if (leadId && isFetched) {
        pdfUrl = `${API_BASE_URL}/telecaller/lead/${leadId}/crif-pdf`;
      } else {
        pdfUrl = null;
      }

      const primarySummary = creditReport?.account_summary?.primary_accounts_summary || {};
      explicitTotal = Number(primarySummary.primary_number_of_accounts ?? loan?.crif_total_accounts ?? 0);
      explicitActive = Number(primarySummary.primary_active_number_of_accounts ?? loan?.crif_active_accounts ?? 0);
      explicitOverdue = Number(primarySummary.primary_overdue_number_of_accounts ?? 0);

      const rawResponses = creditReport?.response || creditReport?.responses?.[0]?.trade_line_details || creditReport?.trade_line_details;

      if (Array.isArray(rawResponses) && rawResponses.length > 0) {
        tradelines = rawResponses.map((acc: any, idx: number) => {
          const isClosed = Boolean(acc.closed_date) || String(acc.account_status || '').toLowerCase().includes('closed') || String(acc.account_status || '').toLowerCase().includes('settled');
          const overdue = Number(String(acc.overdue_amt || acc.overdue_amount || 0).replace(/[^\d.]/g, ''));
          const isOverdue = overdue > 0;
          const bal = acc.current_bal || acc.current_balance || acc.disbursed_amt || acc.disbursed_amount || '0';
          
          return {
            id: idx + 1,
            lender: acc.credit_guarantor || acc.credit_grantor_group || acc.subscriber_name || acc.bankName || 'Lender',
            facilityType: acc.acct_type || acc.account_type || acc.accountType || 'Personal Loan',
            sanctionedAmount: bal,
            balanceAmount: bal,
            reportedDate: acc.date_reported || acc.disbursed_dt || acc.open_date || 'N/A',
            repaymentDpd: isOverdue ? `Overdue: ₹${overdue.toLocaleString('en-IN')}` : (acc.combined_payment_history || 'Standard / 0 DPD'),
            isOverdue,
            overdueAmount: overdue,
            status: isClosed ? 'CLOSED' : 'ACTIVE',
            accountNumber: acc.acct_number || acc.accountNumber || 'N/A'
          };
        });
      }
    }
  } else if (bureauType === 'EXPERIAN') {
    rawApi = liveExperian?.rawResponse || loan?.experian_api_response || loan?.experian_data || null;
    if (typeof rawApi === 'string') {
      try { rawApi = JSON.parse(rawApi); } catch (e) {}
    }

    const expCustomerDoc = Array.isArray(loan?.customer_documents)
      ? loan.customer_documents.find((d: any) => {
          const type = String(d.docType || d.type || '').toLowerCase();
          const name = String(d.fileName || d.name || '').toLowerCase();
          return type.includes('experian') || name.includes('experian_report');
        })
      : null;

    const profileResp = rawApi?.data?.result_json?.INProfileResponse || rawApi?.result_json?.INProfileResponse || rawApi?.INProfileResponse;
    const detectedExpScore = parseValidScore(
      liveExperian?.score,
      loan?.experian_score,
      profileResp?.SCORE?.BureauScore,
      rawApi?.data?.score,
      rawApi?.score
    );

    if (profileResp || detectedExpScore !== null || rawApi?.status === 'success' || rawApi?.status === 1 || (loan?.experian_score && Number(loan.experian_score) > 0) || loan?.experian_api_response || loan?.experian_data || loan?.experian_pdf_url || expCustomerDoc || liveExperian) {
      isFetched = true;
    }

    if (!isFetched) {
      return {
        bureauName: bureauTitle,
        score: 'N/A',
        scoreCategory: 'Not Available',
        riskAssessment: 'Not Available',
        totalAccounts: 0,
        activeAccounts: 0,
        closedAccounts: 0,
        overdueAccountsCount: 0,
        totalOverdueAmount: 0,
        delinquent24mCount: 0,
        reportDate: 'Not Available',
        telecallerStatus: 'Not Fetched',
        keyFactors: `${bureauTitle} report has not been generated for this applicant yet. Click "Fetch Experian" to query.`,
        delinquencySummary: `No credit bureau records available. Query ${bureauTitle} to analyze live repayment history.`,
        tradelines: [],
        pdfUrl: null,
        rawResponse: null,
        dpd30Days: '0',
        dpd60Days: '0',
        dpd90Days: '0',
        dpd120Days: '0',
        dpdOverall: 'Not Available',
        dpdHistory6m: []
      };
    }

    if (detectedExpScore !== null) {
      score = detectedExpScore;
    }

    reportDate = liveExperian?.reportDate || loan?.experian_report_date || (profileResp?.Header?.ReportDate ? `${profileResp.Header.ReportDate.substring(0, 4)}-${profileResp.Header.ReportDate.substring(4, 6)}-${profileResp.Header.ReportDate.substring(6, 8)}` : new Date().toLocaleDateString('en-IN'));
    
    const leadId = loan?.id || loan?.lead_id || loan?.lead_number || loan?.user_id;
    // Strict priority: EXACT direct vendor link from response / DB without local generator overwrite
    const vendorExpUrl =
      liveExperian?.experian_pdf_url ||
      liveExperian?.pdfUrl ||
      liveExperian?.reportUrl ||
      rawApi?.data?.pdf_url ||
      rawApi?.data?.report_url ||
      rawApi?.data?.url ||
      rawApi?.data?.experian_pdf_url ||
      rawApi?.pdf_url ||
      rawApi?.report_url ||
      rawApi?.url ||
      loan?.experian_pdf_url ||
      expCustomerDoc?.filePath ||
      expCustomerDoc?.file_path ||
      expCustomerDoc?.url ||
      expCustomerDoc?.path ||
      null;

    if (vendorExpUrl) {
      pdfUrl = (vendorExpUrl.includes('/customer_documents/') || vendorExpUrl.endsWith('.pdf'))
        ? getFileUrl(vendorExpUrl)
        : (vendorExpUrl.startsWith('http') ? vendorExpUrl : `${API_BASE_URL}${vendorExpUrl.startsWith('/') ? '' : '/'}${vendorExpUrl}`);
    } else if (leadId && isFetched) {
      pdfUrl = `${API_BASE_URL}/telecaller/lead/${leadId}/experian-pdf`;
    } else {
      pdfUrl = null;
    }

    const summaryData = profileResp?.CAIS_Account?.CAIS_Summary;
    explicitTotal = Number(summaryData?.Credit_Account?.CreditAccountTotal ?? loan?.experian_total_accounts ?? 0);
    explicitActive = Number(summaryData?.Credit_Account?.CreditAccountActive ?? loan?.experian_active_accounts ?? 0);

    let rawAccounts = profileResp?.CAIS_Account?.CAIS_Account_DETAILS || rawApi?.data?.accounts || [];
    if (rawAccounts && !Array.isArray(rawAccounts) && typeof rawAccounts === 'object') {
      rawAccounts = [rawAccounts];
    }

    if (Array.isArray(rawAccounts) && rawAccounts.length > 0) {
      tradelines = rawAccounts.map((acc: any, idx: number) => {
        const isClosed = Boolean(acc.Date_Closed) || acc.Account_Status === 'Closed' || acc.Account_Status === '13' || String(acc.status || '').toLowerCase().includes('closed');
        const bal = acc.Current_Balance ?? acc.Highest_Credit_or_Original_Loan_Amount ?? acc.balance ?? '0';
        const overdue = Number(String(acc.Amount_Past_Due || acc.overdueAmount || 0).replace(/[^\d.]/g, ''));
        const isOverdue = overdue > 0;

        return {
          id: idx + 1,
          lender: acc.Subscriber_Name || acc.Subscriber || acc.bank || 'Lender',
          facilityType: acc.Account_Type_Description || (acc.Account_Type === '03' ? 'Auto Loan (Personal)' : acc.Account_Type === '10' ? 'Credit Card' : acc.type || 'Personal Loan'),
          sanctionedAmount: bal,
          balanceAmount: bal,
          reportedDate: acc.Date_Reported || acc.Open_Date || acc.date || 'N/A',
          repaymentDpd: isOverdue ? `Overdue: ₹${overdue.toLocaleString('en-IN')}` : 'Standard / 0 DPD',
          isOverdue,
          overdueAmount: overdue,
          status: isClosed ? 'CLOSED' : 'ACTIVE',
          accountNumber: acc.Account_Number || acc.accountNumber || 'N/A'
        };
      });
    }
  } else {
    // TRANSUNION / CIBIL
    const parseJsonCandidate = (val: any) => {
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (!trimmed || trimmed === 'null' || trimmed === '{}') return null;
        try { return JSON.parse(trimmed); } catch { return null; }
      }
      return (val && typeof val === 'object') ? val : null;
    };

    const isValidTuPayload = (obj: any): boolean => {
      if (!obj || typeof obj !== 'object') return false;
      const v6Res = obj.data?.result || obj.data?.result_json || obj.result || obj.result_json || {};
      const v6Inner = v6Res?.data || {};
      const hasSteps = Array.isArray(obj.steps) || Array.isArray(obj.data?.steps) || Array.isArray(v6Res?.steps) || Array.isArray(v6Inner?.steps);
      const hasAssets = Boolean(
        obj.GetCustomerAssetsResponse ||
        obj.TrueLinkCreditReport ||
        obj.data?.GetCustomerAssetsResponse ||
        obj.data?.TrueLinkCreditReport ||
        v6Res?.GetCustomerAssetsResponse ||
        v6Res?.TrueLinkCreditReport ||
        v6Inner?.GetCustomerAssetsResponse ||
        v6Inner?.TrueLinkCreditReport
      );
      const hasSummary = Boolean(obj.report_summary || obj.data?.report_summary || v6Res?.report_summary || v6Inner?.report_summary);
      if (hasSteps || hasAssets || hasSummary) return true;

      if (
        obj['B2C-REPORT'] ||
        obj.result_json ||
        obj.INProfileResponse ||
        obj.bureau_metrics ||
        obj.dpd_analysis ||
        obj?.data?.result?.RESPONSES ||
        obj?.result?.RESPONSES ||
        obj?.crif_score !== undefined ||
        String(obj?.bureau || '').toUpperCase().includes('CRIF')
      ) {
        return false;
      }

      const isErr =
        obj.status === false ||
        obj.status === 'false' ||
        obj.status === 'error' ||
        obj.status === 'failed' ||
        obj.success === false ||
        Number(obj.result_code) === 102;
      if (isErr) return false;

      return Boolean(
        obj.cibil_score !== undefined ||
        obj.cibilScore !== undefined ||
        obj.data?.cibil_score !== undefined ||
        obj.data?.cibilScore !== undefined
      );
    };

    const tuCandidates = [
      liveTu?.rawResponse,
      loan?.crd_api_response,
      loan?.api_response,
      loan?.report_data
    ];
    for (const cand of tuCandidates) {
      const parsed = parseJsonCandidate(cand);
      if (isValidTuPayload(parsed)) {
        rawApi = parsed;
        break;
      }
    }

    const cibilCustomerDoc = Array.isArray(loan?.customer_documents)
      ? loan.customer_documents.find((d: any) => {
          const type = String(d.docType || d.type || '').toLowerCase();
          const name = String(d.fileName || d.name || '').toLowerCase();
          return (type.includes('cibil') || name.includes('cibil_report') || name.includes('transunion')) && !type.includes('crif') && !name.includes('crif');
        })
      : null;

    const v6ResultObj = rawApi?.data?.result || rawApi?.data?.result_json || rawApi?.result || rawApi?.result_json || {};
    const v6InnerData = v6ResultObj?.data || {};
    const reportSummary = rawApi?.data?.report_summary || rawApi?.report_summary || v6ResultObj?.report_summary || v6InnerData?.report_summary;
    const steps = rawApi?.data?.steps || rawApi?.steps || v6ResultObj?.steps || v6InnerData?.steps || [];
    const step3 = Array.isArray(steps)
      ? steps.find((s: any) => s.step === 3 || s.name === 'GetCustomerAssets' || s.response?.GetCustomerAssetsResponse)
      : null;
    const stepAssets =
      step3?.response?.GetCustomerAssetsResponse?.GetCustomerAssetsSuccess ||
      rawApi?.GetCustomerAssetsResponse?.GetCustomerAssetsSuccess ||
      rawApi?.data?.GetCustomerAssetsResponse?.GetCustomerAssetsSuccess ||
      v6ResultObj?.GetCustomerAssetsResponse?.GetCustomerAssetsSuccess ||
      v6InnerData?.GetCustomerAssetsResponse?.GetCustomerAssetsSuccess;
    const trueLink =
      stepAssets?.Asset?.TrueLinkCreditReport ||
      rawApi?.TrueLinkCreditReport ||
      rawApi?.data?.TrueLinkCreditReport ||
      v6ResultObj?.TrueLinkCreditReport ||
      v6InnerData?.TrueLinkCreditReport;
    const borrowerScoreList = Array.isArray(trueLink?.Borrower?.CreditScore)
      ? trueLink.Borrower.CreditScore
      : (trueLink?.Borrower?.CreditScore ? [trueLink.Borrower.CreditScore] : []);
    const tlrScoreList = Array.isArray(trueLink?.CreditScore)
      ? trueLink.CreditScore
      : (trueLink?.CreditScore ? [trueLink.CreditScore] : []);
    const hasTuAiSummary = typeof loan?.ai_summary === 'string' && loan.ai_summary.toLowerCase().includes('cibil (transunion)');
    const rawCibilPdfLower = String(loan?.cibil_pdf_url || '').toLowerCase();
    const hasOwnTuPdf = Boolean(cibilCustomerDoc || (rawCibilPdfLower && !rawCibilPdfLower.includes('crif') && !rawCibilPdfLower.includes('experian')));
    const isLikelyCrifPollutedScore = Boolean(
      !liveTu &&
      !rawApi &&
      !hasOwnTuPdf &&
      loan?.crif_score !== null &&
      loan?.crif_score !== undefined &&
      loan?.cibil_score !== null &&
      loan?.cibil_score !== undefined &&
      Number(loan.cibil_score) === Number(loan.crif_score)
    );
    const safeLoanCibilScore = isLikelyCrifPollutedScore ? null : loan?.cibil_score;

    const detectedTuScore = parseValidScore(
      liveTu?.cibilScore,
      liveTu?.score,
      liveTu?.cibil_score,
      trueLink?.CreditScore?.riskScore,
      trueLink?.Borrower?.CreditScore?.riskScore,
      ...tlrScoreList.map((s: any) => s?.riskScore),
      ...borrowerScoreList.map((s: any) => s?.riskScore),
      reportSummary?.credit_score,
      reportSummary?.score,
      rawApi?.data?.cibil_score,
      rawApi?.cibil_score,
      safeLoanCibilScore,
      hasTuAiSummary ? loan?.ai_cibil_score : null
    );

    if (Boolean(liveTu) || Boolean(rawApi) || detectedTuScore !== null || hasOwnTuPdf) {
      isFetched = true;
    }

    if (!isFetched) {
      return {
        bureauName: bureauTitle,
        score: 'N/A',
        scoreCategory: 'Not Available',
        riskAssessment: 'Not Available',
        totalAccounts: 0,
        activeAccounts: 0,
        closedAccounts: 0,
        overdueAccountsCount: 0,
        totalOverdueAmount: 0,
        delinquent24mCount: 0,
        reportDate: 'Not Available',
        telecallerStatus: 'Not Fetched',
        keyFactors: `${bureauTitle} report has not been generated for this applicant yet. Click "Fetch TransUnion CIBIL" to query.`,
        delinquencySummary: `No credit bureau records available. Query ${bureauTitle} to analyze live repayment history.`,
        tradelines: [],
        pdfUrl: null,
        rawResponse: null,
        dpd30Days: '0',
        dpd60Days: '0',
        dpd90Days: '0',
        dpd120Days: '0',
        dpdOverall: 'Not Available',
        dpdHistory6m: []
      };
    }

    if (detectedTuScore !== null) {
      score = detectedTuScore;
    }

    reportDate = reportSummary?.report_date || (hasTuAiSummary ? loan?.ai_score_date : null) || new Date().toLocaleDateString('en-IN');
    
    const leadId = loan?.id || loan?.lead_id || loan?.lead_number || loan?.user_id;
    const rawReportUrlFallback = loan?.report_url && !String(loan.report_url).toLowerCase().includes('crif') && !String(loan.report_url).toLowerCase().includes('experian') ? loan.report_url : null;
    const rawCibilPdfUrlFallback = loan?.cibil_pdf_url && !String(loan.cibil_pdf_url).toLowerCase().includes('crif') && !String(loan.cibil_pdf_url).toLowerCase().includes('experian') ? loan.cibil_pdf_url : null;
    const storedDocPath = cibilCustomerDoc?.filePath || cibilCustomerDoc?.file_path || cibilCustomerDoc?.url || cibilCustomerDoc?.path || liveTu?.cibil_pdf_url || liveTu?.pdfUrl || rawCibilPdfUrlFallback || rawReportUrlFallback;

    if (storedDocPath && (storedDocPath.includes('/customer_documents/') || storedDocPath.endsWith('.pdf'))) {
      pdfUrl = getFileUrl(storedDocPath);
    } else if (storedDocPath && storedDocPath.startsWith('http')) {
      pdfUrl = storedDocPath;
    } else if (leadId && rawApi) {
      pdfUrl = `${API_BASE_URL}/telecaller/lead/${leadId}/transunion-pdf`;
    } else {
      pdfUrl = null;
    }

    explicitTotal = Number(reportSummary?.total_accounts ?? liveTu?.totalAccounts ?? (hasTuAiSummary ? loan?.total_accounts : 0) ?? 0);
    explicitActive = Number(reportSummary?.open_accounts ?? liveTu?.activeAccounts ?? (hasTuAiSummary ? loan?.active_accounts : 0) ?? 0);
    explicitClosed = Number(reportSummary?.closed_accounts ?? liveTu?.closedAccounts ?? (hasTuAiSummary ? loan?.closed_accounts : 0) ?? 0);
    explicitOverdueAmt = Number(reportSummary?.total_amount_overdue || 0);

    let partitions: any[] = trueLink?.TradeLinePartition || trueLink?.account || [];
    if (!Array.isArray(partitions) && partitions) {
      partitions = [partitions];
    }

    if (partitions.length > 0) {
      tradelines = partitions.map((p: any, idx: number) => {
        const t = p.Tradeline || p.Account || p;
        const gt = t.GrantedTrade || {};
        const typeCode = String(gt.AccountType?.symbol || p.accountTypeSymbol || t.accountType || '').padStart(2, '0');
        const facilityType = p.accountTypeDescription || CIBIL_ACCOUNT_TYPE_MAP[typeCode] || (typeCode && typeCode !== '00' ? `Loan (${typeCode})` : (t.accountType || 'Personal Loan'));
        const lender = t.creditorName || t.subscriberName || t.subscriberCode || t.AccountName || t.bank || 'Lender';
        
        const highBal = Number(t.highBalance || gt.CreditLimit || gt.actualPaymentAmount || t.sanctionedAmount || 0);
        const currBal = Number(t.currentBalance || 0);
        const overdue = Number(gt.amountPastDue || t.amountOverdue || t.pastDueAmount || 0);
        const sanctionAmount = highBal > 0 ? highBal : (currBal > 0 ? currBal : 0);
        
        const isClosed = Boolean(t.dateClosed) 
          || String(p.OpenClosed?.symbol || t.OpenClosed?.symbol || t.accountStatus || t.paymentStatus || '').toUpperCase().includes('C')
          || String(t.AccountCondition?.symbol || '').toUpperCase().includes('CLOSED')
          || (currBal <= 0 && Boolean(t.dateAccountStatus) && !overdue);

        let payHistory = gt.PayStatusHistory?.MonthlyPayStatus || [];
        if (payHistory && !Array.isArray(payHistory) && typeof payHistory === 'object') {
          payHistory = [payHistory];
        }

        let dpdStr = 'Standard / 0 DPD';
        if (overdue > 0) {
          dpdStr = `Overdue: ₹${overdue.toLocaleString('en-IN')}`;
        } else if (Array.isArray(payHistory) && payHistory.length > 0) {
          const maxVal = payHistory.reduce((max: number, h: any) => {
            const val = parseInt(String(h.status || '0').replace(/[^\d]/g, ''), 10);
            return (!isNaN(val) && val > max) ? val : max;
          }, 0);
          if (maxVal > 0) {
            dpdStr = `Max DPD: ${maxVal}`;
          }
        }

        const openDate = t.dateOpened ? String(t.dateOpened).split('T')[0].split('+')[0] : (t.openDate || t.dateReported || 'N/A');

        return {
          id: idx + 1,
          lender: lender,
          facilityType: facilityType,
          sanctionedAmount: sanctionAmount,
          balanceAmount: currBal,
          reportedDate: openDate,
          repaymentDpd: dpdStr,
          isOverdue: overdue > 0,
          overdueAmount: overdue,
          status: isClosed ? 'CLOSED' : 'ACTIVE',
          accountNumber: t.accountNumber || 'N/A'
        };
      });
    } else if (rawApi?.data?.ai_active_loans || rawApi?.ai_active_loans || (hasTuAiSummary && (loan?.ai_active_loans || loan?.ai_closed_loans))) {
      let activeArr: any[] = [];
      let closedArr: any[] = [];
      const rawAct = rawApi?.data?.ai_active_loans || rawApi?.ai_active_loans || (hasTuAiSummary ? loan?.ai_active_loans : null);
      const rawCls = rawApi?.data?.ai_closed_loans || rawApi?.ai_closed_loans || (hasTuAiSummary ? loan?.ai_closed_loans : null);
      try {
        activeArr = Array.isArray(rawAct) ? rawAct : JSON.parse(rawAct || '[]');
      } catch (e) {}
      try {
        closedArr = Array.isArray(rawCls) ? rawCls : JSON.parse(rawCls || '[]');
      } catch (e) {}

      if (activeArr.length > 0 || closedArr.length > 0) {
        const actList: TradelineItem[] = activeArr.map((item: any, idx: number) => {
          const overdue = Number(item.overdue_amount || item.overdueAmount || 0);
          return {
            id: idx + 1,
            lender: item.bank || item.lender || 'Lender',
            facilityType: item.type || item.facilityType || 'Personal Loan',
            sanctionedAmount: item.amount || item.sanctionedAmount || 0,
            balanceAmount: item.current_balance || item.balanceAmount || 0,
            reportedDate: item.date || item.reportedDate || 'N/A',
            repaymentDpd: item.dpd || (overdue > 0 ? `Overdue: ₹${overdue.toLocaleString('en-IN')}` : 'Standard / 0 DPD'),
            isOverdue: overdue > 0,
            overdueAmount: overdue,
            status: 'ACTIVE',
            accountNumber: item.account_number || item.accountNumber || 'N/A'
          };
        });
        const clsList: TradelineItem[] = closedArr.map((item: any, idx: number) => ({
          id: activeArr.length + idx + 1,
          lender: item.bank || item.lender || 'Lender',
          facilityType: item.type || item.facilityType || 'Personal Loan',
          sanctionedAmount: item.amount || item.sanctionedAmount || 0,
          balanceAmount: item.current_balance || 0,
          reportedDate: item.date || item.reportedDate || 'N/A',
          repaymentDpd: 'Closed / 0 DPD',
          isOverdue: false,
          overdueAmount: 0,
          status: 'CLOSED',
          accountNumber: item.account_number || item.accountNumber || 'N/A'
        }));
        tradelines = [...actList, ...clsList];
      }
    }
  }

  const activeAccounts = tradelines.length > 0 ? tradelines.filter(t => t.status === 'ACTIVE').length : explicitActive;
  const closedAccounts = tradelines.length > 0 ? tradelines.filter(t => t.status === 'CLOSED' || t.status === 'SETTLED' || t.status === 'WRITTEN_OFF').length : (explicitTotal > explicitActive ? explicitTotal - explicitActive : explicitClosed);
  const totalAccounts = tradelines.length > 0 ? tradelines.length : (explicitTotal || (activeAccounts + closedAccounts));
  const overdueAccounts = tradelines.filter(t => t.isOverdue);
  const overdueAccountsCount = overdueAccounts.length || explicitOverdue;
  const totalOverdueAmount = overdueAccounts.reduce((acc, t) => acc + Number(t.overdueAmount || 0), 0) || explicitOverdueAmt;

  // Extract / Compute DPD Buckets & 6-Month History
  let dpd30Days = '0';
  let dpd60Days = '0';
  let dpd90Days = '0';
  let dpd120Days = '0';
  let dpdOverall = '0 DPD (Clean Track)';
  let dpdHistory6m: DpdHistoryItem[] = [];

  const rawDpd30 = loan?.dpd_30_days ?? loan?.dpd30Days ?? rawApi?.data?.dpd_30_days ?? rawApi?.dpd_30_days ?? rawApi?.data?.dpd30Days;
  if (rawDpd30 !== undefined && rawDpd30 !== null) dpd30Days = String(rawDpd30);
  else if (b2cDpd30Count > 0) dpd30Days = String(b2cDpd30Count);

  const rawDpd60 = loan?.dpd_60_days ?? loan?.dpd60Days ?? rawApi?.data?.dpd_60_days ?? rawApi?.dpd_60_days ?? rawApi?.data?.dpd60Days;
  if (rawDpd60 !== undefined && rawDpd60 !== null) dpd60Days = String(rawDpd60);
  else if (b2cDpd60Count > 0) dpd60Days = String(b2cDpd60Count);

  const rawDpd90 = loan?.dpd_90_days ?? loan?.dpd90Days ?? rawApi?.data?.dpd_90_days ?? rawApi?.dpd_90_days ?? rawApi?.data?.dpd90Days;
  if (rawDpd90 !== undefined && rawDpd90 !== null) dpd90Days = String(rawDpd90);
  else if (b2cDpd90Count > 0) dpd90Days = String(b2cDpd90Count);

  const rawDpd120 = loan?.dpd_120_days ?? loan?.dpd120Days ?? rawApi?.data?.dpd_120_days ?? rawApi?.dpd_120_days ?? rawApi?.data?.dpd120Days;
  if (rawDpd120 !== undefined && rawDpd120 !== null) dpd120Days = String(rawDpd120);
  else if (b2cDpd120Count > 0) dpd120Days = String(b2cDpd120Count);

  const rawDpdOverall = loan?.dpd_overall ?? loan?.dpdOverall ?? rawApi?.data?.dpd_overall ?? rawApi?.dpd_overall ?? rawApi?.data?.dpdOverall;
  if (rawDpdOverall) {
    dpdOverall = String(rawDpdOverall);
  } else if (overdueAccountsCount > 0) {
    dpdOverall = `Overdue: ₹${totalOverdueAmount.toLocaleString('en-IN')}`;
  } else if (isFetched || Number(score) > 0) {
    dpdOverall = "0 DPD (Clean Track)";
  }

  // 6-Month DPD History
  let rawHist = loan?.dpd_history_6m ?? loan?.dpdHistory6m ?? rawApi?.data?.dpd_history_6m ?? rawApi?.dpd_history_6m ?? rawApi?.data?.dpdHistory6m;
  if (typeof rawHist === 'string') {
    try { rawHist = JSON.parse(rawHist); } catch (e) { rawHist = []; }
  }
  if (Array.isArray(rawHist) && rawHist.length > 0) {
    dpdHistory6m = rawHist.map((item: any, idx: number) => ({
      id: idx + 1,
      lender: item.lender || item.bank || 'Lender',
      loan_amount: item.loan_amount || item.amount || item.sanctionedAmount || '0',
      facility_type: item.facility_type || item.type || item.facilityType || 'Personal Loan',
      month: item.month || 'Recent Month',
      dpd: item.dpd || (item.is_overdue ? 'Overdue' : '0 DPD (On-time)'),
      status_code: item.status_code || '000',
      is_overdue: Boolean(item.is_overdue || (item.dpd && !item.dpd.includes('0 DPD') && !item.dpd.includes('Clean') && !item.dpd.includes('Standard'))),
      account_number: item.account_number || item.accountNumber || 'N/A'
    }));
  } else if (b2cDpdHistory.length > 0) {
    dpdHistory6m = b2cDpdHistory;
  } else if (tradelines.length > 0) {
    // Generate 6-month historical items from available tradelines
    const currentDate = new Date();
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    let histIdx = 1;
    tradelines.forEach((t) => {
      for (let m = 0; m < 6; m++) {
        const d = new Date(currentDate.getFullYear(), currentDate.getMonth() - m, 1);
        const mStr = `${monthNames[d.getMonth()]} ${d.getFullYear()}`;
        const isLatestOverdue = m === 0 && t.isOverdue;
        dpdHistory6m.push({
          id: histIdx++,
          lender: t.lender,
          loan_amount: t.sanctionedAmount,
          facility_type: t.facilityType,
          month: mStr,
          dpd: isLatestOverdue ? `Overdue: ₹${formatINR(t.overdueAmount)}` : (t.status === 'CLOSED' ? 'Closed / Clean' : '0 DPD (On-time)'),
          status_code: isLatestOverdue ? '030' : '000',
          is_overdue: isLatestOverdue,
          account_number: t.accountNumber || 'N/A'
        });
      }
    });
  }

  const scoreNum = typeof score === 'number' ? score : parseInt(String(score), 10);
  const hasValidScore = !isNaN(scoreNum) && scoreNum > 0;

  let scoreCategory = "Not Available";
  let riskAssessment = "Not Available";

  if (hasValidScore) {
    if (scoreNum === 11) {
      scoreCategory = "Not Scored (>50 Active Accounts)";
      riskAssessment = "High Velocity / >50 Active";
    } else if (scoreNum === 18) {
      scoreCategory = "Not Scored (No Updates in 36m)";
      riskAssessment = "Dormant / Inactive";
    } else if (scoreNum >= 750) {
      scoreCategory = "Excellent / Prime";
      riskAssessment = "Low Risk";
    } else if (scoreNum >= 700) {
      scoreCategory = "Good Standing";
      riskAssessment = "Moderate-Low Risk";
    } else if (scoreNum >= 650) {
      scoreCategory = "Average / Fair";
      riskAssessment = "Moderate Risk";
    } else {
      scoreCategory = "High Risk / Caution";
      riskAssessment = "High Risk";
    }
  } else if (isFetched) {
    scoreCategory = totalAccounts === 0 ? "No Hit / 0 Records" : "Insufficient History";
    riskAssessment = totalAccounts === 0 ? "Clean / No Track" : "No Active Score";
  }

  const aiSummary = loan?.ai_summary || rawApi?.ai_summary || rawApi?.data?.ai_summary || liveCrif?.aiSummary || liveExperian?.aiSummary || null;
  const aiKeyFactors = loan?.ai_key_factors || rawApi?.ai_key_factors || rawApi?.data?.ai_key_factors || null;
  const aiDpdAnalysis = loan?.ai_dpd_analysis || rawApi?.ai_dpd_analysis || rawApi?.data?.ai_dpd_analysis || null;
  const aiScoreInterpretation = loan?.ai_score_interpretation || rawApi?.ai_score_interpretation || rawApi?.data?.ai_score_interpretation || null;
  const aiRiskFlag = loan?.ai_risk_flag || rawApi?.ai_risk_flag || rawApi?.data?.ai_risk_flag || null;

  let keyFactors = aiKeyFactors || '';
  if (!keyFactors) {
    if (hasValidScore) {
      if (scoreNum === 11) {
        keyFactors = `${bureauTitle} indicates more than 50 active running loan facilities. Profile is heavily leveraged with high borrowing velocity.`;
      } else if (scoreNum === 18) {
        keyFactors = `${bureauTitle} indicates dormant credit track with no recent account updates or repayments recorded in past 36 months.`;
      } else if (scoreNum >= 750) {
        keyFactors = `Prime credit standing supported by consistent on-time repayment history, optimal credit utilization, and healthy credit mix.`;
      } else if (scoreNum >= 700) {
        keyFactors = `Healthy credit profile with verified on-time repayment records and controlled institutional debt obligations.`;
      } else if (scoreNum >= 650) {
        keyFactors = `Moderate credit score reflecting past minor repayment delays or elevated revolving credit utilization.`;
      } else {
        keyFactors = `Sub-prime score standing influenced by historical repayment delinquencies or overdue facility balances in bureau records.`;
      }
    } else if (isFetched) {
      keyFactors = totalAccounts === 0 
        ? `${bureauTitle} bureau query verified. Zero adverse records or defaults reported for this applicant.`
        : `${bureauTitle} report fetched with ${totalAccounts} total facilities (${activeAccounts} running).`;
    } else {
      keyFactors = `No credit factors recorded. Query ${bureauTitle} to fetch live risk assessment and underwriting parameters.`;
    }
  }

  let delinquencySummary = aiDpdAnalysis || '';
  if (!delinquencySummary) {
    if (hasValidScore || totalAccounts > 0) {
      delinquencySummary = `${bureauTitle} tradelines report ${totalAccounts} total facilities with ${activeAccounts} active running accounts. ${overdueAccountsCount} accounts currently overdue (₹${totalOverdueAmount.toLocaleString('en-IN')} total overdue). Overall portfolio track: ${dpdOverall}.`;
    } else if (isFetched) {
      delinquencySummary = `${bureauTitle} report verified. Zero overdue accounts and clean repayment standing.`;
    } else {
      delinquencySummary = `No delinquency records found. Query ${bureauTitle} bureau to analyze live repayment history.`;
    }
  }

  return {
    bureauName: bureauTitle,
    score: hasValidScore ? (scoreNum === 11 ? '11 (Not Scored)' : scoreNum === 18 ? '18 (Dormant)' : scoreNum) : (isFetched ? -1 : 'N/A'),
    scoreCategory,
    riskAssessment,
    totalAccounts,
    activeAccounts,
    closedAccounts,
    overdueAccountsCount,
    totalOverdueAmount,
    delinquent24mCount: overdueAccountsCount,
    reportDate,
    telecallerStatus: (hasValidScore || isFetched) ? "Fetched ✓" : "Not Fetched",
    keyFactors,
    delinquencySummary,
    tradelines,
    pdfUrl,
    rawResponse: rawApi,
    dpd30Days,
    dpd60Days,
    dpd90Days,
    dpd120Days,
    dpdOverall,
    dpdHistory6m,
    aiSummary,
    aiScoreInterpretation,
    aiRiskFlag,
    aiKeyFactors,
    aiDpdAnalysis
  };
}

// Semicircular Arc Gauge Component with Dynamic Needle Pointer & Scale (300-900)
function CreditScoreGaugeArc({ score, bureauName, isFetched = false }: { score: number | string; bureauName: string; isFetched?: boolean }) {
  const gaugeUid = bureauName.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'bureau';
  const scoreNum = typeof score === 'number' ? score : parseInt(String(score).replace(/[^\d-]/g, ''), 10);
  const isValidBureauRange = !isNaN(scoreNum) && ((scoreNum >= 300 && scoreNum <= 900) || scoreNum === 11 || scoreNum === 18);
  const isAvailable = isValidBureauRange;

  // Arc calculations: Semicircle with R=82, Center=(120, 108)
  const ARC_RADIUS = 82;
  const ARC_LENGTH = Math.PI * ARC_RADIUS; // ~257.61
  
  // Normalization on standard 300 to 900 credit scale
  const isSpecialCode = scoreNum === 11 || scoreNum === 18;
  const clampedScore = isSpecialCode ? 300 : Math.max(300, Math.min(900, isAvailable ? scoreNum : 300));
  const progressRatio = isAvailable && !isSpecialCode ? (clampedScore - 300) / 600 : 0;
  const strokeOffset = ARC_LENGTH * (1 - progressRatio);
  // Needle angle: -90deg at 300, 0deg at 600, +90deg at 900
  const needleAngle = isAvailable && !isSpecialCode ? -90 + (progressRatio * 180) : -90;

  // Rating badge styling
  let badgeText = isFetched ? "NO SCORE RECORDED" : "NOT FETCHED";
  let badgeClass = "text-slate-500 bg-slate-100 border-slate-200";
  let scoreColorClass = "text-slate-400";

  if (isAvailable) {
    if (scoreNum === 11) {
      badgeText = "NOT SCORED (>50 ACCTS)";
      badgeClass = "text-purple-700 bg-purple-50 border-purple-200";
      scoreColorClass = "text-purple-700";
    } else if (scoreNum === 18) {
      badgeText = "NOT SCORED (DORMANT)";
      badgeClass = "text-amber-700 bg-amber-50 border-amber-200";
      scoreColorClass = "text-amber-700";
    } else if (scoreNum >= 750) {
      badgeText = "EXCELLENT / PRIME";
      badgeClass = "text-emerald-700 bg-emerald-50 border-emerald-200";
      scoreColorClass = "text-emerald-600";
    } else if (scoreNum >= 700) {
      badgeText = "GOOD STANDING";
      badgeClass = "text-blue-700 bg-blue-50 border-blue-200";
      scoreColorClass = "text-blue-600";
    } else if (scoreNum >= 650) {
      badgeText = "AVERAGE / MODERATE";
      badgeClass = "text-amber-700 bg-amber-50 border-amber-200";
      scoreColorClass = "text-amber-600";
    } else {
      badgeText = "HIGH RISK / CAUTION";
      badgeClass = "text-rose-700 bg-rose-50 border-rose-200";
      scoreColorClass = "text-rose-600";
    }
  }

  return (
    <div className="flex flex-col items-center justify-center py-2 relative">
      <span className="text-[11px] font-bold uppercase tracking-widest text-slate-500 mb-1">
        {bureauName.toUpperCase()} SCORE GAUGE
      </span>
      
      <div className="relative w-72 h-36 flex items-center justify-center">
        <svg viewBox="0 0 240 135" className="w-full h-full overflow-visible">
          <defs>
            <linearGradient id={`scoreGaugeGradient-${gaugeUid}`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="25%" stopColor="#f97316" />
              <stop offset="50%" stopColor="#eab308" />
              <stop offset="75%" stopColor="#10b981" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
            <filter id={`needleShadow-${gaugeUid}`} x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="1" stdDeviation="1.5" floodColor="#0f172a" floodOpacity="0.3" />
            </filter>
          </defs>

          {/* Background Track Arc */}
          <path
            d="M 38 108 A 82 82 0 0 1 202 108"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="16"
            strokeLinecap="round"
          />

          {/* Active Colored Arc (dynamically filled with progressRatio) */}
          {isAvailable && !isSpecialCode && (
            <path
              d="M 38 108 A 82 82 0 0 1 202 108"
              fill="none"
              stroke={`url(#scoreGaugeGradient-${gaugeUid})`}
              strokeWidth="16"
              strokeLinecap="round"
              strokeDasharray={ARC_LENGTH}
              strokeDashoffset={strokeOffset}
              style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
            />
          )}

          {/* Scale Ticks & Min / Max Labels */}
          <text x="32" y="128" fill="#94a3b8" fontSize="10" fontWeight="bold" textAnchor="middle">300</text>
          <text x="120" y="18" fill="#94a3b8" fontSize="10" fontWeight="bold" textAnchor="middle">600</text>
          <text x="208" y="128" fill="#94a3b8" fontSize="10" fontWeight="bold" textAnchor="middle">900</text>

          {/* Dynamic Needle Pointer */}
          {isAvailable && !isSpecialCode && (
            <g
              transform={`rotate(${needleAngle}, 120, 108)`}
              style={{ transition: 'transform 0.8s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
              filter={`url(#needleShadow-${gaugeUid})`}
            >
              {/* Pointer Body */}
              <polygon
                points="117,108 120,28 123,108"
                fill="#1e293b"
              />
              <polygon
                points="118.5,108 120,30 120,108"
                fill="#334155"
              />
              {/* Center Pivot Hub */}
              <circle cx="120" cy="108" r="8" fill="#1e293b" />
              <circle cx="120" cy="108" r="4" fill="#ffffff" />
            </g>
          )}

          {/* Fallback pivot if special or unavailable */}
          {(!isAvailable || isSpecialCode) && (
            <circle cx="120" cy="108" r="5" fill="#cbd5e1" />
          )}
        </svg>

        {/* Center Score Typography & Chip */}
        <div className="absolute top-12 flex flex-col items-center justify-center text-center">
          <span className={`text-4xl sm:text-5xl font-black tracking-tight leading-none ${isAvailable ? scoreColorClass : 'text-slate-400'}`}>
            {isAvailable ? (scoreNum === 11 ? '11*' : scoreNum === 18 ? '18*' : scoreNum) : (isFetched ? '-1' : '—')}
          </span>
          <span className={`mt-2 inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-extrabold uppercase tracking-wider ${badgeClass}`}>
            {badgeText}
          </span>
        </div>
      </div>
    </div>
  );
}

// Helper to determine which bureau should be selected initially based on fetched data
function getInitialBureau(_loan: any): 'CRIF' | 'EXPERIAN' | 'TRANSUNION' {
  // CRIF High Mark is ALWAYS the primary default bureau
  return 'CRIF';
}

// Helper to compute smart windowed page numbers with ellipses
function getPageNumbers(current: number, total: number): (number | string)[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, '...', total];
  }
  if (current >= total - 3) {
    return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
  }
  return [1, '...', current - 1, current, current + 1, '...', total];
}

export function CreditBureauSubTab({ loan: initialLoan, onReload }: { loan?: any; onReload?: () => void }) {
  const [loan, setLoan] = useState(initialLoan);
  const activeLeadIdRef = useRef(initialLoan?.id);
  activeLeadIdRef.current = loan?.id;
  const [selectedBureau, setSelectedBureau] = useState<'CRIF' | 'EXPERIAN' | 'TRANSUNION'>('CRIF');
  
  const MAX_BUREAU_PULLS = 2;
  const [isCrifFailed, setIsCrifFailed] = useState(false);
  const [isTransUnionFailed, setIsTransUnionFailed] = useState(false);
  const [isCibilPendingLocal, setIsCibilPendingLocal] = useState(false);
  const [crifAttemptCounts, setCrifAttemptCounts] = useState<Record<string, number>>(() => ({}));
  const [cibilAttemptCounts, setCibilAttemptCounts] = useState<Record<string, number>>(() => ({}));
  const [crifAuthChallenge, setCrifAuthChallenge] = useState<{
    report_id: string;
    order_id: string;
    question: string;
    options: string[];
    answer_type?: string;
  } | null>(null);
  const [crifAuthAnswer, setCrifAuthAnswer] = useState<string>('');

  // Search, Filter & Pagination state for Tradelines table (20 per page)
  const [filterTab, setFilterTab] = useState<'ALL' | 'ACTIVE' | 'CLOSED'>('ACTIVE');
  const [searchQuery, setSearchQuery] = useState('');
  const [tradelinePage, setTradelinePage] = useState(1);
  const TRADELINE_PER_PAGE = 20;

  // Search, Filter & Pagination state for 6-Month DPD Breakdown (20 per page)
  const [dpdSearchQuery, setDpdSearchQuery] = useState('');
  const [dpdFilter, setDpdFilter] = useState<'ALL' | 'DELINQUENT_ONLY'>('ALL');
  const [dpdPage, setDpdPage] = useState(1);
  const DPD_PER_PAGE = 20;

  // Live Check States
  const [isCheckingCibil, setIsCheckingCibil] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isCheckingCrif, setIsCheckingCrif] = useState(false);
  const [isCheckingExperian, setIsCheckingExperian] = useState(false);
  
  const [liveCrif, setLiveCrif] = useState<any>(null);
  const [liveExperian, setLiveExperian] = useState<any>(null);
  const [liveTu, setLiveTu] = useState<any>(null);
  const [isEditingScores, setIsEditingScores] = useState(false);
  const [isSavingScores, setIsSavingScores] = useState(false);
  const [scoresForm, setScoresForm] = useState<Record<string, string>>({});
  const [initialScoresForm, setInitialScoresForm] = useState<Record<string, string>>({});

  const SCORE_FIELDS: InlineFieldConfig[] = [
    { key: "crif_score", label: "CRIF High Mark Score", type: "number", placeholder: "e.g. 745" },
    { key: "cibil_score", label: "TransUnion CIBIL Score", type: "number", placeholder: "e.g. 750" },
    { key: "experian_score", label: "Experian Score", type: "number", placeholder: "e.g. 760" },
  ];

  const openScoresEditor = () => {
    if (isRejectedLeadLocked(loan)) {
      toast.error("Lead is rejected. Editing bureau scores is locked.");
      return;
    }
    if (isEditingScores) {
      setIsEditingScores(false);
      return;
    }
    const nextScores = {
      crif_score: cleanDisplayValue(Number(loan?.crif_score) > 0 ? loan.crif_score : (Number(crifSummary?.score) > 0 ? crifSummary.score : '')),
      cibil_score: cleanDisplayValue(Number(loan?.cibil_score) > 0 ? loan.cibil_score : (Number(tuSummary?.score) > 0 ? tuSummary.score : '')),
      experian_score: cleanDisplayValue(Number(loan?.experian_score) > 0 ? loan.experian_score : (Number(experianSummary?.score) > 0 ? experianSummary.score : '')),
    };
    setScoresForm(nextScores);
    setInitialScoresForm(nextScores);
    setIsEditingScores(true);
  };

  const handleSaveScores = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRejectedLeadLocked(loan)) {
      toast.error("Lead is rejected. Editing bureau scores is locked.");
      return;
    }
    const { changedKeys, payload } = extractChangedFields(
      scoresForm,
      initialScoresForm,
      SCORE_FIELDS.map((f) => f.key)
    );
    if (changedKeys.length === 0) {
      toast.info("No changes made");
      setIsEditingScores(false);
      return;
    }
    setIsSavingScores(true);
    try {
      const result = await saveLeadFields(resolveEditableLeadId(loan, initialLoan), payload, {
        changedFields: changedKeys,
        successMessage: "Credit bureau scores updated!",
        onSuccessData: (updated) => {
          if (updated) setLoan(updated);
          else setLoan((prev: any) => ({ ...prev, ...payload }));
        },
        onReload,
      });
      if (result.ok) setIsEditingScores(false);
    } finally {
      setIsSavingScores(false);
    }
  };

  // Extract parsed data & top 3 cards high-level summaries before lock computations
  const bureauData = useMemo(() => {
    return extractBureauData(loan, selectedBureau, liveCrif, liveExperian, liveTu);
  }, [loan, selectedBureau, liveCrif, liveExperian, liveTu]);
  const crifSummary = useMemo(() => extractBureauData(loan, 'CRIF', liveCrif, liveExperian, liveTu), [loan, liveCrif, liveExperian, liveTu]);
  const experianSummary = useMemo(() => extractBureauData(loan, 'EXPERIAN', liveCrif, liveExperian, liveTu), [loan, liveCrif, liveExperian, liveTu]);
  const tuSummary = useMemo(() => extractBureauData(loan, 'TRANSUNION', liveCrif, liveExperian, liveTu), [loan, liveCrif, liveExperian, liveTu]);

  // Lock logic hierarchy:
  // 1. Both CRIF High Mark and TransUnion CIBIL are unlocked independently (up to 2 live attempts each per lead).
  // 2. Experian stays hidden/locked by default unless already present or TransUnion fails.
  const isCrifAttemptedFailed = Boolean(isCrifFailed || loan?.bureau_attempts?.crif?.failed);
  const isCibilAttemptedPending = Boolean(isCibilPendingLocal || loan?.bureau_attempts?.cibil?.pending || loan?.cibil_status === 'PENDING');
  const isCibilAttemptedFailed = Boolean(isTransUnionFailed || loan?.bureau_attempts?.cibil?.failed);
  const hasCleanCibilPdf = Boolean(
    loan?.cibil_pdf_url &&
    !String(loan.cibil_pdf_url).toLowerCase().includes('crif') &&
    !String(loan.cibil_pdf_url).toLowerCase().includes('experian')
  );
  const hasExistingTuRecord = Boolean(
    isCibilAttemptedFailed ||
    isCibilAttemptedPending ||
    loan?.bureau_attempts?.cibil?.attempted ||
    loan?.bureau_attempts?.cibil?.locked ||
    tuSummary.telecallerStatus === 'Fetched ✓' ||
    hasCleanCibilPdf ||
    (loan?.cibil_score !== null && loan?.cibil_score !== undefined && String(loan?.cibil_score).trim() !== '' && String(loan?.cibil_score) !== 'N/A')
  );
  const isTransUnionUnlocked = true;

  const isLeadRejected = isRejectedLeadLocked(loan);
  const normalizedLeadStage = String(loan?.status || loan?.stage || loan?.current_stage || '').trim().toUpperCase().replace(/\s+/g, '_');
  const isStageLockedPaidApi = isLeadRejected || ['REJECTED', 'CLOSED'].includes(normalizedLeadStage);
  const isExperianUnlocked = useMemo(() => {
    if (isCibilAttemptedFailed) return true;
    if (loan?.cibil_status === 'FAILED' || loan?.transunion_status === 'FAILED' || loan?.cibil_error || loan?.tu_failed) return true;
    return false;
  }, [isCibilAttemptedFailed, loan?.cibil_status, loan?.transunion_status, loan?.cibil_error, loan?.tu_failed]);

  const [selectedFacility, setSelectedFacility] = useState<string>('ALL');
  const [showJsonModal, setShowJsonModal] = useState(false);

  // Sync updated initialLoan payload (e.g., when DetailView finishes loading crif_data asynchronously)
  useEffect(() => {
    if (initialLoan) {
      setLoan(initialLoan);
    }
  }, [initialLoan]);

  useEffect(() => {
    setLoan(initialLoan);
    // Always default to CRIF High Mark on lead change or initial mount
    setSelectedBureau('CRIF');
    setSelectedFacility('ALL');
    setIsCrifFailed(false);
    setIsTransUnionFailed(false);
    setIsCibilPendingLocal(false);
    setCrifAuthChallenge(null);
    setCrifAuthAnswer('');
    setIsCheckingCrif(false);
    setIsCheckingCibil(false);
    setIsCheckingExperian(false);
    setIsAnalyzing(false);
    setLiveCrif(null);
    setLiveExperian(null);
    setLiveTu(null);
  }, [initialLoan?.id, initialLoan?.user_id]);

  // Keep selectedBureau strictly on CRIF if an attempted locked bureau is inactive
  useEffect(() => {
    if (selectedBureau === 'TRANSUNION' && !isTransUnionUnlocked) {
      setSelectedBureau('CRIF');
    }
    if (selectedBureau === 'EXPERIAN' && !isExperianUnlocked) {
      setSelectedBureau('CRIF');
    }
  }, [selectedBureau, isTransUnionUnlocked, isExperianUnlocked]);

  // Reset DPD pagination to page 1 whenever filters, search, bureau or loan changes
  useEffect(() => {
    setDpdPage(1);
  }, [dpdFilter, dpdSearchQuery, selectedFacility, selectedBureau, loan]);

  // Reset Tradeline pagination to page 1 whenever filters, search, bureau or loan changes
  useEffect(() => {
    setTradelinePage(1);
  }, [filterTab, selectedFacility, searchQuery, selectedBureau, loan]);

  // Unique facilities and their counts available under current bureau tradelines
  const availableFacilities = useMemo(() => {
    const counts: Record<string, number> = {};
    bureauData.tradelines.forEach(t => {
      const type = (t.facilityType || '').trim();
      if (type) {
        counts[type] = (counts[type] || 0) + 1;
      }
    });
    return Object.keys(counts).sort().map(name => ({
      name,
      count: counts[name]
    }));
  }, [bureauData.tradelines]);

  // Filtered tradelines strictly from JSON
  const filteredTradelines = useMemo(() => {
    return bureauData.tradelines.filter(item => {
      // Status Tab filter
      if (filterTab === 'ACTIVE' && item.status !== 'ACTIVE') return false;
      if (filterTab === 'CLOSED' && (item.status === 'ACTIVE')) return false;

      // Facility Type filter
      if (selectedFacility !== 'ALL' && item.facilityType.toLowerCase() !== selectedFacility.toLowerCase()) {
        return false;
      }

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesLender = item.lender.toLowerCase().includes(q);
        const matchesType = item.facilityType.toLowerCase().includes(q);
        const matchesDpd = item.repaymentDpd.toLowerCase().includes(q);
        const matchesStatus = item.status.toLowerCase().includes(q);
        return matchesLender || matchesType || matchesDpd || matchesStatus;
      }
      return true;
    });
  }, [bureauData.tradelines, filterTab, selectedFacility, searchQuery]);

  // Tradelines Pagination calculations (20 per page)
  const totalTradelinePages = Math.max(1, Math.ceil(filteredTradelines.length / TRADELINE_PER_PAGE));
  const paginatedTradelines = useMemo(() => {
    const start = (tradelinePage - 1) * TRADELINE_PER_PAGE;
    return filteredTradelines.slice(start, start + TRADELINE_PER_PAGE);
  }, [filteredTradelines, tradelinePage]);

  const tradelineRangeStart = filteredTradelines.length === 0 ? 0 : (tradelinePage - 1) * TRADELINE_PER_PAGE + 1;
  const tradelineRangeEnd = Math.min(tradelinePage * TRADELINE_PER_PAGE, filteredTradelines.length);

  // Filtered 6-Month DPD History
  const filteredDpdHistory = useMemo(() => {
    return bureauData.dpdHistory6m.filter(item => {
      if (dpdFilter === 'DELINQUENT_ONLY' && !item.is_overdue) return false;
      if (selectedFacility !== 'ALL' && item.facility_type && item.facility_type.toLowerCase() !== selectedFacility.toLowerCase()) {
        return false;
      }
      if (dpdSearchQuery.trim()) {
        const q = dpdSearchQuery.toLowerCase();
        const matchesLender = item.lender.toLowerCase().includes(q);
        const matchesType = (item.facility_type || '').toLowerCase().includes(q);
        const matchesMonth = item.month.toLowerCase().includes(q);
        const matchesDpd = item.dpd.toLowerCase().includes(q);
        return matchesLender || matchesType || matchesMonth || matchesDpd;
      }
      return true;
    });
  }, [bureauData.dpdHistory6m, dpdFilter, selectedFacility, dpdSearchQuery]);

  // DPD Pagination calculations (20 per page)
  const totalDpdPages = Math.max(1, Math.ceil(filteredDpdHistory.length / DPD_PER_PAGE));
  const paginatedDpdHistory = useMemo(() => {
    const start = (dpdPage - 1) * DPD_PER_PAGE;
    return filteredDpdHistory.slice(start, start + DPD_PER_PAGE);
  }, [filteredDpdHistory, dpdPage]);

  const dpdRangeStart = filteredDpdHistory.length === 0 ? 0 : (dpdPage - 1) * DPD_PER_PAGE + 1;
  const dpdRangeEnd = Math.min(dpdPage * DPD_PER_PAGE, filteredDpdHistory.length);

  // 2-attempt quota per lead for CRIF & TransUnion CIBIL (persisted via backend bureau_attempts + local session counts)
  const currentLeadKey = loan?.id ? String(loan.id) : '';
  const hasExistingCrifRecord = Boolean(
    isCrifAttemptedFailed ||
    loan?.bureau_attempts?.crif?.attempted ||
    crifSummary.telecallerStatus === 'Fetched ✓' ||
    loan?.crif_pdf_url ||
    (loan?.crif_score !== null && loan?.crif_score !== undefined && String(loan?.crif_score).trim() !== '' && String(loan?.crif_score) !== 'N/A')
  );
  const backendCrifCount = Number(
    loan?.bureau_attempts?.crif?.attemptsUsed ??
    (loan?.bureau_attempts?.crif?.locked ? MAX_BUREAU_PULLS : (hasExistingCrifRecord ? 1 : 0))
  );
  const localCrifCount = currentLeadKey ? (crifAttemptCounts[currentLeadKey] ?? 0) : 0;
  const crifAttemptsUsed = Math.min(MAX_BUREAU_PULLS, Math.max(backendCrifCount, localCrifCount));
  const isCrifLocked = Boolean(isLeadRejected || loan?.bureau_attempts?.crif?.locked || crifAttemptsUsed >= MAX_BUREAU_PULLS);

  const backendCibilCount = Number(
    loan?.bureau_attempts?.cibil?.attemptsUsed ??
    (loan?.bureau_attempts?.cibil?.locked ? MAX_BUREAU_PULLS : (hasExistingTuRecord ? 1 : 0))
  );
  const localCibilCount = currentLeadKey ? (cibilAttemptCounts[currentLeadKey] ?? 0) : 0;
  const cibilAttemptsUsed = Math.min(MAX_BUREAU_PULLS, Math.max(backendCibilCount, localCibilCount));
  const isCibilLocked = Boolean(isLeadRejected || loan?.bureau_attempts?.cibil?.locked || cibilAttemptsUsed >= MAX_BUREAU_PULLS);
  const isExperianLockedByExisting = Boolean(
    loan?.bureau_attempts?.experian?.attempted ||
    loan?.bureau_attempts?.experian?.locked ||
    experianSummary.telecallerStatus === 'Fetched ✓' ||
    loan?.experian_pdf_url ||
    (loan?.experian_score !== null && loan?.experian_score !== undefined && String(loan?.experian_score).trim() !== '' && String(loan?.experian_score) !== 'N/A')
  );
  const hasExistingExperian = Boolean(
    experianSummary.telecallerStatus === 'Fetched ✓' ||
    loan?.experian_pdf_url ||
    (loan?.experian_score !== null && loan?.experian_score !== undefined && String(loan?.experian_score).trim() !== '' && String(loan?.experian_score) !== 'N/A')
  );

  // 1. Fetch CRIF High Mark (Manual query — up to 2 attempts per customer, supports CRIF security KBA challenge)
  const handleFetchCrif = async (authSubmission?: { report_id: string; order_id: string; auth_answers: string }) => {
    if (!loan?.id) return;

    const applicantPan = String(loan?.pan || loan?.pan_number || loan?.panNumber || '').trim().toUpperCase();
    if (!applicantPan || !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(applicantPan)) {
      toast.error("Applicant valid 10-character PAN card number is required to query CRIF High Mark. Please verify customer PAN first.");
      return;
    }

    if (!authSubmission && isCrifLocked) {
      toast.info(`CRIF High Mark limit reached (${MAX_BUREAU_PULLS}/${MAX_BUREAU_PULLS} attempts used) for this customer.`);
      return;
    }
    if (isStageLockedPaidApi) {
      toast.info("Lead has moved past Telecaller review. Live bureau pulls are locked.");
      return;
    }

    const requestLeadId = loan.id;
    setIsCheckingCrif(true);
    setSelectedBureau('CRIF');
    try {
      const res = await apiFetch(`/telecaller/lead/${requestLeadId}/check-crif`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          force: false,
          ...(authSubmission || {})
        })
      });
      const data = await res.json();
      if (activeLeadIdRef.current !== requestLeadId) return;

      if (res.status === 202 || data.status === 'requires_auth' || data.requires_auth) {
        const challenge = data.auth_challenge || {};
        setCrifAuthChallenge({
          report_id: challenge.report_id || '',
          order_id: challenge.order_id || '',
          question: challenge.question || 'Please answer the CRIF security verification question.',
          options: Array.isArray(challenge.options) ? challenge.options : [],
          answer_type: challenge.answer_type || 'R'
        });
        setCrifAuthAnswer(Array.isArray(challenge.options) && challenge.options.length > 0 ? String(challenge.options[0]).trim() : '');
        setIsCrifFailed(false);
        toast.info(data.message || 'CRIF requires security verification answer to complete this report.');
        return;
      }

      const nextAttempts = Math.min(
        MAX_BUREAU_PULLS,
        Number(data?.attemptsUsed ?? Math.max(crifAttemptCounts[String(requestLeadId)] ?? 0, crifAttemptsUsed) + 1)
      );
      const isNowLocked = Boolean(data?.locked ?? (nextAttempts >= MAX_BUREAU_PULLS));
      setCrifAttemptCounts((prev) => ({
        ...prev,
        [String(requestLeadId)]: Math.max(prev[String(requestLeadId)] ?? 0, nextAttempts)
      }));
      if (res.ok && data.status === 'success') {
        setCrifAuthChallenge(null);
        setCrifAuthAnswer('');
        setIsCrifFailed(false);
        toast.success(data.from_cache ? "CRIF report loaded from records!" : `CRIF High Mark report fetched (${nextAttempts}/${MAX_BUREAU_PULLS} used)!`);
        setLiveCrif(data.data);
        setSelectedBureau('CRIF');
        setLoan((prev: any) => ({
          ...prev,
          crif_score: data.data?.crifScore ?? data.data?.score ?? data.data?.crif_score ?? prev?.crif_score,
          crif_pdf_url: data.data?.crif_pdf_url || data.data?.pdfUrl || data.data?.reportUrl || prev?.crif_pdf_url,
          crif_data: data.data?.rawResponse || prev?.crif_data || data.data,
          bureau_attempts: {
            ...(prev?.bureau_attempts || {}),
            crif: { attempted: true, attemptsUsed: nextAttempts, maxAttempts: MAX_BUREAU_PULLS, remainingAttempts: Math.max(0, MAX_BUREAU_PULLS - nextAttempts), failed: false, pending: false, locked: isNowLocked, message: null }
          }
        }));
        if (onReload) onReload();
      } else {
        setIsCrifFailed(true);
        setLoan((prev: any) => ({
          ...prev,
          bureau_attempts: {
            ...(prev?.bureau_attempts || {}),
            crif: { attempted: true, attemptsUsed: nextAttempts, maxAttempts: MAX_BUREAU_PULLS, remainingAttempts: Math.max(0, MAX_BUREAU_PULLS - nextAttempts), failed: true, pending: false, locked: isNowLocked, message: data?.message || null }
          }
        }));
        toast.error(data.message || "CRIF High Mark check failed.");
      }
    } catch (e: any) {
      if (activeLeadIdRef.current !== requestLeadId) return;
      console.error(e);
      const isTimeout = e?.name === 'AbortError' || /timed out/i.test(String(e?.message || ''));
      if (!isTimeout) {
        const nextAttempts = Math.min(MAX_BUREAU_PULLS, Math.max(crifAttemptCounts[String(requestLeadId)] ?? 0, crifAttemptsUsed) + 1);
        const isNowLocked = nextAttempts >= MAX_BUREAU_PULLS;
        setCrifAttemptCounts((prev) => ({
          ...prev,
          [String(requestLeadId)]: Math.max(prev[String(requestLeadId)] ?? 0, nextAttempts)
        }));
        setIsCrifFailed(true);
        setLoan((prev: any) => ({
          ...prev,
          bureau_attempts: {
            ...(prev?.bureau_attempts || {}),
            crif: { attempted: true, attemptsUsed: nextAttempts, maxAttempts: MAX_BUREAU_PULLS, remainingAttempts: Math.max(0, MAX_BUREAU_PULLS - nextAttempts), failed: true, pending: false, locked: isNowLocked, message: e?.message || null }
          }
        }));
      }
      toast.error(`Error fetching live CRIF report: ${e?.message || 'Network error'}.`);
    } finally {
      if (activeLeadIdRef.current === requestLeadId) {
        setIsCheckingCrif(false);
        setSelectedBureau('CRIF');
      }
    }
  };

  // 2. Fetch TransUnion CIBIL (Independently unlocked — up to 2 attempts per customer)
  const handleFetchServer2Cibil = async () => {
    if (!loan?.id) return;

    const applicantPan = String(loan?.pan || loan?.pan_number || loan?.panNumber || '').trim().toUpperCase();
    if (!applicantPan || !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(applicantPan)) {
      toast.error("Applicant valid 10-character PAN card number is required to query TransUnion CIBIL. Please verify customer PAN first.");
      return;
    }

    if (isCibilLocked) {
      toast.info(`TransUnion CIBIL limit reached (${MAX_BUREAU_PULLS}/${MAX_BUREAU_PULLS} attempts used) for this customer.`);
      return;
    }
    if (isStageLockedPaidApi) {
      toast.info("Lead has moved past Telecaller review. Live bureau pulls are locked.");
      return;
    }

    const requestLeadId = loan.id;
    setIsCheckingCibil(true);
    setSelectedBureau('TRANSUNION');
    try {
      const res = await apiFetch(`/telecaller/lead/${requestLeadId}/check-cibil`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoFallback: false, force: false })
      });
      const data = await res.json();
      if (activeLeadIdRef.current !== requestLeadId) return;
      const nextAttempts = Math.min(
        MAX_BUREAU_PULLS,
        Number(data?.attemptsUsed ?? Math.max(cibilAttemptCounts[String(requestLeadId)] ?? 0, cibilAttemptsUsed) + 1)
      );
      const isNowLocked = Boolean(data?.locked ?? (nextAttempts >= MAX_BUREAU_PULLS));
      setCibilAttemptCounts((prev) => ({
        ...prev,
        [String(requestLeadId)]: Math.max(prev[String(requestLeadId)] ?? 0, nextAttempts)
      }));
      if (res.status === 202 || data.status === 'pending') {
        setIsCibilPendingLocal(true);
        setLoan((prev: any) => ({
          ...prev,
          cibil_status: 'PENDING',
          bureau_attempts: {
            ...(prev?.bureau_attempts || {}),
            cibil: { attempted: true, attemptsUsed: nextAttempts, maxAttempts: MAX_BUREAU_PULLS, remainingAttempts: Math.max(0, MAX_BUREAU_PULLS - nextAttempts), failed: false, pending: true, locked: isNowLocked, message: data?.message || null }
          }
        }));
        toast.info(data.message || `TransUnion CIBIL V6 request queued (${nextAttempts}/${MAX_BUREAU_PULLS} used); callback will update this lead automatically.`);
        if (onReload) onReload();
      } else if (res.ok && data.status === 'success') {
        setIsTransUnionFailed(false);
        toast.success(data.from_cache ? "TransUnion CIBIL loaded from records!" : `TransUnion CIBIL report fetched (${nextAttempts}/${MAX_BUREAU_PULLS} used)!`);
        setLiveTu(data.data);
        setSelectedBureau('TRANSUNION');
        setLoan((prev: any) => ({
          ...prev,
          cibil_score: data.data?.cibilScore ?? data.data?.score ?? data.data?.cibil_score ?? prev?.cibil_score,
          cibil_pdf_url: data.data?.cibil_pdf_url || data.data?.pdfUrl || data.data?.reportUrl || prev?.cibil_pdf_url,
          crd_api_response: data.data?.rawResponse || prev?.crd_api_response || data.data,
          bureau_attempts: {
            ...(prev?.bureau_attempts || {}),
            cibil: { attempted: true, attemptsUsed: nextAttempts, maxAttempts: MAX_BUREAU_PULLS, remainingAttempts: Math.max(0, MAX_BUREAU_PULLS - nextAttempts), failed: false, pending: false, locked: isNowLocked, message: null }
          }
        }));
        if (onReload) onReload();
      } else {
        setIsTransUnionFailed(true);
        setLoan((prev: any) => ({
          ...prev,
          bureau_attempts: {
            ...(prev?.bureau_attempts || {}),
            cibil: { attempted: true, attemptsUsed: nextAttempts, maxAttempts: MAX_BUREAU_PULLS, remainingAttempts: Math.max(0, MAX_BUREAU_PULLS - nextAttempts), failed: true, pending: false, locked: isNowLocked, message: data?.message || null }
          }
        }));
        toast.error(data.message || "TransUnion CIBIL check failed.");
      }
    } catch (e: any) {
      if (activeLeadIdRef.current !== requestLeadId) return;
      console.error(e);
      const isTimeout = e?.name === 'AbortError' || /timed out/i.test(String(e?.message || ''));
      if (!isTimeout) {
        const nextAttempts = Math.min(MAX_BUREAU_PULLS, Math.max(cibilAttemptCounts[String(requestLeadId)] ?? 0, cibilAttemptsUsed) + 1);
        const isNowLocked = nextAttempts >= MAX_BUREAU_PULLS;
        setCibilAttemptCounts((prev) => ({
          ...prev,
          [String(requestLeadId)]: Math.max(prev[String(requestLeadId)] ?? 0, nextAttempts)
        }));
        setIsTransUnionFailed(true);
        setLoan((prev: any) => ({
          ...prev,
          bureau_attempts: {
            ...(prev?.bureau_attempts || {}),
            cibil: { attempted: true, attemptsUsed: nextAttempts, maxAttempts: MAX_BUREAU_PULLS, remainingAttempts: Math.max(0, MAX_BUREAU_PULLS - nextAttempts), failed: true, pending: false, locked: isNowLocked, message: e?.message || null }
          }
        }));
      }
      toast.error(`TransUnion CIBIL query error: ${e?.message || 'Network error'}.`);
    } finally {
      if (activeLeadIdRef.current === requestLeadId) {
        setIsCheckingCibil(false);
      }
    }
  };

  const handleAnalyzeReport = async (overrideBureau?: string | unknown, overrideRawApi?: any, overridePdfUrl?: string | null) => {
    if (!loan?.id) return;
    if (isLeadRejected) {
      toast.error("Lead is rejected. Credit report analysis API is locked.");
      return;
    }
    const requestLeadId = loan.id;
    const targetBureau = typeof overrideBureau === 'string' ? overrideBureau : selectedBureau;
    const targetRawApi = overrideRawApi !== undefined ? overrideRawApi : bureauData.rawResponse;
    const targetPdfUrl = overridePdfUrl !== undefined ? overridePdfUrl : bureauData.pdfUrl;
    setIsAnalyzing(true);
    try {
      const res = await apiFetch(`/telecaller/lead/${requestLeadId}/analyze-cibil`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bureau: targetBureau,
          rawApi: targetRawApi,
          pdfUrl: targetPdfUrl
        })
      });
      const data = await res.json();
      if (activeLeadIdRef.current !== requestLeadId) return;
      if (res.ok && data.status === 'success') {
        toast.success("Credit report analysis completed! Tradelines, active accounts, and DPD risk assessment updated.");
        if (data.data) {
          setLoan((prev: any) => ({
            ...prev,
            ...data.data,
            cibil_score: targetBureau === 'TRANSUNION' ? (data.data.cibilScore || data.data.cibil_score || prev?.cibil_score) : prev?.cibil_score,
            crif_score: targetBureau === 'CRIF' ? (data.data.cibilScore || data.data.cibil_score || prev?.crif_score) : prev?.crif_score,
            experian_score: targetBureau === 'EXPERIAN' ? (data.data.cibilScore || data.data.cibil_score || prev?.experian_score) : prev?.experian_score,
            ai_cibil_score: data.data.cibilScore || data.data.cibil_score || prev?.ai_cibil_score,
            ai_active_loans: data.data.ai_active_loans,
            ai_closed_loans: data.data.ai_closed_loans,
            total_accounts: data.data.totalAccounts || data.data.total_accounts,
            active_accounts: data.data.activeAccounts || data.data.active_accounts,
            closed_accounts: data.data.closedAccounts || data.data.closed_accounts,
            ai_summary: data.data.ai_summary || data.data.summary,
            ai_score_date: data.data.ai_score_date,
            ai_score_interpretation: data.data.ai_score_interpretation,
            ai_key_factors: data.data.ai_key_factors,
            ai_dpd_analysis: data.data.ai_dpd_analysis,
            ai_risk_flag: data.data.ai_risk_flag
          }));
        }
        if (onReload) onReload();
      } else {
        toast.warning(data.message || "Analysis could not extract additional tradelines. Ensure valid bureau report data is present.");
      }
    } catch (e: any) {
      if (activeLeadIdRef.current !== requestLeadId) return;
      console.warn("Analyze error:", e);
      toast.error(`Analysis error: ${e?.message || 'Network issue'}`);
    } finally {
      if (activeLeadIdRef.current === requestLeadId) {
        setIsAnalyzing(false);
      }
    }
  };

  // 3. Fetch Experian (Strictly Locked once fetched)
  const handleFetchExperian = async () => {
    if (!loan?.id) return;
    if (isLeadRejected || isStageLockedPaidApi) {
      toast.info("Lead is rejected or locked. Live Experian bureau pulls are locked.");
      return;
    }

    const applicantPan = String(loan?.pan || loan?.pan_number || loan?.panNumber || '').trim().toUpperCase();
    if (!applicantPan || !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(applicantPan)) {
      toast.error("Applicant valid 10-character PAN card number is required to query Experian. Please verify customer PAN first.");
      return;
    }

    if (isExperianLockedByExisting) {
      toast.info("Experian report is already locked for this customer. Re-pulling is disabled to prevent duplicate bureau charges.");
      return;
    }

    const requestLeadId = loan.id;
    setIsCheckingExperian(true);
    setSelectedBureau('EXPERIAN');
    try {
      const res = await apiFetch(`/telecaller/lead/${requestLeadId}/check-experian`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: false })
      });
      const data = await res.json();
      if (activeLeadIdRef.current !== requestLeadId) return;
      if (res.ok && data.status === 'success') {
        toast.success(data.from_cache ? "Experian report loaded from records!" : "Experian report fetched successfully!");
        setLiveExperian(data.data);
        setSelectedBureau('EXPERIAN');
        setLoan((prev: any) => ({
          ...prev,
          experian_score: data.data?.experianScore || data.data?.score || data.data?.experian_score,
          experian_pdf_url: data.data?.experian_pdf_url || data.data?.pdfUrl || data.data?.reportUrl,
          experian_data: data.data?.rawResponse || data.data
        }));
        if (onReload) onReload();
      } else {
        toast.error(data.message || "Experian check: No record found / API error");
      }
    } catch (e: any) {
      if (activeLeadIdRef.current !== requestLeadId) return;
      console.error(e);
      toast.error(`Error fetching live Experian report: ${e?.message || 'Network error'}`);
    } finally {
      if (activeLeadIdRef.current === requestLeadId) {
        setIsCheckingExperian(false);
        setSelectedBureau('EXPERIAN');
      }
    }
  };

  const handleViewBureauPdf = async () => {
    const leadId = loan?.id || loan?.lead_id || loan?.lead_number || loan?.user_id;
    if (!leadId) {
      toast.warning("Lead record ID not found.");
      return;
    }

    const hasBureauData = (Number(bureauData.score) > 0) || 
      bureauData.totalAccounts > 0 || 
      Boolean(bureauData.pdfUrl) || 
      bureauData.telecallerStatus.includes('✓');

    if (!hasBureauData) {
      toast.error(`${bureauData.bureauName} report has not been generated for this applicant yet. Please click "Fetch ${bureauData.bureauName}" first.`);
      return;
    }

    const token = sessionStorage.getItem("telecaller_token") || 
      localStorage.getItem("telecaller_token") || 
      sessionStorage.getItem("fcu_auth_token") ||
      localStorage.getItem("fcu_auth_token") ||
      sessionStorage.getItem("credit_token") ||
      localStorage.getItem("credit_token") ||
      sessionStorage.getItem("account_token") ||
      localStorage.getItem("account_token") ||
      sessionStorage.getItem("friendlysalary-auth") ||
      localStorage.getItem("friendlysalary-auth") ||
      localStorage.getItem("appToken") || '';

    const attachAuth = (rawUrl?: string | null) => {
      if (!rawUrl) return '';
      if (rawUrl.includes('token=')) return rawUrl;
      const sep = rawUrl.includes('?') ? '&' : '?';
      return token ? `${rawUrl}${sep}token=${encodeURIComponent(token)}` : rawUrl;
    };

    // Helper to identify pure external vendor URLs (not internal friendlysalary static docs)
    const isExternalVendorUrl = (url?: string | null) => {
      if (!url) return false;
      return (url.startsWith('http://') || url.startsWith('https://')) &&
        !url.includes('customer_documents') &&
        !url.includes('/telecaller/');
    };

    // 1. If Experian: Use direct external vendor link only if truly external
    if (selectedBureau === 'EXPERIAN') {
      const expUrl = bureauData.pdfUrl || loan?.experian_pdf_url || liveExperian?.pdfUrl || liveExperian?.experian_pdf_url;
      if (isExternalVendorUrl(expUrl)) {
        window.open(attachAuth(expUrl), '_blank');
        toast.success("Opening official Experian report...");
        return;
      }
    }

    // 2. If CRIF: Use direct external vendor link only if truly external
    if (selectedBureau === 'CRIF') {
      const crifUrl = bureauData.pdfUrl || loan?.crif_pdf_url || liveCrif?.pdfUrl || liveCrif?.crif_pdf_url;
      if (isExternalVendorUrl(crifUrl)) {
        window.open(attachAuth(crifUrl), '_blank');
        toast.success("Opening official CRIF report...");
        return;
      }
    }

    let targetUrl = bureauData.pdfUrl;
    if (selectedBureau === 'TRANSUNION' || selectedBureau === 'CIBIL') {
      targetUrl = bureauData.pdfUrl || `${API_BASE_URL}/telecaller/lead/${leadId}/transunion-pdf`;
    } else if (selectedBureau === 'CRIF') {
      targetUrl = bureauData.pdfUrl || loan?.crif_pdf_url || liveCrif?.pdfUrl || `${API_BASE_URL}/telecaller/lead/${leadId}/crif-pdf`;
    } else if (selectedBureau === 'EXPERIAN') {
      targetUrl = bureauData.pdfUrl || loan?.experian_pdf_url || liveExperian?.pdfUrl || `${API_BASE_URL}/telecaller/lead/${leadId}/experian-pdf`;
    }

    if (
      targetUrl && 
      (targetUrl.includes('idspay.in/credit-report-pdf') || 
       targetUrl.includes('apiuser.idspay.in') || 
       targetUrl.includes('transunion_live_report'))
    ) {
      targetUrl = `${API_BASE_URL}/telecaller/lead/${leadId}/transunion-pdf`;
    }

    if (targetUrl && (targetUrl.includes('customer_documents') || targetUrl.endsWith('.pdf'))) {
      targetUrl = getFileUrl(targetUrl);
    } else if (targetUrl && !targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
      targetUrl = `${API_BASE_URL}${targetUrl.startsWith('/') ? '' : '/'}${targetUrl}`;
    }

    // If targetUrl is an external vendor http URL, open directly in new window
    if (isExternalVendorUrl(targetUrl)) {
      window.open(attachAuth(targetUrl), "_blank");
      toast.success(`Opening ${bureauData.bureauName} report...`);
      return;
    }

    toast.info(`Fetching ${bureauData.bureauName} PDF report...`);

    try {
      const res = await fetch(targetUrl, {
        method: 'GET',
        headers: token ? { 'Authorization': `Bearer ${token}` } : {}
      });

      if (!res.ok) {
        if (res.status === 404) {
          toast.error(`${bureauData.bureauName} report has not been generated for this applicant yet. Please click "Fetch ${bureauData.bureauName}" first.`);
          return;
        }
        window.open(attachAuth(targetUrl), "_blank");
        toast.success(`Opening ${bureauData.bureauName} PDF...`);
        return;
      }

      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/pdf")) {
        const blob = await res.blob();
        if (blob.size < 100) {
          window.open(attachAuth(targetUrl), "_blank");
          toast.success(`Opening ${bureauData.bureauName} PDF...`);
          return;
        }
        const blobUrl = window.URL.createObjectURL(blob);
        window.open(blobUrl, "_blank");
        toast.success(`Opened ${bureauData.bureauName} PDF report.`);
      } else {
        const text = await res.text();
        if (text.includes("Report Not Available") || text.includes("Cannot GET") || text.includes("not generated")) {
          toast.error(`${bureauData.bureauName} report has not been generated for this applicant yet. Please click "Fetch ${bureauData.bureauName}" first.`);
        } else {
          window.open(attachAuth(targetUrl), "_blank");
          toast.success(`Opening ${bureauData.bureauName} PDF...`);
        }
      }
    } catch (err: any) {
      console.warn("PDF fetch fallback to direct open:", err?.message);
      window.open(attachAuth(targetUrl), "_blank");
      toast.success(`Opening ${bureauData.bureauName} PDF...`);
    }
  };

  return (
    <div className="space-y-4 font-sans text-slate-800">
      {/* ========================================================================= */}
      {/* 1. TOP CARD: CREDIT BUREAU INVESTIGATION & BUREAU SELECTION               */}
      {/* ========================================================================= */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
              Credit Bureau Investigation (Telecaller Bureau Selection)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Manual fetch for CRIF High Mark and TransUnion CIBIL (up to 2 attempts each per customer). Auto-fetch is disabled.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!isLeadRejected && (
              <InlineEditTrigger
                isEditing={isEditingScores}
                onClick={openScoresEditor}
                label="Edit Scores"
              />
            )}
            <span className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${
              isCrifLocked
                ? 'border-pink-200 bg-pink-50 text-pink-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}>
              {isCrifLocked ? `CRIF Locked (${crifAttemptsUsed}/${MAX_BUREAU_PULLS})` : `CRIF Unlocked (${crifAttemptsUsed}/${MAX_BUREAU_PULLS})`}
            </span>
            <span className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${
              isCibilLocked
                ? 'border-slate-200 bg-slate-100 text-slate-600'
                : 'border-teal-200 bg-teal-50 text-teal-700'
            }`}>
              {isCibilLocked ? `CIBIL Locked (${cibilAttemptsUsed}/${MAX_BUREAU_PULLS})` : isCibilAttemptedPending ? `CIBIL Pending (${cibilAttemptsUsed}/${MAX_BUREAU_PULLS})` : `CIBIL Unlocked (${cibilAttemptsUsed}/${MAX_BUREAU_PULLS})`}
            </span>
          </div>
        </div>

        {isEditingScores && (
          <div className="mt-4">
            <InlineEditGrid
              fields={SCORE_FIELDS}
              values={scoresForm}
              onChange={(k, v) => setScoresForm((prev) => ({ ...prev, [k]: v }))}
              onSubmit={handleSaveScores}
              onCancel={() => setIsEditingScores(false)}
              isSaving={isSavingScores}
              saveLabel="Save Bureau Scores"
            />
          </div>
        )}

        {/* Bureau Selection Cards: 1. CRIF High Mark, 2. TransUnion CIBIL (+ Historical Experian only if already present) */}
        <div className={`grid grid-cols-1 ${hasExistingExperian ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-3.5 mt-4`}>
          {/* Bureau 1: CRIF High Mark - Primary / Default (Always Enabled) */}
          <div
            onClick={() => !isCheckingCrif && setSelectedBureau('CRIF')}
            className={`rounded-xl border p-3.5 transition-all cursor-pointer flex flex-col justify-between relative overflow-hidden ${
              selectedBureau === 'CRIF'
                ? 'border-pink-500 bg-pink-50/30 ring-1 ring-pink-400 shadow-xs'
                : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50'
            }`}
          >
            {isCheckingCrif && (
              <div className="absolute top-0 left-0 right-0 h-0.5 bg-pink-500 animate-pulse" />
            )}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-pink-600 font-bold text-white text-xs shrink-0 shadow-2xs">
                  CR
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-xs font-bold text-slate-900 leading-snug">CRIF High Mark</h4>
                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-pink-100 text-pink-700 border border-pink-200">
                      Default
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">Retail Score</p>
                </div>
              </div>
              <div className="text-right">
                {isCheckingCrif ? (
                  <div className="flex items-center gap-1 text-pink-600 font-bold text-xs py-1">
                    <Loader2 size={14} className="animate-spin" />
                    <span className="text-[11px]">Querying...</span>
                  </div>
                ) : (
                  <span className={`text-lg font-black ${Number(crifSummary.score) > 0 || (typeof crifSummary.score === 'string' && crifSummary.score !== 'N/A') ? 'text-pink-600' : 'text-slate-400'}`}>
                    {crifSummary.score}
                  </span>
                )}
              </div>
            </div>

            <div className="my-2">
              <CreditScoreGaugeArc score={crifSummary.score} bureauName="CRIF High Mark" isFetched={crifSummary.telecallerStatus.includes('✓')} />
            </div>

            <div className="mt-1 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
              {isCheckingCrif ? (
                <span className="text-pink-600 font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-pink-600 animate-ping inline-block" />
                  <span>Connecting CRIF...</span>
                </span>
              ) : isCrifAttemptedFailed ? (
                <span className="text-amber-700 font-bold flex items-center gap-1">
                  <AlertTriangle size={12} className="text-amber-600" />
                  <span>CRIF Failed (Locked)</span>
                </span>
              ) : (
                <span className={crifSummary.telecallerStatus.includes('✓') ? "text-pink-700 font-bold" : "text-pink-600 font-semibold"}>
                  {crifSummary.telecallerStatus.includes('✓') ? '✓ CRIF Fetched' : '● Default Primary Bureau'}
                </span>
              )}
              <span className="text-slate-500 font-mono text-[10px]">
                {crifSummary.reportDate}
              </span>
            </div>
          </div>

          {/* Bureau 2: TransUnion (CIBIL) - Independently unlocked, up to 2 attempts */}
          <div
            onClick={() => {
              if (isCheckingCibil) return;
              setSelectedBureau('TRANSUNION');
            }}
            className={`rounded-xl border p-3.5 transition-all flex flex-col justify-between relative overflow-hidden cursor-pointer ${
              selectedBureau === 'TRANSUNION'
                ? 'border-teal-500 bg-teal-50/30 ring-1 ring-teal-400 shadow-xs'
                : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50'
            }`}
            title="View TransUnion CIBIL details"
          >
            {isCheckingCibil && (
              <div className="absolute top-0 left-0 right-0 h-0.5 bg-teal-500 animate-pulse" />
            )}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg font-bold text-white text-xs shrink-0 shadow-2xs bg-gradient-to-tr from-teal-600 via-teal-700 to-emerald-800">
                  TU
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-xs font-bold text-slate-900 leading-snug">TransUnion</h4>
                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-700 border border-emerald-200">
                      Unlocked ({cibilAttemptsUsed}/{MAX_BUREAU_PULLS})
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">CIBIL Report</p>
                </div>
              </div>
              <div className="text-right">
                {isCheckingCibil ? (
                  <div className="flex items-center gap-1 text-teal-600 font-bold text-xs py-1">
                    <Loader2 size={14} className="animate-spin" />
                    <span className="text-[11px]">Querying...</span>
                  </div>
                ) : (
                  <span className={`text-lg font-black ${Number(tuSummary.score) > 0 || (typeof tuSummary.score === 'string' && tuSummary.score !== 'N/A') ? 'text-teal-600' : 'text-slate-400'}`}>
                    {tuSummary.score}
                  </span>
                )}
              </div>
            </div>

            <div className="my-2">
              <CreditScoreGaugeArc score={tuSummary.score} bureauName="TransUnion (CIBIL)" isFetched={tuSummary.telecallerStatus.includes('✓')} />
            </div>

            <div className="mt-1 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
              {isCheckingCibil ? (
                <span className="text-teal-600 font-bold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-teal-600 animate-ping inline-block" />
                  <span>Connecting TransUnion...</span>
                </span>
              ) : isCibilAttemptedFailed && isCibilLocked ? (
                <span className="text-amber-700 font-bold flex items-center gap-1">
                  <AlertTriangle size={12} className="text-amber-600" />
                  <span>TransUnion Failed ({cibilAttemptsUsed}/{MAX_BUREAU_PULLS} Locked)</span>
                </span>
              ) : isCibilAttemptedPending ? (
                <span className="text-teal-700 font-bold flex items-center gap-1">
                  <Clock size={12} className="text-teal-600" />
                  <span>Pending V6 Callback ({cibilAttemptsUsed}/{MAX_BUREAU_PULLS})</span>
                </span>
              ) : (
                <span className={tuSummary.telecallerStatus.includes('✓') ? "text-teal-700 font-bold" : "text-teal-600 font-semibold"}>
                  {tuSummary.telecallerStatus.includes('✓') ? `✓ Fetched (${cibilAttemptsUsed}/${MAX_BUREAU_PULLS})` : '● Manual Check Ready (0/2)'}
                </span>
              )}
              <span className="text-slate-500 font-mono text-[10px]">
                {tuSummary.reportDate}
              </span>
            </div>
          </div>

          {/* Bureau 3: Experian - Show card ONLY if existing historical Experian data exists on this lead */}
          {hasExistingExperian && (
          <div
            onClick={() => {
              if (isCheckingExperian) return;
              setSelectedBureau('EXPERIAN');
            }}
            className={`rounded-xl border p-3.5 transition-all flex flex-col justify-between relative overflow-hidden ${
              selectedBureau === 'EXPERIAN'
                ? 'border-purple-500 bg-purple-50/30 ring-1 ring-purple-400 shadow-xs cursor-pointer'
                : 'border-slate-200/80 bg-white hover:border-slate-300 hover:bg-slate-50/50 cursor-pointer'
            }`}
            title="View existing Experian details"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg font-bold text-white text-xs shrink-0 shadow-2xs bg-gradient-to-tr from-purple-600 to-indigo-600">
                  EX
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-xs font-bold text-slate-900 leading-snug">Experian</h4>
                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-purple-100 text-purple-700 border border-purple-200">
                      Existing
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">Hunter Bureau</p>
                </div>
              </div>
              <div className="text-right">
                <span className={`text-lg font-black ${Number(experianSummary.score) > 0 || (typeof experianSummary.score === 'string' && experianSummary.score !== 'N/A') ? 'text-purple-600' : 'text-slate-400'}`}>
                  {experianSummary.score}
                </span>
              </div>
            </div>

            <div className="my-2">
              <CreditScoreGaugeArc score={experianSummary.score} bureauName="Experian" isFetched={experianSummary.telecallerStatus.includes('✓')} />
            </div>

            <div className="mt-1 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
              <span className="text-purple-700 font-bold">✓ Existing Record</span>
              <span className="text-slate-500 font-mono text-[10px]">
                {experianSummary.reportDate}
              </span>
            </div>
          </div>
          )}
        </div>

        {crifAuthChallenge && (
          <div className="mt-4 rounded-xl border border-pink-200 bg-pink-50/70 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-pink-900">CRIF Security Verification Required</h4>
                <p className="text-xs text-pink-800 mt-1 font-medium">{crifAuthChallenge.question}</p>
              </div>
              <button
                type="button"
                onClick={() => setCrifAuthChallenge(null)}
                className="text-pink-600 hover:text-pink-800 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            {crifAuthChallenge.options && crifAuthChallenge.options.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {crifAuthChallenge.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setCrifAuthAnswer(opt)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer transition-all ${
                      crifAuthAnswer === opt
                        ? 'border-pink-600 bg-pink-600 text-white shadow-xs'
                        : 'border-pink-200 bg-white text-slate-700 hover:border-pink-400'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            ) : (
              <input
                type="text"
                value={crifAuthAnswer}
                onChange={(e) => setCrifAuthAnswer(e.target.value)}
                placeholder="Enter verification answer..."
                className="w-full max-w-sm rounded-lg border border-pink-200 bg-white px-3 py-1.5 text-xs text-slate-800"
              />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isCheckingCrif || !crifAuthAnswer.trim()}
                onClick={() => handleFetchCrif({
                  report_id: crifAuthChallenge.report_id,
                  order_id: crifAuthChallenge.order_id,
                  auth_answers: crifAuthAnswer.trim()
                })}
                className="rounded-lg bg-pink-600 hover:bg-pink-700 disabled:opacity-50 text-white px-3.5 py-1.5 text-xs font-bold cursor-pointer flex items-center gap-1.5"
              >
                {isCheckingCrif ? <Loader2 size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                <span>Submit Answer & Complete CRIF Report</span>
              </button>
            </div>
          </div>
        )}

        {/* Live Bureau Action Row: CRIF & TransUnion CIBIL buttons (up to 2 manual fetches each) */}
        <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* 1. Fetch CRIF Button (Disabled after 2 attempts or post-telecaller stage) */}
            <button
              type="button"
              onClick={() => handleFetchCrif()}
              disabled={isCrifLocked || isStageLockedPaidApi || isCheckingCrif || isCheckingCibil || isAnalyzing}
              title={isCrifLocked ? `CRIF High Mark limit reached (${crifAttemptsUsed}/${MAX_BUREAU_PULLS}) for this customer.` : isStageLockedPaidApi ? "Lead moved past Telecaller review — live bureau pulls are locked." : `Fetch CRIF High Mark credit report (${crifAttemptsUsed}/${MAX_BUREAU_PULLS} used)`}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all ${
                (isCrifLocked || isStageLockedPaidApi)
                  ? 'border border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed'
                  : 'bg-gradient-to-r from-teal-600 via-teal-700 to-emerald-800 hover:brightness-110 text-white shadow-sm shadow-teal-500/20 hover:shadow-md cursor-pointer active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed'
              }`}
            >
              {isCheckingCrif ? (
                <>
                  <Loader2 size={14} className="animate-spin text-white" />
                  <span>Fetching CRIF...</span>
                </>
              ) : isCrifLocked ? (
                <>
                  <Lock size={13} className="text-slate-400" />
                  <span>{isCrifAttemptedFailed ? `CRIF Locked (${crifAttemptsUsed}/${MAX_BUREAU_PULLS})` : `✓ CRIF Locked (${crifAttemptsUsed}/${MAX_BUREAU_PULLS})`}</span>
                </>
              ) : isStageLockedPaidApi ? (
                <>
                  <Lock size={13} className="text-slate-400" />
                  <span>CRIF Locked (Stage: {normalizedLeadStage})</span>
                </>
              ) : (
                <>
                  <Zap size={14} className="text-amber-300 fill-amber-300" />
                  <span>Fetch CRIF ({crifAttemptsUsed}/{MAX_BUREAU_PULLS})</span>
                </>
              )}
            </button>

            {/* 2. Fetch TransUnion CIBIL Button (Independently unlocked, disabled after 2 attempts or post-telecaller stage) */}
            <button
              type="button"
              onClick={() => handleFetchServer2Cibil()}
              disabled={isCibilLocked || isStageLockedPaidApi || isCheckingCibil || isCheckingCrif || isAnalyzing}
              className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                (isCibilLocked || isStageLockedPaidApi)
                  ? 'border border-slate-200 bg-slate-100 text-slate-400 opacity-75 cursor-not-allowed'
                  : 'border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800 cursor-pointer active:scale-95'
              }`}
              title={
                isCibilLocked
                  ? `TransUnion CIBIL limit reached (${cibilAttemptsUsed}/${MAX_BUREAU_PULLS}) for this customer.`
                  : isStageLockedPaidApi
                    ? "Lead moved past Telecaller review — live bureau pulls are locked."
                    : `Fetch live TransUnion CIBIL report manually (${cibilAttemptsUsed}/${MAX_BUREAU_PULLS} used)`
              }
            >
              {isCheckingCibil ? (
                <>
                  <Loader2 size={13} className="animate-spin text-teal-600" />
                  <span>Fetching TransUnion CIBIL...</span>
                </>
              ) : isCibilLocked ? (
                <>
                  <Lock size={13} className="text-slate-400" />
                  <span>{isCibilAttemptedFailed ? `TransUnion Failed (${cibilAttemptsUsed}/${MAX_BUREAU_PULLS})` : `✓ TransUnion Locked (${cibilAttemptsUsed}/${MAX_BUREAU_PULLS})`}</span>
                </>
              ) : isStageLockedPaidApi ? (
                <>
                  <Lock size={13} className="text-slate-400" />
                  <span>TransUnion Locked (Stage: {normalizedLeadStage})</span>
                </>
              ) : (
                <>
                  <RefreshCw size={13} className="text-teal-600" />
                  <span>Fetch TransUnion CIBIL ({cibilAttemptsUsed}/{MAX_BUREAU_PULLS})</span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Auto-Analyze & Extract Button */}
            {!isLeadRejected && (
            <button
              type="button"
              onClick={() => handleAnalyzeReport()}
              disabled={isAnalyzing || isCheckingCibil || isCheckingCrif || isCheckingExperian}
              className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/70 hover:bg-rose-100 text-rose-700 px-3.5 py-2 text-xs font-bold transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              title="Extract & summarize bureau report"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 size={13} className="animate-spin text-rose-600" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <Sparkles size={13} className="text-amber-500" />
                  <span>Re-Analyze</span>
                </>
              )}
            </button>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. MAIN CARD: SELECTED BUREAU SCORE, ARC GAUGE & METRICS ROW              */}
      {/* ========================================================================= */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-6 shadow-xs relative">
        {/* Loading Progress Bar & Status Banner */}
        {(isCheckingCibil || isCheckingCrif || isCheckingExperian || isAnalyzing) && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-gradient-to-r from-teal-50 to-emerald-50 px-4 py-2.5 flex items-center justify-between text-xs text-rose-900 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <Loader2 size={16} className="animate-spin text-rose-600 shrink-0" />
              <span className="font-semibold">
                {isCheckingCibil
                  ? "Connecting to TransUnion CIBIL Gateway... Fetching live score & tradelines."
                  : isCheckingCrif
                  ? "Connecting to CRIF High Mark Gateway... Retrieving score & account details."
                  : isCheckingExperian
                  ? "Connecting to Experian Gateway... Retrieving Hunter Bureau score & records."
                  : "AI Intelligence analyzing report tradelines, DPD repayment history, and risk factors..."}
              </span>
            </div>
            <span className="text-[11px] font-mono font-bold text-rose-700 bg-rose-100/90 px-2.5 py-0.5 rounded-full shrink-0">
              Live Querying...
            </span>
          </div>
        )}

        {/* Card Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className={`flex h-9 w-9 items-center justify-center rounded-xl font-bold text-white text-xs shadow-2xs shrink-0 ${
              selectedBureau === 'CRIF' ? 'bg-pink-600' : selectedBureau === 'EXPERIAN' ? 'bg-purple-600' : 'bg-gradient-to-tr from-teal-600 to-emerald-700'
            }`}>
              {selectedBureau === 'CRIF' ? 'CR' : selectedBureau === 'EXPERIAN' ? 'EX' : 'TU'}
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                {bureauData.bureauName} Credit Score
              </h3>
              <p className="text-xs text-slate-500">Official Credit Bureau Verification</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {Number(bureauData.score) > 0 ? (
              <span className="rounded-full border border-rose-300 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 shadow-2xs">
                ✓ {bureauData.bureauName}: {bureauData.score}
              </span>
            ) : (
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-500 shadow-2xs">
                {bureauData.bureauName}: -1
              </span>
            )}

            {bureauData.rawResponse && (
              <button
                type="button"
                onClick={() => setShowJsonModal(true)}
                className="rounded-full border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-700 shadow-2xs flex items-center gap-1 cursor-pointer transition-colors"
                title={`Inspect ${bureauData.bureauName} Raw JSON`}
              >
                <FileText size={13} />
                <span>JSON</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleViewBureauPdf()}
              className="rounded-full border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700 shadow-2xs flex items-center gap-1 cursor-pointer transition-colors"
              title={`View / Download ${bureauData.bureauName} PDF`}
            >
              <Download size={13} />
              <span>PDF</span>
            </button>
          </div>
        </div>

        {/* 7 Key Metric Cards for Currently Selected Bureau */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pt-4">
          {/* Metric 1: Score */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              BUREAU SCORE
            </span>
            <p className="mt-1 text-base font-extrabold text-rose-600">
              {isCheckingCibil || isCheckingCrif || isCheckingExperian ? "..." : bureauData.score}
            </p>
            <p className="text-[10px] text-slate-500 font-medium mt-0.5">{bureauData.bureauName}</p>
          </div>

          {/* Metric 2: Total Accounts */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              TOTAL ACCOUNTS
            </span>
            <p className="mt-1 text-base font-extrabold text-slate-900">
              {isCheckingCibil || isCheckingCrif || isCheckingExperian ? "..." : bureauData.totalAccounts}
            </p>
            <p className="text-[10px] text-slate-500 font-medium mt-0.5">Tradelines</p>
          </div>

          {/* Metric 3: Active Accounts */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              ACTIVE ACCOUNTS
            </span>
            <p className="mt-1 text-base font-extrabold text-rose-600">
              {isCheckingCibil || isCheckingCrif || isCheckingExperian ? "..." : bureauData.activeAccounts}
            </p>
            <p className="text-[10px] text-slate-500 font-medium mt-0.5">Running Facilities</p>
          </div>

          {/* Metric 4: Closed Accounts */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              CLOSED ACCOUNTS
            </span>
            <p className="mt-1 text-base font-extrabold text-purple-600">
              {isCheckingCibil || isCheckingCrif || isCheckingExperian ? "..." : bureauData.closedAccounts}
            </p>
            <p className="text-[10px] text-slate-500 font-medium mt-0.5">Settled / Closed</p>
          </div>

          {/* Metric 5: TOTAL OVERDUE */}
          <div className={`rounded-xl border p-3 shadow-2xs ${
            bureauData.totalOverdueAmount > 0 
              ? 'border-rose-300 bg-rose-50/70' 
              : 'border-slate-200/80 bg-white'
          }`}>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              TOTAL OVERDUE
            </span>
            <p className={`mt-1 text-base font-extrabold ${
              bureauData.totalOverdueAmount > 0 ? 'text-rose-600' : 'text-slate-800'
            }`}>
              {isCheckingCibil || isCheckingCrif || isCheckingExperian ? "..." : `₹${formatINR(bureauData.totalOverdueAmount)}`}
            </p>
            <p className="text-[10px] text-slate-500 font-medium mt-0.5">
              {bureauData.overdueAccountsCount > 0 ? `${bureauData.overdueAccountsCount} overdue accounts` : 'Zero Overdue'}
            </p>
          </div>

          {/* Metric 6: Report Date */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              REPORT DATE
            </span>
            <p className="mt-1 text-xs sm:text-[13px] font-bold text-slate-800 font-mono">
              {isCheckingCibil || isCheckingCrif || isCheckingExperian ? "Fetching..." : bureauData.reportDate}
            </p>
            <p className="text-[10px] text-slate-500 font-medium mt-0.5">Query Timestamp</p>
          </div>

          {/* Metric 7: Telecaller Status */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              TELECALLER STATUS
            </span>
            <p className={`mt-1 text-xs sm:text-[13px] font-bold ${
              isCheckingCibil || isCheckingCrif || isCheckingExperian 
                ? 'text-rose-600' 
                : bureauData.telecallerStatus.includes('✓') 
                ? 'text-rose-600' 
                : 'text-slate-400'
            }`}>
              {isCheckingCibil || isCheckingCrif || isCheckingExperian ? "Querying..." : bureauData.telecallerStatus}
            </p>
            <p className="text-[10px] text-slate-500 font-medium mt-0.5">Bureau Pipeline</p>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. EXECUTIVE AI CREDIT BUREAU ANALYSIS & UNDERWRITING SUMMARY             */}
      {/* ========================================================================= */}
      <div className="overflow-hidden rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/40 via-white to-purple-50/30 p-4 sm:p-5 shadow-xs relative">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3.5 border-b border-indigo-100">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white shadow-2xs">
              <Sparkles size={16} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>AI Underwriting & Credit Intelligence Analysis</span>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                  {bureauData.bureauName}
                </span>
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Automated multi-factor risk assessment, tradeline leverage analysis, and borrower credit profile.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={`text-[11px] font-bold px-3 py-1 rounded-full border shadow-2xs flex items-center gap-1.5 ${
              bureauData.score !== 'N/A' && Number(bureauData.score) >= 700
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : bureauData.score !== 'N/A' && Number(bureauData.score) >= 650
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : bureauData.score !== 'N/A'
                ? 'border-rose-300 bg-rose-50 text-rose-800'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}>
              <span className={`w-2 h-2 rounded-full ${
                bureauData.score !== 'N/A' && Number(bureauData.score) >= 700 ? 'bg-emerald-500' : bureauData.score !== 'N/A' && Number(bureauData.score) >= 650 ? 'bg-amber-500' : bureauData.score !== 'N/A' ? 'bg-rose-500' : 'bg-slate-400'
              }`} />
              {bureauData.aiRiskFlag || bureauData.riskAssessment}
            </span>

            <button
              type="button"
              onClick={() => handleAnalyzeReport()}
              disabled={isAnalyzing || isCheckingCibil || isCheckingCrif || isCheckingExperian}
              className="rounded-xl border border-indigo-200 bg-white hover:bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 shadow-2xs flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 size={12} className="animate-spin text-indigo-600" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <Sparkles size={12} className="text-amber-500" />
                  <span>Refresh AI</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* AI Analysis Summary Content */}
        <div className="mt-4 space-y-3">
          {bureauData.aiSummary ? (
            <div className="rounded-xl border border-indigo-100 bg-white/90 p-4 shadow-2xs">
              <div className="prose prose-xs max-w-none text-xs text-slate-700 leading-relaxed font-sans space-y-2">
                {bureauData.aiSummary.split('\n\n').map((paragraph, pIdx) => {
                  if (paragraph.startsWith('### ')) {
                    return (
                      <h5 key={`p-${pIdx}`} className="text-xs font-bold text-slate-900 border-b border-slate-100 pb-1 mt-2">
                        {paragraph.replace('### ', '')}
                      </h5>
                    );
                  }
                  return (
                    <p key={`p-${pIdx}`} className="text-xs text-slate-700 whitespace-pre-line">
                      {paragraph}
                    </p>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-xl border border-indigo-100 bg-white/90 p-3.5 shadow-2xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 block mb-1">
                  1. Bureau Standing &amp; Score
                </span>
                <p className="text-xs font-semibold text-slate-800">
                  {bureauData.score !== 'N/A' ? `${bureauData.bureauName}: ${bureauData.score} (${bureauData.scoreCategory})` : 'Score evaluation pending bureau fetch'}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {bureauData.aiScoreInterpretation || (bureauData.score !== 'N/A' ? (Number(bureauData.score) >= 700 ? 'Low Default Probability' : 'Moderate Underwriting Caution') : 'Awaiting query')}
                </p>
              </div>

              <div className="rounded-xl border border-indigo-100 bg-white/90 p-3.5 shadow-2xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-purple-600 block mb-1">
                  2. Tradeline &amp; Facility Leverage
                </span>
                <p className="text-xs font-semibold text-slate-800">
                  {bureauData.totalAccounts > 0 ? `${bureauData.totalAccounts} Total Accounts • ${bureauData.activeAccounts} Active Running` : 'No active facilities detected'}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {bureauData.closedAccounts > 0 ? `${bureauData.closedAccounts} accounts successfully settled/closed` : '0 historical closed loans'}
                </p>
              </div>

              <div className="rounded-xl border border-indigo-100 bg-white/90 p-3.5 shadow-2xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 block mb-1">
                  3. Repayment &amp; DPD Reliability
                </span>
                <p className="text-xs font-semibold text-slate-800">
                  {bureauData.overdueAccountsCount > 0 ? `⚠️ ${bureauData.overdueAccountsCount} Overdue Accounts (₹${formatINR(bureauData.totalOverdueAmount)})` : '✓ Clean Repayment Track (0 Overdue)'}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Overall Track: {bureauData.dpdOverall}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. SIDE-BY-SIDE: FACTORS & DELINQUENCY ANALYSIS                           */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left Box: Factors & Interpretation */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between relative">
          {isAnalyzing && (
            <div className="absolute top-3 right-3 flex items-center gap-1 text-[11px] font-bold text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
              <Loader2 size={11} className="animate-spin text-amber-600" />
              <span>AI Analyzing...</span>
            </div>
          )}
          <div>
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <span className="text-amber-500">✨</span>
              <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                {bureauData.bureauName} Factors &amp; Interpretation
              </h4>
            </div>

            <div className="mt-3.5 space-y-1">
              <span className="text-[11px] font-bold text-slate-600 block">
                Key Factors Affecting Score
              </span>
              <p className={`text-xs text-slate-600 leading-relaxed font-medium ${isAnalyzing ? 'animate-pulse' : ''}`}>
                {isAnalyzing ? "AI Intelligence is extracting key credit score factors from tradeline history..." : bureauData.keyFactors}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-4 pt-3 border-t border-slate-100">
            <div className="rounded-xl border border-rose-100 bg-rose-50/60 p-2.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 block">
                SCORE CATEGORY
              </span>
              <span className="text-xs font-bold text-rose-800 mt-0.5 block">
                {bureauData.scoreCategory}
              </span>
            </div>

            <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-2.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block">
                RISK ASSESSMENT
              </span>
              <span className="text-xs font-bold text-blue-800 mt-0.5 block">
                {bureauData.riskAssessment}
              </span>
            </div>
          </div>
        </div>

        {/* Right Box: DPD & Delinquency Analysis */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs flex flex-col justify-between relative">
          {isAnalyzing && (
            <div className="absolute top-3 right-3 flex items-center gap-1 text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
              <Loader2 size={11} className="animate-spin text-rose-600" />
              <span>Analyzing DPD...</span>
            </div>
          )}
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="text-rose-600">📍</span>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                  DPD &amp; Delinquency Analysis ({bureauData.bureauName})
                </h4>
              </div>
              <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                bureauData.score !== 'N/A' ? 'border-teal-200 bg-teal-50 text-rose-700' : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}>
                {bureauData.score !== 'N/A' ? 'Record Logged' : 'Pending Check'}
              </span>
            </div>

            <div className="mt-3.5 rounded-xl border border-rose-200/80 bg-rose-50/40 p-3.5">
              <span className="text-xs font-bold text-rose-900 block mb-1">
                Delinquency Summary
              </span>
              <p className={`text-xs text-slate-700 leading-relaxed ${isAnalyzing ? 'animate-pulse' : ''}`}>
                {isAnalyzing ? "Reading bureau repayment history and DPD track records..." : bureauData.delinquencySummary}
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
            <span>Delinquent Facilities: <strong className="text-slate-800">{bureauData.overdueAccountsCount}</strong></span>
            <span>Current Overdue Balance: <strong className="text-rose-600">₹{bureauData.totalOverdueAmount.toLocaleString('en-IN')}</strong></span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. DPD DELINQUENCY STATUS & AGING BUCKETS (LAST 30, 60, 90, 120, OVERALL) */}
      {/* ========================================================================= */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3.5 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 shrink-0">
              <TrendingUp size={16} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                DPD Repayment Aging & Portfolio Delinquency Buckets
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time aging analysis: 30, 60, 90, 120 days DPD metrics and overall portfolio track.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500">Source:</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
              {bureauData.bureauName}
            </span>
          </div>
        </div>

        {/* 5 Prominent DPD Metric Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-4">
          {/* Card 1: Last 30 Days DPD */}
          <div className={`rounded-xl border p-3.5 flex flex-col justify-between transition-all ${
            bureauData.dpd30Days && bureauData.dpd30Days !== '0' && !bureauData.dpd30Days.toLowerCase().includes('0 dpd')
              ? 'border-amber-200 bg-amber-50/40 shadow-2xs'
              : 'border-slate-200/80 bg-slate-50/40 hover:bg-white'
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                LAST 30 DAYS DPD
              </span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold">
                30
              </span>
            </div>
            <div className="mt-2">
              <p className={`text-base sm:text-lg font-black tracking-tight ${
                bureauData.dpd30Days && bureauData.dpd30Days !== '0' && !bureauData.dpd30Days.toLowerCase().includes('0 dpd')
                  ? 'text-amber-700'
                  : 'text-rose-600'
              }`}>
                {bureauData.dpd30Days || '0 DPD'}
              </p>
              <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                {bureauData.dpd30Days && bureauData.dpd30Days !== '0' && !bureauData.dpd30Days.toLowerCase().includes('0 dpd')
                  ? 'Late payment observed'
                  : 'On-time / Clean Track'}
              </p>
            </div>
          </div>

          {/* Card 2: Last 60 Days DPD */}
          <div className={`rounded-xl border p-3.5 flex flex-col justify-between transition-all ${
            bureauData.dpd60Days && bureauData.dpd60Days !== '0' && !bureauData.dpd60Days.toLowerCase().includes('0 dpd')
              ? 'border-orange-200 bg-orange-50/40 shadow-2xs'
              : 'border-slate-200/80 bg-slate-50/40 hover:bg-white'
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                LAST 60 DAYS DPD
              </span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-orange-100 text-orange-700 text-[10px] font-bold">
                60
              </span>
            </div>
            <div className="mt-2">
              <p className={`text-base sm:text-lg font-black tracking-tight ${
                bureauData.dpd60Days && bureauData.dpd60Days !== '0' && !bureauData.dpd60Days.toLowerCase().includes('0 dpd')
                  ? 'text-orange-700'
                  : 'text-rose-600'
              }`}>
                {bureauData.dpd60Days || '0 DPD'}
              </p>
              <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                {bureauData.dpd60Days && bureauData.dpd60Days !== '0' && !bureauData.dpd60Days.toLowerCase().includes('0 dpd')
                  ? '60-day lag recorded'
                  : 'On-time / Clean Track'}
              </p>
            </div>
          </div>

          {/* Card 3: Last 90 Days DPD */}
          <div className={`rounded-xl border p-3.5 flex flex-col justify-between transition-all ${
            bureauData.dpd90Days && bureauData.dpd90Days !== '0' && !bureauData.dpd90Days.toLowerCase().includes('0 dpd')
              ? 'border-teal-200 bg-teal-50/40 shadow-2xs'
              : 'border-slate-200/80 bg-slate-50/40 hover:bg-white'
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                LAST 90 DAYS DPD
              </span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold">
                90
              </span>
            </div>
            <div className="mt-2">
              <p className={`text-base sm:text-lg font-black tracking-tight ${
                bureauData.dpd90Days && bureauData.dpd90Days !== '0' && !bureauData.dpd90Days.toLowerCase().includes('0 dpd')
                  ? 'text-rose-700'
                  : 'text-rose-600'
              }`}>
                {bureauData.dpd90Days || '0 DPD'}
              </p>
              <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                {bureauData.dpd90Days && bureauData.dpd90Days !== '0' && !bureauData.dpd90Days.toLowerCase().includes('0 dpd')
                  ? '90-day SMA-2 default'
                  : 'On-time / Clean Track'}
              </p>
            </div>
          </div>

          {/* Card 4: Last 120 Days DPD */}
          <div className={`rounded-xl border p-3.5 flex flex-col justify-between transition-all ${
            bureauData.dpd120Days && bureauData.dpd120Days !== '0' && !bureauData.dpd120Days.toLowerCase().includes('0 dpd')
              ? 'border-red-300 bg-red-50/50 shadow-2xs'
              : 'border-slate-200/80 bg-slate-50/40 hover:bg-white'
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                LAST 120 DAYS DPD
              </span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-100 text-red-700 text-[10px] font-bold">
                120
              </span>
            </div>
            <div className="mt-2">
              <p className={`text-base sm:text-lg font-black tracking-tight ${
                bureauData.dpd120Days && bureauData.dpd120Days !== '0' && !bureauData.dpd120Days.toLowerCase().includes('0 dpd')
                  ? 'text-red-700'
                  : 'text-rose-600'
              }`}>
                {bureauData.dpd120Days || '0 DPD'}
              </p>
              <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                {bureauData.dpd120Days && bureauData.dpd120Days !== '0' && !bureauData.dpd120Days.toLowerCase().includes('0 dpd')
                  ? '120-day default bucket'
                  : 'On-time / Clean Track'}
              </p>
            </div>
          </div>

          {/* Card 5: Overall DPD */}
          <div className={`col-span-2 sm:col-span-1 lg:col-span-1 rounded-xl border p-3.5 flex flex-col justify-between transition-all ${
            bureauData.dpdOverall && !bureauData.dpdOverall.includes('Clean') && !bureauData.dpdOverall.includes('0 DPD')
              ? 'border-purple-200 bg-purple-50/40 shadow-2xs'
              : 'border-rose-200/80 bg-rose-50/30'
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                OVERALL DPD
              </span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-purple-100 text-purple-700 text-[10px] font-bold">
                ALL
              </span>
            </div>
            <div className="mt-2">
              <p className={`text-xs sm:text-[13px] font-black tracking-tight leading-snug ${
                bureauData.dpdOverall && !bureauData.dpdOverall.includes('Clean') && !bureauData.dpdOverall.includes('0 DPD')
                  ? 'text-purple-800'
                  : 'text-rose-700'
              }`}>
                {bureauData.dpdOverall || '0 DPD (Clean Track)'}
              </p>
              <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                Portfolio Status
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 5. LAST 06 MONTHS DPD BREAKDOWN (LENDER WISE WITH LOAN AMOUNT & MONTH)    */}
      {/* ========================================================================= */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 shrink-0">
              <Calendar size={16} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Last 06 Months DPD Track (Lenders, Loan Amount & Month-wise)
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Itemised month-by-month repayment track for past 6 months across all institutional lenders.
              </p>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDpdFilter('ALL')}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                dpdFilter === 'ALL'
                  ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-2xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              All Records ({bureauData.dpdHistory6m.length})
            </button>
            <button
              type="button"
              onClick={() => setDpdFilter('DELINQUENT_ONLY')}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                dpdFilter === 'DELINQUENT_ONLY'
                  ? 'border-rose-500 bg-rose-50 text-rose-700 shadow-2xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Delinquent Only ({bureauData.dpdHistory6m.filter(x => x.is_overdue).length})
            </button>
          </div>
        </div>

        {/* Search Bar & Counter */}
        <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="relative flex-1 max-w-md">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search 6M history by lender, month, or facility..."
              value={dpdSearchQuery}
              onChange={(e) => setDpdSearchQuery(e.target.value)}
              className="w-full text-xs font-medium pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="text-slate-500 font-semibold">
              {filteredDpdHistory.length > 0 ? (
                <>
                  Showing <strong className="text-slate-800 font-bold">{dpdRangeStart}-{dpdRangeEnd}</strong> of <strong className="text-slate-800 font-bold">{filteredDpdHistory.length}</strong> monthly entries
                </>
              ) : (
                <>Showing 0 monthly entries</>
              )}
            </span>
          </div>
        </div>

        {/* 6-Month DPD Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[700px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th className="px-4 py-2.5 w-10">#</th>
                <th className="px-4 py-2.5">LENDER / FINANCIAL INSTITUTION</th>
                <th className="px-4 py-2.5">FACILITY TYPE</th>
                <th className="px-4 py-2.5 text-right">LOAN AMOUNT</th>
                <th className="px-4 py-2.5 text-center">MONTH / PERIOD</th>
                <th className="px-4 py-2.5 text-center">DPD STATUS</th>
                <th className="px-4 py-2.5 text-center">TRACK STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(isCheckingCibil || isCheckingCrif) ? (
                [1, 2, 3, 4].map((sIdx) => (
                  <tr key={`dpd-skel-${sIdx}`} className="animate-pulse bg-slate-50/40">
                    <td className="px-4 py-3.5"><div className="h-3 w-4 bg-slate-200 rounded"></div></td>
                    <td className="px-4 py-3.5"><div className="h-3.5 w-40 bg-slate-200 rounded"></div></td>
                    <td className="px-4 py-3.5"><div className="h-3 w-24 bg-slate-200 rounded"></div></td>
                    <td className="px-4 py-3.5 text-right"><div className="h-3.5 w-20 bg-slate-200 rounded ml-auto"></div></td>
                    <td className="px-4 py-3.5 text-center"><div className="h-3 w-16 bg-slate-200 rounded mx-auto"></div></td>
                    <td className="px-4 py-3.5 text-center"><div className="h-3 w-24 bg-slate-200 rounded mx-auto"></div></td>
                    <td className="px-4 py-3.5 text-center"><div className="h-4 w-16 bg-slate-200 rounded mx-auto"></div></td>
                  </tr>
                ))
              ) : paginatedDpdHistory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="p-3 rounded-full bg-slate-100 text-slate-400">
                        <Calendar size={22} />
                      </div>
                      <p className="text-xs font-bold text-slate-600">No 6-month DPD history records found</p>
                      <p className="text-[11px] text-slate-400 max-w-sm">
                        {bureauData.score === 'N/A' 
                          ? 'Query CIBIL or CRIF bureau above to fetch live monthly repayment records.'
                          : 'No historical monthly payment delays recorded.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedDpdHistory.map((item, index) => {
                  const isOverdue = item.is_overdue || (item.dpd && !item.dpd.includes('0 DPD') && !item.dpd.includes('Clean') && !item.dpd.includes('On-time'));
                  return (
                    <tr key={item.id || index} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                        {(dpdPage - 1) * DPD_PER_PAGE + index + 1}
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900 uppercase">
                        <div>{item.lender}</div>
                        {item.account_number && item.account_number !== 'N/A' && (
                          <div className="text-[10px] font-mono font-normal text-slate-400">
                            A/C: {item.account_number}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-block rounded-md bg-slate-100 border border-slate-200/90 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          {item.facility_type || 'Loan'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                        ₹{formatINR(item.loan_amount)}
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-[11px] font-semibold text-slate-700">
                        <div className="inline-flex items-center gap-1.5 bg-slate-100/80 px-2 py-0.5 rounded-md text-[11px]">
                          <Calendar size={11} className="text-slate-400" />
                          <span>{item.month}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {isOverdue ? (
                          <span className="inline-block rounded-md bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[10px] font-bold text-rose-700">
                            {item.dpd}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-600 font-bold text-[11px]">
                            <CheckCircle2 size={12} className="text-rose-500" />
                            <span>{item.dpd || '0 DPD (On-time)'}</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {isOverdue ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            <span>⚠️</span>
                            <span>DELINQUENT</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            <span>✓</span>
                            <span>ON-TIME</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {totalDpdPages > 1 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-5 py-3 border-t border-slate-100 bg-slate-50/60">
            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
              <span>
                Page <strong className="text-slate-800 font-bold">{dpdPage}</strong> of <strong className="text-slate-800 font-bold">{totalDpdPages}</strong>
              </span>
              <span className="text-slate-300">•</span>
              <span>
                Showing <strong className="text-slate-800 font-bold">{dpdRangeStart}-{dpdRangeEnd}</strong> of <strong className="text-slate-800 font-bold">{filteredDpdHistory.length}</strong>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {/* First Page */}
              <button
                type="button"
                onClick={() => setDpdPage(1)}
                disabled={dpdPage === 1}
                title="First Page"
                className="p-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ChevronsLeft size={14} />
              </button>

              {/* Prev Page */}
              <button
                type="button"
                onClick={() => setDpdPage(p => Math.max(1, p - 1))}
                disabled={dpdPage === 1}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ChevronLeft size={14} />
                <span className="hidden sm:inline">Prev</span>
              </button>

              {/* Page Number Pills */}
              {getPageNumbers(dpdPage, totalDpdPages).map((p, idx) => {
                if (typeof p === 'string') {
                  return (
                    <span key={`dpd-ellipsis-${idx}`} className="px-1 text-xs text-slate-400 font-bold select-none">
                      ...
                    </span>
                  );
                }
                return (
                  <button
                    key={`dpd-page-${p}`}
                    type="button"
                    onClick={() => setDpdPage(p)}
                    className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      p === dpdPage
                        ? "bg-rose-600 text-white shadow-2xs"
                        : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {p}
                  </button>
                );
              })}

              {/* Next Page */}
              <button
                type="button"
                onClick={() => setDpdPage(p => Math.min(totalDpdPages, p + 1))}
                disabled={dpdPage === totalDpdPages}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight size={14} />
              </button>

              {/* Last Page */}
              <button
                type="button"
                onClick={() => setDpdPage(totalDpdPages)}
                disabled={dpdPage === totalDpdPages}
                title="Last Page"
                className="p-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ChevronsRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 6. CREDIT FACILITY PORTFOLIO & TRADELINES TABLE                           */}
      {/* ========================================================================= */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
        {/* Header & Filter Tabs */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 shrink-0">
              <FileText size={16} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Credit Facility Portfolio & Tradelines ({bureauData.bureauName})
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Itemised active running loans, settled accounts, lenders, sanction amounts, and repayment records.
              </p>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterTab('ACTIVE')}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                filterTab === 'ACTIVE'
                  ? 'border-rose-500 bg-rose-50 text-rose-700 shadow-2xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Active Loans {bureauData.activeAccounts}
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('CLOSED')}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                filterTab === 'CLOSED'
                  ? 'border-purple-500 bg-purple-50 text-purple-700 shadow-2xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Closed Accounts {bureauData.closedAccounts}
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('ALL')}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                filterTab === 'ALL'
                  ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-2xs'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              All Tradelines {bureauData.totalAccounts}
            </button>
          </div>
        </div>

        {/* Search Bar, Facility Filter Dropdown & Stats Header */}
        <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 max-w-2xl">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search by lender, loan type, status, or DPD..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full text-xs font-medium pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>

            {/* Facility Filter Dropdown */}
            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 shadow-2xs shrink-0">
              <Filter size={13} className="text-teal-600 shrink-0" />
              <span className="text-[10px] font-bold uppercase text-slate-400">Facility:</span>
              <select
                value={selectedFacility}
                onChange={(e) => {
                  setSelectedFacility(e.target.value);
                  setTradelinePage(1);
                }}
                className="bg-transparent font-bold text-slate-800 outline-none text-xs cursor-pointer max-w-[190px] truncate"
              >
                <option value="ALL">All Facilities ({bureauData.tradelines.length})</option>
                {availableFacilities.map(f => (
                  <option key={f.name} value={f.name}>
                    {f.name} ({f.count})
                  </option>
                ))}
              </select>
              {selectedFacility !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFacility('ALL');
                    setTradelinePage(1);
                  }}
                  className="ml-1 text-[10px] font-black text-rose-600 hover:text-rose-800 cursor-pointer"
                  title="Clear facility filter"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs shrink-0">
            <span className="text-slate-500 font-semibold">
              {filteredTradelines.length > 0 ? (
                <>
                  Showing <strong className="text-slate-800 font-bold">{tradelineRangeStart}-{tradelineRangeEnd}</strong> of <strong className="text-slate-800 font-bold">{filteredTradelines.length}</strong> facilities
                  {selectedFacility !== 'ALL' && (
                    <span className="ml-1.5 px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 font-bold text-[10px] border border-teal-200">
                      {selectedFacility}
                    </span>
                  )}
                </>
              ) : (
                <>Showing 0 facilities</>
              )}
            </span>
            {bureauData.overdueAccountsCount > 0 ? (
              <span className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-0.5 font-bold text-rose-700 text-[11px] flex items-center gap-1">
                <span>⚠️</span>
                <span>{bureauData.overdueAccountsCount} Overdue Accounts Logged</span>
              </span>
            ) : (
              <span className="rounded-md border border-teal-200 bg-teal-50 px-2.5 py-0.5 font-bold text-teal-700 text-[11px] flex items-center gap-1">
                <span>✓</span>
                <span>Clean Repayment Track</span>
              </span>
            )}
          </div>
        </div>

        {/* Quick Facility Filter Chips Bar */}
        {availableFacilities.length > 1 && (
          <div className="px-4 py-2 bg-slate-50/50 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs">
            <span className="text-[10px] font-bold text-slate-400 uppercase shrink-0 mr-1 flex items-center gap-1">
              <CreditCard size={11} className="text-slate-400" /> Quick Facility:
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedFacility('ALL');
                setTradelinePage(1);
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all shrink-0 cursor-pointer ${
                selectedFacility === 'ALL'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              All ({bureauData.tradelines.length})
            </button>
            {availableFacilities.map(f => (
              <button
                key={f.name}
                type="button"
                onClick={() => {
                  setSelectedFacility(f.name === selectedFacility ? 'ALL' : f.name);
                  setTradelinePage(1);
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all shrink-0 cursor-pointer flex items-center gap-1 ${
                  selectedFacility.toLowerCase() === f.name.toLowerCase()
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-teal-50 hover:text-teal-800'
                }`}
              >
                <span>{f.name}</span>
                <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-black ${
                  selectedFacility.toLowerCase() === f.name.toLowerCase() ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}>
                  {f.count}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Table View */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th className="px-4 py-2.5 w-10">#</th>
                <th className="px-4 py-2.5">LENDER / FINANCIAL INSTITUTION</th>
                <th className="px-4 py-2.5">FACILITY TYPE</th>
                <th className="px-4 py-2.5 text-right">SANCTIONED / BAL</th>
                <th className="px-4 py-2.5 text-right text-rose-700">OVERDUE AMT</th>
                <th className="px-4 py-2.5 text-center">REPORTED / DATE</th>
                <th className="px-4 py-2.5 text-center">REPAYMENT / DPD</th>
                <th className="px-4 py-2.5 text-center">STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(isCheckingCibil || isCheckingCrif) ? (
                [1, 2, 3, 4].map((skeletonIdx) => (
                  <tr key={`skeleton-${skeletonIdx}`} className="animate-pulse bg-slate-50/40">
                    <td className="px-4 py-3.5"><div className="h-3 w-4 bg-slate-200 rounded"></div></td>
                    <td className="px-4 py-3.5"><div className="h-3.5 w-40 bg-slate-200 rounded"></div></td>
                    <td className="px-4 py-3.5"><div className="h-3 w-24 bg-slate-200 rounded"></div></td>
                    <td className="px-4 py-3.5 text-right"><div className="h-3.5 w-20 bg-slate-200 rounded ml-auto"></div></td>
                    <td className="px-4 py-3.5 text-right"><div className="h-3.5 w-16 bg-slate-200 rounded ml-auto"></div></td>
                    <td className="px-4 py-3.5 text-center"><div className="h-3 w-16 bg-slate-200 rounded mx-auto"></div></td>
                    <td className="px-4 py-3.5 text-center"><div className="h-3 w-24 bg-slate-200 rounded mx-auto"></div></td>
                    <td className="px-4 py-3.5 text-center"><div className="h-4 w-16 bg-slate-200 rounded mx-auto"></div></td>
                  </tr>
                ))
              ) : paginatedTradelines.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <div className="p-3 rounded-full bg-slate-100 text-slate-400">
                        <FileText size={24} />
                      </div>
                      <p className="text-xs font-bold text-slate-600">No tradelines found in {bureauData.bureauName} report</p>
                      <p className="text-[11px] text-slate-400 max-w-sm">
                        {bureauData.score === 'N/A' 
                          ? 'This bureau report has not been queried yet. Click "Fetch TransUnion CIBIL" or "Fetch CRIF" above to query live records.'
                          : 'No itemised credit facilities were reported in the JSON payload.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedTradelines.map((item, index) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                      {(tradelinePage - 1) * TRADELINE_PER_PAGE + index + 1}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900 uppercase">
                      <div>{item.lender}</div>
                      {item.accountNumber && item.accountNumber !== 'N/A' && (
                        <div className="text-[10px] font-mono font-normal text-slate-400">
                          A/C: {item.accountNumber}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-block rounded-md bg-slate-100 border border-slate-200/90 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {item.facilityType}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-slate-900">
                      <div>₹{formatINR(item.sanctionedAmount)}</div>
                      <div className="text-[10px] font-normal text-slate-400 font-mono">
                        Bal: ₹{formatINR(item.balanceAmount || 0)}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      {item.isOverdue ? (
                        <span className="inline-block rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-xs font-bold text-rose-700">
                          ₹{formatINR(item.overdueAmount)}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-xs font-normal">₹0</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-[11px] text-slate-500">
                      {item.reportedDate}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {item.isOverdue ? (
                        <span className="inline-block rounded-md bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[10px] font-bold text-rose-700">
                          {item.repaymentDpd}
                        </span>
                      ) : (
                        <span className="font-semibold text-rose-600 text-[11px]">
                          {item.repaymentDpd}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {item.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                          <span>✓</span>
                          <span>ACTIVE</span>
                        </span>
                      ) : (
                        <span className="inline-block rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          CLOSED
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {totalTradelinePages > 1 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-5 py-3 border-t border-slate-100 bg-slate-50/60">
            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
              <span>
                Page <strong className="text-slate-800 font-bold">{tradelinePage}</strong> of <strong className="text-slate-800 font-bold">{totalTradelinePages}</strong>
              </span>
              <span className="text-slate-300">•</span>
              <span>
                Showing <strong className="text-slate-800 font-bold">{tradelineRangeStart}-{tradelineRangeEnd}</strong> of <strong className="text-slate-800 font-bold">{filteredTradelines.length}</strong>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {/* First Page */}
              <button
                type="button"
                onClick={() => setTradelinePage(1)}
                disabled={tradelinePage === 1}
                title="First Page"
                className="p-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ChevronsLeft size={14} />
              </button>

              {/* Prev Page */}
              <button
                type="button"
                onClick={() => setTradelinePage(p => Math.max(1, p - 1))}
                disabled={tradelinePage === 1}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ChevronLeft size={14} />
                <span className="hidden sm:inline">Prev</span>
              </button>

              {/* Page Number Pills */}
              {getPageNumbers(tradelinePage, totalTradelinePages).map((p, idx) => {
                if (typeof p === 'string') {
                  return (
                    <span key={`tl-ellipsis-${idx}`} className="px-1 text-xs text-slate-400 font-bold select-none">
                      ...
                    </span>
                  );
                }
                return (
                  <button
                    key={`tl-page-${p}`}
                    type="button"
                    onClick={() => setTradelinePage(p)}
                    className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      p === tradelinePage
                        ? "bg-blue-600 text-white shadow-2xs"
                        : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {p}
                  </button>
                );
              })}

              {/* Next Page */}
              <button
                type="button"
                onClick={() => setTradelinePage(p => Math.min(totalTradelinePages, p + 1))}
                disabled={tradelinePage === totalTradelinePages}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight size={14} />
              </button>

              {/* Last Page */}
              <button
                type="button"
                onClick={() => setTradelinePage(totalTradelinePages)}
                disabled={tradelinePage === totalTradelinePages}
                title="Last Page"
                className="p-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ChevronsRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Raw JSON Inspection Modal */}
      {showJsonModal && bureauData.rawResponse && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => setShowJsonModal(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[85vh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2.5">
                <FileText size={16} className="text-indigo-600" />
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    {bureauData.bureauName} Bureau JSON Payload
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Lead #{loan?.lead_number || loan?.id} • Score: {bureauData.score} • Accounts: {bureauData.totalAccounts}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      navigator.clipboard.writeText(JSON.stringify(bureauData.rawResponse, null, 2));
                      toast.success("Bureau JSON copied to clipboard!");
                    } catch {
                      toast.error("Unable to copy JSON");
                    }
                  }}
                  className="rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 text-xs font-bold text-indigo-700 cursor-pointer transition-colors"
                >
                  Copy JSON
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([JSON.stringify(bureauData.rawResponse, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${selectedBureau.toLowerCase()}_lead_${loan?.id || 'report'}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Download size={12} />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowJsonModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer transition-colors"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-950 p-4">
              <pre className="text-[11px] leading-relaxed font-mono text-emerald-300 whitespace-pre-wrap break-words">
                {JSON.stringify(bureauData.rawResponse, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
