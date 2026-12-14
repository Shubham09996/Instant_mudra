import pool from '../src/config/db.js';

async function syncCreditAssignments() {
  // 1. Fetch all active credit staff members
  const [creditStaff] = await pool.query(
    "SELECT id, name FROM panel_users WHERE role IN ('CREDIT', 'UNDERWRITER', 'FCU', 'CREDIT_MANAGER')"
  );
  const staffMap = new Map();
  for (const s of creditStaff) {
    staffMap.set(String(s.id), s.name);
  }

  // 2. Fetch leads where credit_assigned_to is set and numeric
  const [leads] = await pool.query(`
    SELECT id, lead_number, credit_assigned_to, credit_manager_id, reviewed_by 
    FROM leads 
    WHERE credit_assigned_to IS NOT NULL AND credit_assigned_to != ''
  `);

  let updatedCount = 0;
  for (const l of leads) {
    const assignedId = String(l.credit_assigned_to).trim();
    if (!/^\d+$/.test(assignedId)) continue;

    const staffName = staffMap.get(assignedId);
    const needSync = String(l.credit_manager_id) !== assignedId || (staffName && l.reviewed_by !== staffName);

    if (needSync) {
      console.log(`Syncing Lead #${l.id} (${l.lead_number}): credit_assigned_to=${assignedId} (${staffName || 'Unknown'}). Old cm_id=${l.credit_manager_id}, old reviewed_by=${l.reviewed_by}`);
      await pool.query(
        'UPDATE leads SET credit_manager_id = ?, reviewed_by = COALESCE(?, reviewed_by) WHERE id = ?',
        [assignedId, staffName || null, l.id]
      );
      updatedCount++;
    }
  }

  console.log(`\nSuccessfully synced ${updatedCount} leads in database.`);
  process.exit(0);
}

syncCreditAssignments().catch(console.error);
