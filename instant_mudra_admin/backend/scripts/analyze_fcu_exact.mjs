import pool from '../src/config/db.js';

async function main() {
  try {
    console.log('--- Testing queries to find the exact 4, 2, 16, 35, 114, 16, 178 ---');
    
    // Check leads where status or current_stage or FC_agent or created_at:
    // Notice 35 (disbursed) + 114 (rejected) = 149.
    // If total = 178, then 178 - 149 = 29 active / in-flight cases.
    // 4 (applications) + 2 (fcu hold) + 16 (fcu approved) = 22.
    // Plus 7 (others or credit team)? Let's see: 4 + 2 + 16 + 35 + 114 + ...
    // Look at the tabs in screenshot:
    // Applications: 4
    // FCU Hold: 2
    // FCU Approved: 16
    // Disbursed: 35
    // Rejected/Closed: 114
    // Reports
    // Credit Team: 16
    // Total sum = 4 + 2 + 16 + 35 + 114 = 171? Or 178? 
    // Ingested = 178, Total Cases (MTD) = 178!
    // 36 Cleared = 35 Disbursed + 1 ? (or 36 approved)
    // 18 Fraud flags = 13 Fraud Blacklisted + 5 ?
    
    // Let's check leads table with different conditions:
    const [allLeads] = await pool.query('SELECT id, user_id, loan_applied, status, current_stage, FC_agent, reviewed_by, fcu_status, fcu_assigned_to, created_at, updated_at FROM leads');
    
    console.log('Total leads:', allLeads.length);
    
    // Let's filter by fcu_status:
    const fcuStatusGroup = {};
    allLeads.forEach(l => {
      fcuStatusGroup[l.fcu_status] = (fcuStatusGroup[l.fcu_status] || 0) + 1;
    });
    console.log('fcu_status grouping:', fcuStatusGroup);

    // Let's group by status where FC_agent is Kalam or not null:
    const leadsWithKalam = allLeads.filter(l => (l.FC_agent && l.FC_agent.toLowerCase().includes('kalam')) || (l.reviewed_by && l.reviewed_by.toLowerCase().includes('kalam')));
    console.log('Leads with Kalam in FC_agent or reviewed_by:', leadsWithKalam.length);

    // Let's check leads where fcu_status is set or leads assigned to FCU:
    console.log('\nLeads where current_stage = FCU:');
    console.table(allLeads.filter(l => l.current_stage === 'FCU'));

    console.log('\nLeads where fcu_status = HOLD:');
    console.table(allLeads.filter(l => l.fcu_status === 'HOLD' || l.status === 'FCU_HOLD'));

    console.log('\nLeads where fcu_status = APPROVED or status = FCU_APPROVED or status = sent_to_credit:');
    console.table(allLeads.filter(l => l.fcu_status === 'APPROVED' || l.status === 'FCU_APPROVED' || (l.status === 'sent_to_credit' && l.fcu_status === 'VERIFIED')));

    // Let's check what FCUPANELV2 repo or files exist:
    // Let's check if there are other directories on the disk or if FCUPANEL is part of another project or php backend
  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
