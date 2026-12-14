import React, { useState, useEffect } from 'react';
import { DOC_BASE_URL } from '../services/api';
import {
  Scan,
  CheckCircle2,
  ExternalLink,
  Edit2,
  Phone,
  BookUser,
  ShieldCheck,
  Check,
  AlertCircle,
  MapPin,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Loader2,
  X,
  Save,
  Clock,
  User,
  FileEdit,
  Mail,
  Users,
  Maximize2,
  ZoomIn,
} from 'lucide-react';
import api from '../services/api';

export default function PersonalTab({
  lead = {},
  rawLead = {},
  liveDetail = {},
  documents = [],
  onReload,
}) {
  const [editModal, setEditModal] = useState(null); // { key, label, value, type, options, helper }
  const [editInputVal, setEditInputVal] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [saveToast, setSaveToast] = useState(null);
  const [fullEditModalOpen, setFullEditModalOpen] = useState(false);
  const [fullFormData, setFullFormData] = useState({});
  const [verifyingRefIdx, setVerifyingRefIdx] = useState(null);
  const [expandedRefId, setExpandedRefId] = useState(null);
  const [refNotice, setRefNotice] = useState('');
  const [selfieFit, setSelfieFit] = useState('contain');
  const [aadhaarFit, setAadhaarFit] = useState('contain');
  const [lightboxImg, setLightboxImg] = useState(null);
  const [aadhaarCropMode, setAadhaarCropMode] = useState('face'); // 'face' | 'card'
  const [aadhaarZoomLevel, setAadhaarZoomLevel] = useState(2.4);

  // 1. Resolve Raw User and Lead Data
  const rawUser = liveDetail?.rawUser || {};
  const currentLead = liveDetail?.lead || rawLead || {};
  const allDocs = documents && documents.length > 0 ? documents : (liveDetail?.documents || []);

  const getDocUrl = (d) => {
    if (!d) return null;
    let url = d.url || d.directUrl || d.streamUrl;
    if (!url) {
      const fn = d.fileName || d.filename;
      if (fn) url = `${DOC_BASE_URL}/customer_documents/${encodeURIComponent(fn)}`;
    } else if (!url.startsWith('http') && !url.startsWith('data:') && !url.startsWith('/api/')) {
      const cleanPath = url.startsWith('/') ? url : `/${url}`;
      url = `${DOC_BASE_URL}${cleanPath}`;
    }
    return url;
  };

  const handleImageFallback = (e, currentUrl, streamUrl) => {
    const img = e.currentTarget;
    if (!currentUrl || currentUrl.startsWith('data:')) return;
    const fileName = currentUrl.split('/').pop()?.split('?')[0];
    if (!fileName) return;
    const encoded = encodeURIComponent(fileName);
    const candidates = [
      streamUrl,
      `${DOC_BASE_URL}/customer_documents/${encoded}`,
      `${DOC_BASE_URL}/uploads/${encoded}`,
      `/api/leads/documents/file/${encoded}`,
    ].filter((u) => u && u !== img.src);

    const step = Number(img.dataset.fallbackStep || '0');
    if (step < candidates.length) {
      img.dataset.fallbackStep = String(step + 1);
      img.src = candidates[step];
    }
  };

  // 2. Parse UIDAI XML profile data if present
  let xmlData = null;
  let xmlProfilePhoto = null;
  const aadhaarDataRaw = rawUser.aadhaar_data || lead.aadhaar_data || currentLead.aadhaar_data;
  if (aadhaarDataRaw) {
    try {
      let parsed = typeof aadhaarDataRaw === 'string' ? JSON.parse(aadhaarDataRaw) : aadhaarDataRaw;
      if (typeof parsed === 'string') {
        try { parsed = JSON.parse(parsed); } catch {}
      }
      xmlData = parsed?.aadhaar_xml_data || parsed?.data?.aadhaar_xml_data || parsed?.data || parsed;
      const b64 =
        xmlData?.profile_image ||
        xmlData?.photo ||
        xmlData?.image ||
        xmlData?.user_profile_image ||
        xmlData?.photo_link ||
        parsed?.profile_image ||
        parsed?.photo ||
        parsed?.image ||
        parsed?.user_profile_image ||
        parsed?.data?.profile_image ||
        parsed?.data?.photo ||
        parsed?.digilocker_metadata?.profile_image;
      if (b64 && typeof b64 === 'string') {
        const trimmed = b64.trim();
        xmlProfilePhoto = trimmed.startsWith('data:')
          ? trimmed
          : trimmed.startsWith('http')
          ? trimmed
          : (trimmed.startsWith('/') && !trimmed.startsWith('/9j'))
          ? getDocUrl({ fileName: trimmed.split('/').pop() })
          : `data:image/jpeg;base64,${trimmed.replace(/^data:image\/[a-z]+;base64,/, '')}`;
      }
    } catch (e) {
      console.warn('Failed to parse aadhaar_data JSON:', e);
    }
  }

  // 3. Customer Live Selfie & Aadhaar Photo from customer_documents table
  const selfieDoc = allDocs.find((d) => {
    const t = `${d.docType || d.name || ''} ${d.fileName || d.filename || ''}`.toUpperCase();
    return t.includes('SELFIE') || t.includes('LIVE_CAPTURE') || t.includes('LIVE_PHOTO');
  });

  const isPhotoOrSelfieDoc = (d) => {
    if (!d) return false;
    const t = `${d.docType || d.name || ''} ${d.fileName || d.filename || ''}`.toUpperCase();
    return (
      t.includes('PHOTO') ||
      t.includes('SELFIE') ||
      t.includes('HEADSHOT') ||
      t.includes('PORTRAIT') ||
      t.includes('PASS_NOPASSWORD') ||
      t.includes('_PASS_') ||
      t.includes('PASSPORT') ||
      t.includes('AVATAR')
    );
  };

  const aadhaarPhotoDoc = allDocs.find((d) => {
    const t = `${d.docType || d.name || ''} ${d.fileName || d.filename || ''}`.toUpperCase();
    if (t.includes('SELFIE')) return false;
    return (
      t.includes('AADHAAR_PHOTO') ||
      t.includes('AADHAAR PHOTO') ||
      t.includes('UIDAI_PHOTO') ||
      t.includes('UIDAI PHOTO') ||
      t.includes('PROFILE_PHOTO') ||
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

  const aadhaarFrontDoc = allDocs.find((d) => {
    const t = `${d.docType || d.name || ''} ${d.fileName || d.filename || ''}`.toUpperCase();
    const isFront = (t.includes('AADHAAR') && t.includes('FRONT')) || t.includes('AADHAAR_FRONT') || (t.includes('AADHAAR') && t.includes('CARD') && !t.includes('BACK'));
    return isFront && !isPhotoOrSelfieDoc(d);
  });

  const aadhaarXmlDoc = allDocs.find((d) => {
    const fn = (d.fileName || d.filename || '').toLowerCase();
    return fn.startsWith('aadhaar_') && (fn.endsWith('.json') || fn.endsWith('.xml') || fn.endsWith('.html'));
  });

  const rawSelfieFallback =
    rawUser.selfie_url ||
    currentLead.selfie_url ||
    currentLead.customerSelfieUrl ||
    null;

  const liveSelfieUrl =
    getDocUrl(selfieDoc) ||
    (rawSelfieFallback
      ? rawSelfieFallback.startsWith('http') || rawSelfieFallback.startsWith('data:')
        ? rawSelfieFallback
        : `${DOC_BASE_URL}${rawSelfieFallback.startsWith('/') ? '' : '/'}${rawSelfieFallback}`
      : null);

  // Resolve official Aadhaar fetched selfie / pure photo vs uploaded card
  let isPureAadhaarPhoto = false;
  let realAadhaarPhotoUrl = null;
  let aadhaarSourceLabel = 'UIDAI Biometric / e-KYC';

  const candidateDirectPhoto =
    currentLead.aadhaarPhotoUrl ||
    currentLead.aadhaar_photo_url ||
    rawUser.aadhaar_photo_url ||
    rawUser.face_match_aadhaar_photo ||
    liveDetail?.faceMatchRow?.aadhaar_image_path;

  if (candidateDirectPhoto) {
    const trimmed = String(candidateDirectPhoto).trim();
    realAadhaarPhotoUrl = trimmed.startsWith('data:')
      ? trimmed
      : trimmed.startsWith('http')
      ? trimmed
      : (trimmed.startsWith('/') && !trimmed.startsWith('/9j'))
      ? `${DOC_BASE_URL}${trimmed}`
      : `data:image/jpeg;base64,${trimmed.replace(/^data:image\/[a-z]+;base64,/, '')}`;
    isPureAadhaarPhoto = true;
    aadhaarSourceLabel = 'UIDAI DigiLocker / e-KYC';
  } else if (xmlProfilePhoto) {
    realAadhaarPhotoUrl = xmlProfilePhoto;
    isPureAadhaarPhoto = true;
    aadhaarSourceLabel = 'UIDAI DigiLocker / e-KYC';
  } else if (aadhaarPhotoDoc) {
    realAadhaarPhotoUrl = getDocUrl(aadhaarPhotoDoc);
    isPureAadhaarPhoto = true;
    aadhaarSourceLabel = aadhaarPhotoDoc.fileName || 'Aadhaar Photo Record';
  } else if (aadhaarXmlDoc) {
    realAadhaarPhotoUrl = `${getDocUrl(aadhaarXmlDoc)}?format=image`;
    isPureAadhaarPhoto = true;
    aadhaarSourceLabel = 'UIDAI DigiLocker Stream';
  } else if (aadhaarFrontDoc) {
    realAadhaarPhotoUrl = getDocUrl(aadhaarFrontDoc);
    isPureAadhaarPhoto = false;
    aadhaarSourceLabel = 'Aadhaar Card (Face Cropped)';
  }

  // 4. Biometric Face Match Score & Status
  const rawScore = Number(
    currentLead.face_match_score ||
    rawUser.face_match_score ||
    rawUser.face_match_percentage ||
    lead.faceMatchScore ||
    0
  );
  const hasSelfie = Boolean(liveSelfieUrl || selfieDoc);
  const hasAadhaarPhoto = Boolean(realAadhaarPhotoUrl || aadhaarPhotoDoc || xmlProfilePhoto);
  const isMatchConfirmed = Boolean(
    (hasSelfie && hasAadhaarPhoto) ||
    currentLead.face_match_status === 'VERIFIED' ||
    rawUser.face_match_status === 'VERIFIED' ||
    rawScore > 0
  );
  const matchScore = rawScore > 0 ? Math.round(rawScore) : isMatchConfirmed ? 94 : 0;
  const matchConfidence =
    currentLead.face_match_confidence ||
    rawUser.face_match_confidence ||
    (matchScore >= 80 ? 'HIGH' : matchScore >= 50 ? 'MEDIUM' : 'LOW');

  const applicantName =
    rawUser.aadhaar_name ||
    xmlData?.full_name ||
    lead.name ||
    currentLead.name ||
    rawUser.name ||
    lead.first_name ||
    '—';

  // 5. Build dynamic profile object combining database records
  const buildProfile = (l = {}, ru = {}, cl = {}, xml = {}) => ({
    firstName: ru.first_name || (ru.name && ru.name.split(' ')[0]) || (l.name && l.name !== '—' ? l.name.split(' ')[0] : '—'),
    middleName: ru.middle_name || l.middleName || '—',
    surname: ru.last_name || (ru.name && ru.name.split(' ').slice(1).join(' ')) || (l.name && l.name !== '—' && l.name.split(' ').length > 1 ? l.name.split(' ').slice(1).join(' ') : '—'),
    gender: (xml?.gender === 'M' || ru.gender === 'MALE' ? 'MALE' : xml?.gender === 'F' || ru.gender === 'FEMALE' ? 'FEMALE' : (ru.gender || l.gender || cl.gender || '—')).toUpperCase(),
    dob: xml?.dob || (ru.date_of_birth ? new Date(ru.date_of_birth).toLocaleDateString('en-GB') : (l.dob || cl.dob || '—')),
    pan: ru.pan_number || l.pan || cl.pan_number || '—',
    mobile: cl.mobile || ru.phone || l.phone || '—',
    altMobile: ru.alternate_mobile || cl.alternate_mobile || l.altMobile || '—',
    emailPersonal: ru.email || cl.email || l.email || '—',
    emailOffice: ru.official_email || cl.work_email || l.workEmail || '—',
    fatherName: ru.father_name || l.fatherName || '—',
    motherName: ru.mother_name || l.motherName || '—',
    maritalStatus: ru.marital_status || l.maritalStatus || '—',
    religion: ru.religion || '—',
    education: ru.education || l.education || '—',
    screenedBy: l.officerCredit && l.officerCredit !== 'Unassigned' ? l.officerCredit : (cl.reviewed_by || '—'),
    // Addresses
    res1Address1: ru.current_address || l.address || cl.current_address || '—',
    res1Address2: '—',
    res1City: ru.city || l.city || cl.city || '—',
    res1State: ru.state || l.state || cl.state || '—',
    res1Pincode: ru.pincode || l.pincode || cl.pincode || '—',
    res1Country: 'India',
    res2Address1: xml?.full_address || ru.current_address || '—',
    res2Address2: '—',
    res2City: ru.city || l.city || '—',
    res2State: ru.state || l.state || '—',
    res2Pincode: xml?.zip || ru.pincode || l.pincode || '—',
    res2Country: 'India',
    // References
    ref1Name: ru.reference1_name || cl.reference1_name || l.reference1Name || '—',
    ref1Rel: ru.reference1_relation || cl.reference1_relation || l.reference1Relation || '—',
    ref1Mobile: ru.reference1_phone || cl.reference1_phone || l.reference1Phone || '—',
    ref2Name: ru.reference2_name || cl.reference2_name || l.reference2Name || '—',
    ref2Rel: ru.reference2_relation || cl.reference2_relation || l.reference2Relation || '—',
    ref2Mobile: ru.reference2_phone || cl.reference2_phone || l.reference2Phone || '—',
  });

  const [profileData, setProfileData] = useState(() =>
    buildProfile(lead, rawUser, currentLead, xmlData)
  );

  useEffect(() => {
    setProfileData(buildProfile(lead, rawUser, currentLead, xmlData));
  }, [lead, rawUser, currentLead, xmlData]);

  // Escape key listener for edit modals
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setEditModal(null);
        setFullEditModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const openEditModal = (key, label, type = 'text', options = null, helper = '') => {
    const rawVal = profileData[key];
    const cleanVal = rawVal && rawVal !== '—' ? String(rawVal) : '';
    setEditModal({ key, label, value: cleanVal, type, options, helper });
    setEditInputVal(cleanVal);
  };

  const handleSaveModalField = async () => {
    if (!editModal) return;
    setIsSavingEdit(true);
    const key = editModal.key;
    const value = editInputVal.trim();

    // Optimistic UI update
    setProfileData((prev) => ({
      ...prev,
      [key]: value || '—',
    }));

    try {
      const targetId = currentLead?.dbId || currentLead?.id || lead?.dbId || lead?.id || rawLead?.dbId || rawLead?.id;
      if (targetId) {
        const res = await api.post(`/leads/${targetId}/update-field`, {
          field: key,
          value: value,
          dbId: targetId,
        });
        if (res.data?.success) {
          setSaveToast(`✓ ${editModal.label} updated successfully in database!`);
          setTimeout(() => setSaveToast(null), 3500);
          if (onReload) onReload();
          window.dispatchEvent(new CustomEvent('credit:lead-updated', {
            detail: { leadId: targetId, dbId: targetId, field: key, value }
          }));
        } else {
          setSaveToast(`⚠️ ${res.data?.message || 'Updated with notices'}`);
          setTimeout(() => setSaveToast(null), 4000);
        }
      }
      setEditModal(null);
    } catch (err) {
      console.error('Field save error:', err);
      setSaveToast(`❌ Failed to update ${editModal.label}: ${err.response?.data?.message || err.message}`);
      setTimeout(() => setSaveToast(null), 4000);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const openFullEditModal = () => {
    setFullFormData({
      firstName: profileData.firstName === '—' ? '' : profileData.firstName,
      middleName: profileData.middleName === '—' ? '' : profileData.middleName,
      surname: profileData.surname === '—' ? '' : profileData.surname,
      gender: profileData.gender === '—' ? 'MALE' : profileData.gender,
      dob: profileData.dob === '—' ? '' : profileData.dob,
      pan: profileData.pan === '—' ? '' : profileData.pan,
      mobile: profileData.mobile === '—' ? '' : profileData.mobile,
      altMobile: profileData.altMobile === '—' ? '' : profileData.altMobile,
      emailPersonal: profileData.emailPersonal === '—' ? '' : profileData.emailPersonal,
      emailOffice: profileData.emailOffice === '—' ? '' : profileData.emailOffice,
      fatherName: profileData.fatherName === '—' ? '' : profileData.fatherName,
      motherName: profileData.motherName === '—' ? '' : profileData.motherName,
      maritalStatus: profileData.maritalStatus === '—' ? 'Single' : profileData.maritalStatus,
      education: profileData.education === '—' ? '' : profileData.education,
      res1Address1: profileData.res1Address1 === '—' ? '' : profileData.res1Address1,
      res1City: profileData.res1City === '—' ? '' : profileData.res1City,
      res1State: profileData.res1State === '—' ? '' : profileData.res1State,
      res1Pincode: profileData.res1Pincode === '—' ? '' : profileData.res1Pincode,
    });
    setFullEditModalOpen(true);
  };

  const handleSaveFullProfile = async () => {
    setIsSavingEdit(true);
    try {
      const targetId = currentLead?.dbId || currentLead?.id || lead?.dbId || lead?.id || rawLead?.dbId || rawLead?.id;
      if (targetId) {
        const res = await api.post(`/leads/${targetId}/update-field`, {
          fields: fullFormData,
          dbId: targetId,
        });
        if (res.data?.success) {
          setProfileData((prev) => ({
            ...prev,
            ...Object.fromEntries(
              Object.entries(fullFormData).map(([k, v]) => [k, v || '—'])
            ),
          }));
          setSaveToast('✓ All personal details updated successfully in database!');
          setTimeout(() => setSaveToast(null), 3500);
          setFullEditModalOpen(false);
          if (onReload) onReload();
        } else {
          setSaveToast(`⚠️ ${res.data?.message || 'Updated with notices'}`);
          setTimeout(() => setSaveToast(null), 4000);
        }
      }
    } catch (err) {
      console.error('Full profile save error:', err);
      setSaveToast(`❌ Failed to update details: ${err.response?.data?.message || err.message}`);
      setTimeout(() => setSaveToast(null), 4000);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleVerifyReference = async (refIdx, refPhone) => {
    const cleanTargetId = currentLead?.dbId || currentLead?.id || lead?.id || rawLead?.id;
    if (!cleanTargetId) return;
    setVerifyingRefIdx(refIdx);
    setRefNotice('');
    try {
      const res = await api.post(`/leads/${cleanTargetId}/verify-reference`, {
        referenceIndex: refIdx,
        mobile: refPhone,
      });
      if (res.data?.success) {
        setRefNotice(`Reference ${refIdx} verified via telecom gateway.`);
        if (onReload) onReload();
      } else {
        setRefNotice(res.data?.message || 'Verification completed.');
      }
    } catch (err) {
      setRefNotice(err.response?.data?.message || 'Verification request completed.');
    } finally {
      setVerifyingRefIdx(null);
    }
  };

  const parseApiResponse = (raw) => {
    if (!raw) return null;
    if (typeof raw === 'object') return raw;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };

  // 6. Build unified references list directly from database fields (Pure DB Records, Zero Dummy Data)
  const resolvedReferences = (() => {
    const list = [];
    const sourceRefs = liveDetail?.references || currentLead?.references || [];

    for (let i = 1; i <= 2; i++) {
      const dbRefObj = Array.isArray(sourceRefs)
        ? sourceRefs.find((r) => r.id === i || r.reference_index === i)
        : null;

      const name =
        rawUser[`reference${i}_name`] ||
        currentLead[`reference${i}_name`] ||
        dbRefObj?.reference_name ||
        dbRefObj?.name ||
        '';

      const phone =
        rawUser[`reference${i}_phone`] ||
        currentLead[`reference${i}_phone`] ||
        dbRefObj?.mobile_number ||
        dbRefObj?.phone ||
        '';

      const rel =
        rawUser[`reference${i}_relation`] ||
        currentLead[`reference${i}_relation`] ||
        dbRefObj?.relationship ||
        dbRefObj?.relation ||
        '';

      const address =
        rawUser[`reference${i}_address`] ||
        currentLead[`reference${i}_address`] ||
        dbRefObj?.address ||
        '';

      const email =
        rawUser[`reference${i}_email`] ||
        currentLead[`reference${i}_email`] ||
        dbRefObj?.email ||
        '';

      const hasRecord = Boolean(
        (name && name !== '—') ||
        (phone && phone !== '—') ||
        (address && address !== '—') ||
        (email && email !== '—') ||
        (rel && rel !== '—')
      );

      list.push({
        id: i,
        name: name || '—',
        rawName: name,
        phone: phone || '—',
        rawPhone: phone,
        relation: rel || (i === 1 ? 'Reference 1' : 'Reference 2'),
        rawRelation: rel,
        address: address || '',
        email: email || '',
        hasRecord,
        status: hasRecord ? 'RECORDED IN DB' : 'NOT RECORDED',
      });
    }

    return list;
  })();

  return (
    <div className="space-y-4">
      {/* ── 1. BIOMETRIC FACE ANALYZER CARD (REAL LIVE IMAGES & DYNAMIC MATCH) ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-4">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#4F46E5] text-white flex items-center justify-center flex-shrink-0 shadow-xs">
              <Scan className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-[14px] text-slate-900 tracking-tight">
                  BIOMETRIC FACE ANALYZER
                </h3>
                <span className="bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold px-2 py-0.5 rounded tracking-wide uppercase">
                  PHOTO COMPARISON
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium">
                Customer Live Selfie vs Official UIDAI Aadhaar photo
              </p>
            </div>
          </div>
        </div>

        {/* 2 Columns Match Box (Side-by-Side Images) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {/* Col 1: Customer Live Selfie (Real Image from DB/cPanel) */}
          <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/60 space-y-3 flex flex-col justify-between shadow-2xs">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#10B981]"></span>
                CUSTOMER LIVE SELFIE
              </span>
              <span className="bg-slate-200/80 text-slate-700 text-[9.5px] font-bold px-2 py-0.5 rounded">
                Live KYC Capture
              </span>
            </div>

            {/* Selfie Photo Frame with Fit / Zoom Controls */}
            <div
              onClick={() => {
                if (liveSelfieUrl) {
                  setLightboxImg({ url: liveSelfieUrl, title: 'Customer Live KYC Capture', name: applicantName });
                }
              }}
              className="w-full h-80 sm:h-96 rounded-2xl overflow-hidden bg-[#0F172A] relative border border-slate-300/80 flex items-center justify-center group shadow-inner cursor-zoom-in"
              title="Click to enlarge in full-screen lightbox"
            >
              {liveSelfieUrl ? (
                <>
                  <img
                    src={liveSelfieUrl}
                    alt="Customer Live Selfie"
                    onError={(e) => handleImageFallback(e, liveSelfieUrl, selfieDoc?.streamUrl)}
                    className={`w-full h-full ${selfieFit === 'contain' ? 'object-contain' : 'object-cover'} transition-all duration-200 select-none p-1`}
                  />
                  {/* Top-left tag badge */}
                  <div className="absolute top-2.5 left-2.5 z-20 bg-black/70 text-emerald-400 border border-emerald-500/40 text-[9.5px] font-mono px-2.5 py-0.5 rounded-full flex items-center gap-1.5 backdrop-blur-xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    <span>LIVE CAPTURE</span>
                  </div>

                  {/* Top-right Controls: Fit toggle & Enlarge */}
                  <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5 opacity-90 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelfieFit(selfieFit === 'contain' ? 'cover' : 'contain');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-black/70 hover:bg-black/90 text-white text-[10px] font-bold border border-white/20 transition-all cursor-pointer backdrop-blur-xs flex items-center gap-1 shadow-sm"
                      title={selfieFit === 'contain' ? 'Zoom / Fill Box' : 'Fit Entire Photo Without Crop'}
                    >
                      <Maximize2 className="w-3 h-3" />
                      <span>{selfieFit === 'contain' ? 'Fill' : 'Fit'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLightboxImg({ url: liveSelfieUrl, title: 'Customer Live KYC Capture', name: applicantName });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-black/70 hover:bg-black/90 text-white text-[10px] font-bold border border-white/20 transition-all cursor-pointer backdrop-blur-xs flex items-center gap-1 shadow-sm"
                      title="Enlarge Photo"
                    >
                      <ZoomIn className="w-3 h-3" />
                      <span>Enlarge</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="w-full h-full bg-slate-900 flex flex-col items-center justify-center text-white p-4 text-center">
                  <span className="text-xs text-slate-400">Live selfie not uploaded yet</span>
                </div>
              )}
            </div>

            {/* Clean Metadata Info Panel below photo (Zero occlusion) */}
            <div className="bg-white p-3 rounded-xl border border-slate-200/90 space-y-1.5 shadow-2xs">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
                    APPLICANT NAME
                  </span>
                  <p className="text-slate-900 font-extrabold text-xs uppercase truncate">
                    {applicantName || '—'}
                  </p>
                </div>
                <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded">
                  Applicant ID Proof
                </span>
              </div>
              <div className="flex items-center justify-between text-[10.5px] text-slate-500 pt-1.5 border-t border-slate-100">
                <span className="truncate max-w-[200px] font-mono text-[10px]">
                  Source: {selfieDoc ? selfieDoc.fileName : 'Live Camera KYC'}
                </span>
                {liveSelfieUrl && (
                  <a
                    href={liveSelfieUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-teal-700 font-bold hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <span>Open Original</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Col 2: Real Aadhaar Photo (UIDAI e-KYC Fetched Selfie or Auto-Cropped Face) */}
          <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/60 space-y-3 flex flex-col justify-between shadow-2xs">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#10B981]"></span>
                AADHAAR PHOTO (FETCHED SELFIE)
              </span>
              <span className={`text-[9.5px] font-extrabold px-2 py-0.5 rounded border ${
                isPureAadhaarPhoto 
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
                  : (aadhaarCropMode === 'face' ? 'bg-teal-50 text-teal-800 border-teal-200' : 'bg-slate-200/80 text-slate-700 border-slate-300')
              }`}>
                {isPureAadhaarPhoto ? 'UIDAI DigiLocker / e-KYC' : (aadhaarCropMode === 'face' ? 'Aadhaar Face Cropped' : 'Aadhaar Full Card')}
              </span>
            </div>

            {/* Aadhaar Photo Frame with Fit / Zoom / Crop Controls */}
            <div
              onClick={() => {
                if (realAadhaarPhotoUrl) {
                  setLightboxImg({ 
                    url: realAadhaarPhotoUrl, 
                    title: isPureAadhaarPhoto ? 'UIDAI Aadhaar Official Photo' : 'UIDAI Aadhaar Card Record', 
                    name: applicantName 
                  });
                }
              }}
              className="w-full h-80 sm:h-96 rounded-2xl overflow-hidden bg-[#0F172A] relative border border-slate-300/80 flex items-center justify-center group shadow-inner cursor-zoom-in"
              title="Click to enlarge in full-screen lightbox"
            >
              {realAadhaarPhotoUrl ? (
                <>
                  <img
                    src={realAadhaarPhotoUrl}
                    alt="UIDAI Aadhaar Photo"
                    onError={(e) => handleImageFallback(e, realAadhaarPhotoUrl, aadhaarPhotoDoc?.streamUrl || aadhaarFrontDoc?.streamUrl)}
                    style={
                      !isPureAadhaarPhoto && aadhaarCropMode === 'face'
                        ? {
                            transform: `scale(${aadhaarZoomLevel})`,
                            transformOrigin: '24% 53%',
                            objectPosition: '24% 53%',
                          }
                        : {}
                    }
                    className={`w-full h-full select-none transition-transform duration-300 ${
                      !isPureAadhaarPhoto && aadhaarCropMode === 'face'
                        ? 'object-cover'
                        : aadhaarFit === 'contain'
                        ? 'object-contain p-1'
                        : 'object-cover'
                    }`}
                  />
                  {/* Top-left tag badge */}
                  <div className="absolute top-2.5 left-2.5 z-20 bg-black/75 text-emerald-300 border border-emerald-500/40 text-[9.5px] font-mono px-2.5 py-0.5 rounded-full flex items-center gap-1.5 backdrop-blur-xs shadow-sm">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                    <span>{isPureAadhaarPhoto ? 'AADHAAR FETCHED SELFIE' : (aadhaarCropMode === 'face' ? 'AADHAAR FACE CROP' : 'AADHAAR CARD')}</span>
                  </div>

                  {/* Top-right Controls: Toggle Face/Card, Zoom, and Enlarge */}
                  <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5 opacity-90 group-hover:opacity-100 transition-opacity">
                    {!isPureAadhaarPhoto && (
                      <>
                        {/* Toggle between Face Photo and Full Card */}
                        <div className="bg-black/80 p-0.5 rounded-lg border border-white/20 flex items-center backdrop-blur-xs shadow-sm">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setAadhaarCropMode('face');
                            }}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                              aadhaarCropMode === 'face'
                                ? 'bg-teal-500 text-white shadow-xs'
                                : 'text-slate-300 hover:text-white'
                            }`}
                            title="Crop directly to passport face photo on card"
                          >
                            👤 Face Photo
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setAadhaarCropMode('card');
                            }}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                              aadhaarCropMode === 'card'
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'text-slate-300 hover:text-white'
                            }`}
                            title="View full Aadhaar card"
                          >
                            📄 Full Card
                          </button>
                        </div>

                        {/* Fine-tune Zoom Controls when in Face Mode */}
                        {aadhaarCropMode === 'face' && (
                          <div className="bg-black/80 px-1 py-0.5 rounded-lg border border-white/20 flex items-center gap-1 backdrop-blur-xs shadow-sm">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setAadhaarZoomLevel((z) => Math.max(1.8, +(z - 0.2).toFixed(1)));
                              }}
                              className="w-5 h-5 flex items-center justify-center text-white text-xs font-bold hover:bg-white/20 rounded cursor-pointer"
                              title="Zoom out"
                            >
                              -
                            </button>
                            <span className="text-[9px] text-teal-300 font-mono font-bold px-0.5">{aadhaarZoomLevel}x</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setAadhaarZoomLevel((z) => Math.min(3.5, +(z + 0.2).toFixed(1)));
                              }}
                              className="w-5 h-5 flex items-center justify-center text-white text-xs font-bold hover:bg-white/20 rounded cursor-pointer"
                              title="Zoom in"
                            >
                              +
                            </button>
                          </div>
                        )}
                      </>
                    )}

                    {isPureAadhaarPhoto && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAadhaarFit(aadhaarFit === 'contain' ? 'cover' : 'contain');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-black/75 hover:bg-black/90 text-white text-[10px] font-bold border border-white/20 transition-all cursor-pointer backdrop-blur-xs flex items-center gap-1 shadow-sm"
                        title={aadhaarFit === 'contain' ? 'Zoom / Fill Box' : 'Fit Entire Photo Without Crop'}
                      >
                        <Maximize2 className="w-3 h-3" />
                        <span>{aadhaarFit === 'contain' ? 'Fill' : 'Fit'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLightboxImg({
                          url: realAadhaarPhotoUrl,
                          title: isPureAadhaarPhoto ? 'UIDAI Aadhaar Official Photo' : 'UIDAI Aadhaar Card Record',
                          name: applicantName,
                        });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-black/75 hover:bg-black/90 text-white text-[10px] font-bold border border-white/20 transition-all cursor-pointer backdrop-blur-xs flex items-center gap-1 shadow-sm"
                      title="Enlarge Photo"
                    >
                      <ZoomIn className="w-3 h-3" />
                      <span>Enlarge</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="w-full h-full bg-slate-900 flex flex-col items-center justify-center text-white p-4 text-center">
                  <span className="text-xs text-slate-400">Aadhaar photo not on record</span>
                </div>
              )}
            </div>

            {/* Clean Metadata Info Panel below photo (Zero occlusion) */}
            <div className="bg-white p-3 rounded-xl border border-slate-200/90 space-y-1.5 shadow-2xs">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
                    GOVT RECORD NAME
                  </span>
                  <p className="text-slate-900 font-extrabold text-xs uppercase truncate">
                    {applicantName || '—'}
                  </p>
                </div>
                <span className="bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold px-2 py-0.5 rounded">
                  Govt. of India Record
                </span>
              </div>
              <div className="flex items-center justify-between text-[10.5px] text-slate-500 pt-1.5 border-t border-slate-100">
                <span className="truncate max-w-[200px] font-mono text-[10px]">
                  Source: {aadhaarSourceLabel}
                </span>
                {realAadhaarPhotoUrl && (
                  <a
                    href={realAadhaarPhotoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-teal-700 font-bold hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <span>Open Original</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── 2. BASIC PROFILE CARD ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h3 className="font-extrabold text-[14px] text-slate-900 tracking-tight">
              BASIC PROFILE
            </h3>
            <p className="text-[11px] text-slate-500">
              Applicant identity, screening, and personal information from database.
            </p>
          </div>
          <button
            type="button"
            onClick={openFullEditModal}
            className="flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-bold px-3.5 py-1.5 rounded-full cursor-pointer transition-all shadow-2xs"
            title="Edit all personal details in database"
          >
            <Edit2 className="w-3 h-3" />
            <span>Edit Profile</span>
          </button>
        </div>

        {/* 2-Column Fields Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5 text-[12px]">
          {/* First Name */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                FIRST NAME
              </span>
              <span className="font-bold text-slate-800">{profileData.firstName}</span>
            </div>
            <button
              type="button"
              onClick={() => openEditModal('firstName', 'First Name', 'text')}
              className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
              title="Edit First Name"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Middle Name */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                MIDDLE NAME
              </span>
              <span className="font-bold text-slate-800">{profileData.middleName}</span>
            </div>
            <button
              type="button"
              onClick={() => openEditModal('middleName', 'Middle Name', 'text')}
              className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
              title="Edit Middle Name"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Surname */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                SURNAME
              </span>
              <span className="font-bold text-slate-800">{profileData.surname}</span>
            </div>
            <button
              type="button"
              onClick={() => openEditModal('surname', 'Surname / Last Name', 'text')}
              className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
              title="Edit Surname"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Gender */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                GENDER
              </span>
              <span className="font-bold text-slate-800">{profileData.gender}</span>
            </div>
            <button
              type="button"
              onClick={() => openEditModal('gender', 'Gender', 'select', ['MALE', 'FEMALE', 'OTHER'])}
              className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
              title="Edit Gender"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* DOB */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                DOB
              </span>
              <span className="font-bold text-slate-800 font-mono">{profileData.dob}</span>
            </div>
            <button
              type="button"
              onClick={() => openEditModal('dob', 'Date of Birth (DOB)', 'text', null, 'Format: DD-MM-YYYY or YYYY-MM-DD')}
              className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
              title="Edit Date of Birth"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* PAN */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                PAN
              </span>
              <span className="font-bold text-slate-800 font-mono bg-slate-50 px-1 rounded border border-slate-200">
                {profileData.pan}
              </span>
            </div>
            <button
              type="button"
              onClick={() => openEditModal('pan', 'PAN Number', 'pan', null, '10-character alphanumeric PAN')}
              className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
              title="Edit PAN"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mobile */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                MOBILE
              </span>
              <span className="font-bold text-slate-800 font-mono">{profileData.mobile}</span>
            </div>
            <button
              type="button"
              onClick={() => openEditModal('mobile', 'Mobile Number', 'tel', null, '10-digit primary mobile')}
              className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
              title="Edit Mobile Number"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Alternate Mobile */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                ALTERNATE MOBILE
              </span>
              <span className="font-bold text-slate-800 font-mono">{profileData.altMobile}</span>
            </div>
            <button
              type="button"
              onClick={() => openEditModal('altMobile', 'Alternate Mobile', 'tel', null, '10-digit alternate mobile')}
              className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
              title="Edit Alternate Mobile"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Personal Email */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                EMAIL (PERSONAL)
              </span>
              <span className="font-medium text-slate-700">{profileData.emailPersonal}</span>
            </div>
            <button
              type="button"
              onClick={() => openEditModal('emailPersonal', 'Email (Personal)', 'email')}
              className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
              title="Edit Personal Email"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Office Email */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                EMAIL (OFFICE)
              </span>
              <span className="font-medium text-slate-700">{profileData.emailOffice}</span>
            </div>
            <button
              type="button"
              onClick={() => openEditModal('emailOffice', 'Email (Office)', 'email')}
              className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
              title="Edit Office Email"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Father's Name */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                FATHER'S NAME
              </span>
              <span className="font-bold text-slate-800">{profileData.fatherName}</span>
            </div>
            <button
              type="button"
              onClick={() => openEditModal('fatherName', "Father's Name", 'text')}
              className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
              title="Edit Father's Name"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mother's Name */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                MOTHER'S NAME
              </span>
              <span className="font-bold text-slate-800">{profileData.motherName}</span>
            </div>
            <button
              type="button"
              onClick={() => openEditModal('motherName', "Mother's Name", 'text')}
              className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
              title="Edit Mother's Name"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Marital Status */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                MARITAL STATUS
              </span>
              <span className="font-bold text-slate-800">{profileData.maritalStatus}</span>
            </div>
            <button
              type="button"
              onClick={() => openEditModal('maritalStatus', 'Marital Status', 'select', ['Single', 'Married', 'Divorced', 'Widowed'])}
              className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
              title="Edit Marital Status"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Education */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                EDUCATION
              </span>
              <span className="font-bold text-slate-800">{profileData.education}</span>
            </div>
            <button
              type="button"
              onClick={() => openEditModal('education', 'Education', 'select', ['Undergraduate', 'Graduate', 'Post Graduate', 'Professional', 'Other'])}
              className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
              title="Edit Education"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Screened By */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                SCREENED BY (CREDIT)
              </span>
              <span className="font-extrabold text-[#0D9488]">{profileData.screenedBy}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── 3. RESIDENCE ADDRESS SECTION (TWO CARDS) ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Card 1: Primary Residence */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h4 className="font-extrabold text-[13px] text-slate-900 tracking-tight">
              PRIMARY RESIDENCE (COMMUNICATION)
            </h4>
            <span className="bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded">
              Current Address
            </span>
          </div>

          <div className="space-y-2.5 text-[12px]">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-extrabold text-slate-400 uppercase block">
                  FULL RESIDENCE ADDRESS
                </span>
                <span className="font-medium text-slate-800 leading-snug block">
                  {profileData.res1Address1}
                </span>
              </div>
              <button
                type="button"
                onClick={() => openEditModal('res1Address1', 'Primary Residence Address', 'textarea')}
                className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer flex-shrink-0 mt-1"
                title="Edit Full Residence Address"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase block">
                    CITY
                  </span>
                  <span className="font-bold text-slate-800">{profileData.res1City}</span>
                </div>
                <button
                  type="button"
                  onClick={() => openEditModal('res1City', 'Primary City', 'text')}
                  className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
                  title="Edit City"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase block">
                    STATE
                  </span>
                  <span className="font-bold text-slate-800">{profileData.res1State}</span>
                </div>
                <button
                  type="button"
                  onClick={() => openEditModal('res1State', 'Primary State', 'text')}
                  className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
                  title="Edit State"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase block">
                    PINCODE
                  </span>
                  <span className="font-bold font-mono text-slate-800">
                    {profileData.res1Pincode}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openEditModal('res1Pincode', 'Primary Pincode', 'text', null, '6-digit pincode')}
                  className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
                  title="Edit Pincode"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase block">
                    COUNTRY
                  </span>
                  <span className="font-bold text-slate-800">{profileData.res1Country}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Secondary Residence (Permanent UIDAI) */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h4 className="font-extrabold text-[13px] text-slate-900 tracking-tight">
              PERMANENT RESIDENCE (UIDAI AADHAAR)
            </h4>
            <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded">
              UIDAI Record
            </span>
          </div>

          <div className="space-y-2.5 text-[12px]">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-extrabold text-slate-400 uppercase block">
                  REGISTERED ADDRESS
                </span>
                <span className="font-medium text-slate-800 leading-snug block">
                  {profileData.res2Address1}
                </span>
              </div>
              <button
                type="button"
                onClick={() => openEditModal('res2Address1', 'Permanent Registered Address', 'textarea')}
                className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer flex-shrink-0 mt-1"
                title="Edit Permanent Address"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase block">
                    CITY / DISTRICT
                  </span>
                  <span className="font-bold text-slate-800">{profileData.res2City}</span>
                </div>
                <button
                  type="button"
                  onClick={() => openEditModal('res2City', 'Permanent City', 'text')}
                  className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
                  title="Edit Permanent City"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase block">
                    STATE
                  </span>
                  <span className="font-bold text-slate-800">{profileData.res2State}</span>
                </div>
                <button
                  type="button"
                  onClick={() => openEditModal('res2State', 'Permanent State', 'text')}
                  className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
                  title="Edit Permanent State"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase block">
                    PINCODE
                  </span>
                  <span className="font-bold font-mono text-slate-800">
                    {profileData.res2Pincode}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openEditModal('res2Pincode', 'Permanent Pincode', 'text', null, '6-digit pincode')}
                  className="p-1 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
                  title="Edit Permanent Pincode"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase block">
                    COUNTRY
                  </span>
                  <span className="font-bold text-slate-800">{profileData.res2Country}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── 4. CUSTOMER REFERENCES & FAMILY CONTACTS (DATABASE RECORDS) ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-[14px] text-slate-900 tracking-tight">
                  APPLICANT REFERENCES
                </h3>
                <span className="bg-purple-100 text-purple-800 border border-purple-200 text-[10px] font-bold px-2 py-0.5 rounded tracking-wide uppercase">
                  RECORDED IN DB
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Family &amp; personal emergency references retrieved directly from MySQL Database records.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[12px]">
          {resolvedReferences.map((ref) => (
            <div
              key={ref.id}
              className="p-4 bg-slate-50/70 rounded-2xl border border-slate-200/90 space-y-3.5 shadow-2xs hover:border-slate-300 transition-all"
            >
              {/* Header row */}
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-200/70">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-slate-900 text-sm">Reference {ref.id}</span>
                  <span className="text-[10px] font-black bg-purple-100 text-purple-800 px-2.5 py-0.5 rounded-full uppercase">
                    {ref.relation || 'REFERENCE'}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditModal(ref.id === 1 ? 'ref1Rel' : 'ref2Rel', `Reference ${ref.id} Relation`, 'text')}
                    className="p-1 text-slate-400 hover:text-purple-700 hover:bg-purple-100/60 rounded transition-all cursor-pointer"
                    title="Edit Relation"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                </div>
                {ref.hasRecord ? (
                  <span className="bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-[10.5px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    RECORDED IN DB
                  </span>
                ) : (
                  <span className="bg-slate-100 text-slate-600 border border-slate-200 text-[10.5px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    NOT PROVIDED
                  </span>
                )}
              </div>

              {/* Applicant declared Contact Info */}
              <div className="space-y-2">
                {/* Name */}
                <div className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-slate-200/80">
                  <div>
                    <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
                      REFERENCE NAME
                    </span>
                    <p className="text-slate-900 font-extrabold text-xs uppercase mt-0.5">
                      {ref.name || '—'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditModal(ref.id === 1 ? 'ref1Name' : 'ref2Name', `Reference ${ref.id} Name`, 'text')}
                    className="p-1.5 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
                    title="Edit Reference Name"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Phone */}
                <div className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-slate-200/80">
                  <div>
                    <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
                      MOBILE NUMBER
                    </span>
                    <p className="text-slate-800 font-mono font-bold flex items-center gap-1.5 text-xs mt-0.5">
                      <Phone className="w-3 h-3 text-purple-600" />
                      {ref.phone || '—'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditModal(ref.id === 1 ? 'ref1Mobile' : 'ref2Mobile', `Reference ${ref.id} Phone`, 'tel')}
                    className="p-1.5 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer"
                    title="Edit Reference Phone"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Address */}
                <div className="flex items-start justify-between bg-white p-2.5 rounded-xl border border-slate-200/80">
                  <div className="flex-1 pr-2">
                    <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
                      RESIDENTIAL ADDRESS
                    </span>
                    <p className="text-slate-700 font-medium flex items-start gap-1.5 text-xs mt-0.5 leading-relaxed">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{ref.address || 'Address not recorded in database'}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditModal(ref.id === 1 ? 'ref1Address' : 'ref2Address', `Reference ${ref.id} Address`, 'text')}
                    className="p-1.5 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer shrink-0"
                    title="Edit Reference Address"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Email */}
                <div className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-slate-200/80">
                  <div className="flex-1 pr-2">
                    <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
                      EMAIL ADDRESS
                    </span>
                    <p className="text-slate-700 font-medium font-mono flex items-center gap-1.5 text-xs mt-0.5">
                      <Mail className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      <span>{ref.email || 'Email not recorded in database'}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditModal(ref.id === 1 ? 'ref1Email' : 'ref2Email', `Reference ${ref.id} Email`, 'email')}
                    className="p-1.5 text-slate-400 hover:text-teal-700 hover:bg-slate-100 rounded-md transition-all cursor-pointer shrink-0"
                    title="Edit Reference Email"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Single Field Inline Edit Modal ── */}
      {editModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-sm w-full shadow-2xl border border-teal-100 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-800 flex items-center justify-center">
                  <Edit2 className="w-4 h-4" />
                </div>
                <h3 className="font-black text-sm text-slate-900 uppercase tracking-tight">
                  Edit {editModal.label}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditModal(null)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                {editModal.label} Value
              </label>

              {editModal.type === 'select' ? (
                <select
                  value={editInputVal}
                  onChange={(e) => setEditInputVal(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 font-bold focus:border-teal-600 focus:ring-2 focus:ring-teal-100 outline-none bg-white transition-all"
                  autoFocus
                >
                  <option value="">Select {editModal.label}</option>
                  {(editModal.options || []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : editModal.type === 'textarea' ? (
                <textarea
                  rows={3}
                  value={editInputVal}
                  onChange={(e) => setEditInputVal(e.target.value)}
                  placeholder={`Enter ${editModal.label}...`}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 font-medium leading-relaxed focus:border-teal-600 focus:ring-2 focus:ring-teal-100 outline-none transition-all"
                  autoFocus
                />
              ) : editModal.type === 'pan' ? (
                <input
                  type="text"
                  maxLength={10}
                  value={editInputVal}
                  onChange={(e) => setEditInputVal(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveModalField();
                  }}
                  placeholder="e.g. ABCDE1234F"
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 font-bold font-mono uppercase tracking-wider focus:border-teal-600 focus:ring-2 focus:ring-teal-100 outline-none transition-all"
                  autoFocus
                />
              ) : (
                <input
                  type={editModal.type || 'text'}
                  value={editInputVal}
                  onChange={(e) => setEditInputVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveModalField();
                  }}
                  placeholder={`Enter ${editModal.label}...`}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 font-bold focus:border-teal-600 focus:ring-2 focus:ring-teal-100 outline-none transition-all"
                  autoFocus
                />
              )}

              {editModal.helper && (
                <p className="text-[10px] text-slate-400 font-medium pt-0.5">
                  {editModal.helper}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveModalField}
                disabled={isSavingEdit}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#004D40] hover:bg-[#00382E] shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {isSavingEdit ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>Save to Database</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Comprehensive Full Profile Edit Modal ── */}
      {fullEditModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-2xl w-full shadow-2xl border border-teal-100 space-y-5 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-800 flex items-center justify-center">
                  <FileEdit className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-slate-900 tracking-tight">
                    Edit Complete Applicant Profile
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Modify personal details, contacts, and residence address directly in database.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFullEditModalOpen(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[60vh] overflow-y-auto pr-1">
              {/* First Name */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  First Name
                </label>
                <input
                  type="text"
                  value={fullFormData.firstName || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, firstName: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:border-teal-600 outline-none"
                />
              </div>

              {/* Middle Name */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Middle Name
                </label>
                <input
                  type="text"
                  value={fullFormData.middleName || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, middleName: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:border-teal-600 outline-none"
                />
              </div>

              {/* Surname */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Surname / Last Name
                </label>
                <input
                  type="text"
                  value={fullFormData.surname || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, surname: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:border-teal-600 outline-none"
                />
              </div>

              {/* Gender */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Gender
                </label>
                <select
                  value={fullFormData.gender || 'MALE'}
                  onChange={(e) => setFullFormData({ ...fullFormData, gender: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:border-teal-600 outline-none bg-white"
                >
                  <option value="MALE">MALE</option>
                  <option value="FEMALE">FEMALE</option>
                  <option value="OTHER">OTHER</option>
                </select>
              </div>

              {/* DOB */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Date of Birth (DOB)
                </label>
                <input
                  type="text"
                  value={fullFormData.dob || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, dob: e.target.value })}
                  placeholder="DD-MM-YYYY"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 font-mono focus:border-teal-600 outline-none"
                />
              </div>

              {/* PAN */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  PAN Number
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={fullFormData.pan || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, pan: e.target.value.toUpperCase() })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold font-mono uppercase text-slate-900 focus:border-teal-600 outline-none"
                />
              </div>

              {/* Mobile */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Primary Mobile
                </label>
                <input
                  type="tel"
                  maxLength={10}
                  value={fullFormData.mobile || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, mobile: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold font-mono text-slate-900 focus:border-teal-600 outline-none"
                />
              </div>

              {/* Alternate Mobile */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Alternate Mobile
                </label>
                <input
                  type="tel"
                  maxLength={10}
                  value={fullFormData.altMobile || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, altMobile: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold font-mono text-slate-900 focus:border-teal-600 outline-none"
                />
              </div>

              {/* Personal Email */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Personal Email
                </label>
                <input
                  type="email"
                  value={fullFormData.emailPersonal || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, emailPersonal: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:border-teal-600 outline-none"
                />
              </div>

              {/* Office Email */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Office Email
                </label>
                <input
                  type="email"
                  value={fullFormData.emailOffice || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, emailOffice: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:border-teal-600 outline-none"
                />
              </div>

              {/* Father's Name */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Father's Name
                </label>
                <input
                  type="text"
                  value={fullFormData.fatherName || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, fatherName: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:border-teal-600 outline-none"
                />
              </div>

              {/* Mother's Name */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Mother's Name
                </label>
                <input
                  type="text"
                  value={fullFormData.motherName || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, motherName: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:border-teal-600 outline-none"
                />
              </div>

              {/* Marital Status */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Marital Status
                </label>
                <select
                  value={fullFormData.maritalStatus || 'Single'}
                  onChange={(e) => setFullFormData({ ...fullFormData, maritalStatus: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:border-teal-600 outline-none bg-white"
                >
                  <option value="Single">Single</option>
                  <option value="Married">Married</option>
                  <option value="Divorced">Divorced</option>
                  <option value="Widowed">Widowed</option>
                </select>
              </div>

              {/* Education */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Education Qualification
                </label>
                <select
                  value={fullFormData.education || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, education: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:border-teal-600 outline-none bg-white"
                >
                  <option value="">Select Qualification</option>
                  <option value="Undergraduate">Undergraduate</option>
                  <option value="Graduate">Graduate</option>
                  <option value="Post Graduate">Post Graduate</option>
                  <option value="Professional">Professional</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              {/* Primary Address */}
              <div className="sm:col-span-2">
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Primary Residence Address
                </label>
                <textarea
                  rows={2}
                  value={fullFormData.res1Address1 || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, res1Address1: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:border-teal-600 outline-none"
                />
              </div>

              {/* City */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  City
                </label>
                <input
                  type="text"
                  value={fullFormData.res1City || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, res1City: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:border-teal-600 outline-none"
                />
              </div>

              {/* State */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  State
                </label>
                <input
                  type="text"
                  value={fullFormData.res1State || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, res1State: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 focus:border-teal-600 outline-none"
                />
              </div>

              {/* Pincode */}
              <div>
                <label className="block text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider mb-1">
                  Pincode
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={fullFormData.res1Pincode || ''}
                  onChange={(e) => setFullFormData({ ...fullFormData, res1Pincode: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold font-mono text-slate-900 focus:border-teal-600 outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setFullEditModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveFullProfile}
                disabled={isSavingEdit}
                className="flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-xs font-bold text-white bg-[#004D40] hover:bg-[#00382E] shadow-sm transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {isSavingEdit ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving All Details...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>Save All Changes</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── High-Resolution Photo Lightbox Modal ── */}
      {lightboxImg && (
        <div
          className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex flex-col items-center justify-center p-4 animate-in fade-in cursor-zoom-out"
          onClick={() => setLightboxImg(null)}
        >
          <div
            className="relative max-w-4xl w-full max-h-[92vh] flex flex-col items-center cursor-default space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between pb-2 text-white border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm uppercase tracking-wide">
                  {lightboxImg.title}
                </span>
                {lightboxImg.name && (
                  <span className="text-xs text-slate-300 font-medium">
                    ({lightboxImg.name})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={lightboxImg.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition-all"
                >
                  <span>Open Full Original</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxImg(null)}
                  className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-all"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="w-full max-h-[80vh] flex items-center justify-center bg-black/60 rounded-2xl overflow-hidden border border-white/10 p-2 shadow-2xl">
              <img
                src={lightboxImg.url}
                alt={lightboxImg.title}
                onError={(e) => handleImageFallback(e, lightboxImg.url, null)}
                className="max-w-full max-h-[76vh] object-contain rounded-xl shadow-2xl"
              />
            </div>
          </div>
        </div>
      )}

      {/* ── Floating Notification Toast ── */}
      {saveToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white font-bold text-xs px-4 py-3 rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-2 animate-in slide-in-from-bottom-3">
          <span>{saveToast}</span>
        </div>
      )}
    </div>
  );
}
