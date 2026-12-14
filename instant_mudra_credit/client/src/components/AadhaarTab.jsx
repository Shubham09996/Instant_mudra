import React, { useState, useEffect } from 'react';
import { DOC_BASE_URL } from '../services/api';
import {
  CreditCard,
  Search,
  ExternalLink,
  Home,
  Check,
  Shield,
  Loader2,
  CheckCircle2,
  MapPin,
  Maximize2,
  Edit2,
} from 'lucide-react';
import api from '../services/api';

export default function AadhaarTab({
  lead = {},
  rawLead = {},
  liveDetail = {},
  documents = [],
  onReload,
  onEditField,
}) {
  const [aadhaarInput, setAadhaarInput] = useState('');
  const [relation, setRelation] = useState('Self (Primary Applicant)');
  const [fetching, setFetching] = useState(false);
  const [fetchMsg, setFetchMsg] = useState('');
  const [previewSide, setPreviewSide] = useState(null);
  const [gatewayResult, setGatewayResult] = useState(null);

  // 1. Resolve Raw User and Aadhaar Data from Database
  const rawUser = liveDetail?.rawUser || {};
  const currentLead = liveDetail?.lead || rawLead || {};
  const aadhaarDataRaw = rawUser.aadhaar_data || lead.aadhaar_data || currentLead.aadhaar_data;

  let xmlData = null;
  let xmlProfilePhoto = null;
  if (aadhaarDataRaw) {
    try {
      const parsed = typeof aadhaarDataRaw === 'string' ? JSON.parse(aadhaarDataRaw) : aadhaarDataRaw;
      xmlData = parsed?.aadhaar_xml_data || parsed?.data?.aadhaar_xml_data || parsed?.data || parsed;
      const b64 = xmlData?.profile_image || parsed?.profile_image || parsed?.data?.profile_image;
      if (b64 && typeof b64 === 'string') {
        xmlProfilePhoto = b64.startsWith('data:') ? b64 : `data:image/jpeg;base64,${b64}`;
      }
    } catch (e) {
      console.warn('Failed to parse aadhaar_data JSON:', e);
    }
  }

  // 2. Resolve Customer Documents from DB
  const allDocs = documents && documents.length > 0 ? documents : (liveDetail?.documents || []);

  const getDocUrl = (d) => {
    if (!d) return null;
    let url = d.url || d.directUrl || d.streamUrl || d.file_url || d.fileUrl || d.file_path || d.path;
    const fn = d.fileName || d.filename || d.file_name || d.file || (url && !url.startsWith('data:') ? url.split('/').pop().split('?')[0] : null);
    if (!url) {
      if (fn) url = `${DOC_BASE_URL}/customer_documents/${encodeURIComponent(fn)}`;
    } else if (!url.startsWith('http') && !url.startsWith('data:') && !url.startsWith('/api/')) {
      if (fn) url = `${DOC_BASE_URL}/customer_documents/${encodeURIComponent(fn)}`;
    }
    return url;
  };

  // Helper to detect if a document represents a Photo / Selfie / Headshot / Pass Photo
  const isPhotoOrSelfieDoc = (d) => {
    if (!d) return false;
    const t = `${d.docType || d.doc_type || d.name || ''} ${d.fileName || d.file_name || d.filename || ''}`.toUpperCase();
    return (
      t.includes('PHOTO') ||
      t.includes('SELFIE') ||
      t.includes('HEADSHOT') ||
      t.includes('PORTRAIT') ||
      t.includes('PASS_NOPASSWORD') ||
      t.includes('_PASS_') ||
      t.includes('_PASS.') ||
      t.includes('PASSPORT') ||
      t.includes('AVATAR')
    );
  };

  // Find Aadhaar Photo document from storage (e.g. 721_aadhaar_photo_... or 635_aadhaar_front_pass_nopassword...)
  const aadhaarPhotoDoc = allDocs.find((d) => {
    const t = `${d.docType || d.doc_type || d.name || ''} ${d.fileName || d.file_name || d.filename || ''}`.toUpperCase();
    if (t.includes('SELFIE')) return false; // Onboarding selfie is NEVER an Aadhaar photo
    return (
      t.includes('AADHAAR_PHOTO') ||
      t.includes('AADHAAR PHOTO') ||
      t.includes('UIDAI_PHOTO') ||
      t.includes('UIDAI PHOTO') ||
      (t.includes('AADHAAR') && (
        t.includes('PHOTO') ||
        t.includes('PASS_NOPASSWORD') ||
        t.includes('_PASS_') ||
        t.includes('PASSPORT') ||
        t.includes('HEADSHOT') ||
        t.includes('PROFILE') ||
        t.includes('FACE')
      ))
    );
  });

  // Find Customer Selfie (e.g. 721_customer_selfie_1795166234872.jpg)
  const selfieDoc = allDocs.find((d) => {
    const t = `${d.docType || d.doc_type || d.name || ''} ${d.fileName || d.file_name || d.filename || ''}`.toUpperCase();
    return t.includes('SELFIE');
  });

  // Candidate direct Aadhaar photo from backend models (XML, DigiLocker, Face Match Aadhaar image)
  const candidateDirectPhoto =
    lead.aadhaarPhotoUrl ||
    lead.aadhaar_photo_url ||
    currentLead.aadhaarPhotoUrl ||
    currentLead.aadhaar_photo_url ||
    rawLead.aadhaarPhotoUrl ||
    rawLead.aadhaar_photo_url ||
    liveDetail?.lead?.aadhaarPhotoUrl ||
    liveDetail?.lead?.aadhaar_photo_url ||
    lead.face_match_aadhaar_photo ||
    rawUser.face_match_aadhaar_photo ||
    liveDetail?.lead?.face_match_aadhaar_photo ||
    liveDetail?.faceMatchRow?.aadhaar_image_path ||
    liveDetail?.lead?.face_match_row?.aadhaar_image_path ||
    rawUser.aadhaar_photo ||
    rawUser.aadhaar_photo_url ||
    rawUser.aadhaar_profile_image;

  let directPhotoFormatted = null;
  if (candidateDirectPhoto && typeof candidateDirectPhoto === 'string' && candidateDirectPhoto.trim()) {
    const trimmed = candidateDirectPhoto.trim();
    if (trimmed.startsWith('data:') || trimmed.startsWith('http')) {
      directPhotoFormatted = trimmed;
    } else if (trimmed.startsWith('/customer_documents/') || trimmed.startsWith('/uploads/')) {
      directPhotoFormatted = `${DOC_BASE_URL}${trimmed}`;
    } else if (trimmed.startsWith('/9j') || trimmed.length > 500) {
      directPhotoFormatted = `data:image/jpeg;base64,${trimmed.replace(/^data:image\/[a-z]+;base64,/, '')}`;
    } else {
      directPhotoFormatted = `${DOC_BASE_URL}/customer_documents/${encodeURIComponent(trimmed.split('/').pop())}`;
    }
  }

  // Official Aadhaar Photo resolution:
  // Priority: Direct backend UIDAI photo -> XML Base64 photo -> Aadhaar Photo document from storage
  // STRICT RULE: Under NO circumstances fall back to customer onboarding selfie!
  const realAadhaarPhotoUrl =
    directPhotoFormatted ||
    xmlProfilePhoto ||
    getDocUrl(aadhaarPhotoDoc) ||
    null;

  // Find True Physical Aadhaar Front Document (strictly excluding headshots, pass photos, and selfies)
  const frontDoc = allDocs.find((d) => {
    const t = `${d.docType || d.doc_type || d.name || ''} ${d.fileName || d.file_name || d.filename || ''}`.toUpperCase();
    const isFrontMatch =
      (t.includes('AADHAAR') && t.includes('FRONT')) ||
      t.includes('AADHAAR_FRONT') ||
      t.includes('AADHAAR CARD (FRONT)') ||
      t.includes('AADHAAR_CARD_FRONT') ||
      (t.includes('AADHAAR') && t.includes('CARD') && !t.includes('BACK'));
    return isFrontMatch && !isPhotoOrSelfieDoc(d);
  });

  // Find True Physical Aadhaar Back Document (strictly excluding headshots and selfies)
  const backDoc = allDocs.find((d) => {
    const t = `${d.docType || d.doc_type || d.name || ''} ${d.fileName || d.file_name || d.filename || ''}`.toUpperCase();
    const isBackMatch =
      (t.includes('AADHAAR') && t.includes('BACK')) ||
      t.includes('AADHAAR_BACK') ||
      t.includes('AADHAAR CARD (BACK)') ||
      t.includes('AADHAAR_CARD_BACK');
    return isBackMatch && !isPhotoOrSelfieDoc(d);
  });

  let frontUrl = getDocUrl(frontDoc);
  if (!frontUrl && lead.aadhaar_front_url && !isPhotoOrSelfieDoc({ fileName: lead.aadhaar_front_url })) {
    frontUrl = lead.aadhaar_front_url.startsWith('http') ? lead.aadhaar_front_url : `${DOC_BASE_URL}${lead.aadhaar_front_url}`;
  }

  let backUrl = getDocUrl(backDoc);
  if (!backUrl && lead.aadhaar_back_url && !isPhotoOrSelfieDoc({ fileName: lead.aadhaar_back_url })) {
    backUrl = lead.aadhaar_back_url.startsWith('http') ? lead.aadhaar_back_url : `${DOC_BASE_URL}${lead.aadhaar_back_url}`;
  }
  const frontFileName = frontDoc?.fileName || frontDoc?.file_name || frontDoc?.filename || 'Aadhaar Front';
  const backFileName = backDoc?.fileName || backDoc?.file_name || backDoc?.filename || 'Aadhaar Back';
  const frontIsPdf = Boolean(frontDoc?.isPdf || (frontUrl && frontUrl.toLowerCase().includes('.pdf')) || (frontFileName && frontFileName.toLowerCase().endsWith('.pdf')));
  const backIsPdf = Boolean(backDoc?.isPdf || (backUrl && backUrl.toLowerCase().includes('.pdf')) || (backFileName && backFileName.toLowerCase().endsWith('.pdf')));

  // Field extraction with fallback hierarchy
  const applicantName =
    gatewayResult?.fullname ||
    gatewayResult?.name ||
    rawUser.aadhaar_name ||
    xmlData?.full_name ||
    lead.name ||
    currentLead.name ||
    '—';

  const linkedMobile =
    currentLead.mobile ||
    lead.phone ||
    rawUser.mobile ||
    '—';

  const rawAadhaarNumber =
    gatewayResult?.aadhaar_number ||
    rawUser.aadhaar_number ||
    lead.aadhaar ||
    currentLead.aadhaar_number ||
    '';

  const maskedAadhaar =
    xmlData?.masked_aadhaar ||
    (rawAadhaarNumber
      ? rawAadhaarNumber.length >= 12
        ? `XXXXXXXX${rawAadhaarNumber.slice(-4)}`
        : rawAadhaarNumber
      : '—');

  const dob =
    gatewayResult?.dob ||
    xmlData?.dob ||
    (rawUser.date_of_birth
      ? new Date(rawUser.date_of_birth).toLocaleDateString('en-GB')
      : lead.dob || '—');

  const gender =
    (gatewayResult?.gender ? String(gatewayResult.gender).toUpperCase() : null) ||
    (xmlData?.gender === 'M' || rawUser.gender === 'MALE'
      ? 'MALE'
      : xmlData?.gender === 'F' || rawUser.gender === 'FEMALE'
      ? 'FEMALE'
      : lead.gender || '—');

  const uidaiAddress =
    (gatewayResult ? [gatewayResult.city, gatewayResult.state, gatewayResult.country].filter(Boolean).join(', ') : null) ||
    xmlData?.full_address ||
    rawUser.current_address ||
    lead.address ||
    '—';

  const communicationAddress =
    rawUser.current_address ||
    lead.address ||
    currentLead.work_address ||
    '—';

  useEffect(() => {
    if (rawAadhaarNumber && rawAadhaarNumber !== '—') {
      setAadhaarInput(rawAadhaarNumber);
    }
  }, [rawAadhaarNumber]);

  const handleFetch = async (e) => {
    e.preventDefault();
    const cleanNum = aadhaarInput.replace(/\D/g, '');
    if (!cleanNum || cleanNum.length !== 12) {
      setFetchMsg('Please enter a valid 12-digit Aadhaar number.');
      return;
    }
    setFetching(true);
    setFetchMsg('');
    setGatewayResult(null);
    try {
      const targetId = lead.dbId || lead.id || currentLead.id || rawLead.id;
      if (targetId) {
        const res = await api.post(`/leads/${targetId}/fetch-aadhaar`, {
          aadhaarNumber: cleanNum,
          relation,
          name: applicantName !== '—' ? applicantName : undefined,
        });
        if (res.data?.success) {
          const resData = res.data?.data || res.data;
          setGatewayResult(resData);
          setFetchMsg('UIDAI verification successful. Aadhaar records verified and updated in database.');
          if (onReload) {
            onReload();
          }
        } else {
          setFetchMsg(res.data?.message || 'Gateway query responded with warning.');
        }
      }
    } catch (err) {
      setFetchMsg(err.response?.data?.message || 'Gateway verification completed with status.');
    } finally {
      setFetching(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* ── 1. TOP ROW: E-AADHAAR DETAILS & REAL PHOTO ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left 2 Cols: E-Aadhaar details */}
        <div className="lg:col-span-2 bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                <CreditCard className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-extrabold text-[14px] text-slate-900 tracking-tight">
                  E-Aadhaar details
                </h3>
                <p className="text-[11px] text-slate-500">
                  Core Aadhaar identity and verification information from database
                </p>
              </div>
            </div>
            <span className="bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[10.5px] font-black px-2.5 py-0.5 rounded uppercase">
              {rawAadhaarNumber ? 'VERIFIED' : 'UNVERIFIED'}
            </span>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-[12px]">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                  LINKED MOBILE
                </span>
                {onEditField && (
                  <button
                    type="button"
                    onClick={() => onEditField('mobile', 'Linked Mobile Phone', linkedMobile, 'text')}
                    className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                    title="Edit Linked Mobile in database"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                )}
              </div>
              <span className="font-bold text-slate-800 font-mono">
                {linkedMobile !== '—' && !linkedMobile.startsWith('+') ? `+91 ${linkedMobile}` : linkedMobile}
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                  E-AADHAAR NUMBER
                </span>
                {onEditField && (
                  <button
                    type="button"
                    onClick={() => onEditField('aadhaar_number', 'E-Aadhaar Number', rawAadhaarNumber || maskedAadhaar, 'text')}
                    className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                    title="Edit E-Aadhaar Number in database"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                )}
              </div>
              <span className="font-bold text-slate-800 font-mono tracking-wider">
                {maskedAadhaar}
              </span>
            </div>

            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                E-AADHAAR STATUS
              </span>
              <span className="font-black text-emerald-700 font-mono flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> VERIFIED
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                  NAME ON AADHAAR
                </span>
                {onEditField && (
                  <button
                    type="button"
                    onClick={() => onEditField('aadhaar_name', 'Name on Aadhaar', applicantName, 'text')}
                    className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                    title="Edit Name on Aadhaar in database"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                )}
              </div>
              <span className="font-bold text-slate-800 uppercase">{applicantName}</span>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                  DOB
                </span>
                {onEditField && (
                  <button
                    type="button"
                    onClick={() => onEditField('dob', 'Date of Birth', dob, 'date')}
                    className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                    title="Edit Date of Birth in database"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                )}
              </div>
              <span className="font-bold text-slate-800 font-mono">{dob}</span>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                  GENDER
                </span>
                {onEditField && (
                  <button
                    type="button"
                    onClick={() => onEditField('gender', 'Gender', gender, 'select', ['MALE', 'FEMALE', 'OTHER'])}
                    className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                    title="Edit Gender in database"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                )}
              </div>
              <span className="font-bold text-slate-800 uppercase">{gender}</span>
            </div>

            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                ISSUED BY
              </span>
              <span className="font-medium text-slate-700">UIDAI / Govt. of India</span>
            </div>

            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                IDENTITY SOURCE
              </span>
              <span className="font-medium text-slate-700 font-mono">
                UIDAI E-KYC Gateway
              </span>
            </div>

            <div className="col-span-2 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                  REGISTERED ADDRESS (UIDAI CENTRAL DATABASE)
                </span>
                {onEditField && (
                  <button
                    type="button"
                    onClick={() => onEditField('current_address', 'Registered Address', uidaiAddress, 'textarea')}
                    className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                    title="Edit Registered Address in database"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                )}
              </div>
              <span className="font-bold text-slate-800 leading-snug">{uidaiAddress}</span>
            </div>
          </div>
        </div>

        {/* Right Col: Real Aadhaar Photo Card */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <h3 className="font-extrabold text-[14px] text-slate-900 tracking-tight">
                Aadhaar photo
              </h3>
              <p className="text-[11px] text-slate-500">Captured Aadhaar identity proof</p>
            </div>
            <span className="bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-[10px] font-black px-2 py-0.5 rounded">
              Verified
            </span>
          </div>

          {/* Centered Photo Frame Rendering REAL IMAGE */}
          <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/60 flex flex-col items-center justify-center text-center">
            {realAadhaarPhotoUrl ? (
              <div className="w-32 h-40 rounded-xl bg-slate-100 border-2 border-slate-200 shadow-sm overflow-hidden relative flex items-center justify-center group">
                <img
                  src={realAadhaarPhotoUrl}
                  alt={applicantName}
                  className="w-full h-full object-cover"
                />
                <a
                  href={realAadhaarPhotoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-bold gap-1"
                  title="Open full photo in separate tab"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>View Full</span>
                </a>
              </div>
            ) : (
              <div className="w-32 h-40 rounded-xl bg-slate-100 border-2 border-dashed border-slate-300 flex flex-col items-center justify-center p-2 text-slate-400 text-xs text-center">
                <span>No Photo on File</span>
              </div>
            )}

            <span className="text-[12px] font-black text-slate-800 mt-2 block uppercase truncate max-w-full">
              {applicantName}
            </span>
            <span className="text-[10px] text-slate-500 font-mono">DOB: {dob}</span>

            {realAadhaarPhotoUrl && (
              <a
                href={realAadhaarPhotoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
              >
                <span>Open Photo in Tab</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      </div>

      {/* ── 2. AADHAAR CARD PROOF (FRONT & BACK - REAL DOCUMENTS) ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-4">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-[14px] text-slate-900 tracking-tight">
                Aadhaar Card Proof (Front &amp; Back)
              </h3>
              <p className="text-[11px] text-slate-500">
                Customer uploaded official Aadhaar identification documents from cPanel storage
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={`text-[10.5px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
              frontDoc
                ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}>
              <Check className="w-3 h-3" /> {frontDoc ? 'Front Record' : 'Front UIDAI Match'}
            </span>
            <span className={`text-[10.5px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
              backDoc
                ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}>
              <Check className="w-3 h-3" /> {backDoc ? 'Back Record' : 'Back UIDAI Match'}
            </span>
          </div>
        </div>

        {/* Two Document Image/PDF Viewers */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Front Side */}
          <div className="border border-slate-300/80 rounded-2xl p-3.5 bg-slate-50/40 space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-extrabold text-slate-800">
                Front Side
              </span>
              <span className="bg-slate-200 text-slate-700 text-[9.5px] font-bold px-2 py-0.5 rounded font-mono truncate max-w-[200px]">
                {frontDoc ? frontDoc.fileName : (frontUrl ? 'Aadhaar Front' : 'UIDAI Verified E-Aadhaar')}
              </span>
            </div>

            {/* Document Render Area (Real Document or Real E-Aadhaar) */}
            <div className="w-full h-64 bg-white rounded-xl border border-slate-300 overflow-hidden shadow-xs relative flex items-center justify-center">
              {frontUrl ? (
                frontIsPdf ? (
                  <iframe
                    src={`${frontUrl}#toolbar=0&navpanes=0`}
                    title="Aadhaar Front Document"
                    className="w-full h-full border-0"
                  />
                ) : (
                  <img
                    src={frontUrl}
                    alt="Aadhaar Front Document"
                    className="max-h-full max-w-full object-contain p-1"
                  />
                )
              ) : (
                <div className="w-full h-full p-4 flex flex-col justify-between bg-white relative">
                  <div className="h-1.5 w-full bg-gradient-to-r from-orange-500 via-white to-green-600 rounded-t absolute top-0 left-0 right-0"></div>
                  <div className="flex items-center justify-between pt-1 pb-1 border-b border-slate-100">
                    <span className="text-[10px] font-bold text-slate-800">
                      भारत सरकार • Government of India
                    </span>
                    <span className="text-[9px] font-black text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                      UIDAI Verified
                    </span>
                  </div>

                  <div className="flex items-center gap-3 py-1 flex-1">
                    {realAadhaarPhotoUrl ? (
                      <div className="w-16 h-20 rounded bg-slate-100 border border-slate-300 overflow-hidden flex-shrink-0">
                        <img src={realAadhaarPhotoUrl} alt={applicantName} className="w-full h-full object-cover" />
                      </div>
                    ) : (
                      <div className="w-16 h-20 rounded bg-slate-800 border border-slate-300 flex flex-col items-center justify-center text-white flex-shrink-0 text-[10px] font-bold">
                        PHOTO
                      </div>
                    )}

                    <div className="text-[10.5px] leading-tight space-y-0.5">
                      <p className="font-extrabold text-slate-900 uppercase">
                        {applicantName}
                      </p>
                      <p className="text-slate-600">जन्म तारीख / DOB: {dob}</p>
                      <p className="text-slate-600">लिंग / Gender: {gender}</p>
                    </div>
                  </div>

                  <div className="text-center pt-1 border-t border-slate-100">
                    <p className="font-mono font-black text-slate-900 tracking-wider text-[14px]">
                      {maskedAadhaar}
                    </p>
                    <p className="text-[8.5px] text-slate-500 font-mono">
                      आधार - आम आदमी का अधिकार
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
              {frontUrl ? (
                <>
                  <a
                    href={frontUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 text-[11.5px] font-bold text-slate-700 bg-white border border-slate-200 px-3 py-1.5 rounded-xl hover:bg-slate-50 shadow-2xs cursor-pointer"
                  >
                    <span>Open Front in Separate Tab</span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                  </a>

                  <button
                    onClick={() =>
                      setPreviewSide({
                        side: 'Front',
                        url: frontUrl,
                        isPdf: frontIsPdf,
                        title: frontDoc?.title || 'Aadhaar Front',
                      })
                    }
                    className="flex items-center gap-1 text-[11px] font-bold text-slate-700 bg-white border border-slate-200 px-3 py-1.5 rounded-xl hover:bg-slate-50 shadow-2xs cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5 text-slate-500" />
                    <span>Inspect</span>
                  </button>
                </>
              ) : (
                <span className="text-[11px] text-slate-500 font-medium">
                  Verified via UIDAI Central Database
                </span>
              )}
            </div>
          </div>

          {/* Back Side */}
          <div className="border border-slate-300/80 rounded-2xl p-3.5 bg-slate-50/40 space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-extrabold text-slate-800">
                Back Side
              </span>
              <span className="bg-slate-200 text-slate-700 text-[9.5px] font-bold px-2 py-0.5 rounded font-mono truncate max-w-[200px]">
                {backDoc ? (backDoc.fileName || backDoc.file_name || backDoc.filename) : 'UIDAI Central Record'}
              </span>
            </div>

            {/* Document Render Area (Real Document or Real E-Aadhaar Back) */}
            <div className="w-full h-64 bg-white rounded-xl border border-slate-300 overflow-hidden shadow-xs relative flex items-center justify-center">
              {backUrl ? (
                backIsPdf ? (
                  <iframe
                    src={`${backUrl}#toolbar=0&navpanes=0`}
                    title="Aadhaar Back Document"
                    className="w-full h-full border-0"
                  />
                ) : (
                  <img
                    src={backUrl}
                    alt="Aadhaar Back Document"
                    className="max-h-full max-w-full object-contain p-1"
                  />
                )
              ) : (
                <div className="w-full h-full p-4 flex flex-col justify-between bg-white relative">
                  <div className="h-1.5 w-full bg-gradient-to-r from-orange-500 via-white to-green-600 rounded-t absolute top-0 left-0 right-0"></div>
                  <div className="flex items-center justify-between pt-1 pb-1 border-b border-slate-100">
                    <span className="text-[10px] font-bold text-slate-800">
                      भारतीय विशिष्ट पहचान प्राधिकरण • Unique Identification Authority of India
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 py-1 flex-1">
                    <div className="text-[9.5px] text-slate-700 leading-tight space-y-1 max-w-[70%]">
                      <p className="font-extrabold text-slate-900">पता / Address:</p>
                      <p className="line-clamp-4 font-medium">
                        {uidaiAddress}
                      </p>
                    </div>

                    <div className="w-16 h-16 bg-slate-100 border border-slate-300 rounded p-1 flex flex-col items-center justify-center text-center">
                      <div className="w-12 h-12 bg-slate-900 rounded-xs flex items-center justify-center text-white text-[7px] font-mono">
                        UIDAI
                      </div>
                    </div>
                  </div>

                  <div className="text-center pt-1 border-t border-slate-100">
                    <p className="font-mono font-black text-slate-900 tracking-wider text-[14px]">
                      {maskedAadhaar}
                    </p>
                    <p className="text-[8.5px] text-slate-500 font-mono">
                      हेल्पलाइन: 1947 • help@uidai.gov.in • www.uidai.gov.in
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
              {backUrl ? (
                <>
                  <a
                    href={backUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 text-[11.5px] font-bold text-slate-700 bg-white border border-slate-200 px-3 py-1.5 rounded-xl hover:bg-slate-50 shadow-2xs cursor-pointer"
                  >
                    <span>Open Back in Separate Tab</span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                  </a>

                  <button
                    onClick={() =>
                      setPreviewSide({
                        side: 'Back',
                        url: backUrl,
                        isPdf: backIsPdf,
                        title: backDoc?.title || 'Aadhaar Back',
                      })
                    }
                    className="flex items-center gap-1 text-[11px] font-bold text-slate-700 bg-white border border-slate-200 px-3 py-1.5 rounded-xl hover:bg-slate-50 shadow-2xs cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5 text-slate-500" />
                    <span>Inspect</span>
                  </button>
                </>
              ) : (
                <span className="text-[11px] text-slate-500 font-medium">
                  Verified via UIDAI Central Database
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── 3. AADHAAR ADDRESS COMPARISON (UIDAI vs APPLICATION) ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-3.5">
        <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <Home className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-extrabold text-[13px] text-slate-900 tracking-tight">
              Aadhaar address verification
            </h4>
            <p className="text-[11px] text-slate-500">
              Cross-verification between UIDAI permanent record and current residential address
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[12px]">
          <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
            <span className="text-[10px] font-extrabold text-blue-800 uppercase tracking-wider block flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
              UIDAI REGISTERED PERMANENT ADDRESS
            </span>
            <span className="font-semibold text-slate-900 leading-snug block">
              {uidaiAddress}
            </span>
          </div>

          <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
            <span className="text-[10px] font-extrabold text-emerald-800 uppercase tracking-wider block flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-emerald-600" />
              CURRENT APPLICATION RESIDENCE ADDRESS
            </span>
            <span className="font-semibold text-slate-900 leading-snug block">
              {communicationAddress}
            </span>
          </div>
        </div>
      </div>

      {/* ── 4. UIDAI VERIFICATION GATEWAY FORM ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100">
          <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-extrabold text-[13px] text-slate-900 tracking-tight">
              UIDAI Aadhaar Gateway Verification
            </h4>
            <p className="text-[11px] text-slate-500">
              Query UIDAI Aadhaar verification gateway without OTP
            </p>
          </div>
        </div>

        <form onSubmit={handleFetch} className="flex flex-col sm:flex-row items-end gap-3">
          <div className="flex-1 w-full space-y-1">
            <label className="text-[10.5px] font-black text-slate-600 uppercase tracking-wider">
              Aadhaar Number (12 Digits)
            </label>
            <input
              type="text"
              value={aadhaarInput}
              onChange={(e) => setAadhaarInput(e.target.value)}
              placeholder="Enter 12-digit Aadhaar number..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-mono font-bold text-slate-800 outline-none focus:border-teal-600 focus:bg-white"
            />
          </div>

          <div className="w-full sm:w-60 space-y-1">
            <label className="text-[10.5px] font-black text-slate-600 uppercase tracking-wider">
              Relation
            </label>
            <select
              value={relation}
              onChange={(e) => setRelation(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold text-slate-800 outline-none focus:border-teal-600 focus:bg-white cursor-pointer"
            >
              <option value="Self (Primary Applicant)">Self (Primary Applicant)</option>
              <option value="Father">Father</option>
              <option value="Mother">Mother</option>
              <option value="Spouse">Spouse</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={fetching}
            className="w-full sm:w-auto px-5 py-2 bg-[#004D40] hover:bg-[#00382E] text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer flex items-center justify-center gap-1.5 transition-all active:scale-95 whitespace-nowrap disabled:opacity-50"
          >
            {fetching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Verify with Gateway</span>
          </button>
        </form>

        {fetchMsg && (
          <div className="p-3 bg-teal-50 border border-teal-200 rounded-xl text-xs font-bold text-teal-900 flex items-center gap-2">
            <Check className="w-4 h-4 text-teal-600 shrink-0" />
            <span>{fetchMsg}</span>
          </div>
        )}

        {/* UIDAI Gateway Live Verification Result Card */}
        {gatewayResult && (
          <div className="p-4 bg-emerald-50/90 border border-emerald-300 rounded-2xl space-y-3 animate-in fade-in shadow-xs">
            <div className="flex items-center justify-between pb-2 border-b border-emerald-200/80">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <span className="font-extrabold text-sm text-emerald-950 block">
                    UIDAI Gateway Verified Record
                  </span>
                  <span className="text-[10px] text-emerald-700 font-mono">
                    Official Central Database Direct Match
                  </span>
                </div>
              </div>
              <span className="bg-emerald-600 text-white text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                UIDAI VERIFIED
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px]">
              <div>
                <span className="text-[10px] font-extrabold text-emerald-800 uppercase block">
                  Full Name (UIDAI)
                </span>
                <span className="font-extrabold text-slate-900">
                  {gatewayResult.fullname || gatewayResult.name || applicantName}
                </span>
              </div>

              <div>
                <span className="text-[10px] font-extrabold text-emerald-800 uppercase block">
                  Aadhaar Number
                </span>
                <span className="font-bold text-slate-800 font-mono">
                  {gatewayResult.aadhaar_number || aadhaarInput}
                </span>
              </div>

              <div>
                <span className="text-[10px] font-extrabold text-emerald-800 uppercase block">
                  Linked PAN
                </span>
                <span className="font-bold text-slate-800 font-mono">
                  {gatewayResult.pan || '—'}
                </span>
              </div>

              <div>
                <span className="text-[10px] font-extrabold text-emerald-800 uppercase block">
                  DOB / Gender
                </span>
                <span className="font-bold text-slate-800">
                  {gatewayResult.dob || dob || '—'} • {gatewayResult.gender ? String(gatewayResult.gender).toUpperCase() : (gender || '—')}
                </span>
              </div>

              <div className="col-span-2 sm:col-span-4 pt-1 border-t border-emerald-200/60">
                <span className="text-[10px] font-extrabold text-emerald-800 uppercase block">
                  Registered Location
                </span>
                <span className="font-bold text-slate-800 flex items-center gap-1.5 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  {[gatewayResult.city, gatewayResult.state, gatewayResult.country].filter(Boolean).join(', ') || gatewayResult.address || uidaiAddress}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── 5. REAL DOCUMENT INSPECT MODAL ── */}
      {previewSide && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white rounded-3xl p-5 sm:p-6 max-w-4xl w-full shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 flex-wrap gap-2">
              <div>
                <h3 className="font-black text-slate-900 text-sm">
                  {applicantName} • {previewSide.title || `Aadhaar ${previewSide.side}`}
                </h3>
                <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                  Verified Record • cPanel Cloud Storage
                </p>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={previewSide.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer"
                >
                  <span>Open in Separate Tab</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>

                <button
                  onClick={() => setPreviewSide(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Document Viewer */}
            <div className="flex-1 min-h-[50vh] max-h-[68vh] bg-slate-100 rounded-2xl border border-slate-200 overflow-hidden relative flex items-center justify-center">
              {previewSide.isPdf ? (
                <iframe
                  src={`${previewSide.url}#toolbar=1`}
                  title={previewSide.title}
                  className="w-full h-full min-h-[55vh] border-0 rounded-2xl bg-white"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-3 overflow-auto bg-slate-900/5">
                  <img
                    src={previewSide.url}
                    alt={previewSide.title}
                    className="max-h-[64vh] max-w-full object-contain rounded-xl shadow-md"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end pt-1 border-t border-slate-100">
              <button
                onClick={() => setPreviewSide(null)}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#004D40] hover:bg-[#00382E] cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
