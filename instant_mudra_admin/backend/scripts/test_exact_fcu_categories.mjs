import pool from '../src/config/db.js';

async function test() {
  const [rows] = await pool.query(`
    SELECT 
      l.id,
      l.lead_id,
      l.user_id,
      l.status,
      l.fcu_status,
      l.FC_agent,
      l.reviewed_by,
      l.fcu_assigned_to,
      l.current_stage
    FROM leads l
    WHERE l.status IN ('Sent to FCU', 'sent_to_fcu', 'FCU_HOLD', 'fcu_hold', 'FCU_APPROVED', 'fcu_approved', 'rejected_by_fcu', 'sent_to_credit', 'SENT_TO_CREDIT')
       OR l.current_stage = 'FCU'
       OR l.fcu_status IN ('HOLD', 'APPROVED', 'VERIFIED', 'FAILED', 'REJECTED')
       OR l.status = 'DISBURSED'
       OR (l.status LIKE '%reject%' AND (l.status = 'rejected_by_fcu' OR l.FC_agent = 'Kalam' OR l.reviewed_by = 'Kalam' OR l.fcu_assigned_to = 4))
    ORDER BY l.id DESC
  `);

  console.log('Total fetched rows:', rows.length);

  let sentToFcu = 0;
  let fcuHold = 0;
  let fcuApproved = 0;
  let disbursed = 0;
  let fcuRejected = 0;
  let other = 0;
  const otherList = [];

  for (const r of rows) {
    const s = (r.status || '').trim();
    const sLower = s.toLowerCase();
    const fcuSt = (r.fcu_status || '').toUpperCase().trim();

    if (s === 'Sent to FCU' || s === 'sent_to_fcu' || (r.current_stage === 'FCU' && !sLower.includes('hold') && !sLower.includes('reject') && !sLower.includes('approv'))) {
      sentToFcu++;
    } else if (s === 'FCU_HOLD' || s === 'fcu_hold' || s === 'hold' || fcuSt === 'HOLD' || (r.current_stage === 'FCU' && sLower.includes('hold'))) {
      fcuHold++;
    } else if (s === 'DISBURSED' || sLower.includes('disburs')) {
      disbursed++;
    } else if (s === 'FCU_APPROVED' || s === 'fcu_approved' || s === 'sent_to_credit' || s === 'SENT_TO_CREDIT' || fcuSt === 'APPROVED' || fcuSt === 'VERIFIED') {
      fcuApproved++;
    } else if (s === 'rejected_by_fcu' || fcuSt === 'FAILED' || fcuSt === 'REJECTED' || (sLower.includes('reject') && (r.FC_agent === 'Kalam' || r.reviewed_by === 'Kalam' || r.fcu_assigned_to === 4))) {
      fcuRejected++;
    } else {
      other++;
      otherList.push(r);
    }
  }

  console.log({
    sentToFcu,
    fcuHold,
    currentlyInFcu: sentToFcu + fcuHold,
    fcuApproved,
    disbursed,
    passedLeads: fcuApproved + disbursed,
    fcuRejected,
    total: sentToFcu + fcuHold + fcuApproved + disbursed + fcuRejected,
    other,
    otherList
  });

  process.exit(0);
}

test();
