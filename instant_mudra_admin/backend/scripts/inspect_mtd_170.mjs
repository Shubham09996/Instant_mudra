import pool from '../src/config/db.js';

async function check() {
  const [mtdRows] = await pool.query(`
    SELECT status, count(*) as cnt 
    FROM leads 
    WHERE created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')
    GROUP BY status
    ORDER BY cnt DESC
  `);
  console.log('=== 170 MTD LEADS BREAKDOWN ===');
  console.log(mtdRows);

  const [totalMtd] = await pool.query(`
    SELECT COUNT(*) as total_mtd FROM leads WHERE created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')
  `);
  console.log('Total MTD count:', totalMtd[0].total_mtd);

  const [mtdAgents] = await pool.query(`
    SELECT FC_agent, count(*) as cnt 
    FROM leads 
    WHERE created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')
    GROUP BY FC_agent
  `);
  console.log('MTD FC_agent:', mtdAgents);

  const [mtdStatuses] = await pool.query(`
    SELECT 
      COUNT(*) as total,
      SUM(CASE WHEN status IN ('New Lead', 'NEW_LEAD', 'Sent to FCU', 'sent_to_fcu') THEN 1 ELSE 0 END) as applications_queue,
      SUM(CASE WHEN status = 'FCU_HOLD' OR status = 'hold' THEN 1 ELSE 0 END) as fcu_hold,
      SUM(CASE WHEN status IN ('sent_to_credit', 'SENT_TO_ACCOUNTS', 'VIDEO_KYC_APPROVED', 'approved') THEN 1 ELSE 0 END) as fcu_approved,
      SUM(CASE WHEN status = 'DISBURSED' THEN 1 ELSE 0 END) as disbursed,
      SUM(CASE WHEN status LIKE '%reject%' OR status = 'Fraud Blacklisted' THEN 1 ELSE 0 END) as rejected_closed,
      SUM(CASE WHEN status IN ('sent_to_credit', 'credit_hold') THEN 1 ELSE 0 END) as credit_team
    FROM leads
    WHERE created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')
  `);
  console.log('MTD Status Metrics:', mtdStatuses[0]);

  process.exit(0);
}

check().catch(console.error);
