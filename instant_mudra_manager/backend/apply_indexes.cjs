const mysql = require('mysql2/promise');

async function applyDbOptimizations() {
  console.log("=== APPLYING DATABASE INDEXES AND TUNING ===");
  const conn = await mysql.createConnection({
    host: '127.0.0.1',
    user: 'root',
    password: 'Shubham@59610',
    database: 'friendly_salary_db'
  });

  // 1. Set global performance variables
  try {
    await conn.query('SET GLOBAL max_connections = 500');
    console.log("✓ SET GLOBAL max_connections = 500");
  } catch (e) {
    console.warn("Notice setting max_connections:", e.message);
  }

  try {
    await conn.query('SET GLOBAL thread_cache_size = 64');
    console.log("✓ SET GLOBAL thread_cache_size = 64");
  } catch (e) {
    console.warn("Notice setting thread_cache_size:", e.message);
  }

  // 2. Helper to add index if not already present
  async function addIndex(tableName, indexName, columnsSql) {
    try {
      const [existing] = await conn.query(`SHOW INDEX FROM \`${tableName}\` WHERE Key_name = ?`, [indexName]);
      if (existing && existing.length > 0) {
        console.log(`- Index ${indexName} on ${tableName} already exists.`);
        return;
      }
      await conn.query(`ALTER TABLE \`${tableName}\` ADD INDEX \`${indexName}\` (${columnsSql})`);
      console.log(`✓ Added index ${indexName} on ${tableName} (${columnsSql})`);
    } catch (err) {
      console.warn(`! Could not add index ${indexName} on ${tableName}:`, err.message);
    }
  }

  // High-concurrency composite indexes
  await addIndex('telecaller_sessions', 'idx_sess_fast_heartbeat', 'panel_user_id, logout_at, login_at');
  await addIndex('telecaller_sessions', 'idx_sess_user_login', 'panel_user_id, login_at');
  
  await addIndex('leads', 'idx_leads_tl_id', 'team_leader_id');
  await addIndex('leads', 'idx_leads_dsa_id', 'dsa_id');
  await addIndex('leads', 'idx_leads_assigned_alone', 'assigned_to');
  await addIndex('leads', 'idx_leads_stage_status', 'current_stage, status');
  await addIndex('leads', 'idx_leads_branch_stage', 'branch_id, current_stage');
  
  await addIndex('agent_attendance', 'idx_att_agent_date', 'agent_code, punch_in_time');
  
  await addIndex('telecaller_panel_logs', 'idx_tpl_user_created_date', 'panel_user_id, created_at');
  await addIndex('panel_logs', 'idx_pl_user_created_date', 'panel_user_id, created_at');
  
  await addIndex('loan_repayments', 'idx_lr_loan_status', 'loan_id, status');
  await addIndex('collections', 'idx_col_promise_date', 'promise_date');
  await addIndex('collections', 'idx_col_payment_date', 'last_payment_date');

  await addIndex('credit_report_details', 'idx_crd_user_lead', 'user_id, lead_id');

  console.log("\nAll database optimizations applied successfully!");
  await conn.end();
}

applyDbOptimizations().catch(console.error);
