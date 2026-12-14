import React, { useState, useEffect, useRef } from 'react';
import {
  FileText,
  Video,
  Download,
  Eye,
  Send,
  Lock,
  CheckCircle,
  Clock,
  Shield,
  Upload,
  ExternalLink,
  X,
  Check,
  Building,
  User,
  Calendar,
  AlertCircle,
  ArrowRight,
  Loader2,
  Play,
  RefreshCw,
  Copy,
  Link2,
  MessageCircle
} from 'lucide-react';
import {
  sendSanctionLetter,
  sendLoanAgreement,
  sendVideoKycLink,
  fetchSanctionStatus,
  syncDigioSanctionStatus,
  fetchAgreementStatus,
  fetchVideoKycStatus,
  reviewVideoKyc,
  uploadManualVideoKycFile,
  getAuthToken,
  resolveBackendUrl,
  BACKEND_URL,
  updateLeadStatus,
  fetchLeadDocuments
} from '../services/api';
import { toast } from './Toast';
import { isLeadReadOnly } from '../utils/leadLock';
import { useLeads } from '../context/LeadsContext';
import { isSanctionHead } from '../utils/permissions';

export default function SanctionView({ leadData, onProceedToEnach, onSendToAccounts, onRefreshLead, isReadOnly: isReadOnlyProp }) {
  const { currentUser } = useLeads();
  const canSendToAccounts = true;
  // Live stage & status checks from leadData props
  const leadTableStatusRaw = String(leadData?.lead_table_status || leadData?.status || leadData?.application_status || '').toUpperCase();
  const creditStatusRaw = String(leadData?.credit_status || leadData?.credit_workflow_status || '').toUpperCase();
  const currentStageRaw = String(leadData?.current_stage || '').toUpperCase();
  const isCycleR0 = Boolean(leadData?.is_cycle_r0_view);
  const isDisbursedReadOnly = Boolean(isReadOnlyProp || isLeadReadOnly(leadData));
  const isActionLocked = Boolean(isCycleR0 || isDisbursedReadOnly);

  const rawCycleUpper = String(leadData?.reloan_cycle || leadData?.reloanCycle || '').trim().toUpperCase();
  const hasPositiveCycle = rawCycleUpper !== '' && rawCycleUpper !== '0' && rawCycleUpper !== 'R0' && rawCycleUpper !== 'FRESH' && rawCycleUpper !== 'NULL';
  const isReloanLead = Boolean(
    leadData?.is_reloan === 1 ||
    leadData?.is_reloan === true ||
    leadData?.isReloan === true ||
    Number(leadData?.current_reloan_id || 0) > 0 ||
    hasPositiveCycle ||
    /-R\d+$/i.test(String(leadData?.lead_number || '')) ||
    (leadData?.loan_purpose && String(leadData.loan_purpose).toLowerCase().includes('reloan')) ||
    (leadData?.purpose && String(leadData.purpose).toLowerCase().includes('reloan'))
  );
  const isActiveReloan = Boolean(isReloanLead && !isCycleR0);

  const isStatementAnalyzed = Boolean(
    leadData?.statement_analyzed || 
    leadData?.bsa_status === 'COMPLETED' || 
    leadData?.bank_statement_analysis?.status === 'COMPLETED' ||
    (leadData?.bank_statement_analysis && leadData?.bank_statement_analysis?.analysis_data)
  );

  const isReloanStatementPending = isReloanLead && !isCycleR0 && !isStatementAnalyzed;

  const isAlreadySentToAccounts = (
    ['SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'DISBURSED', 'CLOSED'].includes(leadTableStatusRaw) ||
    ['SENT_TO_ACCOUNTS', 'SENT_TO_ACCOUNT', 'DISBURSED', 'CLOSED'].includes(creditStatusRaw) ||
    ['ACCOUNTS', 'DISBURSAL'].includes(currentStageRaw)
  );

  // Strict database truth: ONLY mark accepted if explicitly accepted in DB (Cycle R0 is always historical accepted)
  const isSanctionAcceptedInitial = Boolean(
    isCycleR0 ||
    leadData?.sanction_accepted === true ||
    String(leadData?.sanction_status || '').toUpperCase() === 'ACCEPTED' ||
    [
      'SANCTION_ACCEPTED',
      'AGREEMENT_SENT',
      'AGREEMENT_ACCEPTED',
      'AGREEMENT_SIGNED',
      'VIDEO_KYC_SENT',
      'VIDEO_KYC_ACCEPTED',
      'VIDEO_KYC_APPROVED',
      'ENACH_PENDING',
      'ENACH_SENT',
      'ENACH_ACTIVE',
      'SENT_TO_ACCOUNTS',
      'SENT_TO_ACCOUNT',
      'DISBURSED',
      'CLOSED'
    ].includes(leadTableStatusRaw) ||
    (isAlreadySentToAccounts && leadData?.sanction_accepted !== false && !['SENT', 'DRAFT', 'PENDING', 'SANCTION_SENT'].includes(String(leadData?.sanction_status || '').toUpperCase()))
  );

  // Strict database truth: ONLY mark signed if explicitly signed in DB (Cycle R0 is always historical signed)
  const isAgreementSignedInitial = Boolean(
    isCycleR0 ||
    leadData?.is_agreement_signed === true ||
    String(leadData?.agreement_status || '').toUpperCase() === 'SIGNED' ||
    [
      'AGREEMENT_SIGNED',
      'AGREEMENT_ACCEPTED',
      'VIDEO_KYC_SENT',
      'VIDEO_KYC_ACCEPTED',
      'VIDEO_KYC_APPROVED',
      'ENACH_PENDING',
      'ENACH_SENT',
      'ENACH_ACTIVE',
      'SENT_TO_ACCOUNTS',
      'SENT_TO_ACCOUNT',
      'DISBURSED',
      'CLOSED'
    ].includes(leadTableStatusRaw) ||
    (isAlreadySentToAccounts && leadData?.is_agreement_signed !== false && !['SENT', 'DRAFT', 'PENDING', 'AWAITING SANCTION ACCEPTANCE', 'READY TO SEND', 'AGREEMENT_SENT'].includes(String(leadData?.agreement_status || '').toUpperCase()))
  );

  const isVideoKycVerifiedInitial = Boolean(
    isCycleR0 ||
    leadData?.video_kyc_status === 'VERIFIED' ||
    leadData?.video_kyc_verified === true ||
    ['VIDEO_KYC_APPROVED', 'VIDEO_KYC_VERIFIED'].includes(leadTableStatusRaw) ||
    (isAlreadySentToAccounts && leadData?.video_kyc_status === 'VERIFIED') ||
    (isReloanLead && (
      leadData?.reloan_video_kyc_status === 'VERIFIED' ||
      (leadData?.video_kyc_status === 'VERIFIED' && leadData?.video_kyc_url && String(leadData.video_kyc_url).includes('reloan'))
    ))
  );

  const [sanctionStatus, setSanctionStatus] = useState(() => {
    if (isSanctionAcceptedInitial) return 'ACCEPTED';
    const sSt = String(leadData?.sanction_status || '').toUpperCase();
    if (sSt === 'ACCEPTED') return 'ACCEPTED';
    if (sSt === 'SENT' || leadTableStatusRaw === 'SANCTION_SENT') return 'SENT';
    if (sSt && sSt !== 'ACCEPTED') return leadData.sanction_status;
    return 'DRAFT READY';
  });
  const [agreementStatus, setAgreementStatus] = useState(() => {
    if (isAgreementSignedInitial) return 'SIGNED';
    const aSt = String(leadData?.agreement_status || '').toUpperCase();
    if (aSt === 'SIGNED' || aSt === 'ACCEPTED') return 'SIGNED';
    if (aSt === 'SENT' || leadTableStatusRaw === 'AGREEMENT_SENT') return 'SENT';
    if (isSanctionAcceptedInitial) return 'READY TO SEND';
    return 'AWAITING SANCTION ACCEPTANCE';
  });
  const isKnownFreshSampleVideo = (url) => {
    if (!url) return false;
    const s = String(url);
    return s.includes('888_video_kyc') || s.includes('1795595438777') || s.includes('1795598721741');
  };

  const isDocValidForActiveCycle = (d) => {
    const typeStr = String(d.type || d.document_type || d.doc_type || '').toUpperCase();
    const nameStr = String(d.name || d.fileName || d.file_name || d.path || d.file_path || '').toLowerCase();
    const rawPath = d.path || d.filePath || d.file_path || d.url || '';
    const isMatch = typeStr.includes('VIDEO') || typeStr.includes('VKYC') || nameStr.includes('video') || nameStr.includes('vkyc') || /\.(webm|mp4|mov|mkv|avi|m4v)$/i.test(nameStr);
    if (!isMatch) return false;

    if (isCycleR0) {
      return !nameStr.includes('reloan') && (!leadData?.reloan_video_kyc_url || rawPath !== leadData.reloan_video_kyc_url);
    }

    if (isActiveReloan) {
      if (isKnownFreshSampleVideo(rawPath) || isKnownFreshSampleVideo(nameStr)) return false;
      if (leadData?.fresh_video_kyc_url && rawPath === leadData.fresh_video_kyc_url) return false;
      const metaCycle = String(d.metadata?.cycle || '').toUpperCase();
      if (metaCycle && metaCycle !== 'R0' && metaCycle !== 'FRESH') return true;
      if (nameStr.includes('reloan') || nameStr.includes('-r')) return true;
      const reloanSince = leadData?.reloan_created_at || leadData?.reloan_applied_on;
      const docCreated = d.created_at || d.uploadedAt || d.uploaded_at;
      if (reloanSince && docCreated) {
        return new Date(docCreated).getTime() >= new Date(reloanSince).getTime();
      }
      return !reloanSince;
    }

    return !nameStr.includes('reloan');
  };

  const [videoKycStatus, setVideoKycStatus] = useState(() => {
    if (isCycleR0) return 'VERIFIED';
    if (isActiveReloan) {
      return leadData?.reloan_video_kyc_status || 'NOT SENT';
    }
    if (isVideoKycVerifiedInitial || String(leadData?.video_kyc_status || '').toUpperCase() === 'VERIFIED') return 'VERIFIED';
    if (String(leadData?.video_kyc_status || '').toUpperCase() === 'SUBMITTED') return 'SUBMITTED';
    if (String(leadData?.video_kyc_status || '').toUpperCase() === 'SENT' || leadTableStatusRaw === 'VIDEO_KYC_SENT') return 'SENT';
    if (String(leadData?.video_kyc_status || '').toUpperCase() === 'REJECTED') return 'REJECTED';
    return leadData?.video_kyc_status || 'NOT SENT';
  });
  const [videoKycUrl, setVideoKycUrl] = useState(() => {
    if (isCycleR0) return leadData?.fresh_video_kyc_url || leadData?.video_kyc_url || '/customer_documents/888_video_kyc_webm_1795595438777.webm';
    if (isActiveReloan) {
      return leadData?.reloan_video_kyc_url || null;
    }
    return leadData?.video_kyc_url || null;
  });
  const [loadingVideoKyc, setLoadingVideoKyc] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showAgreementModal, setShowAgreementModal] = useState(false);
  const [showVideoKycModal, setShowVideoKycModal] = useState(false);
  const [showVideoReviewModal, setShowVideoReviewModal] = useState(false);
  const [sentAlert, setSentAlert] = useState(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingAgreementPdf, setDownloadingAgreementPdf] = useState(false);
  const [sendingAgreement, setSendingAgreement] = useState(false);
  const [sendingSanction, setSendingSanction] = useState(false);
  const [syncingDigio, setSyncingDigio] = useState(false);
  const [digioDocId, setDigioDocId] = useState(() => leadData?.digio_document_id || null);
  const [sanctionSigningUrl, setSanctionSigningUrl] = useState(() => leadData?.signing_url || leadData?.sanction_signing_url || null);
  const [videoKycInviteUrl, setVideoKycInviteUrl] = useState(() => leadData?.vkyc_url || leadData?.video_kyc_invite_url || null);
  const [copiedLinkKey, setCopiedLinkKey] = useState(null);
  const [sendingVideoKyc, setSendingVideoKyc] = useState(false);
  const [reviewingVkyc, setReviewingVkyc] = useState(false);
  const [uploadingManualVideo, setUploadingManualVideo] = useState(false);
  const [manualVideoFile, setManualVideoFile] = useState(null);
  const [forwardingToAccounts, setForwardingToAccounts] = useState(false);
  const vkycJustSentAtRef = useRef(0);

  // Sync state dynamically when leadData updates
  useEffect(() => {
    setDigioDocId(leadData?.digio_document_id || null);
    setSanctionSigningUrl(leadData?.signing_url || leadData?.sanction_signing_url || null);
    setVideoKycInviteUrl(leadData?.vkyc_url || leadData?.video_kyc_invite_url || null);
    setCopiedLinkKey(null);
    // 1. Sanction Status resolution
    if (
      isCycleR0 || 
      leadData?.sanction_accepted === true || 
      String(leadData?.sanction_status || '').toUpperCase() === 'ACCEPTED' || 
      [
        'SANCTION_ACCEPTED',
        'AGREEMENT_SENT',
        'AGREEMENT_ACCEPTED',
        'AGREEMENT_SIGNED',
        'VIDEO_KYC_SENT',
        'VIDEO_KYC_ACCEPTED',
        'VIDEO_KYC_APPROVED',
        'ENACH_PENDING',
        'ENACH_SENT',
        'ENACH_ACTIVE',
        'SENT_TO_ACCOUNTS',
        'SENT_TO_ACCOUNT',
        'DISBURSED',
        'CLOSED'
      ].includes(leadTableStatusRaw)
    ) {
      setSanctionStatus('ACCEPTED');
    } else if (String(leadData?.sanction_status || '').toUpperCase() === 'SENT' || leadTableStatusRaw === 'SANCTION_SENT') {
      setSanctionStatus('SENT');
    } else if (leadData?.sanction_status && leadData.sanction_status !== 'ACCEPTED') {
      setSanctionStatus(leadData.sanction_status);
    } else {
      setSanctionStatus('DRAFT READY');
    }

    // 2. Agreement Status resolution
    if (
      isCycleR0 || 
      leadData?.is_agreement_signed === true || 
      String(leadData?.agreement_status || '').toUpperCase() === 'SIGNED' || 
      [
        'AGREEMENT_SIGNED', 
        'AGREEMENT_ACCEPTED',
        'VIDEO_KYC_SENT',
        'VIDEO_KYC_ACCEPTED',
        'VIDEO_KYC_APPROVED',
        'ENACH_PENDING',
        'ENACH_SENT',
        'ENACH_ACTIVE',
        'SENT_TO_ACCOUNTS',
        'SENT_TO_ACCOUNT',
        'DISBURSED',
        'CLOSED'
      ].includes(leadTableStatusRaw)
    ) {
      setAgreementStatus('SIGNED');
    } else if (String(leadData?.agreement_status || '').toUpperCase() === 'SENT' || leadTableStatusRaw === 'AGREEMENT_SENT') {
      setAgreementStatus('SENT');
    } else if (leadData?.agreement_status && !['DRAFT', 'SIGNED'].includes(String(leadData.agreement_status).toUpperCase())) {
      setAgreementStatus(leadData.agreement_status);
    } else if (isSanctionAcceptedInitial || String(leadData?.sanction_status || '').toUpperCase() === 'ACCEPTED' || leadTableStatusRaw === 'SANCTION_ACCEPTED') {
      setAgreementStatus('READY TO SEND');
    } else {
      setAgreementStatus('AWAITING SANCTION ACCEPTANCE');
    }

    // 3. Video KYC Status resolution
    if (isCycleR0) {
      setVideoKycStatus('VERIFIED');
      setVideoKycUrl(leadData?.fresh_video_kyc_url || leadData?.video_kyc_url || '/customer_documents/888_video_kyc_webm_1795595438777.webm');
    } else if (isActiveReloan) {
      setVideoKycStatus(leadData?.reloan_video_kyc_status || 'NOT SENT');
      setVideoKycUrl(leadData?.reloan_video_kyc_url || null);
    } else {
      const vRaw = String(leadData?.video_kyc_status || '').toUpperCase();
      if (isVideoKycVerifiedInitial || vRaw === 'VERIFIED' || vRaw === 'APPROVED') {
        setVideoKycStatus('VERIFIED');
      } else if (vRaw === 'SUBMITTED') {
        setVideoKycStatus('SUBMITTED');
      } else if (vRaw === 'SENT' || leadTableStatusRaw === 'VIDEO_KYC_SENT') {
        setVideoKycStatus('SENT');
      } else if (vRaw === 'REJECTED') {
        setVideoKycStatus('REJECTED');
      } else {
        setVideoKycStatus('NOT SENT');
      }
      if (leadData?.video_kyc_url) {
        setVideoKycUrl(leadData.video_kyc_url);
      }
    }
  }, [leadData, isAlreadySentToAccounts, isSanctionAcceptedInitial, isAgreementSignedInitial, isVideoKycVerifiedInitial, leadTableStatusRaw, isCycleR0, isActiveReloan]);

  // Live status verification from backend endpoints on mount / lead change
  useEffect(() => {
    let isMounted = true;
    const fetchLiveStatus = async () => {
      const targetIdentifier = leadData?.lead_number || leadData?.leadId || leadData?.id;
      if (!targetIdentifier) return;
      const pollStartedAt = Date.now();
      try {
        const cycleParam = isCycleR0 ? 'R0' : (isActiveReloan ? (leadData?.reloan_cycle || 'R1') : 'FRESH');
        const [sanctionRes, agreementRes, vkycRes] = await Promise.all([
          fetchSanctionStatus(targetIdentifier, cycleParam).catch(() => null),
          fetchAgreementStatus(targetIdentifier, cycleParam).catch(() => null),
          fetchVideoKycStatus(targetIdentifier, cycleParam).catch(() => null)
        ]);
        if (!isMounted) return;
        if (sanctionRes) {
          if (sanctionRes.signingUrl) {
            setSanctionSigningUrl(sanctionRes.signingUrl);
          } else if (['NOT_SENT', 'DRAFT'].includes(String(sanctionRes.sanctionStatus || '').toUpperCase())) {
            setSanctionSigningUrl(null);
          }
        }
        if (sanctionRes && sanctionRes.sanctionStatus) {
          if (sanctionRes.digioDocumentId) {
            setDigioDocId(sanctionRes.digioDocumentId);
          }
          const sSt = String(sanctionRes.sanctionStatus).toUpperCase();
          if (sSt === 'ACCEPTED') {
            setSanctionStatus(prev => {
              if (prev !== 'ACCEPTED' && prev !== 'DRAFT READY') {
                toast.sanctionAccepted({
                  name: applicantName,
                  leadId: leadId
                });
              }
              return 'ACCEPTED';
            });
            setAgreementStatus(prevA => (prevA === 'AWAITING SANCTION ACCEPTANCE' ? 'READY TO SEND' : prevA));
          } else if (sSt === 'SENT') {
            setSanctionStatus('SENT');
          } else if (sSt === 'NOT_SENT' || sSt === 'DRAFT') {
            setSanctionStatus('DRAFT READY');
          }
        }
        if (agreementRes && agreementRes.agreementStatus) {
          const aSt = String(agreementRes.agreementStatus).toUpperCase();
          if (aSt === 'SIGNED' || aSt === 'ACCEPTED') {
            setAgreementStatus('SIGNED');
          } else if (aSt === 'SENT') {
            setAgreementStatus('SENT');
          } else if (aSt === 'DRAFT' || aSt === 'NOT_SENT') {
            setAgreementStatus(prev => (prev === 'SIGNED' ? 'AWAITING SANCTION ACCEPTANCE' : prev));
          }
        }
        let resolvedVideoFromStatus = null;
        if (vkycRes) {
          const vSt = String(vkycRes.status || '').toUpperCase();
          if (vkycRes.vkycUrl) {
            setVideoKycInviteUrl(vkycRes.vkycUrl);
          } else if (vSt === 'NOT_SENT' && !(vkycJustSentAtRef.current && pollStartedAt <= vkycJustSentAtRef.current + 12000)) {
            setVideoKycInviteUrl(null);
          }
          if (isCycleR0) {
            setVideoKycStatus('VERIFIED');
            if (vkycRes.videoUrl) {
              resolvedVideoFromStatus = vkycRes.videoUrl;
              setVideoKycUrl(vkycRes.videoUrl);
            }
          } else {
            if (vSt === 'APPROVED' || vSt === 'VERIFIED') {
              setVideoKycStatus('VERIFIED');
            } else if (vSt === 'SUBMITTED') {
              setVideoKycStatus('SUBMITTED');
            } else if (vSt === 'SENT') {
              setVideoKycStatus('SENT');
            } else if (vSt === 'REJECTED') {
              setVideoKycStatus('REJECTED');
            } else if (!(vkycJustSentAtRef.current && pollStartedAt <= vkycJustSentAtRef.current + 12000)) {
              setVideoKycStatus('NOT SENT');
            }
            const canUseReloanUrl = !isActiveReloan || (!isKnownFreshSampleVideo(vkycRes.videoUrl) && (!leadData?.fresh_video_kyc_url || vkycRes.videoUrl !== leadData.fresh_video_kyc_url));
            if (vkycRes.videoUrl && canUseReloanUrl) {
              resolvedVideoFromStatus = vkycRes.videoUrl;
              setVideoKycUrl(vkycRes.videoUrl);
            }
          }
        }

        // Fallback lookup in customer documents only if live status did not already supply a video URL
        if (!resolvedVideoFromStatus) {
          const candIds = [
            leadData?.lead_number,
            leadData?.leadId,
            leadData?.id,
            leadData?.userId,
            leadData?.user_id
          ].filter(Boolean);

          for (const cid of candIds) {
            const rawDocs = await fetchLeadDocuments(cid).catch(() => null);
            if (isMounted && Array.isArray(rawDocs) && rawDocs.length > 0) {
              const vDoc = rawDocs.find(isDocValidForActiveCycle);
              if (vDoc) {
                const path = vDoc.path || vDoc.filePath || vDoc.url || (vDoc.name ? `/customer_documents/${vDoc.name}` : null);
                if (path) {
                  setVideoKycUrl(path);
                  if (vDoc.status === 'VERIFIED') {
                    setVideoKycStatus('VERIFIED');
                  } else if (vDoc.status === 'REJECTED') {
                    setVideoKycStatus('REJECTED');
                  } else if (vDoc.status === 'Pending' || vDoc.status === 'SUBMITTED') {
                    setVideoKycStatus(prev => (['NOT SENT', 'DRAFT READY', 'SENT'].includes(prev) ? 'SUBMITTED' : prev));
                  }
                  break;
                }
              }
            }
          }
        }
      } catch (err) {
        console.warn('[SanctionView] Live status fetch error:', err);
      }
    };
    fetchLiveStatus();
    const intervalId = setInterval(fetchLiveStatus, 5000);
    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, [leadData?.id, leadData?.lead_number, leadData?.leadId, isCycleR0, isActiveReloan, leadData?.reloan_cycle]);

  // Immediately resolve video if user opens the Video KYC player modal and it's not yet in local state
  useEffect(() => {
    if (!showVideoReviewModal) return;
    if (videoKycUrl) return;

    let isMounted = true;
    async function resolveModalVideo() {
      setLoadingVideoKyc(true);
      const candIds = [
        leadData?.lead_number,
        leadData?.leadId,
        leadData?.id,
        leadData?.userId,
        leadData?.user_id
      ].filter(Boolean);

      const cycleParam = isCycleR0 ? 'R0' : (isActiveReloan ? (leadData?.reloan_cycle || 'R1') : 'FRESH');

      // 1. Try video kyc status directly with cycle
      for (const id of candIds) {
        try {
          const res = await fetchVideoKycStatus(id, cycleParam);
          if (res?.videoUrl) {
            if (isActiveReloan && (isKnownFreshSampleVideo(res.videoUrl) || (leadData?.fresh_video_kyc_url && res.videoUrl === leadData.fresh_video_kyc_url))) {
              continue;
            }
            if (isMounted) {
              setVideoKycUrl(res.videoUrl);
              setLoadingVideoKyc(false);
            }
            return;
          }
        } catch {}
      }

      // 2. Try customer documents vault matching active cycle
      for (const id of candIds) {
        try {
          const docs = await fetchLeadDocuments(id);
          if (Array.isArray(docs) && docs.length > 0) {
            const vDoc = docs.find(isDocValidForActiveCycle);
            if (vDoc) {
              const p = vDoc.path || vDoc.filePath || vDoc.url || (vDoc.name ? `/customer_documents/${vDoc.name}` : null);
              if (p && isMounted) {
                setVideoKycUrl(p);
                setLoadingVideoKyc(false);
                return;
              }
            }
          }
        } catch {}
      }

      if (isMounted) setLoadingVideoKyc(false);
    }
    resolveModalVideo();
    return () => { isMounted = false; };
  }, [showVideoReviewModal, videoKycUrl, leadData, isCycleR0, isActiveReloan]);

  const getVideoPlaybackUrl = () => {
    let raw = videoKycUrl;
    // Strict cycle protection: If viewing reloan, NEVER return fresh sample video
    if (isActiveReloan && isKnownFreshSampleVideo(raw)) {
      return null;
    }
    if (isCycleR0 && !raw) {
      raw = leadData?.fresh_video_kyc_url || leadData?.video_kyc_url || '/customer_documents/888_video_kyc_webm_1795595438777.webm';
    }
    if (!raw && Array.isArray(leadData?.documents)) {
      const vDoc = leadData.documents.find(isDocValidForActiveCycle);
      if (vDoc) {
        raw = vDoc.file_path || vDoc.path || `/customer_documents/${vDoc.file_name || vDoc.name}`;
      }
    }
    if (!raw) return null;
    const resolved = resolveBackendUrl(raw);
    const delim = resolved.includes('?') ? '&' : '?';
    return `${resolved}${delim}client_key=FriendlySalarySecureClient2026!`;
  };

  const targetId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadData?.userId || leadData?.user_id;
  const recipientEmail = leadData?.email || leadData?.user_email || '';
  const leadId = leadData?.lead_number || leadData?.leadId || (leadData?.id ? `LEAD-${leadData.id}` : '');
  const applicantName = leadData?.name || leadData?.full_name || 'Borrower';

  // Financial Calculations matching standard RBI NBFC & CAM formulas
  const numericLoanAmount = Number(
    leadData?.loanAmount ||
    leadData?.approved_amount ||
    leadData?.cam?.loan_approved ||
    leadData?.cam?.sanction_amount ||
    leadData?.cam_data?.loanApproved ||
    leadData?.cam_data?.loanAmount ||
    leadData?.requested_amount ||
    0
  );

  const pfPercent = Number(
    leadData?.cam?.processing_fee_percent ||
    leadData?.cam_data?.processingFeePercent ||
    leadData?.processing_fee_percent ||
    10
  );

  const pfAmount = Math.round((numericLoanAmount * pfPercent) / 100);
  const pfGst = Math.round(pfAmount * 0.18 * 100) / 100;
  const totalDeductions = Math.round((pfAmount + pfGst) * 100) / 100;

  const rawNetDisbursed = Number(
    leadData?.net_disbursed_amount ||
    leadData?.cam?.net_disbursed_amount ||
    leadData?.cam?.net_disbursed ||
    leadData?.cam_data?.netDisbursedAmount ||
    leadData?.cam_data?.disburseAmount ||
    (numericLoanAmount > 0 ? numericLoanAmount - totalDeductions : 0)
  );

  const roiDaily = Number(
    leadData?.cam?.roi_daily ||
    leadData?.cam?.roi_daily_percent ||
    leadData?.cam_data?.roiDailyPercent ||
    leadData?.roi_daily ||
    1.0
  );

  const tenureDays = Number(
    leadData?.tenure ||
    leadData?.tenure_days ||
    leadData?.cam?.tenure_days ||
    leadData?.cam_data?.tenure ||
    30
  );

  const totalInterest = Math.round(numericLoanAmount * (roiDaily / 100) * tenureDays);

  const rawTotalRepayable = Number(
    leadData?.total_amount_payable ||
    leadData?.cam?.total_amount_payable ||
    leadData?.cam?.total_repayable ||
    leadData?.cam_data?.totalAmountPayable ||
    leadData?.cam_data?.repayAmount ||
    (numericLoanAmount > 0 ? numericLoanAmount + totalInterest : 0)
  );

  const loanAmount = numericLoanAmount.toLocaleString('en-IN');
  const netDisbursed = Math.round(rawNetDisbursed).toLocaleString('en-IN');
  const totalRepayable = Math.round(rawTotalRepayable).toLocaleString('en-IN');

  // Repayment Date Formatting
  let rawRepayDate = leadData?.repay_date || leadData?.cam?.repay_date || leadData?.cam_data?.repayDate;
  if (!rawRepayDate || rawRepayDate === 'N/A') {
    const d = new Date();
    d.setDate(d.getDate() + tenureDays);
    rawRepayDate = d.toISOString().slice(0, 10);
  }
  let repayDate = rawRepayDate;
  if (repayDate && repayDate.includes('-')) {
    const parts = repayDate.split('-');
    if (parts[0].length === 4) {
      repayDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
  }

  // Disbursal Date
  let rawDisbursalDate = leadData?.disbursal_date || leadData?.cam?.disbursal_date || leadData?.cam_data?.disbursalDate || leadData?.created_at;
  let disbursalDate = new Date().toLocaleDateString('en-GB').replace(/\//g, '-');
  if (rawDisbursalDate && typeof rawDisbursalDate === 'string' && rawDisbursalDate.includes('-')) {
    const parts = rawDisbursalDate.slice(0, 10).split('-');
    if (parts[0].length === 4) {
      disbursalDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
  }

  const buildCycleQueryParams = () => {
    const params = {
      amount: String(numericLoanAmount),
      tenure: String(tenureDays),
      roi: String(roiDaily),
      is_reloan: isActiveReloan ? '1' : '0'
    };
    if (isCycleR0) {
      params.cycle = 'R0';
    } else if (isActiveReloan) {
      params.cycle = leadData?.reloan_cycle || 'R1';
    }
    const cycleLabel = isCycleR0 ? 'R0' : (isActiveReloan ? (leadData?.reloan_cycle || 'R1') : 'FRESH');
    return { queryString: new URLSearchParams(params).toString(), cycleLabel };
  };

  const handleDownloadSanctionPdf = async () => {
    try {
      setDownloadingPdf(true);
      const targetLeadId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadId;
      const cleanNum = String(targetLeadId || '').replace(/^LEAD-?/i, '');
      const { queryString, cycleLabel } = buildCycleQueryParams();
      const downloadUrl = resolveBackendUrl(`/api/sanction-letter/download/${encodeURIComponent(targetLeadId || cleanNum)}?${queryString}`);
      
      const token = getAuthToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      
      const response = await fetch(downloadUrl, { headers });
      if (!response.ok) {
        window.open(downloadUrl, '_blank');
        setDownloadingPdf(false);
        return;
      }
      
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SanctionLetter_${leadId || cleanNum || 'LEAD'}_${cycleLabel}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      setSentAlert(`Official 14-page Sanction Letter & KFS PDF (${cycleLabel}) downloaded successfully!`);
      setTimeout(() => setSentAlert(null), 3500);
    } catch (err) {
      console.error('Download error:', err);
      const targetLeadId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadId;
      const cleanNum = String(targetLeadId || '').replace(/^LEAD-?/i, '');
      const { queryString } = buildCycleQueryParams();
      if (cleanNum || targetLeadId) {
        window.open(resolveBackendUrl(`/api/sanction-letter/download/${cleanNum || targetLeadId}?${queryString}`), '_blank');
      }
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleViewFullPdf = () => {
    const targetLeadId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadId;
    const cleanNum = String(targetLeadId || '').replace(/^LEAD-?/i, '');
    const { queryString } = buildCycleQueryParams();
    if (cleanNum || targetLeadId) {
      window.open(resolveBackendUrl(`/api/sanction-letter/view/${encodeURIComponent(targetLeadId || cleanNum)}?${queryString}`), '_blank');
    }
  };

  const handleDownloadAgreementPdf = async () => {
    try {
      setDownloadingAgreementPdf(true);
      const targetLeadId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadId;
      const cleanNum = String(targetLeadId || '').replace(/^LEAD-?/i, '');
      const { queryString, cycleLabel } = buildCycleQueryParams();
      const downloadUrl = resolveBackendUrl(`/api/loan-agreements/download/${cleanNum || targetLeadId}?${queryString}`);
      
      const token = getAuthToken();
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      
      const response = await fetch(downloadUrl, { headers });
      if (!response.ok) {
        if (cleanNum || targetLeadId) window.open(downloadUrl, '_blank');
        setDownloadingAgreementPdf(false);
        return;
      }
      
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `LoanAgreement_${leadId || cleanNum || 'LEAD'}_${cycleLabel}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      setSentAlert(`Official 14-page Master Loan Agreement PDF (${cycleLabel}) downloaded successfully!`);
      setTimeout(() => setSentAlert(null), 3500);
    } catch (err) {
      console.error('Agreement download error:', err);
      const targetLeadId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadId;
      const cleanNum = String(targetLeadId || '').replace(/^LEAD-?/i, '');
      const { queryString } = buildCycleQueryParams();
      if (cleanNum || targetLeadId) {
        window.open(resolveBackendUrl(`/api/loan-agreements/download/${cleanNum || targetLeadId}?${queryString}`), '_blank');
      }
    } finally {
      setDownloadingAgreementPdf(false);
    }
  };

  const handleViewAgreementPdf = () => {
    const targetLeadId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadId;
    const cleanNum = String(targetLeadId || '').replace(/^LEAD-?/i, '');
    const { queryString } = buildCycleQueryParams();
    if (cleanNum || targetLeadId) {
      window.open(resolveBackendUrl(`/api/loan-agreements/view/${cleanNum || targetLeadId}?${queryString}`), '_blank');
    }
  };

  const handleSendSanction = async () => {
    try {
      if (isActionLocked) {
        toast.info(isCycleR0 ? 'Cycle R0 is a settled historical fresh loan. Sanction dispatch is restricted to the active Reloan cycle.' : 'Case is already disbursed (read-only).');
        return;
      }
      setSendingSanction(true);
      const targetLeadId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadId || targetId;
      if (!targetLeadId) {
        toast.error('Lead identifier not found');
        setSendingSanction(false);
        return;
      }
      const reloanCycleName = isActiveReloan ? (leadData?.reloan_cycle || 'R1') : null;
      const res = await sendSanctionLetter(targetLeadId, {
        leadId: targetLeadId,
        ...(isActiveReloan ? { reloanNumber: leadData?.reloan_number || leadData?.application_no || `APP-${leadData?.id}-${reloanCycleName}` } : {}),
        email: recipientEmail,
        mobile: leadData?.mobile,
        customerName: applicantName,
        isReloan: isActiveReloan,
        reloanCycle: reloanCycleName,
        loanAmount: numericLoanAmount,
        tenureDays: tenureDays,
        roiDailyPercent: roiDaily,
        netDisbursedAmount: rawNetDisbursed,
        totalAmountPayable: rawTotalRepayable,
        camValues: {
          loanApproved: numericLoanAmount,
          loanAmount: numericLoanAmount,
          loanRecommended: numericLoanAmount,
          tenure: tenureDays,
          tenureDays: tenureDays,
          roiDailyPercent: roiDaily,
          processingFee: pfAmount,
          gstOnProcessingFee: pfGst,
          netDisbursedAmount: rawNetDisbursed,
          totalAmountPayable: rawTotalRepayable,
          disbursalDate: disbursalDate,
          repayDate: repayDate,
          isReloan: isActiveReloan,
          ...(isActiveReloan ? { reloanCycle: reloanCycleName, purpose: `${reloanCycleName} RE-LOAN` } : {})
        }
      });
      const signingUrlRes = res?.data?.signingUrl || res?.signingUrl;
      if (signingUrlRes) {
        setSanctionSigningUrl(signingUrlRes);
        setSanctionStatus('SENT');
      }
      if (res && res.success === false) {
        throw new Error(res.error || res.data?.message || 'Failed to send Sanction Letter');
      }
      const digioDocIdRes = res?.data?.digioDocumentId || res?.digioDocumentId;
      const digioErrMsg = res?.data?.digioError || res?.digioError;
      if (digioDocIdRes) {
        setDigioDocId(digioDocIdRes);
      }
      const cyclePrefix = isActiveReloan ? `${reloanCycleName} ` : '';
      setSanctionStatus('SENT');
      if (digioDocIdRes) {
        toast.success(`${cyclePrefix}Sanction Letter dispatched via Digio Aadhaar eSign (${digioDocIdRes}) to ${recipientEmail || 'customer email'}`);
      } else if (digioErrMsg) {
        toast.warning(`${cyclePrefix}Email sent, but Digio upload failed: ${digioErrMsg}`);
      } else {
        toast.success(`${cyclePrefix}Sanction Letter & Loan Agreement sent to ${recipientEmail || 'customer email'}`);
      }
    } catch (e) {
      console.warn('[SanctionView] sendSanction:', e);
      toast.error('Failed to send Sanction Letter: ' + (e.message || 'Error'));
    } finally {
      setTimeout(() => setSendingSanction(false), 1200);
    }
  };

  const handleSyncDigio = async () => {
    if (syncingDigio) return;
    const targetLeadId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadId;
    if (!targetLeadId) {
      toast.error('Lead identifier not found');
      return;
    }
    setSyncingDigio(true);
    try {
      const cycleParam = isCycleR0 ? 'R0' : (isActiveReloan ? (leadData?.reloan_cycle || 'R1') : 'FRESH');
      const res = await syncDigioSanctionStatus(targetLeadId, digioDocId || leadData?.digio_document_id || null, cycleParam);
      if (res?.digioDocumentId) {
        setDigioDocId(res.digioDocumentId);
      }
      if (res && res.success) {
        if (res.isSigned || res.status === 'ACCEPTED' || res.sanctionStatus === 'ACCEPTED') {
          setSanctionStatus('ACCEPTED');
          setAgreementStatus(prev => (prev === 'AWAITING SANCTION ACCEPTANCE' ? 'READY TO SEND' : prev));
          toast.success(res.message || '✓ Digio signature verified! Status updated to ACCEPTED.');
          if (typeof onRefreshLead === 'function') {
            onRefreshLead();
          }
        } else {
          toast.info(res.message || `Digio status: ${res.digioStatus || 'Pending'}. Waiting for borrower signature.`);
          if (res.status) {
            setSanctionStatus(res.status);
          }
        }
      } else {
        toast.error(res?.message || 'Failed to sync with Digio.');
      }
    } catch (e) {
      console.warn('[SanctionView] syncDigio error:', e);
      toast.error('Failed to sync with Digio: ' + (e.message || 'Network error'));
    } finally {
      setSyncingDigio(false);
    }
  };

  const handleSendAgreement = async () => {
    try {
      if (isActionLocked) {
        toast.info(isCycleR0 ? 'Cycle R0 is a settled historical fresh loan. Agreement dispatch applies strictly to active Reloan.' : 'Case is already disbursed (read-only).');
        return;
      }
      setSendingAgreement(true);
      const targetLeadId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadId;
      const reloanCycleName = isActiveReloan ? (leadData?.reloan_cycle || 'R1') : null;
      await sendLoanAgreement(targetLeadId, {
        email: recipientEmail,
        leadId: targetLeadId,
        ...(isActiveReloan ? { reloanNumber: leadData?.reloan_number || leadData?.application_no } : {}),
        isReloan: isActiveReloan,
        reloanCycle: reloanCycleName,
        loanAmount: numericLoanAmount,
        tenureDays: tenureDays,
        camValues: {
          loanApproved: numericLoanAmount,
          loanAmount: numericLoanAmount,
          tenure: tenureDays,
          tenureDays: tenureDays,
          roiDailyPercent: roiDaily,
          processingFee: pfAmount,
          gstOnProcessingFee: pfGst,
          netDisbursedAmount: rawNetDisbursed,
          totalAmountPayable: rawTotalRepayable,
          disbursalDate: disbursalDate,
          repayDate: repayDate,
          isReloan: isActiveReloan,
          ...(isActiveReloan ? { reloanCycle: reloanCycleName } : {})
        }
      });
      setAgreementStatus('SENT');
      const cyclePrefix = isActiveReloan ? `${reloanCycleName} ` : '';
      toast.success(`${cyclePrefix}Master Loan Agreement dispatched to borrower ${recipientEmail || 'customer'} with Email OTP link.`);
    } catch (err) {
      console.warn('[SanctionView] sendAgreement error:', err);
      toast.error('Failed to send Loan Agreement: ' + (err.message || 'Error'));
    } finally {
      setTimeout(() => setSendingAgreement(false), 1200);
    }
  };

  const handleSendVideoKyc = async () => {
    try {
      if (isActionLocked) {
        toast.info(isCycleR0 ? 'Video KYC for Fresh Loan (Cycle R0) is already verified and settled.' : 'Case is already disbursed (read-only).');
        return;
      }
      setSendingVideoKyc(true);
      const targetLeadId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadId || targetId;
      if (!targetLeadId) {
        toast.error('Lead identifier not found');
        setSendingVideoKyc(false);
        return;
      }
      const activeCycleName = isActiveReloan ? (leadData?.reloan_cycle || 'R1') : 'FRESH';
      const vkycRes = await sendVideoKycLink(targetLeadId, {
        leadId: targetLeadId,
        email: recipientEmail,
        mobile: leadData?.mobile,
        customerName: applicantName,
        isReloan: isActiveReloan,
        cycle: activeCycleName,
        reloanCycle: activeCycleName
      });
      const vkycUrlRes = vkycRes?.data?.data?.vkycUrl || vkycRes?.data?.vkycUrl || vkycRes?.vkycUrl;
      if (vkycUrlRes) {
        vkycJustSentAtRef.current = Date.now();
        setVideoKycInviteUrl(vkycUrlRes);
        setVideoKycStatus('SENT');
      }
      if (!vkycRes?.success || vkycRes?.data?.success === false) {
        throw new Error(vkycRes?.error || vkycRes?.data?.message || 'Failed to send Video KYC email');
      }
      vkycJustSentAtRef.current = Date.now();
      setVideoKycStatus('SENT');
      toast.success(`Video KYC verification link (${activeCycleName}) dispatched to ${recipientEmail || 'customer email'}`);
    } catch (e) {
      console.warn('[SanctionView] sendVideoKyc:', e);
      toast.error('Failed to send Video KYC link: ' + (e.message || 'Error'));
    } finally {
      setTimeout(() => setSendingVideoKyc(false), 1200);
    }
  };

  const handleReviewVideoKyc = async (action, reason = null) => {
    if (isActionLocked) return;
    try {
      setReviewingVkyc(true);
      const targetLeadId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadId || targetId;
      const cycleLabel = isCycleR0 ? 'R0' : isActiveReloan ? (leadData?.reloan_cycle || 'R1') : 'FRESH';
      await reviewVideoKyc({
        leadId: targetLeadId,
        action: action === 'APPROVED' ? 'approve' : 'reject',
        reason: reason || (action === 'APPROVED' ? 'Video KYC approved by Sanction Manager' : 'Video KYC rejected in review'),
        cycle: cycleLabel,
        isReloan: isActiveReloan
      });
      if (action === 'APPROVED') {
        setVideoKycStatus('VERIFIED');
        toast.success(`Video KYC (${isActiveReloan ? cycleLabel : 'Fresh Loan'}) verified and approved successfully!`);
      } else {
        setVideoKycStatus('REJECTED');
        toast.error(`Video KYC (${isActiveReloan ? cycleLabel : 'Fresh Loan'}) rejected`);
      }
      setShowVideoReviewModal(false);
    } catch (e) {
      toast.error('Failed to update Video KYC: ' + (e.message || 'Error'));
    } finally {
      setReviewingVkyc(false);
    }
  };

  const handleManualVideoUpload = async (e) => {
    if (e) e.preventDefault();
    if (isActionLocked) return;
    if (!manualVideoFile) {
      toast.error('Please select a video file (.mp4, .webm, .mov)');
      return;
    }
    try {
      setUploadingManualVideo(true);
      const targetLeadId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadId || targetId;
      const cycleLabel = isCycleR0 ? 'R0' : isActiveReloan ? (leadData?.reloan_cycle || 'R1') : 'FRESH';
      const formData = new FormData();
      formData.append('video', manualVideoFile);
      formData.append('leadId', targetLeadId);
      formData.append('cycle', cycleLabel);
      formData.append('isReloan', isActiveReloan ? '1' : '0');
      const res = await uploadManualVideoKycFile(targetLeadId, formData);
      if (res?.success || res?.status === 'success') {
        setVideoKycStatus('VERIFIED');
        if (res.data?.videoUrl) {
          setVideoKycUrl(res.data.videoUrl);
        }
        toast.success(`Manual Video KYC (${isActiveReloan ? cycleLabel : 'Fresh Loan'}) uploaded and verified successfully!`);
        setShowVideoKycModal(false);
        setManualVideoFile(null);
      } else {
        toast.error(res?.message || 'Failed to upload video');
      }
    } catch (err) {
      toast.error('Upload failed: ' + (err.message || 'Network error'));
    } finally {
      setUploadingManualVideo(false);
    }
  };

  const borrowerMobile10 = String(leadData?.mobile || leadData?.phone || leadData?.user_mobile || '').replace(/\D/g, '').slice(-10);

  const handleCopyShareLink = async (link, keyId, label) => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = link;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedLinkKey(keyId);
    setTimeout(() => setCopiedLinkKey(prev => (prev === keyId ? null : prev)), 2000);
    toast.success(`${label} copied to clipboard!`);
  };

  const normalizeShareUrl = (rawUrl) => {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return '';
    const isLocalBrowser = typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    if (!isLocalBrowser && BACKEND_URL && /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?/i.test(trimmed)) {
      return trimmed.replace(/^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?/i, BACKEND_URL);
    }
    return trimmed;
  };

  const renderManualShareLinkBox = ({ keyId, label, url, whatsappText, accent = 'blue' }) => {
    const safeUrl = normalizeShareUrl(url);
    if (!safeUrl) return null;
    const safeWhatsappText = String(whatsappText || '').replace(String(url || ''), safeUrl);
    const isTeal = accent === 'teal';
    const wrapperCls = isTeal
      ? 'p-2.5 rounded-xl bg-teal-50/60 border border-teal-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2'
      : 'p-2.5 rounded-xl bg-white border border-blue-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2';
    const iconCls = isTeal ? 'text-teal-600' : 'text-blue-600';
    const linkCls = isTeal ? 'text-teal-700' : 'text-indigo-700';
    const waHref = borrowerMobile10.length === 10
      ? `https://wa.me/91${borrowerMobile10}?text=${encodeURIComponent(safeWhatsappText)}`
      : null;

    return (
      <div className={wrapperCls}>
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold text-slate-700">
            <Link2 size={12} className={`${iconCls} shrink-0`} />
            <span>{label}</span>
            <span className="text-[10px] font-normal text-slate-500">
              (If email not received, copy &amp; share manually)
            </span>
          </div>
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={safeUrl}
            className={`block truncate font-mono text-[11px] font-medium hover:underline ${linkCls}`}
          >
            {safeUrl}
          </a>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleCopyShareLink(safeUrl, keyId, label)}
            className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg text-[10.5px] font-bold text-slate-700 flex items-center gap-1 cursor-pointer transition-colors"
          >
            {copiedLinkKey === keyId ? <Check size={11} className="text-emerald-600" /> : <Copy size={11} />}
            <span>{copiedLinkKey === keyId ? 'Copied!' : 'Copy Link'}</span>
          </button>
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg text-[10.5px] font-bold text-indigo-700 flex items-center gap-1 transition-colors"
          >
            <ExternalLink size={11} />
            <span>Open</span>
          </a>
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg text-[10.5px] font-bold text-emerald-700 flex items-center gap-1 transition-colors"
              title={`Share via WhatsApp to ${borrowerMobile10}`}
            >
              <MessageCircle size={11} />
              <span>WhatsApp</span>
            </a>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {leadData?.is_cycle_r0_view && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between text-xs text-emerald-950 font-bold shadow-xs">
          <div className="flex items-center gap-2">
            <span className="text-base">📜</span>
            <div>
              <span>HISTORICAL SANCTION LETTER & KFS (CYCLE R0 - CLOSED & SETTLED)</span>
              <p className="text-[10px] text-emerald-800 font-normal mt-0.5">
                Original loan of ₹{numericLoanAmount.toLocaleString('en-IN')} for {tenureDays} days was sanctioned, disbursed, and repaid in full.
              </p>
            </div>
          </div>
          <span className="text-[10px] font-black px-2 py-0.5 bg-emerald-200 text-emerald-900 rounded uppercase">
            Closed Cycle R0
          </span>
        </div>
      )}
      {/* Toast Notification */}
      {sentAlert && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl text-xs font-bold flex items-center justify-between shadow-sm animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle size={15} className="text-emerald-600" />
            <span>{sentAlert}</span>
          </div>
          <button type="button" onClick={() => setSentAlert(null)} className="cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {/* 1. Sanction & Legal Agreements Top Action Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 shadow-2xs">
            <FileText size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-black text-slate-800 tracking-tight">
                Sanction & Legal Agreements
              </h3>
              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full text-[10px] font-black uppercase">
                STEP 11
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Review and manage borrower Sanction Letter, Loan Agreement (Email OTP), and Video KYC.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          {isCycleR0 ? (
            <div className="bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-black px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs">
              <CheckCircle size={15} className="text-emerald-600" />
              <span>Cycle R0 Disbursed & Settled (Historical)</span>
            </div>
          ) : isAlreadySentToAccounts ? (
            <div className="bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-black px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs">
              <CheckCircle size={15} className="text-emerald-600" />
              <span>Dossier in Accounts & Disbursal</span>
            </div>
          ) : (
            <button
              type="button"
              disabled={forwardingToAccounts || isReloanStatementPending}
              onClick={async () => {
                if (isReloanStatementPending) return;
                setForwardingToAccounts(true);
                try {
                  if (onSendToAccounts) {
                    await onSendToAccounts();
                  } else {
                    const targetId = leadData?.id || leadData?.lead_id || leadId;
                    const res = await updateLeadStatus(
                      targetId,
                      'sent_to_accounts',
                      'Approved & Forwarded to Accounts from Sanction Desk'
                    );
                    if (res && (res.status === 'success' || res.success || !res.error)) {
                      toast.success(`Loan dossier #${targetId} approved and forwarded to Accounts!`);
                      if (onRefreshLead) onRefreshLead();
                    } else {
                      toast.error(res?.message || 'Failed to forward to Accounts');
                    }
                  }
                } catch (err) {
                  console.error('Error forwarding to accounts:', err);
                  toast.error(err.message || 'Error forwarding to accounts');
                } finally {
                  setForwardingToAccounts(false);
                }
              }}
              className={`text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-sm transition-all whitespace-nowrap ${
                isReloanStatementPending || forwardingToAccounts
                  ? 'bg-slate-200 text-slate-400 border border-slate-300 cursor-not-allowed shadow-none'
                  : 'bg-[#059669] hover:bg-[#047857] text-white cursor-pointer disabled:opacity-50'
              }`}
            >
              {forwardingToAccounts ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} className="stroke-[3]" />}
              <span>{forwardingToAccounts ? 'Forwarding to Accounts...' : 'Send to Accounts'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (onProceedToEnach) {
                onProceedToEnach();
              } else {
                toast.info('Navigating to Next Step: eNACH Mandate Setup...');
              }
            }}
            className="bg-[#0f172a] hover:bg-[#1e293b] text-white text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap"
          >
            <span>Next: eNACH Mandate</span>
            <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {/* 2. Unified Master Document Card: SANCTION LETTER AND LOAN AGREEMENT */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              sanctionStatus === 'ACCEPTED' ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'
            }`}>
              <FileText size={18} />
            </div>
            <div>
              <h4 className="text-xs font-black uppercase text-slate-800 tracking-tight">
                SANCTION LETTER AND LOAN AGREEMENT
              </h4>
              <p className="text-[10.5px] text-slate-400 mt-0.5">
                Dynamic 14-page master legal contract & Key Fact Statement (KFS) generated using real CAM table parameters
              </p>
            </div>
          </div>

          {sanctionStatus === 'ACCEPTED' ? (
            <span className="bg-[#dcfce7] text-[#15803d] border border-[#86efac] px-3.5 py-1 rounded-full text-[10.5px] font-black uppercase tracking-tight shrink-0">
              ✓ ACCEPTED (DIGIO AADHAAR ESIGNED)
            </span>
          ) : (
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase shrink-0 border ${
              sanctionStatus === 'SENT'
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}>
              {sanctionStatus}
            </span>
          )}
        </div>

        {/* Description or Accepted Alert Banner */}
        {sanctionStatus === 'ACCEPTED' ? (
          <div className="p-4 bg-[#e6fbf2] border border-[#a7f3d0] text-emerald-950 rounded-xl text-xs flex items-center gap-3">
            <div className="w-5 h-5 rounded-full border-2 border-emerald-500 text-emerald-600 flex items-center justify-center shrink-0">
              <Check size={12} className="stroke-[3]" />
            </div>
            <span className="leading-relaxed">
              <strong>Sanction Letter Accepted:</strong> The borrower has reviewed and legally e-signed the Sanction Letter & Key Fact Statement (KFS) via Digio Aadhaar eSign.
            </span>
          </div>
        ) : sanctionStatus === 'SENT' ? (
          <div className="p-3.5 bg-blue-50/70 border border-blue-200 text-blue-900 rounded-xl text-xs flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Clock size={15} className="text-blue-600 shrink-0" />
              <span className="leading-relaxed font-semibold">
                Sanction Letter Sent via Digio Aadhaar eSign & Awaiting Borrower Signature
              </span>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 p-2 rounded-lg bg-white border border-blue-100 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">Sent to:</span>
                <span className="font-bold text-indigo-700">{recipientEmail}</span>
              </div>
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <span className="text-[10px] font-bold text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
                  Awaiting Digio Aadhaar eSign
                </span>
                <button
                  type="button"
                  disabled={syncingDigio}
                  onClick={handleSyncDigio}
                  className="text-[10px] font-black text-blue-700 hover:text-blue-800 bg-blue-100/80 hover:bg-blue-200/80 px-2 py-0.5 rounded flex items-center gap-1 cursor-pointer transition-colors"
                  title="Check live status from Digio"
                >
                  <RefreshCw size={10} className={syncingDigio ? 'animate-spin' : ''} />
                  <span>{syncingDigio ? 'Checking...' : 'Check Status'}</span>
                </button>
              </div>
            </div>
            {!isCycleR0 && renderManualShareLinkBox({
              keyId: 'sanction',
              label: 'Customer Sanction Letter Link',
              url: sanctionSigningUrl,
              whatsappText: `Dear ${applicantName}, please review and sign your Instant Mudra Sanction Letter using this link: ${sanctionSigningUrl}`,
              accent: 'blue'
            })}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-slate-600 leading-relaxed">
              Sends the official 14-page dynamic Sanction Letter, Key Fact Statement (KFS) & Agreement directly to the borrower via Digio for legally binding Aadhaar eSign.
            </p>

            {/* Recipient Email Row */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">Recipient Email:</span>
                <span className="font-bold text-indigo-700">{recipientEmail}</span>
              </div>
              <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded self-start sm:self-auto">
                Check Inbox & Spam Folder
              </span>
            </div>
            {!isCycleR0 && renderManualShareLinkBox({
              keyId: 'sanction',
              label: 'Customer Sanction Letter Link',
              url: sanctionSigningUrl,
              whatsappText: `Dear ${applicantName}, please review and sign your Instant Mudra Sanction Letter using this link: ${sanctionSigningUrl}`,
              accent: 'blue'
            })}
          </div>
        )}

        {/* Action Buttons Row */}
        {sanctionStatus === 'ACCEPTED' ? (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowPreviewModal(true)}
              className="border border-emerald-500 hover:bg-emerald-50/60 text-[#059669] text-xs font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer"
            >
              <Eye size={14} className="stroke-[2.2]" />
              <span>View Accepted Letter & Agreement</span>
            </button>

            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadSanctionPdf}
              className="bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50"
            >
              {downloadingPdf ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} className="stroke-[2.2]" />}
              <span>{downloadingPdf ? 'Downloading...' : 'Download Sanction & Agreement PDF'}</span>
            </button>

            <button
              type="button"
              disabled={syncingDigio}
              onClick={handleSyncDigio}
              className="border border-teal-400 bg-teal-50 hover:bg-teal-100/80 text-teal-800 text-xs font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-2xs transition-all cursor-pointer disabled:opacity-50"
              title="Sync latest status directly from Digio API"
            >
              {syncingDigio ? <Loader2 size={14} className="animate-spin text-teal-700" /> : <RefreshCw size={14} className="text-teal-700 stroke-[2.2]" />}
              <span>{syncingDigio ? 'Syncing...' : 'Sync with Digio'}</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowPreviewModal(true)}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            >
              <Eye size={13} className="text-slate-500" />
              <span>Preview Letter & Agreement</span>
            </button>

            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadSanctionPdf}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {downloadingPdf ? <Loader2 size={13} className="animate-spin text-slate-500" /> : <Download size={13} className="text-slate-500" />}
              <span>{downloadingPdf ? 'Generating...' : 'Download PDF'}</span>
            </button>

            <button
              type="button"
              disabled={syncingDigio}
              onClick={handleSyncDigio}
              className="border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
              title="Sync latest status directly from Digio API"
            >
              {syncingDigio ? <Loader2 size={13} className="animate-spin text-teal-700" /> : <RefreshCw size={13} className="text-teal-700" />}
              <span>{syncingDigio ? 'Syncing...' : 'Sync with Digio'}</span>
            </button>

          {!isActionLocked && (
            <button
              type="button"
              onClick={handleSendSanction}
              disabled={sendingSanction}
              className="bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-black px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-sm transition-all cursor-pointer ml-auto disabled:opacity-50"
            >
              {sendingSanction ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
              <span>{sanctionStatus === 'SENT' ? 'Resend Sanction (Digio Aadhaar eSign)' : 'Send Sanction via Digio Aadhaar eSign'}</span>
            </button>
          )}
          </div>
        )}
      </div>

      {/* 3. Video KYC Verification Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
              <Video size={16} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-xs font-black uppercase text-slate-800 tracking-tight">
                  VIDEO KYC VERIFICATION
                </h4>
                <span className={`px-2 py-0.5 rounded text-[9.5px] font-black uppercase border ${
                  (isCycleR0 || videoKycStatus === 'VERIFIED')
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : videoKycStatus === 'SUBMITTED'
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : videoKycStatus === 'SENT'
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : videoKycStatus === 'REJECTED'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}>
                  {isCycleR0
                    ? '✓ KYC VERIFIED (FRESH LOAN)'
                    : videoKycStatus === 'VERIFIED'
                    ? `✓ KYC VERIFIED (${isActiveReloan ? (leadData?.reloan_cycle || 'RELOAN') : 'FRESH LOAN'})`
                    : videoKycStatus === 'SUBMITTED'
                    ? '✓ SUBMITTED BY CUSTOMER'
                    : videoKycStatus === 'SENT'
                    ? 'SENT TO BORROWER'
                    : videoKycStatus === 'REJECTED'
                    ? '✕ REJECTED'
                    : 'NOT SENT'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isCycleR0
                  ? 'Verified selfie video declaration from Fresh Loan cycle. Permanently preserved in Cycle R0.'
                  : isActiveReloan
                  ? `Borrower video KYC declaration specifically for active ${leadData?.reloan_cycle || 'R1'} reloan cycle.`
                  : 'Customer selfie video KYC declaration for current Fresh Loan application.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
            {/* Direct Play Video KYC button - strictly when video is available for the current cycle */}
            {(isCycleR0 || Boolean(getVideoPlaybackUrl())) && (
              <button
                type="button"
                onClick={() => setShowVideoReviewModal(true)}
                style={{
                  background: 'linear-gradient(135deg, #059669 0%, #047857 100%)'
                }}
                className="text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-sm hover:brightness-110 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                title="Play Customer Video KYC Recording"
              >
                <Play size={13} className="fill-white" />
                <span>
                  {isCycleR0
                    ? 'Play Fresh Video KYC'
                    : isActiveReloan
                    ? (videoKycStatus === 'SUBMITTED' ? 'Review & Play Reloan Video' : 'Play Reloan Video KYC')
                    : (videoKycStatus === 'SUBMITTED' ? 'Review & Play Video KYC' : 'Play Video KYC')}
                </span>
              </button>
            )}

            {!isActionLocked && (
              <>
                <button
                  type="button"
                  onClick={() => setShowVideoKycModal(true)}
                  className="bg-[#047857] hover:bg-[#065f46] text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap"
                >
                  <Upload size={13} />
                  <span>Manual Video KYC Upload</span>
                </button>

                <button
                  type="button"
                  disabled={sendingVideoKyc}
                  onClick={handleSendVideoKyc}
                  className="bg-[#0d9488] hover:bg-[#0f766e] text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {sendingVideoKyc ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                  <span>{videoKycStatus === 'SENT' ? 'Resend Video KYC Link' : 'Send Video KYC Link'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {!isCycleR0 && videoKycStatus !== 'VERIFIED' && renderManualShareLinkBox({
          keyId: 'vkyc',
          label: 'Customer Video KYC Link',
          url: videoKycInviteUrl,
          whatsappText: `Dear ${applicantName}, please complete your Instant Mudra Video KYC verification using this link: ${videoKycInviteUrl}`,
          accent: 'teal'
        })}
      </div>

      {/* Modal 1: Preview 14-Page Sanction Letter & KFS */}
      {showPreviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 border border-slate-100 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-black text-slate-900 uppercase">
                  14-Page Sanction Letter and Loan Agreement Preview
                </h3>
                <p className="text-[11px] text-slate-400">
                  {leadId} • {applicantName} • {isCycleR0 ? 'Cycle R0 Fresh Loan' : isActiveReloan ? `${leadData?.reloan_cycle || 'R1'} RE-LOAN` : 'Fresh Loan'} • Sanction: ₹{loanAmount}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="py-4 space-y-4 text-xs font-sans">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                  <span>Lender: WAQT FINANCE PRIVATE LIMITED</span>
                  <span>Date: {disbursalDate}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  RBI Regulated Non-Banking Financial Company (NBFC)
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">BORROWER NAME</span>
                  <div className="font-bold text-slate-900 mt-0.5">{applicantName}</div>
                </div>
                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">SANCTIONED AMOUNT</span>
                  <div className="font-bold text-emerald-700 mt-0.5">₹{loanAmount}</div>
                </div>
                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">NET DISBURSAL</span>
                  <div className="font-bold text-slate-900 mt-0.5">₹{netDisbursed}</div>
                </div>
                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">TOTAL REPAYABLE</span>
                  <div className="font-bold text-slate-900 mt-0.5">₹{totalRepayable}</div>
                </div>
              </div>

              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-900 text-[11px] leading-relaxed">
                Key Fact Statement (KFS): Repayment due on <strong>{repayDate}</strong> for tenure of <strong>{tenureDays} days</strong>. Acceptance link sent to {recipientEmail}.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleViewFullPdf}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 shadow-2xs flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink size={13} />
                <span>View Full 14-Page PDF</span>
              </button>
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={handleDownloadSanctionPdf}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {downloadingPdf ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                <span>{downloadingPdf ? 'Downloading...' : 'Download PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Signed Loan Agreement Success / Draft Preview Modal */}
      {showAgreementModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full p-6 border border-slate-100 max-h-[90vh] overflow-y-auto animate-fade-in">
            {agreementStatus === 'SIGNED' ? (
              <>
                {/* Header matching exact screenshot */}
                <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#dcfce7] text-[#15803d] flex items-center justify-center shrink-0">
                      <FileText size={20} />
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-slate-800 tracking-tight">
                        Signed Loan Agreement
                      </h3>
                      <p className="text-xs font-bold text-slate-700 mt-0.5">
                        Ref: {leadId} • {applicantName}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAgreementModal(false)}
                    className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Central Green Success Card matching exact screenshot */}
                <div className="my-6 p-8 sm:p-10 rounded-2xl bg-[#ecfdf5] border border-[#a7f3d0] flex flex-col items-center justify-center text-center">
                  <div className="w-14 h-14 rounded-full bg-[#dcfce7] flex items-center justify-center mb-4 shadow-2xs">
                    <Check size={28} className="stroke-[3] text-[#10b981]" />
                  </div>

                  <h4 className="text-lg font-bold text-slate-800 tracking-tight mb-2">
                    Agreement Successfully Signed
                  </h4>

                  <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed mb-5">
                    The loan agreement has been digitally signed by the customer via Email OTP verification and saved securely in the database.
                  </p>

                  <div className="bg-[#dcfce7] text-[#047857] border border-[#86efac] px-4 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs">
                    <CheckCircle size={14} className="text-[#059669]" />
                    <span>Verified & Stored as Official Document</span>
                  </div>
                </div>

                {/* Footer matching exact screenshot */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <span className="text-xs text-slate-400 font-medium">
                    Stored locally
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAgreementModal(false)}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      Close
                    </button>

                    <button
                      type="button"
                      onClick={handleViewAgreementPdf}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-[#2563eb] border border-blue-200 bg-blue-50/50 hover:bg-blue-100/60 shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <ExternalLink size={13} className="text-[#2563eb]" />
                      <span>View PDF</span>
                    </button>

                    <button
                      type="button"
                      disabled={downloadingAgreementPdf}
                      onClick={handleDownloadAgreementPdf}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#059669] hover:bg-[#047857] shadow-sm flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                    >
                      {downloadingAgreementPdf ? <Loader2 size={13} className="animate-spin" /> : <Download size={14} className="stroke-[2.5]" />}
                      <span>{downloadingAgreementPdf ? 'Downloading...' : 'Download Signed PDF'}</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-black text-slate-900 uppercase">
                      Master Loan Agreement Draft & Terms Preview
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {leadId} • {applicantName} • Facility: ₹{loanAmount}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAgreementModal(false)}
                    className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="py-4 space-y-4 text-xs font-sans">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                      <span>Lender: WAQT FINANCE PRIVATE LIMITED</span>
                      <span>Date: {disbursalDate}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      RBI Regulated Non-Banking Financial Company (NBFC) • Digital Master Loan Facility
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">BORROWER NAME</span>
                      <div className="font-bold text-slate-900 mt-0.5">{applicantName}</div>
                    </div>
                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">SANCTIONED AMOUNT</span>
                      <div className="font-bold text-purple-700 mt-0.5">₹{loanAmount}</div>
                    </div>
                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">NET DISBURSAL</span>
                      <div className="font-bold text-slate-900 mt-0.5">₹{netDisbursed}</div>
                    </div>
                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-400 uppercase">TOTAL REPAYABLE</span>
                      <div className="font-bold text-slate-900 mt-0.5">₹{totalRepayable}</div>
                    </div>
                  </div>

                  {sanctionStatus === 'ACCEPTED' ? (
                    <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 text-purple-900 text-[11px] flex items-start gap-2.5">
                      <AlertCircle size={17} className="text-purple-600 shrink-0 mt-0.5" />
                      <div>
                        <strong>Ready for Borrower Signature Dispatch</strong>
                        <p className="mt-0.5 text-purple-800">
                          Sanction Letter has been accepted. Dispatch this official 14-page Master Loan Agreement to <strong>{recipientEmail}</strong> for 6-digit OTP verification and digital signature.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-[11px] flex items-start gap-2.5">
                      <AlertCircle size={17} className="text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <strong>Awaiting Sanction Acceptance</strong>
                        <p className="mt-0.5 text-amber-800">
                          Note: This agreement will become active for OTP dispatch once the borrower accepts the Sanction Letter & KFS via email link.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAgreementModal(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={handleViewAgreementPdf}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 shadow-2xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink size={13} />
                    <span>View Full 14-Page Agreement PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingAgreementPdf}
                    onClick={handleDownloadAgreementPdf}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {downloadingAgreementPdf ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                    <span>{downloadingAgreementPdf ? 'Downloading...' : 'Download Agreement PDF'}</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal 3: Video KYC Manual Upload */}
      {showVideoKycModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900 uppercase">
                Manual Video KYC Upload
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowVideoKycModal(false);
                  setManualVideoFile(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleManualVideoUpload}>
              <div className="py-4 space-y-3 text-xs">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                    Select Video File (.mp4, .webm, .mov)
                  </label>
                  <input
                    type="file"
                    accept="video/*,.mp4,.webm,.mov,.mkv"
                    onChange={(e) => setManualVideoFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-teal-50 file:text-teal-700 cursor-pointer"
                  />
                  {manualVideoFile && (
                    <div className="mt-2 text-xs font-semibold text-teal-700 bg-teal-50 p-2 rounded-lg border border-teal-200 truncate">
                      ✓ Selected: {manualVideoFile.name} ({(manualVideoFile.size / (1024 * 1024)).toFixed(2)} MB)
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">
                  Ensure customer face and original physical PAN card are clearly legible in video recording.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowVideoKycModal(false);
                    setManualVideoFile(null);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingManualVideo || !manualVideoFile}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 cursor-pointer flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                >
                  {uploadingManualVideo ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                  <span>{uploadingManualVideo ? 'Uploading...' : 'Upload & Verify'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: Video KYC Review Modal */}
      {showVideoReviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 bg-slate-50">
              <div className="flex items-center gap-2">
                <Video size={18} className="text-teal-600" />
                <div>
                  <h4 className="text-xs font-black uppercase text-slate-900">
                    Customer Video KYC Declaration ({isCycleR0 ? 'Cycle R0 Fresh Loan' : isActiveReloan ? `${leadData?.reloan_cycle || 'R1'} Reloan` : 'Fresh Loan'})
                  </h4>
                  <p className="text-[10px] text-slate-400">
                    {leadId} • {applicantName} • {isCycleR0 ? 'Historical Fresh Verification' : isActiveReloan ? `${leadData?.reloan_cycle || 'R1'} Verification` : 'Fresh Loan Verification'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {getVideoPlaybackUrl() && (
                  <a
                    href={getVideoPlaybackUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-lg text-xs font-bold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 flex items-center gap-1 transition-colors cursor-pointer"
                    title="Open video in new tab"
                  >
                    <ExternalLink size={12} />
                    <span>Open in Tab</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setShowVideoReviewModal(false)}
                  className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="p-4 bg-slate-950 flex flex-col items-center justify-center min-h-[340px]">
              {loadingVideoKyc ? (
                <div className="text-center py-12 text-slate-400 space-y-3">
                  <Loader2 size={36} className="mx-auto text-teal-400 animate-spin" />
                  <p className="text-xs font-bold text-slate-200">Retrieving Customer Video KYC Recording...</p>
                  <p className="text-[11px] text-slate-500">Checking document database & verification records...</p>
                </div>
              ) : getVideoPlaybackUrl() ? (
                <video
                  controls
                  autoPlay
                  playsInline
                  src={getVideoPlaybackUrl()}
                  className="max-h-[460px] max-w-full rounded-lg shadow-lg bg-black"
                />
              ) : (
                <div className="text-center py-12 text-slate-400 space-y-3">
                  <Video size={48} className="mx-auto text-slate-600" />
                  <p className="text-xs font-bold text-slate-300">Customer Video KYC recording was not found in database.</p>
                  <p className="text-[11px] text-slate-500">You may upload the recording manually or request customer to record.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowVideoReviewModal(false);
                      setShowVideoKycModal(true);
                    }}
                    className="mt-2 px-3.5 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Upload size={13} />
                    <span>Upload Video KYC Manually</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-100 bg-slate-50">
              <button
                type="button"
                onClick={() => setShowVideoReviewModal(false)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-200/70 cursor-pointer"
              >
                Close
              </button>

              {!isActionLocked ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={reviewingVkyc}
                    onClick={() => handleReviewVideoKyc('REJECTED', 'Video KYC recording rejected by Sanction Manager')}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {reviewingVkyc ? <Loader2 size={13} className="animate-spin" /> : <X size={13} />}
                    <span>Reject Video KYC</span>
                  </button>

                  <button
                    type="button"
                    disabled={reviewingVkyc}
                    onClick={() => handleReviewVideoKyc('APPROVED')}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {reviewingVkyc ? <Loader2 size={13} className="animate-spin" /> : <Check size={14} className="stroke-[3]" />}
                    <span>Approve & Verify Video KYC</span>
                  </button>
                </div>
              ) : (
                <div className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                  ✓ Fresh Loan Video KYC Verified & Settled
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
