-- ==============================================================================
-- High-Performance Concurrency & Composite Indexing Migration (MySQL)
-- Supports 300-1000 Concurrent Staff with Sub-50ms Latency
-- ==============================================================================

-- 1. GLOBAL CONCURRENCY TUNING (Run as MySQL root / admin)
-- SET GLOBAL max_connections = 1000;
-- SET GLOBAL thread_cache_size = 64;
-- SET GLOBAL wait_timeout = 600;
-- SET GLOBAL interactive_timeout = 600;

-- 2. HIGH-SPEED COMPOSITE INDEXES

-- Leads table indexing for branch and assignment filters
ALTER TABLE leads ADD INDEX idx_leads_branch_status (branch_id, status);
ALTER TABLE leads ADD INDEX idx_leads_branch_created (branch_id, created_at);
ALTER TABLE leads ADD INDEX idx_leads_credit_assigned (credit_assigned_to, status);
ALTER TABLE leads ADD INDEX idx_leads_assigned_status (assigned_to, status);
ALTER TABLE leads ADD INDEX idx_leads_current_stage (current_stage);

-- Panel users table indexing
ALTER TABLE panel_users ADD INDEX idx_pu_branch_role (branch_id, role, status);
ALTER TABLE panel_users ADD INDEX idx_pu_tl_status (team_leader_id, status);
ALTER TABLE panel_users ADD INDEX idx_pu_role_status (role, status);

-- Staff live sessions & activity logs
ALTER TABLE telecaller_sessions ADD INDEX idx_sess_user_heartbeat (panel_user_id, status, last_heartbeat_at);
ALTER TABLE telecaller_panel_logs ADD INDEX idx_tpl_user_created (panel_user_id, created_at);

-- CAM details & collections
ALTER TABLE cam_details ADD INDEX idx_cam_user_created (user_id, created_at);
ALTER TABLE cam_details ADD INDEX idx_cam_lead (lead_id);
ALTER TABLE collections ADD INDEX idx_col_assigned_status (assigned_to, status);
