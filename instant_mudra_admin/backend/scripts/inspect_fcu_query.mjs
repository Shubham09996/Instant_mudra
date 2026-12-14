import pool from '../src/config/db.js';

async function test() {
  const [fcuApps] = await pool.query(`
    SELECT COUNT(*) as total 
    FROM applications 
    WHERE status IN ('sent to fcu', 'in review', 'fcu_pending') 
       OR (status = 'pending' AND user_id IN (SELECT id FROM users WHERE telecaller_stage IN ('SENT TO FCU', 'SENT_TO_FCU')))
  `);
  console.log('FCU Pending applications in pipeline:', fcuApps[0].total);

  const [fcuQueue] = await pool.query('SELECT COUNT(*) as total FROM fcu_case_workflows');
  console.log('FCU Case workflows total:', fcuQueue[0].total);
  process.exit(0);
}

test().catch(e => { console.error(e); process.exit(1); });
