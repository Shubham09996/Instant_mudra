import pool from '../src/config/db.js';

async function main() {
  try {
    const [assignedTo4] = await pool.query(`
      SELECT 
        status, 
        current_stage,
        fcu_status, 
        COUNT(*) as cnt
      FROM leads
      WHERE fcu_assigned_to = 4 OR fcu_assigned_to = '4' OR FC_agent = 'Kalam' OR reviewed_by = 'Kalam'
      GROUP BY status, current_stage, fcu_status
    `);
    console.log('--- Breakdown of leads where fcu_assigned_to = 4 OR FC_agent = Kalam OR reviewed_by = Kalam ---');
    console.table(assignedTo4);

    const [totalAssigned] = await pool.query(`
      SELECT COUNT(*) as total
      FROM leads
      WHERE fcu_assigned_to = 4 OR fcu_assigned_to = '4' OR FC_agent = 'Kalam' OR reviewed_by = 'Kalam'
    `);
    console.log('Total assigned to Kalam across all fields:', totalAssigned[0].total);

    // Let's check where fcu_assigned_to IS NOT NULL:
    const [fcuAssignedBreakdown] = await pool.query(`
      SELECT 
        fcu_assigned_to,
        status,
        fcu_status,
        current_stage,
        COUNT(*) as cnt
      FROM leads
      WHERE fcu_assigned_to IS NOT NULL
      GROUP BY fcu_assigned_to, status, fcu_status, current_stage
    `);
    console.log('\n--- Leads where fcu_assigned_to IS NOT NULL ---');
    console.table(fcuAssignedBreakdown);

    const [totalFcuAssigned] = await pool.query('SELECT COUNT(*) as total FROM leads WHERE fcu_assigned_to IS NOT NULL');
    console.log('Total leads with fcu_assigned_to set:', totalFcuAssigned[0].total);

  } catch (err) {
    console.error('Error:', err);
  } finally {
    process.exit(0);
  }
}

main();
