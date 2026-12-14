const { pool } = require('../config/db');

async function tuneDbAndIndexes() {
  console.log('🚀 Starting Database Tuning & Composite Indexing Migration...\n');
  let connection;
  try {
    connection = await pool.getConnection();
  } catch (err) {
    console.warn('⚠️ Could not connect to database (check credentials in .env):', err.message);
    return false;
  }

  try {
    // 1. GLOBAL CONCURRENCY PARAMETERS
    console.log('1. Applying Global Concurrency Parameters...');
    const globalParams = [
      'SET GLOBAL max_connections = 1000',
      'SET GLOBAL thread_cache_size = 64',
      'SET GLOBAL wait_timeout = 600',
      'SET GLOBAL interactive_timeout = 600'
    ];
    for (const sql of globalParams) {
      try {
        await connection.query(sql);
        console.log(`  ✅ Executed: ${sql}`);
      } catch (err) {
        console.warn(`  ⚠️ Notice setting parameter (${sql}): ${err.message}`);
      }
    }

    // Helper functions
    async function tableExists(table) {
      const [rows] = await connection.query(`SHOW TABLES LIKE ?`, [table]);
      return rows.length > 0;
    }

    async function columnExists(table, col) {
      const [rows] = await connection.query(`SHOW COLUMNS FROM \`${table}\` LIKE ?`, [col]);
      return rows.length > 0;
    }

    async function indexExists(table, indexName) {
      const [rows] = await connection.query(`SHOW INDEX FROM \`${table}\` WHERE Key_name = ?`, [indexName]);
      return rows.length > 0;
    }

    async function addColumnIfMissing(table, col, def) {
      if (await tableExists(table)) {
        if (!(await columnExists(table, col))) {
          await connection.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${col}\` ${def}`);
          console.log(`  ➕ Added column ${table}.${col}`);
        }
      }
    }

    async function addIndexIfMissing(table, indexName, cols) {
      if (await tableExists(table)) {
        if (!(await indexExists(table, indexName))) {
          await connection.query(`ALTER TABLE \`${table}\` ADD INDEX \`${indexName}\` (${cols})`);
          console.log(`  ⚡ Created index ${indexName} on ${table}(${cols})`);
        } else {
          console.log(`  ✓ Index ${indexName} already exists on ${table}`);
        }
      } else {
        console.warn(`  ⚠️ Table ${table} does not exist for index ${indexName}`);
      }
    }

    // 2. ENSURE NECESSARY TABLES EXIST
    console.log('\n2. Ensuring Tables and Schema Definitions Exist...');

    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`panel_users\` (
        \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
        \`name\` varchar(150) NOT NULL,
        \`email\` varchar(150) NOT NULL,
        \`phone\` varchar(30) DEFAULT NULL,
        \`password_hash\` varchar(255) NOT NULL,
        \`role\` varchar(50) NOT NULL DEFAULT 'STAFF',
        \`branch_id\` bigint(20) unsigned DEFAULT 1,
        \`team_leader_id\` bigint(20) unsigned DEFAULT NULL,
        \`status\` varchar(50) NOT NULL DEFAULT 'ACTIVE',
        \`last_login_at\` datetime DEFAULT NULL,
        \`created_at\` timestamp NULL DEFAULT current_timestamp(),
        \`updated_at\` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`idx_pu_email\` (\`email\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`telecaller_panel_logs\` (
        \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
        \`panel_user_id\` bigint(20) unsigned DEFAULT NULL,
        \`lead_id\` varchar(50) DEFAULT NULL,
        \`user_name\` varchar(150) DEFAULT NULL,
        \`action\` varchar(100) NOT NULL,
        \`details\` text DEFAULT NULL,
        \`created_at\` timestamp NULL DEFAULT current_timestamp(),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`cam_details\` (
        \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
        \`user_id\` bigint(20) unsigned DEFAULT NULL,
        \`lead_id\` bigint(20) unsigned DEFAULT NULL,
        \`cam_amount\` decimal(15,2) DEFAULT NULL,
        \`loan_approved\` decimal(15,2) DEFAULT NULL,
        \`created_at\` timestamp NULL DEFAULT current_timestamp(),
        \`updated_at\` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`collections\` (
        \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
        \`loan_id\` varchar(50) DEFAULT NULL,
        \`assigned_to\` bigint(20) unsigned DEFAULT NULL,
        \`amount_received\` decimal(15,2) DEFAULT 0.00,
        \`status\` varchar(50) DEFAULT 'RECEIVED',
        \`created_at\` timestamp NULL DEFAULT current_timestamp(),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 3. ENSURE COLUMNS EXIST BEFORE INDEXING
    // leads columns
    await addColumnIfMissing('leads', 'branch_id', 'BIGINT(20) UNSIGNED DEFAULT 1');
    await addColumnIfMissing('leads', 'credit_assigned_to', 'BIGINT(20) UNSIGNED DEFAULT NULL');
    await addColumnIfMissing('leads', 'current_stage', 'VARCHAR(50) DEFAULT "NEW"');

    // panel_users columns
    await addColumnIfMissing('panel_users', 'branch_id', 'BIGINT(20) UNSIGNED DEFAULT 1');
    await addColumnIfMissing('panel_users', 'team_leader_id', 'BIGINT(20) UNSIGNED DEFAULT NULL');
    await addColumnIfMissing('panel_users', 'status', 'VARCHAR(50) NOT NULL DEFAULT "ACTIVE"');

    // telecaller_sessions columns
    await addColumnIfMissing('telecaller_sessions', 'panel_user_id', 'BIGINT(20) UNSIGNED DEFAULT NULL');
    await addColumnIfMissing('telecaller_sessions', 'status', 'VARCHAR(50) DEFAULT "ACTIVE"');
    await addColumnIfMissing('telecaller_sessions', 'last_heartbeat_at', 'DATETIME DEFAULT CURRENT_TIMESTAMP');

    // 4. APPLY 11 COMPOSITE INDEXES
    console.log('\n3. Applying High-Speed Composite Database Indexes...');
    // Leads table
    await addIndexIfMissing('leads', 'idx_leads_branch_status', '`branch_id`, `status`');
    await addIndexIfMissing('leads', 'idx_leads_branch_created', '`branch_id`, `created_at`');
    await addIndexIfMissing('leads', 'idx_leads_credit_assigned', '`credit_assigned_to`, `status`');
    await addIndexIfMissing('leads', 'idx_leads_assigned_status', '`assigned_to`, `status`');
    await addIndexIfMissing('leads', 'idx_leads_current_stage', '`current_stage`');

    // Panel users table
    await addIndexIfMissing('panel_users', 'idx_pu_branch_role', '`branch_id`, `role`, `status`');
    await addIndexIfMissing('panel_users', 'idx_pu_tl_status', '`team_leader_id`, `status`');
    await addIndexIfMissing('panel_users', 'idx_pu_role_status', '`role`, `status`');

    // Staff live sessions & activity logs
    await addIndexIfMissing('telecaller_sessions', 'idx_sess_user_heartbeat', '`panel_user_id`, `status`, `last_heartbeat_at`');
    await addIndexIfMissing('telecaller_panel_logs', 'idx_tpl_user_created', '`panel_user_id`, `created_at`');

    // CAM details & collections
    await addIndexIfMissing('cam_details', 'idx_cam_user_created', '`user_id`, `created_at`');
    await addIndexIfMissing('cam_details', 'idx_cam_lead', '`lead_id`');
    await addIndexIfMissing('collections', 'idx_col_assigned_status', '`assigned_to`, `status`');

    // Loan repayments, payments & EMI reminder performance indexes
    await addIndexIfMissing('loan_repayments', 'idx_lr_status_created', '`status`, `created_at`');
    await addIndexIfMissing('loan_repayments', 'idx_lr_status_paytime', '`status`, `payment_time`');
    await addIndexIfMissing('payment_records', 'idx_pr_status_created', '`status`, `created_at`');
    await addIndexIfMissing('loan_accounts', 'idx_la_status_agent', '`status`, `assigned_agent`');
    await addIndexIfMissing('customer_repayments', 'idx_cr_loan_status', '`loan_id`, `status`');
    await addIndexIfMissing('emi_reminder_logs', 'idx_erl_date_status', '`reminder_date`, `status`');
    await addIndexIfMissing('collection_panel_logs', 'idx_cpl_ptp_date', '`ptp_date`');
    await addIndexIfMissing('collection_interaction_logs', 'idx_cil_ptp_date', '`ptp_date`');

    console.log('\n✅ All Database Tuning and Composite Indexes applied successfully!');
    return true;
  } catch (err) {
    console.error('❌ Error applying database tuning & indexes:', err);
    throw err;
  } finally {
    if (connection) connection.release();
  }
}

if (require.main === module) {
  tuneDbAndIndexes()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Fatal error tuning database:', err);
      process.exit(1);
    });
}

module.exports = { tuneDbAndIndexes };

