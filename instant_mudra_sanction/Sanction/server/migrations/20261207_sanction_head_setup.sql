-- Migration: Sanction Head (Joti Jaipal) Authority, Branch Removal & Sanction Staff Attribution
-- Safe to run multiple times (idempotent)

UPDATE panel_users
SET role = 'SANCTION_HEAD',
    branch_id = NULL,
    is_universal = 1,
    status = 'ACTIVE'
WHERE LOWER(TRIM(email)) = 'joti.jaipal@friendlysalary.com' OR id = 221;

INSERT INTO panel_users (name, email, role, status, phone, password_hash, created_at)
SELECT 'Rajesh Mishra', 'rajesh.mishra@friendlysalary.com', 'SANCTION', 'ACTIVE', '9876543210', '$2b$10$w0uW8Z8w5E5qgV4u2o5kheqM5i3E1tH/d2T0rKz5p0F5G2M1N6K1e', NOW()
WHERE NOT EXISTS (
    SELECT 1 FROM panel_users WHERE LOWER(TRIM(email)) = 'rajesh.mishra@friendlysalary.com'
);

-- Track the actual Sanction staff member who worked on each case
ALTER TABLE leads ADD COLUMN IF NOT EXISTS sanction_worked_by INT NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS sanction_worked_by_name VARCHAR(150) NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS sanction_worked_at DATETIME NULL;
