import pool from '../src/config/db.js';

async function main() {
  console.log('--- 1. credit_managers table ---');
  const [cms] = await pool.query('SELECT * FROM credit_managers');
  console.log(cms);

  console.log('--- 2. admin_users or staff table with sanjana/ritik ---');
  try {
    const [admins] = await pool.query('SELECT * FROM admin_users WHERE email LIKE "%sanjana%" OR email LIKE "%ritik%"');
    console.log('admin_users:', admins);
  } catch (e) {
    console.log('admin_users query err:', e.message);
  }

  try {
    const [staff] = await pool.query('SELECT * FROM staff WHERE email LIKE "%sanjana%" OR email LIKE "%ritik%"');
    console.log('staff:', staff);
  } catch (e) {
    console.log('staff query err:', e.message);
  }

  try {
    const [att] = await pool.query('SELECT * FROM staff_attendance WHERE user_id = 2 OR email LIKE "%sanjana%" ORDER BY id DESC LIMIT 5');
    console.log('staff_attendance:', att);
  } catch (e) {
    console.log('staff_attendance query err:', e.message);
  }

  try {
    const [sess] = await pool.query('SELECT * FROM staff_sessions WHERE user_id = 2 OR email LIKE "%sanjana%" ORDER BY id DESC LIMIT 5');
    console.log('staff_sessions:', sess);
  } catch (e) {
    console.log('staff_sessions query err:', e.message);
  }

  try {
    const [allAtt] = await pool.query('SELECT * FROM attendance ORDER BY id DESC LIMIT 5');
    console.log('attendance:', allAtt);
  } catch (e) {
    console.log('attendance query err:', e.message);
  }

  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
