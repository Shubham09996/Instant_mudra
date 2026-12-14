import pool from '../src/config/db.js';

async function test() {
  const [rows] = await pool.query(`
    SELECT l.id, l.lead_id, l.user_id, l.status, l.loan_applied, l.FC_agent, l.reviewed_by, l.created_at, l.updated_at,
           p.full_name, u.mobile_number
    FROM leads l
    LEFT JOIN users u ON l.user_id = u.id
    LEFT JOIN user_profiles p ON l.user_id = p.user_id
    WHERE p.full_name LIKE '%RAMESH%' OR l.lead_id LIKE '%3622%' OR u.mobile_number LIKE '%7411328400%'
  `);
  console.log('Ramesh rows:', rows);
  process.exit(0);
}
test();
