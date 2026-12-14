import { pool } from '../src/config/db.js';

async function main() {
  try {
    const [stages] = await pool.query(`
      SELECT status, COUNT(*) as cnt,
             COUNT(assigned_to) as has_assigned_to,
             COUNT(team_leader_id) as has_tl,
             COUNT(credit_manager_id) as has_cm,
             COUNT(credit_assigned_to) as has_ca,
             COUNT(sanction_assigned_to) as has_sa,
             COUNT(reviewed_by) as has_rev
      FROM leads
      GROUP BY status
      ORDER BY cnt DESC
      LIMIT 15
    `);
    console.log('Lead stages and staff columns populated:');
    console.table(stages);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
