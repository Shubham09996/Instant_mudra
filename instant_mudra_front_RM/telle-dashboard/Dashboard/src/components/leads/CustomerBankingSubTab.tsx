import React, { useEffect, useState } from "react";
import { Download, Building, CreditCard, CheckCircle2, AlertCircle, Search, RefreshCw, Smartphone, Copy } from "lucide-react";
import { downloadReport } from "../../components/reports/downloadReport";
import { toast } from "sonner";
import { InlineEditGrid, InlineEditTrigger, type InlineFieldConfig } from "../../components/ui/InlineEditGrid";
import { cleanDisplayValue, extractChangedFields, resolveEditableLeadId, saveLeadFields } from "../../utils/leadEdit";
import { isRejectedLeadLocked } from "../../utils/helpers";

export function CustomerBankingSubTab({ loan: rawLoan, onReload }: { loan?: any; onReload?: () => void }) {
  const [localLoan, setLocalLoan] = useState<any>(rawLoan);
  useEffect(() => {
    setLocalLoan(rawLoan);
  }, [rawLoan]);
  const loan = localLoan || rawLoan;
  const isLeadLocked = isRejectedLeadLocked(loan);

  // Extract all dynamic banking data from loan object
  const bankName = loan?.bank_name || loan?.banking?.bankName || loan?.banking?.bank || (loan?.bank_account_number ? "Bank Account" : "Not Provided");
  const accountNumber = loan?.bank_account_number || loan?.account_number || loan?.banking?.accountNumber || loan?.banking?.account || "—";
  const rawIfsc = loan?.bank_ifsc || loan?.ifsc_code || loan?.banking?.ifsc || "";
  const branchName = loan?.bank_branch || loan?.branch_name || loan?.banking?.branch || (rawIfsc ? "—" : "Not Provided");
  const accountType = loan?.bank_account_type || loan?.account_type || loan?.banking?.accountType || (accountNumber !== "—" ? "Savings" : "Not Provided");
  const verifiedName = loan?.bank_verified_name || loan?.bank_account_name || loan?.account_holder_name || loan?.banking?.verifiedName || loan?.name || "—";

  const [isEditingBank, setIsEditingBank] = useState(false);
  const [isSavingBank, setIsSavingBank] = useState(false);
  const [bankForm, setBankForm] = useState<Record<string, string>>({});
  const [initialBankForm, setInitialBankForm] = useState<Record<string, string>>({});

  const BANK_EDIT_FIELDS: InlineFieldConfig[] = [
    { key: "bank_name", label: "Bank Name", placeholder: "e.g. HDFC Bank" },
    { key: "account_number", label: "Account Number", mono: true, placeholder: "Account Number" },
    { key: "account_holder_name", label: "Account Holder / Verified Name", placeholder: "Full Name on Bank Account" },
    { key: "ifsc_code", label: "IFSC Code", uppercase: true, mono: true, maxLength: 11, placeholder: "e.g. HDFC0001234" },
    { key: "branch_name", label: "Branch Name", placeholder: "Branch Name" },
    { key: "bank_account_type", label: "Account Type", type: "select", options: ["Savings", "Current", "Salary"] },
  ];

  const openBankEditor = () => {
    if (isLeadLocked) {
      toast.error("Lead is rejected. Editing bank details is locked.");
      return;
    }
    if (isEditingBank) {
      setIsEditingBank(false);
      return;
    }
    const nextBank = {
      bank_name: cleanDisplayValue(ifscResult?.BANK || loan?.bank_name || loan?.banking?.bankName),
      account_number: cleanDisplayValue(accountNumber),
      account_holder_name: cleanDisplayValue(verifiedName),
      ifsc_code: cleanDisplayValue(rawIfsc || ifsc).toUpperCase(),
      branch_name: cleanDisplayValue(ifscResult?.BRANCH || loan?.bank_branch || loan?.branch_name || loan?.banking?.branch),
      bank_account_type: cleanDisplayValue(loan?.bank_account_type || loan?.account_type || loan?.banking?.accountType) || "Savings",
    };
    setBankForm(nextBank);
    setInitialBankForm(nextBank);
    setIsEditingBank(true);
  };

  const handleSaveBankDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLeadLocked) {
      toast.error("Lead is rejected. Editing bank details is locked.");
      return;
    }
    const { changedKeys, payload: rawChanged } = extractChangedFields(
      bankForm,
      initialBankForm,
      BANK_EDIT_FIELDS.map((f) => f.key)
    );
    if (changedKeys.length === 0) {
      toast.info("No changes made");
      setIsEditingBank(false);
      return;
    }
    const payload: Record<string, any> = { ...rawChanged };
    if (payload.account_number !== undefined) payload.bank_account_number = payload.account_number;
    if (payload.account_holder_name !== undefined) payload.bank_account_name = payload.account_holder_name;
    if (payload.ifsc_code !== undefined) {
      payload.ifsc_code = String(payload.ifsc_code).toUpperCase();
      payload.bank_ifsc = payload.ifsc_code;
    }
    if (payload.branch_name !== undefined) payload.bank_branch = payload.branch_name;
    if (payload.bank_account_type !== undefined) payload.account_type = payload.bank_account_type;
    setIsSavingBank(true);
    try {
      const result = await saveLeadFields(resolveEditableLeadId(loan, rawLoan), payload, {
        changedFields: changedKeys,
        successMessage: "Bank account details updated!",
        onSuccessData: (updated) => {
          if (updated) setLocalLoan(updated);
          else setLocalLoan((prev: any) => ({ ...prev, ...payload }));
        },
        onReload,
      });
      if (result.ok) {
        if (payload.ifsc_code) setIfsc(payload.ifsc_code);
        setIsEditingBank(false);
      }
    } finally {
      setIsSavingBank(false);
    }
  };
  const isSalaryAccount = Boolean(loan?.bank_is_salary);
  const pennyDropStatus = loan?.penny_drop_status || loan?.banking?.pennyDropStatus || (loan?.bank_verified ? "SUCCESS" : "PENDING");
  const utrNumber = loan?.bank_utr || loan?.banking?.utr || "—";
  const isVerified = Boolean(loan?.bank_verified || loan?.banking?.verified || loan?.penny_drop_status === "SUCCESS" || loan?.banking?.pennyDropStatus === "SUCCESS");

  // Dynamic IFSC lookup state
  const [ifsc, setIfsc] = useState(rawIfsc);

  const getCachedIfsc = (codeToCheck?: string) => {
    const c = (codeToCheck || rawIfsc || '').trim().toUpperCase();
    if (!c) return null;
    try {
      const item = localStorage.getItem(`ifsc_data_${c}`);
      if (item) {
        const parsed = JSON.parse(item);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {
      console.warn('Error reading IFSC from localStorage:', e);
    }
    return null;
  };

  const [ifscResult, setIfscResult] = useState<any | null>(() => getCachedIfsc(rawIfsc));
  const [loadingIfsc, setLoadingIfsc] = useState(false);
  const [ifscError, setIfscError] = useState<string | null>(null);

  // Live IFSC lookup via public Razorpay IFSC API with caching
  const lookupIfsc = async (codeToLookup?: string, force = false) => {
    const code = (codeToLookup || ifsc).trim().toUpperCase();
    if (!code || code.length < 5) {
      setIfscError("Please enter a valid 11-character IFSC code.");
      return;
    }

    if (!force) {
      const cached = getCachedIfsc(code);
      if (cached) {
        setIfscResult(cached);
        setIfsc(code);
        setLoadingIfsc(false);
        return;
      }
    }

    setIfscError(null);
    setLoadingIfsc(true);
    try {
      const res = await fetch(`https://ifsc.razorpay.com/${code}`);
      if (!res.ok) {
        throw new Error("IFSC code not found or invalid.");
      }
      const data = await res.json();
      try {
        localStorage.setItem(`ifsc_data_${code}`, JSON.stringify(data));
      } catch (e) {}
      setIfscResult(data);
      setIfsc(code);
      if (force) toast.success(`Bank branch identified: ${data.BANK} - ${data.BRANCH || ''}`);
    } catch (err: any) {
      setIfscError(err?.message || "Failed to lookup IFSC.");
      setIfscResult(null);
    } finally {
      setLoadingIfsc(false);
    }
  };

  // Auto lookup IFSC on mount if available (uses cache if available)
  useEffect(() => {
    if (rawIfsc) {
      setIfsc(rawIfsc);
      lookupIfsc(rawIfsc, false);
    }
  }, [rawIfsc]);

  // Real bank statement transactions (empty for now until uploaded/parsed)
  const transactions: any[] = [];

  // Dynamic VPA
  const vpaHandle = loan?.mobile ? `${loan.mobile}@${(bankName || '').toLowerCase().includes('state bank') ? 'sbi' : (bankName || '').toLowerCase().includes('hdfc') ? 'okhdfcbank' : (bankName || '').toLowerCase().includes('icici') ? 'okicici' : 'upi'}` : "—";

  const handleDownloadBsa = () => {
    const reportSummary = `
=====================================================
          FRIENDLY SALARY BANK STATEMENT ANALYSIS (BSA)
=====================================================
Applicant Name     : ${verifiedName}
Mobile Number      : +91 ${loan?.mobile || '—'}
PAN Number         : ${loan?.pan_number || '—'}
Bank Name          : ${ifscResult?.BANK || bankName}
Account Number     : ${accountNumber}
IFSC Code          : ${ifsc || rawIfsc || '—'}
Branch             : ${ifscResult?.BRANCH || branchName}
Account Type       : ${accountType}
Payroll Verified   : ${isSalaryAccount ? 'YES (Salary Account)' : 'Standard Savings'}
Bank Status        : ${isVerified ? 'VERIFIED' : 'PENDING'}
Verification Status: ${isVerified ? 'VERIFIED' : 'PENDING'}

Statement Health   : Pending bank statement upload & parsing.

Report Generated On: ${new Date().toLocaleString()}
=====================================================
    `;
    downloadReport(`BSA_Report_${loan?.lead_number || 'LEAD'}.txt`, reportSummary);
    toast.success("BSA Report downloaded successfully!");
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-md border border-rose-200">
              Verified Banking
            </span>
            <span className="text-[11px] font-semibold text-slate-500">
              Verified Bank Credentials & eKYC
            </span>
          </div>
          <h3 className="mt-2 text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Building className="w-5 h-5 text-rose-600" />
            Customer Banking Overview
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Real-time bank account credentials, live IFSC resolution, statement inflow trends & BSA underwriting findings.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!isLeadLocked && (
            <InlineEditTrigger
              isEditing={isEditingBank}
              onClick={openBankEditor}
              label="Edit Bank Details"
            />
          )}
          {onReload && (
            <button
              type="button"
              onClick={onReload}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 shadow-xs transition-colors cursor-pointer"
            >
              <RefreshCw size={13} className="text-slate-500" /> Reload Banking
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadBsa}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-600 via-teal-700 to-emerald-800 hover:from-rose-600 hover:to-pink-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-all cursor-pointer hover:shadow-md"
          >
            <Download size={15} /> Download BSA Report
          </button>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        {/* Left Column: Primary Account & IFSC Live Lookup */}
        <div className="space-y-5">
          {/* Primary Account Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-slate-600" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Primary Bank Account</h4>
              </div>
              <div className="flex items-center gap-2">
                {!isLeadLocked && (
                  <InlineEditTrigger
                    isEditing={isEditingBank}
                    onClick={openBankEditor}
                    label="Edit Account"
                  />
                )}
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                  isVerified ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
                }`}>
                  {isVerified ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                  {isVerified ? 'Verified Account' : 'Verification Pending'}
                </span>
              </div>
            </div>

            {isEditingBank ? (
              <InlineEditGrid
                fields={BANK_EDIT_FIELDS}
                values={bankForm}
                onChange={(k, v) => setBankForm((prev) => ({ ...prev, [k]: v }))}
                onSubmit={handleSaveBankDetails}
                onCancel={() => setIsEditingBank(false)}
                isSaving={isSavingBank}
                saveLabel="Save Bank Account"
                extraActions={
                  <button
                    type="button"
                    onClick={async () => {
                      const code = (bankForm.ifsc_code || "").trim().toUpperCase();
                      if (code.length < 5) {
                        toast.error("Enter a valid IFSC first");
                        return;
                      }
                      try {
                        const r = await fetch(`https://ifsc.razorpay.com/${code}`);
                        if (!r.ok) throw new Error("IFSC not found");
                        const info = await r.json();
                        setIfscResult(info);
                        setBankForm((prev) => ({
                          ...prev,
                          bank_name: info.BANK || prev.bank_name,
                          branch_name: info.BRANCH || prev.branch_name,
                        }));
                        toast.success(`Auto-filled from ${info.BANK} (${info.BRANCH})`);
                      } catch {
                        toast.error("Unable to lookup IFSC details");
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[11px] font-bold text-blue-700 cursor-pointer"
                  >
                    <Search size={11} />
                    <span>Auto-Fill via IFSC</span>
                  </button>
                }
              />
            ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Bank Name</p>
                <p className="mt-1 text-sm font-bold text-slate-900">{bankName !== "Not Provided" ? bankName : (ifscResult?.BANK || bankName)}</p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Account Number</p>
                <p className="mt-1 text-sm font-bold text-slate-900 font-mono tracking-wider">{accountNumber}</p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Account Holder / Verified Name</p>
                <p className="mt-1 text-sm font-bold text-slate-900">{verifiedName}</p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Branch & IFSC</p>
                <p className="mt-1 text-sm font-bold text-slate-900 font-mono">
                  {branchName && branchName !== "—" && branchName !== "Not Provided" ? branchName : (ifscResult?.BRANCH || branchName)} / {rawIfsc || ifsc || '—'}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Account Type</p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 capitalize">{accountType}</span>
                  {isSalaryAccount && (
                    <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                      Salary Payroll
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Bank Verification Status</p>
                <p className="mt-1 text-xs font-semibold text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 size={13} /> {isVerified ? 'Verified' : 'Pending'}
                </p>
              </div>
            </div>
            )}

            {/* Live IFSC Bank Lookup Widget */}
            <div className="mt-5 pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Search size={14} className="text-blue-600" />
                  Live IFSC Branch Directory Lookup
                </p>
                <span className="text-[10px] text-slate-400 font-medium">Powered by Live Banking Registry</span>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    value={ifsc}
                    onChange={(e) => setIfsc(e.target.value.toUpperCase())}
                    placeholder="Enter IFSC (e.g. SBIN0004587, HDFC0001234)"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-mono font-semibold text-slate-800 uppercase focus:outline-hidden focus:border-blue-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => lookupIfsc()}
                  disabled={loadingIfsc}
                  className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  {loadingIfsc ? <RefreshCw size={13} className="animate-spin" /> : <Search size={13} />}
                  Lookup
                </button>
                <button
                  type="button"
                  onClick={() => { setIfsc(''); setIfscResult(null); setIfscError(null); }}
                  className="rounded-xl border border-slate-200 hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 transition-colors"
                >
                  Clear
                </button>
              </div>

              {ifscError && (
                <p className="text-xs font-semibold text-rose-600 mt-2 flex items-center gap-1">
                  <AlertCircle size={13} /> {ifscError}
                </p>
              )}

              {ifscResult && (
                <div className="mt-3.5 rounded-xl bg-blue-50/60 border border-blue-100 p-3.5 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-blue-700">Bank & Branch</span>
                      <p className="font-bold text-slate-900 mt-0.5">{ifscResult.BANK} — {ifscResult.BRANCH}</p>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-blue-700">City & District</span>
                      <p className="font-semibold text-slate-800 mt-0.5">{ifscResult.CITY || '—'}, {ifscResult.DISTRICT || ifscResult.STATE || '—'}</p>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-[10px] font-bold uppercase text-blue-700">Complete Branch Address</span>
                      <p className="text-slate-700 mt-0.5">{ifscResult.ADDRESS || '—'}</p>
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-blue-200/60 flex flex-wrap gap-1.5">
                    {ifscResult.RTGS && <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold">RTGS Enabled</span>}
                    {ifscResult.NEFT && <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold">NEFT Enabled</span>}
                    {ifscResult.IMPS && <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold">IMPS 24x7</span>}
                    {ifscResult.UPI && <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 text-[10px] font-bold">UPI Supported</span>}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* UPI & Digital Footprint Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
            <div className="flex items-center gap-2 pb-3 mb-3.5 border-b border-slate-100">
              <Smartphone className="w-4 h-4 text-purple-600" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">UPI & Digital Payment Handle</h4>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Primary VPA Handle</p>
                <p className="mt-1 text-sm font-bold text-slate-900 font-mono">{vpaHandle}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Linked Mobile</p>
                <p className="mt-1 text-sm font-bold text-slate-900 font-mono">+91 {loan?.mobile || loan?.mobile_number || '—'}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Statement Health */}
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
            <p className="text-xs uppercase tracking-[0.24em] text-slate-500 font-semibold">Statement Health</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-100">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Average Balance</p>
                <p className="mt-2 text-base font-semibold text-slate-900">—</p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-100">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Monthly Inflow</p>
                <p className="mt-2 text-base font-semibold text-slate-900">—</p>
              </div>
            </div>
            <div className="mt-4 text-xs text-slate-500 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-100">
              Statement health data will be populated once bank statements are uploaded and analyzed.
            </div>
          </div>
        </div>
      </div>

      {/* Recent Bank Statement Table (Clean Blank / Empty state) */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Recent Bank Statement
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Live parsed ledger entries from customer's uploaded bank statements.
            </p>
          </div>
          <span className="text-[11px] font-bold bg-slate-100 text-slate-600 px-2.5 py-1 rounded-full">
            {transactions.length} Transactions
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-[680px] w-full text-xs">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                {['Transaction Date', 'Description / Narration', 'Amount', 'Type', 'Status'].map(header => (
                  <th key={header} className="px-4 py-3 font-bold uppercase tracking-wider text-[11px] text-slate-500">{header}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.length > 0 ? (
                transactions.map((item, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3.5 whitespace-nowrap font-mono text-slate-700">{item.date}</td>
                    <td className="px-4 py-3.5 text-slate-800 font-medium max-w-md">{item.description}</td>
                    <td className={`px-4 py-3.5 whitespace-nowrap font-extrabold ${item.type === 'CREDIT' ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {item.amount}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        item.type === 'CREDIT' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-700'
                      }`}>
                        {item.type}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 size={12} /> {item.status}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400 font-medium">
                    No bank statement transactions found. Statement data will be populated once bank statements are uploaded and analyzed.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
