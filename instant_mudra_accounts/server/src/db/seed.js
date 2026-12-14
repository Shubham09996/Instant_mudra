const { pool } = require('../config/db');

const bcrypt = require('bcryptjs');

/**
 * seedDatabase
 * Ensures default admin account exists for panel access.
 */
async function seedDatabase() {
  try {
    const defaultPassword = await bcrypt.hash('admin123', 10);

    const accountsToSeed = [
      { name: 'Admin User', email: 'admin@instantmudra.net', username: 'admin', role: 'admin' },
      { name: 'Piyush Pandey', email: 'piyushpandey55236k@gmail.com', username: 'piyush', role: 'admin' },
      { name: 'Ritik', email: 'accounts@instantmudra.net', username: 'ritik', role: 'Accounting' },
    ];

    for (const acc of accountsToSeed) {
      const [existing] = await pool.query(
        'SELECT id, username, email FROM `account_panel_users` WHERE LOWER(username) = ? OR LOWER(email) = ? LIMIT 1;',
        [acc.username.toLowerCase(), acc.email.toLowerCase()]
      );

      if (existing.length === 0) {
        await pool.query(
          'INSERT INTO `account_panel_users` (name, email, username, password, role) VALUES (?, ?, ?, ?, ?);',
          [acc.name, acc.email.toLowerCase(), acc.username.toLowerCase(), defaultPassword, acc.role]
        );
        console.log(`👤 User created: ${acc.username} / ${acc.email}`);
      } else {
        await pool.query(
          'UPDATE `account_panel_users` SET password = ?, role = ? WHERE id = ?;',
          [defaultPassword, acc.role, existing[0].id]
        );
        console.log(`👤 User password refreshed for: ${acc.username} / ${acc.email}`);
      }
    }
  } catch (err) {
    console.error('❌ Error seeding database:', err.message);
  }
}

module.exports = {
  seedDatabase,
};

if (require.main === module) {
  seedDatabase().then(() => process.exit(0));
}
