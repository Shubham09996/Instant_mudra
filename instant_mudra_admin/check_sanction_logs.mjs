import pool from './backend/src/config/db.js';

async function test() {
  const [logs] = await pool.query('SELECT DISTINCT action FROM panel_logs ORDER BY action ASC');
  console.log('Distinct actions in panel_logs:', logs.map(l => l.action));

  const [logs2] = await pool.query('SELECT details FROM panel_logs WHERE details LIKE "%pageUrl%" ORDER BY id DESC LIMIT 500');
  const urls = new Set();
  logs2.forEach(l => {
    try {
      const d = typeof l.details === 'string' ? JSON.parse(l.details) : l.details;
      if (d && d.pageUrl) urls.add(d.pageUrl);
    } catch {}
  });
  console.log('Distinct pageUrls:', Array.from(urls));

  const [sanctionKeywords] = await pool.query(`
    SELECT id, lead_id, panel_name, user_name, action, remarks, details, created_at 
    FROM panel_logs 
    WHERE panel_name LIKE '%SANCTION%' 
       OR action LIKE '%SANCTION%' 
       OR remarks LIKE '%SANCTION%'
       OR details LIKE '%sanction%'
    ORDER BY id DESC LIMIT 10
  `);
  console.log('Sanction Keyword Matches:', JSON.stringify(sanctionKeywords, null, 2));

  process.exit(0);
}
test();

