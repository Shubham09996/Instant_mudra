import pool from '../src/config/db.js';

async function main() {
  try {
    const [workflows] = await pool.query(`
      SELECT stage, case_status, reviewed_by, COUNT(*) as cnt
      FROM fcu_case_workflows
      GROUP BY stage, case_status, reviewed_by
    `);
    console.log('\n--- fcu_case_workflows summary ---');
    console.table(workflows);

    const [totalWorkflows] = await pool.query('SELECT COUNT(*) as total FROM fcu_case_workflows');
    console.log('Total in fcu_case_workflows:', totalWorkflows[0].total);

    // Let's check applications table
    const [appCols] = await pool.query('DESCRIBE applications');
    console.log('\n--- applications columns ---', appCols.map(c => c.Field).join(', '));

    const [appStatuses] = await pool.query(`
      SELECT status, COUNT(*) as cnt 
      FROM applications 
      GROUP BY status
    `);
    console.log('\n--- applications status counts ---');
    console.table(appStatuses);

    // Let's check how the live FCUPANELV2 works. 
    // Is there any query or backend code for FCUPANELV2 in the repo or what is friendlysalary.com/FCUPANELV2/?
    // Let's check if there are any references to FCUPANEL or similar in our codebase or other repos if any.
    
    // Let's see what numbers were in the user's screenshot:
    // Applications 4
    // FCU Hold 2
    // FCU Approved 16
    // Disbursed 35
    // Rejected/Closed 114
    // Credit Team 16
    // Total Cases (MTD): 178
    // Ingested: 178
    // Cleared: 36
    // Fraud flags: 18
    // Daily Cases Assigned: 121
    // Pending Verification: 5
    // Completed Verification: 113

    // Let's see if we can query the DB to see where 178, 4, 2, 16, 35, 114, 16, 18, 5, 113 come from!
    // Let's search leads / applications / fcu_case_workflows
    console.log('\n--- Checking leads counts matching screenshot ---');
    const [leadsTotal] = await pool.query('SELECT COUNT(*) as total FROM leads');
    console.log('Total leads:', leadsTotal[0].total);

    const [leadsAugSept] = await pool.query(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status IN ('Sent to FCU', 'sent_to_fcu', 'New Lead', 'NEW_LEAD', 'in_review') THEN 1 ELSE 0 END) as app_count,
        SUM(CASE WHEN status IN ('FCU_HOLD', 'credit_hold', 'hold', 'ON HOLD') THEN 1 ELSE 0 END) as hold_count,
        SUM(CASE WHEN status IN ('sent_to_credit', 'FCU_APPROVED', 'SENT_TO_ACCOUNTS', 'VIDEO_KYC_SENT', 'ENACH_ACTIVE') THEN 1 ELSE 0 END) as approved_count,
        SUM(CASE WHEN status = 'DISBURSED' THEN 1 ELSE 0 END) as disbursed_count,
        SUM(CASE WHEN status LIKE '%reject%' OR status = 'Fraud Blacklisted' THEN 1 ELSE 0 END) as rejected_count
      FROM leads
    `);
    console.log('All leads count breakdown:', leadsAugSept[0]);

    // What if we filter leads where created_at or updated_at is this month (or August/September) or where FC_agent='Kalam' or reviewed_by='Kalam'?
    const [kalamBreakdown] = await pool.query(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status IN ('Sent to FCU', 'sent_to_fcu', 'New Lead', 'NEW_LEAD', 'in_review') THEN 1 ELSE 0 END) as pending_apps,
        SUM(CASE WHEN status IN ('FCU_HOLD', 'hold', 'ON HOLD', 'credit_hold') THEN 1 ELSE 0 END) as hold_count,
        SUM(CASE WHEN status IN ('sent_to_credit', 'FCU_APPROVED', 'SENT_TO_ACCOUNTS', 'VIDEO_KYC_SENT', 'ENACH_ACTIVE') THEN 1 ELSE 0 END) as approved_count,
        SUM(CASE WHEN status = 'DISBURSED' THEN 1 ELSE 0 END) as disbursed_count,
        SUM(CASE WHEN status LIKE '%reject%' OR status = 'Fraud Blacklisted' THEN 1 ELSE 0 END) as rejected_count,
        SUM(CASE WHEN status = 'Fraud Blacklisted' THEN 1 ELSE 0 END) as fraud_count
      FROM leads
      WHERE FC_agent LIKE '%kalam%' OR reviewed_by LIKE '%kalam%'
    `);
    console.log('Kalam breakdown in leads:', kalamBreakdown[0]);

    // Let's check applications table breakdown
    const [appBreakdown] = await pool.query(`
      SELECT 
        COUNT(*) as total,
        status,
        COUNT(*) as cnt
      FROM applications
      GROUP BY status
    `);
    console.table(appBreakdown);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
