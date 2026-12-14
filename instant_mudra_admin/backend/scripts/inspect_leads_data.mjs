import pool from '../src/config/db.js';

async function main() {
  console.log('=== LEADS TABLE DATA ===');
  const [leads] = await pool.query('SELECT * FROM `leads`');
  console.log('Leads:', leads);

  console.log('\n=== USERS TABLE DATA ===');
  const [users] = await pool.query('SELECT id, name, phone, email, pan_number, aadhaar_number, created_at FROM `users`');
  console.log('Users:', users);

  console.log('\n=== PANEL USERS TABLE DATA (Staff/Admin/DSA) ===');
  const [panelUsers] = await pool.query('SELECT id, name, email, phone, role, status FROM `panel_users`');
  console.log('Panel Users:', panelUsers);

  console.log('\n=== FOREIGN KEY CONSTRAINTS ===');
  const [fks] = await pool.query(`
    SELECT 
      TABLE_NAME, 
      COLUMN_NAME, 
      CONSTRAINT_NAME, 
      REFERENCED_TABLE_NAME, 
      REFERENCED_COLUMN_NAME
    FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL
  `);
  console.log('Foreign Keys:', fks);

  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
