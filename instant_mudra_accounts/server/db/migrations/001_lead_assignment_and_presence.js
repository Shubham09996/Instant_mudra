process.env.DB_HOST = '103.234.186.75';
const { pool } = require('../../config/db');

async function runMigration() {
  console.log('=== STARTING MIGRATION: 001_lead_assignment_and_presence ===');
  const connection = await pool.getConnection();

  try {
    // 1. Add last_seen_at to user tables (telecallers and admin_users excluded as requested)
    const userTables = ['fcu_users', 'credit_managers', 'account_panel_users'];
    for (const ut of userTables) {
      const [cols] = await connection.query(`DESCRIBE \`${ut}\``);
      const hasLastSeen = cols.some(c => c.Field === 'last_seen_at');
      if (!hasLastSeen) {
        console.log(`Adding last_seen_at to ${ut}...`);
        await connection.query(`ALTER TABLE \`${ut}\` ADD COLUMN last_seen_at TIMESTAMP NULL;`);
        await connection.query(`ALTER TABLE \`${ut}\` ADD INDEX idx_${ut}_last_seen (last_seen_at);`);
        console.log(`Added last_seen_at to ${ut}.`);
      } else {
        console.log(`${ut} already has last_seen_at.`);
      }
    }

    // 2. Add assignment and stage columns to `leads`
    const [leadCols] = await connection.query('DESCRIBE leads');
    const existingLeadCols = new Set(leadCols.map(c => c.Field));

    const leadColumnsToAdd = [
      { name: 'current_stage', def: "VARCHAR(50) DEFAULT 'TELECALLER' AFTER status" },
      { name: 'fcu_assigned_to', def: 'INT NULL AFTER current_stage' },
      { name: 'fcu_assigned_at', def: 'DATETIME NULL AFTER fcu_assigned_to' },
      { name: 'fcu_status', def: "VARCHAR(50) DEFAULT 'PENDING' AFTER fcu_assigned_at" },
      { name: 'fcu_remarks', def: 'TEXT NULL AFTER fcu_status' },
      { name: 'credit_assigned_to', def: 'INT NULL AFTER fcu_remarks' },
      { name: 'credit_assigned_at', def: 'DATETIME NULL AFTER credit_assigned_to' },
      { name: 'credit_status', def: "VARCHAR(50) DEFAULT 'PENDING' AFTER credit_assigned_at" },
      { name: 'approved_amount', def: 'DECIMAL(12,2) NULL AFTER credit_status' },
      { name: 'approved_tenure', def: 'INT NULL AFTER approved_amount' },
      { name: 'approved_roi', def: 'DECIMAL(5,2) NULL AFTER approved_tenure' },
    ];

    for (const col of leadColumnsToAdd) {
      if (!existingLeadCols.has(col.name)) {
        console.log(`Adding ${col.name} to leads...`);
        await connection.query(`ALTER TABLE leads ADD COLUMN ${col.name} ${col.def};`);
        console.log(`Added ${col.name} to leads.`);
      } else {
        console.log(`leads already has ${col.name}.`);
      }
    }

    // 3. Add compound indexes to `leads`
    try {
      const [indexes] = await connection.query('SHOW INDEX FROM leads');
      const indexNames = new Set(indexes.map(i => i.Key_name));

      if (!indexNames.has('idx_leads_stage_fcu')) {
        console.log('Adding idx_leads_stage_fcu index...');
        await connection.query('ALTER TABLE leads ADD INDEX idx_leads_stage_fcu (current_stage, fcu_assigned_to, fcu_status, fcu_assigned_at);');
      }
      if (!indexNames.has('idx_leads_stage_credit')) {
        console.log('Adding idx_leads_stage_credit index...');
        await connection.query('ALTER TABLE leads ADD INDEX idx_leads_stage_credit (current_stage, credit_assigned_to, credit_status, credit_assigned_at);');
      }
    } catch (idxErr) {
      console.warn('Index check warning:', idxErr.message);
    }

    // 4. Create `lead_assignment_history` table
    console.log('Creating lead_assignment_history table if not exists...');
    await connection.query(`
      CREATE TABLE IF NOT EXISTS lead_assignment_history (
        id INT AUTO_INCREMENT PRIMARY KEY,
        lead_id VARCHAR(100) NOT NULL,
        lead_pk INT NULL,
        user_id INT NOT NULL,
        user_name VARCHAR(150) NULL,
        user_email VARCHAR(150) NULL,
        stage VARCHAR(50) NOT NULL,
        assigned_at DATETIME NOT NULL,
        released_at DATETIME NULL,
        assignment_type VARCHAR(50) NOT NULL,
        assigned_by INT NULL,
        assigned_by_name VARCHAR(150) NULL,
        status VARCHAR(50) NULL,
        remarks TEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_lah_lead (lead_id),
        INDEX idx_lah_user (user_id),
        INDEX idx_lah_stage (stage),
        INDEX idx_lah_assigned_at (assigned_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    console.log('lead_assignment_history table ready.');

    // 5. Backfill existing leads current_stage
    console.log('Backfilling current_stage on existing leads...');
    await connection.query(`
      UPDATE leads SET current_stage = CASE
        WHEN status IN ('DISBURSED', 'SENT_TO_ACCOUNTS') THEN 'DISBURSAL'
        WHEN LOWER(status) LIKE '%credit%' 
             OR status IN ('CAM_SAVED', 'AGREEMENT_SENT', 'ENACH_ACTIVE', 'VIDEO_KYC_SENT') 
             OR status LIKE 'REJECTED BY%' THEN 'CREDIT'
        WHEN LOWER(status) LIKE '%fcu%' THEN 'FCU'
        WHEN status IN ('rejected', 'Rejected (45-Day Cooling)', 'Fraud Blacklisted') THEN 'REJECTED'
        ELSE 'TELECALLER'
      END
      WHERE current_stage IS NULL OR current_stage = 'TELECALLER';
    `);

    // Backfill credit_assigned_to from credit_manager_id
    await connection.query(`
      UPDATE leads 
      SET credit_assigned_to = credit_manager_id,
          credit_assigned_at = updated_at,
          credit_status = CASE
            WHEN status = 'SENT_TO_ACCOUNTS' OR status = 'DISBURSED' THEN 'APPROVED'
            WHEN status LIKE 'REJECTED BY%' THEN 'REJECTED'
            ELSE 'PENDING'
          END
      WHERE credit_manager_id IS NOT NULL AND credit_assigned_to IS NULL;
    `);

    // Backfill fcu_assigned_to from reviewed_by or FC_agent if mapped
    await connection.query(`
      UPDATE leads l
      JOIN fcu_users fu ON (fu.name = l.reviewed_by OR fu.name = l.FC_agent)
      SET l.fcu_assigned_to = fu.id,
          l.fcu_assigned_at = l.updated_at,
          l.fcu_status = CASE
            WHEN l.status = 'rejected_by_fcu' THEN 'FAILED'
            WHEN l.current_stage = 'CREDIT' OR l.current_stage = 'DISBURSAL' THEN 'VERIFIED'
            ELSE 'PENDING'
          END
      WHERE l.fcu_assigned_to IS NULL;
    `);

    const [stageCounts] = await connection.query(`
      SELECT current_stage, count(*) as count FROM leads GROUP BY current_stage
    `);
    console.log('\nLeads backfilled by current_stage:');
    console.table(stageCounts);

    console.log('=== MIGRATION COMPLETED SUCCESSFULLY ===');
  } catch (err) {
    console.error('Migration error:', err);
    throw err;
  } finally {
    connection.release();
    process.exit(0);
  }
}

runMigration().catch(console.error);
