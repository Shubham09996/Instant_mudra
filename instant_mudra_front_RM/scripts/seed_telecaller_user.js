const path = require('path');
const db = require(path.join(__dirname, '../server/dist/config/db.js')).default;
const bcrypt = require(path.join(__dirname, '../server/node_modules/bcryptjs'));

async function seed() {
  const hash = await bcrypt.hash('Shubham@123', 10);
  const [existing] = await db.query('SELECT id FROM panel_users WHERE email = ?', ['telecaller@friendlysalary.com']);
  if (existing.length === 0) {
    const [res] = await db.query(
      `INSERT INTO panel_users (id, name, email, phone, password_hash, role, status, referral_code)
       VALUES (7, 'Telecaller Support', 'telecaller@friendlysalary.com', '9650843194', ?, 'TELECALLER', 'ACTIVE', 'TC-TELE7')
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), status = 'ACTIVE', referral_code = 'TC-TELE7'`,
      [hash]
    );
    console.log('Inserted telecaller into panel_users:', res);
  } else {
    await db.query('UPDATE panel_users SET password_hash = ?, status = "ACTIVE", role = "TELECALLER", referral_code = "TC-TELE7" WHERE id = ?', [hash, existing[0].id]);
    console.log('Updated telecaller in panel_users');
  }

  // Also verify in admin_users
  try {
    await db.query('UPDATE admin_users SET password = ?, status = "Active", role = "telecaller" WHERE email = ?', [hash, 'telecaller@friendlysalary.com']);
    console.log('Updated admin_users for telecaller@friendlysalary.com');
  } catch (e) {
    console.log('admin_users update note:', e.message);
  }

  const [verify] = await db.query('SELECT id, name, email, role, status, referral_code FROM panel_users WHERE email = ?', ['telecaller@friendlysalary.com']);
  console.log('Verified panel_user:', verify[0]);
  process.exit(0);
}
seed().catch(err => {
  console.error('Error seeding:', err);
  process.exit(1);
});
