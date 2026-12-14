require('dotenv').config();
const { pool } = require('../src/config/db');

async function analyzeDb() {
  try {
    const [tables] = await pool.query('SHOW TABLES');
    const tableNames = tables.map((t) => Object.values(t)[0]);
    console.log('Total tables in database:', tableNames.length);

    console.log('\n--- 1. Table Row Counts ---');
    const targetTables = [
      'leads',
      'loan_accounts',
      'users',
      'panel_users',
      'panel_logs',
      'collection_panel_logs',
      'payment_records',
      'loan_repayments',
      'enach_mandates',
      'cashfree_payment_links',
      'customer_repayments',
      'field_agent',
      'office_branches',
      'telecaller_sessions'
    ];

    for (const t of targetTables) {
      if (tableNames.includes(t)) {
        try {
          const [[{ count }]] = await pool.query(`SELECT COUNT(*) as count FROM ${t}`);
          console.log(`${t.padEnd(25)} : ${count} rows`);
        } catch (err) {
          console.log(`${t.padEnd(25)} : Error (${err.message})`);
        }
      } else {
        console.log(`${t.padEnd(25)} : NOT FOUND`);
      }
    }

    console.log('\n--- 2. Existing Indexes on Critical Tables ---');
    for (const t of ['leads', 'loan_accounts', 'panel_users', 'loan_repayments', 'collection_panel_logs', 'panel_logs', 'enach_mandates', 'cashfree_payment_links']) {
      if (tableNames.includes(t)) {
        const [idxRows] = await pool.query(`SHOW INDEX FROM ${t}`);
        const indexes = {};
        idxRows.forEach((r) => {
          indexes[r.Key_name] = indexes[r.Key_name] || [];
          indexes[r.Key_name].push(r.Column_name);
        });
        console.log(`\nTable [${t}]:`);
        Object.entries(indexes).forEach(([name, cols]) => {
          console.log(`  - ${name.padEnd(25)}: (${cols.join(', ')})`);
        });
      }
    }

    console.log('\n--- 3. MySQL Server Global Status & Configuration ---');
    try {
      const [vars] = await pool.query("SHOW VARIABLES WHERE Variable_name IN ('max_connections', 'wait_timeout', 'interactive_timeout', 'thread_cache_size', 'query_cache_size', 'innodb_buffer_pool_size', 'max_allowed_packet')");
      console.log('MySQL Variables:');
      vars.forEach(v => console.log(`  - ${v.Variable_name.padEnd(25)}: ${v.Value}`));
    } catch (e) {
      console.log('Could not fetch variables:', e.message);
    }

    try {
      const [status] = await pool.query("SHOW STATUS WHERE Variable_name IN ('Threads_connected', 'Threads_running', 'Max_used_connections', 'Slow_queries', 'Uptime')");
      console.log('MySQL Status:');
      status.forEach(s => console.log(`  - ${s.Variable_name.padEnd(25)}: ${s.Value}`));
    } catch (e) {
      console.log('Could not fetch status:', e.message);
    }

  } catch (err) {
    console.error('Analysis error:', err);
  } finally {
    await pool.end();
  }
}

analyzeDb();
