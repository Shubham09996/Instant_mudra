require('dotenv').config();
const { pool } = require('../src/config/db');
const { getDashboardSummary } = require('../src/controllers/dashboard.controller');

async function profileSummary() {
  let queries = [];
  const origQuery = pool.query.bind(pool);
  pool.query = async function (sql, values) {
    const start = Date.now();
    try {
      const res = await origQuery(sql, values);
      const duration = Date.now() - start;
      const sqlStr = typeof sql === 'string' ? sql.replace(/\s+/g, ' ').trim() : 'SQL_OBJECT';
      queries.push({ sql: sqlStr.substring(0, 100), duration, count: Array.isArray(res[0]) ? res[0].length : 0 });
      return res;
    } catch (err) {
      queries.push({ sql: String(sql).substring(0, 100), error: err.message });
      throw err;
    }
  };

  const req = {
    user: { id: 282, name: 'Collection Team Leader', role: 'Collection Team Leader', rawRole: 'COLLECTION_TEAM_LEADER' },
    query: {},
    headers: { 'x-panel-type': 'tl' },
  };

  const res = {
    statusCode: 200,
    status(c) { this.statusCode = c; return this; },
    json(data) { this.data = data; return this; },
    setHeader() {}
  };

  console.log('=== RUN 1: First Request (Cold / Periodic Background Sync) ===');
  queries = [];
  const start1 = Date.now();
  await getDashboardSummary(req, res);
  const dur1 = Date.now() - start1;
  console.log(`Run 1 Queries: ${queries.length}, Execution time: ${dur1} ms`);

  console.log('\n=== RUN 2: Second Concurrent Request (Warm Cache / 300+ Staff Load) ===');
  queries = [];
  const start2 = Date.now();
  await getDashboardSummary(req, res);
  const dur2 = Date.now() - start2;
  console.log(`Run 2 Queries: ${queries.length}, Execution time: ${dur2} ms`);

  await pool.end();
}

profileSummary();
