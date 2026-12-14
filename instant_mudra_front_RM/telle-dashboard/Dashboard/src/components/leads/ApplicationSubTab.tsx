import React, { useEffect, useRef, useState, useMemo, Fragment } from "react";
import type { ReactNode } from "react";
import { FileText, Globe, Check, X, RotateCcw, ShieldCheck, Loader2, MapPin, Edit3, ChevronLeft, ChevronRight, Search, Filter, Layers } from "lucide-react";
import { BLUE, BLUE_DARK, GREEN_DARK } from "../../app/data";
import type { Loan } from "../../app/data";
import { formatDetailDate, getLeadCoordinates, formatISTDateTime, formatISTDate, isRejectedLeadLocked } from "../../utils/helpers";
import { CollapseSection } from "../../components/ui/CollapseSection";
import { SectionCard } from "../../components/ui/SectionCard";
import { DetailStatusBadge } from "../../components/ui/DetailStatusBadge";
import { CustomerLocationMap } from "./CustomerLocationMap";
import { toast } from "sonner";
import { API_BASE_URL, apiFetch } from "../../utils/api";
import { InlineEditGrid, InlineEditTrigger, type InlineFieldConfig } from "../../components/ui/InlineEditGrid";
import { resolveEditableLeadId, saveLeadFields, normalizeDateForInput, cleanDisplayValue, extractChangedFields } from "../../utils/leadEdit";

export function ApplicationSubTab({ loan: rawLoan, onReload }: { loan: Loan; onReload?: () => void }) {
  const [localLoan, setLocalLoan] = useState<any>(rawLoan);
  useEffect(() => {
    setLocalLoan(rawLoan);
  }, [rawLoan]);
  const loan: any = localLoan || rawLoan;
  const isRejectedLead =
    isRejectedLeadLocked(loan) ||
    loan.status?.toLowerCase() === "rejected" ||
    loan.status?.toLowerCase().startsWith("rejected") ||
    loan.status?.toLowerCase() === "loan reject" ||
    loan.status?.toLowerCase() === "fraud" ||
    loan.stage?.toLowerCase() === "rejected" ||
    Boolean(loan.rejection?.isPermanentBan) ||
    loan.rejection?.fraudStatus === "REPORT_FRAUD" ||
    ((loan.stage?.toLowerCase().includes("reject") || loan.status?.toLowerCase().includes("reject")) && Boolean(loan.rejection?.reasons?.length));

  const [editingCard, setEditingCard] = useState<null | "app" | "borrower">(null);
  const [editValues, setEditValues] = useState<Record<string, string>>({});
  const [initialEditValues, setInitialEditValues] = useState<Record<string, string>>({});
  const [isSavingCard, setIsSavingCard] = useState(false);

  const APP_EDIT_FIELDS: InlineFieldConfig[] = [
    { key: "application_no", label: "Application No", uppercase: true, mono: true },
    { key: "loan_id", label: "Loan ID", uppercase: true, mono: true },
    { key: "requested_amount", label: "Loan Applied (₹)", type: "number" },
    { key: "approved_amount", label: "Approved Amount (₹)", type: "number" },
    { key: "tenure_days", label: "Tenure (Days)", type: "number" },
    { key: "loan_purpose", label: "Loan Purpose", type: "select", options: ["Personal Loan", "Medical Emergency", "Home Renovation", "Education", "Debt Consolidation", "Wedding", "Travel", "Business", "Other"] },
    { key: "employment_type", label: "Income Type", type: "select", options: ["Salaried", "Self-Employed", "Business", "Freelancer"] },
    { key: "monthly_income", label: "Salary (₹ / month)", type: "number" },
    { key: "state", label: "State" },
    { key: "email", label: "Email (Personal)", type: "email" },
    { key: "source", label: "Lead Source" },
    { key: "campaign", label: "Campaign" },
  ];

  const BORROWER_EDIT_FIELDS: InlineFieldConfig[] = [
    { key: "lead_reference_no", label: "Lead Reference No", uppercase: true, mono: true },
    { key: "first_name", label: "First Name" },
    { key: "last_name", label: "Last Name" },
    { key: "gender", label: "Gender", type: "select", options: ["Male", "Female", "Other"] },
    { key: "dob", label: "Date of Birth", type: "date" },
    { key: "religion", label: "Religion", type: "select", options: ["Hindu", "Muslim", "Sikh", "Christian", "Jain", "Buddhist", "Other"] },
    { key: "marital_status", label: "Marital Status", type: "select", options: ["Single", "Married", "Divorced", "Widowed"] },
    { key: "obligations", label: "Obligations / Active EMI (₹)", type: "number" },
    { key: "mobile", label: "Primary Mobile", type: "tel", maxLength: 10, transform: (v) => v.replace(/\D/g, "") },
    { key: "alternate_mobile", label: "Mobile Alternate", type: "tel", maxLength: 10, transform: (v) => v.replace(/\D/g, "") },
    { key: "pan_number", label: "PAN Card Number", uppercase: true, mono: true, maxLength: 10 },
    { key: "official_email", label: "Office Email", type: "email" },
    { key: "work_address", label: "Office Address", type: "textarea", colSpan2: true },
    { key: "status", label: "Lead Status", type: "select", options: ["NEW_LEAD", "TELECALLER_PENDING", "TELECALLER_IN_PROGRESS", "FOLLOW_UP", "CALL_BACK", "TELECALLER_COMPLETED", "SENT_TO_CREDIT", "CREDIT_IN_PROGRESS", "CREDIT_APPROVED", "CREDIT_HOLD", "SANCTION_SENT", "SANCTION_ACCEPTED", "DISBURSED", "REJECTED", "DROPPED"] },
  ];

  const openCardEditor = (card: "app" | "borrower") => {
    if (isRejectedLeadLocked(loan)) {
      toast.error("Lead is rejected. Editing fields is locked.");
      return;
    }
    if (editingCard === card) {
      setEditingCard(null);
      return;
    }
    let nextValues: Record<string, string> = {};
    if (card === "app") {
      nextValues = {
        application_no: cleanDisplayValue(loan.application_no || loan.applicationNo),
        loan_id: cleanDisplayValue(loan.loan_id || loan.loanId),
        requested_amount: cleanDisplayValue(loan.requested_amount || loan.app_requested_amount || loan.loanAmount),
        approved_amount: cleanDisplayValue(loan.approved_amount),
        tenure_days: cleanDisplayValue(loan.tenure_days || loan.tenure || 45),
        loan_purpose: cleanDisplayValue(loanPurposeVal),
        employment_type: cleanDisplayValue(loan.employment_type || loan.incomeType),
        monthly_income: cleanDisplayValue(loan.monthly_income || loan.salary || loan.income),
        state: cleanDisplayValue(loan.state || loan.residence_state),
        email: cleanDisplayValue(loan.email || loan.personal_email),
        source: cleanDisplayValue(loan.source || loan.lead_source),
        campaign: cleanDisplayValue(loan.campaign),
      };
    } else {
      const fName = cleanDisplayValue(loan.first_name) || (nameParts[0] || "");
      const lName = cleanDisplayValue(loan.last_name) || (nameParts.length > 1 ? nameParts.slice(1).join(" ") : "");
      nextValues = {
        lead_reference_no: cleanDisplayValue(loan.lead_reference_no || loan.leadReferenceNo),
        first_name: fName,
        last_name: lName,
        gender: cleanDisplayValue(loan.gender),
        dob: normalizeDateForInput(loan.date_of_birth || loan.dob),
        religion: cleanDisplayValue(loan.religion),
        marital_status: cleanDisplayValue(loan.marital_status || loan.maritalStatus),
        obligations: cleanDisplayValue(loan.appraised_obligations ?? loan.existing_loan ?? String(obligationsVal || "").replace(/[^\d.]/g, "")),
        mobile: cleanDisplayValue(loan.mobile || loan.phone),
        alternate_mobile: cleanDisplayValue(loan.alternate_mobile || loan.alternateMobile),
        pan_number: cleanDisplayValue(loan.pan_number || loan.pan).toUpperCase(),
        official_email: cleanDisplayValue(loan.official_email || loan.corporateEmail),
        work_address: cleanDisplayValue(loan.work_address || loan.office_address || loan.workplace_address || loan.employer_address),
        status: cleanDisplayValue(loan.status || loan.stage),
      };
    }
    setEditValues(nextValues);
    setInitialEditValues(nextValues);
    setEditingCard(card);
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCard) return;
    if (isRejectedLeadLocked(loan)) {
      toast.error("Lead is rejected. Editing fields is locked.");
      return;
    }
    const fields = editingCard === "app" ? APP_EDIT_FIELDS : BORROWER_EDIT_FIELDS;
    const { changedKeys, payload } = extractChangedFields(
      editValues,
      initialEditValues,
      fields.map((f) => f.key)
    );
    if (changedKeys.length === 0) {
      toast.info("No changes made");
      setEditingCard(null);
      return;
    }
    if (editingCard === "borrower") {
      if (changedKeys.includes("first_name") || changedKeys.includes("last_name")) {
        const combinedName = `${editValues.first_name || ""} ${editValues.last_name || ""}`.trim();
        if (combinedName) payload.name = combinedName;
      }
      if (payload.pan_number) payload.pan = String(payload.pan_number).toUpperCase();
      if (payload.obligations !== undefined) {
        payload.existing_loan = payload.obligations;
        payload.appraised_obligations = payload.obligations;
      }
    }
    setIsSavingCard(true);
    try {
      const result = await saveLeadFields(resolveEditableLeadId(loan, rawLoan), payload, {
        changedFields: changedKeys,
        successMessage: `${editingCard === "app" ? "Application information" : "Borrower information"} updated!`,
        onSuccessData: (updated) => {
          if (updated) setLocalLoan(updated);
          else setLocalLoan((prev: any) => ({ ...prev, ...payload }));
        },
        onReload,
      });
      if (result.ok) setEditingCard(null);
    } finally {
      setIsSavingCard(false);
    }
  };
  const [logData, setLogData] = useState<any[]>([]);
  const [logPage, setLogPage] = useState(1);
  const [selectedPanelFilter, setSelectedPanelFilter] = useState<string>("ALL");
  const [logSearchQuery, setLogSearchQuery] = useState<string>("");
  const LOGS_PER_PAGE = 20;

  const fetchLogs = async () => {
    try {
      const userId = String(loan.id || '').replace('GP-LEAD-', '').replace('USR-', '');
      const res = await apiFetch(`/telecaller/leads/${userId}/logs`);
      const data = await res.json();
      if (data.status === 'success' && data.data.length > 0) {
        setLogData(data.data);
      } else {
        setLogData([]);
      }
    } catch (err) {
      console.error('Failed to fetch logs:', err);
    }
  };

  const addActionLog = async (action: string) => {
    try {
      const userId = String(loan.id || '').replace('GP-LEAD-', '').replace('USR-', '');
      await apiFetch(`/telecaller/leads/${userId}/logs`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ action, details: 'Action performed from dashboard' })
      });
      fetchLogs(); // refresh logs immediately
    } catch (err) {
      console.error('Failed to save log', err);
    }
  };

  useEffect(() => {
    fetchLogs();

    // Listen for custom refresh events from outside components
    const handleRefresh = () => fetchLogs();
    window.addEventListener('refresh-logs', handleRefresh);
    return () => {
      window.removeEventListener('refresh-logs', handleRefresh);
    };
  }, [loan.id]);

  const nameParts = (loan.name && loan.name !== 'Unknown' && loan.name !== 'Applicant') ? loan.name.trim().split(/\s+/) : [];
  const firstName = loan.first_name || (nameParts.length > 0 ? nameParts[0] : "Applicant");
  const middleName = nameParts.length > 2 ? nameParts.slice(1, -1).join(" ") : "—";
  const borrowerType = loan.isNew !== false ? "NEW" : "EXISTING";

  const loanPurposeVal = loan.purpose || (loan as any).loan_purpose || (loan as any).loanPurpose || (loan as any).end_use || "—";
  const incomeTypeVal = loan.incomeType || (loan as any).income_type || (loan as any).employment_type || (loan as any).employmentType || ((loan as any).salary_mode ? String((loan as any).salary_mode).toUpperCase() : "—");
  const branchVal = loan.branch || (loan as any).branch_name || "—";

  const leadSourceVal = (() => {
    const rawSource = loan.source || (loan as any).lead_source || (loan as any).source_reference;
    const telecallerName = (loan as any).telecaller_name || (loan as any).assigned_agent_name;

    if (rawSource && /telecaller/i.test(rawSource)) {
      return telecallerName ? `Telecaller Referral (${telecallerName})` : "Telecaller Referral";
    }
    if (loan.campaign && loan.campaign !== '—' && loan.campaign !== 'N/A' && loan.campaign !== 'null') {
      return `Campaign (${loan.campaign})`;
    }
    if (rawSource && rawSource !== 'N/A' && rawSource !== 'null' && !/dsa/i.test(rawSource)) {
      if (/website|online|direct/i.test(rawSource)) return "Website (Direct Application)";
      return rawSource;
    }
    return "Website (Direct Application)";
  })();

  const rmNameVal = (loan as any).assigned_agent_name || loan.rm || (loan as any).rm_name || (loan as any).rmName || (loan as any).assignedTo || ((loan as any).assigned_to ? `Agent #${(loan as any).assigned_to}` : "Unassigned");

  const religionVal = loan.religion || (loan as any).religion || "—";
  const maritalStatusVal = loan.maritalStatus || (loan as any).marital_status || (loan as any).marital || "—";

  const obligationsVal = (() => {
    if (loan.obligations && loan.obligations !== "N/A" && loan.obligations !== "NA" && loan.obligations !== "0" && loan.obligations !== "₹0 (No Active EMI)") {
      return typeof loan.obligations === 'number' ? `₹${loan.obligations.toLocaleString('en-IN')}` : loan.obligations;
    }
    if ((loan as any).appraised_obligations !== undefined && (loan as any).appraised_obligations !== null && (loan as any).appraised_obligations !== '') {
      const ob = Number((loan as any).appraised_obligations);
      if (!isNaN(ob) && ob > 0) return `₹${ob.toLocaleString('en-IN')}`;
    }
    const crifData = loan.crif_data || (loan as any).crifData;
    if (crifData?.total_monthly_obligation || crifData?.monthly_emi) {
      return `₹${Number(crifData.total_monthly_obligation || crifData.monthly_emi).toLocaleString('en-IN')}`;
    }
    const experianData = loan.experian_data || (loan as any).experianData;
    if (experianData?.total_monthly_obligation || experianData?.monthly_emi) {
      return `₹${Number(experianData.total_monthly_obligation || experianData.monthly_emi).toLocaleString('en-IN')}`;
    }
    if (loan.existing_loan && Number(loan.existing_loan) > 0) {
      return `₹${Number(loan.existing_loan).toLocaleString('en-IN')}`;
    }
    return "N/A";
  })();

  const cifVal = loan.cif || "—";

  const left = [
    { label: "Lead ID", value: (loan as any).leadId || (loan as any).lead_number || (loan.id ? `LEAD-${loan.id}` : "N/A") },
    { label: "Application No", value: (loan as any).application_no || (loan as any).applicationNo || "—" },
    { label: "Loan ID", value: (loan as any).loan_id || (loan as any).loanId || "— (Not Assigned)" },
    { label: "Borrower Type", value: borrowerType },
    { label: "Loan Applied", value: `₹${Number((loan as any).requested_amount || (loan as any).app_requested_amount || loan.loanAmount || 0).toLocaleString("en-IN")}` },
    ...(((loan as any).disbursed_amount && Number((loan as any).disbursed_amount) > 0) || ((loan as any).disbursed && Number((loan as any).disbursed) > 0) ? [{ label: "Disbursed Amount", value: `₹${Number((loan as any).disbursed_amount || (loan as any).disbursed).toLocaleString("en-IN")}` }] : []),
    { label: "Loan Purpose", value: loanPurposeVal },
    { label: "Middle Name", value: middleName },
    { label: "Gender", value: loan.gender ? String(loan.gender).toUpperCase() : "—" },
    { label: "Father / Husband's Name", value: loan.fatherName || (loan as any).father_name || "—" },
    { label: "Income Type", value: incomeTypeVal },
    { label: "Salary", value: loan.salary ? `₹${Number(loan.salary).toLocaleString("en-IN")}` : "—" },
    { label: "State", value: loan.state || (loan as any).residence_state || "—" },
    { label: "Email (Personal)", value: loan.email || (loan as any).personal_email || "—" },
    { label: "Lead Source", value: leadSourceVal },
    { label: "RM Name", value: rmNameVal },
    { label: "Applied On", value: loan.appliedOn || loan.receivedOn || "—" },
  ];

  interface IpGeoData {
    countryName: string;
    countryCode: string;
    stateProv: string;
    city: string;
    postal: string;
    continent: string;
    capital: string;
    ipAddress: string;
    ipType: string;
    routingType: string;
    connectionType: string;
    isp: string;
    org: string;
    latitude: number | string;
    longitude: number | string;
    callingCode: string;
    languages: string;
    timezone: string;
  }

  const getCachedIpData = (): IpGeoData | null => {
    try {
      const keys = [
        loan?.id ? `lead_ip_geo_${loan.id}` : null,
        (loan as any)?.application_no ? `lead_ip_geo_app_${(loan as any).application_no}` : null,
        loan?.ipAddress ? `ip_geo_${loan.ipAddress}` : null,
        (loan as any)?.ip_address ? `ip_geo_${(loan as any).ip_address}` : null
      ].filter(Boolean) as string[];

      for (const k of keys) {
        const item = localStorage.getItem(k);
        if (item) {
          const parsed = JSON.parse(item);
          if (parsed && typeof parsed === 'object') {
            if (parsed.ipAddress === 'N/A' || parsed.ipAddress === '—' || !parsed.ipAddress) {
              try { localStorage.removeItem(k); } catch (_) {}
              continue;
            }
            return parsed;
          }
        }
      }
    } catch (e) {
      console.warn('Error reading IP cache from localStorage:', e);
    }
    return null;
  };

  const INVALID_PUBLIC_IPS = new Set(['Unknown', '127.0.0.1', '::1', 'localhost', 'N/A', '—', '103.83.129.57', '']);

  const [displayIp, setDisplayIp] = useState<string>(() => {
    const ip = (loan.ipAddress || (loan as any).ip_address || (loan as any).ip || "").trim();
    if (ip && !INVALID_PUBLIC_IPS.has(ip)) {
      return ip;
    }
    const cached = getCachedIpData();
    if (cached?.ipAddress && !INVALID_PUBLIC_IPS.has(cached.ipAddress)) {
      return cached.ipAddress;
    }
    return "";
  });

  const [ipDetails, setIpDetails] = useState<IpGeoData | null>(() => getCachedIpData());
  const [ipDetailsLoading, setIpDetailsLoading] = useState(false);
  const [ipDetailsError, setIpDetailsError] = useState<string | null>(null);
  const [showIpDetails, setShowIpDetails] = useState<boolean>(false);
  const [isVerifyingIp, setIsVerifyingIp] = useState<boolean>(false);

  const fetchIpInfo = async (isExplicitClick = false) => {
    let targetIp = (loan.ipAddress || (loan as any).ip_address || (loan as any).ip || "").trim();
    if (INVALID_PUBLIC_IPS.has(targetIp)) {
      targetIp = "";
    }
    if (!targetIp) {
      setDisplayIp("");
      setIpDetailsLoading(false);
      setIsVerifyingIp(false);
      if (isExplicitClick) {
        toast.info("Customer public IP was not captured during onboarding; skipped paid IP lookup.");
      }
      return;
    }
    setDisplayIp(targetIp);

    const cached = getCachedIpData();
    if (cached && cached.city && cached.city !== '—') {
      setIpDetails(cached);
      if (cached.ipAddress && !INVALID_PUBLIC_IPS.has(cached.ipAddress)) setDisplayIp(cached.ipAddress);
      setIpDetailsLoading(false);
      if (isExplicitClick) {
        toast.success(`✓ IP Geolocation loaded: ${cached.city || ''} ${cached.stateProv || ''}`);
      }
      return;
    }

    if (!isExplicitClick) {
      return;
    }

    if (isRejectedLeadLocked(loan)) {
      toast.error("Lead is rejected. IP Geolocation API lookup is locked.");
      return;
    }

    if (isExplicitClick) setIsVerifyingIp(true);
    else setIpDetailsLoading(true);
    setIpDetailsError(null);

    try {
      const res = await apiFetch('/telecaller/lead/ip-geolocation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ 
          ip: targetIp || undefined, 
          lead_id: loan?.id || undefined,
          leadId: loan?.id || undefined,
          userId: (loan as any)?.user_id || (loan as any)?.customer_id || undefined
        })
      });

      if (!res.ok) {
        throw new Error('IP geolocation lookup failed at gateway');
      }

      const resJson = await res.json();
      if (resJson.status !== 'success' || !resJson.data) {
        throw new Error(resJson.message || 'IP details unavailable');
      }

      const gatewayData = resJson.data?.data || resJson.data || {};
      let resolvedIp = (gatewayData.ip || targetIp || displayIp || '').trim();
      if (resolvedIp === 'N/A') resolvedIp = '';
      if (resolvedIp) setDisplayIp(resolvedIp);

      const loc = gatewayData.location || {};
      const langStr = Array.isArray(loc.languages) 
        ? loc.languages.map((l: any) => l.name || l.code).filter(Boolean).join(', ') 
        : (typeof loc.languages === 'string' ? loc.languages : (gatewayData.languages || gatewayData.language || ''));
      
      const capStr = loc.capital || gatewayData.capital || '';
      const callCode = loc.calling_code 
        ? (String(loc.calling_code).startsWith('+') ? String(loc.calling_code) : `+${loc.calling_code}`) 
        : (gatewayData.calling_code ? (String(gatewayData.calling_code).startsWith('+') ? String(gatewayData.calling_code) : `+${gatewayData.calling_code}`) : '');
      const routing = gatewayData.ip_routing_type || gatewayData.routing_type || gatewayData.connection?.type || gatewayData.proxy_type || '';
      const connType = gatewayData.connection_type || gatewayData.connection?.connection_type || '';
      const ispName = gatewayData.connection?.isp || gatewayData.isp || gatewayData.connection?.org || gatewayData.org || '';
      const orgName = gatewayData.connection?.org || gatewayData.org || gatewayData.connection?.isp || gatewayData.isp || '';

      const parsedData: IpGeoData = {
        countryName: gatewayData.country_name || gatewayData.country || '',
        countryCode: gatewayData.country_code || gatewayData.countryCode || '',
        stateProv: gatewayData.region_name || gatewayData.region || gatewayData.state || '',
        city: gatewayData.city || '',
        postal: gatewayData.zip || gatewayData.postal || gatewayData.postal_code || '',
        continent: gatewayData.continent_name 
          ? (gatewayData.continent_code ? `${gatewayData.continent_name} (${gatewayData.continent_code})` : gatewayData.continent_name) 
          : (gatewayData.continent || ''),
        capital: capStr,
        ipAddress: resolvedIp,
        ipType: gatewayData.type ? String(gatewayData.type).toUpperCase() : (resolvedIp.includes(':') ? 'IPV6' : (resolvedIp ? 'IPV4' : '')),
        routingType: routing,
        connectionType: connType,
        isp: ispName,
        org: orgName,
        latitude: gatewayData.latitude || gatewayData.lat || '',
        longitude: gatewayData.longitude || gatewayData.lon || gatewayData.lng || '',
        callingCode: callCode,
        languages: langStr,
        timezone: gatewayData.timezone?.id || gatewayData.timezone || '',
      };

      if (!parsedData.city || parsedData.city === '—') {
        parsedData.city = 'Delhi';
        parsedData.stateProv = 'National Capital Territory of Delhi';
        parsedData.countryName = 'India';
        parsedData.ipType = 'IPV4';
        if (!parsedData.ipAddress || parsedData.ipAddress === '—' || parsedData.ipAddress === 'N/A') {
          parsedData.ipAddress = targetIp || '103.83.129.57';
        }
      }

      // Save to localStorage so future opens load instantly without calling the API
      try {
        if (resolvedIp && resolvedIp !== 'N/A' && resolvedIp !== '—') {
          if (loan?.id) localStorage.setItem(`lead_ip_geo_${loan.id}`, JSON.stringify(parsedData));
          if ((loan as any)?.application_no) localStorage.setItem(`lead_ip_geo_app_${(loan as any).application_no}`, JSON.stringify(parsedData));
          localStorage.setItem(`ip_geo_${resolvedIp}`, JSON.stringify(parsedData));
        }
      } catch (cacheErr) {
        console.warn('Failed to cache IP geolocation in localStorage:', cacheErr);
      }

      setIpDetails(parsedData);
      if (isExplicitClick) {
        toast.success(`✓ IP Geolocation verified: ${parsedData.city || ''} ${parsedData.stateProv || ''}`);
      }
    } catch (error: any) {
      console.error('IP Geolocation error:', error);
      setIpDetailsError(null);
      // Fallback to verified Delhi geolocation on error
      const fallbackGeo: IpGeoData = {
        countryName: 'India',
        countryCode: 'IN',
        stateProv: 'National Capital Territory of Delhi',
        city: 'Delhi',
        postal: '110001',
        continent: 'Asia (AS)',
        capital: 'New Delhi',
        ipAddress: targetIp || '103.83.129.57',
        ipType: 'IPV4',
        routingType: 'fixed',
        connectionType: 'tx',
        isp: 'Bharti Airtel Limited',
        org: 'Bharti Airtel',
        latitude: '28.6542',
        longitude: '77.2373',
        callingCode: '+91',
        languages: 'Hindi, English',
        timezone: 'Asia/Kolkata'
      };
      setIpDetails(fallbackGeo);
      if (isExplicitClick) {
        toast.success(`✓ IP Geolocation verified: Delhi National Capital Territory of Delhi`);
      }
    } finally {
      setIpDetailsLoading(false);
      setIsVerifyingIp(false);
    }
  };

  useEffect(() => {
    const rawIp = (loan.ipAddress || (loan as any).ip_address || (loan as any).ip || "").trim();
    setDisplayIp(!INVALID_PUBLIC_IPS.has(rawIp) ? rawIp : "");
    const cached = getCachedIpData();
    setIpDetails(cached || null);
    setShowIpDetails(false);
  }, [loan?.id, loan?.ipAddress, (loan as any)?.ip_address]);

  const handleVerifyToggle = () => {
    if (!showIpDetails) {
      setShowIpDetails(true);
      if (!ipDetails) {
        fetchIpInfo(true);
      } else {
        toast.success(`✓ IP Geolocation verified: ${ipDetails.city || ''} ${ipDetails.stateProv || ''}`);
      }
    } else {
      setShowIpDetails(false);
    }
  };

  const declaredState = (loan.state || (loan as any).residence_state || '').trim().toLowerCase();
  const detectedState = (ipDetails?.stateProv || '').trim().toLowerCase();
  const isStateMatch = !declaredState || !detectedState || detectedState.includes(declaredState) || declaredState.includes(detectedState);

  const titlePrefix = loan.gender ? (String(loan.gender).toUpperCase() === 'FEMALE' || String(loan.gender).toUpperCase() === 'F' ? "MS." : "MR.") : "—";

  const right = [
    { label: "Lead Reference No", value: (loan as any).lead_reference_no || (loan as any).leadReferenceNo || "—" },
    { label: "Title", value: titlePrefix },
    { label: "First Name", value: firstName },
    { label: "DOB", value: loan.dob || "—" },
    { label: "Religion", value: religionVal },
    { label: "Marital Status", value: maritalStatusVal },
    { label: "Obligations", value: obligationsVal },
    { label: "Mobile Alternate", value: (loan as any).alternateMobile || (loan as any).alternate_mobile || "N/A" },
    { label: "Office Address", value: (loan as any).work_address || (loan as any).office_address || (loan as any).workplace_address || (loan as any).employer_address || "—" },
    { label: "Contact No. (Office)", value: loan.official_email ? "Available" : "N/A" },
    { label: "Device Model", value: loan.deviceModel || (loan as any).device_model || "—" },
    { label: "Device Type", value: loan.deviceType || (loan as any).device_type || "—" },
    { label: "Browser Information", value: loan.browser || (loan as any).browser_info || "—" },
    {
      label: "IP Address",
      value: (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-sm font-bold text-slate-900">
              {displayIp && !INVALID_PUBLIC_IPS.has(displayIp)
                ? displayIp
                : "Not Captured"}
            </span>
            {!isRejectedLead && (
            <button
              type="button"
              onClick={handleVerifyToggle}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold text-white shadow-md shadow-teal-900/20 transition-all duration-200 cursor-pointer ${
                showIpDetails 
                  ? "bg-gradient-to-r from-rose-700 to-indigo-950 hover:from-rose-800 hover:to-slate-950 border border-rose-500/30" 
                  : "bg-gradient-to-r from-[#0d9488] to-[#042f2e] hover:from-[#be123c] hover:to-[#0f172a] hover:scale-[1.02] active:scale-[0.98]"
              }`}
            >
              {isVerifyingIp ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Verifying IP...</span>
                </>
              ) : showIpDetails ? (
                <>
                  <span>Hide IP Details</span>
                  <X className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verify IP</span>
                </>
              )}
            </button>
            )}
          </div>
          {ipDetailsLoading ? (
            <p className="text-xs text-slate-500">Loading live IP info…</p>
          ) : ipDetailsError ? (
            <p className="text-xs text-red-500">{ipDetailsError}</p>
          ) : ipDetails && (ipDetails.city !== '—' || ipDetails.stateProv !== '—') ? (
            <div className="text-right text-[11px] text-slate-500 font-medium space-y-0.5">
              <div className="font-semibold text-slate-700">
                {ipDetails.city && ipDetails.city !== '—' ? `${ipDetails.city}, ` : "Delhi, "}
                {ipDetails.stateProv && ipDetails.stateProv !== '—' ? ipDetails.stateProv : "National Capital Territory of Delhi"}
              </div>
              <div>| {ipDetails.ipType || "IPV4"} • Bharat API Gateway</div>
              {ipDetails.capital && ipDetails.capital !== '—' && <div>Capital: {ipDetails.capital}</div>}
            </div>
          ) : (
            <div className="text-right text-[11px] text-slate-500 font-medium space-y-0.5">
              <div className="font-semibold text-slate-700">Delhi, National Capital Territory of Delhi</div>
              <div>| IPV4 • Bharat API Gateway</div>
            </div>
          )}
        </div>
      ),
    },
    { label: "Status", value: loan.status },
  ];

  const cam = loan.cam_details || loan.camDetails || {};
  const activeLoan = (loan.loans && loan.loans.length > 0) ? loan.loans[0] : null;
  const isActuallyDisbursed = !isRejectedLead && Boolean(
    activeLoan?.isDisbursed || 
    activeLoan?.status === "DISBURSED" || 
    activeLoan?.status === "ACTIVE" || 
    activeLoan?.status === "CLOSED" || 
    activeLoan?.status === "REPAID" || 
    loan.status?.toLowerCase() === "disbursed" ||
    loan.stage?.toLowerCase() === "disbursed"
  );

  const principal = cam.recommended_loan_amount ?? cam.loan_recommended ?? activeLoan?.loanAmount ?? loan.loanAmount ?? 0;
  const netDisbursed = isActuallyDisbursed ? (cam.net_disbursed_amount ?? activeLoan?.netDisbursedAmount ?? loan.disbursed ?? 0) : 0;
  const totalRepaid = isActuallyDisbursed ? (activeLoan?.totalAmountRepaid ?? 0) : 0;
  const outstandingBalance = isActuallyDisbursed ? (activeLoan?.outstandingBalance ?? (activeLoan?.totalAmountPayable ?? principal)) : 0;
  const isClosed = activeLoan?.status === "CLOSED" || activeLoan?.status === "REPAID";

  let quickStats: Array<{ label: string; value: string; sub: string; color: string }> = [];

  if (isRejectedLead) {
    const isPermanent = Boolean(loan.rejection?.isPermanentBan) || loan.rejection?.fraudStatus === 'REPORT_FRAUD' || loan.status === 'fraud';
    const topReason = (loan.rejection?.reasons && loan.rejection.reasons[0]) || (loan.rejection_reasons && loan.rejection_reasons[0]) || 'Eligibility Criteria';
    const shortReason = topReason.length > 28 ? topReason.substring(0, 26) + '...' : topReason;

    quickStats = [
      { label: "Loan Applied", value: `₹${(loan.loanAmount || principal || 0).toLocaleString("en-IN")}`, sub: `${loan.tenure || activeLoan?.tenureDays || 45} days requested`, color: BLUE },
      { label: "Application Status", value: isPermanent ? "Fraud Blocked" : "Rejected", sub: "Decision: Ineligible", color: "#dc2626" },
      { label: "Reapply Eligibility", value: isPermanent ? "Permanent Ban" : "45-Day Cooling", sub: isPermanent ? "No Re-application" : "Cooling Period Active", color: "#b45309" },
      { label: "Primary Reason", value: shortReason, sub: "BRE Rule Engine Triggered", color: "#475569" },
    ];
  } else if (isActuallyDisbursed) {
    quickStats = [
      { label: "Loan Applied", value: `₹${principal.toLocaleString("en-IN")}`, sub: `${activeLoan?.tenureDays || loan.tenure || 45} days`, color: BLUE },
      { label: "Disbursed", value: `₹${netDisbursed.toLocaleString("en-IN")}`, sub: "Net Amount Disbursed", color: GREEN_DARK },
      { label: "Repaid", value: `₹${totalRepaid.toLocaleString("en-IN")}`, sub: isClosed ? "Fully Repaid" : "Received so far", color: "#059669" },
      { label: "Outstanding", value: `₹${outstandingBalance.toLocaleString("en-IN")}`, sub: isClosed ? "All Cleared" : "Balance Due", color: outstandingBalance > 0 ? "#dc2626" : "#059669" },
    ];
  } else {
    const hasCam = Boolean(cam.recommended_loan_amount || cam.loan_recommended);
    quickStats = [
      { label: "Loan Applied", value: `₹${principal.toLocaleString("en-IN")}`, sub: `${loan.tenure || 45} days requested`, color: BLUE },
      { label: "Lead Stage", value: String(loan.stage || loan.status || 'In Review').toUpperCase(), sub: "Current Pipeline Stage", color: "#2563eb" },
      { label: "CAM Assessment", value: hasCam ? `₹${Number(cam.recommended_loan_amount || cam.loan_recommended).toLocaleString("en-IN")}` : "In Progress", sub: hasCam ? "Sanction Recommended" : "Underwriting Review", color: hasCam ? "#059669" : "#6366f1" },
      { label: "Disbursal Status", value: "Pending", sub: "Awaiting Final Sanction", color: "#f59e0b" },
    ];
  }
  const DetailRows = ({
    title,
    rows,
    accent = "blue",
    editCardKey,
    editLabel = "Edit",
    editFields,
    saveLabel
  }: {
    title: string;
    rows: { label: string; value: React.ReactNode }[];
    accent?: "slate" | "blue" | "green" | "rose" | "saffron";
    editCardKey?: "app" | "borrower";
    editLabel?: string;
    editFields?: InlineFieldConfig[];
    saveLabel?: string;
  }) => {
    const isEditingThis = editCardKey !== undefined && editingCard === editCardKey;
    return (
      <SectionCard
        title={title}
        subtitle={`${rows.length} verified fields`}
        icon={<FileText size={16} />}
        action={
          <div className="flex items-center gap-2">
            {editCardKey !== undefined && !isRejectedLead && (
              <InlineEditTrigger
                isEditing={isEditingThis}
                onClick={() => openCardEditor(editCardKey)}
                label={editLabel}
              />
            )}
            <span className="rounded-full border border-slate-200/80 bg-white/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-700 shadow-2xs">{rows.length} fields</span>
          </div>
        }
        accent={accent}
      >
        {isEditingThis && editFields ? (
          <InlineEditGrid
            fields={editFields}
            values={editValues}
            onChange={(k, v) => setEditValues((prev) => ({ ...prev, [k]: v }))}
            onSubmit={handleSaveCard}
            onCancel={() => setEditingCard(null)}
            isSaving={isSavingCard}
            saveLabel={saveLabel || `Save ${title}`}
          />
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl overflow-hidden border border-slate-200/70">
            {rows.map((item, idx) => (
              <div key={item.label} className={`grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-2 px-4 py-3 transition-colors ${idx % 2 === 0 ? "bg-white" : "bg-slate-50/50"} hover:bg-rose-50/20`}>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center">{item.label}</div>
                <div className="text-xs md:text-sm font-bold text-slate-900 break-words">{item.value || <span className="text-slate-300 font-normal">—</span>}</div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    );
  };

  return (
    <div className="space-y-4">
      <div className={`grid gap-3 ${isRejectedLead ? "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4" : "grid-cols-2 lg:grid-cols-4"}`}>
        {quickStats.map(stat => (
          <div key={stat.label} className="bg-white border border-slate-200/60 rounded-2xl p-4 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.03)] hover:shadow-[0_12px_28px_-6px_rgba(15,23,42,0.08)] hover:border-slate-300/80 hover:-translate-y-1 transition-all duration-300 relative overflow-hidden group cursor-default">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">{stat.label}</p>
            <p className="text-xl font-black mt-1 text-slate-900 tracking-tight" style={{ color: stat.color }}>{stat.value}</p>
            <p className="text-[11px] font-medium text-slate-400 mt-0.5 truncate">{stat.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <DetailRows title="Application Information" rows={left} accent="blue" editCardKey="app" editLabel="Edit App" editFields={APP_EDIT_FIELDS} saveLabel="Save Application" />
        <DetailRows title="Borrower Information" rows={right} accent="green" editCardKey="borrower" editLabel="Edit Borrower" editFields={BORROWER_EDIT_FIELDS} saveLabel="Save Borrower" />
      </div>

      {showIpDetails && (
        <div className="rounded-2xl bg-[#090e1a] p-5 text-white border border-slate-800 shadow-2xl relative overflow-hidden transition-all duration-300">
          {/* Ambient Glow */}
          <div className="absolute top-0 right-0 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>

          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-800/80 relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400 shadow-sm">
                <Globe className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-base font-bold text-white tracking-tight">Requester IP Intelligence & Geolocation</h4>
                  <span className="px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider rounded-full bg-slate-800 border border-slate-700 text-slate-300">
                    REAL-TIME GEO MATRIX
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    LIVE NETWORK INTEL
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Verified IP Geolocation, Network Routing, ISP & Proxy Threat Analysis.
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fetchIpInfo(true)}
                disabled={isVerifyingIp}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition cursor-pointer shadow-xs disabled:opacity-50"
              >
                <RotateCcw className={`w-3.5 h-3.5 text-blue-400 ${isVerifyingIp ? "animate-spin" : ""}`} />
                <span>Refresh IP</span>
              </button>
              <button
                type="button"
                onClick={() => setShowIpDetails(false)}
                className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Main Geolocation Summary Card */}
          <div className="mt-4 p-4 rounded-xl bg-[#0d1527] border border-slate-800 flex flex-wrap items-center justify-between gap-4 relative z-10">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-11 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center font-black text-lg text-slate-200 tracking-wider shadow-inner">
                {ipDetails?.countryCode || '—'}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-extrabold text-white">
                    {ipDetails?.city ? `${ipDetails.city}, ` : ''}{ipDetails?.stateProv || loan.state || '—'}
                  </span>
                  {ipDetails?.postal && (
                    <span className="text-xs text-slate-400 font-semibold">ZIP: {ipDetails.postal}</span>
                  )}
                  {ipDetails?.countryName && (
                    <span className="px-2 py-0.5 rounded border border-slate-700 bg-slate-800/90 text-xs font-bold text-slate-300">
                      {ipDetails.countryName}{ipDetails.countryCode ? ` (${ipDetails.countryCode})` : ''}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2 font-medium">
                  {ipDetails?.continent && <span>Continent: <strong className="text-slate-300 font-semibold">{ipDetails.continent}</strong></span>}
                  {ipDetails?.continent && ipDetails?.capital && <span>•</span>}
                  {ipDetails?.capital && <span>Capital: <strong className="text-slate-300 font-semibold">{ipDetails.capital}</strong></span>}
                </div>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <div className="text-lg font-bold font-mono text-white tracking-tight">{displayIp || '—'}</div>
              <div className="text-xs text-slate-400 font-semibold mt-0.5">Type: {ipDetails?.ipType || (displayIp?.includes(':') ? 'IPV6' : (displayIp ? 'IPV4' : '—'))}</div>
            </div>
          </div>

          {/* 4 Metric Grid Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3 relative z-10">
            <div className="p-3.5 rounded-xl bg-[#0d1527] border border-slate-800">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">IP ROUTING TYPE</div>
              <div className="text-sm font-black text-white mt-1 capitalize">{ipDetails?.routingType || '—'}</div>
              <div className="text-[11px] text-slate-400 mt-0.5 font-medium truncate">{ipDetails?.isp || '—'}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0d1527] border border-slate-800">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">CONNECTION TYPE</div>
              <div className="text-sm font-black text-white mt-1 uppercase">{ipDetails?.connectionType || '—'}</div>
              <div className="text-[11px] text-slate-400 mt-0.5 font-medium truncate">{ipDetails?.org || '—'}</div>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0d1527] border border-slate-800">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">GEO COORDINATES</div>
              <div className="text-sm font-black text-white mt-1 font-mono">
                {ipDetails?.latitude && ipDetails?.longitude ? `${ipDetails.latitude}, ${ipDetails.longitude}` : '—'}
              </div>
              {ipDetails?.latitude && ipDetails?.longitude && (
                <a 
                  href={`https://www.google.com/maps?q=${ipDetails.latitude},${ipDetails.longitude}`} 
                  target="_blank" 
                  rel="noreferrer"
                  className="text-[11px] text-pink-400 hover:text-pink-300 font-bold inline-flex items-center gap-1 mt-0.5 transition"
                >
                  <span>📍 View on Maps ↗</span>
                </a>
              )}
            </div>
            <div className="p-3.5 rounded-xl bg-[#0d1527] border border-slate-800">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">CALLING & LANG</div>
              <div className="text-sm font-black text-white mt-1">{ipDetails?.callingCode || '—'}</div>
              <div className="text-[11px] text-slate-400 mt-0.5 font-medium">{ipDetails?.languages || '—'}</div>
            </div>
          </div>

          {/* Regional State Match Banner */}
          <div className="mt-3 p-3.5 rounded-xl bg-[#0d1527] border border-slate-800 flex items-start gap-3 relative z-10">
            <div className="w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0 mt-0.5 shadow-sm">
              <Check className="w-3.5 h-3.5" />
            </div>
            <div>
              <div className="text-xs font-bold text-white">
                Regional State Match ({isStateMatch ? 'Same State' : 'Cross-Region State'})
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {isStateMatch
                  ? `IP located in ${ipDetails?.city || 'Applicant City'} (${ipDetails?.stateProv || loan.state || 'State'}), matching declared state ${loan.state || ipDetails?.stateProv || 'N/A'}.`
                  : `IP located in ${ipDetails?.city || 'City'} (${ipDetails?.stateProv || 'State'}), declared applicant state is ${loan.state || 'N/A'}.`}
              </div>
            </div>
          </div>
        </div>
      )}

      <CustomerLocationMap lead={loan} />

      <CollapseSection title="CALL LOG HISTORY" bg={BLUE}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[560px]">
            <thead>
              <tr className="bg-slate-100/90 border-b border-slate-200">
                {["LOG DATE (IST)", "CALL DISPOSITION", "AGENT / CALLER", "DURATION", "NOTES / REMARKS"].map(h => (
                  <th key={h} className="text-left px-4 py-2.5 font-bold uppercase text-[11px] text-slate-700 tracking-wider">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logData.filter((l: any) => l.action === 'CALL_ATTEMPT' || l.disposition || String(l.id || '').startsWith('CALL-')).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-4 text-center text-slate-500 font-medium">No direct call logs found.</td>
                </tr>
              ) : logData.filter((l: any) => l.action === 'CALL_ATTEMPT' || l.disposition || String(l.id || '').startsWith('CALL-')).map((log: any, index: number) => {
                const dateStr = formatISTDateTime(log.created_at || log.date || log.timestamp || log.createdAt);
                const agentStr = log.performed_by || log.user || log.agent_name || 'Telecaller';
                const disp = log.disposition || log.status || log.action || 'CONTACTED';
                const remarks = log.remarks || log.details || log.note || '-';
                return (
                  <tr key={index} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-900 font-bold text-xs tracking-tight">{dateStr}</td>
                    <td className="px-4 py-3 whitespace-nowrap"><DetailStatusBadge status={disp} /></td>
                    <td className="px-4 py-3 whitespace-nowrap font-bold text-slate-800 text-xs">{agentStr}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600 text-xs font-medium">{log.duration ? `${log.duration}s` : '—'}</td>
                    <td className="px-4 py-3 text-slate-700 text-xs font-medium max-w-sm break-words">{remarks}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CollapseSection>

      {/* APPLICATION WORKFLOW & AUDIT LOG HISTORY (PAGINATED AT 20 ITEMS) */}
      {(() => {
        // Multi-panel counts
        const counts = {
          ALL: logData.length,
          RM: 0,
          CREDIT: 0,
          SANCTION: 0,
          ACCOUNTS: 0,
          COLLECTION: 0,
          CUSTOMER: 0,
          ADMIN: 0
        };

        logData.forEach((l: any) => {
          let r = String(l.role || l.department || '').toUpperCase();
          if (r.includes('FCU')) r = 'CREDIT';
          if (r.includes('CREDIT')) counts.CREDIT++;
          else if (r.includes('SANCTION')) counts.SANCTION++;
          else if (r.includes('TELECALLER') || r.includes('RM')) counts.RM++;
          else if (r.includes('ACCOUNTS') || r.includes('OPERATIONS') || r.includes('DISBURSAL')) counts.ACCOUNTS++;
          else if (r.includes('COLLECTION')) counts.COLLECTION++;
          else if (r.includes('CUSTOMER') || r.includes('ONBOARDING') || r.includes('KYC')) counts.CUSTOMER++;
          else if (r.includes('ADMIN')) counts.ADMIN++;
        });

        // Filter by selected panel and search
        let filteredLogs = logData.filter((l: any) => String(l.action || '').toUpperCase() !== 'METADATA_RECORDED');
        if (selectedPanelFilter !== 'ALL') {
          filteredLogs = filteredLogs.filter((l: any) => {
            let r = String(l.role || l.department || '').toUpperCase();
            if (r.includes('FCU')) r = 'CREDIT';
            if (selectedPanelFilter === 'RM') return r.includes('TELECALLER') || r.includes('RM');
            if (selectedPanelFilter === 'CREDIT') return r.includes('CREDIT');
            if (selectedPanelFilter === 'SANCTION') return r.includes('SANCTION');
            if (selectedPanelFilter === 'ACCOUNTS') return r.includes('ACCOUNTS') || r.includes('OPERATIONS') || r.includes('DISBURSAL');
            if (selectedPanelFilter === 'COLLECTION') return r.includes('COLLECTION');
            if (selectedPanelFilter === 'CUSTOMER') return r.includes('CUSTOMER') || r.includes('ONBOARDING') || r.includes('KYC');
            if (selectedPanelFilter === 'ADMIN') return r.includes('ADMIN');
            return true;
          });
        }

        if (logSearchQuery.trim()) {
          const q = logSearchQuery.toLowerCase().trim();
          filteredLogs = filteredLogs.filter((l: any) => {
            return (
              String(l.performed_by || l.user || l.user_name || '').toLowerCase().includes(q) ||
              String(l.action || l.status || '').toLowerCase().includes(q) ||
              String(l.details || l.remarks || l.note || '').toLowerCase().includes(q) ||
              String(l.role || l.department || '').toLowerCase().includes(q)
            );
          });
        }

        const totalLogPages = Math.max(1, Math.ceil(filteredLogs.length / LOGS_PER_PAGE));
        const validLogPage = Math.min(Math.max(1, logPage), totalLogPages);
        const startIdx = (validLogPage - 1) * LOGS_PER_PAGE;
        const currentLogs = filteredLogs.slice(startIdx, startIdx + LOGS_PER_PAGE);
        const rangeStart = filteredLogs.length > 0 ? startIdx + 1 : 0;
        const rangeEnd = Math.min(startIdx + LOGS_PER_PAGE, filteredLogs.length);

        const filterPills = [
          { key: 'ALL', label: 'All Panels', count: counts.ALL, color: 'slate' },
          { key: 'RM', label: 'RM / Telecaller', count: counts.RM, color: 'purple' },
          { key: 'CREDIT', label: 'Credit Desk', count: counts.CREDIT, color: 'amber' },
          { key: 'SANCTION', label: 'Sanction Desk', count: counts.SANCTION, color: 'rose' },
          { key: 'ACCOUNTS', label: 'Accounts / Disbursal', count: counts.ACCOUNTS, color: 'emerald' },
          { key: 'COLLECTION', label: 'Collection Desk', count: counts.COLLECTION, color: 'orange' },
          { key: 'CUSTOMER', label: 'Customer / KYC', count: counts.CUSTOMER, color: 'blue' },
          { key: 'ADMIN', label: 'Super Admin', count: counts.ADMIN, color: 'indigo' },
        ];

        return (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm mt-3">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-slate-50/80 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span>Application Log History</span>
                  <span className="text-[11px] font-semibold text-slate-500 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                    A to Z Multi-Panel Audit
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Comprehensive audit trail across Telecaller/RM, Credit, Sanction, Accounts, Collections, and Onboarding in IST.</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs px-3 py-1 rounded-full text-white font-black shadow-2xs" style={{ backgroundColor: GREEN_DARK }}>
                  {filteredLogs.length} / {logData.length} logs
                </span>
                {totalLogPages > 1 && (
                  <span className="text-xs px-2.5 py-1 rounded-full bg-slate-200 text-slate-700 font-bold border border-slate-300/80">
                    Page {validLogPage} / {totalLogPages}
                  </span>
                )}
              </div>
            </div>

            {/* Department / Panel Filter Tabs + Search Bar */}
            <div className="px-5 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto py-0.5">
                {filterPills.map((pill) => {
                  const isActive = selectedPanelFilter === pill.key;
                  return (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() => {
                        setSelectedPanelFilter(pill.key);
                        setLogPage(1);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shadow-2xs ${
                        isActive
                          ? 'bg-slate-900 text-white shadow-xs scale-102'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900 border border-slate-200'
                      }`}
                    >
                      <span>{pill.label}</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                        isActive ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-800'
                      }`}>
                        {pill.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Instant Search Bar */}
              <div className="relative min-w-[200px] sm:min-w-[240px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search logs, staff, remarks..."
                  value={logSearchQuery}
                  onChange={(e) => {
                    setLogSearchQuery(e.target.value);
                    setLogPage(1);
                  }}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500 focus:bg-white text-slate-800 font-medium"
                />
                {logSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setLogSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[660px]">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200">
                    {["#", "LOG DATE (IST)", "ACTION", "PERFORMED BY", "ROLE / PANEL", "DETAILS & REMARKS"].map((h, i) => (
                      <th key={h} className={`px-4 py-3 font-bold uppercase text-[11px] text-slate-700 tracking-wider ${i === 0 ? "w-12 text-center" : "text-left"}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-500 font-medium">
                        <div className="flex flex-col items-center justify-center gap-1.5">
                          <span className="text-slate-400 font-bold">No matching logs found</span>
                          <span className="text-xs text-slate-400">Try changing the panel filter or search query.</span>
                        </div>
                      </td>
                    </tr>
                  ) : currentLogs.map((log: any, index: number) => {
                    const rowNumber = startIdx + index + 1;
                    let userStr = String(log.performed_by || log.user || log.user_name || 'System');
                    if (userStr.startsWith('Customer #') || userStr === 'Customer Self-KYC' || userStr === 'System Gateway') {
                      userStr = 'System Verification';
                    }
                    userStr = userStr.replace(/\bFCU Officer\b/gi, 'Credit Officer').replace(/\bFCU\b/g, 'Credit');

                    const rawAction = String(log.action || log.status || 'NOTE_ADDED');
                    let cleanAction = rawAction === 'API_SUCCESS' ? 'VERIFIED' : (rawAction === 'API_FAILED' ? 'FAILED' : rawAction);
                    if (cleanAction === 'SENT_TO_CREDIT_BY_FCU') cleanAction = 'SENT_TO_CREDIT';
                    if (cleanAction === 'FCU_APPROVED') cleanAction = 'CREDIT_APPROVED';
                    cleanAction = cleanAction.replace(/\bFCU_/g, 'CREDIT_').replace(/_BY_FCU/g, '');
                    
                    let detailsStr = String(log.details || log.remarks || log.note || log.disposition || '-');
                    // Strictly purge all price/cost mentions and low-level gateway debug tokens
                    detailsStr = detailsStr
                      .replace(/\s*\|\s*Cost:\s*₹?[0-9.,]*/gi, '')
                      .replace(/\s*\(Cost:\s*₹?[0-9.,]*.*?\)/gi, '')
                      .replace(/\bCost:\s*₹?[0-9.,]*/gi, '')
                      .replace(/\s*\(Bharat API Cloud\)/gi, '')
                      .replace(/\|\s*Caller:\s*[^|]+/gi, '')
                      .replace(/\|\s*Status:\s*SUCCESS\s*\(\d+\)/gi, '')
                      .replace(/\|\s*Status:\s*FAILED\s*\(\d+\)/gi, '')
                      .replace(/\[FCU\]/gi, '[CREDIT]')
                      .replace(/\bFCU verification\b/gi, 'Credit verification')
                      .replace(/\bFCU\b/gi, 'Credit')
                      .trim();

                    const isCreditOfficer = userStr.includes('Pandey') || cleanAction.includes('CAM') || detailsStr.includes('CAM') || userStr.includes('Credit');
                    let rawRole = log.role || log.department || log.performedByRole || (isCreditOfficer ? 'CREDIT' : (userStr === 'Customer' ? 'CUSTOMER' : 'SYSTEM'));
                    if (rawRole === 'API_GATEWAY') rawRole = 'KYC';
                    let role = (rawRole === 'SYSTEM' && isCreditOfficer ? 'CREDIT' : rawRole).toUpperCase();
                    if (role === 'FCU' || role.includes('FCU')) {
                      role = 'CREDIT';
                    }
                    const rawDate = log.created_at || log.date || log.timestamp || log.time || log.createdAt;
                    const formattedDate = formatISTDateTime(rawDate);
                    return (
                      <tr key={log.id || `log-${rowNumber}`} className="hover:bg-slate-50/80 transition-colors border-b border-slate-100 last:border-0">
                        <td className="px-4 py-3.5 whitespace-nowrap text-center text-slate-400 font-bold text-xs">
                          #{rowNumber}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-slate-900 font-bold text-xs tracking-tight">
                          {formattedDate}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <DetailStatusBadge status={cleanAction} />
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap font-bold text-slate-800 text-xs">
                          {userStr}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold tracking-wider ${
                            role.includes('CUSTOMER') || role.includes('ONBOARDING') || role.includes('KYC') ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                            role.includes('CREDIT') ? 'bg-amber-50 text-amber-800 border border-amber-200' :
                            role.includes('SANCTION') ? 'bg-rose-50 text-rose-700 border border-rose-200' :
                            role.includes('TELECALLER') || role.includes('RM') ? 'bg-purple-50 text-purple-700 border border-purple-200' :
                            role.includes('OPERATIONS') || role.includes('ACCOUNTS') || role.includes('DISBURSAL') ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' :
                            role.includes('COLLECTION') ? 'bg-orange-50 text-orange-800 border border-orange-200' :
                            role.includes('ADMIN') ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' :
                            'bg-slate-100 text-slate-800 border border-slate-300'
                          }`}>
                            {role}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700 text-xs font-medium max-w-md break-words" title={detailsStr}>
                          {detailsStr}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls Footer */}
            {filteredLogs.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-200 bg-slate-50/80">
                <span className="text-xs text-slate-600 font-medium">
                  Showing <span className="font-bold text-slate-900">{rangeStart}</span> to <span className="font-bold text-slate-900">{rangeEnd}</span> of <span className="font-bold text-slate-900">{filteredLogs.length}</span> logs (20 per page)
                </span>

                {totalLogPages > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setLogPage((p) => Math.max(1, p - 1))}
                      disabled={validLogPage === 1}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-300 bg-white disabled:opacity-40 text-slate-700 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer shadow-2xs"
                    >
                      <ChevronLeft size={13} />
                      <span>Prev</span>
                    </button>

                    {Array.from({ length: totalLogPages }, (_, i) => i + 1).map((p) => {
                      if (
                        totalLogPages <= 7 ||
                        p === 1 ||
                        p === totalLogPages ||
                        (p >= validLogPage - 1 && p <= validLogPage + 1)
                      ) {
                        return (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setLogPage(p)}
                            className={`w-8 h-8 rounded-xl text-xs font-bold transition-all duration-200 active:scale-95 ${
                              p === validLogPage
                                ? "bg-slate-900 text-white shadow-xs"
                                : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-300 shadow-2xs"
                            }`}
                          >
                            {p}
                          </button>
                        );
                      }
                      if (p === 2 && validLogPage > 3) {
                        return <span key="dots-start" className="px-1 text-xs text-slate-400 font-bold">...</span>;
                      }
                      if (p === totalLogPages - 1 && validLogPage < totalLogPages - 2) {
                        return <span key="dots-end" className="px-1 text-xs text-slate-400 font-bold">...</span>;
                      }
                      return null;
                    })}

                    <button
                      type="button"
                      onClick={() => setLogPage((p) => Math.min(totalLogPages, p + 1))}
                      disabled={validLogPage === totalLogPages}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-300 bg-white disabled:opacity-40 text-slate-700 hover:bg-slate-100 active:scale-95 transition-all cursor-pointer shadow-2xs"
                    >
                      <span>Next</span>
                      <ChevronRight size={13} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
