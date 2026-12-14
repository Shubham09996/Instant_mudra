import pool from '../src/config/db.js';

async function check() {
  try {
    const [rejToday] = await pool.query("SELECT COUNT(*) as c FROM leads WHERE status LIKE '%REJECT%' AND DATE(created_at) = CURDATE()");
    const [rejAll] = await pool.query("SELECT COUNT(*) as c FROM leads WHERE status LIKE '%REJECT%'");
    console.log("Rejected leads created today:", rejToday[0]?.c);
    console.log("Total Rejected leads all time:", rejAll[0]?.c);

    // Check api_logs joined with leads
    const [rejApiAll] = await pool.query(`
      SELECT 
        COUNT(DISTINCT ld.id) as rejected_accounts,
        COUNT(l.id) as rejected_checks,
        COALESCE(SUM(l.base_cost), 0) as rejected_base_spent,
        COALESCE(SUM(l.unit_cost), 0) as rejected_total_spent
      FROM api_logs l
      JOIN leads ld ON (l.user_id = ld.user_id OR l.lead_id = CAST(ld.id AS CHAR) OR l.lead_id = ld.lead_number)
      WHERE ld.status LIKE '%REJECT%'
    `);
    console.log("Rejected accounts in api_logs (ALL TIME):", rejApiAll[0]);

    const [rejApiToday] = await pool.query(`
      SELECT 
        COUNT(DISTINCT ld.id) as rejected_accounts,
        COUNT(l.id) as rejected_checks,
        COALESCE(SUM(l.base_cost), 0) as rejected_base_spent,
        COALESCE(SUM(l.unit_cost), 0) as rejected_total_spent
      FROM api_logs l
      JOIN leads ld ON (l.user_id = ld.user_id OR l.lead_id = CAST(ld.id AS CHAR) OR l.lead_id = ld.lead_number)
      WHERE ld.status LIKE '%REJECT%' AND DATE(l.created_at) = CURDATE()
    `);
    console.log("Rejected accounts in api_logs (TODAY):", rejApiToday[0]);

    const [rejApiYesterday] = await pool.query(`
      SELECT 
        COUNT(DISTINCT ld.id) as rejected_accounts,
        COUNT(l.id) as rejected_checks,
        COALESCE(SUM(l.base_cost), 0) as rejected_base_spent,
        COALESCE(SUM(l.unit_cost), 0) as rejected_total_spent
      FROM api_logs l
      JOIN leads ld ON (l.user_id = ld.user_id OR l.lead_id = CAST(ld.id AS CHAR) OR l.lead_id = ld.lead_number)
      WHERE ld.status LIKE '%REJECT%' AND DATE(l.created_at) = DATE_SUB(CURDATE(), INTERVAL 1 DAY)
    `);
    console.log("Rejected accounts in api_logs (YESTERDAY):", rejApiYesterday[0]);

    const [rejApiWeek] = await pool.query(`
      SELECT 
        COUNT(DISTINCT ld.id) as rejected_accounts,
        COUNT(l.id) as rejected_checks,
        COALESCE(SUM(l.base_cost), 0) as rejected_base_spent,
        COALESCE(SUM(l.unit_cost), 0) as rejected_total_spent
      FROM api_logs l
      JOIN leads ld ON (l.user_id = ld.user_id OR l.lead_id = CAST(ld.id AS CHAR) OR l.lead_id = ld.lead_number)
      WHERE ld.status LIKE '%REJECT%' AND l.created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
    `);
    console.log("Rejected accounts in api_logs (THIS WEEK):", rejApiWeek[0]);

    const [rejApiMonth] = await pool.query(`
      SELECT 
        COUNT(DISTINCT ld.id) as rejected_accounts,
        COUNT(l.id) as rejected_checks,
        COALESCE(SUM(l.base_cost), 0) as rejected_base_spent,
        COALESCE(SUM(l.unit_cost), 0) as rejected_total_spent
      FROM api_logs l
      JOIN leads ld ON (l.user_id = ld.user_id OR l.lead_id = CAST(ld.id AS CHAR) OR l.lead_id = ld.lead_number)
      WHERE ld.status LIKE '%REJECT%' AND l.created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
    `);
    console.log("Rejected accounts in api_logs (THIS MONTH):", rejApiMonth[0]);

    process.exit(0);
  } catch (err) {
    console.error("Error:", err);
    process.exit(1);
  }
}
check();
