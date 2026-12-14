import pool from '../src/config/db.js';

async function main() {
  try {
    // Let's fetch all leads that are strictly part of the FCU pipeline
    const [cases] = await pool.query(`
      SELECT 
        l.id as lead_db_id,
        l.lead_id,
        l.user_id,
        l.loan_id,
        l.loan_applied,
        l.loan_purpose,
        l.status as lead_status,
        l.current_stage,
        l.FC_agent,
        l.reviewed_by,
        l.fcu_assigned_to,
        l.fcu_assigned_at,
        l.fcu_status,
        l.fcu_remarks,
        l.credit_assigned_to,
        l.credit_status,
        l.field_assigned_to,
        l.cibil_score,
        l.created_at,
        l.updated_at,
        u.mobile_number,
        u.application_number,
        p.full_name as customer_name,
        p.city,
        pan.pan_number,
        pan.is_verified as pan_verified,
        aadh.aadhaar_number,
        aadh.is_verified as aadhaar_verified,
        emp.company_name,
        emp.monthly_income
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN user_profiles p ON l.user_id = p.user_id
      LEFT JOIN pan_card_details pan ON l.user_id = pan.user_id
      LEFT JOIN aadhaar_card_details aadh ON l.user_id = aadh.user_id
      LEFT JOIN employment_details emp ON l.user_id = emp.user_id
      WHERE l.status IN ('Sent to FCU', 'sent_to_fcu', 'FCU_HOLD', 'fcu_hold', 'FCU_APPROVED', 'fcu_approved', 'rejected_by_fcu', 'sent_to_credit', 'SENT_TO_CREDIT')
         OR l.current_stage = 'FCU'
         OR l.fcu_status IN ('HOLD', 'APPROVED', 'VERIFIED', 'FAILED', 'REJECTED')
         OR (l.status = 'DISBURSED' AND (l.fcu_status = 'VERIFIED' OR l.FC_agent IS NOT NULL OR l.fcu_assigned_to = 4))
         OR (l.status LIKE '%reject%' AND (l.status = 'rejected_by_fcu' OR l.FC_agent = 'Kalam' OR l.reviewed_by = 'Kalam' OR l.fcu_status IN ('FAILED', 'REJECTED')))
      ORDER BY l.id DESC
    `);

    console.log(`Total STRICT FCU Pipeline Leads: ${cases.length}\n`);

    // Categorization strictly matching user instructions:
    // 1. In FCU: Sent to FCU & FCU Hold
    // 2. Passed: FCU Approved + Disbursed
    // 3. Rejected: Rejected by FCU
    let sentToFcuCount = 0;
    let fcuHoldCount = 0;
    let fcuApprovedCount = 0;
    let disbursedCount = 0;
    let fcuRejectedCount = 0;

    const classifiedQueue = cases.map(r => {
      const s = (r.lead_status || '').trim();
      const sLower = s.toLowerCase();
      const fcuSt = (r.fcu_status || '').toUpperCase().trim();

      let category = '';
      let displayStatus = s;

      if (s === 'Sent to FCU' || s === 'sent_to_fcu' || (r.current_stage === 'FCU' && !sLower.includes('hold') && !sLower.includes('reject') && !sLower.includes('approv'))) {
        category = 'SENT_TO_FCU';
        displayStatus = 'Sent to FCU';
        sentToFcuCount++;
      } else if (s === 'FCU_HOLD' || s === 'fcu_hold' || s === 'hold' || fcuSt === 'HOLD' || (r.current_stage === 'FCU' && sLower.includes('hold'))) {
        category = 'FCU_HOLD';
        displayStatus = 'FCU Hold';
        fcuHoldCount++;
      } else if (s === 'DISBURSED' || sLower.includes('disburs')) {
        category = 'DISBURSED';
        displayStatus = 'Disbursed';
        disbursedCount++;
      } else if (s === 'FCU_APPROVED' || s === 'fcu_approved' || s === 'sent_to_credit' || s === 'SENT_TO_CREDIT' || fcuSt === 'APPROVED' || fcuSt === 'VERIFIED') {
        category = 'FCU_APPROVED';
        displayStatus = 'FCU Approved (Sent to Credit)';
        fcuApprovedCount++;
      } else if (s === 'rejected_by_fcu' || fcuSt === 'FAILED' || fcuSt === 'REJECTED' || (sLower.includes('reject') && (r.FC_agent === 'Kalam' || r.reviewed_by === 'Kalam'))) {
        category = 'FCU_REJECTED';
        displayStatus = 'Rejected by FCU';
        fcuRejectedCount++;
      } else {
        category = 'OTHER_FCU';
        sentToFcuCount++;
      }

      return {
        id: r.lead_db_id,
        leadNumber: r.lead_id || `GP-LEAD-${r.user_id}`,
        name: r.customer_name,
        status: s,
        fcuStatus: fcuSt,
        category,
        displayStatus
      };
    });

    const currentlyInFcu = sentToFcuCount + fcuHoldCount;
    const passedLeads = fcuApprovedCount + disbursedCount;
    const totalFcu = sentToFcuCount + fcuHoldCount + fcuApprovedCount + disbursedCount + fcuRejectedCount;

    console.log('=== STRICT FCU METRICS SUMMARY ===');
    console.log({
      'Currently in FCU Panel (Sent to FCU + FCU Hold)': currentlyInFcu,
      '  - Sent to FCU (Pending Review)': sentToFcuCount,
      '  - FCU Hold': fcuHoldCount,
      'Passed Leads (FCU Approved + Disbursed)': passedLeads,
      '  - FCU Approved (Sent to Credit)': fcuApprovedCount,
      '  - Disbursed': disbursedCount,
      'Rejected by FCU': fcuRejectedCount,
      'TOTAL FCU LEADS': totalFcu
    });

    console.log('\nSample items per category:');
    console.log('SENT TO FCU:', classifiedQueue.filter(q => q.category === 'SENT_TO_FCU'));
    console.log('FCU HOLD:', classifiedQueue.filter(q => q.category === 'FCU_HOLD'));
    console.log('FCU APPROVED (first 5):', classifiedQueue.filter(q => q.category === 'FCU_APPROVED').slice(0, 5));
    console.log('DISBURSED (first 5):', classifiedQueue.filter(q => q.category === 'DISBURSED').slice(0, 5));
    console.log('FCU REJECTED (first 5):', classifiedQueue.filter(q => q.category === 'FCU_REJECTED').slice(0, 5));

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
