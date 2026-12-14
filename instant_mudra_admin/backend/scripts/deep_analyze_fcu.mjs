import pool from '../src/config/db.js';

async function main() {
  try {
    // 1. Fetch all leads where Kalam is involved or FCU fields are present
    const [rows] = await pool.query(`
      SELECT 
        l.id,
        l.user_id,
        l.lead_id,
        l.loan_id,
        l.loan_applied,
        l.loan_purpose,
        l.status,
        l.current_stage,
        l.FC_agent,
        l.reviewed_by,
        l.fcu_assigned_to,
        l.fcu_assigned_at,
        l.fcu_status,
        l.fcu_remarks,
        l.credit_assigned_to,
        l.credit_status,
        l.created_at,
        l.updated_at,
        u.mobile_number,
        u.application_number,
        p.full_name as customer_name
      FROM leads l
      LEFT JOIN users u ON l.user_id = u.id
      LEFT JOIN user_profiles p ON l.user_id = p.user_id
      WHERE l.FC_agent LIKE '%kalam%' 
         OR l.reviewed_by LIKE '%kalam%' 
         OR l.fcu_assigned_to = 4
         OR l.fcu_assigned_to = '4'
         OR l.fcu_assigned_to LIKE '%kalam%'
         OR l.fcu_status IS NOT NULL
      ORDER BY l.id DESC
    `);

    console.log(`Total matched leads for FCU / Kalam: ${rows.length}`);

    // Let's inspect the status distribution
    const statusCounts = {};
    const fcuStatusCounts = {};
    const stageCounts = {};
    
    rows.forEach(r => {
      statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
      fcuStatusCounts[r.fcu_status || 'NULL'] = (fcuStatusCounts[r.fcu_status || 'NULL'] || 0) + 1;
      stageCounts[r.current_stage || 'NULL'] = (stageCounts[r.current_stage || 'NULL'] || 0) + 1;
    });

    console.log('\n--- Status counts ---');
    console.table(statusCounts);

    console.log('\n--- fcu_status counts ---');
    console.table(fcuStatusCounts);

    console.log('\n--- current_stage counts ---');
    console.table(stageCounts);

    // Let's categorize them exactly:
    // Applications (4)
    // FCU Hold (2)
    // FCU Approved (16)
    // Disbursed (35)
    // Rejected/Closed (114)
    // Credit Team (16)

    console.log('\n--- Inspecting the 6 categories from the screenshot ---');

    // 1. FCU Hold (in screenshot = 2)
    const fcuHold = rows.filter(r => r.status === 'FCU_HOLD' || r.fcu_status === 'HOLD' || (r.status || '').toLowerCase().includes('hold') && r.current_stage === 'FCU');
    console.log(`FCU Hold count (${fcuHold.length}):`, fcuHold.map(r => ({ id: r.id, user_id: r.user_id, status: r.status, fcu_status: r.fcu_status, name: r.customer_name })));

    // 2. Applications (in screenshot = 4)
    const applications = rows.filter(r => r.current_stage === 'FCU' && r.status !== 'FCU_HOLD' && r.fcu_status !== 'HOLD' && r.fcu_status !== 'APPROVED');
    console.log(`Applications / Pending in FCU count (${applications.length}):`, applications.map(r => ({ id: r.id, user_id: r.user_id, status: r.status, fcu_status: r.fcu_status, name: r.customer_name })));

    // 3. FCU Approved (in screenshot = 16) / Credit Team (16)
    const fcuApproved = rows.filter(r => r.fcu_status === 'APPROVED' || r.fcu_status === 'VERIFIED' || r.status === 'FCU_APPROVED' || r.status === 'sent_to_credit' || (r.current_stage === 'CREDIT' && (r.fcu_status === 'VERIFIED' || r.fcu_status === 'APPROVED')));
    console.log(`FCU Approved / Sent to Credit (${fcuApproved.length}):`, fcuApproved.map(r => ({ id: r.id, user_id: r.user_id, status: r.status, fcu_status: r.fcu_status, stage: r.current_stage, name: r.customer_name })));

    // 4. Disbursed (in screenshot = 35)
    const disbursed = rows.filter(r => r.status === 'DISBURSED' || (r.status || '').toLowerCase().includes('disburs'));
    console.log(`Disbursed count in this set: ${disbursed.length}`);

    // 5. Rejected / Closed (in screenshot = 114)
    const rejected = rows.filter(r => (r.status || '').toLowerCase().includes('reject') || r.status === 'Fraud Blacklisted' || r.fcu_status === 'FAILED' || r.fcu_status === 'REJECTED');
    console.log(`Rejected count in this set: ${rejected.length}`);

    // All leads rejected in whole DB:
    const [allRejected] = await pool.query(`
      SELECT status, COUNT(*) as cnt 
      FROM leads 
      WHERE status LIKE '%reject%' OR status = 'Fraud Blacklisted' OR fcu_status = 'FAILED' OR fcu_status = 'REJECTED'
      GROUP BY status
    `);
    console.log('\nAll rejected in whole DB:');
    console.table(allRejected);
    const totalAllRejected = allRejected.reduce((acc, c) => acc + c.cnt, 0);
    console.log('Total all rejected in DB:', totalAllRejected);

    // All disbursed in whole DB:
    const [allDisbursed] = await pool.query(`
      SELECT status, COUNT(*) as cnt 
      FROM leads 
      WHERE status = 'DISBURSED' OR status LIKE '%disburs%'
      GROUP BY status
    `);
    console.log('\nAll disbursed in whole DB:');
    console.table(allDisbursed);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
