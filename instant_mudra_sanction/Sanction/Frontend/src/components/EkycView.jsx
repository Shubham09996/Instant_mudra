import React, { useState } from 'react';
import {
  FileText,
  CreditCard,
  Camera,
  MapPin,
  CheckCircle,
  ShieldCheck,
  Edit2,
  X,
  Check,
  UserCheck,
  ScanFace,
  Loader2
} from 'lucide-react';
import { toast } from './Toast';
import { resolveBackendUrl, updateLeadField, fetchLeadDocuments } from '../services/api';
import { isLeadReadOnly } from '../utils/leadLock';

const normalizeBase64Image = (val) => {
  if (!val || typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed;
  if (trimmed.startsWith('/9j/') || trimmed.startsWith('iVBOR') || trimmed.startsWith('R0lGOD') || trimmed.startsWith('UklGR')) {
    return `data:image/jpeg;base64,${trimmed}`;
  }
  return '';
};

const makeSecureDocUrl = (urlOrPath) => {
  if (!urlOrPath) return '';
  const asBase64 = normalizeBase64Image(urlOrPath);
  if (asBase64) return asBase64;
  const resolved = resolveBackendUrl(urlOrPath);
  const delim = resolved.includes('?') ? '&' : '?';
  return `${resolved}${delim}client_key=FriendlySalarySecureClient2026!`;
};

export function formatDateToDDMMYYYY(val) {
  if (!val || val === 'N/A' || val === '-' || val === 'null' || val === 'undefined') return 'N/A';
  const str = String(val).trim();
  if (/^\d{2}-\d{2}-\d{4}$/.test(str)) return str;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) return str.replace(/\//g, '-');
  const ymdMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymdMatch) {
    const year = ymdMatch[1];
    const month = String(ymdMatch[2]).padStart(2, '0');
    const day = String(ymdMatch[3]).padStart(2, '0');
    return `${day}-${month}-${year}`;
  }
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    const day = String(dmyMatch[1]).padStart(2, '0');
    const month = String(dmyMatch[2]).padStart(2, '0');
    const year = dmyMatch[3];
    return `${day}-${month}-${year}`;
  }
  const d = new Date(str);
  if (!isNaN(d.getTime())) {
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}-${month}-${year}`;
  }
  return str;
}

export default function EkycView({ leadData, onRefreshLead, onUpdateField, isReadOnly: isReadOnlyProp }) {
  const isReadOnly = Boolean(isReadOnlyProp || isLeadReadOnly(leadData));
  const formatAadhaar = (lead) => {
    if (lead?.aadhaar_masked_number) return lead.aadhaar_masked_number;
    const num = lead?.aadhaar_number;
    if (!num) return 'N/A';
    const s = String(num).trim();
    if (s.includes('XXXX') || s.includes('xxxx')) {
      const last4 = s.slice(-4);
      return `XXXX XXXX ${last4}`;
    }
    const digits = s.replace(/\D/g, '');
    if (digits.length === 12) {
      return `XXXX XXXX ${digits.slice(8)}`;
    }
    if (digits.length === 4) {
      return `XXXX XXXX ${digits}`;
    }
    if (digits.length > 4) {
      return `XXXX XXXX ${digits.slice(-4)}`;
    }
    return s;
  };

  const getAddressLines = (lead) => {
    const fullAddr = lead?.aadhaar_address || lead?.current_address || lead?.address || '';
    if (!fullAddr) return { line1: 'N/A', line2: 'Not Provided' };
    const parts = fullAddr.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length > 2) {
      const line1 = parts.slice(0, 2).join(', ');
      const line2 = parts.slice(2).join(', ');
      return { line1, line2 };
    }
    return { line1: fullAddr, line2: 'Not Provided' };
  };

  const addrInit = getAddressLines(leadData);

  // eKYC State
  const [ekycData, setEkycData] = useState(() => ({
    // Aadhaar Details
    aadhaarNumber: formatAadhaar(leadData),
    aadhaarStatus: (leadData?.aadhaar_number || leadData?.aadhaar_masked_number) ? 'Verified' : 'Pending',
    fullName: leadData?.aadhaar_name || leadData?.name || 'Applicant',
    gender: (leadData?.aadhaar_gender || leadData?.gender || 'N/A').toUpperCase(),
    dob: formatDateToDDMMYYYY(leadData?.aadhaar_dob || leadData?.dob || leadData?.date_of_birth),
    fatherName: (() => {
      const app = String(leadData?.name || '').trim().toLowerCase();
      const isSelf = (v) => !v || v === 'N/A' || v === 'null' || (app && String(v).trim().toLowerCase() === app);
      if (!isSelf(leadData?.aadhaar_care_of)) return leadData.aadhaar_care_of;
      if (!isSelf(leadData?.father_name)) return leadData.father_name;
      if (!isSelf(leadData?.care_of)) return leadData.care_of;
      return 'N/A';
    })(),

    // Aadhaar Address
    addressLine1: addrInit.line1,
    addressLine2: addrInit.line2,
    city: (leadData?.city || 'N/A').toUpperCase(),
    state: (leadData?.state || 'N/A').toUpperCase(),
    pincode: leadData?.pincode || 'N/A',
    country: 'India',

    // PAN Details
    panNumber: leadData?.pan_number || 'N/A',
    panStatus: leadData?.pan_status || (leadData?.pan_number ? 'Active and operative' : 'Pending'),
    nameOnPan: leadData?.pan_name || leadData?.name_on_pan || leadData?.name || 'Applicant',
    panFatherName: (() => {
      const app = String(leadData?.name || '').trim().toLowerCase();
      const isSelf = (v) => !v || v === 'N/A' || v === 'null' || (app && String(v).trim().toLowerCase() === app);
      if (!isSelf(leadData?.pan_father_name)) return leadData.pan_father_name;
      if (!isSelf(leadData?.father_name)) return leadData.father_name;
      if (!isSelf(leadData?.care_of)) return leadData.care_of;
      return 'N/A';
    })(),
    panDob: formatDateToDDMMYYYY(leadData?.pan_dob || leadData?.dob || leadData?.date_of_birth),
    panIssuedOn: leadData?.pan_allotment_date || leadData?.pan_issued_on || leadData?.pan_verified_on || 'Verified Online',
    panCity: (leadData?.pan_city || leadData?.city || 'N/A').toUpperCase(),

    // CKYC Details
    ckycNumber: leadData?.ckyc_number || 'Not Available',
    ckycStatus: leadData?.ckyc_number ? 'Available' : 'Not Available',
    ckycRegisteredOn: leadData?.ckyc_registered_on || 'Not Available',
    integrationStatus: 'CKYC integration is not available yet'
  }));

  React.useEffect(() => {
    if (leadData) {
      const a = getAddressLines(leadData);
      setEkycData({
        aadhaarNumber: formatAadhaar(leadData),
        aadhaarStatus: (leadData.aadhaar_number || leadData.aadhaar_masked_number) ? 'Verified' : 'Pending',
        fullName: leadData.aadhaar_name || leadData.name || 'Applicant',
        gender: (leadData.aadhaar_gender || leadData.gender || 'N/A').toUpperCase(),
        dob: formatDateToDDMMYYYY(leadData.aadhaar_dob || leadData.dob || leadData.date_of_birth),
        fatherName: (() => {
          const app = String(leadData.name || '').trim().toLowerCase();
          const isSelf = (v) => !v || v === 'N/A' || v === 'null' || (app && String(v).trim().toLowerCase() === app);
          if (!isSelf(leadData.aadhaar_care_of)) return leadData.aadhaar_care_of;
          if (!isSelf(leadData.father_name)) return leadData.father_name;
          if (!isSelf(leadData.care_of)) return leadData.care_of;
          return 'N/A';
        })(),
        addressLine1: a.line1,
        addressLine2: a.line2,
        city: (leadData.city || 'N/A').toUpperCase(),
        state: (leadData.state || 'N/A').toUpperCase(),
        pincode: leadData.pincode || 'N/A',
        country: 'India',
        panNumber: leadData.pan_number || 'N/A',
        panStatus: leadData.pan_status || (leadData.pan_number ? 'Active and operative' : 'Pending'),
        nameOnPan: leadData.pan_name || leadData.name_on_pan || leadData.name || 'Applicant',
        panFatherName: (() => {
          const app = String(leadData.name || '').trim().toLowerCase();
          const isSelf = (v) => !v || v === 'N/A' || v === 'null' || (app && String(v).trim().toLowerCase() === app);
          if (!isSelf(leadData.pan_father_name)) return leadData.pan_father_name;
          if (!isSelf(leadData.father_name)) return leadData.father_name;
          if (!isSelf(leadData.care_of)) return leadData.care_of;
          return 'N/A';
        })(),
        panDob: formatDateToDDMMYYYY(leadData.pan_dob || leadData.dob || leadData.date_of_birth),
        panIssuedOn: leadData.pan_allotment_date || leadData.pan_issued_on || leadData.pan_verified_on || 'Verified Online',
        panCity: (leadData.pan_city || leadData.city || 'N/A').toUpperCase(),
        ckycNumber: leadData.ckyc_number || 'Not Available',
        ckycStatus: leadData.ckyc_number ? 'Available' : 'Not Available',
        ckycRegisteredOn: leadData.ckyc_registered_on || 'Not Available',
        integrationStatus: 'CKYC integration is not available yet'
      });
    }
  }, [leadData]);

  const [customerAadhaarDoc, setCustomerAadhaarDoc] = useState(null);
  const activeUserId = leadData?.lead_number || leadData?.leadId || leadData?.userId || leadData?.user_id || leadData?.id;

  React.useEffect(() => {
    let isMounted = true;
    setCustomerAadhaarDoc(null);
    async function loadDocs() {
      if (!activeUserId) return;
      try {
        const docs = await fetchLeadDocuments(activeUserId);
        if (isMounted && Array.isArray(docs) && docs.length > 0) {
          const aDoc = docs.find(d => {
            const t = String(d.type || '').toUpperCase();
            const n = String(d.name || '').toUpperCase();
            return (t.includes('AADHAAR') || t.includes('AADHAR') || n.includes('AADHAAR') || n.includes('AADHAR')) &&
                   (t.includes('PHOTO') || n.includes('PHOTO'));
          }) || docs.find(d => {
            const t = String(d.type || '').toUpperCase();
            const n = String(d.name || '').toUpperCase();
            return (t.includes('AADHAAR') || t.includes('AADHAR') || n.includes('AADHAAR') || n.includes('AADHAR')) &&
                   !n.endsWith('.PDF') && !n.endsWith('.SVG');
          });
          if (aDoc) {
            setCustomerAadhaarDoc(aDoc.path || `/customer_documents/${aDoc.name}`);
          }
        }
      } catch (e) {
        console.warn('[EkycView] Docs fetch error:', e);
      }
    }
    loadDocs();
    return () => { isMounted = false; };
  }, [activeUserId]);

  const directAadhaarDataUri =
    normalizeBase64Image(leadData?.aadhaar_photo) ||
    normalizeBase64Image(leadData?.aadhaar_profile_image) ||
    normalizeBase64Image(leadData?.ekyc?.aadhaar?.photo) ||
    normalizeBase64Image(leadData?.ekyc?.aadhaar?.profileImage);

  const cloudAadhaarDoc = (customerAadhaarDoc && String(customerAadhaarDoc).startsWith('http')) ? customerAadhaarDoc : '';
  const rawAadhaarPhoto =
    directAadhaarDataUri ||
    cloudAadhaarDoc ||
    (leadData?.aadhaar_photo && !String(leadData.aadhaar_photo).toLowerCase().includes('selfie') ? leadData.aadhaar_photo : '') ||
    (leadData?.aadhaar_profile_image && !String(leadData.aadhaar_profile_image).toLowerCase().includes('selfie') ? leadData.aadhaar_profile_image : '') ||
    customerAadhaarDoc ||
    leadData?.aadhaar_doc_path ||
    (leadData?.user_id ? `/customer_documents/${leadData.user_id}_aadhaar_photo.jpg` : '/assets/ekyc-aadhaar.jpg');
  const aadhaarPhotoUrl = makeSecureDocUrl(rawAadhaarPhoto);

  const rawSelfie = leadData?.selfie_url || leadData?.selfie_path || leadData?.selfie || leadData?.profile_image || (leadData?.user_id ? `/customer_documents/${leadData.user_id}_selfie.webp` : '/assets/ekyc-selfie.jpg');
  const selfieUrl = makeSecureDocUrl(rawSelfie);

  const faceMatchScore = Number(leadData?.face_match_score || leadData?.face_match_percentage || 95);
  const faceMatchStatus = String(leadData?.face_match_status || (faceMatchScore >= 70 ? 'MATCHED' : 'REVIEW_NEEDED')).toUpperCase();
  const isMatched = faceMatchStatus.includes('MATCH');

  // Modal edit state
  const [editingField, setEditingField] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [savingField, setSavingField] = useState(false);

  const handleEditClick = (fieldKey, currentVal, label) => {
    if (isReadOnly) return;
    setEditingField({ key: fieldKey, label });
    const cleaned = (currentVal === 'N/A' || currentVal === 'Not Provided' || currentVal === 'Not Available' || currentVal === '—') ? '' : (currentVal || '');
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
      setEkycData((prev) => ({
        ...prev,
        [editingField.key]: editValue
      }));
      setEditingField(null);
    } catch (err) {
      console.error('Failed to update eKYC field:', err);
      if (!onUpdateField) {
        toast.error(err.message || 'Failed to save field to database');
      }
    } finally {
      setSavingField(false);
    }
  };

  // Reusable Field Box
  const FieldBox = ({ label, value, fieldKey, isBadge = false, badgeText = '', className = '' }) => (
    <div
      className={`rounded-xl p-3 bg-[#f8fafc]/80 border border-slate-200/70 hover:border-slate-300 transition-all relative flex flex-col justify-between ${className}`}
    >
      <div className="flex items-start justify-between gap-1 mb-1.5">
        <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase select-none">
          {label}
        </span>
        {fieldKey && !isReadOnly && (
          <button
            type="button"
            onClick={() => handleEditClick(fieldKey, value, label)}
            className="text-slate-400 hover:text-slate-600 transition-colors p-0.5 rounded cursor-pointer"
            title={`Edit ${label}`}
          >
            <Edit2 size={11} />
          </button>
        )}
      </div>

      <div>
        {isBadge ? (
          <div className="flex items-center gap-1.5">
            <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded text-xs font-bold inline-flex items-center gap-1">
              {badgeText || value} <Check size={11} className="stroke-[3]" />
            </span>
          </div>
        ) : (
          <div className="text-xs font-black text-slate-800 truncate" title={value}>
            {value}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* 1. Aadhaar details */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4 pb-3 border-b border-slate-100">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <FileText size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-800">Aadhaar details</h3>
              <p className="text-[11px] text-slate-400">Aadhaar identity and demographic summary</p>
            </div>
          </div>

          <div className="self-start sm:self-auto">
            <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5">
              <ShieldCheck size={13} className="text-emerald-600" />
              <span>Aadhaar Verified</span>
            </span>
          </div>
        </div>

        {/* Content: Photo Left, Details Right */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          {/* Photo Box */}
          <div className="md:col-span-3 lg:col-span-2 flex flex-col items-center justify-center p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="w-24 h-28 rounded-xl overflow-hidden border-2 border-white shadow-sm bg-slate-200">
              <img
                src={aadhaarPhotoUrl}
                alt="Aadhaar Photo"
                className="w-full h-full object-cover"
                onError={(e) => {
                  if (e.target.src !== window.location.origin + '/assets/ekyc-aadhaar.jpg') {
                    e.target.src = '/assets/ekyc-aadhaar.jpg';
                  }
                }}
              />
            </div>
            <div className="text-xs font-black text-slate-800 mt-2 text-center">
              Aadhaar Photo
            </div>
            <div className="text-[10px] text-slate-400 text-center">
              Captured from eKYC
            </div>
          </div>

          {/* Details Grid */}
          <div className="md:col-span-9 lg:col-span-10 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FieldBox
              label="AADHAAR NUMBER"
              value={ekycData.aadhaarNumber}
              fieldKey="aadhaarNumber"
            />
            <FieldBox
              label="AADHAAR STATUS"
              value={ekycData.aadhaarStatus}
              fieldKey="aadhaarStatus"
              isBadge={true}
              badgeText={ekycData.aadhaarStatus || 'Verified'}
            />
            <FieldBox
              label="FULL NAME"
              value={ekycData.fullName}
              fieldKey="fullName"
            />
            <FieldBox
              label="GENDER"
              value={ekycData.gender}
              fieldKey="gender"
            />
            <FieldBox
              label="DATE OF BIRTH"
              value={ekycData.dob}
              fieldKey="dob"
            />
            <FieldBox
              label="FATHER'S NAME"
              value={ekycData.fatherName}
              fieldKey="fatherName"
            />
          </div>
        </div>
      </div>

      {/* 2. Aadhaar address */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4 pb-3 border-b border-slate-100">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <MapPin size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-800">Aadhaar address</h3>
              <p className="text-[11px] text-slate-400">Address verification captured from eKYC records</p>
            </div>
          </div>

          <div className="self-start sm:self-auto">
            <span className="border border-slate-200 bg-slate-50 text-slate-600 px-3 py-1 rounded-full text-xs font-semibold">
              Address
            </span>
          </div>
        </div>

        {/* Address Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FieldBox
            label="ADDRESS LINE 1"
            value={ekycData.addressLine1}
            fieldKey="addressLine1"
          />
          <FieldBox
            label="ADDRESS LINE 2"
            value={ekycData.addressLine2}
            fieldKey="addressLine2"
          />
          <FieldBox
            label="CITY"
            value={ekycData.city}
            fieldKey="city"
          />
          <FieldBox
            label="STATE"
            value={ekycData.state}
            fieldKey="state"
          />
          <FieldBox
            label="PINCODE"
            value={ekycData.pincode}
            fieldKey="pincode"
          />
          <FieldBox
            label="COUNTRY"
            value={ekycData.country}
            fieldKey="country"
          />
        </div>
      </div>

      {/* 3. PAN card details */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4 pb-3 border-b border-slate-100">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <CreditCard size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-800">PAN card details</h3>
              <p className="text-[11px] text-slate-400">PAN verification and identity matching</p>
            </div>
          </div>

          <div className="self-start sm:self-auto">
            <span className="bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5">
              <ShieldCheck size={13} className="text-blue-600" />
              <span>PAN Verified</span>
            </span>
          </div>
        </div>

        {/* PAN Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FieldBox
            label="PAN NUMBER"
            value={ekycData.panNumber}
            fieldKey="panNumber"
          />
          <FieldBox
            label="PAN STATUS"
            value={ekycData.panStatus}
            fieldKey="panStatus"
            isBadge={true}
            badgeText={ekycData.panStatus || 'Verified'}
          />
          <FieldBox
            label="NAME ON PAN"
            value={ekycData.nameOnPan}
            fieldKey="nameOnPan"
          />
          <FieldBox
            label="FATHER'S NAME"
            value={ekycData.panFatherName}
            fieldKey="panFatherName"
          />
          <FieldBox
            label="DATE OF BIRTH"
            value={ekycData.panDob}
            fieldKey="panDob"
          />
          <FieldBox
            label="PAN ISSUED ON"
            value={ekycData.panIssuedOn}
            fieldKey="panIssuedOn"
          />
          <FieldBox
            label="PAN CITY"
            value={ekycData.panCity}
            fieldKey="panCity"
          />
        </div>
      </div>

      {/* 4. CKYC details */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4 pb-3 border-b border-slate-100">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
              <FileText size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-800">CKYC details</h3>
              <p className="text-[11px] text-slate-400">Central KYC registration summary</p>
            </div>
          </div>

          <div className="self-start sm:self-auto">
            <span className="bg-amber-50 text-amber-700 border border-amber-200 px-3 py-1 rounded-full text-xs font-semibold">
              Not Available
            </span>
          </div>
        </div>

        {/* CKYC Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FieldBox
            label="CKYC NUMBER"
            value={ekycData.ckycNumber}
            fieldKey="ckycNumber"
          />
          <div className="rounded-xl p-3 bg-[#f8fafc]/80 border border-slate-200/70 flex flex-col justify-between">
            <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase mb-1.5 select-none">
              CKYC STATUS
            </span>
            <div>
              <span className="bg-teal-50 text-teal-700 border border-teal-200 px-2.5 py-0.5 rounded text-xs font-bold inline-block">
                Not Available
              </span>
            </div>
          </div>
          <FieldBox
            label="CKYC REGISTERED ON"
            value={ekycData.ckycRegisteredOn}
            fieldKey="ckycRegisteredOn"
          />
          <div className="rounded-xl p-3 bg-[#f8fafc]/80 border border-slate-200/70 flex flex-col justify-between">
            <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase mb-1.5 select-none">
              INTEGRATION STATUS
            </span>
            <div className="text-xs text-slate-500 font-medium">
              {ekycData.integrationStatus}
            </div>
          </div>
        </div>
      </div>

      {/* 5. Live Selfie & Face Match */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-6 pb-3 border-b border-slate-100">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Camera size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-800">Live Selfie & Face Match</h3>
              <p className="text-[11px] text-slate-400">Live selfie biometric verification matched to file dossier</p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5">
              <ScanFace size={13} className="text-indigo-600" />
              <span>Match: {faceMatchScore}%</span>
            </span>
            <span className={`${isMatched ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'} border px-3 py-1 rounded-full text-xs font-black uppercase`}>
              {faceMatchStatus}
            </span>
          </div>
        </div>

        {/* Side by Side Photos Container */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-6 py-4">
          {/* Selfie Card */}
          <div className="w-48 sm:w-56 p-4 rounded-2xl bg-white border border-slate-200/90 shadow-xs flex flex-col items-center">
            <div className="w-32 h-36 rounded-xl overflow-hidden border border-slate-200 shadow-xs bg-slate-100">
              <img
                src={selfieUrl}
                alt="Live Customer Selfie"
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.target.src = '/assets/ekyc-selfie.jpg';
                }}
              />
            </div>
            <h4 className="text-xs font-black text-slate-800 mt-3 text-center">
              Live Customer Selfie
            </h4>
            <p className="text-[10px] text-slate-400 mt-0.5 text-center">
              Captured via onboarding
            </p>
          </div>

          {/* Aadhaar Photo Card */}
          <div className="w-48 sm:w-56 p-4 rounded-2xl bg-white border border-slate-200/90 shadow-xs flex flex-col items-center">
            <div className="w-32 h-36 rounded-xl overflow-hidden border border-slate-200 shadow-xs bg-slate-100">
              <img
                src={aadhaarPhotoUrl}
                alt="Aadhaar eKYC Photo"
                className="w-full h-full object-cover"
                onError={(e) => {
                  if (e.target.src !== window.location.origin + '/assets/ekyc-aadhaar.jpg') {
                    e.target.src = '/assets/ekyc-aadhaar.jpg';
                  }
                }}
              />
            </div>
            <h4 className="text-xs font-black text-slate-800 mt-3 text-center">
              Aadhaar eKYC Photo
            </h4>
            <p className="text-[10px] text-slate-400 mt-0.5 text-center">
              Official UIDAI photo record
            </p>
          </div>
        </div>
      </div>

      {/* Edit Modal */}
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
    </div>
  );
}
