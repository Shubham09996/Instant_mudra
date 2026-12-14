import { pool } from '../src/config/db.js';

async function main() {
  try {
    const [rows] = await pool.query(`
      SELECT 
        COUNT(DISTINCT ld.id) as rejected_accounts,
        COUNT(l.id) as rejected_checks,
        COALESCE(SUM(l.base_cost), 0) as rejected_base_spent,
        COALESCE(SUM(l.unit_cost), 0) as rejected_total_spent
      FROM api_logs l
      JOIN leads ld ON (l.user_id = ld.user_id OR l.lead_id = CAST(ld.id AS CHAR) OR l.lead_id = ld.lead_number)
      WHERE ld.status LIKE '%REJECT%' AND DATE(l.created_at) = CURDATE()
    `);
    console.log('Today rejected from leads JOIN:', rows[0]);

    const [totalRows] = await pool.query(`
      SELECT 
        COUNT(l.id) as total_checks,
        COALESCE(SUM(l.base_cost), 0) as total_base,
        COALESCE(SUM(l.unit_cost), 0) as total_unit
      FROM api_logs l
      WHERE DATE(l.created_at) = CURDATE()
    `);
    console.log('Today total api_logs:', totalRows[0]);

    // Also check rejected without date or overall
    const [allRejRows] = await pool.query(`
      SELECT 
        COUNT(DISTINCT ld.id) as rejected_accounts,
        COUNT(l.id) as rejected_checks,
        COALESCE(SUM(l.base_cost), 0) as rejected_base_spent,
        COALESCE(SUM(l.unit_cost), 0) as rejected_total_spent
      FROM api_logs l
      JOIN leads ld ON (l.user_id = ld.user_id OR l.lead_id = CAST(ld.id AS CHAR) OR l.lead_id = ld.lead_number)
      WHERE ld.status LIKE '%REJECT%'
    `);
    console.log('All-time rejected:', allRejRows[0]);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
