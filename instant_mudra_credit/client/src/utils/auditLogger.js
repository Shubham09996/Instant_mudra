import api from '../services/api';

/**
 * Log an audit action / click to panel_logs for a lead
 * @param {Object} params
 * @param {string|number} params.leadId - Lead ID or lead_number
 * @param {string} params.action - Short uppercase action code (e.g. TAB_CLICK, DOC_VIEW, ACTION_CLICK)
 * @param {string} params.remarks - Human-readable message shown in Activity Logs (e.g. "[CREDIT] Tejas Sarang viewed Documents Tab")
 * @param {string} [params.section] - Section name
 * @param {Object|string} [params.details] - Detailed metadata or JSON payload
 */
export async function logPanelAction({
  leadId,
  action = 'CLICK',
  remarks = '',
  section = '',
  details = null,
}) {
  try {
    let currentUser = null;
    try {
      const stored = localStorage.getItem('credit_user');
      if (stored) currentUser = JSON.parse(stored);
    } catch {
      currentUser = null;
    }

    const userName = currentUser?.name || currentUser?.email || 'Credit Officer';
    const userId = currentUser?.id || null;
    const userRole = currentUser?.role || 'CREDIT';

    // Format professional remarks if not provided
    const formattedRemarks =
      remarks || `[CREDIT] ${userName} clicked ${action}${section ? ` in ${section}` : ''}`;

    await api.post('/audit/click', {
      leadId: leadId || null,
      userId,
      userName,
      userRole,
      action,
      eventType: action,
      section,
      remarks: formattedRemarks,
      details: typeof details === 'object' ? details : { section, note: details },
      pageUrl: window.location.href,
    });
  } catch {
    // Non-blocking fire-and-forget
  }
}
