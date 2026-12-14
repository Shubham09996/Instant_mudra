import dotenv from 'dotenv';
dotenv.config({ path: './.env' });
import { pool } from '../src/config/db.js';

async function check() {
  try {
    console.log('=== 1. ALL LEADS IN DATABASE ===');
    const [allLeads] = await pool.query(`
      SELECT id, user_id, status, credit_manager_id, reviewed_by, created_at 
      FROM leads 
      ORDER BY id ASC
    `);
    console.log('Total leads in leads table:', allLeads.length);

    console.log('\n=== 2. GROUPED BY STATUS IN LEADS TABLE ===');
    const [statusCounts] = await pool.query(`
      SELECT status, count(*) as count 
      FROM leads 
      GROUP BY status 
      ORDER BY count DESC
    `);
    console.table(statusCounts);

    console.log('\n=== 3. CREDIT-SPECIFIC STATUSES ===');
    const [creditStatusRows] = await pool.query(`
      SELECT id, user_id, status, credit_manager_id, reviewed_by 
      FROM leads 
      WHERE status IN (
        'sent_to_credit', 'credit_hold', 'CAM_SAVED', 'SENT_TO_ACCOUNTS', 
        'REJECTED BY Sanjana Jha', 'REJECTED BY Ritik', 'AGREEMENT_SENT', 
        'ENACH_ACTIVE', 'VIDEO_KYC_SENT', 'DISBURSED'
      )
      ORDER BY id ASC
    `);
    console.log('Leads with explicit credit status count:', creditStatusRows.length);

    console.log('\n=== 4. LEADS WITH credit_manager_id IS NOT NULL OR reviewed_by LIKE Sanjana/Ritik/Credit ===');
    const [cmAssignedRows] = await pool.query(`
      SELECT id, user_id, status, credit_manager_id, reviewed_by 
      FROM leads 
      WHERE credit_manager_id IS NOT NULL 
         OR reviewed_by LIKE '%Sanjana%' 
         OR reviewed_by LIKE '%Ritik%' 
         OR reviewed_by LIKE '%Credit%'
      ORDER BY id ASC
    `);
    console.log('Leads with CM assigned / reviewed:', cmAssignedRows.length);

    console.log('\n=== 5. CURRENT QUERY IN staffModel.js ===');
    const [staffModelCases] = await pool.query(`
      SELECT 
        l.id as lead_pk,
        l.user_id,
        l.status as lead_status,
        l.credit_manager_id,
        l.reviewed_by
      FROM leads l
      WHERE (
        l.status IN ('sent_to_credit', 'credit_hold', 'CAM_SAVED', 'SENT_TO_ACCOUNTS', 'REJECTED BY Sanjana Jha', 'REJECTED BY Ritik', 'AGREEMENT_SENT', 'ENACH_ACTIVE', 'VIDEO_KYC_SENT', 'DISBURSED')
        OR l.credit_manager_id IS NOT NULL
        OR l.reviewed_by LIKE '%Sanjana%'
        OR l.reviewed_by LIKE '%Ritik%'
        OR l.reviewed_by LIKE '%Credit Manager%'
      )
      AND l.status NOT IN ('New Lead', 'NEW_LEAD', 'new lead', 'Sent to FCU', 'sent_to_fcu', 'FCU_HOLD', 'rejected by telecaller', 'rejected_by_fcu', 'Fraud Blacklisted')
      AND l.id != 126
      ORDER BY l.id DESC
    `);
    console.log('Current staffModel cases count:', staffModelCases.length);

    console.log('\n=== 6. CHECK WHICH LEADS IN staffModelCases HAVE WHAT STATUS ===');
    const statusMap = {};
    for (const c of staffModelCases) {
      statusMap[c.lead_status] = (statusMap[c.lead_status] || 0) + 1;
    }
    console.table(statusMap);

    console.log('\n=== 7. CHECK credit_manager_lead_workflows TABLE ===');
    const [wfRows] = await pool.query(`
      SELECT id, lead_id, user_id, credit_manager_id, status, reviewed_by 
      FROM credit_manager_lead_workflows
    `).catch(err => [[], err.message]);
    console.log('credit_manager_lead_workflows count:', wfRows.length);
    if (wfRows.length > 0) {
      console.log('Sample workflows:');
      console.table(wfRows.slice(0, 10));
    }

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

check();
