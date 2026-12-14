import pool from '../src/config/db.js';

async function testFCU() {
  const [leads] = await pool.query(`
    SELECT id, lead_id, user_id, loan_id, status, FC_agent, reviewed_by, field_assigned_to, created_at, updated_at
    FROM leads
    WHERE created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')
    ORDER BY id DESC
  `);

  console.log('Total Leads:', leads.length);

  // kalam leads
  const kalamLeads = leads.filter(l => String(l.FC_agent) === '4' || l.FC_agent === 'Kalam');
  console.log('Kalam Leads Count:', kalamLeads.length);
  const kalamStatuses = {};
  kalamLeads.forEach(l => {
    kalamStatuses[l.status] = (kalamStatuses[l.status] || 0) + 1;
  });
  console.log('Kalam Statuses:', kalamStatuses);

  // Now let's test how tab filtering should work for BOTH tabs and queue:
  // Let's test the categories:
  // 1. Applications (New/Pending FCU check)
  const isApp = (l) => ['Sent to FCU', 'sent_to_fcu', 'NEW_LEAD', 'FCU_PENDING', 'new lead'].includes(l.status) || (l.status === 'New Lead' && (l.FC_agent || l.field_assigned_to));
  // Let's check what statuses are in leads
  console.log('All Statuses in leads:', [...new Set(leads.map(l => l.status))]);

  // Let's categorize all 171 leads:
  // Let's see what each lead's status means in workflow:
  // - Sent to FCU, sent_to_fcu, NEW_LEAD
  // - FCU_HOLD, ON HOLD (with FCU), hold
  // - sent_to_credit, FCU_APPROVED, approved, VIDEO_KYC_APPROVED, VIDEO_KYC_SENT, AGREEMENT_SIGNED, AGREEMENT_SENT, SENT_TO_ACCOUNTS, DISBURSED
  // - Rejected (rejected_by_fcu, REJECTED BY ..., Fraud Blacklisted, Rejected (45-Day Cooling), rejected by telecaller, etc.)
  // - Disbursed: DISBURSED, SENT_TO_ACCOUNTS
  // - Credit: sent_to_credit, credit_hold, etc.

  process.exit(0);
}

testFCU().catch(console.error);
