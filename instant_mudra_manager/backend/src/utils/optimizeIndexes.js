import pool from '../config/db.js';

/**
 * Automatically creates high-performance B-tree indexes if not already present.
 * Ensures queries across users, loan_accounts, application_logs, and leads execute in micro-seconds.
 */
export async function ensurePerformanceIndexes() {
  const indexSpecs = [
    // users table
    { table: 'users', name: 'idx_users_mobile_number', column: 'mobile_number' },
    { table: 'users', name: 'idx_users_telecaller_stage', column: 'telecaller_stage' },
    { table: 'users', name: 'idx_users_telecaller_id', column: 'telecaller_id' },
    { table: 'users', name: 'idx_users_created_at', column: 'created_at' },
    { table: 'users', name: 'idx_users_lead_number', column: 'lead_number' },
    { table: 'users', name: 'idx_users_app_number', column: 'application_number' },
    { table: 'users', name: 'idx_users_referral_code', column: 'referral_code' },

    // loan_accounts table
    { table: 'loan_accounts', name: 'idx_la_phone', column: 'phone' },
    { table: 'loan_accounts', name: 'idx_la_status', column: 'status' },
    { table: 'loan_accounts', name: 'idx_la_created_at', column: 'created_at' },
    { table: 'loan_accounts', name: 'idx_la_due_date', column: 'due_date' },
    { table: 'loan_accounts', name: 'idx_la_outstanding', column: 'outstanding' },

    // application_logs table
    { table: 'application_logs', name: 'idx_applogs_user_id', column: 'user_id' },
    { table: 'application_logs', name: 'idx_applogs_telecaller_id', column: 'telecaller_id' },
    { table: 'application_logs', name: 'idx_applogs_created_at', column: 'created_at' },

    // leads table
    { table: 'leads', name: 'idx_leads_user_id', column: 'user_id' },
    { table: 'leads', name: 'idx_leads_status', column: 'status' },
    { table: 'leads', name: 'idx_leads_created_at', column: 'created_at' },
    { table: 'leads', name: 'idx_leads_dsa_agent', column: 'DSA_agent' },

    // applications table
    { table: 'applications', name: 'idx_apps_user_id', column: 'user_id' },
    { table: 'applications', name: 'idx_apps_status', column: 'status' },
    { table: 'applications', name: 'idx_apps_created_at', column: 'created_at' },

    // loan_repayments table
    { table: 'loan_repayments', name: 'idx_repay_status', column: 'status' },
    { table: 'loan_repayments', name: 'idx_repay_created_at', column: 'created_at' },

    // rejected_loans table
    { table: 'rejected_loans', name: 'idx_rej_user_id', column: 'user_id' }
  ];

  console.log('[Performance Optimizer] Verifying and applying database indexes...');
  let addedCount = 0;

  for (const spec of indexSpecs) {
    try {
      // Check if table exists
      const [tableCheck] = await pool.query(
        `SELECT COUNT(*) as cnt FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?`,
        [spec.table]
      );
      if (!tableCheck[0]?.cnt) continue;

      // Check if index already exists
      const [idxCheck] = await pool.query(
        `SELECT COUNT(*) as cnt FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?`,
        [spec.table, spec.name]
      );

      if (!idxCheck[0]?.cnt) {
        // Create index
        await pool.query(`ALTER TABLE \`${spec.table}\` ADD INDEX \`${spec.name}\` (\`${spec.column}\`)`);
        console.log(`[Performance Optimizer] Created index ${spec.name} on ${spec.table}(${spec.column})`);
        addedCount++;
      }
    } catch (err) {
      // Non-fatal: column might not exist or already indexed
      // console.warn(`[Index Notice] ${spec.table}.${spec.name}: ${err.message}`);
    }
  }

  console.log(`[Performance Optimizer] Index verification complete. (New indexes added: ${addedCount})`);
}

// Run directly if invoked from command line
if (process.argv[1]?.endsWith('optimizeIndexes.js')) {
  ensurePerformanceIndexes()
    .then(() => process.exit(0))
    .catch(err => {
      console.error('[Optimizer Error]:', err.message);
      process.exit(1);
    });
}
