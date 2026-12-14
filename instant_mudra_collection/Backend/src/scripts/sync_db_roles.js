const { pool } = require('../config/db');

async function syncDbRoles() {
  console.log('🔄 Cleaning up collection_team_panel to ensure only team members exist...');
  try {
    // Delete manager / collection admin from collection_team_panel
    await pool.query("DELETE FROM collection_team_panel WHERE email IN ('manager@friendlysalary.com', 'collection@friendlysalary.com')");

    // Check collection_officers
    const [co] = await pool.query('SELECT * FROM collection_officers');
    console.log('✅ collection_officers (Manager & Admin accounts):', co);

    const [tm] = await pool.query('SELECT id, team_member_id, name, email, role, status FROM collection_team_panel');
    console.log('✅ collection_team_panel (Team Executives):', tm);

    process.exit(0);
  } catch (err) {
    console.error('Error syncing DB roles:', err.message);
    process.exit(1);
  }
}

syncDbRoles();
