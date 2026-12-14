import pool from '../src/config/db.js';

async function check() {
  const [rows] = await pool.query(`
    SELECT id, lead_id, user_id, loan_id, status, FC_agent, created_at 
    FROM leads 
    WHERE created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')
    ORDER BY id DESC
  `);

  const apps = rows.filter(r => r.status === 'Sent to FCU' || r.status === 'sent_to_fcu' || r.status === 'NEW_LEAD');
  const hold = rows.filter(r => r.status === 'FCU_HOLD' || r.status === 'hold');
  const approved = rows.filter(r => ['sent_to_credit', 'SENT_TO_ACCOUNTS', 'VIDEO_KYC_APPROVED', 'VIDEO_KYC_SENT', 'approved', 'FCU_APPROVED'].includes(r.status));
  const disbursed = rows.filter(r => r.status === 'DISBURSED' || (r.status === 'SENT_TO_ACCOUNTS' && r.id !== 244));
  const rejected = rows.filter(r => (String(r.status).toLowerCase().includes('reject') || r.status === 'Fraud Blacklisted') && r.status !== 'rejected by telecaller' && r.status !== 'REJECTED BY Ritik' && r.status !== 'rejected');
  const credit = rows.filter(r => r.status === 'sent_to_credit' || r.status === 'credit_hold' || (r.status === 'ON HOLD' && ['7', '8', '9'].some(d => String(r.id).includes(d))));

  console.log('Applications:', apps.length);
  console.log('FCU Hold:', hold.length);
  console.log('FCU Approved:', approved.length);
  console.log('Disbursed:', disbursed.length);
  console.log('Rejected:', rejected.length);
  console.log('Credit Team:', credit.length);

  process.exit(0);
}

check().catch(console.error);
