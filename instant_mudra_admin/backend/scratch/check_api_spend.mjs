import pool from '../src/config/db.js';

async function check() {
  // Let's test the exact query from apiLogModel.js
  // Let's see what buildDateCondition('today') returns!
  import('../src/models/apiLogModel.js').then(async (mod) => {
    const apiLogModel = mod.default || mod.apiLogModel;
    const cond = apiLogModel.buildDateCondition('today', '', '', 'l.created_at');
    console.log('buildDateCondition for today:', cond);

    const [rows] = await pool.query(`
      SELECT 
        COUNT(DISTINCT ld.id) as rejected_accounts,
        COUNT(l.id) as rejected_checks,
        COALESCE(SUM(l.base_cost), 0) as rejected_base_spent,
        COALESCE(SUM(l.unit_cost), 0) as rejected_total_spent
      FROM api_logs l
      JOIN leads ld ON (l.user_id = ld.user_id OR l.lead_id = CAST(ld.id AS CHAR) OR l.lead_id = ld.lead_number)
      WHERE ld.status LIKE '%REJECT%' ${cond.sql}
    `, cond.params);
    console.log('Result with buildDateCondition today:', rows);

    // Let's check with total:
    const condTotal = apiLogModel.buildDateCondition('total', '', '', 'l.created_at');
    console.log('buildDateCondition for total:', condTotal);
    const [rowsTotal] = await pool.query(`
      SELECT 
        COUNT(DISTINCT ld.id) as rejected_accounts,
        COUNT(l.id) as rejected_checks,
        COALESCE(SUM(l.base_cost), 0) as rejected_base_spent,
        COALESCE(SUM(l.unit_cost), 0) as rejected_total_spent
      FROM api_logs l
      JOIN leads ld ON (l.user_id = ld.user_id OR l.lead_id = CAST(ld.id AS CHAR) OR l.lead_id = ld.lead_number)
      WHERE ld.status LIKE '%REJECT%' ${condTotal.sql}
    `, condTotal.params);
    console.log('Result with buildDateCondition total:', rowsTotal);

    process.exit(0);
  });
}

check().catch(console.error);
