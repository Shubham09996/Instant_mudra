import pool from '../src/config/db.js';

async function check() {
  // Check leads with status rejected
  const [leads] = await pool.query(`
    SELECT status, COUNT(*) as c 
    FROM leads 
    GROUP BY status
  `);
  console.log('Leads statuses:', leads);

  // Check how leads link to api_logs
  const [linkCheck] = await pool.query(`
    SELECT 
      COUNT(*) as total_api_logs,
      COUNT(DISTINCT l.lead_id) as distinct_lead_ids,
      COUNT(DISTINCT l.user_id) as distinct_user_ids
    FROM api_logs l
  `);
  console.log('API logs link check:', linkCheck);

  // Check leads created today vs rejected
  const [todayLeads] = await pool.query(`
    SELECT status, COUNT(*) as c 
    FROM leads 
    WHERE DATE(created_at) = CURDATE() OR DATE(updated_at) = CURDATE()
    GROUP BY status
  `);
  console.log('Today / Updated today leads:', todayLeads);

  // Check how many rejected leads exist total
  const [rejLeads] = await pool.query(`
    SELECT id, lead_number, user_id, status, created_at, updated_at
    FROM leads
    WHERE status LIKE '%REJECT%'
    ORDER BY id DESC
    LIMIT 10
  `);
  console.log('Recent rejected leads:', rejLeads);

  process.exit(0);
}

check().catch(e => { console.error(e); process.exit(1); });
