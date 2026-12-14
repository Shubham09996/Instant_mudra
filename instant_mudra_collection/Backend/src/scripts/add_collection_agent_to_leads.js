const { pool } = require('../config/db');

async function fixCollectionAgentColumn() {
  console.log('🚀 Ensuring only single `collection_agent` column in `leads` table...');

  try {
    // 1. Ensure collection_agent column exists
    const [cols] = await pool.query("SHOW COLUMNS FROM leads LIKE 'collection_agent'");
    if (cols.length === 0) {
      await pool.query("ALTER TABLE leads ADD COLUMN collection_agent VARCHAR(100) NULL DEFAULT NULL AFTER field_assigned_to");
      console.log('✅ Added `collection_agent` column to `leads` table.');
    }

    // 2. Drop extra collection_agent_assigned column if present
    const [colsAssigned] = await pool.query("SHOW COLUMNS FROM leads LIKE 'collection_agent_assigned'");
    if (colsAssigned.length > 0) {
      await pool.query("ALTER TABLE leads DROP COLUMN collection_agent_assigned");
      console.log('🗑️ Removed extra `collection_agent_assigned` column.');
    }

    // 3. Sync collection agent for existing leads with loan_id
    const [loanAccounts] = await pool.query("SELECT id, assigned_agent FROM loan_accounts WHERE assigned_agent IS NOT NULL");
    for (const loan of loanAccounts) {
      const cleanId = String(loan.id).replace(/^LN-/i, '');
      await pool.query(
        `UPDATE leads 
         SET collection_agent = ? 
         WHERE loan_id = ? OR loan_id = ? OR lead_id = ?`,
        [loan.assigned_agent, loan.id, `LN-${cleanId}`, `GP-LEAD-${cleanId}`]
      );
      console.log(`🔗 Synced collection_agent for loan ${loan.id} -> ${loan.assigned_agent}`);
    }

    const [describeRows] = await pool.query('DESCRIBE leads');
    console.log('\n📊 Clean structure of `leads` table:');
    describeRows.forEach((c) => console.log(` - ${c.Field} (${c.Type})`));

    const [sampleLeads] = await pool.query('SELECT id, lead_id, loan_id, field_assigned_to, collection_agent FROM leads WHERE loan_id IS NOT NULL');
    console.log('\n📋 Leads with loan_id after cleanup:', sampleLeads);

    process.exit(0);
  } catch (err) {
    console.error('❌ Error updating leads table:', err);
    process.exit(1);
  }
}

fixCollectionAgentColumn();
