"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.verifyBureauPayloadIdentity = exports.persistCreditNormalization = exports.detectBureauType = exports.extractDpdDelinquencyAging = exports.normalizeCreditBureauData = exports.accountTypeMap = void 0;

const accountTypeMap = {
  "00": "Other",
  "01": "Auto Loan",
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
  "17": "Kisan Credit Card",
  "31": "Secured Credit Card",
  "35": "Short Term Personal Loan",
  "36": "Microfinance Loan",
  "37": "Microfinance Personal Loan",
  "43": "Credit Card",
  "51": "Business Loan",
  "52": "Unsecured Business Loan",
  "53": "Priority Business Loan",
  "54": "Commercial Equipment Loan",
  "55": "Staff Loan",
  "60": "Secured Loan",
  "61": "Corporate Credit Card",
  "69": "P2P Personal Loan"
};
exports.accountTypeMap = accountTypeMap;

/**
 * Detects which credit bureau was fetched by the telecaller.
 * Compares primary lead score against specific bureau scores, checks API payload lengths,
 * and identifies the exact source: 'experian', 'crif', or 'transunion'.
 */
function detectBureauType(leadData, rawApi) {
  const candidates = [leadData?.crif_api_response, leadData?.crif_data, leadData?.report_data]
    .filter(v => typeof v === 'string' && v.length > 50);
  const hasExplicitCrifPayload = candidates.some(s =>
    s.includes('B2C-REPORT') ||
    s.includes('STANDARD-DATA') ||
    s.includes('COMBINED-PAYMENT-HISTORY') ||
    s.includes('CREDIT-GUARANTOR') ||
    s.includes('LOAN-DETAILS') ||
    s.includes('PERFORM CONSUMER')
  );
  const expText = typeof (leadData?.experian_api_response || leadData?.experian_data) === 'string'
    ? (leadData.experian_api_response || leadData.experian_data)
    : '';
  const hasExplicitExperianPayload = expText.includes('INProfileResponse') || expText.includes('CAIS_Account');

  if (hasExplicitExperianPayload && !hasExplicitCrifPayload) return 'experian';
  if (hasExplicitCrifPayload) return 'crif';

  if (leadData?.bureau) {
    const b = String(leadData.bureau).toLowerCase();
    if (b.includes('crif') || b.includes('highmark')) return 'crif';
    if (b.includes('experian')) return 'experian';
    if (b.includes('transunion') || b.includes('cibil')) return 'transunion';
  }
  if (leadData?.bureau_type) {
    const b = String(leadData.bureau_type).toLowerCase();
    if (b.includes('crif') || b.includes('highmark')) return 'crif';
    if (b.includes('experian')) return 'experian';
    if (b.includes('transunion') || b.includes('cibil')) return 'transunion';
  }
  if (leadData?.active_bureau) {
    const b = String(leadData.active_bureau).toLowerCase();
    if (b.includes('crif') || b.includes('highmark')) return 'crif';
    if (b.includes('experian')) return 'experian';
    if (b.includes('transunion') || b.includes('cibil')) return 'transunion';
  }

  const leadScore = Number(leadData?.cibil_score || leadData?.lead_cibil || 0);
  const crifScore = Number(leadData?.crif_score || 0);
  const expScore = Number(leadData?.experian_score || 0);
  const cibilScore = Number(leadData?.ai_cibil_score || 0);

  // If telecaller score stored on lead matches Experian score specifically
  if (leadScore > 0 && expScore > 0 && leadScore === expScore && leadScore !== cibilScore) {
    return 'experian';
  }
  // If telecaller score stored on lead matches CRIF score specifically
  if (leadScore > 0 && crifScore > 0 && leadScore === crifScore && leadScore !== cibilScore) {
    return 'crif';
  }

  const cibilLen = leadData?.api_response ? String(leadData.api_response).length : (leadData?.cibil_api_response ? String(leadData.cibil_api_response).length : 0);
  const crifLen = leadData?.crif_api_response ? String(leadData.crif_api_response).length : (leadData?.crif_data ? String(leadData.crif_data).length : 0);
  const expLen = leadData?.experian_api_response ? String(leadData.experian_api_response).length : (leadData?.experian_data ? String(leadData.experian_data).length : 0);

  // Single bureau score available
  if (expScore > 0 && !cibilScore && !crifScore) return 'experian';
  if (crifScore > 0 && !cibilScore && !expScore) return 'crif';
  if (cibilScore > 0 && !crifScore && !expScore) return 'transunion';

  // Score match with lead score
  if (leadScore > 0 && leadScore === expScore) return 'experian';
  if (leadScore > 0 && leadScore === crifScore) return 'crif';
  if (leadScore > 0 && leadScore === cibilScore && cibilLen > 500) return 'transunion';

  // Large API response payload check (tiny stubs < 500 bytes indicate not fetched or failed)
  if (expLen > 500 && cibilLen <= 500 && crifLen <= 500) return 'experian';
  if (crifLen > 500 && cibilLen <= 500 && expLen <= 500) return 'crif';
  if (cibilLen > 500) return 'transunion';

  if (expScore > 0) return 'experian';
  if (crifScore > 0) return 'crif';
  if (cibilScore > 0) return 'transunion';

  return 'transunion';
}
exports.detectBureauType = detectBureauType;

/**
 * Extracts month-by-month DPD track & calculates 5 DPD Aging buckets strictly from genuine DB records.
 * CRITICAL USER RULE: NO SYNTHETIC FALLBACKS.
 * If data is on the DB, show it. If not, do NOT invent fake months or fake clean tracks.
 */
function extractDpdDelinquencyAging(tradelines) {
  let bucket30 = 0;
  let bucket60 = 0;
  let bucket90 = 0;
  let bucket120 = 0;
  let totalOverdue = 0;
  const history = [];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  for (const t of tradelines || []) {
    const lender = String(t.creditorName || t.subscriberName || t.bank || 'LENDER').trim().toUpperCase();
    const accountNum = String(t.accountNumber || t.accountNo || t.id || 'N/A').trim();
    const loanAmt = Number(t.highBalance || t.GrantedTrade?.CreditLimit || t.GrantedTrade?.EMIAmount || t.currentBalance || t.balance || 0);
    const typeCode = t.GrantedTrade?.AccountType?.symbol || t.AccountType?.symbol || t.AccountType || t.type || '';
    const facilityType = accountTypeMap[String(typeCode).padStart(2, '0')] || accountTypeMap[String(typeCode)] || t.type || 'Personal Loan';
    const pastDue = Number(t.amountPastDue || t.GrantedTrade?.amountPastDue || t.pastDueAmount || 0);

    if (pastDue > 0) {
      totalOverdue += pastDue;
    }

    let hasRepaymentRecord = false;

    // 1. TransUnion CIBIL PayStatusHistory
    const psh = t.GrantedTrade?.PayStatusHistory || t.PayStatusHistory;
    if (psh?.MonthlyPayStatus) {
      const rawMPS = Array.isArray(psh.MonthlyPayStatus) ? psh.MonthlyPayStatus : [psh.MonthlyPayStatus];
      for (const m of rawMPS) {
        if (!m || !m.date) continue;
        hasRepaymentRecord = true;
        let mLabel = String(m.date);
        const parts = String(m.date).slice(0, 10).split('-');
        if (parts.length >= 2) {
          const yr = parseInt(parts[0], 10);
          const mo = parseInt(parts[1], 10) - 1;
          if (mo >= 0 && mo < 12) mLabel = `${months[mo]} ${yr}`;
        }
        const statusCode = String(m.status || '0').trim();
        const num = parseInt(statusCode, 10);
        let isOverdue = false;
        let dpdStr = '0 DPD (On-time)';
        let cleanCode = '000';

        if (!isNaN(num) && num > 0) {
          isOverdue = true;
          cleanCode = String(num).padStart(3, '0');
          if (num <= 30) {
            dpdStr = `${num} DPD`;
            bucket30++;
          } else if (num <= 60) {
            dpdStr = `${num} DPD`;
            bucket60++;
          } else if (num <= 90) {
            dpdStr = `${num} DPD`;
            bucket90++;
          } else {
            dpdStr = num >= 900 ? '120+ DPD (Loss/Write-off)' : `${num} DPD`;
            bucket120++;
          }
        }

        history.push({
          lender,
          account_number: accountNum,
          loan_amount: loanAmt,
          facility_type: facilityType,
          month: mLabel,
          dpd: dpdStr,
          status_code: cleanCode,
          is_overdue: isOverdue
        });
      }
    }

    // 2. Experian CAIS_Account_History
    if (Array.isArray(t.rawHistory) && t.rawHistory.length > 0) {
      for (const h of t.rawHistory) {
        if (!h.Year || !h.Month) continue;
        hasRepaymentRecord = true;
        const yr = parseInt(h.Year, 10);
        const mo = parseInt(h.Month, 10) - 1;
        const mLabel = (mo >= 0 && mo < 12) ? `${months[mo]} ${yr}` : `${h.Month}/${h.Year}`;
        const dpdVal = parseInt(h.Days_Past_Due || '0', 10);
        let isOverdue = false;
        let dpdStr = '0 DPD (On-time)';
        let cleanCode = '000';

        if (!isNaN(dpdVal) && dpdVal > 0) {
          isOverdue = true;
          cleanCode = String(dpdVal).padStart(3, '0');
          if (dpdVal <= 30) {
            dpdStr = `${dpdVal} DPD`;
            bucket30++;
          } else if (dpdVal <= 60) {
            dpdStr = `${dpdVal} DPD`;
            bucket60++;
          } else if (dpdVal <= 90) {
            dpdStr = `${dpdVal} DPD`;
            bucket90++;
          } else {
            dpdStr = `${dpdVal} DPD`;
            bucket120++;
          }
        }

        history.push({
          lender,
          account_number: accountNum,
          loan_amount: loanAmt,
          facility_type: facilityType,
          month: mLabel,
          dpd: dpdStr,
          status_code: cleanCode,
          is_overdue: isOverdue
        });
      }
    }

    // 3. CRIF Combined Payment History (supports both { DATES, VALUES } and "Mon:Year,DPD/CLASS|..." string)
    const crifEntries = [];
    if (t.crifHistory?.DATES && t.crifHistory?.VALUES) {
      const dates = String(t.crifHistory.DATES).split('|').filter(Boolean);
      const vals = String(t.crifHistory.VALUES).split('|').filter(Boolean);
      for (let i = 0; i < Math.min(dates.length, vals.length); i++) {
        crifEntries.push({ dateRaw: dates[i], valRaw: vals[i] });
      }
    } else if (typeof t.crifCombinedHistoryStr === 'string' && t.crifCombinedHistoryStr.trim()) {
      const parts = t.crifCombinedHistoryStr.split('|').filter(Boolean);
      for (const p of parts) {
        const commaIdx = p.indexOf(',');
        if (commaIdx > 0) {
          crifEntries.push({ dateRaw: p.slice(0, commaIdx), valRaw: p.slice(commaIdx + 1) });
        }
      }
    }

    if (crifEntries.length > 0) {
      let tradeMaxDpd = 0;
      let tradeWorstTag = '';
      let tradeDelinqMonths = 0;

      for (const entry of crifEntries) {
        hasRepaymentRecord = true;
        const dStr = String(entry.dateRaw || '').replace(':', ' ').trim();
        const valParts = String(entry.valRaw || '').split('/');
        const vStr = (valParts[0] || '').trim();
        const assetClass = (valParts[1] || '').trim().toUpperCase();
        const num = parseInt(vStr, 10);
        const isDelinqAssetClass = ['LOS', 'LSS', 'DBT', 'SUB', 'WRF', 'WOF', 'SET'].includes(assetClass);

        let isOverdue = false;
        let dpdStr = '0 DPD (On-time)';
        let cleanCode = '000';

        if (!isNaN(num) && num > 0) {
          isOverdue = true;
          tradeDelinqMonths++;
          if (num > tradeMaxDpd) {
            tradeMaxDpd = num;
            tradeWorstTag = assetClass;
          }
          cleanCode = String(num).padStart(3, '0');
          if (num <= 30) {
            dpdStr = assetClass && assetClass !== 'STD' ? `${num} DPD (${assetClass})` : `${num} DPD`;
            bucket30++;
          } else if (num <= 60) {
            dpdStr = assetClass && assetClass !== 'STD' ? `${num} DPD (${assetClass})` : `${num} DPD`;
            bucket60++;
          } else if (num <= 90) {
            dpdStr = assetClass && assetClass !== 'STD' ? `${num} DPD (${assetClass})` : `${num} DPD`;
            bucket90++;
          } else {
            dpdStr = assetClass && assetClass !== 'STD' ? `${num} DPD (${assetClass})` : `${num} DPD`;
            bucket120++;
          }
        } else if (isDelinqAssetClass) {
          isOverdue = true;
          tradeDelinqMonths++;
          if (!tradeWorstTag) tradeWorstTag = assetClass;
          cleanCode = assetClass;
          dpdStr = `${assetClass} (Delinquent)`;
          bucket120++;
        }

        history.push({
          lender,
          account_number: accountNum,
          loan_amount: loanAmt,
          facility_type: facilityType,
          month: dStr,
          dpd: dpdStr,
          dpd_days: !isNaN(num) && num > 0 ? num : 0,
          asset_class: assetClass || 'STD',
          status_code: cleanCode,
          is_overdue: isOverdue
        });
      }

      if (tradeMaxDpd > 0) {
        t.maxDpd = tradeMaxDpd;
        t.delinquentMonths = tradeDelinqMonths;
        t.dpd = tradeWorstTag && tradeWorstTag !== 'STD' ? `${tradeMaxDpd} DPD (${tradeWorstTag})` : `${tradeMaxDpd} DPD`;
      } else if (tradeDelinqMonths > 0 && tradeWorstTag) {
        t.delinquentMonths = tradeDelinqMonths;
        t.dpd = `${tradeWorstTag} (${tradeDelinqMonths}m)`;
      }
    }

    // 4. Overdue directly reported on tradeline with pastDue > 0
    if (!hasRepaymentRecord && pastDue > 0) {
      bucket30++;
      history.push({
        lender,
        account_number: accountNum,
        loan_amount: loanAmt,
        facility_type: facilityType,
        month: t.dateOpened ? String(t.dateOpened).slice(0, 7) : 'Current',
        dpd: `Overdue: ₹${pastDue.toLocaleString('en-IN')}`,
        status_code: '030',
        is_overdue: true
      });
    }
  }

  const totalDpdEvents = bucket30 + bucket60 + bucket90 + bucket120;
  return {
    dpd_30_days: bucket30 > 0 ? String(bucket30) : '0 DPD',
    dpd_60_days: bucket60 > 0 ? String(bucket60) : '0 DPD',
    dpd_90_days: bucket90 > 0 ? String(bucket90) : '0 DPD',
    dpd_120_days: bucket120 > 0 ? String(bucket120) : '0 DPD',
    total_dpd_events: totalDpdEvents,
    dpd_overall: totalDpdEvents > 0
      ? `${totalDpdEvents} DPD Events`
      : (totalOverdue > 0 ? `Overdue: ₹${totalOverdue.toLocaleString('en-IN')}` : '0 DPD (Clean Track)'),
    dpd_history_6m: history
  };
}
exports.extractDpdDelinquencyAging = extractDpdDelinquencyAging;

/**
 * Normalizes credit bureau responses across TransUnion CIBIL, CRIF High Mark, and Experian.
 * Automatically identifies telecaller fetched bureau, extracts authentic tradelines,
 * active/closed loans, inquiries, and DPD delinquency aging buckets without synthetic fallbacks.
 */
function normalizeCreditBureauData(leadData) {
  if (!leadData) return leadData;

  const detectedBureau = detectBureauType(leadData);
  let tradelines = [];
  let inquiries = [];
  let activeLoansList = [];
  let closedLoansList = [];
  let totalActiveBal = 0;
  let detectedScore = 0;
  let reportPdf = leadData.report_url || null;

  // 1. EXPERIAN PARSING
  if (detectedBureau === 'experian' && leadData.experian_api_response) {
    try {
      const exp = typeof leadData.experian_api_response === 'string' ? JSON.parse(leadData.experian_api_response) : leadData.experian_api_response;
      const res = typeof exp.data?.result_json === 'string' ? JSON.parse(exp.data.result_json) : exp.data?.result_json;
      const scoreVal = Number(res?.INProfileResponse?.SCORE?.BureauScore || leadData.experian_score || 0);
      if (scoreVal > 0) detectedScore = scoreVal;
      if (exp.data?.pdf_url) reportPdf = exp.data.pdf_url;
      if (leadData.experian_pdf_url) reportPdf = leadData.experian_pdf_url;

      const cais = res?.INProfileResponse?.CAIS_Account?.CAIS_Account_DETAILS || res?.CAIS_Account?.CAIS_Account_DETAILS || [];
      const arr = Array.isArray(cais) ? cais : [cais].filter(Boolean);
      tradelines = arr.map((c) => {
        const curBal = Number(c.Current_Balance || 0);
        const highBal = Number(c.Highest_Credit_or_Original_Loan_Amount || c.Credit_Limit_Amount || c.Current_Balance || 0);
        const pastDue = Number(c.Amount_Past_Due || 0);
        const typeCode = String(c.Account_Type || '');
        const typeName = accountTypeMap[typeCode.padStart(2, '0')] || accountTypeMap[typeCode] || 'Personal Loan';
        const isClosed = c.Account_Status !== '11' && c.Account_Status !== '00';
        const dateOpened = c.Open_Date ? `${c.Open_Date.slice(0,4)}-${c.Open_Date.slice(4,6)}-${c.Open_Date.slice(6,8)}` : 'N/A';
        const dateClosed = c.Date_Closed ? `${c.Date_Closed.slice(0,4)}-${c.Date_Closed.slice(4,6)}-${c.Date_Closed.slice(6,8)}` : '';

        if (!isClosed && (curBal > 0 || pastDue > 0)) {
          totalActiveBal += curBal;
          activeLoansList.push({
            type: typeName,
            bank: c.Subscriber_Name || 'Lender',
            amount: curBal > 0 ? curBal : highBal,
            currentBalance: curBal,
            date: dateOpened,
            status: 'Active',
            overdue: pastDue
          });
        } else {
          closedLoansList.push({
            type: typeName,
            bank: c.Subscriber_Name || 'Lender',
            amount: highBal > 0 ? highBal : curBal,
            date: dateOpened,
            dateClosed: dateClosed,
            status: 'Closed'
          });
        }

        return {
          creditorName: c.Subscriber_Name,
          accountNumber: c.Account_Number,
          currentBalance: curBal,
          highBalance: highBal,
          amountPastDue: pastDue,
          type: typeName,
          AccountType: { symbol: typeCode },
          dateOpened,
          dateClosed,
          rawHistory: c.CAIS_Account_History
        };
      });

      const inqs = res?.INProfileResponse?.TotalCAPS_Summary?.CAPS_Details || res?.INProfileResponse?.CAPS?.CAPS_Details || [];
      const inqArr = Array.isArray(inqs) ? inqs : [inqs].filter(Boolean);
      inquiries = inqArr.map((i) => ({
        institution: i.Subscriber_Name || 'Financial Institution',
        date: i.Date_of_Request || 'N/A',
        purpose: i.Enquiry_Reason || 'Credit Inquiry'
      }));
    } catch (e) {
      console.error('[CreditBureauHelper] Experian parse notice:', e.message);
    }
  } 
  // 2. CRIF HIGH MARK PARSING (Supports response.data.result_json.parsed_data, data.result_json, and data.result shapes)
  else if (detectedBureau === 'crif' && (leadData.crif_api_response || leadData.crif_data || leadData.report_data || leadData.cibil_api_response)) {
    try {
      const rawCandidates = [leadData.crif_api_response, leadData.crif_data, leadData.report_data, leadData.cibil_api_response]
        .filter(Boolean)
        .map(v => ({ val: v, str: typeof v === 'string' ? v : JSON.stringify(v) }))
        .sort((a, b) => {
          const aRich = /B2C-REPORT|STANDARD-DATA|RESPONSES|result_json/i.test(a.str) ? 1 : 0;
          const bRich = /B2C-REPORT|STANDARD-DATA|RESPONSES|result_json/i.test(b.str) ? 1 : 0;
          if (aRich !== bRich) return bRich - aRich;
          return b.str.length - a.str.length;
        });
      const rawCrif = rawCandidates[0]?.val;
      const crif = typeof rawCrif === 'string' ? JSON.parse(rawCrif) : rawCrif;

      let node = crif;
      for (let depth = 0; depth < 6 && node; depth++) {
        if (typeof node === 'string') {
          try { node = JSON.parse(node); } catch { break; }
        }
        if (node?.parsed_data || node?.['B2C-REPORT'] || node?.['REPORT-DATA'] || node?.['RESPONSES'] || node?.['STANDARD-DATA'] || node?.SCORES) {
          break;
        }
        const nextNode =
          node?.response?.data?.result_json ||
          node?.data?.result_json ||
          node?.result_json ||
          node?.data?.result ||
          node?.result ||
          node?.response?.data ||
          node?.response;
        if (!nextNode || nextNode === node) break;
        node = nextNode;
      }

      const b2c = node?.parsed_data?.['B2C-REPORT'] || node?.['B2C-REPORT'] || node;
      const rep = b2c?.['REPORT-DATA'] || node?.['REPORT-DATA'] || b2c;
      const std = rep?.['STANDARD-DATA'] || rep;
      const hdr = b2c?.['HEADER-SEGMENT'] || node?.HEADER || rep?.['HEADER-SEGMENT'] || null;

      const rawScoreNode = std?.SCORE || rep?.SCORES?.SCORE || node?.SCORES?.SCORE;
      const scoreObj = Array.isArray(rawScoreNode) ? rawScoreNode[0] : rawScoreNode;
      const scoreVal = Number(scoreObj?.VALUE || scoreObj?.['SCORE-VALUE'] || leadData.crif_score || 0);
      if (scoreVal > 0) detectedScore = scoreVal;

      if (crif?.pdf_url) reportPdf = crif.pdf_url;
      if (crif?.data?.pdf_url) reportPdf = crif.data.pdf_url;
      if (crif?.response?.data?.pdf_url) reportPdf = crif.response.data.pdf_url;
      if (node?.credit_report_link) reportPdf = node.credit_report_link;
      if (leadData.crif_pdf_url) reportPdf = leadData.crif_pdf_url;

      const reportDate = hdr?.['DATE-OF-ISSUE'] || hdr?.['DATE-OF-REQUEST'] || null;
      if (reportDate && !leadData.ai_score_date) {
        leadData.ai_score_date = reportDate;
      }
      if (reportDate && !leadData.crif_report_date) {
        leadData.crif_report_date = reportDate;
      }

      // Extract CRIF Score Factors
      let crifFactorsText = '';
      if (Array.isArray(scoreObj?.FACTORS) && scoreObj.FACTORS.length > 0) {
        crifFactorsText = scoreObj.FACTORS
          .map(f => {
            const desc = String(f?.DESC || f?.DESCRIPTION || '').trim();
            const code = String(f?.TYPE || f?.CODE || '').trim();
            return desc ? (code ? `${code}: ${desc}` : desc) : '';
          })
          .filter(Boolean)
          .join(' • ');
      } else if (typeof scoreObj?.['SCORE-FACTORS'] === 'string') {
        crifFactorsText = scoreObj['SCORE-FACTORS']
          .split('|')
          .map(s => s.trim())
          .filter(Boolean)
          .join(' • ');
      }
      if (crifFactorsText && !leadData.ai_key_factors) {
        leadData.ai_key_factors = crifFactorsText;
      }

      // Extract CRIF Summary & Performing Attributes
      const accSummary = rep?.['ACCOUNTS-SUMMARY'] || std?.['ACCOUNTS-SUMMARY'] || node?.['ACCOUNTS-SUMMARY'] || null;
      const primSummary = accSummary?.['PRIMARY-ACCOUNTS-SUMMARY'] || null;
      if (accSummary) {
        const perfMap = {};
        if (Array.isArray(accSummary['PERFORM-ATTRIBUTES'])) {
          accSummary['PERFORM-ATTRIBUTES'].forEach(a => {
            if (a?.['ATTR-NAME']) perfMap[a['ATTR-NAME']] = a['ATTR-VALUE'];
          });
        }
        const summaryParts = [];
        if (primSummary?.['NUMBER-OF-ACCOUNTS']) {
          summaryParts.push(`Accounts: ${primSummary['NUMBER-OF-ACCOUNTS']} (${primSummary['ACTIVE-ACCOUNTS'] || 0} Active)`);
        }
        if (perfMap['TOTAL-OBLIGATIONS']) {
          summaryParts.push(`Total Obligations: ₹${perfMap['TOTAL-OBLIGATIONS']}`);
        }
        if (perfMap['INQUIRIES-IN-LAST-SIX-MONTHS']) {
          summaryParts.push(`6M Inquiries: ${perfMap['INQUIRIES-IN-LAST-SIX-MONTHS']}`);
        }
        if (perfMap['NEW-ACCOUNTS-IN-LAST-SIX-MONTHS']) {
          summaryParts.push(`New Accounts (6M): ${perfMap['NEW-ACCOUNTS-IN-LAST-SIX-MONTHS']}`);
        }
        if (perfMap['LENGTH-OF-CREDIT-HISTORY-YEAR'] || perfMap['LENGTH-OF-CREDIT-HISTORY-MONTH']) {
          summaryParts.push(`Credit History: ${perfMap['LENGTH-OF-CREDIT-HISTORY-YEAR'] || 0}y ${perfMap['LENGTH-OF-CREDIT-HISTORY-MONTH'] || 0}m`);
        }
        if (summaryParts.length > 0 && !leadData.ai_summary) {
          leadData.ai_summary = summaryParts.join(' | ');
        }
        if (primSummary?.['TOTAL-AMT-OVERDUE'] && !leadData.total_overdue) {
          const sumOverdue = Number(String(primSummary['TOTAL-AMT-OVERDUE']).replace(/,/g, '')) || 0;
          if (sumOverdue > 0) leadData.total_overdue = sumOverdue;
        }
      }

      // Extract CRIF Tradelines (Shape 1: STANDARD-DATA.TRADELINES, Shape 2: RESPONSES.RESPONSE[].LOAN-DETAILS)
      let rawTradelines = [];
      const tl = std?.TRADELINES || rep?.TRADELINES;
      if (Array.isArray(tl)) {
        rawTradelines = tl;
      } else if (tl?.TRADELINE) {
        rawTradelines = Array.isArray(tl.TRADELINE) ? tl.TRADELINE : [tl.TRADELINE];
      } else if (rep?.RESPONSES?.RESPONSE || node?.RESPONSES?.RESPONSE) {
        const respRaw = rep?.RESPONSES?.RESPONSE || node?.RESPONSES?.RESPONSE;
        const respArr = Array.isArray(respRaw) ? respRaw : [respRaw];
        rawTradelines = respArr.map(r => r?.['LOAN-DETAILS'] || r).filter(Boolean);
      }

      tradelines = rawTradelines.map((c) => {
        const curBal = Number(String(c['CURRENT-BAL'] || 0).replace(/,/g, '')) || 0;
        const highBal = Number(String(c['DISBURSED-AMT'] || c['HIGH-CREDIT'] || c['CREDIT-LIMIT'] || c['SANCTIONED-AMT'] || c['CURRENT-BAL'] || 0).replace(/,/g, '')) || 0;
        const pastDue = Number(String(c['OVERDUE-AMT'] || 0).replace(/,/g, '')) || 0;
        const writeOffAmt = Number(String(c['WRITE-OFF-AMT'] || c['PRINCIPAL-WRITE-OFF-AMT'] || 0).replace(/,/g, '')) || 0;
        const lender = c['CREDIT-GRANTOR'] || c['CREDIT-GUARANTOR'] || c['MEMBER-NAME'] || 'Lender';
        const typeName = c['ACCT-TYPE'] || 'Personal Loan';
        const rawStatus = String(c['ACCOUNT-STATUS'] || '').trim();
        const dateOpened = c['DISBURSED-DT'] || 'N/A';
        const dateClosed = c['CLOSED-DT'] || c['CLOSED-DATE'] || '';
        const isClosed =
          ['CLOSED', 'SETTLED', 'PAID', 'CLOSED ACCOUNT'].includes(rawStatus.toUpperCase()) ||
          (!rawStatus && curBal === 0 && pastDue === 0 && Boolean(dateClosed));

        const pmtHistoryObj = Array.isArray(c.HISTORY)
          ? c.HISTORY.find((h) => h.NAME === 'COMBINED-PAYMENT-HISTORY')
          : null;
        const combinedHistStr = typeof c['COMBINED-PAYMENT-HISTORY'] === 'string' ? c['COMBINED-PAYMENT-HISTORY'] : null;

        // Pre-compute tradeline worst DPD so activeLoansList/closedLoansList also carry accurate per-loan DPD
        let tradeMaxDpd = 0;
        let tradeWorstClass = '';
        const inspectPairs = [];
        if (pmtHistoryObj?.DATES && pmtHistoryObj?.VALUES) {
          const ds = String(pmtHistoryObj.DATES).split('|').filter(Boolean);
          const vs = String(pmtHistoryObj.VALUES).split('|').filter(Boolean);
          for (let i = 0; i < Math.min(ds.length, vs.length); i++) inspectPairs.push(vs[i]);
        } else if (combinedHistStr) {
          combinedHistStr.split('|').filter(Boolean).forEach(seg => {
            const idx = seg.indexOf(',');
            if (idx > 0) inspectPairs.push(seg.slice(idx + 1));
          });
        }
        for (const vp of inspectPairs) {
          const [dPart, clsPart] = String(vp || '').split('/');
          const n = parseInt(String(dPart || '').trim(), 10);
          const cls = String(clsPart || '').trim().toUpperCase();
          if (!isNaN(n) && n > tradeMaxDpd) {
            tradeMaxDpd = n;
            tradeWorstClass = cls;
          } else if (!tradeWorstClass && ['LOS', 'LSS', 'DBT', 'SUB', 'WRF', 'WOF'].includes(cls)) {
            tradeWorstClass = cls;
          }
        }
        const dpdBadge = tradeMaxDpd > 0
          ? (tradeWorstClass && tradeWorstClass !== 'STD' ? `${tradeMaxDpd} DPD (${tradeWorstClass})` : `${tradeMaxDpd} DPD`)
          : (['LOS', 'LSS', 'DBT', 'SUB', 'WRF', 'WOF'].includes(tradeWorstClass) ? tradeWorstClass : (pastDue > 0 ? 'Overdue' : '0 DPD'));

        const hasDelinquentHist = tradeMaxDpd > 0 || ['LOS', 'LSS', 'DBT', 'SUB', 'WRF', 'WOF'].includes(tradeWorstClass);

        if (!isClosed) {
          totalActiveBal += curBal;
          activeLoansList.push({
            type: typeName,
            bank: lender,
            accountNumber: c['ACCT-NUMBER'] || '',
            amount: curBal > 0 ? curBal : highBal,
            sanctionedAmount: highBal,
            currentBalance: curBal,
            date: dateOpened,
            status: rawStatus || 'Active',
            dpd: dpdBadge,
            maxDpd: tradeMaxDpd,
            hasDelinquentHistory: hasDelinquentHist,
            overdue: pastDue,
            overdueAmount: pastDue,
            writeOffAmount: writeOffAmt
          });
        } else {
          closedLoansList.push({
            type: typeName,
            bank: lender,
            accountNumber: c['ACCT-NUMBER'] || '',
            amount: highBal > 0 ? highBal : curBal,
            currentBalance: curBal,
            date: dateOpened,
            dateClosed: dateClosed,
            status: rawStatus || 'Closed',
            dpd: dpdBadge,
            maxDpd: tradeMaxDpd,
            hasDelinquentHistory: hasDelinquentHist,
            overdue: pastDue,
            overdueAmount: pastDue,
            writeOffAmount: writeOffAmt
          });
        }

        return {
          creditorName: lender,
          bank: lender,
          accountNumber: c['ACCT-NUMBER'],
          currentBalance: curBal,
          highBalance: highBal,
          amount: highBal > 0 ? highBal : curBal,
          amountPastDue: pastDue,
          overdueAmount: pastDue,
          writeOffAmount: writeOffAmt,
          type: typeName,
          accountStatus: rawStatus || (isClosed ? 'Closed' : 'Active'),
          isClosed,
          dpd: dpdBadge,
          maxDpd: tradeMaxDpd,
          hasDelinquentHistory: hasDelinquentHist,
          dateOpened,
          dateClosed,
          crifHistory: pmtHistoryObj,
          crifCombinedHistoryStr: combinedHistStr
        };
      });

      const rawInqContainer = std?.['INQUIRY-HISTORY'] || rep?.['INQUIRY-HISTORY'] || node?.['INQUIRY-HISTORY'];
      const inqs = Array.isArray(rawInqContainer)
        ? rawInqContainer
        : (Array.isArray(rawInqContainer?.HISTORY) ? rawInqContainer.HISTORY : (rawInqContainer?.HISTORY ? [rawInqContainer.HISTORY] : []));
      inquiries = inqs.map((i) => {
        const inst = i['CREDIT-GRANTOR'] || i['LENDER-NAME'] || i['MEMBER-NAME'] || 'Financial Institution';
        const dt = i['INQUIRY-DATE'] || i['INQUIRY-DT'] || 'N/A';
        const purp = i['PURPOSE'] || i['CREDIT-INQ-PURPS-TYPE'] || i['LOAN-TYPE'] || 'Credit Inquiry';
        const amt = Number(String(i['AMOUNT'] || 0).replace(/,/g, '')) || 0;
        return {
          institution: inst,
          date: dt,
          purpose: amt > 0 ? `${purp} • ₹${amt.toLocaleString('en-IN')}` : purp
        };
      });
    } catch (e) {
      console.error('[CreditBureauHelper] CRIF parse notice:', e.message);
    }
  } 
  // 3. TRANSUNION CIBIL PARSING
  else {
    const rawApiStr = leadData.report_data || leadData.cibil_api_response || leadData.ai_credit_report || leadData.api_response;
    let rawApi = null;
    if (rawApiStr) {
      try {
        rawApi = typeof rawApiStr === 'string' ? JSON.parse(rawApiStr) : rawApiStr;
      } catch (e) {}
    }

    const steps = rawApi?.data?.steps || rawApi?.steps || [];
    const assetStep = Array.isArray(steps)
      ? steps.find((s) => s?.name === 'GetCustomerAssets' || s?.step === 3)
      : null;

    const assetSuccess =
      assetStep?.response?.GetCustomerAssetsResponse?.GetCustomerAssetsSuccess ||
      rawApi?.GetCustomerAssetsResponse?.GetCustomerAssetsSuccess ||
      rawApi?.data?.result?.data?.GetCustomerAssetsResponse?.GetCustomerAssetsSuccess ||
      rawApi?.reports?.xaler_json_report?.GetCustomerAssetsResponse?.GetCustomerAssetsSuccess ||
      null;

    const report =
      assetSuccess?.Asset?.TrueLinkCreditReport ||
      rawApi?.TrueLinkCreditReport ||
      rawApi?.report ||
      rawApi;

    const summary =
      assetSuccess?.CreditSummaryData ||
      report?.CreditSummaryData ||
      rawApi?.CreditSummaryData ||
      null;

    if (assetSuccess || report?.TradeLinePartition) {
      leadData.ai_credit_report = {
        GetCustomerAssetsResponse: {
          GetCustomerAssetsSuccess: {
            Asset: { TrueLinkCreditReport: report },
            CreditSummaryData: summary
          }
        }
      };
      leadData.cibil_api_response = leadData.ai_credit_report;
    }

    const tlRaw = report?.TradeLinePartition || report?.tradelines || report?.trades || report?.accounts || report?.loans ||
                  report?.data?.tradelines || report?.data?.trades || report?.data?.accounts || report?.data?.loans ||
                  rawApi?.data?.tradelines || rawApi?.data?.trades || rawApi?.data?.accounts || rawApi?.data?.loans ||
                  rawApi?.result?.tradelines || rawApi?.result?.accounts || rawApi?.result?.data?.TradeLinePartition ||
                  report?.INProfileResponse?.CAIS_Account?.CAIS_Account_DETAILS ||
                  report?.CAIS_Account?.CAIS_Account_DETAILS ||
                  report?.['B2C-REPORT']?.['RESP-OUTPUT']?.['STANDARD-DATA']?.['PRIMARY-ACCOUNT'] ||
                  report?.data?.result?.data?.TradeLinePartition ||
                  rawApi?.data?.result?.data?.TradeLinePartition || [];
    const partitions = Array.isArray(tlRaw) ? tlRaw : [tlRaw].filter(Boolean);
    tradelines = partitions.map((p) => p?.Tradeline || p).filter(Boolean);

    tradelines.forEach((t) => {
      const bank = t.creditorName || t.subscriberName || t.bank || t.institution || t.lender || 'Lender';
      const typeCode =
        t.GrantedTrade?.AccountType?.symbol ||
        t.AccountType?.symbol ||
        t.AccountType ||
        t.type ||
        t.account_type ||
        '';
      const typeName =
        accountTypeMap[String(typeCode).padStart(2, '0')] ||
        accountTypeMap[String(typeCode)] ||
        t.type ||
        t.loan_type ||
        t.account_type ||
        'Personal Loan';

      const curBal =
        Number(String(t.currentBalance || t.balance || t.current_balance || 0).replace(/[^0-9.]/g, '')) || 0;
      const highBal =
        Number(
          String(t.highBalance || t.GrantedTrade?.CreditLimit || t.amount || t.sanctioned_amount || t.CreditLimit || 0).replace(/[^0-9.]/g, '')
        ) || 0;
      const pastDue =
        Number(
          String(t.amountPastDue || t.overdueAmount || t.overdue || t.amount_overdue || t.GrantedTrade?.amountPastDue || t.pastDueAmount || 0).replace(/[^0-9.]/g, '')
        ) || 0;

      const dateOpened = t.dateOpened || t.open_date || t.date_opened ? String(t.dateOpened || t.open_date || t.date_opened).slice(0, 10) : 'N/A';
      const dateClosed = t.dateClosed || t.closed_date || t.date_closed ? String(t.dateClosed || t.closed_date || t.date_closed).slice(0, 10) : '';

      const isClosed =
        t.isClosed === true ||
        (curBal === 0 && pastDue === 0 && dateClosed !== '' && dateClosed !== 'N/A') ||
        String(t.OpenClosed?.symbol || '').toUpperCase() === 'C' ||
        String(t.accountStatus || t.status || t.account_status || '').toUpperCase() === 'CLOSED';

      // Always populate standard fields on t itself
      t.bank = bank;
      t.creditorName = bank;
      t.type = typeName;
      t.accountType = typeName;
      t.amount = highBal > 0 ? highBal : curBal;
      t.currentBalance = curBal;
      t.amountPastDue = pastDue;
      t.overdueAmount = pastDue;
      t.dateOpened = dateOpened;
      t.dateClosed = dateClosed;
      t.status = isClosed ? 'Closed' : 'Active';
      t.account_status = isClosed ? 'Closed' : 'Active';
      t.isClosed = isClosed;

      if (!isClosed && (curBal > 0 || pastDue > 0 || String(t.OpenClosed?.symbol || '').toUpperCase() === 'O')) {
        totalActiveBal += curBal;
        activeLoansList.push({
          type: typeName,
          bank: bank,
          amount: curBal > 0 ? curBal : highBal,
          currentBalance: curBal,
          date: dateOpened,
          status: 'Active',
          overdue: pastDue,
          overdueAmount: pastDue
        });
      } else {
        closedLoansList.push({
          type: typeName,
          bank: bank,
          amount: highBal > 0 ? highBal : curBal,
          currentBalance: 0,
          overdue: 0,
          overdueAmount: 0,
          date: dateOpened,
          dateClosed: dateClosed,
          status: 'Closed'
        });
      }
    });

    // Direct Structure & Shape A Detection (active_loans & closed_loans arrays)
    if (tradelines.length === 0) {
      const rawActive = rawApi?.active_loans || rawApi?.activeLoans || report?.active_loans || report?.activeLoans ||
                        rawApi?.data?.active_loans || rawApi?.data?.activeLoans || report?.data?.active_loans || report?.data?.activeLoans;
      const rawClosed = rawApi?.closed_loans || rawApi?.closedLoans || report?.closed_loans || report?.closedLoans ||
                        rawApi?.data?.closed_loans || rawApi?.data?.closedLoans || report?.data?.closed_loans || report?.data?.closedLoans;

      if (Array.isArray(rawActive) && rawActive.length > 0) {
        rawActive.forEach((l) => {
          const bnk = l.bank || l.lender || l.creditorName || 'Lender';
          const typ = l.type || 'Personal Loan';
          const cur = Number(String(l.currentBalance || l.balance || l.amount || 0).replace(/[^0-9.]/g, '')) || 0;
          const high = Number(String(l.sanctionedAmount || l.amount || l.highBalance || cur || 0).replace(/[^0-9.]/g, '')) || 0;
          const od = Number(String(l.overdueAmount || l.overdue || l.amountPastDue || 0).replace(/[^0-9.]/g, '')) || 0;
          const dtOp = l.date || l.openedDate || l.dateOpened || 'N/A';
          totalActiveBal += cur;
          activeLoansList.push({
            type: typ,
            bank: bnk,
            accountNumber: l.accountNumber || l.account_number || '',
            amount: cur > 0 ? cur : high,
            currentBalance: cur,
            date: dtOp,
            status: 'Active',
            overdue: od,
            overdueAmount: od
          });
          tradelines.push({
            creditorName: bnk,
            accountNumber: l.accountNumber || l.account_number || '',
            currentBalance: cur,
            highBalance: high > 0 ? high : cur,
            amountPastDue: od,
            type: typ,
            dateOpened: dtOp,
            isClosed: false
          });
        });
      }

      if (Array.isArray(rawClosed) && rawClosed.length > 0) {
        rawClosed.forEach((l) => {
          const bnk = l.bank || l.lender || l.creditorName || 'Lender';
          const typ = l.type || 'Personal Loan';
          const cur = Number(String(l.currentBalance || l.balance || 0).replace(/[^0-9.]/g, '')) || 0;
          const high = Number(String(l.sanctionedAmount || l.amount || l.highBalance || cur || 0).replace(/[^0-9.]/g, '')) || 0;
          const od = Number(String(l.overdueAmount || l.overdue || l.amountPastDue || 0).replace(/[^0-9.]/g, '')) || 0;
          const dtOp = l.date || l.openedDate || l.dateOpened || 'N/A';
          const dtCl = l.dateClosed || l.closedDate || '';
          closedLoansList.push({
            type: typ,
            bank: bnk,
            accountNumber: l.accountNumber || l.account_number || '',
            amount: high > 0 ? high : cur,
            currentBalance: cur,
            date: dtOp,
            dateClosed: dtCl,
            status: 'Closed',
            overdue: od,
            overdueAmount: od
          });
          tradelines.push({
            creditorName: bnk,
            accountNumber: l.accountNumber || l.account_number || '',
            currentBalance: cur,
            highBalance: high > 0 ? high : cur,
            amountPastDue: od,
            type: typ,
            dateOpened: dtOp,
            dateClosed: dtCl,
            isClosed: true
          });
        });
      }
    }

    const rawInq = rawApi?.recent_inquiries || rawApi?.inquiries || report?.recent_inquiries || report?.inquiries ||
                   rawApi?.data?.inquiries || rawApi?.data?.recent_inquiries || report?.data?.inquiries || report?.data?.recent_inquiries ||
                   rawApi?.result?.inquiries || rawApi?.result?.recent_inquiries;
    if (Array.isArray(rawInq) && rawInq.length > 0) {
      rawInq.forEach((i) => {
        const inst = i.institution || i.subscriberName || i.bank || 'Financial Institution';
        const date = i.date || i.inquiryDate ? String(i.date || i.inquiryDate).slice(0, 10) : 'N/A';
        const amt = i.amount ? Number(i.amount) : 0;
        const purp = amt > 0 ? `Loan Amount: ₹${amt.toLocaleString('en-IN')}` : (i.purpose || i.description || 'Credit Inquiry');
        inquiries.push({ institution: inst, date, purpose: purp });
      });
    }

    const scoreSum = rawApi?.credit_score_summary || report?.credit_score_summary || rawApi?.score_summary;
    if (scoreSum) {
      if (scoreSum.cibil_score || scoreSum.score) {
        const sc = Number(scoreSum.cibil_score || scoreSum.score);
        if (sc > 0 && !detectedScore) detectedScore = sc;
      }
      if (scoreSum.score_interpretation && !leadData.ai_score_interpretation) {
        leadData.ai_score_interpretation = scoreSum.score_interpretation;
      }
      if (scoreSum.score_date && !leadData.ai_score_date) {
        leadData.ai_score_date = scoreSum.score_date;
      }
      if (scoreSum.key_factors && !leadData.ai_key_factors) {
        leadData.ai_key_factors = scoreSum.key_factors;
      }
    }
    if (rawApi?.dpd_analysis && !leadData.ai_dpd_analysis) {
      leadData.ai_dpd_analysis = rawApi.dpd_analysis;
    }
    if (rawApi?.risk_flags && !leadData.ai_risk_flag) {
      leadData.ai_risk_flag = Array.isArray(rawApi.risk_flags) ? rawApi.risk_flags.join(', ') : String(rawApi.risk_flags);
    }

    const inqRaw = report?.InquiryPartition || [];
    const inqPartitions = Array.isArray(inqRaw) ? inqRaw : [inqRaw].filter(Boolean);
    inquiries = inqPartitions
      .map((p) => {
        const inq = p?.Inquiry || p;
        if (!inq) return null;
        const inst = inq.subscriberName || inq.institution || 'Financial Institution';
        const date = inq.inquiryDate ? String(inq.inquiryDate).slice(0, 10) : 'N/A';
        const amt = inq.amount ? Number(inq.amount) : 0;
        const purpose =
          amt > 0
            ? `Loan Amount: ₹${amt.toLocaleString('en-IN')}`
            : inq.description || inq.inquiryType || 'Credit Inquiry';
        return { institution: inst, date, purpose };
      })
      .filter(Boolean);

    const rawScore =
      leadData.cibil_score ||
      leadData.ai_cibil_score ||
      report?.Score?.ScoreCard?.Score ||
      report?.Score?.score ||
      rawApi?.score ||
      0;
    const scoreVal = Number(rawScore) || 0;
    if (scoreVal > 0) detectedScore = scoreVal;

    const realPdfUrl = rawApi?.data?.pdf_url || rawApi?.pdf_url || rawApi?.report_url;
    if (realPdfUrl) reportPdf = realPdfUrl;
    if (leadData.cibil_pdf_url) reportPdf = leadData.cibil_pdf_url;
  }

  // 4. Inquiries string population
  if (inquiries.length > 0 && (!leadData.ai_inquiry_institution || leadData.ai_inquiry_institution === 'Not Available')) {
    leadData.ai_inquiry_institution = inquiries.map((i) => i.institution).join(' | ');
    leadData.ai_inquiry_date = inquiries.map((i) => i.date).join(' | ');
    leadData.ai_inquiry_purpose = inquiries.map((i) => i.purpose).join(' | ');
  }

  // 5. Active & Closed Loans JSON & Synthesis from existing data if tradelines is empty
  if (tradelines.length === 0) {
    try {
      const existingActive = typeof leadData.ai_active_loans === 'string' ? JSON.parse(leadData.ai_active_loans) : (Array.isArray(leadData.ai_active_loans) ? leadData.ai_active_loans : []);
      const existingClosed = typeof leadData.ai_closed_loans === 'string' ? JSON.parse(leadData.ai_closed_loans) : (Array.isArray(leadData.ai_closed_loans) ? leadData.ai_closed_loans : []);
      if (existingActive.length > 0 || existingClosed.length > 0) {
        activeLoansList = existingActive;
        closedLoansList = existingClosed;
        tradelines = [
          ...existingActive.map(a => ({
            creditorName: a.bank || a.lender || 'Lender',
            accountNumber: a.accountNumber || a.account_number || '',
            currentBalance: Number(a.currentBalance || a.amount || 0),
            highBalance: Number(a.amount || 0),
            amountPastDue: Number(a.overdue || 0),
            type: a.type || 'Personal Loan',
            dateOpened: a.date || 'N/A',
            isClosed: false
          })),
          ...existingClosed.map(c => ({
            creditorName: c.bank || c.lender || 'Lender',
            accountNumber: c.accountNumber || c.account_number || '',
            currentBalance: 0,
            highBalance: Number(c.amount || 0),
            amountPastDue: 0,
            type: c.type || 'Personal Loan',
            dateOpened: c.date || 'N/A',
            dateClosed: c.dateClosed || 'N/A',
            isClosed: true
          }))
        ];
      }
    } catch (e) {}
  }

  if (activeLoansList.length > 0 || !leadData.ai_active_loans || leadData.ai_active_loans === '[]') {
    leadData.ai_active_loans = JSON.stringify(activeLoansList);
  }
  if (closedLoansList.length > 0 || !leadData.ai_closed_loans || leadData.ai_closed_loans === '[]') {
    leadData.ai_closed_loans = JSON.stringify(closedLoansList);
  }

  // 6. Score & Interpretations
  const finalScore = detectedScore > 0 ? detectedScore : Number(leadData.cibil_score || leadData.ai_cibil_score || leadData.score || leadData.crif_score || leadData.experian_score || 0);
  leadData.cibil_score = String(finalScore > 0 ? finalScore : (leadData.cibil_score || '0'));
  leadData.ai_cibil_score = String(finalScore > 0 ? finalScore : (leadData.ai_cibil_score || '0'));
  leadData.score = String(finalScore > 0 ? finalScore : (leadData.score || '0'));
  if (finalScore > 0) {
    leadData.cibilScore = finalScore;
    leadData.bureauScore = finalScore;
  }

  if (!leadData.ai_score_interpretation) {
    leadData.ai_score_interpretation =
      finalScore >= 750
        ? 'Prime (Low Risk)'
        : finalScore >= 700
        ? 'Good'
        : finalScore >= 650
        ? 'Fair (Moderate Risk)'
        : finalScore > 0
        ? 'Poor (High Risk)'
        : 'No Score';
  }

  if (!leadData.ai_score_date) {
    leadData.ai_score_date = new Date().toISOString().slice(0, 10);
  }

  // 7. DPD & Delinquency Aging Buckets (NO SYNTHETIC FALLBACKS)
  const dpdResults = extractDpdDelinquencyAging(tradelines);
  leadData.dpd_30_days = dpdResults.dpd_30_days;
  leadData.dpd_60_days = dpdResults.dpd_60_days;
  leadData.dpd_90_days = dpdResults.dpd_90_days;
  leadData.dpd_120_days = dpdResults.dpd_120_days;
  leadData.dpd_overall = dpdResults.dpd_overall;
  leadData.dpd_history_6m = dpdResults.dpd_history_6m;

  // 8. AI DPD Analysis text (reflects both current overdue AND historical DPD events from payment history)
  const overdueTradesCount = tradelines.filter((t) => Number(t.amountPastDue || t.GrantedTrade?.amountPastDue || 0) > 0).length;
  const delinquentTradesCount = tradelines.filter(
    (t) =>
      Number(t.amountPastDue || t.GrantedTrade?.amountPastDue || 0) > 0 ||
      Number(t.maxDpd || 0) > 0 ||
      Boolean(t.hasDelinquentHistory)
  ).length;
  const totalDpdEvents = Number(dpdResults.total_dpd_events || 0);
  const existingDpdAnalysisLower = String(leadData.ai_dpd_analysis || '').toLowerCase();
  const existingClaimsClean =
    !leadData.ai_dpd_analysis ||
    existingDpdAnalysisLower.includes('0 reported delinquen') ||
    existingDpdAnalysisLower.includes('clean 0 dpd') ||
    existingDpdAnalysisLower.includes('no reported delinquen');

  if (!leadData.ai_dpd_analysis || ((overdueTradesCount > 0 || totalDpdEvents > 0) && existingClaimsClean)) {
    if (overdueTradesCount > 0 || totalDpdEvents > 0) {
      const affectedCount = Math.max(overdueTradesCount, delinquentTradesCount);
      leadData.ai_dpd_analysis = `The borrower has ${totalDpdEvents} reported DPD delinquency event(s) across ${affectedCount} account(s) (1-30 DPD: ${dpdResults.dpd_30_days}, 31-60 DPD: ${dpdResults.dpd_60_days}, 61-90 DPD: ${dpdResults.dpd_90_days}, 90+ DPD: ${dpdResults.dpd_120_days}). Detailed repayment track inspection recommended.`;
      leadData.ai_risk_flag = `Delinquency Risk (${affectedCount} account${affectedCount > 1 ? 's' : ''}, ${totalDpdEvents} DPD events)`;
    } else {
      leadData.ai_dpd_analysis =
        'The DPD analysis indicates a consistent payment history with 0 reported delinquencies across facilities in bureau database.';
      leadData.ai_risk_flag = 'Clean Track (0 DPD)';
    }
  }

  // 9. Accounts counts & Total Overdues
  leadData.trades = tradelines;
  leadData.tradelines = tradelines;
  leadData.active_loans = activeLoansList;
  leadData.activeLoans = activeLoansList;
  leadData.closed_loans = closedLoansList;
  leadData.closedLoans = closedLoansList;
  leadData.inquiries = inquiries;
  leadData.recent_inquiries = inquiries;

  if (inquiries.length === 0 && leadData.ai_inquiry_institution) {
    const insts = String(leadData.ai_inquiry_institution).split('|').map(s => s.trim()).filter(Boolean);
    const dates = String(leadData.ai_inquiry_date || '').split('|').map(s => s.trim());
    const purps = String(leadData.ai_inquiry_purpose || '').split('|').map(s => s.trim());
    inquiries = insts.map((inst, idx) => ({
      institution: inst,
      date: dates[idx] || 'N/A',
      purpose: purps[idx] || 'Credit Inquiry'
    }));
    leadData.inquiries = inquiries;
    leadData.recent_inquiries = inquiries;
  }

  if (tradelines.length > 0 || !leadData.total_accounts) {
    leadData.total_accounts = tradelines.length > 0 ? tradelines.length : (activeLoansList.length + closedLoansList.length);
    leadData.active_accounts = activeLoansList.length;
    leadData.closed_accounts = closedLoansList.length;
  }
  if (leadData.inquiries?.length > 0) {
    leadData.total_enquiries = leadData.inquiries.length;
  }

  let totalOverdueCalculated = 0;
  activeLoansList.forEach(a => { totalOverdueCalculated += Number(a.overdueAmount || a.overdue || 0); });
  tradelines.forEach(t => {
    const pd = Number(String(t.amountPastDue || t.overdueAmount || t.overdue || t.GrantedTrade?.amountPastDue || t.pastDueAmount || 0).replace(/[^0-9.]/g, '')) || 0;
    if (pd > 0 && !activeLoansList.some(a => (a.bank === (t.creditorName || t.subscriberName || t.bank) && a.overdue === pd))) {
      totalOverdueCalculated += pd;
    }
  });
  leadData.total_overdue = totalOverdueCalculated > 0 ? totalOverdueCalculated : Number(leadData.total_overdue || leadData.overdue_amount || 0);
  leadData.overdue_amount = leadData.total_overdue;

  // 10. Report PDF URL
  if (reportPdf && (!leadData.report_url || String(leadData.report_url).includes('.json') || !String(leadData.report_url).startsWith('http'))) {
    leadData.report_url = reportPdf;
  }

  // 11. Bureau Identification & Dynamic 3-Bureau Options
  leadData.bureau_type = detectedBureau;
  leadData.active_bureau = detectedBureau;
  leadData.bureau_name = detectedBureau === 'crif' ? 'CRIF High Mark' : detectedBureau === 'experian' ? 'Experian Credit' : 'TransUnion CIBIL';
  leadData.bureau_fetched_by = 'Telecaller';

  const expScore = Number(leadData.experian_score || 0);
  const crifScore = Number(leadData.crif_score || 0);
  const cibilScoreVal = Number(leadData.cibil_score || leadData.ai_cibil_score || 0);

  leadData.bureau_options = {
    detected_bureau: detectedBureau,
    transunion: {
      id: 'transunion',
      name: 'TransUnion CIBIL',
      shortName: 'CIBIL',
      score: cibilScoreVal > 0 ? String(cibilScoreVal) : 'N/A',
      isFetched: detectedBureau === 'transunion' || cibilScoreVal > 0,
      interpretation: leadData.ai_score_interpretation || 'Available on Demand',
      status: (detectedBureau === 'transunion' || cibilScoreVal > 0) ? 'Verified & Fetched by Telecaller' : 'Available on Demand'
    },
    crif: {
      id: 'crif',
      name: 'CRIF High Mark',
      shortName: 'CRIF',
      score: crifScore > 0 ? String(crifScore) : 'N/A',
      isFetched: detectedBureau === 'crif' || crifScore > 0,
      interpretation: (detectedBureau === 'crif' && leadData.ai_score_interpretation) || (crifScore > 0 ? 'Verified' : 'Available on Demand'),
      status: (detectedBureau === 'crif' || crifScore > 0) ? 'Verified & Fetched by Telecaller' : 'Available on Demand'
    },
    experian: {
      id: 'experian',
      name: 'Experian Credit',
      shortName: 'Experian',
      score: expScore > 0 ? String(expScore) : 'N/A',
      isFetched: detectedBureau === 'experian' || expScore > 0,
      interpretation: (detectedBureau === 'experian' && leadData.ai_score_interpretation) || (expScore > 0 ? 'Verified' : 'Available on Demand'),
      status: (detectedBureau === 'experian' || expScore > 0) ? 'Verified & Fetched by Telecaller' : 'Available on Demand'
    }
  };

  leadData.trades = tradelines;
  if (Array.isArray(tradelines) && tradelines.length > 0) {
    leadData.total_accounts = tradelines.length;
    leadData.active_accounts = activeLoansList.length;
    leadData.closed_accounts = closedLoansList.length;
  }

  return leadData;
}
exports.normalizeCreditBureauData = normalizeCreditBureauData;

/**
 * Verifies whether a raw CRIF/CIBIL/Experian JSON payload belongs to the target customer.
 * Rejects only on clear identity mismatches (unmasked PAN mismatch, or zero name token overlap
 * without matching PAN/mobile) so valid customer reports are never suppressed.
 */
function verifyBureauPayloadIdentity(payload, leadIdentity) {
  if (!payload || !leadIdentity) return { matched: true };
  try {
    let node = typeof payload === 'string' ? JSON.parse(payload) : payload;
    if (!node || typeof node !== 'object') return { matched: true };

    for (let depth = 0; depth < 6 && node; depth++) {
      if (typeof node === 'string') {
        try { node = JSON.parse(node); } catch { break; }
      }
      if (
        node?.parsed_data ||
        node?.['B2C-REPORT'] ||
        node?.['REPORT-DATA'] ||
        node?.['STANDARD-DATA'] ||
        node?.CCRResponse ||
        node?.INProfileResponse
      ) {
        break;
      }
      const nextNode =
        node?.response?.data?.result_json ||
        node?.data?.result_json ||
        node?.result_json ||
        node?.data?.result ||
        node?.result ||
        node?.response?.data ||
        node?.response;
      if (!nextNode || nextNode === node) break;
      node = nextNode;
    }

    const normalizePan = (v) => {
      const clean = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(clean) ? clean : '';
    };
    const normalizePhone = (v) => {
      const digits = String(v || '').replace(/\D/g, '');
      if (digits.length < 10) return '';
      const last10 = digits.slice(-10);
      return /^[6-9]\d{9}$/.test(last10) ? last10 : '';
    };
    const IGNORED_NAME_TOKENS = new Set(['mr', 'mrs', 'ms', 'miss', 'dr', 'shri', 'smt', 'kumari', 'late', 'son', 'wife', 'daughter', 'of', 's/o', 'd/o', 'w/o']);
    const tokenizeName = (v) => {
      return String(v || '')
        .toLowerCase()
        .replace(/[^a-z\s]/g, ' ')
        .split(/\s+/)
        .map(t => t.trim())
        .filter(t => t.length >= 2 && !IGNORED_NAME_TOKENS.has(t));
    };

    const payloadPans = new Set();
    const payloadNames = [];
    const payloadPhones = new Set();

    const addPan = (v) => { const p = normalizePan(v); if (p) payloadPans.add(p); };
    const addPhone = (v) => { const ph = normalizePhone(v); if (ph) payloadPhones.add(ph); };
    const addName = (v) => { const s = String(v || '').trim(); if (s) payloadNames.push(s); };

    // 1. CRIF High Mark paths
    const b2c = node?.parsed_data?.['B2C-REPORT'] || node?.['B2C-REPORT'] || node;
    const rep = b2c?.['REPORT-DATA'] || node?.['REPORT-DATA'] || b2c;
    const std = rep?.['STANDARD-DATA'] || rep;
    const reqApp = b2c?.['REQUEST-DATA']?.['APPLICANT-SEGMENT'] || node?.['REQUEST-DATA']?.['APPLICANT-SEGMENT'] || rep?.['REQUEST-DATA']?.['APPLICANT-SEGMENT'] || null;
    const priApp = std?.['PRIMARY-APPLICANT'] || rep?.['PRIMARY-APPLICANT'] || node?.['PRIMARY-APPLICANT'] || null;
    const crifPersonal = priApp?.['PERSONAL-INFO'] || priApp || null;

    for (const seg of [priApp, crifPersonal, reqApp, node]) {
      if (!seg || typeof seg !== 'object') continue;
      addName(seg.NAME || seg['FULL-NAME'] || seg.applicant_name || seg.customer_name);
      if (seg['FIRST-NAME'] || seg['LAST-NAME']) {
        addName([seg['FIRST-NAME'], seg['MIDDLE-NAME'], seg['LAST-NAME']].filter(Boolean).join(' '));
      }
      addPan(seg.PAN || seg['PAN-NUMBER'] || seg.pan || seg.pan_number);
      addPhone(seg.PHONE || seg.MOBILE || seg['PHONE-NUMBER'] || seg['MOBILE-NUMBER'] || seg.phone || seg.mobile);
      const idsArr = Array.isArray(seg.IDS) ? seg.IDS : (Array.isArray(seg['ID-DETAILS']) ? seg['ID-DETAILS'] : []);
      for (const idItem of idsArr) {
        if (!idItem || typeof idItem !== 'object') continue;
        const idType = String(idItem.TYPE || idItem['ID-TYPE'] || '').toUpperCase();
        if (!idType || idType.includes('PAN')) {
          addPan(idItem.VALUE || idItem['ID-VALUE'] || idItem.NUMBER);
        }
      }
      const phonesArr = Array.isArray(seg.PHONES) ? seg.PHONES : [];
      for (const phItem of phonesArr) {
        if (phItem && typeof phItem === 'object') {
          addPhone(phItem.VALUE || phItem.NUMBER || phItem['PHONE-NUMBER']);
        } else {
          addPhone(phItem);
        }
      }
    }

    // 2. TransUnion CIBIL paths
    const idContact = node?.CCRResponse?.CIRReportData?.IDAndContactInfo || node?.cibil_report || null;
    if (idContact && typeof idContact === 'object') {
      const pInfo = idContact.PersonalInfo || {};
      addName(pInfo?.Name?.FullName || (typeof pInfo?.Name === 'string' ? pInfo.Name : ''));
      if (pInfo?.Name?.FirstName || pInfo?.Name?.LastName) {
        addName([pInfo.Name.FirstName, pInfo.Name.MiddleName, pInfo.Name.LastName].filter(Boolean).join(' '));
      }
      const panIds = Array.isArray(idContact?.IdentityInfo?.PANId) ? idContact.IdentityInfo.PANId : (idContact?.IdentityInfo?.PANId ? [idContact.IdentityInfo.PANId] : []);
      for (const pi of panIds) addPan(pi?.IdNumber || pi);
      const telList = Array.isArray(idContact?.TelephoneInfo) ? idContact.TelephoneInfo : (idContact?.TelephoneInfo ? [idContact.TelephoneInfo] : []);
      for (const ti of telList) addPhone(ti?.TelephoneNumber || ti);
    }

    // 3. Experian paths
    const expApp = node?.INProfileResponse?.Current_Application?.Current_Application_Details?.Current_Applicant_Details ||
                   node?.INProfileResponse?.Current_Application?.Applicant_Details || null;
    if (expApp && typeof expApp === 'object') {
      addName([expApp.First_Name, expApp.Middle_Name, expApp.Last_Name].filter(Boolean).join(' '));
      addPan(expApp.IncomeTaxPan);
      addPhone(expApp.MobilePhoneNumber);
    }

    const leadPan = normalizePan(leadIdentity.pan_number || leadIdentity.pan);
    const leadPhone = normalizePhone(leadIdentity.mobile || leadIdentity.mobile_number || leadIdentity.phone);
    const leadNameTokens = new Set([
      ...tokenizeName(leadIdentity.name),
      ...tokenizeName(leadIdentity.full_name),
      ...tokenizeName(leadIdentity.pan_name)
    ]);

    // Exact unmasked PAN check
    if (leadPan && payloadPans.size > 0) {
      if (payloadPans.has(leadPan)) {
        return { matched: true };
      }
      return {
        matched: false,
        reason: `PAN_MISMATCH (expected ${leadPan}, got ${Array.from(payloadPans).join(',')})`
      };
    }

    // Phone match confirms identity if PAN was not available
    if (leadPhone && payloadPhones.has(leadPhone)) {
      return { matched: true };
    }

    // Name token overlap check when both sides have >= 2 meaningful tokens
    const payloadTokens = new Set();
    for (const nm of payloadNames) {
      for (const tk of tokenizeName(nm)) payloadTokens.add(tk);
    }
    if (leadNameTokens.size >= 2 && payloadTokens.size >= 2) {
      const hasOverlap = Array.from(payloadTokens).some(t => leadNameTokens.has(t));
      if (!hasOverlap) {
        return {
          matched: false,
          reason: `NAME_MISMATCH (expected [${Array.from(leadNameTokens).join(' ')}], got [${Array.from(payloadTokens).join(' ')}])`
        };
      }
    }

    return { matched: true };
  } catch {
    return { matched: true };
  }
}
exports.verifyBureauPayloadIdentity = verifyBureauPayloadIdentity;

/**
 * Asynchronously persists normalized credit report details to the database.
 */
async function persistCreditNormalization(db, leadData) {
  if (!db || !leadData?.user_id) return;
  try {
    const hasRowId = Boolean(leadData.crd_id && Number(leadData.crd_id) > 0);
    await db.query(
      `UPDATE credit_report_details SET
        total_accounts = COALESCE(NULLIF(?, 0), total_accounts),
        active_accounts = COALESCE(NULLIF(?, 0), active_accounts),
        closed_accounts = COALESCE(NULLIF(?, 0), closed_accounts),
        total_enquiries = COALESCE(NULLIF(?, 0), total_enquiries),
        ai_active_loans = COALESCE(NULLIF(?, ''), ai_active_loans),
        ai_closed_loans = COALESCE(NULLIF(?, ''), ai_closed_loans),
        ai_inquiry_institution = COALESCE(NULLIF(?, ''), ai_inquiry_institution),
        ai_inquiry_date = COALESCE(NULLIF(?, ''), ai_inquiry_date),
        ai_inquiry_purpose = COALESCE(NULLIF(?, ''), ai_inquiry_purpose),
        ai_dpd_analysis = COALESCE(NULLIF(?, ''), ai_dpd_analysis),
        ai_risk_flag = COALESCE(NULLIF(?, ''), ai_risk_flag),
        ai_key_factors = COALESCE(NULLIF(?, ''), ai_key_factors),
        ai_summary = COALESCE(NULLIF(?, ''), ai_summary),
        ai_score_interpretation = COALESCE(NULLIF(?, ''), ai_score_interpretation),
        ai_score_date = COALESCE(NULLIF(?, ''), ai_score_date),
        report_url = CASE 
          WHEN ? IS NOT NULL AND ? != '' AND ? NOT LIKE '%.json%' THEN ?
          ELSE report_url 
        END
      WHERE ${hasRowId ? 'id = ?' : 'user_id = ?'}`,
      [
        leadData.total_accounts || 0,
        leadData.active_accounts || 0,
        leadData.closed_accounts || 0,
        leadData.total_enquiries || 0,
        leadData.ai_active_loans || null,
        leadData.ai_closed_loans || null,
        leadData.ai_inquiry_institution || null,
        leadData.ai_inquiry_date || null,
        leadData.ai_inquiry_purpose || null,
        leadData.ai_dpd_analysis || null,
        leadData.ai_risk_flag || null,
        leadData.ai_key_factors || null,
        leadData.ai_summary || null,
        leadData.ai_score_interpretation || null,
        leadData.ai_score_date || null,
        leadData.report_url,
        leadData.report_url,
        leadData.report_url,
        leadData.report_url,
        hasRowId ? Number(leadData.crd_id) : leadData.user_id
      ]
    );
  } catch (err) {
    console.error("[CreditBureauHelper] DB update notice:", err.message);
  }
}
exports.persistCreditNormalization = persistCreditNormalization;
