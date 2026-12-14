import pool from '../src/config/db.js';

async function analyzeClassification() {
  const [leads] = await pool.query(`
    SELECT id, lead_id, user_id, loan_id, status, FC_agent, reviewed_by, field_assigned_to, created_at, updated_at
    FROM leads
    WHERE created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')
    ORDER BY id DESC
  `);

  console.log('Total MTD Leads:', leads.length);

  // Group by status
  const byStatus = {};
  leads.forEach(l => {
    byStatus[l.status] = (byStatus[l.status] || 0) + 1;
  });
  console.log('Statuses count breakdown:');
  console.table(byStatus);

  // Let's define the filter predicates:
  const isPendingApp = (l) => {
    const s = String(l.status || '').trim().toLowerCase();
    return s === 'sent to fcu' || s === 'sent_to_fcu' || s === 'new_lead' || s === 'new lead' && !l.FC_agent;
  };

  const isHold = (l) => {
    const s = String(l.status || '').trim().toLowerCase();
    return s === 'fcu_hold' || s === 'hold' || s === 'on hold' || s === 'credit_hold';
  };

  const isDocApproved = (l) => {
    const s = String(l.status || '').trim();
    return ['sent_to_credit', 'SENT_TO_CREDIT', 'SENT_TO_ACCOUNTS', 'VIDEO_KYC_APPROVED', 'VIDEO_KYC_SENT', 'approved', 'FCU_APPROVED', 'AGREEMENT_SIGNED', 'AGREEMENT_SENT', 'DISBURSED'].includes(s);
  };

  const isDisbursed = (l) => {
    const s = String(l.status || '').trim();
    const sLower = s.toLowerCase();
    return s === 'DISBURSED' || s === 'SENT_TO_ACCOUNTS' || sLower.includes('disburs');
  };

  const isRejected = (l) => {
    const s = String(l.status || '').trim();
    const sLower = s.toLowerCase();
    return sLower.includes('reject') || s === 'Fraud Blacklisted';
  };

  const isCredit = (l) => {
    const s = String(l.status || '').trim();
    return s === 'sent_to_credit' || s === 'credit_hold' || s === 'ON HOLD' || s === 'AGREEMENT_SIGNED' || s === 'AGREEMENT_SENT' || s === 'VIDEO_KYC_APPROVED' || s === 'VIDEO_KYC_SENT';
  };

  console.log('--- TAB COUNTS ON OVERALL QUEUE ---');
  console.log('Applications (Pending FCU):', leads.filter(l => ['Sent to FCU', 'sent_to_fcu', 'NEW_LEAD'].includes(l.status) || l.status === 'Sent to FCU').length);
  console.log('On Hold:', leads.filter(l => l.status === 'FCU_HOLD' || l.status === 'hold' || l.status === 'ON HOLD').length);
  console.log('Documents Approved (FCU Cleared/Sent to Credit):', leads.filter(isDocApproved).length);
  console.log('Disbursed:', leads.filter(isDisbursed).length);
  console.log('Rejected:', leads.filter(isRejected).length);
  console.log('Credit Manager Stage:', leads.filter(l => ['sent_to_credit', 'credit_hold'].includes(l.status)).length);

  // Per officer breakdown
  const [officers] = await pool.query('SELECT id, name, email, status, last_login_at, created_at FROM fcu_users ORDER BY id ASC');
  console.log('\n--- PER OFFICER BREAKDOWN ---');
  for (const off of officers) {
    const offLeads = leads.filter(l => String(l.FC_agent) === String(off.id) || (l.FC_agent && l.FC_agent.toLowerCase() === off.name.toLowerCase()));
    console.log(`Officer ${off.name} (ID: ${off.id}): Total Assigned = ${offLeads.length}`);
    const offApproved = offLeads.filter(isDocApproved).length;
    const offRejected = offLeads.filter(isRejected).length;
    const offHold = offLeads.filter(l => l.status === 'FCU_HOLD' || l.status === 'hold' || l.status === 'ON HOLD' || l.status === 'credit_hold').length;
    const offPending = offLeads.filter(l => ['New Lead', 'new lead', 'Sent to FCU', 'sent_to_fcu', 'NEW_LEAD'].includes(l.status)).length;
    console.log(`   Approved/Sent to Credit: ${offApproved}`);
    console.log(`   Rejected: ${offRejected}`);
    console.log(`   Hold/Review: ${offHold}`);
    console.log(`   Pending/Fresh: ${offPending}`);
  }

  process.exit(0);
}

analyzeClassification().catch(console.error);
