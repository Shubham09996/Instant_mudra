import pool from '../src/config/db.js';

async function test() {
  const [rows] = await pool.query(`
    SELECT 
      l.api_name,
      l.module_stage,
      COALESCE(rc.base_cost_inr, l.base_cost, 0) as base_rate,
      COALESCE(rc.default_cost_inr, l.unit_cost, 0) as total_rate,
      COUNT(l.id) as checks_done,
      COALESCE(SUM(l.base_cost), 0) as base_spent,
      COALESCE(SUM(l.unit_cost), 0) as total_spent
    FROM api_logs l
    JOIN leads ld ON (l.user_id = ld.user_id OR l.lead_id = CAST(ld.id AS CHAR) OR l.lead_id = ld.lead_number)
    LEFT JOIN api_rate_card rc ON l.api_name = rc.api_name
    WHERE ld.status LIKE '%REJECT%' AND DATE(l.created_at) = CURDATE()
    GROUP BY l.api_name, l.module_stage, rc.base_cost_inr, rc.default_cost_inr, l.base_cost, l.unit_cost
    ORDER BY total_spent DESC
  `);
  console.log('Today API breakdown for rejected leads:');
  console.table(rows);
  process.exit(0);
}

test().catch(e => { console.error(e); process.exit(1); });
