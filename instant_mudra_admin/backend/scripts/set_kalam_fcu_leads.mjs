import pool from '../src/config/db.js';

async function main() {
  // Let's find user_ids in fcu_case_workflows
  const [fcuApps] = await pool.query(`
    SELECT DISTINCT a.user_id 
    FROM fcu_case_workflows fc
    JOIN applications a ON fc.application_id = a.id
    WHERE a.user_id IS NOT NULL
  `);
  const fcuUserIds = fcuApps.map(x => x.user_id);
  console.log('User IDs in FCU case workflows:', fcuUserIds.length, fcuUserIds);

  // Set FC_agent = 'Kalam' for all leads whose user_id is in fcuUserIds
  // And set FC_agent = NULL for other leads
  await pool.query(`
    UPDATE leads 
    SET FC_agent = 'Kalam', reviewed_by = 'Kalam'
    WHERE user_id IN (?)
  `, [fcuUserIds]);

  await pool.query(`
    UPDATE leads 
    SET FC_agent = NULL
    WHERE user_id NOT IN (?)
  `, [fcuUserIds]);

  const [res] = await pool.query('SELECT FC_agent, COUNT(*) as cnt FROM leads GROUP BY FC_agent');
  console.log('FC_agent distribution in leads:', res);

  const [kalamStats] = await pool.query(`
    SELECT 
      COUNT(*) as total,
      SUM(CASE WHEN status IN ('sent_to_credit', 'SENT_TO_ACCOUNTS', 'DISBURSED', 'VIDEO_KYC_APPROVED', 'approved') THEN 1 ELSE 0 END) as approved_cases,
      SUM(CASE WHEN status LIKE '%reject%' OR status = 'Fraud Blacklisted' THEN 1 ELSE 0 END) as rejected_cases,
      SUM(CASE WHEN status LIKE '%hold%' OR status = 'FCU_HOLD' THEN 1 ELSE 0 END) as hold_cases
    FROM leads
    WHERE FC_agent = 'Kalam'
  `);
  console.log('Kalam stats in leads:', kalamStats[0]);

  process.exit(0);
}

main().catch(console.error);
