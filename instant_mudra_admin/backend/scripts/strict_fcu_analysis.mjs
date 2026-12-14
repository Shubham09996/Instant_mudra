import pool from '../src/config/db.js';

async function main() {
  try {
    console.log('=== EXACT LEADS STATUS ANALYSIS ===\n');

    // 1. All unique statuses in leads table
    const [allStatus] = await pool.query(`
      SELECT status, COUNT(*) as count 
      FROM leads 
      GROUP BY status 
      ORDER BY count DESC
    `);
    console.log('All Statuses in `leads`:');
    console.table(allStatus);

    // 2. All unique fcu_status in leads table
    const [allFcuStatus] = await pool.query(`
      SELECT fcu_status, COUNT(*) as count 
      FROM leads 
      GROUP BY fcu_status 
      ORDER BY count DESC
    `);
    console.log('All fcu_status in `leads`:');
    console.table(allFcuStatus);

    // 3. Check leads with FC_agent, fcu_assigned_to, or reviewed_by
    const [agentBreakdown] = await pool.query(`
      SELECT 
        status,
        fcu_status,
        FC_agent,
        reviewed_by,
        fcu_assigned_to,
        COUNT(*) as count
      FROM leads
      WHERE FC_agent IS NOT NULL 
         OR reviewed_by IS NOT NULL 
         OR fcu_assigned_to IS NOT NULL
         OR status LIKE '%fcu%'
         OR fcu_status IS NOT NULL
      GROUP BY status, fcu_status, FC_agent, reviewed_by, fcu_assigned_to
      ORDER BY count DESC
    `);
    console.log('FCU / Agent related leads:');
    console.table(agentBreakdown);

    // 4. Check rejected leads and who rejected them
    const [rejectedLeads] = await pool.query(`
      SELECT id, user_id, status, fcu_status, FC_agent, reviewed_by, fcu_remarks, created_at, updated_at
      FROM leads
      WHERE status LIKE '%reject%' OR status = 'Fraud Blacklisted' OR fcu_status = 'FAILED' OR fcu_status = 'REJECTED'
      ORDER BY id DESC
    `);
    console.log(`\nRejected leads count: ${rejectedLeads.length}`);
    console.log('Sample rejected leads:');
    console.table(rejectedLeads.slice(0, 15));

    // 5. Let's see: how many leads have status 'rejected_by_fcu' or rejected by Kalam:
    const [fcuRejected] = await pool.query(`
      SELECT status, COUNT(*) as count
      FROM leads
      WHERE status = 'rejected_by_fcu' 
         OR (status LIKE '%reject%' AND (FC_agent LIKE '%kalam%' OR reviewed_by LIKE '%kalam%' OR fcu_assigned_to = 4))
         OR fcu_status IN ('FAILED', 'REJECTED')
      GROUP BY status
    `);
    console.log('\nStrict FCU Rejections:');
    console.table(fcuRejected);

    // 6. Check 'Sent to FCU' & 'FCU Hold' & 'FCU Approved' & 'DISBURSED'
    const [strictFcuCounts] = await pool.query(`
      SELECT 
        SUM(CASE WHEN status IN ('Sent to FCU', 'sent_to_fcu') THEN 1 ELSE 0 END) as sent_to_fcu_count,
        SUM(CASE WHEN status IN ('FCU_HOLD', 'fcu_hold', 'hold') OR fcu_status = 'HOLD' THEN 1 ELSE 0 END) as fcu_hold_count,
        SUM(CASE WHEN status IN ('FCU_APPROVED', 'fcu_approved', 'sent_to_credit', 'SENT_TO_CREDIT') OR fcu_status IN ('APPROVED', 'VERIFIED') THEN 1 ELSE 0 END) as fcu_approved_count,
        SUM(CASE WHEN status = 'DISBURSED' OR status LIKE '%disburs%' THEN 1 ELSE 0 END) as disbursed_count,
        SUM(CASE WHEN status = 'rejected_by_fcu' OR (status LIKE '%reject%' AND (FC_agent = 'Kalam' OR reviewed_by = 'Kalam')) THEN 1 ELSE 0 END) as fcu_rejected_count
      FROM leads
    `);
    console.log('\nStrict query counts from LEADS table:');
    console.table(strictFcuCounts);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
