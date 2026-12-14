import pool from '../src/config/db.js';

async function main() {
  try {
    const [rejLeads] = await pool.query(`
      SELECT COUNT(DISTINCT l.id) as count_rej_leads, l.status
      FROM leads l
      WHERE l.status LIKE '%REJECT%'
      GROUP BY l.status
    `);
    console.log('Rejected leads by status:', rejLeads);

    const [apiStats] = await pool.query(`
      SELECT 
        COUNT(al.id) as total_calls,
        COUNT(DISTINCT al.lead_id) as distinct_leads,
        COALESCE(SUM(al.base_cost), 0) as base_spent,
        COALESCE(SUM(al.unit_cost), 0) as total_spent
      FROM api_logs al
      JOIN leads ld ON (al.lead_id = CAST(ld.id AS CHAR) OR al.lead_id = ld.lead_number)
      WHERE ld.status LIKE '%REJECT%'
    `);
    console.log('API logs on rejected leads (via lead_id):', apiStats);

    const [apiStatsUser] = await pool.query(`
      SELECT 
        COUNT(al.id) as total_calls,
        COUNT(DISTINCT al.user_id) as distinct_users,
        COALESCE(SUM(al.base_cost), 0) as base_spent,
        COALESCE(SUM(al.unit_cost), 0) as total_spent
      FROM api_logs al
      JOIN leads ld ON (al.user_id = ld.user_id OR al.lead_id = CAST(ld.id AS CHAR) OR al.lead_id = ld.lead_number)
      WHERE ld.status LIKE '%REJECT%'
    `);
    console.log('API logs on rejected leads (via user_id or lead_id):', apiStatsUser);

    const [todayRejected] = await pool.query(`
      SELECT 
        COUNT(al.id) as total_calls,
        COUNT(DISTINCT ld.id) as distinct_leads,
        COALESCE(SUM(al.base_cost), 0) as base_spent,
        COALESCE(SUM(al.unit_cost), 0) as total_spent
      FROM api_logs al
      JOIN leads ld ON (al.user_id = ld.user_id OR al.lead_id = CAST(ld.id AS CHAR) OR al.lead_id = ld.lead_number)
      WHERE ld.status LIKE '%REJECT%' AND DATE(al.created_at) = CURDATE()
    `);
    console.log('Today API logs on rejected leads:', todayRejected);

    const [rateCard] = await pool.query('SELECT api_name, base_cost_inr, gst_pct, default_cost_inr FROM api_rate_card LIMIT 10');
    console.log('Rate card sample:', rateCard);

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

main();
