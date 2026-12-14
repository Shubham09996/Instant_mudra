import pool from '../src/config/db.js';

async function keepOnlyFriendlySalary() {
  console.log('Cleaning database: removing all non-Friendly Salary data...');

  // 1. Delete all non-Friendly Salary leads (keep only the original Friendly Salary leads)
  const [leadDel] = await pool.query(
    "DELETE FROM leads WHERE id > 14 OR lead_number LIKE 'LEAD-1807%'"
  );
  console.log(`✓ Removed ${leadDel.affectedRows} external leads from leads table.`);

  // 2. Clear out any external loans
  const [loanDel] = await pool.query(
    "DELETE FROM loans WHERE lead_id NOT IN (SELECT id FROM leads)"
  );
  console.log(`✓ Removed ${loanDel.affectedRows} external loans.`);

  // 3. Keep only Friendly Salary leads & users
  const [leads] = await pool.query('SELECT id, lead_number, name, status, assigned_to, credit_assigned_to FROM leads ORDER BY id ASC');
  console.log('\n=== Genuine Friendly Salary Leads Remaining (' + leads.length + ') ===');
  console.table(leads);

  const [usersCount] = await pool.query('SELECT COUNT(*) as cnt FROM users');
  const [panelUsers] = await pool.query('SELECT id, name, role, email FROM panel_users ORDER BY id ASC');
  console.log('\n=== Friendly Salary Staff / Personnel (' + panelUsers.length + ') ===');
  console.table(panelUsers);

  const [branches] = await pool.query('SELECT id, name, code, city FROM branches ORDER BY id ASC');
  console.log('\n=== Friendly Salary Branches (' + branches.length + ') ===');
  console.table(branches);

  process.exit(0);
}

keepOnlyFriendlySalary().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
