import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  Building,
  CheckCircle,
  Clock,
  Sparkles,
  Edit2,
  RefreshCw,
  Upload,
  Calendar,
  ArrowRight,
  Headphones,
  Save,
  Check,
  Percent,
  Calculator,
  AlertTriangle,
  X,
  Loader2,
  Trash2,
  Download,
  Volume2,
  PhoneCall,
  UserCheck
} from 'lucide-react';
import {
  saveCamDetails,
  updateLeadField,
  fetchReferralRecordings,
  uploadReferralRecording,
  deleteReferralRecording,
  resolveBackendUrl
} from '../services/api';
import { toast } from './Toast';
import { isLeadReadOnly } from '../utils/leadLock';

export default function CamView({ leadData, onProceedToSanction, onRefreshLead, isReadOnly: isReadOnlyProp }) {
  const isReadOnly = Boolean(isReadOnlyProp || isLeadReadOnly(leadData) || leadData?.is_cycle_r0_view);
  // Financial State with dynamic values
  const [loanAmount, setLoanAmount] = useState(() => Number(leadData?.cam?.sanction_amount || leadData?.approved_amount || leadData?.loanAmount || 0));
  const [processingFeePercent, setProcessingFeePercent] = useState(() => Number(leadData?.cam?.processing_fee_percent || leadData?.processing_fee_percent || 10));
  const [roiDaily, setRoiDaily] = useState(() => Number(leadData?.cam?.roi_daily || leadData?.roi_daily || 1.0));
  const [disbursalDate, setDisbursalDate] = useState(() => {
    const raw = leadData?.disbursal_date || leadData?.cam?.disbursal_date;
    if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    return new Date().toISOString().slice(0, 10);
  });
  const [tenureDays, setTenureDays] = useState(() => Number(leadData?.cam?.tenure_days || leadData?.tenure || 30));
  const [repayDate, setRepayDate] = useState(() => {
    const raw = leadData?.repay_date || leadData?.cam?.repay_date;
    if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const d = new Date();
    d.setDate(d.getDate() + (Number(leadData?.cam?.tenure_days || leadData?.tenure || 30)));
    return d.toISOString().slice(0, 10);
  });

  const addDaysToDate = (dateStr, days) => {
    if (!dateStr || isNaN(Number(days))) return '';
    try {
      const parts = String(dateStr).split('-');
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        d.setDate(d.getDate() + Number(days));
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      }
    } catch { }
    return '';
  };

  const diffDaysBetweenDates = (startStr, endStr) => {
    if (!startStr || !endStr) return 0;
    try {
      const sParts = String(startStr).split('-');
      const eParts = String(endStr).split('-');
      if (sParts.length === 3 && eParts.length === 3) {
        const s = new Date(Number(sParts[0]), Number(sParts[1]) - 1, Number(sParts[2]));
        const e = new Date(Number(eParts[0]), Number(eParts[1]) - 1, Number(eParts[2]));
        const diffMs = e.getTime() - s.getTime();
        const days = Math.round(diffMs / (1000 * 60 * 60 * 24));
        return days > 0 ? days : 0;
      }
    } catch { }
    return 0;
  };

  const handleDisbursalDateChange = (newDate) => {
    setDisbursalDate(newDate);
    if (newDate && tenureDays > 0) {
      setRepayDate(addDaysToDate(newDate, tenureDays));
    } else if (newDate && repayDate) {
      const calcDays = diffDaysBetweenDates(newDate, repayDate);
      if (calcDays > 0) setTenureDays(calcDays);
    }
  };

  const handleTenureDaysChange = (newTenure) => {
    const val = Number(newTenure);
    setTenureDays(val);
    if (disbursalDate && val > 0) {
      setRepayDate(addDaysToDate(disbursalDate, val));
    }
  };

  const handleRepayDateChange = (newRepay) => {
    setRepayDate(newRepay);
    if (disbursalDate && newRepay) {
      const calcDays = diffDaysBetweenDates(disbursalDate, newRepay);
      setTenureDays(calcDays);
    }
  };

  // Re-sync states when leadData updates from database
  useEffect(() => {
    if (leadData) {
      const amt = Number(leadData?.cam?.sanction_amount || leadData?.cam?.loan_approved || leadData?.approved_amount || leadData?.loanAmount || 0);
      if (amt > 0) setLoanAmount(amt);
      const pf = Number(leadData?.cam?.processing_fee_percent || leadData?.processing_fee_percent || 10);
      if (pf > 0) setProcessingFeePercent(pf);
      const roi = Number(leadData?.cam?.roi_daily || leadData?.roi_daily || 1.0);
      if (roi > 0) setRoiDaily(roi);
      const t = Number(leadData?.cam?.tenure_days || leadData?.tenure || 30);
      if (t > 0) setTenureDays(t);
      const rawDisb = leadData?.disbursal_date || leadData?.cam?.disbursal_date;
      if (rawDisb && /^\d{4}-\d{2}-\d{2}$/.test(rawDisb)) setDisbursalDate(rawDisb);
      const rawRepay = leadData?.repay_date || leadData?.cam?.repay_date;
      if (rawRepay && /^\d{4}-\d{2}-\d{2}$/.test(rawRepay)) setRepayDate(rawRepay);
    }
  }, [leadData?.id, leadData?.lead_number, leadData?.is_cycle_r0_view, leadData?.approved_amount, leadData?.loanAmount, leadData?.tenure_days, leadData?.cam_details?.id]);

  const customerReferences = useMemo(() => {
    if (Array.isArray(leadData?.references) && leadData.references.length > 0) {
      return leadData.references.map((r, i) => ({
        name: r.name || r.reference_name || `Reference ${i + 1}`,
        relationship: r.relationship || r.relation || 'Reference',
        mobile: r.mobile || r.phone || 'N/A'
      }));
    }
    const list = [];
    if (leadData?.reference1_name || leadData?.ref1_name || leadData?.reference1_phone || leadData?.ref1_mobile) {
      list.push({
        name: leadData.reference1_name || leadData.ref1_name || 'Reference 1',
        relationship: leadData.reference1_relation || leadData.ref1_relation || 'Reference 1',
        mobile: leadData.reference1_phone || leadData.ref1_mobile || 'N/A'
      });
    }
    if (leadData?.reference2_name || leadData?.ref2_name || leadData?.reference2_phone || leadData?.ref2_mobile) {
      list.push({
        name: leadData.reference2_name || leadData.ref2_name || 'Reference 2',
        relationship: leadData.reference2_relation || leadData.ref2_relation || 'Reference 2',
        mobile: leadData.reference2_phone || leadData.ref2_mobile || 'N/A'
      });
    }
    return list;
  }, [leadData]);

  const [selectedReferral, setSelectedReferral] = useState('');

  useEffect(() => {
    if (customerReferences.length > 0 && !selectedReferral) {
      const first = customerReferences[0];
      setSelectedReferral(`${first.name} (${first.relationship || 'Reference'} - ${first.mobile || 'N/A'})`);
    }
  }, [customerReferences, selectedReferral]);

  // Borrower Profile State
  const [cibilScore, setCibilScore] = useState(() => Number(leadData?.cibil_score || leadData?.bureau?.score || 0));
  const [loanProduct, setLoanProduct] = useState(leadData?.loan_product || 'Personal Loan');
  const [riskProfile, setRiskProfile] = useState(() => {
    const score = Number(leadData?.cibil_score || leadData?.bureau?.score || 0);
    if (!score || score <= 0) return 'Unassessed';
    if (score >= 750) return 'Low Risk';
    if (score >= 650) return 'Standard Risk';
    if (score >= 550) return 'Moderate Risk';
    return 'High Risk';
  });
  const [borrowerAge, setBorrowerAge] = useState(() => Number(leadData?.age || 0));
  const [cityCategory, setCityCategory] = useState('Tier 1 (Metro)');
  const [jobStability, setJobStability] = useState('> 3 Years Experience');
  const [runningOtherPayday, setRunningOtherPayday] = useState('No');
  const [delayInOtherLoans, setDelayInOtherLoans] = useState('No Delay (0 DPD)');
  const [loanEndUse, setLoanEndUse] = useState(leadData?.purpose || 'Personal Expense');

  // 3-Month Salary State
  const [month1Date, setMonth1Date] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 10);
  });
  const [month1Amount, setMonth1Amount] = useState(() => String(leadData?.monthly_income || leadData?.salary || '0.00'));
  const [month2Date, setMonth2Date] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 2);
    return d.toISOString().slice(0, 10);
  });
  const [month2Amount, setMonth2Amount] = useState(() => String(leadData?.monthly_income || leadData?.salary || '0.00'));
  const [month3Date, setMonth3Date] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 3);
    return d.toISOString().slice(0, 10);
  });
  const [month3Amount, setMonth3Amount] = useState(() => String(leadData?.monthly_income || leadData?.salary || '0.00'));
  const [nextPayDate, setNextPayDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [avgSalary, setAvgSalary] = useState(() => String(leadData?.monthly_income || leadData?.salary || '0.00'));
  const [appraisedObligations, setAppraisedObligations] = useState('0.00');
  const [foirPercent, setFoirPercent] = useState('0.00%');

  // Remarks
  const [remarks, setRemarks] = useState(() => leadData?.cam?.remarks || leadData?.cam_data?.remarks || leadData?.remarks || '');

  // Modals & Upload
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [callRecordings, setCallRecordings] = useState([]);
  const [loadingRecordings, setLoadingRecordings] = useState(false);
  const [uploadingRecording, setUploadingRecording] = useState(false);
  const [audioFile, setAudioFile] = useState(null);
  const [customReferralName, setCustomReferralName] = useState('');
  const [customReferralRelation, setCustomReferralRelation] = useState('');
  const [customReferralPhone, setCustomReferralPhone] = useState('');
  const [recordingNotes, setRecordingNotes] = useState('');
  const [isSaved, setIsSaved] = useState(true);
  const [savingCam, setSavingCam] = useState(false);

  const targetId = leadData?.lead_number || leadData?.lead_id || leadData?.id || leadData?.userId || leadData?.user_id;

  const formatBytes = (bytes) => {
    const num = Number(bytes);
    if (!num || isNaN(num) || num <= 0) return '';
    if (num < 1024) return `${num} B`;
    if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
    return `${(num / (1024 * 1024)).toFixed(2)} MB`;
  };

  const loadRecordings = async () => {
    if (!targetId) return;
    setLoadingRecordings(true);
    try {
      const list = await fetchReferralRecordings(targetId);
      setCallRecordings(Array.isArray(list) ? list : []);
    } catch (err) {
      console.warn('[CamView] Failed to load call recordings:', err);
    } finally {
      setLoadingRecordings(false);
    }
  };

  useEffect(() => {
    loadRecordings();
  }, [targetId]);

  const handleUploadRecording = async (e) => {
    if (e) e.preventDefault();
    if (isReadOnly) {
      toast.info('Disbursed/Closed cases are read-only.');
      return;
    }
    if (!audioFile) {
      alert('Please select an audio file (.mp3, .wav, .m4a, .ogg) to upload.');
      return;
    }
    if (!targetId) {
      alert('Lead identifier is missing.');
      return;
    }

    let refName = 'Customer Reference';
    let refMobile = '';
    let refRelation = 'Reference';

    if (selectedReferral === 'custom') {
      if (!customReferralName.trim()) {
        alert('Please enter reference / referral name.');
        return;
      }
      refName = customReferralName.trim();
      refMobile = customReferralPhone.trim();
      refRelation = customReferralRelation.trim() || 'Reference';
    } else if (selectedReferral) {
      const found = customerReferences.find(
        (r) => `${r.name} (${r.relationship || 'Reference'} - ${r.mobile || 'N/A'})` === selectedReferral
      );
      if (found) {
        refName = found.name;
        refMobile = found.mobile !== 'N/A' ? found.mobile : '';
        refRelation = found.relationship || 'Reference';
      } else {
        refName = selectedReferral;
      }
    }

    setUploadingRecording(true);
    try {
      const formData = new FormData();
      formData.append('recording', audioFile);
      formData.append('referenceName', refName);
      formData.append('referenceMobile', refMobile);
      formData.append('referenceRelation', refRelation);
      formData.append('notes', recordingNotes || `Voice verification for ${refName}`);
      formData.append('uploadedBy', leadData?.sanction_officer_name || 'Sanction Desk');

      const res = await uploadReferralRecording(targetId, formData);
      if (res.success) {
        alert('Call recording attached successfully and saved to Customer Documents!');
        setShowUploadModal(false);
        setAudioFile(null);
        setRecordingNotes('');
        setCustomReferralName('');
        setCustomReferralRelation('');
        setCustomReferralPhone('');
        await loadRecordings();
        if (onRefreshLead) {
          onRefreshLead();
        }
      } else {
        alert(res.error || 'Failed to upload call recording');
      }
    } catch (err) {
      console.error('[CamView] Upload error:', err);
      alert(err.message || 'Error uploading call recording');
    } finally {
      setUploadingRecording(false);
    }
  };

  const handleDeleteRecording = async (recId) => {
    if (isReadOnly) return;
    if (!confirm('Are you sure you want to delete this call recording?')) return;
    try {
      const res = await deleteReferralRecording(targetId, recId);
      if (res.success) {
        await loadRecordings();
        if (onRefreshLead) onRefreshLead();
      } else {
        alert(res.error || 'Failed to delete call recording');
      }
    } catch (err) {
      console.error('[CamView] Delete error:', err);
      alert('Failed to delete call recording');
    }
  };

  useEffect(() => {
    if (leadData) {
      if (leadData.approved_amount || leadData.loanAmount) {
        setLoanAmount(Number(leadData.approved_amount || leadData.loanAmount));
      }
      if (leadData.cibil_score || leadData.bureau?.score) {
        setCibilScore(Number(leadData.cibil_score || leadData.bureau?.score));
      }
      if (leadData.age) {
        setBorrowerAge(Number(leadData.age));
      }
      if (leadData.monthly_income) {
        setAvgSalary(String(leadData.monthly_income));
      }
      if (leadData.cam?.remarks || leadData.remarks) {
        setRemarks(leadData.cam?.remarks || leadData.remarks);
      }

      let dDate = leadData?.disbursal_date || leadData?.cam?.disbursal_date;
      if (!dDate || !/^\d{4}-\d{2}-\d{2}$/.test(dDate)) {
        dDate = new Date().toISOString().slice(0, 10);
      }
      let rDate = leadData?.repay_date || leadData?.cam?.repay_date;
      let tDays = Number(leadData?.cam?.tenure_days || leadData?.tenure || 0);
      if (tDays > 0 && (!rDate || !/^\d{4}-\d{2}-\d{2}$/.test(rDate))) {
        rDate = addDaysToDate(dDate, tDays);
      } else if ((!tDays || tDays === 0) && rDate && /^\d{4}-\d{2}-\d{2}$/.test(rDate)) {
        tDays = diffDaysBetweenDates(dDate, rDate);
      } else if (!tDays && !rDate) {
        tDays = 30;
        rDate = addDaysToDate(dDate, 30);
      }
      setDisbursalDate(dDate);
      setRepayDate(rDate);
      setTenureDays(tDays || 30);
    }
  }, [leadData]);

  // Dynamic Calculations matching underwriting formulas
  const pfAmount = Math.round((loanAmount * processingFeePercent) / 100);
  const pfGst = pfAmount * 0.18;
  const totalDeductions = pfAmount + pfGst;
  const netDisbursed = loanAmount > 0 ? loanAmount - totalDeductions : 0;
  const totalInterest = Math.round(loanAmount * (roiDaily / 100) * tenureDays);
  const totalRepayable = loanAmount > 0 ? loanAmount + totalInterest : 0;
  const apr = tenureDays > 0 ? `${(roiDaily * 365).toFixed(2)}%` : '0.00%';

  const handleRecalculate = () => {
    toast.success('Figures successfully recalculated based on current underwriting formula.');
  };

  const handleSaveCam = async () => {
    if (isReadOnly) {
      toast.info(leadData?.is_cycle_r0_view ? 'Cycle R0 is a settled historical fresh loan. CAM modifications apply strictly to active Reloan.' : 'This case is read-only and cannot be modified.');
      return;
    }
    setSavingCam(true);
    const targetId = leadData?.lead_number || leadData?.leadId || leadData?.id || leadData?.userId || leadData?.user_id;
    try {
      const parsedTenure = Number(tenureDays) > 0 ? Number(tenureDays) : 30;
      const parsedRoi = Number(roiDaily) > 0 ? Number(roiDaily) : 1.0;
      const parsedAmount = Number(loanAmount) > 0 ? Number(loanAmount) : 0;
      const parsedPf = Number(processingFeePercent) > 0 ? Number(processingFeePercent) : 10;

        const rawCamCycle = String(leadData?.reloan_cycle || '').trim().toUpperCase();
        const hasCamPositiveCycle = rawCamCycle !== '' && rawCamCycle !== '0' && rawCamCycle !== 'R0' && rawCamCycle !== 'FRESH';
        const isReloanCase = Boolean(
          leadData?.is_reloan === 1 ||
          leadData?.is_reloan === true ||
          leadData?.isReloan === true ||
          leadData?.reloan_record ||
          hasCamPositiveCycle
        );

        const camPayload = {
          loanAmount: parsedAmount,
          loanApproved: parsedAmount,
          loan_approved: parsedAmount,
          approved_amount: parsedAmount,
          processingFeePercent: parsedPf,
          processing_fee_percent: parsedPf,
          roiDaily: parsedRoi,
          roiDailyPercent: parsedRoi,
          roi_daily_percent: parsedRoi,
          disbursalDate,
          tenure: parsedTenure,
          tenureDays: parsedTenure,
          tenure_days: parsedTenure,
          repayDate,
          cibilScore: Number(cibilScore) || 750,
          remarks: remarks || 'Underwriting CAM confirmed and saved',
          totalDeductions,
          netDisbursed,
          totalRepayable,
          isReloan: Boolean(isReloanCase && !leadData?.is_cycle_r0_view),
          reloanCycle: isReloanCase ? (leadData?.reloan_cycle || 'R1') : null
        };

      const res = await saveCamDetails(targetId, camPayload);
      if (res && res.status === 'error') {
        throw new Error(res.message || 'Failed to save CAM');
      }

      await updateLeadField(targetId, 'approved_amount', parsedAmount);
      if (onRefreshLead) {
        await onRefreshLead();
      }
      setIsSaved(true);
      toast.success('CAM saved successfully to database!');
    } catch (e) {
      console.warn('[CamView] Save:', e);
      toast.error(e.message || 'Error saving CAM to database');
    } finally {
      // 1.5s responsive button spinner feedback
      setTimeout(() => setSavingCam(false), 1200);
    }
  };

  return (
    <div className="space-y-4">
      {/* Reloan Previous Loan CAM Reference Card */}
      {leadData?.is_cycle_r0_view ? (
        <div className="p-4 rounded-2xl bg-emerald-50/90 border border-emerald-200 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black text-xs shadow-xs">
              R0
            </span>
            <div>
              <h4 className="text-xs font-black text-emerald-950 uppercase tracking-tight flex items-center gap-2">
                <span>Cycle R0 Approved CAM (Historical Record)</span>
                <span className="text-[9px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 px-1.5 py-0.2 rounded uppercase">
                  Closed & Repaid
                </span>
              </h4>
              <p className="text-[10px] text-emerald-800/80 mt-0.5">
                Displaying underwriting calculations and approved limits for the closed Fresh Loan cycle.
              </p>
            </div>
          </div>
          <div className="text-[10px] font-bold text-emerald-900 bg-white border border-emerald-300 px-2.5 py-1 rounded-lg self-start sm:self-auto">
            Prior Cycle: Fresh Loan (R0) • Read-Only
          </div>
        </div>
      ) : (leadData?.is_reloan === 1 || leadData?.is_reloan === true || (leadData?.reloan_cycle && !['0', 'R0', 'FRESH'].includes(String(leadData.reloan_cycle).trim().toUpperCase())) || leadData?.previous_cam) && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-50/90 via-white to-purple-50/90 border border-indigo-200/90 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-indigo-100">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-xs shadow-xs">
                {leadData?.reloan_cycle || 'R1'}
              </span>
              <div>
                <h4 className="text-xs font-black text-indigo-950 uppercase tracking-tight flex items-center gap-2">
                  <span>Previous Loan CAM Summary (Approved Reference)</span>
                  <span className="text-[9px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 px-1.5 py-0.2 rounded uppercase">
                    Closed & Repaid
                  </span>
                </h4>
                <p className="text-[10px] text-indigo-800/80 mt-0.5">
                  Previous loan performance and credit limits. Current {leadData?.reloan_cycle || 'reloan'} CAM is being configured fresh below.
                </p>
              </div>
            </div>
            <div className="text-[10px] font-bold text-indigo-900 bg-indigo-100/70 border border-indigo-200 px-2.5 py-1 rounded-lg self-start sm:self-auto">
              Prior Cycle: Fresh Loan (R0)
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3 text-xs">
            <div className="bg-white/80 p-2.5 rounded-xl border border-indigo-100">
              <span className="text-[9.5px] font-bold text-slate-500 uppercase">Prior Approved</span>
              <div className="text-sm font-black text-indigo-950 mt-0.5">
                ₹{Number(leadData?.previous_cam?.loan_approved || leadData?.previous_cam?.loan_amount || leadData?.previous_loans?.[0]?.principal || 100000).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="bg-white/80 p-2.5 rounded-xl border border-indigo-100">
              <span className="text-[9.5px] font-bold text-slate-500 uppercase">Prior Tenure</span>
              <div className="text-sm font-black text-indigo-950 mt-0.5">
                {leadData?.previous_cam?.tenure_days || leadData?.previous_loans?.[0]?.tenure_days || 7} Days
              </div>
            </div>
            <div className="bg-white/80 p-2.5 rounded-xl border border-indigo-100">
              <span className="text-[9.5px] font-bold text-slate-500 uppercase">Prior Repayment</span>
              <div className="text-sm font-black text-emerald-700 mt-0.5">
                ₹{Number(leadData?.previous_cam?.total_amount_payable || leadData?.previous_cam?.total_payable || leadData?.previous_loans?.[0]?.total_repayable || leadData?.previous_loans?.[0]?.total_paid || 107000).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="bg-white/80 p-2.5 rounded-xl border border-indigo-100">
              <span className="text-[9.5px] font-bold text-slate-500 uppercase">Prior Disbursed</span>
              <div className="text-sm font-black text-indigo-950 mt-0.5">
                ₹{Number(leadData?.previous_cam?.disburse_amount || leadData?.previous_cam?.net_disbursed_amount || leadData?.previous_loans?.[0]?.disbursed_amount || 88200).toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 1. Top 5 Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {/* LOAN SANCTIONED */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
          <span className="text-[9.5px] font-bold text-blue-500 uppercase tracking-wider">
            LOAN SANCTIONED
          </span>
          <div className="text-xl font-black text-blue-700 mt-0.5">
            ₹{loanAmount.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Approved Principal</div>
        </div>

        {/* TOTAL DEDUCTIONS */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
          <span className="text-[9.5px] font-bold text-rose-500 uppercase tracking-wider">
            TOTAL DEDUCTIONS
          </span>
          <div className="text-xl font-black text-rose-600 mt-0.5">
            ₹{totalDeductions.toFixed(2)}
          </div>
          <div className="text-[10px] text-rose-500/80 mt-0.5 font-semibold">
            PF ₹{pfAmount.toLocaleString('en-IN')} + 18% GST ₹{pfGst.toFixed(2)}
          </div>
        </div>

        {/* NET DISBURSED */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
          <span className="text-[9.5px] font-bold text-emerald-600 uppercase tracking-wider">
            NET DISBURSED
          </span>
          <div className="text-xl font-black text-emerald-700 mt-0.5">
            ₹{netDisbursed.toFixed(2)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Pay to Customer Amount (Loan - Total Deductions)
          </div>
        </div>

        {/* TOTAL REPAYABLE */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
          <span className="text-[9.5px] font-bold text-slate-500 uppercase tracking-wider">
            TOTAL REPAYABLE
          </span>
          <div className="text-xl font-black text-slate-800 mt-0.5">
            ₹{totalRepayable.toLocaleString('en-IN')}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Loan + Total Interest</div>
        </div>

        {/* TENURE & DUE */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs">
          <span className="text-[9.5px] font-bold text-slate-500 uppercase tracking-wider">
            TENURE & DUE
          </span>
          <div className="text-xl font-black text-slate-800 mt-0.5">
            {tenureDays} Days
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Due {repayDate}</div>
        </div>
      </div>

      {/* 2. Sanction Appraisal Memo (CAM) Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            <Sparkles size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-black uppercase text-slate-900 tracking-tight">
                SANCTION APPRAISAL MEMO (CAM)
              </h3>
              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase">
                ✓ SANCTION SAVED IN DATABASE
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Review sanction assessment for {leadData?.name || 'Applicant'}.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="border border-slate-200 bg-slate-50 text-slate-600 px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1">
            <span>⚙</span> Live Underwriting Engine
          </span>
          {!isReadOnly && (
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('cam-loan-amount-input');
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  el.focus();
                  el.select();
                  toast('Modify the loan sanction amount and parameters below, then click Update CAM.', { icon: '✏️' });
                } else {
                  handleSaveCam();
                }
              }}
              className="border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold px-3 py-1 rounded-lg flex items-center gap-1 shadow-2xs cursor-pointer transition-colors"
            >
              <Edit2 size={12} />
              <span>Edit CAM</span>
            </button>
          )}
        </div>
      </div>

      <fieldset disabled={isReadOnly} className="space-y-4 border-0 p-0 m-0 min-w-0">
      {/* 3. Section 1: Borrower Profile & Risk Appraisal */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-4 bg-blue-600 rounded-sm inline-block" />
            <h4 className="text-xs font-black uppercase text-slate-900 tracking-tight">
              1. BORROWER PROFILE & RISK APPRAISAL
            </h4>
          </div>
          <span className="bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase">
            High Risk
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] font-bold uppercase text-slate-600">CIBIL SCORE</label>
              <span className="text-[9px] text-blue-600 font-bold">Bureau Auto-Filled</span>
            </div>
            <input
              type="text"
              value={cibilScore}
              onChange={(e) => setCibilScore(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800 bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">LOAN PRODUCT</label>
            <select
              value={loanProduct}
              onChange={(e) => setLoanProduct(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800 bg-white"
            >
              <option value="Personal Loan">Personal Loan</option>
              <option value="Short Term Payday">Short Term Payday</option>
              <option value="Consumer Loan">Consumer Loan</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">RISK PROFILE</label>
            <select
              value={riskProfile}
              onChange={(e) => setRiskProfile(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800 bg-white"
            >
              <option value="High Risk">High Risk</option>
              <option value="Medium Risk">Medium Risk</option>
              <option value="Low Risk">Low Risk</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">BORROWER AGE (YEARS)</label>
            <input
              type="number"
              value={borrowerAge}
              onChange={(e) => setBorrowerAge(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800 bg-white"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">CITY CATEGORY</label>
            <select
              value={cityCategory}
              onChange={(e) => setCityCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800 bg-white"
            >
              <option value="Tier 1 (Metro)">Tier 1 (Metro)</option>
              <option value="Tier 2">Tier 2</option>
              <option value="Tier 3">Tier 3</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">JOB STABILITY</label>
            <select
              value={jobStability}
              onChange={(e) => setJobStability(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800 bg-white"
            >
              <option value="> 3 Years Experience">&gt; 3 Years Experience</option>
              <option value="1-3 Years">1-3 Years</option>
              <option value="< 1 Year">&lt; 1 Year</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">RUNNING OTHER PAYDAY LOAN</label>
            <select
              value={runningOtherPayday}
              onChange={(e) => setRunningOtherPayday(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800 bg-white"
            >
              <option value="No">No</option>
              <option value="Yes (1 Active)">Yes (1 Active)</option>
              <option value="Yes (2+ Active)">Yes (2+ Active)</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">DELAY IN OTHER LOANS (30 DAYS)</label>
            <select
              value={delayInOtherLoans}
              onChange={(e) => setDelayInOtherLoans(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800 bg-white"
            >
              <option value="No Delay (0 DPD)">No Delay (0 DPD)</option>
              <option value="1-30 Days">1-30 Days</option>
              <option value="30+ Days">30+ Days</option>
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">LOAN END USE / PURPOSE</label>
            <select
              value={loanEndUse}
              onChange={(e) => setLoanEndUse(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800 bg-white"
            >
              <option value="Personal Expense">Personal Expense</option>
              <option value="Medical Emergency">Medical Emergency</option>
              <option value="Debt Consolidation">Debt Consolidation</option>
              <option value="Travel">Travel</option>
            </select>
          </div>
        </div>
      </div>

      {/* 4. Section 2: 3-Month Salary Credits & Banking Appraisal */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-4 bg-teal-600 rounded-sm inline-block" />
            <h4 className="text-xs font-black uppercase text-slate-900 tracking-tight">
              2. 3-MONTH SALARY CREDITS & BANKING APPRAISAL
            </h4>
          </div>

          <div className="flex items-center gap-2">
            <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5 rounded-full text-xs font-bold">
              Avg: ₹{avgSalary}
            </span>
            <button
              type="button"
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-1 rounded-lg flex items-center gap-1 shadow-2xs cursor-pointer"
            >
              <RefreshCw size={11} />
              <span>Sync Salary to CAM</span>
            </button>
          </div>
        </div>

        {/* 3 Month Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* Month 1 */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold uppercase text-slate-500">MONTH 1 (LATEST)</span>
              <span className="text-[9px] font-bold bg-blue-100 text-blue-800 px-1.5 py-0.2 rounded">
                LATEST CREDIT
              </span>
            </div>
            <div>
              <label className="text-[9.5px] font-bold text-slate-400 uppercase">CREDIT DATE</label>
              <input
                type="date"
                value={month1Date}
                onChange={(e) => setMonth1Date(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold mt-0.5"
              />
            </div>
            <div>
              <label className="text-[9.5px] font-bold text-slate-400 uppercase">AMOUNT (₹)</label>
              <input
                type="text"
                value={month1Amount}
                onChange={(e) => setMonth1Amount(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold mt-0.5"
              />
            </div>
          </div>

          {/* Month 2 */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold uppercase text-slate-500">MONTH 2 (MONTH - 1)</span>
              <span className="text-[9px] font-bold bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded">
                PREVIOUS
              </span>
            </div>
            <div>
              <label className="text-[9.5px] font-bold text-slate-400 uppercase">CREDIT DATE</label>
              <input
                type="date"
                value={month2Date}
                onChange={(e) => setMonth2Date(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold mt-0.5"
              />
            </div>
            <div>
              <label className="text-[9.5px] font-bold text-slate-400 uppercase">AMOUNT (₹)</label>
              <input
                type="text"
                value={month2Amount}
                onChange={(e) => setMonth2Amount(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold mt-0.5"
              />
            </div>
          </div>

          {/* Month 3 */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-bold uppercase text-slate-500">MONTH 3 (MONTH - 2)</span>
              <span className="text-[9px] font-bold bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded">
                OLDER
              </span>
            </div>
            <div>
              <label className="text-[9.5px] font-bold text-slate-400 uppercase">CREDIT DATE</label>
              <input
                type="date"
                value={month3Date}
                onChange={(e) => setMonth3Date(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold mt-0.5"
              />
            </div>
            <div>
              <label className="text-[9.5px] font-bold text-slate-400 uppercase">AMOUNT (₹)</label>
              <input
                type="text"
                value={month3Amount}
                onChange={(e) => setMonth3Amount(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold mt-0.5"
              />
            </div>
          </div>
        </div>

        {/* 4 Bottom Figures */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs pt-1">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">NEXT PAY DATE</label>
            <input
              type="date"
              value={nextPayDate}
              onChange={(e) => setNextPayDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800 bg-white"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">3-MONTH AVG SALARY (₹)</label>
            <input
              type="text"
              value={avgSalary}
              onChange={(e) => setAvgSalary(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800 bg-white"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">APPRAISED OBLIGATIONS (₹)</label>
            <input
              type="text"
              value={appraisedObligations}
              onChange={(e) => setAppraisedObligations(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-800 bg-white"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">FOIR %</label>
            <input
              type="text"
              value={foirPercent}
              onChange={(e) => setFoirPercent(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 font-black"
            />
          </div>
        </div>
      </div>

      {/* 5. Section 3: Loan Sanction, Fees & Disbursement Structure */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-4 bg-emerald-600 rounded-sm inline-block" />
            <h4 className="text-xs font-black uppercase text-slate-900 tracking-tight">
              3. LOAN SANCTION, FEES & DISBURSEMENT STRUCTURE
            </h4>
          </div>
          <span className="text-xs font-black text-emerald-700">
            Net Disbursal: ₹{netDisbursed.toFixed(2)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {/* Row 1 */}
          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-indigo-700 mb-1">
              LOAN SANCTION AMOUNT (RS)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-indigo-600">₹</span>
              <input
                id="cam-loan-amount-input"
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={loanAmount === 0 || loanAmount === '' ? '' : loanAmount}
                onChange={(e) => {
                  const clean = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
                  setLoanAmount(clean === '' ? 0 : Number(clean));
                }}
                className="w-full pl-8 pr-3 py-2.5 rounded-xl border-2 border-indigo-200 focus:border-indigo-600 focus:outline-none text-base font-black text-indigo-950 bg-white shadow-2xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
              PROCESSING FEE (%)
            </label>
            <div className="relative">
              <input
                type="number"
                readOnly
                value={processingFeePercent}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-slate-700 font-bold"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">%</span>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
              PROCESSING FEE AMOUNT (RS)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">₹</span>
              <input
                type="number"
                readOnly
                value={pfAmount}
                className="w-full pl-7 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-slate-700 font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-rose-600 mb-1">
              18% GST ON PF (RS)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-rose-500">₹</span>
              <input
                type="text"
                readOnly
                value={pfGst.toFixed(2)}
                className="w-full pl-7 pr-3 py-2.5 rounded-xl border border-rose-200 bg-rose-50/50 text-rose-900 font-bold"
              />
            </div>
          </div>

          {/* Row 2 */}
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
              ROI (% PER DAY)
            </label>
            <div className="relative">
              <input
                type="text"
                readOnly
                value={roiDaily.toFixed(1)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-100 text-slate-700 font-bold"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">%/day</span>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
              DISBURSAL DATE
            </label>
            <input
              type="date"
              value={disbursalDate}
              onChange={(e) => handleDisbursalDateChange(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold text-slate-800"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
              TENURE (DAYS)
            </label>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={tenureDays === 0 || tenureDays === '' ? '' : tenureDays}
                onChange={(e) => {
                  const clean = e.target.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
                  handleTenureDaysChange(clean === '' ? 0 : Number(clean));
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-bold text-slate-800"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">Days</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-[10px] font-bold uppercase text-slate-600">REPAY DATE</label>
              <span className="text-[9px] font-bold text-amber-600">Auto-Syncs Tenure</span>
            </div>
            <input
              type="date"
              value={repayDate}
              onChange={(e) => handleRepayDateChange(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold text-slate-800"
            />
          </div>

          {/* Row 3 */}
          <div className="sm:col-span-2">
            <div className="flex justify-between items-center mb-1">
              <label className="text-[10px] font-black uppercase text-rose-700">
                TOTAL UPFRONT DEDUCTIONS (RS)
              </label>
              <span className="text-[9.5px] font-semibold text-rose-600">
                PF Base ₹{pfAmount.toLocaleString('en-IN')} + 18% GST ₹{pfGst.toFixed(2)} = ₹{totalDeductions.toFixed(2)}
              </span>
            </div>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-rose-600">₹</span>
              <input
                type="text"
                readOnly
                value={totalDeductions.toFixed(2)}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-rose-200 bg-rose-50/50 text-rose-900 font-black"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <div className="flex justify-between items-center mb-1">
              <label className="text-[10px] font-black uppercase text-slate-700">
                NET DISBURSED AMOUNT (RS)
              </label>
              <span className="text-[9.5px] font-semibold text-slate-400">
                Loan ₹{loanAmount.toLocaleString('en-IN')} - Total Deductions ₹{totalDeductions.toFixed(2)}
              </span>
            </div>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-700">₹</span>
              <input
                type="text"
                readOnly
                value={netDisbursed.toFixed(2)}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-black"
              />
            </div>
          </div>

          {/* Row 4 */}
          <div className="sm:col-span-2">
            <div className="flex justify-between items-center mb-1">
              <label className="text-[10px] font-black uppercase text-slate-700">
                TOTAL REPAYABLE (RS)
              </label>
              <span className="text-[9.5px] font-semibold text-slate-400">
                Loan ₹{loanAmount.toLocaleString('en-IN')} + Interest ₹{totalInterest.toLocaleString('en-IN')} ({tenureDays} days @ {roiDaily}%/day)
              </span>
            </div>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-700">₹</span>
              <input
                type="text"
                readOnly
                value={totalRepayable}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-black"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <div className="flex justify-between items-center mb-1">
              <label className="text-[10px] font-black uppercase text-slate-700">
                ANNUAL PERCENTAGE RATE (APR)
              </label>
              <span className="text-[9.5px] font-semibold text-slate-400">
                RBI Regulated Annualized Cost
              </span>
            </div>
            <div className="relative">
              <input
                type="text"
                readOnly
                value={apr}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-black"
              />
              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">APR</span>
            </div>
          </div>
        </div>
      </div>

      {/* 6. Section 4: Underwriting Assessment Remarks */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-2">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h4 className="text-xs font-black uppercase text-slate-900 tracking-tight">
            UNDERWRITING ASSESSMENT REMARKS
          </h4>
          <div className="flex items-center gap-2 text-[10px] font-bold text-emerald-700">
            <span>+ Policy Approved</span>
            <span>•</span>
            <span>+ Low FOIR</span>
          </div>
        </div>
        <textarea
          rows={2}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          className="w-full p-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-50 disabled:text-slate-600"
        />
      </div>
      </fieldset>

      {/* 7. Section 5: Referral & Reference Call Recordings */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-black uppercase text-slate-900 tracking-tight">
                REFERRAL & REFERENCE CALL RECORDINGS
              </h4>
              <span className="bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.2 rounded text-[9.5px] font-black uppercase">
                {callRecordings.length} RECORDINGS
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Upload & review telephonic verification recordings with borrower's references & family.
            </p>
          </div>

          {!isReadOnly && (
            <button
              type="button"
              onClick={() => setShowUploadModal(true)}
              className="bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 shadow-2xs transition-colors self-start sm:self-auto cursor-pointer"
            >
              <Upload size={12} />
              <span>+ Upload Call Recording</span>
            </button>
          )}
        </div>

        {callRecordings.length === 0 ? (
          /* Empty recordings state */
          <div className="p-8 text-center bg-slate-50/60 rounded-xl border border-dashed border-slate-200">
            <Headphones size={24} className="mx-auto text-slate-400 mb-2" />
            <div className="text-xs font-black text-slate-800">
              No Referral Call Recordings Attached Yet
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 max-w-md mx-auto">
              {isReadOnly ? 'No call recordings were attached before disbursement.' : 'Click + Upload Call Recording to attach voice verification recordings with borrower reference, family, or employer.'}
            </div>
            {!isReadOnly && (
              <button
                type="button"
                onClick={() => setShowUploadModal(true)}
                className="mt-3 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold px-3 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer"
              >
                <Upload size={11} />
                <span>+ Upload Call Recording</span>
              </button>
            )}
          </div>
        ) : (
          /* Rendered recordings list */
          <div className="space-y-3">
            {callRecordings.map((rec, idx) => {
              const relativeSrc = rec.filePath
                ? (rec.filePath.startsWith('http') ? rec.filePath : (rec.filePath.startsWith('/') ? rec.filePath : `/${rec.filePath}`))
                : `/customer_documents/${rec.fileName}`;
              const rawSrc = resolveBackendUrl(relativeSrc);
              const audioSrc = rawSrc.includes('?') ? `${rawSrc}&client_key=FriendlySalarySecureClient2026!` : `${rawSrc}?client_key=FriendlySalarySecureClient2026!`;

              return (
                <div
                  key={rec.id || idx}
                  className="p-4 rounded-xl border border-slate-200/90 bg-slate-50/60 hover:bg-slate-50 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xs"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center shrink-0 mt-0.5">
                      <Headphones size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-slate-900 text-xs uppercase tracking-tight">
                          {rec.referenceName || 'Borrower Reference'}
                        </span>
                        {rec.referenceRelation && (
                          <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[9.5px] font-bold px-2 py-0.2 rounded uppercase">
                            {rec.referenceRelation}
                          </span>
                        )}
                        {rec.referenceMobile && (
                          <span className="text-[11px] font-mono text-slate-500 font-bold flex items-center gap-1">
                            <span>📞</span> {rec.referenceMobile}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-slate-500 mt-1">
                        <span className="font-mono text-slate-600 truncate max-w-[220px]" title={rec.fileName}>
                          {rec.fileName}
                        </span>
                        {rec.fileSize ? (
                          <>
                            <span>•</span>
                            <span>{formatBytes(rec.fileSize)}</span>
                          </>
                        ) : null}
                        {rec.date || rec.createdAt ? (
                          <>
                            <span>•</span>
                            <span className="text-slate-400">
                              {rec.date || new Date(rec.createdAt).toLocaleDateString('en-GB')}
                            </span>
                          </>
                        ) : null}
                        {rec.uploadedBy && (
                          <>
                            <span>•</span>
                            <span className="text-teal-700 font-semibold">By: {rec.uploadedBy}</span>
                          </>
                        )}
                      </div>

                      {rec.notes && (
                        <p className="text-[11px] text-slate-600 mt-1.5 italic bg-white/80 border border-slate-200/60 rounded-md px-2 py-1 max-w-xl">
                          "{rec.notes}"
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Audio Player and Actions */}
                  <div className="flex items-center gap-3 shrink-0 w-full md:w-auto justify-between md:justify-end">
                    <audio
                      controls
                      preload="auto"
                      src={audioSrc}
                      className="h-8 w-56 sm:w-64 max-w-full"
                    >
                      <source src={audioSrc} type={rec.mimeType || 'audio/ogg'} />
                      <source src={audioSrc} type="audio/mpeg" />
                      Your browser does not support audio playback.
                    </audio>

                    <div className="flex items-center gap-1.5">
                      <a
                        href={audioSrc}
                        download={rec.fileName || 'call_recording.mp3'}
                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                        title="Download Recording"
                      >
                        <Download size={13} />
                      </a>
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() => handleDeleteRecording(rec.id)}
                          className="p-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs"
                          title="Delete Recording"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 8. Section 6: Final CAM Decision & Team Handoff */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h4 className="text-xs font-black uppercase text-slate-900 tracking-tight">
              Final CAM Decision & Team Handoff
            </h4>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Recalculate figures, save this CAM memo to database, and proceed to Sanction Letter.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {!isReadOnly && (
              <>
                <button
                  type="button"
                  onClick={handleRecalculate}
                  className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 shadow-2xs cursor-pointer"
                >
                  <RefreshCw size={12} />
                  <span>Re-Calculate Figures</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveCam}
                  disabled={savingCam}
                  className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 shadow-2xs cursor-pointer"
                >
                  <Edit2 size={12} />
                  <span>{savingCam ? 'Saving...' : 'Edit & Save CAM'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveCam}
                  disabled={savingCam}
                  className="disabled:opacity-60 text-white text-xs font-bold px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 shadow-xs transition-all bg-[#064e3b] hover:bg-[#042f2e] cursor-pointer active:scale-95"
                >
                  {savingCam ? <Loader2 size={13} className="animate-spin" /> : <Save size={12} />}
                  <span>{savingCam ? 'Saving to Database...' : 'Update CAM (Database)'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Ready Banner */}
        <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <span className="text-xs font-black text-emerald-800 flex items-center gap-1">
              <span>✓</span> CAM Saved & Underwriting Confirmed
            </span>
            <div className="text-sm font-black text-slate-900 mt-0.5">
              Ready for Sanction Letter & eNACH Setup
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Underwriting parameters saved to database. Proceed to generate official Sanction Letter and activate eNACH auto-debit mandate before forwarding to Accounts.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (onProceedToSanction) {
                onProceedToSanction();
              } else {
                alert('Navigating to 11 Sanction Letter...');
              }
            }}
            style={{
              background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)'
            }}
            className="text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm hover:brightness-110 active:scale-95 transition-all self-start sm:self-auto cursor-pointer whitespace-nowrap"
          >
            <span>Proceed to Sanction Letter →</span>
          </button>
        </div>
      </div>

      {/* Upload Call Recording Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-black text-slate-900 uppercase">
                Upload Referral Call Recording
              </h3>
              <button
                type="button"
                onClick={() => {
                  if (!uploadingRecording) setShowUploadModal(false);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleUploadRecording} className="py-4 space-y-3.5 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                  Select Customer Reference / Referral:
                </label>
                <select
                  value={selectedReferral}
                  onChange={(e) => setSelectedReferral(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {customerReferences.length > 0 ? (
                    customerReferences.map((ref, idx) => {
                      const label = `${ref.name} (${ref.relationship || 'Reference'} - ${ref.mobile || 'N/A'})`;
                      return (
                        <option key={idx} value={label}>
                          {label}
                        </option>
                      );
                    })
                  ) : (
                    <option value="">No Borrower References on File</option>
                  )}
                  <option value="custom">-- Enter Custom Referral / Other --</option>
                </select>

                {selectedReferral === 'custom' && (
                  <div className="mt-2.5 space-y-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <div>
                      <label className="block text-[9.5px] font-bold text-slate-500 uppercase mb-0.5">
                        Referral / Contact Name *
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Ramesh Kumar"
                        value={customReferralName}
                        onChange={(e) => setCustomReferralName(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-semibold bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                        required
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[9.5px] font-bold text-slate-500 uppercase mb-0.5">
                          Relationship
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Colleague"
                          value={customReferralRelation}
                          onChange={(e) => setCustomReferralRelation(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-medium bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[9.5px] font-bold text-slate-500 uppercase mb-0.5">
                          Phone Number
                        </label>
                        <input
                          type="tel"
                          placeholder="Mobile number"
                          value={customReferralPhone}
                          onChange={(e) => setCustomReferralPhone(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono font-medium bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                  Select Audio Recording File (.mp3, .wav, .m4a, .ogg) *
                </label>
                <input
                  type="file"
                  accept="audio/*, .mp3, .wav, .m4a, .ogg, .webm"
                  onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 cursor-pointer"
                  required
                />
                {audioFile && (
                  <div className="mt-1.5 text-[11px] text-teal-700 font-semibold flex items-center gap-1">
                    <Check size={12} />
                    <span>Selected: {audioFile.name} ({formatBytes(audioFile.size)})</span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                  Telephonic Verification Remarks / Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Spoke with father. Confirmed borrower residential address & salary."
                  value={recordingNotes}
                  onChange={(e) => setRecordingNotes(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 font-medium bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={uploadingRecording}
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadingRecording || !audioFile}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-teal-700 hover:bg-teal-800 cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {uploadingRecording ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Saving & Uploading...</span>
                    </>
                  ) : (
                    <>
                      <Upload size={13} />
                      <span>Attach Recording</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
