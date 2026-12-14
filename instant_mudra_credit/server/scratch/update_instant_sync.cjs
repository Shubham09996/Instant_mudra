const fs = require('fs');

let file = fs.readFileSync('client/src/components/ApplicationDetailView.jsx', 'utf8');

// 1. Add currentStatus state
const targetState = '  const [loadingDetail, setLoadingDetail] = useState(false);';
const replaceState = `  const [loadingDetail, setLoadingDetail] = useState(false);
  const [currentStatus, setCurrentStatus] = useState(application?.status || null);

  useEffect(() => {
    if (application?.status) {
      setCurrentStatus(application.status);
    }
  }, [application?.status, application?.id, application?.dbId]);`;

if (file.includes(targetState) && !file.includes('const [currentStatus, setCurrentStatus]')) {
  file = file.replace(targetState, replaceState);
  console.log('Added currentStatus state');
}

// 2. Update fetchSingleLead to update currentStatus immediately
const targetFetch = `      if (res.data?.success && res.data?.data) {
        setLiveDetail(res.data.data);
      }`;
const replaceFetch = `      if (res.data?.success && res.data?.data) {
        setLiveDetail(res.data.data);
        const freshStatus = res.data.data?.lead?.status || res.data.data?.rawLead?.status;
        if (freshStatus) {
          setCurrentStatus(freshStatus);
        }
      }`;

if (file.includes(targetFetch)) {
  file = file.replace(targetFetch, replaceFetch);
  console.log('Updated fetchSingleLead with freshStatus sync');
}

// 3. Update app.status priority
const targetAppStatus = "    status: application?.status || rawLead.status || rawLead.credit_status || 'Sent to Credit',";
const replaceAppStatus = "    status: currentStatus || liveDetail?.lead?.status || rawLead.status || rawLead.credit_status || application?.status || 'Sent to Credit',";

if (file.includes(targetAppStatus)) {
  file = file.replace(targetAppStatus, replaceAppStatus);
  console.log('Updated app.status priority');
}

// 4. Update handleLeadAction to set currentStatus and dispatch credit:lead-updated
const targetActionEnd = `        setShowApproveModal(false);
        logPanelAction({
          leadId: app.dbId || app.id || rawLead.id,
          action,
          remarks: \`[CREDIT] Submitted \${action} decision (New Status: \${newStatus})\`,
          section: 'Decision',
        });
        fetchSingleLead();`;

const replaceActionEnd = `        setShowApproveModal(false);
        const effectiveStatus = newStatus || res.data?.newStatus;
        if (effectiveStatus) setCurrentStatus(effectiveStatus);
        logPanelAction({
          leadId: app.dbId || app.id || rawLead.id,
          action,
          remarks: \`[CREDIT] Submitted \${action} decision (New Status: \${effectiveStatus})\`,
          section: 'Decision',
        });
        window.dispatchEvent(new CustomEvent('credit:lead-updated', { detail: { leadId: app.dbId || app.id || rawLead.id, newStatus: effectiveStatus } }));
        fetchSingleLead();`;

if (file.includes(targetActionEnd)) {
  file = file.replace(targetActionEnd, replaceActionEnd);
  console.log('Updated handleLeadAction with instant dispatch');
}

// 5. Update handleResumeAssessment
const targetResumeEnd = `        logPanelAction({
          leadId: app.dbId || rawLead.id || app.id,
          action: 'RESUME',
          remarks: '[CREDIT] Resumed assessment from hold status',
          section: 'Decision',
        });
        fetchSingleLead();`;

const replaceResumeEnd = `        logPanelAction({
          leadId: app.dbId || rawLead.id || app.id,
          action: 'RESUME',
          remarks: '[CREDIT] Resumed assessment from hold status',
          section: 'Decision',
        });
        setCurrentStatus('SENT_TO_CREDIT');
        window.dispatchEvent(new CustomEvent('credit:lead-updated', { detail: { leadId: app.dbId || rawLead.id || app.id, newStatus: 'SENT_TO_CREDIT' } }));
        fetchSingleLead();`;

if (file.includes(targetResumeEnd)) {
  file = file.replace(targetResumeEnd, replaceResumeEnd);
  console.log('Updated handleResumeAssessment with instant dispatch');
}

// 6. Update handleRejectSubmit
const targetRejectEnd = `        setShowRejectModal(false);
        setRejectReasonCode('');
        setRejectCustomRemarks('');
        fetchSingleLead();`;

const replaceRejectEnd = `        setShowRejectModal(false);
        setRejectReasonCode('');
        setRejectCustomRemarks('');
        const effectiveStatus = rejectType === 'PERMANENT' ? 'PERMANENT_REJECT' : 'REJECTED';
        setCurrentStatus(effectiveStatus);
        window.dispatchEvent(new CustomEvent('credit:lead-updated', { detail: { leadId: app.dbId || app.id || rawLead.id, newStatus: effectiveStatus } }));
        fetchSingleLead();`;

if (file.includes(targetRejectEnd)) {
  file = file.replace(targetRejectEnd, replaceRejectEnd);
  console.log('Updated handleRejectSubmit with instant dispatch');
}

// 7. Update handleHoldSubmit
const targetHoldEnd = `        setShowHoldModal(false);
        setHoldRemarks('');
        fetchSingleLead();`;

const replaceHoldEnd = `        setShowHoldModal(false);
        setHoldRemarks('');
        setCurrentStatus('CREDIT_HOLD');
        window.dispatchEvent(new CustomEvent('credit:lead-updated', { detail: { leadId: app.dbId || app.id || rawLead.id, newStatus: 'CREDIT_HOLD' } }));
        fetchSingleLead();`;

if (file.includes(targetHoldEnd)) {
  file = file.replace(targetHoldEnd, replaceHoldEnd);
  console.log('Updated handleHoldSubmit with instant dispatch');
}

// 8. Update Underwriting Desk conditions to use currentStatus
file = file.replace(/String\(rawLead\?\.status \|\| app\?\.status \|\| ''\)\.toUpperCase\(\)/g, "String(currentStatus || rawLead?.status || app?.status || '').toUpperCase()");

fs.writeFileSync('client/src/components/ApplicationDetailView.jsx', file, 'utf8');
console.log('ApplicationDetailView.jsx updated successfully');
