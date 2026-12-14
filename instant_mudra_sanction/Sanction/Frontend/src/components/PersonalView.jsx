import React, { useState, useEffect } from 'react';
import {
  Edit2,
  Trash2,
  Plus,
  RefreshCw,
  Users,
  Check,
  X,
  Phone,
  User,
  Shield,
  Building,
  CreditCard,
  MapPin,
  Mail,
  Loader2
} from 'lucide-react';
import { toast } from './Toast';
import { updateLeadField, addLeadReference, deleteLeadReference } from '../services/api';
import { isLeadReadOnly } from '../utils/leadLock';

const calculateAgeFromDob = (dob, leadData) => {
  if (leadData?.age && leadData.age !== 'N/A' && !isNaN(Number(leadData.age)) && Number(leadData.age) > 0) {
    return `${Number(leadData.age)} Years`;
  }
  const altAge = leadData?.cam?.age || leadData?.cam?.borrower_age || leadData?.cam_data?.age || leadData?.bureau_age;
  if (altAge && !isNaN(Number(altAge)) && Number(altAge) > 0) {
    return `${Number(altAge)} Years`;
  }
  if (!dob || dob === 'N/A') return 'N/A';
  const str = String(dob).trim();
  const dmyMatch = str.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    const y = parseInt(dmyMatch[3], 10);
    if (y > 1920 && y <= new Date().getFullYear()) {
      return `${Math.max(18, new Date().getFullYear() - y)} Years`;
    }
  }
  const ymdMatch = str.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymdMatch) {
    const y = parseInt(ymdMatch[1], 10);
    if (y > 1920 && y <= new Date().getFullYear()) {
      return `${Math.max(18, new Date().getFullYear() - y)} Years`;
    }
  }
  const yrOnly = str.match(/\b(19\d{2}|20[0-2]\d)\b/);
  if (yrOnly) {
    const y = parseInt(yrOnly[1], 10);
    if (y > 1920 && y <= new Date().getFullYear()) {
      return `${Math.max(18, new Date().getFullYear() - y)} Years`;
    }
  }
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime()) && parsed.getFullYear() > 1920 && parsed.getFullYear() <= new Date().getFullYear()) {
    return `${Math.max(18, new Date().getFullYear() - parsed.getFullYear())} Years`;
  }
  return 'N/A';
};

export default function PersonalView({ leadData, onRefreshLead, onUpdateField, isReadOnly: isReadOnlyProp }) {
  const isReadOnly = Boolean(isReadOnlyProp || isLeadReadOnly(leadData));
  // Helper to extract non-self care of / father's name
  const resolveNonSelfFather = (data) => {
    const normalizeClean = (s) => String(s || '').toLowerCase().replace(/\[.*?\]|\(.*?\)/g, '').replace(/\b(mr|mrs|ms|shri|smt|dr|kumari)\b\.?/gi, '').replace(/[^a-z]/g, '');
    const appClean = normalizeClean(data?.name);
    const isSelf = (v) => {
      if (!v || v === 'N/A' || v === 'null') return true;
      const cand = normalizeClean(v);
      if (!cand || cand.length < 2) return true;
      return cand === appClean || (appClean.length >= 4 && (cand.includes(appClean) || appClean.includes(cand)));
    };

    if (!isSelf(data?.father_name)) return data.father_name;
    if (!isSelf(data?.care_of)) return data.care_of;
    if (!isSelf(data?.pan_father_name)) return data.pan_father_name;
    if (!isSelf(data?.aadhaar_care_of)) return data.aadhaar_care_of;
    const addr = String(data?.current_address || data?.address || data?.aadhaar_address || '');
    const addrMatch = addr.match(/(?:S\/O|C\/O|D\/O|W\/O|SO|CO|DO|WO)[:\s-]+([^,]+)/i);
    if (addrMatch && !isSelf(addrMatch[1].trim())) {
      return addrMatch[1].trim();
    }
    if (!isSelf(data?.mother_name)) return data.mother_name;
    return 'Not Provided';
  };

  const resolveResidenceType = (data) => {
    const val = data?.residence_type || data?.address_type || data?.cam?.residence_type;
    if (val && val !== 'N/A' && val !== 'null' && String(val).trim() !== '') return String(val).trim();
    return 'Rented';
  };

  // Helper to parse reference item with rich telecom prefill and address details
  const parseReferenceItem = (r, i, data) => {
    const rawPrefill = r?.prefill || data?.[`reference${i + 1}_prefill`] || '';
    
    // Parse parts from prefill string if not directly provided
    const regMatch = typeof rawPrefill === 'string' ? rawPrefill.match(/Reg:\s*([^•]+)/i) : null;
    const fhMatch = typeof rawPrefill === 'string' ? rawPrefill.match(/F\/H:\s*([^•]+)/i) : null;
    const matchMatch = typeof rawPrefill === 'string' ? rawPrefill.match(/Match:\s*([^•]+)/i) : null;
    const addrMatch = typeof rawPrefill === 'string' ? rawPrefill.match(/Addr:\s*(.+)$/i) : null;

    const prefillName = r?.prefill_name || (regMatch ? regMatch[1].trim() : null);
    const fatherName = r?.father_name || (fhMatch ? fhMatch[1].trim() : null);
    const matchScore = r?.match_score || (matchMatch ? matchMatch[1].trim() : null);
    const address = r?.address || data?.[`reference${i + 1}_address`] || (addrMatch ? addrMatch[1].trim() : null);

    const name = r?.name || data?.[`reference${i + 1}_name`] || data?.[`ref${i + 1}_name`] || `Reference ${i + 1}`;
    const relation = (r?.relationship || r?.relation || data?.[`reference${i + 1}_relation`] || data?.[`ref${i + 1}_relation`] || 'REFERENCE').toUpperCase();
    const phone = r?.mobile || r?.phone || data?.[`reference${i + 1}_phone`] || data?.[`ref${i + 1}_mobile`] || 'N/A';
    const status = r?.status || (prefillName || rawPrefill ? 'VERIFIED' : 'UNVERIFIED');

    return {
      id: r?.id || r?.lead_reference_id || (i + 1),
      name,
      relation,
      phone,
      prefill_name: prefillName,
      father_name: fatherName,
      match_score: matchScore,
      address,
      status: String(status).toUpperCase(),
      prefill: rawPrefill
    };
  };

  // Editable fields state
  const [personalData, setPersonalData] = useState({
    // Section 1: Personal & Contact
    fullName: leadData?.name || 'Applicant',
    mobile: leadData?.mobile || 'N/A',
    email: leadData?.email || 'N/A',
    dob: leadData?.dob || leadData?.date_of_birth || leadData?.aadhaar_dob || leadData?.pan_dob || 'N/A',
    age: (leadData?.age && leadData.age !== 'N/A' && Number(leadData.age) > 0)
      ? `${leadData.age} Years`
      : calculateAgeFromDob(leadData?.dob || leadData?.date_of_birth || leadData?.aadhaar_dob || leadData?.pan_dob, leadData),
    gender: (leadData?.gender || 'N/A').toUpperCase(),
    fatherName: resolveNonSelfFather(leadData),
    motherName: leadData?.mother_name || 'N/A',
    religion: leadData?.religion || 'Not Provided',
    maritalStatus: leadData?.marital_status || 'N/A',
    education: leadData?.education || 'Not Provided',

    // Section 2: Residential & Address
    addressType: resolveResidenceType(leadData),
    currentAddress: leadData?.current_address || leadData?.address || 'N/A',
    city: leadData?.city || 'N/A',
    state: leadData?.state || 'N/A',
    pincode: leadData?.pincode || 'N/A',
    rentEmi: leadData?.rent_amount ? `₹${leadData.rent_amount}` : 'Not Provided',

    // Section 3: Bank Account
    accountHolder: leadData?.account_holder_name || leadData?.name || 'N/A',
    bankName: leadData?.bank_name || 'N/A',
    accountNumber: leadData?.bank_account_number || 'N/A',
    ifscCode: leadData?.bank_ifsc_code || 'N/A',
    branchName: leadData?.bank_branch || 'Not Provided',
    accountType: leadData?.bank_account_type || 'Savings',
    salaryAccount: leadData?.bank_is_salary_account ? 'Yes' : 'Not Provided',

    // Section 4: Employment & Income
    employmentType: leadData?.employment_type || 'Salaried',
    employer: leadData?.company_name || leadData?.employer_name || 'N/A',
    companyType: leadData?.company_type || 'N/A',
    industry: leadData?.industry || 'N/A',
    designation: leadData?.designation || leadData?.role || 'N/A',
    monthlyIncome: leadData?.monthly_income ? `₹${Number(leadData.monthly_income).toLocaleString('en-IN')}` : '₹0',
    experience: leadData?.experience_years ? `${leadData.experience_years} Years` : 'N/A',
    salaryCreditDate: leadData?.salary_date || 'N/A',
    salaryMode: leadData?.salary_mode || 'Online',
    officialEmail: leadData?.official_email || 'N/A',
    workplaceAddress: leadData?.work_address || 'N/A',

    // Section 6: KYC & Government Identifiers
    aadhaarNumber: leadData?.aadhaar_number || 'N/A',
    panNumber: leadData?.pan_number || 'N/A',
    uanNumber: leadData?.uan || leadData?.uan_number || 'Not Provided'
  });

  useEffect(() => {
    if (leadData) {
      setPersonalData({
        fullName: leadData.name || 'Applicant',
        mobile: leadData.mobile || 'N/A',
        email: leadData.email || 'N/A',
        dob: leadData.dob || leadData.date_of_birth || leadData.aadhaar_dob || leadData.pan_dob || 'N/A',
        age: (leadData.age && leadData.age !== 'N/A' && Number(leadData.age) > 0)
          ? `${leadData.age} Years`
          : calculateAgeFromDob(leadData.dob || leadData.date_of_birth || leadData.aadhaar_dob || leadData.pan_dob, leadData),
        gender: (leadData.gender || 'N/A').toUpperCase(),
        fatherName: resolveNonSelfFather(leadData),
        motherName: leadData.mother_name || 'N/A',
        religion: leadData.religion || 'Not Provided',
        maritalStatus: leadData.marital_status || 'N/A',
        education: leadData.education || 'Not Provided',
        addressType: resolveResidenceType(leadData),
        currentAddress: leadData.current_address || leadData.address || 'N/A',
        city: leadData.city || 'N/A',
        state: leadData.state || 'N/A',
        pincode: leadData.pincode || 'N/A',
        rentEmi: leadData.rent_amount ? `₹${leadData.rent_amount}` : 'Not Provided',
        accountHolder: leadData.account_holder_name || leadData.name || 'N/A',
        bankName: leadData.bank_name || 'N/A',
        accountNumber: leadData.bank_account_number || 'N/A',
        ifscCode: leadData.bank_ifsc_code || 'N/A',
        branchName: leadData.bank_branch || 'Not Provided',
        accountType: leadData.bank_account_type || 'Savings',
        salaryAccount: leadData.bank_is_salary_account ? 'Yes' : 'Not Provided',
        employmentType: leadData.employment_type || 'Salaried',
        employer: leadData.company_name || leadData.employer_name || 'N/A',
        companyType: leadData.company_type || 'N/A',
        industry: leadData.industry || 'N/A',
        designation: leadData.designation || leadData.role || 'N/A',
        monthlyIncome: leadData.monthly_income ? `₹${Number(leadData.monthly_income).toLocaleString('en-IN')}` : '₹0',
        experience: leadData.experience_years ? `${leadData.experience_years} Years` : 'N/A',
        salaryCreditDate: leadData.salary_date || 'N/A',
        salaryMode: leadData.salary_mode || 'Online',
        officialEmail: leadData.official_email || 'N/A',
        workplaceAddress: leadData.work_address || 'N/A',
        aadhaarNumber: leadData.aadhaar_number || 'N/A',
        panNumber: leadData.pan_number || 'N/A',
        uanNumber: leadData.uan || leadData.uan_number || 'Not Provided'
      });

      // Map live references from backend payload
      const refList = Array.isArray(leadData.references) && leadData.references.length > 0
        ? leadData.references
        : [];
      if (refList.length > 0) {
        setReferences(refList.map((r, i) => parseReferenceItem(r, i, leadData)));
      } else if (leadData.reference1_name || leadData.ref1_name) {
        const list = [];
        if (leadData.reference1_name || leadData.ref1_name) {
          list.push(parseReferenceItem(null, 0, leadData));
        }
        if (leadData.reference2_name || leadData.ref2_name) {
          list.push(parseReferenceItem(null, 1, leadData));
        }
        setReferences(list);
      } else {
        setReferences([]);
      }
    }
  }, [leadData]);

  // References state (initialized dynamically from leadData)
  const [references, setReferences] = useState(() => {
    const list = Array.isArray(leadData?.references) ? leadData.references : [];
    if (list.length > 0) {
      return list.map((r, i) => parseReferenceItem(r, i, leadData));
    }
    if (leadData?.reference1_name || leadData?.ref1_name) {
      const fallbackList = [];
      if (leadData.reference1_name || leadData.ref1_name) fallbackList.push(parseReferenceItem(null, 0, leadData));
      if (leadData.reference2_name || leadData.ref2_name) fallbackList.push(parseReferenceItem(null, 1, leadData));
      return fallbackList;
    }
    return [];
  });

  // Modal states for editing
  const [editingField, setEditingField] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [savingField, setSavingField] = useState(false);
  const [showAddRefModal, setShowAddRefModal] = useState(false);
  const [newRef, setNewRef] = useState({ name: '', relation: 'FRIEND', phone: '' });
  const [refreshingContacts, setRefreshingContacts] = useState(false);

  const handleEditClick = (fieldKey, currentVal, label) => {
    if (isReadOnly) return;
    setEditingField({ key: fieldKey, label });
    const cleaned = (currentVal === 'N/A' || currentVal === 'Not Provided' || currentVal === '—') ? '' : (currentVal || '');
    setEditValue(cleaned);
  };

  const handleSaveField = async () => {
    if (!editingField || isReadOnly) return;
    setSavingField(true);
    try {
      const targetId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadData?.user_id;
      if (onUpdateField) {
        await onUpdateField(editingField.key, editValue);
      } else {
        if (targetId) {
          const res = await updateLeadField(targetId, editingField.key, editValue);
          if (res && (res.error || res.success === false)) {
            throw new Error(res.error || res.data?.message || 'Failed to save field to database');
          }
        }
        if (onRefreshLead) {
          await onRefreshLead();
        }
        toast.success(`${editingField.label} updated successfully in database!`);
      }
      setPersonalData((prev) => ({
        ...prev,
        [editingField.key]: editValue
      }));
      setEditingField(null);
    } catch (err) {
      console.error('Failed to update personal field:', err);
      if (!onUpdateField) {
        toast.error(err.message || 'Failed to save field to database');
      }
    } finally {
      setSavingField(false);
    }
  };

  const handleDeleteReference = async (id) => {
    if (isReadOnly) return;
    setReferences((prev) => prev.filter((r) => r.id !== id));
    try {
      const targetId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadData?.user_id;
      if (targetId && id) {
        await deleteLeadReference(targetId, id);
      }
      if (onRefreshLead) {
        await onRefreshLead();
      }
      toast.success('Reference removed');
    } catch (e) {
      console.warn('Error deleting reference:', e);
    }
  };

  const handleAddReference = async (e) => {
    e.preventDefault();
    if (isReadOnly) return;
    if (!newRef.name || !newRef.phone) return;
    const cleanMobile = String(newRef.phone).replace(/\D/g, '').slice(-10);
    if (cleanMobile.length !== 10) {
      toast.error('Please enter a valid 10-digit mobile number');
      return;
    }
    const refObj = {
      id: Date.now(),
      name: newRef.name.toUpperCase(),
      relation: newRef.relation.toUpperCase(),
      phone: cleanMobile,
      prefill: 'Manual Entry',
      status: 'Active'
    };
    setReferences((prev) => [...prev, refObj]);
    setNewRef({ name: '', relation: 'FRIEND', phone: '' });
    setShowAddRefModal(false);

    try {
      const targetId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadData?.user_id;
      if (targetId) {
        const res = await addLeadReference(targetId, {
          name: refObj.name,
          mobile: refObj.phone,
          relationship: refObj.relation
        });
        if (res && res.error) {
          throw new Error(res.error);
        }
      }
      if (onRefreshLead) {
        await onRefreshLead();
      }
      toast.success('Reference added and saved to database!');
    } catch (err) {
      console.warn('Error saving reference to database:', err);
      toast.error(err.message || 'Error saving reference');
    }
  };

  const handleRefreshContacts = () => {
    setRefreshingContacts(true);
    setTimeout(() => {
      setRefreshingContacts(false);
    }, 800);
  };

  // Reusable Field Box component matching exact screenshot aesthetics
  const FieldBox = ({ label, value, fieldKey, isHighlighted = false, className = '' }) => {
    const hasStar = String(label).includes('*');
    const cleanLabel = String(label).replace('*', '').trim();
    return (
      <div
        className={`rounded-xl p-3 border transition-all relative flex flex-col justify-between ${
          isHighlighted
            ? 'bg-emerald-50/70 border-emerald-200'
            : 'bg-[#f8fafc]/80 border-slate-200/70 hover:border-slate-300'
        } ${className}`}
      >
        <div className="flex items-start justify-between gap-1 mb-1.5">
          <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase leading-none select-none flex items-center gap-0.5">
            <span>{cleanLabel}</span>
            {hasStar && <span className="text-rose-500 font-black text-xs leading-none">*</span>}
          </span>
          {!isReadOnly && (
            <button
              type="button"
              onClick={() => handleEditClick(fieldKey, value, cleanLabel)}
              className="text-slate-400 hover:text-slate-600 transition-colors p-0.5 rounded cursor-pointer"
              title={`Edit ${cleanLabel}`}
            >
              <Edit2 size={11} />
            </button>
          )}
        </div>
        <div
          className={`text-xs font-black truncate select-all ${
            isHighlighted ? 'text-emerald-900 font-mono tracking-wide' : 'text-slate-800'
          }`}
          title={value}
        >
          {value}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* 1. PERSONAL & CONTACT INFORMATION */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        <div className="mb-4">
          <h3 className="text-xs font-black tracking-wider text-slate-800 uppercase">
            PERSONAL & CONTACT INFORMATION
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <FieldBox label="FULL LEGAL NAME" value={personalData.fullName} fieldKey="fullName" />
          <FieldBox label="MOBILE NUMBER" value={personalData.mobile} fieldKey="mobile" />
          <FieldBox label="PERSONAL EMAIL" value={personalData.email} fieldKey="email" />
          <FieldBox label="DATE OF BIRTH" value={personalData.dob} fieldKey="dob" />

          <FieldBox label="AGE" value={personalData.age} fieldKey="age" />
          <FieldBox label="GENDER" value={personalData.gender} fieldKey="gender" />
          <FieldBox label="FATHER'S NAME" value={personalData.fatherName} fieldKey="fatherName" />
          <FieldBox label="MOTHER'S NAME" value={personalData.motherName} fieldKey="motherName" />

          <FieldBox label="RELIGION" value={personalData.religion} fieldKey="religion" />
          <FieldBox label="MARITAL STATUS" value={personalData.maritalStatus} fieldKey="maritalStatus" />
          <FieldBox label="EDUCATION LEVEL" value={personalData.education} fieldKey="education" />
        </div>
      </div>

      {/* 2. RESIDENTIAL & ADDRESS DETAILS */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        <div className="flex items-center gap-2 mb-4">
          <span className="w-1.5 h-4 bg-blue-600 rounded-sm inline-block" />
          <h3 className="text-xs font-black tracking-wider text-slate-800 uppercase">
            RESIDENTIAL & ADDRESS DETAILS
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <FieldBox label="ADDRESS TYPE" value={personalData.addressType} fieldKey="addressType" />
          <FieldBox
            label="CURRENT ADDRESS"
            value={personalData.currentAddress}
            fieldKey="currentAddress"
            className="sm:col-span-2 lg:col-span-2"
          />
          <FieldBox label="CITY" value={personalData.city} fieldKey="city" />

          <FieldBox label="STATE" value={personalData.state} fieldKey="state" />
          <FieldBox label="PINCODE" value={personalData.pincode} fieldKey="pincode" />
          <FieldBox label="RENT / EMI AMOUNT" value={personalData.rentEmi} fieldKey="rentEmi" />
        </div>
      </div>

      {/* 3. BANK ACCOUNT DETAILS */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-4 bg-emerald-600 rounded-sm inline-block" />
            <h3 className="text-xs font-black tracking-wider text-slate-800 uppercase">
              BANK ACCOUNT DETAILS
            </h3>
          </div>
          <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 rounded-full text-xs font-bold tracking-tight">
            Account Registered
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <FieldBox label="ACCOUNT HOLDER NAME" value={personalData.accountHolder} fieldKey="accountHolder" />
          <FieldBox label="BANK NAME" value={personalData.bankName} fieldKey="bankName" />
          <FieldBox
            label="ACCOUNT NUMBER"
            value={personalData.accountNumber}
            fieldKey="accountNumber"
            isHighlighted={true}
          />
          <FieldBox label="IFSC CODE" value={personalData.ifscCode} fieldKey="ifscCode" />

          <FieldBox label="BRANCH NAME" value={personalData.branchName} fieldKey="branchName" />
          <FieldBox label="ACCOUNT TYPE" value={personalData.accountType} fieldKey="accountType" />
          <FieldBox label="SALARY ACCOUNT" value={personalData.salaryAccount} fieldKey="salaryAccount" />
        </div>
      </div>

      {/* 4. EMPLOYMENT & INCOME DETAILS */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        <div className="flex items-center gap-2 mb-4">
          <span className="w-1.5 h-4 bg-teal-600 rounded-sm inline-block" />
          <h3 className="text-xs font-black tracking-wider text-slate-800 uppercase">
            EMPLOYMENT & INCOME DETAILS
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <FieldBox label="EMPLOYMENT TYPE" value={personalData.employmentType} fieldKey="employmentType" />
          <FieldBox label="EMPLOYER / COMPANY" value={personalData.employer} fieldKey="employer" />
          <FieldBox label="COMPANY TYPE" value={personalData.companyType} fieldKey="companyType" />
          <FieldBox label="INDUSTRY" value={personalData.industry} fieldKey="industry" />

          <FieldBox label="DESIGNATION / ROLE" value={personalData.designation} fieldKey="designation" />
          <FieldBox label="MONTHLY INCOME" value={personalData.monthlyIncome} fieldKey="monthlyIncome" />
          <FieldBox label="EXPERIENCE *" value={personalData.experience} fieldKey="experience" />
          <FieldBox label="SALARY CREDIT DATE *" value={personalData.salaryCreditDate} fieldKey="salaryCreditDate" />

          <FieldBox label="SALARY MODE" value={personalData.salaryMode} fieldKey="salaryMode" />
          <FieldBox label="OFFICIAL EMAIL" value={personalData.officialEmail} fieldKey="officialEmail" />
          <div className="hidden lg:block lg:col-span-2" />

          <FieldBox
            label="WORKPLACE ADDRESS"
            value={personalData.workplaceAddress}
            fieldKey="workplaceAddress"
            className="sm:col-span-2 lg:col-span-4"
          />
        </div>
      </div>

      {/* 5. REFERENCES & EMERGENCY CONTACTS */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-4 bg-amber-500 rounded-sm inline-block" />
            <h3 className="text-xs font-black tracking-wider text-slate-800 uppercase">
              REFERENCES & EMERGENCY CONTACTS
            </h3>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="border border-slate-300 text-slate-700 bg-white px-2.5 py-0.5 rounded-full text-xs font-bold">
              {references.length} Contacts
            </span>
            {!isReadOnly && (
              <button
                type="button"
                onClick={() => setShowAddRefModal(true)}
                className="bg-[#d97706] hover:bg-[#b45309] text-white text-xs font-bold px-3 py-1 rounded-lg flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
              >
                <Plus size={13} />
                <span>Add Reference</span>
              </button>
            )}
          </div>
        </div>

        {/* Reference Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {references.map((ref) => (
            <div
              key={ref.id}
              className="border border-amber-300/80 rounded-xl p-4 bg-amber-50/20 shadow-xs flex flex-col justify-between min-h-[135px]"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-900 uppercase tracking-tight">
                    {ref.name}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="bg-amber-100 text-amber-900 border border-amber-300/80 text-[10px] font-extrabold px-2 py-0.5 rounded uppercase">
                      {ref.relation}
                    </span>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => handleDeleteReference(ref.id)}
                        className="text-slate-400 hover:text-red-500 transition-colors p-0.5 cursor-pointer"
                        title="Delete reference"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-700 font-semibold tracking-wide my-1.5">
                  <span className="flex items-center gap-1 font-mono font-bold text-slate-800">
                    <span>📞</span> {ref.phone}
                  </span>
                  <span className={`text-[9.5px] font-extrabold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                    String(ref.status).toUpperCase() === 'VERIFIED'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}>
                    {ref.status || 'VERIFIED'}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 pt-2 border-t border-amber-200/60 text-[10px]">
                <div className="text-slate-600 font-medium flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  {ref.prefill_name ? (
                    <>
                      <span className="flex items-center gap-1">
                        <span className="text-[7px] text-amber-500">●</span>
                        <span><strong className="text-slate-800 font-bold">Reg:</strong> {ref.prefill_name}</span>
                      </span>
                      {ref.father_name && (
                        <span>• <strong className="text-slate-800 font-bold">F/H:</strong> {ref.father_name}</span>
                      )}
                      {ref.match_score && (
                        <span className="text-emerald-700 font-bold">
                          • Match: {String(ref.match_score).replace(' Confidence Match (Exact Phone)', '%').replace(' Confidence Match', '%')}
                        </span>
                      )}
                    </>
                  ) : ref.prefill && !ref.prefill.includes('No prefill') ? (
                    <span className="flex items-center gap-1" title={ref.prefill}>
                      <span className="text-[7px] text-amber-500">●</span>
                      <span>{ref.prefill}</span>
                    </span>
                  ) : (
                    <span className="text-slate-400 italic">No telecom prefill record</span>
                  )}
                </div>
                {ref.address && (
                  <div className="text-[9.5px] text-slate-500 flex items-start gap-1 leading-snug pt-0.5 border-t border-amber-200/30" title={ref.address}>
                    <span className="text-amber-600 shrink-0 mt-0.5">📍</span>
                    <span className="line-clamp-2">{ref.address}</span>
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Add New Reference Placeholder Card */}
          {!isReadOnly && (
            <div
              onClick={() => setShowAddRefModal(true)}
              className="border-2 border-dashed border-amber-300 rounded-xl p-4 bg-amber-50/10 flex flex-col items-center justify-center cursor-pointer hover:bg-amber-50/30 transition-all min-h-[135px] text-center group"
            >
              <div className="w-7 h-7 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center font-black text-sm group-hover:scale-110 transition-transform">
                <Plus size={15} />
              </div>
              <div className="text-xs font-bold text-slate-800 mt-2">
                Add New Reference
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Click to add contact details
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 6. KYC & GOVERNMENT IDENTIFIERS */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        <div className="flex items-center gap-2 mb-4">
          <span className="w-1.5 h-4 bg-indigo-600 rounded-sm inline-block" />
          <h3 className="text-xs font-black tracking-wider text-slate-800 uppercase">
            KYC & GOVERNMENT IDENTIFIERS
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <FieldBox label="AADHAAR NUMBER" value={personalData.aadhaarNumber} fieldKey="aadhaarNumber" />
          <FieldBox label="PAN NUMBER" value={personalData.panNumber} fieldKey="panNumber" />
          <FieldBox label="UAN NUMBER" value={personalData.uanNumber} fieldKey="uanNumber" />
        </div>
      </div>

      {/* 7. CUSTOMER CONTACTS (PHONEBOOK / DATABASE) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-1.5 h-4 bg-indigo-600 rounded-sm inline-block" />
            <h3 className="text-xs font-black tracking-wider text-slate-800 uppercase">
              CUSTOMER CONTACTS (PHONEBOOK / DATABASE)
            </h3>
            <span className="border border-blue-200 text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
              0 Numbers Captured
            </span>
            <span className="border border-emerald-300 text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
              Connected User ID: {leadData?.id || leadData?.userId || 'N/A'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleRefreshContacts}
            disabled={refreshingContacts}
            className="border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-2xs self-start sm:self-auto cursor-pointer transition-colors"
          >
            <RefreshCw size={12} className={refreshingContacts ? 'animate-spin text-teal-600' : ''} />
            <span>Refresh Contacts</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-500 mb-4 pl-3.5">
          All phonebook and captured contact numbers for this customer stored in the database (connected via User ID #{leadData?.id || leadData?.userId || 'N/A'}) • Primary Mobile: {leadData?.mobile || 'N/A'}
        </p>

        {/* Empty State Container */}
        <div className="border border-dashed border-slate-200 rounded-xl py-12 px-4 flex flex-col items-center justify-center text-center bg-slate-50/40">
          <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-500 flex items-center justify-center mb-2">
            <Users size={18} />
          </div>
          <h4 className="text-xs font-black text-slate-700">
            No additional customer contacts stored in database
          </h4>
          <p className="text-[11px] text-slate-400 mt-1 max-w-md">
            No phone numbers recorded in customer_contacts or user_contacts for User ID: {leadData?.id || leadData?.userId || 'N/A'}
          </p>
        </div>
      </div>

      {/* Edit Field Modal */}
      {editingField && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight">
                Edit {editingField.label}
              </h3>
              <button
                type="button"
                onClick={() => setEditingField(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X size={16} />
              </button>
            </div>

            <div className="py-4">
              <label className="block text-xs font-bold text-slate-600 mb-1.5 uppercase">
                {editingField.label} Value
              </label>
              <input
                type="text"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                autoFocus
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-semibold text-slate-800"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingField(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveField}
                disabled={savingField}
                className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors shadow-sm cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                {savingField ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>Saving to DB...</span>
                  </>
                ) : (
                  <span>Save Changes</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Reference Modal */}
      {showAddRefModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight">
                Add New Reference Contact
              </h3>
              <button
                type="button"
                onClick={() => setShowAddRefModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleAddReference} className="py-4 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">
                  Contact Full Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. AMIT KUMAR"
                  value={newRef.name}
                  onChange={(e) => setNewRef((prev) => ({ ...prev, name: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">
                  Relationship
                </label>
                <select
                  value={newRef.relation}
                  onChange={(e) => setNewRef((prev) => ({ ...prev, relation: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold text-slate-800 bg-white"
                >
                  <option value="BROTHER">BROTHER</option>
                  <option value="SISTER">SISTER</option>
                  <option value="FATHER">FATHER</option>
                  <option value="MOTHER">MOTHER</option>
                  <option value="FRIEND">FRIEND</option>
                  <option value="COLLEAGUE">COLLEAGUE</option>
                  <option value="OTHER">OTHER</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">
                  10-Digit Mobile Number
                </label>
                <input
                  type="tel"
                  required
                  placeholder="e.g. 9876543210"
                  value={newRef.phone}
                  onChange={(e) => setNewRef((prev) => ({ ...prev, phone: e.target.value }))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500 text-sm font-semibold text-slate-800"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddRefModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-amber-600 hover:bg-amber-700 transition-colors shadow-sm cursor-pointer"
                >
                  Add Reference
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
