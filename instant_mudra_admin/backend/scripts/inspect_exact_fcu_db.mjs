import pool from '../src/config/db.js';

async function run() {
  const [rows] = await pool.query('SELECT status, COUNT(*) as cnt FROM leads GROUP BY status ORDER BY cnt DESC');
  console.log('--- ALL LEADS STATUSES ---');
  console.table(rows);

  const [fcuStatusRows] = await pool.query('SELECT fcu_status, COUNT(*) as cnt FROM leads GROUP BY fcu_status ORDER BY cnt DESC');
  console.log('--- ALL FCU_STATUSES ---');
  console.table(fcuStatusRows);

  const [agentRows] = await pool.query('SELECT FC_agent, reviewed_by, COUNT(*) as cnt FROM leads GROUP BY FC_agent, reviewed_by');
  console.log('--- ALL FC_AGENT & REVIEWED_BY ---');
  console.table(agentRows);

  const [crossRows] = await pool.query(`
    SELECT status, fcu_status, FC_agent, reviewed_by, COUNT(*) as cnt 
    FROM leads 
    GROUP BY status, fcu_status, FC_agent, reviewed_by
    ORDER BY status
  `);
  console.log('--- CROSS TABULATION ---');
  console.table(crossRows);

  process.exit(0);
}

run();
