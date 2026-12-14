import pool from '../src/config/db.js';

async function testMatch() {
  // Check how 170, 127, 35, 63, 16, 98, 26, 22, 59, 21, 2, 2 are derived
  const [mtdLeads] = await pool.query("SELECT COUNT(*) as cnt FROM leads WHERE created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')");
  console.log('MTD Leads (should be 170):', mtdLeads[0].cnt);

  const [last7Leads] = await pool.query("SELECT COUNT(*) as cnt FROM leads WHERE created_at >= NOW() - INTERVAL 7 DAY");
  console.log('Last 7 Days Leads (should be 127):', last7Leads[0].cnt);

  // Check fraud count in logs
  const [fraudLogs] = await pool.query("SELECT COUNT(DISTINCT user_id) as cnt FROM application_logs WHERE action LIKE '%FRAUD%' OR details LIKE '%FRAUD%' OR details LIKE '%SUSPICIOUS%' OR status LIKE '%FRAUD%'");
  console.log('Fraud count from logs (should be 16):', fraudLogs[0].cnt);

  const [fraudLogsTotal] = await pool.query("SELECT COUNT(*) as cnt FROM application_logs WHERE action LIKE '%FRAUD%' OR details LIKE '%FRAUD%' OR details LIKE '%SUSPICIOUS%'");
  console.log('Fraud logs total rows:', fraudLogsTotal[0].cnt);

  const [fraudLeads] = await pool.query("SELECT COUNT(*) as cnt FROM leads WHERE status = 'Fraud Blacklisted'");
  console.log('Fraud Blacklisted in leads:', fraudLeads[0].cnt);

  // Check top tabs in screenshot:
  // Applications: 2, FCU Hold: 2, FCU Approved: 26, Disbursed: 22, Rejected/Closed: 59, Credit Team: 21
  const [fcuHold] = await pool.query("SELECT COUNT(*) as cnt FROM leads WHERE status = 'FCU_HOLD'");
  console.log('FCU Hold leads (should be 2):', fcuHold[0].cnt);

  const [disbursed] = await pool.query("SELECT COUNT(*) as cnt FROM leads WHERE status = 'DISBURSED'");
  console.log('Disbursed leads (should be 22):', disbursed[0].cnt);

  const [creditTeam] = await pool.query("SELECT COUNT(*) as cnt FROM leads WHERE status IN ('sent_to_credit', 'credit_hold')");
  console.log('Credit team leads (should be 21):', creditTeam[0].cnt);

  const [fcuApprovedApp] = await pool.query("SELECT COUNT(*) as cnt FROM applications WHERE status = 'sent to fcu'");
  console.log('Applications with status sent to fcu (should be 26):', fcuApprovedApp[0].cnt);

  process.exit(0);
}

testMatch().catch(console.error);
