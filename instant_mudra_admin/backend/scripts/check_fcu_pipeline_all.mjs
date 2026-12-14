import pool from '../src/config/db.js';

async function main() {
  try {
    const [disbursed] = await pool.query(`
      SELECT id, user_id, status, fcu_status, FC_agent, reviewed_by, fcu_assigned_to
      FROM leads
      WHERE status = 'DISBURSED' OR status LIKE '%disburs%'
    `);
    console.log(`Total Disbursed in leads table: ${disbursed.length}`);
    console.table(disbursed);

    const [allFcuLeads] = await pool.query(`
      SELECT 
        l.id as lead_db_id,
        l.lead_id,
        l.user_id,
        l.loan_id,
        l.loan_applied,
        l.status as lead_status,
        l.current_stage,
        l.FC_agent,
        l.reviewed_by,
        l.fcu_assigned_to,
        l.fcu_status,
        l.fcu_remarks
      FROM leads l
      WHERE l.status IN ('Sent to FCU', 'sent_to_fcu', 'FCU_HOLD', 'fcu_hold', 'FCU_APPROVED', 'fcu_approved', 'rejected_by_fcu', 'sent_to_credit', 'SENT_TO_CREDIT')
         OR l.current_stage = 'FCU'
         OR l.fcu_status IN ('HOLD', 'APPROVED', 'VERIFIED', 'FAILED', 'REJECTED')
         OR l.status = 'DISBURSED'
         OR (l.status LIKE '%reject%' AND (l.status = 'rejected_by_fcu' OR l.FC_agent = 'Kalam' OR l.reviewed_by = 'Kalam' OR l.fcu_assigned_to = 4))
      ORDER BY l.id DESC
    `);
    console.log(`\nAll FCU leads count (with all 35 disbursed): ${allFcuLeads.length}`);

    // Grouping:
    let sentToFcu = 0;
    let fcuHold = 0;
    let fcuApproved = 0;
    let disbursedCount = 0;
    let fcuRejected = 0;

    allFcuLeads.forEach(r => {
      const s = (r.lead_status || '').trim();
      const sLower = s.toLowerCase();
      const fcuSt = (r.fcu_status || '').toUpperCase().trim();

      if (s === 'Sent to FCU' || s === 'sent_to_fcu' || (r.current_stage === 'FCU' && !sLower.includes('hold') && !sLower.includes('reject') && !sLower.includes('approv'))) {
        sentToFcu++;
      } else if (s === 'FCU_HOLD' || s === 'fcu_hold' || s === 'hold' || fcuSt === 'HOLD' || (r.current_stage === 'FCU' && sLower.includes('hold'))) {
        fcuHold++;
      } else if (s === 'DISBURSED' || sLower.includes('disburs')) {
        disbursedCount++;
      } else if (s === 'FCU_APPROVED' || s === 'fcu_approved' || s === 'sent_to_credit' || s === 'SENT_TO_CREDIT' || fcuSt === 'APPROVED' || fcuSt === 'VERIFIED') {
        fcuApproved++;
      } else if (s === 'rejected_by_fcu' || fcuSt === 'FAILED' || fcuSt === 'REJECTED' || (sLower.includes('reject') && (r.FC_agent === 'Kalam' || r.reviewed_by === 'Kalam' || r.fcu_assigned_to === 4))) {
        fcuRejected++;
      } else {
        sentToFcu++;
      }
    });

    console.log('Breakdown with all disbursed:');
    console.log({
      'Sent to FCU': sentToFcu,
      'FCU Hold': fcuHold,
      'Currently in FCU (Sent + Hold)': sentToFcu + fcuHold,
      'FCU Approved (Sent to Credit)': fcuApproved,
      'Disbursed': disbursedCount,
      'Passed Leads (Approved + Disbursed)': fcuApproved + disbursedCount,
      'Rejected by FCU': fcuRejected,
      'Total FCU Pipeline Leads': sentToFcu + fcuHold + fcuApproved + disbursedCount + fcuRejected
    });

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
