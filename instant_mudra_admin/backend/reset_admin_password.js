import { pool } from './src/config/db.js';
import bcrypt from 'bcryptjs';

async function setPasswords() {
  const hash = await bcrypt.hash('Admin@FS2026!', 10);
  const [res] = await pool.query(
    'UPDATE panel_users SET password_hash = ? WHERE role IN (\'ADMIN\', \'SUPERADMIN\') OR email = ?',
    [hash, 'admin@friendlysalary.com']
  );
  try {
    await pool.query('UPDATE admin_users SET password = ? WHERE email = ?', [hash, 'admin@friendlysalary.com']);
  } catch (e) {}
  console.log('Successfully set password for Admin to Admin@FS2026!. Affected rows:', res.affectedRows);
}

setPasswords().then(() => process.exit(0)).catch(err => {
  console.error(err);
  process.exit(1);
});
