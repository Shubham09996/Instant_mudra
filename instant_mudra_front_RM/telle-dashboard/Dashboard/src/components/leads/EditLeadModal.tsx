import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Save,
  User,
  MapPin,
  Briefcase,
  Building2,
  CreditCard,
  Phone,
  Mail,
  Calendar,
  DollarSign,
  ShieldCheck,
  FileText,
  Users,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Sparkles,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { apiFetch } from "../../utils/api";
import { submitLeadEdit, parseJsonSafely } from "../../utils/leadEdit";
import { toast } from "sonner";

interface EditLeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  loan: any;
  onSuccess: (updatedLead: any) => void;
  initialTab?: number;
}

const TABS = [
  { id: "personal", label: "Personal Details", icon: User },
  { id: "address_kyc", label: "Address & KYC", icon: MapPin },
  { id: "employment", label: "Employment & Salary", icon: Briefcase },
  { id: "banking", label: "Bank Account", icon: Building2 },
  { id: "loan_pipeline", label: "Loan & Pipeline", icon: CreditCard },
  { id: "references", label: "References", icon: Users },
];

export function EditLeadModal({
  isOpen,
  onClose,
  loan,
  onSuccess,
  initialTab = 0
}: EditLeadModalProps) {
  const [activeTab, setActiveTab] = useState(initialTab ?? 0);
  const [isSaving, setIsSaving] = useState(false);
  const prevIsOpenRef = useRef(false);

  // Form State initialized from loan object
  const [formData, setFormData] = useState<Record<string, any>>({});
  // Track only fields explicitly modified by user during this session
  const [dirtyFields, setDirtyFields] = useState<Record<string, boolean>>({});

  // Sync activeTab ONLY when modal transitions from closed to open or initialTab changes on opening
  useEffect(() => {
    if (isOpen) {
      if (!prevIsOpenRef.current) {
        setActiveTab(typeof initialTab === "number" ? initialTab : 0);
        setDirtyFields({});
      }
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (loan) {
      const nameParts = (loan.name && loan.name !== "Applicant") ? String(loan.name).trim().split(/\s+/) : [];
      const fName = loan.first_name || loan.personal?.firstName || loan.personal?.first_name || (nameParts.length > 0 ? nameParts[0] : "");
      const lName = loan.last_name || loan.personal?.lastName || loan.personal?.last_name || (nameParts.length > 1 ? nameParts.slice(1).join(" ") : "");

      // Date of birth format helper
      let rawDob = loan.date_of_birth || loan.dob || loan.personal?.dob || loan.personal?.date_of_birth || loan.ekyc?.aadhaar?.dob || "";
      if (rawDob instanceof Date) {
        rawDob = rawDob.toISOString().split("T")[0];
      } else if (typeof rawDob === "string" && rawDob.includes("T")) {
        rawDob = rawDob.split("T")[0];
      } else if (typeof rawDob === "string" && /^\d{2}-\d{2}-\d{4}$/.test(rawDob)) {
        const [d, m, y] = rawDob.split("-");
        rawDob = `${y}-${m}-${d}`;
      } else if (typeof rawDob === "string" && /^\d{2}\/\d{2}\/\d{4}$/.test(rawDob)) {
        const [d, m, y] = rawDob.split("/");
        rawDob = `${y}-${m}-${d}`;
      }

      setFormData({
        // Personal
        name: loan.name && loan.name !== "Applicant" ? loan.name : (loan.personal?.name || ""),
        first_name: fName,
        last_name: lName,
        gender: loan.gender || loan.personal?.gender || loan.ekyc?.aadhaar?.gender || "",
        date_of_birth: rawDob,
        mobile: loan.mobile || loan.phone || loan.mobile_number || loan.personal?.mobile || "",
        alternate_mobile: loan.alternate_mobile || loan.alternateMobile || loan.personal?.alternateMobile || "",
        email: loan.email || loan.personal_email || loan.personal?.email || "",
        father_name: loan.father_name || loan.fatherName || loan.personal?.fatherName || loan.ekyc?.pan?.fatherName || "",
        mother_name: loan.mother_name || loan.motherName || loan.personal?.motherName || "",
        marital_status: loan.marital_status || loan.maritalStatus || loan.personal?.maritalStatus || "",
        religion: loan.religion || loan.personal?.religion || "",
        education: loan.education || loan.qualification || loan.personal?.qualification || "",
        residence_type: loan.residence_type || loan.residenceType || loan.personal?.residenceType || "",
        residence_since: loan.residence_since || loan.residenceSince || loan.residing_since || "",

        // Address & KYC
        current_address: loan.current_address || loan.address || loan.personal?.address || "",
        city: loan.city || loan.personal?.city || "",
        state: loan.state || loan.personal?.state || "",
        pincode: loan.pincode || loan.personal?.pincode || "",
        pan_number: loan.pan_number || loan.pan || loan.ekyc?.pan?.panNumber || loan.ekyc?.pan?.number || loan.ekyc?.pan?.pan_number || "",
        pan_name: loan.ekyc?.pan?.fullname || loan.ekyc?.pan?.name || "",
        aadhaar_number: loan.aadhaar_number || loan.aadhaar || loan.ekyc?.aadhaar?.number || "",
        aadhaar_name: loan.aadhaar_name || loan.ekyc?.aadhaar?.name || "",
        care_of: loan.care_of || loan.ekyc?.aadhaar?.careOf || "",
        uan: loan.uan || loan.ekyc?.uan?.number || "",

        // Employment
        employment_type: loan.employment_type || loan.incomeType || loan.employment?.employmentType || "",
        employer_name: loan.employer_name || loan.company_name || loan.companyName || loan.employment?.companyName || loan.employment?.employerName || "",
        company_type: loan.company_type || loan.employment?.companyType || "",
        industry: loan.industry || loan.employment?.industry || "",
        designation: loan.designation || loan.role || loan.employment?.designation || "",
        official_email: loan.official_email || loan.corporateEmail || loan.work_email || loan.employment?.officialEmail || loan.employment?.corporateEmail || "",
        work_address: loan.work_address || loan.office_address || loan.workplace_address || loan.employer_address || loan.employment?.workAddress || loan.employment?.work_address || "",
        work_city: loan.work_city || loan.office_city || loan.employment?.workCity || loan.employment?.work_city || "",
        work_state: loan.work_state || loan.office_state || loan.employment?.workState || loan.employment?.work_state || "",
        work_pincode: loan.work_pincode || loan.office_pincode || loan.employment?.workPincode || loan.employment?.work_pincode || "",
        monthly_income: loan.monthly_income || loan.salary || loan.income || loan.employment?.monthlyIncome || "",
        salary_date: loan.salary_date || loan.employment?.salaryDate || "",
        salary_mode: loan.salary_mode || loan.employment?.salaryMode || "",

        // Banking
        bank_name: loan.bank_name || loan.bankName || loan.banking?.bankName || "",
        account_number: loan.account_number || loan.accountNumber || loan.banking?.accountNumber || loan.banking?.account || "",
        ifsc_code: loan.ifsc_code || loan.ifscCode || loan.ifsc || loan.banking?.ifsc || "",
        account_holder_name: loan.account_holder_name || loan.accountHolderName || loan.banking?.verifiedName || "",
        branch_name: loan.branch_name || loan.branch || loan.banking?.branch || "",

        // Loan & Pipeline
        requested_amount: loan.requested_amount || loan.loan_amount || loan.loanAmount || loan.app_requested_amount || "",
        approved_amount: loan.approved_amount || loan.sanctioned_amount || loan.cam_details?.loanRecommended || loan.cam_details?.recommended_loan_amount || "",
        loan_id: loan.loan_id || loan.loanId || loan.loan_account_number || loan.loanNo || "",
        loan_purpose: loan.loan_purpose || loan.purpose || loan.end_use || "",
        status: loan.status || loan.lead_status || loan.stage || "",
        priority: loan.priority || "",
        source: loan.source || loan.lead_source || "",
        campaign: loan.campaign || "",
        cibil_score: loan.cibil_score || loan.creditBureau?.score || loan.creditReport?.cibil_score || "",
        crif_score: loan.crif_score || loan.creditReport?.crif_score || "",
        experian_score: loan.experian_score || loan.creditReport?.experian_score || "",
        notes: loan.notes || loan.remarks || "",

        // References (Slots 1 to 8: 2 Primary + 6 Extra)
        reference1_name: loan.reference1_name || (loan.references && loan.references[0]?.name) || "",
        reference1_phone: loan.reference1_phone || (loan.references && (loan.references[0]?.mobile || loan.references[0]?.phone)) || "",
        reference1_relation: loan.reference1_relation || (loan.references && (loan.references[0]?.relationship || loan.references[0]?.reference)) || "",
        reference2_name: loan.reference2_name || (loan.references && loan.references[1]?.name) || "",
        reference2_phone: loan.reference2_phone || (loan.references && (loan.references[1]?.mobile || loan.references[1]?.phone)) || "",
        reference2_relation: loan.reference2_relation || (loan.references && (loan.references[1]?.relationship || loan.references[1]?.reference)) || "",
        reference3_name: loan.reference3_name || (loan.references && loan.references[2]?.name) || "",
        reference3_phone: loan.reference3_phone || (loan.references && (loan.references[2]?.mobile || loan.references[2]?.phone)) || "",
        reference3_relation: loan.reference3_relation || (loan.references && (loan.references[2]?.relationship || loan.references[2]?.reference)) || "",
        reference4_name: loan.reference4_name || (loan.references && loan.references[3]?.name) || "",
        reference4_phone: loan.reference4_phone || (loan.references && (loan.references[3]?.mobile || loan.references[3]?.phone)) || "",
        reference4_relation: loan.reference4_relation || (loan.references && (loan.references[3]?.relationship || loan.references[3]?.reference)) || "",
        reference5_name: loan.reference5_name || (loan.references && loan.references[4]?.name) || "",
        reference5_phone: loan.reference5_phone || (loan.references && (loan.references[4]?.mobile || loan.references[4]?.phone)) || "",
        reference5_relation: loan.reference5_relation || (loan.references && (loan.references[4]?.relationship || loan.references[4]?.reference)) || "",
        reference6_name: loan.reference6_name || (loan.references && loan.references[5]?.name) || "",
        reference6_phone: loan.reference6_phone || (loan.references && (loan.references[5]?.mobile || loan.references[5]?.phone)) || "",
        reference6_relation: loan.reference6_relation || (loan.references && (loan.references[5]?.relationship || loan.references[5]?.reference)) || "",
        reference7_name: loan.reference7_name || (loan.references && loan.references[6]?.name) || "",
        reference7_phone: loan.reference7_phone || (loan.references && (loan.references[6]?.mobile || loan.references[6]?.phone)) || "",
        reference7_relation: loan.reference7_relation || (loan.references && (loan.references[6]?.relationship || loan.references[6]?.reference)) || "",
        reference8_name: loan.reference8_name || (loan.references && loan.references[7]?.name) || "",
        reference8_phone: loan.reference8_phone || (loan.references && (loan.references[7]?.mobile || loan.references[7]?.phone)) || "",
        reference8_relation: loan.reference8_relation || (loan.references && (loan.references[7]?.relationship || loan.references[7]?.reference)) || "",
      });
    }
  }, [loan, isOpen]);

  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape" && !isSaving) onClose();
      };
      window.addEventListener("keydown", handleKeyDown);
      return () => {
        document.body.style.overflow = originalOverflow;
        window.removeEventListener("keydown", handleKeyDown);
      };
    }
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const handleFieldChange = (field: string, value: any) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value
    }));
    setDirtyFields((prev) => ({
      ...prev,
      [field]: true
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawLeadId = loan?.id || loan?.lead_id || loan?.lead_number || loan?.leadId || loan?.leadNo;
    if (!rawLeadId) {
      toast.error("Lead ID not found");
      return;
    }

    const changedKeys = Object.keys(dirtyFields).filter(k => dirtyFields[k]);
    if (changedKeys.length === 0) {
      toast.info("No changes were made");
      onClose();
      return;
    }

    const cleanLeadId = String(rawLeadId).replace(/^GP-LEAD-/i, '').replace(/^LEAD-/i, '').replace(/^USR-/i, '').replace(/^APP-/i, '').trim();
    const effectiveLeadId = rawLeadId || cleanLeadId;

    setIsSaving(true);
    toast.loading("Saving changes directly to database...", { id: "edit-lead-saving" });

    try {
      const changedPayload: Record<string, any> = {
        _changedFields: changedKeys
      };
      for (const key of changedKeys) {
        changedPayload[key] = formData[key];
      }
      const res = await submitLeadEdit(effectiveLeadId, changedPayload);
      const result = await parseJsonSafely(res);

      if (res.ok && result.status === "success") {
        toast.success(result.message || "Lead details updated successfully in database!", {
          id: "edit-lead-saving"
        });
        if (result.data) {
          onSuccess(result.data);
        }
        window.dispatchEvent(new CustomEvent("refresh-leads"));
        window.dispatchEvent(new CustomEvent("refresh-logs"));
        onClose();
      } else {
        toast.error(result.message || "Failed to update lead details", { id: "edit-lead-saving" });
      }
    } catch (err: any) {
      console.error("Error updating lead:", err);
      toast.error(err.message || "Network error while saving lead details", { id: "edit-lead-saving" });
    } finally {
      setIsSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="relative w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-stone-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* MODAL HEADER */}
        <div className="px-6 py-5 bg-gradient-to-r from-slate-900 via-stone-900 to-indigo-950 text-white flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-2xl bg-teal-500/20 border border-teal-500/30 flex items-center justify-center text-rose-400">
              <Sparkles size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-black tracking-tight text-white">RM Lead Editor</h3>
                <span className="bg-rose-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                  Direct DB Edit
                </span>
              </div>
              <p className="text-xs text-stone-300 mt-0.5">
                Modifying <span className="font-bold text-white">{loan?.name || "Applicant"}</span> ({loan?.lead_number || `LEAD-${loan?.id}`})
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={isSaving}
            className="p-2 rounded-xl text-stone-400 hover:text-white hover:bg-white/10 transition cursor-pointer disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        {/* TAB NAVIGATION */}
        <div className="flex items-center gap-1.5 px-6 py-2.5 bg-stone-100/90 border-b border-stone-200 overflow-x-auto shrink-0 scrollbar-none">
          {TABS.map((tab, idx) => {
            const Icon = tab.icon;
            const isActive = activeTab === idx;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(idx)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer select-none active:scale-95 ${
                  isActive
                    ? "bg-rose-600 text-white shadow-md shadow-teal-500/25 ring-2 ring-teal-600/30 font-extrabold"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-200/80 bg-white/80 border border-stone-200/80"
                }`}
              >
                <Icon size={14} className={isActive ? "text-white" : "text-stone-500"} />
                <span>{tab.label}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${isActive ? 'bg-white/20 text-white' : 'bg-stone-100 text-stone-500'}`}>
                  {idx + 1}
                </span>
              </button>
            );
          })}
        </div>

        {/* MODAL BODY (SCROLLABLE FORM CONTENT) */}
        <form id="rm-lead-edit-form" onSubmit={handleSave} className="p-6 overflow-y-auto space-y-6 flex-1 bg-[#FAF9F6]">
          {/* TAB 0: PERSONAL DETAILS */}
          {activeTab === 0 && (
            <div className="space-y-5 animate-in fade-in duration-150">
              <div className="border-b border-stone-200 pb-2">
                <h4 className="text-sm font-black text-stone-900 uppercase tracking-wider flex items-center gap-2">
                  <User size={16} className="text-rose-600" /> Personal Identity & Contact
                </h4>
                <p className="text-xs text-stone-500 mt-0.5">Borrower personal profile, communications, and familial details</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Full Name (Master)</label>
                  <input
                    type="text"
                    value={formData.name || ""}
                    onChange={(e) => handleFieldChange("name", e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">First Name</label>
                  <input
                    type="text"
                    value={formData.first_name || ""}
                    onChange={(e) => handleFieldChange("first_name", e.target.value)}
                    placeholder="e.g. Rahul"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Last Name / Surname</label>
                  <input
                    type="text"
                    value={formData.last_name || ""}
                    onChange={(e) => handleFieldChange("last_name", e.target.value)}
                    placeholder="e.g. Sharma"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Mobile Number (10 Digits)</label>
                  <input
                    type="tel"
                    maxLength={10}
                    value={formData.mobile || ""}
                    onChange={(e) => handleFieldChange("mobile", e.target.value.replace(/\D/g, ""))}
                    placeholder="e.g. 9876543210"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Alternate Mobile</label>
                  <input
                    type="tel"
                    maxLength={10}
                    value={formData.alternate_mobile || ""}
                    onChange={(e) => handleFieldChange("alternate_mobile", e.target.value.replace(/\D/g, ""))}
                    placeholder="e.g. 9123456780"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Personal Email Address</label>
                  <input
                    type="email"
                    value={formData.email || ""}
                    onChange={(e) => handleFieldChange("email", e.target.value)}
                    placeholder="e.g. rahul.sharma@gmail.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Date of Birth</label>
                  <input
                    type="date"
                    value={formData.date_of_birth || ""}
                    onChange={(e) => handleFieldChange("date_of_birth", e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Gender</label>
                  <select
                    value={formData.gender || ""}
                    onChange={(e) => handleFieldChange("gender", e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  >
                    <option value="">Select Gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Marital Status</label>
                  <select
                    value={formData.marital_status || ""}
                    onChange={(e) => handleFieldChange("marital_status", e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  >
                    <option value="">Select Marital Status</option>
                    <option value="Single">Single</option>
                    <option value="Married">Married</option>
                    <option value="Divorced">Divorced</option>
                    <option value="Widowed">Widowed</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Father's Name</label>
                  <input
                    type="text"
                    value={formData.father_name || ""}
                    onChange={(e) => handleFieldChange("father_name", e.target.value)}
                    placeholder="Father Full Name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Mother's Name</label>
                  <input
                    type="text"
                    value={formData.mother_name || ""}
                    onChange={(e) => handleFieldChange("mother_name", e.target.value)}
                    placeholder="Mother Full Name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Education / Qualification</label>
                  <input
                    type="text"
                    value={formData.education || ""}
                    onChange={(e) => handleFieldChange("education", e.target.value)}
                    placeholder="e.g. Graduate, B.Tech, MBA"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Religion</label>
                  <input
                    type="text"
                    value={formData.religion || ""}
                    onChange={(e) => handleFieldChange("religion", e.target.value)}
                    placeholder="e.g. Hindu, Muslim, Christian, Sikh"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Residence Ownership Type</label>
                  <select
                    value={formData.residence_type || ""}
                    onChange={(e) => handleFieldChange("residence_type", e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  >
                    <option value="">Select Residence Type</option>
                    <option value="Owned">Owned</option>
                    <option value="Rented">Rented</option>
                    <option value="Parental">Parental / Family Owned</option>
                    <option value="Company Provided">Company Provided</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Residence Since</label>
                  <input
                    type="month"
                    value={formData.residence_since || ""}
                    onChange={(e) => handleFieldChange("residence_since", e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 1: ADDRESS & KYC */}
          {activeTab === 1 && (
            <div className="space-y-5 animate-in fade-in duration-150">
              <div className="border-b border-stone-200 pb-2">
                <h4 className="text-sm font-black text-stone-900 uppercase tracking-wider flex items-center gap-2">
                  <MapPin size={16} className="text-rose-600" /> Address & KYC Identity Documents
                </h4>
                <p className="text-xs text-stone-500 mt-0.5">Government ID cards, permanent and current residential locations</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Current Residential Address (Full)</label>
                  <textarea
                    rows={3}
                    value={formData.current_address || ""}
                    onChange={(e) => handleFieldChange("current_address", e.target.value)}
                    placeholder="e.g. Flat 402, Sunshine Heights, MG Road"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">City</label>
                  <input
                    type="text"
                    value={formData.city || ""}
                    onChange={(e) => handleFieldChange("city", e.target.value)}
                    placeholder="e.g. Mumbai, Delhi, Bengaluru"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">State</label>
                  <input
                    type="text"
                    value={formData.state || ""}
                    onChange={(e) => handleFieldChange("state", e.target.value)}
                    placeholder="e.g. Maharashtra, Karnataka"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Pincode (6 Digits)</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={formData.pincode || ""}
                    onChange={(e) => handleFieldChange("pincode", e.target.value.replace(/\D/g, ""))}
                    placeholder="e.g. 400001"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">PAN Card Number</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={formData.pan_number || ""}
                    onChange={(e) => handleFieldChange("pan_number", e.target.value.toUpperCase())}
                    placeholder="e.g. ABCDE1234F"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-mono font-bold text-stone-900 uppercase focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Name on PAN Card</label>
                  <input
                    type="text"
                    value={formData.pan_name || ""}
                    onChange={(e) => handleFieldChange("pan_name", e.target.value.toUpperCase())}
                    placeholder="Full name as printed on PAN"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 uppercase focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Aadhaar Card Number (12 Digits)</label>
                  <input
                    type="text"
                    maxLength={12}
                    value={formData.aadhaar_number || ""}
                    onChange={(e) => handleFieldChange("aadhaar_number", e.target.value.replace(/\D/g, ""))}
                    placeholder="e.g. 123456789012"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-mono font-bold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Aadhaar Name (As on Card)</label>
                  <input
                    type="text"
                    value={formData.aadhaar_name || ""}
                    onChange={(e) => handleFieldChange("aadhaar_name", e.target.value)}
                    placeholder="Name exactly as printed on Aadhaar"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Care Of (C/O / S/O / D/O)</label>
                  <input
                    type="text"
                    value={formData.care_of || ""}
                    onChange={(e) => handleFieldChange("care_of", e.target.value)}
                    placeholder="e.g. C/O Ramesh Sharma"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">UAN / EPF Number</label>
                  <input
                    type="text"
                    value={formData.uan || ""}
                    onChange={(e) => handleFieldChange("uan", e.target.value)}
                    placeholder="e.g. 101234567890"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-mono font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: EMPLOYMENT & INCOME */}
          {activeTab === 2 && (
            <div className="space-y-5 animate-in fade-in duration-150">
              <div className="border-b border-stone-200 pb-2">
                <h4 className="text-sm font-black text-stone-900 uppercase tracking-wider flex items-center gap-2">
                  <Briefcase size={16} className="text-rose-600" /> Employment, Company & Monthly Salary
                </h4>
                <p className="text-xs text-stone-500 mt-0.5">Workplace, designation, corporate email verification, and payroll details</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Employment Type</label>
                  <select
                    value={formData.employment_type || ""}
                    onChange={(e) => handleFieldChange("employment_type", e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  >
                    <option value="">Select Employment Type</option>
                    <option value="Salaried">Salaried (Full Time)</option>
                    <option value="Self Employed">Self Employed / Professional</option>
                    <option value="Business Owner">Business Owner</option>
                    <option value="Freelancer">Contract / Freelancer</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Company / Employer Name</label>
                  <input
                    type="text"
                    value={formData.employer_name || ""}
                    onChange={(e) => handleFieldChange("employer_name", e.target.value)}
                    placeholder="e.g. Tata Consultancy Services"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Designation / Role</label>
                  <input
                    type="text"
                    value={formData.designation || ""}
                    onChange={(e) => handleFieldChange("designation", e.target.value)}
                    placeholder="e.g. Senior Software Engineer"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Monthly Net Salary / Income (₹)</label>
                  <input
                    type="number"
                    value={formData.monthly_income || ""}
                    onChange={(e) => handleFieldChange("monthly_income", e.target.value)}
                    placeholder="e.g. 50000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Salary Payment Mode</label>
                  <select
                    value={formData.salary_mode || ""}
                    onChange={(e) => handleFieldChange("salary_mode", e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  >
                    <option value="">Select Salary Mode</option>
                    <option value="Bank Transfer">Bank Transfer / NEFT / IMPS</option>
                    <option value="Cheque">Account Payee Cheque</option>
                    <option value="Cash">Cash Salary</option>
                    <option value="UPI">UPI Payment</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Salary Credit Day (1 - 31)</label>
                  <input
                    type="text"
                    value={formData.salary_date || ""}
                    onChange={(e) => handleFieldChange("salary_date", e.target.value)}
                    placeholder="e.g. 1st or 5th of month"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Official / Corporate Work Email</label>
                  <input
                    type="email"
                    value={formData.official_email || ""}
                    onChange={(e) => handleFieldChange("official_email", e.target.value)}
                    placeholder="e.g. rahul.sharma@tcs.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Company Type</label>
                  <select
                    value={formData.company_type || ""}
                    onChange={(e) => handleFieldChange("company_type", e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  >
                    <option value="">Select Company Type</option>
                    <option value="Private Ltd">Private Limited (Pvt Ltd)</option>
                    <option value="Public Ltd">Public Limited (Ltd)</option>
                    <option value="Government">Government / PSU</option>
                    <option value="LLP">Limited Liability Partnership (LLP)</option>
                    <option value="Proprietorship">Proprietorship / Partnership</option>
                    <option value="MNC">Multinational Corporation (MNC)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Industry Sector</label>
                  <input
                    type="text"
                    value={formData.industry || ""}
                    onChange={(e) => handleFieldChange("industry", e.target.value)}
                    placeholder="e.g. IT, Banking, Healthcare"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div className="md:col-span-3 border-t border-stone-200/80 pt-3">
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Workplace / Office Address</label>
                  <input
                    type="text"
                    value={formData.work_address || ""}
                    onChange={(e) => handleFieldChange("work_address", e.target.value)}
                    placeholder="e.g. Unit 402, Building 5, Mindspace IT Park, Madhapur"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Office Pincode</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={formData.work_pincode || ""}
                    onChange={(e) => handleFieldChange("work_pincode", e.target.value)}
                    placeholder="e.g. 500081"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Office City</label>
                  <input
                    type="text"
                    value={formData.work_city || ""}
                    onChange={(e) => handleFieldChange("work_city", e.target.value)}
                    placeholder="e.g. Hyderabad"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Office State</label>
                  <input
                    type="text"
                    value={formData.work_state || ""}
                    onChange={(e) => handleFieldChange("work_state", e.target.value)}
                    placeholder="e.g. Telangana"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: BANKING */}
          {activeTab === 3 && (
            <div className="space-y-5 animate-in fade-in duration-150">
              <div className="border-b border-stone-200 pb-2">
                <h4 className="text-sm font-black text-stone-900 uppercase tracking-wider flex items-center gap-2">
                  <Building2 size={16} className="text-rose-600" /> Primary Disbursal Bank Account
                </h4>
                <p className="text-xs text-stone-500 mt-0.5">Bank account where approved loan proceeds will be disbursed</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Bank Name</label>
                  <input
                    type="text"
                    value={formData.bank_name || ""}
                    onChange={(e) => handleFieldChange("bank_name", e.target.value)}
                    placeholder="e.g. HDFC Bank, ICICI Bank, SBI"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Account Number</label>
                  <input
                    type="text"
                    value={formData.account_number || ""}
                    onChange={(e) => handleFieldChange("account_number", e.target.value)}
                    placeholder="e.g. 50100123456789"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-mono font-bold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">IFSC Code (11 Digits)</label>
                  <input
                    type="text"
                    maxLength={11}
                    value={formData.ifsc_code || ""}
                    onChange={(e) => handleFieldChange("ifsc_code", e.target.value.toUpperCase())}
                    placeholder="e.g. HDFC0001234"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-mono font-bold text-stone-900 uppercase focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Account Holder Name</label>
                  <input
                    type="text"
                    value={formData.account_holder_name || ""}
                    onChange={(e) => handleFieldChange("account_holder_name", e.target.value)}
                    placeholder="Account Holder Full Name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Branch Name / Address</label>
                  <input
                    type="text"
                    value={formData.branch_name || ""}
                    onChange={(e) => handleFieldChange("branch_name", e.target.value)}
                    placeholder="e.g. Andheri West Branch, Mumbai"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: LOAN & PIPELINE */}
          {activeTab === 4 && (
            <div className="space-y-5 animate-in fade-in duration-150">
              <div className="border-b border-stone-200 pb-2">
                <h4 className="text-sm font-black text-stone-900 uppercase tracking-wider flex items-center gap-2">
                  <CreditCard size={16} className="text-rose-600" /> Loan Application, Amounts & CRM Pipeline
                </h4>
                <p className="text-xs text-stone-500 mt-0.5">Loan amounts, bureau scores, custom Loan ID, status stages, and internal notes</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Requested Loan Amount (₹)</label>
                  <input
                    type="number"
                    value={formData.requested_amount || ""}
                    onChange={(e) => handleFieldChange("requested_amount", e.target.value)}
                    placeholder="e.g. 50000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Approved / Sanctioned Amount (₹)</label>
                  <input
                    type="number"
                    value={formData.approved_amount || ""}
                    onChange={(e) => handleFieldChange("approved_amount", e.target.value)}
                    placeholder="e.g. 40000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Disbursed / Unique Loan ID</label>
                  <input
                    type="text"
                    value={formData.loan_id || ""}
                    onChange={(e) => handleFieldChange("loan_id", e.target.value)}
                    placeholder="e.g. FL-LOAN-00123"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-mono font-bold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Pipeline Stage / Status</label>
                  <select
                    value={formData.status || ""}
                    onChange={(e) => handleFieldChange("status", e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  >
                    <option value="">Select Status</option>
                    <option value="NEW_LEAD">NEW LEAD</option>
                    <option value="TELECALLER_PENDING">TELECALLER PENDING</option>
                    <option value="TELECALLER_IN_PROGRESS">TELECALLER IN PROGRESS</option>
                    <option value="TELECALLER_COMPLETED">TELECALLER COMPLETED</option>
                    <option value="FOLLOW_UP">FOLLOW UP / CALL BACK</option>
                    <option value="SENT_TO_CREDIT">SENT TO CREDIT</option>
                    <option value="SENT_TO_SANCTION">SENT TO SANCTION</option>
                    <option value="SANCTION_SENT">SANCTION SENT / OFFER READY</option>
                    <option value="AGREEMENT_SENT">AGREEMENT SIGNING</option>
                    <option value="SENT_TO_ACCOUNTS">SENT TO ACCOUNTS / DISBURSAL</option>
                    <option value="DISBURSED">DISBURSED / ACTIVE</option>
                    <option value="CLOSED">CLOSED / REPAID</option>
                    <option value="REJECTED">REJECTED</option>
                    <option value="NOT_INTERESTED">NOT INTERESTED</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Priority</label>
                  <select
                    value={formData.priority || ""}
                    onChange={(e) => handleFieldChange("priority", e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  >
                    <option value="">Select Priority</option>
                    <option value="HIGH">High Priority</option>
                    <option value="MEDIUM">Medium Priority</option>
                    <option value="LOW">Low Priority</option>
                    <option value="URGENT">Urgent Escalation</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Acquisition Source</label>
                  <input
                    type="text"
                    value={formData.source || ""}
                    onChange={(e) => handleFieldChange("source", e.target.value)}
                    placeholder="e.g. Website (Direct Application), Telecaller"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">TransUnion CIBIL Score (300-900)</label>
                  <input
                    type="number"
                    value={formData.cibil_score || ""}
                    onChange={(e) => handleFieldChange("cibil_score", e.target.value)}
                    placeholder="e.g. 750"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-mono font-bold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">CRIF HighMark Score</label>
                  <input
                    type="number"
                    value={formData.crif_score || ""}
                    onChange={(e) => handleFieldChange("crif_score", e.target.value)}
                    placeholder="e.g. 720"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-mono font-bold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">Experian Score</label>
                  <input
                    type="number"
                    value={formData.experian_score || ""}
                    onChange={(e) => handleFieldChange("experian_score", e.target.value)}
                    placeholder="e.g. 740"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-mono font-bold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">RM Notes & Pipeline Remarks</label>
                  <textarea
                    rows={3}
                    value={formData.notes || ""}
                    onChange={(e) => handleFieldChange("notes", e.target.value)}
                    placeholder="Enter any internal RM observations, salary verification details, or credit assessment notes..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 focus:border-teal-600 shadow-2xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: REFERENCES (8 SLOTS: 2 PRIMARY + 6 EXTRA) */}
          {activeTab === 5 && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="border-b border-stone-200 pb-2 flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-black text-stone-900 uppercase tracking-wider flex items-center gap-2">
                    <Users size={16} className="text-rose-600" /> Reference Contacts (Up to 8 Slots)
                  </h4>
                  <p className="text-xs text-stone-500 mt-0.5">2 Primary Onboarding References + up to 6 Additional References for verification & recovery</p>
                </div>
                <span className="text-[11px] font-bold px-2.5 py-1 bg-rose-50 text-rose-700 rounded-full border border-rose-200">
                  8 Slots Supported
                </span>
              </div>

              {[
                { slot: 1, label: "Primary Onboarding Reference", nameKey: "reference1_name", phoneKey: "reference1_phone", relKey: "reference1_relation", color: "bg-rose-100 text-rose-700" },
                { slot: 2, label: "Secondary Onboarding Reference", nameKey: "reference2_name", phoneKey: "reference2_phone", relKey: "reference2_relation", color: "bg-rose-100 text-rose-700" },
                { slot: 3, label: "Extra Reference #1", nameKey: "reference3_name", phoneKey: "reference3_phone", relKey: "reference3_relation", color: "bg-indigo-100 text-indigo-700" },
                { slot: 4, label: "Extra Reference #2", nameKey: "reference4_name", phoneKey: "reference4_phone", relKey: "reference4_relation", color: "bg-indigo-100 text-indigo-700" },
                { slot: 5, label: "Extra Reference #3", nameKey: "reference5_name", phoneKey: "reference5_phone", relKey: "reference5_relation", color: "bg-purple-100 text-purple-700" },
                { slot: 6, label: "Extra Reference #4", nameKey: "reference6_name", phoneKey: "reference6_phone", relKey: "reference6_relation", color: "bg-purple-100 text-purple-700" },
                { slot: 7, label: "Extra Reference #5", nameKey: "reference7_name", phoneKey: "reference7_phone", relKey: "reference7_relation", color: "bg-amber-100 text-amber-700" },
                { slot: 8, label: "Extra Reference #6", nameKey: "reference8_name", phoneKey: "reference8_phone", relKey: "reference8_relation", color: "bg-amber-100 text-amber-700" },
              ].map((item) => (
                <div key={item.slot} className="p-4 rounded-2xl bg-white border border-stone-200/80 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-black text-stone-800 uppercase tracking-wider flex items-center gap-2">
                      <span className={`h-5 w-5 rounded-full ${item.color} flex items-center justify-center text-[10px] font-bold`}>
                        {item.slot}
                      </span>
                      {item.label}
                    </h5>
                    {formData[item.nameKey] || formData[item.phoneKey] ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Active
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-stone-100 text-stone-500">
                        Empty / Optional
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">Contact Name</label>
                      <input
                        type="text"
                        value={formData[item.nameKey] || ""}
                        onChange={(e) => handleFieldChange(item.nameKey, e.target.value)}
                        placeholder="e.g. Full Name"
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 shadow-2xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">Phone Number (10 Digits)</label>
                      <input
                        type="tel"
                        maxLength={10}
                        value={formData[item.phoneKey] || ""}
                        onChange={(e) => handleFieldChange(item.phoneKey, e.target.value.replace(/\D/g, ""))}
                        placeholder="e.g. 9876543210"
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 shadow-2xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-600 mb-1">Relationship</label>
                      <select
                        value={formData[item.relKey] || ""}
                        onChange={(e) => handleFieldChange(item.relKey, e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-teal-500 shadow-2xs"
                      >
                        <option value="">Select Relationship</option>
                        <option value="Friend">Friend</option>
                        <option value="Father">Father</option>
                        <option value="Mother">Mother</option>
                        <option value="Brother">Brother</option>
                        <option value="Sister">Sister</option>
                        <option value="Spouse">Spouse</option>
                        <option value="Colleague">Colleague / Workmate</option>
                        <option value="Family">Family / Relative</option>
                        <option value="Relative">Relative</option>
                        <option value="Neighbour">Neighbour</option>
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </form>

        {/* MODAL FOOTER */}
        <div className="px-6 py-4 bg-white border-t border-stone-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
              <ShieldCheck size={13} /> Real-Time Database Sync
            </span>
            <span className="text-xs text-stone-500 font-medium hidden sm:inline">
              Tab {activeTab + 1} of {TABS.length}: <strong className="text-stone-800 font-bold">{TABS[activeTab]?.label}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            {activeTab > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab(prev => Math.max(0, prev - 1))}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                <ChevronLeft size={14} />
                <span>Prev Tab</span>
              </button>
            )}

            {activeTab < TABS.length - 1 && (
              <button
                type="button"
                onClick={() => setActiveTab(prev => Math.min(TABS.length - 1, prev + 1))}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-teal-200 bg-teal-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                <span>Next: {TABS[activeTab + 1]?.label}</span>
                <ChevronRight size={14} />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 rounded-xl border border-stone-300 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              form="rm-lead-edit-form"
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 via-teal-700 to-emerald-800 hover:brightness-110 active:scale-95 text-white text-xs font-black shadow-md transition cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Saving to DB...</span>
                </>
              ) : (
                <>
                  <Save size={15} />
                  <span>Save Changes to DB</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
