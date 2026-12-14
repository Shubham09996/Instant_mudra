import pool from '../src/config/db.js';

async function main() {
  try {
    console.log('--- LEADS fcu_status counts ---');
    const [fcuStatusCounts] = await pool.query(`
      SELECT fcu_status, COUNT(*) as cnt 
      FROM leads 
      GROUP BY fcu_status
    `);
    console.table(fcuStatusCounts);

    console.log('\n--- LEADS fcu_assigned_to counts ---');
    const [fcuAssignedCounts] = await pool.query(`
      SELECT fcu_assigned_to, COUNT(*) as cnt 
      FROM leads 
      GROUP BY fcu_assigned_to
    `);
    console.table(fcuAssignedCounts);

    console.log('\n--- LEADS where FC_agent or reviewed_by or fcu_assigned_to = Kalam ---');
    const [kalamRows] = await pool.query(`
      SELECT id, user_id, lead_id, loan_applied, status, current_stage, FC_agent, reviewed_by, fcu_assigned_to, fcu_status, fcu_remarks, created_at, updated_at
      FROM leads
      WHERE FC_agent LIKE '%kalam%' OR reviewed_by LIKE '%kalam%' OR fcu_assigned_to LIKE '%kalam%'
      ORDER BY id DESC
      LIMIT 30
    `);
    console.log('Sample leads for Kalam:');
    console.table(kalamRows);

    // Let's check the FCU metrics in screenshot:
    // Applications 4
    // FCU Hold 2
    // FCU Approved 16
    // Disbursed 35
    // Rejected/Closed 114
    // Credit Team 16
    // Total Cases (MTD): 178
    // Ingested: 178, Cleared: 36, Fraud flags: 18, Daily Cases Assigned: 121, Pending Verification: 5, Completed Verification: 113
    
    // Let's analyze all leads in DB and see if there are 178 leads or how the FCU panel calculates them!
    const [totalLeadsCount] = await pool.query('SELECT COUNT(*) as total FROM leads');
    console.log('\nTotal leads in leads table:', totalLeadsCount[0].total);

    // Check leads by month / date or all
    const [fcuStatusBreakdown] = await pool.query(`
      SELECT 
        status,
        fcu_status,
        current_stage,
        COUNT(*) as count
      FROM leads
      GROUP BY status, fcu_status, current_stage
      ORDER BY count DESC
    `);
    console.log('\n--- Full breakdown of status + fcu_status + current_stage ---');
    console.table(fcuStatusBreakdown);

    // Check fcu_case_workflows
    const [fcuCaseWorkflows] = await pool.query(`
      SELECT * FROM fcu_case_workflows LIMIT 10
    `);
    console.log('\n--- fcu_case_workflows ---', fcuCaseWorkflows);

    // Check fcu_document_reviews
    const [fcuDocReviews] = await pool.query(`
      SELECT * FROM fcu_document_reviews LIMIT 10
    `);
    console.log('\n--- fcu_document_reviews ---', fcuDocReviews);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
