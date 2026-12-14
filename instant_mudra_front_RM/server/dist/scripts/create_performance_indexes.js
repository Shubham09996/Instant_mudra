"use strict";
/**
 * Database Performance Index Migration Script
 * Optimizes queries for Friendly Salary RM/Telecaller Panel:
 * - Sargable datetime seeks on created_at, updated_at, login_at, start_time
 * - Composite indexes for dashboard aggregations (assigned_to, status, team_leader_id)
 * - Foreign key lookups on logs, repayments, credit reports
 *
 * Safe & idempotent: handles MySQL 5.7, 8.0, and MariaDB (ignores ER_DUP_KEYNAME).
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = __importDefault(require("../config/db"));
async function safeCreateIndex(pool, tableName, indexName, columns) {
    try {
        await pool.query(`CREATE INDEX \`${indexName}\` ON \`${tableName}\` (${columns})`);
        console.log(`[SUCCESS] Created index \`${indexName}\` on \`${tableName}\`(${columns})`);
    }
    catch (err) {
        if (err.errno === 1061 || err.code === 'ER_DUP_KEYNAME') {
            console.log(`[EXISTS] Index \`${indexName}\` already exists on \`${tableName}\``);
        }
        else if (err.errno === 1146 || err.code === 'ER_NO_SUCH_TABLE') {
            console.log(`[SKIP] Table \`${tableName}\` does not exist in this database`);
        }
        else {
            console.warn(`[WARN] Failed to create \`${indexName}\` on \`${tableName}\`: ${err.message}`);
        }
    }
}
async function runIndexMigration() {
    console.log("=================================================");
    console.log("Friendly Salary: Running Performance Index Migration");
    console.log("=================================================");
    const pool = db_1.default;
    const indexes = [
        // Leads Table Indexes
        { table: 'leads', name: 'idx_leads_created_at', columns: '`created_at`' },
        { table: 'leads', name: 'idx_leads_updated_at', columns: '`updated_at`' },
        { table: 'leads', name: 'idx_leads_status_created_at', columns: '`status`, `created_at`' },
        { table: 'leads', name: 'idx_leads_assigned_status', columns: '`assigned_to`, `status`' },
        { table: 'leads', name: 'idx_leads_tl_status', columns: '`team_leader_id`, `status`' },
        { table: 'leads', name: 'idx_leads_branch_status', columns: '`branch_id`, `status`' },
        { table: 'leads', name: 'idx_leads_user_id', columns: '`user_id`' },
        { table: 'leads', name: 'idx_leads_mobile', columns: '`mobile`' },
        { table: 'leads', name: 'idx_leads_pan_number', columns: '`pan_number`' },
        // Payments Table Indexes
        { table: 'payments', name: 'idx_payments_created_at', columns: '`created_at`' },
        { table: 'payments', name: 'idx_payments_status_created_at', columns: '`status`, `created_at`' },
        { table: 'payments', name: 'idx_payments_lead_id', columns: '`lead_id`' },
        // Telecaller Breaks
        { table: 'telecaller_breaks', name: 'idx_tb_telecaller_start', columns: '`telecaller_id`, `start_time`' },
        { table: 'telecaller_breaks', name: 'idx_tb_start_time', columns: '`start_time`' },
        // Telecaller Sessions
        { table: 'telecaller_sessions', name: 'idx_ts_user_login', columns: '`panel_user_id`, `login_at`' },
        { table: 'telecaller_sessions', name: 'idx_ts_login_at', columns: '`login_at`' },
        // Telecaller Panel Logs
        { table: 'telecaller_panel_logs', name: 'idx_tpl_lead_user', columns: '`lead_id`, `panel_user_id`' },
        { table: 'telecaller_panel_logs', name: 'idx_tpl_user_created', columns: '`panel_user_id`, `created_at`' },
        { table: 'telecaller_panel_logs', name: 'idx_tpl_created_at', columns: '`created_at`' },
        // Credit Report Details
        { table: 'credit_report_details', name: 'idx_crd_lead_id', columns: '`lead_id`' },
        { table: 'credit_report_details', name: 'idx_crd_user_id', columns: '`user_id`' },
        // Loan Repayments
        { table: 'loan_repayments', name: 'idx_lr_loan_id', columns: '`loan_id`' },
        { table: 'loan_repayments', name: 'idx_lr_user_id', columns: '`user_id`' },
        { table: 'loan_repayments', name: 'idx_lr_loan_user', columns: '`loan_id`, `user_id`' },
        // Loans Table
        { table: 'loans', name: 'idx_loans_created_at', columns: '`created_at`' },
        { table: 'loans', name: 'idx_loans_status_created', columns: '`status`, `created_at`' },
        { table: 'loans', name: 'idx_loans_lead_id', columns: '`lead_id`' },
        { table: 'loans', name: 'idx_loans_user_id', columns: '`user_id`' }
    ];
    for (const item of indexes) {
        await safeCreateIndex(pool, item.table, item.name, item.columns);
    }
    console.log("=================================================");
    console.log("Performance index migration finished.");
    console.log("=================================================");
    process.exit(0);
}
runIndexMigration().catch(err => {
    console.error("Migration error:", err);
    process.exit(1);
});
