import fs from 'fs';

let content = fs.readFileSync('client/src/components/ApplicationDetailView.jsx', 'utf8');

// Remove all occurrences of the block
const pattern = /\n\s*\/\/ Schedule Follow-Up & Callback Alarm[\s\S]*?handleCompleteFollowup = async \(followupId\) => \{[\s\S]*?\n  \};\n/g;
content = content.replace(pattern, '');

// Now insert it cleanly ONCE right after handleHoldSubmit's closing brace
const holdSubmitEnd = '  const handleHoldSubmit = async () => {';
const idx = content.indexOf(holdSubmitEnd);
if (idx !== -1) {
  const nextFinally = content.indexOf('setActionLoading(false);\n    }\n  };', idx);
  if (nextFinally !== -1) {
    const insertPos = nextFinally + 'setActionLoading(false);\n    }\n  };'.length;
    const block = `

  // Schedule Follow-Up & Callback Alarm
  const handleScheduleFollowup = async (e) => {
    e?.preventDefault();
    if (!followupTime) {
      handleActionToast('Please select a valid follow-up date and time.', true);
      return;
    }
    const finalPurpose =
      followupPurpose === 'Custom Reason / Other (Specify below)'
        ? (followupCustomReason.trim() || 'Custom Follow-up')
        : followupPurpose;

    if (!followupRemarks.trim()) {
      handleActionToast('Please enter follow-up remarks/notes.', true);
      return;
    }

    setFollowupSubmitting(true);
    try {
      const targetId = app.dbId || rawLead.id || app.id;
      const res = await api.post(\`/leads/\${targetId}/followups\`, {
        followup_time: followupTime,
        purpose: finalPurpose,
        remarks: followupRemarks.trim(),
        priority: followupPriority,
      });

      if (res.data?.success) {
        playNotificationSound('success');
        showToast({
          title: 'Follow-Up Scheduled Successfully',
          badge: 'ALARM SET',
          badgeClass: 'bg-teal-400/30 text-teal-100 border-teal-300/30',
          icon: '⏰',
          gradient: 'from-[#064E3B] to-[#047857]',
          border: 'border-emerald-400/40',
          message: \`Follow-up set for \${new Date(followupTime).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}: \${finalPurpose}.\`,
        });
        setShowFollowupModal(false);
        setFollowupRemarks('');
        setFollowupCustomReason('');
        fetchSingleLead();
        window.dispatchEvent(new CustomEvent('credit:followup-updated'));
      } else {
        handleActionToast(res.data?.message || 'Failed to schedule follow-up', true);
      }
    } catch (err) {
      handleActionToast(err.response?.data?.message || 'Failed to schedule follow-up', true);
    } finally {
      setFollowupSubmitting(false);
    }
  };

  // Mark Follow-up Completed
  const handleCompleteFollowup = async (followupId) => {
    try {
      await api.patch(\`/leads/followups/\${followupId}\`, {
        status: 'COMPLETED',
        remarks: 'Marked completed by credit officer',
      });
      playNotificationSound('success');
      handleActionToast('Follow-up marked as completed!');
      fetchSingleLead();
      window.dispatchEvent(new CustomEvent('credit:followup-updated'));
    } catch (err) {
      handleActionToast('Failed to update follow-up', true);
    }
  };
`;
    content = content.slice(0, insertPos) + block + content.slice(insertPos);
    fs.writeFileSync('client/src/components/ApplicationDetailView.jsx', content, 'utf8');
    console.log('Successfully cleaned up and inserted ONCE!');
  } else {
    console.log('Could not find nextFinally');
  }
} else {
  console.log('Could not find holdSubmitEnd');
}
