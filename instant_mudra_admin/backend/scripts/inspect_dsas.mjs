import pool from '../src/config/db.js';

async function run() {
  const [users] = await pool.query("SELECT * FROM users WHERE mobile_prefill_data LIKE '%sonii.rahul%' OR referral_code = 'DSA-D81J3'");
  console.log('--- USERS with sonii.rahul ---', users);

  const [profiles] = await pool.query("SELECT * FROM user_profiles WHERE personal_email LIKE '%sonii.rahul%' OR official_email LIKE '%sonii.rahul%'");
  console.log('--- USER_PROFILES with sonii.rahul ---', profiles);

  process.exit(0);
}
run();
