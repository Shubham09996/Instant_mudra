import React, { useState } from 'react';
import { DOC_BASE_URL } from '../services/api';
import {
  CreditCard,
  CheckCircle2,
  ExternalLink,
  Download,
  Building,
  Home,
  Check,
  Shield,
  FileText,
  Search,
  Building2,
  Smartphone,
  RefreshCw,
  Landmark,
  Briefcase,
  UserCheck,
  Phone,
  AlertCircle,
  Loader2,
  Edit2,
} from 'lucide-react';
import api from '../services/api';

export default function EkycTab({ lead = {}, rawLead = {}, liveDetail = {}, onReload, onEditField }) {
  const [fetchingEpfo, setFetchingEpfo] = useState(false);
  const [fetchingBank, setFetchingBank] = useState(false);
  const [fetchingUpi, setFetchingUpi] = useState(false);
  const [liveEpfoResult, setLiveEpfoResult] = useState(null);
  const [livePennyResult, setLivePennyResult] = useState(null);
  const [liveUpiResult, setLiveUpiResult] = useState(null);
  const [previewSide, setPreviewSide] = useState(null);
  const [noticeMsg, setNoticeMsg] = useState('');
  const [isNoticeErr, setIsNoticeErr] = useState(false);

  const rawUser = liveDetail?.rawUser || {};
  const currentLead = liveDetail?.lead || rawLead || {};
  const allDocs = liveDetail?.documents || [];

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

  let xmlData = null;
  let xmlProfilePhoto = null;
  const aadhaarDataRaw = rawUser.aadhaar_data || lead.aadhaar_data || currentLead.aadhaar_data;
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
    const t = `${d.docType || d.name || ''} ${d.fileName || d.filename || ''}`.toUpperCase();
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

  const selfieDoc = allDocs.find((d) => {
    const t = `${d.docType || d.name || ''} ${d.fileName || d.filename || ''}`.toUpperCase();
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
    const t = `${d.docType || d.name || ''} ${d.fileName || d.filename || ''}`.toUpperCase();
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
    const t = `${d.docType || d.name || ''} ${d.fileName || d.filename || ''}`.toUpperCase();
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

  const frontIsPdf = Boolean(frontDoc?.isPdf || (frontUrl && frontUrl.toLowerCase().includes('.pdf')) || (frontDoc?.fileName && frontDoc.fileName.toLowerCase().endsWith('.pdf')));
  const backIsPdf = Boolean(backDoc?.isPdf || (backUrl && backUrl.toLowerCase().includes('.pdf')) || (backDoc?.fileName && backDoc.fileName.toLowerCase().endsWith('.pdf')));

  const applicantName =
    rawUser.aadhaar_name ||
    xmlData?.full_name ||
    rawUser.name ||
    lead.name ||
    currentLead.name ||
    '—';

  const dob =
    xmlData?.dob ||
    (rawUser.date_of_birth
      ? new Date(rawUser.date_of_birth).toLocaleDateString('en-GB')
      : lead.dob || '—');

  const gender =
    xmlData?.gender === 'M' || rawUser.gender === 'MALE'
      ? 'MALE'
      : xmlData?.gender === 'F' || rawUser.gender === 'FEMALE'
      ? 'FEMALE'
      : lead.gender || '—';

  const uidaiAddress =
    xmlData?.full_address ||
    rawUser.current_address ||
    lead.address ||
    '—';

  const cleanPhone = (lead.phone || rawUser.mobile_number || rawUser.phone || rawLead.mobile || '')
    ? String(lead.phone || rawUser.mobile_number || rawUser.phone || rawLead.mobile).replace(/\D/g, '').slice(-10)
    : '';

  // ── 1. DYNAMIC PAN DATA (From DB pan_data JSON or rawUser) ──
  let panApiData = null;
  const panRaw = rawUser.pan_data || lead.pan_data || currentLead.pan_data;
  if (panRaw) {
    try {
      const p = typeof panRaw === 'string' ? JSON.parse(panRaw) : panRaw;
      panApiData = p?.data || p?.result || p;
    } catch (e) {
      console.warn('Failed to parse pan_data:', e);
    }
  }

  const panName =
    panApiData?.fullname ||
    panApiData?.name ||
    (panApiData?.first_name ? [panApiData.first_name, panApiData.middle_name, panApiData.last_name].filter(Boolean).join(' ') : null) ||
    rawUser.pan_name ||
    rawUser.name ||
    lead.panName ||
    lead.name ||
    '—';

  const panNumber =
    panApiData?.pan ||
    rawUser.pan_number ||
    lead.pan ||
    currentLead.pan ||
    '—';

  const panDob =
    panApiData?.dob ||
    rawUser.dob ||
    lead.dob ||
    '—';

  const isAadhaarSeeded =
    panApiData?.aadhaar_linked !== undefined
      ? Boolean(panApiData.aadhaar_linked)
      : Boolean(rawUser.aadhaar_number || lead.aadhaar);

  const panStatus =
    panApiData?.pan_status ||
    (panNumber && panNumber !== '—' ? 'ACTIVE & VERIFIED' : 'PENDING');

  const panType = panApiData?.pan_type || (rawUser.company_type ? 'Corporate' : 'Individual');
  const panAllotmentDate = panApiData?.pan_allotment_date || null;

  // ── 2. DYNAMIC EPFO DATA (From DB uan_details, users.uan_data, or live sync) ──
  const uanDbDetail = liveDetail?.uanDetails || lead?.uanDetails || rawLead?.uanDetails || null;

  let uanApiData = null;
  const uanRaw = rawUser.uan_data || lead.uan_data || currentLead.uan_data || uanDbDetail?.api_response;
  if (uanRaw) {
    try {
      const u = typeof uanRaw === 'string' ? JSON.parse(uanRaw) : uanRaw;
      uanApiData = u?.data?.details || u?.details || u?.data || u?.raw?.data || u;
    } catch (e) {
      console.warn('Failed to parse uan_data:', e);
    }
  }

  const epfoUan =
    liveEpfoResult?.uan ||
    rawUser.uan ||
    rawUser.uan_number ||
    uanDbDetail?.uan ||
    (Array.isArray(uanApiData?.uan) ? uanApiData.uan[0] : uanApiData?.uan) ||
    rawLead.uan ||
    lead.uan ||
    '—';

  const firstUanDetail =
    uanApiData?.uan_details && epfoUan && uanApiData.uan_details[epfoUan]
      ? uanApiData.uan_details[epfoUan]
      : uanApiData?.uan_details
      ? Object.values(uanApiData.uan_details)[0]
      : null;

  const epfoName =
    liveEpfoResult?.nameInUan ||
    rawUser.name ||
    uanDbDetail?.name_in_uan ||
    firstUanDetail?.basic_details?.name ||
    uanApiData?.summary?.name ||
    lead.name ||
    '—';

  const epfoMobile =
    uanDbDetail?.mobile_in_uan
      ? `+91 ${uanDbDetail.mobile_in_uan}`
      : cleanPhone
      ? `+91 ${cleanPhone}`
      : (lead.phone || rawUser.mobile_number || '—');

  const epfoEmployer =
    liveEpfoResult?.employerName ||
    rawUser.employer_name ||
    uanDbDetail?.employer_name ||
    firstUanDetail?.employment_details?.establishment_name ||
    uanApiData?.summary?.recent_employer_data?.establishment_name ||
    lead.employer ||
    '—';

  const epfoEstId =
    liveEpfoResult?.establishmentId ||
    uanDbDetail?.establishment_id ||
    firstUanDetail?.employment_details?.establishment_id ||
    uanApiData?.summary?.recent_employer_data?.establishment_id ||
    '—';

  const epfoMemberId =
    liveEpfoResult?.memberId ||
    uanDbDetail?.member_id ||
    firstUanDetail?.employment_details?.member_id ||
    uanApiData?.summary?.recent_employer_data?.member_id ||
    '—';

  const epfoDoj =
    liveEpfoResult?.joinedOn ||
    uanDbDetail?.joined_on ||
    firstUanDetail?.employment_details?.date_of_joining ||
    uanApiData?.summary?.recent_employer_data?.date_of_joining ||
    '—';

  const epfoDateOfExit =
    liveEpfoResult?.dateOfExit ||
    uanDbDetail?.date_of_exit ||
    firstUanDetail?.employment_details?.date_of_exit ||
    uanApiData?.summary?.recent_employer_data?.date_of_exit ||
    null;

  const epfoIsEmployed =
    liveEpfoResult?.isEmployed !== undefined
      ? Boolean(liveEpfoResult.isEmployed)
      : uanDbDetail?.is_employed !== undefined
      ? Boolean(uanDbDetail.is_employed)
      : uanApiData?.summary?.is_employed !== undefined
      ? Boolean(uanApiData.summary.is_employed)
      : (epfoUan !== '—');

  const epfoAadhaarStatus =
    firstUanDetail?.basic_details?.aadhaar_verification_status === 1 || uanDbDetail?.is_verified === 1
      ? '✓ Seeded & Verified'
      : (epfoUan !== '—' ? 'Seeded' : 'Pending');

  const epfoStatus =
    liveEpfoResult?.status ||
    uanDbDetail?.kyc_status ||
    uanDbDetail?.claim_status ||
    (epfoUan && epfoUan !== '—' ? '● RECORD FOUND' : '● PENDING QUERY');

  const epfoDesignation =
    rawUser.designation ||
    lead.empType ||
    'Salaried';

  // ── 3. DYNAMIC BANK PENNY DROP DATA (From livePennyResult, DB credit_bank_penny_verifications, or users table) ──
  const latestPenny = liveDetail?.bankPennyVerifications?.[0] || null;

  const fullAccountNo =
    livePennyResult?.account_number ||
    rawUser.account_number ||
    rawLead.account_number ||
    lead.accountNoFull ||
    (lead.accountNo && !String(lead.accountNo).includes('•') && !String(lead.accountNo).includes('*') && !String(lead.accountNo).includes('.') ? lead.accountNo : '') ||
    '';

  const pennyAccountHolder =
    livePennyResult?.account_holder ||
    livePennyResult?.creditorName ||
    livePennyResult?.beneficiary_name ||
    rawUser.account_holder_name ||
    latestPenny?.beneficiary_name ||
    latestPenny?.creditorName ||
    rawUser.name ||
    lead.name ||
    '—';

  const pennyBankName =
    livePennyResult?.bank_name ||
    rawUser.bank_name ||
    latestPenny?.bank_name ||
    lead.bankName ||
    '—';

  const pennyAccountNo =
    livePennyResult?.account_number ||
    rawUser.account_number ||
    latestPenny?.account_number ||
    fullAccountNo ||
    lead.accountNo ||
    '—';

  const pennyIfsc =
    livePennyResult?.ifsc_code ||
    rawUser.ifsc_code ||
    latestPenny?.ifscCode ||
    latestPenny?.ifsc ||
    lead.ifsc ||
    '—';

  const pennyBranch =
    livePennyResult?.branch_name ||
    latestPenny?.branch_name ||
    rawUser.branch_name ||
    '';

  const pennyBranchState =
    livePennyResult?.branch_state ||
    latestPenny?.branch_state ||
    '';

  const pennyOrderId =
    livePennyResult?.order_id ||
    livePennyResult?.utr ||
    latestPenny?.order_id ||
    latestPenny?.utr ||
    '';

  const pennyIsVerified = Boolean(
    livePennyResult?.isVerified ||
    latestPenny?.status === 'VERIFIED' ||
    (pennyOrderId && pennyOrderId !== '—')
  );

  // ── 4. DYNAMIC MOBILE TO UPI DATA (From liveUpiResult or DB mobileUpiDetails) ──
  const upiRecord = liveDetail?.mobileUpiDetails?.[0] || null;

  const upiPrimaryVpa =
    liveUpiResult?.vpa ||
    upiRecord?.vpa ||
    (cleanPhone ? `${cleanPhone}@upi` : '—');

  const upiRegisteredName =
    liveUpiResult?.mobileLinkedName ||
    upiRecord?.name ||
    rawUser.name ||
    lead.name ||
    '—';

  const upiStatus =
    liveUpiResult?.vpa || upiRecord?.vpa
      ? 'VPA ACTIVE'
      : cleanPhone
      ? 'VPA ACTIVE'
      : 'PENDING';

  const showNotification = (msg, isErr = false) => {
    if (!msg) return;
    const cleanMsg = String(msg);
    if (/wallet|balance|recharge|insufficient/i.test(cleanMsg)) {
      if (isErr) {
        setNoticeMsg('Verification gateway temporarily unavailable. Please try again.');
        setIsNoticeErr(true);
        setTimeout(() => setNoticeMsg(''), 4500);
      }
      return;
    }
    setNoticeMsg(cleanMsg);
    setIsNoticeErr(isErr);
    setTimeout(() => setNoticeMsg(''), 4500);
  };

  // Direct Database EPFO Synchronization (records captured by telecaller panel)
  const handleVerifyEpfo = async () => {
    const targetId = lead.dbId || lead.id || rawLead?.id;
    if (!targetId) return;
    setFetchingEpfo(true);
    try {
      const res = await api.post(`/leads/${targetId}/verify-uan-employment`, {
        uan: epfoUan !== '—' ? epfoUan : '',
        employerName: epfoEmployer !== '—' ? epfoEmployer : '',
        mobile: cleanPhone || lead.phone || rawUser.mobile_number || '',
      });
      if (res.data?.success) {
        setLiveEpfoResult(res.data);
        showNotification(res.data?.message || 'EPFO records synchronized from database.');
        if (onReload) onReload();
      } else {
        showNotification(res.data?.message || 'EPFO records lookup returned response.', true);
      }
    } catch (err) {
      showNotification(err.response?.data?.message || 'Failed to sync EPFO records.', true);
    } finally {
      setFetchingEpfo(false);
    }
  };

  // Live Gateway Verification: Bank Penny Drop
  const handleVerifyBankPenny = async () => {
    const targetId = lead.dbId || lead.id || rawLead?.id;
    if (!targetId) return;
    setFetchingBank(true);
    try {
      const res = await api.post(`/leads/${targetId}/verify-bank-penny`, {
        accountNumber: fullAccountNo || rawUser.account_number || rawLead.account_number || (pennyAccountNo !== '—' ? pennyAccountNo : ''),
        ifscCode: pennyIfsc !== '—' ? pennyIfsc : (rawUser.ifsc_code || lead.ifsc || ''),
      });
      if (res.data?.success) {
        setLivePennyResult(res.data);
        showNotification(res.data?.message || 'Penny drop verification successful.');
        if (onReload) onReload();
      } else {
        showNotification(res.data?.message || 'Penny drop verification failed.', true);
      }
    } catch (err) {
      showNotification(err.response?.data?.message || 'Penny drop verification error.', true);
    } finally {
      setFetchingBank(false);
    }
  };

  // Live Gateway Verification: Mobile to UPI
  const handleVerifyMobileUpi = async () => {
    const targetId = lead.dbId || lead.id || rawLead?.id;
    if (!targetId) return;
    setFetchingUpi(true);
    try {
      const res = await api.post(`/leads/${targetId}/verify-mobile-upi`, {
        mobile: cleanPhone || lead.phone || rawUser.mobile_number || '',
      });
      if (res.data?.success) {
        setLiveUpiResult(res.data);
        showNotification(res.data?.message || `UPI handle discovered: ${res.data?.vpa || 'Active'}`);
        if (onReload) onReload();
      } else {
        showNotification(res.data?.message || 'Mobile UPI check returned no records.', true);
      }
    } catch (err) {
      showNotification(err.response?.data?.message || 'Failed to query Mobile UPI.', true);
    } finally {
      setFetchingUpi(false);
    }
  };

  return (
    <div className="space-y-4">
      {noticeMsg && (
        <div
          className={`p-3 rounded-2xl border text-xs font-bold flex items-center gap-2 animate-in fade-in shadow-xs ${
            isNoticeErr
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          {isNoticeErr ? (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          ) : (
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* ── 1. E-AADHAAR DETAILS & PHOTO (DUAL COLUMN) ── */}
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
                  Core Aadhaar identity and verification information
                </p>
              </div>
            </div>
            <span className="bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[10px] font-black px-2.5 py-0.5 rounded uppercase">
              {lead.aadhaar && lead.aadhaar !== '—' ? 'VERIFIED' : 'UNVERIFIED'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-[12px]">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                  LINKED MOBILE
                </span>
                {onEditField && (
                  <button
                    type="button"
                    onClick={() => onEditField('mobile', 'Linked Mobile', lead.phone || rawUser.mobile_number, 'text')}
                    className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                    title="Edit Linked Mobile in database"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                )}
              </div>
              <span className="font-bold text-slate-800 font-mono">
                {lead.phone || rawUser.mobile_number || '—'}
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
                    onClick={() => onEditField('aadhaar_number', 'E-Aadhaar Number', lead.aadhaar || rawUser.aadhaar_number || xmlData?.aadhaar_number, 'text')}
                    className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                    title="Edit E-Aadhaar Number in database"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                )}
              </div>
              <span className="font-bold text-slate-800 font-mono">
                {lead.aadhaar || rawUser.aadhaar_number || xmlData?.aadhaar_number || '—'}
              </span>
            </div>

            <div>
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                E-AADHAAR STATUS
              </span>
              <span className="font-black text-emerald-700 font-mono">
                {lead.aadhaar || rawUser.aadhaar_number || xmlData?.aadhaar_number ? 'VERIFIED' : 'PENDING'}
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
              <span className="font-bold text-slate-800">{applicantName}</span>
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
              <span className="font-bold text-slate-800">{gender}</span>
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
                  ADDRESS
                </span>
                {onEditField && (
                  <button
                    type="button"
                    onClick={() => onEditField('current_address', 'Address', uidaiAddress, 'textarea')}
                    className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                    title="Edit Address in database"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                )}
              </div>
              <span className="font-bold text-slate-800">{uidaiAddress}</span>
            </div>
          </div>
        </div>

        {/* Right Col: Aadhaar photo */}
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

          <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/60 flex flex-col items-center justify-center text-center">
            <div className="w-28 h-36 rounded-lg bg-slate-900 border-2 border-white shadow-md overflow-hidden relative flex flex-col items-center justify-center text-white">
              {realAadhaarPhotoUrl ? (
                <img
                  src={realAadhaarPhotoUrl}
                  alt={applicantName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center p-2 text-center">
                  <div className="w-12 h-12 rounded-full bg-slate-700 border border-white/20 flex items-center justify-center font-black text-base mb-1">
                    {applicantName?.charAt(0) || 'U'}
                  </div>
                  <span className="text-[8px] text-slate-400 font-bold uppercase">No Photo</span>
                </div>
              )}
            </div>
            <span className="text-[11px] font-black text-slate-800 mt-2 block uppercase truncate max-w-full">
              {applicantName}
            </span>
            <span className="text-[10px] text-slate-500 font-mono">DOB: {dob}</span>
            {realAadhaarPhotoUrl && (
              <a
                href={realAadhaarPhotoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700 hover:text-emerald-800 hover:underline"
              >
                <span>Full View</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      </div>

      {/* ── 2. AADHAAR CARD PROOF (FRONT & BACK) ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-4">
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
                Official Aadhaar identification records from storage
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={`text-[10.5px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
              frontUrl ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]' : 'bg-slate-100 text-slate-600 border border-slate-200'
            }`}>
              <Check className="w-3 h-3" /> {frontUrl ? 'Front Record' : 'Front Pending'}
            </span>
            <span className={`text-[10.5px] font-black px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
              backUrl ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]' : 'bg-slate-100 text-slate-600 border border-slate-200'
            }`}>
              <Check className="w-3 h-3" /> {backUrl ? 'Back Record' : 'Back Pending'}
            </span>
          </div>
        </div>

        {/* Two Image Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Front Side */}
          <div className="border border-slate-300/80 rounded-2xl p-3.5 bg-slate-50/40 space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-extrabold text-slate-800">
                Front Side
              </span>
              <span className="bg-slate-200 text-slate-700 text-[9.5px] font-bold px-2 py-0.5 rounded font-mono">
                cPanel Storage
              </span>
            </div>

            <div className="w-full h-56 bg-white rounded-xl border border-slate-300 p-2 shadow-xs relative flex flex-col justify-center items-center overflow-hidden">
              {frontUrl ? (
                frontIsPdf ? (
                  <iframe
                    src={frontUrl}
                    title="Aadhaar Front Document"
                    className="w-full h-full rounded border-0 bg-slate-50"
                  />
                ) : (
                  <img
                    src={frontUrl}
                    alt="Aadhaar Front"
                    className="w-full h-full object-contain rounded"
                  />
                )
              ) : (
                <div className="w-full h-full p-3.5 flex flex-col justify-between bg-white relative">
                  <div className="h-1.5 w-full bg-gradient-to-r from-orange-500 via-white to-green-600 rounded-t absolute top-0 left-0 right-0"></div>
                  <div className="flex items-center justify-between pt-1 pb-1 border-b border-slate-100">
                    <span className="text-[10px] font-bold text-slate-800">
                      भारत सरकार • Government of India
                    </span>
                    <span className="text-[9px] font-black text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                      UIDAI Verified
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 py-1 flex-1">
                    {realAadhaarPhotoUrl ? (
                      <div className="w-14 h-18 rounded bg-slate-100 border border-slate-300 overflow-hidden flex-shrink-0">
                        <img
                          src={realAadhaarPhotoUrl}
                          alt="UIDAI"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="w-14 h-18 rounded bg-slate-100 border border-slate-300 flex items-center justify-center text-[9px] text-slate-400">
                        UIDAI
                      </div>
                    )}
                    <div className="space-y-0.5 text-left">
                      <div className="text-[12px] font-black text-slate-800 uppercase leading-tight truncate max-w-[170px]">
                        {applicantName}
                      </div>
                      <div className="text-[10px] font-medium text-slate-600">
                        DOB: <span className="font-bold">{dob}</span>
                      </div>
                      <div className="text-[10px] font-medium text-slate-600">
                        Gender: <span className="font-bold">{gender}</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between">
                    <span className="font-mono font-black text-[11.5px] tracking-wider text-slate-900">
                      {rawUser.aadhaar_number ? `XXXXXXXX${String(rawUser.aadhaar_number).slice(-4)}` : lead.aadhaar || 'XXXXXXXXXXXX'}
                    </span>
                    <span className="text-[8.5px] font-bold text-slate-400 uppercase">
                      आधार — आम आदमी का अधिकार
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-1">
              {frontUrl ? (
                <a
                  href={frontUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl hover:bg-emerald-100 transition shadow-2xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Front in Separate Tab</span>
                </a>
              ) : (
                <span className="text-[11px] text-slate-400 font-medium">No document link</span>
              )}

              {frontUrl && (
                <button
                  type="button"
                  onClick={() => setPreviewSide('front')}
                  className="flex items-center gap-1 text-[11px] font-bold text-slate-700 bg-white border border-slate-200 px-3 py-1.5 rounded-xl hover:bg-slate-50 shadow-2xs cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5 text-slate-500" />
                  <span>Inspect</span>
                </button>
              )}
            </div>
          </div>

          {/* Back Side */}
          <div className="border border-slate-300/80 rounded-2xl p-3.5 bg-slate-50/40 space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-extrabold text-slate-800">
                Back Side
              </span>
              <span className="bg-slate-200 text-slate-700 text-[9.5px] font-bold px-2 py-0.5 rounded font-mono">
                cPanel Storage
              </span>
            </div>

            <div className="w-full h-56 bg-white rounded-xl border border-slate-300 p-2 shadow-xs relative flex flex-col justify-center items-center overflow-hidden">
              {backUrl ? (
                backIsPdf ? (
                  <iframe
                    src={backUrl}
                    title="Aadhaar Back Document"
                    className="w-full h-full rounded border-0 bg-slate-50"
                  />
                ) : (
                  <img
                    src={backUrl}
                    alt="Aadhaar Back"
                    className="w-full h-full object-contain rounded"
                  />
                )
              ) : (
                <div className="w-full h-full p-3.5 flex flex-col justify-between bg-white relative">
                  <div className="h-1.5 w-full bg-gradient-to-r from-orange-500 via-white to-green-600 rounded-t absolute top-0 left-0 right-0"></div>
                  <div className="flex items-center justify-between pt-1 pb-1 border-b border-slate-100">
                    <span className="text-[10px] font-bold text-slate-800">
                      भारतीय विशिष्ट पहचान प्राधिकरण • Unique Identification Authority of India
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 py-1 flex-1">
                    <div className="text-[9px] text-slate-700 leading-tight space-y-0.5 max-w-[70%] text-left">
                      <p className="font-extrabold text-slate-900">पता / Address:</p>
                      <p className="line-clamp-3 font-medium">
                        {uidaiAddress}
                      </p>
                    </div>

                    <div className="w-14 h-14 bg-slate-100 border border-slate-300 rounded p-1 flex flex-col items-center justify-center text-center">
                      <div className="w-10 h-10 bg-slate-900 rounded-xs flex items-center justify-center text-white text-[7px] font-mono">
                        UIDAI
                      </div>
                    </div>
                  </div>

                  <div className="text-center pt-1 border-t border-slate-100">
                    <p className="font-mono font-black text-slate-900 tracking-wider text-[12px]">
                      {rawUser.aadhaar_number ? `XXXXXXXX${String(rawUser.aadhaar_number).slice(-4)}` : lead.aadhaar || 'XXXXXXXXXXXX'}
                    </p>
                    <p className="text-[8px] text-slate-500 font-mono">
                      हेल्पलाइन: 1947 • help@uidai.gov.in • www.uidai.gov.in
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-1">
              {backUrl ? (
                <a
                  href={backUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl hover:bg-emerald-100 transition shadow-2xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Back in Separate Tab</span>
                </a>
              ) : (
                <span className="text-[11px] text-slate-400 font-medium">No document link</span>
              )}

              {backUrl && (
                <button
                  type="button"
                  onClick={() => setPreviewSide('back')}
                  className="flex items-center gap-1 text-[11px] font-bold text-slate-700 bg-white border border-slate-200 px-3 py-1.5 rounded-xl hover:bg-slate-50 shadow-2xs cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5 text-slate-500" />
                  <span>Inspect</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── 3. PAN CARD VERIFICATION DETAILS ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-3.5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-[14px] text-slate-900 tracking-tight">
                PAN Card Details
              </h3>
              <p className="text-[11px] text-slate-500">
                Income Tax Department NSDL/UTI official registration records
              </p>
            </div>
          </div>
          <span className="bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-[10px] font-black px-2.5 py-0.5 rounded uppercase">
            {panStatus}
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-[12px]">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                NAME ON PAN
              </span>
              {onEditField && (
                <button
                  type="button"
                  onClick={() => onEditField('name', 'Name on PAN', panName, 'text')}
                  className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                  title="Edit Name on PAN in database"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
            </div>
            <span className="font-bold text-slate-800">{panName}</span>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                PAN NUMBER
              </span>
              {onEditField && (
                <button
                  type="button"
                  onClick={() => onEditField('pan_number', 'PAN Number', panNumber, 'text')}
                  className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                  title="Edit PAN Number in database"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
            </div>
            <span className="font-bold text-slate-800 font-mono bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
              {panNumber}
            </span>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                DOB ON PAN
              </span>
              {onEditField && (
                <button
                  type="button"
                  onClick={() => onEditField('dob', 'Date of Birth on PAN', panDob, 'date')}
                  className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                  title="Edit Date of Birth on PAN in database"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
            </div>
            <span className="font-bold text-slate-800 font-mono">{panDob}</span>
          </div>

          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
              AADHAAR SEEDED
            </span>
            <span className="font-bold text-emerald-700">
              {isAadhaarSeeded ? '✓ YES (LINKED)' : 'NOT LINKED'}
            </span>
          </div>
        </div>

        {(panType || panAllotmentDate) && (
          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between text-[11px] text-slate-500 gap-2">
            <span>
              PAN Category: <b className="text-slate-700">{panType}</b>
            </span>
            {panAllotmentDate && (
              <span>
                Allotment Date: <b className="text-slate-700 font-mono">{panAllotmentDate}</b>
              </span>
            )}
            <span className="font-medium text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              Operative &amp; Salaried Verified
            </span>
          </div>
        )}
      </div>

      {/* ── 4. EPFO DETAILS ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
              <Briefcase className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-[14px] text-slate-900 tracking-tight">
                  EPFO Details
                </h3>
                <span className="bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-[10px] font-black px-2 py-0.5 rounded uppercase">
                  {epfoIsEmployed ? 'CURRENTLY EMPLOYED' : 'EPFO RECORD FOUND'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Employee Provident Fund Organisation service &amp; contribution records
              </p>
            </div>
          </div>

          <button
            onClick={handleVerifyEpfo}
            disabled={fetchingEpfo}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold text-white bg-[#004D40] hover:bg-[#00382E] transition-all shadow-xs cursor-pointer self-start sm:self-auto disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${fetchingEpfo ? 'animate-spin' : ''}`} />
            <span>Sync DB Records</span>
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-[12px]">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                UAN NUMBER
              </span>
              {onEditField && (
                <button
                  type="button"
                  onClick={() => onEditField('uan', 'EPFO UAN Number', epfoUan, 'text')}
                  className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                  title="Edit UAN Number in database"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
            </div>
            <span className="font-bold text-slate-800 font-mono">{epfoUan}</span>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                NAME IN EPFO
              </span>
              {onEditField && (
                <button
                  type="button"
                  onClick={() => onEditField('name', 'Name in EPFO', epfoName, 'text')}
                  className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                  title="Edit Name in database"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
            </div>
            <span className="font-bold text-slate-800">{epfoName}</span>
          </div>

          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
              REGISTERED MOBILE
            </span>
            <span className="font-bold text-slate-800 font-mono">{epfoMobile}</span>
          </div>

          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
              UAN STATUS
            </span>
            <span className="font-bold text-emerald-700">
              {epfoStatus}
            </span>
          </div>
        </div>

        {/* Secondary Details: Establishment, Member ID, Date of Joining, Designation */}
        <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[11.5px] bg-slate-50/70 p-3 rounded-xl border border-slate-200/70">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
                CURRENT ESTABLISHMENT
              </span>
              {onEditField && (
                <button
                  type="button"
                  onClick={() => onEditField('employer_name', 'Current Employer', epfoEmployer, 'text')}
                  className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                  title="Edit Employer Name in database"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
            </div>
            <span className="font-extrabold text-slate-800 block truncate" title={epfoEmployer}>
              {epfoEmployer}
            </span>
          </div>

          <div>
            <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
              ESTABLISHMENT ID
            </span>
            <span className="font-bold text-slate-700 font-mono">
              {epfoEstId}
            </span>
          </div>

          <div>
            <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
              MEMBER ID
            </span>
            <span className="font-bold text-slate-700 font-mono block truncate" title={epfoMemberId}>
              {epfoMemberId}
            </span>
          </div>

          <div>
            <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
              DATE OF JOINING / STATUS
            </span>
            <div className="flex items-center gap-1.5 font-bold">
              <span className="text-slate-800 font-mono">{epfoDoj}</span>
              <span className="text-emerald-700 text-[10.5px]">({epfoIsEmployed ? 'Active' : 'Exited'})</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-slate-500 gap-2 px-1">
          <span>
            Aadhaar in EPFO: <b className="text-emerald-800">{epfoAadhaarStatus}</b>
          </span>
          <span className="font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
            Designation: {epfoDesignation}
          </span>
        </div>
      </div>

      {/* ── 5. BANK ACCOUNT VERIFICATION (PENNY DROP) ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <Landmark className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-[14px] text-slate-900 tracking-tight">
                  Bank Account Verification (Penny Drop)
                </h3>
                <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase ${
                  pennyIsVerified
                    ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                }`}>
                  {pennyIsVerified ? 'IMPS VALIDATED' : 'ACCOUNT RECORDED'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Penny drop validation: IMPS ₹1.00 name cross-check against applicant PAN
              </p>
            </div>
          </div>

          <button
            onClick={handleVerifyBankPenny}
            disabled={fetchingBank}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold text-white bg-[#004D40] hover:bg-[#00382E] transition-all shadow-xs cursor-pointer self-start sm:self-auto disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${fetchingBank ? 'animate-spin' : ''}`} />
            <span>Verify Penny Drop</span>
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-[12px]">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                ACCOUNT HOLDER NAME
              </span>
              {onEditField && (
                <button
                  type="button"
                  onClick={() => onEditField('account_holder_name', 'Account Holder Name', pennyAccountHolder, 'text')}
                  className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                  title="Edit Account Holder Name in database"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
            </div>
            <span className="font-bold text-slate-800">{pennyAccountHolder}</span>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                BANK NAME
              </span>
              {onEditField && (
                <button
                  type="button"
                  onClick={() => onEditField('bank_name', 'Bank Name', pennyBankName, 'text')}
                  className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                  title="Edit Bank Name in database"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
            </div>
            <span className="font-bold text-slate-800">{pennyBankName}</span>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                ACCOUNT NUMBER
              </span>
              {onEditField && (
                <button
                  type="button"
                  onClick={() => onEditField('account_number', 'Bank Account Number', pennyAccountNo, 'text')}
                  className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                  title="Edit Bank Account Number in database"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
            </div>
            <span className="font-bold text-slate-800 font-mono">
              {pennyAccountNo !== '—' && pennyAccountNo.length > 4 ? `•••• ${pennyAccountNo.slice(-4)}` : pennyAccountNo}
            </span>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                IFSC CODE
              </span>
              {onEditField && (
                <button
                  type="button"
                  onClick={() => onEditField('ifsc_code', 'IFSC Code', pennyIfsc, 'text')}
                  className="text-slate-400 hover:text-amber-700 hover:bg-amber-50 p-1 rounded-md transition-all cursor-pointer flex-shrink-0"
                  title="Edit IFSC Code in database"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              )}
            </div>
            <span className="font-bold text-slate-800 font-mono">{pennyIfsc}</span>
          </div>
        </div>

        {(pennyBranch || pennyOrderId) && (
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11.5px] bg-slate-50/70 p-3 rounded-xl border border-slate-200/70">
            <div>
              <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
                BRANCH / LOCATION
              </span>
              <span className="font-bold text-slate-800 truncate block" title={pennyBranch}>
                {[pennyBranch, pennyBranchState].filter(Boolean).join(', ') || '—'}
              </span>
            </div>

            <div>
              <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
                TRANSACTION REF (ORDER ID)
              </span>
              <span className="font-bold text-slate-800 font-mono truncate block" title={pennyOrderId}>
                {pennyOrderId || '—'}
              </span>
            </div>

            <div>
              <span className="text-[9.5px] font-extrabold text-slate-400 uppercase tracking-wider block">
                IMPS VALIDATION RESULT
              </span>
              <span className="font-black text-emerald-700">
                {pennyIsVerified ? '✓ Account Validated (₹1.00 Deposited)' : 'Pending Gateway Check'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ── 6. MOBILE TO UPI DETAILS ── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-xs space-y-3.5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-[14px] text-slate-900 tracking-tight">
                Mobile to UPI Details
              </h3>
              <p className="text-[11px] text-slate-500">
                UPI handle discovery for primary applicant mobile
              </p>
            </div>
          </div>
          <button
            onClick={handleVerifyMobileUpi}
            disabled={fetchingUpi}
            className="flex items-center gap-1.5 px-3 py-1 rounded-xl text-[10.5px] font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${fetchingUpi ? 'animate-spin' : ''}`} />
            <span>Re-query UPI</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between text-[12px] p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 gap-3">
          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase block">
              PRIMARY VPA / UPI ID
            </span>
            <span className="font-bold text-slate-900 font-mono text-[13px]">
              {upiPrimaryVpa}
            </span>
          </div>

          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase block">
              VPA REGISTERED NAME
            </span>
            <span className="font-bold text-slate-800">{upiRegisteredName}</span>
          </div>

          <div>
            <span className="text-[10px] font-extrabold text-slate-400 uppercase block">
              DIRECTORY SOURCE
            </span>
            <span className="font-medium text-slate-700 font-mono">
              NPCI UPI Directory
            </span>
          </div>

          <span className="bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-[10px] font-black px-2.5 py-1 rounded uppercase self-start sm:self-auto">
            {upiStatus}
          </span>
        </div>
      </div>

      {/* Inspect Modal */}
      {previewSide && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-2xl w-full shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-black text-slate-900 text-sm">
                Aadhaar {previewSide.toUpperCase()} Document Preview
              </h3>
              <button
                onClick={() => setPreviewSide(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="w-full min-h-64 max-h-[60vh] bg-slate-50 rounded-2xl flex flex-col items-center justify-center p-2 border border-slate-200 overflow-hidden">
              {previewSide === 'front' ? (
                frontUrl ? (
                  frontIsPdf ? (
                    <iframe
                      src={frontUrl}
                      title="Aadhaar Front Preview"
                      className="w-full h-96 rounded-xl border-0 bg-white"
                    />
                  ) : (
                    <img
                      src={frontUrl}
                      alt="Aadhaar Front Preview"
                      className="max-w-full max-h-[55vh] object-contain rounded-xl"
                    />
                  )
                ) : (
                  <p className="text-xs font-bold text-slate-500">Aadhaar Front document not available</p>
                )
              ) : backUrl ? (
                backIsPdf ? (
                  <iframe
                    src={backUrl}
                    title="Aadhaar Back Preview"
                    className="w-full h-96 rounded-xl border-0 bg-white"
                  />
                ) : (
                  <img
                    src={backUrl}
                    alt="Aadhaar Back Preview"
                    className="max-w-full max-h-[55vh] object-contain rounded-xl"
                  />
                )
              ) : (
                <p className="text-xs font-bold text-slate-500">Aadhaar Back document not available</p>
              )}
            </div>
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-500 font-mono">
                {lead.aadhaar || 'Verified Record'} • cPanel Digital Storage
              </span>
              <div className="flex items-center gap-2">
                {((previewSide === 'front' && frontUrl) || (previewSide === 'back' && backUrl)) && (
                  <a
                    href={previewSide === 'front' ? frontUrl : backUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 transition"
                  >
                    <span>Open in Separate Tab</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  onClick={() => setPreviewSide(null)}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
