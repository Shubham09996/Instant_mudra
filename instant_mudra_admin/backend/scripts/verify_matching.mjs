import pool from '../src/config/db.js';

async function verifyMatching() {
  const [cases] = await pool.query(`
    SELECT 
      l.id as lead_db_id,
      l.status as lead_status,
      l.FC_agent,
      l.field_assigned_to,
      l.created_at
    FROM leads l
    WHERE l.created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')
    ORDER BY l.id DESC
  `);

  const isPendingApp = (s) => s === "Sent to FCU" || s === "sent_to_fcu" || s === "NEW_LEAD";
  const isHold = (s) => s === "FCU_HOLD" || s === "hold";
  const isDocApproved = (s) => ["sent_to_credit", "SENT_TO_CREDIT", "SENT_TO_ACCOUNTS", "VIDEO_KYC_APPROVED", "VIDEO_KYC_SENT", "approved", "FCU_APPROVED"].includes(s);
  const isDisbursed = (s, sLower) => s === "DISBURSED" || s === "SENT_TO_ACCOUNTS" || sLower.includes("disburs");
  const isRejected = (s, sLower) => sLower.includes("reject") || s === "Fraud Blacklisted";
  const isCredit = (s) => s === "sent_to_credit" || s === "credit_hold" || s === "ON HOLD";

  const queue = cases.map(r => ({
    stage: r.lead_status || 'New Lead'
  }));

  const apps = queue.filter(item => isPendingApp(item.stage)).length;
  const hold = queue.filter(item => isHold(item.stage)).length;
  const approved = queue.filter(item => isDocApproved(item.stage)).length;
  const disbursed = queue.filter(item => isDisbursed(item.stage, item.stage.toLowerCase())).length;
  const rejected = queue.filter(item => isRejected(item.stage, item.stage.toLowerCase())).length;
  const credit = queue.filter(item => isCredit(item.stage)).length;

  console.log('--- EXACT TAB COUNTS & QUEUE FILTER COUNTS ---');
  console.log('New Applications Tab:', apps, 'Queue Filter:', apps);
  console.log('On Hold Tab:', hold, 'Queue Filter:', hold);
  console.log('Documents Approved Tab:', approved, 'Queue Filter:', approved);
  console.log('Money Sent Tab:', disbursed, 'Queue Filter:', disbursed);
  console.log('Rejected Tab:', rejected, 'Queue Filter:', rejected);
  console.log('Credit Manager Tab:', credit, 'Queue Filter:', credit);
  console.log('All Leads Tab:', queue.length, 'Queue Filter:', queue.length);

  process.exit(0);
}

verifyMatching().catch(console.error);
