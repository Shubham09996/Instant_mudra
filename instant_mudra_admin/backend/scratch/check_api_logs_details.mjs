import pool from '../src/config/db.js';

async function main() {
  try {
    const [rows] = await pool.query(`
      SELECT api_name, module_stage, COUNT(*) as c, MIN(base_cost) as b, MIN(unit_cost) as u
      FROM api_logs
      GROUP BY api_name, module_stage
      ORDER BY c DESC
    `);
    console.table(rows);
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

main();
