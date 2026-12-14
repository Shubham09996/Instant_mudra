const db = require('./config/db');
async function inspect() {
  await db.testConnection();
  const [lRows] = await db.pool.query("SELECT id, lead_number, user_id, name, status, current_stage, is_reloan, reloan_cycle, created_at, updated_at FROM leads WHERE id = 465 OR lead_number LIKE '%235212%'");
  console.log('--- LEADS TABLE ---');
  console.table(lRows);

  const [loanRows] = await db.pool.query("SELECT * FROM loans WHERE lead_id = 465 OR lead_id = 'LEAD-235212' OR user_id = 465");
  console.log('--- LOANS TABLE ---');
  console.table(loanRows);

  const [relRows] = await db.pool.query("SELECT * FROM reloans WHERE lead_id = 465 OR lead_id = 'LEAD-235212' OR user_id = 465");
  console.log('--- RELOANS TABLE ---');
  console.table(relRows);

  // Check if there are repayment transactions or payments table
  try {
    const [payments] = await db.pool.query("SELECT * FROM payments WHERE user_id = 465 OR lead_id = 465 OR loan_id = 106 LIMIT 10");
    console.log('--- PAYMENTS TABLE ---');
    console.table(payments);
  } catch (e) {
    console.log('Payments table check:', e.message);
  }

  // Check repayment_schedules
  try {
    const [schedules] = await db.pool.query("SELECT * FROM repayment_schedules WHERE user_id = 465 OR lead_id = 465 OR loan_id = 106 LIMIT 10");
    console.log('--- REPAYMENT SCHEDULES ---');
    console.table(schedules);
  } catch (e) {
    console.log('Repayment schedules check:', e.message);
  }

  process.exit();
}
inspect().catch(console.error);
