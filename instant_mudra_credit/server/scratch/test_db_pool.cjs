(async () => {
  const { pool, testConnection } = await import('../src/config/db.js');
  await testConnection();
  const [rows] = await pool.query('SELECT id, lead_number FROM leads WHERE id = 573');
  console.log('Pool query result after testConnection:', rows);
  process.exit(0);
})().catch(e => { console.error('Pool err:', e); process.exit(1); });
