const fs = require('fs');

let content = fs.readFileSync('client/src/components/ApplicationDetailView.jsx', 'utf8');

// The single authoritative followup handler block to place before InfoRow
const followupHandlerBlock = `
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
      const scheduledDate = new Date(followupTime);
      const res = await api.post(\`/leads/\${targetId}/followups\`, {
        followup_time: scheduledDate.toISOString(),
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
          message: \`Follow-up set for \${new Date(followupTime).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}: \${finalPurpose}. Alarm will sound at scheduled time.\`,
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

// Remove all occurrences of handleScheduleFollowup + handleCompleteFollowup
const regex = /\s*\/\/\s*Schedule Follow-Up & Callback Alarm[\s\S]*?\/\/ Mark Follow-up Completed[\s\S]*?window\.dispatchEvent\(new CustomEvent\('credit:followup-updated'\)\);\s*\}\s*catch\s*\(err\)\s*\{\s*handleActionToast\('Failed to update follow-up',\s*true\);\s*\}\s*\};/g;

content = content.replace(regex, '');

// Now insert exactly once before InfoRow
const targetInfoRow = '  // Helper component for table row with edit pencil\n  const InfoRow =';
if (content.includes(targetInfoRow)) {
  content = content.replace(targetInfoRow, followupHandlerBlock + '\n' + targetInfoRow);
  console.log('Successfully inserted clean followup handlers before InfoRow');
} else {
  console.error('Target InfoRow not found!');
}

fs.writeFileSync('client/src/components/ApplicationDetailView.jsx', content, 'utf8');
console.log('ApplicationDetailView.jsx saved');
