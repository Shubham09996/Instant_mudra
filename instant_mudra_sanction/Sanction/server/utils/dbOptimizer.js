"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.optimizeDatabaseConcurrency = void 0;

/**
 * High-Performance Concurrency & Database Composite Indexing Automation
 * Verifies and applies Section 1 indexing parameters safely across MySQL tables.
 */
async function optimizeDatabaseConcurrency(pool) {
    if (!pool) return;
    try {
        // 1. Dynamic MySQL parameter check (skipped if non-admin to avoid aborted connects)
        // Note: Set max_connections = 1000 directly in /etc/my.cnf via cPanel WHM / server root.

        // 2. High-Speed Composite Indexes Definitions
        const indexDefinitions = [
            // Leads table indexing
            { table: 'leads', name: 'idx_leads_branch_status', cols: ['branch_id', 'status'] },
            { table: 'leads', name: 'idx_leads_branch_created', cols: ['branch_id', 'created_at'] },
            { table: 'leads', name: 'idx_leads_credit_assigned', cols: ['credit_assigned_to', 'status'] },
            { table: 'leads', name: 'idx_leads_assigned_status', cols: ['assigned_to', 'status'] },
            { table: 'leads', name: 'idx_leads_current_stage', cols: ['current_stage'] },

            // Panel users indexing
            { table: 'panel_users', name: 'idx_pu_branch_role', cols: ['branch_id', 'role', 'status'] },
            { table: 'panel_users', name: 'idx_pu_tl_status', cols: ['team_leader_id', 'status'] },
            { table: 'panel_users', name: 'idx_pu_role_status', cols: ['role', 'status'] },

            // Staff live sessions & activity logs
            { table: 'telecaller_sessions', name: 'idx_sess_user_heartbeat', cols: ['panel_user_id', 'status', 'last_heartbeat_at'] },
            { table: 'telecaller_panel_logs', name: 'idx_tpl_user_created', cols: ['panel_user_id', 'created_at'] },

            // CAM details & collections
            { table: 'cam_details', name: 'idx_cam_user_created', cols: ['user_id', 'created_at'] },
            { table: 'cam_details', name: 'idx_cam_lead', cols: ['lead_id'] },
            { table: 'collections', name: 'idx_col_assigned_status', cols: ['assigned_to', 'status'] }
        ];

        for (const idx of indexDefinitions) {
            try {
                // Check if table exists
                const [tableCheck] = await pool.query(
                    `SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1`,
                    [idx.table]
                );
                if (!Array.isArray(tableCheck) || tableCheck.length === 0) continue;

                // Check if all columns exist in table
                const [colCheck] = await pool.query(
                    `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME IN (?)`,
                    [idx.table, idx.cols]
                );
                const foundCols = Array.isArray(colCheck) ? colCheck.map(c => c.COLUMN_NAME.toLowerCase()) : [];
                const allColsExist = idx.cols.every(c => foundCols.includes(c.toLowerCase()));
                if (!allColsExist) continue;

                // Check if index already exists
                const [existingIdx] = await pool.query(
                    `SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1`,
                    [idx.table, idx.name]
                );
                if (Array.isArray(existingIdx) && existingIdx.length > 0) {
                    continue; // Already indexed
                }

                // Add Composite Index
                const colsSql = idx.cols.join(', ');
                await pool.query(`ALTER TABLE \`${idx.table}\` ADD INDEX \`${idx.name}\` (${colsSql});`);
                console.log(`✓ [DB Optimizer] Applied composite index: ${idx.table}.${idx.name} (${colsSql})`);
            } catch (idxErr) {
                // Silently bypass if locked or already applied
            }
        }
        console.log('✓ [DB Optimizer] Database composite indexes verification complete.');
    } catch (err) {
        console.warn('[DB Optimizer] Concurrency optimization notice:', err.message);
    }
}

exports.optimizeDatabaseConcurrency = optimizeDatabaseConcurrency;
