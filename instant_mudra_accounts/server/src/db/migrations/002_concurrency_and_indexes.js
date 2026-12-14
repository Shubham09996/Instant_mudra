const { pool } = require('../../config/db');

async function runMigration() {
  console.log('=== STARTING MIGRATION: 002_concurrency_and_indexes ===');
  const connection = await pool.getConnection();

  try {
    // 1. Attempt Global Concurrency Parameters
    const globalParams = [
      'SET GLOBAL max_connections = 1000',
      'SET GLOBAL thread_cache_size = 64',
      'SET GLOBAL wait_timeout = 600',
      'SET GLOBAL interactive_timeout = 600',
    ];

    for (const sql of globalParams) {
      try {
        await connection.query(sql);
        console.log(`[MySQL Tuning] Successfully applied: ${sql}`);
      } catch (err) {
        console.warn(`[MySQL Tuning Notice] ${sql} could not be set dynamically (${err.message}). Set in my.cnf or via cPanel MySQL config.`);
      }
    }

    // 2. High-Speed Composite Database Indexes
    const indexDefinitions = [
      {
        table: 'leads',
        indexName: 'idx_leads_branch_status',
        columns: '(branch_id, status)',
      },
      {
        table: 'leads',
        indexName: 'idx_leads_branch_created',
        columns: '(branch_id, created_at)',
      },
      {
        table: 'leads',
        indexName: 'idx_leads_credit_assigned',
        columns: '(credit_assigned_to, status)',
      },
      {
        table: 'leads',
        indexName: 'idx_leads_assigned_status',
        columns: '(assigned_to, status)',
      },
      {
        table: 'leads',
        indexName: 'idx_leads_current_stage',
        columns: '(current_stage)',
      },
      {
        table: 'panel_users',
        indexName: 'idx_pu_branch_role',
        columns: '(branch_id, role, status)',
      },
      {
        table: 'panel_users',
        indexName: 'idx_pu_tl_status',
        columns: '(team_leader_id, status)',
      },
      {
        table: 'panel_users',
        indexName: 'idx_pu_role_status',
        columns: '(role, status)',
      },
      {
        table: 'telecaller_sessions',
        indexName: 'idx_sess_user_heartbeat',
        columns: '(panel_user_id, status, last_heartbeat_at)',
      },
      {
        table: 'telecaller_panel_logs',
        indexName: 'idx_tpl_user_created',
        columns: '(panel_user_id, created_at)',
      },
      {
        table: 'cam_details',
        indexName: 'idx_cam_user_created',
        columns: '(user_id, created_at)',
      },
      {
        table: 'cam_details',
        indexName: 'idx_cam_lead',
        columns: '(lead_id)',
      },
      {
        table: 'collections',
        indexName: 'idx_col_assigned_status',
        columns: '(assigned_to, status)',
      },
    ];

    for (const def of indexDefinitions) {
      try {
        const [indexes] = await connection.query(`SHOW INDEX FROM \`${def.table}\``);
        const existingNames = new Set(indexes.map(i => i.Key_name));

        if (!existingNames.has(def.indexName)) {
          console.log(`Adding composite index ${def.indexName} on ${def.table}${def.columns}...`);
          await connection.query(`ALTER TABLE \`${def.table}\` ADD INDEX \`${def.indexName}\` ${def.columns};`);
          console.log(`✓ Added index ${def.indexName} on ${def.table}.`);
        } else {
          console.log(`✓ Index ${def.indexName} already present on ${def.table}.`);
        }
      } catch (idxErr) {
        console.warn(`[Index Notice] Error checking/adding ${def.indexName} on ${def.table}:`, idxErr.message);
      }
    }

    console.log('=== MIGRATION 002 COMPLETE ===');
  } catch (error) {
    console.error('Migration failed:', error);
  } finally {
    connection.release();
  }
}

if (require.main === module) {
  runMigration().then(() => process.exit(0)).catch(() => process.exit(1));
}

module.exports = { runMigration };
